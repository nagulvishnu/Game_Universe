/** Particles, shockwaves, speed lines, floating score text and crash debris. */
import { useFrame } from "@react-three/fiber";
import { CuboidCollider, Physics, RigidBody } from "@react-three/rapier";
import { Suspense, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { boardById, hash } from "../game/config";
import { has, world } from "../game/runtime";
import { useProfile } from "../store/profile";

const MAX = 1400;

function makeParticles() {
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(MAX * 3);
  const col = new Float32Array(MAX * 3);
  const size = new Float32Array(MAX);
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geo.setAttribute("aColor", new THREE.BufferAttribute(col, 3));
  geo.setAttribute("aSize", new THREE.BufferAttribute(size, 1));
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: { uScale: { value: 400 } },
    vertexShader: `attribute vec3 aColor; attribute float aSize; varying vec3 vC; uniform float uScale;
      void main(){ vC = aColor; vec4 mv = modelViewMatrix*vec4(position,1.0); gl_PointSize = min(64.0, aSize*uScale/max(0.5,-mv.z)); gl_Position = projectionMatrix*mv; }`,
    fragmentShader: `varying vec3 vC; void main(){ float d = length(gl_PointCoord-0.5); if(d>0.5) discard; float a = smoothstep(0.5,0.0,d); gl_FragColor = vec4(vC*(1.0+a), a); }`,
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  const data = Array.from({ length: MAX }, () => ({ vx: 0, vy: 0, vz: 0, life: 0, max: 1, size: 0, r: 0, g: 0, b: 0, grav: 0 }));
  let cursor = 0;
  const color = new THREE.Color();
  return {
    points,
    emit(x: number, y: number, z: number, vx: number, vy: number, vz: number, c: string, s: number, life: number, grav = 0) {
      const i = cursor;
      cursor = (cursor + 1) % MAX;
      pos.set([x, y, z], i * 3);
      color.set(c);
      const p = data[i];
      p.vx = vx; p.vy = vy; p.vz = vz; p.life = life; p.max = life; p.size = s; p.grav = grav;
      p.r = color.r * 1.6; p.g = color.g * 1.6; p.b = color.b * 1.6;
    },
    update(dt: number, scale: number) {
      mat.uniforms.uScale.value = scale;
      for (let i = 0; i < MAX; i++) {
        const p = data[i];
        if (p.life <= 0) {
          size[i] = 0;
          continue;
        }
        p.life -= dt;
        p.vy -= p.grav * dt;
        pos[i * 3] += p.vx * dt;
        pos[i * 3 + 1] += p.vy * dt;
        pos[i * 3 + 2] += p.vz * dt;
        const k = Math.max(0, p.life / p.max);
        size[i] = p.size * (0.3 + 0.7 * k);
        col[i * 3] = p.r * k;
        col[i * 3 + 1] = p.g * k;
        col[i * 3 + 2] = p.b * k;
      }
      geo.attributes.position.needsUpdate = true;
      geo.attributes.aColor.needsUpdate = true;
      geo.attributes.aSize.needsUpdate = true;
    },
  };
}

const textCache = new Map<string, THREE.SpriteMaterial>();
function textMaterial(text: string, color: string) {
  const key = text + color;
  let m = textCache.get(key);
  if (!m) {
    const cv = document.createElement("canvas");
    cv.width = 192;
    cv.height = 64;
    const g = cv.getContext("2d")!;
    g.font = "900 44px system-ui, sans-serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.shadowColor = color;
    g.shadowBlur = 14;
    g.fillStyle = color;
    g.fillText(text, 96, 32);
    g.shadowBlur = 0;
    g.fillStyle = "#ffffff";
    g.fillText(text, 96, 32);
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    m = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, depthTest: false, toneMapped: false });
    textCache.set(key, m);
  }
  return m;
}

