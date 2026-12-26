"use client";
import { Stars } from "@react-three/drei";
import { Bloom, EffectComposer, Vignette } from "@react-three/postprocessing";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { ArenaDef, Obstacle } from "@/game/data/arenas";
import { cam } from "@/game/input";
import type { Match } from "@/game/runtime";
import { hexToRgb } from "@/game/sim/fx";
import type { World, Zone } from "@/game/sim/world";
import { useGame } from "@/game/store";
import { ActorsView } from "./Characters";

const dummy = new THREE.Object3D();
const tmpV = new THREE.Vector3();
const tmpV2 = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);
const tmpQ = new THREE.Quaternion();
const tmpS = new THREE.Vector3();
const tmpC = new THREE.Color();

function glowTexture() {
  const c = document.createElement("canvas"); c.width = c.height = 64;
  const g = c.getContext("2d")!; const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, "rgba(255,255,255,1)"); grad.addColorStop(0.35, "rgba(255,255,255,0.55)"); grad.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = grad; g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c); return t;
}

// ───────── driver: simulation + camera ─────────
function Driver({ match }: { match: Match }) {
  const { camera, scene } = useThree();
  const settings = useGame.getState().save.settings;
  const sm = useRef(new THREE.Vector3());
  const lastKey = useRef(-1);
  useFrame((_, dt) => {
    const w = match.world; const p = w.player;
    match.tick(Math.min(dt, 0.1));
    // atmosphere (re-applied when arena changes)
    if (lastKey.current !== w.arenaKey) {
      lastKey.current = w.arenaKey;
      scene.background = new THREE.Color(w.arena.sky);
      scene.fog = new THREE.Fog(w.arena.fog, 25, w.arena.fogFar);
    }
    // lock-on camera assist
    if (w.lockTarget) {
      const t = w.actorById(w.lockTarget);
      if (t && t.alive) { const target = Math.atan2(-(t.x - p.x), -(t.z - p.z)); let d = target - cam.yaw; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; cam.yaw += d * Math.min(1, dt * 5); }
    }
    const target = tmpV.set(p.x, p.y + 1.5, p.z);
    const sy = Math.sin(cam.yaw), cy = Math.cos(cam.yaw), cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch);
    const rx = cy, rz = -sy; // camera right
    let dist = cam.dist;
    // simple camera collision against props
    for (let k = 1; k <= 6; k++) {
      const t = (k / 6) * dist;
      const px = target.x + sy * cp * t + rx * 0.9 * (t / dist), pz = target.z + cy * cp * t + rz * 0.9 * (t / dist), py = target.y + sp * t;
      let hit = false;
      for (const o of w.obstacles) if (o.solid !== false && py < o.h && Math.hypot(px - o.x, pz - o.z) < o.r + 0.2) { hit = true; break; }
      if (hit) { dist = Math.max(2, t - 0.8); break; }
    }
    const desired = tmpV2.set(target.x + sy * cp * dist + rx * 0.9, Math.max(0.5, target.y + sp * dist), target.z + cy * cp * dist + rz * 0.9);
    const lim = w.arena.radius + 14; const r = Math.hypot(desired.x, desired.z); if (r > lim) { desired.x *= lim / r; desired.z *= lim / r; }
    sm.current.lerp(desired, 1 - Math.exp(-16 * dt));
    camera.position.copy(sm.current);
    if (settings.shake && w.shake > 0) camera.position.add(tmpS.set((Math.random() - 0.5) * w.shake * 0.5, (Math.random() - 0.5) * w.shake * 0.5, (Math.random() - 0.5) * w.shake * 0.5));
    camera.lookAt(target.x + rx * 0.9, target.y + 0.1 - sp * 1.0, target.z + rz * 0.9);
    const cm = camera as THREE.PerspectiveCamera;
    const wantFov = settings.fov + (w.input.sprint && (w.input.ax || w.input.az) ? 6 : 0) + (w.flashScreen > 0 ? 4 : 0);
    if (Math.abs(cm.fov - wantFov) > 0.05) { cm.fov += (wantFov - cm.fov) * Math.min(1, dt * 6); cm.updateProjectionMatrix(); }
    camera.updateMatrixWorld();
    const dir = camera.getWorldDirection(tmpV);
    const i = w.input;
    i.camX = camera.position.x; i.camY = camera.position.y; i.camZ = camera.position.z; i.dirX = dir.x; i.dirY = dir.y; i.dirZ = dir.z;
  });
  useEffect(() => { sm.current.copy(camera.position); }, [camera]);
  return null;
}

