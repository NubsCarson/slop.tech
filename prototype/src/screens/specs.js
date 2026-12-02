(() => {
  const { ui, esc } = VC;
  VC.css(`
.specs-check { display: flex; flex-wrap: wrap; align-items: center; gap: 0.75rem 1rem; }
.specs-check .steps { flex: 1 1 24rem; min-width: 0; }
.specs-check .step { padding-block: 0; }
.specs-check .step .name { text-transform: capitalize; }
.specs-remove { color: var(--muted-foreground); }
.specs-grid { display: grid; grid-template-columns: 16rem minmax(0, 1fr); gap: 1.25rem; align-items: start; }
.specs-tree { padding: 0.5rem; }
.specs-tree .story { padding: 0.375rem 0.5rem 0.125rem; }
.specs-tree [aria-current="true"] { background: var(--muted); }
.specs-rule { border-top: 1px solid var(--border); }
.specs-rule:first-child { border-top: 0; }
.specs-rule > button { display: flex; align-items: center; gap: 0.75rem; width: 100%; padding: 0.625rem 1rem; border: 0; background: none; text-align: left; }
.specs-rule > button:hover { background: var(--muted); }
.specs-rule > pre { margin: 0 1rem 1rem 2.25rem; }
.specs-kind { color: var(--muted-foreground); }
.specs-diagram { width: 100%; min-width: 44rem; height: auto; }
.specs-diagram text { font-family: var(--sans); }
@media (max-width: 60rem) {
  .specs-grid { grid-template-columns: minmax(0, 1fr); }
  .specs-tree .kids { display: none; }
  .specs-rule > pre { margin-left: 1rem; }
}
`);

  const STATE = { ok: "proved", run: "being checked", fail: "failing", off: "not checked", wait: "queued" };
  const file = (s) => s.specs.find((f) => f.id === s.ui.specFile) || s.specs[0];
  const rulesOf = (f) => f.stories.flatMap((st) => st.rules);

  /* What a rule constrains, drawn: every state, each step, some reachable state, a guarded move, or every input. */
  const KIND = {
    always: `<circle cx="6" cy="8" r="3.5" fill="currentColor"/><circle cx="22" cy="8" r="3.5" fill="currentColor"/><circle cx="38" cy="8" r="3.5" fill="currentColor"/><path d="M9.5 8h9M25.5 8h9"/>`,
    sometimes: `<circle cx="6" cy="8" r="3.5"/><circle cx="22" cy="8" r="3.5"/><circle cx="38" cy="8" r="3.5" fill="currentColor"/><path d="M9.5 8h9M25.5 8h9" stroke-dasharray="2 3"/>`,
    step: `<circle cx="8" cy="8" r="3.5" fill="currentColor"/><circle cx="36" cy="8" r="3.5" fill="currentColor"/><path d="M12 8h19M28 5l3.5 3-3.5 3"/>`,
    transition: `<circle cx="8" cy="8" r="3.5"/><circle cx="36" cy="8" r="3.5"/><path d="M12 8h19M28 5l3.5 3-3.5 3M20 3v10"/>`,
    law: `<path d="M14 2.5l8 11 8-11M17.3 7h9.4"/>`,
  };
  const kind = (k) => `<svg class="specs-kind" width="44" height="16" viewBox="0 0 44 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" role="img" aria-label="${esc(k)}"><title>${esc(k)}</title>${KIND[k] || ""}</svg>`;

  const LINK = { ok: ["tone-ok", "In step with the PRD"], prd: ["tone-warn", "PRD ahead of the spec"], spec: ["tone-warn", "Spec ahead of the PRD"], none: ["quiet", "No reason in the PRD"] };
  const glyph = (sync) => {
    const [tone, label] = LINK[sync] || LINK.none;
    const end = (x, full) => `<circle cx="${x}" cy="6" r="3" fill="${full ? "currentColor" : "none"}"/>`;
    const wire = { ok: "M9 6h22", prd: "M9.5 6h18M24 3l3.5 3-3.5 3", spec: "M30.5 6h-18M16 3l-3.5 3 3.5 3", none: "M11 6h19" }[sync];
    return `<svg class="${tone}" width="40" height="12" viewBox="0 0 40 12" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" role="img" aria-label="${label}"><title>${label}</title>${end(5, sync === "ok" || sync === "prd")}${end(35, sync !== "prd")}<path d="${wire}"${sync === "none" ? ' stroke-dasharray="2 3"' : ""}/></svg>`;
  };

  const steps = (s) => `<div class="steps">${s.check.stages.map(([name, tone, detail]) => `<div class="step ${tone === "wait" ? "" : tone}"><span class="row tight small">${tone === "run" ? ui.dot("run", "running") : ""}<span class="name">${esc(name)}</span><span class="sr">${STATE[tone] || tone}</span></span><span class="tiny quiet num">${esc(detail)}</span></div>`).join("")}</div>`;

  const strip = (f) => {
    const rules = rulesOf(f);
    const ok = rules.filter((r) => r.state === "ok").length;
    const label = `${rules.length} rules, ${ok === rules.length ? "all" : ok} proved`;
    return `<span class="row tight" role="img" aria-label="${label}" title="${label}">${rules.map((r) => `<i class="dot ${r.state}"></i>`).join("")}</span>`;
  };

  const tree = (s, spec) => `<nav class="card nav tree specs-tree" aria-label="Specs">${s.specs.map((f) => `<button type="button" data-act="specs-file" data-id="${f.id}"${f === spec ? ' aria-current="page"' : ""}>${ui.icon("spec")}<span class="clip grow">${esc(f.title)}</span>${strip(f)}</button>
      ${f === spec ? `<div class="kids">${f.stories.map((st, si) => `<span class="story small quiet clip">${esc(st.title)}</span>
        <div class="kids">${st.rules.map((r, ri) => `<button type="button" data-act="specs-rule" data-key="${si}-${ri}" data-keep="1" title="${esc(r.title)}"${s.ui.specRule === `${si}-${ri}` ? ' aria-current="true"' : ""}>${ui.dot(r.state, STATE[r.state])}<span class="clip grow small">${esc(r.title)}</span></button>`).join("")}</div>`).join("")}</div>` : ""}`).join("")}</nav>`;

  const why = (s, spec) => {
    const sections = spec.prd.map((id) => s.prd.find((p) => p.id === id)).filter(Boolean);
    if (!sections.length) return `<span class="row small quiet">${glyph("none")}<span>No reason</span></span>`;
    return sections.map((p) => `<a class="row small" href="#prd" data-act="specs-why" data-id="${p.id}"><span class="quiet">Why</span>${glyph(p.sync)}<span class="clip">${esc(p.title)}</span></a>`).join("");
  };

  const rule = (s, r, key) => {
    const open = s.ui.specRule === key;
    return `<div class="specs-rule"><button type="button" data-act="specs-rule" data-key="${key}" aria-expanded="${open}">${ui.dot(r.state, STATE[r.state])}<span class="grow">${esc(r.title)}</span>${open ? `<span class="small quiet">${esc(r.kind)}</span>` : ""}${kind(r.kind)}</button>
      ${open ? `<pre class="code">${esc(r.quint)}</pre>` : ""}</div>`;
  };

  const stories = (s, spec) => spec.stories.map((st, si) => `<section class="stack">
      <div class="row between"><h2>${esc(st.title)}</h2>${ui.btn("", "open-dialog", { kind: "ghost icon sm specs-remove", icon: "trash", label: `Remove ${st.title}`, data: { name: "specs-remove", arg: si } })}</div>
      ${st.as ? `<p>${esc(st.as)}</p>` : ""}
      <div class="card flush">${st.rules.map((r, ri) => rule(s, r, `${si}-${ri}`)).join("") || `<div class="row" style="padding:0.625rem 1rem">${ui.dot("run", "being written")}<span class="quiet">Rules being written</span></div>`}</div>
    </section>`).join("");

  /* A spec's states as a chain of boxes. An edge is colored by the rule that guards it. */
  const DIAGRAMS = {
    berths: { states: ["In service", "Out of service"], start: 0, edges: [
      { from: 0, to: 0, label: "reserve", guard: "boat fits", rule: [0, 0] },
      { from: 0, to: 1, label: "close", guard: "repairs", rule: [0, 1] },
      { from: 1, to: 0, label: "reopen", below: true },
    ] },
    booking: { states: ["Free", "Held", "Booked", "Checked out"], start: 0, edges: [
      { from: 0, to: 1, label: "hold", guard: "fits, no overlap", rule: [0, 0] },
      { from: 1, to: 2, label: "pay", guard: "deposit paid" },
      { from: 2, to: 3, label: "check out", guard: "after 1 night", rule: [0, 2] },
      { from: 1, to: 0, label: "lapse", guard: "15 min unpaid" },
      { from: 2, to: 2, label: "move", guard: "fits, dates kept", rule: [1, 0] },
      { from: 3, to: 0, label: "free", guard: "checkout day", rule: [0, 1], below: true },
    ] },
    payments: { states: ["Lapsed", "Held", "Paid", "Refunded"], start: 1, edges: [
      { from: 1, to: 0, label: "lapse", guard: "15 min unpaid", rule: [0, 0] },
      { from: 1, to: 2, label: "pay", guard: "one night" },
      { from: 2, to: 3, label: "refund", guard: "at most paid", rule: [0, 1] },
    ] },
    reports: { states: ["Upcoming", "Arriving", "In berth", "Departing"], start: 0, edges: [
      { from: 0, to: 1, label: "arrival day", guard: "listed once", rule: [0, 0] },
      { from: 1, to: 2, label: "check in", guard: "deposit paid", rule: [0, 1] },
      { from: 2, to: 3, label: "departure day" },
    ] },
  };
  const COLOR = { ok: "var(--ok)", run: "var(--brand)", fail: "var(--destructive)" };

  const diagram = (spec) => {
    const d = spec.diagram || DIAGRAMS[spec.id] || { states: [spec.title], start: 0, edges: [] };
    const W = 760, NW = 104, NH = 40, GAP = 100, TOP = 100, CY = TOP + NH / 2, BOT = TOP + NH;
    const x0 = (W - d.states.length * NW - (d.states.length - 1) * GAP) / 2;
    const left = (i) => x0 + i * (NW + GAP);
    const cx = (i) => left(i) + NW / 2;
    const n = (v) => v.toFixed(1);
    const head = (x, y, a, c) => {
      const bx = x - 8 * Math.cos(a), by = y - 8 * Math.sin(a), nx = -4 * Math.sin(a), ny = 4 * Math.cos(a);
      return `<polygon points="${n(x)},${n(y)} ${n(bx + nx)},${n(by + ny)} ${n(bx - nx)},${n(by - ny)}" fill="${c}"/>`;
    };
    const text = (x, y, label, guard) => `<text x="${n(x)}" y="${n(y)}" text-anchor="middle" font-size="12" fill="currentColor">${label ? `<tspan font-weight="500">${esc(label)}</tspan>` : ""}${guard ? `<tspan fill="var(--muted-foreground)">${label ? " " : ""}[${esc(guard)}]</tspan>` : ""}</text>`;
    const ruleOf = (e) => e.rule && spec.stories[e.rule[0]] && spec.stories[e.rule[0]].rules[e.rule[1]];
    const curved = (e) => e.below || Math.abs(e.to - e.from) > 1 || (e.to < e.from && d.edges.some((o) => o.from === e.to && o.to === e.from));
    const edge = (e) => {
      const r = ruleOf(e);
      const c = (r && COLOR[r.state]) || "var(--input)";
      const line = (path) => `<path d="${path}" stroke="${c}" stroke-width="1.5"/>`;
      if (e.from === e.to) {
        const x = cx(e.from);
        return `${line(`M${n(x - 16)} ${TOP}C${n(x - 36)} ${TOP - 52} ${n(x + 36)} ${TOP - 52} ${n(x + 17)} ${TOP - 5}`)}${head(x + 16, TOP, Math.atan2(52, -20), c)}${text(x, TOP - 48, e.label, e.guard)}`;
      }
      const dir = e.to > e.from ? 1 : -1;
      if (!curved(e)) {
        const x1 = dir > 0 ? left(e.from) + NW : left(e.from), x2 = dir > 0 ? left(e.to) : left(e.to) + NW;
        return `${line(`M${n(x1)} ${CY}H${n(x2 - dir * 6)}`)}${head(x2, CY, dir > 0 ? 0 : Math.PI, c)}${text((x1 + x2) / 2, CY - 9, e.label)}${text((x1 + x2) / 2, CY + 19, "", e.guard)}`;
      }
      const side = e.below ? 1 : -1, y = e.below ? BOT : TOP;
      const x1 = cx(e.from) + dir * 20, x2 = cx(e.to) - dir * 20, mx = (x1 + x2) / 2, a = Math.atan2(-side * 64, x2 - mx);
      return `${line(`M${n(x1)} ${y}Q${n(mx)} ${y + side * 64} ${n(x2 - 5 * Math.cos(a))} ${n(y - 5 * Math.sin(a))}`)}${head(x2, y, a, c)}${text(mx, y + side * 32 + (e.below ? 18 : -8), e.label, e.guard)}`;
    };
    const above = d.edges.some((e) => e.from === e.to || (curved(e) && !e.below));
    const below = d.edges.some((e) => e.below);
    const yMin = above ? 34 : d.start ? TOP - 32 : TOP - 12, yMax = below ? BOT + 62 : BOT + 12;
    const sx = cx(d.start), sl = left(0);
    const start = d.start ? `<circle cx="${n(sx)}" cy="${TOP - 24}" r="4" fill="currentColor"/><path d="M${n(sx)} ${TOP - 20}V${TOP - 6}" stroke="currentColor" stroke-width="1.5"/>${head(sx, TOP, Math.PI / 2, "currentColor")}`
      : `<circle cx="${n(sl - 17)}" cy="${CY}" r="4" fill="currentColor"/><path d="M${n(sl - 13)} ${CY}H${n(sl - 6)}" stroke="currentColor" stroke-width="1.5"/>${head(sl, CY, 0, "currentColor")}`;
    const label = `${spec.title} states: ${d.states.join(", ")}. ${d.edges.map((e) => `${d.states[e.from]} to ${d.states[e.to]}: ${e.label}${e.guard ? ` when ${e.guard}` : ""}${ruleOf(e) ? `, ${STATE[ruleOf(e).state]}` : ""}`).join("; ")}`;
    return `<div class="card scroll-x"><svg class="specs-diagram" viewBox="0 ${yMin} ${W} ${yMax - yMin}" fill="none" stroke-linecap="round" role="img" aria-label="${esc(label)}">
      ${d.edges.map(edge).join("")}${start}
      ${d.states.map((name, i) => `<rect x="${n(left(i))}" y="${TOP}" width="${NW}" height="${NH}" rx="8" fill="var(--card)" stroke="var(--input)" stroke-width="1.25"/><text x="${n(cx(i))}" y="${CY + 4.5}" text-anchor="middle" font-size="13" font-weight="500" fill="currentColor">${esc(name)}</text>`).join("")}
    </svg></div>`;
  };

  VC.screen("specs", {
    shell: "project", title: "Specs",
    render: (s) => {
      const spec = file(s);
      return `<div class="page">
        <div class="card specs-check">${steps(s)}${ui.btn("Run checks", "specs-run", { kind: "primary", icon: "play" })}</div>
        ${spec ? `<div class="specs-grid">${tree(s, spec)}
          <div class="stack loose">
            <div class="row between wrap"><div class="row wrap loose"><h1>${esc(spec.title)}</h1>${why(s, spec)}</div>${ui.seg("ui.specView", [["stories", "Stories", "spec"], ["states", "States", "branch"]], { label: "View" })}</div>
            ${s.ui.specView === "states" ? diagram(spec) : stories(s, spec)}
          </div></div>` : `<div class="card row">${ui.dot("off", "no stories")}<span class="grow">No stories yet</span>${ui.btn("Open the PRD", null, { go: "prd", size: "sm", icon: "doc" })}</div>`}
      </div>`;
    },
  });

  VC.on("specs-file", (el) => { VC.state.ui.specFile = el.dataset.id; VC.state.ui.specRule = null; });
  VC.on("specs-rule", (el) => {
    const u = VC.state.ui;
    u.specRule = u.specRule === el.dataset.key && !el.dataset.keep ? null : el.dataset.key;
    u.specView = "stories";
  });
  VC.on("specs-why", (el) => { VC.state.ui.prdSection = el.dataset.id; VC.state.ui.prdEdit = false; VC.go("prd"); });

  const DONE = { always: "48,000 traces", sometimes: "7 goals reached", replay: "TypeScript agrees", proof: "58 of 58", tests: "12 journeys", explore: "no broken state" };
  VC.on("specs-run", () => {
    const s = VC.state;
    s.check.state = "run";
    s.check.live = true;
    s.check.stages.forEach((stage, i) => { stage[1] = i ? "wait" : "run"; stage[2] = ""; });
    s.specs.flatMap(rulesOf).forEach((r) => { if (r.state !== "ok") r.state = "run"; });
    VC.project().spine.specs = ["run", "checking"];
    VC.toast("Checks started");
  });
  VC.tick((s) => {
    const c = s.check;
    if (!c.live) return;
    const i = c.stages.findIndex((stage) => stage[1] === "run");
    c.stages[i][1] = "ok";
    c.stages[i][2] = c.stages[i][0] === "model" ? `${s.specs.length} specs` : DONE[c.stages[i][0]] || "";
    if (c.stages[i + 1]) c.stages[i + 1][1] = "run";
    else {
      c.live = false;
      c.state = "ok";
      s.specs.flatMap(rulesOf).forEach((r) => { if (r.state === "run") r.state = "ok"; });
      VC.project().spine.specs = ["ok", "all proved"];
      if (VC.current() === "specs") VC.toast("All rules proved");
    }
    if (VC.current() === "specs") VC.render();
  });

  VC.dialog("specs-remove", {
    title: "Remove story",
    render: (s) => {
      const spec = file(s);
      const st = spec.stories[Number(s.ui.dialogArg)];
      const sections = s.prd.filter((p) => p.stories.some(([id, title]) => id === spec.id && title === st.title));
      return `<div class="stack"><strong>${esc(st.title)}</strong>
        ${sections.length ? `<div class="well stack tight"><span class="small quiet">Unlinked from</span>${sections.map((p) => `<div class="row">${ui.icon("doc")}<span class="clip">${esc(p.title)}</span></div>`).join("")}</div>` : ""}
        <div class="row">${ui.btn("Remove", "specs-remove", { kind: "danger", icon: "trash" })}${ui.btn("Keep", "close-dialog")}</div></div>`;
    },
  });
  VC.on("specs-remove", () => {
    const s = VC.state;
    const spec = file(s);
    const [st] = spec.stories.splice(Number(s.ui.dialogArg), 1);
    s.prd.forEach((p) => {
      const kept = p.stories.filter(([id, title]) => id !== spec.id || title !== st.title);
      if (kept.length < p.stories.length && !kept.length) p.sync = "none";
      p.stories = kept;
    });
    if (!spec.stories.length) { s.specs.splice(s.specs.indexOf(spec), 1); s.ui.specFile = (s.specs[0] || {}).id || null; }
    const drift = s.prd.filter((p) => p.sync !== "ok").length;
    VC.project().spine.prd = drift ? ["wait", `${drift} out of step with the specs`] : ["ok", "in step"];
    s.ui.specRule = null;
    s.ui.dialog = null;
    VC.toast(`Removed ${st.title}`);
  });
})();
