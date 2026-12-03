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
  const tap = async (selector, at) => {
    const target = visible(selector);
    if (!(await target.count())) throw new Error(`no control ${selector}`);
    const box = at && (await target.boundingBox());
    await target.click(box ? { position: { x: box.width * at[0], y: box.height * at[1] } } : {});
    await settle();
  };
  const reach = async (sel) => {
    let box = null;
    for (let i = 0; i < 4 && !box; i += 1) {
      box = (await visible(sel).count()) && (await visible(sel).boundingBox().catch(() => null));
      if (!box) await page.waitForTimeout(40);
    }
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
  const open = async (name) => { await page.evaluate((n) => { location.hash = n; }, name); await settle(); };
  const dialog = () => page.locator(".dialog");
  return { at, see, toast, press, tap, reach, nav, route, fill, wait, open, dialog, visible, step: () => step };
};

const JOURNEYS = [
  ["First app from my agent", "connect", async ({ at, press, toast, see, route, nav, reach, dialog, wait }) => {
    at("enter the device code"); await press("Enter the code"); await toast("Signed in by device code");
    at("say what to build"); await press("Say what to build"); await see("yoga-studio.preview.vibecloud.example");
    at("open the project"); await press("Open the project"); await route("chat"); await see("Yoga Studio", "Preview at yoga-studio.preview.vibecloud.example");
    at("its PRD was written"); await nav("prd"); await see("What this is", "The first screen");
    at("its first spec was written"); await nav("specs"); await see("Open the app", "Anyone can reach the first screen");
    at("its preview is live"); await nav("ship"); await see("yoga-studio.preview.vibecloud.example", "First version");
    at("import a repository from GitHub"); await reach('[data-act="new-project"]'); await press("GitHub", dialog()); await press("Install the GitHub App", dialog()); await toast("GitHub App installed on tidewater"); await press("slip-waitlist", dialog()); await press("Import", dialog()); await route("chat"); await see("Slip waitlist", "Imported github.com/tidewater/slip-waitlist, 142 files", "Checks running");
    at("its checks run as on any push"); await wait(100); await see("All checks passed"); await press("Preview"); await route("ship"); await see("slip-waitlist.preview.vibecloud.example");
    at("push a folder from the terminal"); await reach('[data-act="new-project"]'); await press("Push", dialog()); await see("vibecloud push"); await press("Simulate the push", dialog()); await route("chat"); await see("Ramp permits", "Pushed from MacBook Pro, 88 files", "Checks running");
  }],
  ["First app in the browser", "signin", async ({ at, press, toast, see, route, nav, fill, tap, wait, visible, reach, open, dialog }) => {
    at("sign out"); await press("Sign out"); await toast("Signed out");
    at("sign back in with a passkey"); await press("Passkey"); await route("projects"); await see("Harbor Booking", "Fieldnotes", "Ledgerline");
    at("move to another organization"); await reach(".rail-org"); await press("Mara Okafor", dialog()); await toast("Now in Mara Okafor"); await see("Tide clock");
    at("and back"); await reach(".rail-org"); await press("Tidewater Studio", dialog()); await see("Harbor Booking");
    at("sign out again"); await open("signin"); await press("Sign out"); await toast("Signed out");
    at("type a prompt on the home page"); await nav("home"); await fill("#home-prompt", "A kayak rental with deposits and a waiver"); await press("Start"); await route("signin"); await see("A kayak rental with deposits and a waiver");
    at("sign up with GitHub, which confirms the address"); await press("GitHub"); await toast("confirmed. Trial started"); await route("start");
    at("pick how the agent thinks"); await tap('[data-act="start-way"][data-id="local"]'); await press("Continue");
    at("connect the agent"); await press("Enter the code"); await see("connected from"); await press("Continue");
    at("the prompt is kept"); if ((await visible("#start-prompt").inputValue()) !== "A kayak rental with deposits and a waiver") throw new Error("the prompt was lost");
    at("create the project"); await press("Create"); await route("chat"); await see("PRD and first spec", "First screen", "0 / 2");
    at("the plan becomes threads with a preview"); await wait(50); await see("PRD and first spec is ready for review"); await tap('[data-act="open-thread"][data-id="t11"]'); await see("All checks passed"); await press("Preview"); await route("ship"); await see("preview.vibecloud.example");
    at("merging both reports the goal done"); await nav("chat"); if (await visible('[aria-label="All threads"]').count()) await press("All threads"); await tap('[data-act="open-thread"][data-id="root"]'); await press("Merge"); await press("Merge"); await see("Goal done.", "Checks running", "2 / 2");
    at("main is checked and goes to the preview"); await wait(50); await see("All checks passed"); await press("Preview"); await route("ship"); await see("v4-rc");
    at("its PRD holds the prompt"); await nav("prd"); await see("What this is", "A kayak rental with deposits and a waiver");
    at("its first spec has a story"); await nav("specs"); await see("Open the app");
    at("the trial is on the meter"); await nav("usage"); await see("Trial left", "$5.00", "30", "Add a card"); if (await visible('[aria-label="VibeCloud staff"]').count()) throw new Error("a new person sees the staff console");
  }],
  ["Start local, continue in the cloud", "chat", async ({ at, press, toast, see, tap, fill, nav, reach, visible, dialog }) => {
    at("close the laptop mid-task"); await nav("agents"); await press("Computers"); await press("Sleep MacBook Pro"); await toast("MacBook Pro is asleep");
    at("the thread shows its driver asleep"); await reach('[data-act="open-project"][data-id="harbor"]'); await tap('[data-act="open-thread"][data-id="t1"]'); await see("Claude Code on MacBook Pro", "asleep");
    if (!(await visible('.chat-head .btn.primary[data-act="handoff"]').count())) throw new Error("Continue in the cloud is not the thread's main action");
    at("continue in the cloud"); await press("Continue in the cloud"); await toast("Continuing on Mara, work seat"); await see("login stays", "Cloud box");
    at("resume from the browser"); await fill("#chat-input", "Keep the dates when a stay moves"); await press("Send"); await see("Keep the dates when a stay moves", "On it.");
    at("resume from the phone"); await press("On your phone"); await fill("#phone-input", "Show the berth length too"); await press("Send", dialog()); await see("Show the berth length too");
    if (!(await visible('.chat-head h2:text-is("Drag a stay to another berth")').count())) throw new Error("the phone message left the thread");
  }],
  ["Client review", "design", async ({ at, press, toast, see, route, tap, fill, wait, nav, open, visible }) => {
    at("share the prototype"); await press("Open as a client"); await route("review");
    at("the client types a name"); await fill("#review-name", "Ines Ortega"); await fill("#review-email", "ines@portofastoria.example"); await press("Continue"); await toast("New versions will be sent to ines@portofastoria.example");
    at("the client pins a comment"); await tap(".review-drop", [0.25, 0.38]); await fill("#review-new", "Show the tide time beside each arrival"); await press("Post"); await toast("Comment 4 posted");
    at("the builder is told on the phone"); await open("chat"); await press("On your phone"); await see("Ines Ortega commented on version 4"); await tap('.dialog [data-act="open-pin"]'); await route("design");
    at("the builder sends it to an agent"); await press("Send to an agent"); await toast("Sent to");
    at("the agent's fix is merged"); await wait(50); await press("Merge"); await wait(2); await see("v5");
    at("the client sees what changed and approves"); await press("Open as a client"); await see("Fixed in v5", "HW 10:42"); if (!(await visible(".design-hm-panel.design-changed").count())) throw new Error("v5 does not mark what changed"); await press("Approve"); await toast("Approved version 5");
  }],
  ["A limit hits", "agents", async ({ at, press, toast, see, dialog, reach, fill }) => {
    at("open the order"); await press("When a limit hits");
    at("the 5-hour window fills"); await press("Simulate a limit"); await toast("on Mara, ChatGPT Pro");
    at("the next vendor fills"); await press("Simulate a limit"); await toast("Mara, AI Ultra");
    at("a second account of the same vendor asks first"); await press("Simulate a limit"); if (!(await dialog().count())) throw new Error("no question before the same vendor's second account"); await see("Switch to your other account?");
    at("skip it for the API key under a cap"); await press("Skip it", dialog()); await toast("Studio API key");
    at("the next thread opens on the key"); await reach('[data-act="open-project"][data-id="harbor"]'); await fill("#chat-input", "Add a waitlist"); await press("Send"); await see("because Mara, Max is full");
  }],
  ["Ship to the stores", "ship", async ({ at, press, toast, see, route, wait, nav, dialog, tap, reach, fill }) => {
    at("add macOS"); await press("Apps"); await tap('[data-path="ui.shipTarget"][data-value="macos"]'); await see("Not set up", "0 of 1");
    at("follow the checklist"); await press("Create certificate"); await toast("Developer ID certificate created and encrypted"); await see("1 of 1");
    at("build it"); await press("Build"); await toast("Build 1 started"); await wait(12); await see("Build 1 notarized");
    at("test on a desktop"); await press("Test on desktop"); await route("runs"); await see("macOS desktop");
    at("approve the release"); await nav("ship"); await press("Release"); await press("Approve with passkey", dialog()); await toast("macOS build 1 is the public download"); await see("HarborBooking-1.dmg");
    at("start a new project"); await reach('[data-act="new-project"]'); await fill("#np-prompt", "A booking page for my yoga studio with class passes"); await fill("#np-name", "Yoga Studio"); await press("Create", dialog()); await route("chat");
    at("add iOS"); await nav("ship"); await press("Apps"); await tap('[data-path="ui.shipTarget"][data-value="ios"]'); await see("Not set up", "0 of 4");
    at("follow the Apple checklist"); for (const verb of ["Join", "Upload key", "Create record", "Answer"]) await press(verb); await toast("Privacy answers sent"); await see("4 of 4");
    at("build for TestFlight"); await press("Build"); await toast("Build 1 started"); await wait(12); await see("Build 1 in TestFlight");
    at("test the build in a simulator"); await press("Test in simulator"); await route("runs"); await see("Build 1 on iPhone 17");
    at("approve the submission"); await nav("ship"); await press("Submit for review"); await press("Approve with passkey", dialog()); await toast("Build 1 submitted for App Store review");
    at("Ledgerline's browser session opens"); await reach('[data-act="open-project"][data-id="ledgerline"]'); await nav("runs"); await press("Devices"); await tap('[data-act="runs-device"][data-id="browser"]'); await see("Chromium", "Check each line");
  }],
  ["Out and about", "chat", async ({ at, press, toast, see, tap, dialog, route }) => {
    at("open the push"); await press("On your phone"); await tap('.dialog [data-act="approve"][data-id="i2"]'); await see("Confirm it's you");
    at("approve with Face ID"); await press("Approve with passkey", dialog()); await toast("Deployed v42 to production");
    at("reply to a question in Telegram"); await press("On your phone"); await see("Telegram"); await press("Full refund up to 48 hours", dialog()); await toast("Sent to Deposit and refund rules"); if (await dialog().getByText("Prorate by days of notice").count()) throw new Error("the question still waits");
  }],
  ["The bill", "usage", async ({ at, press, toast, see, tap, reach, nav, visible, dialog, wait }) => {
    at("see each provider line and the markup"); await see("Containers", "Mac runners", "Provider", "Markup");
    at("set a cap"); await tap('[aria-label^="Change the cap"]'); for (let i = 0; i < 9; i += 1) await press("Lower the cap", dialog()); await see("$10.00"); await press("Set cap"); await toast("Cap set to $10.00. Builds paused");
    at("builds pause, production stays up"); await see("Builds pause", "Production stays up"); await reach('[data-act="open-project"][data-id="harbor"]'); if (!(await visible('.spine [aria-label="paused at the cap"]').count())) throw new Error("the project does not show its builds paused");
    at("a running check finishes its step"); await tap('[data-act="open-thread"][data-id="t1"]'); await see("Paused at the cap", "pnpm check", "Raise the cap"); if (!(await visible('[data-tick="finish-x3"]').count())) throw new Error("the check is not finishing its step"); await wait(40); if (await visible('[data-tick="finish-x3"]').count()) throw new Error("the check did not stop after its step");
    at("raise the cap with a passkey"); await press("Raise the cap"); await press("Raise the cap", dialog()); await press("Set cap"); await press("Approve with passkey", dialog()); await toast("Cap set to $20.00. Builds resumed");
    at("production stayed up"); await nav("ship"); await see("Production", "book.portofastoria.example");
    at("the wallet runs out"); await nav("usage"); await tap("#usage-auto"); await press("Simulate running out"); await toast("Production stops in 72h");
    at("a warning waits"); await tap('[data-name="inbox"]'); await see("Production stops in 72h. Top up"); await press("Close");
    at("production counts down"); await reach('[data-act="open-project"][data-id="harbor"]'); await nav("ship"); await see("Production stops in 7");
    at("production stops and keeps its data"); await nav("usage"); await press("Skip to the stop"); await reach('[data-act="open-project"][data-id="harbor"]'); await nav("ship"); await see("Production stopped", "rows kept", "domains kept", "secrets kept");
    at("a top-up brings it back"); await press("Top up"); await press("Add to wallet", dialog()); await press("Approve with passkey", dialog()); await toast("Production is back"); await see("Roll back");
  }],
  ["A deal key", "usage", async ({ at, press, toast, see, fill, visible }) => {
    at("paste a deal key"); await fill("#usage-key", "VC-LAUNCH-50"); await press("Redeem"); await toast("50% off the plan fee and the markup");
    at("markup changes now, the plan fee next month"); const deal = await visible(".usage-deal").innerText(); if (!/^Markup 20%\s*10% from now · plan \$15\.00\s*\$7\.50 a builder from January$/.test(deal.trim())) throw new Error(`the key reads "${deal}"`);
  }],
  ["Leaving", "repo", async ({ at, press, toast, see, route, wait, dialog }) => {
    at("open what is yours"); await press("Yours");
    at("mirror to GitHub"); await press("Install the GitHub App"); await toast("Mirroring to github.com/tidewater/harbor-booking");
    at("export"); await press("Export"); await see("pnpm cli deploy"); await wait(6); await toast("Export ready"); await see("harbor-booking-export.tar.gz"); await press("Download"); await toast("Downloading harbor-booking-export.tar.gz");
    at("delete the project"); await press("Delete project"); await press("Approve with passkey", dialog()); await toast("Harbor Booking deleted. Restore it within 30 days"); await route("projects"); await see("Harbor Booking");
  }],
  ["Change the requirements", "prd", async ({ at, press, toast, see, tap, fill, visible, wait, nav }) => {
    at("edit a PRD section"); await tap('[data-act="prd-edit"]'); await fill("#prd-body", "A stay has an arrival and a departure date. No two stays may occupy the same berth on the same night. Checkout day is free for the next arrival. The harbormaster can move a stay to another berth that fits, and extend it by a night when the berth is free."); await press("Save"); await toast("ahead of its spec");
    at("its link shows PRD ahead"); if (!(await visible('[aria-label="PRD ahead of the spec"]').count())) throw new Error("the link does not show PRD ahead");
    at("send it to an agent"); await press("Update the spec"); await toast("Thread started");
    at("the story and rule are updated"); await wait(50); await press("Merge"); await toast("Merged"); if (!(await visible('#prd-picked [aria-label="In step"]').count())) throw new Error("the link is not back in step");
    at("the rule is proved"); await nav("specs"); await see("A stay can be extended by a night when its berth is free"); if (!(await visible('.specs-rule button:has-text("extended by a night") [aria-label="proved"]').count())) throw new Error("the new rule is not proved");
  }],
  ["Ship and take it back", "chat", async ({ at, press, toast, see, tap, route, dialog, fill }) => {
    at("open the thread's preview"); await tap('[data-act="open-thread"][data-id="t4"]'); await press("Preview"); await route("ship"); await see("daily-report.harbor.preview.vibecloud.example");
    at("request production and approve"); await press("Deploy to production"); await press("Approve with passkey", dialog()); await toast("Deployed v42 to production");
    at("restore the earlier version"); await tap('[data-act="set"][data-value="production"]'); await press("Roll back to v41"); await toast("Rolled back to v41"); await see("The database was not rolled back");
    at("set a secret with a passkey"); await fill("#ship-secret-name", "STRIPE_SECRET_KEY"); await fill("#ship-secret-value", "sk_test_rotated"); await press("Save"); await press("Approve with passkey", dialog()); await toast("STRIPE_SECRET_KEY set for Production");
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
