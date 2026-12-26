// Renders the whole R3F scene through @react-three/test-renderer (no GPU) to catch component runtime errors.
import { advance, createRoot, extend } from "@react-three/fiber";
import React from "react";
import * as THREE from "three";

const ctx2d = new Proxy({}, { get: (_t, k) => (k === "createRadialGradient" || k === "createLinearGradient" ? () => ({ addColorStop() {} }) : k === "measureText" ? () => ({ width: 10 }) : () => {}), set: () => true });
extend(THREE as any);
const deep = (): any => new Proxy(function () {}, { get: (_t, k) => (k === "then" ? undefined : k === Symbol.toPrimitive ? () => 0 : deep()), apply: () => deep(), set: () => true });
const fakeGL = () => { const g: any = deep(); return new Proxy({ render() {}, setSize() {}, setPixelRatio() {}, dispose() {}, setClearColor() {}, domElement: { addEventListener() {}, removeEventListener() {}, style: {}, getContext: () => null }, shadowMap: { enabled: false, type: 0 }, xr: { addEventListener() {}, removeEventListener() {}, enabled: false, isPresenting: false, setAnimationLoop() {} }, outputColorSpace: "srgb", toneMapping: 0, info: { render: { calls: 0 } }, capabilities: { maxTextureSize: 4096 }, getContext: () => ({}), setClearAlpha() {}, compile() {}, setRenderTarget() {}, getRenderTarget: () => null, getPixelRatio: () => 1 }, { get: (t: any, k) => (k in t ? t[k] : g[k]), set: (t: any, k, v) => { t[k] = v; return true; } }); };
async function main() {
  console.log("start"); const { Match } = await import("../src/game/runtime"); console.log("runtime loaded");
  const { SceneContents } = await import("../src/render/World3D");
  const { ENEMIES, BOSSES } = await import("../src/game/data/enemies");
  const { getEngine } = await import("../src/game/engine/fusion");
  (globalThis as unknown as { document: unknown }).document = { createElement: () => ({ width: 64, height: 64, getContext: () => ctx2d, style: {}, setAttribute() {}, addEventListener() {}, removeEventListener() {} }), addEventListener() {}, removeEventListener() {}, pointerLockElement: null };
  const errors: string[] = [];
  const origErr = console.error; console.error = (...a: unknown[]) => { errors.push(a.map((x: any) => (x && x.stack ? x.stack : String(x))).join(" ").slice(0, 900)); };
  for (const arena of ["ember", "frozen", "storm", "verdant", "rift", "nexus", "cavern", "celestial"]) {
    const match = new Match({ mode: "survival", arena });
    const w = match.world;
    ENEMIES.forEach((e, i) => w.spawnEnemy(e.id, ["fire", "ice", "nature", "shadow"][i % 4], Math.cos(i) * 10, Math.sin(i) * 10 - 5, { elite: i % 3 === 0 }));
    w.spawnBoss(BOSSES[0], 0, -15);
    const tex = new THREE.Texture();
    const canvas: any = { width: 800, height: 600, style: {}, addEventListener() {}, removeEventListener() {}, getContext: () => null, setPointerCapture() {}, releasePointerCapture() {}, clientWidth: 800, clientHeight: 600, getBoundingClientRect: () => ({ left: 0, top: 0, width: 800, height: 600 }) };
    const root = createRoot(canvas);
    await root.configure({ gl: fakeGL() as any, frameloop: "never", size: { width: 800, height: 600, top: 0, left: 0 }, dpr: 1, shadows: false, events: undefined as any });
    const store: any = await root.render(<SceneContents match={match} tex={tex} arenaKey={w.arenaKey} />);
    let clock = 0;
    const eng = getEngine();
    // cast every spell of several elements to exercise every visual path
    const ids = ["fire", "water", "earth", "lightning", "ice", "nature", "light", "time", "arcane", "steam", "magma", "singularity", "genesis"];
    let i = 0;
    for (let f = 0; f < 200; f++) {
      if (f % 6 === 0) {
        const el = eng.get(ids[(i++) % ids.length])!; const kit = el.kit; const spells = [kit.primary, kit.alt, kit.aoe, kit.utility, kit.ultimate];
        w.player.mana = w.player.maxMana; w.player.ult = 100; w.player.cds = {}; w.player.slots[0] = el.id; w.player.active = 0;
        w.input.primary = false; w.tryCast(w.player, spells[f % 5], { silent: true });
      }
      clock += 16.7; advance(clock, true); await new Promise((res) => setTimeout(res, 0));
      match.handleEvents();
    }
    let meshes = 0, inst = 0, lights = 0, sprites = 0; store.getState().scene.traverse((o: any) => { if (o.isMesh) meshes++; if (o.isInstancedMesh) inst += o.count; if (o.isLight) lights++; if (o.isSprite) sprites++; }); console.log("scene: meshes", meshes, "instances", inst, "lights", lights, "sprites", sprites); root.unmount();
    console.log("OK arena", arena, "actors", w.actors.length, "proj", w.projectiles.filter((p) => p.alive).length, "zones", w.zones.length);
  }
  console.error = origErr;
  const real = errors.filter((e) => !/act\(|not wrapped|IS_REACT_ACT/i.test(e));
  if (real.length) { console.log("console.error:", real.slice(0, 8)); process.exit(1); }
  process.exit(0);
}
main().catch((e) => { console.error("FAIL", e); process.exit(1); });
