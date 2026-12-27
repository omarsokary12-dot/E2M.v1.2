'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');
const migration = read('supabase/migrations/009_owner_managed_employee_access.sql');
const nav = read('public/shared/app-shell.js');
const compat = read('public/shared/compat.js');
const org = read('public/js/page-organization.js');
const app = read('server/app.js');
const db = read('server/db.js');
const ai = read('server/ai-scope.js');
const router = read('public/shared/router.js');

test('Owner-managed employee migration restores Tasks-only default and explicit workspace grants', () => {
  assert.match(migration, /if p_key = 'task_management' then return 'view'; end if;\s+return 'none';/);
  assert.match(migration, /select mp\.level into g[\s\S]*?mp\.scope = 'workspace'/);
});
test('Employee task rows remain directly assigned only in the existing RLS boundary', () => {
  const employeeBranch = read('supabase/migrations/008_employee_tasks_only.sql');
  assert.match(employeeBranch, /public\.my_role\(t\.workspace_id\) = 'employee' then[\s\S]*?public\.has_perm\(t\.workspace_id, 'task_management', 'view'\)[\s\S]*?ta\.user_id = auth\.uid\(\)/);
  assert.match(migration, /Employees only read their own assigned task rows/);
});
test('Employee department grants are rejected and department permissions cannot expand Employee access', () => {
  assert.match(migration, /public\.my_role\(p_ws\) = 'employee' then return false/);
  assert.match(migration, /target_role = 'employee' and p_scope <> 'workspace'/);
});
test('Server authorization uses explicit workspace grants for Employees, not department grants', () => {
  assert.match(db, /if \(ctx\.me\.role === 'employee'\) return workspaceLevel >= LEVEL\[level\]/);
});
test('Client permission helper ignores employee department permission maps', () => {
  assert.match(compat, /E2M\.me\.role === 'employee'\)\) return own/);
  assert.match(compat, /E2M\.me\.role === 'employee' \? 0/);
});
test('Employee navigation follows explicit grants rather than a hard-coded Tasks-only menu', () => {
  assert.doesNotMatch(nav, /membership\.role === 'employee'[\s\S]{0,180}item\.key === 'tasks'/);
  assert.match(nav, /me\.membership\.role === 'employee' \? null/);
});
test('Owner permission screen explains baseline, employee scope and reset behavior', () => {
  assert.match(org, /Employee default:<\/strong> Tasks/);
  assert.match(org, /person\.security_role === 'employee'/);
  assert.match(org, /\/workspace\/grants\/reset/);
});
test('Employee Access restricted return link goes to protected dashboard fallback', () => {
  assert.match(app, /href="\/dashboard\.html"[^>]*>Return to your permitted workspace/);
});
test('S4 assignment-only boundary takes precedence over broad-access flag', () => {
  assert.match(ai, /onlyAssignedTasks\s*\?\s*assignedToMe\.has\(task\.id\)/);
  assert.match(ai, /onlyAssignedTasks\s*\?\s*row\.user_id === userId/);
});

test('SPA route guards and dashboard fallback ignore employee department grants', () => {
  assert.match(router, /function permissionRank\(me, key\)/);
  assert.match(router, /me\.membership\.role === 'employee' \? 0/);
  assert.match(router, /permissionRank\(accessMe, entry\[1\]\) >= 1/);
});
