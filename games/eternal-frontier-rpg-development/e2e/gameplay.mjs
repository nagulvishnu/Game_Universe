// End-to-end gameplay validation against a running production build.
//   GAME_URL=http://127.0.0.1:3000 node e2e/gameplay.mjs
import { chromium } from "@playwright/test";
const URL = process.env.GAME_URL ?? "http://127.0.0.1:3111";
const browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const page = await browser.newPage({ viewport: { width: 960, height: 600 } });
const errors = [];
page.on("pageerror", (e) => errors.push(e.message + " | " + e.stack?.split("\n").slice(1, 4).join(" ")));
page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
const shot = async (n) => { await page.waitForTimeout(900); await page.screenshot({ path: `.shots/${n}.png` }); };
const ev = (fn, arg) => page.evaluate(fn, arg);
let failed = 0;
const check = (name, ok, detail = "") => { if (!ok) failed++; console.log(`${ok ? "PASS" : "FAIL"} ${name} ${detail}`); };

await page.goto(URL);
await page.waitForFunction(() => window.__ef, null, { timeout: 90000 });
await page.getByRole("button", { name: "New Game" }).click();
await page.getByRole("button", { name: /Start here|Overwrite/ }).first().click();
await page.getByTestId("hud").waitFor({ timeout: 90000 });
await ev(() => {
  const { engine: e, store } = window.__ef;
  const settings = { ...e.settings, quality: "low" };
  store.setState({ settings });
  e.applySettings(settings);
  // helper: fight whatever matches until it is dead
  window.__fight = (match, seconds = 60) => {
    const p = e.player;
    for (let i = 0; i < seconds * 3; i++) {
      const m = e.monsters.find((q) => q.alive && match(q));
      if (!m) return true;
      const dx = m.pos.x - p.pos.x, dz = m.pos.z - p.pos.z, d = Math.hypot(dx, dz) || 1;
      if (d > m.radius + 1.8) p.teleport(m.pos.x - (dx / d) * (m.radius + 1.2), m.pos.z - (dz / d) * (m.radius + 1.2), e.dungeon ? 0 : undefined);
      p.camYaw = Math.atan2(dx, dz) + Math.PI;
      e.data.player.hp = p.stats.health;
      e.data.player.sp = p.stats.stamina;
      p.startAttack(false);
      e.step(0.34);
    }
    return false;
  };
});

// quest from an NPC, combat, loot, hand-in
let r = await ev(() => {
  const e = window.__ef.engine;
  e.step(1);
  const elder = e.npcs.get("hearthvale").find((n) => n.role === "elder");
  e.player.teleport(elder.pos.x + 1.6, elder.pos.z);
  e.step(0.3);
  e.interact();
  const options = window.__ef.store.getState().dialogue?.options.map((o) => o.label) ?? [];
  return { options };
});
await shot("20-dialogue");
check("elder offers the first quest", r.options.some((o) => o.includes("A Morning in Hearthvale")), r.options.join(" / "));
r = await ev(() => {
  const e = window.__ef.engine;
  e.choose("accept:m1");
  e.player.teleport(-105, 90);
  e.step(1);
  const before = e.data.player.xp;
  let kills = 0;
  for (let n = 0; n < 3; n++) {
    const prey = e.monsters.find((m) => m.alive && m.species.temperament !== "passive" && m.pos.distanceTo(e.player.pos) < 140);
    if (prey && window.__fight((m) => m === prey)) kills++;
    e.step(0.5);
  }
  const state = e.data.quests.active.find((a) => a.id === "m1");
  return { kills, xp: e.data.player.level * 1000 + e.data.player.xp - before, progress: state?.progress };
});
check("monsters can be killed for XP", r.kills === 3 && r.xp > 1000, JSON.stringify(r));
r = await ev(() => {
  const e = window.__ef.engine;
  e.player.teleport(0, 30);
  e.step(3);
  const elder = e.npcs.get("hearthvale").find((n) => n.role === "elder");
  e.player.teleport(elder.pos.x + 1.6, elder.pos.z);
  e.step(0.3);
  e.interact();
  e.closeDialogue();
  return { done: e.data.quests.done, gold: e.data.player.gold };
});
check("quest hand-in pays out", r.done.includes("m1"), JSON.stringify(r));

