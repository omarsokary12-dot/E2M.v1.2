-- E2M owner-managed employee access.
-- Employee baseline: task_management:view only. Explicit WORKSPACE grants made by an
-- authorised owner/delegated permission manager may enable other modules. Department
-- grants remain unavailable to Employees. Crucially, Employee task rows stay limited
-- to tasks directly assigned to auth.uid(), regardless of additional module grants.

-- 1) Workspace permission resolution: explicit grants are an allow-list; without any
-- custom workspace grants, Employees receive only their Tasks view baseline.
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

  if r = 'employee' then
    -- Keep Tasks:view as the permanent baseline unless the Owner explicitly sets it to none.
    if p_key = 'task_management' then return 'view'; end if;
    return 'none';
  end if;

  if has_custom then return 'none'; end if;
  select rp.level into g from public.role_permissions rp
   where rp.role_key = r and rp.permission_key = p_key;
  return coalesce(g, 'none');
end $$;
revoke all on function public.perm_level(uuid, text) from public, anon;
grant execute on function public.perm_level(uuid, text) to authenticated;

-- 2) Workspace grants can be used by Employees; department-level grants cannot.
create or replace function public.has_dept_perm(p_ws uuid, p_key text, p_level text, p_dept uuid) returns boolean
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare has_custom boolean;
begin
  if public.has_perm(p_ws, p_key, p_level) then return true; end if;
  if p_dept is null or not public.is_member(p_ws) then return false; end if;
  if public.my_role(p_ws) = 'employee' then return false; end if;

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

-- 3) Keep task visibility strict for Employees even when reports/analytics or other
-- modules are explicitly granted. Employees only read their own assigned task rows.
-- can_see_task from migration 008 already implements this rule and is intentionally
-- not broadened in this migration.

-- A task manager-level grant may edit/delete only a task directly assigned to this
-- Employee. Managers keep the existing creator/department behavior.
create or replace function public.can_manage_task(p_task uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (
    select 1 from public.tasks t
    where t.id = p_task and public.is_member(t.workspace_id)
      and case when public.my_role(t.workspace_id) = 'employee' then
        public.has_perm(t.workspace_id, 'task_management', 'edit')
        and exists (
          select 1 from public.task_assignees ta
          where ta.task_id = t.id and ta.user_id = auth.uid()
        )
      else (
        public.has_dept_perm(t.workspace_id, 'task_management', 'edit', t.department_id)
        or (t.created_by = auth.uid() and public.has_dept_perm(t.workspace_id, 'task_creation', 'create', t.department_id))
      ) end
  )
$$;
revoke all on function public.can_manage_task(uuid) from public, anon;
grant execute on function public.can_manage_task(uuid) to authenticated;

drop policy if exists "tasks: delete if manager" on public.tasks;
create policy "tasks: delete if manager" on public.tasks for delete to authenticated using (
  case when public.my_role(workspace_id) = 'employee' then
    public.has_perm(workspace_id, 'task_management', 'manage')
    and exists (
      select 1 from public.task_assignees ta
      where ta.task_id = tasks.id and ta.user_id = auth.uid()
    )
  else
    public.is_owner(workspace_id)
    or public.has_dept_perm(workspace_id, 'task_management', 'manage', department_id)
  end
);

-- 4) Employee-visible people/reference data is gated by an explicit relevant grant.
-- Their default Tasks:view permission alone never reveals the workspace directory.
drop policy if exists "departments: read" on public.departments;
create policy "departments: read" on public.departments for select to authenticated using (
  public.is_member(workspace_id) and (
    public.has_perm(workspace_id, 'organization', 'view')
    or public.has_perm(workspace_id, 'team_management', 'view')
    or public.has_perm(workspace_id, 'departments', 'view')
    or (public.my_role(workspace_id) <> 'employee' and (
      public.has_perm(workspace_id, 'task_management', 'view')
      or public.has_perm(workspace_id, 'analytics', 'view')
      or public.has_perm(workspace_id, 'reports', 'view')
      or public.has_dept_perm(workspace_id, 'task_management', 'view', id)
      or public.has_dept_perm(workspace_id, 'task_approval', 'view', id)
    ))
  )
);

drop policy if exists "department_members: read" on public.department_members;
create policy "department_members: read" on public.department_members for select to authenticated using (
  public.is_member(workspace_id) and (
    user_id = auth.uid()
    or public.has_perm(workspace_id, 'team_management', 'view')
    or public.has_perm(workspace_id, 'organization', 'view')
    or public.has_perm(workspace_id, 'departments', 'view')
    or public.has_perm(workspace_id, 'employee_profiles', 'view')
    or public.my_role(workspace_id) <> 'employee'
  )
);

drop policy if exists "workspaces: members read" on public.workspaces;
create policy "workspaces: members read" on public.workspaces for select to authenticated using (
  public.is_member(id) and (
    public.my_role(id) <> 'employee'
    or public.has_perm(id, 'organization', 'view')
    or public.has_perm(id, 'team_management', 'view')
    or public.has_perm(id, 'settings', 'view')
  )
);

drop policy if exists "task_templates: read" on public.task_templates;
create policy "task_templates: read" on public.task_templates for select to authenticated using (
  public.is_member(workspace_id) and (
    public.has_perm(workspace_id, 'task_creation', 'view')
    or (public.my_role(workspace_id) <> 'employee' and public.has_perm(workspace_id, 'task_management', 'view'))
  )
);

