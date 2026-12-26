import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import type { Fighter } from "../game/types";
import { getElement } from "../game/elements";

const SKIN = "#f1c8a0";
const STATUS_COL: Record<string, string> = {
  burn: "#ff6a1f", freeze: "#8fe3ff", poison: "#9cff2e", paralyze: "#ffe94d", slow: "#6bffe8", soaked: "#2f9bff", root: "#4ccf5a", weaken: "#8a3cff", haste: "#ffd36b",
};

interface Pose { legL: number; legR: number; armLx: number; armLz: number; armRx: number; armRz: number; lean: number; bodyY: number; headX: number; roll: number; squash: number; twist: number; fall: number }
const ZERO: Pose = { legL: 0, legR: 0, armLx: 0, armLz: 0.1, armRx: 0, armRz: 0.1, lean: 0, bodyY: 0, headX: 0, roll: 0, squash: 1, twist: 0, fall: 0 };

function computeTarget(f: Fighter, out: Pose) {
  const A = f.anim; const t = A.t;
  Object.assign(out, ZERO);
  const br = Math.sin(t * 2.2);
  out.bodyY = br * 0.015;
  out.armLx = 0.05 + br * 0.04; out.armRx = 0.05 - br * 0.04; out.armLz = 0.14; out.armRz = 0.14;
  if (!f.alive) { out.fall = 1; out.armLz = 0.9; out.armRz = 0.9; out.armLx = -0.3; out.armRx = -0.2; return; }
  if (A.victory) {
    out.armLx = -2.9; out.armRx = -2.9; out.armLz = 0.35 + Math.sin(t * 7) * 0.2; out.armRz = 0.35 - Math.sin(t * 7) * 0.2; out.bodyY = Math.abs(Math.sin(t * 5)) * 0.14; out.lean = -0.12; out.headX = -0.2;
    return;
  }
  const castP = f.action ? Math.min(1, f.action.t / Math.max(0.01, f.action.windup)) : 0;
  switch (A.state) {
    case "walk": case "run": {
      const run = A.state === "run";
      const ph = A.gait, amp = run ? 0.95 : 0.55;
      out.legL = Math.sin(ph) * amp; out.legR = -Math.sin(ph) * amp;
      out.armLx = -Math.sin(ph) * amp * 0.8; out.armRx = Math.sin(ph) * amp * 0.8;
      out.lean = run ? 0.2 : 0.07; out.bodyY = Math.abs(Math.sin(ph)) * (run ? 0.07 : 0.035);
      break;
    }
    case "jump": out.legL = -0.7; out.legR = 0.55; out.armLz = 1.25; out.armRz = 1.25; out.armLx = -0.2; out.armRx = -0.2; out.lean = f.vy > 0 ? 0.08 : -0.05; out.squash = f.vy > 0 ? 1.06 : 0.97; break;
    case "land": out.bodyY = -0.2; out.legL = 0.5; out.legR = -0.4; out.armLz = 0.6; out.armRz = 0.6; out.lean = 0.2; out.squash = 0.9; break;
    case "hit": out.lean = -0.5; out.armLx = 0.7; out.armRx = 0.7; out.armLz = 0.8; out.armRz = 0.8; out.headX = -0.35; out.bodyY = -0.05; break;
    case "dodge": {
      const pr = 1 - Math.max(0, f.dodgeT) / 0.3;
      out.roll = pr * Math.PI * 2; out.legL = -1.0; out.legR = -1.0; out.armLx = -0.9; out.armRx = -0.9; out.bodyY = 0.35; out.squash = 0.85;
      break;
    }
    case "charge": {
      const sh = Math.sin(t * 50) * 0.04 * (0.3 + f.chargeAmt);
      out.armLx = -2.3 + sh; out.armRx = -2.3 - sh; out.armLz = 0.45; out.armRz = 0.45; out.lean = -0.12; out.legL = -0.25; out.legR = 0.25; out.bodyY = sh; out.headX = -0.2; out.squash = 1 - f.chargeAmt * 0.03;
      break;
    }
    case "cast": case "attack": {
      const fired = A.state === "attack";
      const ca = A.castAnim;
      const rec = f.action ? Math.min(1, Math.max(0, (f.action.t - f.action.windup) / 0.3)) : 1;
      if (ca === "throw") {
        out.armRx = fired ? -1.55 : 0.7 - castP * 0.6; out.armLx = fired ? 0.3 : -0.5; out.armRz = fired ? 0.05 : 0.3; out.lean = fired ? 0.22 - rec * 0.1 : -0.12 + castP * -0.05; out.twist = fired ? -0.3 : 0.3 * castP;
      } else if (ca === "push") {
        out.armRx = fired ? -1.5 : -0.4 - castP * 0.8; out.armLx = out.armRx; out.armLz = fired ? 0.1 : 0.3; out.armRz = out.armLz; out.lean = fired ? 0.22 : -0.08; out.legL = fired ? 0.4 : 0; out.legR = fired ? -0.4 : 0;
      } else if (ca === "slam") {
        out.armLx = out.armRx = fired ? -0.4 : -2.7; out.armLz = out.armRz = 0.2; out.lean = fired ? 0.55 : -0.25; out.bodyY = fired ? -0.2 : 0.04; out.squash = fired ? 0.9 : 1.03;
      } else {
        // raise / channel
        out.armLx = out.armRx = fired ? -1.1 : -2.8 + Math.sin(t * 30) * 0.05 * castP; out.armLz = out.armRz = fired ? 0.15 : 0.4; out.lean = fired ? 0.32 : -0.18; out.bodyY = fired ? -0.05 : 0.03 + castP * 0.05; out.headX = fired ? 0.1 : -0.25;
      }
      break;
    }
    default: break;
  }
  if (f.st.paralyze) { out.armLz += Math.sin(t * 60) * 0.1; out.lean += Math.sin(t * 70) * 0.04; }
}

