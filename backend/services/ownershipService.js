/**
 * Society360 - Ownership & Ownership Transfer Service
 * Enforces joint ownership percentage validation, single primary owner,
 * historical ownership preservation, and decoupled tenant occupancy.
 */

const db = require('../database/databaseService');
const auditService = require('./auditService');
const validationService = require('./validationService');
const ownerService = require('./ownerService');

class OwnershipService {
  /**
   * Validate joint ownership shares and primary owner requirement
   */
  validateOwnersList(ownersList) {
    if (!Array.isArray(ownersList) || ownersList.length === 0) {
      throw new Error('At least one owner must be specified');
    }

    let totalShare = 0;
    let primaryOwnerCount = 0;

    for (const item of ownersList) {
      if (!item.OwnerID) {
        throw new Error('Each owner entry must have a valid OwnerID');
      }
      const share = parseFloat(item.OwnershipShare);
      if (isNaN(share) || share <= 0 || share > 100) {
        throw new Error(`Invalid ownership share: ${item.OwnershipShare}. Must be between 0 and 100%`);
      }
      totalShare += share;

      const isPrimary = String(item.IsPrimaryOwner).toUpperCase() === 'TRUE' || item.IsPrimaryOwner === true;
      if (isPrimary) {
        primaryOwnerCount++;
      }
    }

    // Shares must sum to 100% (allowing small floating point epsilon)
    if (Math.abs(totalShare - 100) > 0.01) {
      throw new Error(`Total ownership share must equal 100%. Current sum: ${totalShare}%`);
    }

    // Exactly one primary owner is required
    if (primaryOwnerCount !== 1) {
      throw new Error(`Exactly one primary owner must be designated. Found: ${primaryOwnerCount}`);
    }

    return true;
  }

  /**
   * Get current active owners for a flat with enriched profile information
   */
  async getCurrentOwners(flatId) {
    const flatOwners = await db.find('Flat_Owners', { FlatID: flatId, Status: 'CURRENT' });
    const allProfiles = await db.getAll('Owner_Profiles');
    const profileMap = new Map(allProfiles.map(p => [p.OwnerID, p]));

    return flatOwners.map(fo => {
      const profile = profileMap.get(fo.OwnerID) || {};
      return {
        ...fo,
        FullName: profile.FullName || 'Unknown Owner',
        Mobile: profile.Mobile || '',
        AlternateMobile: profile.AlternateMobile || '',
        Email: profile.Email || '',
        Address: profile.Address || '',
        IdentityDocumentReference: profile.IdentityDocumentReference || ''
      };
    });
  }

  /**
   * Get complete chronological ownership history for a flat
   */
  async getOwnershipHistory(flatId) {
    const allFlatOwners = await db.find('Flat_Owners', { FlatID: flatId });
    const allProfiles = await db.getAll('Owner_Profiles');
    const profileMap = new Map(allProfiles.map(p => [p.OwnerID, p]));

    const enriched = allFlatOwners.map(fo => {
      const profile = profileMap.get(fo.OwnerID) || {};
      return {
        ...fo,
        FullName: profile.FullName || 'Unknown Owner',
        Mobile: profile.Mobile || '',
        Email: profile.Email || ''
      };
    });

    // Sort chronologically by EffectiveFrom
    return enriched.sort((a, b) => {
      const dateA = new Date(a.EffectiveFrom || 0).getTime();
      const dateB = new Date(b.EffectiveFrom || 0).getTime();
      return dateB - dateA;
    });
  }

  /**
   * Get transfer transactions for a flat
   */
  async getTransfers(flatId) {
    const transfers = await db.find('Ownership_Transfers', { FlatID: flatId });
    return transfers.sort((a, b) => new Date(b.TransferDate || 0) - new Date(a.TransferDate || 0));
  }

  /**
   * Assign initial ownership to a flat (used during flat setup)
   */
  async assignInitialOwnership(flatId, ownersList, effectiveDate, adminUser) {
    this.validateOwnersList(ownersList);
    const effDate = effectiveDate || new Date().toISOString().split('T')[0];

    // Check if flat already has active owners
    const currentOwners = await this.getCurrentOwners(flatId);
    if (currentOwners.length > 0) {
      throw new Error('Flat already has active ownership. Please use Transfer Ownership workflow.');
    }

    const createdRecords = [];
    for (const item of ownersList) {
      const record = await db.insert('Flat_Owners', {
        FlatID: flatId,
        OwnerID: item.OwnerID,
        OwnershipShare: parseFloat(item.OwnershipShare),
        IsPrimaryOwner: String(item.IsPrimaryOwner).toUpperCase() === 'TRUE' || item.IsPrimaryOwner === true ? 'TRUE' : 'FALSE',
        EffectiveFrom: effDate,
        EffectiveTo: '',
        TransferReference: 'INITIAL_ASSIGNMENT',
        Status: 'CURRENT',
        CreatedBy: adminUser.UserID
      }, adminUser.UserID);
      createdRecords.push(record);
    }

    await auditService.logAction({
      userId: adminUser.UserID,
      role: adminUser.Role,
      action: 'ASSIGN_INITIAL_OWNERSHIP',
      module: 'OWNERSHIP',
      recordId: flatId,
      result: 'SUCCESS',
      details: `Assigned initial ownership to flat ${flatId} with ${ownersList.length} owner(s)`
    });

    return createdRecords;
  }

