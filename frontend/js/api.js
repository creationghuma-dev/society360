/**
 * Society360 - Client API Service
 * Centralizes all HTTP calls to the backend (Local Server or Google Apps Script).
 */

const ApiService = {
  // Base endpoint: empty for relative local server, or full GAS Web App URL
  gasWebAppUrl: '',

  getToken() {
    return localStorage.getItem('s360_token') || '';
  },

  setToken(token) {
    if (token) {
      localStorage.setItem('s360_token', token);
    } else {
      localStorage.removeItem('s360_token');
    }
  },

  getGasUrl() {
    return this.gasWebAppUrl ||
      (typeof window !== 'undefined' && window.SOCIETY360_CONFIG && window.SOCIETY360_CONFIG.gasWebAppUrl) ||
      (typeof localStorage !== 'undefined' && localStorage.getItem('s360_gas_url')) ||
      '';
  },

  setGasUrl(url) {
    this.gasWebAppUrl = url || '';
    if (typeof localStorage !== 'undefined') {
      if (url) localStorage.setItem('s360_gas_url', url);
      else localStorage.removeItem('s360_gas_url');
    }
  },

  async request(endpoint, options = {}) {
    const gasUrl = this.getGasUrl();
    if (gasUrl && endpoint.startsWith('/api/')) {
      return this._dispatchGas(endpoint, options, gasUrl);
    }

    const headers = {
      'Content-Type': 'application/json',
      ...options.headers
    };

    const token = this.getToken();
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    try {
      const response = await fetch(endpoint, {
        ...options,
        headers
      });

      const text = await response.text();
      let json;
      try {
        json = JSON.parse(text);
      } catch {
        return {
          success: false,
          message: `Server returned HTTP ${response.status}: ${text.slice(0, 100)}`,
          errorCode: `HTTP_${response.status}`
        };
      }

      if (response.status === 401) {
        console.warn('[ApiService] 401 Unauthorized:', json.message);
        window.dispatchEvent(new CustomEvent('s360:unauthorized', { detail: json }));
      }

      return json;
    } catch (err) {
      console.error('[ApiService] Request network error:', err);
      return {
        success: false,
        message: 'Network error or server is offline. Please verify the server is ON.',
        errorCode: 'NETWORK_ERROR'
      };
    }
  },

  async _dispatchGas(endpoint, options, gasUrl) {
    const method = (options.method || 'GET').toUpperCase();
    let body = {};
    if (options.body) {
      try { body = JSON.parse(options.body); } catch (_) { body = options.body; }
    }

    let action = '';
    let data = { ...body };

    // Endpoint to Action Mapping
    if (endpoint === '/api/auth/login') {
      action = 'login';
    } else if (endpoint === '/api/health' || endpoint === '/api/status') {
      action = 'health';
    } else if (endpoint === '/api/society/dashboard') {
      action = 'getDashboardSummary';
    } else if (endpoint.startsWith('/api/reports/charts')) {
      action = 'getReportsCharts';
    } else if (endpoint.startsWith('/api/occupancies/expiring')) {
      action = 'getExpiringOccupancies';
    } else if (endpoint === '/api/society/config') {
      action = (method === 'PUT' || method === 'POST') ? 'updateSocietyConfig' : 'getSocietyConfig';
    } else if (endpoint === '/api/backup') {
      action = method === 'POST' ? 'createBackup' : 'getBackups';
    } else if (endpoint.startsWith('/api/backup/restore/')) {
      action = 'restoreBackup';
      data.backupId = endpoint.split('/')[4];
    } else if (endpoint === '/api/buildings') {
      action = method === 'POST' ? 'createBuilding' : 'getBuildings';
    } else if (endpoint.startsWith('/api/buildings/')) {
      const id = endpoint.split('/')[3].split('?')[0];
      action = method === 'DELETE' ? 'deleteBuilding' : 'updateBuilding';
      data.id = id;
      if (endpoint.includes('removeFlats=true')) data.removeFlats = true;
    } else if (endpoint === '/api/flats') {
      action = method === 'POST' ? 'createFlat' : 'getFlats';
    } else if (endpoint.match(/\/api\/flats\/([^\/]+)\/details/)) {
      action = 'getFlatDetails';
      data.flatId = endpoint.match(/\/api\/flats\/([^\/]+)\/details/)[1];
    } else if (endpoint.match(/\/api\/flats\/([^\/]+)\/ownership\/transfer/)) {
      action = 'transferOwnership';
      data.flatId = endpoint.match(/\/api\/flats\/([^\/]+)\/ownership\/transfer/)[1];
    } else if (endpoint.match(/\/api\/flats\/([^\/]+)\/ownership/)) {
      action = 'getFlatOwnership';
      data.flatId = endpoint.match(/\/api\/flats\/([^\/]+)\/ownership/)[1];
    } else if (endpoint.startsWith('/api/flats/')) {
      const id = endpoint.split('/')[3];
      action = method === 'DELETE' ? 'deleteFlat' : 'updateFlat';
      data.id = id;
    } else if (endpoint === '/api/owners') {
      action = method === 'POST' ? 'createOwner' : 'getOwners';
    } else if (endpoint.match(/\/api\/owners\/([^\/]+)\/history/)) {
      const id = endpoint.match(/\/api\/owners\/([^\/]+)\/history/)[1];
      action = 'getOwnerHistory';
      data.id = id;
    } else if (endpoint.startsWith('/api/owners/')) {
      const id = endpoint.split('/')[3];
      action = method === 'DELETE' ? 'deleteOwner' : 'updateOwner';
      data.id = id;
    } else if (endpoint === '/api/vendors') {
      action = method === 'POST' ? 'createVendor' : 'getVendors';
    } else if (endpoint.match(/\/api\/vendors\/([^\/]+)\/history/)) {
      action = 'logVendorHistory';
      data.vendorId = endpoint.match(/\/api\/vendors\/([^\/]+)\/history/)[1];
    } else if (endpoint.startsWith('/api/vendors/')) {
      const id = endpoint.split('/')[3];
      action = method === 'DELETE' ? 'deleteVendor' : 'updateVendor';
      data.id = id;
    } else if (endpoint === '/api/maintenance') {
      action = method === 'POST' ? 'createMaintenance' : 'getMaintenance';
    } else if (endpoint.match(/\/api\/maintenance\/([^\/]+)\/complete/)) {
      action = 'completeMaintenance';
      data.maintenanceId = endpoint.match(/\/api\/maintenance\/([^\/]+)\/complete/)[1];
    } else if (endpoint.startsWith('/api/maintenance/')) {
      const id = endpoint.split('/')[3];
      action = method === 'DELETE' ? 'deleteMaintenance' : 'updateMaintenance';
      data.id = id;
    } else if (endpoint === '/api/amc') {
      action = method === 'POST' ? 'createAMC' : 'getAMC';
    } else if (endpoint.startsWith('/api/amc/')) {
      const id = endpoint.split('/')[3];
      action = method === 'DELETE' ? 'deleteAMC' : 'updateAMC';
      data.id = id;
    } else if (endpoint === '/api/complaints') {
      action = method === 'POST' ? 'createComplaint' : 'getComplaints';
    } else if (endpoint === '/api/expenses') {
      action = method === 'POST' ? 'createExpense' : 'getExpenses';
    } else if (endpoint === '/api/expenses/summary') {
      action = 'getExpenseSummary';
    } else if (endpoint === '/api/history') {
      action = method === 'POST' ? 'createHistory' : 'getHistory';
    } else if (endpoint === '/api/audit/logs') {
      action = 'getAuditLogs';
    } else if (endpoint === '/api/users') {
      action = method === 'POST' ? 'createUser' : 'getUsers';
    } else if (endpoint.match(/\/api\/users\/([^\/]+)\/deactivate/)) {
      action = 'deactivateUser';
      data.userId = endpoint.match(/\/api\/users\/([^\/]+)\/deactivate/)[1];
    } else if (endpoint === '/api/gate/today') {
      action = 'getGateToday';
    } else if (endpoint === '/api/gate/inside') {
      action = 'getGateInside';
    } else if (endpoint.startsWith('/api/gate/search')) {
      action = 'searchGate';
    } else if (endpoint === '/api/gate/entry') {
      action = 'gateEntry';
    } else if (endpoint.startsWith('/api/gate/exit/')) {
      action = 'gateExit';
      data.logId = endpoint.split('/')[4];
    } else {
      action = endpoint.replace('/api/', '').replace(/\//g, '_');
    }

    try {
      const response = await fetch(gasUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          action,
          token: this.getToken(),
          data
        })
      });

      const text = await response.text();
      let json;
      try {
        json = JSON.parse(text);
      } catch {
        return {
          success: false,
          message: `Google Apps Script returned invalid JSON: ${text.slice(0, 100)}`,
          errorCode: 'INVALID_GAS_RESPONSE'
        };
      }

      if (json && json.errorCode === 'UNAUTHORIZED') {
        window.dispatchEvent(new CustomEvent('s360:unauthorized', { detail: json }));
      }

      return json;
    } catch (err) {
      console.error('[ApiService] GAS network error:', err);
      return {
        success: false,
        message: 'Could not connect to Google Apps Script Web App. Please verify your internet connection.',
        errorCode: 'GAS_NETWORK_ERROR'
      };
    }
  },

  // Helper methods
  async get(url) {
    return this.request(url, { method: 'GET' });
  },

  async post(url, data) {
    return this.request(url, {
      method: 'POST',
      body: JSON.stringify(data)
    });
  },

  async put(url, data) {
    return this.request(url, {
      method: 'PUT',
      body: JSON.stringify(data)
    });
  },

  async delete(url) {
    return this.request(url, { method: 'DELETE' });
  },

  // GAS Web App fallback mode (doPost wrapper)
  async callGas(action, data = {}) {
    if (this.gasWebAppUrl) {
      return this.post(this.gasWebAppUrl, {
        action,
        token: this.getToken(),
        data
      });
    }
    // Local server bridge
    return this.post('/api/gas', {
      action,
      token: this.getToken(),
      data
    });
  }
};
