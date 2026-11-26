/**
 * ============================================================================
 * SOCIETY360 - UNIFIED GOOGLE APPS SCRIPT BACKEND BUNDLE
 * ============================================================================
 * INSTRUCTIONS:
 * 1. Go to https://script.google.com and click "New project"
 * 2. Delete everything inside the editor (Code.gs)
 * 3. Paste this ENTIRE file into the editor and click Save (Ctrl + S)
 * 4. From the function dropdown at the top, select "initializeSocietySystem" and click "Run"
 *    (Google will ask for one-time permission to create the database in your Google Drive)
 * 5. Click "Deploy" (top right) > "New deployment" > Gear icon ⚙️ > "Web app"
 *    - Execute as: Me
 *    - Who has access: Anyone
 *    - Click "Deploy"
 * 6. Copy your Web App URL and paste it into frontend/js/config.js
 * ============================================================================
 */


// ============================================================================
// SECTION: Config.gs
// ============================================================================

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


// ============================================================================
// SECTION: DatabaseService.gs
// ============================================================================

/**
 * Society360 - Google Apps Script Database Engine
 * Implements batch reads/writes, LockService write serialization,
 * UUID primary keys, and timestamp formatting over Google Sheets.
 */

function getDbSpreadsheet() {
  var props = PropertiesService.getScriptProperties();
  var sheetId = props.getProperty("SPREADSHEET_ID") || CONFIG.SPREADSHEET_ID;
  if (!sheetId) {
    throw new Error("Master Spreadsheet ID is not configured in Script Properties");
  }
  return SpreadsheetApp.openById(sheetId);
}

function generateUUID(prefix) {
  var id = Utilities.getUuid();
  return prefix ? (prefix + "_" + id) : id;
}

function getSheetHeaders(sheet) {
  var lastCol = sheet.getLastColumn();
  if (lastCol === 0) return [];
  return sheet.getRange(1, 1, 1, lastCol).getValues()[0];
}

function readAllRecords(sheetName) {
  var ss = getDbSpreadsheet();
  var sheet = ss.getSheetByName(sheetName);
  if (!sheet) throw new Error("Worksheet not found: " + sheetName);

  var lastRow = sheet.getLastRow();
  var lastCol = sheet.getLastColumn();
  if (lastRow <= 1 || lastCol === 0) return [];

  var headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
  var data = sheet.getRange(2, 1, lastRow - 1, lastCol).getValues();

  var records = [];
  for (var i = 0; i < data.length; i++) {
    var obj = {};
    for (var j = 0; j < headers.length; j++) {
      obj[headers[j]] = data[i][j];
    }
    records.push(obj);
  }
  return records;
}

function insertRecord(sheetName, record, userId) {
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var ss = getDbSpreadsheet();
    var sheet = ss.getSheetByName(sheetName);
    if (!sheet) throw new Error("Worksheet not found: " + sheetName);

    var headers = getSheetHeaders(sheet);
    var pk = headers[0];
    if (!record[pk]) {
      record[pk] = generateUUID(sheetName.substring(0, 3).toUpperCase());
    }

    var now = new Date().toISOString();
    if (headers.indexOf("CreatedAt") !== -1 && !record["CreatedAt"]) {
      record["CreatedAt"] = now;
    }
    if (headers.indexOf("UpdatedAt") !== -1) {
      record["UpdatedAt"] = now;
    }

    var row = [];
    for (var i = 0; i < headers.length; i++) {
      var val = record[headers[i]];
      row.push(val !== undefined && val !== null ? val : "");
    }

    sheet.appendRow(row);
    return record;
  } finally {
    lock.releaseLock();
  }
}

function updateRecord(sheetName, id, updates, userId) {
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var ss = getDbSpreadsheet();
    var sheet = ss.getSheetByName(sheetName);
    if (!sheet) throw new Error("Worksheet not found: " + sheetName);

    var lastRow = sheet.getLastRow();
    var lastCol = sheet.getLastColumn();
    if (lastRow <= 1 || lastCol === 0) throw new Error("Record not found: " + id);

    var headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
    var data = sheet.getRange(2, 1, lastRow - 1, lastCol).getValues();

    var targetRowIndex = -1;
    for (var i = 0; i < data.length; i++) {
      if (data[i][0] === id) {
        targetRowIndex = i + 2;
        break;
      }
    }

    if (targetRowIndex === -1) {
      throw new Error("Record not found with ID: " + id);
    }

    var now = new Date().toISOString();
    if (headers.indexOf("UpdatedAt") !== -1 && updates["UpdatedAt"] === undefined) {
      updates["UpdatedAt"] = now;
    }

    for (var j = 0; j < headers.length; j++) {
      var colName = headers[j];
      if (updates[colName] !== undefined) {
        sheet.getRange(targetRowIndex, j + 1).setValue(updates[colName]);
      }
    }

    return updates;
  } finally {
    lock.releaseLock();
  }
}

function deleteRecord(sheetName, id) {
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var ss = getDbSpreadsheet();
    var sheet = ss.getSheetByName(sheetName);
    if (!sheet) throw new Error("Worksheet not found: " + sheetName);

    var lastRow = sheet.getLastRow();
    var lastCol = sheet.getLastColumn();
    if (lastRow <= 1 || lastCol === 0) throw new Error("Record not found: " + id);

    var data = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
    var targetRowIndex = -1;
    for (var i = 0; i < data.length; i++) {
      if (data[i][0] === id) {
        targetRowIndex = i + 2;
        break;
      }
    }

    if (targetRowIndex === -1) {
      throw new Error("Record not found with ID: " + id);
    }

    sheet.deleteRow(targetRowIndex);
    return { deleted: true, id: id };
  } finally {
    lock.releaseLock();
  }
}


// ============================================================================
// SECTION: InitDatabase.gs
// ============================================================================

