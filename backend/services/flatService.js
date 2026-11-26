/**
 * Society360 - Flat Master Service
 * Manages society residential flats with complete admin CRUD (Create, Read, Update, Delete)
 * and safe checks against active legal ownership and active occupancies.
 */

const db = require('../database/databaseService');
const auditService = require('./auditService');
const validationService = require('./validationService');

class FlatService {
  async seedDefaultFlats() {
    const existing = await db.getAll('Flats');
    if (existing.length > 0) return existing;
    if (process.env.SEED_DEMO_DATA !== 'true') return [];

    const defaultFlats = [
      {
        FlatID: 'flat-a101',
        BuildingID: 'bld_wing_a',
        FlatNumber: 'A-101',
        Floor: 1,
        FlatType: '2BHK',
        OccupancyStatus: 'TENANT_OCCUPIED',
        Status: 'ACTIVE'
      },
      {
        FlatID: 'flat-a102',
        BuildingID: 'bld_wing_a',
        FlatNumber: 'A-102',
        Floor: 1,
        FlatType: '3BHK',
        OccupancyStatus: 'OWNER_OCCUPIED',
        Status: 'ACTIVE'
      },
      {
        FlatID: 'flat-a201',
        BuildingID: 'bld_wing_a',
        FlatNumber: 'A-201',
        Floor: 2,
        FlatType: '2BHK',
        OccupancyStatus: 'VACANT',
        Status: 'ACTIVE'
      },
      {
        FlatID: 'flat-b101',
        BuildingID: 'bld_wing_b',
        FlatNumber: 'B-101',
        Floor: 1,
        FlatType: '2BHK',
        OccupancyStatus: 'OWNER_OCCUPIED',
        Status: 'ACTIVE'
      }
    ];

    await db.batchInsert('Flats', defaultFlats, 'SYSTEM');
    return defaultFlats;
  }

  async getAll(buildingId = null) {
    if (buildingId) {
      return db.find('Flats', { BuildingID: buildingId });
    }
    return db.getAll('Flats');
  }

  async getById(flatId) {
    return db.getById('Flats', flatId);
  }

  async create(data, adminUser) {
    if (!data.BuildingID) {
      throw new Error('Building/Wing is required');
    }
    if (!data.FlatNumber || !String(data.FlatNumber).trim()) {
      throw new Error('Flat Number is required');
    }

    const building = await db.getById('Buildings', data.BuildingID);
    if (!building) {
      throw new Error(`Building/Wing with ID ${data.BuildingID} not found`);
    }

    const cleanFlatNumber = validationService.sanitizeFormulaInput(String(data.FlatNumber).trim());

    // Check duplicate flat number in same building
    const existingInBuilding = await db.find('Flats', { BuildingID: data.BuildingID });
    if (existingInBuilding.some(f => f.FlatNumber && f.FlatNumber.toLowerCase() === cleanFlatNumber.toLowerCase())) {
      throw new Error(`Flat "${cleanFlatNumber}" already exists in ${building.BuildingName}`);
    }

    const floor = parseInt(data.Floor, 10);
    const validFloor = isNaN(floor) ? 0 : Math.max(0, floor);

    const record = await db.insert('Flats', {
      BuildingID: data.BuildingID,
      FlatNumber: cleanFlatNumber,
      Floor: validFloor,
      FlatType: data.FlatType || '2BHK',
      OccupancyStatus: data.OccupancyStatus || 'VACANT',
      Status: data.Status || 'ACTIVE'
    }, adminUser.UserID);

    await auditService.logAction({
      userId: adminUser.UserID,
      role: adminUser.Role,
      action: 'CREATE_FLAT',
      module: 'FLATS',
      recordId: record.FlatID,
      result: 'SUCCESS',
      details: { flatNumber: cleanFlatNumber, buildingId: data.BuildingID, floor: validFloor }
    });

    return record;
  }

