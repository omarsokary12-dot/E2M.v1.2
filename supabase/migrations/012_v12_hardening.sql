-- =====================================================================
-- E2M 012 · v1.2 database hardening (additive, idempotent, no data loss)
-- Run AFTER 001..011 and the two supabase/policies/storage*.sql files.
-- Safe to re-run. Does NOT delete rows, drop tables, or rewrite history.
--
-- What this fixes (found by the static v1.2 audit in reports/03-database.md):
--   1. SECURITY DEFINER functions replaced by 006-009 lost the hardened
--      search_path that 004 pinned (their definitions reset it to
--      "public, pg_temp"). Re-pin every definer function.
--   2. Function EXECUTE privileges are re-asserted from an explicit
--      allow-list, so internal helpers (write_audit, notify, log_task,
--      store_invite_code, trigger functions, ...) can never be called
--      directly by anon/authenticated even if 004 was skipped or rolled
--      back (004 previously aborted on a fresh install; see its header).
--   3. Table privileges are tightened to least privilege: tables that are
--      written only through SECURITY DEFINER RPCs lose direct
--      INSERT/UPDATE/DELETE for authenticated (RLS already denied them;
--      this is defence in depth). anon loses everything on public tables.
--   4. invitation_codes.code_hash is no longer selectable by clients
--      (the server only ever selects code_hint + metadata).
--   5. account_deletion_requests: a user could previously UPDATE their own
--      request to status='completed' (for-all own policy). Now: read own,
--      insert own as 'pending', delete own while pending. Completion is a
--      server/service-role action.
--   6. task_evidence INSERT now also requires the row's workspace_id to be
--      the task's workspace (previously any existing workspace UUID could
--      be stamped on evidence for a task in the caller's workspace).
--   7. task_checklist_items.created_by/completed_by FKs to auth.users had
--      NO ACTION delete behaviour, blocking Auth-user deletion (same class
--      of bug 011 fixed for tasks.created_by/audit_logs.actor_id). The UUIDs
--      are retained as historical attribution, like 011.
--   8. Missing indexes on foreign keys / common lookup columns, plus two
--      uniqueness guards (one pending deletion request per user; one legal
--      acceptance per user/document/version).
--
-- PREFLIGHT for section 8's unique indexes: if duplicate rows already
-- exist, index creation fails and the whole transaction rolls back
-- (nothing is half-applied). Check first, dedupe manually if needed:
--   select user_id, count(*) from public.account_deletion_requests
--    where status = 'pending' group by 1 having count(*) > 1;
--   select user_id, document, version, count(*) from public.legal_acceptances
--    group by 1,2,3 having count(*) > 1;
-- =====================================================================

begin;

-- ---------------------------------------------------------------------
-- 1) Re-pin search_path on every SECURITY DEFINER function in public.
--    (Same statement as 004 section 6; needed again because CREATE OR
--    REPLACE in 006-009 reset proconfig on the functions they replaced,
--    and 006-009 also added new definer functions.)
-- ---------------------------------------------------------------------
do $$
declare f record;
begin
  for f in
    select p.oid::regprocedure as signature
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public' and p.prosecdef = true
  loop
    execute format('alter routine %s set search_path = pg_catalog, public, extensions, pg_temp', f.signature);
  end loop;
end $$;