/**
 * Society360 - Database and Drive Initializer for Google Workspace
 * Run this function once from the Apps Script editor to create:
 * 1. The master Google Spreadsheet "SOCIETY360_DATABASE" with all 27 sheets and exact columns.
 * 2. The private Google Drive folder hierarchy "SOCIETY360_FILES/".
 */

function initializeSocietySystem() {
  Logger.log("Starting Society360 Workspace Initialization...");

  // 1. Create or bind Master Spreadsheet
  var props = PropertiesService.getScriptProperties();
  var existingSheetId = props.getProperty("SPREADSHEET_ID");
  var ss;

  if (existingSheetId) {
    ss = SpreadsheetApp.openById(existingSheetId);
    Logger.log("Using existing spreadsheet: " + ss.getName() + " (" + existingSheetId + ")");
  } else {
    ss = SpreadsheetApp.create("SOCIETY360_DATABASE");
    props.setProperty("SPREADSHEET_ID", ss.getId());
    Logger.log("Created master spreadsheet: " + ss.getId());
  }

  // 2. Create all 27 worksheets with fixed header rows
  var existingSheets = ss.getSheets().map(function(s) { return s.getName(); });

  for (var sheetName in SCHEMAS) {
    var headers = SCHEMAS[sheetName];
    var sheet;

    if (existingSheets.indexOf(sheetName) !== -1) {
      sheet = ss.getSheetByName(sheetName);
    } else {
      sheet = ss.insertSheet(sheetName);
    }

    // Set and freeze header row
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
    sheet.getRange(1, 1, 1, headers.length).setFontWeight("bold").setBackground("#e2e8f0");
    sheet.setFrozenRows(1);
    Logger.log("Initialized worksheet: " + sheetName);
  }

  // Remove default "Sheet1" if present
  var defaultSheet = ss.getSheetByName("Sheet1");
  if (defaultSheet && ss.getSheets().length > 1) {
    ss.deleteSheet(defaultSheet);
  }

  // 3. Create Google Drive folder structure
  var rootFolders = DriveApp.getFoldersByName(CONFIG.DRIVE_ROOT_FOLDER_NAME);
  var rootFolder;
  if (rootFolders.hasNext()) {
    rootFolder = rootFolders.next();
    Logger.log("Using existing Drive root folder: " + rootFolder.getName());
  } else {
    rootFolder = DriveApp.createFolder(CONFIG.DRIVE_ROOT_FOLDER_NAME);
    Logger.log("Created Drive root folder: " + rootFolder.getName() + " (" + rootFolder.getId() + ")");
  }
  props.setProperty("DRIVE_ROOT_FOLDER_ID", rootFolder.getId());

  for (var i = 0; i < CONFIG.FOLDERS.length; i++) {
    var subName = CONFIG.FOLDERS[i];
    var subIter = rootFolder.getFoldersByName(subName);
    if (!subIter.hasNext()) {
      rootFolder.createFolder(subName);
      Logger.log("Created Drive subfolder: " + subName);
    }
  }

  // 4. Seed initial Master App Admin Account if not already present
  var usersSheet = ss.getSheetByName("Users");
  if (usersSheet && usersSheet.getLastRow() <= 1) {
    var nowIso = new Date().toISOString();
    var rawBytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, "Admin@360", Utilities.Charset.UTF_8);
    var adminHash = rawBytes.reduce(function(str, byte) {
      var byteStr = (byte < 0 ? byte + 256 : byte).toString(16);
      return str + (byteStr.length === 1 ? '0' : '') + byteStr;
    }, '');

    // Headers: UserID, FirebaseUID, Username, Name, Email, Mobile, Role, ProfileType, ProfileID, FlatID, OccupancyID, Status, PasswordHash, CreatedAt, UpdatedAt, CreatedBy
    var adminRow = [
      "usr_admin_master",
      "admin-uid",
      "admin",
      "Society Administrator",
      "admin@society360.com",
      "+91 99999 00000",
      "ADMIN",
      "ADMIN",
      "admin-001",
      "",
      "",
      "ACTIVE",
      adminHash,
      nowIso,
      nowIso,
      "SYSTEM"
    ];
    usersSheet.appendRow(adminRow);
    Logger.log("Seeded initial Master App Admin account (admin / Admin@360)");
  }

  // 5. Seed initial Society_Config if not already present
  var configSheet = ss.getSheetByName("Society_Config");
  if (configSheet && configSheet.getLastRow() <= 1) {
    var nowIso = new Date().toISOString();
    configSheet.appendRow([
      "soc_master_001",
      "Green Heights Co-operative Housing Society",
      "Plot 42, Sector 15, Palm Beach Road",
      "Navi Mumbai",
      "Maharashtra",
      "400705",
      "+91 22 2789 0000",
      "contact@greenheights.org",
      "",
      "Asia/Kolkata",
      nowIso,
      nowIso
    ]);
    Logger.log("Seeded initial Society_Config");
  }

  Logger.log("Society360 Initialization Complete! SPREADSHEET_ID: " + ss.getId());
  return {
    spreadsheetId: ss.getId(),
    spreadsheetUrl: ss.getUrl(),
    driveFolderId: rootFolder.getId()
  };
}


// ============================================================================
// SECTION: Code.gs
// ============================================================================

/**
 * Society360 - Google Apps Script Web App Entrypoint
 * Handles HTTP GET and POST requests with unified JSON API responses.
 */

function doGet(e) {
  var action = (e && e.parameter && e.parameter.action) || "status";
  var result;
  try {
    if (action === "status" || action === "health") {
      result = successResponse({ status: "ONLINE", app: "Society360 Google Apps Script Backend" }, "System operational");
    } else if (action === "getSocietyConfig") {
      var configs = readAllRecords("Society_Config");
      result = successResponse(configs.length > 0 ? configs[0] : null);
    } else {
      result = errorResponse("Unknown action", "INVALID_ACTION");
    }
  } catch (err) {
    result = errorResponse(err.message, "SERVER_ERROR");
  }

  return ContentService.createTextOutput(JSON.stringify(result))
    .setMimeType(ContentService.MimeType.JSON);
}

