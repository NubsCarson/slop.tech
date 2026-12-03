(() => {
  const { ui, esc } = VC;

  /* A thread started from a client's comment names it (comment); the thread that draws a project's first screen says so (screen). */
  Object.assign(VC_SEED.ui, { reviewDrop: null, reviewReply: "", reviewNameDraft: "" });

  VC.css(`
.design-grid { display: grid; gap: 1rem; grid-template-columns: minmax(0, 1fr) 21rem; align-items: start; }
@media (max-width: 64rem) { .design-grid { grid-template-columns: minmax(0, 1fr); } }
@media (max-width: 40rem) { .design-wide > .design-frame { width: 46rem; } .design-wide { mask-image: linear-gradient(to right, #000 85%, transparent); } }
.design-frame { container-type: inline-size; aspect-ratio: 16 / 10; border: 1px solid var(--border); }
.design-frame .pin { padding: 0; cursor: pointer; z-index: 1; }
.design-changed { outline: 0.15em dashed var(--ok); outline-offset: 0.25em; background: color-mix(in oklch, var(--ok) 10%, var(--card)); }
i.design-changed { position: absolute; width: 24%; height: 18%; transform: translate(-50%, -50%); outline-offset: 0; border-radius: 0.5rem; background: color-mix(in oklch, var(--ok) 10%, transparent); pointer-events: none; }
.design-frame .pin[aria-current="true"] { outline: 2px solid var(--foreground); outline-offset: 2px; }
.design-n { position: static; margin: 0; box-shadow: none; flex: none; display: inline-block; }
.design-thumbs { display: grid; gap: 0.75rem; grid-template-columns: repeat(auto-fill, minmax(9rem, 1fr)); }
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
.design-link > code { font-size: 0.75rem; white-space: normal; overflow-wrap: anywhere; }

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
.design-hm-list .g { min-width: 0; overflow: hidden; text-overflow: ellipsis; }
.design-hm-meter { flex: none; height: 0.7em; border-radius: 1em; background: var(--muted); overflow: hidden; }
.design-hm-meter > i { display: block; height: 100%; background: var(--ok); }
.design-sk-phones { flex: 1; min-height: 0; display: flex; justify-content: center; gap: 3em; padding: 2.4em 2em; }
.design-sk-phone { flex: 0 1 16em; display: flex; flex-direction: column; gap: 0.8em; padding: 1.4em 1.1em; background: var(--card); border: 1px solid var(--border); border-radius: 2.2em; overflow: hidden; }
.design-sk-badge { margin-left: auto; padding: 0 0.6em; border-radius: 1em; background: var(--warn); color: var(--card); font: 500 0.9em/1.5 var(--mono); }
.design-empty { display: grid; place-items: center; border-style: dashed; background: none; }
`);

  const WEEK = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  /* A column of the calendar as a date: column 1 is today, the day the bill is on. */
  const dayOf = (d) => {
    const at = new Date(2026, 11, VC_SEED.billing.day - 1 + d);
    return `${WEEK[at.getDay()]} ${at.getDate()}`;
  };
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
  const clock = (hour) => `${String(Math.floor(hour) % 24).padStart(2, "0")}:${String(Math.round((hour % 1) * 60)).padStart(2, "0")}`;
  const highWater = (hour) => clock(10.7 + Math.ceil((hour - 10.7) / 12.42) * 12.42);
  const em = (name, size) => ui.icon(name).replace(/width="\d+" height="\d+"/, `width="${size}em" height="${size}em"`);

  const changed = (hit) => (hit ? " design-changed" : "");
  const calendar = (rows, days, word, deposits, hit) => `<div class="design-hm-panel g${changed(hit)}"><b>${word} calendar</b>
    <div class="design-hm-cal" style="grid-template-columns:3.6em repeat(${days},1fr);grid-template-rows:auto repeat(${rows},1fr)">
      <i class="today" style="grid-column:3;grid-row:1/-1"></i>
      ${Array.from({ length: days }, (_, d) => `<span class="day" style="grid-column:${d + 2};grid-row:1">${dayOf(d)}</span>`).join("")}
      ${BERTHS.slice(0, rows).map((b, r) => `<span class="line" style="grid-row:${r + 2}"></span><span class="berth" style="grid-row:${r + 2}">${b}</span>`).join("")}
      ${STAYS.filter(([r, a]) => r < rows && a < days).map(([r, a, n, boat, paid]) => `<span class="stay${deposits && !paid ? " due" : ""}" style="grid-row:${r + 2};grid-column:${a + 2}/span ${Math.min(n, days - a)}">${boat}</span>`).join("")}
    </div></div>`;

  const arrive = (list, tides, hit) => `<div class="design-hm-panel${changed(hit)}"><b>Arrivals</b><div class="design-hm-list">${list.map(([hour, at, boat, feet, berth, , paid]) =>
    `<div><span class="n q">${at}</span><span class="g"><b>${boat}</b> <span class="q">${feet} ft</span></span><span class="n">${berth}</span><span class="n q">${tide(hour).toFixed(1)} m</span>${tides ? `<span class="n q">HW ${highWater(hour)}</span>` : ""}<i class="design-hm-dep${paid ? "" : " due"}"></i></div>`).join("")}</div></div>`;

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

  const head = `<div class="design-hm-head"><b class="h">Daily report</b><span class="q">${dayOf(1)} ${VC_SEED.billing.month.slice(0, 3)}</span>
    <span class="design-hm-stat"><b>${ARRIVALS.length}</b><span class="q">arrivals</span></span><span class="design-hm-stat"><b>${DEPARTURES.length}</b><span class="q">departures</span></span><span class="design-hm-stat"><b>${ARRIVALS.filter((a) => !a[6]).length}</b><span class="q">unpaid</span></span>
    <span class="design-hm-btn">${em("doc", 1.1)}Print</span></div>`;

  /* Harbor Booking's own screen, drawn to scale inside a canvas. Each version shows what had been built by then and what its fixed comments asked for, the panel a comment changed marked in the version that changed it. */
  const PANEL = { 1: "arrivals", 2: "calendar", 4: "arrivals" };
  const harbor = (version, fixed, overlay) => {
    const fixes = VC.state.design.versions.filter((v) => v.n <= version).flatMap((v) => v.fixes);
    const hit = (panel) => fixed.some((c) => PANEL[c.n] === panel);
    const word = fixes.includes(2) ? "Slip" : "Berth";
    const arrivals = fixes.includes(1) ? [...ARRIVALS].sort((a, b) => a[6] - b[6]) : ARRIVALS;
    const list = arrive(arrivals, fixes.includes(4), hit("arrivals"));
    const cal = (rows, days, deposits) => calendar(rows, days, word, deposits, hit("calendar"));
    const two = (left, right, columns = "1fr 1fr") => `<div class="design-hm-cols" style="grid-template-columns:${columns}">${left}${right}</div>`;
    const body = version >= 4
      ? `${head}${two(`<div class="design-hm-col">${list}${depart}</div>`, `<div class="design-hm-col">${cal(6, 7, true)}<div class="design-hm-row">${tidePanel}${printPanel}</div></div>`)}`
      : version === 3
        ? two(`<div class="design-hm-col">${list}${deposits}</div>`, `<div class="design-hm-col">${cal(6, 7, true)}<div class="design-hm-row">${tidePanel}</div></div>`)
        : version === 2
          ? two(cal(10, 10, true), deposits, "2.6fr 1fr")
          : cal(10, 14, false);
    return `<div class="canvas design-frame"><div class="design-hm" role="img" aria-label="Harbor Booking prototype, version ${version}">
      <div class="design-hm-bar">${em("ship", 1.3)}<b>Harbor Booking</b><b>Today</b><span class="q">Calendar</span><span class="q">Boaters</span><span class="q" style="margin-left:auto">Port of Astoria</span></div>
      <div class="design-hm-body">${body}</div></div>${overlay}</div>`;
  };

  /* Any other app, sketched from its design screen: a version shows one panel more than the one before, on phones for a phone app. */
  const sketch = (s, version, overlay) => {
    const p = VC.project();
    const sc = s.design.screen;
    const shown = sc.panels.slice(0, Math.min(sc.panels.length, version + 1));
    const panel = (x) => `<div class="design-hm-panel g">${x.badge ? `<span style="display:flex;align-items:center"><b>${esc(x.title)}</b><span class="design-sk-badge">${x.badge}</span></span>` : `<b>${esc(x.title)}</b>`}
      <div class="design-hm-list">${x.rows.map(([what, value]) => `<div><span class="g">${esc(what)}</span><span class="q n">${esc(value)}</span></div>`).join("")}</div></div>`;
    const body = sc.phone
      ? `<div class="design-sk-phones">${shown.map((x) => `<div class="design-sk-phone"><b>${esc(p.name)}</b>${panel(x)}</div>`).join("")}</div>`
      : `<div class="design-hm-bar">${em("globe", 1.3)}${sc.nav.map((n, i) => (i ? `<span class="q">${esc(n)}</span>` : `<b>${esc(n)}</b>`)).join("")}</div>
        <div class="design-hm-body"><div class="design-hm-cols" style="grid-template-columns:repeat(${shown.length},1fr)">${shown.map(panel).join("")}</div></div>`;
    return `<div class="canvas design-frame"><div class="design-hm" role="img" aria-label="${esc(p.name)} prototype, version ${version}">${body}</div>${overlay}</div>`;
  };
  const INVOICES = [["Sea Otter", "A-03", 41200, false], ["Kittiwake", "C-14", 38000, true], ["Wren", "B-07", 29500, true], ["Nordlys", "A-06", 40400, false], ["Halcyon", "C-02", 33800, true], ["Tern", "A-01", 27600, true], ["Gannet", "B-02", 31200, true], ["Petrel", "D-04", 30100, true]];
  const PAID = [61, 74];
  const REFUNDS = [["Tern", 3800], ["Plover", 2400]];
  const ledger = (version, overlay = "") => {
    const refunds = version >= 2;
    const pdf = version >= 3;
    const invoices = `<div class="design-hm-panel g"><b>December invoices</b><div class="design-hm-list">${INVOICES.map(([boat, slip, cents, paid]) => {
      const back = refunds && REFUNDS.find(([b]) => b === boat);
      return `<div><i class="design-hm-dep${paid ? "" : " due"}"></i><b class="g">${boat}</b><span class="n q">${slip}</span>${back ? `<span class="n q">−${ui.usd(back[1])}</span>` : ""}<span class="n">${ui.usd(cents)}</span></div>`;
    }).join("")}</div></div>`;
    const paid = `<div class="design-hm-panel"><span style="display:flex;justify-content:space-between"><b>Paid</b><span class="n">${PAID[0]} of ${PAID[1]}</span></span><span class="design-hm-meter"><i style="width:${((PAID[0] / PAID[1]) * 100).toFixed(1)}%"></i></span></div>`;
    const back = `<div class="design-hm-panel g"><b>Refunds</b><div class="design-hm-list">${REFUNDS.map(([boat, cents]) => `<div><span class="g">${boat}</span><span class="n">${ui.usd(cents)}</span></div>`).join("")}</div></div>`;
    const statement = `<div class="design-hm-panel g"><span style="display:flex;justify-content:space-between"><b>Statement</b><span class="q n">Sea Otter</span></span>
      <svg class="design-hm-paper" viewBox="0 0 80 100" style="width:100%"><rect x="0.5" y="0.5" width="79" height="99" rx="2"/><path d="M8 12h30M8 26h64M8 33h64M8 40h40M8 54h64M8 61h52M8 75h64M50 88h22"/></svg></div>`;
    const head = `<div class="design-hm-head"><b class="h">Invoices</b><span class="design-hm-stat"><b>${PAID[1]}</b><span class="q">invoices</span></span><span class="design-hm-stat"><b>${PAID[1] - PAID[0]}</b><span class="q">unpaid</span></span>${pdf ? `<span class="design-hm-btn">${em("download", 1.1)}PDF</span>` : ""}</div>`;
    const cols = pdf ? "1.6fr 1fr 1fr" : refunds ? "1.6fr 1fr" : "1fr";
    return `<div class="canvas design-frame"><div class="design-hm" role="img" aria-label="Ledgerline prototype, version ${version}">
      <div class="design-hm-bar">${em("receipt", 1.3)}<b>Ledgerline</b><b>Invoices</b><span class="q">Boaters</span><span class="q">Statements</span><span class="q" style="margin-left:auto">Tidewater</span></div>
      <div class="design-hm-body">${head}<div class="design-hm-cols" style="grid-template-columns:${cols}">${invoices}${refunds ? `<div class="design-hm-col">${paid}${back}</div>` : ""}${pdf ? statement : ""}</div></div></div>${overlay}</div>`;
  };
  /* Each version marks where it changed what a comment asked for: the panel it changed on Harbor Booking's screen, else the place the comment was pinned. */
  VC.mock = (s, version, pinned = "") => {
    const fixed = s.design.comments.filter((c) => c.fixedIn === version);
    const at = (list) => `${list.map((c) => `<i class="design-changed" style="left:${c.x}%;top:${c.y}%" title="Changed for comment ${c.n}"></i>`).join("")}${pinned}`;
    if (s.design.canvas === "harbor") return harbor(version, fixed, at(fixed.filter((c) => !PANEL[c.n])));
    return s.design.canvas === "ledgerline" ? ledger(version, at(fixed)) : sketch(s, version, at(fixed));
  };

  const STATE = { approved: ["ok", "Approved", "check"], changes: ["wait", "Changes wanted", "undo"], open: ["wait", "Comments open", "comment"], none: ["off", "No verdict yet", ""] };
  const COMMENT = { open: ["wait", "Open"], resolved: ["ok", "Resolved"] };
  /* A comment sent to an agent reads as its thread does; green is kept for resolved. */
  const SENT = { working: ["run", "With an agent"], waiting: ["wait", "The agent has a question"], review: ["wait", "Fix ready to merge"] };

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
    const t = c.state === "sent" && s.threads.find((x) => x.id === c.thread);
    const [tone, label] = COMMENT[c.state] || (t && SENT[t.state]) || COMMENT.open;
    return `<li class="card stack design-c" aria-current="${on}">
      <button type="button" class="design-c-head" data-act="design-pin" data-n="${c.n}" aria-expanded="${on}"><span class="pin design-n${c.state === "resolved" ? " done" : ""}" aria-hidden="true">${c.n}</span><strong class="clip grow">${esc(c.by)}</strong>
        ${c.fixedIn ? `<span class="small tone-ok nowrap">Fixed in v${c.fixedIn}</span>` : `<span class="quiet small num">${ui.ago(c.minutesAgo)}</span>`}${ui.dot(tone, label)}</button>
      <p${c.state === "resolved" ? ' class="quiet"' : ""}>${esc(c.text)}</p>
      ${c.replies.map((r) => `<div class="row top small">${ui.avatar(r.by)}<p class="grow">${esc(r.text)}</p></div>`).join("")}
      ${on ? foot : ""}</li>`;
  };
  const spine = (s) => {
    const p = s.projects.find((x) => x.id === s.here);
    if (!p || !s.design.versions.length) return;
    const n = s.design.versions[0].n;
    const open = commentsOn(s, n).filter((c) => c.state !== "resolved").length;
    const state = stateOf(s, n);
    p.spine.design = state === "approved" ? ["ok", "approved"] : open ? ["wait", `${open} open comment${open === 1 ? "" : "s"}`] : state === "changes" ? ["wait", "changes wanted"] : ["off", "no verdict yet"];
  };
  VC.review = { commentsOn, pins, comment, spine };

  const vendor = (s, t) => s.vendors[VC.account(t.account).vendor];
  const gist = (text) => text.split(/(?<=[.?!])\s/)[0].replace(/\.$/, "");
  const merged = (t) => t.state === "done" && /^Merged/.test(t.summary);

  const actions = (s, c) => {
    if (c.state === "resolved") return "";
    const t = c.thread && s.threads.find((x) => x.id === c.thread);
    const live = t && (t.state !== "done" || merged(t));
    return `${t ? `<div class="well row small">${ui.mark(VC.account(t.account).vendor)}<span class="clip grow">${esc(t.comment === c.n ? vendor(s, t).harness : t.title)}</span></div>` : ""}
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
      <div class="cmd design-link${sh.on ? "" : " design-off"}"><code>${esc(sh.url)}</code><button type="button" class="btn ghost icon sm" data-act="copy" data-text="${esc(link)}" aria-label="Copy link"${sh.on ? "" : " disabled"}>${ui.icon("copy", 14)}</button></div>
      <div class="row between wrap"><div class="row small"><span class="quiet">Expires</span>${ui.seg("design.share.expires", [["never", "Never"], ["7", "7 days"], ["30", "30 days"]], { label: "Link expires" })}</div>
        <span class="row tight quiet" title="Views">${ui.icon("eye", 14)}<span class="num">${sh.views}</span><span class="sr">views</span></span></div>
      ${ui.btn("Open as a client", null, { go: "review", icon: "arrow" })}
    </section>`;
  };

  VC.screen("design", {
    shell: "project", title: "Design",
    render: (s) => {
      const d = s.design;
      if (!d.versions.length) return first(s);
      const v = d.versions.find((x) => x.n === s.ui.designVersion) || d.versions[0];
      const list = commentsOn(s, v.n);
      const state = stateOf(s, v.n);
      const thumb = (x) => `<div class="card pick design-thumb" aria-current="${x === v}">
        ${VC.mock(s, x.n)}
        <span class="row tight small"><span class="num">v${x.n}</span>${ui.dot(...STATE[stateOf(s, x.n)])}<span class="quiet right">${ui.ago(x.minutesAgo)}</span></span>
        <span class="clip quiet tiny" style="display:block">${esc(x.note)}</span>
        <button type="button" class="design-cover" data-act="design-version" data-n="${x.n}" aria-pressed="${x === v}" aria-label="Version ${x.n}, ${esc(x.note)}, by ${esc(x.by)}"></button></div>`;
      return `<div class="page"><div class="design-grid">
        <div class="stack">
          <div class="scroll-x design-wide">${VC.mock(s, v.n, pins(s, v.n))}</div>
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

  /* Before there is a prototype: the canvas waits for the thread that draws the first screen. */
  const first = (s) => {
    const t = s.threads.find((x) => x.screen && x.state !== "done");
    return `<div class="page"><div class="canvas design-frame design-empty" aria-label="No prototype yet"><div class="stack" style="align-items:center">${ui.icon("design", 40)}
      ${t ? `<button type="button" class="btn" data-act="open-thread" data-id="${t.id}">${ui.dot(t.state === "review" ? "ok" : "run", t.state)}<span>${esc(t.title)}</span></button>`
        : ui.btn("Draw the first screen", "design-first", { kind: "primary", icon: "play" })}</div></div></div>`;
  };
  VC.on("design-first", () => {
    const s = VC.state;
    if (VC.project().capPaused) { VC.toast("Paused at the cap. Nothing new starts"); return; }
    const t = VC.startThread(s, { title: "First screen", screen: true, messages: [{ from: "agent", text: "Drawing the first screen from the PRD." }] });
    VC.toast(`Thread started: ${t.title}`);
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
    const t = VC.startThread(s, { title: gist(c.text), branch: `review-${c.n}`, diff: [18, 6], comment: c.n,
      messages: [{ from: "me", text: `${c.by} on version ${c.v} of the prototype: "${c.text}"` }, { from: "agent", text: "On it. Changing the prototype and the rule behind it." }] });
    c.state = "sent";
    c.thread = t.id;
    VC.toast(`Sent to ${vendor(s, t).name}`);
  });

  VC.on("design-resolve", (el) => {
    const s = VC.state;
    const c = s.design.comments.find((x) => x.n === Number(el.dataset.n));
    c.state = "resolved";
    spine(s);
    VC.toast(`Comment ${c.n} resolved`);
  });

  const publish = (s, t, fixed) => {
    const d = s.design;
    const prev = d.versions[0];
    const n = prev.n + 1;
    prev.outcome = stateOf(s, prev.n);
    d.versions.unshift({ n, minutesAgo: 0, by: vendor(s, t).harness, note: gist(fixed[0].text), fixes: fixed.map((c) => c.n) });
    d.comments.forEach((c) => { if (c.v === prev.n && c.state !== "resolved") c.v = n; });
    fixed.forEach((c) => { c.state = "resolved"; c.fixedIn = n; });
    d.reviewers.forEach((r) => { r.verdict = null; });
    if (s.ui.designVersion === prev.n) s.ui.designVersion = n;
    const folder = s.repo.files.find((f) => f[0] === "prototype/");
    if (folder) folder[1] = `version ${n}`;
    (s.messages.root ||= []).push({ from: "agent", text: `Version ${n} of the prototype published, reviewers told.` });
  };

  /* A merged thread publishes the next version of the prototype: its first screen, or the fix for the comments sent to it. */
  VC.tick((s) => {
    let changed = false;
    s.threads.forEach((t) => {
      if (!merged(t)) return;
      if (t.screen && !s.design.versions.length) {
        s.design.versions.unshift({ n: 1, minutesAgo: 0, by: vendor(s, t).harness, note: "First screen", fixes: [] });
        s.design.share.on = true;
        s.ui.designVersion = 1;
        VC.toast("Version 1 of the prototype is ready to share");
        changed = true;
        return;
      }
      const fixed = s.design.comments.filter((c) => c.state === "sent" && c.thread === t.id);
      if (!fixed.length) return;
      publish(s, t, fixed);
      changed = true;
    });
    if (!changed) return;
    spine(s);
    VC.render();
  }, { each: true });
})();
