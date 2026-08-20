# watzbot-monorepo

Turborepo monorepo containing:

| Path              | What it is                                            | Dev port |
| ----------------- | ------------------------------------------------------ | -------- |
| `apps/api`        | NestJS API, using Prisma ORM against Postgres            | `3001`   |
| `apps/web`        | Next.js customer-facing app                             | `3000`   |
| `apps/admin`      | Next.js admin / backoffice app                          | `3002`   |
| `packages/ui`     | Shared React component library used by `web` and `admin`| —        |

## Prerequisites

- Node.js 20+
- [pnpm](https://pnpm.io) (`corepack enable` will pick up the pinned version)
- Docker (for the local Postgres database)

## Getting started

```bash
pnpm install
pnpm dev
```

`pnpm dev` starts a local Postgres container (via Docker Compose) and waits for it to be
healthy, then runs the API, web app, and admin app together via Turborepo.

- Web: http://localhost:3000
- Admin: http://localhost:3002
- API: http://localhost:3001

On first run, apply the Prisma schema to your local database:

```bash
pnpm db:migrate:dev
```

## Common commands

| Command               | What it does                                                   |
| ---------------------- | ---------------------------------------------------------------|
| `pnpm dev`              | Start Postgres (Docker) + api/web/admin in dev mode, in parallel |
| `pnpm build`            | Build all apps and packages                                    |
| `pnpm lint`             | Lint the whole repo (single root ESLint config)                 |
| `pnpm check-types`      | Type-check all apps and packages                                |
| `pnpm db:up`            | Start only the Postgres container                               |
| `pnpm db:down`          | Stop the Postgres container                                     |
| `pnpm db:reset`         | Stop Postgres and delete its data volume                        |
| `pnpm db:migrate:dev`   | Run Prisma migrations against the local database                |
| `pnpm db:generate`      | Regenerate the Prisma client                                    |
| `pnpm db:studio`        | Open Prisma Studio                                               |

## Structure

```
apps/
  api/      NestJS API (Prisma ORM, apps/api/prisma/schema.prisma)
  web/      Next.js customer app (App Router, Tailwind CSS)
  admin/    Next.js admin app (App Router, Tailwind CSS)
packages/
  ui/       Shared component library (@repo/ui), consumed by web and admin
docker-compose.yml   Local Postgres for development
turbo.json            Turborepo task pipeline
.gitignore            Single, repo-wide gitignore (no per-app copies)
eslint.config.mjs     Single, repo-wide ESLint config (no per-app copies)
```

## Notes

- There is one `.gitignore` and one `eslint.config.mjs` at the repo root covering every app
  and package — apps don't carry their own copies. The root ESLint config scopes different
  rule sets by path: `eslint-config-next` for `apps/web`/`apps/admin`, a type-checked
  `typescript-eslint` + Prettier setup for `apps/api`, and a plain `typescript-eslint` setup
  for `packages/ui`.
- The Postgres container is published on host port `5433` (not the default `5432`) to avoid
  clashing with other local Postgres instances. Adjust `docker-compose.yml` and
  `apps/api/.env` together if you change it.
- `apps/api` uses Prisma 7's `prisma-client` generator; the generated client lives in
  `apps/api/generated/prisma` (gitignored) and is regenerated automatically on `pnpm install`
  (via a `postinstall` hook) and whenever `apps/api/prisma/schema.prisma` changes.
- `packages/ui` ships raw TypeScript/TSX (no build step); Next.js transpiles workspace
  packages automatically, and each app's `globals.css` includes an explicit Tailwind
  `@source` directive pointing at `packages/ui/src` so component class names are picked up.
- Each app has its own `.env.example` — copy to `.env` / `.env.local` and adjust as needed.
  `apps/api/.env` already points at the Docker Compose Postgres instance by default.
