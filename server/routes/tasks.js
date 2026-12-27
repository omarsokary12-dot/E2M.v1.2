const express = require('express');
const { rest, ApiError } = require('../supabase');
const { requireSession } = require('../session');
const { requireWorkspace, requirePerm, requireAnyPerm } = require('../middleware/workspace');
const { wrap } = require('../utils/async');
const { text, bad, isUuid, isRealDate, uuidList, optionalDate } = require('../validate');
const { peopleMap, can } = require('../db');
const { limitMiddleware, LIMITS } = require('../security/rate-limit');

const router = express.Router();
router.use(requireSession, requireWorkspace, requireAnyPerm(['task_management', 'task_approval', 'analytics', 'reports', 'dashboard'], 'view'));

const PRIORITIES = ['low', 'normal', 'high', 'urgent'];
const ACTIONS = ['start', 'progress', 'block', 'unblock', 'submit', 'approve', 'request_changes', 'complete', 'reassign'];
const TASK_COLS = 'id,workspace_id,created_by,department_id,title,description,priority,status,start_date,due_date,completed_at,created_at,updated_at';

async function assigneesFor(req, taskIds) {
  if (!taskIds.length) return {};
  const list = taskIds.join(',');
  const rows = await rest.get(req.session.token, `task_assignees?select=task_id,user_id,status,progress,blocker,feedback,started_at,submitted_at,decided_at&task_id=in.(${list})`);
  const people = await peopleMap(req);
  const byTask = {};
  for (const r of rows) {
    (byTask[r.task_id] = byTask[r.task_id] || []).push({ ...r, name: people[r.user_id] ? people[r.user_id].full_name : (r.user_id === req.session.user.id ? 'You' : 'Team member'), avatarPath: people[r.user_id] ? people[r.user_id].avatar_path : null });
  }
  return byTask;
}

router.get('/', wrap(async (req, res) => {
  const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 50, 1), 100);
  const offset = Math.min(Math.max(parseInt(req.query.offset, 10) || 0, 0), 100000);
  let q = `tasks?select=${TASK_COLS}&workspace_id=eq.${req.workspaceId}&order=created_at.desc&limit=${limit}&offset=${offset}`;
  if (req.query.status) {
    if (!['assigned', 'in_progress', 'blocked', 'submitted_for_review', 'changes_requested', 'approved', 'completed'].includes(req.query.status)) throw bad('Unknown status filter.');
    q += `&status=eq.${req.query.status}`;
  }
  if (req.query.priority) {
    if (!PRIORITIES.includes(req.query.priority)) throw bad('Unknown priority filter.');
    q += `&priority=eq.${req.query.priority}`;
  }
  const tasks = await rest.get(req.session.token, q);
  const map = await assigneesFor(req, tasks.map((t) => t.id));
  res.json({ tasks: tasks.map((t) => ({ ...t, assignees: map[t.id] || [] })), limit, offset });
}));

router.post('/', requireAnyPerm(['task_creation', 'task_management'], 'create'), wrap(async (req, res) => {
  const b = req.body || {};
  const title = text(b.title, { min: 1, max: 160, field: 'Title' });
  const description = b.description ? text(b.description, { max: 4000, field: 'Description' }) : '';
  const priority = b.priority || 'normal';
  if (!PRIORITIES.includes(priority)) throw bad('Choose a valid priority.');
  const start = optionalDate(b.startDate, 'Start date');
  const due = optionalDate(b.dueDate, 'Due date');
  if (start && due && due < start) throw bad('The due date cannot be before the start date.');
  const dept = b.departmentId || null;
  if (dept !== null && !isUuid(dept)) throw bad('Choose a valid department.');
  const assignees = uuidList(b.assigneeIds);
  const id = await rest.rpc(req.session.token, 'create_task', {
    p_ws: req.workspaceId, p_title: title, p_description: description, p_priority: priority,
    p_start: start, p_due: due, p_department: dept, p_assignees: assignees,
  });
  res.status(201).json({ id });
}));

