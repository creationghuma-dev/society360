/**
 * Society360 - Google Apps Script Backup & Disaster Recovery Service
 * Provides automated daily spreadsheet backups to Google Drive, 30-day retention pruning,
 * and disaster recovery triggers.
 */

var BackupService = {
  BACKUP_FOLDER_NAME: 'SOCIETY360_BACKUPS',
  RETENTION_DAYS: 30,

  /**
   * Get or create the dedicated backup folder in Google Drive
   */
  getOrCreateBackupFolder: function() {
    var folders = DriveApp.getFoldersByName(this.BACKUP_FOLDER_NAME);
    if (folders.hasNext()) {
      return folders.next();
    }
    return DriveApp.createFolder(this.BACKUP_FOLDER_NAME);
  },

  /**
   * Create an automated timestamped backup of the master database spreadsheet
   */
  createBackup: function(optUser) {
    var user = optUser || { UserID: 'SYSTEM', Name: 'Daily Cron Trigger', Role: 'ADMIN' };
    var ss = typeof getDbSpreadsheet === 'function' ? getDbSpreadsheet() : SpreadsheetApp.getActiveSpreadsheet();
    if (!ss) {
      throw new Error("Master database spreadsheet could not be opened");
    }
    var fileId = ss.getId();
    var originalFile = DriveApp.getFileById(fileId);
    var backupFolder = this.getOrCreateBackupFolder();

    var now = new Date();
    var timestampStr = Utilities.formatDate(now, Session.getScriptTimeZone() || 'GMT', 'yyyy-MM-dd_HHmmss');
    var backupName = 'SOCIETY360_BACKUP_' + timestampStr;

    // Make copy in backup folder
    var backupCopy = originalFile.makeCopy(backupName, backupFolder);

    // Prune files older than retention policy
    var prunedCount = this.pruneOldBackups();

    // Log to Audit_Log
    if (typeof AuditService !== 'undefined') {
      AuditService.logAction(
        user.UserID,
        user.Name,
        user.Role,
        'DATABASE_BACKUP',
        'System',
        'BACKUP_STORE',
        backupName,
        {
          backupFileId: backupCopy.getId(),
          backupName: backupName,
          prunedFiles: prunedCount
        }
      );
    }

    return {
      success: true,
      backupFileId: backupCopy.getId(),
      backupName: backupName,
      createdAt: now.toISOString(),
      prunedFiles: prunedCount
    };
  },

  /**
   * Prune backups in Drive older than RETENTION_DAYS (30 days)
   */
  pruneOldBackups: function() {
    var folder = this.getOrCreateBackupFolder();
    var files = folder.getFiles();
    var cutoffTime = new Date().getTime() - (this.RETENTION_DAYS * 24 * 60 * 60 * 1000);
    var prunedCount = 0;

    while (files.hasNext()) {
      var file = files.next();
      if (file.getName().indexOf('SOCIETY360_BACKUP_') === 0) {
        var created = file.getDateCreated().getTime();
        if (created < cutoffTime) {
          file.setTrashed(true);
          prunedCount++;
        }
      }
    }
    return prunedCount;
  },

  /**
   * List available backups in Google Drive
   */
  listBackups: function() {
    var folder = this.getOrCreateBackupFolder();
    var files = folder.getFiles();
    var list = [];

    while (files.hasNext()) {
      var file = files.next();
      if (file.getName().indexOf('SOCIETY360_BACKUP_') === 0) {
        list.push({
          BackupID: file.getName(),
          FileName: file.getName(),
          fileId: file.getId(),
          name: file.getName(),
          sizeBytes: file.getSize(),
          FileSize: Math.round(file.getSize() / 1024) + ' KB',
          dateCreated: file.getDateCreated().toISOString(),
          CreatedAt: file.getDateCreated().toISOString(),
          url: file.getUrl()
        });
      }
    }

    list.sort(function(a, b) {
      return new Date(b.dateCreated).getTime() - new Date(a.dateCreated).getTime();
    });

    return list;
  },

  /**
   * Setup daily midnight trigger for automated backups
   */
  setupDailyBackupTrigger: function() {
    // Delete existing triggers for createBackup to prevent duplicates
    var triggers = ScriptApp.getProjectTriggers();
    for (var i = 0; i < triggers.length; i++) {
      if (triggers[i].getHandlerFunction() === 'triggerDailyBackup') {
        ScriptApp.deleteTrigger(triggers[i]);
      }
    }

    // Schedule new trigger every day at 1:00 AM
    ScriptApp.newTrigger('triggerDailyBackup')
      .timeBased()
      .atHour(1)
      .everyDays(1)
      .create();

    return { success: true, message: 'Daily backup trigger scheduled for 01:00 AM daily' };
  }
};

/**
 * Top-level trigger function callable by Google Apps Script time-driven triggers
 */
function triggerDailyBackup() {
  BackupService.createBackup();
}
