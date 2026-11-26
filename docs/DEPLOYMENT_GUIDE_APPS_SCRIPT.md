# Society360 — Google Apps Script Deployment Guide

This guide details the steps to deploy the Society360 backend and frontend as a Google Apps Script Web App.

---

## 1. Prerequisites
- A Google account with access to Google Drive and Google Sheets.
- The `SOCIETY360_DATABASE` spreadsheet created (see `docs/GOOGLE_SHEETS_AND_DRIVE_SETUP.md`).
- A Firebase project configured for authentication (see `docs/FIREBASE_AUTH_SETUP.md`).

---

## 2. Setting Up the Google Apps Script Project

1. Open your master spreadsheet in Google Sheets.
2. Click **Extensions > Apps Script**.
3. Rename the project to `Society360 Backend`.
4. Copy all script files from the `backend/apps-script/` directory into your Apps Script editor:
   - `Code.gs`: Web App entrypoint (`doGet`, `doPost`), router, and dispatcher.
   - `DatabaseInit.gs`: Database initializer.
   - `AuthBridge.gs`: Firebase Auth verification & RBAC enforcement.
   - `SocietyService.gs`: Society config & building management.
   - `FlatService.gs`: Flat records & occupancy states.
   - `OwnershipService.gs`: Owner profiles, percentages, and transfers.
   - `OccupancyService.gs`: Tenancies, residents, and agreement expiration alerts.
   - `VisitorService.gs`: Gate visitor check-in/out and call logging.
   - `VendorService.gs`: Vendor registry & history ratings.
   - `MaintenanceService.gs`: Preventive maintenance & AMC tracking.
   - `ComplaintService.gs`: Grievance ticket lifecycle & status updates.
   - `ExpenseService.gs`: Financial vouchers & expense records.
   - `ReportService.gs`: Visual analytics telemetry & RFC-4180 CSV export.
   - `BackupService.gs`: Automated Drive backups & 30-day retention pruning.
   - `AuditService.gs`: Append-only audit logs & sanitized system logs.
5. Add the frontend HTML file:
   - Click `+` > **HTML** and name it `index`.
   - Copy the contents of `frontend/index.html`.

---

## 3. Configuring Script Properties

1. In the Apps Script editor, click the **Gear icon** (Project Settings).
2. Scroll down to **Script Properties** and click **Edit script properties**.
3. Add the following key-value pairs:
   | Property | Description |
   |---|---|
   | `SPREADSHEET_ID` | Master Google Sheet ID |
   | `FIREBASE_PROJECT_ID` | Your Firebase Project ID |
   | `FIREBASE_CLIENT_EMAIL` | Firebase Service Account email |
   | `FIREBASE_PRIVATE_KEY` | Firebase Service Account private key |
   | `ROOT_DRIVE_FOLDER_ID` | Google Drive folder ID for uploads |
   | `BACKUP_DRIVE_FOLDER_ID` | Google Drive folder ID for daily backups |
4. Click **Save script properties**.

---

## 4. Configuring Automated Time-Driven Triggers

To enable automated daily backups and agreement expiration notifications:
1. In the Apps Script editor, select `BackupService.gs`.
2. Select the function `setupDailyBackupTrigger` from the function dropdown and click **Run**.
3. Grant permissions when prompted.
4. Verify under the **Triggers** tab (alarm clock icon) that `triggerDailyBackup` is scheduled daily at 1:00 AM.

---

## 5. Deploying as a Web App

1. Click the blue **Deploy** button > **New deployment**.
2. Click the gear icon next to "Select type" and choose **Web app**.
3. Enter configuration:
   - **Description**: `Society360 Production v1.0`
   - **Execute as**: `Me (your email address)` (ensures the script can write to your Sheet and Drive without prompting residents for Drive permissions)
   - **Who has access**: `Anyone` (authentication is handled securely via Firebase ID tokens inside the application)
4. Click **Deploy**.
5. Copy the generated **Web App URL** (e.g., `https://script.google.com/macros/s/AKfycbx.../exec`).
6. Distribute the URL to society residents, guards, and committee members.

---

## 6. Authorizing Scopes

During the initial deployment or first function run, Google will prompt for authorization.
1. Click **Review Permissions**.
2. Choose your Google account.
3. Click **Advanced** > **Go to Society360 Backend (unsafe)**.
4. Review the requested permissions:
   - See, edit, create, and delete your Google Sheets spreadsheets.
   - See, edit, create, and delete all of your Google Drive files.
   - Connect to an external service (Firebase Auth).
5. Click **Allow**.

Your Society360 application is now fully deployed and live!