router.get('/review-queue', requirePerm('task_approval', 'view'), wrap(async (req, res) => {
  const waiting = await rest.get(req.session.token, `task_assignees?select=task_id,user_id,submitted_at&status=eq.submitted_for_review&order=submitted_at.asc&limit=200`);
  if (!waiting.length) return res.json({ items: [] });
  const ids = [...new Set(waiting.map((w) => w.task_id))];
  const tasks = await rest.get(req.session.token, `tasks?select=id,title,priority,due_date&id=in.(${ids.join(',')})`);
  const byId = Object.fromEntries(tasks.map((t) => [t.id, t]));
  const people = await peopleMap(req);
  res.json({
    items: waiting.filter((w) => byId[w.task_id]).map((w) => ({
      taskId: w.task_id, title: byId[w.task_id].title, priority: byId[w.task_id].priority,
      dueDate: byId[w.task_id].due_date, assignee: people[w.user_id] ? people[w.user_id].full_name : 'Former member', submittedAt: w.submitted_at,
    })),
  });
}));

router.get('/:id', wrap(async (req, res, next) => {
  if (req.params.id === 'templates') return next();
  if (!isUuid(req.params.id)) throw bad('Invalid task.');
  const task = (await rest.get(req.session.token, `tasks?select=${TASK_COLS}&id=eq.${req.params.id}&workspace_id=eq.${req.workspaceId}`))[0];
  if (!task) throw new ApiError(404, 'That task could not be found.');
  const people = await peopleMap(req);
  const name = (id) => (people[id] ? people[id].full_name : 'Former member');
  const [assignees, comments, evidence, activity, handoffs] = await Promise.all([
    assigneesFor(req, [task.id]),
    rest.get(req.session.token, `task_comments?select=id,author_id,body,created_at&task_id=eq.${task.id}&order=created_at.asc&limit=200`),
    rest.get(req.session.token, `task_evidence?select=id,uploaded_by,kind,content,file_name,size_bytes,mime_type,created_at&task_id=eq.${task.id}&order=created_at.asc&limit=200`),
    rest.get(req.session.token, `task_activity?select=id,actor_id,event,meta,created_at&task_id=eq.${task.id}&order=created_at.asc&limit=300`),
    rest.get(req.session.token, `task_handoffs?select=from_user_id,to_user_id,reason,created_at&task_id=eq.${task.id}&order=created_at.asc`),
  ]);
  res.json({
    task: { ...task, creatorName: name(task.created_by), assignees: assignees[task.id] || [] },
    comments: comments.map((c) => ({ ...c, authorName: name(c.author_id) })),
    evidence: evidence.map((e) => ({ ...e, uploaderName: name(e.uploaded_by) })),
    activity: activity.map((a) => ({ ...a, actorName: a.actor_id ? name(a.actor_id) : 'System' })),
    handoffs: handoffs.map((h) => ({ ...h, fromName: name(h.from_user_id), toName: name(h.to_user_id) })),
  });
}));


// ---- Task checklists: task assignees/creators and editors can maintain their work breakdown. ----
router.get('/:id/checklist', wrap(async (req, res) => {
  if (!isUuid(req.params.id)) throw bad('Invalid task.');
  const items = await rest.get(req.session.token,
    `task_checklist_items?select=id,title,is_done,position,created_by,completed_by,completed_at,created_at&task_id=eq.${req.params.id}&order=position.asc,created_at.asc`);
  res.json({ items });
}));

router.post('/:id/checklist', requirePerm('task_management', 'view'), wrap(async (req, res) => {
  if (!isUuid(req.params.id)) throw bad('Invalid task.');
  const b = req.body || {};
  const title = text(b.title, { min: 1, max: 240, field: 'Checklist item' });
  const position = Number.isInteger(b.position) ? Math.max(0, Math.min(10000, b.position)) : 0;
  const rows = await rest.insert(req.session.token, 'task_checklist_items', {
    workspace_id: req.workspaceId, task_id: req.params.id, title, position, created_by: req.session.user.id,
  }, 'id,title,is_done,position,created_by,created_at');
  res.status(201).json(rows[0]);
}));

