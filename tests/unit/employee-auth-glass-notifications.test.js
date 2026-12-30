'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..', '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');
const { can } = require('../../server/db');

const modules = [
  'dashboard', 'team_management', 'employee_profiles', 'task_creation', 'task_assignment',
  'task_approval', 'messages', 'reports', 'analytics', 'departments', 'organization',
  'notifications', 'settings', 'invitation_codes', 'permission_management', 'audit_log',
];

test('EMP-01 employee defaults to Tasks:view and can open only explicitly granted workspace modules', () => {
  const baseline = { me: { role: 'employee' }, perms: { task_management: 'view' }, deptPerms: Object.fromEntries(modules.map((key) => [key, 'manage'])) };
  assert.equal(can(baseline, 'task_management', 'view'), true);
  assert.equal(can(baseline, 'task_management', 'create'), false);
  for (const key of modules) assert.equal(can(baseline, key, 'view'), false, `${key} must be denied by default`);

  const granted = { me: { role: 'employee' }, perms: { task_management: 'view', reports: 'view' }, deptPerms: Object.fromEntries(modules.map((key) => [key, 'manage'])) };
  assert.equal(can(granted, 'task_management', 'view'), true, 'Tasks:view remains the baseline');
  assert.equal(can(granted, 'reports', 'view'), true, 'an explicit workspace grant opens its module');
  assert.equal(can(granted, 'analytics', 'view'), false, 'an explicit grant does not open sibling modules');

  const taskDisabled = { me: { role: 'employee' }, perms: { task_management: 'none', reports: 'view' }, deptPerms: {} };
  assert.equal(can(taskDisabled, 'task_management', 'view'), false, 'an explicit none grant can revoke Tasks');
  assert.equal(can(taskDisabled, 'reports', 'view'), true);
});

test('EMP-02 non-employee access keeps the normal workspace and department permission calculation', () => {
  const ctx = { me: { role: 'manager' }, perms: { task_management: 'view' }, deptPerms: { reports: 'edit' } };
  assert.equal(can(ctx, 'task_management', 'view'), true);
  assert.equal(can(ctx, 'task_management', 'edit'), false);
  assert.equal(can(ctx, 'reports', 'edit'), true);
  assert.equal(can(ctx, 'analytics', 'view'), false);
});

test('EMP-03 owners retain management access', () => {
  const ctx = { me: { role: 'owner' }, perms: {}, deptPerms: {} };
  for (const key of modules.concat(['task_management'])) assert.equal(can(ctx, key, 'manage'), true);
});

test('EMP-04 missing authorization context fails closed', () => {
  assert.equal(can(null, 'task_management', 'view'), false);
  assert.equal(can({ me: null }, 'task_management', 'view'), false);
});

test('EMP-05 employee navigation follows explicit module grants and hides unavailable global controls', () => {
  const shell = read('public/shared/app-shell.js');
  assert.match(shell, /membership\.role === 'employee'/);
  assert.match(shell, /me\.permissions && me\.permissions\[item\.permission\]/);
  assert.doesNotMatch(shell, /membership\.role === 'employee'[\s\S]{0,180}item\.key === 'tasks'/);
  assert.match(shell, /class: 'search-entry'/); // search works for every role (2026-12-30)
  assert.match(shell, /if \(!nav\.some\(function \(item\) \{ return item\.key === 'notifications'; \}\)\) notifLink\.hidden = true/);
  assert.match(shell, /if \(nav\.some\(function \(item\) \{ return item\.key === 'profile'; \}\)\)/);
});

test('EMP-06 employee pages are server-gated and dashboard falls back to Tasks', () => {
  const app = read('server/app.js');
  assert.match(app, /'dashboard\.html': 'dashboard'/);
  assert.match(app, /'tasks\.html': 'task_management'/);
  assert.match(app, /const fallback = PAGE_FALLBACKS\.find/);
  assert.match(app, /return res\.status\(403\)/);
});

test('EMP-07 Tasks UI shows only personal assignment tabs and hides management views', () => {
  const boot = read('public/js/features/tasks/boot.js');
  const feature = read('public/js/features/tasks/tasks.js');
  assert.match(boot, /const isEmployee = E2M\.me\.role === 'employee'/);
  assert.match(boot, /canViewTemplates: !isEmployee/);
  assert.match(boot, /canViewRecurring: !isEmployee/);
  assert.match(feature, /ctx\.isEmployee \? 'My tasks' : 'All assignments'/);
  assert.match(feature, /ctx\.canViewTemplates \?/);
  assert.match(feature, /ctx\.canViewRecurring \?/);
});

test('EMP-08 migration enforces employee-only direct assignments and removes other module grants', () => {
  const sql = read('supabase/migrations/008_employee_tasks_only.sql');
  assert.match(sql, /if r = 'employee' then[\s\S]*?if p_key = 'task_management' then return 'view'/);
  assert.match(sql, /if public\.my_role\(p_ws\) = 'employee' then return false/);
  assert.match(sql, /where ta\.task_id = t\.id and ta\.user_id = auth\.uid\(\)/);
  assert.match(sql, /not public\.is_employee_task\(task_id\) or user_id = auth\.uid\(\)/);
  assert.match(sql, /public\.my_role\(workspace_id\) <> 'employee'/);
  assert.match(sql, /return '\{\}'::jsonb/);
  assert.match(sql, /m\.user_id = auth\.uid\(\)/);
});

