import { describe, expect, it } from "vitest";
import { ITEMS, RECIPES } from "../src/game/data/items";
import { QUESTS } from "../src/game/data/quests";
import { BOSSES, SPECIES } from "../src/game/data/species";
import * as R from "../src/game/systems/rules";
import { LOCATION_BY_ID } from "../src/game/world/locations";

describe("progression", () => {
  it("levels up with rising thresholds and awards points", () => {
    const g = R.newGame();
    expect(R.grantXp(g, R.xpToNext(1) + R.xpToNext(2))).toBe(2);
    expect(g.player.level).toBe(3);
    expect(g.player.points).toBe(2 * R.POINTS_PER_LEVEL);
    expect(R.xpToNext(10)).toBeGreaterThan(R.xpToNext(9) * 1.1);
  });
  it("attributes change derived stats", () => {
    const g = R.newGame();
    g.player.points = 1;
    const before = R.derived(g).attack;
    expect(R.spendPoint(g, "strength")).toBe(true);
    expect(R.derived(g).attack).toBe(before + 2);
    expect(R.spendPoint(g, "strength")).toBe(false);
  });
  it("devalues trivial kills", () => {
    expect(R.killXp(3, 20)).toBeLessThan(R.killXp(3, 3) / 4);
  });
  it("applies defense and criticals", () => {
    expect(R.computeDamage(100, 1, 60, 0, 150, 0.5)).toEqual({ amount: 50, crit: false });
    expect(R.computeDamage(100, 1, 0, 100, 200, 0)).toEqual({ amount: 200, crit: true });
  });
});

describe("inventory and crafting", () => {
  it("stacks materials but not equipment", () => {
    const g = R.newGame();
    R.addItem(g, "iron_ore", 3);
    R.addItem(g, "iron_ore", 2);
    R.addItem(g, "iron_helm", 2);
    expect(g.inventory.filter((s) => s.id === "iron_ore")).toHaveLength(1);
    expect(g.inventory.filter((s) => s.id === "iron_helm")).toHaveLength(2);
    expect(R.removeItem(g, "iron_ore", 6)).toBe(false);
    expect(R.removeItem(g, "iron_ore", 5)).toBe(true);
  });
  it("equips, swaps and enforces level requirements", () => {
    const g = R.newGame();
    const spear = g.inventory.find((s) => s.id === "combat_spear")!;
    expect(R.equip(g, spear.uid)).toMatch(/level/);
    g.player.level = 5;
    expect(R.equip(g, spear.uid)).toBeNull();
    expect(g.equipment.weapon!.id).toBe("combat_spear");
    expect(R.countItem(g, "pulse_pistol")).toBe(1);
  });
  it("crafts only with materials and the right station", () => {
    const g = R.newGame();
    expect(R.craft(g, "r_twin_fang", false)).toMatch(/forge/);
    expect(R.craft(g, "r_twin_fang", true)).toMatch(/materials/);
    R.addItem(g, "circuit_board", 4);
    R.addItem(g, "iron_ore", 2);
    expect(R.craft(g, "r_twin_fang", true)).toBeNull();
    expect(R.countItem(g, "twin_fang")).toBe(1);
    expect(R.countItem(g, "circuit_board")).toBe(0);
  });
  it("upgrades, wears and repairs gear", () => {
    const g = R.newGame();
    const sword = g.equipment.weapon!;
    R.addItem(g, "iron_ore", 2);
    g.player.gold = 1000;
    const attack = R.derived(g).attack;
    expect(R.upgrade(g, sword)).toBeNull();
    expect(R.derived(g).attack).toBeGreaterThan(attack);
    R.wear(sword, 500);
    expect(R.derived(g).attack).toBeLessThan(attack);
    expect(R.repairAll(g)).toBe(true);
    expect(sword.durability).toBe(100);
  });
});

describe("quests", () => {
  it("only counts a hand-in after the work is done, then pays out once", () => {
    const g = R.newGame();
    R.acceptQuest(g, "m1");
    R.progressQuests(g, "talk", "elder");
    expect(R.collectCompleted(g)).toHaveLength(0);
    for (let i = 0; i < 3; i++) R.progressQuests(g, "kill", "forest_wolf");
    R.progressQuests(g, "talk", "elder");
    expect(R.collectCompleted(g).map((c) => c.quest.id)).toEqual(["m1"]);
    expect(g.quests.done).toContain("m1");
    expect(R.availableQuests(g, "elder").map((q) => q.id)).toContain("m2");
  });
  it("credits earlier discoveries", () => {
    const g = R.newGame();
    g.world.discovered.push("mossroot");
    R.acceptQuest(g, "m2");
    expect(g.quests.active[0].progress[0]).toBe(1);
  });
  it("generates repeatable guild bounties", () => {
    expect(R.questDef("hunt|forest_wolf|3|3")?.objectives[0].count).toBe(3);
  });
});

describe("saves", () => {
  it("migrates old records and rejects junk or future versions", () => {
    const old = { ...R.newGame("Vet"), version: 1 } as unknown as Record<string, unknown>;
    delete (old.world as Record<string, unknown>).waystones;
    const migrated = R.migrate(old)!;
    expect(migrated.version).toBe(R.SAVE_VERSION);
    expect(migrated.world.waystones).toContain("hearthvale");
    expect(R.migrate(null)).toBeNull();
    expect(R.migrate({ player: {} })).toBeNull();
    expect(R.migrate({ ...R.newGame(), version: 99 })).toBeNull();
  });
});

describe("content integrity", () => {
  const creatures = [...SPECIES, ...BOSSES];
  it("every drop, recipe and reward refers to a real item", () => {
    for (const s of creatures) for (const d of s.drops) expect(ITEMS.has(d), d).toBe(true);
    for (const r of RECIPES) for (const [id] of [...r.needs, [r.out]]) expect(ITEMS.has(id as string), String(id)).toBe(true);
    for (const q of QUESTS) for (const [id] of q.rewards.items ?? []) expect(ITEMS.has(id), id).toBe(true);
  });
  it("every recipe ingredient can actually be obtained", () => {
    const gathered = ["sunleaf", "frostbloom", "sandroot", "tidepearl", "emberbloom", "glowcap", "skypetal", "iron_ore", "silver_ore", "sunstone", "emberite", "mana_crystal", "starsilver", "hardwood", "ancient_bark"];
    const sources = new Set([...gathered, ...creatures.flatMap((s) => s.drops)]);
    for (const r of RECIPES) for (const [id] of r.needs) expect(sources.has(id), id).toBe(true);
  });
  it("quest targets exist", () => {
    for (const q of QUESTS)
      for (const o of q.objectives) {
        if (o.target === "any") continue;
        if (o.type === "discover" || o.type === "dungeon") expect(LOCATION_BY_ID.has(o.target)).toBe(true);
        if (o.type === "deliver") expect(LOCATION_BY_ID.has(o.target.split(":")[0])).toBe(true);
        if (o.type === "kill") expect(creatures.some((s) => s.id === o.target)).toBe(true);
        if (o.type === "boss") expect(BOSSES.some((s) => s.id === o.target)).toBe(true);
      }
  });
});
