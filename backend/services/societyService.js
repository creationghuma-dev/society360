/**
 * Society360 - Society Configuration Service
 */

const db = require('../database/databaseService');
const auditService = require('./auditService');
const defaultConfig = require('../../config/society-config.json');

class SocietyService {
  async getConfig() {
    const configs = await db.getAll('Society_Config');
    if (configs.length === 0) {
      // Seed default society config
      const seeded = await db.insert('Society_Config', {
        SocietyID: defaultConfig.SocietyID,
        SocietyName: defaultConfig.SocietyName,
        Address: defaultConfig.Address,
        City: defaultConfig.City,
        State: defaultConfig.State,
        PINCode: defaultConfig.PINCode,
        Contact: defaultConfig.Contact,
        Email: defaultConfig.Email,
        LogoFileID: defaultConfig.LogoFileID || '',
        TimeZone: defaultConfig.TimeZone || 'Asia/Kolkata'
      }, 'SYSTEM');
      return seeded;
    }
    return configs[0];
  }

  async updateConfig(updates, userId = 'ADMIN') {
    const config = await this.getConfig();
    const updated = await db.update('Society_Config', config.SocietyID, updates, userId);
    await auditService.logAction({
      userId,
      role: 'ADMIN',
      action: 'UPDATE_CONFIG',
      module: 'SOCIETY',
      recordId: config.SocietyID,
      result: 'SUCCESS',
      details: 'Updated society configuration details'
    });
    return updated;
  }

  async getDashboardSummary() {
    const flats = await db.getAll('Flats');
    const occupancies = await db.getAll('Occupancies');
    const visitors = await db.getAll('Visitor_Log');
    const complaints = await db.getAll('Complaints');
    const maintenance = await db.getAll('Maintenance');
    const amc = await db.getAll('AMC_Records');
    const vendors = await db.getAll('Vendors');

    const totalFlats = flats.length;
    const occupiedFlats = flats.filter(f => f.OccupancyStatus && f.OccupancyStatus !== 'VACANT').length;
    const vacantFlats = flats.filter(f => !f.OccupancyStatus || f.OccupancyStatus === 'VACANT').length;
    const ownerOccupied = flats.filter(f => f.OccupancyStatus === 'OWNER_OCCUPIED').length;
    const tenantOccupied = flats.filter(f => f.OccupancyStatus === 'TENANT_OCCUPIED').length;

    // Visitors inside right now
    const visitorsInside = visitors.filter(v => v.Status === 'INSIDE').length;

    // Open complaints
    const pendingComplaints = complaints.filter(c => c.Status !== 'CLOSED' && c.Status !== 'RESOLVED').length;

    // Overdue maintenance
    const today = new Date().toISOString().split('T')[0];
    const overdueMaintenance = maintenance.filter(m => m.NextDueDate && m.NextDueDate < today && m.Status !== 'COMPLETED').length;

    // Active AMC
    const activeAMC = amc.filter(a => a.RenewalStatus === 'ACTIVE' || (!a.EndDate || a.EndDate >= today)).length;

    return {
      totalFlats,
      occupiedFlats,
      vacantFlats,
      ownerOccupied,
      tenantOccupied,
      visitorsInside,
      pendingComplaints,
      overdueMaintenance,
      activeAMC,
      totalVendors: vendors.length
    };
  }
}

module.exports = new SocietyService();