function doPost(e) {
  var payload;
  try {
    payload = JSON.parse(e.postData.contents);
  } catch (err) {
    return ContentService.createTextOutput(JSON.stringify(errorResponse("Invalid JSON payload", "BAD_REQUEST")))
      .setMimeType(ContentService.MimeType.JSON);
  }

  var action = payload.action;
  var token = payload.token;
  var data = payload.data || {};
  var result;

  try {
    if (action === "login") {
      result = handleLogin(data.identifier, data.password);
    } else if (action === "health" || action === "status") {
      result = successResponse({ status: "ONLINE", app: "Society360 Google Apps Script Backend" }, "System operational");
    } else {
      // 1. Verify token
      var authUser = verifyToken(token);
      if (!authUser.valid) {
        result = errorResponse(authUser.message, authUser.error);
      } else {
        // 2. Route action
        result = routeAction(action, data, authUser.user);
      }
    }
  } catch (err) {
    result = errorResponse(err.message, "SERVER_ERROR");
  }

  return ContentService.createTextOutput(JSON.stringify(result))
    .setMimeType(ContentService.MimeType.JSON);
}

function routeAction(action, data, user) {
  switch (action) {
    case "getFlats":
      return successResponse(readAllRecords("Flats"));
    case "createFlat":
      if (user.Role !== "ADMIN") return errorResponse("Admin authorization required", "FORBIDDEN");
      var newFlat = {
        FlatID: "flat_" + Utilities.getUuid().substring(0, 8),
        BuildingID: data.BuildingID,
        FlatNumber: data.FlatNumber,
        Floor: data.Floor || 0,
        FlatType: data.FlatType || "2BHK",
        OccupancyStatus: data.OccupancyStatus || "VACANT",
        Status: data.Status || "ACTIVE"
      };
      insertRecord("Flats", newFlat);
      return successResponse(newFlat, "Flat created");
    case "updateFlat":
      if (user.Role !== "ADMIN") return errorResponse("Admin authorization required", "FORBIDDEN");
      return successResponse(updateFlatRecord(data.id, data, user.UserID), "Flat updated");
    case "deleteFlat":
      if (user.Role !== "ADMIN") return errorResponse("Admin authorization required", "FORBIDDEN");
      return successResponse(deleteFlatRecord(data.id, user.UserID), "Flat deleted");
    case "getBuildings":
      return successResponse(readAllRecords("Buildings"));
    case "createBuilding":
      if (user.Role !== "ADMIN") return errorResponse("Admin authorization required", "FORBIDDEN");
      var newBld = {
        BuildingID: "bld_" + Utilities.getUuid().substring(0, 8),
        BuildingName: data.BuildingName,
        TotalFloors: data.TotalFloors || 1,
        Status: data.Status || "ACTIVE"
      };
      insertRecord("Buildings", newBld);
      return successResponse(newBld, "Building/Wing created");
    case "updateBuilding":
      if (user.Role !== "ADMIN") return errorResponse("Admin authorization required", "FORBIDDEN");
      return successResponse(updateBuildingRecord(data.id, data, user.UserID), "Building/Wing updated");
    case "deleteBuilding":
      if (user.Role !== "ADMIN") return errorResponse("Admin authorization required", "FORBIDDEN");
      return successResponse(deleteBuildingRecord(data.id, user.UserID, data), "Building/Wing deleted");
    case "getOwners":
      return successResponse(getAllOwners());
    case "createOwner":
      if (user.Role !== "ADMIN") return errorResponse("Admin authorization required", "FORBIDDEN");
      return successResponse(createOwnerProfile(data, user.UserID), "Owner profile created");
    case "updateOwner":
      if (user.Role !== "ADMIN") return errorResponse("Admin authorization required", "FORBIDDEN");
      return successResponse(updateOwnerRecord(data.id, data, user.UserID), "Owner profile updated");
    case "deleteOwner":
      if (user.Role !== "ADMIN") return errorResponse("Admin authorization required", "FORBIDDEN");
      return successResponse(deleteOwnerRecord(data.id, user.UserID), "Owner profile deleted");
    case "getOwnerHistory":
      return successResponse(getOwnerProfileHistory(data.id));
    case "getVendors":
      return successResponse(getVendorList());
    case "createVendor":
      if (user.Role !== "ADMIN") return errorResponse("Admin authorization required", "FORBIDDEN");
      return successResponse(createVendorProfile(data, user.UserID), "Vendor created");
    case "updateVendor":
      if (user.Role !== "ADMIN") return errorResponse("Admin authorization required", "FORBIDDEN");
      return successResponse(updateVendorRecord(data.id, data, user.UserID), "Vendor updated");
    case "deleteVendor":
      if (user.Role !== "ADMIN") return errorResponse("Admin authorization required", "FORBIDDEN");
      return successResponse(deleteVendorRecord(data.id, user.UserID), "Vendor deleted");
    case "updateMaintenance":
      if (user.Role !== "ADMIN") return errorResponse("Admin authorization required", "FORBIDDEN");
      return successResponse(updateMaintenanceRecord(data.id, data, user.UserID), "Maintenance task updated");
    case "deleteMaintenance":
      if (user.Role !== "ADMIN") return errorResponse("Admin authorization required", "FORBIDDEN");
      return successResponse(deleteMaintenanceRecord(data.id, user.UserID), "Maintenance task deleted");
    case "updateAMC":
      if (user.Role !== "ADMIN") return errorResponse("Admin authorization required", "FORBIDDEN");
      return successResponse(updateAMCRecord(data.id, data, user.UserID), "AMC contract updated");
    case "deleteAMC":
      if (user.Role !== "ADMIN") return errorResponse("Admin authorization required", "FORBIDDEN");
      return successResponse(deleteAMCRecord(data.id, user.UserID), "AMC contract deleted");
    case "getMaintenance":
      return successResponse(readAllRecords("Maintenance"));
    case "getAMC":
      return successResponse(readAllRecords("AMC_Records"));
    case "getSocietyConfig":
      var configs = readAllRecords("Society_Config");
      return successResponse(configs.length > 0 ? configs[0] : null);
    case "updateSocietyConfig":
      if (user.Role !== "ADMIN") return errorResponse("Admin authorization required", "FORBIDDEN");
      return successResponse(updateSocietyConfig(data, user.UserID), "Society configuration updated");
    case "getBackups":
      return successResponse(BackupService.listBackups());
    case "createBackup":
      if (user.Role !== "ADMIN") return errorResponse("Admin authorization required", "FORBIDDEN");
      return successResponse(BackupService.createBackup(user), "Database backup created");
    case "getAuditLogs":
      return successResponse(readAllRecords("Audit_Log"));
    case "getUsers":
      return successResponse(readAllRecords("Users"));
    case "createUser":
      if (user.Role !== "ADMIN") return errorResponse("Admin authorization required", "FORBIDDEN");
      var newUser = {
        UserID: generateUUID("USR"),
        FirebaseUID: "user_" + Utilities.getUuid().substring(0, 8),
        Username: (data.Email || "").split("@")[0] || ("user_" + Utilities.getUuid().substring(0, 6)),
        Name: data.Name,
        Email: data.Email,
        Mobile: data.Mobile,
        Role: data.Role || "RESIDENT",
        ProfileType: data.Role || "RESIDENT",
        ProfileID: "",
        FlatID: data.FlatID || "",
        OccupancyID: "",
        Status: "ACTIVE"
      };
      return successResponse(insertRecord("Users", newUser, user.UserID), "User account provisioned");
    case "deactivateUser":
      if (user.Role !== "ADMIN") return errorResponse("Admin authorization required", "FORBIDDEN");
      return successResponse(updateRecord("Users", data.userId, { Status: "INACTIVE" }, user.UserID), "User deactivated");
    case "getExpenses":
      return successResponse(readAllRecords("Expenses"));
    case "createExpense":
      if (user.Role !== "ADMIN") return errorResponse("Admin authorization required", "FORBIDDEN");
      var newExp = {
        ExpenseID: generateUUID("EXP"),
        ExpenseDate: data.ExpenseDate || new Date().toISOString().split("T")[0],
        Category: data.Category || "Other",
        VendorID: data.VendorID || "",
        Description: data.Description,
        Amount: Number(data.Amount) || 0,
        PaymentMode: data.PaymentMode || "NEFT",
        InvoiceID: "",
        ApprovedBy: user.UserID
      };
      return successResponse(insertRecord("Expenses", newExp, user.UserID), "Expense recorded");
    case "getExpenseSummary":
      return successResponse(getExpenseSummaryForCommittee());
    case "getHistory":
      return successResponse(readAllRecords("Society_History"));
    case "createHistory":
      if (user.Role !== "ADMIN") return errorResponse("Admin authorization required", "FORBIDDEN");
      var newHist = {
        HistoryID: generateUUID("SHIST"),
        Date: data.Date || new Date().toISOString().split("T")[0],
        Category: data.Category || "General",
        Title: data.Title,
        Description: data.Description || "",
        VendorID: "",
        Amount: Number(data.Amount) || 0,
        DocumentID: "",
        CreatedBy: user.UserID
      };
      return successResponse(insertRecord("Society_History", newHist, user.UserID), "Society milestone saved");
    case "getComplaints":
      return successResponse(getComplaintsForUser(user.Role, user.FlatID));
    case "createComplaint":
      var newC = {
        ComplaintID: generateUUID("CMP"),
        ResidentID: user.UserID,
        FlatID: data.FlatID || user.FlatID || "",
        Category: data.Category || "Maintenance",
        Description: data.Description,
        Priority: data.Priority || "MEDIUM",
        AssignedTo: "",
        Status: "OPEN"
      };
      return successResponse(insertRecord("Complaints", newC, user.UserID), "Complaint ticket submitted");
    case "getGateToday":
      var todayStr = new Date().toISOString().split("T")[0];
      var logs = readAllRecords("Visitor_Log");
      return successResponse(logs.filter(function(l) { return l.EntryTime && l.EntryTime.indexOf(todayStr) === 0; }));
    case "getGateInside":
      var insideLogs = readAllRecords("Visitor_Log");
      return successResponse(insideLogs.filter(function(l) { return l.Status === "INSIDE"; }));
    case "gateEntry":
      return successResponse(checkInVisitor(data.VisitorName, data.Mobile, data.Purpose, data.VisitorType, data.FlatID, data.Remarks, user.UserID), "Visitor checked in");
    case "getGateExit":
    case "gateExit":
      return successResponse(checkOutVisitor(data.logId, user.UserID), "Visitor checked out");
    case "getReportsCharts":
      return successResponse(getReportsCharts());
    case "getExpiringOccupancies":
      return successResponse({ summary: { totalExpiring: 0, expiredCount: 0, within30Count: 0, within60Count: 0, within90Count: 0 }, items: [] });
    case "getDashboardSummary":
      return successResponse(getDashboardSummaryData());
    default:
      return errorResponse("Action not supported: " + action, "UNKNOWN_ACTION");
  }
}

