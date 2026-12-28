const ACTIONS_BY_STATUS = {
  assigned: [['start', 'Start work', 'btn-teal']],
  changes_requested: [['start', 'Start revising', 'btn-teal']],
  in_progress: [['block', 'Report blocker', 'btn-ghost'], ['submit', 'Submit for review', '']],
  blocked: [['unblock', 'Resume work', 'btn-teal']],
  submitted_for_review: [],
  approved: [],
  completed: [],
};
const TIMELINE = {
  'task.created': 'created the task', 'assignment.start': 'started work', 'assignment.progress': 'updated progress',
  'assignment.block': 'reported a blocker', 'assignment.unblock': 'resumed work', 'assignment.submit': 'submitted for review',
  'assignment.approve': 'approved the work', 'assignment.request_changes': 'requested changes', 'assignment.complete': 'marked it complete',
  'assignment.reassigned': 'reassigned the task', 'comment.added': 'commented', 'evidence.added': 'added evidence',
};

let taskPageRoot = null;
window.E2MPages = window.E2MPages || {};
window.E2MPages['task'] = async function () {
  const s = await E2M.shell('tasks', { title: 'Task', routeId: 'task:' + (new URLSearchParams(location.search).get('id') || 'missing'), breadcrumbs: [{ label: 'Tasks', href: E2M.pageUrl('/tasks.html') }, { label: 'Task' }] });
  if (!s) return;
  const el = s.page;
  taskPageRoot = el;
  const id = new URLSearchParams(location.search).get('id');
  if (!id) { el.innerHTML = E2M.empty('Task not found', 'Open a task from your list.', '<a class="btn" href="' + E2M.pageUrl('/tasks.html') + '">Back to tasks</a>'); return; }
  el.innerHTML = `<div class="skeleton" style="height:120px;margin-bottom:16px"></div>${E2M.skeleton(3, 70)}`;
  await render(id);
};

