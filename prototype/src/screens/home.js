(() => {
  const { ui, esc } = VC;
  const FLOW = [["Prompt", "chat", ""], ["PRD", "doc", ""], ["Specs proved", "spec", "tone-ok"], ["Swarm", "swarm", "tone-brand"], ["Preview", "eye", ""], ["Ship", "ship", ""]];
  const CONSOLES = [["Repository", "branch"], ["Containers", "box"], ["Cache", "cache"], ["Checks", "runs"], ["Hosting", "globe"], ["App builds", "phone"], ["Billing", "receipt"]];

  VC.css(`
.home-hero { width: 100%; max-width: 44rem; margin-inline: auto; padding-top: clamp(0.5rem, 4vw, 3rem); display: flex; flex-direction: column; gap: 1.5rem; }
.home-hero h1 { text-align: center; }
.home-hero textarea { min-height: 5.5rem; font-size: 1rem; }
.home-agents { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 0.25rem; max-width: 30rem; width: 100%; margin-inline: auto; }
.home-agents button { display: flex; flex-direction: column; align-items: center; gap: 0.375rem; padding: 0.375rem 0; border: 0; border-radius: var(--radius); background: none; min-width: 0; }
.home-agents button:hover { background: var(--muted); }
.home-flow { display: flex; width: 100%; max-width: 52rem; margin-inline: auto; }
.home-flow li { flex: 1 1 0; min-width: 0; position: relative; display: flex; flex-direction: column; align-items: center; gap: 0.5rem; text-align: center; line-height: 1.25; }
.home-flow .tile { position: relative; z-index: 1; width: 3rem; height: 3rem; display: grid; place-items: center; border: 1px solid var(--border); border-radius: var(--radius); background: var(--card); }
.home-flow li + li::before { content: ""; position: absolute; top: 1.5rem; right: 50%; width: 100%; border-top: 1.5px solid var(--input); }
.home-flow li + li::after { content: ""; position: absolute; top: calc(1.5rem - 3px); right: calc(50% + 1.5rem + 3px); width: 7px; height: 7px; border: solid var(--input); border-width: 1.5px 1.5px 0 0; transform: rotate(45deg); }
.home-glass { display: grid; grid-template-columns: minmax(0, 1fr) clamp(1.5rem, 9vw, 7rem) auto clamp(1.5rem, 9vw, 7rem) minmax(0, 1fr); align-items: stretch; width: 100%; max-width: 52rem; margin-inline: auto; }
.home-glass ul { display: grid; grid-auto-rows: 1fr; }
.home-glass li { display: flex; align-items: center; gap: 0.5rem; min-height: 2.25rem; min-width: 0; line-height: 1.2; }
.home-glass .in li { justify-content: flex-end; text-align: right; color: var(--muted-foreground); }
.home-glass svg.fan { width: 100%; height: 100%; color: var(--input); }
.home-glass svg.fan path { fill: none; stroke: currentColor; stroke-width: 1.5; vector-effect: non-scaling-stroke; }
.home-one { align-self: center; display: flex; flex-direction: column; align-items: center; gap: 0.375rem; padding: 1rem 0.875rem; border-radius: var(--radius); background: var(--primary); color: var(--primary-foreground); font-weight: 600; }
.card.home-price { display: flex; align-items: center; gap: 1rem; max-width: 52rem; margin-inline: auto; }
.home-price > .cells { flex: 1; display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 0.75rem; }
@media (max-width: 40rem) {
  .home-flow .tile { width: 2.5rem; height: 2.5rem; }
  .home-flow li + li::before { top: 1.25rem; }
  .home-flow li + li::after { top: calc(1.25rem - 3px); right: calc(50% + 1.25rem + 3px); }
  .home-flow li, .home-glass li { font-size: 0.75rem; }
  .home-glass li { gap: 0.375rem; }
  .home-one { padding: 0.75rem 0.5rem; font-size: 0.8125rem; }
  .home-price .big { font-size: 1.375rem; }
}
`);

  const fan = (n, flip) => {
    const h = n * 10;
    return `<svg class="fan" viewBox="0 0 40 ${h}" preserveAspectRatio="none" aria-hidden="true">${Array.from({ length: n }, (_, i) => {
      const y = 5 + i * 10;
      return flip ? `<path d="M0 ${h / 2}C20 ${h / 2} 20 ${y} 40 ${y}"/>` : `<path d="M0 ${y}C20 ${y} 20 ${h / 2} 40 ${h / 2}"/>`;
    }).join("")}</svg>`;
  };

  VC.screen("home", {
    shell: "public", title: "",
    render: (s) => {
      const builder = s.plans.find((p) => p.id === "builder");
      return `<div class="page">
        <section class="home-hero">
          <h1 class="display"><label for="home-prompt">What are you building?</label></h1>
          <form class="composer" data-submit="home-start">
            <textarea id="home-prompt" data-model="ui.prompt" placeholder="A booking page for my yoga studio with class passes">${esc(s.ui.prompt)}</textarea>
            <div class="row between wrap">${ui.seg("ui.buildMode", [["plan", "Plan"], ["build", "Build"]], { label: "Mode" })}<button type="submit" class="btn primary lg">${ui.icon("arrow")}<span>Start</span></button></div>
          </form>
          <div class="home-agents" role="group" aria-label="Connect your agent">${Object.entries(s.vendors).map(([id, v]) => `<button type="button" data-act="home-agent" data-id="${id}" aria-label="Connect ${esc(v.name)}">${ui.mark(id, "lg")}<span class="tiny clip" style="max-width:100%">${esc(v.name)}</span></button>`).join("")}</div>
        </section>
        <ol class="home-flow" aria-label="From a prompt to a shipped app">${FLOW.map(([label, icon, tone]) => `<li><span class="tile ${tone}">${ui.icon(icon, 20)}</span><span>${label}</span></li>`).join("")}</ol>
        <figure class="home-glass" aria-label="Seven consoles become one, and one project ships to six targets">
          <ul class="in" aria-label="Replaced">${CONSOLES.map(([label, icon]) => `<li><span>${label}</span>${ui.icon(icon)}</li>`).join("")}</ul>
          ${fan(CONSOLES.length, false)}
          <div class="home-one">${ui.icon("cloud", 28)}<span>VibeCloud</span></div>
          ${fan(s.targets.length, true)}
          <ul class="out" aria-label="Ships to">${s.targets.map((t) => `<li>${ui.icon(t.icon)}<span>${esc(t.name)}</span></li>`).join("")}</ul>
        </figure>
        <a class="card pick home-price" href="#pricing" data-go="pricing" aria-label="Pricing: $${builder.price} per builder a month, provider price plus ${s.billing.markup * 100}%, $0 on your own agent">
          <span class="cells">
            <span class="stack tight"><span class="big">$${builder.price}</span><span class="small quiet">a builder, a month</span></span>
            <span class="stack tight"><span class="big">+${s.billing.markup * 100}%</span><span class="small quiet">on provider price</span></span>
            <span class="stack tight"><span class="big">$0</span><span class="small quiet">on your own agent</span></span>
          </span>${ui.icon("arrow", 20)}</a>
      </div>`;
    },
  });

  const submit = (name) => {
    const form = document.createElement("form");
    form.dataset.submit = name;
    form.hidden = true;
    document.body.append(form);
    form.requestSubmit();
    form.remove();
  };

  VC.on("home-agent", (el) => { Object.assign(VC.state.ui, { connectAgent: el.dataset.id, connectWhere: "local", connectStage: 1 }); VC.go("connect"); });
  VC.on("home-start", () => {
    const s = VC.state;
    if (!s.me.signedIn) { VC.go("signin"); return; }
    if (!s.ui.prompt.trim()) { VC.toast("Say what to build first"); return; }
    document.getElementById("home-prompt").blur();
    s.ui.newProject.prompt = s.ui.prompt;
    s.ui.prompt = "";
    submit("create-project");
  });
})();
