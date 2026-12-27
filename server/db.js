// Small helpers that run queries with the signed-in user's token (so RLS applies to every row).
const { rest, auth } = require('./supabase');

const db = {
  select: (req, path) => rest.get(req.session.token, path),
  rpc: (req, fn, args) => rest.rpc(req.session.token, fn, args),
  insert: (req, table, row, select) => rest.insert(req.session.token, table, row, select),
  patch: (req, path, body) => rest.update(req.session.token, path, body),
  del: (req, path) => rest.remove(req.session.token, path),
};

// Colleague display names for the signed-in user's workspace (no emails, no roles).
async function peopleMap(req) {
  const rows = await rest.rpc(req.session.token, 'workspace_people', { p_ws: req.workspaceId }).catch(() => []);
  return Object.fromEntries(rows.map((r) => [r.user_id, r]));
}

// Resolves the caller's single workspace and its permission map. Used by workspace-scoped routes.
async function loadContext(req) {
  const mine = await rest.rpc(req.session.token, 'my_workspace', {});
  if (!mine || !mine.workspace_id) return null;
  const [perms, deptResult] = await Promise.all([
    rest.rpc(req.session.token, 'my_permissions', { p_ws: mine.workspace_id }),
    rest.rpc(req.session.token, 'my_department_permissions', { p_ws: mine.workspace_id }).catch(() => ({})),
  ]);
  return { workspaceId: mine.workspace_id, me: mine, perms, deptPerms: deptResult || {} };
}

const LEVEL = { none: 0, view: 1, create: 2, edit: 3, manage: 4 };
const can = (ctx, key, level = 'view') => {
  if (!ctx || !ctx.me) return false;
  if (ctx.me.role === 'owner') return true;
  // Employees start with task_management:view, but an owner may explicitly grant
  // additional workspace modules. Department-level grants never expand employee access.
  const workspaceLevel = LEVEL[ctx.perms && ctx.perms[key]] ?? 0;
  if (ctx.me.role === 'employee') return workspaceLevel >= LEVEL[level];
  return Math.max(workspaceLevel, LEVEL[ctx.deptPerms && ctx.deptPerms[key]] ?? 0) >= LEVEL[level];
};

module.exports = { db, peopleMap, loadContext, can, LEVEL };
