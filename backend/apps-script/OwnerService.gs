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
