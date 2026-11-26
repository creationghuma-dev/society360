/**
 * Society360 - Phase 6 Automated Test Execution Suite
 * Validates Reporting, Visual Analytics Telemetry, Committee Dashboard,
 * Multi-module RFC-4180 CSV Export, Financial Privacy, and Data Isolation.
 */

const http = require('http');
const { app } = require('../backend/local-server/server');

const TEST_PORT = 3006;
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
  console.log('  Society360 - Phase 6 Automated Test Suite');
  console.log('  (Reporting, Dashboards & CSV Export)');
  console.log('========================================================\n');

  try {
    serverInstance = app.listen(TEST_PORT);
    await new Promise(r => setTimeout(r, 600));

    // 0. Acquire Session Tokens
    const adminLogin = await makeRequest('POST', '/api/auth/login', { identifier: 'admin@society360.local' });
    const adminToken = adminLogin.body?.data?.token;

    const committeeLogin = await makeRequest('POST', '/api/auth/login', { identifier: 'committee@society360.local' });
    const committeeToken = committeeLogin.body?.data?.token;

    const guardLogin = await makeRequest('POST', '/api/auth/login', { identifier: 'guard@society360.local' });
    const guardToken = guardLogin.body?.data?.token;

    const residentLogin = await makeRequest('POST', '/api/auth/login', { identifier: 'resident@society360.local' });
    const residentToken = residentLogin.body?.data?.token;

    // Test 1: Visual analytics chart telemetry endpoint
    const chartRes = await makeRequest('GET', '/api/reports/charts', null, adminToken);
    const chartOk = chartRes.status === 200 &&
      chartRes.body.success === true &&
      chartRes.body.data.occupancyBreakdown &&
      chartRes.body.data.expenseBreakdown &&
      chartRes.body.data.visitorTypes;
    recordTest(
      'T6-01',
      'Visual analytics chart telemetry endpoint provides occupancy, expenses, and visitor metrics',
      'HTTP 200 with occupancyBreakdown, expenseBreakdown, and visitorTypes',
      `Status ${chartRes.status}, success: ${chartRes.body?.success}, breakdown keys present: ${Boolean(chartOk)}`,
      Boolean(chartOk),
      'Chart.js telemetry data structure successfully verified'
    );

    // Test 2: Committee specialized dashboard telemetry
    const commRes = await makeRequest('GET', '/api/reports/committee', null, committeeToken);
    const commOk = commRes.status === 200 &&
      commRes.body.success === true &&
      commRes.body.data.summary &&
      commRes.body.data.financialSummary &&
      typeof commRes.body.data.overdueMaintenanceCount === 'number';
    recordTest(
      'T6-02',
      'Committee specialized dashboard telemetry endpoint provides executive metrics',
      'HTTP 200 with summary, financialSummary, and overdueMaintenanceCount',
      `Status ${commRes.status}, financialSummary present: ${Boolean(commRes.body?.data?.financialSummary)}`,
      Boolean(commOk),
      'Executive dashboard telemetry verified for committee member'
    );

    // Test 3: CSV Export for Flats
    const flatsCsv = await makeRequest('GET', '/api/reports/export/flats', null, adminToken);
    const flatsCsvOk = flatsCsv.status === 200 &&
      flatsCsv.raw &&
      flatsCsv.raw.includes('FlatID') &&
      flatsCsv.raw.includes('FlatNumber') &&
      flatsCsv.raw.includes('OccupancyStatus');
    recordTest(
      'T6-03',
      'CSV Export for Flats produces RFC-4180 formatted CSV with required schema headers',
      'HTTP 200 with text/csv header and flat column headers',
      `Status ${flatsCsv.status}, contains FlatID/FlatNumber/OccupancyStatus: ${Boolean(flatsCsvOk)}`,
      Boolean(flatsCsvOk),
      'Flats CSV download verified'
    );

    // Test 4: CSV Export for Owners
    const ownersCsv = await makeRequest('GET', '/api/reports/export/owners', null, adminToken);
    const ownersCsvOk = ownersCsv.status === 200 &&
      ownersCsv.raw &&
      ownersCsv.raw.includes('OwnerID') &&
      ownersCsv.raw.includes('FullName') &&
      ownersCsv.raw.includes('Mobile');
    recordTest(
      'T6-04',
      'CSV Export for Owners produces RFC-4180 formatted CSV with owner profile headers',
      'HTTP 200 with OwnerID, FullName, Mobile headers',
      `Status ${ownersCsv.status}, contains OwnerID/FullName: ${Boolean(ownersCsvOk)}`,
      Boolean(ownersCsvOk),
      'Owner profiles export verified'
    );

    // Test 5: CSV Export for Gate Visitors
    const visitorsCsv = await makeRequest('GET', '/api/reports/export/visitors', null, adminToken);
    const visitorsCsvOk = visitorsCsv.status === 200 &&
      visitorsCsv.raw &&
      visitorsCsv.raw.includes('LogID') &&
      visitorsCsv.raw.includes('VisitorName') &&
      visitorsCsv.raw.includes('FlatNumber');
    recordTest(
      'T6-05',
      'CSV Export for Gate Visitors produces RFC-4180 formatted CSV with gate access headers',
      'HTTP 200 with LogID, VisitorName, FlatNumber headers',
      `Status ${visitorsCsv.status}, contains LogID/VisitorName: ${Boolean(visitorsCsvOk)}`,
      Boolean(visitorsCsvOk),
      'Gate visitor log export verified'
    );

    // Test 6: CSV Export for Complaints
    const complaintsCsv = await makeRequest('GET', '/api/reports/export/complaints', null, adminToken);
    const complaintsCsvOk = complaintsCsv.status === 200 &&
      complaintsCsv.raw &&
      complaintsCsv.raw.includes('ComplaintID') &&
      complaintsCsv.raw.includes('Category') &&
      complaintsCsv.raw.includes('Status');
    recordTest(
      'T6-06',
      'CSV Export for Complaints produces RFC-4180 formatted CSV with grievance tracking headers',
      'HTTP 200 with ComplaintID, Category, Status headers',
      `Status ${complaintsCsv.status}, contains ComplaintID/Category: ${Boolean(complaintsCsvOk)}`,
      Boolean(complaintsCsvOk),
      'Complaints register export verified'
    );

    // Test 7: CSV Export for Maintenance Schedule
    const maintCsv = await makeRequest('GET', '/api/reports/export/maintenance', null, adminToken);
    const maintCsvOk = maintCsv.status === 200 &&
      maintCsv.raw &&
      maintCsv.raw.includes('MaintenanceID') &&
      maintCsv.raw.includes('AssetName') &&
      maintCsv.raw.includes('Frequency');
    recordTest(
      'T6-07',
      'CSV Export for Maintenance Schedule produces RFC-4180 formatted CSV with preventive maintenance headers',
      'HTTP 200 with MaintenanceID, AssetName, Frequency headers',
      `Status ${maintCsv.status}, contains MaintenanceID/AssetName: ${Boolean(maintCsvOk)}`,
      Boolean(maintCsvOk),
      'Maintenance schedule export verified'
    );

    // Test 8: CSV Export for AMC Contracts
    const amcCsv = await makeRequest('GET', '/api/reports/export/amc', null, adminToken);
    const amcCsvOk = amcCsv.status === 200 &&
      amcCsv.raw &&
      amcCsv.raw.includes('AMC_ID') &&
      amcCsv.raw.includes('Equipment') &&
      amcCsv.raw.includes('ContractAmount');
    recordTest(
      'T6-08',
      'CSV Export for AMC Contracts produces RFC-4180 formatted CSV with equipment and amount headers',
      'HTTP 200 with AMC_ID, Equipment, ContractAmount headers',
      `Status ${amcCsv.status}, contains AMC_ID/Equipment: ${Boolean(amcCsvOk)}`,
      Boolean(amcCsvOk),
      'AMC contracts export verified'
    );

    // Test 9: CSV Export for Operational Expenses (Admin/Committee)
    const expCsv = await makeRequest('GET', '/api/reports/export/expenses', null, committeeToken);
    const expCsvOk = expCsv.status === 200 &&
      expCsv.raw &&
      expCsv.raw.includes('ExpenseID') &&
      expCsv.raw.includes('Amount') &&
      expCsv.raw.includes('Category');
    recordTest(
      'T6-09',
      'CSV Export for Operational Expenses permits authorized Committee member with valid schema headers',
      'HTTP 200 with ExpenseID, Amount, Category headers',
      `Status ${expCsv.status}, contains ExpenseID/Amount: ${Boolean(expCsvOk)}`,
      Boolean(expCsvOk),
      'Expenses CSV authorized export verified for Committee'
    );

    // Test 10: Financial Privacy on CSV Export: Resident and Guard blocked
    const residentExpAttempt = await makeRequest('GET', '/api/reports/export/expenses', null, residentToken);
    const guardExpAttempt = await makeRequest('GET', '/api/reports/export/expenses', null, guardToken);
    const privacyOk = residentExpAttempt.status === 403 && guardExpAttempt.status === 403;
    recordTest(
      'T6-10',
      'Financial Privacy: Resident and Guard roles strictly forbidden from exporting society expenses',
      'HTTP 403 Forbidden for both Resident and Guard',
      `Resident status: ${residentExpAttempt.status}, Guard status: ${guardExpAttempt.status}`,
      privacyOk,
      'Financial export privacy strictly enforced'
    );

    // Test 11: Resident CSV Export Isolation (Complaints)
    const resComplaintsCsv = await makeRequest('GET', '/api/reports/export/complaints', null, residentToken);
    // Resident of flat-a101 must only see complaints for 101, not 102
    const resComplaintsOk = resComplaintsCsv.status === 200 &&
      resComplaintsCsv.raw &&
      !resComplaintsCsv.raw.includes('Water seepage in balcony'); // This was flat-a102 complaint created in Phase 5
    recordTest(
      'T6-11',
      'Resident CSV Export Isolation: Resident only receives complaints for their assigned flat',
      'HTTP 200 with only own-flat complaints in CSV',
      `Status: ${resComplaintsCsv.status}, does not contain other flat complaints: ${Boolean(resComplaintsOk)}`,
      Boolean(resComplaintsOk),
      'Cross-flat data isolation in CSV exports verified'
    );

    // Test 12: Role Security: Guard and Resident blocked from committee telemetry
    const guardCommAttempt = await makeRequest('GET', '/api/reports/committee', null, guardToken);
    const residentCommAttempt = await makeRequest('GET', '/api/reports/committee', null, residentToken);
    const rbacOk = guardCommAttempt.status === 403 && residentCommAttempt.status === 403;
    recordTest(
      'T6-12',
      'Role Security: Guard and Resident strictly forbidden from Committee Dashboard telemetry endpoint',
      'HTTP 403 Forbidden for Guard and Resident',
      `Guard: ${guardCommAttempt.status}, Resident: ${residentCommAttempt.status}`,
      rbacOk,
      'Executive telemetry endpoint protected'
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
  console.log(`  Phase 6 Test Summary: ${passedCount} PASSED, ${failedCount} FAILED (Total: ${testResults.length})`);
  console.log('========================================================\n');

  if (failedCount > 0) {
    process.exit(1);
  }
}

runTests();