// ───────── arena ─────────
function Prop({ o, a }: { o: Obstacle; a: ArenaDef }) {
  const c1 = o.color ?? a.propColor; const c2 = a.propColor2;
  const ref = useRef<THREE.Group>(null);
  useFrame((s) => { if (ref.current && o.ttl !== undefined) { ref.current.scale.y = Math.min(1, (o.ttl) * 2, (1 - Math.max(0, 0.3 - o.ttl))); } if (ref.current && o.kind === "crystal") ref.current.rotation.y = s.clock.elapsedTime * 0.1; });
  const em = (c: string, i = 0.9) => <meshStandardMaterial color={c} emissive={c} emissiveIntensity={i} roughness={0.25} />;
  const body = <meshStandardMaterial color={c1} roughness={0.8} />;
  let inner: React.ReactNode = null;
  switch (o.kind) {
    case "pillar": inner = (<><mesh position={[0, o.h / 2, 0]} castShadow receiveShadow><cylinderGeometry args={[o.r * 0.8, o.r, o.h, 10]} />{body}</mesh><mesh position={[0, o.h, 0]}><cylinderGeometry args={[o.r * 1.15, o.r * 0.9, 0.5, 10]} />{body}</mesh><mesh position={[0, o.h * 0.7, 0]} rotation={[Math.PI / 2, 0, 0]}><torusGeometry args={[o.r * 0.85, 0.07, 6, 16]} />{em(c2, 1.2)}</mesh></>); break;
    case "spire": inner = (<><mesh position={[0, o.h / 2, 0]} castShadow><coneGeometry args={[o.r, o.h, 6]} />{<meshStandardMaterial color={c1} roughness={0.2} metalness={0.2} emissive={c2} emissiveIntensity={0.15} />}</mesh></>); break;
    case "crystal": inner = (<><mesh position={[0, o.h / 2, 0]} scale={[1, o.h / (o.r * 2), 1]} castShadow><octahedronGeometry args={[o.r, 0]} />{em(c1, 0.6)}</mesh><mesh position={[o.r * 0.9, o.h * 0.22, 0]} rotation={[0, 0, -0.5]}><octahedronGeometry args={[o.r * 0.45, 0]} />{em(c2, 0.5)}</mesh></>); break;
    case "tree": inner = (<><mesh position={[0, o.h * 0.3, 0]} castShadow><cylinderGeometry args={[o.r * 0.45, o.r * 0.7, o.h * 0.6, 7]} /><meshStandardMaterial color="#4a3426" roughness={1} /></mesh>{[0, 1, 2].map((i) => (<mesh key={i} position={[0, o.h * (0.55 + i * 0.17), 0]} castShadow><coneGeometry args={[o.r * (2.2 - i * 0.5), o.h * 0.35, 8]} />{<meshStandardMaterial color={c1} roughness={0.9} />}</mesh>))}</>); break;
    case "statue": inner = (<><mesh position={[0, 0.5, 0]} castShadow><boxGeometry args={[o.r * 2, 1, o.r * 2]} />{body}</mesh><mesh position={[0, o.h * 0.5 + 0.4, 0]} castShadow><capsuleGeometry args={[o.r * 0.55, o.h * 0.5, 4, 8]} />{body}</mesh><mesh position={[0, o.h + 0.5, 0]}><icosahedronGeometry args={[o.r * 0.45, 0]} />{em(c2, 0.8)}</mesh></>); break;
    case "rock": inner = (<mesh position={[0, o.h * 0.4, 0]} scale={[1, o.h / (o.r * 1.6), 1]} castShadow receiveShadow><dodecahedronGeometry args={[o.r, 0]} />{o.color ? <meshStandardMaterial color={c1} emissive={c1} emissiveIntensity={0.3} roughness={0.4} /> : body}</mesh>); break;
    case "brazier": inner = (<><mesh position={[0, 0.5, 0]} castShadow><cylinderGeometry args={[o.r * 0.9, o.r * 0.5, 1, 8]} />{body}</mesh><mesh position={[0, 1.3, 0]}><coneGeometry args={[o.r * 0.7, 1.2, 6]} />{em(c2, 2)}</mesh></>); break;
    case "obelisk": inner = (<><mesh position={[0, o.h / 2, 0]} castShadow><cylinderGeometry args={[o.r * 0.55, o.r, o.h, 4]} />{body}</mesh><mesh position={[0, o.h + 0.5, 0]}><octahedronGeometry args={[o.r * 0.5, 0]} />{em(c2, 1.4)}</mesh></>); break;
    case "mushroom": inner = (<><mesh position={[0, o.h * 0.35, 0]}><cylinderGeometry args={[o.r * 0.25, o.r * 0.35, o.h * 0.7, 7]} /><meshStandardMaterial color="#e8dcc0" /></mesh><mesh position={[0, o.h * 0.75, 0]} scale={[1, 0.55, 1]}><sphereGeometry args={[o.r, 10, 8, 0, Math.PI * 2, 0, Math.PI / 2]} />{em(c2, 0.5)}</mesh></>); break;
  }
  return <group ref={ref} position={[o.x, 0, o.z]}>{inner}</group>;
}

