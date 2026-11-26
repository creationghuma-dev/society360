/**
 * Society360 - Phase 2 Automated Test Execution Suite
 * Validates Flat & Legal Ownership Management, Joint Ownership,
 * Ownership Transfer Transactions, Historical Timeline, and Strict Tenancy Decoupling.
 */

const http = require('http');
const db = require('../backend/database/databaseService');
const ownerService = require('../backend/services/ownerService');
const ownershipService = require('../backend/services/ownershipService');
const flatService = require('../backend/services/flatService');
const { app } = require('../backend/local-server/server');

const TEST_PORT = 3002;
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
  console.log('  Society360 - Phase 2 Automated Test Suite');
  console.log('========================================================\n');

  // Start test server on port 3002
  process.env.PORT = TEST_PORT;
  serverInstance = app.listen(TEST_PORT, '127.0.0.1');
  await new Promise(r => setTimeout(r, 600));

  try {
    // 0. Ensure clean test flats for idempotent test runs
    const existingTestOwners = await db.find('Flat_Owners', { FlatID: 'flat-a201' });
    for (const o of existingTestOwners) {
      await db.delete('Flat_Owners', o.OwnershipID);
    }
    const existingB101Owners = await db.find('Flat_Owners', { FlatID: 'flat-b101' });
    for (const o of existingB101Owners) {
      await db.delete('Flat_Owners', o.OwnershipID);
    }

    // 0. Acquire Admin, Guard, and Resident tokens
    const adminLogin = await makeRequest('POST', '/api/auth/login', { identifier: 'admin@society360.local' });
    const adminToken = adminLogin.body?.data?.token;

    const guardLogin = await makeRequest('POST', '/api/auth/login', { identifier: 'guard@society360.local' });
    const guardToken = guardLogin.body?.data?.token;

    const residentLogin = await makeRequest('POST', '/api/auth/login', { identifier: 'resident@society360.local' });
    const residentToken = residentLogin.body?.data?.token;

    // Test 1: Owner Profile Creation
    const createOwnerRes = await makeRequest('POST', '/api/owners', {
      FullName: 'Vikramaditya Singhania',
      Mobile: '+91 98209 88888',
      AlternateMobile: '+91 98209 88889',
      Email: 'vikram.singhania@example.com',
      Address: '14 Marine Drive, Mumbai',
      IdentityDocumentReference: 'DOC-PASSPORT-VS1'
    }, adminToken);
    const ownerCreated = createOwnerRes.status === 200 && createOwnerRes.body.success === true && createOwnerRes.body.data.OwnerID;
    const testOwnerId = createOwnerRes.body?.data?.OwnerID;
    recordTest(
      'T2-01',
      'Owner Profile Creation with Contact Details',
      'HTTP 200 with new OwnerID and active status',
      `HTTP ${createOwnerRes.status}, OwnerID: ${testOwnerId}`,
      ownerCreated,
      'Owner profile successfully registered with full contact information'
    );

    // Test 2: Owner Profile Update & History Tracking
    const updateOwnerRes = await makeRequest('PUT', `/api/owners/${testOwnerId}`, {
      Mobile: '+91 98209 99999',
      Remarks: 'Updated mobile number per owner request'
    }, adminToken);
    const ownerHistoryRes = await makeRequest('GET', `/api/owners/${testOwnerId}/history`, null, adminToken);
    const historyEntries = ownerHistoryRes.body.data || [];
    const hasMobileHistory = historyEntries.some(h => h.FieldName === 'Mobile' && h.OldValue === '+91 98209 88888' && h.NewValue === '+91 98209 99999');
    recordTest(
      'T2-02',
      'Owner Profile Update & Audit History Logging',
      'Record in Owner_Profile_History with old and new values',
      `History count: ${historyEntries.length}; mobile history match: ${hasMobileHistory}`,
      updateOwnerRes.status === 200 && hasMobileHistory,
      'Field change captured in Owner_Profile_History with audit timestamp'
    );

    // Test 3: Single Ownership Assignment (Flat A-201)
    const assignSingleRes = await makeRequest('POST', '/api/flats/flat-a201/ownership/assign', {
      effectiveDate: '2024-01-01',
      ownersList: [
        { OwnerID: testOwnerId, OwnershipShare: 100, IsPrimaryOwner: true }
      ]
    }, adminToken);
    const singleAssigned = assignSingleRes.status === 200 && assignSingleRes.body.success === true;
    recordTest(
      'T2-03',
      'Single Owner Assignment (100% Share)',
      'HTTP 200 with sole primary ownership established',
      `HTTP ${assignSingleRes.status}, success: ${assignSingleRes.body?.success}`,
      singleAssigned,
      'Sole ownership created with 100% share and primary designation'
    );

    // Test 4: Joint Ownership Assignment (Flat B-101)
    // Create second owner for joint test
    const secondOwnerRes = await makeRequest('POST', '/api/owners', {
      FullName: 'Ananya Singhania',
      Mobile: '+91 98209 77777',
      Email: 'ananya.s@example.com'
    }, adminToken);
    const secondOwnerId = secondOwnerRes.body?.data?.OwnerID;

    const assignJointRes = await makeRequest('POST', '/api/flats/flat-b101/ownership/assign', {
      effectiveDate: '2024-06-01',
      ownersList: [
        { OwnerID: testOwnerId, OwnershipShare: 60, IsPrimaryOwner: true },
        { OwnerID: secondOwnerId, OwnershipShare: 40, IsPrimaryOwner: false }
      ]
    }, adminToken);
    const jointAssigned = assignJointRes.status === 200 && assignJointRes.body.success === true;
    recordTest(
      'T2-04',
      'Joint Ownership Assignment (60% + 40% = 100%)',
      'HTTP 200 with joint ownership records and primary owner set',
      `HTTP ${assignJointRes.status}, success: ${assignJointRes.body?.success}`,
      jointAssigned,
      'Joint ownership accepted with shares totaling 100% and single primary owner'
    );

    // Test 5: Joint Ownership Validation Failure (Shares != 100%)
    try {
      ownershipService.validateOwnersList([
        { OwnerID: testOwnerId, OwnershipShare: 50, IsPrimaryOwner: true },
        { OwnerID: secondOwnerId, OwnershipShare: 30, IsPrimaryOwner: false }
      ]);
      recordTest('T2-05', 'Joint Ownership Validation (Sum != 100%)', 'Throws validation error', 'No error thrown', false);
    } catch (err) {
      const match = err.message.includes('Total ownership share must equal 100%');
      recordTest(
        'T2-05',
        'Joint Ownership Validation (Sum != 100%)',
        'Validation error when shares total 80%',
        err.message,
        match,
        'Correctly rejected invalid share total'
      );
    }

    // Test 6: Joint Ownership Validation Failure (No Primary Owner)
    try {
      ownershipService.validateOwnersList([
        { OwnerID: testOwnerId, OwnershipShare: 50, IsPrimaryOwner: false },
        { OwnerID: secondOwnerId, OwnershipShare: 50, IsPrimaryOwner: false }
      ]);
      recordTest('T2-06', 'Joint Ownership Validation (No Primary Owner)', 'Throws validation error', 'No error thrown', false);
    } catch (err) {
      const match = err.message.includes('Exactly one primary owner');
      recordTest(
        'T2-06',
        'Joint Ownership Validation (No Primary Owner)',
        'Validation error when 0 primary owners designated',
        err.message,
        match,
        'Correctly enforced mandatory primary owner'
      );
    }

    // Test 7: Joint Ownership Validation Failure (Multiple Primary Owners)
    try {
      ownershipService.validateOwnersList([
        { OwnerID: testOwnerId, OwnershipShare: 50, IsPrimaryOwner: true },
        { OwnerID: secondOwnerId, OwnershipShare: 50, IsPrimaryOwner: true }
      ]);
      recordTest('T2-07', 'Joint Ownership Validation (Multiple Primary Owners)', 'Throws validation error', 'No error thrown', false);
    } catch (err) {
      const match = err.message.includes('Exactly one primary owner');
      recordTest(
        'T2-07',
        'Joint Ownership Validation (Multiple Primary Owners)',
        'Validation error when 2 primary owners designated',
        err.message,
        match,
        'Correctly prevented multiple primary owner conflict'
      );
    }

    // Test 8: Ownership Transfer Execution (Sale of Flat A-101)
    // Flat A-101 was initially owned by Amit Shah (own_001). Now sold to Vikramaditya (testOwnerId).
    const transferDate = '2026-11-01';
    const transferRes = await makeRequest('POST', '/api/flats/flat-a101/ownership/transfer', {
      transferType: 'SALE',
      transferDate,
      transferDocumentId: 'REG-DEED-2026-101',
      remarks: 'Sold and registered with Sub-Registrar',
      newOwners: [
        { OwnerID: testOwnerId, OwnershipShare: 100, IsPrimaryOwner: true }
      ]
    }, adminToken);
    const transferOk = transferRes.status === 200 && transferRes.body.success === true;
    recordTest(
      'T2-08',
      'Ownership Transfer Execution (SALE)',
      'HTTP 200 with transfer completed transaction',
      `HTTP ${transferRes.status}, success: ${transferRes.body?.success}`,
      transferOk,
      'Ownership transfer transaction completed successfully'
    );

    // Test 9: Historical Ownership Preservation
    const allA101Owners = await db.find('Flat_Owners', { FlatID: 'flat-a101' });
    const historicalRecords = allA101Owners.filter(o => o.Status === 'HISTORICAL');
    const allClosedWithDate = historicalRecords.every(o => o.EffectiveTo === transferDate);
    const currentA101Owners = allA101Owners.filter(o => o.Status === 'CURRENT');
    const isNewCurrentOwner = currentA101Owners.length === 1 && currentA101Owners[0].OwnerID === testOwnerId && currentA101Owners[0].EffectiveFrom === transferDate;

    recordTest(
      'T2-09',
      'Historical Ownership Preservation & Effective Date Closure',
      'Previous records marked HISTORICAL with EffectiveTo set to transfer date; new owner marked CURRENT',
      `Historical count: ${historicalRecords.length}, allClosedWithDate: ${allClosedWithDate}, newCurrent: ${isNewCurrentOwner}`,
      historicalRecords.length > 0 && allClosedWithDate && isNewCurrentOwner,
      'Old ownership records permanently retained with exact effective dates'
    );

    // Test 10: Strict Decoupling: Tenant Occupancy Untouched by Ownership Transfer
    // Verify Flat A-101 still has its tenant occupancy (Rahul Patel) intact!
    const flatDetailsRes = await makeRequest('GET', '/api/flats/flat-a101/details', null, adminToken);
    const flatDetails = flatDetailsRes.body.data;
    const occupancyIntact = flatDetails?.currentOccupancy && flatDetails.currentOccupancy.OccupancyType === 'TENANT' && flatDetails.currentOccupancy.Status === 'ACTIVE';
    const residentsIntact = flatDetails?.residents && flatDetails.residents.some(r => r.Name === 'Rahul Patel');

    recordTest(
      'T2-10',
      'Strict Decoupling: Tenancy Preserved After Ownership Sale',
      'Active tenant occupancy and resident profiles remain intact after flat sale',
      `Occupancy type: ${flatDetails?.currentOccupancy?.OccupancyType}; resident: ${flatDetails?.residents?.[0]?.Name}`,
      Boolean(occupancyIntact && residentsIntact),
      'CRITICAL: Ownership transfer did NOT terminate or modify tenant occupancy'
    );

    // Test 11: Ownership History Timeline API
    const timelineRes = await makeRequest('GET', '/api/flats/flat-a101/ownership', null, adminToken);
    const timelineData = timelineRes.body.data;
    const hasTimeline = timelineData?.currentOwners?.length === 1 && timelineData?.ownershipHistory?.length >= 2;
    recordTest(
      'T2-11',
      'Ownership History Timeline API',
      'Returns enriched current owners, chronological history, and transfer records',
      `Current: ${timelineData?.currentOwners?.length}, History: ${timelineData?.ownershipHistory?.length}, Transfers: ${timelineData?.transfers?.length}`,
      hasTimeline,
      'Full ownership timeline retrieved with complete owner contact metadata'
    );

    // Test 12: Role Security on Ownership Transfer
    const unauthorizedTransfer = await makeRequest('POST', '/api/flats/flat-a101/ownership/transfer', {
      transferType: 'SALE',
      transferDate: '2026-12-01',
      newOwners: [{ OwnerID: testOwnerId, OwnershipShare: 100, IsPrimaryOwner: true }]
    }, residentToken);
    const residentBlocked = unauthorizedTransfer.status === 403 && unauthorizedTransfer.body.errorCode === 'FORBIDDEN';

    const guardUnauthorizedTransfer = await makeRequest('POST', '/api/flats/flat-a101/ownership/transfer', {
      transferType: 'SALE',
      transferDate: '2026-12-01',
      newOwners: [{ OwnerID: testOwnerId, OwnershipShare: 100, IsPrimaryOwner: true }]
    }, guardToken);
    const guardBlocked = guardUnauthorizedTransfer.status === 403 && guardUnauthorizedTransfer.body.errorCode === 'FORBIDDEN';

    recordTest(
      'T2-12',
      'Role Security: Guard & Resident Blocked from Ownership Transfer',
      'HTTP 403 FORBIDDEN for both Resident and Guard',
      `Resident status: ${unauthorizedTransfer.status}; Guard status: ${guardUnauthorizedTransfer.status}`,
      residentBlocked && guardBlocked,
      'Strict server-side RBAC forbids non-admin roles from modifying ownership'
    );

  } catch (err) {
    console.error('Phase 2 test execution error:', err);
  } finally {
    if (serverInstance) {
      serverInstance.close();
    }
  }

  // Print Summary Table
  console.log('\n========================================================');
  console.log('  TEST EXECUTION REGISTER - PHASE 2');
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
    console.log('PHASE 2 FLAT & OWNERSHIP MANAGEMENT: 100% VERIFIED & COMPLIANT.');
  } else {
    console.error('Some tests failed. Inspect testResults.');
  }

  return testResults;
}

if (require.main === module) {
  runTests();
}

module.exports = { runTests };
