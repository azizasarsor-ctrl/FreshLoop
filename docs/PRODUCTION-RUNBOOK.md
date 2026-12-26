# Production rollout runbook

Nothing here has been done. Every step that changes production needs the owner's explicit approval first. No secrets are written in this file; connection strings are typed only at hidden prompts.

## Facts this plan relies on
- Production database: Neon branch `production`. It has the baseline schema (migration `001`), no migration `002`, and no data or users. Its `freshloop_app` password is unknown to everyone and must be reset before the backend can use it.
- Production auth: its own Neon Auth instance (`ep-purple-recipe...`), separate from Dev and `schema-test`.
- Vercel: `freshloop-backend` (domain `freshloop-backend.vercel.app`) and `freshloop-app` (domain `freshloop-app-bice.vercel.app`). `main` never auto-deploys (`vercel.json` plus the Ignored Build Step), so each Production deployment is made by hand.
- **Deployment Protection is set to "all except custom domains", so even the Production `*.vercel.app` URLs ask for a Vercel login.** A phone or a visitor's browser cannot pass that, so the Production app is reachable by real users only through a **custom domain** or after the owner changes the protection setting. This is the owner's decision; this runbook does not change it.

## Steps

| # | Step | Who | Needs approval |
|---|---|---|---|
| 1 | Snapshot `production` in Neon (rollback point) | Claude | yes (production) |
| 2 | Apply `backend/db/migrations/002_app_alignment.sql` to `production` in one transaction, then verify: 11 tables, row-level security on all, `food_items_state` view, migration columns, still 0 rows | Claude | yes (production) |
| 3 | Reset `freshloop_app`'s password on the `production` branch (Neon console), copy the pooled string | owner | n/a |
| 4 | Set Production variables on `freshloop-backend`: `DATABASE_URL` (secret, hidden prompt), `NEON_AUTH_URL` (production auth URL), `ALLOWED_ORIGINS` (the production frontend origin) | owner for `DATABASE_URL`, Claude for the public ones | yes |
| 5 | Set Production variables on `freshloop-app`: `EXPO_PUBLIC_API_URL`, `EXPO_PUBLIC_NEON_AUTH_URL` | Claude | yes |
| 6 | Deploy the backend to Production from `main`'s code (`vercel deploy --prod` in `backend`) and run the unauthenticated checks | owner or Claude | yes (production deploy) |
| 7 | Add the production frontend origin to the production Neon Auth trusted origins | Claude | yes (production) |
| 8 | First deployment of `freshloop-app` to Production (`vercel deploy --prod` in `app`). Its first deployment is always a Production deployment | owner or Claude | yes (production deploy) |
| 9 | Pull request `dev` into `main`, reviewed and merged by the owner. This only moves code; `main` does not deploy by itself | owner | yes (main) |
| 10 | Run `npm run test:e2e` against the Production URL with a throwaway account, then delete that account and its data | owner, Claude cleans up | yes |

Order note: deploy from the code that will be in `main`, so do step 9 before steps 6 and 8, or deploy the same `dev` commit that is merged.

## Rollback
- Database: restore the snapshot from step 1.
- Backend or frontend: `vercel rollback` to the previous deployment, or remove the Production deployment from the Vercel dashboard.
