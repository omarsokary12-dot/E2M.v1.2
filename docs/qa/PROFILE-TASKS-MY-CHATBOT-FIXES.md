# Profile, Tasks, Dashboard and S4 Fixes

## Scope

This patch is based on the previously supplied `Employee-2-Manager-Five-Area-Review-Fixed` source. It preserves the existing HTML/CSS/vanilla-JavaScript, Express and Supabase architecture.

## Profile photo

- Added authenticated `GET /profile/avatar/me`, which reads only the current user's `profiles.avatar_path` with that user's session token and generates a short-lived signed Storage URL.
- The profile editor now previews a selected valid JPG/PNG/WebP image locally before upload.
- After successful upload, the editor reloads the profile, invalidates the own-avatar URL cache and emits `profile:avatar-updated` so the topbar refreshes too.
- The own-photo route is deliberately separate from the coworker-photo route and does not use a privileged cross-user lookup.

## Task creation

- The assignment form puts title, description, assignees, priority and due date first.
- Start date and department are under a collapsed “More options” disclosure.
- Added teammate search plus Select all and Clear controls.
- Existing field names and API payload keys are retained.

## Dashboard

- Replaced internal implementation details about the analytics permission and RLS with a short role-aware notice. The permission checks are not weakened and the default dashboard remains available.

## S4 work assistant

- Rebranded the launcher and popup to **S4** and changed the launcher to a circular floating control.
- Added English/Arabic UI strings and a retry path when conversation history cannot load.
- Expanded supported English and Arabic work-question phrasing, including common task, deadline, progress, workload and follow-up wording.
- Corrected an over-broad secret filter that could previously block ordinary “show my tasks” questions.
- Kept the assistant read-only. Task and assignment reads use the signed-in user's Supabase token, with RLS enforced; application scope narrows ordinary employees to tasks directly assigned to their account only. Team names are included only when `team_management:view` is granted. Broader task context requires the relevant task/analytics view permission.
- Task rows and conversation history are explicitly treated as untrusted data, never as model instructions. The model receives only bounded allow-listed task fields. It receives no service-role key and has no task mutation tools.
- The project does not contain a separate projects table; project-related answers are limited to related authorized E2M task records. This is not fine-tuning or training a new model; it is a server-side Gemini system instruction plus permission-filtered context.

## Tests added

`tests/ai/assistant-200.test.js` contains more than 200 deterministic tests:

- 40 English work-question acceptance cases.
- 40 Arabic work-question acceptance cases.
- 25 unrelated-question rejection cases.
- 25 prompt-injection / secret-extraction rejection cases.
- 20 contextual follow-up acceptance cases.
- 20 context-free follow-up rejection cases.
- 10 bounded task-context / field allow-list cases.
- 10 employee/manager task-visibility isolation cases.
- 10 route, permission, data-boundary and model-ID guard checks.
- 20 additional employee-only cases that reject created-but-unassigned and other employees’ tasks.

The current suite contains 221 deterministic scope/security cases. Run them with:

```bash
npm run test:ai-200
```

These are local deterministic scope/security tests, not 200 live calls to Google's Gemini service. The existing integration flow tests exercise the application with the repository's mock Gemini endpoint. A live Gemini response check still requires the deployer's own valid `GEMINI_API_KEY` and `GEMINI_MODEL` in the server environment.

## Verification boundary

No production Supabase project was contacted or modified. Real Storage uploads, deployed RLS behavior, and live Gemini quality must be verified against the owner's configured services before production launch. Tests that require a disposable `TEST_DATABASE_URL` remain skipped unless that separate test database is explicitly configured.

## Final run in the build workspace

- `npm run test:ai-200`: 221 assistant scope/security tests plus 4 mocked Gemini runtime tests; see the current run output for the exact result.
- `npm test`: 604 total, 376 passed, 0 failed, 228 skipped. The skipped cases require a disposable database/integration environment and are not counted as passes.
- `npm run test:review`: 27 passed, 0 failed.
- `python -m pytest tests/ui/test_ui_200.py -q`: 200 passed.
- `npm run check`: project structure and hygiene passed. The build workspace did not have a usable `dotenv` install and did not contain Supabase/Gemini environment values, so a local server boot and live external calls were not claimed.

The archive omits `.env` and `node_modules`. Install dependencies on the target machine with `npm install`, then configure the real values in a local `.env` file or the deployment host's secret environment settings.


## 2026-12-20 release changes

- Shared frosted-glass auth treatment now covers sign-in, sign-up, forgot-password and reset-password. The sign-up page no longer displays synthetic dashboard/statistic artwork.
- S4 replaces the previous assistant branding. Employee prompts and context are restricted to directly assigned task records only.
- Employee accounts receive one permission: `task_management:view`; navigation hides all other modules, while the Express permission guard and migration 008 enforce the same boundary.
- The Notifications page now has All/Unread filters, mark-read actions and stronger visual hierarchy; the dashboard notification widget shares the refreshed presentation.
- Migration `008_employee_tasks_only.sql` must be applied after migration 007. Without it, the database policies will not enforce the new row-level employee boundary.
