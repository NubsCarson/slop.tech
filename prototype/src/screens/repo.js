(() => {
  const { ui, esc } = VC;

  /* repo.exported is unset, then the seconds left while an export is packed, then "ready", when repo.export names its file and size. */

  VC.css(`
.repo-grid { display: grid; gap: 1rem; grid-template-columns: 21rem minmax(0, 1fr); align-items: start; }
@media (max-width: 60rem) { .repo-grid { grid-template-columns: minmax(0, 1fr); } }
.repo-lane { position: relative; flex: none; align-self: stretch; width: 1.5rem; margin-block: -0.625rem; }
.repo-lane::before { content: ""; position: absolute; top: 0; bottom: 0; left: 0.25rem; width: 2px; background: var(--border); }
.repo-lane > i { position: absolute; top: 50%; left: 0; width: 0.625rem; height: 0.625rem; margin-top: -0.3125rem; border-radius: 50%; background: var(--input); box-shadow: 0 0 0 2px var(--card); }
.repo-lane.out > i { left: 0.875rem; }
.repo-lane.out::after { content: ""; position: absolute; top: 50%; left: 0.25rem; width: 0.625rem; height: 2px; margin-top: -1px; background: var(--border); }
.repo-lane.run > i { background: var(--brand); }
.repo-lane.wait > i { background: var(--warn); }
.repo-lane.ok > i { background: var(--ok); }
[aria-current="true"] > .repo-lane > i { box-shadow: 0 0 0 2px var(--accent); }
.repo-delta { display: flex; gap: 1px; height: 0.375rem; border-radius: 1rem; overflow: hidden; }
.repo-delta > i { display: block; height: 100%; background: var(--ok); }
.repo-delta > i + i { background: var(--destructive); }
.repo-track { flex: none; width: 6rem; }
.repo-steps .step { min-width: 4.25rem; flex: 1 0 0; }
.repo-sum { display: none; }
@media (max-width: 40rem) { .repo-steps .step { min-width: 0; padding-right: 0; } .repo-steps .step > span { display: none; } .repo-sum { display: inline; } }
.repo-path { display: flex; }
.repo-diff { display: grid; border-radius: 0; padding-inline: 0; }
.repo-diff > span { padding-inline: 1rem; }
.repo-diff > .add { background: color-mix(in oklch, var(--ok) 14%, transparent); }
.repo-diff > .del { background: color-mix(in oklch, var(--destructive) 14%, transparent); }
.repo-diff i { display: inline-block; width: 2.25rem; font-style: normal; color: var(--muted-foreground); user-select: none; }
.repo-flow { display: grid; grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr); align-items: center; gap: 0.5rem; }
.repo-flow > .well { display: flex; flex-direction: column; gap: 0.375rem; }
.repo-wide { max-width: 52rem; }
.repo-file { overflow-wrap: anywhere; }
`);

  const TABS = [["changes", "Changes"], ["files", "Files"], ["history", "History"], ["yours", "Yours"]];
  const STATE = { review: ["ok", "Ready for review"], waiting: ["wait", "Waiting on you"], working: ["run", "Working"], done: ["off", "Merged"], stopped: ["off", "Stopped"] };
  const stateOf = (t) => STATE[t.state === "done" && !/^Merged/.test(t.summary) ? "stopped" : t.state];
  const ORDER = ["review", "waiting", "working", "done"];
  const STAGES = { restore: "Restore", gen: "Generate", model: "Model", simulate: "Simulate", replay: "Replay", types: "Types", proof: "Proofs", tests: "Tests", explore: "Explore", preview: "Preview" };

  /* With the mirror on, pull requests on GitHub are where a change is reviewed and merged; VibeCloud's checks report to them. */
  const pull = (s, t) => {
    const n = 30 + Number(t.id.slice(1));
    return { n, url: `https://github.com/${s.repo.mirror.target.replace("github.com/", "")}/pull/${n}` };
  };
  ui.mergeOrPull = (s, t, icon = "") => {
    if (!s.repo.mirror.on) return ui.btn("Merge", "merge-thread", { kind: "primary", size: "sm", icon, data: { id: t.id } });
    const pr = pull(s, t);
    return `<a class="btn primary sm" href="${pr.url}" target="_blank" rel="noopener">${ui.icon("branch")}<span>Open pull request #${pr.n}</span></a>`;
  };
  ui.download = (x) => `<div class="well row">${ui.icon("download")}<span class="stack tight grow"><code class="repo-file small">${esc(x.file)}</code><span class="small quiet num">${ui.bytes(x.mb)}</span></span>${ui.btn("Download", "repo-download", { kind: "primary", size: "sm", icon: "download", data: { file: x.file } })}</div>`;

  const changes = (s) => s.threads.filter((t) => t.branch && t.branch !== "main" && t.diff[0] + t.diff[1] > 0).sort((a, b) => ORDER.indexOf(a.state) - ORDER.indexOf(b.state));
  const counts = (add, del) => `<span class="num small nowrap"><span class="tone-ok">+${add}</span> <span class="tone-fail">−${del}</span></span>`;
  const delta = (add, del, max, label) => `<span class="repo-track" role="img" aria-label="${esc(label)}"><span class="repo-delta" style="width:${Math.max(4, ((add + del) / max) * 100).toFixed(1)}%"><i style="flex:${add}"></i><i style="flex:${del}"></i></span></span>`;
  const lane = (t) => `<span class="repo-lane ${stateOf(t) === STATE.done ? "" : `out ${stateOf(t)[0]}`}"><i></i></span>`;

  const spread = (total, weights) => {
    const sum = weights.reduce((a, b) => a + b, 0) || 1;
    const parts = weights.map((w) => Math.floor((total * w) / sum));
    parts[weights.indexOf(Math.max(...weights))] += total - parts.reduce((a, b) => a + b, 0);
    return parts;
  };
  const filesOf = (s, t) => {
    if (s.repo.changeFiles[t.id]) return s.repo.changeFiles[t.id];
    const shape = s.repo.shapes[t.id] || s.repo.shapes["*"];
    const add = spread(t.diff[0], shape.map((f) => f[1]));
    const del = spread(t.diff[1], shape.map((f) => f[2]));
    return shape.map((f, i) => [f[0], add[i], del[i]]);
  };

  const proofOf = (s, t, rule) => {
    const run = s.runs.find((r) => r.thread === t.id);
    const state = !run ? rule.state : run.stages.find((st) => st[0] === "proof")[1] === "ok" ? "ok" : run.state;
    return state === "ok" ? ["ok", "proved"] : state === "run" ? ["run", "proof running"] : [state === "fail" ? "fail" : "off", "not proved"];
  };
  const sourceOf = (s, t) => {
    const at = s.repo.rules[t.id];
    if (at) {
      const spec = s.specs.find((x) => x.id === at[0]);
      const story = spec && spec.stories.find((st) => st.rules.some((r) => r.title === at[1]));
      if (!story) return null;
      const rule = story.rules.find((r) => r.title === at[1]);
      return { path: spec.path, kept: [`## Story: ${story.title}`, "", `> ${story.as}`, ""], removed: [], added: [`### ${rule.title}`, "", "```quint", ...rule.quint.split("\n"), "```", ""], proof: proofOf(s, t, rule) };
    }
    if (t.comment == null) return s.repo.lines[t.id];
    const c = s.design.comments.find((x) => x.n === t.comment);
    const to = c.fixedIn || c.v + 1;
    return { path: s.repo.shapes["*"][0][0], ...(s.repo.fixes[c.n] || { kept: ["<body>"], removed: [`  <main data-version="${to - 1}">`], added: [`  <main data-version="${to}">`] }) };
  };
  const excerpt = (s, t) => {
    const src = sourceOf(s, t);
    if (!src) return "";
    const first = 21 + src.kept.length;
    const rows = (lines, from, kind, sign) => lines.map((text, i) => `<span${kind ? ` class="${kind}"` : ""}><i>${from + i}</i>${sign} ${esc(text)}</span>`).join("");
    return `<div class="card flush"><div class="row small" style="padding:0.5rem 1rem"><code class="clip grow">${esc(src.path)}</code>${src.proof ? ui.dot(...src.proof) : ""}</div>
      <pre class="code repo-diff" aria-label="Lines changed in ${esc(src.path)}">${rows(src.kept, 21, "", " ")}${rows(src.removed, first, "del", "−")}${rows(src.added, first, "add", "+")}</pre></div>`;
  };

  const checks = (s, t) => {
    const run = s.runs.find((r) => r.thread === t.id);
    const env = s.envs.find((e) => e.id === `preview-${t.id}`);
    if (!run && !env) return "";
    const at = run && run.stages.find((st) => st[1] === "fail" || st[1] === "run");
    return `<div class="card stack">
      ${run ? `<div class="steps repo-steps" role="img" aria-label="Checks: ${run.stages.map((st) => `${STAGES[st[0]]} ${st[1]}`).join(", ")}">${run.stages.map(([name, tone, secs, detail]) => `<div class="step ${tone}" title="${esc(detail)}"><span class="small clip">${STAGES[name]}</span><span class="tiny quiet num">${secs ? ui.dur(secs) : "&nbsp;"}</span></div>`).join("")}</div>` : ""}
      ${at ? `<p class="small ${at[1] === "fail" ? "tone-fail" : "tone-brand"}"><strong>${STAGES[at[0]]}</strong> ${esc(at[3])}</p>` : ""}
      <div class="row wrap small">${run ? `<span class="repo-sum num">${run.stages.filter((st) => st[1] === "ok").length} of ${run.stages.length} passed · ${ui.dur(run.secs)}</span><a href="#runs" data-act="repo-run" data-id="${run.id}" class="mono">${run.id}</a>${s.repo.mirror.on ? `<span class="quiet">reported to pull request #${pull(s, t).n}</span>` : ""}` : ""}
        ${env ? `<a href="#ship" data-act="open-env" data-id="${env.id}" class="row tight right clip">${ui.icon("globe", 14)}<span class="clip">${esc(env.url)}</span></a>` : ""}</div>
    </div>`;
  };

  const change = (s, t) => {
    const files = filesOf(s, t);
    const max = Math.max(...files.map((f) => f[1] + f[2]), 1);
    const a = VC.account(t.account);
    return `<section class="stack" aria-label="Change">
      <div class="row between wrap"><div class="row">${ui.dot(...stateOf(t))}<h2 class="clip">${esc(t.title)}</h2></div>
        <div class="row">${ui.btn("Thread", "open-thread", { size: "sm", icon: "chat", data: { id: t.id } })}${t.state === "review" ? ui.mergeOrPull(s, t, "branch") : ""}</div></div>
      <div class="row wrap small quiet">${ui.mark(a.vendor)}<span>${esc(s.vendors[a.vendor].harness)}</span><span class="mono row tight">${esc(t.branch)}${ui.icon("arrow", 12)}main</span><span class="right">${counts(t.diff[0], t.diff[1])}</span></div>
      ${checks(s, t)}
      <div class="card flush list" aria-label="Files changed">${files.map(([path, add, del]) => {
        const cut = path.lastIndexOf("/") + 1;
        return `<div><code class="repo-path grow small"><span class="quiet clip">${esc(path.slice(0, cut))}</span><span class="nowrap">${esc(path.slice(cut))}</span></code>${counts(add, del)}${delta(add, del, max, `${add} added, ${del} removed`)}</div>`;
      }).join("")}</div>
      ${excerpt(s, t)}
    </section>`;
  };

  const changesTab = (s) => {
    const list = changes(s);
    const picked = list.find((t) => t.id === s.ui.change) || list[0];
    const max = Math.max(...list.map((t) => t.diff[0] + t.diff[1]), 1);
    return `<div class="repo-grid">
      <nav class="card flush list" aria-label="Changes">${list.map((t) => `<button type="button" data-act="set" data-path="ui.change" data-value="${t.id}" aria-current="${t === picked}" aria-label="${esc(t.title)}, ${stateOf(t)[1]}">
        ${lane(t)}<span class="stack tight grow"><span class="clip">${esc(t.title)}</span><span class="row small">${delta(t.diff[0], t.diff[1], max, `${t.diff[0]} added, ${t.diff[1]} removed`)}<code class="quiet clip">${esc(t.branch)}</code></span></span></button>`).join("")}</nav>
      ${picked ? change(s, picked) : ""}</div>`;
  };

  const size = (mb) => (mb < 1 ? `${Math.round(mb * 1000)} KB` : ui.bytes(mb));
  const LINKS = { "spec/": "specs", "prototype/": "design", "alchemy.run.ts": "ship" };
  const filesTab = (s) => {
    const max = Math.max(...s.repo.sizes);
    const leaf = (name, path, note, mb) => {
      const label = `<code>${esc(name)}</code>`;
      return `<div class="row">${ui.icon(name.endsWith("/") ? "box" : "doc", 14)}${LINKS[path] ? `<a href="#${LINKS[path]}" data-go="${LINKS[path]}">${label}</a>` : label}<span class="quiet small clip grow">${esc(note)}</span><span class="repo-track">${ui.meter(mb, max, "", `${size(mb)}`)}</span><span class="num small nowrap" style="width:3.5rem;text-align:right">${size(mb)}</span></div>`;
    };
    const tree = [];
    s.repo.files.forEach(([path, note], i) => {
      const [first, rest] = path.split(/\/(?=.)/);
      if (!rest) { tree.push(leaf(path, path, note, s.repo.sizes[i]) + (path === "spec/" ? `<div class="kids">${s.specs.map((x) => `<a class="row small" href="#specs" data-act="repo-spec" data-id="${x.id}">${ui.icon("spec", 14)}<code>${esc(x.path.replace("spec/", ""))}</code></a>`).join("")}</div>` : "")); return; }
      const open = `<div class="row">${ui.icon("box", 14)}<code>${esc(first)}/</code></div>`;
      if (tree[tree.length - 1] && tree[tree.length - 1].startsWith(open)) tree[tree.length - 1] = tree[tree.length - 1].replace(/<\/div>$/, `${leaf(rest, path, note, s.repo.sizes[i])}</div>`);
      else tree.push(`${open}<div class="kids">${leaf(rest, path, note, s.repo.sizes[i])}</div>`);
    });
    return `<div class="stack repo-wide"><div class="row between"><code class="clip">${esc(s.repo.clone.replace(/^https:\/\/[^/]+\//, "").replace(/\.git$/, ""))}</code><span class="big">${ui.bytes(s.repo.sizeMb)}</span></div>
      <div class="card"><div class="tree" style="gap:0.375rem">${tree.join("")}</div></div></div>`;
  };

  const historyTab = (s) => {
    const threadOf = (c) => s.threads.find((x) => x.id === c.thread);
    const merged = (c) => !threadOf(c) || stateOf(threadOf(c)) === STATE.done;
    const head = s.repo.commits.find(merged);
    return `<ol class="card flush list repo-wide" aria-label="Commits">${s.repo.commits.map((c) => {
      const t = threadOf(c);
      return `<li>${t ? lane(t) : `<span class="repo-lane"><i></i></span>`}
        <span class="stack tight grow"><span>${esc(c.what)}</span>
          <span class="row wrap small quiet">${ui.mark(VC.vendorOf(c.by))}<code>${c.id}</code>${merged(c) ? (c === head ? "<code>main</code>" : "") : `<code>${esc(t.branch)}</code>`}${t ? `<a href="#chat" data-act="open-thread" data-id="${t.id}" class="clip">${esc(t.title)}</a>` : ""}</span></span>
        <span class="quiet small num nowrap">${ui.ago(c.minutesAgo)}</span></li>`;
    }).join("")}</ol>`;
  };

  const yoursTab = (s) => {
    const r = s.repo;
    const on = r.mirror.on;
    const packing = typeof s.repo.exported === "number";
    return `<div class="stack repo-wide">
      <section class="card row" aria-label="Clone"><div class="grow">${ui.cmd(`git clone ${r.clone}`)}</div><span class="num small quiet nowrap">${ui.bytes(r.sizeMb)}</span></section>
      <div class="split even">
        <section class="card stack" aria-label="Mirror to GitHub">
          <div class="row">${ui.icon("branch")}${on ? `<label class="grow" for="repo-mirror"><strong>Mirror to GitHub</strong></label><input type="checkbox" class="switch" id="repo-mirror" data-act="repo-mirror" checked>` : "<strong>Mirror to GitHub</strong>"}</div>
          <div class="steps" role="img" aria-label="Connect GitHub, then every branch is pushed there, pull requests are reviewed there and VibeCloud reports as a check">${["Connect GitHub", "Push branches", "Check pull requests"].map((label) => `<div class="step${on ? " ok" : ""}"><span class="small${on ? "" : " quiet"}">${label}</span></div>`).join("")}</div>
          <div class="row wrap">${on ? ui.dot("ok", "in step") : ui.icon("key", 14)}<code class="clip grow small">${esc(r.mirror.target)}</code>${on ? "" : ui.btn("Install the GitHub App", "repo-connect", { kind: "primary", size: "sm" })}</div>
        </section>
        <section class="card stack" aria-label="Export">
          <div class="repo-flow small" role="img" aria-label="The repository, the data and alchemy.run.ts deploy to your own Cloudflare account">
            <div class="well"><span class="row">${ui.icon("branch", 14)}Repository</span><span class="row">${ui.icon("db", 14)}Data</span><span class="row">${ui.icon("doc", 14)}<code class="clip">alchemy.run.ts</code></span></div>
            ${ui.icon("arrow", 14)}<div class="well"><span class="row">${ui.icon("cloud", 14)}Your Cloudflare</span></div></div>
          ${ui.cmd("pnpm cli deploy")}
          <div class="row wrap small">${ui.btn("Export", "repo-export", { size: "sm", icon: "download", disabled: packing })}${packing ? `${ui.dot("run", "being packed")}<span>Packing</span>` : ""}</div>
          ${r.exported === "ready" ? ui.download(r.export) : ""}
        </section>
      </div>
      <section class="row end" aria-label="Delete project">${ui.btn("Delete project", "open-dialog", { kind: "danger", size: "sm", icon: "trash", data: { name: "delete-project" } })}</section>
    </div>`;
  };

  VC.screen("repo", {
    shell: "project", title: "Repository",
    render: (s) => `<div class="page">
      <h1>Repository</h1>
      <div>${ui.seg("ui.repoTab", TABS, { label: "Repository" })}</div>
      ${{ changes: changesTab, files: filesTab, history: historyTab, yours: yoursTab }[s.ui.repoTab](s)}</div>`,
  });

  VC.on("repo-run", (el) => { VC.state.ui.run = el.dataset.id; VC.state.ui.runsTab = "checks"; VC.go("runs"); });
  VC.on("repo-spec", (el) => { VC.state.ui.specFile = el.dataset.id; VC.go("specs"); });

  VC.on("repo-download", (el) => VC.toast(`Downloading ${el.dataset.file}`));
  VC.on("repo-mirror", () => { VC.state.repo.mirror.on = false; VC.toast("Mirror stopped"); });
  VC.on("repo-connect", () => {
    const mirror = VC.state.repo.mirror;
    mirror.on = true;
    VC.state.github.installed = true;
    VC.toast(`Mirroring to ${mirror.target}`);
  });

  /* An export is packed for a few seconds, then posted to the project chat. */
  VC.on("repo-export", () => {
    const s = VC.state;
    s.repo.exported = 5;
    s.messages.root.push({ from: "agent", text: `Packing an export of ${VC.project().name}.` });
    VC.toast("Packing the export");
  });
  VC.tick((s) => {
    if (typeof s.repo.exported !== "number") return;
    s.repo.exported -= 1;
    if (s.repo.exported > 0) return;
    const data = parseInt(s.resources.find((x) => x.kind === "Database").detail, 10) || 0;
    s.repo.export = { file: `${s.repo.clone.replace(/^.*\/|\.git$/g, "")}-export.tar.gz`, mb: s.repo.sizeMb + data };
    s.messages.root.push({ from: "agent", text: "Export ready. Unpack it and run pnpm cli deploy to put it on your own Cloudflare account.", card: { kind: "export" } });
    s.repo.exported = "ready";
    VC.toast("Export ready");
    VC.render();
  }, { each: true });
})();
