# Society360 — Society Admin User Manual

This manual provides an operating guide for users holding the **ADMIN** role in Society360.

---

## 1. Role Overview & Permissions

The **Society Admin** has full administrative control over the application, including:
- Society configuration, buildings, and flats.
- Flat legal ownership, ownership shares, and transfer history.
- Occupancies, tenants, and resident family profiles.
- User accounts (Admin, Committee, Security Guard, Resident).
- Security gate operations and visitor logs.
- Vendors, Maintenance schedules, and AMC contracts.
- Resident complaints triage and lifecycle progression.
- Operational expenses and financial vouchers.
- Historical milestones and society records.
- Database backups, health monitoring, and system settings.

---

## 2. Admin Authentication & Login

When visiting the application URL (`http://127.0.0.1:3000`), users are greeted with the secure **Society Admin Login** screen.

### Master App Admin Credentials:
* **Admin ID / Username:** `admin` *(or `admin@society360.com`)*
* **Password:** `Admin@360`

1. **Signing In:**
   - Enter `admin` in the Admin ID field.
   - Enter `Admin@360` in the Password field (use the eye icon to toggle visibility).
   - Click **Sign In to Admin Console**.
   - Upon authentication, your session is saved, and you are welcomed into the **Admin Dashboard**.

2. **Signing Out:**
   - Click on **Society Administrator** in the top-right navbar.
   - Click **Sign Out**. Your session is cleared and you are returned to the Login screen.

3. **Blank Database State:**
   - The database starts completely blank (0 wings, 0 flats, 0 owners, 0 vendors).
   - To reset the database to a blank state at any time, run:
     ```bash
     npm run reset-db
     ```

---

## 3. Navigating the Admin Interface

Upon login as Admin, the main navigation bar displays:
- **Dashboard**: High-level overview of flats, occupancy rates, active visitors, pending complaints, and monthly expenses.
- **Flats & Ownership**: Flat directory, ownership records, ownership transfer workflow.
- **Tenancy & Occupants**: Current tenants, family occupants, agreement expiration alerts.
- **Security Gate**: Visitor check-in/out, live inside visitors, gate call log.
- **Services & Maintenance**: Vendors, preventive maintenance, AMC contracts.
- **Complaints**: Resident grievance tickets with status progression.
- **Expenses**: Operational expenses register, monthly categories.
- **Reports & Analytics**: Visual charts (Chart.js) and RFC-4180 CSV exports.
- **Settings**: Database backups, restore controls, system integrity health.

---

## 3. Wing & Building Management (Admin Only)

Residential societies can configure single-wing or multi-wing architectures. Only **Society Admin** accounts have permission to add, edit, or remove wings.

### Adding a New Wing
1. Open **Flats & Ownership** (or navigate to Buildings & Flats).
2. Click the **+ Add Wing / Building** button in the top action bar.
3. Enter the Wing Name (e.g. `Wing A (Emerald)` or `Tower 1` or `Block C`).
4. Enter the Total Floors count (e.g. `7`).
5. Click **Create Building**.
6. The wing is immediately registered in the `Buildings` table and appears on the dashboard.

### Editing a Wing
1. In the **Flats & Ownership** view, each wing card displays an **Edit** button.
2. Click **Edit** to rename the wing or update the total floor count.
3. Click **Save Changes**.

### Removing / Deleting a Wing
1. Locate the wing card you wish to remove and click **Remove Wing**.
2. **If the wing has no flats:**
   - A confirmation dialog appears. Click **Yes, Remove Wing**.
   - The wing is cleanly deleted from the `Buildings` table.
3. **If the wing contains flats:**
   - **Protection Rule:** If any flat in the wing has active legal owners or active residents/occupants, the system will strictly prevent removal to protect your legal and tenancy records. You must first reassign or vacate those flats.
   - **Unassigned Flats Cleanup:** If all flats in the wing are vacant and unassigned, the modal will display a caution notice:
     *"This wing contains N registered flat(s). To remove this wing, confirm removal of the wing and all its unassigned flats."*
   - Check the confirmation box and click **Remove Wing & Flats**.
   - Both the wing and its vacant flat records are removed.
4. **Audit Trail:** Every wing creation, update, and deletion is recorded in the immutable `Audit_Log`.

---

## 4. Flat Master & Ownership Management Workflow

### Registering, Editing & Deleting Flats (Admin Only)

