/**
 * Society360 - Reporting, Visual Analytics & CSV Export Service
 * Generates role-tailored dashboard telemetry and RFC-4180 compliant CSV exports.
 */

const db = require('../database/databaseService');
const societyService = require('./societyService');
const flatService = require('./flatService');
const ownershipService = require('./ownershipService');
const occupancyService = require('./occupancyService');
const visitorService = require('./visitorService');
const maintenanceService = require('./maintenanceService');
const complaintService = require('./complaintService');
const expenseService = require('./expenseService');

class ReportService {
  /**
   * Helper to format rows as clean, quoted RFC-4180 CSV
   */
  convertToCSV(headers, rows) {
    const escapeCell = (val) => {
      if (val === null || val === undefined) return '""';
      const str = String(val).replace(/"/g, '""');
      return `"${str}"`;
    };

    const headerLine = headers.map(escapeCell).join(',');
    const dataLines = rows.map(r => headers.map(h => escapeCell(r[h])).join(','));

    return [headerLine, ...dataLines].join('\r\n');
  }

  /**
   * Export database modules to CSV with role-based filtering
   */
  async exportModule(moduleName, filters = {}, user) {
    switch (moduleName.toLowerCase()) {
      case 'flats': {
        const flats = await flatService.getAll(filters.buildingId);
        const headers = ['FlatID', 'BuildingID', 'FlatNumber', 'Floor', 'FlatType', 'OccupancyStatus', 'Status'];
        return { filename: `Flats_Export_${Date.now()}.csv`, csv: this.convertToCSV(headers, flats) };
      }
      case 'owners': {
        const owners = await db.getAll('Owner_Profiles');
        const headers = ['OwnerID', 'FullName', 'Mobile', 'AlternateMobile', 'Email', 'Address', 'Status'];
        return { filename: `Owner_Profiles_${Date.now()}.csv`, csv: this.convertToCSV(headers, owners) };
      }
      case 'visitors': {
        let logs = await visitorService.searchVisitors({
          query: filters.q,
          flatId: user.Role === 'RESIDENT' ? user.FlatID : filters.flatId,
          status: filters.status
        });
        const headers = ['LogID', 'VisitorName', 'Mobile', 'VisitorType', 'Purpose', 'FlatNumber', 'BuildingName', 'EntryTime', 'ExitTime', 'Status'];
        return { filename: `Visitor_Gate_Log_${Date.now()}.csv`, csv: this.convertToCSV(headers, logs) };
      }
      case 'complaints': {
        const complaints = await complaintService.getComplaints(user);
        const headers = ['ComplaintID', 'FlatNumber', 'Category', 'Description', 'Priority', 'AssignedTo', 'Status', 'CreatedAt', 'ClosedAt'];
        return { filename: `Complaints_${Date.now()}.csv`, csv: this.convertToCSV(headers, complaints) };
      }
      case 'expenses': {
        // Enforce financial privacy
        if (user.Role === 'RESIDENT' || user.Role === 'GUARD') {
          throw new Error('Access to financial export is forbidden');
        }
        const expenses = await expenseService.getAll(user, filters);
        const headers = ['ExpenseID', 'ExpenseDate', 'Category', 'Description', 'VendorName', 'PaymentMode', 'Amount', 'ApprovedBy'];
        return { filename: `Society_Expenses_${Date.now()}.csv`, csv: this.convertToCSV(headers, expenses) };
      }
      case 'maintenance': {
        const tasks = await maintenanceService.getAllMaintenance();
        const headers = ['MaintenanceID', 'AssetName', 'Category', 'Location', 'Frequency', 'LastServiceDate', 'NextDueDate', 'VendorName', 'Status'];
        return { filename: `Maintenance_Schedule_${Date.now()}.csv`, csv: this.convertToCSV(headers, tasks) };
      }
      case 'amc': {
        const amcs = await maintenanceService.getAllAMC();
        const headers = ['AMC_ID', 'Equipment', 'VendorName', 'StartDate', 'EndDate', 'ContractAmount', 'RenewalStatus', 'Remarks'];
        return { filename: `AMC_Contracts_${Date.now()}.csv`, csv: this.convertToCSV(headers, amcs) };
      }
      default:
        throw new Error(`Unsupported export module: ${moduleName}`);
    }
  }

  /**
   * Get telemetry dataset for Chart.js visual analytics
   */
  async getChartData(user) {
    const flats = await db.getAll('Flats');
    const expenses = (user.Role !== 'RESIDENT' && user.Role !== 'GUARD') ? await db.getAll('Expenses') : [];
    const visitors = await db.getAll('Visitor_Log');

    // 1. Flat Occupancy Breakdown (Donut Chart)
    const occupancyBreakdown = {
      OWNER_OCCUPIED: flats.filter(f => f.OccupancyStatus === 'OWNER_OCCUPIED').length,
      TENANT_OCCUPIED: flats.filter(f => f.OccupancyStatus === 'TENANT_OCCUPIED').length,
      VACANT: flats.filter(f => !f.OccupancyStatus || f.OccupancyStatus === 'VACANT').length
    };

    // 2. Expenses Category Breakdown (Bar / Donut Chart)
    const expenseBreakdown = {};
    for (const e of expenses) {
      const cat = e.Category || 'Other';
      expenseBreakdown[cat] = (expenseBreakdown[cat] || 0) + (parseFloat(e.Amount) || 0);
    }

    // 3. Visitor Types Distribution
    const allVisitors = await db.getAll('Visitors');
    const visitorTypes = {};
    for (const v of allVisitors) {
      const type = v.VisitorType || 'Personal visitor';
      visitorTypes[type] = (visitorTypes[type] || 0) + 1;
    }

    return {
      occupancyBreakdown,
      expenseBreakdown,
      visitorTypes
    };
  }

  /**
   * Comprehensive Committee Overview Telemetry
   */
  async getCommitteeDashboard() {
    const summary = await societyService.getDashboardSummary();
    const expiringAgreements = await occupancyService.getExpiringAgreements(90);
    const expiringAMC = await maintenanceService.getExpiringAMC(90);
    const overdueMaintenance = await maintenanceService.getOverdueMaintenance();
    const openComplaints = await db.find('Complaints', { Status: 'OPEN' });

    let expenseSummary = { totalExpenditure: 0, categoryTotals: {} };
    try {
      expenseSummary = await expenseService.getSummary({ Role: 'COMMITTEE' });
    } catch {
      // ignore
    }

    return {
      summary,
      expiringAgreementsSummary: expiringAgreements.summary,
      expiringAMCSummary: expiringAMC.summary,
      overdueMaintenanceCount: overdueMaintenance.length,
      openComplaintsCount: openComplaints.length,
      financialSummary: expenseSummary
    };
  }
}

module.exports = new ReportService();
