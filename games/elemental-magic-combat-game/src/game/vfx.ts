import * as THREE from "three";
import type { BaseId } from "./types";

const colCache = new Map<string, THREE.Color>();
export function C(hex: string): THREE.Color {
  let c = colCache.get(hex);
  if (!c) { c = new THREE.Color(hex); colCache.set(hex, c); }
  return c;
}
const rnd = (a = 1) => Math.random() * a;
const rs = () => Math.random() * 2 - 1;
const V = THREE.Vector3;

// ---------------------------------------------------------------- Particles
export class Particles {
  n = 0;
  pos: Float32Array; vel: Float32Array; life: Float32Array; maxLife: Float32Array; s0: Float32Array; s1: Float32Array;
  c0: Float32Array; c1: Float32Array; grav: Float32Array; drag: Float32Array; swirl: Float32Array; hard: Float32Array;
  aColor: Float32Array; aSize: Float32Array;
  geo = new THREE.BufferGeometry();
  points: THREE.Points;
  mat: THREE.ShaderMaterial;
  constructor(public max: number, additive: boolean) {
    const m = max;
    this.pos = new Float32Array(m * 3); this.vel = new Float32Array(m * 3);
    this.life = new Float32Array(m); this.maxLife = new Float32Array(m); this.s0 = new Float32Array(m); this.s1 = new Float32Array(m);
    this.c0 = new Float32Array(m * 3); this.c1 = new Float32Array(m * 3);
    this.grav = new Float32Array(m); this.drag = new Float32Array(m); this.swirl = new Float32Array(m); this.hard = new Float32Array(m);
    this.aColor = new Float32Array(m * 4); this.aSize = new Float32Array(m * 2);
    const pa = new THREE.BufferAttribute(this.pos, 3); pa.setUsage(THREE.DynamicDrawUsage);
    const ca = new THREE.BufferAttribute(this.aColor, 4); ca.setUsage(THREE.DynamicDrawUsage);
    const sa = new THREE.BufferAttribute(this.aSize, 2); sa.setUsage(THREE.DynamicDrawUsage);
    this.geo.setAttribute("position", pa); this.geo.setAttribute("aColor", ca); this.geo.setAttribute("aSize", sa);
    this.geo.setDrawRange(0, 0);
    this.mat = new THREE.ShaderMaterial({
      uniforms: { uScale: { value: 800 } },
      vertexShader: `attribute vec4 aColor; attribute vec2 aSize; varying vec4 vColor; varying float vHard; uniform float uScale;
        void main(){ vec4 mv = modelViewMatrix*vec4(position,1.0); gl_Position = projectionMatrix*mv;
        gl_PointSize = clamp(aSize.x*uScale/max(0.1,-mv.z), 0.0, 200.0); vColor=aColor; vHard=aSize.y; }`,
      fragmentShader: `varying vec4 vColor; varying float vHard;
        void main(){ vec2 c = gl_PointCoord-0.5; float d = length(c)*2.0;
        float soft = pow(max(0.0,1.0-d),1.5); float hard = 1.0-smoothstep(0.82,1.0,d);
        float a = mix(soft, hard, vHard); if(a<0.01) discard; gl_FragColor = vec4(vColor.rgb, vColor.a*a); }`,
      transparent: true, depthWrite: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
    this.points = new THREE.Points(this.geo, this.mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = additive ? 10 : 8;
  }
  add(x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, s0: number, s1: number, c0: THREE.Color, c1: THREE.Color, grav = 0, drag = 0, swirl = 0, hard = 0, gain = 1) {
    if (this.n >= this.max) return;
    const i = this.n++;
    const i3 = i * 3;
    this.pos[i3] = x; this.pos[i3 + 1] = y; this.pos[i3 + 2] = z;
    this.vel[i3] = vx; this.vel[i3 + 1] = vy; this.vel[i3 + 2] = vz;
    this.life[i] = life; this.maxLife[i] = life; this.s0[i] = s0; this.s1[i] = s1;
    this.c0[i3] = c0.r * gain; this.c0[i3 + 1] = c0.g * gain; this.c0[i3 + 2] = c0.b * gain;
    this.c1[i3] = c1.r * gain; this.c1[i3 + 1] = c1.g * gain; this.c1[i3 + 2] = c1.b * gain;
    this.grav[i] = grav; this.drag[i] = drag; this.swirl[i] = swirl; this.hard[i] = hard;
  }
  private copy(from: number, to: number) {
    const f3 = from * 3, t3 = to * 3;
    for (let k = 0; k < 3; k++) { this.pos[t3 + k] = this.pos[f3 + k]; this.vel[t3 + k] = this.vel[f3 + k]; this.c0[t3 + k] = this.c0[f3 + k]; this.c1[t3 + k] = this.c1[f3 + k]; }
    this.life[to] = this.life[from]; this.maxLife[to] = this.maxLife[from]; this.s0[to] = this.s0[from]; this.s1[to] = this.s1[from];
    this.grav[to] = this.grav[from]; this.drag[to] = this.drag[from]; this.swirl[to] = this.swirl[from]; this.hard[to] = this.hard[from];
  }
  update(dt: number) {
    const { pos, vel, life, maxLife } = this;
    for (let i = 0; i < this.n; i++) {
      life[i] -= dt;
      if (life[i] <= 0) { this.n--; if (i < this.n) this.copy(this.n, i); i--; continue; }
      const i3 = i * 3;
      const t = 1 - life[i] / maxLife[i];
      vel[i3 + 1] -= this.grav[i] * dt;
      if (this.drag[i] > 0) { const f = 1 / (1 + this.drag[i] * dt); vel[i3] *= f; vel[i3 + 1] *= f; vel[i3 + 2] *= f; }
      if (this.swirl[i] !== 0) {
        const a = this.swirl[i] * dt, ca = Math.cos(a), sa = Math.sin(a);
        const vx = vel[i3], vz = vel[i3 + 2];
        vel[i3] = vx * ca - vz * sa; vel[i3 + 2] = vx * sa + vz * ca;
      }
      pos[i3] += vel[i3] * dt; pos[i3 + 1] += vel[i3 + 1] * dt; pos[i3 + 2] += vel[i3 + 2] * dt;
      if (pos[i3 + 1] < 0.02 && this.grav[i] > 0) { pos[i3 + 1] = 0.02; vel[i3 + 1] *= -0.3; vel[i3] *= 0.7; vel[i3 + 2] *= 0.7; }
      const a = Math.min(1, t * 14) * Math.pow(1 - t, 0.9);
      const i4 = i * 4;
      this.aColor[i4] = this.c0[i3] + (this.c1[i3] - this.c0[i3]) * t;
      this.aColor[i4 + 1] = this.c0[i3 + 1] + (this.c1[i3 + 1] - this.c0[i3 + 1]) * t;
      this.aColor[i4 + 2] = this.c0[i3 + 2] + (this.c1[i3 + 2] - this.c0[i3 + 2]) * t;
      this.aColor[i4 + 3] = a;
      this.aSize[i * 2] = this.s0[i] + (this.s1[i] - this.s0[i]) * t;
      this.aSize[i * 2 + 1] = this.hard[i];
    }
    this.geo.setDrawRange(0, this.n);
    (this.geo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    (this.geo.attributes.aColor as THREE.BufferAttribute).needsUpdate = true;
    (this.geo.attributes.aSize as THREE.BufferAttribute).needsUpdate = true;
  }
}

// ---------------------------------------------------------------- Shared geometry/materials
const GEO = {
  sphere: new THREE.SphereGeometry(1, 14, 10),
  ico: new THREE.IcosahedronGeometry(1, 1),
  octa: new THREE.OctahedronGeometry(1, 0),
  dodeca: new THREE.DodecahedronGeometry(1, 0),
  coneZ: new THREE.ConeGeometry(0.5, 1, 6).translate(0, 0.5, 0).rotateX(Math.PI / 2),
  coneY: new THREE.ConeGeometry(0.5, 1, 5).translate(0, 0.5, 0),
  torus: new THREE.TorusGeometry(1, 0.05, 6, 30),
  box: new THREE.BoxGeometry(1, 1, 1),
  plane: new THREE.PlaneGeometry(1, 1),
  ringThin: new THREE.RingGeometry(0.92, 1, 44),
  ringThick: new THREE.RingGeometry(0.7, 1, 44),
  disc: new THREE.CircleGeometry(1, 44).rotateX(-Math.PI / 2),
  cyl: new THREE.CylinderGeometry(1, 1, 1, 14, 1, true).translate(0, 0.5, 0),
};
const glowCache = new Map<string, THREE.MeshBasicMaterial>();
function glow(hex: string, op = 1, gain = 1.5): THREE.MeshBasicMaterial {
  const k = `${hex}|${op}|${gain}`;
  let m = glowCache.get(k);
  if (!m) {
    m = new THREE.MeshBasicMaterial({ color: new THREE.Color(hex).multiplyScalar(gain), transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    glowCache.set(k, m);
  }
  return m;
}
const solidCache = new Map<string, THREE.MeshStandardMaterial>();
function solid(hex: string, em = 0.5, op = 1, metal = 0.1): THREE.MeshStandardMaterial {
  const k = `${hex}|${em}|${op}|${metal}`;
  let m = solidCache.get(k);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color: hex, emissive: hex, emissiveIntensity: em, roughness: 0.45, metalness: metal, flatShading: true, transparent: op < 1, opacity: op });
    solidCache.set(k, m);
  }
  return m;
}
const WAVE_GEO = new THREE.CylinderGeometry(1, 1, 1.7, 20, 1, true, -Math.PI * 0.3, Math.PI * 0.6).translate(0, 0.85, 0);
const BLACK = new THREE.MeshBasicMaterial({ color: 0x07000d });

function textureRune(kind: "rune" | "crack") {
  const s = 256;
  const cv = document.createElement("canvas"); cv.width = cv.height = s;
  const g = cv.getContext("2d")!;
  g.translate(s / 2, s / 2);
  if (kind === "rune") {
    const grd = g.createRadialGradient(0, 0, 0, 0, 0, s / 2);
    grd.addColorStop(0, "rgba(255,255,255,0.35)"); grd.addColorStop(0.7, "rgba(255,255,255,0.12)"); grd.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = grd; g.beginPath(); g.arc(0, 0, s / 2, 0, 7); g.fill();
    g.strokeStyle = "rgba(255,255,255,0.95)"; g.lineWidth = 3;
    [0.96, 0.82, 0.55].forEach((r, i) => { g.lineWidth = i === 0 ? 5 : 2.5; g.beginPath(); g.arc(0, 0, r * s / 2, 0, 7); g.stroke(); });
    for (let i = 0; i < 24; i++) {
      g.save(); g.rotate((i / 24) * Math.PI * 2); g.fillStyle = "rgba(255,255,255,0.9)";
      g.fillRect(-2, -s * 0.48, 4, i % 2 ? 10 : 18);
      if (i % 3 === 0) { g.beginPath(); g.moveTo(0, -s * 0.41); g.lineTo(7, -s * 0.34); g.lineTo(-7, -s * 0.34); g.closePath(); g.fill(); }
      g.restore();
    }
    g.beginPath();
    for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; g.lineTo(Math.cos(a) * s * 0.4, Math.sin(a) * s * 0.4); }
    g.closePath(); g.stroke();
    g.beginPath();
    for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2 - Math.PI / 2; g.lineTo(Math.cos(a) * s * 0.4, Math.sin(a) * s * 0.4); }
    g.closePath(); g.stroke();
  } else {
    const grd = g.createRadialGradient(0, 0, 0, 0, 0, s / 2);
    grd.addColorStop(0, "rgba(255,255,255,0.85)"); grd.addColorStop(0.6, "rgba(255,255,255,0.4)"); grd.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = grd; g.beginPath(); g.arc(0, 0, s / 2, 0, 7); g.fill();
    g.strokeStyle = "rgba(0,0,0,0.9)"; g.lineWidth = 3;
    for (let i = 0; i < 9; i++) {
      let a = (i / 9) * Math.PI * 2 + Math.random() * 0.4, r = 6;
      g.beginPath(); g.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      while (r < s * 0.45) { r += 14 + rnd(20); a += rs() * 0.35; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
      g.stroke();
    }
  }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
let TEX_RUNE: THREE.CanvasTexture | null = null, TEX_CRACK: THREE.CanvasTexture | null = null;

// ---------------------------------------------------------------- Part-based projectile visuals
interface Part { o: THREE.Object3D; rx?: number; ry?: number; rz?: number; pulse?: number; ps?: number; ph?: number; flick?: number; bs: THREE.Vector3; arc?: number; arcT?: number; orbit?: number }

function buildStyle(style: BaseId, c1: string, c2: string, g: THREE.Group, parts: Part[], s: number) {
  const sub = new THREE.Group(); sub.scale.setScalar(s); g.add(sub);
  const add = <T extends THREE.Object3D>(o: T, p: Partial<Part> = {}): T => { sub.add(o); parts.push({ o, bs: o.scale.clone(), ...p }); return o; };
  const M = (geo: THREE.BufferGeometry, mat: THREE.Material, sc: number | [number, number, number] = 1, pos: [number, number, number] = [0, 0, 0]) => {
    const m = new THREE.Mesh(geo, mat);
    if (typeof sc === "number") m.scale.setScalar(sc); else m.scale.set(...sc);
    m.position.set(...pos); return m;
  };
  switch (style) {
    case "fire": {
      add(M(GEO.sphere, glow("#ffffff", 0.95, 1.4), 0.26), { pulse: 0.15, ps: 20 });
      add(M(GEO.sphere, glow(c2, 0.8), 0.4), { pulse: 0.2, ps: 14 });
      add(M(GEO.sphere, glow(c1, 0.4), 0.62), { pulse: 0.15, ps: 9 });
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const c = M(GEO.coneZ, glow(i % 2 ? c1 : c2, 0.7), [0.3, 0.3, 1.1 + rnd(0.6)], [Math.cos(a) * 0.2, Math.sin(a) * 0.2, 0]);
        c.rotation.y = Math.PI; c.rotation.x = rs() * 0.25;
        add(c, { flick: 0.5 });
      }
      break;
    }
    case "water": {
      add(M(GEO.sphere, glow(c1, 0.55, 1.1), 0.5), { pulse: 0.1, ps: 8 });
      add(M(GEO.sphere, glow(c2, 0.7, 1.3), 0.3), { pulse: 0.15, ps: 11 });
      add(M(GEO.torus, glow(c2, 0.7), 0.62), { rx: 3, rz: 1 });
      add(M(GEO.torus, glow("#ffffff", 0.5), 0.5), { ry: 4, rx: 2 });
      break;
    }
    case "earth": {
      add(M(GEO.dodeca, solid("#6b4a2b", 0.1), 0.34), { rx: 2, ry: 3 });
      add(M(GEO.sphere, glow(c1, 0.18), 0.6));
      for (let i = 0; i < 6; i++) {
        const pv = new THREE.Group(); pv.rotation.set(rs() * 1.2, 0, rs() * 1.2);
        const r = M(GEO.dodeca, solid(i % 2 ? c1 : "#7a5a3a", 0.12), 0.1 + rnd(0.08), [0.55, 0, 0]); pv.add(r);
        pv.rotation.y = (i / 6) * 6.28;
        add(pv, { ry: 4 + rnd(3) });
      }
      break;
    }
    case "wind": {
      add(M(GEO.sphere, glow("#ffffff", 0.8), 0.14));
      for (let i = 0; i < 4; i++) add(M(GEO.torus, glow(i % 2 ? c2 : c1, 0.65), 0.25 + i * 0.16, [0, 0, -i * 0.32 + 0.4]), { rz: (i % 2 ? -1 : 1) * (8 - i) });
      break;
    }
    case "lightning": {
      add(M(GEO.sphere, glow("#ffffff", 1, 1.8), 0.22), { pulse: 0.3, ps: 30 });
      add(M(GEO.sphere, glow(c1, 0.45), 0.45), { pulse: 0.2, ps: 22 });
      for (let i = 0; i < 4; i++) {
        const pts = new Float32Array(10 * 3);
        const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.BufferAttribute(pts, 3));
        const ln = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: new THREE.Color(i % 2 ? c2 : "#ffffff").multiplyScalar(1.8), transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false }));
        ln.frustumCulled = false;
        add(ln, { arc: 0.75 });
      }
      break;
    }
    case "ice": {
      add(M(GEO.octa, solid(c1, 0.55, 0.8, 0.2), [0.3, 0.3, 0.75]), { rz: 2 });
      add(M(GEO.sphere, glow(c1, 0.25), 0.55), { pulse: 0.1, ps: 7 });
      for (let i = 0; i < 6; i++) {
        const pv = new THREE.Group(); pv.rotation.y = (i / 6) * 6.28;
        const sh = M(GEO.coneZ, solid(i % 2 ? "#ffffff" : c2, 0.6, 0.85), [0.1, 0.1, 0.4], [0.45, 0, -0.1]); sh.rotation.y = 0.4; pv.add(sh);
        add(pv, { rz: 3, ry: 2 });
      }
      break;
    }
    case "nature": {
      add(M(GEO.ico, solid(c1, 0.35), 0.28), { rx: 2, ry: 3 });
      add(M(GEO.sphere, glow(c2, 0.2), 0.5));
      for (let i = 0; i < 7; i++) {
        const t = M(GEO.coneZ, solid(c2, 0.3), [0.1, 0.1, 0.34]); t.rotation.set(rs() * 3, rs() * 3, 0);
        const pv = new THREE.Group(); pv.add(t); t.position.set(0, 0, 0); t.lookAt(rs(), rs(), rs());
        add(pv, { rx: 1.5, ry: 2 });
      }
      for (let i = 0; i < 3; i++) add(M(GEO.plane, glow(c1, 0.8, 1.1), [0.3, 0.16, 1], [0.4, 0, 0]), { ry: 3 + i, rz: 2 });
      break;
    }
    case "metal": {
      const mt = solid(c1, 0.25, 1, 0.9);
      add(M(GEO.box, mt, [0.1, 0.1, 1.1]), { rz: 9 });
      const b2 = M(GEO.box, mt, [0.1, 0.1, 1.1]); b2.rotation.z = Math.PI / 2; add(b2, { rz: 9 });
      add(M(GEO.sphere, glow(c2, 0.8), 0.18), { pulse: 0.2, ps: 14 });
      add(M(GEO.torus, glow("#ffffff", 0.4), 0.5), { rx: 2 });
      break;
    }
    case "light": {
      add(M(GEO.sphere, glow("#ffffff", 1, 1.8), 0.28), { pulse: 0.2, ps: 14 });
      add(M(GEO.sphere, glow(c1, 0.35), 0.7), { pulse: 0.2, ps: 6 });
      add(M(GEO.plane, glow(c1, 0.8), [1.5, 0.07, 1]), { rz: 2 });
      add(M(GEO.plane, glow(c1, 0.8), [0.07, 1.5, 1]), { rz: 2 });
      const d = M(GEO.plane, glow("#ffffff", 0.6), [1.1, 0.05, 1]); d.rotation.z = 0.8; add(d, { rz: -3 });
      break;
    }
    case "shadow": {
      add(M(GEO.sphere, BLACK, 0.38), { pulse: 0.08, ps: 10 });
      add(M(GEO.sphere, glow(c1, 0.4, 1.2), 0.62), { pulse: 0.2, ps: 7 });
      add(M(GEO.torus, glow(c1, 0.8), 0.68), { rx: 3, rz: 1.5 });
      add(M(GEO.torus, glow("#ff7aff", 0.5), 0.55), { ry: 4, rz: -2 });
      break;
    }
    case "sound": {
      add(M(GEO.sphere, glow("#ffffff", 0.9), 0.14));
      for (let i = 0; i < 4; i++) add(M(GEO.torus, glow(i % 2 ? c2 : c1, 0.7), 0.25 + i * 0.1, [0, 0, -i * 0.28]), { pulse: 0.35, ps: 16, ph: i * 1.2 });
      break;
    }
    case "poison": {
      add(M(GEO.sphere, glow(c1, 0.6, 1.2), 0.38), { pulse: 0.18, ps: 9 });
      add(M(GEO.sphere, glow(c2, 0.35), 0.58), { pulse: 0.18, ps: 5 });
      for (let i = 0; i < 5; i++) {
        const pv = new THREE.Group(); pv.rotation.set(rs(), (i / 5) * 6.28, rs());
        pv.add(M(GEO.sphere, glow(i % 2 ? c1 : "#d6ff9c", 0.8), 0.09 + rnd(0.06), [0.5, 0, 0]));
        add(pv, { ry: 2 + rnd(3), rx: 1 });
      }
      break;
    }
    case "crystal": {
      add(M(GEO.sphere, glow("#ffffff", 0.9, 1.6), 0.15), { pulse: 0.3, ps: 12 });
      add(M(GEO.octa, solid(c1, 0.7, 0.8, 0.3), [0.28, 0.28, 0.55]), { rz: 3, ry: 1 });
      add(M(GEO.octa, solid(c2, 0.7, 0.75, 0.3), [0.22, 0.22, 0.44]), { rx: 2.4, ry: -2 });
      add(M(GEO.octa, solid("#ffffff", 0.5, 0.6, 0.3), [0.14, 0.14, 0.7]), { rz: -4, rx: 2 });
      break;
    }
    case "gravity": {
      add(M(GEO.sphere, BLACK, 0.4), { pulse: 0.06, ps: 8 });
      add(M(GEO.sphere, glow(c1, 0.22, 1.2), 0.9), { pulse: 0.12, ps: 5 });
      const ring = M(GEO.torus, glow(c1, 0.9, 1.7), [0.8, 0.8, 0.8]); ring.rotation.x = 1.2; add(ring, { rz: 4 });
      const r2 = M(GEO.torus, glow("#c9bfff", 0.6, 1.4), 0.62); r2.rotation.x = 1.0; r2.rotation.z = 0.5; add(r2, { rz: -6 });
      break;
    }
    case "time": {
      add(M(GEO.sphere, glow(c1, 0.8, 1.6), 0.2), { pulse: 0.25, ps: 10 });
      const r1 = M(GEO.torus, glow(c1, 0.9), 0.6); add(r1, { rz: 2.5 });
      const r2 = M(GEO.torus, glow(c2, 0.9), 0.5); r2.rotation.x = Math.PI / 2; add(r2, { rx: -3, rz: 0 });
      const r3 = M(GEO.torus, glow("#ffffff", 0.5), 0.75); r3.rotation.y = 1; add(r3, { ry: 4 });
      for (let i = 0; i < 4; i++) { const pv = new THREE.Group(); pv.rotation.z = (i / 4) * 6.28; pv.add(M(GEO.box, glow(c1, 0.9), [0.03, 0.14, 0.03], [0, 0.6, 0])); add(pv, { rz: 1.2 }); }
      break;
    }
    case "arcane": {
      add(M(GEO.ico, glow(c1, 0.85, 1.6), 0.26), { rx: 3, ry: 4, pulse: 0.15, ps: 10 });
      add(M(GEO.octa, new THREE.MeshBasicMaterial({ color: new THREE.Color(c2).multiplyScalar(1.6), wireframe: true, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }), 0.52), { rx: -2, ry: 3 });
      add(M(GEO.torus, glow(c2, 0.8), 0.7), { rz: 3 });
      add(M(GEO.sphere, glow(c1, 0.25), 0.7), { pulse: 0.15, ps: 6 });
      break;
    }
  }
}

