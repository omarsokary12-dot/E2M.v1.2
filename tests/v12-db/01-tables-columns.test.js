'use strict';
/* v1.2 DB audit — tables & columns (static replay of 001..012, no DB). */
const test = require('node:test');
const assert = require('node:assert/strict');
const { schema } = require('./schema');

const s = schema();
const tables = [...s.tables.values()];
const current = tables.filter((t) => !t.legacy);

// Tables that legitimately have no workspace_id (reference data, identity,
// user-scoped rows, or tenant reached through a parent row).
const NO_WORKSPACE = new Set([
  'roles', 'permissions', 'role_permissions', 'profiles', 'workspaces',
  'notification_preferences', 'legal_acceptances', 'account_deletion_requests',
  'message_reads', 'ai_messages', 'onboarding_reveals', // has workspace_id, listed for clarity below
]);
// Tables with no created_at-style timestamp (reference / join / settings rows).
const NO_TIMESTAMP = new Set([
  'roles', 'permissions', 'role_permissions', 'department_members',
  'workspace_role_permissions', 'task_dependencies', 'workspace_settings',
  'notification_preferences',
]);

test('schema replay finds 39 current tables + 3 legacy tables', () => {
  assert.equal(current.length, 39);
  assert.equal(tables.length, 42);
});

for (const t of tables) {
  test(`table ${t.name}: RLS enabled and a primary key exists`, () => {
    assert.equal(t.rls, true, `${t.name} must have RLS enabled`);
    const pkCols = [...t.columns.values()].filter((c) => c.primaryKey).map((c) => c.name);
    assert.ok(pkCols.length > 0 || (t.compositePk && t.compositePk.length > 0),
      `${t.name} has no primary key`);
    if (t.compositePk) {
      for (const c of t.compositePk) assert.ok(t.columns.has(c), `${t.name}.${c} in composite PK must exist`);
    }
  });

  test(`table ${t.name}: snake_case name, timestamp column, tenant scoping`, () => {
    assert.match(t.name, /^[a-z][a-z0-9_]*$/);
    if (!NO_TIMESTAMP.has(t.name)) {
      const ts = [...t.columns.values()].filter((c) => /_at$/.test(c.name) && c.type === 'timestamptz');
      assert.ok(ts.length > 0, `${t.name} should carry a timestamptz *_at column`);
    }
    if (!t.legacy && !NO_WORKSPACE.has(t.name)) {
      assert.ok(t.columns.has('workspace_id'),
        `${t.name} is tenant data and must carry workspace_id for tenant isolation`);
    }
  });
}

for (const t of current) {
  for (const c of t.columns.values()) {
    test(`column ${t.name}.${c.name}: known type and naming/type semantics`, () => {
      assert.match(c.name, /^[a-z][a-z0-9_]*$/);
      assert.ok(s.TYPES.includes(c.type), `${t.name}.${c.name} has unexpected type ${c.type}`);
      assert.notEqual(c.type, 'timestamp', 'use timestamptz, never naive timestamp');
      if (/_at$/.test(c.name)) assert.equal(c.type, 'timestamptz', `${c.name} must be timestamptz`);
      if (/_on$/.test(c.name) || c.name.endsWith('_date')) {
        assert.equal(c.type, 'date', `${c.name} must be a date`);
      }
      if (/_id$/.test(c.name)) {
        assert.equal(c.type, 'uuid', `${t.name}.${c.name} should be a uuid reference`);
      }
      if (/^(is_|has_|active$|in_app$)/.test(c.name)
          || (t.name === 'notification_preferences' && c.name === 'email')) {
        assert.equal(c.type, 'boolean', `${t.name}.${c.name} reads as a boolean flag`);
      }
      if (c.primaryKey && c.type === 'uuid' && c.name === 'id'
          && !['profiles'].includes(t.name)) {
        assert.match(c.raw, /default gen_random_uuid\(\)/,
          `${t.name}.id should default to gen_random_uuid()`);
      }
      if (c.notNull && !c.hasDefault && !c.primaryKey) {
        assert.ok(c.fk || c.type !== 'timestamptz' || /_at$/.test(c.name),
          `${t.name}.${c.name} is NOT NULL without default: inserts must always supply it`);
      }
    });
  }
}

// Spot invariants that a column-by-column pass cannot express.
test('workspace_members enforces one company per account (unique user_id)', () => {
  const c = s.tables.get('workspace_members').columns.get('user_id');
  assert.equal(c.unique, true);
  assert.equal(c.notNull, true);
});

test('workspaces.owner_id is RESTRICT (never cascade-delete a company)', () => {
  const c = s.tables.get('workspaces').columns.get('owner_id');
  assert.equal(c.fk.onDelete, 'restrict');
});

test('no soft-delete column is faked: deleted_at exists nowhere (hard delete + cascade is the model)', () => {
  for (const t of current) assert.ok(!t.columns.has('deleted_at'), t.name);
});

test('profiles carries the 010 onboarding columns with checks', () => {
  const p = s.tables.get('profiles');
  for (const name of ['onboarding_persona', 'onboarding_use_case', 'onboarding_interests',
    'onboarding_team_size', 'onboarding_referral_source', 'onboarding_completed_at']) {
    assert.ok(p.columns.has(name), `profiles.${name} missing`);
  }
  assert.equal(p.columns.get('onboarding_interests').type, 'text[]');
});

test('historical-attribution UUIDs (011/012) are no longer live FKs', () => {
  assert.equal(s.tables.get('tasks').columns.get('created_by').fk, null);
  assert.equal(s.tables.get('audit_logs').columns.get('actor_id').fk, null);
  assert.equal(s.tables.get('task_checklist_items').columns.get('created_by').fk, null);
  assert.equal(s.tables.get('task_checklist_items').columns.get('completed_by').fk, null);
});
