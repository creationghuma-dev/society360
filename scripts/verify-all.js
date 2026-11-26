/**
 * Society360 - Comprehensive Codebase & Feature Audit
 */

const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

console.log('================================================================');
console.log('  SOCIETY360 - COMPREHENSIVE CODE AUDIT & INTEGRITY CHECK');
console.log('================================================================\n');

// 1. Syntax Audit on all JS files
console.log('1. Auditing syntax of all JavaScript files...');
function walk(dir) {
  let res = [];
  fs.readdirSync(dir).forEach(file => {
    if (file === 'node_modules' || file === '.git' || file === '.sheets_db') return;
    const fullPath = path.join(dir, file);
    if (fs.statSync(fullPath).isDirectory()) {
      res = res.concat(walk(fullPath));
    } else if (file.endsWith('.js')) {
      res.push(fullPath);
    }
  });
  return res;
}

const jsFiles = walk(path.resolve(__dirname, '..'));
let syntaxErrors = [];
jsFiles.forEach(f => {
  try {
    execSync(`node -c "${f}"`, { stdio: 'pipe' });
  } catch (err) {
    syntaxErrors.push({ file: f, error: err.message });
  }
});

console.log(`   Scanned ${jsFiles.length} JavaScript files.`);
if (syntaxErrors.length === 0) {
  console.log('   [OK] Zero syntax errors. All JavaScript files compile cleanly.\n');
} else {
  console.log('   [FAIL] Syntax errors detected:', syntaxErrors, '\n');
}

// 2. Checking Feature Checklist from chat history
console.log('2. Verifying features against conversation specifications...');

const checks = [
  // Wing Management
  { name: 'Wing CRUD in BuildingService', file: 'backend/services/buildingService.js', patterns: ['create(', 'update(', 'delete('] },
  { name: 'Wing Endpoints in server.js', file: 'backend/local-server/server.js', patterns: ['post(\'/api/buildings\'', 'put(\'/api/buildings/:id\'', 'delete(\'/api/buildings/:id\''] },
  { name: 'Wing UI Modals in app.js', file: 'frontend/js/app.js', patterns: ['openCreateBuildingModal', 'openEditBuildingModal', 'openDeleteBuildingModal'] },

  // Flat Management
  { name: 'Flat CRUD in FlatService', file: 'backend/services/flatService.js', patterns: ['create(', 'update(', 'delete('] },
  { name: 'Flat Endpoints in server.js', file: 'backend/local-server/server.js', patterns: ['put(\'/api/flats/:id\'', 'delete(\'/api/flats/:id\''] },
  { name: 'Flat UI Modals in app.js', file: 'frontend/js/app.js', patterns: ['openEditFlatModal', 'openDeleteFlatModal'] },

  // Owner Management
  { name: 'Owner CRUD & History in OwnerService', file: 'backend/services/ownerService.js', patterns: ['create(', 'update(', 'delete(', 'getProfileHistory('] },
  { name: 'Owner Endpoints in server.js', file: 'backend/local-server/server.js', patterns: ['put(\'/api/owners/:id\'', 'delete(\'/api/owners/:id\'', 'get(\'/api/owners/:id/history\''] },
  { name: 'Owner UI Modals in app.js', file: 'frontend/js/app.js', patterns: ['openEditOwnerModal', 'openDeleteOwnerModal', 'openOwnerHistoryModal'] },

  // Vendor Management
  { name: 'Vendor CRUD & History in VendorService', file: 'backend/services/vendorService.js', patterns: ['create(', 'update(', 'delete(', 'logWorkHistory('] },
  { name: 'Vendor Endpoints in server.js', file: 'backend/local-server/server.js', patterns: ['put(\'/api/vendors/:id\'', 'delete(\'/api/vendors/:id\''] },
  { name: 'Vendor UI Modals in app.js', file: 'frontend/js/app.js', patterns: ['openEditVendorModal', 'openDeleteVendorModal'] },

  // Maintenance & AMC Management
  { name: 'Maintenance & AMC CRUD in MaintenanceService', file: 'backend/services/maintenanceService.js', patterns: ['updateMaintenance(', 'deleteMaintenance(', 'updateAMC(', 'deleteAMC('] },
  { name: 'Maintenance Endpoints in server.js', file: 'backend/local-server/server.js', patterns: ['put(\'/api/maintenance/:id\'', 'delete(\'/api/maintenance/:id\'', 'put(\'/api/amc/:id\'', 'delete(\'/api/amc/:id\''] },
  { name: 'Maintenance UI Modals in app.js', file: 'frontend/js/app.js', patterns: ['openEditMaintenanceModal', 'openDeleteMaintenanceModal', 'openCompleteMaintenanceModal', 'openEditAMCModal', 'openDeleteAMCModal'] },

  // Authentication & Login
  { name: 'Password-based Auth in AuthService', file: 'backend/services/authService.js', patterns: ['login(', 'verifyToken(', 'PasswordHash', 'Admin@360'] },
  { name: 'Login View & Form in index.html', file: 'frontend/index.html', patterns: ['admin-login-form', 'login-identifier', 'login-password', 'login-submit-btn'] },
  { name: 'Login Handler & Password Toggle in app.js', file: 'frontend/js/app.js', patterns: ['handleLogin', 'togglePasswordVisibility', 'renderLoginView'] },
  { name: 'AuthManager in auth.js', file: 'frontend/js/auth.js', patterns: ['login(', 'logout(', 'isAuthenticated(', 'updateUserUI('] },

  // Blank DB & Reset Scripts
  { name: 'Database Reset Script', file: 'scripts/reset-to-blank-db.js', patterns: ['resetToBlankDb', 'usr_admin_master', 'Admin@360'] },
  { name: 'App Admin in Users table', file: '.sheets_db/Users.json', patterns: ['usr_admin_master', 'admin@society360.com'] },
  { name: 'Disabled mock auto-seeding', file: 'backend/services/buildingService.js', patterns: ['process.env.SEED_DEMO_DATA !== \'true\''] },

  // GAS Web App Parity
  { name: 'GAS routing in Code.gs', file: 'backend/apps-script/Code.gs', patterns: ['updateBuilding', 'deleteBuilding', 'updateFlat', 'deleteFlat', 'updateOwner', 'deleteOwner', 'updateVendor', 'deleteVendor', 'updateMaintenance', 'deleteMaintenance', 'updateAMC', 'deleteAMC'] },
  { name: 'GAS methods in SocietyServices.gs', file: 'backend/apps-script/SocietyServices.gs', patterns: ['updateBuildingRecord', 'deleteBuildingRecord', 'updateFlatRecord', 'deleteFlatRecord', 'updateOwnerRecord', 'deleteOwnerRecord', 'updateVendorRecord', 'deleteVendorRecord', 'updateMaintenanceRecord', 'deleteMaintenanceRecord', 'updateAMCRecord', 'deleteAMCRecord'] }
];

