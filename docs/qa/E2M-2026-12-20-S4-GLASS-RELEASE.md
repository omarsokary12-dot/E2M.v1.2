# E2M release note — 2026-12-20

## Delivered

- Shared clear-glass / frosted-glass styling for login, signup, forgot-password and reset-password, with translucent panels, backdrop blur, focus states, responsive layout and reduced-motion handling.
- Removed the synthetic workspace preview/chart from signup. The existing real account flow and account-type choices remain in place.
- Employee navigation is limited to Tasks. Dashboard entry falls back to Tasks when the employee has no dashboard permission.
- Employee task rows are constrained to direct assignments. Creator-only, other-employee and department/workspace-wide visibility is excluded by the `can_see_task` policy function after migration 008 is applied.
- S4 assistant branding and employee context scope. S4 remains read-only and uses the caller's Supabase access context; employee prompts are built only from tasks directly assigned to that employee.
- Modernized notification center cards and dashboard notification rows.
- Mobile auth layout overflow was fixed; the additional mobile smoke check covers 4 auth pages × 3 viewport widths.

## Verification evidence

- `npm run check`: passed project structure/hygiene checks.
- `npm run test:unit`: 194 passed, 0 failed.
- `npm run test:ai-200`: 225 passed, 0 failed (assistant scope/security tests plus mocked Gemini runtime tests).
- `npm run test:review`: 37 passed, 0 failed.
- `npm run test:ui`: 200 Chromium UI cases passed, plus 12 mobile auth smoke checks passed.
- `npm test`: 650 total, 422 passed, 0 failed, 228 skipped. Skipped tests require a separately configured disposable PostgreSQL/Supabase test database and were not treated as passes.

## Required setup before real use

1. Install the Node dependencies with `npm install`.
2. Create a local `.env` from `.env.example` and enter the user's own Supabase and Gemini configuration locally. Never commit or share `.env`.
3. Apply Supabase migrations and storage policies in the documented order; specifically run `008_employee_tasks_only.sql` after `007_task_checklists_time_tracking.sql` to enforce the employee data boundary in the real database.
4. Start with `npm start` and open `http://localhost:3000/login.html`.

## Explicit limitations

- This verification environment did not contain the user's Supabase URL/keys, Gemini API key, a configured disposable PostgreSQL database, or installed Node dependencies. Real signup/login, the real Supabase RLS migration, storage operations, and live Gemini responses were therefore not verified end-to-end here.
- The four Gemini runtime tests use deterministic mocks. The 225 assistant tests are not 225 live Gemini API calls. A live S4 test requires the user's own server-side key, configured locally.
- Do not use production data for destructive database tests.
