/**
 * Society360 - Vendor and Contractor Management Service
 * Manages vendor directory, categories, and service work history with ratings.
 */

const db = require('../database/databaseService');
const auditService = require('./auditService');
const validationService = require('./validationService');

const SERVICE_CATEGORIES = [
  'Lift maintenance',
  'Electrical',
  'Plumbing',
  'Gardening',
  'Housekeeping',
  'Water supply',
  'Fire safety',
  'Generator',
  'Civil works',
  'Other'
];

class VendorService {
  getCategories() {
    return SERVICE_CATEGORIES;
  }

  async getAll() {
    return db.getAll('Vendors');
  }

  async getById(vendorId) {
    const vendor = await db.getById('Vendors', vendorId);
    if (!vendor) return null;

    const history = await db.find('Vendor_History', { VendorID: vendorId });
    return {
      ...vendor,
      history: history.sort((a, b) => new Date(b.WorkDate || 0) - new Date(a.WorkDate || 0))
    };
  }

  async create(data, adminUser) {
    if (!data.VendorName || !data.VendorName.trim()) {
      throw new Error('VendorName is required');
    }
    if (!data.Mobile || !validationService.isValidMobile(data.Mobile)) {
      throw new Error('Valid 10-digit primary mobile number is required');
    }

    const record = await db.insert('Vendors', {
      VendorName: data.VendorName.trim(),
      ServiceCategory: data.ServiceCategory || 'Other',
      ContactPerson: data.ContactPerson ? data.ContactPerson.trim() : '',
      Mobile: data.Mobile.trim(),
      AlternateMobile: data.AlternateMobile ? data.AlternateMobile.trim() : '',
      Email: data.Email ? data.Email.trim().toLowerCase() : '',
      Address: data.Address ? data.Address.trim() : '',
      GSTNumber: data.GSTNumber ? data.GSTNumber.trim().toUpperCase() : '',
      Status: data.Status || 'ACTIVE'
    }, adminUser.UserID);

    await auditService.logAction({
      userId: adminUser.UserID,
      role: adminUser.Role,
      action: 'CREATE_VENDOR',
      module: 'VENDORS',
      recordId: record.VendorID,
      result: 'SUCCESS',
      details: `Created vendor ${record.VendorName} (${record.ServiceCategory})`
    });

    return record;
  }

  async logWorkHistory(vendorId, data, adminUser) {
    const vendor = await db.getById('Vendors', vendorId);
    if (!vendor) throw new Error('Vendor not found');

    const rating = parseInt(data.Rating, 10);
    const validRating = (!isNaN(rating) && rating >= 1 && rating <= 5) ? rating : 5;

    const historyRecord = await db.insert('Vendor_History', {
      VendorID: vendorId,
      WorkDate: data.WorkDate || new Date().toISOString().split('T')[0],
      WorkDescription: data.WorkDescription || 'Service order completed',
      Amount: parseFloat(data.Amount) || 0,
      Rating: validRating,
      Remarks: data.Remarks || '',
      AttachmentID: data.AttachmentID || ''
    }, adminUser.UserID);

    await auditService.logAction({
      userId: adminUser.UserID,
      role: adminUser.Role,
      action: 'LOG_VENDOR_WORK',
      module: 'VENDORS',
      recordId: historyRecord.HistoryID,
      result: 'SUCCESS',
      details: `Logged work for vendor ${vendor.VendorName}: ${historyRecord.WorkDescription} (Rs. ${historyRecord.Amount}, Rating: ${validRating}/5)`
    });

    return historyRecord;
  }

