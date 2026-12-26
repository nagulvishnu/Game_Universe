import { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { getArena } from "../game/arenas";
import type { ArenaTheme } from "../game/arenas";
import { ARENA_R, PILLARS } from "../game/world";
import { useGameUi } from "../game/modes";
import { useStore } from "../game/store";
import { audio } from "../game/audio";

function floorTextures(t: ArenaTheme) {
  const S = 1024;
  const base = document.createElement("canvas"); base.width = base.height = S;
  const g = base.getContext("2d")!;
  g.fillStyle = t.floor2; g.fillRect(0, 0, S, S);
  // stone tiles
  const rng = (() => { let s = 7; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; })();
  const n = 16;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const x = (i / n) * S, y = (j / n) * S;
    const sh = 0.8 + rng() * 0.35;
    g.fillStyle = shade(t.floor, sh); g.fillRect(x + 2, y + 2, S / n - 4, S / n - 4);
  }
  for (let i = 0; i < 2500; i++) { g.fillStyle = `rgba(0,0,0,${rng() * 0.08})`; g.fillRect(rng() * S, rng() * S, 2 + rng() * 6, 2 + rng() * 6); }
  const em = document.createElement("canvas"); em.width = em.height = S;
  const e = em.getContext("2d")!;
  e.fillStyle = "#000"; e.fillRect(0, 0, S, S);
  e.translate(S / 2, S / 2);
  const R = S / 2;
  e.strokeStyle = "#fff"; e.fillStyle = "#fff";
  const ring = (r: number, w: number) => { e.lineWidth = w; e.beginPath(); e.arc(0, 0, r * R, 0, 7); e.stroke(); };
  ring(0.97, 10); ring(0.9, 3); ring(0.62, 6); ring(0.58, 2); ring(0.22, 5); ring(0.14, 2);
  // elemental glyphs around rings
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    e.save(); e.rotate(a); e.translate(0, -R * 0.76);
    e.lineWidth = 4;
    const sides = 3 + (i % 5);
    e.beginPath();
    for (let k = 0; k <= sides; k++) { const aa = (k / sides) * Math.PI * 2; const px = Math.sin(aa) * 30, py = -Math.cos(aa) * 30; if (k) e.lineTo(px, py); else e.moveTo(px, py); }
    e.stroke();
    e.beginPath(); e.arc(0, 0, 8 + (i % 3) * 3, 0, 7); e.stroke();
    if (i % 2) { e.beginPath(); e.moveTo(-18, 0); e.lineTo(18, 0); e.moveTo(0, -18); e.lineTo(0, 18); e.stroke(); }
    e.restore();
  }
  for (let i = 0; i < 48; i++) { e.save(); e.rotate((i / 48) * Math.PI * 2); e.fillRect(-1.5, -R * 0.935, 3, i % 4 ? 12 : 26); e.restore(); }
  e.lineWidth = 4;
  e.beginPath();
  for (let i = 0; i < 8; i++) { const a = (i * 3 / 8) * Math.PI * 2; e.lineTo(Math.sin(a) * R * 0.5, -Math.cos(a) * R * 0.5); }
  e.closePath(); e.stroke();
  e.beginPath();
  for (let i = 0; i < 6; i++) { const a = (i * 2 / 6) * Math.PI * 2; e.lineTo(Math.sin(a) * R * 0.34, -Math.cos(a) * R * 0.34); }
  e.closePath(); e.stroke();
  const mk = (c: HTMLCanvasElement) => { const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 4; return tx; };
  return { map: mk(base), emissive: mk(em) };
}
function shade(hex: string, k: number) { const c = new THREE.Color(hex); c.multiplyScalar(k); return "#" + c.getHexString(); }