// ---------------------------------------------------------------- VFX engine
interface Ring { m: THREE.Mesh; t: number; dur: number; r0: number; r1: number; op: number; active: boolean; mat: THREE.MeshBasicMaterial }
interface Disc { m: THREE.Mesh; mat: THREE.MeshBasicMaterial; used: boolean; kind: "rune" | "crack" }
interface Mark { d: Disc; t: number; dur: number; op: number; spin: number; r: number; grow: number }
interface Bolt { line: THREE.Line; mat: THREE.LineBasicMaterial; t: number; dur: number; active: boolean }
interface Prop { m: THREE.Mesh; mat: THREE.MeshStandardMaterial; t: number; delay: number; life: number; h: number; r: number; active: boolean }
interface TBeam { b: THREE.Group; t: number; dur: number; w: number; active: boolean; core: THREE.Mesh; outer: THREE.Mesh }
interface Num { s: THREE.Sprite; mat: THREE.SpriteMaterial; cv: HTMLCanvasElement; t: number; active: boolean; vy: number; crit: boolean }

export class VFX {
  root = new THREE.Group();
  add: Particles; norm: Particles;
  q = 1;
  trauma = 0;
  time = 0;
  rings: Ring[] = [];
  discs: Disc[] = [];
  marks: Mark[] = [];
  bolts: Bolt[] = [];
  props: Prop[] = [];
  tbeams: TBeam[] = [];
  nums: Num[] = [];
  lights: { l: THREE.PointLight; t: number; dur: number; i: number }[] = [];
  projPool = new Map<string, THREE.Group[]>();
  activeVis = new Set<THREE.Group>();
  afters: { t: number; fn: () => void }[] = [];
  screenFlash = { color: "#ffffff", a: 0 };
  tmp = new V();