export function FighterView({ f, camera }: { f: Fighter; camera: THREE.Camera }) {
  const root = useRef<THREE.Group>(null);
  const tilt = useRef<THREE.Group>(null);
  const body = useRef<THREE.Group>(null);
  const torso = useRef<THREE.Group>(null);
  const legL = useRef<THREE.Group>(null);
  const legR = useRef<THREE.Group>(null);
  const armL = useRef<THREE.Group>(null);
  const armR = useRef<THREE.Group>(null);
  const head = useRef<THREE.Group>(null);
  const orbs = useRef<THREE.Group>(null);
  const bubble = useRef<THREE.Mesh>(null);
  const bar = useRef<THREE.Group>(null);
  const barFill = useRef<THREE.Mesh>(null);
  const marker = useRef<THREE.Mesh>(null);
  const stat = useRef<THREE.Group>(null);
  const pose = useRef<Pose>({ ...ZERO });
  const target = useRef<Pose>({ ...ZERO });
  const robeMat = useMemo(() => new THREE.MeshStandardMaterial({ color: f.color, roughness: 0.65, metalness: 0.05, emissive: "#000000" }), [f.color]);
  const hatMat = useMemo(() => new THREE.MeshStandardMaterial({ color: f.hat, roughness: 0.7, emissive: "#000000" }), [f.hat]);
  const skinMat = useMemo(() => new THREE.MeshStandardMaterial({ color: SKIN, roughness: 0.8, emissive: "#000000" }), []);
  const accentMat = useMemo(() => new THREE.MeshStandardMaterial({ color: f.accent, emissive: f.accent, emissiveIntensity: 1.2, roughness: 0.4 }), [f.accent]);
  const e0 = getElement(f.elements[0]), e1 = getElement(f.elements[1]);
  const orb0 = useMemo(() => new THREE.MeshStandardMaterial({ color: e0.color, emissive: e0.color, emissiveIntensity: 2 }), [e0.color]);
  const orb1 = useMemo(() => new THREE.MeshStandardMaterial({ color: e1.color, emissive: e1.color, emissiveIntensity: 2 }), [e1.color]);
  const tmpC = useMemo(() => new THREE.Color(), []);
  const icy = useMemo(() => new THREE.Color("#a8e4ff"), []);
  const s = f.scale;
  const isPlayer = f.kind === "player";
  const role = f.role;
  const boss = f.isBoss;

  useFrame((_, dt0) => {
    const r = root.current; if (!r) return;
    const dt = Math.min(dt0, 0.05);
    r.position.set(f.pos.x, f.pos.y, f.pos.z);
    r.rotation.y = f.yaw;
    const P = pose.current, T = target.current;
    const frozen = !!f.st.freeze;
    if (!frozen) {
      computeTarget(f, T);
      const fast = f.anim.state === "cast" || f.anim.state === "attack" || f.anim.state === "hit" || f.anim.state === "dodge" ? 26 : f.alive ? 14 : 5;
      (Object.keys(P) as (keyof Pose)[]).forEach((k) => { P[k] += (T[k] - P[k]) * Math.min(1, fast * dt); });
      if (f.anim.state === "dodge") P.roll = T.roll;
    }
    if (legL.current) legL.current.rotation.x = P.legL;
    if (legR.current) legR.current.rotation.x = P.legR;
    if (armL.current) { armL.current.rotation.x = P.armLx; armL.current.rotation.z = P.armLz; }
    if (armR.current) { armR.current.rotation.x = P.armRx; armR.current.rotation.z = -P.armRz; }
    if (torso.current) { torso.current.rotation.x = P.lean; torso.current.rotation.y = P.twist; }
    if (head.current) head.current.rotation.x = P.headX;
    if (body.current) { body.current.position.y = P.bodyY + (P.roll > 0 && f.anim.state === "dodge" ? 0.2 : 0); body.current.rotation.x = f.anim.state === "dodge" ? P.roll : 0; body.current.scale.set(1 / Math.sqrt(P.squash), P.squash, 1 / Math.sqrt(P.squash)); }
    if (tilt.current) { tilt.current.rotation.x = -P.fall * 1.5; tilt.current.position.y = P.fall * 0.25; }
    if (orbs.current) { orbs.current.rotation.y += dt * 2.2; orbs.current.position.y = 1.5 + Math.sin(f.anim.t * 2) * 0.08; orbs.current.visible = f.alive; }
    // materials: hit flash, freeze tint
    const hf = f.hitFlash > 0 ? 1.2 : 0;
    robeMat.emissive.setRGB(hf, hf, hf); hatMat.emissive.setRGB(hf, hf, hf); skinMat.emissive.setRGB(hf, hf, hf);
    robeMat.color.set(f.color); if (frozen) robeMat.color.lerp(icy, 0.75);
    if (frozen) { skinMat.color.set("#cfeeff"); hatMat.color.set("#6aa8d0"); } else { skinMat.color.set(SKIN); hatMat.color.set(f.hat); }
    if (f.st.burn) { tmpC.set("#ff4a10"); robeMat.emissive.lerp(tmpC, 0.25 + Math.sin(f.anim.t * 20) * 0.1); }
    if (f.st.poison) { tmpC.set("#4a8a10"); robeMat.emissive.lerp(tmpC, 0.25); }
    if (f.st.paralyze) { tmpC.set("#ffe94d"); robeMat.emissive.lerp(tmpC, 0.4 + Math.sin(f.anim.t * 60) * 0.2); }
    if (bubble.current) {
      bubble.current.visible = f.shield > 0 && f.alive;
      if (bubble.current.visible) { const m = bubble.current.material as THREE.MeshBasicMaterial; m.opacity = 0.18 + Math.sin(f.anim.t * 6) * 0.05 + (f.reflectT > 0 ? 0.12 : 0); const sc = 1.25 + Math.sin(f.anim.t * 3) * 0.03; bubble.current.scale.setScalar(sc); }
    }
    if (bar.current) {
      bar.current.visible = f.alive;
      bar.current.quaternion.copy(camera.quaternion);
      bar.current.parent!.updateMatrixWorld();
      const q = new THREE.Quaternion(); r.getWorldQuaternion(q); bar.current.quaternion.premultiply(q.invert());
      const ratio = Math.max(0, f.hp / f.maxHp);
      if (barFill.current) { barFill.current.scale.x = Math.max(0.001, ratio); barFill.current.position.x = -(1 - ratio) * 0.5; (barFill.current.material as THREE.MeshBasicMaterial).color.set(ratio > 0.5 ? "#4cff7a" : ratio > 0.25 ? "#ffd23f" : "#ff4a4a"); }
    }
    if (marker.current) { marker.current.position.y = (2.75 + Math.sin(f.anim.t * 4) * 0.1) ; marker.current.rotation.y += dt * 2; }
    if (stat.current) {
      const keys = Object.keys(f.st);
      stat.current.visible = f.alive && keys.length > 0;
      stat.current.rotation.y += dt * 3;
      stat.current.children.forEach((c, i) => {
        const k = keys[i]; c.visible = !!k;
        if (k) { ((c as THREE.Mesh).material as THREE.MeshBasicMaterial).color.set(STATUS_COL[k] ?? "#fff").multiplyScalar(1.6); const a = (i / Math.max(1, keys.length)) * Math.PI * 2; c.position.set(Math.cos(a) * 0.5, 0, Math.sin(a) * 0.5); }
      });
    }
  });

  const legsGeo = useMemo(() => new THREE.CylinderGeometry(0.1, 0.09, 0.8, 7), []);
  const armGeo = useMemo(() => new THREE.CylinderGeometry(0.085, 0.07, 0.6, 7), []);
  const hornMat = useMemo(() => new THREE.MeshStandardMaterial({ color: "#e8dcc0", roughness: 0.5 }), []);
  return (
    <group ref={root} scale={s}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.03, 0]}><circleGeometry args={[0.75, 20]} /><meshBasicMaterial color="#000" transparent opacity={0.35} depthWrite={false} /></mesh>
      <group ref={tilt}>
        <group ref={body}>
          {/* legs */}
          <group ref={legL} position={[0.17, 0.85, 0]}>
            <mesh geometry={legsGeo} position={[0, -0.4, 0]} material={robeMat} castShadow />
            <mesh position={[0, -0.82, 0.06]} scale={[1, 0.7, 1.4]} castShadow><sphereGeometry args={[0.13, 8, 6]} /><meshStandardMaterial color={f.hat} roughness={0.7} /></mesh>
          </group>
          <group ref={legR} position={[-0.17, 0.85, 0]}>
            <mesh geometry={legsGeo} position={[0, -0.4, 0]} material={robeMat} castShadow />
            <mesh position={[0, -0.82, 0.06]} scale={[1, 0.7, 1.4]} castShadow><sphereGeometry args={[0.13, 8, 6]} /><meshStandardMaterial color={f.hat} roughness={0.7} /></mesh>
          </group>
          <group ref={torso} position={[0, 0.85, 0]}>
            {/* robe */}
            <mesh position={[0, 0.2, 0]} castShadow material={robeMat}><cylinderGeometry args={[0.27, 0.5, 1.15, 10]} /></mesh>
            <mesh position={[0, 0.62, 0]} material={accentMat}><torusGeometry args={[0.31, 0.04, 6, 14]} /></mesh>
            <mesh position={[0, 0.88, 0]} rotation={[Math.PI / 2, 0, 0]} material={accentMat}><torusGeometry args={[0.28, 0.05, 6, 14]} /></mesh>
            <mesh position={[0, 0.88, 0]} castShadow material={robeMat} scale={[1.5, 0.55, 1]}><sphereGeometry args={[0.24, 10, 8]} /></mesh>
            {/* arms (character's left = +x) */}
            <group ref={armL} position={[0.36, 0.88, 0]}>
              <mesh geometry={armGeo} position={[0, -0.3, 0]} material={robeMat} castShadow />
              <mesh position={[0, -0.64, 0]} material={accentMat}><sphereGeometry args={[0.1, 8, 6]} /></mesh>
            </group>
            <group ref={armR} position={[-0.36, 0.88, 0]}>
              <mesh geometry={armGeo} position={[0, -0.3, 0]} material={robeMat} castShadow />
              <mesh position={[0, -0.64, 0]} material={accentMat}><sphereGeometry args={[0.1, 8, 6]} /></mesh>
            </group>
            {/* head */}
            <group ref={head} position={[0, 1.15, 0]}>
              <mesh castShadow material={skinMat}><sphereGeometry args={[0.23, 12, 10]} /></mesh>
              <mesh position={[0.085, 0.02, 0.2]} material={accentMat}><sphereGeometry args={[0.038, 6, 5]} /></mesh>
              <mesh position={[-0.085, 0.02, 0.2]} material={accentMat}><sphereGeometry args={[0.038, 6, 5]} /></mesh>
              {(role === "player" || role === "caster" || role === "elite" || role === "elemental") && (
                <>
                  <mesh position={[0, 0.3, -0.02]} rotation={[-0.12, 0, 0]} castShadow material={hatMat}><coneGeometry args={[0.27, 0.62, 10]} /></mesh>
                  <mesh position={[0, 0.17, 0]} material={hatMat}><cylinderGeometry args={[0.4, 0.4, 0.04, 14]} /></mesh>
                  <mesh position={[0, 0.2, 0]} rotation={[Math.PI / 2, 0, 0]} material={accentMat}><torusGeometry args={[0.26, 0.03, 5, 14]} /></mesh>
                </>
              )}
              {(role === "melee" || role === "fast") && (
                <>
                  <mesh position={[0.17, 0.2, 0]} rotation={[0, 0, -0.5]} material={hornMat}><coneGeometry args={[0.06, 0.3, 6]} /></mesh>
                  <mesh position={[-0.17, 0.2, 0]} rotation={[0, 0, 0.5]} material={hornMat}><coneGeometry args={[0.06, 0.3, 6]} /></mesh>
                </>
              )}
              {role === "defender" && <mesh position={[0, 0.1, 0]} castShadow material={hatMat}><sphereGeometry args={[0.27, 10, 8, 0, Math.PI * 2, 0, Math.PI / 1.8]} /></mesh>}
              {role === "dummy" && <mesh position={[0, 0.2, 0]} material={hatMat}><cylinderGeometry args={[0.2, 0.25, 0.2, 8]} /></mesh>}
              {boss && [0, 1, 2, 3, 4, 5].map((i) => (
                <mesh key={i} position={[Math.cos((i / 6) * 6.28) * 0.24, 0.32, Math.sin((i / 6) * 6.28) * 0.24]} material={accentMat}><coneGeometry args={[0.05, 0.3, 5]} /></mesh>
              ))}
            </group>
            {(role === "defender" || role === "elite" || boss) && (
              <>
                <mesh position={[0.45, 0.85, 0]} castShadow material={hatMat} rotation={[0, 0, -0.3]}><boxGeometry args={[0.32, 0.12, 0.4]} /></mesh>
                <mesh position={[-0.45, 0.85, 0]} castShadow material={hatMat} rotation={[0, 0, 0.3]}><boxGeometry args={[0.32, 0.12, 0.4]} /></mesh>
              </>
            )}
            {role === "defender" && <mesh position={[0, 0.3, 0.5]} castShadow material={accentMat}><boxGeometry args={[0.7, 0.9, 0.08]} /></mesh>}
          </group>
        </group>
      </group>
      {/* elemental orbs */}
      <group ref={orbs} position={[0, 1.5, 0]}>
        <mesh position={[0.75, 0, 0]} material={orb0}><octahedronGeometry args={[0.1, 0]} /></mesh>
        <mesh position={[-0.75, 0, 0]} material={orb1}><octahedronGeometry args={[0.1, 0]} /></mesh>
      </group>
      <mesh ref={bubble} position={[0, 1.1, 0]} visible={false}><sphereGeometry args={[1, 18, 12]} /><meshBasicMaterial color={f.accent} transparent opacity={0.2} depthWrite={false} blending={THREE.AdditiveBlending} side={THREE.DoubleSide} /></mesh>
      <group ref={stat} position={[0, 2.5, 0]} visible={false}>
        {[0, 1, 2, 3, 4].map((i) => <mesh key={i} visible={false}><sphereGeometry args={[0.08, 6, 5]} /><meshBasicMaterial color="#fff" /></mesh>)}
      </group>
      {isPlayer && (
        <mesh ref={marker} position={[0, 2.8, 0]} rotation={[Math.PI, 0, 0]}><coneGeometry args={[0.2, 0.4, 4]} /><meshBasicMaterial color={new THREE.Color(f.slot === 0 ? "#4ab8ff" : "#ff5a4a").multiplyScalar(1.6)} /></mesh>
      )}
      <group position={[0, boss ? 3.1 : 2.45, 0]}>
        <group ref={bar} scale={boss ? 1.6 : 1}>
          <mesh renderOrder={20}><planeGeometry args={[1.14, 0.16]} /><meshBasicMaterial color="#000" transparent opacity={0.6} depthTest={false} /></mesh>
          <mesh ref={barFill} position={[0, 0, 0.001]} renderOrder={21} scale={[1, 1, 1]}><planeGeometry args={[1.08, 0.1]} /><meshBasicMaterial color="#4cff7a" depthTest={false} /></mesh>
        </group>
      </group>
    </group>
  );
}
