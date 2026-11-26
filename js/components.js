/**
 * Society360 - UI Component Helpers
 * Toasts, Modals, Badges, and Formatters.
 */

const Components = {
  showToast(message, type = 'info', duration = 4000) {
    const container = document.getElementById('toast-container');
    if (!container) return;

    const toastId = 'toast_' + Date.now();
    const bgClass = {
      success: 'bg-success text-white',
      error: 'bg-danger text-white',
      danger: 'bg-danger text-white',
      warning: 'bg-warning text-dark',
      info: 'bg-primary text-white'
    }[type] || 'bg-secondary text-white';

    const icon = {
      success: 'bi-check-circle-fill',
      error: 'bi-exclamation-triangle-fill',
      danger: 'bi-exclamation-octagon-fill',
      warning: 'bi-exclamation-circle-fill',
      info: 'bi-info-circle-fill'
    }[type] || 'bi-bell-fill';

    const toastEl = document.createElement('div');
    toastEl.id = toastId;
    toastEl.className = `toast align-items-center ${bgClass} border-0 show shadow-lg mb-2`;
    toastEl.setAttribute('role', 'alert');
    toastEl.innerHTML = `
      <div class="d-flex">
        <div class="toast-body d-flex align-items-center">
          <i class="bi ${icon} me-2 fs-5"></i>
          <div>${message}</div>
        </div>
        <button type="button" class="btn-close btn-close-white me-2 m-auto" data-bs-dismiss="toast" aria-label="Close"></button>
      </div>
    `;

    container.appendChild(toastEl);

    // Auto remove
    setTimeout(() => {
      toastEl.classList.remove('show');
      setTimeout(() => toastEl.remove(), 300);
    }, duration);
  },

  renderRoleBadge(role) {
    const r = (role || 'USER').toUpperCase();
    return `<span class="badge role-badge-${r} px-2 py-1">${r}</span>`;
  },

  formatDate(isoString) {
    if (!isoString) return '—';
    try {
      const d = new Date(isoString);
      return d.toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric'
      });
    } catch {
      return isoString;
    }
  },

  formatDateTime(isoString) {
    if (!isoString) return '—';
    try {
      const d = new Date(isoString);
      return d.toLocaleString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      });
    } catch {
      return isoString;
    }
  }
};
