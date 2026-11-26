/**
 * Society360 - Local Development & Testing Server
 * Provides full REST and GAS-compatible API endpoints for testing
 * with the 27 Google Sheets worksheets.
 */

const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');

const db = require('../database/databaseService');
const authService = require('../services/authService');
const authorizationService = require('../services/authorizationService');
const validationService = require('../services/validationService');
const auditService = require('../services/auditService');
const societyService = require('../services/societyService');
const buildingService = require('../services/buildingService');
const flatService = require('../services/flatService');
const userService = require('../services/userService');
const ownerService = require('../services/ownerService');
const ownershipService = require('../services/ownershipService');
const occupancyService = require('../services/occupancyService');
const visitorService = require('../services/visitorService');
const vendorService = require('../services/vendorService');
const maintenanceService = require('../services/maintenanceService');
const complaintService = require('../services/complaintService');
const historyService = require('../services/historyService');
const expenseService = require('../services/expenseService');
const reportService = require('../services/reportService');
const backupService = require('../services/backupService');

const app = express();
const PORT = process.env.PORT || 3000;
const HOST = '127.0.0.1';

// Middlewares
app.use(cors());
app.use(express.json());

// In-Memory Rate Limiting / Flood Protection (Section 22)
const rateLimitMap = new Map();
function rateLimiter(req, res, next) {
  if (!req.path.startsWith('/api/')) return next();
  const ip = req.ip || req.socket.remoteAddress || '127.0.0.1';
  const now = Date.now();
  const windowMs = 60 * 1000;
  const maxRequests = 300; // Generous ceiling for automated suites, prevents flood abuse

  let entry = rateLimitMap.get(ip);
  if (!entry || now - entry.startTime > windowMs) {
    entry = { startTime: now, count: 1 };
    rateLimitMap.set(ip, entry);
  } else {
    entry.count++;
  }

  if (entry.count > maxRequests) {
    return res.status(429).json(validationService.errorResponse('Request rate limit exceeded. Please wait a moment.', 'RATE_LIMITED'));
  }
  next();
}
app.use(rateLimiter);

// Serve frontend static files
const frontendDir = path.resolve(__dirname, '../../frontend');
app.use(express.static(frontendDir));

/**
 * Request Authentication Middleware
 */
async function authenticate(req, res, next) {
  const token = req.headers.authorization || req.body?.token;
  if (!token) {
    return res.status(401).json(
      validationService.errorResponse('Authentication token is required', 'UNAUTHENTICATED')
    );
  }

  const authResult = await authService.verifyToken(token);
  if (!authResult.valid) {
    return res.status(401).json(
      validationService.errorResponse(authResult.message, authResult.error)
    );
  }

  req.user = authResult.user;
  next();
}

/**
 * Health & Status Endpoints
 */
app.get('/api/health', (req, res) => {
  res.json(validationService.successResponse({
    status: 'ONLINE',
    mode: 'LOCAL_TESTING_SERVER',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    port: PORT
  }, 'Society360 Server is healthy'));
});

app.get('/api/status', async (req, res) => {
  try {
    const stats = await db.getTableStats();
    res.json(validationService.successResponse({
      server: 'ONLINE',
      mode: 'LOCAL_TESTING',
      tables: stats
    }, 'Database and server status'));
  } catch (err) {
    res.status(500).json(validationService.errorResponse(err.message, 'INTERNAL_ERROR'));
  }
});

/**
 * Auth Endpoints
 */
app.post('/api/auth/login', async (req, res) => {
  const { identifier, password } = req.body;
  if (!identifier) {
    return res.status(400).json(validationService.errorResponse('Identifier (email or mobile) is required', 'VALIDATION_ERROR'));
  }

  const result = await authService.login(identifier, password);
  if (!result.success) {
    return res.status(401).json(validationService.errorResponse(result.message, result.errorCode));
  }
  res.json(validationService.successResponse(result, 'Login successful'));
});

/**
 * Society Configuration Endpoints
 */
app.get('/api/society/config', async (req, res) => {
  try {
    const config = await societyService.getConfig();
    res.json(validationService.successResponse(config));
  } catch (err) {
    res.status(500).json(validationService.errorResponse(err.message));
  }
});

app.put('/api/society/config', authenticate, async (req, res) => {
  const authCheck = authorizationService.authorize(req.user, 'ADMIN');
  if (!authCheck.authorized) {
    return res.status(403).json(validationService.errorResponse(authCheck.message, authCheck.errorCode));
  }

  try {
    const updated = await societyService.updateConfig(req.body, req.user.UserID);
    res.json(validationService.successResponse(updated, 'Society config updated successfully'));
  } catch (err) {
    res.status(500).json(validationService.errorResponse(err.message));
  }
});

app.get('/api/society/dashboard', authenticate, async (req, res) => {
  try {
    const summary = await societyService.getDashboardSummary();
    res.json(validationService.successResponse(summary));
  } catch (err) {
    res.status(500).json(validationService.errorResponse(err.message));
  }
});

/**
 * Building Master Endpoints
 */
app.get('/api/buildings', authenticate, async (req, res) => {
  try {
    const buildings = await buildingService.getAll();
    res.json(validationService.successResponse(buildings));
  } catch (err) {
    res.status(500).json(validationService.errorResponse(err.message));
  }
});

app.post('/api/buildings', authenticate, async (req, res) => {
  const authCheck = authorizationService.authorize(req.user, 'ADMIN');
  if (!authCheck.authorized) {
    return res.status(403).json(validationService.errorResponse(authCheck.message, authCheck.errorCode));
  }

  const { BuildingName, TotalFloors } = req.body;
  if (!BuildingName) {
    return res.status(400).json(validationService.errorResponse('BuildingName is required', 'VALIDATION_ERROR'));
  }

  try {
    const created = await buildingService.create({ BuildingName, TotalFloors }, req.user);
    res.json(validationService.successResponse(created, 'Building created successfully'));
  } catch (err) {
    res.status(400).json(validationService.errorResponse(err.message, 'VALIDATION_ERROR'));
  }
});

