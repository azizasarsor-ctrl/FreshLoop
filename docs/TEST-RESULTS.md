# Test results: `feature/neon-backend`

Results of the checks run for pull request #3 (draft, into `dev`). All database work used the Neon `schema-test` branch (synthetic data). Production was not touched. No connection strings, passwords or secrets are recorded here.

| Date | Check | Where it ran | Result |
|---|---|---|---|
| 2026-12-26 | App unit tests (Jest), typecheck, lint | developer machine | 90 tests pass, typecheck clean, lint 0 errors (16 warnings in 3 legacy files) |
| 2026-12-26 | Backend unit tests (Vitest), typecheck | developer machine | 38 tests pass, typecheck clean |
| 2026-12-26 | CI (GitHub Actions: app and backend jobs) | pull request #3 | pass |
| 2026-12-26 | `npm run test:integration` | Neon `schema-test`, role `freshloop_app` | 6 of 6 pass; no test data left behind |
| 2026-12-26 | SQL replica of the integration test | `schema-test`, rolled back | 13 of 13 pass |
| 2026-12-26 | Preview smoke checks (11) | protected Vercel Preview | 10 of 11 on the run; the 11th (`alg=none` token) was refused with Vercel's firewall 403 and the script now accepts that |
| 2026-12-26 | Browser end to end (sign-up, sign-in, add, list) | local API and web build, `schema-test` | pass |
| 2026-12-26 | Web build with axe-core (WCAG 2.0/2.1/2.2 A and AA): login, home, inventory, agent, settings | static web build | 0 violations except one axe false positive on the home scan button (axe joins its title and subtitle without a space); contrast is covered by the unit test |
| 2026-12-27 | `npm run test:e2e` (real sign-in, JWT, HTTP API, database) | protected Vercel Preview with its bypass header, `schema-test` | 2 of 2 pass, with `--testTimeout=60000` |

## Dev environment (after PR #3 was merged into `dev`)

