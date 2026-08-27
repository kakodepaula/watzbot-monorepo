# Architecture

Technical architecture reference. Read [product-spec.md](./product-spec.md) first — this document
covers *how* things are built, not *what* they do. Terms are defined in
[glossary.md](./glossary.md).

Status: **draft**. Sections marked "Open Decisions" are not settled.

## Current implementation baseline

What actually exists in the repo today (see [build-status.md](./build-status.md) for the
authoritative, continuously-updated state): a Turborepo/pnpm monorepo scaffold only — no domain
code yet.

- `apps/api` — NestJS, Prisma 7 (driver adapter, `moduleFormat = "cjs"`) against Postgres.
- `apps/web` — Next.js App Router, Tailwind v4. Will become the Account-facing SaaS app (wizards,
  dashboard, billing).
- `apps/admin` — Next.js App Router, Tailwind v4. Will become watzbot's internal backoffice
  (Account support, usage/billing oversight, moderation).
- `packages/ui` — shared component library (`@repo/ui`) consumed by both Next.js apps.
- Local dev: Postgres via Docker Compose, `pnpm dev` boots everything.

Not deployed anywhere yet — see [Hosting & Deployment](#hosting--deployment) below for the chosen
(not yet configured) production targets, and [build-status.md](./build-status.md) for what's
actually live.

Everything below this line is *design*, not yet implemented.

## Multi-tenancy

Shared Postgres schema, every domain table scoped by `account_id` (the entity general
multi-tenant SaaS terminology calls a "tenant" is `Account` in this system — see glossary.md).
Enforce scoping at the application layer (NestJS request-scoped account context, resolved from the
`accountId` carried in the authenticated User's token — see Auth below — or from an inbound
Connection's account mapping) — do not rely on Postgres RLS as the only safeguard, but consider
adding it as defense-in-depth once the core schema stabilizes.

## WhatsApp Connection Provider

A `ConnectionProvider` interface abstracts sending/receiving WhatsApp messages, with two
implementations:

- `UnofficialConnectionProvider` — library-based session connection (e.g. Baileys-style),
  mandatory for `FREE` and `TIER_1` plans, still selectable on `TIER_2`/`PREMIUM`.
- `MetaCloudConnectionProvider` — official WhatsApp Business Cloud API, selectable from `TIER_2`
  up.

Both implementations satisfy the same interface (connect, send message, receive message
webhook/event, connection status) so the rest of the system (Orchestrator, Agents, message
pipeline) never needs to know which provider backs a given Connection.

**`UNOFFICIAL` is a real WhatsApp Terms of Service risk, disclosed openly, not concealed.** It's an
unauthenticated session against WhatsApp's consumer client protocol, not a sanctioned integration
path — WhatsApp can detect and ban a number using it at any time, entirely independent of anything
watzbot does. This is disclosed to Accounts before they activate an `UNOFFICIAL` Connection (see
product-spec.md's [Connection Provider disclosure](./product-spec.md#connection-provider-disclosure)),
and disclosed to Meta itself during Business/App Review for the `META_CLOUD_API`/BSP relationship —
watzbot does not obscure, hide, or restructure the product to keep the `UNOFFICIAL` tier out of
that review. Concealment was considered and rejected: Meta actively polices unauthorized WhatsApp
automation, and a BSP relationship obtained by hiding a conflicting product line from the reviewer
is a bigger, harder-to-reverse business risk (losing official API access entirely, for every
`TIER_2`/`PREMIUM` Account depending on it) than any review friction honest disclosure might cause.

**Meta BYOK** (`PREMIUM` only): a Connection can reference an `ApiKeyCredential` (see
[BYOK Credential Storage](#byok-credential-storage) below) holding the Account's own Meta
Business/App credentials (System User access token, WABA ID, phone number ID) instead of routing
through watzbot's own Meta App/BSP relationship. Same `Connection.apiKeyCredentialId` field
pattern as `Agent.model.apiKeyCredentialId` — see Data model sketch. This is what resolves
whether watzbot is a Meta BSP: **both, per-Connection, not platform-wide** — watzbot is the BSP
by default for any `TIER_2`/`PREMIUM` Account on `MetaCloudConnectionProvider`, and `PREMIUM`
Accounts can additionally bring their own credentials and deal with Meta directly for that
specific Connection. Doesn't change subscription pricing — Meta's per-message costs were already
pass-through/separate from the flat price regardless of who holds the credentials (see
product-spec.md's Pricing) — it only changes who Meta bills directly. For the managed (non-BYOK)
case, watzbot passes Meta's own per-message cost through plus a flat markup — see product-spec.md's
[Managed Meta BSP markup](./product-spec.md#managed-meta-bsp-markup-tier_2--premium-non-byok-meta_cloud_api)
and [Billing & usage metering](#billing--usage-metering) below.

### Inbound message ingestion

Three front doors, one shared pipeline — extending the same `ConnectionProvider` abstraction to
the inbound direction: `UnofficialConnectionProvider`'s library session emits an event, managed
`MetaCloudConnectionProvider` receives a webhook, BYOK `MetaCloudConnectionProvider` receives a
webhook too but through a different route (below) — all three normalize into the same call,
`WhatsAppInboundService.handleInboundWebhook(connection, rawPayload)`, where the actual parsing and
Debounce-job enqueueing happens, written exactly once regardless of which provider or BYOK status
backs the Connection. Kept thin and fast per [Async processing](#async-processing) below — this
call validates, normalizes, and enqueues; it never does LLM/embedding work itself.

Managed and BYOK `META_CLOUD_API` Connections use **two separate webhook routes**, not one branch
inside a shared route, because they resolve verification and identity in opposite orders:

- **`POST /webhooks/whatsapp/managed`** — one fixed route shared by every managed Connection.
  Verifies `X-Hub-Signature-256` against watzbot's own static App Secret first (a single Meta App
  owns every managed WABA's webhook subscription), then reads `phoneNumberId`/`wabaId` out of the
  now-trusted payload to resolve which `Connection` it belongs to. Verify-then-identify.
- **`POST /webhooks/whatsapp/byok/:connectionId`** — one route per BYOK Connection, since each has
  its own separate Meta App and therefore its own `appSecret` (see BYOK Credential Storage below).
  `connectionId` from the path resolves the `Connection` (and its `ApiKeyCredential.appSecret`)
  *before* verification, then verifies the signature against that specific secret.
  Identify-then-verify. After resolving, also checks the payload's own `phoneNumberId` matches the
  URL-resolved Connection's stored one — not a security check (the signature already proved
  authenticity), but catches an Account pointing the wrong webhook URL at the wrong Connection.

Letting the router itself dispatch between the two (which path matched decides which flow runs)
avoids writing any custom "which type is this" detection logic — the two entry points stay thin
(verify, identify, delegate), and every shared concern (payload parsing, Debounce enqueueing) lives
once in `WhatsAppInboundService`.

Both routes also implement Meta's one-time webhook verification handshake (`GET` with
`hub.mode`/`hub.verify_token`/`hub.challenge`) — compares against `Connection.webhookVerifyToken`
(watzbot-generated per Connection at creation time; for BYOK, given to the Account to paste into
their own App's webhook config). Not a credential from the Account, so it lives on `Connection`,
not `ApiKeyCredential` — see Data model sketch. A few lines each, not worth a shared abstraction.

## Model Provider

Same pattern as `ConnectionProvider`, one layer up: a `ModelProvider` interface
(`generate(messages, systemPrompt, tools) -> reply`) with one implementation per LLM vendor —
`AnthropicProvider`, `OpenAIProvider`, `GoogleProvider`, extensible to others later. Every Agent's
reply-generation call goes through this interface, so the Agent runtime never hardcodes which
vendor it's talking to — see product-spec.md's [Model Configuration](./product-spec.md#model-configuration)
for the per-Agent defaults and per-Plan editability this enables.

Reference pricing (per million tokens, checked 2026-08-21 — re-verify before launch, this
ecosystem reprices on a matter of months, not years):

| Model | Input | Output | Notes |
|---|---|---|---|
| Gemini 2.5 Flash | $0.30 | $2.50 | Attendant/Dispatcher default. Not mid-retirement/repricing as of this check. |
| Gemini 2.5 Flash-Lite | $0.10 | $0.40 | Cheaper, but **retires 2026-10-16** — don't build a default on it. |
| Gemini 3.6/3.7 Flash | $0.75/$3.75, $0.38/$1.88 | | Locked through 2026-12-31, **doubles** 2027-01-01. |
| Claude Sonnet 5 | $3.00 | $15.00 | Sensitive-agent default (Seller, Cashier, Scheduler, Support, Lead Qualifier). |
| GPT-5.4 | $1.25 | $7.50 | Alternative sensitive-agent default, ~half Sonnet's cost. |
| Groq Llama 3.1 8B | $0.05 | $0.08 | Candidate for the cheap classifier/routing-fallback model (see Orchestrator & Agent runtime below) — not used for Agent replies. |
| Embeddings (DeepInfra) | $0.005-0.01 | — | Routing/self-evaluation/RAG embeddings. |

### Model lifecycle

Every provider in this table retires and reprices models on a schedule, not just Gemini — the
same pattern shows up in Anthropic's own model-migration guidance. This isn't a one-time "verify
before launch" concern, it's an ongoing fact of the ecosystem, so it gets a standing process
instead of a one-off check.

- **Selection criteria for any (re-)pin**: no known retirement/repricing within ~6 months of
  pinning; not a "lite"/budget variant (these get cut first — see Flash-Lite); cheapest model that
  clears the first two. Don't overpay for stability the review cadence below already provides.
- **Config-driven, not hardcoded**: which `{provider, modelId}` backs each default role
  (Flash-tier, frontier-tier) is a `PlatformModelDefault` row (see Data model sketch), editable
  from `apps/admin` without a deploy — same principle already applied to `confidence_threshold`/
  `margin`/etc.
- **Review cadence**: reuse the quarterly cadence already set for `PREMIUM`'s metered rate in
  product-spec.md's FX policy, rather than inventing a separate schedule — it's the same
  underlying pricing table, just consumed two ways.
- **Fallback + alert**: if any Agent's configured model (platform default or Account-customized)
  returns a "model unavailable/retired" class of error — that specific error class, not a catch-all
  that would mask real bugs — retry against a single platform-wide fallback model
  (`PlatformModelDefault` role `FALLBACK`) and fire an internal alert. A missed retirement date
  then degrades gracefully instead of silently breaking an Account's Agent, and the alert is what
  gets it fixed rather than it running on the fallback unnoticed indefinitely.
  - **Fallback model: GPT-5.4.** "Upgrade, never downgrade" — the fallback doesn't know which tier
    the failing Agent was on, so it needs to be safe as a stand-in for a frontier-tier Agent
    (Cashier, Scheduler) too, not just Flash-tier ones. Chosen over Sonnet specifically for the
    fallback role at roughly half the cost ($1.25/$7.50 vs. $3/$15 per M tokens) — cost matters
    more here than for a normal pin, since a missed alert could leave the fallback carrying real
    volume for days — and it's a different provider than Gemini, the flash-tier default and (per
    Flash-Lite's retirement above) the platform's single most retirement-prone pin, so the model
    most likely to trigger this path isn't also the one catching it.
  - **Per-provider error classification** — gate on the (status code, type/code field) pair, never
    on string-matching the error message; none of these overlap with 429/401/403/400, so nothing
    here risks masking a rate-limit or auth bug as "model unavailable":

    | Provider | Retry-worthy signal |
    |---|---|
    | Anthropic | HTTP 404 **and** `error.type == "not_found_error"` (catch the SDK's typed `NotFoundError`) |
    | OpenAI | HTTP 404 **and** `error.code == "model_not_found"` — the discriminator; `error.type` here is the shared `invalid_request_error`, not specific enough alone |
    | Google Gemini | HTTP 404 — exact field depends on API surface: the Interactions API gives an explicit `error.code == "model_not_found"`; the legacy `generateContent` surface only gives `status == "NOT_FOUND"` (coarser). Prefer the Interactions API for `GoogleProvider` if otherwise a fit. |

    None of the three vendors document silent redirection to a successor model on retirement — all
    three hard-fail, which is why the platform needs its own fallback rather than relying on the
    vendor to handle it.

`PREMIUM` BYOK Accounts supply their own API key per provider instead of using watzbot's — the
`ModelProvider` implementation for that Account routes through the Account's key, and billing
switches from cost-based metering to a flat platform fee (see product-spec.md's
[Pricing](./product-spec.md#pricing)). Storage: [BYOK Credential Storage](#byok-credential-storage)
below.

## BYOK Credential Storage

One mechanism, shared by LLM Model Provider BYOK and Meta Connection BYOK above — an
`ApiKeyCredential` per (Account, provider), `provider` one of `ANTHROPIC` | `OPENAI` | `GOOGLE` |
`META`.

- **Envelope encryption**: **AWS KMS** holds a master key that never leaves it; the application
  generates a per-record data key, encrypts the credential with that, then has KMS encrypt the data
  key. Only the encrypted data key is stored in Postgres — decrypting it (and therefore the
  credential) requires a live call to KMS with proper IAM permission, which also gives audit
  logging of every decrypt for free. Used standalone (an IAM user scoped to KMS-only permissions,
  called over HTTPS), independent of which platform hosts the app itself — see
  [Hosting & Deployment](#hosting--deployment) above for why.
- **Structured payload, not a single string**: the encrypted value is a JSON blob whose shape
  depends on `provider` — `{apiKey}` for Anthropic/OpenAI/Google; for Meta,
  `{accessToken, wabaId, phoneNumberId, appId, appSecret}` — a System User access token, the WABA
  ID, the phone number ID, and the Account's own Meta App ID/Secret. `appSecret` specifically is
  what verifies inbound webhook authenticity (`X-Hub-Signature-256`, HMAC-SHA256 keyed by the App
  Secret of whichever App owns the webhook subscription) — required because a BYOK Account
  operates its own separate Meta App, so watzbot's own App Secret can't verify their webhooks (see
  [Inbound message ingestion](#inbound-message-ingestion) above). One entity, one storage
  mechanism, provider-shaped contents.
- **Write-once in the UI**: after entry, the dashboard shows only a masked value (e.g. last 4
  chars) — the full value never round-trips back to the client.
- **Validate on entry**: a cheap test call to the provider the moment a credential is saved (fetch
  WABA info for Meta, a minimal completion for an LLM provider) — catches misconfiguration
  immediately instead of at first production use. Matters more for Meta than for LLM keys — WABA
  ID, phone number ID, token, and permissions are more ways to be subtly wrong than one API key.
- **Graceful revocation**: if an Account removes a credential an Agent/Connection is configured to
  use, it falls back to watzbot's own credential and normal metered billing automatically, with a
  Notification-style alert to the Account — not a silently broken bot.
- **Role-gated to `OWNER`**, not the general "Configure Agents"/"Manage Connections" permission
  `MANAGER` already has (see product-spec.md's Membership & Roles) — this is a billing-relationship
  decision (whose account the provider charges), the same category as Plan/billing changes, which
  are already Owner-only.
- **Rotation**: Account replaces the stored value at any time — overwrite (re-encrypt), no separate
  rotation protocol needed since this isn't rotating watzbot's own infrastructure keys, just
  accepting a new value from the Account whenever they choose to provide one.

## Orchestrator & Agent runtime

Three-tier cost strategy — note this is a tier *below* the small/frontier split originally
proposed, since routing/self-evaluation turned out to need no LLM call at all in the common case:

- **Routing/self-evaluation** (Orchestrator's fast path, and the owning Agent's per-message
  self-evaluation check) run on **embeddings only** — a `cosine_similarity` computation via
  pgvector, no LLM call of any kind. This is the common case for every message in an established
  Cycle, per the hysteresis design in product-spec.md.
- **Small/cheap LLM tasks** (Orchestrator's classifier fallback when embeddings are ambiguous,
  Customer Profile extraction, Triage's fuzzy-case classification) run on a **cheap hosted
  inference API** (e.g. Groq / DeepInfra / Together, an open small model). Not self-hosted
  initially — start on a pay-per-token API, revisit self-hosting once volume justifies the ops
  cost. Access this behind a swappable provider interface so migration is a config change, not a
  rewrite.
- **Agent conversations** (the owning Agent's actual reply generation, once self-evaluation has
  confirmed it's in scope) run on whichever model that specific Agent is configured for, through
  the `ModelProvider` abstraction above — not a single fixed model. Low-stakes Agents (Attendant,
  Dispatcher) default to a cheap Flash-tier model; sensitive Agents (Seller, Cashier, Scheduler,
  Support, Lead Qualifier) default to a frontier model. See product-spec.md's
  [Model Configuration](./product-spec.md#model-configuration) for the full default table and
  per-Plan editability.

Self-evaluation is a **platform-owned pre-check**, implemented as its own step that runs *before*
an Agent's generation call — never as part of the Agent's own prompt/logic, and never a judgment
made by the frontier model. See product-spec.md ("Scoring") for the full formula, the
`confidence_threshold`/`retention_threshold` hysteresis, and why this specific split (embedding
score, not frontier-model self-report) is what makes the routing loop-free and lets `ADVANCED`
tier Agents skip implementing handoff logic entirely. Implemented as its own service/module in
both cases (Orchestrator routing and self-evaluation share the same scoring function), never
embedded inside any single Agent's own code path.

Debouncing (batching consecutive inbound messages per contact before any of the above runs — see
product-spec.md) is implemented as a delayed job in the async pipeline below, not inside the
Orchestrator/Agent runtime itself.

## RAG & Knowledge Base

- **pgvector** extension on the existing Postgres instance — deliberately not a separate vector
  DB service, per the cost-efficiency constraint.
- Resource Types define schema + embedding-template transforms (see product-spec.md). Standard
  types ship as fixed, versioned definitions; `MID`-tier custom types and `PREMIUM` Raw Documents
  are Account data, not code.
- Embedding generation happens on Resource create/update (async, via the job queue — see below),
  not synchronously in the request path.

## Conversation memory

Three-part design (full rationale in product-spec.md):

- Active LLM context = current Cycle's messages only.
- `CustomerProfile` — one row per (Account, WhatsApp contact), updated at Cycle end via a small-model
  extraction call, included in every prompt in place of raw history.
- Structured history (Orders, Appointments) queried on demand via tool/function calls from within
  an Agent turn, not preloaded into context.

This has a direct implication for the data model: Orders, Appointments, and other transactional
records must be first-class structured tables (queryable), not just embedded/RAG content.

## Async processing

BullMQ + Redis for the WhatsApp message ingestion -> Debounce -> Triage -> Orchestrator/
self-evaluation/Agent processing pipeline, and for background jobs (embedding generation, Customer
Profile extraction, usage counter reconciliation). Keeps the inbound webhook handler thin and
fast; all LLM/embedding work happens in a worker process.

Debouncing (see product-spec.md) is a delayed job per (Account, contact) pair: each inbound
message reschedules the same delayed job further out (default 5s); the job only executes once
nothing reschedules it, at which point it picks up every message accumulated since the job was
first created as one batch. Standard BullMQ delayed-job pattern, no separate mechanism needed.

At this stage — one operator, cost-optimized (see Hosting & Deployment below) — the HTTP API and
the BullMQ worker run as **one Node process, one deployed service**, not two: the "worker process"
above is a logical/code separation (its own NestJS module, its own queue processors), not a
separate deployment. Splitting them into independently-scaled services later is a deploy-config
change, not a rewrite, since the module boundary already exists.

## Hosting & Deployment

Every choice below optimizes for lowest predictable monthly cost over raw scalability — consistent
with the cost-efficiency constraint threaded through the rest of this doc, and appropriate for a
single-operator project with no ops team, not a permanent ceiling.

- **Compute** (`apps/web`, `apps/admin`, and `apps/api` with its BullMQ worker in-process — see
  above): **Railway**, all as services under one project. Vercel's free Hobby tier explicitly
  prohibits commercial use in its ToS, so it isn't actually available to a paid SaaS; consolidating
  everything on Railway instead of adding Vercel Pro ($20/mo/seat) just for the two Next.js apps
  keeps the whole stack on one bill. Revisiting Vercel later (for its CDN/image-optimization/preview
  deployments) is a hosting swap for two apps, not an architecture change, if it's ever worth $20/mo.
- **Database**: **Neon** (managed Postgres, pgvector included on the free tier). Chosen over
  Supabase specifically for scale-to-zero behavior: Neon auto-resumes on the next query after
  idling out, while Supabase's free tier fully *pauses* after 7 days of inactivity and needs a
  manual dashboard click to wake back up — a real risk of going silently offline over a slow
  weekend for a live product, not just a cold-start latency tradeoff.
- **Queue / session store**: **Upstash** (serverless Redis, request-priced, generous free tier at
  this volume). Flagged, not yet resolved: BullMQ's maintainers have an open GitHub issue
  questioning whether Upstash's eviction behavior honors the `noeviction` policy BullMQ requires
  for correctness, while Upstash's own docs claim official support — verify with a hands-on test
  (delayed/scheduled jobs actually firing correctly under load) before relying on it in production;
  Railway's own Redis add-on is the fallback if it doesn't hold up. See Open Decisions.
- **BYOK envelope encryption**: **AWS KMS, used standalone** — an IAM user/role scoped to
  `kms:Encrypt`/`kms:Decrypt`/`kms:GenerateDataKey` only, called over HTTPS from wherever the API
  runs. Doesn't require hosting anything else on AWS or adopting any other AWS service. ~$1/month
  per key, 20,000 requests/month free — and it's literally AWS's own documented envelope-encryption
  reference pattern (`GenerateDataKey`), matching [BYOK Credential Storage](#byok-credential-storage)
  above exactly. Resolves the KMS vendor choice independent of which platform hosts the app itself.
- None of this is deployed yet — see [build-status.md](./build-status.md) for what's actually live.

## Billing & usage metering

Stripe for subscription billing, in BRL (see product-spec.md's [Pricing](./product-spec.md#pricing)
for the currency/FX note). One metering mechanism, **Stripe Billing Meters** (the current GA API —
the older Usage Records API was removed as of the `2025-03-31.basil` API version; Stripe's
Metronome-based "billing for LLM tokens" product is private-preview/waitlist as of this check, not
usable for v1), shared by every plan that has any metered component at all:

- **`FREE`**: flat monthly subscription, no metering. A per-Account `UsageCounter` tracks *sent*
  messages against the plan's hard cap — this counter is the enforcement point (can this Account
  send another message right now), independent of Stripe billing-cycle timing, not a Stripe-side
  primitive. No overage path — blocked at cap until the next period or an upgrade.
- **`TIER_1` / `TIER_2`**: flat base subscription (Stripe) plus the same `UsageCounter` tracking
  sent messages against the plan's included quota. `Account.overageEnabled` (`OWNER`-gated,
  default `false`) decides what happens once the counter hits the quota: `false` blocks further
  sends exactly like `FREE`; `true` switches to reporting usage to the same per-band Stripe Billing
  Meters `PREMIUM` uses (below) for every message beyond the quota, so no separate metering
  pathway needs to exist for the two capped-but-overage-capable plans. A scheduled job compares the
  counter to the quota at 80%/100% and fires a Notification-style usage alert either way (see
  product-spec.md's [Quota + overage](./product-spec.md#quota--overage-tier_1--tier_2)).
- **`PREMIUM`**: flat base subscription (Stripe) plus Stripe Billing Meters for every message from
  the first one, no quota/`UsageCounter` enforcement at all. Each `Message` (see Data model sketch
  below) records which `ModelProvider`/model actually generated the reply and its real token cost,
  so the reported usage is per-message at the band its Agent's model actually falls into (one
  Stripe Meter per band from product-spec.md's Pricing section — Flash-tier, GPT-5.4, Sonnet — not
  one blended meter). BYOK messages (Account supplied its own provider API key — see Model Provider
  above) report to a separate, flat low-rate Meter instead, since there's no model cost on
  watzbot's side to mark up.

`TIER_1`/`TIER_2` overage and `PREMIUM` metered usage are therefore the same three/four Stripe
Meters (Flash/GPT-5.4/Sonnet/BYOK) consumed two ways — from message 1 for `PREMIUM`, only past the
quota for an overage-enabled `TIER_1`/`TIER_2` Account — rather than a second metering system.

- **Managed (non-BYOK) `META_CLOUD_API` message costs**: a wholly separate concern from the LLM
  billing above — independent of Plan, and independent of which of the three billing shapes an
  Account's Plan uses. For any Account with a Connection on the managed `MetaCloudConnectionProvider`
  (see WhatsApp Connection Provider above), each outbound `Message` sent through that Connection
  additionally reports its Meta pricing category and Meta's own charged cost to a separate Stripe
  Billing Meter ("Meta usage"), billed at Meta's real cost **+ 20%** (see product-spec.md's
  [Managed Meta BSP markup](./product-spec.md#managed-meta-bsp-markup-tier_2--premium-non-byok-meta_cloud_api)).
  Doesn't apply to `UNOFFICIAL` (no Meta billing relationship) or Meta BYOK (Meta bills the Account
  directly).

## Auth

JWT-based auth, single `User` table shared by both apps — see glossary.md for the User/
AccountMembership/Role definitions:

- A `User` with `isAdmin = false` (the default) gets access to a given Account only through an
  `AccountMembership` row (`userId`, `accountId`, `role`) — zero, one, or many, since one User can
  hold memberships on more than one Account. `Role` lives on the membership, not the User.
- A `User` with `isAdmin = true` is watzbot's own internal staff, authenticates into `apps/admin`.
  Never holds any `AccountMembership` — enforce this as an application invariant, not just a
  default.
- Same `User` table for both populations — do not split into separate tenant-user/staff-user
  tables. Token payload must still distinguish which app a token is valid for (`aud: "web"` vs.
  `aud: "admin"`), so a token can never authenticate against the other app's endpoints even though
  both are issued from the same underlying table.
- A `web`-audience token also carries the *active* `accountId` and the `role` from that specific
  membership — signing in (or switching Accounts, for a User with multiple memberships) selects
  which membership is active and the token is issued/reissued for that one. Authorization is
  enforced via NestJS guards checking the token's `role` against a per-endpoint requirement (e.g.
  `@RequireRole(Role.OWNER)` on billing endpoints), using the permission matrix in product-spec.md.

### Tokens

- **Access token**: short-lived (proposing 15 min as a starting default, for both `apps/web` and
  `apps/admin` — no asymmetry), stateless JWT, verified by signature only, no per-request store
  lookup. This is deliberate: the entire point of a stateless access token is avoiding a mandatory
  Redis/DB hit on every authenticated request, and a short lifetime is what bounds the exposure of
  a token that can't be revoked before it expires — a cheaper way to shrink that window than
  adding a per-request revocation check.
- **Refresh token**: longer-lived (proposing 30 days), stored httpOnly, tracked server-side
  (Redis) so it *can* be revoked — this is the actual logout/revocation mechanism. Checked only at
  refresh time (roughly once per access-token lifetime), not per-request, so the lookup cost is
  negligible.
- **Refresh token rotation**: each use of a refresh token issues a new one and invalidates the one
  just used. If an already-rotated-out refresh token is ever presented again, that's a theft/replay
  signal — revoke every token for that session immediately.
- **No access-token blocklist.** Considered and deliberately rejected: checking a blocklist on
  every request reintroduces the per-request store dependency that a stateless access token exists
  to avoid, for a security benefit already bounded by the token's short lifetime. Logout/compromise
  handling goes through refresh-token revocation only; the corresponding access token remains
  technically valid for at most its own short remaining lifetime, which is the accepted tradeoff.

## Human Handoff & Notifications

Extends the Cycle/ownership state machine in product-spec.md with a third owner type — a human
`User`, not just `NO_OWNER`/`OWNED_BY(Agent)` — and adds one new mechanism (Notifications) that
deliberately sits outside that state machine entirely.

### Human ownership

Two distinct entry paths into `OWNED_BY(User)`, matching the two dashboard screens in
product-spec.md's Human Handoff & Dashboard:

1. **Escalation -> queue -> assignment.** Agent-initiated: Support past its severity threshold,
   Dispatcher's physical-delivery default, Lead Qualifier completing (always ends in human handoff
   by design), or the bounce-cap safety net. All land in `QUEUED_FOR_HUMAN` first, since none of
   these know *who* should take it — that's what assignment resolves (below). This is the Human
   Handoff queue screen.
2. **Direct takeover, no queue.** A User takes over a bot-owned Cycle from the live Conversations
   screen, on their own initiative — no escalation trigger, `OWNED_BY(Agent X)` transitions
   straight to `OWNED_BY(User)`, since the User doing it is already the target. Available to any
   Owner/Manager/Operator per the existing "take over a conversation" Role permission (see
   product-spec.md's Membership & Roles) — this path doesn't go through the auto-assignment pool
   restriction below, since there's no assignment decision to make.

While a `User` owns a Cycle (either path), the Orchestrator/self-evaluation/Agent pipeline is
fully bypassed — Debounce/Triage still run (still want coherent grouped messages, and "thanks"
still shouldn't page a human), but nothing past that touches an LLM. Inbound messages just notify
the owning User; outbound messages are `USER`-origin `Message`s, whatever they type in the
dashboard. The User explicitly releases the Cycle back to `NO_OWNER` when done (the human
equivalent of an Agent's `on_completion`).

**Assignment out of `QUEUED_FOR_HUMAN`**: manual claim (any Owner/Manager/Operator) or
auto-assignment. Auto-assignment's candidate pool is **`OPERATOR`-role Users only** — Owner and
Manager can always manually claim, from either screen, but are deliberately excluded from the
auto-routing algorithm itself, so it never interrupts admin-focused Roles with routine load.
Among candidates with `AccountMembership.available = true`, assign to whoever currently owns the
fewest active `OWNED_BY(User)` Cycles (least-busy) — chosen over round-robin, whose
equal-assignment-count fairness doesn't track actual response capacity and can hand a new
conversation to someone already deep in a hard one while someone else sits idle. If no Operator is
available, the Cycle stays `QUEUED_FOR_HUMAN` and the platform sends one canned acknowledgment
(`SYSTEM`-origin `Message`, not an LLM call) so the customer isn't left in silence.

Deliberately out of scope for this pass, not missed: skill/specialization-based routing (needs a
tagging concept on `AccountMembership`, not justified at the team sizes this product targets),
SLA-timeout reassignment (valuable, but needs its own timer/job and reassignment-notification
path), and a per-User max-concurrent-conversation cap (a reasonable guardrail, but a config knob,
not something the core algorithm needs to function). Revisit if larger Accounts show up.

### Notifications

A `SYSTEM`-origin `Message`, triggered by a status change on `Order`, `Appointment`, or `Ticket`
(staff-driven from the dashboard, or Agent-driven, e.g. Cashier confirming payment) — "your order
is ready for pickup," "your refund has been processed." Templated with variable substitution by
default (cheap, fast); optionally rewritten through the Account's Persona via a small-model call
for tone consistency, but that's opt-in, not default, per the cost-efficiency constraint.

Critically, a Notification **never touches Cycle ownership** — it's a one-way push appended to the
Conversation's message history, not a new Cycle and not an Orchestrator trigger. If the customer
replies to it, that reply runs through the completely ordinary pipeline (fresh Orchestrator routing
if `NO_OWNER`, self-evaluation if a Cycle is still active) exactly as any other inbound message
would.

## Data model sketch

Conceptual entity list, not a final schema — captures the relationships that matter for the
design above.

- `PlatformModelDefault` — the one entity in this list that's platform-scoped, not
  Account-scoped: `role` (`FLASH_TIER` | `FRONTIER_TIER` | `FALLBACK`), `provider`, `modelId`,
  `pinnedAt`. What a Template's Agents default to before any Account/Plan-level override — see
  Model Provider's Model lifecycle above.
- `Account` — the business customer entity (called "tenant" in general multi-tenant SaaS
  terminology). Has `businessType`, `presenceType`, `plan`, `buildTier`, `overageEnabled: boolean`
  (default `false`; `OWNER`-gated; meaningful only for `TIER_1`/`TIER_2` — see Billing & usage
  metering above).
- `User` — authentication identity, shared table for both apps. `isAdmin: boolean` (default
  false): true = internal watzbot staff (`apps/admin`), never has an `AccountMembership`. False =
  ordinary user, whose Account access is entirely defined by their `AccountMembership` row(s).
- `AccountMembership` — join entity, unique on (`userId`, `accountId`); carries `role`
  (`OWNER` | `MANAGER` | `OPERATOR`) and `available: boolean` (default false) — only meaningful
  for `OPERATOR`-role members, marking them on-shift and eligible for auto-assignment (see Human
  Handoff & Notifications below); `OWNER`/`MANAGER` are never in the auto-assignment pool
  regardless of this flag, though they can always manually claim a conversation. This is where
  Role actually lives — not on `User` — since one
  User can have memberships (with different Roles) on more than one Account. Do not name anything
  else in this system "Operator" outside the Role enum — the human-ownership state below is
  `OWNED_BY(User)`, deliberately not "Operator," since Owner and Manager can also claim a
  conversation per the Role permission matrix, not just the `OPERATOR` Role.
- `Connection` — one WhatsApp number for an `Account`; references its `ConnectionProvider` kind
  and provider-specific credentials/session state, plus an optional `apiKeyCredentialId` for Meta
  BYOK (`PREMIUM` only — see WhatsApp Connection Provider above). `webhookVerifyToken`
  (`MetaCloudConnectionProvider` Connections only): watzbot-generated at Connection creation, used
  for Meta's one-time webhook handshake — not an Account-supplied credential, so it lives here, not
  on `ApiKeyCredential` (see [Inbound message ingestion](#inbound-message-ingestion) above).
- `UsageCounter` — per-`Account`, per-billing-period sent-message count. Enforces the quota on
  `FREE`/`TIER_1`/`TIER_2` (hard block on `FREE`, or on `TIER_1`/`TIER_2` when `overageEnabled` is
  `false`) and drives the 80%/100% usage alert regardless of `overageEnabled`; not meaningful for
  `PREMIUM`, which has no quota to enforce.
- `ApiKeyCredential` — BYOK: an Account-scoped credential, one per (Account, `provider`) at most,
  `provider` one of `ANTHROPIC` | `OPENAI` | `GOOGLE` | `META`. Envelope-encrypted, structured
  (JSON) payload shaped per provider — see [BYOK Credential Storage](#byok-credential-storage) for
  the full storage/validation/revocation design. Referenced by an `Agent`'s `model.apiKeyCredentialId`
  or a `Connection`'s `apiKeyCredentialId` when that Agent/Connection uses the Account's own
  credential instead of watzbot's.
- `Agent` — belongs to an `Account` (instantiated from a template, or custom-built at `ADVANCED`
  tier); carries its Routing Contract (`agentKey`, `routingDescription`, `triggerExamples[]`,
  optional `confidenceThreshold` override, optional `onCompletion` — `NEXT_AGENT(agentKey)` |
  `ORCHESTRATOR` | `ATTENDANT`), a `model` field (`provider`, `modelId`, optional
  `apiKeyCredentialId` for BYOK), Persona config, and a reference to its Knowledge Base.
- `ResourceType` — system-defined (shared) or `Account`-defined (`MID`+ tier); schema + embedding
  template.
- `Resource` — instance of a `ResourceType`, belongs to an `Account`; embedding stored via
  pgvector.
- `Conversation` — one WhatsApp contact's ongoing thread with an `Account`.
- `Cycle` — a bounded ownership period within a `Conversation`. Owner is one of: no owner, an
  `Agent`, or a `User` (human handoff — see Human Handoff & Notifications above). Carries a
  per-inbound-message bounce count (delegate-backs since the last successful self-evaluation) used
  to enforce the loop-prevention cap in product-spec.md.
- `Message` — individual inbound/outbound message, belongs to a `Conversation` (and the `Cycle`
  active when it was sent/received). Carries an `origin`, one of:
  - `CUSTOMER` — inbound.
  - `AGENT` — outbound, LLM-generated; records `provider`/`modelId` and real token cost, which is
    what `PREMIUM`'s per-message metered billing bills from (see Billing & usage metering above).
  - `USER` — outbound, human-typed from the dashboard; records `userId` for accountability. No
    LLM cost.
  - `SYSTEM` — outbound, not generated by an Agent or typed by a human: Triage's canned replies,
    Delegate-back's transition message, and status-change Notifications (see Human Handoff &
    Notifications above).

  Independent of `origin`: any outbound `Message` sent through a managed (non-BYOK)
  `MetaCloudConnectionProvider` Connection also records `metaCategory`
  (`MARKETING` | `UTILITY` | `AUTHENTICATION` | `SERVICE`) and Meta's real charged cost — what the
  "Meta usage" Stripe Meter reports from (see Billing & usage metering above). Unset for
  `UNOFFICIAL` Connections and Meta BYOK Connections, neither of which involve a watzbot-side Meta
  charge.
- `CustomerProfile` — one per (`Account`, WhatsApp contact); the durable summary described above.
- `Order`, `Appointment`, `Payment` — transactional records created by Seller/Cashier/Scheduler
  respectively; queried on demand per the conversation-memory design.
- `Ticket` — created by Support; tracks a complaint/return/refund/warranty claim. Belongs to an
  `Account`, references the `Conversation`; `orderId` is nullable (ties to a specific Order when
  relevant, but a general complaint may not reference one at all). Carries `category`
  (`REFUND` | `RETURN` | `COMPLAINT` | `WARRANTY` | `OTHER`), `status`
  (`OPEN` | `IN_PROGRESS` | `RESOLVED` | `REJECTED`), and `severity` — the field Support's
  configurable escalation threshold (see Agent Catalog, product-spec.md) actually reads.

`Order`, `Appointment`, and `Ticket` are also what dashboard "structured data" screens are driven
by: an Account only gets an Orders screen if `Seller`/`Cashier` are in its Agent set, an
Appointments screen if `Scheduler` is, a Tickets screen if `Support` is — conditional on the
Account's actual Agent set, not a fixed screen list every Account sees regardless of relevance.

## Open Decisions

- Numeric defaults (`confidence_threshold` 0.78, `margin` 0.08, retention hysteresis 0.15,
  debounce window 5s, bounce cap 2, overage usage-alert thresholds 80%/100% — also listed in
  product-spec.md) need empirical tuning once there's real routing/usage traffic.
- RLS vs. application-layer-only account scoping — revisit once schema stabilizes.
- Exact queue topology (single queue with job types vs. separate queues per stage).
- Whether embedding generation model is the same cheap small model used for classification, or a
  dedicated embedding model/API.
- Access/refresh token lifetimes (also listed in product-spec.md) — 15 min / 30 days are starting
  defaults, need real-world tuning.
- Upstash's eviction-policy compatibility with BullMQ's required `noeviction` setting is disputed
  between BullMQ's own issue tracker and Upstash's docs (see Hosting & Deployment above) — needs a
  hands-on test before relying on it in production; Railway's own Redis is the fallback.
- Meta's reported shift to charging for service-category messages from 2026-10-01 isn't confirmed
  against Meta's own live rate card yet (see product-spec.md's Open Decisions) — the flat 20%
  managed-BSP markup already handles the transition automatically if it happens, but the
  Connection Provider integration should pull Meta's rate card live rather than hardcode current
  per-category rates, given this and the general pace Meta reprices at.
- The current pins (Gemini 2.5 Flash, etc.) are provisional until the first scheduled quarterly
  review — expected and routine now, not an unresolved gap the way it was before this pass.
- Whether Notification rewriting through an Account's Persona is ever the default for any
  Account/Plan, or always opt-in as proposed.
- Skill/specialization-based routing, SLA-timeout reassignment, and a per-User max-concurrent-
  conversation cap were all deliberately deferred out of the auto-assignment design (see Human
  Handoff & Notifications) — revisit if larger Accounts show up.
