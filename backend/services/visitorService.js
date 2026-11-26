/**
 * Society360 - Security Gate & Visitor Management Service
 * Handles visitor check-in, check-out, flat resident/owner contact lookup,
 * optional dialer calling with call logging, and gate activity tracking.
 */

const db = require('../database/databaseService');
const auditService = require('./auditService');
const validationService = require('./validationService');
const ownershipService = require('./ownershipService');
const occupancyService = require('./occupancyService');

class VisitorService {
  /**
   * Look up flat contact details for security guard console.
   * Returns current primary resident, occupants, and legal owners.
   */
  async lookupFlatContacts(flatId) {
    const flat = await db.getById('Flats', flatId);
    if (!flat) throw new Error('Flat not found');

    const building = await db.getById('Buildings', flat.BuildingID);
    const activeOccupancy = await occupancyService.getActiveOccupancy(flatId);
    const currentOwners = await ownershipService.getCurrentOwners(flatId);

    let primaryResident = null;
    let otherOccupants = [];

    if (activeOccupancy && activeOccupancy.residents) {
      primaryResident = activeOccupancy.residents.find(r => r.IsPrimaryContact === 'TRUE') || activeOccupancy.residents[0] || null;
      otherOccupants = activeOccupancy.residents.filter(r => r !== primaryResident && r.Status === 'ACTIVE');
    }

    const primaryOwner = currentOwners.find(o => o.IsPrimaryOwner === 'TRUE') || currentOwners[0] || null;

    return {
      flatId: flat.FlatID,
      flatNumber: flat.FlatNumber,
      buildingName: building ? building.BuildingName : flat.BuildingID,
      occupancyStatus: flat.OccupancyStatus,
      primaryResident: primaryResident ? {
        residentId: primaryResident.ResidentID,
        name: primaryResident.Name,
        mobile: primaryResident.Mobile,
        relationship: primaryResident.Relationship
      } : null,
      otherOccupants: otherOccupants.map(o => ({
        residentId: o.ResidentID,
        name: o.Name,
        mobile: o.Mobile,
        relationship: o.Relationship
      })),
      primaryOwner: primaryOwner ? {
        ownerId: primaryOwner.OwnerID,
        name: primaryOwner.FullName,
        mobile: primaryOwner.Mobile,
        isPrimary: primaryOwner.IsPrimaryOwner === 'TRUE'
      } : null,
      allOwners: currentOwners.map(o => ({
        ownerId: o.OwnerID,
        name: o.FullName,
        mobile: o.Mobile,
        share: o.OwnershipShare,
        isPrimary: o.IsPrimaryOwner === 'TRUE'
      }))
    };
  }

  /**
   * Register visitor entry at security gate.
   * Creates or updates Visitor master record and creates unique Visitor_Log entry.
   */
  async registerVisitorEntry({
    visitorName,
    mobile,
    purpose = 'Personal visitor',
    visitorType = 'Personal visitor',
    flatId,
    remarks = ''
  }, guardUser) {
    if (!visitorName || !visitorName.trim()) {
      throw new Error('Visitor name is required');
    }
    if (!mobile || !validationService.isValidMobile(mobile)) {
      throw new Error('A valid 10-digit visitor mobile number is required');
    }
    if (!flatId) {
      throw new Error('Destination Flat is required');
    }

    const flat = await db.getById('Flats', flatId);
    if (!flat) throw new Error(`Invalid destination flat: ${flatId}`);

    // 1. Find or create Visitor Master record
    let visitor = null;
    const existingVisitors = await db.find('Visitors', { Mobile: mobile.trim() });
    if (existingVisitors.length > 0) {
      visitor = existingVisitors[0];
      // Update name/purpose if changed
      if (visitor.VisitorName !== visitorName.trim()) {
        await db.update('Visitors', visitor.VisitorID, { VisitorName: visitorName.trim() }, guardUser.UserID);
      }
    } else {
      visitor = await db.insert('Visitors', {
        VisitorName: visitorName.trim(),
        Mobile: mobile.trim(),
        Purpose: purpose,
        VisitorType: visitorType
      }, guardUser.UserID);
    }

    // 2. Create Visitor_Log record with server timestamp
    const now = new Date().toISOString();
    const logRecord = await db.insert('Visitor_Log', {
      VisitorID: visitor.VisitorID,
      FlatID: flatId,
      EntryTime: now,
      ExitTime: '',
      GuardEntryID: guardUser.UserID,
      GuardExitID: '',
      Status: 'INSIDE',
      Remarks: remarks || ''
    }, guardUser.UserID);

    // 3. Log Audit
    await auditService.logAction({
      userId: guardUser.UserID,
      role: guardUser.Role,
      action: 'VISITOR_ENTRY',
      module: 'SECURITY_GATE',
      recordId: logRecord.LogID,
      result: 'SUCCESS',
      details: `Visitor ${visitor.VisitorName} checked IN for Flat ${flat.FlatNumber} (${visitorType})`
    });

    return {
      log: logRecord,
      visitor
    };
  }

