(() => {
  const { ui, esc } = VC;
  VC.css(`
.list > .runs-row { display: grid; grid-template-columns: auto minmax(0, 1fr) auto 3.5rem; gap: 0.75rem; }
.runs-meta { display: flex; align-items: center; gap: 1rem; }
.runs-meta > .num { width: 4rem; text-align: right; }
.runs-cache { display: flex; align-items: center; gap: 0.375rem; width: 7.5rem; color: var(--muted-foreground); }
.runs-cache > .meter { flex: 1; }
.runs-strip { display: flex; gap: 2px; }
.runs-strip > i { width: 0.375rem; height: 0.875rem; border-radius: 1px; background: var(--border); }
.runs-strip > .ok { background: var(--ok); }
.runs-strip > .run { background: var(--brand); }
.runs-strip > .fail { background: var(--destructive); }
.list > .runs-detail { display: flex; flex-direction: column; align-items: stretch; gap: 1rem; padding: 1rem; }
.runs-steps .step { flex: 1 0 5.5rem; width: 5.5rem; }
.runs-steps .step .dot { position: absolute; clip-path: inset(50%); }
.runs-steps .step.wait, .runs-steps .step.off { color: var(--muted-foreground); }
.runs-steps .step.wait::before { background: var(--muted); }
.runs-time { height: 0.375rem; border-radius: 1rem; background: var(--muted); }
.runs-time > i { display: block; height: 100%; min-width: 2px; border-radius: inherit; background: var(--foreground); }
.runs-time > i.cached { background: none; box-shadow: inset 0 0 0 1px var(--foreground); }
.runs-steps .step.off .runs-time > i { background: var(--muted-foreground); }
.runs-nums { display: flex; justify-content: space-between; gap: 0.25rem; }
.runs-trace { display: flex; align-items: stretch; gap: 0.5rem; }
.runs-trace > li { display: flex; align-items: center; gap: 0.5rem; min-width: 0; }
.runs-state { display: grid; grid-template-columns: auto auto; gap: 0.125rem 1rem; padding: 0.625rem 0.75rem; border: 1px solid var(--border); border-radius: var(--radius); min-width: 9.5rem; }
.runs-state > strong, .runs-state > code { grid-column: 1 / -1; }
.runs-state.bad { border-color: var(--destructive); box-shadow: 0 0 0 1px var(--destructive); }
.runs-stage { display: flex; align-items: center; justify-content: center; padding: 1.5rem 1rem; min-height: 24rem; }
.runs-phone { width: 16.5rem; border-radius: 2rem; font-size: 0.75rem; }
.runs-status { display: grid; grid-template-columns: 1fr auto 1fr; align-items: center; padding: 0.375rem 0.875rem 0.125rem; }
.runs-cam { height: 0.875rem; width: 3.5rem; border-radius: 1rem; background: var(--foreground); }
.runs-phone.android .runs-cam { width: 0.5rem; height: 0.5rem; }
.runs-homebar { width: 5rem; height: 0.25rem; border-radius: 1rem; background: var(--foreground); margin: 0.375rem auto; flex: none; }
.runs-phone.android .runs-homebar { width: 2.5rem; opacity: 0.5; }
.runs-app { flex: 1; display: flex; flex-direction: column; gap: 0.625rem; padding: 0.625rem 0.75rem; min-width: 0; font-size: 0.75rem; }
.runs-app .card, .runs-app .well { padding: 0.5rem 0.625rem; }
.runs-app .btn { font-size: 0.75rem; }
.runs-app .spark { width: 100%; height: auto; }
.runs-tap { outline: 2px solid var(--brand); outline-offset: 2px; border-radius: calc(var(--radius) - 2px); }
.runs-pick { border-color: var(--foreground); }
.runs-cal { display: grid; grid-template-columns: repeat(7, 1fr); row-gap: 0.25rem; text-align: center; font: 400 0.6875rem/1.5rem var(--mono); }
.runs-cal > .in { background: var(--primary); color: var(--primary-foreground); }
.runs-cal > .in.first { border-radius: 0.75rem 0 0 0.75rem; }
.runs-cal > .in.last { border-radius: 0 0.75rem 0.75rem 0; }
.runs-browser { width: 100%; max-width: 38rem; border: 1px solid var(--input); border-radius: var(--radius); background: var(--card); overflow: hidden; box-shadow: var(--shadow); display: flex; flex-direction: column; }
.runs-chrome { display: flex; align-items: center; gap: 0.375rem; padding: 0.375rem 0.625rem; border-bottom: 1px solid var(--border); background: var(--muted); }
.runs-url { flex: 1; min-width: 0; display: flex; align-items: center; gap: 0.375rem; margin-left: 0.375rem; padding: 0.125rem 0.5rem; border-radius: 1rem; background: var(--card); font: 400 0.6875rem/1.5 var(--mono); }
.runs-page { aspect-ratio: 16 / 10; display: flex; flex-direction: column; min-height: 0; overflow: hidden; background: var(--background); }
.runs-desk { width: 100%; max-width: 38rem; display: flex; flex-direction: column; align-items: center; }
.runs-screen { width: 100%; aspect-ratio: 16 / 10.5; border: 0.5rem solid var(--foreground); border-radius: 0.875rem; background: var(--accent); display: flex; flex-direction: column; overflow: hidden; box-shadow: var(--shadow); }
.runs-screen.off { background: var(--input); color: var(--card); align-items: center; justify-content: center; }
.runs-menubar { display: flex; gap: 0.75rem; padding: 0.125rem 0.625rem; font-size: 0.6875rem; background: var(--card); }
.runs-window { flex: 1; min-height: 0; margin: 0.5rem 1.25rem 0; border: 1px solid var(--input); border-radius: 0.5rem; background: var(--card); overflow: hidden; display: flex; flex-direction: column; box-shadow: var(--shadow); }
.runs-window .runs-page { aspect-ratio: auto; flex: 1; }
.runs-dock { display: flex; gap: 0.375rem; align-self: center; margin: 0.375rem 0; padding: 0.25rem 0.375rem; border-radius: 0.625rem; background: var(--card); border: 1px solid var(--border); }
.runs-neck { width: 4.5rem; height: 1.25rem; background: var(--foreground); opacity: 0.6; }
.runs-foot { width: 9rem; height: 0.375rem; border-radius: 1rem; background: var(--foreground); }
.runs-gantt { display: grid; grid-template-columns: 2.25rem repeat(7, 1fr); gap: 0.25rem 2px; align-items: center; font-size: 0.6875rem; }
.runs-gantt > i { height: 0.75rem; border-radius: 3px; background: var(--foreground); }
.runs-gantt > i.soft { background: var(--input); }
.runs-mark { width: 1rem; display: inline-flex; justify-content: center; flex: none; }
.runs-step { display: flex; align-items: center; gap: 0.5rem; width: 100%; padding: 0.3125rem 0.5rem; border: 0; border-radius: calc(var(--radius) - 2px); background: none; text-align: left; }
button.runs-step:hover { background: var(--muted); }
.runs-step[aria-current="true"] { background: var(--accent); font-weight: 500; }
@media (max-width: 44rem) {
  .list > .runs-row { grid-template-columns: auto minmax(0, 1fr) auto; row-gap: 0.375rem; }
  .runs-meta { grid-column: 2 / -1; grid-row: 2; justify-content: space-between; }
  .runs-row > .money { grid-column: 3; grid-row: 1; }
  .runs-steps { flex-direction: column; overflow: visible; }
  .runs-steps .step { width: auto; flex: none; display: grid; grid-template-columns: 5.5rem minmax(0, 1fr) 2.75rem 3.75rem; gap: 0.125rem 0.5rem; align-items: center; padding: 0.3125rem 0; }
  .runs-steps .step::before { display: none; }
  .runs-steps .step .dot { position: static; clip-path: none; }
  .runs-nums { display: contents; }
  .runs-nums > * { text-align: right; }
  .runs-note { grid-column: 2 / -1; }
  .runs-trace { flex-direction: column; }
  .runs-trace > li { flex-direction: column; align-items: stretch; }
  .runs-trace > li > svg { transform: rotate(90deg); align-self: center; }
  .runs-stage { min-height: 0; }
  .runs-picks .num { display: none; }
  .runs-screen:not(.off) { aspect-ratio: auto; }
  .runs-window { flex: none; margin-inline: 0.75rem; }
  .runs-window .runs-page { flex: none; padding-block: 0.75rem; }
  .runs-page .input { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
}
`);

  const STAGES = { restore: "Restore", gen: "Generate", model: "Model", simulate: "Simulate", replay: "Replay", types: "Types", proof: "Proofs", tests: "Tests", explore: "Explore", preview: "Preview" };
  const QUICK = { restore: 3, gen: 2, model: 3, simulate: 6, replay: 3, types: 4, proof: 8, tests: 6, explore: 5, preview: 4 };
  const listed = (item) => VC_SEED.prices.find((p) => p.item === item).provider * 100;
  const DEVICE = { provider: listed("Simulator or emulator session"), unit: "min", secs: 60 };
  const RATES = { ios: DEVICE, android: DEVICE, browser: { provider: listed("Browser session"), unit: "hour", secs: 3600, precise: true }, desktop: { provider: listed("Mac runner"), unit: "min", secs: 60 } };
  const STATES = { ok: "passed", run: "running", fail: "failed", wait: "queued" };
  const IDLE_LIMIT = 600;

  VC_SEED.ui.deviceView = null;

  const runTone = (r) => (r.cancelled ? ["off", "cancelled"] : { run: ["run", "running"], ok: ["ok", "passed"], fail: ["fail", "failed"] }[r.state] || ["off", r.state]);
  const cost = (r) => VC_RUN_CENTS(r.secs);
  const scale = (r) => Math.max(1, ...r.stages.map((x) => x[2]), ...(r.plan || []).map((p) => p.secs));

  const strip = (r) => `<span class="runs-strip" role="img" aria-label="${r.stages.filter((x) => x[1] === "ok").length} of ${r.stages.length} stages passed">${r.stages.map((x) => `<i class="${x[1]}"></i>`).join("")}</span>`;

  const row = (s, r) => {
    const [tone, label] = runTone(r);
    return `<button type="button" class="runs-row" data-act="set" data-path="ui.run" data-value="${r.id}" aria-current="${s.ui.run === r.id}" aria-expanded="${s.ui.run === r.id}">
      ${ui.dot(tone, label)}
      <span class="row"><strong class="clip">${esc(r.title)}</strong><span class="mono small quiet nowrap">${r.id}</span></span>
      <span class="runs-meta">${strip(r)}<span class="num small" data-tick="run-secs-${r.id}">${ui.dur(r.secs)}</span>
        <span class="runs-cache" title="From cache">${ui.icon("cache", 14)}${ui.meter(r.cacheHit, 1, "", "From cache")}<span class="num small">${Math.round(r.cacheHit * 100)}%</span></span></span>
      <span class="money" data-tick="run-cost-${r.id}">${ui.usd(r.costCents, 4)}</span>
    </button>`;
  };

  const step = (r, stage, max) => {
    const [name, state, secs, note] = stage;
    const cached = r.cached.includes(name);
    const spent = state === "ok" || state === "run" || state === "fail" || secs > 0;
    const linked = name === "preview" && state === "ok" && r.env;
    const title = `<strong class="small">${STAGES[name]}</strong>`;
    return `<li class="step ${state}">
      <span class="row tight">${ui.dot(state === "wait" ? "off" : state, STATES[state] || (secs ? "cancelled" : "not run"))}${linked ? `<a href="#ship" data-act="open-env" data-id="${r.env}" title="${esc(note)}" aria-label="Open ${esc(note)}">${title}</a>` : title}${cached ? `<span role="img" aria-label="from cache, free" title="From cache, free">${ui.icon("bolt", 12)}</span>` : ""}</span>
      <div class="runs-time" role="img" aria-label="${secs} seconds">${spent ? `<i class="${cached ? "cached" : ""}"${state === "run" ? ` data-bar="${r.id}"` : ""} style="width:${Math.min(100, (secs / max) * 100).toFixed(1)}%"></i>` : ""}</div>
      <span class="runs-nums tiny"><span class="num"${state === "run" ? ` data-tick="stage-secs-${r.id}"` : ""}>${spent ? ui.dur(secs) : ""}</span></span>
      ${note && state !== "fail" && !linked ? `<span class="runs-note tiny quiet">${esc(note)}</span>` : ""}
    </li>`;
  };

  const trace = (s, r) => {
    const t = s.runTraces[r.id];
    if (!t || r.state !== "fail") return "";
    return `<div class="stack">
      <a class="row" href="#specs" data-act="runs-rule" data-spec="${t.spec}">${ui.dot("fail", "broken rule")}<strong>${esc(t.rule)}</strong></a>
      <ol class="runs-trace" aria-label="The states that break the rule">${t.states.map((x, i) => `<li>${i ? ui.icon("arrow") : ""}<div class="runs-state grow${x.bad ? " bad" : ""}">
        <code class="tiny quiet">${esc(x.act)}</code><strong>${esc(x.status)}</strong>
        <span class="small quiet">paid</span><span class="small">${ui.money(x.paid)}</span>
        <span class="small quiet">refunded</span><span class="small${x.bad ? " tone-fail" : ""}">${ui.money(x.refunded)}</span>
      </div></li>`).join("")}</ol>
    </div>`;
  };

  const detail = (s, r) => {
    const max = scale(r);
    return `<div class="runs-detail">
      <div class="row between wrap">
        <div class="row loose wrap small">${s.containers.some((c) => c.id === r.box) ? `<a class="row tight mono" href="#containers" data-go="containers">${ui.icon("box", 14)}${esc(r.box)}</a>` : `<span class="row tight mono quiet">${ui.icon("box", 14)}${esc(r.box)}</span>`}<a class="row tight" href="#chat" data-act="open-thread" data-id="${r.thread}">${ui.icon("chat", 14)}Thread</a></div>
        <div class="row">${r.state === "run" ? ui.btn("Cancel", "runs-cancel", { size: "sm", icon: "stop", data: { id: r.id } }) : ""}${ui.btn("Re-run", "runs-rerun", { size: "sm", icon: "play", data: { id: r.id } })}</div>
      </div>
      <ol class="steps runs-steps" aria-label="Stages">${r.stages.map((x) => step(r, x, max)).join("")}</ol>
      ${trace(s, r)}
    </div>`;
  };

  const checks = (s) => `<div class="card flush list">${s.runs.map((r) => row(s, r) + (s.ui.run === r.id ? detail(s, r) : "")).join("")}</div>`;

  const tap = (on) => (on ? " runs-tap" : "");
  const DAYS = Array.from({ length: 31 }, (_, i) => i + 1);

  const phoneScreens = [
    (live) => `<div class="row between"><strong>Port of Astoria</strong>${ui.icon("menu", 14)}</div>
      <div class="well stack tight"><div class="row between"><span class="quiet">Tide</span><span class="num">2.1 m</span></div>${ui.spark([8, 14, 19, 21, 18, 12, 6, 3, 5, 11, 17, 20, 16, 9], 200, 40)}</div>
      <div class="row between"><span class="quiet">Free tonight</span><span class="num">38 slips</span></div>
      <span class="btn primary${tap(live)}" style="margin-top:auto">Book a slip</span>`,
    (live) => `<div class="row">${ui.icon("back", 14)}<strong>December</strong></div>
      <div class="runs-cal${tap(live)}">${["M", "T", "W", "T", "F", "S", "S"].map((d) => `<span class="quiet">${d}</span>`).join("")}<span></span>${DAYS.map((d) => `<span class="${d >= 12 && d <= 14 ? `in${d === 12 ? " first" : d === 14 ? " last" : ""}` : ""}">${d}</span>`).join("")}</div>
      <div class="row between"><span class="quiet">12 to 14 Dec</span><span class="num">2 nights</span></div>
      <span class="btn primary" style="margin-top:auto">Find a slip</span>`,
    (live) => `<div class="row">${ui.icon("back", 14)}<strong>12 to 14 Dec</strong></div>
      ${[["C-12", "32 ft", 2400, false], ["C-14", "40 ft", 2400, true], ["D-03", "45 ft", 3000, false]].map(([n, len, cents, pick]) => `<div class="card row${pick ? ` runs-pick${tap(live)}` : ""}"><strong class="mono">${n}</strong><span class="quiet grow">${len}</span>${ui.money(cents)}</div>`).join("")}
      <span class="btn primary" style="margin-top:auto">Hold C-14</span>`,
    (live) => `<div class="row">${ui.icon("back", 14)}<strong>Deposit</strong><span class="num right">14:52</span></div>
      <div class="well stack tight"><div class="row between"><span class="mono">C-14</span><span>12 to 14 Dec</span></div><div class="row between"><span class="quiet">One night</span>${ui.money(2400)}</div></div>
      <div class="card row">${ui.icon("receipt", 14)}<span class="mono grow">4242 4242 4242 4242</span></div>
      <span class="btn primary${tap(live)}" style="margin-top:auto">Pay ${ui.money(2400)}</span>`,
    () => `<div class="stack" style="align-items:center;margin-block:auto;text-align:center"><span class="tone-ok">${ui.icon("check", 44)}</span><span class="big">C-14</span><span>12 to 14 Dec</span>
      <div class="well stack tight" style="align-self:stretch"><div class="row between"><span class="quiet">Deposit paid</span>${ui.money(2400)}</div><div class="row between"><span class="quiet">Tide at arrival</span><span class="num">2.1 m</span></div></div></div>`,
  ];

  const TODAY = new Date(`${VC_SEED.billing.month} ${VC_SEED.billing.day}, 2026`).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });
  const webNav = (live) => `<div class="row loose" style="padding:0.375rem 0.75rem;border-bottom:1px solid var(--border);background:var(--card)"><strong>Harbor Booking</strong><span class="quiet">Calendar</span><span class="${live ? "runs-tap" : ""}" style="padding-inline:0.25rem">Daily report</span></div>`;
  const webScreens = [
    (live, filled) => `<div class="stack" style="margin:auto;width:min(15rem,80%)"><strong>Harbor Booking</strong><span class="input">${filled ? "harbormaster@portofastoria.example" : "&nbsp;"}</span><span class="btn primary${tap(live && filled)}">Sign in</span></div>`,
    (live) => webScreens[0](live, true),
    (live) => `${webNav(live)}<div class="runs-app"><div class="runs-gantt" aria-hidden="true"><span></span>${["M", "T", "W", "T", "F", "S", "S"].map((d) => `<span class="quiet">${d}</span>`).join("")}
      ${[["A-07", "3 / 6"], ["B-02", "2 / 4", "6 / 9"], ["C-12", "5 / 9"], ["C-14", "7 / 9", "3 / 5"], ["D-03", "2 / 7"]].map(([n, a, b], r) => `<span class="mono" style="grid-area:${r + 2} / 1">${n}</span><i style="grid-row:${r + 2};grid-column:${a}"></i>${b ? `<i class="soft" style="grid-row:${r + 2};grid-column:${b}"></i>` : ""}`).join("")}</div></div>`,
    (live) => `${webNav(false)}<div class="runs-app"><div class="row between"><strong>${TODAY}</strong><span class="btn sm${tap(live)}">Print</span></div>
      <div class="row loose">${[["Arrivals", 5], ["Departures", 3], ["Unpaid", 2]].map(([l, n]) => `<div class="stack tight grow"><span class="big">${n}</span><span class="quiet">${l}</span></div>`).join("")}</div>
      <div class="stack tight">${[["Sea Otter", "A-03", "wait"], ["Nordlys", "A-06", "wait"], ["Kittiwake", "C-14", "ok"]].map(([boat, slip, t]) => `<div class="row">${ui.dot(t, t === "wait" ? "unpaid" : "paid")}<span class="grow clip">${boat}</span><span class="mono">${slip}</span></div>`).join("")}</div></div>`,
  ];

  /* Any other app, sketched from its design screen: one panel per step. */
  const sketch = (d, at, live) => {
    const panels = VC.state.design.screen.panels;
    const panel = panels[at % panels.length];
    return `<div class="row between"><strong class="clip">${esc(panel.title)}</strong>${ui.icon("menu", 14)}</div>
      ${panel.rows.map(([what, value]) => `<div class="card row"><span class="grow clip">${esc(what)}</span><span class="quiet nowrap">${esc(value)}</span></div>`).join("")}
      <span class="btn primary${tap(live)}" style="margin-top:auto">${esc(d.steps[at + 1] || d.steps[at] || "Open")}</span>`;
  };

  const frame = (d, at, live) => {
    const s = VC.state;
    const own = s.design.canvas === "harbor";
    const phone = own ? phoneScreens[at] : (x) => sketch(d, at, x);
    const web = own ? webScreens[at] : (x) => sketch(d, at, x);
    const name = esc(VC.project().name);
    const url = own ? `daily-report.harbor.preview.vibecloud.example${at > 2 ? "/report" : ""}` : (s.envs.find((e) => e.id !== "production") || s.envs[0] || { url: VC.project().url }).url;
    const label = `${d.name}: ${d.steps[at] || "off"}`;
    if (d.id === "ios" || d.id === "android") {
      return `<div class="phone runs-phone ${d.id}" role="img" aria-label="${esc(label)}"><div class="runs-status"><span class="num">9:41</span><i class="runs-cam"></i><span></span></div><div class="phone-body"><div class="runs-app">${phone(live)}</div></div><i class="runs-homebar"></i></div>`;
    }
    if (d.id === "browser") {
      return `<div class="runs-browser" role="img" aria-label="${esc(label)}"><div class="runs-chrome">${ui.dot("off", "")}${ui.dot("off", "")}${ui.dot("off", "")}<span class="runs-url${tap(live && at === 0)}">${ui.icon("globe", 12)}<span class="clip">${esc(url)}</span></span></div><div class="runs-page small">${web(live)}</div></div>`;
    }
    if (!d.steps.length) return `<div class="runs-desk" role="img" aria-label="${esc(d.name)}: off"><div class="runs-screen off">${ui.icon("desktop", 40)}</div><i class="runs-neck"></i><i class="runs-foot"></i></div>`;
    const dock = `<div class="runs-dock">${["globe", "doc", "ship", "gear"].map((i, n) => `<span class="mark${tap(live && at === 0 && n === 2)}">${ui.icon(i, 14)}</span>`).join("")}</div>`;
    return `<div class="runs-desk" role="img" aria-label="${esc(label)}"><div class="runs-screen"><div class="runs-menubar"><strong>${name}</strong><span>File</span><span>View</span><span class="num right">9:41</span></div>
      ${at === 0 ? `<span class="grow"></span>` : `<div class="runs-window"><div class="runs-chrome">${ui.dot("off", "")}${ui.dot("off", "")}${ui.dot("off", "")}</div><div class="runs-page small">${web(live)}</div></div>`}${dock}</div><i class="runs-neck"></i><i class="runs-foot"></i></div>`;
  };

  const sessionTone = (d) => ({ run: ["run", "running"], ok: ["ok", "recorded"], wait: ["wait", "queued"] }[d.state] || ["off", d.secs ? "ended" : "off"]);
  const idle = (d) => `${ui.meter(IDLE_LIMIT - d.idleSecs, IDLE_LIMIT, "", "Time left before an idle session ends")}<span class="nowrap">Ends if idle in <span class="num">${ui.dur(IDLE_LIMIT - d.idleSecs)}</span></span>`;
  const sessionCost = (d) => ui.money(d.costCents, { precise: d.state === "run" });

  const session = (s, d) => {
    const live = d.state === "run";
    const last = Math.max(0, d.steps.length - 1);
    const at = live || s.ui.deviceView == null ? Math.min(d.step, last) : Math.min(s.ui.deviceView, last);
    const rate = RATES[d.id];
    const [tone, label] = sessionTone(d);
    const finished = d.state === "ok" && d.step >= d.steps.length;
    return `<div class="split">
      <div class="canvas runs-stage">${frame(d, at, live)}</div>
      <div class="stack loose">
        <div class="row between wrap"><div class="row">${ui.dot(tone, label)}<h2>${d.build ? `Build ${d.build} on ` : ""}${esc(d.name)}</h2></div>${d.by ? `<span class="row small">${ui.mark(VC.vendorOf(d.by))}<span>${esc(d.by)}</span></span>` : ""}</div>
        <div class="row loose top">
          <span class="big grow" data-tick="dev-secs-${d.id}">${ui.dur(d.secs)}</span>
          <div class="stack tight grow"><span class="big" data-tick="dev-cost-${d.id}">${sessionCost(d)}</span><span class="small quiet">${ui.money(rate.provider, { precise: rate.precise })} + ${Math.round(VC_MARKUP * 100)}% / ${rate.unit}</span></div>
        </div>
        ${live ? `<div class="row small quiet">${ui.icon("pause", 14)}<span class="row grow" data-tick="dev-idle-${d.id}">${idle(d)}</span></div>` : ""}
        ${d.steps.length ? `<ol class="stack tight" aria-label="Recorded steps">${d.steps.map((text, i) => {
          const done = i < d.step;
          const mark = `<span class="runs-mark">${done ? `<span class="tone-ok" role="img" aria-label="done">${ui.icon("check", 14)}</span>` : live && i === d.step ? ui.dot("run", "now") : ui.dot("off", "to do")}</span>`;
          return `<li>${live || !done ? `<span class="runs-step"${live && i === d.step ? ' aria-current="true"' : ""}>${mark}<span class="${done || (live && i === d.step) ? "" : "quiet"}">${esc(text)}</span></span>` : `<button type="button" class="runs-step" data-act="set" data-path="ui.deviceView" data-value="${i}" aria-current="${i === at}">${mark}<span>${esc(text)}</span></button>`}</li>`;
        }).join("")}</ol>` : ""}
        <div class="row wrap">${live ? `${ui.btn("Next step", "runs-next", { kind: "primary", icon: "arrow", data: { id: d.id } })}${ui.btn("End", "runs-end", { icon: "stop", data: { id: d.id } })}` : ui.btn(finished ? "Run again" : "Start", "runs-start", { kind: finished ? "" : "primary", icon: "play", data: { id: d.id } })}</div>
      </div>
    </div>`;
  };

  const ICON = { ios: "phone", android: "phone", browser: "globe", desktop: "desktop" };
  const devices = (s) => {
    const d = s.devices.find((x) => x.id === s.ui.device) || s.devices[0];
    return `<div class="grid four runs-picks">${s.devices.map((x) => {
      const [tone, label] = sessionTone(x);
      return `<button type="button" class="card pick row" data-act="runs-device" data-id="${x.id}" aria-pressed="${x.id === d.id}">${ui.icon(ICON[x.id], 20)}<span class="stack tight grow"><strong>${esc(x.name)}</strong><span class="small quiet">${esc(x.kind)}</span></span>${x.secs ? `<span class="num small" data-tick="dev-secs-${x.id}">${ui.dur(x.secs)}</span>` : ""}${ui.dot(tone, label)}</button>`;
    }).join("")}</div>${session(s, d)}`;
  };

  VC.screen("runs", {
    shell: "project", title: "Runs",
    render: (s) => `<div class="page">
      <div class="row">${ui.seg("ui.runsTab", [["checks", "Checks", "runs"], ["devices", "Devices", "phone"]], { label: "Runs" })}</div>
      ${s.ui.runsTab === "devices" ? devices(s) : checks(s)}
    </div>`,
  });

  const spine = (s) => {
    const last = s.runs.find((r) => !r.cancelled);
    const p = s.projects.find((x) => x.id === s.here);
    if (p) p.spine.runs = s.runs.some((r) => r.state === "run") ? ["run", "check running"] : last && last.state === "fail" ? ["fail", "last check failed"] : ["ok", "last check passed"];
  };
  const free = (s, r) => { s.containers = s.containers.filter((c) => !(c.id === r.box && c.role === "Check")); };
  const cancel = (s, r) => {
    free(s, r);
    r.state = "off";
    r.cancelled = true;
    r.stages.forEach((x) => { if (x[1] === "run" || x[1] === "wait") x[1] = "off"; });
    r.costCents = cost(r);
  };

  VC.on("runs-cancel", (el) => {
    const s = VC.state;
    const r = s.runs.find((x) => x.id === el.dataset.id);
    cancel(s, r);
    spine(s);
    VC.toast(`Cancelled ${r.id}`);
  });

  /* A check starts on a box of its own and runs its stages to the plan's ends; a new one takes each stage at its usual length and passes. */
  VC.startRun = (s, { title, thread, trigger, env, note = "", cacheHit = 0.95, plan = Object.keys(STAGES).map((name) => ({ secs: QUICK[name], end: "ok", note: name === "preview" ? note : "" })) }) => {
    const id = `r-${Math.max(0, ...s.runs.map((r) => Number(r.id.slice(2)))) + 1}`;
    const r = { id, title, thread, trigger, state: "run", secs: 0, costCents: 0, cacheHit, box: VC.checkBox(s, id, thread), env, cached: [], plan, stages: Object.keys(STAGES).map((name, i) => [name, i ? "wait" : "run", 0, ""]) };
    s.runs.unshift(r);
    spine(s);
    return r;
  };

  VC.on("runs-rerun", (el) => {
    const s = VC.state;
    const src = s.runs.find((x) => x.id === el.dataset.id);
    const before = s.runs.filter((r) => r.thread === src.thread);
    before.filter((r) => r.state === "run").forEach((r) => cancel(s, r));
    const plan = src.stages.map(([name, state, secs, note]) => {
      if (state === "fail") return { secs: Math.min(secs, 6), end: "fail", note };
      if (state !== "ok") return { secs: QUICK[name], end: "ok", note: "" };
      const reused = name !== "restore" && name !== "preview";
      return { secs: reused ? 1 : secs, end: "ok", note, cached: reused };
    });
    const { id } = VC.startRun(s, { title: src.title, thread: src.thread, trigger: "manual", env: src.env, plan, cacheHit: plan.filter((p) => p.cached).length > 4 ? 0.99 : src.cacheHit });
    const command = s.activity.find((x) => before.some((r) => r.id === x.run));
    if (command) Object.assign(command, { run: id, state: "run", secs: 0, detail: "" });
    if (s.runTraces[src.id]) s.runTraces[id] = s.runTraces[src.id];
    s.ui.run = id;
    VC.toast(`Started ${id}`);
  });

  VC.on("runs-rule", (el) => { VC.state.ui.specFile = el.dataset.spec; VC.go("specs"); });
  VC.on("runs-device", (el) => { VC.state.ui.device = el.dataset.id; VC.state.ui.deviceView = null; });

  const device = (id) => VC.state.devices.find((d) => d.id === id);
  const end = (d) => {
    d.state = d.step >= d.steps.length ? "ok" : "off";
    VC.state.ui.deviceView = null;
  };
  VC.on("runs-start", (el) => {
    const d = device(el.dataset.id);
    if (!d.steps.length) d.steps = (d.script || [`Open ${VC.project().name}`, "Go through the first screen", "Close it"]).slice();
    Object.assign(d, { state: "run", step: 0, secs: 0, costCents: 0, idleSecs: 0, by: d.by || "Claude Code" });
    VC.state.ui.deviceView = null;
    VC.toast(`${d.name} started`);
  });
  VC.on("runs-next", (el) => {
    const d = device(el.dataset.id);
    d.step += 1;
    d.idleSecs = 0;
    if (d.step < d.steps.length) return;
    end(d);
    VC.toast(`${d.name} passed, ${ui.dur(d.secs)} recorded`);
  });
  VC.on("runs-end", (el) => {
    const d = device(el.dataset.id);
    end(d);
    VC.toast(`${d.name} ended, ${ui.dur(d.secs)} recorded`);
  });

  VC.tick((s) => {
    let redraw = false;
    s.runs.forEach((r) => {
      if (r.state !== "run" || r.held) return;
      const i = r.stages.findIndex((x) => x[1] === "run");
      if (i < 0) return;
      const stage = r.stages[i];
      r.secs += 1;
      stage[2] += 1;
      r.costCents = cost(r);
      VC.setText(`run-secs-${r.id}`, ui.dur(r.secs));
      VC.setText(`run-cost-${r.id}`, ui.usd(r.costCents, 4));
      VC.setText(`stage-secs-${r.id}`, ui.dur(stage[2]));
      document.querySelectorAll(`[data-bar="${r.id}"]`).forEach((bar) => { bar.style.width = `${Math.min(100, (stage[2] / scale(r)) * 100).toFixed(1)}%`; });
      const p = r.plan && r.plan[i];
      if (!p || stage[2] < p.secs) return;
      stage[1] = p.end;
      stage[3] = p.note;
      if (p.cached) r.cached.push(stage[0]);
      if (p.end === "fail") { r.state = "fail"; r.stages.slice(i + 1).forEach((x) => { x[1] = "off"; }); }
      else if (r.stages[i + 1] && r.capStop === i) Object.assign(r, { held: true, heldAt: i + 1 });
      else if (r.stages[i + 1]) r.stages[i + 1][1] = "run";
      else r.state = "ok";
      if (r.state !== "run") { r.costCents = cost(r); free(s, r); spine(s); }
      redraw = true;
    });
    s.devices.forEach((d) => {
      if (d.state !== "run") return;
      const cents = (RATES[d.id].provider * (1 + VC_MARKUP)) / RATES[d.id].secs;
      d.secs += 1;
      d.idleSecs += 1;
      d.costCents += cents;
      const t = s.threads.find((x) => x.id === d.thread);
      if (t) t.costCents += cents;
      VC.charge(cents, "Devices", 1);
      VC.setText(`dev-secs-${d.id}`, ui.dur(d.secs));
      VC.setText(`dev-cost-${d.id}`, sessionCost(d));
      VC.setText(`dev-idle-${d.id}`, idle(d));
      if (d.idleSecs < IDLE_LIMIT) return;
      end(d);
      redraw = true;
    });
    if (redraw && (VC.current() === "runs" || VC.current() === "chat")) VC.render();
  }, { each: true });
})();
