// Static-file guard. Runs before express.static so that only intended public
// assets can ever be served, however the path is encoded or normalized:
// - HTML pages are served only by the guarded page routes in app.js, never by
//   the static handler (encoded/dot-segment variants must not bypass pageGuard
//   or the admin-page guard).
// - Sensitive extensions (.tmp, .map, .sql, .bak, .env, ...) and dotfiles are
//   refused even if such a file is accidentally placed under public/.
// - Symlinks that resolve outside the public directory are refused.
'use strict';
const fs = require('fs');
const path = require('path');

const ALLOWED_EXTENSIONS = new Set([
  '.js', '.css', '.png', '.jpg', '.jpeg', '.gif', '.webp', '.svg', '.ico',
  '.woff', '.woff2', '.ttf', '.otf', '.txt', '.webmanifest',
]);

function normalizeRequestPath(rawPath) {
  let decoded;
  try { decoded = decodeURIComponent(String(rawPath || '/')); } catch { return null; }
  if (/[\u0000-\u001f\u007f]/.test(decoded)) return null;
  const slashed = decoded.replace(/\\/g, '/');
  const normalized = path.posix.normalize(`/${slashed.replace(/^\/+/, '')}`);
  return normalized;
}

function createStaticGuard(publicDir) {
  const root = path.resolve(publicDir);
  let realRoot = root;
  try { realRoot = fs.realpathSync(root); } catch { /* root checked per request */ }
  return function staticGuard(req, res, next) {
    const normalized = normalizeRequestPath(req.path);
    const deny = () => res.status(404).type('text').send('Not found.');
    if (!normalized || normalized === '/') return normalized === '/' ? next() : deny();
    const segments = normalized.split('/').filter(Boolean);
    if (segments.some((segment) => segment.startsWith('.'))) return deny();
    const ext = path.posix.extname(normalized).toLowerCase();
    if (!ALLOWED_EXTENSIONS.has(ext)) return deny();
    const candidate = path.join(root, ...segments);
    if (candidate !== root && !candidate.startsWith(root + path.sep)) return deny();
    fs.realpath(candidate, (err, real) => {
      if (err) return next(); // does not exist: let the static handler 404
      if (real !== realRoot && !real.startsWith(realRoot + path.sep)) return deny();
      return next();
    });
  };
}

module.exports = { createStaticGuard, normalizeRequestPath, ALLOWED_EXTENSIONS };