function ObstaclesView({ world }: { world: World }) {
  const [list, setList] = useState<Obstacle[]>([]);
  const sig = useRef("");
  useFrame(() => {
    let s = world.arenaKey + ":"; for (const o of world.obstacles) s += o.id + ",";
    if (s !== sig.current) { sig.current = s; setList([...world.obstacles]); }
  });
  return <>{list.map((o) => <Prop key={`${world.arenaKey}-${o.id}`} o={o} a={world.arena} />)}</>;
}

function ArenaScenery({ a, quality }: { a: ArenaDef; quality: string }) {
  const R = a.radius;
  const wall = useRef<THREE.Mesh>(null);
  const hz = useRef<THREE.Group>(null);
  useFrame((s) => {
    if (wall.current) (wall.current.material as THREE.MeshBasicMaterial).opacity = 0.1 + Math.sin(s.clock.elapsedTime * 1.5) * 0.04;
    if (hz.current) hz.current.children.forEach((c, i) => { const m = (c as THREE.Mesh).material as THREE.MeshStandardMaterial; m.emissiveIntensity = 0.6 + Math.sin(s.clock.elapsedTime * 2 + i) * 0.3; });
  });
  const rocks = useMemo(() => Array.from({ length: quality === "low" ? 6 : 14 }, (_, i) => ({ ang: (i / 14) * Math.PI * 2, r: R + 8 + (i % 3) * 7, s: 1.5 + (i % 4) * 1.4, y: -3 + (i % 5) * 3 })), [R, quality]);
  const hazardColor: Record<string, string> = { lava: "#ff4a10", ice: "#d8f3ff", lightning: "#ffe94a", poison: "#7be22b", void: "#6a2bd6", crystal: "#ff9bf2", gravity: "#7d6bff", thorns: "#3a8a3a" };
  const world = useMemo(() => null, []); void world;
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow position={[0, -0.01, 0]}><circleGeometry args={[R + 3, 72]} /><meshStandardMaterial color={a.ground} roughness={0.95} /></mesh>
      {[0.25, 0.55, 0.85].map((f, i) => (<mesh key={i} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01 + i * 0.003, 0]}><ringGeometry args={[R * f - 0.6, R * f, 64]} /><meshStandardMaterial color={a.ground2} roughness={0.9} emissive={a.accent} emissiveIntensity={i === 1 ? 0.35 : 0.08} /></mesh>))}
      {Array.from({ length: 12 }, (_, i) => { const an = (i / 12) * Math.PI * 2; return (<mesh key={i} rotation={[-Math.PI / 2, 0, an]} position={[Math.cos(an) * R * 0.4, 0.02, Math.sin(an) * R * 0.4]}><planeGeometry args={[0.35, R * 0.4]} /><meshBasicMaterial color={a.accent} transparent opacity={0.18} /></mesh>); })}
      <mesh ref={wall} position={[0, 3, 0]}><cylinderGeometry args={[R + 0.6, R + 0.6, 6, 64, 1, true]} /><meshBasicMaterial color={a.accent} transparent opacity={0.12} side={THREE.DoubleSide} depthWrite={false} blending={THREE.AdditiveBlending} /></mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.05, 0]}><ringGeometry args={[R - 0.2, R + 0.7, 64]} /><meshBasicMaterial color={a.accent} transparent opacity={0.55} blending={THREE.AdditiveBlending} /></mesh>
      {a.floating && <mesh position={[0, -R * 0.5, 0]} rotation={[Math.PI, 0, 0]}><coneGeometry args={[R + 3, R, 12]} /><meshStandardMaterial color={a.ground} roughness={1} flatShading /></mesh>}
      {rocks.map((r, i) => (<mesh key={i} position={[Math.cos(r.ang) * r.r, a.floating ? r.y : r.s * 0.6, Math.sin(r.ang) * r.r]} castShadow={false}>{a.floating ? <dodecahedronGeometry args={[r.s, 0]} /> : <coneGeometry args={[r.s * 1.2, r.s * (3 + (i % 3)), 5]} />}<meshStandardMaterial color={a.propColor} roughness={1} flatShading emissive={a.propColor2} emissiveIntensity={0.05} /></mesh>))}
      <group ref={hz}>
        {world === null && null}
      </group>
      {a.hazards.map((h, i) => (<mesh key={i} rotation={[-Math.PI / 2, 0, 0]} position={[h.x, 0.04, h.z]}><circleGeometry args={[h.r, 32]} /><meshStandardMaterial color={hazardColor[h.kind]} emissive={hazardColor[h.kind]} emissiveIntensity={h.kind === "ice" ? 0.1 : 0.9} transparent opacity={h.kind === "ice" ? 0.7 : 0.55} roughness={h.kind === "ice" ? 0.05 : 0.5} /></mesh>))}
      {a.stars && <Stars radius={140} depth={50} count={quality === "low" ? 800 : 3000} factor={5} fade speed={0.6} />}
      <mesh position={[-90, 55, -120]}><sphereGeometry args={[14, 16, 12]} /><meshBasicMaterial color={a.accent} fog={false} /></mesh>
    </group>
  );
}