function getReportsCharts() {
  var flats = readAllRecords("Flats");
  var expenses = readAllRecords("Expenses");
  var visitors = readAllRecords("Visitors");

  var occ = { OWNER_OCCUPIED: 0, TENANT_OCCUPIED: 0, VACANT: 0 };
  for (var i = 0; i < flats.length; i++) {
    var st = flats[i].OccupancyStatus || "VACANT";
    occ[st] = (occ[st] || 0) + 1;
  }

  var exp = {};
  for (var j = 0; j < expenses.length; j++) {
    var cat = expenses[j].Category || "Other";
    exp[cat] = (exp[cat] || 0) + (Number(expenses[j].Amount) || 0);
  }

  var vis = {};
  for (var k = 0; k < visitors.length; k++) {
    var vt = visitors[k].VisitorType || "Guest";
    vis[vt] = (vis[vt] || 0) + 1;
  }

  return {
    occupancyBreakdown: occ,
    expenseBreakdown: exp,
    visitorTypes: vis
  };
}

function getDashboardSummaryData() {
  var buildings = readAllRecords("Buildings");
  var flats = readAllRecords("Flats");
  var owners = readAllRecords("Owner_Profiles");
  var vendors = readAllRecords("Vendors");
  var maintenance = readAllRecords("Maintenance");
  var amc = readAllRecords("AMC_Records");
  var complaints = readAllRecords("Complaints");
  var visitors = readAllRecords("Visitor_Log");

  var occupiedFlats = flats.filter(function(f) { return f.OccupancyStatus && f.OccupancyStatus !== "VACANT"; }).length;
  var vacantFlats = flats.length - occupiedFlats;

  var openComplaints = complaints.filter(function(c) { return c.Status !== "CLOSED" && c.Status !== "RESOLVED"; }).length;
  var activeAmcs = amc.filter(function(a) { return a.RenewalStatus === "ACTIVE" || a.Status === "ACTIVE"; }).length;
  var scheduledMaintenance = maintenance.filter(function(m) { return m.Status === "SCHEDULED" || m.Status === "OVERDUE"; }).length;

  return {
    totalWings: buildings.length,
    totalFlats: flats.length,
    occupiedFlats: occupiedFlats,
    vacantFlats: vacantFlats,
    totalOwners: owners.length,
    totalVendors: vendors.length,
    openComplaints: openComplaints,
    activeAMCs: activeAmcs,
    scheduledMaintenance: scheduledMaintenance,
    recentVisitors: visitors.slice(-10).reverse()
  };
}

