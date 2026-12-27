'use strict';
/* v1.2 DB audit — functions: SECURITY DEFINER, search_path, EXECUTE grants. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { schema } = require('./schema');

const s = schema();
const functions = [...s.functions.values()];
const HARDENED = 'pg_catalog,public,extensions,pg_temp';

/* Functions a signed-in client may execute directly (RLS helpers + workflow
 * RPCs). Everything else must be unreachable for authenticated: internal
 * writers and trigger functions run in owner context only. */
const AUTHENTICATED_ALLOWED = new Set([
  'level_rank(text)', 'my_role(uuid)', 'is_member(uuid)', 'is_owner(uuid)',
  'perm_level(uuid,text)', 'has_perm(uuid,text,text)', 'is_dept_leader(uuid,uuid)',
  'has_dept_perm(uuid,text,text,uuid)', 'is_conversation_member(uuid)',
  'can_see_task(uuid)', 'can_manage_task(uuid)', 'can_see_message(uuid)',
  'safe_uuid(text)', 'shares_workspace_with(uuid)',
  'can_upload_task_evidence(uuid)', 'can_upload_conversation_attachment(uuid)',
  'can_update_task_work(uuid)', 'is_employee_task(uuid)',
  'my_workspace()', 'my_permissions(uuid)', 'my_department_permissions(uuid)',
  'workspace_people(uuid)', 'team_directory(uuid)',
  'get_onboarding_code()', 'rotate_invite_code(uuid)', 'revoke_invite_code(uuid)',
  'create_task(uuid,text,text,text,date,date,uuid,uuid[])',
  'transition_assignment(uuid,uuid,text,jsonb)',
  'create_conversation(uuid,text,text,uuid[])', 'mark_conversation_read(uuid)',
  'grant_permission(uuid,uuid,text,text,text,uuid)',
  'reset_member_permissions(uuid,uuid)', 'set_member_role(uuid,uuid,text)',
  'transfer_ownership(uuid,uuid)', 'set_job_title(uuid,uuid,uuid)',
  'set_member_department(uuid,uuid,uuid,boolean)', 'set_member_status(uuid,uuid,text)',
  'upsert_workspace_role(uuid,uuid,text,text)', 'set_role_permission(uuid,uuid,text,text)',
  'delete_workspace_role(uuid,uuid)', 'set_member_custom_role(uuid,uuid,uuid)',
  'rename_workspace(uuid,text)', 'add_task_assignees(uuid,uuid[])',
  'add_conversation_member(uuid,uuid)', 'leave_conversation(uuid)',
  'complete_company_onboarding(text)', 'join_workspace_with_code(text)',
  'start_task_timer(uuid,text)', 'stop_task_timer(uuid)', 'log_task_time(uuid,integer,text)',
]);

test('function inventory: 75 public functions, 67 SECURITY DEFINER, 8 invoker', () => {
  assert.equal(functions.length, 75);
  assert.equal(functions.filter((f) => f.secdef).length, 67);
  assert.equal(functions.filter((f) => !f.secdef).length, 8);
});

for (const f of functions) {
  test(`function ${f.key}: search_path is pinned and safe`, () => {
    assert.match(f.name, /^[a-z][a-z0-9_]*$/);
    if (f.secdef) {
      assert.equal(f.searchPath, HARDENED,
        `${f.key} is SECURITY DEFINER; final search_path must be the hardened one (012 re-pins 006-009 replacements)`);
    } else if (f.name !== 'touch_updated_at') {
      assert.ok(f.searchPath && f.searchPath.includes('pg_temp'),
        `${f.key} (invoker) should still pin search_path`);
      assert.ok(!/(^|,)pg_temp(,|$)/.test(f.searchPath.split(',').slice(0, -1).join(',')),
        'pg_temp must be last in search_path');
    } else {
      // Legacy 001 trigger helper: only assigns NEW.updated_at, touches no
      // relations, so a missing search_path cannot be abused. Documented.
      assert.equal(f.returnsTrigger, true);
    }
  });

  test(`function ${f.key}: EXECUTE grants are least-privilege`, () => {
    assert.ok(!f.grants.has('anon'), `${f.key} must not be executable by anon`);
    assert.ok(!f.grants.has('public'), `${f.key} must not be executable by PUBLIC`);
    if (AUTHENTICATED_ALLOWED.has(f.key)) {
      assert.ok(f.grants.has('authenticated'), `${f.key} is a client RPC/helper and needs authenticated EXECUTE`);
    } else {
      assert.ok(!f.grants.has('authenticated'),
        `${f.key} is internal/trigger-only and must not be callable by authenticated`);
    }
    if (f.returnsTrigger) {
      assert.ok(!f.grants.has('authenticated'), 'trigger functions are never RPCs');
    }
  });
}

test('check_invite_code is service-role only (no anon/authenticated oracle)', () => {
  const f = s.functions.get('check_invite_code(text)');
  assert.deepEqual([...f.grants], ['service_role']);
});

test('is_admin from 001 does not survive 002 (and 004 no longer grants it unconditionally)', () => {
  assert.ok(!s.functions.has('is_admin()'));
  const sql004 = s.read('supabase/migrations/004_security_hardening.sql');
  assert.doesNotMatch(sql004, /^grant execute on function public\.is_admin\(\)/m);
  assert.match(sql004, /to_regprocedure\('public\.is_admin\(\)'\)/);
});

test('every grant in the replay targeted an existing function', () => {
  assert.deepEqual(s.events.filter((e) => e.includes('MISSING')), []);
});
