(function () {
  'use strict';

  const SESSION_KEY = 'gst_erp_session_auth';
  const DEFAULT_COMPANY_KEY = 'ubit_default_company_id';
  const ACTIVE_COMPANY_KEY = 'gst_erp_active_company_id';
  const SYSTEM_KEY = 'ubit_erp_cloud_system_v1';
  const COMPANY_PREFIX = 'ubit_erp_cloud_company_';
  const COMPANY_INDEX_KEY = 'ubit_erp_cloud_companies_index_v1';
  const DELETED_COMPANIES_KEY = 'ubit_erp_cloud_deleted_companies_v1';
  const GITHUB_CFG_KEY = 'ubit_erp_github_config_v1';
  const MAC_KEY = 'gst_erp_pc_mac_id_v1';
  const ADMIN_SESSION_KEY = 'ubit_erp_admin_license_session';
  const PWD_SALT = 'ubit_salt_2026_';

  const isFileProtocol = window.location.protocol === 'file:';
  const API_BASE = isFileProtocol ? 'http://localhost:5173/api' : '/api';

  function parseDMY(str) {
    if (!str) return null;
    const parts = String(str).trim().split(/[/.-]/);
    if (parts.length !== 3) return null;
    const d = parseInt(parts[0], 10);
    const m = parseInt(parts[1], 10) - 1;
    const y = parseInt(parts[2], 10);
    if (isNaN(d) || isNaN(m) || isNaN(y)) return null;
    return new Date(y, m, d, 23, 59, 59);
  }

  function isUserExpired(user) {
    if (!user || !user.expiryDate) return false;
    const exp = parseDMY(user.expiryDate);
    return exp ? Date.now() > exp.getTime() : false;
  }

  function isSuperAdminUser(user) {
    if (!user) return false;
    if (user.role === 'Admin') return true;
    const uname = String(user.username || '').toLowerCase();
    return uname === 'pradheep' || uname === 'hari';
  }

  function filterAccessibleCompanies(companies, user) {
    if (!user || !Array.isArray(companies)) return [];
    const nonDemo = companies.filter(function (c) {
      return c && c.id && c.id !== 'comp_demo' && c.id !== 'comp_demo_workspace' && !c.isDemo;
    });
    if (isSuperAdminUser(user)) return nonDemo;
    return nonDemo.filter(function (c) {
      return Boolean(
        c.createdBy === user.id ||
        c.createdBy === user.username ||
        c.ownerUsername === user.username ||
        (Array.isArray(c.sharedWith) && (c.sharedWith.includes(user.id) || c.sharedWith.includes(user.username))) ||
        (Array.isArray(user.assignedCompanyIds) && user.assignedCompanyIds.includes(c.id))
      );
    });
  }

  function purgeDemoData() {
    try {
      const wipe = function (st) {
        if (!st) return;
        for (let i = st.length - 1; i >= 0; i--) {
          const k = st.key(i);
          if (!k) continue;
          if (k.includes('comp_demo') || k.startsWith('ubit_erp_demo_')) {
            st.removeItem(k);
          } else if (k === ACTIVE_COMPANY_KEY && String(st.getItem(k) || '').includes('demo')) {
            st.removeItem(k);
          }
        }
      };
      wipe(localStorage);
      wipe(sessionStorage);
      const rawIdx = localStorage.getItem(COMPANY_INDEX_KEY);
      if (rawIdx) {
        const arr = JSON.parse(rawIdx);
        if (Array.isArray(arr)) {
          localStorage.setItem(
            COMPANY_INDEX_KEY,
            JSON.stringify(arr.filter(function (c) {
              return c && c.id !== 'comp_demo' && c.id !== 'comp_demo_workspace' && !c.isDemo;
            }))
          );
        }
      }
    } catch (e) {}
  }

  async function sha256SaltedHex(raw) {
    const enc = new TextEncoder();
    const buf = await window.crypto.subtle.digest('SHA-256', enc.encode(PWD_SALT + String(raw || '')));
    return Array.from(new Uint8Array(buf)).map(function (b) {
      return b.toString(16).padStart(2, '0');
    }).join('');
  }

  async function verifyPasswordClient(inputPwd, storedPwd) {
    if (!storedPwd) return false;
    const stored = String(storedPwd);
    if (stored.startsWith('sha256:') && window.crypto && window.crypto.subtle) {
      const expectedHex = stored.slice(7).toLowerCase();
      const actualHex = (await sha256SaltedHex(inputPwd)).toLowerCase();
      return actualHex === expectedHex;
    }
    return stored === String(inputPwd || '');
  }

  function getCachedMac() {
    try {
      if (window.__ubitCurrentMac) return window.__ubitCurrentMac;
      return sessionStorage.getItem(MAC_KEY) ||
        sessionStorage.getItem('ubit_current_pc_mac') ||
        localStorage.getItem(MAC_KEY) ||
        '';
    } catch (e) {
      return '';
    }
  }

  function generateFallbackMac() {
    let mac = '';
    for (let i = 0; i < 6; i++) {
      const part = Math.floor(Math.random() * 256).toString(16).toUpperCase().padStart(2, '0');
      mac += (i > 0 ? ':' : '') + part;
    }
    return mac;
  }

  async function detectMacAddress() {
    const cached = getCachedMac();
    if (!isFileProtocol) {
      try {
        const ctrl = new AbortController();
        const tid = setTimeout(function () { ctrl.abort(); }, 600);
        const res = await fetch('/api/system/mac', { signal: ctrl.signal, cache: 'no-store' });
        clearTimeout(tid);
        if (res.ok) {
          const data = await res.json();
          if (data && data.mac) {
            try {
              localStorage.setItem(MAC_KEY, data.mac);
              sessionStorage.setItem(MAC_KEY, data.mac);
              localStorage.setItem('ubit_current_pc_mac', data.mac);
            } catch (e) {}
            return data.mac;
          }
        }
      } catch (e) {}
    }
    if (cached) return cached;
    const gen = generateFallbackMac();
    try { localStorage.setItem(MAC_KEY, gen); } catch (e) {}
    return gen;
  }

  function getDeletedCompanyIds() {
    try {
      const raw = localStorage.getItem(DELETED_COMPANIES_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch (e) {
      return [];
    }
  }

  function getGithubConfig() {
    try {
      return JSON.parse(localStorage.getItem(GITHUB_CFG_KEY) || '{}') || {};
    } catch (e) {
      return {};
    }
  }

  async function loadCompanyIndexFast() {
    const deleted = new Set(getDeletedCompanyIds());
    const gh = getGithubConfig();
    let list = [];

    if (gh.owner && gh.repo) {
      try {
        const hdrs = { Accept: 'application/vnd.github+json' };
        if (gh.token) hdrs.Authorization = 'Bearer ' + gh.token;
        const url = 'https://api.github.com/repos/' + encodeURIComponent(gh.owner) + '/' +
          encodeURIComponent(gh.repo) + '/contents/data/companies/index.json?ref=' +
          encodeURIComponent(gh.branch || 'main') + '&_t=' + Date.now();
        const r = await fetch(url, { headers: hdrs, cache: 'no-store' });
        if (r.ok) {
          const j = await r.json();
          if (j && j.content) {
            const parsed = JSON.parse(decodeURIComponent(escape(atob(j.content.replace(/\s/g, '')))));
            if (Array.isArray(parsed) && parsed.length > 0) list = parsed;
          }
        }
      } catch (e) {}
    }

    if (list.length === 0) {
      try {
        const cachedIdx = localStorage.getItem(COMPANY_INDEX_KEY);
        if (cachedIdx) {
          const parsed = JSON.parse(cachedIdx);
          if (Array.isArray(parsed) && parsed.length > 0) list = parsed;
        }
      } catch (e) {}
    }

    if (!isFileProtocol) {
      try {
        const res = await fetch('./data/companies/index.json?_t=' + Date.now(), { cache: 'no-store' });
        if (res.ok) {
          const parsed = await res.json();
          if (Array.isArray(parsed)) {
            parsed.forEach(function (c) {
              if (c && c.id && !deleted.has(c.id) && !list.some(function (x) { return x && x.id === c.id; })) {
                list.push(c);
              }
            });
          }
        }
      } catch (e) {}
    }

    // Index only unindexed real companies in localStorage without parsing already-indexed full DB blobs
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (!k || !k.startsWith(COMPANY_PREFIX)) continue;
        const cid = k.slice(COMPANY_PREFIX.length);
        if (!cid || cid.includes('demo') || deleted.has(cid)) continue;
        if (list.some(function (c) { return c && c.id === cid; })) continue;
        try {
          const full = JSON.parse(localStorage.getItem(k));
          if (full && full.meta && full.meta.id) {
            list.push(full.meta);
          }
        } catch (e) {}
      }
    } catch (e) {}

    const filtered = list.filter(function (c) {
      return c && c.id && !deleted.has(c.id);
    });
    try { localStorage.setItem(COMPANY_INDEX_KEY, JSON.stringify(filtered)); } catch (e) {}
    return filtered;
  }

  async function authenticateUser(username, password, mac) {
    const cleanUser = String(username || '').trim();
    const rawPwd = String(password || '');

    if (!isFileProtocol) {
      try {
        const ctrl = new AbortController();
        const tid = setTimeout(function () { ctrl.abort(); }, 4000);
        const res = await fetch(API_BASE + '/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'same-origin',
          body: JSON.stringify({ username: cleanUser, password: rawPwd, mac: mac }),
          signal: ctrl.signal
        });
        clearTimeout(tid);
        const ct = res.headers.get('content-type') || '';
        if (ct.includes('application/json')) {
          const json = await res.json();
          if (res.ok && json && json.success) {
            return { success: true, user: json.user, token: json.token || null };
          }
          return { success: false, error: (json && json.error) || 'Invalid User ID or Password' };
        }
      } catch (e) {}
    }

    if (!isFileProtocol) {
      return { success: false, error: 'Authentication service unavailable' };
    }

    // Offline file:// client fallback only
    let sys = null;
    try {
      const rawSys = localStorage.getItem(SYSTEM_KEY);
      if (rawSys) sys = JSON.parse(rawSys);
    } catch (e) {}

    const users = (sys && Array.isArray(sys.users)) ? sys.users : [];
    const found = users.find(function (u) {
      return u && u.username && u.username.toLowerCase() === cleanUser.toLowerCase();
    });

    if (!found || !(await verifyPasswordClient(rawPwd, found.password))) {
      return { success: false, error: 'Invalid User ID or Password' };
    }
    if (found.isRestricted) {
      return { success: false, error: 'Access Suspended: Software usage has been restricted by Administrator.' };
    }

    if (!isSuperAdminUser(found) && mac) {
      if (!Array.isArray(found.macHistory)) found.macHistory = [];
      if (found.activeMacId && found.activeMacId !== mac) {
        found.macHistory.forEach(function (m) {
          if (m.macId === found.activeMacId) {
            m.isActive = false;
            m.status = 'auto_logged_out';
            m.loggedOutAt = new Date().toISOString();
          }
        });
      }
      found.activeMacId = mac;
      found.bondedMacId = mac;
      const exM = found.macHistory.find(function (m) { return m.macId === mac; });
      if (exM) {
        exM.isActive = true;
        exM.status = 'active';
        exM.lastLogin = new Date().toISOString();
      } else {
        found.macHistory.push({ macId: mac, isActive: true, status: 'active', lastLogin: new Date().toISOString() });
      }
      found.macHistory.forEach(function (m) {
        if (m.macId !== mac) m.isActive = false;
      });
      try { localStorage.setItem(SYSTEM_KEY, JSON.stringify(sys)); } catch (e) {}
    }

    const safeCopy = Object.assign({}, found);
    delete safeCopy.password;
    return { success: true, user: safeCopy };
  }

  async function resetPassword(username, currentPwd, newPwd, mac) {
    const cleanUser = String(username || '').trim();
    if (!isFileProtocol) {
      try {
        const res = await fetch(API_BASE + '/auth/reset-password', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            username: cleanUser,
            currentPassword: currentPwd,
            newPassword: newPwd,
            mac: mac
          })
        });
        const ct = res.headers.get('content-type') || '';
        if (ct.includes('application/json')) {
          return await res.json();
        }
      } catch (e) {}
    }

    try {
      const rawSys = localStorage.getItem(SYSTEM_KEY);
      const sys = rawSys ? JSON.parse(rawSys) : { users: [] };
      const u = (sys.users || []).find(function (item) {
        return item && item.username && item.username.toLowerCase() === cleanUser.toLowerCase();
      });
      if (!u) return { success: false, error: 'User not found' };
      if (!(await verifyPasswordClient(currentPwd, u.password))) {
        return { success: false, error: 'Incorrect current password' };
      }
      u.password = (window.crypto && window.crypto.subtle)
        ? ('sha256:' + await sha256SaltedHex(newPwd))
        : String(newPwd);
      u.bondedMacId = mac || u.bondedMacId;
      localStorage.setItem(SYSTEM_KEY, JSON.stringify(sys));
      return { success: true, message: 'Password updated successfully!' };
    } catch (e) {
      return { success: false, error: e.message || 'Error resetting password' };
    }
  }

  function saveAuthSession(payload, keepSignedIn) {
    const serialized = JSON.stringify(payload);
    try {
      localStorage.removeItem(SESSION_KEY);
      sessionStorage.removeItem(SESSION_KEY);
      if (keepSignedIn) {
        localStorage.setItem(SESSION_KEY, serialized);
      } else {
        sessionStorage.setItem(SESSION_KEY, serialized);
      }
    } catch (e) {}
  }

  document.addEventListener('DOMContentLoaded', function () {
    const form = document.getElementById('loginForm');
    const userInput = document.getElementById('loginUsername');
    const pwdInput = document.getElementById('loginPassword');
    const keepCheckbox = document.getElementById('keepSignedIn');
    const togglePwdBtn = document.getElementById('togglePasswordBtn');
    const eyeIconOpen = document.getElementById('eyeIconOpen');
    const eyeIconClosed = document.getElementById('eyeIconClosed');
    const submitBtn = document.getElementById('loginSubmitBtn');
    const submitLabel = document.getElementById('loginSubmitContent');
    const submitSpinner = document.getElementById('loginSubmitSpinner');
    const errorBox = document.getElementById('loginErrorBox');
    const errorMsg = document.getElementById('loginErrorText');
    const demoBtn = document.getElementById('demoModeBtn');

    // Reset password modal refs
    const openResetBtn = document.getElementById('openResetModalBtn');
    const resetModal = document.getElementById('resetPasswordModal');
    const closeResetBtn = document.getElementById('closeResetModalBtn');
    const cancelResetBtn = document.getElementById('cancelResetModalBtn');
    const resetForm = document.getElementById('resetPasswordForm');
    const resetUserInput = document.getElementById('resetUsername');
    const resetCurrInput = document.getElementById('resetCurrentPassword');
    const resetNewInput = document.getElementById('resetNewPassword');
    const resetMacDisplay = document.getElementById('resetMacDisplay');
    const resetAlert = document.getElementById('resetModalAlert');
    const resetSubmitBtn = document.getElementById('resetSubmitBtn');

    let detectedMac = getCachedMac() || '';

    function showError(msg) {
      errorMsg.textContent = msg;
      errorBox.classList.add('is-visible');
    }

    function clearError() {
      errorMsg.textContent = '';
      errorBox.classList.remove('is-visible');
    }

    function setLoading(busy) {
      submitBtn.disabled = busy;
      submitLabel.style.display = busy ? 'none' : 'inline-flex';
      submitSpinner.style.display = busy ? 'block' : 'none';
    }

    togglePwdBtn.addEventListener('click', function () {
      const showing = pwdInput.type === 'text';
      pwdInput.type = showing ? 'password' : 'text';
      eyeIconOpen.style.display = showing ? 'block' : 'none';
      eyeIconClosed.style.display = showing ? 'none' : 'block';
    });

    form.addEventListener('submit', async function (e) {
      e.preventDefault();
      clearError();
      const uname = userInput.value.trim();
      const pwd = pwdInput.value;
      const keepSigned = !!keepCheckbox.checked;

      if (!uname) {
        showError('Please enter your User ID / Username.');
        return;
      }

      setLoading(true);
      try {
        detectedMac = await detectMacAddress();
        const res = await authenticateUser(uname, pwd, detectedMac);
        if (!res.success || !res.user) {
          showError(res.error || 'Authentication failed');
          setLoading(false);
          return;
        }

        const lower = String(res.user.username || uname).toLowerCase();
        const expired = isUserExpired(res.user);
        const safeUser = Object.assign({}, res.user, {
          isExpired: expired,
          canAddEntries: !expired
        });

        purgeDemoData();

        try {
          if (res.token) {
            sessionStorage.setItem('ubit_session_token', res.token);
            if (keepSigned) localStorage.setItem('ubit_session_token', res.token);
            else localStorage.removeItem('ubit_session_token');
          }
        } catch (err) {}

        if (lower === 'pradheep' || lower === 'hari') {
          const canonical = lower === 'pradheep' ? 'Pradheep' : 'Hari';
          try {
            sessionStorage.setItem(ADMIN_SESSION_KEY, canonical);
            localStorage.setItem(ADMIN_SESSION_KEY, canonical);
          } catch (err) {}
          saveAuthSession({
            user: safeUser,
            token: res.token || null,
            accessibleCompanies: [],
            currentCompany: null
          }, keepSigned);
          window.location.replace('./license-admin.html');
          return;
        }

        const allMeta = await loadCompanyIndexFast();
        const scopedCompanies = filterAccessibleCompanies(allMeta, safeUser);

        let defId = null;
        try { defId = localStorage.getItem(DEFAULT_COMPANY_KEY) || null; } catch (err) {}
        let currentComp = null;
        if (defId) {
          currentComp = scopedCompanies.find(function (c) { return c.id === defId; }) || null;
          if (!currentComp) {
            try { localStorage.removeItem(DEFAULT_COMPANY_KEY); } catch (err) {}
          }
        }
        if (!currentComp && scopedCompanies.length === 1) {
          currentComp = scopedCompanies[0];
        }

        try {
          if (currentComp && currentComp.id) {
            localStorage.setItem(ACTIVE_COMPANY_KEY, currentComp.id);
          } else {
            localStorage.removeItem(ACTIVE_COMPANY_KEY);
          }
        } catch (err) {}

        saveAuthSession({
          user: safeUser,
          token: res.token || null,
          accessibleCompanies: scopedCompanies,
          currentCompany: currentComp
        }, keepSigned);

        window.location.replace('./index.html');
      } catch (err) {
        showError('Could not connect to ERP authentication service');
        setLoading(false);
      }
    });

    demoBtn.addEventListener('click', function () {
      demoBtn.disabled = true;
      purgeDemoData();
      const demoUser = {
        id: 'usr_demo',
        username: 'demo_user',
        name: 'Demo Client',
        role: 'Demo User',
        isDemo: true,
        canAddEntries: true,
        isExpired: false
      };
      try {
        localStorage.removeItem(SESSION_KEY);
        sessionStorage.setItem(SESSION_KEY, JSON.stringify({
          user: demoUser,
          accessibleCompanies: [],
          currentCompany: null
        }));
      } catch (err) {}
      window.location.href = './index.html?mode=demo';
    });

    function openResetModal() {
      resetAlert.className = 'ubit-modal-alert';
      resetAlert.textContent = '';
      resetUserInput.value = userInput.value.trim();
      resetCurrInput.value = '';
      resetNewInput.value = '';
      resetMacDisplay.textContent = detectedMac || 'Detecting...';
      resetModal.classList.add('is-open');
      detectMacAddress().then(function (mac) {
        detectedMac = mac;
        resetMacDisplay.textContent = mac;
      });
    }

    function closeResetModal() {
      resetModal.classList.remove('is-open');
    }

    openResetBtn.addEventListener('click', openResetModal);
    closeResetBtn.addEventListener('click', closeResetModal);
    cancelResetBtn.addEventListener('click', closeResetModal);
    resetModal.addEventListener('click', function (e) {
      if (e.target === resetModal) closeResetModal();
    });

    resetForm.addEventListener('submit', async function (e) {
      e.preventDefault();
      resetAlert.className = 'ubit-modal-alert';
      resetAlert.textContent = '';
      resetSubmitBtn.disabled = true;
      resetSubmitBtn.textContent = 'Resetting Password...';
      try {
        detectedMac = await detectMacAddress();
        const res = await resetPassword(
          resetUserInput.value,
          resetCurrInput.value,
          resetNewInput.value,
          detectedMac
        );
        if (res && res.success) {
          resetAlert.textContent = 'Password updated successfully! You can now log in.';
          resetAlert.className = 'ubit-modal-alert is-success';
          setTimeout(function () {
            userInput.value = resetUserInput.value.trim();
            pwdInput.value = resetNewInput.value;
            closeResetModal();
          }, 1200);
        } else {
          resetAlert.textContent = (res && res.error) || 'Failed to reset password';
          resetAlert.className = 'ubit-modal-alert is-error';
        }
      } catch (err) {
        resetAlert.textContent = err.message || 'Error communicating with server';
        resetAlert.className = 'ubit-modal-alert is-error';
      } finally {
        resetSubmitBtn.disabled = false;
        resetSubmitBtn.textContent = 'Reset Password';
      }
    });
  });
})();