1. **Adding a New Flat:**
   - In **Flats & Ownership**, click the **+ Add Flat** button.
   - Select the target Wing/Building, Flat Number (e.g. `A-301`), Floor, and Flat Type (e.g. `2BHK`).
   - The system validates that no flat with the same number already exists in that wing.
2. **Editing a Flat:**
   - In the Registered Flats table, click the **pencil icon** on any flat row.
   - Update Wing/Building assignment, Flat Number, Floor, Flat Type, or Occupancy Status.
   - Click **Save Changes**.
3. **Deleting a Flat:**
   - In the Registered Flats table, click the **trash icon** on the flat row.
   - **Protection Rule:** If the flat currently has active legal owners or active occupants/residents, the system **strictly blocks** deletion to protect society legal and tenancy records. You must first vacate the flat and terminate/reassign ownership.
   - **Vacant Flat Deletion:** If the flat is vacant and unassigned, a confirmation dialog appears: *"Are you sure you want to permanently delete Flat X?"*. Click **Yes, Delete Flat** to remove it cleanly.
   - Every creation, edit, and deletion is recorded in `Audit_Log`.

### The Flat-Centric Architecture
> [!IMPORTANT]
> In Society360, **Ownership** and **Occupancy** are strictly decoupled. Selling a flat does not vacate a tenant, and a tenant moving out does not modify ownership.

### Assigning Ownership to a Flat
1. Open **Flats & Ownership**.
2. Select a flat (e.g., `A-101`) and click **Manage Owners**.
3. Add one or more legal owners with their ownership percentage:
   - For sole ownership: Set share to `100%` and check `Is Primary Owner`.
   - For joint ownership: Add all co-owners such that the sum of shares equals exactly `100%`. Exactly one owner must be marked as `Is Primary Owner`.
4. Click **Save Ownership**.

### Executing an Ownership Transfer (Sale, Gift, Inheritance)
1. In the flat ownership view, click **Transfer Ownership**.
2. Select Transfer Type: `SALE`, `GIFT`, `INHERITANCE`, `FAMILY_TRANSFER`, or `OTHER`.
3. Enter Transfer Date, new owner profiles, their shares (must sum to 100%), and primary owner.
4. Add transfer remarks or legal document reference.
5. Click **Execute Transfer**.
6. **Result**: Previous ownership records are archived with `EffectiveTo` timestamp. New ownership records are activated. Occupancy and tenant records are untouched.

### Legal Owner Directory Management (Admin Only)

The **Legal Owner Directory** (`Owner_Profiles`) maintains the master register of property title holders in the society, fully decoupled from resident tenant occupancy.

1. **Registering a Legal Owner:**
   - Navigate to **Legal Owner Directory** (or click *Owners* in the sidebar).
   - Click **+ Register Owner Profile**.
   - Enter Full Legal Name, Primary Mobile, Alternate Mobile, Email Address, and Permanent Address.
   - Click **Save Owner Profile**.

2. **Editing an Owner Profile:**
   - In the Legal Owner Directory table, click the **Edit** (pencil) icon on any owner row.
   - Modify the legal name, primary/alternate contact numbers, email address, or registered permanent address.
   - Enter an optional **Reason for Change / Remarks** (e.g. *"Updated contact number per owner letter"*).
   - Click **Save Changes**.
   - **Immutable History:** Every field modification is automatically recorded in `Owner_Profile_History` with old value, new value, timestamp, admin user ID, and remarks.

3. **Viewing Owner Profile History:**
   - Click the **Profile History** (clock) icon on any owner row.
   - An interactive timeline table displays every modification made to that owner's profile since creation, fulfilling statutory cooperative housing society audit requirements.

4. **Deleting an Owner Profile (Anti-Data Loss Barrier):**
   - Click the **Delete** (trash) icon on any owner row.
   - **Active Flat Protection Rule:** If the owner is currently registered as an active legal owner of ANY flat in the society (`Flat_Owners` with `CURRENT` or `ACTIVE`), deletion is **strictly blocked** by the system. An informative alert banner displays:
     *"Cannot delete Owner Profile 'Amit Shah' because they are currently registered as an active legal owner of flat(s): A-101. Please transfer or remove flat ownership before deleting this profile."*
   - **Unassigned Owner Deletion:** If the owner does not hold active title to any flat (e.g. an archived past owner or erroneous entry), clicking **Yes, Delete Profile** cleanly removes the profile.
   - All edit and deletion events are permanently logged in `Audit_Log`.

---