// shop and forge through the real UI
await ev(() => window.__ef.store.getState().setPanel("shop"));
const goldBefore = await ev(() => window.__ef.engine.data.player.gold);
await page.getByRole("button", { name: /^Buy 25g/ }).click();
check("buying spends gold", (await ev(() => window.__ef.engine.data.player.gold)) === goldBefore - 25);
await shot("21-shop");
await ev(() => { const e = window.__ef.engine; e.data.player.gold += 500; e.data.inventory.push({ uid: "ore", id: "iron_ore", qty: 10 }); window.__ef.store.getState().setPanel("smith"); });
await page.getByRole("button", { name: "Upgrade", exact: true }).first().click();
check("forge upgrades gear", await ev(() => Object.values(window.__ef.engine.data.equipment).some((s) => s.upgrade === 1)));
await ev(() => window.__ef.store.getState().setPanel(null));

// dungeon: enter, traps, puzzle, key, locked door, boss
r = await ev(() => {
  const e = window.__ef.engine;
  e.data.player.level = 12;
  e.player.teleport(360, -297);
  e.step(0.5);
  e.interact();
  const d = e.dungeon;
  if (!d) return { entered: false };
  e.step(1);
  return { entered: true, monsters: e.monsters.length, gates: d.gates.map((g) => g.kind), rooms: d.layout.rooms.length };
});
await page.waitForTimeout(800);
check("dungeon can be entered", r.entered, JSON.stringify(r));
await shot("22-dungeon");
r = await ev(() => {
  const e = window.__ef.engine, d = e.dungeon;
  const use = (i) => { e.player.teleport(i.x, i.z + 1, 0); e.step(0.2); e.interact(); };
  const locked = d.gates.find((g) => g.kind === "locked");
  e.player.teleport(locked.x, locked.z + 1.5, 0); e.step(0.1); e.interact();
  const stayedShut = !locked.open;
  use(d.interactables.find((i) => i.kind === "chest" && i.loot === "key"));
  e.player.teleport(locked.x, locked.z + 1.5, 0); e.step(0.1); e.interact();
  let solved = null;
  if (d.interactables.some((i) => i.kind === "rune")) {
    for (const n of d.layout.runeOrder) use(d.interactables.find((i) => i.kind === "rune" && i.rune === n));
    solved = d.gates.filter((g) => g.kind === "sealed").every((g) => g.open);
  }
  const boss = e.monsters.find((m) => m.elite === 2);
  const room = d.layout.rooms[d.layout.bossRoom];
  e.data.player.level = 30;
  e.player.teleport(room.gx * 18, room.gz * 18 + 5, 0);
  e.step(1);
  window.__boss = boss;
  return { stayedShut, unlocked: locked.open, solved, boss: boss?.name };
});
check("locked door needs the key", r.stayedShut && r.unlocked, JSON.stringify(r));
check("rune puzzle opens the vault", r.solved !== false, String(r.solved));
await shot("23-dungeon-boss");
r = await ev(() => {
  const e = window.__ef.engine;
  const killed = window.__fight((m) => m === window.__boss, 90);
  e.step(0.5);
  return { killed, cleared: e.data.world.dungeons, quest: e.data.quests.done };
});
check("dungeon boss clears the dungeon", r.killed && r.cleared.includes("mossroot"), JSON.stringify(r));
await ev(() => { window.__ef.engine.leaveDungeon(); window.__ef.store.setState({ dialogue: null }); });

// world boss with attacks, skills and phases
r = await ev(() => {
  const e = window.__ef.engine;
  e.data.player.level = 14;
  e.player.teleport(-900, 690);
  e.player.camYaw = Math.PI;
  e.streamer.update(-900, 690, 0, true);
  e.step(1.5);
  const boss = e.monsters.find((m) => m.boss);
  e.player.teleport(boss.pos.x, boss.pos.z - 10);
  e.data.player.hp = 100000;
  e.step(2.4);
  return { boss: boss.name, state: boss.state, engaged: boss.engaged, hurt: 100000 - e.data.player.hp };
});
check("world boss engages", r.engaged, JSON.stringify(r));
await shot("24-worldboss");
r = await ev(() => {
  const e = window.__ef.engine;
  const boss = e.monsters.find((m) => m.boss);
  let taken = 0, maxPhase = 0;
  for (let i = 0; i < 12; i++) { e.data.player.hp = 5000; e.step(1); taken += Math.max(0, 5000 - e.data.player.hp); }
  e.data.player.attributes.strength = 60;
  e.data.player.mp = 500;
  const hp = boss.hp;
  e.player.useSkill(3);
  e.step(2.5);
  const skill = hp - boss.hp;
  for (let i = 0; i < 40 && boss.alive; i++) { window.__fight((m) => m === boss, 3); maxPhase = Math.max(maxPhase, boss.phase); }
  e.step(0.5);
  return { taken: Math.round(taken), skill, maxPhase, dead: !boss.alive, record: e.data.world.bosses };
});
check("world boss attacks, changes phase and can be felled", r.taken > 0 && r.maxPhase >= 1 && r.dead && r.record.includes("elderhorn"), JSON.stringify(r));