function Lights({ match }: { match: Match }) {
  const sun = useRef<THREE.DirectionalLight>(null);
  const a = match.world.arena;
  const q = match.world.opts.quality;
  useFrame(() => {
    const p = match.world.player; const l = sun.current; if (!l) return;
    l.position.set(p.x + 25, 40, p.z + 15); l.target.position.set(p.x, 0, p.z); l.target.updateMatrixWorld();
  });
  return (
    <>
      <ambientLight intensity={0.35 + a.ambient * 0.5} />
      <hemisphereLight args={[a.sun, a.ground, 0.45]} />
      <directionalLight ref={sun} color={a.sun} intensity={1.4} castShadow={q !== "low"} shadow-mapSize={q === "high" ? [2048, 2048] : [1024, 1024]} shadow-camera-left={-34} shadow-camera-right={34} shadow-camera-top={34} shadow-camera-bottom={-34} shadow-camera-far={110} shadow-bias={-0.0006} />
    </>
  );
}

// ───────── projectiles & particles (instanced) ─────────
function ProjectilesView({ world, tex }: { world: World; tex: THREE.Texture }) {
  const core = useRef<THREE.InstancedMesh>(null); const glow = useRef<THREE.InstancedMesh>(null);
  const { camera } = useThree();
  useFrame(() => {
    const c = core.current, g = glow.current; if (!c || !g) return;
    let n = 0;
    for (const p of world.projectiles) {
      if (!p.alive || n >= 500) continue;
      const s = Math.max(0.12, p.spell.size * 0.8);
      dummy.position.set(p.x, p.y, p.z); dummy.quaternion.identity(); dummy.scale.set(s, s, s); dummy.updateMatrix(); c.setMatrixAt(n, dummy.matrix);
      const rgb = hexToRgb(p.spell.color2); tmpC.setRGB(rgb[0], rgb[1], rgb[2]); c.setColorAt(n, tmpC);
      dummy.quaternion.copy(camera.quaternion); const gs = s * 4.5; dummy.scale.set(gs, gs, gs); dummy.updateMatrix(); g.setMatrixAt(n, dummy.matrix);
      const r2 = hexToRgb(p.spell.color); tmpC.setRGB(r2[0], r2[1], r2[2]); g.setColorAt(n, tmpC);
      n++;
    }
    c.count = n; g.count = n; c.instanceMatrix.needsUpdate = true; g.instanceMatrix.needsUpdate = true;
    if (c.instanceColor) c.instanceColor.needsUpdate = true; if (g.instanceColor) g.instanceColor.needsUpdate = true;
  });
  return (
    <>
      <instancedMesh ref={core} args={[undefined, undefined, 500]} frustumCulled={false}><icosahedronGeometry args={[1, 1]} /><meshBasicMaterial toneMapped={false} /></instancedMesh>
      <instancedMesh ref={glow} args={[undefined, undefined, 500]} frustumCulled={false}><planeGeometry args={[1, 1]} /><meshBasicMaterial map={tex} transparent depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} /></instancedMesh>
    </>
  );
}

