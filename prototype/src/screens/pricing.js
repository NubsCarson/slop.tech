(() => {
  const { ui, esc } = VC;
  /* What the calculator asks, and what one of each uses: [price-list item, quantity in that item's unit, once]. A check is eight minutes of the larger container.
     A million requests is the PRD's small app: 5 ms of compute, one database call that reads 20 rows and writes 1, a tenth of a file write,
     one file read and 1.5 KB of logs; an app that serves any requests is hosted once. Fixed lines run whether or not anyone uses the app. */
  const UNITS = [
    { key: "containerHours", label: "Container hours", max: 500, step: 5, icon: "box", of: [["Container, 4 vCPU and 8 GB", 1]] },
    { key: "ciRuns", label: "Checks", max: 500, step: 10, icon: "runs", of: [["Container, 8 vCPU and 16 GB", 8 / 60]] },
    { key: "macMinutes", label: "Mac minutes", max: 300, step: 5, icon: "desktop", of: [["Mac runner", 1]] },
    { key: "requestsM", label: "Million requests", max: 100, step: 1, icon: "globe", of: [["Requests", 1], ["Compute", 5], ["Database requests", 1], ["Database active time", 2.56], ["Database reads", 20], ["Database writes", 1], ["File writes", 0.1], ["File reads", 1], ["Logs", 1.5], ["Log storage", 0.35], ["App", 1, true]] },
    { key: "dbGb", label: "GB of database", max: 50, step: 1, icon: "db", of: [["Database storage", 1]] },
    { key: "cacheGb", label: "GB of cache", max: 20, step: 1, icon: "cache", of: [["Cache", 1]] },
    { key: "storageGb", label: "GB of files", max: 500, step: 5, icon: "doc", of: [["Files", 1]] },
    { key: "domains", label: "Custom domains", max: 10, step: 1, icon: "link", fixed: true, of: [["Custom domain", 1]] },
    { key: "postgres", label: "Postgres", icon: "db", fixed: true, of: [["CPU", 0.025], ["Memory", 0.5], ["Disk", 1], ["Egress", 1]] },
  ];
  const ZERO = Object.fromEntries(UNITS.map((u) => [u.key, u.max ? 0 : false]));
  const PRESETS = [
    ["First version", "usage to build", { containerHours: 60, ciRuns: 40, macMinutes: 20, cacheGb: 5 }],
    ["Small app", "usage a month", { requestsM: 1, dbGb: 1, storageGb: 10, domains: 1 }],
    ["Busy app", "usage a month", { requestsM: 50, dbGb: 8, storageGb: 200, domains: 1 }],
  ];
  VC_SEED.ui.calc = { ...ZERO, ...PRESETS[1][2] };

  VC.css(`
.pricing-say { display: grid; gap: 1.5rem 2rem; grid-template-columns: repeat(auto-fit, minmax(min(15rem, 100%), 1fr)); }
.pricing-plan[aria-current="true"] { border-color: var(--brand); box-shadow: 0 0 0 1px var(--brand); }
.pricing-presets { display: grid; gap: 0.5rem; grid-template-columns: repeat(3, minmax(0, 1fr)); }
.pricing-presets > .card { padding: 0.75rem; display: flex; flex-direction: column; gap: 0.25rem; }
.pricing-sliders { display: grid; gap: 1rem 1.5rem; grid-template-columns: repeat(auto-fit, minmax(min(14rem, 100%), 1fr)); }
.pricing-receipt .line { display: flex; align-items: center; gap: 0.5rem; min-width: 0; }
.pricing-receipt .line > :last-child { margin-left: auto; white-space: nowrap; }
.pricing-receipt .line > .pricing-provider { margin-left: auto; white-space: nowrap; }
.pricing-receipt .line > .pricing-provider + * { margin-left: 0; min-width: 3.75rem; text-align: right; }
.pricing-receipt .rule { border-top: 1px dashed var(--input); padding-top: 0.75rem; }
.pricing-free { background: var(--card); box-shadow: inset 0 0 0 1.5px var(--input); }
.pricing-table th[colspan] { padding-top: 1rem; color: var(--foreground); font-weight: 600; }
@media (max-width: 40rem) {
  .pricing-presets > .card { padding: 0.5rem; }
  .pricing-presets .big { font-size: 1.125rem; }
  .pricing-table .via { display: none; }
  .pricing-table .unit { display: block; white-space: normal; }
  .pricing-table { font-size: 0.75rem; }
  .pricing-table th, .pricing-table td { padding-inline: 0.375rem; }
  .pricing-table thead th { white-space: normal; font-size: 0.75rem; vertical-align: bottom; }
  .pricing-table th:first-child, .pricing-table td:first-child { padding-left: 0.75rem; }
  .pricing-table th:last-child, .pricing-table td:last-child { padding-right: 0.75rem; }
}
`);

  const price = (cents) => {
    const [whole, part] = (cents / 100).toFixed(4).replace(/0+$/, "").split(".");
    return `<span class="money">$${whole}.${part.padEnd(2, "0")}</span>`;
  };
  const pct = (rate) => `${+(rate * 100).toFixed(1)}%`;
  const listed = (s, item) => s.prices.find((p) => p.item === item).provider * 100;

  const terms = (s) => {
    const { off, plan } = VC.applyKey(s.billing.key, { plan: s.billing.planCents, provider: 0, markup: 0 });
    return { key: s.billing.key, rate: s.billing.markup * (1 - off), planCents: plan };
  };

  const quote = (s, calc) => {
    const lines = [];
    UNITS.forEach((u) => u.of.forEach(([item, each, once]) => {
      const n = Number(calc[u.key]);
      const qty = once ? Math.min(n, 1) * each : n * each;
      if (!qty) return;
      const name = u.key === "postgres" ? `Postgres ${item.toLowerCase()}` : item;
      const line = lines.find((l) => l.name === name) || lines[lines.push({ item, name, fixed: u.fixed || once, cents: listed(s, item), qty: 0 }) - 1];
      line.qty += qty;
    }));
    const { rate } = terms(s);
    lines.forEach((l) => { l.total = l.qty * l.cents; l.pay = l.total * (1 + rate); });
    const provider = Math.round(lines.reduce((n, l) => n + l.total, 0));
    const bill = VC.applyKey(s.billing.key, { plan: s.billing.planCents, provider, markup: provider * s.billing.markup, included: s.billing.planIncludedCents });
    return { lines, provider, markup: bill.markup, usage: provider + bill.markup, free: bill.allowance + bill.included, planCents: bill.plan, total: bill.total };
  };

  ui.deal = {
    terms, pct,
    pays: (s, item) => listed(s, item) * (1 + terms(s).rate),
    field: (s, id) => {
      const key = s.billing.key;
      if (key) {
        return `<div class="row small">${ui.dot("ok", "key applied")}<span class="grow"><strong>${esc(key.label)}</strong> <span class="quiet">${key.kind === "unlimited" ? `No plan fee, no markup, ${ui.money(key.capCents)} of usage a month` : `${key.percent}% off the plan fee and the markup`}</span></span>${ui.btn("", "remove-key", { kind: "ghost icon sm", icon: "x", label: "Remove the key" })}</div>`;
      }
      return `<form class="stack tight" data-submit="redeem-key"><div class="row"><label class="sr" for="${id}">Deal key</label>
          <input class="input mono" id="${id}" data-model="ui.keyDraft" value="${esc(s.ui.keyDraft)}" placeholder="Deal key" autocomplete="off" autocapitalize="characters" spellcheck="false">
          <button type="submit" class="btn">${ui.icon("key")}<span>Apply</span></button></div>
        ${s.ui.keyNote ? `<span class="small tone-fail" role="alert">${esc(s.ui.keyNote)}</span>` : ""}</form>`;
    },
  };

  const was = (before, now) => (before === now ? now : `<s class="quiet">${before}</s> ${now}`);

  const statements = (s) => `<div class="pricing-say">
      <div class="stack tight"><span class="huge">+$0</span><span>You bring the agent. Your subscription or key pays for thinking.</span></div>
      <div class="stack tight"><span class="huge">${was(`+${pct(s.billing.markup)}`, `+${pct(terms(s).rate)}`)}</span><span>on what the provider charges. Every line shows both.</span></div>
    </div>`;

  const plans = (s) => `<div class="grid two">${s.plans.map((p) => {
      const mine = s.me.signedIn && s.org.plan === p.name;
      const fee = (cents) => ui.usd(cents, cents % 100 ? 2 : 0);
      return `<div class="card stack pricing-plan"${mine ? ' aria-current="true"' : ""}><strong>${esc(p.name)}${mine ? '<span class="sr">, your plan</span>' : ""}</strong>
        <div class="row base"><span class="huge">${p.id === "builder" ? was(fee(s.billing.planCents), fee(terms(s).planCents)) : fee(p.price * 100)}</span><span class="quiet">${esc(p.per)}</span></div>
        <ul class="stack tight">${p.gives.map((g) => `<li>${esc(g)}</li>`).join("")}</ul>
        ${p.id === "trial" && !s.me.signedIn ? `<div class="row">${ui.btn("Start free", "signin-mode", { kind: "primary", icon: "arrow", data: { mode: "join" } })}</div>` : ""}</div>`;
    }).join("")}</div>`;

  const slider = (s, u) => `<label class="stack tight" for="pricing-${u.key}"><span class="row between"><span class="row tight">${ui.icon(u.icon, 14)}<span>${u.label}</span></span><span class="num" data-tick="pricing-${u.key}">${s.ui.calc[u.key]}</span></span>
      <input type="range" id="pricing-${u.key}" min="0" max="${u.max}" step="${u.step}" value="${s.ui.calc[u.key]}" data-model="ui.calc.${u.key}"></label>`;

  const presets = (s) => PRESETS.map(([name, per, set], i) => {
    const full = { ...ZERO, ...set };
    const on = Object.keys(ZERO).every((k) => s.ui.calc[k] === full[k]);
    return `<button type="button" class="card pick" data-act="pricing-preset" data-n="${i}" aria-pressed="${on}"><span class="small">${name}</span><span class="big">${ui.money(quote(s, full).usage)}</span><span class="tiny quiet">${per}</span></button>`;
  }).join("");

  const calculator = (s) => `<div class="stack loose"><div class="pricing-presets" data-tick="pricing-presets" role="group" aria-label="Examples">${presets(s)}</div>
      <div class="pricing-sliders">${UNITS.filter((u) => u.max).map((u) => slider(s, u)).join("")}
        <label class="row between" for="pricing-postgres"><span class="row tight">${ui.icon("db", 14)}<span>Postgres</span></span><input type="checkbox" class="switch" id="pricing-postgres" data-model="ui.calc.postgres"${s.ui.calc.postgres ? " checked" : ""}></label></div>
    </div>`;

  const receipt = (s) => {
    const q = quote(s, s.ui.calc);
    const t = terms(s);
    const paid = q.usage ? (q.usage - q.free) / q.usage : 0;
    const covered = q.usage > 0 && q.free >= q.usage;
    const line = (l) => `<div class="line small"><span class="clip">${esc(l.name)}</span><span class="quiet nowrap">${l.qty.toLocaleString("en-US", { maximumSignificantDigits: 3 })} × ${price(l.cents)}</span><span class="quiet pricing-provider">${ui.money(Math.round(l.total))}</span>${ui.money(Math.round(l.pay))}</div>`;
    const usage = q.lines.filter((l) => !l.fixed);
    const fixed = q.lines.filter((l) => l.fixed);
    return `<div class="row between base"><span class="quiet">This month</span><span class="huge">${ui.money(q.total)}</span></div>
      ${ui.bar([{ value: q.provider * paid, tone: "s1", label: "Provider price" }, { value: q.markup * paid, tone: "s2", label: "Markup" }, { value: q.free, tone: "pricing-free", label: "Included usage" }, { value: q.planCents, tone: "s5", label: "Plan" }], "What you pay: provider price, markup and plan fee, with the included usage outlined")}
      ${q.lines.length ? `<div class="line tiny quiet"><span class="pricing-provider">Provider</span><span>You pay</span></div>` : ""}
      ${usage.length ? `<div class="stack tight">${usage.map(line).join("")}</div>` : ""}
      ${fixed.length ? `<div class="stack tight"><span class="tiny quiet">Every month, used or not</span>${fixed.map(line).join("")}</div>` : ""}
      <div class="stack tight rule">
        ${covered ? "" : `<div class="line"><span class="swatch s1"></span><span>Provider price</span>${ui.money(q.provider)}</div>
        <div class="line"><span class="swatch s2"></span><span>Markup ${was(pct(s.billing.markup), pct(t.rate))}</span>${ui.money(q.markup)}</div>`}
        <div class="line"><span class="swatch pricing-free"></span><span>${t.key && t.key.kind === "unlimited" ? `${esc(t.key.label)} allowance` : "Included usage"}</span>${covered ? `<span><span class="quiet">covers </span>${ui.money(q.usage)}</span>` : ui.money(-q.free)}</div>
        <div class="line"><span class="swatch s5"></span><span>Builder plan</span><span>${was(ui.money(s.billing.planCents), ui.money(q.planCents))}</span></div>
      </div>
      <div class="rule">${ui.deal.field(s, "pricing-key")}</div>`;
  };

  const list = (s) => {
    const t = terms(s);
    const groups = [...new Set(s.prices.map((p) => p.group))];
    const row = (p) => {
      const cents = p.provider === null ? null : p.provider * 100;
      const priced = cents !== null && !p.own;
      const cells = p.own ? [`<span class="quiet">yours</span>`, ui.money(0), `<strong>${ui.money(0)}</strong>`]
        : !priced ? [`<span class="quiet">list price</span>`, `+${pct(t.rate)}`, `<strong>list + ${pct(t.rate)}</strong>`]
        : [price(cents), `<span class="quiet">${price(cents * t.rate)}</span>`, `<strong>${price(cents * (1 + t.rate))}</strong>`];
      return `<tr><td><span>${esc(p.item)}</span> ${priced ? `<span class="small quiet unit nowrap">per ${esc(p.unit)}</span>` : ""}<span class="small quiet via nowrap">${priced ? ", " : ""}${esc(p.via)}</span></td>${cells.map((c) => `<td class="r nowrap">${c}</td>`).join("")}</tr>`;
    };
    return `<div class="card flush scroll-x"><table class="table pricing-table"><thead><tr><th><span class="sr">Item</span></th><th class="r">Provider</th><th class="r">Markup ${was(pct(s.billing.markup), pct(t.rate))}</th><th class="r">You pay</th></tr></thead>
      ${groups.map((g) => `<tbody><tr><th colspan="4" scope="rowgroup">${esc(g)}</th></tr>${s.prices.filter((p) => p.group === g).map(row).join("")}</tbody>`).join("")}</table></div>`;
  };

  VC.screen("pricing", {
    shell: "public", title: "Pricing",
    render: (s) => `<div class="page">
        <h1 class="sr">Pricing</h1>
        ${statements(s)}
        ${plans(s)}
        <div class="split">${calculator(s)}<div class="card stack pricing-receipt" data-tick="pricing-receipt" aria-label="Receipt">${receipt(s)}</div></div>
        ${list(s)}
      </div>`,
    live: (s) => ({ ...Object.fromEntries(UNITS.filter((u) => u.max).map((u) => [`pricing-${u.key}`, s.ui.calc[u.key]])), "pricing-presets": presets(s), "pricing-receipt": receipt(s) }),
  });

  VC.on("pricing-preset", (el) => { Object.assign(VC.state.ui.calc, ZERO, PRESETS[Number(el.dataset.n)][2]); });
})();
