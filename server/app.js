const path = require('path');
const express = require('express');
const { securityHeaders, requestId, csrfGuard, apiNoStore, requestLog } = require('./security/headers');
const { createStaticGuard } = require('./security/static-guard');
const { limitMiddleware, LIMITS, ip } = require('./security/rate-limit');
const { parseTrustProxy } = require('./config');
const { requireWorkspace } = require('./middleware/workspace');
const { can } = require('./db');
const { notFound, errorHandler } = require('./errors');
const { envelope } = require('./api-v1/envelope');

const LARGE_PATHS = [
  /^\/api\/profile\/avatar$/i, /^\/api\/auth\/signup$/i,
  /^\/api\/tasks\/[^/]+\/evidence\/file$/i,
  /^\/api\/v1\/me\/avatar$/i, /^\/api\/v1\/auth\/signup$/i,
  /^\/api\/v1\/tasks\/[^/]+\/attachments$/i,
  /^\/api\/v1\/conversations\/[^/]+\/attachments$/i,
];

function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.set('etag', false);
  app.set('trust proxy', parseTrustProxy());
  app.use(requestId, requestLog, securityHeaders, apiNoStore);
  app.use('/api/v1', envelope);

  // Reject cross-site mutations and cheaply rate-limit before JSON/multipart/base64 parsing.
  app.use(csrfGuard);
  app.use('/api', limitMiddleware(LIMITS.general, ip));

  // Small JSON bodies everywhere. Base64 evidence needs headroom for 5 MB bytes + encoding overhead.
  const small = express.json({ limit: '64kb', strict: true });
  const photo = express.json({ limit: '3mb', strict: true });
  const evidence = express.json({ limit: '7mb', strict: true });
  const isEvidence = (req) => /^\/api\/tasks\/[^/]+\/evidence\/file$/i.test(req.path);
  const isLarge = (req) => LARGE_PATHS.some((re) => re.test(req.path));
  app.use((req, res, next) => (isEvidence(req) ? evidence : isLarge(req) ? photo : small)(req, res, next));

  const system = require('./routes/system');
  app.use('/api', system.router);
  app.use('/api/auth', require('./routes/auth'));
  app.use('/api/profile', require('./routes/profile'));
  app.use('/api/workspace', require('./routes/workspace'));
  app.use('/api/tasks', require('./routes/tasks'));
  app.use('/api/messages', require('./routes/messages'));
  app.use('/api/notifications', require('./routes/notifications'));
  app.use('/api/analytics', require('./routes/analytics'));
  app.use('/api/ai', require('./routes/ai'));
  const admin = require('./routes/admin');
  app.use('/api/admin', admin.router);
  app.use('/api/v1', require('./api-v1').router);
  app.use('/api', notFound);

  const fs = require('fs');
  const { appConfig } = require('./config');
  const { requireSession } = require('./session');
  const PAGE_ACCESS = Object.freeze({
    'dashboard.html': 'dashboard', 'tasks.html': 'task_management', 'task.html': 'task_management',
    'review.html': 'task_approval', 'team.html': 'team_management', 'messages.html': 'messages',
    'reports.html': 'reports', 'analytics.html': 'analytics', 'organization.html': 'organization',
    'notifications.html': 'notifications', 'settings.html': 'settings', 'profile.html': 'employee_profiles'
  });
  const PAGE_FALLBACKS = [
    ['tasks.html', 'task_management'], ['team.html', 'team_management'], ['messages.html', 'messages'],
    ['notifications.html', 'notifications'], ['profile.html', 'employee_profiles']
  ];
  const pageGuard = (name, req, res, next, sendPage) => {
    const permission = PAGE_ACCESS[name];
    if (!permission) return sendPage();
    requireSession(req, res, (sessionError) => {
      if (sessionError) return sessionError.status === 401 ? res.redirect(302, '/login.html') : next(sessionError);
      requireWorkspace(req, res, (workspaceError) => {
        if (workspaceError) return next(workspaceError);
        if (can(req.ctx, permission, 'view')) return sendPage();
        if (name === 'dashboard.html') {
          const fallback = PAGE_FALLBACKS.find(([, key]) => can(req.ctx, key, 'view'));
          if (fallback) return res.redirect(302, '/' + fallback[0]);
        }
        return res.status(403).type('html').send('<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Access restricted · E2M</title><body style="margin:0;min-height:100vh;display:grid;place-items:center;background:#f3f6ff;font:16px system-ui;color:#25284f"><main style="max-width:440px;padding:32px;text-align:center;background:white;border:1px solid #e5e8f2;border-radius:20px;box-shadow:0 20px 60px #25284f18"><h1>Access restricted</h1><p>Your workspace owner has not granted access to this section.</p><a href="/dashboard.html" style="color:#2b2d5d">Return to your permitted workspace</a></main></body></html>');
      });
    });
  };
  const PUBLIC_DIR = path.join(__dirname, '..', 'public');
  // The static admin page itself is protected; API routes independently repeat the same server-side guard.
  app.get('/admin.html', requireSession, admin.requireAdmin, (req, res, next) => {
    fs.readFile(path.join(PUBLIC_DIR, 'admin.html'), 'utf8', (err, html) => {
      if (err) return next(err);
      res.type('html').send(html.split('__APP_ORIGIN__').join(appConfig().origin));
    });
  });
  app.get(/^\/(?:[a-z0-9-]+\.html)?$/, (req, res, next) => {
    const name = req.path === '/' ? 'index.html' : req.path.slice(1);
    const file = path.join(PUBLIC_DIR, name);
    const sendPage = () => fs.readFile(file, 'utf8', (err, html) => {
      if (err) return next(err);
      res.type('html').send(html.split('__APP_ORIGIN__').join(appConfig().origin));
    });
    if (!file.startsWith(PUBLIC_DIR + path.sep) || !fs.existsSync(file)) return next();
    pageGuard(name, req, res, next, sendPage);
  });
  // Guard first: HTML only via the page routes above; sensitive extensions,
  // dotfiles and symlink escapes are refused even if present under public/.
  app.use(createStaticGuard(PUBLIC_DIR));
  app.use(express.static(PUBLIC_DIR, { dotfiles: 'ignore', index: false }));
  app.use(errorHandler);
  return app;
}

module.exports = { createApp, LARGE_PATHS };