app.put('/api/buildings/:id', authenticate, async (req, res) => {
  const authCheck = authorizationService.authorize(req.user, 'ADMIN');
  if (!authCheck.authorized) {
    return res.status(403).json(validationService.errorResponse(authCheck.message, authCheck.errorCode));
  }

  try {
    const updated = await buildingService.update(req.params.id, req.body, req.user);
    res.json(validationService.successResponse(updated, 'Building/Wing updated successfully'));
  } catch (err) {
    res.status(400).json(validationService.errorResponse(err.message, 'VALIDATION_ERROR'));
  }
});

app.delete('/api/buildings/:id', authenticate, async (req, res) => {
  const authCheck = authorizationService.authorize(req.user, 'ADMIN');
  if (!authCheck.authorized) {
    return res.status(403).json(validationService.errorResponse(authCheck.message, authCheck.errorCode));
  }

  try {
    const removeFlats = req.query.removeFlats === 'true' || req.body?.removeFlats === true;
    const result = await buildingService.delete(req.params.id, req.user, { removeFlats });
    res.json(validationService.successResponse(result, 'Building/Wing removed successfully'));
  } catch (err) {
    res.status(400).json(validationService.errorResponse(err.message, 'DELETE_ERROR'));
  }
});

/**
 * Flat Master Endpoints
 */
app.get('/api/flats', authenticate, async (req, res) => {
  try {
    const buildingId = req.query.buildingId;
    let flats = await flatService.getAll(buildingId);

    // If resident, isolate to own flat
    if (req.user.Role === 'RESIDENT' && req.user.FlatID) {
      flats = flats.filter(f => f.FlatID === req.user.FlatID);
    }

    res.json(validationService.successResponse(flats));
  } catch (err) {
    res.status(500).json(validationService.errorResponse(err.message));
  }
});

app.post('/api/flats', authenticate, async (req, res) => {
  const authCheck = authorizationService.authorize(req.user, 'ADMIN');
  if (!authCheck.authorized) {
    return res.status(403).json(validationService.errorResponse(authCheck.message, authCheck.errorCode));
  }

  const { BuildingID, FlatNumber, Floor, FlatType, OccupancyStatus } = req.body;
  if (!BuildingID || !FlatNumber) {
    return res.status(400).json(validationService.errorResponse('BuildingID and FlatNumber are required', 'VALIDATION_ERROR'));
  }

  try {
    const created = await flatService.create({ BuildingID, FlatNumber, Floor, FlatType, OccupancyStatus }, req.user);
    res.json(validationService.successResponse(created, 'Flat created successfully'));
  } catch (err) {
    res.status(400).json(validationService.errorResponse(err.message, 'VALIDATION_ERROR'));
  }
});

app.put('/api/flats/:id', authenticate, async (req, res) => {
  const authCheck = authorizationService.authorize(req.user, 'ADMIN');
  if (!authCheck.authorized) {
    return res.status(403).json(validationService.errorResponse(authCheck.message, authCheck.errorCode));
  }

  try {
    const updated = await flatService.update(req.params.id, req.body, req.user);
    res.json(validationService.successResponse(updated, 'Flat updated successfully'));
  } catch (err) {
    res.status(400).json(validationService.errorResponse(err.message, 'VALIDATION_ERROR'));
  }
});

app.delete('/api/flats/:id', authenticate, async (req, res) => {
  const authCheck = authorizationService.authorize(req.user, 'ADMIN');
  if (!authCheck.authorized) {
    return res.status(403).json(validationService.errorResponse(authCheck.message, authCheck.errorCode));
  }

  try {
    const result = await flatService.delete(req.params.id, req.user);
    res.json(validationService.successResponse(result, 'Flat deleted successfully'));
  } catch (err) {
    res.status(400).json(validationService.errorResponse(err.message, 'DELETE_ERROR'));
  }
});

app.get('/api/flats/:id/details', authenticate, async (req, res) => {
  const flatId = req.params.id;
  // Check flat isolation for resident
  if (req.user.Role === 'RESIDENT' && req.user.FlatID !== flatId) {
    return res.status(403).json(validationService.errorResponse('Access restricted to your own flat', 'FORBIDDEN'));
  }

  try {
    const details = await flatService.getFlatFullDetails(flatId);
    if (!details) {
      return res.status(404).json(validationService.errorResponse('Flat not found', 'NOT_FOUND'));
    }
    res.json(validationService.successResponse(details));
  } catch (err) {
    res.status(500).json(validationService.errorResponse(err.message));
  }
});

/**
 * Owner Management Endpoints
 */
app.get('/api/owners', authenticate, async (req, res) => {
  try {
    const owners = await ownerService.getAll();
    res.json(validationService.successResponse(owners));
  } catch (err) {
    res.status(500).json(validationService.errorResponse(err.message));
  }
});

app.post('/api/owners', authenticate, async (req, res) => {
  const authCheck = authorizationService.authorize(req.user, 'ADMIN');
  if (!authCheck.authorized) {
    return res.status(403).json(validationService.errorResponse(authCheck.message, authCheck.errorCode));
  }

  try {
    const created = await ownerService.create(req.body, req.user);
    res.json(validationService.successResponse(created, 'Owner profile registered successfully'));
  } catch (err) {
    res.status(400).json(validationService.errorResponse(err.message, 'VALIDATION_ERROR'));
  }
});

app.get('/api/owners/:id', authenticate, async (req, res) => {
  try {
    const owner = await ownerService.getById(req.params.id);
    if (!owner) return res.status(404).json(validationService.errorResponse('Owner not found', 'NOT_FOUND'));
    res.json(validationService.successResponse(owner));
  } catch (err) {
    res.status(500).json(validationService.errorResponse(err.message));
  }
});

app.put('/api/owners/:id', authenticate, async (req, res) => {
  const authCheck = authorizationService.authorize(req.user, 'ADMIN');
  if (!authCheck.authorized) {
    return res.status(403).json(validationService.errorResponse(authCheck.message, authCheck.errorCode));
  }

  try {
    const updated = await ownerService.update(req.params.id, req.body, req.user);
    res.json(validationService.successResponse(updated, 'Owner profile updated successfully'));
  } catch (err) {
    res.status(400).json(validationService.errorResponse(err.message, 'VALIDATION_ERROR'));
  }
});

app.delete('/api/owners/:id', authenticate, async (req, res) => {
  const authCheck = authorizationService.authorize(req.user, 'ADMIN');
  if (!authCheck.authorized) {
    return res.status(403).json(validationService.errorResponse(authCheck.message, authCheck.errorCode));
  }

  try {
    const result = await ownerService.delete(req.params.id, req.user);
    res.json(validationService.successResponse(result, 'Owner profile deleted successfully'));
  } catch (err) {
    res.status(400).json(validationService.errorResponse(err.message, 'DELETE_ERROR'));
  }
});