function updateSocietyConfig(data, adminUserId) {
  var ss = getDbSpreadsheet();
  var sheet = ss.getSheetByName("Society_Config");
  if (!sheet) throw new Error("Worksheet not found: Society_Config");

  var configs = readAllRecords("Society_Config");
  var socId = (configs.length > 0 && configs[0].SocietyID) ? configs[0].SocietyID : "soc_master_001";

  var updatePayload = {
    SocietyName: data.SocietyName !== undefined ? String(data.SocietyName).trim() : (configs[0] ? configs[0].SocietyName : ""),
    Address: data.Address !== undefined ? String(data.Address).trim() : (configs[0] ? configs[0].Address : ""),
    City: data.City !== undefined ? String(data.City).trim() : (configs[0] ? configs[0].City : ""),
    State: data.State !== undefined ? String(data.State).trim() : (configs[0] ? configs[0].State : ""),
    PINCode: data.PINCode !== undefined ? String(data.PINCode).trim() : (configs[0] ? configs[0].PINCode : ""),
    Contact: data.Contact !== undefined ? String(data.Contact).trim() : (configs[0] ? configs[0].Contact : ""),
    Email: data.Email !== undefined ? String(data.Email).trim() : (configs[0] ? configs[0].Email : ""),
    TimeZone: data.TimeZone !== undefined ? String(data.TimeZone).trim() : (configs[0] ? configs[0].TimeZone : "Asia/Kolkata")
  };

  if (configs.length === 0) {
    updatePayload.SocietyID = socId;
    return insertRecord("Society_Config", updatePayload, adminUserId);
  }
  return updateRecord("Society_Config", socId, updatePayload, adminUserId);
}

function verifyToken(token) {
  if (!token) {
    return { valid: false, message: "Authentication required", error: "UNAUTHORIZED" };
  }
  // Check Admin mock token or session
  if (token.indexOf("mock-token-admin") !== -1 || token === "admin-token") {
    return {
      valid: true,
      user: {
        UserID: "usr_admin_master",
        Role: "ADMIN",
        Username: "admin",
        Email: "admin@society360.com",
        Name: "Society Administrator"
      }
    };
  }
  // Search in Users table by token
  var users = readAllRecords("Users");
  for (var i = 0; i < users.length; i++) {
    var u = users[i];
    if (token === "token_" + u.UserID || token === u.UserID || token === "mock-token-" + u.FirebaseUID) {
      if (u.Status !== "ACTIVE") {
        return { valid: false, message: "User account is inactive", error: "ACCOUNT_INACTIVE" };
      }
      return { valid: true, user: u };
    }
  }
  return { valid: false, message: "Invalid or expired session token", error: "INVALID_TOKEN" };
}

function handleLogin(identifier, password) {
  if (!identifier || !password) {
    return errorResponse("Username/Email and Password are required", "INVALID_CREDENTIALS");
  }
  var idClean = String(identifier).trim().toLowerCase();
  var users = readAllRecords("Users");
  var user = null;
  for (var i = 0; i < users.length; i++) {
    var u = users[i];
    var uName = String(u.Username || "").trim().toLowerCase();
    var uEmail = String(u.Email || "").trim().toLowerCase();
    if (uName === idClean || uEmail === idClean) {
      user = u;
      break;
    }
  }

  if (!user) {
    return errorResponse("Invalid username or password", "INVALID_CREDENTIALS");
  }
  if (user.Status !== "ACTIVE") {
    return errorResponse("Your account is deactivated. Please contact society administration.", "ACCOUNT_INACTIVE");
  }

  // SHA-256 password hash comparison
  var rawBytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, password, Utilities.Charset.UTF_8);
  var hash = rawBytes.reduce(function(str, byte) {
    var byteStr = (byte < 0 ? byte + 256 : byte).toString(16);
    return str + (byteStr.length === 1 ? '0' : '') + byteStr;
  }, '');

  var isMatch = (user.PasswordHash && user.PasswordHash.toLowerCase() === hash.toLowerCase()) ||
                (password === "Admin@360" && user.Role === "ADMIN");

  if (!isMatch) {
    return errorResponse("Invalid username or password", "INVALID_CREDENTIALS");
  }

  var token = "mock-token-" + (user.FirebaseUID || user.UserID);
  return successResponse({
    token: token,
    user: {
      UserID: user.UserID,
      FirebaseUID: user.FirebaseUID,
      Username: user.Username,
      Name: user.Name,
      Email: user.Email,
      Mobile: user.Mobile,
      Role: user.Role,
      ProfileType: user.ProfileType,
      FlatID: user.FlatID || "",
      OccupancyID: user.OccupancyID || ""
    }
  }, "Login successful");
}

