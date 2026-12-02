# Non-Anthropic coding agents: plans, headless use, terms, and how VibeCloud should integrate

Research date: 2026-12-02. Every URL below was read on that date unless a page date is given.
Scope: OpenAI Codex / ChatGPT, Google Antigravity (and Gemini CLI), xAI/SpaceXSI Grok Build (which now includes Cursor and Grok Bot), Meta Muse Code, plus Factory Droid and T3 Code briefly. Claude is covered by a separate document.

## Decisions

1. Default to a local bridge: the official harness runs on the user's own machine with the user's own login, and VibeCloud's web GUI and phone view attach to it. This is allowed by every vendor.
2. Never copy, store or replay a subscription token on VibeCloud servers, and never proxy a harness as a model endpoint. Google prohibits both in writing; OpenAI and SpaceXSI terms forbid credential sharing.
3. For OpenAI, apply to "Sign in with ChatGPT" (ChatGPT plan usage) as a hosted app. It is the only vendor programme that lets a third party spend a user's subscription quota, and it is not self-serve for hosted or paid apps.
4. In VibeCloud cloud containers, the compliant default for every vendor is an API key (or Google Cloud pay-as-you-go). Subscription login inside a VibeCloud-run container is grey for all four vendors until each confirms in writing.
5. Do not ship automatic account rotation on a rate limit. Offer: a reset countdown, the vendor's own extra-usage credits, an API-key fallback, a switch to a different vendor's harness, and a manual switch between accounts the user owns.
6. "Start local, continue in cloud" moves the work (git branch, uncommitted diff, a handoff note), not the vendor session or credential. Where a vendor has its own handoff (Grok `cloud send`, Antigravity Remote Agents, Codex Cloud), launch that instead of rebuilding it.
7. Drive harnesses from the GUI through their documented control surfaces: Codex app-server, `agy acp`, `grok agent stdio`, `muse serve`. Google's terms explicitly permit wrapping the unmodified harness in a third-party UI.
8. Ship one integration: a remote MCP server (OAuth 2.1, Client ID Metadata Documents with Dynamic Client Registration as fallback, both the 2025-11-25 and 2026-07-28 protocol revisions), one `.agents/skills/vibecloud` skill, an AGENTS.md block, and a `vibecloud` CLI that writes each agent's config.
9. Usage meters: Codex has a real API (`account/rateLimits/read`), Antigravity exposes quota in status-line JSON, Muse has `muse usage`, Grok has only a dashboard. Show "open vendor usage page" where there is no documented read path.
10. Treat the vendor landscape as unstable: Cursor is now Grok Build, Gemini CLI's consumer access ended in June 2026, and Codex docs moved to learn.chatgpt.com. Re-verify plans and terms before each release.

## How to read this document

- The pages were read through a fetch tool that returns a summary of each page. Numbers, commands and field names were taken from those summaries; clause wording is paraphrased here. Before relying on any clause legally, open the linked page and read the exact text.
- "UNVERIFIED" marks anything I could not confirm on an official page on 2026-12-02.
- Compliance labels: **Allowed** (the vendor documents or permits it), **Prohibited** (a term or official doc forbids it), **Grey** (not addressed, or the docs and terms pull in different directions).

## What each name in vibestack refers to

vibestack's `packages/vibestack/src/skill-links.ts` generates `.claude`, `.codex`, `.cursor`, `.droid`, `.factory`, `.gemini`, `.grok`, `.grokbot`, `.muse`, `.t3`; `worktrees.ts` says `gemini` stands for Antigravity and Gemini CLI, `cursor` for Cursor and Grok Build's Agents Window, and `droid` for Factory. The README launch buttons are ChatGPT (Codex), Claude, Grok Bot, Cursor and Muse (the Muse button opens `meta.ai`).

