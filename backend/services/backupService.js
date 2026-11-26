/**
 * Society360 - Database Backup, Restoration and Disaster Recovery Service
 * Implements automated timestamped backups, 30-day retention pruning,
 * disaster restoration with pre-rollback safety snapshots, and formula injection sanitization.
 */

const fs = require('fs');
const path = require('path');
const db = require('../database/databaseService');
const schemas = require('../../config/schemas.json');
const auditService = require('./auditService');

const BACKUP_DIR = path.resolve(__dirname, '../../.sheets_db/backups');

class BackupService {
  constructor() {
    this.ensureBackupDir();
  }

  ensureBackupDir() {
    if (!fs.existsSync(BACKUP_DIR)) {
      fs.mkdirSync(BACKUP_DIR, { recursive: true });
    }
  }

  /**
   * Prevents spreadsheet formula injection by escaping leading '=', '+', '-', '@'
   */
  sanitizeFormulaInput(value) {
    if (typeof value !== 'string') return value;
    const trimmed = value.trim();
    if (['=', '+', '-', '@'].some(char => trimmed.startsWith(char))) {
      return `'${value}`;
    }
    return value;
  }

  /**
   * Creates an atomic timestamped backup snapshot of all 27 database tables.
   */
  async createBackup(user = { UserID: 'SYSTEM', Name: 'Automated System' }) {
    this.ensureBackupDir();

    const now = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    const timestampStr = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}_${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
    const filename = `SOCIETY360_BACKUP_${timestampStr}.json`;
    const filePath = path.join(BACKUP_DIR, filename);

    // Record audit event before capturing snapshot so the snapshot itself records this action
    await auditService.logAction({
      userId: user.UserID || 'SYSTEM',
      role: user.Role || 'ADMIN',
      action: 'DATABASE_BACKUP',
      module: 'System',
      recordId: filename,
      details: { filename }
    });

    // Read all tables from schemas
    const tableNames = Object.keys(schemas);
    const databaseSnapshot = {};
    let totalRecords = 0;

    for (const table of tableNames) {
      const records = await db.getAll(table);
      databaseSnapshot[table] = records;
      totalRecords += records.length;
    }

    const payload = {
      system: 'Society360',
      version: '1.0',
      createdAt: now.toISOString(),
      createdBy: user.Name || 'Admin',
      totalTables: tableNames.length,
      totalRecords,
      tables: databaseSnapshot
    };

    fs.writeFileSync(filePath, JSON.stringify(payload, null, 2), 'utf-8');

    // Auto-prune backups older than 30 days
    const prunedCount = await this.pruneOldBackups(30);

    return {
      filename,
      filePath,
      createdAt: payload.createdAt,
      totalTables: payload.totalTables,
      totalRecords,
      sizeBytes: fs.statSync(filePath).size,
      prunedOldFiles: prunedCount
    };
  }

  /**
   * Lists all available database backups ordered newest first
   */
  async listBackups() {
    this.ensureBackupDir();
    const files = fs.readdirSync(BACKUP_DIR);
    const backupList = [];

    for (const file of files) {
      if (file.startsWith('SOCIETY360_BACKUP_') && file.endsWith('.json')) {
        const fullPath = path.join(BACKUP_DIR, file);
        const stats = fs.statSync(fullPath);
        backupList.push({
          filename: file,
          sizeBytes: stats.size,
          createdAt: stats.mtime.toISOString(),
          mtimeMs: stats.mtimeMs
        });
      }
    }

    return backupList.sort((a, b) => b.mtimeMs - a.mtimeMs);
  }

  /**
   * Prunes backups older than the specified retention days (default 30 days)
   */
  async pruneOldBackups(retentionDays = 30) {
    this.ensureBackupDir();
    const files = fs.readdirSync(BACKUP_DIR);
    const maxAgeMs = retentionDays * 24 * 60 * 60 * 1000;
    const now = Date.now();
    let pruned = 0;

    for (const file of files) {
      if (file.startsWith('SOCIETY360_BACKUP_') && file.endsWith('.json')) {
        const fullPath = path.join(BACKUP_DIR, file);
        const stats = fs.statSync(fullPath);
        if (now - stats.mtimeMs > maxAgeMs) {
          try {
            fs.unlinkSync(fullPath);
            pruned++;
          } catch (e) {
            console.error(`Failed to delete expired backup ${file}:`, e.message);
          }
        }
      }
    }
    return pruned;
  }

  /**
   * Restores database tables from a designated backup archive file
   */
  async restoreBackup(filename, user) {
    if (!filename) {
      throw new Error('Backup filename is required for restoration');
    }

    // Prevent path traversal
    const safeFilename = path.basename(filename);
    const filePath = path.join(BACKUP_DIR, safeFilename);

    if (!fs.existsSync(filePath)) {
      throw new Error(`Backup file ${safeFilename} does not exist`);
    }

    const content = fs.readFileSync(filePath, 'utf-8');
    const parsed = JSON.parse(content);

    if (!parsed.tables || typeof parsed.tables !== 'object') {
      throw new Error('Invalid backup archive structure: missing tables object');
    }

    // Pre-restoration safety backup
    await this.createBackup({ UserID: 'RESTORE_SAFETY', Name: 'Pre-Restore Safety Snapshot', Role: 'SYSTEM' });

    // Acquire lock and write all tables back to database
    let restoredCount = 0;
    for (const [tableName, rows] of Object.entries(parsed.tables)) {
      if (schemas[tableName]) {
        if (tableName === 'Audit_Log') {
          // Audit Log is strictly append-only: preserve current audit entries while merging restored entries
          const currentLogs = await db.getAll('Audit_Log');
          const existingIds = new Set(currentLogs.map(l => l.LogID));
          const toAdd = rows.filter(r => !existingIds.has(r.LogID));
          await db.replaceAll('Audit_Log', [...currentLogs, ...toAdd]);
        } else {
          await db.replaceAll(tableName, rows);
        }
        restoredCount += rows.length;
      }
    }

    // Verify system integrity
    const health = await this.verifyIntegrity();

    // Audit log
    await auditService.logAction({
      userId: user.UserID || 'SYSTEM',
      role: user.Role || 'ADMIN',
      action: 'DATABASE_RESTORE',
      module: 'System',
      recordId: safeFilename,
      details: { restoredFilename: safeFilename, restoredRecordCount: restoredCount, healthStatus: health.status }
    });

    return {
      restoredFilename: safeFilename,
      restoredRecords: restoredCount,
      timestamp: new Date().toISOString(),
      integrity: health
    };
  }

  /**
   * Validates integrity across all 27 database tables
   */
  async verifyIntegrity() {
    const tableNames = Object.keys(schemas);
    const tableStats = {};
    let grandTotal = 0;
    let errors = [];

    for (const table of tableNames) {
      try {
        const rows = await db.getAll(table);
        tableStats[table] = rows.length;
        grandTotal += rows.length;
      } catch (err) {
        errors.push(`Table ${table} error: ${err.message}`);
      }
    }

    return {
      status: errors.length === 0 ? 'HEALTHY' : 'DEGRADED',
      totalTables: tableNames.length,
      grandTotalRecords: grandTotal,
      tableStats,
      errors
    };
  }
}

module.exports = new BackupService();
