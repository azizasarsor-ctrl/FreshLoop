# Environments, hosting and CLI comparison

FreshLoop runs on **Vercel** (hosting) and **Neon** (Postgres and authentication). This page defines the Dev and Production environments, records what is already configured and what still needs an owner's approval, and shows that the same technical requirements the lecturer demonstrates with Railway CLI and Neon CLI are met without migrating.

Nothing on this page contains a secret. Hostnames, project ids and connection strings are deliberately left as placeholders.

## 1. The environments

| | **Production** | **Dev** | **Tests / CI** |
|---|---|---|---|
| Git branch | `main` | `dev` | pull request branches |
| Backend (Vercel project `freshloop-backend`, root `backend`) | Production deployment | Preview deployment of branch `dev` | none |
| Frontend (Vercel project `freshloop-app`, root `app`, Expo web export) | Production deployment | Preview deployment of branch `dev` | none |
| Database | Neon branch `production` | Neon branch `dev` | Neon branch `schema-test` (synthetic data) |
| Authentication | Neon Auth of `production` | Neon Auth of `dev` | Neon Auth of `schema-test` |
| Database role used by the API | `freshloop_app` (restricted, row-level security) | `freshloop_app` of the `dev` branch | `freshloop_app` of `schema-test` |
| Protection | Production domain is public; the API still requires a Neon Auth token | Deployment Protection **on** | n/a |

Isolation: a Neon branch is a separate copy-on-write database with its own roles, passwords and Neon Auth instance, so Dev can never read or change Production data, and a Production secret is never used in Dev. Each Vercel environment carries only its own variables.

## 2. Environment variables

Set them in Vercel (**Project Settings > Environment Variables**) or with the script in section 5. Never commit them.

**Backend project `freshloop-backend`**

| Variable | Production | Preview, branch `dev` | Preview, all other branches |
|---|---|---|---|
| `DATABASE_URL` (secret) | `production` branch, role `freshloop_app`, pooled | `dev` branch, role `freshloop_app`, pooled | `schema-test` branch, role `freshloop_app`, pooled |
| `NEON_AUTH_URL` | production Neon Auth URL | dev Neon Auth URL | schema-test Neon Auth URL |
| `ALLOWED_ORIGINS` | production frontend origin | dev frontend origin | empty |

Branch-specific Preview values override the general Preview values with the same name, so only the `dev` branch needs its own set.

**Frontend project `freshloop-app`** (all public values, baked in at build time)

| Variable | Production | Preview, branch `dev` |
|---|---|---|
| `EXPO_PUBLIC_API_URL` | production backend URL | dev backend URL |
| `EXPO_PUBLIC_NEON_AUTH_URL` | production Neon Auth URL | dev Neon Auth URL |

## 3. Status

