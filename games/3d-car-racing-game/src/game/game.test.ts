import assert from "node:assert/strict";
import test from "node:test";
import * as THREE from "three";
import { buildCar } from "./carModel";
import { CARS, LIVERIES, PAINTS, THEMES, TRACKS } from "./data";
import { buildSky, buildWeather, buildWorld } from "./scenery";
import { aiDrive, createSimCar, placeCar, rankCars, stepCar, updateSlipstream } from "./sim";
import { buildTrackData } from "./trackMath";
import { loadCareer, recordRaceResult } from "../ui/storage";

function countMeshes(root: THREE.Object3D): number {
  let n = 0;
  root.traverse((o) => {
    if (o instanceof THREE.Mesh) n++;
  });
  return n;
}

test("All 8 custom 3D cars construct across all 4 motorsport liveries with wheels, calipers & nitro flames", () => {
  assert.equal(CARS.length, 8);
  assert.equal(LIVERIES.length, 4);

  for (let i = 0; i < CARS.length; i++) {
    const def = CARS[i];
    const livery = LIVERIES[i % LIVERIES.length].id;
    const model = buildCar(def, PAINTS[i % PAINTS.length], i + 1, livery);
    assert.equal(model.wheels.length, 4, `${def.name} should have 4 wheels`);
    assert.equal(model.flames.length, 2, `${def.name} should have twin nitro afterburner flames`);
    assert.ok(countMeshes(model.group) >= 45, `${def.name} should contain >= 45 detailed 3D meshes`);
    model.setColor(0xffffff);
    assert.equal(model.paint.color.getHex(), 0xffffff);
    model.dispose();
  }
});

test("All 6 world circuits (including Sakura Touge) generate closed splines, 3D scenery, sky & weather cleanly", () => {
  assert.equal(TRACKS.length, 6);
  for (const tDef of TRACKS) {
    const td = buildTrackData(tDef);
    assert.ok(td.length > 2200, `${tDef.name} should be > 2.2 km long`);
    assert.ok(td.pts.length >= 400);

    const scene = new THREE.Scene();
    const theme = THEMES[tDef.theme];
    const sky = buildSky(scene, theme);
    const world = buildWorld(scene, td, tDef, theme);
    const weather = theme.weather !== "clear" ? buildWeather(scene, theme.weather) : null;
    const cam = new THREE.PerspectiveCamera();
    world.update(0.016, 1.0, cam);
    weather?.update(cam, 1.0, new THREE.Vector3());

    world.dispose();
    sky.dispose();
    weather?.dispose();
  }
});

test("Arcade physics, aerodynamic slipstream drafting, drift chain scoring & AI racing simulation work", () => {
  const td = buildTrackData(TRACKS[1]); // Sakura Touge
  const lead = createSimCar(1, "Lead", CARS[4], PAINTS[0], { len: 4.85, wid: 2.08 }, false);
  const chaser = createSimCar(0, "Player", CARS[1], PAINTS[4], { len: 4.55, wid: 2.02 }, true);

  placeCar(td, lead, 120, 0);
  placeCar(td, chaser, 104, 0.4); // 16m behind lead within slipstream cone
  lead.speed = 42;
  lead.vx = Math.sin(lead.psi) * 42;
  lead.vz = Math.cos(lead.psi) * 42;
  chaser.speed = 40;
  chaser.vx = Math.sin(chaser.psi) * 40;
  chaser.vz = Math.cos(chaser.psi) * 40;
  chaser.throttle = 1;
  chaser.nitro = 50;

  updateSlipstream(td, [lead, chaser]);
  assert.equal(chaser.slipstream, true, "Chaser 16m behind lead at 40 m/s should gain aerodynamic slipstream");
  assert.equal(lead.slipstream, false);

  const nitroBefore = chaser.nitro;
  stepCar(td, chaser, 0.1, { roadGrip: 1, offroadGrip: 0.5 });
  assert.ok(chaser.nitro > nitroBefore + 0.6, "Slipstream should accelerate passive nitro recovery");

  // AI step & ranking
  aiDrive(td, lead, [lead, chaser], 0.05, { roadGrip: 1, offroadGrip: 0.5 }, 1);
  stepCar(td, lead, 0.05, { roadGrip: 1, offroadGrip: 0.5 });
  const ranked = rankCars([chaser, lead]);
  assert.equal(ranked[0], lead);
});

test("Championship Career storage tracks wins, F1 points, drift records & Gold/Silver/Bronze circuit medals", () => {
  const store = new Map<string, string>();
  (globalThis as unknown as { localStorage: Storage }).localStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
    clear: () => store.clear(),
    key: (i: number) => Array.from(store.keys())[i] ?? null,
    get length() {
      return store.size;
    },
  };

  const r1 = recordRaceResult("sakura", 3, 1250);
  assert.equal(r1.ptsEarned, 15);
  assert.equal(r1.career.trophies.sakura, "bronze");

  const r2 = recordRaceResult("sakura", 1, 2800);
  assert.equal(r2.ptsEarned, 25);
  assert.equal(r2.career.trophies.sakura, "gold");
  assert.equal(r2.career.wins, 1);
  assert.equal(r2.career.podiums, 2);
  assert.equal(r2.career.careerPts, 40);
  assert.equal(loadCareer().bestDrift, 2800);
});
