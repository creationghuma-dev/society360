/**
 * Society360 - Vendor & Contractor Management Automated Test Suite
 * Validates registering vendors, updating vendor details, service work history,
 * anti-data loss deletion barrier (preventing deletion of vendors with active AMCs),
 * and strict Admin-only RBAC protection.
 */

const http = require('http');
const { app } = require('../backend/local-server/server');
const db = require('../backend/database/databaseService');

const TEST_PORT = 3011;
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
  console.log('  Society360 - Vendor & Contractor Management Test Suite');
  console.log('  (Edit, Delete & Work History with Anti-Data Loss Protection)');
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

    let testVendorId = null;

    // Test 1: RBAC - Guard / Resident cannot register a vendor
    const guardCreate = await makeRequest('POST', '/api/vendors', {
      VendorName: 'Unauthorized Contractor',
      Mobile: '+91 98200 11223'
    }, guardToken);
    recordTest(
      'T-VEN-01',
      'Security Guard or Resident cannot register a vendor (RBAC 403 Forbidden)',
      'HTTP 403 Forbidden',
      `HTTP ${guardCreate.status} - ${guardCreate.body?.message || ''}`,
      guardCreate.status === 403
    );

    // Test 2: RBAC - Committee member cannot register a vendor
    const commCreate = await makeRequest('POST', '/api/vendors', {
      VendorName: 'Committee Created Contractor',
      Mobile: '+91 98200 22334'
    }, committeeToken);
    recordTest(
      'T-VEN-02',
      'Committee Member cannot register a vendor (RBAC 403 Forbidden)',
      'HTTP 403 Forbidden',
      `HTTP ${commCreate.status} - ${commCreate.body?.message || ''}`,
      commCreate.status === 403
    );

    // Test 3: Society Admin can successfully register a new vendor
    const createRes = await makeRequest('POST', '/api/vendors', {
      VendorName: 'Shree Ganesh Water Solutions',
      ServiceCategory: 'Water supply',
      ContactPerson: 'Rameshwar Patil',
      Mobile: '+91 98200 77889',
      AlternateMobile: '+91 98200 77890',
      Email: 'rameshwar@ganeshwatersolutions.com',
      Address: 'Plot 42, MIDC Turbhe, Navi Mumbai',
      GSTNumber: '27AABCS1234F1Z8'
    }, adminToken);
    const createOk = createRes.status === 200 &&
      createRes.body.success === true &&
      createRes.body.data?.VendorName === 'Shree Ganesh Water Solutions';
    testVendorId = createRes.body?.data?.VendorID;

    recordTest(
      'T-VEN-03',
      'Society Admin registers a new authorized contractor profile with full business contact details',
      'HTTP 200 with new VendorID and VendorName "Shree Ganesh Water Solutions"',
      `HTTP ${createRes.status} - ID: ${testVendorId}, Name: ${createRes.body?.data?.VendorName}`,
      createOk
    );

    // Test 4: Validation rejects vendor registration if required fields are missing or invalid
    const invalidCreate = await makeRequest('POST', '/api/vendors', {
      VendorName: 'Incomplete Vendor',
      Mobile: 'not-a-number'
    }, adminToken);
    recordTest(
      'T-VEN-04',
      'Validation rejects vendor registration with invalid or missing mobile number',
      'HTTP 400 VALIDATION_ERROR',
      `HTTP ${invalidCreate.status} - ${invalidCreate.body?.message || ''}`,
      invalidCreate.status === 400
    );

    // Test 5: RBAC - Resident/Guard cannot update vendor details
    const unauthUpdate = await makeRequest('PUT', `/api/vendors/${testVendorId}`, {
      VendorName: 'Hacked Vendor Name'
    }, residentToken);
    recordTest(
      'T-VEN-05',
      'Resident cannot update vendor details (RBAC 403 Forbidden)',
      'HTTP 403 Forbidden',
      `HTTP ${unauthUpdate.status} - ${unauthUpdate.body?.message || ''}`,
      unauthUpdate.status === 403
    );

    // Test 6: Society Admin successfully updates vendor details
    const updateRes = await makeRequest('PUT', `/api/vendors/${testVendorId}`, {
      VendorName: 'Shree Ganesh Hydro-Tech & Water Solutions',
      ServiceCategory: 'Water supply',
      ContactPerson: 'Rameshwar Patil (Proprietor)',
      Mobile: '+91 98200 77889',
      AlternateMobile: '+91 98200 99999',
      Email: 'info@ganeshhydrotech.com',
      Address: 'Plot 42, Sector 19, MIDC Turbhe, Navi Mumbai 400705',
      GSTNumber: '27AABCS1234F1Z9',
      Status: 'ACTIVE'
    }, adminToken);
    const updateOk = updateRes.status === 200 &&
      updateRes.body.success === true &&
      updateRes.body.data?.VendorName === 'Shree Ganesh Hydro-Tech & Water Solutions' &&
      updateRes.body.data?.AlternateMobile === '+91 98200 99999';
    recordTest(
      'T-VEN-06',
      'Society Admin updates vendor business name, contact person, alternate mobile, and GSTIN',
      'HTTP 200 with updated fields reflected in response',
      `HTTP ${updateRes.status} - Name: ${updateRes.body?.data?.VendorName}, AltMobile: ${updateRes.body?.data?.AlternateMobile}`,
      updateOk
    );

    // Test 7: Society Admin logs completed service work history
    const workRes = await makeRequest('POST', `/api/vendors/${testVendorId}/history`, {
      WorkDate: '2026-11-10',
      WorkDescription: 'Hydro-pneumatic booster pump maintenance and pressure tank testing',
      Amount: 8500,
      Rating: 5,
      Remarks: 'Excellent responsiveness and on-time service delivery'
    }, adminToken);
    const detailsRes = await makeRequest('GET', `/api/vendors/${testVendorId}`, null, adminToken);
    const historyList = detailsRes.body?.data?.history || [];
    const hasWorkEntry = historyList.some(h => h.WorkDescription.includes('pressure tank testing') && h.Amount === 8500);
    const workOk = workRes.status === 200 && workRes.body.success === true && hasWorkEntry;
    recordTest(
      'T-VEN-07',
      'Society Admin logs service work history with job description, amount and 5-star rating',
      'HTTP 200 with work history reflected in vendor profile details',
      `Work log status: ${workRes.status}, history count: ${historyList.length}, entry recorded: ${hasWorkEntry}`,
      workOk
    );

    // Test 8: RBAC - Guard / Resident cannot delete a vendor
    const unauthDelete = await makeRequest('DELETE', `/api/vendors/${testVendorId}`, null, guardToken);
    recordTest(
      'T-VEN-08',
      'Security Guard cannot delete a vendor profile (RBAC 403 Forbidden)',
      'HTTP 403 Forbidden',
      `HTTP ${unauthDelete.status} - ${unauthDelete.body?.message || ''}`,
      unauthDelete.status === 403
    );

    // Test 9: Anti-Data Loss Protection Barrier blocks deleting a vendor with active AMC contracts
    const allAmcs = await db.getAll('AMC_Records');
    const activeAmc = allAmcs.find(a => a.RenewalStatus === 'ACTIVE' || a.Status === 'ACTIVE');
    if (!activeAmc) throw new Error('No active AMC record found to test vendor deletion barrier');
    const amcVendorId = activeAmc.VendorID;
    const amcVendor = await db.getById('Vendors', amcVendorId);
    const expectedVendorName = amcVendor ? amcVendor.VendorName : 'Apex Elevator Solutions';

    const blockDeleteRes = await makeRequest('DELETE', `/api/vendors/${amcVendorId}`, null, adminToken);
    const blockDeleteOk = blockDeleteRes.status === 400 &&
      blockDeleteRes.body.success === false &&
      blockDeleteRes.body.message.includes('Cannot delete Vendor') &&
      blockDeleteRes.body.message.includes('active AMC contract');
    recordTest(
      'T-VEN-09',
      'Anti-data loss barrier strictly blocks deletion of vendor associated with active AMC contracts',
      'HTTP 400 error indicating active AMC contract association',
      `HTTP ${blockDeleteRes.status} - ${blockDeleteRes.body?.message || ''}`,
      blockDeleteOk
    );

    // Test 10: Verification that AMC records and maintenance tasks remain intact after blocked deletion attempt
    const amcCheckRes = await makeRequest('GET', '/api/amc', null, adminToken);
    const amcList = amcCheckRes.body?.data || [];
    const amcStillPresent = amcList.some(a => a.AMC_ID === activeAmc.AMC_ID);
    const amcIntactOk = amcCheckRes.status === 200 && amcStillPresent;
    recordTest(
      'T-VEN-10',
      'Active AMC contracts and society equipment records remain protected after blocked deletion attempt',
      'Active AMC record preserved in AMC_Records table',
      `AMCs count: ${amcList.length}, target AMC preserved: ${amcStillPresent}`,
      amcIntactOk
    );

    // Test 11: Society Admin can cleanly delete an unassigned vendor without active contracts
    const deleteRes = await makeRequest('DELETE', `/api/vendors/${testVendorId}`, null, adminToken);
    const getDeletedRes = await makeRequest('GET', `/api/vendors/${testVendorId}`, null, adminToken);
    const deleteOk = deleteRes.status === 200 &&
      deleteRes.body.success === true &&
      getDeletedRes.status === 404;
    recordTest(
      'T-VEN-11',
      'Society Admin cleanly deletes an unassigned contractor without active contracts or tasks',
      'HTTP 200 deletion followed by HTTP 404 Not Found on subsequent lookup',
      `Delete status: ${deleteRes.status}, Subsequent fetch status: ${getDeletedRes.status}`,
      deleteOk
    );

    // Test 12: Audit trail records UPDATE_VENDOR and DELETE_VENDOR in Audit_Log
    const allAuditLogs = await db.getAll('Audit_Log');
    const hasUpdateAudit = allAuditLogs.some(l => l.Action === 'UPDATE_VENDOR' && l.RecordID === testVendorId);
    const hasDeleteAudit = allAuditLogs.some(l => l.Action === 'DELETE_VENDOR' && l.RecordID === testVendorId);
    const auditOk = hasUpdateAudit && hasDeleteAudit;
    recordTest(
      'T-VEN-12',
      'Audit_Log worksheet records UPDATE_VENDOR and DELETE_VENDOR actions with Admin UserID',
      'Both UPDATE_VENDOR and DELETE_VENDOR entries present in Audit_Log',
      `UPDATE_VENDOR logged: ${hasUpdateAudit}, DELETE_VENDOR logged: ${hasDeleteAudit}`,
      auditOk
    );

  } catch (err) {
    console.error('Test execution failed with error:', err);
    recordTest('T-VEN-ERR', 'Unexpected test execution exception', 'No exception', err.message, false);
  } finally {
    if (serverInstance) {
      serverInstance.close();
    }
  }

  // Summary
  const passedCount = testResults.filter(t => t.Status === 'PASSED').length;
  const failedCount = testResults.filter(t => t.Status === 'FAILED').length;

  console.log('\n========================================================');
  console.log(`  Vendor Management Test Summary: ${passedCount} PASSED, ${failedCount} FAILED (Total: ${testResults.length})`);
  console.log('========================================================\n');

  if (failedCount > 0) {
    process.exit(1);
  }
}

runTests();
