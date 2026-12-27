-- E2M strict per-member module access.
-- Any workspace-level grant for a member switches that member from role defaults to an allow-list:
-- explicitly granted modules are enabled; every other module is denied by default.
-- Setting a grant to 'none' is an explicit deny. Deleting all workspace grants restores role defaults.

create or replace function public.perm_level(p_ws uuid, p_key text) returns text
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare r text; g text; has_custom boolean;
begin
  r := public.my_role(p_ws);
  if r is null then return 'none'; end if;
  if r = 'owner' then return 'manage'; end if;

  select exists (
    select 1 from public.membership_permissions mp
    where mp.workspace_id = p_ws and mp.user_id = auth.uid() and mp.scope = 'workspace'
  ) into has_custom;

  select mp.level into g from public.membership_permissions mp
   where mp.workspace_id = p_ws and mp.user_id = auth.uid()
     and mp.permission_key = p_key and mp.scope = 'workspace';
  if g is not null then return g; end if;
  if has_custom then return 'none'; end if;

  select rp.level into g from public.role_permissions rp
   where rp.role_key = r and rp.permission_key = p_key;
  return coalesce(g, 'none');
end $$;

-- A member must have an enabled work/insight module before any task row is visible through RLS.
-- Task management remains relationship/department scoped; analytics/reports are workspace insight grants.
create or replace function public.can_see_task(p_task uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (
    select 1 from public.tasks t
    where t.id = p_task and public.is_member(t.workspace_id) and (
      (public.has_perm(t.workspace_id, 'task_management', 'view') and (
        t.created_by = auth.uid()
        or exists (select 1 from public.task_assignees ta where ta.task_id = t.id and ta.user_id = auth.uid())
      ))
      or (public.has_perm(t.workspace_id, 'task_approval', 'view') and (
        t.created_by = auth.uid()
        or exists (select 1 from public.task_assignees ta where ta.task_id = t.id and ta.user_id = auth.uid())
      ))
      or (public.has_perm(t.workspace_id, 'dashboard', 'view') and (
        t.created_by = auth.uid()
        or exists (select 1 from public.task_assignees ta where ta.task_id = t.id and ta.user_id = auth.uid())
      ))
      or public.has_dept_perm(t.workspace_id, 'task_management', 'view', t.department_id)
      or public.has_dept_perm(t.workspace_id, 'task_approval', 'view', t.department_id)
      or public.has_perm(t.workspace_id, 'analytics', 'view')
      or public.has_perm(t.workspace_id, 'reports', 'view')
    )
  )
$$;

-- Conversation access follows the Messages module permission as well as membership in the conversation.
create or replace function public.is_conversation_member(p_conv uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (
    select 1 from public.conversation_members cm
    join public.conversations c on c.id = cm.conversation_id
    where cm.conversation_id = p_conv and cm.user_id = auth.uid()
      and public.is_member(c.workspace_id)
      and public.has_perm(c.workspace_id, 'messages', 'view')
  )
$$;

-- Recipient-only notifications are also gated by the Notifications module.
drop policy if exists "notifications: recipient read" on public.notifications;
create policy "notifications: recipient read" on public.notifications for select to authenticated
  using (recipient_id = auth.uid() and workspace_id is not null and (public.has_perm(workspace_id, 'notifications', 'view') or public.has_perm(workspace_id, 'dashboard', 'view')));
drop policy if exists "notifications: recipient mark read" on public.notifications;
create policy "notifications: recipient mark read" on public.notifications for update to authenticated
  using (recipient_id = auth.uid() and workspace_id is not null and public.has_perm(workspace_id, 'notifications', 'view'))
  with check (recipient_id = auth.uid() and workspace_id is not null and public.has_perm(workspace_id, 'notifications', 'view'));

-- Saved analytics dashboards cannot be queried directly when Analytics is hidden.
drop policy if exists "saved_dashboards: own read" on public.saved_dashboards;
create policy "saved_dashboards: own read" on public.saved_dashboards for select to authenticated
  using (user_id = auth.uid() and public.is_member(workspace_id) and public.has_perm(workspace_id, 'analytics', 'view'));


create or replace function public.reset_member_permissions(p_ws uuid, p_user uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := auth.uid(); target_role text;
begin
  if me is null or not public.is_member(p_ws)
     or not public.has_perm(p_ws, 'permission_management', 'manage') then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_user = me then raise exception 'cannot_change_own_grants' using errcode = '42501'; end if;
  select m.security_role into target_role from public.workspace_members m
   where m.workspace_id = p_ws and m.user_id = p_user;
  if target_role is null then raise exception 'member_not_in_workspace' using errcode = '42501'; end if;
  if target_role = 'owner' then raise exception 'owner_protected' using errcode = '42501'; end if;
  delete from public.membership_permissions where workspace_id = p_ws and user_id = p_user;
  perform public.write_audit(p_ws, me, p_user, 'permission.reset', jsonb_build_object('role', target_role));
  return jsonb_build_object('ok', true, 'mode', 'role_defaults');
end $$;
revoke all on function public.reset_member_permissions(uuid, uuid) from public, anon;
grant execute on function public.reset_member_permissions(uuid, uuid) to authenticated;


drop policy if exists "saved_dashboards: own read" on public.saved_dashboards;
create policy "saved_dashboards: own read" on public.saved_dashboards for select to authenticated
  using (user_id = auth.uid() and public.is_member(workspace_id) and public.has_perm(workspace_id, 'dashboard', 'view'));
drop policy if exists "saved_dashboards: own write" on public.saved_dashboards;
create policy "saved_dashboards: own write" on public.saved_dashboards for all to authenticated
  using (user_id = auth.uid() and public.has_perm(workspace_id, 'dashboard', 'view'))
  with check (user_id = auth.uid() and public.has_perm(workspace_id, 'dashboard', 'view'));


-- Security-definer colleague lookup must enforce the same module boundary as the HTTP endpoint.
create or replace function public.workspace_people(p_ws uuid)
returns table (user_id uuid, full_name text, avatar_path text, job_title text, department text, status text)
language sql stable security definer set search_path = public, pg_temp as $$
  select m.user_id, p.full_name, p.avatar_path, jt.name, d.name, m.status
  from public.workspace_members m
  join public.profiles p on p.id = m.user_id
  left join public.job_titles jt on jt.id = m.job_title_id
  left join public.department_members dm on dm.user_id = m.user_id
  left join public.departments d on d.id = dm.department_id
  where m.workspace_id = p_ws and public.is_member(p_ws)
    and (
      public.has_perm(p_ws, 'team_management', 'view')
      or public.has_perm(p_ws, 'task_management', 'view')
      or public.has_perm(p_ws, 'task_assignment', 'view')
      or public.has_perm(p_ws, 'messages', 'view')
      or public.has_perm(p_ws, 'organization', 'view')
      or public.has_perm(p_ws, 'analytics', 'view')
      or public.has_perm(p_ws, 'reports', 'view')
      or exists (
        select 1 from public.department_members mine
        join public.department_members colleague on colleague.department_id = mine.department_id
        where mine.workspace_id = p_ws and mine.user_id = auth.uid()
          and colleague.user_id = m.user_id
          and (public.has_dept_perm(p_ws, 'task_management', 'view', mine.department_id)
            or public.has_dept_perm(p_ws, 'task_assignment', 'view', mine.department_id)
            or public.has_dept_perm(p_ws, 'task_approval', 'view', mine.department_id))
      )
    )
  order by p.full_name
$$;

-- Department and title reference data is only available through a relevant module.
drop policy if exists "departments: read" on public.departments;
create policy "departments: read" on public.departments for select to authenticated using (
  public.is_member(workspace_id) and (
    public.has_perm(workspace_id, 'organization', 'view')
    or public.has_perm(workspace_id, 'team_management', 'view')
    or public.has_perm(workspace_id, 'task_management', 'view')
    or public.has_perm(workspace_id, 'analytics', 'view')
    or public.has_perm(workspace_id, 'reports', 'view')
    or public.has_dept_perm(workspace_id, 'task_management', 'view', id)
    or public.has_dept_perm(workspace_id, 'task_approval', 'view', id)
  )
);
drop policy if exists "job_titles: read" on public.job_titles;
create policy "job_titles: read" on public.job_titles for select to authenticated using (
  public.is_member(workspace_id) and (
    public.has_perm(workspace_id, 'organization', 'view')
    or public.has_perm(workspace_id, 'team_management', 'view')
    or public.has_perm(workspace_id, 'employee_profiles', 'view')
  )
);
drop policy if exists "workspace_settings: read" on public.workspace_settings;
create policy "workspace_settings: read" on public.workspace_settings for select to authenticated using (
  public.is_member(workspace_id) and (
    public.has_perm(workspace_id, 'settings', 'view')
    or public.has_perm(workspace_id, 'organization', 'view')
  )
);
drop policy if exists "task_templates: read" on public.task_templates;
create policy "task_templates: read" on public.task_templates for select to authenticated using (
  public.is_member(workspace_id) and (
    public.has_perm(workspace_id, 'task_management', 'view')
    or public.has_perm(workspace_id, 'task_creation', 'view')
  )
);




-- Department-leader defaults are role conveniences, not an escape hatch from a member allow-list.
-- If the owner has configured any workspace-level grants for a person, only explicit workspace or
-- department grants count; the automatic leader bundle is disabled for that person.
create or replace function public.has_dept_perm(p_ws uuid, p_key text, p_level text, p_dept uuid) returns boolean
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare has_custom boolean;
begin
  if public.has_perm(p_ws, p_key, p_level) then return true; end if;
  if p_dept is null or not public.is_member(p_ws) then return false; end if;
  select exists (
    select 1 from public.membership_permissions mp
    where mp.workspace_id = p_ws and mp.user_id = auth.uid() and mp.scope = 'workspace'
  ) into has_custom;
  if not has_custom and public.is_dept_leader(p_ws, p_dept)
     and p_key in ('task_management', 'task_approval', 'task_assignment')
     and public.level_rank(p_level) <= public.level_rank('edit') then
    return true;
  end if;
  return exists (
    select 1 from public.membership_permissions mp
    where mp.workspace_id = p_ws and mp.user_id = auth.uid() and mp.permission_key = p_key
      and mp.scope = 'department' and mp.department_id = p_dept
      and public.level_rank(mp.level) >= public.level_rank(p_level)
  );
end $$;
revoke all on function public.has_dept_perm(uuid, text, text, uuid) from public, anon;
grant execute on function public.has_dept_perm(uuid, text, text, uuid) to authenticated;

create or replace function public.my_department_permissions(p_ws uuid) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  with my_depts as (
    select dm.department_id, dm.is_leader
    from public.department_members dm
    where dm.workspace_id = p_ws and dm.user_id = auth.uid() and public.is_member(p_ws)
  ), raw_levels as (
    select mp.permission_key as key, max(public.level_rank(mp.level)) as rank
    from public.membership_permissions mp
    join my_depts md on md.department_id = mp.department_id
    where mp.workspace_id = p_ws and mp.user_id = auth.uid() and mp.scope = 'department'
    group by mp.permission_key
    union all
    select k.key, 3 as rank
    from my_depts md
    cross join (values ('task_management'), ('task_approval'), ('task_assignment')) as k(key)
    where md.is_leader
      and not exists (select 1 from public.membership_permissions mp where mp.workspace_id = p_ws and mp.user_id = auth.uid() and mp.scope = 'workspace')
  ), merged as (
    select key, max(rank) as rank from raw_levels group by key
  )
  select coalesce(jsonb_object_agg(key, case rank
    when 4 then 'manage' when 3 then 'edit' when 2 then 'create' when 1 then 'view' else 'none' end), '{}'::jsonb)
  from merged
$$;
revoke all on function public.my_department_permissions(uuid) from public, anon;
grant execute on function public.my_department_permissions(uuid) to authenticated;