| Item | Status |
|---|---|
| Neon branches `production`, `schema-test` | Exist |
| Neon branch `dev` (empty, migration `002` applied, 11 tables, row-level security on all) | **Created and verified** |
| Neon Auth per branch | Exists for all three, each with its own URL |
| Vercel project `freshloop-backend` | Exists. Root Directory `backend`, GitHub connected, Production Branch `main`, Ignored Build Step skips Production builds. Preview variables without a branch point at `schema-test`; branch `dev` has its own `DATABASE_URL` (secret), `NEON_AUTH_URL` and `ALLOWED_ORIGINS` |
| Dev backend deployment | **Live** as a Preview of branch `dev` (stable URL `freshloop-backend-git-dev-fresh-loop.vercel.app`). Unauthenticated checks pass (9 of 9) and the 11-check smoke script passes (11 of 11). The authenticated end-to-end test passes 2 of 2 on Dev (run twice, the second time after the Dev database password was replaced); the test account and its data were deleted afterwards |
| Vercel project `freshloop-app` (frontend) | **Created and configured.** Root Directory `app`, GitHub connected, Ignored Build Step as above, branch `dev` and Production variables `EXPO_PUBLIC_API_URL` and `EXPO_PUBLIC_NEON_AUTH_URL`. Pushes to `dev` and to feature branches build as Previews (READY); no Production deployment exists, and one needs owner approval. A browser cannot use the protected Dev backend from the Dev frontend while Deployment Protection is on |
| Neon Auth on `dev` | Trusts the Dev frontend origin `https://freshloop-app-git-dev-fresh-loop.vercel.app` (and `localhost`) |
| Migration `002` on production | **Applied 2026-12-27** with the owner's approval, after a backup branch (`backup-production-pre-002`). Verified identical to `dev`: 11 tables, row-level security on all, new columns, `food_items_state` view, 0 rows, restricted `freshloop_app` role unchanged |
| Production variables | **Public ones set 2026-12-27 (owner-approved):** backend `NEON_AUTH_URL` and `ALLOWED_ORIGINS` (`https://freshloop-app-bice.vercel.app`); frontend `EXPO_PUBLIC_API_URL` (`https://freshloop-backend.vercel.app`) and `EXPO_PUBLIC_NEON_AUTH_URL`. The production Neon Auth trusts the frontend origin. Backend `DATABASE_URL` was set by the owner (secret, Production only) after resetting the `production` `freshloop_app` password; the timestamps match, and it is proven only by the first Production deployment's health and end-to-end checks |
| Production deployments | **Both made 2026-12-27 with the owner's approval**, from `main` at `fb239f5` (`vercel deploy --prod` from the repository root): backend `freshloop-backend.vercel.app`, frontend `freshloop-app-bice.vercel.app`. The backend passed 8 of 8 unauthenticated checks, the end-to-end test (2 of 2) and the 11-check smoke script; the test account and its data were deleted. Both Production aliases are public (200 without a Vercel login, checked 2026-12-27); the immutable deployment URLs and all Dev and Preview URLs are protected. The data is protected by the Neon Auth token on every data route and by row-level security |
| Frontend redeploy | **2026-12-27, owner-approved:** the frontend was redeployed from `main` at `fe68060` (PR #9) to ship the sign-out and HTTPS fixes from PR #8, replacing the build from `fb239f5`. The backend stays on its `fb239f5` build, which needs no change. The live bundle was checked anonymously: it points at the Production API and auth only and holds no Dev, `schema-test`, local or hotspot address and no secret |
| Frontend redeploy with security headers | **2026-12-27, owner-approved:** the frontend was redeployed from `main` at `4b964ec` (PR #14) to add `nosniff`, `X-Frame-Options: DENY`, a strict referrer policy and a Permissions-Policy (camera and microphone for its own origin only). Verified anonymously on the live site. The backend stays on `fb239f5` |
| Frontend redeploy without device upload | **2026-12-29, owner-approved:** the frontend was redeployed from `main` at `e278ba0` (PR #24) so that items saved in a browser by an older build are never uploaded into an account (PR #23). It replaces the build from `4b964ec`; the backend stays on `fb239f5`. Verified anonymously (headers, bundle, API) and by the owner's browser test on the live site |
| API rate limit | **2026-12-27, owner-approved:** one Vercel Firewall rule on the `freshloop-backend` project: `/api/` paths, 100 requests per minute per IP, fixed window, 429 over the limit. It applies to Production and to Previews of that project. Verified with a 130-request burst (100 x 200, then 429) |
| Later production deployments | Still manual (`vercel deploy --prod`, from the repository root because of the Root Directory) and need the owner's approval; a push or merge to `main` does not deploy |
| Git connection for automatic deployments | **Connected** for both projects. `main` never auto-deploys (`vercel.json` and the Ignored Build Step) |

## 4. How branches map to environments on Vercel

Source: Vercel docs, *Environments* (`vercel.com/docs/deployments/environments`).

- Pushing to the project's **production branch** (`main`) creates a Production deployment; every other branch and every pull request creates a **Preview** deployment.
- A persistent Dev environment on any plan: push to `dev`, give that branch's Preview deployments their own variables (**branch-specific Preview variables**) and use the branch-specific URL, which always points to the latest `dev` deployment. **Custom environments** (a named `dev` or `staging` environment with branch tracking and its own domain) are a Pro or Enterprise feature; the branch approach needs no upgrade.
- **The first deployment of a new Vercel project is always a Production deployment**, even from the CLI without `--prod` and even from another branch. So the first deployment of `freshloop-app` must be made on purpose, with production variables set, after approval. `freshloop-backend` already had its first deployment (it has no database settings and cannot reach any database).
- Connecting the GitHub repository makes every later push deploy automatically (`main` to Production). That is why the Git connection waits for approval.

**Branch-specific variables need a connected Git repository.** `vercel env add ... --git-branch dev` fails with "does not have a connected Git repository" until the project is connected to GitHub (Project Settings > Git > Connect). Connecting changes behaviour, so prepare for it first:

- Set **Root Directory** to `backend` (backend project) or `app` (frontend project) before the first Git-triggered build; the repository root holds both folders.
- Both `vercel.json` files contain `"git": { "deploymentEnabled": { "main": false } }`, so a push or merge to `main` does **not** create a Production deployment. Production is deployed only on purpose (`vercel deploy --prod`) after the owner approves, and this setting is removed from `vercel.json` only when Production auto-deploy is wanted.
- Every other branch (`dev`, feature branches, pull requests) deploys as a **Preview** and, with Deployment Protection on, is reachable only with a Vercel login or the bypass header.
- Preview variables without a branch (currently `schema-test`) still apply to feature-branch Previews; the branch-specific `dev` values override them for `dev` only.

**Known limitation, stated plainly.** With Deployment Protection on, every request to a Preview deployment must carry a Vercel login or the bypass header. A browser or phone app cannot send either to the Dev API, so an interactive Dev frontend cannot call a protected Dev backend. While protection stays on:

- automated checks reach the Dev API with the `x-vercel-protection-bypass` header (`backend/scripts/preview-checks.ps1`);
- interactive testing uses the local API (`npm run dev` in `backend`) with the web build on `localhost`.

If the team later wants an interactive Dev frontend, the owner decides whether to turn protection off for the Dev backend only. The API still requires a valid Neon Auth token on every data route, and only `/api/health` is open.

## 5. Runbook (CLI)

All commands are safe to run in a personal terminal; secrets are typed at a hidden prompt, never put in the command line.

```bash
# one-time installs (optional: the Neon Console and the Neon connector do the same)
npm i -g neonctl vercel      # the CLIs are called `neon` and `vercel`
vercel login
neon auth
```

```bash
# Dev database (already created; shown for completeness)
neon branches create --name dev --parent production
neon branches list
neon connection-string dev --role-name freshloop_app --pooled     # reset the role's password first
```

```bash
# Backend: link once, then set Preview variables for the dev branch
cd backend
vercel link --project freshloop-backend
vercel env add NEON_AUTH_URL --environment preview --git-branch dev            # value: the dev Neon Auth URL
vercel env add DATABASE_URL  --environment preview --git-branch dev --sensitive # paste the dev connection string at the hidden prompt
```

```bash
# Frontend: create the project, set the public variables, deploy ONLY after approval
cd ../app
vercel project add freshloop-app
vercel link --project freshloop-app
# build settings: root app, build `npx expo export --platform web`, output `dist` (see app/vercel.json)
```

Deploy commands: `vercel deploy` makes a Preview, `vercel deploy --prod` makes a Production deployment (approval required), `vercel logs`, `vercel rollback`, `vercel env pull`.

The password of a role copied from another Neon branch is the same as on the parent. After creating a branch, **reset `freshloop_app`'s password on that branch** (Neon Console, branch, Roles) before using its connection string.

## 6. Approvals still needed from the owner

1. ~~Apply migration `002` to the production database~~ (done 2026-12-27).
2. Reset the `freshloop_app` password on `production` and `dev` and set the Vercel variables.
3. Create the first (Production) deployment of the frontend and of any new backend release.
4. Connect the GitHub repository to both Vercel projects.
5. Merge `dev` into `main`.

## 7. Does Vercel + Neon satisfy the Railway CLI + Neon CLI requirements?

**Yes, without migrating.** The project needs a stateless request and response API plus a static web build; both run on Vercel. The Neon CLI is the same tool in both stacks.

| Requirement | Railway CLI (lecturer) | Vercel CLI (this project) |
|---|---|---|
| Sign in | `railway login` | `vercel login` |
| Link a folder to a project | `railway link`, `railway init` | `vercel link` |
| Deploy | `railway up` | `vercel deploy` (Preview), `vercel deploy --prod` (Production) |
| Separate environments | `railway environment new staging`; persistent environments and temporary PR environments | Production and Preview environments, plus branch-specific Preview variables; custom environments on Pro; a Preview deployment per pull request |
| Environment variables | `railway variable set KEY=value` | `vercel env add KEY --environment <env> [--git-branch <branch>]`, `vercel env pull` |
| Run locally with the cloud variables | `railway run`, `railway shell` | `vercel env pull` then run the app; `vercel dev` fails on Windows without symlink rights, so the repo ships `npm run dev` (`backend/scripts/dev-server.ts`) |
| Logs | `railway logs` | `vercel logs` |
| Redeploy, roll back | `railway redeploy`, `railway down` | `vercel redeploy`, `vercel rollback` |
| Domains | `railway domain` | `vercel domains`, `vercel alias` |
| Managed Postgres | `railway add --database postgres` | **Neon** (an external service; the same Neon is used with Railway too) |
| Database branches per environment | not part of Railway | `neon branches create`, `neon connection-string <branch> --pooled`; Neon can also create a database branch per preview deployment through its Vercel integration or GitHub Actions |
| Deploy from CI | `RAILWAY_TOKEN=... railway up` | `VERCEL_TOKEN` with `vercel deploy --prebuilt` in GitHub Actions |

What Railway offers that Vercel does not match one for one: long-running servers and persistent containers. FreshLoop does not need them today. Server-side reminder scheduling (planned) would need a scheduled function; Vercel's cron limits for the chosen plan have **not** been verified here and must be checked before that feature starts.

Sources: Vercel *Environments* (`vercel.com/docs/deployments/environments`); Railway *Environments* (`docs.railway.com/environments`) and *CLI* (`docs.railway.com/cli`); Neon *Connect Vercel and Neon manually* (`neon.com/docs/guides/vercel-manual`) and *Neon CLI* (`neon.com/docs/cli`). Checked 2026-12-26.
