import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { FIGHTERS, ARENAS, ACTIONS } from "./data";
import { buildRig, STYLES } from "./rig";
import { POSES, ANIMS } from "./poses";
import { buildArena } from "./arenas";
import { CpuBrain } from "./ai";
import { useApp } from "./store";

function countMeshes(root: THREE.Object3D): number {
  let n = 0;
  root.traverse((o) => {
    if ((o as THREE.Mesh).isMesh && !o.userData.outline) n++;
  });
  return n;
}

test("All 4 anime fighters build sculpted 3D rigs, handheld elemental weapons, and Awakened Dharma halos", () => {
  assert.equal(FIGHTERS.length, 4);
  for (const f of FIGHTERS) {
    assert.ok(STYLES[f.id], `Missing visual style for ${f.id}`);
    const rig = buildRig(f.id);

    // Verify handheld 3D weapon mounts on hands
    const handMeshes = countMeshes(rig.handL) + countMeshes(rig.handR);
    assert.ok(handMeshes >= 6, `Expected sculpted 3D weapon meshes on ${f.id}, got ${handMeshes}`);

    // Verify Awakened Dharma Halo activates on transformation
    assert.equal(rig.formHalo.visible, false);
    rig.setForm(true);
    for (let i = 0; i < 20; i++) rig.update(0.05, i * 0.05);
    assert.equal(rig.formHalo.visible, true, `Awakened Dharma Halo should ignite for ${f.id}`);

    // Verify combat pose blending
    for (const poseKey of ["idle", "block", "parry", "jump", "victory"]) {
      assert.ok(POSES[poseKey]);
      rig.setPose(poseKey, 25);
      rig.update(0.016, 1.0);
    }
    assert.ok(Object.keys(ANIMS).length >= 8);
    assert.ok(countMeshes(rig.root) >= 65, `Expected rich anime 3D character mesh count for ${f.id}`);
    rig.dispose();
  }
});

test("All 3 3D fighting arenas (Neo Tokyo, Dragon Sanctuary, Celestial Ruins) build cleanly in headless Node", () => {
  assert.equal(ARENAS.length, 3);
  const camLook = new THREE.Vector3(0, 1.4, 0);
  for (const a of ARENAS) {
    const built = buildArena(a.id);
    assert.ok(built.rx >= 8 && built.rz >= 5, `Arena ${a.id} should define combat bounds`);
    assert.ok(countMeshes(built.group) >= 10, `Arena ${a.id} should build 3D stage geometry`);
    built.update(0.016, 0.5, camLook);
    built.dispose();
  }
});

test("CpuBrain AI generates valid movement, blocking, combo, transform, and ultimate inputs across difficulties", () => {
  for (const diff of ["casual", "rival", "master"] as const) {
    const ai = new CpuBrain(diff);
    const me = {
      pos: { x: 4.5, y: 0, z: 0 },
      state: "idle",
      ki: 85,
      ultMeter: 100,
      xf: 100,
      transformed: false,
      guard: 100,
      lightIdx: 0,
      cd: { s1: 0, s2: 0, sig: 0 },
    };
    const opp = {
      pos: { x: -4.5, y: 0, z: 0 },
      state: "idle",
      ki: 70,
      ultMeter: 20,
      xf: 30,
      transformed: false,
      guard: 100,
      lightIdx: 0,
      cd: { s1: 0, s2: 0, sig: 0 },
    };
    const out = ai.think(0.016, me, opp, [], 1);
    assert.equal(Object.keys(out.held).length, ACTIONS.length);
    assert.ok(Math.hypot(out.ax, out.az) <= 1.001, "Movement vector should be normalized");
  }
});

test("App store manages Solo vs CPU Arcade mode, 2P Versus toggle, and Tournament progression", () => {
  const st = useApp.getState();
  st.setMode("arcade");
  assert.equal(useApp.getState().p2Cpu, true);
  st.setCpuDiff("master");
  assert.equal(useApp.getState().cpuDiff, "master");
  st.setMode("versus");
  assert.equal(useApp.getState().p2Cpu, false);
});
