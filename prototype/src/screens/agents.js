(() => {
  const { ui, esc } = VC;
  VC_SEED.accounts.push({ id: "a6", vendor: "claude", label: "Mara, work seat", where: "box", device: "Cloud box", state: "ok", threads: 0,
    windows: [{ name: "5 hours", used: 0.22, resetsMin: 204 }, { name: "Week", used: 0.35, resetsMin: 7300 }] });
  VC_SEED.failover.order = ["a1", "a2", "a3", "a6", "a4"];
  VC_SEED.ui.addAccount = { step: 1, vendor: null, way: null, bridge: "b1", keyKind: "own", key: "", capCents: 2500, code: false };
  VC_SEED.ui.agentsAsk = null;
  VC_SEED.ui.pairCode = "TIDE-4827";
  VC.css(`
.agents-picks { display: grid; gap: 0.75rem; grid-template-columns: repeat(auto-fit, minmax(min(12rem, 100%), 1fr)); }
.agents-off { cursor: not-allowed; }
.card.pick.agents-off:hover { border-color: var(--border); }
.agents-off > :not(.agents-why) { opacity: 0.45; }
.agents-dim { opacity: 0.25; }
.agents-path { display: flex; flex-direction: column; }
.agents-node { display: flex; align-items: center; gap: 0.75rem; min-width: 0; }
.agents-hop { display: flex; align-items: center; gap: 0.75rem; min-height: 2.75rem; min-width: 0; }
.agents-line { width: 1.5rem; align-self: stretch; position: relative; flex: none; }
.agents-line::before { content: ""; position: absolute; left: 50%; top: 0.3rem; bottom: 0.3rem; border-left: 1.5px solid var(--input); }
.agents-line::after { content: ""; position: absolute; left: calc(50% + 0.75px); bottom: 0.3rem; width: 0.4rem; height: 0.4rem; border-right: 1.5px solid var(--input); border-bottom: 1.5px solid var(--input); transform: translate(-50%, -15%) rotate(45deg); }
.agents-end { width: 1.5rem; height: 1.5rem; border-radius: 6px; display: inline-flex; align-items: center; justify-content: center; flex: none; background: var(--muted); }
.agents-turns { display: flex; gap: 0.375rem; align-items: flex-end; }
.agents-turn { display: flex; flex-direction: column; gap: 0.375rem; min-width: 0; }
.agents-turn > i { display: block; height: 0.5rem; border-radius: 1rem; background: var(--foreground); position: relative; }
.agents-turn.next > i { background: var(--brand); }
.agents-turn > i > b { position: absolute; top: -0.3rem; bottom: -0.3rem; width: 2px; border-radius: 1px; background: var(--warn); }
.agents-link { border: 0; background: none; padding: 0; color: var(--brand); text-align: left; min-width: 0; }
.agents-link:hover { text-decoration: underline; }
.agents-code { letter-spacing: 0.08em; }
.agents-foot { margin-top: auto; }
`);

  const WAYS = {
    local: { name: "My machine", icon: "desktop", step: "Connect", runs: (v) => `${v.harness} on a computer you paired`, bills: "Your subscription", markup: () => "0%" },
    box: { name: "My cloud box", icon: "cloud", step: "Sign in", runs: (v) => `${v.harness}, unmodified, in a container only you use`, bills: "Your subscription", markup: () => "0%" },
    key: { name: "A key", icon: "key", step: "Key", runs: () => "A cloud container", bills: "Your key, or metered", markup: (pct) => `0% or ${pct}%` },
    metered: { name: "Metered", icon: "meter" },
  };
  const TERMS = { claude: ["local", "box", "key"], codex: ["local", "key"], antigravity: ["local", "key"], grok: ["local", "key"], muse: ["local", "key"] };
  const WINDOWS = { claude: ["5 hours", "Week"], codex: ["5 hours", "Week"], antigravity: ["Day"], grok: [], muse: ["Plan"] };
  const LENGTH = { "5 hours": 300, Week: 10080, Day: 1440, Plan: 43200 };
  const COMPUTERS = [["ThinkPad X1", "Linux"], ["Mac Studio", "macOS"], ["Surface Laptop", "Windows"]];
  const chevron = (up) => `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${up ? "M6 15l6-6 6 6" : "M6 9l6 6 6-6"}"/></svg>`;
  const MINUS = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" aria-hidden="true"><path d="M5 12h14"/></svg>`;

  const account = (s, id) => s.accounts.find((a) => a.id === id);
  const subscription = (a) => a.where === "local" || a.where === "box";
  const full = (a) => (a.windows.length ? a.windows.some((w) => w.used >= 1) : a.capCents != null && a.spentCents >= a.capCents);
  const left = (min) => (min >= 1440 ? `${Math.floor(min / 1440)}d ${Math.floor((min % 1440) / 60)}h` : ui.dur(Math.max(0, min) * 60));
  const percent = (s) => Math.round(s.billing.markup * 100);
  const place = (s, a) => (subscription(a) ? `${s.vendors[a.vendor].harness} on ${a.where === "box" ? "your cloud box" : a.device}` : a.device);
  const detail = (s, a) => (a.where === "box" ? `${s.vendors[a.vendor].harness}, unmodified` : place(s, a));
  const asksFirst = (s, i) => {
    const a = account(s, s.failover.order[i]);
    return subscription(a) && s.failover.order.slice(0, i).some((id) => subscription(account(s, id)) && account(s, id).vendor === a.vendor);
  };
  const soonest = (s) => s.failover.order.map((id) => account(s, id)).filter((a) => a.windows.length)
    .map((a) => ({ a, w: a.windows.reduce((best, w) => (w.used >= 1 && w.resetsMin > best.resetsMin ? w : best), a.windows[0]) }))
    .sort((x, y) => x.w.resetsMin - y.w.resetsMin)[0];
  const stepper = (act, cents, label) => `<span class="row tight"><button type="button" class="btn icon sm" id="${act}-down" data-act="${act}" data-dir="-1" aria-label="Lower ${label}"${cents <= 100 ? " disabled" : ""}>${MINUS}</button><span class="nowrap">${ui.money(cents)}</span><button type="button" class="btn icon sm" id="${act}-up" data-act="${act}" data-dir="1" aria-label="Raise ${label}">${ui.icon("plus", 14)}</button></span>`;

  const usage = (s, a) => {
    if (a.windows.length) return a.windows.map((w, i) => `<div class="stack tight"><div class="row between small"><span>${esc(w.name)}</span><span class="num">${Math.round(w.used * 100)}%</span></div>
        ${ui.meter(w.used, 1, w.used >= 1 ? "fail" : w.used > 0.75 ? "warn" : "", `${w.name} window used`)}
        <span class="tiny quiet">resets in <span class="num" data-tick="reset-${a.id}-${i}">${left(w.resetsMin)}</span></span></div>`).join("");
    if (a.capCents != null) return `<div class="stack tight"><div class="row between small"><span>${ui.money(a.spentCents)}</span><span class="quiet">of ${ui.money(a.capCents)}</span></div>
        ${ui.meter(a.spentCents, a.capCents, a.spentCents >= a.capCents ? "fail" : a.spentCents / a.capCents > 0.75 ? "warn" : "", "Spend against its monthly cap")}
        <span class="tiny quiet">${a.where === "metered" ? `list price + ${percent(s)}%` : `${a.last4 ? `key ••••${esc(a.last4)}, ` : ""}0% markup`}</span></div>`;
    return ui.btn(`Usage at ${s.vendors[a.vendor].name}`, "toast", { size: "sm", icon: "link", data: { text: `${s.vendors[a.vendor].name} reports no limits to its harness: its own usage page opens` } });
  };

  const card = (s, a) => {
    const way = WAYS[a.where];
    const bridge = a.where === "local" ? s.bridges.find((b) => b.name === a.device) : null;
    return `<article class="card stack">
      <div class="row top">${ui.mark(a.vendor, "lg")}<div class="stack tight grow"><strong class="clip">${esc(a.label)}</strong>
        <span class="row tight small">${ui.icon(way.icon, 14)}<span class="nowrap">${way.name}</span></span>
        <span class="row tight small quiet">${a.where === "local" ? ui.dot(bridge ? (bridge.online ? "ok" : "off") : "wait", bridge ? (bridge.online ? "online" : "offline") : "not paired") : ""}<span class="clip">${esc(detail(s, a))}</span></span></div></div>
      ${usage(s, a)}
      <div class="row between agents-foot"><span class="row tight small">${ui.dot(a.threads ? "run" : "off", a.threads ? "working" : "idle")}<span class="num">${a.threads}</span><span class="quiet">${a.threads === 1 ? "thread" : "threads"}</span></span>
        ${ui.btn("Remove", "open-dialog", { kind: "ghost", size: "sm", label: `Remove ${a.label}`, data: { name: "agents-remove", arg: a.id } })}</div>
    </article>`;
  };

  const accounts = (s) => `<div class="grid">${s.accounts.map((a) => card(s, a)).join("")}</div>
    <p class="row wrap small quiet"><strong>Warm</strong><span class="row tight">${ui.icon("box", 14)}an awake container</span><span class="row tight">${ui.icon("cache", 14)}a restored cache</span><span class="row tight">${ui.icon("key", 14)}a signed-in harness</span><span>Never a prompt sent to hold a window.</span></p>`;

  const level = (a) => (a.windows.length ? a.windows.reduce((m, w) => Math.max(m, w.used), 0) : a.capCents ? a.spentCents / a.capCents : 0);

  const path = (s) => {
    const order = s.failover.order;
    const current = order.find((id) => !full(account(s, id)));
    const wait = soonest(s);
    const hop = (i) => {
      const a = account(s, order[i]);
      const rule = asksFirst(s, i)
        ? `<span class="row tight tone-warn">${ui.icon("shield", 14)}<strong>Asks first</strong></span><input type="checkbox" class="switch" disabled aria-label="Automatic: never between two accounts of one vendor"><span class="quiet">never automatic</span>`
        : subscription(a)
          ? `<span class="row tight">${ui.icon("bolt", 14)}Automatic</span>`
          : `<span class="row tight">${ui.icon("bolt", 14)}Automatic up to</span>${stepper("agents-cap", s.failover.askAboveCents, "the amount spent before asking")}`;
      return `<li class="agents-hop"><span class="agents-line" aria-hidden="true"></span><span class="row wrap small">${rule}</span></li>`;
    };
    return `<ol class="agents-path" aria-label="Where new work goes when a limit hits">${order.map((id, i) => {
      const a = account(s, id);
      const used = level(a);
      return `${i ? hop(i) : ""}<li class="agents-node">${ui.mark(a.vendor)}
        <div class="stack tight grow"><div class="row between"><span class="row tight grow">${id === current ? ui.dot("run", "new work starts here") : ""}<strong class="clip">${esc(a.label)}</strong></span>
          <span class="small nowrap">${full(a) && a.windows.length ? `<span class="quiet">resets in </span><span class="num" data-tick="reset-${a.id}-${a.windows.findIndex((w) => w.used >= 1)}">${left(a.windows.find((w) => w.used >= 1).resetsMin)}</span>` : a.windows.length ? `<span class="num">${Math.round(used * 100)}%</span>` : `${ui.money(a.spentCents)}<span class="quiet"> / ${ui.money(a.capCents)}</span>`}</span></div>
          ${ui.meter(used, 1, used >= 1 ? "fail" : used > 0.75 ? "warn" : "", `${a.label}: how full`)}
          <span class="tiny quiet clip">${WAYS[a.where].name}, ${esc(detail(s, a))}</span></div>
        <div class="row tight"><button type="button" class="btn ghost icon sm" id="agents-up-${id}" data-act="agents-move" data-id="${id}" data-dir="-1" aria-label="Move ${esc(a.label)} up"${i === 0 ? " disabled" : ""}>${chevron(true)}</button><button type="button" class="btn ghost icon sm" id="agents-down-${id}" data-act="agents-move" data-id="${id}" data-dir="1" aria-label="Move ${esc(a.label)} down"${i === order.length - 1 ? " disabled" : ""}>${chevron(false)}</button></div>
      </li>`;
    }).join("")}
      <li class="agents-hop"><span class="agents-line" aria-hidden="true"></span></li>
      <li class="agents-node"><span class="agents-end">${ui.icon("pause", 14)}</span><span class="row tight grow">${current ? "" : ui.dot("wait", "new work waits here")}<span>Wait for the reset</span></span>${wait ? `<span class="num small" data-tick="reset-${wait.a.id}-${wait.a.windows.indexOf(wait.w)}">${left(wait.w.resetsMin)}</span>` : ""}</li>
    </ol>`;
  };

  const turns = (s) => {
    const [from, to] = s.failover.order.map((id) => account(s, id));
    return `<div class="card stack">
      <div class="agents-turns" role="img" aria-label="A limit that hits during a turn lets that turn finish. The next turn starts on the next account.">
        <div class="agents-turn" style="flex:2">${ui.mark(from.vendor)}<i></i><span class="tiny quiet">turn</span></div>
        <div class="agents-turn" style="flex:3">${ui.mark(from.vendor)}<i><b style="left:58%"></b></i><span class="tiny tone-warn" style="padding-left:calc(58% - 1rem)">limit</span></div>
        <div class="agents-turn next" style="flex:2">${to ? ui.mark(to.vendor) : `<span class="agents-end">${ui.icon("pause", 14)}</span>`}<i></i><span class="tiny quiet">next turn</span></div>
      </div>
      <strong>Never mid-turn</strong>
    </div>`;
  };

  const lastSwitch = (s) => {
    const x = s.failover.lastSwitch;
    const from = x && account(s, x.from);
    const to = x && account(s, x.to);
    if (!from || !to) return "";
    const t = s.threads.find((y) => y.title === x.thread);
    return `<div class="card stack tight">
      <div class="row">${ui.mark(from.vendor)}${ui.icon("arrow", 14)}${ui.mark(to.vendor)}<span class="grow clip">${esc(to.label)}</span><span class="num small quiet">${ui.ago(x.minutesAgo)}</span></div>
      ${t ? `<button type="button" class="agents-link clip" data-act="open-thread" data-id="${t.id}">${esc(t.title)}</button>` : `<span>New threads</span>`}
      <span class="small quiet">${esc(from.label)} hit its limit</span>
    </div>`;
  };

  const limits = (s) => `<div class="split">
      <div class="card">${path(s)}</div>
      <div class="stack">${turns(s)}${lastSwitch(s)}${ui.btn("Simulate a limit", "agents-simulate", { icon: "bolt" })}</div>
    </div>`;

  const computers = (s) => `<div class="split">
      <div class="card flush list">${s.bridges.map((b) => {
        const here = s.accounts.filter((a) => a.where === "local" && a.device === b.name);
        return `<div>${ui.icon("desktop", 20)}<div class="stack tight grow"><strong class="clip">${esc(b.name)}</strong><span class="row tight small quiet">${ui.dot(b.online ? "ok" : "off", b.online ? "online" : "offline")}<span>${esc(b.os)}${b.online ? "" : `, seen ${ui.ago(b.lastSeenMin)} ago`}</span></span></div>
          <span class="row tight">${here.map((a) => ui.mark(a.vendor)).join("")}</span>
          <span class="small nowrap"><span class="num">${b.sessions}</span><span class="quiet"> ${b.sessions === 1 ? "session" : "sessions"}</span></span>
          ${ui.btn("Unpair", "open-dialog", { kind: "ghost", size: "sm", label: `Unpair ${b.name}`, data: { name: "agents-unpair", arg: b.id } })}</div>`;
      }).join("") || `<div class="quiet">No computer is paired</div>`}</div>
      <div class="card stack">
        <span class="small quiet">On the computer to pair</span>
        ${ui.cmd("vibecloud pair")}
        <span class="small quiet">It asks for this code</span>
        <div class="row between"><span class="big agents-code">${esc(s.ui.pairCode)}</span>${ui.btn("", "copy", { kind: "ghost icon", icon: "copy", label: "Copy code", data: { text: s.ui.pairCode } })}</div>
        ${ui.btn("Pair", "agents-pair", { kind: "primary", icon: "link" })}
      </div>
    </div>`;

  VC.screen("agents", {
    shell: "app", title: "Agents",
    render: (s) => `<div class="page">
        <div class="row between wrap">${ui.seg("ui.agentsTab", [["accounts", "Accounts"], ["limits", "When a limit hits"], ["computers", "Computers"]], { label: "Agents" })}
          ${ui.btn("Add an account", "agents-add", { kind: "primary", icon: "plus" })}</div>
        ${s.ui.agentsTab === "limits" ? limits(s) : s.ui.agentsTab === "computers" ? computers(s) : accounts(s)}
      </div>`,
  });

  const addVendor = (s) => `<div class="agents-picks">${Object.entries(s.vendors).map(([id, v]) => `<button type="button" class="card pick stack" data-act="agents-add-vendor" data-id="${id}" aria-pressed="${s.ui.addAccount.vendor === id}">
      <span class="row">${ui.mark(id, "lg")}<span class="stack tight"><strong>${esc(v.name)}</strong><span class="small quiet">${esc(v.harness)}</span></span></span>
      <span class="row" role="img" aria-label="${["local", "box", "key"].map((w) => `${WAYS[w].name}: ${TERMS[id].includes(w) ? "yes" : "needs the vendor's approval"}`).join(". ")}">${["local", "box", "key"].map((w) => `<span${TERMS[id].includes(w) ? "" : ' class="agents-dim"'}>${ui.icon(WAYS[w].icon)}</span>`).join("")}</span>
    </button>`).join("")}</div>`;

  const addWay = (s) => {
    const d = s.ui.addAccount;
    const v = s.vendors[d.vendor];
    return `<div class="agents-picks">${["local", "box", "key"].map((w) => {
      const way = WAYS[w];
      const allowed = TERMS[d.vendor].includes(w);
      return `<button type="button" class="card pick stack${allowed ? "" : " agents-off"}" ${allowed ? `data-act="agents-add-way" data-way="${w}"` : 'aria-disabled="true"'} aria-pressed="${d.way === w}">
        <span class="row">${ui.icon(way.icon, 20)}<strong>${way.name}</strong></span>
        <span class="small quiet">${esc(way.runs(v))}</span>
        ${allowed ? `<span class="row between small"><span>${way.bills}</span><span class="num nowrap">${way.markup(percent(s))}</span></span>` : `<span class="agents-why small tone-warn">Needs the vendor's approval</span>`}
      </button>`;
    }).join("")}</div>`;
  };

  const addLocal = (s) => {
    const d = s.ui.addAccount;
    const v = s.vendors[d.vendor];
    return `<div class="stack">
      <div class="field"><span>On the computer where ${esc(v.harness)} is signed in</span>${ui.cmd(`vibecloud connect ${d.vendor}`)}</div>
      <div class="stack tight" role="group" aria-label="Paired computer">${s.bridges.map((b) => `<button type="button" class="card pick row" data-act="set" data-path="ui.addAccount.bridge" data-value="${b.id}" aria-pressed="${d.bridge === b.id}">${ui.icon("desktop")}<strong class="grow clip">${esc(b.name)}</strong><span class="small quiet">${esc(b.os)}</span>${ui.dot(b.online ? "ok" : "off", b.online ? "online" : "offline")}</button>`).join("")}</div>
      <div class="row between wrap">${ui.btn("Back", "agents-add-back", { kind: "ghost", icon: "back" })}<span class="row">${ui.btn("Pair another", "agents-add-pair", { icon: "plus" })}${ui.btn("Add account", "agents-add-finish", { kind: "primary", disabled: !s.bridges.some((b) => b.id === d.bridge) })}</span></div>
    </div>`;
  };

  const addBox = (s) => {
    const d = s.ui.addAccount;
    const v = s.vendors[d.vendor];
    return `<div class="stack">
      ${d.code ? `<div class="card stack"><div class="row">${ui.mark(d.vendor, "lg")}<div class="stack tight"><strong>${esc(v.harness)}</strong><span class="small quiet">running in your box</span></div></div>
          <div class="log">${esc(v.harness)} asks you to sign in with your ${esc(v.name)} account.\nEnter this code on the page it opens.</div>
          <div class="row between"><span class="big agents-code">QKRT-7H2M</span>${ui.btn("", "copy", { kind: "ghost icon", icon: "copy", label: "Copy code", data: { text: "QKRT-7H2M" } })}</div></div>`
        : `<div class="well row">${ui.icon("cloud", 20)}<div class="stack tight grow"><strong>Your box</strong><span class="small quiet">4 vCPU, 8 GB, used by you alone</span></div><span class="num small">3s</span></div>`}
      <p class="row top small">${ui.icon("shield")}<span>VibeCloud never sees this login: it stays in your box's encrypted volume and is deleted with the box.</span></p>
      <div class="row between wrap">${ui.btn("Back", "agents-add-back", { kind: "ghost", icon: "back" })}${d.code ? ui.btn("I entered the code", "agents-add-finish", { kind: "primary", icon: "check" }) : ui.btn("Sign in inside your box", "agents-add-code", { kind: "primary", icon: "key" })}</div>
    </div>`;
  };

  const addKey = (s) => {
    const d = s.ui.addAccount;
    const v = s.vendors[d.vendor];
    return `<form class="stack" data-submit="agents-add-finish">
      ${ui.seg("ui.addAccount.keyKind", [["own", "My key"], ["metered", "Metered"]], { label: "Whose key" })}
      ${d.keyKind === "own"
        ? `<label class="field"><span>${esc(v.name)} API key, shown here once and never again</span><input class="input mono" type="password" id="agents-key" data-model="ui.addAccount.key" value="${esc(d.key)}" autocomplete="off" spellcheck="false"></label>`
        : `<div class="well row between"><span>${esc(v.name)} list price</span><span class="num">+ ${percent(s)}%</span></div>`}
      <div class="row between"><span>Monthly cap</span>${stepper("agents-add-cap", d.capCents, "the monthly cap")}</div>
      <div class="row between wrap">${ui.btn("Back", "agents-add-back", { kind: "ghost", icon: "back" })}${ui.btn("Add account", "agents-add-finish", { kind: "primary" })}</div>
    </form>`;
  };

  VC.dialog("agents-add", {
    title: "Add an account", wide: true,
    render: (s) => {
      const d = s.ui.addAccount;
      const names = [d.vendor ? s.vendors[d.vendor].name : "Vendor", d.way ? WAYS[d.way].name : "Way", d.way ? WAYS[d.way].step : "Sign in"];
      return `<div class="steps" role="img" aria-label="Step ${d.step} of 3">${names.map((name, i) => `<div class="step ${i + 1 < d.step ? "ok" : i + 1 === d.step ? "run" : ""}"><span class="small${i + 1 === d.step ? "" : " quiet"}">${esc(name)}</span></div>`).join("")}</div>
        ${d.step === 1 ? addVendor(s) : d.step === 2 ? `${addWay(s)}<div class="row">${ui.btn("Back", "agents-add-back", { kind: "ghost", icon: "back" })}</div>` : d.way === "local" ? addLocal(s) : d.way === "box" ? addBox(s) : addKey(s)}`;
    },
  });

  VC.on("agents-add", () => {
    const s = VC.state;
    s.ui.addAccount = { step: 1, vendor: null, way: null, bridge: (s.bridges.find((b) => b.online) || s.bridges[0] || {}).id || null, keyKind: "own", key: "", capCents: 2500, code: false };
    s.ui.dialog = "agents-add";
  });
  VC.on("agents-add-vendor", (el) => { Object.assign(VC.state.ui.addAccount, { vendor: el.dataset.id, way: null, step: 2 }); });
  VC.on("agents-add-way", (el) => { Object.assign(VC.state.ui.addAccount, { way: el.dataset.way, step: 3, code: false }); });
  VC.on("agents-add-back", () => { const d = VC.state.ui.addAccount; d.step = Math.max(1, d.step - 1); d.code = false; });
  VC.on("agents-add-code", () => { VC.state.ui.addAccount.code = true; });
  VC.on("agents-add-cap", (el) => { const d = VC.state.ui.addAccount; d.capCents = Math.max(500, d.capCents + Number(el.dataset.dir) * 500); });
  VC.on("agents-add-pair", () => { VC.state.ui.dialog = null; VC.state.ui.agentsTab = "computers"; });

  VC.on("agents-add-finish", () => {
    const s = VC.state;
    const d = s.ui.addAccount;
    const v = s.vendors[d.vendor];
    const first = s.me.name.split(" ")[0];
    const key = d.key.trim();
    if (d.way === "key" && d.keyKind === "own" && !key) { VC.toast("Paste the key first"); return; }
    const windows = () => WINDOWS[d.vendor].map((name, i) => ({ name, used: i ? 0.03 : 0.08, resetsMin: LENGTH[name] }));
    const made = {
      local: () => ({ label: `${first}, ${v.name}`, where: "local", device: s.bridges.find((b) => b.id === d.bridge).name, windows: windows() }),
      box: () => ({ label: `${first}, ${v.name} box`, where: "box", device: "Cloud box", windows: windows() }),
      key: () => (d.keyKind === "own"
        ? { label: `${v.name} API key`, where: "key", device: "Cloud containers", spentCents: 0, capCents: d.capCents, last4: key.slice(-4), windows: [] }
        : { label: `${v.name} metered`, where: "metered", device: "Cloud containers", spentCents: 0, capCents: d.capCents, windows: [] }),
    }[d.way]();
    const id = `a${Math.max(...s.accounts.map((a) => Number(a.id.slice(1)) || 0)) + 1}`;
    s.accounts.push({ id, vendor: d.vendor, state: "ok", threads: 0, ...made });
    s.failover.order.push(id);
    d.key = "";
    s.ui.dialog = null;
    s.ui.agentsTab = "accounts";
    VC.toast(`Added ${made.label}: ${WAYS[made.where].name.toLowerCase()}`);
  });

  VC.dialog("agents-remove", {
    title: "Remove account",
    render: (s) => {
      const a = account(s, s.ui.dialogArg);
      if (!a) return "";
      const v = s.vendors[a.vendor];
      const after = { local: `The login stays in ${v.harness} on ${a.device}.`, box: "Its box is deleted, and the login with it.", key: "The key is deleted.", metered: "Nothing more is bought on it." }[a.where];
      return `<div class="stack">
        <div class="row">${ui.mark(a.vendor, "lg")}<div class="stack tight grow"><strong class="clip">${esc(a.label)}</strong><span class="small quiet">${WAYS[a.where].name}, ${esc(detail(s, a))}</span></div></div>
        <p class="small">${a.threads ? `${a.threads === 1 ? "A thread is" : `${a.threads} threads are`} running on it. Stop or finish ${a.threads === 1 ? "it" : "them"} first.` : after}</p>
        <div class="row">${ui.btn("Remove", "agents-remove", { kind: "danger", icon: "trash", disabled: a.threads > 0, data: { id: a.id } })}${ui.btn("Keep", "close-dialog")}</div>
      </div>`;
    },
  });

  VC.on("agents-remove", (el) => {
    const s = VC.state;
    const a = account(s, el.dataset.id);
    s.ui.dialog = null;
    if (!a || a.threads) return;
    s.accounts = s.accounts.filter((x) => x.id !== a.id);
    s.failover.order = s.failover.order.filter((id) => id !== a.id);
    const heir = s.accounts.find((x) => x.vendor === a.vendor) || account(s, s.failover.order[0]);
    s.threads.filter((t) => t.account === a.id).forEach((t) => { t.account = heir.id; });
    VC.toast(`Removed ${a.label}`);
  });

  VC.on("agents-move", (el) => {
    const order = VC.state.failover.order;
    const from = order.indexOf(el.dataset.id);
    const to = from + Number(el.dataset.dir);
    if (to < 0 || to >= order.length) return;
    [order[from], order[to]] = [order[to], order[from]];
  });

  VC.on("agents-cap", (el) => {
    const f = VC.state.failover;
    f.askAboveCents = Math.max(100, f.askAboveCents + Number(el.dataset.dir) * 100);
  });

  const move = (s, from, to, t) => {
    if (t) {
      const v = s.vendors[to.vendor];
      t.account = to.id;
      from.threads = Math.max(0, from.threads - 1);
      to.threads += 1;
      s.messages[t.id] = (s.messages[t.id] || []).concat({ from: "agent", vendor: to.vendor, text: `${from.label} hit its limit. That turn finished there; ${place(s, to)} takes the next one.` });
      s.activity.filter((x) => x.thread === t.id && x.kind === "agent").forEach((x) => { x.label = subscription(to) ? v.harness : `${v.harness}, ${WAYS[to.where].name.toLowerCase()}`; x.where = to.where === "local" ? to.device : "cloud box"; });
    }
    s.failover.lastSwitch = { from: from.id, to: to.id, thread: t ? t.title : null, minutesAgo: 0 };
    VC.toast(t ? `${from.label} is full. “${t.title}” takes its next turn on ${to.label}` : `${from.label} is full. New threads start on ${to.label}`);
  };

  const hopFrom = (s, from, t, start) => {
    const order = s.failover.order;
    for (let i = start; i < order.length; i += 1) {
      const to = account(s, order[i]);
      if (full(to)) continue;
      if (asksFirst(s, i)) { s.ui.agentsAsk = { from: from.id, to: to.id, thread: t ? t.id : null, at: i }; s.ui.dialog = "agents-ask"; return; }
      move(s, from, to, t);
      return;
    }
    const wait = soonest(s);
    const when = wait ? left(wait.w.resetsMin) : "";
    if (t) s.messages[t.id] = (s.messages[t.id] || []).concat({ from: "agent", text: `Every account is at its limit. This thread waits ${when} for the reset.` });
    VC.toast(`Nothing has room${t ? `. “${t.title}” waits` : ": new work waits"} ${when} for the reset`);
  };

  VC.on("agents-simulate", () => {
    const s = VC.state;
    const from = s.failover.order.map((id) => account(s, id)).find((a) => !full(a));
    if (!from) { VC.toast("Every account is already at its limit"); return; }
    if (from.windows.length) from.windows[0].used = 1; else from.spentCents = from.capCents;
    hopFrom(s, from, s.threads.find((t) => t.account === from.id && t.state === "working"), s.failover.order.indexOf(from.id) + 1);
  });

  VC.dialog("agents-ask", {
    title: "Switch to your other account?",
    render: (s) => {
      const ask = s.ui.agentsAsk;
      const from = ask && account(s, ask.from);
      const to = ask && account(s, ask.to);
      if (!from || !to) return "";
      const t = s.threads.find((x) => x.id === ask.thread);
      return `<div class="stack">
        <div class="row">${ui.mark(from.vendor, "lg")}<div class="stack tight grow"><strong class="clip">${esc(from.label)}</strong>${ui.meter(1, 1, "fail", "Full")}</div>${ui.icon("arrow")}${ui.mark(to.vendor, "lg")}<div class="stack tight grow"><strong class="clip">${esc(to.label)}</strong>${ui.meter(level(to), 1, "", `${Math.round(level(to) * 100)}% used`)}</div></div>
        <p class="small">${t ? `“${esc(t.title)}” would take its next turn there.` : "New threads would start there."} ${esc(to.label)} is your second ${esc(s.vendors[to.vendor].name)} account, so VibeCloud always asks.</p>
        <div class="row">${ui.btn("Switch", "agents-ask-yes", { kind: "primary" })}${ui.btn("Skip it", "agents-ask-skip")}</div>
      </div>`;
    },
  });

  const answer = (go) => {
    const s = VC.state;
    const ask = s.ui.agentsAsk;
    const from = account(s, ask.from);
    const t = s.threads.find((x) => x.id === ask.thread);
    s.ui.dialog = null;
    s.ui.agentsAsk = null;
    if (go) move(s, from, account(s, ask.to), t);
    else hopFrom(s, from, t, ask.at + 1);
  };
  VC.on("agents-ask-yes", () => answer(true));
  VC.on("agents-ask-skip", () => answer(false));

  VC.on("agents-pair", () => {
    const s = VC.state;
    const [name, os] = COMPUTERS.find(([n]) => !s.bridges.some((b) => b.name === n)) || [`Computer ${s.bridges.length + 1}`, "Linux"];
    s.bridges.push({ id: `b${Math.max(0, ...s.bridges.map((b) => Number(b.id.slice(1)) || 0)) + 1}`, name, os, online: true, sessions: 0, lastSeenMin: 0 });
    const letters = "ABCDEFGHJKLMNPQRSTUVWXYZ";
    s.ui.pairCode = `${Array.from({ length: 4 }, () => letters[Math.floor(Math.random() * letters.length)]).join("")}-${String(Math.floor(1000 + Math.random() * 9000))}`;
    VC.toast(`Paired ${name}`);
  });

  VC.dialog("agents-unpair", {
    title: "Unpair computer",
    render: (s) => {
      const b = s.bridges.find((x) => x.id === s.ui.dialogArg);
      if (!b) return "";
      const here = s.accounts.filter((a) => a.where === "local" && a.device === b.name);
      return `<div class="stack">
        <div class="row">${ui.icon("desktop", 20)}<strong class="grow clip">${esc(b.name)}</strong><span class="row tight">${here.map((a) => ui.mark(a.vendor)).join("")}</span></div>
        <p class="small">${here.length ? `${here.map((a) => esc(a.label)).join(" and ")} cannot work until it is paired again. The logins stay on it.` : "No account signs in on it."}</p>
        <div class="row">${ui.btn("Unpair", "agents-unpair", { kind: "danger", data: { id: b.id } })}${ui.btn("Keep", "close-dialog")}</div>
      </div>`;
    },
  });

  VC.on("agents-unpair", (el) => {
    const s = VC.state;
    const b = s.bridges.find((x) => x.id === el.dataset.id);
    s.bridges = s.bridges.filter((x) => x.id !== el.dataset.id);
    s.ui.dialog = null;
    VC.toast(`Unpaired ${b.name}`);
  });

  VC.tick((s) => {
    s.accounts.forEach((a) => a.windows.forEach((w, i) => {
      w.resetsMin -= 1 / 60;
      if (w.resetsMin <= 0) { w.used = 0; w.resetsMin = LENGTH[w.name] || 1440; }
      VC.setText(`reset-${a.id}-${i}`, left(w.resetsMin));
    }));
  });
})();
