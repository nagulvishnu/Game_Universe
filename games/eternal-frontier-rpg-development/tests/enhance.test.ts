import { describe, expect, it } from "vitest";
import * as R from "../src/game/systems/rules";
import { emptyEnhancements, enhancementBonus, installTier, tierCost, unlockTree } from "../src/game/systems/enhance";

describe("bio-enhancements", () => {
  it("costs more points for each higher tier", () => {
    expect([0, 1, 2, 3].map(tierCost)).toEqual([1, 2, 3, 4]);
  });

  it("requires the tree to be unlocked first", () => {
    const s = emptyEnhancements();
    s.points = 5;
    expect(installTier(s, "strength")).toMatch(/locked/);
    unlockTree(s, "strength");
    expect(installTier(s, "strength")).toBeNull();
    expect(s.tiers.strength).toBe(1);
    expect(s.points).toBe(4);
  });

  it("does not install without enough points and stops at tier 4", () => {
    const s = emptyEnhancements();
    unlockTree(s, "reflexes");
    expect(installTier(s, "reflexes")).toMatch(/points/);
    s.points = 100;
    for (let i = 0; i < 6; i++) installTier(s, "reflexes");
    expect(s.tiers.reflexes).toBe(4);
  });

  it("adds combat stats to the derived stats", () => {
    const g = R.newGame();
    const before = R.derived(g);
    g.enhancements = emptyEnhancements();
    g.enhancements.points = 20;
    for (const id of ["strength", "shields"] as const) {
      unlockTree(g.enhancements, id);
      R.installEnhancement(g, id);
    }
    const after = R.derived(g);
    expect(after.attack).toBeGreaterThan(before.attack);
    expect(after.defense).toBeGreaterThan(before.defense);
  });

  it("gives an enhancement point for every level gained", () => {
    const g = R.newGame();
    const before = g.enhancements?.points ?? 0;
    R.grantXp(g, 1_000_000);
    expect(g.enhancements!.points).toBe(before + (g.player.level - 1));
    expect(enhancementBonus(undefined)).toEqual({ attack: 0, speed: 0, crit: 0, defense: 0, luck: 0 });
  });

  it("unlocks a tree from a quest reward once", () => {
    const g = R.newGame();
    expect(R.unlockEnhancement(g, "senses")).toBe(true);
    expect(R.unlockEnhancement(g, "senses")).toBe(false);
    expect(g.enhancements!.unlocked).toEqual(["senses"]);
  });
});
