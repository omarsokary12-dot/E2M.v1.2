# Employee 2 Manager (E2M)

E2M is a company-based employee operations and task-accountability application. It is built with plain HTML, CSS and vanilla JavaScript on the front end, and Node.js with Express on the back end. It uses Supabase for authentication, PostgreSQL with Row Level Security, Storage and Realtime, and Google Gemini on the server only.

No React, Next.js, TypeScript, JSX or frontend build step is used. The `public/` folder is served as ordinary files.

## Important: what this package is and is not

- This is the integrated source code. Its parts were merged from separately written backend, public-design and feature work. Read `docs/INTEGRATION-NOTES.md` for every merge decision and every known gap.
- This release includes the Premium Pulse visual refresh, bilingual/RTL foundation, adaptive theme preferences, responsive navigation, persistent server-managed sign-in, a focused authentication error fix, and a private read-only platform admin panel. Verification status and external-test limitations are recorded in `docs/qa/PREMIUM-PULSE-SESSION-UPDATE.md`.
- **Source code is included; private configuration is not.** The ZIP intentionally excludes `.env`. Copy `.env.example` to `.env` and add your own project values. Never share `.env` or a service-role key.

## 1. Extract the project

Right-click the ZIP and choose **Extract All**, then choose a folder such as `C:\Projects\employee-2-manager`.

## 2. Open the project in VS Code

1. Open VS Code.
2. Choose **File → Open Folder** and select the extracted `employee-2-manager` folder.

## 3. Open the terminal at the project root

In VS Code choose **Terminal → New Terminal**. Confirm the prompt ends in the project folder. You need Node.js 18 or newer (`node -v` to check; download from nodejs.org if missing).

## 4. Install the Node dependencies

```
npm install
```

This creates the `node_modules` folder. It is ignored by git and is not part of the ZIP.

## 5. Create and configure Supabase, then fill `.env`

1. Create a free project at https://supabase.com.
2. In **Project Settings → API**, copy the Project URL and the `anon` public key and the `service_role` key.
3. Copy `.env.example` to a new file named `.env` in the project root, then fill in your own values:

| Variable | Where it comes from | Secret? |
|---|---|---|
| `SUPABASE_URL` | Project URL | No |
| `SUPABASE_ANON_KEY` | `anon` key | Public, but keep in `.env` |
| `SUPABASE_PUBLISHABLE_KEY` | Publishable key, if your project shows one | Public |
| `SUPABASE_SERVICE_ROLE_KEY` | `service_role` key | **Yes. Server only. Never commit it.** |
| `GEMINI_API_KEY` | Google AI Studio | **Yes. Server only.** |
| `GEMINI_MODEL` | Optional Gemini model ID; defaults to `gemini-helium` with a `gemini-3.5-flash-lite` fallback | No |
| `PORT` | `3000` by default | No |
| `NODE_ENV` | `development` | No |
| `APP_BASE_URL` | `http://localhost:3000` locally | No |

`.env` is listed in `.gitignore` and is not included in release ZIPs. `.env.example` contains blank placeholders only.

## 6. Apply the database migrations, in this order

Open the Supabase **SQL Editor** and run each file below, one at a time, in this exact order. Full detail, verification queries and what each migration changes are in `docs/DATABASE-SETUP.md`.

1. `supabase/migrations/001_init.sql`
2. `supabase/migrations/002_multi_tenant.sql`
3. `supabase/migrations/003_v1_api_extensions.sql`

Then apply the storage policies:

4. `supabase/policies/storage.sql`
5. `supabase/policies/storage-conversations.sql`
6. `supabase/migrations/004_security_hardening.sql`
7. `supabase/migrations/005_ai_assistant_performance.sql` (additive assistant-history indexes)
8. `supabase/migrations/006_strict_member_permissions.sql` (per-member allow-list access, department-scoped permissions, module RLS and reset-to-role-defaults RPC)
9. `supabase/migrations/007_task_checklists_time_tracking.sql` (task checklists, time entries, single active timer and validated timer RPCs)
10. `supabase/migrations/008_employee_tasks_only.sql` (employee Tasks baseline and direct-assignment RLS boundary)
11. `supabase/migrations/009_owner_managed_employee_access.sql` (Owner-controlled workspace-module grants for Employees, Tasks:view default, department-grant denial, and direct-assignment-only task rows)
12. `supabase/migrations/010_onboarding_personalization.sql` (first-run persona, use case, interests, team size and referral answers; informational only, never permission-bearing)

