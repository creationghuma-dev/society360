/**
 * Society360 - Google Apps Script Configuration & Schema Definitions
 */

var CONFIG = {
  SPREADSHEET_ID: "", // Set to master spreadsheet ID in Apps Script Script Properties
  FIREBASE_API_KEY: "", // Set in Apps Script Script Properties
  TIMEZONE: "Asia/Kolkata",
  DRIVE_ROOT_FOLDER_NAME: "SOCIETY360_FILES",
  FOLDERS: [
    "Society_Documents",
    "Ownership_Documents",
    "Tenant_Agreements",
    "Vendor_Documents",
    "AMC_Contracts",
    "Maintenance_Reports",
    "Complaint_Attachments",
    "Invoices",
    "Society_History",
    "Database_Backups"
  ]
};

var SCHEMAS = {
  Society_Config: ["SocietyID", "SocietyName", "Address", "City", "State", "PINCode", "Contact", "Email", "LogoFileID", "TimeZone", "CreatedAt", "UpdatedAt"],
  Buildings: ["BuildingID", "BuildingName", "TotalFloors", "Status", "CreatedAt", "UpdatedAt"],
  Flats: ["FlatID", "BuildingID", "FlatNumber", "Floor", "FlatType", "OccupancyStatus", "Status", "CreatedAt", "UpdatedAt"],
  Owner_Profiles: ["OwnerID", "FullName", "Mobile", "AlternateMobile", "Email", "Address", "IdentityDocumentReference", "Status", "CreatedAt", "UpdatedAt"],
  Flat_Owners: ["OwnershipID", "FlatID", "OwnerID", "OwnershipShare", "IsPrimaryOwner", "EffectiveFrom", "EffectiveTo", "TransferReference", "Status", "CreatedAt", "CreatedBy"],
  Ownership_Transfers: ["TransferID", "FlatID", "TransferDate", "TransferType", "PreviousOwnershipIDs", "NewOwnershipIDs", "TransferDocumentID", "Remarks", "ProcessedBy", "ProcessedAt", "Status"],
  Owner_Profile_History: ["HistoryID", "OwnerID", "FieldName", "OldValue", "NewValue", "ChangedBy", "ChangedAt", "Remarks"],
  Occupancies: ["OccupancyID", "FlatID", "OccupancyType", "StartDate", "EndDate", "AgreementStartDate", "AgreementEndDate", "PrimaryResidentID", "Status", "CreatedAt", "UpdatedAt"],
  Residents: ["ResidentID", "OccupancyID", "Name", "Mobile", "AlternateMobile", "Email", "Relationship", "IsPrimaryContact", "LoginEnabled", "Status", "CreatedAt", "UpdatedAt"],
  Occupancy_Documents: ["OccupancyDocumentID", "OccupancyID", "DocumentType", "DocumentID", "ValidFrom", "ValidTo", "UploadedBy", "UploadedAt"],
  Users: ["UserID", "FirebaseUID", "Username", "Name", "Email", "Mobile", "Role", "ProfileType", "ProfileID", "FlatID", "OccupancyID", "Status", "PasswordHash", "CreatedAt", "UpdatedAt", "CreatedBy"],
  Committee_Members: ["CommitteeID", "UserID", "Name", "Designation", "Mobile", "Email", "TermStartDate", "TermEndDate", "Status"],
  Security_Guards: ["GuardID", "UserID", "Name", "Mobile", "EmployeeCode", "JoiningDate", "Shift", "Status"],
  Visitors: ["VisitorID", "VisitorName", "Mobile", "Purpose", "VisitorType", "CreatedAt"],
  Visitor_Log: ["LogID", "VisitorID", "FlatID", "EntryTime", "ExitTime", "GuardEntryID", "GuardExitID", "Status", "Remarks", "CreatedAt", "UpdatedAt"],
  Visitor_Call_Log: ["CallLogID", "VisitorLogID", "FlatID", "TargetType", "TargetPersonID", "PhoneNumberSnapshot", "AttemptedBy", "AttemptedAt", "Remarks"],
  Vendors: ["VendorID", "VendorName", "ServiceCategory", "ContactPerson", "Mobile", "AlternateMobile", "Email", "Address", "GSTNumber", "Status", "CreatedAt", "UpdatedAt"],
  Vendor_History: ["HistoryID", "VendorID", "WorkDate", "WorkDescription", "Amount", "Rating", "Remarks", "AttachmentID", "CreatedAt"],
  Maintenance: ["MaintenanceID", "Category", "AssetName", "Location", "Frequency", "LastServiceDate", "NextDueDate", "VendorID", "Status", "Remarks", "CreatedAt", "UpdatedAt"],
  AMC_Records: ["AMC_ID", "VendorID", "Equipment", "StartDate", "EndDate", "ContractAmount", "RenewalStatus", "DocumentID", "Remarks", "CreatedAt"],
  Complaints: ["ComplaintID", "ResidentID", "FlatID", "Category", "Description", "Priority", "AssignedTo", "Status", "CreatedAt", "ClosedAt", "UpdatedAt"],
  Complaint_Updates: ["UpdateID", "ComplaintID", "UpdatedBy", "UpdateDate", "Remarks", "AttachmentID"],
  Expenses: ["ExpenseID", "ExpenseDate", "Category", "VendorID", "Description", "Amount", "PaymentMode", "InvoiceID", "ApprovedBy", "CreatedAt"],
  Society_History: ["HistoryID", "Date", "Category", "Title", "Description", "VendorID", "Amount", "DocumentID", "CreatedBy", "CreatedAt"],
  Documents: ["DocumentID", "FileName", "FileType", "DriveFileID", "RelatedModule", "RelatedRecordID", "UploadedBy", "UploadedAt"],
  Audit_Log: ["AuditID", "Timestamp", "UserID", "Role", "Action", "Module", "RecordID", "Result", "Details"],
  System_Log: ["LogID", "Timestamp", "Severity", "Module", "ErrorCode", "Message", "RequestID"]
};
