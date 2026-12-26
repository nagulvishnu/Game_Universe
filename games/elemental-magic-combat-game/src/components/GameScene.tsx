import { Component, useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Bloom, EffectComposer, Vignette } from "@react-three/postprocessing";
import * as THREE from "three";
import { Arena } from "./Arena";
import { FighterView } from "./FighterView";
import { World, flushCounters } from "../game/world";
import { buildHud, createGame, useGameUi } from "../game/modes";
import { input } from "../game/input";
import { useStore } from "../game/store";
import { audio } from "../game/audio";
import { HUD } from "./HUD";

const V = THREE.Vector3;

class FxBoundary extends Component<{ children: ReactNode }, { err: boolean }> {
  state = { err: false };
  static getDerivedStateFromError() { return { err: true }; }
  componentDidCatch() { /* fall back to plain rendering */ }
  render() { return this.state.err ? null : this.props.children; }
}

function Fighters({ world }: { world: World }) {
  const [ver, setVer] = useState(world.version);
  const { camera } = useThree();
  useFrame(() => { if (world.version !== ver) setVer(world.version); });
  return <>{world.fighters.map((f) => <FighterView key={f.id} f={f} camera={camera} />)}</>;
}

function Loop({ world, shared }: { world: World; shared: boolean }) {
  const { camera, size, gl } = useThree();
  const cam = useRef({ pos: new V(0, 14, 16), look: new V(0, 1, 0), yaw: Math.PI, init: false, dist: 20 });
  const hudT = useRef(0);
  const shakeSetting = useStore((s) => s.profile.settings.shake);
  useEffect(() => { world.camFwd.set(0, 0, -1); }, [world]);
  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    const ui = useGameUi.getState();
    world.paused = ui.paused;
    const C = cam.current;
    // camera forward used for input BEFORE updating the world
    world.camFwd.set(Math.sin(C.yaw), 0, Math.cos(C.yaw));
    if (!ui.paused) {
      world.update(rawDt);
      world.vfx.update(dt, camera, size.height * gl.getPixelRatio());
    }
    input.endFrame();
    const players = world.fighters.filter((f) => f.kind === "player");
    if (shared) {
      const pts: THREE.Vector3[] = world.fighters.filter((f) => f.alive || f.kind === "player").map((f) => f.pos);
      world.projs.forEach((p) => { if (p.scale > 1.3 || p.waveW) pts.push(p.pos); });
      let minX = 1e9, maxX = -1e9, minZ = 1e9, maxZ = -1e9;
      pts.forEach((p) => { minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x); minZ = Math.min(minZ, p.z); maxZ = Math.max(maxZ, p.z); });
      if (!pts.length) { minX = maxX = minZ = maxZ = 0; }
      const cx = (minX + maxX) / 2, cz = (minZ + maxZ) / 2;
      const dist = Math.min(40, Math.max(15, 9.5 + (maxX - minX) * 0.74 + (maxZ - minZ) * 0.45));
      const yawT = Math.PI;
      let dy = yawT - C.yaw; while (dy > Math.PI) dy -= Math.PI * 2; while (dy < -Math.PI) dy += Math.PI * 2;
      C.yaw += dy * Math.min(1, 3 * dt);
      const fwd = new V(Math.sin(C.yaw), 0, Math.cos(C.yaw));
      const h = dist * 0.52;
      const tp = new V(cx - fwd.x * dist, h, cz - fwd.z * dist);
      const tl = new V(cx, 0.8, cz - 0.5);
      if (!C.init) { C.pos.copy(tp); C.look.copy(tl); C.init = true; }
      const k = 1 - Math.exp(-2.6 * dt);
      C.pos.lerp(tp, k); C.look.lerp(tl, k);
    } else {
      const p = players[0];
      if (p) {
        const t = p.target && p.target.alive ? p.target : null;
        if (t) {
          const yawT = Math.atan2(t.pos.x - p.pos.x, t.pos.z - p.pos.z);
          let dy = yawT - C.yaw; while (dy > Math.PI) dy -= Math.PI * 2; while (dy < -Math.PI) dy += Math.PI * 2;
          C.yaw += dy * Math.min(1, 2.4 * dt);
        }
        const fwd = new V(Math.sin(C.yaw), 0, Math.cos(C.yaw));
        const ed = t ? Math.hypot(t.pos.x - p.pos.x, t.pos.z - p.pos.z) : 8;
        const dist = 9.5 + Math.min(5, ed * 0.22) + (t?.isBoss ? 3 : 0);
        const tp = new V(p.pos.x - fwd.x * dist, 5.6 + dist * 0.18, p.pos.z - fwd.z * dist);
        const tl = new V(p.pos.x + fwd.x * Math.min(4, ed * 0.3), 1.4, p.pos.z + fwd.z * Math.min(4, ed * 0.3));
        if (!C.init) { C.pos.copy(tp); C.look.copy(tl); C.init = true; }
        const k = 1 - Math.exp(-4.5 * dt);
        C.pos.lerp(tp, k); C.look.lerp(tl, k);
      }
    }
    // shake
    const tr = world.vfx.trauma * world.vfx.trauma * 0.9 * shakeSetting;
    camera.position.set(C.pos.x + (Math.random() - 0.5) * tr, C.pos.y + (Math.random() - 0.5) * tr, C.pos.z + (Math.random() - 0.5) * tr);
    camera.lookAt(C.look.x + (Math.random() - 0.5) * tr * 0.4, C.look.y + (Math.random() - 0.5) * tr * 0.4, C.look.z);
    // overlays
    const ov = document.getElementById("flashOverlay");
    if (ov) { ov.style.opacity = String(world.vfx.screenFlash.a); ov.style.background = world.vfx.screenFlash.color; }
    hudT.current += rawDt;
    if (hudT.current > 0.08) { hudT.current = 0; useGameUi.setState({ hud: buildHud(world) }); }
  });
  return null;
}

