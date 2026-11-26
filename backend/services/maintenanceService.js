/**
 * Society360 - Maintenance & AMC Management Service
 * Manages society assets, recurring maintenance schedules, overdue tracking,
 * and Annual Maintenance Contracts (AMC).
 */

const db = require('../database/databaseService');
const auditService = require('./auditService');
const validationService = require('./validationService');

class MaintenanceService {
  /**
   * ===============================
   * ASSET MAINTENANCE
   * ===============================
   */
  async getAllMaintenance() {
    const list = await db.getAll('Maintenance');
    const vendors = await db.getAll('Vendors');
    const vendorMap = new Map(vendors.map(v => [v.VendorID, v.VendorName]));

    return list.map(m => ({
      ...m,
      VendorName: vendorMap.get(m.VendorID) || 'Unassigned'
    })).sort((a, b) => new Date(a.NextDueDate || 0) - new Date(b.NextDueDate || 0));
  }

  async getOverdueMaintenance() {
    const all = await this.getAllMaintenance();
    const today = new Date().toISOString().split('T')[0];

    return all.filter(m => m.NextDueDate && m.NextDueDate < today && m.Status !== 'COMPLETED');
  }

  async createMaintenance(data, adminUser) {
    if (!data.AssetName || !data.AssetName.trim()) {
      throw new Error('AssetName is required');
    }
    if (!data.NextDueDate || !validationService.isValidDate(data.NextDueDate)) {
      throw new Error('Valid NextDueDate is required');
    }

    const record = await db.insert('Maintenance', {
      Category: data.Category || 'Other',
      AssetName: data.AssetName.trim(),
      Location: data.Location ? data.Location.trim() : 'Common Premises',
      Frequency: data.Frequency || 'Monthly',
      LastServiceDate: data.LastServiceDate || '',
      NextDueDate: data.NextDueDate,
      VendorID: data.VendorID || '',
      Status: data.Status || 'PENDING',
      Remarks: data.Remarks || ''
    }, adminUser.UserID);

    await auditService.logAction({
      userId: adminUser.UserID,
      role: adminUser.Role,
      action: 'CREATE_MAINTENANCE',
      module: 'MAINTENANCE',
      recordId: record.MaintenanceID,
      result: 'SUCCESS',
      details: `Created maintenance task: ${record.AssetName} (${record.Frequency}) due on ${record.NextDueDate}`
    });

    return record;
  }

  async recordServiceCompletion(maintenanceId, { serviceDate, nextDueDate, remarks, cost }, adminUser) {
    const m = await db.getById('Maintenance', maintenanceId);
    if (!m) throw new Error('Maintenance task not found');

    const sDate = serviceDate || new Date().toISOString().split('T')[0];
    const updated = await db.update('Maintenance', maintenanceId, {
      LastServiceDate: sDate,
      NextDueDate: nextDueDate || m.NextDueDate,
      Status: 'COMPLETED',
      Remarks: remarks || m.Remarks
    }, adminUser.UserID);

    await auditService.logAction({
      userId: adminUser.UserID,
      role: adminUser.Role,
      action: 'COMPLETE_MAINTENANCE',
      module: 'MAINTENANCE',
      recordId: maintenanceId,
      result: 'SUCCESS',
      details: `Completed maintenance for ${m.AssetName} on ${sDate}. Next due: ${nextDueDate}`
    });

    return updated;
  }

  async getById(maintenanceId) {
    const task = await db.getById('Maintenance', maintenanceId);
    if (!task) return null;
    let vendorName = 'Unassigned';
    if (task.VendorID) {
      const v = await db.getById('Vendors', task.VendorID);
      if (v) vendorName = v.VendorName;
    }
    return { ...task, VendorName: vendorName };
  }

