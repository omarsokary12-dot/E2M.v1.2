/* E2M auth, cookie-session model. The server owns the Supabase session and stores it in
   HttpOnly cookies. This module only asks the server who the user is (/auth/me) and sends
   credentials (sign-in, sign-up, logout, password actions). No token exists in JavaScript. */
(function () {
  'use strict';
  const E2M = window.E2M;
  if (!E2M) throw new Error('auth.js requires core.js');

  const LOGIN_PATH = E2M.pageUrl ? E2M.pageUrl('/login.html') : '/login.html';
  let meCache = null;
  let mePromise = null;
  let catalogCache = null;
  let catalogPromise = null;

  function nextParam() {
    const here = window.location.pathname + window.location.search;
    return /\/login\.html$/.test(window.location.pathname) ? '' : 'next=' + encodeURIComponent(here);
  }
  function clearCache() { meCache = null; mePromise = null; }

  E2M.auth = {
    /** Loads { user, profile, membership, permissions } once. Rejects on 401 without redirecting. */
    loadMe: function (force) {
      if (E2M.demoMode) { meCache = E2M.demo.me(); return Promise.resolve(meCache); }
      if (!force && meCache) return Promise.resolve(meCache);
      if (!force && mePromise) return mePromise;
      mePromise = E2M.api.get('/auth/me', null, { silentAuth: true }).then(function (res) {
        meCache = res.data || null;
        return meCache;
      }).finally(function () { mePromise = null; });
      return mePromise;
    },

    /** Returns the me payload, or null when there is no valid session. Other errors are thrown. */
    probe: async function (force) {
      try { return await this.loadMe(force); } catch (err) {
        if (err && err.status === 401) return null;
        throw err;
      }
    },

    /** Resolves with the me payload, or redirects to sign-in (keeping the destination) and never resolves. */
    requireSession: async function () {
      const me = await this.probe();
      if (!me) {
        const q = nextParam();
        window.location.replace(LOGIN_PATH + (q ? '?' + q : ''));
        return new Promise(function () {});
      }
      return me;
    },

    /** Convenience for "am I signed in?" checks that need only a boolean. */
    getSession: async function () { return this.probe(); },

    signIn: async function (email, password) {
      const res = await E2M.api.post('/auth/login', { email: email, password: password }, { silentAuth: true });
      clearCache();
      E2M.events.emit('auth:changed', { event: 'SIGNED_IN' });
      return res.data;
    },

    /**
     * Creates the account and, for companies, the workspace; or joins a workspace with a code.
     * payload: { accountType: 'company'|'employee', email, password, fullName, consent: true,
     *            companyName?, inviteCode?, avatarDataUrl, website?, industry?, companySize? }
     * Resolves { signedIn, redirect?, needsConfirmation?, email? }.
     */
    signUp: async function (payload, options) {
      const res = await E2M.api.upload('/auth/signup', payload, { onProgress: options && options.onProgress, silentAuth: true });
      clearCache();
      return res.data || {};
    },

    /** Always the same answer whether or not the email has an account. */
    requestPasswordReset: async function (email) {
      await E2M.api.post('/auth/password/reset', { email: email }, { silentAuth: true });
    },

    /** Requires the session created by the server when the emailed reset link is opened. */
    updatePassword: async function (password) {
      const res = await E2M.api.post('/auth/password/update', { password: password });
      return res.data;
    },

    signOut: async function (options) {
      if (E2M.demoMode) { clearCache(); window.location.replace(E2M.pageUrl('/dashboard.html')); return; }
      try { await E2M.api.post('/auth/logout', {}, { silentAuth: true }); } catch (e) { /* clear locally regardless */ }
      clearCache();
      E2M.events.emit('auth:changed', { event: 'SIGNED_OUT' });
      const next = options && options.next ? options.next : LOGIN_PATH;
      window.location.replace(next);
    },

    /** Called after a protected request is refused. Sends the user to sign-in with a notice. */
    handleExpired: function () {
      clearCache();
      if (/\/login\.html$/.test(window.location.pathname)) return;
      const q = nextParam();
      window.location.replace(LOGIN_PATH + '?expired=1' + (q ? '&' + q : ''));
    },

    /** Canonical permission catalog from Part 1 (GET /permissions/catalog). Cached per page. */
    loadPermissionCatalog: function () {
      if (E2M.demoMode) {
        catalogCache = { version: 'demo', permissions: E2M.demo.permissionKeys.map(function (k) { return { key: k }; }), keys: E2M.demo.permissionKeys.slice() };
        return Promise.resolve(catalogCache);
      }
      if (catalogCache) return Promise.resolve(catalogCache);
      if (!catalogPromise) {
        catalogPromise = E2M.api.get('/permissions/catalog').then(function (res) {
          const list = (res.data && res.data.permissions) || [];
          catalogCache = {
            version: (res.data && res.data.version) || null,
            permissions: list,
            keys: list.map(function (p) { return p.key; }),
          };
          return catalogCache;
        }).finally(function () { catalogPromise = null; });
      }
      return catalogPromise;
    },

    getPermissionCatalog: function () { return catalogCache; },

    getCurrentUser: async function () { const me = await this.loadMe(); return me ? me.user : null; },
    getCurrentMembership: async function () { const me = await this.loadMe(); return me ? me.membership : null; },

    /**
     * UI convenience only. Returns true only for a key that is in the canonical catalog
     * (when loaded) and listed in the signed-in user's permissions. The server enforces every request.
     */
    hasPermission: function (permissionKey, level) {
      if (!meCache || !meCache.permissions || typeof meCache.permissions !== 'object') return false;
      if (catalogCache && catalogCache.keys.indexOf(permissionKey) === -1) return false;
      const ranks = { none: 0, view: 1, create: 2, edit: 3, manage: 4 };
      const effective = Math.max(ranks[meCache.permissions[permissionKey]] || 0, ranks[meCache.departmentPermissions && meCache.departmentPermissions[permissionKey]] || 0);
      return effective >= (ranks[level || 'view'] || 1);
    },
  };
})();