app.get('/api/owners/:id/history', authenticate, async (req, res) => {
  const authCheck = authorizationService.authorize(req.user, 'ADMIN');
  if (!authCheck.authorized) {
    return res.status(403).json(validationService.errorResponse(authCheck.message, authCheck.errorCode));
  }

  try {
    const history = await ownerService.getProfileHistory(req.params.id);
    res.json(validationService.successResponse(history));
  } catch (err) {
    res.status(500).json(validationService.errorResponse(err.message));
  }
});

/**
 * Flat Ownership & Transfer Endpoints
 */
app.get('/api/flats/:id/ownership', authenticate, async (req, res) => {
  const flatId = req.params.id;
  if (req.user.Role === 'RESIDENT' && req.user.FlatID !== flatId) {
    return res.status(403).json(validationService.errorResponse('Access restricted to your own flat', 'FORBIDDEN'));
  }

  try {
    const current = await ownershipService.getCurrentOwners(flatId);
    const history = await ownershipService.getOwnershipHistory(flatId);
    const transfers = await ownershipService.getTransfers(flatId);

    res.json(validationService.successResponse({
      flatId,
      currentOwners: current,
      ownershipHistory: history,
      transfers
    }));
  } catch (err) {
    res.status(500).json(validationService.errorResponse(err.message));
  }
});

app.post('/api/flats/:id/ownership/assign', authenticate, async (req, res) => {
  const authCheck = authorizationService.authorize(req.user, 'ADMIN');
  if (!authCheck.authorized) {
    return res.status(403).json(validationService.errorResponse(authCheck.message, authCheck.errorCode));
  }

  const { ownersList, effectiveDate } = req.body;
  try {
    const records = await ownershipService.assignInitialOwnership(req.params.id, ownersList, effectiveDate, req.user);
    res.json(validationService.successResponse(records, 'Initial ownership assigned successfully'));
  } catch (err) {
    res.status(400).json(validationService.errorResponse(err.message, 'VALIDATION_ERROR'));
  }
});

app.post('/api/flats/:id/ownership/transfer', authenticate, async (req, res) => {
  const authCheck = authorizationService.authorize(req.user, 'ADMIN');
  if (!authCheck.authorized) {
    return res.status(403).json(validationService.errorResponse(authCheck.message, authCheck.errorCode));
  }

  const { transferType, transferDate, newOwners, transferDocumentId, remarks } = req.body;
  try {
    const result = await ownershipService.transferOwnership({
      flatId: req.params.id,
      transferType,
      transferDate,
      newOwners,
      transferDocumentId,
      remarks,
      adminUser: req.user
    });
    res.json(validationService.successResponse(result, 'Ownership transferred successfully. Tenant occupancies preserved.'));
  } catch (err) {
    res.status(400).json(validationService.errorResponse(err.message, 'VALIDATION_ERROR'));
  }
});

/**
 * Occupancy & Tenant Management Endpoints
 */
app.get('/api/occupancies/expiring', authenticate, async (req, res) => {
  const authCheck = authorizationService.authorize(req.user, 'COMMITTEE');
  if (!authCheck.authorized && req.user.Role !== 'ADMIN') {
    return res.status(403).json(validationService.errorResponse(authCheck.message, authCheck.errorCode));
  }

  try {
    const days = parseInt(req.query.days, 10) || 90;
    const expiring = await occupancyService.getExpiringAgreements(days);
    res.json(validationService.successResponse(expiring));
  } catch (err) {
    res.status(500).json(validationService.errorResponse(err.message));
  }
});

app.get('/api/flats/:id/occupancy', authenticate, async (req, res) => {
  const flatId = req.params.id;
  if (req.user.Role === 'RESIDENT' && req.user.FlatID !== flatId) {
    return res.status(403).json(validationService.errorResponse('Access restricted to your own flat', 'FORBIDDEN'));
  }

  try {
    const active = await occupancyService.getActiveOccupancy(flatId);
    const history = await occupancyService.getOccupancyHistory(flatId);
    res.json(validationService.successResponse({
      flatId,
      activeOccupancy: active,
      occupancyHistory: history
    }));
  } catch (err) {
    res.status(500).json(validationService.errorResponse(err.message));
  }
});

app.post('/api/flats/:id/occupancy', authenticate, async (req, res) => {
  const authCheck = authorizationService.authorize(req.user, 'ADMIN');
  if (!authCheck.authorized) {
    return res.status(403).json(validationService.errorResponse(authCheck.message, authCheck.errorCode));
  }

  try {
    const result = await occupancyService.createOccupancy({
      flatId: req.params.id,
      ...req.body
    }, req.user);
    res.json(validationService.successResponse(result, 'Occupancy registered successfully'));
  } catch (err) {
    res.status(400).json(validationService.errorResponse(err.message, 'VALIDATION_ERROR'));
  }
});

app.post('/api/flats/:id/occupancy/change-tenant', authenticate, async (req, res) => {
  const authCheck = authorizationService.authorize(req.user, 'ADMIN');
  if (!authCheck.authorized) {
    return res.status(403).json(validationService.errorResponse(authCheck.message, authCheck.errorCode));
  }

  try {
    const result = await occupancyService.changeTenant({
      flatId: req.params.id,
      ...req.body
    }, req.user);
    res.json(validationService.successResponse(result, 'Tenant changed successfully. Old logins revoked and ownership preserved.'));
  } catch (err) {
    res.status(400).json(validationService.errorResponse(err.message, 'VALIDATION_ERROR'));
  }
});

app.post('/api/flats/:id/occupancy/vacate', authenticate, async (req, res) => {
  const authCheck = authorizationService.authorize(req.user, 'ADMIN');
  if (!authCheck.authorized) {
    return res.status(403).json(validationService.errorResponse(authCheck.message, authCheck.errorCode));
  }

  const { vacateDate, remarks } = req.body;
  try {
    const result = await occupancyService.vacateFlat(req.params.id, vacateDate, remarks, req.user);
    res.json(validationService.successResponse(result, 'Flat marked VACANT. Logins revoked and ownership preserved.'));
  } catch (err) {
    res.status(400).json(validationService.errorResponse(err.message, 'VALIDATION_ERROR'));
  }
});

