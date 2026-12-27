-- E2M task checklists and time tracking (additive, tenant-scoped, RLS enforced).

create table if not exists public.task_checklist_items (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  task_id uuid not null references public.tasks(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 240),
  is_done boolean not null default false,
  position integer not null default 0 check (position between 0 and 10000),
  created_by uuid not null references auth.users(id),
  completed_by uuid references auth.users(id),
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.task_time_entries (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  task_id uuid not null references public.tasks(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  started_at timestamptz not null default now(),
  ended_at timestamptz,
  duration_seconds integer check (duration_seconds is null or duration_seconds between 1 and 604800),
  note text not null default '' check (char_length(note) <= 500),
  created_at timestamptz not null default now(),
  constraint task_time_entry_end_after_start check (ended_at is null or ended_at >= started_at),
  constraint task_time_entry_active_shape check ((ended_at is null and duration_seconds is null) or (ended_at is not null and duration_seconds is not null))
);

create index if not exists task_checklist_items_task_position_idx
  on public.task_checklist_items(task_id, position, created_at);
create index if not exists task_time_entries_task_started_idx
  on public.task_time_entries(task_id, started_at desc);
create index if not exists task_time_entries_user_active_idx
  on public.task_time_entries(user_id, started_at desc) where ended_at is null;
create unique index if not exists task_time_entries_one_active_per_user_idx
  on public.task_time_entries(user_id) where ended_at is null;

create or replace function public.can_update_task_work(p_task uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (
    select 1 from public.tasks t
    where t.id = p_task and public.is_member(t.workspace_id)
      and public.can_see_task(t.id)
      and (
        public.has_perm(t.workspace_id, 'task_management', 'edit')
        or public.has_dept_perm(t.workspace_id, 'task_management', 'edit', t.department_id)
        or t.created_by = auth.uid()
        or exists (select 1 from public.task_assignees ta where ta.task_id = t.id and ta.user_id = auth.uid())
      )
  )
$$;

alter table public.task_checklist_items enable row level security;
alter table public.task_time_entries enable row level security;

drop policy if exists "task_checklist_items: read" on public.task_checklist_items;
create policy "task_checklist_items: read" on public.task_checklist_items for select to authenticated
  using (public.can_see_task(task_id));
drop policy if exists "task_checklist_items: add" on public.task_checklist_items;
create policy "task_checklist_items: add" on public.task_checklist_items for insert to authenticated
  with check (created_by = auth.uid() and public.can_update_task_work(task_id) and public.is_member(workspace_id));
drop policy if exists "task_checklist_items: edit" on public.task_checklist_items;
create policy "task_checklist_items: edit" on public.task_checklist_items for update to authenticated
  using (public.can_update_task_work(task_id))
  with check (public.can_update_task_work(task_id) and public.is_member(workspace_id));
drop policy if exists "task_checklist_items: delete" on public.task_checklist_items;
create policy "task_checklist_items: delete" on public.task_checklist_items for delete to authenticated
  using (public.can_update_task_work(task_id));

drop policy if exists "task_time_entries: read" on public.task_time_entries;
create policy "task_time_entries: read" on public.task_time_entries for select to authenticated
  using (
    public.can_see_task(task_id)
    and (user_id = auth.uid()
      or public.has_perm(workspace_id, 'task_management', 'edit')
      or public.can_manage_task(task_id)
      or public.has_perm(workspace_id, 'analytics', 'view')
      or public.has_perm(workspace_id, 'reports', 'view'))
  );
-- Time entries are written only through the three validated SECURITY DEFINER functions below.
revoke insert, update, delete on public.task_time_entries from anon, authenticated;
grant select on public.task_time_entries to authenticated;
grant select, insert, update, delete on public.task_checklist_items to authenticated;

create or replace function public.start_task_timer(p_task uuid, p_note text default '') returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare ws uuid; entry_id uuid; started timestamptz := clock_timestamp();
begin
  select t.workspace_id into ws from public.tasks t where t.id = p_task;
  if ws is null or not public.can_update_task_work(p_task) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  insert into public.task_time_entries(workspace_id, task_id, user_id, started_at, note)
    values (ws, p_task, auth.uid(), started, left(coalesce(p_note, ''), 500)) returning id into entry_id;
  return jsonb_build_object('id', entry_id, 'task_id', p_task, 'started_at', started, 'active', true);
exception when unique_violation then
  raise exception 'timer_already_running' using errcode = '23505';
end $$;

create or replace function public.stop_task_timer(p_entry uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare e public.task_time_entries%rowtype; ended timestamptz := clock_timestamp(); seconds integer;
begin
  select * into e from public.task_time_entries where id = p_entry and user_id = auth.uid() and ended_at is null for update;
  if not found or not public.can_update_task_work(e.task_id) then
    raise exception 'active_timer_not_found' using errcode = '42501';
  end if;
  seconds := greatest(1, floor(extract(epoch from (ended - e.started_at)))::integer);
  if seconds > 604800 then raise exception 'timer_exceeded_seven_days' using errcode = '22023'; end if;
  update public.task_time_entries set ended_at = ended, duration_seconds = seconds where id = e.id;
  return jsonb_build_object('id', e.id, 'task_id', e.task_id, 'started_at', e.started_at, 'ended_at', ended, 'duration_seconds', seconds, 'active', false);
end $$;

create or replace function public.log_task_time(p_task uuid, p_minutes integer, p_note text default '') returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare ws uuid; entry_id uuid; ended timestamptz := clock_timestamp(); started timestamptz;
begin
  if p_minutes is null or p_minutes < 1 or p_minutes > 1440 then
    raise exception 'invalid_duration' using errcode = '22023';
  end if;
  select t.workspace_id into ws from public.tasks t where t.id = p_task;
  if ws is null or not public.can_update_task_work(p_task) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  started := ended - make_interval(mins => p_minutes);
  insert into public.task_time_entries(workspace_id, task_id, user_id, started_at, ended_at, duration_seconds, note)
    values (ws, p_task, auth.uid(), started, ended, p_minutes * 60, left(coalesce(p_note, ''), 500)) returning id into entry_id;
  return jsonb_build_object('id', entry_id, 'task_id', p_task, 'started_at', started, 'ended_at', ended, 'duration_seconds', p_minutes * 60, 'active', false);
end $$;

revoke all on function public.can_update_task_work(uuid) from public, anon;
revoke all on function public.start_task_timer(uuid, text) from public, anon;
revoke all on function public.stop_task_timer(uuid) from public, anon;
revoke all on function public.log_task_time(uuid, integer, text) from public, anon;
grant execute on function public.can_update_task_work(uuid) to authenticated;
grant execute on function public.start_task_timer(uuid, text) to authenticated;
grant execute on function public.stop_task_timer(uuid) to authenticated;
grant execute on function public.log_task_time(uuid, integer, text) to authenticated;
