# E2M release validation — 19 December 2026

## Source changes in this release

- Per-member workspace allow-list permissions, server-side HTML page guards, API module gates, and Supabase RLS updates. A first workspace-scoped grant turns on custom access; ungranted modules are hidden and denied. Reset returns the member to role defaults.
- Department-scoped permissions are still supported; the automatic department-leader permission bundle no longer bypasses a member's custom workspace allow-list.
- Dashboard and Reports can read the task data needed by their own modules without making the Tasks page visible. Dashboard task rows remain limited to the current user's created/assigned tasks. Mutating task endpoints require the relevant Tasks/Approval/Assignment permission.
- My Chatbot uses Google's Interactions API, `store=false`, a server-only Gemini key, bounded role-visible task context sent as untrusted input, and a model fallback (`gemini-helium` → `gemini-3.5-flash-lite`).
- Task detail adds RLS-protected checklists, one active timer per user, start/stop and manual time entries.
- Login uses the white liquid-glass layout with the official E2M logo at the upper left.
- Competitive benchmark covers 11 products in `docs/product/COMPETITIVE-BENCHMARK.md`.

## Executed validation

| Command | Result | Notes |
|---|---:|---|
| `npm run check` | PASS | Project structure and hygiene; no customer `.env` is included in the archive. |
| Node syntax check across `public`, `server`, `scripts`, and `tests` | PASS | Every checked `.js` file parsed. |
| `npm run test:ai-200` | 205 / 205 PASS | 201 AI scope/security cases plus 4 Gemini runtime/normalization cases using mocked HTTP. |
| `npm test` | 381 PASS / 228 SKIP / 0 FAIL | Skips require a configured disposable database or environment not available in this build container. |
| `npm run test:review` | 37 / 37 PASS | Static UI, security, system and migration contract checks. |
| `npm run test:ui` | 200 / 200 PASS | Chromium UI suite using isolated fixture API responses; not a live Express/Supabase integration test. |
| `npm run test:db` | 164 SKIP / 0 FAIL | `TEST_DATABASE_URL` was not configured; no live database tests ran. |
| `npm run test:security` | 73 PASS / 228 SKIP / 0 FAIL | Database-dependent security checks were blocked by the missing test database. |
| `npm run report:security` | 58 PASS / 228 BLOCKED / 0 FAIL | Generated `SECURITY-TEST-REPORT.md`; blocked cases require a disposable Supabase/PostgreSQL target. |

## Important release limitations

1. Migrations `006_strict_member_permissions.sql` and `007_task_checklists_time_tracking.sql` were statically reviewed but **not applied to the customer's Supabase project**. Apply migrations 005, 006 and 007 in order after the earlier migrations, then test with one owner account and one employee account.
2. No live Gemini API request was made. Runtime tests mock the Google API. A real response still requires a valid `GEMINI_API_KEY`, model access and remaining quota in the user's `.env`.
3. No live signup/login, profile storage, RLS or Storage integration test was performed against the user's project. Use a disposable test workspace/database before production rollout.
4. The build environment did not contain installed runtime dependencies, so the Express server was not started here. Run `npm install` and `npm start` locally after copying the real `.env` into the project root.
5. The competitor benchmark identifies further gaps that are not implemented in this release: request-intake forms, general workflow automation, workload/capacity planning, goals/portfolios, custom fields, project-level Gantt/dependencies roll-up, scheduled reports and broader integrations.

## Required rollout steps

1. Keep the `.env` file out of GitHub. Copy the real `.env` into the extracted project root next to `package.json`; do not copy secrets into `.env.example`.
2. Apply migrations 005, 006 and 007 in Supabase in order.
3. Restart the server and test the owner granting a member **Task management → View → Workspace**. Verify Reports and Analytics disappear from the employee navigation and direct URLs return 403.
4. Test a task checklist, timer start/stop and manual time entry with an assigned employee.
5. Test My Chatbot with a real task question in Arabic and English. If it reports an API error, check the server-side Gemini key/model and quota; do not paste secrets into chat or GitHub.