router.patch('/:id/checklist/:itemId', requirePerm('task_management', 'view'), wrap(async (req, res) => {
  if (!isUuid(req.params.id) || !isUuid(req.params.itemId)) throw bad('Invalid checklist item.');
  const b = req.body || {};
  const patch = {};
  if (b.title !== undefined) patch.title = text(b.title, { min: 1, max: 240, field: 'Checklist item' });
  if (b.done !== undefined) {
    if (typeof b.done !== 'boolean') throw bad('Choose a valid checklist state.');
    patch.is_done = b.done;
    patch.completed_by = b.done ? req.session.user.id : null;
    patch.completed_at = b.done ? new Date().toISOString() : null;
  }
  if (!Object.keys(patch).length) throw bad('Nothing to update.');
  patch.updated_at = new Date().toISOString();
  const rows = await rest.update(req.session.token,
    `task_checklist_items?id=eq.${req.params.itemId}&task_id=eq.${req.params.id}&workspace_id=eq.${req.workspaceId}`, patch);
  if (!rows.length) throw new ApiError(404, 'That checklist item could not be found or you cannot change it.');
  res.json(rows[0]);
}));

router.delete('/:id/checklist/:itemId', requirePerm('task_management', 'view'), wrap(async (req, res) => {
  if (!isUuid(req.params.id) || !isUuid(req.params.itemId)) throw bad('Invalid checklist item.');
  const rows = await rest.remove(req.session.token,
    `task_checklist_items?id=eq.${req.params.itemId}&task_id=eq.${req.params.id}&workspace_id=eq.${req.workspaceId}&select=id`);
  if (!rows.length) throw new ApiError(404, 'That checklist item could not be found or you cannot delete it.');
  res.json({ ok: true });
}));

// ---- Task time tracking: the database owns timer transitions and duration calculations. ----
router.get('/:id/time-entries', wrap(async (req, res) => {
  if (!isUuid(req.params.id)) throw bad('Invalid task.');
  const entries = await rest.get(req.session.token,
    `task_time_entries?select=id,user_id,started_at,ended_at,duration_seconds,note,created_at&task_id=eq.${req.params.id}&order=started_at.desc&limit=100`);
  const ownActive = entries.find((entry) => entry.user_id === req.session.user.id && !entry.ended_at) || null;
  const totalSeconds = entries.reduce((sum, entry) => sum + (Number(entry.duration_seconds) || 0), 0);
  let names = {};
  if ((can(req.ctx, 'team_management', 'view') || can(req.ctx, 'analytics', 'view')) && entries.length) {
    const people = await peopleMap(req);
    names = people;
  }
  res.json({
    entries: entries.map((entry) => ({ ...entry, personName: entry.user_id === req.session.user.id ? 'You' : (names[entry.user_id]?.full_name || 'Team member') })),
    active: ownActive ? { id: ownActive.id, started_at: ownActive.started_at } : null,
    totalSeconds,
  });
}));

router.post('/:id/time/start', requirePerm('task_management', 'view'), wrap(async (req, res) => {
  if (!isUuid(req.params.id)) throw bad('Invalid task.');
  const note = (req.body || {}).note ? text(req.body.note, { max: 500, field: 'Time note' }) : '';
  try {
    const result = await rest.rpc(req.session.token, 'start_task_timer', { p_task: req.params.id, p_note: note });
    res.status(201).json(result);
  } catch (err) {
    if (String(err.dbCode || '').toUpperCase() === '23505') throw new ApiError(409, 'You already have a running timer. Stop it before starting another.');
    throw err;
  }
}));

