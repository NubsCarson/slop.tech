(() => {
  const { ui, esc } = VC;

  VC_SEED.ui.prdDraft = null;
  /* The story an agent writes for a section that has none, keyed by section. */
  VC_SEED.storyDrafts = {
    notify: {
      title: "Remind a boater before arrival", as: "As a boater, I want a reminder the day before I arrive, so that I know my slip and the tide.",
      rules: [
        { title: "Every stay arriving tomorrow has exactly one reminder", kind: "always", state: "off", quint: "pure def alwaysRemindedOnce(m: Marina): bool =\n  m.stays.select(s => s.arrive == m.today + 1).every(s => reminders(m, s.id) == 1)" },
        { title: "A reminder names the berth and the tide at arrival", kind: "law", state: "off", quint: "pure def lawReminderComplete(r: Reminder, s: Stay): bool =\n  r.berth == s.berth and r.tide == tideAt(s.arrive)" },
      ],
      diagram: { states: ["Booked", "Reminded", "Arrived"], start: 0, edges: [{ from: 0, to: 1, label: "remind", guard: "day before", rule: [0, 0] }, { from: 1, to: 2, label: "arrive" }] },
    },
  };

  VC.css(`
.prd-doc { padding: 1.5rem; display: flex; flex-direction: column; gap: 0.5rem; }
.prd-sec { display: flex; flex-direction: column; gap: 0.375rem; padding: 0.75rem; margin-inline: -0.75rem; border-radius: var(--radius); }
.prd-sec[data-act] { cursor: pointer; }
.prd-sec[data-act]:hover { background: var(--muted); }
.prd-sec[aria-current="true"] { background: var(--accent); }
.prd-sec h2 button { border: 0; background: none; padding: 0; font: inherit; letter-spacing: inherit; text-align: left; }
.prd-sec p { font-size: 0.9375rem; line-height: 1.65; max-width: 42rem; }
.prd-inline { display: none; margin-top: 0.5rem; }
.prd-side { position: sticky; top: 0; }
.prd-ends { display: flex; align-items: center; gap: 0.5rem; }
.prd-end { display: inline-flex; align-items: center; gap: 0.375rem; padding: 0.5rem 0.75rem; border: 1px solid var(--border); border-radius: var(--radius); font-weight: 500; }
.prd-end.ahead { border-color: var(--warn); }
.prd-end.missing { border-style: dashed; color: var(--muted-foreground); }
.prd-wire { flex: 1; display: flex; align-items: center; min-width: 2rem; }
.prd-wire > .line { flex: 1; height: 0; border-top: 1.5px solid currentColor; }
.prd-wire > .line.gap { border-top-style: dashed; }
.prd-wire > svg { margin-inline: -3px; }
.prd-wire > .dot:first-child { margin-right: 0.25rem; }
.prd-wire > .dot:last-child { margin-left: 0.25rem; }
.prd-ends.spec .prd-wire > svg { transform: scaleX(-1); }
.dot.behind { background: none; box-shadow: inset 0 0 0 1.5px var(--warn); }
.prd-map { display: grid; grid-template-columns: minmax(0, 1fr) 4.5rem minmax(0, 1fr); }
.prd-map svg { width: 100%; }
.prd-map button { display: flex; align-items: center; gap: 0.375rem; width: 100%; height: 1.75rem; min-width: 0; padding: 0 0.375rem; border: 0; border-radius: 4px; background: none; font-size: 0.8125rem; text-align: left; }
.prd-map button:hover { background: var(--muted); }
.prd-map button[aria-current="true"] { background: var(--accent); font-weight: 500; }
.prd-map .from button { text-align: right; }
.prd-map .dot.blank { visibility: hidden; }
@media (max-width: 60rem) {
  .prd-side { position: static; order: -1; }
  .prd-side > .prd-panel { display: none; }
  .prd-inline { display: block; }
  .prd-doc { padding: 1rem; }
}
`);

  const SYNC = { ok: ["tone-ok", "In step"], prd: ["tone-warn", "PRD ahead of the spec"], spec: ["tone-warn", "Spec ahead of the PRD"], none: ["quiet", "No story yet"] };
  const section = (s) => s.prd.find((x) => x.id === s.ui.prdSection) || s.prd[0];
  const linked = (s, sec) => sec.stories.map(([id, title]) => {
    const spec = s.specs.find((f) => f.id === id);
    const story = spec && spec.stories.find((x) => x.title === title);
    return story && { spec, story };
  }).filter(Boolean);
  const settled = (sec) => sec.sync === "ok" && !sec.stories.length;

  /* One link, small: the PRD end on the left, the spec end on the right, the arrow running from the side that is ahead. */
  const glyph = (sync) => {
    const [tone, label] = SYNC[sync];
    const end = (x, full) => `<circle cx="${x}" cy="6" r="3" fill="${full ? "currentColor" : "none"}"/>`;
    const wire = { ok: "M9 6h22", prd: "M9.5 6h18M24 3l3.5 3-3.5 3", spec: "M30.5 6h-18M16 3l-3.5 3 3.5 3", none: "M10 6h19" }[sync];
    return `<svg class="${tone}" width="40" height="12" viewBox="0 0 40 12" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" role="img" aria-label="${label}"><title>${label}</title>${end(5, sync !== "spec")}${end(35, sync === "ok" || sync === "spec")}<path d="${wire}"${sync === "none" ? ' stroke-dasharray="2 3"' : ""}/></svg>`;
  };

  /* The same link, large: two ends and the wire between them. */
  const ends = (sync) => {
    const [tone, label] = SYNC[sync];
    const end = (icon, name, cls) => `<span class="prd-end ${cls}">${ui.icon(icon)}<span>${name}</span></span>`;
    const tip = (full) => `<i class="dot ${full ? "wait" : "behind"}"></i>`;
    const line = `<i class="line"></i>`;
    const wire = { ok: `${line}${ui.icon("check", 14)}${line}`, prd: `${tip(true)}${line}${ui.icon("arrow", 14)}${tip(false)}`, spec: `${tip(false)}${ui.icon("arrow", 14)}${line}${tip(true)}`, none: `<i class="line gap"></i>` }[sync];
    return `<div class="prd-ends ${sync}" role="img" aria-label="${label}" title="${label}">${end("doc", "PRD", sync === "prd" ? "ahead" : "")}<span class="prd-wire ${tone}">${wire}</span>${end("spec", "Spec", sync === "spec" ? "ahead" : sync === "none" ? "missing" : "")}</div>`;
  };

  const proved = (story) => {
    const n = story.rules.length;
    const ok = story.rules.filter((r) => r.state === "ok").length;
    const label = !n ? "Rules being written" : `${n} ${n === 1 ? "rule" : "rules"}, ${ok === n ? "all" : ok} proved`;
    return `<span class="row tight" role="img" aria-label="${label}" title="${label}">${n ? story.rules.map((r) => `<i class="dot ${r.state}"></i>`).join("") : `<i class="dot run"></i>`}</span>`;
  };

  const ACTION = { prd: ["Update the spec", "prd-update-spec", " right"], spec: ["Update the PRD", "prd-update-prd", ""], none: ["Write the story", "prd-write-story", " right"] };

  const panel = (s, sec) => {
    if (settled(sec)) return "";
    const act = ACTION[sec.sync];
    const t = s.threads.find((x) => x.id === sec.thread && x.state === "working");
    return `<div class="card stack prd-panel">
      ${ends(sec.sync)}
      ${act ? `<div class="row"><button type="button" class="btn primary sm${act[2]}" data-act="${act[1]}">${ui.icon("agents")}<span>${act[0]}</span></button></div>` : ""}
      <div class="nav">${linked(s, sec).map(({ spec, story }) => `<button type="button" data-act="prd-open-story" data-spec="${spec.id}">${ui.icon("spec")}<span class="clip grow">${esc(story.title)}</span>${proved(story)}<span class="small quiet nowrap">${esc(spec.title)}</span></button>`).join("")}
        ${t ? `<button type="button" data-act="open-thread" data-id="${t.id}">${ui.dot("run", "working")}<span class="clip grow">${esc(t.title)}</span>${ui.mark(s.accounts.find((a) => a.id === t.account).vendor)}</button>` : ""}</div>
    </div>`;
  };

  /* Every link at once: sections on the left, stories on the right, one line each, colored by whether the two ends are in step. */
  const map = (s, sec) => {
    const H = 28;
    const y = (i) => (i + 0.5) * H;
    const stories = s.specs.flatMap((f) => f.stories.map((st) => ({ spec: f, title: st.title })));
    const links = s.prd.flatMap((p, i) => p.stories.map(([id, title]) => ({ p, i, j: stories.findIndex((x) => x.spec.id === id && x.title === title) }))).filter((l) => l.j >= 0);
    const count = (k) => s.prd.filter((p) => p.sync === k && !settled(p)).length;
    const label = `${links.length} links: ${count("ok")} sections in step, ${count("prd")} PRD ahead, ${count("spec")} spec ahead, ${count("none")} with no story`;
    const from = (p) => (settled(p) ? "blank" : { ok: "ok", prd: "wait", spec: "behind", none: "" }[p.sync]);
    const to = (j) => { const l = links.find((x) => x.j === j); return l ? { ok: "ok", prd: "behind", spec: "wait" }[l.p.sync] : "off"; };
    return `<div class="prd-map">
      <div class="from">${s.prd.map((p) => `<button type="button" data-act="prd-pick" data-id="${p.id}" aria-current="${p === sec}"><span class="clip grow">${esc(p.title)}</span><i class="dot ${from(p)}"></i>${settled(p) ? "" : `<span class="sr">${SYNC[p.sync][1]}</span>`}</button>`).join("")}</div>
      <svg height="${Math.max(s.prd.length, stories.length) * H}" viewBox="0 0 100 ${Math.max(s.prd.length, stories.length) * H}" preserveAspectRatio="none" fill="none" stroke-linecap="round" role="img" aria-label="${label}">
        ${links.map((l) => `<path d="M0 ${y(l.i)}C50 ${y(l.i)} 50 ${y(l.j)} 100 ${y(l.j)}" stroke="${l.p.sync === "ok" ? "var(--ok)" : "var(--warn)"}" stroke-width="${l.p === sec ? 3 : 1.5}" vector-effect="non-scaling-stroke"/>`).join("")}
        ${s.prd.map((p, i) => (p.sync === "none" ? `<path d="M0 ${y(i)}h40" stroke="var(--input)" stroke-width="${p === sec ? 3 : 1.5}" stroke-dasharray="3 4" vector-effect="non-scaling-stroke"/>` : "")).join("")}
      </svg>
      <div>${stories.map((x, j) => `<button type="button" data-act="prd-open-story" data-spec="${x.spec.id}"><i class="dot ${to(j)}"></i><span class="clip grow">${esc(x.title)}</span></button>`).join("")}</div>
    </div>`;
  };

  const editor = (s, sec) => {
    const d = s.ui.prdDraft || sec;
    return `<form class="stack" data-submit="prd-save">
      <label class="sr" for="prd-title">Section title</label><input class="input" id="prd-title" data-model="ui.prdDraft.title" value="${esc(d.title)}" placeholder="Section title">
      <label class="sr" for="prd-body">Section text</label><textarea class="textarea" id="prd-body" rows="4" data-model="ui.prdDraft.body">${esc(d.body)}</textarea>
      <div class="row between">${ui.btn("Remove", "open-dialog", { kind: "ghost danger", size: "sm", icon: "trash", data: { name: "prd-remove" } })}<button type="submit" class="btn primary sm">${ui.icon("check", 14)}<span>Save</span></button></div>
    </form>`;
  };

  const doc = (s, sec) => `<article class="card prd-doc">
      <div class="row between"><h1 class="clip">${esc(VC.project().name)}</h1><label class="row small"><span>Edit</span><input type="checkbox" class="switch" data-act="prd-edit"${s.ui.prdEdit ? " checked" : ""}></label></div>
      ${s.prd.map((x) => {
        const mark = settled(x) ? "" : glyph(x.sync);
        if (x !== sec) return `<section class="prd-sec" data-act="prd-pick" data-id="${x.id}"><div class="row between"><h2><button type="button" data-act="prd-pick" data-id="${x.id}">${esc(x.title)}</button></h2>${mark}</div><p>${esc(x.body)}</p></section>`;
        return `<section class="prd-sec" aria-current="true">${s.ui.prdEdit ? editor(s, x) : `<div class="row between"><h2>${esc(x.title)}</h2>${mark}</div><p>${esc(x.body)}</p>`}<div class="prd-inline">${panel(s, x)}</div></section>`;
      }).join("")}
      <div>${ui.btn("Add section", "prd-add", { kind: "ghost", size: "sm", icon: "plus" })}</div>
    </article>`;

  VC.screen("prd", {
    shell: "project", title: "PRD",
    render: (s) => {
      const sec = section(s);
      return `<div class="page"><div class="split">${doc(s, sec)}${sec ? `<aside class="stack prd-side" aria-label="Links to stories"><div class="card">${map(s, sec)}</div>${panel(s, sec)}</aside>` : ""}</div></div>`;
    },
  });

  const draftOf = (sec) => (sec ? { title: sec.title, body: sec.body } : null);
  const restep = () => {
    const n = VC.state.prd.filter((x) => x.sync !== "ok").length;
    VC.project().spine.prd = n ? ["wait", `${n} out of step with the specs`] : ["ok", "in step"];
  };
  const startThread = (s, sec, title, opening) => {
    const n = s.threads.length + 1;
    const spare = s.containers.find((c) => c.id === "hb-7" && !c.thread);
    const t = { id: `t${n + 10}`, title, state: "working", account: "a2", container: spare ? spare.id : null, branch: `prd-${sec.id}`, costCents: 0, startedMin: 0, summary: opening, diff: [0, 0] };
    s.threads.unshift(t);
    s.messages[t.id] = [{ from: "agent", text: opening }];
    s.activity.push({ id: `x${n + 20}`, thread: t.id, kind: "agent", label: "Codex CLI", where: "MacBook Pro", state: "run", secs: 0 });
    if (spare) { spare.state = "busy"; spare.role = "Agent workspace"; spare.thread = t.id; }
    VC.project().running += 1;
    sec.thread = t.id;
    sec.sync = "ok";
    restep();
    VC.toast(`Thread started: ${title}`);
  };

  VC.on("prd-pick", (el) => {
    const u = VC.state.ui;
    if (section(VC.state).id === el.dataset.id) return;
    u.prdSection = el.dataset.id;
    u.prdDraft = u.prdEdit ? draftOf(section(VC.state)) : null;
  });
  VC.on("prd-edit", () => {
    const u = VC.state.ui;
    u.prdEdit = !u.prdEdit;
    u.prdDraft = u.prdEdit ? draftOf(section(VC.state)) : null;
  });
  let added = 0;
  VC.on("prd-add", () => {
    const s = VC.state;
    const sec = { id: `added-${++added}`, title: "New section", sync: "none", stories: [], body: "" };
    s.prd.push(sec);
    s.ui.prdSection = sec.id;
    s.ui.prdEdit = true;
    s.ui.prdDraft = { title: "", body: "" };
    restep();
    setTimeout(() => { const el = document.getElementById("prd-title"); if (el) el.focus(); }, 0);
  });
  VC.on("prd-save", () => {
    const s = VC.state;
    const sec = section(s);
    const d = s.ui.prdDraft;
    const title = d.title.trim() || sec.title;
    const body = d.body.trim();
    const ahead = sec.stories.length > 0 && (title !== sec.title || body !== sec.body);
    sec.title = title;
    sec.body = body;
    if (ahead) sec.sync = "prd";
    s.ui.prdEdit = false;
    s.ui.prdDraft = null;
    restep();
    VC.toast(ahead ? `Saved. ${title} is ahead of its spec` : `Saved ${title}`);
  });

  VC.on("prd-update-spec", () => {
    const s = VC.state;
    const sec = section(s);
    linked(s, sec).forEach(({ story }) => story.rules.forEach((r) => { r.state = "run"; }));
    startThread(s, sec, `Update the spec: ${sec.title}`, `Reading "${sec.title}" in the PRD and rewriting the rules it changes. Checks follow.`);
  });
  VC.on("prd-update-prd", () => {
    const sec = section(VC.state);
    sec.sync = "ok";
    restep();
    VC.toast(`${sec.title} brought up to date`);
  });
  VC.on("prd-write-story", () => {
    const s = VC.state;
    const sec = section(s);
    const { diagram, ...story } = structuredClone(s.storyDrafts[sec.id] || { title: sec.title, as: "", rules: [] });
    let spec = s.specs.find((f) => f.id === sec.id);
    if (!spec) { spec = { id: sec.id, path: `spec/${sec.id}/index.md`, title: sec.title, prd: [sec.id], stories: [], diagram }; s.specs.push(spec); }
    spec.stories.push(story);
    sec.stories.push([spec.id, story.title]);
    startThread(s, sec, `Write the story: ${sec.title}`, `Writing "${story.title}" and its rules from the "${sec.title}" section of the PRD.`);
  });
  VC.on("prd-open-story", (el) => {
    const u = VC.state.ui;
    u.specFile = el.dataset.spec;
    u.specRule = null;
    u.specView = "stories";
    VC.go("specs");
  });

  VC.dialog("prd-remove", {
    title: "Remove section",
    render: (s) => {
      const sec = section(s);
      const left = linked(s, sec);
      return `<div class="stack"><strong>${esc(sec.title)}</strong>
        ${left.length ? `<div class="well stack tight"><span class="small quiet">Left with no reason</span>${left.map(({ story }) => `<div class="row">${ui.icon("spec")}<span class="clip">${esc(story.title)}</span></div>`).join("")}</div>` : ""}
        <div class="row">${ui.btn("Remove", "prd-remove", { kind: "danger", icon: "trash" })}${ui.btn("Keep", "close-dialog")}</div></div>`;
    },
  });
  VC.on("prd-remove", () => {
    const s = VC.state;
    const sec = section(s);
    const i = s.prd.indexOf(sec);
    s.prd.splice(i, 1);
    s.specs.forEach((f) => { f.prd = f.prd.filter((id) => id !== sec.id); });
    s.ui.prdSection = (s.prd[i] || s.prd[i - 1] || {}).id || null;
    s.ui.prdEdit = false;
    s.ui.prdDraft = null;
    s.ui.dialog = null;
    restep();
    VC.toast(`Removed ${sec.title}`);
  });
})();