async function render(id) {
  const shell = window.__E2M_ACTIVE_SHELL;
  const el = shell && shell.pageViews && shell.pageViews.get('task:' + id) || taskPageRoot;
  let d;
  try { d = await E2M.get('/tasks/' + id); }
  catch (err) { el.innerHTML = E2M.empty('This task is not available', err.status === 404 ? 'It may not exist, or you do not have access to it.' : err.message, '<a class="btn" href="' + E2M.pageUrl('/tasks.html') + '">Back to tasks</a>'); return; }
  const t = d.task;
  try { d.dependencies = (await E2M.get('/tasks/' + id + '/dependencies')).items; } catch { d.dependencies = []; }
  try { d.checklist = (await E2M.get('/tasks/' + id + '/checklist')).items || []; } catch { d.checklist = []; }
  try { d.timeEntries = await E2M.get('/tasks/' + id + '/time-entries'); } catch { d.timeEntries = { entries: [], active: null, totalSeconds: 0 }; }
  const me = E2M.me.user.id;
  const myA = t.assignees.find((a) => a.user_id === me);
  const reviewer = E2M.me.role === 'owner' || E2M.lvl(E2M.perms, 'task_approval') >= 3 || (E2M.me.isLeader && E2M.me.departmentId && E2M.me.departmentId === t.department_id);
  const canAssign = E2M.can('task_assignment', 'edit') || E2M.can('task_management', 'edit');
  const canManageWork = !!myA || canAssign || t.created_by === me;
  const avg = t.assignees.length ? Math.round(t.assignees.reduce((n, a) => n + a.progress, 0) / t.assignees.length) : 0;

  el.innerHTML = `
    <header class="page-head reveal"><div style="max-width:760px"><div class="row" style="gap:.5rem">${E2M.badge(t.status)}<span class="badge b-${t.priority}">${E2M.esc(E2M.label(t.priority))}</span></div>
      <h1 style="margin-top:.5rem">${E2M.esc(t.title)}</h1><p class="muted">Created by ${E2M.esc(t.creatorName)} · ${E2M.fmtDate(t.created_at)}${t.due_date ? ' · Due ' + E2M.fmtDate(t.due_date) : ''}</p></div>
      <div class="row">${canAssign ? '<button class="btn btn-ghost" type="button" id="reassign">Reassign</button>' : ''}</div></header>
    <div class="grid g-main">
      <div class="stack">
        <section class="card reveal"><h2 style="margin-bottom:.5rem">Instructions</h2><p style="white-space:pre-wrap">${E2M.esc(t.description || 'No instructions were added.')}</p>
          <div style="margin-top:1rem"><div class="small muted" style="margin-bottom:.35rem">Overall progress · ${avg}%</div><div class="progress"><span style="width:${avg}%"></span></div></div></section>
        <section class="card reveal task-tools-card" aria-labelledby="check-h"><div class="card-head"><div><h2 id="check-h">Checklist</h2><p class="small muted">Break this task into clear, trackable steps.</p></div><span class="badge">${d.checklist.filter((item) => item.is_done).length}/${d.checklist.length}</span></div>
          ${d.checklist.length ? `<ul class="task-checklist">${d.checklist.map((item) => `<li class="task-checklist__item"><label><input type="checkbox" data-check-toggle="${item.id}" ${item.is_done ? 'checked' : ''} ${canManageWork ? '' : 'disabled'}><span class="${item.is_done ? 'is-done' : ''}">${E2M.esc(item.title)}</span></label>${canManageWork ? `<button class="btn btn-ghost btn-sm" type="button" data-check-remove="${item.id}" aria-label="Remove checklist item">×</button>` : ''}</li>`).join('')}</ul>` : '<p class="muted small">No checklist items yet.</p>'}
          ${canManageWork ? `<form id="check-form" class="task-checklist__form" novalidate><label class="sr-only" for="check-title">New checklist item</label><input id="check-title" maxlength="240" placeholder="Add a step…" required><button class="btn btn-soft btn-sm" type="submit">Add step</button><div class="alert" id="check-err" role="alert"></div></form>` : ''}
        </section>
        <section class="card reveal" aria-labelledby="as-h"><div class="card-head"><h2 id="as-h">Assignees</h2><span class="small muted">${t.assignees.length} assigned · completion rule applies to all</span></div>
          ${t.assignees.length ? `<ul class="list">${t.assignees.map((a) => assigneeRow(a, me, reviewer, t)).join('')}</ul>` : '<p class="muted small">No one is assigned yet.</p>'}
        </section>
        <section class="card reveal" aria-labelledby="ev-h"><h2 id="ev-h" style="margin-bottom:.75rem">Evidence</h2>
          ${d.evidence.length ? `<ul class="list">${d.evidence.map((e) => `<li><div><span class="badge">${E2M.esc(E2M.label(e.kind))}</span> ${e.kind === 'link' ? `<a href="${E2M.esc(e.content)}" target="_blank" rel="noopener noreferrer">${E2M.esc(e.content)}</a>` : e.kind === 'file' ? `<strong>${E2M.esc(e.file_name)}</strong> <span class="small muted">(${Math.round((e.size_bytes || 0) / 1024)} KB)</span> <button class="btn btn-ghost btn-sm" type="button" data-dl="${e.id}">Open file</button>` : `<span style="white-space:pre-wrap">${E2M.esc(e.content)}</span>`}<div class="small muted">${E2M.esc(e.uploaderName)} · ${E2M.relTime(e.created_at)}</div></div></li>`).join('')}</ul>` : '<p class="muted small">No evidence yet.</p>'}
          ${myA || canAssign ? `<form id="file-form" class="grid" style="margin-top:1rem;gap:.5rem" novalidate><label class="label" for="ev-file">Attach a file (PDF, JPG, PNG or WebP, up to 5 MB)</label><input id="ev-file" type="file" accept="application/pdf,image/jpeg,image/png,image/webp" /><div class="alert" id="file-err" role="alert"></div><div><button class="btn btn-soft btn-sm" type="submit">Upload file</button></div></form>` : ''}
          ${myA || canAssign ? `<form id="ev-form" class="grid" style="margin-top:1rem;gap:.5rem" novalidate><div class="grid g-2"><div class="field" style="margin:0"><label for="ev-kind">Type</label><select id="ev-kind"><option value="note">Note</option><option value="link">Link (https)</option></select></div><div class="field" style="margin:0"><label for="ev-text">Details</label><input id="ev-text" type="text" maxlength="2000" placeholder="What did you do, or where is the proof?" /></div></div><div class="alert" id="ev-err" role="alert"></div><div><button class="btn btn-soft btn-sm" type="submit">Add evidence</button></div></form>` : ''}
        </section>
        <section class="card reveal" aria-labelledby="dep-h"><div class="card-head"><h2 id="dep-h">Depends on</h2><span class="small muted">Cannot start until these are complete</span></div>
          ${d.dependencies.length ? `<ul class="list">${d.dependencies.map((x) => `<li><a href="${E2M.pageUrl('/task.html')}?id=${x.id}">${E2M.esc(x.title)}</a><div class="row">${E2M.badge(x.status)}${canAssign ? `<button class="btn btn-ghost btn-sm" type="button" data-undep="${x.id}">Remove</button>` : ''}</div></li>`).join('')}</ul>` : '<p class="muted small">No dependencies.</p>'}
          ${canAssign ? '<form id="dep-form" class="row" style="margin-top:.75rem" novalidate><label class="sr-only" for="dep-pick">Task this depends on</label><select id="dep-pick" style="max-width:340px"><option value="">Choose a task…</option></select><button class="btn btn-soft btn-sm" type="submit">Add dependency</button><div class="alert" id="dep-err" role="alert" style="width:100%"></div></form>' : ''}
        </section>
        <section class="card reveal" aria-labelledby="cm-h"><h2 id="cm-h" style="margin-bottom:.75rem">Discussion</h2>
          <ul class="list" id="comments">${d.comments.map((c) => `<li style="display:block"><div class="row" style="justify-content:space-between"><strong>${E2M.esc(c.authorName)}</strong><span class="small muted">${E2M.relTime(c.created_at)}</span></div><p style="margin:.3rem 0 0;white-space:pre-wrap">${E2M.esc(c.body)}</p></li>`).join('') || '<li class="muted small" style="display:block">No comments yet.</li>'}</ul>
          <form id="cm-form" style="margin-top:.75rem" novalidate><label class="sr-only" for="cm-body">Comment</label><textarea id="cm-body" maxlength="2000" placeholder="Write an update…"></textarea><div class="alert" id="cm-err" role="alert"></div><button class="btn btn-soft btn-sm" type="submit">Post comment</button></form>
        </section>
      </div>
      <aside class="stack">
        <section class="card reveal task-tools-card" aria-labelledby="time-h"><div class="card-head"><div><h2 id="time-h">Time tracking</h2><p class="small muted">Record time spent on this task.</p></div><span class="badge">${formatTracked(d.timeEntries.totalSeconds)}</span></div>
          ${canManageWork ? `<div class="task-time-actions">${d.timeEntries.active ? `<button class="btn btn-danger btn-sm" type="button" id="time-stop" data-entry="${d.timeEntries.active.id}">Stop timer</button><span class="small muted">Timer started ${E2M.relTime(d.timeEntries.active.started_at)}</span>` : `<button class="btn btn-primary btn-sm" type="button" id="time-start">Start timer</button><span class="small muted">Only one active timer per person.</span>`}</div>
          <form id="time-log-form" class="task-time-log" novalidate><div class="field"><label for="time-minutes">Manual time (minutes)</label><input id="time-minutes" type="number" min="1" max="1440" step="1" placeholder="e.g. 45"></div><div class="field"><label for="time-note">Note (optional)</label><input id="time-note" maxlength="500" placeholder="What did you work on?"></div><div class="alert" id="time-err" role="alert"></div><button class="btn btn-soft btn-sm" type="submit">Add time</button></form>` : '<p class="muted small">Time tracking is available to task assignees and task editors.</p>'}
          ${d.timeEntries.entries.length ? `<ul class="task-time-list">${d.timeEntries.entries.slice(0,8).map((entry) => `<li><div><strong>${E2M.esc(entry.personName || 'Team member')}</strong><div class="small muted">${E2M.fmtTime(entry.started_at)}${entry.note ? ' · ' + E2M.esc(entry.note) : ''}</div></div><span class="small">${entry.ended_at ? formatTracked(entry.duration_seconds) : 'Running'}</span></li>`).join('')}</ul>` : '<p class="small muted" style="margin-top:.75rem">No time has been recorded yet.</p>'}
        </section>
        <section class="card reveal" aria-labelledby="tl-h"><h2 id="tl-h" style="margin-bottom:.75rem">Timeline</h2>
          <ol style="list-style:none;padding:0;margin:0;display:grid;gap:.75rem">${timeline(d).map((x) => `<li style="display:flex;gap:.6rem"><span class="avatar-sm avatar av-${E2M.hueOf(x.who)}" style="width:10px;height:10px;margin-top:.45rem;flex-shrink:0;padding:0"></span><div><div class="small"><strong>${E2M.esc(x.who)}</strong> ${E2M.esc(x.text)}</div><div class="small muted">${E2M.fmtTime(x.at)}</div></div></li>`).join('') || '<li class="muted small">No activity yet.</li>'}</ol>
        </section>
        ${d.handoffs.length ? `<section class="card reveal"><h2 style="margin-bottom:.75rem">Handoffs</h2><ul class="list">${d.handoffs.map((h) => `<li><div><strong>${E2M.esc(h.fromName)}</strong> → <strong>${E2M.esc(h.toName)}</strong><div class="small muted">${E2M.esc(h.reason)}</div></div><span class="small muted">${E2M.fmtDate(h.created_at)}</span></li>`).join('')}</ul></section>` : ''}
      </aside>
    </div>`;
  E2M.reveal(el);
  E2M.hydrateAvatars(el);

  el.querySelector('#check-form')?.addEventListener('submit', async (event) => {
    event.preventDefault();
    const input = el.querySelector('#check-title');
    const title = input.value.trim();
    if (!title) return E2M.showError(el.querySelector('#check-err'), 'Enter a checklist step.');
    try { await E2M.post(`/tasks/${id}/checklist`, { title }); E2M.toast('Checklist step added.'); render(id); }
    catch (err) { E2M.showError(el.querySelector('#check-err'), err.message); }
  });
  el.querySelectorAll('[data-check-toggle]').forEach((input) => input.addEventListener('change', async () => {
    try { await E2M.patch(`/tasks/${id}/checklist/${input.dataset.checkToggle}`, { done: input.checked }); render(id); }
    catch (err) { input.checked = !input.checked; E2M.toast(err.message, 'error'); }
  }));
  el.querySelectorAll('[data-check-remove]').forEach((button) => button.addEventListener('click', async () => {
    try { await E2M.del(`/tasks/${id}/checklist/${button.dataset.checkRemove}`); render(id); }
    catch (err) { E2M.toast(err.message, 'error'); }
  }));
  el.querySelector('#time-start')?.addEventListener('click', async (event) => {
    E2M.busy(event.currentTarget, true);
    try { await E2M.post(`/tasks/${id}/time/start`, {}); E2M.toast('Timer started.'); render(id); }
    catch (err) { E2M.toast(err.message, 'error'); E2M.busy(event.currentTarget, false); }
  });
  el.querySelector('#time-stop')?.addEventListener('click', async (event) => {
    E2M.busy(event.currentTarget, true);
    try { await E2M.post(`/tasks/${id}/time/stop`, { entryId: event.currentTarget.dataset.entry }); E2M.toast('Time saved.'); render(id); }
    catch (err) { E2M.toast(err.message, 'error'); E2M.busy(event.currentTarget, false); }
  });
  el.querySelector('#time-log-form')?.addEventListener('submit', async (event) => {
    event.preventDefault();
    const minutes = Number(el.querySelector('#time-minutes').value);
    const note = el.querySelector('#time-note').value.trim();
    try { await E2M.post(`/tasks/${id}/time-entries`, { minutes, note }); E2M.toast('Time entry saved.'); render(id); }
    catch (err) { E2M.showError(el.querySelector('#time-err'), err.message); }
  });

  el.querySelectorAll('[data-act]').forEach((b) => b.addEventListener('click', () => act(id, b.dataset.user, b.dataset.act, b)));
  el.querySelectorAll('[data-review]').forEach((b) => b.addEventListener('click', () => reviewDialog(id, b.dataset.user, b.dataset.review)));
  el.querySelector('#reassign')?.addEventListener('click', () => reassignDialog(id, t));
  el.querySelector('#cm-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const body = el.querySelector('#cm-body').value.trim();
    if (!body) return E2M.showError(el.querySelector('#cm-err'), 'Write a comment first.');
    try { await E2M.post(`/tasks/${id}/comments`, { body }); E2M.toast('Comment posted.'); render(id); }
    catch (err) { E2M.showError(el.querySelector('#cm-err'), err.message); }
  });
  el.querySelectorAll('[data-dl]').forEach((b) => b.addEventListener('click', async () => {
    E2M.busy(b, true);
    try { const r = await E2M.get(`/tasks/${id}/evidence/${b.dataset.dl}/url`); window.open(r.url, '_blank', 'noopener,noreferrer'); }
    catch (err) { E2M.toast(err.message, 'error'); }
    finally { E2M.busy(b, false); }
  }));
  el.querySelector('#file-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const input = el.querySelector('#ev-file');
    const f = input.files[0];
    const err = el.querySelector('#file-err');
    E2M.hideAlert(err);
    if (!f) return E2M.showError(err, 'Choose a file first.');
    if (f.size > 5 * 1024 * 1024) return E2M.showError(err, 'Files must be 5 MB or smaller.');
    const dataUrl = await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(f); });
    const btn = e.submitter; E2M.busy(btn, true);
    try { await E2M.post(`/tasks/${id}/evidence/file`, { dataUrl, fileName: f.name }); E2M.toast('File attached.'); render(id); }
    catch (ex) { E2M.showError(err, ex.message); E2M.busy(btn, false); }
  });
  el.querySelectorAll('[data-undep]').forEach((b) => b.addEventListener('click', async () => {
    try { await E2M.del(`/tasks/${id}/dependencies/${b.dataset.undep}`); E2M.toast('Dependency removed.'); render(id); }
    catch (err) { E2M.toast(err.message, 'error'); }
  }));
  if (canAssign) {
    const pick = el.querySelector('#dep-pick');
    E2M.get('/tasks?limit=100').then((r) => { for (const x of r.tasks) if (x.id !== id) pick.insertAdjacentHTML('beforeend', `<option value="${E2M.esc(x.id)}">${E2M.esc(x.title)}</option>`); }).catch(() => {});
    el.querySelector('#dep-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!pick.value) return E2M.showError(el.querySelector('#dep-err'), 'Choose a task first.');
      try { await E2M.post(`/tasks/${id}/dependencies`, { dependsOnId: pick.value }); E2M.toast('Dependency added.'); render(id); }
      catch (err) { E2M.showError(el.querySelector('#dep-err'), err.message); }
    });
  }
  el.querySelector('#ev-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    try { await E2M.post(`/tasks/${id}/evidence`, { kind: el.querySelector('#ev-kind').value, content: el.querySelector('#ev-text').value.trim() }); E2M.toast('Evidence added.'); render(id); }
    catch (err) { E2M.showError(el.querySelector('#ev-err'), err.message); }
  });
}