app.post('/api/occupancies/:id/residents', authenticate, async (req, res) => {
  const authCheck = authorizationService.authorize(req.user, 'ADMIN');
  if (!authCheck.authorized) {
    return res.status(403).json(validationService.errorResponse(authCheck.message, authCheck.errorCode));
  }

  try {
    const result = await occupancyService.addOccupant(req.params.id, req.body, req.user);
    res.json(validationService.successResponse(result, 'Occupant / family member added successfully'));
  } catch (err) {
    res.status(400).json(validationService.errorResponse(err.message, 'VALIDATION_ERROR'));
  }
});

/**
 * Security Gate & Visitor Operations Endpoints
 */
app.get('/api/gate/lookup/:flatId', authenticate, async (req, res) => {
  // Available to GUARD, ADMIN, and COMMITTEE
  if (!['GUARD', 'ADMIN', 'COMMITTEE'].includes(req.user.Role)) {
    return res.status(403).json(validationService.errorResponse('Access restricted to security guard or admin', 'FORBIDDEN'));
  }

  try {
    const contacts = await visitorService.lookupFlatContacts(req.params.flatId);
    res.json(validationService.successResponse(contacts));
  } catch (err) {
    res.status(404).json(validationService.errorResponse(err.message, 'NOT_FOUND'));
  }
});

app.post('/api/gate/entry', authenticate, async (req, res) => {
  if (!['GUARD', 'ADMIN'].includes(req.user.Role)) {
    return res.status(403).json(validationService.errorResponse('Only security guards and admins can register visitor entry', 'FORBIDDEN'));
  }

  try {
    const result = await visitorService.registerVisitorEntry(req.body, req.user);
    res.json(validationService.successResponse(result, 'Visitor checked IN successfully'));
  } catch (err) {
    res.status(400).json(validationService.errorResponse(err.message, 'VALIDATION_ERROR'));
  }
});

app.post('/api/gate/exit/:logId', authenticate, async (req, res) => {
  if (!['GUARD', 'ADMIN'].includes(req.user.Role)) {
    return res.status(403).json(validationService.errorResponse('Only security guards and admins can record visitor exit', 'FORBIDDEN'));
  }

  try {
    const result = await visitorService.recordVisitorExit(req.params.logId, req.user);
    res.json(validationService.successResponse(result, 'Visitor checked OUT successfully'));
  } catch (err) {
    res.status(400).json(validationService.errorResponse(err.message, 'VALIDATION_ERROR'));
  }
});

app.post('/api/gate/call-log', authenticate, async (req, res) => {
  if (!['GUARD', 'ADMIN'].includes(req.user.Role)) {
    return res.status(403).json(validationService.errorResponse('Only security guards can record call attempts', 'FORBIDDEN'));
  }

  try {
    const result = await visitorService.logCallAttempt(req.body, req.user);
    res.json(validationService.successResponse(result, 'Call attempt recorded (does not imply approval)'));
  } catch (err) {
    res.status(400).json(validationService.errorResponse(err.message, 'VALIDATION_ERROR'));
  }
});

app.get('/api/gate/inside', authenticate, async (req, res) => {
  if (!['GUARD', 'ADMIN', 'COMMITTEE'].includes(req.user.Role)) {
    return res.status(403).json(validationService.errorResponse('Access restricted', 'FORBIDDEN'));
  }

  try {
    const inside = await visitorService.getCurrentlyInside();
    res.json(validationService.successResponse(inside));
  } catch (err) {
    res.status(500).json(validationService.errorResponse(err.message));
  }
});

app.get('/api/gate/today', authenticate, async (req, res) => {
  if (!['GUARD', 'ADMIN', 'COMMITTEE'].includes(req.user.Role)) {
    return res.status(403).json(validationService.errorResponse('Access restricted', 'FORBIDDEN'));
  }

  try {
    const today = await visitorService.getTodayVisitors();
    res.json(validationService.successResponse(today));
  } catch (err) {
    res.status(500).json(validationService.errorResponse(err.message));
  }
});

app.get('/api/gate/search', authenticate, async (req, res) => {
  try {
    let flatId = req.query.flatId;
    // Strict isolation for resident: can only view own flat's visitors!
    if (req.user.Role === 'RESIDENT') {
      flatId = req.user.FlatID;
      if (!flatId) {
        return res.json(validationService.successResponse([]));
      }
    }

    const results = await visitorService.searchVisitors({
      query: req.query.q,
      flatId,
      status: req.query.status
    });
    res.json(validationService.successResponse(results));
  } catch (err) {
    res.status(500).json(validationService.errorResponse(err.message));
  }
});

app.get('/api/gate/guard-activity', authenticate, async (req, res) => {
  if (req.user.Role !== 'GUARD') {
    return res.status(403).json(validationService.errorResponse('Only guard accounts have personal gate logs', 'FORBIDDEN'));
  }

  try {
    const activity = await visitorService.getGuardActivity(req.user.UserID);
    res.json(validationService.successResponse(activity));
  } catch (err) {
    res.status(500).json(validationService.errorResponse(err.message));
  }
});

/**
 * ============================================
 * PHASE 5: SOCIETY SERVICES ENDPOINTS
 * ============================================
 */

// Vendors
app.get('/api/vendors', authenticate, async (req, res) => {
  try {
    const list = await vendorService.getAll();
    res.json(validationService.successResponse(list));
  } catch (err) {
    res.status(500).json(validationService.errorResponse(err.message));
  }
});

app.post('/api/vendors', authenticate, async (req, res) => {
  const authCheck = authorizationService.authorize(req.user, 'ADMIN');
  if (!authCheck.authorized) {
    return res.status(403).json(validationService.errorResponse(authCheck.message, authCheck.errorCode));
  }
  try {
    const created = await vendorService.create(req.body, req.user);
    res.json(validationService.successResponse(created, 'Vendor created successfully'));
  } catch (err) {
    res.status(400).json(validationService.errorResponse(err.message, 'VALIDATION_ERROR'));
  }
});