  async update(vendorId, updates, adminUser) {
    const existing = await db.getById('Vendors', vendorId);
    if (!existing) {
      throw new Error(`Vendor not found with ID ${vendorId}`);
    }

    const cleanUpdates = {};

    if (updates.VendorName !== undefined) {
      const name = validationService.sanitizeFormulaInput(String(updates.VendorName).trim());
      if (!name) throw new Error('Company / Vendor Name cannot be empty');
      cleanUpdates.VendorName = name;
    }

    if (updates.ServiceCategory !== undefined) {
      cleanUpdates.ServiceCategory = updates.ServiceCategory || 'Other';
    }

    if (updates.ContactPerson !== undefined) {
      cleanUpdates.ContactPerson = validationService.sanitizeFormulaInput(String(updates.ContactPerson).trim());
    }

    if (updates.Mobile !== undefined) {
      const mobile = String(updates.Mobile).trim();
      if (!mobile || !validationService.isValidMobile(mobile)) {
        throw new Error('Valid 10-digit primary mobile number is required');
      }
      cleanUpdates.Mobile = mobile;
    }

    if (updates.AlternateMobile !== undefined) {
      cleanUpdates.AlternateMobile = String(updates.AlternateMobile).trim();
    }

    if (updates.Email !== undefined) {
      const email = String(updates.Email).trim().toLowerCase();
      if (email && !validationService.isValidEmail(email)) {
        throw new Error('Invalid email address format');
      }
      cleanUpdates.Email = email;
    }

    if (updates.Address !== undefined) {
      cleanUpdates.Address = validationService.sanitizeFormulaInput(String(updates.Address).trim());
    }

    if (updates.GSTNumber !== undefined) {
      cleanUpdates.GSTNumber = String(updates.GSTNumber).trim().toUpperCase();
    }

    if (updates.Status !== undefined) {
      cleanUpdates.Status = updates.Status;
    }

    const updated = await db.update('Vendors', vendorId, cleanUpdates, adminUser.UserID);

    await auditService.logAction({
      userId: adminUser.UserID,
      role: adminUser.Role,
      action: 'UPDATE_VENDOR',
      module: 'VENDORS',
      recordId: vendorId,
      result: 'SUCCESS',
      details: `Updated vendor ${updated.VendorName || existing.VendorName} (${Object.keys(cleanUpdates).join(', ')})`
    });

    return updated;
  }

  async delete(vendorId, adminUser) {
    const vendor = await db.getById('Vendors', vendorId);
    if (!vendor) {
      throw new Error(`Vendor not found with ID ${vendorId}`);
    }

    // Anti-Data Loss Protection Barrier:
    // 1. Check for Active AMC contracts
    const allAmcs = await db.getAll('AMC_Records');
    const activeAmcs = allAmcs.filter(a => a.VendorID === vendorId && (a.RenewalStatus === 'ACTIVE' || a.Status === 'ACTIVE'));

    // 2. Check for active/pending maintenance schedules
    const allMaintenance = await db.getAll('Maintenance');
    const pendingMaintenance = allMaintenance.filter(m => m.VendorID === vendorId && (m.Status === 'SCHEDULED' || m.Status === 'OVERDUE' || m.Status === 'IN_PROGRESS'));

    if (activeAmcs.length > 0 || pendingMaintenance.length > 0) {
      const blockers = [];
      if (activeAmcs.length > 0) {
        blockers.push(`${activeAmcs.length} active AMC contract(s)`);
      }
      if (pendingMaintenance.length > 0) {
        blockers.push(`${pendingMaintenance.length} pending maintenance task(s)`);
      }

      throw new Error(
        `Cannot delete Vendor "${vendor.VendorName}" because they are currently associated with: ${blockers.join(' and ')}. ` +
        `Please terminate, complete, or reassign these contracts and tasks before deleting this vendor, or change vendor status to INACTIVE.`
      );
    }

    // Cleanly delete from Vendors table
    await db.delete('Vendors', vendorId);

    await auditService.logAction({
      userId: adminUser.UserID,
      role: adminUser.Role,
      action: 'DELETE_VENDOR',
      module: 'VENDORS',
      recordId: vendorId,
      result: 'SUCCESS',
      details: `Deleted vendor: ${vendor.VendorName} (${vendor.ServiceCategory})`
    });

    return {
      deleted: true,
      vendorId,
      vendorName: vendor.VendorName
    };
  }
}

module.exports = new VendorService();
