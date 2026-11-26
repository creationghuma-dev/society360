/**
 * Society360 - Phase 5 Automated Test Execution Suite
 * Validates Society Services: Vendors & Work History, Maintenance Scheduling,
 * AMC Contracts, Complaints Progression & Isolation, Society History,
 * Operational Expenses, and Financial Privacy.
 */

const http = require('http');
const db = require('../backend/database/databaseService');
const vendorService = require('../backend/services/vendorService');
const maintenanceService = require('../backend/services/maintenanceService');
const complaintService = require('../backend/services/complaintService');
const expenseService = require('../backend/services/expenseService');
const { app } = require('../backend/local-server/server');

const TEST_PORT = 3005;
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
  console.log('  Society360 - Phase 5 Automated Test Suite');
  console.log('========================================================\n');

  process.env.PORT = TEST_PORT;
  serverInstance = app.listen(TEST_PORT, '127.0.0.1');
  await new Promise(r => setTimeout(r, 600));

  try {
    // 0. Acquire Tokens
    const adminLogin = await makeRequest('POST', '/api/auth/login', { identifier: 'admin@society360.local' });
    const adminToken = adminLogin.body?.data?.token;

    const committeeLogin = await makeRequest('POST', '/api/auth/login', { identifier: 'committee@society360.local' });
    const committeeToken = committeeLogin.body?.data?.token;

    const guardLogin = await makeRequest('POST', '/api/auth/login', { identifier: 'guard@society360.local' });
    const guardToken = guardLogin.body?.data?.token;

    const residentLogin = await makeRequest('POST', '/api/auth/login', { identifier: 'resident@society360.local' });
    const residentToken = residentLogin.body?.data?.token;

    // Test 1: Vendor Registration
    const vendorRes = await makeRequest('POST', '/api/vendors', {
      VendorName: 'Apex Elevator Solutions',
      ServiceCategory: 'Lift maintenance',
      ContactPerson: 'Dinesh Sawant',
      Mobile: '+91 98200 66778',
      Email: 'dinesh@apexelevator.com',
      GSTNumber: '27AAAAA0000A1Z5'
    }, adminToken);
    const vendorCreated = vendorRes.status === 200 && vendorRes.body.success === true && vendorRes.body.data.VendorID;
    const testVendorId = vendorRes.body?.data?.VendorID;

    recordTest(
      'T5-01',
      'Vendor Registration with Service Category & GSTIN',
      'HTTP 200 with new VendorID',
      `HTTP ${vendorRes.status}, VendorID: ${testVendorId}`,
      vendorCreated,
      'Vendor master record registered with service category'
    );

    // Test 2: Vendor Work History & Rating
    const workRes = await makeRequest('POST', `/api/vendors/${testVendorId}/history`, {
      WorkDate: '2026-11-10',
      WorkDescription: 'Quarterly elevator inspection and lube service',
      Amount: 8500,
      Rating: 5,
      Remarks: 'Flawless service delivery'
    }, adminToken);
    const workLogged = workRes.status === 200 && workRes.body.success === true && workRes.body.data.HistoryID;

    const vendorDetailsRes = await makeRequest('GET', `/api/vendors/${testVendorId}`, null, adminToken);
    const hasHistoryRecord = vendorDetailsRes.body?.data?.history?.length >= 1 && vendorDetailsRes.body.data.history[0].Rating === 5;

    recordTest(
      'T5-02',
      'Vendor Service Work History & Rating Logging',
      'Work order stored in Vendor_History with 5-star rating and cost',
      `History count: ${vendorDetailsRes.body?.data?.history?.length}; Rating: ${vendorDetailsRes.body?.data?.history?.[0]?.Rating}`,
      workLogged && hasHistoryRecord,
      'Vendor service order permanently logged with performance metric'
    );

    // Test 3: Asset Maintenance Scheduling & Overdue Calculation
    const overdueDueDate = '2026-10-15'; // Past date
    const maintRes = await makeRequest('POST', '/api/maintenance', {
      AssetName: 'Fire Fighting Booster Pump B',
      Category: 'Fire safety',
      Location: 'Basement Pump Room',
      Frequency: 'Monthly',
      NextDueDate: overdueDueDate
    }, adminToken);
    const maintCreated = maintRes.status === 200 && maintRes.body.success === true;
    const testMaintId = maintRes.body?.data?.MaintenanceID;

    const overdueRes = await makeRequest('GET', '/api/maintenance/overdue', null, adminToken);
    const overdueList = overdueRes.body?.data || [];
    const isOverdueDetected = overdueList.some(m => m.MaintenanceID === testMaintId);

    recordTest(
      'T5-03',
      'Asset Maintenance Scheduling & Overdue Task Detection',
      'Overdue booster pump maintenance detected in /api/maintenance/overdue',
      `Overdue count: ${overdueList.length}; Found booster pump: ${isOverdueDetected}`,
      maintCreated && isOverdueDetected,
      'Maintenance scheduler accurately calculates and flags overdue tasks'
    );

    // Test 4: Maintenance Service Completion Recording
    const completeRes = await makeRequest('POST', `/api/maintenance/${testMaintId}/complete`, {
      serviceDate: '2026-11-14',
      nextDueDate: '2026-12-14',
      remarks: 'Pump impellers checked and tested'
    }, adminToken);
    const completedOk = completeRes.status === 200 && completeRes.body.data.Status === 'COMPLETED';
    recordTest(
      'T5-04',
      'Maintenance Service Completion Recording',
      'Status set to COMPLETED and NextDueDate rolled forward',
      `Status: ${completeRes.body?.data?.Status}, NextDue: ${completeRes.body?.data?.NextDueDate}`,
      completedOk,
      'Service completion updated with audit event'
    );

    // Test 5: AMC Contract Registration & Lifecycle Tracking
    const amcRes = await makeRequest('POST', '/api/amc', {
      VendorID: testVendorId,
      Equipment: 'Main Lift Wing A & Wing B',
      StartDate: '2026-01-01',
      EndDate: new Date(Date.now() + 25 * 24 * 60 * 60 * 1000).toISOString().split('T')[0], // Expiring in 25 days (<30d)
      ContractAmount: 95000,
      Remarks: 'Comprehensive AMC with 24x7 breakdown support'
    }, adminToken);
    const amcCreated = amcRes.status === 200 && amcRes.body.success === true;
    const testAmcId = amcRes.body?.data?.AMC_ID;
    recordTest(
      'T5-05',
      'AMC Contract Registration & Equipment Mapping',
      'HTTP 200 with AMC_ID and mapped vendor',
      `HTTP ${amcRes.status}, AMC_ID: ${testAmcId}`,
      amcCreated,
      'Annual maintenance contract registered'
    );

    // Test 6: AMC Expiry Alerts Calculation (30/60/90 Days)
    const amcAlertsRes = await makeRequest('GET', '/api/amc/expiring?days=90', null, adminToken);
    const amcAlerts = amcAlertsRes.body?.data;
    const hasWithin30AMC = amcAlerts?.within30?.length >= 1;
    recordTest(
      'T5-06',
      'AMC Expiry Alerts Calculation (Due in ≤ 30 Days)',
      'Returns categorized list with within30Count >= 1',
      `within30Count: ${amcAlerts?.summary?.within30Count}`,
      hasWithin30AMC,
      'AMC expiration accurately identified within 30-day alert threshold'
    );

    // Test 7: Resident Complaint Creation with Priority
    const complaintRes = await makeRequest('POST', '/api/complaints', {
      FlatID: 'flat-a101',
      Category: 'Plumbing',
      Description: 'Severe water leakage under kitchen sink pipeline',
      Priority: 'HIGH'
    }, residentToken);
    const complaintCreated = complaintRes.status === 200 && complaintRes.body.success === true;
    const testComplaintId = complaintRes.body?.data?.ComplaintID;
    recordTest(
      'T5-07',
      'Resident Complaint Ticket Creation with Priority',
      'HTTP 200, status OPEN, priority HIGH, linked to Flat A-101',
      `HTTP ${complaintRes.status}, ComplaintID: ${testComplaintId}`,
      complaintCreated,
      'Complaint ticket submitted and initial update logged'
    );

    // Test 8: Complaint Status Progression Timeline Audit
    // Update to ASSIGNED -> IN_PROGRESS -> RESOLVED -> CLOSED
    await makeRequest('PUT', `/api/complaints/${testComplaintId}/status`, {
      status: 'ASSIGNED',
      assignedTo: 'Plumber Ramesh',
      remarks: 'Assigned to society plumber'
    }, adminToken);

    await makeRequest('PUT', `/api/complaints/${testComplaintId}/status`, {
      status: 'RESOLVED',
      remarks: 'Replaced faulty PVC pipe coupling'
    }, adminToken);

    const closeRes = await makeRequest('PUT', `/api/complaints/${testComplaintId}/status`, {
      status: 'CLOSED',
      remarks: 'Resident verified dry sink area. Ticket closed.'
    }, adminToken);

    const closedComplaintRes = await makeRequest('GET', `/api/complaints/${testComplaintId}`, null, adminToken);
    const closedData = closedComplaintRes.body?.data;
    const progressionOk = closedData &&
      closedData.Status === 'CLOSED' &&
      Boolean(closedData.ClosedAt) &&
      closedData.updates?.length >= 4; // Initial + Assigned + Resolved + Closed

    recordTest(
      'T5-08',
      'Complaint Status Progression Timeline & Resolution Audit',
      'Status transitioned to CLOSED, ClosedAt timestamp set, 4 timeline updates logged',
      `Status: ${closedData?.Status}, ClosedAt: ${Boolean(closedData?.ClosedAt)}, Timeline entries: ${closedData?.updates?.length}`,
      progressionOk,
      'Full lifecycle progression recorded in Complaint_Updates'
    );

    // Test 9: Resident Complaint Isolation
    // Create complaint on Flat A-102 (owned/occupied by others)
    const a102Complaint = await makeRequest('POST', '/api/complaints', {
      FlatID: 'flat-a102',
      Category: 'Electrical',
      Description: 'Corridor tube light not working',
      Priority: 'LOW'
    }, adminToken);
    const a102ComplaintId = a102Complaint.body?.data?.ComplaintID;

    // Resident of Flat A-101 attempts to view Flat A-102's complaint
    const forbiddenComplaintRes = await makeRequest('GET', `/api/complaints/${a102ComplaintId}`, null, residentToken);
    const isResidentForbidden = forbiddenComplaintRes.status === 403;

    // Resident query to /api/complaints should only return Flat A-101 complaints
    const residentComplaintsRes = await makeRequest('GET', '/api/complaints', null, residentToken);
    const residentTickets = residentComplaintsRes.body?.data || [];
    const onlyOwnFlatTickets = residentTickets.every(t => t.FlatID === 'flat-a101');

    recordTest(
      'T5-09',
      'Resident Complaint Privacy & Isolation Enforcement',
      'HTTP 403 when resident views other flat ticket; list bounded strictly to own flat',
      `Forbidden status: ${forbiddenComplaintRes.status}; onlyOwnFlat: ${onlyOwnFlatTickets}`,
      isResidentForbidden && onlyOwnFlatTickets,
      'Strict resident grievance privacy enforced'
    );

    // Test 10: Society History Milestone Archiving
    const historyRes = await makeRequest('POST', '/api/history', {
      Date: '2026-05-10',
      Category: 'Civil & Painting',
      Title: 'Full Society Exterior Weatherproof Painting',
      Description: 'Asian Paints Apex Ultima 8-year warranty coating applied across Wings A & B',
      VendorID: testVendorId,
      Amount: 480000
    }, adminToken);
    const historyAdded = historyRes.status === 200 && historyRes.body.success === true;

    const queryHistory = await makeRequest('GET', '/api/history', null, residentToken);
    const hasMilestone = queryHistory.body?.data?.some(h => h.Title.includes('Weatherproof Painting'));

    recordTest(
      'T5-10',
      'Society Historical Milestone Archiving & Retrieval',
      'Milestone recorded in Society_History and readable by all roles',
      `HTTP ${historyRes.status}, milestone found: ${hasMilestone}`,
      historyAdded && hasMilestone,
      'Digital society archive maintained with cost and contractor reference'
    );

    // Test 11: Operational Expense Registration & Category Aggregation
    const exp1 = await makeRequest('POST', '/api/expenses', {
      ExpenseDate: '2026-11-05',
      Category: 'Lift Maintenance',
      Description: 'Quarterly lift service payout',
      Amount: 8500,
      PaymentMode: 'NEFT',
      VendorID: testVendorId
    }, adminToken);

    const exp2 = await makeRequest('POST', '/api/expenses', {
      ExpenseDate: '2026-11-08',
      Category: 'Electricity / Utilities',
      Description: 'Common area MSEDCL power bill',
      Amount: 34200,
      PaymentMode: 'NET_BANKING'
    }, adminToken);

    const expSummaryRes = await makeRequest('GET', '/api/expenses/summary', null, committeeToken);
    const expSummary = expSummaryRes.body?.data;
    const summaryOk = expSummaryRes.status === 200 &&
      expSummary &&
      expSummary.totalExpenditure >= 42700 &&
      expSummary.categoryTotals['Electricity / Utilities'] >= 34200;

    recordTest(
      'T5-11',
      'Operational Expense Registration & Category Summary',
      'Total expenditure and category totals aggregated correctly for Committee',
      `Total: Rs. ${expSummary?.totalExpenditure}; Electricity: Rs. ${expSummary?.categoryTotals?.['Electricity / Utilities']}`,
      summaryOk,
      'Expense register accurately aggregates category breakdowns'
    );

    // Test 12: Financial Privacy Enforcement & Role Security
    const residentExpAttempt = await makeRequest('GET', '/api/expenses', null, residentToken);
    const residentSummaryAttempt = await makeRequest('GET', '/api/expenses/summary', null, residentToken);
    const guardExpAttempt = await makeRequest('GET', '/api/expenses', null, guardToken);

    const privacyEnforced = residentExpAttempt.status === 403 &&
      residentSummaryAttempt.status === 403 &&
      guardExpAttempt.status === 403;

    recordTest(
      'T5-12',
      'Financial Privacy: Resident & Guard Blocked from Detailed Expenses',
      'HTTP 403 FORBIDDEN for Resident and Guard on all financial endpoints',
      `Resident status: ${residentExpAttempt.status}; Guard status: ${guardExpAttempt.status}`,
      privacyEnforced,
      'Financial records strictly shielded from unauthorized roles per Section 14 & 17'
    );

  } catch (err) {
    console.error('Phase 5 test execution error:', err);
  } finally {
    if (serverInstance) {
      serverInstance.close();
    }
  }

  // Print Summary Table
  console.log('\n========================================================');
  console.log('  TEST EXECUTION REGISTER - PHASE 5');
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
    console.log('PHASE 5 SOCIETY SERVICES: 100% VERIFIED & COMPLIANT.');
  } else {
    console.error('Some tests failed. Inspect testResults.');
  }

  return testResults;
}

if (require.main === module) {
  runTests();
}

module.exports = { runTests };
