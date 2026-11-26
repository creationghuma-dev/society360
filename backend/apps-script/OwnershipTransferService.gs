/**
 * Society360 - Ownership & Ownership Transfer Management (Google Apps Script)
 * Manages joint ownership validation, historical records, and decoupled tenant occupancies.
 */

function getFlatOwnership(flatId) {
  var allOwners = readAllRecords("Flat_Owners");
  var flatOwners = allOwners.filter(function(o) { return o.FlatID === flatId; });
  var profiles = readAllRecords("Owner_Profiles");
  var profileMap = {};
  for (var i = 0; i < profiles.length; i++) {
    profileMap[profiles[i].OwnerID] = profiles[i];
  }

  var current = [];
  var history = [];

  for (var j = 0; j < flatOwners.length; j++) {
    var fo = flatOwners[j];
    var prof = profileMap[fo.OwnerID] || {};
    var item = {
      OwnershipID: fo.OwnershipID,
      FlatID: fo.FlatID,
      OwnerID: fo.OwnerID,
      FullName: prof.FullName || "Unknown",
      Mobile: prof.Mobile || "",
      Email: prof.Email || "",
      OwnershipShare: fo.OwnershipShare,
      IsPrimaryOwner: fo.IsPrimaryOwner,
      EffectiveFrom: fo.EffectiveFrom,
      EffectiveTo: fo.EffectiveTo,
      Status: fo.Status
    };
    if (fo.Status === "CURRENT") {
      current.push(item);
    } else {
      history.push(item);
    }
  }

  return {
    flatId: flatId,
    currentOwners: current,
    ownershipHistory: history
  };
}

function transferFlatOwnership(flatId, transferType, transferDate, newOwners, docId, remarks, adminUserId) {
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    var ss = getDbSpreadsheet();
    var sheet = ss.getSheetByName("Flat_Owners");
    var headers = getSheetHeaders(sheet);
    var lastRow = sheet.getLastRow();

    var flatIdIdx = headers.indexOf("FlatID");
    var statusIdx = headers.indexOf("Status");
    var effToIdx = headers.indexOf("EffectiveTo");
    var ownershipIdIdx = headers.indexOf("OwnershipID");

    var prevIds = [];

    // Close current ownerships
    if (lastRow > 1) {
      var data = sheet.getRange(2, 1, lastRow - 1, headers.length).getValues();
      for (var r = 0; r < data.length; r++) {
        if (data[r][flatIdIdx] === flatId && data[r][statusIdx] === "CURRENT") {
          prevIds.push(data[r][ownershipIdIdx]);
          sheet.getRange(r + 2, effToIdx + 1).setValue(transferDate);
          sheet.getRange(r + 2, statusIdx + 1).setValue("HISTORICAL");
        }
      }
    }

    var transferId = generateUUID("TRF");
    var newIds = [];

    // Insert new ownerships
    for (var n = 0; n < newOwners.length; n++) {
      var rec = insertRecord("Flat_Owners", {
        FlatID: flatId,
        OwnerID: newOwners[n].OwnerID,
        OwnershipShare: Number(newOwners[n].OwnershipShare),
        IsPrimaryOwner: String(newOwners[n].IsPrimaryOwner).toUpperCase() === "TRUE" ? "TRUE" : "FALSE",
        EffectiveFrom: transferDate,
        EffectiveTo: "",
        TransferReference: transferId,
        Status: "CURRENT",
        CreatedBy: adminUserId
      }, adminUserId);
      newIds.push(rec.OwnershipID);
    }

    // Insert transfer record
    insertRecord("Ownership_Transfers", {
      TransferID: transferId,
      FlatID: flatId,
      TransferDate: transferDate,
      TransferType: transferType,
      PreviousOwnershipIDs: prevIds.join(","),
      NewOwnershipIDs: newIds.join(","),
      TransferDocumentID: docId || "",
      Remarks: remarks || "",
      ProcessedBy: adminUserId,
      ProcessedAt: new Date().toISOString(),
      Status: "COMPLETED"
    }, adminUserId);

    return {
      success: true,
      transferId: transferId,
      previousOwnershipIDs: prevIds,
      newOwnershipIDs: newIds
    };
  } finally {
    lock.releaseLock();
  }
}
