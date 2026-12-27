'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '../..');
const migration = fs.readFileSync(
  path.join(root, 'supabase/migrations/011_auth_user_delete_compatibility.sql'),
  'utf8'
);
const diagnostic = fs.readFileSync(
  path.join(root, 'supabase/tests/auth-user-delete-diagnostic.sql'),
  'utf8'
);

test('AUTH-DELETE-01 removes only historical attribution FKs that block Auth deletion', () => {
  assert.match(migration, /public\.tasks'::regclass and a\.attname = 'created_by'/);
  assert.match(migration, /public\.task_checklist_items'::regclass and a\.attname in \('created_by', 'completed_by'\)/);
  assert.match(migration, /public\.audit_logs'::regclass and a\.attname = 'actor_id'/);
});

test('AUTH-DELETE-02 preserves historical task, checklist and immutable audit rows', () => {
  assert.match(migration, /Historical Auth user UUID/);
  assert.match(migration, /audit rows must not be mutated by Auth-user deletion/);
  assert.doesNotMatch(migration, /drop trigger/i);
  assert.doesNotMatch(migration, /delete\s+from\s+public\.(tasks|task_checklist_items|audit_logs)/i);
});

test('AUTH-DELETE-03 does not remove the workspace owner protection', () => {
  assert.match(migration, /workspaces\.owner_id remains/i);
  assert.match(migration, /a RESTRICT FK/i);
  assert.doesNotMatch(migration, /public\.workspaces'::regclass/);
});

test('AUTH-DELETE-04 includes read-only checks for FKs and Auth/audit triggers', () => {
  assert.match(diagnostic, /pg_constraint/);
  assert.match(diagnostic, /auth\.users/);
  assert.match(diagnostic, /pg_trigger/);
  assert.match(diagnostic, /public\.audit_logs/);
  const executableSql = diagnostic.replace(/^\s*--.*$/gm, '');
  assert.doesNotMatch(executableSql, /^\s*(insert|update|delete|alter|drop|truncate)\b/gim);
});