function skyMaterial(t: ArenaTheme) {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: new THREE.Color(t.skyTop) }, bottom: { value: new THREE.Color(t.skyBottom) } },
    vertexShader: "varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }",
    fragmentShader: "uniform vec3 top; uniform vec3 bottom; varying vec3 vP; void main(){ float h = clamp(normalize(vP).y*1.4+0.1,0.,1.); gl_FragColor = vec4(mix(bottom, top, pow(h,0.8)),1.); }",
  });
}

function Backdrop({ t, q }: { t: ArenaTheme; q: string }) {
  const grp = useRef<THREE.Group>(null);
  const anim = useRef<THREE.Object3D[]>([]);
  const lightningLight = useRef<THREE.PointLight>(null);
  const flash = useRef(0);
  const items = useMemo(() => {
    const out: { geo: string; pos: [number, number, number]; scale: [number, number, number]; color: string; emissive?: string; ei?: number; rot?: [number, number, number]; op?: number; spin?: number }[] = [];
    let s = 11; const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
    const ring = (n: number, d0: number, d1: number, fn: (a: number, d: number, i: number) => void) => { for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2 + r() * 0.3; fn(a, d0 + r() * (d1 - d0), i); } };
    switch (t.backdrop) {
      case "volcano":
        ring(5, 48, 62, (a, d, i) => { const h = 18 + r() * 16; out.push({ geo: "cone", pos: [Math.cos(a) * d, h / 2 - 4, Math.sin(a) * d], scale: [12 + r() * 8, h, 12 + r() * 8], color: "#2a1614" }); if (i % 2 === 0) out.push({ geo: "sphere", pos: [Math.cos(a) * d, h - 4, Math.sin(a) * d], scale: [3, 1.2, 3], color: "#ff5a1f", emissive: "#ff5a1f", ei: 2 }); });
        ring(30, 22, 26, (a, d) => out.push({ geo: "cone", pos: [Math.cos(a) * d, 1.5 + r() * 2, Math.sin(a) * d], scale: [1.5 + r() * 2, 3 + r() * 5, 1.5 + r() * 2], color: "#1a1012" }));
        break;
      case "ice":
        ring(26, 24, 40, (a, d) => { const h = 6 + r() * 16; out.push({ geo: "cone", pos: [Math.cos(a) * d, h / 2 - 2, Math.sin(a) * d], scale: [2 + r() * 3, h, 2 + r() * 3], color: "#bfe8ff", emissive: "#6ab8e8", ei: 0.5, op: 0.85 }); });
        out.push({ geo: "plane", pos: [0, 28, -48], scale: [90, 18, 1], color: "#6bffd6", emissive: "#6bffd6", ei: 1, op: 0.18, spin: 1 }, { geo: "plane", pos: [-20, 32, -40], scale: [80, 14, 1], color: "#b06bff", emissive: "#b06bff", ei: 1, op: 0.15, spin: 2 });
        break;
      case "storm":
        ring(22, 30, 50, (a, d) => out.push({ geo: "sphere", pos: [Math.cos(a) * d, 8 + r() * 14, Math.sin(a) * d], scale: [10 + r() * 10, 4 + r() * 4, 10 + r() * 8], color: "#262d44", op: 0.95 }));
        ring(8, 22, 28, (a, d) => out.push({ geo: "box", pos: [Math.cos(a) * d, 4 + r() * 6, Math.sin(a) * d], scale: [2, 10 + r() * 14, 2], color: "#1c2030" }));
        break;
      case "trees":
        ring(34, 22, 38, (a, d) => { const h = 6 + r() * 7; out.push({ geo: "cyl", pos: [Math.cos(a) * d, h / 2 - 1, Math.sin(a) * d], scale: [0.8, h, 0.8], color: "#3a2a1a" }, { geo: "cone", pos: [Math.cos(a) * d, h + 2, Math.sin(a) * d], scale: [4 + r() * 2, 7 + r() * 3, 4 + r() * 2], color: r() < 0.5 ? "#2e7a3a" : "#3a9a4a", emissive: "#103a18", ei: 0.4 }); });
        break;
      case "shadow":
        out.push({ geo: "sphere", pos: [-18, 34, -48], scale: [9, 9, 9], color: "#e8dcff", emissive: "#c0a0ff", ei: 1.4 }, { geo: "torus", pos: [-18, 34, -47], scale: [13, 13, 13], color: "#a24bff", emissive: "#a24bff", ei: 1.6, op: 0.5 });
        ring(14, 26, 40, (a, d) => { const h = 12 + r() * 20; out.push({ geo: "cone", pos: [Math.cos(a) * d, h / 2 - 3, Math.sin(a) * d], scale: [2 + r() * 2, h, 2 + r() * 2], color: "#0c0818", emissive: "#3a1a6a", ei: 0.3 }); });
        break;
      case "arcane":
        out.push({ geo: "torus", pos: [0, 16, -30], scale: [16, 16, 16], color: "#c04dff", emissive: "#c04dff", ei: 1.6, op: 0.7, spin: 0.3 }, { geo: "torus", pos: [0, 16, -30], scale: [11, 11, 11], color: "#6bf0ff", emissive: "#6bf0ff", ei: 1.6, op: 0.7, spin: -0.5 }, { geo: "torus", pos: [0, 22, 0], scale: [26, 26, 26], color: "#c04dff", emissive: "#c04dff", ei: 1, op: 0.35, spin: 0.15, rot: [Math.PI / 2, 0, 0] });
        ring(10, 26, 40, (a, d) => out.push({ geo: "octa", pos: [Math.cos(a) * d, 4 + r() * 14, Math.sin(a) * d], scale: [1.5, 3, 1.5], color: "#a58aff", emissive: "#a58aff", ei: 1, spin: 0.6 }));
        break;
      case "crystals":
        ring(24, 22, 42, (a, d, i) => { const h = 6 + r() * 14; out.push({ geo: "octa", pos: [Math.cos(a) * d, h * 0.6, Math.sin(a) * d], scale: [2 + r() * 2.5, h, 2 + r() * 2.5], color: i % 2 ? "#ff6bf0" : "#6bf0ff", emissive: i % 2 ? "#ff6bf0" : "#6bf0ff", ei: 0.9, op: 0.85, rot: [0, r() * 3, (r() - 0.5) * 0.4] }); });
        break;
      case "celestial":
        out.push({ geo: "sphere", pos: [-26, 30, -52], scale: [12, 12, 12], color: "#fff2b0", emissive: "#ffe27a", ei: 2.2 }, { geo: "torus", pos: [-26, 30, -51], scale: [18, 18, 18], color: "#ffd23f", emissive: "#ffd23f", ei: 1.6, op: 0.5, spin: 0.1 });
        ring(26, 18, 46, (a, d) => out.push({ geo: "sphere", pos: [Math.cos(a) * d, -7 - r() * 3, Math.sin(a) * d], scale: [9 + r() * 8, 3 + r() * 2, 9 + r() * 8], color: "#ffffff", emissive: "#ffe8d0", ei: 0.6, op: 0.95 }));
        ring(8, 26, 38, (a, d) => out.push({ geo: "cyl", pos: [Math.cos(a) * d, 6, Math.sin(a) * d], scale: [0.9, 14, 0.9], color: "#fff6e0", emissive: "#fff0c0", ei: 0.5 }));
        break;
    }
    return out;
  }, [t.id]);

  useFrame((_, dt) => {
    anim.current.forEach((o) => { const sp = (o.userData.spin as number) ?? 0; o.rotation.y += sp * dt; if (o.userData.isTorus) o.rotation.z += sp * dt * 0.5; });
    if (t.backdrop === "storm" && lightningLight.current) {
      flash.current -= dt;
      if (flash.current <= -1.5 - Math.random() * 3) flash.current = 0.25;
      lightningLight.current.intensity = flash.current > 0 ? (Math.random() * 25 + 10) * flash.current * 4 : 0;
    }
    if (t.backdrop === "ice" || t.backdrop === "celestial") { /* aurora / sun handled via spin */ }
  });
  void q;
  const geos: Record<string, THREE.BufferGeometry> = useMemo(() => ({
    cone: new THREE.ConeGeometry(0.5, 1, 7), sphere: new THREE.SphereGeometry(0.5, 12, 8), box: new THREE.BoxGeometry(1, 1, 1), cyl: new THREE.CylinderGeometry(0.5, 0.5, 1, 7),
    plane: new THREE.PlaneGeometry(1, 1), torus: new THREE.TorusGeometry(0.5, 0.012, 6, 64), octa: new THREE.OctahedronGeometry(0.5, 0),
  }), []);
  anim.current = [];
  return (
    <group ref={grp}>
      {items.map((it, i) => (
        <mesh key={i} geometry={geos[it.geo]} position={it.pos} scale={it.scale} rotation={it.rot ?? [0, 0, 0]}
          ref={(m) => { if (m && it.spin) { m.userData.spin = it.spin; m.userData.isTorus = it.geo === "torus"; if (!anim.current.includes(m)) anim.current.push(m); } }}>
          {it.emissive ? (
            <meshStandardMaterial color={it.color} emissive={it.emissive} emissiveIntensity={it.ei ?? 1} transparent={(it.op ?? 1) < 1} opacity={it.op ?? 1} roughness={0.6} side={it.geo === "plane" ? THREE.DoubleSide : THREE.FrontSide} depthWrite={(it.op ?? 1) >= 1} />
          ) : (
            <meshStandardMaterial color={it.color} roughness={0.9} transparent={(it.op ?? 1) < 1} opacity={it.op ?? 1} flatShading />
          )}
        </mesh>
      ))}
      {t.backdrop === "volcano" && (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -3.2, 0]}><circleGeometry args={[70, 32]} /><meshBasicMaterial color="#ff4a10" /></mesh>
      )}
      {t.backdrop === "celestial" && (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -5.5, 0]}><circleGeometry args={[80, 32]} /><meshBasicMaterial color="#ffe8c8" /></mesh>
      )}
      {t.backdrop === "storm" && <pointLight ref={lightningLight} position={[0, 24, 0]} color="#bcd4ff" intensity={0} distance={90} decay={1.2} />}
    </group>
  );
}