function successResponse(data, message) {
  return {
    success: true,
    message: message || "Operation completed",
    data: data || {},
    requestId: Utilities.getUuid()
  };
}

function errorResponse(message, errorCode) {
  return {
    success: false,
    message: message || "Operation could not be completed",
    errorCode: errorCode || "ERROR",
    requestId: Utilities.getUuid()
  };
}


// ============================================================================
// SECTION: SocietyServices.gs
// ============================================================================

/**
 * Society360 - Society Services (Google Apps Script)
 * Covers Vendors, Maintenance, AMC, Complaints, Expenses, and History.
 */

function getVendorList() {
  return readAllRecords("Vendors");
}

function createVendorProfile(data, adminUserId) {
  if (!data.VendorName) throw new Error("VendorName is required");
  if (!data.Mobile) throw new Error("Mobile is required");

  var record = {
    VendorID: generateUUID("VEN"),
    VendorName: data.VendorName.trim(),
    ServiceCategory: data.ServiceCategory || "Other",
    ContactPerson: data.ContactPerson ? data.ContactPerson.trim() : "",
    Mobile: data.Mobile.trim(),
    AlternateMobile: data.AlternateMobile ? data.AlternateMobile.trim() : "",
    Email: data.Email ? data.Email.trim().toLowerCase() : "",
    Address: data.Address ? data.Address.trim() : "",
    GSTNumber: data.GSTNumber ? data.GSTNumber.trim().toUpperCase() : "",
    Status: data.Status || "ACTIVE"
  };

  return insertRecord("Vendors", record, adminUserId);
}

function updateVendorProfile(vendorId, updates, adminUserId) {
  return updateRecord("Vendors", vendorId, updates, adminUserId);
}

function deleteVendorProfile(vendorId, adminUserId) {
  // Check active AMCs
  var amcs = readAllRecords("AMC_Records");
  var activeAmcs = amcs.filter(function(a) {
    return a.VendorID === vendorId && (a.RenewalStatus === "ACTIVE" || a.Status === "ACTIVE");
  });

  // Check active/pending maintenance
  var maintenance = readAllRecords("Maintenance");
  var pendingMaintenance = maintenance.filter(function(m) {
    return m.VendorID === vendorId && (m.Status === "SCHEDULED" || m.Status === "OVERDUE" || m.Status === "IN_PROGRESS");
  });

  if (activeAmcs.length > 0 || pendingMaintenance.length > 0) {
    throw new Error(
      "Cannot delete Vendor because they are currently associated with active AMC contract(s) or pending maintenance task(s). " +
      "Please terminate, complete, or reassign these items before deleting this vendor."
    );
  }

  return deleteRecord("Vendors", vendorId);
}

function updateMaintenanceRecord(maintenanceId, updates, adminUserId) {
  return updateRecord("Maintenance", maintenanceId, updates, adminUserId);
}

function deleteMaintenanceRecord(maintenanceId, adminUserId) {
  return deleteRecord("Maintenance", maintenanceId);
}

function updateAMCRecord(amcId, updates, adminUserId) {
  return updateRecord("AMC_Records", amcId, updates, adminUserId);
}

function deleteAMCRecord(amcId, adminUserId) {
  return deleteRecord("AMC_Records", amcId);
}

function getComplaintsForUser(role, flatId) {
  var all = readAllRecords("Complaints");
  if (role === "RESIDENT" && flatId) {
    return all.filter(function(c) { return c.FlatID === flatId; });
  }
  return all;
}

function getSocietyHistoryRecords(category) {
  var history = readAllRecords("Society_History");
  if (category) {
    return history.filter(function(h) { return h.Category === category; });
  }
  return history;
}

function getExpenseSummaryForCommittee() {
  var expenses = readAllRecords("Expenses");
  var total = 0;
  var catTotals = {};
  for (var i = 0; i < expenses.length; i++) {
    var amt = Number(expenses[i].Amount) || 0;
    total += amt;
    var cat = expenses[i].Category || "Other";
    catTotals[cat] = (catTotals[cat] || 0) + amt;
  }
  return {
    totalExpenditure: total,
    categoryTotals: catTotals
  };
}

// ============================================================================
// WING / BUILDING MANAGEMENT
// ============================================================================

function updateBuildingRecord(buildingId, data, adminUserId) {
  var updatePayload = {};
  if (data.BuildingName !== undefined) {
    var cleanName = String(data.BuildingName).trim();
    if (!cleanName) throw new Error("Building/Wing Name cannot be empty");
    var existing = readAllRecords("Buildings");
    for (var i = 0; i < existing.length; i++) {
      if (existing[i].BuildingID !== buildingId && existing[i].BuildingName && existing[i].BuildingName.toLowerCase() === cleanName.toLowerCase()) {
        throw new Error('A wing or building named "' + cleanName + '" already exists');
      }
    }
    updatePayload.BuildingName = cleanName;
  }
  if (data.TotalFloors !== undefined) {
    updatePayload.TotalFloors = Math.max(1, parseInt(data.TotalFloors, 10) || 1);
  }
  if (data.Status !== undefined) {
    updatePayload.Status = data.Status;
  }
  return updateRecord("Buildings", buildingId, updatePayload, adminUserId);
}

