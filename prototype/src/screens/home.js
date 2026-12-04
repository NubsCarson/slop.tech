(() => {
  const { ui, esc } = VC;
  const SHIPS = [["Web", "globe"], ["iOS", "apple"], ["Android", "android"], ["macOS", "desktop"], ["Windows", "desktop"]];

  VC.css(`
.public-body > .page.home { gap: clamp(3rem, 8vw, 5.5rem); padding-top: clamp(1rem, 6vw, 4rem); }
.home-hero { width: 100%; max-width: 42rem; margin-inline: auto; display: flex; flex-direction: column; gap: 2rem; }
.home-hero h1 { text-align: center; }
.home-hero textarea { min-height: 6rem; font-size: 1rem; }
.home-fig { display: grid; grid-template-columns: minmax(0, 1fr) clamp(1.5rem, 9vw, 6rem) auto clamp(1.5rem, 9vw, 6rem) minmax(0, 1fr); align-items: stretch; width: 100%; max-width: 48rem; margin-inline: auto; }
.home-fig ul { display: grid; grid-auto-rows: 1fr; }
.home-fig li { display: flex; align-items: center; gap: 0.5rem; min-height: 2.5rem; min-width: 0; line-height: 1.2; }
.home-fig .from li { justify-content: flex-end; text-align: right; }
.home-fig .from a { display: inline-flex; align-items: center; gap: 0.5rem; color: inherit; min-width: 0; }
.home-fig .from a:hover { text-decoration: none; color: var(--brand); }
.home-fig .to li { color: var(--muted-foreground); }
.home-fig .to li > span:first-of-type { color: var(--foreground); }
.home-fan { width: 100%; height: 100%; color: var(--input); }
.home-fan path { fill: none; stroke: currentColor; stroke-width: 1.5; vector-effect: non-scaling-stroke; }
.home-one { align-self: center; display: grid; place-items: center; width: 4rem; height: 4rem; border-radius: calc(var(--radius) + 4px); background: var(--primary); color: var(--primary-foreground); }
.card.pick.home-price { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 1rem; max-width: 48rem; margin-inline: auto; padding: 1.25rem 1.5rem; }
@media (max-width: 40rem) {
  .home-fig { grid-template-columns: minmax(0, 1fr) clamp(1rem, 7vw, 6rem) auto clamp(1rem, 7vw, 6rem) minmax(0, 1fr); }
  .home-fig li { font-size: 0.75rem; gap: 0.375rem; min-height: 2.25rem; }
  .home-fig .to li { flex-wrap: wrap; row-gap: 0; }
  .home-fig .from .mark { width: 1.25rem; height: 1.25rem; font-size: 0.5625rem; }
  .home-one { width: 3rem; height: 3rem; }
  .card.pick.home-price { padding: 1rem; gap: 0.5rem; }
  .home-price .big { font-size: 1.375rem; }
}
`);

  const fan = (n, out) => {
    const h = n * 10;
    return `<svg class="home-fan" viewBox="0 0 40 ${h}" preserveAspectRatio="none" aria-hidden="true">${Array.from({ length: n }, (_, i) => {
      const y = 5 + i * 10;
      return out ? `<path d="M0 ${h / 2}C20 ${h / 2} 20 ${y} 40 ${y}"/>` : `<path d="M0 ${y}C20 ${y} 20 ${h / 2} 40 ${h / 2}"/>`;
    }).join("")}</svg>`;
  };

  const figure = (s) => {
    const from = [...Object.entries(s.vendors).map(([id, v]) => `<li><a href="#connect?agent=${id}" data-go="connect?agent=${id}"><span class="clip">${esc(v.name)}</span>${ui.mark(id)}</a></li>`),
      `<li><span>Browser</span>${ui.icon("globe")}</li>`];
    return `<figure class="home-fig" aria-label="From your agent or the browser to every platform">
      <ul class="from" aria-label="From">${from.join("")}</ul>
      ${fan(from.length, false)}
      <div class="home-one" role="img" aria-label="VibeCloud">${ui.icon("cloud", 28)}</div>
      ${fan(SHIPS.length, true)}
      <ul class="to" aria-label="To">${SHIPS.map(([name, icon], i) => `<li>${ui.icon(icon)}<span>${name}</span>${i ? "" : `<span class="row tight tiny" aria-label="Installable">${ui.icon("check", 12)}<span>Installable</span></span>`}</li>`).join("")}</ul>
    </figure>`;
  };

  const price = (s) => {
    const deal = ui.deal.terms(s);
    const fee = ui.usd(deal.planCents, deal.planCents % 100 ? 2 : 0);
    const adds = `+${ui.deal.pct(deal.rate)}`;
    const cell = (big, small) => `<span class="stack tight"><span class="big">${big}</span><span class="small quiet">${small}</span></span>`;
    return `<a class="card pick home-price" href="#pricing" data-go="pricing" aria-label="Pricing: ${fee} per builder, a month; ${adds} on hosting and builds; +$0 on your agent">
      ${cell(fee, "per builder, a month")}${cell(adds, "on hosting and builds")}${cell("+$0", "on your agent")}</a>`;
  };

  VC.screen("home", {
    shell: "public", title: "", ownPrimary: true,
    render: (s) => `<div class="page home">
        <section class="home-hero">
          <h1 class="display">What do you want to build?</h1>
          ${ui.composer({ id: "home-prompt", model: "ui.prompt", label: "What do you want to build?", placeholder: "A booking page for my yoga studio with class passes", verb: "Start", submit: "home-start" })}
        </section>
        ${figure(s)}
        ${price(s)}
      </div>`,
  });

  VC.on("home-start", () => {
    const s = VC.state;
    if (!s.ui.prompt.trim()) { VC.state.ui.focus = "home-prompt"; return; }
    if (!s.me.signedIn) { VC.go("signin?mode=join"); return; }
    Object.assign(s.ui, { newProject: { name: "", prompt: s.ui.prompt, start: "browser", from: "prompt", repo: null }, prompt: "", buildMode: "build" });
    VC.act("create-project");
  });
})();
