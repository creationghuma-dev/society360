# Society360 — Known Limitations & Future Architecture Roadmap

This document provides transparent documentation of known constraints, platform quotas, and future architectural migration pathways for the Society360 application.

---

## 1. Platform & Database Constraints

Society360 is engineered specifically for residential societies with **fewer than 100 flats** using Google Sheets as the business database and Google Apps Script as the execution environment.

### Google Sheets Scale Boundaries
- **5 Million Cells Limit**: Google Sheets enforces a hard ceiling of 5 million cells per workbook. For a society with ~100 flats, generating ~30 visitors daily (~11,000 visitors/year), the workbook uses < 300,000 cells across 27 worksheets over 3 years, well within limits.
- **Annual Visitor Archival**: To maintain peak query performance, closed visitor log records older than 1 year should be moved to a secondary historical archive sheet using the built-in archive utility.

### Google Apps Script Quotas (Google Consumer vs Google Workspace)
- **Execution Time Limit**: Maximum 6 minutes per single script execution. Society360 requests finish in < 500ms; batch jobs chunk operations to ensure compliance.
- **URL Fetch Calls**: 20,000 calls per day for consumer accounts (100,000 for Google Workspace). Used for Firebase Auth token verification.
- **Concurrent Execution Lock**: Google Apps Script `LockService` serializes write requests. High concurrency spikes (> 25 simultaneous writes per second) may experience momentary queuing.

---

## 2. Gate Terminal & Offline Operation

- **Active Internet Connectivity Required**: The security gate terminal requires active mobile data or WiFi to register visitors and query resident directories. If internet connectivity drops at the security cabin, the gate officer should temporarily use the physical paper logbook until connection resumes.
- **Telephony Calling**: The 1-click calling feature relies on the mobile device's native telephony dialer (`tel:` protocol). It requires a device capable of cellular voice calls or a paired SIM card.

---

## 3. Data Privacy & Compliance Considerations

- **Identity Documents**: Sensitive identification numbers (e.g. Aadhaar numbers) should **never** be stored as raw text in the database. Society360 only stores optional opaque document reference identifiers or Drive file links with restricted permissions.
- **Owner vs Occupant Distinction**: Ownership records and Occupancy records must be maintained independently. Any custom extensions must uphold this architectural rule.

---

## 4. Future Migration Roadmap (Modular Database Adapter)

Society360 is designed with a strict modular data access layer (`backend/database/databaseService.js` and `backend/apps-script/`).

If the residential society expands beyond 100 flats or requires millisecond-level relational joins, the Google Sheets engine can be migrated cleanly to:
- **Google Cloud SQL (PostgreSQL / MySQL)**
- **Supabase / Firebase Data Connect**

### Migration Process
1. Create relational tables mirroring the 27 schema definitions in `config/schemas.json`.
2. Swap the implementation of `db.getAll`, `db.findById`, `db.insert`, `db.update`, and `db.delete` in `databaseService.js` to execute SQL queries.
3. The rest of the application—including all service layers (`ownershipService`, `occupancyService`, `visitorService`, `expenseService`, etc.), the REST API endpoints, and the entire frontend UI—remains 100% untouched.
