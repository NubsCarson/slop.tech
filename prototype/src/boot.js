/* The clock, first of the tickers so the others see the cents it metered. Each second: running agents and commands count up, a command ends when its check, its build or its time does,
   the next queued command starts, an agent whose commands have all passed hands its work in, and awake containers are billed. */
VC.tick((s) => {
  let changed = false;
  const follow = (x, detail) => { if (detail !== x.detail) { x.detail = detail; changed = true; } };
  const ended = (x) => {
    const run = s.runs.find((r) => r.id === x.run);
    const build = s.builds.find((b) => b.id === x.build);
    const stage = run && run.stages.find((st) => st[1] === "run");
    if (stage) follow(x, `${stage[0]} ${stage[3]}`.trim());
    if (build && build.state === "run") follow(x, build.step);
    const from = run || build;
    if (from) return from.state === "run" ? null : from.state === "ok" ? "ok" : "off";
    return x.ends != null && x.secs >= x.ends ? "ok" : null;
  };
  Object.entries({ ...s.chats, [s.sample]: s }).forEach(([project, c]) => {
    c.activity.forEach((x) => {
      if (x.state !== "run") return;
      x.secs += 1;
      VC.setText(`secs-${x.id}`, VC.ui.dur(x.secs));
      const end = x.parent && ended(x);
      if (!end) return;
      Object.assign(x, { state: end, detail: "" });
      changed = true;
    });
    c.activity.filter((x) => !x.parent && x.state === "run").forEach((x) => {
      const kids = c.activity.filter((k) => k.parent === x.id && k.kind === "command");
      const next = kids.find((k) => k.state === "wait");
      if (next && !kids.some((k) => k.state === "run")) { Object.assign(next, { state: "run", secs: 0, detail: "" }); changed = true; }
      if (!kids.length || kids.some((k) => k.state !== "ok")) return;
      const built = kids.map((k) => s.builds.find((b) => b.id === k.build)).filter(Boolean).pop();
      const before = c.threads.find((t) => t.id === x.thread).state;
      VC.act("hand-in", { project, id: x.thread, text: built ? `Build ${built.n}: ${built.step}.` : "Done." });
      changed = changed || c.threads.find((t) => t.id === x.thread).state !== before;
    });
  });

  const check = s.check;
  const checked = !check.live && s.runs.find((r) => r.id === check.run);
  if (checked) {
    check.stages.forEach((stage) => {
      const from = checked.stages.find((st) => st[0] === stage[0]);
      if (from && stage[1] !== "ok" && (stage[1] !== from[1] || stage[2] !== from[3])) { stage[1] = from[1]; stage[2] = from[3]; changed = true; }
    });
    if (checked.state !== "run") {
      const ok = checked.state === "ok";
      const preview = s.envs.find((e) => e.id === `preview-${checked.thread}`);
      const sample = s.projects.find((p) => p.id === s.sample);
      Object.assign(check, { state: ok ? "ok" : "off", run: null });
      s.specs.forEach((f) => f.stories.forEach((st) => st.rules.forEach((r) => { if (r.state === "run") r.state = ok ? "ok" : "off"; })));
      if (sample) sample.spine.specs = ok ? ["ok", "all proved"] : ["off", "not checked"];
      if (ok && preview) Object.assign(preview, { state: "ok", deployedMin: 0 });
      changed = true;
    }
  }

  let cents = 0;
  s.containers.forEach((c) => {
    if (c.state !== "busy" && c.state !== "ready") return;
    c.billedSecs += 1;
    if (c.state === "ready") c.idleSecs += 1;
    cents += c.rate / 3600;
    VC.setText(`billed-${c.id}`, VC.ui.dur(c.billedSecs));
    VC.setText(`idle-${c.id}`, VC.ui.dur(c.idleSecs));
  });
  s.billing.fraction = (s.billing.fraction || 0) + cents;
  if (s.billing.fraction >= 1) {
    const whole = Math.floor(s.billing.fraction);
    s.billing.fraction -= whole;
    s.billing.spentCents += whole;
    s.billing.balanceCents -= whole;
    VC.setText("spend", VC.ui.money(s.billing.spentCents));
    VC.setText("balance", VC.ui.money(s.billing.balanceCents));
  }
  if (changed) VC.render();
}, true);

VC.boot(VC_SEED);