  async update(flatId, updates, adminUser) {
    const flat = await db.getById('Flats', flatId);
    if (!flat) {
      throw new Error(`Flat with ID ${flatId} not found`);
    }

    const targetBuildingId = updates.BuildingID || flat.BuildingID;
    const targetBuilding = await db.getById('Buildings', targetBuildingId);
    if (!targetBuilding) {
      throw new Error(`Target Building/Wing not found`);
    }

    const updatePayload = {};

    if (updates.BuildingID !== undefined) {
      updatePayload.BuildingID = updates.BuildingID;
    }

    if (updates.FlatNumber !== undefined) {
      const cleanFlatNumber = validationService.sanitizeFormulaInput(String(updates.FlatNumber).trim());
      if (!cleanFlatNumber) throw new Error('Flat Number cannot be empty');

      // Check duplicates in target building
      const existingInBuilding = await db.find('Flats', { BuildingID: targetBuildingId });
      if (existingInBuilding.some(f => f.FlatID !== flatId && f.FlatNumber && f.FlatNumber.toLowerCase() === cleanFlatNumber.toLowerCase())) {
        throw new Error(`Flat "${cleanFlatNumber}" already exists in ${targetBuilding.BuildingName}`);
      }
      updatePayload.FlatNumber = cleanFlatNumber;
    }

    if (updates.Floor !== undefined) {
      const floor = parseInt(updates.Floor, 10);
      updatePayload.Floor = isNaN(floor) ? 0 : Math.max(0, floor);
    }

    if (updates.FlatType !== undefined) {
      updatePayload.FlatType = updates.FlatType;
    }

    if (updates.OccupancyStatus !== undefined) {
      updatePayload.OccupancyStatus = updates.OccupancyStatus;
    }

    if (updates.Status !== undefined) {
      updatePayload.Status = updates.Status;
    }

    const updated = await db.update('Flats', flatId, updatePayload, adminUser.UserID);

    await auditService.logAction({
      userId: adminUser.UserID,
      role: adminUser.Role,
      action: 'UPDATE_FLAT',
      module: 'FLATS',
      recordId: flatId,
      result: 'SUCCESS',
      details: { flatId, updates: updatePayload }
    });

    return updated;
  }

  async delete(flatId, adminUser) {
    const flat = await db.getById('Flats', flatId);
    if (!flat) {
      throw new Error(`Flat with ID ${flatId} not found`);
    }

    // Check active legal ownership
    const activeOwners = await db.find('Flat_Owners', f => f.FlatID === flatId && (f.Status === 'CURRENT' || f.Status === 'ACTIVE'));
    if (activeOwners.length > 0) {
      throw new Error(
        `Cannot delete Flat "${flat.FlatNumber}" because it currently has ${activeOwners.length} active legal owner(s). ` +
        `Please terminate or transfer ownership before deleting this flat.`
      );
    }

    // Check active occupancies
    const activeOccupancies = await db.find('Occupancies', f => f.FlatID === flatId && (f.Status === 'ACTIVE' || f.Status === 'CURRENT'));
    if (activeOccupancies.length > 0) {
      throw new Error(
        `Cannot delete Flat "${flat.FlatNumber}" because it currently has an active tenancy or occupancy. ` +
        `Please vacate the flat before deleting it.`
      );
    }

    // Delete record from Flats table
    await db.delete('Flats', flatId);

    // Record audit event
    await auditService.logAction({
      userId: adminUser.UserID,
      role: adminUser.Role,
      action: 'DELETE_FLAT',
      module: 'FLATS',
      recordId: flatId,
      result: 'SUCCESS',
      details: { flatId, flatNumber: flat.FlatNumber, buildingId: flat.BuildingID }
    });

    return {
      deleted: true,
      flatId,
      flatNumber: flat.FlatNumber
    };
  }

  async getFlatFullDetails(flatId) {
    const flat = await this.getById(flatId);
    if (!flat) return null;

    const building = await db.getById('Buildings', flat.BuildingID);
    const ownershipService = require('./ownershipService');
    const currentOwners = await ownershipService.getCurrentOwners(flatId);
    const ownershipHistory = await ownershipService.getOwnershipHistory(flatId);
    const transfers = await ownershipService.getTransfers(flatId);

    // Fetch active occupancy
    const occupancies = await db.find('Occupancies', { FlatID: flatId, Status: 'ACTIVE' });
    const currentOccupancy = occupancies.length > 0 ? occupancies[0] : null;

    let residents = [];
    if (currentOccupancy) {
      residents = await db.find('Residents', { OccupancyID: currentOccupancy.OccupancyID, Status: 'ACTIVE' });
    }

    return {
      flat,
      building: building ? building.BuildingName : flat.BuildingID,
      currentOwners,
      ownershipHistory,
      transfers,
      currentOccupancy,
      residents
    };
  }
}

module.exports = new FlatService();
