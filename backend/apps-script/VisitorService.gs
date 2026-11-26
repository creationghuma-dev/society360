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
