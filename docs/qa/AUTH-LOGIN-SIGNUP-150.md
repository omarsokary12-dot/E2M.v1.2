# E2M Login and Sign-up Verification — 150 Tests

Date: 2026-12-26

## Changes applied

- Signup no longer requires a profile photo. The photo is optional and its browser size limit now matches the server and private Storage bucket limit (2 MB).
- Auth account creation no longer depends on the optional avatar Storage upload or service-role profile enrichment succeeding. If those optional operations are unavailable, the account is kept; the server returns `setup.avatarSaved` and `setup.preferencesSaved` flags.
- Employee invitation validation now excludes `I` and `O`, matching the alphabet used by `public.generate_invite_code()` in migration `002_multi_tenant.sql`.
- The login UI distinguishes rejected credentials from the case where credentials were accepted but E2M could not load the authenticated user's workspace context.
- Sign-up confirmation copy now says explicitly that email confirmation must happen before sign-in when Supabase requires it.
- Login and signup choice cards now use dark text on warm-cream backgrounds. Native select menus are forced to light color-scheme with dark readable option text; focus states remain visible.

## Important behavior

Email confirmation is not bypassed. When Supabase Auth email confirmation is enabled, the signup API correctly returns `needsConfirmation: true` without creating an authenticated browser session. The user must open the confirmation email before logging in. A missing confirmation email is a Supabase Auth / SMTP / redirect configuration issue and cannot be verified from this local source archive.

The project is configured for account creation via Supabase Auth using the anon key. Profile photo and onboarding-profile persistence are supplementary server-role operations; their failure no longer deletes the newly created Auth user. The `check_invite_code` RPC is invoked with the anon key because migration `002` explicitly grants that read-only validity check to `anon` and `authenticated`.

## Test command

```powershell
npm run test:auth-150
```

The 150 tests cover password boundaries, email validation parity, invitation-code formats, safe signup-error mapping, strict session-cookie parsing, onboarding input validation, auth route wiring, optional avatar persistence, and CSS text contrast.

## Result

`150` passed · `0` failed · `0` skipped.

The tests are local Node.js unit/contract tests. They do **not** authenticate against the user's live Supabase project, send real confirmation emails, or create/delete real Auth users. The active archive does not contain `.env` secrets and no live Supabase connection was available during this run. To verify live signup/login, run the updated app with the user's own `.env` and test a new address that can receive the confirmation email.