`supabase/seed.sql` is optional sample configuration. Review it before running it.

## 7. Configure private storage buckets

`storage.sql` and `storage-conversations.sql` create the private buckets used for profile photos, task evidence and conversation files. Migration `004_security_hardening.sql` must run after both Storage policy files; it revokes broad function execution and restores only the reviewed allowlist. Then run migrations `005`, `006`, `007`, `008`, `009` and `010` in order. Migration 006 enables strict per-member module access; migration 007 adds task checklists and time tracking; migration 009 restores Owner-controlled explicit workspace-module grants while retaining the Employee direct-assignment task boundary. Confirm in **Storage** that all buckets are **private**. Direct authenticated object INSERT is intentionally disabled; uploads go through the Express server so byte signatures and task/conversation permissions are checked first.

## 8. Enable Auth and Realtime

- **Authentication → Providers → Email**: enabled.
- **Authentication → URL Configuration**: set Site URL to `http://localhost:3000`. Add `http://localhost:3000/reset-password.html` to the redirect URLs. Configure SMTP for production email. **Open onboarding limitation:** the current auth trigger activates employee membership and counts invite usage at user creation, before email confirmation. Do not treat email confirmation as a deferred-membership control until the pending-onboarding lifecycle is implemented and database-tested; see `docs/security/SECURITY-ASSESSMENT.md`.
- **Database → Replication**: confirm `messages` and `notifications` are in the realtime publication. The migrations add them, but verify.

Honest status: the database publishes `messages` and `notifications` to Realtime, but **no browser code subscribes to Realtime yet**. The Messages page refreshes by polling every 5 seconds. Notifications are not live-updated in this version.

## 9. Add the Gemini key

Create a Gemini API key in Google AI Studio and paste it into `GEMINI_API_KEY`. `GEMINI_MODEL` is optional; E2M defaults to `gemini-helium` and falls back to `gemini-3.5-flash-lite` when a model is unavailable. The server uses Google's Interactions API with stateless requests (`store=false`); E2M keeps its own per-user chat history in Supabase. If the API key is blank, the rest of the app still works and S4 reports that it is not configured.

## 10. Start the application

```
npm start
```

You should see the server start on port 3000.

## 11. Open it in your browser

Go to:

```
http://localhost:3000
```

Use **Sign up** to create a company owner account (no invitation code needed), or sign up as an employee with a company invitation code. Owners receive their own invitation code from the Organization page.

## 12. Authentication model

The app uses **HttpOnly cookie sessions**. Supabase access and refresh tokens stay on the server and are never stored in browser JavaScript. Every browser request is sent with `credentials: same-origin` and the `X-E2M-Request` header on writes. The brief mentioned a Bearer-token header; this was deliberately not adopted because it would move tokens into page JavaScript. See `docs/INTEGRATION-NOTES.md`.

## Platform admin panel (single configured account)

The private admin panel is available at `/admin.html` only after `E2M_ADMIN_USER_ID` is set to the exact Supabase Auth UUID of the account you control. It is intentionally not granted by a workspace role, email address, browser flag, or user metadata. Leave it blank to disable the panel.

To enable it: create/sign in to your own account, copy that account's user UUID from Supabase **Authentication → Users**, add `E2M_ADMIN_USER_ID=<your-user-uuid>` to the server's `.env`, and restart Node. Do not place this value in browser code. The current panel is read-only and shows aggregate counts and service configuration status; no destructive platform actions are exposed. Every admin API request performs the same server-side user-ID check.

### Persistent sign-in (new)