function Ambient({ t, q }: { t: ArenaTheme; q: string }) {
  const ref = useRef<THREE.Points>(null);
  const count = Math.round(t.particles.count * (q === "high" ? 1 : q === "medium" ? 0.7 : 0.35));
  const { geo, data } = useMemo(() => {
    const g = new THREE.BufferGeometry();
    const pos = new Float32Array(count * 3), data = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * 26;
      pos[i * 3] = Math.cos(a) * r; pos[i * 3 + 1] = Math.random() * 18; pos[i * 3 + 2] = Math.sin(a) * r;
      data[i * 4] = (Math.random() - 0.5); data[i * 4 + 1] = Math.random() * 6.28; data[i * 4 + 2] = 0.6 + Math.random() * 0.8; data[i * 4 + 3] = Math.random();
    }
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    return { geo: g, data };
  }, [t.id, count]);
  useFrame((st, dt) => {
    const pos = geo.attributes.position as THREE.BufferAttribute;
    const arr = pos.array as Float32Array;
    const tm = st.clock.elapsedTime;
    const k = t.particles;
    for (let i = 0; i < count; i++) {
      const i3 = i * 3;
      const sp = data[i * 4 + 2] * k.speed;
      if (k.kind === "rise") { arr[i3 + 1] += sp * dt; arr[i3] += Math.sin(tm + data[i * 4 + 1]) * 0.4 * dt; if (arr[i3 + 1] > 20) arr[i3 + 1] = 0; }
      else if (k.kind === "fall") { arr[i3 + 1] -= sp * dt; arr[i3] += Math.sin(tm * 0.7 + data[i * 4 + 1]) * 0.5 * dt * (k.speed > 5 ? 0.1 : 1); if (arr[i3 + 1] < 0) arr[i3 + 1] = 20; }
      else { arr[i3] += Math.sin(tm * 0.5 + data[i * 4 + 1]) * sp * dt; arr[i3 + 1] += Math.cos(tm * 0.4 + data[i * 4 + 1] * 2) * sp * 0.6 * dt; arr[i3 + 2] += Math.cos(tm * 0.45 + data[i * 4 + 1]) * sp * dt; if (arr[i3 + 1] < 0.3) arr[i3 + 1] = 12; if (arr[i3 + 1] > 16) arr[i3 + 1] = 0.5; }
    }
    pos.needsUpdate = true;
  });
  return (
    <points ref={ref} geometry={geo} frustumCulled={false}>
      <pointsMaterial color={t.particles.color} size={t.particles.size * (t.particles.speed > 5 ? 0.7 : 1)} sizeAttenuation transparent opacity={0.85} blending={THREE.AdditiveBlending} depthWrite={false} />
    </points>
  );
}

