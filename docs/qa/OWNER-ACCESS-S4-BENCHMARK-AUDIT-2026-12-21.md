# E2M Owner Access, S4 and Product Benchmark Audit

**Audit date:** 21 December 2026  
**Source:** E2M source archive supplied in this conversation  
**Purpose:** Source-level verification and repeatable tests. This is not a production security certification.

## Executive result

The code changes in this release resolve two source-level access inconsistencies:

1. Employees no longer remain permanently locked to Tasks when an Owner explicitly grants another workspace module. Their default remains `task_management:view`, and any additional module requires an explicit workspace-level grant.
2. Employee task visibility remains restricted to tasks directly assigned to the authenticated Employee, including in S4 context construction. A grant to Reports or Analytics does not expose unassigned or coworker task records to the Employee or S4.

Department-scoped grants are not supported for Employees; the permission UI disables that scope and the database grant function rejects it. Resetting an Employee's grants restores the Tasks:view baseline.

## Source changes

- `supabase/migrations/009_owner_managed_employee_access.sql`: Owner-managed Employee workspace-module grants, role-aware permission resolution, employee department-grant refusal, own-task data policy constraints and directory data gating.
- `server/db.js`, `server/ai-scope.js`: Employee permission resolution and direct-assignment-first S4 context filtering.
- `public/shared/app-shell.js`, `public/shared/compat.js`, `public/shared/router.js`: navigation, route guards and client compatibility checks now use server-returned grants; Employee department grants cannot widen access.
- `public/js/page-organization.js`, `server/routes/workspace.js`: owner/delegated permission-management screen, explicit grant/reset controls and target lookup path.
- `docs/product/COMPETITIVE-BENCHMARK.md`: 20 public competitors and an E2M-focused roadmap.

## Executed test results

| Suite | Result | What it verifies | Limits |
|---|---:|---|---|
| Website permission matrix | **1,500/1,500 passed** | Role/module/grant-level combinations and required access levels. | Source-level permission matrix, not browser sessions or live RLS. |
| S4 focused tests | **300/300 passed** | Assigned-task isolation, context sanitization and injection/secret-filter cases. | Unit/mocked model context; not 300 live Gemini requests. |
| Owner-access contracts | **10/10 passed** | Cross-layer source contracts for grants, navigation, SQL and S4 scope. | Static/source-level assertions. |
| Prior S4/AI regression suite | **225/225 passed** | Existing assistant contract/runtime regressions. | Mock/runtime tests; no live provider call. |
| Unit/UI-source suite | **194/194 passed** | Auth, navigation, notifications, employee access and client behavior checks. | Node unit/static tests, not rendered browser coverage. |
| Review suite | **37/37 passed** | UI, security, database, system and documentation review assertions. | Source/documentation review checks. |
| Chromium page UI suite | **200/200 assertions passed** | The same 200 case functions from `tests/ui/test_ui_200.py` executed against the actual inlined page HTML/CSS/JS in Chromium. | The normal pytest wrapper did not terminate cleanly; the direct runner completed all assertions but Chromium teardown stalled. |
| Auth glass/mobile checks | **12/12 passed** | Login, signup, forgot-password and reset-password at 320/360/390 px; glass blur computed style, visible card/fields, no horizontal overflow, and removal of legacy signup preview. | Headless Chromium against source assets and mocked APIs; not a live auth submission. |
| Employee Tasks-only browser smoke | **9/9 passed** | Employee sees only Tasks navigation, directly assigned task list, no task-creation button, and no Templates/Recurring controls. | Headless Chromium with an Employee fixture and mocked task API; the database RLS boundary still requires the skipped DB suite. |
| Full `npm test` run | **422 passed, 0 failed, 228 skipped** (650 total) | Existing aggregate suite. | 228 cases require `TEST_DATABASE_URL` and an isolated disposable database; those tests were skipped. |
| Project structural check | **Passed** | Project structure and hygiene. | Reports Supabase and Gemini are not configured in the audit environment. |
| HTML asset reference scan | **26 pages; 702 local references; 0 missing local targets** | Local CSS/JS/image links referenced by HTML files. | Does not validate image appearance or runtime browser loading. |

## Browser and visual testing status

The 200 existing Chromium UI case functions were run directly against the real page HTML, CSS and JavaScript in headless Chromium; all 200 assertions passed. The normal pytest wrapper did not terminate cleanly in this environment, and the direct runner also stalled during Chromium teardown after printing the completed 200/200 result. The standalone auth glass/mobile checks completed all 12 cases successfully. These are desktop page-shell/interaction and responsive/auth-style checks, not a full visual pixel-diff suite across every browser and every page.

Fresh screenshots generated in this audit are stored under `docs/qa/screenshots/audit-2026-12-21/`: login and signup at desktop (1440px) and mobile (390px), notifications at desktop, and Tasks at mobile. A dedicated Employee Tasks-only smoke check also passed 9/9 assertions. The auth checks verified computed `backdrop-filter: blur(...)`, visible forms, no horizontal overflow at 320/360/390px, and absence of the legacy signup preview. The HTML asset scan verified 702 local references across 26 pages; it does not validate every image's semantic content or quality, and screenshots were not pixel-diffed against design baselines.

## Database and provider blockers

- Migration `009_owner_managed_employee_access.sql` is included but **has not been applied to the user's Supabase project** from this environment.
- `TEST_DATABASE_URL` was not set. Consequently, 228 database/RLS/E2E tests were skipped; no live Owner/Employee registration, real multi-tenant RLS or cross-workspace data test was completed.
- Supabase URL/keys and Gemini key were not configured here. No real Gemini request, quota check, live latency check or provider fallback was validated.
- The release environment reported `dotenv` not installed; install dependencies in the user's local project before running the server.

## Competitor benchmark

The benchmark reviewed public feature materials for 20 products: Asana, Wrike, ClickUp, monday.com, Zoho Projects, Basecamp, Smartsheet, Teamwork.com, Jira, Trello, Deputy, ProofHub, MeisterTask, Linear, Todoist, Adobe Workfront, 15Five, BambooHR, Kantata and Hive.

Patterns worth considering for E2M:

1. Additional task views (board, calendar and timeline/Gantt) over one consistent task data model.
2. Governed request intake forms that produce tasks in controlled queues.
3. Auditable workflow automation with preview, approval and disable controls.
4. Team workload, estimates and planned-versus-actual time.
5. Scheduled management summaries, employee check-ins and onboarding templates.

This is a public-feature benchmark, not an assertion of feature parity or a literal reproduction of competitors' proprietary interfaces. The benchmark document contains public source links and proposed acceptance criteria.

## Required release steps before real customer use

1. Apply migrations 001–009 in the documented order to a disposable staging database first; check 009 succeeds after 008.
2. Configure `TEST_DATABASE_URL` for an isolated database and run the database/RLS/E2E suites.
3. Run owner and employee end-to-end scenarios with separate test accounts and verify direct-assignment row isolation at SQL/API level.
4. Run the 200-case Chromium suite and standalone auth mobile checks in a supported local CI/browser environment; capture fresh screenshots at desktop and 320/360/390 px widths.
5. Configure Gemini securely on the server and verify S4 live with controlled test prompts. Keep the model API key out of browser code and never commit `.env`.
6. Only after those checks pass, consider the build ready for a staged release. No test suite proves that software has zero defects.
