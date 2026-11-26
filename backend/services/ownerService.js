/**
 * Society360 - Owner Profiles & Owner History Service
 * Manages legal owners, tracks profile updates in Owner_Profile_History,
 * and provides safe deletion with active flat ownership barrier protection.
 */

const db = require('../database/databaseService');
const auditService = require('./auditService');
const validationService = require('./validationService');

class OwnerService {
  async getAll() {
    return db.getAll('Owner_Profiles');
  }

  async getById(ownerId) {
    return db.getById('Owner_Profiles', ownerId);
  }

  async create(data, adminUser) {
    if (!data.FullName || !data.FullName.trim()) {
      throw new Error('Owner FullName is required');
    }
    if (!data.Mobile || !validationService.isValidMobile(data.Mobile)) {
      throw new Error('A valid 10-digit primary mobile number is required');
    }
    if (data.Email && !validationService.isValidEmail(data.Email)) {
      throw new Error('Invalid email format');
    }

    const cleanFullName = validationService.sanitizeFormulaInput(data.FullName.trim());
    const cleanAddress = data.Address ? validationService.sanitizeFormulaInput(data.Address.trim()) : '';

    const newOwner = await db.insert('Owner_Profiles', {
      FullName: cleanFullName,
      Mobile: data.Mobile.trim(),
      AlternateMobile: data.AlternateMobile ? data.AlternateMobile.trim() : '',
      Email: data.Email ? data.Email.trim().toLowerCase() : '',
      Address: cleanAddress,
      IdentityDocumentReference: data.IdentityDocumentReference ? data.IdentityDocumentReference.trim() : '',
      Status: data.Status || 'ACTIVE'
    }, adminUser.UserID);

    await auditService.logAction({
      userId: adminUser.UserID,
      role: adminUser.Role,
      action: 'CREATE_OWNER',
      module: 'OWNERSHIP',
      recordId: newOwner.OwnerID,
      result: 'SUCCESS',
      details: `Created owner profile: ${newOwner.FullName} (${newOwner.Mobile})`
    });

    return newOwner;
  }

  async update(ownerId, updates, adminUser) {
    const currentOwner = await this.getById(ownerId);
    if (!currentOwner) {
      throw new Error(`Owner not found: ${ownerId}`);
    }

    if (updates.Mobile && !validationService.isValidMobile(updates.Mobile)) {
      throw new Error('A valid 10-digit primary mobile number is required');
    }
    if (updates.Email && !validationService.isValidEmail(updates.Email)) {
      throw new Error('Invalid email format');
    }

    // Clean inputs
    const cleanUpdates = { ...updates };
    if (cleanUpdates.FullName) cleanUpdates.FullName = validationService.sanitizeFormulaInput(cleanUpdates.FullName.trim());
    if (cleanUpdates.Address) cleanUpdates.Address = validationService.sanitizeFormulaInput(cleanUpdates.Address.trim());

    // Track changed fields in Owner_Profile_History
    const trackableFields = ['FullName', 'Mobile', 'AlternateMobile', 'Email', 'Address', 'IdentityDocumentReference', 'Status'];
    const historyEntries = [];

    for (const field of trackableFields) {
      if (cleanUpdates[field] !== undefined && String(cleanUpdates[field]) !== String(currentOwner[field])) {
        historyEntries.push({
          OwnerID: ownerId,
          FieldName: field,
          OldValue: String(currentOwner[field] || ''),
          NewValue: String(cleanUpdates[field]),
          ChangedBy: adminUser.UserID,
          ChangedAt: new Date().toISOString(),
          Remarks: cleanUpdates.Remarks ? validationService.sanitizeFormulaInput(cleanUpdates.Remarks) : 'Owner profile updated by administrator'
        });
      }
    }

    if (historyEntries.length > 0) {
      await db.batchInsert('Owner_Profile_History', historyEntries, adminUser.UserID);
    }

    delete cleanUpdates.Remarks;
    const updated = await db.update('Owner_Profiles', ownerId, cleanUpdates, adminUser.UserID);

    await auditService.logAction({
      userId: adminUser.UserID,
      role: adminUser.Role,
      action: 'UPDATE_OWNER',
      module: 'OWNERSHIP',
      recordId: ownerId,
      result: 'SUCCESS',
      details: `Updated fields: ${historyEntries.map(h => h.FieldName).join(', ')}`
    });

    return updated;
  }

  async delete(ownerId, adminUser) {
    const owner = await this.getById(ownerId);
    if (!owner) {
      throw new Error(`Owner not found: ${ownerId}`);
    }

    // Check active flat ownership
    const allFlatOwners = await db.getAll('Flat_Owners');
    const activeOwnerships = allFlatOwners.filter(fo => fo.OwnerID === ownerId && (fo.Status === 'CURRENT' || fo.Status === 'ACTIVE'));

    if (activeOwnerships.length > 0) {
      const allFlats = await db.getAll('Flats');
      const flatMap = new Map(allFlats.map(f => [f.FlatID, f.FlatNumber]));
      const flatNumbers = activeOwnerships.map(fo => flatMap.get(fo.FlatID) || fo.FlatID);

      throw new Error(
        `Cannot delete Owner Profile "${owner.FullName}" because they are currently registered as an active legal owner of flat(s): ${flatNumbers.join(', ')}. ` +
        `Please transfer or remove flat ownership before deleting this profile.`
      );
    }

    // Delete record from Owner_Profiles table
    await db.delete('Owner_Profiles', ownerId);

    // Record audit event
    await auditService.logAction({
      userId: adminUser.UserID,
      role: adminUser.Role,
      action: 'DELETE_OWNER',
      module: 'OWNERSHIP',
      recordId: ownerId,
      result: 'SUCCESS',
      details: `Deleted owner profile: ${owner.FullName} (${owner.Mobile})`
    });

    return {
      deleted: true,
      ownerId,
      fullName: owner.FullName
    };
  }

  async getProfileHistory(ownerId) {
    return db.find('Owner_Profile_History', { OwnerID: ownerId });
  }

  async seedDefaultOwners() {
    const existing = await db.getAll('Owner_Profiles');
    if (existing.length > 0) return existing;

    const defaultOwners = [
      {
        OwnerID: 'own_001',
        FullName: 'Amit Shah',
        Mobile: '+91 98205 55555',
        AlternateMobile: '+91 98205 55556',
        Email: 'amit.shah@example.com',
        Address: 'Flat A-101, Greenwood Palms, Navi Mumbai',
        IdentityDocumentReference: 'DOC-OWN-101',
        Status: 'ACTIVE'
      },
      {
        OwnerID: 'own_002',
        FullName: 'Neeta Shah',
        Mobile: '+91 98205 77777',
        AlternateMobile: '',
        Email: 'neeta.shah@example.com',
        Address: 'Flat A-101, Greenwood Palms, Navi Mumbai',
        IdentityDocumentReference: 'DOC-OWN-102',
        Status: 'ACTIVE'
      },
      {
        OwnerID: 'own_003',
        FullName: 'Rajesh Patel',
        Mobile: '+91 98204 44444',
        AlternateMobile: '',
        Email: 'rajesh.patel@example.com',
        Address: 'Flat A-102, Greenwood Palms, Navi Mumbai',
        IdentityDocumentReference: 'DOC-OWN-103',
        Status: 'ACTIVE'
      }
    ];

    await db.batchInsert('Owner_Profiles', defaultOwners, 'SYSTEM');
    return defaultOwners;
  }
}

module.exports = new OwnerService();
