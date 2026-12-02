# VibeCloud PRD

VibeCloud is the hosted platform for [vibestack](https://github.com/lalalune/vibestack).
You describe an app to the coding agent you already pay for, or to VibeCloud
in a browser, and VibeCloud supplies everything between the prompt and a
running product. You never open GitHub, Cloudflare, Railway, boat.dev, a CI
dashboard or a signing portal.

Each requirement area below links to the spec that states its rules, and each
spec links back here. The evidence behind every number is in the
[research](./research.md). The [prototype](../../prototype/index.html) shows
every screen named in this document.

## Problem

A coding agent can write an app in an afternoon. Shipping it still takes a
repository, a remote cache, CI, a sandbox per agent, a host for the frontend
and the backend, a database, signing certificates, store accounts and five
bills. Every one of those is a vendor console the builder has to learn, and a
place where an idle resource keeps charging.

App builders such as Lovable and Bolt hide that work, but they lock the model,
meter in private credits, and stop at the web. Agent clouds such as Claude Code
on the web and Codex cloud run one vendor's agent and host nothing.

## Goals

1. From a prompt to a deployed, checked app with no vendor console.
2. Any agent: Claude, Codex, Antigravity, Grok Build and Muse, on the user's
   own subscription, through the vendor's own harness.
3. Every change specified, simulated and proved before it ships, as vibestack
   already does, with a PRD a client can read.
4. Parallel by default: a goal becomes a swarm, each worker in its own
   container, and the user can see every agent and command that is running.
5. Web, installable web app, iOS, Android, macOS and Windows from one project.
6. One bill in dollars that shows what each provider charged and what
   VibeCloud added.
7. Nothing left running: every resource has an owner, a last use and an end.

## Not goals

- Reselling model access. Inference is the user's own subscription or key.
- Proxying, pooling or sharing subscription accounts, as
  [elizaOS/pool](./research/claude-and-pool.md) does. Its own join page says it
  breaks the vendor's terms.
- A general cloud. VibeCloud hosts vibestack apps, not arbitrary workloads.
- Owning the user's store identity. Apple and Google accounts stay theirs.

## People

| Who | Wants | Uses |
|---|---|---|
| **Builder** | To ship without operating anything | Their agent, the chat, the PRD |
| **Owner** | To know what is running and what it costs, and to cap it | Usage, Team, approvals |
| **Client** | To see the thing and say what is wrong, with no account | The review link |
| **Staff** | To issue keys, watch margins and catch abuse | The staff console |

## Principles

1. **The infrastructure is invisible.** A user names what they want (a preview,
   a database, an iOS build); VibeCloud chooses and operates the provider.
2. **Real harnesses only.** The vendor's unmodified binary, signed in by its
   owner through the vendor's own flow. VibeCloud never reads a subscription
   login.
3. **Dollars, itemized.** Provider price and markup are separate columns on
   every line. No credits.
4. **The spec is the source.** The PRD says why, stories say what, Quint says
   exactly. A change that breaks a rule does not ship.
5. **Everything ends.** Provisioned things hibernate, expire and are deleted on
   a schedule the user can read.
6. **Leaving is one click.** `git clone` always works, and an export deploys
   to the user's own Cloudflare account.

## Product map

```mermaid
flowchart LR
  subgraph You
    A[Your agent<br/>Claude · Codex · Antigravity · Grok · Muse]
    W[VibeCloud in the browser]
    P[Your phone]
  end
  subgraph Project
    C[Chat<br/>one per project] --> T[Threads<br/>one per piece of work]
    D[PRD] <--> S[Stories and specs]
    R[Prototype review]
  end
  subgraph Hidden
    G[Repository]
    K[Containers + cache]
    I[Checks]
    H[Hosting<br/>frontend · backend · database · cache]
    B[App builds<br/>iOS · Android · macOS · Windows]
  end
  A -- connector --> C
  W --> C
  P -- answers and approvals --> C
  T --> K --> I --> H
  I --> B
  T --> G
  S --> I
  R --> T
```

A project has six places, always in this order, and a seventh that is always
in view:

| Place | Shows | Prototype |
|---|---|---|
| Chat | The conversation, its threads, and what is running | `#chat` |
| PRD | This kind of document, linked to stories | `#prd` |
| Specs | Stories, rules, Quint, and whether each is proved | `#specs` |
| Design | The prototype, its versions, and client comments | `#design`, `#review` |
| Runs | Checks, and sessions on devices and browsers | `#runs` |
| Ship | Hosting, and app builds for each store | `#ship` |
| Meter | This month's spend against the cap, and what is running now | every screen |

Behind them, for anyone who looks: `#containers`, `#cache`, `#repo`. Across
projects: `#agents`, `#usage`, `#team`, `#prefs`. Outside the app: `#home`,
`#pricing`, `#signin`, `#connect`, `#start`. For staff: `#admin`.

## Journeys

Each is walked in the prototype and covered by the stories named.

| # | Journey | Steps | Stories |
|---|---|---|---|
| 1 | **First app from my agent** | Run one command in Claude Code → sign in by device code → say what to build → the agent calls VibeCloud to create the project, PRD and first spec → preview link in the terminal | [Connect](#connect-your-agent), [Projects](#projects-and-repositories) |
| 2 | **First app in the browser** | Type a prompt on the home page → sign up, the prompt is kept → pick how the agent thinks → watch the plan become threads → preview | [Chat](#chat), [Agents](#agents-and-subscriptions) |
| 3 | **Start local, continue in the cloud** | Close the laptop mid-task → the thread offers "Continue in the cloud" → work moves as a branch and a note → resume from the browser or phone | [Handoff](#start-local-continue-in-the-cloud) |
| 4 | **Client review** | Share the prototype → the client opens the link, types a name, pins a comment → the builder sends the thread to an agent → the client sees the next version and approves | [Review](#prototype-and-client-review) |
| 5 | **A limit hits** | The 5-hour window fills → the next thread opens on another vendor's agent, or on API credits under a cap, or waits for the reset; a second account of the same vendor asks first | [Agents](#agents-and-subscriptions) |
| 6 | **Ship to the stores** | Add iOS → follow the checklist for the Apple account → build, test in a simulator, upload to TestFlight → approve the submission | [App builds](#app-builds-and-stores) |
| 7 | **Out and about** | A push arrives: "Deploy the daily report to production?" → open, Face ID, approve → reply to a question in Telegram | [Messaging](#messaging-and-approvals) |
| 8 | **The bill** | Open Usage → see each provider line and the markup → set a cap → builds pause at the cap, production stays up | [Billing](#billing) |
| 9 | **A key** | Paste a deal key at sign-up or in Usage → the plan fee and markup change on the next line | [Deal keys](#deal-keys) |
| 10 | **Leaving** | Mirror to GitHub, or export → deploy to my own Cloudflare account → delete the project | [Projects](#projects-and-repositories) |

## Requirements

### Projects and repositories

Spec: [projects](../projects/). Prototype: `#projects`, `#repo`.

- Creating a project needs a name or a prompt and nothing else. The
  repository, cache namespace, preview environment and first container are
  provisioned without a question.
- The repository is managed and hidden. Every thread works on its own branch.
  A change is reviewed in VibeCloud: files, diff, checks, preview, merge.
- `git clone` works for every member at any time. A project can mirror to the
  user's own GitHub through a GitHub App; then pull requests there are the
  review surface and VibeCloud reports as a check.
- Export produces the repository, the data, and an `alchemy.run.ts` that
  deploys to the user's own Cloudflare account.
- Deleting a project stops everything it runs at once, keeps its data for 30
  days, then deletes it. Restoring within 30 days brings it back whole.

Stories: [Start a project from a prompt](../projects/index.md),
[Keep my work mine](../projects/index.md).

### Chat

Spec: [chat](../chat/). Prototype: `#chat`.

- One chat per project. It is the coordinator: it plans, starts a thread for
  each piece of work, and reports. A thread is a chat of its own that the
  project chat manages; the user can open and steer any of them.
- Threads are grouped by state: **Working**, **Waiting on you**, **Ready for
  review**, **Done**. A thread waits only for a question it cannot answer or
  an approval it may not give itself.
- **What is running** is one tap from every project screen: each agent, the
  sub-agents it started, and each command, with where it runs, how long, and
  what it has cost. Any of them can be stopped.
- The composer has **Plan** and **Build**. `/goal` sets a goal the chat works
  until done; `/swarm` is always on and needs no command.
- A thread ready for review shows its summary, diff size, checks and preview.
  Merging it is the user's call unless the project allows auto-merge of
  changes whose checks pass.

Stories: [Talk to one chat per project](../chat/index.md),
[See what is running](../chat/index.md),
[Decide what waits on me](../chat/index.md).

### Goals and swarm

Spec: [swarm](../swarm/). Prototype: `#chat`.

- A goal is split into tasks with dependencies. Every task whose dependencies
  are done starts at once, up to the project's parallel limit (default 8).
- Each task gets its own thread, branch and container. Two tasks never write
  the same branch.
- A goal is done only when every task is merged or dropped by the user and
  the checks pass on the result. A failed task is retried once, then waits on
  the user.
- Stopping a goal stops its tasks and keeps their branches.

Stories: [Give a goal and let it run](../swarm/index.md),
[Work in parallel, always](../swarm/index.md).

### PRD and specs

Spec: [prd](../prd/). Prototype: `#prd`, `#specs`.

- The PRD is edited in place. Each section links to the stories that
  implement it, and each story links back.
- A link is **in step** when both ends were reconciled together. Editing the
  PRD marks the link **PRD ahead**; a spec change marks it **spec ahead**.
  Either is cleared by an agent or a person bringing the other side up to
  date, never by dismissing it.
- A section with no story says so, and offers "Write the story".
- Removing a story removes its links; removing a section leaves its stories
  marked as having no reason.
- Specs show each story, its rules, the Quint behind a rule on demand, and
  one state per rule: proved, simulated, failing, or not yet checked.

Stories: [Edit the PRD and keep the specs in step](../prd/index.md),
[Follow a link both ways](../prd/index.md).

### Prototype and client review

Spec: [review](../review/). Prototype: `#design`, `#review`.

- Every project has a clickable prototype, versioned. Agents publish a new
  version; nothing overwrites an old one.
- A share link opens the newest version to anyone who has it. The reviewer
  gives a name, no account. The link has no expiry unless the owner sets one,
  and can be turned off.
- A reviewer pins a comment to a spot, replies, and gives a verdict on a
  version: approved, or changes wanted.
- The builder sends a comment to an agent as a thread. When that thread
  merges and a new version is published, the comment is resolved and the
  reviewer is told.
- A version is approved when every reviewer who gave a verdict approved it
  and no comment on it is open.

Stories: [Share a prototype with a client](../review/index.md),
[Comment and approve as a client](../review/index.md).

### Containers

Spec: [containers](../containers/). Prototype: `#containers`.

- Work gets a container without anyone asking for one. It starts from a
  snapshot of the project with dependencies and caches in place: seconds, not
  an install.
- A container is billed by the second while awake. Idle time is billed for at
  most the idle limit (default 10 minutes), then it sleeps for free. A
  sleeping container is deleted after 7 days.
- One warm spare per active project, so the next thread starts at once.
- The sweeper never interrupts a run.

| Default | Value |
|---|---|
| Size | 4 vCPU, 8 GB; 8 vCPU, 16 GB for builds |
| Idle limit | 10 minutes |
| Kept asleep | 7 days |
| Warm spares | 1 per active project |
| Parallel limit | 8 per project |

Stories: [Start working in seconds](../containers/index.md),
[Pay only for seconds that work](../containers/index.md),
[Clean up after me](../containers/index.md).

### Cache

Spec: [cache](../cache/). Prototype: `#cache`.

- Everything generated is cached once and restored everywhere: installed
  packages, the package store, build outputs, Quint and Dafny results,
  browsers and mobile toolchains. Containers, checks and the user's own
  machine share it.
- An entry is addressed by the hash of what produced it. An entry whose
  content does not match its hash is refused.
- A project's cache is its own. Only public packages and toolchains fetched
  by VibeCloud itself are shared between organizations.
- Only a trusted run (a check on a merged change) may write proof and model
  results that other runs trust.
- Unused entries expire: 14 days for build outputs and installed packages,
  30 days for the rest. An organization holds at most 20 GB; the least
  recently used goes first.

Stories: [Never install twice](../cache/index.md),
[Keep my cache mine](../cache/index.md),
[Forget what nobody uses](../cache/index.md).

### Checks

Spec: [checks](../checks/). Prototype: `#runs`.

- Every push to a thread's branch is checked: restore, generate, model,
  simulate, replay, types, proofs, tests, page exploration, preview deploy.
- A stage runs only when every stage before it passed. A run passes only when
  every stage passed.
- A new push to the same branch cancels the run before it. A stage whose
  inputs have not changed is reused from the cache and costs nothing.
- A failing run opens in its thread with the trace or the failing rule, and
  the agent starts on it.

Stories: [Check every change](../checks/index.md),
[Stop paying for stale runs](../checks/index.md).

### Hosting

Spec: [hosting](../hosting/). Prototype: `#ship`.

- An app has a frontend, a backend, a database and a cache without the user
  choosing a product for any of them. The database is SQLite by default;
  Postgres is provisioned when the spec or the user asks for it.
- Every thread has a preview at its own address. A preview expires 7 days
  after its last deploy.
- Production takes only a version whose checks passed, and only with an
  approval from someone allowed to give it.
- Any earlier production version can be restored in one step. The database is
  never rolled back by a code rollback.
- Custom domains: type the name, add one DNS record, the certificate renews
  itself.
- Secrets are set by name, never shown again, and reach only the environment
  they were set for.
- Logs, requests, errors and cost per resource are on the same page.

Stories: [Preview every change](../hosting/index.md),
[Ship to production safely](../hosting/index.md),
[Take it back](../hosting/index.md).

### App builds and stores

Spec: [builds](../builds/). Prototype: `#ship`, `#runs`.

| Target | Shell | Built on | The user supplies |
|---|---|---|---|
| Web | none | Linux container | nothing |
| Installable web app | manifest and service worker | same build | nothing |
| iOS | Capacitor | Mac runner | Apple Developer membership, first app record |
| Android | Capacitor | Linux container | Play Console account, first app record |
| macOS | Tauri | Mac runner | Developer ID certificate |
| Windows | Tauri | Windows runner | a signing identity, or ship unsigned |

- Adding a target shows a checklist of what only the user can do, each item
  with the one link that does it. A store build cannot start until its
  checklist is complete.
- Signing keys are generated or uploaded once, encrypted for the
  organization, and released only to the build step that signs.
- A build is uploaded to a test track on success. Submitting for store review
  needs the user's approval every time.
- Agents test on devices they do not own: an iOS Simulator, an Android
  emulator, a browser, a desktop. A session is recorded, billed by the
  second, and ends when its run ends or after 10 idle minutes.

Stories: [Build for every screen](../builds/index.md),
[Reach the store](../builds/index.md),
[Try it on a device I don't own](../builds/index.md).

### Agents and subscriptions

Spec: [agents](../agents/). Prototype: `#agents`.

An agent thinks in one of three ways. Which are offered depends on what each
vendor permits, recorded in [Vendor terms](#vendor-terms).

| Way | Where the harness runs | Who is billed for inference | VibeCloud markup |
|---|---|---|---|
| **My machine** | The vendor's app or CLI on a computer the user paired | The user's subscription | 0% |
| **My cloud box** | The vendor's unmodified binary in a container that belongs to one user, who signed in there through the vendor's own flow | The user's subscription | 0% on inference; the box is a container |
| **A key** | A cloud container | The user's own API key, or VibeCloud's at list price | 0% for the user's key; the flat markup for VibeCloud's |

- An account belongs to exactly one person and is never used for another
  member's work.
- VibeCloud never holds a subscription login. On the user's machine it stays
  in the harness; in a cloud box it stays in that user's encrypted volume and
  is deleted with the box.
- Each account shows the vendor's own limits: how much of each window is used
  and when it resets, read from what the official harness reports. Where a
  vendor reports nothing, the page links to the vendor's usage page.
- A person may add several accounts of one vendor that are theirs, such as a
  personal plan and a work seat, and choose one per project.
- **When a limit hits**, new work follows the order the user set:
  1. another vendor's agent that has room;
  2. the same vendor through an API key or plan credits, up to a cap;
  3. wait for the reset, which the thread shows as a countdown.

  Moving to a second account of the same vendor always asks first. VibeCloud
  never rotates accounts silently.
- A running thread is never moved mid-turn. The switch applies to the next
  turn, and the thread says which agent is now working and why.
- **Warm** means a container that is awake, a restored cache and a signed-in
  harness. VibeCloud never sends a prompt to hold or start a limit window.

Stories: [Bring my own subscriptions](../agents/index.md),
[See my limits](../agents/index.md),
[Keep working when a limit hits](../agents/index.md).

### Connect your agent

Spec: [handoff](../handoff/). Prototype: `#connect`, `#start`.

One package serves every agent: a remote MCP server with OAuth, an agent
skill, an `AGENTS.md` block and the `vibecloud` CLI that writes each agent's
configuration.

| Agent | Install |
|---|---|
| Claude Code, Claude Desktop | Add the VibeCloud plugin, or the connector in settings |
| Codex CLI, ChatGPT | `vibecloud connect codex`, or add the app in ChatGPT |
| Antigravity | `vibecloud connect antigravity` |
| Grok Build | `vibecloud connect grok` |
| Muse | `vibecloud connect muse` |

- Sign-in from a terminal is a device code: a short code, a link, done.
- From the agent, the user can do everything the browser can: create a
  project, edit the PRD, run checks, preview, deploy, read usage.
- Heavy commands the agent runs (`pnpm install`, `pnpm check`, builds, tests,
  dev servers) run in the project's container, as `vibestack-remote` does
  today, so a laptop is never the limit.

### Start local, continue in the cloud

Spec: [handoff](../handoff/). Prototype: `#chat`, `#connect`.

- A thread has exactly one driver at a time: a harness on a paired machine,
  or a harness in the cloud.
- Handing off moves the work: the branch, the uncommitted changes and a note
  of what was being done. It never moves a login or a vendor session.
- Where a vendor has its own handoff to its own cloud, VibeCloud starts that.
- The thread's history is one history, whoever drove it.

Stories: [Connect the agent I already use](../handoff/index.md),
[Start on my machine, continue in the browser](../handoff/index.md).

### Messaging and approvals

Spec: [approvals](../approvals/). Prototype: `#prefs`, the phone view in `#chat`.

- Channels: the installed web app with push, a Telegram bot, and email
  replies. A channel is paired once from a signed-in session.
- From any channel the user can read status, answer a question, start a
  thread and stop one.
- What needs approval is the user's setting. By default: production deploys,
  store submissions, deletions, secret changes, and any spend above $5.
- A risky approval is never given by a text reply. It opens an approval page
  that asks for a passkey.
- An approval is for one action. It expires after 24 hours, and once given or
  refused it cannot be used again.
- During quiet hours only what the user marked urgent is sent; the rest
  arrives together when they end.

Stories: [Answer from anywhere](../approvals/index.md),
[Step up for anything risky](../approvals/index.md).

### Identity and teams

Spec: [identity](../identity/). Prototype: `#signin`, `#team`.

- Sign in with a passkey, GitHub, Google, Apple or an emailed link.
- Everything belongs to an organization: projects, secrets, the wallet. A
  person can belong to several.

| Role | May |
|---|---|
| Owner | Everything, including deleting the organization |
| Admin | Members, secrets, domains, production approvals |
| Developer | Build, preview, request production |
| Billing | Usage, cards, invoices, caps |
| Reviewer | Comment on a shared prototype; no account |

- An organization always has an owner. The last owner cannot leave or be
  demoted.
- Removing a member ends their sessions, their containers and their cloud
  boxes at once.

Stories: [Work as a team](../identity/index.md),
[Remove someone completely](../identity/index.md).

### Billing

Spec: [billing](../billing/). Prototype: `#usage`, `#pricing`.

- **Usage** is what the provider charged at list price plus one flat markup
  of 20%. Each line shows both. Inference on the user's own subscription or
  key is shown at what the vendor reports and charged nothing.
- **Plan**: Builder is $15 per builder per month and includes $5 of usage.
  Reviewers are free.
- **Wallet**: prepaid dollars. Top up from $10; automatic top-up of $25 when
  the balance falls under $5, if the user turns it on.
- **Trial**: $5 of usage for 30 days, no card. It stops at zero or at day 30.
- **Fixed fees** that run whether or not anyone uses the app (a Postgres
  database, a custom domain) are listed apart, before they start.
- **Caps**: per organization and per project, monthly. Alerts at 50%, 80% and
  100%. At the cap, builds and previews pause; production stays up until the
  wallet is empty and for 72 hours after, with a warning each day.
- A charge is never larger than the usage it is for, and the balance shown is
  the balance: every line can be traced to a meter reading.

Stories: [Know what everything costs](../billing/index.md),
[Never be surprised by a bill](../billing/index.md),
[Try before paying](../billing/index.md).

### Deal keys

Spec: [keys](../keys/). Prototype: `#usage`, `#admin`.

- A **percent key** takes a percentage off the plan fee and off the markup.
  It never discounts what the provider charged.
- An **unlimited key** waives the plan fee and the markup, and carries a
  monthly usage allowance paid by VibeCloud. Past the allowance, usage is
  charged at provider price.
- A key has a label, a number of uses, an end date and a state. An
  organization holds at most one key at a time.
- Staff issue and revoke keys. Revoking takes effect on the next charge and
  never reaches back.

Stories: [Redeem a key](../keys/index.md),
[Issue and revoke keys](../keys/index.md).

### Cleanup

Everything VibeCloud provisions carries an owner, a last use and an end.

| Thing | Sleeps | Deleted | Rule |
|---|---|---|---|
| Container | 10 idle minutes | 7 days asleep | [containers](../containers/) |
| Device or browser session | 10 idle minutes | at once | [builds](../builds/) |
| Preview | never | 7 days after its last deploy | [hosting](../hosting/) |
| Cache entry | never | 14 or 30 days unused, or over 20 GB | [cache](../cache/) |
| Cloud box login | with its box | with its box, or when the member leaves | [agents](../agents/), [identity](../identity/) |
| Deleted project | at once | 30 days | [projects](../projects/) |

A daily sweep also looks for anything at a provider that no record owns, stops
it, and reports it to staff. The user sees what the sweeper did and what it
saved in `#containers`.

### Staff console

Prototype: `#admin`.

Issue and revoke keys; see each organization's revenue against provider cost;
see what the sweeper found; suspend an organization. Rules: [keys](../keys/).

## Architecture

Cloudflare for everything it can do; Railway for what it cannot.

| Need | Runs on | Why |
|---|---|---|
| Control plane API, web app, connector (MCP) | Cloudflare Workers, Static Assets | vibestack's own target |
| State per project, thread, container, wallet | SQLite Durable Objects | One writer per thing, no idle cost |
| Platform records and the usage journal | Cloudflare D1, Queues, Analytics Engine | Billing must survive any other provider's outage |
| Orchestration (checks, builds, sweeps) | Cloudflare Workflows, Queues, Cron | Durable steps with retries |
| Repositories | Cloudflare Artifacts; GitHub App for mirrors | Git without a GitHub organization we would be reselling |
| Cache, files, build artifacts, update feeds | Cloudflare R2 behind a signing gateway | $0.015 per GB-month, free egress |
| Tenant apps | Workers for Platforms, one Worker per app and environment | Isolation and per-tenant limits |
| Tenant database | SQLite Durable Objects; Postgres on Railway through Hyperdrive when asked for | Zero idle cost by default |
| Tenant cache | Cloudflare KV and Durable Objects | No Redis to run |
| Custom domains | Cloudflare for SaaS | $0.10 per hostname |
| Agent, check and build containers | boat.dev; Cloudflare Containers for small jobs | $0.036 per hour for 4 vCPU and 8 GB, per second, snapshots, a desktop |
| Mac builds and iOS Simulator | Rented Mac runners, later our own | Apple requires Apple hardware |
| Windows builds | Rented Windows runners | Installers and signing |
| Long-running tenant services, Postgres, Redis protocol | Railway | What Cloudflare cannot host |
| Sign-in | Better Auth on Workers | Organizations, passkeys, device code, OAuth server for MCP |
| Payments | Stripe Checkout and off-session charges; our own ledger | A real-time wallet with a hard stop |
| Messages | Web push, Telegram Bot API, Cloudflare Email | No per-message fees |

```mermaid
flowchart TB
  subgraph Edge[Cloudflare]
    API[Control plane Worker] --- DO[(Durable Objects<br/>project · thread · container · wallet)]
    API --- Q[Queues + Workflows]
    API --- R2[(R2 cache and files)]
    API --- GIT[(Artifacts repositories)]
    DISP[Dispatch Worker] --> APP[Tenant Workers + SQLite]
  end
  Q --> BOAT[boat.dev containers]
  Q --> MAC[Mac and Windows runners]
  APP -. when asked .-> RW[(Railway Postgres)]
  BOAT --> R2
  BOAT --> GIT
  BRIDGE[Harness on your machine] -- MCP --> API
  BOX[Harness in your cloud box] -- MCP --> API
  API --> STRIPE[Stripe]
```

Tenancy: organization → project → environment. Every provider resource is
tagged with all three. A container holds no provider credential; it receives a
token scoped to one project that expires with its run, and reaches third
parties through an outbound proxy that adds credentials outside the box.

## Pricing

What the pricing page says, in this order.

1. **You bring the agent.** Your subscription or key pays for thinking. We add
   nothing to it.
2. **We charge what the provider charges, plus 20%.** Every line shows both.
3. **$15 per builder per month**, with $5 of usage in it.
4. **Try it with $5, no card.**

| What | Unit | Provider | You pay |
|---|---|---|---|
| Container, 4 vCPU and 8 GB | hour | $0.036 | $0.0432 |
| Container, 8 vCPU and 16 GB | hour | $0.072 | $0.0864 |
| Mac runner | minute | $0.08 | $0.096 |
| Simulator or emulator session | minute | $0.10 | $0.12 |
| Cache and files | GB-month | $0.015 | $0.018 |
| Repository | GB-month | $0.50 | $0.60 |
| Requests | million | $0.30 | $0.36 |
| Compute | million CPU ms | $0.02 | $0.024 |
| Database writes | million rows | $1.00 | $1.20 |
| Database storage | GB-month | $0.20 | $0.24 |
| Postgres, 0.5 vCPU and 1 GB | month | $20.00 | $24.00 |
| Custom domain | month | $0.10 | $0.12 |
| Inference, your subscription or key | | yours | $0 |
| Inference, metered | vendor list price | list | list + 20% |

**An average app.** Building a first version: about 60 container hours across
a swarm, 40 checks, 20 Mac minutes and 5 GB of cache, about **$5**. Running
it: one million requests a month with a 1 GB database and 10 GB of files,
about **$4 a month**. With the plan, a solo builder pays about **$19 in the
first month and $15 to $19 after**, plus the agent subscription they already
have. The page has a calculator with these as its starting values, and shows
the same app at a heavy 50 million requests: about $155 a month.

Why 20%: card fees take about 4% of a $25 top-up, and published markups run
from 5.5% (OpenRouter, on inference it does not operate) to 10% (Zed). We
operate the containers, the cache and the hosting, and 20% leaves about 12%
after fees. Above 20% is hard to defend.

## Secrets

| Class | Examples | Where it lives |
|---|---|---|
| Platform | Cloudflare, Railway and boat.dev tokens; GitHub App key; Stripe keys; signing keys for sessions and cache manifests; push keys | Worker secrets, bound only to the Worker that uses each |
| Organization | App environment variables; App Store Connect and Play keys; upload and updater keys; custom-domain tokens | Encrypted under a key per organization; released to one run step |
| Personal | Agent subscription logins | Never in the control plane: in the harness on the user's machine, or in that user's cloud box volume |
| Never held | Apple ID and Google passwords, card numbers | With Apple, Google and Stripe |

The full inventory, with scopes, is in each [research](./research.md) track.

## Vendor terms

Read on 2026-12-02; each cell cites its source in the research. Allowed ships.
Grey ships only where the vendor confirms in writing. Prohibited never ships.

| | Harness on my machine | Official binary in my cloud box, I sign in | Stored token or proxy | Silent rotation between my accounts | API key |
|---|---|---|---|---|---|
| Claude | Allowed | Allowed, under Anthropic's Commercial Terms, binary unmodified | Prohibited | Grey: ask first | Allowed |
| Codex | Allowed | Grey; apply to Sign in with ChatGPT | Prohibited | Prohibited as limit circumvention | Allowed |
| Antigravity | Allowed | Grey | Prohibited | Prohibited as pooling | Allowed |
| Grok Build | Allowed | Grey | Prohibited | Grey | Allowed |
| Muse | Allowed | Grey | Unverified | Unverified | Allowed |

Platform terms that need a written yes before launch: boat.dev (end-user
sandboxes are allowed, plain compute resale is not), Railway (its acceptable
use policy bans reselling compute), Cloudflare (self-serve terms on selling
access), Apple guideline 4.2.6 (apps must be submitted by the developer who
owns them, which is why store accounts stay the user's).

## Risks and open questions

| Risk | Effect | What we do |
|---|---|---|
| boat.dev is a three-person company, EU regions only, with a daily cap on starts | Slow or refused starts; latency from the US | Provider interface from day one; Cloudflare Containers and dedicated hosts as second sources; reuse running boxes |
| Cloudflare Artifacts is in beta | Repository limits or changes | GitHub mirror always available; repositories are plain Git |
| Vendor terms move, and several cells above are grey | A feature must be withdrawn | Each way of thinking is a switch per vendor; re-read terms before each release |
| Subscription limits make cloud swarms slow | "Parallel always" stalls | Cross-vendor failover, API credits under a cap, honest countdowns |
| Android emulators need KVM, unverified on boat.dev | No Android device tests | Hosted device sessions as the fallback |
| Railway's terms and 100-project limit | Postgres cannot scale | Postgres is opt-in; Neon as second provider |
| Prepaid balance may be treated as stored value | Regulatory work | Non-refundable usage credit, expiry stated, adviser review before launch |
| Free trial abuse | Cost without revenue | $5 limit, no inference in it, egress allowlist, verified email |
| Proof results in a shared cache could be poisoned | A false pass | Signed manifests; only trusted runs write trusted results |

Open: the name and address of the product; whether Builder's included usage
rolls over (assumed not); regions beyond the EU and US.

## Release order

1. **Connector**: sign-in, projects, managed repository, containers, cache,
   checks, previews, the chat and "what is running", usage meter. Agents on
   the user's machine and on keys.
2. **Ship**: production hosting, domains, approvals, wallet and caps, trial,
   keys, PRD links, client review.
3. **Everywhere**: cloud boxes where allowed, limit failover, phone
   channels, iOS and Android builds and device sessions.
4. **Desktop and teams**: macOS and Windows builds, roles, GitHub mirror,
   export, staff console.

## Measures

- Time from first prompt to first preview: under 5 minutes.
- Container start from snapshot: under 5 seconds at the median.
- Cache hit rate on checks: above 90%.
- Share of changes that ship with every rule proved: above 95%.
- Spend left running by idle resources: under 2% of a bill.
- Gross margin after card fees: above 10%.
