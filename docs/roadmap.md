# Roadmap

What's actually running today vs. what's designed but not yet built. For the continuously-updated,
implementation-level version of this, see
[docs/agents/build-status.md](./agents/build-status.md) — that one is the source of truth; this is
the plain-language snapshot of it.

## Built so far

The technical foundation only — no business logic yet:

- The underlying project structure: a backend service, a customer-facing app, an admin app, and a
  shared component library, all wired to run together with one command locally.
- A local database set up and connected to the backend, but with none of watzbot's actual data
  (businesses, conversations, specialists) modeled in it yet.
- Placeholder pages proving the customer-facing and admin apps share a common visual foundation —
  no real screens, no login, no wizards yet.

## Designed, not yet built

Everything that actually makes watzbot watzbot has been fully designed — see
[docs/PROJECT.md](./PROJECT.md) and the rest of this document set, or
[docs/agents/product-spec.md](./agents/product-spec.md) /
[docs/agents/architecture.md](./agents/architecture.md) for the precise version — but none of it is
running code yet:

- Businesses, staff accounts, and permissions
- Logging in and signing up
- The two ways of connecting to WhatsApp
- The coordinator and the full specialist team
- The knowledge base a business's specialists answer from
- Remembering customers between conversations
- The human handoff dashboard
- Billing and the four plans
- The three setup tiers (guided, customized, fully custom)
- Production hosting — chosen, but nothing deployed to it yet

## A reasonable build order (not yet committed)

One sensible sequence, based on what depends on what — not a confirmed plan, just a starting point
to react to:

1. **Foundation** — businesses, staff accounts, login, and the underlying data model everything
   else builds on.
2. **A working bot, the simplest way** — the default WhatsApp connection, the guided setup wizard,
   and a first working specialist team (starting with the Attendant).
3. **The full team** — the coordinator, the rest of the specialists, and the knowledge base they
   answer from.
4. **People, not just bots** — the human handoff dashboard, so staff can step in from day one of
   real usage rather than after the fact.
5. **Getting paid** — the four plans and billing.
6. **The advanced paths** — the customized and fully-custom setup tiers, the official WhatsApp
   connection, and bring-your-own-key.
7. **Ship it** — deploy to production hosting.

This is deliberately a suggestion, not a locked roadmap — the actual order should flex around
whatever's most useful to prove out first.
