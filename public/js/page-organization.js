window.E2MPages = window.E2MPages || {};
window.E2MPages['organization'] = async function () {
  const s = await E2M.shell('organization', { title: 'Organization' });
  if (!s) return;
  const el = s.page;
  const isOwner = E2M.me.role === 'owner';
  const workspaceName = (E2M.ws && E2M.ws.name) || 'your workspace';
  const perm = (k, lv = 1) => isOwner || E2M.lvl(E2M.perms, k) >= lv;
  const tabs = [
    ['overview', 'Overview', true],
    ['invite', 'Invitation code', perm('invitation_codes', 1)],
    ['structure', 'Structure', perm('team_management', 1) || perm('organization', 1)],
    ['departments', 'Departments', perm('departments', 1)],
    ['titles', 'Job titles', perm('team_management', 1)],
    ['permissions', 'Permissions', perm('permission_management', 1)],
    ['audit', 'Audit log', perm('audit_log', 1)],
    ['ownership', 'Ownership', isOwner],
  ].filter((t) => t[2]);
  el.innerHTML = `
    <header class="page-head reveal"><div><h1>Organization</h1><p>${E2M.esc(workspaceName)} · company settings, access and governance.</p></div></header>
    <div class="tabs reveal" role="tablist" aria-label="Organization sections" id="tabs">${tabs.map((t, i) => `<button class="tab" role="tab" id="tab-${t[0]}" aria-controls="panel" aria-selected="${i === 0}" data-tab="${t[0]}" type="button">${E2M.esc(t[1])}</button>`).join('')}<span class="tab-indicator" id="ind"></span></div>
    <section class="card reveal" id="panel" role="tabpanel" aria-labelledby="tab-overview" style="margin-top:1rem">${E2M.skeleton(3, 50)}</section>`;
  E2M.reveal(el);

  const ind = el.querySelector('#ind');
  const place = (btn) => { ind.style.width = btn.offsetWidth + 'px'; ind.style.transform = `translateX(${btn.offsetLeft}px)`; };
  const panel = el.querySelector('#panel');
  const views = {
    async overview() {
      const [settings, dir] = await Promise.all([E2M.get('/workspace/settings'), perm('team_management', 1) ? E2M.get('/workspace/directory') : E2M.get('/workspace/people')]);
      panel.innerHTML = `<div class="grid g-3"><div class="card stat accent-navy"><div class="stat-value" id="o1">0</div><div class="stat-label">People in the company</div></div>
        <div class="card"><h3>Completion rule</h3><p class="muted small">When a shared task counts as complete.</p>
        <label class="sr-only" for="rule">Completion rule</label><select id="rule" ${perm('settings', 3) ? '' : 'disabled'}><option value="all_assignees" ${settings.completion_rule === 'all_assignees' ? 'selected' : ''}>All assignees must finish</option><option value="any_assignee" ${settings.completion_rule === 'any_assignee' ? 'selected' : ''}>Any one assignee is enough</option></select>
        ${perm('settings', 3) ? '<div style="margin-top:.6rem"><button class="btn btn-sm" id="rule-save" type="button">Save rule</button></div>' : ''}</div>
        <div class="card"><h3>How employees join</h3><p class="muted small">Employees create an account, choose “Join a company”, and enter the invitation code. Their role starts as Employee.</p></div></div>`;
      E2M.countUp(panel.querySelector('#o1'), dir.length);
      panel.querySelector('#rule-save')?.addEventListener('click', async () => {
        try { await E2M.patch('/workspace/settings', { completionRule: panel.querySelector('#rule').value }); E2M.toast('Completion rule saved.'); }
        catch (err) { E2M.toast(err.message, 'error'); }
      });
    },
    async structure() {
      panel.innerHTML = `<h2>Structure</h2><p class="muted">Departments and the people in them. The database stores no reporting lines, so this view does not show who reports to whom.</p>${E2M.skeleton(3, 60)}`;
      try {
        const canDir = isOwner || E2M.lvl(E2M.perms, 'team_management') >= 1;
        const [people, depts] = await Promise.all([canDir ? E2M.get('/workspace/directory') : E2M.get('/workspace/people'), E2M.get('/workspace/departments')]);
        const card = (p) => `<li class="structure-person"><span class="avatar av-${E2M.hueOf(p.user_id)}">${E2M.esc(E2M.initials(p.full_name))}</span><div><strong>${E2M.esc(p.full_name)}</strong><div class="small muted">${E2M.esc(p.job_title || 'No display title')}${canDir && p.security_role ? ' · security role: ' + E2M.esc(E2M.label(p.security_role)) : ''}</div></div></li>`;
        const leadership = canDir ? people.filter((p) => p.security_role === 'owner' || p.security_role === 'manager') : [];
        const block = (title, rows, note) => `<section class="card" style="margin-top:1rem"><h3>${E2M.esc(title)}</h3>${note ? `<p class="hint">${E2M.esc(note)}</p>` : ''}${rows.length ? `<ul class="list structure-list">${rows.map(card).join('')}</ul>` : '<p class="muted small">No one here yet.</p>'}</section>`;
        const byDept = {};
        for (const p of people) if (p.department) (byDept[p.department] = byDept[p.department] || []).push(p);
        const unassigned = people.filter((p) => !p.department);
        panel.innerHTML = `<h2>Structure</h2>
          <p class="muted">Departments and the people in them. Department leaders are set on the Team page; the directory does not return them, so they are not shown here. The database stores no reporting lines, so none are shown.</p>
          ${canDir ? block('Owners and managers', leadership, 'Security roles from the company directory.') : ''}
          <div class="grid g-2" style="margin-top:1rem">${(depts || []).map((d) => `<div>${block(d.name, byDept[d.name] || [], (byDept[d.name] || []).length + ' people')}</div>`).join('') || '<div class="card"><p class="muted small">No departments yet. Create them under Departments.</p></div>'}</div>
          ${unassigned.length ? block('Not in a department', unassigned) : ''}`;
        E2M.reveal(panel);
      } catch (err) {
        panel.innerHTML = `<h2>Structure</h2><div class="alert" role="alert">${E2M.esc(err.message)}</div>`;
      }
    },
    async invite() {
      const cur = await E2M.get('/workspace/invite');
      panel.innerHTML = `<h2>Invitation code</h2><p class="muted">Share this code with new employees. Codes are shown once when created. Only a secure hash is stored, so the full code cannot be displayed again.</p>
        <p class="small">${cur ? `Active code ending in <span class="kbd">${E2M.esc(cur.code_hint)}</span> · used ${cur.uses_count} time${cur.uses_count === 1 ? '' : 's'} · expires ${E2M.fmtDate(cur.expires_at)}` : 'No active code. Create one to let employees join.'}</p>
        <div class="row" style="margin-top:1rem"><button class="btn" id="rot" type="button">${cur ? 'Rotate code' : 'Create code'}</button>${cur ? '<button class="btn btn-danger" id="rev" type="button">Revoke</button>' : ''}</div>
        <div id="newcode" style="margin-top:1rem"></div>`;
      panel.querySelector('#rot').addEventListener('click', async (e) => {
        if (cur && !confirm('Rotating replaces the current code. Anyone with the old code can no longer join. Continue?')) return;
        E2M.busy(e.currentTarget, true);
        try {
          const r = await E2M.post('/workspace/invite/rotate');
          panel.querySelector('#newcode').innerHTML = `<div class="code-box" aria-live="polite">${E2M.esc(r.code)}</div><p class="hint" style="margin-top:.5rem">Copy it now. It will not be shown again.</p><button class="btn btn-soft btn-sm" id="cp" type="button">Copy code</button>`;
          panel.querySelector('#cp').addEventListener('click', () => navigator.clipboard.writeText(r.code).then(() => E2M.toast('Copied.')));
          E2M.toast('New code created.');
        } catch (err) { E2M.toast(err.message, 'error'); E2M.busy(e.currentTarget, false); }
      });
      panel.querySelector('#rev')?.addEventListener('click', async () => {
        if (!confirm('Revoke the current code? Employees will not be able to join with it.')) return;
        try { await E2M.post('/workspace/invite/revoke'); E2M.toast('Code revoked.'); views.invite(); } catch (err) { E2M.toast(err.message, 'error'); }
      });
    },
    async departments() {
      const [depts, people] = await Promise.all([E2M.get('/workspace/departments'), E2M.get('/workspace/people')]);
      panel.innerHTML = `<div class="card-head"><h2>Departments</h2></div>
        <form id="df" class="row" novalidate><label class="sr-only" for="dname">Department name</label><input id="dname" maxlength="80" placeholder="e.g. Sales" style="max-width:300px" /><button class="btn btn-soft" type="submit">Add department</button></form>
        <div class="alert" id="derr" role="alert"></div>
        <ul class="list" style="margin-top:.75rem">${depts.map((d) => `<li><strong>${E2M.esc(d.name)}</strong><div class="row"><span class="small muted">${people.filter((p) => p.department === d.name).length} people</span>${perm('departments', 3) ? `<button class="btn btn-sm btn-danger" data-del="${d.id}" type="button">Delete</button>` : ''}</div></li>`).join('') || '<li class="muted">No departments yet.</li>'}</ul>`;
      panel.querySelector('#df').addEventListener('submit', async (e) => {
        e.preventDefault();
        try { await E2M.post('/workspace/departments', { name: panel.querySelector('#dname').value.trim() }); views.departments(); E2M.toast('Department added.'); }
        catch (err) { E2M.showError(panel.querySelector('#derr'), err.message); }
      });
      panel.querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', async () => {
        if (!confirm('Delete this department? People in it will be unassigned.')) return;
        try { await E2M.del('/workspace/departments/' + b.dataset.del); views.departments(); } catch (err) { E2M.toast(err.message, 'error'); }
      }));
    },
    async titles() {
      const titles = await E2M.get('/workspace/titles');
      panel.innerHTML = `<h2>Job titles</h2><p class="muted small">Titles are labels only. A title such as CEO or Team Leader does not grant any access. Access comes from the role and permissions.</p>
        <form id="tf" class="row" novalidate><label class="sr-only" for="tname">Job title</label><input id="tname" maxlength="80" placeholder="e.g. Shift Supervisor" style="max-width:300px" /><button class="btn btn-soft" type="submit">Add title</button></form>
        <div class="alert" id="terr" role="alert"></div>
        <div class="row" style="margin-top:1rem;gap:.4rem">${titles.map((t) => `<span class="badge" style="font-size:.85rem;padding:.35rem .7rem">${E2M.esc(t.name)}${perm('team_management', 2) ? ` <button class="icon-btn" style="min-height:24px;width:24px;border:0;background:none" data-del="${t.id}" aria-label="Delete ${E2M.esc(t.name)}">×</button>` : ''}</span>`).join('')}</div>`;
      panel.querySelector('#tf').addEventListener('submit', async (e) => {
        e.preventDefault();
        try { await E2M.post('/workspace/titles', { name: panel.querySelector('#tname').value.trim() }); views.titles(); }
        catch (err) { E2M.showError(panel.querySelector('#terr'), err.message); }
      });
      panel.querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', async () => {
        try { await E2M.del('/workspace/titles/' + b.dataset.del); views.titles(); } catch (err) { E2M.toast(err.message, 'error'); }
      }));
    },
    async permissions() {
      const canReadDirectory = isOwner || perm('team_management', 1);
      const [people, grants, depts] = await Promise.all([
        canReadDirectory ? E2M.get('/workspace/directory') : E2M.get('/workspace/people'),
        E2M.get('/workspace/grants'),
        E2M.get('/workspace/departments').catch(() => []),
      ]);
      const keys = ['dashboard', 'team_management', 'employee_profiles', 'task_management', 'task_creation', 'task_assignment', 'task_approval', 'messages', 'reports', 'analytics', 'departments', 'organization', 'notifications', 'settings', 'invitation_codes', 'permission_management', 'audit_log'];
      const LV = ['none', 'view', 'create', 'edit', 'manage'];
      const byId = Object.fromEntries(people.map((p) => [p.user_id, p]));
      const byName = Object.fromEntries(people.map((p) => [p.user_id, p.full_name]));
      const employeeNames = people.filter((p) => p.security_role === 'employee').map((p) => p.full_name);
      panel.innerHTML = `<h2>Member permissions</h2>
        <p class="muted small">Choose exactly which workspace modules each person can open. Access is checked by the server and database, not just hidden from the menu.</p>
        <div class="alert alert-info show" style="margin:1rem 0"><strong>Employee default:</strong> Tasks · View only. Employees see only tasks directly assigned to their account. The Owner can grant additional modules one by one; those grants never reveal other employees' tasks. Employee grants must use <strong>Whole company</strong> scope.</div>
        <form id="gf" class="grid g-2" novalidate>
          <div class="field"><label for="g-user">Person</label><select id="g-user">${people.filter((p) => p.user_id !== E2M.me.user.id && p.security_role !== 'owner').map((p) => `<option value="${p.user_id}">${E2M.esc(p.full_name)}${p.security_role ? ' · ' + E2M.esc(E2M.label(p.security_role)) : ''}</option>`).join('')}</select></div>
          <div class="field"><label for="g-key">Module</label><select id="g-key">${keys.map((k) => `<option value="${k}">${E2M.esc(E2M.label(k))}</option>`).join('')}</select></div>
          <div class="field"><label for="g-lvl">Access level</label><select id="g-lvl">${LV.map((l) => `<option value="${l}">${E2M.esc(E2M.label(l))}</option>`).join('')}</select></div>
          <div class="field"><label for="g-scope">Scope</label><select id="g-scope"><option value="workspace">Whole company</option><option value="department">One department</option></select><small class="muted" id="g-scope-note">Select a person to see which scopes are available.</small></div>
          <div class="field" id="g-dept-f" hidden><label for="g-dept">Department</label><select id="g-dept">${depts.map((d) => `<option value="${d.id}">${E2M.esc(d.name)}</option>`).join('')}</select></div>
          <div style="align-self:end"><button class="btn" type="submit" ${people.filter((p) => p.user_id !== E2M.me.user.id && p.security_role !== 'owner').length ? '' : 'disabled'}>Save access</button></div>
          <div class="alert" id="gerr" role="alert" style="grid-column:1/-1"></div>
        </form>
        <div class="row" style="justify-content:space-between;align-items:center;margin-top:1.25rem"><h3>Current explicit grants</h3><span class="small muted">${grants.length} grant${grants.length === 1 ? '' : 's'}</span></div>
        <ul class="list" id="grant-list">${grants.map((g) => `<li><span><strong>${E2M.esc(byName[g.user_id] || 'Former member')}</strong> · ${E2M.esc(E2M.label(g.permission_key))}</span>${E2M.badge(g.level)}<span class="small muted">${g.scope === 'department' ? 'Department' : 'Company'}</span></li>`).join('') || '<li class="muted">No explicit grants yet. Employee defaults are Tasks:view only.</li>'}</ul>
        <h3 style="margin-top:1.25rem">Reset access</h3>
        <p class="muted small">Reset removes every explicit grant for that person and restores their role defaults. For an Employee, that means Tasks:view only.</p>
        <div class="row" id="grant-resets" style="flex-wrap:wrap;gap:.5rem">${[...new Set(grants.map((g) => g.user_id))].filter((id) => byId[id] && byId[id].security_role !== 'owner').map((id) => `<button class="btn btn-soft btn-sm" type="button" data-reset="${id}">Reset ${E2M.esc(byName[id] || 'member')}</button>`).join('') || '<span class="small muted">No custom access to reset.</span>'}</div>`;

      const userSelect = panel.querySelector('#g-user');
      const scope = panel.querySelector('#g-scope');
      const scopeNote = panel.querySelector('#g-scope-note');
      const deptField = panel.querySelector('#g-dept-f');
      const selectedPerson = () => byId[userSelect.value] || null;
      const syncScope = () => {
        const person = selectedPerson();
        const employee = person && person.security_role === 'employee';
        const deptOption = scope.querySelector('option[value="department"]');
        if (deptOption) deptOption.disabled = !!employee;
        if (employee && scope.value === 'department') scope.value = 'workspace';
        deptField.hidden = scope.value !== 'department';
        scopeNote.textContent = employee
          ? 'Employee access is workspace-wide per module; task visibility remains limited to tasks assigned to this employee.'
          : 'Department grants apply only to the selected department.';
      };
      userSelect.addEventListener('change', syncScope);
      scope.addEventListener('change', syncScope);
      syncScope();

      panel.querySelector('#gf').addEventListener('submit', async (e) => {
        e.preventDefault();
        try {
          const person = selectedPerson();
          if (!person) throw new Error('Choose a person first.');
          if (person.security_role === 'employee' && scope.value !== 'workspace') throw new Error('Employee grants must use Whole company scope.');
          await E2M.post('/workspace/grants', { userId: userSelect.value, permission: panel.querySelector('#g-key').value, level: panel.querySelector('#g-lvl').value, scope: scope.value, departmentId: scope.value === 'department' ? panel.querySelector('#g-dept').value : null });
          E2M.toast('Access saved. The member may need to reload the app.');
          views.permissions();
        } catch (err) { E2M.showError(panel.querySelector('#gerr'), err.message); }
      });
      panel.querySelectorAll('[data-reset]').forEach((button) => button.addEventListener('click', async () => {
        const person = byId[button.dataset.reset];
        if (!person || !confirm(`Reset all explicit access for ${person.full_name}?`)) return;
        button.disabled = true;
        try {
          await E2M.post('/workspace/grants/reset', { userId: person.user_id });
          E2M.toast('Access reset to role defaults.');
          views.permissions();
        } catch (err) { button.disabled = false; E2M.toast(err.message, 'error'); }
      }));
    },
    async audit() {
      const rows = await E2M.get('/workspace/audit?limit=60');
      panel.innerHTML = `<h2>Audit log</h2><p class="muted small">Immutable record of sensitive actions. Entries cannot be edited or deleted.</p>
        <div class="table-wrap"><table><thead><tr><th scope="col">When</th><th scope="col">Who</th><th scope="col">Action</th><th scope="col">Target</th></tr></thead><tbody>
        ${rows.map((r) => `<tr><td class="small">${E2M.fmtTime(r.created_at)}</td><td>${E2M.esc(r.actor_name || 'System')}</td><td><code>${E2M.esc(r.event)}</code></td><td>${E2M.esc(r.target_name || '—')}</td></tr>`).join('') || '<tr><td colspan="4" class="muted">No entries yet.</td></tr>'}
        </tbody></table></div>`;
    },
    async ownership() {
      const people = await E2M.get('/workspace/people');
      panel.innerHTML = `<h2>Transfer ownership</h2><div class="alert alert-info show">Transferring ownership makes the selected person the owner. You become a delegated manager. This cannot be undone by you alone.</div>
        <form id="tr" novalidate><div class="field"><label for="tr-user">New owner</label><select id="tr-user">${people.filter((p) => p.user_id !== E2M.me.user.id).map((p) => `<option value="${p.user_id}">${E2M.esc(p.full_name)}</option>`).join('')}</select></div>
        <div class="field"><label for="tr-confirm">Type the company name <strong>${E2M.esc(workspaceName)}</strong> to confirm</label><input id="tr-confirm" autocomplete="off" /></div>
        <div class="alert" id="trerr" role="alert"></div><button class="btn btn-danger" type="submit">Transfer ownership</button></form>`;
      panel.querySelector('#tr').addEventListener('submit', async (e) => {
        e.preventDefault();
        try { await E2M.post('/workspace/transfer-ownership', { userId: panel.querySelector('#tr-user').value, confirm: panel.querySelector('#tr-confirm').value }); E2M.toast('Ownership transferred.'); location.reload(); }
        catch (err) { E2M.showError(panel.querySelector('#trerr'), err.message); }
      });
    },
  };

  let current = tabs[0][0];
  async function show(key, btn) {
    current = key;
    el.querySelectorAll('.tab').forEach((t) => { t.setAttribute('aria-selected', String(t === btn)); t.tabIndex = t === btn ? 0 : -1; });
    place(btn);
    panel.setAttribute('aria-labelledby', 'tab-' + key);
    panel.innerHTML = E2M.skeleton(3, 50);
    try { await views[key](); E2M.reveal(panel); E2M.hydrateAvatars(panel); }
    catch (err) { E2M.showError(panel, err.message); }
  }
  el.querySelectorAll('.tab').forEach((t) => t.addEventListener('click', () => show(t.dataset.tab, t)));
  el.querySelector('#tabs').addEventListener('keydown', (e) => {
    const list = [...el.querySelectorAll('.tab')];
    const i = list.indexOf(document.activeElement);
    if (i < 0) return;
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { const n = list[(i + (e.key === 'ArrowRight' ? 1 : -1) + list.length) % list.length]; n.focus(); show(n.dataset.tab, n); }
  });
  requestAnimationFrame(() => place(el.querySelector('.tab[aria-selected=true]')));
  window.addEventListener('resize', () => place(el.querySelector('.tab[aria-selected=true]')));
  await show(current, el.querySelector('.tab'));
};
