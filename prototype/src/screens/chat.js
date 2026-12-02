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
@media (max-width: 52rem) {
  .chat-grid { grid-template-columns: minmax(0, 1fr); }
  .chat-grid .chat-list { display: none; border: 0; }
  .chat-grid.show-list .chat-list { display: block; }
  .chat-grid.show-list .chat-main { display: none; }
}
`);
  const STATES = [["working", "Working", "run"], ["waiting", "Waiting on you", "wait"], ["review", "Ready for review", "ok"], ["done", "Done", "off"]];
  const tone = (t) => ({ working: "run", waiting: "wait", review: "ok", done: "off" })[t.state];
  const thread = (s, id) => s.threads.find((t) => t.id === id);
  const known = (s, id) => s.accounts.find((a) => a.id === id);
  const account = (s, id) => known(s, id) || s.accounts[0];
  const where = (s, t) => {
    const a = account(s, t.account);
    return `${s.vendors[a.vendor].harness} on ${t.cloud ? "a cloud box" : a.device}`;
  };

  /* A goal drawn as lanes: one bar per thread, placed by when it started and how long it has run. */
  const lanes = (s) => {
    const span = Math.max(...s.threads.map((t) => t.startedMin), 60);
    const shown = s.threads.filter((t) => t.startedMin <= 600).concat(s.threads.filter((t) => t.startedMin > 600)).slice(0, 7);
    const horizon = Math.min(span, 480);
    return `<div class="stack tight" role="img" aria-label="Threads of this goal over the last ${Math.round(horizon / 60)} hours">${shown.map((t) => {
      const start = Math.min(t.startedMin, horizon);
      const left = 100 - (start / horizon) * 100;
      const width = t.state === "done" ? Math.max(6, (start / horizon) * 30) : (start / horizon) * 100;
      const color = { working: "var(--brand)", waiting: "var(--warn)", review: "var(--ok)", done: "var(--input)" }[t.state];
      return `<button type="button" class="row" data-act="open-thread" data-id="${t.id}" style="border:0;background:none;padding:0;text-align:left" aria-label="${esc(t.title)}">
        <span class="clip small" style="flex:0 0 38%">${esc(t.title)}</span>
        <span class="grow" style="position:relative;height:0.5rem;background:var(--muted);border-radius:1rem"><i style="position:absolute;top:0;bottom:0;left:${left.toFixed(1)}%;width:${Math.min(width, 100 - left).toFixed(1)}%;background:${color};border-radius:1rem"></i></span>
      </button>`;
    }).join("")}</div>`;
  };

  const card = (s, c) => {
    if (c.kind === "review") {
      const t = thread(s, c.thread);
      if (t.state !== "review") return `<div class="well row small">${ui.dot("off", "merged")}<span>Merged</span></div>`;
      return `<div class="card stack"><div class="row between"><strong class="clip">${esc(t.title)}</strong><span class="num small"><span class="tone-ok">+${t.diff[0]}</span> <span class="tone-fail">−${t.diff[1]}</span></span></div>
        <div class="row wrap small">${ui.dot("ok", "checks passed")}<span>Checks passed</span><a href="#ship" data-act="open-env" data-id="preview-${t.id}">Preview</a></div>
        <div class="row">${ui.btn("Merge", "merge-thread", { kind: "primary", size: "sm", data: { id: t.id } })}${ui.btn("See the change", "open-change", { size: "sm", data: { id: t.id } })}</div></div>`;
    }
    if (c.kind === "limit") {
      const a = account(s, c.account);
      const w = a.windows[0];
      const nextUp = known(s, s.failover.order[s.failover.order.indexOf(a.id) + 1]);
      const then = nextUp ? `then ${ui.mark(nextUp.vendor)}` : "then wait";
      return `<a class="card pick stack tight" href="#agents" data-go="agents"><div class="row">${ui.mark(a.vendor)}<span class="grow clip">${esc(a.label)}</span><span class="num">${Math.round(w.used * 100)}%</span></div>${ui.meter(w.used, 1, w.used > 0.75 ? "warn" : "", `${w.name} window used`)}<div class="row small quiet"><span>Resets in ${ui.dur(w.resetsMin * 60)}</span><span class="right row tight">${then}</span></div></a>`;
    }
    if (c.kind === "inbox") {
      const open = s.inbox.filter((i) => !i.done && i.project === s.ui.project);
      if (!open.length) return `<div class="well row small">${ui.dot("ok", "nothing waiting")}<span>Nothing is waiting on you</span></div>`;
      return `<div class="card flush list">${open.map((i) => inboxRow(i)).join("")}</div>`;
    }
    if (c.kind === "question") {
      return `<div class="row wrap">${c.options.map((o) => ui.btn(o, "answer", { size: "sm", data: { text: o } })).join("")}</div>`;
    }
    return "";
  };

  const inboxRow = (i) => `<div>${ui.dot("wait", "waiting on you")}<div class="grow stack tight"><strong class="clip">${esc(i.title)}</strong><span class="small quiet">${esc(i.detail)}</span></div>
      ${i.kind === "question" ? ui.btn("Answer", "open-thread", { size: "sm", data: { id: i.thread } }) : ui.btn("Approve", "approve", { size: "sm", kind: "primary", icon: i.stepUp ? "shield" : "", data: { id: i.id } })}</div>`;

  const message = (s, m, t) => {
    if (m.from === "me") return `<div class="msg me"><div class="body">${esc(m.text)}</div></div>`;
    const a = t ? account(s, t.account) : account(s, s.failover.order[0]);
    return `<div class="msg">${ui.mark(m.vendor || a.vendor)}<div class="body grow"><p>${esc(m.text)}</p>${m.plan ? lanes(s) : ""}${m.card ? card(s, m.card) : ""}</div></div>`;
  };

  const running = (s, id) => {
    const items = s.activity.filter((x) => x.thread === id);
    if (!items.length) return "";
    return `<div class="tree">${items.filter((x) => !x.parent).map((x) => `<div class="row small">${ui.dot(x.state, x.state)}<span class="clip grow">${esc(x.label)}</span><span class="quiet nowrap">${esc(x.where)}</span></div>
      <div class="kids">${items.filter((k) => k.parent === x.id).map((k) => `<div class="row small">${ui.dot(k.state, k.state)}<code class="clip grow">${esc(k.label)}</code><span class="quiet nowrap">${esc(k.detail || "")}</span><span class="num quiet" data-tick="secs-${k.id}">${k.state === "run" ? ui.dur(k.secs) : ""}</span></div>`).join("")}</div>`).join("")}</div>`;
  };

  const header = (s, t) => {
    if (!t) {
      const p = VC.project();
      return `<div class="stack"><div class="row between wrap"><div class="row"><button type="button" class="btn ghost icon menu-btn" data-act="open-thread" data-id="" aria-label="All threads">${ui.icon("back")}</button><h2>${esc(p.name)}</h2></div>
          <div class="row">${ui.btn("", "open-dialog", { kind: "ghost icon", icon: "phone", label: "On your phone", data: { name: "phone" } })}${s.goal ? ui.btn("Stop goal", "stop-goal", { size: "sm" }) : ""}</div></div>
        ${s.goal ? `<div class="stack tight"><div class="row between small"><span class="clip">${esc(s.goal.text)}</span><span class="num nowrap">${s.goal.done} / ${s.goal.total}</span></div>${ui.meter(s.goal.done, s.goal.total, "ok", "Goal progress")}</div>` : ""}</div>`;
    }
    const a = account(s, t.account);
    return `<div class="stack"><div class="row between wrap"><div class="row"><button type="button" class="btn ghost icon menu-btn" data-act="open-thread" data-id="" aria-label="All threads">${ui.icon("back")}</button>${ui.dot(tone(t), t.state)}<h2 class="clip">${esc(t.title)}</h2></div>
        <div class="row wrap">${t.state === "review" ? ui.btn("Merge", "merge-thread", { kind: "primary", size: "sm", data: { id: t.id } }) : ""}
          ${t.state === "working" && a.where === "local" && !t.cloud ? ui.btn("Continue in the cloud", "handoff", { size: "sm", icon: "cloud", data: { id: t.id } }) : ""}
          ${t.state === "working" || t.state === "waiting" ? ui.btn("Stop", "stop-thread", { size: "sm", icon: "stop", data: { id: t.id } }) : ""}</div></div>
      <div class="row wrap small quiet">${ui.mark(a.vendor)}<span>${esc(where(s, t))}</span>${t.container ? `<a href="#containers" data-go="containers" class="mono">${esc(t.container)}</a>` : ""}<span class="mono">${esc(t.branch)}</span><span class="right">${ui.money(t.costCents)}</span></div>
      ${running(s, t.id)}</div>`;
  };

  const list = (s) => {
    const p = VC.project();
    return `<nav class="stack" aria-label="Threads" style="gap:1rem">
      <button type="button" class="card pick row" data-act="open-thread" data-id="root" aria-current="${s.ui.thread === "root"}">${ui.icon("swarm")}<strong class="grow clip">${esc(p.name)}</strong><span class="num small quiet">${s.threads.filter((t) => t.state !== "done").length}</span></button>
      ${STATES.map(([key, label]) => {
        const items = s.threads.filter((t) => t.state === key);
        if (!items.length) return "";
        return `<div class="nav"><span class="nav-label">${label}</span>${items.map((t) => `<button type="button" data-act="open-thread" data-id="${t.id}"${s.ui.thread === t.id ? ' aria-current="page"' : ""}>${ui.dot(tone(t), label)}<span class="clip grow">${esc(t.title)}</span>${ui.mark(account(s, t.account).vendor)}</button>`).join("")}</div>`;
      }).join("")}
    </nav>`;
  };

  const composer = (s, t) => {
    const free = s.failover.order.map((id) => known(s, id)).find((x) => x && (!x.windows[0] || x.windows[0].used < 0.95));
    const a = t ? account(s, t.account) : free || s.accounts[0];
    return `<form class="composer" data-submit="send">
      <label class="sr" for="chat-input">Message</label>
      <textarea id="chat-input" data-model="ui.draft" placeholder="${t ? "Steer this thread" : "Say what to build, or /goal to set one"}">${esc(s.ui.draft)}</textarea>
      <div class="row between wrap">
        <div class="row wrap">${ui.seg("ui.buildMode", [["plan", "Plan"], ["build", "Build"]], { label: "Mode" })}
          <a class="btn ghost sm" href="#agents" data-go="agents" aria-label="Agent: ${esc(a.label)}">${ui.mark(a.vendor)}<span class="clip">${esc(a.label)}</span></a></div>
        <button type="submit" class="btn primary sm" aria-label="Send">${ui.icon("send", 14)}<span>Send</span></button>
      </div></form>`;
  };

  VC.screen("chat", {
    shell: "project", title: "Chat", flush: true,
    render: (s) => {
      const t = s.ui.thread && s.ui.thread !== "root" ? thread(s, s.ui.thread) : null;
      const msgs = s.messages[s.ui.thread] || [];
      const showList = !s.ui.thread;
      return `<div class="chat-grid${showList ? " show-list" : ""}">
        <div class="chat-list">${list(s)}</div>
        <section class="chat-main" aria-label="Conversation">
          <div class="chat-head">${header(s, t)}</div>
          <div class="chat-msgs" data-stick-bottom>${msgs.map((m) => message(s, m, t)).join("")}</div>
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
    const text = s.ui.draft.trim();
    if (!text) return;
    const id = s.ui.thread || "root";
    s.ui.thread = id;
    s.messages[id] = s.messages[id] || [];
    s.messages[id].push({ from: "me", text });
    s.ui.draft = "";
    if (id !== "root") {
      const t = thread(s, id);
      if (t.state !== "working") { t.state = "working"; }
      s.messages[id].push({ from: "agent", text: s.ui.buildMode === "plan" ? "Here is how I would do it. Say build when it looks right." : "On it." });
      return;
    }
    if (text.startsWith("/goal")) {
      s.goal = { text: text.replace(/^\/goal\s*/, "") || "New goal", done: 0, total: 3, startedMin: 0 };
      s.messages.root.push({ from: "agent", text: "Goal set. I split it into three pieces of work and started the ones that can run now." });
    }
    if (s.ui.buildMode === "plan") {
      s.messages.root.push({ from: "agent", text: "Plan: one thread, one container, about ten minutes. Switch to Build and send to start it." });
      return;
    }
    const n = s.threads.length + 1;
    const t = { id: `t${n + 10}`, title: text.replace(/^\/goal\s*/, "").slice(0, 48), state: "working", account: "a2", container: "hb-7", branch: `thread-${n}`, costCents: 0, startedMin: 0, summary: "Just started.", diff: [0, 0] };
    s.threads.unshift(t);
    s.messages[t.id] = [{ from: "agent", text: "Started from the warm spare. Reading the PRD and the specs this touches." }];
    s.activity.push({ id: `x${n + 20}`, thread: t.id, kind: "agent", label: "Codex CLI", where: "MacBook Pro", state: "run", secs: 0 });
    const spare = s.containers.find((c) => c.id === "hb-7");
    if (spare) { spare.state = "busy"; spare.role = "Agent workspace"; spare.thread = t.id; }
    VC.project().running += 1;
    if (!text.startsWith("/goal")) s.messages.root.push({ from: "agent", text: `Started a thread for that on Codex, because the Claude window is nearly full.`, vendor: "codex" });
    VC.toast("Thread started");
  });

  VC.on("answer", (el) => {
    const s = VC.state;
    const t = thread(s, s.ui.thread);
    s.messages[t.id].push({ from: "me", text: el.dataset.text });
    s.messages[t.id].push({ from: "agent", text: "Thanks. Writing the rule and its proof now; the PRD section will follow." });
    t.state = "working";
    const item = s.inbox.find((i) => i.thread === t.id && i.kind === "question");
    if (item) item.done = true;
    const run = s.activity.find((x) => x.thread === t.id && x.kind === "agent");
    if (run) { run.state = "run"; run.detail = ""; }
    const p = VC.project();
    p.waiting = Math.max(0, p.waiting - 1);
    p.running += 1;
  });

  VC.on("merge-thread", (el) => {
    const s = VC.state;
    const t = thread(s, el.dataset.id);
    t.state = "done";
    t.summary = "Merged.";
    s.messages[t.id] = (s.messages[t.id] || []).concat({ from: "agent", text: "Merged. Production deploy is waiting for your approval." });
    if (s.goal) s.goal.done = Math.min(s.goal.total, s.goal.done + 1);
    VC.toast("Merged");
  });

  VC.on("stop-thread", (el) => {
    const s = VC.state;
    const t = thread(s, el.dataset.id);
    const wasRunning = t.state === "working";
    t.state = "done";
    t.summary = "Stopped. Its branch is kept.";
    s.activity = s.activity.filter((x) => x.thread !== t.id);
    const p = VC.project();
    if (wasRunning) p.running = Math.max(0, p.running - 1); else p.waiting = Math.max(0, p.waiting - 1);
    VC.toast("Stopped");
  });

  VC.on("stop-goal", () => { VC.state.goal = null; VC.toast("Goal stopped, branches kept"); });

  VC.on("handoff", (el) => {
    const s = VC.state;
    const t = thread(s, el.dataset.id);
    t.cloud = true;
    s.messages[t.id].push({ from: "agent", text: "Moved to a cloud box: the branch, your uncommitted changes and a note of where I was. Your login stayed on the MacBook; the box is signed in on its own." });
    s.activity.filter((x) => x.thread === t.id && x.where === "MacBook Pro").forEach((x) => { x.where = "cloud box"; });
    VC.toast("Continuing in the cloud");
  });

  VC.on("stop-activity", (el) => {
    const s = VC.state;
    s.activity = s.activity.filter((x) => x.id !== el.dataset.id && x.parent !== el.dataset.id);
    VC.toast("Stopped");
  });

  VC.on("approve", (el) => {
    const s = VC.state;
    const item = s.inbox.find((i) => i.id === el.dataset.id);
    if (item.stepUp && !el.dataset.confirmed) { s.ui.dialog = "stepup"; s.ui.dialogArg = item.id; return; }
    item.done = true;
    s.ui.dialog = null;
    const p = s.projects.find((x) => x.id === item.project);
    p.waiting = Math.max(0, p.waiting - 1);
    if (item.kind === "deploy") {
      s.envs[0].version = "v42";
      s.envs[0].deployedMin = 0;
      s.deploys.forEach((d) => { d.state = "ok"; });
      s.deploys.unshift({ v: "v42", what: "Harbormaster daily report", minutesAgo: 0, by: s.me.name, state: "live" });
      VC.toast("Deployed v42 to production");
    } else if (item.kind === "spend") {
      VC.toast("Cap raised to $20.00");
    } else VC.toast("Approved");
  });

  VC.on("refuse", (el) => {
    const s = VC.state;
    const item = s.inbox.find((i) => i.id === el.dataset.id);
    item.done = true;
    s.ui.dialog = null;
    const p = s.projects.find((x) => x.id === item.project);
    p.waiting = Math.max(0, p.waiting - 1);
    VC.toast("Refused");
  });

  VC.drawer("activity", {
    title: "Running now",
    render: (s) => {
      const p = VC.project();
      const tops = s.activity.filter((x) => !x.parent);
      const burn = s.containers.filter((c) => c.state === "busy" || c.state === "ready").reduce((n, c) => n + c.rate, 0);
      if (!tops.length) return `<div class="well row">${ui.dot("off", "idle")}<span>Nothing is running in ${esc(p.name)}</span></div>`;
      return `<div class="row between"><span class="quiet">Burning</span><span class="big">${ui.money(burn)}<span class="small quiet"> / hour</span></span></div>
        ${tops.map((x) => {
          const t = thread(s, x.thread);
          const kids = s.activity.filter((k) => k.parent === x.id);
          return `<div class="card stack tight">
            <div class="row"><button type="button" class="btn ghost sm grow" style="justify-content:flex-start" data-act="open-thread" data-id="${t.id}">${ui.dot(x.state, x.state)}<strong class="clip">${esc(t.title)}</strong></button>${ui.btn("", "stop-activity", { kind: "ghost icon sm", icon: "stop", label: `Stop ${t.title}`, data: { id: x.id } })}</div>
            <div class="row small quiet">${ui.icon("agents", 14)}<span class="grow clip">${esc(x.label)} on ${esc(x.where)}</span><span class="num" data-tick="secs-${x.id}">${ui.dur(x.secs)}</span></div>
            ${kids.length ? `<div class="tree"><div class="kids">${kids.map((k) => `<div class="row small">${ui.dot(k.state, k.state)}${ui.icon(k.kind === "subagent" ? "swarm" : "runs", 14)}<span class="stack tight grow"><code class="clip">${esc(k.label)}</code><span class="quiet tiny">${esc(k.where)}${k.detail ? `, ${esc(k.detail)}` : ""}</span></span><span class="num quiet" data-tick="secs-${k.id}">${k.state === "run" ? ui.dur(k.secs) : ""}</span>${k.state === "run" ? ui.btn("", "stop-activity", { kind: "ghost icon sm", icon: "stop", label: `Stop ${k.label}`, data: { id: k.id } }) : ""}</div>`).join("")}</div></div>` : ""}
          </div>`;
        }).join("")}
        ${ui.btn("All containers", null, { go: "containers", icon: "box" })}`;
    },
  });

  VC.drawer("inbox", {
    title: "Waiting on you",
    render: (s) => {
      const open = s.inbox.filter((i) => !i.done);
      if (!open.length) return `<div class="well row">${ui.dot("ok", "clear")}<span>Nothing is waiting on you</span></div>`;
      return open.map((i) => {
        const p = s.projects.find((x) => x.id === i.project);
        return `<div class="card stack"><div class="row small quiet"><span>${esc(p.name)}</span><span class="right">${ui.ago(i.minutesAgo)}</span></div><strong>${esc(i.title)}</strong><p class="small">${esc(i.detail)}</p>
          <div class="row">${i.kind === "question" ? ui.btn("Answer", "inbox-answer", { kind: "primary", size: "sm", data: { id: i.id } }) : `${ui.btn("Approve", "approve", { kind: "primary", size: "sm", icon: i.stepUp ? "shield" : "", data: { id: i.id } })}${ui.btn("Refuse", "refuse", { size: "sm", data: { id: i.id } })}`}</div></div>`;
      }).join("");
    },
  });
  VC.on("inbox-answer", (el) => {
    const item = VC.state.inbox.find((i) => i.id === el.dataset.id);
    VC.state.ui.project = item.project;
    VC.state.ui.thread = item.thread;
    VC.state.ui.drawer = null;
    VC.go("chat");
  });

  VC.dialog("stepup", {
    title: "Confirm it's you",
    render: (s) => {
      const item = s.inbox.find((i) => i.id === s.ui.dialogArg);
      return `<div class="stack"><strong>${esc(item.title)}</strong><p class="small quiet">${esc(item.detail)}</p>
        <button type="button" class="btn primary lg" data-act="approve" data-id="${item.id}" data-confirmed="1">${ui.icon("key")}<span>Approve with passkey</span></button>
        ${ui.btn("Refuse", "refuse", { data: { id: item.id } })}</div>`;
    },
  });

  VC.dialog("phone", {
    title: "On your phone", wide: true,
    render: (s) => {
      const open = s.inbox.filter((i) => !i.done);
      const first = open[0];
      return `<div class="split even">
        <div class="phone"><div class="phone-body" style="padding:0.75rem;gap:0.5rem">
          <div class="row between tiny quiet"><span class="num">9:41</span><span>VibeCloud</span></div>
          ${open.map((i) => `<div class="card stack tight" style="padding:0.625rem"><div class="row tiny quiet">${ui.icon("cloud", 12)}<span>${esc(s.projects.find((p) => p.id === i.project).name)}</span><span class="right">${ui.ago(i.minutesAgo)}</span></div><strong class="small">${esc(i.title)}</strong><span class="tiny quiet">${esc(i.detail)}</span></div>`).join("") || `<div class="well small row">${ui.dot("ok", "clear")}<span>All clear</span></div>`}
          <div class="well small stack tight" style="margin-top:auto"><div class="row">${ui.dot("run", "working")}<span class="clip">Harbor Booking</span><span class="num right">${VC.project().running}</span></div><span class="tiny quiet">Reply here to steer the chat</span></div>
          <div class="composer" style="padding:0.375rem"><div class="row"><span class="grow small quiet" style="padding-left:0.375rem">Message your agent</span><span class="btn primary icon sm">${ui.icon("send", 12)}</span></div></div>
        </div></div>
        <div class="stack loose">
          <div class="stack">${s.prefs.channels.map((c) => `<div class="row">${ui.dot(c.on ? "ok" : "off", c.on ? "on" : "off")}<span class="grow">${esc(c.name)}</span><span class="small quiet">${esc(c.detail)}</span></div>`).join("")}</div>
          ${first ? `<div class="card stack"><span class="small quiet">A tap opens this</span><strong>${esc(first.title)}</strong>${first.stepUp ? `<div class="row small">${ui.icon("shield", 14)}<span>Face ID before anything risky</span></div>` : `<div class="row small">${ui.icon("chat", 14)}<span>Answer with a reply</span></div>`}</div>` : ""}
          ${ui.btn("Channels and quiet hours", null, { go: "prefs", icon: "bell" })}
        </div></div>`;
    },
  });

  VC.dialog("new-project", {
    title: "New project",
    render: (s) => `<form class="stack" data-submit="create-project">
        <label class="field"><span>What are you building?</span><textarea class="textarea" id="np-prompt" data-model="ui.newProject.prompt" placeholder="A booking page for my yoga studio with class passes">${esc(s.ui.newProject.prompt)}</textarea></label>
        <label class="field"><span>Name</span><input class="input" id="np-name" data-model="ui.newProject.name" value="${esc(s.ui.newProject.name)}" placeholder="Optional"></label>
        <div class="row between"><span class="small quiet">Repository, containers and a preview are set up for you</span><button type="submit" class="btn primary">${ui.icon("arrow")}<span>Create</span></button></div>
      </form>`,
  });
  VC.on("new-project", () => { VC.state.ui.dialog = "new-project"; });
  VC.on("create-project", () => {
    const s = VC.state;
    const prompt = s.ui.newProject.prompt.trim();
    const name = s.ui.newProject.name.trim() || (prompt ? prompt.split(/\s+/).slice(0, 3).join(" ") : "Untitled");
    const id = `p${s.projects.length + 1}`;
    s.projects.unshift({ id, name, client: s.org.name, running: prompt ? 1 : 0, waiting: 0, spentCents: 0, url: `${name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.vibecloud.example`, about: prompt || "A new project.", targets: ["web"],
      spine: { chat: [prompt ? "run" : "off", prompt ? "1 working" : "nothing yet"], prd: ["off", "not written"], specs: ["off", "no stories"], design: ["off", "no prototype"], runs: ["off", "no runs"], ship: ["off", "not deployed"] } });
    s.ui.newProject = { name: "", prompt: "", start: "browser" };
    s.ui.project = id;
    s.ui.thread = "root";
    s.ui.dialog = null;
    VC.toast("Project ready");
    VC.go("chat");
  });
})();