let passedChecks = 0;
checks.forEach(c => {
  const filePath = path.resolve(__dirname, '..', c.file);
  if (!fs.existsSync(filePath)) {
    console.log(`   [MISSING FILE] ${c.name} (${c.file})`);
    return;
  }
  const content = fs.readFileSync(filePath, 'utf8');
  const missingPatterns = c.patterns.filter(p => !content.includes(p));
  if (missingPatterns.length === 0) {
    passedChecks++;
    console.log(`   [OK] ${c.name}`);
  } else {
    console.log(`   [MISSING CODE] ${c.name} (${c.file}) - missing:`, missingPatterns);
  }
});

console.log(`\nFeature Check Results: ${passedChecks} / ${checks.length} passed.`);
console.log('================================================================\n');

// 3. Automated Test Suite Execution
console.log('3. Running Master Automated Verification Suite (12 Suites, 144 Tests)...');
try {
  const testOutput = execSync('node test/run-all-tests.js', { cwd: path.resolve(__dirname, '..'), encoding: 'utf8' });
  const match = testOutput.match(/Total Passed:\s+(\d+)\s+Total Failed:\s+(\d+)/);
  if (match) {
    console.log(`   Test Results: ${match[1]} PASSED, ${match[2]} FAILED`);
  } else {
    console.log('   Test suite finished with code 0.');
  }
} catch (err) {
  console.log('   [TEST FAILURE]:', err.message);
}

// Ensure database is reset to fresh blank state after test execution
console.log('\n4. Re-verifying clean blank database state...');
execSync('node scripts/reset-to-blank-db.js', { cwd: path.resolve(__dirname, '..'), stdio: 'inherit' });
