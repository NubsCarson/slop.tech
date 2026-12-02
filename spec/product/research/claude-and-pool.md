# Claude (Anthropic) and elizaOS/pool: what VibeCloud may and may not do

Researched 2026-12-02. Every Anthropic fact below was read from the cited page on that date unless marked UNVERIFIED.
Terms are paraphrased closely, not quoted, except one short phrase; follow the URL for the exact wording before relying on it.
This is product research, not legal advice.

## Decisions

1. Do not copy elizaOS/pool. Its own join page tells donors that pooling breaks Anthropic's terms, and its proxy exists to disguise traffic as Claude Code.
2. Never proxy, pool, resell or pay for subscription traffic, and never build a "Sign in with Claude" of our own. Anthropic names each of these as not permitted.
3. Hosting the unmodified Claude Code binary in a per-user container is explicitly allowed, if the user signs in themselves through Anthropic's own flow and Anthropic bills them directly.
4. VibeCloud must accept Anthropic's Commercial Terms to do (3), must not modify the binary, and must not remove or restrict any of its sign-in methods.
5. The control plane never reads, copies, moves or injects a Claude login. No token paste box. Credentials stay where the binary wrote them, in that user's volume.
6. Default "build from my agent" path: VibeCloud is a remote MCP server plus a plugin. The harness runs in Anthropic's own apps and VibeCloud holds no Claude credential.
7. Default cloud-swarm path: API key (the user's own Console key, or linked billing). Max, Ultra and Team plans now include monthly API credits that cover exactly this.
8. Multiple accounts: support them as named profiles the same person signed in to. Switching is manual or asks first. No silent rotation to beat limits until Anthropic confirms in writing.
9. "Keep warm" means warm containers, valid logins and ready sessions. It never means sending prompts to start or stagger limit windows.
10. Usage display reads what the official binary reports (status line JSON, SDK rate-limit events, `/usage`). No scraping of private endpoints.

## Part 1. elizaOS/pool

Sources: https://github.com/elizaOS/pool (commit `5c5321f`, 2026-08-17, MIT, created 2026-08-17, last push 2026-08-22), read as data and not run. Live site https://pool.eliza.army and https://pool.eliza.army/status.json, read 2026-12-02.

### What it does

It turns donated Claude Max and ChatGPT subscriptions into one shared, metered API endpoint. A member gets a pool key, points `ANTHROPIC_BASE_URL` (or the Codex CLI base URL) at the pool, and their requests are served by whichever donated account is healthy. The repository README calls this a subscription-seat pool.

The live status page on 2026-12-02 showed 3 Anthropic seats (1 serving, 2 needing re-authentication), 2 OpenAI seats, about 955,000 requests served and about $102,000 of traffic valued at API list price.

### Architecture

| Layer | Package | Job |
|---|---|---|
| Optional edge | `packages/pool-edge` (Cloudflare Worker) | Issues member tokens, enforces tiers and model policy, forwards to a pool |
| Meter | `packages/pool-meter` (Node, port 18811) | Authenticates pool keys, enforces quota and dollar budget, meters every request, runs the join flow, publishes status and ledger |
| Anthropic proxy | `packages/broker-proxy/proxy.js` (port 18807) | Leases a donated account, rewrites the request to look like Claude Code, sends it to `api.anthropic.com` |
| OpenAI proxy | `packages/codex-proxy/codex-proxy.js` | Leases a ChatGPT account, forwards to `chatgpt.com/backend-api/codex` with Codex CLI headers |
| Account broker | not in the repository (port 7803) | Holds the OAuth tokens, tracks account health, hands out short leases |

### How it stores credentials

- Donor OAuth refresh tokens live in the account broker, which is not published. The join page says they sit in a root-owned file on one machine, not in a vault.
- A donor enrols by signing in with an Eliza Cloud identity, then completing a provider OAuth or device-code flow that the broker drives (`/api/accounts/<provider>/oauth/start`, `submit-code`). The pool captures the resulting token.
- `broker-proxy` can also read a Claude Code credentials file, the macOS Keychain entry Claude Code uses, or an `OAUTH_TOKEN` environment variable.
- Bring-your-own API keys (`lib/byo.js`) are encrypted with AES-256-GCM. The master key is a file with mode 0600 on the same machine.

### How it switches accounts on rate limits

`proxy.js` asks the broker for a lease (`/api/internal/account-pool/v1/lease`) using a strategy: priority, round-robin, least-used or quota-aware. On a 401, a 429 or a quota-flavoured 400 it reports the outcome, excludes that account, and leases another, up to a configured number of switches. An account with no stated retry time gets a 60-second cooldown and is then readmitted.

### How it measures usage

- Its own meter reads token counts from each response and stream, down to cache reads and writes, and prices them at API list price (`lib/pricing.js`, `lib/metrics.js`).
- The broker reports each account's session and weekly percentage and reset times (`weeklyPct`, `sessionUsedPct`, `weeklyResetAt`). How the broker obtains them is not in the repository: UNVERIFIED.
- The `anthropic-organization-id` response header attributes each request to one donated account.

### Proxy or official CLI

It is a pure API proxy. It never runs an official harness on the server. The header comment in `proxy.js` states the goal: route third-party agent traffic through Claude Code subscription billing and defeat Anthropic's detection. It does this by sending a Claude Code user agent and version, injecting the billing attribution block with a computed fingerprint, adding Claude Code beta flags, renaming tools, rewriting the system prompt and adding fake Claude Code tool stubs. The Codex side sets the Codex CLI originator header and can bind a specific egress address to avoid a datacentre block.

### Vendors

Anthropic subscriptions and OpenAI ChatGPT/Codex subscriptions for pooling. Anthropic, OpenAI and OpenRouter API keys for bring-your-own. Nothing for Antigravity or Google.

### What is risky under vendor terms

| Part | Risk |
|---|---|
| Pooling donated accounts for other people | Breaks the Consumer Terms account-sharing rule and the Usage Policy resale rule. The project says so itself. |
| Collecting and storing donors' OAuth tokens | Named as not permitted on Anthropic's Claude Code legal page |
| Request shaping to pass as Claude Code | Misrepresents the client, which the Usage Policy names |
| Automatic rotation across accounts on 429 | Limit circumvention across other people's accounts |
| Logging pooled prompts and responses for datasets | Privacy risk, and output-harvesting concerns |
| Bring-your-own API key passthrough | The only clean path: the key owner is billed by the provider |

Reusable ideas only: the status view (capacity left, burn rate, runway, reset clocks), cost-weighted metering, per-key dollar budgets, and an honest public ledger. None of the broker or proxy code.

## Part 2. Anthropic facts

### 2.1 Plans and prices

Source: https://claude.com/pricing (read 2026-12-02). Prices exclude tax.

| Plan | Price | Usage | Claude Code | Other |
|---|---|---|---|---|
| Free | $0 | Limited, per 5 hours and per week | Not listed | One custom connector |
| Pro | $20/month, or $200/year | Baseline (1x), per 5 hours and per week | Included | Fable models only through usage credits |
| Max | $100/month | 5x Pro, per 5 hours and per week | Included | Fable up to half the weekly limit; $100/month API credits |
| Ultra | $200/month | 10x Pro weekly; no 5-hour limit for verified accounts | Included | Fable up to half the weekly limit; $200/month API credits |
| Team, Standard seat | $25/seat/month, $20 if annual | More than Pro | Included in every seat | 2 to 150 seats; pooled API credits up to $500/month |
| Team, Premium seat | $125/seat/month, $100 if annual | 5x a Standard seat | Included | Fable up to half the weekly limit |
| Enterprise | $20/seat/month plus usage at API rates, annual, 20-seat minimum | No per-seat limit on usage-based plans | Included | Admin spend limits, SCIM, audit logs |

The pricing page no longer lists a "Max 20x" tier. Ultra now holds the $200 price point. Whether older Max 20x subscriptions still exist is UNVERIFIED.

### 2.2 Limits

- Pro and Max have a rolling five-hour session limit and a weekly limit across all models. The weekly limit resets at a fixed time assigned to the account. Source: https://support.claude.com/en/articles/11049741-what-is-the-max-plan (dated 2026-10-30).
- Max and Ultra have a separate weekly Fable limit. Verified Ultra accounts have no five-hour limit. Source: https://support.claude.com/en/articles/11145838-use-claude-code-with-your-pro-max-or-ultra-plan (dated 2026-10-30).
- Claude Code also reports separate Opus and Sonnet limits in its error reference. Source: https://code.claude.com/docs/en/errors (section "You've hit your session limit").
- Chat, Claude Code, Cowork and cloud sessions all draw from the same pool. Parallel sessions use it up proportionally faster. Source: https://code.claude.com/docs/en/claude-code-on-the-web.
- Anthropic says advertised limits assume ordinary, individual use of Claude Code and the Agent SDK. Source: https://code.claude.com/docs/en/legal-and-compliance.
- Claude Code can wait in an open session and continue after the reset. This is the official "seamless" behaviour at a limit. Source: errors page above.

### 2.3 Paying past a limit

- **Usage credits** (formerly extra usage): pay-as-you-go at standard API rates once a plan limit is hit, with an optional monthly cap and auto-reload. Managed at Settings > Usage or with `/usage-credits`. Credits bought on or after 2026-12-07 expire after 12 months. Source: https://support.claude.com/en/articles/12429409-extra-usage-for-paid-claude-plans.
- **Monthly API credits** (since 2026-10-07): Max $100, Ultra $200, Team $20 per Standard seat and $100 per Premium seat, pooled and capped at $500. The subscriber links one Claude Console organization. The credits cover the Claude API, Managed Agents, and the Agent SDK or `claude -p` when run with an API key from that organization. They do not cover interactive Claude Code and do not roll over. Source: https://support.claude.com/en/articles/17154008-monthly-api-credits-for-max-ultra-and-team-plans.
- Other options the help centre lists: upgrade (Pro to Max to Ultra), switch to a Console API key, or wait.

### 2.4 How a user sees current usage

| Surface | What it gives | Source |
|---|---|---|
| `/usage` in Claude Code | Plan limits, reset times, usage-credits spend | https://code.claude.com/docs/en/costs |
| `/status`, `claude auth status` | Active credential, plan, organization; `--text` shows when the login ends | https://code.claude.com/docs/en/authentication |
| claude.ai Settings > Usage | Limits, next weekly reset, credits | https://claude.ai/settings/usage |
| Status line JSON | `rate_limits.five_hour` and `rate_limits.seven_day`, each with `used_percentage` and `resets_at`. Pro, Max and Ultra only, after the first response | https://code.claude.com/docs/en/statusline |
| Agent SDK events | `SDKRateLimitEvent` (status, `resetsAt`, `utilization`, `overageEnabled`) and the experimental `SDKUsageReport` returned when `/usage` is sent as a prompt | https://code.claude.com/docs/en/agent-sdk/typescript |
| Response headers | `anthropic-ratelimit-unified-*`, which Claude Code reads to show plan usage | https://code.claude.com/docs/en/llm-gateway-protocol |
| `claude -p --output-format json` | `total_cost_usd` estimate per run | https://code.claude.com/docs/en/headless |

No documented standalone REST endpoint for subscription usage was found. Treat any such endpoint as private: UNVERIFIED.

### 2.5 Official ways to run Claude Code unattended or remotely

| Mode | Subscription login | API key | Bedrock, Vertex, Foundry | Notes and source |
|---|---|---|---|---|
| `claude -p` (headless) | Yes | Yes | Yes | `--bare` never reads OAuth and is planned to become the default for `-p`. https://code.claude.com/docs/en/headless |
| Agent SDK (Python, TypeScript) | Own use only | Yes, the documented method | Yes | Governed by the Commercial Terms. https://code.claude.com/docs/en/agent-sdk/overview |
| `claude setup-token` and `CLAUDE_CODE_OAUTH_TOKEN` | Yes, one-year token | n/a | n/a | Cannot start Remote Control or fetch claude.ai connectors. https://code.claude.com/docs/en/authentication |
| GitHub Actions | Yes, via the token above | Yes | Yes | Also workload identity federation. Docs advise an API key for shared secrets. https://code.claude.com/docs/en/github-actions |
| Cloud sessions (Claude Code on the web, `claude --cloud`) | Yes, always | No | No | Anthropic-hosted VM, no separate charge, counts against plan limits. https://code.claude.com/docs/en/claude-code-on-the-web |
| Self-hosted environments | Team and Enterprise | No | No | Public beta: cloud sessions run on the organization's own runners. https://code.claude.com/docs/en/self-hosted-environments |
| Remote Control | Yes, required | No | No | Local process steered from claude.ai, mobile or desktop. Server mode runs up to 32 sessions by default. https://code.claude.com/docs/en/remote-control |
| Dev container, remote VM | Yes | Yes | Yes | Persist `~/.claude` on a volume with `CLAUDE_CONFIG_DIR`; sign in by pasting the browser code. https://code.claude.com/docs/en/devcontainer |
| Routines (scheduled cloud tasks) | Yes | No | No | Overage runs on usage credits. https://code.claude.com/docs/en/routines |

Two facts matter for design:

- A stored claude.ai login has a fixed end date, and using Claude Code does not extend it. A person must sign in again. Source: authentication page, "Check when a stored login ends".
- Several accounts on one machine are documented: one `CLAUDE_CONFIG_DIR` per account, with work and personal given as the example. Source: authentication page, "Log in with multiple accounts".

### 2.6 The key question: what the terms say

Documents read:

- Consumer Terms, effective 2025-10-08: https://www.anthropic.com/legal/consumer-terms
- Commercial Terms, effective 2025-06-17: https://www.anthropic.com/legal/commercial-terms
- Usage Policy, effective 2026-11-12: https://www.anthropic.com/legal/aup
- Claude Code legal and compliance page: https://code.claude.com/docs/en/legal-and-compliance
- Agent SDK overview note: https://code.claude.com/docs/en/agent-sdk/overview

| Question | Current position | Where | Status |
|---|---|---|---|
| (a) Subscription OAuth inside a third-party product | Third-party developers may not offer claude.ai login in their own apps, may not route requests through Free, Pro, Max or Ultra credentials for their users, and may not collect, store or intermediate claude.ai credentials or session tokens. Sign-in must complete through Anthropic's own flow. | Legal page, "Authentication and credential use" | Prohibited |
| (a) continued: resale and proxying | The Usage Policy bans reselling or proxying access, and names "services that route requests through consumer subscriptions" and misrepresenting the client. | Usage Policy, "Do Not Abuse Our Platform" | Prohibited |
| (b) Third-party harnesses | A harness that is not Claude Code and uses subscription login falls under (a). Since 2026-04-04 such traffic was reported to bill to usage credits, not plan limits. | Legal page; news reports in 2.7 | Prohibited to offer; billing detail UNVERIFIED on an official page |
| (c) Agent SDK with subscription auth | Developers building products should use API keys. Unless previously approved, products built on the Agent SDK may not offer claude.ai login or plan rate limits. A subscriber's own Agent SDK and `claude -p` use still draws from plan limits. | Agent SDK overview note; https://support.claude.com/en/articles/15036540 (dated 2026-10-30) | Own use allowed; in a product, prohibited without approval |
| (d) Sharing accounts | A user may not share login details or credentials, or make the account available to anyone else. | Consumer Terms, section 2 | Prohibited |
| (e) One person, several paid accounts, rotated to pass limits | No clause forbids holding several accounts, and the docs show how. The Usage Policy forbids creating multiple accounts to get around product guardrails, and forbids intentionally bypassing restrictions built into the products. Limits assume ordinary individual use. An Anthropic engineer said in February 2026 that several Max accounts do not break the terms and that enforcement targets resale (reported second-hand). Nothing official permits automated rotation to exceed limits. | Authentication page; Usage Policy; legal page; 2.7 | Holding: allowed. Rotating to beat limits: grey, leaning risky |
| (f) A hosted service running the official binary for the user | Allowed, with conditions. Running Claude Code in a product, including hosted sandboxes and agent infrastructure, requires the Commercial Terms. The binary must be unmodified and run as published. No built-in sign-in method may be removed, disabled or restricted. The platform may not pay for, resell or intermediate usage. Each end user authenticates with their own API key, subscription or cloud-provider credential and is billed directly. The page adds that nothing stops an end user signing in to the unmodified binary with their own subscription where a platform hosts it. | Legal page, "Can customers offer Claude Code in their products?" (added between 2026-08-16 and 2026-08-30 per Wayback Machine captures) | Allowed with conditions |
| (f) continued: the service storing credentials | The binary writing its own login to disk in the user's container is implied by the hosting allowance. The platform collecting, copying or injecting tokens is named as not permitted. | Legal page | Binary-managed: allowed. Platform-managed: prohibited |
| (g) Automated or non-human access | Not allowed on consumer plans except through an API key or where Anthropic explicitly permits it. Claude Code, `claude -p`, the Agent SDK, Routines and cloud sessions are explicit permissions for the subscriber's own use. | Consumer Terms, section 3 | Allowed only through official tools |

Anthropic also states it may enforce these rules without notice, and points unclear cases to its sales team. Source: legal page.

Naming rules: VibeCloud may say in plain text that it runs or preinstalls Claude Code. It may not use the Claude Code or Anthropic name or logo in its own product or feature name. Source: legal page.

### 2.7 Enforcement timeline, 2026

| Date | Event | Source |
|---|---|---|
| January 2026 | Anthropic blocks tools that imitate the Claude Code harness | https://www.theregister.com/2026/02/20/anthropic_clarifies_ban_third_party_claude_access (secondary) |
| 2026-02-19 | Legal page revised to say consumer OAuth tokens may not be used in any other product, including the Agent SDK. OpenCode drops subscription login. An Anthropic engineer says multiple Max accounts are fine and personal Agent SDK experiments are encouraged. | The Register above; https://piunikaweb.com/2026/02/19/anthropic-claude-max-ban-agent-sdk-clarification/ (secondary) |
| 2026-04-04 | Third-party harnesses such as OpenClaw stop drawing on subscription limits; they need extra usage or an API key | https://techcrunch.com/2026/04/04/anthropic-says-claude-code-subscribers-will-need-to-pay-extra-for-openclaw-support/ (secondary; no official page found, UNVERIFIED) |
| 2026-05-13 | Anthropic announces a separate monthly "Agent SDK credit" for all programmatic use, to start 2026-06-15 | https://www.theregister.com/ai-ml/2026/05/14/anthropic-tosses-agents-into-the-api-billing-pool/5240748 (secondary) |
| 2026-06-15 | Anthropic pauses that change. Agent SDK, `claude -p` and third-party app usage still draw from subscription limits. | https://support.claude.com/en/articles/15036540 (official) |
| Late August 2026 | Legal page gains the section allowing hosted Claude Code under conditions | Wayback Machine captures of the legal page |
| 2026-10-07 | Monthly API credits for Max, Ultra and Team. The help centre confirms the June credit is not available. | https://support.claude.com/en/articles/17154008 (official) |
| October 2026 | Claude Platform OAuth and linked billing enter beta | https://platform.claude.com/docs/en/manage-claude/oauth-apps/linked-billing (official) |
| 2026-11-12 | Current Usage Policy takes effect, including the consumer-subscription routing clause | https://www.anthropic.com/legal/aup (official; date the clause was first added is UNVERIFIED) |

The programmatic-use change is paused, not cancelled. Plan for `claude -p` on a subscription to be metered separately again.

### 2.8 Sanctioned ways for a platform to run Claude for a user

| Path | How it works | Who pays | Source |
|---|---|---|---|
| Hosted Claude Code, user signs in | Unmodified binary in the user's container | User, directly | Legal page |
| User's own Console API key | User stores a key in the platform's secret store. Explicitly allowed if billed to the key owner and not resold. | User | Legal page |
| Linked billing (beta) | Customer links a Console organization to the platform's OAuth app at `auth.claude.com`. The platform holds a connection ID, not a key. Covers `/v1/messages`; not Managed Agents or batches yet. Subscriptions cannot be linked. Apps start in test mode (10 users, $50 cap) and are reviewed. | Customer's Console organization | https://support.claude.com/en/articles/18467110 |
| Platform's own API key | Agent SDK or Messages API under the Commercial Terms, which allow powering products for end users. Not the Claude Code binary: for that, end users must authenticate themselves. Reselling the service itself needs Anthropic's approval. | Platform | Commercial Terms A.1 and D.4; Agent SDK overview |
| Claude Managed Agents (beta) | Anthropic hosts the agent loop and sandbox, or the sandbox is self-hosted. Tokens plus $0.08 per session-hour while running. | Key owner | https://platform.claude.com/docs/en/managed-agents/overview; https://platform.claude.com/docs/en/about-claude/pricing |
| Workload identity federation | Keyless authentication from the platform's infrastructure to its own Console organization | Platform | https://platform.claude.com/docs/en/manage-claude/workload-identity-federation |
| Bedrock, Vertex, Foundry | User's cloud credentials in the container | User's cloud account | https://code.claude.com/docs/en/third-party-integrations |
| Team or Enterprise seats | The customer organization buys seats; each member signs in to hosted Claude Code with their own seat | Customer organization | https://support.claude.com/en/articles/11845131 |
| Approved partner arrangement | The legal page and SDK note both carve out cases Anthropic has agreed to | Negotiated | Legal page; Agent SDK overview |

There is no "Sign in with Claude" programme for consumer subscriptions. Claude Platform OAuth is the only third-party OAuth programme found, and it is for Console organizations.

Whether a third party may operate self-hosted environment runners for a customer's Team or Enterprise organization is UNVERIFIED. Whether Claude Code or the Agent SDK can send the linked-billing headers is UNVERIFIED.

API prices for a pay-per-use fallback (per million tokens, https://claude.com/pricing, read 2026-12-02):

| Model | Input | Output | Cache read | Cache write (5 min) |
|---|---|---|---|---|
| Claude Fable 5.2 | $8 | $40 | $0.20 | $10 |
| Claude Opus 5.5 | $4 | $20 | $0.20 | $5 |
| Claude Sonnet 5.5 | $2 | $10 | $0.10 | $2.50 |
| Claude Haiku 5.5 (prompts up to 100K tokens) | $0.10 | $0.50 | $0.01 | $0.125 |

Batch processing is half price. Fast mode on Opus 5.5 and Fable 5.2 is twice the standard price. US-only inference is 1.1x.

### 2.9 Reaching VibeCloud from Claude Desktop, claude.ai and Claude Code

- **Custom connector (remote MCP server).** Any plan can add a remote MCP server by URL; Free is limited to one. Claude connects from Anthropic's infrastructure over HTTPS. OAuth is supported through Claude's published client identity, dynamic client registration, or a pre-registered client. On Team and Enterprise an Owner adds it for the organization. Source: https://claude.com/docs/connectors/custom/add-unlisted.
- **Flows into Claude Code.** Connectors added on claude.ai appear in Claude Code automatically when signed in with a claude.ai account, and are delivered to cloud sessions and the desktop app. Source: https://code.claude.com/docs/en/mcp ("Use MCP servers from claude.ai").
- **Direct in Claude Code.** `claude mcp add --transport http <name> <url>`, with OAuth 2.0 sign-in from `/mcp`. Source: same page.
- **Plugin and marketplace.** A plugin bundles skills, agents, hooks and MCP servers. VibeCloud can publish its own marketplace. Source: https://code.claude.com/docs/en/plugins/overview.
- **Directory listing.** Anthropic runs a connectors directory with a submission process. Source: https://claude.com/docs/directory/publish (linked from the plugins page; submission terms not read, UNVERIFIED).
- **Channels (research preview).** An MCP server can push events into a running Claude Code session, for example a finished build. Source: https://code.claude.com/docs/en/channels.
- **Desktop extensions.** A local MCP server packaged as `.mcpb` for the desktop app. Source: connectors page above.

## Part 3. Recommendation

Ranked from lowest to highest compliance risk.

### Design A. The harness stays in Anthropic's apps; VibeCloud is a connector

The user works in Claude Code, Claude Desktop, claude.ai or an Anthropic cloud session, on their own subscription. VibeCloud ships a remote MCP server with OAuth, a plugin with skills and hooks, and optionally a channel. The agent calls VibeCloud tools to create containers, sync files, run builds, read logs and deploy. Swarms use Claude Code's own features: subagents, agent teams, parallel `claude --cloud` sessions, or Remote Control server mode on the user's machine.

- Allowed: all of it. VibeCloud never sees a Claude credential and no inference passes through VibeCloud.
- Grey: nothing specific to VibeCloud. Heavy unattended use is still the user's exposure under the ordinary-individual-use assumption.
- Would violate: nothing in this design, unless the plugin starts handling Claude tokens.
- Multi-account switching: not VibeCloud's function here. The user can run one config directory per account as Anthropic documents. A VibeCloud plugin may report the status line's limit percentages to the VibeCloud dashboard with consent.
- Verdict: ship this first. It is also the only design that matches "build from their agent in Claude Desktop or Code" literally.

### Design C. API key or pay per token for cloud swarms

VibeCloud containers run agents on metered credentials: the user's own Console API key, linked billing once it leaves beta, the user's Bedrock, Vertex or Foundry account, or VibeCloud's own key with the Agent SDK or Managed Agents.

- Allowed: all four variants. Storing a user's API key is explicitly fine when the key owner is billed.
- Grey: metered pass-through that looks like reselling Claude needs Anthropic's approval under the Commercial Terms. If VibeCloud pays, use the Agent SDK under VibeCloud's brand, not the Claude Code binary.
- Would violate: pointing the "API key" slot at subscription tokens, or any proxy that swaps in subscription credentials.
- Multi-account switching: fully defensible. Rotating API keys, organizations or providers is ordinary failover, governed by API rate limits, not plan limits.
- The honest "use my subscription" story here: Max, Ultra and Team subscribers link a Console organization and get $100, $200 or up to $500 a month of API credits that cover exactly this kind of use. Tell users that.
- Verdict: the default for agent swarms in VibeCloud containers.

### Design B. Official Claude Code in a dedicated container, user signs in

One container per user. VibeCloud installs the unmodified Claude Code binary. The user opens a terminal into the container and runs the official login. The login lands in that user's volume under `~/.claude`. VibeCloud starts `claude`, `claude -p` or `claude remote-control` processes in that container on the user's instruction.

- Allowed: exactly this, under the August 2026 hosting section, once VibeCloud has accepted the Commercial Terms. The user may equally choose an API key or cloud provider at the same prompt, and VibeCloud must leave those choices available.
- Grey:
  - Persisting the login on VibeCloud disks. Keep it binary-written, per-user, encrypted, never read by the control plane, never copied to another container, and deleted on sign-out.
  - Always-on swarms on a consumer plan. Limits assume ordinary individual use, and this is the workload Anthropic has repeatedly moved against.
  - Wrapping the session in VibeCloud's own agent through the Agent SDK while using the user's plan login. The SDK note forbids offering plan login in products without approval. Drive the published CLI instead.
  - `claude -p` on a subscription: the separate-credit change is only paused, and `--bare` (no OAuth) is planned as the default.
  - A user pasting a `claude setup-token` value into a VibeCloud secret field. Anthropic's own docs show this for a user's Codespaces secrets, but a platform collecting session tokens is named as not permitted. Treat as prohibited until Anthropic confirms.
- Would violate:
  - VibeCloud implementing its own OAuth client against claude.ai, or a login button of its own.
  - Reading, exporting, refreshing or injecting tokens from the control plane.
  - Any base-URL proxy in front of Anthropic for subscription traffic.
  - Modifying the binary, or hiding the API-key sign-in.
  - One login serving more than one person, or VibeCloud paying for usage.
  - Pooling, lending or reselling capacity between users.
- Multi-account switching: defensible only in a narrow form. The same person signs in to each account through the official flow, each in its own config directory. Switching is a visible user action, or a rule the user set that asks before it acts. Not defensible: silent automatic rotation across several personal plans whose only purpose is to exceed plan limits, or anything that markets "never hit a limit". The first offer at a limit should be Anthropic's own options: wait and auto-continue, usage credits, an upgrade, or the API key path in Design C.
- Verdict: offer as an opt-in after getting the hosting conditions and the multi-account question confirmed in writing by Anthropic sales. The legal page invites exactly that question.

### What is off the table

The pool model in any form: donated or shared accounts, token custody by the platform, request shaping, or a metered endpoint in front of subscriptions. Anthropic has named each element, enforced against it four times in 2026, and can act without notice. The account at risk is the user's.

### What "keep accounts warm" may mean

Legitimate:

- Warm containers: image pulled, Claude Code installed and updated, repository cloned, dependencies installed, MCP servers connected.
- Valid logins: check `claude auth status`, show when each sign-in ends, and prompt the person to sign in again before it does. A login cannot be extended by use, so do not try.
- Ready sessions: a session the user started stays resumable; worktrees are prepared; the next prompt starts instantly.
- Prompt-cache warmth only as a side effect of real work in a live session. Design long sessions so the cache stays hot; do not send requests for the cache alone on a subscription.
- Showing each account's five-hour and weekly percentages and reset times, and suggesting which account to use next.

Looks like limit evasion, do not build:

- Sending a throwaway prompt to an idle account so its five-hour window starts early or resets at a chosen time.
- Staggering windows across accounts so one is always fresh, then rotating automatically.
- Heartbeat prompts that spend plan quota to keep a session or cache alive while nobody is working.
- Automated re-login, token refresh outside the binary, or scripted account creation.
- Hiding which account or client is making a request.

### How the planned VibeCloud features map

| Feature | Compliant form for Claude |
|---|---|
| Add a subscription | A terminal into the user's container running the official login. Never a form field for tokens. |
| See current usage | Status line JSON or SDK rate-limit events from the binary in that container, plus a link to claude.ai Settings > Usage |
| Hold multiple accounts | One `CLAUDE_CONFIG_DIR` volume per account, same person, each signed in officially |
| Switch at a limit | Offer: wait and continue, usage credits, API key, or switch profile. The user chooses or pre-approves with a prompt. |
| Cloud swarms | API key path by default; subscription path only inside the user's own container under Design B |
| Session continuity across accounts | Session history is per config directory. Carry work across through git state. Resuming a transcript under another account is UNVERIFIED. |

## Unverified items

- Whether Max 20x still exists for older subscribers.
- Official page for the 2026-04-04 third-party harness change, and whether that billing rule is still enforced as reported.
- How the pool's broker obtains per-account usage percentages.
- Any documented REST endpoint for subscription usage outside the binary.
- Whether a third party may run self-hosted environment runners for a customer organization.
- Whether Claude Code or the Agent SDK can attach linked-billing headers.
- Anthropic's position on a user-supplied `claude setup-token` stored by a hosting platform.
- Anthropic's position on automated rotation between one person's own accounts.
- When the Usage Policy's consumer-subscription routing clause was first added.
- Contents of the Service Specific Terms (effective 2026-08-31) and the Linked Billing Beta Terms; neither was analysed.
- The Anthropic engineer statements from February 2026 were read through secondary reports, not the original posts.

## Sources

Anthropic, official:

- https://claude.com/pricing
- https://www.anthropic.com/legal/consumer-terms
- https://www.anthropic.com/legal/commercial-terms
- https://www.anthropic.com/legal/aup
- https://code.claude.com/docs/en/legal-and-compliance
- https://code.claude.com/docs/en/authentication
- https://code.claude.com/docs/en/headless
- https://code.claude.com/docs/en/agent-sdk/overview
- https://code.claude.com/docs/en/agent-sdk/typescript
- https://code.claude.com/docs/en/agent-sdk/hosting
- https://code.claude.com/docs/en/costs
- https://code.claude.com/docs/en/errors
- https://code.claude.com/docs/en/statusline
- https://code.claude.com/docs/en/llm-gateway-protocol
- https://code.claude.com/docs/en/remote-control
- https://code.claude.com/docs/en/claude-code-on-the-web
- https://code.claude.com/docs/en/self-hosted-environments
- https://code.claude.com/docs/en/github-actions
- https://code.claude.com/docs/en/devcontainer
- https://code.claude.com/docs/en/routines
- https://code.claude.com/docs/en/mcp
- https://code.claude.com/docs/en/plugins/overview
- https://code.claude.com/docs/en/channels
- https://code.claude.com/docs/en/third-party-integrations
- https://claude.com/docs/connectors/custom/add-unlisted
- https://platform.claude.com/docs/en/about-claude/pricing
- https://platform.claude.com/docs/en/managed-agents/overview
- https://platform.claude.com/docs/en/manage-claude/oauth-apps/overview
- https://platform.claude.com/docs/en/manage-claude/oauth-apps/linked-billing
- https://support.claude.com/en/articles/15036540 (Agent SDK with your plan)
- https://support.claude.com/en/articles/17154008-monthly-api-credits-for-max-ultra-and-team-plans
- https://support.claude.com/en/articles/18467110 (Offer linked billing in your platform)
- https://support.claude.com/en/articles/12429409-extra-usage-for-paid-claude-plans
- https://support.claude.com/en/articles/11049741-what-is-the-max-plan
- https://support.claude.com/en/articles/11145838-use-claude-code-with-your-pro-max-or-ultra-plan
- https://support.claude.com/en/articles/11845131 (Claude Code with Team or Enterprise)
- https://support.claude.com/en/articles/15424964-claude-fable-models-on-your-plan

Pool:

- https://github.com/elizaOS/pool
- https://pool.eliza.army and https://pool.eliza.army/status.json

Secondary reporting:

- https://www.theregister.com/2026/02/20/anthropic_clarifies_ban_third_party_claude_access
- https://www.theregister.com/ai-ml/2026/05/14/anthropic-tosses-agents-into-the-api-billing-pool/5240748
- https://venturebeat.com/ai/anthropic-reinstates-openclaw-and-third-party-agent-usage-on-claude-subscriptions-with-a-catch/
- https://techcrunch.com/2026/04/04/anthropic-says-claude-code-subscribers-will-need-to-pay-extra-for-openclaw-support/
- https://piunikaweb.com/2026/02/19/anthropic-claude-max-ban-agent-sdk-clarification/
- Wayback Machine captures of the legal page, 2026-02-19 through 2026-11-09
