'use strict';
/* v1.2 DB audit — DB-adjacent code logic (read-only): server/db.js permission
 * levels must agree with SQL level_rank, and every RPC the server calls must
 * exist in the schema and be executable by authenticated. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { schema, ROOT } = require('./schema');
const { can, LEVEL } = require('../../server/db');

const s = schema();
const LEVELS = ['none', 'view', 'create', 'edit', 'manage'];

test('LEVEL ordering matches SQL level_rank() in 002', () => {
  const sql = s.read('supabase/migrations/002_multi_tenant.sql');
  const m = sql.match(/level_rank[\s\S]*?case p when 'none' then (\d+) when 'view' then (\d+) when 'create' then (\d+) when 'edit' then (\d+) when 'manage' then (\d+)/);
  assert.ok(m, 'level_rank definition not found');
  assert.deepEqual(LEVELS.map((l) => LEVEL[l]), m.slice(1).map(Number));
});

const ctx = (role, perms = {}, deptPerms = {}) => ({ me: { role }, perms, deptPerms });

for (const level of LEVELS) {
  test(`can(): owner passes every level (${level}) with no grants`, () => {
    assert.equal(can(ctx('owner'), 'task_management', level), true);
    assert.equal(can(ctx('owner'), 'nonexistent_key', level), true);
  });
  for (const role of ['manager', 'employee']) {
    test(`can(): ${role} with no grant fails level ${level}`, () => {
      assert.equal(can(ctx(role), 'task_management', level), level === 'none' ? true : false);
    });
  }
}

for (const role of ['manager', 'employee']) {
  for (const granted of LEVELS) {
    test(`can(): ${role} granted ${granted} is monotonic across required levels`, () => {
      const results = LEVELS.map((req) =>
        can(ctx(role, { task_management: granted }), 'task_management', req));
      // Once a required level fails, every higher level must also fail.
      const firstFail = results.indexOf(false);
      if (firstFail !== -1) assert.ok(results.slice(firstFail).every((r) => r === false));
      assert.equal(results[LEVELS.indexOf(granted)], true, 'granted level itself must pass');
    });
  }
}

for (const granted of LEVELS) {
  test(`can(): employee ignores department grant ${granted} (workspace grant governs)`, () => {
    for (const req of LEVELS) {
      assert.equal(
        can(ctx('employee', { task_management: 'view' }, { task_management: granted }),
          'task_management', req),
        LEVEL.view >= LEVEL[req],
        `employee + dept ${granted} must not exceed workspace view at req ${req}`);
    }
  });
  test(`can(): manager takes max(workspace, department) at dept=${granted}`, () => {
    for (const req of LEVELS) {
      assert.equal(
        can(ctx('manager', { task_management: 'view' }, { task_management: granted }),
          'task_management', req),
        Math.max(LEVEL.view, LEVEL[granted]) >= LEVEL[req]);
    }
  });
}

test('can(): missing context or member is always false', () => {
  assert.equal(can(null, 'task_management', 'view'), false);
  assert.equal(can({}, 'task_management', 'view'), false);
  assert.equal(can({ me: null, perms: {}, deptPerms: {} }, 'x', 'view'), false);
});

/* Every RPC name the server invokes must exist and be authenticated-callable
 * (the server forwards the signed-in user's token, so RLS/grants apply). */
function serverRpcNames() {
  const names = new Set();
  const walk = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (e.name.endsWith('.js')) {
        const src = fs.readFileSync(p, 'utf8');
        for (const m of src.matchAll(/\.rpc\([^,]+,\s*'([a-z_]+)'/g)) names.add(m[1]);
        for (const m of src.matchAll(/db\.rpc\(req,\s*'([a-z_]+)'/g)) names.add(m[1]);
      }
    }
  };
  walk(path.join(ROOT, 'server'));
  return [...names].sort();
}

const rpcNames = serverRpcNames();
test('server RPC inventory is non-trivial', () => {
  assert.ok(rpcNames.length >= 20, `found only ${rpcNames.length} RPC names`);
});
for (const name of rpcNames) {
  test(`server RPC ${name}: exists in schema and is authenticated-executable`, () => {
    const matches = [...s.functions.values()].filter((f) => f.name === name);
    assert.equal(matches.length, 1, `${name} should resolve to exactly one function`);
    assert.ok(matches[0].grants.has('authenticated'),
      `${name} is called with the user token but lacks authenticated EXECUTE`);
    assert.ok(!matches[0].grants.has('anon'));
  });
}
