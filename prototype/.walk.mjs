import { readFileSync, mkdirSync } from "node:fs";
import { chromium } from "playwright";
const [stepsFile, size = "desktop"] = process.argv.slice(2);
const OUT = "/private/tmp/claude-501/-Users-shawwalters-vibestack/3f167368-a6e9-4638-817a-000fc29c911d/scratchpad/walk";
mkdirSync(OUT, { recursive: true });
const steps = JSON.parse(readFileSync(stepsFile, "utf8"));
const vp = size === "phone" ? { width: 390, height: 844 } : { width: 1440, height: 900 };
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: vp });
const errs = [];
page.on("pageerror", (e) => errs.push(String(e)));
page.on("console", (m) => { if (m.type() === "error") errs.push(m.text()); });
await page.clock.install({ time: new Date("2026-12-02T09:00:00") });
await page.goto(`http://localhost:8765/index.html#${steps.start}`);
await page.waitForTimeout(200);
const log = (s) => process.stdout.write(s + "\n");
for (const s of steps.steps) {
  try {
    if (s.click) {
      const scope = s.in ? page.locator(s.in) : page;
      let t = scope.getByRole("button", { name: s.click, exact: !!s.exact }).or(scope.getByRole("link", { name: s.click, exact: !!s.exact })).or(scope.getByRole("tab", { name: s.click, exact: !!s.exact })).filter({ visible: true });
      if (!(await t.count())) t = scope.getByText(s.click, { exact: !!s.exact }).filter({ visible: true });
      const n = await t.count();
      if (!n) { log(`!! no visible control "${s.click}"`); continue; }
      await t.nth(s.nth || 0).click();
      log(`> click "${s.click}" (${n} matches)`);
    }
    if (s.css) { const t = page.locator(s.css).filter({ visible: true }); if (!(await t.count())) { log(`!! no ${s.css}`); continue; } await t.nth(s.nth||0).click(); log(`> click ${s.css}`); }
    if (s.fill) { const [label, v] = s.fill; let t = page.getByLabel(label).or(page.getByPlaceholder(label)).filter({ visible: true }); if (!(await t.count())) t = page.locator(label).filter({ visible: true }); if (!(await t.count())) { log(`!! no field ${label}`); continue; } await t.first().fill(v); log(`> fill ${label}`); }
    if (s.key) await page.keyboard.press(s.key);
    if (s.hash) await page.evaluate((h) => { location.hash = h; }, s.hash);
    if (s.wait) await page.clock.runFor(s.wait * 1000);
    await page.waitForTimeout(120);
    if (s.toast !== false) { const t = (await page.locator("#toasts").innerText().catch(() => "")).trim(); if (t) log(`  toast: ${t.replace(/\s+/g, " ")}`); }
    if (s.look) {
      const d = page.locator(".dialog").filter({ visible: true });
      const txt = (await d.count()) ? "[DIALOG] " + (await d.first().innerText()) : await page.locator(s.look === true ? "#view, #app" : s.look).first().innerText();
      log(`--- ${await page.evaluate(() => location.hash)} ---\n${txt.replace(/\n{2,}/g, "\n").slice(0, s.max || 2500)}\n---`);
    }
    if (s.shot) { await page.screenshot({ path: `${OUT}/${s.shot}-${size}.png`, fullPage: !!s.full }); log(`  shot ${OUT}/${s.shot}-${size}.png`); }
  } catch (e) { log(`!! ${JSON.stringify(s)}: ${e.message.split("\n")[0]}`); }
}
if (errs.length) log("ERRORS: " + errs.join(" | "));
await browser.close();
