"use client";
import { Billboard } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { COSMETIC_BY_ID } from "@/game/data/progression";
import type { Actor, World } from "@/game/sim/world";
import { useGame } from "@/game/store";

const SKIN = "#ffe0c8";
const hash = (n: number) => { const x = Math.sin(n * 127.1) * 43758.5453; return x - Math.floor(x); };

interface Mats { body: THREE.MeshStandardMaterial; dark: THREE.MeshStandardMaterial; accent: THREE.MeshStandardMaterial; skin: THREE.MeshStandardMaterial; hair: THREE.MeshStandardMaterial; eye: THREE.MeshBasicMaterial; metal: THREE.MeshStandardMaterial }

function useMats(a: Actor, hairHex: string, robeHex: string): Mats {
  const mats = useMemo<Mats>(() => ({
    body: new THREE.MeshStandardMaterial({ color: robeHex, roughness: 0.65, metalness: 0.05 }),
    dark: new THREE.MeshStandardMaterial({ color: new THREE.Color(robeHex).multiplyScalar(0.45), roughness: 0.8 }),
    accent: new THREE.MeshStandardMaterial({ color: a.color2, emissive: a.color, emissiveIntensity: 1.1, roughness: 0.3 }),
    skin: new THREE.MeshStandardMaterial({ color: SKIN, roughness: 0.8 }),
    hair: new THREE.MeshStandardMaterial({ color: hairHex, roughness: 0.55 }),
    eye: new THREE.MeshBasicMaterial({ color: a.color2 }),
    metal: new THREE.MeshStandardMaterial({ color: "#aab4c4", metalness: 0.8, roughness: 0.35 }),
  }), []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => { Object.values(mats).forEach((m) => m.dispose()); }, [mats]);
  return mats;
}