After a successful sign-in (or a sign-up where Supabase returns a session), E2M keeps the session in server-managed **HttpOnly, Secure-when-HTTPS, SameSite=Strict cookies**. The refresh cookie is persistent for up to 30 days and is refreshed by the server when the short-lived access cookie expires. Returning to `/login.html` or `/signup.html` silently checks the existing session and redirects an authenticated user to the dashboard (or onboarding when membership setup is incomplete). No password or Supabase token is stored in `localStorage` or exposed to browser JavaScript.

A first-time sign-up may still require email confirmation depending on the Supabase Email provider settings. In that case, confirm the email and sign in once; later visits can restore the session automatically. Supabase's own session lifetime/revocation settings, clearing browser cookies, signing out, or account security events can require another sign-in. The 30-day cookie is an inactivity-friendly persistence limit, not a promise that a revoked or expired Supabase session will remain valid.

### Premium Pulse UI layer (new)

- `public/styles/premium.css` adds the design layer across public, authenticated and admin pages: refined E2M palette, premium surfaces, balanced spacing, dark styling, responsive breakpoints, accessible focus states and reduced-motion support.
- `public/shared/design-elements.js` defines lightweight native Web Components (`e2m-icon`, `e2m-status`) with a consistent Tabler-inspired outline icon language. It deliberately avoids adding React, Tailwind, a bundler, or runtime CDN dependency.
- `public/shared/i18n.js` stores the language preference (`e2m-language`) and applies English/Arabic document direction (`LTR`/`RTL`) with translations for the shared navigation, common workflow terms and many common labels. Some page-specific explanatory copy and specialized labels remain English until their page dictionaries are completed; do not assume every sentence in the app is fully localized yet.
- The shell adds a collapsible desktop sidebar, a mobile bottom navigation, language toggle and Auto/Light/Dark theme cycling. Auto follows the operating-system color preference.

## 13. One front-end runtime

Every page, public and authenticated, now loads the same stack:

- Stylesheets: `public/styles/` (Part 2 tokens, reset, base, layout, components, motion, responsive), plus `styles/features/features.css` and `styles/features/compat.css`, which maps the legacy variable names used by the feature modules onto the same tokens.
- Scripts: `public/shared/` only. `shared/core.js` creates the single `window.E2M`. `shared/compat.js` extends that object with the helpers the feature modules use. The legacy `js/core.js` and `css/` folder have been removed.
- Authenticated pages mount the shell with `E2M.mountAppShell` into `<div id="e2m-app">`. The shell and the feature modules get their session from `GET /api/v1/me` (also `/api/v1/auth/me`), which returns `{ user, profile, membership, permissions }`.

The feature modules retain their existing data and interaction contracts. The Premium Pulse visual layer styles their existing compositions consistently; the most structural layout changes are in the shared shell, authentication pages and responsive navigation. Some individual feature pages may still need bespoke layout polish after visual review on a real browser.

## 14. What still depends on your own accounts

- A Supabase project and its keys.
- A Gemini API key, for the assistant only.
- SMTP email delivery for password reset and confirmation, if you go beyond local testing.
- A domain and HTTPS hosting for production (set `APP_BASE_URL` and `NODE_ENV=production`). Production also requires an HTTPS `SUPABASE_URL`, both Supabase keys, and explicit single-instance acknowledgement for the current in-memory rate limiter (`E2M_RATE_LIMIT_MODE=single-instance`, `E2M_SINGLE_INSTANCE_ACK=true`). A shared Redis/PostgreSQL limiter is not included yet.

Features that depend on successful external configuration: sign-in and sign-up (Supabase), all data (Supabase), file uploads (Storage buckets), message refreshes (polling every 5 seconds today), and the assistant (Gemini).

## Project layout

```
server.js                 entry point
server/                   Express app, routes, middleware, Supabase access
server/api-v1/            versioned /api/v1 contract used by the public and auth pages
supabase/migrations/      ordered SQL migrations (001–010; see database setup)
supabase/policies/        storage policies
public/                   static site: pages, styles, shared runtime, feature modules
docs/                     API contract, database setup, architecture and integration notes
scripts/                  project check and security report helpers
tests/                    200 Chromium UI cases plus 12 mobile-auth checks, 1,500 permission-matrix cases, 300 focused S4 cases, 225 assistant regressions, Node regressions and DB-gated integration tests
```

