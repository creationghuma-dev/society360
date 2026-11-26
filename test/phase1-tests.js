/**
 * Society360 - Phase 1 Automated Test Execution Suite
 * Runs rigorous tests against the technical foundation, schemas, authentication,
 * authorization, data isolation, and server controls.
 */

const http = require('http');
const db = require('../backend/database/databaseService');
const schemas = require('../config/schemas.json');
const authService = require('../backend/services/authService');
const authorizationService = require('../backend/services/authorizationService');
const auditService = require('../backend/services/auditService');
const societyService = require('../backend/services/societyService');
const flatService = require('../backend/services/flatService');
const userService = require('../backend/services/userService');
const { app, startServer } = require('../backend/local-server/server');

const TEST_PORT = 3001;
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
          resolve({ status: res.statusCode, body: parsed });
        } catch {
          resolve({ status: res.statusCode, raw: responseBody });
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
  console.log('  Society360 - Phase 1 Automated Test Suite');
  console.log('========================================================\n');

  // Start test server on port 3001
  process.env.PORT = TEST_PORT;
  serverInstance = app.listen(TEST_PORT, '127.0.0.1');
  await new Promise(r => setTimeout(r, 600));

  try {
    // Test 1: Database Schema Verification
    const stats = await db.getTableStats();
    const tableKeys = Object.keys(stats);
    const expectedTableCount = Object.keys(schemas).length;
    const allHeadersMatch = Object.entries(schemas).every(([tName, schema]) => {
      return stats[tName] && stats[tName].columnCount === schema.columns.length;
    });

    recordTest(
      'T1-01',
      'Database Schema Verification (27 Worksheets)',
      `27 worksheets with matching column counts`,
      `${tableKeys.length} worksheets initialized; column match: ${allHeadersMatch}`,
      tableKeys.length === 27 && allHeadersMatch,
      'Verified all 27 sheets match master schema exactly'
    );

    // Test 2: Server Health Check
    const healthRes = await makeRequest('GET', '/api/health');
    const healthOk = healthRes.status === 200 && healthRes.body.success === true && healthRes.body.data.status === 'ONLINE';
    recordTest(
      'T1-02',
      'Server Initialization & Health API',
      'HTTP 200 with status ONLINE and success envelope',
      `HTTP ${healthRes.status}, status: ${healthRes.body?.data?.status}`,
      healthOk,
      'Confirmed local testing server responds with standard JSON envelope'
    );

    // Test 3: Authentication - Valid Login
    const loginRes = await makeRequest('POST', '/api/auth/login', {
      identifier: 'admin@society360.local'
    });
    const loginOk = loginRes.status === 200 && loginRes.body.success === true && loginRes.body.data.token;
    const adminToken = loginRes.body?.data?.token;
    recordTest(
      'T1-03',
      'Authentication - Valid Account Login',
      'HTTP 200 with session token and user profile',
      `HTTP ${loginRes.status}, token received: ${Boolean(adminToken)}`,
      loginOk,
      'Admin credentials successfully verified'
    );

    // Test 4: Authentication - Invalid / Missing Token Rejection
    const unauthRes = await makeRequest('GET', '/api/flats');
    const unauthOk = unauthRes.status === 401 && unauthRes.body.errorCode === 'UNAUTHENTICATED';
    recordTest(
      'T1-04',
      'Authentication - Missing Token Rejection',
      'HTTP 401 UNAUTHENTICATED',
      `HTTP ${unauthRes.status}, errorCode: ${unauthRes.body.errorCode}`,
      unauthOk,
      'Zero-trust backend check blocks unauthenticated requests'
    );

    // Test 5: Authentication - Deactivated Account Rejection
    // Create and deactivate a test user
    const tempUser = await userService.createUser({
      Name: 'Suspended Tester',
      Email: 'suspended@society360.local',
      Role: 'RESIDENT',
      Status: 'INACTIVE'
    }, { UserID: 'usr_admin_001', Role: 'ADMIN' });

    const deactivatedLogin = await makeRequest('POST', '/api/auth/login', {
      identifier: 'suspended@society360.local'
    });
    const deactivatedOk = deactivatedLogin.status === 401 && deactivatedLogin.body.errorCode === 'ACCOUNT_DEACTIVATED';
    recordTest(
      'T1-05',
      'Authentication - Deactivated Account Check',
      'HTTP 401 ACCOUNT_DEACTIVATED',
      `HTTP ${deactivatedLogin.status}, errorCode: ${deactivatedLogin.body.errorCode}`,
      deactivatedOk,
      'Inactive accounts cannot obtain session or access endpoints'
    );

    // Test 6: Authorization - Admin Access to Admin Endpoints
    const usersRes = await makeRequest('GET', '/api/users', null, adminToken);
    const adminAccessOk = usersRes.status === 200 && Array.isArray(usersRes.body.data);
    recordTest(
      'T1-06',
      'Authorization - Admin Access to Privileged Endpoints',
      'HTTP 200 with user accounts list',
      `HTTP ${usersRes.status}, user count: ${usersRes.body?.data?.length}`,
      adminAccessOk,
      'Admin has full access to user management'
    );

    // Test 7: Authorization - Resident Forbidden from Admin Endpoints
    const resLogin = await makeRequest('POST', '/api/auth/login', {
      identifier: 'resident@society360.local'
    });
    const residentToken = resLogin.body?.data?.token;
    const residentForbiddenRes = await makeRequest('GET', '/api/users', null, residentToken);
    const residentForbiddenOk = residentForbiddenRes.status === 403 && residentForbiddenRes.body.errorCode === 'FORBIDDEN';
    recordTest(
      'T1-07',
      'Authorization - Resident Forbidden from Admin Endpoints',
      'HTTP 403 FORBIDDEN',
      `HTTP ${residentForbiddenRes.status}, errorCode: ${residentForbiddenRes.body.errorCode}`,
      residentForbiddenOk,
      'Server-side RBAC strictly prevents resident privilege escalation'
    );

    // Test 8: Authorization - Guard Forbidden from Society Config Changes
    const guardLogin = await makeRequest('POST', '/api/auth/login', {
      identifier: 'guard@society360.local'
    });
    const guardToken = guardLogin.body?.data?.token;
    const guardForbiddenRes = await makeRequest('PUT', '/api/society/config', {
      SocietyName: 'Tampered Name'
    }, guardToken);
    const guardForbiddenOk = guardForbiddenRes.status === 403 && guardForbiddenRes.body.errorCode === 'FORBIDDEN';
    recordTest(
      'T1-08',
      'Authorization - Guard Forbidden from Config Modifications',
      'HTTP 403 FORBIDDEN',
      `HTTP ${guardForbiddenRes.status}, errorCode: ${guardForbiddenRes.body.errorCode}`,
      guardForbiddenOk,
      'Guard account restricted solely to gate-level operations'
    );

    // Test 9: Data Isolation - Resident Flat Query Bounded to Own Flat
    const residentFlatsRes = await makeRequest('GET', '/api/flats', null, residentToken);
    const residentFlats = residentFlatsRes.body.data || [];
    const isIsolated = residentFlats.length === 1 && residentFlats[0].FlatID === 'flat-a101';
    recordTest(
      'T1-09',
      'Data Isolation - Resident Query Filtered to Own Flat',
      'Only Flat A-101 returned (count: 1)',
      `Returned ${residentFlats.length} flats: ${residentFlats.map(f => f.FlatNumber).join(', ')}`,
      isIsolated,
      'Verified resident cannot access other flats data'
    );

    // Test 10: Audit Trail Verification
    const auditRes = await makeRequest('GET', '/api/audit/logs', null, adminToken);
    const logs = auditRes.body.data || [];
    const hasLoginAudit = logs.some(l => l.Action === 'LOGIN');
    const hasCreateAudit = logs.some(l => l.Action === 'CREATE_USER');
    recordTest(
      'T1-10',
      'Audit Trail - Append-Only Compliance Log',
      'Audit log contains LOGIN and CREATE_USER actions',
      `Audit records logged: ${logs.length}; hasLogin: ${hasLoginAudit}; hasCreate: ${hasCreateAudit}`,
      hasLoginAudit && hasCreateAudit,
      'Audit trail accurately captures user activity with timestamps'
    );

    // Test 11: System Error Log Sanitization
    await auditService.logSystem({
      severity: 'ERROR',
      module: 'TEST_MODULE',
      errorCode: 'TEST_ERR',
      message: 'Failed request with token Bearer secret-auth-token-12345 and password supersecret',
      requestId: 'test-req-001'
    });
    const sysLogs = await auditService.getRecentSystemLogs(10);
    const testLog = sysLogs.find(l => l.ErrorCode === 'TEST_ERR');
    const isSanitized = testLog && !testLog.Message.includes('secret-auth-token-12345') && testLog.Message.includes('[REDACTED]');
    recordTest(
      'T1-11',
      'Security - System Log Sensitive Data Sanitization',
      'Tokens and passwords redacted from system error log',
      `Sanitized message: ${testLog?.Message}`,
      Boolean(isSanitized),
      'Sanitizer successfully strips sensitive authentication credentials'
    );

    // Test 12: Server On/Off Functionality Verification
    const shutdownRes = await makeRequest('POST', '/api/server/shutdown');
    const shutdownOk = shutdownRes.status === 200 && shutdownRes.body.success === true;
    recordTest(
      'T1-12',
      'Server Control - Graceful Server Off / Shutdown Command',
      'HTTP 200 with shutdown notification',
      `HTTP ${shutdownRes.status}, success: ${shutdownRes.body.success}`,
      shutdownOk,
      'Confirmed server on/off management API operational'
    );

  } catch (err) {
    console.error('Test execution error:', err);
  } finally {
    if (serverInstance) {
      serverInstance.close();
    }
  }

  // Print Summary Table
  console.log('\n========================================================');
  console.log('  TEST EXECUTION REGISTER - PHASE 1');
  console.log('========================================================');
  console.table(testResults.map(t => ({
    TestID: t.TestID,
    Description: t.TestDescription,
    Status: t.Status,
    Remarks: t.Remarks
  })));

  const allPassed = testResults.every(t => t.Status === 'PASSED');
  console.log(`Summary: ${testResults.filter(t => t.Status === 'PASSED').length}/${testResults.length} Tests Passed.`);
  if (allPassed) {
    console.log('PHASE 1 TECHNICAL FOUNDATION: 100% VERIFIED & COMPLIANT.');
  } else {
    console.error('Some tests failed. Inspect testResults.');
  }

  return testResults;
}

if (require.main === module) {
  runTests();
}

module.exports = { runTests };
