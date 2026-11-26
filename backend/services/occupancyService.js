/**
 * Society360 - Occupancy and Tenant Management Service
 * Handles tenancies, family member profiles, tenant transitions, flat vacating,
 * agreement expiry alerts, and strict preservation of flat ownership.
 */

const db = require('../database/databaseService');
const auditService = require('./auditService');
const validationService = require('./validationService');
const userService = require('./userService');

class OccupancyService {
  /**
   * Get active occupancy for a flat with enriched resident profiles
   */
  async getActiveOccupancy(flatId) {
    const occupancies = await db.find('Occupancies', { FlatID: flatId, Status: 'ACTIVE' });
    if (occupancies.length === 0) return null;

    const occupancy = occupancies[0];
    const residents = await db.find('Residents', { OccupancyID: occupancy.OccupancyID });

    return {
      ...occupancy,
      residents
    };
  }

  /**
   * Get complete occupancy history for a flat
   */
  async getOccupancyHistory(flatId) {
    const allOccupancies = await db.find('Occupancies', { FlatID: flatId });
    const allResidents = await db.getAll('Residents');

    const residentMap = new Map();
    for (const r of allResidents) {
      if (!residentMap.has(r.OccupancyID)) {
        residentMap.set(r.OccupancyID, []);
      }
      residentMap.get(r.OccupancyID).push(r);
    }

    const enriched = allOccupancies.map(occ => ({
      ...occ,
      residents: residentMap.get(occ.OccupancyID) || []
    }));

    return enriched.sort((a, b) => new Date(b.StartDate || 0) - new Date(a.StartDate || 0));
  }

  /**
   * Register a new occupancy (Tenant or Owner Occupied)
   * Also provisions resident profiles and updates flat status.
   * STRICT DECOUPLING: Flat owners are never modified by occupancy changes.
   */
  async createOccupancy({
    flatId,
    occupancyType = 'TENANT',
    startDate,
    endDate = '',
    agreementStartDate = '',
    agreementEndDate = '',
    occupants = []
  }, adminUser) {
    if (!flatId) throw new Error('FlatID is required');
    if (!startDate || !validationService.isValidDate(startDate)) {
      throw new Error('A valid start date is required');
    }
    if (!Array.isArray(occupants) || occupants.length === 0) {
      throw new Error('At least one primary occupant must be provided');
    }

    // Check if flat currently has an active occupancy
    const active = await db.find('Occupancies', { FlatID: flatId, Status: 'ACTIVE' });
    if (active.length > 0) {
      throw new Error('Flat already has an active occupancy. Use "Change Tenant" or "Vacate Flat" workflow.');
    }

    // Verify exactly one primary contact
    const primaryCount = occupants.filter(o => o.IsPrimaryContact === true || String(o.IsPrimaryContact).toUpperCase() === 'TRUE').length;
    if (primaryCount !== 1) {
      throw new Error('Exactly one occupant must be designated as the Primary Contact');
    }

    // 1. Create Occupancy record
    const occupancyId = db.generateUUID('OCC');
    let primaryResidentId = '';

    // 2. Insert Residents
    const createdResidents = [];
    for (const occ of occupants) {
      const isPrimary = occ.IsPrimaryContact === true || String(occ.IsPrimaryContact).toUpperCase() === 'TRUE';
      const residentRecord = await db.insert('Residents', {
        OccupancyID: occupancyId,
        Name: occ.Name.trim(),
        Mobile: occ.Mobile ? occ.Mobile.trim() : '',
        AlternateMobile: occ.AlternateMobile ? occ.AlternateMobile.trim() : '',
        Email: occ.Email ? occ.Email.trim().toLowerCase() : '',
        Relationship: occ.Relationship || (isPrimary ? 'SELF' : 'OTHER'),
        IsPrimaryContact: isPrimary ? 'TRUE' : 'FALSE',
        LoginEnabled: occ.LoginEnabled ? 'TRUE' : 'FALSE',
        Status: 'ACTIVE'
      }, adminUser.UserID);

      createdResidents.push(residentRecord);

      if (isPrimary) {
        primaryResidentId = residentRecord.ResidentID;
      }

      // Provision user account if login enabled
      if (occ.LoginEnabled && (occ.Email || occ.Mobile)) {
        await this._provisionResidentUser(residentRecord, flatId, occupancyId, adminUser);
      }
    }

    const occupancyRecord = await db.insert('Occupancies', {
      OccupancyID: occupancyId,
      FlatID: flatId,
      OccupancyType: occupancyType.toUpperCase(),
      StartDate: startDate,
      EndDate: endDate,
      AgreementStartDate: agreementStartDate || startDate,
      AgreementEndDate: agreementEndDate || endDate,
      PrimaryResidentID: primaryResidentId,
      Status: 'ACTIVE'
    }, adminUser.UserID);

    // 3. Update Flat OccupancyStatus (OWNER_OCCUPIED or TENANT_OCCUPIED)
    const newFlatStatus = occupancyType.toUpperCase() === 'OWNER_OCCUPIED' ? 'OWNER_OCCUPIED' : 'TENANT_OCCUPIED';
    await db.update('Flats', flatId, { OccupancyStatus: newFlatStatus }, adminUser.UserID);

    // 4. Audit Log
    await auditService.logAction({
      userId: adminUser.UserID,
      role: adminUser.Role,
      action: 'CREATE_OCCUPANCY',
      module: 'OCCUPANCY',
      recordId: occupancyId,
      result: 'SUCCESS',
      details: `Started ${occupancyType} occupancy in flat ${flatId} with ${occupants.length} occupant(s)`
    });

    return {
      occupancy: occupancyRecord,
      residents: createdResidents
    };
  }

