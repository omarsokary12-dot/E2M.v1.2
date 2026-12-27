'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const root = path.join(__dirname, '..', '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');

test('SYS-01 Express mounts the AI route behind the versioned API and shared security middleware', () => {
  const app = read('server/app.js');
  const v1 = read('server/api-v1/index.js');
  assert.match(app, /app\.use\('\/api\/ai', require\('\.\/routes\/ai'\)\)/);
  assert.match(app, /csrfGuard/);
  assert.match(app, /securityHeaders/);
  assert.match(v1, /router\.post\('\/ai\/chat'/);
});

test('SYS-02 production startup requires HTTPS Supabase, service credentials and single-instance acknowledgement', () => {
  const config = read('server/config.js');
  assert.match(config, /production_requires_https/);
  assert.match(config, /SUPABASE_SERVICE_ROLE_KEY/);
  assert.match(config, /E2M_RATE_LIMIT_MODE/);
  assert.match(config, /E2M_SINGLE_INSTANCE_ACK/);
});

test('SYS-03 package scripts expose the complete existing test suite and the five-area review', () => {
  const pkg = JSON.parse(read('package.json'));
  assert.ok(pkg.scripts.test);
  assert.ok(pkg.scripts.check);
  assert.ok(pkg.scripts['test:review']);
  assert.match(pkg.engines.node, />=18/);
});

test('SYS-04 all JavaScript source files pass Node syntax parsing', () => {
  const dirs = ['server', 'public', 'scripts', 'tests'];
  const files = [];
  function walk(dir) {
    for (const item of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, item.name);
      if (item.isDirectory()) walk(full);
      else if (item.name.endsWith('.js')) files.push(full);
    }
  }
  dirs.forEach((dir) => walk(path.join(root, dir)));
  files.push(path.join(root, 'server.js'));
  for (const file of files) {
    const result = spawnSync(process.execPath, ['--check', file], { encoding: 'utf8' });
    assert.equal(result.status, 0, `${path.relative(root, file)}: ${result.stderr || result.stdout}`);
  }
});

test('SYS-05 no real service secrets or local npm artifacts are packaged', () => {
  assert.equal(fs.existsSync(path.join(root, '.env')), false);
  const pkg = JSON.parse(read('package.json'));
  assert.ok(pkg.dependencies.express); // ZIP contains dependency manifests, not an installed node_modules tree.
  const ignore = read('.gitignore');
  assert.match(ignore, /^\.env$/m);
  assert.match(ignore, /^node_modules\/$/m);
});
