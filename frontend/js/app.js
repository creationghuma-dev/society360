/**
 * Society360 - Complete Frontend Application Coordinator
 * Covers Phases 1 through 7 with responsive layouts, Chart.js visual analytics,
 * role-tailored dashboards, CSV exports, modal workflows, and gate console.
 */

const App = {
  activeView: 'dashboard',
  societyConfig: null,

  async init() {
    console.log('[Society360] Initializing Complete Frontend Application...');
    // Apply cached society branding immediately to eliminate any flicker
    this.applyCachedBranding();

    await AuthManager.init();
    await this.loadSocietyConfig();
    this.setupEventListeners();
    this.checkServerHealth();

    if (!AuthManager.isAuthenticated()) {
      this.renderLoginView();
    } else {
      this.renderNavigation();
      await this.navigate(this.activeView || 'dashboard');
    }
  },

  applyCachedBranding() {
    try {
      const cached = localStorage.getItem('s360_society_config');
      if (cached) {
        const cfg = JSON.parse(cached);
        this.societyConfig = cfg;
        this.updateBrandingDOM(cfg);
      }
    } catch (_) {}
  },

  updateBrandingDOM(cfg) {
    if (!cfg) return;
    const name = cfg.SocietyName || 'Society360';
    const brandEl = document.getElementById('navbar-society-name');
    if (brandEl) brandEl.textContent = name;

    const loginSocEl = document.getElementById('login-society-name');
    if (loginSocEl) loginSocEl.textContent = name;

    const footerEl = document.getElementById('footer-society-details');
    if (footerEl) {
      const location = [cfg.City, cfg.State].filter(Boolean).join(', ');
      footerEl.textContent = `${name}${location ? ' • ' + location : ''}${cfg.TimeZone ? ' • TimeZone: ' + cfg.TimeZone : ''}`;
    }
  },

  async loadSocietyConfig() {
    try {
      const res = await ApiService.get('/api/society/config');
      if (res && res.success && res.data) {
        this.societyConfig = res.data;
        localStorage.setItem('s360_society_config', JSON.stringify(res.data));
        this.updateBrandingDOM(res.data);
      }
    } catch (e) {
      console.warn('Could not load society config, using cached:', e);
    }
  },

  async checkServerHealth() {
    const res = await ApiService.get('/api/health');
    const indicator = document.getElementById('server-indicator');
    const text = document.getElementById('server-status-text');

    if (res.success) {
      if (indicator) indicator.className = 'status-indicator status-online';
      if (text) text.textContent = 'Server ON (Local)';
    } else {
      if (indicator) indicator.className = 'status-indicator status-offline';
      if (text) text.textContent = 'Server OFF';
    }
  },

  downloadCSV(moduleName) {
    const token = ApiService.getToken();
    const url = `/api/reports/export/${moduleName}`;

    fetch(url, {
      headers: { 'Authorization': `Bearer ${token}` }
    })
    .then(res => {
      if (!res.ok) throw new Error('Export failed or unauthorized');
      return res.blob();
    })
    .then(blob => {
      const a = document.createElement('a');
      a.href = window.URL.createObjectURL(blob);
      a.download = `${moduleName}_export_${Date.now()}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      Components.showToast(`Exported ${moduleName} report successfully`, 'success');
    })
    .catch(err => {
      Components.showToast(err.message, 'error');
    });
  },

  renderNavigation() {
    const user = AuthManager.getCurrentUser();
    const navContainer = document.getElementById('role-nav-items');
    if (!navContainer || !user) return;

    let items = [];
    const role = user.Role;

    if (role === 'ADMIN') {
      items = [
        { id: 'dashboard', label: 'Admin Dashboard', icon: 'bi-speedometer2' },
        { id: 'flats', label: 'Flats & Ownership', icon: 'bi-building' },
        { id: 'owners', label: 'Owner Directory', icon: 'bi-person-badge' },
        { id: 'gate', label: 'Security Gate', icon: 'bi-shield-shaded' },
        { id: 'vendors', label: 'Vendors', icon: 'bi-tools' },
        { id: 'maintenance', label: 'Maintenance & AMC', icon: 'bi-wrench-adjustable-circle' },
        { id: 'complaints', label: 'Complaints', icon: 'bi-chat-left-dots' },
        { id: 'expenses', label: 'Expenses', icon: 'bi-cash-coin' },
        { id: 'history', label: 'Society History', icon: 'bi-archive' },
        { id: 'users', label: 'User Accounts', icon: 'bi-people' },
        { id: 'audit', label: 'Audit Trail', icon: 'bi-shield-check' },
        { id: 'settings', label: 'Settings & Backups', icon: 'bi-gear' }
      ];
    } else if (role === 'GUARD') {
      items = [
        { id: 'gate', label: 'Gate Console', icon: 'bi-shield-shaded' },
        { id: 'inside', label: 'Currently Inside', icon: 'bi-person-check-fill' },
        { id: 'gate-history', label: 'Visitor History', icon: 'bi-clock-history' }
      ];
    } else if (role === 'COMMITTEE') {
      items = [
        { id: 'dashboard', label: 'Committee Overview', icon: 'bi-kanban' },
        { id: 'flats', label: 'Flats & Occupancy', icon: 'bi-building' },
        { id: 'owners', label: 'Owner Directory', icon: 'bi-person-badge' },
        { id: 'gate', label: 'Gate Visitors', icon: 'bi-shield-shaded' },
        { id: 'maintenance', label: 'Maintenance & AMC', icon: 'bi-wrench-adjustable-circle' },
        { id: 'complaints', label: 'Complaints', icon: 'bi-chat-left-dots' },
        { id: 'expenses', label: 'Financial Summary', icon: 'bi-cash-coin' },
        { id: 'history', label: 'Society History', icon: 'bi-archive' }
      ];
    } else if (role === 'RESIDENT') {
      items = [
        { id: 'dashboard', label: 'My Flat Portal', icon: 'bi-house-heart' },
        { id: 'flats', label: 'My Flat Info', icon: 'bi-info-circle' },
        { id: 'complaints', label: 'My Complaints', icon: 'bi-chat-left-dots' },
        { id: 'my-visitors', label: 'Gate Visitors', icon: 'bi-person-walking' },
        { id: 'history', label: 'Society Notices', icon: 'bi-archive' }
      ];
    }

    navContainer.innerHTML = items.map(item => `
      <li class="nav-item">
        <a class="nav-link ${this.activeView === item.id ? 'active' : ''}" 
           href="javascript:void(0)" 
           onclick="App.navigate('${item.id}')">
          <i class="bi ${item.icon} me-1"></i> ${item.label}
        </a>
      </li>
    `).join('');
  },

  async navigate(viewId) {
    if (!AuthManager.isAuthenticated()) {
      this.renderLoginView();
      return;
    }

    this.activeView = viewId;
    this.renderNavigation();

    const mainContainer = document.getElementById('view-container');
    if (!mainContainer) return;

    mainContainer.innerHTML = `
      <div class="text-center py-5">
        <div class="spinner-border text-primary" role="status"></div>
        <div class="mt-2 text-muted">Loading view...</div>
      </div>
    `;

    switch (viewId) {
      case 'dashboard':
        await this.renderDashboard(mainContainer);
        break;
      case 'flats':
        await this.renderFlatsView(mainContainer);
        break;
      case 'owners':
        await this.renderOwnersView(mainContainer);
        break;
      case 'gate':
        await this.renderGateConsole(mainContainer);
        break;
      case 'inside':
        await this.renderInsideVisitorsView(mainContainer);
        break;
      case 'gate-history':
        await this.renderGateHistoryView(mainContainer);
        break;
      case 'my-visitors':
        await this.renderResidentVisitorsView(mainContainer);
        break;
      case 'vendors':
        await this.renderVendorsView(mainContainer);
        break;
      case 'maintenance':
        await this.renderMaintenanceView(mainContainer);
        break;
      case 'complaints':
        await this.renderComplaintsView(mainContainer);
        break;
      case 'expenses':
        await this.renderExpensesView(mainContainer);
        break;
      case 'history':
        await this.renderHistoryView(mainContainer);
        break;
      case 'users':
        await this.renderUsersView(mainContainer);
        break;
      case 'audit':
        await this.renderAuditView(mainContainer);
        break;
      case 'settings':
        await this.renderSettingsView(mainContainer);
        break;
      default:
        mainContainer.innerHTML = `<div class="alert alert-warning">View not found: ${viewId}</div>`;
    }
  },

  // 1. Dashboard View
  async renderDashboard(container) {
    const user = AuthManager.getCurrentUser();
    let stats = {};
    try {
      const res = await ApiService.get('/api/society/dashboard');
      if (res && res.success && res.data) stats = res.data;
    } catch (_) {}

    let tableCount = 27;
    try {
      const statusRes = await ApiService.get('/api/status');
      if (statusRes && statusRes.success && statusRes.data && statusRes.data.tables) {
        tableCount = Object.keys(statusRes.data.tables).length;
      }
    } catch (_) {}

    // Get Rental Agreement Expiry Alerts for Admin & Committee
    let expiryAlerts = { summary: { totalExpiring: 0, expiredCount: 0, within30Count: 0, within60Count: 0, within90Count: 0 }, items: [] };
    if (user.Role === 'ADMIN' || user.Role === 'COMMITTEE') {
      try {
        const expRes = await ApiService.get('/api/occupancies/expiring?days=90');
        if (expRes && expRes.success && expRes.data) {
          const d = expRes.data;
          expiryAlerts = {
            summary: d.summary || {},
            items: [...(d.expired || []), ...(d.within30 || []), ...(d.within60 || []), ...(d.within90 || [])]
          };
        }
      } catch (_) {}
    }

    container.innerHTML = `
      <div class="d-flex justify-content-between align-items-center mb-4">
        <div>
          <h3 class="fw-bold mb-1">
            ${user.Role === 'ADMIN' ? 'Society Administration Dashboard' : 
              user.Role === 'GUARD' ? 'Security Gate Console' : 
              user.Role === 'COMMITTEE' ? 'Management Committee Dashboard' : 'Resident Portal'}
          </h3>
          <p class="text-muted mb-0">Role: <span class="fw-bold text-primary">${user.Role}</span> | Logged in as: ${user.Name}</p>
        </div>
        <div class="d-flex gap-2">
          <button class="btn btn-outline-primary btn-sm" onclick="App.checkServerHealth(); App.navigate('dashboard');">
            <i class="bi bi-arrow-clockwise me-1"></i> Refresh
          </button>
        </div>
      </div>

      <!-- KPI Summary Cards -->
      <div class="row g-3 mb-4">
        <div class="col-md-3 col-6">
          <div class="s360-card p-3">
            <div class="d-flex align-items-center">
              <div class="stat-icon-box bg-primary-subtle text-primary me-3">
                <i class="bi bi-building"></i>
              </div>
              <div>
                <div class="text-muted small">Total Flats</div>
                <div class="fs-4 fw-bold">${stats.totalFlats || 0}</div>
              </div>
            </div>
          </div>
        </div>

        <div class="col-md-3 col-6">
          <div class="s360-card p-3">
            <div class="d-flex align-items-center">
              <div class="stat-icon-box bg-success-subtle text-success me-3">
                <i class="bi bi-person-check-fill"></i>
              </div>
              <div>
                <div class="text-muted small">Occupied Flats</div>
                <div class="fs-4 fw-bold">${stats.occupiedFlats || 0}</div>
              </div>
            </div>
          </div>
        </div>

        <div class="col-md-3 col-6">
          <div class="s360-card p-3">
            <div class="d-flex align-items-center">
              <div class="stat-icon-box bg-warning-subtle text-warning me-3">
                <i class="bi bi-door-open"></i>
              </div>
              <div>
                <div class="text-muted small">Vacant Flats</div>
                <div class="fs-4 fw-bold">${stats.vacantFlats || 0}</div>
              </div>
            </div>
          </div>
        </div>

        <div class="col-md-3 col-6">
          <div class="s360-card p-3">
            <div class="d-flex align-items-center">
              <div class="stat-icon-box bg-info-subtle text-info me-3">
                <i class="bi bi-table"></i>
              </div>
              <div>
                <div class="text-muted small">Master Database</div>
                <div class="fs-4 fw-bold">${tableCount} Sheets</div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- Agreement Expiry Alert Box (Admin & Committee) -->
      ${expiryAlerts.summary.totalExpiring > 0 ? `
        <div class="s360-card p-3 mb-4 border-start border-warning border-4">
          <div class="d-flex justify-content-between align-items-center mb-2">
            <div class="fw-bold text-dark">
              <i class="bi bi-exclamation-triangle-fill text-warning me-2 fs-5"></i>
              Rental Agreement Expiry Alerts (${expiryAlerts.summary.totalExpiring} Active)
            </div>
            <div class="d-flex gap-2">
              ${expiryAlerts.summary.expiredCount > 0 ? `<span class="badge bg-danger">${expiryAlerts.summary.expiredCount} Expired</span>` : ''}
              ${expiryAlerts.summary.within30Count > 0 ? `<span class="badge bg-warning text-dark">${expiryAlerts.summary.within30Count} Due &lt;30d</span>` : ''}
              ${expiryAlerts.summary.within60Count > 0 ? `<span class="badge bg-info text-dark">${expiryAlerts.summary.within60Count} Due &lt;60d</span>` : ''}
            </div>
          </div>
          <div class="table-responsive small mt-2">
            <table class="table table-sm table-hover mb-0">
              <thead class="table-light">
                <tr>
                  <th>Flat</th>
                  <th>Primary Tenant</th>
                  <th>Contact</th>
                  <th>Agreement End Date</th>
                  <th>Days Remaining</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                ${expiryAlerts.items.slice(0, 5).map(a => `
                  <tr>
                    <td class="fw-bold text-primary">${a.FlatNumber}</td>
                    <td>${a.PrimaryResidentName}</td>
                    <td>${a.PrimaryResidentMobile || '—'}</td>
                    <td>${Components.formatDate(a.AgreementEndDate)}</td>
                    <td>
                      ${a.DaysRemaining < 0 ? `<span class="badge bg-danger">Expired (${Math.abs(a.DaysRemaining)}d ago)</span>` :
                        a.DaysRemaining <= 30 ? `<span class="badge bg-warning text-dark">${a.DaysRemaining} days</span>` :
                        `<span class="badge bg-light text-dark border">${a.DaysRemaining} days</span>`}
                    </td>
                    <td>
                      <button class="btn btn-outline-primary btn-sm py-0 px-2" onclick="App.openFlatDetailModal('${a.FlatID}')">View Flat</button>
                    </td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        </div>
      ` : ''}

      <!-- Visual Analytics Row (Chart.js) -->
      <div class="row g-3 mb-4">
        <div class="col-md-5">
          <div class="s360-card p-3 h-100">
            <h6 class="fw-bold text-dark mb-2"><i class="bi bi-pie-chart-fill text-primary me-2"></i>Occupancy Distribution</h6>
            <div style="height: 220px; position: relative;">
              <canvas id="occupancyChartCanvas"></canvas>
            </div>
          </div>
        </div>
        <div class="col-md-7">
          <div class="s360-card p-3 h-100">
            <h6 class="fw-bold text-dark mb-2">
              <i class="bi bi-bar-chart-fill text-success me-2"></i>
              ${user.Role === 'RESIDENT' || user.Role === 'GUARD' ? 'Visitor Categories' : 'Expenditure by Category (Rs.)'}
            </h6>
            <div style="height: 220px; position: relative;">
              <canvas id="secondaryChartCanvas"></canvas>
            </div>
          </div>
        </div>
      </div>

      <!-- Quick Role Testing Switcher -->
      <div class="s360-card p-3 mb-4">
        <div class="d-flex flex-wrap align-items-center justify-content-between gap-2">
          <div>
            <span class="fw-bold"><i class="bi bi-person-badge me-1"></i> Role Testing Switcher:</span>
            <span class="text-muted small ms-2">Switch user role on the fly to inspect permissions:</span>
          </div>
          <div class="btn-group">
            <button class="btn btn-outline-primary btn-sm ${user.Role === 'ADMIN' ? 'active' : ''}" onclick="AuthManager.switchRole('ADMIN')">Society Admin</button>
            <button class="btn btn-outline-teal btn-sm ${user.Role === 'GUARD' ? 'active' : ''}" onclick="AuthManager.switchRole('GUARD')">Security Guard</button>
            <button class="btn btn-outline-purple btn-sm ${user.Role === 'COMMITTEE' ? 'active' : ''}" onclick="AuthManager.switchRole('COMMITTEE')">Committee</button>
            <button class="btn btn-outline-info btn-sm ${user.Role === 'RESIDENT' ? 'active' : ''}" onclick="AuthManager.switchRole('RESIDENT')">Resident</button>
          </div>
        </div>
      </div>
    `;

    setTimeout(() => {
      this.initDashboardCharts();
    }, 80);
  },

  async initDashboardCharts() {
    if (typeof Chart === 'undefined') return;

    let chartData = null;
    try {
      const res = await ApiService.get('/api/reports/charts');
      if (res && res.success && res.data) chartData = res.data;
    } catch (_) {}

    const occupancyBreakdown = (chartData && chartData.occupancyBreakdown) || { OWNER_OCCUPIED: 0, TENANT_OCCUPIED: 0, VACANT: 0 };
    const expenseBreakdown = (chartData && chartData.expenseBreakdown) || {};
    const visitorTypes = (chartData && chartData.visitorTypes) || {};
    const user = AuthManager.getCurrentUser();

    // 1. Occupancy Donut Chart
    const occCanvas = document.getElementById('occupancyChartCanvas');
    if (occCanvas) {
      if (window._occChart) window._occChart.destroy();
      window._occChart = new Chart(occCanvas, {
        type: 'doughnut',
        data: {
          labels: ['Owner Occupied', 'Tenant Occupied', 'Vacant'],
          datasets: [{
            data: [
              occupancyBreakdown.OWNER_OCCUPIED || 0,
              occupancyBreakdown.TENANT_OCCUPIED || 0,
              occupancyBreakdown.VACANT || 0
            ],
            backgroundColor: ['#10b981', '#3b82f6', '#f59e0b'],
            borderWidth: 1
          }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { position: 'bottom' } }
        }
      });
    }

    // 2. Secondary Bar/Donut Chart
    const secCanvas = document.getElementById('secondaryChartCanvas');
    if (secCanvas) {
      if (window._secChart) window._secChart.destroy();

      if (user.Role !== 'RESIDENT' && user.Role !== 'GUARD' && Object.keys(expenseBreakdown).length > 0) {
        window._secChart = new Chart(secCanvas, {
          type: 'bar',
          data: {
            labels: Object.keys(expenseBreakdown),
            datasets: [{
              label: 'Expenditure (Rs.)',
              data: Object.values(expenseBreakdown),
              backgroundColor: '#1e40af',
              borderRadius: 6
            }]
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { display: false } },
            scales: { y: { beginAtZero: true } }
          }
        });
      } else {
        window._secChart = new Chart(secCanvas, {
          type: 'pie',
          data: {
            labels: Object.keys(visitorTypes).length > 0 ? Object.keys(visitorTypes) : ['Personal', 'Delivery', 'Cab'],
            datasets: [{
              data: Object.keys(visitorTypes).length > 0 ? Object.values(visitorTypes) : [5, 12, 3],
              backgroundColor: ['#3b82f6', '#10b981', '#8b5cf6', '#f59e0b', '#ec4899', '#64748b']
            }]
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { position: 'bottom' } }
          }
        });
      }
    }
  },

  // 2. Flats & Ownership View
  async renderFlatsView(container) {
    const user = AuthManager.getCurrentUser();
    const [bldRes, flatRes] = await Promise.all([
      ApiService.get('/api/buildings'),
      ApiService.get('/api/flats')
    ]);

    const buildings = bldRes.success ? bldRes.data : [];
    const flats = flatRes.success ? flatRes.data : [];

    const bldMap = {};
    buildings.forEach(b => bldMap[b.BuildingID] = b.BuildingName);

    container.innerHTML = `
      <div class="d-flex justify-content-between align-items-center mb-4">
        <div>
          <h3 class="fw-bold mb-1">Buildings & Flats Master</h3>
          <p class="text-muted mb-0">Select any flat to view and manage legal ownership, joint owners, transfer history, and occupancy</p>
        </div>
        <div class="d-flex gap-2">
          <button class="btn btn-outline-success btn-sm" onclick="App.downloadCSV('flats')">
            <i class="bi bi-file-earmark-spreadsheet me-1"></i> Export CSV
          </button>
          ${user.Role === 'ADMIN' ? `
            <button class="btn btn-outline-primary btn-sm" onclick="App.openCreateBuildingModal()">
              <i class="bi bi-building-add me-1"></i> Add Wing / Building
            </button>
            <button class="btn btn-primary btn-sm" onclick="App.openCreateFlatModal()">
              <i class="bi bi-plus-lg me-1"></i> Add Flat
            </button>
          ` : ''}
        </div>
      </div>

      <div class="row g-3 mb-4">
        ${buildings.length === 0 ? `
          <div class="col-12">
            <div class="alert alert-warning mb-0">
              <i class="bi bi-exclamation-triangle me-2"></i>No wings registered yet. ${user.Role === 'ADMIN' ? 'Click "+ Add Wing / Building" above to create your society\'s wing.' : ''}
            </div>
          </div>
        ` : buildings.map(b => `
          <div class="col-md-6 col-lg-4">
            <div class="s360-card p-3 border-start border-primary border-4 h-100 d-flex flex-column justify-content-between shadow-sm">
              <div>
                <div class="d-flex justify-content-between align-items-start mb-2">
                  <div>
                    <h5 class="fw-bold mb-1 text-dark">${b.BuildingName}</h5>
                    <div class="text-muted small">Total Floors: ${b.TotalFloors} | Status: <span class="badge bg-success">${b.Status}</span></div>
                  </div>
                  <div class="text-primary fs-3"><i class="bi bi-building"></i></div>
                </div>
                <div class="bg-light p-2 rounded mb-2 small text-secondary">
                  <div class="d-flex justify-content-between">
                    <span><i class="bi bi-door-open me-1"></i>Total Flats:</span>
                    <span class="fw-bold text-dark">${b.TotalFlats || 0}</span>
                  </div>
                  <div class="d-flex justify-content-between text-muted">
                    <span>Occupied: ${b.OccupiedFlats || 0}</span>
                    <span>Vacant: ${b.VacantFlats || 0}</span>
                  </div>
                </div>
              </div>
              ${user.Role === 'ADMIN' ? `
                <div class="d-flex gap-2 justify-content-end pt-2 border-top mt-2">
                  <button class="btn btn-sm btn-outline-secondary py-1 px-2" onclick="App.openEditBuildingModal('${b.BuildingID}', '${encodeURIComponent(b.BuildingName)}', ${b.TotalFloors})">
                    <i class="bi bi-pencil me-1"></i>Edit
                  </button>
                  <button class="btn btn-sm btn-outline-danger py-1 px-2" onclick="App.openDeleteBuildingModal('${b.BuildingID}', '${encodeURIComponent(b.BuildingName)}', ${b.TotalFlats || 0})">
                    <i class="bi bi-trash me-1"></i>Remove Wing
                  </button>
                </div>
              ` : ''}
            </div>
          </div>
        `).join('')}
      </div>

      <div class="s360-card overflow-hidden">
        <div class="p-3 border-bottom d-flex justify-content-between align-items-center bg-light">
          <span class="fw-bold">Registered Flats (${flats.length})</span>
          ${user.Role === 'RESIDENT' ? '<span class="badge bg-info text-dark">Filtered to your flat</span>' : ''}
        </div>
        <div class="table-responsive">
          <table class="table table-hover align-middle mb-0">
            <thead class="table-light">
              <tr>
                <th>Flat Number</th>
                <th>Building</th>
                <th>Floor</th>
                <th>Type</th>
                <th>Occupancy Status</th>
                <th>Record Status</th>
                <th class="text-end">Actions</th>
              </tr>
            </thead>
            <tbody>
              ${flats.length === 0 ? `
                <tr><td colspan="7" class="text-center py-4 text-muted">No flats registered</td></tr>
              ` : flats.map(f => `
                <tr>
                  <td class="fw-bold text-primary fs-6">${f.FlatNumber}</td>
                  <td>${bldMap[f.BuildingID] || f.BuildingID}</td>
                  <td>Floor ${f.Floor}</td>
                  <td><span class="badge bg-secondary">${f.FlatType}</span></td>
                  <td>
                    ${f.OccupancyStatus === 'OWNER_OCCUPIED' ? '<span class="badge bg-success">OWNER OCCUPIED</span>' :
                      f.OccupancyStatus === 'TENANT_OCCUPIED' ? '<span class="badge bg-primary">TENANT OCCUPIED</span>' :
                      '<span class="badge bg-warning text-dark">VACANT</span>'}
                  </td>
                  <td><span class="badge bg-light text-dark border">${f.Status}</span></td>
                  <td class="text-end">
                    <div class="d-inline-flex gap-1">
                      <button class="btn btn-outline-primary btn-sm" onclick="App.openFlatDetailModal('${f.FlatID}')">
                        <i class="bi bi-eye me-1"></i> Details & Ownership
                      </button>
                      ${user.Role === 'ADMIN' ? `
                        <button class="btn btn-outline-secondary btn-sm" title="Edit Flat" onclick="App.openEditFlatModal('${f.FlatID}', '${encodeURIComponent(f.FlatNumber)}', '${f.BuildingID}', ${f.Floor}, '${f.FlatType}', '${f.OccupancyStatus}')">
                          <i class="bi bi-pencil"></i>
                        </button>
                        <button class="btn btn-outline-danger btn-sm" title="Delete Flat" onclick="App.openDeleteFlatModal('${f.FlatID}', '${encodeURIComponent(f.FlatNumber)}', '${encodeURIComponent(bldMap[f.BuildingID] || f.BuildingID)}', '${f.OccupancyStatus}')">
                          <i class="bi bi-trash"></i>
                        </button>
                      ` : ''}
                    </div>
                  </td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;
  },

  // 3. Flat Details Modal with Tabs
  async openFlatDetailModal(flatId) {
    const user = AuthManager.getCurrentUser();
    const res = await ApiService.get(`/api/flats/${flatId}/details`);
    if (!res.success || !res.data) {
      Components.showToast(res.message || 'Failed to load flat details', 'error');
      return;
    }

    const { flat, building, currentOwners, ownershipHistory, currentOccupancy, residents } = res.data;

    const modalEl = document.getElementById('general-modal');
    const modalDialog = modalEl.querySelector('.modal-dialog');
    modalDialog.className = 'modal-dialog modal-dialog-centered modal-lg';

    const modalTitle = document.getElementById('general-modal-title');
    const modalBody = document.getElementById('general-modal-body');

    modalTitle.innerHTML = `
      <div class="d-flex align-items-center gap-2">
        <i class="bi bi-door-closed-fill text-primary fs-4"></i>
        <span>Flat ${flat.FlatNumber} (${building})</span>
        <span class="badge ${flat.OccupancyStatus === 'OWNER_OCCUPIED' ? 'bg-success' : flat.OccupancyStatus === 'TENANT_OCCUPIED' ? 'bg-primary' : 'bg-warning text-dark'} ms-2">
          ${flat.OccupancyStatus}
        </span>
      </div>
    `;

    modalBody.innerHTML = `
      <ul class="nav nav-tabs mb-3" id="flatDetailTabs" role="tablist">
        <li class="nav-item"><button class="nav-link active" data-bs-toggle="tab" data-bs-target="#tab-overview">Overview</button></li>
        <li class="nav-item"><button class="nav-link" data-bs-toggle="tab" data-bs-target="#tab-ownership">Ownership (${currentOwners.length})</button></li>
        <li class="nav-item"><button class="nav-link" data-bs-toggle="tab" data-bs-target="#tab-history">Ownership History (${ownershipHistory.length})</button></li>
        <li class="nav-item"><button class="nav-link" data-bs-toggle="tab" data-bs-target="#tab-occupancy">Occupancy & Residents</button></li>
      </ul>

      <div class="tab-content">
        <!-- Overview -->
        <div class="tab-pane fade show active" id="tab-overview">
          <div class="row g-3">
            <div class="col-md-6"><div class="p-3 bg-light rounded border"><div class="text-muted small">Flat Entity ID</div><div class="font-monospace fw-bold">${flat.FlatID}</div></div></div>
            <div class="col-md-6"><div class="p-3 bg-light rounded border"><div class="text-muted small">Building & Wing</div><div class="fw-bold">${building}</div></div></div>
            <div class="col-md-4"><div class="p-3 bg-light rounded border"><div class="text-muted small">Floor Level</div><div class="fw-bold">Floor ${flat.Floor}</div></div></div>
            <div class="col-md-4"><div class="p-3 bg-light rounded border"><div class="text-muted small">Flat Configuration</div><div class="fw-bold">${flat.FlatType}</div></div></div>
            <div class="col-md-4"><div class="p-3 bg-light rounded border"><div class="text-muted small">Current Occupancy</div><div class="fw-bold">${flat.OccupancyStatus}</div></div></div>
          </div>
        </div>

        <!-- Ownership -->
        <div class="tab-pane fade" id="tab-ownership">
          <div class="d-flex justify-content-between align-items-center mb-3">
            <div>
              <h6 class="fw-bold mb-0">Current Legal Owners</h6>
              <div class="small text-muted">Supports single sole owners and multi-owner joint shares totaling 100%</div>
            </div>
            ${user.Role === 'ADMIN' ? `
              <button class="btn btn-warning btn-sm fw-semibold" onclick="App.openTransferOwnershipModal('${flat.FlatID}', '${flat.FlatNumber}')">
                <i class="bi bi-arrow-left-right me-1"></i> Transfer Ownership
              </button>
            ` : ''}
          </div>

          ${currentOwners.length === 0 ? `
            <div class="alert alert-secondary text-center py-4">No current owners recorded</div>
          ` : `
            <div class="row g-3">
              ${currentOwners.map(o => `
                <div class="col-md-6">
                  <div class="s360-card p-3 border-start border-4 ${o.IsPrimaryOwner === 'TRUE' ? 'border-primary' : 'border-secondary'}">
                    <div class="d-flex justify-content-between align-items-start mb-2">
                      <div>
                        <span class="fw-bold text-dark">${o.FullName}</span>
                        ${o.IsPrimaryOwner === 'TRUE' ? '<span class="badge bg-primary ms-1">PRIMARY OWNER</span>' : '<span class="badge bg-secondary ms-1">JOINT OWNER</span>'}
                      </div>
                      <span class="badge bg-info-subtle text-info border">${o.OwnershipShare}% Share</span>
                    </div>
                    <div class="small text-muted mb-1"><i class="bi bi-telephone me-1"></i> ${o.Mobile || '—'}</div>
                    <div class="small text-muted mb-1"><i class="bi bi-envelope me-1"></i> ${o.Email || '—'}</div>
                    <div class="small text-muted"><i class="bi bi-calendar3 me-1"></i> Effective: <strong>${Components.formatDate(o.EffectiveFrom)}</strong></div>
                  </div>
                </div>
              `).join('')}
            </div>
          `}
        </div>

        <!-- Ownership History -->
        <div class="tab-pane fade" id="tab-history">
          <h6 class="fw-bold mb-2">Ownership Historical Timeline</h6>
          <div class="table-responsive border rounded">
            <table class="table table-sm table-hover align-middle mb-0 small">
              <thead class="table-light">
                <tr><th>Owner Name</th><th>Share %</th><th>Role</th><th>Effective From</th><th>Effective To</th><th>Status</th><th>Transfer Ref</th></tr>
              </thead>
              <tbody>
                ${ownershipHistory.length === 0 ? `
                  <tr><td colspan="7" class="text-center py-3 text-muted">No ownership history</td></tr>
                ` : ownershipHistory.map(h => `
                  <tr>
                    <td class="fw-bold">${h.FullName}</td>
                    <td>${h.OwnershipShare}%</td>
                    <td>${h.IsPrimaryOwner === 'TRUE' ? '<span class="badge bg-primary">PRIMARY</span>' : 'JOINT'}</td>
                    <td>${Components.formatDate(h.EffectiveFrom)}</td>
                    <td>${h.EffectiveTo ? Components.formatDate(h.EffectiveTo) : '<span class="badge bg-success">Present</span>'}</td>
                    <td>${h.Status === 'CURRENT' ? '<span class="badge bg-success">CURRENT</span>' : '<span class="badge bg-secondary">HISTORICAL</span>'}</td>
                    <td class="font-monospace text-muted">${h.TransferReference || '—'}</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        </div>

        <!-- Occupancy & Residents -->
        <div class="tab-pane fade" id="tab-occupancy">
          <div class="alert alert-info small mb-3">
            <i class="bi bi-shield-check me-1"></i> <strong>Architectural Decoupling:</strong> Ownership and Occupancy are independent. Changing tenants or vacating does NOT affect legal ownership.
          </div>

          ${currentOccupancy ? `
            <div class="s360-card p-3 mb-3 bg-light">
              <div class="d-flex justify-content-between align-items-center mb-2">
                <div>
                  <span class="fw-bold fs-6">Active Tenancy (${currentOccupancy.OccupancyType})</span>
                  <span class="badge bg-success ms-2">ACTIVE</span>
                </div>
                ${user.Role === 'ADMIN' ? `
                  <div class="d-flex gap-2">
                    <button class="btn btn-outline-primary btn-sm" onclick="App.openAddOccupantModal('${currentOccupancy.OccupancyID}', '${flat.FlatID}')">Add Occupant</button>
                    <button class="btn btn-warning btn-sm" onclick="App.openChangeTenantModal('${flat.FlatID}', '${flat.FlatNumber}')">Change Tenant</button>
                    <button class="btn btn-outline-danger btn-sm" onclick="App.openVacateFlatModal('${flat.FlatID}', '${flat.FlatNumber}')">Vacate Flat</button>
                  </div>
                ` : ''}
              </div>
              <div class="row g-2 small">
                <div class="col-md-4">Start Date: <strong>${Components.formatDate(currentOccupancy.StartDate)}</strong></div>
                <div class="col-md-4">Agreement End Date: <strong>${Components.formatDate(currentOccupancy.AgreementEndDate)}</strong></div>
                <div class="col-md-4">Occupancy ID: <span class="font-monospace text-muted">${currentOccupancy.OccupancyID}</span></div>
              </div>
            </div>

            <h6 class="fw-bold mb-2">Current Occupants (${residents.length})</h6>
            <div class="table-responsive border rounded mb-3">
              <table class="table table-sm table-hover align-middle mb-0 small">
                <thead class="table-light">
                  <tr><th>Occupant Name</th><th>Relationship</th><th>Mobile</th><th>Email</th><th>Role</th><th>Login Access</th></tr>
                </thead>
                <tbody>
                  ${residents.map(r => `
                    <tr>
                      <td class="fw-bold">${r.Name}</td>
                      <td><span class="badge bg-light text-dark border">${r.Relationship}</span></td>
                      <td>${r.Mobile || '—'}</td>
                      <td>${r.Email || '—'}</td>
                      <td>${r.IsPrimaryContact === 'TRUE' ? '<span class="badge bg-primary">PRIMARY CONTACT</span>' : 'OCCUPANT'}</td>
                      <td>${r.LoginEnabled === 'TRUE' ? '<span class="badge bg-success">LOGIN ENABLED</span>' : '<span class="badge bg-secondary">NO LOGIN</span>'}</td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            </div>
          ` : `
            <div class="text-center py-4 text-muted bg-light rounded border mb-3">
              <i class="bi bi-door-open fs-2 d-block mb-2 text-warning"></i>
              <div>Flat is currently <strong>VACANT</strong>.</div>
              ${user.Role === 'ADMIN' ? `
                <button class="btn btn-primary btn-sm mt-3" onclick="App.openStartTenancyModal('${flat.FlatID}', '${flat.FlatNumber}')">
                  <i class="bi bi-key-fill me-1"></i> Register New Tenancy / Occupants
                </button>
              ` : ''}
            </div>
          `}
        </div>
      </div>
    `;

    const bsModal = new bootstrap.Modal(modalEl);
    bsModal.show();
  },

  // 4. Owner Directory View
  async renderOwnersView(container) {
    const user = AuthManager.getCurrentUser();
    const res = await ApiService.get('/api/owners');
    const owners = res.success ? res.data : [];

    container.innerHTML = `
      <div class="d-flex justify-content-between align-items-center mb-4">
        <div>
          <h3 class="fw-bold mb-1">Legal Owner Directory</h3>
          <p class="text-muted mb-0">Master register of property owners in Greenwood Palms CHS</p>
        </div>
        <div class="d-flex gap-2">
          <button class="btn btn-outline-success btn-sm" onclick="App.downloadCSV('owners')">
            <i class="bi bi-file-earmark-spreadsheet me-1"></i> Export CSV
          </button>
          ${user.Role === 'ADMIN' ? `
            <button class="btn btn-primary btn-sm" onclick="App.openCreateOwnerModal()">
              <i class="bi bi-person-plus-fill me-1"></i> Register Owner Profile
            </button>
          ` : ''}
        </div>
      </div>

      <div class="s360-card overflow-hidden">
        <div class="p-3 border-bottom d-flex justify-content-between align-items-center bg-light">
          <span class="fw-bold">Registered Owners (${owners.length})</span>
          <span class="text-muted small">Master ownership profiles decoupled from resident occupancy</span>
        </div>
        <div class="table-responsive">
          <table class="table table-hover align-middle mb-0">
            <thead class="table-light">
              <tr>
                <th>Owner Name</th>
                <th>Primary Mobile</th>
                <th>Alternate Mobile</th>
                <th>Email Address</th>
                <th>Registered Address</th>
                <th>Status</th>
                <th class="text-end">Actions</th>
              </tr>
            </thead>
            <tbody>
              ${owners.length === 0 ? `
                <tr><td colspan="7" class="text-center py-4 text-muted">No owners registered yet</td></tr>
              ` : owners.map(o => `
                <tr>
                  <td>
                    <div class="fw-bold text-dark">${o.FullName}</div>
                    <div class="small text-muted font-monospace">${o.OwnerID}</div>
                  </td>
                  <td><span class="fw-semibold">${o.Mobile || '—'}</span></td>
                  <td class="text-muted small">${o.AlternateMobile || '—'}</td>
                  <td>${o.Email || '—'}</td>
                  <td class="small text-muted">${o.Address || '—'}</td>
                  <td><span class="badge bg-success">${o.Status}</span></td>
                  <td class="text-end">
                    <div class="d-inline-flex gap-1">
                      <button class="btn btn-outline-info btn-sm" title="View Profile History" onclick="App.openOwnerHistoryModal('${o.OwnerID}', '${encodeURIComponent(o.FullName)}')">
                        <i class="bi bi-clock-history"></i>
                      </button>
                      ${user.Role === 'ADMIN' ? `
                        <button class="btn btn-outline-secondary btn-sm" title="Edit Owner Profile" onclick="App.openEditOwnerModal('${o.OwnerID}')">
                          <i class="bi bi-pencil"></i>
                        </button>
                        <button class="btn btn-outline-danger btn-sm" title="Delete Owner Profile" onclick="App.openDeleteOwnerModal('${o.OwnerID}', '${encodeURIComponent(o.FullName)}')">
                          <i class="bi bi-trash"></i>
                        </button>
                      ` : ''}
                    </div>
                  </td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;
  },

  // 5. Security Gate Console View
  async renderGateConsole(container) {
    const user = AuthManager.getCurrentUser();
    const [todayRes, insideRes] = await Promise.all([
      ApiService.get('/api/gate/today'),
      ApiService.get('/api/gate/inside')
    ]);

    const todayVisitors = todayRes.success ? todayRes.data : [];
    const insideVisitors = insideRes.success ? insideRes.data : [];

    container.innerHTML = `
      <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-4">
        <div>
          <h3 class="fw-bold mb-1"><i class="bi bi-shield-shaded text-primary me-2"></i>Security Gate Console</h3>
          <p class="text-muted mb-0">Gate Officer: <strong>${user.Name}</strong> | Real-time entry, exit, and contact lookup</p>
        </div>
        <div class="d-flex gap-2">
          <button class="btn btn-outline-success btn-sm" onclick="App.downloadCSV('visitors')">
            <i class="bi bi-file-earmark-spreadsheet me-1"></i> Export Gate Log
          </button>
          ${user.Role === 'GUARD' || user.Role === 'ADMIN' ? `
            <button class="btn btn-primary btn-gate-touch shadow" onclick="App.openRegisterVisitorModal()">
              <i class="bi bi-person-plus-fill me-2 fs-5"></i> New Visitor Check-In
            </button>
          ` : ''}
        </div>
      </div>

      <div class="row g-3 mb-4">
        <div class="col-md-6">
          <div class="s360-card p-3 border-start border-4 border-warning">
            <div class="d-flex justify-content-between align-items-center">
              <div><div class="text-muted small fw-semibold">VISITORS CURRENTLY INSIDE</div><div class="fs-2 fw-bold text-dark">${insideVisitors.length}</div></div>
              <div class="stat-icon-box bg-warning-subtle text-warning fs-3"><i class="bi bi-hourglass-split"></i></div>
            </div>
          </div>
        </div>
        <div class="col-md-6">
          <div class="s360-card p-3 border-start border-4 border-primary">
            <div class="d-flex justify-content-between align-items-center">
              <div><div class="text-muted small fw-semibold">TOTAL ENTRIES TODAY</div><div class="fs-2 fw-bold text-dark">${todayVisitors.length}</div></div>
              <div class="stat-icon-box bg-primary-subtle text-primary fs-3"><i class="bi bi-check2-circle"></i></div>
            </div>
          </div>
        </div>
      </div>

      <div class="s360-card overflow-hidden mb-4">
        <div class="p-3 bg-light border-bottom d-flex justify-content-between align-items-center">
          <div class="fw-bold"><span class="status-indicator status-online"></span> Currently Inside Society (${insideVisitors.length})</div>
          <button class="btn btn-outline-secondary btn-sm" onclick="App.renderGateConsole(document.getElementById('view-container'))"><i class="bi bi-arrow-clockwise me-1"></i> Refresh</button>
        </div>
        <div class="table-responsive">
          <table class="table table-hover align-middle mb-0">
            <thead class="table-light small"><tr><th>Visitor</th><th>Type</th><th>Destination Flat</th><th>Entry Time</th><th class="text-end">Action</th></tr></thead>
            <tbody>
              ${insideVisitors.length === 0 ? `
                <tr><td colspan="5" class="text-center py-4 text-muted">No visitors currently inside society</td></tr>
              ` : insideVisitors.map(v => `
                <tr>
                  <td><div class="fw-bold">${v.VisitorName}</div><div class="small text-muted"><i class="bi bi-telephone me-1"></i>${v.Mobile}</div></td>
                  <td><span class="badge bg-secondary">${v.VisitorType}</span></td>
                  <td><div class="fw-bold text-primary">${v.FlatNumber}</div><div class="small text-muted">${v.BuildingName}</div></td>
                  <td><div>${Components.formatDateTime(v.EntryTime)}</div><span class="badge bg-warning text-dark">INSIDE</span></td>
                  <td class="text-end">
                    <button class="btn btn-outline-danger btn-sm fw-semibold" onclick="App.handleVisitorExit('${v.LogID}')"><i class="bi bi-box-arrow-right me-1"></i> Record Exit</button>
                  </td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;
  },

  // 6. Currently Inside View
  async renderInsideVisitorsView(container) {
    const res = await ApiService.get('/api/gate/inside');
    const inside = res.success ? res.data : [];

    container.innerHTML = `
      <div class="d-flex justify-content-between align-items-center mb-4">
        <div><h3 class="fw-bold mb-1">Visitors Currently Inside Society</h3><p class="text-muted mb-0">Live roster of active visitor badges</p></div>
        <button class="btn btn-primary btn-sm" onclick="App.openRegisterVisitorModal()"><i class="bi bi-person-plus-fill me-1"></i> Check In Visitor</button>
      </div>
      <div class="s360-card overflow-hidden">
        <div class="table-responsive">
          <table class="table table-hover align-middle mb-0">
            <thead class="table-light"><tr><th>Visitor</th><th>Type / Purpose</th><th>Flat</th><th>Entry Time</th><th class="text-end">Exit</th></tr></thead>
            <tbody>
              ${inside.length === 0 ? `<tr><td colspan="5" class="text-center py-4 text-muted">No visitors inside</td></tr>` : inside.map(v => `
                <tr>
                  <td><div class="fw-bold">${v.VisitorName}</div><div class="small text-muted">${v.Mobile}</div></td>
                  <td><span class="badge bg-secondary">${v.VisitorType}</span></td>
                  <td><span class="fw-bold text-primary">${v.FlatNumber}</span></td>
                  <td>${Components.formatDateTime(v.EntryTime)}</td>
                  <td class="text-end"><button class="btn btn-danger btn-sm" onclick="App.handleVisitorExit('${v.LogID}')">Record Exit</button></td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;
  },

  // 7. Gate History View
  async renderGateHistoryView(container) {
    const res = await ApiService.get('/api/gate/search');
    const logs = res.success ? res.data : [];

    container.innerHTML = `
      <div class="d-flex justify-content-between align-items-center mb-4">
        <div><h3 class="fw-bold mb-1">Visitor Gate History</h3><p class="text-muted mb-0">Complete historical entry & exit audit log</p></div>
        <button class="btn btn-outline-success btn-sm" onclick="App.downloadCSV('visitors')"><i class="bi bi-file-earmark-spreadsheet me-1"></i> Export CSV</button>
      </div>
      <div class="s360-card overflow-hidden">
        <div class="table-responsive">
          <table class="table table-hover align-middle mb-0 small">
            <thead class="table-light"><tr><th>Visitor</th><th>Destination</th><th>Entry Time</th><th>Exit Time</th><th>Status</th></tr></thead>
            <tbody>
              ${logs.map(l => `
                <tr>
                  <td><div class="fw-bold">${l.VisitorName}</div><div class="text-muted">${l.Mobile} (${l.VisitorType})</div></td>
                  <td><span class="fw-bold text-primary">${l.FlatNumber}</span></td>
                  <td>${Components.formatDateTime(l.EntryTime)}</td>
                  <td>${l.ExitTime ? Components.formatDateTime(l.ExitTime) : '<span class="text-warning">Inside</span>'}</td>
                  <td>${l.Status === 'INSIDE' ? '<span class="badge bg-warning text-dark">INSIDE</span>' : '<span class="badge bg-success">EXITED</span>'}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;
  },

  // 8. Resident Visitors View
  async renderResidentVisitorsView(container) {
    const res = await ApiService.get('/api/gate/search');
    const logs = res.success ? res.data : [];

    container.innerHTML = `
      <div class="d-flex justify-content-between align-items-center mb-4">
        <div><h3 class="fw-bold mb-1">Gate Visitors for Your Flat</h3><p class="text-muted mb-0">Deliveries, guests, and services checked in for your flat</p></div>
      </div>
      <div class="s360-card overflow-hidden">
        <div class="table-responsive">
          <table class="table table-hover align-middle mb-0">
            <thead class="table-light"><tr><th>Visitor Name</th><th>Mobile</th><th>Type</th><th>Entry Time</th><th>Exit Time</th><th>Status</th></tr></thead>
            <tbody>
              ${logs.length === 0 ? `<tr><td colspan="6" class="text-center py-4 text-muted">No gate entries for your flat</td></tr>` : logs.map(l => `
                <tr>
                  <td class="fw-bold">${l.VisitorName}</td>
                  <td>${l.Mobile}</td>
                  <td><span class="badge bg-secondary">${l.VisitorType}</span></td>
                  <td>${Components.formatDateTime(l.EntryTime)}</td>
                  <td>${l.ExitTime ? Components.formatDateTime(l.ExitTime) : '<span class="badge bg-warning text-dark">Inside</span>'}</td>
                  <td>${l.Status === 'INSIDE' ? '<span class="badge bg-warning text-dark">INSIDE</span>' : '<span class="badge bg-success">EXITED</span>'}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;
  },

  // 9. Vendors View
  async renderVendorsView(container) {
    const user = AuthManager.getCurrentUser();
    const res = await ApiService.get('/api/vendors');
    const vendors = res.success ? res.data : [];

    container.innerHTML = `
      <div class="d-flex justify-content-between align-items-center mb-4">
        <div>
          <h3 class="fw-bold mb-1">Vendor & Contractor Management</h3>
          <p class="text-muted mb-0">Authorized contractors, utility providers, and maintenance service partners</p>
        </div>
        <div class="d-flex gap-2">
          <button class="btn btn-outline-success btn-sm" onclick="App.downloadCSV('vendors')">
            <i class="bi bi-file-earmark-spreadsheet me-1"></i> Export CSV
          </button>
          ${user.Role === 'ADMIN' ? `
            <button class="btn btn-primary btn-sm" onclick="App.openCreateVendorModal()">
              <i class="bi bi-person-plus-fill me-1"></i> Register Vendor
            </button>
          ` : ''}
        </div>
      </div>
      <div class="s360-card overflow-hidden">
        <div class="p-3 border-bottom d-flex justify-content-between align-items-center bg-light">
          <span class="fw-bold">Authorized Vendors (${vendors.length})</span>
          <span class="text-muted small">Service history, ratings, and contract oversight</span>
        </div>
        <div class="table-responsive">
          <table class="table table-hover align-middle mb-0">
            <thead class="table-light">
              <tr>
                <th>Vendor Name</th>
                <th>Category</th>
                <th>Contact Person</th>
                <th>Mobile & Email</th>
                <th>Status</th>
                <th class="text-end">Actions</th>
              </tr>
            </thead>
            <tbody>
              ${vendors.length === 0 ? `
                <tr><td colspan="6" class="text-center py-4 text-muted">No vendors registered yet</td></tr>
              ` : vendors.map(v => `
                <tr>
                  <td>
                    <div class="fw-bold text-dark">${v.VendorName}</div>
                    <div class="small text-muted font-monospace">${v.VendorID}</div>
                  </td>
                  <td><span class="badge bg-secondary">${v.ServiceCategory}</span></td>
                  <td>${v.ContactPerson || '—'}</td>
                  <td>
                    <div><span class="fw-semibold">${v.Mobile}</span></div>
                    <div class="small text-muted">${v.Email || '—'}</div>
                  </td>
                  <td>
                    <span class="badge ${v.Status === 'ACTIVE' ? 'bg-success' : (v.Status === 'BLACKLISTED' ? 'bg-danger' : 'bg-secondary')}">
                      ${v.Status}
                    </span>
                  </td>
                  <td class="text-end">
                    <div class="d-inline-flex gap-1">
                      <button class="btn btn-outline-info btn-sm" title="View Work History" onclick="App.openVendorDetailsModal('${v.VendorID}')">
                        <i class="bi bi-clock-history"></i>
                      </button>
                      ${user.Role === 'ADMIN' ? `
                        <button class="btn btn-outline-success btn-sm" title="Log Service Work" onclick="App.openLogVendorWorkModal('${v.VendorID}', '${encodeURIComponent(v.VendorName)}')">
                          <i class="bi bi-plus-circle"></i>
                        </button>
                        <button class="btn btn-outline-secondary btn-sm" title="Edit Vendor Profile" onclick="App.openEditVendorModal('${v.VendorID}')">
                          <i class="bi bi-pencil"></i>
                        </button>
                        <button class="btn btn-outline-danger btn-sm" title="Delete Vendor" onclick="App.openDeleteVendorModal('${v.VendorID}', '${encodeURIComponent(v.VendorName)}')">
                          <i class="bi bi-trash"></i>
                        </button>
                      ` : ''}
                    </div>
                  </td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;
  },

  // 10. Maintenance & AMC View
  async renderMaintenanceView(container) {
    const user = AuthManager.getCurrentUser();
    const [mRes, overdueRes, amcRes] = await Promise.all([
      ApiService.get('/api/maintenance'),
      ApiService.get('/api/maintenance/overdue'),
      ApiService.get('/api/amc')
    ]);

    const maintenanceList = mRes.success ? mRes.data : [];
    const overdueList = overdueRes.success ? overdueRes.data : [];
    const amcList = amcRes.success ? amcRes.data : [];

    container.innerHTML = `
      <div class="d-flex justify-content-between align-items-center mb-4">
        <div><h3 class="fw-bold mb-1">Asset Maintenance & AMC Contracts</h3><p class="text-muted mb-0">Preventive maintenance, overdue checks, and AMC contracts</p></div>
        <div class="d-flex gap-2">
          <button class="btn btn-outline-success btn-sm" onclick="App.downloadCSV('maintenance')"><i class="bi bi-file-earmark-spreadsheet me-1"></i> Export Schedule</button>
          ${user.Role === 'ADMIN' ? `
            <button class="btn btn-primary btn-sm" onclick="App.openCreateMaintenanceModal()"><i class="bi bi-plus-lg me-1"></i> New Task</button>
            <button class="btn btn-outline-primary btn-sm" onclick="App.openCreateAMCModal()"><i class="bi bi-file-earmark-text me-1"></i> Register AMC</button>
          ` : ''}
        </div>
      </div>

      ${overdueList.length > 0 ? `
        <div class="alert alert-danger mb-4 shadow-sm">
          <i class="bi bi-exclamation-octagon-fill me-2 fs-5"></i>
          <strong>${overdueList.length} Maintenance Task(s) Overdue:</strong> ${overdueList.map(o => `${o.AssetName} (Due: ${Components.formatDate(o.NextDueDate)})`).join(', ')}
        </div>
      ` : ''}

      <ul class="nav nav-tabs mb-3">
        <li class="nav-item"><button class="nav-link active" data-bs-toggle="tab" data-bs-target="#tab-tasks">Maintenance Schedule (${maintenanceList.length})</button></li>
        <li class="nav-item"><button class="nav-link" data-bs-toggle="tab" data-bs-target="#tab-amc">AMC Contracts (${amcList.length})</button></li>
      </ul>

      <div class="tab-content">
        <div class="tab-pane fade show active" id="tab-tasks">
          <div class="s360-card overflow-hidden">
            <div class="table-responsive">
              <table class="table table-hover align-middle mb-0">
                <thead class="table-light">
                  <tr>
                    <th>Asset / Equipment</th>
                    <th>Category</th>
                    <th>Frequency</th>
                    <th>Next Due</th>
                    <th>Contractor / Vendor</th>
                    <th>Status</th>
                    <th class="text-end">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  ${maintenanceList.length === 0 ? `
                    <tr><td colspan="7" class="text-center py-4 text-muted">No maintenance scheduled</td></tr>
                  ` : maintenanceList.map(m => `
                    <tr>
                      <td>
                        <div class="fw-bold text-dark">${m.AssetName}</div>
                        <div class="small text-muted font-monospace">${m.MaintenanceID}</div>
                      </td>
                      <td><span class="badge bg-secondary">${m.Category}</span></td>
                      <td>${m.Frequency}</td>
                      <td><span class="${m.NextDueDate < new Date().toISOString().split('T')[0] ? 'text-danger fw-bold' : ''}">${Components.formatDate(m.NextDueDate)}</span></td>
                      <td>${m.VendorName}</td>
                      <td>
                        ${m.Status === 'COMPLETED' ? '<span class="badge bg-success">COMPLETED</span>' :
                          m.NextDueDate < new Date().toISOString().split('T')[0] ? '<span class="badge bg-danger">OVERDUE</span>' :
                          '<span class="badge bg-warning text-dark">PENDING</span>'}
                      </td>
                      <td class="text-end">
                        <div class="d-inline-flex gap-1">
                          ${m.Status !== 'COMPLETED' ? `
                            <button class="btn btn-outline-success btn-sm" title="Mark Completed" onclick="App.openCompleteMaintenanceModal('${m.MaintenanceID}', '${encodeURIComponent(m.AssetName)}')">
                              <i class="bi bi-check-circle"></i>
                            </button>
                          ` : ''}
                          ${user.Role === 'ADMIN' ? `
                            <button class="btn btn-outline-secondary btn-sm" title="Edit Task" onclick="App.openEditMaintenanceModal('${m.MaintenanceID}')">
                              <i class="bi bi-pencil"></i>
                            </button>
                            <button class="btn btn-outline-danger btn-sm" title="Delete Task" onclick="App.openDeleteMaintenanceModal('${m.MaintenanceID}', '${encodeURIComponent(m.AssetName)}')">
                              <i class="bi bi-trash"></i>
                            </button>
                          ` : ''}
                        </div>
                      </td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <div class="tab-pane fade" id="tab-amc">
          <div class="s360-card overflow-hidden">
            <div class="table-responsive">
              <table class="table table-hover align-middle mb-0">
                <thead class="table-light">
                  <tr>
                    <th>Equipment / Asset</th>
                    <th>Contractor / Vendor</th>
                    <th>Contract Period</th>
                    <th>Amount (Rs.)</th>
                    <th>Renewal Status</th>
                    <th class="text-end">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  ${amcList.length === 0 ? `
                    <tr><td colspan="6" class="text-center py-4 text-muted">No AMC contracts registered</td></tr>
                  ` : amcList.map(a => `
                    <tr>
                      <td>
                        <div class="fw-bold text-primary">${a.Equipment}</div>
                        <div class="small text-muted font-monospace">${a.AMC_ID}</div>
                      </td>
                      <td>${a.VendorName}</td>
                      <td>${Components.formatDate(a.StartDate)} to ${Components.formatDate(a.EndDate)}</td>
                      <td class="font-monospace fw-semibold">Rs. ${(Number(a.ContractAmount) || 0).toLocaleString()}</td>
                      <td>
                        <span class="badge ${a.RenewalStatus === 'ACTIVE' ? 'bg-success' : (a.RenewalStatus === 'EXPIRED' ? 'bg-danger' : 'bg-secondary')}">
                          ${a.RenewalStatus}
                        </span>
                      </td>
                      <td class="text-end">
                        <div class="d-inline-flex gap-1">
                          ${user.Role === 'ADMIN' ? `
                            <button class="btn btn-outline-secondary btn-sm" title="Edit AMC Contract" onclick="App.openEditAMCModal('${a.AMC_ID}')">
                              <i class="bi bi-pencil"></i>
                            </button>
                            <button class="btn btn-outline-danger btn-sm" title="Delete AMC Contract" onclick="App.openDeleteAMCModal('${a.AMC_ID}', '${encodeURIComponent(a.Equipment)}')">
                              <i class="bi bi-trash"></i>
                            </button>
                          ` : ''}
                        </div>
                      </td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    `;
  },

  // 11. Complaints View
  async renderComplaintsView(container) {
    const user = AuthManager.getCurrentUser();
    const res = await ApiService.get('/api/complaints');
    const complaints = res.success ? res.data : [];

    container.innerHTML = `
      <div class="d-flex justify-content-between align-items-center mb-4">
        <div><h3 class="fw-bold mb-1">Resident Grievance & Complaints Portal</h3><p class="text-muted mb-0">Track and resolve complaints through status lifecycle</p></div>
        <div class="d-flex gap-2">
          <button class="btn btn-outline-success btn-sm" onclick="App.downloadCSV('complaints')"><i class="bi bi-file-earmark-spreadsheet me-1"></i> Export CSV</button>
          <button class="btn btn-primary btn-sm" onclick="App.openRaiseComplaintModal()"><i class="bi bi-plus-lg me-1"></i> Raise Complaint</button>
        </div>
      </div>

      <div class="s360-card overflow-hidden">
        <div class="table-responsive">
          <table class="table table-hover align-middle mb-0">
            <thead class="table-light"><tr><th>Ticket ID</th><th>Flat</th><th>Category</th><th>Description</th><th>Priority</th><th>Status</th><th>Date</th><th class="text-end">Action</th></tr></thead>
            <tbody>
              ${complaints.length === 0 ? `<tr><td colspan="8" class="text-center py-4 text-muted">No complaints recorded</td></tr>` : complaints.map(c => `
                <tr>
                  <td class="font-monospace fw-bold text-primary">${c.ComplaintID}</td>
                  <td><span class="badge bg-light text-dark border">${c.FlatNumber}</span></td>
                  <td>${c.Category}</td>
                  <td class="text-truncate" style="max-width: 220px;">${c.Description}</td>
                  <td><span class="badge ${c.Priority === 'EMERGENCY' ? 'bg-danger' : c.Priority === 'HIGH' ? 'bg-warning text-dark' : 'bg-secondary'}">${c.Priority}</span></td>
                  <td><span class="badge ${c.Status === 'CLOSED' ? 'bg-success' : c.Status === 'RESOLVED' ? 'bg-info text-dark' : 'bg-primary'}">${c.Status}</span></td>
                  <td class="small text-muted">${Components.formatDate(c.CreatedAt)}</td>
                  <td class="text-end"><button class="btn btn-outline-primary btn-sm" onclick="App.openComplaintDetailModal('${c.ComplaintID}')">View / Update</button></td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;
  },

  // 12. Expenses View (Financial Privacy)
  async renderExpensesView(container) {
    const user = AuthManager.getCurrentUser();
    if (user.Role === 'RESIDENT' || user.Role === 'GUARD') {
      container.innerHTML = `<div class="alert alert-danger">Access Denied: Financial registers are restricted to Committee and Admin.</div>`;
      return;
    }

    const [expRes, sumRes] = await Promise.all([
      ApiService.get('/api/expenses'),
      ApiService.get('/api/expenses/summary')
    ]);

    const expenses = expRes.success ? expRes.data : [];
    const summary = sumRes.success ? sumRes.data : { totalExpenditure: 0, categoryTotals: {} };

    container.innerHTML = `
      <div class="d-flex justify-content-between align-items-center mb-4">
        <div><h3 class="fw-bold mb-1">Operational Expense Register</h3><p class="text-muted mb-0">Society expenditures across utilities, maintenance, and contracts</p></div>
        <div class="d-flex gap-2">
          <button class="btn btn-outline-success btn-sm" onclick="App.downloadCSV('expenses')"><i class="bi bi-file-earmark-spreadsheet me-1"></i> Export CSV</button>
          ${user.Role === 'ADMIN' ? `<button class="btn btn-primary btn-sm" onclick="App.openAddExpenseModal()"><i class="bi bi-plus-lg me-1"></i> Log Expense</button>` : ''}
        </div>
      </div>

      <div class="row g-3 mb-4">
        <div class="col-md-4">
          <div class="s360-card p-3 border-start border-4 border-success">
            <div class="text-muted small fw-semibold">TOTAL EXPENDITURE</div>
            <div class="fs-2 fw-bold text-success">Rs. ${summary.totalExpenditure.toLocaleString('en-IN')}</div>
          </div>
        </div>
        <div class="col-md-8">
          <div class="s360-card p-3">
            <div class="text-muted small fw-semibold mb-2">SPENDING BY CATEGORY</div>
            <div class="d-flex flex-wrap gap-2">
              ${Object.entries(summary.categoryTotals).map(([cat, amt]) => `
                <span class="badge bg-light text-dark border p-2">${cat}: <strong>Rs. ${amt.toLocaleString('en-IN')}</strong></span>
              `).join('')}
            </div>
          </div>
        </div>
      </div>

      <div class="s360-card overflow-hidden">
        <div class="table-responsive">
          <table class="table table-hover align-middle mb-0">
            <thead class="table-light"><tr><th>Date</th><th>Category</th><th>Description</th><th>Vendor</th><th>Payment</th><th>Amount</th></tr></thead>
            <tbody>
              ${expenses.length === 0 ? `<tr><td colspan="6" class="text-center py-4 text-muted">No expenses recorded</td></tr>` : expenses.map(e => `
                <tr>
                  <td>${Components.formatDate(e.ExpenseDate)}</td>
                  <td><span class="badge bg-secondary">${e.Category}</span></td>
                  <td class="fw-semibold">${e.Description}</td>
                  <td>${e.VendorName}</td>
                  <td><span class="badge bg-light text-dark border">${e.PaymentMode}</span></td>
                  <td class="fw-bold text-dark">Rs. ${parseFloat(e.Amount).toLocaleString('en-IN')}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;
  },

  // 13. Society History View
  async renderHistoryView(container) {
    const user = AuthManager.getCurrentUser();
    const res = await ApiService.get('/api/history');
    const history = res.success ? res.data : [];

    container.innerHTML = `
      <div class="d-flex justify-content-between align-items-center mb-4">
        <div><h3 class="fw-bold mb-1">Society Historical Milestones</h3><p class="text-muted mb-0">Permanent archive of major repairs, replacements, and decisions</p></div>
        ${user.Role === 'ADMIN' ? `<button class="btn btn-primary btn-sm" onclick="App.openAddHistoryModal()"><i class="bi bi-plus-lg me-1"></i> Add Milestone</button>` : ''}
      </div>

      <div class="s360-card overflow-hidden">
        <div class="table-responsive">
          <table class="table table-hover align-middle mb-0">
            <thead class="table-light"><tr><th>Date</th><th>Category</th><th>Milestone Title</th><th>Description</th><th>Vendor</th><th>Expenditure</th></tr></thead>
            <tbody>
              ${history.length === 0 ? `<tr><td colspan="6" class="text-center py-4 text-muted">No milestones recorded</td></tr>` : history.map(h => `
                <tr>
                  <td class="fw-bold">${Components.formatDate(h.Date)}</td>
                  <td><span class="badge bg-secondary">${h.Category}</span></td>
                  <td class="fw-bold text-primary">${h.Title}</td>
                  <td>${h.Description || '—'}</td>
                  <td>${h.VendorName}</td>
                  <td>${h.Amount ? `Rs. ${parseFloat(h.Amount).toLocaleString('en-IN')}` : '—'}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;
  },

  // 14. User Accounts View
  async renderUsersView(container) {
    const user = AuthManager.getCurrentUser();
    if (user.Role !== 'ADMIN') {
      container.innerHTML = `<div class="alert alert-danger">Access Denied</div>`;
      return;
    }

    const res = await ApiService.get('/api/users');
    const users = res.success ? res.data : [];

    container.innerHTML = `
      <div class="d-flex justify-content-between align-items-center mb-4">
        <div><h3 class="fw-bold mb-1">User Account Directory</h3><p class="text-muted mb-0">Individual logins mapped to Firebase UIDs</p></div>
        <button class="btn btn-primary btn-sm" onclick="App.openCreateUserModal()"><i class="bi bi-person-plus-fill me-1"></i> Provision Account</button>
      </div>

      <div class="s360-card overflow-hidden">
        <div class="table-responsive">
          <table class="table table-hover align-middle mb-0">
            <thead class="table-light"><tr><th>Name</th><th>Email / Contact</th><th>Role</th><th>Profile Type</th><th>Flat</th><th>Status</th><th>Action</th></tr></thead>
            <tbody>
              ${users.map(u => `
                <tr>
                  <td><div class="fw-bold">${u.Name}</div><div class="small text-muted font-monospace">${u.UserID}</div></td>
                  <td><div>${u.Email || '—'}</div><div class="small text-muted">${u.Mobile || '—'}</div></td>
                  <td>${Components.renderRoleBadge(u.Role)}</td>
                  <td><span class="badge bg-light text-dark border">${u.ProfileType}</span></td>
                  <td>${u.FlatID ? `<span class="badge bg-info-subtle text-info border">${u.FlatID}</span>` : '—'}</td>
                  <td>${u.Status === 'ACTIVE' ? '<span class="badge bg-success">ACTIVE</span>' : '<span class="badge bg-danger">INACTIVE</span>'}</td>
                  <td>
                    ${u.Status === 'ACTIVE' ? `<button class="btn btn-outline-danger btn-sm" onclick="App.deactivateUser('${u.UserID}', '${u.Name}')">Deactivate</button>` : '<span class="text-muted small">Deactivated</span>'}
                  </td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;
  },

  // 15. Audit Log View
  async renderAuditView(container) {
    const user = AuthManager.getCurrentUser();
    if (user.Role !== 'ADMIN') {
      container.innerHTML = `<div class="alert alert-danger">Access Denied</div>`;
      return;
    }

    const res = await ApiService.get('/api/audit/logs');
    const logs = res.success ? res.data : [];

    container.innerHTML = `
      <div class="d-flex justify-content-between align-items-center mb-4">
        <div><h3 class="fw-bold mb-1">Append-Only Audit Trail</h3><p class="text-muted mb-0">Chronological security and compliance log of all system actions</p></div>
      </div>

      <div class="s360-card overflow-hidden">
        <div class="table-responsive">
          <table class="table table-hover align-middle mb-0 small">
            <thead class="table-light"><tr><th>Timestamp</th><th>User / Role</th><th>Action</th><th>Module</th><th>Record ID</th><th>Result</th><th>Details</th></tr></thead>
            <tbody>
              ${logs.map(l => `
                <tr>
                  <td class="text-nowrap font-monospace">${Components.formatDateTime(l.Timestamp)}</td>
                  <td><div class="fw-bold">${l.UserID}</div><div>${Components.renderRoleBadge(l.Role)}</div></td>
                  <td><span class="badge bg-secondary font-monospace">${l.Action}</span></td>
                  <td><span class="badge bg-light text-dark border">${l.Module}</span></td>
                  <td class="font-monospace text-muted">${l.RecordID || '—'}</td>
                  <td>${l.Result === 'SUCCESS' ? '<span class="badge bg-success">SUCCESS</span>' : '<span class="badge bg-danger">FAIL</span>'}</td>
                  <td class="text-break">${l.Details || '—'}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;
  },

  // 16. Settings & Backups View (Phase 7 Integration)
  async renderSettingsView(container) {
    const user = AuthManager.getCurrentUser();
    if (user.Role !== 'ADMIN') {
      container.innerHTML = `<div class="alert alert-danger">Access Denied</div>`;
      return;
    }

    const cfg = this.societyConfig || {};
    const backupRes = await ApiService.get('/api/backup');
    const backups = backupRes.success ? backupRes.data : [];

    container.innerHTML = `
      <div class="d-flex justify-content-between align-items-center mb-4">
        <div><h3 class="fw-bold mb-1">Society Configuration & Master Settings</h3><p class="text-muted mb-0">System configuration, Google Drive settings, and disaster recovery</p></div>
      </div>

      <div class="row g-4 mb-4">
        <div class="col-md-7">
          <div class="s360-card p-4">
            <h5 class="fw-bold text-primary mb-3">General Information</h5>
            <form id="society-config-form" onsubmit="App.saveSocietyConfig(event)">
              <div class="mb-3">
                <label class="form-label fw-bold">Society Name</label>
                <input type="text" class="form-control" name="SocietyName" value="${cfg.SocietyName || ''}" required>
              </div>
              <div class="row g-3 mb-3">
                <div class="col-md-6"><label class="form-label fw-bold">Primary Contact</label><input type="text" class="form-control" name="Contact" value="${cfg.Contact || ''}" required></div>
                <div class="col-md-6"><label class="form-label fw-bold">Official Email</label><input type="email" class="form-control" name="Email" value="${cfg.Email || ''}" required></div>
              </div>
              <div class="mb-3"><label class="form-label fw-bold">Address</label><input type="text" class="form-control" name="Address" value="${cfg.Address || ''}" required></div>
              <div class="row g-3 mb-3">
                <div class="col-md-4"><label class="form-label fw-bold">City</label><input type="text" class="form-control" name="City" value="${cfg.City || ''}" required></div>
                <div class="col-md-4"><label class="form-label fw-bold">State</label><input type="text" class="form-control" name="State" value="${cfg.State || ''}" required></div>
                <div class="col-md-4"><label class="form-label fw-bold">PIN Code</label><input type="text" class="form-control" name="PINCode" value="${cfg.PINCode || ''}" required></div>
              </div>
              <div class="mb-3"><label class="form-label fw-bold">TimeZone</label><input type="text" class="form-control" name="TimeZone" value="${cfg.TimeZone || 'Asia/Kolkata'}" required></div>
              <button type="submit" class="btn btn-primary"><i class="bi bi-save me-1"></i> Save Changes</button>
            </form>
          </div>
        </div>

        <div class="col-md-5">
          <div class="s360-card p-4 h-100">
            <h5 class="fw-bold mb-3"><i class="bi bi-shield-check text-primary me-2"></i>Database Backup & Recovery</h5>
            <p class="text-muted small">Automatic 30-day snapshot archives stored in private Google Drive folder <code>Database_Backups/</code></p>
            <button class="btn btn-primary w-100 mb-3" onclick="App.triggerManualBackup()">
              <i class="bi bi-cloud-arrow-up-fill me-1"></i> Create Database Backup Now
            </button>

            <h6 class="fw-bold small mb-2">Available Backups (${backups.length})</h6>
            <div class="border rounded p-2 bg-light small" style="max-height: 220px; overflow-y: auto;">
              ${backups.length === 0 ? '<div class="text-muted py-2 text-center">No backups recorded yet</div>' : backups.map(b => `
                <div class="d-flex justify-content-between align-items-center mb-2 pb-2 border-bottom">
                  <div>
                    <div class="fw-bold">${b.BackupID}</div>
                    <div class="text-muted" style="font-size: 0.75rem;">${Components.formatDateTime(b.CreatedAt)} (${b.FileSize || 'N/A'})</div>
                  </div>
                  <button class="btn btn-outline-warning btn-sm py-0 px-2" onclick="App.restoreDatabaseBackup('${b.BackupID}')">Restore</button>
                </div>
              `).join('')}
            </div>
          </div>
        </div>
      </div>
    `;
  },

  async triggerManualBackup() {
    Components.showToast('Creating database backup archive...', 'info');
    const res = await ApiService.post('/api/backup', {});
    if (res.success) {
      Components.showToast('Database backup completed successfully', 'success');
      this.renderSettingsView(document.getElementById('view-container'));
    } else {
      Components.showToast(res.message || 'Backup failed', 'error');
    }
  },

  async restoreDatabaseBackup(backupId) {
    if (!confirm(`CAUTION: Are you sure you want to restore database from backup ${backupId}? All current tables will be restored to this snapshot.`)) return;

    Components.showToast('Restoring database snapshot...', 'info');
    const res = await ApiService.post(`/api/backup/restore/${backupId}`, {});
    if (res.success) {
      Components.showToast('Database successfully restored from backup snapshot', 'success');
      this.navigate('dashboard');
    } else {
      Components.showToast(res.message || 'Restoration failed', 'error');
    }
  },

  // Modal Handlers
  openCreateBuildingModal() {
    const modalEl = document.getElementById('general-modal');
    modalEl.querySelector('.modal-dialog').className = 'modal-dialog modal-dialog-centered';
    document.getElementById('general-modal-title').textContent = 'Add Building / Wing';
    document.getElementById('general-modal-body').innerHTML = `
      <form onsubmit="App.handleCreateBuilding(event)">
        <div class="mb-3"><label class="form-label fw-bold">Building Name</label><input type="text" class="form-control" name="BuildingName" placeholder="e.g. Wing C (Ruby)" required></div>
        <div class="mb-3"><label class="form-label fw-bold">Total Floors</label><input type="number" class="form-control" name="TotalFloors" value="7" min="1" max="100" required></div>
        <div class="d-flex justify-content-end gap-2"><button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Cancel</button><button type="submit" class="btn btn-primary">Create Building</button></div>
      </form>
    `;
    new bootstrap.Modal(modalEl).show();
  },

  async handleCreateBuilding(event) {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.target).entries());
    const res = await ApiService.post('/api/buildings', data);
    if (res.success) {
      bootstrap.Modal.getInstance(document.getElementById('general-modal')).hide();
      Components.showToast('Wing created successfully', 'success');
      this.renderFlatsView(document.getElementById('view-container'));
    } else {
      Components.showToast(res.message || 'Failed to create wing', 'error');
    }
  },

  openEditBuildingModal(buildingId, encodedName, totalFloors) {
    const buildingName = decodeURIComponent(encodedName);
    const modalEl = document.getElementById('general-modal');
    modalEl.querySelector('.modal-dialog').className = 'modal-dialog modal-dialog-centered';
    document.getElementById('general-modal-title').textContent = 'Edit Wing / Building';
    document.getElementById('general-modal-body').innerHTML = `
      <form onsubmit="App.handleUpdateBuilding(event, '${buildingId}')">
        <div class="mb-3">
          <label class="form-label fw-bold">Wing / Building Name</label>
          <input type="text" class="form-control" name="BuildingName" value="${buildingName}" required>
        </div>
        <div class="mb-3">
          <label class="form-label fw-bold">Total Floors</label>
          <input type="number" class="form-control" name="TotalFloors" value="${totalFloors || 7}" min="1" max="100" required>
        </div>
        <div class="d-flex justify-content-end gap-2">
          <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Cancel</button>
          <button type="submit" class="btn btn-primary">Save Changes</button>
        </div>
      </form>
    `;
    new bootstrap.Modal(modalEl).show();
  },

  async handleUpdateBuilding(event, buildingId) {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.target).entries());
    const res = await ApiService.put(`/api/buildings/${buildingId}`, data);
    if (res.success) {
      bootstrap.Modal.getInstance(document.getElementById('general-modal')).hide();
      Components.showToast('Wing updated successfully', 'success');
      this.renderFlatsView(document.getElementById('view-container'));
    } else {
      Components.showToast(res.message || 'Failed to update wing', 'error');
    }
  },

  openDeleteBuildingModal(buildingId, encodedName, flatCount) {
    const buildingName = decodeURIComponent(encodedName);
    const modalEl = document.getElementById('general-modal');
    modalEl.querySelector('.modal-dialog').className = 'modal-dialog modal-dialog-centered';
    document.getElementById('general-modal-title').innerHTML = `<i class="bi bi-exclamation-triangle-fill text-danger me-2"></i>Remove Wing: ${buildingName}`;

    if (flatCount > 0) {
      document.getElementById('general-modal-body').innerHTML = `
        <div class="alert alert-warning">
          <div class="fw-bold mb-1"><i class="bi bi-info-circle me-1"></i>Active Flats Warning</div>
          Wing <strong>"${buildingName}"</strong> currently contains <strong>${flatCount} registered flat(s)</strong>.
        </div>
        <p class="text-secondary small">
          If any of these flats have active legal owners or residents, removal will be automatically blocked to protect your records.
          If all flats are vacant and unassigned, you may remove the wing and delete those empty flat records.
        </p>
        <div class="form-check p-3 bg-light rounded border border-danger-subtle mb-3">
          <input class="form-check-input" type="checkbox" id="confirm-remove-flats">
          <label class="form-check-label text-danger fw-semibold small" for="confirm-remove-flats">
            I confirm that I want to remove Wing "${buildingName}" and delete all its unassigned flats
          </label>
        </div>
        <div class="d-flex justify-content-end gap-2">
          <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Cancel</button>
          <button type="button" class="btn btn-danger" onclick="App.handleDeleteBuilding('${buildingId}', true)">
            <i class="bi bi-trash me-1"></i>Remove Wing & Flats
          </button>
        </div>
      `;
    } else {
      document.getElementById('general-modal-body').innerHTML = `
        <p>Are you sure you want to permanently remove Wing <strong>"${buildingName}"</strong>?</p>
        <p class="text-muted small">This wing has no registered flats and will be cleanly removed.</p>
        <div class="d-flex justify-content-end gap-2">
          <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Cancel</button>
          <button type="button" class="btn btn-danger" onclick="App.handleDeleteBuilding('${buildingId}', false)">
            <i class="bi bi-trash me-1"></i>Yes, Remove Wing
          </button>
        </div>
      `;
    }

    new bootstrap.Modal(modalEl).show();
  },

  async handleDeleteBuilding(buildingId, hasFlats) {
    if (hasFlats) {
      const checkbox = document.getElementById('confirm-remove-flats');
      if (checkbox && !checkbox.checked) {
        Components.showToast('Please check the confirmation box to proceed with removal', 'error');
        return;
      }
    }

    const res = await ApiService.delete(`/api/buildings/${buildingId}?removeFlats=${hasFlats}`);
    if (res.success) {
      bootstrap.Modal.getInstance(document.getElementById('general-modal')).hide();
      Components.showToast(res.message || 'Wing removed successfully', 'success');
      this.renderFlatsView(document.getElementById('view-container'));
    } else {
      Components.showToast(res.message || 'Failed to remove wing', 'error');
    }
  },

  async openCreateFlatModal() {
    const bldRes = await ApiService.get('/api/buildings');
    const buildings = bldRes.success ? bldRes.data : [];

    const modalEl = document.getElementById('general-modal');
    modalEl.querySelector('.modal-dialog').className = 'modal-dialog modal-dialog-centered';
    document.getElementById('general-modal-title').textContent = 'Register New Flat';
    document.getElementById('general-modal-body').innerHTML = `
      <form onsubmit="App.handleCreateFlat(event)">
        <div class="mb-3">
          <label class="form-label fw-bold">Building</label>
          <select class="form-select" name="BuildingID" required>
            ${buildings.map(b => `<option value="${b.BuildingID}">${b.BuildingName}</option>`).join('')}
          </select>
        </div>
        <div class="row g-3 mb-3">
          <div class="col-md-6"><label class="form-label fw-bold">Flat Number</label><input type="text" class="form-control" name="FlatNumber" placeholder="e.g. A-301" required></div>
          <div class="col-md-6"><label class="form-label fw-bold">Floor</label><input type="number" class="form-control" name="Floor" value="1" min="0" required></div>
        </div>
        <div class="row g-3 mb-3">
          <div class="col-md-6"><label class="form-label fw-bold">Type</label><select class="form-select" name="FlatType"><option value="1BHK">1BHK</option><option value="2BHK" selected>2BHK</option><option value="3BHK">3BHK</option></select></div>
          <div class="col-md-6"><label class="form-label fw-bold">Occupancy</label><select class="form-select" name="OccupancyStatus"><option value="VACANT" selected>VACANT</option><option value="OWNER_OCCUPIED">OWNER_OCCUPIED</option><option value="TENANT_OCCUPIED">TENANT_OCCUPIED</option></select></div>
        </div>
        <div class="d-flex justify-content-end gap-2"><button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Cancel</button><button type="submit" class="btn btn-primary">Register Flat</button></div>
      </form>
    `;
    new bootstrap.Modal(modalEl).show();
  },

  async handleCreateFlat(event) {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.target).entries());
    const res = await ApiService.post('/api/flats', data);
    if (res.success) {
      bootstrap.Modal.getInstance(document.getElementById('general-modal')).hide();
      Components.showToast('Flat registered successfully', 'success');
      this.renderFlatsView(document.getElementById('view-container'));
    } else {
      Components.showToast(res.message || 'Failed to register flat', 'error');
    }
  },

  async openEditFlatModal(flatId, encodedFlatNumber, buildingId, floor, flatType, occupancyStatus) {
    const flatNumber = decodeURIComponent(encodedFlatNumber);
    const bldRes = await ApiService.get('/api/buildings');
    const buildings = bldRes.success ? bldRes.data : [];

    const modalEl = document.getElementById('general-modal');
    modalEl.querySelector('.modal-dialog').className = 'modal-dialog modal-dialog-centered';
    document.getElementById('general-modal-title').innerHTML = `<i class="bi bi-pencil-square text-primary me-2"></i>Edit Flat: ${flatNumber}`;
    document.getElementById('general-modal-body').innerHTML = `
      <form onsubmit="App.handleUpdateFlat(event, '${flatId}')">
        <div class="mb-3">
          <label class="form-label fw-bold">Wing / Building</label>
          <select class="form-select" name="BuildingID" required>
            ${buildings.map(b => `<option value="${b.BuildingID}" ${b.BuildingID === buildingId ? 'selected' : ''}>${b.BuildingName}</option>`).join('')}
          </select>
        </div>
        <div class="row g-3 mb-3">
          <div class="col-md-6">
            <label class="form-label fw-bold">Flat Number</label>
            <input type="text" class="form-control" name="FlatNumber" value="${flatNumber}" required>
          </div>
          <div class="col-md-6">
            <label class="form-label fw-bold">Floor</label>
            <input type="number" class="form-control" name="Floor" value="${floor || 0}" min="0" required>
          </div>
        </div>
        <div class="row g-3 mb-3">
          <div class="col-md-6">
            <label class="form-label fw-bold">Flat Type</label>
            <select class="form-select" name="FlatType">
              ${['1BHK', '2BHK', '3BHK', '4BHK', 'Studio', 'Penthouse', 'Shop', 'Office', 'Other'].map(t => `<option value="${t}" ${t === flatType ? 'selected' : ''}>${t}</option>`).join('')}
            </select>
          </div>
          <div class="col-md-6">
            <label class="form-label fw-bold">Occupancy Status</label>
            <select class="form-select" name="OccupancyStatus">
              ${['VACANT', 'OWNER_OCCUPIED', 'TENANT_OCCUPIED', 'OTHER'].map(s => `<option value="${s}" ${s === occupancyStatus ? 'selected' : ''}>${s}</option>`).join('')}
            </select>
          </div>
        </div>
        <div class="d-flex justify-content-end gap-2">
          <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Cancel</button>
          <button type="submit" class="btn btn-primary">Save Changes</button>
        </div>
      </form>
    `;
    new bootstrap.Modal(modalEl).show();
  },

  async handleUpdateFlat(event, flatId) {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.target).entries());
    const res = await ApiService.put(`/api/flats/${flatId}`, data);
    if (res.success) {
      bootstrap.Modal.getInstance(document.getElementById('general-modal')).hide();
      Components.showToast('Flat updated successfully', 'success');
      this.renderFlatsView(document.getElementById('view-container'));
    } else {
      Components.showToast(res.message || 'Failed to update flat', 'error');
    }
  },

  async openDeleteFlatModal(flatId, encodedFlatNumber, encodedBldName, occupancyStatus) {
    const flatNumber = decodeURIComponent(encodedFlatNumber);
    const buildingName = decodeURIComponent(encodedBldName);

    // Fetch flat details to check active owners & tenants
    const detailsRes = await ApiService.get(`/api/flats/${flatId}/details`);
    const details = detailsRes.success ? detailsRes.data : null;

    const hasActiveOwners = details?.currentOwners && details.currentOwners.length > 0;
    const hasActiveOccupants = details?.currentOccupancy && details.currentOccupancy.Status === 'ACTIVE';

    const modalEl = document.getElementById('general-modal');
    modalEl.querySelector('.modal-dialog').className = 'modal-dialog modal-dialog-centered';
    document.getElementById('general-modal-title').innerHTML = `<i class="bi bi-trash text-danger me-2"></i>Delete Flat: ${flatNumber}`;

    if (hasActiveOwners || hasActiveOccupants) {
      document.getElementById('general-modal-body').innerHTML = `
        <div class="alert alert-danger">
          <div class="fw-bold mb-1"><i class="bi bi-shield-x me-1"></i>Cannot Delete Flat</div>
          Flat <strong>"${flatNumber}"</strong> (${buildingName}) currently has:
          <ul class="mb-1 mt-1">
            ${hasActiveOwners ? `<li><strong>${details.currentOwners.length} active legal owner(s)</strong></li>` : ''}
            ${hasActiveOccupants ? `<li><strong>Active resident / tenant occupancy</strong></li>` : ''}
          </ul>
        </div>
        <p class="text-secondary small">
          To protect legal ownership history and resident records, society rules strictly prohibit deleting flats with active owners or tenants.
          Please vacate the flat and transfer/archive ownership before deleting this flat.
        </p>
        <div class="d-flex justify-content-end">
          <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Close</button>
        </div>
      `;
    } else {
      document.getElementById('general-modal-body').innerHTML = `
        <div class="alert alert-warning">
          <i class="bi bi-exclamation-triangle-fill me-2"></i>Are you sure you want to permanently delete <strong>Flat "${flatNumber}"</strong> (${buildingName})?
        </div>
        <p class="text-muted small">
          This flat is currently vacant and unassigned. Deleting it will permanently remove the record from the flat register.
        </p>
        <div class="d-flex justify-content-end gap-2">
          <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Cancel</button>
          <button type="button" class="btn btn-danger" onclick="App.handleDeleteFlat('${flatId}')">
            <i class="bi bi-trash me-1"></i>Yes, Delete Flat
          </button>
        </div>
      `;
    }

    new bootstrap.Modal(modalEl).show();
  },

  async handleDeleteFlat(flatId) {
    const res = await ApiService.delete(`/api/flats/${flatId}`);
    if (res.success) {
      bootstrap.Modal.getInstance(document.getElementById('general-modal')).hide();
      Components.showToast('Flat deleted successfully', 'success');
      this.renderFlatsView(document.getElementById('view-container'));
    } else {
      Components.showToast(res.message || 'Failed to delete flat', 'error');
    }
  },

  async openCreateOwnerModal() {
    const modalEl = document.getElementById('general-modal');
    modalEl.querySelector('.modal-dialog').className = 'modal-dialog modal-dialog-centered';
    document.getElementById('general-modal-title').textContent = 'Register Legal Owner Profile';
    document.getElementById('general-modal-body').innerHTML = `
      <form onsubmit="App.handleCreateOwner(event)">
        <div class="mb-3"><label class="form-label fw-bold">Full Legal Name</label><input type="text" class="form-control" name="FullName" placeholder="e.g. Suresh V. Mehta" required></div>
        <div class="row g-3 mb-3">
          <div class="col-md-6"><label class="form-label fw-bold">Primary Mobile</label><input type="text" class="form-control" name="Mobile" placeholder="+91 98200 XXXXX" required></div>
          <div class="col-md-6"><label class="form-label fw-bold">Alternate Mobile</label><input type="text" class="form-control" name="AlternateMobile"></div>
        </div>
        <div class="mb-3"><label class="form-label fw-bold">Email</label><input type="email" class="form-control" name="Email" placeholder="owner@example.com"></div>
        <div class="mb-3"><label class="form-label fw-bold">Address</label><input type="text" class="form-control" name="Address" placeholder="Permanent address"></div>
        <div class="d-flex justify-content-end gap-2"><button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Cancel</button><button type="submit" class="btn btn-primary">Save Owner Profile</button></div>
      </form>
    `;
    new bootstrap.Modal(modalEl).show();
  },

  async handleCreateOwner(event) {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.target).entries());
    const res = await ApiService.post('/api/owners', data);
    if (res.success) {
      bootstrap.Modal.getInstance(document.getElementById('general-modal')).hide();
      Components.showToast('Owner profile registered', 'success');
      this.renderOwnersView(document.getElementById('view-container'));
    } else {
      Components.showToast(res.message || 'Failed to register owner', 'error');
    }
  },

  async openEditOwnerModal(ownerId) {
    const res = await ApiService.get(`/api/owners/${ownerId}`);
    if (!res.success || !res.data) {
      Components.showToast(res.message || 'Failed to load owner profile', 'error');
      return;
    }
    const owner = res.data;

    const modalEl = document.getElementById('general-modal');
    modalEl.querySelector('.modal-dialog').className = 'modal-dialog modal-dialog-centered modal-lg';
    document.getElementById('general-modal-title').innerHTML = `<i class="bi bi-pencil-square text-primary me-2"></i>Edit Legal Owner Profile: ${owner.FullName}`;
    document.getElementById('general-modal-body').innerHTML = `
      <form onsubmit="App.handleUpdateOwner(event, '${ownerId}')">
        <div class="mb-3">
          <label class="form-label fw-bold">Full Legal Name</label>
          <input type="text" class="form-control" name="FullName" value="${owner.FullName || ''}" required>
        </div>
        <div class="row g-3 mb-3">
          <div class="col-md-6">
            <label class="form-label fw-bold">Primary Mobile</label>
            <input type="text" class="form-control" name="Mobile" value="${owner.Mobile || ''}" required>
          </div>
          <div class="col-md-6">
            <label class="form-label fw-bold">Alternate Mobile</label>
            <input type="text" class="form-control" name="AlternateMobile" value="${owner.AlternateMobile || ''}">
          </div>
        </div>
        <div class="row g-3 mb-3">
          <div class="col-md-6">
            <label class="form-label fw-bold">Email Address</label>
            <input type="email" class="form-control" name="Email" value="${owner.Email || ''}">
          </div>
          <div class="col-md-6">
            <label class="form-label fw-bold">Status</label>
            <select class="form-select" name="Status">
              <option value="ACTIVE" ${owner.Status === 'ACTIVE' ? 'selected' : ''}>ACTIVE</option>
              <option value="INACTIVE" ${owner.Status === 'INACTIVE' ? 'selected' : ''}>INACTIVE</option>
            </select>
          </div>
        </div>
        <div class="mb-3">
          <label class="form-label fw-bold">Permanent / Registered Address</label>
          <input type="text" class="form-control" name="Address" value="${owner.Address || ''}">
        </div>
        <div class="mb-3">
          <label class="form-label fw-bold">Reason for Change / Remarks <span class="text-muted fw-normal small">(Recorded in Profile History)</span></label>
          <input type="text" class="form-control" name="Remarks" placeholder="e.g. Corrected contact number / Updated email">
        </div>
        <div class="d-flex justify-content-end gap-2">
          <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Cancel</button>
          <button type="submit" class="btn btn-primary"><i class="bi bi-save me-1"></i>Save Changes</button>
        </div>
      </form>
    `;
    new bootstrap.Modal(modalEl).show();
  },

  async handleUpdateOwner(event, ownerId) {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.target).entries());
    const res = await ApiService.put(`/api/owners/${ownerId}`, data);
    if (res.success) {
      bootstrap.Modal.getInstance(document.getElementById('general-modal')).hide();
      Components.showToast('Owner profile updated successfully', 'success');
      this.renderOwnersView(document.getElementById('view-container'));
    } else {
      Components.showToast(res.message || 'Failed to update owner profile', 'error');
    }
  },

  openDeleteOwnerModal(ownerId, encodedFullName) {
    const ownerName = decodeURIComponent(encodedFullName);
    const modalEl = document.getElementById('general-modal');
    modalEl.querySelector('.modal-dialog').className = 'modal-dialog modal-dialog-centered';
    document.getElementById('general-modal-title').innerHTML = `<i class="bi bi-trash text-danger me-2"></i>Delete Owner Profile: ${ownerName}`;
    document.getElementById('general-modal-body').innerHTML = `
      <div id="delete-owner-error-container" class="mb-3 d-none"></div>
      <div class="alert alert-warning">
        <i class="bi bi-exclamation-triangle-fill me-2"></i>Are you sure you want to delete Owner Profile <strong>"${ownerName}"</strong>?
      </div>
      <p class="text-secondary small">
        This action will permanently delete the owner profile from the Legal Owner Directory.
        <br><br>
        <strong>Protection Rule:</strong> If this owner currently holds active legal ownership of any flat in Greenwood Palms CHS, deletion will be <em>strictly blocked</em> by the system to preserve property title integrity.
      </p>
      <div class="d-flex justify-content-end gap-2">
        <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Cancel</button>
        <button type="button" class="btn btn-danger" onclick="App.handleDeleteOwner('${ownerId}')">
          <i class="bi bi-trash me-1"></i>Yes, Delete Profile
        </button>
      </div>
    `;
    new bootstrap.Modal(modalEl).show();
  },

  async handleDeleteOwner(ownerId) {
    const res = await ApiService.delete(`/api/owners/${ownerId}`);
    if (res.success) {
      bootstrap.Modal.getInstance(document.getElementById('general-modal')).hide();
      Components.showToast(res.message || 'Owner profile deleted successfully', 'success');
      this.renderOwnersView(document.getElementById('view-container'));
    } else {
      const errContainer = document.getElementById('delete-owner-error-container');
      if (errContainer) {
        errContainer.className = 'alert alert-danger mb-3';
        errContainer.innerHTML = `<div class="fw-bold mb-1"><i class="bi bi-shield-x me-1"></i>Cannot Delete Owner</div>${res.message}`;
      } else {
        Components.showToast(res.message || 'Failed to delete owner profile', 'error');
      }
    }
  },

  async openOwnerHistoryModal(ownerId, encodedFullName) {
    const ownerName = decodeURIComponent(encodedFullName);
    const res = await ApiService.get(`/api/owners/${ownerId}/history`);
    const history = res.success ? (res.data || []) : [];

    const modalEl = document.getElementById('general-modal');
    modalEl.querySelector('.modal-dialog').className = 'modal-dialog modal-dialog-centered modal-lg';
    document.getElementById('general-modal-title').innerHTML = `<i class="bi bi-clock-history text-info me-2"></i>Profile Change History: ${ownerName}`;

    if (history.length === 0) {
      document.getElementById('general-modal-body').innerHTML = `
        <div class="text-center py-4 text-muted">
          <i class="bi bi-journal-text fs-1 text-secondary mb-2 d-block"></i>
          <h5>No Profile Edits Recorded</h5>
          <p class="small mb-0">Original profile records are maintained without modifications.</p>
        </div>
        <div class="d-flex justify-content-end mt-3">
          <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Close</button>
        </div>
      `;
    } else {
      document.getElementById('general-modal-body').innerHTML = `
        <div class="alert alert-info py-2 small mb-3">
          <i class="bi bi-info-circle me-1"></i> Every modification to legal owner details is permanently timestamped and logged for statutory audit.
        </div>
        <div class="table-responsive">
          <table class="table table-sm table-bordered align-middle mb-0">
            <thead class="table-light">
              <tr>
                <th>Date & Time</th>
                <th>Field Changed</th>
                <th>Previous Value</th>
                <th>New Value</th>
                <th>Changed By</th>
                <th>Remarks</th>
              </tr>
            </thead>
            <tbody>
              ${history.map(h => `
                <tr>
                  <td class="small text-nowrap">${new Date(h.ChangedAt).toLocaleString()}</td>
                  <td><span class="badge bg-secondary font-monospace">${h.FieldName}</span></td>
                  <td class="small text-danger text-break">${h.OldValue || '<span class="text-muted italic">empty</span>'}</td>
                  <td class="small text-success fw-bold text-break">${h.NewValue || '<span class="text-muted italic">empty</span>'}</td>
                  <td class="small">${h.ChangedBy || 'ADMIN'}</td>
                  <td class="small text-muted">${h.Remarks || '—'}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
        <div class="d-flex justify-content-end mt-3">
          <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Close</button>
        </div>
      `;
    }

    new bootstrap.Modal(modalEl).show();
  },

  async openTransferOwnershipModal(flatId, flatNumber) {
    const [ownersRes, currOwnRes] = await Promise.all([
      ApiService.get('/api/owners'),
      ApiService.get(`/api/flats/${flatId}/ownership`)
    ]);

    const allOwners = ownersRes.success ? ownersRes.data : [];
    const currentOwners = currOwnRes.success ? currOwnRes.data.currentOwners : [];

    const modalEl = document.getElementById('general-modal');
    modalEl.querySelector('.modal-dialog').className = 'modal-dialog modal-dialog-centered modal-lg';
    document.getElementById('general-modal-title').innerHTML = `<i class="bi bi-arrow-left-right text-warning me-2"></i>Transfer Ownership — Flat ${flatNumber}`;
    document.getElementById('general-modal-body').innerHTML = `
      <form onsubmit="App.handleTransferOwnership(event, '${flatId}')">
        <div class="p-3 bg-light rounded border mb-3">
          <div class="fw-bold mb-1">Previous Owners to be Replaced:</div>
          <div class="small text-muted">${currentOwners.length === 0 ? 'No active owners' : currentOwners.map(o => `${o.FullName} (${o.OwnershipShare}% - ${o.IsPrimaryOwner === 'TRUE' ? 'Primary' : 'Joint'})`).join(', ')}</div>
          <div class="small text-info mt-1"><i class="bi bi-info-circle me-1"></i> Historical records will be closed with transfer date. Current tenants remain unaffected.</div>
        </div>

        <div class="row g-3 mb-3">
          <div class="col-md-6">
            <label class="form-label fw-bold">Transfer Type</label>
            <select class="form-select" name="transferType" required>
              <option value="SALE" selected>SALE</option>
              <option value="GIFT">GIFT</option>
              <option value="INHERITANCE">INHERITANCE</option>
              <option value="FAMILY_TRANSFER">FAMILY_TRANSFER</option>
            </select>
          </div>
          <div class="col-md-6"><label class="form-label fw-bold">Effective Date</label><input type="date" class="form-control" name="transferDate" value="${new Date().toISOString().split('T')[0]}" required></div>
        </div>

        <div class="mb-3">
          <div class="d-flex justify-content-between align-items-center mb-2">
            <label class="form-label fw-bold mb-0">New Owners (Joint Ownership Supported)</label>
            <button type="button" class="btn btn-outline-primary btn-sm" onclick="App.addOwnerRow()"><i class="bi bi-plus-lg me-1"></i> Add Joint Owner</button>
          </div>
          <div id="new-owners-rows">
            <div class="owner-entry-row row g-2 align-items-center mb-2 p-2 bg-light rounded border">
              <div class="col-md-5">
                <select class="form-select form-select-sm owner-select" required onchange="App.calculateOwnershipSum()">
                  <option value="">-- Choose Owner --</option>
                  ${allOwners.map(o => `<option value="${o.OwnerID}">${o.FullName} (${o.Mobile})</option>`).join('')}
                </select>
              </div>
              <div class="col-md-3"><input type="number" class="form-control form-select-sm owner-share" value="100" min="1" max="100" required onchange="App.calculateOwnershipSum()"></div>
              <div class="col-md-3"><div class="form-check mt-1"><input class="form-check-input owner-primary-radio" type="radio" name="primaryOwnerRadio" checked><label class="form-check-label small fw-semibold">Primary</label></div></div>
              <div class="col-md-1 text-end"><button type="button" class="btn btn-outline-danger btn-sm" disabled><i class="bi bi-trash"></i></button></div>
            </div>
          </div>
          <div class="d-flex justify-content-between align-items-center p-2 mt-2 bg-white rounded border">
            <span class="small fw-bold">Total Ownership Percentage:</span>
            <span id="ownership-sum-badge" class="badge bg-success fs-6">100% ✓</span>
          </div>
        </div>

        <div class="d-flex justify-content-end gap-2 mt-4">
          <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Cancel</button>
          <button type="submit" class="btn btn-warning fw-semibold"><i class="bi bi-check2-circle me-1"></i> Execute Transfer</button>
        </div>
      </form>
    `;

    window._societyOwners = allOwners;
    new bootstrap.Modal(modalEl).show();
  },

  addOwnerRow() {
    const container = document.getElementById('new-owners-rows');
    if (!container || !window._societyOwners) return;

    const row = document.createElement('div');
    row.className = 'owner-entry-row row g-2 align-items-center mb-2 p-2 bg-light rounded border';
    row.innerHTML = `
      <div class="col-md-5">
        <select class="form-select form-select-sm owner-select" required onchange="App.calculateOwnershipSum()">
          <option value="">-- Choose Owner --</option>
          ${window._societyOwners.map(o => `<option value="${o.OwnerID}">${o.FullName} (${o.Mobile})</option>`).join('')}
        </select>
      </div>
      <div class="col-md-3"><input type="number" class="form-control form-select-sm owner-share" value="50" min="1" max="100" required onchange="App.calculateOwnershipSum()"></div>
      <div class="col-md-3"><div class="form-check mt-1"><input class="form-check-input owner-primary-radio" type="radio" name="primaryOwnerRadio"><label class="form-check-label small fw-semibold">Primary</label></div></div>
      <div class="col-md-1 text-end"><button type="button" class="btn btn-outline-danger btn-sm" onclick="this.closest('.owner-entry-row').remove(); App.calculateOwnershipSum();"><i class="bi bi-trash"></i></button></div>
    `;
    container.appendChild(row);
    this.calculateOwnershipSum();
  },

  calculateOwnershipSum() {
    const shares = Array.from(document.querySelectorAll('.owner-share')).map(el => parseFloat(el.value) || 0);
    const sum = shares.reduce((a, b) => a + b, 0);
    const badge = document.getElementById('ownership-sum-badge');
    if (!badge) return;

    if (Math.abs(sum - 100) < 0.01) {
      badge.className = 'badge bg-success fs-6';
      badge.textContent = `${sum}% ✓`;
    } else {
      badge.className = 'badge bg-danger fs-6';
      badge.textContent = `${sum}% (Must equal 100%)`;
    }
  },

  async handleTransferOwnership(event, flatId) {
    event.preventDefault();
    const form = event.target;
    const transferType = form.elements['transferType'].value;
    const transferDate = form.elements['transferDate'].value;

    const rows = Array.from(document.querySelectorAll('.owner-entry-row'));
    const newOwners = [];
    for (const r of rows) {
      const select = r.querySelector('.owner-select');
      const share = r.querySelector('.owner-share');
      const radio = r.querySelector('.owner-primary-radio');
      if (!select.value) {
        Components.showToast('Please select all new owners', 'error');
        return;
      }
      newOwners.push({
        OwnerID: select.value,
        OwnershipShare: parseFloat(share.value),
        IsPrimaryOwner: radio.checked
      });
    }

    const res = await ApiService.post(`/api/flats/${flatId}/ownership/transfer`, {
      transferType,
      transferDate,
      newOwners
    });

    if (res.success) {
      bootstrap.Modal.getInstance(document.getElementById('general-modal')).hide();
      Components.showToast('Ownership transferred successfully! Tenancies preserved.', 'success');
      this.openFlatDetailModal(flatId);
    } else {
      Components.showToast(res.message || 'Transfer failed', 'error');
    }
  },

  // Gate Modal Handlers
  async openRegisterVisitorModal() {
    const [bldRes, flatRes] = await Promise.all([
      ApiService.get('/api/buildings'),
      ApiService.get('/api/flats')
    ]);

    const buildings = bldRes.success ? bldRes.data : [];
    const flats = flatRes.success ? flatRes.data : [];

    const modalEl = document.getElementById('general-modal');
    modalEl.querySelector('.modal-dialog').className = 'modal-dialog modal-dialog-centered modal-lg';
    document.getElementById('general-modal-title').innerHTML = `<i class="bi bi-shield-check text-primary me-2"></i>Gate Visitor Check-In`;
    document.getElementById('general-modal-body').innerHTML = `
      <form onsubmit="App.handleRegisterVisitor(event)">
        <div class="p-3 bg-light rounded border mb-3">
          <div class="row g-2">
            <div class="col-md-6">
              <label class="form-label small fw-bold">Select Building</label>
              <select class="form-select form-select-sm" onchange="App.filterFlatsForGate(this.value)">
                <option value="">-- All Wings --</option>
                ${buildings.map(b => `<option value="${b.BuildingID}">${b.BuildingName}</option>`).join('')}
              </select>
            </div>
            <div class="col-md-6">
              <label class="form-label small fw-bold">Select Destination Flat <span class="text-danger">*</span></label>
              <select class="form-select form-select-sm" id="gate-flat-select" name="flatId" required onchange="App.handleFlatSelectInVisitorModal(this.value)">
                <option value="">-- Select Flat --</option>
                ${flats.map(f => `<option value="${f.FlatID}" data-bld="${f.BuildingID}">${f.FlatNumber} (${f.OccupancyStatus})</option>`).join('')}
              </select>
            </div>
          </div>
        </div>

        <div id="gate-flat-contact-card" class="mb-3" style="display: none;"></div>

        <div class="row g-3 mb-3">
          <div class="col-md-6"><label class="form-label fw-bold">Visitor Full Name</label><input type="text" class="form-control" name="visitorName" placeholder="e.g. Ramesh Kumar" required></div>
          <div class="col-md-6"><label class="form-label fw-bold">Mobile</label><input type="tel" class="form-control" name="mobile" placeholder="10-digit number" required></div>
        </div>
        <div class="row g-3 mb-3">
          <div class="col-md-6"><label class="form-label fw-bold">Category</label><select class="form-select" name="visitorType"><option value="Personal visitor" selected>Personal visitor</option><option value="Delivery">Delivery</option><option value="Courier">Courier</option><option value="Cab">Cab</option><option value="Service technician">Service technician</option></select></div>
          <div class="col-md-6"><label class="form-label fw-bold">Purpose</label><input type="text" class="form-control" name="purpose" placeholder="Delivery, visit"></div>
        </div>
        <div class="d-flex justify-content-end gap-2"><button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Cancel</button><button type="submit" class="btn btn-primary btn-gate-touch"><i class="bi bi-box-arrow-in-right me-1"></i> Check In Visitor</button></div>
      </form>
    `;
    new bootstrap.Modal(modalEl).show();
  },

  filterFlatsForGate(bldId) {
    const flatSelect = document.getElementById('gate-flat-select');
    if (!flatSelect) return;
    flatSelect.querySelectorAll('option').forEach(opt => {
      if (!opt.value) return;
      opt.style.display = (!bldId || opt.getAttribute('data-bld') === bldId) ? '' : 'none';
    });
    flatSelect.value = '';
    const cardEl = document.getElementById('gate-flat-contact-card');
    if (cardEl) cardEl.style.display = 'none';
  },

  async handleFlatSelectInVisitorModal(flatId) {
    const cardEl = document.getElementById('gate-flat-contact-card');
    if (!flatId) {
      if (cardEl) cardEl.style.display = 'none';
      return;
    }

    cardEl.style.display = 'block';
    cardEl.innerHTML = `<div class="p-2 bg-light text-center small text-muted"><div class="spinner-border spinner-border-sm text-primary me-2"></div>Looking up contacts...</div>`;

    const res = await ApiService.get(`/api/gate/lookup/${flatId}`);
    if (!res.success || !res.data) {
      cardEl.innerHTML = `<div class="alert alert-secondary small">Contact info unavailable</div>`;
      return;
    }

    const c = res.data;
    cardEl.innerHTML = `
      <div class="p-3 bg-white rounded border border-primary shadow-sm">
        <div class="d-flex justify-content-between align-items-center mb-2">
          <span class="fw-bold text-primary">Flat ${c.flatNumber} (${c.occupancyStatus})</span>
          <span class="badge bg-light text-muted border small">Section 8.2 Calling Optional</span>
        </div>
        <div class="row g-2">
          <div class="col-md-6">
            <div class="p-2 bg-light rounded border">
              <div class="small fw-bold"><i class="bi bi-person-fill text-primary me-1"></i>Primary Resident</div>
              ${c.primaryResident ? `
                <div class="fw-semibold">${c.primaryResident.name} (${c.primaryResident.mobile || '—'})</div>
                ${c.primaryResident.mobile ? `
                  <div class="mt-1"><a href="tel:${c.primaryResident.mobile}" class="btn btn-sm btn-outline-success py-0 px-2"><i class="bi bi-telephone-outbound me-1"></i>Call</a></div>
                ` : ''}
              ` : '<div class="small text-muted">No active tenant</div>'}
            </div>
          </div>
          <div class="col-md-6">
            <div class="p-2 bg-light rounded border">
              <div class="small fw-bold"><i class="bi bi-building-check text-secondary me-1"></i>Legal Owner</div>
              ${c.primaryOwner ? `
                <div class="fw-semibold">${c.primaryOwner.name} (${c.primaryOwner.mobile || '—'})</div>
                ${c.primaryOwner.mobile ? `
                  <div class="mt-1"><a href="tel:${c.primaryOwner.mobile}" class="btn btn-sm btn-outline-primary py-0 px-2"><i class="bi bi-telephone-outbound me-1"></i>Call</a></div>
                ` : ''}
              ` : '<div class="small text-muted">No owner record</div>'}
            </div>
          </div>
        </div>
      </div>
    `;
  },

  async handleRegisterVisitor(event) {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.target).entries());
    const res = await ApiService.post('/api/gate/entry', data);
    if (res.success) {
      bootstrap.Modal.getInstance(document.getElementById('general-modal')).hide();
      Components.showToast(`Visitor ${data.visitorName} checked IN`, 'success');
      this.navigate(this.activeView);
    } else {
      Components.showToast(res.message || 'Check-in failed', 'error');
    }
  },

  async handleVisitorExit(logId) {
    if (!confirm('Confirm visitor exit?')) return;
    const res = await ApiService.post(`/api/gate/exit/${logId}`, {});
    if (res.success) {
      Components.showToast('Visitor checked OUT', 'success');
      this.navigate(this.activeView);
    } else {
      Components.showToast(res.message || 'Check-out failed', 'error');
    }
  },

  // Service Modals
  openCreateVendorModal() {
    const modalEl = document.getElementById('general-modal');
    modalEl.querySelector('.modal-dialog').className = 'modal-dialog modal-dialog-centered modal-lg';
    document.getElementById('general-modal-title').innerHTML = '<i class="bi bi-person-plus-fill text-primary me-2"></i>Register Vendor / Contractor';
    document.getElementById('general-modal-body').innerHTML = `
      <form onsubmit="App.handleCreateVendor(event)">
        <div class="row g-3 mb-3">
          <div class="col-md-7">
            <label class="form-label fw-bold">Company / Vendor Name</label>
            <input type="text" class="form-control" name="VendorName" placeholder="e.g. Apex Elevator Solutions" required>
          </div>
          <div class="col-md-5">
            <label class="form-label fw-bold">Service Category</label>
            <select class="form-select" name="ServiceCategory">
              <option value="Lift maintenance">Lift maintenance</option>
              <option value="Electrical">Electrical</option>
              <option value="Plumbing">Plumbing</option>
              <option value="Gardening">Gardening</option>
              <option value="Housekeeping">Housekeeping</option>
              <option value="Water supply">Water supply</option>
              <option value="Fire safety">Fire safety</option>
              <option value="Generator">Generator</option>
              <option value="Civil works">Civil works</option>
              <option value="Other" selected>Other</option>
            </select>
          </div>
        </div>
        <div class="row g-3 mb-3">
          <div class="col-md-6">
            <label class="form-label fw-bold">Contact Person</label>
            <input type="text" class="form-control" name="ContactPerson" placeholder="e.g. Dinesh Sawant">
          </div>
          <div class="col-md-6">
            <label class="form-label fw-bold">Primary Mobile</label>
            <input type="text" class="form-control" name="Mobile" placeholder="+91 98200 XXXXX" required>
          </div>
        </div>
        <div class="row g-3 mb-3">
          <div class="col-md-6">
            <label class="form-label fw-bold">Alternate Mobile</label>
            <input type="text" class="form-control" name="AlternateMobile">
          </div>
          <div class="col-md-6">
            <label class="form-label fw-bold">Email Address</label>
            <input type="email" class="form-control" name="Email" placeholder="contact@vendor.com">
          </div>
        </div>
        <div class="row g-3 mb-3">
          <div class="col-md-8">
            <label class="form-label fw-bold">Office / Workshop Address</label>
            <input type="text" class="form-control" name="Address" placeholder="Full registered address">
          </div>
          <div class="col-md-4">
            <label class="form-label fw-bold">GSTIN</label>
            <input type="text" class="form-control" name="GSTNumber" placeholder="27AAAAA0000A1Z5">
          </div>
        </div>
        <div class="d-flex justify-content-end gap-2">
          <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Cancel</button>
          <button type="submit" class="btn btn-primary"><i class="bi bi-save me-1"></i>Register Vendor</button>
        </div>
      </form>
    `;
    new bootstrap.Modal(modalEl).show();
  },

  async handleCreateVendor(event) {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.target).entries());
    const res = await ApiService.post('/api/vendors', data);
    if (res.success) {
      bootstrap.Modal.getInstance(document.getElementById('general-modal')).hide();
      Components.showToast('Vendor registered successfully', 'success');
      this.renderVendorsView(document.getElementById('view-container'));
    } else {
      Components.showToast(res.message || 'Failed to create vendor', 'error');
    }
  },

  async openEditVendorModal(vendorId) {
    const res = await ApiService.get(`/api/vendors/${vendorId}`);
    if (!res.success || !res.data) {
      Components.showToast(res.message || 'Failed to load vendor details', 'error');
      return;
    }
    const vendor = res.data;
    const categories = ['Lift maintenance', 'Electrical', 'Plumbing', 'Gardening', 'Housekeeping', 'Water supply', 'Fire safety', 'Generator', 'Civil works', 'Other'];

    const modalEl = document.getElementById('general-modal');
    modalEl.querySelector('.modal-dialog').className = 'modal-dialog modal-dialog-centered modal-lg';
    document.getElementById('general-modal-title').innerHTML = `<i class="bi bi-pencil-square text-primary me-2"></i>Edit Vendor: ${vendor.VendorName}`;
    document.getElementById('general-modal-body').innerHTML = `
      <form onsubmit="App.handleUpdateVendor(event, '${vendorId}')">
        <div class="row g-3 mb-3">
          <div class="col-md-7">
            <label class="form-label fw-bold">Company / Vendor Name</label>
            <input type="text" class="form-control" name="VendorName" value="${vendor.VendorName || ''}" required>
          </div>
          <div class="col-md-5">
            <label class="form-label fw-bold">Service Category</label>
            <select class="form-select" name="ServiceCategory">
              ${categories.map(c => `<option value="${c}" ${c === vendor.ServiceCategory ? 'selected' : ''}>${c}</option>`).join('')}
            </select>
          </div>
        </div>
        <div class="row g-3 mb-3">
          <div class="col-md-6">
            <label class="form-label fw-bold">Contact Person</label>
            <input type="text" class="form-control" name="ContactPerson" value="${vendor.ContactPerson || ''}">
          </div>
          <div class="col-md-6">
            <label class="form-label fw-bold">Primary Mobile</label>
            <input type="text" class="form-control" name="Mobile" value="${vendor.Mobile || ''}" required>
          </div>
        </div>
        <div class="row g-3 mb-3">
          <div class="col-md-6">
            <label class="form-label fw-bold">Alternate Mobile</label>
            <input type="text" class="form-control" name="AlternateMobile" value="${vendor.AlternateMobile || ''}">
          </div>
          <div class="col-md-6">
            <label class="form-label fw-bold">Email Address</label>
            <input type="email" class="form-control" name="Email" value="${vendor.Email || ''}">
          </div>
        </div>
        <div class="row g-3 mb-3">
          <div class="col-md-5">
            <label class="form-label fw-bold">Office / Workshop Address</label>
            <input type="text" class="form-control" name="Address" value="${vendor.Address || ''}">
          </div>
          <div class="col-md-4">
            <label class="form-label fw-bold">GSTIN</label>
            <input type="text" class="form-control" name="GSTNumber" value="${vendor.GSTNumber || ''}">
          </div>
          <div class="col-md-3">
            <label class="form-label fw-bold">Status</label>
            <select class="form-select" name="Status">
              <option value="ACTIVE" ${vendor.Status === 'ACTIVE' ? 'selected' : ''}>ACTIVE</option>
              <option value="INACTIVE" ${vendor.Status === 'INACTIVE' ? 'selected' : ''}>INACTIVE</option>
              <option value="BLACKLISTED" ${vendor.Status === 'BLACKLISTED' ? 'selected' : ''}>BLACKLISTED</option>
            </select>
          </div>
        </div>
        <div class="d-flex justify-content-end gap-2">
          <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Cancel</button>
          <button type="submit" class="btn btn-primary"><i class="bi bi-save me-1"></i>Save Changes</button>
        </div>
      </form>
    `;
    new bootstrap.Modal(modalEl).show();
  },

  async handleUpdateVendor(event, vendorId) {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.target).entries());
    const res = await ApiService.put(`/api/vendors/${vendorId}`, data);
    if (res.success) {
      bootstrap.Modal.getInstance(document.getElementById('general-modal')).hide();
      Components.showToast('Vendor updated successfully', 'success');
      this.renderVendorsView(document.getElementById('view-container'));
    } else {
      Components.showToast(res.message || 'Failed to update vendor', 'error');
    }
  },

  openDeleteVendorModal(vendorId, encodedVendorName) {
    const vendorName = decodeURIComponent(encodedVendorName);
    const modalEl = document.getElementById('general-modal');
    modalEl.querySelector('.modal-dialog').className = 'modal-dialog modal-dialog-centered';
    document.getElementById('general-modal-title').innerHTML = `<i class="bi bi-trash text-danger me-2"></i>Delete Vendor: ${vendorName}`;
    document.getElementById('general-modal-body').innerHTML = `
      <div id="delete-vendor-error-container" class="mb-3 d-none"></div>
      <div class="alert alert-warning">
        <i class="bi bi-exclamation-triangle-fill me-2"></i>Are you sure you want to delete Vendor <strong>"${vendorName}"</strong>?
      </div>
      <p class="text-secondary small">
        This action will permanently delete this contractor from the authorized vendor directory.
        <br><br>
        <strong>Safety Protection Rule:</strong> If this vendor is currently associated with active AMC contracts or scheduled preventive maintenance tasks, deletion will be <em>strictly blocked</em> by the system to maintain service continuity and contract integrity.
      </p>
      <div class="d-flex justify-content-end gap-2">
        <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Cancel</button>
        <button type="button" class="btn btn-danger" onclick="App.handleDeleteVendor('${vendorId}')">
          <i class="bi bi-trash me-1"></i>Yes, Delete Vendor
        </button>
      </div>
    `;
    new bootstrap.Modal(modalEl).show();
  },

  async handleDeleteVendor(vendorId) {
    const res = await ApiService.delete(`/api/vendors/${vendorId}`);
    if (res.success) {
      bootstrap.Modal.getInstance(document.getElementById('general-modal')).hide();
      Components.showToast(res.message || 'Vendor deleted successfully', 'success');
      this.renderVendorsView(document.getElementById('view-container'));
    } else {
      const errContainer = document.getElementById('delete-vendor-error-container');
      if (errContainer) {
        errContainer.className = 'alert alert-danger mb-3';
        errContainer.innerHTML = `<div class="fw-bold mb-1"><i class="bi bi-shield-x me-1"></i>Cannot Delete Vendor</div>${res.message}`;
      } else {
        Components.showToast(res.message || 'Failed to delete vendor', 'error');
      }
    }
  },

  async openVendorDetailsModal(vendorId) {
    const res = await ApiService.get(`/api/vendors/${vendorId}`);
    if (!res.success || !res.data) {
      Components.showToast(res.message || 'Failed to load vendor work history', 'error');
      return;
    }
    const vendor = res.data;
    const history = vendor.history || [];

    const modalEl = document.getElementById('general-modal');
    modalEl.querySelector('.modal-dialog').className = 'modal-dialog modal-dialog-centered modal-lg';
    document.getElementById('general-modal-title').innerHTML = `
      <div class="d-flex align-items-center gap-2">
        <i class="bi bi-tools text-primary fs-4"></i>
        <span>${vendor.VendorName}</span>
        <span class="badge bg-secondary ms-2">${vendor.ServiceCategory}</span>
      </div>
    `;
    document.getElementById('general-modal-body').innerHTML = `
      <div class="row g-3 mb-3">
        <div class="col-md-4"><div class="p-2 bg-light rounded border small"><div class="text-muted">Contact Person</div><div class="fw-bold text-dark">${vendor.ContactPerson || '—'}</div></div></div>
        <div class="col-md-4"><div class="p-2 bg-light rounded border small"><div class="text-muted">Primary Mobile</div><div class="fw-bold text-dark">${vendor.Mobile}</div></div></div>
        <div class="col-md-4"><div class="p-2 bg-light rounded border small"><div class="text-muted">GSTIN</div><div class="fw-bold font-monospace">${vendor.GSTNumber || '—'}</div></div></div>
      </div>
      <h6 class="fw-bold mb-2"><i class="bi bi-clock-history me-1"></i>Service & Work History (${history.length})</h6>
      ${history.length === 0 ? `
        <div class="text-center py-4 text-muted border rounded bg-light">
          <i class="bi bi-clipboard-x fs-2 d-block mb-1 text-secondary"></i>
          No service or maintenance work logged for this vendor yet.
        </div>
      ` : `
        <div class="table-responsive border rounded">
          <table class="table table-sm table-hover align-middle mb-0">
            <thead class="table-light">
              <tr>
                <th>Date</th>
                <th>Work Description</th>
                <th>Amount (Rs.)</th>
                <th>Rating</th>
                <th>Remarks</th>
              </tr>
            </thead>
            <tbody>
              ${history.map(h => `
                <tr>
                  <td class="small text-nowrap">${h.WorkDate}</td>
                  <td class="small fw-semibold text-dark">${h.WorkDescription}</td>
                  <td class="small font-monospace">Rs. ${(Number(h.Amount) || 0).toLocaleString()}</td>
                  <td>
                    <span class="text-warning">${'★'.repeat(h.Rating || 5)}${'☆'.repeat(5 - (h.Rating || 5))}</span>
                    <span class="small text-muted ms-1">(${h.Rating || 5}/5)</span>
                  </td>
                  <td class="small text-muted">${h.Remarks || '—'}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      `}
      <div class="d-flex justify-content-end mt-3">
        <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Close</button>
      </div>
    `;
    new bootstrap.Modal(modalEl).show();
  },

  openLogVendorWorkModal(vendorId, encodedVendorName) {
    const vendorName = decodeURIComponent(encodedVendorName);
    const modalEl = document.getElementById('general-modal');
    modalEl.querySelector('.modal-dialog').className = 'modal-dialog modal-dialog-centered';
    document.getElementById('general-modal-title').innerHTML = `<i class="bi bi-plus-circle text-success me-2"></i>Log Service Work: ${vendorName}`;
    document.getElementById('general-modal-body').innerHTML = `
      <form onsubmit="App.handleLogVendorWork(event, '${vendorId}')">
        <div class="mb-3">
          <label class="form-label fw-bold">Work Date</label>
          <input type="date" class="form-control" name="WorkDate" value="${new Date().toISOString().split('T')[0]}" required>
        </div>
        <div class="mb-3">
          <label class="form-label fw-bold">Work / Job Description</label>
          <input type="text" class="form-control" name="WorkDescription" placeholder="e.g. Quarterly elevator pulley inspection and greasing" required>
        </div>
        <div class="row g-3 mb-3">
          <div class="col-md-6">
            <label class="form-label fw-bold">Invoice Amount (Rs.)</label>
            <input type="number" class="form-control" name="Amount" placeholder="0" min="0" step="any">
          </div>
          <div class="col-md-6">
            <label class="form-label fw-bold">Service Rating</label>
            <select class="form-select" name="Rating">
              <option value="5" selected>★★★★★ (5 - Excellent)</option>
              <option value="4">★★★★☆ (4 - Good)</option>
              <option value="3">★★★☆☆ (3 - Average)</option>
              <option value="2">★★☆☆☆ (2 - Poor)</option>
              <option value="1">★☆☆☆☆ (1 - Very Poor)</option>
            </select>
          </div>
        </div>
        <div class="mb-3">
          <label class="form-label fw-bold">Remarks / Inspection Notes</label>
          <input type="text" class="form-control" name="Remarks" placeholder="Optional performance feedback">
        </div>
        <div class="d-flex justify-content-end gap-2">
          <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Cancel</button>
          <button type="submit" class="btn btn-success"><i class="bi bi-check-lg me-1"></i>Record Service Work</button>
        </div>
      </form>
    `;
    new bootstrap.Modal(modalEl).show();
  },

  async handleLogVendorWork(event, vendorId) {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.target).entries());
    const res = await ApiService.post(`/api/vendors/${vendorId}/history`, data);
    if (res.success) {
      bootstrap.Modal.getInstance(document.getElementById('general-modal')).hide();
      Components.showToast('Service work logged successfully', 'success');
      this.renderVendorsView(document.getElementById('view-container'));
    } else {
      Components.showToast(res.message || 'Failed to log service work', 'error');
    }
  },

  async openCreateMaintenanceModal() {
    const vRes = await ApiService.get('/api/vendors');
    const vendors = vRes.success ? vRes.data : [];
    const categories = ['Lift maintenance', 'Fire safety', 'Water pumps', 'Electrical', 'Plumbing', 'Gardening', 'Housekeeping', 'Generator', 'Civil works', 'Other'];
    const frequencies = ['Weekly', 'Fortnightly', 'Monthly', 'Quarterly', 'Half-Yearly', 'Annually', 'As Needed'];

    const modalEl = document.getElementById('general-modal');
    modalEl.querySelector('.modal-dialog').className = 'modal-dialog modal-dialog-centered modal-lg';
    document.getElementById('general-modal-title').innerHTML = '<i class="bi bi-tools text-primary me-2"></i>Schedule Asset Maintenance Task';
    document.getElementById('general-modal-body').innerHTML = `
      <form onsubmit="App.handleCreateMaintenance(event)">
        <div class="row g-3 mb-3">
          <div class="col-md-7">
            <label class="form-label fw-bold">Asset / Equipment Name</label>
            <input type="text" class="form-control" name="AssetName" placeholder="e.g. Passenger Elevator Wing A" required>
          </div>
          <div class="col-md-5">
            <label class="form-label fw-bold">Category</label>
            <select class="form-select" name="Category">
              ${categories.map(c => `<option value="${c}">${c}</option>`).join('')}
            </select>
          </div>
        </div>
        <div class="row g-3 mb-3">
          <div class="col-md-4">
            <label class="form-label fw-bold">Service Frequency</label>
            <select class="form-select" name="Frequency">
              ${frequencies.map(f => `<option value="${f}" ${f === 'Monthly' ? 'selected' : ''}>${f}</option>`).join('')}
            </select>
          </div>
          <div class="col-md-4">
            <label class="form-label fw-bold">Next Due Date</label>
            <input type="date" class="form-control" name="NextDueDate" required>
          </div>
          <div class="col-md-4">
            <label class="form-label fw-bold">Assigned Contractor</label>
            <select class="form-select" name="VendorID">
              <option value="">-- Unassigned --</option>
              ${vendors.map(v => `<option value="${v.VendorID}">${v.VendorName} (${v.ServiceCategory})</option>`).join('')}
            </select>
          </div>
        </div>
        <div class="mb-3">
          <label class="form-label fw-bold">Asset Location / Notes</label>
          <input type="text" class="form-control" name="Location" placeholder="e.g. Wing A Ground Floor Lift Lobby">
        </div>
        <div class="mb-3">
          <label class="form-label fw-bold">Maintenance Instructions / Remarks</label>
          <input type="text" class="form-control" name="Remarks" placeholder="Optional service instructions">
        </div>
        <div class="d-flex justify-content-end gap-2">
          <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Cancel</button>
          <button type="submit" class="btn btn-primary"><i class="bi bi-calendar-check me-1"></i>Schedule Task</button>
        </div>
      </form>
    `;
    new bootstrap.Modal(modalEl).show();
  },

  async handleCreateMaintenance(event) {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.target).entries());
    const res = await ApiService.post('/api/maintenance', data);
    if (res.success) {
      bootstrap.Modal.getInstance(document.getElementById('general-modal')).hide();
      Components.showToast('Maintenance task scheduled successfully', 'success');
      this.renderMaintenanceView(document.getElementById('view-container'));
    } else {
      Components.showToast(res.message || 'Failed to schedule maintenance task', 'error');
    }
  },

  async openEditMaintenanceModal(maintenanceId) {
    const [mRes, vRes] = await Promise.all([
      ApiService.get(`/api/maintenance/${maintenanceId}`),
      ApiService.get('/api/vendors')
    ]);
    if (!mRes.success || !mRes.data) {
      Components.showToast(mRes.message || 'Failed to load task details', 'error');
      return;
    }
    const task = mRes.data;
    const vendors = vRes.success ? vRes.data : [];
    const categories = ['Lift maintenance', 'Fire safety', 'Water pumps', 'Electrical', 'Plumbing', 'Gardening', 'Housekeeping', 'Generator', 'Civil works', 'Other'];
    const frequencies = ['Weekly', 'Fortnightly', 'Monthly', 'Quarterly', 'Half-Yearly', 'Annually', 'As Needed'];

    const modalEl = document.getElementById('general-modal');
    modalEl.querySelector('.modal-dialog').className = 'modal-dialog modal-dialog-centered modal-lg';
    document.getElementById('general-modal-title').innerHTML = `<i class="bi bi-pencil-square text-primary me-2"></i>Edit Maintenance Task: ${task.AssetName}`;
    document.getElementById('general-modal-body').innerHTML = `
      <form onsubmit="App.handleUpdateMaintenance(event, '${maintenanceId}')">
        <div class="row g-3 mb-3">
          <div class="col-md-7">
            <label class="form-label fw-bold">Asset / Equipment Name</label>
            <input type="text" class="form-control" name="AssetName" value="${task.AssetName || ''}" required>
          </div>
          <div class="col-md-5">
            <label class="form-label fw-bold">Category</label>
            <select class="form-select" name="Category">
              ${categories.map(c => `<option value="${c}" ${c === task.Category ? 'selected' : ''}>${c}</option>`).join('')}
            </select>
          </div>
        </div>
        <div class="row g-3 mb-3">
          <div class="col-md-4">
            <label class="form-label fw-bold">Frequency</label>
            <select class="form-select" name="Frequency">
              ${frequencies.map(f => `<option value="${f}" ${f === task.Frequency ? 'selected' : ''}>${f}</option>`).join('')}
            </select>
          </div>
          <div class="col-md-4">
            <label class="form-label fw-bold">Next Due Date</label>
            <input type="date" class="form-control" name="NextDueDate" value="${task.NextDueDate || ''}" required>
          </div>
          <div class="col-md-4">
            <label class="form-label fw-bold">Assigned Contractor</label>
            <select class="form-select" name="VendorID">
              <option value="">-- Unassigned --</option>
              ${vendors.map(v => `<option value="${v.VendorID}" ${v.VendorID === task.VendorID ? 'selected' : ''}>${v.VendorName} (${v.ServiceCategory})</option>`).join('')}
            </select>
          </div>
        </div>
        <div class="row g-3 mb-3">
          <div class="col-md-6">
            <label class="form-label fw-bold">Asset Location</label>
            <input type="text" class="form-control" name="Location" value="${task.Location || ''}">
          </div>
          <div class="col-md-6">
            <label class="form-label fw-bold">Task Status</label>
            <select class="form-select" name="Status">
              <option value="PENDING" ${task.Status === 'PENDING' ? 'selected' : ''}>PENDING</option>
              <option value="SCHEDULED" ${task.Status === 'SCHEDULED' ? 'selected' : ''}>SCHEDULED</option>
              <option value="OVERDUE" ${task.Status === 'OVERDUE' ? 'selected' : ''}>OVERDUE</option>
              <option value="COMPLETED" ${task.Status === 'COMPLETED' ? 'selected' : ''}>COMPLETED</option>
              <option value="CANCELLED" ${task.Status === 'CANCELLED' ? 'selected' : ''}>CANCELLED</option>
            </select>
          </div>
        </div>
        <div class="mb-3">
          <label class="form-label fw-bold">Maintenance Instructions / Remarks</label>
          <input type="text" class="form-control" name="Remarks" value="${task.Remarks || ''}">
        </div>
        <div class="d-flex justify-content-end gap-2">
          <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Cancel</button>
          <button type="submit" class="btn btn-primary"><i class="bi bi-save me-1"></i>Save Changes</button>
        </div>
      </form>
    `;
    new bootstrap.Modal(modalEl).show();
  },

  async handleUpdateMaintenance(event, maintenanceId) {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.target).entries());
    const res = await ApiService.put(`/api/maintenance/${maintenanceId}`, data);
    if (res.success) {
      bootstrap.Modal.getInstance(document.getElementById('general-modal')).hide();
      Components.showToast('Maintenance task updated successfully', 'success');
      this.renderMaintenanceView(document.getElementById('view-container'));
    } else {
      Components.showToast(res.message || 'Failed to update maintenance task', 'error');
    }
  },

  openDeleteMaintenanceModal(maintenanceId, encodedAssetName) {
    const assetName = decodeURIComponent(encodedAssetName);
    const modalEl = document.getElementById('general-modal');
    modalEl.querySelector('.modal-dialog').className = 'modal-dialog modal-dialog-centered';
    document.getElementById('general-modal-title').innerHTML = `<i class="bi bi-trash text-danger me-2"></i>Delete Maintenance Task: ${assetName}`;
    document.getElementById('general-modal-body').innerHTML = `
      <div class="alert alert-warning">
        <i class="bi bi-exclamation-triangle-fill me-2"></i>Are you sure you want to delete the scheduled maintenance task for <strong>"${assetName}"</strong>?
      </div>
      <p class="text-secondary small">
        This action will permanently remove this maintenance task from the society schedule. This operation is recorded in the audit trail.
      </p>
      <div class="d-flex justify-content-end gap-2">
        <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Cancel</button>
        <button type="button" class="btn btn-danger" onclick="App.handleDeleteMaintenance('${maintenanceId}')">
          <i class="bi bi-trash me-1"></i>Yes, Delete Task
        </button>
      </div>
    `;
    new bootstrap.Modal(modalEl).show();
  },

  async handleDeleteMaintenance(maintenanceId) {
    const res = await ApiService.delete(`/api/maintenance/${maintenanceId}`);
    if (res.success) {
      bootstrap.Modal.getInstance(document.getElementById('general-modal')).hide();
      Components.showToast('Maintenance task deleted successfully', 'success');
      this.renderMaintenanceView(document.getElementById('view-container'));
    } else {
      Components.showToast(res.message || 'Failed to delete maintenance task', 'error');
    }
  },

  openCompleteMaintenanceModal(maintenanceId, encodedAssetName) {
    const assetName = decodeURIComponent(encodedAssetName);
    const modalEl = document.getElementById('general-modal');
    modalEl.querySelector('.modal-dialog').className = 'modal-dialog modal-dialog-centered';
    document.getElementById('general-modal-title').innerHTML = `<i class="bi bi-check-circle text-success me-2"></i>Record Service Completion: ${assetName}`;
    document.getElementById('general-modal-body').innerHTML = `
      <form onsubmit="App.handleCompleteMaintenance(event, '${maintenanceId}')">
        <div class="mb-3">
          <label class="form-label fw-bold">Actual Service Date</label>
          <input type="date" class="form-control" name="serviceDate" value="${new Date().toISOString().split('T')[0]}" required>
        </div>
        <div class="mb-3">
          <label class="form-label fw-bold">Next Service Due Date</label>
          <input type="date" class="form-control" name="nextDueDate" required>
        </div>
        <div class="mb-3">
          <label class="form-label fw-bold">Service Cost / Invoice Amount (Rs.)</label>
          <input type="number" class="form-control" name="cost" placeholder="0" min="0">
        </div>
        <div class="mb-3">
          <label class="form-label fw-bold">Technician Remarks / Service Notes</label>
          <input type="text" class="form-control" name="remarks" placeholder="Work performed, replaced components, etc.">
        </div>
        <div class="d-flex justify-content-end gap-2">
          <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Cancel</button>
          <button type="submit" class="btn btn-success"><i class="bi bi-check-lg me-1"></i>Mark Completed</button>
        </div>
      </form>
    `;
    new bootstrap.Modal(modalEl).show();
  },

  async handleCompleteMaintenance(event, maintenanceId) {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.target).entries());
    const res = await ApiService.post(`/api/maintenance/${maintenanceId}/complete`, data);
    if (res.success) {
      bootstrap.Modal.getInstance(document.getElementById('general-modal')).hide();
      Components.showToast('Maintenance marked completed', 'success');
      this.renderMaintenanceView(document.getElementById('view-container'));
    } else {
      Components.showToast(res.message || 'Failed to complete maintenance', 'error');
    }
  },

  async openCreateAMCModal() {
    const vRes = await ApiService.get('/api/vendors');
    const vendors = vRes.success ? vRes.data : [];

    const modalEl = document.getElementById('general-modal');
    modalEl.querySelector('.modal-dialog').className = 'modal-dialog modal-dialog-centered modal-lg';
    document.getElementById('general-modal-title').innerHTML = '<i class="bi bi-file-earmark-text text-primary me-2"></i>Register AMC Contract';
    document.getElementById('general-modal-body').innerHTML = `
      <form onsubmit="App.handleCreateAMC(event)">
        <div class="row g-3 mb-3">
          <div class="col-md-7">
            <label class="form-label fw-bold">Equipment / Asset Covered</label>
            <input type="text" class="form-control" name="Equipment" placeholder="e.g. Main Passenger Lifts (Wing A & B)" required>
          </div>
          <div class="col-md-5">
            <label class="form-label fw-bold">Contractor / Vendor</label>
            <select class="form-select" name="VendorID" required>
              <option value="">-- Select Contractor --</option>
              ${vendors.map(v => `<option value="${v.VendorID}">${v.VendorName} (${v.ServiceCategory})</option>`).join('')}
            </select>
          </div>
        </div>
        <div class="row g-3 mb-3">
          <div class="col-md-6">
            <label class="form-label fw-bold">Contract Start Date</label>
            <input type="date" class="form-control" name="StartDate" value="${new Date().toISOString().split('T')[0]}" required>
          </div>
          <div class="col-md-6">
            <label class="form-label fw-bold">Contract End Date</label>
            <input type="date" class="form-control" name="EndDate" required>
          </div>
        </div>
        <div class="row g-3 mb-3">
          <div class="col-md-6">
            <label class="form-label fw-bold">Annual Contract Amount (Rs.)</label>
            <input type="number" class="form-control" name="ContractAmount" placeholder="95000" min="0" step="any" required>
          </div>
          <div class="col-md-6">
            <label class="form-label fw-bold">Renewal Status</label>
            <select class="form-select" name="RenewalStatus">
              <option value="ACTIVE" selected>ACTIVE</option>
              <option value="EXPIRED">EXPIRED</option>
              <option value="TERMINATED">TERMINATED</option>
              <option value="RENEWED">RENEWED</option>
            </select>
          </div>
        </div>
        <div class="mb-3">
          <label class="form-label fw-bold">Scope of Coverage & Terms</label>
          <input type="text" class="form-control" name="Remarks" placeholder="e.g. Comprehensive AMC including spare parts and 24x7 breakdown support">
        </div>
        <div class="d-flex justify-content-end gap-2">
          <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Cancel</button>
          <button type="submit" class="btn btn-primary"><i class="bi bi-save me-1"></i>Register Contract</button>
        </div>
      </form>
    `;
    new bootstrap.Modal(modalEl).show();
  },

  async handleCreateAMC(event) {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.target).entries());
    const res = await ApiService.post('/api/amc', data);
    if (res.success) {
      bootstrap.Modal.getInstance(document.getElementById('general-modal')).hide();
      Components.showToast('AMC contract registered successfully', 'success');
      this.renderMaintenanceView(document.getElementById('view-container'));
    } else {
      Components.showToast(res.message || 'Failed to register AMC contract', 'error');
    }
  },

  async openEditAMCModal(amcId) {
    const [amcRes, vRes] = await Promise.all([
      ApiService.get(`/api/amc/${amcId}`),
      ApiService.get('/api/vendors')
    ]);
    if (!amcRes.success || !amcRes.data) {
      Components.showToast(amcRes.message || 'Failed to load AMC details', 'error');
      return;
    }
    const amc = amcRes.data;
    const vendors = vRes.success ? vRes.data : [];

    const modalEl = document.getElementById('general-modal');
    modalEl.querySelector('.modal-dialog').className = 'modal-dialog modal-dialog-centered modal-lg';
    document.getElementById('general-modal-title').innerHTML = `<i class="bi bi-pencil-square text-primary me-2"></i>Edit AMC Contract: ${amc.Equipment}`;
    document.getElementById('general-modal-body').innerHTML = `
      <form onsubmit="App.handleUpdateAMC(event, '${amcId}')">
        <div class="row g-3 mb-3">
          <div class="col-md-7">
            <label class="form-label fw-bold">Equipment / Asset Covered</label>
            <input type="text" class="form-control" name="Equipment" value="${amc.Equipment || ''}" required>
          </div>
          <div class="col-md-5">
            <label class="form-label fw-bold">Contractor / Vendor</label>
            <select class="form-select" name="VendorID" required>
              <option value="">-- Select Contractor --</option>
              ${vendors.map(v => `<option value="${v.VendorID}" ${v.VendorID === amc.VendorID ? 'selected' : ''}>${v.VendorName} (${v.ServiceCategory})</option>`).join('')}
            </select>
          </div>
        </div>
        <div class="row g-3 mb-3">
          <div class="col-md-6">
            <label class="form-label fw-bold">Contract Start Date</label>
            <input type="date" class="form-control" name="StartDate" value="${amc.StartDate || ''}" required>
          </div>
          <div class="col-md-6">
            <label class="form-label fw-bold">Contract End Date</label>
            <input type="date" class="form-control" name="EndDate" value="${amc.EndDate || ''}" required>
          </div>
        </div>
        <div class="row g-3 mb-3">
          <div class="col-md-6">
            <label class="form-label fw-bold">Annual Contract Amount (Rs.)</label>
            <input type="number" class="form-control" name="ContractAmount" value="${amc.ContractAmount || 0}" min="0" step="any" required>
          </div>
          <div class="col-md-6">
            <label class="form-label fw-bold">Renewal Status</label>
            <select class="form-select" name="RenewalStatus">
              <option value="ACTIVE" ${amc.RenewalStatus === 'ACTIVE' ? 'selected' : ''}>ACTIVE</option>
              <option value="EXPIRED" ${amc.RenewalStatus === 'EXPIRED' ? 'selected' : ''}>EXPIRED</option>
              <option value="TERMINATED" ${amc.RenewalStatus === 'TERMINATED' ? 'selected' : ''}>TERMINATED</option>
              <option value="RENEWED" ${amc.RenewalStatus === 'RENEWED' ? 'selected' : ''}>RENEWED</option>
            </select>
          </div>
        </div>
        <div class="mb-3">
          <label class="form-label fw-bold">Scope of Coverage & Terms</label>
          <input type="text" class="form-control" name="Remarks" value="${amc.Remarks || ''}">
        </div>
        <div class="d-flex justify-content-end gap-2">
          <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Cancel</button>
          <button type="submit" class="btn btn-primary"><i class="bi bi-save me-1"></i>Save Changes</button>
        </div>
      </form>
    `;
    new bootstrap.Modal(modalEl).show();
  },

  async handleUpdateAMC(event, amcId) {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.target).entries());
    const res = await ApiService.put(`/api/amc/${amcId}`, data);
    if (res.success) {
      bootstrap.Modal.getInstance(document.getElementById('general-modal')).hide();
      Components.showToast('AMC contract updated successfully', 'success');
      this.renderMaintenanceView(document.getElementById('view-container'));
    } else {
      Components.showToast(res.message || 'Failed to update AMC contract', 'error');
    }
  },

  openDeleteAMCModal(amcId, encodedEquipment) {
    const equipment = decodeURIComponent(encodedEquipment);
    const modalEl = document.getElementById('general-modal');
    modalEl.querySelector('.modal-dialog').className = 'modal-dialog modal-dialog-centered';
    document.getElementById('general-modal-title').innerHTML = `<i class="bi bi-trash text-danger me-2"></i>Delete AMC Contract: ${equipment}`;
    document.getElementById('general-modal-body').innerHTML = `
      <div class="alert alert-warning">
        <i class="bi bi-exclamation-triangle-fill me-2"></i>Are you sure you want to delete the Annual Maintenance Contract for <strong>"${equipment}"</strong>?
      </div>
      <p class="text-secondary small">
        This action will permanently delete this contract record from the AMC register. This operation is recorded in the audit trail.
      </p>
      <div class="d-flex justify-content-end gap-2">
        <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Cancel</button>
        <button type="button" class="btn btn-danger" onclick="App.handleDeleteAMC('${amcId}')">
          <i class="bi bi-trash me-1"></i>Yes, Delete Contract
        </button>
      </div>
    `;
    new bootstrap.Modal(modalEl).show();
  },

  async handleDeleteAMC(amcId) {
    const res = await ApiService.delete(`/api/amc/${amcId}`);
    if (res.success) {
      bootstrap.Modal.getInstance(document.getElementById('general-modal')).hide();
      Components.showToast('AMC contract deleted successfully', 'success');
      this.renderMaintenanceView(document.getElementById('view-container'));
    } else {
      Components.showToast(res.message || 'Failed to delete AMC contract', 'error');
    }
  },

  async openRaiseComplaintModal() {
    const user = AuthManager.getCurrentUser();
    const modalEl = document.getElementById('general-modal');
    modalEl.querySelector('.modal-dialog').className = 'modal-dialog modal-dialog-centered';
    document.getElementById('general-modal-title').textContent = 'Raise Resident Complaint';
    document.getElementById('general-modal-body').innerHTML = `
      <form onsubmit="App.handleRaiseComplaint(event)">
        ${user.Role !== 'RESIDENT' ? `<div class="mb-3"><label class="form-label fw-bold">Flat ID</label><input type="text" class="form-control" name="FlatID" placeholder="flat-a101" required></div>` : ''}
        <div class="row g-3 mb-3">
          <div class="col-6"><label class="form-label fw-bold">Category</label><select class="form-select" name="Category"><option value="Plumbing">Plumbing</option><option value="Electrical">Electrical</option><option value="Lift">Lift</option><option value="Security">Security</option></select></div>
          <div class="col-6"><label class="form-label fw-bold">Priority</label><select class="form-select" name="Priority"><option value="LOW">LOW</option><option value="MEDIUM" selected>MEDIUM</option><option value="HIGH">HIGH</option><option value="EMERGENCY">EMERGENCY</option></select></div>
        </div>
        <div class="mb-3"><label class="form-label fw-bold">Description</label><textarea class="form-control" name="Description" rows="3" required></textarea></div>
        <div class="d-flex justify-content-end gap-2"><button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Cancel</button><button type="submit" class="btn btn-primary">Submit Ticket</button></div>
      </form>
    `;
    new bootstrap.Modal(modalEl).show();
  },

  async handleRaiseComplaint(event) {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.target).entries());
    const res = await ApiService.post('/api/complaints', data);
    if (res.success) {
      bootstrap.Modal.getInstance(document.getElementById('general-modal')).hide();
      Components.showToast('Complaint ticket submitted', 'success');
      this.renderComplaintsView(document.getElementById('view-container'));
    } else {
      Components.showToast(res.message || 'Submission failed', 'error');
    }
  },

  async openAddExpenseModal() {
    const modalEl = document.getElementById('general-modal');
    modalEl.querySelector('.modal-dialog').className = 'modal-dialog modal-dialog-centered';
    document.getElementById('general-modal-title').textContent = 'Log Operational Expense';
    document.getElementById('general-modal-body').innerHTML = `
      <form onsubmit="App.handleAddExpense(event)">
        <div class="mb-3"><label class="form-label fw-bold">Description</label><input type="text" class="form-control" name="Description" required></div>
        <div class="row g-3 mb-3">
          <div class="col-6"><label class="form-label fw-bold">Category</label><select class="form-select" name="Category"><option value="Electricity / Utilities">Electricity / Utilities</option><option value="Lift Maintenance">Lift Maintenance</option><option value="Repairs & Civil">Repairs & Civil</option></select></div>
          <div class="col-6"><label class="form-label fw-bold">Amount (Rs.)</label><input type="number" class="form-control" name="Amount" required></div>
        </div>
        <div class="row g-3 mb-3">
          <div class="col-6"><label class="form-label fw-bold">Date</label><input type="date" class="form-control" name="ExpenseDate" value="${new Date().toISOString().split('T')[0]}" required></div>
          <div class="col-6"><label class="form-label fw-bold">Payment Mode</label><select class="form-select" name="PaymentMode"><option value="NEFT">NEFT</option><option value="UPI">UPI</option><option value="CHEQUE">Cheque</option></select></div>
        </div>
        <div class="d-flex justify-content-end gap-2"><button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Cancel</button><button type="submit" class="btn btn-primary">Save Expense</button></div>
      </form>
    `;
    new bootstrap.Modal(modalEl).show();
  },

  async handleAddExpense(event) {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.target).entries());
    const res = await ApiService.post('/api/expenses', data);
    if (res.success) {
      bootstrap.Modal.getInstance(document.getElementById('general-modal')).hide();
      Components.showToast('Expense recorded', 'success');
      this.renderExpensesView(document.getElementById('view-container'));
    } else {
      Components.showToast(res.message || 'Failed to record expense', 'error');
    }
  },

  async openAddHistoryModal() {
    const modalEl = document.getElementById('general-modal');
    modalEl.querySelector('.modal-dialog').className = 'modal-dialog modal-dialog-centered';
    document.getElementById('general-modal-title').textContent = 'Add Society Milestone';
    document.getElementById('general-modal-body').innerHTML = `
      <form onsubmit="App.handleAddHistory(event)">
        <div class="mb-3"><label class="form-label fw-bold">Milestone Title</label><input type="text" class="form-control" name="Title" required></div>
        <div class="row g-3 mb-3">
          <div class="col-6"><label class="form-label fw-bold">Category</label><select class="form-select" name="Category"><option value="Civil & Painting">Civil & Painting</option><option value="Lift Replacement">Lift Replacement</option><option value="Major Committee Decision">Major Committee Decision</option></select></div>
          <div class="col-6"><label class="form-label fw-bold">Date</label><input type="date" class="form-control" name="Date" value="${new Date().toISOString().split('T')[0]}" required></div>
        </div>
        <div class="mb-3"><label class="form-label fw-bold">Description</label><textarea class="form-control" name="Description" rows="2"></textarea></div>
        <div class="mb-3"><label class="form-label fw-bold">Cost (Rs.)</label><input type="number" class="form-control" name="Amount"></div>
        <div class="d-flex justify-content-end gap-2"><button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Cancel</button><button type="submit" class="btn btn-primary">Save Milestone</button></div>
      </form>
    `;
    new bootstrap.Modal(modalEl).show();
  },

  async handleAddHistory(event) {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.target).entries());
    const res = await ApiService.post('/api/history', data);
    if (res.success) {
      bootstrap.Modal.getInstance(document.getElementById('general-modal')).hide();
      Components.showToast('Milestone saved', 'success');
      this.renderHistoryView(document.getElementById('view-container'));
    } else {
      Components.showToast(res.message || 'Failed to add milestone', 'error');
    }
  },

  async openCreateUserModal() {
    const modalEl = document.getElementById('general-modal');
    modalEl.querySelector('.modal-dialog').className = 'modal-dialog modal-dialog-centered';
    document.getElementById('general-modal-title').textContent = 'Provision User Account';
    document.getElementById('general-modal-body').innerHTML = `
      <form onsubmit="App.handleCreateUser(event)">
        <div class="mb-3"><label class="form-label fw-bold">Full Name</label><input type="text" class="form-control" name="Name" required></div>
        <div class="row g-3 mb-3">
          <div class="col-6"><label class="form-label fw-bold">Email</label><input type="email" class="form-control" name="Email" required></div>
          <div class="col-6"><label class="form-label fw-bold">Mobile</label><input type="text" class="form-control" name="Mobile" required></div>
        </div>
        <div class="row g-3 mb-3">
          <div class="col-6"><label class="form-label fw-bold">Role</label><select class="form-select" name="Role"><option value="ADMIN">ADMIN</option><option value="GUARD">GUARD</option><option value="COMMITTEE">COMMITTEE</option><option value="RESIDENT" selected>RESIDENT</option></select></div>
          <div class="col-6"><label class="form-label fw-bold">Associated Flat</label><input type="text" class="form-control" name="FlatID" placeholder="flat-a101"></div>
        </div>
        <div class="d-flex justify-content-end gap-2"><button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Cancel</button><button type="submit" class="btn btn-primary">Provision Account</button></div>
      </form>
    `;
    new bootstrap.Modal(modalEl).show();
  },

  async handleCreateUser(event) {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.target).entries());
    const res = await ApiService.post('/api/users', data);
    if (res.success) {
      bootstrap.Modal.getInstance(document.getElementById('general-modal')).hide();
      Components.showToast('Account provisioned', 'success');
      this.renderUsersView(document.getElementById('view-container'));
    } else {
      Components.showToast(res.message || 'Failed to provision account', 'error');
    }
  },

  async deactivateUser(userId, userName) {
    if (!confirm(`Deactivate user account for ${userName}?`)) return;
    const res = await ApiService.put(`/api/users/${userId}/deactivate`, {});
    if (res.success) {
      Components.showToast(`User ${userName} deactivated`, 'success');
      this.renderUsersView(document.getElementById('view-container'));
    } else {
      Components.showToast(res.message || 'Failed to deactivate', 'error');
    }
  },

  async saveSocietyConfig(event) {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.target).entries());
    const res = await ApiService.put('/api/society/config', data);
    if (res.success) {
      Components.showToast('Configuration updated', 'success');
      await this.loadSocietyConfig();
      const container = document.getElementById('view-container');
      if (container && this.activeView === 'settings') {
        await this.renderSettingsView(container);
      }
    } else {
      Components.showToast(res.message || 'Update failed', 'error');
    }
  },

  setupEventListeners() {
    window.addEventListener('s360:auth-changed', (e) => {
      const user = e.detail;
      if (user) {
        this.renderNavigation();
        this.navigate('dashboard');
      } else {
        this.renderLoginView();
      }
    });
    window.addEventListener('s360:unauthorized', (e) => {
      Components.showToast(e.detail?.message || 'Session expired or unauthenticated', 'error');
      this.renderLoginView();
    });
  },

  renderLoginView() {
    const navBar = document.getElementById('secondary-nav-bar');
    if (navBar) navBar.style.display = 'none';

    const userPill = document.getElementById('user-profile-menu');
    if (userPill) userPill.style.display = 'none';

    const mainContainer = document.getElementById('view-container');
    if (!mainContainer) return;

    const socName = this.societyConfig?.SocietyName || 'Society360 Residential Portal';

    mainContainer.innerHTML = `
      <div class="row justify-content-center align-items-center py-4" style="min-height: 72vh;">
        <div class="col-12 col-sm-10 col-md-8 col-lg-5 col-xl-4">
          <div class="card shadow-lg border-0 rounded-4 overflow-hidden">
            <div class="card-header bg-dark text-white text-center py-4 border-0" style="background: linear-gradient(135deg, #0d1b2a 0%, #1b263b 50%, #415a77 100%) !important;">
              <div class="d-inline-flex p-3 rounded-circle bg-primary bg-opacity-25 mb-2 shadow-sm">
                <i class="bi bi-shield-lock text-primary fs-2"></i>
              </div>
              <h4 class="fw-bold mb-1 tracking-tight text-white">Society360</h4>
              <p class="small text-white-50 mb-0">${socName}</p>
            </div>

            <div class="card-body p-4 p-md-5 bg-white">
              <div class="text-center mb-4">
                <h5 class="fw-bold text-dark mb-1">Society Admin Login</h5>
                <p class="text-muted small mb-0">Sign in with your App Admin credentials to manage the society</p>
              </div>

              <form id="admin-login-form" onsubmit="App.handleLogin(event)">
                <div id="login-error-alert" class="alert alert-danger py-2 small d-none mb-3" role="alert"></div>

                <div class="mb-3">
                  <label class="form-label small fw-bold text-secondary">Admin ID or Email</label>
                  <div class="input-group">
                    <span class="input-group-text bg-light border-end-0 text-muted"><i class="bi bi-person-badge"></i></span>
                    <input type="text" class="form-control border-start-0" id="login-identifier" placeholder="admin or admin@society360.com" value="admin" required autocomplete="username" autofocus />
                  </div>
                </div>

                <div class="mb-4">
                  <label class="form-label small fw-bold text-secondary">Password</label>
                  <div class="input-group">
                    <span class="input-group-text bg-light border-end-0 text-muted"><i class="bi bi-key"></i></span>
                    <input type="password" class="form-control border-start-0 border-end-0" id="login-password" placeholder="Enter password" required autocomplete="current-password" />
                    <button class="btn btn-outline-secondary border-start-0" type="button" onclick="App.togglePasswordVisibility('login-password', this)" title="Show/Hide Password">
                      <i class="bi bi-eye"></i>
                    </button>
                  </div>
                </div>

                <button type="submit" id="login-submit-btn" class="btn btn-primary w-100 py-2 fw-bold shadow-sm rounded-3">
                  <i class="bi bi-box-arrow-in-right me-1"></i> Sign In to Admin Console
                </button>
              </form>

              <div class="mt-4 p-3 bg-light rounded-3 border">
                <div class="d-flex align-items-center mb-2">
                  <i class="bi bi-key-fill text-primary me-2 fs-6"></i>
                  <span class="small fw-bold text-dark">App Admin Credentials</span>
                </div>
                <div class="small text-secondary font-monospace" style="line-height: 1.6;">
                  <div class="d-flex justify-content-between">
                    <span>Admin ID:</span>
                    <strong class="text-dark">admin</strong>
                  </div>
                  <div class="d-flex justify-content-between">
                    <span>Password:</span>
                    <strong class="text-dark">Admin@360</strong>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    `;
  },

  async handleLogin(event) {
    event.preventDefault();
    const idInput = document.getElementById('login-identifier');
    const pwdInput = document.getElementById('login-password');
    const btn = document.getElementById('login-submit-btn');
    const alertBox = document.getElementById('login-error-alert');

    if (!idInput || !pwdInput) return;
    const identifier = idInput.value.trim();
    const password = pwdInput.value;

    if (!identifier || !password) {
      if (alertBox) {
        alertBox.textContent = 'Please enter both Admin ID and password.';
        alertBox.classList.remove('d-none');
      }
      return;
    }

    if (btn) {
      btn.disabled = true;
      btn.innerHTML = '<span class="spinner-border spinner-border-sm me-2"></span>Signing in...';
    }
    if (alertBox) alertBox.classList.add('d-none');

    const result = await AuthManager.login(identifier, password);
    if (result.success) {
      Components.showToast(`Welcome back, ${result.user.Name}!`, 'success');
      // Navigation is automatically handled by s360:auth-changed event listener
    } else {
      if (btn) {
        btn.disabled = false;
        btn.innerHTML = '<i class="bi bi-box-arrow-in-right me-1"></i> Sign In to Admin Console';
      }
      if (alertBox) {
        alertBox.textContent = result.message || 'Invalid Admin ID or password. Please verify and try again.';
        alertBox.classList.remove('d-none');
      }
    }
  },

  togglePasswordVisibility(inputId, btn) {
    const input = document.getElementById(inputId);
    if (!input) return;
    if (input.type === 'password') {
      input.type = 'text';
      btn.innerHTML = '<i class="bi bi-eye-slash"></i>';
    } else {
      input.type = 'password';
      btn.innerHTML = '<i class="bi bi-eye"></i>';
    }
  }
};

document.addEventListener('DOMContentLoaded', () => {
  App.init();
});
