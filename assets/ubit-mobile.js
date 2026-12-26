(function () {
  'use strict';

  const CLOUD_BASE = 'https://invosthirahfoodshpllp.github.io/UBIT-Pro-ERP';
  const SESSION_KEY = 'ubit_mobile_session_v1';
  const MOBILE_MAC_KEY = 'ubit_mobile_device_mac_v1';
  const CAL_FILTER_KEY = 'ubit_mobile_cal_filter_v1';
  const PWD_SALT = 'ubit_salt_2026_';

  function loadMobileCalFilter() {
    try {
      const raw = localStorage.getItem(CAL_FILTER_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') return parsed;
      }
    } catch (e) {}
    return {};
  }

  function saveMobileCalFilter() {
    try {
      localStorage.setItem(CAL_FILTER_KEY, JSON.stringify({
        reportFilterPreset: state.reportFilterPreset || 'This Month',
        reportDateFrom: state.reportDateFrom || '',
        reportDateTo: state.reportDateTo || '',
        expenseFilterPreset: state.expenseFilterPreset || 'This Month',
        expenseDateFrom: state.expenseDateFrom || '',
        expenseDateTo: state.expenseDateTo || '',
        stmtPreset: state.stmtPreset || 'This Month',
        stmtDateFrom: state.stmtDateFrom || '',
        stmtDateTo: state.stmtDateTo || ''
      }));
    } catch (e) {}
  }

  const savedCal = loadMobileCalFilter();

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
    allPartySelectedFilters: [],
    allPartyPendingFilters: [],
    lastCompanyHash: '',
    lastSystemHash: '',
    syncTimer: null,
    isOnline: navigator.onLine !== false,
    navStack: [],
    modalStack: [],
    activeModalMeta: null,
    adminSearch: '',
    menuExpanded: {
      items: false,
      sales: false,
      purchase: false,
      cashbank: false,
      settings: false
    },
    expenseFilterPreset: savedCal.expenseFilterPreset || 'This Month',
    expenseDateFrom: savedCal.expenseDateFrom || '',
    expenseDateTo: savedCal.expenseDateTo || '',
    expenseSubTab: 'all',
    stmtPartyId: '',
    stmtPreset: savedCal.stmtPreset || 'This Month',
    stmtDateFrom: savedCal.stmtDateFrom || '',
    stmtDateTo: savedCal.stmtDateTo || '',
    reportFilterPreset: savedCal.reportFilterPreset || 'This Month',
    reportDateFrom: savedCal.reportDateFrom || '',
    reportDateTo: savedCal.reportDateTo || '',
    reportSearchQuery: '',
    lastReportRows: [],
    lastReportTitle: '',
    activeReportName: '',
    activeBankId: ''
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

  function hasMenuPerm(menuId) {
    if (state.isDemo || isSuperAdmin(state.user)) return true;
    const p = state.user && state.user.permissions;
    if (!p || typeof p !== 'object') return true;
    if (p.all === true) return true;
    if (Array.isArray(p.menus)) {
      if (p.menus.includes(menuId)) return true;
      return false;
    }
    return true;
  }

  function hasReportPerm(reportName) {
    if (state.isDemo || isSuperAdmin(state.user)) return true;
    const p = state.user && state.user.permissions;
    if (!p || typeof p !== 'object' || p.all === true) return true;
    if (Array.isArray(p.menus) && !p.menus.includes('reports')) return false;
    if (Array.isArray(p.submenus) && p.submenus.length > 0) {
      const repSubs = p.submenus.filter(s => String(s).startsWith('rep_') || String(s).startsWith('report:'));
      if (repSubs.length > 0) {
        return repSubs.some(s => String(s).toLowerCase().includes(String(reportName).toLowerCase()));
      }
    }
    return true;
  }

  function formatWhatsAppPhone(phone) {
    let digits = String(phone || '').replace(/\D/g, '');
    if (!digits) return '';
    if (digits.length === 10) digits = '91' + digits;
    return digits;
  }

  function getDateRangeForPreset(preset, fromStr, toStr) {
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const endToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
    const fyStartYear = now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1;
    if (preset === 'Today') return { from: today, to: endToday };
    if (preset === 'This Month') {
      return { from: new Date(now.getFullYear(), now.getMonth(), 1), to: endToday };
    }
    if (preset === 'Last Month') {
      return {
        from: new Date(now.getFullYear(), now.getMonth() - 1, 1),
        to: new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59, 999)
      };
    }
    if (preset === 'Current Financial Year' || preset === 'This Year') {
      return { from: new Date(fyStartYear, 3, 1), to: new Date(fyStartYear + 1, 2, 31, 23, 59, 59, 999) };
    }
    if (preset === 'Last Financial Year') {
      return { from: new Date(fyStartYear - 1, 3, 1), to: new Date(fyStartYear, 2, 31, 23, 59, 59, 999) };
    }
    if (preset === 'Custom Date' || preset === 'Custom') {
      const f = fromStr ? new Date(fromStr + 'T00:00:00') : null;
      const t = toStr ? new Date(toStr + 'T23:59:59.999') : null;
      return { from: f && !isNaN(f) ? f : null, to: t && !isNaN(t) ? t : null };
    }
    return { from: null, to: null };
  }

  function filterByDateRange(list, preset, fromStr, toStr) {
    const { from, to } = getDateRangeForPreset(preset, fromStr, toStr);
    if (!from && !to) return list.slice();
    return list.filter(item => {
      const dt = parseMobileDate(item.date || item.createdAt);
      if (isNaN(dt.getTime())) return false;
      if (from && dt < from) return false;
      if (to && dt > to) return false;
      return true;
    });
  }

  function renderCalendarFilterBar(preset, fromStr, toStr, presetHandler, fromHandler, toHandler) {
    const presets = ['Today', 'This Month', 'Last Month', 'Current Financial Year', 'Last Financial Year', 'All Time', 'Custom Date'];
    return `
      <div class="m-report-toolbar" style="margin-bottom:8px;">
        <select class="m-report-date-select" onchange="${presetHandler}(this.value)" aria-label="Date Range">
          ${presets.map(p => `<option value="${p}" ${preset === p ? 'selected' : ''}>${p}</option>`).join('')}
        </select>
      </div>
      ${(preset === 'Custom Date' || preset === 'Custom') ? `
        <div class="m-cal-dates">
          <div><label>From Date</label><input type="date" class="m-input" style="margin:0;" value="${esc(fromStr)}" onchange="${fromHandler}(this.value)" /></div>
          <div><label>To Date</label><input type="date" class="m-input" style="margin:0;" value="${esc(toStr)}" onchange="${toHandler}(this.value)" /></div>
        </div>
      ` : ''}
    `;
  }

  function getLicenseExpiryInfo(user) {
    if (!user) return { text: 'Demo Mode', color: '#475569' };
    if (isSuperAdmin(user)) return { text: 'Permanent (Super Admin)', color: '#039855' };
    const raw = user.expiryDate || user.expiresAt || user.validUntil || '';
    if (!raw) return { text: 'Not Set', color: '#64748b' };
    const dt = parseMobileDate(raw);
    if (isNaN(dt.getTime())) return { text: String(raw), color: '#0f172a' };
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const expDay = new Date(dt.getFullYear(), dt.getMonth(), dt.getDate());
    const diffDays = Math.ceil((expDay.getTime() - today.getTime()) / 86400000);
    const disp = `${String(dt.getDate()).padStart(2, '0')}/${String(dt.getMonth() + 1).padStart(2, '0')}/${dt.getFullYear()}`;
    if (diffDays < 0) return { text: `${disp} (Expired ${Math.abs(diffDays)}d ago)`, color: '#d92d20' };
    if (diffDays === 0) return { text: `${disp} (Expires Today)`, color: '#d97706' };
    return { text: `${disp} (${diffDays} days left)`, color: diffDays <= 15 ? '#d97706' : '#039855' };
  }

  function isLicenseExpired(expiryDateStr) {
    if (!expiryDateStr) return false;
    const parts = String(expiryDateStr).split('/');
    if (parts.length !== 3) return false;
    const exp = new Date(Number(parts[2]), Number(parts[1]) - 1, Number(parts[0]), 23, 59, 59);
    return Date.now() > exp.getTime();
  }

  function getPartyCode(p) {
    if (!p) return '';
    const direct = String(p.code || p.partyCode || '').trim();
    if (direct) return direct;
    const m = String(p.name || '').match(/^(\d{1,4})[- ]/);
    return m ? m[1] : '';
  }

  function getNextPartyCode() {
    const parties = (state.company && Array.isArray(state.company.parties)) ? state.company.parties : [];
    const used = new Set();
    parties.forEach(p => {
      if (!p || p.isDeleted) return;
      const c = getPartyCode(p);
      const n = parseInt(c, 10);
      if (!isNaN(n) && n > 0) used.add(n);
    });
    let next = 1;
    while (used.has(next)) next++;
    return String(next).padStart(3, '0');
  }

  function getPartyBalance(p) {
    if (!p) return 0;
    const raw = toNum(p.currentBalance ?? p.balance ?? p.openingBalance ?? 0);
    if (String(p.balanceType || '').toLowerCase() === 'payable' && raw > 0) return -raw;
    return raw;
  }

  function getCompanyName(c) {
    if (!c) return '';
    return (c.meta && c.meta.name) || c.name || c.businessName || '';
  }

  function getGithubSyncConfig() {
    let cfg = {};
    try { cfg = JSON.parse(localStorage.getItem('ubit_erp_github_config_v1') || '{}') || {}; } catch (e) {}
    const sysGh = (state.systemData && state.systemData.githubConfig) || {};
    let tok = '';
    try {
      tok = sessionStorage.getItem('ubit_github_token_session') ||
        localStorage.getItem('ubit_github_token_session') ||
        sessionStorage.getItem('ubit_erp_github_token_v1') ||
        localStorage.getItem('ubit_erp_github_token_v1') || '';
    } catch (e) {}
    return {
      owner: sysGh.owner || cfg.owner || 'invosthirahfoodshpllp',
      repo: sysGh.repo || cfg.repo || 'UBIT-Pro-ERP',
      branch: sysGh.branch || cfg.branch || 'main',
      token: sysGh.token || cfg.token || tok || ''
    };
  }

  async function fetchDbJson(relPath) {
    const cleanPath = String(relPath || '').replace(/^\/+/, '');
    if (isLocalOrApiHost()) {
      return await fetchJsonNoStore(`./${cleanPath}`);
    }
    const gh = getGithubSyncConfig();
    if (gh.owner && gh.repo && gh.token) {
      try {
        const hdrs = { Accept: 'application/vnd.github+json', Authorization: 'Bearer ' + gh.token };
        const [cpBase, cpQuery] = cleanPath.split('?');
        const apiUrl = `https://api.github.com/repos/${encodeURIComponent(gh.owner)}/${encodeURIComponent(gh.repo)}/contents/${cpBase}?ref=${encodeURIComponent(gh.branch)}&_t=${Date.now()}`;
        const r = await fetch(apiUrl, { headers: hdrs, cache: 'no-store' });
        if (r.ok) {
          const j = await r.json();
          if (j && j.content) {
            const bin = atob(String(j.content).replace(/\s/g, ''));
            const bytes = new Uint8Array(bin.length);
            for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
            return JSON.parse(new TextDecoder().decode(bytes).replace(/^\uFEFF/, ''));
          }
          if (j && j.download_url) {
            return await fetchJsonNoStore(j.download_url);
          }
        }
      } catch (e) {}
    }
    if (window.location.protocol !== 'file:') {
      try { return await fetchJsonNoStore(`./${cleanPath}`); } catch (e) {}
    }
    return await fetchJsonNoStore(`${CLOUD_BASE}/${cleanPath}`);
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
        // Fetch live authoritative system.json via GitHub API (not stale CDN)
        sysData = await fetchDbJson('data/system.json').catch(() => null);
        const hasRemoteUsers = !!(sysData && Array.isArray(sysData.users) && sysData.users.length > 0);
        if (!hasRemoteUsers) {
          sysData = await fetchJsonNoStore(`${CLOUD_BASE}/data/system.json`).catch(() => null);
        }
        const gotRemote = !!(sysData && Array.isArray(sysData.users) && sysData.users.length > 0);
        if (!sysData) {
          sysData = {
            users: [
              { id: 'usr_pradheep', username: 'Pradheep', name: 'Pradheep (Admin)', password: 'pbkdf2:100000:66dd00263596bd9373ff4c84238f3377:8173b5e18bad0eb482c124b639ba73e444f7bb51fffe60ad72e068acf9e0842e', role: 'Admin', assignedCompanyIds: ['comp_demo'] },
              { id: 'usr_hari', username: 'Hari', name: 'Hari (Admin)', password: 'pbkdf2:100000:c76b3867082a5c1aec52f21f558eaa9e:abe051660366352f32ffcd5ba775577f5ccdc2ed3964b8addc87a06a2e03bc21', role: 'Admin', assignedCompanyIds: ['comp_demo'] }
            ]
          };
        }
        const adminRegUsers = await fetchLicenseAdminRegistryUsers();
        if (gotRemote) {
          // Remote server data always wins for existing users; never let stale localStorage overwrite
          sysData.users = mergeMobileUsers(adminRegUsers, sysData.users);
        } else {
          let localUsers = [];
          try {
            const rawSys = localStorage.getItem('ubit_erp_cloud_system_v1');
            if (rawSys) {
              const parsedLocal = JSON.parse(rawSys);
              if (parsedLocal && Array.isArray(parsedLocal.users)) localUsers = parsedLocal.users;
            }
          } catch (e) {}
          sysData.users = mergeMobileUsers(mergeMobileUsers(adminRegUsers, sysData.users || []), localUsers);
        }
        try { localStorage.setItem('ubit_erp_cloud_system_v1', JSON.stringify(sysData)); } catch (e) {}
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
        if (!isSuperAdmin(found) && found.isAuthenticated === false && !found.isTrial) {
          throw new Error('Account Pending Approval: Please wait for Super Admin to activate your license.');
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
      if (state.token) {
        try {
          sessionStorage.setItem('ubit_session_token', state.token);
          if (keepSigned) localStorage.setItem('ubit_session_token', state.token);
          else localStorage.removeItem('ubit_session_token');
        } catch (e) {}
      }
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

  function showAppSplash() {
    const el = document.getElementById('mAppSplash');
    if (el) el.classList.remove('hidden');
  }

  function hideAppSplash() {
    const el = document.getElementById('mAppSplash');
    if (el) el.classList.add('hidden');
  }

  async function enterDemoMode() {
    state.isDemo = true;
    state.token = null;
    state.user = { id: 'demo_user', username: 'DemoUser', name: 'Demo Mode', role: 'Demo' };
    state.activeCompanyId = 'comp_demo';
    state.tab = 'home';
    state.navStack = [];
    document.getElementById('mobileLoginScreen').classList.add('hidden');
    showAppSplash();
    try {
      await syncNow(true);
    } finally {
      document.getElementById('mobileAppShell').classList.remove('hidden');
      switchTab('home', true);
      hideAppSplash();
    }
    startBackgroundSync();
    showToast('Demo Mode Active');
  }

  async function enterAppShell(options) {
    document.getElementById('mobileLoginScreen').classList.add('hidden');
    state.navStack = [];
    if (!state.isDemo && isSuperAdmin(state.user) && !(options && options.stayInErp)) {
      state.tab = 'admin';
    } else if (!state.tab || state.tab === 'admin') {
      state.tab = 'home';
    }
    showAppSplash();
    try {
      await syncNow(true);
    } finally {
      document.getElementById('mobileAppShell').classList.remove('hidden');
      renderCurrentTab();
      hideAppSplash();
    }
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

  function getDeletedUsernames() {
    try {
      const raw = localStorage.getItem('ubit_erp_deleted_users_v1');
      const arr = raw ? JSON.parse(raw) : [];
      return Array.isArray(arr) ? arr.map(x => String(x || '').toLowerCase()) : [];
    } catch (e) {
      return [];
    }
  }

  function markUsernameDeleted(uname) {
    const lower = String(uname || '').trim().toLowerCase();
    if (!lower || lower === 'pradheep' || lower === 'hari') return;
    try {
      const cur = getDeletedUsernames();
      if (!cur.includes(lower)) {
        cur.push(lower);
        localStorage.setItem('ubit_erp_deleted_users_v1', JSON.stringify(cur));
      }
    } catch (e) {}
  }

  function unmarkUsernameDeleted(uname) {
    const lower = String(uname || '').trim().toLowerCase();
    if (!lower) return;
    try {
      const cur = getDeletedUsernames().filter(x => x !== lower);
      localStorage.setItem('ubit_erp_deleted_users_v1', JSON.stringify(cur));
    } catch (e) {}
  }

  function getLocalStoredUsers() {
    try {
      const raw = localStorage.getItem('ubit_erp_cloud_system_v1');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.users)) return parsed.users;
      }
    } catch (e) {}
    return [];
  }

  async function syncNow(forceRender) {
    if (state.isDemo && state.demoDirty) return;
    if (!navigator.onLine) {
      setOnlineState(false);
      return;
    }
    try {
      const base = getDataBaseUrl();
      let sysData = state.systemData;
      if (!isLocalOrApiHost()) {
        sysData = await fetchDbJson('data/system.json').catch(() => null);
        const adminRegUsers = await fetchLicenseAdminRegistryUsers();
        const hasRemoteUsers = !!(sysData && Array.isArray(sysData.users) && sysData.users.length > 0);
        if (!sysData) sysData = { users: [] };
        let merged;
        if (hasRemoteUsers) {
          // Remote server data always wins for existing users
          merged = mergeMobileUsers(adminRegUsers, sysData.users);
        } else {
          const localUsers = getLocalStoredUsers();
          merged = mergeMobileUsers(adminRegUsers, localUsers);
        }
        const deletedSet = new Set(getDeletedUsernames());
        if (deletedSet.size > 0) {
          merged = merged.filter(u => u && u.username && !deletedSet.has(String(u.username).toLowerCase()));
        }
        sysData.users = merged;
        try { localStorage.setItem('ubit_erp_cloud_system_v1', JSON.stringify(sysData)); } catch (e) {}
      } else if (isSuperAdmin(state.user)) {
        try {
          const tok = state.token || sessionStorage.getItem('ubit_session_token') || localStorage.getItem('ubit_session_token') || '';
          const admRes = await fetch(`/api/auth/admin/users?_t=${Date.now()}`, {
            cache: 'no-store',
            credentials: 'same-origin',
            headers: tok ? { 'Authorization': 'Bearer ' + tok } : {}
          });
          if (admRes.ok) {
            const adm = await admRes.json();
            if (adm && Array.isArray(adm.users)) {
              sysData = Object.assign({}, sysData || {}, { users: adm.users });
              try {
                const rawLocal = localStorage.getItem('ubit_erp_cloud_system_v1');
                const localObj = rawLocal ? JSON.parse(rawLocal) : {};
                localObj.users = adm.users;
                localStorage.setItem('ubit_erp_cloud_system_v1', JSON.stringify(localObj));
              } catch (e) {}
            }
          }
        } catch (e) {}
      }
      let idxData = state.isDemo ? [] : await fetchDbJson('data/companies/index.json').catch(() => null);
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
          if (!isSuperAdmin(liveUser)) {
            const mExp = String(liveUser.expiryDate || '').trim().match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
            const expDt = mExp ? new Date(parseInt(mExp[3], 10), parseInt(mExp[2], 10) - 1, parseInt(mExp[1], 10), 23, 59, 59, 999) : null;
            if (expDt && Date.now() > expDt.getTime()) {
              logout(liveUser.isTrial ? '7-Day Trial Expired. Please contact Super Admin to approve and extend your license.' : 'License Expired. Please contact Super Admin to renew.');
              return;
            }
            if (liveUser.isAuthenticated === false && !liveUser.isTrial) {
              logout('Account Pending Approval by Super Admin.');
              return;
            }
          }
        }
      }

      if (sysData) state.systemData = sysData;
      const scoped = state.isDemo
        ? [{ id: 'comp_demo', name: 'UBIT Demo Enterprise', businessName: 'UBIT Demo Enterprise', isDemo: true }]
        : getScopedCompanies(idxData, state.user);
      state.companiesIndex = scoped;

      if (state.isDemo) {
        state.activeCompanyId = 'comp_demo';
      } else if (!state.activeCompanyId || !scoped.some(c => c.id === state.activeCompanyId)) {
        state.activeCompanyId = scoped[0] ? scoped[0].id : '';
      }

      let compData = null;
      if (state.activeCompanyId) {
        try {
          compData = await fetchDbJson(state.isDemo ? 'data/companies/comp_demo.json?v=20261215v5' : `data/companies/${encodeURIComponent(state.activeCompanyId)}.json`);
        } catch (e) {}
        if (state.isDemo && compData && compData.meta && compData.meta.name) {
          state.companiesIndex = [{ id: 'comp_demo', name: compData.meta.name, businessName: compData.meta.name, isDemo: true }];
        }
        if (!state.isDemo) {
          try {
            const webRaw = localStorage.getItem('ubit_erp_cloud_company_' + state.activeCompanyId);
            const mobRaw = localStorage.getItem('ubit_mobile_comp_' + state.activeCompanyId);
            const localCand = webRaw ? JSON.parse(webRaw) : (mobRaw ? JSON.parse(mobRaw) : null);
            if (localCand && (!compData || (new Date(localCand.updatedAt || localCand._updatedAt || 0).getTime() > new Date(compData.updatedAt || compData._updatedAt || 0).getTime()))) {
              compData = localCand;
            }
          } catch (e) {}
        }
      }
      if (!compData && state.activeCompanyId) {
        const meta = (idxData || []).find(c => c && c.id === state.activeCompanyId) || { id: state.activeCompanyId, name: 'My Business' };
        compData = {
          id: meta.id,
          name: meta.name || meta.businessName || 'My Business',
          meta: meta,
          parties: [],
          items: [],
          sales: [],
          transactions: [],
          purchases: [],
          expenses: [],
          bankAccounts: [],
          cashBalance: 0,
          auditTrail: []
        };
      } else if (!state.activeCompanyId) {
        state.company = null;
        updateTopBar();
        if (forceRender || !isUserEditing()) renderCurrentTab();
        return;
      }

      if (compData) {
        const salesCount = Array.isArray(compData.sales) ? compData.sales.length : (compData.transactions ? compData.transactions.length : 0);
        const hash = JSON.stringify(compData).length + ':' + (compData.updatedAt || compData._updatedAt || '') + ':' + salesCount + ':' + ((compData.parties || []).length);
        if (hash !== state.lastCompanyHash || forceRender) {
          state.lastCompanyHash = hash;
          state.company = compData;
          try {
            if (!state.isDemo) {
              localStorage.setItem('ubit_mobile_comp_' + state.activeCompanyId, JSON.stringify(compData));
              localStorage.setItem('ubit_erp_cloud_company_' + state.activeCompanyId, JSON.stringify(compData));
            }
          } catch (e) {}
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

    try {
      if (state.isDemo) {
        state.demoDirty = true;
        return;
      }
      if (!state.isDemo) {
        localStorage.setItem('ubit_mobile_comp_' + state.activeCompanyId, JSON.stringify(state.company));
        localStorage.setItem('ubit_erp_cloud_company_' + state.activeCompanyId, JSON.stringify(state.company));
      }
    } catch (e) {}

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
    const cname = getCompanyName(c);
    const nameEl = document.getElementById('mCompanyName');
    const avEl = document.getElementById('mCompanyAvatar');
    if (nameEl) nameEl.textContent = cname || (state.activeCompanyId ? 'My Business' : 'No Company');
    if (avEl) {
      const logo = (c && ((c.meta && c.meta.logoUrl) || c.logo || c.logoUrl)) || '';
      if (logo) {
        avEl.innerHTML = `<img src="${esc(logo)}" alt="Logo" />`;
      } else if (cname) {
        avEl.textContent = cname.charAt(0).toUpperCase();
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
    if (state.tab !== tab) {
      state.searchQuery = '';
      state.partySearchQuery = '';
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
    const bottomNav = document.querySelector('.m-bottom-nav');
    if (!main) return;

    const isAdminOnly = state.tab === 'admin' && !state.isDemo && isSuperAdmin(state.user);
    if (bottomNav) {
      bottomNav.classList.toggle('hidden', isAdminOnly);
      bottomNav.querySelectorAll('.m-nav-item').forEach(btn => {
        const tb = btn.getAttribute('data-tab');
        if (tb === 'home') btn.style.display = (hasMenuPerm('home') || hasMenuPerm('parties') || hasMenuPerm('sale')) ? '' : 'none';
        else if (tb === 'dashboard') btn.style.display = hasMenuPerm('home') ? '' : 'none';
        else if (tb === 'items') btn.style.display = hasMenuPerm('items') ? '' : 'none';
        else if (tb === 'menu') btn.style.display = '';
      });
    }

    if (isAdminOnly) {
      fab.classList.add('hidden');
      main.innerHTML = renderAdminTab();
    } else if (state.tab === 'home') {
      fab.classList.remove('hidden');
      fabIcon.textContent = '+';
      fabText.textContent = state.homeSubTab === 'parties' ? 'Add New Party' : 'Add Sale';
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
    const seenIds = new Set();
    const pushArr = (arr, typeLabel, prefix) => {
      (arr || []).forEach(x => {
        if (!x || x.isDeleted) return;
        const uid = typeLabel + ':' + (x.id || x.invoiceNo || x.billNo || Math.random());
        if (x.id && seenIds.has(typeLabel + ':' + x.id)) return;
        if (x.id) seenIds.add(typeLabel + ':' + x.id);
        list.push(Object.assign({}, x, { _type: typeLabel, _prefix: prefix }));
      });
    };
    pushArr(c.sales, 'Sale', 'INV');
    pushArr(c.transactions, 'Sale', 'INV');
    pushArr(c.saleOrders, 'Sale Order', 'SO');
    pushArr(c.quotations, 'Estimate', 'EST');
    pushArr(c.estimates, 'Estimate', 'EST');
    pushArr(c.proformaInvoices, 'Proforma Invoice', 'PI');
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
    pushArr(c.bankTransfers, 'Bank Transfer', 'BT');
    list.sort((a, b) => (parseMobileDate(b.date || b.createdAt).getTime() || 0) - (parseMobileDate(a.date || a.createdAt).getTime() || 0));
    return list;
  }

  function getTxnTitleColor(type) {
    const t = String(type || '').toLowerCase();
    if (t === 'sale' || t === 'sale invoice') return '#059669';
    if (t === 'purchase') return '#dc2626';
    if (t === 'sale order') return '#2563eb';
    if (t === 'purchase order') return '#7c3aed';
    if (t === 'payment-in') return '#0d9488';
    if (t === 'payment-out') return '#ea580c';
    if (t === 'credit note' || t === 'sale return') return '#d97706';
    if (t === 'debit note' || t === 'purchase return') return '#b91c1c';
    if (t === 'expense' || t === 'expenses') return '#be185d';
    return '#0f172a';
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
          <div class="m-quick-grid m-quick-grid-4">
            <button type="button" class="m-quick-item" onclick="UbitMobile.openTxnForm('Sale Invoice')">
              <div class="m-quick-icon">Sale Invoice</div>
            </button>
            <button type="button" class="m-quick-item" onclick="UbitMobile.openTxnForm('Sale Order')">
              <div class="m-quick-icon">Sale Order</div>
            </button>
            <button type="button" class="m-quick-item" onclick="UbitMobile.openTxnForm('Payment-In')">
              <div class="m-quick-icon">Payment-In</div>
            </button>
            <button type="button" class="m-quick-item" onclick="UbitMobile.openAddTransactionSheet()" title="Show More">
              <div class="m-quick-icon m-quick-more">More ›</div>
            </button>
          </div>
        </div>
      `;
    }

    const allPartyFilterCount = (state.allPartySelectedFilters || []).length;
    html += `
      <div class="m-search-row">
        <div class="m-search-box">
          <input type="text" placeholder="${isTxn ? 'Search for a transaction' : 'Search for a party'}" value="${esc(state.searchQuery)}" oninput="UbitMobile.onSearch(this.value)" />
        </div>
        ${isTxn
          ? `<button type="button" class="m-filter-btn" onclick="UbitMobile.openFilterSheet()" title="Filter">${ICON_DOTS}</button>`
          : `<button type="button" class="m-filter-btn" onclick="UbitMobile.openAllPartyFilterSheet()" title="Filter Parties">${ICON_FILTER}${allPartyFilterCount > 0 ? `<span class="m-filter-badge">${allPartyFilterCount}</span>` : ''}</button>`}
      </div>
    `;

    if (isTxn) {
      const q = state.searchQuery.trim().toLowerCase();
      let txns = getAllTransactions();
      if (state.selectedFilters.length > 0) {
        txns = txns.filter(t => state.selectedFilters.includes(t._type));
      }
      const partyById = {};
      const partyByName = {};
      (c.parties || []).forEach(p => {
        if (!p || p.isDeleted) return;
        if (p.id) partyById[p.id] = p;
        const nm = String(p.name || '').trim().toLowerCase();
        if (nm) partyByName[nm] = p;
      });
      const getMatchedParty = (t) => (t.partyId && partyById[t.partyId]) || (t.partyName && partyByName[String(t.partyName || '').trim().toLowerCase()]) || null;
      if (q) {
        txns = txns.filter(t => {
          const pm = getMatchedParty(t);
          const pCode = pm ? getPartyCode(pm) : (t.partyCode || '');
          const itemsStr = Array.isArray(t.items)
            ? t.items.map(it => it ? [it.name, it.itemName, it.itemCode, it.code, it.hsn, it.description].filter(Boolean).join(' ') : '').join(' ')
            : '';
          const totalNum = toNum(t.grandTotal ?? t.totalAmount ?? t.amount ?? 0);
          const paidNum = toNum(t.receivedAmount ?? t.paidAmount ?? 0);
          const balNum = t.balanceDue != null ? toNum(t.balanceDue) : Math.max(0, totalNum - paidNum);
          const hay = [
            t.partyName, t.customerName, t.supplierName, t.payee, t.category,
            t.fromBankName, t.toBankName, t.transferType, t.fromAccount, t.toAccount,
            t.fromPartyName, t.toPartyName,
            pCode,
            t.invoiceNo, t.invoiceNumber, t.billNo, t.billNumber, t.orderNo, t.orderNumber,
            t.soNo, t.poNo, t.quotationNo, t.estimateNo, t.proformaNo, t.challanNo,
            t.noteNo, t.creditNoteNo, t.debitNoteNo, t.receiptNo, t.receiptNumber,
            t.voucherNo, t.expenseNo, t.number, t.id,
            t.utrNo, t.utr, t.paymentRefNo, t.referenceNo, t.refNo, t.transactionNo, t.chequeNo,
            t.ewayBillNo, t.einvoiceNo, t.poNumber, t.paymentMode,
            t.description, t.notes, t.narration, t.reason, t.remarks,
            t._type,
            totalNum ? String(totalNum) : '',
            totalNum ? totalNum.toFixed(2) : '',
            paidNum ? String(paidNum) : '',
            balNum ? String(balNum) : '',
            fmtDate(t.date || t.createdAt),
            itemsStr
          ].filter(Boolean).join(' ').toLowerCase();
          return q.split(/\s+/).every(tok => hay.includes(tok));
        });
      }
      if (txns.length === 0) {
        html += `<div class="m-card" style="text-align:center;color:#667085;padding:28px;">No transactions found. Tap <b>Add New Sale</b> below to create one.</div>`;
      } else {
        const homeLimit = q ? 300 : (state.homeTxnLimit || 80);
        html += txns.slice(0, homeLimit).map(t => {
          const total = toNum(t.grandTotal ?? t.totalAmount ?? t.amount ?? 0);
          const paid = toNum(t.receivedAmount ?? t.paidAmount ?? 0);
          const bal = t.balanceDue != null ? toNum(t.balanceDue) : Math.max(0, total - paid);
          const isBT = t._type === 'Bank Transfer';
          const ref = (isBT ? (t.paymentRefNo || t.utrNo || t.referenceNo || t.id) : (t.invoiceNo || t.invoiceNumber || t.billNo || t.billNumber || t.orderNo || t.orderNumber || t.quotationNo || t.estimateNo || t.challanNo || t.receiptNo || t.receiptNumber || t.voucherNo || t.expenseNo || t.number || t.id)) || '-';
          const status = t.status || (isBT ? (t.transferType || 'TRANSFER') : (bal <= 0 ? 'PAID' : paid > 0 ? 'PARTIAL' : 'UNPAID'));
          const pillCls = status.toUpperCase().includes('PAID') && !status.toUpperCase().includes('UNPAID') ? 'paid' : status.toUpperCase().includes('UNPAID') ? 'unpaid' : '';
          const partyMatch = getMatchedParty(t);
          const tPartyCode = partyMatch ? getPartyCode(partyMatch) : '';
          const displayName = isBT
            ? ([t.fromBankName, t.toBankName].filter(Boolean).join(' → ') || t.transferType || 'Bank Transfer')
            : (t.partyName || t.customerName || t.supplierName || t.payee || t.category || 'Cash / Walk-in');
          const titleColor = getTxnTitleColor(t._type);
          const utrDisp = t.utrNo || t.utr || (!isBT ? (t.paymentRefNo || t.referenceNo || '') : '');
          const descDisp = t.description || t.notes || t.narration || '';
          return `
            <div class="m-txn-card" style="cursor:pointer;" onclick="${isBT ? 'UbitMobile.openBankAccounts()' : `UbitMobile.editTxn('${esc(t.id)}','${esc(t._type)}')`}">
              <div class="m-txn-top">
                <div class="m-txn-party" style="display:flex;align-items:center;gap:5px;min-width:0;">${tPartyCode ? `<span class="m-party-code-badge" style="flex-shrink:0;">${esc(tPartyCode)}</span>` : ''}<span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${esc(displayName)}</span></div>
                <div class="m-txn-ref">#${esc(ref)}<br/>${fmtDate(t.date || t.createdAt)}</div>
              </div>
              <div class="m-txn-mid">
                <span class="m-txn-type-text" style="color:${titleColor};">${esc(t._type.toUpperCase())}</span>
                <span class="m-txn-status-text" style="color:${pillCls === 'paid' ? '#059669' : pillCls === 'unpaid' ? '#dc2626' : '#475569'};">${esc(status.toUpperCase())}</span>
              </div>
              ${(utrDisp || descDisp) && q ? `<div style="font-size:10px;color:#475569;margin-bottom:6px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${utrDisp ? `<b>UTR:</b> ${esc(utrDisp)}` : ''}${utrDisp && descDisp ? ' • ' : ''}${descDisp ? esc(descDisp) : ''}</div>` : ''}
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
                <div class="m-card-actions" onclick="event.stopPropagation()">
                  <button type="button" class="m-act-icon" title="Print" onclick="UbitMobile.printTxn('${esc(t.id)}','${esc(t._type)}')">${ICON_PRINT}</button>
                  <button type="button" class="m-act-icon" title="Share" onclick="UbitMobile.shareTxn('${esc(t.id)}','${esc(t._type)}')">${ICON_SHARE}</button>
                  <button type="button" class="m-act-icon" title="Actions" onclick="UbitMobile.openTxnActionSheet('${esc(t.id)}','${esc(t._type)}')">${ICON_DOTS}</button>
                </div>
              </div>
            </div>
          `;
        }).join('');
        if (txns.length > homeLimit) {
          html += `<button type="button" class="m-btn m-btn-outline" style="width:100%;margin-top:8px;" onclick="UbitMobile.loadMoreHomeTxns()">Show More (${txns.length - homeLimit} remaining)</button>`;
        }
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
      const apFilters = state.allPartySelectedFilters || [];
      if (apFilters.length > 0) {
        const wantRec = apFilters.includes('Receivable');
        const wantPay = apFilters.includes('Payable');
        const wantGst = apFilters.includes('GST Party');
        const wantNonGst = apFilters.includes('Non GST Party');
        parties = parties.filter(p => {
          const bal = getPartyBalance(p);
          const hasGst = String(p.gstin || p.gstNo || '').trim().length > 0;
          if (wantRec || wantPay) {
            const matchBal = (wantRec && bal > 0.005) || (wantPay && bal < -0.005);
            if (!matchBal) return false;
          }
          if (wantGst || wantNonGst) {
            const matchGst = (wantGst && hasGst) || (wantNonGst && !hasGst);
            if (!matchGst) return false;
          }
          return true;
        });
      }
      if (q) {
        parties = parties.filter(p =>
          String(p.name || '').toLowerCase().includes(q) ||
          getPartyCode(p).toLowerCase().includes(q) ||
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
          const bal = getPartyBalance(p);
          const pCode = getPartyCode(p);
          const balColor = bal > 0.005 ? '#039855' : bal < -0.005 ? '#d92d20' : '#0f172a';
          const lblColor = bal > 0.005 ? '#039855' : bal < -0.005 ? '#d92d20' : '#64748b';
          return `
            <div class="m-txn-card" onclick="UbitMobile.openPartyDetail('${esc(p.id)}')" style="cursor:pointer;">
              <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;">
                <div style="min-width:0;flex:1;">
                  <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:3px;">
                    ${pCode ? `<span class="m-party-code-badge">${esc(pCode)}</span>` : ''}
                    <span class="m-txn-party" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${esc(p.name)}</span>
                  </div>
                  <div style="font-size:11px;color:#667085;margin-bottom:4px;">${esc(p.phone || 'No phone')}${p.gstin ? ' • GSTIN: ' + esc(p.gstin) : ''}</div>
                  <span class="m-pill cat">${esc(p.partyType || p.type || 'Customer')}</span>
                </div>
                <div style="text-align:right;flex-shrink:0;padding-left:6px;">
                  <div class="m-metric-lbl" style="color:${lblColor};font-size:10.5px;">${bal >= 0 ? "Receivable" : "Payable"}</div>
                  <div class="m-metric-val" style="color:${balColor};font-size:14px;font-weight:800;">${fmtMoney(Math.abs(bal))}</div>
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
      const b = getPartyBalance(p);
      if (b > 0) youGet += b;
      else if (b < 0) youGive += Math.abs(b);
    });

    const now = new Date();
    const curMonth = now.getMonth();
    const curYear = now.getFullYear();
    const monthName = now.toLocaleDateString('en-IN', { month: 'short' });

    const txns = [...(c.sales || []), ...(c.transactions || [])].filter(t => t && !t.isDeleted);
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
    const cashBal = toNum((c.cashInHand && c.cashInHand.balance) ?? c.cashBalance ?? 0);

    const stockValue = (c.items || []).filter(i => i && !i.isDeleted).reduce((sum, it) => {
      const qty = Math.max(0, toNum(it.stock ?? it.openingStock ?? 0));
      const rate = toNum(it.purchasePrice || it.salePrice || 0);
      return sum + (qty * rate);
    }, 0);

    const netProfitMonth = curMonthSale - curMonthPurchase - curMonthExpense;

    return `
      <div class="m-kpi-grid">
        <div class="m-kpi-card">
          <div class="m-kpi-head">Receivable</div>
          <div class="m-kpi-amount">${fmtMoney(youGet)}</div>
        </div>
        <div class="m-kpi-card">
          <div class="m-kpi-head">Payable</div>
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

      <div class="m-kpi-grid">
        <button type="button" class="m-kpi-card" style="text-align:left;cursor:pointer;" onclick="UbitMobile.openCashInHand()">
          <div class="m-kpi-head">Cash In-Hand ›</div>
          <div class="m-kpi-amount">${fmtMoney(cashBal)}</div>
        </button>
        <button type="button" class="m-kpi-card" style="text-align:left;cursor:pointer;" onclick="UbitMobile.openBankAccounts()">
          <div class="m-kpi-head">Bank Balance ›</div>
          <div class="m-kpi-amount">${fmtMoney(bankBal)}</div>
        </button>
      </div>

      <div class="m-kpi-grid">
        <button type="button" class="m-kpi-card" style="text-align:left;cursor:pointer;min-width:0;" onclick="UbitMobile.switchTab('items')">
          <div class="m-kpi-head" style="white-space:nowrap;">Stock In-Hand Value</div>
          <div class="m-kpi-amount" style="white-space:nowrap;font-size:clamp(12px,3.4vw,14px);">${fmtMoney(stockValue)}</div>
        </button>
        <div class="m-kpi-card" style="min-width:0;">
          <div class="m-kpi-head" style="white-space:nowrap;">Net Profit (${monthName})</div>
          <div class="m-kpi-amount" style="white-space:nowrap;font-size:clamp(12px,3.4vw,14px);color:${netProfitMonth >= 0 ? '#039855' : '#d92d20'};">${fmtMoney(netProfitMonth)}</div>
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
      <div class="m-search-row">
        <div class="m-search-box">
          <input type="text" placeholder="Search for an item or code" value="${esc(state.itemSearchQuery)}" oninput="UbitMobile.onItemSearch(this.value)" />
        </div>
        <button type="button" class="m-filter-btn" title="Item Options" onclick="UbitMobile.openItemsMoreSheet()">${ICON_DOTS}</button>
      </div>
    `;

    if (items.length === 0) {
      html += `<div class="m-card" style="text-align:center;color:#667085;padding:28px;">No items found. Tap <b>Add New Item</b> below.</div>`;
    } else {
      html += items.map(it => {
        const stock = Number(it.stock ?? it.openingStock ?? 0);
        const reserved = Number(it.reservedQty || 0);
        const avail = stock - reserved;
        const isInactive = it.isActive === false || String(it.status || '').toLowerCase() === 'inactive';
        return `
          <div class="m-txn-card" style="cursor:pointer;" onclick="UbitMobile.openItemDetail('${esc(it.id)}')">
            <div class="m-txn-top" style="align-items:center;margin-bottom:8px;">
              <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;min-width:0;flex:1;">
                <span class="m-txn-party" style="${isInactive ? 'color:#64748b;' : ''}">${esc(it.name)}</span>
                ${isInactive ? `<span style="font-size:10px;font-weight:700;color:#dc2626;">INACTIVE</span>` : ''}
              </div>
            </div>
            <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px;">
              <div>
                <div class="m-metric-lbl">Sale Price</div>
                <div class="m-metric-val">${esc(fmtMoney(it.salePrice || 0))}</div>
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
              Available: <b>${avail}</b> &nbsp;&bull;&nbsp; Reserved: <b>${reserved}</b>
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
    const canItems = hasMenuPerm('items');
    const canSales = hasMenuPerm('sale');
    const canPurchase = hasMenuPerm('purchase');
    const canReports = hasMenuPerm('reports');
    const canCashBank = hasMenuPerm('cashBank');
    const canSettings = hasMenuPerm('settings');
    const showMainCard = canItems || canSales || canPurchase || canReports;

    return `
      ${showMainCard ? `
        <div class="m-card">
          ${canItems ? `
            <button type="button" class="m-menu-row" onclick="UbitMobile.toggleMenuSection('items')">
              <span class="m-menu-left">Items</span><span>${ex.items ? '⌃' : '⌄'}</span>
            </button>
            ${ex.items ? `
              <div class="m-submenu">
                <button type="button" class="m-submenu-btn" onclick="UbitMobile.switchTab('items')"><span>Item Details</span><span>›</span></button>
                <button type="button" class="m-submenu-btn" onclick="UbitMobile.openGodownManagement()"><span>Godown Management</span><span>›</span></button>
                <button type="button" class="m-submenu-btn" onclick="UbitMobile.openManufacture()"><span>Manufacture</span><span>›</span></button>
                <button type="button" class="m-submenu-btn" onclick="UbitMobile.openBulkUpdateItems()"><span>Update Items In Bulk</span><span>›</span></button>
              </div>
            ` : ''}
          ` : ''}

          ${canSales ? `
            <button type="button" class="m-menu-row" onclick="UbitMobile.toggleMenuSection('sales')">
              <span class="m-menu-left">Sales</span><span>${ex.sales ? '⌃' : '⌄'}</span>
            </button>
            ${ex.sales ? `
              <div class="m-submenu">
                <button type="button" class="m-submenu-btn" onclick="UbitMobile.openTxnForm('Sale Invoice')"><span>Sale Invoices</span><span>›</span></button>
                <button type="button" class="m-submenu-btn" onclick="UbitMobile.openTxnForm('Payment-In')"><span>Payment-In</span><span>›</span></button>
                <button type="button" class="m-submenu-btn" onclick="UbitMobile.openTxnForm('Estimate')"><span>Estimate / Quotation</span><span>›</span></button>
                <button type="button" class="m-submenu-btn" onclick="UbitMobile.openTxnForm('Proforma Invoice')"><span>Proforma Invoice</span><span>›</span></button>
                <button type="button" class="m-submenu-btn" onclick="UbitMobile.openTxnForm('Sale Order')"><span>Sale Order</span><span>›</span></button>
                <button type="button" class="m-submenu-btn" onclick="UbitMobile.openTxnForm('Delivery Challan')"><span>Delivery Challan</span><span>›</span></button>
                <button type="button" class="m-submenu-btn" onclick="UbitMobile.openTxnForm('Credit Note')"><span>Credit Note</span><span>›</span></button>
                <button type="button" class="m-submenu-btn" onclick="UbitMobile.openTxnForm('Mobile POS')"><span>POS Billing</span><span>›</span></button>
              </div>
            ` : ''}
          ` : ''}

          ${canPurchase ? `
            <button type="button" class="m-menu-row" onclick="UbitMobile.toggleMenuSection('purchase')">
              <span class="m-menu-left">Purchase</span><span>${ex.purchase ? '⌃' : '⌄'}</span>
            </button>
            ${ex.purchase ? `
              <div class="m-submenu">
                <button type="button" class="m-submenu-btn" onclick="UbitMobile.openTxnForm('Purchase')"><span>Purchase Bills</span><span>›</span></button>
                <button type="button" class="m-submenu-btn" onclick="UbitMobile.openTxnForm('Payment-Out')"><span>Payment-Out</span><span>›</span></button>
                <button type="button" class="m-submenu-btn" onclick="UbitMobile.openTxnForm('Purchase Order')"><span>Purchase Order</span><span>›</span></button>
                <button type="button" class="m-submenu-btn" onclick="UbitMobile.openTxnForm('Debit Note')"><span>Debit Note</span><span>›</span></button>
              </div>
            ` : ''}

            <button type="button" class="m-menu-row" onclick="UbitMobile.openExpensesList()">
              <span class="m-menu-left">Expenses</span><span>›</span>
            </button>
          ` : ''}

          ${canReports ? `
            <button type="button" class="m-menu-row" onclick="UbitMobile.openReportsMenu()">
              <span class="m-menu-left">Reports</span><span>›</span>
            </button>
          ` : ''}
        </div>
      ` : ''}

      ${canCashBank ? `
        <div class="m-card">
          <div class="m-card-title"><span>Cash &amp; Bank</span></div>
          <button type="button" class="m-menu-row" onclick="UbitMobile.openBankAccounts()">
            <span class="m-menu-left">Bank Account</span><span>›</span>
          </button>
          <button type="button" class="m-menu-row" onclick="UbitMobile.openCashInHand()">
            <span class="m-menu-left">Cash In-Hand</span><span>›</span>
          </button>
          <button type="button" class="m-menu-row" onclick="UbitMobile.openReport('Cheque Statement')">
            <span class="m-menu-left">Cheque</span><span>›</span>
          </button>
          <button type="button" class="m-menu-row" onclick="UbitMobile.openLoanAccounts()">
            <span class="m-menu-left">Loan Account</span><span>›</span>
          </button>
        </div>
      ` : ''}

      <div class="m-card">
        <div class="m-card-title"><span>Settings</span></div>
        ${canSettings ? `
          <button type="button" class="m-menu-row" onclick="UbitMobile.openCompanySwitcher()">
            <span class="m-menu-left">Manage Company</span><span>›</span>
          </button>
          <button type="button" class="m-menu-row" onclick="UbitMobile.openBackupRestoreModal()">
            <span class="m-menu-left">Backup / Restore</span><span>›</span>
          </button>
          <button type="button" class="m-menu-row" onclick="UbitMobile.openInvoiceDesigner()">
            <span class="m-menu-left">Invoice Design</span><span>›</span>
          </button>
          <button type="button" class="m-menu-row" onclick="UbitMobile.openPrefixSuffixSettings()">
            <span class="m-menu-left">Prefix &amp; Suffix</span><span>›</span>
          </button>
          <button type="button" class="m-menu-row" onclick="UbitMobile.openAdditionalChargesSettings()">
            <span class="m-menu-left">Additional Charges</span><span>›</span>
          </button>
          <button type="button" class="m-menu-row" onclick="UbitMobile.openSettings()">
            <span class="m-menu-left">Settings</span><span>›</span>
          </button>
        ` : ''}
        ${isSuper ? `
          <button type="button" class="m-menu-row" onclick="UbitMobile.switchTab('admin')">
            <span class="m-menu-left">Admin &amp; License Portal</span><span>›</span>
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
    panel.classList.toggle('m-sheet-flex', String(html || '').includes('m-sheet-scroll'));
    bd.classList.remove('hidden');
    try { window.history.pushState({ ubitMobileSheet: true }, ''); } catch (e) {}
  }

  function closeSheet(fromBack) {
    document.getElementById('mSheetBackdrop').classList.add('hidden');
    if (fromBack !== true) renderCurrentTab();
  }

  function snapshotCurrentModal() {
    const m = document.getElementById('mFullModal');
    if (!m || m.classList.contains('hidden')) return null;
    if (state.activeModalMeta && typeof state.activeModalMeta.restore === 'function') {
      return {
        key: state.activeModalMeta.key || '',
        reportActive: state.activeModalMeta.reportActive ? '1' : '0',
        restore: state.activeModalMeta.restore
      };
    }
    return {
      key: (state.activeModalMeta && state.activeModalMeta.key) || '',
      html: m.innerHTML,
      reportActive: m.dataset.reportActive || '0'
    };
  }

  function pushCurrentModalIfOpen(nextKey) {
    const m = document.getElementById('mFullModal');
    if (!m || m.classList.contains('hidden')) return;
    if (nextKey && state.activeModalMeta && state.activeModalMeta.key === nextKey) return;
    const snap = snapshotCurrentModal();
    if (snap) {
      state.modalStack.push(snap);
      if (state.modalStack.length > 25) state.modalStack.shift();
    }
  }

  function openFullModal(title, bodyHtml, rightBtnHtml, meta) {
    const m = document.getElementById('mFullModal');
    const nextKey = meta && meta.key ? meta.key : '';
    pushCurrentModalIfOpen(nextKey);
    state.activeModalMeta = meta || null;
    m.dataset.reportActive = (meta && meta.reportActive) ? '1' : '0';
    m.innerHTML = `
      <div class="m-full-header no-print">
        <button type="button" class="m-act-icon" onclick="UbitMobile.closeFullModal()" style="font-size:18px;" aria-label="Back">←</button>
        <div style="font-weight:700;font-size:14px;flex:1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(title)}</div>
        <div>${rightBtnHtml || ''}</div>
      </div>
      <div class="m-full-body">${bodyHtml}</div>
    `;
    m.classList.remove('hidden');
    document.body.classList.add('m-modal-open');
    try { window.history.pushState({ ubitMobileModal: true }, ''); } catch (e) {}
  }

  function closeFullModal() {
    const m = document.getElementById('mFullModal');
    if (m) m.dataset.invDesignerOpen = '0';
    if (state.modalStack.length > 0) {
      const prev = state.modalStack.pop();
      if (prev && typeof prev.restore === 'function') {
        state.activeModalMeta = {
          key: prev.key || '',
          reportActive: prev.reportActive === '1',
          restore: prev.restore
        };
        m.dataset.reportActive = prev.reportActive || '0';
        m.classList.remove('hidden');
        prev.restore();
        return;
      }
      if (prev && typeof prev.html === 'string') {
        state.activeModalMeta = prev.key ? { key: prev.key } : null;
        m.dataset.reportActive = prev.reportActive || '0';
        m.innerHTML = prev.html;
        m.classList.remove('hidden');
        return;
      }
    }
    state.activeModalMeta = null;
    m.dataset.reportActive = '0';
    m.classList.add('hidden');
    document.body.classList.remove('m-modal-open');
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
    const t = getAllTransactions().find(x => x.id === id && x._type === type);
    const tl = String(type || '').toLowerCase();
    const isSale = tl === 'sale' || tl === 'sale invoice';
    const isPurchase = tl === 'purchase' || tl === 'purchase bill';
    const isOrderOrQuote = tl.includes('order') || tl.includes('estimate') || tl.includes('quotation') || tl.includes('proforma');
    const isCancelled = t && String(t.status || '').toUpperCase() === 'CANCELLED';
    const isBT = tl === 'bank transfer';
    const partyId = (t && t.partyId) ? String(t.partyId) : '';
    const rows = [];

    if (!isBT) {
      rows.push(`<button type="button" class="m-menu-row" onclick="UbitMobile.closeSheet();UbitMobile.editTxn('${esc(id)}','${esc(type)}')"><span class="m-menu-left">View / Edit</span><span>›</span></button>`);
      rows.push(`<button type="button" class="m-menu-row" onclick="UbitMobile.closeSheet();UbitMobile.previewTxn('${esc(id)}','${esc(type)}')"><span class="m-menu-left">Preview</span><span>›</span></button>`);
      rows.push(`<button type="button" class="m-menu-row" onclick="UbitMobile.closeSheet();UbitMobile.printTxn('${esc(id)}','${esc(type)}')"><span class="m-menu-left">Print</span><span>›</span></button>`);
      rows.push(`<button type="button" class="m-menu-row" onclick="UbitMobile.closeSheet();UbitMobile.shareTxn('${esc(id)}','${esc(type)}')"><span class="m-menu-left">Share</span><span>›</span></button>`);
      if (isSale) {
        rows.push(`<button type="button" class="m-menu-row" onclick="UbitMobile.closeSheet();UbitMobile.openTxnForm('Payment-In','${esc(partyId)}',null,{linkInvoiceId:'${esc(id)}'})"><span class="m-menu-left">Receive Payment</span><span>›</span></button>`);
        rows.push(`<button type="button" class="m-menu-row" onclick="UbitMobile.closeSheet();UbitMobile.convertTxnToReturn('${esc(id)}','${esc(type)}')"><span class="m-menu-left">Convert to Return</span><span>›</span></button>`);
      } else if (isPurchase) {
        rows.push(`<button type="button" class="m-menu-row" onclick="UbitMobile.closeSheet();UbitMobile.openTxnForm('Payment-Out','${esc(partyId)}',null,{linkInvoiceId:'${esc(id)}'})"><span class="m-menu-left">Make Payment</span><span>›</span></button>`);
        rows.push(`<button type="button" class="m-menu-row" onclick="UbitMobile.closeSheet();UbitMobile.convertTxnToReturn('${esc(id)}','${esc(type)}')"><span class="m-menu-left">Convert to Return</span><span>›</span></button>`);
      }
      if (isSale || isPurchase || isOrderOrQuote) {
        rows.push(`<button type="button" class="m-menu-row" onclick="UbitMobile.closeSheet();UbitMobile.previewTxnAsChallan('${esc(id)}','${esc(type)}')"><span class="m-menu-left">Preview as Delivery Challan</span><span>›</span></button>`);
      }
      if (isOrderOrQuote) {
        rows.push(`<button type="button" class="m-menu-row" onclick="UbitMobile.closeSheet();UbitMobile.openTxnForm('Sale Invoice','${esc(partyId)}')"><span class="m-menu-left">Convert to Sale</span><span>›</span></button>`);
      }
      rows.push(`<button type="button" class="m-menu-row" onclick="UbitMobile.closeSheet();UbitMobile.duplicateTxn('${esc(id)}','${esc(type)}')"><span class="m-menu-left">Duplicate</span><span>›</span></button>`);
      if (isSale || isPurchase) {
        rows.push(`<button type="button" class="m-menu-row" onclick="UbitMobile.closeSheet();UbitMobile.cancelTxn('${esc(id)}','${esc(type)}')"><span class="m-menu-left">${isCancelled ? 'Restore Cancelled Invoice' : 'Cancel Invoice'}</span><span>›</span></button>`);
      }
      rows.push(`<button type="button" class="m-menu-row" onclick="UbitMobile.closeSheet();UbitMobile.deleteTxn('${esc(id)}','${esc(type)}')"><span class="m-menu-left" style="font-weight:700;color:#dc2626;">Delete</span><span>›</span></button>`);
    } else {
      rows.push(`<button type="button" class="m-menu-row" onclick="UbitMobile.closeSheet();UbitMobile.openBankAccounts()"><span class="m-menu-left">View Bank Accounts</span><span>›</span></button>`);
    }

    openSheet(`
      <div class="m-sheet-header"><h3>Transaction Actions</h3><button type="button" class="m-act-icon" onclick="UbitMobile.closeSheet()">✕</button></div>
      <div class="m-card" style="margin:0;box-shadow:none;border:none;padding:0;">
        ${rows.join('')}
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
      <div class="m-sheet-header"><h3>Item Options</h3><button type="button" class="m-act-icon" onclick="UbitMobile.closeSheet()">✕</button></div>
      <div class="m-card" style="margin:0;box-shadow:none;border:none;padding:0;">
        <button type="button" class="m-menu-row" onclick="UbitMobile.closeSheet();UbitMobile.openBulkItemStatusModal('active')"><span class="m-menu-left">Bulk Active</span><span>›</span></button>
        <button type="button" class="m-menu-row" onclick="UbitMobile.closeSheet();UbitMobile.openBulkItemStatusModal('inactive')"><span class="m-menu-left">Bulk Inactive</span><span>›</span></button>
        <button type="button" class="m-menu-row" onclick="UbitMobile.closeSheet();UbitMobile.openBulkUpdateItems()"><span class="m-menu-left">Bulk Update</span><span>›</span></button>
        <button type="button" class="m-menu-row" onclick="UbitMobile.closeSheet();UbitMobile.openItemForm()"><span class="m-menu-left">Add New Item</span><span>›</span></button>
        <button type="button" class="m-menu-row" onclick="UbitMobile.closeSheet();UbitMobile.openReport('Stock Summary')"><span class="m-menu-left">Stock Summary</span><span>›</span></button>
        <button type="button" class="m-menu-row" onclick="UbitMobile.closeSheet();UbitMobile.openReport('Low Stock Summary')"><span class="m-menu-left">Low Stock Summary</span><span>›</span></button>
        <button type="button" class="m-menu-row" onclick="UbitMobile.closeSheet();UbitMobile.openReport('Item wise PnL')"><span class="m-menu-left">Item wise PnL</span><span>›</span></button>
      </div>
    `);
  }

  function openFilterSheet() {
    state.pendingFilters = state.selectedFilters.slice();
    const types = ['Sale', 'Sale Order', 'Credit Note', 'Purchase', 'Purchase Order', 'Debit Note', 'Payment-In', 'Payment-Out', 'Expenses', 'Estimate'];
    openSheet(`
      <div class="m-sheet-header"><h3>Filter By</h3><button type="button" class="m-act-icon" onclick="UbitMobile.closeSheet()">✕</button></div>
      <div class="m-sheet-scroll">
        ${types.map(t => `
          <label class="m-filter-row">
            <span>${t}</span>
            <input type="checkbox" style="width:18px;height:18px;accent-color:#0f172a;" ${state.pendingFilters.includes(t) ? 'checked' : ''} onchange="UbitMobile.togglePendingFilter('${t}', this.checked)" />
          </label>
        `).join('')}
      </div>
      <div class="m-sheet-footer">
        <button type="button" class="btn-secondary-pill" onclick="UbitMobile.clearFilters()">Clear</button>
        <button type="button" class="btn-primary-pill" onclick="UbitMobile.applyFilters()">Apply</button>
      </div>
    `);
  }

  function openAllPartyFilterSheet() {
    state.allPartyPendingFilters = (state.allPartySelectedFilters || []).slice();
    const opts = ['Receivable', 'Payable', 'GST Party', 'Non GST Party'];
    openSheet(`
      <div class="m-sheet-header"><h3>Filter Parties</h3><button type="button" class="m-act-icon" onclick="UbitMobile.closeSheet()">✕</button></div>
      <div class="m-sheet-scroll">
        ${opts.map(o => `
          <label class="m-filter-row">
            <span>${o}</span>
            <input type="checkbox" style="width:18px;height:18px;accent-color:#0f172a;" ${state.allPartyPendingFilters.includes(o) ? 'checked' : ''} onchange="UbitMobile.toggleAllPartyPendingFilter('${o}', this.checked)" />
          </label>
        `).join('')}
      </div>
      <div class="m-sheet-footer">
        <button type="button" class="btn-secondary-pill" onclick="UbitMobile.clearAllPartyFilters()">Clear</button>
        <button type="button" class="btn-primary-pill" onclick="UbitMobile.applyAllPartyFilters()">Apply</button>
      </div>
    `);
  }

  function txnPickerIcon(kind) {
    // Option C: Duotone Slate (Soft Tint) — crisp navy outline with subtle cool-gray interior fill
    const icons = {
      'Payment-In': '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#0f172a" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16l3-2 3 2 3-2 3 2 3-2 3 2V8z" fill="#e2e8f0"/><path d="M12 8v6"/><path d="M9 11l3 3 3-3"/></svg>',
      'Sale Return': '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#0f172a" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16l3-2 3 2 3-2 3 2 3-2 3 2V8z" fill="#e2e8f0"/><polyline points="9 11 7 13 9 15"/><path d="M7 13h7a2 2 0 0 1 0 4h-2"/></svg>',
      'Delivery Challan': '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#0f172a" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="1" y="4" width="14" height="12" rx="1" fill="#e2e8f0"/><path d="M15 8h4l3 4v4h-7V8z" fill="#cbd5e1"/><circle cx="5.5" cy="18.5" r="2" fill="#e2e8f0"/><circle cx="17.5" cy="18.5" r="2" fill="#e2e8f0"/></svg>',
      'Estimate/Quotation': '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#0f172a" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="3" width="16" height="18" rx="2" fill="#e2e8f0"/><line x1="8" y1="8" x2="16" y2="8"/><line x1="8" y1="12" x2="11" y2="12"/><line x1="13" y1="12" x2="16" y2="12"/><line x1="8" y1="16" x2="11" y2="16"/><line x1="13" y1="16" x2="16" y2="16"/></svg>',
      'Proforma Invoice': '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#0f172a" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16l3-2 3 2 3-2 3 2 3-2 3 2V8z" fill="#e2e8f0"/><path d="M12 7v10"/><path d="M14.5 9.5c0-1-1-1.5-2.5-1.5s-2.5.6-2.5 1.6 1 1.5 2.5 1.9 2.5.8 2.5 1.9-1 1.6-2.5 1.6-2.5-.6-2.5-1.6"/></svg>',
      'Sale Order': '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#0f172a" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" fill="#e2e8f0"/><polyline points="14 2 14 8 20 8" fill="#cbd5e1"/><line x1="9" y1="13" x2="15" y2="13"/><line x1="9" y1="17" x2="13" y2="17"/></svg>',
      'Sale Invoice': '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#0f172a" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16l3-2 3 2 3-2 3 2 3-2 3 2V8z" fill="#e2e8f0"/><line x1="9" y1="15" x2="15" y2="9"/><circle cx="9.5" cy="9.5" r="1" fill="#0f172a"/><circle cx="14.5" cy="14.5" r="1" fill="#0f172a"/></svg>',
      'Mobile POS': '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#0f172a" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="6" y="2" width="12" height="20" rx="2" fill="#e2e8f0"/><polyline points="13 7 10 12 14 12 11 17"/></svg>',
      'Purchase': '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#0f172a" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="20" r="1.5" fill="#0f172a"/><circle cx="17" cy="20" r="1.5" fill="#0f172a"/><path d="M1 2h4l2.7 12.4a2 2 0 0 0 2 1.6h8.7a2 2 0 0 0 2-1.6L22 7H6" fill="#e2e8f0"/></svg>',
      'Payment-Out': '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#0f172a" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16l3-2 3 2 3-2 3 2 3-2 3 2V8z" fill="#e2e8f0"/><path d="M12 14V8"/><path d="M9 11l3-3 3 3"/></svg>',
      'Purchase Return': '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#0f172a" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="20" r="1.5" fill="#0f172a"/><circle cx="17" cy="20" r="1.5" fill="#0f172a"/><path d="M1 2h4l2.7 12.4a2 2 0 0 0 2 1.6h8.7a2 2 0 0 0 2-1.6L22 7H6" fill="#e2e8f0"/><polyline points="14 9 11 11 14 13"/></svg>',
      'Purchase Order': '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#0f172a" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="20" r="1.5" fill="#0f172a"/><circle cx="17" cy="20" r="1.5" fill="#0f172a"/><path d="M1 2h4l2.7 12.4a2 2 0 0 0 2 1.6h8.7a2 2 0 0 0 2-1.6L22 7H6" fill="#e2e8f0"/><line x1="12" y1="8" x2="12" y2="12"/></svg>',
      'Expenses': '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#0f172a" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="5" width="20" height="14" rx="2" fill="#e2e8f0"/><path d="M16 12h6" fill="#cbd5e1"/><circle cx="16" cy="12" r="1" fill="#0f172a"/></svg>',
      'P2P Transfer': '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#0f172a" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="7" cy="7" r="3" fill="#e2e8f0"/><circle cx="17" cy="17" r="3" fill="#e2e8f0"/><path d="M12 7h5v4"/><path d="M12 17H7v-4"/></svg>'
    };
    return icons[kind] || icons['Sale Invoice'];
  }

  function openAddTransactionSheet(preselectPartyId) {
    const sections = [
      {
        title: 'Sale Transactions',
        items: [
          { label: 'Sale Invoice', type: 'Sale Invoice' },
          { label: 'Payment-In', type: 'Payment-In' },
          { label: 'Sale Return', type: 'Sale Return' },
          { label: 'Delivery Challan', type: 'Delivery Challan' },
          { label: 'Estimate / Quotation', type: 'Estimate/Quotation' },
          { label: 'Proforma Invoice', type: 'Proforma Invoice' },
          { label: 'Sale Order', type: 'Sale Order' },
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

  const txnFormState = {
    txnType: 'Sale',
    editId: null,
    editSourceKey: null,
    rows: [],
    partyId: '',
    partyQuery: '',
    itemPickerQuery: '',
    itemPickerRowIdx: -1,
    taxMode: 'exclusive',
    billDiscount: 0,
    additionalCharges: 0,
    additionalChargeValues: {},
    linkedMap: {}, // billId -> allocatedAmount
    amountLocked: false,
    showMoreDetails: false
  };

  function getTxnMeta(txnType) {
    const map = {
      'Sale': { key: 'sales', altKeys: ['transactions'], numField: 'invoiceNo', prefix: 'NT/26-27/', dateLabel: 'Invoice Date', numLabel: 'Invoice No', hasDue: true, partyLabel: 'Customer Details' },
      'Sale Invoice': { key: 'sales', altKeys: ['transactions'], numField: 'invoiceNo', prefix: 'NT/26-27/', dateLabel: 'Invoice Date', numLabel: 'Invoice No', hasDue: true, partyLabel: 'Customer Details' },
      'Mobile POS': { key: 'sales', altKeys: ['transactions'], numField: 'invoiceNo', prefix: 'POS/26-27/', dateLabel: 'Bill Date', numLabel: 'POS Bill No', hasDue: false, partyLabel: 'Customer Details' },
      'Sale Order': { key: 'saleOrders', altKeys: [], numField: 'orderNo', prefix: 'NT-SO/26-27/', dateLabel: 'Order Date', numLabel: 'Sale Order No', hasDue: true, partyLabel: 'Customer Details' },
      'Estimate': { key: 'quotations', altKeys: ['estimates'], numField: 'quotationNo', prefix: 'EST/26-27/', dateLabel: 'Estimate Date', numLabel: 'Estimate No', hasDue: true, partyLabel: 'Customer Details' },
      'Estimate/Quotation': { key: 'quotations', altKeys: ['estimates'], numField: 'quotationNo', prefix: 'EST/26-27/', dateLabel: 'Estimate Date', numLabel: 'Estimate No', hasDue: true, partyLabel: 'Customer Details' },
      'Proforma Invoice': { key: 'proformaInvoices', altKeys: ['proformas'], numField: 'invoiceNo', prefix: 'PI/26-27/', dateLabel: 'Proforma Date', numLabel: 'Proforma No', hasDue: true, partyLabel: 'Customer Details' },
      'Delivery Challan': { key: 'deliveryChallans', altKeys: [], numField: 'challanNo', prefix: 'DC-', dateLabel: 'Dispatch Date', numLabel: 'Challan No', hasDue: false, partyLabel: 'Consignee / Party Details' },
      'Credit Note': { key: 'creditNotes', altKeys: [], numField: 'noteNo', prefix: 'CN/26-27/', dateLabel: 'Return Date', numLabel: 'Credit Note No', hasDue: false, partyLabel: 'Customer Details' },
      'Sale Return': { key: 'creditNotes', altKeys: [], numField: 'noteNo', prefix: 'CN/26-27/', dateLabel: 'Return Date', numLabel: 'Credit Note No', hasDue: false, partyLabel: 'Customer Details' },
      'Purchase': { key: 'purchases', altKeys: [], numField: 'billNo', prefix: 'PUR/26-27/', dateLabel: 'Bill Date', numLabel: 'Bill No', hasDue: true, partyLabel: 'Supplier / Vendor Details' },
      'Purchase Order': { key: 'purchaseOrders', altKeys: [], numField: 'orderNo', prefix: 'PO-26-27/', dateLabel: 'Order Date', numLabel: 'PO Number', hasDue: true, partyLabel: 'Supplier / Vendor Details' },
      'Debit Note': { key: 'debitNotes', altKeys: [], numField: 'noteNo', prefix: 'DN/26-27/', dateLabel: 'Return Date', numLabel: 'Return No', hasDue: false, partyLabel: 'Supplier / Vendor Details' },
      'Purchase Return': { key: 'debitNotes', altKeys: [], numField: 'noteNo', prefix: 'DN/26-27/', dateLabel: 'Return Date', numLabel: 'Return No', hasDue: false, partyLabel: 'Supplier / Vendor Details' },
      'Payment-In': { key: 'paymentsIn', altKeys: [], numField: 'receiptNo', prefix: 'REC/26-27/', dateLabel: 'Receipt Date', numLabel: 'Receipt Number', hasDue: false, partyLabel: 'Customer Details' },
      'Payment-Out': { key: 'paymentsOut', altKeys: [], numField: 'voucherNo', prefix: 'PAY/26-27/', dateLabel: 'Payment Date', numLabel: 'Voucher Number', hasDue: false, partyLabel: 'Supplier Details' },
      'Expenses': { key: 'expenses', altKeys: [], numField: 'voucherNo', prefix: 'EXP/26-27/', dateLabel: 'Expense Date', numLabel: 'Voucher No', hasDue: false, partyLabel: 'Expense Details' },
      'P2P Transfer': { key: 'p2pTransfers', altKeys: [], numField: 'voucherNo', prefix: 'P2P/26-27/', dateLabel: 'Transfer Date', numLabel: 'Transfer No', hasDue: false, partyLabel: 'Transfer Details' }
    };
    return map[txnType] || map['Sale'];
  }

  const DOC_NUM_DEFAULTS = {
    sale: { label: 'Sale', enabledPrefix: true, prefix: 'NT/26-27/', prefixes: ['E', 'GST', 'NT', 'NT/25-26/', 'NT/26-27/'], enabledSuffix: false, suffix: '', suffixes: ['/26-27', '/2026-27', '-A', '-B'] },
    saleOrder: { label: 'Sale Order', enabledPrefix: true, prefix: 'NT-SO/26-27/', prefixes: ['SO-', 'NT-SO/25-26/', 'NT-SO/26-27/'], enabledSuffix: false, suffix: '', suffixes: ['/26-27', '/2026-27'] },
    creditNote: { label: 'Credit Note', enabledPrefix: true, prefix: 'CN/26-27/', prefixes: ['CN/', 'NT-CN/25-26/', 'NT-CN/26-27/'], enabledSuffix: false, suffix: '', suffixes: ['/26-27', '/2026-27'] },
    purchaseOrder: { label: 'Purchase Order', enabledPrefix: true, prefix: 'NT-PO/26-27/', prefixes: ['PO-', 'NT-PO/25-26/', 'NT-PO/26-27/'], enabledSuffix: false, suffix: '', suffixes: ['/26-27', '/2026-27'] },
    estimate: { label: 'Estimate', enabledPrefix: true, prefix: 'NT-EST/26-27/', prefixes: ['EST-', 'NT-EST/25-26/', 'NT-EST/26-27/'], enabledSuffix: false, suffix: '', suffixes: ['/26-27', '/2026-27'] },
    proformaInvoice: { label: 'Proforma Invoice', enabledPrefix: true, prefix: 'NT-PIN/26-27/', prefixes: ['PIN-', 'NT-PIN/25-26/', 'NT-PIN/26-27/'], enabledSuffix: false, suffix: '', suffixes: ['/26-27', '/2026-27'] },
    deliveryChallan: { label: 'Delivery Challan', enabledPrefix: true, prefix: 'NT-DC/26-27/', prefixes: ['DC-', 'NT-DC/25-26/', 'NT-DC/26-27/'], enabledSuffix: false, suffix: '', suffixes: ['/26-27', '/2026-27'] },
    paymentIn: { label: 'Payment In', enabledPrefix: true, prefix: 'NT-PI/26-27/', prefixes: ['PI-', 'NT-PI/25-26/', 'NT-PI/26-27/'], enabledSuffix: false, suffix: '', suffixes: ['/26-27', '/2026-27'] },
    expense: { label: 'Expense', enabledPrefix: true, prefix: 'EXP-', prefixes: ['EXP-', 'EX-'], enabledSuffix: false, suffix: '', suffixes: ['/26-27', '/2026-27'] },
    stockTransfer: { label: 'Stock Transfer', enabledPrefix: true, prefix: 'T-', prefixes: ['T-', 'TRF-'], enabledSuffix: false, suffix: '', suffixes: ['/26-27', '/2026-27'] },
    debitNote: { label: 'Debit Note', enabledPrefix: true, prefix: 'DN-', prefixes: ['DN-', 'NT-DN/25-26/', 'NT-DN/26-27/'], enabledSuffix: false, suffix: '', suffixes: ['/26-27', '/2026-27'] },
    paymentOut: { label: 'Payment Out', enabledPrefix: true, prefix: 'PAY-OUT', prefixes: ['PAY-OUT', 'PO-'], enabledSuffix: false, suffix: '', suffixes: ['/26-27', '/2026-27'] }
  };

  function getDocNumConfigKey(meta) {
    if (!meta || !meta.key) return null;
    const map = {
      sales: 'sale',
      saleOrders: 'saleOrder',
      creditNotes: 'creditNote',
      purchaseOrders: 'purchaseOrder',
      quotations: 'estimate',
      proformaInvoices: 'proformaInvoice',
      deliveryChallans: 'deliveryChallan',
      paymentsIn: 'paymentIn',
      expenses: 'expense',
      debitNotes: 'debitNote',
      paymentsOut: 'paymentOut'
    };
    return map[meta.key] || null;
  }

  function nextTxnDocNumber(c, meta) {
    const pools = [meta.key].concat(meta.altKeys || []).map(k => Array.isArray(c[k]) ? c[k] : []);
    const arr = [].concat(...pools);
    const cfgKey = getDocNumConfigKey(meta);
    const cfgAll = c && c.meta && c.meta.docNumberingConfig && c.meta.docNumberingConfig.types;
    const cfg = cfgKey && cfgAll && cfgAll[cfgKey] ? cfgAll[cfgKey] : null;
    const usePrefix = cfg ? cfg.enabledPrefix !== false : true;
    const useSuffix = cfg ? cfg.enabledSuffix === true : false;
    const rawPre = usePrefix ? (cfg && cfg.prefix !== undefined ? String(cfg.prefix) : String(meta.prefix || '')) : '';
    const suffix = useSuffix && cfg && cfg.suffix ? String(cfg.suffix) : '';
    const fmtPre = rawPre ? (/[\/-]$/.test(rawPre) ? rawPre : rawPre + '-') : '';

    let maxSeq = arr.length;
    arr.forEach(x => {
      const raw = String(x && (x[meta.numField] || x.invoiceNo || x.invoiceNumber || x.billNo || x.orderNo || x.quotationNo || x.challanNo || x.receiptNo || x.voucherNo || x.noteNo || x.number) || '');
      const cleanRaw = (suffix && raw.endsWith(suffix)) ? raw.slice(0, -suffix.length) : raw;
      const nums = cleanRaw.match(/\d+/g);
      if (nums && nums.length) {
        const last = parseInt(nums[nums.length - 1], 10);
        if (!isNaN(last) && last > maxSeq) maxSeq = last;
      }
    });
    return fmtPre + String(maxSeq + 1).padStart(3, '0') + suffix;
  }

  function isDuplicateTxnDocNo(c, meta, docNo, excludeId) {
    const clean = String(docNo || '').trim().toLowerCase();
    if (!clean) return false;
    const pools = [meta.key].concat(meta.altKeys || []).map(k => Array.isArray(c[k]) ? c[k] : []);
    return [].concat(...pools).some(x => {
      if (!x || x.isDeleted || (excludeId && x.id === excludeId)) return false;
      const existing = String(x[meta.numField] || x.invoiceNo || x.invoiceNumber || x.billNo || x.orderNo || x.quotationNo || x.challanNo || x.receiptNo || x.voucherNo || x.noteNo || x.number || '').trim().toLowerCase();
      return existing === clean;
    });
  }

  function blankTxnRow() {
    return { itemId: '', code: '', name: '', hsn: '', batchNo: '', mrp: 0, qty: 1, unit: 'PCS', price: 0, discountPct: 0, gstRate: 5, taxableAmount: 0, cgst: 0, sgst: 0, igst: 0, total: 0 };
  }

  function isInterStateTxn(party) {
    const c = state.company || {};
    const compMeta = c.meta || c;
    const compGstin = String(compMeta.gstin || '').trim();
    const partyGstin = String((party && party.gstin) || '').trim();
    if (compGstin.length >= 2 && partyGstin.length >= 2) {
      return compGstin.slice(0, 2) !== partyGstin.slice(0, 2);
    }
    const cs = String(compMeta.state || '').trim().toLowerCase().replace(/\s*\(\d+\)\s*$/, '');
    const ps = String((party && party.state) || '').trim().toLowerCase().replace(/\s*\(\d+\)\s*$/, '');
    return Boolean(cs && ps && cs !== ps);
  }

  function computeTxnRow(row, party) {
    const qty = toNum(row.qty);
    const price = toNum(row.price);
    const discPct = Math.max(0, Math.min(100, toNum(row.discountPct)));
    const gst = toNum(row.gstRate);
    const gross = qty * price;
    const afterDisc = gross * (1 - discPct / 100);
    let taxable = 0;
    let tax = 0;
    if (txnFormState.taxMode === 'inclusive' && gst > 0) {
      taxable = Number((afterDisc / (1 + gst / 100)).toFixed(2));
      tax = Number((afterDisc - taxable).toFixed(2));
    } else {
      taxable = Number(afterDisc.toFixed(2));
      tax = Number((taxable * gst / 100).toFixed(2));
    }
    const inter = isInterStateTxn(party);
    row.taxableAmount = taxable;
    if (inter) {
      row.cgst = 0; row.sgst = 0; row.igst = tax;
    } else {
      row.cgst = Number((tax / 2).toFixed(2));
      row.sgst = Number((tax - row.cgst).toFixed(2));
      row.igst = 0;
    }
    row.total = Number((taxable + tax).toFixed(2));
  }

  function renderTxnPartySectionHtml() {
    const c = state.company || {};
    const parties = (c.parties || []).filter(p => p && !p.isDeleted);
    const selected = txnFormState.partyId ? parties.find(x => x.id === txnFormState.partyId) : null;
    if (selected) {
      const pCode = getPartyCode(selected);
      const bal = getPartyBalance(selected);
      const balTxt = Math.abs(bal) < 0.005 ? '₹ 0.00' : `${fmtMoney(Math.abs(bal))} (${bal >= 0 ? 'Receivable' : 'Payable'})`;
      return `
        <div class="m-web-party-info" style="flex-direction:column;align-items:stretch;gap:6px;">
          <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;">
            <div>
              ${pCode ? `<span class="m-party-code-badge" style="margin-right:5px;">${esc(pCode)}</span>` : ''}
              <strong style="font-size:13px;">${esc(selected.name)}</strong>
              ${selected.gstin ? `<div style="color:#475569;font-size:11px;margin-top:2px;">GSTIN: ${esc(selected.gstin)}</div>` : ''}
              ${(selected.billingAddress || selected.address) ? `<div style="color:#64748b;font-size:11px;">${esc(selected.billingAddress || selected.address)}</div>` : ''}
            </div>
            <button type="button" class="m-web-btn-change" onclick="UbitMobile.clearTxnParty()">Change</button>
          </div>
          <div style="display:flex;justify-content:space-between;border-top:1px solid #e2e8f0;padding-top:6px;font-size:11px;">
            <span style="color:#64748b;">Current Balance</span>
            <strong style="color:#0f172a;">${balTxt}</strong>
          </div>
        </div>
      `;
    }
    const q = String(txnFormState.partyQuery || '').trim().toLowerCase();
    const filtered = q ? parties.filter(p => {
      return String(p.name || '').toLowerCase().includes(q)
        || String(getPartyCode(p)).toLowerCase().includes(q)
        || String(p.phone || '').toLowerCase().includes(q)
        || String(p.gstin || '').toLowerCase().includes(q);
    }).slice(0, 40) : [];

    return `
      <div style="display:flex;gap:6px;align-items:flex-start;">
        <div style="position:relative;flex:1;min-width:0;">
          <input type="text" id="mTxnPartySearch" class="m-web-input" value="${esc(txnFormState.partyQuery)}" placeholder="" autocomplete="off" oninput="UbitMobile.onTxnPartySearch(this.value)" />
          <div class="m-picker-list" id="mTxnPartyList" style="display:${q ? 'block' : 'none'};position:absolute;left:0;right:0;top:100%;margin-top:4px;z-index:40;background:#fff;box-shadow:0 8px 20px rgba(15,23,42,0.12);max-height:190px;overflow-y:auto;">
            ${filtered.length ? filtered.map(p => {
              const pc = getPartyCode(p);
              const bal = getPartyBalance(p);
              return `
                <button type="button" class="m-picker-opt" onclick="UbitMobile.onTxnPartyChange('${esc(p.id)}')">
                  <div>
                    ${pc ? `<span class="m-party-code-badge" style="margin-right:4px;">${esc(pc)}</span>` : ''}
                    <strong>${esc(p.name)}</strong>
                    ${p.phone ? `<div style="font-size:10px;color:#64748b;">${esc(p.phone)}</div>` : ''}
                  </div>
                  <span style="font-weight:700;font-size:11px;color:#0f172a;">${fmtMoney(Math.abs(bal))}</span>
                </button>
              `;
            }).join('') : (q ? `<div style="padding:12px;text-align:center;font-size:11px;color:#64748b;">No matching parties. Tap + New to create one.</div>` : '')}
          </div>
        </div>
        <button type="button" class="m-web-mini-btn primary" style="padding:9px 10px;white-space:nowrap;flex-shrink:0;" onclick="UbitMobile.openQuickPartyModal()">+ New</button>
      </div>
    `;
  }

  function getPendingPartyBillsForLinking(partyId, txnType) {
    if (!partyId) return [];
    const c = state.company || {};
    const isIn = txnType === 'Payment-In';
    const pool = isIn
      ? [].concat(c.sales || [], c.transactions || [])
      : (c.purchases || []);
    const seen = new Set();
    const out = [];
    pool.forEach(b => {
      if (!b || b.isDeleted || !b.id || seen.has(b.id)) return;
      seen.add(b.id);
      if (b.partyId !== partyId) return;
      const tot = toNum(b.grandTotal ?? b.totalAmount ?? b.amount ?? 0);
      const paid = toNum(b.paidAmount ?? b.receivedAmount ?? 0);
      const due = Math.max(0, b.balanceDue !== undefined ? toNum(b.balanceDue) : (tot - paid));
      const alreadyLinked = txnFormState.editId ? toNum(txnFormState.linkedMap[b.id] || 0) : 0;
      if (due > 0.009 || alreadyLinked > 0) {
        out.push({
          id: b.id,
          no: b.invoiceNo || b.billNo || b.invoiceNumber || b.number || b.id,
          date: b.date || b.createdAt || '',
          total: tot,
          due: Number((due + alreadyLinked).toFixed(2))
        });
      }
    });
    out.sort((a, b) => (parseMobileDate(a.date).getTime() || 0) - (parseMobileDate(b.date).getTime() || 0));
    return out;
  }

  function renderPaymentLinkingHtml() {
    const tType = txnFormState.txnType;
    if (tType !== 'Payment-In' && tType !== 'Payment-Out') return '';
    if (!txnFormState.partyId) {
      return `
        <div class="m-web-link-card">
          <div class="m-web-link-hdr"><span style="font-size:12px;font-weight:700;color:#0f172a;">Invoice Payment Linking &amp; Allocation</span></div>
          <div style="padding:12px;font-size:11px;color:#64748b;">Select a party above to view and link pending ${tType === 'Payment-In' ? 'sale invoices' : 'purchase bills'}.</div>
        </div>
      `;
    }
    const bills = getPendingPartyBillsForLinking(txnFormState.partyId, tType);
    const totalPending = bills.reduce((s, b) => s + b.due, 0);
    const totalAllocated = Object.values(txnFormState.linkedMap).reduce((s, v) => s + toNum(v), 0);
    return `
      <div class="m-web-link-card">
        <div class="m-web-link-hdr">
          <span style="font-size:12px;font-weight:700;color:#0f172a;">Invoice Payment Linking</span>
          ${bills.length ? `
            <div style="display:flex;gap:6px;">
              <button type="button" class="m-web-mini-btn primary" onclick="UbitMobile.autoAllocatePaymentFifo()">Auto Allocate (FIFO)</button>
              <button type="button" class="m-web-mini-btn" onclick="UbitMobile.resetPaymentAllocations()">Reset</button>
            </div>
          ` : ''}
        </div>
        ${bills.length ? `
          <div>
            ${bills.map(b => {
              const alloc = toNum(txnFormState.linkedMap[b.id] || 0);
              const checked = txnFormState.linkedMap[b.id] !== undefined;
              return `
                <div class="m-web-link-row">
                  <label style="display:flex;align-items:center;gap:8px;flex:1;min-width:0;cursor:pointer;">
                    <input type="checkbox" ${checked ? 'checked' : ''} onchange="UbitMobile.toggleLinkBill('${esc(b.id)}', this.checked, ${b.due})" style="width:16px;height:16px;accent-color:#10263c;" />
                    <div style="min-width:0;">
                      <div style="font-weight:700;color:#0f172a;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(b.no)}</div>
                      <div style="font-size:10px;color:#64748b;">${fmtDate(b.date)} • Due: ${fmtMoney(b.due)}</div>
                    </div>
                  </label>
                  <input type="number" step="0.01" min="0" max="${b.due}" class="m-web-input" style="width:92px;text-align:right;padding:6px 8px;" value="${checked ? alloc : ''}" placeholder="0.00" oninput="UbitMobile.onLinkBillAmount('${esc(b.id)}', this.value, ${b.due})" />
                </div>
              `;
            }).join('')}
          </div>
          <div style="padding:8px 11px;background:#f8fafc;border-top:1px solid #e2e8f0;font-size:11px;display:flex;justify-content:space-between;">
            <span style="color:#475569;">Pending: <strong>${fmtMoney(totalPending)}</strong></span>
            <span style="color:#0f172a;">Allocated: <strong>${fmtMoney(totalAllocated)}</strong></span>
          </div>
        ` : `<div style="padding:12px;font-size:11px;color:#64748b;">No pending unpaid bills for this party. Payment will be recorded as on-account / advance.</div>`}
      </div>
    `;
  }

  function renderTxnItemsRowsHtml() {
    const activeCount = txnFormState.rows.filter(r => r.itemId || r.name || toNum(r.price) > 0).length;
    const countEl = document.getElementById('mTxnItemsCount');
    if (countEl) countEl.textContent = `Items (${activeCount} added)`;

    return txnFormState.rows.map((r, idx) => {
      const gst = Number(r.gstRate !== undefined ? r.gstRate : 5);
      const taxVal = toNum(r.cgst) + toNum(r.sgst) + toNum(r.igst);
      const finalPrice = txnFormState.taxMode === 'inclusive'
        ? toNum(r.price)
        : Number((toNum(r.price) * (1 + gst / 100)).toFixed(2));
      const itemInputVal = r.name ? `${r.code ? `[${r.code}] ` : ''}${r.name}` : '';
      return `
        <div class="m-web-item-row">
          <div class="m-web-item-row-top">
            <span class="m-web-row-num">#${idx + 1}</span>
            <div class="m-txn-inline-wrap">
              <input type="text" id="mTxnItemInput_${idx}" class="m-web-input" value="${esc(itemInputVal)}" placeholder="Type item name or code..." autocomplete="off" style="font-weight:${r.name ? '700' : '500'};color:#0f172a;" oninput="UbitMobile.onTxnInlineItemSearch(${idx}, this.value)" onfocus="UbitMobile.onTxnInlineItemSearch(${idx}, this.value)" />
              <div id="mTxnItemDrop_${idx}" class="m-txn-inline-drop hidden"></div>
            </div>
            ${txnFormState.rows.length > 1 ? `<button type="button" class="m-web-row-del" onclick="UbitMobile.removeTxnRow(${idx})" title="Remove Row">✕</button>` : ''}
          </div>
          <div class="m-web-grid-3" style="margin-bottom:8px;">
            <div>
              <label class="m-web-label">HSN/SAC</label>
              <input type="text" class="m-web-input" value="${esc(r.hsn)}" oninput="UbitMobile.onTxnRowField(${idx}, 'hsn', this.value)" placeholder="HSN" />
            </div>
            <div>
              <label class="m-web-label">Batch No</label>
              <input type="text" class="m-web-input" value="${esc(r.batchNo)}" oninput="UbitMobile.onTxnRowField(${idx}, 'batchNo', this.value)" placeholder="Batch" />
            </div>
            <div>
              <label class="m-web-label">Disc %</label>
              <input type="number" step="0.01" min="0" max="100" class="m-web-input" value="${r.discountPct || ''}" oninput="UbitMobile.onTxnRowField(${idx}, 'discountPct', this.value)" placeholder="0" />
            </div>
          </div>
          <div class="m-web-grid-3" style="margin-bottom:8px;">
            <div>
              <label class="m-web-label">Qty (${esc(r.unit || 'PCS')})</label>
              <input type="number" step="0.01" min="0" class="m-web-input" value="${r.qty}" oninput="UbitMobile.onTxnRowField(${idx}, 'qty', this.value)" />
            </div>
            <div>
              <label class="m-web-label">Price (${txnFormState.taxMode === 'inclusive' ? 'Incl.' : 'Excl.'})</label>
              <input type="number" step="0.01" class="m-web-input" value="${r.price || ''}" oninput="UbitMobile.onTxnRowField(${idx}, 'price', this.value)" placeholder="0.00" />
            </div>
            <div>
              <label class="m-web-label">GST %</label>
              <select class="m-web-select" onchange="UbitMobile.onTxnRowField(${idx}, 'gstRate', this.value)">
                ${[0, 5, 12, 18, 28].map(g => `<option value="${g}" ${gst === g ? 'selected' : ''}>${g}%</option>`).join('')}
              </select>
            </div>
          </div>
          <div class="m-web-grid-2" style="align-items:center;">
            <div>
              <label class="m-web-label">Final Price (Incl. GST)</label>
              <input type="number" step="0.01" id="mTxnRowFinal_${idx}" class="m-web-input" value="${finalPrice || ''}" oninput="UbitMobile.onTxnRowFinalPrice(${idx}, this.value)" placeholder="0.00" />
            </div>
            <div id="mTxnRowMeta_${idx}" style="text-align:right;padding-top:14px;">
              <div style="font-size:10px;color:#64748b;">Taxable: ${esc(fmtMoney(r.taxableAmount))} • GST: ${esc(fmtMoney(taxVal))}</div>
              <div style="font-size:13px;font-weight:800;color:#0f172a;">Total: ${esc(fmtMoney(r.total))}</div>
            </div>
          </div>
        </div>
      `;
    }).join('');
  }

  function updateTxnSummaryDom() {
    const valid = txnFormState.rows.filter(r => r.itemId || r.name || toNum(r.price) > 0);
    const sub = valid.reduce((s, r) => s + toNum(r.taxableAmount), 0);
    const cgst = valid.reduce((s, r) => s + toNum(r.cgst), 0);
    const sgst = valid.reduce((s, r) => s + toNum(r.sgst), 0);
    const igst = valid.reduce((s, r) => s + toNum(r.igst), 0);
    const disc = toNum(document.getElementById('mTxnBillDiscount')?.value ?? txnFormState.billDiscount);
    const activeAddCharges = collectActiveAdditionalChargesFromForm();
    let charges = 0;
    let chargeSummaryRowsHtml = '';
    if (activeAddCharges.hasConfigured) {
      charges = activeAddCharges.total;
      chargeSummaryRowsHtml = activeAddCharges.enteredRows.map(ch =>
        `<div class="m-web-sum-row"><span>${esc(ch.title)}</span><span>+ ${fmtMoney(ch.amount)}</span></div>`
      ).join('');
    } else {
      charges = toNum(document.getElementById('mTxnCharges')?.value ?? txnFormState.additionalCharges);
      const chargeType = String(document.getElementById('mTxnChargeType')?.value ?? txnFormState.chargeType ?? '').trim();
      txnFormState.chargeType = chargeType;
      if (charges > 0) {
        chargeSummaryRowsHtml = `<div class="m-web-sum-row"><span>${esc(chargeType || 'Add Charges')}</span><span>+ ${fmtMoney(charges)}</span></div>`;
      }
    }
    txnFormState.billDiscount = disc;
    txnFormState.additionalCharges = charges;
    const rawTotal = Math.max(0, sub + cgst + sgst + igst + charges - disc);
    const grand = Math.round(rawTotal);
    const roundOff = Number((grand - rawTotal).toFixed(2));

    const sumEl = document.getElementById('mTxnSummaryBox');
    if (sumEl) {
      sumEl.innerHTML = `
        <div class="m-web-sum-row"><span>Taxable Subtotal</span><span>${fmtMoney(sub)}</span></div>
        ${cgst > 0 ? `<div class="m-web-sum-row"><span>Central GST (CGST)</span><span>+ ${fmtMoney(cgst)}</span></div>` : ''}
        ${sgst > 0 ? `<div class="m-web-sum-row"><span>State GST (SGST)</span><span>+ ${fmtMoney(sgst)}</span></div>` : ''}
        ${igst > 0 ? `<div class="m-web-sum-row"><span>Integrated GST (IGST)</span><span>+ ${fmtMoney(igst)}</span></div>` : ''}
        ${chargeSummaryRowsHtml}
        ${disc > 0 ? `<div class="m-web-sum-row"><span>Bill Discount</span><span>- ${fmtMoney(disc)}</span></div>` : ''}
        <div class="m-web-sum-row" style="color:#ffffff;"><span style="color:#ffffff;">Round Off</span><span style="color:#ffffff;">${roundOff >= 0 ? '+' : ''}${roundOff.toFixed(2)}</span></div>
        <div class="m-web-sum-row total"><span>Grand Total</span><span>${fmtMoney(grand)}</span></div>
      `;
    }
    const paidEl = document.getElementById('mTxnPaid');
    const balEl = document.getElementById('mTxnBalanceDue');
    if (balEl) {
      const paid = toNum(paidEl ? paidEl.value : 0);
      balEl.textContent = fmtMoney(Math.max(0, grand - paid));
    }
  }

  function getSortedBankOptionsHtml(selectedVal) {
    const c = state.company || {};
    const banks = (c.bankAccounts || []).filter(b => b && !b.isDeleted)
      .map(b => b.bankName || b.accountName || b.name || '')
      .filter(Boolean)
      .sort((a, b) => a.localeCompare(b));
    return banks.map(name => `<option value="${esc(name)}" ${selectedVal === name ? 'selected' : ''}>${esc(name)}</option>`).join('');
  }

  function findTxnByIdAndType(id, type) {
    const c = state.company || {};
    const meta = getTxnMeta(type);
    const keys = [meta.key].concat(meta.altKeys || []);
    for (const k of keys) {
      const arr = c[k];
      if (Array.isArray(arr)) {
        const f = arr.find(x => x && x.id === id && !x.isDeleted);
        if (f) return { rec: f, sourceKey: k };
      }
    }
    return { rec: null, sourceKey: meta.key };
  }

  function editTxn(id, type) {
    openTxnForm(type, null, id);
  }

  function openTxnForm(txnType, preselectPartyId, editTxnId, opts) {
    const c = state.company || {};
    const meta = getTxnMeta(txnType);
    const isPayment = txnType === 'Payment-In' || txnType === 'Payment-Out' || txnType === 'Expenses' || txnType === 'P2P Transfer';
    const isPurchaseLike = txnType === 'Purchase' || txnType === 'Purchase Order' || txnType === 'Debit Note' || txnType === 'Purchase Return';
    const hasSettlement = !isPayment && txnType !== 'Sale Order' && txnType !== 'Purchase Order' && txnType !== 'Estimate' && txnType !== 'Estimate/Quotation' && txnType !== 'Delivery Challan' && txnType !== 'Proforma Invoice';
    const today = new Date().toISOString().slice(0, 10);

    const dupSource = (opts && opts.duplicateFrom) ? opts.duplicateFrom : null;
    const linkInvoiceId = (opts && opts.linkInvoiceId) ? String(opts.linkInvoiceId) : '';
    let existing = null;
    let sourceKey = meta.key;
    if (editTxnId) {
      const found = findTxnByIdAndType(editTxnId, txnType);
      existing = found.rec;
      sourceKey = found.sourceKey;
    }
    const seed = existing || dupSource;

    const isDebitNote = txnType === 'Debit Note' || txnType === 'Purchase Return';
    const isPurchaseManual = txnType === 'Purchase';
    const docNum = existing
      ? (existing[meta.numField] || existing.invoiceNo || existing.invoiceNumber || existing.number || ((isDebitNote || isPurchaseManual) ? '' : nextTxnDocNumber(c, meta)))
      : ((isDebitNote || isPurchaseManual) ? '' : nextTxnDocNumber(c, meta));
    const refBillNo = existing ? (existing.originalBillNo || existing.refNo || existing.billNo || '') : (isDebitNote ? '' : (dupSource ? (dupSource.originalBillNo || dupSource.refNo || '') : ''));
    const docDate = existing ? String(existing.date || today).slice(0, 10) : today;
    const dueDate = existing ? String(existing.dueDate || docDate).slice(0, 10) : today;

    txnFormState.txnType = txnType;
    txnFormState.editId = existing ? existing.id : null;
    txnFormState.editSourceKey = sourceKey;
    txnFormState.partyId = seed ? (seed.partyId || preselectPartyId || '') : (preselectPartyId || '');
    txnFormState.partyQuery = '';
    txnFormState.taxMode = (seed && seed.taxMode) || 'exclusive';
    txnFormState.billDiscount = seed ? toNum(seed.discount || seed.billDiscount || 0) : 0;
    txnFormState.additionalCharges = seed ? toNum(seed.charges || seed.additionalCharges || 0) : 0;
    txnFormState.chargeType = seed ? (seed.chargeType || '') : '';
    txnFormState.additionalChargeValues = {};
    if (seed) {
      const cfg = getAdditionalChargesConfig(c);
      if (Array.isArray(seed.additionalChargesList) && seed.additionalChargesList.length) {
        seed.additionalChargesList.forEach(item => {
          if (!item || !toNum(item.amount)) return;
          const match = cfg.rows.find(r => r.id === item.id || String(r.title || '').trim().toLowerCase() === String(item.title || '').trim().toLowerCase());
          if (match) txnFormState.additionalChargeValues[match.id] = toNum(item.amount);
        });
      } else if (toNum(seed.charges || seed.additionalCharges || 0) > 0) {
        const firstEnabled = cfg.rows.find(r => r.enabled) || cfg.rows[0];
        if (firstEnabled) txnFormState.additionalChargeValues[firstEnabled.id] = toNum(seed.charges || seed.additionalCharges || 0);
      }
    }
    txnFormState.linkedMap = {};
    if (existing && Array.isArray(existing.linkedInvoices)) {
      existing.linkedInvoices.forEach(li => {
        if (li && li.invoiceId) txnFormState.linkedMap[li.invoiceId] = toNum(li.amount || 0);
      });
    } else if (!existing && linkInvoiceId && (txnType === 'Payment-In' || txnType === 'Payment-Out')) {
      const pendingBills = getPendingPartyBillsForLinking(txnFormState.partyId, txnType);
      const targetBill = pendingBills.find(b => b.id === linkInvoiceId);
      if (targetBill && targetBill.due > 0) {
        txnFormState.linkedMap[targetBill.id] = Number(targetBill.due.toFixed(2));
      } else {
        const pool = txnType === 'Payment-In' ? [].concat(c.sales || [], c.transactions || []) : (c.purchases || []);
        const rawBill = pool.find(b => b && b.id === linkInvoiceId);
        if (rawBill) {
          const tot = toNum(rawBill.grandTotal ?? rawBill.totalAmount ?? rawBill.amount ?? 0);
          const pd = toNum(rawBill.paidAmount ?? rawBill.receivedAmount ?? 0);
          const due = Math.max(0, rawBill.balanceDue !== undefined ? toNum(rawBill.balanceDue) : (tot - pd));
          if (due > 0) txnFormState.linkedMap[rawBill.id] = Number(due.toFixed(2));
        }
      }
    }
    txnFormState.amountLocked = Object.keys(txnFormState.linkedMap).length > 0;
    const preLinkedSum = Object.values(txnFormState.linkedMap).reduce((s, v) => s + toNum(v), 0);
    txnFormState.showMoreDetails = true;

    if (seed && Array.isArray(seed.items) && seed.items.length) {
      txnFormState.rows = seed.items.map(it => Object.assign(blankTxnRow(), JSON.parse(JSON.stringify(it)), {
        hsn: it.hsn || it.hsnCode || '',
        price: toNum(it.price ?? it.rate ?? 0),
        gstRate: Number(it.gstRate ?? it.taxRate ?? it.gst ?? 5)
      }));
    } else {
      txnFormState.rows = [blankTxnRow()];
    }

    const selMode = (seed && seed.paymentMode) || 'Cash';
    const expCats = ['Office Rent', 'Electricity & Water', 'Staff Salary', 'Transport & Freight', 'Packaging & Supplies', 'Fuel & Travel', 'Maintenance & Repairs', 'Marketing & Ads', 'Other'];

    const bodyHtml = `
      <form id="mTxnForm" onsubmit="UbitMobile.submitTxnForm(event, '${esc(txnType)}')">
        <div class="m-web-section-card">
          <div class="m-web-grid-2">
            <div>
              <label class="m-web-label">${esc(meta.numLabel)} *</label>
              <input type="text" id="mTxnDocNo" class="m-web-input" style="font-family:monospace;" value="${esc(docNum)}" placeholder="${isDebitNote ? 'Supplier Debit Note No' : (isPurchaseManual ? 'Supplier Bill No' : '')}" oninput="UbitMobile.checkTxnDocNoDup(this.value)" required />
              <div id="mTxnDocDupWarn" style="font-size:10px;color:#b45309;font-weight:700;margin-top:3px;display:none;">Document number already exists!</div>
            </div>
            <div>
              <label class="m-web-label">${esc(meta.dateLabel)}</label>
              <input type="date" id="mTxnDate" class="m-web-input" value="${esc(docDate)}" required />
            </div>
          </div>
          ${isDebitNote ? `
            <div style="margin-top:10px;">
              <label class="m-web-label">Bill No (Purchase Bill No)</label>
              <input type="text" id="mTxnRefBillNo" class="m-web-input" style="font-family:monospace;" value="${esc(refBillNo)}" placeholder="Enter our purchase bill number" />
            </div>
          ` : ''}
          ${meta.hasDue ? `
            <div style="margin-top:10px;">
              <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:4px;">
                <label class="m-web-label" style="margin:0;">Due / Delivery Date</label>
                <label style="font-size:11px;color:#475569;display:flex;align-items:center;gap:4px;">
                  <input type="checkbox" ${dueDate === docDate ? 'checked' : ''} onchange="if(this.checked){document.getElementById('mTxnDueDate').value=document.getElementById('mTxnDate').value;}" /> Same as Date
                </label>
              </div>
              <input type="date" id="mTxnDueDate" class="m-web-input" value="${esc(dueDate)}" />
            </div>
          ` : ''}
        </div>

        <div class="m-web-section-card">
          ${txnType === 'Expenses' ? `
            <label class="m-web-label">Expense Category *</label>
            <select id="mTxnExpCatSelect" class="m-web-select" onchange="if(this.value!=='Custom'){document.getElementById('mTxnPartyName').value=this.value;}else{document.getElementById('mTxnPartyName').value='';document.getElementById('mTxnPartyName').focus();}" style="margin-bottom:8px;">
              <option value="Custom">-- Select or Type Category --</option>
              ${expCats.map(cat => `<option value="${esc(cat)}" ${existing && (existing.category || existing.partyName) === cat ? 'selected' : ''}>${esc(cat)}</option>`).join('')}
            </select>
            <input type="text" id="mTxnPartyName" class="m-web-input" value="${esc(existing ? (existing.category || existing.partyName || '') : '')}" placeholder="e.g. Office Rent, Electricity, Freight" required />
            <label class="m-web-label" style="margin-top:8px;">Payee / Vendor Name</label>
            <input type="text" id="mTxnExpensePayee" class="m-web-input" value="${esc(existing ? (existing.payee || '') : '')}" placeholder="Optional payee name" />
          ` : txnType === 'P2P Transfer' ? (() => {
            const pList = (c.parties || []).filter(p => p && !p.isDeleted).slice().sort((a, b) => String(a.name || '').localeCompare(String(b.name || '')));
            const pKind = existing ? (existing.transferKind || (existing.fromPartyId || existing.toPartyId ? 'party' : 'account')) : 'party';
            const selFromParty = existing ? (existing.fromPartyId || '') : (preselectPartyId || '');
            const selToParty = existing ? (existing.toPartyId || '') : '';
            const partyOpts = (selId) => '<option value="">-- Select Party --</option>' + pList.map(p => `<option value="${esc(p.id)}" ${p.id === selId ? 'selected' : ''}>${esc((getPartyCode(p) ? getPartyCode(p) + ' - ' : '') + (p.name || 'Party'))}</option>`).join('');
            return `
              <div style="margin-bottom:8px;">
                <label class="m-web-label">Transfer Type</label>
                <select id="mTxnP2pKind" class="m-web-select" onchange="UbitMobile.onP2pTransferKindChange(this.value)">
                  <option value="party" ${pKind === 'party' ? 'selected' : ''}>Party to Party Value Transfer</option>
                  <option value="account" ${pKind === 'account' ? 'selected' : ''}>Cash / Bank Account Transfer</option>
                </select>
              </div>
              <div id="mP2pPartyWrap" style="display:${pKind === 'party' ? 'block' : 'none'};">
                <div class="m-web-grid-2">
                  <div>
                    <label class="m-web-label">From Party *</label>
                    <select id="mTxnFromParty" class="m-web-select">${partyOpts(selFromParty)}</select>
                  </div>
                  <div>
                    <label class="m-web-label">To Party *</label>
                    <select id="mTxnToParty" class="m-web-select">${partyOpts(selToParty)}</select>
                  </div>
                </div>
              </div>
              <div id="mP2pAccountWrap" style="display:${pKind === 'account' ? 'block' : 'none'};">
                <div class="m-web-grid-2">
                  <div>
                    <label class="m-web-label">From Account *</label>
                    <select id="mTxnFromAccount" class="m-web-select">
                      <option value="Cash In-Hand" ${existing && existing.fromAccount === 'Cash In-Hand' ? 'selected' : ''}>Cash In-Hand</option>
                      ${getSortedBankOptionsHtml(existing ? existing.fromAccount : '')}
                    </select>
                  </div>
                  <div>
                    <label class="m-web-label">To Account *</label>
                    <select id="mTxnToAccount" class="m-web-select">
                      <option value="Cash In-Hand" ${existing && existing.toAccount === 'Cash In-Hand' ? 'selected' : ''}>Cash In-Hand</option>
                      ${getSortedBankOptionsHtml(existing ? existing.toAccount : '')}
                    </select>
                  </div>
                </div>
              </div>
              <label class="m-web-label" style="margin-top:8px;">Transfer Description / Reason *</label>
              <input type="text" id="mTxnPartyName" class="m-web-input" value="${esc(existing ? (existing.reason || existing.partyName || '') : '')}" placeholder="e.g. Ownership / Name Change Balance Transfer" required />
            `;
          })() : `
            <label class="m-web-label">${esc(meta.partyLabel)} ${txnType === 'Mobile POS' ? '(Optional)' : '*'}</label>
            <div id="mTxnPartySection">${renderTxnPartySectionHtml()}</div>
          `}
        </div>

        ${isPayment ? `
          <div class="m-web-section-card">
            <div class="m-web-grid-2">
              <div>
                <label class="m-web-label">Payment Mode</label>
                <select id="mTxnMode" class="m-web-select" onchange="UbitMobile.onTxnModeChange(this.value)">
                  <option value="Cash" ${selMode === 'Cash' ? 'selected' : ''}>Cash</option>
                  ${getSortedBankOptionsHtml(selMode)}
                  <option value="Bank / UPI" ${selMode === 'Bank / UPI' ? 'selected' : ''}>Bank / UPI</option>
                  <option value="Cheque" ${selMode === 'Cheque' ? 'selected' : ''}>Cheque</option>
                </select>
              </div>
              <div>
                <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;">
                  <label class="m-web-label" style="margin:0;">Amount (₹) *</label>
                  <span id="mTxnAmountLockBadge" class="m-web-lock-badge" style="display:${txnFormState.amountLocked ? 'inline-flex' : 'none'};">Locked</span>
                </div>
                <input type="number" step="0.01" id="mTxnAmount" class="m-web-input" value="${txnFormState.amountLocked ? Number(preLinkedSum.toFixed(2)) : (seed ? toNum(seed.amount || seed.totalAmount || 0) : '')}" placeholder="0.00" ${txnFormState.amountLocked ? 'readonly style="background:#f1f5f9;color:#475569;cursor:not-allowed;"' : ''} onclick="if(this.readOnly)UbitMobile.toastLockedAmount()" required />
              </div>
            </div>
            ${txnType !== 'P2P Transfer' ? `
              <div id="mTxnUtrWrap" style="margin-top:10px;display:${isBankPaymentMode(selMode) ? 'block' : 'none'};">
                <label class="m-web-label">UTR NO</label>
                <input type="text" id="mTxnUtrNo" class="m-web-input" value="${esc(existing ? (existing.utrNo || existing.utr || existing.paymentRefNo || existing.referenceNo || '') : '')}" placeholder="" />
              </div>
            ` : ''}
            <div id="mTxnPaymentLinkContainer">${renderPaymentLinkingHtml()}</div>
          </div>
        ` : `
          ${txnType === 'Mobile POS' ? `
            <div class="m-web-section-card" style="background:#f8fafc;">
              <label class="m-web-label">Quick POS Item Scan / Tap-to-Add</label>
              <input type="text" id="mPosQuickSearch" class="m-web-input" placeholder="Search item by name, code, HSN to add..." oninput="UbitMobile.onPosQuickSearch(this.value)" />
              <div id="mPosQuickResults"></div>
            </div>
          ` : ''}

          <div class="m-web-section-card">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
              <span style="font-size:11px;font-weight:800;color:#0f172a;">TAX &amp; BILLING DETAILS</span>
              <div style="display:flex;gap:6px;align-items:center;">
                <select id="mTxnTaxMode" class="m-web-select" style="padding:4px 8px;font-size:11px;width:auto;" onchange="UbitMobile.onTxnTaxModeChange(this.value)">
                  <option value="exclusive" ${txnFormState.taxMode === 'exclusive' ? 'selected' : ''}>Tax Exclusive</option>
                  <option value="inclusive" ${txnFormState.taxMode === 'inclusive' ? 'selected' : ''}>Tax Inclusive</option>
                </select>
                <button type="button" class="m-web-mini-btn" onclick="UbitMobile.toggleTxnMoreDetails()">${txnFormState.showMoreDetails ? 'Hide Extra' : '+ More Fields'}</button>
              </div>
            </div>
            <div id="mTxnMoreDetailsBox" style="display:${txnFormState.showMoreDetails ? 'block' : 'none'};margin-top:10px;border-top:1px solid #e2e8f0;padding-top:10px;">
              <div class="m-web-grid-2" style="margin-bottom:8px;">
                <div>
                  <label class="m-web-label">Marketing Person</label>
                  <input type="text" id="mTxnMarketingStaff" class="m-web-input" value="${esc(seed ? (seed.marketingStaff || seed.marketingPerson || '') : '')}" placeholder="Staff name" />
                </div>
                <div>
                  <label class="m-web-label">E-Way Bill No</label>
                  <input type="text" id="mTxnEwayBill" class="m-web-input" maxlength="16" value="${esc(seed ? (seed.ewayBillNo || '') : '')}" placeholder="12-16 digits" />
                </div>
              </div>
              <div class="m-web-grid-2">
                <div>
                  <label class="m-web-label">PO / Ref No</label>
                  <input type="text" id="mTxnPoNo" class="m-web-input" value="${esc(seed ? (seed.poNumber || '') : '')}" placeholder="Optional PO No" />
                </div>
                <div>
                  <label class="m-web-label">Place of Supply</label>
                  <input type="text" id="mTxnPlaceSupply" class="m-web-input" value="${esc(seed ? (seed.placeOfSupply || '') : ((c.meta && c.meta.state) || c.state || ''))}" placeholder="State" />
                </div>
              </div>
              <div style="margin-top:8px;">
                <label class="m-web-label">Shipping Address</label>
                <input type="text" id="mTxnShipAddr" class="m-web-input" value="${esc(seed ? (seed.shippingAddress || '') : '')}" placeholder="Leave blank if same as billing address" />
              </div>
              ${['Sale Invoice', 'Sale Order', 'Delivery Challan', 'Credit Note', 'Sale Return'].includes(txnType) ? `
              <div style="margin-top:8px;">
                <label class="m-web-label">Vehicle No</label>
                <input type="text" id="mTxnVehicleNo" class="m-web-input" value="${esc(seed ? (seed.vehicleNo || seed.vehicleNumber || '') : '')}" placeholder="e.g. TN-30-AB-1234" />
              </div>` : ''}
            </div>
          </div>

          <div class="m-web-items-wrap">
            <div class="m-web-items-hdr">
              <span id="mTxnItemsCount" style="font-size:11px;font-weight:800;color:#0f172a;text-transform:uppercase;letter-spacing:0.04em;">Items (0 added)</span>
              <button type="button" class="m-web-add-row-btn" onclick="UbitMobile.addTxnRow()">+ Add Row</button>
            </div>
            <div id="mTxnItemsContainer">${renderTxnItemsRowsHtml()}</div>
          </div>

          <div class="m-web-section-card">
            ${(() => {
              const cfg = getAdditionalChargesConfig(state.company || {});
              const applies = doesAddChargeApplyToTxn(cfg, txnType);
              const enabledRows = applies ? cfg.rows.filter(r => r.enabled && String(r.title || '').trim()) : [];
              if (enabledRows.length > 0) {
                return `
                  <label class="m-web-label" style="margin-bottom:6px;display:block;">Additional Charges</label>
                  <div style="display:flex;flex-direction:column;gap:8px;margin-bottom:8px;" id="mTxnAddChargesList">
                    ${enabledRows.map(r => {
                      const val = txnFormState.additionalChargeValues && txnFormState.additionalChargeValues[r.id] ? txnFormState.additionalChargeValues[r.id] : '';
                      return `
                        <div style="display:grid;grid-template-columns:1fr 120px;gap:8px;align-items:center;">
                          <label style="font-size:12px;font-weight:600;color:#334155;">${esc(r.title)}</label>
                          <input type="number" step="0.01" min="0" data-add-chg-id="${esc(r.id)}" data-add-chg-title="${esc(r.title)}" class="m-web-input m-txn-add-chg-input" value="${val}" placeholder="" oninput="UbitMobile.updateTxnSummaryDom()" />
                        </div>
                      `;
                    }).join('')}
                  </div>
                `;
              }
              return `
                <label class="m-web-label" style="margin-bottom:6px;display:block;">Add Charges</label>
                <div class="m-web-grid-2" style="margin-bottom:8px;">
                  <div>
                    <input type="text" id="mTxnChargeType" list="mTxnChargeTypesList" class="m-web-input" value="${esc(txnFormState.chargeType || '')}" placeholder="" autocomplete="off" oninput="UbitMobile.updateTxnSummaryDom()" />
                    <datalist id="mTxnChargeTypesList">
                      ${((state.company && state.company.meta && Array.isArray(state.company.meta.additionalChargeCategories) ? state.company.meta.additionalChargeCategories.map(x => x && x.name).filter(Boolean) : [])
                        .concat(['Freight / Transport', 'Packing Charges', 'Loading & Unloading', 'Courier Charges', 'Delivery Charges', 'Handling Charges', 'Insurance']))
                        .filter((v, i, arr) => arr.indexOf(v) === i)
                        .map(n => `<option value="${esc(n)}"></option>`).join('')}
                    </datalist>
                  </div>
                  <div>
                    <input type="number" step="0.01" min="0" id="mTxnCharges" class="m-web-input" value="${txnFormState.additionalCharges || ''}" placeholder="" oninput="UbitMobile.updateTxnSummaryDom()" />
                  </div>
                </div>
              `;
            })()}
            <div>
              <label class="m-web-label">Bill Discount (₹)</label>
              <input type="number" step="0.01" min="0" id="mTxnBillDiscount" class="m-web-input" value="${txnFormState.billDiscount || ''}" placeholder="" oninput="UbitMobile.updateTxnSummaryDom()" />
            </div>
          </div>

          <div id="mTxnSummaryBox" class="m-web-summary-dark"></div>

          ${hasSettlement ? `
            <div class="m-web-section-card">
              <div class="m-web-grid-2">
                <div>
                  <label class="m-web-label">Payment Mode</label>
                  <select id="mTxnMode" class="m-web-select">
                    <option value="Cash" ${selMode === 'Cash' ? 'selected' : ''}>Cash</option>
                    ${getSortedBankOptionsHtml(selMode)}
                    <option value="Bank / UPI" ${selMode === 'Bank / UPI' ? 'selected' : ''}>Bank / UPI</option>
                    <option value="Cheque" ${selMode === 'Cheque' ? 'selected' : ''}>Cheque</option>
                    <option value="Credit" ${selMode === 'Credit' ? 'selected' : ''}>Credit</option>
                  </select>
                </div>
                <div>
                  <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;">
                    <label class="m-web-label" style="margin:0;">${isPurchaseLike ? 'Paid Amount (₹)' : 'Received (₹)'}</label>
                    <button type="button" onclick="UbitMobile.fillFullTxnPaid()" style="border:none;background:none;padding:0;font-size:10px;font-weight:800;color:#10263c;text-decoration:underline;cursor:pointer;">Full</button>
                  </div>
                  <input type="number" step="0.01" id="mTxnPaid" class="m-web-input" value="${seed ? toNum(seed.paidAmount ?? seed.receivedAmount ?? 0) : 0}" oninput="UbitMobile.updateTxnSummaryDom()" />
                </div>
              </div>
              <div style="display:flex;justify-content:space-between;margin-top:8px;font-size:11px;font-weight:700;color:#475569;">
                <span>Balance Due:</span>
                <span id="mTxnBalanceDue" style="color:#0f172a;">₹ 0.00</span>
              </div>
            </div>
          ` : ''}
        `}

        <div class="m-web-section-card">
          <label class="m-web-label">${(txnType === 'Payment-In' || txnType === 'Payment-Out') ? 'Notes' : 'Notes &amp; Terms'}</label>
          <textarea id="mTxnNotes" rows="2" class="m-web-input" placeholder="${(txnType === 'Payment-In' || txnType === 'Payment-Out') ? 'Optional notes...' : 'Optional remarks or terms...'}">${esc(seed ? (seed.notes || '') : '')}</textarea>
        </div>

        <div class="m-web-footer-bar">
          <button type="button" class="m-web-btn-cancel" onclick="UbitMobile.closeFullModal()">Cancel</button>
          <button type="submit" class="m-web-btn-save">${existing ? 'Update' : 'Save'} ${esc(txnType)}</button>
        </div>
      </form>
    `;

    const m = document.getElementById('mFullModal');
    const txnKey = 'txnForm:' + txnType + ':' + (existing ? existing.id : 'new');
    pushCurrentModalIfOpen(txnKey);
    state.activeModalMeta = { key: txnKey, restore: null };
    m.dataset.reportActive = '0';
    m.innerHTML = `
      <div class="m-full-header m-web-txn-header no-print">
        <button type="button" class="m-act-icon" onclick="UbitMobile.closeFullModal()" style="font-size:20px;color:#ffffff;background:transparent;border:none;box-shadow:none;" aria-label="Back">←</button>
        <div style="font-weight:700;font-size:13px;flex:1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;text-transform:uppercase;letter-spacing:0.03em;">
          ${esc(txnType)}
        </div>
        <button type="button" class="m-act-icon" onclick="UbitMobile.closeFullModal()" style="font-size:18px;color:#ffffff;background:transparent;border:none;box-shadow:none;" aria-label="Close">✕</button>
      </div>
      <div class="m-full-body">${bodyHtml}</div>
    `;
    m.classList.remove('hidden');
    try { window.history.pushState({ ubitMobileModal: true }, ''); } catch (e) {}
    if (!isPayment) {
      const cParty = (c.parties || []).find(p => p && p.id === txnFormState.partyId) || null;
      txnFormState.rows.forEach(r => computeTxnRow(r, cParty));
      const cont = document.getElementById('mTxnItemsContainer');
      if (cont) cont.innerHTML = renderTxnItemsRowsHtml();
      updateTxnSummaryDom();
    }
  }

  function isBankPaymentMode(mode) {
    const m = String(mode || '').trim().toLowerCase();
    return Boolean(m && m !== 'cash' && m !== 'cheque' && m !== 'credit');
  }

  function onTxnModeChange(val) {
    const wrap = document.getElementById('mTxnUtrWrap');
    if (wrap) wrap.style.display = isBankPaymentMode(val) ? 'block' : 'none';
  }

  function loadMoreHomeTxns() {
    state.homeTxnLimit = (state.homeTxnLimit || 80) + 120;
    renderCurrentTab();
  }

  function checkTxnDocNoDup(val) {
    const c = state.company || {};
    const meta = getTxnMeta(txnFormState.txnType);
    const warn = document.getElementById('mTxnDocDupWarn');
    if (warn) {
      warn.style.display = isDuplicateTxnDocNo(c, meta, val, txnFormState.editId) ? 'block' : 'none';
    }
  }

  function onTxnPartySearch(val) {
    txnFormState.partyQuery = val;
    const listEl = document.getElementById('mTxnPartyList');
    const c = state.company || {};
    const parties = (c.parties || []).filter(p => p && !p.isDeleted);
    const q = String(val || '').trim().toLowerCase();
    if (!listEl) return;
    if (!q) {
      listEl.style.display = 'none';
      listEl.innerHTML = '';
      return;
    }
    const filtered = parties.filter(p => {
      return String(p.name || '').toLowerCase().includes(q)
        || String(getPartyCode(p)).toLowerCase().includes(q)
        || String(p.phone || '').toLowerCase().includes(q)
        || String(p.gstin || '').toLowerCase().includes(q);
    }).slice(0, 40);
    listEl.style.display = 'block';
    listEl.innerHTML = filtered.length ? filtered.map(p => {
      const pc = getPartyCode(p);
      const bal = getPartyBalance(p);
      return `
        <button type="button" class="m-picker-opt" onclick="UbitMobile.onTxnPartyChange('${esc(p.id)}')">
          <div>
            ${pc ? `<span class="m-party-code-badge" style="margin-right:4px;">${esc(pc)}</span>` : ''}
            <strong>${esc(p.name)}</strong>
            ${p.phone ? `<div style="font-size:10px;color:#64748b;">${esc(p.phone)}</div>` : ''}
          </div>
          <span style="font-weight:700;font-size:11px;color:#0f172a;">${fmtMoney(Math.abs(bal))}</span>
        </button>
      `;
    }).join('') : `<div style="padding:12px;text-align:center;font-size:11px;color:#64748b;">No matching parties.</div>`;
  }

  function clearTxnParty() {
    txnFormState.partyId = '';
    txnFormState.partyQuery = '';
    txnFormState.linkedMap = {};
    txnFormState.amountLocked = false;
    const sec = document.getElementById('mTxnPartySection');
    if (sec) sec.innerHTML = renderTxnPartySectionHtml();
    const linkEl = document.getElementById('mTxnPaymentLinkContainer');
    if (linkEl) linkEl.innerHTML = renderPaymentLinkingHtml();
    syncPaymentAmountLock();
  }

  function onTxnPartyChange(partyId) {
    txnFormState.partyId = partyId || '';
    txnFormState.linkedMap = {};
    txnFormState.amountLocked = false;
    const sec = document.getElementById('mTxnPartySection');
    if (sec) sec.innerHTML = renderTxnPartySectionHtml();
    const linkEl = document.getElementById('mTxnPaymentLinkContainer');
    if (linkEl) linkEl.innerHTML = renderPaymentLinkingHtml();
    syncPaymentAmountLock();

    const c = state.company || {};
    const party = (c.parties || []).find(p => p && p.id === partyId) || null;
    if (party) {
      const psEl = document.getElementById('mTxnPlaceSupply');
      if (psEl && !psEl.value && party.state) psEl.value = party.state;
    }
    txnFormState.rows.forEach(r => computeTxnRow(r, party));
    const cont = document.getElementById('mTxnItemsContainer');
    if (cont) cont.innerHTML = renderTxnItemsRowsHtml();
    updateTxnSummaryDom();
  }

  function toastLockedAmount() {
    showToast('Reset linked invoices to edit payment amount');
  }

  function syncPaymentAmountLock() {
    const keys = Object.keys(txnFormState.linkedMap);
    txnFormState.amountLocked = keys.length > 0;
    const amtEl = document.getElementById('mTxnAmount');
    const badge = document.getElementById('mTxnAmountLockBadge');
    if (txnFormState.amountLocked && amtEl) {
      const sum = keys.reduce((s, k) => s + toNum(txnFormState.linkedMap[k]), 0);
      amtEl.value = Number(sum.toFixed(2));
      amtEl.readOnly = true;
      amtEl.style.background = '#f1f5f9';
      amtEl.style.color = '#475569';
      amtEl.style.cursor = 'not-allowed';
    } else if (amtEl) {
      amtEl.readOnly = false;
      amtEl.style.background = '';
      amtEl.style.color = '';
      amtEl.style.cursor = '';
    }
    if (badge) badge.style.display = txnFormState.amountLocked ? 'inline-flex' : 'none';
  }

  function toggleLinkBill(billId, checked, due) {
    if (checked) {
      txnFormState.linkedMap[billId] = Number(due.toFixed(2));
    } else {
      delete txnFormState.linkedMap[billId];
    }
    syncPaymentAmountLock();
    const linkEl = document.getElementById('mTxnPaymentLinkContainer');
    if (linkEl) linkEl.innerHTML = renderPaymentLinkingHtml();
  }

  function onLinkBillAmount(billId, val, maxDue) {
    const v = Math.max(0, Math.min(maxDue, toNum(val)));
    txnFormState.linkedMap[billId] = Number(v.toFixed(2));
    syncPaymentAmountLock();
  }

  function autoAllocatePaymentFifo() {
    const bills = getPendingPartyBillsForLinking(txnFormState.partyId, txnFormState.txnType);
    let rem = toNum(document.getElementById('mTxnAmount')?.value || 0);
    if (rem <= 0) {
      bills.forEach(b => { txnFormState.linkedMap[b.id] = Number(b.due.toFixed(2)); });
    } else {
      txnFormState.linkedMap = {};
      for (const b of bills) {
        if (rem <= 0) break;
        const take = Math.min(rem, b.due);
        if (take > 0) {
          txnFormState.linkedMap[b.id] = Number(take.toFixed(2));
          rem = Number((rem - take).toFixed(2));
        }
      }
    }
    syncPaymentAmountLock();
    const linkEl = document.getElementById('mTxnPaymentLinkContainer');
    if (linkEl) linkEl.innerHTML = renderPaymentLinkingHtml();
  }

  function resetPaymentAllocations() {
    txnFormState.linkedMap = {};
    syncPaymentAmountLock();
    const linkEl = document.getElementById('mTxnPaymentLinkContainer');
    if (linkEl) linkEl.innerHTML = renderPaymentLinkingHtml();
  }

  function toggleTxnMoreDetails() {
    txnFormState.showMoreDetails = !txnFormState.showMoreDetails;
    const box = document.getElementById('mTxnMoreDetailsBox');
    if (box) box.style.display = txnFormState.showMoreDetails ? 'block' : 'none';
  }

  function onTxnTaxModeChange(mode) {
    txnFormState.taxMode = mode === 'inclusive' ? 'inclusive' : 'exclusive';
    const c = state.company || {};
    const party = (c.parties || []).find(p => p && p.id === txnFormState.partyId) || null;
    txnFormState.rows.forEach(r => computeTxnRow(r, party));
    const cont = document.getElementById('mTxnItemsContainer');
    if (cont) cont.innerHTML = renderTxnItemsRowsHtml();
    updateTxnSummaryDom();
  }

  function openTxnItemPicker(rowIdx) {
    txnFormState.itemPickerRowIdx = rowIdx;
    txnFormState.itemPickerQuery = '';
    openSheet(`
      <div class="m-sheet-header">
        <h3>Select Item</h3>
        <button type="button" class="m-act-icon" onclick="UbitMobile.closeSheet()">✕</button>
      </div>
      <div style="display:flex;gap:6px;margin-bottom:8px;">
        <input type="text" id="mItemPickerSearch" class="m-web-input" placeholder="Search by name, code, HSN..." oninput="UbitMobile.onTxnItemPickerSearch(this.value)" autofocus />
        <button type="button" class="m-web-mini-btn primary" style="padding:9px 10px;white-space:nowrap;" onclick="UbitMobile.closeSheet();UbitMobile.openItemForm()">+ New</button>
      </div>
      <div id="mItemPickerList" class="m-picker-list" style="max-height:52vh;">${renderItemPickerOptionsHtml('')}</div>
    `);
  }

  function onTxnInlineItemSearch(rowIdx, val) {
    const drop = document.getElementById('mTxnItemDrop_' + rowIdx);
    if (!drop) return;
    const lq = String(val || '').trim().toLowerCase();
    if (!lq) {
      drop.innerHTML = '';
      drop.classList.add('hidden');
      return;
    }
    const c = state.company || {};
    const items = (c.items || []).filter(i => i && !i.isDeleted && i.status !== 'inactive' && i.isActive !== false && (
      String(i.name || '').toLowerCase().includes(lq)
      || String(i.code || i.itemCode || '').toLowerCase().includes(lq)
      || String(i.hsn || i.hsnCode || '').toLowerCase().includes(lq)
    )).slice(0, 20);
    const isPurchaseLike = txnFormState.txnType === 'Purchase' || txnFormState.txnType === 'Purchase Order' || txnFormState.txnType === 'Debit Note' || txnFormState.txnType === 'Purchase Return';
    if (!items.length) {
      drop.innerHTML = `<div style="padding:10px;text-align:center;font-size:11px;color:#64748b;">No matching items found. <button type="button" style="border:none;background:none;color:#0f172a;font-weight:700;text-decoration:underline;cursor:pointer;" onclick="UbitMobile.openItemForm()">+ New Item</button></div>`;
      drop.classList.remove('hidden');
      return;
    }
    drop.innerHTML = items.map(it => {
      const ic = it.code || it.itemCode || '';
      const stk = toNum(it.stock ?? it.stockQty ?? 0);
      const pr = isPurchaseLike ? toNum(it.purchasePrice || it.salePrice || 0) : toNum(it.salePrice || it.mrp || 0);
      return `
        <button type="button" class="m-txn-inline-opt" onmousedown="event.preventDefault()" onclick="UbitMobile.onTxnRowItemPick(${rowIdx}, '${esc(it.id)}')">
          <div style="min-width:0;">
            <div style="font-size:12px;font-weight:700;color:#0f172a;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${ic ? `[${esc(ic)}] ` : ''}${esc(it.name)}</div>
            <div style="font-size:10px;color:#64748b;">HSN: ${esc(it.hsn || it.hsnCode || '-')} • GST: ${toNum(it.gstRate ?? it.taxRate ?? 5)}% • Stk: ${stk} ${esc(it.unit || 'PCS')}</div>
          </div>
          <span style="font-weight:800;font-size:12px;color:#0f172a;white-space:nowrap;">${fmtMoney(pr)}</span>
        </button>
      `;
    }).join('');
    drop.classList.remove('hidden');
  }

  function renderItemPickerOptionsHtml(q) {
    const c = state.company || {};
    const items = (c.items || []).filter(i => i && !i.isDeleted && i.status !== 'inactive' && i.isActive !== false);
    const lq = String(q || '').trim().toLowerCase();
    if (!lq) return `<div style="padding:14px;text-align:center;font-size:12px;color:#64748b;">Type item name, code, or HSN to search.</div>`;
    const filtered = items.filter(it => {
      return String(it.name || '').toLowerCase().includes(lq)
        || String(it.code || it.itemCode || '').toLowerCase().includes(lq)
        || String(it.hsn || it.hsnCode || '').toLowerCase().includes(lq);
    }).slice(0, 60);
    const isPurchaseLike = txnFormState.txnType === 'Purchase' || txnFormState.txnType === 'Purchase Order' || txnFormState.txnType === 'Debit Note' || txnFormState.txnType === 'Purchase Return';
    if (!filtered.length) return `<div style="padding:14px;text-align:center;font-size:12px;color:#64748b;">No matching items found.</div>`;
    return filtered.map(it => {
      const ic = it.code || it.itemCode || '';
      const stk = toNum(it.stock ?? it.stockQty ?? 0);
      const pr = isPurchaseLike ? toNum(it.purchasePrice || it.salePrice || 0) : toNum(it.salePrice || it.mrp || 0);
      return `
        <button type="button" class="m-picker-opt" onclick="UbitMobile.onTxnRowItemPick(${txnFormState.itemPickerRowIdx}, '${esc(it.id)}');UbitMobile.closeSheet();">
          <div style="min-width:0;">
            <div style="font-weight:700;color:#0f172a;">${ic ? `[${esc(ic)}] ` : ''}${esc(it.name)}</div>
            <div style="font-size:10px;color:#64748b;">HSN: ${esc(it.hsn || it.hsnCode || '-')} • GST: ${toNum(it.gstRate ?? it.taxRate ?? 5)}% • Stk: ${stk} ${esc(it.unit || 'PCS')}</div>
          </div>
          <span style="font-weight:800;font-size:12px;color:#0f172a;white-space:nowrap;">${fmtMoney(pr)}</span>
        </button>
      `;
    }).join('');
  }

  function onTxnItemPickerSearch(val) {
    txnFormState.itemPickerQuery = val;
    const el = document.getElementById('mItemPickerList');
    if (el) el.innerHTML = renderItemPickerOptionsHtml(val);
  }

  function onPosQuickSearch(val) {
    const el = document.getElementById('mPosQuickResults');
    if (!el) return;
    const q = String(val || '').trim().toLowerCase();
    if (!q) { el.innerHTML = ''; return; }
    const c = state.company || {};
    const items = (c.items || []).filter(i => i && !i.isDeleted && i.status !== 'inactive' && i.isActive !== false && (
      String(i.name || '').toLowerCase().includes(q)
      || String(i.code || i.itemCode || '').toLowerCase().includes(q)
      || String(i.hsn || i.hsnCode || '').toLowerCase().includes(q)
    )).slice(0, 8);
    el.innerHTML = items.length ? `<div class="m-picker-list">${items.map(it => `
      <button type="button" class="m-picker-opt" onclick="UbitMobile.posQuickAddItem('${esc(it.id)}')">
        <span><strong>${esc(it.name)}</strong> <span style="font-size:10px;color:#64748b;">(Stk: ${toNum(it.stock ?? 0)})</span></span>
        <span style="font-weight:800;">+ ${esc(fmtMoney(it.salePrice || 0))}</span>
      </button>
    `).join('')}</div>` : '';
  }

  function posQuickAddItem(itemId) {
    const c = state.company || {};
    const party = (c.parties || []).find(p => p && p.id === txnFormState.partyId) || null;
    const existingRowIdx = txnFormState.rows.findIndex(r => r.itemId === itemId);
    if (existingRowIdx >= 0) {
      txnFormState.rows[existingRowIdx].qty = toNum(txnFormState.rows[existingRowIdx].qty) + 1;
      computeTxnRow(txnFormState.rows[existingRowIdx], party);
      const cont = document.getElementById('mTxnItemsContainer');
      if (cont) cont.innerHTML = renderTxnItemsRowsHtml();
      updateTxnSummaryDom();
    } else {
      let targetIdx = txnFormState.rows.findIndex(r => !r.itemId && !r.name && toNum(r.price) === 0);
      if (targetIdx < 0) {
        txnFormState.rows.push(blankTxnRow());
        targetIdx = txnFormState.rows.length - 1;
      }
      onTxnRowItemPick(targetIdx, itemId);
    }
    const qs = document.getElementById('mPosQuickSearch');
    const qr = document.getElementById('mPosQuickResults');
    if (qs) qs.value = '';
    if (qr) qr.innerHTML = '';
  }

  function openQuickPartyModal() {
    openSheet(`
      <div class="m-sheet-header"><h3>Quick Add Party</h3><button type="button" class="m-act-icon" onclick="UbitMobile.closeSheet()">✕</button></div>
      <form onsubmit="UbitMobile.submitQuickParty(event)">
        <label class="m-web-label">Party Name *</label>
        <input type="text" id="mQpName" class="m-web-input" required placeholder="" style="margin-bottom:8px;" />
        <div class="m-web-grid-2" style="margin-bottom:8px;">
          <div>
            <label class="m-web-label">Party Code</label>
            <input type="text" id="mQpCode" class="m-web-input" value="${esc(getNextPartyCode())}" placeholder="" />
          </div>
          <div>
            <label class="m-web-label">Phone</label>
            <input type="text" id="mQpPhone" class="m-web-input" placeholder="" />
          </div>
        </div>
        <div class="m-web-grid-2" style="margin-bottom:8px;">
          <div>
            <label class="m-web-label">GSTIN</label>
            <input type="text" id="mQpGstin" class="m-web-input" placeholder="" />
          </div>
          <div>
            <label class="m-web-label">Type</label>
            <select id="mQpType" class="m-web-select"><option value="Customer">Customer</option><option value="Supplier">Supplier</option></select>
          </div>
        </div>
        <label class="m-web-label">Address</label>
        <textarea id="mQpAddress" class="m-web-input" rows="2" placeholder="" style="margin-bottom:8px;resize:vertical;"></textarea>
        <label class="m-web-label">Shipping Address</label>
        <textarea id="mQpShippingAddress" class="m-web-input" rows="2" placeholder="" style="margin-bottom:12px;resize:vertical;"></textarea>
        <button type="submit" class="m-web-btn-save" style="width:100%;">Save &amp; Select Party</button>
      </form>
    `);
  }

  async function submitQuickParty(e) {
    e.preventDefault();
    const c = state.company;
    if (!c) return;
    if (!Array.isArray(c.parties)) c.parties = [];
    const name = document.getElementById('mQpName').value.trim();
    const code = document.getElementById('mQpCode').value.trim() || getNextPartyCode();
    const phone = document.getElementById('mQpPhone').value.trim();
    const gstin = document.getElementById('mQpGstin').value.trim();
    const type = document.getElementById('mQpType').value;
    const address = (document.getElementById('mQpAddress')?.value || '').trim();
    const shippingAddress = (document.getElementById('mQpShippingAddress')?.value || '').trim();
    const np = { id: 'pty_' + Date.now(), code, partyCode: code, name, phone, gstin, type, partyType: type, address, billingAddress: address, shippingAddress, openingBalance: 0, currentBalance: 0, balance: 0 };
    c.parties.unshift(np);
    closeSheet(true);
    onTxnPartyChange(np.id);
    await saveCompanyToCloud(`Added Party ${name}`);
  }

  function onTxnRowItemPick(idx, itemId) {
    const c = state.company || {};
    const party = (c.parties || []).find(p => p && p.id === txnFormState.partyId) || null;
    const it = (c.items || []).find(i => i && i.id === itemId);
    const r = txnFormState.rows[idx];
    if (!r) return;
    if (it) {
      const isPurchaseLike = txnFormState.txnType === 'Purchase' || txnFormState.txnType === 'Purchase Order' || txnFormState.txnType === 'Debit Note' || txnFormState.txnType === 'Purchase Return';
      const hasGstin = Boolean(c.meta && String(c.meta.gstin || '').trim()) || Boolean(c.gstin && String(c.gstin).trim());
      r.itemId = it.id;
      r.code = it.code || it.itemCode || '';
      r.name = it.name || '';
      r.hsn = it.hsn || it.hsnCode || '';
      r.mrp = toNum(it.mrp || it.salePrice || 0);
      r.unit = it.unit || 'PCS';
      r.price = isPurchaseLike ? toNum(it.purchasePrice || it.salePrice || 0) : toNum(it.salePrice || it.mrp || 0);
      r.gstRate = hasGstin ? Number(it.gstRate ?? it.taxRate ?? 5) : 0;
      r.batchNo = (Array.isArray(it.batches) && it.batches[0] && it.batches[0].batchNo) || '';
      if (!r.qty || toNum(r.qty) <= 0) r.qty = 1;
    } else {
      Object.assign(r, blankTxnRow());
    }
    computeTxnRow(r, party);
    const cont = document.getElementById('mTxnItemsContainer');
    if (cont) cont.innerHTML = renderTxnItemsRowsHtml();
    updateTxnSummaryDom();
  }

  function onTxnRowField(idx, field, val) {
    const c = state.company || {};
    const party = (c.parties || []).find(p => p && p.id === txnFormState.partyId) || null;
    const r = txnFormState.rows[idx];
    if (!r) return;
    r[field] = (field === 'hsn' || field === 'batchNo') ? val : (val === '' ? '' : Number(val));
    computeTxnRow(r, party);
    const cont = document.getElementById('mTxnItemsContainer');
    if (cont && field === 'gstRate') {
      cont.innerHTML = renderTxnItemsRowsHtml();
    } else {
      const taxVal = toNum(r.cgst) + toNum(r.sgst) + toNum(r.igst);
      const gst = toNum(r.gstRate);
      const finalPrice = txnFormState.taxMode === 'inclusive'
        ? toNum(r.price)
        : Number((toNum(r.price) * (1 + gst / 100)).toFixed(2));
      const fEl = document.getElementById(`mTxnRowFinal_${idx}`);
      if (fEl && document.activeElement !== fEl) fEl.value = finalPrice || '';
      const mEl = document.getElementById(`mTxnRowMeta_${idx}`);
      if (mEl) {
        mEl.innerHTML = `<div style="font-size:10px;color:#64748b;">Taxable: ${esc(fmtMoney(r.taxableAmount))} • GST: ${esc(fmtMoney(taxVal))}</div><div style="font-size:13px;font-weight:800;color:#0f172a;">Total: ${esc(fmtMoney(r.total))}</div>`;
      }
    }
    updateTxnSummaryDom();
  }

  function onTxnRowFinalPrice(idx, val) {
    const c = state.company || {};
    const party = (c.parties || []).find(p => p && p.id === txnFormState.partyId) || null;
    const r = txnFormState.rows[idx];
    if (!r) return;
    const fp = parseFloat(val) || 0;
    const gst = toNum(r.gstRate);
    r.price = (txnFormState.taxMode === 'inclusive' || gst <= 0) ? fp : Number((fp / (1 + gst / 100)).toFixed(2));
    computeTxnRow(r, party);
    const taxVal = toNum(r.cgst) + toNum(r.sgst) + toNum(r.igst);
    const mEl = document.getElementById(`mTxnRowMeta_${idx}`);
    if (mEl) {
      mEl.innerHTML = `<div style="font-size:10px;color:#64748b;">Taxable: ${esc(fmtMoney(r.taxableAmount))} • GST: ${esc(fmtMoney(taxVal))}</div><div style="font-size:13px;font-weight:800;color:#0f172a;">Total: ${esc(fmtMoney(r.total))}</div>`;
    }
    updateTxnSummaryDom();
  }

  function addTxnRow() {
    txnFormState.rows.push(blankTxnRow());
    const cont = document.getElementById('mTxnItemsContainer');
    if (cont) cont.innerHTML = renderTxnItemsRowsHtml();
  }

  function removeTxnRow(idx) {
    if (txnFormState.rows.length <= 1) return;
    txnFormState.rows.splice(idx, 1);
    const cont = document.getElementById('mTxnItemsContainer');
    if (cont) cont.innerHTML = renderTxnItemsRowsHtml();
    updateTxnSummaryDom();
  }

  function fillFullTxnPaid() {
    const valid = txnFormState.rows.filter(r => r.itemId || r.name || toNum(r.price) > 0);
    const rawTotal = Math.max(0, valid.reduce((s, r) => s + toNum(r.total), 0) + toNum(txnFormState.additionalCharges) - toNum(txnFormState.billDiscount));
    const grand = Math.round(rawTotal);
    const paidEl = document.getElementById('mTxnPaid');
    if (paidEl) paidEl.value = grand;
    updateTxnSummaryDom();
  }

  function applyTxnStockDelta(c, txnType, items, sign) {
    if (!Array.isArray(c.items) || !Array.isArray(items)) return;
    let stockMult = 0;
    let reservedMult = 0;
    if (txnType === 'Sale' || txnType === 'Sale Invoice' || txnType === 'Mobile POS' || txnType === 'Delivery Challan' || txnType === 'Debit Note' || txnType === 'Purchase Return') {
      stockMult = -1 * sign;
    } else if (txnType === 'Purchase' || txnType === 'Credit Note' || txnType === 'Sale Return') {
      stockMult = 1 * sign;
    } else if (txnType === 'Sale Order') {
      reservedMult = 1 * sign;
    }
    if (!stockMult && !reservedMult) return;
    items.forEach(row => {
      if (!row || !row.itemId) return;
      const it = c.items.find(x => x && x.id === row.itemId);
      if (!it || it.maintainStock === false) return;
      const qty = toNum(row.qty);
      if (stockMult) {
        const cur = toNum(it.stock ?? it.stockQty ?? 0);
        it.stock = Number((cur + qty * stockMult).toFixed(2));
        if (it.stockQty !== undefined) it.stockQty = it.stock;
      }
      if (reservedMult) {
        it.reservedQty = Math.max(0, Number((toNum(it.reservedQty) + qty * reservedMult).toFixed(2)));
      }
    });
  }

  function applyCashBankDelta(c, mode, amount, isInflow) {
    const amt = toNum(amount);
    if (!amt || !mode || mode === 'Credit') return;
    const sign = isInflow ? 1 : -1;
    if (String(mode).toLowerCase() === 'cash') {
      c.cashBalance = Number((toNum((c.cashInHand && c.cashInHand.balance) ?? c.cashBalance ?? 0) + amt * sign).toFixed(2));
      if (c.cashInHand && typeof c.cashInHand === 'object') c.cashInHand.balance = c.cashBalance;
    } else if (Array.isArray(c.bankAccounts)) {
      const b = c.bankAccounts.find(x => x && !x.isDeleted && (x.bankName === mode || x.accountName === mode || x.name === mode));
      if (b) {
        b.balance = Number((toNum(b.balance ?? b.openingBalance ?? 0) + amt * sign).toFixed(2));
      }
    }
  }

  function applyPaymentBillAllocations(c, txnType, linkedInvoices, sign) {
    if (!Array.isArray(linkedInvoices) || !linkedInvoices.length) return;
    const isIn = txnType === 'Payment-In';
    const pool = isIn ? [].concat(c.sales || [], c.transactions || []) : (c.purchases || []);
    linkedInvoices.forEach(li => {
      const bill = pool.find(b => b && b.id === li.invoiceId);
      if (!bill) return;
      const tot = toNum(bill.grandTotal ?? bill.totalAmount ?? bill.amount ?? 0);
      const prevPaid = toNum(bill.paidAmount ?? bill.receivedAmount ?? 0);
      const nextPaid = Math.max(0, Number((prevPaid + toNum(li.amount) * sign).toFixed(2)));
      bill.paidAmount = nextPaid;
      bill.receivedAmount = nextPaid;
      bill.balanceDue = Math.max(0, Number((tot - nextPaid).toFixed(2)));
      bill.status = bill.balanceDue <= 0.01 ? 'Paid' : (nextPaid > 0 ? 'Partial' : 'Unpaid');
    });
  }

  async function submitTxnForm(e, txnType) {
    e.preventDefault();
    const c = state.company;
    if (!c) return;
    const meta = getTxnMeta(txnType);
    const isDebitNote = txnType === 'Debit Note' || txnType === 'Purchase Return';
    const isPurchaseManual = txnType === 'Purchase';
    const rawDocNo = (document.getElementById('mTxnDocNo')?.value || '').trim();
    if (!rawDocNo && isPurchaseManual) {
      showToast('Please enter Supplier Bill No');
      return;
    }
    if (!rawDocNo && isDebitNote) {
      showToast('Please enter Return No (Supplier Debit Note No)');
      return;
    }
    const docNo = rawDocNo || nextTxnDocNumber(c, meta);
    const refBillNo = isDebitNote ? (document.getElementById('mTxnRefBillNo')?.value || '').trim() : '';
    if (isDuplicateTxnDocNo(c, meta, docNo, txnFormState.editId)) {
      showToast(`Document number ${docNo} already exists!`);
      return;
    }

    const date = document.getElementById('mTxnDate').value;
    const dueDate = document.getElementById('mTxnDueDate')?.value || date;
    const notes = (document.getElementById('mTxnNotes')?.value || '').trim();
    const targetKey = txnFormState.editId ? txnFormState.editSourceKey : meta.key;
    if (!Array.isArray(c[targetKey])) c[targetKey] = [];

    const isPayment = txnType === 'Payment-In' || txnType === 'Payment-Out' || txnType === 'Expenses' || txnType === 'P2P Transfer';
    const isPurchaseLike = txnType === 'Purchase' || txnType === 'Purchase Order' || txnType === 'Debit Note' || txnType === 'Purchase Return';
    const hasSettlement = !isPayment && txnType !== 'Sale Order' && txnType !== 'Purchase Order' && txnType !== 'Estimate' && txnType !== 'Estimate/Quotation' && txnType !== 'Delivery Challan' && txnType !== 'Proforma Invoice';

    let partyName = '';
    let partyId = '';
    let partyObj = null;
    if (txnType === 'Expenses' || txnType === 'P2P Transfer') {
      partyName = (document.getElementById('mTxnPartyName')?.value || '').trim();
    } else {
      partyId = txnFormState.partyId || '';
      if (!partyId && txnType !== 'Mobile POS') {
        showToast('Please select a party');
        return;
      }
      partyObj = (c.parties || []).find(x => x && x.id === partyId) || null;
      partyName = partyObj ? partyObj.name : 'Walk-in Customer';
    }

    let existingRec = null;
    if (txnFormState.editId) {
      existingRec = c[targetKey].find(x => x && x.id === txnFormState.editId) || null;
      if (existingRec) {
        if (Array.isArray(existingRec.items)) applyTxnStockDelta(c, txnType, existingRec.items, -1);
        if (Array.isArray(existingRec.linkedInvoices)) applyPaymentBillAllocations(c, txnType, existingRec.linkedInvoices, -1);
        const oldCash = toNum(existingRec.paidAmount ?? existingRec.receivedAmount ?? existingRec.amount ?? 0);
        const oldInflow = txnType === 'Sale' || txnType === 'Sale Invoice' || txnType === 'Mobile POS' || txnType === 'Payment-In' || txnType === 'Debit Note' || txnType === 'Purchase Return';
        applyCashBankDelta(c, existingRec.paymentMode, oldCash, !oldInflow);
      }
    }

    const rec = Object.assign({}, existingRec || {}, {
      id: existingRec ? existingRec.id : ('mob_' + Date.now()),
      date,
      dueDate,
      createdAt: existingRec ? existingRec.createdAt : new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      createdBy: (existingRec && existingRec.createdBy) || (state.user ? state.user.username : 'Mobile'),
      updatedBy: state.user ? state.user.username : 'Mobile',
      partyId,
      partyName,
      partyGstin: (partyObj && partyObj.gstin) || '',
      partyPhone: (partyObj && partyObj.phone) || '',
      partyAddress: (partyObj && (partyObj.billingAddress || partyObj.address)) || '',
      [meta.numField]: docNo,
      invoiceNumber: docNo,
      number: docNo,
      notes
    });

    if (isPayment) {
      const amt = toNum(document.getElementById('mTxnAmount')?.value || 0);
      if (amt <= 0) {
        showToast('Enter a valid amount');
        return;
      }
      const mode = document.getElementById('mTxnMode')?.value || 'Cash';
      const utrNo = (txnType !== 'P2P Transfer' && isBankPaymentMode(mode))
        ? (document.getElementById('mTxnUtrNo')?.value || '').trim()
        : '';
      rec.amount = amt;
      rec.totalAmount = amt;
      rec.grandTotal = amt;
      rec.paidAmount = amt;
      rec.receivedAmount = amt;
      rec.balanceDue = 0;
      rec.paymentMode = mode;
      if (txnType !== 'P2P Transfer') {
        rec.utrNo = utrNo;
        rec.paymentRefNo = utrNo;
        rec.referenceNo = utrNo;
      }

      if (txnType === 'Expenses') {
        rec.category = partyName;
        rec.payee = (document.getElementById('mTxnExpensePayee')?.value || '').trim();
        rec.status = 'PAID';
        applyCashBankDelta(c, mode, amt, false);
      } else if (txnType === 'P2P Transfer') {
        const pKind = document.getElementById('mTxnP2pKind')?.value || 'party';
        rec.transferKind = pKind;
        rec.status = 'COMPLETED';
        if (pKind === 'party') {
          const fromPid = document.getElementById('mTxnFromParty')?.value || '';
          const toPid = document.getElementById('mTxnToParty')?.value || '';
          if (!fromPid || !toPid) {
            showToast('Select both From Party and To Party');
            return;
          }
          if (fromPid === toPid) {
            showToast('From Party and To Party must be different');
            return;
          }
          const fp = (c.parties || []).find(x => x && x.id === fromPid);
          const tp = (c.parties || []).find(x => x && x.id === toPid);
          if (!fp || !tp) {
            showToast('Selected party not found');
            return;
          }
          // Revert old transfer balances if editing
          if (existingRec && existingRec.transferKind === 'party' && existingRec.fromPartyId && existingRec.toPartyId) {
            const oldFp = (c.parties || []).find(x => x && x.id === existingRec.fromPartyId);
            const oldTp = (c.parties || []).find(x => x && x.id === existingRec.toPartyId);
            const oldAmt = toNum(existingRec.amount || existingRec.totalAmount || 0);
            if (oldFp) {
              const nb = Number((toNum(oldFp.currentBalance ?? oldFp.balance ?? oldFp.openingBalance ?? 0) + oldAmt).toFixed(2));
              oldFp.currentBalance = nb; oldFp.balance = nb;
            }
            if (oldTp) {
              const nb = Number((toNum(oldTp.currentBalance ?? oldTp.balance ?? oldTp.openingBalance ?? 0) - oldAmt).toFixed(2));
              oldTp.currentBalance = nb; oldTp.balance = nb;
            }
          }
          const fNew = Number((toNum(fp.currentBalance ?? fp.balance ?? fp.openingBalance ?? 0) - amt).toFixed(2));
          const tNew = Number((toNum(tp.currentBalance ?? tp.balance ?? tp.openingBalance ?? 0) + amt).toFixed(2));
          fp.currentBalance = fNew; fp.balance = fNew;
          tp.currentBalance = tNew; tp.balance = tNew;
          rec.fromPartyId = fromPid;
          rec.fromPartyName = fp.name || '';
          rec.toPartyId = toPid;
          rec.toPartyName = tp.name || '';
          rec.partyId = fromPid;
          rec.partyName = `${fp.name || 'Party'} → ${tp.name || 'Party'}`;
          rec.reason = partyName;
          rec.paymentMode = 'Party Transfer';
        } else {
          rec.fromAccount = document.getElementById('mTxnFromAccount')?.value || 'Cash In-Hand';
          rec.toAccount = document.getElementById('mTxnToAccount')?.value || 'Cash In-Hand';
          applyCashBankDelta(c, rec.fromAccount === 'Cash In-Hand' ? 'Cash' : rec.fromAccount, amt, false);
          applyCashBankDelta(c, rec.toAccount === 'Cash In-Hand' ? 'Cash' : rec.toAccount, amt, true);
        }
      } else {
        const linkedInvoices = Object.keys(txnFormState.linkedMap)
          .filter(bid => toNum(txnFormState.linkedMap[bid]) > 0)
          .map(bid => ({ invoiceId: bid, amount: toNum(txnFormState.linkedMap[bid]) }));
        const allocatedSum = linkedInvoices.reduce((s, x) => s + x.amount, 0);
        rec.linkedInvoices = linkedInvoices;
        rec.unusedAmount = Math.max(0, Number((amt - allocatedSum).toFixed(2)));
        rec.status = allocatedSum >= amt - 0.01 ? 'USED' : (allocatedSum > 0 ? 'PARTIAL' : 'UNUSED');
        applyPaymentBillAllocations(c, txnType, linkedInvoices, 1);
        applyCashBankDelta(c, mode, amt, txnType === 'Payment-In');
      }
    } else {
      const validRows = txnFormState.rows.filter(r => r.itemId || r.name || toNum(r.price) > 0);
      if (validRows.length === 0) {
        showToast('Please select at least one item');
        return;
      }
      validRows.forEach(r => computeTxnRow(r, partyObj));
      const sub = Number(validRows.reduce((s, r) => s + toNum(r.taxableAmount), 0).toFixed(2));
      const cgst = Number(validRows.reduce((s, r) => s + toNum(r.cgst), 0).toFixed(2));
      const sgst = Number(validRows.reduce((s, r) => s + toNum(r.sgst), 0).toFixed(2));
      const igst = Number(validRows.reduce((s, r) => s + toNum(r.igst), 0).toFixed(2));
      const activeAddCharges = collectActiveAdditionalChargesFromForm();
      const charges = activeAddCharges.hasConfigured ? activeAddCharges.total : toNum(document.getElementById('mTxnCharges')?.value || 0);
      const disc = toNum(document.getElementById('mTxnBillDiscount')?.value || 0);
      const rawTotal = Math.max(0, sub + cgst + sgst + igst + charges - disc);
      const grand = Math.round(rawTotal);
      const roundOff = Number((grand - rawTotal).toFixed(2));
      const paid = hasSettlement ? toNum(document.getElementById('mTxnPaid')?.value || 0) : 0;
      const mode = document.getElementById('mTxnMode')?.value || 'Credit';
      const balDue = hasSettlement ? Math.max(0, grand - paid) : grand;

      rec.items = validRows.map(r => Object.assign({}, r));
      rec.taxMode = txnFormState.taxMode;
      rec.subTotal = sub;
      rec.subtotal = sub;
      rec.cgstTotal = cgst;
      rec.sgstTotal = sgst;
      rec.igstTotal = igst;
      rec.taxAmount = Number((cgst + sgst + igst).toFixed(2));
      rec.charges = charges;
      rec.additionalCharges = charges;
      if (activeAddCharges.hasConfigured) {
        rec.additionalChargesList = activeAddCharges.enteredRows;
        rec.chargeType = activeAddCharges.enteredRows.map(x => x.title).join(', ');
      } else {
        const legacyType = String(document.getElementById('mTxnChargeType')?.value || '').trim();
        rec.chargeType = charges > 0 ? legacyType : '';
        rec.additionalChargesList = charges > 0 ? [{ title: legacyType || 'Additional Charges', amount: charges }] : [];
      }
      rec.discount = disc;
      rec.roundOff = roundOff;
      rec.grandTotal = grand;
      rec.totalAmount = grand;
      rec.paidAmount = paid;
      rec.receivedAmount = paid;
      rec.balanceDue = balDue;
      rec.paymentMode = mode;
      rec.marketingStaff = (document.getElementById('mTxnMarketingStaff')?.value || '').trim();
      rec.ewayBillNo = (document.getElementById('mTxnEwayBill')?.value || '').trim();
      const vehEl = document.getElementById('mTxnVehicleNo');
      if (vehEl) rec.vehicleNo = vehEl.value.trim();
      rec.poNumber = (document.getElementById('mTxnPoNo')?.value || '').trim();
      rec.placeOfSupply = (document.getElementById('mTxnPlaceSupply')?.value || '').trim();
      rec.shippingAddress = (document.getElementById('mTxnShipAddr')?.value || '').trim();
      if (isDebitNote) {
        rec.originalBillNo = refBillNo;
        rec.refNo = refBillNo;
      }
      rec.status = txnType === 'Sale Order' || txnType === 'Purchase Order' ? 'Open' : txnType === 'Delivery Challan' ? 'Dispatched' : (balDue <= 0 ? 'Paid' : paid > 0 ? 'Partial' : 'Unpaid');

      applyTxnStockDelta(c, txnType, rec.items, 1);
      if (hasSettlement && paid > 0) {
        applyCashBankDelta(c, mode, paid, !isPurchaseLike);
      }
    }

    if (!existingRec) c[targetKey].unshift(rec);

    await saveCompanyToCloud(`${existingRec ? 'Updated' : 'Created'} ${txnType} ${docNo}`);
    closeFullModal();
    showToast(`${txnType} ${docNo} ${existingRec ? 'updated' : 'saved'} & synced`);
    const _ntSaved = _normMobTxnType(txnType);
    const _alwaysPreview = _ntSaved === 'sale' || _ntSaved === 'sale order' || _ntSaved === 'payment-in';
    if (rec && rec.id && (!existingRec || _alwaysPreview)) {
      setTimeout(() => { try { previewTxn(rec.id, txnType); } catch (_e) { console.error('[UBIT Mobile Preview]', _e); } }, 120);
    }
  }

  function openPartyForm(partyId) {
    const p = partyId ? ((state.company && state.company.parties) || []).find(x => x.id === partyId) : null;
    openFullModal(p ? 'Edit Party' : 'Add New Party', `
      <form onsubmit="UbitMobile.submitPartyForm(event, '${esc(partyId || '')}')">
        <div class="m-card">
          <label class="m-label">Party / Shop Code</label>
          <input type="text" id="mPartyCode" class="m-input" value="${esc(p ? getPartyCode(p) : getNextPartyCode())}" placeholder="" />
          <label class="m-label">Party Name *</label>
          <input type="text" id="mPartyName" class="m-input" value="${esc(p ? p.name : '')}" required />
          <label class="m-label">Phone</label>
          <input type="text" id="mPartyPhone" class="m-input" value="${esc(p ? p.phone || '' : '')}" />
          <label class="m-label">GSTIN</label>
          <input type="text" id="mPartyGstin" class="m-input" value="${esc(p ? p.gstin || '' : '')}" />
          <label class="m-label">Type</label>
          <select id="mPartyType" class="m-select">
            <option value="Customer" ${!p || (p.partyType || p.type) === 'Customer' ? 'selected' : ''}>Customer</option>
            <option value="Supplier" ${p && (p.partyType || p.type) === 'Supplier' ? 'selected' : ''}>Supplier</option>
          </select>
          <label class="m-label">Address (Billing Address)</label>
          <textarea id="mPartyAddr" rows="2" class="m-input" placeholder="Enter billing address">${esc(p ? (p.billingAddress || p.address || '') : '')}</textarea>
          <label class="m-label">Shipping Address</label>
          <textarea id="mPartyShipAddr" rows="2" class="m-input" placeholder="Leave blank if same as billing address">${esc(p ? (p.shippingAddress || '') : '')}</textarea>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
            <div>
              <label class="m-label">Opening Balance (₹)</label>
              <input type="number" step="0.01" id="mPartyBal" class="m-input" value="${Number(p ? p.openingBalance || 0 : 0)}" />
            </div>
            <div>
              <label class="m-label">Credit Limit (₹)</label>
              <input type="number" step="0.01" min="0" id="mPartyCreditLimit" class="m-input" value="${Number(p ? p.creditLimit || 0 : 0)}" placeholder="0" />
            </div>
          </div>
        </div>
        <button type="submit" class="btn-login-submit">Save Party</button>
      </form>
    `);
  }

  async function submitPartyForm(e, partyId) {
    e.preventDefault();
    const c = state.company;
    if (!Array.isArray(c.parties)) c.parties = [];
    const code = (document.getElementById('mPartyCode')?.value || '').trim() || (!partyId ? getNextPartyCode() : '');
    const name = document.getElementById('mPartyName').value.trim();
    const phone = document.getElementById('mPartyPhone').value.trim();
    const gstin = document.getElementById('mPartyGstin').value.trim();
    const type = document.getElementById('mPartyType').value;
    const address = (document.getElementById('mPartyAddr')?.value || '').trim();
    const shippingAddress = (document.getElementById('mPartyShipAddr')?.value || '').trim();
    const bal = Number(document.getElementById('mPartyBal').value || 0);
    const creditLimit = Number(document.getElementById('mPartyCreditLimit')?.value || 0);
    if (partyId) {
      const p = c.parties.find(x => x.id === partyId);
      if (p) Object.assign(p, { code, partyCode: code, name, phone, gstin, type, partyType: type, address, billingAddress: address, shippingAddress, openingBalance: bal, creditLimit });
    } else {
      c.parties.unshift({ id: 'pty_' + Date.now(), code, partyCode: code, name, phone, gstin, type, partyType: type, address, billingAddress: address, shippingAddress, openingBalance: bal, currentBalance: bal, balance: bal, creditLimit });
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

  function amountToWordsIndian(num) {
    const n = Math.round(Math.abs(toNum(num)));
    if (n === 0) return 'Zero Rupees Only';
    const ones = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten',
      'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
    const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
    const twoDigits = (x) => x < 20 ? ones[x] : (tens[Math.floor(x / 10)] + (x % 10 ? ' ' + ones[x % 10] : ''));
    const threeDigits = (x) => (x >= 100 ? ones[Math.floor(x / 100)] + ' Hundred' + (x % 100 ? ' ' : '') : '') + (x % 100 ? twoDigits(x % 100) : '');
    let res = '';
    const crore = Math.floor(n / 10000000);
    const lakh = Math.floor((n % 10000000) / 100000);
    const thousand = Math.floor((n % 100000) / 1000);
    const rest = n % 1000;
    if (crore) res += twoDigits(crore) + ' Crore ';
    if (lakh) res += twoDigits(lakh) + ' Lakh ';
    if (thousand) res += twoDigits(thousand) + ' Thousand ';
    if (rest) res += threeDigits(rest);
    return res.trim() + ' Rupees Only';
  }

  function getDocTitleForType(type) {
    const map = {
      'Sale': 'TAX INVOICE',
      'Sale Invoice': 'TAX INVOICE',
      'Mobile POS': 'POS TAX INVOICE',
      'Sale Order': 'SALE ORDER',
      'Estimate': 'ESTIMATE / QUOTATION',
      'Estimate/Quotation': 'ESTIMATE / QUOTATION',
      'Proforma Invoice': 'PROFORMA INVOICE',
      'Delivery Challan': 'DELIVERY CHALLAN',
      'Credit Note': 'CREDIT NOTE (SALE RETURN)',
      'Sale Return': 'CREDIT NOTE (SALE RETURN)',
      'Purchase': 'PURCHASE BILL',
      'Purchase Order': 'PURCHASE ORDER',
      'Debit Note': 'DEBIT NOTE (PURCHASE RETURN)',
      'Purchase Return': 'DEBIT NOTE (PURCHASE RETURN)',
      'Payment-In': 'PAYMENT-IN RECEIPT',
      'Payment-Out': 'PAYMENT-OUT VOUCHER',
      'Expenses': 'EXPENSE VOUCHER',
      'P2P Transfer': 'P2P TRANSFER VOUCHER'
    };
    return map[type] || String(type || 'DOCUMENT').toUpperCase();
  }

  function pdfSafeStr(s) {
    return String(s || '')
      .replace(/₹/g, 'Rs. ')
      .replace(/[^\x20-\x7E]/g, ' ')
      .replace(/\\/g, '\\\\')
      .replace(/\(/g, '\\(')
      .replace(/\)/g, '\\)')
      .trim();
  }

  function buildTransactionPdf(t, type) {
    const c = state.company || {};
    const compMeta = c.meta || c;
    const compName = c.name || c.businessName || compMeta.name || 'UBIT Pro ERP';
    const compAddr = c.address || compMeta.address || '';
    const compPhone = c.phone || compMeta.phone || '';
    const compEmail = c.email || compMeta.email || '';
    const compGstin = c.gstin || compMeta.gstin || '';
    const docNo = String(t.invoiceNo || t.billNo || t.orderNo || t.quotationNo || t.challanNo || t.receiptNo || t.voucherNo || t.noteNo || t.invoiceNumber || t.number || t.id || 'DOC');
    const docDate = fmtDate(t.date || t.createdAt);
    const dueDate = t.dueDate ? fmtDate(t.dueDate) : '';
    const docTitle = getDocTitleForType(type);
    const items = Array.isArray(t.items) ? t.items : [];
    const grandTotal = toNum(t.grandTotal ?? t.totalAmount ?? t.amount ?? 0);
    const paidAmt = toNum(t.paidAmount ?? t.receivedAmount ?? 0);
    const balDue = Math.max(0, t.balanceDue !== undefined ? toNum(t.balanceDue) : (grandTotal - paidAmt));
    const bank = (c.bankAccounts || []).find(b => b && !b.isDeleted) || null;
    const isPurchaseOrDebit = type === 'Purchase' || type === 'Debit Note' || type === 'Purchase Return';

    const ops = [];
    const txt = (font, size, x, y, str, rgb) => {
      const col = rgb || '0.06 0.09 0.16';
      ops.push(`BT /${font} ${size} Tf ${col} rg 1 0 0 1 ${x.toFixed(2)} ${y.toFixed(2)} Tm (${pdfSafeStr(str)}) Tj ET`);
    };
    const rightTxt = (font, size, rightX, y, str, rgb) => {
      const clean = pdfSafeStr(str);
      const approxW = clean.length * size * 0.50;
      txt(font, size, Math.max(36, rightX - approxW), y, clean, rgb);
    };
    const rectFill = (x, y, w, h, rgb) => {
      ops.push(`${rgb} rg ${x.toFixed(2)} ${y.toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re f`);
    };
    const rectStroke = (x, y, w, h, rgb, lw) => {
      ops.push(`${lw || 0.7} w ${rgb || '0.80 0.84 0.88'} RG ${x.toFixed(2)} ${y.toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re S`);
    };
    const lineH = (x1, x2, y, rgb, lw) => {
      ops.push(`${lw || 0.7} w ${rgb || '0.80 0.84 0.88'} RG ${x1.toFixed(2)} ${y.toFixed(2)} m ${x2.toFixed(2)} ${y.toFixed(2)} l S`);
    };

    // A4 page: 595.28 x 841.89
    rectStroke(28, 28, 539.28, 785.89, '0.06 0.15 0.24', 1.2);
    rectFill(28, 788, 539.28, 25.89, '0.06 0.15 0.24');
    txt('F2', 11, 40, 797, docTitle, '1 1 1');
    rightTxt('F2', 8.5, 555, 797, 'ORIGINAL FOR RECIPIENT', '0.88 0.92 0.97');

    // Company Header
    let y = 768;
    txt('F2', 15, 40, y, compName, '0.06 0.09 0.16');
    y -= 14;
    if (compAddr) { txt('F1', 8.5, 40, y, compAddr.slice(0, 88), '0.28 0.33 0.41'); y -= 12; }
    const compLine2 = [compGstin ? 'GSTIN: ' + compGstin : '', compPhone ? 'Ph: ' + compPhone : '', compEmail ? 'Email: ' + compEmail : ''].filter(Boolean).join('  |  ');
    if (compLine2) { txt('F1', 8.5, 40, y, compLine2, '0.28 0.33 0.41'); y -= 12; }
    y -= 4;
    lineH(36, 559, y, '0.06 0.15 0.24', 1.2);
    y -= 16;

    // Party & Document Info Boxes
    rectFill(36, y - 58, 278, 66, '0.97 0.98 0.99');
    rectStroke(36, y - 58, 278, 66, '0.82 0.85 0.90', 0.6);
    rectFill(322, y - 58, 237, 66, '0.97 0.98 0.99');
    rectStroke(322, y - 58, 237, 66, '0.82 0.85 0.90', 0.6);

    txt('F2', 8, 44, y - 4, 'PARTY / BILLED TO', '0.39 0.45 0.55');
    txt('F2', 10, 44, y - 18, t.partyName || t.category || 'Walk-in', '0.06 0.09 0.16');
    if (t.partyAddress) txt('F1', 8, 44, y - 31, String(t.partyAddress).slice(0, 52), '0.28 0.33 0.41');
    const pMeta = [t.partyGstin ? 'GSTIN: ' + t.partyGstin : '', t.partyPhone ? 'Ph: ' + t.partyPhone : ''].filter(Boolean).join(' | ');
    if (pMeta) txt('F1', 8, 44, y - 43, pMeta, '0.28 0.33 0.41');

    txt('F2', 8, 330, y - 4, 'DOCUMENT DETAILS', '0.39 0.45 0.55');
    txt('F1', 8.5, 330, y - 18, 'Doc No: ' + docNo, '0.06 0.09 0.16');
    txt('F1', 8.5, 330, y - 31, 'Date: ' + docDate + (dueDate ? '   |   Due: ' + dueDate : ''), '0.06 0.09 0.16');
    txt('F1', 8.5, 330, y - 44, 'Mode: ' + (t.paymentMode || 'Cash') + (t.marketingStaff ? '  |  Staff: ' + t.marketingStaff : ''), '0.06 0.09 0.16');
    y -= 74;

    if (items.length > 0) {
      // Table Header
      rectFill(36, y - 14, 523, 20, '0.06 0.15 0.24');
      txt('F2', 8, 42, y - 7, '#', '1 1 1');
      txt('F2', 8, 62, y - 7, 'ITEM & DESCRIPTION', '1 1 1');
      txt('F2', 8, 265, y - 7, 'HSN', '1 1 1');
      rightTxt('F2', 8, 345, y - 7, 'QTY', '1 1 1');
      rightTxt('F2', 8, 415, y - 7, 'RATE', '1 1 1');
      rightTxt('F2', 8, 465, y - 7, 'GST%', '1 1 1');
      rightTxt('F2', 8, 551, y - 7, 'AMOUNT', '1 1 1');
      y -= 24;

      const maxRows = Math.min(items.length, 20);
      for (let i = 0; i < maxRows; i++) {
        const it = items[i];
        if (i % 2 === 1) rectFill(36, y - 5, 523, 17, '0.98 0.99 1.0');
        txt('F1', 8.5, 42, y, String(i + 1), '0.28 0.33 0.41');
        txt('F2', 8.5, 62, y, String(it.name || 'Item').slice(0, 38), '0.06 0.09 0.16');
        txt('F1', 8, 265, y, String(it.hsn || '-').slice(0, 10), '0.28 0.33 0.41');
        rightTxt('F1', 8.5, 345, y, `${toNum(it.qty)} ${it.unit || ''}`.trim(), '0.06 0.09 0.16');
        rightTxt('F1', 8.5, 415, y, toNum(it.price ?? it.rate).toFixed(2), '0.06 0.09 0.16');
        rightTxt('F1', 8.5, 465, y, `${toNum(it.gstRate)}%`, '0.06 0.09 0.16');
        rightTxt('F2', 8.5, 551, y, toNum(it.total ?? it.amount ?? (toNum(it.qty) * toNum(it.price ?? it.rate))).toFixed(2), '0.06 0.09 0.16');
        lineH(36, 559, y - 5, '0.90 0.92 0.95', 0.5);
        y -= 18;
      }
      if (items.length > maxRows) {
        txt('F1', 8, 62, y, `... and ${items.length - maxRows} more item(s)`, '0.39 0.45 0.55');
        y -= 16;
      }
    } else {
      // Payment / Expense / P2P summary box
      rectFill(36, y - 48, 523, 56, '0.97 0.98 0.99');
      rectStroke(36, y - 48, 523, 56, '0.82 0.85 0.90', 0.6);
      txt('F2', 9, 46, y - 10, `${type} Amount: Rs. ${grandTotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}`, '0.06 0.09 0.16');
      if (t.fromAccount || t.toAccount) {
        txt('F1', 8.5, 46, y - 26, `From: ${t.fromAccount || '-'}   ->   To: ${t.toAccount || '-'}`, '0.28 0.33 0.41');
      } else if (t.payee) {
        txt('F1', 8.5, 46, y - 26, `Payee: ${t.payee}`, '0.28 0.33 0.41');
      } else if (Array.isArray(t.linkedInvoices) && t.linkedInvoices.length) {
        txt('F1', 8.5, 46, y - 26, `Linked Bills: ${t.linkedInvoices.length} | Unused: Rs. ${toNum(t.unusedAmount).toFixed(2)}`, '0.28 0.33 0.41');
      }
      if (t.notes) txt('F1', 8, 46, y - 40, 'Notes: ' + String(t.notes).slice(0, 85), '0.39 0.45 0.55');
      y -= 68;
    }

    // Totals & Amount in Words
    y -= 8;
    rectFill(36, y - 68, 286, 74, '0.97 0.98 0.99');
    rectStroke(36, y - 68, 286, 74, '0.82 0.85 0.90', 0.6);
    txt('F2', 8, 44, y - 4, 'AMOUNT IN WORDS', '0.39 0.45 0.55');
    const words = amountToWordsIndian(grandTotal);
    txt('F2', 8.5, 44, y - 18, words.slice(0, 48), '0.06 0.09 0.16');
    if (words.length > 48) txt('F2', 8.5, 44, y - 30, words.slice(48, 96), '0.06 0.09 0.16');
    txt('F1', 8, 44, y - 46, `Paid/Received: Rs. ${paidAmt.toFixed(2)}  |  Balance Due: Rs. ${balDue.toFixed(2)}`, '0.28 0.33 0.41');

    rectStroke(330, y - 68, 229, 74, '0.82 0.85 0.90', 0.6);
    let ty = y - 4;
    if (items.length > 0) {
      txt('F1', 8.5, 338, ty, 'Taxable Value:', '0.28 0.33 0.41');
      rightTxt('F1', 8.5, 551, ty, `Rs. ${toNum(t.subTotal ?? t.subtotal).toFixed(2)}`, '0.06 0.09 0.16');
      ty -= 13;
      if (toNum(t.cgstTotal) > 0 || toNum(t.sgstTotal) > 0) {
        txt('F1', 8.5, 338, ty, 'CGST + SGST:', '0.28 0.33 0.41');
        rightTxt('F1', 8.5, 551, ty, `Rs. ${(toNum(t.cgstTotal) + toNum(t.sgstTotal)).toFixed(2)}`, '0.06 0.09 0.16');
        ty -= 13;
      } else if (toNum(t.igstTotal) > 0) {
        txt('F1', 8.5, 338, ty, 'IGST:', '0.28 0.33 0.41');
        rightTxt('F1', 8.5, 551, ty, `Rs. ${toNum(t.igstTotal).toFixed(2)}`, '0.06 0.09 0.16');
        ty -= 13;
      }
    }
    rectFill(330, y - 68, 229, 22, '0.06 0.15 0.24');
    txt('F2', 9.5, 338, y - 60, 'GRAND TOTAL:', '1 1 1');
    rightTxt('F2', 10, 551, y - 60, `Rs. ${grandTotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}`, '1 1 1');

    // Bank Details & Signatory footer
    const fy = Math.max(92, y - 140);
    rectStroke(36, fy, 523, 56, '0.82 0.85 0.90', 0.6);
    if (!isPurchaseOrDebit && bank) {
      txt('F2', 8, 44, fy + 42, 'BANK DETAILS', '0.39 0.45 0.55');
      txt('F1', 8, 44, fy + 30, `Bank: ${bank.bankName || bank.name || '-'}   |   A/C: ${bank.accountNumber || bank.accNo || '-'}`, '0.06 0.09 0.16');
      txt('F1', 8, 44, fy + 18, `IFSC: ${bank.ifsc || bank.ifscCode || '-'}   |   UPI: ${bank.upiId || bank.upi || '-'}`, '0.06 0.09 0.16');
    } else if (t.notes) {
      txt('F2', 8, 44, fy + 42, 'REMARKS / NOTES', '0.39 0.45 0.55');
      txt('F1', 8, 44, fy + 28, String(t.notes).slice(0, 62), '0.06 0.09 0.16');
    }
    rightTxt('F2', 8.5, 550, fy + 42, `For ${compName}`, '0.06 0.09 0.16');
    rightTxt('F1', 7.5, 550, fy + 10, 'AUTHORIZED SIGNATORY', '0.39 0.45 0.55');

    const streamStr = ops.join('\n');
    const objects = [
      '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
      '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
      '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>\nendobj\n',
      '4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n',
      '5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj\n',
      `6 0 obj\n<< /Length ${streamStr.length} >>\nstream\n${streamStr}\nendstream\nendobj\n`
    ];

    let pdf = '%PDF-1.4\n';
    const offsets = [0];
    for (const obj of objects) {
      offsets.push(pdf.length);
      pdf += obj;
    }
    const xrefStart = pdf.length;
    pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
    for (let i = 1; i <= objects.length; i++) {
      pdf += String(offsets[i]).padStart(10, '0') + ' 00000 n \n';
    }
    pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF`;

    const bytes = new Uint8Array(pdf.length);
    for (let i = 0; i < pdf.length; i++) bytes[i] = pdf.charCodeAt(i) & 0xFF;
    let bin = '';
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    const base64 = btoa(bin);
    const safeDocNo = docNo.replace(/[^a-zA-Z0-9_-]+/g, '_');
    const filename = `${type.replace(/[^a-zA-Z0-9]+/g, '_')}_${safeDocNo}.pdf`;
    const blob = new Blob([bytes], { type: 'application/pdf' });
    const file = typeof File === 'function' ? new File([blob], filename, { type: 'application/pdf' }) : null;
    return { bytes, blob, file, base64, filename, docNo, docTitle };
  }

  async function downloadTxnPdf(id, type, overrideDocType) {
    const t = getAllTransactions().find(x => x.id === id && x._type === type);
    if (!t) return;
    const renderType = overrideDocType || type;
    const c = state.company || {};
    let pdf = null;
    if (window.UbitMobileInvoice && typeof window.UbitMobileInvoice.renderInvoiceHtml === 'function' && typeof window.UbitMobileInvoice.generateInvoicePdf === 'function' && typeof window.__ubitRenderInvoiceDesign === 'function') {
      showToast('Preparing exact PDF...');
      const rendered = window.UbitMobileInvoice.renderInvoiceHtml(t, renderType, c);
      _lastInvoicePreview = rendered;
      try {
        pdf = await window.UbitMobileInvoice.generateInvoicePdf(rendered, renderType);
      } catch (err) {
        console.error('[UBIT Mobile] Exact PDF capture failed:', err);
      }
    }
    if (!pdf) {
      pdf = buildTransactionPdf(t, renderType);
    }

    // Native Android bridge save & open default "Open file" popup (when running inside APK)
    if (window.AndroidBridge) {
      if (typeof window.AndroidBridge.saveAndOpenPdf === 'function') {
        try { window.AndroidBridge.saveAndOpenPdf(pdf.base64, pdf.filename, getDocTitleForType(renderType)); showToast(`Opening PDF: ${pdf.filename}`); return; } catch (e) {}
      }
      if (typeof window.AndroidBridge.savePdf === 'function') {
        try { window.AndroidBridge.savePdf(pdf.base64, pdf.filename); showToast(`Saving PDF: ${pdf.filename}`); return; } catch (e) {}
      }
      if (typeof window.AndroidBridge.downloadPdf === 'function') {
        try { window.AndroidBridge.downloadPdf(pdf.base64, pdf.filename); showToast(`Saving PDF: ${pdf.filename}`); return; } catch (e) {}
      }
    }

    // Native OS / Android Chrome file location picker when supported
    if (typeof window.showSaveFilePicker === 'function') {
      try {
        const handle = await window.showSaveFilePicker({
          suggestedName: pdf.filename,
          types: [{ description: 'PDF Document', accept: { 'application/pdf': ['.pdf'] } }]
        });
        const writable = await handle.createWritable();
        await writable.write(pdf.blob);
        await writable.close();
        showToast(`PDF saved: ${handle.name || pdf.filename}`);
        return;
      } catch (e) {
        if (e && e.name === 'AbortError') return;
      }
    }

    const url = URL.createObjectURL(pdf.blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = pdf.filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    showToast(`PDF downloaded: ${pdf.filename}`);
  }

  let _lastInvoicePreview = null;
  let _invPreviewZoom = 1;

  function setInvoicePreviewZoom(nextZoom) {
    const z = Math.max(1, Math.min(3.5, Number(nextZoom) || 1));
    _invPreviewZoom = Number(z.toFixed(2));
    scaleMobileInvoicePreview();
    const lbl = document.getElementById('mInvZoomLabel');
    if (lbl) lbl.textContent = Math.round(_invPreviewZoom * 100) + '%';
  }

  function stepInvoicePreviewZoom(delta) {
    setInvoicePreviewZoom(_invPreviewZoom + delta);
  }

  function bindInvoicePreviewPinch() {
    const vp = document.getElementById('mInvPreviewViewport');
    if (!vp || vp.dataset.pinchBound === '1') return;
    vp.dataset.pinchBound = '1';
    let startDist = 0;
    let startZoom = 1;
    vp.addEventListener('touchstart', (e) => {
      if (e.touches && e.touches.length === 2) {
        const dx = e.touches[0].clientX - e.touches[1].clientX;
        const dy = e.touches[0].clientY - e.touches[1].clientY;
        startDist = Math.hypot(dx, dy);
        startZoom = _invPreviewZoom;
      }
    }, { passive: true });
    vp.addEventListener('touchmove', (e) => {
      if (startDist > 10 && e.touches && e.touches.length === 2) {
        e.preventDefault();
        const dx = e.touches[0].clientX - e.touches[1].clientX;
        const dy = e.touches[0].clientY - e.touches[1].clientY;
        const dist = Math.hypot(dx, dy);
        setInvoicePreviewZoom(startZoom * (dist / startDist));
      }
    }, { passive: false });
    vp.addEventListener('touchend', () => { startDist = 0; }, { passive: true });
  }

  function scaleMobileInvoicePreview() {
    const vp = document.getElementById('mInvPreviewViewport');
    const sizer = document.getElementById('mInvPreviewSizer');
    const stage = document.getElementById('mInvPreviewStage');
    if (!vp || !sizer || !stage) return;
    const targetW = Number(stage.getAttribute('data-paper-w') || 760) || 760;
    const availW = Math.max(240, vp.clientWidth);
    const fitScale = Math.min(1, availW / targetW);
    const scale = fitScale * (_invPreviewZoom || 1);
    stage.style.width = targetW + 'px';
    stage.style.transformOrigin = 'top left';
    stage.style.transform = `scale(${scale})`;
    sizer.style.width = Math.ceil(targetW * scale) + 'px';
    const naturalH = stage.scrollHeight || stage.offsetHeight || 1075;
    const scaledH = Math.ceil(naturalH * scale);
    const fillH = Math.max(scaledH, vp.clientHeight || 0);
    sizer.style.height = fillH + 'px';
  }

  function switchInvoicePreviewTemplate(id, type, _tplId, overrideDocType) {
    previewTxn(id, type, overrideDocType || undefined);
  }

  function printCurrentInvoicePreview() {
    if (_lastInvoicePreview && window.UbitMobileInvoice && typeof window.UbitMobileInvoice.printInvoiceHtml === 'function') {
      window.UbitMobileInvoice.printInvoiceHtml(
        _lastInvoicePreview.html,
        _lastInvoicePreview.docTitle,
        _lastInvoicePreview.paperSize,
        _lastInvoicePreview.orientation,
        _lastInvoicePreview.paperWidthPx
      );
      return;
    }
    if (window.AndroidBridge && window.AndroidBridge.printPage) {
      window.AndroidBridge.printPage();
    } else {
      window.print();
    }
  }

  function _normMobTxnType(v) {
    const s = String(v || '').trim().toLowerCase();
    if (s === 'sale invoice' || s === 'tax invoice' || s === 'sale' || s === 'mobile pos') return 'sale';
    if (s === 'estimate / quotation' || s === 'estimate/quotation' || s === 'estimate' || s === 'quotation') return 'estimate';
    if (s === 'proforma invoice' || s === 'proforma') return 'proforma';
    if (s === 'credit note' || s === 'sale return') return 'credit note';
    if (s === 'debit note' || s === 'purchase return') return 'debit note';
    if (s === 'expense' || s === 'expenses') return 'expenses';
    return s;
  }

  function previewTxn(id, type, overrideDocType) {
    const allTxns = getAllTransactions();
    const nt = _normMobTxnType(type);
    const t = allTxns.find(x => x.id === id && (x._type === type || _normMobTxnType(x._type) === nt))
      || allTxns.find(x => x.id === id);
    if (!t) return;
    const c = state.company || {};
    const renderType = overrideDocType || type;
    const docTitle = getDocTitleForType(renderType);

    if (window.UbitMobileInvoice && typeof window.UbitMobileInvoice.renderInvoiceHtml === 'function' && typeof window.__ubitRenderInvoiceDesign === 'function') {
      const rendered = window.UbitMobileInvoice.renderInvoiceHtml(t, renderType, c);
      _lastInvoicePreview = rendered;
      _invPreviewZoom = 1;

      openFullModal(`${docTitle} — Preview`, `
        <div class="m-inv-fullscreen-wrap">
          <div class="m-inv-zoom-bar no-print">
            <span style="font-size:11px;font-weight:700;color:#475569;">Zoom</span>
            <div style="display:flex;align-items:center;gap:6px;">
              <button type="button" class="m-inv-zoom-btn" onclick="UbitMobile.stepInvoicePreviewZoom(-0.35)" aria-label="Zoom Out">−</button>
              <span id="mInvZoomLabel" style="font-size:11px;font-weight:700;color:#0f172a;min-width:40px;text-align:center;">100%</span>
              <button type="button" class="m-inv-zoom-btn" onclick="UbitMobile.stepInvoicePreviewZoom(0.35)" aria-label="Zoom In">+</button>
              <button type="button" class="m-inv-zoom-btn" style="width:auto;padding:0 8px;font-size:10.5px;" onclick="UbitMobile.setInvoicePreviewZoom(1)">Fit</button>
            </div>
          </div>
          <div class="m-inv-preview-viewport" id="mInvPreviewViewport">
            <div class="m-inv-preview-sizer" id="mInvPreviewSizer">
              <div class="m-inv-preview-stage m-inv-engine-host" id="mInvPreviewStage" data-paper-w="${rendered.paperWidthPx}">
                ${rendered.html}
              </div>
            </div>
          </div>
          <div class="m-pdf-actions-bar no-print">
            <button type="button" class="m-web-btn-cancel" style="flex:1;white-space:nowrap;font-size:12px;padding:10px 6px;" onclick="UbitMobile.downloadTxnPdf('${esc(t.id)}','${esc(type)}','${esc(overrideDocType || '')}')">Download PDF</button>
            <button type="button" class="m-web-btn-cancel" style="flex:1;white-space:nowrap;font-size:12px;padding:10px 6px;" onclick="UbitMobile.shareTxn('${esc(t.id)}','${esc(type)}','${esc(overrideDocType || '')}')">Share PDF</button>
            <button type="button" class="m-web-btn-save" style="flex:1;white-space:nowrap;font-size:12px;padding:10px 6px;" onclick="UbitMobile.printCurrentInvoicePreview()">Print</button>
          </div>
        </div>
      `);
      requestAnimationFrame(() => {
        bindInvoicePreviewPinch();
        scaleMobileInvoicePreview();
        setTimeout(scaleMobileInvoicePreview, 80);
      });
      return;
    }

    // Fallback if invoice module is still loading
    const docNo = t.invoiceNo || t.billNo || t.orderNo || t.quotationNo || t.challanNo || t.receiptNo || t.voucherNo || t.noteNo || t.invoiceNumber || t.number || t.id;
    const grandTotal = toNum(t.grandTotal ?? t.totalAmount ?? t.amount ?? 0);
    openFullModal(`${docTitle} — Preview`, `
      <div class="m-pdf-sheet" id="mPrintArea">
        <div style="text-align:center;padding:24px 12px;color:#475569;">
          Loading website invoice engine for <strong>#${esc(docNo)}</strong> (${fmtMoney(grandTotal)})...
        </div>
      </div>
      <div class="m-pdf-actions-bar no-print">
        <button type="button" class="m-web-btn-save" style="flex:1;" onclick="UbitMobile.previewTxn('${esc(t.id)}','${esc(type)}','${esc(overrideDocType || '')}')">Retry Preview</button>
      </div>
    `);
    setTimeout(() => {
      if (typeof window.__ubitRenderInvoiceDesign === 'function') previewTxn(id, type, overrideDocType);
    }, 350);
  }

  function printTxn(id, type, _ignoredOverrideTplId, overrideDocType) {
    previewTxn(id, type, overrideDocType);
  }

  function _buildWhatsAppUrl(waPhone, rawText) {
    const encText = encodeURIComponent(String(rawText || ''));
    return waPhone
      ? `https://wa.me/${waPhone}?text=${encText}`
      : `https://api.whatsapp.com/send?text=${encText}`;
  }

  function openWhatsAppShare(phone, text) {
    const waPhone = formatWhatsAppPhone(phone);
    const rawText = String(text || '');

    if (window.AndroidBridge && typeof window.AndroidBridge.openWhatsApp === 'function') {
      try {
        window.AndroidBridge.openWhatsApp(waPhone, rawText);
        return;
      } catch (e) {}
    }

    const waUrl = _buildWhatsAppUrl(waPhone, rawText);
    const popup = window.open(waUrl, '_blank', 'noopener,noreferrer');
    if (!popup) {
      window.location.href = waUrl;
    }
  }

  function openGmailShare(subject, body, toEmail) {
    const subj = encodeURIComponent(subject || '');
    const msg = encodeURIComponent(body || '');
    const emailTo = encodeURIComponent(String(toEmail || '').trim());
    if (window.AndroidBridge && typeof window.AndroidBridge.shareEmail === 'function') {
      try {
        window.AndroidBridge.shareEmail(String(toEmail || '').trim(), subject || '', body || '');
        return;
      } catch (e) {}
    }
    const mailtoUrl = `mailto:${emailTo}?subject=${subj}&body=${msg}`;
    const a = document.createElement('a');
    a.href = mailtoUrl;
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  }

  async function buildTxnPdfPayload(id, type, overrideDocType) {
    const allTxns = getAllTransactions();
    const nt = _normMobTxnType(type);
    const t = allTxns.find(x => x.id === id && (x._type === type || _normMobTxnType(x._type) === nt))
      || allTxns.find(x => x.id === id);
    if (!t) return null;
    const renderType = overrideDocType || type;
    const c = state.company || {};
    let pdf = null;
    if (window.UbitMobileInvoice && typeof window.UbitMobileInvoice.renderInvoiceHtml === 'function' && typeof window.UbitMobileInvoice.generateInvoicePdf === 'function' && typeof window.__ubitRenderInvoiceDesign === 'function') {
      const rendered = window.UbitMobileInvoice.renderInvoiceHtml(t, renderType, c);
      _lastInvoicePreview = rendered;
      try {
        pdf = await window.UbitMobileInvoice.generateInvoicePdf(rendered, renderType);
      } catch (err) {
        console.error('[UBIT Mobile] Exact PDF capture failed:', err);
      }
    }
    if (!pdf) {
      pdf = buildTransactionPdf(t, renderType);
    }
    return { t, renderType, pdf };
  }

  async function shareTxnViaTempPdf(id, type, overrideDocType, targetApp) {
    const allTxns = getAllTransactions();
    const nt = _normMobTxnType(type);
    const t = allTxns.find(x => x.id === id && (x._type === type || _normMobTxnType(x._type) === nt))
      || allTxns.find(x => x.id === id);
    if (!t) return;
    const renderType = overrideDocType || type;
    const docNo = String(t.invoiceNo || t.billNo || t.orderNo || t.quotationNo || t.challanNo || t.receiptNo || t.voucherNo || t.noteNo || t.invoiceNumber || t.number || t.id || 'DOC');
    const title = `${renderType} #${docNo}`;
    const amt = fmtMoney(t.grandTotal ?? t.totalAmount ?? t.amount ?? 0);
    const text = `${renderType} #${docNo} - ${t.partyName || ''} - ${amt}`;
    const partyMatch = ((state.company && state.company.parties) || []).find(p => p && !p.isDeleted && ((t.partyId && p.id === t.partyId) || (t.partyName && String(p.name || '').trim().toLowerCase() === String(t.partyName || '').trim().toLowerCase())));
    const waPhone = formatWhatsAppPhone(t.partyPhone || (partyMatch && partyMatch.phone) || '');
    const partyEmail = (t.partyEmail || (partyMatch && partyMatch.email) || '').trim();
    const mode = String(targetApp || 'share').toLowerCase();

    const hasSharePdfToApp = !!(window.AndroidBridge && typeof window.AndroidBridge.sharePdfToApp === 'function');
    const hasSharePdf = !!(window.AndroidBridge && typeof window.AndroidBridge.sharePdf === 'function');
    const hasOpenWhatsApp = !!(window.AndroidBridge && typeof window.AndroidBridge.openWhatsApp === 'function');
    const hasShareEmail = !!(window.AndroidBridge && typeof window.AndroidBridge.shareEmail === 'function');

    // Generate temp PDF and open native Android app directly (fixes ERR_UNKNOWN_URL_SCHEME & offline error)
    if (hasSharePdfToApp) {
      showToast('Preparing PDF to share...');
      const built = await buildTxnPdfPayload(id, type, overrideDocType);
      if (built && built.pdf && built.pdf.base64) {
        try {
          const appArg = mode === 'email' ? `email:${partyEmail}` : mode;
          window.AndroidBridge.sharePdfToApp(built.pdf.base64, built.pdf.filename, title, text, appArg);
          return;
        } catch (e) {
          console.error('[UBIT Mobile] Native temp PDF share failed:', e);
        }
      }
      if (mode === 'whatsapp' && hasOpenWhatsApp) {
        try { window.AndroidBridge.openWhatsApp(waPhone, text); return; } catch (e) {}
      }
      if (mode === 'email' && hasShareEmail) {
        try { window.AndroidBridge.shareEmail(partyEmail, title, text); return; } catch (e) {}
      }
      showToast('Unable to open share app on this device');
      return;
    }

    // Older installed APK without sharePdfToApp: auto-open WhatsApp / Email directly when requested
    if (mode === 'whatsapp' && hasOpenWhatsApp) {
      try { window.AndroidBridge.openWhatsApp(waPhone, text); return; } catch (e) {}
    }
    if (mode === 'email' && hasShareEmail) {
      try { window.AndroidBridge.shareEmail(partyEmail, title, text); return; } catch (e) {}
    }
    if (hasSharePdf) {
      showToast('Preparing PDF to share...');
      const built = await buildTxnPdfPayload(id, type, overrideDocType);
      if (built && built.pdf && built.pdf.base64) {
        try {
          window.AndroidBridge.sharePdf(built.pdf.base64, built.pdf.filename, title, text);
          return;
        } catch (e) {
          console.error('[UBIT Mobile] Native sharePdf fallback failed:', e);
        }
      }
    }

    // Mobile/Web browser: auto-open WhatsApp or Email directly when the user selects that specific option
    if (mode === 'email') {
      openGmailShare(title, text, partyEmail);
      return;
    }
    if (mode === 'whatsapp') {
      openWhatsAppShare(waPhone, text);
      return;
    }

    // Generic share: prefer native Web Share API with generated temp PDF file
    showToast('Preparing PDF to share...');
    const built = await buildTxnPdfPayload(id, type, overrideDocType);
    if (built && built.pdf && built.pdf.file && navigator.share && (!navigator.canShare || navigator.canShare({ files: [built.pdf.file] }))) {
      try {
        await navigator.share({ files: [built.pdf.file], title, text });
        return;
      } catch (e) {
        if (e && e.name === 'AbortError') return;
      }
    }
    openWhatsAppShare(waPhone, text);
  }

  async function shareTxn(id, type, overrideDocType) {
    const allTxns = getAllTransactions();
    const nt = _normMobTxnType(type);
    const t = allTxns.find(x => x.id === id && (x._type === type || _normMobTxnType(x._type) === nt))
      || allTxns.find(x => x.id === id);
    if (!t) return;
    const renderType = overrideDocType || type;
    const docNo = String(t.invoiceNo || t.billNo || t.orderNo || t.quotationNo || t.challanNo || t.receiptNo || t.voucherNo || t.noteNo || t.invoiceNumber || t.number || t.id || 'DOC');
    const title = `${renderType} #${docNo}`;
    const amt = fmtMoney(t.grandTotal ?? t.totalAmount ?? t.amount ?? 0);
    const text = `${renderType} #${docNo} - ${t.partyName || ''} - ${amt}`;

    // 1. Inside Android APK: open the default Android sharing screen directly with temp PDF
    if (window.AndroidBridge && typeof window.AndroidBridge.sharePdf === 'function') {
      showToast('Preparing PDF to share...');
      const built = await buildTxnPdfPayload(id, type, overrideDocType);
      if (built && built.pdf && built.pdf.base64) {
        try {
          window.AndroidBridge.sharePdf(built.pdf.base64, built.pdf.filename, title, text);
          return;
        } catch (e) {
          console.error('[UBIT Mobile] Android sharePdf failed:', e);
        }
      }
    }

    // 2. Mobile browser supporting Web Share API with files: open OS default share screen directly
    if (typeof navigator !== 'undefined' && navigator.share && typeof File === 'function') {
      const built = await buildTxnPdfPayload(id, type, overrideDocType);
      if (built && built.pdf && built.pdf.file && (!navigator.canShare || navigator.canShare({ files: [built.pdf.file] }))) {
        try {
          await navigator.share({ files: [built.pdf.file], title, text });
          return;
        } catch (e) {
          if (e && e.name === 'AbortError') return;
        }
      }
    }

    // 3. Desktop browser fallback share sheet (WhatsApp, Email, Download PDF)
    const partyMatch = ((state.company && state.company.parties) || []).find(p => p && !p.isDeleted && ((t.partyId && p.id === t.partyId) || (t.partyName && String(p.name || '').trim().toLowerCase() === String(t.partyName || '').trim().toLowerCase())));
    const waPhone = formatWhatsAppPhone(t.partyPhone || (partyMatch && partyMatch.phone) || '');
    const waLabel = waPhone ? 'WhatsApp (' + esc(waPhone) + ')' : 'WhatsApp';

    openSheet(`
      <div class="m-sheet-header"><h3>Share ${esc(renderType)}</h3><button type="button" class="m-act-icon" onclick="UbitMobile.closeSheet()">✕</button></div>
      <div class="m-card" style="margin:0;box-shadow:none;border:none;padding:0;">
        <button type="button" class="m-menu-row" onclick="UbitMobile.closeSheet();UbitMobile.shareTxnViaTempPdf('${esc(id)}','${esc(type)}','${esc(overrideDocType || '')}','whatsapp')"><span class="m-menu-left">${waLabel}</span><span>›</span></button>
        <button type="button" class="m-menu-row" onclick="UbitMobile.closeSheet();UbitMobile.shareTxnViaTempPdf('${esc(id)}','${esc(type)}','${esc(overrideDocType || '')}','email')"><span class="m-menu-left">Share via Email</span><span>›</span></button>
        <button type="button" class="m-menu-row" onclick="UbitMobile.closeSheet();UbitMobile.downloadTxnPdf('${esc(id)}','${esc(type)}','${esc(overrideDocType || '')}')"><span class="m-menu-left">Download PDF</span><span>›</span></button>
      </div>
    `);
  }

  async function deleteTxn(id, type) {
    if (!confirm(`Move this ${type} to Recycle Bin?`)) return;
    const c = state.company;
    const keys = ['sales', 'transactions', 'saleOrders', 'quotations', 'estimates', 'proformaInvoices', 'proformas', 'deliveryChallans', 'creditNotes', 'purchases', 'purchaseOrders', 'debitNotes', 'paymentsIn', 'paymentsOut', 'expenses', 'p2pTransfers'];
    for (const k of keys) {
      const arr = c[k];
      if (Array.isArray(arr)) {
        const found = arr.find(x => x && x.id === id);
        if (found) {
          found.isDeleted = true;
          found.deletedAt = new Date().toISOString();
          // Reverse Cash/Bank drawer impact on delete
          const kl = String(k).toLowerCase();
          const pMode = found.paymentMode || found.paymentType || found.billType || '';
          const paidAmt = toNum(found.paidAmount ?? found.receivedAmount ?? (kl === 'expenses' || kl === 'paymentsin' || kl === 'paymentsout' ? (found.grandTotal ?? found.totalAmount ?? found.amount ?? 0) : 0));
          if (paidAmt > 0 && pMode && String(pMode).toLowerCase() !== 'credit') {
            if (kl === 'expenses' || kl === 'paymentsout' || kl === 'purchases') {
              applyCashBankDelta(c, pMode, paidAmt, true);
            } else if (kl === 'paymentsin' || kl === 'sales') {
              applyCashBankDelta(c, pMode, paidAmt, false);
            }
          }
          break;
        }
      }
    }
    await saveCompanyToCloud(`Deleted ${type}`);
    renderCurrentTab();
    showToast('Moved to Recycle Bin');
  }

  function openExpensesList() {
    openFullModal('Expenses', '<div id="mExpensesBody"></div>', '', {
      key: 'expenses',
      restore: () => {
        const m = document.getElementById('mFullModal');
        m.innerHTML = `
          <div class="m-full-header no-print">
            <button type="button" class="m-act-icon" onclick="UbitMobile.closeFullModal()" style="font-size:18px;" aria-label="Back">←</button>
            <div style="font-weight:700;font-size:14px;flex:1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">Expenses</div>
            <div></div>
          </div>
          <div class="m-full-body"><div id="mExpensesBody"></div></div>
        `;
        renderExpensesListContent();
      }
    });
    renderExpensesListContent();
  }

  function renderExpensesListContent() {
    const body = document.getElementById('mExpensesBody');
    if (!body) return;
    const c = state.company || {};
    const rawExpenses = (c.expenses || []).filter(e => e && !e.isDeleted);
    const filtered = filterByDateRange(rawExpenses, state.expenseFilterPreset, state.expenseDateFrom, state.expenseDateTo)
      .slice()
      .sort((a, b) => (parseMobileDate(b.date || b.createdAt).getTime() || 0) - (parseMobileDate(a.date || a.createdAt).getTime() || 0));
    const totalAmt = filtered.reduce((s, e) => s + toNum(e.grandTotal ?? e.totalAmount ?? e.amount ?? 0), 0);
    const isCat = state.expenseSubTab === 'category';

    const catMap = {};
    filtered.forEach(e => {
      const cat = String(e.category || 'Uncategorized').trim() || 'Uncategorized';
      if (!catMap[cat]) catMap[cat] = { name: cat, count: 0, total: 0 };
      catMap[cat].count += 1;
      catMap[cat].total += toNum(e.grandTotal ?? e.totalAmount ?? e.amount ?? 0);
    });
    const catList = Object.values(catMap).sort((a, b) => b.total - a.total);

    body.innerHTML = `
      <div id="mExpSwipeWrap" style="padding-bottom:74px;">
        ${renderCalendarFilterBar(state.expenseFilterPreset, state.expenseDateFrom, state.expenseDateTo, 'UbitMobile.setExpensePreset', 'UbitMobile.setExpenseFrom', 'UbitMobile.setExpenseTo')}
        <div class="m-seg-row" style="margin-bottom:10px;">
          <button type="button" class="m-seg-btn ${!isCat ? 'active' : ''}" onclick="UbitMobile.setExpenseSubTab('all')">All Transactions</button>
          <button type="button" class="m-seg-btn ${isCat ? 'active' : ''}" onclick="UbitMobile.setExpenseSubTab('category')">Category Wise</button>
        </div>
        <div class="m-card" style="display:flex;justify-content:space-between;align-items:center;">
          <div>
            <div class="m-metric-lbl">Total Expenses (${filtered.length})</div>
            <div style="font-size:18px;font-weight:800;color:#0f172a;margin-top:2px;">${fmtMoney(totalAmt)}</div>
          </div>
          <div style="font-size:11px;color:#64748b;">${esc(state.expenseFilterPreset)}</div>
        </div>
        ${!isCat ? (
          filtered.map(t => {
            const amt = toNum(t.grandTotal ?? t.totalAmount ?? t.amount ?? 0);
            const ref = t.voucherNo || t.expenseNo || t.number || t.id || '-';
            return `
              <div class="m-txn-card" style="cursor:pointer;" onclick="UbitMobile.editTxn('${esc(t.id)}','Expenses')">
                <div class="m-txn-top">
                  <div class="m-txn-party" style="color:${getTxnTitleColor('Expenses')};">${esc(t.category || 'Expense')}</div>
                  <div class="m-txn-ref">#${esc(ref)}<br/>${fmtDate(t.date || t.createdAt)}</div>
                </div>
                <div style="font-size:12px;color:#475569;margin:3px 0 6px;">${esc(t.partyName || t.payee || t.notes || t.paymentMode || '')}</div>
                <div class="m-txn-bottom">
                  <div class="m-metric-val">${fmtMoney(amt)}</div>
                  <div class="m-card-actions" onclick="event.stopPropagation()">
                    <button type="button" class="m-act-icon" title="Print" onclick="UbitMobile.printTxn('${esc(t.id)}','Expenses')">${ICON_PRINT}</button>
                    <button type="button" class="m-act-icon" title="Share" onclick="UbitMobile.shareTxn('${esc(t.id)}','Expenses')">${ICON_SHARE}</button>
                    <button type="button" class="m-act-icon" title="Actions" onclick="UbitMobile.openTxnActionSheet('${esc(t.id)}','Expenses')">${ICON_DOTS}</button>
                  </div>
                </div>
              </div>
            `;
          }).join('') || '<div class="m-card" style="text-align:center;color:#64748b;padding:24px;">No expenses in selected date range.</div>'
        ) : (
          catList.map(cat => `
            <div class="m-txn-card">
              <div class="m-txn-top">
                <div class="m-txn-party">${esc(cat.name)}</div>
                <b style="font-size:14px;color:#0f172a;">${fmtMoney(cat.total)}</b>
              </div>
              <div style="font-size:11px;color:#64748b;margin-top:4px;">${cat.count} transaction${cat.count === 1 ? '' : 's'}</div>
            </div>
          `).join('') || '<div class="m-card" style="text-align:center;color:#64748b;padding:24px;">No categories found for selected date range.</div>'
        )}
      </div>
      <div class="m-cb-sticky-footer">
        <button type="button" class="btn-primary-pill" style="width:100%;" onclick="UbitMobile.openTxnForm('Expenses')">+ Add Expense</button>
      </div>
    `;

    const swipeEl = document.getElementById('mExpSwipeWrap');
    if (swipeEl) {
      let sx = 0, sy = 0;
      swipeEl.addEventListener('touchstart', ev => {
        if (ev.touches && ev.touches[0]) { sx = ev.touches[0].clientX; sy = ev.touches[0].clientY; }
      }, { passive: true });
      swipeEl.addEventListener('touchend', ev => {
        if (!ev.changedTouches || !ev.changedTouches[0]) return;
        const dx = ev.changedTouches[0].clientX - sx;
        const dy = ev.changedTouches[0].clientY - sy;
        if (Math.abs(dx) > 55 && Math.abs(dx) > Math.abs(dy) * 1.4) {
          state.expenseSubTab = dx < 0 ? 'category' : 'all';
          renderExpensesListContent();
        }
      }, { passive: true });
    }
  }

  function setReportPreset(p) {
    state.reportFilterPreset = p;
    saveMobileCalFilter();
    renderReportModalContent();
  }
  function setReportDateFrom(v) {
    state.reportDateFrom = v;
    saveMobileCalFilter();
    renderReportModalContent();
  }
  function setReportDateTo(v) {
    state.reportDateTo = v;
    saveMobileCalFilter();
    renderReportModalContent();
  }
  function onReportSearchInput(v) {
    state.reportSearchQuery = v;
    updateReportResultsOnly();
  }

  function getReportDataForActive() {
    const reportName = state.activeReportName || 'Report';
    const c = state.company || {};
    const allTxns = getAllTransactions();
    const txns = filterByDateRange(allTxns, state.reportFilterPreset, state.reportDateFrom, state.reportDateTo);
    const salesFiltered = filterByDateRange([...(c.sales || []), ...(c.transactions || [])].filter(x => x && !x.isDeleted), state.reportFilterPreset, state.reportDateFrom, state.reportDateTo);
    const purFiltered = filterByDateRange((c.purchases || []).filter(x => x && !x.isDeleted), state.reportFilterPreset, state.reportDateFrom, state.reportDateTo);
    const expFiltered = filterByDateRange((c.expenses || []).filter(x => x && !x.isDeleted), state.reportFilterPreset, state.reportDateFrom, state.reportDateTo);
    const btFiltered = filterByDateRange((c.bankTransfers || []).filter(x => x && !x.isDeleted), state.reportFilterPreset, state.reportDateFrom, state.reportDateTo);
    const q = String(state.reportSearchQuery || '').trim().toLowerCase();
    const matchQ = (hay) => !q || String(hay || '').toLowerCase().includes(q);
    let rows = [];
    let bodyHtml = '';

    if (reportName === 'Stock Summary' || reportName === 'Stock Summary Report' || reportName === 'Low Stock Summary' || reportName === 'Item Detail Report') {
      const items = (c.items || []).filter(i => i && !i.isDeleted && (reportName !== 'Low Stock Summary' || Number(i.stock || 0) <= Number(i.minStock || 10)) && matchQ(`${i.name || ''} ${i.code || ''} ${i.category || ''} ${i.hsn || ''}`));
      rows = items.map(i => ({ Date: '-', Type: 'Item', Ref: i.code || i.hsn || '-', Party: i.name || '', Amount: Number(i.stock || 0) * Number(i.purchasePrice || 0), Extra: `Stock: ${Number(i.stock || 0)}` }));
      bodyHtml = items.map(i => `<div class="m-txn-card"><b>${esc(i.name)}</b><div style="font-size:12px;color:#667085;">Stock: ${Number(i.stock || 0)} • Value: ${fmtMoney(Number(i.stock || 0) * Number(i.purchasePrice || 0))}</div></div>`).join('') || '<div class="m-card">No records.</div>';
    } else if (reportName === 'Day Book') {
      const dayList = txns.filter(t => matchQ(`${t.partyName || ''} ${t._type || ''} ${t.invoiceNo || t.invoiceNumber || t.billNo || t.receiptNo || t.voucherNo || t.number || t.id || ''}`));
      let dayIn = 0, dayOut = 0;
      dayList.forEach(t => {
        const a = toNum(t.grandTotal ?? t.totalAmount ?? t.amount ?? 0);
        const tp = String(t._type || '').toLowerCase();
        if (tp === 'sale' || tp === 'sale invoice' || tp === 'payment-in' || tp === 'debit note') dayIn += a;
        else if (tp === 'purchase' || tp === 'payment-out' || tp === 'expenses' || tp === 'credit note') dayOut += a;
      });
      rows = dayList.map(t => ({ Date: fmtDate(t.date), Type: t._type, Ref: t.invoiceNo || t.invoiceNumber || t.billNo || t.receiptNo || t.voucherNo || t.number || t.id || '-', Party: t.partyName || 'Walk-in', Amount: toNum(t.grandTotal ?? t.totalAmount ?? t.amount ?? 0), Extra: t.paymentMode || '' }));
      bodyHtml = `<div class="m-card" style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;"><span>Entries: <b>${dayList.length}</b></span><span style="color:#039855;font-weight:700;">In: ${fmtMoney(dayIn)}</span><span style="color:#d92d20;font-weight:700;">Out: ${fmtMoney(dayOut)}</span></div>` + (dayList.map(t => `<div class="m-txn-card" style="cursor:pointer;" onclick="UbitMobile.editTxn('${esc(t.id)}','${esc(t._type)}')"><div class="m-txn-top"><b>${esc(t.partyName || 'Walk-in')}</b><b>${fmtMoney(t.grandTotal ?? t.totalAmount ?? t.amount ?? 0)}</b></div><div style="font-size:11px;color:#667085;"><span style="color:${getTxnTitleColor(t._type)};font-weight:700;">${esc(t._type.toUpperCase())}</span> • #${esc(t.invoiceNo || t.invoiceNumber || t.billNo || t.receiptNo || t.voucherNo || t.number || t.id)} • ${fmtDate(t.date)}</div></div>`).join('') || '<div class="m-card">No Day Book entries in this period.</div>');
    } else if (reportName === 'Balance Sheet') {
      const cashBal = toNum((c.cashInHand && c.cashInHand.balance) ?? c.cashBalance ?? (c.meta && c.meta.cashInHand) ?? 0);
      const bankBal = (Array.isArray(c.bankAccounts) ? c.bankAccounts : []).filter(b => b && !b.isDeleted).reduce((s, b) => s + toNum(b.currentBalance ?? b.balance ?? b.openingBalance ?? 0), 0);
      const stockVal = (Array.isArray(c.items) ? c.items : []).filter(i => i && !i.isDeleted).reduce((s, i) => s + (Math.max(0, toNum(i.stock)) * toNum(i.purchasePrice || i.salePrice || 0)), 0);
      let receivables = 0, payables = 0;
      (Array.isArray(c.parties) ? c.parties : []).filter(p => p && !p.isDeleted).forEach(p => {
        const b = getPartyBalance(p);
        if (b > 0.005) receivables += b;
        else if (b < -0.005) payables += Math.abs(b);
      });
      const loans = (Array.isArray(c.loanAccounts) ? c.loanAccounts : []).filter(l => l && !l.isDeleted).reduce((s, l) => s + toNum(l.currentBalance ?? l.balance ?? l.principalAmount ?? 0), 0);
      const totalAssets = cashBal + bankBal + stockVal + receivables;
      const totalLiab = payables + loans;
      const capitalEquity = totalAssets - totalLiab;
      const bsAssets = [
        { label: 'Cash In-Hand', val: cashBal },
        { label: 'Bank Balances', val: bankBal },
        { label: 'Stock In-Hand Value', val: stockVal },
        { label: 'Accounts Receivable (Debtors)', val: receivables }
      ].filter(r => matchQ(r.label));
      const bsLiab = [
        { label: 'Accounts Payable (Creditors)', val: payables },
        { label: 'Loans & Borrowings', val: loans },
        { label: 'Capital / Net Worth', val: capitalEquity, color: capitalEquity >= 0 ? '#039855' : '#d92d20' }
      ].filter(r => matchQ(r.label));
      rows = [
        ...bsAssets.map(r => ({ Date: state.reportFilterPreset, Type: 'Asset', Ref: '-', Party: r.label, Amount: r.val, Extra: '' })),
        ...bsLiab.map(r => ({ Date: state.reportFilterPreset, Type: 'Liability/Equity', Ref: '-', Party: r.label, Amount: r.val, Extra: '' }))
      ];
      bodyHtml = `
        <div class="m-card" style="margin-bottom:10px;">
          <div style="font-size:11px;font-weight:800;text-transform:uppercase;color:#10263c;padding-bottom:6px;border-bottom:1px solid #e2e8f0;display:flex;justify-content:space-between;"><span>Assets</span><span>${fmtMoney(totalAssets)}</span></div>
          ${bsAssets.map(r => `<div class="m-menu-row"><span>${esc(r.label)}</span><b>${fmtMoney(r.val)}</b></div>`).join('')}
        </div>
        <div class="m-card">
          <div style="font-size:11px;font-weight:800;text-transform:uppercase;color:#10263c;padding-bottom:6px;border-bottom:1px solid #e2e8f0;display:flex;justify-content:space-between;"><span>Liabilities &amp; Equity</span><span>${fmtMoney(totalAssets)}</span></div>
          ${bsLiab.map(r => `<div class="m-menu-row"><span>${esc(r.label)}</span><b style="${r.color ? 'color:' + r.color : ''}">${fmtMoney(r.val)}</b></div>`).join('')}
        </div>
      `;
    } else if (reportName === 'Profit & Loss' || reportName === 'Profit & Loss (P&L)') {
      const sales = salesFiltered.reduce((s, x) => s + toNum(x.grandTotal ?? x.totalAmount ?? x.amount ?? 0), 0);
      const pur = purFiltered.reduce((s, x) => s + toNum(x.grandTotal ?? x.totalAmount ?? x.amount ?? 0), 0);
      const exp = expFiltered.reduce((s, x) => s + toNum(x.grandTotal ?? x.totalAmount ?? x.amount ?? 0), 0);
      const summary = [
        { label: 'Total Sales', val: sales },
        { label: 'Total Purchases', val: pur },
        { label: 'Total Expenses', val: exp },
        { label: 'Net Profit / Loss', val: sales - pur - exp, color: sales - pur - exp >= 0 ? '#039855' : '#d92d20' }
      ].filter(r => matchQ(r.label));
      rows = summary.map(r => ({ Date: state.reportFilterPreset, Type: 'Summary', Ref: '-', Party: r.label, Amount: r.val, Extra: '' }));
      bodyHtml = `<div class="m-card">${summary.map(r => `<div class="m-menu-row"><span>${esc(r.label)}</span><b style="${r.color ? 'color:' + r.color : ''}">${fmtMoney(r.val)}</b></div>`).join('') || '<div style="color:#64748b;">No matching rows.</div>'}</div>`;
    } else if (reportName === 'Party Statement' || reportName === 'All Party Report' || reportName === 'Party Wise Profit & Loss' || reportName === 'Sale/Purchase By Party') {
      const parties = (c.parties || []).filter(p => p && !p.isDeleted && matchQ(`${p.name || ''} ${getPartyCode(p)} ${p.phone || ''} ${p.gstin || ''}`));
      rows = parties.map(p => {
        const b = getPartyBalance(p);
        return { Date: '-', Type: 'Party', Ref: getPartyCode(p) || p.phone || '-', Party: p.name || '', Amount: Math.abs(b), Extra: b > 0.005 ? 'Receivable' : b < -0.005 ? 'Payable' : 'Settled' };
      });
      bodyHtml = parties.map(p => {
        const b = getPartyBalance(p);
        return `<div class="m-txn-card" style="cursor:pointer;" onclick="UbitMobile.openPartyDetail('${esc(p.id)}')"><div class="m-txn-top"><b>${esc(p.name)}</b><b class="${b > 0.005 ? 'm-bal-receivable' : b < -0.005 ? 'm-bal-payable' : ''}">${fmtMoney(Math.abs(b))} ${b > 0.005 ? 'Rec' : b < -0.005 ? 'Pay' : ''}</b></div><div style="font-size:11px;color:#64748b;">${esc(p.phone || 'No phone')} ${p.gstin ? '• ' + esc(p.gstin) : ''}</div></div>`;
      }).join('') || '<div class="m-card">No parties found.</div>';
    } else if (reportName === 'Expense Category Report') {
      const catMap = {};
      expFiltered.forEach(e => {
        const cat = String(e.category || 'Uncategorized').trim() || 'Uncategorized';
        if (matchQ(cat)) catMap[cat] = (catMap[cat] || 0) + toNum(e.grandTotal ?? e.totalAmount ?? e.amount ?? 0);
      });
      const entries = Object.entries(catMap).sort((a, b) => b[1] - a[1]);
      rows = entries.map(([k, v]) => ({ Date: state.reportFilterPreset, Type: 'Expense Category', Ref: '-', Party: k, Amount: v, Extra: '' }));
      bodyHtml = entries.map(([k, v]) => `<div class="m-txn-card"><div class="m-txn-top"><b>${esc(k)}</b><b>${fmtMoney(v)}</b></div></div>`).join('') || '<div class="m-card">No expenses recorded in this period.</div>';
    } else if (reportName === 'Expense Transaction Report' || reportName === 'Expense Item Report') {
      const list = expFiltered.filter(t => matchQ(`${t.category || ''} ${t.payee || ''} ${t.notes || ''} ${t.expenseNo || t.id || ''} ${t.grandTotal ?? t.totalAmount ?? t.amount ?? ''}`));
      const totalExp = list.reduce((s, t) => s + toNum(t.grandTotal ?? t.totalAmount ?? t.amount ?? 0), 0);
      rows = list.map(t => ({ Date: fmtDate(t.date), Type: 'Expense', Ref: t.expenseNo || t.voucherNo || t.id || '-', Party: t.category || t.payee || 'Expense', Amount: toNum(t.grandTotal ?? t.totalAmount ?? t.amount ?? 0), Extra: t.paymentMode || '' }));
      bodyHtml = `<div class="m-card" style="display:flex;justify-content:space-between;align-items:center;"><span>Total (${list.length})</span><b>${fmtMoney(totalExp)}</b></div>` + (list.map(t => `<div class="m-txn-card" style="cursor:pointer;" onclick="UbitMobile.editTxn('${esc(t.id)}','Expenses')"><div class="m-txn-top"><b style="color:${getTxnTitleColor('Expenses')};">${esc(t.category || 'Expense')}</b><b>${fmtMoney(t.grandTotal ?? t.totalAmount ?? t.amount ?? 0)}</b></div><div style="font-size:11px;color:#64748b;">${fmtDate(t.date)} • ${esc(t.payee || t.notes || '')}</div></div>`).join('') || '<div class="m-card">No expenses recorded in this period.</div>');
    } else if (reportName === 'Sale Report') {
      const list = txns.filter(t => (t._type === 'Sale' || t._type === 'Sale Invoice') && matchQ(`${t.partyName || ''} ${t.invoiceNo || t.invoiceNumber || t.number || t.id || ''} ${t.grandTotal ?? t.totalAmount ?? t.amount ?? ''} ${t.paymentMode || ''} ${t.notes || ''}`));
      const sum = list.reduce((s, t) => s + toNum(t.grandTotal ?? t.totalAmount ?? t.amount ?? 0), 0);
      rows = list.map(t => ({ Date: fmtDate(t.date), Type: 'Sale', Ref: t.invoiceNo || t.invoiceNumber || t.number || t.id || '-', Party: t.partyName || 'Walk-in', Amount: toNum(t.grandTotal ?? t.totalAmount ?? t.amount ?? 0), Extra: t.paymentMode || '' }));
      bodyHtml = `<div class="m-card" style="display:flex;justify-content:space-between;align-items:center;"><span>Total Sales (${list.length})</span><b style="color:${getTxnTitleColor('Sale')};">${fmtMoney(sum)}</b></div>` + (list.slice(0, 150).map(t => `<div class="m-txn-card" style="cursor:pointer;" onclick="UbitMobile.editTxn('${esc(t.id)}','${esc(t._type)}')"><div class="m-txn-top"><b>${esc(t.partyName || 'Walk-in')}</b><b>${fmtMoney(t.grandTotal ?? t.totalAmount ?? t.amount ?? 0)}</b></div><div style="font-size:11px;color:#667085;"><span style="color:${getTxnTitleColor('Sale')};font-weight:700;">SALE</span> • #${esc(t.invoiceNo || t.invoiceNumber || t.number || t.id)} • ${fmtDate(t.date)}</div></div>`).join('') || '<div class="m-card">No sales recorded in this period.</div>');
    } else if (reportName === 'Bill Wise Profit') {
      const list = txns.filter(t => (t._type === 'Sale' || t._type === 'Sale Invoice') && matchQ(`${t.partyName || ''} ${t.invoiceNo || t.invoiceNumber || t.number || t.id || ''}`));
      let totProfit = 0;
      rows = list.map(t => {
        const saleVal = toNum(t.grandTotal ?? t.totalAmount ?? t.amount ?? 0);
        const profit = saleVal - (saleVal * 0.78);
        totProfit += profit;
        return { Date: fmtDate(t.date), Type: 'Sale Invoice', Ref: t.invoiceNo || t.invoiceNumber || t.number || t.id || '-', Party: t.partyName || 'Cash Customer', Amount: Number(profit.toFixed(2)), Extra: 'Profit' };
      });
      bodyHtml = `<div class="m-card" style="display:flex;justify-content:space-between;align-items:center;"><span>Total Profit (${list.length} invoices)</span><b style="color:${totProfit >= 0 ? '#039855' : '#d92d20'};">${fmtMoney(totProfit)}</b></div>` + (list.map((t, idx) => {
        const profit = rows[idx].Amount;
        return `<div class="m-txn-card" style="cursor:pointer;" onclick="UbitMobile.editTxn('${esc(t.id)}','${esc(t._type)}')"><div class="m-txn-top"><b>#${esc(t.invoiceNo || t.invoiceNumber || t.number || t.id)}</b><b style="color:${profit >= 0 ? '#039855' : '#d92d20'};">${fmtMoney(profit)}</b></div><div style="font-size:11px;color:#667085;">${esc(t.partyName || 'Cash Customer')} • ${fmtDate(t.date)}</div></div>`;
      }).join('') || '<div class="m-card">No sales invoices in this period.</div>');
    } else if (reportName === 'Sale Aging Report' || reportName === 'Purchase Aging Report') {
      const isSaleAging = reportName === 'Sale Aging Report';
      const docs = txns.filter(t => isSaleAging ? (t._type === 'Sale' || t._type === 'Sale Invoice') : t._type === 'Purchase');
      const nowMs = Date.now();
      const byParty = {};
      docs.forEach(d => {
        const grand = toNum(d.grandTotal ?? d.totalAmount ?? d.amount ?? 0);
        const settled = toNum(isSaleAging ? (d.receivedAmount || d.paidAmount || 0) : (d.paidAmount || 0));
        const bal = d.balanceDue !== undefined ? toNum(d.balanceDue) : Math.max(0, grand - settled);
        if (bal <= 0.001) return;
        const pName = String(d.partyName || d.supplierName || (isSaleAging ? 'Walk-in' : 'Supplier'));
        if (!matchQ(`${pName} ${d.invoiceNo || d.billNo || ''}`)) return;
        const key = pName.toLowerCase();
        if (!byParty[key]) byParty[key] = { name: pName, b30: 0, b60: 0, b90: 0, b90p: 0, tot: 0 };
        const ageDays = d.date ? Math.max(0, Math.floor((nowMs - parseMobileDate(d.date).getTime()) / 86400000)) : 0;
        if (ageDays <= 30) byParty[key].b30 += bal;
        else if (ageDays <= 60) byParty[key].b60 += bal;
        else if (ageDays <= 90) byParty[key].b90 += bal;
        else byParty[key].b90p += bal;
        byParty[key].tot += bal;
      });
      const agList = Object.values(byParty).sort((a, b) => b.tot - a.tot);
      const totBal = agList.reduce((s, a) => s + a.tot, 0);
      rows = agList.map(a => ({ Date: state.reportFilterPreset, Type: isSaleAging ? 'Sale Aging' : 'Purchase Aging', Ref: `0-30:${a.b30.toFixed(0)} | 31+:${(a.b60+a.b90+a.b90p).toFixed(0)}`, Party: a.name, Amount: Number(a.tot.toFixed(2)), Extra: `90+:${a.b90p.toFixed(0)}` }));
      bodyHtml = `<div class="m-card" style="display:flex;justify-content:space-between;align-items:center;"><span>Total Outstanding (${agList.length})</span><b style="color:${isSaleAging ? '#039855' : '#d92d20'};">${fmtMoney(totBal)}</b></div>` + (agList.map(a => `<div class="m-txn-card"><div class="m-txn-top"><b>${esc(a.name)}</b><b>${fmtMoney(a.tot)}</b></div><div style="font-size:11px;color:#667085;">0-30d: ${fmtMoney(a.b30)} • 31-60d: ${fmtMoney(a.b60)} • 61-90d: ${fmtMoney(a.b90)} • 90+d: ${fmtMoney(a.b90p)}</div></div>`).join('') || `<div class="m-card">No outstanding ${isSaleAging ? 'sales invoices' : 'purchases'} in this period.</div>`);
    } else if (reportName === 'Sale Summary By HSN') {
      const hsnMap = new Map();
      const salesOnly = txns.filter(t => t._type === 'Sale' || t._type === 'Sale Invoice');
      salesOnly.forEach(t => {
        const items = Array.isArray(t.items) ? t.items : [];
        items.forEach(it => {
          if (!it) return;
          const hsn = String(it.hsn || it.hsnCode || it.sac || 'N/A').trim() || 'N/A';
          const qty = toNum(it.qty ?? it.quantity ?? 0);
          const rate = toNum(it.price ?? it.rate ?? 0);
          const taxPct = toNum(it.gstRate ?? it.taxRate ?? it.gst ?? 0);
          const taxable = toNum(it.taxableValue ?? (qty * rate));
          const taxAmt = toNum(it.gstAmount ?? it.taxAmount ?? ((taxable * taxPct) / 100));
          const tot = toNum(it.total ?? it.amount ?? (taxable + taxAmt));
          if (!hsnMap.has(hsn)) hsnMap.set(hsn, { hsn, qty: 0, taxable: 0, tax: 0, total: 0 });
          const g = hsnMap.get(hsn);
          g.qty += qty; g.taxable += taxable; g.tax += taxAmt; g.total += tot;
        });
      });
      const hsnList = Array.from(hsnMap.values()).filter(g => matchQ(g.hsn)).sort((a, b) => a.hsn.localeCompare(b.hsn));
      const hsnGrand = hsnList.reduce((s, g) => s + g.total, 0);
      const hsnTax = hsnList.reduce((s, g) => s + g.tax, 0);
      rows = hsnList.map(g => ({ Date: state.reportFilterPreset, Type: 'HSN', Ref: g.hsn, Party: `Qty: ${g.qty}`, Amount: g.total, Extra: `Tax: ${g.tax.toFixed(2)}` }));
      bodyHtml = `<div class="m-card" style="display:flex;justify-content:space-between;align-items:center;"><span>HSN Codes (${hsnList.length})</span><b style="color:${getTxnTitleColor('Sale')};">${fmtMoney(hsnGrand)}</b></div>`
        + (hsnList.map(g => `<div class="m-txn-card"><div class="m-txn-top"><b>HSN: ${esc(g.hsn)}</b><b>${fmtMoney(g.total)}</b></div><div style="font-size:11px;color:#667085;">Qty: ${g.qty} • Taxable: ${fmtMoney(g.taxable)} • GST: ${fmtMoney(g.tax)}</div></div>`).join('') || '<div class="m-card">No HSN data in this period.</div>')
        + (hsnList.length ? `<div class="m-card" style="display:flex;justify-content:space-between;font-size:12px;"><span>Total GST</span><b>${fmtMoney(hsnTax)}</b></div>` : '');
    } else if (reportName === 'GSTR-1' || reportName === 'TCS Receivable') {
      const list = txns.filter(t => (t._type === 'Sale' || t._type === 'Sale Invoice') && matchQ(`${t.partyName || ''} ${t.invoiceNo || t.invoiceNumber || t.number || t.id || ''} ${t.partyGstin || ''}`));
      const sum = list.reduce((s, t) => s + toNum(t.grandTotal ?? t.totalAmount ?? t.amount ?? 0), 0);
      rows = list.map(t => ({ Date: fmtDate(t.date), Type: 'Sale', Ref: t.invoiceNo || t.invoiceNumber || t.number || t.id || '-', Party: t.partyName || 'Walk-in', Amount: toNum(t.grandTotal ?? t.totalAmount ?? t.amount ?? 0), Extra: t.partyGstin || '' }));
      bodyHtml = `<div class="m-card" style="display:flex;justify-content:space-between;align-items:center;"><span>Total Sales (${list.length})</span><b style="color:${getTxnTitleColor('Sale')};">${fmtMoney(sum)}</b></div>` + (list.map(t => `<div class="m-txn-card" style="cursor:pointer;" onclick="UbitMobile.editTxn('${esc(t.id)}','${esc(t._type)}')"><div class="m-txn-top"><b>${esc(t.partyName || 'Walk-in')}</b><b>${fmtMoney(t.grandTotal ?? t.totalAmount ?? t.amount ?? 0)}</b></div><div style="font-size:11px;color:#667085;"><span style="color:${getTxnTitleColor('Sale')};font-weight:700;">SALE</span> • #${esc(t.invoiceNo || t.invoiceNumber || t.number || t.id)} • ${fmtDate(t.date)}</div></div>`).join('') || '<div class="m-card">No sales invoices in this period.</div>');
    } else if (reportName === 'GSTR-2') {
      const list = txns.filter(t => t._type === 'Purchase' && matchQ(`${t.partyName || ''} ${t.billNo || t.invoiceNo || t.number || t.id || ''} ${t.partyGstin || ''}`));
      const sum = list.reduce((s, t) => s + toNum(t.grandTotal ?? t.totalAmount ?? t.amount ?? 0), 0);
      rows = list.map(t => ({ Date: fmtDate(t.date), Type: 'Purchase', Ref: t.billNo || t.invoiceNo || t.number || t.id || '-', Party: t.partyName || 'Supplier', Amount: toNum(t.grandTotal ?? t.totalAmount ?? t.amount ?? 0), Extra: t.partyGstin || '' }));
      bodyHtml = `<div class="m-card" style="display:flex;justify-content:space-between;align-items:center;"><span>Total Purchases (${list.length})</span><b style="color:${getTxnTitleColor('Purchase')};">${fmtMoney(sum)}</b></div>` + (list.map(t => `<div class="m-txn-card" style="cursor:pointer;" onclick="UbitMobile.editTxn('${esc(t.id)}','Purchase')"><div class="m-txn-top"><b>${esc(t.partyName || 'Supplier')}</b><b>${fmtMoney(t.grandTotal ?? t.totalAmount ?? t.amount ?? 0)}</b></div><div style="font-size:11px;color:#667085;"><span style="color:${getTxnTitleColor('Purchase')};font-weight:700;">PURCHASE</span> • #${esc(t.billNo || t.invoiceNo || t.number || t.id)} • ${fmtDate(t.date)}</div></div>`).join('') || '<div class="m-card">No purchases in this period.</div>');
    } else if (reportName === 'Purchase Report') {
      const list = txns.filter(t => t._type === 'Purchase' && matchQ(`${t.partyName || ''} ${t.billNo || t.invoiceNo || t.number || t.id || ''} ${t.grandTotal ?? t.totalAmount ?? t.amount ?? ''} ${t.paymentMode || ''}`));
      const sum = list.reduce((s, t) => s + toNum(t.grandTotal ?? t.totalAmount ?? t.amount ?? 0), 0);
      rows = list.map(t => ({ Date: fmtDate(t.date), Type: 'Purchase', Ref: t.billNo || t.invoiceNo || t.number || t.id || '-', Party: t.partyName || 'Supplier', Amount: toNum(t.grandTotal ?? t.totalAmount ?? t.amount ?? 0), Extra: t.paymentMode || '' }));
      bodyHtml = `<div class="m-card" style="display:flex;justify-content:space-between;align-items:center;"><span>Total Purchases (${list.length})</span><b style="color:${getTxnTitleColor('Purchase')};">${fmtMoney(sum)}</b></div>` + (list.slice(0, 150).map(t => `<div class="m-txn-card" style="cursor:pointer;" onclick="UbitMobile.editTxn('${esc(t.id)}','Purchase')"><div class="m-txn-top"><b>${esc(t.partyName || 'Supplier')}</b><b>${fmtMoney(t.grandTotal ?? t.totalAmount ?? t.amount ?? 0)}</b></div><div style="font-size:11px;color:#667085;"><span style="color:${getTxnTitleColor('Purchase')};font-weight:700;">PURCHASE</span> • #${esc(t.billNo || t.invoiceNo || t.number || t.id)} • ${fmtDate(t.date)}</div></div>`).join('') || '<div class="m-card">No purchases recorded in this period.</div>');
    } else if (reportName === 'Bank Statement') {
      const combined = [...btFiltered.map(x => ({ ...x, _type: 'Bank Transfer' })), ...txns.filter(t => /bank|online|upi|neft|rtgs|imps|card/i.test(String(t.paymentMode || '')))];
      const list = combined.filter(t => matchQ(`${t.partyName || ''} ${t.fromBankName || ''} ${t.toBankName || ''} ${t.paymentRefNo || t.referenceNo || t.utrNo || t.id || ''} ${t._type || ''} ${t.description || ''}`));
      rows = list.map(t => ({ Date: fmtDate(t.date), Type: t._type, Ref: t.paymentRefNo || t.referenceNo || t.invoiceNo || t.id || '-', Party: t.partyName || ([t.fromBankName, t.toBankName].filter(Boolean).join(' → ') || t._type), Amount: toNum(t.grandTotal ?? t.totalAmount ?? t.amount ?? 0), Extra: t.paymentMode || t.transferType || '' }));
      bodyHtml = list.slice(0, 150).map(t => `<div class="m-txn-card"><div class="m-txn-top"><b>${esc(t.partyName || ([t.fromBankName, t.toBankName].filter(Boolean).join(' → ') || (t.fromAccount ? t.fromAccount + ' → ' + t.toAccount : t._type)))}</b><b>${fmtMoney(t.grandTotal ?? t.totalAmount ?? t.amount ?? 0)}</b></div><div style="font-size:11px;color:#667085;"><span style="color:${getTxnTitleColor(t._type)};font-weight:700;">${esc(t._type)}</span> • ${fmtDate(t.date)}</div></div>`).join('') || '<div class="m-card">No bank transactions in this period.</div>';
    } else if (reportName === 'Cash Statement') {
      const list = txns.filter(t => String(t.paymentMode || '').toLowerCase().includes('cash') && matchQ(`${t.partyName || ''} ${t._type || ''} ${t.invoiceNo || t.receiptNo || t.voucherNo || t.id || ''}`));
      rows = list.map(t => ({ Date: fmtDate(t.date), Type: t._type, Ref: t.receiptNo || t.voucherNo || t.invoiceNo || t.id || '-', Party: t.partyName || t._type, Amount: toNum(t.grandTotal ?? t.totalAmount ?? t.amount ?? 0), Extra: t.paymentMode || 'Cash' }));
      bodyHtml = list.slice(0, 150).map(t => `<div class="m-txn-card"><div class="m-txn-top"><b>${esc(t.partyName || t._type)}</b><b>${fmtMoney(t.grandTotal ?? t.totalAmount ?? t.amount ?? 0)}</b></div><div style="font-size:11px;color:#667085;"><span style="color:${getTxnTitleColor(t._type)};font-weight:700;">${esc(t._type)}</span> • ${fmtDate(t.date)}</div></div>`).join('') || '<div class="m-card">No cash transactions in this period.</div>';
    } else if (reportName === 'Loan Statement') {
      const loans = (c.loanAccounts || []).filter(l => l && !l.isDeleted && matchQ(`${l.accountName || l.name || ''} ${l.lender || l.bankName || ''}`));
      rows = loans.map(l => ({ Date: '-', Type: 'Loan', Ref: '-', Party: l.accountName || l.name || 'Loan', Amount: toNum(l.currentBalance ?? l.balance ?? l.openingBalance ?? 0), Extra: l.lender || l.bankName || '' }));
      bodyHtml = loans.map(l => `<div class="m-txn-card"><div class="m-txn-top"><b>${esc(l.accountName || l.name || 'Loan')}</b><b>${fmtMoney(l.currentBalance ?? l.balance ?? l.openingBalance ?? 0)}</b></div><div style="font-size:11px;color:#667085;">${esc(l.lender || l.bankName || '')}</div></div>`).join('') || '<div class="m-card">No loan accounts.</div>';
    } else if (reportName === 'Cheque Statement' || reportName === 'Cheques') {
      const list = txns.filter(t => String(t.paymentMode || '').toLowerCase().includes('cheque') && matchQ(`${t.partyName || ''} ${t._type || ''} ${t.chequeNo || t.referenceNo || t.invoiceNo || t.id || ''}`));
      rows = list.map(t => ({ Date: fmtDate(t.date), Type: t._type, Ref: t.chequeNo || t.referenceNo || t.invoiceNo || t.id || '-', Party: t.partyName || t._type, Amount: toNum(t.grandTotal ?? t.totalAmount ?? t.amount ?? 0), Extra: t.paymentMode || 'Cheque' }));
      bodyHtml = list.slice(0, 150).map(t => `<div class="m-txn-card"><div class="m-txn-top"><b>${esc(t.partyName || t._type)}</b><b>${fmtMoney(t.grandTotal ?? t.totalAmount ?? t.amount ?? 0)}</b></div><div style="font-size:11px;color:#667085;"><span style="color:${getTxnTitleColor(t._type)};font-weight:700;">${esc(t._type)}</span> • ${fmtDate(t.date)}</div></div>`).join('') || '<div class="m-card">No cheque transactions in this period.</div>';
    } else {
      const list = txns.filter(t => matchQ(`${t.partyName || ''} ${t._type || ''} ${t.invoiceNumber || t.invoiceNo || t.billNo || t.receiptNo || t.voucherNo || t.number || t.id || ''} ${t.grandTotal ?? t.totalAmount ?? t.amount ?? ''}`));
      rows = list.map(t => ({ Date: fmtDate(t.date), Type: t._type, Ref: t.invoiceNumber || t.invoiceNo || t.billNo || t.receiptNo || t.voucherNo || t.number || t.id || '-', Party: t.partyName || t._type, Amount: toNum(t.grandTotal ?? t.totalAmount ?? t.amount ?? 0), Extra: t.paymentMode || '' }));
      bodyHtml = list.slice(0, 150).map(t => `<div class="m-txn-card" style="cursor:pointer;" onclick="UbitMobile.editTxn('${esc(t.id)}','${esc(t._type)}')"><div class="m-txn-top"><b>${esc(t.partyName || t._type)}</b><span>${fmtMoney(t.grandTotal ?? t.totalAmount ?? t.amount ?? 0)}</span></div><div style="font-size:11px;color:#667085;"><span style="color:${getTxnTitleColor(t._type)};font-weight:700;">${esc(t._type)}</span> • #${esc(t.invoiceNumber || t.invoiceNo || t.number || t.id)} • ${fmtDate(t.date)}</div></div>`).join('') || '<div class="m-card">No entries in this period.</div>';
    }

    state.lastReportRows = rows;
    state.lastReportTitle = reportName;
    return { reportName, bodyHtml, rows };
  }

  function updateReportResultsOnly() {
    const container = document.getElementById('mReportResultsContainer');
    if (!container) return;
    const { bodyHtml } = getReportDataForActive();
    container.innerHTML = bodyHtml;
  }

  function buildReportPdfBytes(title, rows) {
    const pdfEsc = (s) => String(s == null ? '' : s).replace(/[^\x20-\x7E]/g, ' ').replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
    const c = state.company || {};
    const compName = c.name || c.businessName || (c.meta && c.meta.name) || 'UBIT Pro ERP';
    const isProfitReport = String(title || '').toLowerCase().includes('bill wise profit');
    const amtHeader = isProfitReport ? 'PROFIT (RS)' : 'AMOUNT (RS)';
    const rowsPerPage = 42;
    const totalPages = Math.max(1, Math.ceil(rows.length / rowsPerPage));
    const pageStreams = [];

    for (let p = 0; p < totalPages; p++) {
      const ops = [];
      const txt = (font, size, x, y, str, rgb) => {
        ops.push(`${rgb || '0.06 0.09 0.16'} rg BT /${font} ${size} Tf ${x.toFixed(2)} ${y.toFixed(2)} Td (${pdfEsc(str)}) Tj ET`);
      };
      const rectFill = (x, y, w, h, rgb) => ops.push(`${rgb} rg ${x.toFixed(2)} ${y.toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re f`);
      const lineH = (x1, x2, y, rgb, lw) => ops.push(`${lw || 0.6} w ${rgb || '0.85 0.88 0.91'} RG ${x1.toFixed(2)} ${y.toFixed(2)} m ${x2.toFixed(2)} ${y.toFixed(2)} l S`);

      rectFill(28, 788, 539.28, 25.89, '0.06 0.09 0.16');
      txt('F2', 11, 38, 797, String(title || 'REPORT').toUpperCase(), '1 1 1');
      txt('F1', 8.5, 38, 770, `${compName}  |  Filter: ${state.reportFilterPreset}  |  Rows: ${rows.length}  |  Page ${p + 1} of ${totalPages}`, '0.28 0.33 0.41');
      rectFill(28, 742, 539.28, 18, '0.93 0.95 0.97');
      txt('F2', 8, 36, 748, 'DATE', '0.06 0.09 0.16');
      txt('F2', 8, 105, 748, 'TYPE', '0.06 0.09 0.16');
      txt('F2', 8, 185, 748, 'REF', '0.06 0.09 0.16');
      txt('F2', 8, 280, 748, 'PARTY / DETAIL', '0.06 0.09 0.16');
      txt('F2', 8, 495, 748, amtHeader, '0.06 0.09 0.16');

      let y = 726;
      const start = p * rowsPerPage;
      const end = Math.min(rows.length, start + rowsPerPage);
      for (let i = start; i < end; i++) {
        const r = rows[i];
        txt('F1', 7.5, 36, y, String(r.Date || '-').slice(0, 12));
        txt('F1', 7.5, 105, y, String(r.Type || '').slice(0, 15));
        txt('F1', 7.5, 185, y, String(r.Ref || '-').slice(0, 18));
        txt('F1', 7.5, 280, y, String(r.Party || '').slice(0, 38));
        txt('F2', 7.5, 495, y, toNum(r.Amount).toFixed(2));
        lineH(28, 567, y - 4, '0.91 0.93 0.95', 0.4);
        y -= 16;
      }
      if (p === totalPages - 1) {
        const total = rows.reduce((s, r) => s + toNum(r.Amount), 0);
        txt('F2', 9, 36, Math.max(36, y - 8), `${isProfitReport ? 'TOTAL PROFIT' : 'TOTAL'} (${rows.length} rows): Rs. ${total.toFixed(2)}`, '0.06 0.09 0.16');
      }
      pageStreams.push(ops.join('\n'));
    }

    // Object layout: 1=Catalog, 2=Pages, 3=F1, 4=F2, then per page (pageObj, contentObj)
    const pageRefs = [];
    const objs = [
      '1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n',
      '', // placeholder for obj 2 (Pages)
      '3 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj\n',
      '4 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >> endobj\n'
    ];
    let nextId = 5;
    for (let p = 0; p < pageStreams.length; p++) {
      const pageId = nextId++;
      const contentId = nextId++;
      pageRefs.push(`${pageId} 0 R`);
      const st = pageStreams[p];
      objs.push(`${pageId} 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentId} 0 R >> endobj\n`);
      objs.push(`${contentId} 0 obj << /Length ${st.length} >> stream\n${st}\nendstream endobj\n`);
    }
    objs[1] = `2 0 obj << /Type /Pages /Kids [${pageRefs.join(' ')}] /Count ${pageRefs.length} >> endobj\n`;

    let pdf = '%PDF-1.4\n';
    const offsets = [0];
    objs.forEach(o => { offsets.push(pdf.length); pdf += o; });
    const xrefStart = pdf.length;
    pdf += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
    for (let i = 1; i <= objs.length; i++) pdf += String(offsets[i]).padStart(10, '0') + ' 00000 n \n';
    pdf += `trailer << /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF`;
    const bytes = new Uint8Array(pdf.length);
    for (let i = 0; i < pdf.length; i++) bytes[i] = pdf.charCodeAt(i) & 0xff;
    let bin = '';
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return { bytes, base64: btoa(bin), filename: `${String(title || 'report').replace(/[^a-zA-Z0-9_-]+/g, '_')}.pdf` };
  }

  function printCurrentReport() {
    if (window.AndroidBridge && typeof window.AndroidBridge.printPage === 'function') {
      window.AndroidBridge.printPage();
    } else {
      window.print();
    }
  }

  function exportCurrentReportPdf() {
    const title = state.lastReportTitle || state.activeReportName || 'Report';
    const rows = state.lastReportRows || [];
    const pdf = buildReportPdfBytes(title, rows);
    if (window.AndroidBridge && typeof window.AndroidBridge.sharePdf === 'function') {
      try {
        window.AndroidBridge.sharePdf(pdf.base64, pdf.filename, title, `${title} (${rows.length} rows)`);
        return;
      } catch (e) {}
    }
    const blob = new Blob([pdf.bytes], { type: 'application/pdf' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = pdf.filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { a.remove(); URL.revokeObjectURL(url); }, 1000);
    showToast(`Downloaded ${pdf.filename}`);
  }

  function exportCurrentReportExcel() {
    const title = state.lastReportTitle || state.activeReportName || 'Report';
    const rows = state.lastReportRows || [];
    const csvEsc = (v) => `"${String(v == null ? '' : v).replace(/"/g, '""')}"`;
    const header = ['Date', 'Type', 'Ref', 'Party / Detail', String(title || '').toLowerCase().includes('bill wise profit') ? 'Profit' : 'Amount', 'Extra'].map(csvEsc).join(',');
    const lines = rows.map(r => [r.Date, r.Type, r.Ref, r.Party, toNum(r.Amount).toFixed(2), r.Extra].map(csvEsc).join(','));
    const csv = '\uFEFF' + [header, ...lines].join('\r\n');
    const filename = `${String(title).replace(/[^a-zA-Z0-9_-]+/g, '_')}.csv`;
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { a.remove(); URL.revokeObjectURL(url); }, 1000);
    showToast(`Exported ${filename}`);
  }

  function renderReportModalContent() {
    const { reportName, bodyHtml } = getReportDataForActive();
    const isStockOrLoan = reportName === 'Stock Summary' || reportName === 'Stock Summary Report' || reportName === 'Low Stock Summary' || reportName === 'Item Detail Report' || reportName === 'Loan Statement';
    const presets = ['Today', 'This Month', 'Last Month', 'Current Financial Year', 'Last Financial Year', 'All Time', 'Custom Date'];
    const toolbarHtml = `
      <div class="m-report-toolbar no-print">
        ${isStockOrLoan ? `<div style="flex:1;font-size:12px;font-weight:700;color:#475569;">${esc(reportName)}</div>` : `
          <select class="m-select m-report-date-select" aria-label="Date Range" onchange="UbitMobile.setReportPreset(this.value)">
            ${presets.map(p => `<option value="${esc(p)}" ${state.reportFilterPreset === p ? 'selected' : ''}>${esc(p)}</option>`).join('')}
          </select>
        `}
        <div class="m-report-actions">
          <button type="button" class="m-report-act-btn" onclick="UbitMobile.printCurrentReport()">Print</button>
          <button type="button" class="m-report-act-btn" onclick="UbitMobile.exportCurrentReportPdf()">PDF</button>
          <button type="button" class="m-report-act-btn" onclick="UbitMobile.exportCurrentReportExcel()">Excel</button>
        </div>
      </div>
      ${(!isStockOrLoan && (state.reportFilterPreset === 'Custom Date' || state.reportFilterPreset === 'Custom')) ? `
        <div class="m-cal-dates no-print" style="margin-bottom:8px;">
          <div><label>From Date</label><input type="date" class="m-input" style="margin:0;" value="${esc(state.reportDateFrom)}" onchange="UbitMobile.setReportDateFrom(this.value)" /></div>
          <div><label>To Date</label><input type="date" class="m-input" style="margin:0;" value="${esc(state.reportDateTo)}" onchange="UbitMobile.setReportDateTo(this.value)" /></div>
        </div>
      ` : ''}
      <div class="m-report-search-wrap no-print">
        <input type="text" class="m-report-search-input" placeholder="Search ${esc(reportName)}..." value="${esc(state.reportSearchQuery || '')}" oninput="UbitMobile.onReportSearchInput(this.value)" />
      </div>
      <div id="mReportResultsContainer">${bodyHtml}</div>
    `;
    const modal = document.getElementById('mFullModal');
    const bodyEl = modal ? modal.querySelector('.m-full-body') : null;
    if (modal && !modal.classList.contains('hidden') && bodyEl && modal.dataset.reportActive === '1') {
      bodyEl.innerHTML = toolbarHtml;
    } else {
      openFullModal(reportName, toolbarHtml, '', {
        key: 'report:' + reportName,
        reportActive: true,
        restore: () => {
          state.activeReportName = reportName;
          const m = document.getElementById('mFullModal');
          if (m) m.dataset.reportActive = '0';
          renderReportModalContent();
        }
      });
      if (modal) modal.dataset.reportActive = '1';
    }
  }

  function openReport(reportName) {
    state.activeReportName = reportName;
    state.reportSearchQuery = '';
    const modal = document.getElementById('mFullModal');
    if (modal) modal.dataset.reportActive = '0';
    renderReportModalContent();
  }

  function openReportsMenu() {
    const groups = [
      { heading: 'Transaction Report', items: ['Sale Report', 'Purchase Report', 'Day Book', 'All Transactions', 'Bill Wise Profit', 'Profit & Loss (P&L)', 'Sale Aging Report', 'Purchase Aging Report', 'Cash Flow', 'Balance Sheet'] },
      { heading: 'Party Reports', items: ['Party Statement', 'Party Wise Profit & Loss', 'All Party Report', 'Sale/Purchase By Party'] },
      { heading: 'GST Reports', items: ['GSTR-1', 'GSTR-2', 'GSTR-3B', 'GST Transaction Report', 'GSTR-9', 'Sale Summary By HSN', 'SAC Report'] },
      { heading: 'Item/Stock Reports', items: ['Stock Summary Report', 'Item Wise Profit & Loss', 'Item Detail Report', 'Sales/Purchase By Item Category', 'Stock Transfer Report'] },
      { heading: 'Taxes', items: ['GST Report', 'GST Rate Report', 'TCS Receivable', 'TDS Payable', 'TDS Receivable'] },
      { heading: 'Expense Report', items: ['Expense Transaction Report', 'Expense Category Report', 'Expense Item Report'] },
      { heading: 'Bank Report', items: ['Bank Statement'] },
      { heading: 'Cash Report', items: ['Cash Statement'] },
      { heading: 'Loan Report', items: ['Loan Statement'] },
      { heading: 'Cheque Report', items: ['Cheque Statement'] }
    ];
    const html = groups.map(g => {
      const allowed = g.items.filter(n => hasReportPerm(n));
      if (allowed.length === 0) return '';
      return `
        <div class="m-report-group-title">${esc(g.heading)}</div>
        <div class="m-card" style="margin-bottom:10px;">
          ${allowed.map(n => `<button type="button" class="m-menu-row" onclick="UbitMobile.openReport('${esc(n)}')"><span class="m-menu-left">${esc(n)}</span><span>›</span></button>`).join('')}
        </div>
      `;
    }).join('') || '<div class="m-card" style="text-align:center;color:#64748b;">No reports permitted for this user.</div>';
    openFullModal('Reports', html, '', {
      key: 'reportsMenu',
      restore: () => openReportsMenu()
    });
  }

  function openCashBank() {
    const c = state.company || {};
    const banks = (c.bankAccounts || []).filter(b => b && !b.isDeleted);
    const bankBal = banks.reduce((s, b) => s + toNum(b.balance ?? b.openingBalance ?? 0), 0);
    const cashBal = toNum((c.cashInHand && c.cashInHand.balance) ?? c.cashBalance ?? 0);
    openFullModal('Cash & Bank', `
      <button type="button" class="m-cb-card" onclick="UbitMobile.openCashInHand()">
        <div style="min-width:0;flex:1;">
          <div style="font-size:14px;font-weight:700;color:#0f172a;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">Cash In-Hand</div>
          
        </div>
        <div style="display:flex;align-items:center;gap:6px;flex-shrink:0;white-space:nowrap;">
          <b style="font-size:14px;color:#0f172a;white-space:nowrap;">${fmtMoney(cashBal)}</b>
          <span style="font-size:16px;color:#64748b;">›</span>
        </div>
      </button>
      <button type="button" class="m-cb-card" onclick="UbitMobile.openBankAccounts()">
        <div style="min-width:0;flex:1;">
          <div style="font-size:14px;font-weight:700;color:#0f172a;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">Bank Accounts</div>
          <div style="font-size:11px;color:#64748b;margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${banks.length} bank${banks.length === 1 ? '' : 's'}</div>
        </div>
        <div style="display:flex;align-items:center;gap:6px;flex-shrink:0;white-space:nowrap;">
          <b style="font-size:14px;color:#0f172a;white-space:nowrap;">${fmtMoney(bankBal)}</b>
          <span style="font-size:16px;color:#64748b;">›</span>
        </div>
      </button>
    `, '', {
      key: 'cashBank',
      restore: () => openCashBank()
    });
  }

  function openCashInHand() {
    const c = state.company || {};
    const cashBal = toNum((c.cashInHand && c.cashInHand.balance) ?? c.cashBalance ?? 0);
    const cashTxns = getAllTransactions().filter(t => {
      if (t._type !== 'Payment-In') return false;
      const m = String(t.paymentMode || t.mode || 'Cash').trim().toLowerCase();
      return m === '' || m.includes('cash');
    }).slice(0, 150);
    openFullModal('Cash In-Hand', `
      <div style="padding-bottom:68px;">
        <div class="m-card">
          <div class="m-metric-lbl">Cash-In Hand</div>
          <div style="font-size:20px;font-weight:800;color:#0f172a;margin-top:4px;">${fmtMoney(cashBal)}</div>
        </div>
        ${cashTxns.map(t => `
          <div class="m-txn-card" style="cursor:pointer;" onclick="UbitMobile.editTxn('${esc(t.id)}','${esc(t._type)}')">
            <div class="m-txn-top">
              <div class="m-txn-party">${esc(t.partyName || 'Cash Receipt')}</div>
              <div class="m-txn-ref">#${esc(t.receiptNo || t.receiptNumber || t.invoiceNumber || t.voucherNo || t.number || t.id)}<br/>${fmtDate(t.date || t.createdAt)}</div>
            </div>
            <div class="m-txn-bottom" style="margin-top:6px;">
              <span class="m-txn-type-text" style="color:${getTxnTitleColor(t._type)};">${esc(t._type.toUpperCase())}</span>
              <b>${fmtMoney(t.amount ?? t.receivedAmount ?? t.paidAmount ?? t.totalAmount ?? 0)}</b>
            </div>
          </div>
        `).join('') || '<div class="m-card" style="text-align:center;color:#64748b;">No cash payments received.</div>'}
      </div>
      <div class="m-cb-sticky-footer">
        <button type="button" class="btn-primary-pill" style="width:100%;" onclick="UbitMobile.openCashBankTransferModal('cash_to_bank')">+ Add Transaction</button>
      </div>
    `, '', {
      key: 'cashInHand',
      restore: () => openCashInHand()
    });
  }

  function openBankAccounts() {
    const c = state.company || {};
    const banks = (c.bankAccounts || []).filter(b => b && !b.isDeleted);
    const defaultBank = banks.find(b => b.isDefault) || banks[0] || null;
    openFullModal('Bank Accounts', `
      <div style="padding-bottom:74px;">
        ${banks.map(b => {
          const isPrimary = defaultBank && defaultBank.id === b.id;
          return `
          <div class="m-txn-card" style="cursor:pointer;" onclick="UbitMobile.openBankAccountDetail('${esc(b.id)}')">
            <div class="m-txn-top">
              <div class="m-txn-party">${esc(b.bankName || b.name || 'Bank Account')}${isPrimary ? '<span class="m-primary-badge">Primary</span>' : ''}</div>
              <b>${fmtMoney(b.balance ?? b.openingBalance ?? 0)}</b>
            </div>
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-top:6px;">
              <div style="font-size:11px;color:#64748b;">
                ${b.accountNumber ? 'A/C: ' + esc(b.accountNumber) : 'Account'} ${b.ifsc || b.ifscCode ? '• IFSC: ' + esc(b.ifsc || b.ifscCode) : ''}
                ${b.upiId ? '<br/>UPI: ' + esc(b.upiId) : ''}
              </div>
            </div>
          </div>
        `;
        }).join('') || '<div class="m-card" style="text-align:center;color:#64748b;">No bank accounts added. Tap Add Bank below.</div>'}
      </div>
      <div class="m-cb-sticky-footer">
        <button type="button" class="btn-primary-pill" style="width:100%;" onclick="UbitMobile.openAddBankForm()">+ Add Bank</button>
      </div>
    `, '', {
      key: 'bankAccounts',
      restore: () => openBankAccounts()
    });
  }

  async function setDefaultBankAccount(bankId) {
    const c = state.company;
    if (!c || !Array.isArray(c.bankAccounts)) return;
    let foundName = '';
    c.bankAccounts.forEach(b => {
      if (!b) return;
      if (b.id === bankId) {
        b.isDefault = true;
        foundName = b.bankName || b.name || 'Bank';
      } else {
        b.isDefault = false;
      }
    });
    if (!foundName) return;
    await saveCompanyToCloud(`Set ${foundName} as primary bank`);
    showToast(`${foundName} set as Primary`);
    if (state.activeModalMeta && state.activeModalMeta.key === 'bankDetail:' + bankId) {
      openBankAccountDetail(bankId);
    } else {
      openBankAccounts();
    }
  }

  function openBankAccountDetail(bankId) {
    state.activeBankId = bankId;
    const c = state.company || {};
    const bank = (c.bankAccounts || []).find(b => b && !b.isDeleted && b.id === bankId);
    if (!bank) { openBankAccounts(); return; }
    const bName = String(bank.bankName || bank.name || 'Bank Account');
    const bNameLower = bName.toLowerCase();
    const acNo = bank.accountNumber || bank.accNo || '';
    const ifsc = bank.ifsc || bank.ifscCode || '';
    const branch = bank.branch || '';

    const banks = (c.bankAccounts || []).filter(b => b && !b.isDeleted);
    const defaultBank = banks.find(b => b.isDefault) || banks[0];
    const isDefaultBank = defaultBank && defaultBank.id === bankId;

    const transfers = (c.bankTransfers || []).filter(bt => bt && !bt.isDeleted && (
      bt.bankId === bankId ||
      bt.fromBankId === bankId ||
      bt.toBankId === bankId ||
      String(bt.fromAccount || '').toLowerCase() === bNameLower ||
      String(bt.toAccount || '').toLowerCase() === bNameLower ||
      String(bt.fromBankName || '').toLowerCase() === bNameLower ||
      String(bt.toBankName || '').toLowerCase() === bNameLower
    )).map(bt => ({ ...bt, _type: bt._type || 'Bank Transfer', _isBankTransfer: true }));

    const matchedTxns = getAllTransactions().filter(t => {
      if (t._type === 'Bank Transfer') return false;
      if (t.bankId === bankId || t.bankAccountId === bankId) return true;
      const pm = String(t.paymentMode || t.mode || '').toLowerCase();
      if (bNameLower && pm.includes(bNameLower)) return true;
      if (isDefaultBank && !t.bankId && !t.bankAccountId && !t.bankName) {
        if (/online|bank transfer|\bbank\b|upi|neft|rtgs|imps|card/.test(pm)) return true;
      }
      return false;
    });

    const combined = [...transfers, ...matchedTxns].sort((a, b) =>
      (parseMobileDate(b.date || b.createdAt).getTime() || 0) - (parseMobileDate(a.date || a.createdAt).getTime() || 0)
    );

    openFullModal(bName, `
      <div style="padding-bottom:74px;">
        <div class="m-card">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
            <div style="font-size:15px;font-weight:800;color:#0f172a;">${esc(bName)}${isDefaultBank ? '<span class="m-primary-badge">Primary</span>' : ''}</div>
          </div>
          <div style="font-size:11px;color:#475569;margin-top:3px;line-height:1.45;">
            ${acNo ? `A/C No: <b>${esc(acNo)}</b>` : 'Account No: -'}
            ${ifsc ? ` • IFSC: <b>${esc(ifsc)}</b>` : ''}
            ${branch ? `<br/>Branch: ${esc(branch)}` : ''}
            ${bank.upiId ? `<br/>UPI: <b>${esc(bank.upiId)}</b>` : ''}
          </div>
          <div style="border-top:1px solid #e2e8f0;margin-top:10px;padding-top:8px;display:flex;justify-content:space-between;align-items:center;">
            <span class="m-metric-lbl">Current Balance</span>
            <b style="font-size:18px;color:#0f172a;">${fmtMoney(bank.balance ?? bank.openingBalance ?? 0)}</b>
          </div>
        </div>
        ${combined.slice(0, 150).map(t => {
          const fromTo = (t.fromBankName && t.toBankName) ? (t.fromBankName + ' → ' + t.toBankName) : (t.fromAccount && t.toAccount ? (t.fromAccount + ' → ' + t.toAccount) : '');
          const ref = t.paymentRefNo || t.referenceNo || t.utrNo || t.receiptNo || t.voucherNo || t.billNo || t.invoiceNo || t.invoiceNumber || t.number || t.id;
          return `
          <div class="m-txn-card" ${!t._isBankTransfer ? `style="cursor:pointer;" onclick="UbitMobile.editTxn('${esc(t.id)}','${esc(t._type)}')"` : ''}>
            <div class="m-txn-top">
              <div class="m-txn-party">${esc(t.partyName || fromTo || t.description || t._type)}</div>
              <div class="m-txn-ref">#${esc(ref)}<br/>${fmtDate(t.date || t.createdAt)}</div>
            </div>
            <div class="m-txn-bottom" style="margin-top:6px;">
              <span class="m-txn-type-text" style="color:${getTxnTitleColor(t._type)};">${esc(String(t._type || 'TRANSFER').toUpperCase())}</span>
              <b>${fmtMoney(t.grandTotal ?? t.totalAmount ?? t.paidAmount ?? t.amount ?? 0)}</b>
            </div>
          </div>
        `;
        }).join('') || '<div class="m-card" style="text-align:center;color:#64748b;">No transactions recorded for this bank account.</div>'}
      </div>
      <div class="m-cb-sticky-footer">
        <button type="button" class="btn-primary-pill" style="width:100%;" onclick="UbitMobile.openCashBankTransferModal('cash_to_bank','${esc(bank.id)}')">+ Add Transaction</button>
      </div>
    `, `<button type="button" class="m-act-icon" title="Edit Bank" onclick="UbitMobile.openEditBankForm('${esc(bank.id)}')">${ICON_EDIT}</button>`, {
      key: 'bankDetail:' + bank.id,
      restore: () => openBankAccountDetail(bank.id)
    });
  }

  function openEditBankForm(bankId) {
    const c = state.company || {};
    const banks = (c.bankAccounts || []).filter(b => b && !b.isDeleted);
    const bank = banks.find(b => b.id === bankId);
    if (!bank) return;
    const defaultBank = banks.find(b => b.isDefault) || banks[0] || null;
    const isPrimary = Boolean(bank.isDefault || (defaultBank && defaultBank.id === bankId));
    openSheet(`
      <div class="m-sheet-header"><h3>Edit Bank Account</h3><button type="button" class="m-act-icon" onclick="UbitMobile.closeSheet(true)">✕</button></div>
      <form onsubmit="UbitMobile.submitEditBankForm(event,'${esc(bank.id)}')" style="display:flex;flex-direction:column;gap:8px;">
        <div><label class="m-label" style="margin-top:0;">Bank Name *</label><input id="mEditBkName" type="text" class="m-input" value="${esc(bank.bankName || bank.name || '')}" required /></div>
        <div><label class="m-label" style="margin-top:0;">Account Holder Name</label><input id="mEditBkHolder" type="text" class="m-input" value="${esc(bank.accountHolderName || '')}" /></div>
        <div><label class="m-label" style="margin-top:0;">Account Number *</label><input id="mEditBkAcNo" type="text" class="m-input" value="${esc(bank.accountNumber || bank.accNo || '')}" required /></div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
          <div><label class="m-label" style="margin-top:0;">IFSC Code</label><input id="mEditBkIfsc" type="text" class="m-input" value="${esc(bank.ifsc || bank.ifscCode || '')}" /></div>
          <div><label class="m-label" style="margin-top:0;">Balance (₹)</label><input id="mEditBkBal" type="number" step="0.01" class="m-input" value="${esc(bank.balance ?? bank.openingBalance ?? 0)}" /></div>
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
          <div><label class="m-label" style="margin-top:0;">Branch</label><input id="mEditBkBranch" type="text" class="m-input" value="${esc(bank.branch || '')}" /></div>
          <div><label class="m-label" style="margin-top:0;">UPI ID (for QR)</label><input id="mEditBkUpi" type="text" class="m-input" value="${esc(bank.upiId || bank.upi || '')}" placeholder="name@bank" /></div>
        </div>
        <label style="display:flex;align-items:center;gap:8px;font-size:13px;font-weight:600;color:#0f172a;padding:4px 0;cursor:pointer;">
          <input id="mEditBkPrimary" type="checkbox" style="width:17px;height:17px;accent-color:#0f172a;" ${isPrimary ? 'checked' : ''} />
          <span>Set as Default / Primary Bank (used for Invoice QR)</span>
        </label>
        <div style="display:flex;gap:8px;margin-top:6px;">
          <button type="button" class="btn-secondary-pill" style="flex:1;" onclick="UbitMobile.closeSheet(true)">Cancel</button>
          <button type="submit" class="btn-primary-pill" style="flex:1;">Save Changes</button>
        </div>
      </form>
    `);
  }

  async function submitEditBankForm(e, bankId) {
    e.preventDefault();
    const c = state.company;
    if (!c || !Array.isArray(c.bankAccounts)) return;
    const bank = c.bankAccounts.find(b => b && !b.isDeleted && b.id === bankId);
    if (!bank) return;
    const bankName = (document.getElementById('mEditBkName').value || '').trim();
    const accountNumber = (document.getElementById('mEditBkAcNo').value || '').trim();
    if (!bankName || !accountNumber) { showToast('Bank name and account number are required'); return; }
    const ifscVal = (document.getElementById('mEditBkIfsc').value || '').trim().toUpperCase();
    const upiVal = (document.getElementById('mEditBkUpi').value || '').trim();
    const balVal = toNum(document.getElementById('mEditBkBal').value);
    const makePrimary = Boolean(document.getElementById('mEditBkPrimary').checked);

    bank.bankName = bankName;
    bank.name = bankName;
    bank.accountHolderName = (document.getElementById('mEditBkHolder').value || '').trim();
    bank.accountNumber = accountNumber;
    bank.accNo = accountNumber;
    bank.ifsc = ifscVal;
    bank.ifscCode = ifscVal;
    bank.branch = (document.getElementById('mEditBkBranch').value || '').trim();
    bank.upiId = upiVal;
    bank.upi = upiVal;
    bank.balance = balVal;
    if (makePrimary) {
      c.bankAccounts.forEach(b => { if (b) b.isDefault = (b.id === bankId); });
    }
    await saveCompanyToCloud(`Updated bank account ${bankName}`);
    closeSheet(true);
    openBankAccountDetail(bankId);
    showToast(`Saved ${bankName}`);
  }

  function openAddBankForm() {
    openSheet(`
      <div class="m-sheet-header"><h3>Add Bank Account</h3><button type="button" class="m-act-icon" onclick="UbitMobile.closeSheet(true)">✕</button></div>
      <form onsubmit="UbitMobile.submitAddBankForm(event)" style="display:flex;flex-direction:column;gap:8px;">
        <div><label class="m-label" style="margin-top:0;">Bank Name *</label><input id="mBkName" type="text" class="m-input" placeholder="e.g. HDFC Bank" required /></div>
        <div><label class="m-label" style="margin-top:0;">Account Holder Name</label><input id="mBkHolder" type="text" class="m-input" placeholder="Account holder name" /></div>
        <div><label class="m-label" style="margin-top:0;">Account Number *</label><input id="mBkAcNo" type="text" class="m-input" placeholder="Enter account number" required /></div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
          <div><label class="m-label" style="margin-top:0;">IFSC Code</label><input id="mBkIfsc" type="text" class="m-input" placeholder="HDFC0000123" /></div>
          <div><label class="m-label" style="margin-top:0;">Opening Bal (₹)</label><input id="mBkBal" type="number" step="0.01" class="m-input" value="0" /></div>
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
          <div><label class="m-label" style="margin-top:0;">Branch</label><input id="mBkBranch" type="text" class="m-input" placeholder="Branch name" /></div>
          <div><label class="m-label" style="margin-top:0;">UPI ID</label><input id="mBkUpi" type="text" class="m-input" placeholder="name@bank" /></div>
        </div>
        <div style="display:flex;gap:8px;margin-top:6px;">
          <button type="button" class="btn-secondary-pill" style="flex:1;" onclick="UbitMobile.closeSheet(true)">Cancel</button>
          <button type="submit" class="btn-primary-pill" style="flex:1;">Save Bank</button>
        </div>
      </form>
    `);
  }

  async function submitAddBankForm(e) {
    e.preventDefault();
    const c = state.company;
    if (!c) return;
    const bankName = (document.getElementById('mBkName').value || '').trim();
    const accountNumber = (document.getElementById('mBkAcNo').value || '').trim();
    if (!bankName || !accountNumber) { showToast('Bank name and account number are required'); return; }
    const opening = toNum(document.getElementById('mBkBal').value);
    if (!Array.isArray(c.bankAccounts)) c.bankAccounts = [];
    c.bankAccounts.push({
      id: 'bank_' + Date.now(),
      bankName,
      name: bankName,
      accountHolderName: (document.getElementById('mBkHolder').value || '').trim(),
      accountNumber,
      ifsc: (document.getElementById('mBkIfsc').value || '').trim().toUpperCase(),
      ifscCode: (document.getElementById('mBkIfsc').value || '').trim().toUpperCase(),
      branch: (document.getElementById('mBkBranch').value || '').trim(),
      upiId: (document.getElementById('mBkUpi').value || '').trim(),
      openingBalance: opening,
      balance: opening
    });
    await saveCompanyToCloud(`Added bank account ${bankName}`);
    closeSheet(true);
    showToast('Bank account added');
    openBankAccounts();
  }

  function openCashBankTransferModal(defaultDir, preselectedBankId) {
    const c = state.company || {};
    const banks = (c.bankAccounts || []).filter(b => b && !b.isDeleted);
    if (banks.length === 0) {
      showToast('Please add a Bank Account first.');
      return;
    }
    const dir = defaultDir === 'bank_to_cash' ? 'bank_to_cash' : 'cash_to_bank';
    const today = new Date().toISOString().slice(0, 10);
    openSheet(`
      <div class="m-sheet-header"><h3>Cash ↔ Bank Transfer</h3><button type="button" class="m-act-icon" onclick="UbitMobile.closeSheet(true)">✕</button></div>
      <form onsubmit="UbitMobile.submitCashBankTransfer(event)" style="display:flex;flex-direction:column;gap:10px;">
        <div>
          <label class="m-label" style="margin-top:0;">Transfer Type *</label>
          <select id="mCbDir" class="m-input">
            <option value="cash_to_bank" ${dir === 'cash_to_bank' ? 'selected' : ''}>Cash to Bank (Deposit)</option>
            <option value="bank_to_cash" ${dir === 'bank_to_cash' ? 'selected' : ''}>Bank to Cash (Withdraw)</option>
          </select>
        </div>
        <div>
          <label class="m-label" style="margin-top:0;">Bank Account *</label>
          <select id="mCbBankId" class="m-input">
            ${banks.map(b => `<option value="${esc(b.id)}" ${preselectedBankId === b.id ? 'selected' : ''}>${esc(b.bankName || b.name || 'Bank')} (${fmtMoney(b.balance ?? b.openingBalance ?? 0)})</option>`).join('')}
          </select>
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
          <div>
            <label class="m-label" style="margin-top:0;">Amount (₹) *</label>
            <input id="mCbAmount" type="number" min="0.01" step="0.01" class="m-input" placeholder="0.00" required />
          </div>
          <div>
            <label class="m-label" style="margin-top:0;">Date *</label>
            <input id="mCbDate" type="date" class="m-input" value="${today}" required />
          </div>
        </div>
        <div>
          <label class="m-label" style="margin-top:0;">Notes / Reference</label>
          <input id="mCbNotes" type="text" class="m-input" placeholder="Optional narration" />
        </div>
        <div style="display:flex;gap:8px;margin-top:4px;">
          <button type="button" class="btn-secondary-pill" style="flex:1;" onclick="UbitMobile.closeSheet(true)">Cancel</button>
          <button type="submit" class="btn-primary-pill" style="flex:1;">Save Transfer</button>
        </div>
      </form>
    `);
  }

  async function submitCashBankTransfer(e) {
    e.preventDefault();
    const c = state.company;
    if (!c) return;
    const dir = (document.getElementById('mCbDir') || {}).value || 'cash_to_bank';
    const bankId = (document.getElementById('mCbBankId') || {}).value || '';
    const amount = toNum((document.getElementById('mCbAmount') || {}).value);
    const dateVal = (document.getElementById('mCbDate') || {}).value || new Date().toISOString().slice(0, 10);
    const notes = ((document.getElementById('mCbNotes') || {}).value || '').trim();
    if (amount <= 0) { showToast('Enter a valid amount'); return; }
    const bank = (c.bankAccounts || []).find(b => b && !b.isDeleted && b.id === bankId);
    if (!bank) { showToast('Select a valid bank account'); return; }

    const bankName = bank.bankName || bank.name || 'Bank';
    const curCash = toNum((c.cashInHand && c.cashInHand.balance) ?? c.cashBalance ?? 0);
    const curBank = toNum(bank.balance ?? bank.openingBalance ?? 0);
    let nextCash = curCash;
    let nextBank = curBank;
    let fromAccount = 'Cash';
    let toAccount = bankName;
    if (dir === 'cash_to_bank') {
      nextCash = Math.round((curCash - amount) * 100) / 100;
      nextBank = Math.round((curBank + amount) * 100) / 100;
      fromAccount = 'Cash';
      toAccount = bankName;
    } else {
      nextCash = Math.round((curCash + amount) * 100) / 100;
      nextBank = Math.round((curBank - amount) * 100) / 100;
      fromAccount = bankName;
      toAccount = 'Cash';
    }

    c.cashBalance = nextCash;
    if (c.cashInHand && typeof c.cashInHand === 'object') c.cashInHand.balance = nextCash;
    bank.balance = nextBank;

    if (!Array.isArray(c.bankTransfers)) c.bankTransfers = [];
    const seq = c.bankTransfers.length + 1;
    const voucherNo = 'BT/26-27/' + String(seq).padStart(3, '0');
    c.bankTransfers.push({
      id: 'bt_' + Date.now(),
      voucherNo,
      number: voucherNo,
      date: dateVal,
      amount,
      totalAmount: amount,
      grandTotal: amount,
      paidAmount: amount,
      balanceDue: 0,
      direction: dir,
      fromAccount,
      toAccount,
      bankId: bank.id,
      bankName,
      paymentMode: dir === 'cash_to_bank' ? 'Cash' : 'Bank',
      partyName: dir === 'cash_to_bank' ? `Cash to ${bankName}` : `${bankName} to Cash`,
      status: 'PAID',
      notes,
      createdAt: new Date().toISOString(),
      createdBy: (state.user && state.user.username) || 'Mobile'
    });

    await saveCompanyToCloud(`${fromAccount} to ${toAccount} transfer ${fmtMoney(amount)}`);
    closeSheet(true);
    if (dir === 'cash_to_bank') openCashInHand();
    else openBankAccounts();
    showToast(`Transferred ${fmtMoney(amount)} (${fromAccount} → ${toAccount})`);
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

    const bal = getPartyBalance(p);
    const pCode = getPartyCode(p);
    const balLabel = Math.abs(bal) < 0.005
      ? `Balance Clear: ${fmtMoney(0)}`
      : (bal > 0 ? `Receivable: ${fmtMoney(bal)}` : `Payable: ${fmtMoney(Math.abs(bal))}`);
    const creditTxt = toNum(p.creditLimit) > 0 ? `Credit Limit: ${fmtMoney(p.creditLimit)}` : 'No Credit Limit Set';

    let txns = getAllTransactions().filter(t => t.partyId === id || t.fromPartyId === id || t.toPartyId === id || (p.name && t.partyName === p.name));
    if (state.partySelectedFilters.length > 0) {
      txns = txns.filter(t => state.partySelectedFilters.includes(t._type));
    }
    const q = state.partySearchQuery.trim().toLowerCase();
    if (q) {
      txns = txns.filter(t =>
        String(t._type || '').toLowerCase().includes(q) ||
        String(t.invoiceNo || t.invoiceNumber || t.billNo || t.billNumber || t.orderNo || t.orderNumber || t.quotationNo || t.estimateNo || t.challanNo || t.receiptNo || t.receiptNumber || t.voucherNo || t.number || t.id || '').toLowerCase().includes(q) ||
        String(t.notes || '').toLowerCase().includes(q)
      );
    }

    const filterCount = state.partySelectedFilters.length;
    const rightBtns = `
      <div style="display:flex;align-items:center;gap:4px;">
        <button type="button" class="m-act-icon" title="Edit Party" onclick="UbitMobile.openPartyForm('${esc(p.id)}')">${ICON_EDIT}</button>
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
            <div style="min-width:0;flex:1;">
              <div style="display:flex;align-items:center;gap:6px;flex-wrap:nowrap;min-width:0;">
                ${pCode ? `<span class="m-party-code-badge" style="flex-shrink:0;white-space:nowrap;">Code: ${esc(pCode)}</span>` : ''}
                <span style="font-size:14px;font-weight:700;color:#0f172a;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0;">${esc(p.name)}</span>
              </div>
              ${p.gstin ? `<div style="font-size:11px;color:#64748b;margin-top:2px;font-family:monospace;">GSTIN: ${esc(p.gstin)}</div>` : ''}
              ${p.phone
                ? `<div style="font-size:12px;color:#475569;margin-top:3px;">${esc(p.phone)}</div>`
                : `<button type="button" style="border:none;background:none;padding:2px 0;color:#0f172a;font-size:12px;font-weight:700;text-decoration:underline;cursor:pointer;margin-top:2px;" onclick="UbitMobile.openPartyForm('${esc(p.id)}')">Add Phone</button>`
              }
            </div>
            <div style="text-align:right;flex-shrink:0;">
              <div style="font-size:12px;font-weight:700;color:${bal > 0.005 ? '#039855' : bal < -0.005 ? '#d92d20' : '#0f172a'};">${balLabel}</div>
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
          const total = toNum(t.grandTotal ?? t.totalAmount ?? t.amount ?? 0);
          const paid = toNum(t.receivedAmount ?? t.paidAmount ?? 0);
          const balVal = t.balanceDue != null ? toNum(t.balanceDue) : Math.max(0, total - paid);
          const isPay = t._type === 'Payment-In' || t._type === 'Payment-Out';
          const ref = t.invoiceNo || t.invoiceNumber || t.billNo || t.billNumber || t.orderNo || t.orderNumber || t.quotationNo || t.estimateNo || t.challanNo || t.receiptNo || t.receiptNumber || t.voucherNo || t.number || t.id || '-';
          const status = t.status || (t._type === 'Sale Order' ? 'OPEN' : isPay ? (balVal <= 0 ? 'USED' : 'UNUSED') : (balVal <= 0 ? 'PAID' : paid > 0 ? 'PARTIAL' : 'UNPAID'));
          const pillCls = status.toUpperCase().includes('PAID') && !status.toUpperCase().includes('UNPAID') ? 'paid' : status.toUpperCase().includes('UNPAID') ? 'unpaid' : '';
          return `
            <div class="m-txn-card" style="cursor:pointer;" onclick="UbitMobile.editTxn('${esc(t.id)}','${esc(t._type)}')">
              <div class="m-txn-top" style="align-items:flex-start;margin-bottom:8px;">
                <div class="m-txn-party" style="color:${getTxnTitleColor(t._type)};">${esc(t._type)}</div>
                <div class="m-txn-ref">#${esc(ref)}<br/>${fmtDate(t.date || t.createdAt)}<div class="m-txn-status-text" style="color:${pillCls === 'paid' ? '#059669' : pillCls === 'unpaid' ? '#dc2626' : '#475569'};margin-top:2px;">${esc(String(status).toUpperCase())}</div></div>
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
                <div class="m-card-actions" onclick="event.stopPropagation()">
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
    const pKey = 'partyDetail:' + partyId;
    pushCurrentModalIfOpen(pKey);
    state.partyDetailId = partyId;
    state.partySearchQuery = '';
    state.partySelectedFilters = [];
    state.partyPendingFilters = [];
    state.activeModalMeta = {
      key: pKey,
      restore: () => {
        state.partyDetailId = partyId;
        renderPartyDetailContent();
      }
    };
    const m = document.getElementById('mFullModal');
    m.dataset.reportActive = '0';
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
      <div class="m-sheet-scroll">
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

  async function buildReminderImageDataUrl(party, bal) {
    const c = state.company || {};
    const compName = c.name || c.businessName || (c.meta && c.meta.name) || 'UBIT Pro ERP';
    const isRec = bal >= 0;
    const absBal = Math.abs(bal);
    const asOn = new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
    const canvas = document.createElement('canvas');
    canvas.width = 720;
    canvas.height = 460;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, 720, 460);
    ctx.fillStyle = '#10263c';
    ctx.fillRect(0, 0, 720, 108);

    const drawLogoAndFinish = (img) => {
      if (img) {
        ctx.save();
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(28, 20, 68, 68);
        ctx.drawImage(img, 32, 24, 60, 60);
        ctx.restore();
      }
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 26px Inter, Arial, sans-serif';
      ctx.fillText(String(compName).slice(0, 32), img ? 114 : 32, 54);
      ctx.fillStyle = '#cbd5e1';
      ctx.font = '600 15px Inter, Arial, sans-serif';
      ctx.fillText('PAYMENT REMINDER', img ? 114 : 32, 82);

      ctx.fillStyle = '#64748b';
      ctx.font = '600 15px Inter, Arial, sans-serif';
      ctx.fillText('PARTY NAME', 36, 158);
      ctx.fillStyle = '#0f172a';
      ctx.font = 'bold 26px Inter, Arial, sans-serif';
      ctx.fillText(String(party.name || '').slice(0, 36), 36, 194);
      if (party.phone) {
        ctx.fillStyle = '#475569';
        ctx.font = '500 16px Inter, Arial, sans-serif';
        ctx.fillText('Phone: ' + party.phone, 36, 222);
      }

      ctx.fillStyle = isRec ? '#ecfdf3' : '#fef3f2';
      ctx.strokeStyle = isRec ? '#039855' : '#d92d20';
      ctx.lineWidth = 2;
      ctx.fillRect(36, 250, 648, 122);
      ctx.strokeRect(36, 250, 648, 122);

      ctx.fillStyle = isRec ? '#039855' : '#d92d20';
      ctx.font = 'bold 17px Inter, Arial, sans-serif';
      ctx.fillText(isRec ? 'PENDING RECEIVABLE AMOUNT' : 'PENDING PAYABLE AMOUNT', 60, 290);
      ctx.font = 'bold 42px Inter, Arial, sans-serif';
      ctx.fillText(fmtMoney(absBal), 60, 344);

      ctx.fillStyle = '#475569';
      ctx.font = '600 16px Inter, Arial, sans-serif';
      ctx.fillText(`As on Date: ${asOn}`, 36, 418);
      ctx.fillStyle = '#94a3b8';
      ctx.font = '500 14px Inter, Arial, sans-serif';
      ctx.fillText('Generated by UBIT Pro ERP', 490, 418);
      return canvas.toDataURL('image/png');
    };

    return new Promise(resolve => {
      const logoSrc = (c.logo && String(c.logo).startsWith('data:')) ? c.logo : './assets/ubit-logo.png';
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => resolve(drawLogoAndFinish(img));
      img.onerror = () => resolve(drawLogoAndFinish(null));
      img.src = logoSrc;
    });
  }

  async function sendPartyReminder(partyId) {
    const p = ((state.company && state.company.parties) || []).find(x => x.id === partyId);
    if (!p) return;
    const bal = getPartyBalance(p);
    if (Math.abs(bal) < 0.005) { showToast('Balance is clear'); return; }
    const asOn = new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
    const dataUrl = await buildReminderImageDataUrl(p, bal);
    const label = bal >= 0 ? 'Receivable' : 'Payable';
    const msg = `Payment Reminder\nParty: ${p.name}\nPending ${label}: ${fmtMoney(Math.abs(bal))}\nAs on: ${asOn}`;
    const waPhone = formatWhatsAppPhone(p.phone);
    const waUrl = `https://wa.me/${waPhone}?text=${encodeURIComponent(msg)}`;
    window.__ubitLastReminderDataUrl = dataUrl;
    window.__ubitLastReminderMsg = msg;
    window.__ubitLastReminderName = `${String(p.name || 'party').replace(/[^a-z0-9]/gi, '_')}_reminder.png`;

    openSheet(`
      <div class="m-sheet-header"><h3>Send Reminder</h3><button type="button" class="m-act-icon" onclick="UbitMobile.closeSheet(true)">✕</button></div>
      <div style="text-align:center;margin-bottom:12px;">
        <img src="${dataUrl}" alt="Reminder Card" style="width:100%;border-radius:10px;border:1px solid #cbd5e1;" />
      </div>
      <div style="display:flex;flex-direction:column;gap:8px;">
        <a href="${waUrl}" target="_blank" rel="noopener" class="btn-primary-pill" style="text-align:center;text-decoration:none;display:block;" onclick="UbitMobile.closeSheet(true)">${waPhone ? 'Send via WhatsApp (' + esc(p.phone) + ')' : 'Open WhatsApp Reminder'}</a>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
          <button type="button" class="btn-secondary-pill" onclick="UbitMobile.shareLastReminderImage()">Share Image</button>
          <a href="${dataUrl}" download="${esc(window.__ubitLastReminderName)}" class="btn-secondary-pill" style="text-align:center;text-decoration:none;display:flex;align-items:center;justify-content:center;">Download Image</a>
        </div>
      </div>
    `);
  }

  async function shareLastReminderImage() {
    const dataUrl = window.__ubitLastReminderDataUrl;
    if (!dataUrl) return;
    try {
      const res = await fetch(dataUrl);
      const blob = await res.blob();
      const file = new File([blob], window.__ubitLastReminderName || 'reminder.png', { type: 'image/png' });
      if (navigator.share && (!navigator.canShare || navigator.canShare({ files: [file] }))) {
        await navigator.share({ files: [file], title: 'Payment Reminder', text: window.__ubitLastReminderMsg || '' });
        return;
      }
      if (navigator.share) {
        await navigator.share({ title: 'Payment Reminder', text: window.__ubitLastReminderMsg || '' });
        return;
      }
    } catch (e) {
      if (e && e.name === 'AbortError') return;
    }
    showToast('Use Download Image or Send via WhatsApp');
  }

  function sharePartyStatement(partyId) {
    state.stmtPartyId = partyId;
    const p = ((state.company && state.company.parties) || []).find(x => x.id === partyId);
    if (!p) return;
    openFullModal(`${p.name} — Statement`, '<div id="mStmtBody"></div>', '', {
      key: 'partyStmt:' + partyId,
      restore: () => sharePartyStatement(partyId)
    });
    renderPartyStatementContent();
  }

  function renderPartyStatementContent() {
    const body = document.getElementById('mStmtBody');
    if (!body) return;
    const c = state.company || {};
    const p = (c.parties || []).find(x => x.id === state.stmtPartyId);
    if (!p) return;
    const allPartyTxns = getAllTransactions().filter(t => t.partyId === p.id || t.fromPartyId === p.id || t.toPartyId === p.id || (p.name && t.partyName === p.name));
    const txns = filterByDateRange(allPartyTxns, state.stmtPreset, state.stmtDateFrom, state.stmtDateTo);
    const bal = getPartyBalance(p);
    const compName = c.name || c.businessName || 'UBIT Pro ERP';
    const rangeLabel = state.stmtPreset === 'Custom'
      ? `${state.stmtDateFrom || 'Start'} to ${state.stmtDateTo || 'Today'}`
      : state.stmtPreset;
    const totalAmt = txns.reduce((s, t) => s + toNum(t.grandTotal ?? t.totalAmount ?? t.amount ?? 0), 0);
    const waPhone = formatWhatsAppPhone(p.phone);
    const msg = `${compName}\nStatement for ${p.name}\nPeriod: ${rangeLabel}\nTransactions: ${txns.length}\nTotal Volume: ${fmtMoney(totalAmt)}\nCurrent Balance: ${fmtMoney(Math.abs(bal))} (${bal >= 0 ? 'Receivable' : 'Payable'})`;
    const waUrl = `https://wa.me/${waPhone}?text=${encodeURIComponent(msg)}`;
    window.__ubitLastStmtText = msg;

    body.innerHTML = `
      <div style="padding-bottom:16px;">
        ${renderCalendarFilterBar(state.stmtPreset, state.stmtDateFrom, state.stmtDateTo, 'UbitMobile.setStmtPreset', 'UbitMobile.setStmtFrom', 'UbitMobile.setStmtTo')}
        <div class="m-pdf-sheet" id="mPrintArea">
          <div style="background:#10263c;color:#fff;padding:10px 12px;border-radius:6px 6px 0 0;margin:-16px -16px 12px -16px;display:flex;justify-content:space-between;align-items:center;">
            <strong style="font-size:12px;">PARTY STATEMENT</strong>
            <span style="font-size:10px;">${esc(rangeLabel)}</span>
          </div>
          <div style="font-size:15px;font-weight:800;color:#0f172a;">${esc(compName)}</div>
          <div style="font-size:12px;color:#475569;margin-bottom:10px;">Party: <b>${esc(p.name)}</b> ${p.phone ? '• ' + esc(p.phone) : ''}</div>
          <div style="display:flex;justify-content:space-between;padding:8px 10px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;margin-bottom:10px;font-size:12px;">
            <span>Current Balance</span>
            <b class="${bal > 0.005 ? 'm-bal-receivable' : bal < -0.005 ? 'm-bal-payable' : ''}">${fmtMoney(Math.abs(bal))} ${bal > 0.005 ? 'Receivable' : bal < -0.005 ? 'Payable' : 'Clear'}</b>
          </div>
          ${txns.length ? `
            <table style="width:100%;border-collapse:collapse;font-size:11px;">
              <thead>
                <tr style="background:#f1f5f9;text-align:left;">
                  <th style="padding:6px;">Date</th>
                  <th style="padding:6px;">Type</th>
                  <th style="padding:6px;">Ref</th>
                  <th style="padding:6px;text-align:right;">Amount</th>
                </tr>
              </thead>
              <tbody>
                ${txns.map(t => `
                  <tr style="border-bottom:1px solid #e2e8f0;">
                    <td style="padding:6px;">${fmtDate(t.date || t.createdAt)}</td>
                    <td style="padding:6px;">${esc(t._type)}</td>
                    <td style="padding:6px;">${esc(t.invoiceNo || t.billNo || t.receiptNo || t.voucherNo || t.number || '-')}</td>
                    <td style="padding:6px;text-align:right;font-weight:700;">${fmtMoney(t.grandTotal ?? t.totalAmount ?? t.amount ?? 0)}</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          ` : '<div style="text-align:center;color:#64748b;padding:18px;">No transactions in selected date range.</div>'}
        </div>
        <div class="m-pdf-actions-bar no-print">
          <a href="${waUrl}" target="_blank" rel="noopener" class="m-web-btn-save" style="flex:1;text-align:center;text-decoration:none;white-space:nowrap;font-size:11px;padding:10px 6px;">WhatsApp</a>
          <button type="button" class="m-web-btn-cancel" style="flex:1;white-space:nowrap;font-size:11px;padding:10px 6px;" onclick="UbitMobile.shareLastStmt()">Share</button>
          <button type="button" class="m-web-btn-cancel" style="flex:1;white-space:nowrap;font-size:11px;padding:10px 6px;" onclick="window.AndroidBridge && window.AndroidBridge.printPage ? window.AndroidBridge.printPage() : window.print()">Print / PDF</button>
        </div>
      </div>
    `;
  }

  function shareLastStmt() {
    const txt = window.__ubitLastStmtText || '';
    if (navigator.share) navigator.share({ title: 'Party Statement', text: txt }).catch(() => {});
    else if (navigator.clipboard) { navigator.clipboard.writeText(txt); showToast('Statement copied'); }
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

  function openEditCompanyForm() {
    const c = state.company || {};
    const m = c.meta || c;
    openFullModal('Edit Company Details', `
      <form onsubmit="UbitMobile.submitEditCompanyForm(event)" class="m-card" style="display:flex;flex-direction:column;gap:10px;">
        <div>
          <label class="m-label" style="margin-top:0;">Business / Company Name *</label>
          <input id="mEdCompName" type="text" class="m-input" value="${esc(c.name || c.businessName || m.name || '')}" required />
        </div>
        <div>
          <label class="m-label" style="margin-top:0;">Phone Number</label>
          <input id="mEdCompPhone" type="tel" class="m-input" value="${esc(c.phone || m.phone || '')}" />
        </div>
        <div>
          <label class="m-label" style="margin-top:0;">Email</label>
          <input id="mEdCompEmail" type="email" class="m-input" value="${esc(c.email || m.email || '')}" />
        </div>
        <div>
          <label class="m-label" style="margin-top:0;">GSTIN</label>
          <input id="mEdCompGstin" type="text" class="m-input" value="${esc(c.gstin || m.gstin || '')}" />
        </div>
        <div>
          <label class="m-label" style="margin-top:0;">State</label>
          <input id="mEdCompState" type="text" class="m-input" value="${esc(c.state || m.state || 'Tamil Nadu')}" />
        </div>
        <div>
          <label class="m-label" style="margin-top:0;">Address</label>
          <textarea id="mEdCompAddr" class="m-input" rows="2">${esc(c.address || m.address || '')}</textarea>
        </div>
        <button type="submit" class="btn-primary-pill" style="width:100%;margin-top:6px;">Save Company Details</button>
      </form>
    `);
  }

  async function submitEditCompanyForm(e) {
    e.preventDefault();
    const c = state.company;
    if (!c) return;
    const name = (document.getElementById('mEdCompName').value || '').trim();
    if (!name) return;
    const phone = (document.getElementById('mEdCompPhone').value || '').trim();
    const email = (document.getElementById('mEdCompEmail').value || '').trim();
    const gstin = (document.getElementById('mEdCompGstin').value || '').trim().toUpperCase();
    const st = (document.getElementById('mEdCompState').value || '').trim();
    const addr = (document.getElementById('mEdCompAddr').value || '').trim();
    c.name = name; c.businessName = name; c.phone = phone; c.email = email; c.gstin = gstin; c.state = st; c.address = addr;
    if (c.meta && typeof c.meta === 'object') {
      c.meta.name = name; c.meta.phone = phone; c.meta.email = email; c.meta.gstin = gstin; c.meta.state = st; c.meta.address = addr;
    }
    const idxEntry = state.companiesIndex.find(x => x && x.id === state.activeCompanyId);
    if (idxEntry) { idxEntry.name = name; idxEntry.businessName = name; }
    const nameEl = document.getElementById('mCompanyName');
    if (nameEl) nameEl.textContent = name;
    await saveCompanyToCloud('Updated company details');
    closeFullModal();
    showToast('Company details updated');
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
    const transfers = (c.stockTransfers || []).filter(t => t && !t.isDeleted);
    openFullModal('Godown Management', `
      <div class="m-card">
        <div class="m-card-title"><span>Godowns (${gds.length})</span></div>
        ${gds.map(g => `<div class="m-menu-row"><span class="m-menu-left">${esc(g.name || 'Main Godown')}</span><span style="font-size:11px;color:#64748b;">${esc(g.location || 'Primary')}</span></div>`).join('') || '<div style="color:#64748b;">Default Main Godown active.</div>'}
      </div>
      <div class="m-card" style="margin-top:10px;">
        <div class="m-card-title"><span>Godown Transfers (${transfers.length})</span></div>
        ${transfers.map(t => `
          <div class="m-txn-card" style="margin:8px 0;">
            <div class="m-txn-top">
              <div class="m-txn-party">${esc(t.challanNo || t.transferNo || 'Transfer')}</div>
              <div class="m-txn-ref">${fmtDate(t.date)}</div>
            </div>
            <div style="font-size:11.5px;color:#475569;margin-top:4px;">${esc(t.fromGodown || '-')} → ${esc(t.toGodown || '-')}</div>
            <div style="font-size:11px;color:#64748b;margin-top:2px;">${esc(t.itemName || (t.items && t.items.length ? t.items.length + ' item(s)' : '-'))}${t.vehicleNo ? ' • Veh: ' + esc(t.vehicleNo) : ''}${t.ewayBillNo ? ' • E-Way: ' + esc(t.ewayBillNo) : ''}</div>
            <button type="button" class="m-action-pill" style="margin-top:8px;width:100%;" onclick="UbitMobile.printGodownTransfer('${esc(t.id || t.challanNo || '')}')">Print Transfer Challan</button>
          </div>
        `).join('') || '<div style="color:#64748b;font-size:12px;">No stock transfers recorded.</div>'}
      </div>
    `);
  }

  function printGodownTransfer(transferId) {
    const c = state.company || {};
    const t = (c.stockTransfers || []).find(x => x && (x.id === transferId || x.challanNo === transferId));
    if (!t) { showToast('Transfer not found'); return; }
    if (typeof window.__ubitBuildGodownTransferHtml !== 'function') {
      showToast('Print engine loading...');
      return;
    }
    const html = window.__ubitBuildGodownTransferHtml(t, c);
    if (window.UbitMobileInvoice && typeof window.UbitMobileInvoice.printInvoiceHtml === 'function') {
      window.UbitMobileInvoice.printInvoiceHtml(html, 'Godown Transfer Challan');
      return;
    }
    if (window.AndroidBridge && typeof window.AndroidBridge.printPage === 'function') {
      window.AndroidBridge.printPage();
    } else {
      window.print();
    }
  }

  function openManufacture() {
    const c = state.company || {};
    const list = (c.manufactureEntries || []).filter(m => m && !m.isDeleted);
    openFullModal('Manufacture / BOM', list.map(m => `
      <div class="m-txn-card">
        <div class="m-txn-top">
          <div class="m-txn-party">${esc(m.retailItemName || m.productName || m.itemName || 'Finished Good')}</div>
          <div class="m-txn-ref">${esc(m.entryNo || '')}<br/>${fmtDate(m.date)}</div>
        </div>
        <div style="font-size:11.5px;color:#475569;margin-top:4px;">Produced: <b>${Number(m.retailQty || m.qty || m.quantity || 0)} ${esc(m.retailUnit || 'PCS')}</b> &nbsp;•&nbsp; Total: <b>${fmtMoney(m.totalCost || 0)}</b></div>
        <div style="font-size:11px;color:#64748b;margin-top:2px;">Per Pc Value: <b>${fmtMoney(m.avgCostPerPcs || 0)}</b> &nbsp;•&nbsp; Godown: ${esc(m.godown || 'Main Godown')}</div>
        <button type="button" class="m-action-pill" style="margin-top:8px;width:100%;" onclick="UbitMobile.printManufactureReceipt('${esc(m.id || m.entryNo || '')}')">Print Manufacture Receipt</button>
      </div>
    `).join('') || '<div class="m-card">No manufacturing entries recorded.</div>');
  }

  function printManufactureReceipt(entryId) {
    const c = state.company || {};
    const m = (c.manufactureEntries || []).find(x => x && (x.id === entryId || x.entryNo === entryId));
    if (!m) { showToast('Manufacture entry not found'); return; }
    if (typeof window.__ubitBuildManufactureReceiptHtml !== 'function') {
      showToast('Print engine loading...');
      return;
    }
    const html = window.__ubitBuildManufactureReceiptHtml(m, c);
    if (window.UbitMobileInvoice && typeof window.UbitMobileInvoice.printInvoiceHtml === 'function') {
      window.UbitMobileInvoice.printInvoiceHtml(html, 'Manufacture Receipt');
      return;
    }
    if (window.AndroidBridge && typeof window.AndroidBridge.printPage === 'function') {
      window.AndroidBridge.printPage();
    } else {
      window.print();
    }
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

  function previewTxnAsChallan(id, type) {
    previewTxn(id, type, 'Delivery Challan');
  }

  async function duplicateTxn(id, type) {
    const c = state.company || {};
    const keys = ['sales', 'transactions', 'saleOrders', 'quotations', 'estimates', 'proformaInvoices', 'proformas', 'deliveryChallans', 'creditNotes', 'purchases', 'purchaseOrders', 'debitNotes', 'paymentsIn', 'paymentsOut', 'expenses'];
    let source = null;
    for (const k of keys) {
      const arr = c[k];
      if (Array.isArray(arr)) {
        const found = arr.find(x => x && x.id === id);
        if (found) { source = found; break; }
      }
    }
    if (!source) { showToast('Transaction not found'); return; }
    const copy = JSON.parse(JSON.stringify(source));
    delete copy.id;
    delete copy.isDeleted;
    delete copy.deletedAt;
    delete copy.invoiceNo;
    delete copy.invoiceNumber;
    delete copy.billNo;
    delete copy.orderNo;
    delete copy.quotationNo;
    delete copy.challanNo;
    delete copy.receiptNo;
    delete copy.voucherNo;
    delete copy.noteNo;
    delete copy.number;
    delete copy.linkedInvoices;
    openTxnForm(type, copy.partyId || '', null, { duplicateFrom: copy });
    showToast('Opened as new ' + type + ' — verify number & save');
  }

  async function cancelTxn(id, type) {
    const c = state.company || {};
    const keys = ['sales', 'transactions', 'purchases', 'saleOrders', 'purchaseOrders'];
    let target = null;
    for (const k of keys) {
      const arr = c[k];
      if (Array.isArray(arr)) {
        const found = arr.find(x => x && x.id === id);
        if (found) { target = found; break; }
      }
    }
    if (!target) { showToast('Transaction not found'); return; }
    const isCancelled = String(target.status || '').toUpperCase() === 'CANCELLED';
    if (!confirm(isCancelled ? `Restore this cancelled ${type}?` : `Cancel this ${type}?`)) return;
    target.status = isCancelled ? (toNum(target.balanceDue) <= 0 ? 'PAID' : 'UNPAID') : 'CANCELLED';
    await saveCompanyToCloud(`${isCancelled ? 'Restored' : 'Cancelled'} ${type}`);
    renderCurrentTab();
    showToast(isCancelled ? `${type} restored` : `${type} cancelled`);
  }

  function convertTxnToReturn(id, type) {
    const nt = _normMobTxnType(type);
    const t = getAllTransactions().find(x => x.id === id && (x._type === type || _normMobTxnType(x._type) === nt))
      || getAllTransactions().find(x => x.id === id);
    if (!t) return;
    const isSale = nt === 'sale' || String(type || '').toLowerCase().includes('sale');
    if (isSale) {
      openTxnForm('Credit Note', t.partyId || '');
    } else {
      openTxnForm('Debit Note', t.partyId || '');
    }
  }

  let _bulkStatusMode = 'active';
  let _bulkStatusSelected = [];

  function openBulkItemStatusModal(mode) {
    _bulkStatusMode = mode === 'inactive' ? 'inactive' : 'active';
    _bulkStatusSelected = [];
    renderBulkItemStatusModal();
  }

  function renderBulkItemStatusModal(searchQ) {
    const c = state.company || {};
    const q = String(searchQ || '').trim().toLowerCase();
    const items = (c.items || []).filter(i => i && !i.isDeleted && (!q || String(i.name || '').toLowerCase().includes(q) || String(i.code || '').toLowerCase().includes(q)));
    const isInactiveMode = _bulkStatusMode === 'inactive';
    const title = isInactiveMode ? 'Bulk Inactive Items' : 'Bulk Active Items';
    openSheet(`
      <div class="m-sheet-header"><h3>${title}</h3><button type="button" class="m-act-icon" onclick="UbitMobile.closeSheet(true)">✕</button></div>
      <div class="m-search-box" style="margin-bottom:8px;">
        <input type="text" placeholder="Search items..." value="${esc(searchQ || '')}" oninput="UbitMobile.renderBulkItemStatusModal(this.value)" />
      </div>
      <label class="m-filter-row" style="font-weight:700;border-bottom:2px solid #e2e8f0;">
        <span>Select All (${items.length})</span>
        <input type="checkbox" style="width:18px;height:18px;accent-color:#0f172a;" onchange="UbitMobile.toggleAllBulkStatusItems(this.checked)" />
      </label>
      <div class="m-sheet-scroll">
        ${items.map(it => {
          const curInactive = it.isActive === false || String(it.status || '').toLowerCase() === 'inactive';
          return `
            <label class="m-filter-row">
              <span style="min-width:0;overflow:hidden;text-overflow:ellipsis;">${esc(it.name)} <span style="font-size:10px;color:${curInactive ? '#dc2626' : '#059669'};">(${curInactive ? 'Inactive' : 'Active'})</span></span>
              <input type="checkbox" class="m-bulk-st-chk" value="${esc(it.id)}" style="width:18px;height:18px;accent-color:#0f172a;flex-shrink:0;" ${_bulkStatusSelected.includes(it.id) ? 'checked' : ''} onchange="UbitMobile.toggleBulkStatusItem('${esc(it.id)}', this.checked)" />
            </label>
          `;
        }).join('') || '<div style="padding:16px;text-align:center;color:#64748b;">No items found.</div>'}
      </div>
      <div class="m-sheet-footer">
        <button type="button" class="btn-secondary-pill" onclick="UbitMobile.closeSheet(true)">Cancel</button>
        <button type="button" class="btn-primary-pill" onclick="UbitMobile.submitBulkItemStatus()">Save as ${isInactiveMode ? 'Inactive' : 'Active'}</button>
      </div>
    `);
  }

  function toggleBulkStatusItem(id, checked) {
    if (checked && !_bulkStatusSelected.includes(id)) _bulkStatusSelected.push(id);
    if (!checked) _bulkStatusSelected = _bulkStatusSelected.filter(x => x !== id);
  }

  function toggleAllBulkStatusItems(checked) {
    const chks = document.querySelectorAll('.m-bulk-st-chk');
    chks.forEach(ch => {
      ch.checked = checked;
      toggleBulkStatusItem(ch.value, checked);
    });
  }

  async function submitBulkItemStatus() {
    if (_bulkStatusSelected.length === 0) { showToast('Select at least one item'); return; }
    const makeActive = _bulkStatusMode === 'active';
    const c = state.company || {};
    (c.items || []).forEach(it => {
      if (it && _bulkStatusSelected.includes(it.id)) {
        it.isActive = makeActive;
        it.status = makeActive ? 'Active' : 'Inactive';
      }
    });
    await saveCompanyToCloud(`Bulk marked ${_bulkStatusSelected.length} items ${makeActive ? 'Active' : 'Inactive'}`);
    closeSheet(true);
    renderCurrentTab();
    showToast(`${_bulkStatusSelected.length} item(s) marked ${makeActive ? 'Active' : 'Inactive'}`);
  }

  function openItemDetail(itemId) {
    const c = state.company || {};
    const it = (c.items || []).find(x => x && x.id === itemId);
    if (!it) return;
    const stock = Number(it.stock ?? it.openingStock ?? 0);
    const reserved = Number(it.reservedQty || 0);
    const avail = stock - reserved;
    const isInactive = it.isActive === false || String(it.status || '').toLowerCase() === 'inactive';
    const itemNameLower = String(it.name || '').trim().toLowerCase();

    const matchedTxns = getAllTransactions().filter(t => {
      if (!Array.isArray(t.items)) return false;
      return t.items.some(row => {
        if (!row) return false;
        if (row.itemId && row.itemId === it.id) return true;
        if (row.id && row.id === it.id) return true;
        if (row.name && String(row.name).trim().toLowerCase() === itemNameLower) return true;
        return false;
      });
    });

    const editBtnHtml = `<button type="button" class="m-web-btn-save" style="padding:5px 12px;font-size:12px;" onclick="UbitMobile.openItemForm('${esc(it.id)}')">Edit</button>`;
    const txnRowsHtml = matchedTxns.map(t => {
      const row = (t.items || []).find(r => (r.itemId === it.id) || (r.id === it.id) || (String(r.name || '').trim().toLowerCase() === itemNameLower)) || {};
      const qty = toNum(row.qty ?? row.quantity ?? 0);
      const rate = toNum(row.price ?? row.rate ?? row.unitPrice ?? 0);
      const amt = toNum(row.total ?? row.amount ?? (qty * rate));
      const ref = t.invoiceNo || t.billNo || t.orderNo || t.quotationNo || t.challanNo || t.receiptNo || t.voucherNo || t.number || t.id;
      const titleColor = getTxnTitleColor(t._type);
      return `
        <div class="m-txn-card" style="cursor:pointer;" onclick="UbitMobile.editTxn('${esc(t.id)}','${esc(t._type)}')">
          <div class="m-txn-top">
            <div class="m-txn-party">${esc(t.partyName || t.customerName || t.supplierName || 'Cash / Walk-in')}</div>
            <div class="m-txn-ref">#${esc(ref)}<br/>${fmtDate(t.date || t.createdAt)}</div>
          </div>
          <div class="m-txn-mid">
            <span class="m-txn-type-text" style="color:${titleColor};">${esc(t._type.toUpperCase())}</span>
            <span style="font-size:11px;font-weight:700;color:#0f172a;">Qty: ${qty} &bull; ${fmtMoney(rate)}</span>
          </div>
          <div style="display:flex;justify-content:space-between;align-items:center;font-size:12px;">
            <span style="color:#64748b;">Line Total</span>
            <strong style="color:#0f172a;">${fmtMoney(amt)}</strong>
          </div>
        </div>
      `;
    }).join('') || `<div class="m-card" style="text-align:center;color:#64748b;padding:20px;">No transactions recorded for this item yet.</div>`;

    openFullModal(it.name || 'Item Details', `
      <div class="m-card">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;margin-bottom:8px;">
          <div style="min-width:0;flex:1;">
            <div style="font-size:15px;font-weight:800;color:#0f172a;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(it.name)}</div>
            <div style="font-size:11px;color:#64748b;margin-top:2px;">
              ${it.code || it.itemCode ? 'Code: ' + esc(it.code || it.itemCode) + ' • ' : ''}
              ${it.category ? esc(it.category) + ' • ' : ''}
              ${it.hsn ? 'HSN: ' + esc(it.hsn) : 'No HSN'}
            </div>
          </div>
          <span style="font-size:10.5px;font-weight:700;color:${isInactive ? '#dc2626' : '#059669'};">${isInactive ? 'INACTIVE' : 'ACTIVE'}</span>
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px;border-top:1px solid #e2e8f0;padding-top:10px;">
          <div><div class="m-metric-lbl">Sale Price</div><div class="m-metric-val">${esc(fmtMoney(it.salePrice || 0))}</div></div>
          <div><div class="m-metric-lbl">Purchase Price</div><div class="m-metric-val">${fmtMoney(it.purchasePrice || 0)}</div></div>
          <div><div class="m-metric-lbl">GST %</div><div class="m-metric-val">${Number(it.gstRate || 0)}%</div></div>
          <div><div class="m-metric-lbl">In Stock</div><div class="m-metric-val green">${stock.toFixed(1)}</div></div>
          <div><div class="m-metric-lbl">Available</div><div class="m-metric-val">${avail}</div></div>
          <div><div class="m-metric-lbl">Reserved</div><div class="m-metric-val">${reserved}</div></div>
        </div>
      </div>
      <div style="font-size:12px;font-weight:800;color:#0f172a;margin:10px 4px 6px;">Transactions (${matchedTxns.length})</div>
      ${txnRowsHtml}
    `, editBtnHtml, {
      key: 'item_detail_' + itemId,
      restore: () => openItemDetail(itemId)
    });
  }

  function openBulkUpdateItems() {
    const c = state.company || {};
    const items = (c.items || []).filter(i => i && !i.isDeleted);
    const saveBtn = `<button type="button" class="m-web-btn-save" style="padding:5px 12px;font-size:12px;" onclick="UbitMobile.bulkUpdateSaveAll()">Save All</button>`;
    openFullModal('Bulk Update Items', items.map(i => `
      <div class="m-card m-bulk-item-row" data-item-id="${esc(i.id)}" style="margin-bottom:8px;">
        <label class="m-label">Item Name</label>
        <input type="text" class="m-input m-bi-name" value="${esc(i.name || '')}" style="margin-bottom:6px;" />
        <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:6px;">
          <div><label class="m-label">Sale ₹</label><input type="number" step="0.01" class="m-input m-bi-sale" value="${Number(i.salePrice || 0)}" /></div>
          <div><label class="m-label">Purchase ₹</label><input type="number" step="0.01" class="m-input m-bi-pur" value="${Number(i.purchasePrice || 0)}" /></div>
          <div><label class="m-label">Stock</label><input type="number" step="0.01" class="m-input m-bi-stock" value="${Number(i.stock ?? i.openingStock ?? 0)}" /></div>
        </div>
      </div>
    `).join('') || '<div class="m-card">No items found.</div>', saveBtn);
  }

  async function bulkUpdateSaveAll() {
    const rows = document.querySelectorAll('.m-bulk-item-row');
    if (!rows.length) return;
    const c = state.company || {};
    const items = c.items || [];
    let count = 0;
    rows.forEach(r => {
      const id = r.getAttribute('data-item-id');
      const it = items.find(x => x && x.id === id);
      if (!it) return;
      const nameVal = (r.querySelector('.m-bi-name') || {}).value;
      if (nameVal !== undefined && nameVal.trim()) it.name = nameVal.trim();
      it.salePrice = Number((r.querySelector('.m-bi-sale') || {}).value || 0);
      it.purchasePrice = Number((r.querySelector('.m-bi-pur') || {}).value || 0);
      it.stock = Number((r.querySelector('.m-bi-stock') || {}).value || 0);
      count++;
    });
    await saveCompanyToCloud(`Bulk updated ${count} items`);
    closeFullModal();
    renderCurrentTab();
    showToast(`Saved ${count} item(s)`);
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

  let _invDraft = null;

  function openInvoiceDesigner() {
    const c = state.company || {};
    const compMeta = c.meta || c;
    const hCols = compMeta.hiddenColumns || c.hiddenColumns || {};
    _invDraft = {
      templateId: compMeta.templateId || compMeta.invoiceTemplate || c.templateId || c.invoiceTemplate || 'gst_template_1',
      paperSize: compMeta.paperSize || c.paperSize || 'A4',
      orientation: compMeta.orientation || c.orientation || 'portrait',
      hiddenColumns: {
        hsn: Boolean(hCols.hsn),
        batch: Boolean(hCols.batch),
        mrp: Boolean(hCols.mrp),
        qty: Boolean(hCols.qty),
        price: Boolean(hCols.price),
        gst: Boolean(hCols.gst),
        finalPrice: Boolean(hCols.finalPrice),
        balanceDue: Boolean(hCols.balanceDue)
      },
      hideEWayBill: Boolean(compMeta.hideEWayBill),
      hideEInvoice: Boolean(compMeta.hideEInvoice),
      hideVehicleNo: Boolean(compMeta.hideVehicleNo),
      showAckSlip: compMeta.showAckSlip !== false,
      hideAckSaleOrder: Boolean(compMeta.hideAckSaleOrder),
      hideAckCreditNote: Boolean(compMeta.hideAckCreditNote),
      hideAckDeliveryChallan: Boolean(compMeta.hideAckDeliveryChallan),
      hideAckDebitNote: Boolean(compMeta.hideAckDebitNote),
      hideAckSales: Boolean(compMeta.hideAckSales),
      enablePrintCopies: Boolean(compMeta.enablePrintCopies),
      copyOriginal: compMeta.copyOriginal !== false,
      copyDuplicate: compMeta.copyDuplicate !== false,
      copyTriplicate: Boolean(compMeta.copyTriplicate),
      customTitle: compMeta.customTitle || 'TAX INVOICE',
      displayName: compMeta.name || c.name || '',
      customTerms: compMeta.customTerms || '1. Goods once sold will not be taken back.\n2. Payment due within credit terms.'
    };
    renderInvoiceDesignerModal();
  }

  function toggleInvDraftColumn(colKey, checked) {
    if (!_invDraft) return;
    if (!_invDraft.hiddenColumns) _invDraft.hiddenColumns = {};
    _invDraft.hiddenColumns[colKey] = !!checked;
    renderInvoiceDesignerModal();
  }

  function renderInvoiceDesignerModal() {
    const c = state.company || {};
    const d = _invDraft || { templateId: 'gst_template_1', paperSize: 'A4', orientation: 'portrait', showAckSlip: true };
    const templates = (window.UbitMobileInvoice && typeof window.UbitMobileInvoice.getTemplates === 'function')
      ? window.UbitMobileInvoice.getTemplates()
      : [{ id: 'gst_template_1', name: 'Invoice Design 1', sub: 'Classic Standard' }];
    const _rawSampleTxn = getAllTransactions().find(x => String(x._type || '').toLowerCase().includes('sale'));
    const sampleTxn = _rawSampleTxn ? Object.assign({}, _rawSampleTxn, {
      vehicleNo: _rawSampleTxn.vehicleNo || _rawSampleTxn.vehicleNumber || 'TN-30-AB-1234',
      ewayBillNo: _rawSampleTxn.ewayBillNo || '241009876543',
      marketingPerson: _rawSampleTxn.marketingPerson || _rawSampleTxn.marketingStaff || 'Rajesh K'
    }) : {
      id: 'sample_preview',
      invoiceNo: 'INV/26-27/001',
      date: new Date().toISOString().slice(0, 10),
      partyName: 'Sample Customer Pvt Ltd',
      vehicleNo: 'TN-30-AB-1234',
      ewayBillNo: '241009876543',
      marketingPerson: 'Rajesh K',
      items: [{ name: 'Sample Product', hsn: '8471', qty: 2, unit: 'NOS', price: 1000, gstRate: 18, total: 2360 }],
      subTotal: 2000,
      cgstTotal: 180,
      sgstTotal: 180,
      grandTotal: 2360,
      paidAmount: 2360,
      balanceDue: 0
    };
    const previewCompany = Object.assign({}, c, {
      meta: Object.assign({}, c.meta || {}, d),
      templateId: d.templateId,
      invoiceTemplate: d.templateId,
      paperSize: d.paperSize,
      orientation: d.orientation,
      _isDesignerPreview: true
    });
    const rendered = (window.UbitMobileInvoice && typeof window.UbitMobileInvoice.renderInvoiceHtml === 'function')
      ? window.UbitMobileInvoice.renderInvoiceHtml(sampleTxn, 'Sale Invoice', previewCompany, { templateId: d.templateId, paperSize: d.paperSize, orientation: d.orientation, isDesignerPreview: true })
      : { html: '<div style="padding:16px;text-align:center;color:#64748b;">Invoice preview loading...</div>', paperWidthPx: 760 };

    const tplHtml = templates.map(tpl => `
      <button type="button" class="m-inv-tpl-chip ${tpl.id === d.templateId ? 'active' : ''}" onclick="UbitMobile.setInvDraftField('templateId','${esc(tpl.id)}')">${esc(tpl.name.replace('Invoice ', ''))}</button>
    `).join('');

    const _invModalEl = document.getElementById('mFullModal');
    const _invAlreadyOpen = _invModalEl && !_invModalEl.classList.contains('hidden') && _invModalEl.dataset.invDesignerOpen === '1';
    const _invBodyHtml = `
      <div class="m-card">
        <div class="m-card-title"><span>Select Default Design</span></div>
        <div class="m-inv-tpl-bar" style="padding:4px 0 8px;">${tplHtml}</div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:6px;">
          <div>
            <label class="m-label">Paper Size</label>
            <select class="m-input" onchange="UbitMobile.setInvDraftField('paperSize', this.value)">
              <option value="A4" ${d.paperSize === 'A4' ? 'selected' : ''}>A4</option>
              <option value="A5" ${d.paperSize === 'A5' ? 'selected' : ''}>A5</option>
              <option value="A6" ${d.paperSize === 'A6' ? 'selected' : ''}>A6</option>
            </select>
          </div>
          <div>
            <label class="m-label">Orientation</label>
            <select class="m-input" onchange="UbitMobile.setInvDraftField('orientation', this.value)">
              <option value="portrait" ${d.orientation === 'portrait' ? 'selected' : ''}>Portrait</option>
              <option value="landscape" ${d.orientation === 'landscape' ? 'selected' : ''}>Landscape</option>
            </select>
          </div>
        </div>
        <div style="margin-top:10px;border-top:1px solid #e2e8f0;padding-top:10px;">
          <div style="font-size:11px;font-weight:700;color:#475569;margin-bottom:6px;text-transform:uppercase;letter-spacing:0.03em;">Billing Table Column Toggles</div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;">
            ${[
              { key: 'hsn', label: 'Hide HSN/SAC' },
              { key: 'batch', label: 'Hide Batch No' },
              { key: 'mrp', label: 'Hide MRP' },
              { key: 'qty', label: 'Hide Qty' },
              { key: 'price', label: 'Hide Price' },
              { key: 'gst', label: 'Hide GST' },
              { key: 'finalPrice', label: 'Hide Final Price' },
              { key: 'balanceDue', label: 'Hide Balance Due' }
            ].map(col => `
              <label style="display:flex;align-items:center;gap:8px;font-size:12px;font-weight:600;color:#334155;padding:6px 8px;border:1px solid #e2e8f0;border-radius:8px;background:#f8fafc;">
                <input type="checkbox" ${(d.hiddenColumns && d.hiddenColumns[col.key]) ? 'checked' : ''} onchange="UbitMobile.toggleInvDraftColumn('${col.key}', this.checked)" />
                <span>${col.label}</span>
              </label>
            `).join('')}
          </div>
        </div>
        <div style="margin-top:10px;border-top:1px solid #e2e8f0;padding-top:10px;display:flex;flex-direction:column;gap:6px;">
          <label style="display:flex;align-items:center;gap:8px;font-size:12px;font-weight:600;color:#334155;padding:6px 8px;border:1px solid #e2e8f0;border-radius:8px;background:#f8fafc;">
            <input type="checkbox" ${d.hideEWayBill ? 'checked' : ''} onchange="UbitMobile.setInvDraftField('hideEWayBill', this.checked)" />
            <span>Hide E-Way Bill Number</span>
          </label>
          <label style="display:flex;align-items:center;gap:8px;font-size:12px;font-weight:600;color:#334155;padding:6px 8px;border:1px solid #e2e8f0;border-radius:8px;background:#f8fafc;">
            <input type="checkbox" ${d.hideEInvoice ? 'checked' : ''} onchange="UbitMobile.setInvDraftField('hideEInvoice', this.checked)" />
            <span>Hide E-Invoice (IRN &amp; QR)</span>
          </label>
          <label style="display:flex;align-items:center;gap:8px;font-size:12px;font-weight:600;color:#334155;padding:6px 8px;border:1px solid #e2e8f0;border-radius:8px;background:#f8fafc;">
            <input type="checkbox" ${d.hideVehicleNo ? 'checked' : ''} onchange="UbitMobile.setInvDraftField('hideVehicleNo', this.checked)" />
            <span>Hide Vehicle Number</span>
          </label>
          <label style="display:flex;align-items:center;gap:8px;font-size:12px;font-weight:600;color:#334155;padding:6px 8px;border:1px solid #e2e8f0;border-radius:8px;background:#f8fafc;">
            <input type="checkbox" ${d.showAckSlip ? 'checked' : ''} onchange="UbitMobile.setInvDraftField('showAckSlip', this.checked)" />
            <span>Show Acknowledgement Slip</span>
          </label>
          <label style="display:flex;align-items:center;gap:8px;font-size:12px;font-weight:600;color:#334155;padding:6px 8px;border:1px solid #e2e8f0;border-radius:8px;background:#f8fafc;">
            <input type="checkbox" ${d.hideAckSaleOrder ? 'checked' : ''} onchange="UbitMobile.setInvDraftField('hideAckSaleOrder', this.checked)" />
            <span>Hide Ack on Sale Order</span>
          </label>
          <label style="display:flex;align-items:center;gap:8px;font-size:12px;font-weight:600;color:#334155;padding:6px 8px;border:1px solid #e2e8f0;border-radius:8px;background:#f8fafc;">
            <input type="checkbox" ${d.hideAckCreditNote ? 'checked' : ''} onchange="UbitMobile.setInvDraftField('hideAckCreditNote', this.checked)" />
            <span>Hide Ack on Credit Note</span>
          </label>
          <label style="display:flex;align-items:center;gap:8px;font-size:12px;font-weight:600;color:#334155;padding:6px 8px;border:1px solid #e2e8f0;border-radius:8px;background:#f8fafc;">
            <input type="checkbox" ${d.hideAckDeliveryChallan ? 'checked' : ''} onchange="UbitMobile.setInvDraftField('hideAckDeliveryChallan', this.checked)" />
            <span>Hide Ack on Delivery Challan</span>
          </label>
          <label style="display:flex;align-items:center;gap:8px;font-size:12px;font-weight:600;color:#334155;padding:6px 8px;border:1px solid #e2e8f0;border-radius:8px;background:#f8fafc;">
            <input type="checkbox" ${d.hideAckDebitNote ? 'checked' : ''} onchange="UbitMobile.setInvDraftField('hideAckDebitNote', this.checked)" />
            <span>Hide Ack on Debit Note</span>
          </label>
          <label style="display:flex;align-items:center;gap:8px;font-size:12px;font-weight:600;color:#334155;padding:6px 8px;border:1px solid #e2e8f0;border-radius:8px;background:#f8fafc;">
            <input type="checkbox" ${d.hideAckSales ? 'checked' : ''} onchange="UbitMobile.setInvDraftField('hideAckSales', this.checked)" />
            <span>Hide Ack on Sales Invoice</span>
          </label>
        </div>
        <div style="margin-top:10px;border-top:1px solid #e2e8f0;padding-top:10px;display:flex;flex-direction:column;gap:6px;">
          <div style="font-size:11px;font-weight:700;color:#475569;text-transform:uppercase;letter-spacing:0.03em;">Print Original / Duplicate Copies</div>
          <label style="display:flex;align-items:center;gap:8px;font-size:12px;font-weight:600;color:#334155;padding:6px 8px;border:1px solid #e2e8f0;border-radius:8px;background:#f8fafc;">
            <input type="checkbox" ${d.enablePrintCopies ? 'checked' : ''} onchange="UbitMobile.setInvDraftField('enablePrintCopies', this.checked)" />
            <span>Print Original / Duplicate</span>
          </label>
          <label style="display:flex;align-items:center;gap:8px;font-size:12px;font-weight:600;color:#334155;padding:6px 8px;border:1px solid #e2e8f0;border-radius:8px;background:#f8fafc;">
            <input type="checkbox" ${d.copyOriginal ? 'checked' : ''} onchange="UbitMobile.setInvDraftField('copyOriginal', this.checked)" />
            <span>ORIGINAL FOR RECIPIENT</span>
          </label>
          <label style="display:flex;align-items:center;gap:8px;font-size:12px;font-weight:600;color:#334155;padding:6px 8px;border:1px solid #e2e8f0;border-radius:8px;background:#f8fafc;">
            <input type="checkbox" ${d.copyDuplicate ? 'checked' : ''} onchange="UbitMobile.setInvDraftField('copyDuplicate', this.checked)" />
            <span>DUPLICATE FOR TRANSPORTER</span>
          </label>
          <label style="display:flex;align-items:center;gap:8px;font-size:12px;font-weight:600;color:#334155;padding:6px 8px;border:1px solid #e2e8f0;border-radius:8px;background:#f8fafc;">
            <input type="checkbox" ${d.copyTriplicate ? 'checked' : ''} onchange="UbitMobile.setInvDraftField('copyTriplicate', this.checked)" />
            <span>TRIPLICATE FOR SUPPLIER</span>
          </label>
        </div>
        <div style="margin-top:10px;border-top:1px solid #e2e8f0;padding-top:10px;display:flex;flex-direction:column;gap:8px;">
          <div>
            <label class="m-label">Invoice Document Title</label>
            <input type="text" class="m-input" value="${esc(d.customTitle || 'TAX INVOICE')}" onchange="UbitMobile.setInvDraftField('customTitle', this.value)" />
          </div>
          <div>
            <label class="m-label">Company Display / Trade Name</label>
            <input type="text" class="m-input" value="${esc(d.displayName || '')}" onchange="UbitMobile.setInvDraftField('displayName', this.value)" />
          </div>
          <div>
            <label class="m-label">Terms &amp; Conditions</label>
            <textarea class="m-input" rows="2" onchange="UbitMobile.setInvDraftField('customTerms', this.value)">${esc(d.customTerms || '')}</textarea>
          </div>
        </div>
        <button type="button" class="btn-primary-pill" style="width:100%;margin-top:10px;" onclick="UbitMobile.saveInvoiceDesignSettings()">Set as Default & Save</button>
      </div>
      <div class="m-card" style="padding:8px;">
        <div style="font-size:11px;font-weight:700;color:#475569;margin-bottom:6px;">Live Preview</div>
        <div class="m-inv-preview-viewport" id="mInvPreviewViewport" style="max-height:420px;overflow:auto;">
          <div class="m-inv-preview-sizer" id="mInvPreviewSizer">
            <div class="m-inv-preview-stage m-inv-engine-host" id="mInvPreviewStage" data-paper-w="${rendered.paperWidthPx}">
              ${rendered.html}
            </div>
          </div>
        </div>
      </div>
    `;
    if (_invAlreadyOpen) {
      const _bodyEl = _invModalEl.querySelector('.m-full-body');
      if (_bodyEl) _bodyEl.innerHTML = _invBodyHtml;
    } else {
      if (_invModalEl) _invModalEl.dataset.invDesignerOpen = '1';
      openFullModal('Invoice Design', _invBodyHtml);
    }
    requestAnimationFrame(() => {
      scaleMobileInvoicePreview();
      setTimeout(scaleMobileInvoicePreview, 80);
    });
  }

  function setInvDraftField(k, v) {
    if (!_invDraft) return;
    _invDraft[k] = v;
    renderInvoiceDesignerModal();
  }

  async function saveInvoiceDesignSettings() {
    if (!_invDraft || !state.company) return;
    const c = state.company;
    if (!c.meta || typeof c.meta !== 'object') c.meta = {};
    const _savePayload = {
      templateId: _invDraft.templateId,
      invoiceTemplate: _invDraft.templateId,
      paperSize: _invDraft.paperSize,
      orientation: _invDraft.orientation,
      hiddenColumns: Object.assign({}, _invDraft.hiddenColumns || {}),
      hideEWayBill: !!_invDraft.hideEWayBill,
      hideEInvoice: !!_invDraft.hideEInvoice,
      hideVehicleNo: !!_invDraft.hideVehicleNo,
      showAckSlip: _invDraft.showAckSlip !== false,
      hideAckSaleOrder: !!_invDraft.hideAckSaleOrder,
      hideAckCreditNote: !!_invDraft.hideAckCreditNote,
      hideAckDeliveryChallan: !!_invDraft.hideAckDeliveryChallan,
      hideAckDebitNote: !!_invDraft.hideAckDebitNote,
      hideAckSales: !!_invDraft.hideAckSales,
      enablePrintCopies: !!_invDraft.enablePrintCopies,
      copyOriginal: _invDraft.copyOriginal !== false,
      copyDuplicate: _invDraft.copyDuplicate !== false,
      copyTriplicate: !!_invDraft.copyTriplicate,
      customTitle: String(_invDraft.customTitle || 'TAX INVOICE'),
      customTerms: String(_invDraft.customTerms || '')
    };
    if (_invDraft.displayName && String(_invDraft.displayName).trim()) {
      _savePayload.name = String(_invDraft.displayName).trim();
    }
    Object.assign(c, _savePayload);
    Object.assign(c.meta, _savePayload);
    try {
      const _cid = c.id || (c.meta && c.meta.id) || 'comp_demo';
      localStorage.setItem('ubit_company_invoice_design_' + _cid, JSON.stringify(_savePayload));
    } catch (_e) {}
    await saveCompanyToCloud(`Updated default invoice design to ${_invDraft.templateId}`);
    showToast('Default Invoice Design saved!');
    closeFullModal();
  }

  let _prefixSuffixDraft = null;

  function openPrefixSuffixSettings() {
    const c = state.company || {};
    const saved = (c.meta && c.meta.docNumberingConfig && c.meta.docNumberingConfig.types) || {};
    _prefixSuffixDraft = {};
    Object.keys(DOC_NUM_DEFAULTS).forEach(k => {
      const def = DOC_NUM_DEFAULTS[k];
      const cur = saved[k] || {};
      _prefixSuffixDraft[k] = {
        label: def.label,
        enabledPrefix: cur.enabledPrefix !== undefined ? cur.enabledPrefix !== false : def.enabledPrefix,
        prefix: cur.prefix !== undefined ? String(cur.prefix) : def.prefix,
        prefixes: Array.isArray(cur.prefixes) && cur.prefixes.length ? cur.prefixes.slice() : def.prefixes.slice(),
        enabledSuffix: cur.enabledSuffix !== undefined ? cur.enabledSuffix === true : def.enabledSuffix,
        suffix: cur.suffix !== undefined ? String(cur.suffix) : def.suffix,
        suffixes: Array.isArray(cur.suffixes) && cur.suffixes.length ? cur.suffixes.slice() : def.suffixes.slice()
      };
    });
    renderPrefixSuffixModal();
  }

  function updatePrefixSuffixSample(key) {
    const row = _prefixSuffixDraft && _prefixSuffixDraft[key];
    const sampleEl = document.getElementById('mPsSample_' + key);
    if (!row || !sampleEl) return;
    const pre = row.enabledPrefix && row.prefix ? (/[\/-]$/.test(row.prefix) ? row.prefix : row.prefix + '-') : '';
    const suf = row.enabledSuffix && row.suffix ? row.suffix : '';
    sampleEl.textContent = pre + '001' + suf;
  }

  function setPrefixSuffixField(key, field, value) {
    if (!_prefixSuffixDraft || !_prefixSuffixDraft[key]) return;
    _prefixSuffixDraft[key][field] = value;
    updatePrefixSuffixSample(key);
    if (field === 'enabledPrefix' || field === 'enabledSuffix') {
      const inpId = field === 'enabledPrefix' ? 'mPsInput_prefix_' + key : 'mPsInput_suffix_' + key;
      const inp = document.getElementById(inpId);
      if (inp) inp.disabled = !value;
    }
  }

  function pickPrefixSuffixPreset(key, field, value) {
    if (!_prefixSuffixDraft || !_prefixSuffixDraft[key]) return;
    _prefixSuffixDraft[key][field] = value;
    const el = document.getElementById('mPsInput_' + field + '_' + key);
    if (el) el.value = value;
    updatePrefixSuffixSample(key);
  }

  function renderPrefixSuffixModal() {
    const d = _prefixSuffixDraft || {};
    const cardsHtml = Object.keys(DOC_NUM_DEFAULTS).map(key => {
      const row = d[key];
      if (!row) return '';
      const pre = row.enabledPrefix && row.prefix ? (/[\/-]$/.test(row.prefix) ? row.prefix : row.prefix + '-') : '';
      const suf = row.enabledSuffix && row.suffix ? row.suffix : '';
      return `
        <div class="m-card" style="margin-bottom:8px;">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
            <strong style="font-size:13px;color:#0f172a;">${esc(row.label)}</strong>
            <span id="mPsSample_${key}" style="font-family:monospace;font-size:11px;font-weight:700;color:#0f172a;background:#f1f5f9;border:1px solid #cbd5e1;border-radius:6px;padding:2px 6px;">${esc(pre + '001' + suf)}</span>
          </div>
          <div style="display:flex;flex-direction:column;gap:8px;">
            <div>
              <label style="display:flex;align-items:center;gap:8px;font-size:12px;font-weight:600;color:#334155;padding:6px 8px;border:1px solid #e2e8f0;border-radius:8px;background:#f8fafc;margin-bottom:4px;">
                <input type="checkbox" ${row.enabledPrefix ? 'checked' : ''} onchange="UbitMobile.setPrefixSuffixField('${key}','enabledPrefix',this.checked)" />
                <span>Enable Prefix</span>
              </label>
              <input type="text" id="mPsInput_prefix_${key}" class="m-input" style="font-family:monospace;" value="${esc(row.prefix)}" ${row.enabledPrefix ? '' : 'disabled'} oninput="UbitMobile.setPrefixSuffixField('${key}','prefix',this.value)" placeholder="e.g. NT/26-27/" />
              <div style="display:flex;flex-wrap:wrap;gap:4px;margin-top:4px;">
                ${(row.prefixes || []).map(p => `<button type="button" class="m-inv-tpl-chip" style="padding:3px 7px;font-size:10px;" onclick="UbitMobile.pickPrefixSuffixPreset('${key}','prefix','${esc(p)}')">${esc(p)}</button>`).join('')}
              </div>
            </div>
            <div>
              <label style="display:flex;align-items:center;gap:8px;font-size:12px;font-weight:600;color:#334155;padding:6px 8px;border:1px solid #e2e8f0;border-radius:8px;background:#f8fafc;margin-bottom:4px;">
                <input type="checkbox" ${row.enabledSuffix ? 'checked' : ''} onchange="UbitMobile.setPrefixSuffixField('${key}','enabledSuffix',this.checked)" />
                <span>Enable Suffix</span>
              </label>
              <input type="text" id="mPsInput_suffix_${key}" class="m-input" style="font-family:monospace;" value="${esc(row.suffix)}" ${row.enabledSuffix ? '' : 'disabled'} oninput="UbitMobile.setPrefixSuffixField('${key}','suffix',this.value)" placeholder="e.g. /26-27" />
              <div style="display:flex;flex-wrap:wrap;gap:4px;margin-top:4px;">
                ${(row.suffixes || []).map(s => `<button type="button" class="m-inv-tpl-chip" style="padding:3px 7px;font-size:10px;" onclick="UbitMobile.pickPrefixSuffixPreset('${key}','suffix','${esc(s)}')">${esc(s)}</button>`).join('')}
              </div>
            </div>
          </div>
        </div>
      `;
    }).join('');
    const saveBtn = `<button type="button" class="m-web-btn-save" style="padding:5px 12px;font-size:12px;" onclick="UbitMobile.savePrefixSuffixSettings()">Save</button>`;
    openFullModal('Prefix & Suffix', `
      <div style="padding-bottom:16px;">
        ${cardsHtml}
        <button type="button" class="btn-primary-pill" style="width:100%;margin-top:6px;" onclick="UbitMobile.savePrefixSuffixSettings()">Save Prefix &amp; Suffix Settings</button>
      </div>
    `, saveBtn, { key: 'prefix_suffix_settings' });
  }

  async function savePrefixSuffixSettings() {
    if (!_prefixSuffixDraft || !state.company) return;
    const c = state.company;
    if (!c.meta || typeof c.meta !== 'object') c.meta = {};
    c.meta.docNumberingConfig = { types: JSON.parse(JSON.stringify(_prefixSuffixDraft)) };
    await saveCompanyToCloud('Updated Prefix & Suffix numbering settings');
    showToast('Prefix & Suffix settings saved!');
    closeFullModal();
  }

  const DEFAULT_ADD_CHARGE_ROWS = [
    { id: 'chg_1', enabled: true, title: 'Freight / Transport' },
    { id: 'chg_2', enabled: true, title: 'Packing Charges' },
    { id: 'chg_3', enabled: false, title: 'Loading & Unloading' },
    { id: 'chg_4', enabled: false, title: 'Delivery Charges' },
    { id: 'chg_5', enabled: false, title: 'Handling Charges' }
  ];

  function getAdditionalChargesConfig(c) {
    const saved = c && c.meta && c.meta.additionalChargesConfig;
    const applies = (saved && saved.appliesTo) || {};
    const savedRows = (saved && Array.isArray(saved.rows)) ? saved.rows : [];
    const rows = DEFAULT_ADD_CHARGE_ROWS.map((def, i) => {
      const sr = savedRows[i] || savedRows.find(x => x && x.id === def.id) || {};
      return {
        id: sr.id || def.id,
        enabled: sr.enabled !== undefined ? Boolean(sr.enabled) : def.enabled,
        title: sr.title !== undefined ? String(sr.title) : def.title
      };
    });
    return {
      enabled: saved && saved.enabled !== undefined ? Boolean(saved.enabled) : true,
      appliesTo: {
        sale: applies.sale !== undefined ? Boolean(applies.sale) : true,
        saleOrder: applies.saleOrder !== undefined ? Boolean(applies.saleOrder) : true,
        creditNote: applies.creditNote !== undefined ? Boolean(applies.creditNote) : true,
        deliveryChallan: applies.deliveryChallan !== undefined ? Boolean(applies.deliveryChallan) : true
      },
      rows
    };
  }

  function doesAddChargeApplyToTxn(cfg, txnType) {
    if (!cfg || !cfg.enabled) return false;
    const t = String(txnType || '').toLowerCase();
    if (t === 'sale' || t === 'sale invoice' || t === 'mobile pos') return !!cfg.appliesTo.sale;
    if (t === 'sale order') return !!cfg.appliesTo.saleOrder;
    if (t === 'credit note' || t === 'sale return') return !!cfg.appliesTo.creditNote;
    if (t === 'delivery challan') return !!cfg.appliesTo.deliveryChallan;
    return false;
  }

  function collectActiveAdditionalChargesFromForm() {
    const inputs = document.querySelectorAll('.m-txn-add-chg-input');
    if (!inputs || !inputs.length) {
      return { hasConfigured: false, enteredRows: [], total: 0 };
    }
    const enteredRows = [];
    let total = 0;
    txnFormState.additionalChargeValues = {};
    inputs.forEach(inp => {
      const id = inp.getAttribute('data-add-chg-id') || '';
      const title = String(inp.getAttribute('data-add-chg-title') || '').trim();
      const val = toNum(inp.value);
      if (id) txnFormState.additionalChargeValues[id] = val > 0 ? val : '';
      if (title && val > 0) {
        enteredRows.push({ id, title, amount: Number(val.toFixed(2)) });
        total += val;
      }
    });
    return { hasConfigured: true, enteredRows, total: Number(total.toFixed(2)) };
  }

  let _addChargesDraft = null;

  function openAdditionalChargesSettings() {
    _addChargesDraft = getAdditionalChargesConfig(state.company || {});
    renderAdditionalChargesModal();
  }

  function setAddChargeMasterEnabled(checked) {
    if (!_addChargesDraft) return;
    _addChargesDraft.enabled = Boolean(checked);
  }

  function setAddChargeAppliesTo(docKey, checked) {
    if (!_addChargesDraft) return;
    _addChargesDraft.appliesTo[docKey] = Boolean(checked);
  }

  function setAddChargeRowField(idx, field, value) {
    if (!_addChargesDraft || !_addChargesDraft.rows[idx]) return;
    _addChargesDraft.rows[idx][field] = field === 'enabled' ? Boolean(value) : String(value);
    if (field === 'enabled') {
      const el = document.getElementById('mAddChgTitle_' + idx);
      if (el) el.disabled = !value;
    }
  }

  function renderAdditionalChargesModal() {
    const d = _addChargesDraft || getAdditionalChargesConfig(state.company || {});
    const rowsHtml = d.rows.map((r, i) => `
      <div class="m-card" style="margin-bottom:8px;padding:10px;">
        <label style="display:flex;align-items:center;gap:8px;font-size:12px;font-weight:700;color:#0f172a;margin-bottom:6px;">
          <input type="checkbox" ${r.enabled ? 'checked' : ''} onchange="UbitMobile.setAddChargeRowField(${i},'enabled',this.checked)" />
          <span>Additional Charge #${i + 1}</span>
        </label>
        <input type="text" id="mAddChgTitle_${i}" class="m-input" value="${esc(r.title)}" ${r.enabled ? '' : 'disabled'} placeholder="Enter charge title" oninput="UbitMobile.setAddChargeRowField(${i},'title',this.value)" />
      </div>
    `).join('');
    const saveBtn = `<button type="button" class="m-web-btn-save" style="padding:5px 12px;font-size:12px;" onclick="UbitMobile.saveAdditionalChargesSettings()">Save</button>`;
    openFullModal('Additional Charges', `
      <div style="padding-bottom:16px;">
        <div class="m-card" style="margin-bottom:8px;">
          <label style="display:flex;align-items:center;justify-content:space-between;font-size:13px;font-weight:700;color:#0f172a;">
            <span>Enable Additional Charges</span>
            <input type="checkbox" ${d.enabled ? 'checked' : ''} onchange="UbitMobile.setAddChargeMasterEnabled(this.checked)" />
          </label>
        </div>
        <div class="m-card" style="margin-bottom:8px;">
          <div style="font-size:12px;font-weight:800;color:#0f172a;margin-bottom:6px;">Default For Documents</div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
            <label style="display:flex;align-items:center;gap:6px;font-size:12px;color:#334155;"><input type="checkbox" ${d.appliesTo.sale ? 'checked' : ''} onchange="UbitMobile.setAddChargeAppliesTo('sale',this.checked)" /><span>Sales</span></label>
            <label style="display:flex;align-items:center;gap:6px;font-size:12px;color:#334155;"><input type="checkbox" ${d.appliesTo.saleOrder ? 'checked' : ''} onchange="UbitMobile.setAddChargeAppliesTo('saleOrder',this.checked)" /><span>Sale Order</span></label>
            <label style="display:flex;align-items:center;gap:6px;font-size:12px;color:#334155;"><input type="checkbox" ${d.appliesTo.creditNote ? 'checked' : ''} onchange="UbitMobile.setAddChargeAppliesTo('creditNote',this.checked)" /><span>Credit Note</span></label>
            <label style="display:flex;align-items:center;gap:6px;font-size:12px;color:#334155;"><input type="checkbox" ${d.appliesTo.deliveryChallan ? 'checked' : ''} onchange="UbitMobile.setAddChargeAppliesTo('deliveryChallan',this.checked)" /><span>Delivery Challan</span></label>
          </div>
        </div>
        <div style="font-size:11px;font-weight:700;color:#475569;margin:8px 2px;">Configure up to 5 default rows. Charges appear on transactions only when a value is entered.</div>
        ${rowsHtml}
        <button type="button" class="btn-primary-pill" style="width:100%;margin-top:6px;" onclick="UbitMobile.saveAdditionalChargesSettings()">Save Additional Charges</button>
      </div>
    `, saveBtn, { key: 'additional_charges_settings' });
  }

  async function saveAdditionalChargesSettings() {
    if (!_addChargesDraft || !state.company) return;
    const c = state.company;
    if (!c.meta || typeof c.meta !== 'object') c.meta = {};
    const clean = {
      enabled: Boolean(_addChargesDraft.enabled),
      appliesTo: Object.assign({}, _addChargesDraft.appliesTo),
      rows: _addChargesDraft.rows.slice(0, 5).map((r, i) => ({
        id: r.id || ('chg_' + (i + 1)),
        enabled: Boolean(r.enabled),
        title: String(r.title || '').trim()
      }))
    };
    c.meta.additionalChargesConfig = clean;
    c.meta.additionalChargeCategories = clean.rows
      .filter(r => r.enabled && r.title)
      .map(r => ({ name: r.title, withTax: false, taxRate: 0 }));
    await saveCompanyToCloud('Updated Additional Charges settings');
    showToast('Additional Charges settings saved!');
    closeFullModal();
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

  function getAdminAuthToken() {
    if (state.token) return state.token;
    try {
      const t = sessionStorage.getItem('ubit_session_token') || localStorage.getItem('ubit_session_token');
      if (t) return t;
      const raw = sessionStorage.getItem('gst_erp_session_auth') || localStorage.getItem('gst_erp_session_auth');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.token) return parsed.token;
      }
    } catch (e) {}
    return '';
  }

  function getSharedGithubConfig() {
    let cfg = (state.systemData && state.systemData.githubConfig) ? Object.assign({}, state.systemData.githubConfig) : {};
    try {
      const raw = localStorage.getItem('ubit_erp_github_config_v1');
      if (raw) cfg = Object.assign({}, JSON.parse(raw) || {}, cfg);
      const tok = sessionStorage.getItem('ubit_erp_github_token_v1') ||
        localStorage.getItem('ubit_erp_github_token_v1') ||
        sessionStorage.getItem('ubit_github_token_session') ||
        localStorage.getItem('ubit_github_token_session');
      if (tok && !cfg.token) cfg.token = tok;
    } catch (e) {}
    if (!cfg.owner && window.location.hostname.endsWith('.github.io')) {
      cfg.owner = window.location.hostname.replace('.github.io', '');
      cfg.repo = window.location.pathname.split('/').filter(Boolean)[0] || 'UBIT-Pro-ERP';
    }
    return cfg;
  }

  async function persistAdminUsers(nextUsers) {
    const prevUsers = (state.systemData && Array.isArray(state.systemData.users)) ? state.systemData.users.slice() : [];
    if (!state.systemData) state.systemData = {};
    state.systemData.users = nextUsers;
    let saved = false;
    let errMsg = '';
    if (isLocalOrApiHost()) {
      try {
        const tok = getAdminAuthToken();
        const hdrs = { 'Content-Type': 'application/json' };
        if (tok) hdrs['Authorization'] = 'Bearer ' + tok;
        const res = await fetch('/api/auth/admin/users/sync', {
          method: 'POST',
          credentials: 'same-origin',
          headers: hdrs,
          body: JSON.stringify({ users: nextUsers })
        });
        const j = await res.json().catch(() => ({}));
        if (res.ok && j && j.success) {
          if (Array.isArray(j.users)) state.systemData.users = j.users;
          saved = true;
        } else {
          errMsg = (j && j.error) || `Server returned HTTP ${res.status}`;
        }
      } catch (e) {
        errMsg = (e && e.message) || 'Unable to reach server';
      }
    }
    const gh = getSharedGithubConfig();
    if (!saved && gh && gh.token && gh.owner && gh.repo) {
      try {
        const path = 'data/system.json';
        const branch = gh.branch || 'main';
        const apiUrl = `https://api.github.com/repos/${encodeURIComponent(gh.owner)}/${encodeURIComponent(gh.repo)}/contents/${path}?ref=${encodeURIComponent(branch)}&_t=${Date.now()}`;
        const cur = await fetch(apiUrl, { headers: { Accept: 'application/vnd.github+json', Authorization: `Bearer ${gh.token}` }, cache: 'no-store' }).then(r => r.ok ? r.json() : null);
        const contentB64 = btoa(unescape(encodeURIComponent(JSON.stringify(state.systemData, null, 2))));
        const putRes = await fetch(`https://api.github.com/repos/${encodeURIComponent(gh.owner)}/${encodeURIComponent(gh.repo)}/contents/${path}`, {
          method: 'PUT',
          headers: { Accept: 'application/vnd.github+json', Authorization: `Bearer ${gh.token}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ message: '[Mobile Admin] Update users', content: contentB64, sha: cur && cur.sha ? cur.sha : undefined, branch })
        });
        if (putRes.ok) saved = true;
        else {
          const errJson = await putRes.json().catch(() => ({}));
          errMsg = errJson.message || `GitHub HTTP ${putRes.status}`;
        }
      } catch (e) {
        errMsg = (e && e.message) || 'GitHub save failed';
      }
    }
    if (saved) {
      try {
        const rawSys = localStorage.getItem('ubit_erp_cloud_system_v1');
        const localSys = rawSys ? JSON.parse(rawSys) : {};
        localSys.users = state.systemData.users;
        localStorage.setItem('ubit_erp_cloud_system_v1', JSON.stringify(localSys));
      } catch (e) {}
      renderCurrentTab();
      return true;
    }
    if (!isLocalOrApiHost() && (!gh || !gh.token)) {
      try {
        const rawSys = localStorage.getItem('ubit_erp_cloud_system_v1');
        const localSys = rawSys ? JSON.parse(rawSys) : {};
        localSys.users = state.systemData.users;
        localStorage.setItem('ubit_erp_cloud_system_v1', JSON.stringify(localSys));
      } catch (e) {}
      renderCurrentTab();
      showToast('Saved locally on this device. Configure GitHub Sync token in License Admin to sync across devices.');
      return true;
    }
    state.systemData.users = prevUsers;
    showToast(errMsg || 'Failed to save to server. Check login or GitHub Sync token.');
    return false;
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
    unmarkUsernameDeleted(username);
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
      assignedCompanyIds: [],
      createdAt: new Date().toISOString()
    });
    if (await persistAdminUsers(users)) {
      showToast('User created: ' + username);
    }
  }

  async function adminApproveUser(uid) {
    const users = (state.systemData && Array.isArray(state.systemData.users)) ? state.systemData.users.map(u => {
      if (u && u.id === uid) return Object.assign({}, u, { isAuthenticated: true, isTrial: false, approvedAt: new Date().toISOString() });
      return u;
    }) : [];
    if (await persistAdminUsers(users)) showToast('User approved & activated');
  }

  async function adminToggleRestrict(uid) {
    const users = (state.systemData && Array.isArray(state.systemData.users)) ? state.systemData.users.map(u => {
      if (u && u.id === uid) return Object.assign({}, u, { isRestricted: !u.isRestricted });
      return u;
    }) : [];
    if (await persistAdminUsers(users)) showToast('Updated user status');
  }

  async function adminDeleteUser(uid) {
    const curUsers = (state.systemData && Array.isArray(state.systemData.users)) ? state.systemData.users : [];
    const target = curUsers.find(u => u && u.id === uid);
    if (target && target.username) markUsernameDeleted(target.username);
    const users = curUsers.filter(u => u && u.id !== uid);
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
          <button type="button" class="m-admin-btn" onclick="UbitMobile.openAdminCompanyPicker()">Open App</button>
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
        const isPendingTrial = !superAdm && (u.isTrial === true || u.isAuthenticated === false);
        const pillCls = u.isRestricted ? 'unpaid' : (isPendingTrial ? 'partial' : 'paid');
        const pillText = u.isRestricted ? 'RESTRICTED' : (isPendingTrial ? 'PENDING TRIAL' : 'ACTIVE');
        const compLabel = u.companyName || (Array.isArray(u.assignedCompanyIds) && u.assignedCompanyIds.includes('comp_demo') ? 'UBIT Demo Enterprise' : ((u.assignedCompanyIds || [])[0] || ''));
        return `
          <div class="m-txn-card">
            <div class="m-txn-top">
              <div class="m-txn-party">${esc(u.username)} ${superAdm ? '(Admin)' : ''}</div>
              <span class="m-pill ${pillCls}">${pillText}</span>
            </div>
            <div style="font-size:11px;color:#475569;margin-top:3px;">${esc(u.name || u.username)}${compLabel ? ' • ' + esc(compLabel) : ''} • ${esc(u.licenseType || 'desktop_mobile')}</div>
            <div style="font-size:11px;color:#64748b;margin-top:2px;">Desktop: ${u.desktopLicenseCount || 1} | Mobile: ${u.mobileLicenseCount || 1} | Exp: ${esc(u.expiryDate || 'Permanent')}</div>
            ${superAdm ? '' : `
              <div class="m-admin-actions-row">
                ${isPendingTrial ? `<button type="button" class="m-admin-btn primary" onclick="UbitMobile.adminApproveUser('${esc(u.id)}')">Approve</button>` : ''}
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

  function openAdminCompanyPicker() {
    const list = state.companiesIndex || [];
    openSheet(`
      <div class="m-sheet-header"><h3>Select Saved Company</h3><button type="button" class="m-act-icon" onclick="UbitMobile.closeSheet(true)">✕</button></div>
      <button type="button" class="btn-primary-pill" style="width:100%;margin-bottom:12px;" onclick="UbitMobile.closeSheet(true);UbitMobile.openAddCompanyForm()">+ Add New Company</button>
      ${list.map(c => `
        <button type="button" class="m-menu-row" onclick="UbitMobile.openCompanyFromAdmin('${esc(c.id)}')">
          <span class="m-menu-left">${esc(c.name || c.businessName || c.id)}</span>
          <span style="color:#0f172a;font-weight:700;white-space:nowrap;">Open ›</span>
        </button>
      `).join('') || '<div class="m-card" style="text-align:center;color:#64748b;">No saved companies found. Tap + Add New Company above.</div>'}
    `);
  }

  async function openCompanyFromAdmin(id) {
    state.activeCompanyId = id;
    state.lastCompanyHash = '';
    closeSheet(true);
    switchTab('home', true);
    await syncNow(true);
    showToast('Opened company');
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
    const exp = getLicenseExpiryInfo(state.user);
    openFullModal('Mobile & Sync Settings', `
      <div class="m-card">
        <div class="m-menu-row"><span>User ID</span><b>${esc(state.user ? state.user.username : 'Demo')}</b></div>
        <div class="m-menu-row"><span>License Type</span><b>${esc((state.user && state.user.licenseType) || 'desktop_mobile')}</b></div>
        <div class="m-menu-row"><span>License Expiry</span><b style="color:${exp.color};font-size:12px;">${esc(exp.text)}</b></div>
        <div class="m-menu-row"><span>Sync Status</span><b style="color:#039855;">Connected</b></div>
      </div>
    `);
  }

  function onP2pTransferKindChange(val) {
    const pw = document.getElementById('mP2pPartyWrap');
    const aw = document.getElementById('mP2pAccountWrap');
    if (pw) pw.style.display = val === 'party' ? 'block' : 'none';
    if (aw) aw.style.display = val === 'account' ? 'block' : 'none';
  }

  function importLocalBackupFile(inputEl) {
    const file = inputEl && inputEl.files && inputEl.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const parsed = JSON.parse(String(reader.result || '{}'));
        const restored = parsed && parsed.company ? parsed.company : parsed;
        if (!restored || typeof restored !== 'object') throw new Error('Invalid backup JSON');
        if (!confirm(`Restore "${file.name}" into current company?`)) return;
        state.company = restored;
        await saveCompanyToCloud(`Restored from local file ${file.name}`);
        showToast('Backup restored');
        closeFullModal();
        renderCurrentTab();
      } catch (err) {
        showToast('Invalid backup file: ' + (err.message || 'Parse error'));
      }
    };
    reader.readAsText(file);
  }

  function openBackupRestoreModal() {
    openFullModal('Backup / Restore', `
      <div class="m-card">
        <div class="m-card-title"><span>Local Device Backup / Restore</span></div>
        <p style="font-size:12px;color:#475569;margin:0 0 12px;line-height:1.45;">Save a complete backup file to your device or restore from an existing backup JSON file.</p>
        <button type="button" class="btn-primary-pill" style="width:100%;margin-bottom:12px;" onclick="UbitMobile.exportCompanyBackup()">Download Backup JSON</button>
        <label class="m-label">Restore from Backup JSON File</label>
        <input type="file" accept=".json,application/json" class="m-input" onchange="UbitMobile.importLocalBackupFile(this)" />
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
    sessionStorage.removeItem('gst_erp_session_auth');
    localStorage.removeItem('gst_erp_session_auth');
    sessionStorage.removeItem('ubit_session_token');
    localStorage.removeItem('ubit_session_token');
    sessionStorage.removeItem('ubit_auth_user');
    localStorage.removeItem('ubit_auth_user');
    state.user = null;
    state.isDemo = false;
    state.navStack = [];
    state.modalStack = [];
    state.activeModalMeta = null;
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
      let touchIgnore = false;
      const swipeOrder = [
        { tab: 'home', homeSubTab: 'transactions' },
        { tab: 'home', homeSubTab: 'parties' },
        { tab: 'dashboard' },
        { tab: 'items' },
        { tab: 'menu' }
      ];
      mainEl.addEventListener('touchstart', (ev) => {
        touchIgnore = Boolean(ev.target && ev.target.closest && ev.target.closest('input, select, textarea, .m-inv-tpl-bar, .m-no-swipe'));
        if (ev.touches && ev.touches[0]) {
          touchStartX = ev.touches[0].clientX;
          touchStartY = ev.touches[0].clientY;
        }
      }, { passive: true });
      mainEl.addEventListener('touchend', (ev) => {
        if (touchIgnore || state.tab === 'admin' || !ev.changedTouches || !ev.changedTouches[0]) return;
        const dx = ev.changedTouches[0].clientX - touchStartX;
        const dy = ev.changedTouches[0].clientY - touchStartY;
        if (Math.abs(dx) <= 65 || Math.abs(dx) <= Math.abs(dy) * 1.5) return;
        const curIdx = swipeOrder.findIndex(s => s.tab === state.tab && (!s.homeSubTab || s.homeSubTab === state.homeSubTab));
        if (curIdx === -1) return;
        const nextIdx = dx < 0 ? curIdx + 1 : curIdx - 1;
        if (nextIdx < 0 || nextIdx >= swipeOrder.length) return;
        const target = swipeOrder[nextIdx];
        state.searchQuery = '';
        state.partySearchQuery = '';
        const _sInputs = document.querySelectorAll('.m-search-input, #mSearchInput');
        _sInputs.forEach(el => { if (el && 'value' in el) el.value = ''; });
        if (target.tab === 'home' && target.homeSubTab) {
          pushNavHistory({ tab: state.tab, homeSubTab: state.homeSubTab });
          state.homeSubTab = target.homeSubTab;
          if (state.tab !== 'home') switchTab('home', true);
          else renderCurrentTab();
        } else {
          switchTab(target.tab);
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
      if (state.homeSubTab !== sub) {
        pushNavHistory({ tab: state.tab, homeSubTab: state.homeSubTab });
        state.searchQuery = '';
        state.partySearchQuery = '';
      }
      state.homeSubTab = sub;
      renderCurrentTab();
    },
    onSearch: (v) => {
      const ae = document.activeElement;
      const selStart = ae && typeof ae.selectionStart === 'number' ? ae.selectionStart : v.length;
      state.searchQuery = v;
      renderCurrentTab();
      const next = document.querySelector('.m-search-box input');
      if (next) {
        try { next.focus(); next.setSelectionRange(selStart, selStart); } catch (e) {}
      }
    },
    onItemSearch: (v) => { state.itemSearchQuery = v; renderCurrentTab(); },
    onAdminSearch: (v) => { state.adminSearch = v; renderCurrentTab(); },
    handleFabClick: () => {
      if (state.tab === 'items') openItemForm();
      else if (state.homeSubTab === 'parties') openPartyForm();
      else openTxnForm('Sale Invoice');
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
    editTxn,
    checkTxnDocNoDup,
    onTxnPartySearch,
    clearTxnParty,
    onTxnPartyChange,
    toggleLinkBill,
    onLinkBillAmount,
    autoAllocatePaymentFifo,
    resetPaymentAllocations,
    toggleTxnMoreDetails,
    onTxnTaxModeChange,
    openTxnItemPicker,
    onTxnItemPickerSearch,
    onPosQuickSearch,
    posQuickAddItem,
    openQuickPartyModal,
    submitQuickParty,
    onTxnRowItemPick,
    onTxnRowField,
    onTxnRowFinalPrice,
    addTxnRow,
    removeTxnRow,
    onTxnModeChange,
    loadMoreHomeTxns,
    fillFullTxnPaid,
    updateTxnSummaryDom,
    submitTxnForm,
    downloadTxnPdf,
    openPartyForm,
    submitPartyForm,
    openPartyDetail,
    openPartyLedger: (id) => openPartyDetail(id),
    openPartyFilterSheet,
    openPartyActionSheet,
    sendPartyReminder,
    shareLastReminderImage,
    sharePartyStatement,
    setStmtPreset: (p) => { state.stmtPreset = p; saveMobileCalFilter(); renderPartyStatementContent(); },
    setStmtFrom: (v) => { state.stmtDateFrom = v; saveMobileCalFilter(); renderPartyStatementContent(); },
    setStmtTo: (v) => { state.stmtDateTo = v; saveMobileCalFilter(); renderPartyStatementContent(); },
    shareLastStmt,
    openExpensesList,
    setExpensePreset: (p) => { state.expenseFilterPreset = p; saveMobileCalFilter(); renderExpensesListContent(); },
    setExpenseFrom: (v) => { state.expenseDateFrom = v; saveMobileCalFilter(); renderExpensesListContent(); },
    setExpenseTo: (v) => { state.expenseDateTo = v; saveMobileCalFilter(); renderExpensesListContent(); },
    setExpenseSubTab: (t) => { state.expenseSubTab = t; renderExpensesListContent(); },
    onPartyTxnSearch: (v) => { state.partySearchQuery = v; renderPartyDetailContent(); },
    togglePartyPendingFilter: (t, chk) => {
      if (chk && !state.partyPendingFilters.includes(t)) state.partyPendingFilters.push(t);
      if (!chk) state.partyPendingFilters = state.partyPendingFilters.filter(x => x !== t);
    },
    clearPartyFilters: () => { state.partySelectedFilters = []; closeSheet(true); renderPartyDetailContent(); },
    applyPartyFilters: () => { state.partySelectedFilters = state.partyPendingFilters.slice(); closeSheet(true); renderPartyDetailContent(); },
    openAllPartyFilterSheet,
    toggleAllPartyPendingFilter: (o, chk) => {
      if (chk && !state.allPartyPendingFilters.includes(o)) state.allPartyPendingFilters.push(o);
      if (!chk) state.allPartyPendingFilters = state.allPartyPendingFilters.filter(x => x !== o);
    },
    clearAllPartyFilters: () => { state.allPartySelectedFilters = []; closeSheet(); renderCurrentTab(); },
    applyAllPartyFilters: () => { state.allPartySelectedFilters = state.allPartyPendingFilters.slice(); closeSheet(); renderCurrentTab(); },
    openItemForm,
    submitItemForm,
    openItemDetail,
    openBulkItemStatusModal,
    renderBulkItemStatusModal,
    toggleBulkStatusItem,
    toggleAllBulkStatusItems,
    submitBulkItemStatus,
    bulkUpdateSaveAll,
    previewTxnAsChallan,
    duplicateTxn,
    cancelTxn,
    convertTxnToReturn,
    setInvDraftField,
    toggleInvDraftColumn,
    saveInvoiceDesignSettings,
    openPrefixSuffixSettings,
    setPrefixSuffixField,
    pickPrefixSuffixPreset,
    savePrefixSuffixSettings,
    openAdditionalChargesSettings,
    setAddChargeMasterEnabled,
    setAddChargeAppliesTo,
    setAddChargeRowField,
    saveAdditionalChargesSettings,
    onTxnInlineItemSearch,
    setInvoicePreviewZoom,
    stepInvoicePreviewZoom,
    toastLockedAmount,
    shareItem: (id) => {
      const it = ((state.company && state.company.items) || []).find(x => x.id === id);
      if (!it) return;
      const txt = `${it.name} - Sale: ${esc(fmtMoney(it.salePrice || 0))} - Stock: ${it.stock || 0}`;
      if (navigator.share) navigator.share({ title: it.name, text: txt }).catch(() => {});
      else if (navigator.clipboard) { navigator.clipboard.writeText(txt); showToast('Item copied'); }
    },
    previewTxn,
    printTxn,
    switchInvoicePreviewTemplate,
    printCurrentInvoicePreview,
    scaleMobileInvoicePreview,
    openWhatsAppShare,
    openGmailShare,
    shareTxnViaTempPdf,
    shareTxn,
    deleteTxn,
    openReport,
    openReportsMenu,
    setReportPreset,
    setReportDateFrom,
    setReportDateTo,
    onReportSearchInput,
    printCurrentReport,
    exportCurrentReportPdf,
    exportCurrentReportExcel,
    openCashBank,
    openCashInHand,
    openBankAccounts,
    openBankAccountDetail,
    openAddBankForm,
    submitAddBankForm,
    openEditBankForm,
    submitEditBankForm,
    setDefaultBankAccount,
    openCashBankTransferModal,
    submitCashBankTransfer,
    openActivityLog,
    openEditCompanyForm,
    submitEditCompanyForm,
    openCompanySwitcher,
    openAdminCompanyPicker,
    openCompanyFromAdmin,
    openAddCompanyForm,
    submitAddCompanyForm,
    openGodownManagement,
    printGodownTransfer,
    openManufacture,
    printManufactureReceipt,
    openLoanAccounts,
    openImportExport,
    openTallyExport,
    openBulkUpdateItems,
    openRecycleBin,
    openInvoiceDesigner,
    generateRandomAdminPwd,
    adminCreateUser,
    adminApproveUser,
    adminToggleRestrict,
    adminDeleteUser,
    adminOpenResetPwd,
    adminSubmitResetPwd,
    selectCompany,
    openNotifications,
    openSettings,
    openBackupRestoreModal,
    importLocalBackupFile,
    onP2pTransferKindChange,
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
