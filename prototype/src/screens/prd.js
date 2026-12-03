(() => {
  const { ui, esc } = VC;

  VC_SEED.ui.prdDraft = null;
  VC.css(`
.prd-doc { padding: 1.5rem; display: flex; flex-direction: column; gap: 0.5rem; }
.prd-sec { display: flex; flex-direction: column; gap: 0.375rem; padding: 0.75rem; margin-inline: -0.75rem; border-radius: var(--radius); }
.prd-sec[data-act] { cursor: pointer; }
.prd-sec[data-act]:hover { background: var(--muted); }
.prd-sec[aria-current="true"] { background: var(--accent); }
.prd-sec p { font-size: 0.9375rem; line-height: 1.65; max-width: 42rem; }
.prd-inline { display: none; margin-top: 0.5rem; }
.prd-inline .prd-panel { border: 0; padding: 0; background: none; }
.prd-side { position: sticky; top: 0; }
.dot.behind { background: none; box-shadow: inset 0 0 0 1.5px var(--warn); }
.prd-map { display: grid; grid-template-columns: minmax(0, max-content) 3rem minmax(0, 1fr); }
.prd-map svg { width: 100%; }
.prd-map button { display: flex; align-items: center; gap: 0.375rem; width: 100%; height: 1.75rem; min-width: 0; padding: 0 0.375rem; border: 0; border-radius: 4px; background: none; font-size: 0.8125rem; text-align: left; }
.prd-map button:hover { background: var(--muted); }
.prd-map button[aria-current="true"] { background: var(--accent); font-weight: 500; }
.prd-map .from button { text-align: right; }
.prd-map .dot.blank { visibility: hidden; }
@media (max-width: 40rem) {
  .prd-map button { font-size: 0.75rem; line-height: 1.1; }
  .prd-map .clip { white-space: normal; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; }
}
@media (max-width: 60rem) {
  .prd-side { position: static; order: -1; }
  .prd-side > .prd-panel { display: none; }
  .prd-inline { display: block; }
  .prd-doc { padding: 1rem; }
}
`);

  const SYNC = { ok: ["tone-ok", "In step"], prd: ["tone-warn", "PRD ahead of the spec"], spec: ["tone-warn", "Spec ahead of the PRD"], none: ["quiet", "No story yet"] };
  const WORK = { working: ["run", "Working"], waiting: ["wait", "Waiting on you"], review: ["ok", "Ready for review"] };
  const HAND_IN = 8;
  const section = (s) => s.prd.find((x) => x.id === s.ui.prdSection) || s.prd[0];
  const linked = (s, sec) => sec.stories.map(([id, title]) => {
    const spec = s.specs.find((f) => f.id === id);
    const story = spec && spec.stories.find((x) => x.title === title);
    return story && { spec, story };
  }).filter(Boolean);
  const settled = (sec) => sec.sync === "ok" && !sec.stories.length;
  const merged = (t) => t.state === "done" && /^Merged/.test(t.summary);
  /* The thread bringing a section's link back in step, until it is merged or stopped. */
  const threadOf = (s, sec) => s.threads.find((t) => t.prd === sec.id && WORK[t.state]);
  const working = (s, sec) => { const t = threadOf(s, sec); return Boolean(t && t.state === "working"); };
  /* What the spec says that a section behind it does not yet. */
  const incoming = (s, sec) => (sec.sync === "spec" ? linked(s, sec).flatMap(({ story }) => story.rules.map((r) => r.title)).filter((title) => !sec.body.includes(title)) : []);

  /* One link: the PRD end on the left, the spec end on the right, the arrow running from the side that is ahead; the end that is behind or missing is hollow.
     A null section is a spec with no reason in the PRD. Blue while an agent is bringing the two in step. */
  const link = (s, sec) => {
    const sync = sec ? sec.sync : "none";
    const busy = sec && working(s, sec);
    const label = sec ? `${SYNC[sync][1]}${busy ? ", agent working" : ""}` : "No reason in the PRD";
    const end = (x, full) => `<circle cx="${x}" cy="6" r="3" fill="${full ? "currentColor" : "none"}"/>`;
    const wire = { ok: "M9 6h22", prd: "M9.5 6h18M24 3l3.5 3-3.5 3", spec: "M30.5 6h-18M16 3l-3.5 3 3.5 3", none: sec ? "M10 6h19" : "M30 6h-19" }[sync];
    return `<svg class="${busy ? "tone-brand" : SYNC[sync][0]}" width="40" height="12" viewBox="0 0 40 12" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" role="img" aria-label="${label}"><title>${label}</title>${end(5, sec && sync !== "spec")}${end(35, !sec || sync === "ok" || sync === "spec")}<path d="${wire}"${sync === "none" ? ' stroke-dasharray="2 3"' : ""}/></svg>`;
  };

  /* A dot per rule, colored by its state. */
  const rules = (list) => {
    const ok = list.filter((r) => r.state === "ok").length;
    const label = `${ui.plural(list.length, "rule")}, ${ok === list.length ? "all" : ok} proved`;
    return `<span class="row tight" role="img" aria-label="${label}" title="${label}">${list.map((r) => `<i class="dot ${r.state}"></i>`).join("")}</span>`;
  };

  const restep = (s) => {
    const p = s.projects.find((x) => x.id === s.here);
    const n = s.prd.filter((x) => x.sync !== "ok").length;
    if (p) p.spine.prd = n ? ["wait", `${n} out of step with the specs`] : ["ok", "in step"];
  };
  VC.prd = { link, rules, restep };

  const ACTION = { prd: ["Update the spec", "prd-start", "agents"], spec: ["Update the PRD", "prd-update-prd", "doc"], none: ["Write the story", "prd-start", "agents"] };

  const panel = (s, sec) => {
    if (settled(sec)) return "";
    const t = threadOf(s, sec);
    const act = !t && ACTION[sec.sync];
    const adds = incoming(s, sec);
    const stories = linked(s, sec);
    return `<div class="card stack prd-panel">
      ${adds.length ? `<ul class="stack tight small" aria-label="In the spec, not in the PRD">${adds.map((text) => `<li class="row top"><span class="tone-ok">${ui.icon("plus", 14)}</span><span>${esc(text)}</span></li>`).join("")}</ul>` : ""}
      ${act ? `<div class="row">${ui.btn(act[0], act[1], { kind: "primary", size: "sm", icon: act[2] })}</div>` : ""}
      ${stories.length ? `<div class="nav">${stories.map(({ spec, story }) => `<button type="button" data-act="prd-open-story" data-spec="${spec.id}">${ui.icon("spec")}<span class="clip grow">${esc(story.title)}</span>${rules(story.rules)}<span class="small quiet nowrap">${esc(spec.title)}</span></button>`).join("")}</div>` : ""}
      ${t ? `<div class="row"><div class="nav grow"><button type="button" data-act="open-thread" data-id="${t.id}">${ui.dot(...WORK[t.state])}<span class="clip grow">${esc(t.title)}</span>${ui.mark(VC.account(t.account).vendor)}</button></div>${t.state === "review" ? ui.btn("Merge", "prd-merge", { kind: "primary", size: "sm", data: { id: t.id } }) : ""}</div>` : ""}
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
    const stroke = (p, rest) => `stroke="${working(s, p) ? "var(--brand)" : rest}" stroke-width="${p === sec ? 3 : 1.5}" vector-effect="non-scaling-stroke"`;
    return `<div class="prd-map">
      <div class="from">${s.prd.map((p) => `<button type="button" data-act="prd-pick" data-id="${p.id}" aria-current="${p === sec}" title="${esc(p.title)}"><span class="clip grow">${esc(p.title)}</span><i class="dot ${from(p)}"></i>${settled(p) ? "" : `<span class="sr">${SYNC[p.sync][1]}</span>`}</button>`).join("")}</div>
      <svg height="${Math.max(s.prd.length, stories.length) * H}" viewBox="0 0 100 ${Math.max(s.prd.length, stories.length) * H}" preserveAspectRatio="none" fill="none" stroke-linecap="round" role="img" aria-label="${label}">
        ${links.map((l) => `<path d="M0 ${y(l.i)}C50 ${y(l.i)} 50 ${y(l.j)} 100 ${y(l.j)}" ${stroke(l.p, l.p.sync === "ok" ? "var(--ok)" : "var(--warn)")}/>`).join("")}
        ${s.prd.map((p, i) => (p.sync === "none" ? `<path d="M0 ${y(i)}h40" ${stroke(p, "var(--input)")} stroke-dasharray="3 4"/>` : "")).join("")}
      </svg>
      <div>${stories.map((x, j) => `<button type="button" data-act="prd-open-story" data-spec="${x.spec.id}" title="${esc(x.title)}"><i class="dot ${to(j)}"></i><span class="clip grow">${esc(x.title)}</span></button>`).join("")}</div>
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
        const mark = settled(x) ? "" : link(s, x);
        if (x !== sec) return `<section class="prd-sec" data-act="prd-pick" data-id="${x.id}"><div class="row between"><h2><button type="button" class="plain" data-act="prd-pick" data-id="${x.id}">${esc(x.title)}</button></h2>${mark}</div><p>${esc(x.body)}</p></section>`;
        return `<section class="prd-sec" id="prd-picked" aria-current="true">${s.ui.prdEdit ? editor(s, x) : `<div class="row between"><h2>${esc(x.title)}</h2>${mark}</div><p>${esc(x.body)}</p>`}<div class="prd-inline">${panel(s, x)}</div></section>`;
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

  /* A pick made in the link map brings the section into view; on a phone it is below the map. */
  VC.on("prd-pick", (el) => {
    const u = VC.state.ui;
    if (section(VC.state).id === el.dataset.id) return;
    u.prdSection = el.dataset.id;
    u.prdDraft = u.prdEdit ? draftOf(section(VC.state)) : null;
    if (el.closest(".prd-map")) queueMicrotask(() => document.getElementById("prd-picked").scrollIntoView({ block: "nearest" }));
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
    Object.assign(s.ui, { prdSection: sec.id, prdEdit: true, prdDraft: { title: "", body: "" }, focus: "prd-title" });
    restep(s);
  });
  VC.on("prd-save", () => {
    const s = VC.state;
    const sec = section(s);
    const d = s.ui.prdDraft;
    const title = d.title.trim() || sec.title;
    const body = d.body.trim();
    const ahead = sec.stories.length > 0 && (title !== sec.title || body !== sec.body);
    if (ahead) sec.was ??= sec.body;
    sec.title = title;
    sec.body = body;
    if (ahead) sec.sync = "prd";
    s.ui.prdEdit = false;
    s.ui.prdDraft = null;
    restep(s);
    VC.toast(ahead ? `Saved. ${title} is ahead of its spec` : `Saved ${title}`);
  });

  /* The spec side is an agent's work: a thread that hands its change in for review. The link is in step once that change is merged. */
  VC.on("prd-start", () => {
    const s = VC.state;
    const sec = section(s);
    const title = `${ACTION[sec.sync][0]}: ${sec.title}`;
    const opening = sec.stories.length ? `Reading "${sec.title}" in the PRD and rewriting the rules it changes.` : `Writing a story and its rules from "${sec.title}" in the PRD.`;
    VC.startThread(s, { title, branch: `prd-${sec.id}`, summary: opening, messages: [{ from: "agent", text: opening }], prd: sec.id });
    VC.toast(`Thread started: ${title}`);
  });
  const sentences = (text) => (text.match(/[^.?!]+[.?!]?/g) || []).map((x) => x.trim().replace(/[.?!]$/, "")).filter(Boolean);
  const write = (s, sec) => {
    const first = sentences(sec.body)[0] || sec.title;
    const { diagram, ...story } = structuredClone(s.storyDrafts[sec.id] || { title: sec.title, as: "", rules: [{ title: first, kind: kindOf(first), state: "ok", quint: quintOf({ rules: s.specs.flatMap((f) => f.stories.flatMap((x) => x.rules)) }, first, kindOf(first)) }] });
    let spec = s.specs.find((f) => f.id === sec.id);
    if (!spec) { spec = { id: sec.id, path: `spec/${sec.id}/index.md`, title: sec.title, prd: [sec.id], stories: [], diagram }; s.specs.push(spec); }
    spec.stories.push(story);
    sec.stories.push([spec.id, story.title]);
    sec.sync = "prd";
    return `Story written: ${story.title}, ${ui.plural(story.rules.length, "rule")}.`;
  };
  const STOP = new Set(["a", "an", "the", "and", "or", "of", "to", "by", "it", "is", "be", "can", "when", "its", "on", "in", "at", "for", "with", "as", "i", "so", "that", "my", "want"]);
  const wordsOf = (text) => new Set((text.toLowerCase().match(/[a-z]+/g) || []).filter((w) => !STOP.has(w)));
  const shared = (a, text) => [...wordsOf(text)].filter((w) => a.has(w)).length;
  const camel = (words) => words.map((w) => w[0].toUpperCase() + w.slice(1)).join("");
  /* A new rule's model: its name from the sentence, over what the story's other rules range over. */
  const kindOf = (title) => (/\bcan\b/i.test(title) ? "sometimes" : "always");
  const quintOf = (story, title, kind) => {
    const [, v = "m", type = "Marina"] = ((story.rules.find((r) => r.kind === "always" && r.quint) || story.rules.find((r) => r.quint) || {}).quint || "").match(/\((\w+): (\w+)/) || [];
    const name = camel([...wordsOf(title)].slice(0, 3)) || "Rule";
    return `pure def ${kind}${name}(${v}: ${type}): bool =\n  ${name[0].toLowerCase()}${name.slice(1)}(${v})`;
  };
  /* A section ahead of its spec gives a rule for the sentence the edit added to the linked story it is most about, checked by the thread's run: the section's drafted rule that sentence is about, else the sentence itself. */
  const rewrite = (s, sec) => {
    const said = sentences(sec.was || "");
    const added = sentences(sec.body).find((x) => !said.includes(x)) || sentences(sec.body).pop() || sec.title;
    const draft = (sec.drafts || []).find((d) => shared(wordsOf(d.title), added) * 2 > wordsOf(d.title).size);
    const { title, kind } = draft || { title: added, kind: kindOf(added) };
    const mine = wordsOf(added);
    const score = ({ story }) => shared(mine, [story.title, story.as, ...story.rules.map((r) => r.title)].join(" ")) + shared(mine, story.title);
    const { story } = linked(s, sec).reduce((best, x) => (!best || score(x) > score(best) ? x : best), null) || {};
    if (!story) return "Rules rewritten to match the PRD.";
    if (!story.rules.some((r) => r.title === title)) story.rules.push({ title, kind, state: "run", quint: quintOf(story, title, kind) });
    return `Rule added to ${story.title}: ${title}.`;
  };
  /* The spec edit is written once, when the thread first hands in; it waits there until its check has passed. */
  const handIn = (s, t) => {
    const sec = s.prd.find((x) => x.id === t.prd);
    if (sec && !t.prdWritten) {
      t.prdWritten = true;
      t.summary = sec.stories.length ? rewrite(s, sec) : write(s, sec);
      t.diff = [24, 6];
    }
    VC.act("hand-in", { project: s.here, id: t.id });
  };
  const reconcile = (s) => {
    const done = s.threads.filter((t) => t.prd && merged(t));
    done.forEach((t) => {
      const sec = s.prd.find((x) => x.id === t.prd);
      if (sec) { sec.sync = "ok"; delete sec.was; }
      delete t.prd;
    });
    if (done.length) restep(s);
    return done.length > 0;
  };
  VC.tick((s) => {
    const due = s.threads.filter((t) => {
      if (!t.prd || t.state !== "working" || !s.activity.some((x) => x.thread === t.id && !x.parent && x.state === "run")) return false;
      t.left = (t.left ?? HAND_IN) - 1;
      return t.left <= 0;
    });
    due.forEach((t) => { delete t.left; handIn(s, t); });
    if (reconcile(s) || due.length) VC.render();
  }, { each: true });
  VC.on("prd-merge", (el) => {
    VC.act("merge-thread", { id: el.dataset.id });
    reconcile(VC.state);
  });

  /* The PRD side is text: the section gains what its stories' rules say and it does not. */
  VC.on("prd-update-prd", () => {
    const s = VC.state;
    const sec = section(s);
    sec.body = [sec.body, ...incoming(s, sec).map((text) => `${text}.`)].join(" ").trim();
    sec.sync = "ok";
    restep(s);
    VC.toast(`PRD updated from ${linked(s, sec).map(({ story }) => `"${story.title}"`).join(", ")}`);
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
    restep(s);
    VC.toast(`Removed ${sec.title}`);
  });
})();
