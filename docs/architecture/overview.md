# How It's Built — Overview

This is the plain-language version of how watzbot works under the hood. For precise technical
detail, see [docs/agents/architecture.md](../agents/architecture.md).

## One system, many businesses

Every business runs on the same underlying platform, but each one's conversations, catalog, and
specialists are kept strictly separate — closer to separate bank accounts at the same bank than
separate installations of the same software. That's what makes it possible to run this cheaply at
small-business prices: one system serving many businesses, with no business ever able to see
another's data.

## Cost-efficient by design

watzbot doesn't lock into a single AI vendor, and it doesn't use the same "grade" of AI for every
message. Routing a message to the right specialist, and answering a simple FAQ, runs on fast, cheap
AI models. Anything that involves money or judgment — taking an order, handling a payment, booking
an appointment, working a complaint — runs on a more capable (and more expensive) model. The result
is that cost scales with actual risk and complexity, not a flat per-message rate regardless of what
the message actually needed.

AI vendors also periodically retire or reprice their models on their own schedule, without asking
anyone's permission. watzbot treats this as an ongoing fact of the ecosystem rather than a one-time
launch concern: model choices are reviewed on a standing quarterly schedule, and if a vendor
retires a model out from under a business's bot without anyone catching it in time, there's an
automatic safety net — the affected specialist falls back to a known-good model immediately, and an
internal alert fires so it gets a proper fix rather than quietly running on the fallback forever.

## Two ways to connect to WhatsApp

As covered in [plans-and-pricing.md](../product/plans-and-pricing.md), a business can connect
either through a low-friction default method or through WhatsApp's own official Business Platform.
Under the hood, the rest of the system doesn't care which one backs a given connection — sending a
message, receiving a message, checking connection status all work identically either way, so a
business can switch from one to the other without anything else about its bot changing.

## Keeping replies fast, behind the scenes

When a customer sends a few messages in a row instead of one, watzbot waits a brief moment and
treats them as a single thought rather than firing off a rushed reply to each one — better for the
conversation, and it avoids paying for AI calls that a moment's patience would have made
unnecessary. Heavier background work (processing a new catalog item, extracting what's worth
remembering from a finished conversation) happens off to the side in a queue, so answering the
customer in front of you is never held up by unrelated work happening elsewhere.

## Remembering the right amount, cheaply

A specialist doesn't get handed a customer's entire chat history on every single message — that
would get more expensive the longer someone's been a customer, for no real benefit. Instead, it
gets the current conversation plus a short, continuously updated summary of who this customer is
and what matters about them (preferences, notable past requests) — and it can look up full order or
appointment history on demand, only when a question actually calls for it. The cost of answering a
message stays roughly flat whether it's someone's first conversation or their hundredth.

## Security: protecting a business's own keys

A business that brings its own AI provider key or its own WhatsApp credentials (see
[plans-and-pricing.md](../product/plans-and-pricing.md)) is trusting watzbot with real, sensitive
credentials. Those are encrypted using a dedicated key-management service, the same category of
system banks and large platforms use for this — watzbot's own application never handles the raw
key directly; every use requires a live, logged request to that service, so there's a record of
every single access. If a business ever removes a key, its bot falls back to watzbot's own
credentials automatically rather than silently breaking.

## Where it runs

Built to run lean, appropriate for an early-stage product: hosted on cost-efficient infrastructure
chosen for low fixed costs that scale with actual usage rather than large upfront commitments, and
deliberately not locked into a single vendor's ecosystem for everything. The database, the
messaging queue, and the encryption service are each the best fit for their specific job rather
than whatever a single all-in-one platform happens to bundle.

## Built to grow into itself

A few pieces — most notably the background message-processing worker — are written so they *could*
be split out and scaled independently later, without a rewrite, if and when actual load demands it.
Nothing here is over-built for scale that doesn't exist yet, but nothing is painted into a corner
either.
