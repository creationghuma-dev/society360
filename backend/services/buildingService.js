/**
 * Society360 - Building & Wing Master Service
 * Manages society wings / buildings with complete admin CRUD (Create, Read, Update, Delete)
 * and safe cascade checks against active ownership and occupancies.
 */

const db = require('../database/databaseService');
const auditService = require('./auditService');
const validationService = require('./validationService');

class BuildingService {
  async seedDefaultBuildings() {
    const existing = await db.getAll('Buildings');
    if (existing.length > 0) return existing;
    if (process.env.SEED_DEMO_DATA !== 'true') return [];

    const defaultBuildings = [
      {
        BuildingID: 'bld_wing_a',
        BuildingName: 'Wing A (Emerald)',
        TotalFloors: 7,
        Status: 'ACTIVE'
      },
      {
        BuildingID: 'bld_wing_b',
        BuildingName: 'Wing B (Sapphire)',
        TotalFloors: 7,
        Status: 'ACTIVE'
      }
    ];

    await db.batchInsert('Buildings', defaultBuildings, 'SYSTEM');
    return defaultBuildings;
  }

  async getAll() {
    const buildings = await db.getAll('Buildings');
    const flats = await db.getAll('Flats');

    // Enrich each building with flat statistics
    return buildings.map(b => {
      const bFlats = flats.filter(f => f.BuildingID === b.BuildingID);
      const occupiedFlats = bFlats.filter(f => f.OccupancyStatus && f.OccupancyStatus !== 'VACANT').length;
      const vacantFlats = bFlats.filter(f => !f.OccupancyStatus || f.OccupancyStatus === 'VACANT').length;

      return {
        ...b,
        TotalFlats: bFlats.length,
        OccupiedFlats: occupiedFlats,
        VacantFlats: vacantFlats
      };
    });
  }

  async getById(id) {
    const building = await db.getById('Buildings', id);
    if (!building) return null;

    const flats = await db.getAll('Flats');
    const bFlats = flats.filter(f => f.BuildingID === id);

    return {
      ...building,
      Flats: bFlats,
      TotalFlats: bFlats.length
    };
  }

  async create(data, adminUser) {
    if (!data.BuildingName || !String(data.BuildingName).trim()) {
      throw new Error('Building/Wing Name is required');
    }

    const cleanName = validationService.sanitizeFormulaInput(String(data.BuildingName).trim());

    // Check duplicate name
    const existing = await db.getAll('Buildings');
    if (existing.some(b => b.BuildingName && b.BuildingName.toLowerCase() === cleanName.toLowerCase())) {
      throw new Error(`A wing or building named "${cleanName}" already exists`);
    }

    const totalFloors = Math.max(1, parseInt(data.TotalFloors, 10) || 1);

    const record = await db.insert('Buildings', {
      BuildingName: cleanName,
      TotalFloors: totalFloors,
      Status: data.Status || 'ACTIVE'
    }, adminUser.UserID);

    await auditService.logAction({
      userId: adminUser.UserID,
      role: adminUser.Role,
      action: 'CREATE_BUILDING',
      module: 'BUILDINGS',
      recordId: record.BuildingID,
      result: 'SUCCESS',
      details: { buildingName: cleanName, totalFloors }
    });

    return record;
  }

  async update(id, updates, adminUser) {
    const building = await db.getById('Buildings', id);
    if (!building) {
      throw new Error(`Building/Wing with ID ${id} not found`);
    }

    const updatePayload = {};

    if (updates.BuildingName !== undefined) {
      const cleanName = validationService.sanitizeFormulaInput(String(updates.BuildingName).trim());
      if (!cleanName) throw new Error('Building/Wing Name cannot be empty');

      // Check duplicates with other buildings
      const existing = await db.getAll('Buildings');
      if (existing.some(b => b.BuildingID !== id && b.BuildingName && b.BuildingName.toLowerCase() === cleanName.toLowerCase())) {
        throw new Error(`A wing or building named "${cleanName}" already exists`);
      }
      updatePayload.BuildingName = cleanName;
    }

    if (updates.TotalFloors !== undefined) {
      updatePayload.TotalFloors = Math.max(1, parseInt(updates.TotalFloors, 10) || 1);
    }

    if (updates.Status !== undefined) {
      updatePayload.Status = updates.Status;
    }

    const updated = await db.update('Buildings', id, updatePayload, adminUser.UserID);

    await auditService.logAction({
      userId: adminUser.UserID,
      role: adminUser.Role,
      action: 'UPDATE_BUILDING',
      module: 'BUILDINGS',
      recordId: id,
      result: 'SUCCESS',
      details: { buildingId: id, updates: updatePayload }
    });

    return updated;
  }

  async delete(id, adminUser, options = {}) {
    const building = await db.getById('Buildings', id);
    if (!building) {
      throw new Error(`Building/Wing with ID ${id} not found`);
    }

    const allFlats = await db.getAll('Flats');
    const flatsInWing = allFlats.filter(f => f.BuildingID === id);

    if (flatsInWing.length > 0) {
      // Check if any flats have active legal ownership or occupancy
      const flatOwners = await db.getAll('Flat_Owners');
      const occupancies = await db.getAll('Occupancies');

      const flatIdsInWing = new Set(flatsInWing.map(f => f.FlatID));

      const activeOwners = flatOwners.filter(fo => flatIdsInWing.has(fo.FlatID) && (fo.Status === 'CURRENT' || fo.Status === 'ACTIVE'));
      const activeOccupants = occupancies.filter(occ => flatIdsInWing.has(occ.FlatID) && (occ.Status === 'ACTIVE' || occ.Status === 'CURRENT'));

      if (activeOwners.length > 0 || activeOccupants.length > 0) {
        throw new Error(
          `Cannot remove Wing "${building.BuildingName}" because it contains ${flatsInWing.length} flat(s) with active legal owners or residents. ` +
          `Please reassign or vacate the flats before removing this wing.`
        );
      }

      // If flats exist and all are vacant / unassigned
      const removeFlatsConfirmed = options.removeFlats === true || String(options.removeFlats).toLowerCase() === 'true';
      if (!removeFlatsConfirmed) {
        throw new Error(
          `Wing "${building.BuildingName}" contains ${flatsInWing.length} vacant flat(s). ` +
          `To remove this wing and delete its unassigned flats, confirm removal with removeFlats=true.`
        );
      }

      // Remove the unassigned flats
      for (const flat of flatsInWing) {
        await db.delete('Flats', flat.FlatID);
      }
    }

    // Delete building record
    await db.delete('Buildings', id);

    // Record audit event
    await auditService.logAction({
      userId: adminUser.UserID,
      role: adminUser.Role,
      action: 'DELETE_BUILDING',
      module: 'BUILDINGS',
      recordId: id,
      result: 'SUCCESS',
      details: {
        buildingId: id,
        buildingName: building.BuildingName,
        removedFlatsCount: flatsInWing.length
      }
    });

    return {
      deleted: true,
      buildingId: id,
      buildingName: building.BuildingName,
      removedFlatsCount: flatsInWing.length
    };
  }
}

module.exports = new BuildingService();
