# FreshLoop backend

Vercel serverless functions (Node, TypeScript) between the mobile app and Neon Postgres.

```
app (Expo)  --Bearer JWT-->  Vercel function  --SQL as freshloop_app-->  Neon Postgres (row-level security)
     \--- sign in / sign up ---> Neon Auth (issues the JWT)
```

The app never holds a database credential. Each request is verified against Neon Auth's public keys, then runs in **one transaction** with `app.user_id` set to the caller, so Postgres row-level security decides what that user can see and change. The API's own checks are a second layer, not the only one.

## Endpoints

All endpoints except `/api/health` need `Authorization: Bearer <Neon Auth JWT>`.

| Method | Path | Body | Result |
|---|---|---|---|
| GET | `/api/health` | | `{ ok: true }` (no auth, no database) |
| GET | `/api/me` | | `{ userId, householdId }`; creates a personal household on first call |
| GET | `/api/items` | | `{ items: Item[] }` (including consumed/discarded) |
| POST | `/api/items` | `{ items: [{ name, quantity, unit?, price?, expiryDate?, dateType?, dateSource?, receiptId? }] }` | `201 { items }` |
| PATCH | `/api/items/:id` | any of the fields above; `null` clears `unit`, `price`, `expiryDate` | `{ item }` |
| POST | `/api/items/:id/remove` | `{ how: "consumed" \| "discarded", reason? }` | `{ item }` |
| GET / PUT | `/api/settings` | `{ notifications: boolean }` | `{ notifications }` |

`Item` is the app's own model (`app/src/domain/types.ts`). There is deliberately **no delete**: items are never deleted automatically, and the app only marks them consumed or discarded.

Errors are `{ error: { code, message } }` with 400 (invalid input), 401, 404, 405, 409 (item already removed) or 500 (details are never returned).

## Environment variables

See `.env.example`. Set them in Vercel (Project Settings > Environment Variables), never in the repo.

- `DATABASE_URL`: pooled connection string for the **`freshloop_app`** role (not the owner role).
- `NEON_AUTH_URL`: the branch's Neon Auth base URL.
- `ALLOWED_ORIGINS`: optional, only for Expo web.

Use the `schema-test` branch's values for Preview deployments and production's values only for Production, so previews can never touch production data.

## Develop and test

```bash
npm install
npm run typecheck
npm test                  # unit tests, no network or database needed
```

Integration test against a real database (only ever the `schema-test` branch):

```powershell
$env:TEST_DATABASE_URL = '<schema-test freshloop_app connection string>'
$env:TEST_USER_ID = '<id of an existing user in neon_auth.user on that branch>'
npm run test:integration
```

The test refuses to run unless the database is marked `freshloop:schema-test` (`comment on database`), creates its own throwaway household and deletes only that, so it never touches a real user's data.

End-to-end test through sign-in and the HTTP API (a throwaway account on `schema-test` or `dev`, never production):

```powershell
$env:E2E_API_URL = 'http://localhost:3000'          # npm run dev, or a Preview URL
$env:NEON_AUTH_URL = '<the Neon Auth URL of the same environment>'
$env:E2E_EMAIL = '<test account email>'
$env:E2E_PASSWORD = '<test account password>'
npm run test:e2e
```

The script allows 60 s per test (`--testTimeout=60000`): the first requests to a Preview can be slow while the serverless function and the Neon compute start, and Vitest's default of 5 s is too short. A failure prints the HTTP status and API error code (for example `GET /api/me: expected HTTP 200, got 500 (internal_error)`, which usually means the deployment's `DATABASE_URL` is stale).

For a protected Preview URL also set `E2E_BYPASS_SECRET` (Vercel "Protection Bypass for Automation"). Environments, variables and deployment are described in [`../docs/ENVIRONMENTS.md`](../docs/ENVIRONMENTS.md).

## Database

`db/migrations/` holds the schema as SQL. `001_baseline.sql` is what production has. `002_app_alignment.sql` is on `schema-test` only until it is approved for production.

## Security notes

- Tokens are verified with EdDSA only, against the Neon Auth JWKS, with issuer and audience pinned to the auth origin. Expired, wrong-key, wrong-issuer, HS256 and non-UUID-subject tokens are rejected (see `tests/auth.test.ts`).
- `app.user_id` is set with `set_config(..., true)` inside the transaction, so it cannot leak between requests on a pooled connection.
- Anyone holding the `DATABASE_URL` could set `app.user_id` to any value. Keep it in Vercel's encrypted environment variables only.
- Not yet implemented: request rate limiting.
