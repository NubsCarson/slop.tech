(() => {
  const { ui, esc } = VC;
  Object.assign(VC_SEED.ui, { connectStage: 1, connectFor: "claude", connectMade: null });

  VC.css(`
.public-body > .page.connect { max-width: 40rem; gap: 2rem; padding-top: clamp(1rem, 5vw, 3rem); }
.connect-term { display: flex; flex-direction: column; gap: 0.375rem; padding: 1rem; max-height: none; white-space: normal; }
.connect-term > div { display: flex; align-items: center; gap: 0.5rem; min-width: 0; }
.connect-term > div > code { flex: 1; min-width: 0; overflow-x: auto; white-space: nowrap; scrollbar-width: none; }
.connect-term a { color: inherit; text-decoration: underline; text-decoration-color: var(--input); text-underline-offset: 2px; }
.connect-term a:hover { color: var(--brand); }
.connect-term .sign { color: var(--muted-foreground); flex: none; }
`);

  const said = (s) => s.connect.says[0];
  const named = () => "Yoga Studio";
  const slug = (s) => named(s).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const vendorOf = (s) => (s.ui.connect.connect || { vendor: "claude" }).vendor;

  const terminal = (s) => {
    const id = vendorOf(s);
    const v = s.vendors[id];
    const inst = s.connect.installs[id];
    const stage = s.ui.connectStage;
    const line = (html) => `<div>${html}</div>`;
    const ok = (html) => line(`${ui.dot("ok", "done")}<span class="clip">${html}</span>`);
    const lines = [
      line(`<span class="sign">${esc(inst.sign)}</span><code>${esc(inst.cmd)}</code><button type="button" class="btn ghost icon sm" data-act="copy" data-text="${esc(inst.cmd)}" aria-label="Copy command">${ui.icon("copy", 14)}</button>`),
      line(`<span>Open <span class="tone-brand">${esc(s.connect.link)}</span> and enter <strong class="nowrap">${esc(s.connect.code)}</strong></span>`),
    ];
    if (stage === 1) lines.push(line(`${ui.dot("run", "waiting")}<span class="quiet">Waiting for the code</span>`));
    if (stage >= 2) lines.push(ok(`Signed in as ${esc(s.me.email)}`));
    if (stage === 2) lines.push(line(`${ui.dot("run", "waiting")}<span class="quiet">${esc(v.harness)} is ready</span>`));
    if (stage === 3) {
      const fresh = VC_FRESH({ name: named(s), url: `${slug(s)}.vibecloud.example`, short: "" }, said(s), s.me.name);
      const [prd, story] = VC_MADE(fresh);
      const section = (fresh.prd.find((x) => x.stories.length) || fresh.prd[0]).id;
      const to = (where, html) => `<a href="#" data-act="connect-open" data-to="${where}">${html}</a>`;
      lines.push(line(`<span class="sign">&gt;</span><span class="clip">${esc(said(s))}</span>`),
        ok(to("chat", `${esc(named(s))} created`)),
        ok(to("prd", esc(prd))),
        ok(to(`prd/${section}`, esc(story.replace(/^First spec/, "First story")))),
        ok(`<a href="#" data-act="toast" data-text="Opens ${esc(slug(s))}.preview.vibecloud.example in a new tab">Preview ${esc(slug(s))}.preview.vibecloud.example ↗</a>`));
    }
    return `<div class="log connect-term" role="group" aria-label="${esc(v.harness)} terminal">${lines.join("")}</div>`;
  };

  VC.screen("connect", {
    shell: "public", title: "Use your agent",
    enter: (s, r) => {
      const vendor = r.params.agent;
      if (!vendor || !s.vendors[vendor]) return;
      s.ui.connect.connect = { vendor: "claude", way: "local", step: 1, box: 0, apiKey: "", limit: 25, bridge: null, ...(s.ui.connect.connect || {}), vendor };
    },
    render: (s) => {
      const row = ui.vendorRow(s, "connect");
      const id = vendorOf(s);
      if (s.ui.connectFor !== id) Object.assign(s.ui, { connectFor: id, connectStage: 1, connectMade: null });
      const inst = s.connect.installs[id];
      const stage = s.ui.connectStage;
      const primary = stage === 1 ? ui.btn("Confirm the code", null, { kind: "primary", go: `signin?code=${s.connect.code}&agent=${id}&back=connect` })
        : stage === 3 ? ui.btn(`Open ${named(s)}`, "connect-open", { kind: "primary", icon: "arrow", data: { to: "chat" } }) : "";
      return `<div class="page connect">
        <h1>Use your agent</h1>
        ${row}
        <div class="stack">${terminal(s)}${inst.or ? `<span class="small quiet">${esc(inst.or)}</span>` : ""}</div>
        ${primary ? `<div class="row">${primary}</div>` : ""}
      </div>`;
    },
  });

  const signedIn = () => {
    const s = VC.state;
    if (s.ui.connectStage !== 1) return;
    s.me.signedIn = true;
    s.ui.connectStage = 2;
    VC.toast("Signed in by device code");
  };
  VC.on("connected-connect", signedIn);
  VC.on("connect-next", () => {
    const s = VC.state;
    if (s.ui.connectStage === 1) signedIn();
    else if (s.ui.connectStage === 2) s.ui.connectStage = 3;
  });
  VC.on("connect-open", (el) => {
    const s = VC.state;
    const to = el.dataset.to || "chat";
    if (!s.ui.connectMade || !s.projects.some((p) => p.id === s.ui.connectMade)) {
      const before = new Set(s.projects.map((p) => p.id));
      s.ui.newProject = { name: named(s), prompt: said(s), start: "agent", from: "prompt", repo: null };
      VC.act("create-project");
      s.ui.connectMade = (s.projects.find((p) => !before.has(p.id)) || {}).id || null;
    } else s.ui.project = s.ui.connectMade;
    if (to !== "chat" || location.hash !== "#chat") VC.go(to);
  });
})();
