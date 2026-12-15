import * as THREE from 'three';

const addMat = (color = '#ffffff', op = 1) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });

const CAP = 2200;
class Particles {
  mesh: THREE.InstancedMesh;
  px = new Float32Array(CAP * 3); vx = new Float32Array(CAP * 3); life = new Float32Array(CAP); max = new Float32Array(CAP); size = new Float32Array(CAP);
  col = new Float32Array(CAP * 3); grav = new Float32Array(CAP); drag = new Float32Array(CAP); grow = new Float32Array(CAP);
  head = 0; alive = 0; active: number[] = []; scale = 1;
  constructor() {
    const g = new THREE.IcosahedronGeometry(1, 0);
    this.mesh = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }), CAP);
    this.mesh.frustumCulled = false; this.mesh.count = CAP;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(CAP * 3), 3);
    this.mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
    const m = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < CAP; i++) this.mesh.setMatrixAt(i, m);
  }
}
const P = new Particles();
const _c = new THREE.Color(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _v = new THREE.Vector3(), _s = new THREE.Vector3();

function emit(x: number, y: number, z: number, vx: number, vy: number, vz: number, color: string | number, size: number, life: number, grav = 0, drag = 0.92, grow = 0) {
  if (P.scale < 1 && Math.random() > P.scale) return;
  const i = P.head; P.head = (P.head + 1) % CAP;
  if (P.life[i] <= 0) P.active.push(i);
  P.px[i * 3] = x; P.px[i * 3 + 1] = y; P.px[i * 3 + 2] = z; P.vx[i * 3] = vx; P.vx[i * 3 + 1] = vy; P.vx[i * 3 + 2] = vz;
  P.life[i] = life; P.max[i] = life; P.size[i] = size; P.grav[i] = grav; P.drag[i] = drag; P.grow[i] = grow;
  _c.set(color); P.col[i * 3] = _c.r; P.col[i * 3 + 1] = _c.g; P.col[i * 3 + 2] = _c.b;
}

interface Timed { mesh: THREE.Mesh; t: number; dur: number; a: number; b: number; kind: string; busy: boolean; vx?: number; vy?: number; vz?: number }
function pool(n: number, geo: THREE.BufferGeometry): Timed[] {
  const out: Timed[] = [];
  for (let i = 0; i < n; i++) { const mesh = new THREE.Mesh(geo, addMat()); mesh.visible = false; mesh.frustumCulled = false; out.push({ mesh, t: 0, dur: 1, a: 1, b: 1, kind: '', busy: false }); }
  return out;
}
const ringGeo = new THREE.RingGeometry(0.82, 1, 40).rotateX(-Math.PI / 2);
const pillarGeo = new THREE.CylinderGeometry(1, 1, 1, 18, 1, true).translate(0, 0.5, 0);
const sphGeo = new THREE.SphereGeometry(1, 16, 12);
const arcGeo = new THREE.RingGeometry(0.55, 1, 28, 1, -1.1, 2.2).rotateX(-Math.PI / 2);
const rings = pool(26, ringGeo), pillars = pool(18, pillarGeo), flashes = pool(14, sphGeo), arcs = pool(10, arcGeo);
const all = [rings, pillars, flashes, arcs];
const take = (p: Timed[]) => p.find((x) => !x.busy) ?? null;

export const fx = {
  root: new THREE.Group(),
  init() {
    this.root.clear(); this.root.add(P.mesh);
    for (const p of all) for (const t of p) this.root.add(t.mesh);
  },
  setScale(s: number) { P.scale = s; },
  emit,
  burst(p: THREE.Vector3 | { x: number; y: number; z: number }, color: string | number, n: number, speed: number, size = 0.3, life = 0.6, grav = 0, up = 0) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, e = Math.random() * 2 - 1, r = Math.sqrt(1 - e * e);
      const sp = speed * (0.4 + Math.random() * 0.8);
      emit(p.x, p.y, p.z, Math.cos(a) * r * sp, e * sp + up, Math.sin(a) * r * sp, color, size * (0.6 + Math.random() * 0.8), life * (0.6 + Math.random() * 0.6), grav, 0.9);
    }
  },
  cone(p: THREE.Vector3, dir: THREE.Vector3, color: string | number, n: number, speed: number, spread: number, size: number, life: number, grav = 0) {
    for (let i = 0; i < n; i++) {
      const sp = speed * (0.6 + Math.random() * 0.6);
      emit(p.x, p.y, p.z, (dir.x + (Math.random() - 0.5) * spread) * sp, (dir.y + (Math.random() - 0.5) * spread) * sp, (dir.z + (Math.random() - 0.5) * spread) * sp, color, size * (0.6 + Math.random() * 0.8), life * (0.7 + Math.random() * 0.5), grav, 0.94, 0.4);
    }
  },
  ring(x: number, y: number, z: number, color: string, maxR: number, dur = 0.6, tiltX = 0) {
    const t = take(rings); if (!t) return; t.busy = true; t.t = 0; t.dur = dur; t.a = maxR; t.b = 1;
    t.mesh.position.set(x, y, z); t.mesh.rotation.set(tiltX, 0, 0); (t.mesh.material as THREE.MeshBasicMaterial).color.set(color); t.mesh.visible = true; t.kind = 'ring';
  },
  pillar(x: number, y: number, z: number, color: string, r: number, h: number, dur = 0.6) {
    const t = take(pillars); if (!t) return; t.busy = true; t.t = 0; t.dur = dur; t.a = r; t.b = h;
    t.mesh.position.set(x, y, z); (t.mesh.material as THREE.MeshBasicMaterial).color.set(color); t.mesh.visible = true; t.kind = 'pillar';
  },
  flash(x: number, y: number, z: number, color: string, r: number, dur = 0.4) {
    const t = take(flashes); if (!t) return; t.busy = true; t.t = 0; t.dur = dur; t.a = r; t.b = 1;
    t.mesh.position.set(x, y, z); (t.mesh.material as THREE.MeshBasicMaterial).color.set(color); t.mesh.visible = true; t.kind = 'flash';
  },
  arc(x: number, y: number, z: number, yaw: number, color: string, r: number, dur = 0.25, tilt = 0) {
    const t = take(arcs); if (!t) return; t.busy = true; t.t = 0; t.dur = dur; t.a = r; t.b = 1;
    t.mesh.position.set(x, y, z); t.mesh.rotation.set(tilt, yaw - Math.PI / 2, 0, 'YXZ'); (t.mesh.material as THREE.MeshBasicMaterial).color.set(color); t.mesh.visible = true; t.kind = 'arc';
  },
  update(dt: number) {
    let any = false;
    for (let a = P.active.length - 1; a >= 0; a--) {
      const i = P.active[a];
      P.life[i] -= dt;
      if (P.life[i] <= 0) { _m.makeScale(0, 0, 0); P.mesh.setMatrixAt(i, _m); P.active[a] = P.active[P.active.length - 1]; P.active.pop(); any = true; continue; }
      const k = i * 3, d = Math.pow(P.drag[i], dt * 60);
      P.vx[k] *= d; P.vx[k + 1] = P.vx[k + 1] * d - P.grav[i] * dt; P.vx[k + 2] *= d;
      P.px[k] += P.vx[k] * dt; P.px[k + 1] += P.vx[k + 1] * dt; P.px[k + 2] += P.vx[k + 2] * dt;
      const t = P.life[i] / P.max[i];
      const sc = P.size[i] * (t < 0.5 ? t * 2 : 1) * (1 + P.grow[i] * (1 - t));
      _v.set(P.px[k], P.px[k + 1], P.px[k + 2]); _s.set(sc, sc, sc);
      _m.compose(_v, _q.identity(), _s); P.mesh.setMatrixAt(i, _m);
      P.mesh.setColorAt(i, _c.setRGB(P.col[k] * (0.4 + t * 0.6), P.col[k + 1] * (0.4 + t * 0.6), P.col[k + 2] * (0.4 + t * 0.6)));
      any = true;
    }
    P.alive = P.active.length;
    if (any) { P.mesh.instanceMatrix.needsUpdate = true; if (P.mesh.instanceColor) P.mesh.instanceColor.needsUpdate = true; }
    for (const p of all) for (const t of p) {
      if (!t.busy) continue;
      t.t += dt;
      const k = t.t / t.dur;
      if (k >= 1) { t.busy = false; t.mesh.visible = false; continue; }
      const mt = t.mesh.material as THREE.MeshBasicMaterial;
      if (t.kind === 'ring') { const s = t.a * (0.15 + 0.85 * Math.sqrt(k)); t.mesh.scale.set(s, 1, s); mt.opacity = (1 - k) * 0.9; }
      else if (t.kind === 'pillar') { const g = Math.min(1, k * 4); t.mesh.scale.set(t.a * (1 - k * 0.4), t.b * g, t.a * (1 - k * 0.4)); mt.opacity = (1 - k) * 0.8; }
      else if (t.kind === 'flash') { const s = t.a * (0.3 + 0.7 * Math.sqrt(k)); t.mesh.scale.setScalar(s); mt.opacity = (1 - k) * 0.7; }
      else { const s = t.a * (0.8 + 0.4 * k); t.mesh.scale.set(s, 1, s); mt.opacity = (1 - k) * 0.95; }
    }
  },
  clear() {
    _m.makeScale(0, 0, 0);
    for (const i of P.active) P.mesh.setMatrixAt(i, _m);
    P.mesh.instanceMatrix.needsUpdate = true;
    P.life.fill(0); P.alive = 0; P.active.length = 0; P.head = 0;
    for (const p of all) for (const t of p) { t.busy = false; t.mesh.visible = false; }
  },
};
