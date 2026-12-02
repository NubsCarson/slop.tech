VC.tick((s) => {
  s.activity.forEach((x) => {
    if (x.state !== "run") return;
    x.secs += 1;
    VC.setText(`secs-${x.id}`, VC.ui.dur(x.secs));
  });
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
});

VC.boot(VC_SEED);
