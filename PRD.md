# FRESHLOOP: Product Requirements Document

Status of each requirement is stated honestly: **Done**, **Backend ready** (server and database exist, the app screen does not), or **Planned**. Last updated: 2026-12-26.

## 1. Purpose and audience

FRESHLOOP is a mobile app (Android and iPhone, plus a web build) that reduces household food waste. It helps people know what is at home, track expiry dates, and use food before it spoils. It is an academic project: the goal is a working app, not a mockup.

First audience: students living alone or with roommates. Later: families and shared households.

**Success criteria**

- A signed-in user can add food (manually or from a receipt), see what needs attention, and mark food as consumed or discarded.
- Nothing from a receipt enters the inventory without the user's approval.
- The user is reminded 3 days before a user-verified expiry date and again on the day.
- Each user's data is private; household members share only what their role allows.
- The app meets Israeli Standard 5568 (WCAG 2.x level AA).

## 2. Functional requirements

| ID | Requirement | Status |
|---|---|---|
| FR-1 | Sign up and sign in with email and password (Neon Auth). Sign out clears the device's copy of the data. | Done (verified in the browser against the test database; phone verification pending) |
| FR-2 | Receipt photo or gallery pick, then OCR | UI done. Text can be pasted today. OCR runs in a server function so the key never ships in the app: Planned |
| FR-3 | Recognize products, quantities and prices from receipt text | Done (parser skips totals, VAT, discounts, store name) |
| FR-4 | Review and fix recognized lines before saving | Done |
| FR-5 | Manual add | Done |
| FR-6 | Expiry date entry with kind (`use_by` or `best_before`) and source (user-entered or estimated) | Done |
| FR-7 | Inventory: search, filter, update quantity | Done |
| FR-8 | Mark an item consumed or discarded; the reason is optional | Done |
| FR-9 | Reminders 3 days before and on the day (09:00 local time) | Done on device (Android, iPhone; not web). Server-side scheduling: Planned |
| FR-10 | Dashboard of items that need attention | Done |
| FR-11 | Voice agent | Done as a local mock, no backend |
| FR-12 | Data stored in the cloud per user, shared across devices | Done (Neon through the Vercel API) |
| FR-13 | Shared households with roles (owner, admin, member, viewer), invitations | Backend ready (schema, policies, functions); app screens Planned |
| FR-14 | Recipes and shopping lists | Backend ready (schema); app screens Planned |
| FR-15 | Hebrew, Arabic, English, Russian | Hebrew done; others Planned |

## 3. Product rules (must never be broken)

- Nothing from a receipt enters the inventory without user approval.
- Reminders: 3 days before a **user-verified** expiry date, and again on the day (09:00 local time).
- On the expiry day an item becomes `needs_check`. Items are **never deleted automatically**, and the API has no delete route.
- `use_by` is distinct from `best_before`. Items past their `use_by` date are never suggested for use.
- A user-entered date is distinct from an estimated one. An estimate is never shown as certain and never treated as a food-safety confirmation.
- Usage reporting is optional; the user is asked to update quantities only when an item nears expiry.

## 4. Non-functional requirements

- **Security:** all data access is authenticated; Postgres row-level security is the main control (section 8); no secrets in the repository or the app bundle.
- **Privacy:** a user sees only households they belong to. Signing out removes the account's data from the device.
- **Accessibility:** Israeli Standard 5568 / WCAG AA (section 6.3).
- **Localization:** Hebrew by default, right-to-left; all UI text through `src/i18n`.
- **Reliability:** edits apply instantly and roll back with a visible error if the server refuses them; a failed save never loses what the user typed.
- **Performance:** the household dashboard query runs in about 0.4 ms and the all-households query in about 3 ms at 60,000 items.
- **Portability:** one codebase for Android, iPhone and web (Expo).

## 5. Users and key flows

1. **First run:** register or sign in, then land on the dashboard (empty state invites a first scan or manual add).
2. **Scan receipt:** pick or take a photo, review every recognized line, fix names, quantities and dates, then save. Nothing is saved before the review.
3. **Manual add:** name, quantity, unit, optional expiry date and kind, optional price.
4. **Inventory:** search, filter by status, open an item, change quantity, set or fix the date, mark consumed or discarded.
5. **Reminders:** a notification 3 days before expiry and one on the day.
6. **Settings:** notifications on or off, language, sign out, accessibility statement.

## 6. UI/UX

### 6.1 Principles

- Mobile-first, one primary action per screen, large touch targets (at least 44 pt).
- Urgency reads at a glance with a traffic-light logic: fresh, expiring soon, needs check. Color is never the only signal; every status also has a text label and an icon.
- Honest about uncertainty: estimated dates are labeled "estimated" and carry a note that they are not a safety confirmation; `best_before` notes explain that it concerns quality, not necessarily safety.
- Errors are shown as text next to the problem and announced to screen readers; failed saves keep the user's input.

### 6.2 Visual system

- Tokens live in `app/src/ui/theme.ts` (taken from the Stitch design): leaf green brand color `#1A794B` (light) / `#43C383` (dark), traffic-light status colors, spacing scale 4 to 32, light and dark palettes.
- Typography and components are shared (`app/src/ui/components.tsx`); screens never hard-code colors.
- Right-to-left layout is forced; Hebrew strings live in `app/src/i18n/he.ts` and mirror into the other planned languages.
- The Google Stitch screens are the visual reference. They are not copied into the app and are not currently stored in this repository.

### 6.3 Accessibility (Israeli Standard 5568 / WCAG AA)

