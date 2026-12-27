# E2M Onboarding Stepper + Dark Glass UI — 2026-12-22

## What changed

- Signup personalization now presents five independent question screens instead of a single combined survey panel.
- Existing-user welcome onboarding presents the same five questions one at a time.
- Single-select persona and use-case choices advance after a short pause; team-size selection also advances. Multi-select interests remain on screen and require Continue. The final referral question stays visible until the user saves.
- Back navigation preserves previously selected answers.
- Each active panel updates `aria-hidden` and `inert`, and heading text is announced through `aria-live`.
- Step panels and headings use a short entrance motion. Selected cards use a subtle selection animation, hover/press response, and brighter teal glass state.
- The onboarding surfaces use a deep navy/indigo gradient with soft teal/coral/violet glows and translucent glass cards. Text and options use high-contrast light colors; this is not a flat black or white theme.
- Mobile action buttons now use the full available width when the Back control is hidden.
- Signup now loads the shared first-run choice layout stylesheet. This fixes radio inputs appearing as large controls and cards collapsing on mobile.
- Horizontal overflow is clipped at the onboarding shell; checked at 320, 360, 390, 768, 1024 and 1440 CSS pixels.
- The existing profile persistence endpoint and account creation API payload remain unchanged. Preferences are informational and do not grant access permissions.

## Browser verification (Chromium)

| Suite | Passed assertions |
|---|---:|
| Existing-user Welcome flow | 13/13 |
| Signup personalization flow | 12/12 |
| Responsive layout (both pages × six widths) | 12/12 |
| Reduced-motion behavior | 2/2 |
| **Total** | **39/39** |

The browser flows used the project's local mock API, not a live Supabase project. No real account, confirmation email, or database write was created during these checks.

## Unit and project checks

- `npm run test:unit`: 217 passed, 0 failed, 0 skipped.
- `npm run check`: project structure and hygiene passed. The check reported that Supabase and Gemini were not configured in this local environment.
- `node --check public/shared/pages/signup.js`: passed.
- `node --check public/shared/pages/welcome.js`: passed.

## Re-running the browser checks

Run each suite separately from the project root:

```powershell
npm run test:onboarding-welcome
npm run test:onboarding-signup
npm run test:onboarding-responsive
npm run test:onboarding-motion
```

The Python browser harness requires Playwright and Chromium to be installed.