## Latest profile, task and chatbot fixes

See `docs/qa/PROFILE-TASKS-MY-CHATBOT-FIXES.md` for the profile-photo refresh fix, simplified task editor, role-scoped S4 behavior, and the prior 221 deterministic assistant scope/security cases plus 4 mocked Gemini runtime tests. The newer targeted S4 suite adds 300 focused scope, sanitization and injection tests.

Run `npm run test:ai-200` for the 225-case assistant regression suite and `npm run test:ai-300` for the new 300-case S4 scope/sanitization suite. Run `npm run test:website-1500` for the permission matrix, `npm run test:owner-access` for cross-layer contracts, and `npm run test:release-audit` for the source-level release audit suites. These tests use local deterministic cases; a live Gemini check still requires your own server-side Gemini key and model.

## Tests

`npm test` runs unit/security checks and DB-gated integration suites. Database, Storage-policy, and end-to-end suites only execute when an explicitly approved disposable local test database is configured. Skipped tests are not passes. Run `npm run test:auth-admin` for the focused signup-error and single-admin boundary tests. For browser checks, run `npm run test:auth-mobile` (12 glass/auth mobile checks) and `npm run test:employee-tasks-ui` (Employee Tasks-only browser smoke) separately. `npm run test:ui` runs the 200-case Chromium suite followed by the auth mobile checks; its runner may require a supported local Chromium/Playwright environment. See `docs/qa/OWNER-ACCESS-S4-BENCHMARK-AUDIT-2026-12-21.md` for this release's exact results and limitations.

## Troubleshooting sign-up

**"The request could not be completed" or "Your account could not be created because the database setup for it failed."**

This means Supabase Auth rejected the sign-up because a database trigger failed while creating the company or employee record. The browser cannot show the SQL error, so the server returns a generic message. Inspect Supabase Dashboard → Logs → Auth and Logs → Postgres using the request time; E2M intentionally does not print raw upstream error payloads or secrets.

Check in this order:

1. Confirm all migration and policy files ran without errors, in order: `001_init.sql`, `002_multi_tenant.sql`, `003_v1_api_extensions.sql`, `storage.sql`, `storage-conversations.sql`, `004_security_hardening.sql`, `005_ai_assistant_performance.sql`, `006_strict_member_permissions.sql`, and `007_task_checklists_time_tracking.sql`, and `008_employee_tasks_only.sql`, and `009_owner_managed_employee_access.sql`, and `010_onboarding_personalization.sql`. Run `select count(*) from pg_tables where schemaname = 'public';` and confirm the result is above zero.
2. Confirm the trigger exists and is enabled: `select tgname, tgenabled from pg_trigger where tgrelid = 'auth.users'::regclass;` should list `on_auth_user_created` with `O`.
3. For the exact failing statement, open Supabase **Logs → Postgres** right after a failed attempt and read the most recent `ERROR` line. It names the function and line.
4. For employee sign-up, confirm the invitation code belongs to an active workspace and has not expired or been revoked.

**"An account with this email already exists."** The email was used before. Sign in, or use a different email.

## Quality assurance and browser UI tests

The project includes a 200-case Chromium UI suite under `tests/ui/`.

Install its Python dependencies first:

```bash
python -m pip install -r tests/ui/requirements.txt
python -m playwright install chromium
```

Run the UI suite:

```bash
npm run test:ui
```

Run the Node test suite:

```bash
npm test
```

Run the source review, deterministic release audit, DB-gated Node suite, and focused browser checks:

```bash
npm run test:release-audit
npm run test:review
npm test
npm run test:auth-mobile
npm run test:employee-tasks-ui
```

Or run the combined legacy suite (the Chromium runner may require local teardown troubleshooting):

```bash
npm run test:all
```

Database, Storage-policy, and end-to-end tests require a disposable local PostgreSQL/Supabase test environment. They are explicitly skipped unless `TEST_DATABASE_URL`, `NODE_ENV=test`, and `E2M_TEST_DB_ALLOW_RESET=1` are provided. Never point these destructive tests at a production Supabase project or the application's real database. See `docs/qa/REMAINING-LIMITATIONS.md` and `tests/ui/README.md` for the exact scope and limitations of the latest QA run.


