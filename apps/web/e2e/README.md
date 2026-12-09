# Local mobile browser acceptance

Run from the repository root with dependencies installed (including
`@playwright/test` in `apps/web`) and system Google Chrome available. No browser
download is needed: the sole project uses channel `chrome`, a 390x844 viewport,
mobile emulation, and touch input.

Set `TEST_DATABASE_URL` in the root `.env` or process environment to a local
PostgreSQL database whose name ends in `_test`, for example
`postgresql://USER:PASSWORD@127.0.0.1:55432/lumio_test?schema=public`.
Use the same local PostgreSQL server and credentials as development (see
`.env.example`), but keep `DATABASE_URL` pointing to `lumio_local`. Never commit credentials.
Existing process environment values take precedence over `.env`. Node 24 is required.

Prepare the database from the repository root, then run Playwright from `apps/web`:

```sh
node apps/api/scripts/test-db.mjs prepare
cd apps/web
npx playwright test
```

Alternatively, run from the repository root:

```sh
npx playwright test -c apps/web/playwright.config.ts
```

`prepare` creates the test database if missing and applies migrations with
`prisma migrate deploy`. API e2e uses the same isolated database; run it from the root:

```sh
npm run test:e2e -w @lumio/api
```

To discard test data, stop test runs and their servers, then run from the root:

```sh
node apps/api/scripts/test-db.mjs reset
```

`reset` drops and recreates only the database named by `TEST_DATABASE_URL`, then
applies migrations. Both commands refuse targets outside `127.0.0.1`/`localhost`
or database names without the `_test` suffix. Neither uses `prisma migrate reset`
or `db push`. API e2e also refuses a missing or invalid `TEST_DATABASE_URL`.

Playwright starts its own API with `npm run start -w @lumio/api` on port 3100
and `DATABASE_URL` set to the guarded `TEST_DATABASE_URL`. It starts Vite on
`http://127.0.0.1:5174`, with `LUMIO_API_PROXY_TARGET=http://127.0.0.1:3100`.
Both ports must be free: existing servers are never reused. Normal Vite dev
still uses port 5173 and proxies to port 3000 when the proxy variable is unset.
Development on 5173/3000 against `lumio_local` is unaffected.
Playwright does not prepare the database or run migrations.

The configuration refuses to load unless `TEST_DATABASE_URL` targets a PostgreSQL
database ending in `_test` on `127.0.0.1` or `localhost`. Only `schema` and
`sslmode` URL query parameters are accepted, preventing connection overrides.
Before fixture writes, the readiness check requires `GET /api/ready` through
the Vite proxy to return `{ "status": "ok" }`. Redirects are rejected.
Readiness only runs `SELECT 1`; database isolation comes from the guarded URL
passed to the API that Playwright starts.
`--list` validates the configuration and discovers tests without starting servers,
running global setup, or creating fixtures.

Each test requesting the `household` fixture gets a timestamp/random run ID,
an account `e2e-<runId>-admin@example.test`, household `E2E <runId>`, category,
and location. `createMember()` registers a separate namespaced user and accepts
an Admin-created invitation through the public API. `createItem()` creates a
namespaced quantity item in that household. `authenticate(page, user?)` copies
that user's HttpOnly session cookie into the browser and opens Home; it defaults
to the Admin. Import `test` and `expect` from `./fixtures` in specs.

Use only IDs returned by the test's own fixture. Additional API setup and reads
must stay within that household; never discover, modify, or delete other data.
Use accessible browser locators such as `getByRole` and `getByLabel`.

**The suite creates persistent data and never cleans it up.** Disposing request
contexts only releases local resources. There are no delete calls, global data
cleanup, committed credentials, or saved authentication state files.

Compile the harness independently of app compilation:

```sh
npx tsc -p apps/web/e2e/tsconfig.json --noEmit
```
