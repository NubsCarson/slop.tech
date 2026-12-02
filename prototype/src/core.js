/*
  VibeCloud prototype core.

  A screen is VC.screen(name, { shell, title, render(state) -> html, flush? }).
    shell: "public" (marketing nav), "app" (rail, organization level), "project" (rail + project spine),
           "bare" (no chrome: the client review page).
  Markup talks back through data attributes, never inline handlers:
    data-go="screen"                 navigate
    data-act="name" data-*="..."     run VC.on("name", (el, event, data) => ...); the view re-renders after it
    data-model="path.to.value"       two-way bind an input to VC.state without re-rendering
    data-model-live                  add to re-render on every change (a slider re-renders when it is let go)
    <form data-submit="name">        run VC.on("name") on submit (Enter, or Cmd+Enter in a textarea)
  A screen's own CSS goes through VC.css(`...`) once, at the top of its file, built on the tokens in styles.css.
  VC.drawer(name, { title, render }) and VC.dialog(name, { title, wide?, render }) open with
    data-act="open-drawer" data-name="..." and data-act="open-dialog" data-name="..." data-arg="...".
  Live numbers: give an element data-tick="key" and update it from VC.tick with VC.setText(key, html).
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
    more: "M5 12h.01M12 12h.01M19 12h.01",
    receipt: "M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6",
    cloud: "M7 18a4 4 0 01-.6-7.96A6 6 0 0118 9.5 4.25 4.25 0 0117.5 18z",
  };

  const ui = {
    esc,
    icon: (name, size = 16) =>
      `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${ICONS[name] || ICONS.box}"/></svg>`,
    money: (cents, opts = {}) => {
      const sign = cents < 0 ? "-" : "";
      const abs = Math.abs(cents) / 100;
      const digits = opts.precise ? 4 : 2;
      return `<span class="money">${sign}$${abs.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits })}</span>`;
    },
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
      const data = Object.entries(opts.data || {}).map(([k, v]) => ` data-${k}="${esc(v)}"`).join("");
      const hook = opts.go ? ` data-go="${opts.go}"` : act ? ` data-act="${act}"` : "";
      return `<button type="button" class="btn ${opts.kind || ""} ${opts.size || ""}"${hook}${data}${opts.disabled ? " disabled" : ""}${opts.label ? ` aria-label="${esc(opts.label)}"` : ""}>${opts.icon ? ui.icon(opts.icon) : ""}${label ? `<span>${esc(label)}</span>` : ""}</button>`;
    },
    seg: (model, options, opts = {}) => {
      const current = get(model);
      return `<div class="seg" role="group"${opts.label ? ` aria-label="${esc(opts.label)}"` : ""}>${options.map(([value, label, icon]) => `<button type="button" data-act="set" data-path="${model}" data-value="${esc(value)}" aria-pressed="${String(current) === String(value)}">${icon ? ui.icon(icon, 14) : ""}${esc(label)}</button>`).join("")}</div>`;
    },
    cmd: (text) => `<div class="cmd"><code>${esc(text)}</code><button type="button" class="btn ghost icon sm" data-act="copy" data-text="${esc(text)}" aria-label="Copy command">${ui.icon("copy", 14)}</button></div>`,
    ago: (minutes) => (minutes < 1 ? "now" : minutes < 60 ? `${Math.round(minutes)}m` : minutes < 1440 ? `${Math.round(minutes / 60)}h` : `${Math.round(minutes / 1440)}d`),
    dur: (seconds) => (seconds < 60 ? `${Math.round(seconds)}s` : seconds < 3600 ? `${Math.floor(seconds / 60)}m ${String(Math.round(seconds % 60)).padStart(2, "0")}s` : `${Math.floor(seconds / 3600)}h ${String(Math.floor((seconds % 3600) / 60)).padStart(2, "0")}m`),
    bytes: (mb) => (mb >= 1024 ? `${(mb / 1024).toFixed(1)} GB` : `${Math.round(mb)} MB`),
  };

  const project = () => state.projects.find((p) => p.id === state.ui.project) || state.projects[0];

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

  const rail = (current) => {
    const p = project();
    const running = state.projects.reduce((n, x) => n + x.running, 0);
    return `<aside class="rail" aria-label="Navigation">
      <a class="brand" href="#projects" data-go="projects">${ui.icon("cloud", 20)}<span>VibeCloud</span></a>
      <div class="rail-scroll">
        <nav class="nav" aria-label="Projects">
          <div class="row between"><span class="nav-label">Projects</span><button type="button" class="btn ghost icon sm" data-act="new-project" aria-label="New project" style="width:auto">${ui.icon("plus", 14)}</button></div>
          ${state.projects.map((x) => `<button type="button" data-act="open-project" data-id="${x.id}"${x.id === p.id && screens[current].shell === "project" ? ' aria-current="page"' : ""}>${ui.dot(x.running ? "run" : x.waiting ? "wait" : "ok", x.running ? "working" : x.waiting ? "waiting on you" : "idle")}<span class="clip grow">${esc(x.name)}</span>${x.waiting ? `<span class="num tiny tone-warn">${x.waiting}</span>` : ""}</button>`).join("")}
        </nav>
        ${screens[current].shell === "project" ? `<nav class="nav" aria-label="Project infrastructure"><span class="nav-label">${esc(p.name)}</span>${PROJECT_MORE.map(([n, l, i]) => navLink(n, l, i, current)).join("")}</nav>` : ""}
        <nav class="nav" aria-label="Organization"><span class="nav-label">${esc(state.org.name)}</span>${ORG_NAV.map(([n, l, i]) => navLink(n, l, i, current)).join("")}${state.me.staff ? navLink("admin", "Staff", "shield", current) : ""}</nav>
      </div>
      <button type="button" class="card pick" data-go="usage" aria-label="Spend this month">
        <div class="row between"><span class="quiet small">${esc(state.billing.month)}</span><span class="row tight small">${ui.dot(running ? "run" : "off", running ? `${running} running` : "nothing running")}<span class="num" data-tick="running">${running}</span></span></div>
        <div class="big" data-tick="spend">${ui.money(state.billing.spentCents)}</div>
        ${ui.meter(state.billing.spentCents, state.billing.capCents, state.billing.spentCents / state.billing.capCents > 0.8 ? "warn" : "", "Spend against monthly cap")}
      </button>
    </aside>`;
  };

  const topbar = (name, screen) => {
    const p = project();
    const isProject = screen.shell === "project";
    return `<header class="topbar">
      <button type="button" class="btn ghost icon menu-btn" data-act="toggle-rail" aria-label="Menu">${ui.icon("menu")}</button>
      ${isProject ? `<nav class="spine" aria-label="Project">${SPINE.map(([n, l, i]) => `<a href="#${n}" data-go="${n}"${n === name ? ' aria-current="page"' : ""}>${ui.icon(i)}<span>${l}</span>${p.spine[n] ? ui.dot(p.spine[n][0], p.spine[n][1]) : ""}</a>`).join("")}</nav>` : `<h1 class="clip">${esc(screen.title || "")}</h1>`}
      <div class="row right">
        ${isProject ? `<button type="button" class="btn sm" data-act="open-drawer" data-name="activity" aria-label="What is running">${ui.dot(p.running ? "run" : "off", p.running ? "running" : "idle")}<span class="num">${p.running}</span></button>` : ""}
        <button type="button" class="btn ghost icon" data-act="open-drawer" data-name="inbox" aria-label="Waiting on you">${ui.icon("bell")}${state.inbox.filter((i) => !i.done).length ? `<span class="num tiny tone-warn">${state.inbox.filter((i) => !i.done).length}</span>` : ""}</button>
        <button type="button" class="btn ghost icon" data-act="toggle-theme" aria-label="Switch theme">${ui.icon("sun")}</button>
        <a href="#prefs" data-go="prefs" aria-label="Your account">${ui.avatar(state.me.name)}</a>
      </div>
    </header>`;
  };

  const publicNav = (name) => `<header class="public-nav">
      <a class="brand" href="#home" data-go="home">${ui.icon("cloud", 22)}<span>VibeCloud</span></a>
      <nav class="links" aria-label="Site">
        <a href="#pricing" data-go="pricing"${name === "pricing" ? ' aria-current="page"' : ""}>Pricing</a>
        <a href="#connect" data-go="connect">Connect your agent</a>
        ${state.me.signedIn ? ui.btn("Open app", null, { go: "projects", kind: "primary", size: "sm" }) : `<a href="#signin" data-go="signin">Sign in</a>${ui.btn("Start free", null, { go: "signin", kind: "primary", size: "sm" })}`}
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
      out += `<aside class="drawer" aria-label="${esc(d.title)}"><div class="drawer-head"><h2 class="grow">${esc(d.title)}</h2>${ui.btn("", "close-drawer", { kind: "ghost icon", icon: "x", label: "Close" })}</div><div class="drawer-body">${d.render(state)}</div></aside>`;
    }
    if (state.ui.dialog && dialogs[state.ui.dialog]) {
      const d = dialogs[state.ui.dialog];
      out += `<div class="overlay" data-act="close-dialog" data-self="1"><div class="dialog ${d.wide ? "wide" : ""}" role="dialog" aria-modal="true" aria-label="${esc(d.title)}"><div class="row between"><h2>${esc(d.title)}</h2>${ui.btn("", "close-dialog", { kind: "ghost icon", icon: "x", label: "Close" })}</div>${d.render(state)}</div></div>`;
    }
    if (state.ui.toast) out += `<div class="toasts" role="status"><div class="toast">${esc(state.ui.toast)}</div></div>`;
    return out;
  };

  const current = () => {
    const name = (location.hash || "").replace(/^#/, "");
    return screens[name] ? name : screens.home ? "home" : Object.keys(screens)[0];
  };

  const render = () => {
    const root = document.getElementById("app");
    const name = current();
    const screen = screens[name];
    const view = document.getElementById("view");
    const keepScroll = view && root.dataset.screen === name ? view.scrollTop : 0;
    const focusId = document.activeElement && document.activeElement.id;
    let sel = null;
    try { if (focusId && typeof document.activeElement.selectionStart === "number") sel = [document.activeElement.selectionStart, document.activeElement.selectionEnd]; } catch (e) { sel = null; }
    root.innerHTML = chrome(name, screen, screen.render(state)) + overlays();
    root.dataset.screen = name;
    document.title = screen.title ? `${screen.title} · VibeCloud` : "VibeCloud";
    const nextView = document.getElementById("view");
    if (nextView) nextView.scrollTop = keepScroll;
    if (focusId) {
      const el = document.getElementById(focusId);
      if (el) {
        el.focus();
        if (sel && el.setSelectionRange) try { el.setSelectionRange(sel[0], sel[1]); } catch (e) { /* not a text field */ }
      }
    }
    document.querySelectorAll("[data-stick-bottom]").forEach((el) => { el.scrollTop = el.scrollHeight; });
    const spine = document.querySelector(".spine");
    const here = spine && spine.querySelector('[aria-current="page"]');
    if (here) spine.scrollLeft = here.offsetLeft - (spine.clientWidth - here.offsetWidth) / 2;
  };

  const go = (name) => {
    state.ui.rail = false;
    state.ui.drawer = null;
    state.ui.dialog = null;
    if (current() === name) render();
    else location.hash = name;
  };

  const toast = (text) => {
    state.ui.toast = text;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { state.ui.toast = null; render(); }, 2200);
  };

  const on = (name, fn) => { actions[name] = fn; };

  on("set", (el) => {
    const raw = el.dataset.value;
    put(el.dataset.path, raw === "true" ? true : raw === "false" ? false : /^-?\d+(\.\d+)?$/.test(raw) ? Number(raw) : raw);
  });
  on("toggle", (el) => put(el.dataset.path, !get(el.dataset.path)));
  on("toggle-rail", () => { state.ui.rail = !state.ui.rail; });
  on("toggle-theme", () => {
    const dark = document.documentElement.dataset.theme ? document.documentElement.dataset.theme === "dark" : matchMedia("(prefers-color-scheme: dark)").matches;
    document.documentElement.dataset.theme = dark ? "light" : "dark";
  });
  on("open-drawer", (el) => { state.ui.drawer = el.dataset.name; });
  on("close-drawer", () => { state.ui.drawer = null; });
  on("open-dialog", (el) => { state.ui.dialog = el.dataset.name; state.ui.dialogArg = el.dataset.arg || null; });
  on("close-dialog", () => { state.ui.dialog = null; });
  on("open-project", (el) => { state.ui.project = el.dataset.id; go("chat"); });
  on("copy", (el) => {
    const done = () => toast("Copied");
    try { navigator.clipboard.writeText(el.dataset.text).then(done, done); } catch (e) { done(); }
  });
  on("toast", (el) => toast(el.dataset.text));

  const boot = (seed) => {
    state = seed;
    const sheet = document.createElement("style");
    sheet.textContent = sheets.join("\n");
    document.head.appendChild(sheet);
    document.addEventListener("click", (ev) => {
      const goEl = ev.target.closest("[data-go]");
      const actEl = ev.target.closest("[data-act]");
      if (actEl && actEl.dataset.self && ev.target !== actEl) return;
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
      const dragging = el.type === "range" && ev.type === "input";
      if ((el.hasAttribute("data-model-live") || el.type === "checkbox") && !dragging) render();
    };
    document.addEventListener("input", bind);
    document.addEventListener("change", bind);
    document.addEventListener("submit", (ev) => {
      ev.preventDefault();
      const fn = actions[ev.target.dataset.submit];
      if (fn) { fn(ev.target, ev, ev.target.dataset); render(); }
    });
    document.addEventListener("keydown", (ev) => {
      if (ev.key === "Escape" && (state.ui.dialog || state.ui.drawer)) { state.ui.dialog = null; state.ui.drawer = null; render(); }
      if (ev.key === "Enter" && (ev.metaKey || ev.ctrlKey)) {
        const form = ev.target.closest("form[data-submit]");
        if (form) form.requestSubmit();
      }
    });
    window.addEventListener("hashchange", render);
    setInterval(() => { tickers.forEach((fn) => fn(state)); }, 1000);
    render();
  };

  return {
    get state() { return state; },
    ui, esc, get, put, on, go, toast, render, project, boot, current,
    screen: (name, def) => { screens[name] = def; },
    drawer: (name, def) => { drawers[name] = def; },
    dialog: (name, def) => { dialogs[name] = def; },
    tick: (fn) => tickers.push(fn),
    css: (text) => sheets.push(text),
    setText: (key, html) => document.querySelectorAll(`[data-tick="${key}"]`).forEach((el) => { el.innerHTML = html; }),
  };
})();
