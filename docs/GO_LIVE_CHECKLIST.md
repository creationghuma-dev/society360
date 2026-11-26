# Society360 — Go-Live Verification Checklist

This pre-flight checklist must be completed by the Society Administrator and IT Committee prior to launching Society360 for active residential operations.

---

## 1. Database & Infrastructure Readiness

- [ ] **Spreadsheet Initialized**: Master Google Sheet `SOCIETY360_DATABASE` created with all 27 worksheets.
- [ ] **Headers Verified**: Every worksheet header row is frozen and contains exact uppercase column names.
- [ ] **Drive Folders Created**: Dedicated folder `SOCIETY360_ROOT` created with subfolders:
  - `SOCIETY360_FILES/`
  - `SOCIETY360_BACKUPS/`
- [ ] **Drive Permissions Verified**: Drive folder set to Restricted (accessible only to the service script owner).
- [ ] **Script Properties Configured**: `SPREADSHEET_ID`, `ROOT_DRIVE_FOLDER_ID`, and `BACKUP_DRIVE_FOLDER_ID` set in Apps Script or local environment.
- [ ] **Automated Daily Backup Active**: Midnight time-driven trigger verified in Apps Script (`triggerDailyBackup`).

---

## 2. Master Data Onboarding

- [ ] **Society Profile Configured**: Society Name, Address, City, State, PIN, Contact, Timezone, and Logo set in `Society_Config`.
- [ ] **Buildings Master Seeded**: All building blocks (e.g. Block A, Block B) created with total floors and elevator counts.
- [ ] **Flat Master Seeded**: Every residential flat created with flat number, floor, flat type (e.g. 2BHK, 3BHK).
- [ ] **Legal Owners Assigned**: Owner profiles created and assigned with ownership shares (100% check) and Primary Owner flag.
- [ ] **Current Occupancies Seeded**: Occupant records created for all occupied flats (both Owner-Occupied and Tenants).
- [ ] **Rental Agreements Logged**: Agreement start/end dates recorded for all tenant flats.
- [ ] **Society Assets & AMCs Seeded**: Elevators, Diesel Generator, Water Pumps, CCTV, Solar Panels entered with AMC renewal dates.
- [ ] **Society Vendors Seeded**: Key service providers (electrician, plumber, security agency, lift OEM) listed with emergency phone numbers.

---

## 3. Security & Access Control Verification

- [ ] **Firebase Authentication Active**: Email/Password and/or Phone OTP enabled in Firebase Console.
- [ ] **Admin Account Configured**: Secure password set for Primary Society Administrator.
- [ ] **Committee Accounts Provisioned**: Managing committee members provided individual login accounts.
- [ ] **Guard Accounts Provisioned**: Individual login accounts created for each security guard (no shared accounts).
- [ ] **Resident Accounts Provisioned**: Welcome emails or credentials distributed to primary residents.
- [ ] **Role Permissions Verified**:
  - Guard cannot access expenses or owner deeds.
  - Resident cannot view other flats' complaints or expenses.
  - Non-admins cannot trigger database restore or modify ownership.

---

## 4. Hardware & Gate Terminal Readiness

- [ ] **Gate Tablet Mounted**: Touchscreen tablet positioned at security cabin with stable power supply.
- [ ] **Network Connectivity**: Dedicated WiFi or 4G/5G SIM card with minimum 2 Mbps connection.
- [ ] **Dialer Test**: Guard 1-click calling tested with sample resident mobile number (`tel:` protocol).
- [ ] **Printer / Labeler (Optional)**: If visitor paper slips are used, thermal printer paired and tested.

---

## 5. User Training & Handover

- [ ] **Security Guards Trained**: Guards walked through check-in, search, 1-click resident call, and checkout.
- [ ] **Committee Briefing Conducted**: Committee shown executive dashboard, expense records, and CSV export.
- [ ] **Resident Circular Sent**: Notice issued explaining the new security gate app and complaint submission portal.
- [ ] **Emergency Fallback Ready**: Physical paper visitor logbook kept in cabin as offline backup.

---

## 6. Sign-Off & Launch Approval

| Role | Name | Signature | Date |
|---|---|---|---|
| Society Chairman | ____________________ | ____________ | ____________ |
| Society Secretary | ____________________ | ____________ | ____________ |
| Society Treasurer | ____________________ | ____________ | ____________ |
| Security Supervisor | ____________________ | ____________ | ____________ |
