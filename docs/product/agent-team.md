# The Agent Team

Every watzbot business gets some subset of the same seven specialists, assembled automatically
based on what the business does. None of them are hand-scripted by the business owner — each one
comes with its job already defined, and pulls its answers from the business's own real menu,
catalog, or service list (see [The Knowledge Base](#the-knowledge-base) below).

## The specialists

- **Attendant** — answers questions from the business's FAQ: hours, location, policies, "do you
  have X." No transactions. Every business gets one, and it's the fallback for anything that
  doesn't clearly belong to a more specific agent.
- **Seller** — walks a customer through a catalog or menu, discusses pricing, and starts an order.
  Present for any business that sells something directly in chat — a restaurant, a retail store, a
  beauty business that also sells product.
- **Cashier** — collects payment on an order the Seller started, then passes it along for
  fulfillment. Optional: some businesses handle payment in person instead (a store that's pickup or
  in-person-only), in which case there's no Cashier and staff collect payment manually when the
  customer arrives.
- **Dispatcher** — tracks an order after payment: delivery status, pickup readiness. For physical
  deliveries, it hands the order to a human by default once it's out for delivery, since that's the
  point where a real person (a driver, a status update) takes over.
- **Scheduler** — books a time-bound slot: a restaurant reservation, a salon or clinic appointment,
  a home-service visit, a test drive.
- **Support** — handles complaints, returns, refunds, and warranty claims. Tracked as a proper
  record (not just a chat message), and above a configurable severity a complaint is handed
  straight to a human rather than left to the bot.
- **Lead Qualifier** — for businesses where the actual sale doesn't happen in chat (a car
  dealership, a real estate agency, a home-service job big enough to need a quote, a clinic
  consultation). It asks the qualifying questions a salesperson would ask, then always hands the
  conversation to a human with that information attached — it never tries to close the deal itself.

## How the team is coordinated

**A coordinator reads the first message.** Think of it like a receptionist directing you to the
right department: when a new conversation starts, watzbot's coordinator (the Orchestrator) reads
the message and decides which specialist should take it — "what are your hours" goes to the
Attendant, "I'd like to order two pizzas" goes to the Seller. Nobody at the business writes rules
for this; every specialist simply describes its own job, and the coordinator matches messages
against those descriptions.

**A specialist stays on the case.** Once an agent is handling a conversation, it keeps handling the
customer's follow-ups directly — the coordinator doesn't re-decide on every single message. But if
the customer suddenly changes subject entirely (asks about a complaint mid-order, say), the team
notices and hands off to whichever specialist actually fits, invisibly to the customer — they just
experience a better answer, not a visible transfer.

**Finished work gets handed off directly.** When a specialist completes its job, it can pass the
conversation straight to the next one without looping back through the coordinator — a Seller that
just finished an order hands straight to the Cashier, for example. It's a straight line for the
common cases, not a round-trip every time.

**It can't get stuck in a loop.** watzbot's handoff logic is built so a conversation can't bounce
between agents indefinitely — if a message is genuinely ambiguous even after a couple of handoff
attempts, it goes to a human instead of bouncing forever. A customer is never left stuck with bots
passing them back and forth.

## When a human should take over

Two distinct ways a person gets pulled in:

1. **The bot hands off automatically.** A serious complaint, a delivery running into trouble, a
   lead that needs a real salesperson — these are handed to a human by design, not treated as
   something the bot should push through. When this happens and nobody's grabbed the conversation
   yet, watzbot assigns it to whichever available staff member currently has the lightest load, so
   work doesn't pile up on one person while someone else is idle.
2. **A staff member takes over directly.** At any moment, regardless of what the bot is doing, any
   staff member can grab a live conversation from the dashboard and start answering personally — no
   escalation needed, no waiting for the bot to agree to hand it over.

**The dashboard is a small built-in CRM.** One live inbox shows every conversation, bot-handled or
human-handled, side by side. A separate queue shows conversations specifically waiting for a
human. And depending on which specialists a business actually uses, it also gets an Orders screen,
an Appointments screen, and/or a Support Tickets screen — a business with no Scheduler simply never
sees an Appointments screen, rather than being shown an empty one.

## The knowledge base

Every agent's answers come from the business's own real, current data — not a hand-written script
that goes stale. A restaurant keeps its menu current, a clinic keeps its service list current, and
every agent that touches that content reads from the same up-to-date source, so a price change or
a sold-out item is reflected everywhere at once. Businesses on the more advanced setup tiers can
also upload free-form reference material (policies, longer documents) directly, without needing to
structure it first.

## Persona

A business sets how its team "sounds" — formal or casual, emoji-light or emoji-heavy, brief replies
or more conversational ones — with a few example phrases to guide the tone. This can be set once
for the whole team, or tuned specialist by specialist on the more customizable setup tiers (see
[Getting Set Up](./getting-set-up.md)).