function Humanoid({ a, mats, variant }: { a: Actor; mats: Mats; variant: string }) {
  const root = useRef<THREE.Group>(null);
  const armR = useRef<THREE.Group>(null);
  const armL = useRef<THREE.Group>(null);
  const legR = useRef<THREE.Mesh>(null);
  const legL = useRef<THREE.Mesh>(null);
  const torso = useRef<THREE.Group>(null);
  const phase = useRef(0);
  const knight = variant === "knight";
  const slim = variant === "assassin" ? 0.85 : 1;
  useFrame((_, dt) => {
    const sp = Math.hypot(a.vx, a.vz);
    phase.current += dt * (4 + sp * 0.9);
    const k = Math.min(1, sp / 6);
    const sw = Math.sin(phase.current) * 0.7 * k;
    if (legR.current) legR.current.rotation.x = sw; if (legL.current) legL.current.rotation.x = -sw;
    if (armL.current) armL.current.rotation.x = a.blocking ? -1.3 : -sw * 0.8;
    if (armR.current) {
      const cast = a.castT > 0 ? Math.min(1, a.castT * 5) : 0;
      const wind = a.ai.state === "windup" ? 1 : 0;
      armR.current.rotation.x = (sw * 0.8) * (1 - cast) + (-1.55 - Math.sin(phase.current * 0 + a.castT * 20) * 0.1) * cast + wind * -2.2;
    }
    if (torso.current) torso.current.rotation.x = k * 0.16 + (a.hitT > 0 ? -0.35 * (a.hitT / 0.18) : 0);
    if (root.current) {
      root.current.position.y = Math.abs(Math.sin(phase.current)) * 0.07 * k + (a.onGround ? 0 : 0.0);
      if (a.dashT > 0 && !a.dashSpell && a.kind !== "boss") root.current.rotation.x = (1 - a.dashT / 0.32) * Math.PI * 2;
      else root.current.rotation.x = 0;
    }
  });
  const s = slim;
  return (
    <group ref={root}>
      <mesh ref={legR} position={[0.13 * s, 0.38, 0]} material={mats.dark} castShadow><cylinderGeometry args={[0.1, 0.09, 0.76, 8]} /></mesh>
      <mesh ref={legL} position={[-0.13 * s, 0.38, 0]} material={mats.dark} castShadow><cylinderGeometry args={[0.1, 0.09, 0.76, 8]} /></mesh>
      <group ref={torso} position={[0, 0.75, 0]}>
        <mesh position={[0, 0.3, 0]} material={mats.body} castShadow>{knight ? <boxGeometry args={[0.8, 0.8, 0.5]} /> : <cylinderGeometry args={[0.27 * s, 0.42 * s, 0.85, 10]} />}</mesh>
        <mesh position={[0, 0.0, 0]} rotation={[Math.PI / 2, 0, 0]} material={mats.accent}><torusGeometry args={[0.36 * s, 0.04, 6, 14]} /></mesh>
        {variant !== "knight" && <mesh position={[0, 0.25, -0.26]} rotation={[0.12, 0, 0]} material={mats.dark}><boxGeometry args={[0.55, 0.95, 0.04]} /></mesh>}
        <group position={[0, 0.78, 0]}>
          <mesh material={mats.skin} castShadow><sphereGeometry args={[0.27, 16, 12]} /></mesh>
          <mesh position={[-0.1, 0.0, 0.23]} scale={[1, 1.4, 0.5]} material={mats.eye}><sphereGeometry args={[0.055, 8, 8]} /></mesh>
          <mesh position={[0.1, 0.0, 0.23]} scale={[1, 1.4, 0.5]} material={mats.eye}><sphereGeometry args={[0.055, 8, 8]} /></mesh>
          {(variant === "player" || variant === "bot" || variant === "assassin") && (
            <group>
              <mesh position={[0, 0.07, -0.02]} scale={[1.08, 0.95, 1.08]} material={mats.hair}><sphereGeometry args={[0.27, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.62]} /></mesh>
              {[-0.2, -0.1, 0, 0.1, 0.2].map((x, i) => (<mesh key={i} position={[x, 0.27, 0.06 - Math.abs(x) * 0.4]} rotation={[-0.4, 0, x * -2.5]} material={mats.hair}><coneGeometry args={[0.07, 0.3 + (i % 2) * 0.1, 5]} /></mesh>))}
              <mesh position={[0, -0.18, -0.2]} rotation={[0.3, 0, 0]} material={mats.hair}><coneGeometry args={[0.2, 0.7, 6]} /></mesh>
              <mesh position={[0.25, -0.1, 0.05]} material={mats.hair}><coneGeometry args={[0.06, 0.4, 5]} /></mesh>
              <mesh position={[-0.25, -0.1, 0.05]} material={mats.hair}><coneGeometry args={[0.06, 0.4, 5]} /></mesh>
            </group>
          )}
          {variant === "archer" && <mesh position={[0, 0.12, -0.02]} scale={[1.15, 1.1, 1.15]} material={mats.dark}><sphereGeometry args={[0.27, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.7]} /></mesh>}
          {variant === "mage" && <mesh position={[0, 0.5, 0]} rotation={[0.15, 0, 0]} material={mats.dark}><coneGeometry args={[0.3, 0.75, 8]} /></mesh>}
          {variant === "mage" && <mesh position={[0, 0.2, 0]} material={mats.dark}><cylinderGeometry args={[0.45, 0.45, 0.05, 12]} /></mesh>}
          {variant === "summoner" && <mesh position={[0, 0, 0.2]} scale={[1, 1.15, 0.5]} material={mats.metal}><sphereGeometry args={[0.26, 10, 8]} /></mesh>}
          {knight && <mesh position={[0, 0.05, 0]} material={mats.metal} castShadow><boxGeometry args={[0.52, 0.55, 0.52]} /></mesh>}
          {knight && <mesh position={[0, 0.3, -0.05]} material={mats.accent}><boxGeometry args={[0.06, 0.25, 0.4]} /></mesh>}
        </group>
        <group ref={armR} position={[0.4 * s * (knight ? 1.2 : 1), 0.55, 0]}>
          <mesh position={[0, -0.28, 0]} material={mats.body}><cylinderGeometry args={[0.07, 0.07, 0.6, 7]} /></mesh>
          <mesh position={[0, -0.6, 0]} material={mats.skin}><sphereGeometry args={[0.08, 8, 8]} /></mesh>
          {(variant === "player" || variant === "bot" || variant === "mage" || variant === "summoner") && (
            <group position={[0, -0.6, 0.1]} rotation={[Math.PI / 2, 0, 0]}>
              <mesh material={mats.dark}><cylinderGeometry args={[0.03, 0.03, 1.5, 6]} /></mesh>
              <mesh position={[0, 0.82, 0]} material={mats.accent}><icosahedronGeometry args={[0.13, 1]} /></mesh>
              <mesh position={[0, 0.82, 0]} rotation={[Math.PI / 2, 0, 0]} material={mats.metal}><torusGeometry args={[0.17, 0.02, 6, 12]} /></mesh>
            </group>
          )}
          {variant === "assassin" && <mesh position={[0, -0.8, 0.2]} rotation={[Math.PI / 2, 0, 0]} material={mats.metal}><coneGeometry args={[0.05, 0.7, 4]} /></mesh>}
          {knight && <mesh position={[0, -0.9, 0.25]} rotation={[Math.PI / 2, 0, 0]} material={mats.metal}><boxGeometry args={[0.08, 1.1, 0.03]} /></mesh>}
        </group>
        <group ref={armL} position={[-0.4 * s * (knight ? 1.2 : 1), 0.55, 0]}>
          <mesh position={[0, -0.28, 0]} material={mats.body}><cylinderGeometry args={[0.07, 0.07, 0.6, 7]} /></mesh>
          <mesh position={[0, -0.6, 0]} material={mats.skin}><sphereGeometry args={[0.08, 8, 8]} /></mesh>
          {knight && <mesh position={[-0.1, -0.35, 0.22]} material={mats.metal} castShadow><boxGeometry args={[0.1, 0.9, 0.7]} /></mesh>}
          {variant === "archer" && <mesh position={[0, -0.6, 0.3]} material={mats.accent}><torusGeometry args={[0.45, 0.03, 6, 14, Math.PI]} /></mesh>}
        </group>
      </group>
    </group>
  );
}

