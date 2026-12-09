# Auth, household creation and readiness API contract

## Session cookie

Register and sign-in set `lumio_session` with `HttpOnly`, `SameSite=Lax`, `Path=/api` and a 30-day max age. `Secure` is added when `NODE_ENV` is `production`. The session also expires on the server after 30 days; the database stores only a hash of the token.

If the register or sign-in request carries a well-formed session token, that old session is deleted when the new one is created.

## Auth routes

| Route | Body | Success |
| --- | --- | --- |
| `POST /api/auth/register` | `{ email, password }` | `201` `{ id, email }`, sets the cookie |
| `POST /api/auth/sign-in` | `{ email, password }` | `201` `{ id, email }`, sets the cookie |
| `GET /api/auth/me` | none; session required | `200` `{ id, email }` |
| `POST /api/auth/sign-out` | none; session required | `201` `{ signedOut: true }`, deletes the session and clears the cookie |

`email` is trimmed and lower-cased, must look like an email address and be at most 254 characters. `password` is 8 to 128 characters. Both must be strings. These rules apply to register and sign-in.

| Status | Message | When |
| --- | --- | --- |
| `400` | `Email and password are required.`, `Enter a valid email address.` or `Password must be 8 to 128 characters.` | Invalid register or sign-in input. |
| `401` | `Invalid email or password.` | Sign-in with an unknown email or wrong password. |
| `401` | `Sign in to continue.` | `me` or `sign-out` without a valid, unexpired session. |
| `409` | `An account with this email already exists.` | Register with a used email. |

## Create household

`POST /api/households` with `{ name, locale? }` requires a session. `name` must be a non-blank string and is trimmed. Optional `locale` accepts `vi` or `en` and defaults to `en` when omitted. The household, the caller's `ADMIN` membership, and the [default catalog](CATALOG_CONTRACT.md#default-catalog) are created in the same transaction. Success is `201` `{ id, name }`.

Errors: `400` `Household name is required.` or `INVALID_LOCALE`; `401` `Sign in to continue.`

## Readiness

`GET /api/ready` needs no session. It runs a database query and returns `200` `{ "status": "ok" }`, or `503` `Service unavailable` without database error details.

## Sources

Paths are under `apps/api/src`.

- Cookie: `auth/auth.service.ts:18-19` (name, age), `auth/auth.controller.ts:29-37` (attributes), `:82` (clear).
- Sessions: `auth/auth.service.ts:21-23` (hash), `:83-99` (create, replace old), `:147-155` (expiry).
- Auth routes, bodies and responses: `auth/auth.controller.ts:25-84`; `201` for `POST` and `200` for `GET` are the NestJS defaults.
- Auth validation and errors: `auth/auth.service.ts:35-50` (`400`), `:119-121` (`409`), `:138-140` (`401` sign-in), `auth/session.guard.ts:23` (`401` session).
- `POST /api/households`: `households/households.controller.ts:16-18,31-37`, `households/households.service.ts` (`name`, `locale`, errors, membership, catalog, response).
- `GET /api/ready`: `app.controller.ts:26-48`.
