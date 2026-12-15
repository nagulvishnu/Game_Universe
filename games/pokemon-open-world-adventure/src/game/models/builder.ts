import * as THREE from 'three';

const grad = (() => {
  const t = new THREE.DataTexture(new Uint8Array([70, 150, 215, 255]), 4, 1, THREE.RedFormat);
  t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; return t;
})();
const matCache = new Map<string, THREE.MeshToonMaterial>();
export function mat(color: string, o: { emissive?: string; ei?: number; side?: THREE.Side; opacity?: number } = {}) {
  const key = `${color}|${o.emissive ?? ''}|${o.ei ?? 0}|${o.side ?? 0}|${o.opacity ?? 1}`;
  let m = matCache.get(key);
  if (!m) {
    m = new THREE.MeshToonMaterial({ color, gradientMap: grad, side: o.side ?? THREE.FrontSide });
    if (o.emissive) { m.emissive = new THREE.Color(o.emissive); m.emissiveIntensity = o.ei ?? 1; }
    if (o.opacity !== undefined && o.opacity < 1) { m.transparent = true; m.opacity = o.opacity; }
    if (matCache.size > 512) { const k0 = matCache.keys().next().value; if (k0) { const old = matCache.get(k0); old?.dispose(); matCache.delete(k0); } }
    matCache.set(key, m);
  }
  return m;
}
const glowCache = new Map<string, THREE.MeshBasicMaterial>();
export function glow(color: string, opacity = 1) {
  const k = color + opacity;
  let m = glowCache.get(k);
  if (!m) {
    m = new THREE.MeshBasicMaterial({ color, transparent: opacity < 1, opacity, depthWrite: opacity >= 1 });
    if (glowCache.size > 256) { const k0 = glowCache.keys().next().value; if (k0) { const old = glowCache.get(k0); old?.dispose(); glowCache.delete(k0); } }
    glowCache.set(k, m);
  }
  return m;
}

export const G = {
  sphere: new THREE.SphereGeometry(1, 14, 10),
  cone: new THREE.ConeGeometry(1, 2, 10),
  cyl: new THREE.CylinderGeometry(1, 1, 2, 10),
  box: new THREE.BoxGeometry(2, 2, 2),
  torus: new THREE.TorusGeometry(1, 0.2, 8, 20),
  tetra: new THREE.TetrahedronGeometry(1),
};
export type Shape = keyof typeof G;
type V3 = [number, number, number];

