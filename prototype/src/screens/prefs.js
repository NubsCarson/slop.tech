(() => {
  const { ui, esc } = VC;
  VC.css(`
.prefs-day { position: relative; height: 0.75rem; border-radius: 1rem; background: var(--muted); overflow: hidden; }
.prefs-day > i { position: absolute; top: 0; bottom: 0; background: var(--foreground); }
.prefs-day.off > i { background: var(--input); }
.prefs-hours { display: flex; justify-content: space-between; }
.prefs-qr { width: 9.5rem; height: 9.5rem; flex: none; color: var(--foreground); }
.prefs-code { font: 500 1.75rem/1.1 var(--mono); letter-spacing: 0.08em; }
.prefs-lock { align-items: center; padding: 1.25rem 0 0.5rem; }
.prefs-sub { padding-left: 2.75rem; }
.prefs-tiles { display: grid; grid-template-columns: repeat(auto-fit, minmax(6.5rem, 1fr)); gap: 0.5rem; }
@media (max-width: 40rem) { .prefs-tiles:has(> :nth-child(4)) { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
`);

  Object.assign(VC_SEED.ui, { prefsPhone: "day", spendDraft: String(VC_SEED.prefs.approve.spendCents / 100), passkeyName: "", deleteDraft: "" });
  Object.assign(VC_SEED.prefs, {
    pairCode: "K7M-4QD",
    urgent: { down: true, cap: true, approval: true, question: false, done: false },
    exporting: false,
    sessions: [
      { id: "s1", device: "MacBook Pro", app: "Chrome", icon: "desktop", lastMin: 0, here: true },
      { id: "s2", device: "iPhone", app: "VibeCloud", icon: "phone", lastMin: 38 },
      { id: "s3", device: "Studio Mac mini", app: "agy", icon: "desktop", lastMin: 2 },
      { id: "s4", device: "iPad", app: "Safari", icon: "phone", lastMin: 5200 },
    ],
  });

  const HOURS = Array.from({ length: 24 }, (_, h) => `${String(h).padStart(2, "0")}:00`);
  const CHANNEL_ICON = { push: "phone", telegram: "send", email: "doc" };
  const URGENT = [["down", "Production is down"], ["cap", "A cap is reached"], ["approval", "An approval is waiting"], ["question", "A question is waiting"], ["done", "A thread finished"]];
  const ACTIONS = [
    { id: "production", label: "Production deploys", icon: "ship" },
    { id: "stores", label: "Store submissions", icon: "phone" },
    { id: "desktop", label: "Desktop releases", icon: "desktop" },
    { id: "deletes", label: "Deletions", icon: "trash" },
    { id: "restores", label: "Database restores", icon: "db" },
    { id: "secrets", label: "Secret changes", icon: "key" },
  ];
  const SAMPLES = [
    { kind: "approval", via: ["push", "telegram", "email"], project: "Harbor Booking", title: "Deploy the daily report to production?" },
    { kind: "question", via: ["telegram", "push", "email"], project: "Harbor Booking", title: "Refund the deposit in full up to 48 hours, or prorate?" },
    { kind: "done", via: ["push", "telegram", "email"], project: "Harbor Booking", title: "Harbormaster daily report is ready for review" },
  ];
  const NEXT_PHONES = ["Pixel 9", "iPad", "Galaxy S25"];

  const linked = (s, c) => (c.id === "push" ? s.prefs.phones.length > 0 : c.id === "telegram" ? !!s.prefs.telegram : true);
  const channel = (s, id) => s.prefs.channels.find((c) => c.id === id);
  const soleOwner = (s) => { const owners = s.team.filter((m) => m.role === "Owner" && !m.pending); return owners.length === 1 && owners[0].email === s.me.email; };

  const qr = (text) => {
    const n = 21;
    let seed = [...text].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
    const next = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32; };
    const corners = [[0, 0], [n - 7, 0], [0, n - 7]];
    const inCorner = (x, y) => corners.some(([cx, cy]) => x >= cx - 1 && x <= cx + 7 && y >= cy - 1 && y <= cy + 7);
    let cells = "";
    for (let y = 0; y < n; y += 1) for (let x = 0; x < n; x += 1) if (next() < 0.48 && !inCorner(x, y)) cells += `M${x} ${y}h1v1h-1z`;
    const finders = corners.map(([x, y]) => `M${x} ${y}h7v7h-7zM${x + 1} ${y + 1}v5h5v-5zM${x + 2} ${y + 2}h3v3h-3z`).join("");
    return `<svg class="prefs-qr" viewBox="-1 -1 ${n + 2} ${n + 2}" role="img" aria-label="Pairing code ${esc(text)} as a square code to scan"><path fill="currentColor" fill-rule="evenodd" d="${finders}${cells}"/></svg>`;
  };

  const dayStrip = (q) => {
    const from = Number(q.from.slice(0, 2));
    const to = Number(q.to.slice(0, 2));
    const spans = from === to ? [] : from < to ? [[from, to]] : [[from, 24], [0, to]];
    return `<div class="stack tight"><div class="prefs-day${q.on ? "" : " off"}" role="img" aria-label="Quiet from ${esc(q.from)} to ${esc(q.to)}${q.on ? "" : ", turned off"}">${spans.map(([a, b]) => `<i style="left:${(a / 24) * 100}%;width:${((b - a) / 24) * 100}%"></i>`).join("")}</div>
      <div class="prefs-hours num tiny quiet" aria-hidden="true"><span>00</span><span>06</span><span>12</span><span>18</span><span>24</span></div></div>`;
  };

  const hourSelect = (id, path, value, label) => `<label><span class="sr">${label}</span><select class="select num" id="${id}" data-model="${path}" data-model-live style="width:auto">${HOURS.map((h) => `<option${h === value ? " selected" : ""}>${h}</option>`).join("")}</select></label>`;

  const phone = (s) => {
    const quiet = s.ui.prefsPhone === "quiet" && s.prefs.quiet.on;
    const sent = [];
    let held = 0;
    SAMPLES.forEach((n) => {
      const via = n.via.find((id) => { const c = channel(s, id); return c.on && linked(s, c); });
      if (!via) return;
      if (quiet && !s.prefs.urgent[n.kind]) held += 1;
      else sent.push({ ...n, via });
    });
    const body = sent.map((n) => `<div class="card stack tight" style="padding:0.625rem">
        <div class="row tiny quiet">${ui.icon(n.via === "push" ? "cloud" : CHANNEL_ICON[n.via], 12)}<span>${n.via === "push" ? "VibeCloud" : n.via === "telegram" ? "Telegram" : "Email"}</span><span class="right clip">${esc(n.project)}</span></div>
        <strong class="small">${esc(n.title)}</strong>
        ${n.kind === "approval" ? `<div class="row tight tiny">${ui.icon("shield", 12)}<span>Open, then Face ID</span></div>` : ""}
        ${n.kind === "question" ? `<div class="row tight tiny quiet">${ui.icon("chat", 12)}<span>Reply</span></div>` : ""}
      </div>`).join("");
    return `<div class="stack">
      <div class="row" style="justify-content:center">${ui.seg("ui.prefsPhone", [["day", "Day", "sun"], ["quiet", "Quiet hours", "pause"]], { label: "Preview the phone" })}</div>
      <div class="phone" aria-label="What reaches your phone"><div class="phone-body" style="padding:0.75rem;gap:0.5rem">
        <div class="stack tight prefs-lock"><span class="huge">${quiet ? `${s.prefs.quiet.from.slice(0, 2)}:10` : "9:41"}</span></div>
        ${body || `<div class="well row small">${ui.dot("off", "nothing sent")}<span>Nothing is sent</span></div>`}
        ${held ? `<div class="well row small" style="margin-top:auto">${ui.icon("pause", 14)}<span class="num">${held}</span><span>held until ${esc(s.prefs.quiet.to)}</span></div>` : ""}
      </div></div></div>`;
  };

  const notify = (s) => {
    const q = s.prefs.quiet;
    return `<div class="split">
      <div class="stack" style="gap:1rem">
        <section class="card flush list" aria-label="Channels">${s.prefs.channels.map((c, i) => {
          const ok = linked(s, c);
          const detail = c.id === "push" ? "" : c.id === "telegram" ? s.prefs.telegram || "Not connected" : s.me.email;
          const pair = c.id === "push" ? ui.btn("Pair a phone", "open-dialog", { size: "sm", icon: "plus", data: { name: "pair-phone" } })
            : c.id === "telegram" ? (ok ? ui.btn("Disconnect", "disconnect-telegram", { size: "sm" }) : ui.btn("Connect", "open-dialog", { size: "sm", icon: "link", data: { name: "connect-telegram" } })) : "";
          const phones = c.id === "push" ? s.prefs.phones.map((p, n) => `<div class="row prefs-sub small">${ui.dot("ok", "paired")}<span class="grow clip">${esc(p.name)}</span><span class="num quiet">${p.pairedDays ? `${p.pairedDays}d` : "now"}</span>${ui.btn("", "unpair-phone", { kind: "ghost icon sm", icon: "x", label: `Unpair ${p.name}`, data: { i: n } })}</div>`).join("") : "";
          return `<div class="row wrap">${ui.icon(CHANNEL_ICON[c.id] || "bell")}<div class="stack tight grow"><strong>${esc(c.id === "push" ? "Push" : c.name)}</strong>${detail ? `<span class="small quiet clip">${esc(detail)}</span>` : ""}</div>${pair}
            <input type="checkbox" class="switch" data-model="prefs.channels.${i}.on" aria-label="Send to ${esc(c.name)}"${c.on && ok ? " checked" : ""}${ok ? "" : " disabled"}></div>${phones}`;
        }).join("")}</section>
        <section class="card stack" aria-label="Quiet hours">
          <div class="row wrap"><label class="row grow"><input type="checkbox" class="switch" data-model="prefs.quiet.on"${q.on ? " checked" : ""}><strong>Quiet hours</strong></label>
            ${hourSelect("prefs-quiet-from", "prefs.quiet.from", q.from, "Quiet from")}${ui.icon("arrow", 14)}${hourSelect("prefs-quiet-to", "prefs.quiet.to", q.to, "Quiet until")}</div>
          ${dayStrip(q)}
          <div class="stack tight"><span class="small quiet">Still sent</span>
            ${URGENT.map(([id, label]) => `<label class="row"><span class="grow">${label}</span><input type="checkbox" class="switch" data-model="prefs.urgent.${id}"${s.prefs.urgent[id] ? " checked" : ""}></label>`).join("")}</div>
        </section>
      </div>
      ${phone(s)}
    </div>`;
  };

  const approve = (s) => {
    const a = s.prefs.approve;
    const choice = (x) => a[x.id] === "always" ? `<span class="row tight quiet">${ui.icon("key", 14)}Always asks</span>` : `<div class="seg" role="group" aria-label="${esc(x.label)}">
        <button type="button" data-act="set" data-path="prefs.approve.${x.id}" data-value="ask" aria-pressed="${a[x.id] === "ask"}">${ui.icon("key", 14)}Ask</button>
        <button type="button" data-act="set" data-path="prefs.approve.${x.id}" data-value="auto" aria-pressed="${a[x.id] === "auto"}">Go ahead</button></div>`;
    return `<div class="stack" style="gap:1rem">
      <section class="card" aria-label="How an approval goes"><div class="steps" role="img" aria-label="The agent asks, your phone gets it, you confirm with a passkey, and it runs once. An approval lasts 24 hours.">
        <div class="step run">${ui.icon("agents")}<strong>Agent asks</strong></div>
        <div class="step wait">${ui.icon("bell")}<strong>Your phone</strong><span class="num small quiet">24 hours</span></div>
        <div class="step wait">${ui.icon("key")}<strong>Passkey</strong></div>
        <div class="step ok">${ui.icon("check")}<strong>Runs</strong><span class="num small quiet">once</span></div>
      </div></section>
      <section class="card flush list" aria-label="What needs approval">
        ${ACTIONS.map((x) => `<div class="row wrap">${ui.icon(x.icon)}<span class="grow">${esc(x.label)}</span>${choice(x)}</div>`).join("")}
        <form class="row wrap" data-submit="save-spend">${ui.icon("meter")}<label class="grow" for="prefs-spend">Spend above</label>
          <span class="quiet">$</span><input class="input num" id="prefs-spend" style="width:5rem" inputmode="decimal" data-model="ui.spendDraft" value="${esc(s.ui.spendDraft)}">
          <button type="submit" class="btn sm">Set</button></form>
      </section>
    </div>`;
  };

  const security = (s) => `<div class="split even">
      <section class="card flush" aria-label="Passkeys"><div class="list">
        ${s.prefs.passkeys.map((p, i) => `<div>${ui.icon("key")}<strong class="grow clip">${esc(p.name)}</strong><span class="num small quiet">${p.addedDays ? `${p.addedDays}d` : "now"}</span>${ui.btn("", "ask-remove-passkey", { kind: "ghost icon", icon: "trash", label: `Remove ${p.name}`, data: { i } })}</div>`).join("")}
        <div>${ui.btn("Add a passkey", "open-passkey", { icon: "plus" })}</div>
      </div></section>
      <section class="card flush" aria-label="Signed-in sessions"><div class="list">
        ${s.prefs.sessions.map((x) => `<div>${ui.icon(x.icon)}<div class="stack tight grow"><strong class="clip">${esc(x.device)}</strong><span class="small quiet clip">${esc(x.app)}</span></div>
          ${x.here ? ui.dot("ok", "this session") : `<span class="num small quiet">${ui.ago(x.lastMin)}</span>`}${ui.btn("Sign out", "sign-out", { size: "sm", data: { id: x.id } })}</div>`).join("")}
        ${s.prefs.sessions.length > 1 ? `<div>${ui.btn("Sign out everywhere else", "sign-out-others", {})}</div>` : ""}
      </div></section>
    </div>`;

  const data = (s) => {
    const tile = (n, icon, label) => `<div class="well stack tight">${ui.icon(icon)}<span class="big">${n}</span><span class="small quiet">${label}</span></div>`;
    const sum = (count) => s.projects.reduce((n, p) => n + count(VC.records(p.id)), 0);
    return `<div class="grid two">
      <section class="card stack" aria-label="Export">
        <div class="prefs-tiles">${tile(s.projects.length, "branch", "repositories")}${tile(sum((r) => r.specs.length), "spec", "specs")}${tile(sum((r) => r.design.versions.length), "design", "prototypes")}${tile(s.billing.invoices.length, "receipt", "invoices")}</div>
        <div class="row between wrap">${s.prefs.exporting ? `<span class="row small">${ui.dot("run", "preparing")}<span class="clip">${esc(s.me.email)}</span></span>` : "<span></span>"}${ui.btn("Export everything", "export-all", { icon: "send", disabled: s.prefs.exporting })}</div>
      </section>
      <section class="card stack" aria-label="Delete my account">
        <div class="prefs-tiles">${tile(s.prefs.passkeys.length, "key", "passkeys")}${tile(s.prefs.sessions.length, "desktop", "sessions")}${tile(s.accounts.filter((a) => a.where === "local" || a.where === "box").length, "agents", "agent logins")}</div>
        <div class="row between"><span></span>${ui.btn("Delete my account", "open-delete", { kind: "danger", icon: "trash" })}</div>
      </section>
    </div>`;
  };

  VC.screen("prefs", {
    shell: "app", title: "Preferences",
    render: (s) => `<div class="page">
        <div>${ui.seg("ui.prefsTab", [["notify", "Notify", "bell"], ["approve", "Approve", "shield"], ["security", "Security", "key"], ["data", "Data", "db"]], { label: "Preferences" })}</div>
        ${({ notify, approve, security, data }[s.ui.prefsTab] || notify)(s)}
      </div>`,
  });

  VC.dialog("pair-phone", {
    title: "Pair a phone",
    render: (s) => `<div class="row loose wrap" style="justify-content:center">${qr(s.prefs.pairCode)}
        <div class="stack grow" style="flex-basis:12rem"><span class="prefs-code">${esc(s.prefs.pairCode)}</span>${ui.cmd("vibecloud.example/pair")}
          <button type="button" class="btn primary" data-act="pair-phone">${ui.icon("phone")}<span>Scan from ${esc(NEXT_PHONES[(s.prefs.phones.length + 2) % 3])}</span></button></div>
      </div>`,
  });
  VC.on("pair-phone", () => {
    const s = VC.state;
    const name = NEXT_PHONES[(s.prefs.phones.length + 2) % 3];
    s.prefs.phones.push({ name, pairedDays: 0 });
    channel(s, "push").on = true;
    s.ui.dialog = null;
    VC.toast(`${name} paired. Push is on`);
  });
  VC.on("unpair-phone", (el) => {
    const s = VC.state;
    const [gone] = s.prefs.phones.splice(Number(el.dataset.i), 1);
    if (!s.prefs.phones.length) channel(s, "push").on = false;
    VC.toast(`${gone.name} unpaired`);
  });

  VC.dialog("connect-telegram", {
    title: "Connect Telegram",
    render: () => `<div class="stack"><div class="row">${ui.icon("send")}<strong>@VibeCloudBot</strong></div>${ui.cmd("/start 4821-KQ")}
        <button type="button" class="btn primary" data-act="connect-telegram">${ui.icon("send")}<span>Send it from Telegram</span></button></div>`,
  });
  VC.on("connect-telegram", () => {
    const s = VC.state;
    s.prefs.telegram = `@${s.me.name.toLowerCase().replace(/\s+/g, "_")}`;
    channel(s, "telegram").on = true;
    s.ui.dialog = null;
    VC.toast(`Telegram connected as ${s.prefs.telegram}`);
  });
  VC.on("disconnect-telegram", () => {
    const s = VC.state;
    s.prefs.telegram = null;
    channel(s, "telegram").on = false;
    VC.toast("Telegram disconnected");
  });

  VC.on("save-spend", () => {
    const s = VC.state;
    const amount = Math.round(parseFloat(s.ui.spendDraft) * 100);
    if (!(amount >= 0)) { VC.toast("Enter an amount in dollars"); return; }
    s.prefs.approve.spendCents = amount;
    s.ui.spendDraft = String(amount / 100);
    VC.toast(`Spend above ${ui.usd(amount)} asks first`);
  });

  VC.on("open-passkey", () => { VC.state.ui.passkeyName = ""; VC.state.ui.dialog = "add-passkey"; });
  VC.dialog("add-passkey", {
    title: "Add a passkey",
    render: (s) => `<form class="stack" data-submit="add-passkey">
        <label class="field"><span>Name</span><input class="input" id="prefs-passkey-name" data-model="ui.passkeyName" value="${esc(s.ui.passkeyName)}" placeholder="Chrome on MacBook Pro"></label>
        ${ui.btn("Create with Touch ID", "add-passkey", { kind: "primary", size: "lg", icon: "key" })}
      </form>`,
  });
  VC.on("add-passkey", () => {
    const s = VC.state;
    const name = s.ui.passkeyName.trim() || "Chrome on MacBook Pro";
    s.prefs.passkeys.push({ name, addedDays: 0 });
    s.ui.dialog = null;
    VC.toast(`Passkey added: ${name}`);
  });
  VC.on("ask-remove-passkey", (el) => {
    const s = VC.state;
    if (s.prefs.passkeys.length === 1) { VC.toast("Keep one passkey. Add another before removing this one"); return; }
    s.ui.dialog = "remove-passkey";
    s.ui.dialogArg = el.dataset.i;
  });
  VC.dialog("remove-passkey", {
    title: "Remove passkey",
    render: (s) => {
      const p = s.prefs.passkeys[Number(s.ui.dialogArg)];
      return `<div class="stack"><div class="row">${ui.icon("key")}<strong class="grow clip">${esc(p.name)}</strong><span class="num small quiet">${p.addedDays}d</span></div>
        <div class="row end">${ui.btn("Cancel", "close-dialog")}${ui.btn("Remove", "remove-passkey", { kind: "danger", icon: "trash", data: { i: s.ui.dialogArg } })}</div></div>`;
    },
  });
  VC.on("remove-passkey", (el) => {
    const s = VC.state;
    const [gone] = s.prefs.passkeys.splice(Number(el.dataset.i), 1);
    s.ui.dialog = null;
    VC.toast(`Removed ${gone.name}`);
  });

  const signedOut = (s) => { s.me.signedIn = false; s.ui.signinMode = "in"; VC.go("signin"); };
  VC.on("sign-out", (el) => {
    const s = VC.state;
    const x = s.prefs.sessions.find((y) => y.id === el.dataset.id);
    if (x.here) { VC.toast("Signed out"); signedOut(s); return; }
    s.prefs.sessions = s.prefs.sessions.filter((y) => y !== x);
    VC.toast(`Signed out ${x.app} on ${x.device}`);
  });
  VC.on("sign-out-others", () => {
    const s = VC.state;
    const n = s.prefs.sessions.length - 1;
    s.prefs.sessions = s.prefs.sessions.filter((x) => x.here);
    VC.toast(`Signed out ${n} other session${n === 1 ? "" : "s"}`);
  });

  VC.on("export-all", () => {
    const s = VC.state;
    s.prefs.exporting = true;
    VC.toast(`Export started. A link will arrive at ${s.me.email}`);
  });

  VC.on("open-delete", () => { VC.state.ui.deleteDraft = ""; VC.state.ui.dialog = "delete-account"; });
  VC.dialog("delete-account", {
    title: "Delete my account",
    render: (s) => {
      if (soleOwner(s)) {
        return `<div class="stack"><div class="row">${ui.dot("fail", "blocked")}<span>${esc(s.org.name)} needs another owner first</span></div>
          <div class="row end">${ui.btn("Open Team", null, { go: "team", icon: "team" })}</div></div>`;
      }
      return `<form class="stack" data-submit="delete-account">
        <label class="field"><span>Type ${esc(s.me.email)}</span><input class="input" id="prefs-delete" data-model="ui.deleteDraft" value="${esc(s.ui.deleteDraft)}" autocomplete="off" spellcheck="false"></label>
        <div class="row end">${ui.btn("Cancel", "close-dialog")}${ui.confirm("Delete account", "delete-account", { key: "deletes", icon: "trash", what: "Delete your account" })}</div>
      </form>`;
    },
  });
  VC.on("delete-account", (el) => {
    const s = VC.state;
    if (s.ui.deleteDraft.trim().toLowerCase() !== s.me.email) { VC.toast(`Type ${s.me.email} to delete the account`); return; }
    if (VC.ask("deletes", "delete-account", { confirmed: el.dataset.confirmed }, { title: "Delete your account", detail: s.me.email })) return;
    s.audit.unshift({ icon: "trash", what: `Deleted the account ${s.me.email}`, by: s.me.name, channel: "web", minutesAgo: 0 });
    s.team = s.team.filter((m) => m.email !== s.me.email);
    s.ui.dialog = null;
    VC.toast("Account deleted. Your passkeys, sessions and agent logins are gone");
    signedOut(s);
  });
})();
