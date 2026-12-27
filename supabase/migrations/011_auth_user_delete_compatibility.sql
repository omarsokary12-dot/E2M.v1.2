-- E2M 011 · Allow safe Auth-user deletion without destroying workspace history.
-- Run after 010_onboarding_personalization.sql.
--
-- Historical attribution columns intentionally retain the deleted Auth UUID,
-- but are no longer live foreign keys to auth.users. This avoids two blockers:
--   1) tasks.created_by used RESTRICT/NO ACTION.
--   2) task_checklist_items.created_by/completed_by used NO ACTION.
--   3) audit_logs.actor_id used ON DELETE SET NULL, but audit_logs has an
--      immutable trigger that correctly rejects UPDATE/DELETE. The FK's
--      implicit SET NULL therefore made Auth deletion fail for audited users.
--
-- Workspace ownership is deliberately different: workspaces.owner_id remains
-- a RESTRICT FK. Transfer ownership using the existing E2M transfer flow before
-- hard-deleting a workspace owner. Do NOT cascade-delete a workspace on user delete.

begin;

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
       and (
         (c.conrelid = 'public.tasks'::regclass and a.attname = 'created_by')
         or (c.conrelid = 'public.task_checklist_items'::regclass and a.attname in ('created_by', 'completed_by'))
         or (c.conrelid = 'public.audit_logs'::regclass and a.attname = 'actor_id')
       )
  loop
    execute format('alter table %s drop constraint %I', fk.relation_name, fk.constraint_name);
  end loop;
end
$migration$;

comment on column public.tasks.created_by is
  'Historical Auth user UUID for task attribution. Intentionally not an FK so deleting an account does not delete or block retained workspace tasks.';
comment on column public.task_checklist_items.created_by is
  'Historical Auth user UUID for checklist attribution. Intentionally not an FK so deleting an account does not block retained workspace history.';
comment on column public.task_checklist_items.completed_by is
  'Historical Auth user UUID for checklist attribution. Intentionally not an FK.';
comment on column public.audit_logs.actor_id is
  'Historical Auth user UUID for immutable audit attribution. Intentionally not an FK; audit rows must not be mutated by Auth-user deletion.';

commit;
