(() => {
  const { ui, esc } = VC;
  VC.css(`
.projects-card { gap: 1rem; }
.projects-card .name { font-size: 1rem; letter-spacing: -0.01em; }
.projects-card .money { font-weight: 500; }
.projects-pipe { display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); gap: 0.1875rem; }
.projects-pipe > span { display: flex; flex-direction: column; gap: 0.5rem; color: var(--muted-foreground); }
.projects-pipe > span::before { content: ""; height: 0.25rem; border-radius: 2px; background: var(--border); }
.projects-pipe > .ok::before { background: var(--ok); }
.projects-pipe > .run::before { background: var(--brand); animation: pulse 1.4s ease-in-out infinite; }
.projects-pipe > .wait::before { background: var(--warn); }
.projects-pipe > .fail::before { background: var(--destructive); }
.projects-pipe > .run { color: var(--brand); }
.projects-pipe > .wait { color: var(--warn); }
.projects-pipe > .fail { color: var(--destructive); }
.projects-pipe > .off { color: var(--input); }
.card.projects-new { border-style: dashed; background: none; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 0.5rem; min-height: 9.5rem; color: var(--muted-foreground); }
.card.projects-new:hover { color: var(--foreground); }
.projects-wait > div { flex-wrap: wrap; align-items: flex-start; }
.projects-wait .dot { margin-top: 0.4375rem; }
.projects-wait .row.right { align-self: center; }
.projects-wait .what { flex: 1 1 14rem; }
.projects-deleted { color: var(--muted-foreground); }
@media (prefers-reduced-motion: reduce) { .projects-pipe > .run::before { animation: none; } }
`);


  const TARGET = { web: ["Web", "globe"], pwa: ["Installable web app", "phone"], ios: ["iOS", "apple"], android: ["Android", "android"], macos: ["macOS", "desktop"], windows: ["Windows", "desktop"] };
  /* The six places of a project, in order, each colored by its state. */
  const pipeline = (p) => `<span class="projects-pipe">${VC.SPINE.map(([key, label, icon]) => {
    const [tone, text] = p.spine[key] || ["off", "nothing yet"];
    return `<span class="${tone}" role="img" aria-label="${label}: ${esc(text)}" title="${label}: ${esc(text)}">${ui.icon(icon, 14)}</span>`;
  }).join("")}</span>`;

  const count = (icon, n, tone, label) => (n ? `<span class="row tight ${tone}" title="${n} ${label}">${ui.icon(icon, 14)}<span class="num">${n}</span><span class="sr">${label}</span></span>` : "");

  const card = (s, p) => `<button type="button" class="card pick stack projects-card" data-act="open-project" data-id="${p.id}">
      <span class="row between top"><span class="stack tight"><strong class="name clip">${esc(p.name)}</strong><span class="small quiet clip">${esc(p.client)}</span></span>${ui.money(p.spentCents)}</span>
      ${pipeline(p)}
      <span class="row between"><span class="row loose">${count("agents", p.running, "tone-brand", "agents working")}${count("bell", p.waiting, "tone-warn", "waiting on you")}</span>
        <span class="row quiet">${p.targets.map((id) => `<span role="img" aria-label="Ships to ${TARGET[id][0]}" title="${TARGET[id][0]}">${ui.icon(TARGET[id][1])}</span>`).join("")}</span></span>
    </button>`;

  const waiting = (s) => {
    const open = s.inbox.filter((i) => !i.done);
    if (!open.length) return "";
    return `<section class="card flush list projects-wait" aria-label="Waiting on you">${open.map((i) => {
      const p = s.projects.find((x) => x.id === i.project) || s.org;
      return `<div>${ui.dot(i.kind === "wallet" ? "fail" : "wait", "waiting on you")}
        <div class="what stack tight"><div class="row wrap"><strong>${esc(i.title)}</strong><span class="small quiet">${esc(p.name)}</span></div><span class="small quiet">${esc(i.detail)}</span></div>
        <div class="row right">${i.kind === "wallet" ? ui.btn("Top up", "open-top-up", { kind: "primary", size: "sm", icon: "plus" }) : i.kind === "question"
          ? ui.btn("Answer", "inbox-answer", { kind: "primary", size: "sm", icon: "chat", data: { id: i.id } })
          : `${i.thread ? ui.btn("", "inbox-answer", { kind: "ghost icon sm", icon: "chat", label: `Open the thread for ${i.title}`, data: { id: i.id } }) : ""}${ui.btn("Approve", "approve", { kind: "primary", size: "sm", icon: VC.needs(i.approve, i.cents) ? "shield" : "check", data: { id: i.id } })}`}</div>
      </div>`;
    }).join("")}</section>`;
  };

  /* A deleted project waits here until its days run out. */
  const deleted = (s) => (s.deleted.length ? `<section class="card flush list projects-deleted" aria-label="Deleted projects">${s.deleted.map((p) => `<div>${ui.icon("trash")}<span class="clip grow">${esc(p.name)}</span>
      <span class="num small nowrap" title="Left to restore it">${ui.plural(p.daysLeft, "day")}</span>${ui.btn("Restore", "restore-project", { size: "sm", icon: "undo", data: { id: p.id } })}</div>`).join("")}</section>` : "");

  VC.screen("projects", {
    shell: "app", title: "Projects",
    render: (s) => `<div class="page">
        ${waiting(s)}
        <div class="grid">${s.projects.map((p) => card(s, p)).join("")}
          <button type="button" class="card pick projects-new" data-act="new-project">${ui.icon("plus", 20)}<span>New project</span></button>
        </div>
        ${deleted(s)}
      </div>`,
  });
})();
