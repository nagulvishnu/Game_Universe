// Streaming / memory soak: travel far and back, watching resources for leaks.
import { chromium } from "@playwright/test";
const URL = process.env.GAME_URL ?? "http://127.0.0.1:3111";
const browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--enable-precise-memory-info"] });
const page = await browser.newPage({ viewport: { width: 800, height: 500 } });
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
const ev = (fn, a) => page.evaluate(fn, a);
await page.goto(URL);
await page.waitForFunction(() => window.__ef, null, { timeout: 90000 });
await page.getByRole("button", { name: "New Game" }).click();
await page.getByRole("button", { name: /Start here|Overwrite/ }).first().click();
await page.getByTestId("hud").waitFor({ timeout: 90000 });
await page.waitForTimeout(3000);
const sample = (label) => ev((label) => {
  const e = window.__ef.engine;
  e.step(0.2);
  e.renderer.render(e.scene, e.camera);
  return { label, x: e.player.pos.x | 0, geo: e.renderer.info.memory.geometries, tex: e.renderer.info.memory.textures, calls: e.renderer.info.render.calls, tris: e.renderer.info.render.triangles, ...e.streamer.stats, workers: e.streamer.workers.length, mon: e.monsters.length, heapMB: Math.round(performance.memory.usedJSHeapSize / 1e6) };
}, label);
console.log(JSON.stringify(await sample("start")));
for (let lap = 0; lap < 2; lap++) {
  for (const dir of [1, -1]) {
    for (let i = 0; i < 40; i++) {
      await ev(([dir]) => { const e = window.__ef.engine; const x = e.player.pos.x + dir * 150; e.player.teleport(x, 200); e.data.player.hp = 9999; e.step(0.45); }, [dir]);
      await page.waitForTimeout(150);
    }
    await page.waitForTimeout(2500);
    console.log(JSON.stringify(await sample(`lap ${lap} ${dir > 0 ? "out" : "home"}`)));
  }
}
await ev(() => { const e = window.__ef.engine; e.player.teleport(3, 16); e.streamer.update(3, 16, 0, true); e.player.camYaw = 0; e.player.camDistance = 4; e.player.camPitch = 0.2; e.step(1); e.player.yaw = Math.PI; e.step(0.1); });
await page.waitForTimeout(1500);
await page.screenshot({ path: ".shots/30-cape.png" });
await ev(() => { const e = window.__ef.engine; e.player.teleport(360, -297); e.step(0.3); e.interact(); e.step(0.5); e.player.camPitch = 0.75; e.player.camDistance = 9; e.player.teleport(0, -2, 0); e.step(0.4); });
await page.waitForTimeout(1800);
await page.screenshot({ path: ".shots/31-dungeon.png" });
await page.evaluate(() => { const e = window.__ef.engine; e.leaveDungeon(); e.player.teleport(3000, 200); e.step(1); });
await page.waitForTimeout(20000);
console.log(JSON.stringify(await sample("stationary")));
console.log("errors", errors.slice(0, 5));
await browser.close();