  constructor(quality: "low" | "medium" | "high") {
    this.q = quality === "high" ? 1 : quality === "medium" ? 0.7 : 0.45;
    const max = quality === "high" ? 7000 : quality === "medium" ? 4000 : 2000;
    this.add = new Particles(max, true); this.norm = new Particles(Math.round(max * 0.45), false);
    this.root.add(this.add.points, this.norm.points);
    if (!TEX_RUNE) { TEX_RUNE = textureRune("rune"); TEX_CRACK = textureRune("crack"); }
    for (let i = 0; i < 36; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
      const m = new THREE.Mesh(i % 2 ? GEO.ringThin : GEO.ringThick, mat); m.visible = false; m.renderOrder = 9; this.root.add(m);
      this.rings.push({ m, t: 0, dur: 1, r0: 0, r1: 1, op: 1, active: false, mat });
    }
    for (let i = 0; i < 40; i++) {
      const kind = i < 28 ? "rune" : "crack";
      const mat = new THREE.MeshBasicMaterial({ map: kind === "rune" ? TEX_RUNE : TEX_CRACK, transparent: true, opacity: 0, depthWrite: false, blending: kind === "rune" ? THREE.AdditiveBlending : THREE.NormalBlending });
      const m = new THREE.Mesh(GEO.disc, mat); m.visible = false; m.position.y = 0.04 + (i % 7) * 0.004; m.renderOrder = 2; this.root.add(m);
      this.discs.push({ m, mat, used: false, kind });
    }
    for (let i = 0; i < 20; i++) {
      const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(26 * 3), 3));
      const mat = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
      const line = new THREE.Line(g, mat); line.visible = false; line.frustumCulled = false; this.root.add(line);
      this.bolts.push({ line, mat, t: 0, dur: 0.3, active: false });
    }
    for (let i = 0; i < 44; i++) {
      const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 0.6, roughness: 0.4, flatShading: true });
      const m = new THREE.Mesh(GEO.coneY, mat); m.visible = false; m.castShadow = false; this.root.add(m);
      this.props.push({ m, mat, t: 0, delay: 0, life: 1, h: 1, r: 1, active: false });
    }
    for (let i = 0; i < 8; i++) {
      const b = new THREE.Group();
      const outer = new THREE.Mesh(GEO.cyl, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
      const core = new THREE.Mesh(GEO.cyl, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
      b.add(outer, core); b.visible = false; this.root.add(b);
      this.tbeams.push({ b, t: 0, dur: 1, w: 1, active: false, core, outer });
    }
    for (let i = 0; i < 3; i++) {
      const l = new THREE.PointLight(0xffffff, 0, 22, 2); this.root.add(l);
      this.lights.push({ l, t: 0, dur: 1, i: 0 });
    }
    for (let i = 0; i < 18; i++) {
      const cv = document.createElement("canvas"); cv.width = 160; cv.height = 64;
      const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
      const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false });
      const s = new THREE.Sprite(mat); s.visible = false; s.renderOrder = 30; this.root.add(s);
      this.nums.push({ s, mat, cv, t: 0, active: false, vy: 2, crit: false });
    }
  }

  dispose() {
    this.root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.geometry && !Object.values(GEO).includes(m.geometry as any)) m.geometry.dispose();
    });
    this.add.geo.dispose(); this.add.mat.dispose(); this.norm.geo.dispose(); this.norm.mat.dispose();
    this.nums.forEach((n) => { n.mat.map?.dispose(); n.mat.dispose(); });
    this.rings.forEach((r) => r.mat.dispose()); this.discs.forEach((d) => d.mat.dispose());
    this.root.clear();
  }

  later(t: number, fn: () => void) { this.afters.push({ t, fn }); }
  shake(a: number) { this.trauma = Math.min(1.2, this.trauma + a); }

  // ---- primitive emitters
  spark(p: THREE.Vector3, vx: number, vy: number, vz: number, life: number, s0: number, s1: number, c0: THREE.Color, c1: THREE.Color, o: { grav?: number; drag?: number; swirl?: number; hard?: number; additive?: boolean; gain?: number } = {}) {
    const sys = o.additive === false ? this.norm : this.add;
    sys.add(p.x, p.y, p.z, vx, vy, vz, life, s0, s1, c0, c1, o.grav ?? 0, o.drag ?? 0, o.swirl ?? 0, o.hard ?? 0, o.gain ?? (o.additive === false ? 1 : 1.35));
  }
  burst(p: THREE.Vector3, o: { n: number; speed: number; up?: number; life: number; s0: number; s1: number; c0: THREE.Color; c1: THREE.Color; grav?: number; drag?: number; swirl?: number; hard?: number; additive?: boolean; shape?: "sphere" | "hemi" | "disc" | "implode"; radius?: number; jitter?: number; gain?: number }) {
    const n = Math.max(1, Math.round(o.n * this.q));
    const sh = o.shape ?? "sphere";
    for (let i = 0; i < n; i++) {
      let dx = rs(), dy = rs(), dz = rs();
      if (sh === "hemi") dy = Math.abs(dy) * 0.8 + 0.2;
      if (sh === "disc") dy = rs() * 0.1;
      const l = Math.hypot(dx, dy, dz) || 1; dx /= l; dy /= l; dz /= l;
      const sp = o.speed * (0.45 + rnd(0.75));
      if (sh === "implode") {
        const R = o.radius ?? 3;
        const px = p.x + dx * R, py = p.y + dy * R * 0.6, pz = p.z + dz * R;
        const lf = o.life * (0.7 + rnd(0.3));
        const sys = o.additive === false ? this.norm : this.add;
        sys.add(px, py, pz, (p.x - px) / lf, (p.y - py) / lf, (p.z - pz) / lf, lf, o.s0, o.s1, o.c0, o.c1, 0, 0, o.swirl ?? 0, o.hard ?? 0, o.gain ?? 1.3);
      } else {
        const j = o.jitter ?? 0.1;
        const sys = o.additive === false ? this.norm : this.add;
        sys.add(p.x + rs() * j, p.y + rs() * j, p.z + rs() * j, dx * sp, dy * sp + (o.up ?? 0), dz * sp, o.life * (0.6 + rnd(0.6)), o.s0, o.s1, o.c0, o.c1, o.grav ?? 0, o.drag ?? 0, o.swirl ?? 0, o.hard ?? 0, o.gain ?? (o.additive === false ? 1 : 1.35));
      }
    }
  }
  ring(p: THREE.Vector3, color: string, r0: number, r1: number, dur: number, o: { normal?: THREE.Vector3; op?: number; delay?: number; cam?: boolean } = {}) {
    let r = this.rings.find((x) => !x.active);
    if (!r) r = this.rings.reduce((a, b) => (a.t / a.dur > b.t / b.dur ? a : b));
    r.active = true; r.t = -(o.delay ?? 0); r.dur = dur; r.r0 = r0; r.r1 = r1; r.op = o.op ?? 0.9;
    r.m.position.copy(p); r.m.visible = false;
    r.mat.color.set(color).multiplyScalar(1.6);
    if (o.normal) r.m.quaternion.setFromUnitVectors(this.tmp.set(0, 0, 1), o.normal.clone().normalize());
    else r.m.rotation.set(-Math.PI / 2, 0, 0);
  }
  flash(p: THREE.Vector3, color: string, intensity: number, dur = 0.25) {
    const L = this.lights.reduce((a, b) => (a.i * (1 - a.t / a.dur) < b.i * (1 - b.t / b.dur) ? a : b));
    L.l.position.copy(p); L.l.position.y += 1; L.l.color.set(color); L.i = intensity * 14; L.t = 0; L.dur = dur;
    this.add.add(p.x, p.y + 0.8, p.z, 0, 0, 0, dur * 0.7, intensity * 1.6, intensity * 2.6, C(color), C("#ffffff"), 0, 0, 0, 0, 1.6);
  }
  acquireDisc(kind: "rune" | "crack", color: string): Disc | null {
    const d = this.discs.find((x) => !x.used && x.kind === kind);
    if (!d) return null;
    d.used = true; d.m.visible = true; d.mat.color.set(color); if (kind === "rune") d.mat.color.multiplyScalar(1.4); d.mat.opacity = 0.8;
    return d;
  }
  releaseDisc(d: Disc | null) { if (d) { d.used = false; d.m.visible = false; d.mat.opacity = 0; } }
  mark(p: THREE.Vector3, kind: "rune" | "crack", color: string, r: number, dur: number, op = 0.8, grow = 0) {
    const d = this.acquireDisc(kind, color); if (!d) return;
    d.m.position.x = p.x; d.m.position.z = p.z; d.m.scale.setScalar(r);
    this.marks.push({ d, t: 0, dur, op, spin: kind === "rune" ? 0.6 : 0, r, grow });
  }
  bolt(a: THREE.Vector3, b: THREE.Vector3, color: string, dur = 0.25, jag = 0.6, branches = 0) {
    const B = this.bolts.find((x) => !x.active); if (!B) return;
    B.active = true; B.t = 0; B.dur = dur; B.line.visible = true;
    B.mat.color.set(color).multiplyScalar(1.8); B.mat.opacity = 1;
    const arr = (B.line.geometry.attributes.position as THREE.BufferAttribute);
    const N = 26;
    const dir = this.tmp.copy(b).sub(a);
    const len = dir.length(); dir.normalize();
    let px = 1, py = 0, pz = 0;
    // perpendicular basis
    if (Math.abs(dir.y) < 0.9) { px = -dir.z; py = 0; pz = dir.x; } else { px = 1; pz = 0; }
    const pl = Math.hypot(px, py, pz) || 1; px /= pl; py /= pl; pz /= pl;
    const qx = dir.y * pz - dir.z * py, qy = dir.z * px - dir.x * pz, qz = dir.x * py - dir.y * px;
    for (let i = 0; i < N; i++) {
      const t = i / (N - 1);
      const env = Math.sin(t * Math.PI) * jag * (len > 6 ? 1.4 : 1);
      const o1 = rs() * env, o2 = rs() * env;
      arr.setXYZ(i, a.x + dir.x * len * t + px * o1 + qx * o2, a.y + dir.y * len * t + py * o1 + qy * o2, a.z + dir.z * len * t + pz * o1 + qz * o2);
      if (i % 4 === 0 && Math.random() < 0.7) this.add.add(arr.getX(i), arr.getY(i), arr.getZ(i), rs() * 0.5, rs() * 0.5, rs() * 0.5, dur * 0.8, 0.45, 0.1, C(color), C("#ffffff"), 0, 0, 0, 0, 1.5);
    }
    arr.needsUpdate = true;
    if (branches > 0) {
      const na = Math.min(branches, 3);
      for (let k = 0; k < na; k++) {
        const t = 0.2 + rnd(0.6);
        const st = new V(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, a.z + (b.z - a.z) * t);
        const en = new V(st.x + rs() * 3.5, Math.max(0.2, st.y - rnd(2.5)), st.z + rs() * 3.5);
        this.bolt(st, en, color, dur * 0.85, 0.35, 0);
      }
    }
  }
  prop(p: THREE.Vector3, color: string, h: number, r: number, delay = 0, life = 1.2, tilt = 0.15) {
    const P = this.props.find((x) => !x.active); if (!P) return;
    P.active = true; P.t = 0; P.delay = delay; P.life = life; P.h = h; P.r = r;
    P.m.position.copy(p); P.m.position.y = 0; P.m.rotation.set(rs() * tilt, rnd(6), rs() * tilt);
    P.mat.color.set(color); P.mat.emissive.set(color); P.m.visible = false;
  }
  skyBeam(p: THREE.Vector3, color: string, w: number, dur: number, core = "#ffffff") {
    const T = this.tbeams.find((x) => !x.active); if (!T) return;
    T.active = true; T.t = 0; T.dur = dur; T.w = w; T.b.visible = true; T.b.position.set(p.x, 0, p.z);
    (T.outer.material as THREE.MeshBasicMaterial).color.set(color).multiplyScalar(1.6);
    (T.core.material as THREE.MeshBasicMaterial).color.set(core).multiplyScalar(1.6);
    T.outer.scale.set(w, 60, w); T.core.scale.set(w * 0.4, 60, w * 0.4);
  }
  /** Draw a beam between two points using a pooled beam mesh; returns handle. Call release when done. */
  beamPool: { g: THREE.Group; used: boolean; outer: THREE.Mesh; core: THREE.Mesh }[] = [];
  acquireBeam(color: string, core = "#ffffff") {
    let B = this.beamPool.find((b) => !b.used);
    if (!B) {
      if (this.beamPool.length >= 6) return null;
      const g = new THREE.Group();
      const outer = new THREE.Mesh(GEO.cyl, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
      const cr = new THREE.Mesh(GEO.cyl, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
      g.add(outer, cr); this.root.add(g);
      B = { g, used: false, outer, core: cr }; this.beamPool.push(B);
    }
    B.used = true; B.g.visible = true;
    (B.outer.material as THREE.MeshBasicMaterial).color.set(color).multiplyScalar(1.6);
    (B.core.material as THREE.MeshBasicMaterial).color.set(core).multiplyScalar(1.7);
    return B;
  }
  setBeam(B: { g: THREE.Group; outer: THREE.Mesh; core: THREE.Mesh }, a: THREE.Vector3, b: THREE.Vector3, w: number) {
    const d = this.tmp.copy(b).sub(a); const len = d.length(); d.normalize();
    B.g.position.copy(a); B.g.quaternion.setFromUnitVectors(new V(0, 1, 0), d);
    const wob = 1 + Math.sin(this.time * 60) * 0.08;
    B.outer.scale.set(w * wob, len, w * wob); B.core.scale.set(w * 0.4, len, w * 0.4);
  }
  releaseBeam(B: { g: THREE.Group; used?: boolean } | null) { if (B) { B.g.visible = false; (B as any).used = false; } }

  damageNumber(p: THREE.Vector3, text: string, color: string, crit = false) {
    const N = this.nums.find((n) => !n.active) ?? this.nums[0];
    const g = N.cv.getContext("2d")!;
    g.clearRect(0, 0, 160, 64);
    g.font = `bold ${crit ? 46 : 36}px Georgia, serif`; g.textAlign = "center"; g.textBaseline = "middle";
    g.lineWidth = 6; g.strokeStyle = "rgba(0,0,0,0.85)"; g.strokeText(text, 80, 32);
    g.fillStyle = color; g.fillText(text, 80, 32);
    (N.mat.map as THREE.CanvasTexture).needsUpdate = true;
    N.active = true; N.t = 0; N.crit = crit; N.vy = 2.2 + rnd(0.8);
    N.s.visible = true; N.s.position.set(p.x + rs() * 0.4, p.y + 2.2, p.z + rs() * 0.4);
    N.s.scale.set(crit ? 2.6 : 1.9, crit ? 1.04 : 0.76, 1); N.mat.opacity = 1;
  }

  // ---- projectile visuals
  acquireWave(c1: string, c2: string): THREE.Group {
    const key = `wave|${c1}|${c2}`;
    let g = this.projPool.get(key)?.pop();
    if (!g) {
      g = new THREE.Group();
      const geo = WAVE_GEO;
      const o = new THREE.Mesh(geo, glow(c1, 0.4, 1.4)); const i = new THREE.Mesh(geo, glow(c2, 0.85, 1.6)); i.scale.set(0.92, 0.7, 0.92);
      g.add(o, i);
      g.userData = { parts: [], key, ph: 0 };
    }
    g.visible = true; this.root.add(g); this.activeVis.add(g);
    return g;
  }
  acquireProj(a: BaseId, b: BaseId | undefined, c1: string, c2: string): THREE.Group {
    const key = `${a}|${b ?? ""}|${c1}|${c2}`;
    const pool = this.projPool.get(key);
    let g = pool?.pop();
    if (!g) {
      g = new THREE.Group();
      const parts: Part[] = [];
      if (b && b !== a) {
        buildStyle(a, c1, c2, g, parts, 0.85);
        buildStyle(b, c2, c1, g, parts, 0.8);
        const core = new THREE.Mesh(GEO.sphere, glow("#ffffff", 0.9, 1.8)); core.scale.setScalar(0.2); g.add(core);
        parts.push({ o: core, bs: core.scale.clone(), pulse: 0.3, ps: 18 });
      } else buildStyle(a, c1, c2, g, parts, 1);
      g.userData = { parts, key, ph: Math.random() * 6 };
    }
    g.visible = true; g.scale.setScalar(1);
    this.root.add(g); this.activeVis.add(g);
    return g;
  }
  releaseProj(g: THREE.Group) {
    this.activeVis.delete(g); this.root.remove(g); g.visible = false;
    const key = g.userData.key as string;
    let pool = this.projPool.get(key); if (!pool) { pool = []; this.projPool.set(key, pool); }
    if (pool.length < 10) pool.push(g);
  }

  // ---- style specific trails / impacts / gathers
  trail(style: BaseId, p: THREE.Vector3, dir: THREE.Vector3, k: number, c1: string, c2: string) {
    const a = C(c1), b = C(c2);
    const q = this.q;
    if (Math.random() > q + 0.2) return;
    const t = this.tmp2;
    const jx = () => rs() * 0.18 * k;
    switch (style) {
      case "fire":
        t.set(p.x + jx(), p.y + jx(), p.z + jx());
        this.spark(t, -dir.x * 2 + rs(), 0.6 + rnd(1), -dir.z * 2 + rs(), 0.4, 0.7 * k, 0.05, b, a, { grav: -3 });
        if (Math.random() < 0.5) this.spark(t, rs() * 0.5, 0.4, rs() * 0.5, 0.9, 0.5 * k, 1.5 * k, C("#3a2a22"), C("#000000"), { additive: false, grav: -1 });
        if (Math.random() < 0.35) this.spark(t, rs() * 2, rs() * 2, rs() * 2, 0.8, 0.16, 0.08, b, a, { grav: 7, hard: 1 });
        break;
      case "water":
        t.copy(p); this.spark(t, rs() * 1.5, rnd(1.5), rs() * 1.5, 0.45, 0.28 * k, 0.05, b, a, { grav: 9, hard: 0.5 });
        this.spark(t, -dir.x, 0, -dir.z, 0.35, 0.8 * k, 0.1, a, b, {});
        break;
      case "earth":
        this.spark(p, rs(), 0.3, rs(), 0.7, 0.5 * k, 1.2 * k, C("#8a6a48"), C("#5a4a3a"), { additive: false });
        if (Math.random() < 0.5) this.spark(p, rs() * 2, rnd(2), rs() * 2, 0.6, 0.2 * k, 0.15 * k, C("#7a5a3a"), C("#4a3a2a"), { additive: false, grav: 14, hard: 1 });
        break;
      case "wind":
        for (let i = 0; i < 2; i++) { t.set(p.x + rs() * 0.4, p.y + rs() * 0.4, p.z + rs() * 0.4); this.spark(t, -dir.x * 3, 0, -dir.z * 3, 0.4, 0.3 * k, 0.05, a, b, { swirl: 9, drag: 1 }); }
        break;
      case "lightning":
        this.spark(p, rs() * 2, rs() * 2, rs() * 2, 0.22, 0.28 * k, 0.05, b, C("#ffffff"), { hard: 1 });
        if (Math.random() < 0.4) { t.set(p.x - dir.x * 1.6 + rs() * 0.6, p.y + rs() * 0.6, p.z - dir.z * 1.6 + rs() * 0.6); this.bolt(p, t, c1, 0.12, 0.3); }
        break;
      case "ice":
        this.spark(p, rs(), rs() * 0.5, rs(), 0.55, 0.22 * k, 0.04, C("#ffffff"), a, { grav: 2 });
        if (Math.random() < 0.4) this.spark(p, rs() * 1.5, rs(), rs() * 1.5, 0.5, 0.14, 0.1, b, a, { hard: 1, grav: 5 });
        break;
      case "nature":
        if (Math.random() < 0.6) this.spark(p, rs() * 1.2, rs() * 1.2, rs() * 1.2, 0.8, 0.22, 0.12, a, b, { additive: false, hard: 1, grav: 2 });
        this.spark(p, 0, 0.3, 0, 0.4, 0.3 * k, 0.05, b, a, {});
        break;
      case "metal":
        this.spark(p, -dir.x * 2 + rs() * 2, rs() * 2, -dir.z * 2 + rs() * 2, 0.35, 0.16, 0.04, b, C("#ff9a3a"), { grav: 10, hard: 1 });
        break;
      case "light":
        this.spark(p, rs() * 0.8, rs() * 0.8, rs() * 0.8, 0.5, 0.36 * k, 0.02, C("#ffffff"), a, {});
        if (Math.random() < 0.4) this.spark(p, rs() * 2, rs() * 2 + 1, rs() * 2, 0.7, 0.14, 0.05, C("#ffffff"), b, { hard: 1 });
        break;
      case "shadow":
        this.spark(p, rs() * 0.7, rs() * 0.7, rs() * 0.7, 0.8, 0.5 * k, 1.4 * k, a, C("#0a0014"), { additive: false });
        if (Math.random() < 0.5) this.spark(p, -dir.x * 2, 0.2, -dir.z * 2, 0.4, 0.3 * k, 0.05, C("#c070ff"), a, {});
        break;
      case "sound":
        this.spark(p, 0, 0, 0, 0.28, 0.5 * k, 1.6 * k, a, b, {});
        break;
      case "poison":
        this.spark(p, rs(), 0.8, rs(), 0.9, 0.22 * k, 0.1, a, b, { hard: 0.6, grav: -1.5 });
        if (Math.random() < 0.5) this.spark(p, rs() * 0.5, 0.2, rs() * 0.5, 1.0, 0.6 * k, 1.6 * k, C("#4a7a2a"), C("#1a2a1a"), { additive: false });
        break;
      case "crystal":
        this.spark(p, rs() * 1.5, rs() * 1.5, rs() * 1.5, 0.45, 0.42 * k, 0.02, C("#ffffff"), Math.random() < 0.5 ? a : b, {});
        if (Math.random() < 0.4) this.spark(p, rs() * 2, rs() * 2, rs() * 2, 0.6, 0.15, 0.1, a, b, { hard: 1, grav: 6 });
        break;
      case "gravity": {
        t.set(p.x + rs() * 1.6 * k, p.y + rs() * 1.2 * k, p.z + rs() * 1.6 * k);
        this.spark(t, (p.x - t.x) * 3, (p.y - t.y) * 3, (p.z - t.z) * 3, 0.33, 0.28 * k, 0.04, a, C("#ffffff"), {});
        break;
      }
      case "time":
        this.spark(p, 0, 0, 0, 0.32, 1.0 * k, 0.9 * k, a, b, { gain: 0.5 });
        if (Math.random() < 0.3) this.spark(p, rs(), rs(), rs(), 0.8, 0.2, 0.1, b, a, { drag: 1, hard: 1 });
        break;
      case "arcane":
        for (let i = 0; i < 2; i++) this.spark(p, rs() * 1.5, rs() * 1.5, rs() * 1.5, 0.55, 0.26 * k, 0.04, i ? a : b, i ? b : a, { swirl: 6, hard: 1 });
        break;
    }
  }
  tmp2 = new V();

  impact(style: BaseId, p: THREE.Vector3, k: number, c1: string, c2: string, dir?: THREE.Vector3) {
    const a = C(c1), b = C(c2), W = C("#ffffff");
    const up = new V(0, 1, 0);
    switch (style) {
      case "fire":
        this.flash(p, c2, 2.4 * k, 0.3);
        this.ring(p, c1, 0.3, 3.4 * k, 0.4); this.ring(p, c2, 0.2, 2.2 * k, 0.3, { op: 1 });
        this.burst(p, { n: 28, speed: 6 * k, up: 2, life: 0.6, s0: 0.9 * k, s1: 0.1, c0: b, c1: a, grav: -3, drag: 1.5 });
        this.burst(p, { n: 16, speed: 9 * k, up: 3, life: 1.1, s0: 0.2, s1: 0.1, c0: b, c1: a, grav: 11, hard: 1 });
        this.burst(p, { n: 10, speed: 2.5, up: 2, life: 1.4, s0: 0.9 * k, s1: 2.4 * k, c0: C("#3a2a22"), c1: C("#050505"), grav: -1.5, additive: false });
        this.mark(p, "crack", "#3a1a0a", 1.8 * k, 3);
        break;
      case "water":
        this.flash(p, c1, 1.2 * k, 0.2);
        this.ring(p, c1, 0.3, 3.6 * k, 0.5); this.ring(p, c2, 0.1, 2.4 * k, 0.4, { delay: 0.06 });
        this.burst(p, { n: 32, speed: 7 * k, up: 3, life: 0.9, s0: 0.4 * k, s1: 0.08, c0: b, c1: a, grav: 16, shape: "hemi", hard: 0.4 });
        this.burst(p, { n: 18, speed: 9, life: 0.8, s0: 0.14, s1: 0.1, c0: W, c1: b, grav: 18, shape: "hemi", hard: 1 });
        this.burst(p, { n: 7, speed: 2, life: 1.2, s0: 1 * k, s1: 2.6 * k, c0: b, c1: a, additive: false, shape: "hemi", grav: -0.5, gain: 0.6 });
        break;
      case "earth":
        this.flash(p, c2, 1.2 * k, 0.2);
        this.ring(p, c2, 0.3, 4 * k, 0.45);
        this.burst(p, { n: 22, speed: 7 * k, up: 5, life: 1.0, s0: 0.3 * k, s1: 0.2, c0: C("#8a6a48"), c1: C("#4a3a2a"), grav: 20, hard: 1, additive: false, shape: "hemi" });
        this.burst(p, { n: 14, speed: 3.5, life: 1.3, s0: 1 * k, s1: 2.8 * k, c0: b, c1: C("#6a5a4a"), additive: false, shape: "disc", drag: 1.5, gain: 0.8 });
        this.mark(p, "crack", "#1a1008", 2.4 * k, 5);
        break;
      case "wind":
        this.flash(p, c1, 0.8 * k, 0.15);
        this.ring(p, c1, 0.3, 3.4 * k, 0.45, { op: 0.8 }); this.ring(p, c2, 0.2, 2.6 * k, 0.55, { delay: 0.05 });
        this.burst(p, { n: 38, speed: 5 * k, life: 0.9, s0: 0.4 * k, s1: 0.06, c0: a, c1: b, swirl: 7, shape: "disc", drag: 1.2, up: 1 });
        this.burst(p, { n: 14, speed: 3, life: 1, s0: 0.2, s1: 0.1, c0: W, c1: a, swirl: 10, shape: "disc", up: 4, drag: 1 });
        break;
      case "lightning":
        this.flash(p, c1, 3 * k, 0.22);
        for (let i = 0; i < 6; i++) {
          const ang = (i / 6) * 6.28 + rnd(0.5), r = (2 + rnd(1.5)) * k;
          this.bolt(new V(p.x, p.y + 0.5, p.z), new V(p.x + Math.cos(ang) * r, 0.2 + rnd(0.5), p.z + Math.sin(ang) * r), i % 2 ? c2 : c1, 0.25, 0.5, 0);
        }
        this.ring(p, c1, 0.2, 3.4 * k, 0.25); 
        this.burst(p, { n: 26, speed: 12 * k, life: 0.4, s0: 0.28, s1: 0.04, c0: W, c1: a, grav: 6, hard: 1 });
        break;
      case "ice":
        this.flash(p, c1, 1.6 * k, 0.25);
        this.ring(p, c1, 0.3, 3.6 * k, 0.4); this.ring(p, "#ffffff", 0.1, 2.2 * k, 0.3);
        this.burst(p, { n: 28, speed: 8 * k, up: 4, life: 1.0, s0: 0.34 * k, s1: 0.14, c0: W, c1: a, grav: 14, hard: 1, shape: "hemi" });
        this.burst(p, { n: 14, speed: 2, life: 1.3, s0: 0.2, s1: 0.04, c0: b, c1: a, shape: "hemi", up: 1 });
        this.burst(p, { n: 8, speed: 2, life: 1.4, s0: 1 * k, s1: 2.4 * k, c0: C("#cfeeff"), c1: C("#8fc0d8"), additive: false, gain: 0.7, shape: "disc" });
        this.mark(p, "rune", c1, 2.2 * k, 1.5, 0.5);
        break;
      case "nature":
        this.flash(p, c1, 1 * k, 0.2);
        this.ring(p, c1, 0.3, 3 * k, 0.4);
        this.burst(p, { n: 22, speed: 6 * k, up: 4, life: 1.2, s0: 0.3, s1: 0.2, c0: a, c1: b, grav: 5, hard: 1, additive: false, shape: "hemi" });
        this.burst(p, { n: 14, speed: 1.5, life: 1.4, s0: 0.25, s1: 0.04, c0: b, c1: a, grav: -2, shape: "hemi" });
        break;
      case "metal":
        this.flash(p, c2, 1.8 * k, 0.15);
        this.ring(p, "#ffffff", 0.2, 3.4 * k, 0.25, { op: 0.8 });
        this.burst(p, { n: 34, speed: 13 * k, up: 2, life: 0.55, s0: 0.2, s1: 0.04, c0: W, c1: C("#ff8a2a"), grav: 14, hard: 1 });
        this.burst(p, { n: 10, speed: 6, up: 3, life: 0.9, s0: 0.22, s1: 0.18, c0: a, c1: C("#5a5a62"), grav: 18, hard: 1, additive: false });
        break;
      case "light":
        this.flash(p, c1, 4 * k, 0.4);
        this.ring(p, c1, 0.3, 4.4 * k, 0.5); this.ring(p, "#ffffff", 0.2, 3 * k, 0.35);
        this.burst(p, { n: 26, speed: 10 * k, life: 0.55, s0: 0.6 * k, s1: 0, c0: W, c1: a });
        this.burst(p, { n: 22, speed: 1.5, up: 1, life: 1.4, s0: 0.24, s1: 0.04, c0: W, c1: b, grav: -3, hard: 1, shape: "hemi" });
        this.mark(p, "rune", c1, 2.6 * k, 1.2, 0.7);
        break;
      case "shadow":
        this.flash(p, c1, 1.6 * k, 0.3);
        this.burst(p, { n: 24, speed: 4.5 * k, life: 1.3, s0: 1 * k, s1: 3 * k, c0: a, c1: C("#08000f"), additive: false, drag: 1.2, gain: 1.2 });
        this.burst(p, { n: 22, speed: 6, life: 0.7, s0: 0.35, s1: 0.04, c0: C("#d08aff"), c1: a, swirl: -6, drag: 1 });
        this.ring(p, c1, 0.3, 3.8 * k, 0.5);
        this.mark(p, "crack", "#2a0a4a", 2.8 * k, 4);
        break;
      case "sound":
        this.flash(p, c1, 1.4 * k, 0.2);
        for (let i = 0; i < 3; i++) this.ring(p, i % 2 ? c2 : c1, 0.2, (2.6 + i * 1.1) * k, 0.35, { delay: i * 0.07 });
        this.ring(p, "#ffffff", 0.2, 3 * k, 0.4, { normal: new V(0, 0, 1) }); this.ring(p, c1, 0.2, 3 * k, 0.45, { normal: new V(1, 0, 0), delay: 0.05 });
        this.burst(p, { n: 18, speed: 6 * k, life: 0.5, s0: 0.3, s1: 0.04, c0: W, c1: a });
        break;
      case "poison":
        this.flash(p, c1, 1 * k, 0.2);
        this.ring(p, c1, 0.3, 3.2 * k, 0.45);
        this.burst(p, { n: 22, speed: 3.5 * k, up: 3, life: 1.3, s0: 0.38, s1: 0.12, c0: a, c1: b, grav: -2, hard: 0.5, shape: "hemi" });
        this.burst(p, { n: 10, speed: 2, life: 1.8, s0: 1.2 * k, s1: 3.2 * k, c0: C("#6aaa30"), c1: C("#1a3a1a"), additive: false, shape: "disc", gain: 0.9 });
        this.burst(p, { n: 14, speed: 6, up: 3, life: 0.8, s0: 0.2, s1: 0.1, c0: a, c1: b, grav: 14, hard: 1, shape: "hemi" });
        break;
      case "crystal":
        this.flash(p, c1, 2 * k, 0.25);
        this.ring(p, c1, 0.3, 3.8 * k, 0.4); this.ring(p, c2, 0.2, 2.6 * k, 0.35, { delay: 0.05 });
        this.burst(p, { n: 30, speed: 9 * k, up: 3, life: 1.0, s0: 0.32 * k, s1: 0.2, c0: W, c1: a, grav: 12, hard: 1, shape: "hemi" });
        this.burst(p, { n: 14, speed: 4, life: 0.5, s0: 0.7 * k, s1: 0, c0: W, c1: b });
        for (let i = 0; i < 5; i++) { const ang = rnd(6.28), r = (0.8 + rnd(1.6)) * k; this.prop(new V(p.x + Math.cos(ang) * r, 0, p.z + Math.sin(ang) * r), i % 2 ? c1 : c2, (0.8 + rnd(1.2)) * k, 0.3 * k, rnd(0.08), 1.4, 0.35); }
        break;
      case "gravity": {
        const R = 3.6 * k;
        this.burst(p, { n: 46, speed: 0, life: 0.45, s0: 0.4, s1: 0.05, c0: a, c1: W, shape: "implode", radius: R });
        this.ring(p, c1, R, 0.2, 0.4, { op: 0.9 });
        this.ring(p, "#ffffff", R * 0.6, 0.1, 0.4, { op: 0.6, delay: 0.05 });
        this.flash(p, c1, 1 * k, 0.4);
        this.later(0.4, () => {
          this.flash(p, "#ffffff", 3 * k, 0.3);
          this.ring(p, c1, 0.2, 4.2 * k, 0.4);
          this.burst(p, { n: 22, speed: 8 * k, life: 0.6, s0: 0.5, s1: 0.04, c0: W, c1: a });
          this.shake(0.15);
        });
        this.mark(p, "rune", c1, 2.6 * k, 1.4, 0.6);
        break;
      }
      case "time":
        this.flash(p, c1, 1.6 * k, 0.3);
        this.ring(p, c1, 0.3, 3.2 * k, 0.7, { normal: new V(0, 1, 0) });
        this.ring(p, c2, 0.3, 3.4 * k, 0.7, { normal: new V(1, 0.2, 0), delay: 0.04 });
        this.ring(p, "#ffffff", 0.3, 2.6 * k, 0.7, { normal: new V(0, 0.3, 1), delay: 0.08 });
        this.burst(p, { n: 26, speed: 3.5 * k, life: 1.6, s0: 0.3, s1: 0.1, c0: a, c1: b, drag: 2, hard: 0.6 });
        this.mark(p, "rune", c1, 3 * k, 1.8, 0.7);
        break;
      case "arcane":
        this.flash(p, c1, 2.2 * k, 0.3);
        this.ring(p, c1, 0.3, 3.8 * k, 0.45); this.ring(p, c2, 0.2, 2.8 * k, 0.4);
        this.burst(p, { n: 30, speed: 8 * k, life: 0.65, s0: 0.55 * k, s1: 0, c0: b, c1: a });
        this.burst(p, { n: 16, speed: 3, up: 1, life: 1.2, s0: 0.2, s1: 0.04, c0: W, c1: b, swirl: 5, hard: 1, shape: "hemi" });
        this.mark(p, "rune", c1, 2.8 * k, 1.8, 0.8);
        break;
    }
    void dir; void up;
  }

  /** Energy gathering around a point (casting preparation / charge). */
  gather(p: THREE.Vector3, style: BaseId, c1: string, c2: string, intensity: number, dt: number) {
    const a = C(c1), b = C(c2);
    const n = Math.min(6, Math.floor(intensity * 70 * dt * this.q + Math.random()));
    for (let i = 0; i < n; i++) {
      const R = 1.5 + rnd(1.2) * intensity;
      const th = rnd(6.28), ph = Math.acos(rs());
      const sx = p.x + R * Math.sin(ph) * Math.cos(th), sy = p.y + R * Math.cos(ph) * 0.8, sz = p.z + R * Math.sin(ph) * Math.sin(th);
      const life = 0.28 + rnd(0.15);
      const hard = style === "earth" || style === "metal" || style === "ice" || style === "crystal" || style === "nature" ? 1 : 0;
      const dark = style === "shadow" || style === "gravity" || style === "poison";
      const sys = dark ? this.norm : this.add;
      sys.add(sx, Math.max(0.1, sy), sz, (p.x - sx) / life, (p.y - sy) / life, (p.z - sz) / life, life, 0.2 + intensity * 0.12, 0.04, i % 2 ? a : b, a, 0, 0, style === "wind" || style === "arcane" ? 8 : 0, hard, dark ? 1 : 1.4);
    }
    if (style === "lightning" && Math.random() < 0.3 * intensity) this.bolt(new V(p.x + rs() * 1.5, p.y + rs(), p.z + rs() * 1.5), p, c1, 0.1, 0.25);
    if (style === "fire" && Math.random() < 0.5) this.spark(p, rs(), 2 + rnd(2), rs(), 0.5, 0.4, 0.05, b, a, { grav: -2 });
  }
  /** Fusion: two energies streaming from the sides, converging at p. */
  fusionGather(p: THREE.Vector3, side: THREE.Vector3, sa: BaseId, sb: BaseId, c1: string, c2: string, progress: number, dt: number) {
    const rad = 2.6 * (1 - progress) + 0.2;
    const n = Math.floor(90 * dt * this.q + Math.random());
    for (let i = 0; i < n; i++) {
      const which = i % 2;
      const sgn = which ? 1 : -1;
      const ang = rnd(6.28) + this.time * 4 * sgn;
      const sx = p.x + side.x * sgn * rad + Math.cos(ang) * 0.35, sy = p.y + Math.sin(ang) * 0.35 + rs() * 0.2, sz = p.z + side.z * sgn * rad;
      const life = 0.2 + rnd(0.1);
      this.add.add(sx, sy, sz, (p.x - sx) / life, (p.y - sy) / life, (p.z - sz) / life, life, 0.3, 0.06, which ? C(c2) : C(c1), which ? C(c1) : C(c2), 0, 0, 0, which ? 1 : 0, 1.5);
    }
    if (Math.random() < 0.3) { this.bolt(new V(p.x + side.x * rad, p.y, p.z + side.z * rad), p, c1, 0.1, 0.2); }
    void sa; void sb;
  }
  fusionMerge(p: THREE.Vector3, c1: string, c2: string) {
    this.flash(p, "#ffffff", 3, 0.4);
    this.ring(p, c1, 0.2, 3, 0.4); this.ring(p, c2, 0.2, 2.4, 0.5, { delay: 0.05 });
    this.burst(p, { n: 40, speed: 7, life: 0.7, s0: 0.5, s1: 0, c0: C(c1), c1: C(c2) });
    this.burst(p, { n: 20, speed: 4, life: 0.8, s0: 0.2, s1: 0.04, c0: C("#ffffff"), c1: C(c2), hard: 1, swirl: 6 });
    this.shake(0.25);
  }

  eruption(p: THREE.Vector3, color: string, color2: string, k: number) {
    this.flash(p, color, 2 * k, 0.3);
    this.ring(p, color, 0.3, 3 * k, 0.4);
    this.burst(p, { n: 30, speed: 2.5 * k, up: 9 * k, life: 0.9, s0: 0.6 * k, s1: 0.05, c0: C(color2), c1: C(color), grav: 5, drag: 0.5, shape: "disc" });
    this.burst(p, { n: 14, speed: 4, up: 8, life: 1.2, s0: 0.18, s1: 0.1, c0: C(color2), c1: C(color), grav: 12, hard: 1, shape: "disc" });
    for (let i = 0; i < 4; i++) { const ang = (i / 4) * 6.28 + rnd(1), r = 0.6 * k + rnd(0.8); this.prop(new V(p.x + Math.cos(ang) * r, 0, p.z + Math.sin(ang) * r), i % 2 ? color : color2, (1.4 + rnd(1.4)) * k, 0.4 * k, rnd(0.05), 0.9, 0.3); }
    this.mark(p, "rune", color, 2.2 * k, 1.2, 0.7);
  }

  // ---- per-frame update
  update(dt: number, cam: THREE.Camera, viewH: number) {
    this.time += dt;
    const fov = (cam as THREE.PerspectiveCamera).fov ?? 50;
    const sc = viewH / (2 * Math.tan((fov * Math.PI) / 360));
    this.add.mat.uniforms.uScale.value = sc; this.norm.mat.uniforms.uScale.value = sc;
    this.add.update(dt); this.norm.update(dt);
    this.trauma = Math.max(0, this.trauma - dt * 1.6);
    this.screenFlash.a = Math.max(0, this.screenFlash.a - dt * 2.5);
    for (let i = this.afters.length - 1; i >= 0; i--) { const a = this.afters[i]; a.t -= dt; if (a.t <= 0) { this.afters.splice(i, 1); a.fn(); } }
    for (const r of this.rings) {
      if (!r.active) continue;
      r.t += dt;
      if (r.t < 0) continue;
      const u = r.t / r.dur;
      if (u >= 1) { r.active = false; r.m.visible = false; continue; }
      r.m.visible = true;
      const e = 1 - Math.pow(1 - u, 2.4);
      const s = r.r0 + (r.r1 - r.r0) * e;
      r.m.scale.set(s, s, s);
      r.mat.opacity = r.op * Math.pow(1 - u, 1.2);
    }
    for (let i = this.marks.length - 1; i >= 0; i--) {
      const m = this.marks[i]; m.t += dt;
      const u = m.t / m.dur;
      if (u >= 1) { this.releaseDisc(m.d); this.marks.splice(i, 1); continue; }
      m.d.mat.opacity = m.op * Math.min(1, u * 12) * (u > 0.6 ? 1 - (u - 0.6) / 0.4 : 1);
      m.d.m.rotation.y += m.spin * dt;
      if (m.grow) m.d.m.scale.setScalar(m.r * (1 + m.grow * u));
    }
    for (const b of this.bolts) {
      if (!b.active) continue;
      b.t += dt; const u = b.t / b.dur;
      if (u >= 1) { b.active = false; b.line.visible = false; continue; }
      b.mat.opacity = (1 - u) * (0.6 + Math.random() * 0.4);
    }
    for (const P of this.props) {
      if (!P.active) continue;
      P.t += dt;
      const t = P.t - P.delay;
      if (t < 0) continue;
      if (t > P.life) { P.active = false; P.m.visible = false; continue; }
      P.m.visible = true;
      const rise = Math.min(1, t / 0.12);
      const fall = t > P.life - 0.3 ? Math.max(0, (P.life - t) / 0.3) : 1;
      const e = 1 - Math.pow(1 - rise, 3);
      P.m.scale.set(P.r * 2 * fall, P.h * e * fall, P.r * 2 * fall);
      P.mat.emissiveIntensity = 0.5 + 0.8 * (1 - rise);
    }
    for (const T of this.tbeams) {
      if (!T.active) continue;
      T.t += dt; const u = T.t / T.dur;
      if (u >= 1) { T.active = false; T.b.visible = false; continue; }
      const w = T.w * (u < 0.15 ? u / 0.15 : 1 - (u - 0.15) / 0.85) ;
      T.outer.scale.set(w, 60, w); T.core.scale.set(w * 0.4, 60, w * 0.4);
    }
    for (const L of this.lights) {
      L.t += dt; const u = Math.min(1, L.t / L.dur);
      L.l.intensity = L.i * (1 - u) * (1 - u);
    }
    for (const N of this.nums) {
      if (!N.active) continue;
      N.t += dt;
      if (N.t > 0.9) { N.active = false; N.s.visible = false; continue; }
      N.s.position.y += N.vy * dt; N.vy *= 0.95;
      N.mat.opacity = Math.min(1, (0.9 - N.t) * 4);
      const pop = N.t < 0.12 ? 1 + (0.12 - N.t) * 4 : 1;
      N.s.scale.set((N.crit ? 2.6 : 1.9) * pop, (N.crit ? 1.04 : 0.76) * pop, 1);
    }
    // projectile visual animation
    const time = this.time;
    for (const g of this.activeVis) {
      const parts = g.userData.parts as Part[];
      const ph = g.userData.ph as number;
      for (const p of parts) {
        const o = p.o;
        if (p.rx) o.rotation.x += p.rx * dt;
        if (p.ry) o.rotation.y += p.ry * dt;
        if (p.rz) o.rotation.z += p.rz * dt;
        if (p.pulse) o.scale.copy(p.bs).multiplyScalar(1 + p.pulse * Math.sin(time * (p.ps ?? 10) + (p.ph ?? 0) + ph));
        if (p.flick) o.scale.copy(p.bs).multiplyScalar(1 + (Math.random() - 0.5) * p.flick);
        if (p.arc) {
          p.arcT = (p.arcT ?? 0) - dt;
          if (p.arcT <= 0) {
            p.arcT = 0.05 + Math.random() * 0.05;
            const att = ((o as THREE.Line).geometry.attributes.position as THREE.BufferAttribute);
            let x = 0, y = 0, z = 0;
            const tx = rs(), ty = rs(), tz = rs(); const tl = Math.hypot(tx, ty, tz) || 1;
            for (let i = 0; i < att.count; i++) {
              const u = i / (att.count - 1);
              att.setXYZ(i, x, y, z);
              x = (tx / tl) * u * p.arc * 1.3 + rs() * 0.12; y = (ty / tl) * u * p.arc * 1.3 + rs() * 0.12; z = (tz / tl) * u * p.arc * 1.3 + rs() * 0.12;
            }
            att.needsUpdate = true;
          }
        }
      }
    }
  }
}
