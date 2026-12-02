(() => {
  const { ui, esc } = VC;
  VC_SEED.containersDeleted = 2;
  VC.css(`
.containers-life { display: block; width: 100%; max-width: 31rem; height: auto; margin-inline: auto; color: var(--foreground); }
.containers-life text { fill: currentColor; font-size: 11px; }
.containers-life .n { font: 500 20px/1 var(--mono); }
.containers-life .q { fill: var(--muted-foreground); }
.containers-life .node { fill: var(--card); stroke: var(--border); }
.containers-life .gone { stroke: var(--input); stroke-dasharray: 3 3; }
.containers-life .zone { fill: var(--muted); }
.containers-life .edge { fill: none; stroke: var(--input); stroke-width: 1.5; stroke-linecap: round; stroke-linejoin: round; }
.containers-life .d-run { fill: var(--brand); }
.containers-life .d-ok { fill: var(--ok); }
.containers-life .d-off { fill: none; stroke: var(--input); stroke-width: 1.5; }
.containers-b0 { background: var(--foreground); }
.containers-b1 { background: color-mix(in oklch, var(--foreground) 58%, transparent); }
.containers-b2 { background: color-mix(in oklch, var(--foreground) 34%, transparent); }
.containers-b3 { background: color-mix(in oklch, var(--foreground) 18%, transparent); }
.containers-top { display: grid; gap: 1rem; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); grid-template-areas: "hero life" "policy life"; }
.containers-top > :nth-child(1) { grid-area: hero; }
.containers-top > :nth-child(2) { grid-area: life; display: flex; align-items: center; }
.containers-top > :nth-child(3) { grid-area: policy; }
@media (max-width: 60rem) { .containers-top { grid-template-columns: minmax(0, 1fr); grid-template-areas: "hero" "life" "policy"; } }
.containers-rows > li { display: grid; grid-template-columns: minmax(14rem, 1.2fr) minmax(8rem, 1.3fr) 6.5rem 5rem 8.5rem 5rem 7.5rem; gap: 0.75rem; align-items: center; padding: 0.625rem 1rem; border-top: 1px solid var(--border); min-width: 0; }
.containers-rows > li:first-child { border-top: 0; }
.containers-rows > li > * { min-width: 0; }
.containers-head { font-size: 0.8125rem; color: var(--muted-foreground); }
.containers-k { display: none; }
.containers-acts { display: flex; gap: 0.25rem; justify-content: flex-end; }
.containers-link { border: 0; background: none; padding: 0; color: var(--brand); text-align: left; max-width: 100%; }
.containers-link:hover { text-decoration: underline; }
@media (max-width: 68rem) {
  .containers-rows > li { display: flex; flex-wrap: wrap; gap: 0.5rem 1.25rem; }
  .containers-rows > .containers-head { display: none; }
  .containers-who { flex: 1 1 8rem; }
  .containers-acts { order: 1; }
  .containers-thread { order: 2; flex: 1 1 100%; }
  .containers-stat { order: 3; flex: 0 1 auto; min-width: 4.5rem; }
  .containers-stat:empty { display: none; }
  .containers-k { display: block; font-size: 0.75rem; color: var(--muted-foreground); }
}
.containers-policy { display: grid; gap: 1.25rem 1.5rem; grid-template-columns: repeat(2, minmax(0, 1fr)); align-items: start; }
.containers-value { min-width: 4.25rem; text-align: center; }
.containers-sweeps > li { display: grid; grid-template-columns: 2.25rem 0.75rem minmax(0, 1fr) auto; gap: 0.625rem; align-items: start; padding-bottom: 0.875rem; position: relative; }
.containers-sweeps > li:last-child { padding-bottom: 0; }
.containers-sweeps > li > i { width: 0.5rem; height: 0.5rem; border-radius: 50%; background: var(--foreground); margin: 0.4rem auto 0; }
.containers-sweeps > li:not(:last-child)::before { content: ""; position: absolute; left: 3.21rem; top: 1.1rem; bottom: -0.2rem; border-left: 1.5px solid var(--border); }
.containers-ends { display: grid; grid-template-columns: minmax(8rem, 1fr) minmax(0, 1.3fr); gap: 0.625rem 1rem; align-items: center; }
.containers-track { position: relative; height: 0.5rem; border-radius: 1rem; background: var(--muted); }
.containers-track > i { position: absolute; inset: 0 auto 0 0; min-width: 0.5rem; border-radius: 1rem; background: var(--foreground); }
.containers-track > i.soft { background: var(--input); }
.containers-axis { display: flex; justify-content: space-between; grid-column: 2; }
`);

  const RATE = { "4 vCPU, 8 GB": 4.32, "8 vCPU, 16 GB": 8.64, "M4, 8 cores": 576 };
  const STEPS = { idleMin: [1, 2, 5, 10, 15, 20, 30, 60], keepDays: [1, 3, 7, 14, 30], warmSpares: [0, 1, 2, 3], maxParallel: [2, 4, 6, 8, 12, 16] };
  const TONE = { busy: ["run", "busy"], ready: ["ok", "ready"], hibernated: ["off", "asleep"] };
  const ORDER = ["busy", "ready", "hibernated"];
  const MINUS = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" aria-hidden="true"><path d="M5 12h14"/></svg>`;

  const awake = (c) => c.state === "busy" || c.state === "ready";
  const find = (s, id) => s.containers.find((c) => c.id === id);
  const perHour = (cents) => ui.money(cents, { precise: cents > 0 && cents < 100 });
  const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;
  const share = (value, max) => `${Math.max(0, Math.min(100, (value / max) * 100)).toFixed(1)}%`;

  const sleep = (c) => { c.state = "hibernated"; c.rate = 0; c.idleSecs = 0; c.asleepMin = 0; };
  const remove = (s, c) => {
    s.containers = s.containers.filter((x) => x.id !== c.id);
    s.threads.filter((t) => t.container === c.id).forEach((t) => { t.container = null; });
    s.containersDeleted += 1;
  };
  const nextId = (s) => `hb-${Math.max(...s.containers.map((c) => Number(c.id.split("-")[1]) || 0), 7) + 1}`;

  const life = (s) => {
    const p = s.containerPolicy;
    const n = (state) => s.containers.filter((c) => c.state === state).length;
    const snaps = s.containers.filter((c) => c.start === "snapshot").map((c) => c.startSecs).sort((a, b) => a - b);
    const start = snaps.length ? snaps[Math.floor(snaps.length / 2)] : 3;
    const count = { cold: n("cold") + n("provisioning"), ready: n("ready"), busy: n("busy"), asleep: n("hibernated"), deleted: s.containersDeleted };
    const node = (x, y, key, cls, dot) => `<rect class="node ${cls}" x="${x}" y="${y}" width="84" height="52" rx="8"/>${dot ? `<circle class="${dot}" cx="${x + 13}" cy="${y + 13}" r="4"/>` : ""}<text class="n" x="${x + 42}" y="${y + 28}" text-anchor="middle">${count[key]}</text><text class="q" x="${x + 42}" y="${y + 43}" text-anchor="middle">${key}</text>`;
    return `<svg class="containers-life" viewBox="0 0 368 206" role="img" aria-label="Life of a container. ${count.cold} cold, ready in ${start} seconds from a snapshot. ${count.ready} ready and ${count.busy} busy: awake, billed by the second. Asleep after ${p.idleMin} idle minutes: ${count.asleep} asleep, free. Deleted after ${plural(p.keepDays, "day")} asleep: ${count.deleted} deleted.">
      <rect class="zone" x="130" y="1" width="237" height="88" rx="12"/>
      <text class="q" x="142" y="18">awake, billed by the second</text>
      <path class="edge" d="M90 55H134M130 51l4 4-4 4"/>
      <text x="111" y="47" text-anchor="middle">${start} s</text>
      <path class="edge" d="M226 55H270M230 51l-4 4 4 4M266 51l4 4-4 4"/>
      <text x="248" y="47" text-anchor="middle">run</text>
      <path class="edge" d="M166 85V146M162 142l4 4 4-4"/>
      <text x="158" y="121" text-anchor="end">${p.idleMin} min idle</text>
      <path class="edge" d="M196 146V85M192 89l4-4 4 4"/>
      <text x="204" y="121">wake</text>
      <path class="edge" d="M134 176H90M94 172l-4 4 4 4"/>
      <text x="112" y="168" text-anchor="middle">${plural(p.keepDays, "day")}</text>
      <text class="q" x="232" y="180">free</text>
      ${node(2, 29, "cold", "gone", "")}${node(138, 29, "ready", "", "d-ok")}${node(274, 29, "busy", "", "d-run")}${node(138, 150, "asleep", "", "d-off")}${node(2, 150, "deleted", "gone", "")}
    </svg>`;
  };

  const hero = (s) => {
    const up = s.containers.filter(awake);
    const burn = up.reduce((n, c) => n + c.rate, 0);
    const roles = Object.entries(up.reduce((by, c) => ({ ...by, [c.role]: (by[c.role] || 0) + c.rate }), {})).sort((a, b) => b[1] - a[1]);
    return `<div class="card stack loose">
      <div class="row loose wrap top">
        <div class="stack tight"><span class="huge">${up.length}</span><span class="small quiet">awake</span></div>
        <div class="stack tight"><span class="huge">${ui.money(burn)}</span><span class="small quiet">an hour</span></div>
      </div>
      ${up.length ? `<div class="stack">${ui.bar(roles.map(([role, value], i) => ({ value, label: role, tone: `containers-b${Math.min(i, 3)}` })), "Burn per hour by kind of container")}
        <div class="stack tight">${roles.map(([role, value], i) => `<div class="row small"><span class="swatch containers-b${Math.min(i, 3)}"></span><span class="grow clip">${esc(role)}</span><span>${perHour(value)}</span></div>`).join("")}</div></div>` : `<div class="well row small">${ui.dot("off", "asleep")}<span>Nothing is billed</span></div>`}
    </div>`;
  };

  const row = (s, c) => {
    const [tone, word] = TONE[c.state];
    const p = s.containerPolicy;
    const t = s.threads.find((x) => x.id === c.thread);
    const idle = c.state === "ready"
      ? `<span class="containers-k">Idle</span><div data-fill="idle-${c.id}">${ui.meter(c.idleSecs, p.idleMin * 60, c.idleSecs > p.idleMin * 48 ? "warn" : "", `${c.id} idle time against the ${p.idleMin} minute limit`)}</div><span class="small"><span class="num" data-tick="idle-${c.id}">${ui.dur(c.idleSecs)}</span><span class="quiet"> / ${p.idleMin}m</span></span>`
      : c.state === "hibernated"
        ? `<span class="containers-k">Asleep</span>${ui.meter(c.asleepMin, p.keepDays * 1440, "", `${c.id} time asleep against ${plural(p.keepDays, "day")} kept`)}<span class="small"><span class="num">${ui.ago(c.asleepMin)}</span><span class="quiet"> / ${p.keepDays}d asleep</span></span>`
        : "";
    return `<li>
      <div class="containers-who row">${ui.dot(tone, word)}<div class="stack tight"><strong class="mono">${esc(c.id)}</strong><span class="small quiet clip">${esc(c.role)}, ${esc(c.size)}</span></div></div>
      <div class="containers-thread">${t ? `<button type="button" class="containers-link clip" data-act="open-thread" data-id="${t.id}">${esc(t.title)}</button>` : `<span class="quiet">The next thread</span>`}</div>
      <div class="containers-stat stack tight"><span class="containers-k">Start</span>${ui.meter(c.startSecs, 48, c.start === "cold" ? "warn" : "", `Started from ${c.start} in ${c.startSecs} seconds`)}<span class="small"><span class="num">${c.startSecs}s</span><span class="quiet"> ${esc(c.start)}</span></span></div>
      <div class="containers-stat stack tight"><span class="containers-k">Awake</span><span class="num"${awake(c) ? ` data-tick="billed-${c.id}"` : ""}>${ui.dur(c.billedSecs)}</span></div>
      <div class="containers-stat stack tight">${idle}</div>
      <div class="containers-stat stack tight"><span class="containers-k">An hour</span><span${c.rate ? "" : ' class="quiet"'}>${perHour(c.rate)}</span></div>
      <div class="containers-acts">${c.state === "ready" ? ui.btn("Sleep", "containers-sleep", { size: "sm", data: { id: c.id } }) : ""}${c.state === "hibernated" ? ui.btn("Wake", "containers-wake", { size: "sm", data: { id: c.id } }) : ""}${ui.btn("", "open-dialog", { kind: "ghost icon", size: "sm", icon: "trash", label: c.state === "busy" ? `${c.id} is busy: delete it after its run` : `Delete ${c.id}`, disabled: c.state === "busy", data: { name: "containers-delete", arg: c.id } })}</div>
    </li>`;
  };

  const list = (s) => `<div class="card flush"><ul class="containers-rows">
      <li class="containers-head"><span>Container</span><span>Thread</span><span>Start</span><span>Awake</span><span>Idle</span><span>An hour</span><span></span></li>
      ${s.containers.slice().sort((a, b) => ORDER.indexOf(a.state) - ORDER.indexOf(b.state)).map((c) => row(s, c)).join("")}
    </ul></div>`;

  const stepper = (s, key, label, unit, extra) => {
    const options = STEPS[key];
    const value = s.containerPolicy[key];
    const step = (dir) => `<button type="button" class="btn icon sm" id="containers-${key}-${dir > 0 ? "up" : "down"}" data-act="containers-policy" data-key="${key}" data-dir="${dir}" aria-label="${dir > 0 ? "More" : "Less"}: ${esc(label)}"${(dir > 0 ? value >= options[options.length - 1] : value <= options[0]) ? " disabled" : ""}>${dir > 0 ? ui.icon("plus", 14) : MINUS}</button>`;
    return `<div class="stack tight"><span class="small quiet">${esc(label)}</span>
      <div class="row">${step(-1)}<span class="containers-value"><span class="big">${value}</span>${unit ? `<span class="small quiet"> ${unit}</span>` : ""}</span>${step(1)}</div>${extra}</div>`;
  };

  const policy = (s) => {
    const p = s.containerPolicy;
    const up = s.containers.filter(awake).length;
    return `<div class="card containers-policy">
      ${stepper(s, "idleMin", "Idle limit", "min", `<span class="tiny quiet">idle costs at most ${ui.money((RATE["4 vCPU, 8 GB"] * p.idleMin) / 60, { precise: true })}</span>`)}
      ${stepper(s, "keepDays", "Kept asleep", p.keepDays === 1 ? "day" : "days", "")}
      ${stepper(s, "warmSpares", "Warm spares", "", `<span class="tiny quiet">${perHour(RATE["4 vCPU, 8 GB"] * p.warmSpares)} an hour while awake</span>`)}
      ${stepper(s, "maxParallel", "Parallel limit", "", `<div class="row small">${ui.meter(up, p.maxParallel, up > p.maxParallel ? "warn grow" : "grow", "Awake containers against the parallel limit")}<span class="num nowrap">${up} / ${p.maxParallel}</span></div>`)}
    </div>`;
  };

  const sweeps = (s) => `<div class="card stack">
      <div class="row between"><span class="small quiet">Sweeper</span><span class="row tight"><span class="big">${ui.money(s.sweeps.reduce((n, x) => n + x.savedCents, 0))}</span><span class="small quiet">saved</span></span></div>
      <ol class="containers-sweeps">${s.sweeps.map((x) => `<li><span class="num small quiet">${ui.ago(x.minutesAgo)}</span><i></i><span>${esc(x.what)}</span>${x.savedCents ? `<span class="tone-ok">${ui.money(x.savedCents)}</span>` : "<span></span>"}</li>`).join("")}</ol>
    </div>`;

  const ends = (s) => {
    const keep = s.containerPolicy.keepDays;
    const rows = [
      ["Container", `${plural(keep, "day")} asleep`, keep, 0],
      ["Cloud box login", "with its box", keep, 0],
      ["Preview", "7 days after its last deploy", 7, 0],
      ["Device or browser session", `at once, ${s.containerPolicy.idleMin} min idle`, 0, 0],
      ["Cache entry", "14 or 30 days unused", 14, 30],
      ["Deleted project", "30 days", 30, 0],
    ];
    return `<div class="card stack">
      <span class="small quiet">Deleted after</span>
      <div class="containers-ends">${rows.map(([name, when, days, upTo]) => `<div class="stack tight"><span>${name}</span><span class="tiny quiet">${when}</span></div>
        <div class="containers-track" role="img" aria-label="${name}: deleted after ${when}">${upTo ? `<i class="soft" style="width:${share(upTo, 30)}"></i>` : ""}<i style="width:${share(days, 30)}"></i></div>`).join("")}
        <div class="containers-axis tiny quiet num" aria-hidden="true"><span>0</span><span>10d</span><span>20d</span><span>30d</span></div>
      </div>
    </div>`;
  };

  VC.screen("containers", {
    shell: "project", title: "Containers",
    render: (s) => `<div class="page">
        <h1>Containers</h1>
        <div class="containers-top">${hero(s)}<div class="card">${life(s)}</div>${policy(s)}</div>
        ${list(s)}
        <div class="split even">${sweeps(s)}${ends(s)}</div>
      </div>`,
  });

  VC.on("containers-sleep", (el) => {
    const c = find(VC.state, el.dataset.id);
    sleep(c);
    VC.toast(`${c.id} is asleep: nothing billed`);
  });

  VC.on("containers-wake", (el) => {
    const s = VC.state;
    const c = find(s, el.dataset.id);
    if (s.containers.filter(awake).length >= s.containerPolicy.maxParallel) { VC.toast(`Parallel limit of ${s.containerPolicy.maxParallel} reached`); return; }
    Object.assign(c, { state: "ready", rate: RATE[c.size] || RATE["4 vCPU, 8 GB"], idleSecs: 0, asleepMin: 0, start: "snapshot", startSecs: 3 });
    VC.toast(`${c.id} is awake, restored in 3 s`);
  });

  VC.on("containers-delete", (el) => {
    const s = VC.state;
    const c = find(s, el.dataset.id);
    s.ui.dialog = null;
    if (!c || c.state === "busy") return;
    remove(s, c);
    VC.toast(`Deleted ${c.id}`);
  });

  VC.on("containers-policy", (el) => {
    const s = VC.state;
    const key = el.dataset.key;
    const options = STEPS[key];
    const at = options.reduce((best, v, i) => (Math.abs(v - s.containerPolicy[key]) < Math.abs(options[best] - s.containerPolicy[key]) ? i : best), 0);
    s.containerPolicy[key] = options[Math.max(0, Math.min(options.length - 1, at + Number(el.dataset.dir)))];
    if (key !== "warmSpares") return;
    const spares = s.containers.filter((c) => c.role === "Warm spare" && c.state === "ready");
    if (spares.length < s.containerPolicy.warmSpares) {
      const id = nextId(s);
      s.containers.push({ id, role: "Warm spare", size: "4 vCPU, 8 GB", state: "ready", thread: null, idleSecs: 0, billedSecs: 0, rate: RATE["4 vCPU, 8 GB"], start: "snapshot", startSecs: 3 });
      VC.toast(`${id} started as a warm spare in 3 s`);
    } else if (spares.length > s.containerPolicy.warmSpares) {
      const spare = spares[spares.length - 1];
      remove(s, spare);
      VC.toast(`Deleted warm spare ${spare.id}`);
    }
  });

  VC.dialog("containers-delete", {
    title: "Delete container",
    render: (s) => {
      const c = find(s, s.ui.dialogArg);
      if (!c) return "";
      const t = s.threads.find((x) => x.id === c.thread);
      return `<div class="stack">
        <div class="row">${ui.dot(TONE[c.state][0], TONE[c.state][1])}<strong class="mono">${esc(c.id)}</strong><span class="quiet clip">${esc(c.role)}, ${esc(c.size)}</span></div>
        <p class="small">${t ? `“${esc(t.title)}” keeps its branch; its next turn starts a new container from the snapshot.` : "Nothing is working in it."}</p>
        <div class="row">${ui.btn("Delete", "containers-delete", { kind: "danger", icon: "trash", data: { id: c.id } })}${ui.btn("Keep", "close-dialog")}</div>
      </div>`;
    },
  });

  VC.tick((s) => {
    const p = s.containerPolicy;
    const done = [];
    s.containers.slice().forEach((c) => {
      if (c.state === "ready" && c.idleSecs >= p.idleMin * 60) {
        sleep(c);
        done.push(`Put ${c.id} to sleep after ${plural(p.idleMin, "idle minute")}`);
      } else if (c.state === "hibernated" && c.asleepMin >= p.keepDays * 1440) {
        remove(s, c);
        done.push(`Deleted ${c.id}, asleep for ${plural(p.keepDays, "day")}`);
      } else if (c.state === "ready") {
        document.querySelectorAll(`[data-fill="idle-${c.id}"] .meter > i`).forEach((bar) => { bar.style.width = share(c.idleSecs, p.idleMin * 60); });
      }
    });
    if (!done.length) return;
    done.forEach((what) => s.sweeps.unshift({ minutesAgo: 0, what, savedCents: 0 }));
    if (VC.current() !== "containers") return;
    VC.toast(done[0]);
    VC.render();
  });
})();
