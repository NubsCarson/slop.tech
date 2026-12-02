# VibeCloud research plan

What has to be known before VibeCloud can be specified, priced and built, who
finds it out, and what we assume until the answer is in. Findings land in
[`research/`](./research/), one file per track, each opening with its
decisions. The product they feed is the [PRD](./prd.md).

Verified on 2026-12-02 unless a line says otherwise. A number no official page
confirmed is marked UNVERIFIED in its track file and never reaches the pricing
page.

## The product in one paragraph

VibeCloud is the hosted platform for [vibestack](https://github.com/lalalune/vibestack).
A person describes an app to the coding agent they already pay for (Claude,
Codex, Antigravity, Grok Build, Muse) or to VibeCloud's web GUI, and VibeCloud
supplies everything between the prompt and a running product: the repository,
the PRD and its specs, a reviewable prototype, containers for an agent swarm,
a shared artifact cache, CI, web/desktop/mobile builds, hosting for frontend,
backend, database and cache, and one bill that shows what each piece cost.
The user never opens GitHub, Cloudflare, Railway, boat.dev or a CI dashboard.

## Tracks

| # | Track | Questions it answers | File |
|---|---|---|---|
| 1 | Cloudflare platform | Price, limits and fit of Workers, Static Assets, Workers for Platforms, Durable Objects, D1, KV, R2, Queues, Workflows, Containers, Sandbox SDK, Artifacts, Browser Rendering, Secrets Store, custom hostnames. What a small and a heavy tenant app cost. What Cloudflare cannot do. | [cloudflare](./research/cloudflare.md) |
| 2 | Railway and the data layer | Railway rates, API, reseller terms, per-project cost attribution. When a tenant gets Postgres instead of SQLite Durable Objects, and where. What else belongs on Railway. | [railway-data](./research/railway-data.md) |
| 3 | Containers and cache | boat.dev versus Cloudflare Containers, E2B, Daytona, Modal, Fly and others: price per vCPU-hour, cold and warm start, snapshots, KVM, reseller terms. Warm-pool sizing, idle timeouts, garbage collection. The R2 cache key scheme and its isolation rules. | [containers-cache](./research/containers-cache.md) |
| 4 | Claude and elizaOS/pool | Plans, 5-hour and weekly limits, how usage is read. What Anthropic's terms allow for subscription credentials in a hosted service, multiple accounts and rotation. What pool does and which parts carry risk. | [claude-and-pool](./research/claude-and-pool.md) |
| 5 | Codex, Antigravity, Grok Build, Muse | The same questions for every other harness, plus the integration surface of each (remote MCP, plugins, skills, hooks) and the standards that let one package serve them all. | [agents-other-vendors](./research/agents-other-vendors.md) |
| 6 | Competitors | Lovable, Bolt, v0, Replit, Cursor cloud agents, Claude Code on the web, Codex cloud: pricing models, what is bundled, UX worth borrowing, weaknesses, and what an app really costs to build and run there. | [competitors](./research/competitors.md) |
| 7 | Builds, CI and repositories | Repo hosting behind the curtain. CI compute. macOS, Windows, iOS and Android build, signing and store delivery. Simulator, emulator and device-farm testing. Browser use and computer use. What the user must still supply. | [builds-ci-repos](./research/builds-ci-repos.md) |
| 8 | Identity, billing, security | Login, organizations and roles. Stripe fees, metering, credit wallet, trial, deal keys. Mobile messaging channels. Secrets, audit, compliance, legal documents. Unit economics at each markup. | [identity-billing-security](./research/identity-billing-security.md) |

## Services to price

Every service below gets a row in a track file: unit, list price, free
allowance, hard limit, source URL, date.

| Layer | Candidates | Track |
|---|---|---|
| Edge compute and static hosting | Cloudflare Workers, Static Assets, Workers for Platforms | 1 |
| Tenant state | SQLite Durable Objects, D1, KV, Hyperdrive | 1 |
| Object storage and cache | R2 | 1, 3 |
| Async work | Queues, Workflows, Cron Triggers | 1 |
| Relational database | Railway Postgres, Neon, PlanetScale | 2 |
| Cache and long-running services | Railway (Valkey, containers), Cloudflare Containers | 2 |
| Agent and CI containers | boat.dev, Cloudflare Containers and Sandbox SDK, E2B, Daytona, Modal, Fly | 3 |
| Browser and desktop automation | Cloudflare Browser Rendering, Playwright in containers, desktop sandboxes | 3, 7 |
| Repositories | GitHub App, Cloudflare Artifacts, Forgejo | 7 |
| Apple builds | Hosted macOS runners, Mac minis by the hour | 7 |
| Android and Windows builds | Linux containers with KVM, device farms, signing services | 7 |
| Identity | Better Auth, WorkOS, Clerk | 8 |
| Payments and metering | Stripe Billing, meters and credit grants; own ledger | 8 |
| Messaging | Web push, Telegram, email, SMS | 8 |
| Custom domains | Cloudflare for SaaS | 1, 8 |
| Agent inference | The user's own subscriptions; vendor APIs as the metered fallback | 4, 5 |

## Secrets to inventory

Each track lists the credentials it introduces. They fall in three classes,
and the class decides where a secret may live.

| Class | Examples | Lives in |
|---|---|---|
| Platform | Cloudflare API tokens, Railway token, container provider token, GitHub App private key, Stripe keys and webhook secret, OAuth client secrets, session signing keys, VAPID keys, Apple and Google platform keys | Cloudflare Secrets Store, bound to the one Worker that needs it |
| Tenant | App environment variables, deploy hooks, custom-domain tokens, store signing keys, App Store Connect and Play API keys | Envelope-encrypted per organization; decrypted only inside the run that needs it |
| Personal | Agent subscription logins | Never read by the control plane. Kept inside the harness's own credential store, on the user's machine or in that user's own container volume |

## Costs to compute

1. **Unit costs**: every metered thing VibeCloud resells, at list price.
2. **A build**: tokens are the user's subscription, so the cost is container
   seconds, cache reads and CI minutes for a typical feature and a typical MVP.
3. **A running app**: a small app and a busy app per month, itemized.
4. **Fixed pass-through**: what keeps costing money while nobody uses the app
   (a database, a reserved container, a custom hostname, a store account).
5. **The platform's own cost per active user**, to set the trial size and the
   markup.
6. **Payment friction**: card fees on small top-ups, which set the minimum
   top-up.

The pricing page shows 1, 3 and 4 as they are, with the markup as its own
line. The "average app" figure comes from 2 and 3.

## Requirements the brief leaves open, and what we assume

Each assumption stands until a track overturns it. The PRD records the final
position.

| Gap | Assumption |
|---|---|
| Tenancy | Person → organization → project → environment (preview per chat, production). Billing, members and secrets belong to the organization. |
| Roles | Owner, admin, developer, billing, and a client reviewer who needs no account: a link, a name and optionally an email. |
| Repo hosting | A managed repository the user never sees, on infrastructure VibeCloud controls, with one-click mirror to the user's own GitHub. No lock-in: `git clone` always works. |
| Where harnesses run | The official binary only, signed in by its owner through the vendor's own flow, on the owner's machine or in a container that belongs to that one user. No token extraction, no API proxy, no shared seat. |
| Multiple accounts | A user may register several accounts they are entitled to (personal and work). Switching follows what each vendor permits; where a vendor forbids rotation to pass a limit, VibeCloud queues the work or offers metered API inference instead of switching. |
| "Keep warm" | Warm containers, a restored cache and a signed-in harness. Never synthetic traffic to hold a rate-limit window. |
| No subscription | Metered inference through vendor APIs, at cost plus the same markup as everything else. |
| Database default | SQLite Durable Objects, as vibestack ships. Postgres on Railway when the spec or the user asks for it. |
| Native shells | PWA by default; Capacitor for iOS and Android; Tauri for macOS and Windows. Store accounts are the user's own. |
| Trial | Prepaid-style credit grant, no card, with abuse controls; hard stop at zero. |
| Pricing | Usage at provider cost plus one flat percentage, shown on every line. Continuous fees passed through at cost plus the same percentage. No credit obfuscation: dollars. |
| Deal keys | Two kinds: unlimited keys that waive the markup and platform fee and carry a usage allowance, and percent-off keys. Issued by staff, scoped, capped, revocable, audited. |
| Spend safety | Per-organization and per-project monthly caps, alerts at 50, 80 and 100 percent, and a hard stop that pauses builds before it pauses production. |
| Agent permissions | Reversible work proceeds; deploys to production, spend above a threshold, store submissions and deletions wait for a person, who can answer from a phone. |
| Mobile | An installable PWA with web push first; Telegram second. No native companion app in v1. |
| Cleanup | Everything provisioned has an owner, a last-used time and a time to live; a sweeper hibernates, then deletes, and says what it reclaimed. |
| Leaving | Export of repository, specs, data and an `alchemy.run.ts` that deploys to the user's own Cloudflare account. |
| Compliance | Terms, privacy, acceptable use, DPA and a subprocessor list at launch; SOC 2 after. |

## Method

- Eight agents run the tracks in parallel, reading official pricing, docs and
  terms pages, and cite each figure with the date read.
- Terms questions (tracks 4 and 5) quote the governing sentence and classify
  each design as allowed, grey or prohibited. A grey design ships only behind
  the user's own informed choice; a prohibited one does not ship.
- The findings are folded into the PRD's architecture, pricing and risk
  sections, and into the specs' constants (timeouts, caps, markup).