export class Rig {
  root = new THREE.Group();
  joints: Record<string, THREE.Group> = {};
  h = 1;
  flat = false;
  constructor() { this.root.name = 'root'; this.joints.root = this.root; }
  j(name: string, parent: THREE.Object3D | string, x = 0, y = 0, z = 0, rot?: V3): THREE.Group {
    const g = new THREE.Group();
    g.name = name; g.position.set(x, y, z);
    if (rot) g.rotation.set(rot[0], rot[1], rot[2]);
    (typeof parent === 'string' ? this.joints[parent] : parent).add(g);
    this.joints[name] = g;
    return g;
  }
  m(parent: THREE.Object3D | string, shape: Shape, color: string, p: V3 = [0, 0, 0], s: V3 = [1, 1, 1], r?: V3, mt?: THREE.Material): THREE.Mesh {
    const mesh = new THREE.Mesh(G[shape], mt ?? mat(color));
    mesh.position.set(p[0], p[1], p[2]); mesh.scale.set(s[0], s[1], s[2]);
    if (r) mesh.rotation.set(r[0], r[1], r[2]);
    (typeof parent === 'string' ? this.joints[parent] : parent).add(mesh);
    return mesh;
  }
  /** a limb cylinder from a to b */
  limb(parent: THREE.Object3D | string, color: string, a: V3, b: V3, r0: number, r1 = r0) {
    const va = new THREE.Vector3(...a), vb = new THREE.Vector3(...b);
    const len = va.distanceTo(vb);
    const mesh = new THREE.Mesh(r1 === r0 ? G.cyl : new THREE.CylinderGeometry(r1, r0, 2, 8), mat(color));
    mesh.scale.set(r0, len / 2, r0);
    if (r1 !== r0) mesh.scale.set(1, len / 2, 1);
    mesh.position.copy(va.clone().add(vb).multiplyScalar(0.5));
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), vb.clone().sub(va).normalize());
    (typeof parent === 'string' ? this.joints[parent] : parent).add(mesh);
    return mesh;
  }
  eye(parent: THREE.Object3D | string, x: number, y: number, z: number, r: number, iris = '#101018', white = '#ffffff') {
    const name = x < 0 ? 'eyeL' : 'eyeR';
    const anchor = this.j(name, parent, x, y, z);
    this.m(anchor, 'sphere', white, [0, 0, 0], [r, r * 1.1, r * 0.8]);
    this.m(anchor, 'sphere', iris, [x * 0.02, 0, r * 0.55], [r * 0.6, r * 0.75, r * 0.4]);
    this.m(anchor, 'sphere', '#ffffff', [-r * 0.19, r * 0.28, r * 0.9], [r * 0.17, r * 0.2, r * 0.12]);
  }

  fire(parent: THREE.Object3D | string, name: string, x: number, y: number, z: number, s: number, c1: string, c2: string) {
    const j = this.j(name, parent, x, y, z);
    this.m(j, 'cone', c1, [0, s * 0.9, 0], [s * 0.55, s * 1.0, s * 0.55], undefined, glow(c1));
    this.m(j, 'cone', c2, [0, s * 0.6, 0], [s * 0.3, s * 0.7, s * 0.3], undefined, glow(c2));
    this.m(j, 'cone', c1, [s * 0.3, s * 0.5, 0], [s * 0.25, s * 0.6, s * 0.25], [0, 0, -0.5], glow(c1));
    this.m(j, 'cone', c1, [-s * 0.3, s * 0.45, 0], [s * 0.22, s * 0.5, s * 0.22], [0, 0, 0.5], glow(c1));
    return j;
  }
}

export function wingGeo(span: number, chord: number, sign: 1 | -1, scallop = true) {
  const s = new THREE.Shape();
  const p: [number, number][] = scallop
    ? [[0, 0], [span * 0.5, -chord * 0.12], [span, -chord * 0.05], [span * 0.82, chord * 0.85], [span * 0.62, chord * 0.5], [span * 0.45, chord], [span * 0.25, chord * 0.55], [0, chord * 0.45]]
    : [[0, 0], [span, 0], [span * 0.8, chord], [0, chord * 0.7]];
  p.forEach(([x, y], i) => (i ? s.lineTo(x * sign, y) : s.moveTo(x * sign, y)));
  const g = new THREE.ShapeGeometry(s);
  g.rotateX(-Math.PI / 2);
  return g;
}
export function starGeo(r: number, thick: number, pts = 4) {
  const s = new THREE.Shape();
  for (let i = 0; i < pts * 2; i++) {
    const a = (i / (pts * 2)) * Math.PI * 2, rr = i % 2 ? r * 0.28 : r;
    const x = Math.cos(a) * rr, y = Math.sin(a) * rr;
    i ? s.lineTo(x, y) : s.moveTo(x, y);
  }
  const g = new THREE.ExtrudeGeometry(s, { depth: thick, bevelEnabled: false });
  g.translate(0, 0, -thick / 2);
  return g;
}

// ---------------------------------------------------------------- animation clips
type Frame = { r?: Record<string, V3>; p?: Record<string, V3>; s?: Record<string, V3> };
export interface Style { locomotion?: 'lizard' | 'chick' | 'gecko' | 'frog' | 'strider'; amp?: number; speed?: number; bounce?: number; wing?: number; tail?: number; lean?: number }

