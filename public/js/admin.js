const SETTINGS_API_URL = 'http://localhost:5000/api/settings';
const REPORTERS_API_URL = 'http://localhost:5000/api/reporters';
const ADMIN_API_URL = 'http://localhost:5000/api/admin';
const ADMIN_SESSION_KEY = 'fbNewsAdminToken';
const DEFAULT_SETTINGS_PREVIEW = {
  heading: 'No saved headline',
  description: 'No description available.',
  fblink: '-'
};

let registrationOpen = false;
let accessRequestsEnabled = false;

function setAuthMessage(message = '', type = '') {
  const messageEl = document.getElementById('adminAuthMessage');
  if (!messageEl) return;
  messageEl.textContent = message;
  messageEl.className = `auth-message${type ? ` ${type}` : ''}`;
}

function selectAuthMode(mode) {
  if (mode === 'register' && !registrationOpen && !accessRequestsEnabled) mode = 'login';

  const loginTab = document.getElementById('loginTab');
  const registerTab = document.getElementById('registerTab');
  const loginForm = document.getElementById('adminLoginForm');
  const registerForm = document.getElementById('adminRegisterForm');

  loginTab.setAttribute('aria-selected', String(mode === 'login'));
  registerTab.setAttribute('aria-selected', String(mode === 'register'));
  loginForm.hidden = mode !== 'login';
  registerForm.hidden = mode !== 'register';
  setAuthMessage('');
}

async function refreshRegistrationStatus(preferredMode) {
  const response = await fetch(`${ADMIN_API_URL}/registration-status`);
  const result = await response.json().catch(() => ({}));
  if (!response.ok || !result.success) {
    throw new Error(result.message || 'Unable to connect to the admin service');
  }

  registrationOpen = result.registrationOpen === true;
  accessRequestsEnabled = result.accessRequestsEnabled === true;
  const registerTab = document.getElementById('registerTab');
  registerTab.hidden = !(registrationOpen || accessRequestsEnabled);

  document.getElementById('registerTabLabel').textContent = registrationOpen ? 'Create admin' : 'Request access';
  document.getElementById('registerHeadingEyebrow').textContent = registrationOpen ? 'First-time setup' : 'Admin approval required';
  document.getElementById('registerHeadingTitle').textContent = registrationOpen ? 'Create the admin account' : 'Request admin access';
  document.getElementById('registerHelpText').textContent = registrationOpen
    ? 'This creates the first admin account and closes public setup.'
    : 'Submit your details for review. You can sign in after an admin approves your request.';
  document.getElementById('registerSubmitLabel').textContent = registrationOpen ? 'Create admin account' : 'Send access request';

  const mode = preferredMode || (registrationOpen ? 'register' : 'login');
  selectAuthMode(mode);
}

async function adminFetch(url, options = {}) {
  const headers = new Headers(options.headers || {});
  const token = sessionStorage.getItem(ADMIN_SESSION_KEY);
  if (token) headers.set('Authorization', `Bearer ${token}`);

  const response = await fetch(url, { ...options, headers });
  if ((response.status === 401 || response.status === 403) && token) {
    sessionStorage.removeItem(ADMIN_SESSION_KEY);
    document.getElementById('adminDashboard').hidden = true;
    document.getElementById('adminAuthView').hidden = false;
    setAuthMessage('Your admin access could not be verified. Please sign in again.', 'error');
    refreshRegistrationStatus('login').catch(() => {});
  }
  return response;
}

async function parseAuthResponse(response) {
  const result = await response.json().catch(() => ({}));
  if (!response.ok || !result.success) {
    const error = new Error(result.message || 'Admin authentication failed');
    error.status = response.status;
    error.registrationOpen = result.registrationOpen;
    throw error;
  }
  return result;
}

