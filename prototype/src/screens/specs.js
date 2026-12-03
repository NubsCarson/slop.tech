(() => {
  const { ui, esc } = VC;

  VC.css(`
.specs-check { display: flex; flex-wrap: wrap; align-items: center; gap: 0.75rem 1rem; }
.specs-check > a { flex: 1 1 11rem; display: flex; flex-direction: column; gap: 0.5rem; min-width: 0; color: inherit; }
.specs-check > a:hover { text-decoration: none; }
.specs-bars { display: flex; gap: 0.1875rem; min-width: 0; }
.specs-bars > i { flex: 1; height: 0.25rem; border-radius: 2px; background: var(--border); }
.specs-bars > .ok { background: var(--ok); }
.specs-bars > .run { background: var(--brand); animation: pulse 1.4s ease-in-out infinite; }
.specs-bars > .fail { background: var(--destructive); }
.specs-going { min-width: 9rem; background: linear-gradient(90deg, var(--muted) var(--done), var(--card) var(--done)); }
.specs-now::first-letter { text-transform: uppercase; }
.dot.sim { background: linear-gradient(90deg, var(--ok) 50%, transparent 50%); box-shadow: inset 0 0 0 1.5px var(--ok); }
.specs-remove { color: var(--muted-foreground); }
.specs-grid { display: grid; grid-template-columns: 16rem minmax(0, 1fr); gap: 1.25rem; align-items: start; }
.specs-tree { padding: 0.5rem; }
.specs-rule { border-top: 1px solid var(--border); }
.specs-rule:first-child { border-top: 0; }
.specs-rule > button, .specs-wait { display: flex; align-items: center; gap: 0.75rem; width: 100%; padding: 0.625rem 1rem; border: 0; background: none; text-align: left; }
.specs-rule > button:hover { background: var(--muted); }
.specs-rule > pre { margin: 0 1rem 1rem 2.25rem; }
.specs-kind { color: var(--muted-foreground); }
.specs-diagram { display: block; width: 100%; height: auto; }
.specs-diagram.wide { min-width: 44rem; }
.specs-diagram.tall { display: none; max-width: 24rem; margin-inline: auto; }
.specs-diagram text { font-family: var(--sans); }
.specs-diagram .halo { paint-order: stroke; stroke: var(--card); stroke-width: 4px; stroke-linejoin: round; }
@media (max-width: 60rem) {
  .specs-grid { grid-template-columns: minmax(0, 1fr); }
  .specs-rule > pre { margin-left: 1rem; }
  .specs-diagram.wide { display: none; }
  .specs-diagram.tall { display: block; }
}
@media (prefers-reduced-motion: reduce) { .specs-bars > .run { animation: none; } }
`);

  const STATE = { ok: "proved", sim: "simulated, not proved", run: "being checked", fail: "failing", off: "not checked", wait: "queued" };
  const file = (s) => s.specs.find((f) => f.id === s.ui.specFile) || s.specs[0];
  const rulesOf = (f) => f.stories.flatMap((st) => st.rules);
  const allRules = (s) => s.specs.flatMap(rulesOf);

  /* What a rule constrains, drawn: every state, each step, some reachable state, a guarded move, or every input. */
  const KIND = {
    always: `<circle cx="6" cy="8" r="3.5" fill="currentColor"/><circle cx="22" cy="8" r="3.5" fill="currentColor"/><circle cx="38" cy="8" r="3.5" fill="currentColor"/><path d="M9.5 8h9M25.5 8h9"/>`,
    sometimes: `<circle cx="6" cy="8" r="3.5"/><circle cx="22" cy="8" r="3.5"/><circle cx="38" cy="8" r="3.5" fill="currentColor"/><path d="M9.5 8h9M25.5 8h9" stroke-dasharray="2 3"/>`,
    step: `<circle cx="8" cy="8" r="3.5" fill="currentColor"/><circle cx="36" cy="8" r="3.5" fill="currentColor"/><path d="M12 8h19M28 5l3.5 3-3.5 3"/>`,
    transition: `<circle cx="8" cy="8" r="3.5"/><circle cx="36" cy="8" r="3.5"/><path d="M12 8h19M28 5l3.5 3-3.5 3M20 3v10"/>`,
    law: `<path d="M14 2.5l8 11 8-11M17.3 7h9.4"/>`,
  };
  const kind = (k) => `<svg class="specs-kind" width="44" height="16" viewBox="0 0 44 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" role="img" aria-label="${esc(k)}"><title>${esc(k)}</title>${KIND[k] || ""}</svg>`;

  /* The project's newest check on Runs: a bar per stage, the running or failed stage named. */
  const check = (s) => {
    const r = s.runs[0];
    const at = r.stages.find((x) => x[1] === "run" || x[1] === "fail");
    const passed = r.stages.filter((x) => x[1] === "ok").length;
    const label = `Check ${r.id}: ${passed} of ${r.stages.length} stages passed${at ? `, ${at[0]} ${at[1] === "fail" ? "failed" : at[3]}` : ""}`;
    return `<div class="card specs-check">
      <a href="#runs" data-act="specs-open-run" data-id="${r.id}" aria-label="${esc(label)}" title="${esc(label)}">
        ${at ? `<span class="row tight small" aria-hidden="true">${ui.dot(at[1], at[1] === "run" ? "running" : "failed")}<span class="specs-now">${esc(at[0])}</span><span class="num quiet clip">${esc(at[3])}</span></span>` : ""}
        <span class="specs-bars">${r.stages.map((x) => `<i class="${x[1]}"></i>`).join("")}</span></a>
      ${r.state === "run"
        ? `<button type="button" class="btn specs-going" data-act="specs-open-run" data-id="${r.id}" style="--done:${((passed / r.stages.length) * 100).toFixed(0)}%" aria-label="Checking, ${passed} of ${r.stages.length} stages done">${ui.dot("run", "running")}<span>Checking</span><span class="num quiet">${passed}/${r.stages.length}</span></button>`
        : ui.btn("Run checks", "specs-run", { kind: "primary", icon: "play", data: { id: r.id } })}
    </div>`;
  };

  const tree = (s, spec) => `<nav class="card nav tree specs-tree" aria-label="Specs">${s.specs.map((f) => `<button type="button" data-act="specs-file" data-id="${f.id}"${f === spec ? ' aria-current="page"' : ""}>${ui.icon("spec")}<span class="clip grow">${esc(f.title)}</span>${VC.prd.rules(rulesOf(f))}</button>`).join("")}</nav>`;

  const why = (s, spec) => {
    const sections = spec.prd.map((id) => s.prd.find((p) => p.id === id)).filter(Boolean);
    if (!sections.length) return `<span class="row small quiet">${VC.prd.link(s, null)}<span>No reason</span></span>`;
    return sections.map((p) => `<a class="row small" href="#prd" data-act="specs-why" data-id="${p.id}"><span class="quiet">Why</span>${VC.prd.link(s, p)}<span class="clip">${esc(p.title)}</span></a>`).join("");
  };

  const rule = (s, r, key) => {
    const open = s.ui.specRule === key;
    return `<div class="specs-rule"><button type="button" data-act="specs-rule" data-key="${key}" aria-expanded="${open}">${ui.dot(r.state, STATE[r.state])}<span class="grow">${esc(r.title)}</span>${open ? `<span class="small quiet">${esc(r.kind)}</span>` : ""}${kind(r.kind)}</button>
      ${open ? `<pre class="code">${esc(r.quint)}</pre>` : ""}</div>`;
  };

  const stories = (s, spec) => spec.stories.map((st, si) => `<section class="stack">
      <div class="row between"><h2>${esc(st.title)}</h2>${ui.btn("", "open-dialog", { kind: "ghost icon sm specs-remove", icon: "trash", label: `Remove ${st.title}`, data: { name: "specs-remove", arg: si } })}</div>
      ${st.as ? `<p>${esc(st.as)}</p>` : ""}
      <div class="card flush">${st.rules.map((r, ri) => rule(s, r, `${si}-${ri}`)).join("") || `<div class="specs-wait">${ui.dot("run", "being written")}<span class="quiet">Rules being written</span></div>`}</div>
    </section>`).join("");

  /* A spec's states, drawn twice: a chain left to right for wide screens, a column top to bottom for phones. An edge is colored by the rule that guards it. */
  const COLOR = { ok: "var(--ok)", run: "var(--brand)", fail: "var(--destructive)" };
  const n = (v) => v.toFixed(1);
  const head = (x, y, a, c) => {
    const bx = x - 8 * Math.cos(a), by = y - 8 * Math.sin(a), nx = -4 * Math.sin(a), ny = 4 * Math.cos(a);
    return `<polygon points="${n(x)},${n(y)} ${n(bx + nx)},${n(by + ny)} ${n(bx - nx)},${n(by - ny)}" fill="${c}"/>`;
  };
  const line = (path, c) => `<path d="${path}" stroke="${c}" stroke-width="1.5"/>`;
  const box = (x, y, w, h, name) => `<rect x="${n(x)}" y="${n(y)}" width="${w}" height="${h}" rx="8" fill="var(--card)" stroke="var(--input)" stroke-width="1.25"/><text x="${n(x + w / 2)}" y="${n(y + h / 2 + 4.5)}" text-anchor="middle" font-size="13" font-weight="500" fill="currentColor">${esc(name)}</text>`;
  /* A label and its guard, on one line or stacked. */
  const words = (x, y, e, anchor = "middle", stacked = false, cls = "") => {
    const guard = e.guard ? `[${esc(e.guard)}]` : "";
    const name = `<tspan font-weight="500">${esc(e.label)}</tspan>`;
    if (stacked) return `<text class="${cls}" x="${n(x)}" y="${n(y)}" text-anchor="${anchor}" font-size="12" fill="currentColor">${name}${guard ? `<tspan x="${n(x)}" dy="14" fill="var(--muted-foreground)">${guard}</tspan>` : ""}</text>`;
    return `<text class="${cls}" x="${n(x)}" y="${n(y)}" text-anchor="${anchor}" font-size="12" fill="currentColor">${name}${guard ? `<tspan fill="var(--muted-foreground)"> ${guard}</tspan>` : ""}</text>`;
  };

  const wide = (d, colorOf, label) => {
    const W = 760, NW = 104, NH = 40, GAP = 100, TOP = 100, CY = TOP + NH / 2, BOT = TOP + NH;
    const x0 = (W - d.states.length * NW - (d.states.length - 1) * GAP) / 2;
    const left = (i) => x0 + i * (NW + GAP);
    const cx = (i) => left(i) + NW / 2;
    const curved = (e) => e.below || Math.abs(e.to - e.from) > 1 || (e.to < e.from && d.edges.some((o) => o.from === e.to && o.to === e.from));
    const edge = (e) => {
      const c = colorOf(e);
      if (e.from === e.to) {
        const x = cx(e.from);
        return `${line(`M${n(x - 16)} ${TOP}C${n(x - 36)} ${TOP - 52} ${n(x + 36)} ${TOP - 52} ${n(x + 17)} ${TOP - 5}`, c)}${head(x + 16, TOP, Math.atan2(52, -20), c)}${words(x, TOP - 48, e)}`;
      }
      const dir = e.to > e.from ? 1 : -1;
      if (!curved(e)) {
        const x1 = dir > 0 ? left(e.from) + NW : left(e.from), x2 = dir > 0 ? left(e.to) : left(e.to) + NW;
        return `${line(`M${n(x1)} ${CY}H${n(x2 - dir * 6)}`, c)}${head(x2, CY, dir > 0 ? 0 : Math.PI, c)}${words((x1 + x2) / 2, CY - 9, { label: e.label })}${e.guard ? words((x1 + x2) / 2, CY + 19, { label: "", guard: e.guard }) : ""}`;
      }
      const side = e.below ? 1 : -1, y = e.below ? BOT : TOP;
      const x1 = cx(e.from) + dir * 20, x2 = cx(e.to) - dir * 20, mx = (x1 + x2) / 2, a = Math.atan2(-side * 64, x2 - mx);
      return `${line(`M${n(x1)} ${y}Q${n(mx)} ${y + side * 64} ${n(x2 - 5 * Math.cos(a))} ${n(y - 5 * Math.sin(a))}`, c)}${head(x2, y, a, c)}${words(mx, y + side * 32 + (e.below ? 18 : -8), e)}`;
    };
    const above = d.edges.some((e) => e.from === e.to || (curved(e) && !e.below));
    const below = d.edges.some((e) => e.below);
    const yMin = above ? 34 : d.start ? TOP - 32 : TOP - 12, yMax = below ? BOT + 62 : BOT + 12;
    const sx = cx(d.start), sl = left(0);
    const start = d.start ? `<circle cx="${n(sx)}" cy="${TOP - 24}" r="4" fill="currentColor"/>${line(`M${n(sx)} ${TOP - 20}V${TOP - 6}`, "currentColor")}${head(sx, TOP, Math.PI / 2, "currentColor")}`
      : `<circle cx="${n(sl - 17)}" cy="${CY}" r="4" fill="currentColor"/>${line(`M${n(sl - 13)} ${CY}H${n(sl - 6)}`, "currentColor")}${head(sl, CY, 0, "currentColor")}`;
    return `<svg class="specs-diagram wide" viewBox="0 ${yMin} ${W} ${yMax - yMin}" fill="none" stroke-linecap="round" role="img" aria-label="${esc(label)}">
      ${d.edges.map(edge).join("")}${start}${d.states.map((name, i) => box(left(i), TOP, NW, NH, name)).join("")}</svg>`;
  };

  /* The column: the next state straight down with its label beside the arrow, a move that stays on the right of its box, a jump back or ahead curving round the left. */
  const tall = (d, colorOf, label) => {
    const W = 372, L = 116, NW = 108, NH = 40, GAP = 76, TOP = 30, R = L + NW, X = L + NW / 2;
    const top = (i) => TOP + i * (NH + GAP);
    const cy = (i) => top(i) + NH / 2;
    const edge = (e) => {
      const c = colorOf(e);
      if (e.from === e.to) {
        const y = cy(e.from);
        return `${line(`M${R} ${y - 10}C${R + 40} ${y - 26} ${R + 40} ${y + 26} ${R + 6} ${y + 11.5}`, c)}${head(R, y + 10, Math.atan2(-15, -36), c)}${words(R + 40, y - 3, e, "start", true)}`;
      }
      if (e.to === e.from + 1) {
        const y1 = top(e.from) + NH, y2 = top(e.to);
        return `${line(`M${X} ${y1}V${y2 - 6}`, c)}${head(X, y2, Math.PI / 2, c)}${words(X + 10, (y1 + y2) / 2 - 3, e, "start", true)}`;
      }
      const span = Math.abs(e.to - e.from), k = span > 1 ? 10 : -10, bulge = span > 1 ? 76 : 48;
      const y1 = cy(e.from) + k, y2 = cy(e.to) + k, mid = (y1 + y2) / 2, a = Math.atan2(y2 - mid, 2 * bulge);
      return `${line(`M${L} ${y1}Q${L - 2 * bulge} ${n(mid)} ${n(L - 5 * Math.cos(a))} ${n(y2 - 5 * Math.sin(a))}`, c)}${head(L, y2, a, c)}${words(L - bulge, mid - 3, e, "middle", true, "halo")}`;
    };
    const start = d.start ? `<circle cx="${R + 22}" cy="${cy(d.start)}" r="4" fill="currentColor"/>${line(`M${R + 18} ${cy(d.start)}H${R + 6}`, "currentColor")}${head(R, cy(d.start), Math.PI, "currentColor")}`
      : `<circle cx="${X}" cy="${TOP - 22}" r="4" fill="currentColor"/>${line(`M${X} ${TOP - 18}V${TOP - 6}`, "currentColor")}${head(X, TOP, Math.PI / 2, "currentColor")}`;
    const H = top(d.states.length - 1) + NH + 12;
    return `<svg class="specs-diagram tall" viewBox="0 0 ${W} ${H}" fill="none" stroke-linecap="round" role="img" aria-label="${esc(label)}">
      ${d.edges.map(edge).join("")}${start}${d.states.map((name, i) => box(L, top(i), NW, NH, name)).join("")}</svg>`;
  };

  const diagram = (spec) => {
    const d = spec.diagram || { states: [spec.title], start: 0, edges: [] };
    const ruleOf = (e) => e.rule && spec.stories[e.rule[0]] && spec.stories[e.rule[0]].rules[e.rule[1]];
    const colorOf = (e) => (ruleOf(e) && COLOR[ruleOf(e).state]) || "var(--input)";
    const label = `${spec.title} states: ${d.states.join(", ")}. ${d.edges.map((e) => `${d.states[e.from]} to ${d.states[e.to]}: ${e.label}${e.guard ? ` when ${e.guard}` : ""}${ruleOf(e) ? `, ${STATE[ruleOf(e).state]}` : ""}`).join("; ")}`;
    return `<div class="card scroll-x">${wide(d, colorOf, label)}${tall(d, colorOf, label)}</div>`;
  };

  VC.screen("specs", {
    shell: "project", title: "Specs",
    render: (s) => {
      const spec = file(s);
      if (!spec) return `<div class="page"><div class="card row">${ui.dot("off", "no stories")}<span class="grow">No stories yet</span>${ui.btn("Open the PRD", null, { go: "prd", size: "sm", icon: "doc" })}</div></div>`;
      return `<div class="page">
        ${s.runs.length ? check(s) : ""}
        <div class="specs-grid">${tree(s, spec)}
          <div class="stack loose">
            <div class="row between wrap"><div class="row wrap loose"><h1>${esc(spec.title)}</h1>${why(s, spec)}</div>${ui.seg("ui.specView", [["stories", "Stories", "spec"], ["states", "States", "branch"]], { label: "View" })}</div>
            ${s.ui.specView === "states" ? diagram(spec) : stories(s, spec)}
          </div></div>
      </div>`;
    },
  });

  VC.on("specs-file", (el) => { VC.state.ui.specFile = el.dataset.id; VC.state.ui.specRule = null; });
  VC.on("specs-rule", (el) => {
    const u = VC.state.ui;
    u.specRule = u.specRule === el.dataset.key ? null : el.dataset.key;
  });
  VC.on("specs-why", (el) => { VC.state.ui.prdSection = el.dataset.id; VC.state.ui.prdEdit = false; VC.go("prd"); });
  VC.on("specs-open-run", (el) => { Object.assign(VC.state.ui, { run: el.dataset.id, runsTab: "checks" }); VC.go("runs"); });

  /* What the spine says about the rules: checking while any is, else how many are proved. A simulated rule stays simulated until it has a proof. */
  const standing = (s) => {
    const rules = allRules(s);
    const ok = rules.filter((r) => r.state === "ok").length;
    if (rules.some((r) => r.state === "run")) return ["run", "checking"];
    if (rules.some((r) => r.state === "fail")) return ["fail", "a rule is failing"];
    return ok === rules.length ? ["ok", "all proved"] : ["ok", `${ok} of ${rules.length} proved`];
  };

  /* Run checks re-runs the newest check on Runs, and every rule with a proof to find is checked again. */
  VC.on("specs-run", (el) => {
    const s = VC.state;
    VC.act("runs-rerun", { id: el.dataset.id });
    allRules(s).forEach((r) => { if (r.state !== "sim") r.state = "run"; });
    VC.project().spine.specs = standing(s);
  });
  VC.tick((s) => {
    const p = s.projects.find((x) => x.id === s.here);
    const r = s.runs[0];
    if (!p || !r || r.state === "run") return;
    const checking = allRules(s).filter((x) => x.state === "run");
    checking.forEach((x) => { x.state = r.state === "ok" ? "ok" : "off"; });
    const now = standing(s);
    if (!checking.length && String(now) === String(p.spine.specs)) return;
    p.spine.specs = now;
    if (checking.length && VC.current() === "specs") VC.toast(r.state === "ok" ? `${ui.plural(checking.length, "rule")} proved` : `Check ${r.id} did not pass`);
    VC.render();
  }, { each: true });

  VC.dialog("specs-remove", {
    title: "Remove story",
    render: (s) => {
      const spec = file(s);
      const st = spec.stories[Number(s.ui.dialogArg)];
      const sections = s.prd.filter((p) => p.stories.some(([id, title]) => id === spec.id && title === st.title));
      return `<div class="stack"><strong>${esc(st.title)}</strong>
        ${sections.length ? `<div class="well stack tight"><span class="small quiet">Unlinked from</span>${sections.map((p) => `<div class="row">${ui.icon("doc")}<span class="clip">${esc(p.title)}</span></div>`).join("")}</div>` : ""}
        <div class="row">${ui.confirm("Remove", "specs-remove", { key: "deletes", icon: "trash", data: { i: s.ui.dialogArg }, what: `Remove ${st.title}` })}${ui.btn("Keep", "close-dialog")}</div></div>`;
    },
  });
  VC.on("specs-remove", (el) => {
    const s = VC.state;
    const spec = file(s);
    const [st] = spec.stories.splice(Number(el.dataset.i), 1);
    s.prd.forEach((p) => {
      const kept = p.stories.filter(([id, title]) => id !== spec.id || title !== st.title);
      if (kept.length < p.stories.length && !kept.length) p.sync = "none";
      p.stories = kept;
    });
    if (!spec.stories.length) { s.specs.splice(s.specs.indexOf(spec), 1); s.ui.specFile = (s.specs[0] || {}).id || null; }
    VC.prd.restep(s);
    s.ui.specRule = null;
    s.ui.dialog = null;
    VC.toast(`Removed ${st.title}`);
  });
})();
