/**
 * Society360 - Flat Management Automated Test Suite
 * Validates adding flats, updating flat details, removing flats,
 * active legal ownership & tenancy protection, and strict Admin-only RBAC.
 */

const http = require('http');
const { app } = require('../backend/local-server/server');
const db = require('../backend/database/databaseService');

const TEST_PORT = 3009;
let serverInstance = null;
const testResults = [];

function recordTest(id, description, expected, actual, passed, remarks = '') {
  const result = {
    TestID: id,
    TestDescription: description,
    ExpectedResult: expected,
    ActualResult: actual,
    Status: passed ? 'PASSED' : 'FAILED',
    ExecutedBy: 'Automated Test Runner (Node.js)',
    ExecutionDate: new Date().toISOString(),
    Remarks: remarks
  };
  testResults.push(result);
  console.log(`[${result.Status}] ${id}: ${description}`);
  if (!passed) {
    console.error(`   Expected: ${expected}`);
    console.error(`   Actual:   ${actual}`);
  }
}

function makeRequest(method, path, data = null, token = null) {
  return new Promise((resolve, reject) => {
    const headers = { 'Content-Type': 'application/json' };
    if (token) headers['Authorization'] = `Bearer ${token}`;

    const body = data ? JSON.stringify(data) : null;
    if (body) headers['Content-Length'] = Buffer.byteLength(body);

    const req = http.request({
      hostname: '127.0.0.1',
      port: TEST_PORT,
      path,
      method,
      headers
    }, (res) => {
      let responseBody = '';
      res.on('data', chunk => responseBody += chunk);
      res.on('end', () => {
        try {
          const parsed = JSON.parse(responseBody);
          resolve({ status: res.statusCode, headers: res.headers, body: parsed });
        } catch {
          resolve({ status: res.statusCode, headers: res.headers, raw: responseBody });
        }
      });
    });

    req.on('error', reject);
    if (body) req.write(body);
    req.end();
  });
}