function Imp({ a, mats }: { a: Actor; mats: Mats }) {
  const g = useRef<THREE.Group>(null); const t = useRef(0);
  useFrame((_, dt) => { t.current += dt * (6 + Math.hypot(a.vx, a.vz)); if (g.current) { g.current.position.y = Math.abs(Math.sin(t.current)) * 0.12; g.current.rotation.z = Math.sin(t.current) * 0.08; g.current.scale.setScalar(a.ai.state === "windup" ? 1.2 : 1); } });
  return (
    <group ref={g}>
      <mesh position={[0, 0.7, 0]} material={mats.body} castShadow><sphereGeometry args={[0.55, 12, 10]} /></mesh>
      <mesh position={[0, 1.35, 0.1]} material={mats.body} castShadow><sphereGeometry args={[0.38, 12, 10]} /></mesh>
      {[-0.22, 0.22].map((x) => (<mesh key={x} position={[x, 1.72, 0.05]} rotation={[0, 0, -x * 1.2]} material={mats.dark}><coneGeometry args={[0.08, 0.35, 6]} /></mesh>))}
      {[-0.14, 0.14].map((x) => (<mesh key={x} position={[x, 1.4, 0.4]} scale={[1, 0.6, 0.4]} material={mats.eye}><sphereGeometry args={[0.09, 8, 8]} /></mesh>))}
      {[-0.55, 0.55].map((x) => (<group key={x} position={[x, 0.8, 0.2]} rotation={[-0.8, 0, 0]}><mesh material={mats.body}><cylinderGeometry args={[0.07, 0.06, 0.6, 6]} /></mesh>{[-0.05, 0.05].map((c) => (<mesh key={c} position={[c, -0.35, 0.05]} material={mats.accent}><coneGeometry args={[0.03, 0.18, 4]} /></mesh>))}</group>))}
      <mesh position={[0, 0.4, -0.6]} rotation={[-1.1, 0, 0]} material={mats.accent}><coneGeometry args={[0.1, 0.8, 5]} /></mesh>
    </group>
  );
}

