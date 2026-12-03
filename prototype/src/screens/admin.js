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
.admin-pair .meter.cost > i { background: var(--input); }
.admin-swept { display: grid; grid-template-columns: minmax(0, auto) minmax(4rem, 1fr) auto; gap: 0.625rem 0.75rem; align-items: center; }
@media (max-width: 40rem) {
  .admin-keys, .admin-orgs { min-width: 0; }
  .admin-keys thead, .admin-orgs thead { display: none; }
  .admin-keys tr, .admin-orgs tr { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 0.5rem 0.75rem; padding: 0.75rem 1rem; border-top: 1px solid var(--border); }
  .admin-keys tr { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .admin-keys td, .admin-orgs td, .admin-orgs td.r { display: block; padding: 0; border: 0; text-align: left; }
  .admin-keys td[data-label]::before, .admin-orgs td[data-label]::before { content: attr(data-label); display: block; font-size: 0.75rem; color: var(--muted-foreground); }
  .admin-keys .admin-wide, .admin-orgs .admin-wide { grid-column: 1 / -1; }
  .admin-keys .row.end, .admin-orgs .admin-act { justify-content: flex-start; }
}
.admin-sample td, .admin-sample th { padding-inline: 0.5rem; }
.admin-sample td:first-child, .admin-sample th:first-child { padding-left: 0; }
.admin-sample td:last-child, .admin-sample th:last-child { padding-right: 0; }
`);

  VC_SEED.ui.newKey.expires = "2027-06-30";
  Object.assign(VC_SEED.platform, {
    swept: [["Containers put to sleep", 61], ["Sessions ended", 12], ["Previews deleted", 9], ["Cache entries expired", 14]],
    stale: [
      { id: "boat-7f3a91", what: "Container", via: "boat.dev", hours: 31, cents: 112 },
      { id: "mac-pool-4", what: "Mac runner", via: "hosted macOS", hours: 2, cents: 960 },
      { id: "pr-218.kite.preview", what: "Preview", via: "Cloudflare Workers", hours: 212, cents: 0 },
    ],
  });

  const SAMPLE = { plan: 1500, provider: 25000, markup: 5000, included: VC_SEED.billing.planIncludedCents };
  const usd = ui.usd;
  const gives = (k) => (k.kind === "unlimited" ? `<span class="row tight">${ui.icon("key", 14)}${ui.money(k.capCents)}<span class="small quiet">/ month</span></span>` : `<strong class="num">−${k.percent}%</strong>`);

  const ends = (iso) => new Date(`${iso}T00:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
  const keysTable = (s) => `<div class="scroll-x"><table class="table admin-keys">
      <thead><tr><th>Key</th><th>Gives</th><th>Uses</th><th>Ends</th><th aria-label="State"></th></tr></thead>
      <tbody>${s.keys.map((k) => `<tr class="${k.state === "revoked" ? "revoked" : ""}">
        <td class="admin-wide"><div class="stack tight"><div class="row tight"><code>${esc(k.code)}</code>${ui.btn("", "copy", { kind: "ghost icon sm", icon: "copy", label: `Copy ${k.code}`, data: { text: k.code } })}</div><span class="small quiet">${esc(k.label)}</span></div></td>
        <td data-label="Gives">${gives(k)}</td>
        <td data-label="Uses"><div class="row">${ui.meter(k.uses, k.limit, k.uses >= k.limit ? "warn" : "", `${k.label} uses`)}<span class="num small">${k.uses} / ${k.limit}</span></div></td>
        <td class="num small" data-label="Ends">${esc(ends(k.expires))}</td>
        <td class="admin-wide"><div class="row end">${ui.dot(k.state === "active" ? "ok" : "fail", k.state)}${k.state === "active" ? ui.btn("Revoke", "open-dialog", { size: "sm", kind: "danger", data: { name: "revoke-key", arg: k.code } }) : `<span class="small">Revoked</span>`}</div></td></tr>`).join("")}</tbody>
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
          ${line("Included usage", -before.included, -after.included)}
          ${line("Customer pays", before.total, after.total, { sum: true })}
        </tbody>
      </table>
    </div>`;
  };

  const give = (k) => (k.kind === "percent" ? `−${k.percent}%` : ui.money(k.capCents));

  const issue = (s) => {
    const k = s.ui.newKey;
    return `<form class="card stack" data-submit="issue-key" aria-label="Issue a key">
      ${ui.seg("ui.newKey.kind", [["percent", "Percent off"], ["unlimited", "Unlimited"]], { label: "Kind of key" })}
      <div class="stack tight"><label class="row between" for="admin-${k.kind}"><span class="huge" data-tick="admin-give">${give(k)}</span><span class="small quiet">${k.kind === "percent" ? "plan and markup" : "a month, then provider price"}</span></label>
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
      ${ui.meter(revenue, peak, "thick", "Revenue")}${ui.money(revenue)}
      ${ui.meter(cost, peak, "thick cost", "Provider cost")}<span class="quiet">${ui.money(cost)}</span></div>`;
  const margin = (revenue, cost) => `<span class="${revenue < cost ? "tone-fail" : ""}">${ui.money(revenue - cost)}</span>${revenue ? ` <span class="num small quiet">${Math.round(((revenue - cost) / revenue) * 100)}%</span>` : ""}`;

  /* An organization's month as its own #usage would bill it: plan fees for each builder, usage at provider price plus markup, less the usage the plan includes, all under its key. A trial pays nothing. */
  const month = (s, t) => {
    if (t.name === s.org.name) { const b = VC.bill(s); return { revenue: b.total, cost: b.provider }; }
    if (t.plan === "Trial") return { revenue: 0, cost: t.costCents };
    const key = s.keys.find((k) => k.code === t.key) || null;
    const b = s.billing;
    return { revenue: VC.applyKey(key, { plan: b.planCents * t.builders, provider: t.costCents, markup: Math.round(t.costCents * b.markup), included: b.planIncludedCents * t.builders }).total, cost: t.costCents };
  };

  /* An organization's awake containers: this one's from its projects' records, any other's as reported; none while suspended. */
  const awake = (s, t) => (t.suspended ? 0 : t.name === s.org.name ? s.projects.reduce((n, p) => n + VC.records(p.id).containers.filter((c) => c.state !== "hibernated").length, 0) : t.containers);

  const label = (t) => (t.flag ? `${t.plan} · ${t.flag}` : t.plan);
  const stat = (n, icon, label) => `<div class="card stack tight">${ui.icon(icon)}<span class="huge">${n.toLocaleString("en-US")}</span><span class="small quiet">${label}</span></div>`;

  const orgs = (s) => {
    const p = s.platform;
    const months = new Map(s.tenants.map((t) => [t, month(s, t)]));
    const peak = Math.max(...[...months.values()].flatMap((m) => [m.revenue, m.cost]), 1);
    return `<div class="split">
        <section class="card stack" aria-label="Revenue against provider cost this month">
          <div class="row between wrap"><span class="small quiet">${esc(s.billing.month)} margin</span><span class="big">${margin(p.monthRevenueCents, p.monthCostCents)}</span></div>
          ${pair(p.monthRevenueCents, p.monthCostCents, Math.max(p.monthRevenueCents, p.monthCostCents, 1))}
          <div class="row small quiet"><span class="row tight"><i class="swatch s1"></i>Revenue</span><span class="row tight"><i class="swatch s5"></i>Provider cost</span></div>
        </section>
        <div class="grid four">${stat(p.tenants, "team", "organizations")}${stat(p.activeContainers, "box", "containers awake")}</div>
      </div>
      <section class="card flush" aria-label="Organizations"><div class="scroll-x"><table class="table admin-orgs">
      <thead><tr><th>Organization</th><th class="r">Builders</th><th><span class="row"><span class="row tight"><i class="swatch s1"></i>Revenue</span><span class="row tight"><i class="swatch s5"></i>Provider cost</span></span></th><th class="r">Margin</th><th class="r">Containers</th><th></th></tr></thead>
      <tbody>${s.tenants.map((t) => `<tr>
        <td class="admin-wide"><div class="stack tight"><span class="row">${t.suspended ? ui.dot("fail", "suspended") : t.flag ? ui.dot("wait", t.flag) : ui.dot("ok", "healthy")}<strong>${esc(t.name)}</strong></span><span class="small quiet">${esc(t.suspended ? "Suspended" : label(t))}</span></div></td>
        <td class="r num" data-label="Builders">${t.builders}</td>
        <td class="admin-wide">${pair(months.get(t).revenue, months.get(t).cost, peak)}</td>
        <td class="r" data-label="Margin">${margin(months.get(t).revenue, months.get(t).cost)}</td>
        <td class="r num" data-label="Containers">${awake(s, t)}</td>
        <td class="r admin-wide admin-act">${t.suspended ? ui.btn("Reinstate", "restore-org", { size: "sm", data: { name: t.name } }) : ui.btn("Suspend", "open-dialog", { size: "sm", kind: "danger", data: { name: "suspend-org", arg: t.name } })}</td></tr>`).join("")}</tbody>
    </table></div></section>`;
  };

  const sweeper = (s) => {
    const p = s.platform;
    const most = Math.max(...p.swept.map((x) => x[1]), 1);
    return `<section class="card flush list" aria-label="Found with no owner">
        ${p.stale.length ? `<div class="row base">${ui.icon("box")}<span class="huge">${p.stale.length}</span><span class="small quiet grow">with no owner</span>${ui.money(p.stale.reduce((n, x) => n + x.cents, 0))}</div>` : ""}
        ${p.stale.map((x) => `<div class="row wrap">${ui.dot("wait", "stopped, no owner")}<div class="stack tight grow"><code class="clip">${esc(x.id)}</code><span class="small quiet">${esc(x.what)} at ${esc(x.via)}</span></div>
          <span class="num small quiet">${ui.ago(x.hours * 60)}</span>${ui.money(x.cents)}${ui.btn("Delete", "open-dialog", { size: "sm", kind: "danger", data: { name: "delete-stale", arg: x.id } })}</div>`).join("") || `<div>${ui.dot("ok", "clean")}<span>Nothing without an owner</span></div>`}
      </section>
      <section class="card stack" aria-label="Swept today">
        <div class="row base">${ui.icon("trash")}<span class="huge">${p.sweptToday}</span><span class="small quiet">swept today</span></div>
        <div class="admin-swept">${p.swept.map(([label, n]) => `<span class="clip">${esc(label)}</span>${ui.meter(n, most, "thick", label)}<span class="num">${n}</span>`).join("")}</div>
      </section>`;
  };

  VC.screen("admin", {
    shell: "app", title: "Staff",
    live: (s) => ({ "admin-give": give(s.ui.newKey), "admin-sample": sample(s.ui.newKey) }),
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
        <div class="row end">${ui.btn("Cancel", "close-dialog")}${ui.btn("Revoke", "revoke-key", { kind: "danger", data: { code: k.code } })}</div>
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
        <div class="row">${ui.dot(t.flag ? "wait" : "ok", t.flag || "healthy")}<strong class="grow clip">${esc(t.name)}</strong><span class="small quiet">${esc(label(t))}</span></div>
        <div class="row" role="group" aria-label="Stops at once">${tile(awake(s, t), "box", "containers stop")}${tile(t.builders, "team", "builders locked out")}</div>
        <div class="row end">${ui.btn("Cancel", "close-dialog")}${ui.btn("Suspend", "suspend-org", { kind: "danger", icon: "pause", data: { name: t.name } })}</div>
      </div>`;
    },
  });
  VC.on("suspend-org", (el) => {
    const s = VC.state;
    const t = s.tenants.find((x) => x.name === el.dataset.name);
    t.suspended = { containers: awake(s, t) };
    s.platform.activeContainers -= t.suspended.containers;
    s.ui.dialog = null;
    VC.toast(`Suspended ${t.name}. ${t.suspended.containers} containers stopped`);
  });
  VC.on("restore-org", (el) => {
    const t = VC.state.tenants.find((x) => x.name === el.dataset.name);
    VC.state.platform.activeContainers += t.suspended.containers;
    t.suspended = null;
    VC.toast(`Reinstated ${t.name}`);
  });

  VC.dialog("delete-stale", {
    title: "Delete at the provider",
    render: (s) => {
      const x = s.platform.stale.find((y) => y.id === s.ui.dialogArg);
      return `<div class="stack"><div class="row">${ui.dot("wait", "stopped, no owner")}<code class="grow clip">${esc(x.id)}</code>${ui.money(x.cents)}</div><span class="small quiet">${esc(x.what)} at ${esc(x.via)}</span>
        <div class="row end">${ui.btn("Cancel", "close-dialog")}${ui.btn("Delete", "delete-stale", { kind: "danger", icon: "trash", data: { id: x.id } })}</div></div>`;
    },
  });
  VC.on("delete-stale", (el) => {
    const p = VC.state.platform;
    const x = p.stale.find((y) => y.id === el.dataset.id);
    p.stale = p.stale.filter((y) => y !== x);
    VC.state.ui.dialog = null;
    VC.toast(`Deleted ${x.id} at ${x.via}`);
  });
})();
