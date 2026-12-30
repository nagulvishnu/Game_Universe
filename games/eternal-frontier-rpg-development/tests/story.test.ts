import { describe, expect, it } from "vitest";
import { PROLOGUE, PROLOGUE_END } from "../src/game/data/story";
import { migrate, newGame, SAVE_VERSION } from "../src/game/systems/rules";

describe("opening story", () => {
  it("has scenes with a speaker and text, and ends with Zephyr joining", () => {
    expect(PROLOGUE.length).toBeGreaterThanOrEqual(8);
    for (const s of PROLOGUE) {
      expect(s.speaker.length).toBeGreaterThan(0);
      expect(s.text.length).toBeGreaterThan(20);
    }
    expect(PROLOGUE.some((s) => s.speaker === "Zephyr")).toBe(true);
    expect(PROLOGUE_END).toBe(PROLOGUE.length);
  });

  it("names the hero Raido and his father Dr. Voss", () => {
    expect(PROLOGUE[0].text).toContain("RAIDO VOSS");
    expect(PROLOGUE.some((s) => s.text.includes("Dr. Voss"))).toBe(true);
  });

  it("is not seen in a new game, and saves with progress skip it when migrated", () => {
    expect(newGame("Raido").world.introSeen).toBeFalsy();
    expect(SAVE_VERSION).toBe(4);
    const base = newGame("Raido");
    const old = migrate({ ...base, version: 3, playTime: 500 })!;
    expect(old.world.introSeen).toBe(true);
    const fresh = migrate({ ...base, version: 3, playTime: 0 })!;
    expect(fresh.world.introSeen).toBeFalsy();
  });
});
