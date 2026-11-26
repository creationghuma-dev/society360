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