async function authenticateAdmin(event, mode) {
  event.preventDefault();
  const form = event.currentTarget;
  const submitButton = form.querySelector('button[type="submit"]');
  const originalButtonText = submitButton.innerHTML;
  const formData = new FormData(form);
  const payload = Object.fromEntries(formData.entries());

  if (mode === 'register' && payload.password !== payload.confirmPassword) {
    setAuthMessage('Passwords do not match.', 'error');
    return;
  }

  submitButton.disabled = true;
  submitButton.innerHTML = '<i class="fas fa-spinner fa-spin" aria-hidden="true"></i> Please wait…';
  setAuthMessage('');

  try {
    const endpoint = mode === 'register'
      ? (registrationOpen ? 'register' : 'request-access')
      : 'login';
    const response = await fetch(`${ADMIN_API_URL}/${endpoint}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const result = await parseAuthResponse(response);

    if (result.pending) {
      form.reset();
      selectAuthMode('login');
      setAuthMessage(result.message || 'Access request submitted. An admin must approve it before you can sign in.', 'success');
      return;
    }

    if (!result.token || !result.admin) {
      throw new Error('The server did not return an admin session');
    }

    sessionStorage.setItem(ADMIN_SESSION_KEY, result.token);
    form.reset();
    await showAdminDashboard(result.admin);
    showToast(endpoint === 'register' ? 'Admin account created successfully' : 'Signed in successfully');
  } catch (error) {
    if (mode === 'register' && error.registrationOpen === false) {
      registrationOpen = false;
      await refreshRegistrationStatus('login').catch(() => {});
    }
    setAuthMessage(error.message || 'Unable to sign in.', 'error');
  } finally {
    submitButton.disabled = false;
    submitButton.innerHTML = originalButtonText;
  }
}

async function showAdminDashboard(admin) {
  document.getElementById('adminAuthView').hidden = true;
  document.getElementById('adminDashboard').hidden = false;
  document.getElementById('adminSignedInAs').textContent = admin.username;
  await Promise.all([loadSettings(), loadReporterApplications(), loadAdminAccessRequests()]);
}

async function signOut() {
  sessionStorage.removeItem(ADMIN_SESSION_KEY);
  document.getElementById('adminDashboard').hidden = true;
  document.getElementById('adminAuthView').hidden = false;
  await refreshRegistrationStatus('login').catch(() => {});
  setAuthMessage('You have signed out.', 'success');
}

async function initAdminAuthentication() {
  document.getElementById('loginTab').addEventListener('click', () => selectAuthMode('login'));
  document.getElementById('registerTab').addEventListener('click', () => selectAuthMode('register'));
  document.getElementById('adminLoginForm').addEventListener('submit', (event) => authenticateAdmin(event, 'login'));
  document.getElementById('adminRegisterForm').addEventListener('submit', (event) => authenticateAdmin(event, 'register'));
  document.getElementById('adminLogoutButton').addEventListener('click', signOut);

  const token = sessionStorage.getItem(ADMIN_SESSION_KEY);
  if (token) {
    try {
      const response = await fetch(`${ADMIN_API_URL}/me`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      const result = await parseAuthResponse(response);
      await showAdminDashboard(result.admin);
      return;
    } catch (_error) {
      sessionStorage.removeItem(ADMIN_SESSION_KEY);
    }
  }

  document.getElementById('adminDashboard').hidden = true;
  document.getElementById('adminAuthView').hidden = false;
  try {
    await refreshRegistrationStatus();
  } catch (error) {
    registrationOpen = false;
    document.getElementById('registerTab').hidden = true;
    selectAuthMode('login');
    setAuthMessage('Could not reach the admin service. Check that the API and MongoDB are running.', 'error');
  }
}

function showToast(message, isSuccess = true) {
  const toast = document.getElementById('adminToast');
  const toastMessage = document.getElementById('toastMessage');
  const icon = toast.querySelector('i');

  toastMessage.textContent = message;
  icon.className = isSuccess ? 'fas fa-check-circle' : 'fas fa-exclamation-circle';
  toast.style.backgroundColor = isSuccess ? '#d4edda' : '#f8d7da';
  toast.style.color = isSuccess ? '#155724' : '#721c24';

  toast.classList.add('show');
  setTimeout(() => toast.classList.remove('show'), 3500);
}

function updatePreview(settings) {
  document.getElementById('previewHeading').textContent = settings.heading;
  document.getElementById('previewDesc').textContent = settings.description;
  document.getElementById('previewFbLink').textContent = settings.fblink;
}

function formatDate(value) {
  if (!value) {
    return 'N/A';
  }

  return new Date(value).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' });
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

function renderStatusBadge(status) {
  const normalized = String(status || 'pending').toLowerCase();
  const safeStatus = ['pending', 'approved', 'rejected'].includes(normalized) ? normalized : 'pending';
  return `<span class="status-badge status-${safeStatus}">${safeStatus}</span>`;
}

function renderReporterCards(reporters) {
  const root = document.getElementById('reportersList');
  if (!root) {
    return;
  }

  if (!reporters.length) {
    root.innerHTML = '<div class="empty-state">No applications found.</div>';
    return;
  }

  root.innerHTML = reporters.map((reporter) => {
    const status = String(reporter.status || 'pending').toLowerCase();
    const approveDisabled = status === 'approved' ? 'disabled' : '';
    const rejectDisabled = status === 'rejected' ? 'disabled' : '';

    return `
      <article class="reporter-card">
        <div class="reporter-card-header">
          <h4>${escapeHtml(reporter.fullName)}</h4>
          ${renderStatusBadge(status)}
        </div>
        <div class="reporter-grid">
          <p><strong>Phone:</strong> ${escapeHtml(reporter.phone)}</p>
          <p><strong>Email:</strong> ${escapeHtml(reporter.email || 'Not provided')}</p>
          <p><strong>PIN:</strong> ${escapeHtml(reporter.pin)}</p>
          <p><strong>Submitted:</strong> ${escapeHtml(formatDate(reporter.submittedAt))}</p>
        </div>
        <p><strong>Address:</strong> ${escapeHtml(reporter.address)}</p>
        <p><strong>ID Proof:</strong> ${escapeHtml(reporter.idproof)}</p>
        <p><strong>Message:</strong> ${escapeHtml(reporter.message || 'Not provided')}</p>
        <div class="reporter-actions">
          <button class="action-btn approve" data-id="${escapeHtml(reporter._id)}" data-status="approved" ${approveDisabled}>Approve</button>
          <button class="action-btn reject" data-id="${escapeHtml(reporter._id)}" data-status="rejected" ${rejectDisabled}>Reject</button>
        </div>
      </article>
    `;
  }).join('');
}

async function loadSettings() {
  try {
    const response = await adminFetch(SETTINGS_API_URL);
    const result = await response.json();

    if (!result.success) {
      throw new Error(result.message || 'Failed to load settings');
    }

    const settings = result.data;
    if (!settings) {
      updatePreview(DEFAULT_SETTINGS_PREVIEW);
      return;
    }

    updatePreview(settings);
  } catch (error) {
    console.error('Error loading settings:', error);
    showToast('Failed to load settings', false);
  }
}

async function saveSettings(event) {
  event.preventDefault();

  const formData = {
    heading: document.getElementById('heading').value.trim(),
    description: document.getElementById('description').value.trim(),
    fblink: document.getElementById('fblink').value.trim()
  };

  if (!formData.heading || !formData.description || !formData.fblink) {
    showToast('All fields are required', false);
    return;
  }

  try {
    new URL(formData.fblink);
  } catch (_error) {
    showToast('Please enter a valid Facebook URL', false);
    return;
  }

  const submitBtn = document.querySelector('.btn-admin');
  const originalText = submitBtn.innerHTML;
  submitBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Saving...';
  submitBtn.disabled = true;

  try {
    const response = await adminFetch(SETTINGS_API_URL, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(formData)
    });

    const result = await response.json();
    if (!result.success) {
      throw new Error(result.message || 'Failed to save settings');
    }
    
    updatePreview(formData);
    document.getElementById('heading').value = "";
    document.getElementById('description').value = "";
    document.getElementById('fblink').value = "";

    showToast('Settings saved successfully');
  } catch (error) {
    console.error('Error saving settings:', error);
    showToast(error.message || 'Error saving settings', false);
  } finally {
    submitBtn.innerHTML = originalText;
    submitBtn.disabled = false;
  }
}

async function loadReporterApplications() {
  const root = document.getElementById('reportersList');
  if (!root) {
    return;
  }

  root.innerHTML = '<div class="empty-state">Loading applications...</div>';

  try {
    const response = await adminFetch(REPORTERS_API_URL);
    const result = await response.json();

    if (!result.success) {
      throw new Error(result.message || 'Failed to load applications');
    }

    renderReporterCards(result.data || []);
  } catch (error) {
    console.error('Error loading applications:', error);
    root.innerHTML = '<div class="empty-state">Failed to load applications.</div>';
    showToast('Failed to load reporter applications', false);
  }
}

function renderAdminAccessRequests(requests) {
  const root = document.getElementById('adminAccessRequestList');
  if (!root) return;

  if (!requests.length) {
    root.innerHTML = '<p class="access-empty-state">There are no pending admin access requests.</p>';
    return;
  }

  root.innerHTML = requests.map((request) => `
    <article class="access-request-row">
      <div class="access-request-person">
        <strong>${escapeHtml(request.username)}</strong>
        <span>${escapeHtml(request.email)}</span>
        <small>Requested ${escapeHtml(formatDate(request.createdAt))}</small>
      </div>
      <div class="access-request-actions">
        <button type="button" class="approve-request" data-access-id="${escapeHtml(request._id)}" data-access-action="approve">Approve</button>
        <button type="button" class="reject-request" data-access-id="${escapeHtml(request._id)}" data-access-action="reject">Reject</button>
      </div>
    </article>
  `).join('');
}

async function loadAdminAccessRequests() {
  const root = document.getElementById('adminAccessRequestList');
  if (!root) return;

  root.innerHTML = '<p class="access-empty-state">Loading access requests...</p>';
  try {
    const response = await adminFetch(`${ADMIN_API_URL}/access-requests`);
    const result = await response.json();
    if (!response.ok || !result.success) {
      throw new Error(result.message || 'Failed to load access requests');
    }
    renderAdminAccessRequests(result.data || []);
  } catch (error) {
    console.error('Error loading admin access requests:', error);
    root.innerHTML = '<p class="access-empty-state">Could not load access requests.</p>';
    showToast(error.message || 'Failed to load access requests', false);
  }
}

async function updateAdminAccessRequest(requestId, action, buttonEl) {
  if (!requestId || !['approve', 'reject'].includes(action)) return;
  if (action === 'reject' && !window.confirm('Reject this admin access request?')) return;

  const originalText = buttonEl.textContent;
  buttonEl.disabled = true;
  buttonEl.textContent = 'Updating...';
  try {
    const response = await adminFetch(`${ADMIN_API_URL}/access-requests/${encodeURIComponent(requestId)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action })
    });
    const result = await response.json();
    if (!response.ok || !result.success) {
      throw new Error(result.message || 'Could not update access request');
    }
    showToast(result.message || `Access request ${action}d`);
    await loadAdminAccessRequests();
  } catch (error) {
    console.error('Error updating admin access request:', error);
    showToast(error.message || 'Could not update access request', false);
  } finally {
    buttonEl.textContent = originalText;
    buttonEl.disabled = false;
  }
}

