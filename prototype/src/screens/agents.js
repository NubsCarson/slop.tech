(() => {
  const { ui, esc } = VC;
  VC_SEED.ui.addAccount = { step: 1, vendor: null, way: null, bridge: "b1", keyKind: "own", key: "", capCents: 2500, code: false };
  VC_SEED.ui.agentsAsk = null;
  VC_SEED.ui.pairCode = "TIDE-4827";
  VC.css(`
.agents-picks { display: grid; gap: 0.75rem; grid-template-columns: repeat(auto-fit, minmax(min(12rem, 100%), 1fr)); }
.agents-off { cursor: not-allowed; }
.list > .agents-pc { flex-wrap: wrap; }
.agents-pc > .grow { flex-basis: 8rem; }
.card.pick.agents-off:hover { border-color: var(--border); }
.agents-off > :not(.agents-why) { opacity: 0.45; }
.agents-dim { opacity: 0.25; }
.agents-path { display: flex; flex-direction: column; }
.agents-node { display: flex; align-items: center; gap: 0.75rem; min-width: 0; }
.agents-hop { display: flex; align-items: center; gap: 0.75rem; min-height: 2.75rem; min-width: 0; }
.agents-line { width: 1.5rem; align-self: stretch; position: relative; flex: none; }
.agents-line::before { content: ""; position: absolute; left: 50%; top: 0.3rem; bottom: 0.3rem; border-left: 1.5px solid var(--input); }
.agents-line::after { content: ""; position: absolute; left: calc(50% + 0.75px); bottom: 0.3rem; width: 0.4rem; height: 0.4rem; border-right: 1.5px solid var(--input); border-bottom: 1.5px solid var(--input); transform: translate(-50%, -15%) rotate(45deg); }
.agents-turns { display: flex; gap: 0.375rem; align-items: flex-end; }
.agents-turn { display: flex; flex-direction: column; gap: 0.375rem; min-width: 0; }
.agents-turn > i { display: block; height: 0.5rem; border-radius: 1rem; background: var(--foreground); position: relative; }
.agents-turn.next > i { background: var(--brand); }
.agents-turn > i > b { position: absolute; top: -0.3rem; bottom: -0.3rem; width: 2px; border-radius: 1px; background: var(--warn); }
.agents-code { letter-spacing: 0.08em; }
.agents-choice { grid-column: 1 / -1; }
`);

  const ADD = {
    local: { step: "Connect", runs: (v) => `${v.harness} on a computer you paired` },
    box: { step: "Sign in", runs: (v) => `${v.harness}, unmodified, in a container only you use` },
    key: { step: "Key", runs: () => "A cloud container" },
  };
  const METERED = { name: "Metered", icon: "meter" };
  const LENGTH = { "5 hours": 300, Week: 10080 };
  const BOX = "4 vCPU, 8 GB";
  const COMPUTERS = [["ThinkPad X1", "Linux"], ["Mac Studio", "macOS"], ["Surface Laptop", "Windows"]];

  const account = (s, id) => s.accounts.find((a) => a.id === id);
  const sessionsOn = (s, b) => s.projects.flatMap((p) => VC.records(p.id).activity).filter((x) => x.kind === "agent" && x.where === b.name).length;
  const wayOf = (s, a) => s.ways.find((w) => w.id === a.where) || METERED;
  const subscription = (a) => a.where === "local" || a.where === "box";
  const unmeasured = (a) => !a.windows.length && a.capCents == null;
  const full = (a) => a.limitHit || (a.windows.length ? a.windows.some((w) => w.used >= 1) : a.capCents != null && a.spentCents >= a.capCents);
  const level = (a) => (a.limitHit ? 1 : a.windows.length ? Math.max(...a.windows.map((w) => w.used)) : a.capCents ? a.spentCents / a.capCents : 0);
  const left = ui.until;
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

  /* Every project's threads, each with its project and the records it lives in. */
  const threads = (s, is) => s.projects.flatMap((p) => {
    const c = VC.records(p.id);
    return c ? c.threads.filter(is).map((t) => ({ p, c, t })) : [];
  });
  const open = (s, a) => threads(s, (t) => t.account === a.id && t.state !== "done").length;
  const working = (s, a) => threads(s, (t) => t.account === a.id && t.state === "working");
  const sign = (c, t, vendor) => (c.messages[t.id] ||= []).forEach((m) => { if (m.from === "agent" && !m.vendor) m.vendor = vendor; });
  const threadLink = ({ p, t }) => `<button type="button" class="plain link clip" data-act="agents-thread" data-project="${p.id}" data-id="${t.id}">${esc(t.title)}</button>`;
  const moving = (list, n = list.length) => (list.length === 1 ? threadLink(list[0]) : `<span>${n ? ui.plural(n, "thread") : "New threads"}</span>`);

  const vendorPage = (s, a) => ui.btn(`Usage at ${s.vendors[a.vendor].name}`, "toast", { size: "sm", icon: "link", data: { text: `${s.vendors[a.vendor].name} reports no limits to its harness: its own usage page opens` } });

  const usage = (s, a) => {
    if (a.windows.length) return a.windows.map((w, i) => `<div class="stack tight"><div class="row between small"><span>${esc(w.name)}</span><span class="num">${Math.round(w.used * 100)}%</span></div>
        ${ui.meter(w.used, 1, w.used >= 1 ? "fail" : w.used > 0.75 ? "warn" : "", `${w.name} window used`)}
        <span class="tiny quiet">resets in <span class="num" data-tick="reset-${a.id}-${i}">${left(w.resetsMin)}</span></span></div>`).join("");
    if (unmeasured(a)) return `<div class="row">${a.limitHit ? ui.dot("fail", "at its limit") : ""}${vendorPage(s, a)}</div>`;
    return `<div class="stack tight"><div class="row between small"><span>${ui.money(a.spentCents)}</span><span class="quiet">of ${ui.money(a.capCents)}</span></div>
        ${ui.meter(a.spentCents, a.capCents, a.spentCents >= a.capCents ? "fail" : a.spentCents / a.capCents > 0.75 ? "warn" : "", "Spend against its monthly cap")}
        <span class="tiny quiet">${a.where === "metered" ? `list price + ${percent(s)}%` : `${a.last4 ? `key ••••${esc(a.last4)}, ` : ""}0% markup`}</span></div>`;
  };

  const card = (s, a) => {
    const way = wayOf(s, a);
    const bridge = a.where === "local" ? s.bridges.find((b) => b.name === a.device) : null;
    const n = open(s, a);
    return `<article class="card stack">
      <div class="row top">${ui.mark(a.vendor, "lg")}<div class="stack tight grow"><strong class="clip">${esc(a.label)}</strong>
        <span class="row tight small">${ui.icon(way.icon, 14)}<span class="nowrap">${way.name}</span></span>
        <span class="row tight small quiet">${a.where === "local" ? ui.dot(bridge ? (bridge.online ? "ok" : "off") : "wait", bridge ? (bridge.online ? "online" : "offline") : "not paired") : ""}<span class="clip">${esc(detail(s, a))}</span></span></div></div>
      ${usage(s, a)}
      <div class="row between push"><span class="row tight small">${ui.dot(n ? "run" : "off", n ? "open threads" : "idle")}<span class="num">${n}</span><span class="quiet">${n === 1 ? "thread" : "threads"}</span></span>
        ${ui.btn("Remove", "open-dialog", { kind: "ghost", size: "sm", label: `Remove ${a.label}`, data: { name: "agents-remove", arg: a.id } })}</div>
    </article>`;
  };

  /* A vendor with two subscriptions of the person's own: each project uses one of them. */
  const subscriptions = (s, vendor) => s.failover.order.map((id) => account(s, id)).filter((a) => a.vendor === vendor && subscription(a));
  const choice = (s, vendor) => {
    const own = subscriptions(s, vendor);
    if (own.length < 2) return "";
    const name = s.vendors[vendor].name;
    return `<article class="card stack agents-choice">
      <div class="row">${ui.mark(vendor, "lg")}<strong>${esc(name)}</strong></div>
      ${s.projects.map((p) => {
        const used = own.find((a) => a.id === (p.accounts || {})[vendor]) || own[0];
        return `<div class="row between wrap"><span class="clip">${esc(p.name)}</span>
          <div class="seg" role="group" aria-label="${esc(name)} account for ${esc(p.name)}">${own.map((a) => `<button type="button" data-act="agents-project" data-project="${p.id}" data-id="${a.id}" aria-pressed="${a.id === used.id}">${esc(a.label)}</button>`).join("")}</div></div>`;
      }).join("")}
    </article>`;
  };

  const accounts = (s) => `<div class="grid">${s.accounts.map((a) => card(s, a)).join("")}${Object.keys(s.vendors).map((vendor) => choice(s, vendor)).join("")}</div>`;

  const path = (s) => {
    const order = s.failover.order;
    const current = (VC.nextAccount(s) || {}).id;
    const wait = soonest(s);
    const hop = (i) => {
      const a = account(s, order[i]);
      const rule = asksFirst(s, i)
        ? `<span class="row tight tone-warn">${ui.icon("shield", 14)}<strong>Asks first</strong></span>`
        : subscription(a)
          ? `<span class="row tight">${ui.icon("bolt", 14)}Automatic</span>`
          : `<span class="row tight">${ui.icon("bolt", 14)}Automatic up to</span><button type="button" class="plain link" data-act="agents-spend" aria-label="${ui.usd(s.prefs.approve.spendCents)}, set in Preferences">${ui.money(s.prefs.approve.spendCents)}</button>`;
      return `<li class="agents-hop"><span class="agents-line" aria-hidden="true"></span><span class="row wrap small">${rule}</span></li>`;
    };
    const gauge = (a) => {
      if (unmeasured(a)) return `<span class="row tight">${full(a) ? ui.dot("fail", "at its limit") : ""}${vendorPage(s, a)}</span>`;
      const at = a.windows.findIndex((w) => w.used >= 1);
      if (at >= 0) return `<span class="quiet">resets in </span><span class="num" data-tick="reset-${a.id}-${at}">${left(a.windows[at].resetsMin)}</span>`;
      return a.windows.length ? `<span class="num">${Math.round(level(a) * 100)}%</span>` : `${ui.money(a.spentCents)}<span class="quiet"> / ${ui.money(a.capCents)}</span>`;
    };
    return `<ol class="agents-path" aria-label="Where new work goes when a limit hits">${order.map((id, i) => {
      const a = account(s, id);
      const used = level(a);
      return `${i ? hop(i) : ""}<li class="agents-node">${ui.mark(a.vendor)}
        <div class="stack tight grow"><div class="row between"><span class="row tight grow">${id === current ? ui.dot("run", "new work starts here") : ""}<strong class="clip">${esc(a.label)}</strong></span>
          <span class="small nowrap">${gauge(a)}</span></div>
          ${unmeasured(a) ? "" : ui.meter(used, 1, used >= 1 ? "fail" : used > 0.75 ? "warn" : "", `${a.label}: how full`)}
          <span class="tiny quiet clip">${wayOf(s, a).name}, ${esc(detail(s, a))}</span></div>
        <div class="row tight"><button type="button" class="btn ghost icon sm" data-act="agents-move" data-id="${id}" data-dir="-1" aria-label="Move ${esc(a.label)} up"${i === 0 ? " disabled" : ""}>${ui.icon("up", 14)}</button><button type="button" class="btn ghost icon sm" data-act="agents-move" data-id="${id}" data-dir="1" aria-label="Move ${esc(a.label)} down"${i === order.length - 1 ? " disabled" : ""}>${ui.icon("down", 14)}</button></div>
      </li>`;
    }).join("")}
      <li class="agents-hop"><span class="agents-line" aria-hidden="true"></span></li>
      <li class="agents-node"><span class="mark">${ui.icon("pause", 14)}</span><span class="row tight grow">${current ? "" : ui.dot("wait", "new work waits here")}<span>Wait for the reset</span></span>${wait ? `<span class="num small" data-tick="reset-${wait.a.id}-${wait.a.windows.indexOf(wait.w)}">${left(wait.w.resetsMin)}</span>` : ""}</li>
    </ol>`;
  };

  const turns = (s) => {
    const [from, to] = s.failover.order.map((id) => account(s, id));
    return `<div class="card stack">
      <div class="agents-turns" role="img" aria-label="A limit that hits during a turn lets that turn finish. The next turn starts on the next account.">
        <div class="agents-turn" style="flex:2">${ui.mark(from.vendor)}<i></i><span class="tiny quiet">turn</span></div>
        <div class="agents-turn" style="flex:3">${ui.mark(from.vendor)}<i><b style="left:58%"></b></i><span class="tiny tone-warn" style="padding-left:calc(58% - 1rem)">limit</span></div>
        <div class="agents-turn next" style="flex:2">${to ? ui.mark(to.vendor) : `<span class="mark">${ui.icon("pause", 14)}</span>`}<i></i><span class="tiny quiet">next turn</span></div>
      </div>
      <strong>Never mid-turn</strong>
    </div>`;
  };

  const lastSwitch = (s) => {
    const x = s.failover.lastSwitch;
    const from = x && account(s, x.from);
    const to = x && account(s, x.to);
    if (!from || !to) return "";
    return `<div class="card stack tight">
      <div class="row">${ui.mark(from.vendor)}${ui.icon("arrow", 14)}${ui.mark(to.vendor)}<span class="grow clip">${esc(to.label)}</span><span class="num small quiet">${ui.ago(x.minutesAgo)}</span></div>
      ${moving(x.thread ? threads(s, (t) => t.title === x.thread) : [], x.count)}
      <span class="small quiet">${esc(from.label)} hit its limit</span>
    </div>`;
  };

  /* A move to a second account of one vendor waits here until it is answered. */
  const sibling = (s, to) => s.failover.order.map((id) => account(s, id)).find((a) => subscription(a) && a.vendor === to.vendor);
  const asking = (s) => {
    const from = account(s, s.ui.agentsAsk.from);
    const to = account(s, s.ui.agentsAsk.to);
    return `<div class="card stack">
      <div class="row">${ui.dot("wait", "waiting on you")}${ui.mark(to.vendor)}<span class="clip">${esc(sibling(s, to).label)}</span>${ui.icon("arrow", 14)}<span class="grow clip">${esc(to.label)}</span></div>
      ${moving(working(s, from))}
      <div class="row">${ui.btn("Switch", "agents-ask-yes", { kind: "primary", size: "sm" })}${ui.btn("Skip it", "agents-ask-skip", { size: "sm" })}</div>
    </div>`;
  };

  const limits = (s) => `<div class="split">
      <div class="card">${path(s)}</div>
      <div class="stack">${turns(s)}${s.ui.agentsAsk ? asking(s) : lastSwitch(s)}${ui.btn("Simulate a limit", "agents-simulate", { icon: "bolt" })}</div>
    </div>`;

  const computers = (s) => `<div class="split">
      <div class="card flush list">${s.bridges.map((b) => {
        const here = s.accounts.filter((a) => a.where === "local" && a.device === b.name);
        return `<div class="agents-pc">${ui.icon("desktop", 20)}<div class="stack tight grow"><strong class="clip">${esc(b.name)}</strong><span class="row tight small quiet">${ui.dot(b.online ? "ok" : "off", b.online ? "online" : "offline")}<span>${esc(b.os)}${b.online ? "" : `, seen ${b.lastSeenMin < 1 ? "just now" : `${ui.ago(b.lastSeenMin)} ago`}`}</span></span></div>
          <span class="row tight">${here.map((a) => ui.mark(a.vendor)).join("")}</span>
          <span class="small nowrap"><span class="num">${sessionsOn(s, b)}</span><span class="quiet"> ${sessionsOn(s, b) === 1 ? "session" : "sessions"}</span></span>
          <span class="row tight right">${ui.btn(b.online ? "Sleep" : "Wake", "agents-sleep", { size: "sm", label: `${b.online ? "Sleep" : "Wake"} ${b.name}`, data: { id: b.id } })}
          ${ui.btn("Unpair", "open-dialog", { kind: "ghost", size: "sm", label: `Unpair ${b.name}`, data: { name: "agents-unpair", arg: b.id } })}</span></div>`;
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
      <span class="row" role="img" aria-label="${s.ways.map((w) => `${w.name}: ${w.open.includes(id) ? "yes" : "needs the vendor's approval"}`).join(". ")}">${s.ways.map((w) => `<span${w.open.includes(id) ? "" : ' class="agents-dim"'}>${ui.icon(w.icon)}</span>`).join("")}</span>
    </button>`).join("")}</div>`;

  const addWay = (s) => {
    const d = s.ui.addAccount;
    const v = s.vendors[d.vendor];
    return `<div class="agents-picks">${s.ways.map((w) => {
      const allowed = w.open.includes(d.vendor);
      return `<button type="button" class="card pick stack${allowed ? "" : " agents-off"}" ${allowed ? `data-act="agents-add-way" data-way="${w.id}"` : 'aria-disabled="true"'} aria-pressed="${d.way === w.id}">
        <span class="row">${ui.icon(w.icon, 20)}<strong>${w.name}</strong></span>
        <span class="small quiet">${esc(ADD[w.id].runs(v))}</span>
        ${allowed ? `<span class="row between top small"><span>${w.billed}</span><span class="num nowrap">${w.adds} markup</span></span>${w.note ? `<span class="tiny quiet">${w.note}</span>` : ""}` : `<span class="agents-why small tone-warn">Needs the vendor's approval</span>`}
      </button>`;
    }).join("")}</div>`;
  };

  const addLocal = (s) => {
    const d = s.ui.addAccount;
    const v = s.vendors[d.vendor];
    return `<div class="stack">
      <div class="field"><span>On the computer where ${esc(v.harness)} is signed in</span>${ui.cmd(s.connect.installs[d.vendor].cmd)}</div>
      <div class="stack tight" role="group" aria-label="Paired computer">${s.bridges.map((b) => `<button type="button" class="card pick row" data-act="set" data-path="ui.addAccount.bridge" data-value="${b.id}" aria-pressed="${d.bridge === b.id}">${ui.icon("desktop")}<strong class="grow clip">${esc(b.name)}</strong><span class="small quiet">${esc(b.os)}</span>${ui.dot(b.online ? "ok" : "off", b.online ? "online" : "offline")}</button>`).join("")}</div>
      <div class="row between wrap">${ui.btn("Back", "agents-add-back", { kind: "ghost", icon: "back" })}<span class="row">${ui.btn("Pair another", "agents-add-pair", { icon: "plus" })}${ui.btn("Add account", "agents-add-finish", { kind: "primary", disabled: !s.bridges.some((b) => b.id === d.bridge) })}</span></div>
    </div>`;
  };

  const addBox = (s) => {
    const d = s.ui.addAccount;
    const v = s.vendors[d.vendor];
    const provider = s.rates[BOX] / (1 + s.billing.markup);
    return `<div class="stack">
      ${d.code ? `<div class="row wrap">${ui.mark(d.vendor, "lg")}<strong class="grow">${esc(v.harness)}</strong><span class="big agents-code">QKRT-7H2M</span>${ui.btn("", "copy", { kind: "ghost icon", icon: "copy", label: "Copy code", data: { text: "QKRT-7H2M" } })}</div>`
        : `<div class="well row wrap">${ui.icon("cloud", 20)}<div class="stack tight grow"><strong>Your box</strong><span class="small quiet">${BOX}, used by you alone</span></div><span class="small">${ui.money(provider, { precise: true })} + ${ui.money(s.rates[BOX] - provider, { precise: true })} markup an hour awake</span></div>`}
      <p class="row top small">${ui.icon("shield")}<span>VibeCloud never sees this login: it stays in your box's encrypted volume and is deleted with the box.</span></p>
      <div class="row between wrap">${ui.btn("Back", "agents-add-back", { kind: "ghost", icon: "back" })}${d.code
        ? `<span class="row wrap">${ui.btn(`Open ${v.name} sign-in`, "toast", { icon: "link", data: { text: `${v.name} sign-in opens in a new tab` } })}${ui.btn("I entered the code", "agents-add-finish", { kind: "primary", icon: "check" })}</span>`
        : ui.btn("Sign in inside your box", "agents-add-code", { kind: "primary", icon: "key" })}</div>
    </div>`;
  };

  const addKey = (s) => {
    const d = s.ui.addAccount;
    const v = s.vendors[d.vendor];
    return `<form class="stack" data-submit="agents-add-finish">
      ${s.billing.trial ? "" : `<div class="row">${ui.seg("ui.addAccount.keyKind", [["own", "My key"], ["metered", "Metered"]], { label: "Whose key" })}</div>`}
      ${d.keyKind === "own"
        ? `<label class="field"><span>${esc(v.name)} API key, shown here once and never again</span><input class="input mono" type="password" id="agents-key" data-model="ui.addAccount.key" value="${esc(d.key)}" autocomplete="off" spellcheck="false"></label>`
        : `<div class="well row between"><span>${esc(v.name)} list price</span><span class="num">+ ${percent(s)}%</span></div>`}
      <div class="row between"><span>Monthly cap</span>${ui.stepper("agents-add-cap", `<span class="nowrap">${ui.money(d.capCents)}</span>`, "the monthly cap", { downDisabled: d.capCents <= 500 })}</div>
      <div class="row between wrap">${ui.btn("Back", "agents-add-back", { kind: "ghost", icon: "back" })}${ui.btn("Add account", "agents-add-finish", { kind: "primary" })}</div>
    </form>`;
  };

  VC.dialog("agents-add", {
    title: "Add an account", wide: true,
    render: (s) => {
      const d = s.ui.addAccount;
      const names = [d.vendor ? s.vendors[d.vendor].name : "Vendor", d.way ? s.ways.find((w) => w.id === d.way).name : "Way", d.way ? ADD[d.way].step : "Sign in"];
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
    const windows = () => (v.usageSource === "vendor page" ? [] : Object.entries(LENGTH).map(([name, resetsMin], i) => ({ name, used: i ? 0.03 : 0.08, resetsMin })));
    const made = {
      local: () => ({ label: `${first}, ${v.name}`, where: "local", device: s.bridges.find((b) => b.id === d.bridge).name, windows: windows() }),
      box: () => ({ label: `${first}, ${v.name} box`, where: "box", device: "Cloud box", windows: windows() }),
      key: () => (d.keyKind === "own"
        ? { label: `${v.name} API key`, where: "key", device: "Cloud containers", spentCents: 0, capCents: d.capCents, last4: key.slice(-4), windows: [] }
        : { label: `${v.name} metered`, where: "metered", device: "Cloud containers", spentCents: 0, capCents: d.capCents, windows: [] }),
    }[d.way]();
    const id = `a${Math.max(...s.accounts.map((a) => Number(a.id.slice(1)) || 0)) + 1}`;
    s.accounts.push({ id, vendor: d.vendor, ...made });
    s.failover.order.push(id);
    d.key = "";
    s.ui.dialog = null;
    s.ui.agentsTab = "accounts";
    VC.toast(`Added ${made.label}: ${wayOf(s, made).name.toLowerCase()}`);
  });

  VC.dialog("agents-remove", {
    title: "Remove account",
    render: (s) => {
      const a = account(s, s.ui.dialogArg);
      if (!a) return "";
      const v = s.vendors[a.vendor];
      const n = open(s, a);
      const after = { local: `The login stays in ${v.harness} on ${a.device}.`, box: "Its box is deleted, and the login with it.", key: "The key is deleted.", metered: "Nothing more is bought on it." }[a.where];
      return `<div class="stack">
        <div class="row">${ui.mark(a.vendor, "lg")}<div class="stack tight grow"><strong class="clip">${esc(a.label)}</strong><span class="small quiet">${wayOf(s, a).name}, ${esc(detail(s, a))}</span></div></div>
        <p class="small">${n ? `${n === 1 ? "A thread is" : `${n} threads are`} open on it. Stop or finish ${n === 1 ? "it" : "them"} first.` : after}</p>
        <div class="row">${ui.btn("Remove", "agents-remove", { kind: "danger", icon: "trash", disabled: n > 0, data: { id: a.id } })}${ui.btn("Keep", "close-dialog")}</div>
      </div>`;
    },
  });

  VC.on("agents-remove", (el) => {
    const s = VC.state;
    const a = account(s, el.dataset.id);
    s.ui.dialog = null;
    if (!a || open(s, a)) return;
    s.accounts = s.accounts.filter((x) => x.id !== a.id);
    s.failover.order = s.failover.order.filter((id) => id !== a.id);
    const ask = s.ui.agentsAsk;
    if (ask && (ask.from === a.id || ask.to === a.id)) s.ui.agentsAsk = null;
    const heir = s.accounts.find((x) => x.vendor === a.vendor) || s.accounts[0];
    threads(s, (t) => t.account === a.id).forEach(({ c, t }) => { sign(c, t, a.vendor); if (heir) t.account = heir.id; });
    VC.toast(`Removed ${a.label}`);
  });

  VC.on("agents-move", (el) => {
    const order = VC.state.failover.order;
    const from = order.indexOf(el.dataset.id);
    const to = from + Number(el.dataset.dir);
    if (to < 0 || to >= order.length) return;
    [order[from], order[to]] = [order[to], order[from]];
  });

  VC.on("agents-spend", () => { VC.state.ui.prefsTab = "approve"; VC.go("prefs"); });
  VC.on("agents-thread", (el) => { Object.assign(VC.state.ui, { project: el.dataset.project, thread: el.dataset.id }); VC.go("chat"); });

  VC.on("agents-project", (el) => {
    const s = VC.state;
    const p = s.projects.find((x) => x.id === el.dataset.project);
    const a = account(s, el.dataset.id);
    p.accounts = { ...p.accounts, [a.vendor]: a.id };
    VC.toast(`${p.name} uses ${a.label} for ${s.vendors[a.vendor].name}`);
  });

  /* The turn in flight finishes where it is; every thread working on the full account takes its next turn on the new one. */
  const move = (s, from, to) => {
    const v = s.vendors[to.vendor];
    const list = working(s, from);
    const next = subscription(to) ? place(s, to) : `${v.harness} on ${to.label}`;
    list.forEach(({ c, t }) => {
      sign(c, t, from.vendor);
      c.messages[t.id].push({ from: "agent", vendor: to.vendor, text: `${from.label} hit its limit. That turn finished there; ${next} takes the next one.` });
      t.account = to.id;
      c.activity.filter((x) => x.thread === t.id && x.kind === "agent").forEach((x) => { x.label = v.harness; x.where = subscription(to) || !t.container ? to.device : t.container; });
    });
    s.failover.lastSwitch = { from: from.id, to: to.id, thread: list.length === 1 ? list[0].t.title : null, count: list.length, minutesAgo: 0 };
    VC.toast(`${from.label} is full. ${list.length === 1 ? `“${list[0].t.title}” takes its next turn on` : list.length ? `${list.length} threads take their next turn on` : "New threads start on"} ${to.label}`);
  };

  const hopFrom = (s, from, start) => {
    const order = s.failover.order;
    const at = order.findIndex((id, i) => i >= start && !full(account(s, id)));
    if (at >= 0 && asksFirst(s, at)) { s.ui.agentsAsk = { from: from.id, to: order[at] }; s.ui.dialog = "agents-ask"; return; }
    if (at >= 0) { move(s, from, account(s, order[at])); return; }
    const wait = soonest(s);
    const list = working(s, from);
    list.forEach(({ c, t }) => {
      (c.messages[t.id] ||= []).push(wait ? { from: "agent", text: "Every account is at its limit.", card: { kind: "limit", account: wait.a.id } } : { from: "agent", text: "Every account is at its limit. This thread waits for a reset." });
      c.activity.filter((x) => x.thread === t.id && x.kind === "agent").forEach((x) => Object.assign(x, { state: "wait", detail: "waiting for a reset" }));
    });
    s.failover.lastSwitch = null;
    VC.toast(`Nothing has room${list.length === 1 ? `. “${list[0].t.title}” waits` : list.length ? `. ${list.length} threads wait` : ": new work waits"}${wait ? ` ${left(wait.w.resetsMin)}` : ""} for the reset`);
  };

  VC.on("agents-simulate", () => {
    const s = VC.state;
    if (s.ui.agentsAsk) { s.ui.dialog = "agents-ask"; return; }
    const from = s.failover.order.map((id) => account(s, id)).find((a) => !full(a));
    if (!from) { VC.toast("Every account is already at its limit"); return; }
    if (from.windows.length) from.windows[0].used = 1;
    else if (from.capCents != null) from.spentCents = from.capCents;
    else from.limitHit = true;
    hopFrom(s, from, s.failover.order.indexOf(from.id) + 1);
  });

  VC.dialog("agents-ask", {
    title: "Switch to your other account?",
    render: (s) => {
      const ask = s.ui.agentsAsk;
      const from = ask && account(s, ask.from);
      const to = ask && account(s, ask.to);
      if (!from || !to) return "";
      const list = working(s, from);
      const was = sibling(s, to);
      return `<div class="stack">
        <div class="row">${ui.mark(was.vendor, "lg")}<div class="stack tight grow"><strong class="clip">${esc(was.label)}</strong>${ui.meter(level(was), 1, full(was) ? "fail" : "", `${Math.round(level(was) * 100)}% used`)}</div>${ui.icon("arrow")}${ui.mark(to.vendor, "lg")}<div class="stack tight grow"><strong class="clip">${esc(to.label)}</strong>${ui.meter(level(to), 1, "", `${Math.round(level(to) * 100)}% used`)}</div></div>
        <p class="small">${list.length === 1 ? `“${esc(list[0].t.title)}” would take its next turn there.` : list.length ? `${list.length} threads would take their next turn there.` : "New threads would start there."}</p>
        <div class="row">${ui.btn("Switch", "agents-ask-yes", { kind: "primary" })}${ui.btn("Skip it", "agents-ask-skip")}</div>
      </div>`;
    },
  });

  const answer = (go) => {
    const s = VC.state;
    const ask = s.ui.agentsAsk;
    const from = account(s, ask.from);
    s.ui.dialog = null;
    s.ui.agentsAsk = null;
    if (go) move(s, from, account(s, ask.to));
    else hopFrom(s, from, s.failover.order.indexOf(ask.to) + 1);
  };
  VC.on("agents-ask-yes", () => answer(true));
  VC.on("agents-ask-skip", () => answer(false));

  VC.on("agents-pair", () => {
    const s = VC.state;
    const [name, os] = COMPUTERS.find(([n]) => !s.bridges.some((b) => b.name === n)) || [`Computer ${s.bridges.length + 1}`, "Linux"];
    s.bridges.push({ id: `b${Math.max(0, ...s.bridges.map((b) => Number(b.id.slice(1)) || 0)) + 1}`, name, os, online: true, lastSeenMin: 0 });
    const letters = "ABCDEFGHJKLMNPQRSTUVWXYZ";
    s.ui.pairCode = `${Array.from({ length: 4 }, () => letters[Math.floor(Math.random() * letters.length)]).join("")}-${String(Math.floor(1000 + Math.random() * 9000))}`;
    VC.toast(`Paired ${name}`);
  });

  /* A computer that sleeps takes its agents with it: each thread it drives stalls until it wakes or the work continues in the cloud. */
  VC.on("agents-sleep", (el) => {
    const s = VC.state;
    const b = s.bridges.find((x) => x.id === el.dataset.id);
    Object.assign(b, { online: !b.online, lastSeenMin: 0 });
    s.projects.map((p) => VC.records(p.id)).forEach((c) => c.activity.filter((x) => !x.parent && x.where === b.name).forEach((x) => {
      if (!b.online && x.state === "run") Object.assign(x, { state: "wait", detail: `${b.name} asleep`, stalled: true });
      if (b.online && x.stalled) { Object.assign(x, { state: "run", detail: "" }); delete x.stalled; }
    }));
    s.projects.filter((p) => !p.capPaused).forEach((p) => VC.syncChat(p));
    VC.toast(b.online ? `${b.name} is awake` : `${b.name} is asleep`);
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
    s.bridges.filter((b) => !b.online).forEach((b) => { b.lastSeenMin += 1 / 60; VC.setText(`asleep-${b.id}`, ui.ago(b.lastSeenMin)); });
    s.accounts.forEach((a) => a.windows.forEach((w, i) => {
      w.resetsMin -= 1 / 60;
      if (w.resetsMin <= 0) { w.used = 0; w.resetsMin = LENGTH[w.name]; }
      VC.setText(`reset-${a.id}-${i}`, left(w.resetsMin));
    }));
  });
})();
