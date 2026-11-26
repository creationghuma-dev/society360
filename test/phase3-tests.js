/**
 * Society360 - Phase 3 Automated Test Execution Suite
 * Validates Occupancy & Tenant Management, Family Member Profiles,
 * Tenant Transitions, Flat Vacating, Agreement Expiry Alerts, and
 * Two-Way Decoupling of Ownership and Occupancy.
 */

const http = require('http');
const db = require('../backend/database/databaseService');
const occupancyService = require('../backend/services/occupancyService');
const ownershipService = require('../backend/services/ownershipService');
const flatService = require('../backend/services/flatService');
const { app } = require('../backend/local-server/server');

const TEST_PORT = 3003;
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
  console.log('  Society360 - Phase 3 Automated Test Suite');
  console.log('========================================================\n');

  process.env.PORT = TEST_PORT;
  serverInstance = app.listen(TEST_PORT, '127.0.0.1');
  await new Promise(r => setTimeout(r, 600));

  try {
    // 0. Ensure clean test flats for idempotent test runs
    const existingA201Occs = await db.find('Occupancies', { FlatID: 'flat-a201' });
    for (const o of existingA201Occs) {
      await db.delete('Occupancies', o.OccupancyID);
    }
    const existingA102Occs = await db.find('Occupancies', { FlatID: 'flat-a102' });
    for (const o of existingA102Occs) {
      await db.delete('Occupancies', o.OccupancyID);
    }
    const testEmails = ['manish.m@example.com', 'shalini.m@example.com', 'gaurav.k@example.com', 'expiring@example.com'];
    for (const em of testEmails) {
      const u = await db.find('Users', { Email: em });
      for (const user of u) {
        await db.delete('Users', user.UserID);
      }
    }

    // 0. Acquire Tokens
    const adminLogin = await makeRequest('POST', '/api/auth/login', { identifier: 'admin@society360.local' });
    const adminToken = adminLogin.body?.data?.token;

    const guardLogin = await makeRequest('POST', '/api/auth/login', { identifier: 'guard@society360.local' });
    const guardToken = guardLogin.body?.data?.token;

    const residentLogin = await makeRequest('POST', '/api/auth/login', { identifier: 'resident@society360.local' });
    const residentToken = residentLogin.body?.data?.token;

    // Test 1: Start New Tenancy on Flat A-201 (which is currently VACANT)
    const startTenancyRes = await makeRequest('POST', '/api/flats/flat-a201/occupancy', {
      occupancyType: 'TENANT',
      startDate: '2026-01-01',
      agreementStartDate: '2026-01-01',
      agreementEndDate: '2026-12-31',
      occupants: [
        {
          Name: 'Manish Malhotra',
          Mobile: '+91 98207 11111',
          Email: 'manish.m@example.com',
          Relationship: 'SELF',
          IsPrimaryContact: true,
          LoginEnabled: true
        }
      ]
    }, adminToken);
    const tenancyStarted = startTenancyRes.status === 200 && startTenancyRes.body.success === true;
    const createdOccId = startTenancyRes.body?.data?.occupancy?.OccupancyID;

    // Verify flat occupancy status updated
    const flatA201 = await db.getById('Flats', 'flat-a201');
    const flatStatusUpdated = flatA201 && flatA201.OccupancyStatus === 'TENANT_OCCUPIED';

    recordTest(
      'T3-01',
      'Start New Tenancy on Vacant Flat (Flat A-201)',
      'HTTP 200, active occupancy created and flat status becomes TENANT_OCCUPIED',
      `HTTP ${startTenancyRes.status}, OccID: ${createdOccId}, FlatStatus: ${flatA201?.OccupancyStatus}`,
      tenancyStarted && flatStatusUpdated,
      'Tenancy initialized and linked with flat entity'
    );

    // Test 2: Add Family Member / Occupant Profile
    const addOccupantRes = await makeRequest('POST', `/api/occupancies/${createdOccId}/residents`, {
      Name: 'Shalini Malhotra',
      Mobile: '+91 98207 22222',
      Email: 'shalini.m@example.com',
      Relationship: 'SPOUSE',
      LoginEnabled: false
    }, adminToken);
    const occupantAdded = addOccupantRes.status === 200 && addOccupantRes.body.success === true && addOccupantRes.body.data.ResidentID;
    recordTest(
      'T3-02',
      'Add Family Member / Occupant Profile',
      'HTTP 200 with new ResidentID linked to active occupancy',
      `HTTP ${addOccupantRes.status}, ResidentID: ${addOccupantRes.body?.data?.ResidentID}`,
      occupantAdded,
      'Family member profile created under existing tenancy'
    );

    // Test 3: Single Primary Contact Enforcement
    try {
      await occupancyService.createOccupancy({
        flatId: 'flat-b101',
        startDate: '2026-01-01',
        occupants: [
          { Name: 'Person A', IsPrimaryContact: false },
          { Name: 'Person B', IsPrimaryContact: false }
        ]
      }, { UserID: 'usr_admin_001', Role: 'ADMIN' });
      recordTest('T3-03', 'Single Primary Contact Enforcement', 'Throws validation error', 'No error thrown', false);
    } catch (err) {
      const match = err.message.includes('Exactly one occupant must be designated as the Primary Contact');
      recordTest(
        'T3-03',
        'Single Primary Contact Enforcement',
        'Validation error when 0 or multiple primary contacts provided',
        err.message,
        match,
        'Enforced business rule: exactly one primary contact per occupancy'
      );
    }

    // Test 4: Individual Resident Account Provisioning
    const userAccount = await db.find('Users', { Email: 'manish.m@example.com' });
    const hasUserAccount = userAccount.length > 0 && userAccount[0].Role === 'RESIDENT' && userAccount[0].Status === 'ACTIVE';
    recordTest(
      'T3-04',
      'Individual Resident User Account Provisioning',
      'User record created in Users table with Role RESIDENT and Status ACTIVE',
      `User count: ${userAccount.length}, Role: ${userAccount[0]?.Role}, Status: ${userAccount[0]?.Status}`,
      hasUserAccount,
      'Resident login credential mapped to user master'
    );

    // Test 5: Tenant Change Workflow Execution
    // Check initial owner of Flat A-201 before tenant change
    const initialOwnersA201 = await ownershipService.getCurrentOwners('flat-a201');
    const changeTenantRes = await makeRequest('POST', '/api/flats/flat-a201/occupancy/change-tenant', {
      vacateDate: '2026-10-31',
      newStartDate: '2026-11-01',
      agreementStartDate: '2026-11-01',
      agreementEndDate: '2027-10-31',
      remarks: 'Previous tenant lease expired',
      newOccupants: [
        {
          Name: 'Gaurav Khanna',
          Mobile: '+91 98207 33333',
          Email: 'gaurav.k@example.com',
          Relationship: 'SELF',
          IsPrimaryContact: true,
          LoginEnabled: true
        }
      ]
    }, adminToken);
    const tenantChanged = changeTenantRes.status === 200 && changeTenantRes.body.success === true;
    recordTest(
      'T3-05',
      'Tenant Change Workflow Execution',
      'HTTP 200 with new active tenancy and closed previous tenancy',
      `HTTP ${changeTenantRes.status}, success: ${changeTenantRes.body?.success}`,
      tenantChanged,
      'Old tenancy closed and new tenancy established'
    );

    // Test 6: Old Tenant Login Revocation
    const oldResident = await db.find('Residents', { OccupancyID: createdOccId, Name: 'Manish Malhotra' });
    const oldUser = await db.find('Users', { Email: 'manish.m@example.com' });
    const oldLoginRevoked = oldResident[0]?.LoginEnabled === 'FALSE' && oldUser[0]?.Status === 'INACTIVE';
    recordTest(
      'T3-06',
      'Old Tenant Access Revocation & Account Deactivation',
      'Old resident LoginEnabled set to FALSE and linked user account set to INACTIVE',
      `Resident LoginEnabled: ${oldResident[0]?.LoginEnabled}; User Status: ${oldUser[0]?.Status}`,
      oldLoginRevoked,
      'Security: vacating tenants immediately lose portal access'
    );

    // Test 7: Strict Decoupling: Legal Ownership Untouched by Tenant Change
    const postChangeOwnersA201 = await ownershipService.getCurrentOwners('flat-a201');
    const ownersMatch = initialOwnersA201.length === postChangeOwnersA201.length &&
      initialOwnersA201.every((o, i) => o.OwnerID === postChangeOwnersA201[i].OwnerID && o.OwnershipShare === postChangeOwnersA201[i].OwnershipShare);
    recordTest(
      'T3-07',
      'Strict Decoupling: Legal Ownership Untouched by Tenant Change',
      'Legal owners and shares remain completely unchanged after changing tenants',
      `Initial owners: ${initialOwnersA201.length}; Current owners: ${postChangeOwnersA201.length}; Match: ${ownersMatch}`,
      ownersMatch,
      'CRITICAL: Ownership record was completely preserved through tenant change'
    );

    // Test 8: Vacate Flat Workflow Execution
    const vacateRes = await makeRequest('POST', '/api/flats/flat-a201/occupancy/vacate', {
      vacateDate: '2026-11-14',
      remarks: 'Tenant vacated early by mutual consent'
    }, adminToken);
    const vacateOk = vacateRes.status === 200 && vacateRes.body.success === true;
    const flatA201Vacated = await db.getById('Flats', 'flat-a201');
    const isVacant = flatA201Vacated && flatA201Vacated.OccupancyStatus === 'VACANT';
    recordTest(
      'T3-08',
      'Vacate Flat Workflow Execution',
      'HTTP 200, flat status set to VACANT and occupancy closed as VACATED',
      `HTTP ${vacateRes.status}, Flat OccupancyStatus: ${flatA201Vacated?.OccupancyStatus}`,
      vacateOk && isVacant,
      'Flat successfully marked VACANT'
    );

    // Test 9: Strict Decoupling: Legal Ownership Untouched by Flat Vacating
    const postVacateOwners = await ownershipService.getCurrentOwners('flat-a201');
    const ownersStillIntact = postVacateOwners.length === initialOwnersA201.length &&
      postVacateOwners[0]?.OwnerID === initialOwnersA201[0]?.OwnerID;
    recordTest(
      'T3-09',
      'Strict Decoupling: Legal Ownership Untouched by Vacating Flat',
      'Legal ownership remains active and unchanged when flat becomes vacant',
      `Post-vacate owners count: ${postVacateOwners.length}; OwnerID: ${postVacateOwners[0]?.OwnerID}`,
      ownersStillIntact,
      'CRITICAL: Ownership preserved when flat status changes to VACANT'
    );

    // Test 10: Rental Agreement Expiry Alerts Calculation
    // Create an occupancy with agreement ending in 15 days on Flat A-102
    await occupancyService.createOccupancy({
      flatId: 'flat-a102',
      occupancyType: 'TENANT',
      startDate: '2025-11-01',
      agreementStartDate: '2025-11-01',
      agreementEndDate: new Date(Date.now() + 15 * 24 * 60 * 60 * 1000).toISOString().split('T')[0], // 15 days from now
      occupants: [
        {
          Name: 'Expiring Tenant',
          Mobile: '+91 98200 99999',
          Email: 'expiring@example.com',
          Relationship: 'SELF',
          IsPrimaryContact: true
        }
      ]
    }, { UserID: 'usr_admin_001', Role: 'ADMIN' });

    const alertsRes = await makeRequest('GET', '/api/occupancies/expiring?days=90', null, adminToken);
    const alertData = alertsRes.body.data;
    const hasWithin30 = alertData?.within30?.length > 0;
    const summaryValid = alertData?.summary?.within30Count >= 1;

    recordTest(
      'T3-10',
      'Rental Agreement Expiry Alerts Calculation (30/60/90 Days)',
      'Returns categorized list with within30Count >= 1',
      `within30Count: ${alertData?.summary?.within30Count}, totalExpiring: ${alertData?.summary?.totalExpiring}`,
      hasWithin30 && summaryValid,
      'Agreement expiry calculation accurately categorizes upcoming expirations'
    );

    // Test 11: Occupancy History Timeline Retrieval
    const occTimelineRes = await makeRequest('GET', '/api/flats/flat-a201/occupancy', null, adminToken);
    const occTimeline = occTimelineRes.body.data;
    const hasHistory = occTimeline?.occupancyHistory?.length >= 2;
    recordTest(
      'T3-11',
      'Occupancy History Timeline API',
      'Returns historical closed and vacated occupancies with linked residents',
      `History count: ${occTimeline?.occupancyHistory?.length}`,
      hasHistory,
      'Full occupancy audit timeline preserved and accessible'
    );

    // Test 12: Role Security on Tenancy Modifications
    const residentChangeTenant = await makeRequest('POST', '/api/flats/flat-a201/occupancy/change-tenant', {
      vacateDate: '2026-12-01',
      newStartDate: '2026-12-02',
      newOccupants: [{ Name: 'Unauthorized', IsPrimaryContact: true }]
    }, residentToken);
    const residentBlocked = residentChangeTenant.status === 403 && residentChangeTenant.body.errorCode === 'FORBIDDEN';

    const guardVacate = await makeRequest('POST', '/api/flats/flat-a201/occupancy/vacate', {
      vacateDate: '2026-12-01'
    }, guardToken);
    const guardBlocked = guardVacate.status === 403 && guardVacate.body.errorCode === 'FORBIDDEN';

    recordTest(
      'T3-12',
      'Role Security: Guard & Resident Blocked from Tenancy Modifications',
      'HTTP 403 FORBIDDEN for both Resident and Guard',
      `Resident status: ${residentChangeTenant.status}; Guard status: ${guardVacate.status}`,
      residentBlocked && guardBlocked,
      'Strict server-side RBAC protects occupancy mutations from unauthorized roles'
    );

  } catch (err) {
    console.error('Phase 3 test execution error:', err);
  } finally {
    if (serverInstance) {
      serverInstance.close();
    }
  }

  // Print Summary Table
  console.log('\n========================================================');
  console.log('  TEST EXECUTION REGISTER - PHASE 3');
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
    console.log('PHASE 3 OCCUPANCY & RESIDENT MANAGEMENT: 100% VERIFIED & COMPLIANT.');
  } else {
    console.error('Some tests failed. Inspect testResults.');
  }

  return testResults;
}

if (require.main === module) {
  runTests();
}

module.exports = { runTests };
