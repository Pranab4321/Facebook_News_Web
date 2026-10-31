const ADMIN_API_URL = 'http://localhost:5000/api/admin';
const ADMIN_SESSION_KEY = 'fbNewsAdminToken';

function setListMessage(message = '', type = '') {
  const messageEl = document.getElementById('adminListMessage');
  messageEl.textContent = message;
  messageEl.className = `list-message${type ? ` ${type}` : ''}`;
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  })[character]);
}

function formatDate(value) {
  if (!value) return 'Registration date unavailable';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Registration date unavailable';
  return `Registered ${date.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'Asia/Kolkata'
  })}`;
}

function renderAdminAccounts(accounts) {
  const root = document.getElementById('adminAccounts');
  const count = document.getElementById('adminCount');
  count.innerHTML = `<strong>${accounts.length}</strong> ${accounts.length === 1 ? 'account' : 'accounts'}`;

  if (!accounts.length) {
    root.innerHTML = '<div class="empty-state"><i class="fas fa-user-shield" aria-hidden="true"></i>No administrator accounts found.</div>';
    return;
  }

  root.innerHTML = accounts.map((admin) => {
    const status = ['pending', 'approved', 'unapproved'].includes(admin.approvalStatus)
      ? admin.approvalStatus
      : 'pending';
    let actions;

    if (admin.isInitialAdmin) {
      actions = '<span class="primary-label"><i class="fas fa-lock" aria-hidden="true"></i> Primary admin</span>';
    } else if (status === 'pending') {
      actions = `
        <div class="row-actions">
          <button type="button" class="approve-action" data-admin-id="${escapeHtml(admin.id)}" data-admin-action="approve"><i class="fas fa-check" aria-hidden="true"></i> Approve</button>
          <button type="button" class="ignore-action" data-admin-id="${escapeHtml(admin.id)}" data-admin-action="ignore"><i class="fas fa-eye-slash" aria-hidden="true"></i> Ignore</button>
        </div>`;
    } else if (status === 'approved') {
      actions = `
        <div class="row-actions">
          <button type="button" class="unapprove-action" data-admin-id="${escapeHtml(admin.id)}" data-admin-action="unapprove"><i class="fas fa-user-minus" aria-hidden="true"></i> Unapprove</button>
          <button type="button" class="delete-action" disabled title="Unapprove this admin before deleting" aria-describedby="delete-hint-${escapeHtml(admin.id)}"><i class="fas fa-trash-alt" aria-hidden="true"></i> Delete</button>
          <small class="delete-hint" id="delete-hint-${escapeHtml(admin.id)}">Unapprove before deleting</small>
        </div>`;
    } else {
      actions = `
        <div class="row-actions">
          <button type="button" class="approve-action" data-admin-id="${escapeHtml(admin.id)}" data-admin-action="approve"><i class="fas fa-check" aria-hidden="true"></i> Approve</button>
          <button type="button" class="delete-action" data-admin-id="${escapeHtml(admin.id)}" data-admin-action="delete"><i class="fas fa-trash-alt" aria-hidden="true"></i> Delete</button>
        </div>`;
    }

    return `
      <article class="admin-row">
        <div class="admin-identity">
          <strong>${escapeHtml(admin.username || 'Unnamed admin')}</strong>
          <small>${escapeHtml(formatDate(admin.createdAt))}</small>
        </div>
        <span class="admin-email">${escapeHtml(admin.email || 'No email provided')}</span>
        <span class="status-pill status-${status}">${status}</span>
        ${actions}
      </article>`;
  }).join('');
}

function redirectToAdminLogin() {
  sessionStorage.removeItem(ADMIN_SESSION_KEY);
  window.location.replace('admin.html');
}

async function adminRequest(path, options = {}) {
  const token = sessionStorage.getItem(ADMIN_SESSION_KEY);
  if (!token) {
    redirectToAdminLogin();
    throw new Error('Admin sign-in required');
  }

  const headers = new Headers(options.headers || {});
  headers.set('Authorization', `Bearer ${token}`);
  const response = await fetch(`${ADMIN_API_URL}${path}`, { ...options, headers });

  if (response.status === 401 || response.status === 403) {
    redirectToAdminLogin();
    throw new Error('Your admin session is no longer valid');
  }
  return response;
}

