const fs = require('fs');
const path = require('path');

const srcDir = path.resolve(__dirname, '..', 'backend', 'apps-script');
const files = [
  'Config.gs',
  'DatabaseService.gs',
  'InitDatabase.gs',
  'Code.gs',
  'SocietyServices.gs',
  'OwnerService.gs',
  'VisitorService.gs',
  'BackupService.gs'
];

let bundle = `/**
 * ============================================================================
 * SOCIETY360 - UNIFIED GOOGLE APPS SCRIPT BACKEND BUNDLE
 * ============================================================================
 * INSTRUCTIONS:
 * 1. Go to https://script.google.com and click "New project"
 * 2. Delete everything inside the editor (Code.gs)
 * 3. Paste this ENTIRE file into the editor and click Save (Ctrl + S)
 * 4. From the function dropdown at the top, select "initializeSocietySystem" and click "Run"
 *    (Google will ask for one-time permission to create the database in your Google Drive)
 * 5. Click "Deploy" (top right) > "New deployment" > Gear icon ⚙️ > "Web app"
 *    - Execute as: Me
 *    - Who has access: Anyone
 *    - Click "Deploy"
 * 6. Copy your Web App URL and paste it into frontend/js/config.js
 * ============================================================================
 */

`;

files.forEach(f => {
  const p = path.join(srcDir, f);
  if (fs.existsSync(p)) {
    bundle += `\n// ============================================================================\n`;
    bundle += `// SECTION: ${f}\n`;
    bundle += `// ============================================================================\n\n`;
    bundle += fs.readFileSync(p, 'utf8') + '\n';
  }
});

const outPath = path.join(srcDir, 'ALL_IN_ONE_GOOGLE_APPS_SCRIPT.gs');
fs.writeFileSync(outPath, bundle, 'utf8');

const vm = require('vm');
try {
  new vm.Script(bundle);
  console.log('Unified bundle created and verified valid syntax:', outPath, `(${bundle.length} bytes)`);
} catch (err) {
  console.error('Syntax error in unified bundle:', err.message);
}
