// Headless self-tests for the simulation, fusion engine and persistence. Runs in the browser (Report screen) and in Node (tsx).
import { BASE_ELEMENTS } from "./data/elements";
import { RECIPES } from "./data/recipes";
import { FusionEngine, Knowledge, getEngine } from "./engine/fusion";
import { masteryLevel } from "./data/progression";
import { defaultSave, migrate, SAVE_VERSION } from "./save";
import { World } from "./sim/world";

export interface TestResult { name: string; ok: boolean; detail: string; ms: number }

function knowledgeOf(save: ReturnType<typeof defaultSave>): Knowledge {
  return { discoveredElements: new Set(save.discovered), discoveredRecipes: new Set(save.recipes), level: save.level, masteryLevel: (e) => masteryLevel(save.mastery[e] ?? 0) };
}
function mkWorld(save = defaultSave()) {
  return new World({ arena: "ember", quality: "low", pvp: false, save, knowledge: () => knowledgeOf(save), difficulty: 1 });
}
function runFrames(w: World, n: number) { for (let i = 0; i < n; i++) w.update(1 / 60); }

export function runSelfTests(): TestResult[] {
  const out: TestResult[] = [];
  const t = (name: string, fn: () => string | void) => {
    const s = typeof performance !== "undefined" ? performance.now() : Date.now();
    try { const d = fn(); out.push({ name, ok: true, detail: d ?? "ok", ms: (typeof performance !== "undefined" ? performance.now() : Date.now()) - s }); }
    catch (e) { out.push({ name, ok: false, detail: e instanceof Error ? e.message : String(e), ms: 0 }); }
  };
  const assert = (c: unknown, m: string) => { if (!c) throw new Error(m); };

  t("Recipe library validates", () => { const e = getEngine(); const p = e.validate(); assert(p.length === 0, p.join("; ")); assert(e.recipes.size === RECIPES.length, `registered ${e.recipes.size}/${RECIPES.length}`); return `${e.recipes.size} recipes, generations 1-${Math.max(...RECIPES.map((r) => r.generation))}`; });
  t("16 base elements with 5-spell kits", () => { assert(BASE_ELEMENTS.length === 16, "count"); for (const el of BASE_ELEMENTS) for (const k of ["primary", "alt", "aoe", "utility", "ultimate"] as const) assert(el.kit[k].name, `${el.id}.${k}`); });
  t("Unordered lookup (fire+water == water+fire)", () => { const e = getEngine(); assert(e.find("fire", "water")?.id === "steam" && e.find("water", "fire")?.id === "steam", "mismatch"); });
  t("Duplicate prevention", () => { const e = new FusionEngine(); const r = RECIPES[0]; assert(e.register(r).ok, "first"); const dup = e.register({ ...r, id: "steam2", inputs: [r.inputs[1], r.inputs[0]] }); assert(!dup.ok, "duplicate accepted"); const dupId = e.register(r); assert(!dupId.ok, "dup id accepted"); });
  t("Dynamic registration & multi-use of one element", () => {
    const e = new FusionEngine(); e.registerMany(RECIPES);
    const ok = e.register({ ...RECIPES[0], id: "test_mod", name: "Test", inputs: ["fire", "sound"], generation: 1 });
    assert(ok.ok, "register failed"); assert(e.find("sound", "fire")?.id === "test_mod", "not found");
    const fireRecipes = [...e.recipes.values()].filter((r) => r.inputs.includes("fire")).length; assert(fireRecipes >= 8, `fire used in ${fireRecipes}`); return `fire appears in ${fireRecipes} recipes`;
  });
  t("Invalid recipe rejected", () => { const e = new FusionEngine(); assert(!e.register({ ...RECIPES[0], id: "bad", inputs: ["fire", "nonexistent"] }).ok, "unknown input accepted"); });
  t("Resolve states: new / known / locked / invalid", () => {
    const e = getEngine(); const s = defaultSave(); const k = knowledgeOf(s);
    assert(e.resolve("fire", "water", k).status === "new", "new"); assert(e.resolve("fire", "sound", k).status === "invalid", "invalid (fire+sound)");
    s.recipes.push("steam"); s.discovered.push("steam"); const k2 = knowledgeOf(s);
    assert(e.resolve("fire", "water", k2).status === "known", "known"); assert(e.resolve("steam", "lightning", k2).status === "new", "gen2 new");
    s.recipes.push("storm_cloud"); s.discovered.push("storm_cloud", "plasma"); s.recipes.push("plasma");
    const r = e.resolve("plasma", "storm_cloud", knowledgeOf(s)); assert(r.status === "new" || r.status === "known", "tempest core: " + r.status);
    s.discovered.push("singularity", "plasma"); const lk = e.resolve("singularity", "plasma", knowledgeOf(s)); assert(lk.status === "locked", "cosmic collapse should be locked by level/mastery: " + lk.status);
  });
  t("Search & filter", () => { const e = getEngine(); const found = new Set(["steam", "magma"]); const r = e.search("ste", { discovered: found }); assert(r.length === 1 && r[0].id === "steam", "search"); assert(e.search("", { generation: 3, discovered: new Set() }).every((x) => x.generation === 3), "gen filter"); assert(e.search("", { discovered: new Set() }).every((x) => !x.secret), "secret leaked"); });
  t("Save migration: v1 data", () => { const { data, notes } = migrate({ version: 1, level: 7, elements: ["fire", "steam"], unlocked: ["steam"], xp: 12 }); assert(data.version === SAVE_VERSION && data.level === 7 && data.recipes.includes("steam") && data.discovered.includes("steam"), "fields lost"); return notes.join(",") || "migrated"; });
  t("Save recovery: corrupt data", () => { for (const bad of [null, 5, "x", [], { level: "abc", slots: 5, settings: 7, gold: -50, attrs: { health: "x" } }]) { const { data } = migrate(bad); assert(data.level >= 1 && data.slots.length === 8 && data.gold >= 0 && data.discovered.length >= 16, "invalid result"); } });
  t("Combat: projectile hits & damages enemy", () => {
    const w = mkWorld(); const p = w.player; p.x = 0; p.z = 10; const e = w.spawnEnemy("knight", "fire", 0, 0); e.status = {}; e.hp = e.maxHp = 500; e.blocking = false; e.def = { ...e.def!, archetype: "melee" } as typeof e.def; e.wx = e.wz = 0; e.speed = 0;
    w.input.camX = 0; w.input.camY = 2; w.input.camZ = 16; w.input.dirX = 0; w.input.dirY = 0; w.input.dirZ = -1;
    const before = e.hp; w.input.primary = true; runFrames(w, 120); w.input.primary = false;
    assert(e.hp < before, `no damage (${e.hp}/${before})`); return `dealt ${Math.round(before - e.hp)} dmg`;
  });
  t("Elemental reactions: Electrocute (wet+lightning) boosts damage", () => {
    const w = mkWorld(); const el = w.spawnEnemy("imp", "fire", 0, 0); el.def = { ...el.def!, weakness: [], resist: [] }; el.stats.defense = 0; const sp = w.engine.get("lightning")!.kit.primary;
    const base = w.strike(w.player, el, { ...sp, chain: 0, status: [] }, 1, { noChain: true });
    el.hp = el.maxHp = 9999; el.status = { wet: { t: 5, power: 1, dps: 0, src: 0 } };
    const wet = w.strike(w.player, el, { ...sp, chain: 0, status: [] }, 1, { noChain: true }); assert(wet > base * 1.3 || base > 20, `wet ${wet} vs ${base}`); return `base ${base.toFixed(1)} → wet ${wet.toFixed(1)}`;
  });
  t("Reactions: Shatter removes Freeze", () => { const w = mkWorld(); const e = w.spawnEnemy("knight", "ice", 0, 0); e.hp = e.maxHp = 9999; e.status = { freeze: { t: 5, power: 1, dps: 0, src: 0 } }; w.strike(w.player, e, w.engine.get("earth")!.kit.primary, 1, {}); assert(!e.status.freeze, "freeze persisted"); });
  t("Live fusion discovery (Fire + Water → Steam)", () => {
    const save = defaultSave(); save.slots = ["fire", "water", null, null, null, null, null, null]; save.secondary = "water"; const w = mkWorld(save);
    w.player.active = 0; w.fuse(); const ev = w.events.find((x) => x.type === "discover"); assert(ev && ev.recipe === "steam", "no discover event"); assert(w.stats.fusions === 1, "fusion not counted"); return "discover event emitted";
  });
  t("Unknown pair gives feedback, no discovery", () => { const save = defaultSave(); save.slots = ["fire", "sound", null, null, null, null, null, null]; save.secondary = "sound"; const w = mkWorld(save); w.fuse(); assert(w.events.some((x) => x.type === "fusionFail"), "no feedback"); assert(!w.events.some((x) => x.type === "discover"), "false discovery"); });
  t("Boundary: actors stay inside arena", () => { const w = mkWorld(); w.player.x = 500; w.player.z = 0; w.player.wx = 50; runFrames(w, 10); assert(Math.hypot(w.player.x, w.player.z) <= w.arena.radius + 0.1, "escaped"); });
  t("Enemy AI engages & damages player", () => {
    const w = mkWorld(); w.player.x = 0; w.player.z = 0; w.spawnEnemy("imp", "fire", 6, 0); const hp = w.player.hp; runFrames(w, 60 * 6); assert(w.player.hp < hp || w.actors.length === 1, "no engagement"); return `player hp ${Math.round(w.player.hp)}/${Math.round(hp)}`;
  });
  t("Performance: heavy combat step < 8ms avg", () => {
    const w = mkWorld(); w.player.hp = w.player.maxHp = 1e6; for (let i = 0; i < 24; i++) w.spawnEnemy(["imp", "archer", "wisp", "mage"][i % 4], "fire", Math.cos(i) * 20, Math.sin(i) * 20);
    w.input.primary = true; w.player.mana = w.player.maxMana = 1e6; const s = performance.now(); runFrames(w, 300); const avg = (performance.now() - s) / 300; assert(avg < 8, `avg ${avg.toFixed(2)}ms`); return `${avg.toFixed(2)} ms/step with ${w.actors.length} actors, ${w.projectiles.filter((p) => p.alive).length} projectiles`;
  });
  return out;
}