async function loadAdminAccounts({ keepMessage = false } = {}) {
  const root = document.getElementById('adminAccounts');
  const refreshButton = document.getElementById('refreshAdmins');
  refreshButton.disabled = true;
  if (!keepMessage) setListMessage();
  root.innerHTML = '<div class="empty-state"><i class="fas fa-spinner fa-spin" aria-hidden="true"></i>Loading admin accounts…</div>';

  try {
    const response = await adminRequest('/accounts');
    const result = await response.json().catch(() => ({}));
    if (!response.ok || !result.success) {
      throw new Error(result.message || 'Could not load admin accounts');
    }
    renderAdminAccounts(result.data || []);
  } catch (error) {
    if (!sessionStorage.getItem(ADMIN_SESSION_KEY)) return;
    root.innerHTML = '<div class="empty-state"><i class="fas fa-circle-exclamation" aria-hidden="true"></i>Could not load admin accounts. Please refresh and try again.</div>';
    setListMessage(error.message || 'Unable to load admin accounts.', 'error');
  } finally {
    refreshButton.disabled = false;
  }
}

async function updateAdminAccount(button) {
  const adminId = button.dataset.adminId;
  const action = button.dataset.adminAction;
  const adminName = button.closest('.admin-row')?.querySelector('.admin-identity strong')?.textContent || 'this admin';

  if (action === 'ignore' && !window.confirm(`Ignore the registration request from ${adminName}?`)) return;
  if (action === 'delete' && !window.confirm(`Permanently delete ${adminName}'s admin account?`)) return;

  button.disabled = true;
  const originalContent = button.innerHTML;
  button.innerHTML = '<i class="fas fa-spinner fa-spin" aria-hidden="true"></i> Working…';

  try {
    const method = action === 'delete' ? 'DELETE' : 'PUT';
    const response = await adminRequest(`/accounts/${encodeURIComponent(adminId)}`, {
      method,
      ...(method === 'PUT' ? {
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action })
      } : {})
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok || !result.success) {
      throw new Error(result.message || 'Could not update this admin account');
    }

    setListMessage(result.message || 'Admin account updated.', 'success');
    await loadAdminAccounts({ keepMessage: true });
  } catch (error) {
    if (!sessionStorage.getItem(ADMIN_SESSION_KEY)) return;
    setListMessage(error.message || 'Could not update this admin account.', 'error');
    button.disabled = false;
    button.innerHTML = originalContent;
  }
}

function initAdminList() {
  const token = sessionStorage.getItem(ADMIN_SESSION_KEY);
  if (!token) {
    redirectToAdminLogin();
    return;
  }

  const menuToggle = document.getElementById('menuToggle');
  const navMenu = document.getElementById('navMenu');
  menuToggle.addEventListener('click', () => {
    const open = navMenu.classList.toggle('open');
    menuToggle.setAttribute('aria-expanded', String(open));
  });

  document.getElementById('refreshAdmins').addEventListener('click', () => loadAdminAccounts());
  document.getElementById('adminAccounts').addEventListener('click', (event) => {
    const button = event.target.closest('button[data-admin-id][data-admin-action]');
    if (button && !button.disabled) updateAdminAccount(button);
  });

  adminRequest('/me')
    .then(async (response) => {
      const result = await response.json().catch(() => ({}));
      if (!response.ok || !result.success) {
        throw new Error(result.message || 'Please sign in as an administrator');
      }
      await loadAdminAccounts();
    })
    .catch((error) => {
      if (sessionStorage.getItem(ADMIN_SESSION_KEY)) {
        setListMessage(error.message || 'Could not verify your admin session.', 'error');
      }
    });
}

document.addEventListener('DOMContentLoaded', initAdminList);
