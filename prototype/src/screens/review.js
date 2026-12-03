(() => {
  const { ui, esc } = VC;
  const R = VC.review;
  VC_SEED.ui.reviewEmailDraft = "";
  VC.css(`
.review-page { max-width: 72rem; min-height: 100%; margin-inline: auto; display: flex; flex-direction: column; gap: 1rem; padding-block: 1rem 1.5rem; padding-left: max(16px, env(safe-area-inset-left, 0px)); padding-right: max(16px, env(safe-area-inset-right, 0px)); }
.review-gate { margin: auto; width: min(24rem, 100%); }
.review-back { margin-top: auto; align-self: center; }
.review-drop { position: absolute; inset: 0; border: 0; background: none; cursor: crosshair; }
.review-drop:focus-visible { outline-offset: -4px; }
.review-new { outline: 2px solid var(--foreground); outline-offset: 2px; pointer-events: none; z-index: 1; }
.review-verdict .btn[aria-pressed="true"] { border-color: var(--brand); box-shadow: 0 0 0 1px var(--brand); }
`);

  const me = (s) => s.design.reviewers.find((r) => r.name === s.ui.reviewName);
  const notify = (s, title, pin = 0) => s.notices.unshift({ project: s.here, title, pin, minutesAgo: 0 });
  const back = `<a class="quiet tiny review-back" href="#design" data-go="design">Builder's view</a>`;

  const gate = (s, p, v) => `<div class="review-page"><form class="review-gate card stack" data-submit="review-enter">
      ${VC.mock(s, v.n)}
      <div class="row between"><h1 class="clip">${esc(p.name)}</h1><span class="num quiet">v${v.n}</span></div>
      <label class="field"><span>Your name</span><input class="input" id="review-name" data-model="ui.reviewNameDraft" value="${esc(s.ui.reviewNameDraft)}" autocomplete="name" required></label>
      <label class="field"><span>Email for new versions</span><input class="input" type="email" id="review-email" data-model="ui.reviewEmailDraft" value="${esc(s.ui.reviewEmailDraft)}" autocomplete="email" placeholder="Optional"></label>
      <button type="submit" class="btn primary">${ui.icon("arrow")}<span>Continue</span></button>
    </form>${back}</div>`;

  const composer = (s, n) => `<form class="composer" data-submit="review-post">
      <div class="row top"><span class="pin design-n" aria-hidden="true">${n}</span><label class="sr" for="review-new">Comment ${n}</label>
        <textarea id="review-new" data-model="ui.reviewDraft" placeholder="What should change here?" required>${esc(s.ui.reviewDraft)}</textarea></div>
      <div class="row between">${ui.btn("Cancel", "review-cancel", { kind: "ghost", size: "sm" })}<button type="submit" class="btn primary sm">${ui.icon("send", 14)}<span>Post</span></button></div>
    </form>`;

  const reply = (s) => `<form class="row" data-submit="review-reply"><label class="sr" for="review-reply">Reply</label>
      <input class="input" id="review-reply" data-model="ui.reviewReply" value="${esc(s.ui.reviewReply)}" placeholder="Reply"><button type="submit" class="btn sm">Reply</button></form>`;

  const verdict = (s, v) => {
    const mine = me(s).verdict;
    const choice = (value, label, icon) => `<button type="button" class="btn lg${mine || value === "changes" ? "" : " primary"}" data-act="review-verdict" data-value="${value}" aria-pressed="${mine === value}">${ui.icon(icon)}<span>${label}</span></button>`;
    return `<div class="row wrap review-verdict" role="group" aria-label="Your verdict on version ${v.n}">
      ${choice("approved", "Approve", "check")}${choice("changes", "Ask for changes", "undo")}</div>`;
  };

  VC.screen("review", {
    shell: "bare", title: "Review",
    render: (s) => {
      const d = s.design;
      const p = VC.project();
      const v = d.versions[0];
      if (!d.share.on || !v) return `<div class="review-page"><div class="review-gate stack" style="align-items:center;text-align:center"><span class="quiet">${ui.icon("link", 28)}</span><h1>This link is turned off</h1></div>${back}</div>`;
      if (!me(s)) return gate(s, p, v);
      const list = R.commentsOn(s, v.n);
      const commenting = s.ui.reviewMode === "comment";
      const drop = commenting ? s.ui.reviewDrop : null;
      const next = Math.max(0, ...d.comments.map((c) => c.n)) + 1;
      const overlay = commenting ? `<button type="button" class="review-drop" data-act="review-drop" aria-label="Pin a comment on the prototype"></button>${R.pins(s, v.n)}${drop ? `<span class="pin review-new" style="left:${drop.x}%;top:${drop.y}%">${next}</span>` : ""}` : "";
      return `<div class="review-page">
        <header class="row between wrap"><div class="row"><h1 class="clip">${esc(p.name)}</h1><span class="num quiet">v${v.n}</span></div>
          <div class="row">${ui.seg("ui.reviewMode", [["comment", "Comment", "comment"], ["look", "Look", "eye"]], { label: "Mode" })}
            <button type="button" class="btn ghost icon" data-act="review-leave" aria-label="${esc(s.ui.reviewName)}. Change name">${ui.avatar(s.ui.reviewName)}</button></div></header>
        <div class="design-grid">
          <div class="stack"><div class="scroll-x design-wide">${VC.mock(s, v.n, overlay)}</div>${verdict(s, v)}</div>
          <div class="stack">
            ${drop ? composer(s, next) : commenting ? `<div class="well row small quiet">${ui.icon("comment")}<span>Pick a spot on the screen to pin a comment</span></div>` : ""}
            <ul class="stack" aria-label="Comments">${list.map((c) => R.comment(s, c, reply(s))).join("")}</ul>
          </div></div>
        ${back}</div>`;
    },
  });

  VC.on("review-enter", () => {
    const s = VC.state;
    const typed = s.ui.reviewNameDraft.trim();
    if (!typed) return;
    const p = VC.project();
    const known = s.design.reviewers.find((r) => r.name.toLowerCase() === typed.toLowerCase());
    const email = s.ui.reviewEmailDraft.trim();
    const who = known || { name: typed, org: p.client, lastSeenMin: 0, verdict: null };
    if (email) who.email = email;
    if (!known) s.design.reviewers.push(who);
    who.lastSeenMin = 0;
    s.design.share.views += 1;
    s.ui.reviewName = who.name;
    s.ui.reviewNameDraft = "";
    s.ui.reviewEmailDraft = "";
    if (email) VC.toast(`New versions will be sent to ${email}`);
  });
  VC.on("review-leave", () => { VC.state.ui.reviewName = ""; });

  VC.on("review-drop", (el, ev) => {
    const box = el.getBoundingClientRect();
    const at = ev.detail ? [(ev.clientX - box.left) / box.width, (ev.clientY - box.top) / box.height] : [0.5, 0.5];
    VC.state.ui.reviewDrop = { x: Math.round(at[0] * 1000) / 10, y: Math.round(at[1] * 1000) / 10 };
    VC.state.ui.pin = null;
    queueMicrotask(() => { const field = document.getElementById("review-new"); if (field) field.focus(); });
  });
  VC.on("review-cancel", () => { VC.state.ui.reviewDrop = null; VC.state.ui.reviewDraft = ""; });

  VC.on("review-post", () => {
    const s = VC.state;
    const text = s.ui.reviewDraft.trim();
    const drop = s.ui.reviewDrop;
    if (!text || !drop) return;
    const n = Math.max(0, ...s.design.comments.map((c) => c.n)) + 1;
    s.design.comments.push({ n, x: drop.x, y: drop.y, by: s.ui.reviewName, text, state: "open", thread: null, minutesAgo: 0, v: s.design.versions[0].n, replies: [] });
    s.ui.reviewDrop = null;
    s.ui.reviewDraft = "";
    s.ui.pin = n;
    R.spine(s);
    notify(s, `${s.ui.reviewName} commented on version ${s.design.versions[0].n}`, n);
    VC.toast(`Comment ${n} posted`);
  });

  VC.on("review-reply", () => {
    const s = VC.state;
    const text = s.ui.reviewReply.trim();
    const c = s.design.comments.find((x) => x.n === s.ui.pin);
    if (!text || !c) return;
    c.replies.push({ by: s.ui.reviewName, text });
    notify(s, `${s.ui.reviewName} replied to comment ${c.n}`, c.n);
    s.ui.reviewReply = "";
    VC.toast("Reply posted");
  });

  VC.on("review-verdict", (el) => {
    const s = VC.state;
    const who = me(s);
    who.verdict = el.dataset.value;
    who.lastSeenMin = 0;
    R.spine(s);
    notify(s, `${who.name} ${who.verdict === "approved" ? "approved" : "asked for changes to"} version ${s.design.versions[0].n}`);
    VC.toast(who.verdict === "approved" ? `Approved version ${s.design.versions[0].n}` : `Asked for changes to version ${s.design.versions[0].n}`);
  });
})();
