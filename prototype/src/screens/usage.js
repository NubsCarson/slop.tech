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
  .usage-receipt td:first-child { white-space: normal; }
  .usage-rate, .usage-qty { display: block; }
}
.usage-picks { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 0.5rem; }
.usage-picks .card.pick { text-align: center; padding: 0.75rem 0.25rem; font: 500 1.125rem/1.2 var(--mono); }
.usage-bars { display: grid; grid-template-columns: auto minmax(3rem, 1fr) auto auto; gap: 0.625rem 0.75rem; align-items: center; }
.usage-bars > [data-tick] { display: contents; }
.usage-trial { display: grid; grid-template-columns: auto minmax(3rem, 1fr) auto; gap: 0.75rem; align-items: center; }
`);

  Object.assign(VC_SEED.ui, { capDraft: VC_SEED.billing.capCents, topUp: { amount: "25", note: null }, keyNote: null });

  const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  const PROJECT_CAP = 5000;
  const CAPS = { org: { step: 1000, picks: [5000, 10000, 25000, 50000] }, project: { step: 500, picks: [1000, 2000, 5000, 10000] } };
  const PAUSED = "paused at the cap";
  const cents = (text) => Math.round(parseFloat(String(text).replace(/[$,\s]/g, "")) * 100) || 0;
  const total = (list) => list.reduce((n, x) => n + x, 0);
  const tone = (ratio) => (ratio >= 1 ? "fail" : ratio >= 0.8 ? "warn" : "");
  const capOf = (p) => p.capCents ?? PROJECT_CAP;
  VC.capOf = capOf;
  const chatOf = (s, id) => VC.records(id);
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
  VC.limit = (s, p) => {
    const b = s.billing;
    if (b.trial && b.spentCents >= b.capCents) return { spent: b.spentCents, cap: b.capCents, label: "Add a card", act: "open-dialog", data: { name: "add-card" } };
    if (VC.wallet(s).balance <= 0) return { spent: b.spentCents, cap: b.capCents, label: "Top up", act: "open-top-up", data: {} };
    if (b.spentCents >= b.capCents) return { spent: b.spentCents, cap: b.capCents, label: "Raise the cap", act: "open-cap", data: {} };
    return { spent: p.spentCents, cap: capOf(p), label: "Raise the cap", act: "open-cap", data: { id: p.id } };
  };
  /* A project at its own cap asks once to have it raised, where approvals already wait. */
  const ask = (s, p, own) => {
    if (own === !!p.capAsked) return;
    p.capAsked = own;
    const open = s.inbox.filter((i) => !i.done && i.kind === "spend" && i.project === p.id);
    const next = Math.ceil((p.spentCents * 1.5) / 500) * 500;
    if (own && !open.length) {
      s.inbox.unshift({ id: `cap-${p.id}-${s.inbox.length}`, project: p.id, thread: null, kind: "spend", approve: "spend", capCents: next, cents: next - capOf(p), title: `Raise the ${p.name} cap to ${usd(next)}`, detail: `${usd(p.spentCents)} of ${usd(capOf(p))} spent. Builds are paused`, done: false, minutesAgo: 0 });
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
      <span></span><div class="row between wrap tiny quiet"><span class="num">${at(last)}</span><span class="row loose">${b.day > 1 ? `<span class="row tight num"><i class="swatch s1"></i>${esc(b.month)} ${usd(b.spentCents)}</span>` : ""}<span class="row tight num tone-brand"><i class="swatch s2"></i>Today ${usd(values[last])}</span></span></div>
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
    const seats = (each) => `${s.org.seats} × ${usd(each)}`;
    const line = (name, qty, provider, markup, sum, cls = "") => `<tr class="${cls}"><td>${name}${qty ? `<div class="small quiet num usage-qty">${qty}</div>` : ""}</td><td class="num small">${qty}</td><td class="r">${provider}</td><td class="r">${markup}</td><td class="r">${sum}</td></tr>`;
    return `<div class="scroll-x"><table class="table usage-receipt">
      <thead><tr><th aria-label="Category"></th><th>Quantity</th><th class="r">Provider</th><th class="r">Markup <span class="usage-rate">${rate(1)}</span></th><th class="r">Total</th></tr></thead>
      <tbody>${b.rows.filter((r) => r.provider + r.markup || (r.own && r.qty)).map((r) => line(`<button type="button" class="plain row" data-act="usage-line" data-cat="${esc(r.cat)}" aria-label="${esc(r.cat)}: the readings behind it">${ui.icon(r.icon)}<strong>${esc(r.cat)}</strong></button>`, esc(r.qty), r.own ? `<span class="quiet small">yours</span>` : ui.money(r.provider), ui.money(r.markup), ui.money(r.provider + r.markup))).join("")}
        ${line("Usage", "", ui.money(b.provider), ui.money(b.markup), ui.money(b.provider + b.markup), "sum")}
        ${k || off.provider + off.markup ? line(`<div class="row">${ui.icon("key")}<span>${k ? esc(k.label) : "Deal key"}</span></div>`, k && k.kind === "unlimited" ? `<div class="row">${ui.meter(k.off.provider, k.capCents, "ok", "Allowance used this month")}<span>of ${usd(k.capCents)}</span></div>` : "", ui.money(-off.provider), ui.money(-off.markup), ui.money(-off.provider - off.markup)) : ""}
        ${bl.trial ? "" : line(`${esc(s.org.plan)} plan`, seats(bl.planCents), "", "", ui.money(b.plan))}
        ${b.included ? line("Included usage", seats(bl.planIncludedCents), "", "", ui.money(-b.included)) : ""}
        ${b.credit ? line("Trial credit", "", "", "", ui.money(-b.credit)) : ""}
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
    const each = b.planCents || s.plans.find((x) => x.id === "builder").price * 100;
    const after = VC.applyKey(k, { plan: each, provider: 0, markup: 0 });
    const pct = (f) => `${Math.round(b.markup * f * 100)}%`;
    return `<div class="row wrap">${ui.icon("key")}<span class="grow">${esc(k.label)}</span>
      <span class="small usage-deal">${MONTHS[(MONTHS.indexOf(b.month) + 1) % 12]}: plan <s class="quiet">${ui.money(each)}</s> ${ui.money(after.plan)} a builder, markup <s class="quiet">${pct(1)}</s> ${pct(1 - after.off)}</span>
      ${ui.btn("Remove", "remove-key", { size: "sm" })}</div>`;
  };

  const capIn = (s, p) => (s.billing.trial ? s.billing.capCents : capOf(p));
  const projectLive = (s, p) => `${ui.meter(p.spentCents, capIn(s, p), tone(p.spentCents / capIn(s, p)), `${p.name} spend against ${s.billing.trial ? "the trial" : "its cap"}`)}${ui.money(p.spentCents)}`;
  const projects = (s) => `<div class="usage-bars">${s.projects.map((p) => `<span class="row tight">${p.capPaused ? ui.dot("wait", "builds paused") : ""}<button type="button" class="plain link clip" data-act="open-project" data-id="${p.id}">${esc(p.name)}</button></span>
      <span data-tick="usage-project-${p.id}">${projectLive(s, p)}</span>
      ${s.billing.trial ? "<span></span>" : ui.btn(`Cap ${usd(capOf(p))}`, "open-cap", { size: "sm", label: `Change the ${p.name} cap, now ${usd(capOf(p))}`, data: { id: p.id } })}`).join("")}</div>`;

  /* Fixed fees run whether or not anyone uses the app; one a spec asks for is listed with its estimate before it starts. */
  const fixed = (s) => {
    const rows = s.billing.fixed.filter((f) => f.cents > 0 && s.projects.some((p) => p.id === f.project));
    const sv = s.projects.map((p) => [p, VC.records(p.id).ship.service]).find(([, x]) => x && x.state === "off");
    if (!rows.length && !sv) return "";
    return `<section class="card stack" aria-label="Fixed fees"><div class="row between"><span class="small quiet">Fixed each month</span>${rows.length > 1 ? ui.money(total(rows.map((f) => f.cents))) : ""}</div>
      ${rows.map((f) => `<div class="row between"><span class="grow">${esc(f.what)}</span>${ui.money(f.cents)}</div>`).join("")}
      ${sv ? `<div class="row between quiet">${ui.dot("off", "not started")}<span class="grow">${esc(sv[1].what)}</span>${ui.btn("Start", "usage-service", { kind: "ghost", size: "sm", label: `Start ${sv[1].what} in ${sv[0].name}`, data: { id: sv[0].id } })}${ui.money(sv[1].monthCents)}</div>` : ""}</section>`;
  };

  const invoices = (s) => {
    if (!s.billing.invoices.length) return "";
    const peak = Math.max(...s.billing.invoices.map((i) => i[1]), 1);
    return `<div class="list">${s.billing.invoices.map(([month, c, state]) => `<button type="button" data-act="toast" data-text="${esc(month)} invoice sent to ${esc(s.me.email)}" aria-label="${esc(month)} invoice, ${usd(c)}, ${esc(state)}">
      ${ui.icon("receipt")}<span style="flex:0 0 5.5rem">${esc(month)}</span><span class="grow">${ui.meter(c, peak, "", `${month} total`)}</span>${ui.money(c)}${ui.dot(state === "paid" ? "ok" : "wait", state)}</button>`).join("")}</div>`;
  };

  /* The trial: $5 of usage and 30 days, whichever ends first; no metered inference, and containers reach only what building needs. A card moves it to Builder. */
  const REACH = [["ok", "Package registries"], ["ok", "GitHub"], ["ok", "Agent vendors"], ["off", "Metered inference"], ["off", "Any other host"]];
  const trial = (s) => {
    const bl = s.billing;
    const days = bl.trial.daysLeft;
    const ends = new Date(2026, MONTHS.indexOf(bl.month), bl.day + days).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
    const builder = s.plans.find((x) => x.id === "builder");
    return `<div class="split">
      <section class="card stack loose" aria-label="Trial">
        <div class="row between top wrap"><div class="stack tight"><span class="small quiet">Trial left</span><span class="huge" data-tick="balance">${ui.money(Math.max(0, bl.capCents - bl.spentCents))}</span></div>
          ${ui.btn("Add a card", "open-dialog", { kind: "primary", icon: "receipt", data: { name: "add-card" } })}</div>
        <div class="usage-trial">
          ${ui.icon("meter")}${ui.meter(bl.spentCents, bl.capCents, tone(bl.spentCents / bl.capCents), "Trial usage spent")}<span class="num small nowrap">${ui.money(bl.spentCents)} <span class="quiet">of ${usd(bl.capCents)}</span></span>
          ${ui.icon("sun")}${ui.meter(30 - days, 30, days <= 3 ? "warn" : "", "Trial days used")}<span class="num small nowrap">${days} <span class="quiet">days left</span></span>
        </div>
        <div class="steps usage-steps" role="img" aria-label="The trial stops at $0 or on ${ends}; a card moves it to Builder">
          <div class="step run">${ui.icon("play")}<strong>Trial</strong><span class="small quiet">now</span></div>
          <div class="step fail">${ui.icon("stop")}<strong>Stops</strong><span class="small quiet">at $0 or ${ends}</span></div>
          <div class="step ok">${ui.icon("receipt")}<strong>Builder</strong><span class="small quiet">${usd(builder.price * 100, 0)} a month</span></div>
        </div>
      </section>
      <section class="card stack" aria-label="What the trial reaches">
        <span class="small quiet">Containers reach</span>
        ${REACH.map(([state, what]) => `<div class="row">${ui.dot(state, state === "ok" ? "reachable" : "not on the trial")}<span class="${state === "ok" ? "" : "quiet"}">${what}</span></div>`).join("")}
      </section>
    </div>`;
  };

  /* The wallet pays usage past what the plan includes; each row opens what it paid for. With Automatic off it can be run down, to see what an empty wallet does. */
  const walletCard = (s) => {
    const bl = s.billing;
    const auto = bl.autoTopUp;
    const w = VC.wallet(s);
    const row = (r, i) => `<button type="button" class="plain row small" data-act="usage-wallet-row" data-i="${i}" aria-label="${esc(r.what)}, ${usd(r.cents)}">
      <span class="num nowrap ${r.cents < 0 ? "" : "tone-ok"}">${r.cents < 0 ? "−" : "+"}${usd(Math.abs(r.cents))}</span><span class="grow quiet clip">${esc(r.what)}</span><span class="num quiet">${r.live ? "now" : ui.ago(r.minutesAgo)}</span></button>`;
    return `<section class="card stack" aria-label="Wallet">
      <div class="row between top"><div class="stack tight"><span class="small quiet">Wallet</span><span class="huge${w.balance <= 0 ? " tone-fail" : ""}" data-tick="balance">${ui.money(w.balance)}</span></div>
        ${ui.btn("Top up", "open-top-up", { kind: "primary", icon: "plus" })}</div>
      <label class="row"><input type="checkbox" class="switch" id="usage-auto" data-model="billing.autoTopUp.on"${auto.on ? " checked" : ""}><span class="grow">Automatic</span>${auto.on ? `<span class="num small quiet">+${usd(auto.amountCents)} under ${usd(auto.belowCents)}</span>` : ""}</label>
      <div class="stack tight">${w.rows.slice(0, 3).map(row).join("")}</div>
      ${auto.on ? "" : !bl.stop ? ui.btn("Simulate running out", "usage-run-out", { kind: "ghost", size: "sm", icon: "bolt" }) : bl.stop.stopped ? "" : ui.btn("Skip to the stop", "usage-skip-stop", { kind: "ghost", size: "sm", icon: "bolt" })}
    </section>`;
  };

  const live = (s) => {
    const b = VC.bill(s);
    const bl = s.billing;
    return {
      "usage-cap": `${capMeter(bl.spentCents, bl.capCents)}${bl.spentCents >= bl.capCents ? capSteps(bl.capCents, true) : ""}`,
      "usage-days": days(s),
      "usage-mix": mix(s, b),
      "usage-receipt": receipt(s, b),
      ...Object.fromEntries(s.projects.map((p) => [`usage-project-${p.id}`, projectLive(s, p)])),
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
        ${bl.trial ? trial(s) : `<div class="split">
          <section class="card stack loose" aria-label="Spend this month">
            <div class="row between top wrap"><div class="stack tight"><span class="small quiet">${esc(bl.month)}</span><span class="huge" data-tick="spend">${ui.money(bl.spentCents)}</span></div>
              ${ui.btn(`Cap ${usd(bl.capCents)}`, "open-cap", { icon: "gear", label: `Change the cap, now ${usd(bl.capCents)}` })}</div>
            ${region("usage-cap", "stack loose")}
          </section>
          ${walletCard(s)}
        </div>`}
        ${bl.daily.some((v) => v) || bl.spentCents ? `<section class="card" aria-label="Spend per day" data-tick="usage-days">${part["usage-days"]}</section>` : ""}
        <div class="split">
          <section class="card flush" aria-label="${esc(bl.month)} receipt">
            <div class="stack" style="padding:1rem"><h2>${esc(bl.month)}</h2>${region("usage-mix", "stack")}</div>
            ${region("usage-receipt")}
            <div style="padding:1rem;border-top:1px solid var(--border)">${keyRow(s)}</div>
          </section>
          <div class="stack" style="gap:1rem">
            ${s.projects.length ? `<section class="card" aria-label="Spend by project against each cap">${projects(s)}</section>` : ""}
            ${fixed(s)}
            ${s.billing.invoices.length ? `<section class="card flush" aria-label="Invoices">${invoices(s)}</section>` : ""}
          </div>
        </div>
      </div>`;
    },
  });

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
  VC.on("save-cap", (el) => {
    const s = VC.state;
    const of = capped(s);
    if (VC.ask("spend", "save-cap", el.dataset, { title: `Raise the ${of.says === "Cap" ? "cap" : of.says} to ${usd(s.ui.capDraft)}`, detail: `${usd(of.spent)} spent`, cents: s.ui.capDraft - of.cap })) return;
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
        <div class="row between"><span class="small quiet clip">${esc(of.name)}</span>${ui.btn("Set cap", "save-cap", { kind: "primary", icon: VC.needs("spend", cap - of.cap) ? "shield" : "" })}</div>
      </div>`;
    },
  });

  VC.dialog("add-card", {
    title: "Builder",
    render: (s) => {
      const builder = s.plans.find((x) => x.id === "builder");
      return `<div class="stack loose">
        <div class="row base"><span class="huge">${usd(builder.price * 100, 0)}</span><span class="small quiet">a builder, each month</span></div>
        <table class="table"><tbody><tr><td>Usage in it</td><td class="r">${ui.money(builder.includedCents)}</td></tr><tr><td>After that</td><td class="r">provider + ${Math.round(s.billing.markup * 100)}%</td></tr></tbody></table>
        <div class="row small">${ui.icon("shield")}<span>Stripe holds the card</span></div>
        <div class="row end">${ui.btn("Cancel", "close-dialog")}${ui.confirm("Add a card", "add-card", { key: "spend", cents: builder.price * 100, kind: "primary", icon: "receipt", what: "Builder plan" })}</div></div>`;
    },
  });
  /* Trial credit has no cash value: it ends with the trial, and the wallet starts empty. */
  VC.on("add-card", () => {
    const s = VC.state;
    const builder = s.plans.find((x) => x.id === "builder");
    Object.assign(s.billing, { trial: null, card: "Card ending 4242", capCents: 5000, ledger: [], planCents: builder.price * 100, planIncludedCents: builder.includedCents });
    s.org.plan = "Builder";
    s.ui.dialog = null;
    VC.toast(`Builder plan, ${s.billing.card.toLowerCase()}`);
  });

  VC.on("open-top-up", () => { const s = VC.state; s.ui.topUp = { amount: "25", note: null }; s.ui.dialog = "top-up"; });
  VC.on("pick-top-up", (el) => { VC.state.ui.topUp = { amount: el.dataset.dollars, note: null }; });
  VC.on("top-up", (el) => {
    const s = VC.state;
    const amount = cents(s.ui.topUp.amount);
    s.ui.topUp.note = amount < 1000 ? "Top up from $10.00" : null;
    if (s.ui.topUp.note) return;
    if (VC.ask("spend", "top-up", el.dataset, { title: `Add ${usd(amount)} to the wallet`, detail: s.billing.card, cents: amount })) return;
    s.billing.ledger.unshift({ minutesAgo: 0, cents: amount, what: s.billing.card });
    s.ui.dialog = null;
    const back = walletCheck(s);
    VC.toast(`Added ${usd(amount)} to the wallet${back ? `. ${back}` : ""}`);
  });
  VC.dialog("top-up", {
    title: "Top up",
    render: (s) => {
      const t = s.ui.topUp;
      return `<form class="stack" data-submit="top-up">
        <div class="usage-picks">${[10, 25, 50, 100].map((d) => `<button type="button" class="card pick" data-act="pick-top-up" data-dollars="${d}" aria-pressed="${cents(t.amount) === d * 100}">$${d}</button>`).join("")}</div>
        <div class="stack tight"><label class="row"><span class="sr">Amount in dollars</span><span class="quiet">$</span><input class="input num" id="usage-top-up" inputmode="decimal" data-model="ui.topUp.amount" value="${esc(t.amount)}"${t.note ? ' aria-invalid="true"' : ""}></label>
          ${t.note ? `<span class="small tone-fail" role="alert">${esc(t.note)}</span>` : ""}</div>
        <div class="row between"><span class="small quiet">${esc(s.billing.card)}</span>${ui.btn("Add to wallet", "top-up", { kind: "primary", icon: "plus" })}</div>
      </form>`;
    },
  });

  /* A line opens the meter readings it adds up from; what the clock metered since they were read is one more, on the first line. */
  const QTY = { hours: (q) => `${q.toFixed(2)} h`, minutes: (q) => `${q.toFixed(1)} min`, GB: (q) => `${q.toFixed(1)} GB` };
  VC.on("usage-line", (el) => { VC.state.ui.usageLine = el.dataset.cat; VC.state.ui.drawer = "usage-line"; });
  VC.drawer("usage-line", {
    get title() { return VC.state.ui.usageLine; },
    render: (s) => {
      const row = VC.bill(s).rows.find((r) => r.cat === s.ui.usageLine);
      const l = s.billing.lines.find((x) => x.cat === row.cat);
      const list = s.billing.readings.filter((r) => r.line === row.cat).sort((a, b) => b.costCents - a.costCents);
      const clock = row.provider - total(list.map((r) => r.costCents));
      if (clock > 0) list.unshift({ what: "Running now", project: (s.projects.find((p) => p.running) || VC.project() || {}).id, qty: null, costCents: clock, markupCents: row.markup - total(list.map((r) => r.markupCents)), live: true });
      const name = (id) => (s.projects.find((p) => p.id === id) || s.deleted.find((p) => p.id === id) || { name: id }).name;
      const byProject = [...new Set(list.map((r) => r.project))].map((id) => ({ label: name(id), value: total(list.filter((r) => r.project === id).map((r) => r.costCents + r.markupCents)) }));
      return `<div class="stack loose">
        <div class="row between base"><span class="huge">${ui.money(row.provider + row.markup)}</span><span class="small quiet">${row.own ? esc(row.qty) : `${ui.money(row.provider)} + ${ui.money(row.markup)}`}</span></div>
        ${byProject.some((p) => p.value) ? `<div class="stack tight">${ui.bar(byProject, `${row.cat} by project`)}<div class="row wrap small">${byProject.map((p, i) => `<span class="row tight"><i class="swatch s${(i % 5) + 1}"></i>${esc(p.label)} ${ui.money(p.value)}</span>`).join("")}</div></div>` : ""}
        <div class="card flush list" aria-label="Readings">${list.map((r) => `<div class="row">${r.live ? ui.dot("run", "metering now") : ""}<div class="stack tight grow"><span class="clip${/^(hb|mac|r)-/.test(r.what) ? " mono" : ""}">${esc(r.what)}</span><span class="tiny quiet">${esc(name(r.project))}</span></div>
          <span class="num small quiet nowrap">${r.qty != null && QTY[l.unit] ? QTY[l.unit](r.qty) : ""}</span>${row.own ? `<span class="small quiet">yours</span>` : ui.money(r.costCents)}</div>`).join("")}</div>
      </div>`;
    },
  });

  /* An empty wallet: builds pause and production runs on for 72 hours, warning once a day, then stops and keeps its data, domains and secrets for 30 days.
     Automatic top-up refills it first when it is on; any top-up brings production back. Returns what came back, if anything. */
  const STOP_SECS = 72 * 3600;
  const productions = (s) => s.projects.map((p) => [p, VC.records(p.id).envs.find((e) => e.id === "production")]).filter(([, e]) => e);
  const warning = (b) => `Production stops in ${Math.ceil(b.stop.leftSecs / 3600)}h. Top up`;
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
      s.inbox.unshift({ id: "wallet", project: null, thread: null, kind: "wallet", title: warning(b), detail: "The wallet is empty. Builds are paused; production keeps running until then", done: false, minutesAgo: 0 });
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
      if (item) Object.assign(item, { title: "Production stopped. Top up", detail: "Data, domains and secrets are kept for 30 days" });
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
    const b = s.billing;
    const p = VC.project() || s.projects[0];
    const w = VC.wallet(s);
    const due = w.balance + Math.max(0, w.included - b.spentCents);
    const costCents = Math.ceil(due / (1 + b.markup));
    const markupCents = Math.max(0, due - costCents);
    const line = b.lines.find((l) => l.cat === "Containers");
    const qty = costCents / (VC_RATES["4 vCPU, 8 GB"] / (1 + b.markup));
    b.readings.push({ line: line.cat, project: p.id, what: "Simulated: a week of parallel boxes", day: b.day, qty, costCents, markupCents });
    line.qty = `${(parseFloat(line.qty) + qty).toFixed(1)} hours`;
    line.costCents += costCents;
    line.markupCents += markupCents;
    b.spentCents += costCents + markupCents;
    p.spentCents += costCents + markupCents;
    walletCheck(s);
    reckon(s);
    VC.toast("Wallet empty. Production stops in 72h");
  });
  VC.on("usage-skip-stop", () => {
    const s = VC.state;
    s.billing.stop.leftSecs = 1;
    walletCheck(s);
    VC.toast("Production stopped. Data, domains and secrets kept for 30 days");
  });
  VC.on("usage-service", (el) => { Object.assign(VC.state.ui, { project: el.dataset.id, env: "production", shipTab: "hosting" }); VC.go("ship"); });

  const REFUND_DAYS = 30;
  const cardOf = (s, r) => (r.what === "Automatic" ? `Automatic, ${s.billing.card || "card"}` : r.what);
  const refundable = (s, r) => (r && r.cents > 0 && !r.refunded && r.minutesAgo < REFUND_DAYS * 1440 ? Math.max(0, Math.min(r.cents, VC.wallet(s).balance)) : 0);
  VC.on("wallet-refund", (el) => {
    const s = VC.state;
    const b = s.billing;
    const r = b.ledger[Number(el.dataset.at)];
    const cents = refundable(s, r);
    if (!cents) return;
    const card = (b.card || r.what).toLowerCase();
    if (VC.ask("spend", "wallet-refund", { at: el.dataset.at, confirmed: el.dataset.confirmed }, { title: `Refund ${usd(cents)} to ${card}`, detail: `${usd(VC.wallet(s).balance)} in the wallet`, cents })) return;
    r.refunded = cents;
    b.ledger.unshift({ minutesAgo: 0, cents: -cents, what: `Refund to ${card}`, refund: true });
    if (VC.wallet(s).balance < b.autoTopUp.belowCents) b.autoTopUp.on = false;
    s.audit.unshift({ icon: "receipt", what: `Refunded ${usd(cents)} from the wallet to ${card}`, by: s.me.name, channel: "web", minutesAgo: 0 });
    s.ui.dialog = null;
    walletCheck(s);
    reckon(s);
    VC.toast(`Refunded ${usd(cents)} to ${card}`);
  });

  /* A wallet row opens what it paid for: a top-up its card payment, a month its bill. */
  VC.on("usage-wallet-row", (el) => { VC.state.ui.dialogArg = el.dataset.i; VC.state.ui.dialog = "wallet-row"; });
  VC.dialog("wallet-row", {
    title: "Wallet",
    render: (s) => {
      const w = VC.wallet(s);
      const r = w.rows[Number(s.ui.dialogArg)];
      if (!r) return "";
      if (r.refund) {
        return `<div class="stack"><div class="row between base"><span class="huge">−${usd(-r.cents)}</span><span class="small quiet">${ui.ago(r.minutesAgo)} ago</span></div>
          <div class="row">${ui.icon("undo")}<span class="grow">${esc(r.what)}</span></div></div>`;
      }
      if (r.cents > 0) {
        const back = refundable(s, r);
        const left = w.balance - back;
        return `<div class="stack loose"><div class="stack"><div class="row between base"><span class="huge tone-ok">+${usd(r.cents)}</span><span class="small quiet">${ui.ago(r.minutesAgo)} ago</span></div>
          <div class="row">${ui.icon("receipt")}<span class="grow">${esc(cardOf(s, r))}</span>${r.refunded ? `<span class="row tight small quiet">${ui.icon("undo", 14)}−${usd(r.refunded)}</span>` : ""}</div>
          <div class="row small">${ui.icon("shield", 14)}<span>Stripe holds the card</span></div></div>
          ${back ? `<div class="stack">
            <div class="row between"><span class="row">${ui.icon("undo")}<strong class="clip">Refund to ${esc((s.billing.card || r.what).toLowerCase())}</strong></span>${ui.money(back)}</div>
            <div class="row between small"><span class="quiet">Wallet</span><span class="row tight nowrap">${ui.money(w.balance)}${ui.icon("arrow", 12)}${ui.money(left)}</span></div>
            ${s.billing.autoTopUp.on && left < s.billing.autoTopUp.belowCents ? `<div class="row small">${ui.dot("off", "turns off")}<s class="quiet">Automatic</s></div>` : ""}
            ${left <= 0 ? capSteps(s.billing.capCents, true) : ""}
            <div class="row between"><span class="small quiet">${ui.until(REFUND_DAYS * 1440 - r.minutesAgo)} left to refund</span>${ui.confirm(`Refund ${usd(back)}`, "wallet-refund", { key: "spend", cents: back, kind: "", icon: "undo", data: { at: s.billing.ledger.indexOf(r) }, what: `Refund ${usd(back)} to ${cardOf(s, r).toLowerCase()}` })}</div></div>` : ""}</div>`;
      }
      const invoice = s.billing.invoices.find(([m]) => m === r.month);
      const plan = invoice ? invoice[1] + r.cents : s.billing.planCents * s.org.seats;
      const total = invoice ? invoice[1] : plan - r.cents;
      return `<div class="stack"><div class="row between base"><span class="huge">−${usd(-r.cents)}</span><span class="small quiet">${esc(r.month)}</span></div>
        ${ui.bar([{ value: plan, label: "Plan, on the card", tone: "s1" }, { value: -r.cents, label: "Usage past the included amount, from the wallet", tone: "s2" }], `${r.month}: plan on the card, usage from the wallet`)}
        <table class="table"><tbody>
          <tr><td class="row tight"><i class="swatch s1"></i>Plan, on the card</td><td class="r">${ui.money(plan)}</td></tr>
          <tr><td class="row tight"><i class="swatch s2"></i>Usage past the included amount</td><td class="r">${ui.money(-r.cents)}</td></tr>
          <tr class="sum"><td>${esc(r.month)}</td><td class="r">${ui.money(total)}</td></tr></tbody></table>
        ${r.live ? "" : ui.btn(`${r.month} invoice`, "toast", { size: "sm", icon: "receipt", data: { text: `${r.month} invoice sent to ${s.me.email}` } })}</div>`;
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
    s.audit.unshift({ icon: "key", what: `Redeemed ${key.code}`, by: s.me.name, channel: "web", minutesAgo: 0 });
    s.ui.keyDraft = "";
    VC.toast(key.kind === "unlimited" ? `${code}: no plan fee, no markup, ${usd(key.capCents)} a month` : `${code}: ${key.percent}% off the plan fee and the markup`);
  });
  VC.on("remove-key", () => {
    const s = VC.state;
    VC.toast(`Removed ${s.billing.key.code}`);
    s.billing.key = null;
  });
})();
