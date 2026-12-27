'use strict';
/* v1.2 DB audit — RLS policy matrix, policy predicates, table grants. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { schema } = require('./schema');

const s = schema();
const policies = [...s.policies.values()];

/*
 * Intended client-visible operations per table (final state after 012).
 * Anything not listed is default-deny under RLS and must stay that way:
 * those writes happen only through SECURITY DEFINER RPCs / triggers.
 * S=select I=insert U=update D=delete
 */
const EXPECTED_OPS = {
  legacy_profiles: '', legacy_tasks: '', legacy_messages: '',
  roles: 'S', permissions: 'S', role_permissions: 'S',
  profiles: 'SU', workspaces: 'SU', job_titles: 'SIUD',
  workspace_members: 'S', departments: 'SIUD', department_members: 'S',
  membership_permissions: 'S', workspace_settings: 'SU',
  invitation_codes: 'S', onboarding_reveals: '',
  tasks: 'SIUD', task_assignees: 'S', task_comments: 'SID',
  task_evidence: 'SID', task_activity: 'S', task_handoffs: 'S',
  task_dependencies: 'SIUD', task_templates: 'SIUD',
  conversations: 'S', conversation_members: 'S', messages: 'SI',
  message_reads: 'SI', notifications: 'SU', notification_preferences: 'SIUD',
  saved_dashboards: 'SIUD', audit_logs: 'S', legal_acceptances: 'SI',
  ai_conversations: 'SIUD', ai_messages: 'SIUD',
  account_deletion_requests: 'SID',
  workspace_roles: 'S', workspace_role_permissions: 'S',
  task_recurrence_rules: 'SIUD', message_attachments: 'SID',
  task_checklist_items: 'SIUD', task_time_entries: 'S',
};
const OP_LETTER = { select: 'S', insert: 'I', update: 'U', delete: 'D' };

function opsFor(table) {
  const ops = new Set();
  for (const p of policies.filter((x) => x.schema === 'public' && x.table === table)) {
    if (p.op === 'all') for (const o of Object.keys(OP_LETTER)) ops.add(OP_LETTER[o]);
    else ops.add(OP_LETTER[p.op]);
  }
  return [...ops].sort((a, b) => 'SIUD'.indexOf(a) - 'SIUD'.indexOf(b)).join('');
}

for (const [table, expected] of Object.entries(EXPECTED_OPS)) {
  test(`RLS matrix ${table}: client ops are exactly "${expected || '(none)'}"`, () => {
    assert.ok(s.tables.has(table), `${table} missing from schema replay`);
    assert.equal(opsFor(table), expected,
      `${table}: unexpected policy coverage (missing op = broken feature, extra op = widened access)`);
  });

  test(`table grants ${table}: anon gets nothing; authenticated verbs match the RLS matrix`, () => {
    const g = s.tableGrants.get(table) || { anon: new Set(), authenticated: new Set() };
    assert.deepEqual([...g.anon], [], `${table}: anon must have no table privileges`);
    const verbs = [...g.authenticated].map((v) => OP_LETTER[v])
      .sort((a, b) => 'SIUD'.indexOf(a) - 'SIUD'.indexOf(b)).join('');
    if (table === 'invitation_codes') {
      // 012: table-level SELECT replaced by a column-level grant w/o code_hash.
      assert.equal(verbs, '');
      assert.ok(Array.isArray(g.columnSelect) && !g.columnSelect.includes('code_hash'),
        'invitation_codes column grant must exclude code_hash');
      assert.ok(g.columnSelect.includes('code_hint'));
    } else {
      assert.equal(verbs, expected,
        `${table}: authenticated grants (${verbs}) should equal policy ops (${expected}) — least privilege`);
    }
  });
}

