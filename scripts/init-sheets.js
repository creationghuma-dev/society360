/**
 * Society360 - Database Initializer Script
 * Verifies and initializes all 27 worksheets in the database schema.
 */

const db = require('../backend/database/databaseService');
const societyService = require('../backend/services/societyService');
const buildingService = require('../backend/services/buildingService');
const flatService = require('../backend/services/flatService');
const userService = require('../backend/services/userService');

async function main() {
  console.log('========================================================');
  console.log('  Society360 Database Initializer');
  console.log('========================================================');

  console.log('1. Initializing 27 worksheets...');
  const initResults = db.initDatabase(false);
  const tableCount = Object.keys(initResults).length;
  console.log(`   Successfully processed ${tableCount} master worksheets.`);

  console.log('2. Seeding default society configuration...');
  const config = await societyService.getConfig();
  console.log(`   Society: ${config.SocietyName} (${config.SocietyID})`);

  console.log('3. Seeding buildings...');
  const buildings = await buildingService.seedDefaultBuildings();
  console.log(`   Seeded ${buildings.length} buildings.`);

  console.log('4. Seeding sample flats...');
  const flats = await flatService.seedDefaultFlats();
  console.log(`   Seeded ${flats.length} flats.`);

  console.log('5. Seeding default owner profiles and flat ownerships...');
  const ownerService = require('../backend/services/ownerService');
  const ownershipService = require('../backend/services/ownershipService');
  const owners = await ownerService.seedDefaultOwners();
  const ownerships = await ownershipService.seedDefaultOwnerships();
  console.log(`   Seeded ${owners.length} owners and ${ownerships.length} ownership links.`);

  console.log('6. Seeding initial occupancy (Flat A-101 tenant decoupling test)...');
  const existingOcc = await db.getAll('Occupancies');
  if (existingOcc.length === 0) {
    await db.insert('Occupancies', {
      OccupancyID: 'occ-001',
      FlatID: 'flat-a101',
      OccupancyType: 'TENANT',
      StartDate: '2025-01-01',
      EndDate: '2026-12-31',
      AgreementStartDate: '2025-01-01',
      AgreementEndDate: '2026-12-31',
      PrimaryResidentID: 'res-001',
      Status: 'ACTIVE'
    }, 'SYSTEM');

    await db.insert('Residents', {
      ResidentID: 'res-001',
      OccupancyID: 'occ-001',
      Name: 'Rahul Patel',
      Mobile: '+91 98204 44444',
      Email: 'rahul.patel@example.com',
      Relationship: 'SELF',
      IsPrimaryContact: 'TRUE',
      LoginEnabled: 'TRUE',
      Status: 'ACTIVE'
    }, 'SYSTEM');

    await db.insert('Residents', {
      ResidentID: 'res-002',
      OccupancyID: 'occ-001',
      Name: 'Priya Patel',
      Mobile: '+91 98204 44445',
      Email: 'priya.patel@example.com',
      Relationship: 'SPOUSE',
      IsPrimaryContact: 'FALSE',
      LoginEnabled: 'FALSE',
      Status: 'ACTIVE'
    }, 'SYSTEM');
    console.log('   Seeded occupancy occ-001 (Rahul Patel & Priya Patel in Flat A-101).');
  }

  console.log('7. Seeding default user accounts for all 4 roles...');
  const users = await userService.seedDefaultUsers();
  console.log(`   Seeded ${users.length} accounts:`);
  users.forEach(u => console.log(`     - [${u.Role}] ${u.Name} (${u.Email})`));

  console.log('========================================================');
  console.log('  Database Initialization Finished Successfully!');
  console.log('========================================================');
}

main().catch(err => {
  console.error('Database initialization failed:', err);
  process.exit(1);
});