  async updateMaintenance(maintenanceId, updates, adminUser) {
    const existing = await db.getById('Maintenance', maintenanceId);
    if (!existing) {
      throw new Error(`Maintenance task not found with ID ${maintenanceId}`);
    }

    const cleanUpdates = {};

    if (updates.AssetName !== undefined) {
      const name = validationService.sanitizeFormulaInput(String(updates.AssetName).trim());
      if (!name) throw new Error('AssetName cannot be empty');
      cleanUpdates.AssetName = name;
    }

    if (updates.Category !== undefined) {
      cleanUpdates.Category = updates.Category || 'Other';
    }

    if (updates.Location !== undefined) {
      cleanUpdates.Location = validationService.sanitizeFormulaInput(String(updates.Location).trim());
    }

    if (updates.Frequency !== undefined) {
      cleanUpdates.Frequency = updates.Frequency || 'Monthly';
    }

    if (updates.NextDueDate !== undefined) {
      if (!validationService.isValidDate(updates.NextDueDate)) {
        throw new Error('Valid NextDueDate is required');
      }
      cleanUpdates.NextDueDate = updates.NextDueDate;
    }

    if (updates.LastServiceDate !== undefined) {
      cleanUpdates.LastServiceDate = updates.LastServiceDate;
    }

    if (updates.VendorID !== undefined) {
      cleanUpdates.VendorID = updates.VendorID || '';
    }

    if (updates.Status !== undefined) {
      cleanUpdates.Status = updates.Status;
    }

    if (updates.Remarks !== undefined) {
      cleanUpdates.Remarks = validationService.sanitizeFormulaInput(String(updates.Remarks).trim());
    }

    const updated = await db.update('Maintenance', maintenanceId, cleanUpdates, adminUser.UserID);

    await auditService.logAction({
      userId: adminUser.UserID,
      role: adminUser.Role,
      action: 'UPDATE_MAINTENANCE',
      module: 'MAINTENANCE',
      recordId: maintenanceId,
      result: 'SUCCESS',
      details: `Updated maintenance task ${updated.AssetName || existing.AssetName}`
    });

    return updated;
  }

  async deleteMaintenance(maintenanceId, adminUser) {
    const existing = await db.getById('Maintenance', maintenanceId);
    if (!existing) {
      throw new Error(`Maintenance task not found with ID ${maintenanceId}`);
    }

    await db.delete('Maintenance', maintenanceId);

    await auditService.logAction({
      userId: adminUser.UserID,
      role: adminUser.Role,
      action: 'DELETE_MAINTENANCE',
      module: 'MAINTENANCE',
      recordId: maintenanceId,
      result: 'SUCCESS',
      details: `Deleted maintenance task: ${existing.AssetName} (${existing.Category})`
    });

    return {
      deleted: true,
      maintenanceId,
      assetName: existing.AssetName
    };
  }

  /**
   * ===============================
   * AMC CONTRACTS
   * ===============================
   */
  async getAllAMC() {
    const amcs = await db.getAll('AMC_Records');
    const vendors = await db.getAll('Vendors');
    const vendorMap = new Map(vendors.map(v => [v.VendorID, v.VendorName]));

    return amcs.map(a => ({
      ...a,
      VendorName: vendorMap.get(a.VendorID) || 'Unassigned'
    })).sort((a, b) => new Date(a.EndDate || 0) - new Date(b.EndDate || 0));
  }

  async createAMC(data, adminUser) {
    if (!data.Equipment || !data.Equipment.trim()) {
      throw new Error('Equipment is required');
    }
    if (!data.StartDate || !data.EndDate) {
      throw new Error('StartDate and EndDate are required');
    }

    const record = await db.insert('AMC_Records', {
      VendorID: data.VendorID || '',
      Equipment: data.Equipment.trim(),
      StartDate: data.StartDate,
      EndDate: data.EndDate,
      ContractAmount: parseFloat(data.ContractAmount) || 0,
      RenewalStatus: data.RenewalStatus || 'ACTIVE',
      DocumentID: data.DocumentID || '',
      Remarks: data.Remarks || ''
    }, adminUser.UserID);

    await auditService.logAction({
      userId: adminUser.UserID,
      role: adminUser.Role,
      action: 'CREATE_AMC',
      module: 'AMC',
      recordId: record.AMC_ID,
      result: 'SUCCESS',
      details: `Registered AMC for ${record.Equipment} (Valid: ${record.StartDate} to ${record.EndDate})`
    });

    return record;
  }