  /**
   * Execute Ownership Transfer Workflow (Section 6 of SRS)
   * Handled as one validated logical transaction using LockService write serialization.
   * STRICT DECOUPLING: Does NOT alter tenant occupancies, complaints, or visitor logs!
   */
  async transferOwnership({
    flatId,
    transferType = 'SALE',
    transferDate,
    newOwners,
    transferDocumentId = '',
    remarks = '',
    adminUser
  }) {
    // 1. Validation
    if (!flatId) throw new Error('FlatID is required');
    if (!validationService.isValidDate(transferDate)) {
      throw new Error('A valid ISO transfer date (YYYY-MM-DD) is required');
    }
    const allowedTypes = ['SALE', 'GIFT', 'INHERITANCE', 'FAMILY_TRANSFER', 'OTHER'];
    if (!allowedTypes.includes(transferType.toUpperCase())) {
      throw new Error(`Invalid transfer type: ${transferType}. Allowed: ${allowedTypes.join(', ')}`);
    }

    this.validateOwnersList(newOwners);

    // 2. Fetch current ownership records to close
    const currentOwners = await db.find('Flat_Owners', { FlatID: flatId, Status: 'CURRENT' });
    const previousOwnershipIDs = currentOwners.map(o => o.OwnershipID);

    // 3. Create Transfer Record
    const transferId = db.generateUUID('TRF');
    const newOwnershipIDs = [];

    // 4. Close current ownerships (Set EffectiveTo and Status = HISTORICAL)
    for (const curr of currentOwners) {
      await db.update('Flat_Owners', curr.OwnershipID, {
        EffectiveTo: transferDate,
        Status: 'HISTORICAL'
      }, adminUser.UserID);
    }

    // 5. Create new ownership records
    for (const item of newOwners) {
      const newRec = await db.insert('Flat_Owners', {
        FlatID: flatId,
        OwnerID: item.OwnerID,
        OwnershipShare: parseFloat(item.OwnershipShare),
        IsPrimaryOwner: String(item.IsPrimaryOwner).toUpperCase() === 'TRUE' || item.IsPrimaryOwner === true ? 'TRUE' : 'FALSE',
        EffectiveFrom: transferDate,
        EffectiveTo: '',
        TransferReference: transferId,
        Status: 'CURRENT',
        CreatedBy: adminUser.UserID
      }, adminUser.UserID);
      newOwnershipIDs.push(newRec.OwnershipID);
    }

    // 6. Record in Ownership_Transfers
    const transferRecord = await db.insert('Ownership_Transfers', {
      TransferID: transferId,
      FlatID: flatId,
      TransferDate: transferDate,
      TransferType: transferType.toUpperCase(),
      PreviousOwnershipIDs: previousOwnershipIDs.join(','),
      NewOwnershipIDs: newOwnershipIDs.join(','),
      TransferDocumentID: transferDocumentId || '',
      Remarks: remarks || 'Ownership transferred',
      ProcessedBy: adminUser.UserID,
      ProcessedAt: new Date().toISOString(),
      Status: 'COMPLETED'
    }, adminUser.UserID);

    // 7. Audit Logging
    await auditService.logAction({
      userId: adminUser.UserID,
      role: adminUser.Role,
      action: 'OWNERSHIP_TRANSFER',
      module: 'OWNERSHIP',
      recordId: transferId,
      result: 'SUCCESS',
      details: `Transferred flat ${flatId} via ${transferType}. Previous owners: [${previousOwnershipIDs.join(', ')}], New owners: [${newOwnershipIDs.join(', ')}]`
    });

    return {
      transferRecord,
      previousOwnershipIDs,
      newOwnershipIDs
    };
  }

  async seedDefaultOwnerships() {
    const existing = await db.getAll('Flat_Owners');
    if (existing.length > 0) return existing;

    // Seed Flat A-101 (Joint Ownership: Amit Shah 60% Primary, Neeta Shah 40%)
    const a101Owners = [
      {
        OwnershipID: 'own_rel_101_1',
        FlatID: 'flat-a101',
        OwnerID: 'own_001',
        OwnershipShare: 60,
        IsPrimaryOwner: 'TRUE',
        EffectiveFrom: '2023-01-01',
        EffectiveTo: '',
        TransferReference: 'INITIAL',
        Status: 'CURRENT',
        CreatedBy: 'SYSTEM'
      },
      {
        OwnershipID: 'own_rel_101_2',
        FlatID: 'flat-a101',
        OwnerID: 'own_002',
        OwnershipShare: 40,
        IsPrimaryOwner: 'FALSE',
        EffectiveFrom: '2023-01-01',
        EffectiveTo: '',
        TransferReference: 'INITIAL',
        Status: 'CURRENT',
        CreatedBy: 'SYSTEM'
      }
    ];

    // Seed Flat A-102 (Sole Ownership: Rajesh Patel 100% Primary)
    const a102Owner = [
      {
        OwnershipID: 'own_rel_102_1',
        FlatID: 'flat-a102',
        OwnerID: 'own_003',
        OwnershipShare: 100,
        IsPrimaryOwner: 'TRUE',
        EffectiveFrom: '2020-01-01',
        EffectiveTo: '',
        TransferReference: 'INITIAL',
        Status: 'CURRENT',
        CreatedBy: 'SYSTEM'
      }
    ];

    await db.batchInsert('Flat_Owners', [...a101Owners, ...a102Owner], 'SYSTEM');
    return [...a101Owners, ...a102Owner];
  }
}

module.exports = new OwnershipService();
