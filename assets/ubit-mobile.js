(function () {
  'use strict';

  const CLOUD_BASE = 'https://invosthirahfoodshpllp.github.io/UBIT-Pro-ERP';
  const SESSION_KEY = 'ubit_mobile_session_v1';
  const MOBILE_MAC_KEY = 'ubit_mobile_device_mac_v1';
  const PWD_SALT = 'ubit_salt_2026_';

  const state = {
    user: null,
    token: null,
    isDemo: false,
    deviceMac: '',
    systemData: null,
    companiesIndex: [],
    company: null,
    activeCompanyId: '',
    tab: 'home',
    homeSubTab: 'transactions', // 'transactions' | 'parties'
    searchQuery: '',
    itemSearchQuery: '',
    selectedFilters: [],
    pendingFilters: [],
    partyDetailId: '',
    partySearchQuery: '',
    partySelectedFilters: [],
    partyPendingFilters: [],
    lastCompanyHash: '',
    lastSystemHash: '',
    syncTimer: null,
    isOnline: navigator.onLine !== false,
    navStack: [],
    adminSearch: '',
    menuExpanded: {
      party: false,
      items: false,
      sale: false,
      purchase: false,
      cashbank: false,
      accounting: false,
      syncbackup: false,
      utilities: false,
      settings: false
    }
  };

  function isLocalOrApiHost() {
    const h = window.location.hostname;
    return h === 'localhost' || h === '127.0.0.1';
  }

  function getDataBaseUrl() {
    if (window.location.protocol === 'file:') return CLOUD_BASE;
    return '.';
  }

  function toNum(v) {
    if (typeof v === 'number') return Number.isFinite(v) ? v : 0;
    const n = Number(String(v == null ? '' : v).replace(/[^0-9.-]/g, ''));
    return Number.isFinite(n) ? n : 0;
  }

  function parseMobileDate(d) {
    if (!d) return new Date(NaN);
    if (d instanceof Date) return d;
    const s = String(d).trim();
    const dmy = s.match(/^(\d{1,2})[\/-](\d{1,2})[\/-](\d{2,4})$/);
    if (dmy) {
      const yr = dmy[3].length === 2 ? 2000 + Number(dmy[3]) : Number(dmy[3]);
      return new Date(yr, Number(dmy[2]) - 1, Number(dmy[1]));
    }
    return new Date(s);
  }

  function fmtMoney(n) {
    const num = toNum(n);
    return '₹ ' + num.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  function fmtDate(d) {
    if (!d) return '';
    const dt = parseMobileDate(d);
    if (isNaN(dt.getTime())) return String(d);
    return dt.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: '2-digit' });
  }

  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function showToast(msg) {
    const el = document.getElementById('mToast');
    if (!el) return;
    el.textContent = msg;
    el.classList.remove('hidden');
    clearTimeout(el._t);
    el._t = setTimeout(() => el.classList.add('hidden'), 2600);
  }

  async function sha256Hex(text) {
    const data = new TextEncoder().encode(text);
    const hash = await crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(hash)).map(b => b.toString(16).padStart(2, '0')).join('');
  }

  async function verifyPassword(rawPwd, stored) {
    if (!stored) return false;
    const s = String(stored);
    if (s.startsWith('pbkdf2:') && window.crypto && window.crypto.subtle) {
      const parts = s.split(':');
      if (parts.length === 4) {
        const iters = parseInt(parts[1], 10) || 100000;
        const saltHex = parts[2];
        const expected = parts[3].toLowerCase();
        const byteLen = Math.max(16, Math.floor(expected.length / 2));
        const saltBytes = new Uint8Array(saltHex.match(/.{1,2}/g).map(b => parseInt(b, 16)));
        const km = await window.crypto.subtle.importKey('raw', new TextEncoder().encode(String(rawPwd || '')), 'PBKDF2', false, ['deriveBits']);
        for (const alg of ['SHA-1', 'SHA-256']) {
          const bits = await window.crypto.subtle.deriveBits({ name: 'PBKDF2', salt: saltBytes, iterations: iters, hash: alg }, km, byteLen * 8);
          const hx = Array.from(new Uint8Array(bits)).map(b => b.toString(16).padStart(2, '0')).join('').toLowerCase();
          if (hx === expected) return true;
        }
        return false;
      }
    }
    if (s.startsWith('sha256:')) {
      const h = await sha256Hex(PWD_SALT + rawPwd);
      return 'sha256:' + h === s;
    }
    return rawPwd === s;
  }

  function detectMobileDeviceId() {
    try {
      if (window.AndroidBridge && typeof window.AndroidBridge.getDeviceId === 'function') {
        const nativeId = String(window.AndroidBridge.getDeviceId() || '').trim();
        if (nativeId) {
          localStorage.setItem(MOBILE_MAC_KEY, nativeId);
          return nativeId;
        }
      }
    } catch (e) {}

    let saved = '';
    try { saved = localStorage.getItem(MOBILE_MAC_KEY) || ''; } catch (e) {}
    if (saved) return saved;

    const hex = '0123456789ABCDEF';
    let mac = 'MOB';
    for (let i = 0; i < 5; i++) {
      mac += ':' + hex[Math.floor(Math.random() * 16)] + hex[Math.floor(Math.random() * 16)];
    }
    try { localStorage.setItem(MOBILE_MAC_KEY, mac); } catch (e) {}
    return mac;
  }

  function isSuperAdmin(u) {
    if (!u) return false;
    const un = String(u.username || '').toLowerCase();
    return un === 'pradheep' || un === 'hari' || u.role === 'Admin';
  }

  function isLicenseExpired(expiryDateStr) {
    if (!expiryDateStr) return false;
    const parts = String(expiryDateStr).split('/');
    if (parts.length !== 3) return false;
    const exp = new Date(Number(parts[2]), Number(parts[1]) - 1, Number(parts[0]), 23, 59, 59);
    return Date.now() > exp.getTime();
  }

  async function fetchJsonNoStore(url) {
    const sep = url.includes('?') ? '&' : '?';
    const headers = {};
    if (state.token) headers['Authorization'] = 'Bearer ' + state.token;
    const res = await fetch(`${url}${sep}_t=${Date.now()}`, { cache: 'no-store', headers });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    return await res.json();
  }

  function setOnlineState(online) {
    state.isOnline = online;
    const ov = document.getElementById('offlineOverlay');
    const badge = document.getElementById('mSyncBadge');
    if (ov) ov.classList.toggle('hidden', online);
    if (badge) {
      badge.innerHTML = online
        ? '<span class="sync-dot" style="background:#0f172a"></span> Connected'
        : '<span class="sync-dot" style="background:#94a3b8"></span> Offline';
      badge.style.color = online ? '#0f172a' : '#475569';
    }
  }

  async function retryConnection() {
    try {
      const base = getDataBaseUrl();
      await fetchJsonNoStore(isLocalOrApiHost() ? `${base}/data/companies/index.json` : `${base}/data/system.json`);
      setOnlineState(true);
      await syncNow(true);
      showToast('Connected to Cloud Server');
    } catch (e) {
      setOnlineState(false);
      showToast('Still offline — check internet');
    }
  }

  function getScopedCompanies(allIdx, user) {
    const nonDemo = (allIdx || []).filter(c => c && c.id && c.id !== 'comp_demo' && c.id !== 'comp_demo_workspace' && !c.isDemo);
    if (isSuperAdmin(user)) return nonDemo.length ? nonDemo : (allIdx || []);
    return nonDemo.filter(c =>
      c.createdBy === user.id ||
      c.createdBy === user.username ||
      c.ownerUsername === user.username ||
      (Array.isArray(c.sharedWith) && (c.sharedWith.includes(user.id) || c.sharedWith.includes(user.username))) ||
      (Array.isArray(user.assignedCompanyIds) && user.assignedCompanyIds.includes(c.id))
    );
  }

  function mergeMobileUsers(primaryUsers, extraUsers) {
    const map = new Map();
    [primaryUsers, extraUsers].forEach(list => {
      if (!Array.isArray(list)) return;
      list.forEach(u => {
        if (!u || !u.username) return;
        const key = String(u.username).toLowerCase();
        const prev = map.get(key);
        map.set(key, prev ? Object.assign({}, prev, u) : Object.assign({}, u));
      });
    });
    return Array.from(map.values());
  }

  async function fetchLicenseAdminRegistryUsers() {
    const urls = [`${getDataBaseUrl()}/license-admin.html?_t=${Date.now()}`];
    if (getDataBaseUrl() !== CLOUD_BASE) urls.push(`${CLOUD_BASE}/license-admin.html?_t=${Date.now()}`);
    for (const u of urls) {
      try {
        const res = await fetch(u, { cache: 'no-store' });
        if (!res.ok) continue;
        const html = await res.text();
        const m = html.match(/<script\s+id=["']ubit-license-registry["'][^>]*>([\s\S]*?)<\/script>/i);
        if (m && m[1]) {
          const parsed = JSON.parse(m[1].trim());
          const arr = Array.isArray(parsed) ? parsed : (parsed && Array.isArray(parsed.users) ? parsed.users : []);
          if (arr.length > 0) return arr;
        }
      } catch (e) {}
    }
    return [];
  }

  async function handleMobileLogin(e) {
    e.preventDefault();
    const errEl = document.getElementById('mobileLoginError');
    const btn = document.getElementById('mLoginBtn');
    const username = document.getElementById('mLoginUser').value.trim();
    const password = document.getElementById('mLoginPass').value;

    errEl.classList.add('hidden');
    if (!navigator.onLine) {
      setOnlineState(false);
      return;
    }

    btn.disabled = true;
    btn.textContent = 'Verifying Cloud License...';

    try {
      let authResult = null;
      let sysData = null;

      if (isLocalOrApiHost()) {
        try {
          const apiRes = await fetch('/api/auth/login', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'same-origin',
            body: JSON.stringify({ username, password, mac: state.deviceMac, platform: 'mobile' })
          });
          const apiJson = await apiRes.json().catch(() => null);
          if (apiRes.ok && apiJson && apiJson.success && apiJson.user) {
            authResult = { success: true, user: apiJson.user, token: apiJson.token || null };
          } else if (apiJson && apiJson.error && apiRes.status !== 401) {
            throw new Error(apiJson.error);
          }
        } catch (apiErr) {
          if (apiErr && apiErr.message && !/fetch|network/i.test(apiErr.message)) throw apiErr;
        }
      }

      if (!authResult) {
        // Fetch authoritative system.json + license-admin.html registry
        sysData = await fetchJsonNoStore(`${getDataBaseUrl()}/data/system.json`).catch(() => null);
        if (!sysData) {
          sysData = await fetchJsonNoStore(`${CLOUD_BASE}/data/system.json`).catch(() => null);
        }
        if (!sysData) {
          sysData = {
            users: [
              { id: 'usr_pradheep', username: 'Pradheep', name: 'Pradheep (Admin)', password: 'pbkdf2:100000:66dd00263596bd9373ff4c84238f3377:8173b5e18bad0eb482c124b639ba73e444f7bb51fffe60ad72e068acf9e0842e', role: 'Admin', assignedCompanyIds: ['comp_demo'] },
              { id: 'usr_hari', username: 'Hari', name: 'Hari (Admin)', password: 'pbkdf2:100000:c76b3867082a5c1aec52f21f558eaa9e:abe051660366352f32ffcd5ba775577f5ccdc2ed3964b8addc87a06a2e03bc21', role: 'Admin', assignedCompanyIds: ['comp_demo'] }
            ]
          };
        }
        const adminRegUsers = await fetchLicenseAdminRegistryUsers();
        let localUsers = [];
        try {
          const rawSys = localStorage.getItem('ubit_erp_cloud_system_v1');
          if (rawSys) {
            const parsedLocal = JSON.parse(rawSys);
            if (parsedLocal && Array.isArray(parsedLocal.users)) localUsers = parsedLocal.users;
          }
        } catch (e) {}
        sysData.users = mergeMobileUsers(mergeMobileUsers(sysData.users || [], adminRegUsers), localUsers);
        state.systemData = sysData;
      }

      if (!authResult) {
        const users = Array.isArray(sysData.users) ? sysData.users : [];
        const found = users.find(u => u && u.username && u.username.toLowerCase() === username.toLowerCase());
        if (!found || !(await verifyPassword(password, found.password))) {
          throw new Error('Invalid User ID or Password');
        }
        if (found.isRestricted) {
          throw new Error('Access Suspended: Software usage restricted by Administrator.');
        }
        if (!isSuperAdmin(found)) {
          const licType = found.licenseType || 'desktop_mobile';
          const licCount = Math.max(1, parseInt(found.mobileLicenseCount ?? found.licenseCount ?? 1, 10) || 1);
          if (licType === 'desktop') {
            throw new Error('License Error: This account is licensed for Desktop Only. Contact Admin to enable Mobile.');
          }
          if (isLicenseExpired(found.expiryDate)) {
            throw new Error('License Expired on ' + found.expiryDate + '. Please renew.');
          }
          if (!Array.isArray(found.bondedMobileMacs)) {
            found.bondedMobileMacs = found.bondedMobileMacId ? [found.bondedMobileMacId] : (found.activeMobileMacId ? [found.activeMobileMacId] : []);
          }
          if (!found.bondedMobileMacs.includes(state.deviceMac)) {
            if (found.bondedMobileMacs.length >= licCount) {
              throw new Error('Mobile Device limit reached (' + found.bondedMobileMacs.length + '/' + licCount + ' license(s) used). Purchase an additional license or contact Admin.');
            }
            found.bondedMobileMacs.push(state.deviceMac);
          }
          found.bondedMobileMacId = found.bondedMobileMacs[0] || state.deviceMac;
          found.activeMobileMacId = state.deviceMac;
        }
        const safeUser = Object.assign({}, found);
        delete safeUser.password;
        authResult = { success: true, user: safeUser, token: null };
      }

      // Enforce licenseType even if /api/auth/login succeeded
      if (!isSuperAdmin(authResult.user)) {
        const licType = authResult.user.licenseType || 'desktop_mobile';
        if (licType === 'desktop') {
          throw new Error('License Error: This account is licensed for Desktop Only.');
        }
      }

      state.user = authResult.user;
      state.token = authResult.token || null;
      state.isDemo = false;
      const keepEl = document.getElementById('mKeepSignedIn');
      const keepSigned = keepEl ? !!keepEl.checked : true;
      const sessPayload = JSON.stringify({ user: state.user, token: state.token, keepSignedIn: keepSigned, persistedAt: Date.now() });
      sessionStorage.setItem(SESSION_KEY, sessPayload);
      if (keepSigned) {
        localStorage.setItem(SESSION_KEY, sessPayload);
      } else {
        localStorage.removeItem(SESSION_KEY);
      }

      await enterAppShell();
    } catch (err) {
      errEl.textContent = err.message || 'Login failed';
      errEl.classList.remove('hidden');
    } finally {
      btn.disabled = false;
      btn.textContent = 'Sign In';
    }
  }

  async function enterDemoMode() {
    state.isDemo = true;
    state.token = null;
    state.user = { id: 'demo_user', username: 'DemoUser', name: 'Demo Mode', role: 'Demo' };
    state.activeCompanyId = 'comp_demo';
    state.tab = 'home';
    state.navStack = [];
    document.getElementById('mobileLoginScreen').classList.add('hidden');
    document.getElementById('mobileAppShell').classList.remove('hidden');
    switchTab('home', true);
    await syncNow(true);
    startBackgroundSync();
    showToast('Demo Mode Active');
  }

  async function enterAppShell(options) {
    document.getElementById('mobileLoginScreen').classList.add('hidden');
    document.getElementById('mobileAppShell').classList.remove('hidden');
    state.navStack = [];
    if (!state.isDemo && isSuperAdmin(state.user) && !(options && options.stayInErp)) {
      state.tab = 'admin';
    } else if (!state.tab || state.tab === 'admin') {
      state.tab = 'home';
    }
    await syncNow(true);
    startBackgroundSync();
  }

  function startBackgroundSync() {
    if (state.syncTimer) clearInterval(state.syncTimer);
    state.syncTimer = setInterval(() => {
      syncNow(false);
    }, 1000);
  }

  function isUserEditing() {
    const fullModal = document.getElementById('mFullModal');
    if (fullModal && !fullModal.classList.contains('hidden')) return true;
    const sheet = document.getElementById('mSheetBackdrop');
    if (sheet && !sheet.classList.contains('hidden')) return true;
    const active = document.activeElement;
    if (active && (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA' || active.tagName === 'SELECT')) {
      return true;
    }
    return false;
  }

  async function syncNow(forceRender) {
    if (!navigator.onLine) {
      setOnlineState(false);
      return;
    }
    try {
      const base = getDataBaseUrl();
      let sysData = state.systemData;
      if (!isLocalOrApiHost()) {
        sysData = await fetchJsonNoStore(`${base}/data/system.json`).catch(() => null);
        const adminRegUsers = await fetchLicenseAdminRegistryUsers();
        if (adminRegUsers.length > 0) {
          if (!sysData) sysData = { users: [] };
          sysData.users = mergeMobileUsers(sysData.users || [], adminRegUsers);
        }
      } else if (isSuperAdmin(state.user)) {
        try {
          const adm = await fetchJsonNoStore('/api/auth/admin/users');
          if (adm && Array.isArray(adm.users)) sysData = { users: adm.users };
        } catch (e) {}
      }
      let idxData = await fetchJsonNoStore(`${base}/data/companies/index.json`).catch(() => null);
      if (!idxData) {
        idxData = await fetchJsonNoStore(`${CLOUD_BASE}/data/companies/index.json`).catch(() => []);
      }
      if (!Array.isArray(idxData)) idxData = [];
      setOnlineState(true);

      // Check live restriction / license status for current user
      if (state.user && sysData && Array.isArray(sysData.users)) {
        const liveUser = sysData.users.find(u => u && u.username && u.username.toLowerCase() === state.user.username.toLowerCase());
        if (liveUser) {
          if (liveUser.isRestricted) {
            logout('Your account has been restricted by Administrator.');
            return;
          }
          if (!isSuperAdmin(liveUser) && (liveUser.licenseType || 'desktop_mobile') === 'desktop') {
            logout('License changed to Desktop Only by Administrator.');
            return;
          }
        }
      }

      if (sysData) state.systemData = sysData;
      const scoped = state.isDemo
        ? [{ id: 'comp_demo', name: 'Demo Enterprise', businessName: 'Demo Enterprise', isDemo: true }]
        : getScopedCompanies(idxData, state.user);
      state.companiesIndex = scoped;

      if (state.isDemo) {
        state.activeCompanyId = 'comp_demo';
      } else if (!state.activeCompanyId || !scoped.some(c => c.id === state.activeCompanyId)) {
        state.activeCompanyId = scoped[0] ? scoped[0].id : (idxData[0] ? idxData[0].id : 'comp_demo');
      }

      let compData = null;
      if (state.activeCompanyId) {
        try {
          compData = await fetchJsonNoStore(`${base}/data/companies/${encodeURIComponent(state.activeCompanyId)}.json`);
        } catch (e) {
          const cached = localStorage.getItem('ubit_mobile_comp_' + state.activeCompanyId);
          if (cached) compData = JSON.parse(cached);
        }
      }
      if (!compData && state.activeCompanyId) {
        const meta = (idxData || []).find(c => c && c.id === state.activeCompanyId) || { id: state.activeCompanyId, name: 'UBIT Demo Enterprise' };
        compData = {
          id: meta.id,
          name: meta.name || meta.businessName || 'UBIT Demo Enterprise',
          parties: [],
          items: [],
          transactions: [],
          purchases: [],
          expenses: [],
          bankAccounts: [],
          cashBalance: 0,
          auditTrail: []
        };
      }

      if (compData) {
        const hash = JSON.stringify(compData).length + ':' + (compData.updatedAt || '') + ':' + (compData.transactions ? compData.transactions.length : 0);
        if (hash !== state.lastCompanyHash || forceRender) {
          state.lastCompanyHash = hash;
          state.company = compData;
          try { localStorage.setItem('ubit_mobile_comp_' + state.activeCompanyId, JSON.stringify(compData)); } catch (e) {}
          updateTopBar();
          if (forceRender || !isUserEditing()) {
            const main = document.getElementById('mMainContent');
            const prevScroll = main ? main.scrollTop : 0;
            renderCurrentTab();
            if (main) main.scrollTop = prevScroll;
          }
        }
      }
    } catch (err) {
      if (!navigator.onLine) setOnlineState(false);
    }
  }

  async function saveCompanyToCloud(actionLabel) {
    if (!state.company || !state.activeCompanyId) return;
    state.company.updatedAt = new Date().toISOString();
    if (!Array.isArray(state.company.auditTrail)) state.company.auditTrail = [];
    state.company.auditTrail.unshift({
      id: 'aud_' + Date.now(),
      timestamp: new Date().toISOString(),
      user: state.user ? state.user.username : 'MobileUser',
      platform: 'Mobile',
      deviceMac: state.deviceMac,
      action: actionLabel || 'Updated record'
    });
    if (state.company.auditTrail.length > 500) state.company.auditTrail.length = 500;

    try { localStorage.setItem('ubit_mobile_comp_' + state.activeCompanyId, JSON.stringify(state.company)); } catch (e) {}

    if (isLocalOrApiHost()) {
      try {
        await fetch('/api/company/save', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ companyId: state.activeCompanyId, data: state.company })
        });
      } catch (e) {}
    }

    // Also sync to GitHub if token configured in systemData
    const gh = state.systemData && state.systemData.githubConfig;
    if (gh && gh.token && gh.owner && gh.repo) {
      try {
        const path = `data/companies/${state.activeCompanyId}.json`;
        const apiUrl = `https://api.github.com/repos/${gh.owner}/${gh.repo}/contents/${path}`;
        const cur = await fetch(apiUrl, { headers: { Authorization: `token ${gh.token}` } }).then(r => r.ok ? r.json() : null);
        const contentB64 = btoa(unescape(encodeURIComponent(JSON.stringify(state.company, null, 2))));
        await fetch(apiUrl, {
          method: 'PUT',
          headers: { Authorization: `token ${gh.token}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            message: `[Mobile Sync] ${actionLabel} by ${state.user ? state.user.username : 'Mobile'}`,
            content: contentB64,
            sha: cur && cur.sha ? cur.sha : undefined,
            branch: gh.branch || 'main'
          })
        });
      } catch (e) {}
    }

    state.lastCompanyHash = JSON.stringify(state.company).length + ':' + state.company.updatedAt;
  }

  function updateTopBar() {
    const c = state.company;
    const nameEl = document.getElementById('mCompanyName');
    const avEl = document.getElementById('mCompanyAvatar');
    if (nameEl) nameEl.textContent = c ? (c.name || c.businessName || 'My Business') : 'Select Company';
    if (avEl) {
      if (c && c.logo) {
        avEl.innerHTML = `<img src="${esc(c.logo)}" alt="Logo" />`;
      } else if (c && (c.name || c.businessName)) {
        avEl.textContent = (c.name || c.businessName).charAt(0).toUpperCase();
      } else {
        avEl.innerHTML = '<img src="./assets/ubit-logo.png" alt="UBIT" />';
      }
    }
  }

  function pushNavHistory(entry) {
    state.navStack.push(entry);
    if (state.navStack.length > 30) state.navStack.shift();
    try { window.history.pushState({ ubitMobileNav: true }, ''); } catch (e) {}
  }

  function switchTab(tab, skipPush) {
    if (!skipPush && state.tab && state.tab !== tab) {
      pushNavHistory({ tab: state.tab, homeSubTab: state.homeSubTab });
    }
    state.tab = tab;
    document.querySelectorAll('.m-nav-item').forEach(btn => {
      btn.classList.toggle('active', btn.getAttribute('data-tab') === tab);
    });
    renderCurrentTab();
  }

  function handleBack() {
    const sheet = document.getElementById('mSheetBackdrop');
    if (sheet && !sheet.classList.contains('hidden')) {
      closeSheet(true);
      return true;
    }
    const modal = document.getElementById('mFullModal');
    if (modal && !modal.classList.contains('hidden')) {
      closeFullModal(true);
      return true;
    }
    if (state.navStack.length > 0) {
      const prev = state.navStack.pop();
      if (prev && prev.tab) {
        if (prev.homeSubTab) state.homeSubTab = prev.homeSubTab;
        switchTab(prev.tab, true);
        return true;
      }
    }
    const rootTab = (!state.isDemo && isSuperAdmin(state.user)) ? 'admin' : 'home';
    if (state.tab !== rootTab) {
      switchTab(rootTab, true);
      return true;
    }
    return false;
  }

  function renderCurrentTab() {
    const main = document.getElementById('mMainContent');
    const fab = document.getElementById('mFabBtn');
    const fabText = document.getElementById('mFabText');
    const fabIcon = document.getElementById('mFabIcon');
    if (!main) return;

    if (state.tab === 'admin' && !state.isDemo && isSuperAdmin(state.user)) {
      fab.classList.add('hidden');
      main.innerHTML = renderAdminTab();
    } else if (state.tab === 'home') {
      fab.classList.remove('hidden');
      fabIcon.textContent = '+';
      fabText.textContent = state.homeSubTab === 'parties' ? 'Add New Party' : 'Add Transaction';
      main.innerHTML = renderHomeTab();
    } else if (state.tab === 'dashboard') {
      fab.classList.add('hidden');
      main.innerHTML = renderDashboardTab();
    } else if (state.tab === 'items') {
      fab.classList.remove('hidden');
      fabIcon.textContent = '+';
      fabText.textContent = 'Add New Item';
      main.innerHTML = renderItemsTab();
    } else if (state.tab === 'menu') {
      fab.classList.add('hidden');
      main.innerHTML = renderMenuTab();
    }
  }

  function getAllTransactions() {
    const c = state.company || {};
    const list = [];
    const pushArr = (arr, typeLabel, prefix) => {
      (arr || []).forEach(x => {
        if (!x || x.isDeleted) return;
        list.push(Object.assign({}, x, { _type: typeLabel, _prefix: prefix }));
      });
    };
    pushArr(c.transactions, 'Sale', 'INV');
    pushArr(c.saleOrders, 'Sale Order', 'SO');
    pushArr(c.estimates, 'Estimate', 'EST');
    pushArr(c.proformas, 'Proforma Invoice', 'PI');
    pushArr(c.deliveryChallans, 'Delivery Challan', 'DC');
    pushArr(c.creditNotes, 'Credit Note', 'CN');
    pushArr(c.purchases, 'Purchase', 'PUR');
    pushArr(c.purchaseOrders, 'Purchase Order', 'PO');
    pushArr(c.debitNotes, 'Debit Note', 'DN');
    pushArr(c.paymentsIn, 'Payment-In', 'REC');
    pushArr(c.paymentsOut, 'Payment-Out', 'PAY');
    pushArr(c.expenses, 'Expenses', 'EXP');
    pushArr(c.p2pTransfers, 'P2P Transfer', 'P2P');
    list.sort((a, b) => (parseMobileDate(b.date || b.createdAt).getTime() || 0) - (parseMobileDate(a.date || a.createdAt).getTime() || 0));
    return list;
  }

  const ICON_PRINT = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/></svg>';
  const ICON_SHARE = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.59" y1="13.51" x2="15.42" y2="17.49"/><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"/></svg>';
  const ICON_DOTS = '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><circle cx="12" cy="5" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="12" cy="19" r="2"/></svg>';

  function renderHomeTab() {
    const c = state.company || {};
    const isTxn = state.homeSubTab === 'transactions';
    let html = `
      <div class="m-seg-row">
        <button type="button" class="m-seg-btn ${isTxn ? 'active' : ''}" onclick="UbitMobile.setHomeSubTab('transactions')">Transaction Details</button>
        <button type="button" class="m-seg-btn ${!isTxn ? 'active' : ''}" onclick="UbitMobile.setHomeSubTab('parties')">Party Details</button>
      </div>
    `;

    if (isTxn) {
      html += `
        <div class="m-card">
          <div class="m-card-title"><span>Quick Links</span></div>
          <div class="m-quick-grid" style="grid-template-columns:repeat(2,minmax(0,1fr));">
            <button type="button" class="m-quick-item" onclick="UbitMobile.openAddTransactionSheet()">
              <div class="m-quick-icon red">+ Add Transaction</div>
            </button>
            <button type="button" class="m-quick-item" onclick="UbitMobile.openHomeMoreSheet()">
              <div class="m-quick-icon">Show All ›</div>
            </button>
          </div>
        </div>
      `;
    }

    html += `
      <div class="m-search-row">
        <div class="m-search-box">
          <input type="text" placeholder="${isTxn ? 'Search for a transaction' : 'Search for a party'}" value="${esc(state.searchQuery)}" oninput="UbitMobile.onSearch(this.value)" />
        </div>
        ${isTxn ? `<button type="button" class="m-filter-btn" onclick="UbitMobile.openFilterSheet()" title="Filter">${ICON_DOTS}</button>` : ''}
      </div>
    `;

    if (isTxn) {
      const q = state.searchQuery.trim().toLowerCase();
      let txns = getAllTransactions();
      if (state.selectedFilters.length > 0) {
        txns = txns.filter(t => state.selectedFilters.includes(t._type));
      }
      if (q) {
        txns = txns.filter(t =>
          String(t.partyName || t.customerName || '').toLowerCase().includes(q) ||
          String(t.invoiceNumber || t.billNumber || t.number || t.id || '').toLowerCase().includes(q) ||
          String(t._type || '').toLowerCase().includes(q)
        );
      }
      if (txns.length === 0) {
        html += `<div class="m-card" style="text-align:center;color:#667085;padding:28px;">No transactions found. Tap <b>Add New Sale</b> below to create one.</div>`;
      } else {
        html += txns.slice(0, 80).map(t => {
          const total = Number(t.totalAmount || t.amount || t.grandTotal || 0);
          const paid = Number(t.paidAmount || t.receivedAmount || 0);
          const bal = t.balanceDue != null ? Number(t.balanceDue) : Math.max(0, total - paid);
          const ref = t.invoiceNumber || t.billNumber || t.orderNumber || t.receiptNumber || t.number || t.id || '-';
          const status = t.status || (bal <= 0 ? 'PAID' : paid > 0 ? 'PARTIAL' : 'UNPAID');
          const pillCls = status.toUpperCase().includes('PAID') && !status.toUpperCase().includes('UNPAID') ? 'paid' : status.toUpperCase().includes('UNPAID') ? 'unpaid' : '';
          return `
            <div class="m-txn-card">
              <div class="m-txn-top">
                <div class="m-txn-party">${esc(t.partyName || t.customerName || t.category || 'Cash / Walk-in')}</div>
                <div class="m-txn-ref">#${esc(ref)}<br/>${fmtDate(t.date || t.createdAt)}</div>
              </div>
              <div class="m-txn-mid">
                <span class="m-pill ${pillCls}">${esc(t._type.toUpperCase())} : ${esc(status.toUpperCase())}</span>
              </div>
              <div class="m-txn-bottom">
                <div class="m-metrics">
                  <div>
                    <div class="m-metric-lbl">Total</div>
                    <div class="m-metric-val">${fmtMoney(total)}</div>
                  </div>
                  <div>
                    <div class="m-metric-lbl">Balance</div>
                    <div class="m-metric-val">${fmtMoney(bal)}</div>
                  </div>
                </div>
                <div class="m-card-actions">
                  <button type="button" class="m-act-icon" title="Print" onclick="UbitMobile.printTxn('${esc(t.id)}','${esc(t._type)}')">${ICON_PRINT}</button>
                  <button type="button" class="m-act-icon" title="Share" onclick="UbitMobile.shareTxn('${esc(t.id)}','${esc(t._type)}')">${ICON_SHARE}</button>
                  <button type="button" class="m-act-icon" title="Actions" onclick="UbitMobile.openTxnActionSheet('${esc(t.id)}','${esc(t._type)}')">${ICON_DOTS}</button>
                </div>
              </div>
            </div>
          `;
        }).join('');
      }
    } else {
      const q = state.searchQuery.trim().toLowerCase();
      const allTxns = getAllTransactions();
      const latestByParty = {};
      allTxns.forEach(t => {
        const ts = parseMobileDate(t.date || t.createdAt).getTime() || 0;
        const pid = t.partyId || '';
        const pname = String(t.partyName || t.customerName || '').trim().toLowerCase();
        if (pid && (!latestByParty[pid] || ts > latestByParty[pid])) latestByParty[pid] = ts;
        if (pname && (!latestByParty['name:' + pname] || ts > latestByParty['name:' + pname])) latestByParty['name:' + pname] = ts;
      });
      let parties = (c.parties || []).filter(p => p && !p.isDeleted);
      if (q) {
        parties = parties.filter(p =>
          String(p.name || '').toLowerCase().includes(q) ||
          String(p.phone || '').toLowerCase().includes(q) ||
          String(p.gstin || '').toLowerCase().includes(q)
        );
      }
      parties.sort((a, b) => {
        const ta = Math.max(latestByParty[a.id] || 0, latestByParty['name:' + String(a.name || '').trim().toLowerCase()] || 0);
        const tb = Math.max(latestByParty[b.id] || 0, latestByParty['name:' + String(b.name || '').trim().toLowerCase()] || 0);
        if (tb !== ta) return tb - ta;
        return String(a.name || '').localeCompare(String(b.name || ''));
      });
      if (parties.length === 0) {
        html += `<div class="m-card" style="text-align:center;color:#667085;padding:28px;">No parties found. Tap <b>Add New Party</b> below.</div>`;
      } else {
        html += parties.map(p => {
          const bal = toNum(p.currentBalance ?? p.openingBalance ?? 0);
          return `
            <div class="m-txn-card" onclick="UbitMobile.openPartyDetail('${esc(p.id)}')">
              <div class="m-txn-top">
                <div class="m-txn-party">${esc(p.name)}</div>
                <span class="m-pill cat">${esc(p.type || 'Customer')}</span>
              </div>
              <div style="font-size:12px;color:#667085;margin:4px 0 8px;">${esc(p.phone || 'No phone')} ${p.gstin ? '• GSTIN: ' + esc(p.gstin) : ''}</div>
              <div class="m-txn-bottom">
                <div>
                  <div class="m-metric-lbl">${bal >= 0 ? "You'll Get" : "You'll Give"}</div>
                  <div class="m-metric-val" style="color:#0f172a">${fmtMoney(Math.abs(bal))}</div>
                </div>
                <div class="m-card-actions" onclick="event.stopPropagation()">
                  <button type="button" class="m-act-icon" title="Edit Party" onclick="UbitMobile.openPartyForm('${esc(p.id)}')">${ICON_DOTS}</button>
                </div>
              </div>
            </div>
          `;
        }).join('');
      }
    }

    return html;
  }

  function renderDashboardTab() {
    const c = state.company || {};
    const parties = (c.parties || []).filter(p => p && !p.isDeleted);
    let youGet = 0, youGive = 0;
    parties.forEach(p => {
      const b = toNum(p.currentBalance ?? p.openingBalance ?? 0);
      if (b > 0) youGet += b;
      else if (b < 0) youGive += Math.abs(b);
    });

    const now = new Date();
    const curMonth = now.getMonth();
    const curYear = now.getFullYear();
    const monthName = now.toLocaleDateString('en-IN', { month: 'short' });

    const txns = (c.transactions || []).filter(t => t && !t.isDeleted);
    const purchases = (c.purchases || []).filter(p => p && !p.isDeleted);
    const expenses = (c.expenses || []).filter(e => e && !e.isDeleted);

    const sumMonth = (arr, m, y) => arr.reduce((acc, x) => {
      const dt = parseMobileDate(x.date || x.createdAt);
      if (!isNaN(dt.getTime()) && dt.getMonth() === m && dt.getFullYear() === y) {
        return acc + toNum(x.totalAmount || x.amount || x.grandTotal || 0);
      }
      return acc;
    }, 0);

    const curMonthSale = sumMonth(txns, curMonth, curYear);
    const prevMonthSale = sumMonth(txns, (curMonth + 11) % 12, curMonth === 0 ? curYear - 1 : curYear);
    const curMonthPurchase = sumMonth(purchases, curMonth, curYear);
    const curMonthExpense = sumMonth(expenses, curMonth, curYear);

    const pctDiff = prevMonthSale > 0 ? Math.round(((curMonthSale - prevMonthSale) / prevMonthSale) * 100) : 0;

    // 3-month chart points (Oct/Nov/Dec style)
    const mLabels = [];
    const curPts = [];
    const lastPts = [];
    for (let i = 2; i >= 0; i--) {
      const dt = new Date(curYear, curMonth - i, 1);
      mLabels.push(dt.toLocaleDateString('en-IN', { month: 'short' }));
      curPts.push(sumMonth(txns, dt.getMonth(), dt.getFullYear()));
      lastPts.push(sumMonth(txns, dt.getMonth(), dt.getFullYear() - 1));
    }
    const maxVal = Math.max(100, ...curPts.filter(Number.isFinite), ...lastPts.filter(Number.isFinite));
    const toY = v => 110 - Math.round(((Number.isFinite(v) ? v : 0) / maxVal) * 90);
    const xs = [20, 150, 280];
    const curPath = xs.map((x, idx) => `${idx === 0 ? 'M' : 'L'} ${x} ${toY(curPts[idx])}`).join(' ');
    const lastPath = xs.map((x, idx) => `${idx === 0 ? 'M' : 'L'} ${x} ${toY(lastPts[idx])}`).join(' ');

    const banks = (c.bankAccounts || []).filter(b => b && !b.isDeleted);
    const bankBal = banks.reduce((s, b) => s + toNum(b.balance ?? b.openingBalance ?? 0), 0);
    const cashBal = toNum(c.cashBalance || 0);

    return `
      <div class="m-kpi-grid">
        <div class="m-kpi-card">
          <div class="m-kpi-head">You'll Get</div>
          <div class="m-kpi-amount">${fmtMoney(youGet)}</div>
        </div>
        <div class="m-kpi-card">
          <div class="m-kpi-head">You'll Give</div>
          <div class="m-kpi-amount">${fmtMoney(youGive)}</div>
        </div>
      </div>

      <div class="m-card">
        <div class="m-card-title"><span>Your Sale Overview (${monthName})</span></div>
        <div class="m-chart-big">
          <div style="font-size:12px;color:#475569;">Total Sale</div>
          <div class="m-chart-total">${fmtMoney(curMonthSale)}</div>
          <div style="font-size:12px;color:#0f172a;margin-top:4px;">
            ${pctDiff >= 0 ? '↑' : '↓'} ${Math.abs(pctDiff)}% ${pctDiff >= 0 ? 'Growth' : 'Change'} This Month
          </div>
        </div>
        <svg viewBox="0 0 300 135" style="width:100%;height:140px;overflow:visible;">
          <line x1="15" y1="115" x2="285" y2="115" stroke="#e2e8f0" stroke-dasharray="3,3" />
          <path d="${lastPath}" fill="none" stroke="#94a3b8" stroke-width="2" stroke-dasharray="5,4" />
          <path d="${curPath}" fill="none" stroke="#0f172a" stroke-width="2.5" />
          ${xs.map((x, i) => `
            <circle cx="${x}" cy="${toY(curPts[i])}" r="3.5" fill="#0f172a" />
            <circle cx="${x}" cy="${toY(lastPts[i])}" r="3" fill="#94a3b8" />
            <text x="${x}" y="130" text-anchor="middle" font-size="11" fill="#475569">${mLabels[i]}</text>
          `).join('')}
        </svg>
        <div style="display:flex;justify-content:center;gap:16px;font-size:11px;color:#475569;">
          <span><b style="color:#0f172a;">—</b> ${curYear} (Current)</span>
          <span><b style="color:#94a3b8;">--</b> ${curYear - 1} (Last)</span>
        </div>
      </div>

      <div class="m-kpi-grid">
        <div class="m-kpi-card">
          <div class="m-kpi-head">Purchases (${monthName})</div>
          <div class="m-kpi-amount">${fmtMoney(curMonthPurchase)}</div>
        </div>
        <div class="m-kpi-card">
          <div class="m-kpi-head">Expenses (${monthName})</div>
          <div class="m-kpi-amount">${fmtMoney(curMonthExpense)}</div>
        </div>
      </div>

      <div class="m-card">
        <div class="m-card-title">
          <span>Cash & Bank</span>
          <button type="button" style="border:none;background:none;color:#0f172a;font-weight:700;font-size:13px;cursor:pointer;text-decoration:underline;" onclick="UbitMobile.openCashBank()">See All</button>
        </div>
        <div class="m-kpi-grid" style="margin-bottom:0;">
          <button type="button" class="m-cb-tile" onclick="UbitMobile.openCashInHand()">
            <div class="m-metric-lbl">Cash In-Hand ›</div>
            <div class="m-metric-val">${fmtMoney(cashBal)}</div>
          </button>
          <button type="button" class="m-cb-tile" onclick="UbitMobile.openBankAccounts()">
            <div class="m-metric-lbl">Bank Balance ›</div>
            <div class="m-metric-val">${fmtMoney(bankBal)}</div>
          </button>
        </div>
      </div>
    `;
  }

  function renderItemsTab() {
    const c = state.company || {};
    const q = state.itemSearchQuery.trim().toLowerCase();
    let items = (c.items || []).filter(i => i && !i.isDeleted);
    if (q) {
      items = items.filter(i =>
        String(i.name || '').toLowerCase().includes(q) ||
        String(i.code || i.itemCode || '').toLowerCase().includes(q) ||
        String(i.category || '').toLowerCase().includes(q)
      );
    }

    let html = `
      <div class="m-card">
        <div class="m-card-title"><span>Quick Links</span></div>
        <div class="m-quick-grid">
          <button type="button" class="m-quick-item" onclick="UbitMobile.openReport('Stock Summary')">
            <div class="m-quick-icon">Stock</div>
          </button>
          <button type="button" class="m-quick-item" onclick="UbitMobile.openReport('Low Stock Summary')">
            <div class="m-quick-icon">Low Stock</div>
          </button>
          <button type="button" class="m-quick-item" onclick="UbitMobile.openSettings()">
            <div class="m-quick-icon">Settings</div>
          </button>
          <button type="button" class="m-quick-item" onclick="UbitMobile.openItemsMoreSheet()">
            <div class="m-quick-icon">Show All ›</div>
          </button>
        </div>
      </div>

      <div class="m-search-row">
        <div class="m-search-box">
          <input type="text" placeholder="Search for an item or code" value="${esc(state.itemSearchQuery)}" oninput="UbitMobile.onItemSearch(this.value)" />
        </div>
        <button type="button" class="m-filter-btn" onclick="UbitMobile.openItemsMoreSheet()">${ICON_DOTS}</button>
      </div>
    `;

    if (items.length === 0) {
      html += `<div class="m-card" style="text-align:center;color:#667085;padding:28px;">No items found. Tap <b>Add New Item</b> below.</div>`;
    } else {
      html += items.map(it => {
        const stock = Number(it.stock ?? it.openingStock ?? 0);
        const reserved = Number(it.reservedQty || 0);
        const avail = stock - reserved;
        return `
          <div class="m-txn-card" onclick="UbitMobile.openItemForm('${esc(it.id)}')">
            <div class="m-txn-top" style="align-items:center;margin-bottom:10px;">
              <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;min-width:0;">
                <span class="m-txn-party">${esc(it.name)}</span>
                ${it.category ? `<span class="m-pill cat">${esc(it.category)}</span>` : ''}
              </div>
              <button type="button" class="m-act-icon" title="Share" onclick="event.stopPropagation();UbitMobile.shareItem('${esc(it.id)}')">${ICON_SHARE}</button>
            </div>
            <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px;">
              <div>
                <div class="m-metric-lbl">Sale Price</div>
                <div class="m-metric-val">${fmtMoney(it.salePrice || 0)}</div>
              </div>
              <div>
                <div class="m-metric-lbl">Purchase Price</div>
                <div class="m-metric-val">${fmtMoney(it.purchasePrice || 0)}</div>
              </div>
              <div>
                <div class="m-metric-lbl">In Stock</div>
                <div class="m-metric-val green">${stock.toFixed(1)}</div>
              </div>
            </div>
            <div style="margin-top:8px;font-size:11px;color:#667085;">
              Available: <b>${avail}</b> • Reserved: <b>${reserved}</b> ${it.hsn ? '• HSN: ' + esc(it.hsn) : ''}
            </div>
          </div>
        `;
      }).join('');
    }
    return html;
  }

  function renderMenuTab() {
    const ex = state.menuExpanded;
    const isSuper = !state.isDemo && isSuperAdmin(state.user);
    return `
      <div class="m-card">
        <div class="m-card-title"><span>Navigation Menu</span></div>

        <button type="button" class="m-menu-row" onclick="UbitMobile.switchTab('home')">
          <span class="m-menu-left">Home</span><span>›</span>
        </button>

        <button type="button" class="m-menu-row" onclick="UbitMobile.toggleMenuSection('party')">
          <span class="m-menu-left">Party</span><span>${ex.party ? '⌃' : '⌄'}</span>
        </button>
        ${ex.party ? `
          <div class="m-submenu">
            <button type="button" class="m-submenu-btn" onclick="UbitMobile.setHomeSubTab('parties');UbitMobile.switchTab('home')"><span>Party Details</span><span>›</span></button>
          </div>
        ` : ''}

        <button type="button" class="m-menu-row" onclick="UbitMobile.toggleMenuSection('items')">
          <span class="m-menu-left">Items</span><span>${ex.items ? '⌃' : '⌄'}</span>
        </button>
        ${ex.items ? `
          <div class="m-submenu">
            <button type="button" class="m-submenu-btn" onclick="UbitMobile.switchTab('items')"><span>Item Details</span><span>›</span></button>
            <button type="button" class="m-submenu-btn" onclick="UbitMobile.openGodownManagement()"><span>Godown Management</span><span>›</span></button>
            <button type="button" class="m-submenu-btn" onclick="UbitMobile.openManufacture()"><span>Manufacture</span><span>›</span></button>
          </div>
        ` : ''}

        <button type="button" class="m-menu-row" onclick="UbitMobile.toggleMenuSection('sale')">
          <span class="m-menu-left">Sale</span><span>${ex.sale ? '⌃' : '⌄'}</span>
        </button>
        ${ex.sale ? `
          <div class="m-submenu">
            <button type="button" class="m-submenu-btn" onclick="UbitMobile.openTxnForm('Sale')"><span>Sale Invoices</span><span>›</span></button>
            <button type="button" class="m-submenu-btn" onclick="UbitMobile.openTxnForm('Payment-In')"><span>Payment-In</span><span>›</span></button>
            <button type="button" class="m-submenu-btn" onclick="UbitMobile.openTxnForm('Estimate')"><span>Estimate / Quotation</span><span>›</span></button>
            <button type="button" class="m-submenu-btn" onclick="UbitMobile.openTxnForm('Proforma Invoice')"><span>Proforma Invoice</span><span>›</span></button>
            <button type="button" class="m-submenu-btn" onclick="UbitMobile.openTxnForm('Sale Order')"><span>Sale Order</span><span>›</span></button>
            <button type="button" class="m-submenu-btn" onclick="UbitMobile.openTxnForm('Delivery Challan')"><span>Delivery Challan</span><span>›</span></button>
            <button type="button" class="m-submenu-btn" onclick="UbitMobile.openTxnForm('Credit Note')"><span>Credit Note</span><span>›</span></button>
            <button type="button" class="m-submenu-btn" onclick="UbitMobile.openTxnForm('Sale')"><span>POS Billing</span><span>›</span></button>
          </div>
        ` : ''}

        <button type="button" class="m-menu-row" onclick="UbitMobile.toggleMenuSection('purchase')">
          <span class="m-menu-left">Purchase & Expense</span><span>${ex.purchase ? '⌃' : '⌄'}</span>
        </button>
        ${ex.purchase ? `
          <div class="m-submenu">
            <button type="button" class="m-submenu-btn" onclick="UbitMobile.openTxnForm('Purchase')"><span>Purchase Bills</span><span>›</span></button>
            <button type="button" class="m-submenu-btn" onclick="UbitMobile.openTxnForm('Payment-Out')"><span>Payment-Out</span><span>›</span></button>
            <button type="button" class="m-submenu-btn" onclick="UbitMobile.openTxnForm('Expenses')"><span>Expenses</span><span>›</span></button>
            <button type="button" class="m-submenu-btn" onclick="UbitMobile.openTxnForm('Purchase Order')"><span>Purchase Order</span><span>›</span></button>
            <button type="button" class="m-submenu-btn" onclick="UbitMobile.openTxnForm('Debit Note')"><span>Debit Note</span><span>›</span></button>
          </div>
        ` : ''}

        <button type="button" class="m-menu-row" onclick="UbitMobile.toggleMenuSection('cashbank')">
          <span class="m-menu-left">Cash & Bank</span><span>${ex.cashbank ? '⌃' : '⌄'}</span>
        </button>
        ${ex.cashbank ? `
          <div class="m-submenu">
            <button type="button" class="m-submenu-btn" onclick="UbitMobile.openBankAccounts()"><span>Bank Accounts</span><span>›</span></button>
            <button type="button" class="m-submenu-btn" onclick="UbitMobile.openCashInHand()"><span>Cash In-Hand</span><span>›</span></button>
            <button type="button" class="m-submenu-btn" onclick="UbitMobile.openReport('Cheques')"><span>Cheques</span><span>›</span></button>
            <button type="button" class="m-submenu-btn" onclick="UbitMobile.openLoanAccounts()"><span>Loan Accounts</span><span>›</span></button>
          </div>
        ` : ''}

        <button type="button" class="m-menu-row" onclick="UbitMobile.toggleMenuSection('accounting')">
          <span class="m-menu-left">Accounting</span><span>${ex.accounting ? '⌃' : '⌄'}</span>
        </button>
        ${ex.accounting ? `
          <div class="m-submenu">
            <button type="button" class="m-submenu-btn" onclick="UbitMobile.setHomeSubTab('parties');UbitMobile.switchTab('home')"><span>Party Statement</span><span>›</span></button>
            <button type="button" class="m-submenu-btn" onclick="UbitMobile.openReport('Profit & Loss')"><span>Profit And Loss (P&L)</span><span>›</span></button>
            <button type="button" class="m-submenu-btn" onclick="UbitMobile.openReport('Day Book')"><span>Day Book</span><span>›</span></button>
            <button type="button" class="m-submenu-btn" onclick="UbitMobile.openReport('Trial Balance')"><span>Trial Balance</span><span>›</span></button>
            <button type="button" class="m-submenu-btn" onclick="UbitMobile.openReport('Balance Sheet')"><span>Balance Sheet</span><span>›</span></button>
            <button type="button" class="m-submenu-btn" onclick="UbitMobile.openReport('Financial Year Bundle')"><span>Financial Year Bundle</span><span>›</span></button>
          </div>
        ` : ''}

        <button type="button" class="m-menu-row" onclick="UbitMobile.openReportsMenu()">
          <span class="m-menu-left">Reports</span><span>›</span>
        </button>

        <button type="button" class="m-menu-row" onclick="UbitMobile.toggleMenuSection('syncbackup')">
          <span class="m-menu-left">Sync, Share & Backup</span><span>${ex.syncbackup ? '⌃' : '⌄'}</span>
        </button>
        ${ex.syncbackup ? `
          <div class="m-submenu">
            <button type="button" class="m-submenu-btn" onclick="UbitMobile.exportCompanyBackup()"><span>Backup</span><span>›</span></button>
            <button type="button" class="m-submenu-btn" onclick="UbitMobile.openActivityLog()"><span>User Activity & Audit</span><span>›</span></button>
          </div>
        ` : ''}

        <button type="button" class="m-menu-row" onclick="UbitMobile.toggleMenuSection('utilities')">
          <span class="m-menu-left">Utilities</span><span>${ex.utilities ? '⌃' : '⌄'}</span>
        </button>
        ${ex.utilities ? `
          <div class="m-submenu">
            <button type="button" class="m-submenu-btn" onclick="UbitMobile.openImportExport()"><span>Import / Export Data</span><span>›</span></button>
            <button type="button" class="m-submenu-btn" onclick="UbitMobile.openTallyExport()"><span>Export to Tally</span><span>›</span></button>
            <button type="button" class="m-submenu-btn" onclick="UbitMobile.openBulkUpdateItems()"><span>Update Items In Bulk</span><span>›</span></button>
            <button type="button" class="m-submenu-btn" onclick="UbitMobile.openRecycleBin()"><span>Recycle Bin</span><span>›</span></button>
          </div>
        ` : ''}

        <button type="button" class="m-menu-row" onclick="UbitMobile.toggleMenuSection('settings')">
          <span class="m-menu-left">Settings</span><span>${ex.settings ? '⌃' : '⌄'}</span>
        </button>
        ${ex.settings ? `
          <div class="m-submenu">
            <button type="button" class="m-submenu-btn" onclick="UbitMobile.openInvoiceDesigner()"><span>Invoice Template Designer</span><span>›</span></button>
            <button type="button" class="m-submenu-btn" onclick="UbitMobile.openSettings()"><span>User Management</span><span>›</span></button>
            ${isSuper ? `<button type="button" class="m-submenu-btn" onclick="UbitMobile.switchTab('admin')"><span>User Generator & License Admin</span><span>›</span></button>` : ''}
            <button type="button" class="m-submenu-btn" onclick="UbitMobile.openSettings()"><span>Software License</span><span>›</span></button>
          </div>
        ` : ''}
      </div>

      <div class="m-card">
        <div class="m-card-title"><span>Company & Account</span></div>
        <button type="button" class="m-menu-row" onclick="UbitMobile.openCompanySwitcher()">
          <span class="m-menu-left">Switch / Add Company</span><span>›</span>
        </button>
        <button type="button" class="m-menu-row" onclick="UbitMobile.openAddCompanyForm()">
          <span class="m-menu-left">+ Add New Company</span><span>›</span>
        </button>
        ${isSuper ? `
          <button type="button" class="m-menu-row" onclick="UbitMobile.switchTab('admin')">
            <span class="m-menu-left">Admin & License Portal</span><span>›</span>
          </button>
        ` : ''}
        <button type="button" class="m-menu-row" onclick="UbitMobile.logout()">
          <span class="m-menu-left" style="font-weight:700;">${state.isDemo ? 'Exit Demo & Sign In' : 'Logout (' + esc(state.user ? state.user.username : '') + ')'}</span><span>›</span>
        </button>
      </div>
    `;
  }

  function openSheet(html) {
    const bd = document.getElementById('mSheetBackdrop');
    const panel = document.getElementById('mSheetPanel');
    panel.innerHTML = html;
    bd.classList.remove('hidden');
    try { window.history.pushState({ ubitMobileSheet: true }, ''); } catch (e) {}
  }

  function closeSheet(fromBack) {
    document.getElementById('mSheetBackdrop').classList.add('hidden');
    if (fromBack !== true) renderCurrentTab();
  }

  function openFullModal(title, bodyHtml, rightBtnHtml) {
    const m = document.getElementById('mFullModal');
    m.innerHTML = `
      <div class="m-full-header no-print">
        <button type="button" class="m-act-icon" onclick="UbitMobile.closeFullModal()" style="font-size:18px;" aria-label="Back">←</button>
        <div style="font-weight:700;font-size:14px;flex:1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(title)}</div>
        <div>${rightBtnHtml || ''}</div>
      </div>
      <div class="m-full-body">${bodyHtml}</div>
    `;
    m.classList.remove('hidden');
    try { window.history.pushState({ ubitMobileModal: true }, ''); } catch (e) {}
  }

  function closeFullModal() {
    document.getElementById('mFullModal').classList.add('hidden');
    renderCurrentTab();
  }

  function openTopbarMenuSheet() {
    openSheet(`
      <div class="m-sheet-header"><h3>Quick Actions</h3><button type="button" class="m-act-icon" onclick="UbitMobile.closeSheet()">✕</button></div>
      <div class="m-card" style="margin:0;box-shadow:none;border:none;padding:0;">
        <button type="button" class="m-menu-row" onclick="UbitMobile.closeSheet();UbitMobile.syncNow(true)"><span class="m-menu-left">Sync Now</span><span>›</span></button>
        <button type="button" class="m-menu-row" onclick="UbitMobile.closeSheet();UbitMobile.openNotifications()"><span class="m-menu-left">Low Stock Alerts</span><span>›</span></button>
        <button type="button" class="m-menu-row" onclick="UbitMobile.closeSheet();UbitMobile.openCompanySwitcher()"><span class="m-menu-left">Switch Company</span><span>›</span></button>
        <button type="button" class="m-menu-row" onclick="UbitMobile.closeSheet();UbitMobile.openSettings()"><span class="m-menu-left">Settings</span><span>›</span></button>
      </div>
    `);
  }

  function openTxnActionSheet(id, type) {
    openSheet(`
      <div class="m-sheet-header"><h3>Transaction Actions</h3><button type="button" class="m-act-icon" onclick="UbitMobile.closeSheet()">✕</button></div>
      <div class="m-card" style="margin:0;box-shadow:none;border:none;padding:0;">
        <button type="button" class="m-menu-row" onclick="UbitMobile.closeSheet();UbitMobile.printTxn('${esc(id)}','${esc(type)}')"><span class="m-menu-left">Print</span><span>›</span></button>
        <button type="button" class="m-menu-row" onclick="UbitMobile.closeSheet();UbitMobile.shareTxn('${esc(id)}','${esc(type)}')"><span class="m-menu-left">Share</span><span>›</span></button>
        <button type="button" class="m-menu-row" onclick="UbitMobile.closeSheet();UbitMobile.deleteTxn('${esc(id)}','${esc(type)}')"><span class="m-menu-left" style="font-weight:700;">Delete</span><span>›</span></button>
      </div>
    `);
  }

  function openHomeMoreSheet() {
    openSheet(`
      <div class="m-sheet-header"><h3>More Options</h3><button type="button" class="m-act-icon" onclick="UbitMobile.closeSheet()">✕</button></div>
      <div class="m-sheet-grid3">
        <button type="button" class="m-quick-item" onclick="UbitMobile.closeSheet();UbitMobile.openCashBank()"><div class="m-quick-icon">Bank Accounts</div></button>
        <button type="button" class="m-quick-item" onclick="UbitMobile.closeSheet();UbitMobile.openReport('Day Book')"><div class="m-quick-icon">Day Book</div></button>
        <button type="button" class="m-quick-item" onclick="UbitMobile.closeSheet();UbitMobile.openReport('All Txns Report')"><div class="m-quick-icon">All Txns</div></button>
        <button type="button" class="m-quick-item" onclick="UbitMobile.closeSheet();UbitMobile.openReport('Profit & Loss')"><div class="m-quick-icon">Profit & Loss</div></button>
        <button type="button" class="m-quick-item" onclick="UbitMobile.closeSheet();UbitMobile.openReport('Balance Sheet')"><div class="m-quick-icon">Balance Sheet</div></button>
        <button type="button" class="m-quick-item" onclick="UbitMobile.closeSheet();UbitMobile.openReport('Billwise PnL')"><div class="m-quick-icon">Billwise PnL</div></button>
        <button type="button" class="m-quick-item" onclick="UbitMobile.closeSheet();UbitMobile.openSettings()"><div class="m-quick-icon">Print Settings</div></button>
        <button type="button" class="m-quick-item" onclick="UbitMobile.closeSheet();UbitMobile.openActivityLog()"><div class="m-quick-icon">Activity Log</div></button>
        <button type="button" class="m-quick-item" onclick="UbitMobile.closeSheet();UbitMobile.openReport('Recycle Bin')"><div class="m-quick-icon">Recycle Bin</div></button>
      </div>
    `);
  }

  function openItemsMoreSheet() {
    openSheet(`
      <div class="m-sheet-header"><h3>More Options</h3><button type="button" class="m-act-icon" onclick="UbitMobile.closeSheet()">✕</button></div>
      <div class="m-sheet-grid3">
        <button type="button" class="m-quick-item" onclick="UbitMobile.closeSheet();UbitMobile.openReport('Stock Summary')"><div class="m-quick-icon">Stock Summary</div></button>
        <button type="button" class="m-quick-item" onclick="UbitMobile.closeSheet();UbitMobile.openReport('Low Stock Summary')"><div class="m-quick-icon">Low Stock</div></button>
        <button type="button" class="m-quick-item" onclick="UbitMobile.closeSheet();UbitMobile.openReport('Item wise PnL')"><div class="m-quick-icon">Item PnL</div></button>
        <button type="button" class="m-quick-item" onclick="UbitMobile.closeSheet();UbitMobile.openItemForm()"><div class="m-quick-icon">Add Item</div></button>
        <button type="button" class="m-quick-item" onclick="UbitMobile.closeSheet();UbitMobile.exportCompanyBackup()"><div class="m-quick-icon">Export Data</div></button>
        <button type="button" class="m-quick-item" onclick="UbitMobile.closeSheet();UbitMobile.openSettings()"><div class="m-quick-icon">Item Settings</div></button>
      </div>
    `);
  }

  function openFilterSheet() {
    state.pendingFilters = state.selectedFilters.slice();
    const types = ['Sale', 'Sale Order', 'Credit Note', 'Purchase', 'Purchase Order', 'Debit Note', 'Payment-In', 'Payment-Out', 'Estimate'];
    openSheet(`
      <div class="m-sheet-header"><h3>Filter By</h3><button type="button" class="m-act-icon" onclick="UbitMobile.closeSheet()">✕</button></div>
      <div>
        ${types.map(t => `
          <label class="m-filter-row">
            <span>${t}</span>
            <input type="checkbox" style="width:18px;height:18px;" ${state.pendingFilters.includes(t) ? 'checked' : ''} onchange="UbitMobile.togglePendingFilter('${t}', this.checked)" />
          </label>
        `).join('')}
      </div>
      <div class="m-sheet-footer">
        <button type="button" class="btn-secondary-pill" onclick="UbitMobile.clearFilters()">Clear</button>
        <button type="button" class="btn-primary-pill" onclick="UbitMobile.applyFilters()">Apply</button>
      </div>
    `);
  }

  function txnPickerIcon(kind) {
    const icons = {
      'Payment-In': '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16l3-2 3 2 3-2 3 2 3-2 3 2V8z"/><path d="M12 8v6"/><path d="M9 11l3 3 3-3"/></svg>',
      'Sale Return': '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16l3-2 3 2 3-2 3 2 3-2 3 2V8z"/><polyline points="9 11 7 13 9 15"/><path d="M7 13h7a2 2 0 0 1 0 4h-2"/></svg>',
      'Delivery Challan': '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="1" y="4" width="14" height="12" rx="1"/><path d="M15 8h4l3 4v4h-7V8z"/><circle cx="5.5" cy="18.5" r="2"/><circle cx="17.5" cy="18.5" r="2"/></svg>',
      'Estimate/Quotation': '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="3" width="16" height="18" rx="2"/><line x1="8" y1="8" x2="16" y2="8"/><line x1="8" y1="12" x2="11" y2="12"/><line x1="13" y1="12" x2="16" y2="12"/><line x1="8" y1="16" x2="11" y2="16"/><line x1="13" y1="16" x2="16" y2="16"/></svg>',
      'Proforma Invoice': '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16l3-2 3 2 3-2 3 2 3-2 3 2V8z"/><path d="M12 7v10"/><path d="M14.5 9.5c0-1-1-1.5-2.5-1.5s-2.5.6-2.5 1.6 1 1.5 2.5 1.9 2.5.8 2.5 1.9-1 1.6-2.5 1.6-2.5-.6-2.5-1.6"/></svg>',
      'Sale Order': '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="9" y1="13" x2="15" y2="13"/><line x1="9" y1="17" x2="13" y2="17"/></svg>',
      'Sale Invoice': '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16l3-2 3 2 3-2 3 2 3-2 3 2V8z"/><line x1="9" y1="15" x2="15" y2="9"/><circle cx="9.5" cy="9.5" r="1"/><circle cx="14.5" cy="14.5" r="1"/></svg>',
      'Mobile POS': '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="6" y="2" width="12" height="20" rx="2"/><polyline points="13 7 10 12 14 12 11 17"/></svg>',
      'Purchase': '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="20" r="1.5"/><circle cx="17" cy="20" r="1.5"/><path d="M1 2h4l2.7 12.4a2 2 0 0 0 2 1.6h8.7a2 2 0 0 0 2-1.6L22 7H6"/></svg>',
      'Payment-Out': '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16l3-2 3 2 3-2 3 2 3-2 3 2V8z"/><path d="M12 14V8"/><path d="M9 11l3-3 3 3"/></svg>',
      'Purchase Return': '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="20" r="1.5"/><circle cx="17" cy="20" r="1.5"/><path d="M1 2h4l2.7 12.4a2 2 0 0 0 2 1.6h8.7a2 2 0 0 0 2-1.6L22 7H6"/><polyline points="14 9 11 11 14 13"/></svg>',
      'Purchase Order': '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="20" r="1.5"/><circle cx="17" cy="20" r="1.5"/><path d="M1 2h4l2.7 12.4a2 2 0 0 0 2 1.6h8.7a2 2 0 0 0 2-1.6L22 7H6"/><line x1="12" y1="8" x2="12" y2="12"/></svg>',
      'Expenses': '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="5" width="20" height="14" rx="2"/><path d="M16 12h6"/><circle cx="16" cy="12" r="1"/></svg>',
      'P2P Transfer': '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="7" cy="7" r="3"/><circle cx="17" cy="17" r="3"/><path d="M12 7h5v4"/><path d="M12 17H7v-4"/></svg>'
    };
    return icons[kind] || icons['Sale Invoice'];
  }

  function openAddTransactionSheet(preselectPartyId) {
    const sections = [
      {
        title: 'Sale Transactions',
        items: [
          { label: 'Payment-In', type: 'Payment-In' },
          { label: 'Sale Return', type: 'Sale Return' },
          { label: 'Delivery Challan', type: 'Delivery Challan' },
          { label: 'Estimate/Quotation', type: 'Estimate/Quotation' },
          { label: 'Proforma Invoice', type: 'Proforma Invoice' },
          { label: 'Sale Order', type: 'Sale Order' },
          { label: 'Sale Invoice', type: 'Sale Invoice' },
          { label: 'Mobile POS', type: 'Mobile POS' }
        ]
      },
      {
        title: 'Purchase Transactions',
        items: [
          { label: 'Purchase', type: 'Purchase' },
          { label: 'Payment-Out', type: 'Payment-Out' },
          { label: 'Purchase Return', type: 'Purchase Return' },
          { label: 'Purchase Order', type: 'Purchase Order' }
        ]
      },
      {
        title: 'Other Transactions',
        items: [
          { label: 'Expenses', type: 'Expenses' },
          { label: 'P2P Transfer', type: 'P2P Transfer' }
        ]
      }
    ];
    const pArg = preselectPartyId ? `'${esc(preselectPartyId)}'` : `''`;
    openSheet(`
      <div class="m-sheet-header">
        <h3>Add Transaction</h3>
        <button type="button" class="m-act-icon" onclick="UbitMobile.closeSheet()">✕</button>
      </div>
      ${sections.map(sec => `
        <div class="m-txn-picker-section">
          <div class="m-txn-picker-title">${sec.title}</div>
          <div class="m-txn-picker-grid">
            ${sec.items.map(it => `
              <button type="button" class="m-txn-picker-item" onclick="UbitMobile.closeSheet();UbitMobile.openTxnForm('${esc(it.type)}', ${pArg})">
                <div class="m-txn-picker-icon">${txnPickerIcon(it.label)}</div>
                <div class="m-txn-picker-lbl">${esc(it.label)}</div>
              </button>
            `).join('')}
          </div>
        </div>
      `).join('')}
    `);
  }

  function openTxnForm(txnType, preselectPartyId) {
    const c = state.company || {};
    const parties = (c.parties || []).filter(p => p && !p.isDeleted);
    const items = (c.items || []).filter(i => i && !i.isDeleted);
    const isPayment = txnType === 'Payment-In' || txnType === 'Payment-Out' || txnType === 'Expenses' || txnType === 'P2P Transfer';

    openFullModal(`New ${txnType}`, `
      <form id="mTxnForm" onsubmit="UbitMobile.submitTxnForm(event, '${esc(txnType)}')">
        <div class="m-card">
          <label class="m-label">Date</label>
          <input type="date" id="mTxnDate" class="m-input" value="${new Date().toISOString().slice(0, 10)}" required />

          ${txnType === 'Expenses' ? `
            <label class="m-label">Expense Category</label>
            <input type="text" id="mTxnPartyName" class="m-input" placeholder="e.g. Office Rent, Electricity" required />
          ` : txnType === 'P2P Transfer' ? `
            <label class="m-label">Transfer Description / Party</label>
            <input type="text" id="mTxnPartyName" class="m-input" placeholder="e.g. Cash to Bank / Party Transfer" required />
          ` : `
            <label class="m-label">Party</label>
            <select id="mTxnPartyId" class="m-select" required>
              <option value="">-- Select Party --</option>
              ${parties.map(p => `<option value="${esc(p.id)}" ${preselectPartyId && p.id === preselectPartyId ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}
            </select>
          `}

          ${isPayment ? `
            <label class="m-label">Amount (₹)</label>
            <input type="number" step="0.01" id="mTxnAmount" class="m-input" placeholder="0.00" required />
            <label class="m-label">Payment Mode</label>
            <select id="mTxnMode" class="m-select">
              <option value="Cash">Cash</option>
              <option value="Bank / UPI">Bank / UPI</option>
              <option value="Cheque">Cheque</option>
            </select>
          ` : `
            <label class="m-label">Item</label>
            <select id="mTxnItemId" class="m-select" onchange="UbitMobile.onTxnItemPick(this.value)" required>
              <option value="">-- Select Item --</option>
              ${items.map(i => `<option value="${esc(i.id)}">${esc(i.name)} (₹${Number(i.salePrice || 0)})</option>`).join('')}
            </select>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
              <div>
                <label class="m-label">Qty</label>
                <input type="number" step="0.01" id="mTxnQty" class="m-input" value="1" oninput="UbitMobile.recalcTxnPreview()" required />
              </div>
              <div>
                <label class="m-label">Rate (₹)</label>
                <input type="number" step="0.01" id="mTxnRate" class="m-input" value="0" oninput="UbitMobile.recalcTxnPreview()" required />
              </div>
            </div>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
              <div>
                <label class="m-label">GST %</label>
                <input type="number" step="0.01" id="mTxnGst" class="m-input" value="18" oninput="UbitMobile.recalcTxnPreview()" />
              </div>
              <div>
                <label class="m-label">Paid Amount (₹)</label>
                <input type="number" step="0.01" id="mTxnPaid" class="m-input" value="0" />
              </div>
            </div>
            <div id="mTxnTotalPreview" style="margin-top:12px;padding:10px;background:#f2f7ff;border-radius:10px;font-weight:700;color:#1570ef;">
              Total: ₹ 0.00
            </div>
          `}

          <label class="m-label">Notes</label>
          <input type="text" id="mTxnNotes" class="m-input" placeholder="Optional remarks" />
        </div>
        <button type="submit" class="btn-login-submit">Save ${esc(txnType)}</button>
      </form>
    `);
  }

  function onTxnItemPick(itemId) {
    const it = ((state.company && state.company.items) || []).find(i => i.id === itemId);
    if (!it) return;
    document.getElementById('mTxnRate').value = Number(it.salePrice || 0);
    document.getElementById('mTxnGst').value = Number(it.gstRate || it.taxRate || 18);
    recalcTxnPreview();
  }

  function recalcTxnPreview() {
    const qty = Number(document.getElementById('mTxnQty')?.value || 0);
    const rate = Number(document.getElementById('mTxnRate')?.value || 0);
    const gst = Number(document.getElementById('mTxnGst')?.value || 0);
    const sub = qty * rate;
    const tax = sub * (gst / 100);
    const total = sub + tax;
    const el = document.getElementById('mTxnTotalPreview');
    if (el) el.textContent = `Subtotal: ${fmtMoney(sub)} + GST (${gst}%): ${fmtMoney(tax)} = Total: ${fmtMoney(total)}`;
  }

  async function submitTxnForm(e, txnType) {
    e.preventDefault();
    const c = state.company;
    if (!c) return;
    const date = document.getElementById('mTxnDate').value;
    const notes = document.getElementById('mTxnNotes').value.trim();

    const arrMap = {
      'Sale': { key: 'transactions', prefix: 'INV' },
      'Sale Invoice': { key: 'transactions', prefix: 'INV' },
      'Mobile POS': { key: 'transactions', prefix: 'POS' },
      'Sale Order': { key: 'saleOrders', prefix: 'SO' },
      'Estimate': { key: 'estimates', prefix: 'EST' },
      'Estimate/Quotation': { key: 'estimates', prefix: 'EST' },
      'Proforma Invoice': { key: 'proformas', prefix: 'PI' },
      'Delivery Challan': { key: 'deliveryChallans', prefix: 'DC' },
      'Credit Note': { key: 'creditNotes', prefix: 'CN' },
      'Sale Return': { key: 'creditNotes', prefix: 'CN' },
      'Purchase': { key: 'purchases', prefix: 'PUR' },
      'Purchase Order': { key: 'purchaseOrders', prefix: 'PO' },
      'Debit Note': { key: 'debitNotes', prefix: 'DN' },
      'Purchase Return': { key: 'debitNotes', prefix: 'DN' },
      'Payment-In': { key: 'paymentsIn', prefix: 'REC' },
      'Payment-Out': { key: 'paymentsOut', prefix: 'PAY' },
      'Expenses': { key: 'expenses', prefix: 'EXP' },
      'P2P Transfer': { key: 'p2pTransfers', prefix: 'P2P' }
    };
    const meta = arrMap[txnType] || arrMap['Sale'];
    if (!Array.isArray(c[meta.key])) c[meta.key] = [];
    const seq = c[meta.key].length + 1;
    const num = `${meta.prefix}/26-27/${String(seq).padStart(3, '0')}`;

    const isPayment = txnType === 'Payment-In' || txnType === 'Payment-Out' || txnType === 'Expenses' || txnType === 'P2P Transfer';
    let partyName = '';
    let partyId = '';
    if (txnType === 'Expenses' || txnType === 'P2P Transfer') {
      partyName = document.getElementById('mTxnPartyName').value.trim();
    } else {
      partyId = document.getElementById('mTxnPartyId').value;
      const p = (c.parties || []).find(x => x.id === partyId);
      partyName = p ? p.name : 'Walk-in';
    }

    let rec = {
      id: 'mob_' + Date.now(),
      date,
      createdAt: new Date().toISOString(),
      createdBy: state.user ? state.user.username : 'Mobile',
      partyId,
      partyName,
      invoiceNumber: num,
      number: num,
      notes
    };

    if (isPayment) {
      const amt = Number(document.getElementById('mTxnAmount').value || 0);
      rec.amount = amt;
      rec.totalAmount = amt;
      rec.paidAmount = amt;
      rec.balanceDue = 0;
      rec.paymentMode = document.getElementById('mTxnMode').value;
      rec.status = 'PAID';
    } else {
      const itemId = document.getElementById('mTxnItemId').value;
      const item = (c.items || []).find(i => i.id === itemId);
      const qty = Number(document.getElementById('mTxnQty').value || 1);
      const rate = Number(document.getElementById('mTxnRate').value || 0);
      const gst = Number(document.getElementById('mTxnGst').value || 0);
      const paid = Number(document.getElementById('mTxnPaid').value || 0);
      const sub = qty * rate;
      const tax = sub * (gst / 100);
      const total = sub + tax;
      rec.items = [{ itemId, name: item ? item.name : 'Item', qty, rate, gstRate: gst, taxAmount: tax, amount: total }];
      rec.subtotal = sub;
      rec.taxAmount = tax;
      rec.totalAmount = total;
      rec.paidAmount = paid;
      rec.balanceDue = Math.max(0, total - paid);
      rec.status = rec.balanceDue <= 0 ? 'PAID' : paid > 0 ? 'PARTIAL' : 'UNPAID';
    }

    c[meta.key].unshift(rec);
    await saveCompanyToCloud(`Created ${txnType} ${num}`);
    closeFullModal();
    showToast(`${txnType} ${num} saved & synced`);
  }

  function openPartyForm(partyId) {
    const p = partyId ? ((state.company && state.company.parties) || []).find(x => x.id === partyId) : null;
    openFullModal(p ? 'Edit Party' : 'Add New Party', `
      <form onsubmit="UbitMobile.submitPartyForm(event, '${esc(partyId || '')}')">
        <div class="m-card">
          <label class="m-label">Party Name *</label>
          <input type="text" id="mPartyName" class="m-input" value="${esc(p ? p.name : '')}" required />
          <label class="m-label">Phone</label>
          <input type="text" id="mPartyPhone" class="m-input" value="${esc(p ? p.phone || '' : '')}" />
          <label class="m-label">GSTIN</label>
          <input type="text" id="mPartyGstin" class="m-input" value="${esc(p ? p.gstin || '' : '')}" />
          <label class="m-label">Type</label>
          <select id="mPartyType" class="m-select">
            <option value="Customer" ${!p || p.type === 'Customer' ? 'selected' : ''}>Customer</option>
            <option value="Supplier" ${p && p.type === 'Supplier' ? 'selected' : ''}>Supplier</option>
          </select>
          <label class="m-label">Opening Balance (₹)</label>
          <input type="number" step="0.01" id="mPartyBal" class="m-input" value="${Number(p ? p.openingBalance || 0 : 0)}" />
        </div>
        <button type="submit" class="btn-login-submit">Save Party</button>
      </form>
    `);
  }

  async function submitPartyForm(e, partyId) {
    e.preventDefault();
    const c = state.company;
    if (!Array.isArray(c.parties)) c.parties = [];
    const name = document.getElementById('mPartyName').value.trim();
    const phone = document.getElementById('mPartyPhone').value.trim();
    const gstin = document.getElementById('mPartyGstin').value.trim();
    const type = document.getElementById('mPartyType').value;
    const bal = Number(document.getElementById('mPartyBal').value || 0);
    if (partyId) {
      const p = c.parties.find(x => x.id === partyId);
      if (p) Object.assign(p, { name, phone, gstin, type, openingBalance: bal });
    } else {
      c.parties.unshift({ id: 'pty_' + Date.now(), name, phone, gstin, type, openingBalance: bal, currentBalance: bal });
    }
    await saveCompanyToCloud(`${partyId ? 'Updated' : 'Added'} Party ${name}`);
    closeFullModal();
    showToast('Party saved');
  }

  function openItemForm(itemId) {
    const it = itemId ? ((state.company && state.company.items) || []).find(x => x.id === itemId) : null;
    openFullModal(it ? 'Edit Item' : 'Add New Item', `
      <form onsubmit="UbitMobile.submitItemForm(event, '${esc(itemId || '')}')">
        <div class="m-card">
          <label class="m-label">Item Name *</label>
          <input type="text" id="mItemName" class="m-input" value="${esc(it ? it.name : '')}" required />
          <label class="m-label">Item Code</label>
          <input type="text" id="mItemCode" class="m-input" value="${esc(it ? it.code || it.itemCode || '' : '')}" />
          <label class="m-label">Category</label>
          <input type="text" id="mItemCat" class="m-input" value="${esc(it ? it.category || '' : '')}" />
          <label class="m-label">HSN / SAC</label>
          <input type="text" id="mItemHsn" class="m-input" value="${esc(it ? it.hsn || '' : '')}" />
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
            <div>
              <label class="m-label">Sale Price (₹)</label>
              <input type="number" step="0.01" id="mItemSale" class="m-input" value="${Number(it ? it.salePrice || 0 : 0)}" required />
            </div>
            <div>
              <label class="m-label">Purchase Price (₹)</label>
              <input type="number" step="0.01" id="mItemPur" class="m-input" value="${Number(it ? it.purchasePrice || 0 : 0)}" />
            </div>
          </div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
            <div>
              <label class="m-label">Stock Qty</label>
              <input type="number" step="0.01" id="mItemStock" class="m-input" value="${Number(it ? it.stock ?? it.openingStock ?? 0 : 0)}" />
            </div>
            <div>
              <label class="m-label">GST %</label>
              <input type="number" step="0.01" id="mItemGst" class="m-input" value="${Number(it ? it.gstRate || 18 : 18)}" />
            </div>
          </div>
        </div>
        <button type="submit" class="btn-login-submit">Save Item</button>
      </form>
    `);
  }

  async function submitItemForm(e, itemId) {
    e.preventDefault();
    const c = state.company;
    if (!Array.isArray(c.items)) c.items = [];
    const payload = {
      name: document.getElementById('mItemName').value.trim(),
      code: document.getElementById('mItemCode').value.trim(),
      category: document.getElementById('mItemCat').value.trim(),
      hsn: document.getElementById('mItemHsn').value.trim(),
      salePrice: Number(document.getElementById('mItemSale').value || 0),
      purchasePrice: Number(document.getElementById('mItemPur').value || 0),
      stock: Number(document.getElementById('mItemStock').value || 0),
      gstRate: Number(document.getElementById('mItemGst').value || 18)
    };
    if (itemId) {
      const it = c.items.find(x => x.id === itemId);
      if (it) Object.assign(it, payload);
    } else {
      c.items.unshift(Object.assign({ id: 'itm_' + Date.now(), reservedQty: 0 }, payload));
    }
    await saveCompanyToCloud(`${itemId ? 'Updated' : 'Added'} Item ${payload.name}`);
    closeFullModal();
    showToast('Item saved');
  }

  function printTxn(id, type) {
    const t = getAllTransactions().find(x => x.id === id && x._type === type);
    if (!t) return;
    const c = state.company || {};
    const items = Array.isArray(t.items) ? t.items : [];
    openFullModal(`${type} Print Preview`, `
      <div class="m-card" id="mPrintArea" style="padding:18px;">
        <div style="border-bottom:2px solid #1570ef;padding-bottom:10px;margin-bottom:12px;">
          <div style="font-size:18px;font-weight:800;">${esc(c.name || c.businessName || 'UBIT Pro ERP')}</div>
          <div style="font-size:12px;color:#475467;">${esc(c.address || '')} ${c.gstin ? '• GSTIN: ' + esc(c.gstin) : ''}</div>
        </div>
        <div style="display:flex;justify-content:space-between;font-size:13px;margin-bottom:12px;">
          <div><b>${esc(type)}</b><br/>Party: <b>${esc(t.partyName || 'Walk-in')}</b></div>
          <div style="text-align:right;">#${esc(t.invoiceNumber || t.number || t.id)}<br/>${fmtDate(t.date || t.createdAt)}</div>
        </div>
        ${items.length ? `
          <table style="width:100%;border-collapse:collapse;font-size:12px;margin-bottom:12px;">
            <thead><tr style="background:#f2f7ff;text-align:left;"><th style="padding:6px;">Item</th><th style="padding:6px;">Qty</th><th style="padding:6px;text-align:right;">Amount</th></tr></thead>
            <tbody>
              ${items.map(i => `<tr style="border-bottom:1px solid #e4ebf5;"><td style="padding:6px;">${esc(i.name)}</td><td style="padding:6px;">${i.qty}</td><td style="padding:6px;text-align:right;">${fmtMoney(i.amount || i.qty * i.rate)}</td></tr>`).join('')}
            </tbody>
          </table>
        ` : ''}
        <div style="display:flex;justify-content:space-between;font-size:16px;font-weight:800;border-top:1px solid #d0d5dd;padding-top:10px;">
          <span>Total Amount</span>
          <span>${fmtMoney(t.totalAmount || t.amount || 0)}</span>
        </div>
      </div>
    `, `<button type="button" class="btn-primary-pill" style="padding:7px 14px;font-size:12px;" onclick="window.print()">Print / PDF</button>`);
  }

  function shareTxn(id, type) {
    const t = getAllTransactions().find(x => x.id === id && x._type === type);
    if (!t) return;
    const text = `${type} #${t.invoiceNumber || t.number || t.id} - ${t.partyName || ''} - ${fmtMoney(t.totalAmount || t.amount || 0)}`;
    if (navigator.share) {
      navigator.share({ title: type, text }).catch(() => {});
    } else if (navigator.clipboard) {
      navigator.clipboard.writeText(text);
      showToast('Copied transaction details');
    }
  }

  async function deleteTxn(id, type) {
    if (!confirm(`Move this ${type} to Recycle Bin?`)) return;
    const c = state.company;
    const keys = ['transactions', 'saleOrders', 'estimates', 'proformas', 'deliveryChallans', 'creditNotes', 'purchases', 'purchaseOrders', 'debitNotes', 'paymentsIn', 'paymentsOut', 'expenses'];
    for (const k of keys) {
      const arr = c[k];
      if (Array.isArray(arr)) {
        const found = arr.find(x => x && x.id === id);
        if (found) {
          found.isDeleted = true;
          found.deletedAt = new Date().toISOString();
          break;
        }
      }
    }
    await saveCompanyToCloud(`Deleted ${type}`);
    renderCurrentTab();
    showToast('Moved to Recycle Bin');
  }

  function openReport(reportName) {
    const c = state.company || {};
    const txns = getAllTransactions();
    let body = '';
    if (reportName === 'Stock Summary' || reportName === 'Low Stock Summary') {
      const items = (c.items || []).filter(i => i && !i.isDeleted && (reportName !== 'Low Stock Summary' || Number(i.stock || 0) <= Number(i.minStock || 10)));
      body = items.map(i => `<div class="m-txn-card"><b>${esc(i.name)}</b><div style="font-size:12px;color:#667085;">Stock: ${Number(i.stock || 0)} • Value: ${fmtMoney(Number(i.stock || 0) * Number(i.purchasePrice || 0))}</div></div>`).join('') || '<div class="m-card">No records.</div>';
    } else if (reportName === 'Profit & Loss' || reportName === 'Balance Sheet') {
      const sales = (c.transactions || []).filter(x => x && !x.isDeleted).reduce((s, x) => s + Number(x.totalAmount || 0), 0);
      const pur = (c.purchases || []).filter(x => x && !x.isDeleted).reduce((s, x) => s + Number(x.totalAmount || 0), 0);
      const exp = (c.expenses || []).filter(x => x && !x.isDeleted).reduce((s, x) => s + Number(x.amount || x.totalAmount || 0), 0);
      body = `
        <div class="m-card">
          <div class="m-menu-row"><span>Total Sales</span><b>${fmtMoney(sales)}</b></div>
          <div class="m-menu-row"><span>Total Purchases</span><b>${fmtMoney(pur)}</b></div>
          <div class="m-menu-row"><span>Total Expenses</span><b>${fmtMoney(exp)}</b></div>
          <div class="m-menu-row"><span>Net Profit / Loss</span><b style="color:#0f172a">${fmtMoney(sales - pur - exp)}</b></div>
        </div>
      `;
    } else {
      body = txns.slice(0, 60).map(t => `<div class="m-txn-card"><div class="m-txn-top"><b>${esc(t.partyName || t._type)}</b><span>${fmtMoney(t.totalAmount || t.amount || 0)}</span></div><div style="font-size:11px;color:#667085;">${esc(t._type)} • #${esc(t.invoiceNumber || t.number || t.id)} • ${fmtDate(t.date)}</div></div>`).join('') || '<div class="m-card">No entries.</div>';
    }
    openFullModal(reportName, body);
  }

  function openReportsMenu() {
    const names = ['Sale Report', 'Purchase Report', 'Day Book', 'All Txns Report', 'Profit & Loss', 'Balance Sheet', 'Stock Summary', 'Low Stock Summary', 'Billwise PnL'];
    openFullModal('Reports', `<div class="m-card">${names.map(n => `<button type="button" class="m-menu-row" onclick="UbitMobile.openReport('${n}')"><span class="m-menu-left">${n}</span><span>›</span></button>`).join('')}</div>`);
  }

  function openCashBank() {
    const c = state.company || {};
    const banks = (c.bankAccounts || []).filter(b => b && !b.isDeleted);
    const bankBal = banks.reduce((s, b) => s + toNum(b.balance ?? b.openingBalance ?? 0), 0);
    const cashBal = toNum(c.cashBalance || 0);
    openFullModal('Cash & Bank', `
      <button type="button" class="m-cb-card" onclick="UbitMobile.openCashInHand()">
        <div>
          <div style="font-size:14px;font-weight:700;color:#0f172a;">Cash In-Hand</div>
          <div style="font-size:11px;color:#64748b;margin-top:2px;">Tap to view cash transactions</div>
        </div>
        <div style="display:flex;align-items:center;gap:8px;">
          <b style="font-size:14px;color:#0f172a;">${fmtMoney(cashBal)}</b>
          <span style="font-size:16px;color:#64748b;">›</span>
        </div>
      </button>
      <button type="button" class="m-cb-card" onclick="UbitMobile.openBankAccounts()">
        <div>
          <div style="font-size:14px;font-weight:700;color:#0f172a;">Bank Accounts</div>
          <div style="font-size:11px;color:#64748b;margin-top:2px;">${banks.length} bank account${banks.length === 1 ? '' : 's'} • Tap to view all banks</div>
        </div>
        <div style="display:flex;align-items:center;gap:8px;">
          <b style="font-size:14px;color:#0f172a;">${fmtMoney(bankBal)}</b>
          <span style="font-size:16px;color:#64748b;">›</span>
        </div>
      </button>
    `);
  }

  function openCashInHand() {
    const c = state.company || {};
    const cashBal = toNum(c.cashBalance || 0);
    const cashTxns = getAllTransactions().filter(t => String(t.paymentMode || t.mode || 'Cash').toLowerCase().includes('cash')).slice(0, 50);
    openFullModal('Cash In-Hand', `
      <div class="m-card">
        <div class="m-metric-lbl">Current Cash Balance</div>
        <div style="font-size:20px;font-weight:800;color:#0f172a;margin-top:4px;">${fmtMoney(cashBal)}</div>
      </div>
      ${cashTxns.map(t => `
        <div class="m-txn-card">
          <div class="m-txn-top">
            <div class="m-txn-party">${esc(t.partyName || t._type)}</div>
            <div class="m-txn-ref">#${esc(t.invoiceNumber || t.number || t.id)}<br/>${fmtDate(t.date || t.createdAt)}</div>
          </div>
          <div class="m-txn-bottom">
            <span class="m-pill cat">${esc(t._type.toUpperCase())}</span>
            <b>${fmtMoney(t.paidAmount || t.totalAmount || t.amount || 0)}</b>
          </div>
        </div>
      `).join('') || '<div class="m-card" style="text-align:center;color:#64748b;">No cash transactions recorded.</div>'}
    `);
  }

  function openBankAccounts() {
    const c = state.company || {};
    const banks = (c.bankAccounts || []).filter(b => b && !b.isDeleted);
    const total = banks.reduce((s, b) => s + toNum(b.balance ?? b.openingBalance ?? 0), 0);
    openFullModal('Bank Accounts', `
      <div class="m-card">
        <div class="m-metric-lbl">Total Bank Balance (${banks.length} Account${banks.length === 1 ? '' : 's'})</div>
        <div style="font-size:20px;font-weight:800;color:#0f172a;margin-top:4px;">${fmtMoney(total)}</div>
      </div>
      ${banks.map(b => `
        <div class="m-txn-card">
          <div class="m-txn-top">
            <div class="m-txn-party">${esc(b.bankName || b.name || 'Bank Account')}</div>
            <b>${fmtMoney(b.balance ?? b.openingBalance ?? 0)}</b>
          </div>
          <div style="font-size:11px;color:#64748b;margin-top:4px;">
            ${b.accountNumber ? 'A/C: ' + esc(b.accountNumber) : 'Account'} ${b.ifsc ? '• IFSC: ' + esc(b.ifsc) : ''}
          </div>
        </div>
      `).join('') || '<div class="m-card" style="text-align:center;color:#64748b;">No bank accounts added.</div>'}
    `);
  }

  const ICON_EDIT = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>';
  const ICON_FILTER = '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3"/></svg>';

  function renderPartyDetailContent() {
    const id = state.partyDetailId;
    const c = state.company || {};
    const p = (c.parties || []).find(x => x && x.id === id);
    if (!p) return;
    const modal = document.getElementById('mFullModal');
    if (!modal || modal.classList.contains('hidden')) return;

    const bal = toNum(p.currentBalance ?? p.openingBalance ?? 0);
    const balLabel = Math.abs(bal) < 0.005
      ? `Balance Clear: ${fmtMoney(0)}`
      : (bal > 0 ? `You'll Get: ${fmtMoney(bal)}` : `You'll Give: ${fmtMoney(Math.abs(bal))}`);
    const creditTxt = toNum(p.creditLimit) > 0 ? `Credit Limit: ${fmtMoney(p.creditLimit)}` : 'No Credit Limit Set';

    let txns = getAllTransactions().filter(t => t.partyId === id || (p.name && t.partyName === p.name));
    if (state.partySelectedFilters.length > 0) {
      txns = txns.filter(t => state.partySelectedFilters.includes(t._type));
    }
    const q = state.partySearchQuery.trim().toLowerCase();
    if (q) {
      txns = txns.filter(t =>
        String(t._type || '').toLowerCase().includes(q) ||
        String(t.invoiceNumber || t.billNumber || t.orderNumber || t.receiptNumber || t.number || t.id || '').toLowerCase().includes(q) ||
        String(t.notes || '').toLowerCase().includes(q)
      );
    }

    const filterCount = state.partySelectedFilters.length;
    const rightBtns = `
      <div style="display:flex;align-items:center;gap:4px;">
        <button type="button" class="m-act-icon" title="Edit Party" onclick="UbitMobile.openPartyForm('${esc(p.id)}')">${ICON_EDIT}</button>
        <button type="button" class="m-act-icon" title="More" onclick="UbitMobile.openPartyActionSheet('${esc(p.id)}')">${ICON_DOTS}</button>
      </div>
    `;

    modal.innerHTML = `
      <div class="m-full-header no-print">
        <button type="button" class="m-act-icon" onclick="UbitMobile.closeFullModal()" style="font-size:18px;" aria-label="Back">←</button>
        <div style="font-weight:700;font-size:14px;flex:1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">Party Details</div>
        <div>${rightBtns}</div>
      </div>
      <div class="m-full-body">
        <div class="m-party-summary-card">
          <div class="m-party-summary-top">
            <div style="min-width:0;">
              <div style="font-size:14px;font-weight:700;color:#0f172a;word-break:break-word;">${esc(p.name)}</div>
              ${p.phone
                ? `<div style="font-size:12px;color:#475569;margin-top:3px;">${esc(p.phone)}</div>`
                : `<button type="button" style="border:none;background:none;padding:2px 0;color:#0f172a;font-size:12px;font-weight:700;text-decoration:underline;cursor:pointer;margin-top:2px;" onclick="UbitMobile.openPartyForm('${esc(p.id)}')">Add Phone</button>`
              }
            </div>
            <div style="text-align:right;flex-shrink:0;">
              <div style="font-size:12px;font-weight:700;color:#0f172a;">${balLabel}</div>
              <div style="font-size:11px;color:#64748b;margin-top:3px;">${creditTxt}</div>
            </div>
          </div>
          <div class="m-party-summary-actions">
            <button type="button" class="m-party-summary-act ${bal > 0 ? '' : 'muted'}" onclick="UbitMobile.sendPartyReminder('${esc(p.id)}')">Send Reminder</button>
            <button type="button" class="m-party-summary-act" onclick="UbitMobile.sharePartyStatement('${esc(p.id)}')">Send Statement</button>
          </div>
        </div>

        <div class="m-search-row">
          <div class="m-search-box">
            <input type="text" placeholder="Search Transactions" value="${esc(state.partySearchQuery)}" oninput="UbitMobile.onPartyTxnSearch(this.value)" />
          </div>
          <button type="button" class="m-filter-btn" onclick="UbitMobile.openPartyFilterSheet('${esc(p.id)}')" title="Filter Transactions">
            ${ICON_FILTER}
            ${filterCount > 0 ? `<span class="m-filter-badge">${filterCount}</span>` : ''}
          </button>
        </div>

        ${txns.length === 0 ? `<div class="m-card" style="text-align:center;color:#64748b;padding:24px;">No transactions found for this party.</div>` : txns.map(t => {
          const total = toNum(t.totalAmount || t.amount || t.grandTotal || 0);
          const paid = toNum(t.paidAmount || t.receivedAmount || 0);
          const balVal = t.balanceDue != null ? toNum(t.balanceDue) : Math.max(0, total - paid);
          const isPay = t._type === 'Payment-In' || t._type === 'Payment-Out';
          const ref = t.invoiceNumber || t.billNumber || t.orderNumber || t.receiptNumber || t.number || t.id || '-';
          const status = t.status || (t._type === 'Sale Order' ? 'OPEN' : isPay ? (balVal <= 0 ? 'USED' : 'UNUSED') : (balVal <= 0 ? 'PAID' : paid > 0 ? 'PARTIAL' : 'UNPAID'));
          const pillCls = status.toUpperCase().includes('PAID') && !status.toUpperCase().includes('UNPAID') ? 'paid' : status.toUpperCase().includes('UNPAID') ? 'unpaid' : '';
          return `
            <div class="m-txn-card">
              <div class="m-txn-top">
                <div class="m-txn-party">${esc(t._type)}</div>
                <div class="m-txn-ref">#${esc(ref)}<br/>${fmtDate(t.date || t.createdAt)}</div>
              </div>
              <div class="m-txn-mid">
                <span class="m-pill ${pillCls}">${esc(String(status).toUpperCase())}</span>
              </div>
              <div class="m-txn-bottom">
                <div class="m-metrics">
                  <div>
                    <div class="m-metric-lbl">Total</div>
                    <div class="m-metric-val">${fmtMoney(total)}</div>
                  </div>
                  <div>
                    <div class="m-metric-lbl">${isPay ? 'Unused' : 'Balance'}</div>
                    <div class="m-metric-val">${fmtMoney(balVal)}</div>
                  </div>
                </div>
                <div class="m-card-actions">
                  <button type="button" class="m-act-icon" title="Print" onclick="UbitMobile.printTxn('${esc(t.id)}','${esc(t._type)}')">${ICON_PRINT}</button>
                  <button type="button" class="m-act-icon" title="Share" onclick="UbitMobile.shareTxn('${esc(t.id)}','${esc(t._type)}')">${ICON_SHARE}</button>
                  <button type="button" class="m-act-icon" title="Actions" onclick="UbitMobile.openTxnActionSheet('${esc(t.id)}','${esc(t._type)}')">${ICON_DOTS}</button>
                </div>
              </div>
            </div>
          `;
        }).join('')}
      </div>
      <div class="m-party-bottom-bar no-print">
        <button type="button" class="m-party-btn-outline" onclick="UbitMobile.openTxnForm('Payment-In', '${esc(p.id)}')">Take Payment</button>
        <button type="button" class="m-party-plus-btn" title="Add Transaction" onclick="UbitMobile.openAddTransactionSheet('${esc(p.id)}')">+</button>
        <button type="button" class="m-party-btn-solid" onclick="UbitMobile.openTxnForm('Sale', '${esc(p.id)}')">Add Sale</button>
      </div>
    `;
  }

  function openPartyDetail(partyId) {
    state.partyDetailId = partyId;
    state.partySearchQuery = '';
    state.partySelectedFilters = [];
    state.partyPendingFilters = [];
    const m = document.getElementById('mFullModal');
    m.classList.remove('hidden');
    try { window.history.pushState({ ubitMobileModal: true }, ''); } catch (e) {}
    renderPartyDetailContent();
  }

  function openPartyFilterSheet() {
    state.partyPendingFilters = state.partySelectedFilters.slice();
    const types = [
      'Sale',
      'Payment-In',
      'Sale Order',
      'Credit Note',
      'Delivery Challan',
      'Estimate',
      'Proforma Invoice',
      'Purchase',
      'Payment-Out',
      'Purchase Order',
      'Debit Note',
      'Expenses'
    ];
    openSheet(`
      <div class="m-sheet-header"><h3>Filter Transactions</h3><button type="button" class="m-act-icon" onclick="UbitMobile.closeSheet()">✕</button></div>
      <div>
        ${types.map(t => `
          <label class="m-filter-row">
            <span>${esc(t)}</span>
            <input type="checkbox" style="width:18px;height:18px;accent-color:#0f172a;" ${state.partyPendingFilters.includes(t) ? 'checked' : ''} onchange="UbitMobile.togglePartyPendingFilter('${esc(t)}', this.checked)" />
          </label>
        `).join('')}
      </div>
      <div class="m-sheet-footer">
        <button type="button" class="btn-secondary-pill" onclick="UbitMobile.clearPartyFilters()">Clear</button>
        <button type="button" class="btn-primary-pill" onclick="UbitMobile.applyPartyFilters()">Apply</button>
      </div>
    `);
  }

  function openPartyActionSheet(partyId) {
    openSheet(`
      <div class="m-sheet-header"><h3>Party Actions</h3><button type="button" class="m-act-icon" onclick="UbitMobile.closeSheet()">✕</button></div>
      <div class="m-card" style="margin:0;box-shadow:none;border:none;padding:0;">
        <button type="button" class="m-menu-row" onclick="UbitMobile.closeSheet();UbitMobile.openPartyForm('${esc(partyId)}')"><span class="m-menu-left">Edit Party</span><span>›</span></button>
        <button type="button" class="m-menu-row" onclick="UbitMobile.closeSheet();UbitMobile.sharePartyStatement('${esc(partyId)}')"><span class="m-menu-left">Share Statement</span><span>›</span></button>
      </div>
    `);
  }

  function sendPartyReminder(partyId) {
    const p = ((state.company && state.company.parties) || []).find(x => x.id === partyId);
    if (!p) return;
    const bal = toNum(p.currentBalance ?? p.openingBalance ?? 0);
    if (bal <= 0) { showToast('Balance is clear'); return; }
    const msg = `Payment Reminder: ${p.name}, pending balance is ${fmtMoney(bal)}.`;
    if (navigator.share) navigator.share({ title: 'Payment Reminder', text: msg }).catch(() => {});
    else if (navigator.clipboard) { navigator.clipboard.writeText(msg); showToast('Reminder copied'); }
  }

  function sharePartyStatement(partyId) {
    const p = ((state.company && state.company.parties) || []).find(x => x.id === partyId);
    if (!p) return;
    const txns = getAllTransactions().filter(t => t.partyId === partyId || t.partyName === p.name);
    const bal = toNum(p.currentBalance ?? p.openingBalance ?? 0);
    const msg = `Statement for ${p.name}\nBalance: ${fmtMoney(bal)}\nTransactions: ${txns.length}`;
    if (navigator.share) navigator.share({ title: `${p.name} Statement`, text: msg }).catch(() => {});
    else if (navigator.clipboard) { navigator.clipboard.writeText(msg); showToast('Statement copied'); }
  }

  function openActivityLog() {
    const logs = (state.company && state.company.auditTrail) || [];
    openFullModal('Activity Log', logs.slice(0, 100).map(l => `
      <div class="m-txn-card">
        <div class="m-txn-top"><b>${esc(l.action)}</b><span class="m-pill cat">${esc(l.user || 'User')}</span></div>
        <div style="font-size:11px;color:#667085;margin-top:4px;">${fmtDate(l.timestamp)} • ${esc(l.platform || 'Desktop')}</div>
      </div>
    `).join('') || '<div class="m-card">No activity recorded yet.</div>');
  }

  function openCompanySwitcher() {
    openSheet(`
      <div class="m-sheet-header"><h3>Switch / Add Company</h3><button type="button" class="m-act-icon" onclick="UbitMobile.closeSheet()">✕</button></div>
      <button type="button" class="btn-primary-pill" style="width:100%;margin-bottom:12px;" onclick="UbitMobile.closeSheet();UbitMobile.openAddCompanyForm()">+ Add New Company</button>
      ${state.companiesIndex.map(c => `
        <button type="button" class="m-menu-row" onclick="UbitMobile.selectCompany('${esc(c.id)}')">
          <span class="m-menu-left">${esc(c.name || c.businessName)}</span>
          <span style="color:${c.id === state.activeCompanyId ? '#0f172a' : '#64748b'};font-weight:700;white-space:nowrap;">${c.id === state.activeCompanyId ? '✓ Active' : 'Select'}</span>
        </button>
      `).join('')}
    `);
  }

  function openAddCompanyForm() {
    openFullModal('Add New Company', `
      <form onsubmit="UbitMobile.submitAddCompanyForm(event)" class="m-card" style="display:flex;flex-direction:column;gap:10px;">
        <div>
          <label class="m-label">Business / Company Name *</label>
          <input id="mNewCompName" type="text" class="m-input" placeholder="e.g. Sri Lakshmi Enterprises" required />
        </div>
        <div>
          <label class="m-label">Phone Number</label>
          <input id="mNewCompPhone" type="tel" class="m-input" placeholder="10-digit mobile" />
        </div>
        <div>
          <label class="m-label">Email</label>
          <input id="mNewCompEmail" type="email" class="m-input" placeholder="billing@company.com" />
        </div>
        <div>
          <label class="m-label">GSTIN (Optional)</label>
          <input id="mNewCompGstin" type="text" class="m-input" placeholder="15-digit GSTIN" />
        </div>
        <div>
          <label class="m-label">State</label>
          <input id="mNewCompState" type="text" class="m-input" value="Tamil Nadu" />
        </div>
        <div>
          <label class="m-label">Address</label>
          <textarea id="mNewCompAddr" class="m-input" rows="2" placeholder="Business address"></textarea>
        </div>
        <button type="submit" class="btn-primary-pill" style="width:100%;margin-top:6px;">Create & Open Company</button>
      </form>
    `);
  }

  async function submitAddCompanyForm(e) {
    e.preventDefault();
    const name = (document.getElementById('mNewCompName').value || '').trim();
    if (!name) return;
    const phone = (document.getElementById('mNewCompPhone').value || '').trim();
    const email = (document.getElementById('mNewCompEmail').value || '').trim();
    const gstin = (document.getElementById('mNewCompGstin').value || '').trim().toUpperCase();
    const st = (document.getElementById('mNewCompState').value || 'Tamil Nadu').trim();
    const addr = (document.getElementById('mNewCompAddr').value || '').trim();
    const newId = 'comp_' + Date.now();
    const newComp = {
      id: newId,
      name,
      businessName: name,
      phone,
      email,
      gstin,
      state: st,
      address: addr,
      createdBy: state.user ? (state.user.id || state.user.username) : 'MobileUser',
      ownerUsername: state.user ? state.user.username : 'MobileUser',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      parties: [],
      items: [],
      transactions: [],
      purchases: [],
      paymentsIn: [],
      paymentsOut: [],
      expenses: [],
      quotations: [],
      proformaInvoices: [],
      saleOrders: [],
      purchaseOrders: [],
      deliveryChallans: [],
      creditNotes: [],
      debitNotes: [],
      bankAccounts: [],
      cheques: [],
      loanAccounts: [],
      godowns: [{ id: 'gd_main', name: 'Main Godown', location: st || 'Primary' }],
      manufactureEntries: [],
      recycleBin: [],
      auditTrail: [{
        id: 'aud_' + Date.now(),
        timestamp: new Date().toISOString(),
        user: state.user ? state.user.username : 'MobileUser',
        platform: 'Mobile',
        action: 'Created Company ' + name
      }],
      cashBalance: 0
    };
    state.companiesIndex.push({
      id: newId,
      name,
      businessName: name,
      createdBy: newComp.createdBy,
      ownerUsername: newComp.ownerUsername
    });
    state.activeCompanyId = newId;
    state.company = newComp;
    state.isDemo = false;
    try { localStorage.setItem('ubit_mobile_comp_' + newId, JSON.stringify(newComp)); } catch (err) {}
    if (isLocalOrApiHost()) {
      try {
        await fetch('/api/company/save', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ companyId: newId, data: newComp })
        });
      } catch (err) {}
    }
    await saveCompanyToCloud('Created Company ' + name);
    closeFullModal();
    switchTab('home', true);
    updateTopBar();
    showToast('Company created: ' + name);
  }

  function openGodownManagement() {
    const c = state.company || {};
    const gds = (c.godowns || []).filter(g => g && !g.isDeleted);
    openFullModal('Godown Management', `
      <div class="m-card">
        <div class="m-card-title"><span>Godowns (${gds.length})</span></div>
        ${gds.map(g => `<div class="m-menu-row"><span class="m-menu-left">${esc(g.name || 'Main Godown')}</span><span style="font-size:11px;color:#64748b;">${esc(g.location || 'Primary')}</span></div>`).join('') || '<div style="color:#64748b;">Default Main Godown active.</div>'}
      </div>
    `);
  }

  function openManufacture() {
    const c = state.company || {};
    const list = (c.manufactureEntries || []).filter(m => m && !m.isDeleted);
    openFullModal('Manufacture / BOM', list.map(m => `
      <div class="m-txn-card">
        <div class="m-txn-top"><div class="m-txn-party">${esc(m.productName || m.itemName || 'Finished Good')}</div><div class="m-txn-ref">${fmtDate(m.date)}</div></div>
        <div style="font-size:11px;color:#64748b;margin-top:4px;">Qty Produced: ${Number(m.qty || m.quantity || 0)}</div>
      </div>
    `).join('') || '<div class="m-card">No manufacturing entries recorded.</div>');
  }

  function openLoanAccounts() {
    const c = state.company || {};
    const loans = (c.loanAccounts || []).filter(l => l && !l.isDeleted);
    openFullModal('Loan Accounts', loans.map(l => `
      <div class="m-txn-card">
        <div class="m-txn-top"><div class="m-txn-party">${esc(l.name || l.lenderName || 'Loan Account')}</div><div class="m-txn-ref">${fmtMoney(l.balance || l.principalAmount || 0)}</div></div>
      </div>
    `).join('') || '<div class="m-card">No loan accounts recorded.</div>');
  }

  function openImportExport() {
    openFullModal('Import / Export Data', `
      <div class="m-card">
        <div class="m-card-title"><span>Company Data Export</span></div>
        <button type="button" class="btn-primary-pill" style="width:100%;" onclick="UbitMobile.exportCompanyBackup()">Download Full JSON Backup</button>
      </div>
    `);
  }

  function openTallyExport() {
    openFullModal('Export to Tally', `
      <div class="m-card">
        <div class="m-card-title"><span>Tally ERP 9 / TallyPrime XML</span></div>
        <p style="font-size:12px;color:#475569;margin:0 0 10px;">Export current company vouchers and ledgers.</p>
        <button type="button" class="btn-primary-pill" style="width:100%;" onclick="UbitMobile.exportCompanyBackup()">Export Company Data</button>
      </div>
    `);
  }

  function openBulkUpdateItems() {
    const c = state.company || {};
    const items = (c.items || []).filter(i => i && !i.isDeleted);
    openFullModal('Update Items In Bulk', items.slice(0, 60).map(i => `
      <div class="m-txn-card" onclick="UbitMobile.openItemForm('${esc(i.id)}')">
        <div class="m-txn-top"><div class="m-txn-party">${esc(i.name)}</div><div class="m-txn-ref">Sale: ${fmtMoney(i.salePrice || 0)}</div></div>
        <div style="font-size:11px;color:#64748b;">Stock: ${Number(i.stock || 0)} • Tap to edit</div>
      </div>
    `).join('') || '<div class="m-card">No items found.</div>');
  }

  function openRecycleBin() {
    const c = state.company || {};
    const bin = Array.isArray(c.recycleBin) ? c.recycleBin : [];
    openFullModal('Recycle Bin', bin.slice(0, 60).map(r => `
      <div class="m-txn-card">
        <div class="m-txn-top"><div class="m-txn-party">${esc(r.label || r.name || r.partyName || r.type || 'Deleted Record')}</div><div class="m-txn-ref">${fmtDate(r.deletedAt)}</div></div>
      </div>
    `).join('') || '<div class="m-card">Recycle Bin is empty.</div>');
  }

  function openInvoiceDesigner() {
    const c = state.company || {};
    openFullModal('Invoice Template Designer', `
      <div class="m-card">
        <div class="m-menu-row"><span>Active Template</span><b>${esc(c.invoiceTemplate || 'Classic GST')}</b></div>
        <div class="m-menu-row"><span>Invoice Prefix</span><b>${esc(c.invoicePrefix || 'INV/')}</b></div>
        <div class="m-menu-row"><span>Company GSTIN</span><b>${esc(c.gstin || 'Not Set')}</b></div>
      </div>
    `);
  }

  function generateRandomAdminPwd() {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789@#';
    let pwd = '';
    if (window.crypto && window.crypto.getRandomValues) {
      const arr = new Uint32Array(10);
      window.crypto.getRandomValues(arr);
      for (let i = 0; i < 10; i++) pwd += chars[arr[i] % chars.length];
    } else {
      for (let i = 0; i < 10; i++) pwd += chars[Math.floor(Math.random() * chars.length)];
    }
    const el = document.getElementById('mAdmPwd');
    if (el) { el.value = pwd; el.type = 'text'; }
  }

  function calcExpiryDateFromDays(days) {
    const d = new Date(Date.now() + (Math.max(1, parseInt(days, 10) || 365) * 86400000));
    return String(d.getDate()).padStart(2, '0') + '/' + String(d.getMonth() + 1).padStart(2, '0') + '/' + d.getFullYear();
  }

  async function persistAdminUsers(nextUsers) {
    const prevUsers = (state.systemData && Array.isArray(state.systemData.users)) ? state.systemData.users.slice() : [];
    if (!state.systemData) state.systemData = {};
    state.systemData.users = nextUsers;
    let saved = false;
    if (isLocalOrApiHost()) {
      try {
        const res = await fetch('/api/auth/admin/users/save', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ users: nextUsers })
        });
        const j = await res.json();
        if (res.ok && j && j.success) {
          if (Array.isArray(j.users)) state.systemData.users = j.users;
          saved = true;
        }
      } catch (e) {}
    }
    const gh = state.systemData && state.systemData.githubConfig;
    if (gh && gh.token && gh.owner && gh.repo) {
      try {
        const path = 'data/system.json';
        const apiUrl = `https://api.github.com/repos/${gh.owner}/${gh.repo}/contents/${path}`;
        const cur = await fetch(apiUrl, { headers: { Authorization: `token ${gh.token}` } }).then(r => r.ok ? r.json() : null);
        const contentB64 = btoa(unescape(encodeURIComponent(JSON.stringify(state.systemData, null, 2))));
        const putRes = await fetch(apiUrl, {
          method: 'PUT',
          headers: { Authorization: `token ${gh.token}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ message: '[Mobile Admin] Update users', content: contentB64, sha: cur && cur.sha ? cur.sha : undefined, branch: gh.branch || 'main' })
        });
        if (putRes.ok) saved = true;
      } catch (e) {}
    }
    try {
      const rawSys = localStorage.getItem('ubit_erp_cloud_system_v1');
      const localSys = rawSys ? JSON.parse(rawSys) : {};
      localSys.users = state.systemData.users;
      localStorage.setItem('ubit_erp_cloud_system_v1', JSON.stringify(localSys));
      if (!isLocalOrApiHost() && !(gh && gh.token && gh.owner && gh.repo)) {
        saved = true;
      }
    } catch (e) {}
    if (!saved) {
      state.systemData.users = prevUsers;
      showToast('Failed to save to server');
      return false;
    }
    renderCurrentTab();
    return true;
  }

  async function adminCreateUser(e) {
    e.preventDefault();
    const name = (document.getElementById('mAdmClient').value || '').trim();
    const username = (document.getElementById('mAdmUser').value || '').trim();
    const password = (document.getElementById('mAdmPwd').value || '').trim();
    const licenseType = document.getElementById('mAdmLicType').value || 'desktop_mobile';
    const desktopLicenseCount = Math.max(1, parseInt(document.getElementById('mAdmDeskCnt').value, 10) || 1);
    const mobileLicenseCount = Math.max(1, parseInt(document.getElementById('mAdmMobCnt').value, 10) || 1);
    const validityDays = Math.max(1, parseInt(document.getElementById('mAdmDays').value, 10) || 365);
    if (!username || !password) { showToast('Enter User ID and Password'); return; }
    const users = (state.systemData && Array.isArray(state.systemData.users)) ? state.systemData.users.slice() : [];
    if (users.some(u => u && u.username && u.username.toLowerCase() === username.toLowerCase())) {
      showToast('User ID already exists');
      return;
    }
    const pwdHash = 'sha256:' + await sha256Hex(PWD_SALT + password);
    users.push({
      id: 'usr_' + Date.now(),
      username,
      name: name || username,
      password: pwdHash,
      role: 'User',
      licenseType,
      desktopLicenseCount,
      mobileLicenseCount,
      licenseCount: desktopLicenseCount,
      validityDays,
      expiryDate: calcExpiryDateFromDays(validityDays),
      isRestricted: false,
      bondedDesktopMacs: [],
      bondedMobileMacs: [],
      assignedCompanyIds: []
    });
    if (await persistAdminUsers(users)) {
      showToast('User created: ' + username);
    }
  }

  async function adminToggleRestrict(uid) {
    const users = (state.systemData && Array.isArray(state.systemData.users)) ? state.systemData.users.map(u => {
      if (u && u.id === uid) return Object.assign({}, u, { isRestricted: !u.isRestricted });
      return u;
    }) : [];
    if (await persistAdminUsers(users)) showToast('Updated user status');
  }

  async function adminDeleteUser(uid) {
    const users = (state.systemData && Array.isArray(state.systemData.users)) ? state.systemData.users.filter(u => u && u.id !== uid) : [];
    if (await persistAdminUsers(users)) showToast('User deleted');
  }

  function adminOpenResetPwd(uid) {
    const u = ((state.systemData && state.systemData.users) || []).find(x => x && x.id === uid);
    if (!u) return;
    openFullModal('Reset Password: ' + u.username, `
      <form onsubmit="UbitMobile.adminSubmitResetPwd(event, '${esc(uid)}')" class="m-card" style="display:flex;flex-direction:column;gap:10px;">
        <div><label class="m-label">New Password *</label><input id="mAdmResetP1" type="password" class="m-input" required /></div>
        <div><label class="m-label">Repeat Password *</label><input id="mAdmResetP2" type="password" class="m-input" required /></div>
        <button type="submit" class="btn-primary-pill" style="width:100%;">Update Password</button>
      </form>
    `);
  }

  async function adminSubmitResetPwd(e, uid) {
    e.preventDefault();
    const p1 = document.getElementById('mAdmResetP1').value;
    const p2 = document.getElementById('mAdmResetP2').value;
    if (!p1 || p1 !== p2) { showToast('Passwords do not match'); return; }
    const pwdHash = 'sha256:' + await sha256Hex(PWD_SALT + p1);
    const users = (state.systemData && Array.isArray(state.systemData.users)) ? state.systemData.users.map(u => {
      if (u && u.id === uid) return Object.assign({}, u, { password: pwdHash });
      return u;
    }) : [];
    if (await persistAdminUsers(users)) {
      closeFullModal();
      showToast('Password updated');
    }
  }

  function renderAdminTab() {
    const users = (state.systemData && Array.isArray(state.systemData.users)) ? state.systemData.users : [];
    const q = (state.adminSearch || '').trim().toLowerCase();
    const filtered = users.filter(u => !q || String(u.username || '').toLowerCase().includes(q) || String(u.name || '').toLowerCase().includes(q));
    return `
      <div class="m-admin-banner">
        <div style="min-width:0;">
          <div style="font-size:13px;font-weight:800;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">License & User Admin</div>
          <div style="font-size:10.5px;color:#cbd5e1;white-space:nowrap;">Signed in: ${esc(state.user ? state.user.username : 'Admin')}</div>
        </div>
        <div style="display:flex;gap:6px;flex-shrink:0;">
          <button type="button" class="m-admin-btn" onclick="UbitMobile.switchTab('home')">Open ERP</button>
          <button type="button" class="m-admin-btn" onclick="UbitMobile.logout()">Sign Out</button>
        </div>
      </div>

      <form onsubmit="UbitMobile.adminCreateUser(event)" class="m-card" style="display:flex;flex-direction:column;gap:8px;">
        <div class="m-card-title"><span>Create New User & License</span></div>
        <input id="mAdmClient" type="text" class="m-input" placeholder="Client / Business Name" />
        <input id="mAdmUser" type="text" class="m-input" placeholder="User ID *" required />
        <div style="display:flex;gap:6px;align-items:center;">
          <input id="mAdmPwd" type="text" class="m-input" placeholder="Password *" style="flex:1;" required />
          <button type="button" class="m-admin-btn" onclick="UbitMobile.generateRandomAdminPwd()">Generate PWD</button>
        </div>
        <select id="mAdmLicType" class="m-input">
          <option value="desktop_mobile">Desktop & Mobile</option>
          <option value="desktop">Desktop Only</option>
          <option value="mobile">Mobile Only</option>
        </select>
        <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:6px;">
          <div><label class="m-label">Desktop #</label><input id="mAdmDeskCnt" type="number" min="1" value="1" class="m-input" /></div>
          <div><label class="m-label">Mobile #</label><input id="mAdmMobCnt" type="number" min="1" value="1" class="m-input" /></div>
          <div><label class="m-label">Days</label><input id="mAdmDays" type="number" min="1" value="365" class="m-input" /></div>
        </div>
        <button type="submit" class="btn-primary-pill" style="width:100%;">Save & Register User</button>
      </form>

      <div class="m-search-row">
        <div class="m-search-box">
          <input type="text" placeholder="Search users..." value="${esc(state.adminSearch)}" oninput="UbitMobile.onAdminSearch(this.value)" />
        </div>
        <button type="button" class="m-admin-btn primary" onclick="UbitMobile.syncNow(true)">Refresh</button>
      </div>

      ${filtered.map(u => {
        const superAdm = isSuperAdmin(u);
        return `
          <div class="m-txn-card">
            <div class="m-txn-top">
              <div class="m-txn-party">${esc(u.username)} ${superAdm ? '(Admin)' : ''}</div>
              <span class="m-pill ${u.isRestricted ? 'unpaid' : 'paid'}">${u.isRestricted ? 'RESTRICTED' : 'ACTIVE'}</span>
            </div>
            <div style="font-size:11px;color:#475569;margin-top:3px;">${esc(u.name || u.username)} • ${esc(u.licenseType || 'desktop_mobile')}</div>
            <div style="font-size:11px;color:#64748b;margin-top:2px;">Desktop: ${u.desktopLicenseCount || 1} | Mobile: ${u.mobileLicenseCount || 1} | Exp: ${esc(u.expiryDate || 'Permanent')}</div>
            ${superAdm ? '' : `
              <div class="m-admin-actions-row">
                <button type="button" class="m-admin-btn" onclick="UbitMobile.adminOpenResetPwd('${esc(u.id)}')">Reset PWD</button>
                <button type="button" class="m-admin-btn" onclick="UbitMobile.adminToggleRestrict('${esc(u.id)}')">${u.isRestricted ? 'Unrestrict' : 'Restrict'}</button>
                <button type="button" class="m-admin-btn danger" onclick="UbitMobile.adminDeleteUser('${esc(u.id)}')">Delete</button>
              </div>
            `}
          </div>
        `;
      }).join('') || '<div class="m-card">No users found.</div>'}
    `;
  }

  async function selectCompany(id) {
    state.activeCompanyId = id;
    state.lastCompanyHash = '';
    closeSheet();
    await syncNow(true);
    showToast('Switched company');
  }

  function openNotifications() {
    const c = state.company || {};
    const low = (c.items || []).filter(i => i && !i.isDeleted && Number(i.stock || 0) <= Number(i.minStock || 10));
    openFullModal('Notifications', `<div class="m-card"><div class="m-card-title">Low Stock Alerts (${low.length})</div>${low.map(i => `<div class="m-menu-row"><span>${esc(i.name)}</span><b style="color:#0f172a;">${Number(i.stock || 0)} left</b></div>`).join('') || 'All stock levels healthy.'}</div>`);
  }

  function openSettings() {
    openFullModal('Mobile & Sync Settings', `
      <div class="m-card">
        <div class="m-menu-row"><span>User ID</span><b>${esc(state.user ? state.user.username : '')}</b></div>
        <div class="m-menu-row"><span>License Type</span><b>${esc((state.user && state.user.licenseType) || 'desktop_mobile')}</b></div>
        <div class="m-menu-row"><span>Background Sync</span><b style="color:#039855;">Active (Every 5s)</b></div>
        <div class="m-menu-row"><span>Cloud Server</span><b style="font-size:11px;">invosthirahfoodshpllp.github.io</b></div>
      </div>
    `);
  }

  function exportCompanyBackup() {
    if (!state.company) return;
    const blob = new Blob([JSON.stringify(state.company, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${state.activeCompanyId || 'company'}_backup.json`;
    a.click();
    showToast('Backup downloaded');
  }

  function logout(msg) {
    if (state.syncTimer) clearInterval(state.syncTimer);
    sessionStorage.removeItem(SESSION_KEY);
    localStorage.removeItem(SESSION_KEY);
    state.user = null;
    state.isDemo = false;
    state.navStack = [];
    document.getElementById('mobileAppShell').classList.add('hidden');
    document.getElementById('mobileLoginScreen').classList.remove('hidden');
    if (msg) {
      const errEl = document.getElementById('mobileLoginError');
      errEl.textContent = msg;
      errEl.classList.remove('hidden');
    }
  }

  function init() {
    state.deviceMac = detectMobileDeviceId();
    const macEl = document.getElementById('mDeviceIdDisplay');
    if (macEl) macEl.textContent = state.deviceMac;

    window.addEventListener('online', () => setOnlineState(true));
    window.addEventListener('offline', () => setOnlineState(false));
    window.addEventListener('popstate', () => {
      handleBack();
    });
    setOnlineState(navigator.onLine !== false);

    const form = document.getElementById('mobileLoginForm');
    if (form) form.addEventListener('submit', handleMobileLogin);

    const mainEl = document.getElementById('mMainContent');
    if (mainEl) {
      let touchStartX = 0;
      let touchStartY = 0;
      mainEl.addEventListener('touchstart', (ev) => {
        if (ev.touches && ev.touches[0]) {
          touchStartX = ev.touches[0].clientX;
          touchStartY = ev.touches[0].clientY;
        }
      }, { passive: true });
      mainEl.addEventListener('touchend', (ev) => {
        if (state.tab !== 'home' || !ev.changedTouches || !ev.changedTouches[0]) return;
        const dx = ev.changedTouches[0].clientX - touchStartX;
        const dy = ev.changedTouches[0].clientY - touchStartY;
        if (Math.abs(dx) > 65 && Math.abs(dx) > Math.abs(dy) * 1.5) {
          if (dx < 0 && state.homeSubTab !== 'parties') {
            window.UbitMobile.setHomeSubTab('parties');
          } else if (dx > 0 && state.homeSubTab !== 'transactions') {
            window.UbitMobile.setHomeSubTab('transactions');
          }
        }
      }, { passive: true });
    }

    const passInput = document.getElementById('mLoginPass');
    const togglePassBtn = document.getElementById('mTogglePassBtn');
    if (passInput && togglePassBtn) {
      const updateToggleVisibility = () => {
        if (passInput.value.length > 0) {
          togglePassBtn.classList.remove('hidden');
        } else {
          togglePassBtn.classList.add('hidden');
          passInput.type = 'password';
          togglePassBtn.setAttribute('aria-label', 'Show password');
        }
      };
      passInput.addEventListener('input', updateToggleVisibility);
      togglePassBtn.addEventListener('click', () => {
        const isPwd = passInput.type === 'password';
        passInput.type = isPwd ? 'text' : 'password';
        togglePassBtn.setAttribute('aria-label', isPwd ? 'Hide password' : 'Show password');
        togglePassBtn.innerHTML = isPwd
          ? '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"></path><line x1="1" y1="1" x2="23" y2="23"></line></svg>'
          : '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><circle cx="12" cy="12" r="3"></circle></svg>';
      });
    }

    // Restore session if present
    try {
      const raw = sessionStorage.getItem(SESSION_KEY) || localStorage.getItem(SESSION_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.user) {
          state.user = parsed.user;
          state.token = parsed.token || null;
          enterAppShell();
          return;
        }
      }
    } catch (e) {}

    document.getElementById('mobileLoginScreen').classList.remove('hidden');
  }

  window.UbitMobile = {
    switchTab,
    enterDemoMode,
    handleBack,
    setHomeSubTab: (sub) => {
      if (state.homeSubTab !== sub) pushNavHistory({ tab: state.tab, homeSubTab: state.homeSubTab });
      state.homeSubTab = sub;
      renderCurrentTab();
    },
    onSearch: (v) => { state.searchQuery = v; renderCurrentTab(); },
    onItemSearch: (v) => { state.itemSearchQuery = v; renderCurrentTab(); },
    onAdminSearch: (v) => { state.adminSearch = v; renderCurrentTab(); },
    handleFabClick: () => {
      if (state.tab === 'items') openItemForm();
      else if (state.homeSubTab === 'parties') openPartyForm();
      else openAddTransactionSheet();
    },
    toggleMenuSection: (k) => { state.menuExpanded[k] = !state.menuExpanded[k]; renderCurrentTab(); },
    openAddTransactionSheet,
    openTopbarMenuSheet,
    openTxnActionSheet,
    openHomeMoreSheet,
    openItemsMoreSheet,
    openFilterSheet,
    togglePendingFilter: (t, chk) => {
      if (chk && !state.pendingFilters.includes(t)) state.pendingFilters.push(t);
      if (!chk) state.pendingFilters = state.pendingFilters.filter(x => x !== t);
    },
    clearFilters: () => { state.selectedFilters = []; closeSheet(); renderCurrentTab(); },
    applyFilters: () => { state.selectedFilters = state.pendingFilters.slice(); closeSheet(); renderCurrentTab(); },
    openTxnForm,
    onTxnItemPick,
    recalcTxnPreview,
    submitTxnForm,
    openPartyForm,
    submitPartyForm,
    openPartyDetail,
    openPartyLedger: (id) => openPartyDetail(id),
    openPartyFilterSheet,
    openPartyActionSheet,
    sendPartyReminder,
    sharePartyStatement,
    onPartyTxnSearch: (v) => { state.partySearchQuery = v; renderPartyDetailContent(); },
    togglePartyPendingFilter: (t, chk) => {
      if (chk && !state.partyPendingFilters.includes(t)) state.partyPendingFilters.push(t);
      if (!chk) state.partyPendingFilters = state.partyPendingFilters.filter(x => x !== t);
    },
    clearPartyFilters: () => { state.partySelectedFilters = []; closeSheet(true); renderPartyDetailContent(); },
    applyPartyFilters: () => { state.partySelectedFilters = state.partyPendingFilters.slice(); closeSheet(true); renderPartyDetailContent(); },
    openItemForm,
    submitItemForm,
    shareItem: (id) => {
      const it = ((state.company && state.company.items) || []).find(x => x.id === id);
      if (!it) return;
      const txt = `${it.name} - Sale: ${fmtMoney(it.salePrice || 0)} - Stock: ${it.stock || 0}`;
      if (navigator.share) navigator.share({ title: it.name, text: txt }).catch(() => {});
      else if (navigator.clipboard) { navigator.clipboard.writeText(txt); showToast('Item copied'); }
    },
    printTxn,
    shareTxn,
    deleteTxn,
    openReport,
    openReportsMenu,
    openCashBank,
    openCashInHand,
    openBankAccounts,
    openActivityLog,
    openCompanySwitcher,
    openAddCompanyForm,
    submitAddCompanyForm,
    openGodownManagement,
    openManufacture,
    openLoanAccounts,
    openImportExport,
    openTallyExport,
    openBulkUpdateItems,
    openRecycleBin,
    openInvoiceDesigner,
    generateRandomAdminPwd,
    adminCreateUser,
    adminToggleRestrict,
    adminDeleteUser,
    adminOpenResetPwd,
    adminSubmitResetPwd,
    selectCompany,
    openNotifications,
    openSettings,
    exportCompanyBackup,
    syncNow,
    retryConnection,
    closeSheet,
    closeFullModal,
    logout
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