-- ---------------------------------------------------------------------
-- 2) Function EXECUTE privileges: explicit allow-list.
--    PUBLIC and anon get nothing. authenticated gets only the RLS helpers
--    and user-facing workflow RPCs. Internal/trigger helpers are revoked
--    from authenticated too. check_invite_code stays service-role only.
--    Signatures that do not exist on this install are skipped, so this
--    section is safe whether or not the storage policy files were applied.
-- ---------------------------------------------------------------------
do $$
declare
  sig text;
  allowed text[] := array[
    -- RLS / authorization helpers (resolve the caller via auth.uid())
    'public.level_rank(text)',
    'public.my_role(uuid)',
    'public.is_member(uuid)',
    'public.is_owner(uuid)',
    'public.perm_level(uuid,text)',
    'public.has_perm(uuid,text,text)',
    'public.is_dept_leader(uuid,uuid)',
    'public.has_dept_perm(uuid,text,text,uuid)',
    'public.is_conversation_member(uuid)',
    'public.can_see_task(uuid)',
    'public.can_manage_task(uuid)',
    'public.can_see_message(uuid)',
    'public.safe_uuid(text)',
    'public.shares_workspace_with(uuid)',
    'public.can_upload_task_evidence(uuid)',
    'public.can_upload_conversation_attachment(uuid)',
    'public.can_update_task_work(uuid)',
    'public.is_employee_task(uuid)',
    -- session context / directory reads (own data only)
    'public.my_workspace()',
    'public.my_permissions(uuid)',
    'public.my_department_permissions(uuid)',
    'public.workspace_people(uuid)',
    'public.team_directory(uuid)',
    -- user-facing workflow RPCs (each checks membership/permission itself)
    'public.get_onboarding_code()',
    'public.rotate_invite_code(uuid)',
    'public.revoke_invite_code(uuid)',
    'public.create_task(uuid,text,text,text,date,date,uuid,uuid[])',
    'public.transition_assignment(uuid,uuid,text,jsonb)',
    'public.create_conversation(uuid,text,text,uuid[])',
    'public.mark_conversation_read(uuid)',
    'public.grant_permission(uuid,uuid,text,text,text,uuid)',
    'public.reset_member_permissions(uuid,uuid)',
    'public.set_member_role(uuid,uuid,text)',
    'public.transfer_ownership(uuid,uuid)',
    'public.set_job_title(uuid,uuid,uuid)',
    'public.set_member_department(uuid,uuid,uuid,boolean)',
    'public.set_member_status(uuid,uuid,text)',
    'public.upsert_workspace_role(uuid,uuid,text,text)',
    'public.set_role_permission(uuid,uuid,text,text)',
    'public.delete_workspace_role(uuid,uuid)',
    'public.set_member_custom_role(uuid,uuid,uuid)',
    'public.rename_workspace(uuid,text)',
    'public.add_task_assignees(uuid,uuid[])',
    'public.add_conversation_member(uuid,uuid)',
    'public.leave_conversation(uuid)',
    'public.complete_company_onboarding(text)',
    'public.join_workspace_with_code(text)',
    'public.start_task_timer(uuid,text)',
    'public.stop_task_timer(uuid)',
    'public.log_task_time(uuid,integer,text)'
  ];
  internal text[] := array[
    'public.store_invite_code(uuid,text,uuid,integer)',
    'public.seed_job_titles(uuid)',
    'public.write_audit(uuid,uuid,uuid,text,jsonb)',
    'public.notify(uuid,uuid,text,text,text,text)',
    'public.log_task(uuid,text,jsonb)',
    'public.recompute_task_status(uuid)',
    'public.generate_invite_code()',
    'public.invite_hash(text)',
    'public.normalize_invite(text)',
    'public.dependencies_satisfied(uuid)',
    'public.check_invite_code(text)',
    -- trigger functions: never callable as RPCs
    'public.handle_new_user()',
    'public.protect_profile()',
    'public.tasks_guard()',
    'public.tasks_check_department()',
    'public.assignee_guard()',
    'public.assignee_recompute()',
    'public.comment_activity()',
    'public.evidence_activity()',
    'public.dependency_guard()',
    'public.dependency_cycle_guard()',
    'public.message_before_insert()',
    'public.message_after_insert()',
    'public.audit_immutable()',
    'public.touch_updated_at()'
  ];
