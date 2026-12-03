(() => {
  const { ui, esc } = VC;
  VC.css(`
.ship-map { display: grid; grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr) auto minmax(0, 1fr) 2.5rem minmax(0, 1fr); align-items: center; gap: 0.5rem; }
.ship-map > svg, .ship-fan { color: var(--input); }
.ship-node { display: flex; flex-direction: column; gap: 0.125rem; min-width: 0; padding: 0.625rem 0.75rem; border: 1px solid var(--border); border-radius: var(--radius); }
.ship-node.pending { border-style: dashed; color: var(--muted-foreground); }
.ship-stores { display: flex; flex-direction: column; gap: 0.5rem; min-width: 0; }
.ship-fan { align-self: stretch; position: relative; }
.ship-fan > svg { position: absolute; inset: 0; width: 100%; height: 100%; }
.ship-down { display: none; justify-self: center; transform: rotate(90deg); color: var(--input); }
.ship-log { display: grid; grid-template-columns: auto auto minmax(0, 1fr) auto 3rem; gap: 0.125rem 0.75rem; align-items: center; font: 400 0.75rem/1.6 var(--mono); }
.ship-log > .r { text-align: right; }
.ship-chart { width: 100%; height: 6rem; }
.ship-dns { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 0.125rem 0.75rem; align-items: center; font: 400 0.8125rem/1.5 var(--mono); }
.ship-dns > dd { min-width: 0; }
.ship-chart .err { fill: var(--destructive); }
.ship-line { position: relative; padding-top: 1.5rem; --thumb: 1rem; }
.ship-line > input { display: block; margin: 0; }
.ship-line > .mig { position: absolute; top: 0; left: calc(var(--thumb) / 2 + (100% - var(--thumb)) * var(--at)); display: flex; flex-direction: column; align-items: center; gap: 0.125rem; transform: translateX(-50%); pointer-events: none; }
.ship-line > .mig > b { width: 2px; height: 0.5rem; background: var(--foreground); }
.ship-tables { display: grid; grid-template-columns: auto minmax(4rem, 1fr) auto; gap: 0.5rem 0.75rem; align-items: center; }
.list > .ship-ver { flex-wrap: wrap; }
.ship-ver > .grow { flex-basis: 9rem; }
.ship-steps .step { flex: 1 1 0; min-width: 0; }
@media (max-width: 30rem) { .ship-steps { flex-wrap: wrap; row-gap: 0.75rem; } .ship-steps .step { flex: 1 0 30%; } .ship-steps .step > strong { white-space: nowrap; } }
.ship-form { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 0.5rem; }
.ship-form.secret { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); }
.ship-targets { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(9.5rem, 100%), 1fr)); gap: 0.75rem; }
.ship-target { display: flex; flex-direction: column; gap: 0.375rem; }
.list > .ship-build { display: grid; grid-template-columns: auto 1.5rem minmax(0, 1fr) 4.5rem 3.5rem 3.5rem; }
.ship-build > .num, .ship-build > .money { text-align: right; }
@media (max-width: 40rem) { .ship-line > .mig > span { visibility: hidden; } }
@media (max-width: 52rem) {
  .ship-map { grid-template-columns: minmax(0, 1fr); }
  .ship-map > svg { transform: rotate(90deg); justify-self: center; }
  .ship-fan { display: none; }
  .ship-down { display: block; }
}
@media (max-width: 44rem) {
  .list > .ship-build { grid-template-columns: auto 1.5rem minmax(0, 1fr) auto; row-gap: 0.25rem; }
  .ship-build > .ship-secs { grid-column: 3; grid-row: 2; text-align: left; }
  .ship-build > .ship-where { grid-column: 4; grid-row: 2; text-align: right; }
  .ship-build > .money { grid-column: 4; grid-row: 1; }
}
`);

  const TARGETS = {
    web: { test: "browser", phases: [["Bundle", 3], ["Upload", 2]], done: "Ready to deploy", track: "Production", status: () => "Live" },
    pwa: { test: "browser", phases: [["Bundle", 3], ["Upload", 2]], done: "Ready to deploy", track: "Home screen", status: () => "Live" },
    ios: { test: "ios", where: "mac-1", phases: [["Archive", 5], ["Sign", 3], ["Upload", 3]], done: "In TestFlight", track: "TestFlight", store: "App Store", status: (n) => `Build ${n} in TestFlight` },
    android: { test: "android", box: "Android build", phases: [["Bundle", 4], ["Sign", 2], ["Upload", 3]], done: "On the internal track", track: "Internal track", store: "Google Play", status: (n) => `Build ${n} on the internal track` },
    macos: { test: "desktop", where: "mac-1", phases: [["Compile", 4], ["Sign", 2], ["Notarize", 4]], done: "Notarized .dmg", track: "Download", status: (n) => `Build ${n} notarized` },
    windows: { test: "desktop", where: "win-1", phases: [["Compile", 4], ["Sign", 2], ["Package", 3]], done: ".exe installer", track: "Download", status: (n) => `Build ${n} packaged` },
  };
  const NEEDS = {
    "Developer ID certificate": { verb: "Create certificate", done: "Developer ID certificate created and encrypted" },
    "Signing identity": { verb: "Upload identity", done: "Signing identity uploaded and encrypted" },
    "Apple Developer membership": { verb: "Join", done: "Apple Developer membership confirmed" },
    "App Store Connect API key": { verb: "Upload key", done: "App Store Connect API key uploaded and encrypted" },
    "App record created": { verb: "Create record", done: "App record created" },
    "Privacy answers": { verb: "Answer", done: "Privacy answers sent" },
    "Play Console account": { verb: "Connect", done: "Play Console account connected" },
    "Play API access": { verb: "Grant access", done: "Play API access granted" },
  };
  const STEP = { ok: "done", run: "running", wait: "waiting for you", fail: "failed", off: "not reached" };
  const FILE = { macos: "dmg", windows: "exe" };
  const POSTGRES = [["CPU", 0.025], ["Memory", 0.5], ["Disk", 1], ["Egress", 1]];
  const estimate = VC_ESTIMATE;
  const SERVICE_IDLE_SECS = 20;
  const ORIGIN = "apps.vibecloud.example";
  const SECRET_ENVS = ["Production", "Previews", "All"];

  /* The production database can go back to any minute of the last 30 days: into a copy first, compared, then swapped in. */
  const SPAN = 30 * 1440;
  const NOW = new Date(2026, 11, 2, 9, 41);
  const COPY_SECS = 4;
  const when = (minutesAgo) => new Date(NOW - minutesAgo * 60000).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

  Object.assign(VC_SEED.ui, { shipDomain: "", shipSecret: { name: "", value: "", env: "Production" }, shipRolledBack: false });
  const kindOf = (t) => (t.id === "pwa" ? "web" : t.id);
  const buildsOf = (s, t) => s.builds.filter((b) => b.target === kindOf(t));
  const undone = (t) => t.needs.find((n) => !n[1]);
  const nextVersion = (s) => `v${Math.max(0, ...s.deploys.map((d) => parseInt(d.v.slice(1), 10))) + 1}`;
  const production = (s) => s.envs.find((e) => e.id === "production");
  /* Where a target builds: its own runner, else the project's container of that kind, else its first. */
  const whereOf = (s, m) => m.where || (s.containers.find((c) => c.role === m.box) || s.containers[0] || { id: VC.boxId(s) }).id;
  const rateOf = (s, where) => VC_BUILD_RATE(where, s.containers);
  const steps = (label, list) => `<ol class="steps ship-steps" aria-label="${label}">${list.map(([name, state, note]) => `<li class="step ${state}"><strong class="small">${esc(name)}<span class="sr">, ${STEP[state]}</span></strong><span class="tiny quiet clip">${esc(note)}</span></li>`).join("")}</ol>`;
  const held = () => !!VC.project().capPaused;
  const raise = (s) => { const l = VC.limit(s, VC.project()); return ui.btn(l.label, l.act, { kind: "primary", size: "sm", data: l.data }); };
  const stepOf = (b) => (b.held ? "Paused at the cap" : b.step);
  const statusOf = (s, t) => (buildsOf(s, t).some((b) => b.held && b.state === "run") ? ["wait", "Paused at the cap"] : [t.state, t.status]);
  const daysAgo = (s, back) => {
    const day = new Date(`${s.billing.month} ${s.billing.day}, 2026`);
    day.setDate(day.getDate() - back);
    return day.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
  };

  const promotion = (s, e) => {
    const tid = e.id.replace("preview-", "");
    const thread = s.threads.find((t) => t.id === tid) || { id: "root", title: "First version", state: "done", summary: "Merged." };
    const run = s.runs.find((r) => r.thread === tid && !r.cancelled);
    const live = s.deploys.some((d) => d.what === thread.title);
    return { thread, run, live, ask: s.inbox.find((i) => i.kind === "deploy" && i.thread === tid && !i.done), checked: e.state === "ok" && !!run && run.state === "ok" };
  };
  const deployButton = (s, e, size) => {
    const p = promotion(s, e);
    return p.ask
      ? ui.btn("Deploy to production", "approve", { kind: "primary", size, icon: VC.needs("production") ? "shield" : "", data: { id: p.ask.id } })
      : ui.btn("Deploy to production", "ship-deploy", { kind: "primary", size, icon: VC.needs("production") ? "shield" : "", data: { id: e.id } });
  };

  const pausedRow = `<span class="row small tone-warn">${ui.icon("pause", 14)}<span>Paused at the cap</span></span>`;
  const envDot = (e) => (e.id !== "production" && held() ? ui.dot("wait", "paused at the cap") : ui.dot(e.state === "stopped" ? "fail" : e.state, { run: "building", stopped: "stopped" }[e.state] || "healthy"));
  const daysLeft = (e) => Math.ceil((7 * 1440 - e.deployedMin) / 1440);
  const envCard = (s, e) => `<button type="button" class="card pick stack tight" data-act="set" data-path="ui.env" data-value="${e.id}" aria-pressed="${s.ui.env === e.id}">
      <span class="row">${envDot(e)}<strong class="clip grow">${esc(e.name)}</strong><span class="mono small nowrap">${esc(e.version)}</span></span>
      <span class="mono small quiet clip">${esc(e.url)}</span>
      ${e.id !== "production" && held() ? pausedRow : e.id !== "production" ? `<span class="row small quiet">${ui.meter(daysLeft(e), 7, "", "Days before this preview expires")}<span class="nowrap">${daysLeft(e)}d left</span></span>` : `<span class="row small quiet">${ui.avatar(e.by)}<span class="num">${ui.ago(e.deployedMin)}</span></span>`}
    </button>`;

  const SERVICE = { off: ["off", "not started"], awake: ["run", "awake"], asleep: ["off", "asleep"] };
  const node = (r) => {
    const [tone, label] = r.kind === "Service" ? SERVICE[r.state] : [r.state, "healthy"];
    return `<div class="ship-node${r.state === "off" ? " pending" : ""}"><span class="row">${ui.icon(r.icon)}<strong class="clip">${esc(r.kind)}</strong><span class="small quiet grow clip">${r.kind === "Database" || r.kind === "Service" ? esc(r.what) : ""}</span>${ui.dot(tone, label)}</span>
      <span class="small quiet clip">${esc(r.kind === "Domain" ? r.what : r.kind === "Service" ? (r.state === "off" ? r.spec : label) : r.detail)}</span>${ui.money(r.monthCents)}</div>`;
  };

  const map = (s) => {
    const front = ["Domain", "Frontend", "Backend"].map((k) => s.resources.find((r) => r.kind === k));
    const service = s.ship.service;
    const stores = [...s.resources.filter((r) => !front.includes(r)), ...(service ? [service] : [])];
    const fan = stores.map((_, i) => `<path d="M0 50C20 50 20 ${(((i + 0.5) / stores.length) * 100).toFixed(1)} 40 ${(((i + 0.5) / stores.length) * 100).toFixed(1)}" vector-effect="non-scaling-stroke"/>`).join("");
    const app = production(s) ? Math.round(VC_PRICES.find((p) => p.item === "App").provider * 100 * (1 + s.billing.markup)) : 0;
    const total = stores.concat(front).filter((r) => r.state !== "off").reduce((n, r) => n + r.monthCents, app);
    return `<section class="card stack" aria-label="What is running">
      <div class="row between wrap"><div class="row base"><span class="big">${ui.money(total)}</span><span class="small quiet">${ui.money(Math.round(total / (1 + s.billing.markup)))} + ${Math.round(s.billing.markup * 100)}%, 30 days</span></div>
        <div class="row wrap">${service && service.state === "off" ? (held() ? raise(s) : ui.btn(`Start ${service.what}`, "open-dialog", { size: "sm", kind: "primary", icon: "play", data: { name: "ship-service" } })) : ""}
          ${s.resources.some((r) => r.what === "Postgres") ? "" : ui.btn("Add Postgres", "open-dialog", { size: "sm", icon: "plus", data: { name: "ship-postgres" } })}</div></div>
      <div class="ship-map" role="img" aria-label="Domain, then frontend, then backend, which uses ${stores.map((r) => (r.kind === "Database" ? r.what : r.kind)).join(", ")}">
        ${node(front[0])}${ui.icon("arrow")}${node(front[1])}${ui.icon("arrow")}${node(front[2])}
        <div class="ship-fan"><svg viewBox="0 0 40 100" preserveAspectRatio="none" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">${fan}</svg></div><span class="ship-down">${ui.icon("arrow")}</span>
        <div class="ship-stores">${stores.map(node).join("")}</div>
      </div>
    </section>`;
  };

  const requests = (s) => {
    const max = Math.max(1, ...s.traffic);
    const errors = s.ship.errors.reduce((n, v) => n + v, 0);
    const worst = Math.max(1, ...s.ship.errors);
    return `<section class="card stack" aria-label="Requests">
      <div class="row between"><div class="row base"><span class="big">${Math.round(s.traffic.reduce((n, v) => n + v, 0) / 1000)}k</span><span class="small quiet">requests, ${s.traffic.length} days</span></div><span class="row small">${ui.dot(errors ? "fail" : "ok", "errors")}<span class="num">${errors}</span><span class="quiet">errors</span></span></div>
      <svg class="ship-chart" viewBox="0 0 ${s.traffic.length * 10} 88" preserveAspectRatio="none" role="img" aria-label="Requests a day over ${s.traffic.length} days, from ${s.traffic[0].toLocaleString("en-US")} to ${s.traffic[s.traffic.length - 1].toLocaleString("en-US")}, with ${errors} errors marked under their day">${s.traffic.map((v, i) => {
        const h = (v / max) * 80;
        return `<rect x="${i * 10 + 1.5}" y="${(80 - h).toFixed(1)}" width="7" height="${h.toFixed(1)}" rx="1" fill="currentColor"/>${s.ship.errors[i] ? `<rect class="err" x="${i * 10 + 1.5}" y="82" width="7" height="${((s.ship.errors[i] / worst) * 6).toFixed(1)}"/>` : ""}`;
      }).join("")}</svg>
      <div class="row between tiny quiet num"><span>${daysAgo(s, s.traffic.length - 1)}</span><span>${daysAgo(s, 0)}</span></div>
      <div class="well ship-log" role="log" aria-label="Latest requests">${s.ship.logs.map(([at, verb, path, status, ms]) => `<span class="quiet">${at}</span><span>${verb}</span><span class="clip">${esc(path)}</span><span class="${status >= 400 ? "tone-fail" : ""}">${status}</span><span class="r quiet">${ms} ms</span>`).join("")}</div>
    </section>`;
  };

  const versions = (s) => {
    const liveAt = s.deploys.findIndex((d) => d.state === "live");
    const waiting = s.envs.filter((e) => e.id !== "production").filter((e) => { const p = promotion(s, e); return p.checked && !p.live; });
    return `<section class="card flush list" aria-label="Versions">
      ${waiting.map((e) => `<div class="ship-ver">${ui.dot("wait", "waiting for approval")}<span class="mono">${esc(e.version)}</span><span class="grow clip">${esc(promotion(s, e).thread.title)}</span>${deployButton(s, e, "sm")}</div>`).join("")}
      ${s.deploys.map((d, i) => `<div class="ship-ver">${ui.dot(i === liveAt ? "ok" : "off", i === liveAt ? "live" : "earlier")}<span class="mono">${d.v}</span><span class="grow clip">${esc(d.what)}</span>${ui.avatar(d.by)}<span class="num small quiet">${ui.ago(d.minutesAgo)}</span>
        ${i === liveAt ? "" : ui.btn(i > liveAt ? "Roll back" : "Restore", "ship-rollback", { size: "sm", icon: i > liveAt ? "undo" : "", label: `${i > liveAt ? "Roll back to" : "Restore"} ${d.v}`, data: { v: d.v } })}</div>`).join("")}
      ${s.ui.shipRolledBack ? `<div class="small">${ui.icon("db")}<span>The database was not rolled back</span></div>` : ""}
    </section>`;
  };

  const points = (s) => [...s.ship.db.taken, ...s.deploys.filter((d) => d.migration).map((d) => ({ label: `Before ${d.v}`, mark: d.v, minutesAgo: d.minutesAgo + 2 }))].sort((a, b) => a.minutesAgo - b.minutesAgo);
  /* The point the Restore card is set to: the one picked in this project, else its newest restore point. */
  const pickAt = (s) => s.ship.db.at ?? (points(s).length ? SPAN - points(s)[0].minutesAgo : SPAN);
  const ticks = (s) => points(s).map((p) => `<span class="mig" style="--at:${(1 - p.minutesAgo / SPAN).toFixed(4)}" aria-hidden="true"><span class="tiny mono quiet">${esc(p.mark || "")}</span><b></b></span>`).join("");
  const rowsAt = (table, minutesAgo) => {
    const [, now, perDay, since] = table;
    return since && minutesAgo >= since ? null : Math.max(0, now - Math.round((perDay * minutesAgo) / 1440));
  };
  const compare = (s, copy) => `<div class="ship-tables" role="group" aria-label="Rows now and in the copy">${s.ship.db.tables.map((t) => {
      const rows = rowsAt(t, copy.at);
      return `<span class="mono small">${esc(t[0])}</span>${rows === null ? `<span class="row small">${ui.dot("off", "not in the copy")}</span><span class="num small quiet">0 / ${t[1].toLocaleString("en-US")}</span>` : `${ui.meter(rows, t[1], rows < t[1] ? "warn" : "ok", `${t[0]}: ${rows} rows in the copy, ${t[1]} now`)}<span class="num small">${rows.toLocaleString("en-US")} <span class="quiet">/ ${t[1].toLocaleString("en-US")}</span></span>`}`;
    }).join("")}</div>`;
  const restore = (s) => {
    const db = s.ship.db;
    const at = SPAN - pickAt(s);
    const copy = db.copy;
    const ready = copy && copy.state === "ok";
    return `<section class="card stack" aria-label="Restore the database">
      <div class="row between wrap"><div class="row">${ui.icon("db")}<h3>Restore</h3></div><span class="big num" data-tick="ship-db-at">${when(copy ? copy.at : at)}</span></div>
      <div class="stack tight"><div class="ship-line">${ticks(s)}
        <label class="sr" for="ship-db-pick">Point to restore, the last 30 days, with a restore point before each migration</label><input type="range" id="ship-db-pick" min="0" max="${SPAN}" step="5" data-model="ship.db.at" data-model-live value="${copy ? SPAN - copy.at : pickAt(s)}"${copy ? " disabled" : ""}></div>
        <div class="row between tiny quiet num"><span>${when(SPAN).split(",")[0]}</span><span>now</span></div></div>
      ${copy ? "" : `<div class="row wrap">${points(s).map((p) => `<button type="button" class="btn sm" data-act="set" data-path="ship.db.at" data-value="${SPAN - p.minutesAgo}" aria-pressed="${at === p.minutesAgo}">${ui.icon("undo", 14)}<span>${esc(p.label)}</span></button>`).join("")}</div>`}
      ${copy ? steps("From copy to production", [["Copy", copy.state, ""], ["Compare", ready ? "wait" : "off", ""], ["Swap in", "off", ""]]) : ""}
      ${ready ? compare(s, copy) : ""}
      <div class="row end">${!copy ? ui.btn("Restore into a copy", "ship-db-copy", { kind: "primary", icon: "db" }) : ready ? `${ui.btn("Discard", "ship-db-discard")}${ui.btn("Swap in", "ship-db-swap", { kind: "primary", icon: VC.needs("restores") ? "shield" : "" })}` : `<span class="row small">${ui.dot("run", "copying")}<span>Copying</span></span>`}</div>
    </section>`;
  };

  const suggest = (s) => {
    const own = s.ship.domains.find((d) => !d.name.endsWith(".vibecloud.example"));
    return own ? `www.${own.name.split(".").slice(-2).join(".")}` : "www.example.com";
  };
  const domains = (s) => `<section class="card stack" aria-label="Domains">
      <h3>Domains</h3>
      ${s.ship.domains.map((d, i) => `<div class="stack tight"><div class="row">${ui.dot(d.state, d.state === "ok" ? "live" : "waiting for DNS")}<span class="mono grow clip">${esc(d.name)}</span>${d.state === "ok" ? `<span class="quiet" role="img" aria-label="Certificate renews itself" title="Certificate renews itself">${ui.icon("shield", 14)}</span>` : ""}
          ${d.state === "wait" ? ui.btn("Check", "ship-domain-check", { size: "sm", kind: "primary", data: { name: d.name } }) : ""}${i ? ui.btn("", "open-dialog", { kind: "ghost icon sm", icon: "trash", label: `Remove ${d.name}`, data: { name: "ship-remove", arg: `domain|${d.name}|` } }) : ""}</div>
        ${d.state === "wait" ? `<dl class="well ship-dns" aria-label="DNS record to add"><dt class="quiet">Type</dt><dd>CNAME</dd><dt class="quiet">Name</dt><dd class="clip">${esc(d.name)}</dd><dt class="quiet">Value</dt><dd class="row"><span class="clip grow">${ORIGIN}</span><button type="button" class="btn ghost icon sm" data-act="copy" data-text="${ORIGIN}" aria-label="Copy value">${ui.icon("copy", 14)}</button></dd></dl>` : ""}</div>`).join("")}
      <form class="ship-form" data-submit="ship-domain-add"><label class="sr" for="ship-domain">Domain name</label><input class="input mono" id="ship-domain" data-model="ui.shipDomain" value="${esc(s.ui.shipDomain)}" placeholder="${esc(suggest(s))}" autocomplete="off" spellcheck="false">
        <button type="submit" class="btn">${ui.icon("plus")}<span>Add</span></button></form>
      <span class="small quiet">${ui.money(10)} + ${Math.round(VC_MARKUP * 100)}% a month each</span>
    </section>`;

  const secrets = (s) => `<section class="card stack" aria-label="Secrets">
      <h3>Secrets</h3>
      <div class="stack tight">${s.secrets.map((x) => `<div class="row">${ui.icon("key", 14)}<span class="mono small grow clip">${esc(x.name)}</span><span class="small quiet nowrap">${esc(x.env)}</span><span class="num small quiet">${ui.ago(x.setMin)}</span>${ui.btn("", "open-dialog", { kind: "ghost icon sm", icon: "trash", label: `Remove ${x.name}`, data: { name: "ship-remove", arg: `secret|${x.name}|${x.env}` } })}</div>`).join("")}</div>
      <form class="ship-form secret" data-submit="ship-secret-save">
        <label class="sr" for="ship-secret-name">Name</label><input class="input mono" id="ship-secret-name" data-model="ui.shipSecret.name" value="${esc(s.ui.shipSecret.name)}" placeholder="NAME" autocomplete="off" spellcheck="false">
        <label class="sr" for="ship-secret-value">Value</label><input class="input mono" id="ship-secret-value" type="password" data-model="ui.shipSecret.value" value="${esc(s.ui.shipSecret.value)}" placeholder="Value" autocomplete="off">
        <label class="sr" for="ship-secret-env">Environment</label><select class="select" id="ship-secret-env" data-model="ui.shipSecret.env">${SECRET_ENVS.map((e) => `<option${e === s.ui.shipSecret.env ? " selected" : ""}>${e}</option>`).join("")}</select>
        <button type="submit" class="btn">Save</button>
      </form>
    </section>`;

  const preview = (s, e) => {
    const p = promotion(s, e);
    const live = production(s);
    const stages = [
      ["Preview", e.state, e.version],
      ["Checks", p.run ? p.run.state : "off", p.run ? p.run.id : ""],
      ["Approval", p.live ? "ok" : p.checked ? "wait" : "off", p.live || !p.checked ? "" : s.me.name],
      ["Production", p.live ? "ok" : "off", p.live && live ? live.version : ""],
    ];
    const why = held() ? "" : e.state === "run" ? "Building" : !p.run ? "Not checked" : p.run.state === "run" ? "Checks running" : p.run.state === "fail" ? "Checks failed" : "";
    return `<section class="card stack loose" aria-label="${esc(e.name)}">
      <div class="row between wrap"><div class="row">${envDot(e)}<h2>${esc(p.thread.title)}</h2></div>
        <div class="row wrap">${held() ? pausedRow : ""}${p.run && why ? `<a class="small" href="#runs" data-act="ship-run" data-id="${p.run.id}">${why}</a>` : why ? `<span class="small quiet">${why}</span>` : ""}
          ${p.thread.id === "root" ? "" : `<a class="btn sm" href="#chat" data-act="open-thread" data-id="${p.thread.id}">${ui.icon("chat", 14)}<span>Thread</span></a>`}
          ${p.live ? "" : p.checked ? deployButton(s, e, "sm") : ui.btn("Deploy to production", null, { kind: "primary", size: "sm", disabled: true })}</div></div>
      ${ui.cmd(`https://${e.url}`)}
      ${steps("From preview to production", stages)}
    </section>`;
  };

  /* Once the wallet is empty: the countdown to production stopping, then what a stopped production keeps. Either way one action brings it back. */
  const stopCard = (s) => {
    const b = s.billing;
    const topUp = ui.btn("Top up", "open-top-up", { kind: "primary", icon: "plus" });
    if (!b.stop.stopped) {
      return `<section class="card stack" aria-label="Production stops">
        <div class="row between wrap"><div class="row">${ui.dot("fail", "wallet empty")}<span class="big tone-fail" data-tick="stop">${VC.stopsIn(b)}</span></div>${topUp}</div>
        ${ui.meter(b.stop.leftSecs, 72 * 3600, "fail", "Time left before production stops")}
      </section>`;
    }
    const rows = s.ship.db.tables.reduce((n, t) => n + t[1], 0);
    const kept = [["db", rows.toLocaleString("en-US"), "rows"], ["link", s.ship.domains.length, "domains"], ["key", s.secrets.length, "secrets"]];
    return `<section class="card stack loose" aria-label="Production stopped">
      <div class="row between wrap"><div class="row">${ui.dot("fail", "stopped")}<h2>Production stopped</h2></div>${topUp}</div>
      <div class="row loose wrap" role="group" aria-label="Kept for 30 days">${kept.map(([icon, n, what]) => `<div class="stack tight"><span class="row">${ui.icon(icon)}<span class="big">${n}</span></span><span class="small quiet">${what} kept</span></div>`).join("")}
        <div class="stack tight"><span class="big">30</span><span class="small quiet">days kept</span></div><div class="stack tight"><span class="big">${ui.money(0)}</span><span class="small quiet">fixed fees</span></div></div>
    </section>`;
  };

  const hosting = (s) => {
    const e = s.envs.find((x) => x.id === s.ui.env) || s.envs[0];
    if (!e) return "";
    const stop = e.id === "production" && s.billing.stop;
    return `<div class="grid">${s.envs.map((x) => envCard(s, x)).join("")}</div>
      ${e.id !== "production" ? preview(s, e)
        : stop && stop.stopped ? `${stopCard(s)}<div class="split">${domains(s)}${secrets(s)}</div>`
        : `${stop ? stopCard(s) : ""}${versions(s)}${map(s)}${restore(s)}<div class="split">${requests(s)}<div class="stack" style="gap:1rem">${domains(s)}${secrets(s)}</div></div>`}`;
  };

  const SHAPES = {
    web: `<rect x="4" y="8" width="36" height="28" rx="3"/><path d="M4 15h36M8.5 11.5h.01M12.5 11.5h.01"/>`,
    pwa: `<rect x="13" y="4" width="18" height="36" rx="4"/><rect x="18" y="16" width="8" height="8" rx="2"/>`,
    ios: `<rect x="13" y="4" width="18" height="36" rx="4"/><path d="M19.5 8.5h5"/>`,
    android: `<rect x="13" y="4" width="18" height="36" rx="3"/><path d="M22 8.5h.01M19 36h6"/>`,
    macos: `<rect x="8" y="9" width="28" height="19" rx="2"/><path d="M4 33h36M19 33l.5-1.5h5L25 33"/>`,
    windows: `<rect x="5" y="7" width="34" height="23" rx="2"/><path d="M22 30v6M15 36h14M22 13v11M14 18.5h16"/>`,
  };
  const shape = (id) => `<svg width="44" height="44" viewBox="0 0 44 44" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${SHAPES[id]}</svg>`;

  const pipeline = (s, t) => {
    const m = TARGETS[t.id];
    const builds = buildsOf(s, t);
    const running = builds.find((b) => b.state === "run");
    const waiting = builds.find((b) => b.state === "wait");
    const landed = builds.find((b) => b.state === "ok");
    const review = builds.find((b) => b.review);
    const released = builds.find((b) => b.released);
    const done = t.needs.filter((n) => n[1]).length;
    return steps("From checklist to release", [
      ...(t.needs.length ? [["Checklist", done === t.needs.length ? "ok" : "wait", `${done} of ${t.needs.length}`]] : []),
      ["Build", running ? (running.held ? "wait" : "run") : waiting ? "wait" : landed ? "ok" : "off", running ? `#${running.n} ${stepOf(running)}` : waiting ? `#${waiting.n} waits on the cap` : landed ? `#${landed.n}` : ""],
      FILE[t.id]
        ? [m.track, released ? "ok" : landed ? "wait" : "off", released ? `#${released.n}` : ""]
        : [m.track, landed ? "ok" : "off", !landed ? "" : m.store ? `#${landed.n}` : m.track === "Production" && production(s) ? production(s).version : ""],
      ...(m.store ? [["Review", review ? "run" : "off", review ? `#${review.n}` : ""], [m.store, "off", ""]] : []),
    ]);
  };

  const target = (s, t) => {
    const m = TARGETS[t.id];
    const builds = buildsOf(s, t);
    const blocker = undone(t);
    const ready = builds.find((b) => b.state === "ok" && !b.review);
    const released = FILE[t.id] && builds.find((b) => b.released);
    const newest = builds.find((b) => b.state === "ok");
    const release = FILE[t.id] && newest && !newest.released ? newest : null;
    const ask = builds.some((b) => b.state === "wait") && s.inbox.find((i) => !i.done && i.kind === "spend" && i.project === s.here);
    const capped = builds.some((b) => b.state === "wait") && (ask ? ["approve", { kind: "primary", size: "sm", icon: VC.needs("spend", ask.cents) ? "shield" : "", data: { id: ask.id } }] : ["open-cap", { kind: "primary", size: "sm", data: { id: s.here } }]);
    return `<section class="card stack loose" aria-label="${esc(t.name)}">
      <div class="row between wrap"><div class="row">${ui.dot(...statusOf(s, t))}<h2>${esc(t.name)}</h2></div>
        <div class="row wrap">${ui.btn(TESTS[m.test], "ship-test", { size: "sm", icon: ICONS[m.test], disabled: held() || (!newest && m.test !== "browser"), data: { id: m.test, build: newest ? newest.n : "" } })}
          ${m.store && !builds.some((b) => b.review) ? ui.btn("Submit for review", "ship-submit", { size: "sm", icon: VC.needs("stores") ? "shield" : "", disabled: !!blocker || !ready, data: { id: ready ? ready.id : "" } }) : ""}
          ${release ? ui.btn("Release", "ship-release", { kind: "primary", size: "sm", icon: VC.needs("desktop") ? "shield" : "", data: { id: release.id } }) : ""}
          ${capped ? ui.btn("Raise the cap", ...capped) : held() ? raise(s) : ui.btn("Build", "ship-build", { kind: blocker || release ? "" : "primary", size: "sm", icon: "play", disabled: !!blocker, data: { id: t.id } })}</div></div>
      ${pipeline(s, t)}
      ${released ? ui.cmd(download(s, released)) : ""}
      <div class="${t.needs.length && builds.length ? "split even" : "stack"}">
        ${t.needs.length ? `<ol class="card flush list" aria-label="Only you can do these">${t.needs.map((need, i) => { const [text, ok] = need; return `<li>${ok ? `<span class="tone-ok" role="img" aria-label="done">${ui.icon("check")}</span>` : `<span style="width:1rem;display:inline-flex;justify-content:center">${ui.dot("wait", "to do")}</span>`}<span class="grow">${esc(text)}</span>
          ${ok ? "" : `${t.id === "windows" ? ui.btn("Ship unsigned", "ship-need", { size: "sm", kind: "ghost", data: { id: t.id, i, unsigned: 1 } }) : ""}${ui.btn(NEEDS[text].verb, "ship-need", { size: "sm", kind: need === blocker ? "primary" : "", icon: "arrow", data: { id: t.id, i } })}`}</li>`; }).join("")}</ol>` : ""}
        ${builds.length ? `<div class="card flush list" aria-label="Builds">${builds.map((b) => `<div class="ship-build">${ui.dot(b.review ? "run" : b.held ? "wait" : b.state, b.review ? "in review" : b.held ? "paused at the cap" : { run: "building", ok: "built", wait: "waits on the cap" }[b.state] || "stopped")}<strong class="num">${b.n}</strong><span class="clip">${esc(stepOf(b))}</span>
          ${b.state === "wait" ? `<span></span><span></span><span class="quiet" title="Expected cost">${ui.money(b.needsCents)}</span>` : `<span class="num small ship-secs" data-tick="build-secs-${b.id}">${ui.dur(b.secs)}</span><a class="mono small ship-where" href="#containers" data-go="containers">${esc(b.where)}</a><span data-tick="build-cost-${b.id}">${ui.money(b.costCents, { precise: b.costCents < 1 })}</span>`}</div>`).join("")}</div>` : ""}
      </div>
    </section>`;
  };
  const download = (s, b) => `https://${(production(s) || VC.project()).url}/download/${VC.project().name.replace(/\s+/g, "")}-${b.n}.${FILE[b.target]}`;
  const ICONS = { ios: "phone", android: "phone", browser: "globe", desktop: "desktop" };
  const TESTS = { ios: "Test in simulator", android: "Test in emulator", browser: "Test in browser", desktop: "Test on desktop" };

  const apps = (s) => {
    const t = s.targets.find((x) => x.id === s.ui.shipTarget) || s.targets[0];
    return `<div class="ship-targets">${s.targets.map((x) => `<button type="button" class="card pick ship-target" data-act="set" data-path="ui.shipTarget" data-value="${x.id}" aria-pressed="${x.id === t.id}">
        ${shape(x.id)}<strong class="clip">${esc(x.name)}</strong><span class="row small quiet">${ui.dot(...statusOf(s, x))}<span class="clip">${esc(statusOf(s, x)[1])}</span></span></button>`).join("")}</div>
      ${target(s, t)}`;
  };

  VC.screen("ship", {
    shell: "project", title: "Ship",
    live: (s) => ({ "ship-db-at": when(SPAN - pickAt(s)) }),
    render: (s) => `<div class="page">
      <div class="row">${ui.seg("ui.shipTab", [["hosting", "Hosting", "globe"], ["apps", "Apps", "phone"]], { label: "Ship" })}</div>
      ${s.ui.shipTab === "apps" ? apps(s) : hosting(s)}
    </div>`,
  });

  VC.on("ship-run", (el) => { VC.state.ui.run = el.dataset.id; VC.state.ui.runsTab = "checks"; VC.go("runs"); });
  VC.on("ship-test", (el) => {
    const d = VC.state.devices.find((x) => x.id === el.dataset.id);
    Object.assign(VC.state.ui, { device: d.id, deviceView: null, runsTab: "devices" });
    if (el.dataset.build && d.state !== "run") {
      d.build = Number(el.dataset.build);
      VC.act("runs-start", { id: d.id });
    }
    VC.go("runs");
  });

  /* A version goes live in a project's records; its first deploy makes the production environment at the project's own address. */
  const goLive = (c, p, what, v = nextVersion(c)) => {
    const me = VC.state.me.name;
    c.deploys.forEach((d) => { d.state = "ok"; });
    const known = c.deploys.find((d) => d.v === v);
    if (known) known.state = "live"; else c.deploys.unshift({ v, what, minutesAgo: 0, by: me, state: "live" });
    if (!production(c)) {
      c.envs.unshift({ id: "production", name: "Production", url: p.url, state: "ok", version: v, deployedMin: 0, by: me });
      if (!c.ship.domains.length) c.ship.domains.push({ name: p.url, state: "ok" });
      if (!p.targets.includes("web")) p.targets.unshift("web");
      p.spine.ship = ["ok", "production healthy"];
    }
    Object.assign(production(c), { version: v, deployedMin: 0, by: me });
    return v;
  };
  VC.goLive = goLive;
  VC.on("ship-rollback", (el) => {
    const s = VC.state;
    const back = s.deploys.findIndex((d) => d.v === el.dataset.v) > s.deploys.findIndex((d) => d.state === "live");
    goLive(s, VC.project(), null, el.dataset.v);
    s.ui.shipRolledBack = back;
    VC.toast(back ? `Rolled back to ${el.dataset.v}` : `Restored ${el.dataset.v}`);
  });
  VC.on("ship-deploy", (el) => {
    const s = VC.state;
    const e = s.envs.find((x) => x.id === el.dataset.id);
    const { thread } = promotion(s, e);
    if (VC.ask("production", "ship-deploy", el.dataset, { title: `Deploy ${thread.title} to production`, detail: `${(production(s) || VC.project()).url}, checks passed` })) return;
    if (thread.state !== "done") VC.act("merge-thread", { id: thread.id });
    const v = goLive(s, VC.project(), thread.title);
    s.ui.shipRolledBack = false;
    s.ui.dialog = null;
    VC.toast(`Deployed ${v} to production`);
  });

  VC.on("ship-domain-add", () => {
    const s = VC.state;
    const name = s.ui.shipDomain.trim().toLowerCase();
    if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(name)) { VC.toast("Type a name like www.example.com"); return; }
    if (s.ship.domains.some((d) => d.name === name)) { VC.toast(`${name} is already here`); return; }
    s.ship.domains.push({ name, state: "wait" });
    s.ui.shipDomain = "";
  });
  VC.on("ship-domain-check", (el) => {
    VC.state.ship.domains.find((d) => d.name === el.dataset.name).state = "ok";
    VC.toast(`${el.dataset.name} is live`);
  });
  VC.on("ship-secret-save", (el) => {
    const s = VC.state;
    const draft = s.ui.shipSecret;
    const name = draft.name.trim().toUpperCase().replace(/[^A-Z0-9]+/g, "_");
    if (!name || !draft.value) { VC.toast("A secret needs a name and a value"); return; }
    if (VC.ask("secrets", "ship-secret-save", el.dataset, { title: `Set ${name} for ${draft.env}` })) return;
    s.secrets = s.secrets.filter((x) => !(x.name === name && x.env === draft.env)).concat({ name, env: draft.env, setMin: 0 });
    s.audit.unshift({ icon: "key", what: `Set ${name} for ${draft.env}`, by: s.me.name, channel: "web", minutesAgo: 0 });
    s.ui.shipSecret = { name: "", value: "", env: draft.env };
    VC.toast(`${name} set for ${draft.env}`);
  });
  VC.dialog("ship-remove", {
    title: "Remove",
    render: (s) => {
      const [kind, name, env] = s.ui.dialogArg.split("|");
      return `<div class="stack"><code>${esc(name)}</code><p class="small quiet">${kind === "domain" ? "The app stops answering at this name." : "The next deploy runs without it."}</p>
        <div class="row">${ui.confirm("Remove", "ship-remove", { key: kind === "domain" ? "deletes" : "secrets", icon: "trash", data: { arg: s.ui.dialogArg }, what: kind === "domain" ? `Remove ${name}` : `Remove ${name} from ${env}` })}${ui.btn("Keep", "close-dialog")}</div></div>`;
    },
  });
  VC.on("ship-remove", (el) => {
    const s = VC.state;
    const [kind, name, env] = el.dataset.arg.split("|");
    if (kind === "domain") s.ship.domains = s.ship.domains.filter((d) => d.name !== name);
    else {
      s.secrets = s.secrets.filter((x) => !(x.name === name && x.env === env));
      s.audit.unshift({ icon: "trash", what: `Removed ${name} from ${env}`, by: s.me.name, channel: "web", minutesAgo: 0 });
    }
    s.ui.dialog = null;
    VC.toast(`Removed ${name}`);
  });

  const fee = (s, icon, what, e) => `<div class="row">${ui.icon(icon, 20)}<span class="grow">${what}</span></div>
        <table class="table"><tbody><tr><td>Provider</td><td class="r">${ui.money(e.provider)}</td></tr><tr><td>+ ${Math.round(s.billing.markup * 100)}%</td><td class="r">${ui.money(e.markup)}</td></tr><tr class="sum"><td>Each month</td><td class="r">${ui.money(e.total)}</td></tr></tbody></table>`;
  VC.dialog("ship-postgres", {
    title: "Add Postgres",
    render: (s) => {
      const e = estimate(POSTGRES);
      return `<div class="stack">${fee(s, "db", "A monthly fee for its CPU, memory and disk", e)}
        <div class="row">${ui.confirm("Add Postgres", "ship-postgres", { key: "spend", cents: e.total, kind: "primary" })}${ui.btn("Cancel", "close-dialog")}</div></div>`;
    },
  });
  VC.dialog("ship-service", {
    get title() { return `Start ${VC.state.ship.service.what}`; },
    render: (s) => {
      const e = estimate(s.ship.service.use);
      return `<div class="stack">${fee(s, "cloud", `<span class="mono">${esc(s.ship.service.spec)}</span> asks for a process that keeps running`, e)}
        <div class="row small">${ui.icon("pause", 14)}<span>Sleeps when idle</span></div>
        <div class="row">${ui.confirm("Start", "ship-service", { key: "spend", cents: e.total, kind: "primary", icon: "play", what: `Start ${s.ship.service.what}` })}${ui.btn("Cancel", "close-dialog")}</div></div>`;
    },
  });
  VC.on("ship-service", () => {
    const s = VC.state;
    if (held()) { VC.toast("Paused at the cap. Nothing new starts"); return; }
    const sv = s.ship.service;
    Object.assign(sv, { state: "awake", idleSecs: 0 });
    s.billing.fixed.push({ what: `${sv.what}, ${VC.project().name}`, project: VC.project().id, cents: sv.monthCents });
    s.ui.dialog = null;
    VC.toast(`${sv.what} started, ${ui.usd(sv.monthCents)} a month`);
  });
  VC.on("ship-postgres", (el) => {
    const s = VC.state;
    const cents = estimate(POSTGRES).total;
    s.resources.push({ kind: "Database", what: "Postgres", detail: "monthly fee", state: "ok", monthCents: cents, icon: "db" });
    s.billing.fixed.push({ what: `Postgres, ${VC.project().name}`, project: VC.project().id, cents });
    s.ui.dialog = null;
    VC.toast(`Postgres added, ${ui.usd(cents)} a month`);
  });

  const targetOf = (id) => VC.state.targets.find((t) => t.id === id);
  VC.on("ship-need", (el) => {
    const t = targetOf(el.dataset.id);
    const need = t.needs[Number(el.dataset.i)];
    need[1] = true;
    if (el.dataset.unsigned) { t.unsigned = true; need[0] = "Ships unsigned"; }
    if (!undone(t) && t.state === "off") t.status = "Ready to build";
    VC.toast(el.dataset.unsigned ? "Windows builds will ship unsigned" : NEEDS[need[0]].done);
  });
  VC.on("ship-build", (el) => {
    const s = VC.state;
    if (held()) { VC.toast("Paused at the cap. Nothing new starts"); return; }
    const t = targetOf(el.dataset.id);
    const m = TARGETS[t.id];
    const n = Math.max(0, ...buildsOf(s, t).map((b) => b.n)) + 1;
    const phases = m.phases.filter(([name]) => !(t.unsigned && name === "Sign"));
    s.builds.unshift({ id: `b-${kindOf(t)}-${n}`, target: kindOf(t), owner: t.id, n, state: "run", secs: 0, costCents: 0, where: whereOf(s, m), step: phases[0][0], phases, phase: 0, phaseSecs: 0, done: t.unsigned ? `${m.done}, unsigned` : m.done });
    t.state = "run";
    t.status = `Build ${n} building`;
    VC.toast(`Build ${n} started`);
  });
  VC.on("ship-submit", (el) => {
    const s = VC.state;
    const b = s.builds.find((x) => x.id === el.dataset.id);
    const t = targetOf(b.target);
    if (VC.ask("stores", "ship-submit", el.dataset, { title: `Submit build ${b.n} for ${TARGETS[b.target].store} review`, detail: b.step })) return;
    Object.assign(b, { review: true, step: "In review" });
    Object.assign(t, { state: "run", status: `Build ${b.n} in review` });
    s.ui.dialog = null;
    VC.toast(`Build ${b.n} submitted for ${TARGETS[b.target].store} review`);
  });

  VC.on("ship-release", (el) => {
    const s = VC.state;
    const b = s.builds.find((x) => x.id === el.dataset.id);
    const t = targetOf(b.target);
    if (VC.ask("desktop", "ship-release", el.dataset, { title: `Release ${t.name} build ${b.n} as the public download`, detail: download(s, b) })) return;
    s.builds.filter((x) => x.target === b.target).forEach((x) => { x.released = x === b; });
    Object.assign(t, { state: "ok", status: `Build ${b.n} released` });
    s.audit.unshift({ icon: "ship", what: `Released ${t.name} build ${b.n}`, by: s.me.name, channel: "web", minutesAgo: 0 });
    s.ui.dialog = null;
    VC.toast(`${t.name} build ${b.n} is the public download`);
  });

  VC.on("ship-db-copy", () => {
    const s = VC.state;
    s.ship.db.copy = { at: SPAN - pickAt(s), state: "run", secs: 0 };
    VC.toast(`Restoring ${when(s.ship.db.copy.at)} into a copy`);
  });
  VC.on("ship-db-discard", () => {
    VC.state.ship.db.copy = null;
    VC.toast("Copy discarded");
  });
  VC.on("ship-db-swap", (el) => {
    const s = VC.state;
    const db = s.ship.db;
    const at = when(db.copy.at);
    if (VC.ask("restores", "ship-db-swap", el.dataset, { title: `Swap the copy from ${at} into production`, detail: production(s).url })) return;
    db.tables.forEach((t) => { const rows = rowsAt(t, db.copy.at); if (rows !== null) t[1] = rows; });
    db.taken.unshift({ label: "Before restore", minutesAgo: 0 });
    db.copy = null;
    db.at = SPAN;
    s.audit.unshift({ icon: "db", what: `Restored the production database to ${at}`, by: s.me.name, channel: "web", minutesAgo: 0 });
    s.ui.dialog = null;
    VC.toast(`Production database restored to ${at}`);
  });

  VC.tick((s) => {
    let redraw = false;
    const sv = s.ship.service;
    if (sv && sv.state === "awake" && (sv.idleSecs += 1) >= SERVICE_IDLE_SECS) { sv.state = "asleep"; redraw = true; }
    const p = VC.project();
    const queued = s.builds.filter((b) => b.state === "wait" && b.needsCents != null);
    if (queued.length && p.spentCents + queued.reduce((n, b) => n + b.needsCents, 0) <= VC.capOf(p) && !p.capPaused) queued.forEach((b) => {
      Object.assign(b, { state: "run", step: b.phases[0][0] });
      delete b.needsCents;
      Object.assign(targetOf(b.owner), { state: "run", status: `Build ${b.n} building` });
      redraw = true;
    });
    if (!production(s) && s.builds.length) p.spine.ship = s.builds.some((b) => b.state === "run") ? ["run", "store builds running"] : s.builds.some((b) => b.state === "wait") ? ["wait", "store builds wait on the cap"] : ["ok", "in the stores' test tracks"];
    const copy = s.ship.db.copy;
    if (copy && copy.state === "run" && (copy.secs += 1) >= COPY_SECS) { copy.state = "ok"; redraw = true; }
    s.builds.forEach((b) => {
      if (b.state !== "run" || b.held) return;
      b.secs += 1;
      const rate = rateOf(s, b.where);
      const box = s.containers.find((c) => c.id === b.where);
      b.costCents += rate;
      if (!box || (box.state !== "busy" && box.state !== "ready")) VC.charge(rate, VC.lineOf(box || b.where), 1);
      VC.setText(`build-secs-${b.id}`, ui.dur(b.secs));
      VC.setText(`build-cost-${b.id}`, ui.money(b.costCents, { precise: b.costCents < 1 }));
      if (!b.phases) return;
      b.phaseSecs += 1;
      if (b.phaseSecs < b.phases[b.phase][1]) return;
      b.phase += 1;
      b.phaseSecs = 0;
      redraw = true;
      if (b.phase < b.phases.length) { b.step = b.phases[b.phase][0]; b.held = b.capStop === b.phase - 1; return; }
      const t = targetOf(b.owner);
      Object.assign(b, { state: "ok", step: b.done });
      Object.assign(t, { state: buildsOf(s, t).some((x) => x.state === "run" || x.review) ? "run" : "ok", status: TARGETS[t.id].status(b.n) });
    });
    if (redraw && VC.current() === "ship") VC.render();
  }, { each: true });
})();
