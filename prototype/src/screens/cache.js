(() => {
  const { ui, esc } = VC;
  VC.css(`
.cache-hero { display: grid; gap: 1.5rem 2rem; grid-template-columns: repeat(auto-fit, minmax(min(12rem, 100%), 1fr)); align-items: start; }
@media (min-width: 64rem) { .cache-hero { grid-template-columns: auto auto minmax(0, 1fr) minmax(0, 1.3fr); } }
.cache-r0 { background: var(--foreground); }
.cache-r1 { background: color-mix(in oklch, var(--foreground) 55%, transparent); }
.cache-r2 { background: color-mix(in oklch, var(--foreground) 40%, transparent); }
.cache-lane { display: grid; grid-template-columns: 5.5rem minmax(0, 1fr) 3.25rem; gap: 0.375rem 0.75rem; align-items: center; }
.cache-lane > .cache-name { grid-area: 1 / 1; }
.cache-lane > .cache-track { grid-area: 1 / 2; }
.cache-lane > .cache-total { grid-area: 1 / 3; text-align: right; }
.cache-lane > .cache-key { grid-area: 2 / 2 / 3 / 4; }
.cache-track { display: flex; gap: 1px; height: 1.25rem; }
.cache-track > i { display: block; height: 100%; min-width: 3px; border-radius: 3px; }
.cache-axis { display: flex; justify-content: space-between; grid-area: 1 / 2; }
@media (max-width: 40rem) {
  .cache-lane { grid-template-columns: minmax(0, 1fr) auto; }
  .cache-lane > .cache-total { grid-area: 1 / 2; }
  .cache-lane > .cache-track { grid-area: 2 / 1 / 3 / 3; }
  .cache-lane > .cache-key { grid-area: 3 / 1 / 4 / 3; }
  .cache-lane > .cache-axis { grid-area: 1 / 1 / 2 / 3; }
}
.cache-access { display: block; width: 100%; max-width: 26rem; height: auto; margin-inline: auto; color: var(--foreground); }
.cache-access text { fill: currentColor; font-size: 11px; }
.cache-access .t { font-weight: 600; font-size: 12px; }
.cache-access .q { fill: var(--muted-foreground); color: var(--muted-foreground); }
.cache-access .zone { fill: var(--muted); }
.cache-access .node { fill: var(--card); stroke: var(--border); }
.cache-access .store { fill: var(--card); stroke: var(--foreground); stroke-width: 1.25; }
.cache-access .edge { fill: none; stroke: var(--input); stroke-width: 1.5; stroke-linecap: round; stroke-linejoin: round; }
.cache-access .no { stroke-dasharray: 3 4; }
.cache-access .stop { fill: var(--card); stroke: var(--foreground); stroke-width: 1.5; }
.cache-access .cross { fill: none; stroke: var(--foreground); stroke-width: 1.5; stroke-linecap: round; }
.cache-kinds > li { display: grid; grid-template-columns: minmax(11rem, 1.2fr) minmax(9rem, 2fr) 4.5rem 4.5rem 4.5rem 4.5rem; gap: 0.75rem 1rem; align-items: center; padding: 0.625rem 1rem; border-top: 1px solid var(--border); min-width: 0; }
.cache-kinds > li:first-child { border-top: 0; }
.cache-kinds > li > * { min-width: 0; }
.cache-head { font-size: 0.8125rem; color: var(--muted-foreground); }
.cache-kinds .r { text-align: right; }
.cache-k { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
@media (max-width: 60rem) {
  .cache-kinds > li { grid-template-columns: repeat(3, minmax(0, 1fr)) auto; }
  .cache-kinds > .cache-head { display: none; }
  .cache-kinds .cache-kind { grid-column: 1 / 4; }
  .cache-kinds .cache-clear { grid-area: 1 / 4; }
  .cache-kinds .cache-size { grid-column: 1 / 5; }
  .cache-kinds .r { text-align: left; }
  .cache-k { position: static; width: auto; height: auto; overflow: visible; clip-path: none; display: block; font-size: 0.75rem; color: var(--muted-foreground); }
}
`);

  const SHADES = ["cache-r0", "cache-r1", "cache-r2"];
  const total = (parts) => parts.reduce((n, [, v]) => n + v, 0);

  /* The organization's cache against its 20 GB, this project's part beside every other project's, and what it has cost this month: the Cache line on #usage. */
  const hero = (s) => {
    const c = s.cache;
    const reads = total(c.readers);
    const others = s.projects.filter((p) => p.id !== s.here).reduce((n, p) => n + VC.records(p.id).cache.sizeMb, 0);
    const billed = s.billing.readings.filter((r) => r.line === "Cache");
    const provider = billed.reduce((n, r) => n + r.costCents, 0);
    const markup = billed.reduce((n, r) => n + r.markupCents, 0);
    const project = VC.project().name;
    return `<div class="card cache-hero">
      <div class="stack tight"><div class="row loose"><span class="huge">${Math.round(c.hitRate * 100)}%</span><span role="img" aria-label="Hit rate over the last 7 days, from ${Math.round(c.week[0] * 100)}% to ${Math.round(c.week[c.week.length - 1] * 100)}%">${ui.spark(c.week, 104, 36)}</span></div><span class="small quiet">from cache, last 7 days</span></div>
      <div class="stack tight"><span class="big">${ui.dur(c.savedMin * 60)}</span><span class="small quiet">not spent installing</span></div>
      <div class="stack tight"><div class="row"><span class="big">${reads.toLocaleString("en-US")}</span><span class="small quiet">restores</span></div>${ui.bar(c.readers.map(([label, value], i) => ({ value, label, tone: SHADES[i] })), "Restores by who read the cache")}
        <div class="row wrap small quiet">${c.readers.map(([label], i) => `<span class="row tight nowrap"><span class="swatch ${SHADES[i]}"></span>${label}</span>`).join("")}</div></div>
      <div class="stack tight"><div class="row between base"><span class="big nowrap">${ui.bytes(c.sizeMb + others)}</span><span class="small quiet">of ${ui.bytes(c.capMb)}</span></div>${ui.bar([{ value: c.sizeMb, label: project, tone: "cache-r0" }, { value: others, label: "Other projects", tone: "cache-r2" }, { value: Math.max(0, c.capMb - c.sizeMb - others), label: "Free", tone: "cache-free" }], `${project} ${ui.bytes(c.sizeMb)}, other projects ${ui.bytes(others)}, of ${ui.bytes(c.capMb)} for ${s.org.name}`)}
        <div class="row wrap small quiet">${[[project, c.sizeMb, "cache-r0"], ["Other projects", others, "cache-r2"]].filter(([, mb]) => mb).map(([label, mb, shade]) => `<span class="row tight nowrap"><span class="swatch ${shade}"></span>${esc(label)} <span class="num">${ui.bytes(mb)}</span></span>`).join("")}</div>
        <span class="small quiet">${ui.money(provider)} + ${ui.money(markup)} markup this month</span></div>
    </div>`;
  };

  const lane = (name, parts, scale) => {
    const secs = total(parts);
    return `<div class="cache-lane" role="img" aria-label="${name}: ${secs} seconds. ${parts.map(([label, v]) => `${label} ${v} seconds`).join(", ")}">
      <strong class="cache-name">${name}</strong>
      <div class="cache-track">${parts.map(([label, v], i) => `<i class="${SHADES[i]}" style="width:${((v / scale) * 100).toFixed(2)}%" title="${esc(label)}"></i>`).join("")}</div>
      <span class="cache-total big">${secs}s</span>
      <div class="cache-key row wrap tiny quiet">${parts.map(([label, v], i) => `<span class="row tight"><span class="swatch ${SHADES[i]}"></span>${esc(label)} <span class="num">${v}s</span></span>`).join("")}</div>
    </div>`;
  };

  const startup = (s) => {
    const { cached, cold } = s.cache.start;
    const scale = total(cold);
    return `<div class="card stack loose">
      <div class="row between"><span class="small quiet">One container start</span><span class="row tight"><span class="big">${Math.round(scale / total(cached))}×</span><span class="small quiet">faster</span></span></div>
      ${lane("From cache", cached, scale)}
      ${lane("Cold", cold, scale)}
      <div class="cache-lane" aria-hidden="true"><div class="cache-axis tiny quiet num">${[0, 0.25, 0.5, 0.75, 1].map((f) => `<span>${Math.round(scale * f)}s</span>`).join("")}</div></div>
    </div>`;
  };

  const access = () => {
    const name = VC.project().name;
    const label = name.length > 30 ? `${name.slice(0, 29)}…` : name;
    const glyph = (icon, x, y) => `<g class="q" transform="translate(${x} ${y})">${ui.icon(icon, 14)}</g>`;
    return `<div class="card stack">
      <span class="small quiet">Who reads what</span>
      <svg class="cache-access" viewBox="0 0 340 290" role="img" aria-label="Inside ${esc(name)}: any run, in a container, a check or on your machine, reads and writes packages and build outputs, and reads proof results. Only a check on a merged change writes proof results. ${esc(name)} reads the shared public packages and toolchains. Other organizations read the shared ones and nothing of ${esc(name)}.">
        <rect class="zone" x="1" y="1" width="338" height="172" rx="12"/>
        <text class="t" x="14" y="21">${esc(label)}</text>
        <rect class="node" x="12" y="34" width="100" height="50" rx="8"/>
        <text x="62" y="54" text-anchor="middle">Any run</text>
        ${glyph("box", 33, 61)}${glyph("runs", 55, 61)}${glyph("desktop", 77, 61)}
        <rect class="store" x="204" y="34" width="124" height="50" rx="4"/>
        <text class="t" x="266" y="55" text-anchor="middle">Packages</text>
        <text class="t" x="266" y="71" text-anchor="middle">Build outputs</text>
        <path class="edge" d="M118 52H198M122 48l-4 4 4 4M194 48l4 4-4 4"/>
        <text x="158" y="45" text-anchor="middle">read, write</text>
        <path class="edge" d="M118 76L198 122M189.900 122L198 122 193.900 115"/>
        <text x="170" y="96">read</text>
        <rect class="node" x="12" y="112" width="100" height="50" rx="8"/>
        <text x="62" y="134" text-anchor="middle">Merged check</text>
        <text class="q" x="62" y="149" text-anchor="middle">trusted</text>
        <rect class="store" x="204" y="112" width="124" height="50" rx="4"/>
        <text class="t" x="266" y="141" text-anchor="middle">Proof results</text>
        <path class="edge" d="M118 144H198M194 140l4 4-4 4"/>
        <text x="158" y="158" text-anchor="middle">write</text>
        <rect class="node" x="12" y="228" width="100" height="54" rx="8"/>
        <text x="62" y="252" text-anchor="middle">Other</text>
        <text x="62" y="267" text-anchor="middle">organizations</text>
        <rect class="store" x="172" y="228" width="156" height="54" rx="4"/>
        <text class="t" x="250" y="251" text-anchor="middle">Shared</text>
        <text class="q" x="250" y="267" text-anchor="middle">public packages, toolchains</text>
        <path class="edge" d="M118 255H166M162 251l4 4-4 4"/>
        <text x="141" y="247" text-anchor="middle">read</text>
        <path class="edge" d="M266 173V222M262 218l4 4 4-4"/>
        <text x="274" y="203">read</text>
        <path class="edge no" d="M62 228V184"/>
        <circle class="stop" cx="62" cy="173" r="8"/>
        <path class="cross" d="M58.500 169.500l7 7M65.500 169.500l-7 7"/>
      </svg>
    </div>`;
  };

  const kinds = (s) => {
    const max = Math.max(...s.cache.kinds.map((k) => k.sizeMb), 1);
    return `<div class="card flush"><ul class="cache-kinds">
      <li class="cache-head" aria-hidden="true"><span></span><span>Size</span><span class="r">Restores</span><span class="r">Takes</span><span class="r">Kept</span><span></span></li>
      ${s.cache.kinds.map((k, i) => `<li>
        <div class="cache-kind stack tight"><strong class="clip">${esc(k.name)}</strong><span class="tiny quiet clip">${esc(k.what)}</span></div>
        <div class="cache-size row">${ui.meter(k.sizeMb, max, "thick grow", `${k.name}: ${ui.bytes(k.sizeMb)}`)}<span class="num nowrap small">${ui.bytes(k.sizeMb)}</span></div>
        <div class="r"><span class="cache-k">Restores</span><span class="num">${k.hits.toLocaleString("en-US")}</span></div>
        <div class="r"><span class="cache-k">Takes</span><span class="num">${k.restoreSecs}s</span></div>
        <div class="r"><span class="cache-k">Kept unused</span><span class="num">${k.keepDays}d</span></div>
        <div class="cache-clear r">${ui.btn("Clear", "open-dialog", { size: "sm", disabled: !k.sizeMb, label: `Clear ${k.name}`, data: { name: "cache-clear", arg: i } })}</div>
      </li>`).join("")}
    </ul></div>`;
  };

  VC.screen("cache", {
    shell: "project", title: "Cache",
    render: (s) => `<div class="page">
        <h1>Cache</h1>
        ${hero(s)}
        <div class="split">${startup(s)}${access()}</div>
        ${kinds(s)}
      </div>`,
  });

  VC.dialog("cache-clear", {
    title: "Clear cache",
    render: (s) => {
      const k = s.cache.kinds[Number(s.ui.dialogArg)];
      if (!k) return "";
      return `<div class="stack">
        <div class="row between"><div class="stack tight"><strong>${esc(k.name)}</strong><span class="small quiet">${esc(k.what)}</span></div><span class="big">${ui.bytes(k.sizeMb)}</span></div>
        <p class="small">The next start rebuilds it once, then it is cached again.</p>
        <div class="row">${ui.btn("Clear", "cache-clear", { kind: "danger", icon: "trash", data: { index: s.ui.dialogArg } })}${ui.btn("Keep", "close-dialog")}</div>
      </div>`;
    },
  });

  VC.on("cache-clear", (el) => {
    const s = VC.state;
    const k = s.cache.kinds[Number(el.dataset.index)];
    s.cache.sizeMb -= k.sizeMb;
    VC.toast(`Cleared ${ui.bytes(k.sizeMb)} of ${k.name.toLowerCase()}`);
    k.sizeMb = 0;
    s.ui.dialog = null;
  });
})();
