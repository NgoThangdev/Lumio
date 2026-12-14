# Lumio

Household inventory app: stock with FEFO batches, five-level presence items, shopping trips, and attention notifications. npm workspaces: `apps/api` (NestJS, Prisma/PostgreSQL), `apps/web` (React/Vite PWA), `packages/shared`.

## Where to read

| Need | Read |
| --- | --- |
| Short product introduction | [docs/specs/product-overview.md](docs/specs/product-overview.md) |
| Product behavior (authoritative) | [docs/specs/master-prompt.md](docs/specs/master-prompt.md) |
| What Phase 1 includes | [docs/specs/phase-1-scope.md](docs/specs/phase-1-scope.md) |
| Meals feature spec (added to Phase 1) | [docs/specs/meals-mvp.md](docs/specs/meals-mvp.md) |
| Default catalog and starter items (source data, read by a test) | [docs/specs/p3-starter-templates.md](docs/specs/p3-starter-templates.md) |
| Phase 1 todo, open questions | [docs/phase-1-todo.md](docs/phase-1-todo.md) |
| API behavior per area | `apps/api/*_CONTRACT.md` (start with `AUTH_CONTRACT.md`, `INVENTORY_READ_CONTRACT.md`, `INVENTORY_ACTIONS_CONTRACT.md`) |
| Frontend structure and rules | [docs/frontend/architecture.md](docs/frontend/architecture.md), [conventions.md](docs/frontend/conventions.md), [design-system.md](docs/frontend/design-system.md) |
| Deployment and production migrations | [docs/deployment.md](docs/deployment.md) |
| Rules for agents | [AGENTS.md](AGENTS.md), [CLAUDE.md](CLAUDE.md) |

When docs and code disagree, verify against source, migrations, and tests, then fix the doc.

## Local development

Requires Node 24. Copy `.env.example` to `.env` and start PostgreSQL with `docker compose up -d` (see `compose.yaml`). Then, from the repository root:

```
npm install
npm run start:dev -w @lumio/api
npm run dev -w @lumio/web
```

Prisma commands run from `apps/api`. Check the database target and migration status before applying migrations.

## Checks

```
npm run lint -w @lumio/api && npm run test -w @lumio/api && npm run build -w @lumio/api
npm run lint -w @lumio/web && npm run i18n:check -w @lumio/web && npm run build -w @lumio/web
```

These match `.github/workflows/pr-checks.yml`. CI does not run API e2e or Playwright.

### Isolated database tests

Set `TEST_DATABASE_URL` in the root `.env` using the placeholder in `.env.example`:
use the same local PostgreSQL server and credentials as development, with a separate
database such as `lumio_test`. Keep `DATABASE_URL` pointing to `lumio_local` for
normal development. Never commit credentials.

From the repository root:

```sh
node apps/api/scripts/test-db.mjs prepare
npm run test:e2e -w @lumio/api
npx playwright test -c apps/web/playwright.config.ts
```

`prepare` creates the test database if missing and applies migrations with
`prisma migrate deploy`. To discard test data, stop test runs and their servers, then run:

```sh
node apps/api/scripts/test-db.mjs reset
```

`reset` drops and recreates only the database named by `TEST_DATABASE_URL`, then
applies migrations. Both commands and both test suites require a database name
ending in `_test` on `127.0.0.1` or `localhost`; they refuse a missing or invalid URL.
Neither command uses `prisma migrate reset` or `db push`.

Playwright automatically starts the API on port 3100 and Vite on port 5174;
both ports must be free. Normal dev on 5173/3000 against `lumio_local` is unaffected.
See [the browser test guide](apps/web/e2e/README.md) for Chrome requirements and fixture behavior.
