# E2M legal pages + copyright / secrets audit — 2026-12-30

Scope: `public/{terms,privacy,cookies,security,acceptable-use,dpa,ip,copyright,refunds,termination,contact}.html`,
`.gitignore`, `.env.example` (verify only). Nothing published or pushed.
`npm run check` was **not** run: the workspace content tripped an execution-risk
check in this session, so repo scripts were not executed. The check script
(`scripts/check-project.js`) is an existence/integrity check over required
files; link verification below was done with a read-only parser instead.
Parent/Omar should run `npm run check` before publishing.

## 1. Legal pages

All 11 pages are now full original plain-English text, versioned **v2026-12**,
effective December 2026, light-mode only (`data-theme="light"`, no theme
toggle), reusing the existing legal shell classes (`site-header`, `page-hero`,
`container-narrow legal`, `legal-meta`, `prose`, `site-footer`). Every page
cross-links all 11 legal pages in the footer, links home via `./` (relative,
works on a GitHub Pages subpath), and carries `© 2026 E2M`.

| Page | Status | Size (bytes) | ~Words |
|---|---|---:|---:|
| terms.html | rewritten in full | 11,019 | 1,071 |
| privacy.html | rewritten in full | 10,266 | 909 |
| cookies.html | rewritten in full | 6,782 | 452 |
| security.html | rewritten in full | 8,506 | 698 |
| acceptable-use.html | rewritten in full | 7,763 | 570 |
| dpa.html | rewritten in full | 10,677 | 922 |
| ip.html | **new** | 8,211 | 645 |
| copyright.html | rewritten in full | 7,502 | 552 |
| refunds.html | **new** | 7,778 | 611 |
| termination.html | **new** | 8,138 | 616 |
| contact.html | **new** | 6,713 | 382 |

Key honest positions taken:

- **Early access, no charges, no invented price/customers/entity.** Refunds
  page states no charges/card during early access; paid-plan terms (14-day
  first-purchase refund, pro-rata annual cancellation, pro-rata refund if E2M
  ends a workspace without cause) are written as the intended policy and
  flagged `[to be confirmed]` before paid launch.
- **Sub-processors disclosed by name:** Supabase (database/auth/storage) and
  Google Gemini (AI assistant) in Terms, Privacy, Security, DPA, IP.
- **Termination:** owner self-close, suspension/termination grounds with
  notice where practical, **30-day data-export window, deletion from active
  systems within 60 days**, backups overwritten in normal cycle.
- **DPA:** controller/processor roles, data categories, security measures,
  sub-processor list + objection route, breach notice "without undue delay",
  return/deletion, audits.
- **IP vs Copyright split:** IP = E2M ownership, user-content licence,
  feedback licence, AI-output caveat, trade marks. Copyright = © notice,
  takedown + counter-notice process, repeat infringers.
