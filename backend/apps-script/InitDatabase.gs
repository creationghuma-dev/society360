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
