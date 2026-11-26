# Society360 — Society Management & Security Gate System

**Project:** Society360 — Society Management and Security Gate System  
**Version:** 1.0  
**Target Environment:** Local testing application with server on/off controls (`start-server.bat`, `stop-server.bat`) + Google Apps Script Web App for cloud deployment.  
**Database:** Google Sheets (Master Spreadsheet with 27 worksheets)  
**File Storage:** Google Drive (`SOCIETY360_FILES/`)  
**Authentication:** Firebase Authentication with zero-trust backend token verification  
**Master Automated Test Suite:** 132/132 Automated Tests Passed (100% Success Rate across 11 Suites)

---

## 1. Quick Start — Server ON / OFF (Local Testing Mode)

Society360 includes easy server on/off controls for Windows and cross-platform command line.

### To Turn the Server ON:
- **Windows (Double-Click):** Double-click `start-server.bat`. It starts the local server and automatically opens `http://127.0.0.1:3000` in your default web browser.
- **Terminal (NPM):**
  ```bash
  npm run start
  ```
- **Terminal (Direct Node):**
  ```bash
  node scripts/server-control.js start
  ```

### To Turn the Server OFF:
- **Windows (Double-Click):** Double-click `stop-server.bat`.
- **Terminal (NPM):**
  ```bash
  npm run stop
  ```
- **Terminal (Direct Node):**
  ```bash
  node scripts/server-control.js stop
  ```

### To Check Server Status:
```bash
npm run status
```

---

## 2. Master Automated Verification Test Suite

Society360 includes a comprehensive test suite across all 12 suites with **144 automated test assertions**, ensuring complete compliance with the 27-section SRS:

```bash
npm test
# OR
npm run test:all
```

### Test Suite Execution Summary:
| Phase | Scope | Tests | Status |
|---|---|---|---|
| **Phase 1** | Technical Foundation, 27 Sheets Engine, Auth Bridge, RBAC, Audit Logging | 12 / 12 | **PASSED** |
| **Phase 2** | Flat-Centric Model, Legal Ownership, Joint Shares (100%), Ownership Transfers | 12 / 12 | **PASSED** |
| **Phase 3** | Tenancies, Multi-occupants, Vacating, Agreement Expirations (30/60/90 days) | 12 / 12 | **PASSED** |
| **Phase 4** | Security Gate, 1-Click Resident/Owner Calling, Visitor Check-In/Out | 12 / 12 | **PASSED** |
| **Phase 5** | Vendors (1-5★ Ratings), Maintenance, AMC Contracts, Complaints, Expenses | 12 / 12 | **PASSED** |
| **Phase 6** | Visual Analytics Telemetry, Committee Dashboard, RFC-4180 Multi-CSV Exports | 12 / 12 | **PASSED** |
| **Phase 7** | Disaster Recovery, Daily Backups, 30-day Pruning, Restoration, Rate Limiting | 12 / 12 | **PASSED** |
| **Wings** | Wing & Building Lifecycle (Admin Only Add/Remove/Edit Wings) | 12 / 12 | **PASSED** |
| **Flats** | Flat Master Lifecycle (Admin Only Add/Remove/Edit Flats & Safety Protection) | 12 / 12 | **PASSED** |
| **Owners** | Legal Owner Directory (Admin Only Add/Edit/Delete Owners & Profile History) | 12 / 12 | **PASSED** |
| **Vendors** | Vendor & Contractor Lifecycle (Admin Only Add/Edit/Delete/Work History) | 12 / 12 | **PASSED** |
| **Maintenance** | Asset Maintenance & AMC Contracts (Admin Only Add/Edit/Delete/Complete) | 12 / 12 | **PASSED** |
| **TOTAL** | **Full System Master Verification** | **144 / 144** | **100% PASSED** |

Individual phases can also be run via:
```bash
npm run test:phase1
npm run test:phase2
npm run test:phase3
npm run test:phase4
npm run test:phase5
npm run test:phase6
npm run test:phase7
npm run test:wings
npm run test:flats
npm run test:owners
npm run test:vendors
npm run test:maintenance
```

---

## 3. Master App Administrator Login Credentials

The application is deployed with a completely blank database ready for your custom data entry (adding wings, flats, owners, etc.). Sign in on the login screen using:

| Credential Field | Value |
|---|---|
| **Admin ID / Username** | `admin` *(or `admin@society360.com`)* |
| **Password** | `Admin@360` |
| **Role** | `ADMIN` (Complete society administrative and operational control) |

> [!TIP]
> To reset the database back to a 100% clean blank state at any time, run:
> ```bash
> npm run reset-db
> ```

---

## 4. Complete Project Documentation Deliverables

Detailed operating manuals and deployment guides are available in the [`docs/`](file:///docs/) directory:

1. **[`FIREBASE_AUTH_SETUP.md`](file:///docs/FIREBASE_AUTH_SETUP.md)**: Setup guide for Firebase Authentication and service account token verification.
2. **[`GOOGLE_SHEETS_AND_DRIVE_SETUP.md`](file:///docs/GOOGLE_SHEETS_AND_DRIVE_SETUP.md)**: Guide to set up the 27-worksheet master spreadsheet and Drive folder structure.
3. **[`DEPLOYMENT_GUIDE_APPS_SCRIPT.md`](file:///docs/DEPLOYMENT_GUIDE_APPS_SCRIPT.md)**: Deployment instructions for Google Apps Script Web App.
4. **[`BACKUP_AND_RESTORATION_MANUAL.md`](file:///docs/BACKUP_AND_RESTORATION_MANUAL.md)**: Operating manual for backups, 30-day retention pruning, and disaster recovery.
5. **[`ADMIN_USER_MANUAL.md`](file:///docs/ADMIN_USER_MANUAL.md)**: Operating guide for Society Administrators.
6. **[`SECURITY_GUARD_MANUAL.md`](file:///docs/SECURITY_GUARD_MANUAL.md)**: Visual guide for gate security guards (visitor check-in, 1-click calling).
7. **[`COMMITTEE_USER_MANUAL.md`](file:///docs/COMMITTEE_USER_MANUAL.md)**: Guide for Managing Committee members.
8. **[`RESIDENT_USER_MANUAL.md`](file:///docs/RESIDENT_USER_MANUAL.md)**: Guide for residents and flat occupants.
9. **[`GO_LIVE_CHECKLIST.md`](file:///docs/GO_LIVE_CHECKLIST.md)**: Pre-flight checklist before launching for the residential society.
10. **[`KNOWN_LIMITATIONS.md`](file:///docs/KNOWN_LIMITATIONS.md)**: Documentation of platform limits and future relational migration paths.

---

## 5. Architectural Principles

- **Flat-Centric Decoupling**: Legal ownership and occupancy are independent. Selling a flat never vacates a tenant; changing tenants never alters ownership.
- **Single Master Database**: All business data resides in `SOCIETY360_DATABASE` (27 sheets with UUID primary keys and LockService write serialization).
- **Zero-Trust Security**: Every API endpoint verifies authentication and enforces role-based access control (RBAC). Financial records and cross-flat data are strictly isolated.