begin
  -- Nobody untrusted executes anything by default.
  for sig in
    select p.oid::regprocedure::text
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public' and p.prokind in ('f', 'p')
  loop
    execute format('revoke all on routine %s from public, anon', sig);
  end loop;

  foreach sig in array allowed loop
    if to_regprocedure(sig) is not null then
      execute format('grant execute on routine %s to authenticated', sig);
    end if;
  end loop;

  foreach sig in array internal loop
    if to_regprocedure(sig) is not null then
      execute format('revoke all on routine %s from public, anon, authenticated', sig);
    end if;
  end loop;

  -- Invite preflight remains a server-only RPC.
  if to_regprocedure('public.check_invite_code(text)') is not null then
    execute 'grant execute on routine public.check_invite_code(text) to service_role';
  end if;
end $$;

-- New functions must not silently become executable by untrusted roles.
alter default privileges in schema public revoke execute on functions from public, anon, authenticated;
revoke create on schema public from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 3) Table privileges: least privilege for anon / authenticated.
--    RLS remains the row-level gate; these grants remove whole verbs
--    that no client path uses (verified against server/ direct writes:
--    messages, legal_acceptances, workspace_settings update, job_titles,
--    departments, profiles update, task_checklist_items, tasks,
--    task_comments insert/delete, task_evidence insert/delete,
--    task_templates, task_dependencies, ai_conversations, ai_messages,
--    notifications update, account_deletion_requests insert,
--    task_recurrence_rules, message_attachments, saved_dashboards,
--    notification_preferences keep their current verbs).
-- ---------------------------------------------------------------------
revoke all on all tables in schema public from anon;

-- Reference data: read-only for clients.
revoke insert, update, delete on public.roles, public.permissions, public.role_permissions from authenticated;
-- Written only through SECURITY DEFINER RPCs / triggers.
revoke insert, update, delete on
  public.workspace_members,
  public.department_members,
  public.membership_permissions,
  public.invitation_codes,
  public.conversations,
  public.conversation_members,
  public.task_assignees,
  public.task_activity,
  public.task_handoffs,
  public.audit_logs,
  public.onboarding_reveals,
  public.task_time_entries
from authenticated;
revoke all on public.onboarding_reveals from authenticated;
-- Created by the signup/onboarding RPCs; clients only read/update.
revoke insert, delete on public.workspaces, public.workspace_settings, public.profiles from authenticated;
-- Append-only / mark-read-only client surfaces.
revoke update, delete on public.messages, public.message_reads, public.legal_acceptances from authenticated;
revoke insert, delete on public.notifications from authenticated;
revoke update on public.task_comments, public.task_evidence from authenticated;
-- Legacy MVP tables (if present) stay fully closed to clients.
do $$
begin
  if to_regclass('public.legacy_profiles') is not null then
    execute 'revoke all on public.legacy_profiles from anon, authenticated';
  end if;
  if to_regclass('public.legacy_tasks') is not null then
    execute 'revoke all on public.legacy_tasks from anon, authenticated';
  end if;
  if to_regclass('public.legacy_messages') is not null then
    execute 'revoke all on public.legacy_messages from anon, authenticated';
  end if;
end $$;

-- ---------------------------------------------------------------------
-- 4) invitation_codes: clients never need the stored hash.
--    Column-level grant replaces the table-level SELECT from 002.
-- ---------------------------------------------------------------------
revoke select on public.invitation_codes from authenticated;
grant select (id, workspace_id, code_hint, created_by, created_at, expires_at, max_uses, uses_count, revoked_at)
  on public.invitation_codes to authenticated;

-- ---------------------------------------------------------------------
-- 5) account_deletion_requests: own rows, pending-only self-service.
--    Replaces the for-all policy from 002 (which let a user mark their
--    own request 'completed'). Completion stays a service-role action.
-- ---------------------------------------------------------------------
drop policy if exists "account_deletion_requests: own" on public.account_deletion_requests;
drop policy if exists "account_deletion_requests: read own" on public.account_deletion_requests;
create policy "account_deletion_requests: read own" on public.account_deletion_requests
  for select to authenticated using (user_id = auth.uid());