function formatTracked(seconds) {
  const total = Math.max(0, Number(seconds) || 0);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  return hours ? `${hours}h ${minutes}m` : `${minutes}m`;
}

function assigneeRow(a, me, reviewer, t) {
  const mine = a.user_id === me;
  const actions = (mine ? (ACTIONS_BY_STATUS[a.status] || []) : []).map(([k, label, cls]) => `<button class="btn btn-sm ${cls || 'btn-soft'}" type="button" data-act="${k}" data-user="${a.user_id}">${label}</button>`).join('');
  const reviewBtns = reviewer && a.status === 'submitted_for_review' && !mine
    ? `<button class="btn btn-sm btn-teal" type="button" data-review="approve" data-user="${a.user_id}">Approve</button><button class="btn btn-sm btn-danger" type="button" data-review="changes" data-user="${a.user_id}">Request changes</button>`
    : (reviewer && a.status === 'approved' && !mine ? `<button class="btn btn-sm btn-teal" type="button" data-act="complete" data-user="${a.user_id}">Mark complete</button>` : '');
  return `<li style="display:block">
    <div class="row" style="justify-content:space-between">
      <div class="person"><span class="avatar av-${E2M.hueOf(a.user_id)}">${a.avatarPath ? `<img alt="" data-avatar="${a.user_id}" src="data:image/gif;base64,R0lGODlhAQABAAAAACw=" />` : E2M.esc(E2M.initials(a.name))}</span><div class="person-meta"><strong>${E2M.esc(a.name)}${mine ? ' <span class="small muted">(you)</span>' : ''}</strong><span class="small muted">${a.submitted_at ? 'Submitted ' + E2M.relTime(a.submitted_at) : a.started_at ? 'Started ' + E2M.relTime(a.started_at) : 'Not started'}</span></div></div>
      <div class="row" style="gap:.5rem">${E2M.badge(a.status)}</div>
    </div>
    <div class="progress" style="margin:.6rem 0 .4rem"><span style="width:${a.progress}%"></span></div>
    ${a.blocker ? `<div class="alert alert-info show" style="margin:.4rem 0">Blocker: ${E2M.esc(a.blocker)}</div>` : ''}
    ${a.feedback ? `<div class="alert alert-info show" style="margin:.4rem 0">Feedback: ${E2M.esc(a.feedback)}</div>` : ''}
    <div class="row" style="margin-top:.5rem">${actions}${reviewBtns}</div>
    <div class="alert" id="err-${a.user_id}" role="alert"></div>
  </li>`;
}