  /**
   * Tenant Change Workflow (Section 7 of SRS)
   * 1. Closes previous occupancy with EndDate = vacateDate.
   * 2. Preserves old resident records (Status = 'HISTORICAL').
   * 3. Revokes old occupant login access and deactivates linked user accounts.
   * 4. Creates new occupancy record.
   * 5. Creates new resident profiles & provisions accounts.
   * 6. Preserves flat ownership information untouched!
   */
  async changeTenant({
    flatId,
    vacateDate,
    newOccupancyType = 'TENANT',
    newStartDate,
    newEndDate = '',
    agreementStartDate = '',
    agreementEndDate = '',
    newOccupants = [],
    remarks = ''
  }, adminUser) {
    if (!flatId) throw new Error('FlatID is required');
    if (!vacateDate || !validationService.isValidDate(vacateDate)) {
      throw new Error('A valid vacate date is required');
    }
    if (!newStartDate || !validationService.isValidDate(newStartDate)) {
      throw new Error('A valid new occupancy start date is required');
    }

    // 1. Find and close current active occupancy
    const currentOccupancies = await db.find('Occupancies', { FlatID: flatId, Status: 'ACTIVE' });
    let closedOccupancyId = null;

    for (const currOcc of currentOccupancies) {
      closedOccupancyId = currOcc.OccupancyID;
      await db.update('Occupancies', currOcc.OccupancyID, {
        EndDate: vacateDate,
        Status: 'CLOSED'
      }, adminUser.UserID);

      // Find linked residents and revoke logins
      const oldResidents = await db.find('Residents', { OccupancyID: currOcc.OccupancyID });
      for (const res of oldResidents) {
        await db.update('Residents', res.ResidentID, {
          Status: 'HISTORICAL',
          LoginEnabled: 'FALSE'
        }, adminUser.UserID);

        // Deactivate linked user accounts
        const linkedUsers = await db.find('Users', { OccupancyID: currOcc.OccupancyID });
        for (const u of linkedUsers) {
          await db.update('Users', u.UserID, { Status: 'INACTIVE' }, adminUser.UserID);
        }
      }
    }

    // 2. Create the new occupancy and residents
    const result = await this.createOccupancy({
      flatId,
      occupancyType: newOccupancyType,
      startDate: newStartDate,
      endDate: newEndDate,
      agreementStartDate,
      agreementEndDate,
      occupants: newOccupants
    }, adminUser);

    // 3. Log audit event
    await auditService.logAction({
      userId: adminUser.UserID,
      role: adminUser.Role,
      action: 'TENANT_CHANGE',
      module: 'OCCUPANCY',
      recordId: result.occupancy.OccupancyID,
      result: 'SUCCESS',
      details: `Tenant changed on flat ${flatId}. Closed occupancy: ${closedOccupancyId || 'None'}. New occupancy: ${result.occupancy.OccupancyID}. Remarks: ${remarks}`
    });

    return {
      previousOccupancyId: closedOccupancyId,
      newOccupancy: result.occupancy,
      residents: result.residents
    };
  }

  /**
   * Vacate Flat Workflow
   * Closes active tenancy, revokes access, updates flat to VACANT, leaves ownership intact.
   */
  async vacateFlat(flatId, vacateDate, remarks = '', adminUser) {
    if (!flatId) throw new Error('FlatID is required');
    if (!vacateDate || !validationService.isValidDate(vacateDate)) {
      throw new Error('A valid vacate date is required');
    }

    const currentOccupancies = await db.find('Occupancies', { FlatID: flatId, Status: 'ACTIVE' });
    if (currentOccupancies.length === 0) {
      throw new Error('Flat has no active occupancy to vacate');
    }

    for (const currOcc of currentOccupancies) {
      await db.update('Occupancies', currOcc.OccupancyID, {
        EndDate: vacateDate,
        Status: 'VACATED'
      }, adminUser.UserID);

      // Deactivate residents and user logins
      const oldResidents = await db.find('Residents', { OccupancyID: currOcc.OccupancyID });
      for (const res of oldResidents) {
        await db.update('Residents', res.ResidentID, {
          Status: 'HISTORICAL',
          LoginEnabled: 'FALSE'
        }, adminUser.UserID);

        const linkedUsers = await db.find('Users', { OccupancyID: currOcc.OccupancyID });
        for (const u of linkedUsers) {
          await db.update('Users', u.UserID, { Status: 'INACTIVE' }, adminUser.UserID);
        }
      }
    }

    // Update flat status to VACANT
    await db.update('Flats', flatId, { OccupancyStatus: 'VACANT' }, adminUser.UserID);

    await auditService.logAction({
      userId: adminUser.UserID,
      role: adminUser.Role,
      action: 'VACATE_FLAT',
      module: 'OCCUPANCY',
      recordId: flatId,
      result: 'SUCCESS',
      details: `Flat ${flatId} marked VACANT as of ${vacateDate}. Remarks: ${remarks}`
    });

    return { success: true, flatId, status: 'VACANT' };
  }

