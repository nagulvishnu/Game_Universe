import * as THREE from "three";
import { height } from "./world/terrain";

const MAX = 2600;

const particleVert = /* glsl */ `
attribute float size;
attribute vec4 tint;
varying vec4 vTint;
uniform float scale;
void main() {
  vTint = tint;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = min(size * scale / -mv.z, 220.0);
  gl_Position = projectionMatrix * mv;
}`;
const particleFrag = /* glsl */ `
varying vec4 vTint;
void main() {
  vec2 c = gl_PointCoord - 0.5;
  float d = length(c) * 2.0;
  if (d > 1.0) discard;
  float core = smoothstep(0.55, 0.0, d);
  gl_FragColor = vec4(vTint.rgb + core * 0.6, vTint.a * (1.0 - d * d));
}`;

interface P { x: number; y: number; z: number; vx: number; vy: number; vz: number; life: number; max: number; size: number; g: number; drag: number; r: number; gr: number; b: number }
interface Ring { mesh: THREE.Mesh; t: number; dur: number; from: number; to: number }
interface Bolt { line: THREE.Mesh; t: number; dur: number }

export class VFX {
  group = new THREE.Group();
  private parts: P[] = [];
  private cursor = 0;
  private points: THREE.Points;
  private pos = new Float32Array(MAX * 3);
  private tint = new Float32Array(MAX * 4);
  private size = new Float32Array(MAX);
  private rings: Ring[] = [];
  private bolts: Bolt[] = [];
  private ringGeo = new THREE.RingGeometry(0.82, 1, 48);
  private boltGeo = new THREE.CylinderGeometry(1, 1, 1, 5, 1, true);
  private trail: THREE.Mesh;
  private trailPos = new Float32Array(20 * 2 * 3);
  private trailAlpha = new Float32Array(20 * 2);
  private trailPts: [THREE.Vector3, THREE.Vector3, number][] = [];
  private trailColor = new THREE.Color();
  shake = 0;
  density = 1;

  constructor() {
    for (let i = 0; i < MAX; i++) this.parts.push({ x: 0, y: -999, z: 0, vx: 0, vy: 0, vz: 0, life: 0, max: 1, size: 0, g: 0, drag: 0, r: 1, gr: 1, b: 1 });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute("tint", new THREE.BufferAttribute(this.tint, 4).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute("size", new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    this.points = new THREE.Points(geo, new THREE.ShaderMaterial({ vertexShader: particleVert, fragmentShader: particleFrag, uniforms: { scale: { value: 500 } }, transparent: true, depthWrite: false }));
    this.points.frustumCulled = false;
    this.group.add(this.points);

    const tg = new THREE.BufferGeometry();
    tg.setAttribute("position", new THREE.BufferAttribute(this.trailPos, 3).setUsage(THREE.DynamicDrawUsage));
    tg.setAttribute("alpha", new THREE.BufferAttribute(this.trailAlpha, 1).setUsage(THREE.DynamicDrawUsage));
    const idx: number[] = [];
    for (let i = 0; i < 19; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    tg.setIndex(idx);
    this.trail = new THREE.Mesh(tg, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      uniforms: { color: { value: this.trailColor } },
      vertexShader: "attribute float alpha; varying float vA; void main(){ vA=alpha; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);} ",
      fragmentShader: "uniform vec3 color; varying float vA; void main(){ gl_FragColor=vec4(color, vA*0.75);} ",
    }));
    this.trail.frustumCulled = false;
    this.group.add(this.trail);
  }

  setPixelScale(s: number) {
    (this.points.material as THREE.ShaderMaterial).uniforms.scale.value = s;
  }

  emit(x: number, y: number, z: number, vx: number, vy: number, vz: number, color: number, life: number, size: number, g = 0, drag = 1) {
    const p = this.parts[this.cursor];
    this.cursor = (this.cursor + 1) % MAX;
    p.x = x; p.y = y; p.z = z; p.vx = vx; p.vy = vy; p.vz = vz; p.life = p.max = life; p.size = size; p.g = g; p.drag = drag;
    p.r = ((color >> 16) & 255) / 255; p.gr = ((color >> 8) & 255) / 255; p.b = (color & 255) / 255;
  }

  burst(at: THREE.Vector3, color: number, count: number, speed: number, size = 0.3, life = 0.6, g = 6) {
    const n = Math.ceil(count * this.density);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.283, u = Math.random() * 2 - 1, s = speed * (0.35 + Math.random() * 0.65), q = Math.sqrt(1 - u * u);
      this.emit(at.x, at.y, at.z, Math.cos(a) * q * s, Math.abs(u) * s * 0.9, Math.sin(a) * q * s, color, life * (0.6 + Math.random() * 0.6), size * (0.6 + Math.random() * 0.8), g, 2);
    }
  }

