# Production rollout runbook

Steps marked done were done with the owner's approval. Both Production deployments exist (2026-12-27); what remains is the owner's decisions and the manual checks listed at the end. Every step that changes production needs the owner's explicit approval first. No secrets are written in this file; connection strings are typed only at hidden prompts.

## Facts this plan relies on
- Production database: Neon branch `production`. It has migrations `001` and `002` (applied 2026-12-27, schema identical to `dev` and `schema-test`) and no data or users. Its `freshloop_app` password was reset by the owner and stored only as the Production `DATABASE_URL` in Vercel.
- Production auth: its own Neon Auth instance (`ep-purple-recipe...`), separate from Dev and `schema-test`.
- Vercel: `freshloop-backend` (domain `freshloop-backend.vercel.app`) and `freshloop-app` (domain `freshloop-app-bice.vercel.app`). `main` never auto-deploys (`vercel.json` plus the Ignored Build Step), so each Production deployment is made by hand.
- **Deployment Protection is set to "all except custom domains", so even the Production `*.vercel.app` URLs ask for a Vercel login.** A phone or a visitor's browser cannot pass that, so the Production app is reachable by real users only through a **custom domain** or after the owner changes the protection setting. This is the owner's decision; this runbook does not change it.

## Steps

| # | Step | Who | Needs approval |
|---|---|---|---|
| 1 | ~~Snapshot `production` (rollback point)~~ **Done 2026-12-27** as the backup branch `backup-production-pre-002` (the snapshot limit was reached) | Claude | done |
| 2 | ~~Apply migration `002` to `production` and verify~~ **Done 2026-12-27**, verified identical to `dev` | Claude | done |
| 3 | Reset `freshloop_app`'s password on the `production` branch (Neon console), copy the pooled string. **Done by the owner 2026-12-27** (the first attempt reset the `dev` role by mistake and was redone) | owner | done |
| 4 | Production variables on `freshloop-backend`: `NEON_AUTH_URL` and `ALLOWED_ORIGINS` **set 2026-12-27**; `DATABASE_URL` (secret) **set by the owner 2026-12-27**, Production only, after the password reset on the `production` branch; proven by the first Production health check | owner for `DATABASE_URL` | done |
| 5 | Production variables on `freshloop-app`: `EXPO_PUBLIC_API_URL`, `EXPO_PUBLIC_NEON_AUTH_URL` **set 2026-12-27** | Claude | done |
| 6 | Deploy the backend to Production from `main`'s code (`vercel deploy --prod` in `backend`) and run the unauthenticated checks. **Done 2026-12-27** (8 of 8 checks pass) | Claude | done |
| 7 | Production frontend origin added to the production Neon Auth trusted origins **2026-12-27** | Claude | done |
| 8 | First deployment of `freshloop-app` to Production (`vercel deploy --prod` in `app`). Its first deployment is always a Production deployment. **Done 2026-12-27** from `main` `fb239f5` | Claude | done |
| 9 | Pull request `dev` into `main`, reviewed and merged by the owner. This only moves code; `main` does not deploy by itself. **Done 2026-12-27** (PR #5, merge commit `fb239f5`) | owner | done |
| 10 | Run `npm run test:e2e` against the Production URL with a throwaway account, then delete that account and its data. **Done 2026-12-27**: 2 of 2 and the 11-check smoke script pass; the account and its data were deleted | owner, Claude cleans up | done |

Order note: the deployments were made after step 9, from the code in `main`.

## Remaining (owner)
- Decide how real users reach Production: a custom domain, or a change to Deployment Protection. Until then the Production URLs ask for a Vercel login.
- Run the built-in `/security-review` after restarting the Claude app, a phone test, and VoiceOver or TalkBack.
- Optional: delete the backup branch `backup-production-pre-002` once the release is accepted.

## Rollback
- Database: restore the snapshot from step 1.
- Backend or frontend: `vercel rollback` to the previous deployment, or remove the Production deployment from the Vercel dashboard.
