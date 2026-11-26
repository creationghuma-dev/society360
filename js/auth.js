/**
 * Society360 - Authentication & Session Manager
 */

const AuthManager = {
  currentUser: null,

  async init() {
    const savedUser = localStorage.getItem('s360_user');
    const token = ApiService.getToken();

    if (savedUser && token) {
      try {
        this.currentUser = JSON.parse(savedUser);
      } catch {
        this.currentUser = null;
      }
    } else {
      this.currentUser = null;
    }

    this.updateUserUI();
    return this.currentUser;
  },

  async login(identifier, password) {
    const res = await ApiService.post('/api/auth/login', { identifier, password });
    if (res.success && res.data) {
      this.currentUser = res.data.user;
      ApiService.setToken(res.data.token);
      localStorage.setItem('s360_user', JSON.stringify(this.currentUser));
      this.updateUserUI();
      window.dispatchEvent(new CustomEvent('s360:auth-changed', { detail: this.currentUser }));
      return { success: true, user: this.currentUser };
    }
    return { success: false, message: res.message || 'Invalid Admin ID or password' };
  },

  async switchRole(role) {
    // Quick role switch for local testing convenience
    const roleMap = {
      ADMIN: 'admin',
      GUARD: 'guard@society360.local',
      COMMITTEE: 'committee@society360.local',
      RESIDENT: 'resident@society360.local'
    };

    const identifier = roleMap[role.toUpperCase()] || 'admin';
    const password = (role.toUpperCase() === 'ADMIN') ? 'Admin@360' : '';
    const res = await ApiService.post('/api/auth/login', { identifier, password });
    if (res.success && res.data) {
      this.currentUser = res.data.user;
      ApiService.setToken(res.data.token);
      localStorage.setItem('s360_user', JSON.stringify(this.currentUser));
      this.updateUserUI();
      window.dispatchEvent(new CustomEvent('s360:auth-changed', { detail: this.currentUser }));
      Components.showToast(`Switched active view to role: ${role}`, 'info');
      return true;
    }
    return false;
  },

  logout() {
    this.currentUser = null;
    ApiService.setToken('');
    localStorage.removeItem('s360_user');
    this.updateUserUI();
    window.dispatchEvent(new CustomEvent('s360:auth-changed', { detail: null }));
    Components.showToast('You have been signed out successfully.', 'info');
  },

  isAuthenticated() {
    return Boolean(this.currentUser && ApiService.getToken());
  },

  getCurrentUser() {
    return this.currentUser;
  },

  updateUserUI() {
    const userProfileMenu = document.getElementById('user-profile-menu');
    const userDisplay = document.getElementById('current-user-display');
    const roleBadge = document.getElementById('current-role-badge');
    const secondaryNav = document.getElementById('secondary-nav-bar');

    if (this.currentUser) {
      if (userProfileMenu) userProfileMenu.style.display = 'block';
      if (secondaryNav) secondaryNav.style.display = 'block';
      if (userDisplay) userDisplay.textContent = this.currentUser.Name;
      if (roleBadge) {
        roleBadge.className = `badge role-badge-${this.currentUser.Role} me-2`;
        roleBadge.textContent = this.currentUser.Role;
      }
    } else {
      if (userProfileMenu) userProfileMenu.style.display = 'none';
      if (secondaryNav) secondaryNav.style.display = 'none';
      if (userDisplay) userDisplay.textContent = 'Not Signed In';
      if (roleBadge) {
        roleBadge.className = 'badge bg-secondary me-2';
        roleBadge.textContent = 'OFFLINE';
      }
    }
  }
};
