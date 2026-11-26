/**
 * Society360 - Phase 4 Automated Test Execution Suite
 * Validates Security Gate Operations, Visitor Check-In/Check-Out,
 * Flat Contact Lookup (Resident & Owner), Optional Call Logging,
 * Currently Inside Tracking, and Role Enforcement.
 */

const http = require('http');
const db = require('../backend/database/databaseService');
const visitorService = require('../backend/services/visitorService');
const { app } = require('../backend/local-server/server');

const TEST_PORT = 3004;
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
  console.log('  Society360 - Phase 4 Automated Test Suite');
  console.log('========================================================\n');

  process.env.PORT = TEST_PORT;
  serverInstance = app.listen(TEST_PORT, '127.0.0.1');
  await new Promise(r => setTimeout(r, 600));

  try {
    // 0. Acquire Tokens
    const adminLogin = await makeRequest('POST', '/api/auth/login', { identifier: 'admin@society360.local' });
    const adminToken = adminLogin.body?.data?.token;

    const guardLogin = await makeRequest('POST', '/api/auth/login', { identifier: 'guard@society360.local' });
    const guardToken = guardLogin.body?.data?.token;

    const residentLogin = await makeRequest('POST', '/api/auth/login', { identifier: 'resident@society360.local' });
    const residentToken = residentLogin.body?.data?.token;

    // Test 1: Flat Contact Lookup for Gate Officer
    const lookupRes = await makeRequest('GET', '/api/gate/lookup/flat-a101', null, guardToken);
    const lookupData = lookupRes.body.data;
    const lookupValid = lookupRes.status === 200 &&
      lookupData &&
      lookupData.flatNumber === 'A-101' &&
      lookupData.primaryResident &&
      lookupData.primaryOwner;

    recordTest(
      'T4-01',
      'Flat Contact Lookup (Resident & Owner Details)',
      'Returns flat info, primary resident (Rahul Patel), and legal owner (Amit Shah)',
      `Resident: ${lookupData?.primaryResident?.name}, Owner: ${lookupData?.primaryOwner?.name}`,
      lookupValid,
      'Gate console retrieves real-time contact numbers for resident and owner'
    );

    // Test 2: Visitor Entry Check-In with Server Timestamp
    const entryRes = await makeRequest('POST', '/api/gate/entry', {
      flatId: 'flat-a101',
      visitorName: 'Sanjay Dutt',
      mobile: '+91 98200 44332',
      visitorType: 'Delivery',
      purpose: 'Courier package delivery',
      remarks: 'Amazon Parcel'
    }, guardToken);

    const entryLog = entryRes.body?.data?.log;
    const entryOk = entryRes.status === 200 &&
      entryLog &&
      entryLog.Status === 'INSIDE' &&
      entryLog.GuardEntryID === 'usr_guard_001' &&
      Boolean(entryLog.EntryTime);

    const testLogId = entryLog?.LogID;

    recordTest(
      'T4-02',
      'Visitor Entry Check-In with Server Timestamp',
      'HTTP 200, status INSIDE, GuardEntryID recorded, server timestamp set',
      `HTTP ${entryRes.status}, LogID: ${testLogId}, Status: ${entryLog?.Status}`,
      entryOk,
      'Visitor check-in record created with immutable entry timestamp'
    );

    // Test 3: Optional Phone Call Attempt Logging
    const callLogRes = await makeRequest('POST', '/api/gate/call-log', {
      visitorLogId: testLogId,
      flatId: 'flat-a101',
      targetType: 'CURRENT_RESIDENT',
      targetPersonId: lookupData.primaryResident.residentId,
      phoneNumber: lookupData.primaryResident.mobile,
      remarks: 'Called resident before allowing entry'
    }, guardToken);

    const callLogData = callLogRes.body?.data;
    const callLogOk = callLogRes.status === 200 &&
      callLogData &&
      callLogData.TargetType === 'CURRENT_RESIDENT' &&
      callLogData.PhoneNumberSnapshot === lookupData.primaryResident.mobile;

    recordTest(
      'T4-03',
      'Optional Phone Call Attempt Logging',
      'HTTP 200 with call log record in Visitor_Call_Log',
      `CallLogID: ${callLogData?.CallLogID}, Target: ${callLogData?.TargetType}`,
      callLogOk,
      'Dialer attempt logged separately in Visitor_Call_Log'
    );

    // Test 4: Call Attempt Does Not Overwrite or Imply Approval
    const refreshedEntry = await db.getById('Visitor_Log', testLogId);
    const notApprovedOverwritten = refreshedEntry.Status === 'INSIDE'; // Remains INSIDE, no synthetic approval
    recordTest(
      'T4-04',
      'Call Log Independence (Does Not Imply Approval)',
      'Visitor log status remains INSIDE; calling does not create false approval',
      `Visitor_Log status: ${refreshedEntry?.Status}`,
      notApprovedOverwritten,
      'Verified call attempt remains strictly decoupled from visitor approval'
    );

    // Test 5: Visitor Check-In Without Calling
    const noCallEntryRes = await makeRequest('POST', '/api/gate/entry', {
      flatId: 'flat-a102',
      visitorName: 'Quick Delivery Agent',
      mobile: '+91 98200 55667',
      visitorType: 'Delivery',
      purpose: 'Food delivery'
    }, guardToken);
    const noCallOk = noCallEntryRes.status === 200 && noCallEntryRes.body?.data?.log?.Status === 'INSIDE';
    const noCallLogId = noCallEntryRes.body?.data?.log?.LogID;

    recordTest(
      'T4-05',
      'Visitor Entry Check-In Without Calling (Optional Calling Principle)',
      'HTTP 200, check-in succeeds without requiring phone call attempt',
      `HTTP ${noCallEntryRes.status}, LogID: ${noCallLogId}`,
      noCallOk,
      'Confirmed calling is strictly optional per Section 8.2 of SRS'
    );

    // Test 6: Query Visitors Currently Inside
    const insideRes = await makeRequest('GET', '/api/gate/inside', null, guardToken);
    const insideList = insideRes.body.data || [];
    const allAreInside = insideList.length >= 2 && insideList.every(v => v.Status === 'INSIDE');
    recordTest(
      'T4-06',
      'Query Visitors Currently Inside Society',
      'Returns active visitor badges where Status == INSIDE',
      `Inside count: ${insideList.length}; all INSIDE: ${allAreInside}`,
      allAreInside,
      'Active visitor roster accurately reflects visitors currently inside'
    );

    // Test 7: Visitor Check-Out / Exit Recording
    const exitRes = await makeRequest('POST', `/api/gate/exit/${testLogId}`, {}, guardToken);
    const updatedLog = await db.getById('Visitor_Log', testLogId);
    const exitOk = exitRes.status === 200 &&
      updatedLog.Status === 'EXITED' &&
      Boolean(updatedLog.ExitTime) &&
      updatedLog.GuardExitID === 'usr_guard_001' &&
      updatedLog.EntryTime === entryLog.EntryTime; // Entry time permanently preserved!

    recordTest(
      'T4-07',
      'Visitor Check-Out & Exit Timestamp Recording',
      'Status updated to EXITED, ExitTime set, original EntryTime untouched',
      `Status: ${updatedLog?.Status}, ExitTime: ${updatedLog?.ExitTime}, EntryTime preserved: ${updatedLog?.EntryTime === entryLog?.EntryTime}`,
      exitOk,
      'Visitor exit timestamp recorded without altering original entry record'
    );

    // Test 8: Duplicate Check-Out Prevention
    const duplicateExitRes = await makeRequest('POST', `/api/gate/exit/${testLogId}`, {}, guardToken);
    const duplicatePrevented = duplicateExitRes.status === 400 && duplicateExitRes.body.message.includes('already been checked out');
    recordTest(
      'T4-08',
      'Duplicate Check-Out Prevention',
      'HTTP 400 with error message when attempting to checkout already exited visitor',
      `HTTP ${duplicateExitRes.status}, message: ${duplicateExitRes.body?.message}`,
      duplicatePrevented,
      'Prevented accidental duplicate check-out'
    );

    // Test 9: Search Gate Records by Name / Mobile / Flat
    const searchRes = await makeRequest('GET', '/api/gate/search?q=Sanjay', null, guardToken);
    const searchResults = searchRes.body.data || [];
    const searchMatch = searchResults.some(r => r.VisitorName === 'Sanjay Dutt' && r.FlatNumber === 'A-101');
    recordTest(
      'T4-09',
      'Search Gate Records by Visitor Name / Flat',
      'Returns matching visitor records with full destination details',
      `Search match found: ${searchMatch}, results count: ${searchResults.length}`,
      searchMatch,
      'Search successfully locates entries by visitor name'
    );

    // Test 10: Guard Personal Activity History
    const activityRes = await makeRequest('GET', '/api/gate/guard-activity', null, guardToken);
    const activityLogs = activityRes.body.data || [];
    const hasPersonalLogs = activityLogs.length >= 2 && activityLogs.every(l => l.GuardEntryID === 'usr_guard_001' || l.GuardExitID === 'usr_guard_001');
    recordTest(
      'T4-10',
      'Guard Personal Gate Activity History',
      'Returns gate events processed by current guard officer',
      `Personal activity count: ${activityLogs.length}`,
      hasPersonalLogs,
      'Guard can audit their own gate transactions'
    );

    // Test 11: Resident Flat-Level Isolation on Gate Records
    // Resident should only see visitors for Flat A-101, NOT Flat A-102!
    const residentSearchRes = await makeRequest('GET', '/api/gate/search', null, residentToken);
    const residentVisitors = residentSearchRes.body.data || [];
    const onlyOwnFlat = residentVisitors.every(v => v.FlatID === 'flat-a101');
    recordTest(
      'T4-11',
      'Resident Data Isolation on Gate Visitor Records',
      'Resident only sees visitors for Flat A-101',
      `Resident visitor records: ${residentVisitors.length}, onlyOwnFlat: ${onlyOwnFlat}`,
      onlyOwnFlat && residentVisitors.length >= 1,
      'Enforced strict resident privacy on visitor history'
    );

    // Test 12: Role Security: Guard Blocked from Administrative Mutations
    const guardConfigAttempt = await makeRequest('PUT', '/api/society/config', { SocietyName: 'Guard Override' }, guardToken);
    const guardBlockedConfig = guardConfigAttempt.status === 403;

    const guardFlatAttempt = await makeRequest('POST', '/api/flats', { BuildingID: 'bld_wing_a', FlatNumber: 'A-999' }, guardToken);
    const guardBlockedFlat = guardFlatAttempt.status === 403;

    recordTest(
      'T4-12',
      'Role Security: Guard Restricted from Administrative Operations',
      'HTTP 403 FORBIDDEN when guard attempts administrative modifications',
      `Config status: ${guardConfigAttempt.status}; Flat create status: ${guardFlatAttempt.status}`,
      guardBlockedConfig && guardBlockedFlat,
      'Guard account restricted strictly to gate operations'
    );

  } catch (err) {
    console.error('Phase 4 test execution error:', err);
  } finally {
    if (serverInstance) {
      serverInstance.close();
    }
  }

  // Print Summary Table
  console.log('\n========================================================');
  console.log('  TEST EXECUTION REGISTER - PHASE 4');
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
    console.log('PHASE 4 SECURITY GATE MANAGEMENT: 100% VERIFIED & COMPLIANT.');
  } else {
    console.error('Some tests failed. Inspect testResults.');
  }

  return testResults;
}

if (require.main === module) {
  runTests();
}

module.exports = { runTests };
