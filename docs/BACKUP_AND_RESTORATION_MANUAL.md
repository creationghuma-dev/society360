# Society360 — Database Backup & Restoration Manual

This manual details the operating procedures for database backups, 30-day retention pruning, and disaster recovery for Society360.

---

## 1. Backup Strategy Overview

Society360 implements a multi-tier disaster recovery architecture:
- **Scheduled Daily Backups**: Automated snapshot every night at 1:00 AM via time-driven trigger.
- **Manual Backups**: Society Admin can trigger an on-demand snapshot anytime before major operations.
- **Pre-Restoration Safety Snapshots**: When a restore is triggered, the system automatically takes an immutable pre-restore snapshot (`RESTORE_SAFETY`).
- **30-Day Retention Policy**: Backups older than 30 days are automatically pruned to prevent storage exhaustion while preserving a full monthly historical roll-back window.
- **Naming Convention**: `SOCIETY360_BACKUP_YYYY-MM-DD_HHMMSS`.

---

## 2. Triggering a Manual Backup

### Option A: From Society360 Admin Portal
1. Log into Society360 with an **ADMIN** account.
2. Navigate to **Admin Settings > Database & Disaster Recovery**.
3. Click the blue **Create Database Backup** button.
4. The system will create the timestamped snapshot across all 27 tables.

### Option B: Via Local Server API
```bash
curl -X POST http://127.0.0.1:3000/api/backup \
  -H "Authorization: Bearer <ADMIN_TOKEN>"
```

### Option C: Via Google Apps Script
1. Open the Apps Script project editor.
2. Select the `triggerDailyBackup` function and click **Run**.

---

## 3. Disaster Recovery Runbook

### Scenario A: Accidental Record Deletion or Table Data Corruption

When data in one or more sheets is accidentally deleted or corrupted:
1. Identify the most recent healthy backup in `.sheets_db/backups/` or Drive folder `SOCIETY360_BACKUPS/`.
2. Open **Admin Settings > Database & Disaster Recovery**.
3. Review the list of available backups and click **Restore** next to the desired backup timestamp.
4. The restore operation will:
   - Automatically take a safety snapshot of the current state.
   - Acquire exclusive write locks on all tables.
   - Restore all 27 tables from the snapshot.
   - Preserve and merge `Audit_Log` so the audit trail is never deleted.
   - Run post-restoration health check (`HEALTHY`).
   - Record `DATABASE_RESTORE` in the audit trail.

---

### Scenario B: Accidental Spreadsheet File Deletion in Google Drive

If the master `SOCIETY360_DATABASE` spreadsheet is deleted:
1. Open [Google Drive Trash](https://drive.google.com/drive/trash) and restore `SOCIETY360_DATABASE` if present.
2. If permanently deleted:
   - Open the `SOCIETY360_BACKUPS/` folder in Google Drive.
   - Locate the most recent backup copy (e.g., `SOCIETY360_BACKUP_2026-11-13_010000`).
   - Right-click and choose **Make a copy**.
   - Rename the copy to `SOCIETY360_DATABASE`.
   - Copy the new file's Spreadsheet ID from the browser URL.
   - In Apps Script, open **Project Settings > Script Properties**.
   - Update `SPREADSHEET_ID` with the new ID and save.
   - Test deployment.

---

## 4. Post-Restoration Verification Checklist

After any restoration procedure, perform these integrity checks:
1. **System Health Check**: Call `GET /api/system/health` to confirm `status: HEALTHY` across all 27 tables.
2. **Flat Master Check**: Verify all flats in building A and B are visible with correct floor and status.
3. **Legal Ownership Check**: Verify current owners for sample flats (e.g., A-101) with their ownership percentages.
4. **Active Occupancy Check**: Verify current tenant records and occupants.
5. **Security Gate Check**: Verify active visitors inside the society are displayed correctly.
6. **Audit Log Verification**: Check `Audit_Log` to ensure the `DATABASE_RESTORE` action is documented.