drop policy if exists "account_deletion_requests: request own" on public.account_deletion_requests;
create policy "account_deletion_requests: request own" on public.account_deletion_requests
  for insert to authenticated with check (user_id = auth.uid() and status = 'pending');
drop policy if exists "account_deletion_requests: cancel own pending" on public.account_deletion_requests;
create policy "account_deletion_requests: cancel own pending" on public.account_deletion_requests
  for delete to authenticated using (user_id = auth.uid() and status = 'pending');
revoke update on public.account_deletion_requests from authenticated;

-- ---------------------------------------------------------------------
-- 6) task_evidence INSERT: workspace_id must be the task's workspace.
-- ---------------------------------------------------------------------
drop policy if exists "task_evidence: add as assignee or manager" on public.task_evidence;
create policy "task_evidence: add as assignee or manager" on public.task_evidence
  for insert to authenticated
  with check (
    uploaded_by = auth.uid()
    and public.is_member(workspace_id)
    and exists (select 1 from public.tasks t
                 where t.id = task_evidence.task_id and t.workspace_id = task_evidence.workspace_id)
    and public.can_see_task(task_id)
    and (public.can_manage_task(task_id)
         or exists (select 1 from public.task_assignees ta
                     where ta.task_id = task_evidence.task_id and ta.user_id = auth.uid()))
  );

-- ---------------------------------------------------------------------
-- 7) Auth-user deletion must not be blocked by checklist attribution.
--    Same approach as 011: retain the UUID, drop the live FK.
-- ---------------------------------------------------------------------
do $migration$
declare
  fk record;
begin
  for fk in
    select c.conrelid::regclass as relation_name,
           c.conname as constraint_name
      from pg_constraint c
      join lateral unnest(c.conkey) as key_column(attnum) on true
      join pg_attribute a
        on a.attrelid = c.conrelid
       and a.attnum = key_column.attnum
     where c.contype = 'f'
       and c.confrelid = 'auth.users'::regclass
       and c.conrelid = 'public.task_checklist_items'::regclass
       and a.attname in ('created_by', 'completed_by')
  loop
    execute format('alter table %s drop constraint %I', fk.relation_name, fk.constraint_name);
  end loop;
end
$migration$;

comment on column public.task_checklist_items.created_by is
  'Historical Auth user UUID for checklist attribution. Intentionally not an FK (012, like 011) so deleting an account does not block retained workspace history.';
comment on column public.task_checklist_items.completed_by is
  'Historical Auth user UUID for checklist attribution. Intentionally not an FK (012, like 011).';