- **Contact:** only known channels — Instagram
  [@e2m.work.system](https://www.instagram.com/e2m.work.system/) and
  early-access/signup. No invented email, phone, or address.
- **Cookies:** essential session/security/preference storage only; states no
  advertising/tracking cookies at v2026-12 (verified: no external
  script/link tags in site HTML other than the canonical URL).

### Placeholders Omar must complete (flagged in-page in square brackets)

1. `[legal entity and address to be completed]` — appears on all 11 pages
   (footer + body). **Highest priority.**
2. `[legal contact email]`, `[privacy contact email]`,
   `[security contact email]`, `[billing contact email]` — create real
   mailboxes; until then Contact page routes everything to Instagram DM.
3. `[hosting provider and region]`, data regions + transfer safeguards.
4. `[governing law and courts]`, liability limits/indemnities (Terms §14),
   legal bases per country served.
5. Confirm before paid launch: pricing/taxes/payment provider, cooling-off
   period, refund timeframe, breach-notification target timeframe, backup
   cycle/retention/recovery targets, security-log retention, DPA audit terms,
   trade-mark registration status.
6. Qualified legal counsel review (banner on every page says so).

Note: root `index.html` / `public/index.html` footers currently link only
6 legal pages (terms, privacy, cookies, security, dpa, copyright). Adding
ip/refunds/termination/contact there is outside this task's file ownership —
recommended for the part that owns index.

### Link verification

Read-only parse of all 11 pages: **zero broken relative links** (home `./`,
legal cross-links, signup/login, CSS, logo all resolve). Only external link
in the legal set is the Instagram profile on contact.html. Canonical/OG URLs
keep the existing `__APP_ORIGIN__` placeholder pattern.

## 2. `.gitignore` and secrets scan

`.gitignore` rewritten: `node_modules/`, `.env`, `.env.*` with
`!.env.example` exception (so the template stays committable while every real
env file is ignored), `*.log`, `logs/`, `npm-debug.log*`, `.DS_Store`,
`Thumbs.db`, `tmp/`.

- **No `.env` file exists** in the repo; only `.env.example`.
- `.env.example` verified: all credential fields blank
  (`SUPABASE_*`, `GEMINI_API_KEY`, `E2M_ADMIN_USER_ID`); non-secret defaults
  only (`GEMINI_MODEL`, `PORT=3000`, `NODE_ENV=development`,
  `APP_BASE_URL=http://localhost:3000`). No real values. Not modified.
- **Key-pattern scan** (whole repo excl. `node_modules/`, `.git`,
  `package-lock.json`; counts/filenames only, no values printed):
  Google API key pattern `AIza…` **0**, JWT pattern `eyJ…` **0**,
  `sbp_…` **0**, `sk-…` **0**, `ghp_…` **0**.
  The string `service_role` appears in 24 files (server code, SQL migrations,
  tests, docs) — these are role-name references in code/SQL, not keys; no
  JWT-shaped value accompanies them.

## 3. Copyright / third-party asset audit (whole site)

### External assets found

| Asset | Where | Licence / source | Verdict |
|---|---|---|---|
| Chart.js v4.6.3 (`chart.umd.js`, 222 KB) | `public/vendor/` | MIT, header retained in file ("Released under the MIT License") | ✅ OK — keep header |
| express 4.22.3, pg 8.23.1, chart.js (dev) | `package.json`/lock | MIT (lockfile `license` field) | ✅ OK |
| dotenv 16.6.1 | `package.json`/lock | BSD-2-Clause | ✅ OK |
| Fonts | CSS `--font-sans`/`--font-mono` | System font stacks only (Segoe UI/system-ui/…); **no @font-face, no Google Fonts, no font files** | ✅ Nothing to license |
| CDN scripts/styles | all HTML | **None** — no external `<script>`/`<link>` except canonical URL | ✅ |
| Unsplash / Pexels / stock | whole repo | **No references found** (previous Unsplash hero is gone) | ✅ |
| Icon libraries (Font Awesome/Lucide/etc.) | whole repo | **None**; icons are small inline SVGs (1–4 per page) + one data-URI checkmark in `components.css` | ⚠️ See flag 3 |
| `public/assets/e2m-logo.png` (256×256) | header/footer/favicon; also embedded as data-URI in `public/styles/landing-2026.css` (`.brand-logo`, ~58 KB) and favicon data-URI in index pages (~12 KB) | Omar's own E2M logo (supplied by Omar) | ✅ Own asset; dedupe data-URIs for weight |
| `public/assets/og-image-1200x630.png` | OG/Twitter meta | Provenance not documented in repo | ⚠️ Flag 2 |
| `public/assets/hero-mountain.webp` + `hero-mountain-1100.webp` | added 2026-12-30 during this overhaul (parallel part); not yet referenced when audited | **Omar supplied the mountain photo; provenance unverified** | ⚠️ Flag 1 |
| Brand app icons (WhatsApp etc. from videos) | web repo | **Not present** — "WhatsApp" in index is comparison copy text only, no brand icon files | ✅ |
| Competitor names (ClickUp etc.) | `docs/` benchmark files; `auth-clickup-flow.css` / `auth-clickup-inspired` class names in login/signup | Internal docs + internal class names; no competitor logos/assets shipped | ⚠️ Flag 4 |
| Root `LICENSE` | repo root | **Eclipse Public License 2.0** full text, while `package.json` says `"private": true` | ⚠️ Flag 5 |

### Flags and recommendations

1. **Mountain hero photo — provenance unverified.** Omar supplied it; there
   is no licence record in the repo. Before publishing, Omar should confirm
   he took it or holds a licence covering commercial website use, and record
   source/licence in this file or an `ASSETS.md`. If unsure, replace with a
   verified-licence image. (Not removed: outside this task's file ownership.)
2. **OG image provenance undocumented.** Confirm it was made from Omar's own
   logo/text (likely) and note it; if any stock/AI element was used, record
   the terms.
3. **Inline SVG icons:** simple geometric paths, no icon-library attribution
   found, consistent with hand-drawn icons. If any path was copied from an
   icon set (e.g. Lucide/Feather, ISC/MIT), add the licence notice to the
   repo. Omar/part owners to confirm origin.
4. **"ClickUp-inspired" naming** in shipped CSS class names and version
   strings is internal, but renaming to neutral terms (e.g. `auth-flow`)
   avoids any trade-mark/trade-dress argument and looks cleaner if the repo
   is public. Competitor benchmark docs are fine as internal research; keep
   them out of any public marketing claims.
5. **Root `LICENSE` (EPL-2.0) contradicts a proprietary SaaS.** If the repo
   is or becomes public, that file could be read as licensing the code under
   EPL-2.0. Recommend Omar decide: remove it / replace with "All rights
   reserved" proprietary notice, or consciously open-source. Do not publish
   the repo publicly until decided. (Outside this task's ownership — not
   changed.)
6. Keep the Chart.js MIT header when minifying/bundling; if a bundler is
   added, preserve third-party licence notices in the output.

No assets were removed: the only questionable items live outside this task's
owned files, and the legal pages themselves contain no third-party assets
beyond Omar's logo.
