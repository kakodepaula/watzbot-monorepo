# Build Status

Living document. Update this whenever a piece of [architecture.md](./architecture.md) or
[product-spec.md](./product-spec.md) moves from designed to implemented — this is how a coding
agent picking up the project should figure out what's real vs. still spec.

Last updated: 2026-08-24.

## Built

- Turborepo/pnpm monorepo scaffold: `apps/api` (NestJS + Prisma 7 + Postgres), `apps/web` and
  `apps/admin` (Next.js App Router + Tailwind v4), `packages/ui` (shared components).
- Local dev: Docker Compose Postgres, single `pnpm dev` command boots API + both apps.
- Root-level shared tooling: single `.gitignore`, single `eslint.config.mjs` (path-scoped rules
  per app), shared Prettier config.
- `apps/api` has the Prisma client wired (`PrismaService`/`PrismaModule`) against Postgres, but
  the schema has no domain models yet — no `Account`, no `User`, no `Agent`, nothing from the
  data model sketch in architecture.md.
- `apps/web` and `apps/admin` render a placeholder home page each, proving `@repo/ui` is wired up.
  No real screens, no auth, no wizards.

## Not started

Everything domain-specific: multi-tenancy, auth, WhatsApp Connection Provider (both
implementations), Orchestrator, any Agent, Routing Contract, Resource Types / RAG / pgvector,
Conversation Memory (Customer Profile, Cycle state machine), Triage, async job pipeline
(BullMQ/Redis), billing/Stripe integration, usage metering, the three Build Tier wizards, Persona
Wizard, admin backoffice screens.

Production hosting/deployment: decided but not configured — Railway (all four apps/services, API +
BullMQ worker in one process), Neon (Postgres/pgvector), Upstash (Redis), AWS KMS standalone (BYOK
envelope encryption). See [architecture.md](./architecture.md#hosting--deployment). Still only
runs locally via Docker Compose today.

## Notes for whoever picks this up next

- Read `product-spec.md` and `architecture.md` in full before writing domain code — several
  mechanisms (Cycle/ownership state machine, Triage, Conversation Memory) have non-obvious
  interactions that are easy to get wrong if implemented piecemeal.
- Several things are explicitly marked "Open Decisions" in both docs (confidence-scoring formula,
  final pricing numbers, a couple of taxonomy edge cases) — do not silently resolve these while
  implementing; surface them for a decision first.
- `coding-guidelines.md` and `review-guidelines.md` do not exist yet — until they do, follow the
  conventions already established in `apps/api`/`apps/web`/`apps/admin` (see the existing ESLint
  config and Prisma setup) rather than inventing new ones.
