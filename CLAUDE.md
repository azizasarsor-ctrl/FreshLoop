# FRESHLOOP

A mobile app (Android + iPhone) that reduces household food waste: inventory management, receipt scanning, and expiry alerts. The initial audience is students living alone or with roommates. This is an academic project: the goal is a working app, not a mockup.

## Repository layout

- `app/` – Expo (React Native + TypeScript) app, Expo SDK 58. See `app/AGENTS.md` for Expo-specific rules: routes live in `app/src/app/`, use `npx expo install`, and never edit `ios/` or `android/` by hand.
- `app/src/domain/` – pure business logic with no React or Expo imports. All product rules live here and are covered by tests.
- `app/src/data/` – data layer behind an `InventoryRepo` interface (local storage first, Firebase later).
- `design/` – screens generated in Google Stitch (HTML and screenshots). They are the visual reference for the screens; their HTML is not copied into the app.

## Commands (run from `app/`)

```bash
npm test               # Jest (jest-expo preset)
npx tsc --noEmit       # typecheck
npx expo lint          # lint
npx expo start         # dev server (Expo Go on a phone)
npx expo export --platform web   # web build for screenshots / Playwright checks
```

Run tests, typecheck and lint before declaring a task done.

## Branches

- `main` – stable code only. Changes reach it by merging from `dev`.
- `dev` – ongoing development. New work branches off `dev` and merges back into it.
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

- Never commit keys. API keys (Stitch, OCR, Firebase) come from environment variables, e.g. `STITCH_API_KEY`.
- The OCR key must not ship inside the app bundle; call OCR through a small server function.
