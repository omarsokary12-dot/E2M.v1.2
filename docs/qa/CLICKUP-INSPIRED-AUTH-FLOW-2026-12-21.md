# E2M ClickUp-Inspired Authentication Flow — 2026-12-21

## Reference findings

This update uses ClickUp's publicly documented account-entry pattern as a UX reference, not as a pixel-for-pixel copy:

- ClickUp's public sign-up entry is concise and starts the user on a short get-started path: https://clickup.com/signup
- ClickUp's help documentation says website registration proceeds through password creation, sign-in, email verification, and onboarding modals for workspace creation: https://help.clickup.com/hc/en-us/articles/9563779819031-Set-up-your-team-s-Workspace
- ClickUp documents Google social sign-on for web and desktop: https://help.clickup.com/hc/en-us/articles/21579340362135-Sign-in-with-Google

E2M does not currently expose a configured OAuth provider in this release, so the UI intentionally does not show a decorative Google button that cannot authenticate.

## Implemented in E2M

### Sign in

1. Email address only.
2. Continue to password.
3. Show the email identity with a Change action.
4. Submit through the existing `/api/v1/auth/login` / E2M auth client flow; the server continues to set HttpOnly session cookies.
5. Existing forgot-password and reset-password routes remain unchanged.

### Sign up

1. Work email.
2. Full name, password, confirmation, and profile photo.
3. Choose to create a company workspace as the owner or join an existing company with an invitation code; accept Terms and Privacy Policy.
4. The final payload continues using the existing signup endpoint and supported `company` / `employee` account types. The delegated manager role remains assigned after joining by a workspace owner, rather than being self-selected at registration.
5. The final signup step asks the E2M personalization questions described in `CLICKUP-INSPIRED-ONBOARDING-QUESTIONS-2026-12-21.md`.
5. Removed optional company website, industry, and size fields from this particular flow because the current signup handler does not persist those values. This avoids asking the user for information that is silently discarded.

### Visual design

- E2M's navy / teal identity and custom copy are retained.
- Clear translucent card and brand-panel surfaces, backdrop blur, soft radial background lighting, improved spacing and progressive-step feedback.
- Mobile header controls stay inside the brand panel rather than floating over form content.
- Role choices use single, clean selection cards with an explicit selected state.
- Reduced-motion preferences and 320px, 360px, and 390px layouts are supported.

## Files changed

- `public/login.html`
- `public/signup.html`
- `public/shared/pages/login.js`
- `public/shared/pages/signup.js`
- `public/welcome.html` and `public/shared/pages/welcome.js` (one-time onboarding for existing accounts)
- `public/shared/pages/login.js` and `public/shared/app-shell.js` (first-run routing)
- `public/styles/first-run-onboarding.css`
- `server/onboarding-preferences.js` and `supabase/migrations/010_onboarding_personalization.sql`
- `public/styles/auth-clickup-flow.css` (new)
- `tests/unit/auth-progressive-flow.test.js` (new)
- `tests/unit/employee-auth-glass-notifications.test.js` (updated expectation for the new auth stylesheet)
- `package.json` (new test included in `test` and `test:unit`)

## Validation performed

- Progressive auth browser interactions: 14 assertions passed using the project's Playwright/Chromium harness.
- Owner and Employee signup request payload checks: 12 assertions passed against the test API mock. Verified account type, email, company name or invitation code, avatar data URL, and consent field.
- Existing mobile auth suite: 12/12 passed at 320px, 360px, and 390px over Login, Signup, Forgot Password, and Reset Password.
- Targeted Node unit tests: 42/42 passed, including auth admin, employee permissions, glass auth, S4 UI, notifications, and the new progressive flow tests.
- `npm run check`: passed; project structure and hygiene are OK.

## Validation after adding guided onboarding

- Focused onboarding and progressive-auth unit tests: 19/19 passed.
- Full unit suite: 213/213 passed.
- Website permission matrix: 1,500/1,500 passed.
- Responsive auth checks: 12/12 passed at 320px, 360px and 390px.

## Not verified in this environment

- Live Supabase email/password authentication, email delivery, and workspace creation.
- Live Google OAuth (not exposed as a control because it is not configured here).
- A production deployment behind the user's actual `.env` values.

The browser signup assertions use the repository's mocked API harness; they verify front-end flow and payload construction, not a real Supabase signup or email delivery.

## Preview screenshots

- `docs/qa/screenshots/clickup-inspired-auth/login-email-step-1440.png`
- `docs/qa/screenshots/clickup-inspired-auth/login-password-step-1440.png`
- `docs/qa/screenshots/clickup-inspired-auth/login-password-step-390.png`
- `docs/qa/screenshots/clickup-inspired-auth/signup-email-step-1440.png`
- `docs/qa/screenshots/clickup-inspired-auth/signup-employee-workspace-step-1440.png`
- `docs/qa/screenshots/clickup-inspired-auth/signup-employee-workspace-step-390.png`


The onboarding preferences are informational only and never change workspace roles or permissions. Existing accounts see the questions once if they have not completed them; completed accounts continue directly into E2M. Apply migration 010 before using this flow against Supabase.