| Date | Check | Where it ran | Result |
|---|---|---|---|
| 2026-12-27 | Neon `dev` branch state (read-only) | Neon `dev` | 11 tables, row-level security on all 11, migration `002` applied, restricted `freshloop_app` role, no data, marker `freshloop:dev` |
| 2026-12-27 | Dev backend deployment | Vercel Preview of branch `dev` | built and READY; Preview, not Production |
| 2026-12-27 | Unauthenticated API checks (9): health 200; items, me and settings without a token 401; garbage token 401; forged HS256 token 401; `alg=none` token refused (403 from Vercel's firewall); DELETE 405; OPTIONS from an unlisted origin 403 | Dev Preview, through `vercel curl` | 9 of 9 pass; no CORS header and no internals in error responses |

| 2026-12-27 | `npm run test:e2e` (real sign-in, JWT, HTTP API, database) | Dev backend Preview of branch `dev` with its bypass header, Neon `dev` | 2 of 2 pass, 18.26 s; this also confirms the Dev `DATABASE_URL` points at the `dev` database and the Dev auth issues tokens the Dev API accepts |

### Production migration 002 (2026-12-27, owner-approved)
- **Rollback point:** a Neon snapshot was refused (`snapshots limit exceeded`; the one existing snapshot is the pre-schema one and was kept). A backup branch `backup-production-pre-002` was created from `production` at LSN `0/1E110B8` instead, with no compute.
- **Applied:** `002_app_alignment.sql` in one transaction, with a guard that aborts unless production still had no migration-002 columns and no data.
- **Verified (read-only):** production and `dev` return identical results: 11 tables, row-level security on all 11, the four new `food_items` columns, `remind_on_expiry_day`, the `days_before_expiry` default 3, the `expiry_kind_needs_date` check, the `food_items_state` view with `security_invoker`, 7 default waste reasons, 0 households, 0 items, 0 auth users. As `freshloop_app`: sees 0 rows, cannot insert into `households`, cannot create objects, cannot read `neon_auth` users.
- **Rollback:** restore `production` from `backup-production-pre-002`, or drop the view, columns, constraint and type in reverse order (nothing depends on them yet).

### Cleanup after the Dev end-to-end run (2026-12-27)
- The temporary test account on the `dev` Neon Auth was deleted, together with its household and item (the schema refuses to remove the last owner of a household, so the household went first). Afterwards the `dev` database and its auth hold 0 users, 0 sessions, 0 accounts, 0 households and 0 items.
- The Vercel Protection Bypass secret used for the run was revoked; a new one replaced it. Vercel requires one bypass secret to be exposed to deployments as an environment variable, so the new secret was made that one first and the old one revoked afterwards. Deployment Protection stayed on throughout.

## Release checks before promoting `dev` to `main` (2026-12-27)

| Check | Environment | Result |
|---|---|---|
| PR #5 (`dev` into `main`) CI: app typecheck, lint, tests, web build; backend typecheck, tests; Vercel builds | GitHub | all pass; mergeable and clean |
| Schema parity: diff of `production` vs `dev` and of `dev` vs `schema-test` | Neon | both diffs empty, so migrations `001` and `002` are in effect on all three |
| Production security audit (read-only) | Neon `production` | row-level security on all 11 tables with 1 to 4 policies each; `freshloop_app` can log in but is not a superuser and cannot bypass RLS; `app_user` cannot log in; 0 grants to the public role; no function executable by the public role; `freshloop_app` cannot read `neon_auth` user, session or account, cannot insert into `households`, cannot truncate, cannot create objects and is not a member of the owner role; 0 households, items, users and sessions |
| `npm run test:e2e` after the Dev database password was replaced (second Dev run) | Dev backend Preview with its bypass header, Neon `dev` | 2 of 2 pass; also proves the new Dev `DATABASE_URL` works |
| `scripts/preview-checks.ps1` (11 checks) | Dev backend Preview | 11 of 11 pass; the `alg=none` token is blocked by Vercel's firewall (403), the other forged tokens get 401 from the API |
| Unauthenticated checks through the Vercel CLI login (7 checks) | Dev backend Preview | 7 of 7 pass |

### Manual security review of the code that moves to `main`
The built-in `/security-review` could not start (the app's shell has no `git` on its PATH), so the code was reviewed by hand. It should still be run once after restarting the app.
- **Authentication** (`backend/lib/auth.ts`): EdDSA only, issuer and audience pinned to the auth origin, expiry enforced, the subject must be a UUID. No finding.
- **Database access** (`backend/lib/db.ts`, `repo.ts`): every request runs in one transaction with `app.user_id` set transaction-locally, so a pooled connection cannot leak an identity. All values are bound parameters; the only interpolated fragments are a constant column list and a fixed lock clause. No finding.
- **Input validation** (`backend/lib/schemas.ts`): strict zod schemas with length, range and calendar-date limits and at most 100 items per request. No finding.
- **CORS and errors** (`backend/lib/vercel.ts`, `handler.ts`): origins come from an allow-list, no credentials header, unlisted origins get 403 on preflight; error bodies hold only a code and a generic message; responses are `no-store`. No finding.
- **App sign-in client** (`app/src/services/neonAuth.ts`): the password and a long-lived token are never stored by the app; the short-lived token is kept in memory only. No finding.
- **Open items (accepted for the academic MVP):** the Production API is limited only by one Vercel Firewall rule (100 requests per minute per IP on `/api/`, added 2026-12-27); there is no per-user limit. The Production addresses are public (see the Production section); only Dev and Preview URLs sit behind the Vercel login. Sign-up is open and email verification is off.

### Fixes from the by-hand review of the app code (branch `fix/sign-out-race-and-https`)
Two findings from reading `app/src/services/api.ts`, `app/src/data/store.tsx` and `app/src/config/backend.ts`:
- **Late answer after sign-out (low to medium).** A server answer that arrived after sign-out could put the previous person's items back on the device, and the next sign-up on that device could upload them into its empty account. Fixed with a session counter (`app/src/data/session.ts`): every sign-in, sign-out and ended session moves it on, and answers from an earlier session are dropped, including failed-edit rollbacks. Local items are now uploaded at a first sign-in only when they were stored before the app used a backend, and the storage records that with a `mode` field. A device account from before the backend is signed out and offered its items once. **Superseded 2026-12-29:** this upload rule was itself the cause of a later finding and was removed; see "Items from an earlier test uploaded into a new Production account" below.
- **Plain-http API address (low).** `app/src/config/urlPolicy.ts` now decides which addresses may receive a token: https always, plain http only for localhost, and for private LAN addresses in development builds only. An address with a user name or password is never accepted. An address that fails the rule is ignored and the app stays in on-device mode, with a console warning that does not repeat the value. Note for developers: a LAN address such as `http://192.168.x.x:3000` still works in development (Expo Go) and is ignored in a production build.
- **Tests:** 14 new unit tests (`urlPolicy.test.ts`, `session.test.ts`); app 104 of 104 pass, typecheck clean, lint 0 errors (the same 16 warnings as before), backend typecheck clean and 38 tests pass, web export builds with https URLs and with a plain-http URL. The store itself has no component test, because no React renderer is installed; the logic that decides the behaviour lives in the two small modules that are tested.

### Cleanup after the second Dev end-to-end run (2026-12-27)
The temporary Dev account, its household and its item were deleted, and afterwards the `dev` database and its auth hold 0 users, 0 sessions, 0 accounts, 0 households and 0 items.

## Production deployment (2026-12-27, owner-approved)

Both Production deployments were made from `main` at the merge commit `fb239f5` with `vercel deploy --prod`, run from the repository root because both Vercel projects have a Root Directory. Deployment Protection stayed on; it covers the immutable deployment URLs and every Dev and Preview URL, but not the Production aliases, which are public.

| Check | Result |
|---|---|
| Backend Production deployment (`freshloop-backend.vercel.app`) | READY; replaces the old dead Production deployment built from `ab3a962` |
| 8 unauthenticated checks through the Vercel CLI login | 8 of 8 pass: health 200, items, me and settings without a token 401, garbage token 401, forged HS256 token 401, `alg=none` blocked by Vercel's firewall (403), unsupported method 405 |
| `npm run test:e2e` against the Production backend, Production auth and Neon `production` | 2 of 2 pass; this proves the Production `DATABASE_URL` and the Production auth work together |
| `scripts/preview-checks.ps1` (11 checks) against the Production backend | 11 of 11 pass |
| Frontend Production deployment (`freshloop-app-bice.vercel.app`) | READY, from `main` `fb239f5`; serves the app and falls back to `index.html` on unknown paths |
| Frontend bundle inspection | It points at the production API and the production auth, contains no Dev or `schema-test` hosts and no localhost or LAN address, and holds no connection string, token or private key |

### Cleanup after the Production end-to-end run
The throwaway account on the production auth, its household and its item were deleted. Afterwards `production` holds 0 users, sessions, accounts, households, members, items and reminders, and the 7 default waste reasons.

### Frontend redeployed with the PR #8 fixes (2026-12-27, owner-approved)
Built from `main` at the merge commit `fe68060` (PR #9) with `vercel deploy --prod` from the repository root; it replaces the build from `fb239f5`. The backend was not redeployed.

| Check | Result |
|---|---|
| New Production deployment `freshloop-2atu37x8l` | READY, from `main` `fe68060` |
| Live bundle fetched anonymously (8 checks) | 8 of 8 pass: points at the Production API and the Production auth; contains the PR #8 https rule; no Dev auth host, no `schema-test` auth host, no Dev backend address, no local or hotspot address; no connection string, token or private key |
| Unknown path | 200 (single-page fallback) |
| API health, CORS from the live site, data route without a token | `{"ok":true}`, 204 with the site's origin only, 401 |
| Production database afterwards | 0 users, sessions, households and items; the 7 default waste reasons |

Not done on the new build: manual or end-to-end account flows (registration, login, signing out then signing up as a second person, editing, deleting). They would write to Production and need a throwaway account.

### Who can reach Production (checked 2026-12-27, plain requests without a Vercel login)
| Address | Result |
|---|---|
| `https://freshloop-app-bice.vercel.app` (Production frontend alias) | 200, public |
| `https://freshloop-backend.vercel.app/api/health` (Production API alias) | 200, public |
| Immutable deployment URLs, the Dev backend alias and every Preview | 302 to a Vercel login, protected |

An earlier version of these docs said the Production `*.vercel.app` URLs asked for a Vercel login; that was wrong and is corrected here, in `ENVIRONMENTS.md` and in `PRODUCTION-RUNBOOK.md`. The data is protected by the Neon Auth token on every data route and by row-level security. The live frontend bundle points at the Production API and the Production auth only; its CORS allows only its own origin (204; an unlisted origin gets 403); a data route without a token returns 401.

### Manual test of the live Production site (2026-12-27, owner)
Tested by hand, in a browser on a desktop and in Safari on an iPhone (the web app, not the native app), with the account `phone-test@example.com`:

| Manual check | Result |
|---|---|
| Registration | passed |
| Login | passed |
| Adding a product | passed |
| Synchronization between the desktop and the iPhone | passed |

**Not manually tested** (so not claimed as passing):
- Editing an item through the UI.
- Deleting (consuming or discarding) an item through the UI.
- The native iOS app (Expo Go or a development build). The iPhone check above was the web app in Safari. The iPhone-hotspot setup for a native run was prepared but the native run was not done.
- Signing out, then signing up as a second person on the same device, and signing back in as the first. It was not reported, so it is not claimed. (The tested build was the one from `fb239f5`; the sign-out fix from PR #8 has been in the live frontend since the redeploy later the same day.)
- Screen readers (VoiceOver, TalkBack) and the built-in `/security-review`.

**Cleanup:** the owner's test account `phone-test@example.com`, its household and its 2 items were deleted from the `production` database, and nothing else was touched. Afterwards `production` holds 0 users, sessions, accounts, households, members, items, reminders, preferences and invites, and the 7 default waste reasons.
## Automated checks and security review (2026-12-27, on `dev` at `74e8176`)
Details and the proposed fixes are in [`SECURITY.md`](SECURITY.md). Nothing was changed in Production.

| Check | Result |
|---|---|
| App: typecheck, lint, 104 tests | pass |
| Backend: typecheck, unit tests | pass |
| API end-to-end test against the Dev backend and the Dev database (temporary account, bypass secret read in-process and never printed) | 2 of 2 pass |
| `npm audit`, production dependencies | backend 0; app 3 moderate in build tooling (not shipped; the suggested fix is a downgrade, so not applied) |
| Secret scan of all added lines in all branches | 0 matches |
| Dev auth: 15 rapid wrong sign-ins | 5 x 401, then 10 x 429 (throttled) |
| Dev auth: 8 rapid sign-ups of different addresses | 8 x 200 (not throttled) |
| Dev auth: 1-character password | 400 (rejected) |
| Vercel firewall rules on the Production backend | none at that time (config not found); the rate-limit rule was added later the same day, see below |

**Cleanup:** the 9 temporary accounts on `dev` (1 end-to-end account and 8 from the sign-up burst) and the one household were deleted. `dev` holds 0 users, sessions, accounts, households, members, items, reminders and preferences, and the 7 default waste reasons. `production` was not written to and still holds 0 users, households and items.

**Not run:** the built-in `/security-review` (the app's shell has no `git` on its PATH), so a manual review was done instead.

### Frontend security headers (branch `fix/frontend-security-headers`, draft PR #13)
| Check | Result |
|---|---|
| App typecheck, lint, 109 tests (5 new, pinning the header values), web build | pass |
| Preview deployment of the branch, fetched through the CLI login: `/` and an unknown path | both 200 with `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin` and the `Permissions-Policy` (camera and microphone for the app's own origin only; geolocation, payment and usb denied) |
| Live Production frontend at the time (`fe68060`) | sent none of these headers; they went live later the same day, see the next section |

Deployed to Production later the same day (next section).

### Frontend redeployed with the security headers (2026-12-27, owner-approved)
Built from `main` at the merge commit `4b964ec` (PR #14) with `vercel deploy --prod` from the repository root; it replaces the build from `fe68060`. The backend was not redeployed (still `fb239f5`).

| Check | Result |
|---|---|
| New Production deployment `freshloop-j17gqwbyc` | READY, from `main` `4b964ec` |
| Live headers on `/` and on an unknown path, fetched anonymously | both send `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, the `Permissions-Policy` and HSTS |
| Live bundle (7 checks) | 7 of 7 pass: Production API and auth only; the PR #8 https rule present; no Dev, `schema-test`, Dev-backend, local or hotspot address; no connection string, token or private key |
| Unknown path, API health, CORS from the live site, data route without a token | 200, `{"ok":true}`, 204 with the site's origin only, 401 |
| Deployment Protection | unchanged (`all_except_custom_domains`) |
| Production database afterwards | 0 users, sessions, households and items; the 7 default waste reasons. No account or test was created |

### Production API rate limit (2026-12-27, owner-approved)
One custom rule in the Vercel Firewall of the `freshloop-backend` project: paths starting with `/api/`, 100 requests per minute per IP, fixed window, 429 over the limit. It was added through the Vercel API (`rules.insert`); no code, deployment or database changed.

| Check | Result |
|---|---|
| Active firewall config | version 1, firewall enabled, one rule, active, with the condition and action above |
| 130 rapid requests to the Production `/api/health` from one PC | 200 for requests 1 to 100, then 429 for the rest |
| Frontend (`freshloop-app`) | no firewall config; still 200 |
| Production database | untouched |

Not covered: sign-up throttling (the auth service is hosted by Neon, so a Vercel rule cannot sit in front of it). A throttled browser sees a network error, because Vercel's 429 carries no CORS headers.

### Manual UI test on localhost against `schema-test` (2026-12-29, owner at the keyboard)
The web build was served by Expo on `http://localhost:8081` and talked to a local API (`npm run dev`, `HOST=0.0.0.0`, `ALLOWED_ORIGINS=http://localhost:8081`) connected to the `schema-test` branch. The owner created the accounts (fake `@example.com` addresses) and typed every password; Claude only read the database. Production was not touched.

| Check | Result |
|---|---|
| Local API and CORS | a preflight from `http://localhost:8081` returned 403 until `ALLOWED_ORIGINS` was set, then 204; an unlisted origin still returned 403 |
| Add an item | `Test A item`, quantity 2, saved on `schema-test` under the new account (own household, one member), date type `use_by`, source `manual` |
| Edit the quantity | 2 to 3 to 4. The browser's `GET /api/items` returned 200 with 3, then 4; the database row read 4.00 with a new `updated_at`. Two reads of mine, taken right after the first edit, still showed 2.00 and I could not explain why; recorded as it happened |
| Discard with a reason | status `wasted`, `resolved_at` set, the owner's Hebrew reason (`התקלקל`) stored in `waste_note`, category `Not specified` (migration `002` maps free-text reasons this way). The item stayed out of the active list after a reload |
| Sign-out, then sign-up as a second person | `ui-a` to `ui-b`, then `ui-b` to `ui-c`: each inventory was empty before the first item was added, each account got its own household and one item, nothing was copied across (42 items on the branch afterwards, one new item per account) |
| Reload as the third account | only that account's item showed |
| Row-level security, read-only, as `app_user` with each user id set | each of the three accounts could read only its own household and its one item; with no user id set, 0 items and 0 households |
| Cleanup | the three accounts, their households, memberships, sessions and items were deleted; the branch is back to 8 users, 3 households and 39 items |

Also seen: after two idle days the inventory showed a server connection error, which disappeared after reloading the page. The cause was not determined. An expired sign-in token or stale pooled database connections are candidates; neither was verified.

Not covered: signing **in** as another person on a device that still holds the previous person's items (the passwords for two of the accounts were forgotten and were not reset), and any of this on the live Production site (editing, discarding and switching accounts were tried there later; see "Live-site test of editing, discarding and switching accounts" below).

Native iOS: the options were checked on 2026-12-29 (Expo's pricing and internal-distribution pages): a cloud iOS simulator needs the Starter plan at $19 a month, and a build for a real iPhone needs a paid Apple Developer account (its price was not checked). Both builds would have to use the Production API, because the Dev and Preview backends sit behind a Vercel login and release builds refuse a plain-HTTP address. The owner chose to leave native iOS untested.
### Built-in security review, Production checks and Production auth (2026-12-29, owner-approved)
**Built-in `/security-review`:** it ran in this session, but it reviews the pending diff, `dev` was clean, and the diff was empty, so it examined nothing. The code that is live in `main` was therefore read directly: `backend/lib/auth.ts`, `handler.ts`, `db.ts`, `routes.ts` and `repo.ts`. Tokens are EdDSA only with issuer, audience and a UUID subject pinned; every SQL statement uses bound parameters; each request runs in a transaction scoped to the signed-in user; the household id comes from the server, never from the client; error bodies are generic. No finding. The app files were read by hand on 2026-12-27 (PR #8). This is a reading of the main code paths, not an automated run over the whole code base.

**Production checks** (read-only, as an anonymous visitor; no account, no write):

| Check | Result |
|---|---|
| API health | 200 |
| Data route without a token, with a garbage token, with a forged HS256 token | 401 each |
| Preflight from the live site / an unlisted origin / `localhost` | 204 / 403 / 403 |
| Frontend `/` and an unknown path | 200 each |
| Frontend headers | `nosniff`, `X-Frame-Options: DENY`, strict referrer policy, Permissions-Policy and HSTS present |
| Frontend bundle | holds the Production API and auth hosts and the HTTPS rule; no Dev or `schema-test` host, no LAN address, no connection string, no private key |
| Production database before and after | 0 users, sessions, households and items; the 7 default waste reasons |

**Production auth, "Allow localhost" turned off** (Neon tool `update_auth_allow_localhost`, branch `production` only). Failed sign-in probes with a made-up address (no account was created):

| Origin | Before | After |
|---|---|---|
| `https://freshloop-app-bice.vercel.app` (the live site) | 401, invalid email or password | 401, invalid email or password |
| `http://localhost:8081` | 401, invalid email or password | **403, `INVALID_ORIGIN`** |
| `https://evil.example` | 403, `INVALID_ORIGIN` | 403, `INVALID_ORIGIN` |

The API health, the site and the key set (`/.well-known/jwks.json`) still answered 200 afterwards. To undo it, set `allow_localhost` back to true. The other settings were read and left as they were: open sign-up, no email verification, the unused organization plugin, the shared email sender, and `revoke_sessions_on_password_reset: false`.

**Consequences, stated plainly:**
- Browsers send the live site's own origin, which is trusted, so the website is unaffected. A native build sends `EXPO_PUBLIC_AUTH_ORIGIN` (default `http://localhost:8081`), so a native build for Production must set it to `https://freshloop-app-bice.vercel.app`. No native Production build exists yet and native iOS stays untested.
- The Production end-to-end test now needs `E2E_ORIGIN=https://freshloop-app-bice.vercel.app`; its default origin is `localhost`. It was not re-run, because that needs a throwaway account in Production.
- `dev` and `schema-test` still allow localhost, which local testing needs.
### Items from an earlier test uploaded into a new Production account (found 2026-12-29)
The owner registered a new account on the live Production site and found two items in it, eggs and milk. Read-only checks:

| Check | Result |
|---|---|
| Production database | 1 user, 1 household, 2 items; both items added by that user, in its own household. No other account's data exists, so nothing crossed between accounts on the server |
| When the items were created | both at the same millisecond, 3.4 seconds after the account was created: one batch upload, not two typed items |
| The items | eggs, expiry 2026-12-30, and milk, expiry 2027-01-03 (2026-12-27 plus a week); both `manual` dates, no receipt |
| The earlier test account | the throwaway account of 2026-12-27 had exactly 2 items when it was deleted |
| Sample data in the app | none: a search of `app/src` finds only placeholder text, recipes, tests and the mock assistant |

Conclusion: these are almost certainly the items of the earlier test, kept in that browser's saved state and uploaded into the new account at its first sign-in. This is an inference. The browser's saved data was not inspected, and the owner's confirmation that eggs and milk were the items of that test is outstanding.

Cause: the upload rule added in PR #8 treated saved state without a `mode` field as left over from before the app had a backend. The first Production frontend (before PR #8) saved no `mode`, so its items were uploaded into the next empty account on that browser. Impact: low. It involved only data already on the same browser, happened once, and no real users exist.

Fix (branch `fix/no-automatic-device-upload`): nothing saved on the device is ever uploaded. `restoreSavedState` (`app/src/data/savedState.ts`) restores saved state in a backend build only when `mode` is `backend`; otherwise the account and items are dropped and the settings are kept. The upload code, `pickItemsToMigrate` and the `legacy` flag are removed. The on-device build is unchanged. Trade-off: a device with items from the original on-device build is no longer offered an upload; Production never had that build.

| Check | Result |
|---|---|
| New unit tests (`savedState.test.ts`) | 5 pass: unreadable data, a backend build's own state, an older build's state without `mode` (this case), the on-device build's state, and the on-device build keeping everything |
| Removed | the 4 tests of the old upload rule |
| App | typecheck clean, lint 0 errors (the same 16 warnings), 110 of 110 tests pass, web export builds |

Not covered: the store has no component test, because no React renderer is installed, so the wiring in `store.tsx` is checked by typecheck and review, not by a run in a browser. The fix was **deployed on 2026-12-29** (see the next section); until then the live frontend (`4b964ec`) still had the old rule. The two items in the new account were not touched.

### Fix deployed to Production and tested in a browser (2026-12-29, owner-approved)
The frontend was redeployed from `main` at `e278ba0` (PR #24) with `vercel deploy --prod` from the repository root, after checking the project link and the two Production variables. The new deployment `freshloop-hbgfsb048` is READY at the Production alias and replaces the build from `4b964ec`. The backend was not redeployed (still `fb239f5`): neither the fix nor the docs touch it. Deployment Protection is unchanged.

Read-only checks as an anonymous visitor:

| Check | Result |
|---|---|
| Site and headers | `/` and an unknown path return 200; `nosniff`, `X-Frame-Options: DENY`, the strict referrer policy, the Permissions-Policy and HSTS are present |
| Bundle (3 script files) | holds the Production API and auth hosts and the saved-state key; no Dev or `schema-test` host, no LAN address, no connection string, no private key |
| API | health 200; a data route without a token 401; a preflight from the live site 204 and from `localhost` 403 |
| Protection | unchanged (`all_except_custom_domains`) |

Browser test by the owner on the live site, in the same browser that held the old saved data: a new account was created and its inventory was empty; one item was added; the owner signed out and signed back in, and the item was still there. Production database afterwards (read-only): 2 users, 2 households and 3 items. The new account has exactly one item, added 32 seconds after the account was created (typed in, not a batch upload), and one session. The first new account's eggs and milk are unchanged. This is the first hand test of the saved-state fix on the live site.

What this covers and what it does not: it covers a new account in a browser with old saved data starting empty, and an item surviving a sign-out and sign-in. It is not a test of a different person signing in on the same device (the same person signed back in), it was not repeated in a second browser, and it says nothing about native iOS or screen readers. The owner's confirmation that eggs and milk in the first new account were the items of the 2026-12-27 test is still outstanding, so the cause stays an inference.

Test data left in Production: two test accounts created by the owner (`example.com` addresses), their 2 households and 3 items. Nothing was deleted; removing them needs the owner's approval.
### Live-site test of editing, discarding and switching accounts (2026-12-29, owner), checked in the database
The owner used both test accounts on the live Production site: in the first account the milk was discarded and the egg quantity was increased; the owner then signed in to the second account and found its inventory unchanged. Production database afterwards (read-only):

| Account | Item | What the database shows |
|---|---|---|
| First (created 12:52:29 UTC) | eggs | quantity 2.00 (it was 1.00), `active`, updated at 13:24:58 |
| First | milk | `wasted`, resolved at 13:25:25, the owner's Hebrew reason text in `waste_note`, category `Not specified`, quantity 0.00 |
| Second (created 13:14:11 UTC) | milk | quantity 1.00, `active`, `updated_at` equal to `created_at`: never changed |
| Totals | | 2 users, 2 households, 3 items (2 active, 1 wasted, 0 used) |

- **Isolation:** nothing done in the first account reached the second account's household; its single item is exactly as it was added.
- **Switching accounts:** the first account has no session left, and the second account's session was created at 13:25:54, 29 seconds after the milk was discarded. That fits signing out of one account and into the other. The database cannot show whether it was the same browser or device, so "signing in as another person on one device" rests on the owner's report and is not independently verified.
- **A detail to note:** the discarded milk has quantity 0.00, whereas a discard on `schema-test` kept the quantity (4.00). A discard does not change the quantity in the code, so the quantity was most likely set to 0 in the app before or while discarding; the database cannot say which, and the owner's exact steps were not asked. It is not a data error.
### Final automated checks before the demo (2026-12-29)
Run on `main` at `067de8b` (the code of the live Production build `e278ba0`, plus docs). Nothing in Production was changed by these checks, and no account or data was created or deleted.

| Area | Check | Result |
|---|---|---|
| Regression | app typecheck, lint, tests | clean; 0 errors (the same 16 old warnings); 110 of 110 tests pass |
| Regression | backend typecheck, unit tests | clean; 38 pass; 8 skipped (the integration and end-to-end tests need credentials) |
| Dependencies | `npm audit`, production dependencies | backend 0 vulnerabilities; app 4 (3 moderate, 1 high), all build tooling and none in the live bundle |
| Dependencies | `node-forge` update (PR #28, merged into `dev`) | the high finding was `node-forge` 1.4.4, reached through `@expo/cli`. Lockfile only, 1.4.4 to 1.6.0, hash equal to the registry's, `package.json` untouched. In a clean checkout: production audit 3 moderate and 0 high; all dependencies 15 (11 moderate, 4 high, the high ones being test tooling: `jsdom` and `parse5` through jest); app 110 of 110, backend 38, web build works. A full `npm audit fix` was rejected because it would change 226 packages |
| Secrets | tracked `.env` files; every line added in the git history (about 32,000) scanned for connection strings, `npg_` passwords, JWTs, private keys, GitHub and Vercel tokens | 0 files; no match. GitHub secret scanning: 0 alerts (Dependabot alerts are disabled and code scanning is not set up on the repository) |
| Live Production (anonymous, read-only) | HTTP redirects, exposed-file paths, source maps, error bodies, methods, CORS, auth origins | HTTP redirects to HTTPS (308) on both addresses; requests for `/.env`, `/.git/config` and `/package.json` return only the app's home page; no source maps; no stack trace on an unknown API route; a wrong method returns 405 and no token 401; no credentials header in CORS replies; a preflight is allowed only for the live site; failed sign-ins return 401 from the live origin and 403 from `localhost` and an unlisted origin. `/api/health` answers every method with 200; it touches no data |
| Accessibility (axe-core, WCAG 2.0 to 2.2 A and AA, on-device web build) | login, inventory, assistant, settings, add item, accessibility statement | 0 violations. Home has 1: `label-content-name-mismatch` on the scan button, the known false positive. Axe cannot evaluate color contrast; the contrast unit test covers it |

Production database at the final check: 3 users, 3 households, 4 items (2 active, 2 wasted), 3 memberships. Every household has exactly one member and every item sits in its adder's household, so nothing crossed between accounts. A third account (an address at `fexample.com`, which looks like a typo of `example.com`) was created at 13:41:58 UTC with one item that was added and discarded in the same minute. The owner has not reported it, so it is recorded here but not counted as a test result.

Production was not redeployed: since the live builds (frontend `e278ba0`, backend `fb239f5`) only `app/package-lock.json` (build tooling) and docs changed, and no file of the backend changed.
## Notes
- **End-to-end test:** it signs in to Neon Auth, takes the JWT, then adds an item, lists it, edits it, rejects an invalid edit, discards it, rejects a second removal (409) and an edit after removal (409), and reads the settings. It leaves one discarded item in the test account, which is why a throwaway account is used.
- **Earlier failures and their causes:** a 401 on sign-in was a wrong email for the test account. A 500 on `/api/me` was the Preview's `DATABASE_URL` still holding the `freshloop_app` password from before it was reset; replacing the variable and redeploying the Preview fixed it.
- **Timeout:** the default 5 s Vitest timeout was too short for the first requests to a Preview. The cause was not measured; a serverless start or a Neon compute resume is the likely reason.

## Pending tests (not performed) and known limits
These were **not run**. They are recorded as pending, not as passed:

| # | Test | Why it is pending | Needs |
|---|---|---|---|
| 1 | VoiceOver on an iPhone, on the live site: sign in, add an item, discard it. TalkBack too, only if an Android device is available | needs a physical device | owner |
| 2 | A short iPhone Safari pass on the live site: sign in, add, change the quantity, discard, sign out | needs a physical device; the earlier phone test used an older build | owner |
| 3 | Sign out, then sign up as a new second person on the live site | needs an account in Production | owner |
| 4 | Confirmation that eggs and milk in the first new account were the items of the 2026-12-27 test | only the owner can say; until then the cause stays an inference | owner |
| 5 | Native iOS (and Android) app on a physical device | left untested by the owner's decision | none planned |
| 6 | The integration test on `schema-test` and the Production end-to-end test, re-run | they need credentials. The backend code has not changed since the last passing runs (integration 6 of 6 on `schema-test`; Production end-to-end 2 of 2 on 2026-12-27, before the auth change), but the Production end-to-end test now also needs `E2E_ORIGIN` set to the live site's origin | owner |
| 7 | A full automated `/security-review` of the whole code base | the command reviews only a pending diff, and the diff was empty; the code in `main` was read directly (no finding) | none planned |
| 8 | Axe on the item-detail, review and scan screens, and on screens that list items | they need data or a camera | none planned |

Known limits, accepted for the academic MVP: sign-up is open and email verification is off; sign-up is not throttled; the API is limited only by one per-IP firewall rule (100 requests a minute), with no per-user limit; the shared email sender is meant for development, which matters only if email verification or a password reset is turned on; a throttled browser sees a network error because Vercel's 429 has no CORS headers.

Done earlier and recorded above: the Dev and Production deployments and migration `002`; the UI edit, discard and second-account checks on `localhost` against `schema-test`; and the owner's tests on the live site (new account starting empty, sign-out and sign-in, editing, discarding and switching between two accounts, with the database agreeing). That both accounts were used on one device is the owner's report and was not verified.