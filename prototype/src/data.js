/*
  Sample data for the prototype: one studio, three projects, one of them mid-build.
  Money is integer cents unless a field name ends in Rate (cents per unit, fractional).
  Tones used everywhere: "ok" done or healthy, "run" working, "wait" needs a person, "fail" broken, "off" nothing yet.
*/
const VC_MARKUP = 0.2;

const VC_VENDORS = {
  claude: { name: "Claude", harness: "Claude Code", short: "Cl", windows: "5-hour and weekly", usageSource: "status line" },
  codex: { name: "Codex", harness: "Codex CLI", short: "Cx", windows: "5-hour and weekly", usageSource: "app-server" },
  antigravity: { name: "Antigravity", harness: "agy", short: "Ag", windows: "5-hour and weekly", usageSource: "status line" },
  grok: { name: "Grok Build", harness: "grok", short: "Gk", windows: "weekly", usageSource: "vendor page" },
  muse: { name: "Muse", harness: "muse", short: "Mu", windows: "5-hour and weekly", usageSource: "muse usage" },
};

/* The public price list. provider is list price in dollars; the page adds the markup as its own column. */
const VC_PRICES = [
  { group: "Build", item: "Container, 4 vCPU and 8 GB", unit: "hour", provider: 0.036, via: "boat.dev" },
  { group: "Build", item: "Container, 8 vCPU and 16 GB", unit: "hour", provider: 0.072, via: "boat.dev" },
  { group: "Build", item: "Mac runner", unit: "minute", provider: 0.08, via: "hosted macOS" },
  { group: "Build", item: "Windows runner", unit: "minute", provider: 0.008, via: "hosted Windows" },
  { group: "Build", item: "Simulator or emulator session", unit: "minute", provider: 0.1, via: "hosted devices" },
  { group: "Build", item: "Browser session", unit: "hour", provider: 0.018, via: "boat.dev" },
  { group: "Build", item: "Cache", unit: "GB-month", provider: 0.015, via: "Cloudflare R2" },
  { group: "Build", item: "Repository", unit: "GB-month", provider: 0.5, via: "Cloudflare Artifacts" },
  { group: "Build", item: "Repository operations", unit: "thousand", provider: 0.15, via: "Cloudflare Artifacts" },
  { group: "Run", item: "Requests", unit: "million", provider: 0.3, via: "Cloudflare Workers" },
  { group: "Run", item: "Compute", unit: "million CPU ms", provider: 0.02, via: "Cloudflare Workers" },
  { group: "Run", item: "Database requests", unit: "million", provider: 0.15, via: "Cloudflare Durable Objects" },
  { group: "Run", item: "Database active time", unit: "thousand GB-seconds", provider: 0.0125, via: "Cloudflare Durable Objects" },
  { group: "Run", item: "Database reads", unit: "million rows", provider: 0.001, via: "Cloudflare Durable Objects" },
  { group: "Run", item: "Database writes", unit: "million rows", provider: 1.0, via: "Cloudflare Durable Objects" },
  { group: "Run", item: "Database storage", unit: "GB-month", provider: 0.2, via: "Cloudflare Durable Objects" },
  { group: "Run", item: "Files", unit: "GB-month", provider: 0.015, via: "Cloudflare R2" },
  { group: "Run", item: "File writes", unit: "million", provider: 4.5, via: "Cloudflare R2" },
  { group: "Run", item: "File reads", unit: "million", provider: 0.36, via: "Cloudflare R2" },
  { group: "Run", item: "Logs", unit: "GB ingested", provider: 0.25, via: "Cloudflare" },
  { group: "Run", item: "Log storage", unit: "GB-month", provider: 0.1, via: "Cloudflare" },
  { group: "Run", item: "App", unit: "month", provider: 0.02, via: "Cloudflare Workers" },
  { group: "Run", item: "Custom domain", unit: "month", provider: 0.1, via: "Cloudflare" },
  { group: "Service or Postgres", item: "CPU", unit: "vCPU-month", provider: 20.0, via: "Railway" },
  { group: "Service or Postgres", item: "Memory", unit: "GB-month", provider: 10.0, via: "Railway" },
  { group: "Service or Postgres", item: "Disk", unit: "GB-month", provider: 0.15, via: "Railway" },
  { group: "Service or Postgres", item: "Egress", unit: "GB", provider: 0.05, via: "Railway" },
  { group: "Think", item: "Inference, your subscription or key", unit: "", provider: 0, via: "your vendor", own: true },
  { group: "Think", item: "Inference, metered on our key", unit: "vendor list price", provider: null, via: "Anthropic, OpenAI, Google" },
];
/* What a container costs the user, in cents per hour: its price-list row plus the markup. */
const VC_RATE = (item, perHour) => Math.round(VC_PRICES.find((p) => p.item === item).provider * perHour * (1 + VC_MARKUP) * 1e6) / 1e4;
const VC_RATES = { "4 vCPU, 8 GB": VC_RATE("Container, 4 vCPU and 8 GB", 1), "8 vCPU, 16 GB": VC_RATE("Container, 8 vCPU and 16 GB", 1), "M4, 8 cores": VC_RATE("Mac runner", 60), "Windows, 4 cores": VC_RATE("Windows runner", 60) };

