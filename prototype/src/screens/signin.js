(() => {
  const { ui, esc } = VC;
  const STEPS = ["Agent", "Connect", "Project"];
  Object.assign(VC_SEED.ui, { signinEmail: "", onboardConnected: null, startKey: "" });
  const week = () => [{ name: "Week", used: 0.05, resetsMin: 10080 }];
  /* What each way of connecting reports, and the account it leaves behind when the person has none of that kind. */
  const MADE = {
    local: (v, me, device) => ({ says: `${v.harness} connected from ${device}`, account: { label: `${me}, ${v.name}`, device, windows: week() } }),
    box: (v, me) => ({ says: `${v.harness} signed in, in your box`, account: { label: `${me}, ${v.name} box`, device: "Cloud box", windows: week() } }),
    key: (v) => ({ says: `${v.name} key saved for your containers`, account: { label: `${v.name} API key`, device: "Cloud containers", spentCents: 0, capCents: 2500, windows: [] } }),
    metered: (v) => ({ says: `${v.name} metered through VibeCloud`, account: { label: `${v.name} metered`, device: "Cloud containers", spentCents: 0, capCents: 2500, windows: [] } }),
  };

  VC.css(`
.public-body > .page.signin-page { max-width: 24rem; gap: 1.25rem; padding-top: clamp(0.5rem, 4vw, 3rem); }
.signin-trial { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 0.5rem; }
.signin-three { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 0.5rem; }
.public-body > .page.start-page { max-width: 52rem; gap: 1.5rem; }
.start-steps .step > button { display: flex; align-items: center; gap: 0.5rem; padding: 0; border: 0; background: none; text-align: left; color: var(--muted-foreground); }
.start-steps .step.run > button, .start-steps .step.ok > button { color: var(--foreground); }
.start-steps .step.run > button { font-weight: 600; }
.start-ways { display: grid; gap: 0.75rem; grid-template-columns: repeat(auto-fit, minmax(min(14rem, 100%), 1fr)); }
.start-ways > .card { display: flex; flex-direction: column; gap: 0.75rem; }
.start-adds { flex: none; text-align: right; }
.start-page textarea { min-height: 5.5rem; font-size: 1rem; }
`);

  const open = (s, way, agent) => s.ways.find((w) => w.id === way).open.includes(agent);

  VC.screen("signin", {
    shell: "public", title: "Sign in",
    render: (s) => {
      if (s.me.signedIn) {
        return `<div class="page signin-page"><h1>Signed in</h1>
          <div class="card row">${ui.avatar(s.me.name, "lg")}<div class="stack tight grow"><strong class="clip">${esc(s.me.name)}</strong><span class="small quiet clip">${esc(s.me.email)}</span></div></div>
          <div class="row wrap">${ui.btn("Open app", null, { go: "projects", kind: "primary", icon: "arrow" })}${ui.btn("Set up an agent", null, { go: "start" })}${ui.btn("Sign out", "signin-out", { kind: "ghost" })}</div>
        </div>`;
      }
      return `<div class="page signin-page"><h1>Start free</h1>
        <div class="signin-trial" role="img" aria-label="Trial: $5 of usage, 30 days, no card">
          <span class="stack tight"><span class="big">$5</span><span class="small quiet">of usage</span></span>
          <span class="stack tight"><span class="big">30</span><span class="small quiet">days</span></span>
          <span class="stack tight"><span class="big">0</span><span class="small quiet">cards</span></span>
        </div>
        ${s.ui.prompt.trim() ? `<div class="msg me"><div class="body clip">${esc(s.ui.prompt)}</div></div>` : ""}
        ${s.ui.signinStep === "sent" ? `<div class="card stack"><div class="row">${ui.dot("run", "waiting")}<span class="grow clip">Link sent to <strong>${esc(s.ui.signinEmail)}</strong></span></div>
            <div class="row">${ui.btn("Open the link", "signin-done", { kind: "primary", icon: "link", data: { how: "the emailed link" } })}${ui.btn("Another way", "set", { kind: "ghost", data: { path: "ui.signinStep", value: "choose" } })}</div></div>`
          : `<div class="stack">
            <button type="button" class="btn primary lg" data-act="signin-done" data-how="a passkey">${ui.icon("key")}<span>Passkey</span></button>
            <div class="signin-three">${["GitHub", "Google", "Apple"].map((p) => ui.btn(p, "signin-done", { data: { how: p } })).join("")}</div>
            <form class="row" data-submit="signin-email"><label class="sr" for="signin-email">Email</label><input class="input" type="email" id="signin-email" data-model="ui.signinEmail" value="${esc(s.ui.signinEmail)}" placeholder="you@example.com" autocomplete="email"><button type="submit" class="btn">Email a link</button></form>
          </div>`}
        ${ui.deal.field(s, "signin-key")}
      </div>`;
    },
  });

  VC.on("signin-done", (el) => {
    const s = VC.state;
    s.me.signedIn = true;
    Object.assign(s.ui, { signinStep: "choose", onboardStep: 1, onboardConnected: null });
    if (s.ui.prompt.trim()) { s.ui.newProject.prompt = s.ui.prompt; s.ui.prompt = ""; }
    VC.toast(`Signed in with ${el.dataset.how}`);
    VC.go("start");
  });
  VC.on("signin-email", () => {
    const s = VC.state;
    if (!/^\S+@\S+\.\S+$/.test(s.ui.signinEmail.trim())) { VC.toast("Type your email first"); return; }
    s.ui.signinStep = "sent";
  });
  VC.on("signin-out", () => { VC.state.me.signedIn = false; VC.toast("Signed out"); });

  const legend = (s) => `<div class="row small quiet"><span class="mark connect-off" aria-hidden="true">${esc(s.vendors.codex.short)}</span><span>Needs the vendor's approval</span></div>`;

  const ways = (s) => `<div class="start-ways" role="group" aria-label="How your agent thinks">${s.ways.map((w) => {
      const adds = w.id === "key" ? [["0%", "your key"], [ui.deal.pct(ui.deal.terms(s).rate), "ours"]] : [[w.adds, ""]];
      return `<button type="button" class="card pick" data-act="start-way" data-id="${w.id}" aria-pressed="${w.id === s.ui.connectWhere}">
        <span class="row">${ui.icon(w.icon, 20)}<strong>${w.name}</strong></span>
        <span class="row between top"><span class="stack tight"><span class="tiny quiet">Billed</span><span>${w.billed}</span></span>
          <span class="stack tight start-adds"><span class="tiny quiet">VibeCloud adds</span><span class="row top end">${adds.map(([n, of]) => `<span class="stack tight"><span class="big">${n}</span>${of ? `<span class="tiny quiet">${of}</span>` : ""}</span>`).join("")}</span></span></span>
        ${w.id !== "key" && w.note ? `<span class="small quiet">${w.note}</span>` : ""}
        <span class="row tight push" role="img" aria-label="${Object.entries(s.vendors).map(([id, v]) => `${v.name}: ${w.open.includes(id) ? "allowed" : "needs the vendor's approval"}`).join(", ")}">${Object.keys(s.vendors).map((id) => ui.mark(id, w.open.includes(id) ? "" : "connect-off")).join("")}</span>
      </button>`;
    }).join("")}</div>
    ${legend(s)}`;

  const connect = (s) => {
    const id = s.ui.connectAgent;
    const v = s.vendors[id];
    const way = s.ui.connectWhere;
    const done = s.ui.onboardConnected;
    const status = (text, label, where) => (done
      ? `<div class="row">${ui.dot("ok", "connected")}<strong>${esc(done)}</strong></div>`
      : `<div class="row between wrap"><span class="row">${ui.dot("run", "waiting")}<span>${text}</span></span>${ui.btn(label, "start-connected", { kind: "primary", data: { where } })}</div>`);
    const body = way === "local" ? `${ui.cmd(s.connect.installs[id].cmd)}
        <div class="row between wrap base"><span class="quiet">${s.connect.link}</span><span class="row"><span class="big">${s.connect.code}</span><button type="button" class="btn ghost icon sm" data-act="copy" data-text="${s.connect.code}" aria-label="Copy the code">${ui.icon("copy", 14)}</button></span></div>
        ${status("Waiting for the code", "Enter the code", "local")}`
      : way === "box" ? `<div class="row">${ui.icon("cloud", 20)}<div class="stack tight grow"><strong class="mono">box-mara</strong><span class="small quiet">4 vCPU, 8 GB, yours alone</span></div><span>${ui.money(ui.deal.pays(s, "Container, 4 vCPU and 8 GB"), { precise: true })}<span class="small quiet"> / hour awake</span></span></div>
        ${status(`Waiting for ${esc(v.name)}`, `Sign in to ${v.name}`, "box")}`
      : done ? status()
      : `<form class="row" data-submit="start-key"><label class="sr" for="start-key">${esc(v.name)} API key</label><input class="input mono" type="password" id="start-key" data-model="ui.startKey" value="${esc(s.ui.startKey)}" placeholder="${esc(v.name)} API key" autocomplete="off"><button type="submit" class="btn primary">Save key</button></form>
        <div class="row wrap"><span class="small quiet">or</span>${ui.btn(`Use ours at list price + ${ui.deal.pct(ui.deal.terms(s).rate)}`, "start-connected", { data: { where: "metered" } })}</div>`;
    return `${ui.agentPicker(s, "start-agent", way)}${s.ways.find((w) => w.id === way).open.length < Object.keys(s.vendors).length ? legend(s) : ""}<div class="card stack">${body}</div>`;
  };

  const project = (s) => {
    const a = VC.account(s.failover.order[0]);
    return `<form class="composer" data-submit="create-project"><label class="sr" for="start-prompt">What are you building?</label>
      <textarea id="start-prompt" data-model="ui.newProject.prompt" placeholder="A booking page for my yoga studio with class passes">${esc(s.ui.newProject.prompt)}</textarea>
      <div class="row between wrap"><div class="row wrap">${ui.seg("ui.buildMode", [["plan", "Plan"], ["build", "Build"]], { label: "Mode" })}<span class="row tight small">${ui.mark(a.vendor)}<span class="clip">${esc(a.label)}</span></span></div><button type="submit" class="btn primary right">${ui.icon("arrow")}<span>Create</span></button></div>
    </form>`;
  };

  VC.screen("start", {
    shell: "public", title: "Start",
    render: (s) => {
      const step = s.ui.onboardStep;
      const v = s.vendors[s.ui.connectAgent];
      return `<div class="page start-page">
        <ol class="steps start-steps" aria-label="Setup">${STEPS.map((label, i) => `<li class="step ${i + 1 < step ? "ok" : i + 1 === step ? "run" : ""}"><button type="button" data-act="set" data-path="ui.onboardStep" data-value="${i + 1}"${i + 1 === step ? ' aria-current="step"' : ""}${i + 1 > step ? " disabled" : ""}><span class="num">${i + 1}</span><span>${label}</span></button></li>`).join("")}</ol>
        <h1>${["How should your agent think?", `Connect ${esc(v.name)}`, "What are you building?"][step - 1]}</h1>
        ${step === 1 ? ways(s) : step === 2 ? connect(s) : project(s)}
        ${step < 3 ? `<div class="row">${step > 1 ? ui.btn("Back", "set", { kind: "ghost", icon: "back", data: { path: "ui.onboardStep", value: step - 1 } }) : ""}<span class="right">${ui.btn("Continue", "set", { kind: "primary", icon: "arrow", disabled: step === 2 && !s.ui.onboardConnected, data: { path: "ui.onboardStep", value: step + 1 } })}</span></div>` : ""}
      </div>`;
    },
  });

  VC.on("start-way", (el) => {
    const s = VC.state;
    s.ui.connectWhere = el.dataset.id;
    s.ui.onboardConnected = null;
    if (!open(s, el.dataset.id, s.ui.connectAgent)) s.ui.connectAgent = s.ways.find((w) => w.id === el.dataset.id).open[0];
  });
  VC.on("start-agent", (el) => { VC.state.ui.connectAgent = el.dataset.id; VC.state.ui.onboardConnected = null; });
  const connected = (s, where) => {
    const vendor = s.ui.connectAgent;
    const made = MADE[where](s.vendors[vendor], s.me.name.split(" ")[0], s.bridges[0].name);
    const a = s.accounts.find((x) => x.vendor === vendor && x.where === where)
      || s.accounts[s.accounts.push({ id: `a${Math.max(...s.accounts.map((x) => Number(x.id.slice(1)))) + 1}`, vendor, where, threads: 0, ...made.account }) - 1];
    s.failover.order = [a.id, ...s.failover.order.filter((x) => x !== a.id)];
    s.ui.onboardConnected = made.says;
    VC.toast(made.says);
  };
  VC.on("start-connected", (el) => connected(VC.state, el.dataset.where));
  VC.on("start-key", () => {
    const s = VC.state;
    if (!s.ui.startKey.trim()) { VC.toast("Paste the key first"); return; }
    s.ui.startKey = "";
    connected(s, "key");
  });
})();
