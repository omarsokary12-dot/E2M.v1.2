# E2M Auth / Login / Password Reset QA — 2026-12-22

## Source audited

`E2M-Auth-User-Delete-Repair-2026-12-22.zip` (311 archive entries; Node/Express + vanilla JS + Supabase).

## Defects found and fixed

1. **Password reset link was not being exchanged.** Supabase recovery redirects place `access_token`, `refresh_token`, and `type=recovery` in the URL fragment. The previous reset page only probed for an existing session and never sent the fragment tokens to `/auth/password/recovery-session`. The page now exchanges the recovery tokens for server-managed HttpOnly cookies and removes the fragment from browser history.
2. **A normal signed-in session could reach the reset form.** Added a short-lived HttpOnly `e2m_recovery` marker, recovery-status endpoint, and server-side requirement for that marker before password updates. Ordinary login sessions cannot use the reset-only endpoint.
3. **Client/server email validation differed.** The browser accepted some malformed/overlong values rejected by the server. Client validation now mirrors the server's email syntax and 254-character limit.
4. **Migration 011 referenced a missing table.** Removed references/comments for `public.task_checklist_items`; the migration now targets the existing `public.tasks.created_by` and `public.audit_logs.actor_id` columns only. It retains the intentional workspace-owner RESTRICT relationship and audit immutability trigger.

## Test results

- Focused auth suite: **100 passed / 100 total / 0 failed** (`npm run test:auth-100`).
- Full Node suite: **530 passed / 758 total / 0 failed / 228 skipped** (`npm test`).
- Project structure check: **PASS** (`npm run check`).
- The 228 skipped tests require a disposable local Supabase/PostgreSQL database or other unavailable integration services. They are not counted as passes.

## What was not verified

- No live Supabase project credentials or database connection were available in this run. No remote data was deleted and no real email was sent.
- SMTP delivery, Supabase redirect URL configuration, live account creation/login, and real recovery email round-trip must be verified against the user's own Supabase project after setup.
- The browser/Chromium suite was not run in this environment.

## Full database data reset

Run `supabase/admin/reset-all-application-data.sql` manually in the intended Supabase project's SQL Editor only after taking a backup. It truncates every `public` table and `auth.users` with cascades while preserving schemas, tables, functions, triggers, RLS policies, and Storage bucket definitions. Before running it, delete the files inside every Storage bucket through Supabase Dashboard → Storage so the actual objects are removed through the Storage service. The SQL script deliberately does not directly truncate `storage.objects`.

After the SQL runs, verify `remaining_auth_users = 0` and the notice `Remaining rows across public tables: 0`. Bucket definitions and configured policies remain in place.
