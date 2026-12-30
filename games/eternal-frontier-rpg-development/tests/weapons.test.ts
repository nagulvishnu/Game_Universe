import { describe, expect, it } from "vitest";
import { ITEMS, type WeaponType } from "../src/game/data/items";
import { newGame } from "../src/game/systems/rules";

const NEW_TYPES: WeaponType[] = ["katana", "hammer", "pistol", "rifle"];
const ENERGY = ["laser_katana", "laser_sword", "energy_hammer", "plasma_spear", "arc_rifle", "plasma_greatblade", "shock_knife"];

describe("weapons", () => {
  it("has an item for each new weapon type", () => {
    for (const type of NEW_TYPES) {
      const found = [...ITEMS.values()].filter((i) => i.kind === "weapon" && i.weapon === type);
      expect(found.length, type).toBeGreaterThan(0);
    }
  });

  it("gives the advanced tech versions the energy flag", () => {
    for (const id of ENERGY) {
      const item = ITEMS.get(id);
      expect(item, id).toBeDefined();
      expect(item!.energy, id).toBe(true);
    }
  });

  it("keeps the classic steel weapons without the energy flag", () => {
    for (const id of ["katana_steel", "forge_hammer", "combat_spear", "pulse_pistol", "pulse_rifle"]) {
      expect(ITEMS.get(id)!.energy, id).toBeFalsy();
    }
  });

  it("adds a scoped sniper rifle that is a ranged rare weapon", () => {
    const sniper = ITEMS.get("sniper_rifle");
    expect(sniper?.weapon).toBe("sniper");
    expect(sniper?.rarity).toBe("rare");
    expect(sniper?.level).toBe(12);
    expect(sniper?.description).toMatch(/scope/i);
    expect(sniper?.energy).toBeFalsy();
  });

  it("gives the hero a holstered pulse pistol at the start", () => {
    const data = newGame("Raido");
    expect(data.equipment.weapon?.id).toBe("pulse_pistol");
  });
});
