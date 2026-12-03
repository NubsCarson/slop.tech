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
| Platform | Cloudflare API tokens, Railway token, container provider token, GitHub App private key, Stripe keys and webhook secret, OAuth client secrets, session signing keys, VAPID keys, Apple and Google platform keys | Worker secrets, each bound to the one Worker that needs it (Secrets Store is a beta capped at 100 secrets per account; see [cloudflare](./research/cloudflare.md) and [identity-billing-security](./research/identity-billing-security.md)) |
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

## What the research settled

Each row was an open question in the brief. The PRD carries the final
position; the track file carries the evidence.

| Question | Answer | Track |
|---|---|---|
| Where do tenant apps run? | Workers for Platforms, one Worker per app and environment, SQLite Durable Objects for data. About $3.29 a month for a small app at list price. | 1 |
| What is Railway for? | Postgres when asked for, Redis-protocol caches and long-running tenant services. Never the control plane's own data. | 2 |
| Which containers? | boat.dev first ($0.036 an hour for 4 vCPU and 8 GB, per second, snapshots, a desktop); Cloudflare Containers for small jobs. | 3 |
| How fast is a start? | A snapshot per project and lockfile, then the cache: seconds. Idle 10 minutes to sleep, 7 days to deletion, one warm spare per active project. | 3 |
| Can a subscription run in our cloud? | Claude: yes, the unmodified binary, the user signs in, under Anthropic's Commercial Terms. Codex: apply to Sign in with ChatGPT. Others: on the user's machine or by key until the vendor says yes. | 4, 5 |
| Can accounts rotate at a limit? | Not silently. Another vendor's agent, the same vendor by key or credits under a cap, or wait; a second account of the same vendor asks first. | 4, 5 |
| What does elizaOS/pool teach? | Its status page and meters. Not its design: it proxies pooled donor accounts and says itself that this breaks the terms. | 4 |
| How does one integration serve every agent? | A remote MCP server with OAuth, one agent skill, an AGENTS.md block and a CLI. | 5 |
| What do competitors leave open? | Any vendor's subscription, checked specs with a linked PRD, desktop builds, review links that do not expire, and prices in dollars. | 6 |
| Where do repositories live? | Cloudflare Artifacts, hidden, with a GitHub App mirror. Not a GitHub organization we would be reselling. | 7 |
| How are apps built for stores? | Capacitor for iOS and Android, Tauri for macOS and Windows, on rented Mac and Windows runners. Store accounts stay the user's: Apple's rules require it. | 7 |
| Login and payments? | Better Auth on Workers; Stripe for cards, our own ledger for the wallet so a cap can stop spending in real time. | 8 |
| What markup is fair? | 20% on what we operate: about 12% is left after card fees on a $25 top-up. 0% on the user's own inference. | 6, 8 |
| Trial and keys? | $5 for 30 days with no card. Percent keys discount our fee and markup, never provider cost; unlimited keys waive both and carry an allowance. | 8 |
| How do I message my agent? | The installed web app with push, Telegram, and email replies. Anything risky needs a passkey on an approval page. | 8 |

## Still to confirm before launch

- Written confirmation from boat.dev, Railway, Cloudflare, the Mac and
  Windows runner provider and Expo Simulators that this use of their
  platforms is within their terms, and a legal read of Apple's macOS licence
  on leased Macs.
- Anthropic's Commercial Terms accepted; an application to OpenAI's Sign in
  with ChatGPT programme; a written answer from Google, SpaceXSI and Meta on
  a subscription login inside a user's own cloud box; and from each vendor on
  metered inference sold on VibeCloud's own key.
- How to restore a SQLite Durable Object into a copy first. Its
  point-in-time recovery reaches any point in the last 30 days (cited in
  [cloudflare](./research/cloudflare.md)), but restores the object in place;
  the docs offer no restore into another object. Either replay an export
  into a new object or drop the copy step from the PRD's Hosting promise,
  before release 2 (the PRD's Risks table).
- Whether boat.dev exposes KVM (two tracks read its documentation
  differently), which decides where Android emulators run.
- Every figure marked UNVERIFIED in a track file, before it reaches the
  pricing page.
- An adviser's view on prepaid balances as stored value, and on sales tax.

## Method

- Eight agents run the tracks in parallel, reading official pricing, docs and
  terms pages, and cite each figure with the date read.
- Terms questions (tracks 4 and 5) quote the governing sentence and classify
  each design as allowed, grey or prohibited. A grey design ships only once
  the vendor confirms it in writing (the PRD's Vendor terms rule); a
  prohibited one does not ship.
- The findings are folded into the PRD's architecture, pricing and risk
  sections, and into the specs' constants (timeouts, caps, markup).
- Pages were read through a summarizing fetcher. Re-read any clause or price
  at its source before relying on it legally or printing it.
