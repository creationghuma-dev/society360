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
