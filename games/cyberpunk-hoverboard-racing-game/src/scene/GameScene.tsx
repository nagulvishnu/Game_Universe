import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Bloom, ChromaticAberration, EffectComposer, Vignette } from "@react-three/postprocessing";
import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { step } from "../game/engine";
import { has, world } from "../game/runtime";
import { useProfile } from "../store/profile";
import { useUI } from "../store/ui";
import City, { setCityDetail } from "./City";
import Effects, { CrashDebris } from "./Effects";
import Player from "./Player";
import Track from "./Track";

/** Runs the simulation before any visual reads it. */
function GameLoop() {
  useFrame((_, delta) => step(delta), -2);
  return null;
}

function CameraRig() {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const look = useMemo(() => new THREE.Vector3(0, 1.2, -10), []);
  const pos = useMemo(() => new THREE.Vector3(), []);
  const target = useMemo(() => new THREE.Vector3(), []);
  useFrame(({ size, clock }, delta) => {
    const dt = Math.min(delta, 0.05);
    const p = world.player;
    const portrait = size.width / size.height < 0.85;
    const boost = has("boost");
    let fov = portrait ? 80 : 62;
    let rate = 7;
    if (world.mode === "attract") {
      const a = Math.sin(clock.elapsedTime * 0.18) * 0.35;
      // frame the rider to the right of the menu column on wide screens
      const shift = portrait ? 0 : -2.6;
      pos.set(shift + Math.sin(a - 0.5) * 6, 2.5, Math.cos(a - 0.5) * 6);
      target.set(shift, portrait ? 2.2 : 1.1, -1.5);
      rate = 2.5;
      fov = portrait ? 74 : 56;
    } else if (world.mode === "crash" || world.mode === "over") {
      pos.set(p.x + 3.2, 3.8, 6.5);
      target.set(p.x, Math.max(0.3, p.y), -2);
      rate = 2.5;
    } else {
      const sliding = p.sliding > 0 ? 0.5 : 0;
      pos.set(p.x * 0.68, (portrait ? 4.9 : 3.9) + p.y * 0.45 - sliding, portrait ? 7.6 : 6.3);
      target.set(p.x * 0.8, (portrait ? 0.9 : 0.55) + p.y * 0.35, -9);
      fov += Math.min(10, Math.max(0, world.speed - 18) * 0.25) + (boost ? 12 : 0) - (has("slowmo") ? 6 : 0);
    }
    const k = 1 - Math.exp(-rate * dt);
    camera.position.lerp(pos, k);
    look.lerp(target, k);
    camera.lookAt(look);
    if (useProfile.getState().settings.shake && !world.paused) {
      const s = world.shake + (boost && world.mode === "run" ? 0.09 : 0);
      camera.position.x += (Math.random() - 0.5) * s * 0.25;
      camera.position.y += (Math.random() - 0.5) * s * 0.25;
    }
    camera.rotateZ(world.mode === "run" ? -p.vx * 0.0028 : 0);
    camera.fov += (fov - camera.fov) * (1 - Math.exp(-4 * dt));
    camera.updateProjectionMatrix();
  }, -1);
  return null;
}

const aberration = new THREE.Vector2(0.0004, 0.0004);

function PostFx({ high }: { high: boolean }) {
  useFrame(() => {
    const t = has("boost") ? 0.0045 : world.mode === "crash" ? 0.006 : has("slowmo") ? 0.002 : 0.0004;
    aberration.x += (t - aberration.x) * 0.08;
    aberration.y = aberration.x * 0.6;
  });
  if (!high)
    return (
      <EffectComposer multisampling={0}>
        <Bloom mipmapBlur intensity={0.7} luminanceThreshold={0.72} luminanceSmoothing={0.2} />
      </EffectComposer>
    );
  return (
    <EffectComposer multisampling={4}>
      <Bloom mipmapBlur intensity={0.85} luminanceThreshold={0.68} luminanceSmoothing={0.2} radius={0.7} />
      <ChromaticAberration offset={aberration} radialModulation modulationOffset={0.25} />
      <Vignette eskil={false} offset={0.22} darkness={0.7} />
    </EffectComposer>
  );
}

export default function GameScene() {
  const quality = useProfile((s) => s.settings.quality);
  const garage = useUI((s) => s.screen === "garage");

  useEffect(() => {
    world.drawDist = quality === "low" ? 120 : quality === "medium" ? 160 : 200;
    setCityDetail(quality === "low" ? 1 : quality === "medium" ? 2 : 3);
  }, [quality]);

  const dpr = quality === "low" ? 0.75 : quality === "medium" ? 1 : Math.min(window.devicePixelRatio, 1.6);

  return (
    <Canvas
      flat
      dpr={dpr}
      frameloop={garage ? "never" : "always"}
      camera={{ fov: 62, near: 0.2, far: 900, position: [-4, 3, 6] }}
      gl={{ antialias: quality !== "low", powerPreference: "high-performance" }}
      style={{ touchAction: "none" }}
    >
      <GameLoop />
      <CameraRig />
      <hemisphereLight args={["#8fb4ff", "#2a0f3a", 1.3]} />
      <directionalLight position={[6, 12, 8]} intensity={1.6} color="#cfe0ff" />
      <directionalLight position={[-8, 6, -6]} intensity={1.1} color="#ff4fd8" />
      <City stars={quality === "low" ? 0 : quality === "medium" ? 700 : 1600} />
      <Track />
      <Player />
      <Effects density={quality === "low" ? 0.4 : quality === "medium" ? 0.7 : 1} />
      <CrashDebris />
      {quality !== "low" && <PostFx key={quality} high={quality === "high"} />}
    </Canvas>
  );
}
