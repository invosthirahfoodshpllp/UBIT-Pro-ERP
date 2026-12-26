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
  const GITHUB_TOKEN_SESSION_KEY = 'ubit_github_token_session';
  const PWD_SALT = 'ubit_salt_2026_';
  const CLOUD_BASE = 'https://invosthirahfoodshpllp.github.io/UBIT-Pro-ERP';
  const DEFAULT_GH = { owner: 'invosthirahfoodshpllp', repo: 'UBIT-Pro-ERP', branch: 'main' };

  const isFileProtocol = window.location.protocol === 'file:';
  const isLocalHost = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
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

  function hexToBytes(hex) {
    const clean = String(hex || '').replace(/\s+/g, '');
    const out = new Uint8Array(clean.length / 2);
    for (let i = 0; i < out.length; i++) {
      out[i] = parseInt(clean.substr(i * 2, 2), 16);
    }
    return out;
  }

  function bytesToHex(buf) {
    return Array.from(new Uint8Array(buf)).map(function (b) {
      return b.toString(16).padStart(2, '0');
    }).join('');
  }

  async function pbkdf2Hex(inputPwd, saltHex, iterations, hashAlg, byteLen) {
    const enc = new TextEncoder();
    const keyMaterial = await window.crypto.subtle.importKey(
      'raw',
      enc.encode(String(inputPwd || '')),
      'PBKDF2',
      false,
      ['deriveBits']
    );
    const saltBytes = hexToBytes(saltHex);
    const bits = await window.crypto.subtle.deriveBits(
      { name: 'PBKDF2', salt: saltBytes, iterations: iterations, hash: hashAlg },
      keyMaterial,
      byteLen * 8
    );
    return bytesToHex(bits);
  }

  async function verifyPasswordClient(inputPwd, storedPwd) {
    if (!storedPwd) return false;
    const stored = String(storedPwd);
    if (stored.startsWith('pbkdf2:') && window.crypto && window.crypto.subtle) {
      const parts = stored.split(':');
      if (parts.length === 4) {
        const iters = parseInt(parts[1], 10) || 100000;
        const saltHex = parts[2];
        const expectedHex = parts[3].toLowerCase();
        const byteLen = Math.max(16, Math.floor(expectedHex.length / 2));
        const sha1Hex = (await pbkdf2Hex(inputPwd, saltHex, iters, 'SHA-1', byteLen)).toLowerCase();
        if (sha1Hex === expectedHex) return true;
        const sha256Hex = (await pbkdf2Hex(inputPwd, saltHex, iters, 'SHA-256', byteLen)).toLowerCase();
        return sha256Hex === expectedHex;
      }
    }
    if (stored.startsWith('sha256:') && window.crypto && window.crypto.subtle) {
      const expectedHex = stored.slice(7).toLowerCase();
      const actualHex = (await sha256SaltedHex(inputPwd)).toLowerCase();
      return actualHex === expectedHex;
    }
    // Plaintext password comparison removed; only PBKDF2/SHA-256 hashes are accepted.
    return false;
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
    if (isLocalHost) {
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
    let cfg = {};
    try {
      cfg = JSON.parse(localStorage.getItem(GITHUB_CFG_KEY) || '{}') || {};
    } catch (e) {
      cfg = {};
    }
    let sessTok = '';
    try {
      sessTok = sessionStorage.getItem(GITHUB_TOKEN_SESSION_KEY) ||
        localStorage.getItem(GITHUB_TOKEN_SESSION_KEY) ||
        sessionStorage.getItem('ubit_erp_github_token_v1') ||
        localStorage.getItem('ubit_erp_github_token_v1') || '';
    } catch (e) {}
    return {
      owner: cfg.owner || DEFAULT_GH.owner,
      repo: cfg.repo || DEFAULT_GH.repo,
      branch: cfg.branch || DEFAULT_GH.branch,
      token: cfg.token || sessTok || ''
    };
  }

  function decodeBase64Utf8(b64) {
    const bin = atob(String(b64 || '').replace(/\s/g, ''));
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder().decode(bytes).replace(/^\uFEFF/, '');
  }

  function encodeBase64Utf8(str) {
    const bytes = new TextEncoder().encode(str);
    let bin = '';
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin);
  }

  async function fetchCloudJson(relPath) {
    const gh = getGithubConfig();
    const cleanPath = String(relPath || '').replace(/^\/+/, '');
    // Only call GitHub REST API when a token is configured to avoid anonymous 403/429 rate limits
    if (gh.owner && gh.repo && gh.token) {
      try {
        const hdrs = { Accept: 'application/vnd.github+json', Authorization: 'Bearer ' + gh.token };
        const url = 'https://api.github.com/repos/' + encodeURIComponent(gh.owner) + '/' +
          encodeURIComponent(gh.repo) + '/contents/' + cleanPath + '?ref=' +
          encodeURIComponent(gh.branch || 'main') + '&_t=' + Date.now();
        const r = await fetch(url, { headers: hdrs, cache: 'no-store' });
        if (r.ok) {
          const j = await r.json();
          if (j && j.content) {
            return JSON.parse(decodeBase64Utf8(j.content));
          }
          if (j && j.download_url) {
            const rawRes = await fetch(j.download_url + '?_t=' + Date.now(), { cache: 'no-store' });
            if (rawRes.ok) {
              const txt = (await rawRes.text()).replace(/^\uFEFF/, '');
              return JSON.parse(txt);
            }
          }
        }
      } catch (e) {}
    }
    if (!isFileProtocol) {
      try {
        const r2 = await fetch('./' + cleanPath + '?_t=' + Date.now(), { cache: 'no-store' });
        if (r2.ok) {
          const txt = (await r2.text()).replace(/^\uFEFF/, '');
          return JSON.parse(txt);
        }
      } catch (e) {}
    }
    try {
      const r3 = await fetch(CLOUD_BASE + '/' + cleanPath + '?_t=' + Date.now(), { cache: 'no-store' });
      if (r3.ok) {
        const txt = (await r3.text()).replace(/^\uFEFF/, '');
        return JSON.parse(txt);
      }
    } catch (e) {}
    return null;
  }

  function mergeSystemUsers(primaryUsers, extraUsers) {
    const map = new Map();
    const lists = [primaryUsers, extraUsers];
    for (let i = 0; i < lists.length; i++) {
      const list = lists[i];
      if (!Array.isArray(list)) continue;
      for (let j = 0; j < list.length; j++) {
        const u = list[j];
        if (!u || !u.username) continue;
        const key = String(u.username).toLowerCase();
        const prev = map.get(key);
        map.set(key, prev ? Object.assign({}, prev, u) : Object.assign({}, u));
      }
    }
    return Array.from(map.values());
  }

  async function fetchLicenseAdminRegistryUsers() {
    const urls = [];
    if (!isFileProtocol) urls.push('./license-admin.html?_t=' + Date.now());
    urls.push(CLOUD_BASE + '/license-admin.html?_t=' + Date.now());
    for (let i = 0; i < urls.length; i++) {
      try {
        const r = await fetch(urls[i], { cache: 'no-store' });
        if (!r.ok) continue;
        const html = await r.text();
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

  async function commitCloudJson(relPath, obj, message) {
    const gh = getGithubConfig();
    if (!gh.owner || !gh.repo || !gh.token) return false;
    const cleanPath = String(relPath || '').replace(/^\/+/, '');
    const apiUrl = 'https://api.github.com/repos/' + encodeURIComponent(gh.owner) + '/' +
      encodeURIComponent(gh.repo) + '/contents/' + cleanPath;
    const hdrs = {
      Accept: 'application/vnd.github+json',
      Authorization: 'Bearer ' + gh.token,
      'Content-Type': 'application/json'
    };
    let sha = null;
    try {
      const getRes = await fetch(apiUrl + '?ref=' + encodeURIComponent(gh.branch || 'main') + '&_t=' + Date.now(), {
        headers: hdrs,
        cache: 'no-store'
      });
      if (getRes.ok) {
        const j = await getRes.json();
        if (j && j.sha) sha = j.sha;
      }
    } catch (e) {}
    const body = {
      message: message || '[Cloud Sync] Update ' + cleanPath,
      content: encodeBase64Utf8(JSON.stringify(obj, null, 2)),
      branch: gh.branch || 'main'
    };
    if (sha) body.sha = sha;
    try {
      const putRes = await fetch(apiUrl, { method: 'PUT', headers: hdrs, body: JSON.stringify(body) });
      return putRes.ok;
    } catch (e) {
      return false;
    }
  }

  async function loadCompanyIndexFast() {
    const deleted = new Set(getDeletedCompanyIds());
    const gh = getGithubConfig();
    let list = [];

    if (gh.owner && gh.repo && gh.token) {
      try {
        const hdrs = { Accept: 'application/vnd.github+json', Authorization: 'Bearer ' + gh.token };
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

    if (list.length === 0) {
      try {
        const cloudIdx = await fetchCloudJson('data/companies/index.json');
        if (Array.isArray(cloudIdx)) {
          cloudIdx.forEach(function (c) {
            if (c && c.id && !deleted.has(c.id) && !list.some(function (x) { return x && x.id === c.id; })) {
              list.push(c);
            }
          });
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

  async function authenticateUser(username, password, mac, platform) {
    const cleanUser = String(username || '').trim();
    const rawPwd = String(password || '');
    const clientPlatform = platform || 'desktop';

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      return { success: false, error: 'Internet connection is required to sign in to UBIT Pro ERP Cloud.' };
    }

    if (isLocalHost) {
      try {
        const ctrl = new AbortController();
        const tid = setTimeout(function () { ctrl.abort(); }, 2500);
        const res = await fetch(API_BASE + '/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'same-origin',
          body: JSON.stringify({ username: cleanUser, password: rawPwd, mac: mac, platform: clientPlatform }),
          signal: ctrl.signal
        });
        clearTimeout(tid);
        const ct = res.headers.get('content-type') || '';
        if (ct.includes('application/json')) {
          const json = await res.json();
          if (res.ok && json && json.success) {
            const licType = (json.user && json.user.licenseType) || 'desktop_mobile';
            const isSuper = isSuperAdminUser(json.user);
            if (!isSuper) {
              if (clientPlatform === 'desktop' && licType === 'mobile') {
                return { success: false, error: 'This license is restricted to Mobile App only.' };
              }
              if (clientPlatform === 'mobile' && licType === 'desktop') {
                return { success: false, error: 'This license is restricted to Desktop only.' };
              }
            }
            return { success: true, user: json.user, token: json.token || null };
          }
          if (res.status !== 401) {
            return { success: false, error: (json && json.error) || 'Invalid User ID or Password' };
          }
        }
      } catch (e) {}
    }

    // Cloud GitHub authentication (authoritative data/system.json; never let stale localStorage overwrite server fields)
    const remoteSys = await fetchCloudJson('data/system.json');
    const hasRemoteUsers = !!(remoteSys && Array.isArray(remoteSys.users) && remoteSys.users.length > 0);
    let sys = hasRemoteUsers ? remoteSys : { users: [] };
    if (hasRemoteUsers) {
      const adminRegUsers = await fetchLicenseAdminRegistryUsers();
      // Only add users from adminRegUsers that are missing on remote; remote always wins for existing users
      sys.users = mergeSystemUsers(adminRegUsers, sys.users);
    } else {
      const adminRegUsers = await fetchLicenseAdminRegistryUsers();
      let localUsers = [];
      try {
        const rawSys = localStorage.getItem(SYSTEM_KEY);
        if (rawSys) {
          const parsedLocal = JSON.parse(rawSys);
          if (parsedLocal && Array.isArray(parsedLocal.users)) localUsers = parsedLocal.users;
        }
      } catch (e) {}
      sys.users = mergeSystemUsers(adminRegUsers, localUsers);
    }
    if (!sys || !Array.isArray(sys.users) || sys.users.length === 0) {
      return { success: false, error: 'Unable to reach GitHub Cloud server. Please check your internet connection.' };
    }
    try { localStorage.setItem(SYSTEM_KEY, JSON.stringify(sys)); } catch (e) {}

    const users = sys.users;
    const found = users.find(function (u) {
      return u && u.username && u.username.toLowerCase() === cleanUser.toLowerCase();
    });

    if (!found || !(await verifyPasswordClient(rawPwd, found.password))) {
      return { success: false, error: 'Invalid User ID or Password' };
    }
    if (found.isRestricted) {
      return { success: false, error: 'Access Suspended: Software usage has been restricted by Administrator.' };
    }
    if (!isSuperAdminUser(found) && isUserExpired(found)) {
      if (found.isTrial) {
        return { success: false, error: '7-Day Trial Expired: Please contact Super Admin to approve and extend your license.' };
      }
      return { success: false, error: 'License Expired: Please contact Administrator to renew your subscription.' };
    }
    if (!isSuperAdminUser(found) && found.isAuthenticated === false && !found.isTrial) {
      return { success: false, error: 'Account Pending Approval: Please wait for Super Admin to activate your license.' };
    }
    const licType = found.licenseType || 'desktop_mobile';
    if (!isSuperAdminUser(found)) {
      if (clientPlatform === 'desktop' && licType === 'mobile') {
        return { success: false, error: 'This license is restricted to Mobile App only.' };
      }
      if (clientPlatform === 'mobile' && licType === 'desktop') {
        return { success: false, error: 'This license is restricted to Desktop only.' };
      }
    }

    if (!isSuperAdminUser(found) && mac) {
      const licCount = Math.max(1, parseInt(found.desktopLicenseCount ?? found.licenseCount ?? 1, 10) || 1);
      if (!Array.isArray(found.bondedDesktopMacs)) {
        found.bondedDesktopMacs = found.bondedMacId ? [found.bondedMacId] : (found.activeMacId ? [found.activeMacId] : []);
      }
      if (!found.bondedDesktopMacs.includes(mac)) {
        if (found.bondedDesktopMacs.length >= licCount) {
          return {
            success: false,
            error: 'PC Device limit reached (' + found.bondedDesktopMacs.length + '/' + licCount + ' license(s) used). Purchase an additional license or contact Administrator.'
          };
        }
        found.bondedDesktopMacs.push(mac);
      }
      if (!Array.isArray(found.macHistory)) found.macHistory = [];
      found.activeMacId = mac;
      found.bondedMacId = found.bondedDesktopMacs[0] || mac;
      const exM = found.macHistory.find(function (m) { return m.macId === mac; });
      if (exM) {
        exM.isActive = true;
        exM.status = 'active';
        exM.lastLogin = new Date().toISOString();
      } else {
        found.macHistory.push({ macId: mac, platform: 'desktop', isActive: true, status: 'active', lastLogin: new Date().toISOString() });
      }
      try { localStorage.setItem(SYSTEM_KEY, JSON.stringify(sys)); } catch (e) {}
      commitCloudJson('data/system.json', sys, '[Cloud Auth] Bind desktop ' + mac + ' for ' + found.username).catch(function () {});
    }

    const safeCopy = Object.assign({}, found);
    delete safeCopy.password;
    return { success: true, user: safeCopy };
  }

  async function resetPassword(username, currentPwd, newPwd, mac) {
    const cleanUser = String(username || '').trim();
    if (isLocalHost) {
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
      let sys = await fetchCloudJson('data/system.json');
      if (!sys || !Array.isArray(sys.users)) {
        const rawSys = localStorage.getItem(SYSTEM_KEY);
        sys = rawSys ? JSON.parse(rawSys) : { users: [] };
      }
      const adminRegUsers = await fetchLicenseAdminRegistryUsers();
      sys.users = mergeSystemUsers(sys.users || [], adminRegUsers);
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
      await commitCloudJson('data/system.json', sys, '[Cloud Auth] Password reset for ' + u.username);
      return { success: true, message: 'Password updated successfully!' };
    } catch (e) {
      return { success: false, error: e.message || 'Error resetting password' };
    }
  }

  function saveAuthSession(payload, keepSignedIn) {
    const enriched = Object.assign({}, payload, {
      keepSignedIn: !!keepSignedIn,
      persistedAt: Date.now()
    });
    const serialized = JSON.stringify(enriched);
    try {
      localStorage.removeItem(SESSION_KEY);
      sessionStorage.removeItem(SESSION_KEY);
      if (keepSignedIn) {
        localStorage.setItem(SESSION_KEY, serialized);
        sessionStorage.setItem(SESSION_KEY, serialized);
      } else {
        sessionStorage.setItem(SESSION_KEY, serialized);
      }
    } catch (e) {}
  }

  function tryResumePersistedSession() {
    try {
      const params = new URLSearchParams(window.location.search || '');
      if (params.get('logout') === '1' || params.get('switch') === '1') return false;
      const raw = localStorage.getItem(SESSION_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.user && !parsed.user.isDemo && !isUserExpired(parsed.user)) {
          sessionStorage.setItem(SESSION_KEY, raw);
          if (parsed.token) sessionStorage.setItem('ubit_session_token', parsed.token);
          const uname = String(parsed.user.username || '').toLowerCase();
          if (uname === 'pradheep' || uname === 'hari') {
            window.location.replace('./license-admin.html');
            return true;
          }
          window.location.replace('./index.html');
          return true;
        }
      }
      const adminName = localStorage.getItem(ADMIN_SESSION_KEY);
      if (adminName && (adminName.toLowerCase() === 'pradheep' || adminName.toLowerCase() === 'hari')) {
        sessionStorage.setItem(ADMIN_SESSION_KEY, adminName);
        window.location.replace('./license-admin.html');
        return true;
      }
    } catch (e) {}
    return false;
  }

  document.addEventListener('DOMContentLoaded', function () {
    if (tryResumePersistedSession()) return;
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