  /**
   * Add family member / occupant to an existing active occupancy
   */
  async addOccupant(occupancyId, occupantData, adminUser) {
    const occupancy = await db.getById('Occupancies', occupancyId);
    if (!occupancy || occupancy.Status !== 'ACTIVE') {
      throw new Error('Active occupancy not found');
    }

    const newResident = await db.insert('Residents', {
      OccupancyID: occupancyId,
      Name: occupantData.Name.trim(),
      Mobile: occupantData.Mobile ? occupantData.Mobile.trim() : '',
      AlternateMobile: occupantData.AlternateMobile ? occupantData.AlternateMobile.trim() : '',
      Email: occupantData.Email ? occupantData.Email.trim().toLowerCase() : '',
      Relationship: occupantData.Relationship || 'FAMILY_MEMBER',
      IsPrimaryContact: 'FALSE',
      LoginEnabled: occupantData.LoginEnabled ? 'TRUE' : 'FALSE',
      Status: 'ACTIVE'
    }, adminUser.UserID);

    if (occupantData.LoginEnabled && (occupantData.Email || occupantData.Mobile)) {
      await this._provisionResidentUser(newResident, occupancy.FlatID, occupancyId, adminUser);
    }

    await auditService.logAction({
      userId: adminUser.UserID,
      role: adminUser.Role,
      action: 'ADD_OCCUPANT',
      module: 'OCCUPANCY',
      recordId: newResident.ResidentID,
      result: 'SUCCESS',
      details: `Added occupant ${newResident.Name} to occupancy ${occupancyId}`
    });

    return newResident;
  }

  /**
   * Helper to provision individual user login for a resident
   */
  async _provisionResidentUser(resident, flatId, occupancyId, adminUser) {
    const existing = await db.find('Users', { Email: resident.Email });
    if (existing.length > 0) return existing[0];

    return userService.createUser({
      Name: resident.Name,
      Email: resident.Email,
      Mobile: resident.Mobile,
      Role: 'RESIDENT',
      ProfileType: 'RESIDENT',
      ProfileID: resident.ResidentID,
      FlatID: flatId,
      OccupancyID: occupancyId,
      Status: 'ACTIVE'
    }, adminUser);
  }

  /**
   * Rental Agreement Expiry Alerts (30, 60, 90 days & Expired)
   */
  async getExpiringAgreements(daysThreshold = 90) {
    const activeOccupancies = await db.find('Occupancies', { Status: 'ACTIVE' });
    const flats = await db.getAll('Flats');
    const flatMap = new Map(flats.map(f => [f.FlatID, f]));

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const expired = [];
    const within30 = [];
    const within60 = [];
    const within90 = [];

    for (const occ of activeOccupancies) {
      if (!occ.AgreementEndDate) continue;
      const expiryDate = new Date(occ.AgreementEndDate);
      expiryDate.setHours(0, 0, 0, 0);

      const diffTime = expiryDate.getTime() - today.getTime();
      const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

      const flat = flatMap.get(occ.FlatID) || {};
      const primaryRes = occ.PrimaryResidentID ? await db.getById('Residents', occ.PrimaryResidentID) : null;

      const item = {
        OccupancyID: occ.OccupancyID,
        FlatID: occ.FlatID,
        FlatNumber: flat.FlatNumber || occ.FlatID,
        OccupancyType: occ.OccupancyType,
        AgreementEndDate: occ.AgreementEndDate,
        DaysRemaining: diffDays,
        PrimaryResidentName: primaryRes ? primaryRes.Name : 'Unknown',
        PrimaryResidentMobile: primaryRes ? primaryRes.Mobile : ''
      };

      if (diffDays < 0) {
        expired.push(item);
      } else if (diffDays <= 30) {
        within30.push(item);
      } else if (diffDays <= 60) {
        within60.push(item);
      } else if (diffDays <= 90) {
        within90.push(item);
      }
    }

    return {
      summary: {
        totalExpiring: expired.length + within30.length + within60.length + within90.length,
        expiredCount: expired.length,
        within30Count: within30.length,
        within60Count: within60.length,
        within90Count: within90.length
      },
      expired,
      within30,
      within60,
      within90
    };
  }
}

module.exports = new OccupancyService();