  async getExpiringAMC(daysThreshold = 90) {
    const all = await this.getAllAMC();
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const expired = [];
    const within30 = [];
    const within60 = [];
    const within90 = [];

    for (const a of all) {
      if (!a.EndDate) continue;
      const end = new Date(a.EndDate);
      end.setHours(0, 0, 0, 0);

      const diffDays = Math.ceil((end.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
      const item = { ...a, DaysRemaining: diffDays };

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

  async getAMCById(amcId) {
    const amc = await db.getById('AMC_Records', amcId);
    if (!amc) return null;
    let vendorName = 'Unassigned';
    if (amc.VendorID) {
      const v = await db.getById('Vendors', amc.VendorID);
      if (v) vendorName = v.VendorName;
    }
    return { ...amc, VendorName: vendorName };
  }

  async updateAMC(amcId, updates, adminUser) {
    const existing = await db.getById('AMC_Records', amcId);
    if (!existing) {
      throw new Error(`AMC record not found with ID ${amcId}`);
    }

    const cleanUpdates = {};

    if (updates.Equipment !== undefined) {
      const eq = validationService.sanitizeFormulaInput(String(updates.Equipment).trim());
      if (!eq) throw new Error('Equipment / Asset name cannot be empty');
      cleanUpdates.Equipment = eq;
    }

    if (updates.VendorID !== undefined) {
      cleanUpdates.VendorID = updates.VendorID || '';
    }

    if (updates.StartDate !== undefined) {
      if (!validationService.isValidDate(updates.StartDate)) {
        throw new Error('Valid StartDate is required');
      }
      cleanUpdates.StartDate = updates.StartDate;
    }

    if (updates.EndDate !== undefined) {
      if (!validationService.isValidDate(updates.EndDate)) {
        throw new Error('Valid EndDate is required');
      }
      cleanUpdates.EndDate = updates.EndDate;
    }

    if (updates.ContractAmount !== undefined) {
      const amt = parseFloat(updates.ContractAmount);
      cleanUpdates.ContractAmount = isNaN(amt) ? 0 : Math.max(0, amt);
    }

    if (updates.RenewalStatus !== undefined) {
      cleanUpdates.RenewalStatus = updates.RenewalStatus;
    }

    if (updates.DocumentID !== undefined) {
      cleanUpdates.DocumentID = updates.DocumentID;
    }

    if (updates.Remarks !== undefined) {
      cleanUpdates.Remarks = validationService.sanitizeFormulaInput(String(updates.Remarks).trim());
    }

    const updated = await db.update('AMC_Records', amcId, cleanUpdates, adminUser.UserID);

    await auditService.logAction({
      userId: adminUser.UserID,
      role: adminUser.Role,
      action: 'UPDATE_AMC',
      module: 'AMC',
      recordId: amcId,
      result: 'SUCCESS',
      details: `Updated AMC contract for ${updated.Equipment || existing.Equipment} (${updated.RenewalStatus || existing.RenewalStatus})`
    });

    return updated;
  }

  async deleteAMC(amcId, adminUser) {
    const existing = await db.getById('AMC_Records', amcId);
    if (!existing) {
      throw new Error(`AMC record not found with ID ${amcId}`);
    }

    await db.delete('AMC_Records', amcId);

    await auditService.logAction({
      userId: adminUser.UserID,
      role: adminUser.Role,
      action: 'DELETE_AMC',
      module: 'AMC',
      recordId: amcId,
      result: 'SUCCESS',
      details: `Deleted AMC contract: ${existing.Equipment} (VendorID: ${existing.VendorID || 'None'})`
    });

    return {
      deleted: true,
      amcId,
      equipment: existing.Equipment
    };
  }
}

module.exports = new MaintenanceService();
