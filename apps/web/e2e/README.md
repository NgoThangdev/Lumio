# Local mobile browser acceptance

Run from the repository root with dependencies installed (including
`@playwright/test` in `apps/web`) and system Google Chrome available. No browser
download is needed: the sole project uses channel `chrome`, a 390x844 viewport,
mobile emulation, and touch input.

Before opting in, confirm the already-running local API at
`http://127.0.0.1:3000` uses database **lumio_local**, with the required migrations
already applied. The web must already run at `http://127.0.0.1:5173` and proxy
`/api` to that API. Playwright does not start servers or run migrations.

PowerShell:

```powershell
$env:LUMIO_E2E_ALLOW_LOCAL = '1'
npx playwright test -c apps/web/playwright.config.ts
```

POSIX shell:

```sh
LUMIO_E2E_ALLOW_LOCAL=1 npx playwright test -c apps/web/playwright.config.ts
```

The guard refuses a real run unless `LUMIO_E2E_ALLOW_LOCAL` is exactly `1`, then
requires a successful `GET /api/ready` returning `{ "status": "ok" }` through the
web proxy before fixture writes. Redirects are rejected. Readiness only runs
`SELECT 1`; it exposes no database name, so it cannot prove `lumio_local` is the
configured database. Confirm the API target yourself before setting the flag.
`--list` discovers tests without running global setup or creating fixtures.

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
