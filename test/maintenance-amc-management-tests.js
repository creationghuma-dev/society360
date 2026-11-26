/**
 * Society360 - Asset Maintenance & AMC Contracts Management Automated Test Suite
 * Validates scheduling maintenance tasks, editing tasks, deleting tasks,
 * registering AMC contracts, editing AMCs, deleting AMCs,
 * and strict Admin-only RBAC protection.
 */

const http = require('http');
const { app } = require('../backend/local-server/server');
const db = require('../backend/database/databaseService');

const TEST_PORT = 3012;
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
  console.log('  Society360 - Asset Maintenance & AMC Contracts Test Suite');
  console.log('  (Edit, Delete & Lifecycle with Strict Admin-Only Security)');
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

    let testTaskId = null;
    let testAmcId = null;

    // Test 1: RBAC - Guard / Resident cannot create maintenance task or AMC
    const guardMtc = await makeRequest('POST', '/api/maintenance', { AssetName: 'Unauthorized Pump', NextDueDate: '2026-12-01' }, guardToken);
    const resAmc = await makeRequest('POST', '/api/amc', { Equipment: 'Unauthorized AMC', StartDate: '2026-01-01', EndDate: '2026-12-31' }, residentToken);
    const rbacCreateOk = guardMtc.status === 403 && resAmc.status === 403;
    recordTest(
      'T-MTC-01',
      'Security Guard and Resident cannot create maintenance tasks or AMCs (RBAC 403 Forbidden)',
      'HTTP 403 Forbidden for both',
      `Guard Maintenance: ${guardMtc.status}, Resident AMC: ${resAmc.status}`,
      rbacCreateOk
    );

    // Test 2: RBAC - Committee member cannot create maintenance task or AMC
    const commMtc = await makeRequest('POST', '/api/maintenance', { AssetName: 'Comm Pump', NextDueDate: '2026-12-01' }, committeeToken);
    const commAmc = await makeRequest('POST', '/api/amc', { Equipment: 'Comm AMC', StartDate: '2026-01-01', EndDate: '2026-12-31' }, committeeToken);
    const commCreateOk = commMtc.status === 403 && commAmc.status === 403;
    recordTest(
      'T-MTC-02',
      'Committee Member cannot create maintenance tasks or AMCs (RBAC 403 Forbidden)',
      'HTTP 403 Forbidden for both',
      `Committee Maintenance: ${commMtc.status}, Committee AMC: ${commAmc.status}`,
      commCreateOk
    );

    // Test 3: Society Admin can schedule a new asset maintenance task
    const createMtcRes = await makeRequest('POST', '/api/maintenance', {
      AssetName: 'Diesel Generator Set 125kVA',
      Category: 'Generator',
      Frequency: 'Monthly',
      Location: 'Basement Substation Room',
      NextDueDate: '2026-12-15',
      Remarks: 'Monthly battery voltage check, fuel filter and lubricant replacement'
    }, adminToken);
    const createMtcOk = createMtcRes.status === 200 &&
      createMtcRes.body.success === true &&
      createMtcRes.body.data?.AssetName === 'Diesel Generator Set 125kVA';
    testTaskId = createMtcRes.body?.data?.MaintenanceID;
    recordTest(
      'T-MTC-03',
      'Society Admin schedules a new asset maintenance task with frequency and due date',
      'HTTP 200 with new MaintenanceID and AssetName "Diesel Generator Set 125kVA"',
      `HTTP ${createMtcRes.status} - ID: ${testTaskId}, Asset: ${createMtcRes.body?.data?.AssetName}`,
      createMtcOk
    );

    // Test 4: Validation rejects maintenance task creation if AssetName or NextDueDate is missing
    const invalidMtc = await makeRequest('POST', '/api/maintenance', {
      AssetName: '',
      NextDueDate: 'invalid-date'
    }, adminToken);
    recordTest(
      'T-MTC-04',
      'Validation rejects maintenance task creation with missing asset name or invalid date',
      'HTTP 400 VALIDATION_ERROR',
      `HTTP ${invalidMtc.status} - ${invalidMtc.body?.message || ''}`,
      invalidMtc.status === 400
    );

    // Test 5: RBAC - Resident/Guard cannot update maintenance task
    const unauthMtcUpdate = await makeRequest('PUT', `/api/maintenance/${testTaskId}`, {
      AssetName: 'Hacked Asset Name'
    }, residentToken);
    recordTest(
      'T-MTC-05',
      'Resident cannot update maintenance task details (RBAC 403 Forbidden)',
      'HTTP 403 Forbidden',
      `HTTP ${unauthMtcUpdate.status} - ${unauthMtcUpdate.body?.message || ''}`,
      unauthMtcUpdate.status === 403
    );

    // Test 6: Society Admin successfully updates maintenance task details
    const updateMtcRes = await makeRequest('PUT', `/api/maintenance/${testTaskId}`, {
      AssetName: 'Diesel Generator Set 125kVA (Automatic Mains Failure)',
      Category: 'Generator',
      Frequency: 'Quarterly',
      Location: 'Basement Substation Room B',
      NextDueDate: '2026-12-25',
      Status: 'SCHEDULED',
      Remarks: 'Quarterly comprehensive AMF load testing and oil change'
    }, adminToken);
    const updateMtcOk = updateMtcRes.status === 200 &&
      updateMtcRes.body.success === true &&
      updateMtcRes.body.data?.AssetName.includes('Automatic Mains Failure') &&
      updateMtcRes.body.data?.Frequency === 'Quarterly' &&
      updateMtcRes.body.data?.Status === 'SCHEDULED';
    recordTest(
      'T-MTC-06',
      'Society Admin updates asset maintenance task details, frequency, due date, and status',
      'HTTP 200 with updated fields reflected in response',
      `HTTP ${updateMtcRes.status} - Asset: ${updateMtcRes.body?.data?.AssetName}, Status: ${updateMtcRes.body?.data?.Status}`,
      updateMtcOk
    );

    // Test 7: Society Admin can delete a maintenance task
    const delMtcRes = await makeRequest('DELETE', `/api/maintenance/${testTaskId}`, null, adminToken);
    const getDeletedMtc = await makeRequest('GET', `/api/maintenance/${testTaskId}`, null, adminToken);
    const delMtcOk = delMtcRes.status === 200 &&
      delMtcRes.body.success === true &&
      getDeletedMtc.status === 404;
    recordTest(
      'T-MTC-07',
      'Society Admin cleanly deletes a maintenance task from the schedule',
      'HTTP 200 deletion followed by HTTP 404 Not Found on subsequent lookup',
      `Delete status: ${delMtcRes.status}, Subsequent fetch status: ${getDeletedMtc.status}`,
      delMtcOk
    );

    // Test 8: Society Admin can register a new Annual Maintenance Contract (AMC)
    const createAmcRes = await makeRequest('POST', '/api/amc', {
      Equipment: 'Rooftop Solar Inverters & Grid Tie Units',
      StartDate: '2026-01-01',
      EndDate: '2026-12-31',
      ContractAmount: 65000,
      RenewalStatus: 'ACTIVE',
      Remarks: 'Annual solar panel cleaning, inverter efficiency check, and bi-annual grid sync certification'
    }, adminToken);
    const createAmcOk = createAmcRes.status === 200 &&
      createAmcRes.body.success === true &&
      createAmcRes.body.data?.Equipment === 'Rooftop Solar Inverters & Grid Tie Units';
    testAmcId = createAmcRes.body?.data?.AMC_ID;
    recordTest(
      'T-MTC-08',
      'Society Admin registers a new Annual Maintenance Contract (AMC)',
      'HTTP 200 with new AMC_ID and Equipment name',
      `HTTP ${createAmcRes.status} - ID: ${testAmcId}, Equipment: ${createAmcRes.body?.data?.Equipment}`,
      createAmcOk
    );

    // Test 9: Validation rejects AMC registration if required fields are missing
    const invalidAmc = await makeRequest('POST', '/api/amc', {
      Equipment: '',
      StartDate: ''
    }, adminToken);
    recordTest(
      'T-MTC-09',
      'Validation rejects AMC contract registration with missing equipment or dates',
      'HTTP 400 VALIDATION_ERROR',
      `HTTP ${invalidAmc.status} - ${invalidAmc.body?.message || ''}`,
      invalidAmc.status === 400
    );

    // Test 10: RBAC - Non-admin roles forbidden from updating or deleting AMC contracts
    const unauthAmcUp = await makeRequest('PUT', `/api/amc/${testAmcId}`, { Equipment: 'Hacked AMC' }, guardToken);
    const unauthAmcDel = await makeRequest('DELETE', `/api/amc/${testAmcId}`, null, residentToken);
    const rbacAmcOk = unauthAmcUp.status === 403 && unauthAmcDel.status === 403;
    recordTest(
      'T-MTC-10',
      'Non-admin roles forbidden from updating or deleting AMC contracts (RBAC 403 Forbidden)',
      'HTTP 403 Forbidden for both Guard and Resident',
      `Guard Update: ${unauthAmcUp.status}, Resident Delete: ${unauthAmcDel.status}`,
      rbacAmcOk
    );

    // Test 11: Society Admin successfully updates AMC contract details
    const updateAmcRes = await makeRequest('PUT', `/api/amc/${testAmcId}`, {
      Equipment: 'Rooftop Solar Inverters & 50kW Grid Tie Units',
      ContractAmount: 72000,
      RenewalStatus: 'ACTIVE',
      EndDate: '2027-01-31',
      Remarks: 'Negotiated extension through Jan 2027 with free panel thermal scan'
    }, adminToken);
    const updateAmcOk = updateAmcRes.status === 200 &&
      updateAmcRes.body.success === true &&
      updateAmcRes.body.data?.Equipment.includes('50kW Grid Tie Units') &&
      updateAmcRes.body.data?.ContractAmount === 72000;
    recordTest(
      'T-MTC-11',
      'Society Admin updates AMC equipment description, contract amount, and coverage end date',
      'HTTP 200 with updated contract fields reflected',
      `HTTP ${updateAmcRes.status} - Equipment: ${updateAmcRes.body?.data?.Equipment}, Amount: Rs. ${updateAmcRes.body?.data?.ContractAmount}`,
      updateAmcOk
    );

    // Test 12: Society Admin can delete an AMC contract and actions are verified in Audit_Log
    const delAmcRes = await makeRequest('DELETE', `/api/amc/${testAmcId}`, null, adminToken);
    const getDeletedAmc = await makeRequest('GET', `/api/amc/${testAmcId}`, null, adminToken);
    const delAmcOk = delAmcRes.status === 200 &&
      delAmcRes.body.success === true &&
      getDeletedAmc.status === 404;

    const allAuditLogs = await db.getAll('Audit_Log');
    const hasMtcDeleteAudit = allAuditLogs.some(l => l.Action === 'DELETE_MAINTENANCE' && l.RecordID === testTaskId);
    const hasAmcDeleteAudit = allAuditLogs.some(l => l.Action === 'DELETE_AMC' && l.RecordID === testAmcId);
    const auditVerified = hasMtcDeleteAudit && hasAmcDeleteAudit;

    recordTest(
      'T-MTC-12',
      'Society Admin deletes AMC contract and Audit_Log records DELETE_MAINTENANCE & DELETE_AMC events',
      'HTTP 200 delete, HTTP 404 subsequent fetch, and both delete actions logged in Audit_Log',
      `Delete status: ${delAmcRes.status}, Fetch status: ${getDeletedAmc.status}, MTC logged: ${hasMtcDeleteAudit}, AMC logged: ${hasAmcDeleteAudit}`,
      delAmcOk && auditVerified
    );

  } catch (err) {
    console.error('Test execution failed with error:', err);
    recordTest('T-MTC-ERR', 'Unexpected test execution exception', 'No exception', err.message, false);
  } finally {
    if (serverInstance) {
      serverInstance.close();
    }
  }

  // Summary
  const passedCount = testResults.filter(t => t.Status === 'PASSED').length;
  const failedCount = testResults.filter(t => t.Status === 'FAILED').length;

  console.log('\n========================================================');
  console.log(`  Maintenance & AMC Test Summary: ${passedCount} PASSED, ${failedCount} FAILED (Total: ${testResults.length})`);
  console.log('========================================================\n');

  if (failedCount > 0) {
    process.exit(1);
  }
}

runTests();
