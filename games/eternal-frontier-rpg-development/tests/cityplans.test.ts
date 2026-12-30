import { describe, expect, it } from "vitest";
import { LOCATIONS } from "../src/game/world/locations";
import { settlementLayout, buildSettlement } from "../src/game/render/structures";
import { createSettlementNpcs } from "../src/game/systems/npcs";

const CITIES = LOCATIONS.filter((l) => l.kind === "city");

describe("city plans", () => {
  it("gives the named cities their unique plans", () => {
    const style = (id: string) => settlementLayout(LOCATIONS.find((l) => l.id === id)!).style;
    expect(style("city-port-helix")).toBe("harbour");
    expect(style("city-tidewatch")).toBe("harbour");
    expect(style("city-solene-dome")).toBe("oasis");
    expect(style("city-icerail-station")).toBe("citadel");
    expect(style("city-skyrest-platform")).toBe("floating");
    expect(style("city-greenmoor-depot")).toBe("forest");
    expect(style("city-relay-haven")).toBe("market");
  });

  it("builds every city without errors", () => {
    for (const c of CITIES) {
      const s = buildSettlement(c);
      expect(s.group.children.length).toBeGreaterThan(0);
    }
  });

  it("gives every city a named resident with a line", () => {
    for (const c of CITIES) {
      if (c.id === "hearthvale") continue;
      const named = createSettlementNpcs(c).filter((n) => n.line);
      expect(named.length, c.id).toBe(1);
      expect(named[0].name.length).toBeGreaterThan(2);
    }
  });
});
