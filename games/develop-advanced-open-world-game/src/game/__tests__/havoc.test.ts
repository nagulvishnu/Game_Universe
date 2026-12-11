import { describe, it } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import {
  DISTRICTS,
  FIXERS,
  GARAGE_KINDS,
  MISSIONS,
  SYNDICATE_DOSSIER,
  UPGRADES,
  VEHICLES,
  WEAPONS,
  WEAPON_ORDER,
  districtAt,
  districtById,
} from "../data";
import { buildPed, buildPickupMesh, buildVehicle, buildWeaponMesh } from "../models";
import { buildCity } from "../city";

describe("HAVOC CITY v2.0.0 — Districts, Fleet, Arsenal & Syndicate Data", () => {
  it("registers all 6 districts including Aegis Skyport and resolves spatial coordinates", () => {
    assert.equal(DISTRICTS.length, 6);
    const skyport = districtById("skyport");
    assert.equal(skyport.name, "Aegis Skyport");
    assert.equal(districtAt(182, -182), "skyport");
    assert.equal(districtAt(0, 0), "downtown");
    assert.equal(districtAt(156, 156), "industrial");
    assert.equal(districtAt(-156, -156), "suburb");
  });

  it("registers 12 vehicles (including Vortex X-1 Hypercar) and 7 weapons (including Gauss Railgun)", () => {
    assert.equal(GARAGE_KINDS.length, 12);
    assert.ok(GARAGE_KINDS.includes("hypercar"));
    assert.equal(VEHICLES.hypercar.name, "Vortex X-1");
    assert.ok(VEHICLES.hypercar.maxSpeed >= 70);

    assert.equal(WEAPON_ORDER.length, 7);
    assert.equal(WEAPON_ORDER[6], "railgun");
    assert.equal(WEAPONS.railgun.name, "Gauss Railgun");
    assert.equal(WEAPONS.railgun.slot, 7);
    assert.ok(WEAPONS.railgun.damage >= 150);
  });

  it("defines 12 contracts, 10 upgrades, 5 Syndicate Fixers, and 6 Faction Dossiers", () => {
    assert.equal(MISSIONS.length, 12);
    assert.ok(MISSIONS.some((m) => m.id === "blackout" && m.district === "skyport"));
    assert.ok(MISSIONS.some((m) => m.id === "railstorm" && m.district === "industrial"));

    assert.equal(UPGRADES.length, 10);
    assert.ok(UPGRADES.some((u) => u.id === "empCapacitor"));
    assert.ok(UPGRADES.some((u) => u.id === "stealthTransponder"));

    assert.equal(FIXERS.length, 5);
    for (const fx of FIXERS) {
      assert.ok(MISSIONS.some((m) => m.id === fx.missionId), `Fixer ${fx.id} references valid mission`);
    }
    assert.equal(SYNDICATE_DOSSIER.length, 6);
  });
});

describe("HAVOC CITY v2.0.0 — Headless 3D Models & Procedural City", () => {
  it("builds 3D meshes for all 12 vehicles, all weapons, Fixer rigs, and pickups", () => {
    for (const kind of GARAGE_KINDS) {
      const built = buildVehicle(kind);
      assert.ok(built.group.children.length > 0, `Vehicle ${kind} has 3D geometry`);
    }
    assert.equal(buildWeaponMesh("fists"), null);
    for (const wid of WEAPON_ORDER) {
      if (wid === "fists") continue;
      const mesh = buildWeaponMesh(wid);
      assert.ok(mesh && mesh.children.length > 0, `Weapon ${wid} has 3D geometry`);
    }
    const fixerRig = buildPed({
      shirt: "#0b2d2b",
      pants: "#161a20",
      skin: "#d19b72",
      hair: "#00f5d4",
      bandana: "#00f5d4",
      vest: "#10151c",
    });
    assert.ok(fixerRig.group.children.length >= 4);
    const pickup = buildPickupMesh("skill");
    assert.ok(pickup.children.length >= 2);
  });

  it("generates the complete 3D procedural city including Aegis Skyport colliders", () => {
    const scene = new THREE.Scene();
    const city = buildCity(scene);
    assert.ok(city.group.children.length > 20);
    assert.ok(city.colliders.length > 60);
    assert.equal(typeof city.garage.x, "number");
    assert.equal(typeof city.hospital.z, "number");
  });
});