-- Security-definer directory helper: an Employee may see colleague display details only
-- when the Owner explicitly grants a relevant workspace module. Task-only Employees
-- still receive only their own row. No email addresses or security roles are returned.
create or replace function public.workspace_people(p_ws uuid)
returns table (user_id uuid, full_name text, avatar_path text, job_title text, department text, status text)
language sql stable security definer set search_path = public, pg_temp as $$
  select m.user_id, p.full_name, p.avatar_path, jt.name, d.name, m.status
  from public.workspace_members m
  join public.profiles p on p.id = m.user_id
  left join public.job_titles jt on jt.id = m.job_title_id
  left join public.department_members dm on dm.user_id = m.user_id and dm.workspace_id = p_ws
  left join public.departments d on d.id = dm.department_id
  where m.workspace_id = p_ws and public.is_member(p_ws)
    and (
      m.user_id = auth.uid()
      or public.has_perm(p_ws, 'team_management', 'view')
      or public.has_perm(p_ws, 'task_assignment', 'view')
      or public.has_perm(p_ws, 'messages', 'view')
      or public.has_perm(p_ws, 'organization', 'view')
      or public.has_perm(p_ws, 'employee_profiles', 'view')
      or public.has_perm(p_ws, 'permission_management', 'view')
      or (public.my_role(p_ws) <> 'employee' and (
        public.has_perm(p_ws, 'task_management', 'view')
        or public.has_perm(p_ws, 'analytics', 'view')
        or public.has_perm(p_ws, 'reports', 'view')
      ))
      or exists (
        select 1 from public.department_members mine
        join public.department_members colleague on colleague.department_id = mine.department_id
          and colleague.workspace_id = p_ws
        where mine.workspace_id = p_ws and mine.user_id = auth.uid()
          and colleague.user_id = m.user_id
          and (public.has_dept_perm(p_ws, 'task_management', 'view', mine.department_id)
            or public.has_dept_perm(p_ws, 'task_assignment', 'view', mine.department_id)
            or public.has_dept_perm(p_ws, 'task_approval', 'view', mine.department_id))
      )
    )
  order by p.full_name
$$;
revoke all on function public.workspace_people(uuid) from public, anon;
grant execute on function public.workspace_people(uuid) to authenticated;

-- 5) Remove legacy Employee department grants (the new model is workspace-module based).
delete from public.membership_permissions mp
using public.workspace_members wm
where wm.workspace_id = mp.workspace_id and wm.user_id = mp.user_id
  and wm.security_role = 'employee' and mp.scope = 'department';

-- Refuse department grants for Employees explicitly; otherwise the UI could
-- report a saved grant which Employee permission resolution would correctly ignore.
create or replace function public.grant_permission(p_ws uuid, p_user uuid, p_key text, p_level text,
  p_scope text, p_dept uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := auth.uid(); target_role text; ok boolean;
begin
  if me is null or not public.is_member(p_ws) then raise exception 'forbidden' using errcode = '42501'; end if;
  if not public.has_perm(p_ws, 'permission_management', 'manage') then raise exception 'forbidden' using errcode = '42501'; end if;
  if not exists (select 1 from public.permissions where key = p_key) then raise exception 'invalid_permission' using errcode = '22023'; end if;
  if p_level not in ('none', 'view', 'create', 'edit', 'manage') then raise exception 'invalid_level' using errcode = '22023'; end if;
  if p_scope not in ('workspace', 'department') then raise exception 'invalid_scope' using errcode = '22023'; end if;
  if p_user = me then raise exception 'cannot_change_own_grants' using errcode = '42501'; end if;

  select m.security_role into target_role from public.workspace_members m
   where m.workspace_id = p_ws and m.user_id = p_user;
  if target_role is null then raise exception 'member_not_in_workspace' using errcode = '42501'; end if;
  if target_role = 'owner' then raise exception 'owner_protected' using errcode = '42501'; end if;
  if target_role = 'employee' and p_scope <> 'workspace' then
    raise exception 'employee_scope_must_be_workspace' using errcode = '22023';
  end if;
  if p_scope = 'department' and not exists (
    select 1 from public.departments d where d.id = p_dept and d.workspace_id = p_ws
  ) then raise exception 'invalid_department' using errcode = '22023'; end if;
  if p_scope = 'workspace' then p_dept := null; end if;

  -- The caller may delegate only a permission level they themselves hold.
  ok := public.is_owner(p_ws) or public.has_dept_perm(p_ws, p_key, p_level, p_dept);
  if not ok then raise exception 'exceeds_delegation_ceiling' using errcode = '42501'; end if;

  if p_scope = 'workspace' then
    insert into public.membership_permissions (workspace_id, user_id, permission_key, level, scope, granted_by)
    values (p_ws, p_user, p_key, p_level, 'workspace', me)
    on conflict (workspace_id, user_id, permission_key) where scope = 'workspace'
    do update set level = excluded.level, granted_by = excluded.granted_by;
  else
    insert into public.membership_permissions (workspace_id, user_id, permission_key, level, scope, department_id, granted_by)
    values (p_ws, p_user, p_key, p_level, 'department', p_dept, me)
    on conflict (workspace_id, user_id, permission_key, department_id) where scope = 'department'
    do update set level = excluded.level, granted_by = excluded.granted_by;
  end if;

  perform public.write_audit(p_ws, me, p_user, 'permission.granted',
    jsonb_build_object('permission', p_key, 'level', p_level, 'scope', p_scope, 'department', p_dept));
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.grant_permission(uuid, uuid, text, text, text, uuid) from public, anon;
grant execute on function public.grant_permission(uuid, uuid, text, text, text, uuid) to authenticated;

-- reset_member_permissions from migration 008 is retained. Resetting an Employee
-- removes all explicit grants and restores the Tasks:view-only baseline.
