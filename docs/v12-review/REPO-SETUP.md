# E2M.v1.2 — private repo setup

GitHub was not connected in the build environment, so this repo is local-only and NOT yet pushed. No remote URL exists yet.

## Option A — GitHub CLI (on a machine logged in as Omar)
```bash
cd E2M-Lumina-Auth-Fix
gh repo create E2M.v1.2 --private --source=. --remote=origin --push
gh repo view --json visibility   # must print PRIVATE
```

## Option B — Muse GitHub connector
1. Connect GitHub: https://agent.meta.ai/connectors/connect/github
2. Create a **private** repository named `E2M.v1.2`, select it for the Muse GitHub App, then ask Muse to push this folder and verify visibility is Private.

## Safety checks before pushing
- `.env` and `node_modules/` are gitignored; never commit real secrets.
- Confirm the repository visibility reads **Private** before the first push.
