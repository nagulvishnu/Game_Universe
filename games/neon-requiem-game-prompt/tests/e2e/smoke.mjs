// Browser smoke test. Start the app, then: node tests/e2e/smoke.mjs [url]
// Needs Chromium once: npx playwright install chromium
import assert from "node:assert/strict";
import { chromium } from "playwright";

const url = process.argv[2] ?? "http://127.0.0.1:3000";
const browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const page = await browser.newPage({ viewport: { width: 960, height: 600 } });
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));

await page.goto(`${url}/?debug`);
await page.getByRole("button", { name: "New Game" }).click();
await page.getByRole("button", { name: /Awaken/ }).click();
await page.waitForFunction(() => window.nr?.time >= 0 && window.nr.cinematic, null, { timeout: 60_000 });
await page.evaluate(() => {
  window.nr.cinematic = null;
  window.nr.dialogue = null;
  window.nr.setPanel("inventory");
});
await page.getByRole("heading", { name: "INVENTORY" }).waitFor();
await page.evaluate(() => window.nr.save("slot1"));
await page.reload();
await page.getByRole("button", { name: /Continue/ }).click();
await page.waitForFunction(() => window.nr?.data.quests.m1, null, { timeout: 60_000 });

assert.deepEqual(errors, []);
console.log("smoke test passed");
await browser.close();