  /** Dust/flame kicked up in a circle on the ground. */
  ground(x: number, z: number, radius: number, color: number, count: number, up = 4) {
    const n = Math.ceil(count * this.density);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.283, r = Math.sqrt(Math.random()) * radius;
      const px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r;
      this.emit(px, height(px, pz) + 0.2, pz, Math.cos(a) * 2, up * Math.random(), Math.sin(a) * 2, color, 0.4 + Math.random() * 0.6, 0.35 + Math.random() * 0.5, 5, 1.5);
    }
  }

  shockwave(at: THREE.Vector3, color: number, to: number, dur = 0.45, from = 0.3) {
    let r = this.rings.find((x) => x.t >= x.dur);
    if (!r) {
      if (this.rings.length > 24) r = this.rings[0];
      else {
        const mesh = new THREE.Mesh(this.ringGeo, new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
        mesh.rotation.x = -Math.PI / 2;
        this.group.add(mesh);
        r = { mesh, t: 0, dur: 0, from: 0, to: 0 };
        this.rings.push(r);
      }
    }
    r.t = 0; r.dur = dur; r.from = from; r.to = to;
    r.mesh.position.copy(at);
    (r.mesh.material as THREE.MeshBasicMaterial).color.setHex(color);
    r.mesh.visible = true;
  }

  /** Jagged lightning / light beam segment between two points. */
  bolt(a: THREE.Vector3, b: THREE.Vector3, color: number, thick = 0.08, dur = 0.22, jitter = 0.5) {
    const segs = jitter > 0 ? 6 : 1;
    let prev = a.clone();
    const up = new THREE.Vector3(0, 1, 0);
    for (let i = 1; i <= segs; i++) {
      const next = a.clone().lerp(b, i / segs);
      if (i < segs) next.add(new THREE.Vector3((Math.random() - 0.5) * jitter * 2, (Math.random() - 0.5) * jitter * 2, (Math.random() - 0.5) * jitter * 2));
      const m = new THREE.Mesh(this.boltGeo, new THREE.MeshBasicMaterial({ color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
      const d = next.clone().sub(prev);
      m.position.copy(prev).addScaledVector(d, 0.5);
      m.scale.set(thick, d.length(), thick);
      m.quaternion.setFromUnitVectors(up, d.normalize());
      this.group.add(m);
      this.bolts.push({ line: m, t: 0, dur });
      prev = next;
    }
  }

  pushTrail(base: THREE.Vector3, tip: THREE.Vector3, color: number) {
    this.trailColor.setHex(color);
    this.trailPts.unshift([base.clone(), tip.clone(), 1]);
    if (this.trailPts.length > 20) this.trailPts.pop();
  }

  update(dt: number) {
    this.shake = Math.max(0, this.shake - dt * 2.8);
    for (let i = 0; i < MAX; i++) {
      const p = this.parts[i];
      if (p.life <= 0) {
        this.size[i] = 0;
        continue;
      }
      p.life -= dt;
      const d = Math.max(0, 1 - p.drag * dt);
      p.vx *= d; p.vz *= d; p.vy = p.vy * d - p.g * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      const f = Math.max(0, p.life / p.max);
      this.pos[i * 3] = p.x; this.pos[i * 3 + 1] = p.y; this.pos[i * 3 + 2] = p.z;
      this.tint[i * 4] = p.r; this.tint[i * 4 + 1] = p.gr; this.tint[i * 4 + 2] = p.b; this.tint[i * 4 + 3] = Math.min(1, f * 1.6);
      this.size[i] = p.size * (0.4 + f * 0.6);
    }
    const g = this.points.geometry;
    g.attributes.position.needsUpdate = g.attributes.tint.needsUpdate = g.attributes.size.needsUpdate = true;
    for (const r of this.rings) {
      if (r.t >= r.dur) continue;
      r.t += dt;
      const f = Math.min(1, r.t / r.dur);
      r.mesh.scale.setScalar(r.from + (r.to - r.from) * (1 - Math.pow(1 - f, 2)));
      (r.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - f) * 0.7;
      if (f >= 1) r.mesh.visible = false;
    }
    for (let i = this.bolts.length - 1; i >= 0; i--) {
      const b = this.bolts[i];
      b.t += dt;
      (b.line.material as THREE.MeshBasicMaterial).opacity = 1 - b.t / b.dur;
      if (b.t >= b.dur) {
        this.group.remove(b.line);
        (b.line.material as THREE.Material).dispose();
        this.bolts.splice(i, 1);
      }
    }
    for (const t of this.trailPts) t[2] -= dt * 6;
    while (this.trailPts.length && this.trailPts[this.trailPts.length - 1][2] <= 0) this.trailPts.pop();
    for (let i = 0; i < 20; i++) {
      const t = this.trailPts[Math.min(i, this.trailPts.length - 1)];
      if (t) {
        t[0].toArray(this.trailPos, i * 6);
        t[1].toArray(this.trailPos, i * 6 + 3);
      }
      const a = t && i < this.trailPts.length ? Math.max(0, t[2]) : 0;
      this.trailAlpha[i * 2] = a * 0.2;
      this.trailAlpha[i * 2 + 1] = a;
    }
    this.trail.geometry.attributes.position.needsUpdate = this.trail.geometry.attributes.alpha.needsUpdate = true;
  }

  dispose() {
    this.group.traverse((o) => {
      const m = o as THREE.Mesh;
      m.geometry?.dispose();
      if (m.material) (m.material as THREE.Material).dispose();
    });
    this.group.clear();
  }
}

export type Shape =
  | { kind: "circle"; x: number; z: number; r: number }
  | { kind: "ring"; x: number; z: number; r0: number; r1: number }
  | { kind: "cone"; x: number; z: number; r: number; dir: number; half: number }
  | { kind: "line"; x: number; z: number; dir: number; len: number; w: number };

export function inShape(s: Shape, x: number, z: number, pad = 0.35): boolean {
  const dx = x - s.x, dz = z - s.z, d = Math.hypot(dx, dz);
  if (s.kind === "circle") return d < s.r + pad;
  if (s.kind === "ring") return d > s.r0 - pad && d < s.r1 + pad;
  if (s.kind === "cone") {
    if (d > s.r + pad) return false;
    let a = Math.atan2(dx, dz) - s.dir;
    a = Math.atan2(Math.sin(a), Math.cos(a));
    return Math.abs(a) < s.half || d < 1.2;
  }
  const fx = Math.sin(s.dir), fz = Math.cos(s.dir);
  const along = dx * fx + dz * fz, side = Math.abs(dx * fz - dz * fx);
  return along > -pad && along < s.len + pad && side < s.w / 2 + pad;
}

/** Ground-hugging warning decal. `fill` grows from 0..1 to show when the blow lands. */
export class Telegraph {
  group = new THREE.Group();
  private fill: THREE.Mesh;
  private edge: THREE.Mesh;

  private total: number;

  constructor(public shape: Shape, color: number) {
    const full = this.geometry();
    this.total = full.index!.count;
    // the fill shares vertex buffers with the outline and simply reveals more rows over time
    const partial = new THREE.BufferGeometry();
    partial.setAttribute("position", full.attributes.position);
    partial.setIndex(full.index);
    const make = (g: THREE.BufferGeometry, opacity: number) => {
      const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4 }));
      m.frustumCulled = false;
      m.renderOrder = 2;
      return m;
    };
    this.edge = make(full, 0.22);
    this.fill = make(partial, 0.42);
    this.group.add(this.edge, this.fill);
    this.progress(0);
  }

  private geometry() {
    const s = this.shape;
    const rows = 12, cols = 32;
    const pos = new Float32Array((rows + 1) * (cols + 1) * 3);
    const idx: number[] = [];
    for (let i = 0; i <= rows; i++) {
      for (let j = 0; j <= cols; j++) {
        const u = i / rows, v = j / cols;
        let x = s.x, z = s.z;
        if (s.kind === "line") {
          const along = u * s.len, side = (v - 0.5) * s.w;
          x += Math.sin(s.dir) * along + Math.cos(s.dir) * side;
          z += Math.cos(s.dir) * along - Math.sin(s.dir) * side;
        } else {
          const r = s.kind === "ring" ? s.r0 + (s.r1 - s.r0) * u : u * s.r;
          const a = s.kind === "cone" ? s.dir + (v - 0.5) * 2 * s.half : v * Math.PI * 2;
          x += Math.sin(a) * r;
          z += Math.cos(a) * r;
        }
        pos.set([x, height(x, z) + 0.2, z], (i * (cols + 1) + j) * 3);
        if (i < rows && j < cols) {
          const a = i * (cols + 1) + j, b = a + cols + 1;
          idx.push(a, b, a + 1, a + 1, b, b + 1);
        }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setIndex(idx);
    return g;
  }

  progress(f: number) {
    const rows = Math.max(1, Math.round(Math.max(0, Math.min(1, f)) * 12));
    this.fill.geometry.setDrawRange(0, (this.total / 12) * rows);
    (this.fill.material as THREE.MeshBasicMaterial).opacity = 0.3 + f * 0.3;
  }

  dispose() {
    this.group.removeFromParent();
    for (const m of [this.fill, this.edge]) {
      m.geometry.dispose();
      (m.material as THREE.Material).dispose();
    }
  }
}
