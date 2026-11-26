/**
 * Society360 - Society Historical Milestone Archive Service
 */

const db = require('../database/databaseService');
const auditService = require('./auditService');
const validationService = require('./validationService');

class HistoryService {
  async getAll(category = '') {
    const list = await db.getAll('Society_History');
    const vendors = await db.getAll('Vendors');
    const vendorMap = new Map(vendors.map(v => [v.VendorID, v.VendorName]));

    let enriched = list.map(h => ({
      ...h,
      VendorName: vendorMap.get(h.VendorID) || '—'
    }));

    if (category) {
      enriched = enriched.filter(h => h.Category.toLowerCase() === category.toLowerCase());
    }

    return enriched.sort((a, b) => new Date(b.Date || 0) - new Date(a.Date || 0));
  }

  async addRecord(data, adminUser) {
    if (!data.Title || !data.Title.trim()) {
      throw new Error('Title is required');
    }
    if (!data.Date || !validationService.isValidDate(data.Date)) {
      throw new Error('Valid milestone date is required');
    }

    const record = await db.insert('Society_History', {
      Date: data.Date,
      Category: data.Category || 'Major Infrastructure',
      Title: data.Title.trim(),
      Description: data.Description ? data.Description.trim() : '',
      VendorID: data.VendorID || '',
      Amount: parseFloat(data.Amount) || 0,
      DocumentID: data.DocumentID || '',
      CreatedBy: adminUser.UserID
    }, adminUser.UserID);

    await auditService.logAction({
      userId: adminUser.UserID,
      role: adminUser.Role,
      action: 'ADD_SOCIETY_HISTORY',
      module: 'HISTORY',
      recordId: record.HistoryID,
      result: 'SUCCESS',
      details: `Added society milestone: "${record.Title}" (${record.Date})`
    });

    return record;
  }
}

module.exports = new HistoryService();
