(() => {
  const { ui, esc } = VC;
  const usd = ui.usd;
  VC.css(`
.usage-top { display: grid; gap: 1rem; grid-template-columns: minmax(0, 1.6fr) minmax(0, 1fr); align-items: stretch; }
.usage-two { display: grid; gap: 1rem; grid-template-columns: minmax(0, 1.6fr) minmax(0, 1fr); align-items: start; }
.usage-cap { position: relative; flex: 1 1 auto; min-width: 0; }
.usage-cap .meter { height: 0.625rem; }
.usage-cap > b { position: absolute; top: -0.1875rem; bottom: -0.1875rem; width: 1.5px; background: var(--input); }
.usage-days { display: flex; align-items: flex-end; gap: 2px; height: 4rem; }
.usage-days > i { flex: 1 1 0; min-width: 0; min-height: 1px; border-radius: 2px 2px 0 0; background: var(--border); }
.usage-days > i.month { background: var(--input); }
.usage-days > i.today { background: var(--brand); }
.usage-receipt td, .usage-receipt th { white-space: nowrap; }
.usage-receipt td:first-child { white-space: normal; }
.usage-receipt tr.grand td { font-size: 1rem; }
.usage-line { display: block; }
.usage-sub { display: flex; font-size: 0.75rem; color: var(--muted-foreground); }
.usage-own-sub { display: none; }
.usage-line:hover { text-decoration: underline; }
.usage-receipt .meter { width: 6rem; }
.usage-month .menu-wrap > button { font: 600 1rem/1.35 var(--sans); display: inline-flex; align-items: center; gap: 0.25rem; }
.usage-foot { padding: 0.75rem 1rem 1rem; border-top: 1px solid var(--border); }
.usage-projects > button { display: grid; grid-template-columns: minmax(0, 1fr) 5rem auto; align-items: center; gap: 0.75rem; }
.usage-projects > div { display: grid; grid-template-columns: minmax(0, 1fr) 5rem auto; align-items: center; gap: 0.75rem; }
.usage-picks { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 0.5rem; }
.usage-picks .card.pick { text-align: center; padding: 0.625rem 0.25rem; font: 500 1rem/1.2 var(--mono); }
.usage-amount { width: 7rem; }
@media (max-width: 60rem) {
  .usage-top, .usage-two { grid-template-columns: minmax(0, 1fr); }
  .usage-two > .usage-projects { order: -1; }
}
@media (max-width: 767px) {
  .usage-receipt td, .usage-receipt th { padding-inline: 0.375rem; }
  .usage-receipt td:last-child, .usage-receipt th:last-child { padding-right: 1rem; }
  .usage-receipt .usage-own, .usage-receipt .usage-sub .meter { display: none; }
  .usage-own-sub { display: flex; }
  .usage-receipt td:first-child, .usage-receipt th:first-child { padding-left: 1rem; }
  .usage-receipt .meter { width: 4rem; }
}
`);

  Object.assign(VC_SEED.ui, { capDraft: VC_SEED.billing.capCents / 100, capNote: null, topUp: { amount: "25", note: null }, keyNote: null, usageMonth: null });

  const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  const PROJECT_CAP = 5000;
  const PRESETS = { org: [5000, 10000, 25000, 50000], project: [1000, 2000, 5000, 10000] };
  /* The receipt's lines, each over the bill lines it adds up. */
  const LINES = [
    ["Machines", ["Containers"]],
    ["Apple and Windows builds", ["Mac runners", "Windows runners"]],
    ["Device tests", ["Devices"]],
    ["Checks", ["Checks"]],
    ["Hosting", ["Hosting"]],
    ["Cache", ["Cache"]],
    ["Custom domains", ["Custom domains"]],
    ["Your agent", ["Inference"]],
  ];
  const FEES = { Hosting: (f) => /^App, /.test(f.what), "Custom domains": (f) => /^Custom domain, /.test(f.what) };
  const PAUSED = "paused at the cap";
  const cents = (text) => Math.round(parseFloat(String(text).replace(/[$,\s]/g, "")) * 100) || 0;
  const total = (list) => list.reduce((n, x) => n + x, 0);
  const tone = (ratio) => (ratio >= 1 ? "fail" : ratio >= 0.8 ? "warn" : "");
  const capOf = (p) => p.capCents ?? PROJECT_CAP;
  VC.capOf = capOf;
  const chatOf = (s, id) => VC.records(id);
  const cardName = (s) => (s.billing.card || "").replace(/^Card ending /, "card ");
  /* What the month's usage metered at list price plus the full markup: what was charged and what keys took off. */
  const gross = (b) => b.spentCents + b.keyOff.provider + b.keyOff.markup;

  /* A key prices only what is metered after it was redeemed: each second this takes the key's share off the cents the clock just charged, and never touches an earlier charge.
     What it takes off comes off the project spending most, so the projects still add up to the month. */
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
      const most = s.projects.reduce((a, p) => (!a || p.spentCents > a.spentCents ? p : a), null);
      if (most) most.spentCents -= delta;
    }
    return delta;
  };

  /* At a cap, builds and previews pause and production stays up: nothing new starts, each working thread waits, and the boxes sleep, so the clock stops charging.
     A check or app build that is running finishes its current step first, for at most ten minutes, then waits too and its box sleeps. Everything held comes back as it was. */
  const FINISH_SECS = 600;
  const SLEEP = { state: "hibernated", rate: 0, asleepMin: 0 };
  const hold = (x, to) => { x.capPaused = Object.fromEntries(Object.keys(to).map((key) => [key, x[key]])); Object.assign(x, to); };
  const release = (x) => { Object.assign(x, x.capPaused); delete x.capPaused; };
  const awake = (b) => b.state === "busy" || b.state === "ready";
  const workOf = (c, x) => c.runs.find((r) => r.id === x.run) || c.builds.find((b) => b.id === x.build);
  const pause = (s, p) => {
    const c = chatOf(s, p.id);
    c.activity.filter((x) => x.state === "run").forEach((x) => {
      const work = workOf(c, x);
      if (work && work.state === "run") { work.capStop = work.phases ? work.phase : work.stages.findIndex((st) => st[1] === "run"); x.finishing = 0; }
      else hold(x, { state: "wait", detail: PAUSED });
    });
    const finishingOn = c.activity.filter((x) => x.finishing != null).map((x) => x.where);
    c.containers.filter((b) => awake(b) && !finishingOn.includes(b.id)).forEach((b) => hold(b, SLEEP));
    c.threads.filter((t) => t.state === "working").forEach((t) => hold(t, { state: "waiting" }));
    hold(p, { running: 0 });
    hold(p.spine, { chat: ["wait", PAUSED] });
  };
  const drain = (s, p) => {
    const c = chatOf(s, p.id);
    c.activity.filter((x) => x.finishing != null).forEach((x) => {
      x.finishing += 1;
      VC.setText(`finish-${x.id}`, ui.meter(x.finishing, FINISH_SECS, "", "Ten minutes to finish the step"));
      const work = workOf(c, x);
      const over = x.finishing >= FINISH_SECS;
      if (work && work.state === "run" && !work.held && !over) return;
      if (work && work.state === "run" && !work.held) {
        const at = work.phases ? -1 : work.stages.findIndex((st) => st[1] === "run");
        if (at >= 0) { work.stages[at][1] = "wait"; work.heldAt = at; }
        work.held = true;
      }
      delete x.finishing;
      if (x.state === "run") hold(x, { state: "wait", detail: PAUSED });
      const box = c.containers.find((b) => b.id === x.where && awake(b));
      if (box && !c.activity.some((o) => o.finishing != null && o.where === box.id)) hold(box, SLEEP);
      VC.render();
    });
  };
  const resume = (s, p) => {
    const c = chatOf(s, p.id);
    const ended = c.threads.filter((t) => t.state === "done").map((t) => t.id);
    c.containers.filter((b) => b.capPaused).forEach((b) => (ended.includes(b.thread) ? delete b.capPaused : release(b)));
    [...c.runs, ...c.builds].filter((w) => w.held || w.capStop != null).forEach((w) => {
      if (w.heldAt != null) w.stages[w.heldAt][1] = "run";
      ["held", "heldAt", "capStop"].forEach((key) => delete w[key]);
    });
    c.activity.forEach((x) => { delete x.finishing; if (x.capPaused) release(x); });
    c.threads.filter((t) => t.capPaused).forEach((t) => (t.state === "waiting" ? release(t) : delete t.capPaused));
    release(p);
    p.running = c.threads.filter((t) => t.state === "working").length;
    if (p.spine.chat[1] === PAUSED) release(p.spine);
    else delete p.spine.capPaused;
  };
  /* What stops a paused project, and its one action: a card when the trial ran out, a top-up when the wallet is empty, else the cap that was reached. */
  const raiseTo = (spent) => Math.ceil((spent * 1.5) / 500) * 500;
  VC.limit = (s, p) => {
    const b = s.billing;
    if (b.trial && b.spentCents >= b.capCents) return { spent: b.spentCents, cap: b.capCents, label: "Add a card", act: "open-dialog", data: { name: "add-card" } };
    if (VC.wallet(s).balance <= 0) return { spent: b.spentCents, cap: b.capCents, label: "Top up", act: "open-top-up", data: {} };
    if (b.spentCents >= b.capCents) return { spent: b.spentCents, cap: b.capCents, label: `Raise to ${ui.dollars(raiseTo(b.spentCents))}`, act: "raise-cap", data: { cents: raiseTo(b.spentCents) } };
    return { spent: p.spentCents, cap: capOf(p), label: `Raise to ${ui.dollars(raiseTo(p.spentCents))}`, act: "raise-cap", data: { id: p.id, cents: raiseTo(p.spentCents) } };
  };
  VC.on("raise-cap", (el) => {
    Object.assign(VC.state.ui, { capFor: el.dataset.id || null, capDraft: Number(el.dataset.cents) / 100, capNote: null });
    VC.act("save-cap", {});
  });
  /* A project at its own cap asks once to have it raised, where every ask waits. */
  const ask = (s, p, own) => {
    if (own === !!p.capAsked) return;
    p.capAsked = own;
    const open = s.inbox.filter((i) => !i.done && i.kind === "spend" && i.project === p.id);
    const next = raiseTo(p.spentCents);
    if (own && !open.length) {
      s.inbox.unshift({ id: `cap-${p.id}-${s.inbox.length}`, project: p.id, thread: null, kind: "spend", approve: "spend", capCents: next, cents: next - capOf(p), title: `${p.name} paused at the cap`, detail: `${usd(p.spentCents)} of ${ui.dollars(capOf(p))}`, done: false, minutesAgo: 0 });
      p.waiting += 1;
    }
    if (!own) open.filter((i) => i.id.startsWith("cap-")).forEach((i) => { i.done = true; p.waiting = Math.max(0, p.waiting - 1); });
  };
  const reckon = (s) => {
    const everyone = s.billing.spentCents >= s.billing.capCents || (!s.billing.trial && VC.wallet(s).balance <= 0);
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

  const capBar = (spent, cap) => `<div class="row" role="img" aria-label="${usd(spent)} of the ${ui.dollars(cap)} cap, with alerts at 50 and 80 percent">
      <div class="usage-cap">${ui.meter(spent, cap, tone(spent / cap), "Spend against the cap")}<b style="left:50%"></b><b style="left:80%"></b></div>
      <span class="num small quiet">${ui.dollars(cap)}</span></div>`;

  const capSteps = (cap, now) => `<div class="steps" role="img" aria-label="At the cap builds pause; production stays up until the wallet is empty, and stops 72 hours after">
      <div class="step wait"><strong>Builds pause</strong><span class="small quiet">${now ? "now" : `at ${ui.dollars(cap)}`}</span></div>
      <div class="step ok"><strong>Production stays up</strong><span class="small quiet">while the wallet pays</span></div>
      <div class="step fail"><strong>Production stops</strong><span class="small quiet">72 hours after it is empty</span></div>
    </div>`;

  const days = (s) => {
    const b = s.billing;
    const values = [...b.daily.slice(0, -1), b.spentCents - total(b.daily.slice(-b.day, -1))];
    const last = values.length - 1;
    const peak = Math.max(...values, 1);
    return `<div class="stack tight"><div class="usage-days" role="img" aria-label="Spend each day for ${values.length} days, today ${usd(values[last])}">${values.map((v, i) => `<i class="${i === last ? "today" : last - i < b.day ? "month" : ""}" style="height:${Math.max(2, (v / peak) * 100).toFixed(1)}%"></i>`).join("")}</div>
      <span class="row end small"><span class="tone-brand">Today</span><span class="num">${usd(values[last])}</span></span></div>`;
  };

  /* The receipt's lines: this month's from the bill, a past month's as its invoice. */
  const cacheMeter = (s) => {
    const used = total(s.projects.map((p) => VC.records(p.id).cache.sizeMb || 0));
    const quota = (s.cache && s.cache.capMb) || 20000;
    return `<span class="row tiny quiet usage-sub">${ui.meter(used, quota, tone(used / quota), "Cache used of the quota")}<span class="num nowrap">${(used / 1000).toFixed(1)} of ${quota / 1000} GB</span></span>`;
  };
  const linesOf = (b) => LINES.map(([name, cats]) => {
    const rows = b.rows.filter((r) => cats.includes(r.cat));
    return { name, cats, own: rows.find((r) => r.own), provider: total(rows.map((r) => r.provider)), markup: total(rows.map((r) => r.markup)) };
  }).filter((l) => l.provider + l.markup || (l.own && l.own.qty));

  const receipt = (s, month) => {
    const bl = s.billing;
    const k = bl.key;
    const pct = (f) => `${Math.round(bl.markup * f * 100)}%`;
    const seats = `${s.org.seats} × ${ui.dollars(bl.planCents)}`;
    const tr = (cells, cls = "") => `<tr${cls ? ` class="${cls}"` : ""}>${cells.map((c, i) => `<td${i ? ' class="r"' : ""}>${c}</td>`).join("")}</tr>`;
    const head = `<thead><tr><th>Line</th><th class="r">Provider</th><th class="r">Markup${k ? ` ${pct(1 - VC.applyKey(k, { plan: 0, provider: 0, markup: 0 }).off)}` : ""}</th><th class="r">You pay</th></tr></thead>`;
    if (month !== bl.month) {
      const invoice = bl.invoices.find(([m]) => m === month);
      const paid = invoice ? invoice[1] : 0;
      const n = paid - bl.planCents * s.org.seats >= 0 ? s.org.seats : 1;
      const used = paid - bl.planCents * n + bl.planIncludedCents * n;
      const provider = Math.round(used / (1 + bl.markup));
      return `<div class="scroll-x"><table class="table usage-receipt">${head}<tbody>
        ${tr(["Usage", ui.money(provider), ui.money(used - provider), ui.money(used)])}
        ${tr([`Builder plan<span class="usage-sub">${n} × ${ui.dollars(bl.planCents)}</span>`, "", "", ui.money(bl.planCents * n)])}
        ${tr(["Included usage", "", "", ui.money(-bl.planIncludedCents * n)])}
        ${tr(["Total", "", "", ui.money(paid)], "sum grand")}</tbody></table></div>`;
    }
    const b = VC.bill(s);
    const off = bl.keyOff;
    const next = MONTHS[(MONTHS.indexOf(bl.month) + 1) % 12];
    const plan = k ? VC.applyKey(k, { plan: bl.planCents, provider: 0, markup: 0 }).plan : bl.planCents;
    const lines = linesOf(b).map((l) => {
      const label = `<button type="button" class="plain usage-line" data-act="usage-line" data-line="${esc(l.name)}">${esc(l.name)}</button>${l.name === "Cache" ? cacheMeter(s) : ""}${l.own ? `<span class="usage-sub usage-own-sub">${esc(l.own.qty)}</span>` : ""}`;
      return l.own ? tr([label, `<span class="small usage-own">${esc(l.own.qty)}</span>`, "—", `<span class="money">$0</span>`]) : tr([label, ui.money(l.provider), ui.money(l.markup), ui.money(l.provider + l.markup)]);
    }).join("");
    return `<div class="scroll-x"><table class="table usage-receipt">${head}<tbody>${lines}
      ${tr(["Subtotal", ui.money(b.provider), ui.money(b.markup), ui.money(b.provider + b.markup)], "sum")}
      ${off.provider + off.markup ? tr([k ? esc(k.label) : "Deal key", ui.money(-off.provider), ui.money(-off.markup), ui.money(-off.provider - off.markup)]) : ""}
      ${bl.trial ? "" : tr([`Builder plan<span class="usage-sub">${seats}${plan !== bl.planCents ? ` · ${plan % 100 ? usd(plan) : ui.dollars(plan)} from ${next}` : ""}</span>`, "", "", ui.money(b.plan)])}
      ${b.included ? tr(["Included usage", "", "", ui.money(-b.included)]) : ""}
      ${b.credit ? tr(["Trial credit", "", "", ui.money(-b.credit)]) : ""}
      ${tr(["Total", "", "", ui.money(b.total)], "sum grand")}</tbody></table></div>`;
  };

  const dealRow = (s) => {
    const k = s.billing.key;
    if (k) return `<div class="row wrap small"><span class="grow">${esc(k.label)} · ${k.kind === "unlimited" ? `free usage up to ${ui.dollars(k.capCents)} a month` : `${k.percent}% off the plan and markup`}</span>${ui.btn("Remove", "remove-key", { kind: "ghost", size: "sm" })}</div>`;
    return `<div class="stack tight">${ui.dealKey({ id: "usage-key", model: "ui.keyDraft", act: "redeem-key" })}${s.ui.keyNote && s.ui.dealOpen === "usage-key" ? `<span class="small tone-fail" role="alert">${esc(s.ui.keyNote)}</span>` : ""}</div>`;
  };

  const receiptCard = (s) => {
    const bl = s.billing;
    const at = s.ui.usageMonth || bl.month;
    const months = [bl.month, ...bl.invoices.map(([m]) => m)];
    const pick = months.length > 1 ? ui.menu("usage-month", { kind: "plain", align: "left", label: `${at}, choose the month`, button: `<span>${esc(at)}</span>${ui.icon("down", 14)}`, items: months.map((m) => ({ label: m, act: "usage-month", data: { month: m }, current: m === at })) }) : `<span>${esc(at)}</span>`;
    return `<section class="card flush usage-receipt-card" aria-label="${esc(at)} receipt">
      <h2 class="usage-month" style="padding:1rem 1rem 0.25rem">${pick}</h2>
      <div data-tick="usage-receipt">${receipt(s, at)}</div>
      <div class="usage-foot">${at === bl.month ? dealRow(s) : ui.btn("Email invoice", "toast", { size: "sm", data: { text: `${at} invoice sent to ${s.me.email}` } })}</div>
    </section>`;
  };

  const projects = (s) => {
    const trial = s.billing.trial;
    return s.projects.map((p) => {
      const cap = trial ? s.billing.capCents : capOf(p);
      const inner = `<span class="row clip">${p.capPaused ? ui.dot("wait", PAUSED) : ""}<span class="clip">${esc(p.name)}</span></span>${ui.meter(p.spentCents, cap, tone(p.spentCents / cap), `${p.name} spend against its cap`)}<span class="num small nowrap">${usd(p.spentCents)} <span class="quiet">of ${ui.dollars(cap)}</span></span>`;
      return trial ? `<div>${inner}</div>` : `<button type="button" data-act="open-cap" data-id="${p.id}" aria-label="${esc(p.name)}, ${usd(p.spentCents)} of the ${ui.dollars(cap)} cap, change the cap">${inner}</button>`;
    }).join("");
  };

  const spendCard = (s) => {
    const b = s.billing;
    return `<section class="card stack loose" aria-label="Spend this month">
      <div class="row between top wrap"><div class="stack tight"><span class="small quiet">${esc(b.month)}</span><span class="huge" data-tick="spend">${ui.money(b.spentCents)}</span></div>
        ${ui.btn(`Cap ${ui.dollars(b.capCents)}`, "open-cap", { kind: "primary", label: `Cap ${ui.dollars(b.capCents)}, change it` })}</div>
      <div data-tick="usage-cap">${capBar(b.spentCents, b.capCents)}</div>
      <div data-tick="usage-days">${days(s)}</div>
    </section>`;
  };

  const ledgerName = (r) => (r.refund ? "Refund" : r.month ? `${r.month} usage` : r.cents < 0 ? "Usage" : r.what === "Automatic" ? "Auto top-up" : "Top-up");
  const walletCard = (s) => {
    const bl = s.billing;
    const auto = bl.autoTopUp;
    const w = VC.wallet(s);
    return `<section class="card stack" aria-label="Wallet">
      <div class="row between top"><div class="stack tight"><span class="small quiet">Wallet</span><span class="big${w.balance <= 0 ? " tone-fail" : ""}" data-tick="balance">${ui.money(w.balance)}</span></div>
        ${ui.btn("Top up", "open-top-up")}</div>
      <label class="row"><input type="checkbox" class="switch" id="usage-auto" data-model="billing.autoTopUp.on"${auto.on ? " checked" : ""}><span class="grow">Auto top-up · ${ui.dollars(auto.amountCents)} when under ${ui.dollars(auto.belowCents)}</span></label>
      <div class="stack tight">${w.rows.slice(0, 3).map((r, i) => `<button type="button" class="plain row small" data-act="usage-wallet-row" data-i="${i}">
        <span class="grow clip">${esc(ledgerName(r))}</span><span class="num quiet">${r.live ? "now" : ui.ago(r.minutesAgo)}</span><span class="num nowrap${r.cents < 0 ? "" : " tone-ok"}">${r.cents < 0 ? "−" : "+"}${usd(Math.abs(r.cents))}</span></button>`).join("")}</div>
    </section>`;
  };

  const trialCard = (s) => {
    const bl = s.billing;
    const days = bl.trial.daysLeft;
    return `<section class="card stack loose" aria-label="Trial">
      <div class="row between top wrap"><div class="stack tight"><span class="small quiet">Trial credit</span><span class="huge" data-tick="balance">${ui.money(Math.max(0, bl.capCents - bl.spentCents))}</span></div>
        ${ui.btn("Add a card", "open-dialog", { kind: "primary", data: { name: "add-card" } })}</div>
      <div class="stack">
        <div class="stack tight">${ui.meter(bl.spentCents, bl.capCents, tone(bl.spentCents / bl.capCents), "Trial credit used")}<span class="row between small"><span class="quiet">Used</span><span class="num">${usd(bl.spentCents)} <span class="quiet">of ${ui.dollars(bl.capCents)}</span></span></span></div>
        <div class="stack tight">${ui.meter(30 - days, 30, days <= 3 ? "warn" : "", "Trial days used")}<span class="row between small"><span class="quiet">Days</span><span class="num">${30 - days} <span class="quiet">of 30</span></span></span></div>
      </div>
    </section>`;
  };

  const live = (s) => {
    const bl = s.billing;
    return {
      "usage-cap": capBar(bl.spentCents, bl.capCents),
      "usage-days": days(s),
      "usage-receipt": receipt(s, s.ui.usageMonth || bl.month),
      "usage-projects": projects(s),
    };
  };

  VC.screen("usage", {
    shell: "app", title: "Billing",
    render: (s) => {
      settle(s);
      const bl = s.billing;
      return `<div class="page">
        <div class="usage-top">${bl.trial ? trialCard(s) : `${spendCard(s)}${walletCard(s)}`}</div>
        <div class="usage-two">
          ${receiptCard(s)}
          ${s.projects.length ? `<section class="card flush list usage-projects" aria-label="Projects" data-tick="usage-projects">${projects(s)}</section>` : ""}
        </div>
      </div>`;
    },
  });
  VC.on("usage-month", (el) => { VC.state.ui.usageMonth = el.dataset.month; });

  let painted = null;
  VC.tick((s) => {
    const b = s.billing;
    settle(s);
    const back = walletCheck(s);
    if (back) { VC.toast(back); VC.render(); }
    s.projects.filter((p) => p.capPaused).forEach((p) => drain(s, p));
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
    const p = s.projects.find((x) => x.id === s.ui.capFor);
    return p
      ? { picks: PRESETS.project, name: p.name, spent: p.spentCents, cap: capOf(p), set: (c) => { p.capCents = c; } }
      : { picks: PRESETS.org, name: s.org.name, spent: s.billing.spentCents, cap: s.billing.capCents, set: (c) => { s.billing.capCents = c; } };
  };
  VC.on("open-cap", (el) => {
    const s = VC.state;
    s.ui.capFor = el.dataset.id || null;
    s.ui.capDraft = capped(s).cap / 100;
    s.ui.capNote = null;
    s.ui.dialog = "cap";
  });
  VC.on("save-cap", (el) => {
    const s = VC.state;
    const of = capped(s);
    const cap = cents(s.ui.capDraft);
    s.ui.capNote = cap < 100 ? "A cap is at least $1" : null;
    if (s.ui.capNote) return;
    if (cap > of.cap && VC.ask("spend", "save-cap", el.dataset, { title: `Raise the ${of.name} cap to ${ui.dollars(cap)}`, detail: `${usd(of.spent)} spent`, cents: cap - of.cap })) return;
    of.set(cap);
    s.ui.dialog = null;
    const moved = reckon(s);
    VC.toast(`${of.name} cap ${ui.dollars(cap)}${moved ? `. Builds ${moved}` : ""}`);
  });
  VC.dialog("cap", {
    get title() { return `${capped(VC.state).name} cap`; },
    render: (s) => {
      const of = capped(s);
      const cap = cents(s.ui.capDraft);
      const raising = cap > of.cap;
      const save = raising && VC.needs("spend", cap - of.cap)
        ? ui.passkey("save-cap", {}, `Raise the ${of.name} cap to ${ui.dollars(cap)}`, "", { label: "Save" })
        : `<button type="submit" class="btn primary">Save</button>`;
      return `<form class="stack loose" data-submit="save-cap">
        <div class="row wrap between">${ui.seg("ui.capDraft", of.picks.map((c) => [c / 100, ui.dollars(c)]), { label: "Common caps" })}
          <label class="row tight"><span class="quiet">$</span><span class="sr">Cap in dollars</span><input class="input num usage-amount" type="number" min="1" step="1" id="usage-cap-input" data-model="ui.capDraft" data-model-live value="${esc(s.ui.capDraft)}"${s.ui.capNote ? ' aria-invalid="true"' : ""}></label></div>
        ${s.ui.capNote ? `<span class="small tone-fail" role="alert">${esc(s.ui.capNote)}</span>` : ""}
        ${cap && cap <= of.spent ? capSteps(cap, true) : `<p class="small">At ${ui.dollars(cap)} new builds and previews pause; production stays up</p>`}
        <div class="row end">${ui.btn("Cancel", "close-dialog", { kind: "ghost" })}${save}</div>
      </form>`;
    },
  });

  VC.dialog("add-card", {
    title: "Upgrade to Builder",
    render: (s) => {
      const builder = s.plans.find((x) => x.id === "builder");
      return `<div class="stack loose">
        <div class="row base"><span class="huge">${ui.dollars(builder.price * 100)}</span><span class="small quiet">per builder, a month</span></div>
        <table class="table"><tbody><tr><td>Included each month</td><td class="r">${ui.dollars(builder.includedCents)}</td></tr><tr><td>Then</td><td class="r">list price +${Math.round(s.billing.markup * 100)}%</td></tr></tbody></table>
        <div class="row end">${ui.btn("Cancel", "close-dialog", { kind: "ghost" })}${VC.needs("spend", builder.price * 100) ? ui.passkey("add-card", {}, "Builder plan", "", { label: "Add a card" }) : ui.btn("Add a card", "add-card", { kind: "primary" })}</div></div>`;
    },
  });
  /* Trial credit has no cash value: it ends with the trial, and the wallet starts empty. */
  VC.on("add-card", () => {
    const s = VC.state;
    const builder = s.plans.find((x) => x.id === "builder");
    Object.assign(s.billing, { trial: null, card: "Card ending 4242", capCents: 5000, ledger: [], planCents: builder.price * 100, planIncludedCents: builder.includedCents });
    s.org.plan = "Builder";
    s.ui.dialog = null;
    VC.toast("Builder plan, card 4242");
  });

  VC.on("open-top-up", () => { const s = VC.state; s.ui.topUp = { amount: "25", note: null }; s.ui.dialog = "top-up"; });
  VC.on("pick-top-up", (el) => { VC.state.ui.topUp = { amount: el.dataset.dollars, note: null }; });
  VC.on("top-up", (el) => {
    const s = VC.state;
    const amount = cents(s.ui.topUp.amount);
    s.ui.topUp.note = amount < 1000 ? "Top up at least $10" : null;
    if (s.ui.topUp.note) { s.ui.dialog = "top-up"; return; }
    if (VC.ask("spend", "top-up", el.dataset, { title: `Add ${usd(amount)} from ${cardName(s)}`, detail: "To the wallet", cents: amount })) return;
    s.billing.ledger.unshift({ minutesAgo: 0, cents: amount, what: s.billing.card });
    s.ui.dialog = null;
    const back = walletCheck(s);
    VC.toast(`Added ${usd(amount)}${back ? `. ${back}` : ""}`);
  });
  VC.dialog("top-up", {
    title: "Top up",
    render: (s) => {
      const t = s.ui.topUp;
      return `<form class="stack loose" data-submit="top-up">
        <div class="usage-picks">${[10, 25, 50, 100].map((d) => `<button type="button" class="card pick" data-act="pick-top-up" data-dollars="${d}" aria-pressed="${cents(t.amount) === d * 100}">$${d}</button>`).join("")}</div>
        <div class="stack tight"><label class="row tight"><span class="quiet">$</span><span class="sr">Amount in dollars</span><input class="input num usage-amount" id="usage-top-up" inputmode="decimal" data-model="ui.topUp.amount" data-model-live value="${esc(t.amount)}"${t.note ? ' aria-invalid="true"' : ""}></label>
          ${t.note ? `<span class="small tone-fail" role="alert">${esc(t.note)}</span>` : ""}</div>
        <div class="row end">${ui.btn("Cancel", "close-dialog", { kind: "ghost" })}<button type="submit" class="btn primary">Add ${esc(usd(cents(t.amount), cents(t.amount) % 100 ? 2 : 0))} from ${esc(cardName(s))}</button></div>
      </form>`;
    },
  });

  /* A line opens the meter readings it adds up from, and its monthly fees; what the clock metered since they were read is one more, on top. */
  const QTY = { hours: (q) => `${q.toFixed(2)} h`, minutes: (q) => `${q.toFixed(1)} min`, GB: (q) => `${q.toFixed(1)} GB` };
  VC.on("usage-line", (el) => { VC.state.ui.usageLine = el.dataset.line; VC.state.ui.drawer = "usage-line"; });
  VC.drawer("usage-line", {
    get title() { return VC.state.ui.usageLine; },
    render: (s) => {
      const [name, cats] = LINES.find(([n]) => n === s.ui.usageLine) || LINES[0];
      const rows = VC.bill(s).rows.filter((r) => cats.includes(r.cat));
      const own = rows.find((r) => r.own);
      const provider = total(rows.map((r) => r.provider));
      const markup = total(rows.map((r) => r.markup));
      const unit = (cat) => (s.billing.lines.find((x) => x.cat === cat) || {}).unit;
      const list = s.billing.readings.filter((r) => cats.includes(r.line)).map((r) => ({ ...r, unit: unit(r.line) })).sort((a, b) => b.costCents - a.costCents);
      cats.forEach((cat) => Object.entries((s.billing.live || {})[cat] || {}).forEach(([project, c]) => {
        const secs = ((s.billing.liveSecs || {})[cat] || {})[project];
        list.unshift({ what: "Running", project, qty: secs && VC_UNIT_SECS[unit(cat)] ? secs / VC_UNIT_SECS[unit(cat)] : null, unit: unit(cat), costCents: c, markupCents: 0, live: true });
      }));
      const clock = provider + markup - total(list.map((r) => r.costCents + r.markupCents));
      if (clock > 0) list.unshift({ what: "Running", project: (s.projects.find((p) => p.running) || VC.project() || {}).id, qty: null, costCents: clock, markupCents: 0, live: true });
      const projectName = (id) => (s.projects.find((p) => p.id === id) || s.deleted.find((p) => p.id === id) || { name: id }).name;
      const thread = (r) => {
        const rec = r.line === "Containers" && VC.records(r.project);
        const box = rec && rec.containers.find((c) => c.id === r.what);
        const t = box && rec.threads.find((x) => x.id === box.thread);
        const named = t ? t.title : box && (box.role === "Warm spare" ? "Spare for the next thread" : box.role);
        return named ? `<span class="clip">${esc(named)}</span><span class="tiny quiet mono">${esc(r.what)}</span>` : `<span class="clip">${esc(r.what)}</span>`;
      };
      const fees = FEES[name] ? s.billing.fixed.filter((f) => FEES[name](f) && f.cents > 0) : [];
      return `<div class="stack loose">
        <div class="stack tight"><span class="huge">${ui.money(provider + markup)}</span><span class="small quiet">${own ? esc(own.qty) : `${usd(provider)} provider + ${usd(markup)} markup`}</span></div>
        ${list.length ? `<div class="card flush list" aria-label="Readings">${list.map((r) => `<div>${r.live ? ui.dot("run", "metering now") : ""}<div class="stack tight grow"><span class="row">${thread(r)}</span><span class="tiny quiet">${esc(projectName(r.project))}${r.qty != null && QTY[r.unit] ? ` · ${QTY[r.unit](r.qty)}` : ""}</span></div>
          ${own ? "" : `<span class="money">${ui.cents(r.costCents + r.markupCents)}</span>`}</div>`).join("")}</div>` : ""}
        ${fees.length ? `<div class="stack tight"><span class="field-label">Monthly fees</span><div class="card flush list">${fees.map((f) => `<div><span class="grow clip">${esc(f.what)}</span>${ui.money(f.cents)}</div>`).join("")}</div></div>` : ""}
      </div>`;
    },
  });

  /* An empty wallet: builds pause and production runs on for 72 hours, warning once a day, then stops and keeps its data, domains and secrets for 30 days.
     Auto top-up refills it first when it is on; any top-up brings production back. Returns what came back, if anything. */
  const STOP_SECS = 72 * 3600;
  const productions = (s) => s.projects.map((p) => [p, VC.records(p.id).envs.find((e) => e.id === "production")]).filter(([, e]) => e);
  const warning = (b) => `Production stops in ${Math.ceil(b.stop.leftSecs / 3600)}h`;
  const walletCheck = (s) => {
    const b = s.billing;
    if (b.trial) return "";
    const auto = b.autoTopUp;
    if (auto.on && b.card && VC.wallet(s).balance < auto.belowCents) b.ledger.unshift({ minutesAgo: 0, cents: auto.amountCents, what: "Automatic" });
    const empty = VC.wallet(s).balance <= 0;
    const item = s.inbox.find((i) => i.id === "wallet" && !i.done);
    if (empty && !b.stop) {
      b.stop = { leftSecs: STOP_SECS, stopped: false };
      productions(s).forEach(([p]) => { p.spine.ship = ["wait", "production stops in 72h"]; });
      s.inbox.unshift({ id: "wallet", project: null, thread: null, kind: "wallet", title: warning(b), detail: "The wallet is empty. Builds are paused", done: false, minutesAgo: 0 });
      VC.render();
      return "";
    }
    if (empty && !b.stop.stopped) {
      b.stop.leftSecs = Math.max(0, b.stop.leftSecs - 1);
      if (item) item.title = warning(b);
      VC.setText("stop", VC.stopsIn(b));
      VC.setText("stop-short", VC.stopsIn(b, true));
      if (b.stop.leftSecs > 0) return "";
      b.stop.stopped = true;
      productions(s).forEach(([p, e]) => { e.state = "stopped"; p.spine.ship = ["fail", "production stopped"]; });
      if (item) Object.assign(item, { title: "Production stopped", detail: "Data, domains and secrets are kept for 30 days" });
      VC.render();
      return "";
    }
    if (empty || !b.stop) return "";
    const was = b.stop.stopped;
    b.stop = null;
    productions(s).forEach(([p, e]) => { e.state = "ok"; p.spine.ship = ["ok", "production healthy"]; });
    if (item) item.done = true;
    VC.render();
    return was ? "Production is back" : "Production keeps running";
  };
  VC.on("usage-run-out", () => {
    const s = VC.state;
    s.billing.ledger.unshift({ minutesAgo: 0, cents: -Math.max(0, VC.wallet(s).balance), what: "Usage" });
    walletCheck(s);
    reckon(s);
    VC.toast("Wallet empty. Production stops in 72h");
  });
  VC.on("usage-skip-stop", () => {
    const s = VC.state;
    if (!s.billing.stop) return;
    s.billing.stop.leftSecs = 1;
    walletCheck(s);
    VC.toast("Production stopped. Data, domains and secrets kept for 30 days");
  });

  const REFUND_DAYS = 30;
  const refundable = (s, r) => (r && r.cents > 0 && !r.refunded && r.minutesAgo < REFUND_DAYS * 1440 ? Math.max(0, Math.min(r.cents, VC.wallet(s).balance)) : 0);
  VC.on("wallet-refund", (el) => {
    const s = VC.state;
    const b = s.billing;
    const r = b.ledger[Number(el.dataset.at)];
    const back = refundable(s, r);
    if (!back) return;
    const card = cardName(s) || r.what.toLowerCase();
    if (VC.ask("spend", "wallet-refund", { at: el.dataset.at, confirmed: el.dataset.confirmed }, { title: `Refund ${usd(back)} to ${card}`, detail: `${usd(VC.wallet(s).balance)} in the wallet`, cents: back })) return;
    r.refunded = back;
    b.ledger.unshift({ minutesAgo: 0, cents: -back, what: `Refund to ${card}`, refund: true });
    if (VC.wallet(s).balance < b.autoTopUp.belowCents) b.autoTopUp.on = false;
    s.audit.unshift({ icon: "receipt", what: `Refunded ${usd(back)} from the wallet to ${card}`, by: s.me.name, channel: "web", minutesAgo: 0 });
    s.ui.dialog = null;
    walletCheck(s);
    reckon(s);
    VC.toast(`Refunded ${usd(back)} to ${card}`);
  });

  /* A wallet row opens what it paid for: a top-up its card payment, with a refund for 30 days; a month its bill. */
  VC.on("usage-wallet-row", (el) => { VC.state.ui.dialogArg = el.dataset.i; VC.state.ui.dialog = "wallet-row"; });
  VC.dialog("wallet-row", {
    get title() { const r = VC.wallet(VC.state).rows[Number(VC.state.ui.dialogArg)]; return r ? ledgerName(r) : "Wallet"; },
    render: (s) => {
      const w = VC.wallet(s);
      const r = w.rows[Number(s.ui.dialogArg)];
      if (!r) return "";
      const head = `<div class="row between base"><span class="huge${r.cents > 0 ? " tone-ok" : ""}">${r.cents < 0 ? "−" : "+"}${usd(Math.abs(r.cents))}</span><span class="small quiet">${r.live ? r.month : `${ui.ago(r.minutesAgo)} ago`}</span></div>`;
      if (r.refund || (r.cents < 0 && !r.month)) return `<div class="stack">${head}<span>${esc(r.what)}</span></div>`;
      if (r.cents > 0) {
        const back = refundable(s, r);
        return `<div class="stack loose">${head}<span>${esc(r.what === "Automatic" ? `Auto top-up from ${cardName(s)}` : `From ${cardName(s) || r.what}`)}${r.refunded ? `, ${usd(r.refunded)} refunded` : ""}</span>
          ${back ? `<div class="row end">${ui.btn("Cancel", "close-dialog", { kind: "ghost" })}${VC.needs("spend", back) ? ui.passkey("wallet-refund", { at: s.billing.ledger.indexOf(r) }, `Refund ${usd(back)}`, "", { label: `Refund ${usd(back)}`, kind: "" }) : ui.btn(`Refund ${usd(back)}`, "wallet-refund", { data: { at: s.billing.ledger.indexOf(r) } })}</div>` : ""}</div>`;
      }
      const invoice = s.billing.invoices.find(([m]) => m === r.month);
      const plan = invoice ? invoice[1] + r.cents : s.billing.planCents * s.org.seats;
      return `<div class="stack">${head}
        <table class="table"><tbody>
          <tr><td>Builder plan, on the card</td><td class="r">${ui.money(plan)}</td></tr>
          <tr><td>Usage past what is included</td><td class="r">${ui.money(-r.cents)}</td></tr>
          <tr class="sum"><td>${esc(r.month)}</td><td class="r">${ui.money(plan - r.cents)}</td></tr></tbody></table></div>`;
    },
  });

  VC.on("redeem-key", () => {
    const s = VC.state;
    const code = s.ui.keyDraft.trim().toUpperCase();
    if (!code) return;
    const key = s.keys.find((k) => k.code === code);
    const first = !s.billing.redeemed.includes(code);
    s.ui.keyNote = !key ? `No deal key ${code}` : key.state === "revoked" ? `${code} was revoked` : key.expires < new Date().toISOString().slice(0, 10) ? `${code} ended on ${key.expires}` : first && key.uses >= key.limit ? `${code} has no uses left` : null;
    if (s.ui.keyNote) return;
    if (first) { key.uses += 1; s.billing.redeemed.push(code); }
    s.billing.key = { code: key.code, kind: key.kind, percent: key.percent || 0, capCents: key.capCents, label: key.label };
    s.audit.unshift({ icon: "key", what: `Applied the deal key ${key.code}`, by: s.me.name, channel: "web", minutesAgo: 0 });
    s.ui.keyDraft = "";
    s.ui.dealOpen = null;
    VC.toast(key.kind === "unlimited" ? `${code}: no plan fee, no markup, ${ui.dollars(key.capCents)} a month` : `${code}: ${key.percent}% off the plan and markup`);
  });
  VC.on("remove-key", () => {
    const s = VC.state;
    VC.toast(`Removed ${s.billing.key.code}`);
    s.billing.key = null;
  });
})();
