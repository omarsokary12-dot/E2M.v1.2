-- E2M read-only diagnostics for Supabase Auth user deletion failures.
-- Run in Supabase SQL Editor. This script performs SELECTs only.

-- A. Every public FK that points directly to auth.users, including delete action.
select c.conrelid::regclass as referencing_table,
       c.conname as constraint_name,
       pg_get_constraintdef(c.oid, true) as definition,
       case c.confdeltype
         when 'a' then 'NO ACTION'
         when 'r' then 'RESTRICT'
         when 'c' then 'CASCADE'
         when 'n' then 'SET NULL'
         when 'd' then 'SET DEFAULT'
         else c.confdeltype::text
       end as on_delete_action
  from pg_constraint c
 where c.contype = 'f'
   and c.confrelid = 'auth.users'::regclass
   and c.connamespace = 'public'::regnamespace
 order by referencing_table::text, constraint_name;

-- B. User-defined triggers on auth.users (the E2M signup trigger should be INSERT-only).
select t.tgname as trigger_name,
       pg_get_triggerdef(t.oid, true) as trigger_definition
  from pg_trigger t
 where t.tgrelid = 'auth.users'::regclass
   and not t.tgisinternal
 order by t.tgname;

-- C. Confirm the audit immutability trigger still exists. Migration 011 removes
--    its actor_id FK, not the immutable protection itself.
select t.tgname as trigger_name,
       pg_get_triggerdef(t.oid, true) as trigger_definition
  from pg_trigger t
 where t.tgrelid = 'public.audit_logs'::regclass
   and not t.tgisinternal
 order by t.tgname;

-- D. Workspace owner references are intentionally retained as RESTRICT.
select c.conname,
       pg_get_constraintdef(c.oid, true) as definition
  from pg_constraint c
 where c.contype = 'f'
   and c.conrelid = 'public.workspaces'::regclass
   and c.confrelid = 'auth.users'::regclass;

-- E. Storage object ownership columns available in this project's Storage schema.
select column_name, data_type
  from information_schema.columns
 where table_schema = 'storage'
   and table_name = 'objects'
   and column_name in ('owner', 'owner_id')
 order by column_name;