## 5. Occupancy & Tenant Management

### Check-in a New Tenant
1. Open **Tenancy & Occupants > New Occupancy**.
2. Select Flat, set Occupancy Type to `TENANT`.
3. Enter Agreement Start Date and Agreement End Date.
4. Add Primary Resident name, mobile, email, and emergency contact.
5. Add any additional family occupants.
6. Click **Save Occupancy**. Flat status automatically transitions to `TENANT_OCCUPIED`.

### Vacating a Flat
1. In the active occupancy view for a flat, click **Vacate Flat**.
2. Enter Vacate Date and handover remarks.
3. Click **Confirm Vacate**.
4. **Result**: Occupancy status becomes `INACTIVE`. Resident login access is revoked. Flat status automatically transitions to `VACANT`. Ownership records remain intact.

### Monitoring Agreement Expirations
- Society360 provides an alert badge for agreements expiring within:
  - 30 days (High urgency)
  - 60 days (Medium urgency)
  - 90 days (Advance notification)
- Contact tenants and owners directly to initiate renewal.

---

## 6. Security Gate Oversight
- Admins can view the live gate stream under **Security Gate > Live Inside Visitors**.
- View call logs recorded by security guards to flat occupants and legal owners.
- Export visitor entry/exit history to CSV.

---

## 7. Vendor & Contractor Management (Admin Only)

The **Vendor & Contractor Management** module manages authorized service contractors, utility suppliers, and maintenance partners (lift maintenance, electrical, plumbing, fire safety, water supply, gardening, housekeeping, generator, civil works, etc.).

### Registering a New Vendor:
1. Navigate to **Vendors** (or select *Vendor & Contractor Management*).
2. Click **+ Register Vendor**.
3. Enter Company Name, Service Category, Contact Person, Primary Mobile, Alternate Mobile, Email, Office/Workshop Address, and GSTIN.
4. Click **Register Vendor**. The contractor is assigned an immutable `VendorID` and becomes immediately available for maintenance task assignment.

### Editing a Vendor Profile:
1. In the Authorized Vendors table, click the **Edit** (pencil) icon on any vendor row.
2. Update the company name, service category, contact person, mobile numbers, email, physical address, GSTIN, or status (`ACTIVE`, `INACTIVE`, `BLACKLISTED`).
3. Click **Save Changes**. The updated details are saved to the `Vendors` worksheet and logged in `Audit_Log` with action `UPDATE_VENDOR`.

### Logging Completed Service Work:
1. Click the **Log Work** (plus circle) icon on any vendor row.
2. Enter Work Date, Work/Job Description, Invoice Amount (Rs.), Service Rating (1 to 5 stars), and inspection remarks.
3. Click **Record Service Work**. The job is permanently logged in `Vendor_History` with timestamp and rating telemetry.

### Viewing Work History & Performance Scorecard:
1. Click the **Work History** (clock) icon on any vendor row.
2. An interactive modal displays business contact details, GSTIN, and the complete chronological list of past services, billed amounts, star ratings, and remarks.

### Deleting a Vendor (Anti-Data Loss Protection Barrier):
1. Click the **Delete** (trash) icon on any vendor row.
2. **Active AMC / Maintenance Protection Rule:**
   - If the vendor is currently associated with active AMC contracts (`AMC_Records` with `ACTIVE`) or pending maintenance schedules (`Maintenance` with `SCHEDULED` or `OVERDUE`), deletion is **strictly blocked** by the backend.
   - An informative alert banner informs the administrator:
     *"Cannot delete Vendor 'Apex Elevator Solutions' because they are currently associated with: 1 active AMC contract(s). Please terminate, complete, or reassign these contracts and tasks before deleting this vendor, or change vendor status to INACTIVE."*
3. **Unassigned Vendor Deletion:**
   - If the vendor has no active contracts or pending tasks, clicking **Yes, Delete Vendor** cleanly deletes the record from `Vendors`.
   - The deletion is recorded in `Audit_Log` with action `DELETE_VENDOR`.

---

## 8. Complaints Triage & Resolution
1. Open **Complaints**.
2. View tickets sorted by submission timestamp.
3. Click on a ticket to view details, category, and resident attachments.
4. Update ticket status through the 5-stage progression:
   `OPEN` ➔ `ACKNOWLEDGED` ➔ `IN_PROGRESS` ➔ `RESOLVED` ➔ `CLOSED`.
5. Add internal comments and technician assignment notes.

