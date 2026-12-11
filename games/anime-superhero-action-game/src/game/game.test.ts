import { describe, it } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { HERO, SUITS, UPGRADES, ENEMY_INFO, xpNeeded } from "../data";
import { buildChar, buildCivilian, animate, SHADOW_NAMES } from "./rig";
import { buildCity, env, districtOf } from "./world";
import { MISSIONS, missionState } from "./missions";
import { useGame } from "../store";

describe("HERO CITY v2.0 — 3D Toon Heroes, Suits, Villains, Open-World City & Progression Suite", () => {
  it("builds Kairo & Ryujin across all 3 sculpted 3D suits with dynamic animations and hit-flash", () => {
    for (const heroId of ["kairo", "ryujin"] as const) {
      assert.equal(SUITS[heroId].length, 3);
      assert.ok(HERO[heroId].abilities.length >= 5);
      for (const suit of SUITS[heroId]) {
        const rig = buildChar(heroId, suit.id);
        assert.ok(rig.mats.length >= 6, `${heroId} suit ${suit.name} should create toon materials`);
        assert.ok(rig.upd.length >= 2, `${heroId} suit ${suit.name} should register dynamic cloth/halo updaters`);
        for (const mode of ["idle", "run", "fly", "hover", "atk", "charge", "victory"]) {
          animate(rig, { mode, spd: 0.85, kind: 2, p: 0.4, t: 1.5 }, 0.016);
        }
        rig.flash(0.75);
        rig.flash(0);
      }
    }
  });

  it("builds all 7 enemy archetypes, all 3 supervillain bosses, all 9 shadow allies, and civilians", () => {
    for (const kind of Object.keys(ENEMY_INFO)) {
      const r = buildChar(kind);
      assert.ok(r.root.children.length > 0, `enemy ${kind} should build humanoid hierarchy`);
      animate(r, { mode: "atk", kind: 0, p: 0.4, t: 0.8 }, 0.016);
    }
    for (const boss of ["titan", "reaper", "zero"]) {
      const r = buildChar(boss);
      assert.ok(r.scale > 1.3, `boss ${boss} should be scaled larger than standard enemies`);
      animate(r, { mode: "roar", t: 1.2 }, 0.016);
    }
    for (const shKey of Object.keys(SHADOW_NAMES)) {
      const sh = buildChar(`sh_${shKey}`);
      assert.ok(sh.mats.length > 0, `shadow summon sh_${shKey} should use ghost toon materials`);
    }
    const civ = buildCivilian();
    assert.ok(civ.body.children.length >= 6);
  });

  it("generates the 3D Hero City districts, skyscrapers, rooftop orbs, and underground boss arena headlessly", () => {
    const root = new THREE.Group();
    buildCity(root);
    assert.ok(root.children.length >= 10, "city should populate buildings, roads, lamps, trees, and arena");
    assert.ok(env.orbSpots.length >= 30, "city should compute rooftop golden orb coordinates");
    assert.equal(districtOf(0, 0), "downtown");
  });

  it("manages XP levelling, upgrade purchases, suit persistence, and mission gating", () => {
    const st = useGame.getState();
    st.resetProgress();
    st.setSuit("kairo", 2);
    st.setSuit("ryujin", 1);
    assert.equal(useGame.getState().suits.kairo, 2);
    assert.equal(useGame.getState().suits.ryujin, 1);

    const leveled = st.addXp(xpNeeded(1) + 20);
    assert.equal(leveled, true);
    assert.equal(useGame.getState().level, 2);
    assert.equal(useGame.getState().points, 1);

    st.buyUpgrade(UPGRADES[0].id);
    assert.equal(useGame.getState().upgrades[UPGRADES[0].id], 1);
    assert.equal(useGame.getState().points, 0);

    assert.ok(MISSIONS.length >= 8, "campaign should expose missions & boss encounters");
    assert.equal(missionState(MISSIONS[0]), "available");
  });
});
