(() => {
  const { ui, esc } = VC;
  VC.css(`
.chat-grid { display: grid; grid-template-columns: 17rem minmax(0, 1fr); width: 100%; min-height: 0; }
.chat-list { border-right: 1px solid var(--border); padding: 1rem 0.625rem; overflow-y: auto; }
.chat-main { display: flex; flex-direction: column; min-height: 0; min-width: 0; }
.chat-head { padding: 0.875rem 1rem; border-bottom: 1px solid var(--border); }
.chat-msgs { flex: 1; min-height: 0; overflow-y: auto; padding: 1rem; display: flex; flex-direction: column; gap: 1rem; }
.chat-msgs > * { max-width: 44rem; width: 100%; margin-inline: auto; }
.chat-foot { padding: 0.75rem 1rem calc(0.75rem + env(safe-area-inset-bottom, 0px)); }
.chat-foot > * { max-width: 44rem; margin-inline: auto; }
.chat-lane, .chat-axis { display: grid; grid-template-columns: 38% minmax(0, 1fr); gap: 0.5rem; align-items: center; width: 100%; }
.chat-lane > span:last-child { position: relative; height: 0.5rem; border-radius: 1rem; background: var(--muted); }
.chat-lane i { position: absolute; top: 0; bottom: 0; min-width: 0.375rem; border-radius: 1rem; }
.chat-phone .composer { flex-direction: row; align-items: center; padding: 0.375rem; }
.chat-cmd { overflow-wrap: anywhere; }
.chat-agent { min-width: 0; }
.composer .seg { flex: none; }
.chat-phone .composer input { flex: 1; min-width: 0; border: 0; outline: 0; background: none; padding-left: 0.375rem; }
@media (max-width: 52rem) {
  .chat-grid { grid-template-columns: minmax(0, 1fr); }
  .chat-grid .chat-list { display: none; border: 0; }
  .chat-grid.show-list .chat-list { display: block; }
  .chat-grid.show-list .chat-main { display: none; }
}
@media (max-width: 40rem) { .chat-phone { width: 100%; aspect-ratio: auto; border: 0; border-radius: 0; box-shadow: none; background: none; } }
`);
  const STATES = [["working", "Working", "run"], ["waiting", "Waiting on you", "wait"], ["review", "Ready for review", "ok"], ["done", "Done", "off"]];
  const LANE = { working: "s2", waiting: "s4", review: "s3", done: "s5" };
  const GOAL_PIECES = ["Stories and rules", "Screens", "Checks and preview"];
  const STARTED = "Just started.";
  const BOX = { busy: ["run", "container busy"], ready: ["ok", "container ready"], hibernated: ["off", "container asleep"] };
  const SPLIT_WORDS = 9;
  const FIRST_PIECES = ["PRD and first spec", "First screen"];
  const FIRST_SUMMARY = { [FIRST_PIECES[0]]: "Drafted the PRD from your prompt and a first story with its rules.", [FIRST_PIECES[1]]: "Built the first screen from the PRD." };

  /* A project's chat is part of its records: the open project's at the top level of the state, any other's in records. */
  const chatOf = (s, id) => VC.records(id);
  const chat = (s) => chatOf(s, VC.project().id);
  const thread = (s, id) => chat(s).threads.find((t) => t.id === id);
  const tone = (t) => STATES.find(([key]) => key === t.state)[2];
  const open = (t) => t.state === "working" || t.state === "waiting";
  const merged = (t) => t.state === "done" && /^Merged/.test(t.summary);
  const planned = (c, t) => c.messages.root.some((m) => m.plan && m.plan.includes(t.id));
  const say = (c, id, m) => { (c.messages[id] ||= []).push(typeof m === "string" ? { from: "agent", text: m } : m); };
  const sync = (p) => {
    const s = VC.state;
    p.running = VC.records(p.id).threads.filter((t) => t.state === "working" && !asleep(s, VC.account(t.account) || {})).length;
    p.spine.chat = p.running ? ["run", `${p.running} working`] : p.waiting ? ["wait", `${p.waiting} waiting`] : ["ok", "idle"];
  };
  const diff = (t) => `<span class="num small nowrap"><span class="tone-ok">+${t.diff[0]}</span> <span class="tone-fail">−${t.diff[1]}</span></span>`;

  /* New work goes to the first account in the fallback order that is not full; a vendor with several subscriptions uses the one the project chose. */
  const inCloud = (a) => a.where === "key" || a.where === "metered";
  const full = (a) => a.limitHit || (a.windows.length ? a.windows.some((w) => w.used >= 1) : a.capCents != null && a.spentCents >= a.capCents);
  const chosen = (s, ids) => {
    const picks = (VC.project() || {}).accounts || {};
    return ids.map((id) => s.accounts.find((a) => a.id === id)).filter((a) => a && (!picks[a.vendor] || picks[a.vendor] === a.id || inCloud(a) || !s.accounts.some((x) => x.id === picks[a.vendor])));
  };
  const subscribed = (a) => a.where === "local" || a.where === "box";
  const asleep = (s, a) => a.where === "local" && s.bridges.some((b) => b.name === a.device && !b.online);
  const roomy = (s, ids = s.failover.order) => {
    const all = chosen(s, s.failover.order);
    const asks = (a) => subscribed(a) && (s.failover.lastSwitch || {}).to !== a.id && all.slice(0, all.indexOf(a)).some((x) => subscribed(x) && x.vendor === a.vendor);
    return chosen(s, ids).find((a) => !full(a) && !asks(a) && !asleep(s, a));
  };
  VC.nextAccount = (s) => roomy(s);
  const driver = (s, t) => {
    const a = VC.account(t.account);
    return { thread: t.id, kind: "agent", label: s.vendors[a.vendor].harness, where: inCloud(a) && t.container ? t.container : a.device };
  };

  /* A project's containers: a thread's are freed when it stops being driven and taken again when it resumes. */
  const boxes = (s, c, t) => c.containers.filter((b) => b.thread === t.id);
  const spare = (s) => {
    const warm = s.containers.find((b) => b.role === "Warm spare" && b.state === "ready" && !b.thread);
    if (warm) return Object.assign(warm, { role: "Agent workspace", state: "busy", idleSecs: 0 });
    const size = "4 vCPU, 8 GB";
    const made = { id: VC.boxId(s), role: "Agent workspace", size, state: "busy", thread: null, idleSecs: 0, billedSecs: 0, rate: s.rates[size], start: "snapshot", startSecs: 4 };
    s.containers.push(made);
    return made;
  };

  const settle = (s, c, p, t, state) => {
    if (t.state === "working") p.running = Math.max(0, p.running - 1);
    t.state = state;
    t.endedMin ??= 0;
    c.activity = c.activity.filter((x) => x.thread !== t.id);
    boxes(s, c, t).filter((b) => b.state === "busy").forEach((b) => Object.assign(b, b.role === "Mac runner" ? { state: "hibernated", rate: 0, asleepMin: 0 } : { state: "ready", idleSecs: 0 }));
    sync(p);
  };

  const resume = (s, c, p, t) => {
    if (t.state === "working") return;
    s.inbox.filter((i) => !i.done && i.project === p.id && i.thread === t.id && i.kind === "question").forEach((i) => { i.done = true; p.waiting = Math.max(0, p.waiting - 1); });
    t.state = "working";
    delete t.endedMin;
    p.running += 1;
    boxes(s, c, t).filter((b) => b.role !== "Mac runner").forEach((b) => Object.assign(b, { state: "busy", rate: s.rates[b.size], idleSecs: 0 }));
    const row = c.activity.find((x) => x.thread === t.id && !x.parent);
    if (row) Object.assign(row, { state: "run", detail: "" });
    else c.activity.push({ id: `x-${t.id}`, ...driver(s, t), state: "run", secs: 0 });
    sync(p);
  };

  const stopBuild = (s, id) => {
    const b = s.builds.find((x) => x.id === id);
    if (!b || b.state !== "run") return;
    Object.assign(b, { state: "off", step: "Stopped" });
    const target = s.targets.find((x) => x.id === b.owner);
    if (target) Object.assign(target, { state: s.builds.some((x) => x.target === b.target && x.state === "ok") ? "ok" : "off", status: `Build ${b.n} stopped` });
  };

  const stopThread = (s, c, p, t) => {
    s.inbox.filter((i) => !i.done && i.project === p.id && i.thread === t.id).forEach((i) => { i.done = true; p.waiting = Math.max(0, p.waiting - 1); });
    if (c === s) {
      s.runs.filter((r) => r.thread === t.id && r.state === "run").forEach((r) => VC.act("runs-cancel", { id: r.id }));
      c.activity.filter((x) => x.thread === t.id && x.build).forEach((x) => stopBuild(s, x.build));
    }
    settle(s, c, p, t, "done");
    t.summary = "Stopped. Its branch is kept.";
    say(c, t.id, `Stopped. Branch ${t.branch} is kept.`);
  };

  const merge = (s, c, p, t, how = "Merged.") => {
    settle(s, c, p, t, "done");
    if (t.title === FIRST_PIECES[0] && !c.specs.length) {
      VC_FIRST(c, p);
      Object.assign(p.spine, { prd: ["ok", "in step"], specs: ["ok", "all proved"] });
    }
    t.summary = "Merged.";
    boxes(s, c, t).filter((b) => b.role === "Agent workspace" && b.state === "ready").forEach((b) => Object.assign(b, { role: "Warm spare", thread: null }));
    t.container = null;
    const deploy = s.inbox.some((i) => !i.done && i.kind === "deploy" && i.project === p.id && i.thread === t.id);
    say(c, t.id, deploy ? `${how} Production deploy is waiting for your approval.` : how);
    progress(s, c, p, t);
  };

  /* A planned thread that ends moves its goal on; the last one checks main and puts it on the project preview, and its card says when that has passed. */
  const progress = (s, c, p, t) => {
    const g = c.goal;
    if (!g || g.done >= g.total || !planned(c, t)) return;
    g.done += 1;
    if (g.done < g.total) return;
    let e = c.envs.find((x) => x.id === "preview-root");
    if (!e) c.envs.push(e = { id: "preview-root", name: "Preview", url: `main.${p.id}.preview.vibecloud.example`, version: "v0-rc", by: s.me.name });
    Object.assign(e, { state: "run", version: nextRc(c), deployedMin: 0 });
    const r = VC.startRun(c, { title: g.text, thread: "root", trigger: "merge", env: e.id, note: e.url.replace(".vibecloud.example", "") });
    p.spine.ship = ["run", "preview after the check"];
    say(c, "root", { from: "agent", text: "Goal done.", card: { kind: "run", run: r.id } });
  };

  const nextRc = (c) => `v${Math.max(0, ...c.envs.map((e) => parseInt(e.version.slice(1), 10) || 0)) + 1}-rc`;
  const slug = (c, title, n) => {
    const words = title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
    const name = (words.length > 24 ? words.slice(0, 25).replace(/-[^-]*$/, "") : words) || `thread-${n}`;
    return c.threads.some((t) => t.branch === name) ? `${name}-${n}` : name;
  };
  const startThread = (s, { title, branch, summary = STARTED, messages, ...more }) => {
    const c = chat(s);
    const p = VC.project();
    const a = roomy(s) || chosen(s, s.failover.order).find((x) => x.windows.length && !asleep(s, x)) || s.accounts[0];
    const n = c.threads.length + 11;
    const t = { id: `t${n}`, title, state: "working", account: a.id, container: null, branch: branch || slug(c, title, n), costCents: 0, startedMin: 0, summary, diff: [96 + 23 * (n % 5), 4 + (n % 7)], ...more };
    const b = spare(s);
    b.thread = t.id;
    t.container = b.id;
    c.threads.unshift(t);
    c.messages[t.id] = full(a) ? [{ from: "agent", text: "Every account is at its limit. This starts when one resets.", card: { kind: "limit", account: a.id } }] : messages;
    const url = `${t.branch}.${p.id}.preview.vibecloud.example`;
    const run = VC.startRun(c, { title, thread: t.id, trigger: "push", env: `preview-${t.id}`, note: url.replace(".vibecloud.example", "") });
    c.envs.push({ id: `preview-${t.id}`, name: `Preview: ${title}`, url, state: "run", version: nextRc(c), deployedMin: 0, by: s.vendors[a.vendor].harness });
    c.activity.push({ id: `x-${t.id}`, ...driver(s, t), state: full(a) ? "wait" : "run", secs: 0, detail: full(a) ? "waiting for a reset" : "" },
      { id: `x-${t.id}-check`, thread: t.id, kind: "command", label: "pnpm check", where: run.box, state: "wait", secs: 0, parent: `x-${t.id}`, detail: "queued", run: run.id });
    p.running += 1;
    sync(p);
    return t;
  };
  VC.startThread = startThread;
  VC.syncChat = sync;

  /* In Build every message at the top of the chat is a goal: a project's first is two pieces, a long one three, a short one a single thread. /goal and /swarm change nothing. */
  const goalText = (text) => text.replace(/^\/(goal|swarm)\s+/, "");
  const piecesOf = (c, text) => (!c.threads.length ? FIRST_PIECES : text.split(/\s+/).length >= SPLIT_WORDS ? GOAL_PIECES : [text.slice(0, 48)]);
  const build = (s, said) => {
    const c = chat(s);
    const text = goalText(said);
    const titles = piecesOf(c, text);
    const a = roomy(s);
    const first = chosen(s, s.failover.order)[0] || s.accounts[0];
    const made = titles.map((title) => startThread(s, { title, screen: title === FIRST_PIECES[1] || undefined, messages: [{ from: "agent", text: "Started. Reading the PRD and the specs this touches." }] }));
    const plan = made.map((t) => t.id);
    const adding = c.goal && c.goal.done < c.goal.total;
    if (adding) c.goal.total += made.length;
    else c.goal = { text, done: 0, total: made.length };
    const pieces = made.length > 1 ? `${made.length} pieces of work, all started` : !a ? "Every account is at its limit. That starts when one resets" : `Started on ${a.label}${a.id === first.id ? "" : `, because ${first.label} is full`}`;
    say(c, "root", { from: "agent", vendor: (a || first).vendor, text: `${adding ? "Added to the goal. " : ""}${pieces}.`, plan });
    VC.toast(!a ? "Waiting for an account to reset" : made.length > 1 ? `${made.length} threads started` : "Thread started");
  };

  /* A plan drawn as lanes back to when its first open thread started, in whole hours or days: one bar per thread, from when it started to when its work ended.
     A thread that ended before that is a muted tick at the left edge. */
  const lanes = (s, plan) => {
    const rows = plan.map((id) => thread(s, id)).filter(Boolean);
    const open = rows.filter((t) => t.state !== "done");
    const most = Math.max(60, ...(open.length ? open : rows).map((t) => t.startedMin));
    const unit = most > 1440 ? 1440 : 60;
    const span = Math.ceil(most / unit) * unit;
    const back = unit === 1440 ? ui.plural(span / unit, "day") : ui.plural(span / unit, "hour");
    return `<div class="stack tight" role="img" aria-label="${ui.plural(rows.length, "thread")} of this plan over the last ${back}">${rows.map((t) => {
      const to = t.endedMin ?? 0;
      const old = to >= span;
      const bar = old ? "left:0;width:0.375rem" : `right:${((to / span) * 100).toFixed(1)}%;width:${(((Math.min(t.startedMin, span) - to) / span) * 100).toFixed(1)}%`;
      return `<button type="button" class="plain chat-lane" data-act="open-thread" data-id="${t.id}" aria-label="${esc(t.title)}, ${t.state}${old ? `, ended ${ui.ago(to)} ago` : ""}">
        <span class="clip small${old ? " quiet" : ""}">${esc(t.title)}</span>
        <span><i class="${LANE[t.state]}" style="${bar}"></i></span>
      </button>`;
    }).join("")}<div class="chat-axis tiny quiet"><span></span><span class="row between num"><span>${span / unit}${unit === 1440 ? "d" : "h"}</span><span>now</span></span></div></div>`;
  };

  /* One item waiting on the person, wherever it shows: what it is, where and when, and the actions that settle it. */
  ui.waitMeta = (s, i, here) => (i.project && i.project === here ? ui.ago(i.minutesAgo) : `${esc((s.projects.find((x) => x.id === i.project) || s.org).name)} · ${ui.ago(i.minutesAgo)}`);
  ui.waitActions = (s, i) => (i.kind === "wallet" ? ui.btn("Top up", "open-top-up", { kind: "primary", size: "sm", icon: "plus" })
    : i.kind === "question" ? ui.btn("Answer", "inbox-answer", { kind: "primary", size: "sm", icon: "chat", data: { id: i.id } })
    : `${ui.btn("Approve", "approve", { kind: "primary", size: "sm", icon: VC.needs(i.approve, i.cents) ? "shield" : "", data: { id: i.id } })}${ui.btn("Refuse", "refuse", { size: "sm", data: { id: i.id } })}`);
  ui.waitDetail = (i) => `${i.spentCents != null ? `<span class="wait-cap">${ui.meter(i.spentCents, i.capCents, "", `${ui.usd(i.spentCents)} spent of the ${ui.usd(i.atCents)} cap, raised to ${ui.usd(i.capCents)}`)}<b style="left:${((i.atCents / i.capCents) * 100).toFixed(1)}%"></b></span>` : ""}<span class="small quiet">${esc(i.detail)}</span>`;
  ui.waitRow = (s, i, here) => `<div>${ui.dot(i.kind === "wallet" ? "fail" : "wait", "waiting on you")}
      <div class="what stack tight"><strong>${esc(i.title)}</strong>${ui.waitDetail(i)}<span class="tiny quiet">${ui.waitMeta(s, i, here)}</span></div>
      <div class="row right">${ui.waitActions(s, i)}</div></div>`;

  /* What a deletion stops at once, then the 30 days it can be restored in and the day it is gone, with what follows that day. */
  ui.deletion = ({ stops, purge, then = [] }) => `<div class="row loose" role="group" aria-label="Stops at once">${stops.map(([n, label]) => `<div class="stack tight grow"><span class="big">${n}</span><span class="small quiet">${label}</span></div>`).join("")}</div>
    <div class="deletion small" role="img" aria-label="Everything stops today, can be restored for 30 days, and is deleted on ${purge}${then.map(([, cents, words]) => `; ${ui.usd(cents)} ${words}`).join("")}">
      <span>Stops today</span><i></i><span class="quiet">30 days to restore</span><i></i><span class="row tight nowrap">${ui.icon("trash", 14)}${purge}</span>${then.map(([icon, cents, words]) => `<span class="row tight nowrap">${ui.icon(icon, 14)}${ui.money(cents)}<span class="quiet">${esc(words)}</span></span>`).join("")}</div>`;
  ui.purgeDay = (s) => new Date(2026, 11, s.billing.day + 30).toLocaleDateString("en-GB", { day: "numeric", month: "short" });

  const party = (a, place) => `<span class="row">${ui.mark(a.vendor)}<span class="stack tight"><strong class="clip">${esc(a.label)}</strong><span class="small quiet">${esc(place)}</span></span></span>`;

  const card = (s, c, t) => {
    if (c.kind === "review") {
      const of = thread(s, c.thread);
      if (!of) return "";
      const here = t && t.id === of.id;
      if (merged(of)) return `<div class="well row small">${ui.dot("off", "merged")}<span>Merged</span></div>`;
      if (of.state !== "review") return here ? "" : `<button type="button" class="card pick row" data-act="open-thread" data-id="${of.id}">${ui.dot(tone(of), of.state)}<span class="grow clip">${esc(of.title)}</span>${ui.icon("arrow", 14)}</button>`;
      const run = s.runs.find((r) => r.thread === of.id);
      const checked = run ? { ok: "checks passed", run: "checks running", fail: "a check failed" }[run.state] || "checks stopped" : "not checked";
      return `<div class="card stack">${here ? "" : `<strong class="clip">${esc(of.title)}</strong>`}${of.summary ? `<p class="small">${esc(of.summary)}</p>` : ""}
        <div class="row wrap small">${diff(of)}${ui.dot(run ? run.state : "off", checked)}${run ? `<a href="#runs" data-act="repo-run" data-id="${run.id}">Checks</a>` : ""}<a href="#ship" data-act="open-env" data-id="preview-${of.id}">Preview</a></div>
        <div class="row">${ui.mergeOrPull(s, of)}${ui.btn("See the change", "open-change", { size: "sm", data: { id: of.id } })}</div></div>`;
    }
    if (c.kind === "limit") {
      const a = VC.account(c.account);
      const w = a.windows.find((x) => x.used >= 1) || a.windows[0];
      const order = s.failover.order;
      const next = roomy(s, order.slice(order.indexOf(a.id) + 1));
      return `<a class="card pick stack tight" href="#agents" data-go="agents"><div class="row">${ui.mark(a.vendor)}<span class="grow clip">${esc(a.label)}</span><span class="num">${Math.round(w.used * 100)}%</span></div>${ui.meter(w.used, 1, w.used >= 1 ? "fail" : w.used > 0.75 ? "warn" : "", `${w.name} window used`)}<div class="row small quiet"><span>Resets in <span class="num" data-tick="reset-${a.id}-${a.windows.indexOf(w)}">${ui.until(w.resetsMin)}</span></span><span class="right row tight">${next ? `then ${ui.mark(next.vendor)}` : "then wait"}</span></div></a>`;
    }
    if (c.kind === "inbox") {
      const waiting = s.inbox.filter((i) => !i.done && i.project === VC.project().id);
      if (!waiting.length) return `<div class="well row small">${ui.dot("ok", "nothing waiting")}<span>Nothing is waiting on you</span></div>`;
      return `<section class="card flush list wait-list" aria-label="Waiting on you">${waiting.map((i) => ui.waitRow(s, i, VC.project().id)).join("")}</section>`;
    }
    if (c.kind === "export") return s.repo.export ? ui.download(s.repo.export) : "";
    if (c.kind === "run") {
      const r = s.runs.find((x) => x.id === c.run);
      if (!r) return "";
      const e = r.state === "ok" && s.envs.find((x) => x.id === r.env && x.state === "ok");
      const passed = r.stages.filter((x) => x[1] === "ok").length;
      return `<div class="card stack"><div class="row">${ui.dot(r.state, r.state)}<strong class="grow clip">${{ run: "Checks running", ok: "All checks passed", fail: "A check failed" }[r.state] || "Checks stopped"}</strong><span class="num small quiet" data-tick="run-secs-${r.id}">${ui.dur(r.secs)}</span></div>
        ${ui.meter(passed, r.stages.length, r.state === "fail" ? "fail" : "ok", `${passed} of ${r.stages.length} stages passed`)}
        <div class="row wrap small"><a href="#runs" data-act="repo-run" data-id="${r.id}">Checks</a>${e ? `<a href="#ship" data-act="open-env" data-id="${e.id}">Preview</a>` : ""}</div></div>`;
    }
    if (c.kind === "env") {
      const e = s.envs.find((x) => x.id === c.env);
      return e ? `<a class="card pick row" href="#ship" data-act="open-env" data-id="${e.id}">${ui.icon("globe")}<span class="mono small clip grow">${esc(e.url)}</span>${ui.icon("arrow", 14)}</a>` : "";
    }
    if (c.kind === "question") return t && t.state === "waiting" ? `<div class="row wrap">${c.options.map((o) => ui.btn(o, "answer", { size: "sm", data: { text: o } })).join("")}</div>` : "";
    if (c.kind === "handoff") {
      const to = VC.account(c.to);
      return `<div class="card stack"><div class="row wrap" role="img" aria-label="The work moved from ${esc(VC.account(c.from).label)} to ${esc(to.label)}; the login stayed">
          ${party(VC.account(c.from), VC.account(c.from).device)}<span class="row tight small quiet">${ui.icon("key", 14)}<span>login stays</span>${ui.icon("arrow")}</span>${party(to, to.where === "box" ? "Cloud box" : "Cloud container")}</div>
        <div class="row wrap small">${ui.icon("branch", 14)}<span class="mono">${esc(t.branch)}</span>${diff(t)}</div>${t.summary && t.summary !== STARTED ? `<p class="small quiet">${esc(t.summary)}</p>` : ""}</div>`;
    }
    return "";
  };

  const message = (s, m, t, at) => {
    if (m.from === "me") return `<div class="msg me"><div class="body">${esc(m.text)}</div></div>`;
    const a = VC.account(t ? t.account : s.failover.order[0]);
    return `<div class="msg">${ui.mark(m.vendor || a.vendor)}<div class="body grow">${m.text ? `<p>${esc(m.text)}</p>` : ""}${m.plan ? lanes(s, m.plan) : ""}${m.card ? card(s, m.card, t) : ""}
      ${m.build ? `<div class="row">${ui.btn("Build this", "build-plan", { kind: "primary", size: "sm", icon: "play", data: { at } })}</div>` : ""}</div></div>`;
  };

  const commands = (s, id) => {
    const top = chat(s).activity.find((x) => x.thread === id && !x.parent);
    const kids = top ? chat(s).activity.filter((k) => k.parent === top.id) : [];
    if (!kids.length) return "";
    return `<div class="tree"><div class="kids">${kids.map((k) => `<div class="row small">${ui.dot(k.state, k.state)}<code class="clip grow">${esc(k.label)}</code><span class="quiet nowrap">${esc([k.where, k.detail].filter(Boolean).join(", "))}</span><span class="num quiet nowrap" data-tick="secs-${k.id}">${k.state === "run" ? ui.dur(k.secs) : ""}</span></div>`).join("")}</div></div>`;
  };

  const header = (s, t) => {
    const phone = ui.btn("", "open-dialog", { kind: "ghost icon", icon: "phone", label: "On your phone", data: { name: "phone" } });
    const back = `<button type="button" class="btn ghost icon menu-btn" data-act="open-thread" data-id="" aria-label="All threads">${ui.icon("back")}</button>`;
    if (!t) {
      const p = VC.project();
      const goal = chat(s).goal;
      return `<div class="stack"><div class="row between wrap"><div class="row">${back}<h2>${esc(p.name)}</h2></div>
          <div class="row wrap">${phone}
            <label class="row small"><input type="checkbox" class="switch" data-act="auto-merge"${p.autoMerge ? " checked" : ""}>Auto-merge</label>
            ${!goal ? "" : goal.done >= goal.total ? `<span class="row tight small tone-ok">${ui.icon("check", 14)}<span>Goal done</span></span>` : ui.btn("Stop goal", "open-dialog", { size: "sm", data: { name: "stop-goal" } })}</div></div>
        ${goal ? `<div class="stack tight"><div class="row between small"><span class="clip">${esc(goal.text)}</span><span class="num nowrap">${goal.done} / ${goal.total}</span></div>${ui.meter(goal.done, goal.total, "ok", "Goal progress")}</div>` : ""}</div>`;
    }
    const a = VC.account(t.account);
    const machine = a.where === "local" && s.bridges.find((b) => b.name === a.device);
    const away = machine && !machine.online;
    const box = t.container && s.containers.find((c) => c.id === t.container);
    return `<div class="stack"><div class="row between wrap"><div class="row">${back}${t.capPaused ? paused() : t.state === "working" && away ? ui.dot("wait", "machine asleep") : ui.dot(tone(t), t.state)}<h2 class="clip">${esc(t.title)}</h2></div>
        <div class="row wrap">${t.costCents ? ui.money(t.costCents) : ""}${phone}
          ${t.state === "working" && a.where === "local" ? ui.btn("Continue in the cloud", "handoff", { size: "sm", icon: "cloud", kind: away ? "primary" : "", data: { id: t.id } }) : ""}
          ${open(t) ? ui.btn("Stop", "stop-thread", { size: "sm", icon: "stop", data: { id: t.id } }) : ""}</div></div>
      <div class="row wrap small quiet">${ui.mark(a.vendor)}<span class="row tight"><span>${esc(s.vendors[a.vendor].harness)} on ${esc(a.device)}</span>${machine ? `<span class="row tight${away ? " tone-warn" : ""}">${ui.dot(away ? "wait" : "ok", away ? "asleep" : "online")}${away ? `asleep <span class="num" data-tick="asleep-${machine.id}">${ui.ago(machine.lastSeenMin)}</span>` : ""}</span>` : ""}</span>${box ? `<span class="row tight">${ui.dot(...(BOX[box.state] || ["off", box.state]))}<a href="#containers" data-go="containers" class="mono">${esc(box.id)}</a></span>` : ""}<span class="mono">${esc(t.branch)}</span></div>
      ${commands(s, t.id)}</div>`;
  };

  const paused = () => `<span class="tone-warn row" role="img" aria-label="paused at the cap" title="paused at the cap">${ui.icon("pause", 14)}</span>`;

  /* At a cap a paused thread shows what stopped it and the one action that starts it again; what was running finishes its step first. */
  const capCard = (s, t) => {
    const p = VC.project();
    const l = VC.limit(s, p);
    const ending = chat(s).activity.filter((x) => x.finishing != null && (!t || x.thread === t.id));
    return `<section class="card stack" aria-label="Paused at the cap">
      <div class="row between">${paused()}<strong class="grow">Paused at the cap</strong><span class="num small nowrap">${ui.money(l.spent)} <span class="quiet">of ${ui.usd(l.cap)}</span></span></div>
      ${ui.meter(l.spent, l.cap, "fail", "Spend against the cap")}
      ${ending.map((x) => `<div class="chat-lane small"><span class="row tight">${ui.dot("run", "finishing its step")}<code class="clip">${esc(x.label)}</code></span><span class="row"><span class="grow" data-tick="finish-${x.id}">${ui.meter(x.finishing, 600, "", "Ten minutes to finish the step")}</span><span class="num quiet nowrap">10m</span></span></div>`).join("")}
      <div class="row">${ui.btn(l.label, l.act, { kind: "primary", size: "sm", data: l.data })}</div>
    </section>`;
  };

  const list = (s, at) => {
    const threads = chat(s).threads;
    return `<nav class="stack" aria-label="Threads" style="gap:1rem">
      <button type="button" class="card pick row" data-act="open-thread" data-id="root" aria-current="${at === "root"}">${ui.icon("swarm")}<strong class="grow clip">${esc(VC.project().name)}</strong><span class="num small quiet">${threads.filter((t) => t.state !== "done").length}</span></button>
      ${STATES.map(([key, label]) => {
        const items = threads.filter((t) => t.state === key);
        if (!items.length) return "";
        return `<div class="nav"><span class="nav-label">${label}</span>${items.map((t) => `<button type="button" data-act="open-thread" data-id="${t.id}"${at === t.id ? ' aria-current="page"' : ""}>${t.capPaused ? paused() : t.state === "working" && asleep(s, VC.account(t.account)) ? ui.dot("wait", "machine asleep") : ui.dot(tone(t), label)}<span class="clip grow">${esc(t.title)}</span>${ui.mark(VC.account(t.account).vendor)}</button>`).join("")}</div>`;
      }).join("")}
    </nav>`;
  };

  const composer = (s, t) => {
    const a = t ? VC.account(t.account) : roomy(s) || chosen(s, s.failover.order)[0] || s.accounts[0];
    return `<form class="composer" data-submit="send">
      <label class="sr" for="chat-input">Message</label>
      <textarea id="chat-input" data-model="ui.draft" placeholder="${t ? "Steer this thread" : "Say what to build"}">${esc(s.ui.draft)}</textarea>
      <div class="row between">
        <div class="row grow">${ui.seg("ui.buildMode", [["plan", "Plan"], ["build", "Build"]], { label: "Mode" })}
          <a class="btn ghost sm chat-agent" href="#agents" data-go="agents" aria-label="Agent: ${esc(a.label)}">${ui.mark(a.vendor)}<span class="clip">${esc(a.label)}</span></a></div>
        <button type="submit" class="btn primary sm" aria-label="Send">${ui.icon("send", 14)}<span>Send</span></button>
      </div></form>`;
  };

  /* The conversation in view: null is the thread list (phones), "root" the project chat, anything else a thread of this project. */
  const viewing = (s) => (s.ui.thread === null ? null : thread(s, s.ui.thread) ? s.ui.thread : "root");

  VC.screen("chat", {
    shell: "project", title: "Chat", flush: true,
    render: (s) => {
      const at = viewing(s);
      const t = at && at !== "root" ? thread(s, at) : null;
      const msgs = chat(s).messages[at] || [];
      const carded = msgs.some((m) => m.card && m.card.kind === "review" && t && m.card.thread === t.id);
      return `<div class="chat-grid${at ? "" : " show-list"}">
        <div class="chat-list">${list(s, at)}</div>
        <section class="chat-main" aria-label="Conversation">
          <div class="chat-head">${header(s, t)}</div>
          <div class="chat-msgs" data-stick-bottom="${esc(`${VC.project().id}/${at}`)}">${msgs.map((m, i) => message(s, m, t, i)).join("")}${t && t.state === "review" && !carded ? message(s, { from: "agent", card: { kind: "review", thread: t.id } }, t) : ""}${VC.project().capPaused && (!t || t.capPaused) ? capCard(s, t) : ""}</div>
          <div class="chat-foot">${composer(s, t)}</div>
        </section>
      </div>`;
    },
  });

  VC.on("open-thread", (el) => { VC.state.ui.thread = el.dataset.id || null; if (VC.current() !== "chat") VC.go("chat"); });
  VC.on("open-change", (el) => { VC.state.ui.change = el.dataset.id; VC.state.ui.repoTab = "changes"; VC.go("repo"); });
  VC.on("open-env", (el) => { VC.state.ui.env = el.dataset.id; VC.state.ui.shipTab = "hosting"; VC.go("ship"); });

  VC.on("send", () => {
    const s = VC.state;
    const c = chat(s);
    const text = s.ui.draft.trim();
    if (!text) return;
    if (/^\/(goal|swarm)$/.test(text)) { VC.toast("Say what to build"); return; }
    if (VC.project().capPaused && s.ui.buildMode === "build") { VC.toast("Paused at the cap. Nothing new starts"); return; }
    const id = viewing(s) || "root";
    const plan = s.ui.buildMode === "plan";
    s.ui.thread = id;
    s.ui.dialog = null;
    s.ui.draft = "";
    say(c, id, { from: "me", text });
    if (id !== "root") {
      if (!plan) resume(s, c, VC.project(), thread(s, id));
      say(c, id, plan ? "Here is how I would do it. Send it in Build to start." : "On it.");
    } else if (plan) {
      const pieces = piecesOf(c, goalText(text));
      say(c, id, { from: "agent", text: pieces.length > 1 ? `${pieces.length} pieces: ${pieces.join(", ").toLowerCase()}.` : "One thread, one container, about ten minutes.", build: text });
    } else build(s, text);
  });

  VC.on("build-plan", (el) => {
    const m = chat(VC.state).messages.root[Number(el.dataset.at)];
    if (VC.project().capPaused) { VC.toast("Paused at the cap. Nothing new starts"); return; }
    const text = m.build;
    m.build = null;
    build(VC.state, text);
  });

  VC.on("answer", (el) => {
    const s = VC.state;
    const p = el.dataset.project ? s.projects.find((x) => x.id === el.dataset.project) : VC.project();
    const c = chatOf(s, p.id);
    const t = c.threads.find((x) => x.id === (el.dataset.thread || viewing(s)));
    if (!t || t.state !== "waiting") return;
    if (p.capPaused) { VC.toast("Paused at the cap. Nothing new starts"); return; }
    say(c, t.id, { from: "me", text: el.dataset.text });
    say(c, t.id, "Thanks. Writing the rule and its proof now; the PRD section will follow.");
    resume(s, c, p, t);
    if (el.dataset.thread) VC.toast(`Sent to ${t.title}`);
  });

  VC.on("merge-thread", (el) => {
    const s = VC.state;
    merge(s, chat(s), VC.project(), thread(s, el.dataset.id));
    VC.toast("Merged");
  });

  VC.on("auto-merge", () => {
    const p = VC.project();
    p.autoMerge = !p.autoMerge;
    VC.toast(p.autoMerge ? "Changes merge when their checks pass" : "Merging waits for you");
  });
  VC.tick((s) => {
    const p = VC.project();
    const ready = p.autoMerge ? s.threads.filter((t) => t.state === "review") : [];
    if (!ready.length) return;
    ready.forEach((t) => merge(s, s, p, t, "Merged: checks passed."));
    VC.render();
  }, { each: true });

  /* A thread's change passes its check and goes live at its own preview address. */
  const preview = (s, c, p, t) => {
    if (!c.envs.some((e) => e.id === `preview-${t.id}`)) c.envs.push({ id: `preview-${t.id}`, name: `Preview: ${t.title}`, url: `${t.branch}.${p.id}.preview.vibecloud.example`, state: "ok", version: nextRc(c), deployedMin: 0, by: s.vendors[VC.account(t.account).vendor].harness });
    Object.assign(p.spine, { runs: ["ok", "last check passed"], ship: p.spine.ship[0] === "off" ? ["ok", "preview live"] : p.spine.ship });
  };

  /* The agent hands its work in: a change waits for review, work with nothing to merge is done. boot.js calls this when a thread's commands end. */
  VC.on("hand-in", (el) => {
    const s = VC.state;
    const p = s.projects.find((x) => x.id === el.dataset.project);
    const c = p && chatOf(s, p.id);
    const t = c && c.threads.find((x) => x.id === el.dataset.id);
    if (!t || t.state !== "working") return;
    const check = c.runs.find((r) => r.thread === t.id);
    if (check && check.state !== "ok") return;
    if (t.diff[0] + t.diff[1]) {
      if (t.summary === STARTED) t.summary = FIRST_SUMMARY[t.title] || "";
      settle(s, c, p, t, "review");
      preview(s, c, p, t);
      say(c, t.id, { from: "agent", text: "All checks passed.", card: { kind: "review", thread: t.id } });
      if (planned(c, t)) say(c, "root", { from: "agent", text: `${t.title} is ready for review.`, card: { kind: "review", thread: t.id } });
      return;
    }
    settle(s, c, p, t, "done");
    t.summary = el.dataset.text;
    say(c, t.id, t.summary);
    progress(s, c, p, t);
  });

  VC.on("stop-thread", (el) => {
    const s = VC.state;
    const t = thread(s, el.dataset.id);
    stopThread(s, chat(s), VC.project(), t);
    VC.toast(`Stopped ${t.title}`);
  });

  VC.dialog("stop-goal", {
    title: "Stop goal",
    render: (s) => {
      const c = chat(s);
      const counts = [["working", "working"], ["waiting", "waiting on you"]].map(([state, label]) => [c.threads.filter((t) => t.state === state && planned(c, t)).length, label]);
      return `<div class="stack loose"><strong>${esc(c.goal.text)}</strong>
        <div class="row loose" role="group" aria-label="Threads that stop">${counts.map(([n, label]) => `<div class="stack tight grow"><span class="big">${n}</span><span class="small quiet">${label}</span></div>`).join("")}</div>
        <div class="row small">${ui.icon("branch", 14)}<span>Branches are kept</span></div>
        <div class="row between">${ui.btn("Keep going", "close-dialog")}${ui.btn("Stop goal", "stop-goal", { kind: "danger", icon: "stop" })}</div></div>`;
    },
  });
  VC.on("stop-goal", () => {
    const s = VC.state;
    const c = chat(s);
    const stopped = c.threads.filter((t) => open(t) && planned(c, t));
    stopped.forEach((t) => stopThread(s, c, VC.project(), t));
    c.goal = null;
    s.ui.dialog = null;
    const text = `Goal stopped. ${ui.plural(stopped.length, "thread")} stopped, branches kept.`;
    say(c, "root", text);
    VC.toast(text);
  });

  VC.on("handoff", (el) => {
    const s = VC.state;
    const c = chat(s);
    const t = thread(s, el.dataset.id);
    const from = VC.account(t.account);
    const p = VC.project();
    const boxed = s.ways.find((w) => w.id === "box").open.includes(from.vendor);
    const to = s.accounts.find((a) => a.vendor === from.vendor && !full(a) && (boxed ? a.where === "box" : inCloud(a)));
    if (!to) { VC.toast(`Add a key for ${s.vendors[from.vendor].name} to continue in the cloud`); VC.go("agents"); return; }
    t.account = to.id;
    const row = c.activity.find((x) => x.thread === t.id && !x.parent);
    if (row) { Object.assign(row, driver(s, t), row.stalled ? { state: "run", detail: "" } : {}); delete row.stalled; }
    say(c, t.id, { from: "agent", card: { kind: "handoff", from: from.id, to: to.id } });
    sync(p);
    VC.toast(`Continuing on ${to.label}`);
  });

  VC.on("stop-activity", (el) => {
    const s = VC.state;
    const c = chat(s);
    const x = c.activity.find((k) => k.id === el.dataset.id);
    if (!x.parent) {
      const t = thread(s, x.thread);
      stopThread(s, c, VC.project(), t);
      VC.toast(`Stopped ${t.title}`);
      return;
    }
    if (x.run) VC.act("runs-cancel", { id: x.run });
    if (x.build) stopBuild(s, x.build);
    Object.assign(x, { state: "off", detail: "stopped" });
    VC.toast(`Stopped ${x.label}`);
  });

  /* An approval is for one action; its outcome is written where the work is. */
  const close = (s, item, verb = "Approved", channel = "web") => {
    const p = s.projects.find((x) => x.id === item.project);
    item.done = true;
    s.audit.unshift({ icon: "shield", what: `${verb}: ${item.title}`, by: s.me.name, channel, minutesAgo: 0 });
    s.ui.dialog = null;
    p.waiting = Math.max(0, p.waiting - 1);
    sync(p);
    return p;
  };

  VC.on("approve", (el) => {
    const s = VC.state;
    const item = s.inbox.find((i) => i.id === el.dataset.id);
    if (VC.ask(item.approve, "approve", { id: item.id, confirmed: el.dataset.confirmed, channel: el.dataset.channel }, item)) return;
    const p = close(s, item, "Approved", el.dataset.channel);
    VC.focus(p.id);
    const c = chatOf(s, p.id);
    if (item.kind === "deploy") {
      const t = c.threads.find((x) => x.id === item.thread);
      if (!merged(t)) merge(s, c, p, t);
      const v = VC.goLive(c, p, t.title);
      const text = `Deployed ${v} to production.`;
      say(c, t.id, text);
      say(c, "root", text);
      VC.toast(`Deployed ${v} to production`);
    } else if (item.kind === "spend") {
      p.capCents = item.capCents;
      const text = `${p.name} cap raised to ${ui.usd(p.capCents)}`;
      say(c, "root", `${text}.`);
      VC.toast(text);
    } else VC.toast(`Approved: ${item.title}`);
  });

  VC.on("refuse", (el) => {
    const s = VC.state;
    const item = s.inbox.find((i) => i.id === el.dataset.id);
    const c = chatOf(s, close(s, item, "Refused", el.dataset.channel).id);
    const text = `Refused: ${item.title}`;
    say(c, c.messages[item.thread] ? item.thread : "root", `${text}.`);
    VC.toast(text);
  });

  VC.drawer("activity", {
    title: "Running now",
    render: (s) => {
      const p = VC.project();
      const c = chat(s);
      const tops = c.activity.filter((x) => !x.parent);
      const working = tops.filter((x) => thread(s, x.thread).state === "working");
      const rest = tops.filter((x) => !working.includes(x));
      const idle = `<div class="well row">${ui.dot("off", "idle")}<span>Nothing is running in ${esc(p.name)}</span></div>`;
      if (!tops.length) return idle;
      const burn = s.containers.filter((b) => b.state === "busy" || b.state === "ready").reduce((n, b) => n + b.rate, 0);
      const cost = (k) => {
        const b = s.containers.find((x) => x.id === k.where);
        const cents = b ? (b.rate * k.secs) / 3600 : 0;
        return cents >= 0.5 ? ui.money(cents) : "";
      };
      const card = (x) => {
        const t = thread(s, x.thread);
        const kids = c.activity.filter((k) => k.parent === x.id);
        return `<div class="card stack tight">
          <div class="row"><button type="button" class="btn ghost sm grow" style="justify-content:flex-start" data-act="open-thread" data-id="${t.id}">${ui.dot(x.state, x.state)}<strong class="clip">${esc(t.title)}</strong></button>${ui.btn("", "stop-activity", { kind: "ghost icon sm", icon: "stop", label: `Stop ${t.title}`, data: { id: x.id } })}</div>
          <div class="row small quiet">${ui.icon("agents", 14)}<span class="grow clip">${esc(x.label)} on ${esc(x.where)}</span><span class="num nowrap" data-tick="secs-${x.id}">${ui.dur(x.secs)}</span>${t.costCents ? ui.money(t.costCents) : ""}</div>
          ${kids.length ? `<div class="tree"><div class="kids">${kids.map((k) => `<div class="row small">${ui.dot(k.state, k.state)}${ui.icon(k.kind === "subagent" ? "swarm" : "runs", 14)}<span class="stack tight grow"><code class="chat-cmd">${esc(k.label)}</code><span class="quiet tiny">${esc([k.where, k.detail].filter(Boolean).join(", "))}</span></span><span class="num quiet nowrap" data-tick="secs-${k.id}">${k.state === "run" ? ui.dur(k.secs) : ""}</span>${cost(k)}${k.state === "run" ? ui.btn("", "stop-activity", { kind: "ghost icon sm", icon: "stop", label: `Stop ${k.label}`, data: { id: k.id } }) : ""}</div>`).join("")}</div></div>` : ""}
        </div>`;
      };
      return `<div class="row between"><span class="quiet">Burning</span><span class="big">${ui.money(burn)}<span class="small quiet"> / hour</span></span></div>
        ${working.length ? working.map(card).join("") : idle}
        ${rest.length ? `<span class="small quiet">${STATES[1][1]}</span>${rest.map(card).join("")}` : ""}
        ${ui.btn("All containers", null, { go: "containers", icon: "box" })}`;
    },
  });

  VC.drawer("inbox", {
    title: "Waiting on you",
    render: (s) => {
      const waiting = s.inbox.filter((i) => !i.done);
      if (!waiting.length) return `<div class="well row">${ui.dot("ok", "clear")}<span>Nothing is waiting on you</span></div>`;
      return waiting.map((i) => `<div class="card stack"><span class="small quiet">${ui.waitMeta(s, i)}</span><strong${i.kind === "wallet" ? ' class="tone-fail"' : ""}>${esc(i.title)}</strong>${ui.waitDetail(i)}
          <div class="row">${ui.waitActions(s, i)}</div></div>`).join("");
    },
  });
  VC.on("open-pin", (el) => {
    const s = VC.state;
    s.ui.project = el.dataset.project;
    s.ui.designVersion = VC.records(el.dataset.project).design.versions[0].n;
    s.ui.pin = Number(el.dataset.pin);
    VC.go("design");
  });
  VC.on("inbox-answer", (el) => {
    const item = VC.state.inbox.find((i) => i.id === el.dataset.id);
    VC.state.ui.project = item.project;
    VC.state.ui.thread = item.thread;
    VC.go("chat");
  });

  /* The phone: each notification opens what it asks for, and a message goes to the conversation in view. */
  VC.dialog("phone", {
    title: "On your phone", wide: true,
    render: (s) => {
      const waiting = s.inbox.filter((i) => !i.done);
      const p = VC.project();
      const at = viewing(s);
      const to = at && at !== "root" ? thread(s, at).title : p.name;
      const linked = { push: s.prefs.phones.map((x) => x.name).join(", ") || "No phone paired", telegram: s.prefs.telegram || "Not connected", email: s.me.email };
      const telegram = s.prefs.telegram && s.prefs.channels.some((x) => x.id === "telegram" && x.on);
      const options = (i) => ((chatOf(s, i.project).messages[i.thread] || []).find((m) => m.card && m.card.kind === "question") || { card: { options: [] } }).card.options;
      const where = (i) => esc((s.projects.find((x) => x.id === i.project) || s.org).name);
      const item = (i) => (i.kind === "question" && telegram
        ? `<div class="card stack tight" style="padding:0.625rem"><span class="row tiny quiet">${ui.icon("send", 12)}<span>Telegram</span><span class="right clip">${esc(s.prefs.telegram)}</span></span><strong class="small">${esc(i.title)}</strong><span class="tiny quiet">${esc(i.detail)}</span>
            <div class="row wrap">${options(i).map((o) => ui.btn(o, "answer", { size: "sm", data: { project: i.project, thread: i.thread, text: o } })).join("")}</div></div>`
        : `<button type="button" class="card pick stack tight" style="padding:0.625rem" data-act="${{ question: "inbox-answer", wallet: "open-top-up" }[i.kind] || "approve"}" data-id="${i.id}" data-channel="phone"><span class="row tiny quiet">${ui.icon(VC.needs(i.approve, i.cents) ? "shield" : "cloud", 12)}<span>${where(i)}</span><span class="right">${ui.ago(i.minutesAgo)}</span></span><strong class="small">${esc(i.title)}</strong><span class="tiny quiet">${esc(i.detail)}</span></button>`);
      const notice = (n) => `<button type="button" class="card pick stack tight" style="padding:0.625rem" data-act="open-pin" data-project="${n.project}" data-pin="${n.pin}"><span class="row tiny quiet">${ui.icon("comment", 12)}<span>${where(n)}</span><span class="right">${ui.ago(n.minutesAgo)}</span></span><span class="small">${esc(n.title)}</span></button>`;
      return `<div class="split even">
        <div class="phone chat-phone"><div class="phone-body" style="padding:0.75rem;gap:0.5rem">
          <div class="row between tiny quiet"><span class="num">9:41</span><span>VibeCloud</span></div>
          ${waiting.map(item).join("") || `<div class="well small row">${ui.dot("ok", "clear")}<span>All clear</span></div>`}
          ${s.notices.slice(0, 3).map(notice).join("")}
          <div class="well small row push">${ui.dot(p.running ? "run" : "off", p.running ? "working" : "idle")}<span class="clip grow">${esc(p.name)}</span><span class="num">${p.running}</span></div>
          <form class="composer" data-submit="send"><label class="sr" for="phone-input">Message ${esc(to)}</label><input id="phone-input" data-model="ui.draft" value="${esc(s.ui.draft)}" placeholder="Message ${esc(to)}" autocomplete="off">
            <button type="submit" class="btn primary icon sm" aria-label="Send">${ui.icon("send", 12)}</button></form>
        </div></div>
        <div class="stack loose">
          <div class="stack">${s.prefs.channels.map((c) => `<div class="row">${ui.dot(c.on ? "ok" : "off", c.on ? "on" : "off")}<span class="grow">${esc(c.name)}</span><span class="small quiet clip">${esc(linked[c.id])}</span></div>`).join("")}</div>
          ${ui.btn("Channels and quiet hours", null, { go: "prefs", icon: "bell" })}
        </div></div>`;
    },
  });

  const FROM = [["prompt", "Prompt", "chat"], ["github", "GitHub", "branch"], ["push", "Push", "send"]];
  const named = (s) => `<label class="field"><span>Name</span><input class="input" id="np-name" data-model="ui.newProject.name" value="${esc(s.ui.newProject.name)}" placeholder="Optional"></label>`;
  ui.projectFrom = (s, prompted) => {
    const np = s.ui.newProject;
    const gh = s.github;
    const github = gh.installed
      ? `<form class="stack" data-submit="create-project">
          <div class="card flush list" role="group" aria-label="Repositories on github.com/${esc(gh.account)}">${gh.repos.map((r) => `<button type="button" data-act="set" data-path="ui.newProject.repo" data-value="${esc(r.name)}" aria-current="${np.repo === r.name}" aria-label="${esc(r.name)}">${ui.icon("branch")}<span class="stack tight grow"><strong class="mono clip">${esc(r.name)}</strong><span class="small quiet clip">${esc(r.what)}</span></span><span class="num small quiet">${ui.ago(r.updatedMin)}</span></button>`).join("")}</div>
          ${named(s)}
          <div class="row end"><button type="submit" class="btn primary">${ui.icon("download")}<span>Import</span></button></div></form>`
      : `<div class="card row wrap">${ui.icon("key")}<code class="grow clip">github.com/${esc(gh.account)}</code>${ui.btn("Install the GitHub App", "np-github", { kind: "primary" })}</div>`;
    const push = `<div class="stack">${ui.cmd("vibecloud push")}
        <div class="row between wrap"><span class="row">${ui.dot("run", "waiting")}<span>Waiting for the push</span></span>${ui.btn("Simulate the push", "create-project", { kind: "primary", icon: "send" })}</div></div>`;
    return `<div class="stack">${ui.seg("ui.newProject.from", FROM, { label: "Start from" })}${{ github, push }[np.from] || prompted}</div>`;
  };

  VC.dialog("new-project", {
    title: "New project",
    render: (s) => ui.projectFrom(s, `<form class="stack" data-submit="create-project">
        <label class="field"><span>What are you building?</span><textarea class="textarea" id="np-prompt" data-model="ui.newProject.prompt" placeholder="A booking page for my yoga studio with class passes">${esc(s.ui.newProject.prompt)}</textarea></label>
        ${named(s)}
        <div class="row end"><button type="submit" class="btn primary">${ui.icon("arrow")}<span>Create</span></button></div>
      </form>`),
  });
  VC.on("new-project", () => { Object.assign(VC.state.ui, { rail: false, dialog: "new-project" }); });
  VC.on("np-github", () => {
    const gh = VC.state.github;
    gh.installed = true;
    VC.state.ui.newProject.repo = gh.repos[0].name;
    VC.toast(`GitHub App installed on ${gh.account}`);
  });

  const imported = (s, rec, p, repo, from) => {
    const r = rec.runs[0];
    const source = from === "github" ? `github.com/${s.github.account}/${repo.name}` : (s.bridges[0] || { name: "your machine" }).name;
    Object.assign(r, { title: from === "github" ? "Imported from GitHub" : "Pushed", trigger: "push", state: "run", secs: 0, costCents: 0,
      plan: r.stages.map(([, , secs, note]) => ({ secs, end: "ok", note })), stages: r.stages.map(([name], i) => [name, i ? "wait" : "run", 0, ""]) });
    rec.envs[0].state = "run";
    Object.assign(rec.repo, { files: repo.tree, sizes: repo.sizes, commits: [{ id: "4e1b9c2", what: from === "github" ? `Imported from ${source}` : `Pushed from ${source}`, by: s.me.name, thread: null, minutesAgo: 0 }] });
    if (from === "github") rec.repo.mirror = { on: true, target: source };
    say(rec, "root", { from: "agent", text: `${from === "github" ? `Imported ${source}` : `Pushed from ${source}`}, ${repo.files} files.`, card: { kind: "run", run: r.id } });
    Object.assign(p.spine, { runs: ["run", "check running"], ship: ["run", "preview after the check"] });
  };

  /* A project needs a name or a prompt. A prompt becomes its first message; an agent that already built it from its terminal reports what it made. */
  VC.on("create-project", () => {
    const s = VC.state;
    const from = s.ui.newProject.from || "prompt";
    const repo = from === "github" ? s.github.repos.find((r) => r.name === s.ui.newProject.repo) : from === "push" ? s.github.pushed : null;
    if (from === "github" && !repo) { VC.toast("Pick a repository first"); return; }
    const prompt = repo ? "" : s.ui.newProject.prompt.trim();
    const typed = s.ui.newProject.name.trim();
    if (!repo && !prompt && !typed) { VC.toast("Say what to build first"); return; }
    const agent = s.ui.newProject.start === "agent";
    const drafting = !!prompt && !agent;
    const name = typed || (repo ? repo.name.replace(/-/g, " ").replace(/^\w/, (c) => c.toUpperCase()) : prompt.split(/\s+/).slice(0, 3).join(" "));
    const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "project";
    const taken = (x) => [...s.projects, ...s.deleted].some((p) => p.id === x);
    const id = taken(slug) ? `${slug}-${s.projects.length + s.deleted.length + 1}` : slug;
    const p = { id, short: name.split(/\s+/).map((w) => w[0]).join("").toLowerCase().slice(0, 2).padEnd(2, "x"), name, client: s.org.name, org: s.org.name.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
      running: 0, waiting: 0, spentCents: 0, url: `${id}.vibecloud.example`, targets: ["web"],
      spine: { chat: ["off", "nothing yet"], prd: drafting ? ["off", "prompt only"] : ["ok", "in step"], specs: drafting ? ["off", "no stories yet"] : ["ok", "all proved"], design: ["off", "no prototype"], runs: ["ok", "last check passed"], ship: ["ok", "preview live"] } };
    s.projects.unshift(p);
    s.records[id] = VC_FRESH(p, repo ? repo.what : prompt, s.me.name, !drafting);
    if (repo) imported(s, s.records[id], p, repo, from);
    VC.focus(id);
    if (!repo) VC.charge(s.runs[0].costCents, "Checks", s.runs[0].secs);
    Object.assign(s.ui, { newProject: { name: "", prompt: "", start: "browser", from: "prompt", repo: null }, project: id, thread: "root", dialog: null });
    const c = chat(s);
    if (prompt) say(c, "root", { from: "me", text: prompt });
    if (prompt && agent) {
      sync(p);
      say(c, "root", `${VC_MADE(s).join(". ")}. Preview at ${s.envs[0].url}.`);
    } else if (prompt && s.ui.buildMode === "plan") say(c, "root", { from: "agent", text: `Two pieces: ${FIRST_PIECES.join(", ").toLowerCase()}.`, build: prompt });
    else if (prompt) build(s, prompt);
    VC.toast(repo ? `${name} created. Checks running` : `${name} created`);
    VC.go("chat");
  });

  VC.dialog("delete-project", {
    get title() { return `Delete ${VC.project().name}?`; },
    render: (s) => {
      const p = VC.project();
      const awake = chat(s).containers.filter((b) => b.state !== "hibernated").length;
      return `<div class="stack loose">
        ${ui.deletion({ stops: [[chat(s).threads.filter(open).length, "threads stop"], [awake, "containers stop"]], purge: ui.purgeDay(s) })}
        <div class="row small">${ui.icon("globe", 14)}<code class="clip">${esc(p.url)}</code><span class="quiet nowrap">goes offline</span></div>
        <div class="row between">${ui.btn("Keep it", "close-dialog")}${ui.confirm("Delete project", "delete-project", { key: "deletes", icon: "trash", what: `Delete ${p.name}` })}</div></div>`;
    },
  });

  /* Deleting stops everything the project runs at once and keeps it for 30 days. */
  VC.on("delete-project", () => {
    const s = VC.state;
    const p = VC.project();
    const c = chat(s);
    c.threads.filter(open).forEach((t) => stopThread(s, c, p, t));
    c.goal = null;
    s.inbox.forEach((i) => { if (i.project === p.id) i.done = true; });
    p.waiting = 0;
    sync(p);
    c.containers.forEach((b) => { if (b.state !== "hibernated") Object.assign(b, { state: "hibernated", rate: 0, asleepMin: 0 }); });
    s.deleted.push({ ...p, daysLeft: 30 });
    s.projects = s.projects.filter((x) => x.id !== p.id);
    Object.assign(s.ui, { project: s.projects.length ? s.projects[0].id : null, thread: "root", dialog: null });
    VC.toast(`${p.name} deleted. Restore it within 30 days`);
    VC.go("projects");
  });

  VC.on("restore-project", (el) => {
    const s = VC.state;
    const p = { ...s.deleted.find((x) => x.id === el.dataset.id) };
    delete p.daysLeft;
    s.deleted = s.deleted.filter((x) => x.id !== p.id);
    s.projects.unshift(p);
    if (!s.ui.project) s.ui.project = p.id;
    VC.toast(`${p.name} restored`);
  });
})();
