-- E2M FULL DATA RESET (DESTRUCTIVE)
-- Run only in the intended Supabase project after taking a backup.
-- Deletes every row in public application tables and every Supabase Auth user.
-- Keeps schemas, tables, functions, triggers, RLS policies, and Storage bucket definitions.
-- Storage file bytes must be removed through Supabase Dashboard > Storage (do not TRUNCATE storage.objects).
-- This script does not drop or recreate any schema.

begin;

do $reset$
declare
  target_tables text;
begin
  select string_agg(format('%I.%I', schemaname, tablename), ', ' order by schemaname, tablename)
    into target_tables
    from pg_tables
   where schemaname = 'public';

  if target_tables is not null then
    execute 'truncate table ' || target_tables || ' restart identity cascade';
  end if;

  -- Auth identities, sessions, MFA factors, and other FK-linked Auth records
  -- are removed through Supabase's own FK cascades from auth.users.
  execute 'truncate table auth.users restart identity cascade';
end
$reset$;

commit;

-- Exact verification (the NOTICE reports the sum across every public table).
do $verify$
declare
  t record;
  row_count bigint;
  total_rows bigint := 0;
begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('select count(*) from public.%I', t.tablename) into row_count;
    total_rows := total_rows + row_count;
  end loop;
  raise notice 'Remaining rows across public tables: %', total_rows;
end
$verify$;

select count(*) as remaining_auth_users from auth.users;
