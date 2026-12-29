# Security review and proposed fixes (2026-12-27)

Scope: the code on `main` and `dev` (backend API, app, database policies) and the configuration of the live Production and Dev environments. On 2026-12-29 one Production auth setting was changed with the owner's approval (fix 4 below); nothing else in Production was changed. The built-in `/security-review` ran on 2026-12-29 but reviews only the pending diff, which was empty, so the review was done by reading the code in `main` and with automated checks.

## What was checked, and the result

| Area | Check | Result |
|---|---|---|
| Regression | App typecheck, lint, 104 tests; backend typecheck and unit tests | all pass |
| API end to end | Real sign-in on the Dev auth, then add, list, edit, invalid edit, discard, repeated removal, settings, against the Dev backend and the Dev database | 2 of 2 pass |
| Dependencies | `npm audit` on production dependencies | backend: 0 vulnerabilities. App: 3 moderate (`expo`, `@expo/fingerprint`, `minimatch`), all in build tooling and not in the shipped bundle. The suggested fix is a downgrade to `expo@52`, so it is not applied. A high finding in `node-forge` (build tooling, reached through `@expo/cli`) was fixed on 2026-12-29 by a lockfile-only update from 1.4.4 to 1.6.0 (PR #28). All dependencies, including test tooling: 15 findings (11 moderate, 4 high), the high ones in `jsdom` and `parse5` through jest, none shipped |
| Secrets in history | Scan of every added line in every branch for connection strings, `npg_` passwords, JWTs, private keys, GitHub and API keys | 0 matches; no `.env` file is tracked |
| Code patterns | `dangerouslySetInnerHTML`, `innerHTML`, `eval`, `new Function`, `console.log`, browser storage, plain `http://` in `app/src` | none, except the documented `http://localhost:8081` default for the auth origin |
| Backend | Token verification (EdDSA only, issuer and audience pinned, UUID subject), bound SQL parameters, strict zod schemas, CORS allow-list, generic error bodies, row-level security on all 11 tables, restricted `freshloop_app` role | no finding |
| Live Production bundle | Points at the Production API and auth only; no Dev, `schema-test`, local or hotspot address; no secret | pass |
| Cleanup | Temporary Dev accounts, their household and items | deleted; `dev` is back to 0 users and 0 rows |
| Production, anonymous and read-only (2026-12-29) | API health, 401 for no, garbage and forged tokens, CORS allow-list, frontend headers, bundle contents, empty database | all pass |
| Production auth (2026-12-29) | Failed sign-in from the live origin, `localhost` and an unlisted origin | after fix 4 only the live origin is accepted |

## Findings

| # | Finding | Severity for the academic MVP | Evidence |
|---|---|---|---|
| 1 | **Sign-up is open and email verification is off.** Anyone can create an account with any address, including one they do not own | Low to medium. Data stays isolated by row-level security, so an extra account reads nothing of anyone else's. The risk is spam accounts and storage use | Neon Auth config on `production` and `dev`: `verify_email_on_sign_up: false`, `require_email_verification: false` |
| 2 | **Sign-up is not throttled.** Eight sign-ups in a burst with different addresses all returned 200 | Low to medium. Same impact as 1, but automated | Probe on the Dev auth |
| 3 | **Sign-in is throttled, which is good.** Of 15 rapid wrong sign-ins, 5 returned 401 and 10 returned 429; a single attempt after a 12 s pause returned 401 again | n/a (control works) | Probe on the Dev auth |
| 4 | **No rate limit on the Production API.** The Vercel project has no firewall or rate-limit rule (the firewall config returns 404), and the API code has none. The Production addresses are public | Low to medium. Every data route needs a valid token and a row-level-security check, so this is mainly cost and availability | Vercel firewall config; code review. **Mitigated 2026-12-27** by the rule in fix 1 |
| 5 | **"Allow localhost" is on for the Production auth.** Neon's production checklist says to turn it off | Low. It only matters if someone can run a page on `localhost` with a victim's browser session. The native app currently sends `http://localhost:8081` as its origin, so turning it off needs a trusted origin in native builds first | Neon auth config: `allow_localhost: true`. **Fixed 2026-12-29** by fix 4 |
| 6 | **The frontend sends no security headers.** The live frontend has no `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy` or CSP. The API has `nosniff` and `no-store`. HSTS is on | Low. The app holds no cookie of its own, and the token is kept in memory only | Response headers of the live site |
| 7 | **The shared email sender is for development.** `auth@mail.myneon.app` is rate-limited and suitable for development and testing, not for production | Low for the MVP. It only matters if email verification or password reset is turned on | Neon docs, "Auth production checklist" |
| 8 | **The password policy is minimal.** A 1-character password is rejected (400), but the exact minimum length was not measured | Low | Probe on the Dev auth |
| 9 | **Items saved in a browser by an older frontend build were uploaded into a new account** (found 2026-12-29). The upload rule from PR #8 mistook that saved state for pre-backend data | Low. Only the same browser's own earlier items, once; no cross-account read on the server; no real users | Production database: 1 user, 2 items added in one batch 3.4 s after sign-up. **Fixed and deployed 2026-12-29** (PR #23 and #24, frontend `e278ba0`): nothing saved on the device is uploaded any more. A new account created in the same browser started empty (see `TEST-RESULTS.md`) |

## Minimum fixes proposed for the academic MVP

Fixes 1, 2 and 4 are done (see each row); fix 3 is a decision. Anything that changes Production needs the owner's approval.

| Priority | Fix | Where it changes | Effort and impact |
|---|---|---|---|
| 1 | **Add one Vercel Firewall rate-limit rule on `/api/*`** of the Production backend (for example 100 requests per minute per IP, with a 429 response). It covers finding 4 | Production, in the Vercel project settings; no code or deployment | Small. **Done 2026-12-27, owner-approved:** the rule is active (100 requests per minute per IP on `/api/`, fixed window, 429 over the limit). A burst of 130 requests from one PC returned 200 for the first 100 and 429 for the rest. It applies to the whole backend project, including Previews. A throttled browser sees a network error, because Vercel's 429 carries no CORS headers |
| 2 | **Add the four security headers to the frontend** (`X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy` with the camera, microphone and location denied) in `app/vercel.json`. Skip CSP: Expo's web export uses inline scripts, so a CSP needs a separate test | Code on a `fix/` branch, then a frontend redeploy with approval | Small. Covers finding 6. **Done 2026-12-27:** merged in PR #13 and PR #14 and deployed to Production (frontend deployment `freshloop-j17gqwbyc`, from `main` at `4b964ec`); the live site sends all four headers on `/` and on an unknown path. A new test pins the values. `camera` and `microphone` stay allowed for the app's own origin because receipt photos and the voice feature use them |
| 3 | **Accept findings 1 and 2 for the MVP and say so in the docs** (done here). Turning on email verification needs a code-entry screen in the app, because Neon sends a code (OTP) and the app has no screen for it, so it would lock new users out. That is a feature (`feature/email-verification`), not a configuration change. If it is built, also set up a custom email sender (finding 7) | Docs now; feature later | None now |
| 4 | **Turn off "Allow localhost" on the Production auth after the last Production test**, and set `EXPO_PUBLIC_AUTH_ORIGIN` to the trusted Production origin in native builds | Production auth setting, plus a build setting | Small. **Done 2026-12-29, owner-approved:** "Allow localhost" is off on the `production` branch. A made-up sign-in from `http://localhost:8081` now returns 403 `INVALID_ORIGIN`; from the live site's origin it still reaches the credential check (401). Browsers are unaffected. A native build for Production must set `EXPO_PUBLIC_AUTH_ORIGIN` to `https://freshloop-app-bice.vercel.app`, and the Production end-to-end test needs `E2E_ORIGIN` set the same way. Undo: set `allow_localhost` back to true |

Not proposed: an auth rate limit at our end (the auth service is hosted by Neon and the app calls it directly, so a Vercel rule cannot sit in front of it), and a CSP.

## Not tested (pending), stated plainly

Recorded on 2026-12-29 as pending; the full list with reasons is "Pending tests (not performed) and known limits" in `TEST-RESULTS.md`.

- **VoiceOver and TalkBack** screen-reader checks, and a short iPhone Safari pass on the live site.
- **Signing up as a second person on the live site** after signing out. Editing, discarding and switching between two accounts on the live site were tried by the owner and the database matches; that both accounts were used on one device is the owner's report and was not verified.
- **Native iOS and Android app** (Expo Go or a development build) on a physical device. Left untested by the owner's decision.
- **The integration test and the Production end-to-end test, re-run** (they need credentials; the backend has not changed since they last passed).
- **A full automated `/security-review` of the whole code base.** The command ran on 2026-12-29 but had an empty diff to review; the code in `main` was read directly instead (see `TEST-RESULTS.md`).
- **The owner's confirmation** that eggs and milk in the first new account were the items of the 2026-12-27 test (finding 9 stays an inference until then).