function timeline(d) {
  return d.activity.map((a) => {
    const txt = TIMELINE[a.event] || a.event.replace(/[._]/g, ' ');
    const extra = a.event === 'assignment.reassigned' && a.meta.reason ? ` — ${a.meta.reason}` : '';
    return { who: a.actorName, text: txt + extra, at: a.created_at };
  }).reverse();
}

async function act(id, user, action, btn) {
  const errEl = document.getElementById('err-' + user);
  const payload = {};
  if (action === 'block') {
    const reason = prompt('What is blocking this work? (up to 500 characters)');
    if (!reason || !reason.trim()) return;
    payload.reason = reason.trim();
  }
  E2M.busy(btn, true);
  try {
    await E2M.post(`/tasks/${id}/assignments/${user}/actions`, { action, ...payload });
    E2M.toast('Updated.');
    render(id);
  } catch (err) {
    if (errEl) E2M.showError(errEl, err.message);
    E2M.busy(btn, false);
  }
}

function reviewDialog(id, user, kind) {
  const approve = kind === 'approve';
  E2M.modal(approve ? 'Approve this work' : 'Request changes', `
    <form id="rf" novalidate>
      <div class="field"><label for="rfb">${approve ? 'Feedback (optional)' : 'What needs to change?'}</label><textarea id="rfb" maxlength="2000" ${approve ? '' : 'required'}></textarea></div>
      <div class="alert" id="rerr" role="alert"></div>
      <div class="row" style="justify-content:flex-end"><button class="btn btn-ghost" type="button" data-close>Cancel</button><button class="btn ${approve ? 'btn-teal' : 'btn-danger'}" type="submit" id="rsave">${approve ? 'Approve' : 'Send back'}</button></div>
    </form>`, {
    onOpen(body, close) {
      body.querySelector('#rf').addEventListener('submit', async (e) => {
        e.preventDefault();
        const feedback = body.querySelector('#rfb').value.trim();
        if (!approve && !feedback) return E2M.showError(body.querySelector('#rerr'), 'Explain what needs to change.');
        const btn = body.querySelector('#rsave'); E2M.busy(btn, true);
        try {
          await E2M.post(`/tasks/${id}/assignments/${user}/actions`, { action: approve ? 'approve' : 'request_changes', feedback });
          close(); E2M.toast(approve ? 'Approved.' : 'Changes requested.'); render(id);
        } catch (err) { E2M.showError(body.querySelector('#rerr'), err.message); E2M.busy(btn, false); }
      });
    },
  });
}

