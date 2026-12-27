-- E2M employee least-privilege boundary.
-- Employees have exactly one workspace permission: task_management:view.
-- Their task rows and every task-related child row are restricted to assignments
-- that explicitly include auth.uid(). Owners/managers retain migration 006 behavior.

-- Ignore workspace, custom-role and department grants for employee accounts.
create or replace function public.perm_level(p_ws uuid, p_key text) returns text
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare r text; g text; has_custom boolean;
begin
  r := public.my_role(p_ws);
  if r is null then return 'none'; end if;
  if r = 'owner' then return 'manage'; end if;
  if r = 'employee' then
    if p_key = 'task_management' then return 'view'; end if;
    return 'none';
  end if;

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
revoke all on function public.perm_level(uuid, text) from public, anon;
grant execute on function public.perm_level(uuid, text) to authenticated;

-- Employee department leadership or explicit department grants cannot expand access.
create or replace function public.has_dept_perm(p_ws uuid, p_key text, p_level text, p_dept uuid) returns boolean
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare has_custom boolean;
begin
  if public.my_role(p_ws) = 'employee' then return false; end if;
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

-- The task itself must be directly assigned to the employee. Being its creator,
-- sharing a department, or having a stale analytics grant is not sufficient.
create or replace function public.can_see_task(p_task uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (
    select 1 from public.tasks t
    where t.id = p_task and public.is_member(t.workspace_id)
      and case when public.my_role(t.workspace_id) = 'employee' then
        public.has_perm(t.workspace_id, 'task_management', 'view')
        and exists (
          select 1 from public.task_assignees ta
          where ta.task_id = t.id and ta.user_id = auth.uid()
        )
      else (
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
      ) end
  )
$$;
revoke all on function public.can_see_task(uuid) from public, anon;
grant execute on function public.can_see_task(uuid) to authenticated;

-- Helper used by the assignment-row policy; SECURITY DEFINER avoids recursive RLS lookups.
create or replace function public.is_employee_task(p_task uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (
    select 1 from public.tasks t
    join public.workspace_members m on m.workspace_id = t.workspace_id
    where t.id = p_task and m.user_id = auth.uid() and m.status = 'active'
      and m.security_role = 'employee'
  )
$$;
revoke all on function public.is_employee_task(uuid) from public, anon;
grant execute on function public.is_employee_task(uuid) to authenticated;

drop policy if exists "task_assignees: read if can see task" on public.task_assignees;
create policy "task_assignees: read if can see task" on public.task_assignees for select to authenticated
  using (public.can_see_task(task_id) and (not public.is_employee_task(task_id) or user_id = auth.uid()));

-- Do not return other employees' profile/department reference records to employees.
drop policy if exists "departments: read" on public.departments;
create policy "departments: read" on public.departments for select to authenticated using (
  public.is_member(workspace_id) and public.my_role(workspace_id) <> 'employee' and (
    public.has_perm(workspace_id, 'organization', 'view')
    or public.has_perm(workspace_id, 'team_management', 'view')
    or public.has_perm(workspace_id, 'task_management', 'view')
    or public.has_perm(workspace_id, 'analytics', 'view')
    or public.has_perm(workspace_id, 'reports', 'view')
    or public.has_dept_perm(workspace_id, 'task_management', 'view', id)
    or public.has_dept_perm(workspace_id, 'task_approval', 'view', id)
  )
);

drop policy if exists "department_members: read" on public.department_members;
create policy "department_members: read" on public.department_members for select to authenticated
  using (public.is_member(workspace_id) and (public.my_role(workspace_id) <> 'employee' or user_id = auth.uid()));

drop policy if exists "workspaces: members read" on public.workspaces;
create policy "workspaces: members read" on public.workspaces for select to authenticated
  using (public.is_member(id) and public.my_role(id) <> 'employee');

drop policy if exists "task_templates: read" on public.task_templates;
create policy "task_templates: read" on public.task_templates for select to authenticated using (
  public.is_member(workspace_id) and public.my_role(workspace_id) <> 'employee' and (
    public.has_perm(workspace_id, 'task_management', 'view')
    or public.has_perm(workspace_id, 'task_creation', 'view')
  )
);

drop policy if exists "notification_preferences: own" on public.notification_preferences;
create policy "notification_preferences: own" on public.notification_preferences for all to authenticated
  using (user_id = auth.uid() and exists (
    select 1 from public.workspace_members m
    where m.user_id = auth.uid() and m.status = 'active' and public.has_perm(m.workspace_id, 'notifications', 'view')
  ))
  with check (user_id = auth.uid() and exists (
    select 1 from public.workspace_members m
    where m.user_id = auth.uid() and m.status = 'active' and public.has_perm(m.workspace_id, 'notifications', 'view')
  ));

-- The colleague lookup is security-definer, so it explicitly returns only the employee's own row.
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
    and (public.my_role(p_ws) <> 'employee' or m.user_id = auth.uid())
    and (
      public.has_perm(p_ws, 'team_management', 'view')
      or public.has_perm(p_ws, 'task_management', 'view')
      or public.has_perm(p_ws, 'task_assignment', 'view')
      or public.has_perm(p_ws, 'messages', 'view')
      or public.has_perm(p_ws, 'organization', 'view')
      or public.has_perm(p_ws, 'analytics', 'view')
      or public.has_perm(p_ws, 'reports', 'view')
      or m.user_id = auth.uid()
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
revoke all on function public.workspace_people(uuid) from public, anon;
grant execute on function public.workspace_people(uuid) to authenticated;

create or replace function public.my_department_permissions(p_ws uuid) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if public.my_role(p_ws) = 'employee' then return '{}'::jsonb; end if;
  return (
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
  );
end $$;
revoke all on function public.my_department_permissions(uuid) from public, anon;
grant execute on function public.my_department_permissions(uuid) to authenticated;