export default function Effects({ density }: { density: number }) {
  const parts = useMemo(makeParticles, []);
  const sys = useMemo(() => {
    const ringGeo = new THREE.RingGeometry(0.91, 1, 48);
    ringGeo.rotateX(-Math.PI / 2);
    const rings = Array.from({ length: 5 }, () => {
      const m = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
      m.visible = false;
      return { m, life: 0, max: 1, size: 3 };
    });
    const emp = new THREE.Mesh(
      new THREE.IcosahedronGeometry(1, 3),
      new THREE.MeshBasicMaterial({ color: new THREE.Color("#4d9dff").multiplyScalar(2), wireframe: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }),
    );
    emp.visible = false;
    const lines = new THREE.BufferGeometry();
    lines.setAttribute("position", new THREE.BufferAttribute(new Float32Array(90 * 6), 3));
    const speed = new THREE.LineSegments(lines, new THREE.LineBasicMaterial({ color: "#bfefff", transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
    speed.frustumCulled = false;
    const texts = Array.from({ length: 8 }, () => {
      const s = new THREE.Sprite();
      s.visible = false;
      return { s, life: 0 };
    });
    return { rings, emp, speed, texts, ringI: 0, textI: 0 };
  }, []);
  const emitClock = useRef(0);

  useFrame(({ size, gl }) => {
    const dt = world.dt;
    const p = world.player;
    const def = boardById(useProfile.getState().equipped);
    const running = world.mode === "run";
    const py = 0.3 + p.y;
    const back = world.speed * 0.55;
    const n = (v: number) => Math.round(v * density);
    const rand = (s: number) => (Math.random() - 0.5) * s;

    const ring = (x: number, y: number, color: string, sizeR: number, life = 0.45) => {
      const r = sys.rings[sys.ringI++ % sys.rings.length];
      r.m.position.set(x, y, 0);
      (r.m.material as THREE.MeshBasicMaterial).color.set(color).multiplyScalar(2);
      r.life = life;
      r.max = life;
      r.size = sizeR;
    };

    for (const e of world.fx) {
      switch (e.type) {
        case "coin":
          for (let i = 0; i < n(e.token ? 60 : 12); i++) parts.emit(e.x, e.y, 0, rand(7), rand(7), rand(5) + back * 0.3, e.token ? "#ff66f0" : "#ffc93d", e.token ? 0.28 : 0.17, 0.5);
          break;
        case "power":
          for (let i = 0; i < n(70); i++) {
            const a = (i / 70) * Math.PI * 2 * 3;
            parts.emit(p.x + Math.cos(a), py + i * 0.028, Math.sin(a), Math.cos(a) * 3, 2, Math.sin(a) * 3, e.color, 0.24, 0.8);
          }
          ring(p.x, py, e.color, 5, 0.7);
          break;
        case "jump":
          for (let i = 0; i < n(36); i++) parts.emit(e.x + rand(0.6), py, rand(1.6), rand(5), -Math.random() * 4, rand(5) + 3, def.trail, 0.2, 0.45);
          ring(e.x, py - 0.2, def.glow, 2.2);
          break;
        case "land":
          for (let i = 0; i < n(44); i++) {
            const a = Math.random() * Math.PI * 2;
            parts.emit(e.x, 0.15, 0, Math.cos(a) * 6, Math.random() * 2, Math.sin(a) * 6 + 4, i % 2 ? def.trail : def.trail2, 0.2, 0.45, 8);
          }
          ring(e.x, 0.08, def.glow, 3.2);
          break;
        case "lane":
          for (let i = 0; i < n(18); i++) parts.emit(e.x - (e.dir ?? 1) * 0.3, 0.12, rand(1.8), -(e.dir ?? 1) * (3 + Math.random() * 5), Math.random() * 3, back * 0.4, i % 3 ? "#ffd27a" : def.trail, 0.12, 0.4, 14);
          break;
        case "shieldBreak":
          for (let i = 0; i < n(120); i++) parts.emit(p.x + rand(1.6), py + Math.random() * 1.8, rand(1.6), rand(14), rand(14), rand(14), i % 4 ? "#35e0ff" : "#ffffff", 0.22, 0.8, 6);
          ring(p.x, py + 0.5, "#35e0ff", 6);
          break;
        case "crash":
          for (let i = 0; i < n(200); i++) parts.emit(p.x, py + 0.8, 0, rand(16), rand(16), rand(16), ["#ff8a1f", "#ff2bd6", "#ffffff", def.trail][i % 4], 0.3, 0.5 + Math.random() * 0.9, 9);
          ring(p.x, 0.2, "#ff5a1f", 9, 0.8);
          break;
        case "emp":
          ring(p.x, 0.3, "#4d9dff", 30, 0.8);
          break;
        case "text": {
          const t = sys.texts[sys.textI++ % sys.texts.length];
          t.s.material = textMaterial(e.text, e.color);
          t.s.position.set(e.x, e.y + 0.7, -0.5);
          t.s.scale.set(1.8, 0.6, 1);
          t.life = 0.8;
          break;
        }
      }
    }
    world.fx.length = 0;

    // continuous emitters
    emitClock.current += dt;
    while (emitClock.current > 1 / 60) {
      emitClock.current -= 1 / 60;
      if (world.mode === "crash" || world.mode === "over") continue;
      for (let i = 0; i < n(2); i++) parts.emit(p.x + (i % 2 ? 0.18 : -0.18), py, 1.25, rand(0.8), rand(0.8), back * (0.4 + Math.random() * 0.3), Math.random() > 0.5 ? def.trail : def.trail2, 0.14, 0.35);
      if (p.grounded && Math.random() < 0.5 * density) parts.emit(p.x + rand(0.8), 0.08, rand(1.5), rand(1.5), Math.random(), back, def.glow, 0.09, 0.3);
      if (Math.abs(p.vx) > 5 && p.grounded) parts.emit(p.x, 0.15, 0.7, -p.vx * 0.3 + rand(2), Math.random() * 3, back * 0.5, "#ffd27a", 0.1, 0.3, 12);
      if (has("boost")) for (let i = 0; i < n(3); i++) parts.emit(p.x + rand(3), py + rand(2) + 0.7, -4 - Math.random() * 6, 0, 0, world.speed, "#ff8a1f", 0.16, 0.3);
      if (has("magnet") && Math.random() < 0.6) {
        const a = Math.random() * Math.PI * 2;
        parts.emit(p.x + Math.cos(a) * 2, py + 0.8 + Math.sin(a) * 1.5, -1, -Math.cos(a) * 5, -Math.sin(a) * 4, 2, "#ff3d7f", 0.14, 0.35);
      }
      if (has("slowmo") && Math.random() < 0.7) parts.emit(rand(12), Math.random() * 6, -5 - Math.random() * 25, 0, 0.3, 5, "#4dffb0", 0.14, 1.4);
    }
    parts.update(dt, (size.height * gl.getPixelRatio()) / 2);

    for (const r of sys.rings) {
      r.m.visible = r.life > 0;
      if (r.life <= 0) continue;
      r.life -= dt;
      const k = 1 - r.life / r.max;
      r.m.scale.setScalar(0.2 + k * r.size);
      (r.m.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 1 - k);
    }
    sys.emp.visible = world.emp.active;
    if (world.emp.active) {
      sys.emp.position.set(p.x, py, 0);
      sys.emp.scale.setScalar(Math.max(0.1, world.emp.r));
      sys.emp.rotation.y += dt * 2;
      (sys.emp.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 0.6 * (1 - world.emp.r / 90));
    }
    for (const t of sys.texts) {
      t.s.visible = t.life > 0;
      if (t.life <= 0) continue;
      t.life -= dt;
      t.s.position.y += dt * 2.2;
      t.s.position.z += dt * 1;
    }

    // speed streaks
    const target = !running ? 0 : has("boost") ? 0.8 : Math.max(0, (world.speed - 30) / 60);
    const mat = sys.speed.material as THREE.LineBasicMaterial;
    mat.opacity += (target - mat.opacity) * 0.1;
    sys.speed.visible = mat.opacity > 0.02;
    if (sys.speed.visible) {
      const pos = sys.speed.geometry.attributes.position as THREE.BufferAttribute;
      const len = has("boost") ? 7 : 3;
      for (let i = 0; i < 90; i++) {
        const a = hash(i) * Math.PI * 2;
        const rad = 4 + hash(i + 40) * 7;
        const z = 10 - ((((hash(i + 80) * 70 - world.dist * 1.6) % 70) + 70) % 70);
        const x = Math.cos(a) * rad;
        const y = 2.5 + Math.sin(a) * rad * 0.65;
        pos.setXYZ(i * 2, x, y, z);
        pos.setXYZ(i * 2 + 1, x, y, z - len);
      }
      pos.needsUpdate = true;
    }
  });

  return (
    <>
      <primitive object={parts.points} />
      {sys.rings.map((r, i) => (
        <primitive key={i} object={r.m} />
      ))}
      <primitive object={sys.emp} />
      <primitive object={sys.speed} />
      {sys.texts.map((t, i) => (
        <primitive key={i} object={t.s} />
      ))}
    </>
  );
}

/** Rigid-body shards thrown off the board on impact. */
export function CrashDebris() {
  const [crash, setCrash] = useState(0);
  const seen = useRef(world.crashCount);
  useFrame(() => {
    if (world.crashCount !== seen.current) {
      seen.current = world.crashCount;
      setCrash(world.crashCount);
    }
    if (crash && (world.mode === "attract" || world.mode === "run")) setCrash(0);
  });
  const shards = useMemo(() => {
    if (!crash) return [];
    const p = world.player;
    const glow = boardById(useProfile.getState().equipped).glow;
    return Array.from({ length: 26 }, (_, i) => ({
      pos: [p.x + (Math.random() - 0.5), Math.max(0.3, p.y) + Math.random() * 1.6, (Math.random() - 0.5) * 1.2] as [number, number, number],
      vel: [(Math.random() - 0.5) * 9, 2 + Math.random() * 7, -Math.random() * 11] as [number, number, number],
      ang: [Math.random() * 12, Math.random() * 12, Math.random() * 12] as [number, number, number],
      s: 0.08 + Math.random() * 0.2,
      color: i % 3 === 0 ? glow : i % 3 === 1 ? "#ff5a1f" : "#8d96b8",
      lit: i % 3 !== 2,
    }));
  }, [crash]);

  return (
    <Suspense fallback={null}>
      <Physics gravity={[0, -18, 0]} paused={!crash}>
        <CuboidCollider args={[40, 0.5, 80]} position={[0, -0.5, -30]} />
        {shards.map((s, i) => (
          <RigidBody key={`${crash}-${i}`} position={s.pos} linearVelocity={s.vel} angularVelocity={s.ang} colliders="cuboid" restitution={0.45}>
            <mesh>
              <boxGeometry args={[s.s, s.s * 0.6, s.s * 1.6]} />
              {s.lit ? <meshBasicMaterial color={s.color} toneMapped={false} /> : <meshStandardMaterial color={s.color} metalness={0.8} roughness={0.3} />}
            </mesh>
          </RigidBody>
        ))}
      </Physics>
    </Suspense>
  );
}