const VC_SEED = {
  ui: {
    project: "harbor", rail: false, drawer: null, dialog: null, dialogArg: null, focus: null,
    thread: "root", buildMode: "build", draft: "", prompt: "",
    prdSection: "booking", prdEdit: false, specFile: "booking", specRule: null, specView: "stories",
    designVersion: 4, pin: 2, reviewName: "", reviewDraft: "", reviewMode: "comment",
    runsTab: "checks", run: "r-482", device: "ios",
    shipTab: "hosting", env: "production", shipTarget: "ios",
    repoTab: "changes", change: "t4",
    agentsTab: "accounts", connectAgent: "claude", connectWhere: "local",
    keyDraft: "", prefsTab: "notify", adminTab: "keys", newKey: { kind: "percent", percent: 50, capCents: 5000, uses: 25, label: "" },
    signinStep: "choose", onboardStep: 1, newProject: { name: "", prompt: "", start: "browser" },
  },

  me: { name: "Mara Okafor", email: "mara@tidewater.example", signedIn: true, staff: true },
  org: { name: "Tidewater Studio", plan: "Builder", seats: 3 },

  vendors: VC_VENDORS,

  /* where: "local" = the vendor's own harness on a paired computer, signed in by its owner; "box" = the same harness in a cloud box only that person signs in to;
     "key" = an API key the user holds, used in cloud containers; "metered" = VibeCloud buys inference at list price plus markup. */
  accounts: [
    { id: "a1", vendor: "claude", label: "Mara, Max", where: "local", device: "MacBook Pro",
      windows: [{ name: "5 hours", used: 0.78, resetsMin: 128 }, { name: "Week", used: 0.46, resetsMin: 4380 }] },
    { id: "a2", vendor: "codex", label: "Mara, ChatGPT Pro", where: "local", device: "MacBook Pro",
      windows: [{ name: "Week", used: 0.31, resetsMin: 6100 }] },
    { id: "a3", vendor: "antigravity", label: "Mara, AI Ultra", where: "local", device: "Studio Mac mini",
      windows: [{ name: "5 hours", used: 0.12, resetsMin: 210 }, { name: "Week", used: 0.08, resetsMin: 6100 }] },
    { id: "a4", vendor: "claude", label: "Studio API key", where: "key", device: "Cloud containers", spentCents: 1420, capCents: 5000, windows: [] },
    { id: "a5", vendor: "codex", label: "VibeCloud metered", where: "metered", device: "Cloud containers", spentCents: 0, capCents: 2500, windows: [] },
    { id: "a6", vendor: "claude", label: "Mara, work seat", where: "box", device: "Cloud box",
      windows: [{ name: "5 hours", used: 0.22, resetsMin: 204 }, { name: "Week", used: 0.35, resetsMin: 7300 }] },
  ],
  /* When a limit hits, new work goes to the first account in order that still has room. */
  failover: { order: ["a1", "a2", "a3", "a6", "a4", "a5"], lastSwitch: { from: "a1", to: "a2", thread: "Deposit and refund rules", minutesAgo: 190 } },
  /* The three ways an agent thinks, and which vendors permit each (PRD, "Vendor terms"). */
  ways: [
    { id: "local", name: "My machine", icon: "desktop", billed: "Your subscription", adds: "0%", note: "", open: Object.keys(VC_VENDORS) },
    { id: "box", name: "My cloud box", icon: "cloud", billed: "Your subscription", adds: "0%", note: "The box bills as a container", open: ["claude"] },
    { id: "key", name: "A key", icon: "key", billed: "Your key, or ours at list price", adds: `0% or ${VC_MARKUP * 100}%`, note: "", open: Object.keys(VC_VENDORS) },
  ],
  /* Connecting an agent from its terminal: the device code, what to type per vendor, and what to say first. */
  connect: {
    code: "HBRK-4471", link: "vibecloud.example/device",
    says: ["Build a booking page for my yoga studio with class passes", "Run the checks and give me the preview link", "What has this project cost this month?"],
    installs: {
      claude: { cmd: "/plugin install vibecloud", sign: ">", or: "Claude Desktop: Settings, Connectors, add VibeCloud" },
      codex: { cmd: "vibecloud connect codex", sign: "$", or: "ChatGPT: add the VibeCloud app" },
      antigravity: { cmd: "vibecloud connect antigravity", sign: "$" },
      grok: { cmd: "vibecloud connect grok", sign: "$" },
      muse: { cmd: "vibecloud connect muse", sign: "$" },
    },
    heavy: [["pnpm install", "ok", 3], ["pnpm check", "run", 131], ["pnpm build", "off", 0]],
  },
  bridges: [
    { id: "b1", name: "MacBook Pro", os: "macOS", online: true, sessions: 3, lastSeenMin: 0 },
    { id: "b2", name: "Studio Mac mini", os: "macOS", online: true, sessions: 0, lastSeenMin: 2 },
  ],

  /* sample names the project that the flat project-level collections below (goal to repo) belong to. Every other project keeps only its chat, under chats.
     A project deleted from its repository page waits in deleted, with daysLeft, until it is restored or the days run out. */
  sample: "harbor",
  projects: [
    { id: "harbor", name: "Harbor Booking", client: "Port of Astoria", running: 3, waiting: 2, spentCents: 2146, url: "book.portofastoria.example", targets: ["web", "ios", "android"],
      spine: { chat: ["run", "3 working"], prd: ["wait", "3 out of step with the specs"], specs: ["run", "checking"], design: ["wait", "2 open comments"], runs: ["run", "check running"], ship: ["ok", "production healthy"] } },
    { id: "fieldnotes", name: "Fieldnotes", client: "Tidewater", running: 0, waiting: 1, spentCents: 611, capCents: 750, url: "fieldnotes.vibecloud.example", targets: ["ios", "android"],
      spine: { chat: ["wait", "1 approval"], prd: ["ok", "in step"], specs: ["ok", "all proved"], design: ["ok", "approved"], runs: ["ok", "last check passed"], ship: ["off", "not deployed"] } },
    { id: "ledgerline", name: "Ledgerline", client: "Tidewater", running: 0, waiting: 0, spentCents: 427, url: "ledger.tidewater.example", targets: ["web"],
      spine: { chat: ["ok", "idle"], prd: ["ok", "in step"], specs: ["ok", "all proved"], design: ["ok", "approved"], runs: ["ok", "last check passed"], ship: ["ok", "production healthy"] } },
  ],
  deleted: [],

  /* One chat per project. "root" is the coordinator; every other thread is a chat it started and manages.
     startedMin and endedMin are minutes ago; a thread with no endedMin is still open. */
  goal: { text: "Ship the Port of Astoria pilot by Friday", done: 2, total: 7 },
  threads: [
    { id: "t1", title: "Drag a stay to another berth", state: "working", account: "a1", container: "hb-2", branch: "berth-drag", costCents: 38, startedMin: 46, summary: "Drag a stay on the calendar to a berth that fits; no stay can overlap after a move.", diff: [184, 22] },
    { id: "t2", title: "Deposit and refund rules", state: "waiting", account: "a2", container: "hb-3", branch: "deposits", costCents: 51, startedMin: 190, summary: "Needs your call: refund the deposit in full up to 48 hours before arrival, or prorate?", diff: [96, 8] },
    { id: "t3", title: "iOS build for TestFlight", state: "working", account: "a4", container: "hb-6", branch: "main", costCents: 62, startedMin: 9, summary: "Archive running on a Mac runner; upload follows.", diff: [0, 0] },
    { id: "t4", title: "Harbormaster daily report", state: "review", account: "a1", container: "hb-4", branch: "daily-report", costCents: 44, startedMin: 260, endedMin: 95, summary: "Arrivals, departures and unpaid deposits on one page, with a print view.", diff: [312, 40] },
    { id: "t7", title: "Android internal track", state: "working", account: "a4", container: "hb-5", branch: "main", costCents: 9, startedMin: 6, summary: "Building the app bundle; emulator smoke test queued.", diff: [0, 0] },
    { id: "t5", title: "Import NOAA tide tables", state: "done", account: "a3", container: null, branch: "tides", costCents: 27, startedMin: 1500, endedMin: 1440, summary: "Merged. Tide height shows on every arrival.", diff: [140, 3] },
    { id: "t6", title: "Fix double booking on back-to-back stays", state: "done", account: "a1", container: null, branch: "fix-overlap", costCents: 19, startedMin: 2900, endedMin: 2840, summary: "Merged. The model found it: checkout day could be booked twice.", diff: [28, 11] },
  ],
  /* What is running now: agents, the sub-agents they started, and commands, each on the box it runs in.
     A command that is a check or an app build names it (run, build) and ends when that does; any other ends after `ends` seconds. */
  activity: [
    { id: "x1", thread: "t1", kind: "agent", label: "Claude Code", where: "MacBook Pro", state: "run", secs: 2760 },
    { id: "x2", thread: "t1", kind: "subagent", label: "Explore: pointer and touch drag handlers", where: "MacBook Pro", state: "ok", secs: 94, parent: "x1" },
    { id: "x3", thread: "t1", kind: "command", label: "pnpm check", where: "hb-2", state: "run", secs: 131, parent: "x1", detail: "proof 41 of 58", run: "r-482" },
    { id: "x4", thread: "t1", kind: "command", label: "pnpm exec playwright test berth-drag", where: "hb-2", state: "wait", secs: 0, parent: "x1", detail: "queued behind check", ends: 35 },
    { id: "x5", thread: "t3", kind: "agent", label: "Claude Code", where: "hb-6", state: "run", secs: 540 },
    { id: "x6", thread: "t3", kind: "command", label: "xcodebuild archive -scheme HarborBooking", where: "mac-1", state: "run", secs: 242, parent: "x5", detail: "Archive", build: "b-14" },
    { id: "x7", thread: "t7", kind: "agent", label: "Claude Code", where: "hb-5", state: "run", secs: 360 },
    { id: "x8", thread: "t7", kind: "command", label: "./gradlew bundleRelease", where: "hb-5", state: "run", secs: 118, parent: "x7", detail: "Bundle", build: "b-9" },
    { id: "x9", thread: "t2", kind: "agent", label: "Codex CLI", where: "MacBook Pro", state: "wait", secs: 11400, detail: "waiting on you" },
  ],
  messages: {
    root: [
        { from: "me", text: "/goal Ship the Port of Astoria pilot by Friday. Dale needs the harbormaster report and both phone apps." },
        { from: "agent", text: "Seven pieces of work. Five can run now in parallel; iOS and Android builds follow the report.", plan: ["t6", "t5", "t4", "t1", "t2", "t3", "t7"] },
        { from: "agent", text: "Tide tables and the double-booking fix are merged. The daily report is ready for you to look at.", card: { kind: "review", thread: "t4" } },
        { from: "me", text: "Start the store builds now, don't wait for me on the report." },
        { from: "agent", text: "Started both. The Claude subscription is at 78% of its 5-hour window; when it fills, the next thread opens on Codex.", card: { kind: "limit", account: "a1" } },
        { from: "agent", card: { kind: "inbox" } },
    ],
    t1: [
        { from: "agent", text: "Dragging a stay now updates the berth and keeps its dates. I added a rule: a stay may only move to a berth long enough for the boat." },
        { from: "agent", text: "Check is running. Simulation passed; 41 of 58 proof obligations done." },
    ],
    t2: [
        { from: "agent", text: "The PRD says deposits are refundable \"with reasonable notice\". I need a number to write the rule." },
        { from: "agent", text: "Refund the deposit in full up to 48 hours before arrival, or prorate by days of notice?", card: { kind: "question", options: ["Full refund up to 48 hours", "Prorate by days of notice"] } },
    ],
    t3: [{ from: "agent", text: "Signing with the Port of Astoria team certificate. Archive is compiling; upload to TestFlight follows." }],
    t4: [
        { from: "agent", text: "The report lists today's arrivals, departures and unpaid deposits. Preview is live." },
        { from: "agent", text: "All checks passed. 2 new rules, all proved.", card: { kind: "review", thread: "t4" } },
    ],
    t7: [{ from: "agent", text: "Bundle is building. I'll run the smoke test on a Pixel 9 emulator, then upload to the internal track." }],
    t5: [{ from: "agent", text: "Merged. Tide height at arrival shows on each booking." }],
    t6: [{ from: "agent", text: "Merged. Checkout day is now free for the next arrival, and the rule that proves it is in the booking spec." }],
  },
  /* What waits on the person. A spend approval names the one cap it sets. */
  inbox: [
    { id: "i1", project: "harbor", thread: "t2", kind: "question", title: "Deposit refund rule", detail: "Full refund up to 48 hours before arrival, or prorate?", stepUp: false, done: false, minutesAgo: 14 },
    { id: "i2", project: "harbor", thread: "t4", kind: "deploy", title: "Deploy the daily report to production", detail: "book.portofastoria.example, 2 new rules proved, preview approved by Rin", stepUp: true, done: false, minutesAgo: 31 },
    { id: "i3", project: "fieldnotes", thread: null, kind: "spend", capCents: 2000, title: "Raise the Fieldnotes cap to $20.00", detail: "$6.11 of $7.50 spent. Builds pause at the cap", stepUp: true, done: false, minutesAgo: 205 },
  ],

  /* The chats of the other projects, by project id: the same goal, threads, activity and messages as above. */
  chats: {
    fieldnotes: {
      goal: null, activity: [],
      threads: [
        { id: "f2", title: "Photos on a note", state: "done", account: "a1", container: null, branch: "photos", costCents: 41, startedMin: 1620, endedMin: 1500, summary: "Merged. Photos queue offline with their note.", diff: [212, 14] },
        { id: "f1", title: "Queue notes offline and sync", state: "done", account: "a2", container: null, branch: "offline-queue", costCents: 58, startedMin: 3100, endedMin: 2950, summary: "Merged. Notes written off the dock sync when signal returns.", diff: [348, 31] },
      ],
      messages: {
        root: [
          { from: "me", text: "Crews lose signal on the outer docks. Queue notes offline and sync them when it returns, photos included." },
          { from: "agent", text: "Both pieces are merged. The first iOS and Android builds wait on the spend cap." },
          { from: "agent", card: { kind: "inbox" } },
        ],
        f1: [{ from: "agent", text: "Merged. A note written with no signal is queued and sent in order when the phone is back online." }],
        f2: [{ from: "agent", text: "Merged. Photos wait in the same queue as their note." }],
      },
    },
    ledgerline: {
      goal: null, activity: [],
      threads: [
        { id: "l1", title: "Moorage statements as PDF", state: "done", account: "a1", container: null, branch: "statements", costCents: 33, startedMin: 4500, endedMin: 4380, summary: "Merged. Each invoice has a statement to download.", diff: [176, 9] },
      ],
      messages: {
        root: [
          { from: "me", text: "Boaters ask for a statement of what they have paid. Add one to each invoice." },
          { from: "agent", text: "Merged and live on ledger.tidewater.example." },
        ],
        l1: [{ from: "agent", text: "Merged. The statement lists every payment and refund on the invoice." }],
      },
    },
  },

  /* PRD sections and the stories they are linked to, both ways. sync: "ok" in step, "prd" the PRD moved since the spec, "spec" the spec moved since the PRD, "none" no story yet. */
  prd: [
    { id: "overview", title: "What this is", sync: "ok", stories: [],
      body: "The Port of Astoria runs 240 slips from a paper ledger and a shared inbox. Harbor Booking lets a boater reserve a berth that fits their boat, pay a deposit, and show up. The harbormaster sees the day on one screen." },
    { id: "berths", title: "Berths", sync: "ok", stories: [["berths", "Fit a boat to a berth"]],
      body: "Each berth has a length, a beam and a depth. A boat fits a berth only if it is no longer, wider or deeper than the berth allows. Berths can be taken out of service for repairs." },
    { id: "booking", title: "Booking a stay", sync: "ok", stories: [["booking", "Book a berth"], ["booking", "Move a stay"]],
      body: "A stay has an arrival and a departure date. No two stays may occupy the same berth on the same night. Checkout day is free for the next arrival. The harbormaster can move a stay to another berth that fits." },
    { id: "deposits", title: "Deposits and refunds", sync: "prd", stories: [["payments", "Hold a deposit"]],
      body: "A booking is held for 15 minutes while the boater pays a deposit of one night. Deposits are refundable with reasonable notice. Refunds never exceed what was paid." },
    { id: "report", title: "Harbormaster daily report", sync: "spec", stories: [["reports", "Run the day"]],
      body: "One page each morning: arrivals, departures, and bookings with an unpaid deposit." },
    { id: "notify", title: "Reminders", sync: "none", stories: [],
      body: "Boaters get a reminder the day before arrival with the berth number and tide at arrival." },
  ],
  /* A spec's diagram draws its states; an edge names the rule [story, rule] that guards it, and below sends it under the chain. */
  specs: [
    { id: "berths", path: "spec/berths/index.md", title: "Berths", prd: ["berths"],
      diagram: { states: ["In service", "Out of service"], start: 0, edges: [
        { from: 0, to: 0, label: "reserve", guard: "boat fits", rule: [0, 0] },
        { from: 0, to: 1, label: "close", guard: "repairs", rule: [0, 1] },
        { from: 1, to: 0, label: "reopen", below: true },
      ] },
      stories: [
      { title: "Fit a boat to a berth", as: "As a boater, I want only berths my boat fits, so that I never arrive to a slip I can't use.", rules: [
        { title: "A boat fits a berth no shorter, narrower or shallower than it", kind: "law", state: "ok", quint: "pure def fits(boat: Boat, berth: Berth): bool =\n  boat.length <= berth.length and boat.beam <= berth.beam and boat.draft <= berth.depth" },
        { title: "A berth out of service takes no new stay", kind: "always", state: "ok", quint: "pure def canReserve(b: Berth): bool = b.inService" },
      ] },
    ] },
    { id: "booking", path: "spec/booking/index.md", title: "Booking", prd: ["booking"],
      diagram: { states: ["Free", "Held", "Booked", "Checked out"], start: 0, edges: [
        { from: 0, to: 1, label: "hold", guard: "fits, no overlap", rule: [0, 0] },
        { from: 1, to: 2, label: "pay", guard: "deposit paid" },
        { from: 2, to: 3, label: "check out", guard: "after 1 night", rule: [0, 2] },
        { from: 1, to: 0, label: "lapse", guard: "15 min unpaid" },
        { from: 2, to: 2, label: "move", guard: "fits, dates kept", rule: [1, 0] },
        { from: 3, to: 0, label: "free", guard: "checkout day", rule: [0, 1], below: true },
      ] },
      stories: [
      { title: "Book a berth", as: "As a boater, I want to reserve a berth for my dates, so that a slip is waiting when I arrive.", rules: [
        { title: "No two stays share a berth on the same night", kind: "always", state: "ok", quint: "pure def alwaysNoOverlap(m: Marina): bool =\n  m.stays.every(a => m.stays.every(b => a.id == b.id or a.berth != b.berth or not(overlaps(a, b))))" },
        { title: "Checkout day is free for the next arrival", kind: "law", state: "ok", quint: "pure def overlaps(a: Stay, b: Stay): bool = a.arrive < b.depart and b.arrive < a.depart" },
        { title: "A stay is at least one night", kind: "always", state: "ok", quint: "pure def alwaysAtLeastOneNight(m: Marina): bool = m.stays.every(s => s.arrive < s.depart)" },
        { title: "A berth can be fully booked", kind: "sometimes", state: "ok", quint: "pure def sometimesFull(m: Marina): bool = m.free == 0" },
      ] },
      { title: "Move a stay", as: "As the harbormaster, I want to move a stay to another berth, so that I can clear a slip for repairs.", rules: [
        { title: "A stay moves only to a berth the boat fits", kind: "transition", state: "run", quint: "pure def canMove(m: Marina, stay: int, to: int): bool =\n  fitsBerth(m, stay, to) and not(taken(m, to, stay))" },
        { title: "Moving a stay never changes its dates", kind: "step", state: "run", quint: "pure def stepMoveKeepsDates(before: Marina, after: Marina): bool = sameDates(before, after)" },
      ] },
    ] },
    { id: "payments", path: "spec/payments/index.md", title: "Payments", prd: ["deposits"],
      diagram: { states: ["Lapsed", "Held", "Paid", "Refunded"], start: 1, edges: [
        { from: 1, to: 0, label: "lapse", guard: "15 min unpaid", rule: [0, 0] },
        { from: 1, to: 2, label: "pay", guard: "one night" },
        { from: 2, to: 3, label: "refund", guard: "at most paid", rule: [0, 1] },
      ] },
      stories: [
      { title: "Hold a deposit", as: "As a boater, I want my berth held while I pay, so that nobody takes it mid-checkout.", rules: [
        { title: "An unpaid hold lapses after 15 minutes", kind: "transition", state: "ok", quint: "pure def canLapse(b: Booking, minutes: int): bool = b.status == Held and minutes >= 15" },
        { title: "A refund never exceeds what was paid", kind: "always", state: "ok", quint: "pure def alwaysRefundWithinPaid(b: Booking): bool = 0 <= b.refunded and b.refunded <= b.paid" },
      ] },
    ] },
    { id: "reports", path: "spec/reports/index.md", title: "Reports", prd: ["report"],
      diagram: { states: ["Upcoming", "Arriving", "In berth", "Departing"], start: 0, edges: [
        { from: 0, to: 1, label: "arrival day", guard: "listed once", rule: [0, 0] },
        { from: 1, to: 2, label: "check in", guard: "deposit paid", rule: [0, 1] },
        { from: 2, to: 3, label: "departure day" },
      ] },
      stories: [
      { title: "Run the day", as: "As the harbormaster, I want today's arrivals, departures and unpaid deposits on one page.", rules: [
        { title: "Every stay arriving today is on the report exactly once", kind: "law", state: "sim", quint: "pure def lawArrivalsListedOnce(m: Marina, day: int): bool =\n  arrivals(m, day).length() == m.stays.select(s => s.arrive == day).length()" },
        { title: "A paid booking is never listed as unpaid", kind: "always", state: "ok", quint: "pure def alwaysPaidNotListed(m: Marina): bool = unpaid(m).every(b => b.paid < b.deposit)" },
      ] },
    ] },
  ],
  /* The prototype a client reviews. Pins are placed in percent of the canvas. */
  design: {
    versions: [{ n: 4, minutesAgo: 95, by: "Claude Code", note: "Report page, print view" }, { n: 3, minutesAgo: 1500, by: "Claude Code", note: "Tide at arrival" }, { n: 2, minutesAgo: 4300, by: "Codex CLI", note: "Checkout with deposit" }, { n: 1, minutesAgo: 8700, by: "Claude Code", note: "Berth calendar" }],
    share: { on: true, url: "review.vibecloud.example/r/astoria-7fk2", expires: "never", views: 14 },
    reviewers: [{ name: "Dale Whitcombe", org: "Port of Astoria", lastSeenMin: 38, verdict: "changes" }, { name: "Rin Takeda", org: "Port of Astoria", lastSeenMin: 1300, verdict: "approved" }],
    comments: [
      { n: 1, x: 14, y: 24, by: "Dale Whitcombe", text: "Can unpaid deposits sort to the top? That's who I call first.", state: "sent", thread: "t4", minutesAgo: 38 },
      { n: 2, x: 68, y: 22, by: "Dale Whitcombe", text: "We say \"slip\", not \"berth\", on anything a boater sees.", state: "open", thread: null, minutesAgo: 36 },
      { n: 3, x: 80, y: 74, by: "Rin Takeda", text: "Print view is exactly right.", state: "resolved", thread: null, minutesAgo: 1300 },
    ],
  },

  /* Checks. A running one carries plan: how long each stage takes and how it ends, so it finishes by itself. */
  runs: [
    { id: "r-482", title: "Drag a stay to another berth", thread: "t1", trigger: "push", state: "run", secs: 131, costCents: 1, cacheHit: 0.96, box: "hb-2",
      plan: [["ok", 3], ["ok", 2], ["ok", 4], ["ok", 22], ["ok", 6], ["ok", 9], ["ok", 121, "58 of 58"], ["ok", 24, "12 journeys"], ["ok", 20, "no broken state"], ["ok", 6, "berth-drag.harbor.preview"]].map(([end, secs, note = ""]) => ({ end, secs, note })),
      stages: [["restore", "ok", 3, "snapshot + 212 MB from cache"], ["gen", "ok", 2, ""], ["model", "ok", 4, "4 specs"], ["simulate", "ok", 22, "48,000 traces"], ["replay", "ok", 6, ""], ["types", "ok", 9, ""], ["proof", "run", 85, "41 of 58"], ["tests", "wait", 0, ""], ["explore", "wait", 0, ""], ["preview", "wait", 0, ""]] },
    { id: "r-481", title: "Harbormaster daily report", thread: "t4", trigger: "push", state: "ok", secs: 214, costCents: 1, cacheHit: 0.91, box: "hb-4",
      stages: [["restore", "ok", 3, ""], ["gen", "ok", 2, ""], ["model", "ok", 4, ""], ["simulate", "ok", 31, ""], ["replay", "ok", 7, ""], ["types", "ok", 11, ""], ["proof", "ok", 96, "64 of 64"], ["tests", "ok", 28, "12 journeys"], ["explore", "ok", 26, "no broken state"], ["preview", "ok", 6, "daily-report.harbor.preview"]] },
    { id: "r-480", title: "Deposit and refund rules", thread: "t2", trigger: "push", state: "fail", secs: 58, costCents: 1, cacheHit: 0.97, box: "hb-3",
      stages: [["restore", "ok", 2, ""], ["gen", "ok", 2, ""], ["model", "ok", 4, ""], ["simulate", "fail", 19, "a refund exceeded the amount paid after a lapsed hold"], ["replay", "off", 0, ""], ["types", "off", 0, ""], ["proof", "off", 0, ""], ["tests", "off", 0, ""], ["explore", "off", 0, ""], ["preview", "off", 0, ""]] },
    { id: "r-479", title: "Import NOAA tide tables", thread: "t5", trigger: "merge", state: "ok", secs: 187, costCents: 1, cacheHit: 0.88, box: "hb-1",
      stages: [["restore", "ok", 4, ""], ["gen", "ok", 2, ""], ["model", "ok", 4, ""], ["simulate", "ok", 24, ""], ["replay", "ok", 6, ""], ["types", "ok", 10, ""], ["proof", "ok", 71, "52 of 52"], ["tests", "ok", 30, ""], ["explore", "ok", 26, ""], ["preview", "ok", 10, "production"]] },
  ],
  devices: [
    { id: "ios", name: "iPhone 17", kind: "iOS Simulator", state: "ok", secs: 96, by: "Claude Code", steps: ["Open app", "Pick dates 12 to 14 Dec", "Choose slip C-14", "Pay deposit (test card)", "See confirmation"], costCents: 19 },
    { id: "android", name: "Pixel 9", kind: "Android Emulator", state: "wait", secs: 0, by: "Claude Code", steps: ["Open app", "Pick dates", "Choose slip", "Pay deposit", "See confirmation"], costCents: 0 },
    { id: "browser", name: "Chromium", kind: "Browser use", state: "ok", secs: 41, by: "Codex CLI", steps: ["Open preview", "Sign in as harbormaster", "Open daily report", "Print view"], costCents: 1 },
    { id: "desktop", name: "macOS desktop", kind: "Computer use", state: "off", secs: 0, by: "", steps: [], costCents: 0 },
  ],

  /* Hosting: what is live, per environment. */
  envs: [
    { id: "production", name: "Production", url: "book.portofastoria.example", state: "ok", version: "v41", deployedMin: 1500, by: "Mara Okafor" },
    { id: "preview-t4", name: "Preview: daily report", url: "daily-report.harbor.preview.vibecloud.example", state: "ok", version: "v42-rc", deployedMin: 24, by: "Claude Code", expiresDays: 6 },
    { id: "preview-t1", name: "Preview: berth drag", url: "berth-drag.harbor.preview.vibecloud.example", state: "run", version: "v43-rc", deployedMin: 0, by: "Claude Code", expiresDays: 7 },
  ],
  resources: [
    { kind: "Frontend", what: "Static assets", detail: "412 files, 3.1 MB", state: "ok", monthCents: 0, icon: "globe" },
    { kind: "Backend", what: "Worker", detail: "163k requests, 5 ms median", state: "ok", monthCents: 8, icon: "bolt" },
    { kind: "Database", what: "SQLite", detail: "212 MB, 1.4M rows written", state: "ok", monthCents: 173, icon: "db" },
    { kind: "Cache", what: "Key-value", detail: "38,000 reads", state: "ok", monthCents: 2, icon: "cache" },
    { kind: "Files", what: "Object storage", detail: "1.4 GB", state: "ok", monthCents: 3, icon: "box" },
    { kind: "Domain", what: "book.portofastoria.example", detail: "certificate renews itself", state: "ok", monthCents: 12, icon: "link" },
  ],
  traffic: [22, 31, 28, 40, 38, 52, 47, 61, 58, 66, 73, 70, 84, 79],
  deploys: [
    { v: "v41", what: "Import NOAA tide tables", minutesAgo: 1500, by: "Mara Okafor", state: "live" },
    { v: "v40", what: "Fix double booking on back-to-back stays", minutesAgo: 2900, by: "Mara Okafor", state: "ok" },
    { v: "v39", what: "Checkout with deposit", minutesAgo: 4300, by: "Jonas Lind", state: "ok" },
  ],
  secrets: [{ name: "STRIPE_SECRET_KEY", env: "Production", setMin: 12000 }, { name: "STRIPE_WEBHOOK_SECRET", env: "Production", setMin: 12000 }, { name: "NOAA_TOKEN", env: "All", setMin: 1600 }],
  targets: [
    { id: "web", name: "Web", icon: "globe", state: "ok", status: "Live", detail: "book.portofastoria.example", needs: [] },
    { id: "pwa", name: "Installable web app", icon: "phone", state: "ok", status: "Live", detail: "Add to Home Screen, offline shell", needs: [] },
    { id: "ios", name: "iOS", icon: "apple", state: "run", status: "Build 14 archiving", detail: "TestFlight, then App Store", needs: [["Apple Developer membership", true], ["App Store Connect API key", true], ["App record created", true], ["Privacy answers", true]] },
    { id: "android", name: "Android", icon: "android", state: "run", status: "Bundle building", detail: "Internal track", needs: [["Play Console account", true], ["Play API access", true], ["App record created", true], ["12 testers for 14 days", true]] },
    { id: "macos", name: "macOS", icon: "desktop", state: "off", status: "Not set up", detail: ".app in a .dmg, notarized", needs: [["Developer ID certificate", false]] },
    { id: "windows", name: "Windows", icon: "desktop", state: "off", status: "Not set up", detail: ".exe installer", needs: [["Signing identity", false]] },
  ],
  /* App builds. A running one carries its phases ([name, seconds]), where it is in them, the target it belongs to and what it reads when done. */
  builds: [
    { id: "b-14", target: "ios", owner: "ios", n: 14, state: "run", secs: 242, costCents: 39, where: "mac-1", step: "Archive", phases: [["Archive", 290], ["Sign", 12], ["Upload", 30]], phase: 0, phaseSecs: 242, done: "In TestFlight, 6 testers" },
    { id: "b-13", target: "ios", n: 13, state: "ok", secs: 598, costCents: 96, where: "mac-1", step: "In TestFlight, 6 testers" },
    { id: "b-9", target: "android", owner: "android", n: 9, state: "run", secs: 118, costCents: 1, where: "hb-5", step: "Bundle", phases: [["Bundle", 150], ["Sign", 8], ["Upload", 20]], phase: 0, phaseSecs: 118, done: "Internal track, 4 testers" },
    { id: "b-8", target: "android", n: 8, state: "ok", secs: 301, costCents: 2, where: "hb-5", step: "Internal track, 4 testers" },
  ],

  /* Containers. rate is what the user pays, in cents per hour: the price list plus the markup, and 0 while asleep. */
  containers: [
    { id: "hb-2", role: "Agent workspace", size: "4 vCPU, 8 GB", state: "busy", thread: "t1", idleSecs: 0, billedSecs: 2760, rate: VC_RATES["4 vCPU, 8 GB"], start: "snapshot", startSecs: 4 },
    { id: "hb-3", role: "Agent workspace", size: "4 vCPU, 8 GB", state: "ready", thread: "t2", idleSecs: 410, billedSecs: 11400, rate: VC_RATES["4 vCPU, 8 GB"], start: "snapshot", startSecs: 3 },
    { id: "hb-4", role: "Agent workspace", size: "4 vCPU, 8 GB", state: "hibernated", thread: "t4", idleSecs: 0, billedSecs: 6900, rate: 0, start: "snapshot", startSecs: 4, asleepMin: 61 },
    { id: "hb-5", role: "Android build", size: "8 vCPU, 16 GB", state: "busy", thread: "t7", idleSecs: 0, billedSecs: 360, rate: VC_RATES["8 vCPU, 16 GB"], start: "snapshot", startSecs: 5 },
    { id: "hb-6", role: "Agent workspace", size: "4 vCPU, 8 GB", state: "busy", thread: "t3", idleSecs: 0, billedSecs: 540, rate: VC_RATES["4 vCPU, 8 GB"], start: "warm pool", startSecs: 1 },
    { id: "mac-1", role: "Mac runner", size: "M4, 8 cores", state: "busy", thread: "t3", idleSecs: 0, billedSecs: 242, rate: VC_RATES["M4, 8 cores"], start: "pool", startSecs: 12 },
    { id: "hb-7", role: "Warm spare", size: "4 vCPU, 8 GB", state: "ready", thread: null, idleSecs: 95, billedSecs: 95, rate: VC_RATES["4 vCPU, 8 GB"], start: "snapshot", startSecs: 4 },
    { id: "hb-1", role: "Agent workspace", size: "4 vCPU, 8 GB", state: "hibernated", thread: "t5", idleSecs: 0, billedSecs: 9100, rate: 0, start: "cold", startSecs: 48, asleepMin: 1440 },
  ],
  rates: VC_RATES,
  containerPolicy: { idleMin: 10, keepDays: 7, warmSpares: 1, maxParallel: 8 },
  sweeps: [
    { minutesAgo: 61, what: "Put hb-4 to sleep after 10 idle minutes", savedCents: 4 },
    { minutesAgo: 1440, what: "Put hb-1 to sleep after 10 idle minutes", savedCents: 104 },
    { minutesAgo: 2880, what: "Deleted 3 previews older than 7 days", savedCents: 0 },
    { minutesAgo: 4320, what: "Deleted 2 containers asleep for 7 days", savedCents: 0 },
    { minutesAgo: 4320, what: "Expired 1.8 GB of build cache unused for 14 days", savedCents: 3 },
  ],

  cache: {
    hitRate: 0.94, savedMin: 412, sizeMb: 6840, capMb: 20480, monthCents: 12,
    kinds: [
      { name: "Installed packages", what: "node_modules image", sizeMb: 2210, hits: 318, keepDays: 14, restoreSecs: 3 },
      { name: "Package store", what: "pnpm store", sizeMb: 1730, hits: 41, keepDays: 30, restoreSecs: 9 },
      { name: "Build outputs", what: "Turborepo cache", sizeMb: 960, hits: 1204, keepDays: 14, restoreSecs: 1 },
      { name: "Proof and model results", what: "Quint and Dafny", sizeMb: 310, hits: 877, keepDays: 30, restoreSecs: 1 },
      { name: "Browsers", what: "Playwright Chromium, WebKit", sizeMb: 890, hits: 96, keepDays: 30, restoreSecs: 4 },
      { name: "Mobile toolchains", what: "Gradle, CocoaPods", sizeMb: 740, hits: 22, keepDays: 30, restoreSecs: 6 },
    ],
    week: [0.81, 0.88, 0.9, 0.93, 0.92, 0.95, 0.94],
  },

  repo: {
    clone: "https://git.vibecloud.example/tidewater/harbor-booking.git", sizeMb: 48, mirror: { on: false, target: "github.com/tidewater/harbor-booking" },
    commits: [
      { id: "e4b7a10", what: "Sort unpaid deposits to the top of the report", by: "Claude Code", thread: "t4", minutesAgo: 24 },
      { id: "8d1f2c4", what: "Add the harbormaster daily report with a print view", by: "Claude Code", thread: "t4", minutesAgo: 95 },
      { id: "c0a93be", what: "Show tide height at arrival on each booking", by: "agy", thread: "t5", minutesAgo: 1500 },
      { id: "71be0a2", what: "Free the checkout day for the next arrival", by: "Claude Code", thread: "t6", minutesAgo: 2900 },
      { id: "3f6a7d9", what: "Hold a berth for 15 minutes while the deposit is paid", by: "Codex CLI", thread: "t2", minutesAgo: 4300 },
    ],
    files: [["spec/", "4 areas, 5 stories, 12 rules"], ["apps/app/", "React, 62 files"], ["apps/api/", "Worker, 18 files"], ["packages/ui/", "24 components"], ["prototype/", "version 4"], ["alchemy.run.ts", "deploy"]],
    changeFiles: [["spec/reports/index.md", 96, 0], ["apps/app/src/report/DailyReport.tsx", 118, 0], ["apps/app/src/report/print.css", 41, 0], ["apps/api/src/report.vibe", 57, 12], ["apps/app/src/nav.tsx", 0, 28]],
  },

  /* Billing. Every line keeps what the provider charged (costCents) and the markup apart; spentCents is their sum with each line's markup rounded.
     daily ends today, the 2nd: its last two days and the projects' spentCents each add up to spentCents. */
  billing: {
    month: "December", day: 2, spentCents: 3184, capCents: 10000, balanceCents: 1896, autoTopUp: { on: true, belowCents: 500, amountCents: 2500 },
    planCents: 1500, planIncludedCents: 500, markup: VC_MARKUP, key: null, keyOff: { provider: 0, markup: 0 }, redeemed: [],
    lines: [
      { cat: "Containers", what: "Agent and build boxes", qty: "98 hours", costCents: 353, icon: "box" },
      { cat: "Mac runners", what: "iOS builds", qty: "171 minutes", costCents: 1368, icon: "desktop" },
      { cat: "Devices", what: "Simulator and emulator sessions", qty: "14 minutes", costCents: 140, icon: "phone" },
      { cat: "Checks", what: "Container time for 212 checks", qty: "14.7 hours", costCents: 106, icon: "runs" },
      { cat: "Hosting", what: "Requests, compute, database", qty: "2 apps", costCents: 635, icon: "globe" },
      { cat: "Storage", what: "Cache, files, repositories", qty: "11.2 GB", costCents: 31, icon: "cache" },
      { cat: "Inference", what: "Studio API key, your own bill", qty: "$14.20 at Anthropic", costCents: 0, own: true, icon: "agents" },
      { cat: "Domains", what: "Custom hostnames", qty: "2", costCents: 20, icon: "link" },
    ],
    daily: [190, 122, 264, 408, 0, 0, 88, 176, 240, 330, 140, 0, 0, 96, 210, 284, 316, 402, 0, 0, 268, 446, 512, 478, 560, 0, 0, 884, 1406, 1778],
    invoices: [["November", 9612, "paid"], ["October", 3890, "paid"], ["September", 2204, "paid"]],
    topUps: [{ minutesAgo: 190, cents: 2500, how: "Automatic" }, { minutesAgo: 2900, cents: 2500, how: "Automatic" }, { minutesAgo: 20000, cents: 2500, how: "Card ending 4242" }],
    fixed: [{ what: "Custom hostnames, 2", cents: 24 }],
  },
  prices: VC_PRICES,
  plans: [
    { id: "trial", name: "Trial", price: 0, per: "30 days", gives: ["$5 of usage", "No card", "Stops at zero"] },
    { id: "builder", name: "Builder", price: 15, per: "builder / month", gives: ["$5 of usage each month", "Unlimited projects and client reviewers"] },
  ],

  team: [
    { name: "Mara Okafor", email: "mara@tidewater.example", role: "Owner", lastMin: 0 },
    { name: "Jonas Lind", email: "jonas@tidewater.example", role: "Developer", lastMin: 55 },
    { name: "Priya Raman", email: "priya@tidewater.example", role: "Developer", lastMin: 1300 },
    { name: "Ana Souza", email: "ana@tidewater.example", role: "Billing", lastMin: 7000 },
  ],
  roles: [["Owner", "Everything, including deleting the organization"], ["Admin", "Members, secrets, domains, production"], ["Developer", "Build, preview, request production"], ["Billing", "Usage, cards, invoices, caps"], ["Reviewer", "Comment on shared prototypes, no account"]],
  /* The record: who did what, when and from which channel (web, phone, telegram, agent, staff). Kept 12 months. */
  audit: [
    { icon: "key", what: "Set NOAA_TOKEN for All", by: "Jonas Lind", channel: "web", minutesAgo: 1600 },
    { icon: "shield", what: "Approved deleting 3 old previews", by: "Mara Okafor", channel: "phone", minutesAgo: 2880 },
    { icon: "team", what: "Ana Souza: Billing", by: "Mara Okafor", channel: "web", minutesAgo: 7100 },
    { icon: "key", what: "Set STRIPE_WEBHOOK_SECRET for Production", by: "Mara Okafor", channel: "web", minutesAgo: 12000 },
    { icon: "eye", what: "Staff opened Usage for a billing question", by: "VibeCloud support", channel: "staff", minutesAgo: 30200 },
  ],
  reviewers: [{ name: "Dale Whitcombe", org: "Port of Astoria", project: "Harbor Booking", lastMin: 38 }, { name: "Rin Takeda", org: "Port of Astoria", project: "Harbor Booking", lastMin: 1300 }],

  prefs: {
    channels: [{ id: "push", name: "This phone", on: true }, { id: "telegram", name: "Telegram", on: true }, { id: "email", name: "Email", on: false }],
    phones: [{ name: "iPhone", pairedDays: 38 }], telegram: "@mara_okafor",
    quiet: { on: true, from: "22:00", to: "07:00" },
    approve: { production: "ask", spendCents: 500, stores: "ask", deletes: "ask", previews: "auto", secrets: "ask" },
    passkeys: [{ name: "MacBook Pro Touch ID", addedDays: 40 }, { name: "iPhone Face ID", addedDays: 38 }],
  },

  /* Staff console. */
  keys: [
    { code: "VC-FRIENDS-9Q2M", kind: "unlimited", label: "Design partners", capCents: 20000, uses: 8, limit: 12, expires: "2027-06-30", state: "active" },
    { code: "VC-LAUNCH-50", kind: "percent", percent: 50, label: "Launch week", capCents: 0, uses: 214, limit: 500, expires: "2027-01-15", state: "active" },
    { code: "VC-EDU-30", kind: "percent", percent: 30, label: "Students", capCents: 0, uses: 61, limit: 1000, expires: "2027-08-31", state: "active" },
    { code: "VC-PILOT-ASTORIA", kind: "unlimited", label: "Port of Astoria pilot", capCents: 10000, uses: 1, limit: 1, expires: "2027-03-01", state: "revoked" },
  ],
  tenants: [
    { name: "Tidewater Studio", plan: "Builder", builders: 3, monthCents: 3184, costCents: 2653, containers: 6, flag: "" },
    { name: "Northlight Labs", plan: "Builder", builders: 7, monthCents: 18420, costCents: 15350, containers: 14, flag: "" },
    { name: "kite.dev", plan: "Trial", builders: 1, monthCents: 480, costCents: 1940, containers: 2, flag: "egress spike" },
    { name: "Brightwater Co-op", plan: "Key: Design partners", builders: 2, monthCents: 0, costCents: 6120, containers: 3, flag: "" },
  ],
  platform: { tenants: 412, activeContainers: 287, monthRevenueCents: 2184000, monthCostCents: 1702000, sweptToday: 96 },
};