---

## 9. Operational Expenses & Vouchers
1. Open **Expenses > Record Expense**.
2. Enter Date, Category (Electricity, Security, Housekeeping, Lift, Repairs, etc.), Amount, Payment Mode, Vendor Name, and Description.
3. Click **Submit Expense**.
4. Financial privacy rule: Resident and Guard roles cannot view society expense records.

---

## 10. Asset Maintenance & AMC Contracts Management (Admin Only)

The **Asset Maintenance & AMC Contracts** module enables administrators to track recurring preventive maintenance schedules and long-term service agreements (Annual Maintenance Contracts) for all society infrastructure and common assets (elevators, diesel generator sets, hydro-pneumatic water pump systems, solar inverters, CCTV networks, and fire safety systems).

### Part A: Preventive Asset Maintenance Tasks (`Maintenance` Sheet)

1. **Scheduling a Maintenance Task:**
   - Navigate to **Maintenance** in the sidebar.
   - On the **Maintenance Schedule** tab, click **+ Schedule Task**.
   - Fill in:
     - **Asset / Equipment Name** (e.g. *DG Set 125kVA, Passenger Lift Wing A*)
     - **Maintenance Type** (e.g. *Preventive Inspection, Filter Replacement, Servicing*)
     - **Frequency** (*MONTHLY, QUARTERLY, HALF_YEARLY, ANNUALLY, AS_NEEDED*)
     - **Next Due Date**
     - **Assigned Vendor / Technician** (optional)
     - **Estimated Cost (Rs.)** (optional)
   - Click **Schedule Task**. The task appears in the schedule table.

2. **Editing a Maintenance Task:**
   - In the Maintenance Schedule table, click the **Edit** (pencil) icon on any task row.
   - Modify the Asset Name, Maintenance Type, Frequency, Next Due Date, Assigned Vendor, Estimated Cost, or Status (`PENDING`, `SCHEDULED`, `OVERDUE`, `COMPLETED`).
   - Click **Save Changes**. The update is saved and logged in `Audit_Log` with action `UPDATE_MAINTENANCE`.

3. **Completing a Maintenance Task:**
   - Click the **Complete** (check mark) icon on any pending or overdue task.
   - Enter Completion Date, Actual Cost (Rs.), and Completion Notes / Technician Remarks.
   - Click **Record Completion**. The task status updates to `COMPLETED` and actual cost telemetry is saved.

4. **Deleting a Maintenance Task:**
   - Click the **Delete** (trash) icon on any task row.
   - Review the confirmation modal warning (*"Are you sure you want to delete the maintenance task for '[Asset Name]'? This action will remove the schedule from the system."*).
   - Click **Yes, Delete Task**. The record is removed from the `Maintenance` sheet and logged in `Audit_Log` with action `DELETE_MAINTENANCE`.

---

### Part B: Annual Maintenance Contracts (AMC) (`AMC_Records` Sheet)

1. **Registering a New AMC:**
   - Navigate to **Maintenance** in the sidebar and switch to the **AMC Contracts** tab.
   - Click **+ Register AMC**.
   - Fill in:
     - **Equipment / System** (e.g. *OTIS Passenger Lifts, Kirloskar 125kVA Diesel Generator*)
     - **Vendor / Service Provider** (e.g. *OTIS Elevator Co., Apex Genset Care*)
     - **Start Date** & **End Date**
     - **Contract Amount (Rs.)**
     - **Contact Person** & **Emergency Support Phone**
     - **Renewal Status** (*ACTIVE, EXPIRED, TERMINATED, RENEWED*)
   - Click **Register AMC**. The contract is saved with automated expiry tracking.

2. **Editing an AMC Record:**
   - In the AMC Contracts table, click the **Edit** (pencil) icon on any contract row.
   - Update the Equipment/System description, Vendor Name, Start Date, End Date, Contract Amount, Contact Person, Support Phone, or Renewal Status.
   - Click **Save Changes**. The updated contract terms are saved and logged in `Audit_Log` with action `UPDATE_AMC`.

3. **Deleting an AMC Record:**
   - Click the **Delete** (trash) icon on any contract row.
   - Review the confirmation modal prompt (*"Are you sure you want to delete the AMC contract for '[Equipment]' with '[Vendor]'? This will permanently remove the contract record."*).
   - Click **Yes, Delete Contract**. The contract is removed from `AMC_Records` and logged in `Audit_Log` with action `DELETE_AMC`.