const REFERENCE_TABLES = new Set(['roles', 'permissions', 'role_permissions']);
for (const p of policies) {
  test(`policy "${p.name}" on ${p.schema}.${p.table}: authenticated-only, scoped predicate`, () => {
    assert.equal(p.to, 'authenticated', 'no policy may target anon/public');
    const predicate = `${p.using || ''} ${p.withCheck || ''}`;
    if (p.op === 'insert') assert.ok(p.withCheck, 'INSERT policy needs WITH CHECK');
    if (p.op === 'select' || p.op === 'delete') assert.ok(p.using, `${p.op} policy needs USING`);
    if (p.op === 'update' || p.op === 'all') {
      assert.ok(p.using && p.withCheck, 'UPDATE/ALL policy needs USING and WITH CHECK');
    }
    const isOpen = /^\s*true\s*$/.test(p.using || '') || /^\s*true\s*$/.test(p.withCheck || '');
    if (isOpen) {
      assert.equal(p.op, 'select', 'using(true) is only acceptable for reference-data reads');
      assert.ok(REFERENCE_TABLES.has(p.table), `using(true) on non-reference table ${p.table}`);
    } else {
      assert.match(predicate, /auth\.uid\(\)|public\.(is_member|is_owner|has_perm|has_dept_perm|my_role|can_see_task|can_manage_task|can_update_task_work|is_conversation_member|can_see_message|shares_workspace_with|is_employee_task)\(/,
        `policy "${p.name}" predicate must scope by caller identity, workspace membership, or a permission helper`);
    }
  });

  test(`policy "${p.name}" on ${p.schema}.${p.table}: no cross-tenant shortcut`, () => {
    const predicate = `${p.using || ''} ${p.withCheck || ''}`;
    assert.doesNotMatch(predicate, /\bor\s+true\b|\btrue\s+or\b/i);
    assert.doesNotMatch(predicate, /auth\.role\(\)\s*=\s*'service_role'/i,
      'service_role bypasses RLS anyway; do not encode it in policies');
    if (p.schema === 'storage') {
      assert.match(predicate, /bucket_id\s*=/, 'storage policy must pin the bucket');
    }
    if (p.op !== 'select' && s.tables.get(p.table)?.columns.has('workspace_id')
        && !['job_titles', 'departments', 'task_templates', 'task_dependencies',
          'task_recurrence_rules', 'saved_dashboards', 'notification_preferences'].includes(p.table)) {
      // Write policies on tenant tables must bind the row to a workspace the
      // caller belongs to (directly, or via the parent task/conversation).
      assert.match(predicate,
        /workspace_id|can_see_task|can_manage_task|can_update_task_work|is_conversation_member|auth\.uid\(\)/,
        `write policy "${p.name}" must bind workspace/parent/owner`);
    }
  });
}

test('storage: exactly 4 object policies and no direct authenticated upload policy', () => {
  const storage = policies.filter((p) => p.schema === 'storage');
  assert.equal(storage.length, 4);
  assert.ok(storage.every((p) => p.op !== 'insert'),
    'uploads are server-mediated (magic-byte checks); no INSERT policy may exist');
});

test('onboarding_reveals: no policies and no client grants (one-time code stays server-side)', () => {
  assert.equal(policies.filter((p) => p.table === 'onboarding_reveals').length, 0);
  const g = s.tableGrants.get('onboarding_reveals');
  assert.deepEqual([...g.authenticated], []);
});

test('account_deletion_requests: user cannot self-complete a request (012)', () => {
  const ps = policies.filter((p) => p.table === 'account_deletion_requests');
  assert.ok(ps.every((p) => p.op !== 'update' && p.op !== 'all'));
  const insert = ps.find((p) => p.op === 'insert');
  assert.match(insert.withCheck, /status = 'pending'/);
});

test('task_evidence insert binds workspace_id to the task workspace (012)', () => {
  const p = policies.find((x) => x.table === 'task_evidence' && x.op === 'insert');
  assert.match(p.withCheck, /t\.workspace_id = task_evidence\.workspace_id/);
  assert.match(p.withCheck, /is_member\(workspace_id\)/);
});