app.get('/api/vendors/:id', authenticate, async (req, res) => {
  try {
    const details = await vendorService.getById(req.params.id);
    if (!details) return res.status(404).json(validationService.errorResponse('Vendor not found', 'NOT_FOUND'));
    res.json(validationService.successResponse(details));
  } catch (err) {
    res.status(500).json(validationService.errorResponse(err.message));
  }
});

app.post('/api/vendors/:id/history', authenticate, async (req, res) => {
  const authCheck = authorizationService.authorize(req.user, 'ADMIN');
  if (!authCheck.authorized) {
    return res.status(403).json(validationService.errorResponse(authCheck.message, authCheck.errorCode));
  }
  try {
    const record = await vendorService.logWorkHistory(req.params.id, req.body, req.user);
    res.json(validationService.successResponse(record, 'Work history logged'));
  } catch (err) {
    res.status(400).json(validationService.errorResponse(err.message, 'VALIDATION_ERROR'));
  }
});

app.put('/api/vendors/:id', authenticate, async (req, res) => {
  const authCheck = authorizationService.authorize(req.user, 'ADMIN');
  if (!authCheck.authorized) {
    return res.status(403).json(validationService.errorResponse(authCheck.message, authCheck.errorCode));
  }
  try {
    const updated = await vendorService.update(req.params.id, req.body, req.user);
    res.json(validationService.successResponse(updated, 'Vendor updated successfully'));
  } catch (err) {
    res.status(400).json(validationService.errorResponse(err.message, 'VALIDATION_ERROR'));
  }
});

app.delete('/api/vendors/:id', authenticate, async (req, res) => {
  const authCheck = authorizationService.authorize(req.user, 'ADMIN');
  if (!authCheck.authorized) {
    return res.status(403).json(validationService.errorResponse(authCheck.message, authCheck.errorCode));
  }
  try {
    const result = await vendorService.delete(req.params.id, req.user);
    res.json(validationService.successResponse(result, 'Vendor deleted successfully'));
  } catch (err) {
    res.status(400).json(validationService.errorResponse(err.message, 'DELETE_ERROR'));
  }
});

// Maintenance
app.get('/api/maintenance', authenticate, async (req, res) => {
  try {
    const list = await maintenanceService.getAllMaintenance();
    res.json(validationService.successResponse(list));
  } catch (err) {
    res.status(500).json(validationService.errorResponse(err.message));
  }
});

app.get('/api/maintenance/overdue', authenticate, async (req, res) => {
  try {
    const overdue = await maintenanceService.getOverdueMaintenance();
    res.json(validationService.successResponse(overdue));
  } catch (err) {
    res.status(500).json(validationService.errorResponse(err.message));
  }
});

app.post('/api/maintenance', authenticate, async (req, res) => {
  const authCheck = authorizationService.authorize(req.user, 'ADMIN');
  if (!authCheck.authorized) {
    return res.status(403).json(validationService.errorResponse(authCheck.message, authCheck.errorCode));
  }
  try {
    const record = await maintenanceService.createMaintenance(req.body, req.user);
    res.json(validationService.successResponse(record, 'Maintenance task created'));
  } catch (err) {
    res.status(400).json(validationService.errorResponse(err.message, 'VALIDATION_ERROR'));
  }
});

app.post('/api/maintenance/:id/complete', authenticate, async (req, res) => {
  const authCheck = authorizationService.authorize(req.user, 'ADMIN');
  if (!authCheck.authorized) {
    return res.status(403).json(validationService.errorResponse(authCheck.message, authCheck.errorCode));
  }
  try {
    const updated = await maintenanceService.recordServiceCompletion(req.params.id, req.body, req.user);
    res.json(validationService.successResponse(updated, 'Maintenance marked completed'));
  } catch (err) {
    res.status(400).json(validationService.errorResponse(err.message, 'VALIDATION_ERROR'));
  }
});

app.get('/api/maintenance/:id', authenticate, async (req, res) => {
  try {
    const task = await maintenanceService.getById(req.params.id);
    if (!task) return res.status(404).json(validationService.errorResponse('Maintenance task not found', 'NOT_FOUND'));
    res.json(validationService.successResponse(task));
  } catch (err) {
    res.status(500).json(validationService.errorResponse(err.message));
  }
});

app.put('/api/maintenance/:id', authenticate, async (req, res) => {
  const authCheck = authorizationService.authorize(req.user, 'ADMIN');
  if (!authCheck.authorized) {
    return res.status(403).json(validationService.errorResponse(authCheck.message, authCheck.errorCode));
  }
  try {
    const updated = await maintenanceService.updateMaintenance(req.params.id, req.body, req.user);
    res.json(validationService.successResponse(updated, 'Maintenance task updated successfully'));
  } catch (err) {
    res.status(400).json(validationService.errorResponse(err.message, 'VALIDATION_ERROR'));
  }
});

app.delete('/api/maintenance/:id', authenticate, async (req, res) => {
  const authCheck = authorizationService.authorize(req.user, 'ADMIN');
  if (!authCheck.authorized) {
    return res.status(403).json(validationService.errorResponse(authCheck.message, authCheck.errorCode));
  }
  try {
    const result = await maintenanceService.deleteMaintenance(req.params.id, req.user);
    res.json(validationService.successResponse(result, 'Maintenance task deleted successfully'));
  } catch (err) {
    res.status(400).json(validationService.errorResponse(err.message, 'DELETE_ERROR'));
  }
});

// AMC
app.get('/api/amc', authenticate, async (req, res) => {
  try {
    const list = await maintenanceService.getAllAMC();
    res.json(validationService.successResponse(list));
  } catch (err) {
    res.status(500).json(validationService.errorResponse(err.message));
  }
});

app.get('/api/amc/expiring', authenticate, async (req, res) => {
  try {
    const days = parseInt(req.query.days, 10) || 90;
    const expiring = await maintenanceService.getExpiringAMC(days);
    res.json(validationService.successResponse(expiring));
  } catch (err) {
    res.status(500).json(validationService.errorResponse(err.message));
  }
});

app.post('/api/amc', authenticate, async (req, res) => {
  const authCheck = authorizationService.authorize(req.user, 'ADMIN');
  if (!authCheck.authorized) {
    return res.status(403).json(validationService.errorResponse(authCheck.message, authCheck.errorCode));
  }
  try {
    const record = await maintenanceService.createAMC(req.body, req.user);
    res.json(validationService.successResponse(record, 'AMC contract registered'));
  } catch (err) {
    res.status(400).json(validationService.errorResponse(err.message, 'VALIDATION_ERROR'));
  }
});