function Wisp({ a, mats }: { a: Actor; mats: Mats }) {
  const ring = useRef<THREE.Mesh>(null);
  useFrame((_, dt) => { if (ring.current) { ring.current.rotation.x += dt * 3; ring.current.rotation.y += dt * 2; } });
  void a;
  return (
    <group position={[0, 0.5, 0]}>
      <mesh material={mats.accent}><icosahedronGeometry args={[0.45, 1]} /></mesh>
      <mesh scale={1.6}><sphereGeometry args={[0.45, 12, 10]} /><meshBasicMaterial color={a.color} transparent opacity={0.25} blending={THREE.AdditiveBlending} depthWrite={false} /></mesh>
      <mesh ref={ring} material={mats.accent}><torusGeometry args={[0.7, 0.03, 6, 20]} /></mesh>
    </group>
  );
}

function Golem({ a, mats }: { a: Actor; mats: Mats }) {
  const arms = useRef<THREE.Group>(null);
  useFrame(() => { if (arms.current) arms.current.rotation.x = a.ai.state === "windup" ? -2.4 + (1 - Math.max(0, a.telegraphT)) * 0.2 : -Math.sin(performance.now() / 400) * 0.1; });
  return (
    <group>
      <mesh position={[0, 1.3, 0]} material={mats.body} castShadow><dodecahedronGeometry args={[0.95, 0]} /></mesh>
      <mesh position={[0, 0.5, 0]} material={mats.dark} castShadow><cylinderGeometry args={[0.55, 0.7, 0.9, 7]} /></mesh>
      <mesh position={[0, 2.25, 0.1]} material={mats.dark} castShadow><dodecahedronGeometry args={[0.45, 0]} /></mesh>
      <mesh position={[0, 1.35, 0.8]} material={mats.accent}><icosahedronGeometry args={[0.28, 1]} /></mesh>
      {[-0.2, 0.2].map((x) => (<mesh key={x} position={[x, 2.3, 0.45]} material={mats.eye}><sphereGeometry args={[0.07, 6, 6]} /></mesh>))}
      <group ref={arms} position={[0, 1.8, 0]}>
        {[-1.15, 1.15].map((x) => (<group key={x} position={[x, 0, 0]}><mesh position={[0, -0.7, 0]} material={mats.body} castShadow><cylinderGeometry args={[0.25, 0.3, 1.4, 6]} /></mesh><mesh position={[0, -1.5, 0]} material={mats.dark} castShadow><dodecahedronGeometry args={[0.45, 0]} /></mesh></group>))}
      </group>
    </group>
  );
}

function Boss({ a, mats }: { a: Actor; mats: Mats }) {
  const r1 = useRef<THREE.Mesh>(null); const r2 = useRef<THREE.Mesh>(null); const core = useRef<THREE.Mesh>(null);
  useFrame((_, dt) => {
    if (r1.current) r1.current.rotation.z += dt * 0.8; if (r2.current) { r2.current.rotation.x += dt * 0.6; r2.current.rotation.y += dt * 0.4; }
    if (core.current) core.current.scale.setScalar(1 + Math.sin(performance.now() / 250) * 0.06 + (a.ai.state === "bosswind" ? 0.25 : 0));
  });
  const spikes = 8;
  return (
    <group>
      <mesh position={[0, 1.0, 0]} material={mats.dark} castShadow><cylinderGeometry args={[0.55, 0.95, 1.8, 8]} /></mesh>
      <mesh position={[0, 2.0, 0]} material={mats.body} castShadow><dodecahedronGeometry args={[0.85, 0]} /></mesh>
      <mesh ref={core} position={[0, 2.0, 0.55]} material={mats.accent}><icosahedronGeometry args={[0.38, 1]} /></mesh>
      <mesh position={[0, 3.0, 0]} material={mats.body} castShadow><icosahedronGeometry args={[0.55, 0]} /></mesh>
      {[-0.2, 0.2].map((x) => (<mesh key={x} position={[x, 3.05, 0.48]} scale={[1.3, 0.6, 0.4]} material={mats.eye}><sphereGeometry args={[0.1, 8, 8]} /></mesh>))}
      {Array.from({ length: spikes }, (_, i) => { const an = (i / spikes) * Math.PI * 2; return (<mesh key={i} position={[Math.cos(an) * 0.45, 3.5, Math.sin(an) * 0.45]} rotation={[Math.sin(an) * 0.5, 0, -Math.cos(an) * 0.5]} material={mats.accent}><coneGeometry args={[0.1, 0.7 + (i % 2) * 0.35, 5]} /></mesh>); })}
      {[-1.3, 1.3].map((x) => (<group key={x} position={[x, 2.2, 0]}><mesh material={mats.body} castShadow><dodecahedronGeometry args={[0.5, 0]} /></mesh><mesh position={[0, -0.9, 0.2]} material={mats.dark}><cylinderGeometry args={[0.2, 0.28, 1.2, 6]} /></mesh></group>))}
      <mesh ref={r1} position={[0, 2.0, 0]} material={mats.accent}><torusGeometry args={[1.9, 0.05, 6, 40]} /></mesh>
      <mesh ref={r2} position={[0, 2.0, 0]} material={mats.accent}><torusGeometry args={[1.5, 0.04, 6, 32]} /></mesh>
    </group>
  );
}