async function reassignDialog(id, t) {
  const people = await E2M.get('/workspace/people');
  const current = t.assignees.map((a) => a.user_id);
  const options = people.filter((p) => !current.includes(p.user_id));
  E2M.modal('Reassign work', `
    <form id="ra" novalidate>
      <div class="field"><label for="ra-from">Current assignee</label><select id="ra-from">${t.assignees.map((a) => `<option value="${a.user_id}">${E2M.esc(a.name)}</option>`).join('')}</select></div>
      <div class="field"><label for="ra-to">New assignee</label><select id="ra-to">${options.map((p) => `<option value="${p.user_id}">${E2M.esc(p.full_name)}</option>`).join('') || '<option value="">No one available</option>'}</select></div>
      <div class="field"><label for="ra-why">Reason (recorded in the timeline)</label><textarea id="ra-why" maxlength="500" required></textarea></div>
      <div class="alert" id="raerr" role="alert"></div>
      <div class="row" style="justify-content:flex-end"><button class="btn btn-ghost" type="button" data-close>Cancel</button><button class="btn" type="submit">Reassign</button></div>
    </form>`, {
    onOpen(body, close) {
      body.querySelector('#ra').addEventListener('submit', async (e) => {
        e.preventDefault();
        try {
          await E2M.post(`/tasks/${id}/assignments/${body.querySelector('#ra-from').value}/actions`, { action: 'reassign', newUser: body.querySelector('#ra-to').value, reason: body.querySelector('#ra-why').value.trim() });
          close(); E2M.toast('Task reassigned.'); render(id);
        } catch (err) { E2M.showError(body.querySelector('#raerr'), err.message); }
      });
    },
  });
}