export function GameView() {
  const session = useStore((s) => s.session)!;
  const [world, setWorld] = useState<World | null>(null);
  const quality = useStore((s) => s.profile.settings.quality);
  useEffect(() => {
    audio.init();
    const w = createGame(session, useStore.getState().profile);
    setWorld(w);
    input.attach();
    input.onPause = () => {
      const ui = useGameUi.getState();
      if (ui.result) return;
      useGameUi.setState({ paused: !ui.paused });
    };
    const t0 = performance.now();
    return () => {
      useStore.getState().bump("playtime", Math.round((performance.now() - t0) / 1000));
      flushCounters(w);
      input.onPause = null;
      input.detach();
      w.dispose();
      setWorld(null);
    };
  }, [session.nonce]);
  if (!world) return <div className="h-screen w-screen bg-black" />;
  const shared = session.mode === "pvp" || session.mode === "practice";
  const dpr: [number, number] = quality === "high" ? [1, 2] : quality === "medium" ? [1, 1.5] : [1, 1];
  return (
    <div className="relative h-screen w-screen overflow-hidden bg-black select-none">
      <Canvas shadows={quality !== "low"} dpr={dpr} camera={{ fov: 50, near: 0.1, far: 300, position: [0, 14, 16] }} gl={{ antialias: quality !== "low", powerPreference: "high-performance" }}>
        <Arena quality={quality} />
        <Fighters world={world} />
        <primitive object={world.vfx.root} />
        <Loop world={world} shared={shared} />
        {quality !== "low" && (
          <FxBoundary>
            <EffectComposer multisampling={quality === "high" ? 4 : 0}>
              <Bloom intensity={quality === "high" ? 1.0 : 0.8} luminanceThreshold={0.8} luminanceSmoothing={0.25} mipmapBlur />
              <Vignette eskil={false} offset={0.25} darkness={0.55} />
            </EffectComposer>
          </FxBoundary>
        )}
      </Canvas>
      <div id="flashOverlay" className="pointer-events-none absolute inset-0 mix-blend-screen" style={{ opacity: 0 }} />
      <HUD world={world} session={session} />
    </div>
  );
}
