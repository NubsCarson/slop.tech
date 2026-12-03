/*
  VibeCloud prototype core.

  A screen is VC.screen(name, { shell, title, render(state) -> html, flush?, live? }).
    shell: "public" (marketing nav), "app" (rail, organization level), "project" (rail + project spine),
           "bare" (no chrome: the client review page).
    live(state) -> { key: html } repaints its data-tick regions while a slider is dragged, where a full render would end the drag.
  Records: every project keeps its own records under the keys in VC.PLACE (threads, prd, specs, design, runs, envs, containers, cache, repo, ship...).
    The open project's sit at the top level of the state, where every screen reads them; every other project's wait in state.records under its id,
    and state.here names the project whose records are at the top. A render brings ui.project's records to the top. VC.records(id) is a project's records wherever they are.
    VC.tick(fn, { each: true }) runs fn once per project, with that project's records at the top and VC.project() that project; it draws nothing and toasts nothing for a project not in view.
  Organizations: a person belongs to several. The open one's records (VC.ORG, the project records included) sit at the top; the others wait in state.orgs. VC.switchOrg(name).
    An organization's accounts and fallback order are its own: the person's subscriptions in every one of them, an API key or metered account only in the organization that added it. VC.personal(state) is the first kind.
  Markup talks back through data attributes, never inline handlers:
    data-go="screen"                 navigate
    data-act="name" data-*="..."     run VC.on("name", (el, event, data) => ...); the view re-renders after it
                                     VC.act("name", data) runs the same action from code, with no render
    data-model="path.to.value"       two-way bind an input to VC.state without re-rendering
    data-model-live                  add to re-render on every change (a slider re-renders when it is let go)
    <form data-submit="name">        run VC.on("name") on submit (Enter, or Cmd+Enter in a textarea)
  A screen's own CSS goes through VC.css(`...`) once, at the top of its file, built on the tokens in styles.css.
  VC.drawer(name, { title, render }) and VC.dialog(name, { title, wide?, render }) open with
    data-act="open-drawer" data-name="..." and data-act="open-dialog" data-name="..." data-arg="...".
  Approvals: what needs a passkey is the person's setting, prefs.approve ("ask" or "auto" per kind, "always" for production and restores; spend asks above spendCents).
    VC.needs(key, cents) says whether an action needs one. VC.ask(key, act, data, { title, detail, cents }) opens the step-up dialog
    for an action that needs one and returns true; "Approve with passkey" runs act again with data.confirmed. ui.confirm(label, act, { key, cents, data, kind, icon })
    is a dialog's confirm button that is "Approve with passkey" when its key needs one.
  Live numbers: give an element data-tick="key" and update it from VC.tick with VC.setText(key, html).
    VC.tick(fn, { first: true }) runs fn before the tickers already registered.
  A render keeps focus (by id, else by the control's data attributes), the scroll of #view, .scroll-x, .drawer-body, .dialog and .rail-scroll,
    and a [data-stick-bottom="key"] list at its end unless the reader scrolled up. A dialog takes focus when it opens and the page behind it is inert.
    Set state.ui.focus to an element id to focus it after the next render.
  VC.toast(text) shows at once and needs no render.
  Helpers: ui.usd(cents) is the text of ui.money; ui.until(minutes) a countdown ("2h 08m", "3d 1h"); ui.plural(n, "day"); ui.stepper(act, valueHtml, label, { downDisabled, upDisabled, data })
    sends data-dir -1 or 1; VC.account(id); VC.vendorOf(harness); VC.SPINE.
  VC.applyKey(key, { plan, provider, markup, included? }) prices a bill under a deal key: { off, plan, markup, allowance, included, spend, total }.
  VC.bill(state) is this month's bill as #usage shows it: { rows, provider, markup, plan, included, credit, total }, where credit is what a trial pays; staff revenue and the final invoice read it too.
  VC.wallet(state) is the wallet: { balance, rows }. It pays only usage past what the plan includes (the plan fee goes on the card), so its balance is its top-ups
    less the months it paid and this month's usage past the included amount. VC.charge(cents, line) meters cents to the open project, the month and a bill line (Containers unless named).
  State is one mutable object, VC.state, seeded in data.js. Money is integer cents; VC.ui.money formats it.
  Hash routes are plain names (#chat, #pricing): letters, digits and hyphens only.
*/
const VC = (() => {
  const screens = {};
  const actions = {};
  const tickers = [];
  const sheets = [];
  let state = {};
  let toastTimer = 0;
  let shown = { dialog: null, drawer: null };
  let opener = null;
  let ticking = null;
  let dirty = false;

  const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const get = (path) => path.split(".").reduce((o, k) => (o == null ? o : o[k]), state);
  const put = (path, value) => {
    const keys = path.split(".");
    const last = keys.pop();
    const target = keys.reduce((o, k) => o[k], state);
    target[last] = value;
  };

  const ICONS = {
    chat: "M4 5h16v11H9l-5 4z",
    doc: "M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 16h6",
    spec: "M5 4h14v16H5zM9 9l2 2 4-4M9 15h6",
    design: "M4 5h16v12H4zM9 21h6M12 17v4",
    runs: "M5 5l14 7-14 7z",
    ship: "M12 3l7 7h-4v6H9v-6H5zM5 20h14",
    box: "M4 8l8-4 8 4v8l-8 4-8-4zM4 8l8 4 8-4M12 12v8",
    cache: "M5 6c0-1.7 3.1-3 7-3s7 1.3 7 3v12c0 1.7-3.1 3-7 3s-7-1.3-7-3zM5 6c0 1.7 3.1 3 7 3s7-1.3 7-3M5 12c0 1.7 3.1 3 7 3s7-1.3 7-3",
    agents: "M12 4a3 3 0 110 6 3 3 0 010-6zM5 20c0-3.3 3.1-6 7-6s7 2.7 7 6",
    meter: "M4 18a8 8 0 1116 0M12 18l4-6",
    team: "M8 5a3 3 0 110 6 3 3 0 010-6zM2 20c0-3 2.7-5.5 6-5.5S14 17 14 20M17 6a2.5 2.5 0 110 5M16 14.6c3 .3 6 2.4 6 5.4",
    gear: "M12 9a3 3 0 110 6 3 3 0 010-6zM12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2",
    plus: "M12 5v14M5 12h14",
    minus: "M5 12h14",
    up: "M6 15l6-6 6 6",
    down: "M6 9l6 6 6-6",
    x: "M6 6l12 12M18 6L6 18",
    check: "M5 12l5 5 9-10",
    arrow: "M5 12h14M13 6l6 6-6 6",
    back: "M19 12H5M11 6l-6 6 6 6",
    link: "M10 14a4 4 0 005.7 0l3-3a4 4 0 00-5.7-5.7l-1 1M14 10a4 4 0 00-5.7 0l-3 3a4 4 0 005.7 5.7l1-1",
    copy: "M9 9h11v11H9zM5 15H4V4h11v1",
    menu: "M4 7h16M4 12h16M4 17h16",
    phone: "M8 3h8v18H8zM11 18h2",
    desktop: "M3 5h18v11H3zM8 20h8M12 16v4",
    globe: "M12 3a9 9 0 110 18 9 9 0 010-18zM3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18",
    key: "M14 4a6 6 0 11-5.2 9H7v3H4v-3l5-5A6 6 0 0114 4zM16 9h.01",
    bell: "M6 16V11a6 6 0 1112 0v5l2 2H4zM10 21h4",
    pause: "M8 5v14M16 5v14",
    stop: "M6 6h12v12H6z",
    play: "M7 5l12 7-12 7z",
    undo: "M9 7L4 12l5 5M4 12h10a6 6 0 010 12",
    branch: "M7 4v16M17 4v4a4 4 0 01-4 4H7M7 4a1.5 1.5 0 110 .01M17 4a1.5 1.5 0 110 .01M7 20a1.5 1.5 0 110 .01",
    shield: "M12 3l8 3v6c0 4.5-3.2 8-8 9-4.8-1-8-4.5-8-9V6z",
    send: "M4 12l16-8-6 16-3-6z",
    eye: "M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 9a3 3 0 110 6 3 3 0 010-6z",
    trash: "M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13",
    db: "M5 6c0-1.7 3.1-3 7-3s7 1.3 7 3-3.1 3-7 3-7-1.3-7-3zM5 6v12c0 1.7 3.1 3 7 3s7-1.3 7-3V6M5 12c0 1.7 3.1 3 7 3s7-1.3 7-3",
    bolt: "M13 2L4 14h7l-1 8 9-12h-7z",
    swarm: "M12 3v6M12 9l-7 6M12 9l7 6M5 15v4M19 15v4M12 15v6",
    comment: "M4 5h16v11H13l-5 4v-4H4z",
    download: "M12 4v11M7 11l5 5 5-5M5 20h14",
    sun: "M12 8a4 4 0 110 8 4 4 0 010-8zM12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5L19 19M5 19l1.5-1.5M17.5 6.5L19 5",
    receipt: "M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6",
    cloud: "M7 18a4 4 0 01-.6-7.96A6 6 0 0118 9.5 4.25 4.25 0 0117.5 18z",
    apple: "M12 7.5c-2.2-1.6-6.5-.9-6.5 4 0 4 2.6 8 4.6 8 .9 0 1.2-.5 1.9-.5s1 .5 1.9.5c2 0 4.6-4 4.6-8 0-4.9-4.3-5.6-6.5-4zM12 7.5c0-2 1-3.5 3-4",
    android: "M5 17a7 7 0 0114 0zM8.5 5.5l2 3.5M15.5 5.5l-2 3.5M9.5 13.5h.01M14.5 13.5h.01",
  };

  const needs = (key, cents = 0) => !!key && (key === "spend" ? cents > state.prefs.approve.spendCents : state.prefs.approve[key] !== "auto");

  const attrs = (data) => Object.entries(data || {}).map(([k, v]) => ` data-${k}="${esc(v)}"`).join("");

  const ui = {
    esc,
    icon: (name, size = 16) =>
      `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${ICONS[name] || ICONS.box}"/></svg>`,
    usd: (cents, digits = 2) => `${cents < 0 ? "-" : ""}$${(Math.abs(cents) / 100).toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits })}`,
    money: (cents, opts = {}) => `<span class="money">${ui.usd(cents, opts.precise ? 4 : 2)}</span>`,
    plural: (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`,
    dot: (tone, label) => `<span class="dot ${tone}" role="img" aria-label="${esc(label || tone)}" title="${esc(label || tone)}"></span>`,
    meter: (value, max, tone = "", label = "") =>
      `<div class="meter ${tone}" role="meter" aria-valuemin="0" aria-valuemax="${max}" aria-valuenow="${value}" aria-label="${esc(label)}"><i style="width:${Math.max(0, Math.min(100, (value / max) * 100)).toFixed(1)}%"></i></div>`,
    bar: (parts, label = "") => {
      const total = parts.reduce((n, p) => n + p.value, 0) || 1;
      return `<div class="bar" role="img" aria-label="${esc(label)}">${parts.map((p, i) => `<i class="${p.tone || "s" + ((i % 5) + 1)}" style="width:${((p.value / total) * 100).toFixed(2)}%" title="${esc(p.label || "")}"></i>`).join("")}</div>`;
    },
    spark: (values, w = 96, h = 28) => {
      const max = Math.max(...values, 1);
      const step = w / (values.length - 1 || 1);
      const pts = values.map((v, i) => `${(i * step).toFixed(1)},${(h - 2 - (v / max) * (h - 4)).toFixed(1)}`);
      return `<svg class="spark" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-hidden="true"><polygon points="0,${h} ${pts.join(" ")} ${w},${h}" fill="currentColor" opacity="0.12"/><polyline points="${pts.join(" ")}" fill="none" stroke="currentColor" stroke-width="1.5"/></svg>`;
    },
    avatar: (name, cls = "") => `<span class="avatar ${cls}" title="${esc(name)}">${esc(name.split(/\s+/).map((p) => p[0]).slice(0, 2).join("").toUpperCase())}</span>`,
    mark: (vendorId, cls = "") => {
      const v = (state.vendors || {})[vendorId] || { short: "?", name: vendorId };
      return `<span class="mark ${cls}" title="${esc(v.name)}">${esc(v.short)}</span>`;
    },
    btn: (label, act, opts = {}) => {
      const data = attrs(opts.data);
      const hook = opts.go ? ` data-go="${opts.go}"` : act ? ` data-act="${act}"` : "";
      return `<button type="button" class="btn ${opts.kind || ""} ${opts.size || ""}"${hook}${data}${opts.disabled ? " disabled" : ""}${opts.label ? ` aria-label="${esc(opts.label)}"` : ""}>${opts.icon ? ui.icon(opts.icon) : ""}${label ? `<span>${esc(label)}</span>` : ""}</button>`;
    },
    seg: (model, options, opts = {}) => {
      const current = get(model);
      return `<div class="seg" role="group"${opts.label ? ` aria-label="${esc(opts.label)}"` : ""}>${options.map(([value, label, icon]) => `<button type="button" data-act="set" data-path="${model}" data-value="${esc(value)}" aria-pressed="${String(current) === String(value)}">${icon ? ui.icon(icon, 14) : ""}${esc(label)}</button>`).join("")}</div>`;
    },
    stepper: (act, value, label, opts = {}) => {
      const step = (dir, icon, word, off) => `<button type="button" class="btn icon sm" data-act="${act}" data-dir="${dir}"${attrs(opts.data)} aria-label="${word} ${esc(label)}"${off ? " disabled" : ""}>${ui.icon(icon, 14)}</button>`;
      return `<span class="row tight">${step(-1, "minus", "Lower", opts.downDisabled)}${value}${step(1, "plus", "Raise", opts.upDisabled)}</span>`;
    },
    passkey: (act, data, what, size = "") => `<button type="button" class="btn primary ${size}" data-act="passkey" data-run="${act}" data-what="${esc(what)}"${attrs(data)}>${ui.icon("key")}<span>Approve with passkey</span></button>`,
    confirm: (label, act, opts = {}) => (needs(opts.key, opts.cents) ? ui.passkey(act, opts.data, opts.what || label) : ui.btn(label, act, { kind: opts.kind ?? "danger", icon: opts.icon, data: opts.data })),
    cmd: (text) => `<div class="cmd"><code>${esc(text)}</code><button type="button" class="btn ghost icon sm" data-act="copy" data-text="${esc(text)}" aria-label="Copy command">${ui.icon("copy", 14)}</button></div>`,
    ago: (minutes) => (minutes < 1 ? "now" : minutes < 60 ? `${Math.round(minutes)}m` : minutes < 1440 ? `${Math.round(minutes / 60)}h` : `${Math.round(minutes / 1440)}d`),
    until: (minutes) => (minutes >= 1440 ? `${Math.floor(minutes / 1440)}d ${Math.floor((minutes % 1440) / 60)}h` : ui.dur(Math.max(0, minutes) * 60)),
    dur: (seconds) => (seconds < 60 ? `${Math.round(seconds)}s` : seconds < 3600 ? `${Math.floor(seconds / 60)}m ${String(Math.round(seconds % 60)).padStart(2, "0")}s` : `${Math.floor(seconds / 3600)}h ${String(Math.floor((seconds % 3600) / 60)).padStart(2, "0")}m`),
    bytes: (mb) => (mb >= 1000 ? `${(mb / 1000).toFixed(1)} GB` : `${Math.round(mb)} MB`),
  };

  const project = () => state.projects.find((p) => p.id === (ticking ? state.here : state.ui.project)) || state.projects[0];

  /* A project's records and an organization's: the open one's at the top level, the rest put away. */
  const PLACE = ["goal", "threads", "activity", "messages", "prd", "specs", "storyDrafts", "design", "runs", "runTraces", "devices", "envs", "resources", "traffic", "deploys", "secrets", "targets", "builds", "containers", "containersDeleted", "sweeps", "cache", "repo", "ship"];
  const ORG = ["org", "projects", "deleted", "here", "records", "inbox", "billing", "team", "notices", "audit", "accounts", "failover", ...PLACE];
  const take = (from, keys) => Object.fromEntries(keys.map((k) => [k, from[k]]));
  const records = (id) => (id === state.here ? state : state.records[id]);
  const focus = (id) => {
    if (!id || id === state.here || !state.records[id]) return;
    if (state.here) state.records[state.here] = take(state, PLACE);
    Object.assign(state, state.records[id]);
    delete state.records[id];
    state.here = id;
  };
  const switchOrg = (name) => {
    const at = state.orgs.findIndex((o) => o.org.name === name);
    if (at < 0) return;
    const [next] = state.orgs.splice(at, 1);
    state.orgs.push(take(state, ORG));
    Object.assign(state, next);
    state.ui.project = state.here;
  };
  const account = (id) => state.accounts.find((a) => a.id === id) || state.accounts[0];
  const personal = (s) => {
    const accounts = s.accounts.filter((a) => a.where === "local" || a.where === "box");
    return { accounts, failover: { order: s.failover.order.filter((id) => accounts.some((a) => a.id === id)), lastSwitch: null } };
  };
  const vendorOf = (harness) => Object.keys(state.vendors).find((id) => state.vendors[id].harness === harness) || "claude";

  const SPINE = [
    ["chat", "Chat", "chat"],
    ["prd", "PRD", "doc"],
    ["specs", "Specs", "spec"],
    ["design", "Design", "design"],
    ["runs", "Runs", "runs"],
    ["ship", "Ship", "ship"],
  ];
  const PROJECT_MORE = [
    ["containers", "Containers", "box"],
    ["cache", "Cache", "cache"],
    ["repo", "Repository", "branch"],
  ];
  const ORG_NAV = [
    ["agents", "Agents", "agents"],
    ["usage", "Usage", "meter"],
    ["team", "Team", "team"],
    ["prefs", "Preferences", "gear"],
  ];

  const navLink = (name, label, icon, current, extra = "") =>
    `<a href="#${name}" data-go="${name}"${current === name ? ' aria-current="page"' : ""}>${ui.icon(icon)}<span class="clip grow">${esc(label)}</span>${extra}</a>`;

  /* The meter that is always in view: this month's spend against the cap, and what is running now. */
  const spend = () => {
    const b = state.billing;
    const ratio = b.spentCents / b.capCents;
    const running = state.projects.reduce((n, x) => n + x.running, 0);
    const paused = ratio >= 1;
    return {
      when: b.trial ? `Trial, ${b.trial.daysLeft}d left` : b.month,
      label: `${ui.usd(b.spentCents)} of ${ui.usd(b.capCents)} ${b.trial ? `trial used, ${b.trial.daysLeft} days left` : `spent in ${b.month}`}, ${paused ? "builds paused at the cap" : `${running} running`}`,
      bar: ui.meter(b.spentCents, b.capCents, paused ? "fail" : ratio >= 0.8 ? "warn" : "", "Spend against the monthly cap"),
      now: paused
        ? `<span class="tone-fail" role="img" aria-label="builds paused at the cap" title="builds paused at the cap">${ui.icon("pause", 14)}</span>`
        : `<span class="row tight">${ui.dot(running ? "run" : "off", running ? `${running} running` : "nothing running")}<span class="num" data-tick="running">${running}</span></span>`,
    };
  };

  /* Once the wallet is empty, production's countdown, then its stop. */
  const stopsIn = (b, short) => (b.stop.stopped ? (short ? "Stopped" : "Production stopped") : `${short ? "Stops" : "Production stops"} in ${Math.floor(b.stop.leftSecs / 3600)}h ${String(Math.floor((b.stop.leftSecs % 3600) / 60)).padStart(2, "0")}m`);

  const rail = (current) => {
    const p = project();
    const m = spend();
    return `<aside class="rail" aria-label="Navigation">
      <a class="brand" href="#projects" data-go="projects">${ui.icon("cloud", 20)}<span>VibeCloud</span></a>
      <div class="rail-scroll">
        <nav class="nav" aria-label="Projects">
          <div class="row between"><span class="nav-label">Projects</span><button type="button" class="btn ghost icon sm" data-act="new-project" aria-label="New project" style="width:auto">${ui.icon("plus", 14)}</button></div>
          ${state.projects.map((x) => `<button type="button" data-act="open-project" data-id="${x.id}"${x.id === p.id && screens[current].shell === "project" ? ' aria-current="page"' : ""}>${ui.dot(x.running ? "run" : x.waiting ? "wait" : "ok", x.running ? "working" : x.waiting ? "waiting on you" : "idle")}<span class="clip grow">${esc(x.name)}</span>${x.waiting ? `<span class="num tiny tone-warn">${x.waiting}</span>` : ""}</button>`).join("")}
        </nav>
        ${screens[current].shell === "project" ? `<nav class="nav" aria-label="Project infrastructure"><span class="nav-label">${esc(p.name)}</span>${PROJECT_MORE.map(([n, l, i]) => navLink(n, l, i, current)).join("")}</nav>` : ""}
        <nav class="nav" aria-label="Organization"><button type="button" class="nav-label rail-org" data-act="open-dialog" data-name="orgs" aria-label="${esc(state.org.name)}, switch organization"><span class="clip grow">${esc(state.org.name)}</span>${ui.icon("down", 12)}</button>${ORG_NAV.map(([n, l, i]) => navLink(n, l, i, current)).join("")}</nav>
        ${state.me.staff ? `<nav class="nav" aria-label="VibeCloud staff"><span class="nav-label">VibeCloud</span>${navLink("admin", "Staff", "shield", current)}</nav>` : ""}
      </div>
      <button type="button" class="card pick" data-go="usage" aria-label="${m.label}">
        <div class="row between small"><span class="quiet">${esc(m.when)}</span>${m.now}</div>
        <div class="big" data-tick="spend">${ui.money(state.billing.spentCents)}</div>
        ${m.bar}
        ${state.billing.stop ? `<div class="row tight small tone-fail">${ui.icon("stop", 14)}<span class="clip" data-tick="stop-short">${stopsIn(state.billing, true)}</span></div>` : ""}
      </button>
    </aside>`;
  };

  const topbar = (name, screen) => {
    const p = project();
    const isProject = screen.shell === "project";
    const m = spend();
    const waiting = state.inbox.filter((i) => !i.done).length;
    return `<header class="topbar">
      <button type="button" class="btn ghost icon menu-btn" data-act="toggle-rail" aria-label="Menu">${ui.icon("menu")}</button>
      ${isProject ? `<nav class="spine" aria-label="Project">${SPINE.map(([n, l, i]) => `<a href="#${n}" data-go="${n}"${n === name ? ' aria-current="page"' : ""}>${ui.icon(i)}<span>${l}</span>${p.spine[n] ? ui.dot(p.spine[n][0], p.spine[n][1]) : ""}</a>`).join("")}</nav>` : `<h1 class="clip">${esc(screen.title || "")}</h1>`}
      <div class="row right">
        ${isProject ? `<button type="button" class="btn sm" data-act="open-drawer" data-name="activity" aria-label="${p.running} running in ${esc(p.name)}">${ui.dot(p.running ? "run" : "off", p.running ? "running" : "idle")}<span class="num">${p.running}</span></button>` : ""}
        <a class="topbar-meter" href="#usage" data-go="usage" aria-label="${m.label}"><span class="row tight">${state.billing.stop ? `<span class="tone-fail" role="img" aria-label="${stopsIn(state.billing)}" title="${stopsIn(state.billing)}">${ui.icon("stop", 14)}</span>` : isProject ? "" : m.now}<span data-tick="spend">${ui.money(state.billing.spentCents)}</span></span>${m.bar}</a>
        <button type="button" class="btn ghost icon" data-act="open-drawer" data-name="inbox" aria-label="${waiting} waiting on you">${ui.icon("bell")}${waiting ? `<span class="num tiny tone-warn">${waiting}</span>` : ""}</button>
        <button type="button" class="btn ghost icon" data-act="toggle-theme" aria-label="Switch theme">${ui.icon("sun")}</button>
        <a href="#prefs" data-go="prefs" aria-label="Your account">${ui.avatar(state.me.name)}</a>
      </div>
    </header>`;
  };

  const publicNav = (name) => `<header class="public-nav">
      <a class="brand" href="#home" data-go="home">${ui.icon("cloud", 22)}<span>VibeCloud</span></a>
      <nav class="links" aria-label="Site">
        ${[["pricing", "Pricing"], ["connect", "Connect"]].map(([n, l]) => `<a href="#${n}" data-go="${n}"${name === n ? ' aria-current="page"' : ""}>${l}</a>`).join("")}
        ${state.me.signedIn ? ui.btn("Open app", null, { go: "projects", kind: "primary", size: "sm" }) : `<a href="#signin" data-act="signin-mode" data-mode="in"${name === "signin" && state.ui.signinMode === "in" ? ' aria-current="page"' : ""}>Sign in</a>${ui.btn("Start free", "signin-mode", { kind: "primary", size: "sm", data: { mode: "join" } })}`}
      </nav>
    </header>`;

  const drawers = {};
  const dialogs = {};

  const chrome = (name, screen, body) => {
    if (screen.shell === "bare") return body;
    if (screen.shell === "public") return `<div class="public">${publicNav(name)}<main class="public-body">${body}</main></div>`;
    return `<div class="shell${state.ui.rail ? " rail-open" : ""}">${rail(name)}<div class="main">${topbar(name, screen)}<main class="view${screen.flush ? " flush" : ""}" id="view">${body}</main></div></div>`;
  };

  const overlays = () => {
    let out = "";
    if (state.ui.drawer && drawers[state.ui.drawer]) {
      const d = drawers[state.ui.drawer];
      out += `<aside class="drawer" tabindex="-1" aria-label="${esc(d.title)}"><div class="drawer-head"><h2 class="grow">${esc(d.title)}</h2>${ui.btn("", "close-drawer", { kind: "ghost icon", icon: "x", label: "Close" })}</div><div class="drawer-body">${d.render(state)}</div></aside>`;
    }
    if (state.ui.dialog && dialogs[state.ui.dialog]) {
      const d = dialogs[state.ui.dialog];
      out += `<div class="overlay" data-act="close-dialog" data-self="1"><div class="dialog ${d.wide ? "wide" : ""}" role="dialog" aria-modal="true" tabindex="-1" aria-label="${esc(d.title)}"><div class="row between"><h2>${esc(d.title)}</h2>${ui.btn("", "close-dialog", { kind: "ghost icon", icon: "x", label: "Close" })}</div>${d.render(state)}</div></div>`;
    }
    return out;
  };

  const current = () => {
    const hash = (location.hash || "").replace(/^#/, "");
    const name = screens[hash] ? hash : screens.home ? "home" : Object.keys(screens)[0];
    const needsProject = screens[name].shell === "project" || name === "review";
    return needsProject && !state.projects.length && screens.projects ? "projects" : name;
  };

  const keyOf = (el) => {
    if (!el || !el.dataset) return null;
    if (el.id) return { id: el.id };
    return Object.keys(el.dataset).length ? { tag: el.tagName, data: JSON.stringify(el.dataset) } : null;
  };
  const byKey = (root, key) => {
    if (!key) return null;
    return key.id ? document.getElementById(key.id) : [...root.querySelectorAll(key.tag)].find((el) => JSON.stringify(el.dataset) === key.data);
  };

  const SCROLLERS = ["#view", ".scroll-x", ".drawer-body", ".dialog", ".rail-scroll"];

  let pinAt = null;
  const render = () => {
    if (ticking) { dirty = true; return; }
    const root = document.getElementById("app");
    const name = current();
    const screen = screens[name];
    const same = root.dataset.screen === name;
    const active = document.activeElement;
    const held = keyOf(active);
    let sel = null;
    try { if (held && typeof active.selectionStart === "number") sel = [active.selectionStart, active.selectionEnd]; } catch (e) { sel = null; }
    const scrolls = same ? SCROLLERS.map((q) => [...root.querySelectorAll(q)].map((el) => [el.scrollLeft, el.scrollTop])) : [];
    const lists = same ? [...root.querySelectorAll("[data-stick-bottom]")].map((el) => ({ key: el.dataset.stickBottom, count: el.childElementCount, top: el.scrollTop, atEnd: el.scrollHeight - el.scrollTop - el.clientHeight < 8 })) : [];
    focus(state.ui.project);
    root.innerHTML = chrome(name, screen, screen.render(state)) + overlays();
    root.dataset.screen = name;
    document.title = screen.title ? `${screen.title} · VibeCloud` : "VibeCloud";
    scrolls.forEach((was, i) => root.querySelectorAll(SCROLLERS[i]).forEach((el, j) => { if (was[j]) [el.scrollLeft, el.scrollTop] = was[j]; }));
    root.querySelectorAll("[data-stick-bottom]").forEach((el, i) => {
      const was = lists[i];
      el.scrollTop = was && !was.atEnd && was.key === el.dataset.stickBottom && was.count === el.childElementCount ? was.top : el.scrollHeight;
    });
    const spine = root.querySelector(".spine");
    const here = spine && spine.querySelector('[aria-current="page"]');
    if (here) spine.scrollLeft = here.offsetLeft - (spine.clientWidth - here.offsetWidth) / 2;
    const wide = root.querySelector(".design-wide");
    const pin = wide && wide.querySelector('.pin[aria-current="true"]');
    if (pin && (!same || state.ui.pin !== pinAt)) wide.scrollLeft += pin.getBoundingClientRect().left - wide.getBoundingClientRect().left - (wide.clientWidth - pin.offsetWidth) / 2;
    pinAt = state.ui.pin;
    const foot = root.querySelector(".chat-foot");
    if (foot) document.documentElement.style.setProperty("--composer-h", `${foot.offsetHeight}px`);
    else document.documentElement.style.removeProperty("--composer-h");

    const { dialog, drawer } = state.ui;
    if (dialog) [...root.children].forEach((el) => { el.inert = !el.classList.contains("overlay"); });
    const opened = dialog && dialog !== shown.dialog ? ".dialog" : drawer && drawer !== shown.drawer ? ".drawer" : null;
    if (opened && !shown.dialog && !shown.drawer) opener = held;
    const closed = (shown.dialog || shown.drawer) && !dialog && !drawer;
    shown = { dialog, drawer };
    const wanted = state.ui.focus && document.getElementById(state.ui.focus);
    state.ui.focus = null;
    const back = !wanted && !opened && byKey(root, held);
    const target = wanted || (opened ? root.querySelector(`${opened} :is(input, textarea, select)`) || root.querySelector(opened) : back || (closed && byKey(root, opener)));
    if (closed) opener = null;
    if (!target) return;
    target.focus();
    if (back && sel && target.setSelectionRange) try { target.setSelectionRange(sel[0], sel[1]); } catch (e) { sel = null; }
  };

  const go = (name) => {
    state.ui.rail = false;
    state.ui.drawer = null;
    state.ui.dialog = null;
    if (current() === name) render();
    else location.hash = name;
  };

  const toast = (text) => {
    if (ticking && state.here !== ticking.home) return;
    const box = document.getElementById("toasts");
    box.innerHTML = `<div class="toast">${esc(text)}</div>`;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { box.innerHTML = ""; }, 2200);
  };

  const on = (name, fn) => { actions[name] = fn; };
  const act = (name, data = {}) => actions[name] && actions[name]({ dataset: data }, null, data);
  const setText = (key, html) => (ticking && state.here !== ticking.home) || document.querySelectorAll(`[data-tick="${key}"]`).forEach((el) => { el.innerHTML = html; });

  on("set", (el) => {
    const raw = el.dataset.value;
    put(el.dataset.path, raw === "true" ? true : raw === "false" ? false : /^-?\d+(\.\d+)?$/.test(raw) ? Number(raw) : raw);
  });
  on("toggle-rail", () => { state.ui.rail = !state.ui.rail; });
  on("toggle-theme", () => {
    const dark = document.documentElement.dataset.theme ? document.documentElement.dataset.theme === "dark" : matchMedia("(prefers-color-scheme: dark)").matches;
    document.documentElement.dataset.theme = dark ? "light" : "dark";
  });
  on("open-drawer", (el) => { state.ui.drawer = el.dataset.name; });
  on("close-drawer", () => { state.ui.drawer = null; });
  on("open-dialog", (el) => { state.ui.rail = false; state.ui.dialog = el.dataset.name; state.ui.dialogArg = el.dataset.arg || null; });
  on("close-dialog", () => { state.ui.dialog = null; });
  on("open-project", (el) => { state.ui.project = el.dataset.id; go("chat"); });
  on("copy", (el) => {
    toast("Copied");
    try { navigator.clipboard.writeText(el.dataset.text).catch(() => {}); } catch (e) { /* no clipboard in this frame */ }
  });
  on("toast", (el) => toast(el.dataset.text));

  const ask = (key, act, data, what) => {
    if (data.confirmed || !needs(key, what.cents)) return false;
    const plain = Object.fromEntries(Object.entries(data).filter(([k, v]) => k !== "act" && k !== "confirmed" && v != null));
    state.ui.pending = { act, data: plain, title: what.title, detail: what.detail || "" };
    state.ui.dialog = "stepup";
    return true;
  };
  /* A passkey approves one action: it is recorded, then the action runs once, confirmed. An inbox approval records itself. */
  on("passkey", (el) => {
    const { run, what, act, ...data } = { ...el.dataset };
    state.ui.dialog = null;
    state.ui.pending = null;
    if (run !== "approve") state.audit.unshift({ icon: "shield", what: `Approved: ${what}`, by: state.me.name, channel: data.channel || "web", minutesAgo: 0 });
    const confirmed = { ...data, confirmed: "1" };
    actions[run]({ dataset: confirmed }, null, confirmed);
  });
  dialogs.stepup = {
    title: "Confirm it's you",
    render: (s) => {
      const p = s.ui.pending;
      if (!p) return "";
      return `<div class="stack"><strong>${esc(p.title)}</strong>${p.detail ? `<p class="small quiet">${esc(p.detail)}</p>` : ""}
        ${ui.passkey(p.act, p.data, p.title, "lg")}
        ${p.act === "approve" ? ui.btn("Refuse", "refuse", { data: { id: p.data.id, ...(p.data.channel && { channel: p.data.channel }) } }) : ui.btn("Cancel", "close-dialog")}</div>`;
    },
  };

  /* One second: every ticker once, a project's once per project with its records at the top; what they asked to redraw is drawn after. */
  const pulse = () => {
    ticking = { home: state.here };
    tickers.forEach(({ fn, each }) => {
      if (!each) { fn(state); return; }
      const home = state.here;
      state.projects.map((p) => p.id).forEach((id) => { focus(id); fn(state); });
      focus(home);
    });
    ticking = null;
    if (dirty) { dirty = false; render(); }
  };

  const boot = (seed) => {
    state = seed;
    const sheet = document.createElement("style");
    sheet.textContent = sheets.join("\n");
    document.head.appendChild(sheet);
    document.body.insertAdjacentHTML("beforeend", '<div class="toasts" id="toasts" role="status"></div>');
    document.addEventListener("click", (ev) => {
      if (state.ui.rail && !ev.target.closest(".rail")) { state.ui.rail = false; render(); return; }
      const goEl = ev.target.closest("[data-go]");
      let actEl = ev.target.closest("[data-act]");
      if (actEl && actEl.dataset.self && ev.target !== actEl) actEl = null;
      if (actEl && (!goEl || actEl.contains(goEl) === false || actEl === goEl)) {
        const fn = actions[actEl.dataset.act];
        if (fn) {
          if (actEl.tagName === "A") ev.preventDefault();
          const before = location.hash;
          fn(actEl, ev, actEl.dataset);
          if (location.hash === before) render();
          return;
        }
      }
      if (goEl) { ev.preventDefault(); go(goEl.dataset.go); }
    });
    const bind = (ev) => {
      const el = ev.target.closest("[data-model]");
      if (!el) return;
      const value = el.type === "checkbox" ? el.checked : el.type === "range" || el.type === "number" ? Number(el.value) : el.value;
      put(el.dataset.model, value);
      if (el.type === "range" && ev.type === "input") Object.entries((screens[current()].live || (() => ({})))(state)).forEach(([key, html]) => setText(key, html));
      else if (el.hasAttribute("data-model-live") || el.type === "checkbox") render();
    };
    document.addEventListener("input", bind);
    document.addEventListener("change", bind);
    document.addEventListener("submit", (ev) => {
      ev.preventDefault();
      const fn = actions[ev.target.dataset.submit];
      if (fn) { fn(ev.target, ev, ev.target.dataset); render(); }
    });
    document.addEventListener("keydown", (ev) => {
      if (ev.key === "Escape" && (state.ui.dialog || state.ui.drawer || state.ui.rail)) { state.ui.dialog = null; state.ui.drawer = null; state.ui.rail = false; render(); }
      if (ev.key === "Enter" && (ev.metaKey || ev.ctrlKey)) {
        const form = ev.target.closest("form[data-submit]");
        if (form) form.requestSubmit();
      }
    });
    window.addEventListener("hashchange", render);
    setInterval(pulse, 1000);
    render();
  };

  /* What a bill comes to under a deal key: a percent key takes its share off the plan fee and the markup; an unlimited key waives both and pays provider cost up to its allowance. */
  const applyKey = (key, bill) => {
    const unlimited = !!key && key.kind === "unlimited";
    const off = !key ? 0 : unlimited ? 1 : key.percent / 100;
    const plan = Math.round(bill.plan * (1 - off));
    const markup = Math.round(bill.markup * (1 - off));
    const allowance = unlimited ? Math.min(key.capCents, bill.provider) : 0;
    const spend = bill.provider + markup - allowance;
    const included = unlimited ? 0 : Math.min(bill.included || 0, spend);
    return { off, plan, markup, allowance, included, spend, total: plan + spend - included };
  };

  /* What the month's usage metered at list price plus the full markup, before what a key took off; the live part the clock adds lands on the line it was charged to. */
  const bill = (s) => {
    const b = s.billing;
    const sum = (list) => list.reduce((n, x) => n + x, 0);
    const metered = (l) => (VC_UNIT_SECS[l.unit] ? sum(Object.values((b.liveSecs || {})[l.cat] || {})) / VC_UNIT_SECS[l.unit] : 0);
    const rows = b.lines.map((l) => ({ ...l, qty: l.own ? l.qty : VC_QTY(l.unit, (l.amount || 0) + metered(l)), provider: l.costCents, markup: l.markupCents }));
    const live = b.spentCents + b.keyOff.provider + b.keyOff.markup - sum(rows.map((r) => r.provider + r.markup));
    const own = Object.fromEntries(rows.map((r) => [r.cat, sum(Object.values((b.live || {})[r.cat] || {}))]));
    const add = (r, cents) => { const provider = Math.round(cents / (1 + b.markup)); r.provider += provider; r.markup += cents - provider; };
    rows.forEach((r) => add(r, own[r.cat]));
    add(rows[0], live - sum(Object.values(own)));
    const plan = b.planCents * s.org.seats;
    const included = Math.min(b.planIncludedCents * s.org.seats, b.spentCents);
    const credit = b.trial ? Math.min(b.capCents, b.spentCents) : 0;
    return { rows, provider: sum(rows.map((r) => r.provider)), markup: sum(rows.map((r) => r.markup)), plan, included, credit, total: plan + b.spentCents - included - credit };
  };

  /* The wallet pays usage past what the plan includes: its top-ups, less what it paid for earlier months, less this month's usage past the included amount.
     A trial's wallet is its trial credit. */
  const wallet = (s) => {
    const b = s.billing;
    if (b.trial) return { balance: b.capCents - b.spentCents, rows: [] };
    const included = b.planIncludedCents * s.org.seats;
    const past = Math.max(0, b.spentCents - included);
    const rows = [...(past ? [{ cents: -past, what: `${b.month} past ${ui.usd(included)} included`, month: b.month, live: true, minutesAgo: 0 }] : []), ...b.ledger];
    return { balance: rows.reduce((n, r) => n + r.cents, 0), rows, included, past };
  };
  /* A new container's name: the project's prefix and the next number. */
  const boxId = (s) => `${project().short}-${Math.max(0, ...s.containers.map((c) => Number(c.id.split("-")[1]) || 0)) + 1}`;
  /* A check runs on a box of its own, made for it and gone when it ends. */
  const checkBox = (s, run, thread) => {
    const id = `${project().short}-c${run.slice(2)}`;
    s.containers.push({ id, role: "Check", size: "8 vCPU, 16 GB", state: "busy", thread, idleSecs: 0, billedSecs: 0, rate: s.rates["8 vCPU, 16 GB"], start: "snapshot", startSecs: 3 });
    return id;
  };
  /* The bill line a box's time lands on. */
  const lineOf = (box) => (box.role === "Check" ? "Checks" : /^mac-/.test(box.id || box) ? "Mac runners" : /^win-/.test(box.id || box) ? "Windows runners" : "Containers");
  /* Metered cents land on the open project, on the month and on the bill's line, whole cents at a time; the metered seconds land on the line's quantity. */
  const charge = (cents, line = "Containers", secs = 0) => {
    const p = project();
    if (!p) return;
    const time = ((state.billing.liveSecs ||= {})[line] ||= {});
    time[p.id] = (time[p.id] || 0) + secs;
    p.fraction = (p.fraction || 0) + cents;
    if (p.fraction < 1) return;
    const whole = Math.floor(p.fraction);
    p.fraction -= whole;
    p.spentCents += whole;
    state.billing.spentCents += whole;
    const lane = ((state.billing.live ||= {})[line] ||= {});
    lane[p.id] = (lane[p.id] || 0) + whole;
  };

  return {
    get state() { return state; },
    applyKey, bill, needs, ask, lineOf,
    ui, esc, put, on, act, go, toast, render, project, account, personal, vendorOf, boot, current, setText, SPINE, PLACE, ORG, records, focus, switchOrg, wallet, charge, boxId, checkBox, stopsIn,
    screen: (name, def) => { screens[name] = def; },
    drawer: (name, def) => { drawers[name] = def; },
    dialog: (name, def) => { dialogs[name] = def; },
    tick: (fn, opts = {}) => (opts.first ? tickers.unshift({ fn, ...opts }) : tickers.push({ fn, ...opts })),
    css: (text) => sheets.push(text),
  };
})();