function ParticlesView({ world, tex }: { world: World; tex: THREE.Texture }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const { camera } = useThree();
  const max = world.fx.particles.max;
  useFrame(() => {
    const m = ref.current; if (!m) return; const P = world.fx.particles; let n = 0;
    dummy.quaternion.copy(camera.quaternion);
    for (let i = 0; i < P.max; i++) {
      const l = P.life[i]; if (l <= 0) continue;
      const f = l / P.maxLife[i]; const s = P.size[i] * (0.4 + f * 0.9) * 2.2;
      dummy.position.set(P.px[i], P.py[i], P.pz[i]); dummy.scale.set(s, s, s); dummy.updateMatrix(); m.setMatrixAt(n, dummy.matrix);
      tmpC.setRGB(P.cr[i] * f * 1.4, P.cg[i] * f * 1.4, P.cb[i] * f * 1.4); m.setColorAt(n, tmpC); n++;
    }
    m.count = n; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true;
  });
  return <instancedMesh ref={ref} args={[undefined, undefined, max]} frustumCulled={false}><planeGeometry args={[1, 1]} /><meshBasicMaterial map={tex} transparent depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} /></instancedMesh>;
}

// ───────── rings, arcs, beams, numbers ─────────
function EffectsView({ world }: { world: World }) {
  const rings = useRef<THREE.Group>(null); const arcs = useRef<THREE.Group>(null); const beams = useRef<THREE.Group>(null);
  const ringGeo = useMemo(() => new THREE.RingGeometry(0.92, 1, 48), []);
  const cylGeo = useMemo(() => new THREE.CylinderGeometry(1, 1, 1, 6, 1, true), []);
  const mats = useMemo(() => Array.from({ length: 64 }, () => new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false })), []);
  useEffect(() => () => { ringGeo.dispose(); cylGeo.dispose(); mats.forEach((m) => m.dispose()); }, [ringGeo, cylGeo, mats]);
  useFrame(() => {
    const R = rings.current, A = arcs.current, B = beams.current;
    if (R) R.children.forEach((c, i) => {
      const r = world.fx.rings[i]; c.visible = !!r; if (!r) return;
      const k = r.t / r.dur; const s = r.r0 + (r.r1 - r.r0) * (1 - Math.pow(1 - k, 2));
      c.position.set(r.x, r.y + 0.08, r.z); c.scale.set(s, s, s);
      const m = (c as THREE.Mesh).material as THREE.MeshBasicMaterial; m.color.set(r.color); m.opacity = (1 - k) * 0.9;
    });
    if (A) A.children.forEach((c, i) => {
      const a = world.fx.arcs[i]; c.visible = !!a; if (!a) return;
      tmpV.set(a.ax, a.ay, a.az); tmpV2.set(a.bx, a.by, a.bz); const len = tmpV.distanceTo(tmpV2);
      c.position.copy(tmpV).lerp(tmpV2, 0.5); c.scale.set(0.07, len, 0.07); tmpQ.setFromUnitVectors(UP, tmpV2.sub(tmpV).normalize()); c.quaternion.copy(tmpQ);
      const m = (c as THREE.Mesh).material as THREE.MeshBasicMaterial; m.color.set(a.color); m.opacity = Math.min(1, a.t * 8);
    });
    if (B) B.children.forEach((c, i) => {
      const b = world.beams[i]; c.visible = !!b; if (!b) return;
      tmpV.set(b.ox, b.oy, b.oz); tmpV2.set(b.dx, b.dy, b.dz);
      c.position.copy(tmpV).addScaledVector(tmpV2, b.len / 2); c.scale.set(0.28 + Math.sin(performance.now() / 40) * 0.06, b.len, 0.28); c.quaternion.setFromUnitVectors(UP, tmpV2.normalize());
      const m = (c as THREE.Mesh).material as THREE.MeshBasicMaterial; m.color.set(b.spell.color); m.opacity = 0.75;
    });
  });
  return (
    <>
      <group ref={rings}>{Array.from({ length: 48 }, (_, i) => (<mesh key={i} geometry={ringGeo} material={mats[i]} rotation={[-Math.PI / 2, 0, 0]} visible={false} />))}</group>
      <group ref={arcs}>{Array.from({ length: 12 }, (_, i) => (<mesh key={i} geometry={cylGeo} material={mats[48 + i]} visible={false} />))}</group>
      <group ref={beams}>{Array.from({ length: 4 }, (_, i) => (<mesh key={i} geometry={cylGeo} material={mats[60 + i]} visible={false} />))}</group>
    </>
  );
}

