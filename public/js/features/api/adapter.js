/*
 * E2MFeatures.api: compatibility adapter for Part 3 feature modules.
 *
 * API mode: this project mounts /api/v1 in server/api-v1/index.js, so use it directly.
 * Avoid a separate /health round-trip on every full-page navigation. The narrowly-scoped
 * ROUTE_NOT_FOUND fallback below remains available for routes that still live on /api.
 *
 * Per-request fallback:
 *   Only when the response error code is exactly "ROUTE_NOT_FOUND" (a structured code that Part 1
 *   must return for an unregistered /api/v1 route). Resource errors (missing task, member, etc.)
 *   never carry that code and never trigger a fallback. Matching on message text is not used.
 *
 * Never falls back on 401, 403, 404 resource errors, 409, 422, 429, 500, or network errors.
 * Does NOT create or modify window.E2M (owned by Part 2).
 * Returns { data, meta }. Throws ApiError with status, code, message, details, fieldErrors.
 */
(function () {
  'use strict';
  const root = (window.E2MFeatures = window.E2MFeatures || {});
  const V1 = '/api/v1';
  const LEGACY = '/api';
  const ROUTE_NOT_FOUND = 'ROUTE_NOT_FOUND';

  // The current application always mounts the v1 router. Keeping this synchronous avoids
  // an extra network request before every feature request after a page navigation.
  let mode = 'v1';

  class ApiError extends Error {
    constructor(status, code, message, details, fieldErrors) {
      super(message);
      this.name = 'ApiError';
      this.status = status;
      this.code = code || 'error';
      this.details = details || null;
      this.fieldErrors = fieldErrors || null;
    }
  }

  const esc = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const NETWORK_MSG = 'Network error. Check your connection and try again.';

  function sessionExpired(path) {
    if (String(path).startsWith('/auth/')) return;
    var login = window.E2M && window.E2M.pageUrl ? window.E2M.pageUrl('/login.html') : '/login.html';
    location.replace(login + '?expired=1&next=' + encodeURIComponent(location.pathname + location.search));
  }

  /* Static-host demo data: instant, local, clearly sample-only (the shell shows
     a demo banner). Keeps the dashboard useful on GitHub Pages with no server. */
  function demoData(path, method) {
    var clean = String(path).split('?')[0];
    var day = function (offset) { return new Date(Date.now() + offset * 86400000).toISOString().slice(0, 10); };
    if (method !== 'GET') return { ok: true, demo: true };
    if (clean === '/dashboard/summary' || clean === '/analytics') {
      var trend = [];
      var completed = [2, 3, 1, 4, 3, 5, 2, 4, 6, 3, 5, 4, 6, 5];
      for (var i = 0; i < completed.length; i += 1) trend.push({ day: day(i - completed.length + 1), completed: completed[i] });
      return { range: '30d', scope: 'workspace', total: 48, overdue: 3, completionRate: 72,
        statusCounts: { assigned: 9, in_progress: 11, blocked: 2, submitted_for_review: 5, changes_requested: 3, approved: 6, completed: 12 },
        priorityCounts: { low: 8, normal: 22, high: 13, urgent: 5 }, trend: trend,
        workload: [{ name: 'Sara', active: 8 }, { name: 'Ahmed', active: 6 }, { name: 'Mona', active: 5 }, { name: 'Karim', active: 4 }],
        reviewQueue: 5 };
    }
    if (clean === '/tasks') {
      var mine = function (status, progress) { return [{ user_id: 'demo-owner', status: status, progress: progress }]; };
      return { tasks: [
        { id: 'demo-1', title: 'Review this week\'s submitted evidence', status: 'submitted_for_review', due_date: day(0), assignees: mine('submitted_for_review', 100) },
        { id: 'demo-2', title: 'Approve the new onboarding checklist', status: 'in_progress', due_date: day(1), assignees: mine('in_progress', 60) },
        { id: 'demo-3', title: 'Follow up the overdue customer report', status: 'assigned', due_date: day(-1), assignees: mine('assigned', 10) },
        { id: 'demo-4', title: 'Prepare Monday team assignments', status: 'assigned', due_date: day(3), assignees: [{ user_id: 'demo-sara', status: 'assigned', progress: 0 }] },
        { id: 'demo-5', title: 'Check blocked tasks with team leads', status: 'blocked', due_date: day(2), assignees: mine('blocked', 35) },
        { id: 'demo-6', title: 'Publish the weekly progress summary', status: 'in_progress', due_date: day(5), assignees: [{ user_id: 'demo-sara', status: 'in_progress', progress: 45 }] },
      ] };
    }
    if (clean === '/notifications') {
      return { unread: 2, items: [
        { id: 'demo-n1', kind: 'submitted_for_review', title: 'Sara submitted evidence for review', created_at: new Date(Date.now() - 3600000).toISOString(), read_at: null, link: null },
        { id: 'demo-n2', kind: 'deadline', title: 'A task is due today', created_at: new Date(Date.now() - 7200000).toISOString(), read_at: null, link: null },
        { id: 'demo-n3', kind: 'task_assigned', title: 'New task assigned in the demo workspace', created_at: new Date(Date.now() - 86400000).toISOString(), read_at: new Date().toISOString(), link: null },
      ] };
    }
    if (clean === '/workspace/dashboards') return [];
    return {};
  }

  async function readJson(res) {
    const type = res.headers.get('content-type') || '';
    if (!type.includes('application/json')) return null;
    try { return await res.json(); } catch (_) { return null; }
  }

  function errorFrom(status, json) {
    const e = json && json.error;
    if (e && typeof e === 'object') return new ApiError(status, e.code, e.message || 'Request failed.', e.details, e.fieldErrors);
    if (typeof e === 'string') return new ApiError(status, 'error', e);
    return new ApiError(status, 'error', 'Something went wrong. Please try again.');
  }

  function isRouteNotFound(json) {
    return !!(json && json.error && typeof json.error === 'object' && json.error.code === ROUTE_NOT_FOUND);
  }

  function detectMode() {
    return Promise.resolve(mode);
  }

  function normalize(json) {
    if (json && typeof json === 'object' && !Array.isArray(json) && 'data' in json) {
      return { data: json.data, meta: json.meta || null };
    }
    return { data: json, meta: null };
  }

  async function send(base, path, method, body) {
    const headers = { Accept: 'application/json' };
    if (method !== 'GET') headers['x-e2m-request'] = '1';
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    const controller = typeof AbortController === 'function' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), 8000) : null;
    try {
      return await fetch(base + path, {
        method, headers, credentials: 'same-origin',
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: controller ? controller.signal : undefined,
      });
    } finally { if (timer) clearTimeout(timer); }
  }

  async function request(path, options = {}) {
    const method = (options.method || 'GET').toUpperCase();
    if (window.E2M && window.E2M.demoMode) return { data: demoData(path, method), meta: null };
    const body = options.body;
    const base = (await detectMode()) === 'v1' ? V1 : LEGACY;
    let res;
    let json;
    try {
      res = await send(base, path, method, body);
      json = await readJson(res);
      if (base === V1 && !res.ok && isRouteNotFound(json)) {
        res = await send(LEGACY, path, method, body);
        json = await readJson(res);
      }
    } catch (err) {
      if (err && err.name === 'AbortError') throw new ApiError(0, 'timeout', 'The server took too long to respond. Check your connection and try again.');
      throw new ApiError(0, 'network', NETWORK_MSG);
    }
    if (res.status === 401) {
      sessionExpired(path);
      throw new ApiError(401, 'unauthenticated', 'Your session has expired. Sign in again.');
    }
    if (!res.ok) throw errorFrom(res.status, json);
    return normalize(json);
  }

  // Upload with real byte progress. Same mode and fallback rules as request().
  async function upload(path, body, onProgress) {
    const base = (await detectMode()) === 'v1' ? V1 : LEGACY;
    const post = (b) => new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open('POST', b + path, true);
      xhr.setRequestHeader('Accept', 'application/json');
      xhr.setRequestHeader('Content-Type', 'application/json');
      xhr.setRequestHeader('x-e2m-request', '1');
      xhr.upload.onprogress = (e) => { if (e.lengthComputable && onProgress) onProgress(e.loaded / e.total); };
      xhr.onerror = () => reject(new ApiError(0, 'network', 'Network error during upload. Check your connection and try again.'));
      xhr.onload = () => {
        let j = null;
        try { j = JSON.parse(xhr.responseText); } catch (_) { j = null; }
        resolve({ status: xhr.status, json: j });
      };
      xhr.send(JSON.stringify(body));
    });
    let r = await post(base);
    if (base === V1 && r.status >= 400 && isRouteNotFound(r.json)) r = await post(LEGACY);
    if (r.status === 401) { sessionExpired(path); throw new ApiError(401, 'unauthenticated', 'Your session has expired.'); }
    if (r.status < 200 || r.status >= 300) throw errorFrom(r.status, r.json);
    return normalize(r.json);
  }

  // Returns the array for a key whether the server sent an array, { key: [] }, or { data: { key: [] } }.
  const pick = (data, key) => {
    if (Array.isArray(data)) return data;
    if (data && Array.isArray(data[key])) return data[key];
    return [];
  };

  root.api = {
    request,
    get: (p) => request(p),
    post: (p, b) => request(p, { method: 'POST', body: b || {} }),
    patch: (p, b) => request(p, { method: 'PATCH', body: b || {} }),
    put: (p, b) => request(p, { method: 'PUT', body: b || {} }),
    del: (p) => request(p, { method: 'DELETE' }),
    upload,
    detectMode,
    ApiError,
  };
  root.esc = esc;
  root.pick = pick;
})();