app.get('/api/amc/:id', authenticate, async (req, res) => {
  try {
    const record = await maintenanceService.getAMCById(req.params.id);
    if (!record) return res.status(404).json(validationService.errorResponse('AMC contract not found', 'NOT_FOUND'));
    res.json(validationService.successResponse(record));
  } catch (err) {
    res.status(500).json(validationService.errorResponse(err.message));
  }
});

app.put('/api/amc/:id', authenticate, async (req, res) => {
  const authCheck = authorizationService.authorize(req.user, 'ADMIN');
  if (!authCheck.authorized) {
    return res.status(403).json(validationService.errorResponse(authCheck.message, authCheck.errorCode));
  }
  try {
    const updated = await maintenanceService.updateAMC(req.params.id, req.body, req.user);
    res.json(validationService.successResponse(updated, 'AMC contract updated successfully'));
  } catch (err) {
    res.status(400).json(validationService.errorResponse(err.message, 'VALIDATION_ERROR'));
  }
});

app.delete('/api/amc/:id', authenticate, async (req, res) => {
  const authCheck = authorizationService.authorize(req.user, 'ADMIN');
  if (!authCheck.authorized) {
    return res.status(403).json(validationService.errorResponse(authCheck.message, authCheck.errorCode));
  }
  try {
    const result = await maintenanceService.deleteAMC(req.params.id, req.user);
    res.json(validationService.successResponse(result, 'AMC contract deleted successfully'));
  } catch (err) {
    res.status(400).json(validationService.errorResponse(err.message, 'DELETE_ERROR'));
  }
});

// Complaints
app.get('/api/complaints', authenticate, async (req, res) => {
  try {
    const list = await complaintService.getComplaints(req.user);
    res.json(validationService.successResponse(list));
  } catch (err) {
    res.status(500).json(validationService.errorResponse(err.message));
  }
});

app.post('/api/complaints', authenticate, async (req, res) => {
  try {
    const created = await complaintService.create(req.body, req.user);
    res.json(validationService.successResponse(created, 'Complaint ticket submitted'));
  } catch (err) {
    res.status(400).json(validationService.errorResponse(err.message, 'VALIDATION_ERROR'));
  }
});

app.get('/api/complaints/:id', authenticate, async (req, res) => {
  try {
    const details = await complaintService.getById(req.params.id, req.user);
    if (!details) return res.status(404).json(validationService.errorResponse('Complaint not found', 'NOT_FOUND'));
    res.json(validationService.successResponse(details));
  } catch (err) {
    res.status(403).json(validationService.errorResponse(err.message, 'FORBIDDEN'));
  }
});

app.put('/api/complaints/:id/status', authenticate, async (req, res) => {
  if (!['ADMIN', 'COMMITTEE'].includes(req.user.Role)) {
    return res.status(403).json(validationService.errorResponse('Only admin and committee members can update complaint status', 'FORBIDDEN'));
  }
  try {
    const updated = await complaintService.updateStatus(req.params.id, req.body, req.user);
    res.json(validationService.successResponse(updated, 'Complaint status updated'));
  } catch (err) {
    res.status(400).json(validationService.errorResponse(err.message, 'VALIDATION_ERROR'));
  }
});

// Society History
app.get('/api/history', authenticate, async (req, res) => {
  try {
    const history = await historyService.getAll(req.query.category);
    res.json(validationService.successResponse(history));
  } catch (err) {
    res.status(500).json(validationService.errorResponse(err.message));
  }
});

app.post('/api/history', authenticate, async (req, res) => {
  const authCheck = authorizationService.authorize(req.user, 'ADMIN');
  if (!authCheck.authorized) {
    return res.status(403).json(validationService.errorResponse(authCheck.message, authCheck.errorCode));
  }
  try {
    const record = await historyService.addRecord(req.body, req.user);
    res.json(validationService.successResponse(record, 'Society milestone added to history'));
  } catch (err) {
    res.status(400).json(validationService.errorResponse(err.message, 'VALIDATION_ERROR'));
  }
});

// Expenses (Financial Privacy)
app.get('/api/expenses', authenticate, async (req, res) => {
  try {
    const expenses = await expenseService.getAll(req.user, {
      category: req.query.category,
      month: req.query.month
    });
    res.json(validationService.successResponse(expenses));
  } catch (err) {
    res.status(403).json(validationService.errorResponse(err.message, 'FORBIDDEN'));
  }
});

app.get('/api/expenses/summary', authenticate, async (req, res) => {
  try {
    const summary = await expenseService.getSummary(req.user);
    res.json(validationService.successResponse(summary));
  } catch (err) {
    res.status(403).json(validationService.errorResponse(err.message, 'FORBIDDEN'));
  }
});

app.post('/api/expenses', authenticate, async (req, res) => {
  const authCheck = authorizationService.authorize(req.user, 'ADMIN');
  if (!authCheck.authorized) {
    return res.status(403).json(validationService.errorResponse(authCheck.message, authCheck.errorCode));
  }
  try {
    const record = await expenseService.addExpense(req.body, req.user);
    res.json(validationService.successResponse(record, 'Expense entry recorded'));
  } catch (err) {
    res.status(400).json(validationService.errorResponse(err.message, 'VALIDATION_ERROR'));
  }
});

/**
 * ============================================
 * PHASE 6: REPORTING & CSV EXPORT ENDPOINTS
 * ============================================
 */
app.get('/api/reports/charts', authenticate, async (req, res) => {
  try {
    const data = await reportService.getChartData(req.user);
    res.json(validationService.successResponse(data));
  } catch (err) {
    res.status(500).json(validationService.errorResponse(err.message));
  }
});

app.get('/api/reports/committee', authenticate, async (req, res) => {
  if (req.user.Role !== 'ADMIN' && req.user.Role !== 'COMMITTEE') {
    return res.status(403).json(validationService.errorResponse('Restricted to Committee and Admin', 'FORBIDDEN'));
  }
  try {
    const telemetry = await reportService.getCommitteeDashboard();
    res.json(validationService.successResponse(telemetry));
  } catch (err) {
    res.status(500).json(validationService.errorResponse(err.message));
  }
});

