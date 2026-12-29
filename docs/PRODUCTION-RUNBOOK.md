# Production rollout runbook

Steps marked done were done with the owner's approval. Both Production deployments exist (2026-12-27); what remains is the owner's decisions and the manual checks listed at the end. Every step that changes production needs the owner's explicit approval first. No secrets are written in this file; connection strings are typed only at hidden prompts.

## Facts this plan relies on
- Production database: Neon branch `production`. It has migrations `001` and `002` (applied 2026-12-27, schema identical to `dev` and `schema-test`) and no data or users. Its `freshloop_app` password was reset by the owner and stored only as the Production `DATABASE_URL` in Vercel.
- Production auth: its own Neon Auth instance (`ep-purple-recipe...`), separate from Dev and `schema-test`.
- Vercel: `freshloop-backend` (domain `freshloop-backend.vercel.app`) and `freshloop-app` (domain `freshloop-app-bice.vercel.app`). `main` never auto-deploys (`vercel.json` plus the Ignored Build Step), so each Production deployment is made by hand.
- **The Production addresses are public.** Deployment Protection is set to "all except custom domains", and in practice it protects the immutable deployment URLs and every Dev and Preview URL (they redirect to a Vercel login) but **not** the project's Production aliases: `freshloop-app-bice.vercel.app` and `freshloop-backend.vercel.app` answer 200 to anyone, checked on 2026-12-27 from a plain request without a login. A phone or browser can use the Production app without a custom domain. (An earlier version of this page said the opposite; that was wrong.) What protects the data is the Neon Auth token required on every data route and the row-level security, not the Vercel wall.
- **Because Production is public:** sign-up is open and email verification is off, so anyone can create an account, and the Production API is limited only by one Vercel Firewall rule of 100 requests per minute per IP on `/api/` (added 2026-12-27); sign-up itself is not throttled. Both are accepted for the academic MVP.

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

## Demo readiness (for the lecturer's demonstration)
Status on 2026-12-29: the Production site is live and was **not redeployed**. Since the live builds (frontend `e278ba0`, backend `fb239f5`) only `app/package-lock.json` (build tooling) and docs changed, so a redeploy would add risk and no benefit.

- **Live addresses:** frontend `https://freshloop-app-bice.vercel.app`, API `https://freshloop-backend.vercel.app` (both public). `/api/health` returns `{"ok":true}`.
- **Check that it is up** (read-only, no account): open the frontend address, and open `https://freshloop-backend.vercel.app/api/health`. A data route such as `/api/items` must answer 401 without a token.
- **Path that has been tried by hand on the live site and checked in the database:** create an account, add an item, change its quantity, discard it with a reason, sign out and sign in again. Sign-up is open, so use a demo address.
- **Not verified, so do not claim it in the demo:** VoiceOver or TalkBack use, the native iOS or Android app, and signing up as a second person on the live site (all pending, see `TEST-RESULTS.md`). The receipt-scan, voice and assistant screens were not tested against Production in this project's recorded tests.
- **Test data in Production** (kept at the owner's request, nothing deleted): three test accounts, 3 households and 4 items (2 active, 2 wasted). They are separate households, so a demo account sees none of it.
- **Do not on Production:** run migrations, the integration test or the end-to-end test without a throwaway account and the owner's approval, or redeploy unless something is broken.
- **If the frontend misbehaves** (owner's approval needed): the previous Production deployments are still READY, so `vercel rollback` can return to `freshloop-j17gqwbyc` (`4b964ec`, the build with the security headers, but still with the old device-upload behaviour) or to `freshloop-2atu37x8l` (`fe68060`). Or redeploy from `main` with `vercel deploy --prod` from the repository root. The backend has not needed a change since `fb239f5`.
## Remaining (owner)
- **Pending tests:** the manual checks that were not performed (VoiceOver on an iPhone, an iPhone Safari pass, signing up as a second person on the live site, the owner's confirmation about eggs and milk) are listed with reasons under Pending tests (not performed) and known limits in TEST-RESULTS.md. They are not claimed as passed.
- ~~Release the fixes from PR #8 (sign-out race, HTTPS rule) to Production~~ **Done 2026-12-27:** PR #9 was merged into `main` as `fe68060` and the frontend was redeployed from it with `vercel deploy --prod` from the repository root (deployment `freshloop-2atu37x8l`). The backend needed no redeploy.
- Optional re-test of the account flows on the live frontend build. Registration, login, adding an item, editing, discarding and signing out then signing up as a second person were tried by hand on 2026-12-29 on `localhost` against `schema-test` and passed; they were not repeated on the live site, apart from the owner's test of 2026-12-29 (a new account, adding an item, signing out and back in: passed), and on the live site the owner also edited and discarded items and switched between two accounts (checked in the database; that it was one device is the owner's report). Signing up as a second person on the live site was not tried. Use fake addresses, and delete the test accounts and their data afterwards.
- Decide on the minimum security fixes proposed in [`SECURITY.md`](SECURITY.md) (reviewed 2026-12-27): (1) ~~one Vercel Firewall rate-limit rule on `/api/*`~~ **done 2026-12-27** (100 requests per minute per IP), (2) ~~four security headers on the frontend~~ **done 2026-12-27** (PR #13 and #14, frontend redeployed from `main` at `4b964ec`), (3) accept the open sign-up and the unthrottled sign-up for the academic MVP (email verification needs a code-entry screen in the app first), (4) ~~turn off "Allow localhost" on the Production auth~~ **done 2026-12-29** (a native Production build must set `EXPO_PUBLIC_AUTH_ORIGIN` to `https://freshloop-app-bice.vercel.app`, and the Production end-to-end test needs `E2E_ORIGIN` set the same way). Each Production change needs the owner's approval.
- Optional: a custom domain. It is no longer needed for access.
- The built-in `/security-review` ran on 2026-12-29 but had an empty diff to review, so the code in `main` was read directly (see `TEST-RESULTS.md`). A full automated run over the whole code base has not been done.
- **Deferred and untested:** the native iOS app on a physical device, and VoiceOver or TalkBack. They are documented as untested in `TEST-RESULTS.md` and `SECURITY.md`.
- The backup branch `backup-production-pre-002` is kept (owner's decision, 2026-12-27).
- ~~Redeploy the frontend after `fix/no-automatic-device-upload` is merged~~ **Done 2026-12-29:** deployment `freshloop-hbgfsb048` from `main` at `e278ba0`. The owner's browser test on the live site passed: a new account started empty, and its item survived a sign-out and sign-in. The two test accounts and their 3 items (including eggs and milk in the first one) are still in Production; removing them needs the owner's approval.

## Rollback
- Database: restore the snapshot from step 1.
- Backend or frontend: `vercel rollback` to the previous deployment, or remove the Production deployment from the Vercel dashboard.
