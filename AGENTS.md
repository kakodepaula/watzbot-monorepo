# watzbot

A multi-tenant SaaS that lets micro/small/medium businesses stand up a WhatsApp bot without
writing code: a team of specialized conversational agents (seller, attendant, scheduler, cashier,
and others), coordinated by an orchestrator, configurable through wizards ranging from
fully-guided to fully custom.

This file orients AI coding agents working in this repo. Read the linked documents before making
non-trivial changes — this project has real domain complexity (a routing/handoff state machine,
tiered feature gating, cost-sensitive model selection) that isn't guessable from the code alone.

## Read first

- [docs/agents/product-spec.md](docs/agents/product-spec.md) — what watzbot is: plans, build
  tiers, the agent catalog, orchestrator/routing design, knowledge base design, conversation
  memory design. Business + product context, technical depth.
- [docs/agents/architecture.md](docs/agents/architecture.md) — how it's built: tech stack,
  multi-tenancy, provider abstractions, data model sketch.
- [docs/agents/glossary.md](docs/agents/glossary.md) — ubiquitous language. Use these exact terms
  in code and discussion.
- [docs/agents/build-status.md](docs/agents/build-status.md) — what's actually implemented right
  now vs. still just spec. Check this before assuming something exists.

Not yet written (do not assume these exist): `docs/agents/coding-guidelines.md`,
`docs/agents/review-guidelines.md`. Until they exist, match the conventions already present in
`apps/api`, `apps/web`, `apps/admin`, and `packages/ui` rather than inventing new ones.

## Human-facing documentation

A parallel human-readable document set — same underlying facts, product/business register instead
of technical depth — is now fully written, starting at [docs/PROJECT.md](docs/PROJECT.md):
`docs/product/` (agent team, getting set up, plans & pricing), `docs/architecture/overview.md`,
`docs/decisions.md`, and `docs/roadmap.md`. External Miro/Figma links for visual
workflows/wireframes/datamaps will be referenced from there, not duplicated here.

## Working conventions for this repo

- Both `product-spec.md` and `architecture.md` have explicit "Open Decisions" sections. Treat
  anything listed there as genuinely unresolved — surface it rather than silently picking an
  answer while implementing.
- Update `build-status.md` when you implement something it lists as not started, or when a design
  in `product-spec.md`/`architecture.md` changes based on new decisions.
- Monorepo tooling: single root `.gitignore` and single root `eslint.config.mjs` cover the whole
  repo — do not add per-app copies of either. See the root `README.md` for the day-to-day command
  reference (`pnpm dev`, `pnpm build`, `pnpm lint`, etc.).