test('EMP-09 employee task APIs remain readable while create, edit, review and template routes require stronger permissions', () => {
  const route = read('server/routes/tasks.js');
  assert.match(route, /router\.get\('\/', wrap/);
  assert.match(route, /router\.post\('\/', requireAnyPerm\(\['task_creation', 'task_management'\], 'create'\)/);
  assert.match(route, /router\.get\('\/review-queue', requirePerm\('task_approval', 'view'\)/);
  assert.match(route, /router\.get\('\/templates', requirePerm\('task_creation', 'view'\)/);
  assert.match(route, /router\.patch\('\/:id', requirePerm\('task_management', 'edit'\)/);
});

for (const page of ['login', 'signup', 'forgot-password', 'reset-password']) {
  test(`AUTH-GLASS-${page} uses the shared clear-glass stylesheet and retains real auth controls`, () => {
    const html = read(`public/${page}.html`);
    assert.match(html, /premium\.css\?v=/);
    if (page === 'login' || page === 'signup') assert.match(html, /auth-clickup-flow\.css\?v=/);
    assert.match(html, /<form[\s\S]*?id="[a-z-]+-form"/);
    assert.match(html, /autocomplete=/);
  });
}

test('AUTH-GLASS-05 glass suite gives the auth cards and fields real translucent blur surfaces', () => {
  const css = read('public/styles/premium.css');
  assert.match(css, /backdrop-filter: blur\(38px\) saturate\(190%\)/);
  assert.match(css, /background: rgba\(255,255,255,\.47\)/);
  assert.match(css, /backdrop-filter: blur\(16px\)/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)/);
});

test('AUTH-GLASS-06 signup no longer contains the fake workspace analytics preview', () => {
  const signup = read('public/signup.html');
  assert.doesNotMatch(signup, /auth-preview|auth-preview-chart|\b\d{2,3}\s*%/);
  assert.match(signup, /id="signup-form"/);
  assert.match(signup, /name="role" value="owner"/);
  assert.match(signup, /name="role" value="employee"/);
});

test('S4-01 assistant UI, server route and system prompt use S4 consistently', () => {
  const widget = read('public/shared/assistant-widget.js');
  const route = read('server/routes/ai.js');
  assert.match(widget, /Open S4/);
  assert.match(widget, /node\('strong', '', workspaceName \? 'S4 · ' \+ workspaceName : 'S4'\)/);
  assert.match(route, /You are S4/);
  assert.doesNotMatch(widget, /My Chatbot/);
});

test('S4-02 employee context is limited to directly assigned tasks, not created or team tasks', () => {
  const route = read('server/routes/ai.js');
  const scope = read('server/ai-scope.js');
  assert.match(route, /employeeOnlyAssigned/);
  assert.match(route, /scopeTaskRecords\(tasks, assignments, userId, broadTaskAccess, employeeOnlyAssigned\)/);
  assert.match(route, /employeeOnlyAssigned = req\.ctx/);
  assert.match(scope, /onlyAssignedTasks\s*\?\s*assignedToMe\.has\(task\.id\)/);
});

test('S4-03 Gemini credentials stay server-side and disabled state is explicit', () => {
  const client = read('server/gemini-client.js');
  const config = read('server/config.js');
  const widget = read('public/shared/assistant-widget.js');
  assert.match(config, /env\('GEMINI_API_KEY'\)/);
  assert.match(client, /x-goog-api-key/);
  assert.match(client, /store: false/);
  assert.match(widget, /isDemoHost\(\)/); assert.match(widget, /Defined answers only/);
  assert.doesNotMatch(widget, /GEMINI_API_KEY/);
});

test('NOTIFY-01 notifications page includes All and Unread filters plus mark-read controls', () => {
  const page = read('public/js/page-notifications.js');
  assert.match(page, /data-filter="all"/);
  assert.match(page, /data-filter="unread"/);
  assert.match(page, /Mark all as read/);
  assert.match(page, /data-read=/);
  assert.match(page, /aria-live="polite"/);
});

test('NOTIFY-02 notification rendering escapes untrusted text and only accepts same-origin links', () => {
  const page = read('public/js/page-notifications.js');
  assert.match(page, /new URL\(l \|\| '#', location\.href\)/);
  assert.match(page, /u\.origin === location\.origin/);
  assert.match(page, /E2M\.esc\(n\.title/);
  assert.match(page, /E2M\.esc\(n\.body\)/);
  assert.match(page, /E2M\.esc\(n\.id\)/);
});

test('NOTIFY-03 dashboard notification widget uses stronger hierarchy and unread states', () => {
  const dashboard = read('public/js/features/dashboard/dashboard.js');
  const css = read('public/styles/premium.css');
  assert.match(dashboard, /feat-notification-list/);
  assert.match(dashboard, /is-unread/);
  assert.match(css, /feat-notification-mark/);
  assert.match(css, /font-weight: 850/);
});
