# watzbot

watzbot lets a Brazilian micro, small, or medium business run its entire WhatsApp storefront
without writing a single flowchart or hiring a developer. Instead of one chatbot trying to do
everything — answer questions, take orders, book appointments, handle complaints — watzbot gives
the business a small team: a Seller who knows the catalog, a Cashier who takes payment, a
Scheduler who books the slot, a Support agent who handles what goes wrong. A coordinator (the
Orchestrator) reads every message and decides who picks it up, so nobody has to design that logic
by hand.

This document is the starting point. For more depth, see:

- [docs/product/agent-team.md](./product/agent-team.md) — the specialists, how they're
  coordinated, and when a human takes over
- [docs/product/getting-set-up.md](./product/getting-set-up.md) — the three build tiers and how a
  business's team gets assembled
- [docs/product/plans-and-pricing.md](./product/plans-and-pricing.md) — the four plans, full
  pricing, and the reasoning behind it
- [docs/architecture/overview.md](./architecture/overview.md) — how it's built, in plain language
- [docs/decisions.md](./decisions.md) — the notable calls made along the way, and why
- [docs/roadmap.md](./roadmap.md) — what's live today vs. what's planned

The technical/AI-agent-oriented version of all of this — the same facts, denser and more
precise — lives in [docs/agents/](./agents/), starting with
[docs/agents/product-spec.md](./agents/product-spec.md).

## The problem

WhatsApp is where small business already happens in Brazil — customers expect to order, ask, and
book there, not on a separate app or website. But the tools built for this are inboxes and CRMs
(shared team inboxes, contact pipelines, messaging infrastructure) — they help a human answer
faster, they don't run the business end for you. On the other end, no-code chatbot builders exist,
but they're single-flow tools: one bot, one script, and the business owner is the one who has to
design what happens when a customer asks something the script didn't anticipate.

watzbot's bet is that the right unit isn't "one bot" — it's a small, coordinated team, the way a
real storefront has a person who sells, a person who takes payment, and a person who handles
problems, rather than one employee doing all of it badly.

## How it works

**A team, not a script.** Depending on what the business does, watzbot assembles some subset of:
an **Attendant** (answers questions from the business's own menu/catalog/FAQ), a **Seller** (walks
a customer through the catalog and starts an order), a **Cashier** (collects payment), a
**Dispatcher** (tracks delivery), a **Scheduler** (books appointments or reservations), a
**Support** agent (handles complaints, returns, refunds), and a **Lead Qualifier** (for businesses
where the "sale" happens off-chat — a test drive, a house viewing — it gathers what a salesperson
needs and hands off the lead).

**A coordinator, not a flowchart.** The business never wires these together. An **Orchestrator**
reads each incoming message and routes it to whichever specialist actually fits — a question about
opening hours goes to the Attendant, "I want to order two pizzas" goes to the Seller. If a
conversation is already being handled by one specialist and the customer changes subject entirely,
the Orchestrator can hand it to a different one mid-conversation, without the customer noticing
anything except a better answer.

**A human is always one click away.** Nothing here traps a customer with a bot that can't help.
Any staff member can take over a live conversation instantly from a dashboard, at any time, no
matter what the bot is doing — and for certain situations (a serious complaint, a delivery problem,
a lead that needs a real salesperson) watzbot hands the conversation to a human automatically,
queued for whoever's available.

**It knows the actual business, not a script.** Every agent answers from the business's real menu,
catalog, service list, or FAQ — kept up to date by the business, not hardcoded by watzbot — so
answers stay accurate as prices, hours, and offerings change.

## Three ways to build it

A business doesn't have to want the same amount of control:

- **Guided** — answer a couple of questions about the business (what kind, how it operates) and
  watzbot assembles the right team and a working bot automatically. No configuration screens.
- **Customized** — the same starting point, but every agent can be rearranged, tuned, and given a
  custom personality and knowledge base.
- **Fully custom** — a from-scratch builder for a business (or a developer working for one) that
  wants to design its own agents and logic entirely. Every custom-built agent still plugs into the
  same Orchestrator, so it behaves like a first-class member of the team, not a bolt-on.

## Who it's for

Any Brazilian business that takes orders, bookings, or questions over WhatsApp: restaurants
(dine-in, delivery, or both), retail stores, salons and clinics, car dealerships, real estate
agencies, and home-service businesses. What agents a given business gets, and how they're wired
together, is decided automatically from what kind of business it is and how it operates (in
person, online, or both) — see [docs/product/getting-set-up.md](./product/getting-set-up.md).

## Plans, in brief

Four tiers, from a free starting point to a fully metered top tier for businesses that outgrow
templates entirely — full numbers in
[docs/product/plans-and-pricing.md](./product/plans-and-pricing.md), precise mechanics in
[docs/agents/product-spec.md](./agents/product-spec.md#plans):

- **Free** — one bot, one agent, enough to try it for real.
- **Two paid template tiers** — a growing message allowance, the full agent catalog, and (from the
  second tier up) the option to run on WhatsApp's own official business platform instead of
  watzbot's default connection.
- **A premium tier** — no cap, full customization, and the option to bring your own AI provider
  keys instead of using watzbot's.

## Why now

Brazil's WhatsApp business tooling market today is inboxes, CRMs, and messaging infrastructure —
useful, but none of it is an AI team that runs the conversation itself. That's the gap watzbot is
built for.