export function makeClips(rig: Rig, st: Style = {}): THREE.AnimationClip[] {
  const J = rig.joints;
  const has = (n: string) => !!J[n];
  const amp = st.amp ?? 1, bounce = st.bounce ?? 1, wing = st.wing ?? 1, tail = st.tail ?? 1, H = rig.h / (rig.root.scale.y || 1), lean = st.lean ?? 0;
  const quad = has('legFL'), biped = has('legL') && !quad;
  const segs = Object.keys(J).filter((n) => /^seg\d/.test(n)), tents = Object.keys(J).filter((n) => /^tent\d/.test(n));
  const tails = Object.keys(J).filter((n) => /^tail\d?$/.test(n));
  const set = (f: Frame, k: 'r' | 'p' | 's', n: string, v: V3) => { if (has(n)) { (f[k] ??= {})[n] = v; } };
  const add = (f: Frame, n: string, v: V3) => { if (!has(n)) return; const o = (f.r ??= {}); const c = o[n] ?? [0, 0, 0]; o[n] = [c[0] + v[0], c[1] + v[1], c[2] + v[2]]; };
  const waveAll = (f: Frame, th: number, a: number, lag: number) => {
    segs.forEach((n, i) => add(f, n, [0, Math.sin(th - i * lag) * a, 0]));
    tents.forEach((n, i) => add(f, n, [Math.sin(th - i * 0.9) * a, 0, Math.cos(th - i * 0.9) * a]));
    tails.forEach((n, i) => add(f, n, [0, Math.sin(th - i * lag) * a * tail, 0]));
  };
  const gait = (th: number, k: number, spd: number): Frame => {
    const f: Frame = {};
    const sw = Math.sin(th) * 0.75 * k * amp;
    if (quad) {
      add(f, 'legFL', [sw, 0, 0]); add(f, 'legBR', [sw, 0, 0]); add(f, 'legFR', [-sw, 0, 0]); add(f, 'legBL', [-sw, 0, 0]);
      add(f, 'body', [Math.sin(th * 2) * 0.04 * k, 0, 0]); add(f, 'head', [Math.sin(th * 2 + 1) * 0.06, 0, 0]);
    } else if (biped) {
      add(f, 'legL', [sw, 0, 0]); add(f, 'legR', [-sw, 0, 0]);
      add(f, 'armL', [-sw * 0.8 - lean * 0.5, 0, 0]); add(f, 'armR', [sw * 0.8 - lean * 0.5, 0, 0]);
      add(f, 'body', [0.08 * k + lean * 0.2, Math.sin(th) * 0.12 * k, 0]);
    }
    if (has('wingL')) { add(f, 'wingL', [0, -1.15, -0.25 + Math.sin(th * 2) * 0.05]); add(f, 'wingR', [0, 1.15, 0.25 - Math.sin(th * 2) * 0.05]); }
    add(f, 'earL', [0, 0, Math.sin(th * 2) * 0.1]); add(f, 'earR', [0, 0, -Math.sin(th * 2) * 0.1]);
    set(f, 'p', 'body', [0, Math.abs(Math.sin(th)) * 0.06 * H * k * bounce * (spd > 1 ? 1.2 : 1), 0]);
    if (st.locomotion === 'chick') {
      set(f, 'r', 'legL', [sw * 0.65, 0, 0]); set(f, 'r', 'legR', [-sw * 0.65, 0, 0]);
      set(f, 'r', 'armL', [-0.12, 0, -0.22 - Math.sin(th * 2) * 0.15 * k]);
      set(f, 'r', 'armR', [-0.12, 0, 0.22 + Math.sin(th * 2) * 0.15 * k]);
      add(f, 'head', [-Math.sin(th * 2) * 0.045 * k, 0, -Math.sin(th) * 0.035]);
    } else if (st.locomotion === 'frog') {
      const hop = Math.max(0, Math.sin(th));
      set(f, 'r', 'legL', [-0.45 + Math.cos(th) * 0.5 * k, 0, -0.12]);
      set(f, 'r', 'legR', [-0.45 + Math.cos(th) * 0.5 * k, 0, 0.12]);
      set(f, 'r', 'kneeL', [0.55 + Math.sin(th) * 0.3, 0, 0]);
      set(f, 'r', 'kneeR', [0.55 + Math.sin(th) * 0.3, 0, 0]);
      set(f, 'r', 'armL', [-0.35 + Math.cos(th) * 0.4, 0, -0.14]);
      set(f, 'r', 'armR', [-0.35 + Math.cos(th) * 0.4, 0, 0.14]);
      set(f, 'p', 'body', [0, hop * 0.1 * H * k - 0.025 * H, 0]);
      add(f, 'head', [-0.1 * hop, 0, 0]);
    } else if (st.locomotion === 'gecko') {
      set(f, 'r', 'armL', [0.4 * k - sw * 0.35, 0, -0.08]);
      set(f, 'r', 'armR', [0.4 * k + sw * 0.35, 0, 0.08]);
      add(f, 'head', [-0.12 * k, 0, 0]);
    }
    if (st.locomotion && st.locomotion !== 'frog') {
      add(f, 'kneeL', [Math.max(0, -Math.cos(th)) * 0.55 * k, 0, 0]);
      add(f, 'kneeR', [Math.max(0, Math.cos(th)) * 0.55 * k, 0, 0]);
      add(f, 'elbowL', [-0.16 - Math.max(0, -Math.sin(th)) * 0.3, 0, 0]);
      add(f, 'elbowR', [-0.16 - Math.max(0, Math.sin(th)) * 0.3, 0, 0]);
    }
    waveAll(f, th * 2, 0.22 * k, 0.5);
    if (rig.flat) { add(f, 'body', [0, Math.sin(th * 2) * 0.22 * k, 0]); if (!has('legL')) set(f, 's', 'body', [1 + Math.sin(th * 2) * 0.07, 1 - Math.sin(th * 2) * 0.07, 1 + Math.sin(th * 2) * 0.07]); }
    if (has('scarf')) add(f, 'scarf', [Math.sin(th * 2) * 0.2, Math.sin(th * 2 + 1) * 0.2, 0]);
    return f;
  };
  const defs: { name: string; dur: number; loop: boolean; fn: (t: number) => Frame }[] = [
    { name: 'idle', dur: 2.6, loop: true, fn: (t) => {
      const th = t * Math.PI * 2, f: Frame = {};
      set(f, 'p', 'body', [0, Math.sin(th) * 0.015 * H, 0]);
      add(f, 'head', [Math.sin(th) * 0.04, Math.sin(th * 0.5) * 0.2, 0]);
      add(f, 'armL', [0, 0, Math.sin(th) * 0.05]); add(f, 'armR', [0, 0, -Math.sin(th) * 0.05]);
      add(f, 'earL', [0, 0, Math.sin(th * 2) * 0.08]); add(f, 'earR', [0, 0, -Math.sin(th * 2) * 0.08]);
      if (has('wingL')) { add(f, 'wingL', [0, -1.15, -0.25 + Math.sin(th) * 0.04]); add(f, 'wingR', [0, 1.15, 0.25 - Math.sin(th) * 0.04]); }
      waveAll(f, th, 0.12, 0.6);
      if (has('legFL') === false && has('body') && !biped && !segs.length && !tents.length) set(f, 's', 'body', [1 + Math.sin(th * 2) * 0.03, 1 - Math.sin(th * 2) * 0.03, 1 + Math.sin(th * 2) * 0.03]);
      if (has('scarf')) add(f, 'scarf', [Math.sin(th) * 0.1, 0, 0]);
      if (has('legFL') === false && has('wingL') && !biped) { add(f, 'wingL', [0, 0, -Math.sin(th) * 0.3]); add(f, 'wingR', [0, 0, Math.sin(th) * 0.3]); }
      return f;
    } },
    { name: 'walk', dur: 0.9 / (st.speed ?? 1), loop: true, fn: (t) => gait(t * Math.PI * 2, 1, 1) },
    { name: 'run', dur: 0.5 / (st.speed ?? 1), loop: true, fn: (t) => gait(t * Math.PI * 2, 1.45, 2) },
    { name: 'attack', dur: 0.5, loop: false, fn: (t) => {
      const f: Frame = {}, k = Math.sin(t * Math.PI), th = t * Math.PI * 2;
      add(f, 'body', [0.35 * k, -0.5 * k, 0]); add(f, 'head', [-0.2 * k, 0, 0]);
      add(f, 'armR', [-2.3 * k, 0, 0.2 * k]); add(f, 'armL', [-0.6 * k, 0, 0]);
      if (quad) { add(f, 'body', [0.4 * k, 0, 0]); add(f, 'legFL', [-0.9 * k, 0, 0]); add(f, 'legFR', [-0.9 * k, 0, 0]); }
      if (has('wingL')) { add(f, 'wingL', [0, -1.15 + k, -0.9 * Math.sin(th)]); add(f, 'wingR', [0, 1.15 - k, 0.9 * Math.sin(th)]); }
      waveAll(f, th, 0.4, 0.4);
      return f;
    } },
    { name: 'cast', dur: 0.7, loop: false, fn: (t) => {
      const f: Frame = {}, k = Math.min(1, Math.sin(t * Math.PI) * 1.6);
      add(f, 'armL', [-1.5 * k, 0, 0.2 * k]); add(f, 'armR', [-1.5 * k, 0, -0.2 * k]); add(f, 'head', [-0.25 * k, 0, 0]); add(f, 'body', [-0.15 * k, 0, 0]);
      add(f, 'legFL', [-0.5 * k, 0, 0]); add(f, 'legFR', [-0.5 * k, 0, 0]);
      if (has('wingL')) { add(f, 'wingL', [0, -0.8 * k, -0.8 * k]); add(f, 'wingR', [0, 0.8 * k, 0.8 * k]); }
      return f;
    } },
    { name: 'hurt', dur: 0.4, loop: false, fn: (t) => { const f: Frame = {}, k = Math.sin(t * Math.PI); add(f, 'body', [-0.5 * k, 0, 0.2 * k]); add(f, 'head', [-0.4 * k, 0, 0]); add(f, 'armL', [0.8 * k, 0, 0]); add(f, 'armR', [0.8 * k, 0, 0]); return f; } },
    { name: 'fly', dur: 0.75 / (st.speed ?? 1), loop: true, fn: (t) => {
      const th = t * Math.PI * 2, f: Frame = {};
      if (has('wingL')) { add(f, 'wingL', [0, 0, -Math.sin(th) * 0.95 * wing]); add(f, 'wingR', [0, 0, Math.sin(th) * 0.95 * wing]); }
      add(f, 'body', [rig.flat ? 0 : 0.65, 0, 0]); add(f, 'head', [rig.flat ? 0 : -0.4, 0, 0]);
      add(f, 'legL', [0.7, 0, 0]); add(f, 'legR', [0.7, 0, 0]); add(f, 'legFL', [0.7, 0, 0]); add(f, 'legFR', [0.7, 0, 0]); add(f, 'legBL', [-0.5, 0, 0]); add(f, 'legBR', [-0.5, 0, 0]);
      add(f, 'armL', [0.5, 0, 0.2]); add(f, 'armR', [0.5, 0, -0.2]);
      set(f, 'p', 'body', [0, Math.sin(th * 2) * 0.03 * H, 0]);
      waveAll(f, th, 0.3, 0.5);
      if (!has('wingL') && (segs.length || tents.length)) waveAll(f, th * 2, 0.3, 0.5);
      return f;
    } },
    { name: 'swim', dur: 0.9, loop: true, fn: (t) => {
      const th = t * Math.PI * 2, f: Frame = {};
      add(f, 'body', [rig.flat ? 0 : 1.15, Math.sin(th) * (rig.flat ? 0.3 : 0.15), 0]); add(f, 'head', [rig.flat ? 0 : -0.6, 0, 0]);
      add(f, 'legL', [Math.sin(th) * 0.8, 0, 0]); add(f, 'legR', [-Math.sin(th) * 0.8, 0, 0]); add(f, 'legFL', [Math.sin(th) * 0.6, 0, 0]); add(f, 'legBR', [Math.sin(th) * 0.6, 0, 0]); add(f, 'legFR', [-Math.sin(th) * 0.6, 0, 0]); add(f, 'legBL', [-Math.sin(th) * 0.6, 0, 0]);
      add(f, 'armL', [0.2, 0, -0.4 + Math.sin(th) * 0.4]); add(f, 'armR', [0.2, 0, 0.4 - Math.sin(th) * 0.4]);
      if (has('wingL')) { add(f, 'wingL', [0, -1.0, -Math.sin(th) * 0.5]); add(f, 'wingR', [0, 1.0, Math.sin(th) * 0.5]); }
      set(f, 'p', 'body', [0, -0.05 * H, 0]);
      waveAll(f, th * 1.5, 0.5, 0.7);
      return f;
    } },
    { name: 'sleep', dur: 3.2, loop: true, fn: (t) => {
      const th = t * Math.PI * 2, f: Frame = {};
      add(f, 'head', [0.55, 0.3, 0]); add(f, 'body', [rig.flat ? 0 : 0.25, 0, rig.flat ? 0.5 : 0]);
      set(f, 'p', 'body', [0, -0.08 * H + Math.sin(th) * 0.012 * H, 0]);
      if (has('wingL')) { add(f, 'wingL', [0, -1.15, -0.2]); add(f, 'wingR', [0, 1.15, 0.2]); }
      add(f, 'legL', [-1.1, 0, 0]); add(f, 'legR', [-1.1, 0, 0]); add(f, 'legFL', [-1.2, 0, 0]); add(f, 'legFR', [-1.2, 0, 0]); add(f, 'legBL', [1.2, 0, 0]); add(f, 'legBR', [1.2, 0, 0]);
      return f;
    } },
    { name: 'roll', dur: 0.45, loop: false, fn: (t) => { const f: Frame = {}; add(f, 'body', [t * Math.PI * 2, 0, 0]); add(f, 'legL', [-1.2, 0, 0]); add(f, 'legR', [-1.2, 0, 0]); add(f, 'armL', [-1.2, 0, 0]); add(f, 'armR', [-1.2, 0, 0]); return f; } },
  ];
  const N = 14;
  const clips: THREE.AnimationClip[] = [];
  const e = new THREE.Euler(), q = new THREE.Quaternion();
  for (const d of defs) {
    const frames: Frame[] = [];
    for (let i = 0; i <= N; i++) {
      const phase = d.loop ? (i % N) / N : i / N;
      const frame = d.fn(phase);
      // Facial motion is baked into clips and cross-faded with the existing mixer.
      // No extra per-frame React updates, materials or runtime timers.
      if (has('eyeL') || has('eyeR')) {
        const blink = d.name === 'sleep' ? 0.08 : Math.max(0.08, Math.min(1, Math.abs(phase - 0.64) / 0.055));
        for (const n of ['eyeL', 'eyeR']) set(frame, 's', n, [1, blink, 1]);
        if (d.name === 'idle') {
          set(frame, 's', 'body', [1 + Math.sin(phase * Math.PI * 2) * 0.008, 1 + Math.sin(phase * Math.PI * 2) * 0.012, 1]);
          add(frame, 'ruff', [Math.sin(phase * Math.PI * 2) * 0.025, 0, 0]);
        }
        if (d.name === 'attack' || d.name === 'cast') {
          const reach = Math.sin(phase * Math.PI);
          add(frame, 'elbowR', [-0.7 * reach, 0, 0]);
          add(frame, 'elbowL', [-0.3 * reach, 0, 0]);
        }
      }
      frames.push(frame);
    }
    const times = frames.map((_, i) => (i / N) * d.dur);
    const names = new Set<string>();
    for (const f of frames) for (const k of ['r', 'p', 's'] as const) if (f[k]) for (const n in f[k]) names.add(k + ':' + n);
    const tracks: THREE.KeyframeTrack[] = [];
    names.forEach((key) => {
      const [k, n] = key.split(':'); const jt = J[n];
      if (k === 'r') {
        const vals: number[] = [];
        for (const f of frames) {
          const r = f.r?.[n] ?? [0, 0, 0];
          e.set(r[0], r[1], r[2]); q.copy(jt.quaternion).multiply(new THREE.Quaternion().setFromEuler(e));
          vals.push(q.x, q.y, q.z, q.w);
        }
        tracks.push(new THREE.QuaternionKeyframeTrack(`${n}.quaternion`, times, vals));
      } else if (k === 'p') {
        const vals: number[] = [];
        for (const f of frames) { const r = f.p?.[n] ?? [0, 0, 0]; vals.push(jt.position.x + r[0], jt.position.y + r[1], jt.position.z + r[2]); }
        tracks.push(new THREE.VectorKeyframeTrack(`${n}.position`, times, vals));
      } else {
        const vals: number[] = [];
        for (const f of frames) { const r = f.s?.[n] ?? [1, 1, 1]; vals.push(jt.scale.x * r[0], jt.scale.y * r[1], jt.scale.z * r[2]); }
        tracks.push(new THREE.VectorKeyframeTrack(`${n}.scale`, times, vals));
      }
    });
    clips.push(new THREE.AnimationClip(d.name, d.dur, tracks));
  }
  return clips;
}

