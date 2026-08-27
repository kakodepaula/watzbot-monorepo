# Product Spec

Technical-audience version of the product definition. Terms used here are defined in
[glossary.md](./glossary.md) — read that first if a term is unfamiliar. For narrative/business
framing, see the human-readable [docs/PROJECT.md](../PROJECT.md) (not yet written).

Status: **draft, actively evolving**. Sections marked "Open Decisions" are not settled — do not
treat them as final when implementing.

## What watzbot is

A SaaS platform (multi-tenant architecture — each business customer is modeled as an `Account`,
see below) that lets micro, small, and medium businesses stand up a WhatsApp bot without writing
code. An Account's WhatsApp number is handled by a team of specialized conversational Agents
coordinated by an Orchestrator, rather than a single monolithic bot. Three Build Tiers let an
Account trade control for effort: a guided wizard that auto-configures everything, a templated
mode with overrides, and (later) a fully custom no-code agent/workflow builder.

Cost efficiency is a first-class product constraint, not an afterthought: cheap/small models
handle routing and other low-stakes tasks, and each Agent's own reply-generation call runs on
whichever provider/model actually fits its risk level — the platform is multi-provider by design
(Anthropic, OpenAI, Google, extensible), not locked to one vendor (see
[Model Configuration](#model-configuration)). Several mechanisms exist specifically to avoid paying
for LLM calls that don't need to happen at all (see
[Orchestrator & Routing](#orchestrator--routing) and [Conversation Memory](#conversation-memory)).

## Accounts, Users & Roles

`Account` is the business/customer entity — a specific restaurant, clinic, store, etc. Every
Plan, Connection, Agent, and piece of domain data belongs to exactly one Account.

`User` is a separate concept: an authentication identity, not a business, and not tied to a single
Account. A User's access to any given Account is granted by a membership — see below — and one
User can hold memberships on more than one Account (e.g. an agency running bots for several
clients, or someone with more than one business). A User with `isAdmin = true` is watzbot's own
internal staff, accessing `apps/admin` — never holds any Account membership; the two populations
(Account users and internal staff) are kept strictly separate.

### Membership & Roles

A User's access to a specific Account is a **membership**, and the Role that governs what they can
do lives on that membership, not on the User — the same person can be Owner on one Account and
Operator on another. Three Roles, fixed for v1 (not Account-customizable):

| Action | `OWNER` | `MANAGER` | `OPERATOR` |
|---|---|---|---|
| Billing, Plan changes | Yes | No | No |
| Delete the Account | Yes | No | No |
| Invite/remove Users, assign Roles | Yes | No | No |
| Manage BYOK credentials (LLM or Meta API keys) | Yes | No | No |
| Manage Connections (WhatsApp numbers) | Yes | Yes | No |
| Configure Agents (Routing Contract, Persona, `on_completion`) | Yes | Yes | No |
| Manage Knowledge Base (Resources, Resource Types) | Yes | Yes | No |
| View conversations / analytics | Yes | Yes | Yes |
| Take over a conversation (human handoff) | Yes | Yes | Yes |

Invariant: an Account must always have at least one `OWNER` membership — removing or demoting the
last one is blocked, since it would leave nobody able to manage billing or invite anyone back.

### Registration & invites

- **New Account**: self-serve signup creates a `User`, a new `Account`, and an `OWNER` membership
  linking them, in one step — this is the entry point into the `EASY`-tier wizard.
- **Additional Users on an existing Account**: invite-only, not self-serve join. Only an `OWNER`
  can send an invite (signed, expiring token, emailed to the invitee) naming a target Role. If the
  invitee already has a User identity, accepting the invite just creates the new membership; if
  not, they set a password (or use an OAuth provider) to create one first, then the membership is
  created.
- **Internal (`apps/admin`) staff**: a separate, closed provisioning flow — an existing internal
  admin creates new internal staff from within `apps/admin` (or the very first one is seeded
  out-of-band). Not a variant of the Account-invite flow above; deliberately does not go through
  self-serve signup at all.

### Auth providers

Email/password plus Google OAuth for v1. Meta/Facebook OAuth is deliberately deferred: getting
"Login with Facebook" approved for general-public use requires Meta App Review (and Business
Verification), the same category of review-process cost as the official WhatsApp Cloud API — so
it's planned for the same future phase as adopting `META_CLOUD_API` as a Connection Provider,
rather than attempted separately now. See [architecture.md](./architecture.md#auth) for token
mechanics.

## Plans

Gates message volume, Connection count, Build Tier access, and Model Configuration control.
Prices are **BRL** (Brazil is the launch market) and are decided, not placeholders — see
[Pricing](#pricing) for the cost model behind them. Message counts are *sent* messages only.

| Plan | Messages/mo | Price/mo | Connections | Build Tier access | Connection Provider | Model Configuration |
|---|---|---|---|---|---|---|
| `FREE` | 500, hard cap | R$0 | 1 | `EASY` only, fixed single-agent template (Attendant only, no Orchestrator) | `UNOFFICIAL` only | Fixed |
| `TIER_1` | 800 included, optional overage | R$49.90 | 2 (limit shared across connections) | `EASY`, full template catalog | `UNOFFICIAL` only | Fixed per template |
| `TIER_2` | 3,000 included, optional overage | R$189.90 | Unlimited (limit shared across connections) | `EASY`, `MID` | Account chooses `UNOFFICIAL` or `META_CLOUD_API` | Override the default per Agent |
| `PREMIUM` | No cap — metered | R$379.90 base + usage | Unlimited | `EASY`, `MID`, `ADVANCED` | Account chooses `UNOFFICIAL` or `META_CLOUD_API`, or BYOK their own Meta credentials | Full choice per Agent, or BYOK |

"Limit shared across connections" means the plan's monthly message pool is a single counter for
the Account, not per-connection — this concept doesn't apply to `PREMIUM`, which has no pool to
share (see Pricing). `TIER_1`/`TIER_2` also carry an Owner-only **overage** toggle — block once the
included quota is reached (default), or keep sending at a per-message metered rate instead — see
[Quota + overage](#quota--overage-tier_1--tier_2) below. `FREE` has no overage option; it always
hard-blocks at cap, since it's an acquisition tier meant to funnel into a paid plan, not a
standalone volume option. Plan changes are an Owner-only action (see Accounts, Users & Roles
above).

### Connection Provider disclosure

Before activating a Connection on `UNOFFICIAL`, the Account sees and must explicitly acknowledge a
plain-language warning: this connection type is not an official WhatsApp Business integration, it
runs against WhatsApp's own Terms of Service, and the number in use can be banned by WhatsApp at
any time, for reasons outside watzbot's control. One-time acknowledgment per Connection, not a
recurring nag. Applies identically regardless of Plan — the risk itself doesn't change between
`FREE`/`TIER_1` (where `UNOFFICIAL` is the only option) and `TIER_2`/`PREMIUM` (where it's a
deliberate choice against `META_CLOUD_API`), only whether the Account has an official alternative
available. This is a transparency decision, not just a liability one — see
[architecture.md](./architecture.md#whatsapp-connection-provider) for why watzbot also discloses
`UNOFFICIAL`'s existence openly to Meta itself, rather than concealing it during Business/App
Review for the official API relationship.

## Build Tiers

- **`EASY`** — Business Type + Presence Type wizard picks a standard Template (fixed Agent set).
  A Knowledge Wizard builds the Knowledge Base. A Persona Wizard sets tone/style. No agent-level
  configuration exposed.
- **`MID`** — Same wizards, plus: template Agents can be rearranged, Routing Contract fields
  (`trigger_examples`, `routing_description`, `confidence_threshold`, `on_completion`) tuned per
  Agent, custom Resource Types defined, and Persona is a fully custom (Account-authored,
  platform-approved) system prompt instead of wizard-guided tone settings.
- **`ADVANCED`** — Full no-code builder: the Account defines Agents, Routing Contracts, and
  connections between them directly. Every Agent, regardless of origin, must still satisfy the
  same Routing Contract the Orchestrator depends on (see below) — from the Orchestrator's
  perspective a custom-built Agent is indistinguishable from a template Agent.

## Taxonomy

### Business Type

`RESTAURANT`, `RETAIL_STORE`, `BEAUTY_SERVICES`, `CAR_DEALERSHIP`, `REAL_ESTATE`,
`HEALTHCARE_CLINIC`, `HOME_SERVICES`.

Modeled as an enum, not a free-form field — expected to grow slowly, not to explode. Where a
provider travels to the customer vs. works from a fixed location (e.g. an independent beauty
professional vs. a salon) is *not* a taxonomy distinction — it's a delivery-location attribute on
the underlying Resource (see [Resource Types](#knowledge-base--resource-types)).

**`HEALTHCARE_CLINIC` vs. `BEAUTY_SERVICES` boundary** (resolved): don't classify by what the
business calls itself — "clinic," "spa," and "salon" are self-reported labels people use loosely,
and "spa" in particular is ambiguous (a day spa doing facials/massage is functionally a salon; a
medspa doing injectables/laser is functionally a clinic, and both get called "spa"). Classify by a
functional question instead: **does any service require a licensed medical/aesthetic professional
and a pre-treatment health consultation?**

- Yes (Botox, fillers, laser hair removal/resurfacing, chemical peels, body contouring,
  microneedling) -> `HEALTHCARE_CLINIC`.
- No (facials, waxing, massage, manicure/pedicure, hair, makeup, brows/lashes) -> `BEAUTY_SERVICES`.

Wizard question: *"Do any of your services require a licensed medical or aesthetic professional
and a health consultation before treatment (e.g. Botox, fillers, laser, body contouring, chemical
peels)?"* Yes -> `HEALTHCARE_CLINIC`, No -> `BEAUTY_SERVICES`.

Mixed businesses (e.g. a medspa that also does basic facials) don't need a special case or a new
Resource-level flag: pick `HEALTHCARE_CLINIC` for the whole Account, and the existing
Scoring-based routing already sends each inquiry to the right Agent by what it's actually about —
Lead Qualifier's `routing_description`/`trigger_examples` scoped to consultation/injectable/laser
inquiries, Scheduler handling everything else directly, same mechanism every other Agent uses, no
new taxonomy or data model work required.

`HEALTHCARE_CLINIC` keeps its name even though it now explicitly covers elective aesthetic
treatments that aren't "healthcare" in the strictest sense — not worth a rename for a label that
already reads naturally enough in context.

### Presence Type

`ONLINE_ONLY`, `HYBRID`, `IN_PERSON_ONLY`. Not every Business Type supports every Presence Type
(see the matrix below) — invalid combinations should be hidden in the wizard, not merely
discouraged.

## Template Selection Matrix

Business Type x Presence Type -> standard Agent set for `EASY` tier. Draft, not fully validated.

| Business Type | Presence Type | Agents |
|---|---|---|
| Restaurant | `IN_PERSON_ONLY` (dine-in, reservations only) | Attendant, Scheduler, Support |
| Restaurant | `HYBRID` (dine-in + delivery) | Attendant, Seller, Scheduler, Cashier, Dispatcher, Support |
| Restaurant | `ONLINE_ONLY` (delivery/ghost kitchen) | Attendant, Seller, Cashier, Dispatcher, Support |
| Retail Store | `ONLINE_ONLY` | Attendant, Seller, Cashier, Dispatcher, Support |
| Retail Store | `HYBRID` | Attendant, Seller, Cashier, Dispatcher, Support |
| Retail Store | `IN_PERSON_ONLY` (no delivery, walk-in only) | Attendant, Seller, Support — Seller's Order here has no Cashier/Dispatcher downstream, so it represents an in-person reservation: pay and pick up in store, staff handles both manually (see Agent Catalog) |
| Beauty Services | `IN_PERSON_ONLY` | Attendant, Scheduler, Support |
| Beauty Services | `HYBRID` (also sells product online) | Attendant, Scheduler, Seller, Cashier, Dispatcher, Support |
| Car Dealership | `IN_PERSON_ONLY` / `HYBRID` | Attendant, Lead Qualifier, Scheduler, Support |
| Real Estate | `IN_PERSON_ONLY` / `HYBRID` | Attendant, Lead Qualifier, Scheduler |
| Healthcare Clinic | `IN_PERSON_ONLY` / `HYBRID` | Attendant, Scheduler, Lead Qualifier (consultation intake, optional), Support |
| Home Services | `IN_PERSON_ONLY` (only valid value) | Attendant, Lead Qualifier, Scheduler, Cashier, Support |

`ONLINE_ONLY` is not offered for Beauty Services, Car Dealership, Real Estate, Healthcare Clinic,
or Home Services — all require an in-person/physical component.

Free plan's fixed template overrides this matrix entirely: Attendant only, regardless of Business
Type or Presence Type.

## Agent Catalog

Every Agent below is available as a template building block from the `EASY` tier up.

| Agent | Does real work? | Scope |
|---|---|---|
| **Attendant** | No — Q&A only | Answers from the Account's FAQ Knowledge Base. No transactional capability. Present in every template; sole agent in the Free plan; the default `on_completion` destination for every other Agent. |
| **Seller** | Yes | Helps the customer navigate a catalog/menu (Product/MenuItem Resources), discusses pricing, creates an Order. Hands off to Cashier if payment collection is configured. Seller's behavior never changes by template — Order creation isn't contingent on Cashier existing. What varies is only which downstream Agents act on the Order: with Cashier + Dispatcher, it proceeds through digital payment and delivery; with neither (e.g. Retail Store x `IN_PERSON_ONLY`), the Order represents an in-person pickup + in-person payment commitment, and staff handle both manually when the customer arrives. |
| **Cashier** | Yes | Optional, Account-configurable. Generates a payment link for an Order, confirms payment processed, then Direct Handoffs to Dispatcher. |
| **Dispatcher** | Yes | Handles fulfillment after payment/order confirmation. Digital fulfillment may complete the Cycle itself. Physical delivery queues the Cycle for a human by default (see Human Handoff & Dashboard); can optionally also answer delivery-status inquiries (extra configuration). |
| **Scheduler** | Yes | Books a time-bound engagement against AppointmentSlot Resources — an appointment (clinic, salon, home service visit, test drive) or a reservation (restaurant). |
| **Support** | Yes | Handles complaints, returns, refunds, warranty claims — tracked as a `Ticket` (optionally linked to the relevant Order). Distinct from Cashier (forward payment) and Attendant (no transactional capability) — this agent reverses or fixes a prior transaction. Queues the Cycle for a human above a configurable severity threshold (see Human Handoff & Dashboard). |
| **Lead Qualifier** | Yes | For businesses with no simple in-chat checkout (Real Estate, Car Dealership, high-consideration Home Services jobs, consultation-based Healthcare Clinic intake). Asks qualifying questions, then always queues the Cycle for a human with the structured lead attached (see Human Handoff & Dashboard). |

The **Orchestrator** is a system component, not a catalog Agent — it owns no persona or Knowledge
Base and never itself replies to the customer. The Delegate-back transition message ("One moment
please...") is also not generated by any Agent's LLM call — it's a platform-sent canned message,
part of the self-evaluation mechanism (see Orchestrator & Routing below), not conversational
output from either the outgoing Agent or the Orchestrator.

## Model Configuration

Each Agent's reply-generation call runs on a specific provider + model — chosen independently of
the Orchestrator/self-evaluation layer, which stays embedding-only regardless (see Orchestrator &
Routing below). Which model an Agent uses affects reply quality and cost only, never routing
correctness or the loop-free guarantee. The platform is multi-provider by design: Anthropic,
OpenAI, and Google today, extensible to others — see
[architecture.md](./architecture.md#model-provider) for the abstraction.

### Default assignment

Used as the `TIER_1` template default, and the suggested starting point at `TIER_2`+:

| Agent | Default | Why |
|---|---|---|
| Attendant | Gemini 2.5 Flash | Pure Q&A, no transactional risk, highest raw volume |
| Dispatcher | Gemini 2.5 Flash | Mostly status/confirmation, low judgment complexity |
| Seller | Claude Sonnet 5 / GPT-5.4 | Handles pricing and order creation — mistakes cost money |
| Cashier | Claude Sonnet 5 / GPT-5.4 | Handles payment — highest-stakes Agent in the catalog |
| Scheduler | Claude Sonnet 5 / GPT-5.4 | Double-booking / wrong-time errors are costly |
| Support | Claude Sonnet 5 / GPT-5.4 | Refunds/complaints — financial and reputational stakes |
| Lead Qualifier | Claude Sonnet 5 / GPT-5.4 | Feeds a human salesperson — bad qualification wastes their time |

Scheduler's and Dispatcher's placement are the least-validated calls in this table — judgment
calls, not requirements, and fully overridable at `TIER_2`+ regardless.

### Editability by Plan

| Plan | Model configuration |
|---|---|
| `FREE` | Fixed — Attendant always runs on the default |
| `TIER_1` | Fixed per template default, not editable |
| `TIER_2` | Can override the default per Agent, from a curated supported list |
| `PREMIUM` | Full choice per Agent, any supported provider/model — or BYOK (bring your own API key; see [Pricing](#pricing)) |

## Orchestrator & Routing

### Routing Contract

Every Agent — template-sourced or `ADVANCED`-tier custom-built — must define:

- **Required**:
  - `agent_key` — stable identifier (e.g. `attendant`, `seller`)
  - `routing_description` — natural-language scope, embedded for similarity routing and used in
    the classifier prompt
  - `trigger_examples` — a handful of sample user messages that should route here
- **Optional** (platform-wide defaults apply if omitted):
  - `confidence_threshold` — similarity score above which the Orchestrator/self-evaluation route
    to this Agent without an LLM call (default 0.78 — see Scoring below)
  - `on_completion` — where ownership goes when this Agent fulfills its purpose (default
    `ATTENDANT` — see Cycle state machine below)

This is deliberately minimal. Earlier drafts also included `fallback_agent` and `handoff_rules`;
both were cut. `fallback_agent` never had a coherent per-Agent meaning — "this Agent couldn't be
confidently selected" is the Orchestrator's uncertainty, not a property of the Agent, and it's
already handled by a single system-wide fallback (Attendant). `handoff_rules` would have
introduced a second routing mechanism (keyword/rule matching) running alongside embedding
similarity, with no principled way to referee disagreements between the two — and anything a rule
could express, a good `trigger_examples` entry expresses better (semantically, not by brittle
exact match). One mechanism, consistently applied everywhere, is why this design doesn't loop
(see Self-evaluation below) — a second mechanism would reopen that risk.

This contract is what lets the Orchestrator (and the self-evaluation step) treat a hand-built
`ADVANCED`-tier Agent identically to a stock template Agent. Critically, it also means an
`ADVANCED`-tier Agent never has to implement routing/handoff logic itself — the platform reads
these fields and makes all ownership decisions *around* the Agent, never inside its own prompt.
A custom Agent cannot "forget" to hand off, because it's never invoked at all for a message
outside its declared scope.

### Debouncing

Applies to every inbound message, before Triage or anything else runs. WhatsApp users often send
several short messages in a row instead of one long one; processing each individually would
interrupt mid-thought and multiply LLM calls. An inactivity timer (default 5s, tunable — a
deliberate latency/coherence tradeoff, not free) starts on the first message from a given
(Account, contact) pair and resets on each subsequent one; when it lapses without a new message,
the concatenated batch becomes the single logical input (`M`) for Triage, Orchestrator, and Agent
processing. Implemented as a delayed job in the async pipeline (see architecture.md).

### Triage

Runs on every debounced `M`, regardless of ownership state. Trivial/acknowledgment-only messages
("thanks", "ok", a thumbs-up emoji, "bye") get a canned reply directly — no Orchestrator call, no
Agent invocation, ownership state unchanged. Detection is keyword/regex for the obvious cases,
backed by the same small classifier model used for the Orchestrator's fallback path for the fuzzy
cases.

### Scoring

One scoring function, used consistently for both Orchestrator routing and Agent self-evaluation —
this consistency is what makes the design loop-free (see below), so it should not be allowed to
drift into two different mechanisms later.

```
score(M, A) = max(
  cosine_similarity(embed(M), embed(A.routing_description)),
  max over e in A.trigger_examples of cosine_similarity(embed(M), embed(e))
)
```

`trigger_examples`/`routing_description` are embedded once when an Agent is configured/edited,
not per message. Nearest-neighbor over individual examples, not one averaged embedding — averaging
dilutes distinct phrasings and the extra comparisons cost nothing (pgvector similarity search, not
an LLM call).

**Orchestrator routing** (only runs when there is no current owner — see Cycle state machine):
score every candidate Agent; let `top`/`second` be the highest/runner-up scores.

- `top.score >= confidence_threshold` **and** `top.score - second.score >= margin` (default 0.08,
  a global constant, not per-Agent) -> route directly, no LLM call.
- Otherwise -> cheap small-model classifier: `M` + at least the last 2 exchanges of context (see
  Conversation Memory) + every candidate's `routing_description`, picks one or falls through to
  Attendant. Once that call is made, its output is final.

**Self-evaluation** (runs on every message after the first one in an established Cycle — the
owning Agent, `X`, checks itself before responding): `score(M, X) >= retention_threshold`, where
`retention_threshold = confidence_threshold - 0.15` (hysteresis margin, global constant). In scope
-> `X` proceeds to generate its reply. Out of scope -> the platform sends `X`'s transition message
("One moment please...") directly, with **no frontier-model call for that turn at all** —
ownership resets and the Orchestrator re-routes `M` fresh, excluding `X` from the candidate pool.

This is a platform-owned pre-check, not something the Agent's own prompt performs — see Routing
Contract above for why that matters for `ADVANCED` tier. It's also intentionally *not* a judgment
made by the frontier model: asking Sonnet/GPT-5 to freely assess "is this in scope" is a second,
different mechanism from the embedding score that just routed to it, and the two can disagree —
that disagreement is what causes routing loops.

**Why hysteresis prevents the loop**: the message that just caused the Orchestrator to route to
`X` necessarily scored `>= confidence_threshold`. Since `retention_threshold < confidence_threshold`
by construction, that same score automatically clears the retention bar too — `X` cannot reject
the very message that got it selected, on the fast (embedding-only) path. A real disagreement can
still occur on the LLM-classifier-fallback path (ambiguous embeddings, classifier picks based on
reasoning the embedding score doesn't capture) — for that remaining case: excluding the
just-declined Agent from the immediate re-route, plus a hard cap of 2 delegate-backs per debounced
message before Human Handoff (`QUEUED_FOR_HUMAN`) instead of a 3rd re-route, guarantees
termination regardless.

### Cycle / ownership state machine

```
NO_OWNER
  --(triage: trivial)--> canned reply, stays NO_OWNER
  --(triage: not trivial)--> Orchestrator scores candidates, assigns Agent X --> OWNED_BY(X)
                              X generates its reply to M (no self-eval on this message — see above)

OWNED_BY(X)
  --(next message M', triage: not trivial)-->
      self-eval score(M', X) >= retention_threshold?
        yes --> OWNED_BY(X), X generates its reply
        no  --> X's transition message sent (no frontier call) --> NO_OWNER
                --> Orchestrator re-routes M', excluding X
                --> 3rd consecutive bounce on the same M' --> QUEUED_FOR_HUMAN
  --(X fulfills its purpose, on_completion = NEXT_AGENT(Y))--> Direct Handoff, no Orchestrator call --> OWNED_BY(Y)
  --(X fulfills its purpose, on_completion = ORCHESTRATOR)--> NO_OWNER, next message runs full Orchestrator routing
  --(X fulfills its purpose, on_completion = ATTENDANT, the default)--> NO_OWNER, next message goes straight to Attendant
  --(X escalates: Support past severity threshold, Dispatcher physical delivery,
     or Lead Qualifier completing)--> QUEUED_FOR_HUMAN
  --(a User takes over from the live Conversations screen, no escalation needed)-->
     OWNED_BY(User) directly, no QUEUED_FOR_HUMAN step — the User doing it is already the target

QUEUED_FOR_HUMAN
  --(claimed manually, or auto-assigned to an available OPERATOR-role User)--> OWNED_BY(User)

OWNED_BY(User)
  --(inbound message)--> User is notified; Orchestrator/self-evaluation/Agent pipeline does not run
  --(User replies from the dashboard)--> USER-origin Message, no LLM call
  --(User releases the conversation)--> NO_OWNER
```

Key properties:

- The Orchestrator only runs at `NO_OWNER`. Every message within an established Cycle goes to
  self-evaluation, not the Orchestrator — cheaper, and (per the hysteresis argument) can't
  immediately reject the message that started the Cycle.
- Delegate-back (self-evaluation drop) and Direct Handoff (`on_completion = NEXT_AGENT`) are
  separate mechanisms. Delegate-back re-invokes the Orchestrator; Direct Handoff never does.
- Free plan has exactly one possible owner (Attendant) and no other Agents to route to — the
  Orchestrator and self-evaluation steps are both skipped entirely for that plan.
- `OWNED_BY(User)` is a third owner type alongside `NO_OWNER`/`OWNED_BY(Agent)`, not a special
  case bolted on — see [Human Handoff & Dashboard](#human-handoff--dashboard) below. Deliberately
  named `User`, not "Operator" — Owner and Manager can also claim a conversation (see Membership &
  Roles above), not just the `OPERATOR` Role, so "Operator" stays reserved for the Role enum value.
- Two distinct paths into `OWNED_BY(User)`, from two distinct dashboard screens: the **Human
  Handoff queue** (`QUEUED_FOR_HUMAN`, populated by Agent-initiated escalation, assigned manually
  or auto-routed) and the **live Conversations screen** (every Cycle regardless of state, where a
  User can take over a conversation the bot is actively and unremarkably handling, on their own
  initiative — no escalation trigger required, no queue step, they become the owner immediately).
- Owner/Manager can always claim from either screen (the "take over a conversation" permission
  applies to all three Roles), but only `OPERATOR`-role Users are eligible for *auto*-assignment
  out of the Human Handoff queue — see [Human Handoff & Dashboard](#human-handoff--dashboard).

## Knowledge Base & Resource Types

RAG-based, backed by pgvector on the primary Postgres database (no separate vector DB service).

- **Resource Type**: a schema (fields) + an embedding template (how an instance is serialized to
  text before embedding). Standard types ship with the platform (`Product`, `MenuItem`,
  `ServiceOffering`, `AppointmentSlot`, etc.) with a fixed schema and fixed embedding transform,
  so RAG quality and model behavior stay predictable across all `EASY`-tier Accounts.
- **`MID` tier**: Accounts can define their own Resource Types (custom fields). Instances still go
  through a structuring/transform step before embedding — same reliability principle, Account-
  extensible schema.
- **`PREMIUM` plan**: `RawDocument` Resource Type — arbitrary content embedded with no structuring.
  Full flexibility; RAG reliability at that point is the Account's own responsibility.
- Delivery-location attributes (e.g. "this service happens at our location / at the customer's
  location / either") live on the Resource instance (e.g. a `ServiceOffering`), not as a Business
  Type or Presence Type distinction.

## Conversation Memory

Designed to keep per-message token cost roughly flat regardless of how long a WhatsApp contact
has been a customer.

1. **Bounded active context**: only the current Cycle's messages go into the live prompt, not the
   contact's entire history — but never less than the last 2 full exchanges (client message(s) +
   bot reply, x2), even for very short cycles, so short-term coherence is never lost. This minimum
   also applies to the context given to the Orchestrator's LLM-classifier fallback path.
2. **Customer Profile**: one small, structured, persistent record per (Account, WhatsApp contact)
   — name, preferences, notable facts, a running short summary. Updated incrementally at Cycle end
   via a cheap small-model extraction call. This — not raw transcript — is what's included in
   every prompt.
3. **On-demand structured history**: past Orders/Appointments already live in structured tables.
   An Agent that needs them calls a tool/function (e.g. `get_customer_order_history`) rather than
   having them force-fed into every turn. Full fidelity stays in the database; token cost stays
   near zero until actually needed.

## Human Handoff & Dashboard

A small built-in CRM, not a separate product — the same `Conversation`/`Message` data the Agents
already use, surfaced to staff. Technical mechanics (Cycle state extension, `Message.origin`,
Notifications): [architecture.md](./architecture.md#human-handoff--notifications).

- **Two screens, two purposes**:
  - **Conversations** (live, WhatsApp-Web-like): every Cycle regardless of state — bot-owned,
    human-owned, or unowned. List, switch between them, reply directly. Works because every
    message (Agent-generated, human-typed, or system/canned) is the same `Message` stream
    regardless of origin — no special cases per origin type, just render one stream. Any eligible
    User (Owner, Manager, or Operator) can take over a bot-owned conversation directly from here at
    any time, on their own initiative — no escalation trigger required, no queue step; they become
    the owner immediately (see Cycle state machine above).
  - **Human Handoff queue**: only `QUEUED_FOR_HUMAN` Cycles — populated by Agent-initiated
    escalation (Support's severity threshold, Dispatcher's physical-delivery default, Lead
    Qualifier completing, the bounce-cap safety net). This is the triage view, not the monitoring
    view.
- **Assignment out of the Human Handoff queue**: manual claim (any Owner/Manager/Operator), or
  auto-assignment. Auto-assignment only ever targets `OPERATOR`-role Users — Owner and Manager can
  always manually claim from either screen, but are deliberately excluded from the auto-routing
  pool, so the algorithm never interrupts admin-focused Roles with routine conversation load.
  Among available (`AccountMembership.available = true`) Operators, assign to whoever currently
  owns the fewest active `OWNED_BY(User)` Cycles (least-busy) — chosen over round-robin because
  fairness-by-count doesn't track actual response speed, and least-busy naturally avoids piling
  more work on someone already deep in a hard conversation while someone else sits idle.
  If no Operator is available, the Cycle stays `QUEUED_FOR_HUMAN` (visible for manual claim by
  anyone eligible) and the platform sends one canned "we've received your message and will respond
  as soon as possible" acknowledgment — a `SYSTEM`-origin message, not an LLM call, so the customer
  isn't left in silence.
- **Context on pickup**: the User sees the Customer Profile and on-demand structured history
  (Conversation Memory above) — the same data that keeps LLM context cheap is what a human needs
  surfaced too. No separate "CRM contact record" to build or keep in sync.
- **Structured-data screens are conditional, not fixed**: an Account only gets an Orders screen if
  `Seller`/`Cashier` are in its Agent set, an Appointments screen if `Scheduler` is, a Tickets
  screen if `Support` is. A `FREE`-plan Account (Attendant only) gets none of them — just the
  inbox. This is a general rule, not a special case for any one screen.
- **Notifications**: staff (or an Agent) updating an Order/Appointment/Ticket's status pushes an
  outbound message to the customer ("your order is ready for pickup") without starting a new Cycle
  or involving the Orchestrator — see architecture.md.
- **Metrics dashboard**: deferred, not designed in this pass.

## Persona Wizard (proposed, not yet validated)

Tone/style configuration per Agent:

- Formality: casual / neutral / formal
- Emoji usage: none / light / frequent
- Response length: brief / conversational / detailed
- Greeting style and a handful of Account-provided example phrases/Q&A pairs, folded into the
  Agent's system prompt as few-shot guidance

`MID` tier replaces this wizard output with a fully custom, Account-authored (and
platform-approved) system prompt.

## Pricing

Billing currency: **BRL**. Costs below (LLM inference, infra) are USD-denominated — every
provider bills in USD — so BRL revenue against USD cost is a real FX exposure, not a display
detail. Reference rate: 1 USD = R$5.1755 (2026-08-21 spot; 2026 average ~R$5.16) — update this
line whenever a re-peg happens (see FX policy below), so the next review has a clear baseline.

### FX policy

Split by how "memorized" the price is, rather than one blanket rule:

- **Flat subscription prices** (`FREE`/`TIER_1`/`TIER_2`/`PREMIUM` base): held fixed under normal
  conditions. Scheduled review at least **annually**, or immediately if USD/BRL moves more than
  **±15%** from the reference rate above. These are numbers a customer budgets against and
  remembers — the bar to touch them should be meaningfully higher than routine FX wobble.
- **`PREMIUM`'s metered rate and BYOK flat fee**: reviewed **quarterly** — a Premium Account
  already accepts variable billing by definition, so adjusting the per-message rate is a much
  smaller trust cost than changing a subscription fee, and it's the part of pricing most directly
  exposed to real usage volume.
- **Any price change requires 30 days advance notice** to existing Accounts before it takes
  effect — never an unannounced change on an invoice.

This isn't an urgent solvency concern at normal volatility: at the current reference rate,
`TIER_1`'s worst-case COGS (R$17.39, from $3.36 USD) would need USD/BRL to nearly triple (to
~14.85) before that tier alone went margin-negative from FX — the margin cushion already built in
for quota-utilization risk happens to double as FX headroom. `TIER_2`/`PREMIUM` have even more room.
Formal FX hedging (forward contracts) is a real tool once USD cost volume justifies the
arrangement — not worth setting up at current/early scale, worth remembering exists later.

The ±15% threshold and annual/quarterly cadences are starting points, not empirically validated —
same status as the other numeric defaults flagged throughout these docs (`confidence_threshold`,
debounce window, etc.).

### Cost model

Per-message LLM cost is genuinely multi-provider now (see Model Configuration above), not one
number — each Agent's reply-generation call runs on whichever provider/model it's configured for.
Reference figures (provider pricing table: [architecture.md](./architecture.md#model-provider)):

- Gemini 2.5 Flash (Attendant, Dispatcher default): ~$0.00075/message
- Claude Sonnet 5 (sensitive-agent default): ~$0.006/message
- GPT-5.4 (alternative sensitive-agent default): ~$0.003/message

Blended per-message cost for a typical multi-agent Account (~35% of message volume on the
Flash-tier Agents, ~65% on the sensitive-agent set), Sonnet-anchored and therefore conservative —
using GPT-5.4 instead lowers this further: **$0.0042/message**. `FREE` is 100% Attendant (its
fixed template has no other Agent, and skips the Orchestrator entirely) — its true cost is the
pure Flash rate, ~$0.00075/message.

### Plan pricing

"Worst case" = 100% of the included quota used, every month, overage off. Realistic margin is
materially better, since most accounts won't max out their quota, and turning overage on adds pure
metered revenue on top rather than reducing this baseline.

| Plan | Messages/mo | Price/mo | Worst-case LLM COGS | Worst-case margin |
|---|---|---|---|---|
| `FREE` | 500 | R$0 | R$1.94 | — (acquisition cost) |
| `TIER_1` | 800 | R$49.90 | R$17.39 | 65% |
| `TIER_2` | 3,000 | R$189.90 | R$65.21 | 66% |
| `PREMIUM` | no cap | R$379.90 base + metered usage | scales with usage | see below |

`TIER_1`/`TIER_2`'s quotas are deliberately smaller than the plan once was, paired with lower flat
prices — the [overage toggle](#quota--overage-tier_1--tier_2) below is what lets an Account outgrow
the quota without forcing an immediate upgrade, so the flat price no longer needs to be sized for
worst-case volume the way a hard-capped plan does.

### Metered rate bands (shared)

One rate card, reused by both the `TIER_1`/`TIER_2` overage mechanism below and `PREMIUM`'s
metered billing — not two separate pricing systems. The rate is cost-based per message — it
depends on which model the specific message's Agent actually used — rather than one flat markup,
because `TIER_2`+ Accounts have per-Agent model override and a flat rate would over- or
under-charge depending on an Account's model mix. Two bands, not one flat multiplier — a single
number would either make Flash-tier messages imperceptibly cheap to bill, or create too strong a
BYOK-arbitrage incentive on the expensive band:

| Band | Cost | Markup | Rate | Margin |
|---|---|---|---|---|
| Flash-tier (Attendant, Dispatcher, or any Agent configured to a cheap model) | ~R$0.004 | 4.0x | R$0.02/msg | 75% |
| Frontier-tier — GPT-5.4 | ~R$0.0155 | 2.2x | R$0.03/msg | 55% |
| Frontier-tier — Sonnet | ~R$0.031 | 2.2x | R$0.07/msg | 55% |

Blended (35% Flash / 65% frontier, Sonnet-anchored — same split as the Cost model above): **~R$0.0525/msg**, used below for cross-plan comparisons; actual billing is always per-message at the band the message's Agent actually used, never the blended figure.

### Quota + overage (`TIER_1` / `TIER_2`)

Both paid capped plans carry an `OWNER`-gated overage toggle (`Account.overageEnabled` — see
[architecture.md](./architecture.md#billing--usage-metering)), so an Account isn't forced to
upgrade tiers just to handle a busy month:

- **Off (default)**: unchanged hard-block behavior — once the included quota is used, further
  outbound messages are refused until the next billing period, same as `FREE`. Predictable billing
  is the default; nothing meters until an Owner explicitly opts in.
- **On**: messages beyond the included quota bill at the same [metered rate bands](#metered-rate-bands-shared)
  `PREMIUM` uses, via the same Stripe Billing Meter per band (see
  [architecture.md](./architecture.md#billing--usage-metering)) — no separate pricing mechanism to
  build or reason about.
- **Usage alerts**: regardless of the toggle, the Account gets a notification at 80% and 100% of
  the included quota — so a blocked Account knows why messages stopped, and an overage-enabled
  Account knows it's now paying per message, rather than either finding out from a support ticket.

**Why `TIER_2` + overage stays cheaper than migrating to `PREMIUM`, at any volume.** Both bill
overage/metered messages at the identical rate bands, so at any message count `V` above `TIER_2`'s
quota, the volume-dependent terms cancel when comparing the two plans' totals — the comparison
reduces to a fixed-cost inequality: `TIER_2` + overage stays cheaper as long as
`Premium_base > Tier2_base - (Tier2_quota × blended_rate)`. At the current numbers that's
`379.90 > 189.90 - (3,000 × 0.0525) = 189.90 - 157.50 = 32.40` — true with a lot of room, which
means the property holds at *every* volume, not just up to some crossover point. `PREMIUM`'s price
is therefore never accidentally cheaper by volume — an Account only has a reason to move to
`PREMIUM` for its exclusive capabilities (`ADVANCED` build tier, full per-Agent model choice,
BYOK), never for the message economics alone. (`TIER_1` + overage vs. `TIER_2`'s flat quota
crosses over around **~3,467 messages/month** — below that, staying on `TIER_1` with overage is
cheaper; above it, upgrading to `TIER_2` is — a sensible, volume-driven tier-upgrade incentive.)

### Premium: base + metered usage + BYOK

`PREMIUM` has no message limit and no quota — every message is metered from the first one, at the
[shared rate bands](#metered-rate-bands-shared) above.

- **Base**: R$379.90/month (fixed at 2x `TIER_2`'s price — down from R$619.90 now that `TIER_2`
  itself dropped to R$189.90). Covers platform access (agent builder, Knowledge Base, WhatsApp
  connections) with no included message allotment — all usage is metered separately, so the base
  isn't sized around message volume at all, only around the invariant above.
- **BYOK (bring your own API key)**: an Account can supply its own Anthropic/OpenAI/Google API
  key per provider instead of using watzbot's, or — separately — its own Meta Business/App
  credentials for a Connection instead of routing through watzbot's Meta BSP relationship (see
  [architecture.md](./architecture.md#whatsapp-connection-provider)). LLM BYOK messages bill at a
  flat **R$0.01/msg** platform fee — infra/orchestration overhead only, no model-cost markup, since
  watzbot isn't paying for those tokens. This is already, by construction, what makes `PREMIUM`
  cheaper overall with BYOK than without it — no separate discounted base is needed, the saving
  falls straight out of the rate difference: at 10,000 messages/month on a Sonnet-tier Agent,
  non-BYOK is R$379.90 + (10,000 × R$0.07) = **R$1,079.90/month**, BYOK is
  R$379.90 + (10,000 × R$0.01) = **R$479.90/month** — more than 2x cheaper, reflecting that the
  Account is now absorbing the LLM cost directly instead of watzbot carrying and marking it up.
  This stays meaningfully cheaper than the non-BYOK metered rate for heavy users of expensive
  Agents on purpose — an intentional release valve so cost-sensitive power users stay on the
  platform (paying the base + BYOK fees) rather than churning, not something to price away. Meta
  BYOK doesn't change subscription pricing at all — Meta's own per-message costs were already meant
  to be pass-through/separate from the flat price regardless of who holds the credentials; BYOK
  just changes who Meta bills directly. Managing any BYOK credential is an `OWNER`-only action (see
  Membership & Roles above) — it's a billing-relationship decision, the same category as
  Plan/billing changes.

### Managed Meta BSP markup (`TIER_2` / `PREMIUM`, non-BYOK `META_CLOUD_API`)

Applies only when a Connection is on the managed (non-BYOK) `META_CLOUD_API` Connection Provider —
i.e. watzbot is the BSP for that Connection and pays Meta directly (see
[architecture.md](./architecture.md#whatsapp-connection-provider)). Doesn't apply to `UNOFFICIAL`
(no Meta billing relationship at all) or to Meta BYOK (`PREMIUM` only — Account's own Meta
credentials, Meta bills the Account directly, no watzbot pass-through).

- **Flat 20% markup on Meta's own per-message rate**, whatever category that message falls under
  (marketing, utility, authentication, service) — not a category-specific multiplier table like the
  LLM rate bands above. Meta's own per-category rates already vary by roughly an order of magnitude
  (~R$0.32 marketing vs. ~R$0.035-0.04 utility/authentication at the current reference rate), and a
  flat percentage scales proportionally across that spread without needing separate per-category
  tuning the way the LLM bands did.
- Billed as its own Stripe Billing Meter ("Meta usage"), entirely separate from the LLM message
  quota/overage/`PREMIUM`-metered system above — it depends on which Meta pricing category the
  outbound message falls into, nothing to do with which LLM model generated the reply.
- **Service-category messages — an Agent replying inside an existing customer-initiated 24h
  window, the large majority of watzbot's actual WhatsApp traffic — are currently free from Meta**,
  so today this line item mostly only bills Notification-driven utility templates and any marketing
  sends. Meta is widely (but not yet authoritatively) reported to start charging for service-category
  messages from **2026-10-01** — see Open Decisions. The flat-percentage design means this
  transition needs no pricing change on watzbot's side if it happens: 20% of R$0 is still R$0
  today, and the same rule produces a real charge automatically the day Meta's own rate for that
  category goes non-zero.
- 20% sits inside the observed BSP market range (roughly 10-30% markup on Meta's wholesale rate, or
  a flat monthly BSP fee instead of any per-message markup — see Competitor context below). Chosen
  over a flat per-message add-on or a zero-markup-plus-monthly-fee model because it's the simplest
  to reason about against Meta's own rate card, and doesn't add a separate flat-fee line item on
  top of the Plan price.

### Competitor context

See [Competitor Watchlist](#competitor-watchlist) below. Brazilian WhatsApp/SMB tools (Blip Go,
Digisac, Kommo, Zenvia) are the real competitive set for launch — none of them are orchestrated
multi-agent AI teams, they're inboxes, CRMs, or messaging infra, which reads as real whitespace.
International no-code agent builders (Voiceflow, Botpress, Landbot) validate R$300-2,500+/month as
an accepted price band for a genuine agent-building platform — useful context for `PREMIUM`'s
positioning specifically, less so for `TIER_1`/`TIER_2`.

## Competitor Watchlist

Revisit each entry periodically against its pricing page/public docs — no automated tracking,
manual check. Last checked: 2026-08-21.

### Direct — Brazilian WhatsApp/SMB tools

- **Blip Go / Take Blip** (take.net) — BR-native, enterprise-focused; SMB entry product ("Blip
  Go") starts ~R$99/mo, but the features that matter (advanced routing, integrations) are
  enterprise-only, priced $500+/mo.
- **Digisac** (digisac.com.br) — BR-native multichannel shared inbox, from ~R$187-197/mo (2
  seats). Not AI-agent-driven.
- **Kommo** (kommo.com) — WhatsApp CRM/sales pipeline, R$66-197/user/mo via BR partners. Not a
  conversational agent builder.
- **Zenvia** (zenvia.com) — public BR CPaaS company, WhatsApp bundled into messaging-infra plans,
  ~R$0.35/marketing conversation. Infra layer, not a bot-builder.
- **ChatGuru** (chatguru.com.br) — mentioned in market surveys; pricing not yet captured, needs a
  follow-up look.
- Worth a periodic sweep for newer entrants: Gupshup, Umbler Talk, Notifica.me, Leadster.

### Adjacent — international no-code agent builders (comparison for `ADVANCED` tier / `PREMIUM`)

- **Voiceflow** (voiceflow.com) — Free-$150/editor/mo, per-seat pricing.
- **Botpress** (botpress.com) — $495/mo + metered "AI Spend" on top; repriced to per-conversation
  for new workspaces in May 2026.
- **Landbot** (landbot.io) — €40/mo Starter, separate regular-chat and AI-chat quotas.
- **Stack AI** (stack-ai.com) — not yet benchmarked.

## Open Decisions

Do not treat these as resolved when implementing — check back before building the affected piece.

- Numeric defaults (`confidence_threshold` 0.78, `margin` 0.08, retention hysteresis 0.15,
  debounce window 5s, bounce cap 2, overage usage-alert thresholds 80%/100%) are starting points,
  not validated — need empirical tuning once there's real routing/usage traffic.
- Access/refresh token lifetimes (proposing 15 min / 30 days as starting defaults — see
  architecture.md) need real-world tuning like the other numeric defaults above.
- Model pinning now has a standing process rather than being a one-off launch check — see
  [architecture.md](./architecture.md#model-lifecycle) for the selection criteria, quarterly
  review cadence (shared with the FX policy's Premium metered-rate review below), and the
  fallback+alert mechanism for missed retirement dates (fallback model: GPT-5.4, with per-provider
  error classification also settled there).
- Competitor benchmarking is partial — ChatGuru's pricing and Stack AI weren't captured this pass
  (see Competitor Watchlist).
- Exact PIX/card processing fees for BRL billing weren't verified against a specific gateway's
  current rate card (Mercado Pago / Pagar.me / Stripe BR) — only a rough ~1% PIX estimate.
- Meta's reported shift to charging for service-category messages from 2026-10-01 isn't confirmed
  against Meta's own live rate card yet — the 20% managed-BSP markup already handles the transition
  automatically if it happens (see [Managed Meta BSP markup](#managed-meta-bsp-markup-tier_2--premium-non-byok-meta_cloud_api)
  above), but re-verify the date and the affected category before launch.
- Exact wording of the `UNOFFICIAL` risk disclosure (see [Connection Provider disclosure](#connection-provider-disclosure)
  above) and of whatever's submitted to Meta during Business/App Review isn't drafted yet — the
  transparency stance is settled, the actual copy needs legal review before either ships.
