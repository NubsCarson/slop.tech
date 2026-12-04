(() => {
  const { ui, esc } = VC;

  Object.assign(VC_SEED.ui, { prdDraft: null, prdEdit: null, prdRule: null, prdOpen: {} });
  VC.css(`
.view > .page.prd-page { max-width: 64rem; container-type: inline-size; gap: 0; }
.prd-row { display: grid; grid-template-columns: minmax(0, 48rem); justify-content: center; column-gap: 2rem; }
.prd-head { padding-bottom: 1.5rem; }
.prd-head > div { display: flex; justify-content: flex-end; align-items: center; gap: 1rem; }
.prd-head .prd-jump { margin-right: auto; }
.prd-sec { grid-template-areas: "head" "note" "text" "stories"; padding-block: 1.5rem; scroll-margin-top: 1rem; }
.prd-sec:first-of-type { padding-top: 0.5rem; }
.prd-sec > .prd-title { grid-area: head; display: flex; align-items: center; gap: 0.5rem; min-width: 0; }
.prd-sec > .prd-text { grid-area: text; font-size: 0.9375rem; line-height: 1.7; margin-top: 0.5rem; cursor: text; }
.prd-sec > .prd-text.empty { color: var(--muted-foreground); }
.prd-sec > .prd-note { grid-area: note; margin-top: 0.75rem; }
.prd-sec > .prd-stories { grid-area: stories; margin-top: 1.25rem; }
.prd-sec > form { grid-area: head; }
.prd-sec[aria-current="true"] { box-shadow: inset 2px 0 0 var(--brand); padding-left: 1rem; margin-left: -1rem; }
.prd-pencil { opacity: 0; color: var(--muted-foreground); }
.prd-sec:hover .prd-pencil, .prd-pencil:focus-visible { opacity: 1; }
@media (hover: none) { .prd-pencil { opacity: 1; } }
.prd-note { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem 0.75rem; font-size: 0.8125rem; }
.prd-note ul { flex-basis: 100%; display: flex; flex-direction: column; gap: 0.25rem; color: var(--muted-foreground); }
.prd-note li { display: flex; gap: 0.375rem; align-items: flex-start; }
.prd-note li svg { margin-top: 0.1875rem; color: var(--ok); }
.prd-note a { color: var(--foreground); }
@container (min-width: 62rem) {
  .prd-row { grid-template-columns: minmax(0, 48rem) 14rem; }
  .prd-sec { grid-template-areas: "head note" "text note" "stories note"; grid-template-rows: auto auto 1fr; }
  .prd-sec > form { grid-area: auto; grid-column: 1; grid-row: 1 / 3; }
  .prd-sec > .prd-note { flex-direction: column; flex-wrap: nowrap; align-items: flex-start; margin-top: 0.25rem; padding-left: 1rem; border-left: 1px solid var(--border); align-self: start; }
}
.prd-stories { border: 1px solid var(--border); border-radius: var(--radius); background: var(--card); }
.prd-story { border-top: 1px solid var(--border); }
.prd-story:first-child { border-top: 0; }
.prd-story-head { display: flex; align-items: center; gap: 0.75rem; padding: 0.25rem 0.5rem 0.25rem 1rem; min-height: 2.75rem; }
.prd-story-head > button.plain { display: flex; align-items: center; gap: 0.625rem; flex: 1 1 auto; min-width: 0; padding: 0.5rem 0; }
.prd-story-head > button.plain::before { content: ""; width: 0.375rem; height: 0.375rem; flex: none; border-right: 1.5px solid var(--muted-foreground); border-bottom: 1.5px solid var(--muted-foreground); transform: rotate(-45deg); transition: transform var(--fast); }
.prd-story-head > button[aria-expanded="true"]::before { transform: rotate(45deg); }
.prd-count { display: inline-flex; align-items: center; gap: 0.25rem; font-size: 0.8125rem; white-space: nowrap; }
.prd-story-body { display: flex; flex-direction: column; gap: 1rem; padding: 0 1rem 1rem 2rem; }
.prd-rules > li > button { display: flex; align-items: flex-start; gap: 0.75rem; width: 100%; padding: 0.4375rem 0; border: 0; background: none; text-align: left; color: inherit; }
.prd-rules > li > button > .dot { margin-top: 0.4375rem; }
.prd-rules > li > button:hover > .grow { text-decoration: underline; text-decoration-color: var(--border); }
.prd-rules pre { margin: 0.25rem 0 0.5rem 1.25rem; }
.prd-loose { padding-top: 2.5rem; }
.prd-loose .prd-story-head { flex-wrap: wrap; row-gap: 0; padding-right: 1rem; }
.prd-loose .prd-story-head > span.grow { flex: 1 1 8rem; padding: 0.5rem 0; }
.prd-loose .prd-acts { display: flex; align-items: center; gap: 0.5rem; margin-left: auto; padding-bottom: 0.25rem; }
.dot.sim { background: linear-gradient(90deg, var(--ok) 50%, transparent 50%); box-shadow: inset 0 0 0 1.5px var(--ok); }
.prd-diagram { display: block; width: 100%; height: auto; }
.prd-diagram.wide { min-width: 40rem; }
.prd-diagram.tall { display: none; max-width: 24rem; margin-inline: auto; }
.prd-diagram text { font-family: var(--sans); }
.prd-diagram .halo { paint-order: stroke; stroke: var(--card); stroke-width: 4px; stroke-linejoin: round; }
@media (max-width: 60rem) { .prd-diagram.wide { display: none; } .prd-diagram.tall { display: block; } }
@media (max-width: 767px) {
  .prd-head { padding-bottom: 0.5rem; }
  .prd-sec { padding-block: 1.5rem; }
  .prd-story-body { padding-left: 1rem; }
  .prd-sec[aria-current="true"] { padding-left: 0.75rem; margin-left: -0.75rem; }
}
`);

  const RULE = { ok: "proved", sim: "tested on simulated runs, not proved", fail: "failing", off: "not checked", wait: "not checked" };
  const THREAD = { working: ["run", "Working"], waiting: ["wait", "Waiting on you"], review: ["wait", "Ready for review"] };
  const HAND_IN = 8;
  const SETTLE = 4;

  const linked = (s, sec) => sec.stories.map(([id, title]) => {
    const spec = s.specs.find((f) => f.id === id);
    const at = spec ? spec.stories.findIndex((x) => x.title === title) : -1;
    return at >= 0 && { spec, story: spec.stories[at], at };
  }).filter(Boolean);
  const loose = (s) => s.specs.flatMap((spec) => spec.stories.map((story, at) => ({ spec, story, at })))
    .filter(({ spec, story }) => !s.prd.some((p) => p.stories.some(([id, title]) => id === spec.id && title === story.title)));
  const merged = (t) => t.state === "done" && /^Merged/.test(t.summary);
  const threadOf = (s, sec) => s.threads.find((t) => t.prd === sec.id && THREAD[t.state]);
  const incoming = (s, sec) => (sec.sync === "spec" || sec.sync === "both" ? linked(s, sec).flatMap(({ story }) => story.rules.map((r) => r.title)).filter((title) => !sec.body.includes(title)) : []);
  const keyOf = (spec, story) => `${spec.id}:${story.title}`;

  const branched = (s, r) => !!r.thread && (s.threads.find((t) => t.id === r.thread) || {}).state === "review";
  const checks = (s, r) => r.checking && !branched(s, r);
  const count = (s, rules) => {
    const ok = rules.filter((r) => r.state === "ok").length;
    const fail = rules.filter((r) => r.state === "fail").length;
    const checking = rules.some((r) => checks(s, r));
    const branch = rules.filter((r) => branched(s, r)).length;
    const lead = fail ? `<span class="tone-fail nowrap">${fail} failing ·</span>` : checking ? ui.dot("run", "Checking") : branch ? `<span class="nowrap">${branch} proved on the branch ·</span>` : ok === rules.length ? `<span class="tone-ok">${ui.icon("check", 14)}</span>` : "";
    return `<span class="prd-count quiet">${lead}${checking ? `<span class="nowrap">Checking ·</span>` : ""}<span class="num">${ok} of ${rules.length}</span> proved</span>`;
  };

  const COLOR = { ok: "var(--ok)", run: "var(--brand)", fail: "var(--destructive)" };
  const n = (v) => v.toFixed(1);
  const head = (x, y, a, c) => {
    const bx = x - 8 * Math.cos(a), by = y - 8 * Math.sin(a), nx = -4 * Math.sin(a), ny = 4 * Math.cos(a);
    return `<polygon points="${n(x)},${n(y)} ${n(bx + nx)},${n(by + ny)} ${n(bx - nx)},${n(by - ny)}" fill="${c}"/>`;
  };
  const line = (path, c) => `<path d="${path}" stroke="${c}" stroke-width="1.5"/>`;
  const box = (x, y, w, h, name) => `<rect x="${n(x)}" y="${n(y)}" width="${w}" height="${h}" rx="8" fill="var(--card)" stroke="var(--input)" stroke-width="1.25"/><text x="${n(x + w / 2)}" y="${n(y + h / 2 + 4.5)}" text-anchor="middle" font-size="13" font-weight="500" fill="currentColor">${esc(name)}</text>`;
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
    return `<svg class="prd-diagram wide" viewBox="0 ${yMin} ${W} ${yMax - yMin}" fill="none" stroke-linecap="round" role="img" aria-label="${esc(label)}">
      ${d.edges.map(edge).join("")}${start}${d.states.map((name, i) => box(left(i), TOP, NW, NH, name)).join("")}</svg>`;
  };

  const tall = (d, colorOf, label) => {
    const W = 372, L = 116, NW = 108, NH = 40, GAP = 76, TOP = 30, R = L + NW, X = L + NW / 2;
    const top = (i) => TOP + i * (NH + GAP);
    const cy = (i) => top(i) + NH / 2;
    const edge = (e) => {
      const c = colorOf(e);
      if (e.from === e.to) {
        const y = cy(e.from);
        return [`${line(`M${R} ${y - 10}C${R + 40} ${y - 26} ${R + 40} ${y + 26} ${R + 6} ${y + 11.5}`, c)}${head(R, y + 10, Math.atan2(-15, -36), c)}`, words(R + 40, y - 3, e, "start", true)];
      }
      if (e.to === e.from + 1) {
        const y1 = top(e.from) + NH, y2 = top(e.to);
        return [`${line(`M${X} ${y1}V${y2 - 6}`, c)}${head(X, y2, Math.PI / 2, c)}`, words(X + 10, (y1 + y2) / 2 - 3, e, "start", true)];
      }
      const span = Math.abs(e.to - e.from), k = span > 1 ? 10 : -10, bulge = span > 1 ? 76 : 48;
      const y1 = cy(e.from) + k, y2 = cy(e.to) + k, mid = (y1 + y2) / 2, a = Math.atan2(y2 - mid, 2 * bulge);
      return [`${line(`M${L} ${y1}Q${L - 2 * bulge} ${n(mid)} ${n(L - 5 * Math.cos(a))} ${n(y2 - 5 * Math.sin(a))}`, c)}${head(L, y2, a, c)}`, words(L - bulge, mid - 3, e, "middle", true, "halo")];
    };
    const start = d.start ? `<circle cx="${R + 22}" cy="${cy(d.start)}" r="4" fill="currentColor"/>${line(`M${R + 18} ${cy(d.start)}H${R + 6}`, "currentColor")}${head(R, cy(d.start), Math.PI, "currentColor")}`
      : `<circle cx="${X}" cy="${TOP - 22}" r="4" fill="currentColor"/>${line(`M${X} ${TOP - 18}V${TOP - 6}`, "currentColor")}${head(X, TOP, Math.PI / 2, "currentColor")}`;
    const H = top(d.states.length - 1) + NH + 12;
    const drawn = d.edges.map(edge);
    return `<svg class="prd-diagram tall" viewBox="0 0 ${W} ${H}" fill="none" stroke-linecap="round" role="img" aria-label="${esc(label)}">
      ${drawn.map(([path]) => path).join("")}${drawn.map(([, text]) => text).join("")}${start}${d.states.map((name, i) => box(L, top(i), NW, NH, name)).join("")}</svg>`;
  };

  const diagram = (spec) => {
    const d = spec.diagram || { states: [spec.title], start: 0, edges: [] };
    const ruleOf = (e) => e.rule && spec.stories[e.rule[0]] && spec.stories[e.rule[0]].rules[e.rule[1]];
    const colorOf = (e) => (ruleOf(e) && COLOR[ruleOf(e).state]) || "var(--input)";
    const label = `${spec.title} states: ${d.states.join(", ")}. ${d.edges.map((e) => `${d.states[e.from]} to ${d.states[e.to]}: ${e.label}${e.guard ? ` when ${e.guard}` : ""}${ruleOf(e) ? `, ${RULE[ruleOf(e).state]}` : ""}`).join("; ")}`;
    return `<div class="scroll-x">${wide(d, colorOf, label)}${tall(d, colorOf, label)}</div>`;
  };

  const rules = (s, spec, story, at) => `<ul class="prd-rules">${story.rules.map((r, i) => {
    const key = `${spec.id}:${at}:${i}`;
    const open = s.ui.prdRule === key || s.ui.prdRule === r.title;
    return `<li><button type="button" data-act="prd-rule" data-key="${esc(key)}" aria-expanded="${open}">${branched(s, r) ? ui.dot("ok", "proved on the branch") : checks(s, r) && r.state === "off" ? ui.dot("run", "Checking") : ui.dot(r.state, RULE[r.state])}<span class="grow">${esc(r.title)}</span>${branched(s, r) ? `<span class="small quiet">Proved on the branch · Merge to apply</span>` : checks(s, r) ? `<span class="small quiet nowrap">Checking</span>` : ""}</button>${open ? `<pre class="code">${esc(r.quint)}</pre>` : ""}</li>`;
  }).join("") || `<li class="row small quiet">${ui.dot("run", "being written")}<span>Rules being written</span></li>`}</ul>`;

  const storyMenu = (key, title, extra = []) => ui.menu(`prd-story-${key}`, {
    kind: "btn ghost icon sm", button: ui.icon("more"), label: `More for ${title}`,
    items: [...extra, { label: "Remove story", act: "open-dialog", data: { name: "prd-remove-story", arg: key }, danger: true }],
  });

  const story = (s, { spec, story: st, at }, auto) => {
    const key = keyOf(spec, st);
    const open = s.ui.prdOpen[key] ?? auto(spec, st);
    return `<li class="prd-story">
      <div class="prd-story-head"><button type="button" class="plain" data-act="prd-story" data-key="${esc(key)}" data-was="${open}" aria-expanded="${open}"><span class="clip grow">${esc(st.title)}</span>${count(s, st.rules)}</button>${VC.may("build") ? storyMenu(key, st.title) : ""}</div>
      ${open ? `<div class="prd-story-body">${st.as ? `<p class="quiet">${esc(st.as)}</p>` : ""}${rules(s, spec, st, at)}${ui.disclosure(`prd-diagram-${spec.id}-${at}`, "Diagram", diagram(spec))}</div>` : ""}
    </li>`;
  };

  const note = (s, sec) => {
    const t = threadOf(s, sec);
    const act = (html) => (VC.may("build") ? html : "");
    if (t) {
      return `<div class="prd-note"><a class="row" href="#chat/${t.id}" data-go="chat/${t.id}">${ui.dot(...THREAD[t.state])}<span>${esc(t.title)}</span></a>
        ${t.state === "review" && VC.may("build") ? ui.btn("Merge", "prd-merge", { kind: "primary", size: "sm", data: { id: t.id } }) : ""}</div>`;
    }
    const stale = `${sec.stories.length > 1 ? "Stories" : "Story"} out of date`;
    if (sec.sync === "prd") return `<div class="prd-note"><span class="row">${ui.dot("wait", stale)}<span>${stale}</span></span>${act(ui.btn("Send to an agent", "prd-start", { size: "sm", data: { id: sec.id } }))}</div>`;
    if (sec.sync === "spec" || sec.sync === "both") {
      const adds = incoming(s, sec);
      const both = sec.sync === "both";
      return `<div class="prd-note">${both ? `<span class="row">${ui.dot("wait", stale)}<span>${stale}</span></span>` : ""}<span class="row">${ui.dot("wait", "PRD out of date")}<span>PRD out of date</span></span>
        ${adds.length ? `<ul aria-label="In the stories, not in the PRD">${adds.map((x) => `<li>${ui.icon("plus", 12)}<span>${esc(x)}</span></li>`).join("")}</ul>` : ""}
        ${act(`<div class="row wrap">${both ? ui.btn("Send to an agent", "prd-start", { size: "sm", data: { id: sec.id } }) : ""}${ui.btn("Add to the PRD", "prd-add-to", { size: "sm", data: { id: sec.id } })}</div>`)}</div>`;
    }
    if (sec.sync === "none" && !sec.fresh) return `<div class="prd-note"><span class="row">${ui.dot("off", "no story")}<span>No story yet</span></span>${act(ui.btn("Write the story", "prd-start", { size: "sm", data: { id: sec.id } }))}</div>`;
    return "";
  };

  const editor = (s, sec) => {
    const d = s.ui.prdDraft || sec;
    return `<form class="stack" data-submit="prd-save" data-id="${sec.id}">
      <label class="sr" for="prd-title">Section title</label><input class="input" id="prd-title" data-model="ui.prdDraft.title" value="${esc(d.title)}" placeholder="Title" style="font-weight:600;font-size:1rem">
      <label class="sr" for="prd-body">Section text</label><textarea class="textarea" id="prd-body" rows="5" data-model="ui.prdDraft.body">${esc(d.body)}</textarea>
      <div class="row"><button type="submit" class="btn primary sm"><span>Save</span></button>${ui.btn("Cancel", "prd-cancel", { kind: "ghost", size: "sm" })}
        ${sec.fresh ? "" : `<span class="right">${ui.btn("Remove section", "open-dialog", { kind: "ghost danger", size: "sm", data: { name: "prd-remove", arg: sec.id } })}</span>`}</div>
    </form>`;
  };

  const section = (s, sec, routed) => {
    const editing = s.ui.prdEdit === sec.id;
    const stories = linked(s, sec);
    const wanted = routed === sec.id && s.ui.prdStory;
    const auto = (spec, st) => (routed === sec.id ? !wanted || wanted === st.title || wanted === spec.id : sec.sync !== "ok" || st.rules.some((r) => r.state === "fail" || (checks(s, r) && r.state === "off")));
    return `<section class="prd-row prd-sec" id="prd-${sec.id}" aria-labelledby="prd-h-${sec.id}"${routed === sec.id ? ' aria-current="true"' : ""}>
      ${editing ? editor(s, sec) : `<div class="prd-title"><h2 id="prd-h-${sec.id}">${esc(sec.title)}</h2>${VC.may("build") ? ui.btn("", "prd-edit", { kind: "ghost icon sm prd-pencil", icon: "pencil", label: `Edit ${sec.title}`, data: { id: sec.id } }) : ""}</div>
        <p class="prd-text${sec.body ? "" : " empty"}"${VC.may("build") ? ` data-act="prd-edit" data-id="${sec.id}"` : ' style="cursor:auto"'}>${esc(sec.body)}</p>`}
      ${note(s, sec)}
      ${stories.length ? `<ul class="prd-stories" aria-label="Stories">${stories.map((x) => story(s, x, auto)).join("")}</ul>` : ""}
    </section>`;
  };

  const unlinked = (s) => {
    const list = loose(s);
    if (!list.length) return "";
    return `<section class="prd-row prd-loose" aria-labelledby="prd-loose"><div class="stack">
      <h2 id="prd-loose">Stories with no PRD section</h2>
      <ul class="prd-stories">${list.map(({ spec, story: st }) => {
        const key = keyOf(spec, st);
        return `<li class="prd-story"><div class="prd-story-head"><span class="clip grow">${esc(st.title)}</span>${count(s, st.rules)}
          ${VC.may("build") ? `<span class="prd-acts">${ui.menu(`prd-link-${key}`, { kind: "btn sm", button: "Link to a section", items: s.prd.map((p) => ({ label: p.title, act: "prd-link", data: { key, id: p.id } })) })}
          ${ui.btn("Remove", "open-dialog", { kind: "ghost danger", size: "sm", data: { name: "prd-remove-story", arg: key } })}</span>` : ""}</div></li>`;
      }).join("")}</ul></div></section>`;
  };

  VC.screen("prd", {
    shell: "project", title: "PRD",
    enter: (s, r) => {
      Object.assign(s.ui, { prdOpen: {}, prdRule: r.params.rule || null });
      if (!r.seg) { s.ui.prdStory = null; return; }
      s.ui.prdSection = r.seg;
      if (r.params.story) s.ui.prdStory = r.params.story;
      s.ui.reveal = `prd-${r.seg}`;
    },
    render: (s) => {
      const routed = VC.route().seg;
      const behind = s.prd.filter((x) => x.sync === "prd" || x.sync === "spec" || x.sync === "both");
      const jump = behind.length && !routed ? `<button type="button" class="plain link small prd-jump" data-act="prd-jump" data-id="${behind[0].id}">${ui.plural(behind.length, "section")} out of date ↓</button>` : "";
      return `<div class="page narrow prd-page">
        <div class="prd-row prd-head"><div>${jump}${VC.may("build") ? ui.btn("Add section", "prd-add", { kind: "ghost", size: "sm", icon: "plus" }) : ui.readOnly()}</div></div>
        ${s.prd.map((sec) => section(s, sec, routed)).join("")}
        ${unlinked(s)}
      </div>`;
    },
  });

  const sectionOf = (s, id) => s.prd.find((x) => x.id === id);

  VC.on("prd-jump", (el) => { VC.state.ui.reveal = `prd-${el.dataset.id}`; });
  VC.on("prd-story", (el) => { VC.state.ui.prdOpen[el.dataset.key] = el.dataset.was !== "true"; });
  VC.on("prd-rule", (el) => {
    const u = VC.state.ui;
    u.prdRule = u.prdRule === el.dataset.key ? null : el.dataset.key;
  });
  VC.on("prd-edit", (el) => {
    const u = VC.state.ui;
    if (!VC.may("build")) return;
    if (u.prdEdit === el.dataset.id) return;
    if (u.prdEdit) close(VC.state);
    const sec = sectionOf(VC.state, el.dataset.id);
    Object.assign(u, { prdEdit: sec.id, prdDraft: { title: sec.title, body: sec.body }, focus: el.tagName === "P" ? "prd-body" : "prd-title" });
  });
  const close = (s) => {
    s.prd = s.prd.filter((x) => !(x.fresh && x.id === s.ui.prdEdit));
    Object.assign(s.ui, { prdEdit: null, prdDraft: null });
  };
  VC.on("prd-cancel", () => close(VC.state));
  let added = 0;
  VC.on("prd-add", () => {
    const s = VC.state;
    if (!VC.may("build")) return;
    if (s.ui.prdEdit) close(s);
    const sec = { id: `added-${++added}`, title: "", sync: "none", stories: [], body: "", fresh: true };
    s.prd.push(sec);
    Object.assign(s.ui, { prdEdit: sec.id, prdDraft: { title: "", body: "" }, focus: "prd-title" });
  });
  VC.on("prd-save", (el) => {
    const s = VC.state;
    const sec = sectionOf(s, el.dataset.id);
    const d = s.ui.prdDraft;
    const title = d.title.trim();
    if (!title) { VC.toast("Give the section a title"); s.ui.focus = "prd-title"; return; }
    const body = d.body.trim();
    const ahead = sec.stories.length > 0 && (title !== sec.title || body !== sec.body);
    if (ahead) { sec.was ??= sec.body; sec.sync = sec.sync === "spec" || sec.sync === "both" ? "both" : "prd"; }
    Object.assign(sec, { title, body });
    delete sec.fresh;
    Object.assign(s.ui, { prdEdit: null, prdDraft: null });
    VC.toast(ahead ? `Saved. ${sec.stories.length > 1 ? "Stories" : "Story"} out of date` : "Saved");
  });

  VC.on("prd-start", (el) => {
    const s = VC.state;
    const sec = sectionOf(s, el.dataset.id);
    if (!VC.may("build")) return;
    if (VC.project().capPaused) { VC.toast(`${VC.pauseWord(VC.state, VC.project())}. Nothing new starts`); return; }
    const title = sec.stories.length ? `Update the story: ${sec.title}` : `Write the story: ${sec.title}`;
    const opening = sec.stories.length ? `Reading "${sec.title}" in the PRD and rewriting the rules it changes.` : `Writing a story and its rules from "${sec.title}" in the PRD.`;
    VC.startThread(s, { title, branch: `prd-${sec.id}`, summary: opening, messages: [{ from: "agent", text: opening }], prd: sec.id });
    VC.toast("Sent to an agent");
  });

  const sentences = (text) => (text.match(/[^.?!]+[.?!]?/g) || []).map((x) => x.trim().replace(/[.?!]$/, "")).filter(Boolean);
  const STOP = new Set(["a", "an", "the", "and", "or", "of", "to", "by", "it", "is", "be", "can", "when", "its", "on", "in", "at", "for", "with", "as", "i", "so", "that", "my", "want"]);
  const wordsOf = (text) => new Set((text.toLowerCase().match(/[a-z]+/g) || []).filter((w) => !STOP.has(w)));
  const shared = (a, text) => [...wordsOf(text)].filter((w) => a.has(w)).length;
  const camel = (list) => list.map((w) => w[0].toUpperCase() + w.slice(1)).join("");
  const kindOf = (title) => (/\bcan\b/i.test(title) ? "sometimes" : "always");
  const quintOf = (st, title, kind) => {
    const [, v = "m", type = "Marina"] = ((st.rules.find((r) => r.kind === "always" && r.quint) || st.rules.find((r) => r.quint) || {}).quint || "").match(/\((\w+): (\w+)/) || [];
    const name = camel([...wordsOf(title)].slice(0, 3)) || "Rule";
    return `pure def ${kind}${name}(${v}: ${type}): bool =\n  ${name[0].toLowerCase()}${name.slice(1)}(${v})`;
  };
  const write = (s, sec, t) => {
    const first = sentences(sec.body)[0] || sec.title;
    const all = { rules: s.specs.flatMap((f) => f.stories.flatMap((x) => x.rules)) };
    const { diagram: drawn, ...st } = structuredClone(s.storyDrafts[sec.id] || { title: sec.title, as: "", rules: [{ title: first, kind: kindOf(first), state: "off", checking: true, quint: quintOf(all, first, kindOf(first)) }] });
    st.rules.forEach((r) => Object.assign(r, { state: "off", checking: true, thread: t.id }));
    let spec = s.specs.find((f) => f.id === sec.id);
    if (!spec) { spec = { id: sec.id, path: `spec/${sec.id}/index.md`, title: sec.title, prd: [sec.id], stories: [], diagram: drawn }; s.specs.push(spec); }
    spec.stories.push(st);
    sec.stories.push([spec.id, st.title]);
    sec.sync = "prd";
    return `Story written: ${st.title}, ${ui.plural(st.rules.length, "rule")}.`;
  };
  const rewrite = (s, sec, t) => {
    const said = sentences(sec.was || "");
    const fresh = sentences(sec.body).find((x) => !said.includes(x)) || sentences(sec.body).pop() || sec.title;
    const draft = (sec.drafts || []).find((d) => shared(wordsOf(d.title), fresh) * 2 > wordsOf(d.title).size);
    const { title, kind } = draft || { title: fresh, kind: kindOf(fresh) };
    const mine = wordsOf(fresh);
    const score = ({ story: st }) => shared(mine, [st.title, st.as, ...st.rules.map((r) => r.title)].join(" ")) + shared(mine, st.title);
    const best = linked(s, sec).reduce((b, x) => (!b || score(x) > score(b) ? x : b), null);
    if (!best) return "Rules rewritten to match the PRD.";
    if (!best.story.rules.some((r) => r.title === title)) best.story.rules.push({ title, kind, state: "off", checking: true, thread: t.id, quint: quintOf(best.story, title, kind) });
    return `Rule added to ${best.story.title}: ${title}.`;
  };
  const handIn = (s, t) => {
    const sec = sectionOf(s, t.prd);
    if (sec && !t.prdWritten) {
      t.prdWritten = true;
      t.summary = sec.stories.length ? rewrite(s, sec, t) : write(s, sec, t);
      t.diff = [24, 6];
    }
    VC.act("hand-in", { project: s.here, id: t.id });
  };
  const allRules = (s) => s.specs.flatMap((f) => f.stories.flatMap((x) => x.rules));
  const reconcile = (s) => {
    const done = s.threads.filter((t) => t.prd && merged(t));
    done.forEach((t) => {
      const sec = sectionOf(s, t.prd);
      if (sec) { sec.sync = "ok"; delete sec.was; }
      allRules(s).filter((r) => r.thread === t.id).forEach((r) => { r.left = SETTLE; delete r.thread; });
      delete t.prd;
    });
    return done.length > 0;
  };
  const settle = (s) => {
    const checking = s.runs.some((r) => r.state === "run");
    const due = allRules(s).filter((r) => r.checking && !r.thread && (r.left != null ? --r.left <= 0 : !checking));
    due.forEach((r) => { r.state = "ok"; delete r.left; delete r.checking; });
    if (due.length && VC.current() === "prd") VC.toast(due.length === 1 ? "Rule proved" : `${due.length} rules proved`);
    return due.length > 0;
  };
  VC.tick((s) => {
    const due = s.threads.filter((t) => {
      if (!t.prd || t.state !== "working" || !s.activity.some((x) => x.thread === t.id && !x.parent && x.state === "run")) return false;
      t.left = (t.left ?? HAND_IN) - 1;
      return t.left <= 0;
    });
    due.forEach((t) => { delete t.left; handIn(s, t); });
    const moved = reconcile(s);
    if (settle(s) || moved || due.length) VC.render();
  }, { each: true });
  VC.on("prd-merge", (el) => {
    VC.act("merge-thread", { id: el.dataset.id });
    reconcile(VC.state);
  });

  VC.on("prd-add-to", (el) => {
    const s = VC.state;
    const sec = sectionOf(s, el.dataset.id);
    const adds = incoming(s, sec);
    sec.body = [sec.body, ...adds.map((x) => `${x}.`)].join(" ").trim();
    sec.sync = "ok";
    VC.toast(adds.length === 1 ? "1 rule added to the PRD" : `${adds.length} rules added to the PRD`);
  });

  VC.on("prd-link", (el) => {
    const s = VC.state;
    const sec = sectionOf(s, el.dataset.id);
    const [id, title] = el.dataset.key.split(/:(.*)/s);
    sec.stories.push([id, title]);
    const spec = s.specs.find((f) => f.id === id);
    if (spec && !spec.prd.includes(sec.id)) spec.prd.push(sec.id);
    if (sec.sync === "none") sec.sync = "ok";
    VC.toast(`Linked to ${sec.title}`);
  });

  const storyOf = (s, key) => {
    const [id, title] = String(key).split(/:(.*)/s);
    const spec = s.specs.find((f) => f.id === id);
    const st = spec && spec.stories.find((x) => x.title === title);
    return st && { spec, story: st };
  };
  const confirmRow = (button, act, data, what) => `<div class="row end">${ui.btn("Cancel", "close-dialog", { kind: "ghost" })}${VC.needs("deletes")
    ? ui.passkey(act, data, what, "", { label: button, kind: "destructive" })
    : ui.btn(button, act, { kind: "destructive", data })}</div>`;
  const names = (list) => `<ul class="stack tight">${list.map((x) => `<li class="row">${ui.dot("off", "")}<span class="clip">${esc(x)}</span></li>`).join("")}</ul>`;

  VC.dialog("prd-remove-story", {
    get title() { const x = storyOf(VC.state, VC.state.ui.dialogArg); return x ? x.story.title : "Story"; },
    render: (s) => {
      const x = storyOf(s, s.ui.dialogArg);
      if (!x) return "";
      const sections = s.prd.filter((p) => p.stories.some(([id, title]) => id === x.spec.id && title === x.story.title));
      return `<div class="stack loose">${sections.length ? `<div class="stack"><p>Also removed from these PRD sections</p>${names(sections.map((p) => p.title))}</div>` : `<p>The story and its rules are removed.</p>`}
        ${confirmRow("Remove story", "prd-remove-story", { key: s.ui.dialogArg }, `Remove ${x.story.title}`)}</div>`;
    },
  });
  VC.on("prd-remove-story", (el) => {
    const s = VC.state;
    const x = storyOf(s, el.dataset.key);
    if (!x) return;
    x.spec.stories.splice(x.spec.stories.indexOf(x.story), 1);
    s.prd.forEach((p) => {
      const kept = p.stories.filter(([id, title]) => id !== x.spec.id || title !== x.story.title);
      if (kept.length < p.stories.length && !kept.length) p.sync = "none";
      p.stories = kept;
    });
    if (!x.spec.stories.length) s.specs.splice(s.specs.indexOf(x.spec), 1);
    s.ui.dialog = null;
    VC.toast(`Removed ${x.story.title}`);
  });

  VC.dialog("prd-remove", {
    get title() { const sec = sectionOf(VC.state, VC.state.ui.dialogArg); return sec ? sec.title || "New section" : "Section"; },
    render: (s) => {
      const sec = sectionOf(s, s.ui.dialogArg);
      if (!sec) return "";
      const left = linked(s, sec);
      return `<div class="stack loose">${left.length ? `<div class="stack"><p>These stories will have no PRD section</p>${names(left.map(({ story: st }) => st.title))}</div>` : "<p>The section is removed from the PRD.</p>"}
        <div class="row end">${ui.btn("Cancel", "close-dialog", { kind: "ghost" })}${ui.btn("Remove section", "prd-remove", { kind: "destructive", data: { id: sec.id } })}</div></div>`;
    },
  });
  VC.on("prd-remove", (el) => {
    const s = VC.state;
    const sec = sectionOf(s, el.dataset.id);
    s.prd.splice(s.prd.indexOf(sec), 1);
    s.specs.forEach((f) => { f.prd = f.prd.filter((id) => id !== sec.id); });
    Object.assign(s.ui, { prdEdit: null, prdDraft: null, dialog: null });
    VC.toast(`Removed ${sec.title || "section"}`);
  });
})();