router.post('/:id/time/stop', requirePerm('task_management', 'view'), wrap(async (req, res) => {
  if (!isUuid(req.params.id) || !isUuid((req.body || {}).entryId)) throw bad('Invalid timer.');
  const result = await rest.rpc(req.session.token, 'stop_task_timer', { p_entry: req.body.entryId });
  if (!result || result.task_id !== req.params.id) throw new ApiError(404, 'That active timer could not be found.');
  res.json(result);
}));

router.post('/:id/time-entries', requirePerm('task_management', 'view'), wrap(async (req, res) => {
  if (!isUuid(req.params.id)) throw bad('Invalid task.');
  const b = req.body || {};
  const minutes = Number(b.minutes);
  if (!Number.isInteger(minutes) || minutes < 1 || minutes > 1440) throw bad('Enter a duration between 1 and 1440 minutes.');
  const note = b.note ? text(b.note, { max: 500, field: 'Time note' }) : '';
  const result = await rest.rpc(req.session.token, 'log_task_time', { p_task: req.params.id, p_minutes: minutes, p_note: note });
  res.status(201).json(result);
}));

router.patch('/:id', requirePerm('task_management', 'edit'), wrap(async (req, res) => {
  if (!isUuid(req.params.id)) throw bad('Invalid task.');
  const b = req.body || {};
  const body = {};
  if (b.title !== undefined) body.title = text(b.title, { min: 1, max: 160, field: 'Title' });
  if (b.description !== undefined) body.description = text(b.description || '', { max: 4000, field: 'Description' });
  if (b.priority !== undefined) {
    if (!PRIORITIES.includes(b.priority)) throw bad('Choose a valid priority.');
    body.priority = b.priority;
  }
  if (b.dueDate !== undefined) body.due_date = optionalDate(b.dueDate, 'Due date');
  if (b.startDate !== undefined) body.start_date = optionalDate(b.startDate, 'Start date');
  if (b.departmentId !== undefined) {
    if (b.departmentId !== null && !isUuid(b.departmentId)) throw bad('Choose a valid department.');
    body.department_id = b.departmentId;
  }
  if (!Object.keys(body).length) throw bad('Nothing to update.');
  const rows = await rest.update(req.session.token, `tasks?id=eq.${req.params.id}&workspace_id=eq.${req.workspaceId}`, body);
  if (!rows.length) throw new ApiError(404, 'That task could not be found or you cannot change it.');
  res.json(rows[0]);
}));

router.delete('/:id', requirePerm('task_management', 'manage'), wrap(async (req, res) => {
  if (!isUuid(req.params.id)) throw bad('Invalid task.');
  const rows = await rest.remove(req.session.token, `tasks?id=eq.${req.params.id}&workspace_id=eq.${req.workspaceId}&select=id`);
  if (!rows.length) throw new ApiError(403, 'You do not have permission to delete this task.');
  res.json({ ok: true });
}));

// Every workflow step is one atomic database function (state rules and permissions enforced there).
router.post('/:id/assignments/:userId/actions', wrap(async (req, res) => {
  if (!isUuid(req.params.id) || !isUuid(req.params.userId)) throw bad('Invalid task or person.');
  const action = (req.body || {}).action;
  if (!ACTIONS.includes(action)) throw bad('That action is not supported.');
  if (['approve', 'request_changes'].includes(action) && !can(req.ctx, 'task_approval', 'edit')) throw new ApiError(403, 'Task approval permission is required.');
  if (action === 'reassign' && !can(req.ctx, 'task_assignment', 'edit')) throw new ApiError(403, 'Task assignment permission is required.');
  if (!['approve', 'request_changes', 'reassign'].includes(action) && !can(req.ctx, 'task_management', 'view')) throw new ApiError(403, 'Task access is required.');
  const payload = {};
  const b = req.body || {};
  if (b.progress !== undefined) payload.progress = String(b.progress);
  if (b.reason !== undefined) payload.reason = String(b.reason).slice(0, 500);
  if (b.feedback !== undefined) payload.feedback = String(b.feedback).slice(0, 2000);
  if (b.newUser !== undefined) {
    if (!isUuid(b.newUser)) throw bad('Choose a valid person to reassign to.');
    payload.new_user = b.newUser;
  }
  const result = await rest.rpc(req.session.token, 'transition_assignment', { p_task: req.params.id, p_user: req.params.userId, p_action: action, p_payload: payload });
  res.json(result);
}));

