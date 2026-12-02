import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { chromium } from "playwright";

const page0 = pathToFileURL(join(import.meta.dirname, "index.html")).href;
const WIDTHS = [[1360, 850], [400, 800]];

const walker = (page) => {
  let step = "";
  const at = (name) => { step = name; };
  const app = () => page.locator("#app");
  const text = async () => (await app().innerText()) + (await page.locator("#toasts").innerText());
  const see = async (...wanted) => {
    const now = await text();
    const missing = wanted.find((w) => !now.includes(w));
    if (missing) throw new Error(`does not show "${missing}"`);
  };
  const toast = async (wanted) => {
    const now = await page.locator("#toasts").innerText();
    if (!now.includes(wanted)) throw new Error(`toast says "${now.trim()}", not "${wanted}"`);
  };
  const visible = (selector) => page.locator(selector).filter({ visible: true }).first();
  const settle = async () => {
    for (let i = 0; i < 80; i += 1) {
      if (await page.evaluate(() => location.hash.slice(1) === document.getElementById("app").dataset.screen)) return;
      await page.waitForTimeout(25);
    }
  };
  const press = async (name, scope = page) => {
    const target = scope.getByRole("button", { name, exact: true }).or(scope.getByRole("link", { name, exact: true })).filter({ visible: true }).first();
    if (!(await target.count())) throw new Error(`no control "${name}"`);
    await target.click();
    await settle();
  };
  const tap = async (selector) => {
    const target = visible(selector);
    if (!(await target.count())) throw new Error(`no control ${selector}`);
    await target.click();
    await settle();
  };
  const reach = async (sel) => {
    const box = (await visible(sel).count()) && (await visible(sel).boundingBox());
    if (!box || box.x < 0 || box.x + box.width > page.viewportSize().width) await tap('[data-act="toggle-rail"]');
    await tap(sel);
  };
  const nav = async (route) => {
    await reach(`[data-go="${route}"]`);
    const hash = await page.evaluate(() => location.hash);
    if (hash !== `#${route}`) throw new Error(`landed on ${hash}, not #${route}`);
  };
  const route = async (name) => {
    const hash = await page.evaluate(() => location.hash);
    if (hash !== `#${name}`) throw new Error(`on ${hash}, not #${name}`);
  };
  const fill = async (selector, value) => {
    await visible(selector).fill(value);
  };
  const wait = async (secs) => { await page.clock.runFor(secs * 1000); await settle(); };
  const dialog = () => page.locator(".dialog");
  return { at, see, toast, press, tap, reach, nav, route, fill, wait, dialog, visible, step: () => step };
};

