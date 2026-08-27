# Notable Decisions

A running log of the calls behind watzbot that weren't obvious, and the reasoning behind them —
useful for anyone getting up to speed who wants the *why*, not just the *what*. Grouped by theme,
not chronological. For the precise technical version of any of these, see
[docs/agents/](./agents/) — mainly `product-spec.md` and `architecture.md`'s "Open Decisions"
sections, which track what's still genuinely unsettled.

## Product

**A team of specialists, not one bot.** Early on, the alternative — one general-purpose bot trying
to handle everything a business needs — was rejected in favor of dividing the work the way a real
storefront already does: someone who sells, someone who takes payment, someone who handles
problems. Each specialist has a narrow, well-defined job, which makes each one easier to get right
and easier to trust than one bot doing all of it passably.

**A business never designs its own routing logic.** Every specialist simply describes its own job
in plain terms; watzbot's coordinator does the work of matching a message to the right one. The
alternative — asking a business owner to build decision trees or "if this, then that" rules — was
never seriously on the table. It doesn't scale to non-technical users, and it's exactly the kind of
brittle logic that breaks the moment a customer phrases something unexpectedly.

**The handoff logic can't get stuck in a loop, by construction.** Rather than patch loop-prevention
in with ad-hoc exclusion rules, the underlying scoring the coordinator uses was designed so a
specialist mathematically cannot reject the very message that just got routed to it. A genuine
edge case can still occur further down the fallback path, so a hard cap and human handoff exist as
a backstop — but the common case is loop-proof by design, not by a rule someone has to remember to
add.

**Premium is priced as a capability tier, not a volume tier.** A business sending a lot of messages
but not needing Premium's extra capabilities is deliberately better off staying on a lower tier
with the pay-as-you-go option turned on, at any volume — the numbers were checked to guarantee this
holds regardless of how much a business sends, not just up to some rough threshold. Premium earns
its price from what it unlocks, not from raw usage.

**Bring-your-own-key is a release valve, not a loophole.** A business that supplies its own AI
provider key pays meaningfully less, because watzbot is no longer carrying that AI cost on the
business's behalf. This was a deliberate choice to keep cost-sensitive, high-usage businesses on
the platform rather than pricing them out — not something to quietly patch away later.

**Never suddenly cut a business off.** Lower tiers include a set number of messages, but running
out doesn't have to mean a bot that goes silent mid-month — a business can choose predictable
capped billing or pay-as-you-go past the included amount, and either way gets a heads-up before
hitting the limit, not an unpleasant surprise.

## Trust & Compliance

**Disclose the unofficial WhatsApp connection, don't hide it.** watzbot's default connection method
isn't officially sanctioned by WhatsApp, and at one point there was a real question of whether to
obscure that fact specifically to smooth the path toward WhatsApp's official approval process for
the sanctioned option. That was considered and rejected: a business relationship built on hiding a
conflicting product line from the counterparty granting approval is a far bigger risk than any
approval friction honest disclosure might cause — official access, once granted, can be revoked
entirely if it later comes out that way. The unofficial method's real risk (possible number
suspension) is disclosed openly to every business before they turn it on, and disclosed just as
openly if it's ever raised during WhatsApp's own review process.

**A human is always reachable, no matter what the bot is doing.** Two separate paths exist for a
person to get involved — the bot escalating on its own, and a staff member pulling a conversation
over directly at any moment — because a customer should never be structurally trapped with a bot
that can't help them, regardless of what the bot currently believes about the conversation.

## How it's run

**Built lean on purpose, not as a placeholder.** Hosting and infrastructure choices were made
around the actual constraint — a single-person team, cost sensitivity over raw scalability — rather
than defaulting to whatever's conventional for a well-funded startup. That's expected to change as
the business does; it isn't a temporary shortcut waiting to be "done properly" later, it's the
right call for where the business actually is today.

**Multiple AI vendors, on purpose.** Relying on one AI vendor for every specialist would mean one
vendor's price increase, outage, or model retirement becomes watzbot's problem instantly, with no
alternative. Spreading specialists across vendors by what each is actually good at, with a
standing review process and an automatic fallback if a vendor pulls a model out from under a
business, was chosen over the simplicity of a single-vendor setup.