// ---------------------------------------------------------------- templates & instances
export interface Template { group: THREE.Group; clips: THREE.AnimationClip[]; h: number }
const templates = new Map<string, Template>();
export type BuildFn = () => { rig: Rig; style?: Style };
export const registry: Record<string, BuildFn> = {};

export function getTemplate(key: string): Template {
  let t = templates.get(key);
  if (!t) {
    const fn = registry[key] ?? registry.__fallback;
    const { rig, style } = fn();
    t = { group: rig.root, clips: makeClips(rig, style), h: rig.h };
    templates.set(key, t);
  }
  return t;
}

import type { ModelHandle } from '../rt.ts';
export function instantiate(key: string, o: { shadow?: boolean; scale?: number } = {}): ModelHandle {
  const tpl = getTemplate(key);
  const wrap = new THREE.Group();
  const group = tpl.group.clone(true);
  wrap.add(group);
  const mats: THREE.MeshToonMaterial[] = [];
  const joints: Record<string, THREE.Object3D> = {}, flames: THREE.Object3D[] = [];
  group.traverse((n) => {
    if (n.name) { joints[n.name] = n; if (n.name.startsWith('flame') || n.name.startsWith('spin')) flames.push(n); }
    const mesh = n as THREE.Mesh;
    if (mesh.isMesh) {
      mesh.castShadow = !!o.shadow;
      if (mesh.material instanceof THREE.MeshToonMaterial) {
        const mm = mesh.material.clone(); mm.userData.e0 = mm.emissive.clone(); mm.userData.o0 = mm.opacity; mm.userData.t0 = mm.transparent;
        mesh.material = mm; mats.push(mm);
      }
    }
  });
  if (o.scale) wrap.scale.setScalar(o.scale);
  const mixer = new THREE.AnimationMixer(group);
  const actions: Record<string, THREE.AnimationAction> = {};
  for (const c of tpl.clips) {
    const a = mixer.clipAction(c);
    if (['attack', 'cast', 'hurt', 'roll'].includes(c.name)) { a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = false; }
    actions[c.name] = a;
  }
  const h: ModelHandle = {
    group: wrap, mixer, actions, cur: '', mats, flames, h: tpl.h * (o.scale ?? 1), joints,
    play(name, fade = 0.2, speed = 1) {
      const a = actions[name] ?? actions.idle;
      if (!a) return;
      if (h.cur === name) { a.timeScale = speed; return; }
      const prev = actions[h.cur];
      a.reset(); a.timeScale = speed; a.enabled = true; a.setEffectiveWeight(1); a.play();
      if (prev) prev.crossFadeTo(a, fade, false);
      h.cur = name;
    },
    setOpacity(op) { for (const m of mats) { m.transparent = op < 1 || m.userData.t0; m.opacity = (m.userData.o0 ?? 1) * op; m.depthWrite = op >= 1; } },
    flash(v) { for (const m of mats) { m.emissive.copy(m.userData.e0 as THREE.Color).addScalar(v); } },
  };
  h.play('idle', 0);
  mixer.update(Math.random() * 2);
  return h;
}