function initAdminAccessRequests() {
  const root = document.getElementById('adminAccessRequestList');
  if (root) {
    root.addEventListener('click', (event) => {
      const button = event.target.closest('button[data-access-id][data-access-action]');
      if (!button) return;
      updateAdminAccessRequest(button.dataset.accessId, button.dataset.accessAction, button);
    });
  }

  const refreshButton = document.getElementById('refreshAdminRequests');
  if (refreshButton) refreshButton.addEventListener('click', loadAdminAccessRequests);
}

async function updateReporterStatus(reporterId, status, buttonEl) {
  if (!reporterId || !status) {
    return;
  }

  const originalText = buttonEl.textContent;
  buttonEl.disabled = true;
  buttonEl.textContent = 'Updating...';

  try {
    const response = await adminFetch(`${REPORTERS_API_URL}/${reporterId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status })
    });

    const result = await response.json();
    if (!result.success) {
      throw new Error(result.message || 'Failed to update status');
    }

    const warnings = result.notifications?.warnings || [];
    if (warnings.length) {
      showToast('Status updated, but notification delivery failed. Check server .env.', false);
      console.warn('Notification warnings:', warnings);
    } else {
      showToast('Status updated and applicant notified');
    }

    await loadReporterApplications();
  } catch (error) {
    console.error('Error updating status:', error);
    showToast(error.message || 'Failed to update status', false);
  } finally {
    buttonEl.textContent = originalText;
    buttonEl.disabled = false;
  }
}

async function deleteAllSettings(buttonEl) {
  if (!buttonEl) {
    return;
  }

  const confirmed = window.confirm('Delete all previously saved headline data?');
  if (!confirmed) {
    return;
  }

  const originalText = buttonEl.innerHTML;
  buttonEl.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Deleting...';
  buttonEl.disabled = true;

  try {
    const response = await adminFetch(`${SETTINGS_API_URL}/all`, {
      method: 'DELETE'
    });
    const result = await response.json();

    if (!result.success) {
      throw new Error(result.message || 'Failed to delete settings');
    }

    updatePreview(DEFAULT_SETTINGS_PREVIEW);
    showToast('All previous settings deleted');
  } catch (error) {
    console.error('Error deleting settings:', error);
    showToast(error.message || 'Error deleting settings', false);
  } finally {
    buttonEl.innerHTML = originalText;
    buttonEl.disabled = false;
  }
}

function initReporterActions() {
  const root = document.getElementById('reportersList');
  if (!root) {
    return;
  }

  root.addEventListener('click', (event) => {
    const button = event.target.closest('button[data-id][data-status]');
    if (!button) {
      return;
    }

    updateReporterStatus(button.dataset.id, button.dataset.status, button);
  });

  const refreshBtn = document.getElementById('refreshApplications');
  if (refreshBtn) {
    refreshBtn.addEventListener('click', loadReporterApplications);
  }
}

function initMenuToggle() {
  const toggleBtn = document.getElementById('menuToggle');
  const navMenu = document.getElementById('navMenu');
  if (!toggleBtn || !navMenu) {
    return;
  }

  toggleBtn.addEventListener('click', () => {
    navMenu.classList.toggle('active');
  });
}

document.addEventListener('DOMContentLoaded', () => {
  const form = document.getElementById('adminForm');
  if (form) {
    form.addEventListener('submit', saveSettings);
  }

          
  const deleteBtn = document.getElementById('deleteAllSettingsBtn');
  const modal = document.getElementById('deleteConfirmModal');
  const input = document.getElementById('deleteConfirmInput');
  const confirmBtn = document.getElementById('confirmDeleteBtn');
  const cancelBtn = document.getElementById('cancelDeleteBtn');

  if (deleteBtn) {
  deleteBtn.addEventListener('click', () => {
      input.value = '';
      confirmBtn.disabled = true;
      modal.classList.add('active');
      input.focus();
  });
  }

  // Enable confirmation only when DELETE is typed
  input.addEventListener('input', () => {
  confirmBtn.disabled = input.value.trim() !== 'DELETE';
  });

  // Cancel deletion
  cancelBtn.addEventListener('click', () => {
  modal.classList.remove('active');
  });

  // Confirm deletion
  confirmBtn.addEventListener('click', () => {
  if (input.value.trim() !== 'DELETE') {
      return;
  }

  modal.classList.remove('active');
  deleteAllSettings(deleteBtn);
  });


  initMenuToggle();
  initReporterActions();
  initAdminAccessRequests();
  initAdminAuthentication();
});
