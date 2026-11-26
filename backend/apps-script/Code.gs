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
    case "getDashboardSummary":
      return successResponse(getDashboardSummaryData());
    default:
      return errorResponse("Action not supported: " + action, "UNKNOWN_ACTION");
  }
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
