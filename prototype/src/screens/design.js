(() => {
  const { ui, esc } = VC;

  /* Added to the seed: a comment belongs to one version (v), carries replies, and names the version that fixed it (fixedIn).
     A version lists the comments it fixed (fixes) and, once a newer one exists, keeps its outcome. A thread started from a comment names it (comment). */
  Object.assign(VC_SEED.ui, { reviewDrop: null, reviewReply: "", reviewNameDraft: "" });
  VC_SEED.design.versions.forEach((v) => { v.fixes = []; if (v.n < 4) v.outcome = "approved"; });
  VC_SEED.design.comments.forEach((c) => { c.v = 4; c.replies = []; });
  VC_SEED.design.comments[2].replies.push({ by: "Dale Whitcombe", text: "Agreed. I print it at six every morning." });

  VC.css(`
.design-grid { display: grid; gap: 1rem; grid-template-columns: minmax(0, 1fr) 21rem; align-items: start; }
@media (max-width: 64rem) { .design-grid { grid-template-columns: minmax(0, 1fr); } }
.design-frame { container-type: inline-size; aspect-ratio: 16 / 10; border: 1px solid var(--border); }
.design-stage > .design-frame { min-width: 34rem; }
.design-frame .pin { padding: 0; cursor: pointer; z-index: 1; }
.design-frame .pin[aria-current="true"] { outline: 2px solid var(--foreground); outline-offset: 2px; }
.design-n { position: static; margin: 0; box-shadow: none; flex: none; display: inline-block; }
.design-thumbs { display: grid; gap: 0.75rem; grid-template-columns: repeat(auto-fill, minmax(8.5rem, 1fr)); }
.design-thumb { position: relative; padding: 0.5rem; display: flex; flex-direction: column; gap: 0.375rem; }
.design-cover { position: absolute; inset: 0; border: 0; background: none; border-radius: var(--radius); }
.design-c[aria-current="true"] { border-color: var(--brand); box-shadow: 0 0 0 1px var(--brand); }
.design-c-head { display: flex; align-items: center; gap: 0.5rem; width: 100%; min-width: 0; padding: 0; border: 0; background: none; text-align: left; }
.design-mark { width: 1.25rem; height: 1.25rem; border-radius: 50%; display: inline-flex; align-items: center; justify-content: center; flex: none; color: var(--card); background: var(--input); }
.design-mark.ok { background: var(--ok); }
.design-mark.wait { background: var(--warn); }
.design-mark.off { background: none; box-shadow: inset 0 0 0 1.5px var(--input); }
.design-mark.lg { width: 2rem; height: 2rem; }
.design-off { opacity: 0.5; }

.design-hm { position: absolute; inset: 0; display: flex; flex-direction: column; overflow: hidden; background: var(--background); font-size: 1.6cqw; line-height: 1.3; }
.design-hm * { min-width: 0; }
.design-hm b { font-weight: 600; }
.design-hm .q { color: var(--muted-foreground); }
.design-hm .n { font-family: var(--mono); font-variant-numeric: tabular-nums; }
.design-hm .g { flex: 1 1 0; min-height: 0; }
.design-hm-bar { flex: none; display: flex; align-items: center; gap: 1.4em; height: 3.4em; padding: 0 1.6em; background: var(--card); border-bottom: 1px solid var(--border); }
.design-hm-body { flex: 1; min-height: 0; display: flex; flex-direction: column; gap: 1em; padding: 1.2em 1.6em 1.6em; }
.design-hm-head { flex: none; display: flex; align-items: center; gap: 2em; height: 2.4em; }
.design-hm-head .h { font-size: 1.5em; letter-spacing: -0.01em; }
.design-hm-stat { display: flex; align-items: baseline; gap: 0.4em; }
.design-hm-stat b { font: 500 1.7em/1 var(--mono); }
.design-hm-btn { margin-left: auto; display: flex; align-items: center; gap: 0.4em; padding: 0.4em 0.9em; border: 1px solid var(--input); border-radius: 0.4em; background: var(--card); font-weight: 500; }
.design-hm-cols { flex: 1; min-height: 0; display: grid; gap: 1.2em; }
.design-hm-col { display: flex; flex-direction: column; gap: 1.2em; min-height: 0; }
.design-hm-row { flex: none; display: flex; gap: 1.2em; height: 12.8em; }
.design-hm-panel { display: flex; flex-direction: column; gap: 0.5em; min-height: 0; padding: 0.8em 1em; background: var(--card); border: 1px solid var(--border); border-radius: 0.5em; overflow: hidden; }
.design-hm-list > div { display: flex; align-items: center; gap: 0.8em; padding: 0.42em 0; border-top: 1px solid var(--border); white-space: nowrap; }
.design-hm-dep { width: 0.6em; height: 0.6em; border-radius: 50%; background: var(--ok); flex: none; }
.design-hm-dep.due { background: var(--warn); }
.design-hm-cal { flex: 1; min-height: 0; display: grid; font-size: 0.85em; }
.design-hm-cal > * { overflow: hidden; white-space: nowrap; }
.design-hm-cal .day { padding: 0.1em 0.3em 0.3em; color: var(--muted-foreground); }
.design-hm-cal .today { background: var(--accent); border-radius: 0.3em; }
.design-hm-cal .line { grid-column: 1 / -1; align-self: start; border-top: 1px solid var(--border); }
.design-hm-cal .berth { grid-column: 1; align-self: center; font-family: var(--mono); color: var(--muted-foreground); }
.design-hm-cal .stay { align-self: center; margin: 0 0.15em; padding: 0.2em 0.5em; border-radius: 0.3em; background: color-mix(in oklch, var(--foreground) 13%, var(--card)); text-overflow: ellipsis; }
.design-hm-cal .stay.due { box-shadow: inset 0 0 0 0.12em var(--warn); }
.design-hm-tide { color: var(--brand); width: 100%; flex: 1; min-height: 0; }
.design-hm-paper { flex: 1; min-height: 0; margin-inline: auto; fill: var(--background); stroke: var(--input); }
`);

  const DAYS = ["Tue", "Wed", "Thu", "Fri", "Sat", "Sun", "Mon"];
  const BERTHS = ["A-01", "A-03", "A-06", "B-02", "B-07", "C-14", "C-02", "C-09", "D-04", "D-11"];
  /* A stay: berth row, arrival day, nights, boat, deposit paid. Today is day 1. */
  const STAYS = [
    [0, 0, 1, "Marlin", true], [0, 3, 3, "Tern", true], [0, 8, 4, "Auk", true],
    [1, 1, 3, "Sea Otter", false], [1, 6, 5, "Skua", true],
    [2, 1, 2, "Nordlys", false], [2, 4, 3, "Gannet", true], [2, 9, 4, "Fulmar", true],
    [3, 0, 1, "Petrel", true], [3, 2, 3, "Osprey", true], [3, 7, 6, "Shearwater", true],
    [4, 1, 4, "Wren", true], [4, 7, 3, "Plover", true],
    [5, 1, 2, "Kittiwake", true], [5, 5, 2, "Dunlin", true], [5, 10, 3, "Heron", true],
    [6, 1, 3, "Halcyon", true], [6, 6, 6, "Grebe", true],
    [7, 0, 1, "Saltwind", true], [7, 3, 5, "Curlew", true], [7, 11, 3, "Teal", true],
    [8, 0, 4, "Avocet", true], [8, 5, 7, "Godwit", true],
    [9, 2, 2, "Merlin", true], [9, 5, 4, "Scoter", true], [9, 12, 2, "Brant", true],
  ];
  /* An arrival: hour, clock, boat, feet, berth, deposit in cents, paid. */
  const ARRIVALS = [
    [9.5, "09:30", "Kittiwake", 32, "C-14", 4800, true],
    [10.25, "10:15", "Sea Otter", 41, "A-03", 5800, false],
    [11.67, "11:40", "Wren", 24, "B-07", 3600, true],
    [13.08, "13:05", "Nordlys", 38, "A-06", 5200, false],
    [16.33, "16:20", "Halcyon", 29, "C-02", 4400, true],
  ];
  const DEPARTURES = [["08:00", "Petrel", "B-02"], ["11:00", "Marlin", "A-01"], ["12:00", "Saltwind", "C-09"]];
  const tide = (hour) => 1.4 + Math.cos(((hour - 10.7) / 12.42) * 2 * Math.PI);
  const em = (name, size) => ui.icon(name).replace(/width="\d+" height="\d+"/, `width="${size}em" height="${size}em"`);

  const calendar = (rows, days, word, deposits) => `<div class="design-hm-panel g"><b>${word} calendar</b>
    <div class="design-hm-cal" style="grid-template-columns:3.6em repeat(${days},1fr);grid-template-rows:auto repeat(${rows},1fr)">
      <i class="today" style="grid-column:3;grid-row:1/-1"></i>
      ${Array.from({ length: days }, (_, d) => `<span class="day" style="grid-column:${d + 2};grid-row:1">${DAYS[d % 7]} ${d + 1}</span>`).join("")}
      ${BERTHS.slice(0, rows).map((b, r) => `<span class="line" style="grid-row:${r + 2}"></span><span class="berth" style="grid-row:${r + 2}">${b}</span>`).join("")}
      ${STAYS.filter(([r, a]) => r < rows && a < days).map(([r, a, n, boat, paid]) => `<span class="stay${deposits && !paid ? " due" : ""}" style="grid-row:${r + 2};grid-column:${a + 2}/span ${Math.min(n, days - a)}">${boat}</span>`).join("")}
    </div></div>`;

  const arrive = (list) => `<div class="design-hm-panel"><b>Arrivals</b><div class="design-hm-list">${list.map(([hour, at, boat, feet, berth, , paid]) =>
    `<div><span class="n q">${at}</span><span class="g"><b>${boat}</b> <span class="q">${feet} ft</span></span><span class="n">${berth}</span><span class="n q">${tide(hour).toFixed(1)} m</span><i class="design-hm-dep${paid ? "" : " due"}"></i></div>`).join("")}</div></div>`;

  const depart = `<div class="design-hm-panel"><b>Departures</b><div class="design-hm-list">${DEPARTURES.map(([at, boat, berth]) =>
    `<div><span class="n q">${at}</span><b class="g">${boat}</b><span class="n">${berth}</span></div>`).join("")}</div></div>`;

  const deposits = `<div class="design-hm-panel g"><b>Deposits</b><div class="design-hm-list">${ARRIVALS.map(([, , boat, , , cents, paid]) =>
    `<div><span class="g">${boat}</span>${ui.money(cents)}<i class="design-hm-dep${paid ? "" : " due"}"></i></div>`).join("")}</div></div>`;

  const tidePanel = (() => {
    const x = (h) => (h / 24) * 240;
    const y = (h) => 62 - ((tide(h) - 0.4) / 2) * 52;
    const pts = Array.from({ length: 49 }, (_, i) => `${x(i / 2).toFixed(1)},${y(i / 2).toFixed(1)}`).join(" ");
    return `<div class="design-hm-panel g"><span style="display:flex;justify-content:space-between"><b>Tide</b><span class="q n">2.4 m 10:42</span></span>
      <svg class="design-hm-tide" viewBox="0 0 240 70" preserveAspectRatio="none"><polygon points="0,70 ${pts} 240,70" fill="currentColor" opacity="0.12"/><polyline points="${pts}" fill="none" stroke="currentColor" stroke-width="1.5" vector-effect="non-scaling-stroke"/>${ARRIVALS.map(([h]) => `<line x1="${x(h).toFixed(1)}" x2="${x(h).toFixed(1)}" y1="${y(h).toFixed(1)}" y2="70" stroke="currentColor" vector-effect="non-scaling-stroke"/>`).join("")}</svg></div>`;
  })();

  const printPanel = `<div class="design-hm-panel g"><b>Print view</b>
    <svg class="design-hm-paper" viewBox="0 0 110 80"><rect x="0.5" y="0.5" width="109" height="79" rx="2"/><path d="M10 12h34M10 24h90M10 31h90M10 38h90M10 45h62M10 57h90M10 64h90M10 71h48"/></svg></div>`;

  const head = `<div class="design-hm-head"><b class="h">Daily report</b><span class="q">Wed 2 Dec</span>
    <span class="design-hm-stat"><b>${ARRIVALS.length}</b><span class="q">arrivals</span></span><span class="design-hm-stat"><b>${DEPARTURES.length}</b><span class="q">departures</span></span><span class="design-hm-stat"><b>${ARRIVALS.filter((a) => !a[6]).length}</b><span class="q">unpaid</span></span>
    <span class="design-hm-btn">${em("doc", 1.1)}Print</span></div>`;

  /* The sample project's own screen, drawn to scale inside a canvas. Each version shows what had been built by then, and what its fixed comments asked for. */
  VC.harborMock = (version, overlay = "") => {
    const fixes = VC.state.design.versions.filter((v) => v.n <= version).flatMap((v) => v.fixes);
    const word = fixes.includes(2) ? "Slip" : "Berth";
    const arrivals = fixes.includes(1) ? [...ARRIVALS].sort((a, b) => a[6] - b[6]) : ARRIVALS;
    const two = (left, right, columns = "1fr 1fr") => `<div class="design-hm-cols" style="grid-template-columns:${columns}">${left}${right}</div>`;
    const body = version >= 4
      ? `${head}${two(`<div class="design-hm-col">${arrive(arrivals)}${depart}</div>`, `<div class="design-hm-col">${calendar(6, 7, word, true)}<div class="design-hm-row">${tidePanel}${printPanel}</div></div>`)}`
      : version === 3
        ? two(`<div class="design-hm-col">${arrive(arrivals)}${deposits}</div>`, `<div class="design-hm-col">${calendar(6, 7, word, true)}<div class="design-hm-row">${tidePanel}</div></div>`)
        : version === 2
          ? two(calendar(10, 10, word, true), deposits, "2.6fr 1fr")
          : calendar(10, 14, word, false);
    return `<div class="canvas design-frame"><div class="design-hm" role="img" aria-label="Harbor Booking prototype, version ${version}">
      <div class="design-hm-bar">${em("ship", 1.3)}<b>Harbor Booking</b><b>Today</b><span class="q">Calendar</span><span class="q">Boaters</span><span class="q" style="margin-left:auto">Port of Astoria</span></div>
      <div class="design-hm-body">${body}</div></div>${overlay}</div>`;
  };

  const STATE = { approved: ["ok", "Approved", "check"], changes: ["wait", "Changes wanted", "undo"], open: ["wait", "Comments open", "comment"], none: ["off", "No verdict yet", ""] };
  const COMMENT = { open: ["wait", "Open"], sent: ["run", "With an agent"], resolved: ["ok", "Resolved"] };
  const THREAD = { working: ["run", "Working"], waiting: ["wait", "Waiting on you"], review: ["ok", "Ready for review"], done: ["off", "Stopped"], merged: ["ok", "Merged"] };

  const commentsOn = (s, n) => s.design.comments.filter((c) => c.v === n);
  const stateOf = (s, n) => {
    const v = s.design.versions.find((x) => x.n === n);
    if (v.outcome) return v.outcome;
    const given = s.design.reviewers.filter((r) => r.verdict);
    if (given.some((r) => r.verdict === "changes")) return "changes";
    if (commentsOn(s, n).some((c) => c.state !== "resolved")) return "open";
    return given.length ? "approved" : "none";
  };
  const mark = (state, cls = "") => {
    const [tone, label, icon] = STATE[state || "none"];
    return `<span class="design-mark ${tone} ${cls}" role="img" aria-label="${label}" title="${label}">${icon ? ui.icon(icon, cls ? 18 : 12) : ""}</span>`;
  };
  const pins = (s, n) => commentsOn(s, n).map((c) => `<button type="button" class="pin${c.state === "resolved" ? " done" : ""}" style="left:${c.x}%;top:${c.y}%" data-act="design-pin" data-n="${c.n}" aria-current="${s.ui.pin === c.n}" aria-label="Comment ${c.n}, ${esc(c.by)}">${c.n}</button>`).join("");
  const comment = (s, c, foot = "") => {
    const on = s.ui.pin === c.n;
    const [tone, label] = COMMENT[c.state];
    return `<li class="card stack design-c" aria-current="${on}">
      <button type="button" class="design-c-head" data-act="design-pin" data-n="${c.n}" aria-expanded="${on}"><span class="pin design-n${c.state === "resolved" ? " done" : ""}" aria-hidden="true">${c.n}</span><strong class="clip grow">${esc(c.by)}</strong>
        ${c.fixedIn ? `<span class="small tone-ok nowrap">Fixed in v${c.fixedIn}</span>` : `<span class="quiet small num">${ui.ago(c.minutesAgo)}</span>`}${ui.dot(tone, label)}</button>
      <p${c.state === "resolved" ? ' class="quiet"' : ""}>${esc(c.text)}</p>
      ${c.replies.map((r) => `<div class="row top small">${ui.avatar(r.by)}<p class="grow">${esc(r.text)}</p></div>`).join("")}
      ${on ? foot : ""}</li>`;
  };
  const spine = (s) => {
    const p = s.projects.find((x) => x.id === "harbor");
    if (!p) return;
    const n = s.design.versions[0].n;
    const open = commentsOn(s, n).filter((c) => c.state !== "resolved").length;
    const state = stateOf(s, n);
    p.spine.design = state === "approved" ? ["ok", "approved"] : open ? ["wait", `${open} open comment${open === 1 ? "" : "s"}`] : state === "changes" ? ["wait", "changes wanted"] : ["off", "no verdict yet"];
  };
  VC.review = { STATE, commentsOn, stateOf, mark, pins, comment, spine };

  const vendorOf = (s, t) => s.accounts.find((a) => a.id === t.account).vendor;
  const merged = (t) => t.state === "done" && /^Merged/.test(t.summary);

  const actions = (s, c) => {
    if (c.state === "resolved") return "";
    const t = c.thread && s.threads.find((x) => x.id === c.thread);
    const live = t && (t.state !== "done" || merged(t));
    return `${t ? `<div class="well row small">${ui.mark(vendorOf(s, t))}<span class="clip grow">${esc(t.title)}</span>${ui.dot(...THREAD[merged(t) ? "merged" : t.state])}</div>` : ""}
      <div class="row wrap">${live ? "" : ui.btn("Send to an agent", "design-send", { kind: "primary", size: "sm", icon: "send", data: { n: c.n } })}
        ${live && t.state === "review" ? ui.btn("Merge", "merge-thread", { kind: "primary", size: "sm", data: { id: t.id } }) : ""}
        ${t ? ui.btn("Open thread", "open-thread", { size: "sm", icon: "chat", data: { id: t.id } }) : ""}
        ${ui.btn("Resolve", "design-resolve", { size: "sm", icon: "check", data: { n: c.n } })}</div>`;
  };

  const share = (s) => {
    const sh = s.design.share;
    const link = `https://${sh.url}`;
    return `<section class="card stack" aria-label="Share">
      <div class="row"><label class="row grow" for="design-share">${ui.icon("link")}<strong>Share link</strong></label><input type="checkbox" class="switch" id="design-share" data-model="design.share.on"${sh.on ? " checked" : ""}></div>
      <div class="cmd${sh.on ? "" : " design-off"}"><code>${esc(link)}</code><button type="button" class="btn ghost icon sm" data-act="copy" data-text="${esc(link)}" aria-label="Copy link"${sh.on ? "" : " disabled"}>${ui.icon("copy", 14)}</button></div>
      <div class="row between wrap"><div class="row small"><span class="quiet">Expires</span>${ui.seg("design.share.expires", [["never", "Never"], ["7", "7 days"], ["30", "30 days"]], { label: "Link expires" })}</div>
        <span class="row tight quiet" title="Views">${ui.icon("eye", 14)}<span class="num">${sh.views}</span><span class="sr">views</span></span></div>
      ${ui.btn("Open as a client", null, { go: "review", icon: "arrow" })}
    </section>`;
  };

  VC.screen("design", {
    shell: "project", title: "Design",
    render: (s) => {
      const d = s.design;
      const v = d.versions.find((x) => x.n === s.ui.designVersion) || d.versions[0];
      const list = commentsOn(s, v.n);
      const state = stateOf(s, v.n);
      const thumb = (x) => `<div class="card pick design-thumb" aria-current="${x === v}">
        ${VC.harborMock(x.n)}
        <span class="row tight small"><span class="num">v${x.n}</span>${ui.dot(...STATE[stateOf(s, x.n)])}<span class="quiet right">${ui.ago(x.minutesAgo)}</span></span>
        <span class="clip quiet tiny" style="display:block">${esc(x.note)}</span>
        <button type="button" class="design-cover" data-act="design-version" data-n="${x.n}" aria-pressed="${x === v}" aria-label="Version ${x.n}, ${esc(x.note)}, by ${esc(x.by)}"></button></div>`;
      return `<div class="page"><div class="design-grid">
        <div class="stack">
          <div class="scroll-x design-stage">${VC.harborMock(v.n, pins(s, v.n))}</div>
          <div class="design-thumbs" role="group" aria-label="Versions">${d.versions.map(thumb).join("")}</div>
        </div>
        <div class="stack">
          <section class="card stack" aria-label="Review of version ${v.n}">
            <div class="row">${mark(state, "lg")}<h2 class="grow">${STATE[state][1]}</h2><span class="num quiet">v${v.n}</span></div>
            ${v === d.versions[0] ? d.reviewers.map((r) => `<div class="row">${ui.avatar(r.name)}<span class="clip grow">${esc(r.name)}</span><span class="quiet small">${ui.ago(r.lastSeenMin)}</span>${mark(r.verdict)}</div>`).join("") : ""}
          </section>
          ${list.length ? `<ul class="stack" aria-label="Comments">${list.map((c) => comment(s, c, actions(s, c))).join("")}</ul>` : ""}
          ${share(s)}
        </div></div></div>`;
    },
  });

  VC.on("design-pin", (el) => { VC.state.ui.pin = Number(el.dataset.n); VC.state.ui.reviewDrop = null; });
  VC.on("design-version", (el) => {
    const s = VC.state;
    s.ui.designVersion = Number(el.dataset.n);
    const list = commentsOn(s, s.ui.designVersion);
    s.ui.pin = (list.find((c) => c.state !== "resolved") || list[0] || { n: null }).n;
  });

  VC.on("design-send", (el) => {
    const s = VC.state;
    const c = s.design.comments.find((x) => x.n === Number(el.dataset.n));
    const n = s.threads.length + 1;
    const spare = s.containers.find((x) => x.id === "hb-7" && !x.thread);
    const t = { id: `t${n + 10}`, title: c.text.slice(0, 48), state: "working", account: "a2", container: spare ? spare.id : null, branch: `review-${c.n}`, costCents: 0, startedMin: 0, summary: `From ${c.by}'s comment on version ${c.v}.`, diff: [0, 0], comment: c.n };
    s.threads.unshift(t);
    s.messages[t.id] = [{ from: "me", text: `${c.by} on version ${c.v} of the prototype: "${c.text}"` }, { from: "agent", text: "On it. Changing the prototype and the rule behind it." }];
    s.activity.push({ id: `x${n + 20}`, thread: t.id, kind: "agent", label: "Codex CLI", where: "MacBook Pro", state: "run", secs: 0 });
    if (spare) { spare.state = "busy"; spare.role = "Agent workspace"; spare.thread = t.id; }
    VC.project().running += 1;
    c.state = "sent";
    c.thread = t.id;
    VC.toast("Sent to Codex");
  });

  VC.on("design-resolve", (el) => {
    const s = VC.state;
    const c = s.design.comments.find((x) => x.n === Number(el.dataset.n));
    c.state = "resolved";
    spine(s);
    VC.toast(`Comment ${c.n} resolved`);
  });

  const handIn = (s, t) => {
    t.state = "review";
    t.diff = [18, 6];
    t.summary = "Prototype changed. Checks passed.";
    s.messages[t.id].push({ from: "agent", text: "Done. The prototype is changed and every check passed.", card: { kind: "review", thread: t.id } });
    s.activity = s.activity.filter((x) => x.thread !== t.id);
    s.envs.push({ id: `preview-${t.id}`, name: `Preview: ${t.title}`, url: `${t.branch}.harbor.preview.vibecloud.example`, state: "ok", version: "v42-rc", deployedMin: 0, by: "Codex CLI", expiresDays: 7 });
    s.runs.unshift({ id: `r-${479 + s.runs.length}`, title: t.title, thread: t.id, trigger: "push", state: "ok", secs: 171, costCents: 1, cacheHit: 0.95, box: t.container || "hb-7",
      stages: [["restore", "ok", 3, ""], ["gen", "ok", 2, ""], ["model", "ok", 4, ""], ["simulate", "ok", 24, ""], ["replay", "ok", 6, ""], ["types", "ok", 10, ""], ["proof", "ok", 62, "64 of 64"], ["tests", "ok", 29, ""], ["explore", "ok", 25, ""], ["preview", "ok", 6, `${t.branch}.harbor.preview`]] });
    const p = s.projects.find((x) => x.id === "harbor");
    if (p) p.running = Math.max(0, p.running - 1);
    VC.toast(`Ready for review: ${t.title}`);
  };

  const publish = (s, t, fixed) => {
    const d = s.design;
    const prev = d.versions[0];
    const n = prev.n + 1;
    prev.outcome = stateOf(s, prev.n);
    d.versions.unshift({ n, minutesAgo: 0, by: s.vendors[vendorOf(s, t)].harness, note: fixed[0].text.split(/(?<=[.?!])\s/)[0], fixes: fixed.map((c) => c.n) });
    d.comments.forEach((c) => { if (c.v === prev.n && c.state !== "resolved") c.v = n; });
    fixed.forEach((c) => { c.state = "resolved"; c.fixedIn = n; });
    d.reviewers.forEach((r) => { r.verdict = null; });
    if (s.ui.designVersion === prev.n) s.ui.designVersion = n;
    const folder = s.repo.files.find((f) => f[0] === "prototype/");
    if (folder) folder[1] = `version ${n}`;
    VC.toast(`Version ${n} published, reviewers told`);
  };

  /* The agent's side of the review loop: a thread started from a comment hands in after a few seconds, and a merged one publishes the next version. */
  VC.tick((s) => {
    let changed = false;
    s.threads.forEach((t) => {
      if (t.comment != null && t.state === "working") {
        t.left = (t.left ?? 8) - 1;
        if (t.left > 0) return;
        delete t.left;
        handIn(s, t);
        changed = true;
      }
      if (!merged(t)) return;
      const fixed = s.design.comments.filter((c) => c.state === "sent" && c.thread === t.id);
      if (!fixed.length) return;
      publish(s, t, fixed);
      changed = true;
    });
    if (!changed) return;
    spine(s);
    VC.render();
  });
})();