// transport, water, death, fast travel
r = await ev(() => {
  const e = window.__ef.engine;
  e.data.world.unlocks = ["horse", "boat", "griffin"];
  e.clearActors();
  e.player.teleport(30, 150);
  e.step(0.5);
  const run = (action, secs) => { e.player.keys.add("KeyW"); if (action) e.player.keys.add("ShiftLeft"); const a = e.player.pos.clone(); e.step(secs); e.player.keys.clear(); return Math.hypot(e.player.pos.x - a.x, e.player.pos.z - a.z); };
  e.player.camYaw = Math.PI / 2;
  const foot = run(false, 2);
  e.player.toggleMount("horse");
  const horse = run(true, 2);
  e.player.toggleMount("horse");
  e.player.toggleMount("griffin");
  e.player.keys.add("Space"); e.step(3); e.player.keys.clear();
  const altitude = e.player.pos.y - e.terrainOnly(e.player.pos.x, e.player.pos.z);
  window.__alt = altitude;
  return { foot, horse, altitude, mount: e.player.mount };
});
check("horse outruns walking", r.horse > r.foot * 1.5, JSON.stringify(r));
check("griffin flies", r.altitude > 20);
await shot("25-flight");
r = await ev(() => {
  const e = window.__ef.engine;
  e.player.setMount("none");
  // open western sea
  let x = -13500;
  e.player.teleport(x, 2500, -1.2);
  e.streamer.update(x, 2500, 0, true);
  e.step(1.5);
  const swimming = e.player.state;
  e.player.keys.add("KeyC"); e.step(2); e.player.keys.clear();
  const dived = e.player.pos.y;
  e.player.toggleMount("boat");
  e.step(1);
  return { swimming, dived, mount: e.player.mount, y: e.player.pos.y };
});
check("swimming, diving and boating", r.swimming === "swim" && r.dived < -3 && r.mount === "boat", JSON.stringify(r));
await shot("26-boat");
r = await ev(() => {
  const e = window.__ef.engine;
  e.player.setMount("none");
  e.player.teleport(200, 200);
  e.step(0.3);
  e.data.player.hp = 1;
  e.player.takeHit(500, e.player.pos.clone().setX(201), "physical", 0);
  const died = e.player.dead > 0;
  e.step(5);
  return { died, hp: e.data.player.hp, pos: [Math.round(e.player.pos.x), Math.round(e.player.pos.z)] };
});
check("death returns you to a waystone", r.died && r.hp > 1, JSON.stringify(r));
await ev(() => { const e = window.__ef.engine; e.data.world.waystones.push("city-elderreach"); e.travel("city-elderreach"); });
await page.waitForTimeout(2500);
r = await ev(() => { const e = window.__ef.engine; e.data.world.hour = 13; e.step(2); return { x: Math.round(e.player.pos.x), npcs: [...e.npcs.values()].flat().length }; });
check("waystone travel reaches a populated city", r.x === 1850 && r.npcs >= 15, JSON.stringify(r));
await shot("27-city");

// weather and night
await ev(() => { const e = window.__ef.engine; e.player.teleport(0, 24); e.streamer.update(0, 24, 0, true); e.data.world.hour = 22; e.weatherOverride = "storm"; e.player.camYaw = 0; e.step(4); });
await shot("28-storm-night");

// persistence across a reload
await ev(() => window.__ef.engine.save(false));
await page.waitForTimeout(800);
const snapshot = () => ev(() => { const d = window.__ef.engine.data; return JSON.stringify([d.player.level, d.player.gold, d.world.bosses, d.world.dungeons, d.quests.done, d.inventory.length, d.world.unlocks]); });
const before = await snapshot();
await page.reload();
await page.waitForFunction(() => window.__ef, null, { timeout: 90000 });
await page.getByRole("button", { name: "Continue" }).click();
await page.getByTestId("hud").waitFor({ timeout: 90000 });
const after = await snapshot();
check("save survives a reload", before === after, after);

const unique = [...new Set(errors)];
check("no browser errors", unique.length === 0, unique.slice(0, 6).join("\n"));
console.log(failed ? `${failed} FAILED` : "ALL PASSED");
await browser.close();
process.exit(failed ? 1 : 0);
