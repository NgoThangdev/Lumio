# Lumio

Household inventory app: stock with FEFO batches, five-level presence items, shopping trips, and attention notifications. npm workspaces: `apps/api` (NestJS, Prisma/PostgreSQL), `apps/web` (React/Vite PWA), `packages/shared`.

## Where to read

| Need | Read |
| --- | --- |
| Product behavior (authoritative) | [docs/specs/master-prompt.md](docs/specs/master-prompt.md) |
| What Phase 1 includes | [docs/specs/phase-1-scope.md](docs/specs/phase-1-scope.md) |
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

These match `.github/workflows/pr-checks.yml`. `npm run test:e2e -w @lumio/api` writes to the configured local database.
