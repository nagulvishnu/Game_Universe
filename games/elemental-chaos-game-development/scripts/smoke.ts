// Headless smoke test: runs every game mode for simulated minutes with a simple auto-pilot and checks invariants.
import { defaultSave } from "../src/game/save";
import { World } from "../src/game/sim/world";
import { Director } from "../src/game/sim/director";
import { masteryLevel } from "../src/game/data/progression";
import type { MatchConfig } from "../src/game/store";

const modes: MatchConfig[] = [
  { mode: "survival", arena: "ember" }, { mode: "bossrush", arena: "ember" }, { mode: "trials", arena: "ember", trialId: "tempest" }, { mode: "dungeon", arena: "ember" },
  { mode: "challenge", arena: "ember", challengeId: "elite" }, { mode: "duel", arena: "storm" }, { mode: "2v2", arena: "rift" }, { mode: "4v4", arena: "cavern" }, { mode: "ffa", arena: "celestial" },
  { mode: "ranked", arena: "nexus" }, { mode: "custom", arena: "verdant", bots: 4, teamMode: true, scoreLimit: 5, timeLimit: 120 },
];
let fail = 0;
for (const cfg of modes) {
  const save = defaultSave(); save.level = 20; save.slots = ["fire", "water", "lightning", "ice", "earth", "wind", "poison", "gravity"]; save.secondary = "water";
  const pvp = ["duel", "2v2", "4v4", "ffa", "ranked", "custom"].includes(cfg.mode);
  const w = new World({ arena: cfg.arena, quality: "low", pvp, save, knowledge: () => ({ discoveredElements: new Set(save.discovered), discoveredRecipes: new Set(save.recipes), level: save.level, masteryLevel: (e) => masteryLevel(save.mastery[e] ?? 0) }) });
  const d = new Director(w, cfg, 1000);
  const t0 = Date.now(); let frames = 0; let err = "";
  try {
    const maxF = 60 * 150;
    for (; frames < maxF && !w.over; frames++) {
      const p = w.player; const inp = w.input;
      p.hp = Math.max(p.hp, p.maxHp * 0.6); p.mana = p.maxMana; // keep the autopilot alive to exercise more content
      const e = w.nearestEnemy(p, 100, true);
      if (e) { const dx = e.x - p.x, dz = e.z - p.z, dy = (e.y + e.height * 0.5) - 2; const l = Math.hypot(dx, dy, dz) || 1; inp.camX = p.x - (dx / l) * 6; inp.camY = 3; inp.camZ = p.z - (dz / l) * 6; inp.dirX = dx / l; inp.dirY = (dy - 1) / l; inp.dirZ = dz / l; inp.yaw = Math.atan2(-dx, -dz); }
      inp.primary = true; inp.alt = frames % 120 < 30; inp.ax = Math.sin(frames / 90); inp.az = 0.3;
      if (frames % 50 === 0) inp.aoe = true; if (frames % 70 === 0) inp.utility = true; if (frames % 200 === 0) inp.ultimate = true; if (frames % 160 === 0) inp.fusion = true; if (frames % 90 === 0) inp.dodge = true; if (frames % 300 === 0) inp.select = (frames / 300) % 8;
      if (frames % 40 === 0) p.ult = 100;
      w.update(1 / 60); w.events.length = 0;
      for (const a of w.actors) if (!Number.isFinite(a.x + a.y + a.z + a.hp)) throw new Error(`NaN actor ${a.name}`);
    }
  } catch (ex) { err = ex instanceof Error ? ex.stack ?? ex.message : String(ex); }
  const res = w.over?.outcome ?? "running";
  const ok = !err;
  if (!ok) fail++;
  console.log(ok ? "OK  " : "FAIL", cfg.mode.padEnd(10), `frames=${frames}`, `outcome=${res}`, `kills=${w.stats.kills}`, `actors=${w.actors.length}`, `wave=${d.wave}`, `score=${JSON.stringify(w.score)}`, `${Date.now() - t0}ms`, err.slice(0, 600));
}
process.exit(fail ? 1 : 0);