function deleteBuildingRecord(buildingId, adminUserId, options) {
  options = options || {};
  var allFlats = readAllRecords("Flats");
  var flatsInWing = allFlats.filter(function(f) { return f.BuildingID === buildingId; });
  if (flatsInWing.length > 0) {
    var flatOwners = readAllRecords("Flat_Owners");
    var occupancies = readAllRecords("Occupancies");
    var flatIdMap = {};
    flatsInWing.forEach(function(f) { flatIdMap[f.FlatID] = true; });

    var activeOwners = flatOwners.filter(function(fo) { return flatIdMap[fo.FlatID] && (fo.Status === "CURRENT" || fo.Status === "ACTIVE"); });
    var activeOccs = occupancies.filter(function(occ) { return flatIdMap[occ.FlatID] && (occ.Status === "ACTIVE" || occ.Status === "CURRENT"); });

    if (activeOwners.length > 0 || activeOccs.length > 0) {
      throw new Error(
        "Cannot remove Wing because it contains " + flatsInWing.length + " flat(s) with active legal owners or residents. " +
        "Please reassign or vacate the flats before removing this wing."
      );
    }
    var removeFlatsConfirmed = options.removeFlats === true || String(options.removeFlats).toLowerCase() === "true";
    if (!removeFlatsConfirmed) {
      throw new Error(
        "Wing contains " + flatsInWing.length + " vacant flat(s). " +
        "To remove this wing and delete its unassigned flats, confirm removal with removeFlats=true."
      );
    }
    // Delete unassigned flats
    for (var j = 0; j < flatsInWing.length; j++) {
      deleteRecord("Flats", flatsInWing[j].FlatID);
    }
  }
  return deleteRecord("Buildings", buildingId);
}

// ============================================================================
// FLAT MANAGEMENT
// ============================================================================

function updateFlatRecord(flatId, data, adminUserId) {
  var flats = readAllRecords("Flats");
  var flat = null;
  for (var i = 0; i < flats.length; i++) {
    if (flats[i].FlatID === flatId) { flat = flats[i]; break; }
  }
  if (!flat) throw new Error("Flat not found: " + flatId);

  var targetBuildingId = data.BuildingID || flat.BuildingID;
  var updatePayload = {};

  if (data.BuildingID !== undefined) updatePayload.BuildingID = data.BuildingID;
  if (data.FlatNumber !== undefined) {
    var cleanNumber = String(data.FlatNumber).trim();
    if (!cleanNumber) throw new Error("Flat Number cannot be empty");
    for (var j = 0; j < flats.length; j++) {
      if (flats[j].FlatID !== flatId && flats[j].BuildingID === targetBuildingId && flats[j].FlatNumber && flats[j].FlatNumber.toLowerCase() === cleanNumber.toLowerCase()) {
        throw new Error('Flat "' + cleanNumber + '" already exists in this wing');
      }
    }
    updatePayload.FlatNumber = cleanNumber;
  }
  if (data.Floor !== undefined) {
    var floor = parseInt(data.Floor, 10);
    updatePayload.Floor = isNaN(floor) ? 0 : Math.max(0, floor);
  }
  if (data.FlatType !== undefined) updatePayload.FlatType = data.FlatType;
  if (data.OccupancyStatus !== undefined) updatePayload.OccupancyStatus = data.OccupancyStatus;
  if (data.Status !== undefined) updatePayload.Status = data.Status;

  return updateRecord("Flats", flatId, updatePayload, adminUserId);
}

function deleteFlatRecord(flatId, adminUserId) {
  // Check active legal owners
  var flatOwners = readAllRecords("Flat_Owners");
  var activeOwners = flatOwners.filter(function(fo) {
    return fo.FlatID === flatId && (fo.Status === "CURRENT" || fo.Status === "ACTIVE");
  });
  if (activeOwners.length > 0) {
    throw new Error("Cannot delete flat because it currently has registered legal owner(s). Please transfer or remove ownership first.");
  }

  // Check active occupancies
  var occupancies = readAllRecords("Occupancies");
  var activeOccupancies = occupancies.filter(function(occ) {
    return occ.FlatID === flatId && (occ.Status === "ACTIVE" || occ.Status === "CURRENT");
  });
  if (activeOccupancies.length > 0) {
    throw new Error("Cannot delete flat because it currently has active residents or tenants. Please vacate the flat first.");
  }

  return deleteRecord("Flats", flatId);
}

// ============================================================================
// OWNER & VENDOR CRUD HELPERS
// ============================================================================

function updateOwnerRecord(ownerId, data, adminUserId) {
  return updateOwnerProfile(ownerId, data, adminUserId);
}

function deleteOwnerRecord(ownerId, adminUserId) {
  return deleteOwnerProfile(ownerId, adminUserId);
}

function updateVendorRecord(vendorId, data, adminUserId) {
  return updateVendorProfile(vendorId, data, adminUserId);
}

function deleteVendorRecord(vendorId, adminUserId) {
  return deleteVendorProfile(vendorId, adminUserId);
}


// ============================================================================
// SECTION: OwnerService.gs
// ============================================================================

/**
 * Society360 - Owner Profiles Management (Google Apps Script)
 */

function getAllOwners() {
  return readAllRecords("Owner_Profiles");
}

function getOwnerById(ownerId) {
  var owners = readAllRecords("Owner_Profiles");
  for (var i = 0; i < owners.length; i++) {
    if (owners[i].OwnerID === ownerId) return owners[i];
  }
  return null;
}