router.post('/:id/comments', requireAnyPerm(['task_management', 'task_approval'], 'view'), limitMiddleware(LIMITS.message, (req) => req.session.user.id), wrap(async (req, res) => {
  if (!isUuid(req.params.id)) throw bad('Invalid task.');
  const body = text((req.body || {}).body, { min: 1, max: 2000, field: 'Comment' });
  const rows = await rest.insert(req.session.token, 'task_comments', {
    task_id: req.params.id, workspace_id: req.workspaceId, author_id: req.session.user.id, body,
  }, 'id,body,created_at');
  res.status(201).json(rows[0]);
}));

router.post('/:id/evidence', requirePerm('task_management', 'view'), wrap(async (req, res) => {
  if (!isUuid(req.params.id)) throw bad('Invalid task.');
  const b = req.body || {};
  if (!['note', 'link'].includes(b.kind)) throw bad('Evidence must be a note or a link.');
  let content = text(b.content, { min: 1, max: 2000, field: 'Evidence' });
  if (b.kind === 'link' && !/^https:\/\/[^\s<>"'\\]+$/i.test(content)) throw bad('Links must start with https://');
  const rows = await rest.insert(req.session.token, 'task_evidence', {
    task_id: req.params.id, workspace_id: req.workspaceId, uploaded_by: req.session.user.id, kind: b.kind, content,
  }, 'id,kind,content,created_at');
  res.status(201).json(rows[0]);
}));

// ---- Task templates ----
router.get('/templates', requirePerm('task_creation', 'view'), wrap(async (req, res) => {
  res.json(await rest.get(req.session.token, `task_templates?select=id,name,title,description,priority&workspace_id=eq.${req.workspaceId}&order=name.asc`));
}));

router.post('/templates', requireAnyPerm(['task_creation', 'task_management'], 'create'), wrap(async (req, res) => {
  const b = req.body || {};
  const name = text(b.name, { min: 1, max: 80, field: 'Template name' });
  const title = text(b.title, { min: 1, max: 160, field: 'Title' });
  const description = b.description ? text(b.description, { max: 4000, field: 'Description' }) : '';
  const priority = b.priority || 'normal';
  if (!PRIORITIES.includes(priority)) throw bad('Choose a valid priority.');
  const rows = await rest.insert(req.session.token, 'task_templates', {
    workspace_id: req.workspaceId, name, title, description, priority, created_by: req.session.user.id,
  }, 'id,name,title,description,priority');
  res.status(201).json(rows[0]);
}));

router.delete('/templates/:id', requireAnyPerm(['task_creation', 'task_management'], 'manage'), wrap(async (req, res) => {
  if (!isUuid(req.params.id)) throw bad('Invalid template.');
  const rows = await rest.remove(req.session.token, `task_templates?id=eq.${req.params.id}&workspace_id=eq.${req.workspaceId}&select=id`);
  if (!rows.length) throw new ApiError(403, 'You do not have permission to delete this template.');
  res.json({ ok: true });
}));

// ---- Evidence files (stored privately; download links are short-lived signed URLs) ----
const crypto = require('crypto');
const { storage } = require('../supabase');
const { parseEvidence, safeFileName } = require('../avatar');

router.post('/:id/evidence/file', requirePerm('task_management', 'view'), limitMiddleware(LIMITS.upload, (req) => req.session.user.id), wrap(async (req, res) => {
  if (!isUuid(req.params.id)) throw bad('Invalid task.');
  const b = req.body || {};
  const file = parseEvidence(b.dataUrl);
  const name = safeFileName(b.fileName);
  const allowed = await rest.rpc(req.session.token, 'can_upload_task_evidence', { p_task: req.params.id });
  if (!allowed) throw new ApiError(403, 'You do not have permission to add evidence to this task.');
  const path = `${req.params.id}/${crypto.randomBytes(10).toString('hex')}.${file.ext}`;
  await storage.upload(null, 'task-evidence', path, file.bytes, file.mime, true);
  try {
    const rows = await rest.insert(req.session.token, 'task_evidence', {
      task_id: req.params.id, workspace_id: req.workspaceId, uploaded_by: req.session.user.id,
      kind: 'file', storage_path: path, file_name: name, mime_type: file.mime, size_bytes: file.bytes.length,
    }, 'id,kind,file_name,mime_type,size_bytes,created_at');
    res.status(201).json(rows[0]);
  } catch (err) {
    // Not allowed to attach here (or the row failed): do not leave an orphaned file behind.
    await storage.remove(null, 'task-evidence', [path], true).catch(() => {});
    throw err;
  }
}));

router.get('/:id/evidence/:evidenceId/url', wrap(async (req, res) => {
  if (!isUuid(req.params.id) || !isUuid(req.params.evidenceId)) throw bad('Invalid evidence.');
  const row = (await rest.get(req.session.token, `task_evidence?select=storage_path,file_name&id=eq.${req.params.evidenceId}&task_id=eq.${req.params.id}&kind=eq.file`))[0];
  if (!row) throw new ApiError(404, 'That file could not be found.');
  const url = await storage.signedUrl(req.session.token, 'task-evidence', row.storage_path, 300);
  if (!url) throw new ApiError(404, 'That file could not be found.');
  res.json({ url, fileName: row.file_name, expiresIn: 300 });
}));

// ---- Dependencies: this task cannot start until these are completed (enforced in the database) ----
router.get('/:id/dependencies', wrap(async (req, res) => {
  if (!isUuid(req.params.id)) throw bad('Invalid task.');
  const deps = await rest.get(req.session.token, `task_dependencies?select=depends_on_id&task_id=eq.${req.params.id}`);
  if (!deps.length) return res.json({ items: [] });
  const ids = deps.map((d) => d.depends_on_id).join(',');
  const tasks = await rest.get(req.session.token, `tasks?select=id,title,status&id=in.(${ids})`);
  res.json({ items: tasks.map((t) => ({ id: t.id, title: t.title, status: t.status, done: t.status === 'completed' })) });
}));

router.post('/:id/dependencies', requirePerm('task_management', 'edit'), wrap(async (req, res) => {
  if (!isUuid(req.params.id) || !isUuid((req.body || {}).dependsOnId)) throw bad('Choose a task to depend on.');
  if (req.body.dependsOnId === req.params.id) throw bad('A task cannot depend on itself.');
  const rows = await rest.insert(req.session.token, 'task_dependencies', {
    task_id: req.params.id, depends_on_id: req.body.dependsOnId, workspace_id: req.workspaceId,
  }, 'task_id,depends_on_id');
  res.status(201).json(rows[0]);
}));

router.delete('/:id/dependencies/:dependsOnId', requirePerm('task_management', 'edit'), wrap(async (req, res) => {
  if (!isUuid(req.params.id) || !isUuid(req.params.dependsOnId)) throw bad('Invalid dependency.');
  const rows = await rest.remove(req.session.token, `task_dependencies?task_id=eq.${req.params.id}&depends_on_id=eq.${req.params.dependsOnId}&select=task_id`);
  if (!rows.length) throw new ApiError(404, 'That dependency could not be found.');
  res.json({ ok: true });
}));

module.exports = router;
