# FRESHLOOP

A mobile app (Android + iPhone) that reduces household food waste: inventory management, receipt scanning, and expiry alerts. The initial audience is students living alone or with roommates. This is an academic project: the goal is a working app, not a mockup.

## Repository layout

- `app/` – Expo (React Native + TypeScript) app, Expo SDK 58. See `app/AGENTS.md` for Expo-specific rules: routes live in `app/src/app/`, use `npx expo install`, and never edit `ios/` or `android/` by hand.
- `app/src/domain/` – pure business logic with no React or Expo imports. All product rules live here and are covered by tests.
- `app/src/data/` – app state. Local storage on the device by default; when `EXPO_PUBLIC_API_URL` and `EXPO_PUBLIC_NEON_AUTH_URL` are set, the account and items live on the server through the backend API.
- `backend/` – Vercel serverless functions (TypeScript) between the app and Neon Postgres. See `backend/README.md`. Database migrations are in `backend/db/migrations/`.
- `PRD.md` – product requirements, UI/UX, technology, Neon database and Vercel hosting. `docs/ENVIRONMENTS.md` – Dev and Production environments and the Vercel vs Railway comparison. Update them when a requirement or the architecture changes.
- `design/` – screens generated in Google Stitch (HTML and screenshots), the visual reference for the screens; their HTML is not copied into the app. (The export is not in the repository at the moment.)
- The `app/` (frontend) and `backend/` folders stay separate, each with its own `package.json`, tests and deployment.

## Commands

From `app/`:

```bash
npm test               # Jest (jest-expo preset)
npx tsc --noEmit       # typecheck
npx expo lint          # lint
npx expo start         # dev server (Expo Go on a phone)
npx expo export --platform web   # web build for screenshots / Playwright / axe checks
```

From `backend/`:

```bash
npm run typecheck      # tsc --noEmit
npm test               # unit tests (no network or database)
npm run test:integration   # real database, Neon `schema-test` only (needs TEST_DATABASE_URL, TEST_USER_ID)
npm run test:e2e           # sign in and use the running API (needs E2E_API_URL, NEON_AUTH_URL, E2E_EMAIL, E2E_PASSWORD)
npm run dev            # local API on port 3000 (vercel dev needs symlink rights on Windows)
```

## Mandatory workflow

These rules apply to every change, by people and by Claude.

1. **One branch per feature.** Every new feature is developed in its own Git branch, cut from `dev` and named `feature/<short-name>` (`fix/<short-name>` for bug fixes). Never commit directly to `main` or `dev`.
2. **Regression and end-to-end tests after each feature.** When a feature is implemented, run the full regression suite (app and backend unit tests, typecheck, lint) and the end-to-end checks that cover it: the integration test against `schema-test`, the API end-to-end test, and for UI changes the web build with the axe-core audit. A new feature adds tests for itself. A failing or skipped required check means the feature is not done.
3. **Run Claude's built-in Security Review.** Before a pull request, run `/security-review` on the branch. Fix every finding, or write in the pull request why it does not apply.
4. **Open a GitHub pull request only after all required checks pass.** The pull request targets `dev`, lists the checks that were run and their results, and links the requirement it implements. `dev` reaches `main` only by a reviewed pull request, and only with the owner's approval.

Related safety rules:

- Preserve `main` and `dev`. Never force-push, rewrite or delete them.
- Never run tests, migrations or experiments against the Neon `production` branch. Integration tests run only on `schema-test` (the test refuses any other database). Production changes need the owner's explicit approval and a fresh snapshot first.
- Environments are isolated: Dev uses the Neon `dev` branch and Preview deployments of `dev`; Production uses the Neon `production` branch and Production deployments of `main`. Never reuse a connection string, Neon Auth URL or password across environments (see `docs/ENVIRONMENTS.md`).
- Keep Vercel Deployment Protection on for non-production deployments. Do not deploy to production without the owner's approval.

## Branches

- `main` – stable code only. Changes reach it by a reviewed pull request from `dev`.
- `dev` – ongoing development. New work branches off `dev` and merges back into it by pull request.
- Never commit directly to `main`.

## MVP scope (spec section 15)

Sign-up with email and password · receipt photo + OCR · review and fix the recognized items before saving · manual add · expiry date entry · inventory with quantity updates · mark as consumed/discarded (the reason is optional) · expiry alerts · dashboard.
Out of the MVP (later stages): AI recipes, AI agent, shopping list, shared household, statistics, Google/Apple login.

## Product rules (must not break)

- Nothing from a receipt enters the inventory without user approval.
- Reminders: 3 days before a **user-verified** expiry date, and again on the day itself (09:00 local time).
- On the expiry day an item becomes `needs_check`. Items are **never deleted automatically**.
- Distinguish `use_by` from `best_before`. Items past their `use_by` date are never suggested for use.
- Distinguish a user-entered date (`dateSource: 'user'`) from an estimated one (`'estimated'`). Never display an estimate as a certain date, and never treat it as a food-safety confirmation.
- Usage reporting is optional; the user is asked to update quantities only when an item nears expiry.

## UI conventions

- Hebrew is the default language, RTL layout. All UI text goes through i18n. Planned languages: Hebrew, Arabic, English, Russian.
- Mobile-first; colors and spacing come from `src/theme.ts` (taken from the Stitch design).

## Accessibility (Israeli Standard 5568 / WCAG AA)

Israeli law (Equal Rights for Persons with Disabilities, service accessibility regulations) requires digital services to meet Israeli Standard 5568, which is based on WCAG at level AA. Every screen must keep:

- Text contrast of at least 4.5:1, and 3:1 for control borders (`inputBorder`). New colors go in `src/ui/theme.ts` and must pass `src/ui/__tests__/contrast.test.ts`.
- A spoken name for every control: `accessibilityLabel` on icon-only buttons, the visible label on inputs (`Field` does this), and `header` on screen and section titles (`<T header>`).
- Decorative icons and color stripes hidden from screen readers with `{...decorative}` from `src/ui/a11y.ts`. Information is never conveyed by color alone.
- Touch targets of at least 44pt (`TOUCH`).
- No fixed heights that clip text: font sizes follow the device setting.
- Animations stop when the OS "reduce motion" setting is on (`useReduceMotion`).
- Status changes announced with `announce()`; form errors shown as text with `accessibilityRole="alert"`.
- The accessibility statement (`src/app/accessibility.tsx`, text in `src/i18n/statement.he.ts`) updated with every accessibility change, including `lastUpdated` and the coordinator's contact details in `src/config/accessibility.ts`.

Before merging UI changes, run the axe-core audit on the web build (`npx expo export --platform web`) and check with VoiceOver or TalkBack on a device.

## Secrets

- Never commit keys. API keys (Stitch, OCR) and the database connection string come from environment variables, e.g. `STITCH_API_KEY`, `DATABASE_URL`. Real values live in Vercel's environment variables or a developer's own terminal session; `.env*` files stay git-ignored (only `.env.example` files are committed).
- Only public URLs go into `EXPO_PUBLIC_*` variables, because those are baked into the app bundle. Never a database connection string, password or API key.
- The OCR key must not ship inside the app bundle; call OCR through a small server function.
- The app connects to the database only through the backend, which uses the restricted `freshloop_app` role. Never use the database owner role in the backend.