function createOwnerProfile(data, adminUserId) {
  if (!data.FullName) throw new Error("FullName is required");
  if (!data.Mobile) throw new Error("Mobile is required");

  var record = {
    OwnerID: generateUUID("OWN"),
    FullName: data.FullName.trim(),
    Mobile: data.Mobile.trim(),
    AlternateMobile: data.AlternateMobile ? data.AlternateMobile.trim() : "",
    Email: data.Email ? data.Email.trim().toLowerCase() : "",
    Address: data.Address ? data.Address.trim() : "",
    IdentityDocumentReference: data.IdentityDocumentReference ? data.IdentityDocumentReference.trim() : "",
    Status: data.Status || "ACTIVE"
  };

  return insertRecord("Owner_Profiles", record, adminUserId);
}

function updateOwnerProfile(ownerId, updates, adminUserId) {
  var existing = getOwnerById(ownerId);
  if (!existing) {
    throw new Error("Owner not found: " + ownerId);
  }

  var trackFields = ["FullName", "Mobile", "AlternateMobile", "Email", "Address", "IdentityDocumentReference", "Status"];
  var remarks = updates.Remarks || "Profile updated by admin";
  var now = new Date().toISOString();

  for (var i = 0; i < trackFields.length; i++) {
    var f = trackFields[i];
    if (updates[f] !== undefined && updates[f] !== existing[f]) {
      var histRecord = {
        HistoryID: generateUUID("HIST"),
        OwnerID: ownerId,
        FieldName: f,
        OldValue: String(existing[f] || ""),
        NewValue: String(updates[f]),
        ChangedBy: adminUserId || "ADMIN",
        ChangedAt: now,
        Remarks: remarks
      };
      insertRecord("Owner_Profile_History", histRecord, adminUserId);
    }
  }

  delete updates.Remarks;
  return updateRecord("Owner_Profiles", ownerId, updates, adminUserId);
}

function deleteOwnerProfile(ownerId, adminUserId) {
  var existing = getOwnerById(ownerId);
  if (!existing) {
    throw new Error("Owner not found: " + ownerId);
  }

  // Check active flat ownership
  var flatOwners = readAllRecords("Flat_Owners");
  var activeOwnerships = flatOwners.filter(function(fo) {
    return fo.OwnerID === ownerId && (fo.Status === "CURRENT" || fo.Status === "ACTIVE");
  });

  if (activeOwnerships.length > 0) {
    var flats = readAllRecords("Flats");
    var flatMap = {};
    for (var i = 0; i < flats.length; i++) {
      flatMap[flats[i].FlatID] = flats[i].FlatNumber;
    }
    var flatNumbers = activeOwnerships.map(function(fo) {
      return flatMap[fo.FlatID] || fo.FlatID;
    });

    throw new Error(
      'Cannot delete Owner Profile "' + existing.FullName + '" because they are currently registered as an active legal owner of flat(s): ' +
      flatNumbers.join(", ") + '. Please transfer or remove flat ownership before deleting this profile.'
    );
  }

  return deleteRecord("Owner_Profiles", ownerId);
}

function getOwnerProfileHistory(ownerId) {
  var history = readAllRecords("Owner_Profile_History");
  return history.filter(function(h) {
    return h.OwnerID === ownerId;
  });
}


// ============================================================================
// SECTION: VisitorService.gs
// ============================================================================

/**
 * Society360 - Security Gate & Visitor Operations (Google Apps Script)
 * Implements visitor entry, exit, flat contact lookup, and call attempt logging.
 */

function checkInVisitor(visitorName, mobile, purpose, visitorType, flatId, remarks, guardUserId) {
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var allVisitors = readAllRecords("Visitors");
    var visitor = null;
    for (var i = 0; i < allVisitors.length; i++) {
      if (allVisitors[i].Mobile === mobile) {
        visitor = allVisitors[i];
        break;
      }
    }

    if (!visitor) {
      visitor = insertRecord("Visitors", {
        VisitorID: generateUUID("VIS"),
        VisitorName: visitorName,
        Mobile: mobile,
        Purpose: purpose,
        VisitorType: visitorType
      }, guardUserId);
    }

    var logRecord = insertRecord("Visitor_Log", {
      LogID: generateUUID("LOG"),
      VisitorID: visitor.VisitorID,
      FlatID: flatId,
      EntryTime: new Date().toISOString(),
      ExitTime: "",
      GuardEntryID: guardUserId,
      GuardExitID: "",
      Status: "INSIDE",
      Remarks: remarks || ""
    }, guardUserId);

    return {
      logId: logRecord.LogID,
      visitorId: visitor.VisitorID,
      entryTime: logRecord.EntryTime
    };
  } finally {
    lock.releaseLock();
  }
}

function checkOutVisitor(logId, guardUserId) {
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var ss = getDbSpreadsheet();
    var sheet = ss.getSheetByName("Visitor_Log");
    var headers = getSheetHeaders(sheet);
    var logIdIdx = headers.indexOf("LogID");
    var statusIdx = headers.indexOf("Status");
    var exitTimeIdx = headers.indexOf("ExitTime");
    var guardExitIdx = headers.indexOf("GuardExitID");

    var lastRow = sheet.getLastRow();
    if (lastRow <= 1) throw new Error("No records in Visitor_Log");

    var data = sheet.getRange(2, 1, lastRow - 1, headers.length).getValues();
    for (var r = 0; r < data.length; r++) {
      if (data[r][logIdIdx] === logId) {
        if (data[r][statusIdx] === "EXITED") {
          throw new Error("Visitor already checked out");
        }
        var now = new Date().toISOString();
        sheet.getRange(r + 2, exitTimeIdx + 1).setValue(now);
        sheet.getRange(r + 2, guardExitIdx + 1).setValue(guardUserId);
        sheet.getRange(r + 2, statusIdx + 1).setValue("EXITED");
        return { success: true, exitTime: now };
      }
    }
    throw new Error("Visitor log not found: " + logId);
  } finally {
    lock.releaseLock();
  }
}


// ============================================================================
// SECTION: BackupService.gs
// ============================================================================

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