  /**
   * Record visitor exit from the society.
   * Records exit timestamp, guard ID, changes status to EXITED.
   * NEVER overwrites entry timestamp.
   */
  async recordVisitorExit(logId, guardUser) {
    const log = await db.getById('Visitor_Log', logId);
    if (!log) throw new Error('Visitor log entry not found');

    if (log.Status === 'EXITED') {
      throw new Error('Visitor has already been checked out');
    }

    const now = new Date().toISOString();
    const updated = await db.update('Visitor_Log', logId, {
      ExitTime: now,
      GuardExitID: guardUser.UserID,
      Status: 'EXITED'
    }, guardUser.UserID);

    await auditService.logAction({
      userId: guardUser.UserID,
      role: guardUser.Role,
      action: 'VISITOR_EXIT',
      module: 'SECURITY_GATE',
      recordId: logId,
      result: 'SUCCESS',
      details: `Visitor Log ${logId} checked OUT at ${now} by Guard ${guardUser.UserID}`
    });

    return updated;
  }

  /**
   * Log an optional guard phone call attempt.
   * Does NOT represent visitor approval.
   */
  async logCallAttempt({
    visitorLogId = '',
    flatId,
    targetType = 'CURRENT_RESIDENT',
    targetPersonId = '',
    phoneNumber,
    remarks = ''
  }, guardUser) {
    if (!flatId) throw new Error('FlatID is required for call logging');
    if (!phoneNumber) throw new Error('Phone number snapshot is required');

    const callLog = await db.insert('Visitor_Call_Log', {
      VisitorLogID: visitorLogId,
      FlatID: flatId,
      TargetType: targetType.toUpperCase(),
      TargetPersonID: targetPersonId,
      PhoneNumberSnapshot: phoneNumber,
      AttemptedBy: guardUser.UserID,
      AttemptedAt: new Date().toISOString(),
      Remarks: remarks || 'Call attempted from gate console'
    }, guardUser.UserID);

    await auditService.logAction({
      userId: guardUser.UserID,
      role: guardUser.Role,
      action: 'LOG_CALL_ATTEMPT',
      module: 'SECURITY_GATE',
      recordId: callLog.CallLogID,
      result: 'SUCCESS',
      details: `Guard logged phone call attempt to ${targetType} (${phoneNumber}) for Flat ${flatId}`
    });

    return callLog;
  }

  /**
   * Get all visitors currently inside the society
   */
  async getCurrentlyInside() {
    const activeLogs = await db.find('Visitor_Log', { Status: 'INSIDE' });
    return this._enrichLogs(activeLogs);
  }

  /**
   * Get today's visitor entries and exits
   */
  async getTodayVisitors() {
    const allLogs = await db.getAll('Visitor_Log');
    const todayStr = new Date().toISOString().split('T')[0];

    const todayLogs = allLogs.filter(l => l.EntryTime && l.EntryTime.startsWith(todayStr));
    return this._enrichLogs(todayLogs);
  }

  /**
   * Search visitor log with filters
   */
  async searchVisitors({ query = '', flatId = '', status = '' }) {
    let logs = await db.getAll('Visitor_Log');

    if (flatId) {
      logs = logs.filter(l => l.FlatID === flatId);
    }
    if (status) {
      logs = logs.filter(l => l.Status === status.toUpperCase());
    }

    const enriched = await this._enrichLogs(logs);

    if (query) {
      const q = query.toLowerCase().trim();
      return enriched.filter(e =>
        (e.VisitorName && e.VisitorName.toLowerCase().includes(q)) ||
        (e.Mobile && e.Mobile.includes(q)) ||
        (e.FlatNumber && e.FlatNumber.toLowerCase().includes(q)) ||
        (e.Purpose && e.Purpose.toLowerCase().includes(q))
      );
    }

    return enriched;
  }

  /**
   * Get guard's personal gate activity log
   */
  async getGuardActivity(guardUserId) {
    const allLogs = await db.getAll('Visitor_Log');
    const guardLogs = allLogs.filter(l => l.GuardEntryID === guardUserId || l.GuardExitID === guardUserId);
    return this._enrichLogs(guardLogs);
  }

  async _enrichLogs(logs) {
    const allVisitors = await db.getAll('Visitors');
    const allFlats = await db.getAll('Flats');
    const allBuildings = await db.getAll('Buildings');

    const visitorMap = new Map(allVisitors.map(v => [v.VisitorID, v]));
    const flatMap = new Map(allFlats.map(f => [f.FlatID, f]));
    const buildingMap = new Map(allBuildings.map(b => [b.BuildingID, b.BuildingName]));

    return logs.map(l => {
      const v = visitorMap.get(l.VisitorID) || {};
      const f = flatMap.get(l.FlatID) || {};
      return {
        ...l,
        VisitorName: v.VisitorName || 'Unknown',
        Mobile: v.Mobile || '',
        Purpose: v.Purpose || '',
        VisitorType: v.VisitorType || 'Personal visitor',
        FlatNumber: f.FlatNumber || l.FlatID,
        BuildingName: buildingMap.get(f.BuildingID) || f.BuildingID || ''
      };
    }).sort((a, b) => new Date(b.EntryTime || 0) - new Date(a.EntryTime || 0));
  }
}

module.exports = new VisitorService();