| Name in vibestack | What it is in December 2026 | Source |
|---|---|---|
| Codex | OpenAI's coding agent: CLI, IDE extension, ChatGPT desktop app, Codex Cloud, mobile. Docs now live at learn.chatgpt.com/docs (developers.openai.com/codex redirects there). | https://learn.chatgpt.com/docs/pricing.md |
| Antigravity | Google's agent platform: desktop app, IDE, and the `agy` CLI. | https://antigravity.google/docs/getting-started?tab=cli |
| Gemini | Gemini CLI. Google announced on 2026-05-19 that it is being replaced by Antigravity CLI; consumer access (free, AI Pro, AI Ultra) was scheduled to stop on 2026-06-18, with paid API keys still working. Antigravity still keeps config under `~/.gemini/`, but workspace skills moved to `.agents/skills`. | https://developers.googleblog.com/an-important-update-transitioning-gemini-cli-to-antigravity-cli/ , https://antigravity.google/docs/cli/gcli-migration/ |
| Grok Build | The coding agent from SpaceX Super Intelligence LLC (SpaceXSI, formerly xAI): the `grok` terminal UI and the "Agents Window" desktop app. | https://docs.grok.com/build/overview.md |
| Cursor | Acquired by SpaceX (completed 2026-08-14). cursor.com now carries the banner that Cursor is now Grok Build, `cursor.com/pricing` redirects to `grok.com/pricing`, and Cursor docs redirect to docs.grok.com/build. The Agents Window is the former Cursor app; `cursor://` deeplinks and `.cursor/` files still work. | https://cursor.com/blog/joining-spacex , https://docs.grok.com/build |
| Grokbot | Grok Bot: agents with a persistent cloud computer, used from desktop, mobile, Slack or X. It signs in with the user's Cursor account and is included from the Premium plan up. Deeplink: `grokbot://app/v1/prompt?text=...`. | https://docs.grok.com/grok-bot/overview.md , https://docs.grok.com/grok-bot/faq , https://docs.grok.com/grok-bot/deep-links.md |
| Muse | Muse Code, Meta's terminal coding agent (`muse`), powered by Muse Spark 1.2 by default. Docs at dev.meta.ai/docs/muse-code. | https://dev.meta.ai/lp/muse-code/ , https://dev.meta.ai/docs/muse-code/ |
| Droid / Factory | Factory's Droid CLI; `droid exec` is its headless mode, authenticated with a Factory API key or browser sign-in. Not researched further. | https://docs.factory.ai/cli/droid-exec/overview |
| T3 | T3 Code: an open-source, bring-your-own-subscription desktop and web GUI that starts Codex, Claude Code, Cursor, Grok and OpenCode from a server on the user's machine. OpenAI lists T3 as an open-source "Sign in with ChatGPT" integration. It is the closest existing product to VibeCloud's GUI. Product details come from third-party write-ups (UNVERIFIED against the project's own docs). | https://learn.chatgpt.com/docs/sign-in-with-chatgpt.md , https://flaviocopes.com/t3-code |

Finding for vibestack itself: Muse Code's docs list `.agents/skills`, `~/.agents/skills`, `.claude/skills` and `.codex/skills` as skill sources and do not list `.muse/skills`; its project hooks file is `.muse/hooks.json`. Antigravity reads `.agents/skills`, not `.gemini/skills`. Grok Build's docs list `.grok/skills` and `~/.agents/skills`. The `.muse/skills` and `.gemini/skills` links may be dead weight (UNVERIFIED by running the tools).

## 1. Per-vendor fact tables

### 1.1 OpenAI Codex / ChatGPT

| Topic | Finding | Source |
|---|---|---|
| Plans with Codex | Free $0 and Go $8 (limited desktop access, subject to rollout); Plus $20; Pro at $100, $200 or $500; Business $20 per user per month billed annually ($25 monthly); Enterprise and Edu by contract; or an API key at API prices (no cloud features). | https://learn.chatgpt.com/docs/pricing.md |
| Limit windows | Plus and standard Business: a five-hour window, published as estimated ranges of local messages per model (for example 17 to 180 for GPT-6.2 Sol, 6 to 50 for GPT-6.2 Astra). Pro: no five-hour limit at present. Weekly limits may also apply. Local messages and cloud chats share one allowance; cloud tasks may use more. | same |
| How limits are shown | `/status` in the CLI; the dashboard at https://chatgpt.com/codex/settings/usage; and, programmatically, the app-server method `account/rateLimits/read` and notification `account/rateLimits/updated` (fields `usedPercent`, `windowDurationMins`, `resetsAt`, `limitId`, `planType`, `credits`; multi-bucket view `rateLimitsByLimitId`). | same; https://learn.chatgpt.com/docs/app-server.md |
| Extra usage | Plus and Pro can buy ChatGPT credits after hitting a limit; Business, Edu and Enterprise on flexible pricing buy workspace credits; anyone can continue on an API key. Credit rates are per million tokens per model. | https://learn.chatgpt.com/docs/pricing.md |
| Headless | `codex exec "<task>"` with `--json` (JSON Lines events), `--output-schema`, `--ephemeral`, `--sandbox`, and `codex exec resume`. Codex app-server (JSON-RPC over stdio; WebSocket is marked experimental and unsupported; Unix socket). Codex SDK (`@openai/codex-sdk`, Python `openai-codex`). Codex GitHub Action. Codex Cloud. | https://learn.chatgpt.com/docs/non-interactive-mode.md , https://learn.chatgpt.com/docs/app-server.md , https://learn.chatgpt.com/docs/codex-sdk.md |
| Auth on a remote or headless machine | Three documented ways for ChatGPT sign-in: `codex login --device-auth` (beta; must be enabled in ChatGPT security settings or by a workspace admin; the docs prefer it for headless and remote setups), copying `~/.codex/auth.json` from a machine with a browser (scp, ssh and Docker examples given), or forwarding port 1455 over SSH. API key via `CODEX_API_KEY`. Business and Enterprise can issue time-limited Codex access tokens (`CODEX_ACCESS_TOKEN`). | https://learn.chatgpt.com/docs/auth , https://learn.chatgpt.com/docs/enterprise/access-tokens.md |
| Subscription auth in CI | Documented as an advanced workflow for enterprise and other trusted private automation. API keys are called the right default. Rules: one `auth.json` per runner or serialized job stream, never the same file across concurrent jobs or several machines, never for public repositories, let Codex refresh the file itself. The auth page also says not to expose Codex execution in untrusted or public environments. | https://learn.chatgpt.com/docs/auth/ci-cd-auth.md |
| API price, best coding models | `gpt-6.2-sol`: $2.00 input, $0.10 cached, $10.00 output per million tokens up to 272K input (double input and 1.5x output above). `gpt-6.2-astra`: $8.00 / $0.40 / $40.00. `gpt-6.1-terra`: $1.00 / $0.05 / $5.00. `gpt-6-luna`: $0.10 / $0.01 / $0.50. | https://developers.openai.com/api/docs/pricing |
| Remote, mobile, cloud | Remote connections: the desktop app starts a Codex app-server on an SSH host; Codex must be signed in on that host. A phone pairs by QR code with a Mac or PC running the desktop app (not with a CLI-only host). Codex on mobile starts and steers tasks in Cloud or on a connected computer. Codex Cloud: choose Work in > Cloud. Handing a running chat off to a Codex cloud environment is not supported. | https://learn.chatgpt.com/docs/remote-connections.md , https://learn.chatgpt.com/docs/mobile.md , https://learn.chatgpt.com/docs/cloud.md |

**Sign in with ChatGPT (SIWC), the sanctioned third-party path.** Sources: https://learn.chatgpt.com/docs/sign-in-with-chatgpt.md , https://developers.openai.com/siwc/llms-full.txt , https://developers.openai.com/siwc/quickstart.md , https://developers.openai.com/siwc/token-sharing-open-source/codex-app-server.md .

- Eligible Go, Plus, Pro and Business users can let a participating app use their ChatGPT plan for AI requests. Usage counts against the existing plan; it adds no allowance.
- Apps listed with plan usage: Amp Code, Conductor, Dactyl, Devin, Hermes Agent, Hyperagent, Kilo Code, Lovable (coming soon), Notion, Vercel, Vorflux, Warp. Open-source integrations: OpenClaw, OpenCode, Pi, T3.
- Access: plan usage is open to all open-source partners and selected private clients. For a paid or remotely hosted app the docs point to an interest form. Website sign-in is in a limited trial with selected commercial partners. VibeCloud is paid and remotely hosted, so it must apply.
- Mechanics: OAuth with scopes `offline_access resource.invoke chatgpt.tokens.use.direct`, resource `https://api.openai.com/v1`; inference is `POST /v1/responses` with `store: false` and `stream: true`; the docs say not to use ChatGPT's `backend-api` endpoints. Access tokens last one hour; refresh tokens last 30 days and rotate.
- Codex app-server can run on a SIWC token: a custom model provider with `base_url = "https://api.openai.com/v1"`, `env_key = "ACCESS_TOKEN"`, `wire_api = "responses"`; the app refreshes the token and restarts app-server, then calls `thread/resume`.
- Self-hosted VMs are covered: complete OAuth on the user's computer, copy the protected credential file to the VM over SSH, and give the VM its own stable `ext_agent_host_id`. One client can have several hosts for the same user.
- Multiple accounts are expected: apps should let a user pick a saved ChatGPT account or add another, and keep each registration's client ID and credentials separate. The docs say nothing about rotating accounts to avoid limits.
- User controls: per-app weekly cap as a percentage of plan usage, in ChatGPT Settings > Usage; Business admins allow apps under External access. Plus users share one five-hour limit across all apps.
- Limit signal: HTTP 429 with `subscription_sharing_usage_limit_exceeded`; the docs say not to infer a reset time from it and to make "Manage usage" (https://chatgpt.com/settings/usage) the primary action. No rate-limit headers or usage endpoint are documented for SIWC apps.

**Terms.** OpenAI Terms of Use (rest-of-world version, effective 2026-01-01), https://openai.com/policies/row-terms-of-use/ : users may not share account credentials or make the account available to anyone else; may not circumvent rate limits or restrictions; may not automatically or programmatically extract data or output; may not lease, sell or distribute the services. Multiple accounts per person are not addressed.

**Enforcement and news.** OpenAI staff publicly endorsed using Codex subscriptions in third-party harnesses during 2026 and then formalised it as SIWC (press: https://www.theregister.com/2026/02/20/anthropic_clarifies_ban_third_party_claude_access ). A third-party article notes that integrations built on the non-public `chatgpt.com/backend-api/codex` endpoint broke on 2026-05-27 (https://zenn.dev/ryoushin/articles/addd79c36e4e19 , UNVERIFIED). I found no report of OpenAI banning users for third-party harness use.

### 1.2 Google Antigravity (and Gemini CLI)

| Topic | Finding | Source |
|---|---|---|
| Plans | Free and Google AI Plus: quota refreshed weekly. Google AI Pro ($19.99 per month): quota refreshed every five hours until a weekly limit is reached. Google AI Ultra (from $99.99 per month; the plan table shows a 5x and a 20x tier, and press reports $199.99 for the higher one): highest five-hour quota and weekly limits. Workspace plans do not include Antigravity plans. Teams go through Gemini Enterprise. | https://antigravity.google/docs/plans , https://one.google.com/about/google-ai-plans/ |
| Limit behaviour | Limits track the agent's work, not the number of prompts, and are subject to change. Model groups share a weekly and a five-hour limit. | https://antigravity.google/docs/plans , https://antigravity.google/docs/cli/commands/usage/ |
| How limits are shown | Settings page; `/usage` (alias `/quota`) opens a Models & Quota panel in the CLI; the status-line script receives JSON with a `quota` map (`remaining_fraction`, `reset_time`, `reset_in_seconds` per bucket, example bucket `gemini-weekly`) plus `plan_tier` and `email`. No non-interactive quota command is documented (UNVERIFIED whether one exists). | https://antigravity.google/docs/cli/statusline/ |
| Extra usage | Pro and Ultra can buy AI credits; an "AI Credit Overages" setting is Never or Always. Bring-your-own-key for extra rate limits is not supported on these plans. | https://antigravity.google/docs/plans |
| Headless | `agy -p "<prompt>"`, `--output-format text|json|stream-json`, `--input-format stream-json` (multi-turn over stdin), `--conversation <id>`, `--continue`, `--json-schema`, `--dangerously-skip-permissions`. Uses cached credentials; with none, it exits with an authentication error. `agy acp` runs the Agent Client Protocol over stdio. | https://antigravity.google/docs/cli/headless/ , https://antigravity.google/docs/cli/acp/ |
| Auth on a remote or headless machine | Personal Google account by browser OAuth. Over SSH the CLI prints a URL and the user pastes back a code. Tokens are stored in the OS keyring (Apple Keychain, Linux Secret Service, Windows Credential Manager), so a container needs a Secret Service provider. For headless and CI the docs recommend a Gemini API key (`modelProvider: "gemini"` in `~/.gemini/antigravity-cli/settings.json` plus `GEMINI_API_KEY`) or Application Default Credentials. Pay-as-you-go bills a Google Cloud project per token with no included quota. | https://antigravity.google/docs/install?tab=cli , https://antigravity.google/docs/pay-as-you-go/ |
| API price, best coding models | `gemini-4-carbon` $4.00 input / $0.20 cached / $20.00 output per million tokens; `gemini-4-neon` $3.00 / $0.15 / $15.00; `gemini-4-hydrogen` (Antigravity's core agent model) $1.50 / $0.075 / $7.50. | https://aistudio.google.com/docs/pricing |
| Remote, mobile, cloud | Remote Control: drive desktop and CLI sessions on your own machine from a browser dashboard (installable on a phone for push notifications); `/remote-control`, `agy --remote-control`, or the always-on `agy remote-control start`. Remote Agents: sessions in a Google-managed environment with GitHub repositories mounted, started from the app, antigravity.google.com or `agy --remote-agent`; Pro and Ultra personal accounts only; local MCP servers, plugins and skills are not available there. | https://antigravity.google/docs/remote-control/ , https://antigravity.google/docs/remote-agents/ |
| Gemini CLI | Consumer access scheduled to end 2026-06-18; paid API keys continue. | https://developers.googleblog.com/an-important-update-transitioning-gemini-cli-to-antigravity-cli/ |

**Terms.** Google Antigravity Additional Terms of Service, item 6 (no date shown), https://antigravity.google/terms , repeated in the FAQ https://antigravity.google/docs/faq/ .

- Permitted, when the harness runs unmodified through supported interfaces: wrapping it in a third-party UI (the Agent Client Protocol is the named example); calling it as a tool or subagent from another harness; using the CLI in headless mode; configuring it through agents, MCP servers, skills, rules, hooks and plugins.
- Prohibited: (a) using Antigravity entitlements or credentials such as OAuth tokens inside third-party software, tools or services outside the official runtime; (b) modifying or bypassing the runtime, or using the harness as a raw model proxy for an external agent loop; (c) in the terms' words, "sharing, pooling, or reselling individual entitlements across multiple users".
- Consequence: suspension of Antigravity access with an appeal path, without effect on the wider Google account.

**Enforcement and news.** In February 2026 Google suspended accounts, including paying Ultra subscribers, that used Antigravity OAuth through OpenClaw; forum reports of suspensions and slow appeals continued through the year. https://venturebeat.com/orchestration/google-clamps-down-on-antigravity-malicious-usage-cutting-off-openclaw-users , https://www.theregister.com/2026/02/23/google_antigravity_compute_burden/ , https://discuss.ai.google.dev/t/antigravity-service-disabled-openclaw-user-requesting-review/127856

### 1.3 SpaceXSI Grok Build (includes Cursor and Grok Bot)

| Topic | Finding | Source |
|---|---|---|
| Plans ("The X Subscription") | Free (limited Grok Build requests); Plus $8 (base usage, includes Grok Build and API access); Premium $30 (4x, adds Grok Bot and cloud agents); Super $100 (15x); Ultra $200 (50x). Older names (SuperGrok, SuperGrok Heavy, X Premium+) still appear in the FAQ and the May 2026 launch post. Legacy Cursor plans (Hobby, Pro, Pro+, Ultra, Teams) keep monthly pools. | https://grok.com/pricing , https://docs.grok.com/grok/faq , https://grok.com/news/grok-build-cli (2026-05-25) |
| Limit windows | One weekly pool per paid seat, shared across Chat, image and video, Voice, Build and API. No five-hour window is documented. Third-party models in Grok Build are billed separately from prepaid credit. | https://docs.grok.com/grok/faq , https://docs.grok.com/build/agents-window/help/models-and-usage/usage-limits.md |
| How limits are shown | Settings > Usage on web and mobile (percentage by product, reset date and time); https://grok.com/dashboard/usage ; the editor's settings. No CLI command or API for reading subscription usage is documented (UNVERIFIED whether the terminal UI has one). | same |
| Extra usage | Extra Usage Credits, minimum $5, bought on the web, used after the weekly pool, expire one year after purchase. | https://docs.grok.com/grok/faq |
| Headless | `grok -p "<prompt>"`, `--output-format plain|json|streaming-json`, `-s/--session-id`, `-r/--resume`, `-c/--continue`, `--always-approve`. `grok agent stdio` runs the Agent Client Protocol. Cloud Agents API at `https://api.cursor.com/v1/agents` with a user or service-account API key. | https://docs.grok.com/build/cli/headless-scripting.md , https://docs.grok.com/build/cli/reference.md , https://docs.grok.com/build/agents-window/cloud-agent/api/endpoints.md |
| Auth on a remote or headless machine | Browser sign-in; `grok login --device-auth`, documented for SSH, containers and headless hosts; `XAI_API_KEY` for scripts, CI and headless automation; an external auth-provider command for corporate identity. Credentials sit in `~/.grok/auth.json` (mode 0600); the docs warn against copying it into shared directories. | https://docs.grok.com/build/enterprise.md , https://raw.githubusercontent.com/xai-org/grok-build/master/crates/codegen/xai-grok-pager/docs/user-guide/02-authentication.md |
| API price, best coding model | `grok-4.7`: $2.00 input / $0.50 cached / $6.00 output per million tokens under 200K prompt tokens; $4.00 / $1.00 / $12.00 at or above. | https://docs.grok.com/developers/models.md |
| Remote, mobile, cloud | Remote Control (`/remote`, Grok Build 2.0 or later): drive a session on your computer from Grok Build for iOS or another computer, with one-time device approval. Cloud send: `&` in the terminal UI or `grok cloud send -m "..."` hands the open session, including uncommitted work pushed to a temporary branch, to a cloud agent; `grok cloud list` and `grok cloud get`; the local session stays resumable. Cloud Agents with mobile, automations and an API. | https://docs.grok.com/build/features/remote-control.md , https://docs.grok.com/build/features/cloud-send.md |
| Third-party OAuth | "OAuth applications" let software act for a Grok Build user, but only for select partners, and the scopes exclude running cloud agents, using Grok Bot, and signing in to the CLI or SDK. There is no programme for spending a user's subscription pool from a third-party app. | https://docs.grok.com/build/agents-window/security/oauth-applications.md |

**Terms.** X-Subscription Consumer Terms of Service, SpaceX Super Intelligence LLC, last updated 2026-10-27, https://spacexsi.com/legal/x-subscription-terms-of-service (the copy on x.ai returned HTTP 403 to my fetcher): users may not share account credentials or make the account available to anyone else; may not rent, lease, lend or sell the service; may not scrape or extract data; SpaceXSI may apply rate limits. Cursor components are also under the Cursor Acceptable Use Policy (not read). Multiple accounts and third-party-hosted use are not addressed.

**Enforcement and news.** I found no reports of bans tied to Grok Build credentials in third-party tools.

### 1.4 Meta Muse Code

| Topic | Finding | Source |
|---|---|---|
| Plans | Everyday $5, High $15 (5x), Power $50 (20x), Maximum $200 (80x) per month. Everyday is described as 10 to 50 prompts every five hours. | https://dev.meta.ai/lp/muse-code/ |
| Limit windows | A five-hour limit and a weekly limit both apply, independent of the billing cycle. Contributor mode is on by default: more usage in exchange for letting Meta train on the content; it can be turned off (`--contributor-mode off`, `MUSE_CONTRIBUTOR_MODE`). | https://dev.meta.ai/docs/muse-code/subscriptions |
| How limits are shown | `muse usage` prints usage and reset times without starting a model turn. (A JSON flag is UNVERIFIED.) | same |
| Extra usage | None described: upgrade or wait. Extra API keys bill pay-as-you-go. | same |
| Headless | `muse exec "<prompt>"` with `--json` (JSON Lines), `--session-id`, `--prompt-file`, `--disable-approval`, `--yolo`; `muse export`. `muse serve` exposes a versioned session protocol with a TypeScript SDK (`@muse-code/sdk`). | https://dev.meta.ai/docs/muse-code/extending , https://dev.meta.ai/docs/muse-code/ |
| Auth on a remote or headless machine | Browser sign-in or an API key; the key always wins. For CI the docs say to supply `META_API_KEY`. No device-code flow is documented. The subscription covers only the key connected during CLI onboarding. | https://dev.meta.ai/docs/muse-code/auth |
| API price, best coding model | `muse-spark-1.3`: $1.25 input / $0.15 cached / $4.25 output per million tokens. Contributor variant: $0.10 / $0.002 / $0.20. | https://dev.meta.ai/docs/pricing-rate-limits |
| Remote, mobile, cloud | Session messaging between live local sessions on macOS and Linux. No cloud handoff, remote control or mobile feature is documented. | https://dev.meta.ai/docs/muse-code/ |

**Terms.** I could not open Meta's own terms page. A third-party tracker of the Meta Model API Terms reports: API keys may not be shared with a third party without Meta's written permission; a "Coding Harness Subscription" credential is for use with the coding harness and not for getting around usage limits or billing; and an exhibit titled "Hosted Platform Access" was added on 2026-10-02. All UNVERIFIED against Meta's page. https://conductatlas.com/platform/meta/llama-api-terms-of-service/no-sharing-of-meta-model-api-keys/ . The hosted-platform exhibit is the first thing to read with counsel, because it may speak directly to a service like VibeCloud.

## 2. Compliance matrix

| Vendor | Harness on the user's own machine | User-dedicated cloud container, user performs the official login | Server-side token reuse or proxy | Multi-account rotation to pass a limit | API key |
|---|---|---|---|---|---|
| OpenAI Codex | **Allowed.** Normal use; third-party GUIs on the user's machine are an explicit SIWC category (T3, OpenCode). [siwc] | **Grey** with the Codex CLI's own login: device-code and remote hosts are documented, but for the user's own or an enterprise's trusted machines, and the Terms of Use forbid making the account available to others. **Allowed** once VibeCloud is an approved SIWC app using the self-hosted VM flow. [auth] [siwc-full] [tou] | **Prohibited** outside SIWC: credential sharing clause; docs call `auth.json` a password and limit it to one machine; SIWC forbids `backend-api`. Inside SIWC, tokens stay in the user's host, not a shared server. [tou] [ci] [siwc-full] | **Grey, leaning prohibited.** SIWC expects several saved accounts and manual switching, but the Terms of Use forbid circumventing rate limits. [siwc-full] [tou] | **Allowed.** Documented as the default for automation. [auth] |
| Google Antigravity | **Allowed**, including a third-party UI over ACP and headless mode. [agy-terms] | **Grey.** Unmodified harness, headless mode and third-party UI are permitted, but credentials may not be used in third-party services outside the official runtime, and Google has suspended paying users over this. The docs steer headless use to API keys. Get written confirmation first. [agy-terms] [agy-install] [vb] | **Prohibited**, explicitly: tokens outside the runtime, and harness as a raw model proxy. [agy-terms] | **Prohibited** across users (pooling). One person rotating their own accounts is **Grey**: not addressed. [agy-terms] | **Allowed.** Gemini API key, Application Default Credentials or Cloud pay-as-you-go are the documented headless paths. [agy-install] [agy-payg] |
| SpaceXSI Grok Build / Cursor | **Allowed.** | **Grey.** Device-code login is documented for containers and remote hosts, but the terms forbid making the account available to anyone else and the docs warn against copying `auth.json`. No third-party programme exists. [grok-ent] [x-terms] | **Prohibited** in effect by the credential-sharing clause; **Grey** in that no clause names proxies. [x-terms] | **Grey.** Not addressed. | **Allowed.** `XAI_API_KEY` is the documented choice for scripts, CI and headless use; the Cloud Agents API takes a user API key. [grok-ent] |
| Meta Muse Code | **Allowed.** | **Grey**, UNVERIFIED: no device flow is documented, CI is pointed at API keys, and the subscription is bound to the key from CLI onboarding. [muse-auth] [muse-subs] | **Prohibited** per the tracked terms (no key sharing; harness credential only in the harness). UNVERIFIED on Meta's page. [meta-terms] | **Grey.** Not addressed; the tracked terms bar using the credential to get around usage limits. [meta-terms] | **Allowed.** `META_API_KEY`, pay-as-you-go. [muse-auth] |

Citations: [siwc] https://learn.chatgpt.com/docs/sign-in-with-chatgpt.md · [siwc-full] https://developers.openai.com/siwc/llms-full.txt · [auth] https://learn.chatgpt.com/docs/auth · [ci] https://learn.chatgpt.com/docs/auth/ci-cd-auth.md · [tou] https://openai.com/policies/row-terms-of-use/ · [agy-terms] https://antigravity.google/terms · [agy-install] https://antigravity.google/docs/install?tab=cli · [agy-payg] https://antigravity.google/docs/pay-as-you-go/ · [vb] https://venturebeat.com/orchestration/google-clamps-down-on-antigravity-malicious-usage-cutting-off-openclaw-users · [grok-ent] https://docs.grok.com/build/enterprise.md · [x-terms] https://spacexsi.com/legal/x-subscription-terms-of-service · [muse-auth] https://dev.meta.ai/docs/muse-code/auth · [muse-subs] https://dev.meta.ai/docs/muse-code/subscriptions · [meta-terms] https://conductatlas.com/platform/meta/llama-api-terms-of-service/no-sharing-of-meta-model-api-keys/

What this means for the planned features:

- "Add and manage your coding-agent subscriptions, see usage": fine as a registry of accounts and a meter, as long as VibeCloud never holds the tokens.
- "Hold multiple accounts and switch seamlessly when a five-hour or weekly limit hits": this is the feature most likely to breach terms. Automatic rotation exists to get past a rate limit, which OpenAI's terms forbid in general words and which Google would treat as pooling if the accounts belong to different people. A manual switch between accounts the same person owns is defensible; automatic rotation is not something I can mark allowed for any vendor.
- "Run agent swarms in cloud containers using the actual harnesses": the harness requirement matches Google's terms and OpenAI's direction. The open point is whose credential runs it: API key (allowed everywhere), SIWC (OpenAI, on approval), or a subscription login inside a VibeCloud container (grey everywhere).

## 3. Recommended architecture

### 3.1 Three run modes, chosen per vendor

**Mode A: local bridge (default, allowed everywhere).** The `vibecloud` CLI runs on the user's machine, starts the official harness there, and relays its event stream to VibeCloud's web GUI and phone view over an outbound connection. Credentials never leave the machine. This is the same shape as T3 Code and as each vendor's own remote control.

| Vendor | Control surface the bridge speaks | Session resume |
|---|---|---|
| Codex | `codex app-server` over stdio (threads, turns, approvals, streamed deltas, rate limits). The ACP site lists Codex CLI as supported through an adapter. | `thread/resume`, `codex exec resume <id>` |
| Antigravity | `agy acp` over stdio, or `agy -p --output-format stream-json --input-format stream-json` | `--conversation <id>` |
| Grok Build | `grok agent stdio` (ACP), or `grok -p --output-format streaming-json` | `-s/--session-id`, `-r` |
| Muse Code | `muse serve` with `@muse-code/sdk`, or `muse exec --json` (no official ACP listing) | `--session-id` |

Alongside the bridge, link to the vendor's own remote control where it exists rather than rebuilding it: Codex remote connections and mobile, Antigravity Remote Control, Grok Build Remote Control.

**Mode B: cloud container on an API key (allowed everywhere).** One container per user, the official harness binary, the user's own API key injected as an environment variable from a per-user secret store: `CODEX_API_KEY`, `GEMINI_API_KEY` (with `modelProvider: "gemini"`) or Google Cloud credentials, `XAI_API_KEY`, `META_API_KEY`. Swarms run here without touching subscription terms. Show cost from token counts in the JSON event streams and the price tables above.

**Mode C: cloud container on a subscription (per vendor, only where sanctioned).**

- OpenAI: become a SIWC plan-usage app. The user signs in on their own device, the credential file goes to their VibeCloud host, each host gets its own `ext_agent_host_id`, and Codex app-server runs with the SIWC access token against the Responses API. Until approval, offer Mode A and Mode B for Codex. If the product owner accepts grey risk in the meantime, the least-bad variant is the user running `codex login --device-auth` themselves in a web terminal inside their own single-tenant container, with one `auth.json` per container on a user-keyed encrypted volume that VibeCloud's control plane never reads. That is my inference from the docs, not something OpenAI has said is permitted for a third-party host.
- Google: do not offer subscription login in VibeCloud containers without written confirmation from Google. Offer instead (1) Mode A with Remote Control, (2) Google's own Remote Agents, launched from the user's CLI with `agy --remote-agent`, (3) Mode B.
- Grok Build: offer Mode A, Mode B, and Grok's own cloud agents (`grok cloud send`, or the Cloud Agents API with the user's API key). Subscription device-code login in a VibeCloud container stays grey.
- Muse Code: Mode A and Mode B only.

### 3.2 Start local, continue in cloud

Move the work, not the session:

1. The local agent (through the VibeCloud MCP tool or CLI) pushes the branch plus uncommitted and untracked changes to a temporary branch, the way Grok's cloud send does, leaving out git-ignored and credential-named files.
2. It writes a short handoff note (goal, state, next steps) into the repository or the VibeCloud task record. AGENTS.md and `.agents/skills` travel with the repository.
3. The cloud side starts a fresh harness session in Mode B or C, primed with the note. Vendor session files and tokens are not copied.
4. Coming back: the cloud run ends in a branch or pull request; the local agent fetches it.

Use the vendor's handoff when the user stays inside one vendor: Grok `grok cloud send`, Antigravity `agy --remote-agent`, Codex Work in > Cloud. Codex cannot hand a running chat to its cloud environment, so there is nothing to integrate there beyond starting a cloud task.

### 3.3 Messaging the agent from a phone

- VibeCloud's own phone view talks to the bridge (Mode A) or the container (Modes B and C).
- Deep-link to vendor apps where they are better: ChatGPT mobile for Codex, the Antigravity Remote Control dashboard as an installed web app, Grok Build for iOS, Grok Bot's mobile app.

### 3.4 Accounts and limits

- Store per account: vendor, plan label, a display identifier, the run mode, and where the credential lives (always "on your machine", "in your container volume", or "API key in your secret store"). No token on shared servers.
- Several accounts per vendor are allowed in the UI when the user states they own each one (for example personal and work). Switching is a user action.
- When a limit hits, present in this order: time to reset; the vendor's extra-usage option (ChatGPT credits, Google AI credits, Grok Extra Usage Credits); continue on an API key; continue the task on another vendor's harness; switch account manually.

### 3.5 Reading usage for the meter

| Vendor | Source of the meter | Quality |
|---|---|---|
| Codex (CLI login, Modes A and C-device) | app-server `account/rateLimits/read`, then `account/rateLimits/updated` notifications: `usedPercent`, `windowDurationMins`, `resetsAt` per bucket, `planType`, `credits`. | Good: two windows with reset times. |
| Codex (SIWC) | No usage endpoint documented. Detect 429 `subscription_sharing_usage_limit_exceeded`; link to https://chatgpt.com/settings/usage. | Limit-hit only. |
| Antigravity | Install a status-line command (`statusLine` in `~/.gemini/antigravity-cli/settings.json`) that forwards the `quota` object (`remaining_fraction`, `reset_time`, `reset_in_seconds` per bucket) and `plan_tier` to the bridge. Headless `json` output carries a per-run `usage` object. | Good while an interactive session runs; whether headless runs fire the status line is UNVERIFIED. |
| Grok Build | None documented for the subscription pool. Link to https://grok.com/dashboard/usage; detect limit errors. With an API key, use the cost-tracking API (https://docs.grok.com/developers/cost-tracking.md, not read in detail). | Link-out only. |
| Muse Code | Run `muse usage` and parse it. | Fair; output format UNVERIFIED. |
| Any API key | Sum tokens from the JSON event stream and multiply by the price table. | Exact for cost. |

## 4. The integration package

One package, four parts.

**1. Remote MCP server** at a single URL such as `https://mcp.vibecloud.example/mcp`:

- Streamable HTTP only (Antigravity rejects the old HTTP+SSE transport).
- OAuth 2.1 with PKCE (S256); Protected Resource Metadata (RFC 9728) at `/.well-known/oauth-protected-resource`; resource indicators (RFC 8707); `iss` in authorization responses (RFC 9207); Client ID Metadata Documents first, Dynamic Client Registration as fallback (ChatGPT prefers the former and supports the latter; Antigravity tries a manual client ID, then metadata documents, then dynamic registration).
- Serve both the 2025-11-25 revision (initialize handshake) and the 2026-07-28 revision (stateless requests, `server/discover`). Use the tasks extension for long operations such as provisioning and deploys, and `input_required` results for confirmations. Deterministic tool order.
- Tools (suggested): create or list projects, start a cloud run, hand off the current work, deploy, read logs and status, open the hosted GUI link.
- Optional UI resources (`ui://`) for ChatGPT and Antigravity, which both render MCP Apps.

**2. Skill**: `.agents/skills/vibecloud/SKILL.md` following the Agent Skills specification (`name`, `description`, body under 500 lines), already linked by vibestack into each agent's directory.

**3. AGENTS.md block**: a short managed section saying when to use the VibeCloud tools and the handoff rule. Codex, Antigravity, Grok Build and Muse Code all read AGENTS.md.

**4. CLI**: `vibecloud` (`npx` runnable): `vibecloud init` writes every agent's MCP config and skill links for the current repository; `vibecloud bridge` runs Mode A; `vibecloud handoff` does section 3.2.

Lowest-friction install per agent:

| Agent | One command or one click | Notes and source |
|---|---|---|
| Codex CLI, ChatGPT desktop app, IDE extension (shared config) | `codex mcp add vibecloud --url https://mcp.vibecloud.example/mcp` then `codex mcp login vibecloud` | https://learn.chatgpt.com/docs/extend/mcp.md |
| Codex as a plugin | `codex plugin marketplace add <owner>/<repo>`, then install from the Plugins directory. Plugin = `plugin.json` + `skills/` + `mcp.json`. Plugins with hooks are not eligible for the public directory. | https://developers.openai.com/plugins/build/plugins.md |
| ChatGPT web and mobile | chatgpt.com/plugins > plus > Add custom MCP server > URL; later, submit to the ChatGPT Directory for one-click install. | https://developers.openai.com/plugins/deploy/connect-chatgpt.md , https://developers.openai.com/plugins/build/auth.md |
| Antigravity CLI and app | `agy plugin install https://github.com/<owner>/<repo>` (plugin carries `mcp_config.json`, skills and hooks), or `vibecloud init` writing `.agents/mcp_config.json` with `"serverUrl"`; authenticate in `/mcp`. | https://antigravity.google/docs/mcp/ , https://antigravity.google/docs/skills/ |
| Grok Build terminal UI | `grok mcp add --transport http vibecloud https://mcp.vibecloud.example/mcp` (OAuth opens on first use; `--scope project` writes `.grok/config.toml`). It also reads `.mcp.json` and `.cursor/mcp.json`. | https://docs.grok.com/build/features/mcp-servers.md |
| Grok Build Agents Window (former Cursor) | One click: `cursor://anysphere.cursor-deeplink/mcp/install?name=vibecloud&config=<base64 of the mcp.json entry>` | https://docs.grok.com/build/agents-window/mcp/install-links.md |
| Grok Bot | Plugin link `https://x.ai/bot/plugin/<plugin-id>` once a plugin is published; prompt link `grokbot://app/v1/prompt?text=...` | https://docs.grok.com/grok-bot/deep-links.md |
| Muse Code | `vibecloud init` adds `mcp_servers.vibecloud` (`transport: "streamable_http"`, `url`) to `~/.config/muse/settings.json`; then `muse mcp login vibecloud`. No add command is documented. | https://dev.meta.ai/docs/muse-code/extending |
| Droid, T3 Code | Not researched; T3 Code drives the harnesses above, so their configs apply. UNVERIFIED. | |

Hooks, where VibeCloud wants a session-start nudge (vibestack already writes these for worktrees): Codex `.codex/hooks.json` (`SessionStart` and others); Antigravity `.agents/hooks.json` (`SessionStart` can return `injectSteps`); Grok Build `.grok/hooks/` and, for the Agents Window, `.cursor/hooks.json`; Muse Code `.muse/hooks.json`. Sources: https://learn.chatgpt.com/docs/hooks.md , https://antigravity.google/docs/hooks/ , https://docs.grok.com/build/features/skills-plugins-marketplaces.md , https://dev.meta.ai/docs/muse-code/extending .

## Cross-vendor standards

| Standard | State on 2026-12-02 | Use for VibeCloud | Source |
|---|---|---|---|
| MCP | Current revision 2026-07-28 (previous 2025-11-25). Now stateless: no initialize handshake or session header, `server/discover` required, `subscriptions/listen` for change notifications. Server-initiated requests are replaced by multi-round-trip results (`resultType: "input_required"`), which is how elicitation now works. Tasks moved to an official extension (`tasks/get`, `tasks/update`). Other official extensions: Skills over MCP, MCP Apps. Deprecated: Roots, Sampling, Logging, HTTP+SSE, and Dynamic Client Registration in favour of Client ID Metadata Documents. | The one integration every agent here can install. | https://modelcontextprotocol.io/specification/2026-07-28/changelog.md , https://modelcontextprotocol.io/specification/2026-07-28/basic/authorization.md |
| AGENTS.md | Stewarded by the Agentic AI Foundation under the Linux Foundation; nearest file wins. Read by Codex, Antigravity (with GEMINI.md), Grok Build and Muse Code (with CLAUDE.md). | Instruction block. | https://agents.md/ , https://antigravity.google/docs/rules/ , https://dev.meta.ai/docs/muse-code/configuration |
| Agent Skills | `SKILL.md` with required `name` and `description`; optional `scripts/`, `references/`, `assets/`. `.agents/skills` is the shared project location for Antigravity and Muse Code; Grok Build documents `.grok/skills` and `~/.agents/skills`. Codex's project path was not re-read today (UNVERIFIED; its marketplace file lives under `.agents/plugins/`). | One skill for all. | https://agentskills.io/specification |
| ACP (Agent Client Protocol) | JSON-RPC over stdio between a client (editor or GUI) and an agent. stdio is the only defined transport; a remote transport over Streamable HTTP is still a proposal. Session resume is stabilised. Listed agents include Codex CLI (through an adapter), Cursor (Grok Build), Gemini CLI, Factory Droid and OpenCode; Antigravity (`agy acp`) and Grok Build (`grok agent stdio`) document it themselves; Muse Code has no official listing. | The bridge and containers speak ACP locally and carry it to the web GUI over VibeCloud's own transport. | https://agentclientprotocol.com/overview/introduction , https://agentclientprotocol.com/get-started/agents.md , https://agentclientprotocol.com/protocol/v2/transports.md |
| A2A | Version 1.0, hosted by the Linux Foundation; agent-to-agent, complementary to MCP. | Not needed for the first release; relevant only if VibeCloud exposes its swarms as callable agents. | https://a2a-protocol.org/latest/ |

## 5. Risks and open questions

1. **Hosted subscription use is unsanctioned today for every vendor.** OpenAI has a programme but VibeCloud is not in it; Google, SpaceXSI and Meta have none. Action: file the SIWC interest form; ask Google, SpaceXSI and Meta in writing whether a user-dedicated container running the unmodified official CLI with the user's own login is permitted.
2. **Google has enforced.** The February 2026 suspensions hit paying subscribers and appeals were slow. A VibeCloud feature that gets users suspended is a product risk even if the reading of the terms is arguable.
3. **Automatic account rotation.** No vendor permits it; two have language against it. Decide whether the product ships manual switching only.
4. **Swarms on a subscription** burn a five-hour or weekly allowance in minutes and look like the heavy automated use that triggered Google's crackdown. Swarms belong on API keys or vendor cloud agents.
5. **Meta's terms were not read first-hand**, and an exhibit on hosted platform access reportedly exists. Read it before designing anything for Muse Code beyond Mode A and API keys.
6. **The X-Subscription terms were read on spacexsi.com**; the x.ai copy blocked the fetcher, and the Cursor Acceptable Use Policy was not read.
7. **Plan names and prices are moving.** Grok's plan names changed during 2026 (SuperGrok and X Premium+ to Plus, Premium, Super, Ultra); Google's Ultra has two tiers with an inconsistently printed table; OpenAI's Pro has three price points. Keep plan labels as data, not code.
8. **Antigravity stores login in the OS keyring.** A Linux container needs a Secret Service provider for subscription login; API-key mode avoids this.
9. **Codex device-code login is beta** and must be enabled per account or by a workspace admin; Business workspaces may block it or force a login method.
10. **Codex app-server over WebSocket is experimental**, and non-loopback listeners are unauthenticated by default during rollout. Keep app-server on stdio inside the bridge or container and never expose it.
11. **Usage meters are uneven**: only Codex has a documented API. The Antigravity status-line route and `muse usage` parsing need a spike; Grok has nothing to read.
12. **MCP client support for the 2026-07-28 revision is unknown per agent** (UNVERIFIED). Serve both revisions and test each client.
13. **Contributor mode in Muse Code is on by default** and sends user content to training. VibeCloud should surface this and default containers to off.
14. **Data leaving the machine on handoff**: pushing uncommitted work to a temporary branch can carry secrets that are not git-ignored (Grok's own docs warn about this). The handoff tool needs a secret scan and an explicit confirmation.
15. **This research read summaries of pages**, not raw text. Any figure that will appear in the product (prices, limits) and any clause that a decision rests on should be re-read at the source.
