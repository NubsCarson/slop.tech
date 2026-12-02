(() => {
  const { ui, esc } = VC;
  const STEPS = ["Agent", "Connect", "Project"];
  const MADE = [["Repository", "branch"], ["Cache", "cache"], ["Container", "box"], ["Preview", "eye"]];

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
.start-made { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 0.5rem; padding-top: 0.75rem; }
.start-made > span { display: flex; flex-direction: column; align-items: center; gap: 0.375rem; color: var(--muted-foreground); font-size: 0.8125rem; }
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
    if (s.ui.prompt.trim()) s.ui.newProject.prompt = s.ui.prompt;
    VC.toast(`Signed in with ${el.dataset.how}`);
    VC.go("start");
  });
  VC.on("signin-email", () => {
    const s = VC.state;
    if (!/^\S+@\S+\.\S+$/.test(s.ui.signinEmail.trim())) { VC.toast("Type your email first"); return; }
    s.ui.signinStep = "sent";
  });
  VC.on("signin-out", () => { VC.state.me.signedIn = false; VC.toast("Signed out"); });

  const ways = (s) => `<div class="start-ways" role="group" aria-label="How your agent thinks">${s.ways.map((w) => `<button type="button" class="card pick" data-act="start-way" data-id="${w.id}" aria-pressed="${w.id === s.ui.connectWhere}">
        <span class="row">${ui.icon(w.icon, 20)}<strong>${w.name}</strong></span>
        <span class="row between top"><span class="stack tight"><span class="tiny quiet">Billed</span><span>${w.billed}</span></span>
          <span class="stack tight" style="text-align:right;flex:none"><span class="tiny quiet">VibeCloud adds</span><span class="big">${w.adds}</span></span></span>
        ${w.note ? `<span class="small quiet">${w.note}</span>` : ""}
        <span class="row tight" style="margin-top:auto" role="img" aria-label="${Object.entries(s.vendors).map(([id, v]) => `${v.name}: ${w.open.includes(id) ? "allowed" : "needs the vendor's approval"}`).join(", ")}">${Object.keys(s.vendors).map((id) => ui.mark(id, w.open.includes(id) ? "" : "connect-off")).join("")}</span>
      </button>`).join("")}</div>
    ${legend}`;
  const legend = `<div class="row small quiet"><span class="mark connect-off" aria-hidden="true"></span><span>Needs the vendor's approval</span></div>`;

  const connect = (s) => {
    const id = s.ui.connectAgent;
    const v = s.vendors[id];
    const way = s.ui.connectWhere;
    const done = s.ui.onboardConnected;
    const waiting = (text, button) => `<div class="row between wrap">${done ? `<span class="row">${ui.dot("ok", "connected")}<strong>${esc(done)}</strong></span>` : `<span class="row">${ui.dot("run", "waiting")}<span>${text}</span></span>${button}`}</div>`;
    const body = way === "local" ? `${ui.cmd(s.connect.installs[id].cmd)}
        <div class="row between wrap" style="align-items:baseline"><span class="quiet">${s.connect.link}</span><span class="row"><span class="big">${s.connect.code}</span><button type="button" class="btn ghost icon sm" data-act="copy" data-text="${s.connect.code}" aria-label="Copy the code">${ui.icon("copy", 14)}</button></span></div>
        ${waiting("Waiting for your agent", ui.btn("Simulate the agent connecting", "start-connected", { kind: "primary", data: { text: `${v.harness} connected from MacBook Pro` } }))}`
      : way === "box" ? `<div class="row">${ui.icon("cloud", 20)}<div class="stack tight grow"><strong class="mono">box-mara</strong><span class="small quiet">4 vCPU, 8 GB, yours alone</span></div><span>${ui.money(4.32)}<span class="small quiet"> / hour awake</span></span></div>
        ${waiting(`Waiting for you to sign in to ${esc(v.name)} there`, ui.btn(`Simulate signing in to ${v.name}`, "start-connected", { kind: "primary", data: { text: `${v.harness} signed in, in your box` } }))}`
      : done ? waiting()
      : `<form class="row" data-submit="start-connected" data-text="${esc(v.name)} key saved for your containers"><label class="sr" for="start-key">${esc(v.name)} API key</label><input class="input mono" type="password" id="start-key" placeholder="${esc(v.name)} API key" autocomplete="off"><button type="submit" class="btn primary">Save key</button></form>
        <div class="row wrap"><span class="small quiet">or</span>${ui.btn(`Use ours at list price + ${s.billing.markup * 100}%`, "start-connected", { data: { text: `${v.name} metered through VibeCloud` } })}</div>`;
    return `${ui.agentPicker(s, "start-agent", way)}${s.ways.find((w) => w.id === way).open.length < Object.keys(s.vendors).length ? legend : ""}<div class="card stack">${body}</div>`;
  };

  const project = (s) => `<form class="stack" data-submit="create-project">
      <div class="composer"><label class="sr" for="start-prompt">What are you building?</label>
        <textarea id="start-prompt" data-model="ui.newProject.prompt" placeholder="A booking page for my yoga studio with class passes">${esc(s.ui.newProject.prompt)}</textarea>
        <div class="row between wrap"><div class="row wrap">${ui.seg("ui.buildMode", [["plan", "Plan"], ["build", "Build"]], { label: "Mode" })}<span class="row tight small">${ui.mark(s.ui.connectAgent)}<span>${esc(s.vendors[s.ui.connectAgent].name)}, ${s.ways.find((w) => w.id === s.ui.connectWhere).name.toLowerCase()}</span></span></div><button type="submit" class="btn primary right">${ui.icon("arrow")}<span>Create</span></button></div></div>
      <div class="start-made" role="img" aria-label="A repository, a cache, a container and a preview are made for you">${MADE.map(([label, icon]) => `<span>${ui.icon(icon, 20)}<span>${label}</span></span>`).join("")}</div>
    </form>`;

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
  VC.on("start-connected", (el) => { VC.state.ui.onboardConnected = el.dataset.text; VC.toast(el.dataset.text); });
})();
