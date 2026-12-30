import { describe, expect, it } from "vitest";
import { ITEMS } from "../src/game/data/items";

const APPROVED = {
  pulse: ["Pulse Carbine", "Arc Rifle", "Plasma Lance", "Singularity Rail"],
  blade: ["Monofilament Knife", "Plasma Blade", "Shock Cleaver", "Void Edge"],
  sidearm: ["Compact Pistol", "Recoil Pistol", "Ion Revolver", "Null Caster"],
  exo: ["Field Vest", "Reactive Plate", "Exo-frame", "Aegis Suit"],
  gadgets: ["Med-injector", "Shock Grenade", "EMP Charge"],
  serum: ["Stim", "Adrenal Serum", "Neural Booster", "Nanite Core"],
};

describe("approved tech item list", () => {
  it("has every approved item", () => {
    const names = new Set([...ITEMS.values()].map((i) => i.name));
    for (const list of Object.values(APPROVED)) for (const name of list) expect(names.has(name), name).toBe(true);
  });

  it("makes the approved energy weapons energy-flagged", () => {
    for (const name of ["Plasma Lance", "Singularity Rail", "Plasma Blade", "Shock Cleaver", "Void Edge", "Null Caster", "Ion Revolver"]) {
      const item = [...ITEMS.values()].find((i) => i.name === name)!;
      expect(item.energy, name).toBe(true);
    }
  });

  it("gives the area gadgets a blast effect", () => {
    expect(ITEMS.get("shock_grenade")!.effect?.blast?.radius).toBeGreaterThan(0);
    expect(ITEMS.get("emp_charge")!.effect?.blast?.damage).toBeGreaterThan(0);
  });
});
