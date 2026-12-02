(() => {
  const { ui, esc } = VC;
  VC.css(`
.admin-keys { min-width: 36rem; }
.admin-keys td, .admin-orgs td { white-space: nowrap; }
.admin-keys td, .admin-keys th { padding-inline: 0.75rem; }
.admin-keys tr.revoked td { color: var(--muted-foreground); }
.admin-keys tr.revoked code { text-decoration: line-through; }
.admin-orgs { min-width: 44rem; }
.admin-pair { display: grid; grid-template-columns: minmax(6rem, 1fr) auto; gap: 0.375rem 0.75rem; align-items: center; min-width: 12rem; }
.admin-pair .track { height: 0.5rem; border-radius: 1rem; background: var(--muted); overflow: hidden; }
.admin-pair .track > i { display: block; height: 100%; border-radius: inherit; background: var(--foreground); }
.admin-pair .track.cost > i { background: var(--input); }
.admin-percent { font: 500 2.5rem/1 var(--mono); letter-spacing: -0.03em; }
.admin-sample td, .admin-sample th { padding-inline: 0.5rem; }
.admin-sample td:first-child, .admin-sample th:first-child { padding-left: 0; }
.admin-sample td:last-child, .admin-sample th:last-child { padding-right: 0; }
`);

  VC_SEED.ui.newKey.expires = "2027-06-30";
  Object.assign(VC_SEED.platform, {
    swept: [["Containers put to sleep", 61], ["Sessions ended", 12], ["Previews deleted", 9], ["Cache entries expired", 14]],
    stale: [
      { id: "boat-7f3a91", what: "Container", via: "boat.dev", hours: 31, cents: 134 },
      { id: "mac-pool-4", what: "Mac runner", via: "hosted macOS", hours: 2, cents: 960 },
      { id: "pr-218.kite.preview", what: "Preview", via: "Cloudflare Workers", hours: 212, cents: 0 },
    ],
  });

  const SAMPLE = { plan: 1500, provider: 1000, markup: 200, included: 0 };
  const usd = (cents) => `${cents < 0 ? "-" : ""}$${(Math.abs(cents) / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  const gives = (k) => (k.kind === "unlimited" ? `<span class="row tight">${ui.icon("key", 14)}${ui.money(k.capCents)}<span class="small quiet">/ month</span></span>` : `<strong class="num">−${k.percent}%</strong>`);

  const ends = (iso) => new Date(`${iso}T00:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
  const keysTable = (s) => `<div class="scroll-x"><table class="table admin-keys">
      <thead><tr><th>Key</th><th>Gives</th><th>Uses</th><th>Ends</th><th aria-label="State"></th></tr></thead>
      <tbody>${s.keys.map((k) => `<tr class="${k.state === "revoked" ? "revoked" : ""}">
        <td><div class="stack tight"><div class="row tight"><code>${esc(k.code)}</code>${ui.btn("", "copy", { kind: "ghost icon sm", icon: "copy", label: `Copy ${k.code}`, data: { text: k.code } })}</div><span class="small quiet">${esc(k.label)}</span></div></td>
        <td>${gives(k)}</td>
        <td><div class="row">${ui.meter(k.uses, k.limit, k.uses >= k.limit ? "warn" : "", `${k.label} uses`)}<span class="num small">${k.uses} / ${k.limit}</span></div></td>
        <td class="num small">${esc(ends(k.expires))}</td>
        <td><div class="row" style="justify-content:flex-end">${ui.dot(k.state === "active" ? "ok" : "fail", k.state)}${k.state === "active" ? ui.btn("Revoke", "open-dialog", { size: "sm", kind: "danger", data: { name: "revoke-key", arg: k.code } }) : `<span class="small">Revoked</span>`}</div></td></tr>`).join("")}</tbody>
    </table></div>`;

  const sample = (k) => {
    const before = VC.applyKey(null, SAMPLE);
    const after = VC.applyKey(k, SAMPLE);
    const paid = SAMPLE.provider - after.allowance;
    const saved = before.total - after.total;
    const line = (label, was, now, opts = {}) => `<tr${opts.sum ? ' class="sum"' : ""}><td>${label}</td><td class="r quiet">${was === null ? "" : ui.money(was)}</td><td class="r">${was === now ? ui.money(now) : `<strong>${ui.money(now)}</strong>`}</td></tr>`;
    return `<div class="stack" aria-label="What this key does to one bill">
      <div class="stack tight">
        ${ui.bar([{ value: SAMPLE.provider, tone: "s1", label: "Provider" }, { value: SAMPLE.markup, tone: "s2", label: "Markup" }, { value: SAMPLE.plan, tone: "s5", label: "Plan" }], `Without the key, ${usd(before.total)}`)}
        ${ui.bar([{ value: paid, tone: "s1", label: "Provider" }, { value: after.markup, tone: "s2", label: "Markup" }, { value: after.plan, tone: "s5", label: "Plan" }, { value: saved, tone: "none", label: "Saved" }], `With the key, ${usd(after.total)}`)}
      </div>
      <table class="table admin-sample">
        <thead><tr><th aria-label="Line"></th><th class="r">Now</th><th class="r">With key</th></tr></thead>
        <tbody>
          ${line(`<span class="row tight"><i class="swatch s1"></i>Provider</span>`, SAMPLE.provider, SAMPLE.provider)}
          ${line(`<span class="row tight"><i class="swatch s2"></i>Markup</span>`, SAMPLE.markup, after.markup)}
          ${line(`<span class="row tight"><i class="swatch s5"></i>Plan</span>`, SAMPLE.plan, after.plan)}
          ${k.kind === "unlimited" ? line(`<span class="row tight">${ui.icon("key", 12)}Allowance</span>`, null, -after.allowance) : ""}
          ${line("Customer pays", before.total, after.total, { sum: true })}
        </tbody>
      </table>
    </div>`;
  };

  /* A re-render replaces the slider and ends the drag, so the two regions that follow it are redrawn in place instead. */
  const give = (k) => (k.kind === "percent" ? `−${k.percent}%` : ui.money(k.capCents));
  document.addEventListener("input", (ev) => {
    if (!ev.target.matches("#admin-percent, #admin-unlimited")) return;
    const k = { ...VC.state.ui.newKey, [ev.target.id === "admin-percent" ? "percent" : "capCents"]: Number(ev.target.value) };
    VC.setText("admin-give", give(k));
    VC.setText("admin-sample", sample(k));
  });

  const issue = (s) => {
    const k = s.ui.newKey;
    return `<form class="card stack" data-submit="issue-key" aria-label="Issue a key">
      ${ui.seg("ui.newKey.kind", [["percent", "Percent off"], ["unlimited", "Unlimited"]], { label: "Kind of key" })}
      <div class="stack tight"><label class="row between" for="admin-${k.kind}"><span class="admin-percent" data-tick="admin-give">${give(k)}</span><span class="small quiet">${k.kind === "percent" ? "plan and markup" : "a month, then provider price"}</span></label>
        ${k.kind === "percent"
          ? `<input type="range" id="admin-percent" min="5" max="100" step="5" data-model="ui.newKey.percent" value="${k.percent}">`
          : `<input type="range" id="admin-unlimited" min="500" max="50000" step="500" data-model="ui.newKey.capCents" value="${k.capCents}">`}</div>
      <div data-tick="admin-sample">${sample(k)}</div>
      <label class="field"><span>Label</span><input class="input" id="admin-label" data-model="ui.newKey.label" value="${esc(k.label)}" placeholder="Conference"></label>
      <div class="row"><label class="field" style="flex:0 0 6rem"><span>Uses</span><input class="input num" id="admin-uses" type="number" min="1" data-model="ui.newKey.uses" value="${esc(k.uses)}"></label>
        <label class="field grow"><span>Ends</span><input class="input num" id="admin-ends" type="date" data-model="ui.newKey.expires" value="${esc(k.expires)}"></label></div>
      <button type="submit" class="btn primary">${ui.icon("key")}<span>Issue key</span></button>
    </form>`;
  };

  const pair = (revenue, cost, peak) => `<div class="admin-pair" role="img" aria-label="Revenue ${usd(revenue)}, provider cost ${usd(cost)}">
      <div class="track"><i style="width:${((revenue / peak) * 100).toFixed(1)}%"></i></div>${ui.money(revenue)}
      <div class="track cost"><i style="width:${((cost / peak) * 100).toFixed(1)}%"></i></div><span class="quiet">${ui.money(cost)}</span></div>`;
  const margin = (revenue, cost) => `<span class="${revenue < cost ? "tone-fail" : ""}">${ui.money(revenue - cost)}</span>${revenue ? ` <span class="num small quiet">${Math.round(((revenue - cost) / revenue) * 100)}%</span>` : ""}`;

  const orgs = (s) => {
    const peak = Math.max(...s.tenants.flatMap((t) => [t.monthCents, t.costCents]), 1);
    return `<section class="card flush" aria-label="Organizations"><div class="scroll-x"><table class="table admin-orgs">
      <thead><tr><th>Organization</th><th class="r">Builders</th><th><span class="row"><span class="row tight"><i class="swatch s1"></i>Revenue</span><span class="row tight"><i class="swatch s5"></i>Provider cost</span></span></th><th class="r">Margin</th><th class="r">Containers</th><th></th></tr></thead>
      <tbody>${s.tenants.map((t) => `<tr>
        <td><div class="stack tight"><span class="row">${t.suspended ? ui.dot("fail", "suspended") : t.flag ? ui.dot("wait", t.flag) : ui.dot("ok", "healthy")}<strong>${esc(t.name)}</strong></span><span class="small quiet">${esc(t.suspended ? "Suspended" : t.flag || t.plan)}</span></div></td>
        <td class="r num">${t.builders}</td>
        <td>${pair(t.monthCents, t.costCents, peak)}</td>
        <td class="r">${margin(t.monthCents, t.costCents)}</td>
        <td class="r num">${t.containers}</td>
        <td class="r">${t.suspended ? ui.btn("Restore", "restore-org", { size: "sm", data: { name: t.name } }) : ui.btn("Suspend", "open-dialog", { size: "sm", kind: "danger", data: { name: "suspend-org", arg: t.name } })}</td></tr>`).join("")}</tbody>
    </table></div></section>`;
  };

  const sweeper = (s) => {
    const p = s.platform;
    const stat = (n, icon, label, tone = "") => `<div class="card stack tight">${ui.icon(icon)}<span class="huge ${tone}">${n.toLocaleString("en-US")}</span><span class="small quiet">${label}</span></div>`;
    const peak = Math.max(p.monthRevenueCents, p.monthCostCents, 1);
    return `<div class="grid four">${stat(p.tenants, "team", "organizations")}${stat(p.activeContainers, "box", "containers awake")}${stat(p.sweptToday, "trash", "swept today")}${stat(p.staleFound, "eye", "with no owner", p.staleFound ? "tone-warn" : "")}</div>
      <div class="split even">
        <section class="card stack" aria-label="Revenue against provider cost this month">
          <div class="row between"><span class="small quiet">${esc(s.billing.month)} margin</span><span class="big">${margin(p.monthRevenueCents, p.monthCostCents)}</span></div>
          ${pair(p.monthRevenueCents, p.monthCostCents, peak)}
          <div class="row loose small"><span class="row tight"><i class="swatch s1"></i>Revenue</span><span class="row tight"><i class="swatch s5"></i>Provider cost</span></div>
        </section>
        <section class="card stack" aria-label="Swept today">
          <div class="admin-pair">${p.swept.map(([label, n]) => `<div class="row"><span class="clip" style="flex:0 0 11rem">${esc(label)}</span><div class="track grow"><i style="width:${((n / Math.max(...p.swept.map((x) => x[1]), 1)) * 100).toFixed(1)}%"></i></div></div><span class="num">${n}</span>`).join("")}</div>
        </section>
      </div>
      <section class="card flush list" aria-label="Found with no owner">
        ${p.stale.map((x) => `<div class="row wrap">${ui.dot("wait", "stopped, no owner")}<div class="stack tight grow"><code class="clip">${esc(x.id)}</code><span class="small quiet">${esc(x.what)} at ${esc(x.via)}</span></div>
          <span class="num small quiet">${ui.ago(x.hours * 60)}</span>${ui.money(x.cents)}${ui.btn("Delete", "open-dialog", { size: "sm", kind: "danger", data: { name: "delete-stale", arg: x.id } })}</div>`).join("") || `<div>${ui.dot("ok", "clean")}<span>Nothing without an owner</span></div>`}
      </section>`;
  };

  VC.screen("admin", {
    shell: "app", title: "Staff",
    render: (s) => `<div class="page">
        <div>${ui.seg("ui.adminTab", [["keys", "Keys", "key"], ["orgs", "Organizations", "team"], ["sweeper", "Sweeper", "trash"]], { label: "Staff console" })}</div>
        ${s.ui.adminTab === "orgs" ? orgs(s) : s.ui.adminTab === "sweeper" ? sweeper(s) : `<div class="split side"><section class="card flush" aria-label="Keys">${keysTable(s)}</section>${issue(s)}</div>`}
      </div>`,
  });

  VC.on("issue-key", () => {
    const s = VC.state;
    const k = s.ui.newKey;
    if (!(k.uses >= 1)) { VC.toast("A key needs at least one use"); return; }
    const label = k.label.trim() || (k.kind === "unlimited" ? "Unlimited" : `${k.percent}% off`);
    const word = (k.label.trim() || (k.kind === "unlimited" ? "FREE" : `OFF${k.percent}`)).toUpperCase().replace(/[^A-Z0-9]+/g, "").slice(0, 10);
    const tail = Array.from({ length: 4 }, () => "ABCDEFGHJKMNPQRSTUVWXYZ23456789"[Math.floor(Math.random() * 31)]).join("");
    const code = `VC-${word}-${tail}`;
    s.keys.unshift({ code, kind: k.kind, percent: k.kind === "percent" ? k.percent : undefined, label, capCents: k.kind === "unlimited" ? k.capCents : 0, uses: 0, limit: Math.floor(k.uses), expires: k.expires, state: "active" });
    k.label = "";
    VC.toast(`Issued ${code}`);
  });

  VC.dialog("revoke-key", {
    title: "Revoke key",
    render: (s) => {
      const k = s.keys.find((x) => x.code === s.ui.dialogArg);
      return `<div class="stack">
        <div class="row wrap"><code>${esc(k.code)}</code><span class="grow">${esc(k.label)}</span>${gives(k)}</div>
        <div class="steps" role="img" aria-label="Charges already made stay as they are. The next charge is at full price.">
          <div class="step ok">${ui.icon("receipt")}<strong>Charged so far</strong><span class="small quiet">stays</span></div>
          <div class="step fail">${ui.icon("x")}<strong>Next charge</strong><span class="small quiet">full price, ${k.uses} organization${k.uses === 1 ? "" : "s"}</span></div>
        </div>
        <div class="row" style="justify-content:flex-end">${ui.btn("Cancel", "close-dialog")}${ui.btn("Revoke", "revoke-key", { kind: "danger", data: { code: k.code } })}</div>
      </div>`;
    },
  });
  VC.on("revoke-key", (el) => {
    const s = VC.state;
    s.keys.find((k) => k.code === el.dataset.code).state = "revoked";
    s.ui.dialog = null;
    VC.toast(`Revoked ${el.dataset.code}`);
  });

  VC.dialog("suspend-org", {
    title: "Suspend organization",
    render: (s) => {
      const t = s.tenants.find((x) => x.name === s.ui.dialogArg);
      const tile = (n, icon, label) => `<div class="well stack tight" style="align-items:center;flex:1">${ui.icon(icon)}<span class="big">${n}</span><span class="small quiet">${label}</span></div>`;
      return `<div class="stack">
        <div class="row">${ui.dot(t.flag ? "wait" : "ok", t.flag || "healthy")}<strong class="grow clip">${esc(t.name)}</strong><span class="small quiet">${esc(t.flag || t.plan)}</span></div>
        <div class="row" role="group" aria-label="Stops at once">${tile(t.containers, "box", "containers stop")}${tile(t.builders, "team", "builders locked out")}</div>
        <div class="row" style="justify-content:flex-end">${ui.btn("Cancel", "close-dialog")}${ui.btn("Suspend", "suspend-org", { kind: "danger", icon: "pause", data: { name: t.name } })}</div>
      </div>`;
    },
  });
  VC.on("suspend-org", (el) => {
    const s = VC.state;
    const t = s.tenants.find((x) => x.name === el.dataset.name);
    s.platform.activeContainers -= t.containers;
    t.suspended = { containers: t.containers };
    t.containers = 0;
    s.ui.dialog = null;
    VC.toast(`Suspended ${t.name}. ${t.suspended.containers} containers stopped`);
  });
  VC.on("restore-org", (el) => {
    const t = VC.state.tenants.find((x) => x.name === el.dataset.name);
    t.containers = t.suspended.containers;
    VC.state.platform.activeContainers += t.containers;
    t.suspended = null;
    VC.toast(`Restored ${t.name}`);
  });

  VC.dialog("delete-stale", {
    title: "Delete at the provider",
    render: (s) => {
      const x = s.platform.stale.find((y) => y.id === s.ui.dialogArg);
      return `<div class="stack"><div class="row">${ui.dot("wait", "stopped, no owner")}<code class="grow clip">${esc(x.id)}</code>${ui.money(x.cents)}</div><span class="small quiet">${esc(x.what)} at ${esc(x.via)}</span>
        <div class="row" style="justify-content:flex-end">${ui.btn("Cancel", "close-dialog")}${ui.btn("Delete", "delete-stale", { kind: "danger", icon: "trash", data: { id: x.id } })}</div></div>`;
    },
  });
  VC.on("delete-stale", (el) => {
    const p = VC.state.platform;
    const x = p.stale.find((y) => y.id === el.dataset.id);
    p.stale = p.stale.filter((y) => y !== x);
    p.staleFound = p.stale.length;
    VC.state.ui.dialog = null;
    VC.toast(`Deleted ${x.id} at ${x.via}`);
  });
})();