const JOURNEYS = [
  ["First app from my agent", "connect", async ({ at, press, toast, see, route }) => {
    at("enter the device code"); await press("Enter the code"); await toast("Signed in by device code");
    at("say what to build"); await press("Say what to build"); await see("yoga-studio.preview.vibecloud.example");
    at("open the project"); await press("Open the project"); await route("chat"); await see("Yoga Studio", "Preview at yoga-studio.preview.vibecloud.example");
  }],
  ["First app in the browser", "signin", async ({ at, press, toast, see, route, nav, fill, tap, wait, visible }) => {
    at("sign out"); await press("Sign out"); await toast("Signed out");
    at("type a prompt on the home page"); await nav("home"); await fill("#home-prompt", "A kayak rental with deposits and a waiver"); await press("Start"); await route("signin"); await see("A kayak rental with deposits and a waiver");
    at("sign up with a passkey"); await press("Passkey"); await route("start");
    at("pick how the agent thinks"); await tap('[data-act="start-way"][data-id="local"]'); await press("Continue");
    at("connect the agent"); await press("Enter the code"); await see("connected from"); await press("Continue");
    at("the prompt is kept"); if ((await visible("#start-prompt").inputValue()) !== "A kayak rental with deposits and a waiver") throw new Error("the prompt was lost");
    at("create the project"); await press("Create"); await route("chat"); await see("PRD and first spec", "First screen", "0 / 2");
    at("the plan becomes threads with a preview"); await wait(45); await tap('[data-act="open-thread"][data-id="t11"]'); await see("All checks passed", "preview.vibecloud.example");
  }],
  ["Start local, continue in the cloud", "chat", async ({ at, press, toast, see, tap, fill }) => {
    at("open the thread on the laptop"); await tap('[data-act="open-thread"][data-id="t1"]'); await see("Claude Code on MacBook Pro");
    at("continue in the cloud"); await press("Continue in the cloud"); await toast("Continuing on Mara, work seat"); await see("login stays", "Cloud box");
    at("resume from the browser"); await fill("#chat-input", "Keep the dates when a stay moves"); await press("Send"); await see("Keep the dates when a stay moves", "On it.");
  }],
  ["Client review", "design", async ({ at, press, toast, see, route, tap, fill, wait, nav }) => {
    at("share the prototype"); await press("Open as a client"); await route("review");
    at("the client types a name"); await fill("#review-name", "Ines Ortega"); await fill("#review-email", "ines@portofastoria.example"); await press("Continue"); await toast("New versions will be sent to ines@portofastoria.example");
    at("the client pins a comment"); await tap(".review-drop"); await fill("#review-new", "Show the tide time beside each arrival"); await press("Post"); await toast("Comment 4 posted");
    at("the builder sends it to an agent"); await nav("design"); await press("Send to an agent"); await toast("Sent to");
    at("the agent's fix is merged"); await wait(10); await press("Merge"); await wait(2); await see("v5");
    at("the client sees what changed and approves"); await press("Open as a client"); await see("Fixed in v5"); await press("Approve"); await toast("Approved version 5");
  }],
  ["A limit hits", "agents", async ({ at, press, toast, see, dialog, reach, fill }) => {
    at("open the order"); await press("When a limit hits");
    at("the 5-hour window fills"); await press("Simulate a limit"); await toast("on Mara, ChatGPT Pro");
    at("the next vendor fills"); await press("Simulate a limit"); await toast("Mara, AI Ultra");
    at("a second account of the same vendor asks first"); await press("Simulate a limit"); if (!(await dialog().count())) throw new Error("no question before the same vendor's second account"); await see("Switch to your other account?");
    at("skip it for the API key under a cap"); await press("Skip it", dialog()); await toast("Studio API key");
    at("the next thread opens on the key"); await reach('[data-act="open-project"][data-id="harbor"]'); await fill("#chat-input", "Add a waitlist"); await press("Send"); await see("because Mara, Max is full");
  }],
  ["Ship to the stores", "ship", async ({ at, press, toast, see, route, wait, nav, dialog }) => {
    at("open iOS"); await press("Apps"); await see("iOS", "4 of 4");
    at("build"); await press("Build"); await toast("Build 15 started"); await wait(12); await see("Build 15 in TestFlight");
    at("test in a simulator"); await press("Test in simulator"); await route("runs"); await see("iPhone 17");
    at("approve the submission"); await nav("ship"); await press("Submit for review"); await press("Approve with passkey", dialog()); await toast("Build 15 submitted for App Store review");
  }],
  ["Out and about", "chat", async ({ at, press, toast, see, tap, dialog, route }) => {
    at("open the push"); await press("On your phone"); await tap('.dialog [data-act="approve"][data-id="i2"]'); await see("Confirm it's you");
    at("approve with Face ID"); await press("Approve with passkey", dialog()); await toast("Deployed v42 to production");
    at("reply to a question"); await press("On your phone"); await tap('.dialog [data-act="inbox-answer"][data-id="i1"]'); await route("chat"); await press("Full refund up to 48 hours"); await see("Thanks. Writing the rule");
  }],
  ["The bill", "usage", async ({ at, press, toast, see, tap, reach, nav, visible, dialog }) => {
    at("see each provider line and the markup"); await see("Containers", "Mac runners", "Provider", "Markup");
    at("set a cap"); await tap('[aria-label^="Change the cap"]'); for (let i = 0; i < 7; i += 1) await press("Lower the cap", dialog()); await see("$30.00"); await press("Set cap"); await toast("Cap set to $30.00. Builds paused");
    at("builds pause, production stays up"); await see("Builds pause", "Production stays up"); await reach('[data-act="open-project"][data-id="harbor"]'); if (!(await visible('.spine [aria-label="paused at the cap"]').count())) throw new Error("the project does not show its builds paused"); await nav("ship"); await see("Production", "book.portofastoria.example");
  }],
  ["A deal key", "usage", async ({ at, press, toast, see, fill, visible }) => {
    at("paste a deal key"); await fill("#usage-key", "VC-LAUNCH-50"); await press("Redeem"); await toast("50% off the plan fee and the markup");
    at("the plan fee and markup change"); const rate = await visible(".usage-rate").innerText(); if (!/20%\s*10%/.test(rate)) throw new Error(`markup reads "${rate}"`); await see("January plan");
  }],
  ["Leaving", "repo", async ({ at, press, toast, see, route, wait, dialog }) => {
    at("open what is yours"); await press("Yours");
    at("mirror to GitHub"); await press("Install the GitHub App"); await toast("Mirroring to github.com/tidewater/harbor-booking");
    at("export"); await press("Export"); await see("pnpm cli deploy"); await wait(6); await toast("Export ready");
    at("delete the project"); await press("Delete project"); await press("Delete project", dialog()); await toast("Harbor Booking deleted. Restore it within 30 days"); await route("projects"); await see("Harbor Booking");
  }],
  ["Change the requirements", "prd", async ({ at, press, toast, see, tap, fill, visible, wait, nav }) => {
    at("edit a PRD section"); await tap('[data-act="prd-edit"]'); await fill("#prd-body", "A stay has an arrival and a departure date. No two stays may occupy the same berth on the same night. Checkout day is free for the next arrival. The harbormaster can move a stay to another berth that fits, and extend it by a night when the berth is free."); await press("Save"); await toast("ahead of its spec");
    at("its link shows PRD ahead"); if (!(await visible('[aria-label="PRD ahead of the spec"]').count())) throw new Error("the link does not show PRD ahead");
    at("send it to an agent"); await press("Update the spec"); await toast("Thread started");
    at("the story and rule are updated"); await wait(10); await press("Merge"); await toast("Merged"); if (!(await visible('#prd-picked [aria-label="In step"]').count())) throw new Error("the link is not back in step");
    at("the rule is proved"); await nav("specs"); await wait(240); await see("Booking"); const checking = await visible('[aria-label="being checked"]').count(); if (checking) throw new Error("a rule is still being checked");
  }],
  ["Ship and take it back", "chat", async ({ at, press, toast, see, tap, route, dialog }) => {
    at("open the thread's preview"); await tap('[data-act="open-thread"][data-id="t4"]'); await press("Preview"); await route("ship"); await see("daily-report.harbor.preview.vibecloud.example");
    at("request production and approve"); await press("Deploy to production"); await press("Approve with passkey", dialog()); await toast("Deployed v42 to production");
    at("restore the earlier version"); await tap('[data-act="set"][data-value="production"]'); await press("Roll back to v41"); await toast("Rolled back to v41"); await see("The database was not rolled back");
  }],
  ["Staff", "admin", async ({ at, press, toast, see, fill, visible, dialog }) => {
    at("issue a deal key"); await fill("#admin-label", "Harbor meetup"); await press("Issue key"); await toast("Issued VC-HARBORMEET-");
    at("see an organization whose cost outruns its revenue"); await press("Organizations"); const row = visible('tr:has-text("kite.dev")'); if (!(await row.locator(".tone-fail").count())) throw new Error("kite.dev does not show a loss");
    at("suspend it"); await press("Suspend", row); await press("Suspend", dialog()); await toast("Suspended kite.dev"); await see("Suspended");
  }],
];

const browser = await chromium.launch();
let failed = 0;
for (const [i, [name, start, walk]] of JOURNEYS.entries()) {
  const misses = [];
  for (const [width, height] of WIDTHS) {
    const page = await browser.newPage({ viewport: { width, height } });
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    await page.clock.install({ time: new Date("2026-12-02T09:00:00") });
    await page.goto(`${page0}#${start}`);
    const w = walker(page);
    try {
      await walk(w);
      if (errors.length) throw new Error(errors[0]);
    } catch (e) {
      misses.push(`${width} px, ${w.step()}: ${e.message.split("\n")[0]}`);
    }
    await page.close();
  }
  if (misses.length) failed += 1;
  process.stdout.write(`${misses.length ? "✗" : "✓"} ${i + 1} ${name}${misses.length ? ` (${misses.join("; ")})` : ""}\n`);
}
await browser.close();
process.exitCode = failed ? 1 : 0;