function SummonBody({ a, mats }: { a: Actor; mats: Mats }) {
  const ring = useRef<THREE.Mesh>(null);
  useFrame((_, dt) => { if (ring.current) ring.current.rotation.z += dt * 2; });
  if (a.shape === "treant") {
    return (
      <group>
        <mesh position={[0, 1.4, 0]} material={mats.dark} castShadow><cylinderGeometry args={[0.45, 0.8, 2.8, 7]} /></mesh>
        {[[0, 3.2, 0, 1.3], [0.8, 2.7, 0.3, 0.8], [-0.8, 2.8, -0.2, 0.9]].map((p, i) => (<mesh key={i} position={[p[0], p[1], p[2]]} material={mats.body} castShadow><icosahedronGeometry args={[p[3], 1]} /></mesh>))}
        {[-0.18, 0.18].map((x) => (<mesh key={x} position={[x, 2.2, 0.42]} material={mats.eye}><sphereGeometry args={[0.07, 6, 6]} /></mesh>))}
        <mesh position={[0, 0.1, 0]} rotation={[-Math.PI / 2, 0, 0]} material={mats.accent}><ringGeometry args={[1, 1.15, 24]} /></mesh>
      </group>
    );
  }
  if (a.shape === "stormcore") return (<group><mesh material={mats.accent}><icosahedronGeometry args={[0.55, 1]} /></mesh><mesh ref={ring} material={mats.metal}><torusGeometry args={[0.9, 0.05, 6, 24]} /></mesh><mesh rotation={[1.2, 0, 0]} material={mats.accent}><torusGeometry args={[0.7, 0.03, 6, 24]} /></mesh></group>);
  return (<group><mesh position={[0, 0.9, 0]} material={mats.body}><coneGeometry args={[0.5, 1.6, 8]} /></mesh><mesh position={[0, 1.7, 0]} material={mats.body}><sphereGeometry args={[0.3, 10, 8]} /></mesh>{[-0.1, 0.1].map((x) => (<mesh key={x} position={[x, 1.72, 0.25]} material={mats.eye}><sphereGeometry args={[0.05, 6, 6]} /></mesh>))}</group>);
}

