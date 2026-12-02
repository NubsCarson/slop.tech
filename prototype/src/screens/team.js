(() => {
  const { ui, esc } = VC;
  VC.css(`
.team-who { flex: 1 1 11rem; }
.team-grid th, .team-grid td { text-align: center; padding-inline: 0.5rem; }
.team-grid th:first-child, .team-grid td:first-child { text-align: left; padding-left: 1rem; }
.team-grid td svg { margin-inline: auto; }
.team-grid .team-mine { background: var(--accent); }
.team-ends { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 0.5rem; }
.team-record > div { flex-wrap: wrap; }
.team-record .what { flex: 1 1 14rem; min-width: 0; }
`);

  VC_SEED.ui.invite = { email: "", role: "Developer" };
  VC_SEED.memberEnds = {
    "mara@tidewater.example": { sessions: 3, containers: 5, boxes: 1 },
    "jonas@tidewater.example": { sessions: 2, containers: 1, boxes: 1 },
    "priya@tidewater.example": { sessions: 1, containers: 0, boxes: 0 },
    "ana@tidewater.example": { sessions: 1, containers: 0, boxes: 0 },
  };
  VC_SEED.permissions = [
    ["Comment on prototypes", ["Owner", "Admin", "Developer", "Billing", "Reviewer"]],
    ["Build and preview", ["Owner", "Admin", "Developer"]],
    ["Request production", ["Owner", "Admin", "Developer"]],
    ["Approve production", ["Owner", "Admin"]],
    ["Secrets and domains", ["Owner", "Admin"]],
    ["Members", ["Owner", "Admin"]],
    ["Usage, cards, invoices, caps", ["Owner", "Billing"]],
    ["Delete the organization", ["Owner"]],
    ["Needs an account", ["Owner", "Admin", "Developer", "Billing"]],
  ];

  /* Deploys come from Ship; everything else lands in s.audit where it happens. */
  const CHANNELS = { web: ["globe", "Browser"], phone: ["phone", "Phone"], telegram: ["send", "Telegram"], agent: ["agents", "Agent"], staff: ["shield", "Staff"] };
  const RECORDERS = ["Owner", "Admin"];
  const record = (s) => [...s.audit, ...s.deploys.map((d) => ({ icon: "ship", what: `Deployed ${d.v}, ${d.what}`, by: d.by, channel: "web", minutesAgo: d.minutesAgo }))].sort((a, b) => a.minutesAgo - b.minutesAgo);
  const note = (s, icon, what) => s.audit.unshift({ icon, what, by: s.me.name, channel: "web", minutesAgo: 0 });

  const BUILDERS = ["Owner", "Admin", "Developer"];
  const seatCents = (s) => VC.applyKey(s.billing.key, { plan: s.billing.planCents, provider: 0, markup: 0 }).plan;
  const memberRoles = (s) => s.roles.map((r) => r[0]).filter((r) => r !== "Reviewer");
  const member = (s, email) => s.team.find((m) => m.email === email);
  const lastOwner = (s, m) => m.role === "Owner" && !m.pending && s.team.filter((x) => x.role === "Owner" && !x.pending).length === 1;
  const countSeats = (s) => { s.org.seats = s.team.filter((m) => !m.pending && BUILDERS.includes(m.role)).length; };
  const needsOwner = (s) => `${s.org.name} needs an owner. Make someone else an owner first.`;
  const ends = (s, m) => s.memberEnds[m.email] || { sessions: 0, containers: 0, boxes: 0 };
  const plural = (n, word) => `${n} ${word}${n === 1 ? "" : word.endsWith("x") ? "es" : "s"}`;

  const memberRow = (s, m) => `<div class="row wrap">
      ${ui.avatar(m.name, "lg")}
      <div class="stack tight team-who"><strong class="clip">${esc(m.name)}</strong>${m.pending ? "" : `<span class="small quiet clip">${esc(m.email)}</span>`}</div>
      ${m.pending ? `<span class="row tight small">${ui.dot("wait", "invited")}<span>Invited</span></span>` : `<span class="num small quiet">${ui.ago(m.lastMin)}</span>`}
      <div class="seg" role="group" aria-label="Role of ${esc(m.name)}">${memberRoles(s).map((r) => `<button type="button" data-act="set-role" data-email="${esc(m.email)}" data-role="${r}" aria-pressed="${m.role === r}">${r}</button>`).join("")}</div>
      ${ui.btn("", "ask-remove", { kind: "ghost icon", icon: "trash", label: `${m.pending ? "Cancel the invite to" : "Remove"} ${m.name}`, data: { email: m.email } })}
    </div>`;

  const grid = (s) => {
    const mine = (member(s, s.me.email) || {}).role;
    const count = (role) => (role === "Reviewer" ? s.reviewers.filter((r) => !r.off).length : s.team.filter((m) => m.role === role).length);
    return `<div class="scroll-x"><table class="table team-grid">
      <thead><tr><th aria-label="May"></th>${s.roles.map(([role, what]) => `<th class="${role === mine ? "team-mine" : ""}" title="${esc(what)}"><strong>${role}</strong> <span class="num">${count(role)}</span></th>`).join("")}</tr></thead>
      <tbody>${s.permissions.map(([what, roles]) => `<tr><td>${esc(what)}</td>${s.roles.map(([role]) => `<td class="${role === mine ? "team-mine" : ""}" aria-label="${roles.includes(role) ? "yes" : "no"}">${roles.includes(role) ? ui.icon("check") : ""}</td>`).join("")}</tr>`).join("")}</tbody>
    </table></div>`;
  };

  const audit = (s) => `<div class="list team-record"><div class="row between"><span class="small quiet">Record</span>${ui.btn("Export", "team-export", { kind: "ghost", size: "sm", icon: "download" })}</div>${record(s).slice(0, 6).map((r) => {
    const [icon, channel] = CHANNELS[r.channel];
    return `<div class="row"><span class="quiet">${ui.icon(r.icon)}</span><div class="stack tight what"><span class="clip">${esc(r.what)}</span><span class="small quiet clip">${esc(r.by)}</span></div>
      <span class="row tight small quiet" title="${channel}"><span role="img" aria-label="${channel}">${ui.icon(icon, 14)}</span><span class="num">${ui.ago(r.minutesAgo)}</span></span></div>`;
  }).join("")}</div>`;

  const reviewers = (s) => `<div class="list"><div class="small quiet">Client reviewers</div>${s.reviewers.map((r, i) => {
    const p = s.projects.find((x) => x.name === r.project);
    return `<div class="row wrap">${ui.avatar(r.name, "lg")}
      <div class="stack tight team-who"><strong class="clip">${esc(r.name)}</strong><span class="small quiet clip">${esc(r.org)}</span></div>
      ${p ? `<button type="button" class="btn ghost sm" data-act="open-project" data-id="${p.id}">${ui.icon("eye", 14)}<span>${esc(r.project)}</span></button>` : `<span class="small">${esc(r.project)}</span>`}
      <span class="num small quiet">${ui.ago(r.lastMin)}</span>
      <input type="checkbox" class="switch" data-act="toggle-reviewer" data-i="${i}" aria-label="${esc(r.name)} can open ${esc(r.project)}"${r.off ? "" : " checked"}>
    </div>`;
  }).join("")}</div>`;

  VC.screen("team", {
    shell: "app", title: "Team",
    render: (s) => {
      const open = s.reviewers.filter((r) => !r.off).length;
      return `<div class="page">
        <div class="row between wrap">
          <div class="row loose wrap">
            <div class="stack tight"><span class="big">${s.org.seats}</span><span class="small quiet">builder${s.org.seats === 1 ? "" : "s"}</span></div>
            <div class="stack tight"><span class="big">${ui.money(s.org.seats * seatCents(s))}</span><span class="small quiet">a month</span></div>
            <div class="stack tight"><span class="big">${open}</span><span class="small quiet">reviewer${open === 1 ? "" : "s"}, free</span></div>
          </div>
          ${ui.btn("Invite", "open-invite", { kind: "primary", icon: "plus" })}
        </div>
        <section class="card flush list" aria-label="Members">${s.team.map((m) => memberRow(s, m)).join("")}</section>
        <section class="card flush" aria-label="What each role may do">${grid(s)}</section>
        <section class="card flush" aria-label="Client reviewers">${reviewers(s)}</section>
        ${RECORDERS.includes((member(s, s.me.email) || {}).role) ? `<section class="card flush" aria-label="Record">${audit(s)}</section>` : ""}
      </div>`;
    },
  });

  VC.on("set-role", (el) => {
    const s = VC.state;
    const m = member(s, el.dataset.email);
    const role = el.dataset.role;
    if (m.role === role) return;
    if (lastOwner(s, m)) { VC.toast(needsOwner(s)); return; }
    m.role = role;
    countSeats(s);
    note(s, "team", `${m.name}: ${role}`);
    VC.toast(`${m.name}: ${role}`);
  });

  VC.on("ask-remove", (el) => {
    const s = VC.state;
    const m = member(s, el.dataset.email);
    if (lastOwner(s, m)) { VC.toast(needsOwner(s)); return; }
    if (m.pending) {
      s.team = s.team.filter((x) => x !== m);
      VC.toast(`Invite to ${m.email} cancelled`);
      return;
    }
    s.ui.dialog = "remove-member";
    s.ui.dialogArg = m.email;
  });

  VC.dialog("remove-member", {
    title: "Remove member",
    render: (s) => {
      const m = member(s, s.ui.dialogArg);
      const e = ends(s, m);
      const tile = (n, icon, label) => `<div class="well stack tight" style="align-items:center">${ui.icon(icon)}<span class="big">${n}</span><span class="small quiet">${label}</span></div>`;
      return `<div class="stack">
        <div class="row">${ui.avatar(m.name, "lg")}<div class="stack tight grow"><strong class="clip">${esc(m.name)}</strong><span class="small quiet clip">${esc(m.email)}</span></div><span class="small">${esc(m.role)}</span></div>
        <div class="team-ends" role="group" aria-label="Ends at once">${tile(e.sessions, "desktop", e.sessions === 1 ? "session" : "sessions")}${tile(e.containers, "box", e.containers === 1 ? "container" : "containers")}${tile(e.boxes, "cloud", e.boxes === 1 ? "cloud box" : "cloud boxes")}</div>
        <div class="row between wrap"><span class="num small quiet">${BUILDERS.includes(m.role) ? `−${ui.usd(seatCents(s))} a month` : ""}</span>
          <div class="row">${ui.btn("Cancel", "close-dialog")}${ui.btn("Remove", "remove-member", { kind: "danger", icon: "trash", data: { email: m.email } })}</div></div>
      </div>`;
    },
  });

  VC.on("remove-member", (el) => {
    const s = VC.state;
    const m = member(s, el.dataset.email);
    const e = ends(s, m);
    s.team = s.team.filter((x) => x !== m);
    countSeats(s);
    note(s, "trash", `Removed ${m.name}`);
    s.ui.dialog = null;
    VC.toast(`Removed ${m.name}. Ended ${plural(e.sessions, "session")}, ${plural(e.containers, "container")}, ${plural(e.boxes, "cloud box")}`);
  });

  VC.on("open-invite", () => { VC.state.ui.invite = { email: "", role: "Developer" }; VC.state.ui.dialog = "invite"; });
  VC.dialog("invite", {
    title: "Invite",
    render: (s) => `<form class="stack" data-submit="invite" novalidate>
        <label class="field"><span>Email</span><input class="input" id="team-invite-email" type="email" data-model="ui.invite.email" value="${esc(s.ui.invite.email)}" placeholder="name@studio.example" autocomplete="off"></label>
        ${ui.seg("ui.invite.role", memberRoles(s).map((r) => [r, r]), { label: "Role" })}
        <div class="row between"><span class="num small quiet">${BUILDERS.includes(s.ui.invite.role) ? `+${ui.usd(seatCents(s))} a month` : "Free"}</span>${ui.btn("Send invite", "invite", { kind: "primary", icon: "send" })}</div>
      </form>`,
  });
  VC.on("invite", () => {
    const s = VC.state;
    const email = s.ui.invite.email.trim().toLowerCase();
    if (!/^\S+@\S+\.\S+$/.test(email)) { VC.toast("Enter an email address"); return; }
    if (member(s, email)) { VC.toast(`${email} is already here`); return; }
    s.team.push({ name: email, email, role: s.ui.invite.role, lastMin: 0, pending: true });
    s.ui.dialog = null;
    note(s, "send", `Invited ${email} as ${s.ui.invite.role}`);
    VC.toast(`Invited ${email} as ${s.ui.invite.role}`);
  });

  VC.on("team-export", () => {
    const n = record(VC.state).length;
    VC.toast(`Record sent to ${VC.state.me.email} as CSV: ${n} ${n === 1 ? "entry" : "entries"}, 12 months`);
  });

  VC.on("toggle-reviewer", (el) => {
    const r = VC.state.reviewers[Number(el.dataset.i)];
    r.off = !r.off;
    VC.toast(r.off ? `${r.name} can no longer open ${r.project}` : `${r.name} can open ${r.project} again`);
  });
})();