-- ---------------------------------------------------------------------
-- 8) Indexes: foreign keys and common lookups that had none.
--    Plain CREATE INDEX (not CONCURRENTLY) so the file stays a single
--    transaction; on a large production table apply during a quiet
--    window or split this section out and add CONCURRENTLY manually.
-- ---------------------------------------------------------------------
create index if not exists profiles_email_idx on public.profiles (email);
create index if not exists workspaces_owner_idx on public.workspaces (owner_id);
create index if not exists workspace_members_job_title_idx on public.workspace_members (job_title_id);
create index if not exists department_members_workspace_idx on public.department_members (workspace_id);
create index if not exists membership_permissions_user_idx on public.membership_permissions (user_id);
create index if not exists membership_permissions_department_idx on public.membership_permissions (department_id);
create index if not exists membership_permissions_permission_idx on public.membership_permissions (permission_key);
create index if not exists membership_permissions_granted_by_idx on public.membership_permissions (granted_by);
create index if not exists invitation_codes_created_by_idx on public.invitation_codes (created_by);
create index if not exists onboarding_reveals_workspace_idx on public.onboarding_reveals (workspace_id);
create index if not exists tasks_created_by_idx on public.tasks (created_by);
create index if not exists tasks_department_idx on public.tasks (department_id);
create index if not exists tasks_workspace_department_idx on public.tasks (workspace_id, department_id);
create index if not exists task_comments_workspace_idx on public.task_comments (workspace_id);
create index if not exists task_comments_author_idx on public.task_comments (author_id);
create index if not exists task_evidence_task_created_idx on public.task_evidence (task_id, created_at);
create index if not exists task_evidence_workspace_idx on public.task_evidence (workspace_id);
create index if not exists task_evidence_uploaded_by_idx on public.task_evidence (uploaded_by);
create index if not exists task_activity_workspace_idx on public.task_activity (workspace_id);
create index if not exists task_activity_actor_idx on public.task_activity (actor_id);
create index if not exists task_handoffs_task_idx on public.task_handoffs (task_id);
create index if not exists task_handoffs_workspace_idx on public.task_handoffs (workspace_id);
create index if not exists task_handoffs_from_user_idx on public.task_handoffs (from_user_id);
create index if not exists task_handoffs_to_user_idx on public.task_handoffs (to_user_id);
create index if not exists task_handoffs_actor_idx on public.task_handoffs (actor_id);
create index if not exists task_dependencies_depends_on_idx on public.task_dependencies (depends_on_id);
create index if not exists task_dependencies_workspace_idx on public.task_dependencies (workspace_id);
create index if not exists task_templates_created_by_idx on public.task_templates (created_by);
create index if not exists conversations_created_by_idx on public.conversations (created_by);
create index if not exists conversation_members_workspace_idx on public.conversation_members (workspace_id);
create index if not exists messages_workspace_idx on public.messages (workspace_id);
create index if not exists messages_sender_idx on public.messages (sender_id);
create index if not exists message_reads_user_idx on public.message_reads (user_id);
create index if not exists notifications_workspace_created_idx on public.notifications (workspace_id, created_at desc);
create index if not exists notifications_recipient_unread_idx on public.notifications (recipient_id, created_at desc) where read_at is null;
create index if not exists saved_dashboards_user_idx on public.saved_dashboards (user_id);
create index if not exists audit_logs_actor_idx on public.audit_logs (actor_id);
create index if not exists audit_logs_target_idx on public.audit_logs (target_id);
create index if not exists legal_acceptances_user_idx on public.legal_acceptances (user_id, accepted_at desc);
create index if not exists ai_conversations_workspace_idx on public.ai_conversations (workspace_id);
create index if not exists account_deletion_requests_user_idx on public.account_deletion_requests (user_id, requested_at desc);
create index if not exists workspace_roles_created_by_idx on public.workspace_roles (created_by);
create index if not exists workspace_role_permissions_permission_idx on public.workspace_role_permissions (permission_key);
create index if not exists role_permissions_permission_idx on public.role_permissions (permission_key);
create index if not exists task_recurrence_rules_template_idx on public.task_recurrence_rules (template_id);
create index if not exists task_recurrence_rules_created_by_idx on public.task_recurrence_rules (created_by);
create index if not exists message_attachments_workspace_idx on public.message_attachments (workspace_id);
create index if not exists message_attachments_message_idx on public.message_attachments (message_id);
create index if not exists message_attachments_uploaded_by_idx on public.message_attachments (uploaded_by);
create index if not exists task_checklist_items_workspace_idx on public.task_checklist_items (workspace_id);
create index if not exists task_checklist_items_created_by_idx on public.task_checklist_items (created_by);
create index if not exists task_checklist_items_completed_by_idx on public.task_checklist_items (completed_by);
create index if not exists task_time_entries_workspace_idx on public.task_time_entries (workspace_id);

-- Uniqueness guards (see PREFLIGHT note in the header).
create unique index if not exists account_deletion_one_pending_per_user
  on public.account_deletion_requests (user_id) where status = 'pending';
create unique index if not exists legal_acceptances_one_per_version
  on public.legal_acceptances (user_id, document, version);

commit;