function ActorView({ world, actor }: { world: World; actor: Actor }) {
  const a = actor;
  const vs = a.kind === "boss" ? a.scale * 0.5 : a.scale;
  const grp = useRef<THREE.Group>(null);
  const inner = useRef<THREE.Group>(null);
  const bar = useRef<THREE.Mesh>(null);
  const shield = useRef<THREE.Mesh>(null);
  const ice = useRef<THREE.Mesh>(null);
  const eliteRing = useRef<THREE.Mesh>(null);
  const stun = useRef<THREE.Mesh>(null);
  const light = useRef<THREE.PointLight>(null);
  const save = useGame((s) => s.save);
  const isPlayer = a.kind === "player";
  const hairHex = isPlayer ? COSMETIC_BY_ID.get(save.cosmetics.hair)?.value ?? "#4aa8ff" : ["#e23b4a", "#ffcf4a", "#dfe6f2", "#6bf0b8", "#a65bff", "#4aa8ff"][Math.floor(hash(a.id) * 6)];
  const robeHex = isPlayer ? COSMETIC_BY_ID.get(save.cosmetics.robe)?.value ?? "#3a3f9a" : a.shape === "melee" || a.shape === "flyer" ? a.color : new THREE.Color(a.color).multiplyScalar(0.55).getStyle();
  const mats = useMats(a, hairHex, robeHex);
  const auraHex = isPlayer ? (() => { const v = COSMETIC_BY_ID.get(save.cosmetics.aura)?.value; return v === "element" ? a.color : v || ""; })() : "";
  const tmpC = useMemo(() => new THREE.Color(), []);
  const variant = isPlayer ? "player" : a.kind === "bot" ? "bot" : a.shape === "ranged" ? "archer" : a.shape === "mage" ? "mage" : a.shape === "summoner" ? "summoner" : a.shape === "assassin" ? "assassin" : a.shape === "knight" ? "knight" : "bot";

  useFrame((s, dt) => {
    const g = grp.current; if (!g) return;
    g.position.set(a.x, a.y, a.z);
    g.rotation.y = a.yaw;
    const sc = vs;
    if (!a.alive) { const k = Math.min(1, a.deadT / 0.6); g.scale.setScalar(sc * (1 - k * 0.9)); g.rotation.x = k * 1.2; g.position.y = a.y - k * 0.4; }
    else { g.scale.setScalar(sc * (a.def?.archetype === "melee" || a.shape === "imp" ? 1 : 1)); g.rotation.x = 0; }
    // status tinting
    const m = mats.body;
    let ec = "#000000"; let ei = 0;
    if (a.flash > 0) { ec = "#ffffff"; ei = 0.9; }
    else if (a.status.freeze) { ec = "#66ccff"; ei = 0.5; }
    else if (a.status.shock) { ec = "#ffee33"; ei = 0.5 + Math.sin(s.clock.elapsedTime * 40) * 0.3; }
    else if (a.status.burn) { ec = "#ff5500"; ei = 0.25 + Math.random() * 0.15; }
    else if (a.status.poison) { ec = "#77cc00"; ei = 0.2; }
    else if (a.status.curse) { ec = "#8833cc"; ei = 0.25; }
    else if (a.ai.state === "windup" || a.ai.state === "bosswind") { ec = "#ff2200"; ei = 0.5 + Math.sin(s.clock.elapsedTime * 25) * 0.3; }
    else if (a.status.empowered) { ec = "#ff9dfc"; ei = 0.3; }
    m.emissive.set(ec); m.emissiveIntensity = ei;
    if (inner.current) inner.current.visible = !(a.status.stealth && a === world.player ? false : false);
    const stealthA = a.status.stealth ? 0.35 : 1;
    if (stealthA < 1 && !m.transparent) { m.transparent = true; m.needsUpdate = true; }
    if (stealthA === 1 && m.transparent) { m.transparent = false; m.needsUpdate = true; }
    m.opacity = stealthA;
    if (shield.current) { shield.current.visible = a.alive && a.absorb > 0; if (shield.current.visible) { const r = a.shieldRadius; shield.current.scale.setScalar(r / sc * (1 + Math.sin(s.clock.elapsedTime * 6) * 0.02)); (shield.current.material as THREE.MeshBasicMaterial).color.set(a.shieldColor); (shield.current.material as THREE.MeshBasicMaterial).opacity = 0.18 + Math.min(0.2, a.absorb / 400); } }
    if (ice.current) ice.current.visible = !!a.status.freeze && a.alive;
    if (stun.current) { stun.current.visible = (!!a.status.stun || !!a.status.shock) && a.alive; stun.current.rotation.z += dt * 6; }
    if (eliteRing.current) eliteRing.current.rotation.z += dt;
    if (bar.current) { const r = Math.max(0, a.hp / a.maxHp); bar.current.scale.x = Math.max(0.001, r); bar.current.position.x = -(1 - r) * 0.6; (bar.current.material as THREE.MeshBasicMaterial).color.set(r > 0.5 ? "#6bff9b" : r > 0.25 ? "#ffd24a" : "#ff5a5a"); }
    if (light.current) { light.current.intensity = isPlayer ? 1.2 + (a.castT > 0 ? 3 : 0) : 0; tmpC.set(world.elementOf(a).color); light.current.color.copy(tmpC); }
  });

  const body = a.shape === "melee" ? <Imp a={a} mats={mats} /> : a.shape === "flyer" ? <Wisp a={a} mats={mats} /> : a.shape === "brute" ? <Golem a={a} mats={mats} /> : a.shape === "boss" ? <Boss a={a} mats={mats} /> : a.kind === "summon" ? <SummonBody a={a} mats={mats} /> : <Humanoid a={a} mats={mats} variant={variant} />;
  const showBar = !isPlayer && a.kind !== "summon" && a.kind !== "boss";
  const barY = (a.height + 0.7) / vs;
  return (
    <group ref={grp}>
      <group ref={inner}>{body}</group>
      <mesh ref={shield} visible={false} position={[0, 1, 0]}><sphereGeometry args={[1, 18, 14]} /><meshBasicMaterial color="#fff" transparent opacity={0.2} depthWrite={false} blending={THREE.AdditiveBlending} side={THREE.DoubleSide} /></mesh>
      <mesh ref={ice} visible={false} position={[0, a.height / vs / 2, 0]} scale={[0.9, a.height / vs / 1.6, 0.9]}><icosahedronGeometry args={[1, 0]} /><meshStandardMaterial color="#aeeaff" transparent opacity={0.45} roughness={0.1} metalness={0.2} emissive="#66ccff" emissiveIntensity={0.4} /></mesh>
      <mesh ref={stun} visible={false} position={[0, (a.height + 0.3) / vs, 0]} rotation={[Math.PI / 2, 0, 0]}><torusGeometry args={[0.35, 0.04, 6, 12]} /><meshBasicMaterial color="#ffee66" /></mesh>
      {a.elite && (<mesh ref={eliteRing} position={[0, 0.06, 0]} rotation={[-Math.PI / 2, 0, 0]}><ringGeometry args={[a.radius / vs + 0.3, a.radius / vs + 0.45, 6]} /><meshBasicMaterial color="#ffd24a" transparent opacity={0.9} side={THREE.DoubleSide} /></mesh>)}
      {isPlayer && auraHex && (<mesh position={[0, 0.05, 0]} rotation={[-Math.PI / 2, 0, 0]}><ringGeometry args={[0.7, 0.85, 32]} /><meshBasicMaterial color={auraHex} transparent opacity={0.7} blending={THREE.AdditiveBlending} depthWrite={false} side={THREE.DoubleSide} /></mesh>)}
      {a.team === 0 && !isPlayer && (<mesh position={[0, 0.05, 0]} rotation={[-Math.PI / 2, 0, 0]}><ringGeometry args={[0.6, 0.72, 20]} /><meshBasicMaterial color="#6bd0ff" transparent opacity={0.8} /></mesh>)}
      {isPlayer && <pointLight ref={light} position={[0.4, 1.4, 0.5]} distance={10} intensity={1.2} />}
      {showBar && (
        <Billboard position={[0, barY, 0]}>
          <mesh><planeGeometry args={[1.26, 0.16]} /><meshBasicMaterial color="#000" transparent opacity={0.7} depthTest={false} /></mesh>
          <mesh ref={bar} position={[0, 0, 0.01]}><planeGeometry args={[1.2, 0.1]} /><meshBasicMaterial color="#6bff9b" depthTest={false} /></mesh>
        </Billboard>
      )}
    </group>
  );
}

export function ActorsView({ world }: { world: World }) {
  const [list, setList] = useState<Actor[]>([]);
  const sig = useRef("");
  useFrame(() => {
    let s = ""; for (const a of world.actors) s += a.id + ",";
    if (s !== sig.current) { sig.current = s; setList([...world.actors]); }
  });
  return <>{list.map((a) => <ActorView key={a.id} world={world} actor={a} />)}</>;
}