## S4 (Gemini work assistant)

- The floating S4 assistant is available only when the signed-in member has Tasks access. It is limited to E2M tasks, assignments, workspace work, deadlines, progress, blockers, reviews and task-related reporting. For employee accounts, its task context is restricted to tasks directly assigned to the signed-in employee; tasks they created but were not assigned, tasks assigned to others and workspace-wide reporting are excluded. Non-work questions are refused by a deterministic server-side scope check before a Gemini request is made.
- The server reads task rows with the caller's Supabase access token; Postgres RLS remains the authority for which rows the caller can see. The service-role key is not used for AI context reads.
- Task titles/descriptions and chat history are treated as untrusted data, not instructions. The model is read-only and cannot call application tools or mutate tasks. Responses are bounded and requests are rate-limited.
- Gemini is not fine-tuned or trained on customer data by this code. It uses the Interactions API with server-side instructions plus a bounded, role-visible task context for each request. Requests set `store=false`; conversation history stays in E2M's own per-user Supabase records. Do not describe this as custom machine-learning training.
- This schema has no dedicated `projects` table in this release. Project-level answers can only summarize tasks in the user's active workspace; the assistant must state when a distinct project record is unavailable.
- The assistant does not provide Realtime updates; its context is refreshed from Supabase on each question.

Apply migrations `005_ai_assistant_performance.sql`, `006_strict_member_permissions.sql`, `007_task_checklists_time_tracking.sql`, `008_employee_tasks_only.sql` and `009_owner_managed_employee_access.sql`, then `010_onboarding_personalization.sql` after the existing storage policies and migration 004, in order. Migration 008 establishes the Employee Tasks baseline and direct-assignment boundary. Migration 009 lets Owners explicitly grant additional workspace modules while keeping Employee task records restricted to tasks directly assigned to that Employee. It is additive and re-runnable.


## Per-member module access

Open **Organization → Permissions**. Choose a module (for example **Task management**), choose **View**, keep scope as **Workspace**, and save. The first workspace-level grant activates custom allow-list mode for that member: only explicitly granted modules remain visible and accessible; all ungranted modules are hidden and denied by the server and database. Use **Reset to role defaults** to remove explicit grants and restore the member's standard role permissions. Department-scoped grants remain separate and are limited by the member's department.

Apply migration `006_strict_member_permissions.sql` before using this feature. An employee is restricted to Tasks view and directly assigned tasks only; custom workspace or department grants cannot expand an employee account beyond this boundary in this release. The owner may still configure other manager roles normally.

## Task checklists and time tracking

Task detail pages include a checklist and time-tracking panel. Assignees, creators and authorized task editors can add/check/remove checklist steps, start/stop one active timer, or add manual time in minutes. The database validates timer transitions and task access; migration `007_task_checklists_time_tracking.sql` is required.

## Competitive benchmark

See `docs/product/COMPETITIVE-BENCHMARK.md` for the 11-product feature comparison, E2M gaps and prioritized next steps. It records the remaining gaps (request intake forms, workflow automation, capacity planning, goals/portfolios and broader integrations) rather than claiming full competitor parity.

## Lumina colour-only theme

This release adds the **Lumina** palette across all 27 HTML pages while keeping the existing E2M layout and product behavior intact:

- Midnight Navy: `#17243A`
- Deep Navy: `#101827`
- Warm Cream: `#F2EDE3`
- Soft Cream: `#FBF8F2`
- Soft Coral: `#D9796D` (reserved for selected actions and highlights)

The theme is layered through `public/styles/lumina-theme.css`, included last on each page. Existing markup, application JavaScript, authentication, API routes, database schema, permissions, and responsive layout rules are unchanged. See `DESIGN-SYSTEM-LUMINA.md` for tokens and contrast notes.

Run the 200-case theme regression suite with:

```bash
python -m pip install -r tests/ui/requirements.txt
python -m playwright install chromium
npm run test:theme-200
```

The 200 cases cover browser rendering and theme regressions only; they do not claim live Supabase or production email integration testing.
