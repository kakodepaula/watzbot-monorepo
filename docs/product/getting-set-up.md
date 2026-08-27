# Getting Set Up

## Three ways to build it

A business doesn't have to want the same amount of control over its bot team:

- **Guided.** Answer a couple of questions about the business — what kind it is, how it operates —
  and watzbot assembles a matching team automatically: the right specialists (see
  [The Agent Team](./agent-team.md)), already wired together, with a knowledge base wizard to load
  in the menu/catalog/service list and a tone wizard to set how the team sounds. No configuration
  screens, no agent-level settings exposed. This is the fastest path to a working bot.
- **Customized.** The same starting point, but every specialist can be rearranged, its triggers and
  tone tuned individually, and a business can define its own kinds of catalog items instead of
  using only the built-in ones. The tone/persona setup is replaced with a fully custom, business-
  authored voice instead of the guided wizard's presets.
- **Fully custom.** A ground-up builder for a business (or a developer working for one) that wants
  to design its own specialists and logic entirely from scratch. A custom-built specialist still
  plugs into the same coordinator as every template specialist, so from the customer's side it
  behaves exactly like a first-class member of the team — nothing about it reads as "bolted on."

## What kind of business, and how it operates

Two questions decide what a Guided-tier business gets: **what kind of business is it**, and **how
does it operate** (fully online, fully in-person, or a mix of both). Not every combination exists —
a clinic, for instance, isn't offered as online-only, since the nature of the business requires a
physical visit.

**Business types**: Restaurant, Retail Store, Beauty Services, Car Dealership, Real Estate,
Healthcare Clinic, Home Services.

One boundary worth calling out because it's less obvious than it looks: **what separates a
"Beauty Services" business from a "Healthcare Clinic"?** Not what the business calls itself — "spa"
and "clinic" are labels people use loosely and inconsistently. The actual line is whether a service
requires a licensed medical or aesthetic professional and a health consultation beforehand. Botox,
fillers, laser treatments, and body contouring land in Healthcare Clinic; facials, waxing, massage,
hair, and nails land in Beauty Services — even if the same storefront calls itself a "medspa" and
does a bit of both. A business doing both gets classified by whichever category fits it overall,
and watzbot's coordinator already sends each individual question to the right specialist regardless
(a Botox inquiry to the specialist that handles consultations, a basic facial booking to the
regular Scheduler) — no extra setup needed for a mixed business.

## What a business actually gets

A few examples of how the two questions above translate into an actual team:

| Business | Operates | Team |
|---|---|---|
| Pizza place, delivery only | Online-only | Attendant, Seller, Cashier, Dispatcher, Support |
| Restaurant, dine-in + delivery | Hybrid | Attendant, Seller, Scheduler, Cashier, Dispatcher, Support |
| Neighborhood restaurant, reservations only | In-person only | Attendant, Scheduler, Support |
| Boutique, walk-in only, no delivery | In-person only | Attendant, Seller, Support — orders here represent an in-person pickup: the customer pays and collects in store, and staff handle both steps manually |
| Hair & nail salon | In-person only | Attendant, Scheduler, Support |
| Medspa also selling skincare product | Hybrid | Attendant, Scheduler, Seller, Cashier, Dispatcher, Support |
| Car dealership | In-person / Hybrid | Attendant, Lead Qualifier, Scheduler, Support |
| Real estate agency | In-person / Hybrid | Attendant, Lead Qualifier, Scheduler |
| Home services (repairs, installations) | In-person only | Attendant, Lead Qualifier, Scheduler, Cashier, Support |

A business on the free plan gets a single Attendant regardless of any of this — a simple, working
FAQ bot with no team to assemble, meant as a real trial rather than a scaled-down team.

## Tone and voice

See [The Agent Team — Persona](./agent-team.md#persona) for how a business sets how its team sounds,
and how that setup changes on the more customizable tiers.