export function Arena({ quality }: { quality: "low" | "medium" | "high" }) {
  const arenaId = useGameUi((s) => s.arena);
  const t = getArena(arenaId);
  const { scene } = useThree();
  const tex = useMemo(() => floorTextures(t), [t.id]);
  const sky = useMemo(() => skyMaterial(t), [t.id]);
  const crystals = useRef<THREE.Mesh[]>([]);
  const glowRef = useRef<THREE.MeshStandardMaterial>(null);
  const pillarsOuter = useMemo(() => Array.from({ length: 12 }, (_, i) => { const a = (i / 12) * Math.PI * 2; return { x: Math.cos(a) * (ARENA_R + 2.6), z: Math.sin(a) * (ARENA_R + 2.6), h: 5 + (i % 3) * 1.2, a }; }), []);
  const sunRef = useRef<THREE.DirectionalLight>(null);
  useEffect(() => {
    scene.fog = new THREE.FogExp2(t.fog, t.fogDensity);
    scene.background = new THREE.Color(t.skyBottom);
    audio.ambience(t.ambience[0], t.ambience[1]);
    return () => { scene.fog = null; audio.stopAmbience(); };
  }, [t.id, scene]);
  useEffect(() => {
    if (sunRef.current) { const s = sunRef.current.shadow; s.camera.left = -22; s.camera.right = 22; s.camera.top = 22; s.camera.bottom = -22; s.camera.far = 80; s.bias = -0.0005; s.camera.updateProjectionMatrix(); }
  }, [quality]);
  useFrame((st) => {
    const tm = st.clock.elapsedTime;
    crystals.current.forEach((m, i) => { if (m) { m.rotation.y = tm * 0.8 + i; m.position.y = pillarsOuter[i].h + 1.2 + Math.sin(tm * 1.5 + i) * 0.25; } });
    if (glowRef.current) glowRef.current.emissiveIntensity = 1.3 + Math.sin(tm * 1.6) * 0.45;
  });
  const shadows = quality !== "low";
  const sp = t.sunPos;
  return (
    <group>
      <mesh material={sky} scale={140}><sphereGeometry args={[1, 24, 16]} /></mesh>
      <hemisphereLight args={[t.hemiSky, t.hemiGround, t.hemiI]} />
      <directionalLight ref={sunRef} color={t.sun} intensity={t.sunI} position={sp} castShadow={shadows} shadow-mapSize={quality === "high" ? [2048, 2048] : [1024, 1024]} />
      <pointLight color={t.point1} intensity={80} distance={40} decay={2} position={[-12, 5, -8]} />
      <pointLight color={t.point2} intensity={80} distance={40} decay={2} position={[12, 5, 8]} />
      {/* floor */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <circleGeometry args={[ARENA_R + 1.2, 72]} />
        <meshStandardMaterial ref={glowRef} map={tex.map} emissiveMap={tex.emissive} emissive={t.rune} emissiveIntensity={1.4} roughness={0.75} metalness={0.15} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.6, 0]}><circleGeometry args={[ARENA_R + 3.4, 48]} /><meshStandardMaterial color={t.floor2} roughness={1} /></mesh>
      {/* rim */}
      <mesh position={[0, 0.25, 0]} receiveShadow castShadow><cylinderGeometry args={[ARENA_R + 1.7, ARENA_R + 1.7, 0.9, 72, 1, true]} /><meshStandardMaterial color={t.floor} roughness={0.8} side={THREE.DoubleSide} /></mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.7, 0]}><ringGeometry args={[ARENA_R + 1.0, ARENA_R + 1.75, 72]} /><meshStandardMaterial color={t.floor} roughness={0.6} /></mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.72, 0]}><ringGeometry args={[ARENA_R + 0.9, ARENA_R + 1.05, 72]} /><meshBasicMaterial color={new THREE.Color(t.rune).multiplyScalar(1.8)} /></mesh>
      {/* outer pillars */}
      {pillarsOuter.map((p, i) => (
        <group key={i} position={[p.x, 0, p.z]}>
          <mesh position={[0, p.h / 2, 0]} castShadow receiveShadow><cylinderGeometry args={[0.7, 0.95, p.h, 8]} /><meshStandardMaterial color={t.floor} roughness={0.85} flatShading /></mesh>
          <mesh position={[0, p.h + 0.1, 0]} castShadow><boxGeometry args={[1.9, 0.4, 1.9]} /><meshStandardMaterial color={t.floor2} roughness={0.8} /></mesh>
          <mesh position={[0, p.h * 0.55, 0]}><torusGeometry args={[0.8, 0.07, 6, 16]} /><meshBasicMaterial color={new THREE.Color(t.rune).multiplyScalar(1.7)} /></mesh>
          <mesh ref={(m) => { if (m) crystals.current[i] = m; }} position={[0, p.h + 1.2, 0]}><octahedronGeometry args={[0.45, 0]} /><meshStandardMaterial color={t.rune} emissive={i % 2 ? t.rune : t.rune2} emissiveIntensity={2.2} flatShading /></mesh>
        </group>
      ))}
      {/* inner cover pillars */}
      {PILLARS.map((p, i) => (
        <group key={i} position={[p.x, 0, p.z]}>
          <mesh position={[0, 2.3, 0]} castShadow receiveShadow><cylinderGeometry args={[p.r * 0.85, p.r, 4.6, 8]} /><meshStandardMaterial color={t.floor} roughness={0.7} flatShading /></mesh>
          <mesh position={[0, 4.7, 0]} castShadow><cylinderGeometry args={[p.r * 1.15, p.r * 0.9, 0.35, 8]} /><meshStandardMaterial color={t.floor2} roughness={0.7} /></mesh>
          <mesh position={[0, 1.1, 0]}><torusGeometry args={[p.r * 0.95, 0.06, 6, 18]} /><meshBasicMaterial color={new THREE.Color(t.rune2).multiplyScalar(1.8)} /></mesh>
          <mesh position={[0, 3.4, 0]}><torusGeometry args={[p.r * 0.88, 0.05, 6, 18]} /><meshBasicMaterial color={new THREE.Color(t.rune).multiplyScalar(1.8)} /></mesh>
          <mesh position={[0, 5.4, 0]}><octahedronGeometry args={[0.35, 0]} /><meshBasicMaterial color={new THREE.Color(t.rune).multiplyScalar(2)} /></mesh>
        </group>
      ))}
      <Backdrop t={t} q={quality} />
      <Ambient t={t} q={quality} />
    </group>
  );
}

export function useQuality() { return useStore((s) => s.profile.settings.quality); }