app.get('/api/reports/export/:module', authenticate, async (req, res) => {
  try {
    const result = await reportService.exportModule(req.params.module, req.query, req.user);
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', `attachment; filename="${result.filename}"`);
    res.send(result.csv);
  } catch (err) {
    const status = (err.message && err.message.toLowerCase().includes('forbidden')) ? 403 : 400;
    res.status(status).json(validationService.errorResponse(err.message, status === 403 ? 'FORBIDDEN' : 'EXPORT_ERROR'));
  }
});

/**
 * User Management Endpoints
 */
app.get('/api/users', authenticate, async (req, res) => {
  const authCheck = authorizationService.authorize(req.user, 'ADMIN');
  if (!authCheck.authorized) {
    return res.status(403).json(validationService.errorResponse(authCheck.message, authCheck.errorCode));
  }

  try {
    const users = await userService.getAllUsers();
    res.json(validationService.successResponse(users));
  } catch (err) {
    res.status(500).json(validationService.errorResponse(err.message));
  }
});

app.post('/api/users', authenticate, async (req, res) => {
  const authCheck = authorizationService.authorize(req.user, 'ADMIN');
  if (!authCheck.authorized) {
    return res.status(403).json(validationService.errorResponse(authCheck.message, authCheck.errorCode));
  }

  try {
    const created = await userService.createUser(req.body, req.user);
    res.json(validationService.successResponse(created, 'User created successfully'));
  } catch (err) {
    res.status(500).json(validationService.errorResponse(err.message));
  }
});

app.put('/api/users/:id/deactivate', authenticate, async (req, res) => {
  const authCheck = authorizationService.authorize(req.user, 'ADMIN');
  if (!authCheck.authorized) {
    return res.status(403).json(validationService.errorResponse(authCheck.message, authCheck.errorCode));
  }

  try {
    const deactivated = await userService.deactivateUser(req.params.id, req.user);
    res.json(validationService.successResponse(deactivated, 'User deactivated'));
  } catch (err) {
    res.status(500).json(validationService.errorResponse(err.message));
  }
});

/**
 * Audit Log Endpoints
 */
app.get('/api/audit/logs', authenticate, async (req, res) => {
  const authCheck = authorizationService.authorize(req.user, 'ADMIN');
  if (!authCheck.authorized) {
    return res.status(403).json(validationService.errorResponse(authCheck.message, authCheck.errorCode));
  }

  try {
    const logs = await auditService.getRecentAuditLogs(50);
    res.json(validationService.successResponse(logs));
  } catch (err) {
    res.status(500).json(validationService.errorResponse(err.message));
  }
});

/**
 * Google Apps Script (GAS) Compatible doPost Bridge
 * Allows frontend to make identical calls whether running on GAS Web App or local server.
 */
app.post('/api/gas', async (req, res) => {
  const { action, token, data } = req.body;

  // Verify token
  const authResult = await authService.verifyToken(token);
  if (!authResult.valid) {
    return res.status(401).json(validationService.errorResponse(authResult.message, authResult.error));
  }

  const user = authResult.user;

  try {
    switch (action) {
      case 'getDashboardSummary': {
        const summary = await societyService.getDashboardSummary();
        return res.json(validationService.successResponse(summary));
      }
      case 'getBuildings': {
        const buildings = await buildingService.getAll();
        return res.json(validationService.successResponse(buildings));
      }
      case 'getFlats': {
        let flats = await flatService.getAll(data?.buildingId);
        if (user.Role === 'RESIDENT' && user.FlatID) {
          flats = flats.filter(f => f.FlatID === user.FlatID);
        }
        return res.json(validationService.successResponse(flats));
      }
      case 'getSocietyConfig': {
        const config = await societyService.getConfig();
        return res.json(validationService.successResponse(config));
      }
      case 'createBuilding': {
        if (user.Role !== 'ADMIN') {
          return res.status(403).json(validationService.errorResponse('Admin role required', 'FORBIDDEN'));
        }
        const created = await buildingService.create(data, user);
        return res.json(validationService.successResponse(created, 'Building created successfully'));
      }
      case 'updateBuilding': {
        if (user.Role !== 'ADMIN') {
          return res.status(403).json(validationService.errorResponse('Admin role required', 'FORBIDDEN'));
        }
        const updated = await buildingService.update(data.id, data, user);
        return res.json(validationService.successResponse(updated, 'Building updated successfully'));
      }
      case 'deleteBuilding': {
        if (user.Role !== 'ADMIN') {
          return res.status(403).json(validationService.errorResponse('Admin role required', 'FORBIDDEN'));
        }
        const deleted = await buildingService.delete(data.id, user, { removeFlats: data.removeFlats });
        return res.json(validationService.successResponse(deleted, 'Building removed successfully'));
      }
      case 'createFlat': {
        if (user.Role !== 'ADMIN') {
          return res.status(403).json(validationService.errorResponse('Admin role required', 'FORBIDDEN'));
        }
        const created = await flatService.create(data, user);
        return res.json(validationService.successResponse(created, 'Flat created successfully'));
      }
      case 'updateFlat': {
        if (user.Role !== 'ADMIN') {
          return res.status(403).json(validationService.errorResponse('Admin role required', 'FORBIDDEN'));
        }
        const updated = await flatService.update(data.id, data, user);
        return res.json(validationService.successResponse(updated, 'Flat updated successfully'));
      }
      case 'deleteFlat': {
        if (user.Role !== 'ADMIN') {
          return res.status(403).json(validationService.errorResponse('Admin role required', 'FORBIDDEN'));
        }
        const deleted = await flatService.delete(data.id, user);
        return res.json(validationService.successResponse(deleted, 'Flat deleted successfully'));
      }
      case 'updateOwner': {
        if (user.Role !== 'ADMIN') {
          return res.status(403).json(validationService.errorResponse('Admin role required', 'FORBIDDEN'));
        }
        const updated = await ownerService.update(data.id, data, user);
        return res.json(validationService.successResponse(updated, 'Owner profile updated successfully'));
      }
      case 'deleteOwner': {
        if (user.Role !== 'ADMIN') {
          return res.status(403).json(validationService.errorResponse('Admin role required', 'FORBIDDEN'));
        }
        const deleted = await ownerService.delete(data.id, user);
        return res.json(validationService.successResponse(deleted, 'Owner profile deleted successfully'));
      }
      case 'updateVendor': {
        if (user.Role !== 'ADMIN') {
          return res.status(403).json(validationService.errorResponse('Admin role required', 'FORBIDDEN'));
        }
        const updated = await vendorService.update(data.id, data, user);
        return res.json(validationService.successResponse(updated, 'Vendor updated successfully'));
      }
      case 'deleteVendor': {
        if (user.Role !== 'ADMIN') {
          return res.status(403).json(validationService.errorResponse('Admin role required', 'FORBIDDEN'));
        }
        const deleted = await vendorService.delete(data.id, user);
        return res.json(validationService.successResponse(deleted, 'Vendor deleted successfully'));
      }
      case 'updateMaintenance': {
        if (user.Role !== 'ADMIN') {
          return res.status(403).json(validationService.errorResponse('Admin role required', 'FORBIDDEN'));
        }
        const updated = await maintenanceService.updateMaintenance(data.id, data, user);
        return res.json(validationService.successResponse(updated, 'Maintenance task updated successfully'));
      }
      case 'deleteMaintenance': {
        if (user.Role !== 'ADMIN') {
          return res.status(403).json(validationService.errorResponse('Admin role required', 'FORBIDDEN'));
        }
        const deleted = await maintenanceService.deleteMaintenance(data.id, user);
        return res.json(validationService.successResponse(deleted, 'Maintenance task deleted successfully'));
      }
      case 'updateAMC': {
        if (user.Role !== 'ADMIN') {
          return res.status(403).json(validationService.errorResponse('Admin role required', 'FORBIDDEN'));
        }
        const updated = await maintenanceService.updateAMC(data.id, data, user);
        return res.json(validationService.successResponse(updated, 'AMC contract updated successfully'));
      }
      case 'deleteAMC': {
        if (user.Role !== 'ADMIN') {
          return res.status(403).json(validationService.errorResponse('Admin role required', 'FORBIDDEN'));
        }
        const deleted = await maintenanceService.deleteAMC(data.id, user);
        return res.json(validationService.successResponse(deleted, 'AMC contract deleted successfully'));
      }
      default:
        return res.status(400).json(validationService.errorResponse(`Unsupported action: ${action}`, 'UNKNOWN_ACTION'));
    }
  } catch (err) {
    return res.status(500).json(validationService.errorResponse(err.message, 'INTERNAL_ERROR'));
  }
});

