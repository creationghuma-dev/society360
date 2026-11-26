/**
 * Society360 - Legal Owner Directory Management Automated Test Suite
 * Validates registering owner profiles, updating owner details,
 * Owner_Profile_History audit tracking, anti-data loss deletion barrier
 * (preventing deletion of active flat owners), and strict Admin-only RBAC.
 */

const http = require('http');
const { app } = require('../backend/local-server/server');
const db = require('../backend/database/databaseService');

const TEST_PORT = 3010;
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
  console.log('================================================================');
  console.log('  Society360 - Legal Owner Directory Management Test Suite');
  console.log('  (Edit, Delete & Profile History with Anti-Data Loss Protection)');
  console.log('================================================================\n');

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

    let testOwnerId = null;

    // Test 1: RBAC - Guard / Resident cannot register an owner profile
    const guardCreate = await makeRequest('POST', '/api/owners', {
      FullName: 'Unauthorized Owner',
      Mobile: '+91 99999 88888'
    }, guardToken);
    recordTest(
      'T-OWN-01',
      'Security Guard or Resident cannot register an owner profile (RBAC 403 Forbidden)',
      'HTTP 403 Forbidden',
      `HTTP ${guardCreate.status} - ${guardCreate.body?.message || ''}`,
      guardCreate.status === 403
    );

    // Test 2: RBAC - Committee member cannot register an owner profile
    const commCreate = await makeRequest('POST', '/api/owners', {
      FullName: 'Committee Created Owner',
      Mobile: '+91 99999 77777'
    }, committeeToken);
    recordTest(
      'T-OWN-02',
      'Committee Member cannot register an owner profile (RBAC 403 Forbidden)',
      'HTTP 403 Forbidden',
      `HTTP ${commCreate.status} - ${commCreate.body?.message || ''}`,
      commCreate.status === 403
    );

    // Test 3: Society Admin can successfully register a new legal owner profile
    const createRes = await makeRequest('POST', '/api/owners', {
      FullName: 'Kishore J. Mehta',
      Mobile: '+91 98200 44556',
      AlternateMobile: '+91 98200 44557',
      Email: 'kishore.mehta@example.com',
      Address: '702 Sunrise Enclave, Mumbai'
    }, adminToken);
    const createOk = createRes.status === 200 &&
      createRes.body.success === true &&
      createRes.body.data?.FullName === 'Kishore J. Mehta';
    testOwnerId = createRes.body?.data?.OwnerID;

    recordTest(
      'T-OWN-03',
      'Society Admin registers a new legal owner profile with full contact details',
      'HTTP 200 with new OwnerID and FullName "Kishore J. Mehta"',
      `HTTP ${createRes.status} - ID: ${testOwnerId}, Name: ${createRes.body?.data?.FullName}`,
      createOk
    );

    // Test 4: Validation rejects owner registration if required fields are missing
    const invalidCreate = await makeRequest('POST', '/api/owners', {
      FullName: 'Missing Phone Owner'
    }, adminToken);
    recordTest(
      'T-OWN-04',
      'Validation rejects owner registration with missing required mobile number',
      'HTTP 400 VALIDATION_ERROR',
      `HTTP ${invalidCreate.status} - ${invalidCreate.body?.message || ''}`,
      invalidCreate.status === 400
    );

    // Test 5: RBAC - Resident/Guard cannot update owner profile
    const unauthUpdate = await makeRequest('PUT', `/api/owners/${testOwnerId}`, {
      FullName: 'Hacked Name'
    }, residentToken);
    recordTest(
      'T-OWN-05',
      'Resident cannot update owner profile (RBAC 403 Forbidden)',
      'HTTP 403 Forbidden',
      `HTTP ${unauthUpdate.status} - ${unauthUpdate.body?.message || ''}`,
      unauthUpdate.status === 403
    );

    // Test 6: Admin successfully updates owner profile details
    const updateRes = await makeRequest('PUT', `/api/owners/${testOwnerId}`, {
      FullName: 'Kishore Jayantilal Mehta',
      Mobile: '+91 98200 99887',
      AlternateMobile: '+91 98200 99888',
      Email: 'kishore.j.mehta@example.com',
      Address: '804 Sea Breeze Tower, Bandra West, Mumbai',
      Remarks: 'Updated formal legal name and permanent residence address'
    }, adminToken);
    const updateOk = updateRes.status === 200 &&
      updateRes.body.success === true &&
      updateRes.body.data?.FullName === 'Kishore Jayantilal Mehta' &&
      updateRes.body.data?.Mobile === '+91 98200 99887';
    recordTest(
      'T-OWN-06',
      'Admin successfully updates owner legal name, phone, email, and address',
      'HTTP 200 with updated fields reflected',
      `HTTP ${updateRes.status} - Name: ${updateRes.body?.data?.FullName}, Mobile: ${updateRes.body?.data?.Mobile}`,
      updateOk
    );

    // Test 7: Profile change history tracking in Owner_Profile_History
    const histRes = await makeRequest('GET', `/api/owners/${testOwnerId}/history`, null, adminToken);
    const histEntries = histRes.body?.data || [];
    const hasNameChange = histEntries.some(h => h.FieldName === 'FullName' && h.NewValue === 'Kishore Jayantilal Mehta');
    const hasMobileChange = histEntries.some(h => h.FieldName === 'Mobile' && h.NewValue === '+91 98200 99887');
    const hasRemarks = histEntries.some(h => h.Remarks && h.Remarks.includes('Updated formal legal name'));
    const histOk = histRes.status === 200 && histEntries.length >= 3 && hasNameChange && hasMobileChange && hasRemarks;
    recordTest(
      'T-OWN-07',
      'Owner_Profile_History records all modified fields with previous/new values, timestamps & remarks',
      'HTTP 200 with recorded history items for FullName, Mobile, and Remarks',
      `HTTP ${histRes.status} - Recorded entries: ${histEntries.length}, Name logged: ${hasNameChange}, Phone logged: ${hasMobileChange}`,
      histOk
    );

    // Test 8: RBAC - Guard / Resident cannot delete an owner profile
    const unauthDelete = await makeRequest('DELETE', `/api/owners/${testOwnerId}`, null, guardToken);
    recordTest(
      'T-OWN-08',
      'Security Guard cannot delete an owner profile (RBAC 403 Forbidden)',
      'HTTP 403 Forbidden',
      `HTTP ${unauthDelete.status} - ${unauthDelete.body?.message || ''}`,
      unauthDelete.status === 403
    );

    // Test 9: Anti-Data Loss Deletion Barrier blocks deleting active flat owner
    let allFlatOwners = await db.getAll('Flat_Owners');
    let allOwnerProfiles = await db.getAll('Owner_Profiles');
    let allFlats = await db.getAll('Flats');
    let activeOwnerRel = allFlatOwners.find(fo => 
      (fo.Status === 'CURRENT' || fo.Status === 'ACTIVE') && 
      allOwnerProfiles.some(op => op.OwnerID === fo.OwnerID) &&
      allFlats.some(f => f.FlatID === fo.FlatID)
    );
    if (!activeOwnerRel) {
      const barrierOwner = await db.insert('Owner_Profiles', {
        FullName: 'Barrier Test Owner',
        Mobile: '+91 99000 11223',
        Status: 'ACTIVE'
      }, 'SYSTEM');
      const barrierFlat = await db.insert('Flats', {
        BuildingID: 'bld-test-barrier',
        FlatNumber: 'BAR-101',
        Floor: 1,
        Status: 'ACTIVE'
      }, 'SYSTEM');
      activeOwnerRel = await db.insert('Flat_Owners', {
        FlatID: barrierFlat.FlatID,
        OwnerID: barrierOwner.OwnerID,
        OwnershipShare: 100,
        IsPrimaryOwner: 'TRUE',
        Status: 'CURRENT'
      }, 'SYSTEM');
    }
    const activeOwnerId = activeOwnerRel.OwnerID;
    const activeFlatId = activeOwnerRel.FlatID;
    const flatRecord = await db.getById('Flats', activeFlatId);
    const expectedFlatNumber = flatRecord ? flatRecord.FlatNumber : activeFlatId;

    const blockDeleteRes = await makeRequest('DELETE', `/api/owners/${activeOwnerId}`, null, adminToken);
    const blockDeleteOk = blockDeleteRes.status === 400 &&
      blockDeleteRes.body.success === false &&
      blockDeleteRes.body.message.includes('Cannot delete Owner Profile') &&
      blockDeleteRes.body.message.includes(expectedFlatNumber);
    recordTest(
      'T-OWN-09',
      'Anti-data loss barrier strictly blocks deletion of owner currently assigned to an active flat',
      `HTTP 400 error identifying flat number (${expectedFlatNumber})`,
      `HTTP ${blockDeleteRes.status} - ${blockDeleteRes.body?.message || ''}`,
      blockDeleteOk
    );

    // Test 10: Verification that Flat_Owners and Flats remain completely intact after blocked deletion attempt
    const flatDetailsRes = await makeRequest('GET', `/api/flats/${activeFlatId}/details`, null, adminToken);
    const currentOwners = flatDetailsRes.body?.data?.currentOwners || [];
    const activeOwnerStillPresent = currentOwners.some(o => o.OwnerID === activeOwnerId);
    const flatIntactOk = flatDetailsRes.status === 200 && activeOwnerStillPresent;
    recordTest(
      'T-OWN-10',
      'Active flat title and legal ownership in Flat_Owners remain protected after blocked deletion attempt',
      `Flat ${expectedFlatNumber} ownership unchanged with ${activeOwnerId} as active owner`,
      `Flat ${expectedFlatNumber} owners count: ${currentOwners.length}, ${activeOwnerId} retained: ${activeOwnerStillPresent}`,
      flatIntactOk
    );

    // Test 11: Admin can cleanly delete an unassigned owner profile (testOwnerId)
    const deleteRes = await makeRequest('DELETE', `/api/owners/${testOwnerId}`, null, adminToken);
    const getDeletedRes = await makeRequest('GET', `/api/owners/${testOwnerId}`, null, adminToken);
    const deleteOk = deleteRes.status === 200 &&
      deleteRes.body.success === true &&
      getDeletedRes.status === 404;
    recordTest(
      'T-OWN-11',
      'Admin cleanly deletes unassigned owner profile who does not hold active flat ownership',
      'HTTP 200 deletion followed by HTTP 404 Not Found on subsequent fetch',
      `Delete status: ${deleteRes.status}, Subsequent fetch status: ${getDeletedRes.status}`,
      deleteOk
    );

    // Test 12: Audit trail records UPDATE_OWNER and DELETE_OWNER in Audit_Log
    const allAuditLogs = await db.getAll('Audit_Log');
    const hasUpdateAudit = allAuditLogs.some(l => l.Action === 'UPDATE_OWNER' && l.RecordID === testOwnerId);
    const hasDeleteAudit = allAuditLogs.some(l => l.Action === 'DELETE_OWNER' && l.RecordID === testOwnerId);
    const auditOk = hasUpdateAudit && hasDeleteAudit;
    recordTest(
      'T-OWN-12',
      'Audit_Log worksheet records UPDATE_OWNER and DELETE_OWNER actions with Admin UserID',
      'Both UPDATE_OWNER and DELETE_OWNER entries present in Audit_Log',
      `UPDATE_OWNER logged: ${hasUpdateAudit}, DELETE_OWNER logged: ${hasDeleteAudit}`,
      auditOk
    );

  } catch (err) {
    console.error('Test execution failed with error:', err);
    recordTest('T-OWN-ERR', 'Unexpected test execution exception', 'No exception', err.message, false);
  } finally {
    if (serverInstance) {
      serverInstance.close();
    }
  }

  // Summary
  const passedCount = testResults.filter(t => t.Status === 'PASSED').length;
  const failedCount = testResults.filter(t => t.Status === 'FAILED').length;

  console.log('\n========================================================');
  console.log(`  Legal Owner Directory Test Summary: ${passedCount} PASSED, ${failedCount} FAILED (Total: ${testResults.length})`);
  console.log('========================================================\n');

  if (failedCount > 0) {
    process.exit(1);
  }
}

runTests();
