# E2M ClickUp-Inspired Onboarding Questionnaire — 2026-12-21

## Purpose

Add a first-run personalization flow to E2M inspired by the short, guided account setup used by modern work-management products, including ClickUp's publicly documented workspace onboarding. This is an E2M-authored flow, not a copy of ClickUp's private or proprietary screens, assets, exact wording, or branding.

## Questions collected

1. **Which option best describes you?** Founder/owner, executive, manager, team lead, employee, educator/student, or independent user.
2. **What will you mainly use E2M for?** Company/team work, agency/client work, education, or personal organization.
3. **What would you like to focus on?** Select up to four: task assignment, daily updates, evidence/reviews/approvals, team visibility, reports, permissions, S4, or deadlines/workload.
4. **How big is your team?** Just me, 2–10, 11–50, 51–200, or 201+.
5. **Where did you hear about E2M?** Search, social media, a colleague, video/content, event/community, other, or prefer not to say.

## Where it appears

- New registration: included as the final step of the four-step signup flow, before the existing signup request is sent.
- Existing accounts: shown once after their next successful sign-in when `profiles.onboarding_completed_at` is null. Once saved, it is not shown on every login.
- Returning users with completed answers: no additional interruption.

## Data and permission boundaries

- Answers are stored on the signed-in user's `profiles` row.
- Server-side allowlists validate every option; users may choose one to four interests.
- `010_onboarding_personalization.sql` adds only profile preference columns and validation constraints.
- The preferences do not create roles, workspace membership, permission grants, department grants, or task visibility.
- Employee task access continues to be determined by the existing membership, permission, and RLS rules.

## Files changed

- `server/onboarding-preferences.js` (new allowlists and validation)
- `server/routes/auth.js` (accept and persist signup preferences)
- `server/api-v1/adapters.js` (current-user profile fields and authenticated save handler)
- `server/api-v1/index.js` (`PATCH /me/onboarding`)
- `public/signup.html` and `public/shared/pages/signup.js` (signup questionnaire)
- `public/welcome.html` and `public/shared/pages/welcome.js` (one-time legacy-account questionnaire)
- `public/shared/pages/login.js` and `public/shared/app-shell.js` (first-run routing)
- `public/styles/first-run-onboarding.css` (new responsive styling)
- `supabase/migrations/010_onboarding_personalization.sql` (new profile columns and check constraints)
- onboarding unit tests and package test commands

## Validation performed for this package

- `npm run check`: passed (project structure/hygiene; Supabase and Gemini are not configured in this isolated environment).
- `npm run test:unit`: 213/213 passed.
- `npm run test:website-1500`: 1,500/1,500 passed. These are deterministic permission-matrix assertions, not 1,500 real browser sessions.
- `npm run test:auth-mobile`: 12/12 passed at 320px, 360px, and 390px across four auth pages.
- Focused onboarding and progressive-auth unit tests: 19/19 passed.
- JavaScript syntax checks passed for modified auth, onboarding, and server modules.

## Required deployment step / not verified here

Apply `supabase/migrations/010_onboarding_personalization.sql` after migration 009 and the earlier migrations, in the order listed in `docs/DATABASE-SETUP.md`. This environment did not connect to the user's Supabase project, send real emails, or complete live OAuth/auth requests. A Chromium screenshot run was blocked by the environment's local-browser restriction; the mobile test is the project's responsive check, not a live-device test.
