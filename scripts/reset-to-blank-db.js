/**
 * Society360 - Complete Blank Database Reset Script
 * Wipes all 27 worksheets to a fresh, blank slate.
 * Seeds ONLY the single Master App Admin user account and fresh society config.
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const db = require('../backend/database/databaseService');

async function resetToBlankDb() {
  console.log('========================================================');
  console.log('  Society360 - Database Reset to Fresh Blank State');
  console.log('========================================================');

  // 1. Force initialize all 27 tables with blank rows
  console.log('1. Wiping and initializing 27 worksheets...');
  db.initDatabase(true);

  // 2. Seed Clean Society Configuration
  console.log('2. Initializing Society Configuration...');
  const defaultSociety = {
    SocietyID: 'soc-001',
    SocietyName: 'My Housing Society',
    Address: 'Main Gate, Residential Complex',
    City: 'City',
    State: 'State',
    PINCode: '400001',
    Contact: '+91 99999 00000',
    Email: 'admin@society360.com',
    LogoFileID: '',
    TimeZone: 'Asia/Kolkata'
  };
  await db.insert('Society_Config', defaultSociety, 'SYSTEM');

  // 3. Seed Master App Admin Account ONLY
  console.log('3. Initializing Master App Admin Account...');
  const adminPassword = 'Admin@360';
  const passwordHash = crypto.createHash('sha256').update(adminPassword).digest('hex');

  const masterAdmin = {
    UserID: 'usr_admin_master',
    FirebaseUID: 'admin-uid',
    Username: 'admin',
    Name: 'Society Administrator',
    Email: 'admin@society360.com',
    Mobile: '+91 99999 00000',
    Role: 'ADMIN',
    ProfileType: 'ADMIN',
    ProfileID: 'admin-001',
    FlatID: '',
    OccupancyID: '',
    Status: 'ACTIVE',
    PasswordHash: passwordHash,
    CreatedBy: 'SYSTEM'
  };
  await db.insert('Users', masterAdmin, 'SYSTEM');

  // 4. Initial Audit Log Entry
  console.log('4. Recording system initialization in Audit Log...');
  await db.insert('Audit_Log', {
    AuditID: db.generateUUID('AUD'),
    Timestamp: new Date().toISOString(),
    UserID: 'usr_admin_master',
    Role: 'ADMIN',
    Action: 'SYSTEM_INIT',
    Module: 'DATABASE',
    RecordID: 'soc-001',
    Result: 'SUCCESS',
    Details: 'Database wiped clean to blank state. Master App Admin initialized.'
  }, 'SYSTEM');

  console.log('========================================================');
  console.log('  DATABASE RESET COMPLETE — READY FOR USER DATA ENTRY!');
  console.log('========================================================');
  console.log('  APP ADMIN CREDENTIALS:');
  console.log('  ----------------------------------------------------');
  console.log('  Admin ID / Username : admin');
  console.log('  Admin Email         : admin@society360.com');
  console.log('  Admin Password      : Admin@360');
  console.log('  ----------------------------------------------------');
  console.log('  Total Buildings     : 0 (Ready for user to add Wings)');
  console.log('  Total Flats         : 0 (Ready for user to add Flats)');
  console.log('  Total Owners        : 0 (Ready for user to add Owners)');
  console.log('  Total Vendors       : 0 (Ready for user to add Vendors)');
  console.log('========================================================');
}

if (require.main === module) {
  resetToBlankDb().catch(err => {
    console.error('Reset failed:', err);
    process.exit(1);
  });
}

module.exports = resetToBlankDb;
