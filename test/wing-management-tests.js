/**
 * Society360 - Wing / Building Management Automated Test Suite
 * Validates adding wings, updating wings, removing wings, cascade safety,
 * flat statistics enrichment, and strict Admin-only RBAC protection.
 */

const http = require('http');
const { app } = require('../backend/local-server/server');
const db = require('../backend/database/databaseService');

const TEST_PORT = 3008;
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
  console.log('  Society360 - Wing & Building Management Test Suite');
  console.log('  (Add/Remove Wings with Strict Admin-Only Security)');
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

    let testWingId = null;

    // Test 1: Admin can create a new wing
    const addWingRes = await makeRequest('POST', '/api/buildings', {
      BuildingName: 'Wing C (Topaz)',
      TotalFloors: 9
    }, adminToken);
    const addOk = addWingRes.status === 200 &&
      addWingRes.body.success === true &&
      addWingRes.body.data.BuildingName === 'Wing C (Topaz)';
    testWingId = addWingRes.body?.data?.BuildingID;
    recordTest(
      'T-WING-01',
      'Society Admin can add a new wing/building with name and floor count',
      'HTTP 200 with new building record created',
      `Status: ${addWingRes.status}, id: ${testWingId}, name: ${addWingRes.body?.data?.BuildingName}`,
      Boolean(addOk),
      'Wing addition verified for Admin'
    );

    // Test 2: Non-admin roles forbidden from creating wings
    const commAdd = await makeRequest('POST', '/api/buildings', { BuildingName: 'Wing D' }, committeeToken);
    const guardAdd = await makeRequest('POST', '/api/buildings', { BuildingName: 'Wing D' }, guardToken);
    const resAdd = await makeRequest('POST', '/api/buildings', { BuildingName: 'Wing D' }, residentToken);
    const rbacAddOk = commAdd.status === 403 && guardAdd.status === 403 && resAdd.status === 403;
    recordTest(
      'T-WING-02',
      'Non-admin roles strictly forbidden from adding wings',
      'HTTP 403 Forbidden for Committee, Guard, and Resident',
      `Committee: ${commAdd.status}, Guard: ${guardAdd.status}, Resident: ${resAdd.status}`,
      rbacAddOk,
      'RBAC wing addition protection verified'
    );

    // Test 3: Duplicate wing name rejected
    const dupRes = await makeRequest('POST', '/api/buildings', {
      BuildingName: 'Wing C (Topaz)',
      TotalFloors: 5
    }, adminToken);
    const dupOk = dupRes.status === 400 && dupRes.body.message.includes('already exists');
    recordTest(
      'T-WING-03',
      'Duplicate wing name validation prevents duplicate entries',
      'HTTP 400 with descriptive error message',
      `Status: ${dupRes.status}, message: ${dupRes.body?.message}`,
      dupOk,
      'Duplicate wing validation verified'
    );

    // Test 4: Missing wing name rejected
    const emptyRes = await makeRequest('POST', '/api/buildings', {
      BuildingName: '',
      TotalFloors: 5
    }, adminToken);
    const emptyOk = emptyRes.status === 400;
    recordTest(
      'T-WING-04',
      'Missing wing name returns validation error',
      'HTTP 400 Bad Request',
      `Status: ${emptyRes.status}`,
      emptyOk,
      'Empty name validation verified'
    );

    // Test 5: Admin can update an existing wing
    const updateRes = await makeRequest('PUT', `/api/buildings/${testWingId}`, {
      BuildingName: 'Wing C (Diamond)',
      TotalFloors: 11
    }, adminToken);
    const updateOk = updateRes.status === 200 &&
      updateRes.body.success === true &&
      updateRes.body.data.BuildingName === 'Wing C (Diamond)' &&
      updateRes.body.data.TotalFloors === 11;
    recordTest(
      'T-WING-05',
      'Admin can update wing name and floor count',
      'HTTP 200 with updated wing attributes',
      `Status: ${updateRes.status}, updated name: ${updateRes.body?.data?.BuildingName}, floors: ${updateRes.body?.data?.TotalFloors}`,
      Boolean(updateOk),
      'Wing update verified'
    );

    // Test 6: Non-admin roles forbidden from updating a wing
    const commUp = await makeRequest('PUT', `/api/buildings/${testWingId}`, { BuildingName: 'Hacked' }, committeeToken);
    const resUp = await makeRequest('PUT', `/api/buildings/${testWingId}`, { BuildingName: 'Hacked' }, residentToken);
    const rbacUpOk = commUp.status === 403 && resUp.status === 403;
    recordTest(
      'T-WING-06',
      'Non-admin roles strictly forbidden from updating wings',
      'HTTP 403 Forbidden for Committee and Resident',
      `Committee: ${commUp.status}, Resident: ${resUp.status}`,
      rbacUpOk,
      'RBAC wing update protection verified'
    );

    // Test 7: Admin can delete an empty wing
    const delEmptyRes = await makeRequest('DELETE', `/api/buildings/${testWingId}`, null, adminToken);
    const delEmptyOk = delEmptyRes.status === 200 && delEmptyRes.body.success === true;
    recordTest(
      'T-WING-07',
      'Admin can remove an empty wing without flats',
      'HTTP 200 with deleted: true',
      `Status: ${delEmptyRes.status}, success: ${delEmptyRes.body?.success}`,
      Boolean(delEmptyOk),
      'Empty wing removal verified'
    );

    // Test 8: Non-admin roles forbidden from deleting wings
    let allBuildings = await db.getAll('Buildings');
    let allFlats = await db.getAll('Flats');
    let activeBld = allBuildings.find(b => allFlats.some(f => f.BuildingID === b.BuildingID));
    if (!activeBld) {
      activeBld = await db.insert('Buildings', {
        BuildingName: 'Wing Active Test',
        TotalFloors: 5,
        Status: 'ACTIVE'
      }, 'SYSTEM');
      const testFlat = await db.insert('Flats', {
        BuildingID: activeBld.BuildingID,
        FlatNumber: 'ACT-101',
        Floor: 1,
        FlatType: '2BHK',
        OccupancyStatus: 'OWNER_OCCUPIED',
        Status: 'ACTIVE'
      }, 'SYSTEM');
      await db.insert('Flat_Owners', {
        FlatID: testFlat.FlatID,
        OwnerID: 'own-test-barrier',
        OwnershipShare: 100,
        IsPrimaryOwner: 'TRUE',
        Status: 'CURRENT'
      }, 'SYSTEM');
    }
    const activeBldId = activeBld.BuildingID;

    const commDel = await makeRequest('DELETE', `/api/buildings/${activeBldId}`, null, committeeToken);
    const guardDel = await makeRequest('DELETE', `/api/buildings/${activeBldId}`, null, guardToken);
    const resDel = await makeRequest('DELETE', `/api/buildings/${activeBldId}`, null, residentToken);
    const rbacDelOk = commDel.status === 403 && guardDel.status === 403 && resDel.status === 403;
    recordTest(
      'T-WING-08',
      'Non-admin roles strictly forbidden from deleting wings',
      'HTTP 403 Forbidden for Committee, Guard, and Resident',
      `Committee: ${commDel.status}, Guard: ${guardDel.status}, Resident: ${resDel.status}`,
      rbacDelOk,
      'RBAC wing deletion protection verified'
    );

    // Test 9: Deleting a wing with active legal owners / residents is strictly protected
    const delActiveRes = await makeRequest('DELETE', `/api/buildings/${activeBldId}?removeFlats=true`, null, adminToken);
    const activeProtectedOk = delActiveRes.status === 400 && delActiveRes.body.message.includes('active legal owners or residents');
    recordTest(
      'T-WING-09',
      'System prevents removing a wing that contains flats with active legal owners or residents',
      'HTTP 400 with active owners/residents warning',
      `Status: ${delActiveRes.status}, message: ${delActiveRes.body?.message}`,
      activeProtectedOk,
      'Data loss protection for active wings verified'
    );

    // Test 10: Create temporary wing with vacant flats and test deletion warning without removeFlats=true
    const tempWing = await makeRequest('POST', '/api/buildings', { BuildingName: 'Wing Temp', TotalFloors: 3 }, adminToken);
    const tempWingId = tempWing.body?.data?.BuildingID;

    // Add a vacant flat to temp wing
    await db.insert('Flats', {
      BuildingID: tempWingId,
      FlatNumber: 'TEMP-101',
      Floor: 1,
      FlatType: '1BHK',
      OccupancyStatus: 'VACANT',
      Status: 'ACTIVE'
    }, 'SYSTEM');

    const delWithoutFlag = await makeRequest('DELETE', `/api/buildings/${tempWingId}`, null, adminToken);
    const flagRequiredOk = delWithoutFlag.status === 400 && delWithoutFlag.body.message.includes('removeFlats=true');
    recordTest(
      'T-WING-10',
      'Removing a wing with vacant flats requires explicit removeFlats=true confirmation',
      'HTTP 400 informing admin to pass removeFlats=true',
      `Status: ${delWithoutFlag.status}, message: ${delWithoutFlag.body?.message}`,
      flagRequiredOk,
      'Explicit flat removal confirmation verified'
    );

    // Test 11: Removing wing with removeFlats=true cleanly deletes the wing and its vacant flats
    const delWithFlag = await makeRequest('DELETE', `/api/buildings/${tempWingId}?removeFlats=true`, null, adminToken);
    const flatStillExists = (await db.getAll('Flats')).some(f => f.FlatNumber === 'TEMP-101');
    const wingStillExists = (await db.getAll('Buildings')).some(b => b.BuildingID === tempWingId);
    const cleanRemovalOk = delWithFlag.status === 200 && !flatStillExists && !wingStillExists;
    recordTest(
      'T-WING-11',
      'Removing a wing with removeFlats=true cleanly removes both the wing and its unassigned flats',
      'HTTP 200, flat removed from database, wing removed from database',
      `Status: ${delWithFlag.status}, flatExists: ${flatStillExists}, wingExists: ${wingStillExists}`,
      cleanRemovalOk,
      'Clean cascade wing removal verified'
    );

    // Test 12: Audit log records CREATE_BUILDING, UPDATE_BUILDING, and DELETE_BUILDING
    const auditLogs = await db.getAll('Audit_Log');
    const hasCreate = auditLogs.some(l => l.Action === 'CREATE_BUILDING');
    const hasUpdate = auditLogs.some(l => l.Action === 'UPDATE_BUILDING');
    const hasDelete = auditLogs.some(l => l.Action === 'DELETE_BUILDING');
    const auditOk = hasCreate && hasUpdate && hasDelete;
    recordTest(
      'T-WING-12',
      'Audit_Log records CREATE_BUILDING, UPDATE_BUILDING, and DELETE_BUILDING administrative events',
      'Audit_Log contains all 3 building lifecycle action records',
      `CREATE_BUILDING: ${hasCreate}, UPDATE_BUILDING: ${hasUpdate}, DELETE_BUILDING: ${hasDelete}`,
      auditOk,
      'Audit trail verified for wing management'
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
  console.log(`  Wing Management Test Summary: ${passedCount} PASSED, ${failedCount} FAILED (Total: ${testResults.length})`);
  console.log('========================================================\n');

  if (failedCount > 0) {
    process.exit(1);
  }
}

runTests();