/**
 * Database Backup & Disaster Recovery Endpoints
 */
app.post('/api/backup', authenticate, async (req, res) => {
  const authCheck = authorizationService.authorize(req.user, 'ADMIN');
  if (!authCheck.authorized) {
    return res.status(403).json(validationService.errorResponse(authCheck.message, authCheck.errorCode));
  }

  try {
    const backup = await backupService.createBackup(req.user);
    res.json(validationService.successResponse(backup, 'Database snapshot created successfully'));
  } catch (err) {
    res.status(500).json(validationService.errorResponse(err.message));
  }
});

app.get('/api/backup', authenticate, async (req, res) => {
  const authCheck = authorizationService.authorize(req.user, 'ADMIN');
  if (!authCheck.authorized) {
    return res.status(403).json(validationService.errorResponse(authCheck.message, authCheck.errorCode));
  }

  try {
    const list = await backupService.listBackups();
    res.json(validationService.successResponse(list));
  } catch (err) {
    res.status(500).json(validationService.errorResponse(err.message));
  }
});

app.post('/api/backup/restore/:filename', authenticate, async (req, res) => {
  const authCheck = authorizationService.authorize(req.user, 'ADMIN');
  if (!authCheck.authorized) {
    return res.status(403).json(validationService.errorResponse(authCheck.message, authCheck.errorCode));
  }

  try {
    const result = await backupService.restoreBackup(req.params.filename, req.user);
    res.json(validationService.successResponse(result, 'Database successfully restored from backup snapshot'));
  } catch (err) {
    res.status(500).json(validationService.errorResponse(err.message));
  }
});

/**
 * System Health & Database Integrity Endpoint
 */
app.get('/api/system/health', authenticate, async (req, res) => {
  try {
    const integrity = await backupService.verifyIntegrity();
    res.json(validationService.successResponse({
      uptime: process.uptime(),
      timestamp: new Date().toISOString(),
      database: integrity,
      systemStatus: integrity.status
    }));
  } catch (err) {
    res.status(500).json(validationService.errorResponse(err.message));
  }
});

/**
 * Graceful Server Shutdown Endpoint
 */
app.post('/api/server/shutdown', (req, res) => {
  res.json(validationService.successResponse({}, 'Server shutting down'));
  setTimeout(() => {
    console.log('[Society360 Server] Graceful shutdown requested. Exiting process.');
    process.exit(0);
  }, 500);
});

// Single Page Application Fallback
app.get('*', (req, res) => {
  const indexPath = path.join(frontendDir, 'index.html');
  if (fs.existsSync(indexPath)) {
    res.sendFile(indexPath);
  } else {
    res.send('Society360 Local Server is running. Frontend index.html initializing...');
  }
});

// Start Server Function
function startServer() {
  // Ensure DB and seed default records
  db.initDatabase();
  societyService.getConfig();
  buildingService.seedDefaultBuildings();
  flatService.seedDefaultFlats();
  userService.seedDefaultUsers();

  const server = app.listen(PORT, HOST, () => {
    console.log('====================================================');
    console.log('  Society360 - Local Testing Server');
    console.log('====================================================');
    console.log(`  Status:    ONLINE`);
    console.log(`  Local URL: http://${HOST}:${PORT}`);
    console.log(`  Database:  Google Sheets Engine (27 worksheets)`);
    console.log('====================================================');
  });

  server.on('error', (err) => {
    console.error('[Society360 Server Error]', err);
  });

  process.on('uncaughtException', (err) => {
    console.error('[UNCAUGHT EXCEPTION]', err);
  });

  process.on('unhandledRejection', (reason) => {
    console.error('[UNHANDLED REJECTION]', reason);
  });

  // Handle termination signals
  process.on('SIGINT', () => {
    console.log('\n[Society360 Server] Shutting down server...');
    server.close(() => {
      console.log('[Society360 Server] Offline.');
      process.exit(0);
    });
  });

  return server;
}

if (require.main === module) {
  startServer();
}

module.exports = { app, startServer };