const numCache = new Map<string, THREE.CanvasTexture>();
function numTex(text: string, color: string, big: boolean) {
  const key = `${text}|${color}|${big}`;
  let t = numCache.get(key);
  if (!t) {
    if (numCache.size > 300) { numCache.forEach((x) => x.dispose()); numCache.clear(); }
    const c = document.createElement("canvas"); c.width = 256; c.height = 96; const g = c.getContext("2d")!;
    g.font = `900 ${big ? 46 : 56}px system-ui, sans-serif`; g.textAlign = "center"; g.textBaseline = "middle"; g.lineWidth = 10; g.strokeStyle = "rgba(0,0,0,0.85)"; g.strokeText(text, 128, 48); g.fillStyle = color; g.fillText(text, 128, 48);
    t = new THREE.CanvasTexture(c); numCache.set(key, t);
  }
  return t;
}
function NumbersView({ world }: { world: World }) {
  const g = useRef<THREE.Group>(null);
  const show = useGame.getState().save.settings.damageNumbers;
  useFrame(() => {
    const grp = g.current; if (!grp) return;
    grp.children.forEach((c, i) => {
      const n = world.fx.numbers[i]; const sp = c as THREE.Sprite; sp.visible = !!n && show; if (!n || !show) return;
      sp.position.set(n.x, n.y, n.z); const s = n.crit ? 2.6 : n.big ? 2.4 : 1.6; sp.scale.set(s * 2.0, s * 0.75, 1);
      const m = sp.material as THREE.SpriteMaterial; const tx = numTex(n.text, n.color, n.big); if (m.map !== tx) { m.map = tx; m.needsUpdate = true; } m.opacity = Math.min(1, n.t * 2.2);
    });
  });
  return <group ref={g}>{Array.from({ length: 28 }, (_, i) => (<sprite key={i} visible={false}><spriteMaterial transparent depthTest={false} /></sprite>))}</group>;
}

