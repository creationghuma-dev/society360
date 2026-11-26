/**
 * Society360 - User Management Service
 */

const db = require('../database/databaseService');
const auditService = require('./auditService');

class UserService {
  async seedDefaultUsers() {
    const existing = await db.getAll('Users');
    if (existing.length > 0) return existing;

    const crypto = require('crypto');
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
    return [masterAdmin];
  }

  async getAllUsers() {
    return db.getAll('Users');
  }

  async getUserById(userId) {
    return db.getById('Users', userId);
  }

  async createUser(userData, adminUser) {
    if (!userData.Email && !userData.Mobile) {
      throw new Error('Either Email or Mobile is required for user account');
    }
    if (!userData.Role) {
      throw new Error('Role is required (ADMIN, GUARD, COMMITTEE, RESIDENT)');
    }

    const newUser = await db.insert('Users', {
      FirebaseUID: userData.FirebaseUID || '',
      Name: userData.Name,
      Email: userData.Email || '',
      Mobile: userData.Mobile || '',
      Role: userData.Role.toUpperCase(),
      ProfileType: userData.ProfileType || userData.Role.toUpperCase(),
      ProfileID: userData.ProfileID || '',
      FlatID: userData.FlatID || '',
      OccupancyID: userData.OccupancyID || '',
      Status: userData.Status || 'ACTIVE',
      CreatedBy: adminUser.UserID || 'ADMIN'
    }, adminUser.UserID || 'ADMIN');

    await auditService.logAction({
      userId: adminUser.UserID,
      role: adminUser.Role,
      action: 'CREATE_USER',
      module: 'USERS',
      recordId: newUser.UserID,
      result: 'SUCCESS',
      details: `Created user ${newUser.Name} (${newUser.Role})`
    });

    return newUser;
  }

  async updateUser(userId, updates, adminUser) {
    const updated = await db.update('Users', userId, updates, adminUser.UserID);
    await auditService.logAction({
      userId: adminUser.UserID,
      role: adminUser.Role,
      action: 'UPDATE_USER',
      module: 'USERS',
      recordId: userId,
      result: 'SUCCESS',
      details: `Updated user ${userId}`
    });
    return updated;
  }

  async deactivateUser(userId, adminUser) {
    const updated = await db.update('Users', userId, { Status: 'INACTIVE' }, adminUser.UserID);
    await auditService.logAction({
      userId: adminUser.UserID,
      role: adminUser.Role,
      action: 'DEACTIVATE_USER',
      module: 'USERS',
      recordId: userId,
      result: 'SUCCESS',
      details: `Deactivated user account ${userId}`
    });
    return updated;
  }
}

module.exports = new UserService();
