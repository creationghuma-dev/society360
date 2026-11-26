/**
 * Society360 - Audit and System Logging Service
 * Maintains an append-only audit trail and sanitized system error log.
 */

const db = require('../database/databaseService');

class AuditService {
  async logAction({ userId = 'ANONYMOUS', role = 'UNKNOWN', action, module, recordId = '', result = 'SUCCESS', details = '' }) {
    try {
      const sanitizedDetails = typeof details === 'object' ? JSON.stringify(details) : String(details);
      await db.insert('Audit_Log', {
        UserID: userId,
        Role: role,
        Action: action,
        Module: module,
        RecordID: recordId,
        Result: result,
        Details: sanitizedDetails
      }, userId);
    } catch (err) {
      console.error('[AuditService.logAction] Failed to write audit record:', err.message);
    }
  }

  async logSystem({ severity = 'INFO', module, errorCode = 'NONE', message, requestId = '' }) {
    try {
      // Strip potential sensitive data (passwords, tokens, bearer strings)
      let cleanMessage = String(message);
      cleanMessage = cleanMessage.replace(/(token|password|secret|bearer)[\s:="']+(?:bearer[\s:="']+)?([^\s,"']+)/gi, '$1: [REDACTED]');
      cleanMessage = cleanMessage.replace(/Bearer\s+[a-zA-Z0-9_\-\.]+/gi, 'Bearer [REDACTED]');

      await db.insert('System_Log', {
        Timestamp: new Date().toISOString(),
        Severity: severity,
        Module: module,
        ErrorCode: errorCode,
        Message: cleanMessage,
        RequestID: requestId
      }, 'SYSTEM');
    } catch (err) {
      console.error('[AuditService.logSystem] Failed to write system log:', err.message);
    }
  }

  async getRecentAuditLogs(limit = 100) {
    const logs = await db.getAll('Audit_Log');
    return logs.slice(-limit).reverse();
  }

  async getRecentSystemLogs(limit = 100) {
    const logs = await db.getAll('System_Log');
    return logs.slice(-limit).reverse();
  }
}

module.exports = new AuditService();
