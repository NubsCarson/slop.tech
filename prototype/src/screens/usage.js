(() => {
  const { ui, esc } = VC;
  const usd = ui.usd;
  VC.css(`
.usage-cap { position: relative; padding-bottom: 1.75rem; }
.usage-cap .meter { height: 1rem; }
.usage-cap .usage-mark { position: absolute; top: 0; height: 1.375rem; border-right: 2px solid var(--input); transform: translateX(-100%); padding: 1.5rem 0.25rem 0 0; white-space: nowrap; line-height: 1; }
.usage-cap .usage-mark.hit { border-color: var(--warn); color: var(--warn); }
.usage-steps .step { flex: 1 1 0; min-width: 0; }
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
.usage-qty { display: none; }
@media (max-width: 40rem) {
  .usage-receipt { min-width: 0; }
  .usage-receipt td, .usage-receipt th { padding-inline: 0.5rem; }
  .usage-receipt td:nth-child(2), .usage-receipt th:nth-child(2) { display: none; }
  .usage-receipt th s, .usage-qty { display: block; }
}
.usage-picks { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 0.5rem; }
.usage-picks .card.pick { text-align: center; padding: 0.75rem 0.25rem; font: 500 1.125rem/1.2 var(--mono); }
.usage-bars { display: grid; grid-template-columns: auto minmax(3rem, 1fr) auto auto; gap: 0.625rem 0.75rem; align-items: center; }
.usage-bars > [data-tick] { display: contents; }
`);

  VC_SEED.billing.keyOff = { provider: 0, markup: 0 };
  Object.assign(VC_SEED.ui, { capDraft: VC_SEED.billing.capCents, topUp: { amount: "25", note: null }, keyNote: null });

  const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  const PROJECT_CAP = 5000;
  const CAPS = { org: { step: 1000, picks: [5000, 10000, 25000, 50000] }, project: { step: 500, picks: [1000, 2000, 5000, 10000] } };
  const PAUSED = "paused at the cap";
  const cents = (text) => Math.round(parseFloat(String(text).replace(/[$,\s]/g, "")) * 100) || 0;
  const total = (list) => list.reduce((n, x) => n + x, 0);
  const tone = (ratio) => (ratio >= 1 ? "fail" : ratio >= 0.8 ? "warn" : "");
  const capOf = (p) => p.capCents ?? PROJECT_CAP;
  const chatOf = (s, id) => (id === s.sample ? s : s.chats[id] || { threads: [], activity: [] });
  /* What the month's usage metered at list price plus the full markup: what was charged and what keys took off. */
  const gross = (b) => b.spentCents + b.keyOff.provider + b.keyOff.markup;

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

  /* A key prices only what is metered after it was redeemed: each second this takes the key's share off the cents the clock just charged, and never touches an earlier charge.
     The cents the clock meters come from the sample project's containers, so they are that project's spend. */
  const settle = (s) => {
    const b = s.billing;
    const k = b.key;
    let delta = 0;
    if (k) {
      k.sinceCents ??= gross(b);
      k.off ??= { provider: 0, markup: 0 };
      const fresh = gross(b) - k.sinceCents;
      const provider = Math.round(fresh / (1 + b.markup));
      const terms = VC.applyKey(k, { plan: 0, provider, markup: fresh - provider });
      const off = { provider: terms.allowance, markup: fresh - provider - terms.markup };
      delta = off.provider + off.markup - k.off.provider - k.off.markup;
      b.keyOff.provider += off.provider - k.off.provider;
      b.keyOff.markup += off.markup - k.off.markup;
      k.off = off;
      b.spentCents -= delta;
      b.balanceCents += delta;
    }
    const sample = s.projects.find((p) => p.id === s.sample);
    if (sample) sample.spentCents += b.spentCents - total([...s.projects, ...s.deleted].map((p) => p.spentCents));
    return delta;
  };

  const bill = (s) => {
    const b = s.billing;
    const rows = b.lines.map((l) => ({ ...l, provider: l.costCents, markup: l.own ? 0 : Math.round(l.costCents * b.markup) }));
    const live = gross(b) - total(rows.map((r) => r.provider + r.markup));
    const liveProvider = Math.round(live / (1 + b.markup));
    rows[0].provider += liveProvider;
    rows[0].markup += live - liveProvider;
    const plan = b.planCents * s.org.seats;
    const included = Math.min(b.planIncludedCents * s.org.seats, b.spentCents);
    return { rows, provider: total(rows.map((r) => r.provider)), markup: total(rows.map((r) => r.markup)), plan, included, total: plan + b.spentCents - included };
  };

  /* At a cap, builds and previews pause and production stays up: the boxes sleep, so the clock stops charging, and what was running waits. Everything held comes back as it was. */
  const hold = (x, to) => { x.capPaused = Object.fromEntries(Object.keys(to).map((key) => [key, x[key]])); Object.assign(x, to); };
  const release = (x) => { Object.assign(x, x.capPaused); delete x.capPaused; };
  const pause = (s, p) => {
    if (p.id === s.sample) s.containers.filter((b) => b.state === "busy" || b.state === "ready").forEach((b) => hold(b, { state: "hibernated", rate: 0, asleepMin: 0 }));
    chatOf(s, p.id).activity.filter((x) => x.state === "run").forEach((x) => hold(x, { state: "wait", detail: PAUSED }));
    hold(p, { running: 0 });
    hold(p.spine, { chat: ["wait", PAUSED] });
  };
  const resume = (s, p) => {
    const c = chatOf(s, p.id);
    const ended = c.threads.filter((t) => t.state === "done").map((t) => t.id);
    if (p.id === s.sample) s.containers.filter((b) => b.capPaused).forEach((b) => (ended.includes(b.thread) ? delete b.capPaused : release(b)));
    c.activity.filter((x) => x.capPaused).forEach(release);
    release(p);
    p.running = c.threads.filter((t) => t.state === "working").length;
    if (p.spine.chat[1] === PAUSED) release(p.spine);
    else delete p.spine.capPaused;
  };
  /* A project at its own cap asks once to have it raised, where approvals already wait. */
  const ask = (s, p, own) => {
    if (own === !!p.capAsked) return;
    p.capAsked = own;
    const open = s.inbox.filter((i) => !i.done && i.kind === "spend" && i.project === p.id);
    const next = Math.ceil((p.spentCents * 1.5) / 500) * 500;
    if (own && !open.length) {
      s.inbox.unshift({ id: `cap-${p.id}-${s.inbox.length}`, project: p.id, thread: null, kind: "spend", capCents: next, title: `Raise the ${p.name} cap to ${usd(next)}`, detail: `${usd(p.spentCents)} of ${usd(capOf(p))} spent. Builds are paused`, stepUp: true, done: false, minutesAgo: 0 });
      p.waiting += 1;
    }
    if (!own) open.filter((i) => i.id.startsWith("cap-")).forEach((i) => { i.done = true; p.waiting = Math.max(0, p.waiting - 1); });
  };
  const reckon = (s) => {
    const everyone = s.billing.spentCents >= s.billing.capCents;
    let moved = null;
    s.projects.forEach((p) => {
      const own = p.spentCents >= capOf(p);
      if ((everyone || own) !== !!p.capPaused) {
        (p.capPaused ? resume : pause)(s, p);
        moved = p.capPaused ? "paused" : "resumed";
      }
      ask(s, p, own);
    });
    return moved;
  };

  const capMeter = (spent, cap) => {
    const ratio = spent / cap;
    return `<div class="usage-cap" role="img" aria-label="${usd(spent)} of the ${usd(cap)} cap, with alerts at 50, 80 and 100 percent">
      ${ui.meter(spent, cap, tone(ratio), "Spend against the cap")}
      ${[0.5, 0.8, 1].map((m) => `<span class="usage-mark num tiny${ratio >= m ? " hit" : " quiet"}" style="left:${m * 100}%">${usd(cap * m)}</span>`).join("")}
    </div>`;
  };

  const capSteps = (cap, pausedNow) => `<div class="steps usage-steps" role="img" aria-label="At the cap builds pause, production stays up until the wallet is empty and for 72 hours after">
      <div class="step wait">${ui.icon("pause")}<strong>Builds pause</strong><span class="small ${pausedNow ? "tone-warn" : "quiet"}">${pausedNow ? "now" : `at ${usd(cap)}`}</span></div>
      <div class="step ok">${ui.icon("globe")}<strong>Production stays up</strong><span class="small quiet">until the wallet is empty</span></div>
      <div class="step fail">${ui.icon("stop")}<strong>Production stops</strong><span class="small quiet">72 hours later</span></div>
    </div>`;

  const days = (s) => {
    const b = s.billing;
    const values = [...b.daily.slice(0, -1), b.spentCents - total(b.daily.slice(-b.day, -1))];
    const last = values.length - 1;
    const at = (back) => { const x = new Date(new Date().getFullYear(), MONTHS.indexOf(b.month), b.day - back); return `${x.getDate()} ${MONTHS[x.getMonth()].slice(0, 3)}`; };
    const peak = Math.max(...values, 1);
    const unit = 10 ** Math.floor(Math.log10(peak));
    const top = [1, 2, 5, 10].map((m) => m * unit).find((x) => x >= peak);
    return `<div class="usage-days" role="img" aria-label="Spend per day for the last ${values.length} days. Today ${usd(values[last])}, highest ${usd(peak)}">
      <div class="usage-axis num tiny quiet"><span>${usd(top)}</span><span>${usd(top / 2)}</span><span>$0</span></div>
      <div class="usage-plot">${values.map((v, i) => `<i class="${i === last ? "today" : last - i < b.day ? "month" : ""}" style="height:${((v / top) * 100).toFixed(1)}%" title="${at(last - i)} ${usd(v)}"></i>`).join("")}</div>
      <span></span><div class="row between tiny quiet"><span class="num">${at(last)}</span><span class="num tone-brand">Today ${usd(values[last])}</span></div>
    </div>`;
  };

  const mix = (s, b) => {
    const off = s.billing.keyOff;
    const parts = [["s1", "Providers", b.provider - off.provider], ["s2", "Markup", b.markup - off.markup]];
    const keyPays = off.provider + off.markup;
    return `${ui.bar([...parts.map(([swatch, label, value]) => ({ tone: swatch, label, value })), { tone: "none", label: "Key pays", value: keyPays }], "Provider price and markup in this month's usage")}
      <div class="row wrap loose small">${parts.map(([swatch, label, value]) => `<span class="row tight"><i class="swatch ${swatch}"></i>${label} ${ui.money(value)}</span>`).join("")}${keyPays ? `<span class="row tight">${ui.icon("key", 12)}Key pays ${ui.money(keyPays)}</span>` : ""}</div>`;
  };

  const receipt = (s, b) => {
    const bl = s.billing;
    const k = bl.key;
    const off = bl.keyOff;
    const rate = (f) => `${Math.round(bl.markup * f * 100)}%`;
    const keyRate = k ? 1 - VC.applyKey(k, { plan: 0, provider: 0, markup: 0 }).off : 1;
    const seats = (each) => `${s.org.seats} × ${usd(each)}`;
    const line = (name, qty, provider, markup, sum, cls = "") => `<tr class="${cls}"><td>${name}${qty ? `<div class="small quiet num usage-qty">${qty}</div>` : ""}</td><td class="num small">${qty}</td><td class="r">${provider}</td><td class="r">${markup}</td><td class="r">${sum}</td></tr>`;
    return `<div class="scroll-x"><table class="table usage-receipt">
      <thead><tr><th aria-label="Category"></th><th>Quantity</th><th class="r">Provider</th><th class="r">Markup ${keyRate < 1 ? `<s>${rate(1)}</s> ` : ""}${rate(keyRate)}</th><th class="r">Total</th></tr></thead>
      <tbody>${b.rows.map((r) => line(`<div class="row" title="${esc(r.what)}">${ui.icon(r.icon)}<strong>${esc(r.cat)}</strong></div>`, esc(r.qty), r.own ? `<span class="quiet small">yours</span>` : ui.money(r.provider), ui.money(r.markup), ui.money(r.provider + r.markup))).join("")}
        ${line("Usage", "", ui.money(b.provider), ui.money(b.markup), ui.money(b.provider + b.markup), "sum")}
        ${k || off.provider + off.markup ? line(`<div class="row">${ui.icon("key")}<span>${k ? `<code>${esc(k.code)}</code>` : "Deal key"}</span></div>`, k && k.kind === "unlimited" ? `<div class="row">${ui.meter(k.off.provider, k.capCents, "ok", "Allowance used this month")}<span>of ${usd(k.capCents)}</span></div>` : "", ui.money(-off.provider), ui.money(-off.markup), ui.money(-off.provider - off.markup)) : ""}
        ${line(`${esc(s.org.plan)} plan`, seats(bl.planCents), "", "", ui.money(b.plan))}
        ${b.included ? line("Included usage", seats(bl.planIncludedCents), "", "", ui.money(-b.included)) : ""}
        ${line("Total", "", "", "", ui.money(b.total), "sum grand")}
      </tbody></table></div>`;
  };

  const keyRow = (s) => {
    const b = s.billing;
    const k = b.key;
    if (!k) {
      return `<form class="stack tight" data-submit="redeem-key"><div class="row">${ui.icon("key")}<label class="sr" for="usage-key">Deal key</label>
        <input class="input mono" id="usage-key" data-model="ui.keyDraft" value="${esc(s.ui.keyDraft)}" placeholder="Deal key" autocomplete="off" spellcheck="false">
        <button type="submit" class="btn">Redeem</button></div>
        ${s.ui.keyNote ? `<span class="small tone-fail" role="alert">${esc(s.ui.keyNote)}</span>` : ""}</form>`;
    }
    const plan = b.planCents * s.org.seats;
    return `<div class="row wrap">${ui.icon("key")}<span class="grow">${esc(k.label)}</span>
      <span class="small nowrap">${MONTHS[(MONTHS.indexOf(b.month) + 1) % 12]} plan <s class="quiet">${ui.money(plan)}</s> ${ui.money(VC.applyKey(k, { plan, provider: 0, markup: 0 }).plan)}</span>
      ${ui.btn("Remove", "remove-key", { size: "sm" })}</div>`;
  };

  const projectLive = (p) => `${ui.meter(p.spentCents, capOf(p), tone(p.spentCents / capOf(p)), `${p.name} spend against its cap`)}${ui.money(p.spentCents)}`;
  const projects = (s) => `<div class="usage-bars">${s.projects.map((p) => `<span class="row tight">${p.capPaused ? ui.dot("wait", "builds paused") : ""}<button type="button" class="plain link clip" data-act="open-project" data-id="${p.id}">${esc(p.name)}</button></span>
      <span data-tick="usage-project-${p.id}">${projectLive(p)}</span>
      ${ui.btn(`Cap ${usd(capOf(p))}`, "open-cap", { size: "sm", label: `Change the ${p.name} cap, now ${usd(capOf(p))}`, data: { id: p.id } })}`).join("")}</div>`;

  const fixed = (s) => {
    const rows = s.billing.fixed.filter((f) => f.cents > 0);
    if (!rows.length) return "";
    return `<section class="card stack" aria-label="Fixed fees"><div class="row between"><span class="small quiet">Fixed each month</span>${rows.length > 1 ? ui.money(total(rows.map((f) => f.cents))) : ""}</div>
      ${rows.map((f) => `<div class="row between"><span class="grow">${esc(f.what)}</span>${ui.money(f.cents)}</div>`).join("")}</section>`;
  };

  const invoices = (s) => {
    const peak = Math.max(...s.billing.invoices.map((i) => i[1]), 1);
    return `<div class="list">${s.billing.invoices.map(([month, c, state]) => `<button type="button" data-act="toast" data-text="${esc(month)} invoice sent to ${esc(s.me.email)}" aria-label="${esc(month)} invoice, ${usd(c)}, ${esc(state)}">
      ${ui.icon("receipt")}<span style="flex:0 0 5.5rem">${esc(month)}</span><span class="grow">${ui.meter(c, peak, "", `${month} total`)}</span>${ui.money(c)}${ui.dot(state === "paid" ? "ok" : "wait", state)}</button>`).join("")}</div>`;
  };

  const live = (s) => {
    const b = bill(s);
    const bl = s.billing;
    return {
      "usage-cap": `${capMeter(bl.spentCents, bl.capCents)}${bl.spentCents >= bl.capCents ? capSteps(bl.capCents, true) : ""}`,
      "usage-days": days(s),
      "usage-mix": mix(s, b),
      "usage-receipt": receipt(s, b),
      ...Object.fromEntries(s.projects.map((p) => [`usage-project-${p.id}`, projectLive(p)])),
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
              ${ui.btn(`Cap ${usd(bl.capCents)}`, "open-cap", { icon: "gear", label: `Change the cap, now ${usd(bl.capCents)}` })}</div>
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
            <div class="stack" style="padding:1rem"><h2>${esc(bl.month)}</h2>${region("usage-mix", "stack")}</div>
            ${region("usage-receipt")}
            <div style="padding:1rem;border-top:1px solid var(--border)">${keyRow(s)}</div>
          </section>
          <div class="stack" style="gap:1rem">
            <section class="card" aria-label="Spend by project against each cap">${projects(s)}</section>
            ${fixed(s)}
            <section class="card flush" aria-label="Invoices">${invoices(s)}</section>
          </div>
        </div>
      </div>`;
    },
  });

  let painted = null;
  VC.tick((s) => {
    const b = s.billing;
    if (settle(s)) {
      VC.setText("spend", ui.money(b.spentCents));
      VC.setText("balance", ui.money(b.balanceCents));
    }
    const moved = reckon(s);
    if (moved) {
      VC.toast(moved === "paused" ? "Cap reached. Builds paused" : "Builds resumed");
      VC.render();
    }
    if (VC.current() !== "usage" || painted === gross(b)) return;
    painted = gross(b);
    Object.entries(live(s)).forEach(([key, html]) => VC.setText(key, html));
  });

  /* The cap in the dialog: a project's when it was opened from that project's row, the organization's otherwise. */
  const capped = (s) => {
    const p = s.projects.find((x) => x.id === s.ui.dialogArg);
    return p
      ? { ...CAPS.project, name: p.name, spent: p.spentCents, cap: capOf(p), set: (c) => { p.capCents = c; }, says: `${p.name} cap` }
      : { ...CAPS.org, name: s.org.name, spent: s.billing.spentCents, cap: s.billing.capCents, set: (c) => { s.billing.capCents = c; }, says: "Cap" };
  };
  VC.on("open-cap", (el) => {
    const s = VC.state;
    s.ui.dialogArg = el.dataset.id || null;
    s.ui.capDraft = capped(s).cap;
    s.ui.dialog = "cap";
  });
  VC.on("nudge-cap", (el) => { const s = VC.state; const { step } = capped(s); s.ui.capDraft = Math.max(step, s.ui.capDraft + Number(el.dataset.dir) * step); });
  VC.on("save-cap", () => {
    const s = VC.state;
    const of = capped(s);
    of.set(s.ui.capDraft);
    s.ui.dialog = null;
    const moved = reckon(s);
    VC.toast(`${of.says} set to ${usd(s.ui.capDraft)}${moved ? `. Builds ${moved}` : ""}`);
  });
  VC.dialog("cap", {
    title: "Monthly cap",
    render: (s) => {
      const cap = s.ui.capDraft;
      const of = capped(s);
      return `<div class="stack loose">
        <div class="row between wrap">${ui.stepper("nudge-cap", `<span class="huge">${ui.money(cap)}</span>`, "the cap", { downDisabled: cap <= of.step })}
          ${ui.seg("ui.capDraft", of.picks.map((c) => [c, usd(c, 0)]), { label: "Common caps" })}</div>
        ${capMeter(of.spent, cap)}
        ${capSteps(cap, cap <= of.spent)}
        <div class="row between"><span class="small quiet clip">${esc(of.name)}</span>${ui.btn("Set cap", "save-cap", { kind: "primary" })}</div>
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
      return `<form class="stack" data-submit="top-up">
        <div class="usage-picks">${[10, 25, 50, 100].map((d) => `<button type="button" class="card pick" data-act="pick-top-up" data-dollars="${d}" aria-pressed="${cents(t.amount) === d * 100}">$${d}</button>`).join("")}</div>
        <div class="stack tight"><label class="row"><span class="sr">Amount in dollars</span><span class="quiet">$</span><input class="input num" id="usage-top-up" inputmode="decimal" data-model="ui.topUp.amount" value="${esc(t.amount)}"${t.note ? ' aria-invalid="true"' : ""}></label>
          ${t.note ? `<span class="small tone-fail" role="alert">${esc(t.note)}</span>` : ""}</div>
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
    VC.toast(key.kind === "unlimited" ? `${code}: no plan fee, no markup, ${usd(key.capCents)} a month` : `${code}: ${key.percent}% off the plan fee and the markup`);
  });
  VC.on("remove-key", () => {
    const s = VC.state;
    VC.toast(`Removed ${s.billing.key.code}`);
    s.billing.key = null;
  });
})();