- Text contrast at least 4.5:1 and control borders at least 3:1; enforced by `app/src/ui/__tests__/contrast.test.ts`.
- Every control has a spoken name; screen and section titles are headers; decorative icons are hidden from screen readers.
- No fixed heights that clip text; font sizes follow the device setting.
- Animations stop when the OS "reduce motion" setting is on.
- Status changes and form errors are announced (`announce()`, `accessibilityRole="alert"`).
- A public accessibility statement lives in the app (`src/app/accessibility.tsx`) and is updated with every accessibility change.

### 6.4 Screens

Login and register · dashboard · inventory · item detail · add · scan receipt · review receipt · voice agent · settings · accessibility statement.

## 7. Technology

| Layer | Choice |
|---|---|
| App | Expo SDK 58, React Native 0.88, React 19, TypeScript, Expo Router (file-based routes) |
| App state | React context store with a local cache (AsyncStorage); optional backend mode |
| App tests | Jest (jest-expo) |
| Backend | Vercel serverless functions in TypeScript (Node, ESM), `pg`, `jose` (JWT), `zod` (validation) |
| Backend tests | Vitest (unit and real-database integration) |
| Database | Neon Postgres 18 with row-level security |
| Auth | Neon Auth (Managed Better Auth): email and password, EdDSA-signed JWTs verified against the instance's public keys |
| Hosting | Vercel (backend API and the web build of the app) |
| Source control and CI | GitHub, GitHub Actions |

## 8. Architecture, Neon database and security

```
Expo app (phone / web)
   | sign in / sign up                          | Bearer JWT
   v                                            v
Neon Auth ---- issues JWT ----------->  Vercel function (backend/api)
                                              | one transaction per request,
                                              | SET app.user_id, as role freshloop_app
                                              v
                                        Neon Postgres (row-level security)
```

- **Database:** one Neon project with a branch per environment (see `docs/ENVIRONMENTS.md`): `production`, `dev`, and `schema-test` (synthetic data, used by tests). Branches are isolated copies; each has its own Neon Auth instance.
- **Schema (11 tables in `public`):** `households`, `household_members`, `household_invites`, `food_items`, `waste_reasons`, `notification_preferences`, `reminders`, `recipes`, `recipe_ingredients`, `shopping_lists`, `shopping_list_items`. SQL lives in `backend/db/migrations/`.
- **Data model rules enforced by the database:** every dated item carries an expiry source (`printed`, `ai_estimated`, `manual`) and kind; an AI estimate may carry a 0 to 1 confidence; a wasted item needs a waste reason; a household cannot lose its last owner; reminders default to 3 days before expiry.
- **Access control:** row-level security on every table; roles viewer < member < admin < owner. The API connects as the restricted login role `freshloop_app`, which can only act through `app_user`'s policies and cannot read Neon Auth's user, session or account tables. The owner role is never used by the app.
- **Request path:** the API verifies the token (EdDSA only; issuer and audience pinned), sets `app.user_id` transaction-locally, and Postgres decides what the caller may see or change. The API's own checks are a second layer.
- **Secrets:** connection strings live only in Vercel environment variables (sensitive) or the developer's own session, never in the repository or the app bundle. Only public URLs go into `EXPO_PUBLIC_*` variables.

## 9. Hosting and environments (Vercel + Neon)

Full detail, commands and the Railway CLI comparison are in [`docs/ENVIRONMENTS.md`](docs/ENVIRONMENTS.md).

| | Git branch | Backend (Vercel) | Frontend (Vercel) | Database |
|---|---|---|---|---|
| **Production** | `main` | Production deployment of `freshloop-backend` | Production deployment of `freshloop-app` | Neon `production` + its Neon Auth |
| **Dev** | `dev` | Preview deployment of the `dev` branch (branch-specific variables) | Preview deployment of the `dev` branch | Neon `dev` + its Neon Auth |
| **Tests / CI** | pull requests | none | none | Neon `schema-test` |

Deployment Protection (Vercel Authentication) stays on for non-production deployments.

## 10. Development workflow (mandatory)

1. Every new feature is developed in its own Git branch, cut from `dev`.
2. After each feature, run regression and end-to-end tests.
3. Run Claude's built-in Security Review on the change.
4. Open a GitHub pull request only after all required checks pass; it targets `dev`.
5. `main` changes only by a reviewed pull request from `dev`.

The full rules are in `CLAUDE.md`; the automated checks are in `.github/workflows/ci.yml`.

## 11. Testing strategy

| Level | Where | What |
|---|---|---|
| Unit and regression | `app` (Jest), `backend` (Vitest) | Domain rules, parsers, auth, API client, token handling, request validation, error mapping |
| Integration | `backend/tests/integration.test.ts` against Neon `schema-test` | The real repository SQL under row-level security; refuses to run on any database not marked `freshloop:schema-test` |
| End to end | Scripted API checks and browser checks | Sign-in, add, list, change and consume an item through the running API and the web build |
| Security | Security Review, smoke checks, auth tests | Token forgery (HS256, `alg: none`), missing tokens, CORS, leaked internals, secret scan |
| Accessibility | axe-core on the web build, contrast test, manual VoiceOver or TalkBack | WCAG AA |

## 12. Out of scope for the first version, and roadmap

AI recipes, a shopping-list screen, shared-household screens, statistics, Google or Apple login, server-side reminders, per-user request rate limiting (a per-IP Vercel Firewall rule is already in place), OCR in a server function. The schema already contains households, recipes and shopping lists so these can be added without a redesign.
