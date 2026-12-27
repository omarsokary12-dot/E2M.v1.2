'use strict';
/* v1.2 DB audit — migration file hygiene, ordering, idempotency markers,
 * seed/reset/shim/audit SQL safety (text analysis only; nothing executes). */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { schema, ROOT } = require('./schema');

const s = schema();
const migDir = path.join(ROOT, 'supabase/migrations');
const migFiles = fs.readdirSync(migDir).filter((f) => f.endsWith('.sql')).sort();

test('migrations are numbered 001..012 with no gaps or duplicates', () => {
  assert.deepEqual(migFiles.map((f) => f.slice(0, 3)),
    ['001', '002', '003', '004', '005', '006', '007', '008', '009', '010', '011', '012']);
  for (const f of migFiles) assert.match(f, /^\d{3}_[a-z0-9_]+\.sql$/);
});

for (const { rel, sql } of s.files) {
  test(`${rel}: header, no destructive DDL, no secrets, balanced dollar-quotes`, () => {
    assert.match(sql.trimStart(), /^--/, 'file must start with an explanatory header comment');
    const code = sql.split('\n').filter((l) => !l.trimStart().startsWith('--')).join('\n');
    assert.doesNotMatch(code, /\bdrop\s+table\b/i, 'migrations must not drop tables');
    assert.doesNotMatch(code, /\btruncate\b/i, 'migrations must not truncate');
    // DELETE is only allowed inside function bodies (workflow RPCs), always
    // scoped with WHERE — never as a top-level migration statement.
    const topLevel = code.replace(/\$\w*\$[\s\S]*?\$\w*\$/g, '$$ $$');
    if (rel.includes('009_')) {
      // Known, intentional: 009 removes legacy employee department grants.
      // It is scoped and idempotent, but it IS a data-changing migration.
      assert.match(topLevel, /delete from public\.membership_permissions mp[\s\S]*?security_role = 'employee' and mp\.scope = 'department'/);
      assert.equal((topLevel.match(/delete\s+from/gi) || []).length, 1);
    } else {
      assert.doesNotMatch(topLevel, /\bdelete\s+from\b/i, 'no top-level DELETE in a migration');
    }
    for (const m of code.matchAll(/delete\s+from\s+public\.(\w+)([\s\S]*?);/gi)) {
      assert.match(m[2], /\bwhere\b/i, `unscoped DELETE on ${m[1]}`);
    }
    assert.doesNotMatch(sql, /service_role_key|sbp_[a-z0-9]|eyJ[a-zA-Z0-9_-]{20,}|password\s*=/i,
      'no secrets in migration files');
    const dollars = (sql.match(/\$\w*\$/g) || []).length;
    assert.equal(dollars % 2, 0, 'dollar-quote delimiters must balance');
    assert.ok(code.trimEnd().endsWith(';'), 'last code line should end a complete statement');
  });

  test(`${rel}: idempotency markers on creates`, () => {
    const code = sql.split('\n').filter((l) => !l.trimStart().startsWith('--')).join('\n');
    for (const m of code.matchAll(/create\s+(table|index|unique index|schema)\s+(?!if not exists)/gi)) {
      assert.fail(`${rel}: "create ${m[1]}" without IF NOT EXISTS breaks re-runs`);
    }
    // Policies from 003 onward must be drop-if-exists + create pairs.
    // (002 is the documented exception: run-once, see report.)
    if (!rel.includes('002_') && !rel.includes('001_')) {
      const creates = (code.match(/create policy/g) || []).length;
      const drops = (code.match(/drop policy if exists/g) || []).length;
      assert.ok(drops >= creates, `${rel}: every CREATE POLICY needs a preceding DROP POLICY IF EXISTS`);
    }
    for (const m of code.matchAll(/create\s+trigger\s+(\w+)/gi)) {
      assert.match(code, new RegExp(`drop trigger if exists ${m[1]}\\b`),
        `${rel}: trigger ${m[1]} needs DROP TRIGGER IF EXISTS before CREATE`);
    }
  });
}

test('002 is run-once by design: its 51 policies have no DROP IF EXISTS (documented limitation)', () => {
  const sql = s.read('supabase/migrations/002_multi_tenant.sql');
  assert.equal((sql.match(/create policy/g) || []).length, 51);
  assert.equal((sql.match(/drop policy if exists/g) || []).length, 0);
  assert.match(sql, /RENAMED to legacy_\*, never dropped/);
});

test('012 is additive and transactional', () => {
  const sql = s.read('supabase/migrations/012_v12_hardening.sql');
  assert.match(sql, /^begin;/m);
  assert.match(sql, /^commit;/m);
  assert.doesNotMatch(sql, /\bdrop\s+(table|column)\b/i);
  assert.match(sql, /PREFLIGHT/);
});

test('seed.sql is intentionally empty and contains no data or secrets', () => {
  const sql = s.read('supabase/seed.sql');
  assert.doesNotMatch(sql, /\binsert\b|\bupdate\b|\bdelete\b/i);
  assert.match(sql, /Intentionally empty/);
});

test('reset script is clearly labelled destructive and transactional (never run by tests)', () => {
  const sql = s.read('supabase/admin/reset-all-application-data.sql');
  assert.match(sql, /DESTRUCTIVE/);
  assert.match(sql, /after taking a backup/);
  assert.match(sql, /^begin;/m);
  assert.match(sql, /^commit;/m);
  // It must not be referenced by any migration or by package.json scripts.
  for (const { sql: mig } of s.files) assert.doesNotMatch(mig, /reset-all-application-data/);
  assert.doesNotMatch(s.read('package.json'), /reset-all-application-data/);
});

test('manual audit + diagnostic SQL are SELECT-only', () => {
  for (const rel of ['supabase/tests/manual-readonly-audit.sql',
    'supabase/tests/auth-user-delete-diagnostic.sql']) {
    const code = s.read(rel).split('\n')
      .filter((l) => !l.trimStart().startsWith('--')).join('\n');
    assert.doesNotMatch(code, /^\s*(insert|update|delete|drop|truncate|alter|grant|revoke)\b/im, rel);
    assert.match(code, /\bselect\b/i);
  }
});

test('local shim is labelled test-only and never referenced by migrations', () => {
  const sql = s.read('supabase/tests/local-supabase-shim.sql');
  assert.match(sql, /TEST-ONLY/);
  assert.match(sql, /NEVER run this against a real Supabase project/);
  for (const { sql: mig } of s.files) assert.doesNotMatch(mig, /mock_sessions|mock_storage/);
});

test('storage buckets are private with size and MIME limits', () => {
  const all = s.read('supabase/policies/storage.sql') + s.read('supabase/policies/storage-conversations.sql');
  for (const bucket of ['avatars', 'task-evidence', 'conversation-files']) {
    assert.match(all, new RegExp(`'${bucket}', '${bucket}', false,`), `${bucket} must be private`);
  }
  assert.match(all, /file_size_limit/);
  assert.match(all, /allowed_mime_types/);
  assert.doesNotMatch(all, /public\s*=\s*true/);
});

test('function-privilege SQL test still guards the internal helpers', () => {
  const sql = s.read('supabase/tests/security-function-privileges.sql');
  for (const fn of ['store_invite_code', 'seed_job_titles', 'write_audit', 'notify', 'log_task']) {
    assert.match(sql, new RegExp(fn));
  }
  assert.match(sql, /search_path=pg_catalog, public, extensions, pg_temp/);
});
