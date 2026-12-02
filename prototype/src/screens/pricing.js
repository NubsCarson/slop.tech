(() => {
  const { ui, esc } = VC;
  /* What the calculator meters. cents is the provider's price per unit; fixed lines run whether or not anyone uses the app. */
  const UNITS = [
    { key: "containerHours", label: "Container hours", cents: 3.6, max: 500, step: 5, icon: "box" },
    { key: "ciRuns", label: "Checks", cents: 1, max: 500, step: 10, icon: "runs" },
    { key: "macMinutes", label: "Mac minutes", cents: 8, max: 300, step: 5, icon: "desktop" },
    { key: "requestsM", label: "Million requests", cents: 260, max: 100, step: 1, icon: "globe" },
    { key: "storageGb", label: "GB stored", cents: 1.5, max: 500, step: 5, icon: "cache" },
    { key: "domains", label: "Custom domains", cents: 10, max: 10, step: 1, icon: "link", fixed: true },
    { key: "postgres", label: "Postgres", cents: 2000, icon: "db", fixed: true },
  ];
  const ZERO = { containerHours: 0, ciRuns: 0, macMinutes: 0, requestsM: 0, storageGb: 0, domains: 0, postgres: false };
  const PRESETS = [
    ["First version", "to build", { containerHours: 60, ciRuns: 40, macMinutes: 20, storageGb: 5 }],
    ["Small app, running", "a month", { requestsM: 1, storageGb: 10, domains: 1 }],
    ["Busy app", "a month", { requestsM: 50, storageGb: 200 }],
  ];

  VC.css(`
.pricing-say { display: grid; gap: 1.5rem 2rem; grid-template-columns: repeat(auto-fit, minmax(min(15rem, 100%), 1fr)); }
.pricing-plan ul { display: flex; flex-direction: column; gap: 0.25rem; }
.pricing-plan li { display: flex; gap: 0.5rem; align-items: center; }
.pricing-presets { display: grid; gap: 0.5rem; grid-template-columns: repeat(3, minmax(0, 1fr)); }
.pricing-presets > .card { padding: 0.75rem; display: flex; flex-direction: column; gap: 0.25rem; }
.pricing-sliders { display: grid; gap: 1rem 1.5rem; grid-template-columns: repeat(auto-fit, minmax(min(14rem, 100%), 1fr)); }
.pricing-receipt .line { display: flex; align-items: center; gap: 0.5rem; min-width: 0; }
.pricing-receipt .line > .money:last-child, .pricing-receipt .line > .amount { margin-left: auto; white-space: nowrap; }
.pricing-receipt .rule { border-top: 1px dashed var(--input); padding-top: 0.75rem; }
.pricing-table th[colspan] { padding-top: 1rem; color: var(--foreground); font-weight: 600; }
@media (max-width: 40rem) {
  .pricing-presets > .card { padding: 0.5rem; }
  .pricing-presets .big { font-size: 1.125rem; }
  .pricing-table .via { display: none; }
  .pricing-table { font-size: 0.75rem; }
  .pricing-table th, .pricing-table td { padding-inline: 0.375rem; }
  .pricing-table thead th { white-space: normal; font-size: 0.75rem; vertical-align: bottom; }
  .pricing-table th:first-child, .pricing-table td:first-child { padding-left: 0.75rem; }
  .pricing-table th:last-child, .pricing-table td:last-child { padding-right: 0.75rem; }
}
`);

  const fine = (cents) => Math.abs(cents - Math.round(cents)) > 1e-9;
  const price = (cents) => ui.money(cents, { precise: fine(cents) });
  const pct = (rate) => `${+(rate * 100).toFixed(1)}%`;

  const terms = (s) => {
    const key = s.billing.key;
    const off = !key ? 0 : key.kind === "unlimited" ? 1 : key.percent / 100;
    return { key, off, rate: s.billing.markup * (1 - off), planCents: Math.round(s.billing.planCents * (1 - off)), freeCents: key && key.kind === "unlimited" ? key.capCents : s.billing.planIncludedCents };
  };

  const quote = (s, calc) => {
    const t = terms(s);
    const lines = UNITS.map((u) => ({ ...u, qty: Number(calc[u.key]) })).filter((l) => l.qty).map((l) => ({ ...l, total: Math.round(l.qty * l.cents) }));
    const provider = lines.reduce((n, l) => n + l.total, 0);
    const markup = Math.round(provider * t.rate);
    const free = Math.min(provider + markup, t.freeCents);
    return { ...t, lines, provider, markup, usage: provider + markup, free, total: t.planCents + provider + markup - free };
  };

  ui.deal = {
    terms,
    field: (s, id) => {
      const t = terms(s);
      const gives = !t.key ? "" : t.key.kind === "unlimited" ? `No plan fee, no markup, ${ui.money(t.key.capCents)} of usage a month` : `${t.key.percent}% off the plan fee and the markup`;
      return `<div class="stack tight"><form class="row" data-submit="deal-apply"><label class="sr" for="${id}">Deal key</label>
          <input class="input mono" id="${id}" data-model="ui.keyDraft" value="${esc(s.ui.keyDraft)}" placeholder="Deal key" autocomplete="off" autocapitalize="characters" spellcheck="false">
          <button type="submit" class="btn">${ui.icon("key")}<span>Apply</span></button></form>
        ${t.key ? `<div class="row small">${ui.dot("ok", "key applied")}<span class="grow"><strong>${esc(t.key.label)}</strong> <span class="quiet">${gives}</span></span>${ui.btn("", "deal-remove", { kind: "ghost icon sm", icon: "x", label: "Remove the key" })}</div>` : ""}
        ${s.ui.keyError ? `<div class="row small tone-fail" role="alert">${ui.dot("fail", "not valid")}<span>That key is not valid</span></div>` : ""}</div>`;
    },
  };

  const was = (before, now) => (before === now ? now : `<s class="quiet">${before}</s> ${now}`);

  const statements = (s) => {
    const t = terms(s);
    return `<div class="pricing-say">
      <div class="stack tight"><span class="huge">+$0</span><span>You bring the agent. Your subscription or key pays for thinking.</span></div>
      <div class="stack tight"><span class="huge">${was(`+${pct(s.billing.markup)}`, `+${pct(t.rate)}`)}</span><span>on what the provider charges. Every line shows both.</span></div>
    </div>`;
  };

  const plans = (s) => {
    const t = terms(s);
    return `<div class="grid two">${s.plans.map((p) => {
      const mine = s.me.signedIn && s.org.plan === p.name;
      const fee = p.id === "builder" ? was(`$${p.price}`, `$${t.planCents % 100 ? (t.planCents / 100).toFixed(2) : t.planCents / 100}`) : `$${p.price}`;
      return `<div class="card stack pricing-plan"><div class="row between"><strong>${esc(p.name)}</strong>${mine ? `<span class="row tight small">${ui.dot("ok", "your plan")}<span>Yours</span></span>` : ""}</div>
        <div class="row" style="align-items:baseline"><span class="huge">${fee}</span><span class="quiet">${esc(p.per)}</span></div>
        <ul>${p.gives.map((g) => `<li><span class="tone-ok">${ui.icon("check", 14)}</span><span>${esc(g.replace(/\+ \d+%$/, `+ ${pct(t.rate)}`))}</span></li>`).join("")}</ul>
        ${p.id === "trial" && !s.me.signedIn ? `<div class="row">${ui.btn("Start free", null, { go: "signin", kind: "primary", icon: "arrow" })}</div>` : ""}</div>`;
    }).join("")}</div>`;
  };

  const slider = (s, u) => `<label class="stack tight" for="pricing-${u.key}"><span class="row between"><span class="row tight">${ui.icon(u.icon, 14)}<span>${u.label}</span></span><span class="num" id="pricing-${u.key}-n">${s.ui.calc[u.key]}</span></span>
      <input type="range" id="pricing-${u.key}" min="0" max="${u.max}" step="${u.step}" value="${s.ui.calc[u.key]}" data-model="ui.calc.${u.key}"></label>`;

  const presets = (s) => `<div class="pricing-presets" id="pricing-presets" role="group" aria-label="Examples">${PRESETS.map(([name, per, set], i) => {
      const full = { ...ZERO, ...set };
      const on = Object.keys(ZERO).every((k) => s.ui.calc[k] === full[k]);
      return `<button type="button" class="card pick" data-act="pricing-preset" data-n="${i}" aria-pressed="${on}"><span class="small">${name}</span><span class="big">${ui.money(quote(s, full).usage)}</span><span class="tiny quiet">${per}</span></button>`;
    }).join("")}</div>`;

  const calculator = (s) => `<div class="stack loose">${presets(s)}
      <div class="pricing-sliders">${UNITS.filter((u) => u.max).map((u) => slider(s, u)).join("")}
        <label class="row between" for="pricing-postgres"><span class="row tight">${ui.icon("db", 14)}<span>Postgres</span></span><input type="checkbox" class="switch" id="pricing-postgres" data-model="ui.calc.postgres" data-model-live${s.ui.calc.postgres ? " checked" : ""}></label></div>
    </div>`;

  /* A full re-render replaces the slider under the pointer and ends the drag, so a slider redraws only what it changes. */
  document.addEventListener("input", (ev) => {
    const el = ev.target;
    if (!el.matches || !el.matches(".pricing-sliders input[type=range]")) return;
    VC.put(el.dataset.model, Number(el.value));
    document.getElementById(`${el.id}-n`).textContent = el.value;
    document.getElementById("pricing-presets").outerHTML = presets(VC.state);
    document.getElementById("pricing-receipt").outerHTML = receipt(VC.state);
  });

  const receipt = (s) => {
    const q = quote(s, s.ui.calc);
    const line = (l) => `<div class="line">${ui.icon(l.icon, 14)}<span class="clip">${l.label}</span><span class="small quiet nowrap">${l.key === "postgres" ? "" : `${l.qty} × `}${price(l.cents)}</span>${ui.money(l.total)}</div>`;
    const usage = q.lines.filter((l) => !l.fixed);
    const fixed = q.lines.filter((l) => l.fixed);
    return `<div class="card stack pricing-receipt" id="pricing-receipt" aria-label="Receipt">
      <div class="row between" style="align-items:baseline"><span class="quiet">This month</span><span class="huge">${ui.money(q.total)}</span></div>
      ${ui.bar([{ value: q.provider, tone: "s1", label: "Provider price" }, { value: q.markup, tone: "s2", label: "Markup" }, { value: q.planCents, tone: "s5", label: "Plan" }], "Provider price, markup and plan fee as shares of the bill")}
      ${usage.length ? `<div class="stack tight">${usage.map(line).join("")}</div>` : ""}
      ${fixed.length ? `<div class="stack tight"><span class="tiny quiet">Every month, used or not</span>${fixed.map(line).join("")}</div>` : ""}
      <div class="stack tight rule">
        <div class="line"><span class="swatch s1"></span><span>Provider price</span>${ui.money(q.provider)}</div>
        <div class="line"><span class="swatch s2"></span><span>Markup ${was(pct(s.billing.markup), pct(q.rate))}</span>${ui.money(q.markup)}</div>
        <div class="line"><span class="swatch s5"></span><span>Builder plan</span><span class="amount">${was(ui.money(s.billing.planCents), ui.money(q.planCents))}</span></div>
        <div class="line"><span class="swatch" aria-hidden="true"></span><span>${q.key && q.key.kind === "unlimited" ? `${esc(q.key.label)} allowance` : "Included usage"}</span>${ui.money(-q.free)}</div>
      </div>
      <div class="rule">${ui.deal.field(s, "pricing-key")}</div>
    </div>`;
  };

  const list = (s) => {
    const t = terms(s);
    const groups = [...new Set(s.prices.map((p) => p.group))];
    const row = (p) => {
      const cents = p.provider === null ? null : p.provider * 100;
      const cells = p.own ? [`<span class="quiet">yours</span>`, ui.money(0), `<strong>${ui.money(0)}</strong>`]
        : cents === null ? [`<span class="quiet">list price</span>`, `+${pct(t.rate)}`, `<strong>list + ${pct(t.rate)}</strong>`]
        : [[cents, "span"], [cents * t.rate, "span class=\"quiet\""], [cents * (1 + t.rate), "strong"]].map(([c, tag], i, all) => `<${tag}>${ui.money(c, { precise: all.some(([x]) => fine(x)) })}</${tag.split(" ")[0]}>`);
      return `<tr><td><span>${esc(p.item)}</span> <span class="small quiet via nowrap">${esc([p.unit && `per ${p.unit}`, p.via].filter(Boolean).join(", "))}</span></td>${cells.map((c) => `<td class="r nowrap">${c}</td>`).join("")}</tr>`;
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
        <div class="split">${calculator(s)}${receipt(s)}</div>
        ${list(s)}
      </div>`,
  });

  VC.on("pricing-preset", (el) => { Object.assign(VC.state.ui.calc, ZERO, PRESETS[Number(el.dataset.n)][2]); });
  VC.on("deal-apply", () => {
    const s = VC.state;
    const code = s.ui.keyDraft.trim().toUpperCase();
    const key = s.keys.find((k) => k.code === code && k.state === "active");
    s.ui.keyError = !key;
    if (!key) return;
    s.billing.key = { code: key.code, kind: key.kind, percent: key.percent || 0, capCents: key.capCents, label: key.label };
    s.ui.keyDraft = "";
    VC.toast(`${key.label} key applied`);
  });
  VC.on("deal-remove", () => { VC.state.billing.key = null; VC.toast("Key removed"); });
})();
