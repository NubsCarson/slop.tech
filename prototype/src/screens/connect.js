(() => {
  const { ui, esc } = VC;
  const ALL = Object.keys(VC_SEED.vendors);
  /* The three ways an agent thinks, and which vendors permit each (PRD, "Vendor terms"). */
  VC_SEED.ways = [
    { id: "local", name: "My machine", icon: "desktop", billed: "Your subscription", adds: "0%", note: "", open: ALL },
    { id: "box", name: "My cloud box", icon: "cloud", billed: "Your subscription", adds: "0%", note: "The box bills as a container", open: ["claude"] },
    { id: "key", name: "A key", icon: "key", billed: "Your key, or ours at list price", adds: "0%", note: "20% on ours", open: ALL },
  ];
  VC_SEED.connect = {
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
  };
  Object.assign(VC_SEED.ui, { connectStage: 1, onboardConnected: null, keyError: false, signinEmail: "" });

  VC.css(`
.connect-agents { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 0.5rem; }
.connect-agents > .card { display: flex; flex-direction: column; align-items: center; gap: 0.375rem; padding: 0.75rem 0.25rem; text-align: center; }
.connect-agents > .card[disabled], .connect-ways > .card[disabled] { color: var(--muted-foreground); cursor: not-allowed; }
.connect-agents > .card[disabled]:hover, .connect-ways > .card[disabled]:hover { border-color: var(--border); }
.connect-agents .clip { max-width: 100%; }
.connect-say { font-family: var(--sans); }
.connect-wire { display: grid; grid-template-columns: minmax(0, 1.15fr) clamp(1.25rem, 6vw, 4rem) minmax(0, 0.85fr) clamp(1rem, 4vw, 3rem) minmax(0, 1.25fr); align-items: stretch; }
.connect-ways { display: grid; grid-auto-rows: 1fr; gap: 0.5rem; }
.connect-ways > .card { padding: 0.625rem 0.75rem; }
.connect-fan { width: 100%; height: 100%; color: var(--input); }
.connect-fan path { fill: none; stroke: currentColor; stroke-width: 1.5; vector-effect: non-scaling-stroke; }
.connect-fan path.on { stroke: var(--brand); stroke-width: 2.5; }
.connect-link { align-self: center; border-top: 2.5px solid var(--brand); }
.connect-node { display: flex; flex-direction: column; justify-content: center; gap: 0.5rem; }
.connect-wire > .connect-node { align-self: center; }
.connect-hub { align-items: center; text-align: center; }
.connect-off { background: none; box-shadow: inset 0 0 0 1.5px var(--input); color: var(--muted-foreground); }
.connect-node code { font-size: 0.75rem; }
.connect-hand { display: grid; grid-template-columns: clamp(5.25rem, 22vw, 11rem) minmax(0, 1fr) clamp(5.25rem, 22vw, 11rem); gap: 0.5rem; align-items: stretch; }
.connect-lanes { display: grid; grid-auto-rows: minmax(2rem, 1fr); align-items: center; min-width: 0; }
.connect-lane { display: flex; align-items: center; gap: 0.375rem; min-width: 0; font-size: 0.8125rem; }
.connect-lane > i { flex: 1 1 1rem; min-width: 0.75rem; border-top: 1.5px solid currentColor; margin-right: -0.5rem; }
.connect-lane > code { flex: 0 1 auto; }
.connect-lane.stays { color: var(--muted-foreground); }
.connect-lane.stays > i { flex: 0 0 1.5rem; border-top-style: dashed; margin-right: 0; }
@media (max-width: 40rem) {
  .connect-agents .small { font-size: 0.6875rem; }
  .connect-ways > .card { padding: 0.5rem; }
  .connect-ways > .card > svg, .connect-wire .num.quiet { display: none; }
  .connect-wire .connect-node, .connect-hand .connect-node { padding: 0.625rem; font-size: 0.8125rem; }
  .connect-lane > code { display: none; }
}
`);

  const open = (s, way, agent) => s.ways.find((w) => w.id === way).open.includes(agent);

  ui.agentPicker = (s, act, way) => `<div class="connect-agents" role="group" aria-label="Agent">${Object.entries(s.vendors).map(([id, v]) => {
    const ok = !way || open(s, way, id);
    return `<button type="button" class="card pick" data-act="${act}" data-id="${id}" aria-pressed="${id === s.ui.connectAgent}"${ok ? "" : ` disabled title="Needs the vendor's approval"`}>${ui.mark(id, ok ? "lg" : "lg connect-off")}<span class="small clip">${esc(v.name)}</span></button>`;
  }).join("")}</div>`;

  const said = (s) => s.ui.prompt.trim() || s.connect.says[0];
  const named = (s) => (s.ui.prompt.trim() ? said(s).split(/\s+/).slice(0, 3).join(" ") : "Yoga Studio");

  const terminal = (s, id) => {
    const v = s.vendors[id];
    const inst = s.connect.installs[id];
    const stage = s.ui.connectStage === 3 && !s.ui.newProject.prompt ? 1 : s.ui.connectStage;
    const done = (html) => `${ui.dot("ok", "done")} ${html}`;
    const lines = [`<span class="quiet">${inst.sign}</span> ${esc(inst.cmd)}`, `Open <span class="tone-brand">${s.connect.link}</span> and enter <strong>${s.connect.code}</strong>`];
    if (stage === 1) lines.push(`${ui.dot("run", "waiting")} <span class="quiet">Waiting for the code</span>`);
    if (stage >= 2) lines.push(done(`Signed in as ${esc(s.me.email)}`), done(`${esc(v.harness)} can call VibeCloud`));
    if (stage >= 3) lines.push(`<span class="quiet">&gt;</span> ${esc(said(s))}`, done(`Project <strong>${esc(named(s))}</strong>`), done("PRD, 4 sections"), done("First spec, 9 rules proved"), done(`Preview <span class="tone-brand">${esc(named(s).toLowerCase().replace(/[^a-z0-9]+/g, "-"))}.preview.vibecloud.example</span>`));
    const next = ["", "Enter the code", "Say what to build"][stage];
    return `<div class="log" role="img" aria-label="${esc(v.harness)} terminal">${lines.join("\n")}</div>
      <div class="row">${next ? ui.btn(next, "connect-next", { kind: "primary", icon: stage === 1 ? "key" : "chat" }) : `<form data-submit="create-project"><button type="submit" class="btn primary">${ui.icon("arrow")}<span>Open the project</span></button></form>`}
        ${stage > 1 ? ui.btn("", "set", { kind: "ghost icon", icon: "undo", label: "Start over", data: { path: "ui.connectStage", value: 1 } }) : ""}</div>`;
  };

  const says = (s) => `<div class="stack tight">${s.connect.says.map((text) => `<div class="cmd connect-say">${ui.icon("chat", 14)}<span class="grow clip">${esc(text)}</span><button type="button" class="btn ghost icon sm" data-act="copy" data-text="${esc(text)}" aria-label="Copy: ${esc(text)}">${ui.icon("copy", 14)}</button></div>`).join("")}</div>`;

  const limits = (s, id) => {
    const v = s.vendors[id];
    const a = s.accounts.find((x) => x.vendor === id && x.windows.length);
    return `<a class="card pick stack" href="#agents" data-go="agents" aria-label="${esc(v.name)} limits, ${esc(v.windows)}, read from the ${esc(v.usageSource)}">
      <span class="row between wrap small"><span class="row tight">${ui.icon("meter", 14)}<span>Limits, ${esc(v.windows)}</span></span><span class="quiet">read from the ${esc(v.usageSource)}</span></span>
      ${a ? a.windows.map((w) => `<span class="row small"><span style="flex:0 0 4rem">${esc(w.name)}</span><span class="grow">${ui.meter(w.used, 1, w.used > 0.75 ? "warn" : "", `${w.name} window used`)}</span><span class="num">${Math.round(w.used * 100)}%</span></span>`).join("") : ""}</a>`;
  };

  const wire = (s, id) => {
    const v = s.vendors[id];
    const at = s.ways.findIndex((w) => w.id === s.ui.connectWhere);
    const path = (i) => `<path${i === at ? ' class="on"' : ""} d="M0 ${10 + i * 20}C20 ${10 + i * 20} 20 30 40 30"/>`;
    return `<figure class="connect-wire" aria-label="${esc(v.harness)} talks to the VibeCloud connector, and heavy commands run in the project container, not on the laptop">
      <div class="connect-ways" role="group" aria-label="Where the agent runs">${s.ways.map((w) => {
        const ok = w.open.includes(id);
        return `<button type="button" class="card pick row" data-act="set" data-path="ui.connectWhere" data-value="${w.id}" aria-pressed="${w.id === s.ui.connectWhere}"${ok ? "" : " disabled"}>${ui.icon(w.icon, 20)}<span class="stack tight grow"><strong>${w.name}</strong><span class="small quiet">${ok ? (w.id === "key" ? "Cloud container" : esc(v.harness)) : "Needs the vendor's approval"}</span>${w.id === "local" ? `<span class="row tiny quiet"><span>CPU</span><span class="grow">${ui.meter(6, 100, "", "Laptop CPU")}</span><span class="num">6%</span></span>` : ""}</span></button>`;
      }).join("")}</div>
      <svg class="connect-fan" viewBox="0 0 40 60" preserveAspectRatio="none" aria-hidden="true">${[0, 1, 2].filter((i) => i !== at).map(path).join("")}${path(at)}</svg>
      <div class="card connect-node connect-hub">${ui.icon("cloud", 24)}<strong>VibeCloud connector</strong></div>
      <i class="connect-link" aria-hidden="true"></i>
      <div class="card connect-node"><span class="row">${ui.icon("box", 20)}<strong class="grow">Project container</strong></span>
        ${s.connect.heavy.map(([cmd, tone, secs]) => `<span class="row small">${ui.dot(tone, tone === "ok" ? "done" : tone === "run" ? "running" : "queued")}<code class="grow clip">${cmd}</code><span class="num quiet">${secs ? ui.dur(secs) : ""}</span></span>`).join("")}
        <span class="row tiny quiet"><span>CPU</span><span class="grow">${ui.meter(82, 100, "brand", "Container CPU")}</span><span class="num">82%</span></span></div>
    </figure>`;
  };

  const handoff = (s, id) => {
    const t = s.threads.find((x) => x.id === "t1") || s.threads[0];
    const to = s.ui.connectWhere === "key" || !open(s, "box", id) ? s.ways[2] : s.ways[1];
    const moves = [["branch", "Branch", t.branch], ["doc", "Uncommitted changes", `+${t.diff[0]} −${t.diff[1]}`], ["comment", "A note", t.summary]];
    return `<div class="stack"><figure class="connect-hand" aria-label="Continuing in the cloud moves the branch, the uncommitted changes and a note. The login never moves.">
      <div class="card connect-node">${ui.icon("desktop", 20)}<strong>Laptop</strong><span class="row tight small">${ui.icon("key", 14)}<span>Login</span></span></div>
      <div class="connect-lanes">
        ${moves.map(([icon, label, detail]) => `<div class="connect-lane">${ui.icon(icon, 14)}<span class="nowrap">${label}</span><code class="clip quiet">${esc(detail)}</code><i></i>${ui.icon("arrow", 14)}</div>`).join("")}
        <div class="connect-lane stays">${ui.icon("key", 14)}<span class="nowrap">Login</span><i></i><span class="tone-fail">${ui.icon("x", 14)}</span></div>
      </div>
      <div class="card connect-node">${ui.icon(to.icon, 20)}<strong>${to.id === "box" ? "Cloud box" : "Cloud container"}</strong><span class="row tight small">${ui.icon("key", 14)}<span>${to.id === "box" ? "Its own login" : "Your key"}</span></span></div>
    </figure>
    <div class="row">${ui.btn("Try it on a thread", "open-thread", { icon: "cloud", data: { id: t.id } })}</div></div>`;
  };

  VC.screen("connect", {
    shell: "public", title: "Connect your agent",
    render: (s) => {
      const id = s.ui.connectAgent;
      const inst = s.connect.installs[id];
      return `<div class="page">
        <div class="stack"><h1>Connect your agent</h1>${ui.agentPicker(s, "connect-agent")}</div>
        <div class="split even">
          <div class="stack">${ui.cmd(inst.cmd)}${inst.or ? `<div class="row small quiet">${ui.icon("link", 14)}<span>${esc(inst.or)}</span></div>` : ""}${terminal(s, id)}</div>
          <div class="stack">${says(s)}${limits(s, id)}</div>
        </div>
        ${wire(s, id)}
        ${handoff(s, id)}
      </div>`;
    },
  });

  VC.on("connect-agent", (el) => {
    const s = VC.state;
    s.ui.connectAgent = el.dataset.id;
    s.ui.connectStage = 1;
    if (!open(s, s.ui.connectWhere, el.dataset.id)) s.ui.connectWhere = "local";
  });
  VC.on("connect-next", () => {
    const s = VC.state;
    if (s.ui.connectStage === 1) { s.me.signedIn = true; VC.toast("Signed in by device code"); }
    if (s.ui.connectStage === 2) s.ui.newProject = { name: named(s), prompt: said(s), start: "agent" };
    s.ui.connectStage += 1;
  });
})();
