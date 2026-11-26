# Society360 — Google Sheets & Google Drive Setup Guide

This document details the configuration of the master database spreadsheet (`SOCIETY360_DATABASE`) and Google Drive file repository (`SOCIETY360_FILES`) for the Society360 application.

---

## 1. Master Spreadsheet: SOCIETY360_DATABASE

Society360 uses a single Google Spreadsheet containing **27 distinct worksheets** as its business database.

### Automated Setup via Script
You do not need to create 27 worksheets manually. Society360 provides an automated initializer:
1. Open Google Sheets and create a blank spreadsheet named `SOCIETY360_DATABASE`.
2. Note the Spreadsheet ID from the URL:
   `https://docs.google.com/spreadsheets/d/<SPREADSHEET_ID>/edit`
3. Open **Extensions > Apps Script**.
4. Paste the contents of `backend/apps-script/DatabaseInit.gs` into the script editor.
5. In the function dropdown, select `initializeMasterDatabase` and click **Run**.
6. The script will automatically create all 27 worksheets with fixed headers, freeze the header row, and apply styling.

---

## 2. Master Worksheet Directory (27 Sheets)

| # | Worksheet Name | Module | Primary Key | Description |
|---|----------------|--------|-------------|-------------|
| 1 | `Society_Config` | Master | `SocietyID` | Global society details, address, timezone, logo |
| 2 | `Buildings` | Master | `BuildingID` | Building blocks and floor counts |
| 3 | `Flats` | Master | `FlatID` | Flat master, status (OWNER_OCCUPIED, TENANT_OCCUPIED, VACANT) |
| 4 | `Owner_Profiles` | Ownership | `OwnerID` | Legal owner contact and profile records |
| 5 | `Flat_Owners` | Ownership | `OwnershipID` | Many-to-many flat ownership shares & history |
| 6 | `Ownership_Transfers` | Ownership | `TransferID` | Audit records of sales, gifts, inheritances |
| 7 | `Owner_Profile_History` | Ownership | `HistoryID` | Immutable timeline of owner profile edits |
| 8 | `Occupancies` | Tenancy | `OccupancyID` | Occupancy tenure, agreement start/end dates |
| 9 | `Residents` | Tenancy | `ResidentID` | Family members, tenants, contact persons |
| 10 | `Occupancy_Documents` | Tenancy | `OccupancyDocumentID` | Rental agreements, police verification refs |
| 11 | `Users` | Security | `UserID` | Application login accounts linked to FirebaseUID |
| 12 | `Committee_Members` | Security | `CommitteeID` | Elected managing committee members |
| 13 | `Security_Guards` | Security | `GuardID` | Security personnel credentials & shift assignments |
| 14 | `Visitors` | Gate | `VisitorID` | Visitor master directory |
| 15 | `Visitor_Log` | Gate | `LogID` | Visitor check-in/out timestamps and status |
| 16 | `Visitor_Call_Log` | Gate | `CallLogID` | Guard gatephone call attempts to residents/owners |
| 17 | `Vendors` | Services | `VendorID` | Plumbers, electricians, security agencies |
| 18 | `Vendor_History` | Services | `HistoryID` | Logged service tasks and 1-5 star ratings |
| 19 | `Maintenance` | Services | `MaintenanceID` | Preventive maintenance schedules & overdue alerts |
| 20 | `AMC_Records` | Services | `AMC_ID` | Annual maintenance contracts & renewal alerts |
| 21 | `Complaints` | Services | `ComplaintID` | Resident grievance tickets (5-stage lifecycle) |
| 22 | `Complaint_Updates` | Services | `UpdateID` | Chronological progress remarks on complaints |
| 23 | `Expenses` | Finance | `ExpenseID` | Society operational vouchers & approvals |
| 24 | `Society_History` | History | `HistoryID` | Major milestones, renovations, executive actions |
| 25 | `Documents` | Storage | `DocumentID` | Document metadata, Drive file IDs, access roles |
| 26 | `Audit_Log` | Security | `LogID` | Immutable append-only administrative audit trail |
| 27 | `System_Log` | Security | `LogID` | Sanitized system error logs (passwords redacted) |

---

## 3. Google Drive Folder Architecture

Files uploaded in Society360 (visitor photos, rental agreements, maintenance invoices, vendor contracts) are saved to Google Drive.

Create the following folder hierarchy in Google Drive:

```
SOCIETY360_ROOT/
├── SOCIETY360_FILES/
│   ├── OCCUPANCY_DOCUMENTS/     # Rental agreements, police verification forms
│   ├── OWNERSHIP_DEEDS/         # Sale deeds, transfer certificates
│   ├── EXPENSE_VOUCHERS/        # Bills, payment receipts, vendor invoices
│   ├── AMC_CONTRACTS/           # Signed AMC contracts and service reports
│   └── COMPLAINT_ATTACHMENTS/   # Resident photos of issues
└── SOCIETY360_BACKUPS/          # Automated daily database spreadsheet backups
```

### Folder Permissions
- Set the `SOCIETY360_ROOT` folder access to **Restricted** (do NOT share publicly).
- Only the Google account running the Apps Script (or Service Account) requires Editor access.
- Society360 serves files securely to authenticated users through backend proxy streaming to prevent unauthorized direct link access.

---

## 4. Configuring Spreadsheet ID in Application

In Google Apps Script:
1. Open **Project Settings > Script Properties**.
2. Add Property:
   - `SPREADSHEET_ID`: `<Your Master Google Sheet ID>`
   - `ROOT_DRIVE_FOLDER_ID`: `<Your SOCIETY360_ROOT Folder ID>`
   - `BACKUP_DRIVE_FOLDER_ID`: `<Your SOCIETY360_BACKUPS Folder ID>`
3. Click **Save script properties**.
