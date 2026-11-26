/**
 * Society360 - Authorization and Role-Based Access Control (RBAC) Service
 * Strictly enforces permissions for ADMIN, GUARD, COMMITTEE, and RESIDENT roles,
 * with mandatory flat-level isolation for residents.
 */

const ROLE_PERMISSIONS = {
  ADMIN: {
    canManageSocietyConfig: true,
    canManageBuildings: true,
    canManageFlats: true,
    canManageOwners: true,
    canTransferOwnership: true,
    canManageTenants: true,
    canManageResidents: true,
    canManageUsers: true,
    canManageVendors: true,
    canManageMaintenance: true,
    canManageAMC: true,
    canManageComplaints: true,
    canManageExpenses: true,
    canManageHistory: true,
    canManageDocuments: true,
    canViewAllVisitors: true,
    canRegisterVisitors: true,
    canViewReports: true,
    canViewAuditLogs: true,
    canBackupDatabase: true
  },
  COMMITTEE: {
    canManageSocietyConfig: false,
    canManageBuildings: false,
    canManageFlats: false,
    canManageOwners: false,
    canTransferOwnership: false,
    canManageTenants: false,
    canManageResidents: false,
    canManageUsers: false,
    canManageVendors: false,
    canManageMaintenance: false,
    canManageAMC: false,
    canManageComplaints: true, // Review complaints
    canManageExpenses: false,
    canManageHistory: false,
    canManageDocuments: false,
    canViewAllVisitors: true,
    canRegisterVisitors: false,
    canViewReports: true,
    canViewAuditLogs: false,
    canBackupDatabase: false,
    canViewFinancialSummary: true,
    canViewMaintenance: true
  },
  GUARD: {
    canManageSocietyConfig: false,
    canManageBuildings: false,
    canManageFlats: false,
    canManageOwners: false,
    canTransferOwnership: false,
    canManageTenants: false,
    canManageResidents: false,
    canManageUsers: false,
    canManageVendors: false,
    canManageMaintenance: false,
    canManageAMC: false,
    canManageComplaints: false,
    canManageExpenses: false,
    canManageHistory: false,
    canManageDocuments: false,
    canViewAllVisitors: false,
    canRegisterVisitors: true, // Gate operations
    canRecordExit: true,
    canViewInsideVisitors: true,
    canLookupFlatContacts: true,
    canLogCallAttempt: true,
    canViewReports: false,
    canViewAuditLogs: false
  },
  RESIDENT: {
    canManageSocietyConfig: false,
    canManageBuildings: false,
    canManageFlats: false,
    canManageOwners: false,
    canTransferOwnership: false,
    canManageTenants: false,
    canManageResidents: false,
    canManageUsers: false,
    canManageVendors: false,
    canManageMaintenance: false,
    canManageAMC: false,
    canManageComplaints: true, // Own complaints only
    canManageExpenses: false,
    canManageHistory: false,
    canManageDocuments: false,
    canViewAllVisitors: false,
    canRegisterVisitors: false,
    canViewOwnFlatVisitors: true,
    canViewOwnFlat: true,
    canViewReports: false,
    canViewAuditLogs: false
  }
};

class AuthorizationService {
  /**
   * Check if a user's role is granted permission for an action
   */
  hasPermission(role, permissionName) {
    if (!role || !ROLE_PERMISSIONS[role.toUpperCase()]) {
      return false;
    }
    return Boolean(ROLE_PERMISSIONS[role.toUpperCase()][permissionName]);
  }

  /**
   * Enforces flat-level isolation for resident queries
   */
  enforceFlatIsolation(user, targetFlatId) {
    if (!user) return false;
    if (user.Role === 'ADMIN' || user.Role === 'COMMITTEE') {
      return true; // Admins and committee members can view all flats
    }
    if (user.Role === 'GUARD') {
      // Guards can view contact details for gate lookup, but not general admin data
      return true;
    }
    if (user.Role === 'RESIDENT') {
      return String(user.FlatID) === String(targetFlatId);
    }
    return false;
  }

  /**
   * Validates access to complaint operations
   */
  canAccessComplaint(user, complaint) {
    if (!user || !complaint) return false;
    if (user.Role === 'ADMIN' || user.Role === 'COMMITTEE') {
      return true;
    }
    if (user.Role === 'RESIDENT') {
      return String(complaint.FlatID) === String(user.FlatID);
    }
    return false;
  }

  /**
   * Authorize an API request based on required role or permission
   */
  authorize(user, requiredRoleOrPermission) {
    if (!user) {
      return { authorized: false, errorCode: 'UNAUTHENTICATED', message: 'Authentication required' };
    }
    if (user.Status !== 'ACTIVE') {
      return { authorized: false, errorCode: 'ACCOUNT_DEACTIVATED', message: 'User account is inactive' };
    }

    const userRole = user.Role ? user.Role.toUpperCase() : '';

    // Check if matching specific role
    if (['ADMIN', 'GUARD', 'COMMITTEE', 'RESIDENT'].includes(requiredRoleOrPermission.toUpperCase())) {
      if (userRole === requiredRoleOrPermission.toUpperCase() || userRole === 'ADMIN') {
        return { authorized: true };
      }
      return {
        authorized: false,
        errorCode: 'FORBIDDEN',
        message: `Action requires ${requiredRoleOrPermission} role, but user has ${userRole}`
      };
    }

    // Check specific permission flag
    if (this.hasPermission(userRole, requiredRoleOrPermission)) {
      return { authorized: true };
    }

    return {
      authorized: false,
      errorCode: 'FORBIDDEN',
      message: `User does not have permission: ${requiredRoleOrPermission}`
    };
  }
}

module.exports = new AuthorizationService();