// ───────── zones ─────────
function ZoneItem({ z }: { z: Zone }) {
  const g = useRef<THREE.Group>(null); const fill = useRef<THREE.Mesh>(null); const ring = useRef<THREE.Mesh>(null);
  const tele = z.mode === "telegraph"; const trap = z.mode === "trap";
  useFrame((s) => {
    if (!g.current) return;
    g.current.position.set(z.x, 0.07, z.z);
    const k = tele ? 1 - z.t / z.maxT : 0;
    if (fill.current) { const m = fill.current.material as THREE.MeshBasicMaterial; m.opacity = tele ? 0.12 + k * 0.4 : trap ? 0.1 : 0.2 + Math.sin(s.clock.elapsedTime * 4) * 0.05; }
    if (ring.current) { const sc = tele ? 1 - k * 0.0 : 1; ring.current.scale.set(sc, sc, sc); if (tele) { const inner = 0.05 + k * 0.95; (fill.current as THREE.Mesh).scale.set(inner, inner, inner); } else ring.current.rotation.z += 0.01; }
  });
  const col = tele ? (z.team === 0 ? z.spell.color : "#ff4a3a") : z.spell.color;
  return (
    <group ref={g} rotation={[-Math.PI / 2, 0, 0]}>
      <mesh ref={fill}><circleGeometry args={[z.radius, 40]} /><meshBasicMaterial color={col} transparent opacity={0.2} depthWrite={false} blending={THREE.AdditiveBlending} /></mesh>
      <mesh ref={ring}><ringGeometry args={[z.radius - 0.2, z.radius, 48]} /><meshBasicMaterial color={tele ? "#ffffff" : col} transparent opacity={tele ? 0.85 : 0.6} depthWrite={false} blending={THREE.AdditiveBlending} /></mesh>
    </group>
  );
}
function ZonesView({ world }: { world: World }) {
  const [list, setList] = useState<Zone[]>([]); const sig = useRef("");
  useFrame(() => { let s = ""; for (const z of world.zones) if (z.alive) s += z.id + ","; if (s !== sig.current) { sig.current = s; setList(world.zones.filter((z) => z.alive)); } });
  return <>{list.map((z) => <ZoneItem key={z.id} z={z} />)}</>;
}

// ───────── lock-on / target indicator ─────────
function TargetMarker({ world }: { world: World }) {
  const g = useRef<THREE.Group>(null);
  useFrame((s) => {
    const m = g.current; if (!m) return;
    const t = world.lockTarget ? world.actorById(world.lockTarget) : world.softTarget();
    m.visible = !!t && t.alive;
    if (t && t.alive) { m.position.set(t.x, t.y + 0.1, t.z); const sc = t.radius + 0.7; m.scale.set(sc, sc, sc); m.rotation.z = s.clock.elapsedTime * (world.lockTarget ? 2 : 0.6); ((m.children[0] as THREE.Mesh).material as THREE.MeshBasicMaterial).color.set(world.lockTarget ? "#ff4a4a" : "#ffffff"); }
  });
  return (<group ref={g} rotation={[-Math.PI / 2, 0, 0]} visible={false}><mesh><ringGeometry args={[0.9, 1, 4]} /><meshBasicMaterial color="#fff" transparent opacity={0.8} depthTest={false} /></mesh></group>);
}

export function SceneContents({ match, tex, arenaKey }: { match: Match; tex: THREE.Texture | null; arenaKey: number }) {
  const w = match.world;
  return (
    <>
      <Driver match={match} />
      <Lights match={match} />
      <ArenaScenery key={arenaKey} a={w.arena} quality={w.opts.quality} />
      <ObstaclesView world={w} />
      <ActorsView world={w} />
      <ZonesView world={w} />
      <EffectsView world={w} />
      <NumbersView world={w} />
      <TargetMarker world={w} />
      {tex && <ProjectilesView world={w} tex={tex} />}
      {tex && <ParticlesView world={w} tex={tex} />}
    </>
  );
}

export default function GameCanvas({ match }: { match: Match }) {
  const q = match.world.opts.quality;
  const [tex, setTex] = useState<THREE.Texture | null>(null);
  const [key, setKey] = useState(match.world.arenaKey);
  useEffect(() => { const t = glowTexture(); setTex(t); return () => t.dispose(); }, []);
  const w = match.world;
  useEffect(() => { const id = setInterval(() => setKey((k) => (k === w.arenaKey ? k : w.arenaKey)), 200); return () => clearInterval(id); }, [w]);
  return (
    <Canvas
      shadows={q !== "low"}
      dpr={q === "high" ? [1, 2] : q === "medium" ? [1, 1.5] : 1}
      camera={{ fov: 70, near: 0.2, far: 400, position: [0, 6, 14] }}
      gl={{ antialias: q !== "low", powerPreference: "high-performance" }}
      style={{ position: "absolute", inset: 0 }}
    >
      <SceneContents match={match} tex={tex} arenaKey={key} />
      {q === "high" && (
        <EffectComposer multisampling={0}>
          <Bloom intensity={0.9} luminanceThreshold={0.65} luminanceSmoothing={0.3} mipmapBlur />
          <Vignette eskil={false} offset={0.2} darkness={0.55} />
        </EffectComposer>
      )}
    </Canvas>
  );
}
