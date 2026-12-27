'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..', '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');

test('DB-01 AI conversation and message tables are created with user ownership columns', () => {
  const sql = read('supabase/migrations/002_multi_tenant.sql');
  assert.match(sql, /create table if not exists public\.ai_conversations\s*\([\s\S]*?workspace_id uuid not null[\s\S]*?user_id uuid not null/i);
  assert.match(sql, /create table if not exists public\.ai_messages\s*\([\s\S]*?conversation_id uuid not null[\s\S]*?user_id uuid not null[\s\S]*?role text not null check \(role in \('user', 'assistant'\)\)/i);
});

test('DB-02 AI tables have RLS enabled and own-user/member policies', () => {
  const sql = read('supabase/migrations/002_multi_tenant.sql');
  assert.match(sql, /alter table public\.ai_conversations enable row level security/i);
  assert.match(sql, /alter table public\.ai_messages enable row level security/i);
  assert.match(sql, /ai_conversations: own[\s\S]*?user_id = auth\.uid\(\) and public\.is_member\(workspace_id\)/i);
  assert.match(sql, /ai_messages: own[\s\S]*?user_id = auth\.uid\(\)[\s\S]*?c\.user_id = auth\.uid\(\)/i);
});

test('DB-03 task context source is protected by the task visibility policy', () => {
  const sql = read('supabase/migrations/002_multi_tenant.sql');
  assert.match(sql, /create policy "tasks: read if can see" on public\.tasks for select to authenticated using \(public\.can_see_task\(id\)\)/i);
  assert.match(sql, /create policy "task_assignees: read if can see task"[\s\S]*?public\.can_see_task\(task_id\)/i);
});

test('DB-04 additive migration adds indexes for AI conversation and history queries', () => {
  const sql = read('supabase/migrations/005_ai_assistant_performance.sql');
  assert.match(sql, /create index if not exists ai_conversations_user_workspace_created_idx/i);
  assert.match(sql, /create index if not exists ai_messages_conversation_created_idx/i);
  assert.match(sql, /create index if not exists ai_messages_user_conversation_idx/i);
  assert.doesNotMatch(sql, /\b(drop|delete|truncate|alter policy)\b/i);
});

test('DB-05 read-only manual audit includes RLS, policies and AI index checks', () => {
  const sql = read('supabase/tests/manual-readonly-audit.sql');
  assert.match(sql, /pg_class[\s\S]*relrowsecurity/i);
  assert.match(sql, /pg_policies/);
  assert.match(sql, /ai_conversations_user_workspace_created_idx/);
  assert.match(sql, /ai_messages_conversation_created_idx/);
  assert.doesNotMatch(sql, /^\s*(insert|update|delete|drop|truncate|alter)\s/im);
});


test('DB-06 strict member permissions enforce allow-list mode and RLS module gates', () => {
  const sql = read('supabase/migrations/006_strict_member_permissions.sql');
  assert.match(sql, /create or replace function public\.perm_level/);
  assert.match(sql, /scope = 'workspace'/);
  assert.match(sql, /if has_custom then return 'none';/);
  assert.match(sql, /create or replace function public\.can_see_task/);
  assert.match(sql, /public\.has_perm\(t\.workspace_id, 'task_management', 'view'\)/);
  assert.match(sql, /public\.has_perm\(c\.workspace_id, 'messages', 'view'\)/);
  assert.match(sql, /create or replace function public\.reset_member_permissions/);
});

test('DB-07 task checklists and time tracking are tenant-scoped and RLS protected', () => {
  const sql = read('supabase/migrations/007_task_checklists_time_tracking.sql');
  assert.match(sql, /create table if not exists public\.task_checklist_items/);
  assert.match(sql, /create table if not exists public\.task_time_entries/);
  assert.match(sql, /alter table public\.task_checklist_items enable row level security/);
  assert.match(sql, /alter table public\.task_time_entries enable row level security/);
  assert.match(sql, /task_time_entries_one_active_per_user_idx/);
  assert.match(sql, /create or replace function public\.start_task_timer/);
  assert.match(sql, /create or replace function public\.stop_task_timer/);
  assert.match(sql, /create or replace function public\.log_task_time/);
  assert.match(sql, /public\.can_update_task_work\(task_id\)/);
});

test('DB-08 Dashboard task visibility remains own/assigned while Reports and Analytics are workspace-scoped', () => {
  const sql = read('supabase/migrations/006_strict_member_permissions.sql');
  const tasks = sql.slice(sql.indexOf('create or replace function public.can_see_task'), sql.indexOf('-- Conversation access'));
  assert.match(tasks, /public\.has_perm\(t\.workspace_id, 'dashboard', 'view'\)/);
  assert.match(tasks, /t\.created_by = auth\.uid\(\)/);
  assert.match(tasks, /public\.has_perm\(t\.workspace_id, 'analytics', 'view'\)/);
  assert.match(tasks, /public\.has_perm\(t\.workspace_id, 'reports', 'view'\)/);
  assert.match(sql, /public\.has_perm\(workspace_id, 'dashboard', 'view'\)/);
});