async function runTests() {
  console.log('========================================================');
  console.log('  Society360 - Flat Management Test Suite');
  console.log('  (Add, Edit & Delete Flats with Admin-Only Protection)');
  console.log('========================================================\n');

  try {
    serverInstance = app.listen(TEST_PORT);
    await new Promise(r => setTimeout(r, 600));

    // 0. Acquire Tokens
    const adminLogin = await makeRequest('POST', '/api/auth/login', { identifier: 'admin@society360.local' });
    const adminToken = adminLogin.body?.data?.token;

    const committeeLogin = await makeRequest('POST', '/api/auth/login', { identifier: 'committee@society360.local' });
    const committeeToken = committeeLogin.body?.data?.token;

    const guardLogin = await makeRequest('POST', '/api/auth/login', { identifier: 'guard@society360.local' });
    const guardToken = guardLogin.body?.data?.token;

    const residentLogin = await makeRequest('POST', '/api/auth/login', { identifier: 'resident@society360.local' });
    const residentToken = residentLogin.body?.data?.token;

    let testFlatId = null;

    // Look up active building dynamically
    const allBuildings = await db.getAll('Buildings');
    if (allBuildings.length === 0) throw new Error('No buildings registered in database');
    const targetBldId = allBuildings[0].BuildingID;

    // Test 1: Admin can register a new flat
    const createRes = await makeRequest('POST', '/api/flats', {
      BuildingID: targetBldId,
      FlatNumber: 'A-701',
      Floor: 7,
      FlatType: '3BHK',
      OccupancyStatus: 'VACANT'
    }, adminToken);
    const createOk = createRes.status === 200 &&
      createRes.body.success === true &&
      createRes.body.data.FlatNumber === 'A-701';
    testFlatId = createRes.body?.data?.FlatID;
    recordTest(
      'T-FLAT-01',
      'Society Admin can register a new flat with wing, flat number, floor, and type',
      'HTTP 200 with new flat record created',
      `Status: ${createRes.status}, id: ${testFlatId}, number: ${createRes.body?.data?.FlatNumber}`,
      Boolean(createOk),
      'Flat registration verified for Admin'
    );

    // Test 2: Non-admin roles forbidden from registering flats
    const commAdd = await makeRequest('POST', '/api/flats', { BuildingID: targetBldId, FlatNumber: 'A-702' }, committeeToken);
    const guardAdd = await makeRequest('POST', '/api/flats', { BuildingID: targetBldId, FlatNumber: 'A-702' }, guardToken);
    const resAdd = await makeRequest('POST', '/api/flats', { BuildingID: targetBldId, FlatNumber: 'A-702' }, residentToken);
    const rbacAddOk = commAdd.status === 403 && guardAdd.status === 403 && resAdd.status === 403;
    recordTest(
      'T-FLAT-02',
      'Non-admin roles strictly forbidden from registering flats',
      'HTTP 403 Forbidden for Committee, Guard, and Resident',
      `Committee: ${commAdd.status}, Guard: ${guardAdd.status}, Resident: ${resAdd.status}`,
      rbacAddOk,
      'RBAC flat registration protection verified'
    );

    // Test 3: Duplicate flat number in the same wing rejected
    const dupRes = await makeRequest('POST', '/api/flats', {
      BuildingID: targetBldId,
      FlatNumber: 'A-701',
      Floor: 7
    }, adminToken);
    const dupOk = dupRes.status === 400 && dupRes.body.message.includes('already exists in');
    recordTest(
      'T-FLAT-03',
      'Duplicate flat number validation prevents duplicate entries in the same wing',
      'HTTP 400 with descriptive error message',
      `Status: ${dupRes.status}, message: ${dupRes.body?.message}`,
      dupOk,
      'Duplicate flat validation verified'
    );

    // Test 4: Missing required fields rejected
    const emptyRes = await makeRequest('POST', '/api/flats', {
      BuildingID: '',
      FlatNumber: ''
    }, adminToken);
    const emptyOk = emptyRes.status === 400;
    recordTest(
      'T-FLAT-04',
      'Missing BuildingID or FlatNumber returns validation error',
      'HTTP 400 Bad Request',
      `Status: ${emptyRes.status}`,
      emptyOk,
      'Empty fields validation verified'
    );

    // Test 5: Admin can update flat details (FlatNumber, Floor, FlatType)
    const updateRes = await makeRequest('PUT', `/api/flats/${testFlatId}`, {
      FlatNumber: 'A-701-Penthouse',
      Floor: 8,
      FlatType: 'Penthouse'
    }, adminToken);
    const updateOk = updateRes.status === 200 &&
      updateRes.body.success === true &&
      updateRes.body.data.FlatNumber === 'A-701-Penthouse' &&
      updateRes.body.data.Floor === 8 &&
      updateRes.body.data.FlatType === 'Penthouse';
    recordTest(
      'T-FLAT-05',
      'Admin can update flat number, floor, and flat type',
      'HTTP 200 with updated flat attributes',
      `Status: ${updateRes.status}, updated: ${updateRes.body?.data?.FlatNumber}, type: ${updateRes.body?.data?.FlatType}`,
      Boolean(updateOk),
      'Flat update verified'
    );

    // Test 6: Non-admin roles forbidden from updating a flat
    const commUp = await makeRequest('PUT', `/api/flats/${testFlatId}`, { FlatNumber: 'Hacked' }, committeeToken);
    const resUp = await makeRequest('PUT', `/api/flats/${testFlatId}`, { FlatNumber: 'Hacked' }, residentToken);
    const rbacUpOk = commUp.status === 403 && resUp.status === 403;
    recordTest(
      'T-FLAT-06',
      'Non-admin roles strictly forbidden from updating flat details',
      'HTTP 403 Forbidden for Committee and Resident',
      `Committee: ${commUp.status}, Resident: ${resUp.status}`,
      rbacUpOk,
      'RBAC flat update protection verified'
    );

    // Test 7: Updating flat to a duplicate number in same building rejected
    const flatsInBld = await db.find('Flats', { BuildingID: targetBldId });
    const existingOtherFlat = flatsInBld.find(f => f.FlatID !== testFlatId);
    const targetDupNumber = existingOtherFlat ? existingOtherFlat.FlatNumber : 'A-102';

    const dupUpdate = await makeRequest('PUT', `/api/flats/${testFlatId}`, {
      FlatNumber: targetDupNumber
    }, adminToken);
    const dupUpdateOk = dupUpdate.status === 400 && dupUpdate.body?.message?.includes('already exists in');
    recordTest(
      'T-FLAT-07',
      'Updating a flat number to an existing flat number in the same wing is rejected',
      'HTTP 400 with duplicate message',
      `Status: ${dupUpdate.status}, message: ${dupUpdate.body?.message}`,
      dupUpdateOk,
      'Update duplicate check verified'
    );

    // Test 8: Admin can delete a vacant, unassigned flat
    const delRes = await makeRequest('DELETE', `/api/flats/${testFlatId}`, null, adminToken);
    const delOk = delRes.status === 200 && delRes.body.success === true;
    const flatStillExists = (await db.getAll('Flats')).some(f => f.FlatID === testFlatId);
    const deletedCleanly = delOk && !flatStillExists;
    recordTest(
      'T-FLAT-08',
      'Admin can delete a vacant, unassigned flat from the database',
      'HTTP 200 and flat record removed from Flats table',
      `Status: ${delRes.status}, flatExistsInDb: ${flatStillExists}`,
      deletedCleanly,
      'Vacant flat deletion verified'
    );

    // Test 9: Non-admin roles forbidden from deleting flats
    const commDel = await makeRequest('DELETE', '/api/flats/flat-a201', null, committeeToken);
    const guardDel = await makeRequest('DELETE', '/api/flats/flat-a201', null, guardToken);
    const resDel = await makeRequest('DELETE', '/api/flats/flat-a201', null, residentToken);
    const rbacDelOk = commDel.status === 403 && guardDel.status === 403 && resDel.status === 403;
    recordTest(
      'T-FLAT-09',
      'Non-admin roles strictly forbidden from deleting flats',
      'HTTP 403 Forbidden for Committee, Guard, and Resident',
      `Committee: ${commDel.status}, Guard: ${guardDel.status}, Resident: ${resDel.status}`,
      rbacDelOk,
      'RBAC flat deletion protection verified'
    );

    // Test 10: Attempting to delete a flat with active legal owners is strictly blocked
    const ownFlatNum = 'OWN-' + Date.now().toString().slice(-4);
    const ownedFlatRes = await makeRequest('POST', '/api/flats', {
      BuildingID: targetBldId,
      FlatNumber: ownFlatNum,
      Floor: 8,
      FlatType: '3BHK'
    }, adminToken);
    const ownedFlatId = ownedFlatRes.body?.data?.FlatID;

    await db.insert('Flat_Owners', {
      FlatID: ownedFlatId,
      OwnerID: 'test-owner-protect',
      OwnershipShare: 100,
      IsPrimaryOwner: 'TRUE',
      Status: 'CURRENT'
    }, 'SYSTEM');

    const delWithOwner = await makeRequest('DELETE', `/api/flats/${ownedFlatId}`, null, adminToken);
    const ownerProtectedOk = delWithOwner.status === 400 && delWithOwner.body.message.includes('active legal owner');
    recordTest(
      'T-FLAT-10',
      'System strictly prevents deleting a flat that has active legal owners',
      'HTTP 400 with active owner warning',
      `Status: ${delWithOwner.status}, message: ${delWithOwner.body?.message}`,
      ownerProtectedOk,
      'Legal ownership protection verified'
    );

    // Test 11: Attempting to delete a flat with active residents/tenancy is strictly blocked
    const occFlatNum = 'OCC-' + Date.now().toString().slice(-4);
    const occFlatRes = await makeRequest('POST', '/api/flats', {
      BuildingID: targetBldId,
      FlatNumber: occFlatNum,
      Floor: 9,
      FlatType: '2BHK',
      OccupancyStatus: 'TENANT_OCCUPIED'
    }, adminToken);
    const occFlatId = occFlatRes.body?.data?.FlatID;

    // Insert active occupancy without owner
    const occRecord = await db.insert('Occupancies', {
      FlatID: occFlatId,
      OccupancyType: 'TENANT',
      StartDate: '2026-01-01',
      Status: 'ACTIVE'
    }, 'SYSTEM');

    const delWithTenant = await makeRequest('DELETE', `/api/flats/${occFlatId}`, null, adminToken);
    const tenantProtectedOk = delWithTenant.status === 400 && delWithTenant.body.message.includes('active tenancy or occupancy');

    // Cleanup test occupancy & flat
    await db.delete('Occupancies', occRecord.OccupancyID);
    await makeRequest('DELETE', `/api/flats/${occFlatId}`, null, adminToken);

    recordTest(
      'T-FLAT-11',
      'System strictly prevents deleting a flat that is actively occupied by residents/tenants',
      'HTTP 400 with active occupancy warning',
      `Status: ${delWithTenant.status}, message: ${delWithTenant.body?.message}`,
      tenantProtectedOk,
      'Active occupancy protection verified'
    );

    // Test 12: Audit log records CREATE_FLAT, UPDATE_FLAT, and DELETE_FLAT
    const auditLogs = await db.getAll('Audit_Log');
    const hasCreate = auditLogs.some(l => l.Action === 'CREATE_FLAT');
    const hasUpdate = auditLogs.some(l => l.Action === 'UPDATE_FLAT');
    const hasDelete = auditLogs.some(l => l.Action === 'DELETE_FLAT');
    const auditOk = hasCreate && hasUpdate && hasDelete;
    recordTest(
      'T-FLAT-12',
      'Audit_Log records CREATE_FLAT, UPDATE_FLAT, and DELETE_FLAT administrative events',
      'Audit_Log contains all 3 flat lifecycle action records',
      `CREATE_FLAT: ${hasCreate}, UPDATE_FLAT: ${hasUpdate}, DELETE_FLAT: ${hasDelete}`,
      auditOk,
      'Audit trail verified for flat management'
    );

  } catch (err) {
    console.error('Fatal test error:', err);
  } finally {
    if (serverInstance) {
      serverInstance.close();
    }
  }

  // Summary
  const passedCount = testResults.filter(r => r.Status === 'PASSED').length;
  const failedCount = testResults.filter(r => r.Status === 'FAILED').length;
  console.log('\n========================================================');
  console.log(`  Flat Management Test Summary: ${passedCount} PASSED, ${failedCount} FAILED (Total: ${testResults.length})`);
  console.log('========================================================\n');

  if (failedCount > 0) {
    process.exit(1);
  }
}

runTests();
