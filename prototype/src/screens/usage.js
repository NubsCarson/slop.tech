(() => {
  const { ui, esc } = VC;
  VC.css(`
.usage-cap { position: relative; padding-bottom: 1.75rem; }
.usage-cap .meter { height: 1rem; }
.usage-cap .usage-mark { position: absolute; top: 0; height: 1.375rem; border-right: 2px solid var(--input); transform: translateX(-100%); padding: 1.5rem 0.25rem 0 0; white-space: nowrap; line-height: 1; }
.usage-cap .usage-mark.hit { border-color: var(--warn); color: var(--warn); }
.usage-days { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 0.375rem 0.5rem; }
.usage-axis { display: flex; flex-direction: column; justify-content: space-between; align-items: flex-end; height: 9rem; line-height: 1; }
.usage-plot { position: relative; height: 9rem; display: flex; align-items: flex-end; gap: 2px; border-bottom: 1px solid var(--input); }
.usage-plot::before, .usage-plot::after { content: ""; position: absolute; left: 0; right: 0; border-top: 1px solid var(--border); }
.usage-plot::before { top: 0; }
.usage-plot::after { top: 50%; }
.usage-plot > i { position: relative; z-index: 1; flex: 1 1 0; min-width: 0; min-height: 1px; background: var(--input); border-radius: 2px 2px 0 0; }
.usage-plot > i.month { background: var(--foreground); }
.usage-plot > i.today { background: var(--brand); }
.usage-receipt { min-width: 32rem; }
.usage-receipt td, .usage-receipt th { white-space: nowrap; }
.usage-receipt tr.grand td { font-size: 1rem; }
@media (max-width: 40rem) {
  .usage-receipt { min-width: 0; }
  .usage-receipt td, .usage-receipt th { padding-inline: 0.5rem; }
  .usage-receipt td:nth-child(2), .usage-receipt th:nth-child(2) { display: none; }
}
.usage-picks { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 0.5rem; }
.usage-picks .card.pick { text-align: center; padding: 0.75rem 0.25rem; font: 500 1.125rem/1.2 var(--mono); }
.usage-bars { display: grid; grid-template-columns: auto minmax(3rem, 1fr) auto; gap: 0.625rem 0.75rem; align-items: center; }
.usage-bars button { border: 0; background: none; padding: 0; text-align: left; }
.usage-bars button:hover { text-decoration: underline; }
`);

  /* data.js has $31.84 spent this month, but its lines summed to $19.33 and its last two days to $6.70. These make the receipt and the chart add up to the meter. */
  const reconciled = { Containers: ["315 hours", 1134], "Mac runners": ["61 minutes", 488], Hosting: ["3 apps", 734] };
  VC_SEED.billing.lines.forEach((l) => { if (reconciled[l.cat]) [l.qty, l.costCents] = reconciled[l.cat]; });
  VC_SEED.billing.daily.splice(-2, 2, 1406, 1778);
  Object.assign(VC_SEED.billing, { keyCreditCents: 0, redeemed: [] });
  Object.assign(VC_SEED.ui, { capDraft: VC_SEED.billing.capCents, topUp: { amount: "25", note: null }, keyNote: null });
  const OPENED = VC_SEED.billing.spentCents;

  const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  const usd = (cents) => `${cents < 0 ? "-" : ""}$${(Math.abs(cents) / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  const cents = (text) => Math.round(parseFloat(String(text).replace(/[$,\s]/g, "")) * 100) || 0;
  const total = (list) => list.reduce((n, x) => n + x, 0);
  const share = (amount, weights) => {
    const whole = total(weights) || 1;
    const exact = weights.map((w) => (amount * w) / whole);
    const out = exact.map(Math.floor);
    exact.map((x, i) => [x - out[i], i]).sort((a, b) => b[0] - a[0]).slice(0, amount - total(out)).forEach(([, i]) => { out[i] += 1; });
    return out;
  };

  VC.applyKey = (key, bill) => {
    const unlimited = !!key && key.kind === "unlimited";
    const off = !key ? 0 : unlimited ? 1 : key.percent / 100;
    const plan = Math.round(bill.plan * (1 - off));
    const markup = Math.round(bill.markup * (1 - off));
    const allowance = unlimited ? Math.min(key.capCents, bill.provider) : 0;
    const spend = bill.provider + markup - allowance;
    const included = unlimited ? 0 : Math.min(bill.included || 0, spend);
    return { off, plan, markup, allowance, included, spend, total: plan + spend - included };
  };

  const bill = (s, by = "category") => {
    const b = s.billing;
    const gross = b.spentCents + b.keyCreditCents;
    const rows = by === "project"
      ? b.byProject.map(([name, c]) => { const provider = Math.round(c / (1 + b.markup)); return { name, provider, full: c - provider }; })
      : b.lines.map((l) => ({ name: l.cat, what: l.what, qty: l.qty, icon: l.icon, own: l.own, provider: l.costCents, full: l.own ? 0 : Math.round(l.costCents * b.markup) }));
    const live = gross - total(rows.map((r) => r.provider + r.full));
    const liveProvider = Math.round(live / (1 + b.markup));
    rows[0].provider += liveProvider;
    rows[0].full += live - liveProvider;
    const provider = total(rows.map((r) => r.provider));
    const full = total(rows.map((r) => r.full));
    const planFull = b.planCents * s.org.seats;
    const terms = VC.applyKey(b.key, { plan: planFull, provider, markup: full, included: b.planIncludedCents * s.org.seats });
    share(terms.markup, rows.map((r) => r.full)).forEach((m, i) => { rows[i].markup = m; });
    return { rows, gross, provider, full, planFull, ...terms };
  };

  const settle = (s) => {
    const b = s.billing;
    const delta = b.spentCents - bill(s).spend;
    b.spentCents -= delta;
    b.balanceCents += delta;
    b.keyCreditCents += delta;
    return delta;
  };

  const heldKey = (s) => s.billing.key && s.keys.find((k) => k.code === s.billing.key.code);
  const cut = (full, now) => (full === now ? ui.money(now) : `<s class="quiet">${ui.money(full)}</s> ${ui.money(now)}`);

  const capMeter = (spent, cap) => {
    const ratio = cap ? spent / cap : 1;
    return `<div class="usage-cap" role="img" aria-label="${usd(spent)} of the ${usd(cap)} cap, with alerts at 50, 80 and 100 percent">
      ${ui.meter(spent, cap || 1, ratio >= 1 ? "fail" : ratio >= 0.8 ? "warn" : "", "Spend against the cap")}
      ${[0.5, 0.8, 1].map((m) => `<span class="usage-mark num tiny${ratio >= m ? " hit" : " quiet"}" style="left:${m * 100}%">${usd(cap * m)}</span>`).join("")}
    </div>`;
  };

  const atCap = (cap, pausedNow) => `<div class="steps" role="img" aria-label="At the cap builds pause, production stays up until the wallet is empty and for 72 hours after">
      <div class="step wait">${ui.icon("pause")}<strong>Builds pause</strong><span class="small ${pausedNow ? "tone-warn" : "quiet"}">${pausedNow ? "now" : `at ${usd(cap)}`}</span></div>
      <div class="step ok">${ui.icon("globe")}<strong>Production stays up</strong><span class="small quiet">until the wallet is empty</span></div>
      <div class="step fail">${ui.icon("stop")}<strong>Production stops</strong><span class="small quiet">72 hours later</span></div>
    </div>`;

  const days = (s, b) => {
    const d = s.billing.daily;
    const scale = b.gross ? b.spend / b.gross : 1;
    const at = (back) => { const x = new Date(new Date().getFullYear(), MONTHS.indexOf(s.billing.month), s.billing.day - back); return `${x.getDate()} ${MONTHS[x.getMonth()].slice(0, 3)}`; };
    const values = d.map((v, i) => { const back = d.length - 1 - i; return back < s.billing.day ? Math.round((back ? v : v + b.gross - OPENED) * scale) : v; });
    const peak = Math.max(...values, 1);
    const unit = 10 ** Math.floor(Math.log10(peak));
    const top = [1, 2, 5, 10].map((m) => m * unit).find((x) => x >= peak);
    return `<div class="usage-days" role="img" aria-label="Spend per day for the last ${d.length} days. Today ${usd(values[values.length - 1])}, highest ${usd(peak)}">
      <div class="usage-axis num tiny quiet"><span>${usd(top)}</span><span>${usd(top / 2)}</span><span>$0</span></div>
      <div class="usage-plot">${values.map((v, i) => { const back = d.length - 1 - i; return `<i class="${back === 0 ? "today" : back < s.billing.day ? "month" : ""}" style="height:${((v / top) * 100).toFixed(1)}%" title="${at(back)} ${usd(v)}"></i>`; }).join("")}</div>
      <span></span><div class="row between tiny quiet"><span class="num">${at(d.length - 1)}</span><span class="num tone-brand">Today ${usd(values[values.length - 1])}</span></div>
    </div>`;
  };

  const receipt = (s, b) => {
    const k = s.billing.key;
    const byProject = s.ui.usageBy === "project";
    const rate = (f) => `${Math.round(s.billing.markup * f * 100)}%`;
    const peak = Math.max(...b.rows.map((r) => r.provider + r.markup), 1);
    const foot = (label, qty, amount) => `<tr><td>${label}</td><td class="quiet">${qty}</td><td></td><td></td><td class="r">${amount}</td></tr>`;
    return `<div class="scroll-x"><table class="table usage-receipt">
      <thead><tr><th aria-label="${byProject ? "Project" : "Category"}"></th><th>${byProject ? "" : "Quantity"}</th><th class="r">Provider</th><th class="r">Markup ${b.off ? `<s>${rate(1)}</s> ` : ""}${rate(1 - b.off)}</th><th class="r">Total</th></tr></thead>
      <tbody>${b.rows.map((r) => `<tr>
        <td><div class="row"${r.what ? ` title="${esc(r.what)}"` : ""}>${r.icon ? ui.icon(r.icon) : ""}<strong>${esc(r.name)}</strong></div></td>
        <td class="${byProject ? "" : "num small"}">${byProject ? ui.meter(r.provider + r.markup, peak, "", `${r.name} share`) : esc(r.qty)}</td>
        <td class="r">${r.own ? `<span class="quiet small">yours</span>` : ui.money(r.provider)}</td>
        <td class="r">${cut(r.full, r.markup)}</td>
        <td class="r">${ui.money(r.own ? 0 : r.provider + r.markup)}</td></tr>`).join("")}
        <tr class="sum"><td>Usage</td><td></td><td class="r">${ui.money(b.provider)}</td><td class="r">${cut(b.full, b.markup)}</td><td class="r">${ui.money(b.provider + b.markup)}</td></tr>
        ${foot(`${esc(s.org.plan)} plan`, `<span class="num small">${s.org.seats} × ${usd(s.billing.planCents)}</span>`, cut(b.planFull, b.plan))}
        ${b.included ? foot("Included usage", `<span class="num small">${s.org.seats} × ${usd(s.billing.planIncludedCents)}</span>`, ui.money(-b.included)) : ""}
        ${k && k.kind === "unlimited" ? foot("Key allowance", `<div class="row">${ui.meter(b.allowance, k.capCents, "ok", "Allowance used this month")}<span class="num small">of ${usd(k.capCents)}</span></div>`, ui.money(-b.allowance)) : ""}
        <tr class="sum grand"><td>${esc(s.billing.month)}</td><td></td><td></td><td></td><td class="r">${ui.money(b.total)}</td></tr>
      </tbody></table></div>`;
  };

  const keyRow = (s) => {
    const k = s.billing.key;
    if (!k) {
      return `<form class="stack tight" data-submit="redeem-key"><div class="row">${ui.icon("key")}<label class="sr" for="usage-key">Deal key</label>
        <input class="input mono" id="usage-key" data-model="ui.keyDraft" value="${esc(s.ui.keyDraft)}" placeholder="Deal key" autocomplete="off" spellcheck="false">
        <button type="submit" class="btn">Redeem</button></div>
        ${s.ui.keyNote ? `<span class="small tone-fail" role="alert">${esc(s.ui.keyNote)}</span>` : ""}</form>`;
    }
    const revoked = (heldKey(s) || {}).state === "revoked";
    return `<div class="row wrap">${ui.icon("key")}<code>${esc(k.code)}</code><span class="grow">${esc(k.label)}</span>
      ${revoked ? `<span class="row tight small">${ui.dot("wait", "revoked")}<span>ends with this bill</span></span>` : ""}
      <strong class="num">${k.kind === "unlimited" ? `${usd(k.capCents)} a month` : `−${k.percent}%`}</strong>
      ${ui.btn("Remove", "remove-key", { size: "sm" })}</div>`;
  };

  const projectBars = (s) => {
    const rows = bill(s, "project").rows;
    const peak = Math.max(...rows.map((r) => r.provider + r.markup), 1);
    return `<div class="usage-bars">${rows.map((r) => {
      const p = s.projects.find((x) => x.name === r.name);
      return `${p ? `<button type="button" class="clip" data-act="open-project" data-id="${p.id}">${esc(r.name)}</button>` : `<span class="clip">${esc(r.name)}</span>`}${ui.meter(r.provider + r.markup, peak, "", `${r.name} spend`)}${ui.money(r.provider + r.markup)}`;
    }).join("")}</div>`;
  };

  const fixed = (s, b) => {
    const rows = s.billing.fixed.map((f) => (/plan/i.test(f.what) ? { what: `${s.org.plan} plan, ${s.org.seats} builder${s.org.seats === 1 ? "" : "s"}`, cents: b.plan, full: b.planFull } : f));
    return `<div class="stack"><div class="row between"><span class="small quiet">Fixed each month</span><span class="num">${ui.money(total(rows.map((f) => f.cents)))}</span></div>
      ${rows.map((f) => `<div class="row top"><span class="grow">${esc(f.what)}${f.note ? `<span class="small quiet">, ${esc(f.note)}</span>` : ""}</span><span class="nowrap">${f.full === undefined ? ui.money(f.cents) : cut(f.full, f.cents)}</span></div>`).join("")}</div>`;
  };

  const invoices = (s) => {
    const peak = Math.max(...s.billing.invoices.map((i) => i[1]), 1);
    return `<div class="list">${s.billing.invoices.map(([month, c, state]) => `<button type="button" data-act="toast" data-text="${esc(month)} invoice sent to ${esc(s.me.email)}" aria-label="${esc(month)} invoice, ${usd(c)}, ${esc(state)}">
      ${ui.icon("receipt")}<span style="flex:0 0 5.5rem">${esc(month)}</span><span class="grow">${ui.meter(c, peak, "", `${month} total`)}</span>${ui.money(c)}${ui.dot(state === "paid" ? "ok" : "wait", state)}</button>`).join("")}</div>`;
  };

  const live = (s) => {
    const b = bill(s, s.ui.usageBy);
    const bl = s.billing;
    return {
      "usage-cap": `${capMeter(bl.spentCents, bl.capCents)}${bl.spentCents >= bl.capCents ? atCap(bl.capCents, true) : ""}`,
      "usage-days": days(s, b),
      "usage-mix": `${ui.bar([{ value: b.provider, tone: "s1", label: "Providers" }, { value: b.markup, tone: "s2", label: "Markup" }, { value: b.plan, tone: "s5", label: "Plan" }], "Providers, markup and plan as shares of the bill")}
        <div class="row wrap loose small"><span class="row tight"><i class="swatch s1"></i>Providers ${ui.money(b.provider)}</span><span class="row tight"><i class="swatch s2"></i>Markup ${ui.money(b.markup)}</span><span class="row tight"><i class="swatch s5"></i>Plan ${ui.money(b.plan)}</span>${b.allowance ? `<span class="row tight">${ui.icon("key", 12)}Key pays ${ui.money(b.allowance)}</span>` : ""}</div>`,
      "usage-receipt": receipt(s, b),
      "usage-projects": projectBars(s),
      "usage-fixed": fixed(s, b),
    };
  };

  VC.screen("usage", {
    shell: "app", title: "Usage",
    render: (s) => {
      settle(s);
      const part = live(s);
      const region = (key, cls = "") => `<div class="${cls}" data-tick="${key}">${part[key]}</div>`;
      const bl = s.billing;
      const auto = bl.autoTopUp;
      return `<div class="page">
        <div class="split">
          <section class="card stack loose" aria-label="Spend this month">
            <div class="row between top wrap"><div class="stack tight"><span class="small quiet">${esc(bl.month)}</span><span class="huge" data-tick="spend">${ui.money(bl.spentCents)}</span></div>
              <button type="button" class="btn" data-act="open-cap" aria-label="Change the cap, now ${usd(bl.capCents)}">${ui.icon("gear")}<span>Cap ${usd(bl.capCents)}</span></button></div>
            ${region("usage-cap", "stack loose")}
          </section>
          <section class="card stack" aria-label="Wallet">
            <div class="row between top"><div class="stack tight"><span class="small quiet">Wallet</span><span class="huge" data-tick="balance">${ui.money(bl.balanceCents)}</span></div>
              ${ui.btn("Top up", "open-top-up", { kind: "primary", icon: "plus" })}</div>
            <label class="row"><input type="checkbox" class="switch" data-model="billing.autoTopUp.on"${auto.on ? " checked" : ""}><span class="grow">Automatic</span>${auto.on ? `<span class="num small quiet">+${usd(auto.amountCents)} under ${usd(auto.belowCents)}</span>` : ""}</label>
            <div class="stack tight">${bl.topUps.slice(0, 3).map((t) => `<div class="row small"><span class="num">+${usd(t.cents)}</span><span class="grow quiet clip">${esc(t.how)}</span><span class="num quiet">${ui.ago(t.minutesAgo)}</span></div>`).join("")}</div>
          </section>
        </div>
        <section class="card" aria-label="Spend per day" data-tick="usage-days">${part["usage-days"]}</section>
        <div class="split">
          <section class="card flush" aria-label="${esc(bl.month)} receipt">
            <div class="stack" style="padding:1rem">
              <div class="row between wrap"><h2>${esc(bl.month)}</h2>${ui.seg("ui.usageBy", [["category", "Category"], ["project", "Project"]], { label: "Group the receipt by" })}</div>
              ${region("usage-mix", "stack")}
            </div>
            ${region("usage-receipt")}
            <div style="padding:1rem;border-top:1px solid var(--border)">${keyRow(s)}</div>
          </section>
          <div class="stack" style="gap:1rem">
            <section class="card" aria-label="Spend by project" data-tick="usage-projects">${part["usage-projects"]}</section>
            <section class="card" aria-label="Fixed fees" data-tick="usage-fixed">${part["usage-fixed"]}</section>
            <section class="card flush" aria-label="Invoices">${invoices(s)}</section>
          </div>
        </div>
      </div>`;
    },
  });

  /* Registered after boot.js adds its own ticker, so each second this one sees the cents that one just metered and the whole page moves together. */
  let painted = null;
  queueMicrotask(() => VC.tick((s) => {
    if (settle(s)) {
      VC.setText("spend", ui.money(s.billing.spentCents));
      VC.setText("balance", ui.money(s.billing.balanceCents));
    }
    const gross = s.billing.spentCents + s.billing.keyCreditCents;
    if (VC.current() !== "usage" || painted === gross) return;
    painted = gross;
    Object.entries(live(s)).forEach(([key, html]) => VC.setText(key, html));
  }));

  VC.on("open-cap", () => { const s = VC.state; s.ui.capDraft = s.billing.capCents; s.ui.dialog = "cap"; });
  VC.on("nudge-cap", (el) => { VC.state.ui.capDraft = Math.max(1000, VC.state.ui.capDraft + Number(el.dataset.by)); });
  VC.on("save-cap", () => {
    const s = VC.state;
    const cap = s.ui.capDraft;
    s.billing.capCents = cap;
    s.ui.dialog = null;
    VC.toast(cap <= s.billing.spentCents ? `Cap set to ${usd(cap)}. Builds are paused` : `Cap set to ${usd(cap)}`);
  });
  VC.dialog("cap", {
    title: "Monthly cap",
    render: (s) => {
      const cap = s.ui.capDraft;
      return `<div class="stack loose">
        <div class="row between wrap"><div class="row">${ui.btn("", "nudge-cap", { kind: "icon", icon: "back", label: "Lower by $10", disabled: cap <= 1000, data: { by: -1000 } })}<span class="huge">${ui.money(cap)}</span>${ui.btn("", "nudge-cap", { kind: "icon", icon: "arrow", label: "Raise by $10", data: { by: 1000 } })}</div>
          ${ui.seg("ui.capDraft", [[5000, "$50"], [10000, "$100"], [25000, "$250"], [50000, "$500"]], { label: "Common caps" })}</div>
        ${capMeter(s.billing.spentCents, cap)}
        ${atCap(cap, cap <= s.billing.spentCents)}
        <div class="row between"><span class="small quiet">${esc(s.org.name)}</span>${ui.btn("Set cap", "save-cap", { kind: "primary" })}</div>
      </div>`;
    },
  });

  VC.on("open-top-up", () => { const s = VC.state; s.ui.topUp = { amount: "25", note: null }; s.ui.dialog = "top-up"; });
  VC.on("pick-top-up", (el) => { VC.state.ui.topUp = { amount: el.dataset.dollars, note: null }; });
  VC.on("top-up", () => {
    const s = VC.state;
    const amount = cents(s.ui.topUp.amount);
    s.ui.topUp.note = amount < 1000 ? "Top up from $10.00" : null;
    if (s.ui.topUp.note) return;
    s.billing.balanceCents += amount;
    s.billing.topUps.unshift({ minutesAgo: 0, cents: amount, how: "Card ending 4242" });
    s.ui.dialog = null;
    VC.toast(`Added ${usd(amount)} to the wallet`);
  });
  VC.dialog("top-up", {
    title: "Top up",
    render: (s) => {
      const t = s.ui.topUp;
      const auto = s.billing.autoTopUp;
      return `<form class="stack" data-submit="top-up">
        <div class="usage-picks">${[10, 25, 50, 100].map((d) => `<button type="button" class="card pick" data-act="pick-top-up" data-dollars="${d}" aria-pressed="${cents(t.amount) === d * 100}">$${d}</button>`).join("")}</div>
        <div class="stack tight"><label class="row"><span class="sr">Amount in dollars</span><span class="quiet">$</span><input class="input num" id="usage-top-up" inputmode="decimal" data-model="ui.topUp.amount" value="${esc(t.amount)}"${t.note ? ' aria-invalid="true"' : ""}></label>
          ${t.note ? `<span class="small tone-fail" role="alert">${esc(t.note)}</span>` : ""}</div>
        <div class="well stack"><label class="row"><input type="checkbox" class="switch" data-model="billing.autoTopUp.on"${auto.on ? " checked" : ""}><span>Automatic</span></label>
          ${auto.on ? `<div class="row wrap"><span class="small quiet">Add</span>${ui.seg("billing.autoTopUp.amountCents", [[1000, "$10"], [2500, "$25"], [5000, "$50"], [10000, "$100"]], { label: "Automatic top-up amount" })}<span class="small quiet">under</span>${ui.seg("billing.autoTopUp.belowCents", [[500, "$5"], [1000, "$10"], [2500, "$25"]], { label: "Balance that starts a top-up" })}</div>` : ""}</div>
        <div class="row between"><span class="small quiet">Card ending 4242</span>${ui.btn("Add to wallet", "top-up", { kind: "primary", icon: "plus" })}</div>
      </form>`;
    },
  });

  VC.on("redeem-key", () => {
    const s = VC.state;
    const code = s.ui.keyDraft.trim().toUpperCase();
    if (!code) return;
    const key = s.keys.find((k) => k.code === code);
    const first = !s.billing.redeemed.includes(code);
    s.ui.keyNote = !key ? `No key ${code}` : key.state === "revoked" ? `${code} was revoked` : key.expires < new Date().toISOString().slice(0, 10) ? `${code} ended on ${key.expires}` : first && key.uses >= key.limit ? `${code} has no uses left` : null;
    if (s.ui.keyNote) return;
    if (first) { key.uses += 1; s.billing.redeemed.push(code); }
    s.billing.key = { code: key.code, kind: key.kind, percent: key.percent || 0, capCents: key.capCents, label: key.label };
    s.ui.keyDraft = "";
    settle(s);
    VC.toast(key.kind === "unlimited" ? `${code}: no plan fee, no markup, ${usd(key.capCents)} a month` : `${code}: ${key.percent}% off the plan fee and the markup`);
  });
  VC.on("remove-key", () => {
    const s = VC.state;
    const code = s.billing.key.code;
    s.billing.key = null;
    settle(s);
    VC.toast(`Removed ${code}`);
  });
})();
