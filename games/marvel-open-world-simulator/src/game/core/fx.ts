// Visual effects: particles, debris, shockwaves, beams, lightning, decals, flash lights, floating text
import * as THREE from 'three';

const _v = new THREE.Vector3(), _q = new THREE.Quaternion(), _m = new THREE.Matrix4(), _s = new THREE.Vector3(), _e = new THREE.Euler();
const UP = new THREE.Vector3(0, 1, 0);
const rnd = (a = 1, b?: number) => (b === undefined ? Math.random() * a : a + Math.random() * (b - a));
const col = new THREE.Color();

class Particles {
  points: THREE.Points;
  N: number;
  pos: Float32Array; clr: Float32Array; siz: Float32Array;
  vel: Float32Array; life: Float32Array; max: Float32Array; s0: Float32Array; s1: Float32Array; grav: Float32Array; drag: Float32Array; base: Float32Array;
  head = 0; cap = 0;
  mat: THREE.ShaderMaterial;
  constructor(N: number, additive: boolean) {
    this.N = N; this.cap = N;
    this.pos = new Float32Array(N * 3); this.clr = new Float32Array(N * 4); this.siz = new Float32Array(N);
    this.vel = new Float32Array(N * 3); this.life = new Float32Array(N); this.max = new Float32Array(N);
    this.s0 = new Float32Array(N); this.s1 = new Float32Array(N); this.grav = new Float32Array(N); this.drag = new Float32Array(N); this.base = new Float32Array(N * 4);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(this.clr, 4).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('size', new THREE.BufferAttribute(this.siz, 1).setUsage(THREE.DynamicDrawUsage));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5);
    this.mat = new THREE.ShaderMaterial({
      uniforms: { uScale: { value: 600 } },
      vertexShader: `attribute float size; attribute vec4 color; varying vec4 vColor; uniform float uScale;
        void main(){ vColor=color; vec4 mv=modelViewMatrix*vec4(position,1.0); gl_Position=projectionMatrix*mv; gl_PointSize=min(size*uScale/max(0.1,-mv.z),220.0); }`,
      fragmentShader: `varying vec4 vColor; void main(){ float d=length(gl_PointCoord-0.5); float a=smoothstep(0.5,0.05,d); if(a<0.01) discard; gl_FragColor=vec4(vColor.rgb, vColor.a*a); }`,
      transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
    this.points = new THREE.Points(g, this.mat);
    this.points.frustumCulled = false;
  }
  emit(x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, s0: number, s1: number, r: number, g: number, b: number, a = 1, grav = 0, drag = 0) {
    const i = this.head; this.head = (this.head + 1) % this.N;
    const i3 = i * 3, i4 = i * 4;
    this.pos[i3] = x; this.pos[i3 + 1] = y; this.pos[i3 + 2] = z;
    this.vel[i3] = vx; this.vel[i3 + 1] = vy; this.vel[i3 + 2] = vz;
    this.life[i] = life; this.max[i] = life; this.s0[i] = s0; this.s1[i] = s1; this.grav[i] = grav; this.drag[i] = drag;
    this.base[i4] = r; this.base[i4 + 1] = g; this.base[i4 + 2] = b; this.base[i4 + 3] = a;
    this.siz[i] = s0;
  }
  setLimit(n: number) {
    n = Math.max(50, Math.min(this.cap, Math.floor(n)));
    for (let i = n; i < this.N; i++) { this.life[i] = 0; this.siz[i] = 0; this.clr[i * 4 + 3] = 0; }
    this.N = n; this.head = this.head % n;
  }
  update(dt: number) {
    for (let i = 0; i < this.N; i++) {
      if (this.life[i] <= 0) continue;
      this.life[i] -= dt;
      const i3 = i * 3, i4 = i * 4;
      if (this.life[i] <= 0) { this.siz[i] = 0; this.clr[i4 + 3] = 0; continue; }
      const t = 1 - this.life[i] / this.max[i];
      const dr = Math.max(0, 1 - this.drag[i] * dt);
      this.vel[i3] *= dr; this.vel[i3 + 1] = this.vel[i3 + 1] * dr - this.grav[i] * dt; this.vel[i3 + 2] *= dr;
      this.pos[i3] += this.vel[i3] * dt; this.pos[i3 + 1] += this.vel[i3 + 1] * dt; this.pos[i3 + 2] += this.vel[i3 + 2] * dt;
      this.siz[i] = this.s0[i] + (this.s1[i] - this.s0[i]) * t;
      const fade = t < 0.1 ? t / 0.1 : 1 - (t - 0.1) / 0.9;
      this.clr[i4] = this.base[i4]; this.clr[i4 + 1] = this.base[i4 + 1]; this.clr[i4 + 2] = this.base[i4 + 2];
      this.clr[i4 + 3] = this.base[i4 + 3] * fade;
    }
    const a = this.points.geometry.attributes;
    a.position.needsUpdate = true; a.color.needsUpdate = true; a.size.needsUpdate = true;
  }
}

class DebrisSys {
  mesh: THREE.InstancedMesh; N: number;
  pos: Float32Array; vel: Float32Array; rot: Float32Array; av: Float32Array; sc: Float32Array; life: Float32Array; floor: Float32Array; alive: Uint8Array;
  head = 0; cap = 0;
  setLimit(n: number) {
    n = Math.max(30, Math.min(this.cap, Math.floor(n)));
    _m.makeScale(0, 0, 0);
    for (let i = n; i < this.N; i++) { this.alive[i] = 0; this.mesh.setMatrixAt(i, _m); }
    this.mesh.instanceMatrix.needsUpdate = true; this.N = n; this.head = this.head % n;
  }
  constructor(N: number) {
    this.N = N; this.cap = N;
    this.mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ roughness: 0.9, metalness: 0.05 }), N);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.castShadow = false; this.mesh.frustumCulled = false;
    this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(N * 3), 3);
    this.pos = new Float32Array(N * 3); this.vel = new Float32Array(N * 3); this.rot = new Float32Array(N * 3); this.av = new Float32Array(N * 3);
    this.sc = new Float32Array(N); this.life = new Float32Array(N); this.floor = new Float32Array(N); this.alive = new Uint8Array(N);
    _m.makeScale(0, 0, 0);
    for (let i = 0; i < N; i++) this.mesh.setMatrixAt(i, _m);
  }
  spawn(x: number, y: number, z: number, vx: number, vy: number, vz: number, size: number, color: number, floorY: number) {
    const i = this.head; this.head = (this.head + 1) % this.N;
    this.pos.set([x, y, z], i * 3); this.vel.set([vx, vy, vz], i * 3);
    this.rot.set([rnd(6), rnd(6), rnd(6)], i * 3); this.av.set([rnd(-8, 8), rnd(-8, 8), rnd(-8, 8)], i * 3);
    this.sc[i] = size; this.life[i] = rnd(5, 9); this.floor[i] = floorY; this.alive[i] = 1;
    col.setHex(color); col.offsetHSL(0, 0, rnd(-0.08, 0.08));
    this.mesh.setColorAt(i, col);
  }
  update(dt: number) {
    let dirty = false;
    for (let i = 0; i < this.N; i++) {
      if (!this.alive[i]) continue;
      dirty = true;
      const i3 = i * 3;
      this.life[i] -= dt;
      const sz = this.sc[i];
      if (this.life[i] <= 0) {
        this.alive[i] = 0; _m.makeScale(0, 0, 0); this.mesh.setMatrixAt(i, _m); continue;
      }
      const moving = Math.abs(this.vel[i3]) + Math.abs(this.vel[i3 + 1]) + Math.abs(this.vel[i3 + 2]) > 0.4;
      if (moving) {
        this.vel[i3 + 1] -= 24 * dt;
        this.pos[i3] += this.vel[i3] * dt; this.pos[i3 + 1] += this.vel[i3 + 1] * dt; this.pos[i3 + 2] += this.vel[i3 + 2] * dt;
        if (this.pos[i3 + 1] < this.floor[i] + sz * 0.5) {
          this.pos[i3 + 1] = this.floor[i] + sz * 0.5;
          this.vel[i3 + 1] *= -0.3; this.vel[i3] *= 0.6; this.vel[i3 + 2] *= 0.6;
          for (let k = 0; k < 3; k++) this.av[i3 + k] *= 0.5;
          if (Math.abs(this.vel[i3 + 1]) < 1) { this.vel[i3] = this.vel[i3 + 1] = this.vel[i3 + 2] = 0; }
        }
        for (let k = 0; k < 3; k++) this.rot[i3 + k] += this.av[i3 + k] * dt;
      }
      const s = sz * Math.min(1, this.life[i]);
      _e.set(this.rot[i3], this.rot[i3 + 1], this.rot[i3 + 2]); _q.setFromEuler(_e);
      _m.compose(_v.set(this.pos[i3], this.pos[i3 + 1], this.pos[i3 + 2]), _q, _s.set(s, s * 0.8, s * 1.1));
      this.mesh.setMatrixAt(i, _m);
    }
    if (dirty) { this.mesh.instanceMatrix.needsUpdate = true; if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true; }
  }
}

interface Ring { m: THREE.Mesh; t: number; dur: number; r0: number; r1: number; a: number; kind: 'ring' | 'sphere' }
interface Bolt { pts: THREE.Vector3[]; a: THREE.Vector3; b: THREE.Vector3; t: number; life: number; width: number; jitter: number; color: number; refresh: number }
interface Beam { g: THREE.Group; t: number; life: number }
interface Flash { l: THREE.PointLight; t: number; dur: number; base: number }
interface Txt { el: HTMLDivElement; p: THREE.Vector3; t: number; max: number }
interface Tele { m: THREE.Mesh; t: number; dur: number }

export class FX {
  scene: THREE.Scene;
  add: Particles; smoke: Particles; debris: DebrisSys;
  rings: Ring[] = []; ringFree: Ring[] = [];
  bolts: Bolt[] = []; boltMesh: THREE.InstancedMesh; boltMax = 700;
  beams: Beam[] = []; beamFree: Beam[] = [];
  flashes: Flash[] = [];
  decals: { m: THREE.Mesh; t: number }[] = []; decalHead = 0;
  texts: Txt[] = []; textFree: HTMLDivElement[] = [];
  teles: Tele[] = []; teleFree: Tele[] = [];
  overlay: HTMLElement | null = null;
  shakeAmt = 0; hitStopT = 0; focus = new THREE.Vector3(); shakeMul = 1;
  screenFlash = 0; screenFlashColor = '#ffffff';
  ringGeo = new THREE.RingGeometry(0.88, 1, 56); sphGeo = new THREE.SphereGeometry(1, 20, 14);
  floorFn: (x: number, y: number, z: number) => number = () => 0;

  constructor(scene: THREE.Scene, pCount: number, dCount: number) {
    this.scene = scene;
    this.add = new Particles(pCount, true); this.smoke = new Particles(Math.floor(pCount * 0.5), false);
    this.debris = new DebrisSys(dCount);
    scene.add(this.add.points, this.smoke.points, this.debris.mesh);
    this.boltMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }), this.boltMax);
    this.boltMesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(this.boltMax * 3), 3);
    this.boltMesh.frustumCulled = false; this.boltMesh.count = 0;
    scene.add(this.boltMesh);
    for (let i = 0; i < 3; i++) {
      const l = new THREE.PointLight(0xffffff, 0, 60, 1.6); scene.add(l);
      this.flashes.push({ l, t: 0, dur: 1, base: 0 });
    }
    // decals
    const mk = (draw: (c: CanvasRenderingContext2D) => void) => {
      const cv = document.createElement('canvas'); cv.width = cv.height = 128; draw(cv.getContext('2d')!);
      return new THREE.CanvasTexture(cv);
    };
    const scorch = mk((c) => { const g = c.createRadialGradient(64, 64, 4, 64, 64, 62); g.addColorStop(0, 'rgba(0,0,0,0.85)'); g.addColorStop(0.6, 'rgba(10,10,10,0.5)'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(0, 0, 128, 128); });
    const cracks = mk((c) => {
      c.strokeStyle = 'rgba(8,8,10,0.95)'; c.lineCap = 'round';
      for (let i = 0; i < 14; i++) {
        let x = 64, y = 64, a = (i / 14) * Math.PI * 2 + Math.random() * 0.3; c.lineWidth = 3.5;
        c.beginPath(); c.moveTo(x, y);
        for (let k = 0; k < 6; k++) { a += rnd(-0.5, 0.5); x += Math.cos(a) * rnd(6, 11); y += Math.sin(a) * rnd(6, 11); c.lineTo(x, y); c.lineWidth *= 0.8; }
        c.stroke();
      }
    });
    this.decalMats = [new THREE.MeshBasicMaterial({ map: scorch, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), new THREE.MeshBasicMaterial({ map: cracks, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 })];
    const dg = new THREE.PlaneGeometry(1, 1);
    for (let i = 0; i < 40; i++) { const m = new THREE.Mesh(dg, this.decalMats[0]); m.visible = false; scene.add(m); this.decals.push({ m, t: 0 }); }
  }
  decalMats: THREE.MeshBasicMaterial[];

  limit(p: number, d: number) { this.add.setLimit(p); this.smoke.setLimit(p * 0.5); this.debris.setLimit(d); }
  setScale(h: number) { this.add.mat.uniforms.uScale.value = h * 0.6; this.smoke.mat.uniforms.uScale.value = h * 0.6; }

  // ------- particle helpers -------
  burst(p: THREE.Vector3, o: { n?: number; color?: number; speed?: number; size?: number; life?: number; grav?: number; drag?: number; up?: number; add?: boolean; spread?: number } = {}) {
    const n = o.n ?? 12, sp = o.speed ?? 6, sz = o.size ?? 0.4, lf = o.life ?? 0.6;
    col.setHex(o.color ?? 0xffcc66);
    const sys = o.add === false ? this.smoke : this.add;
    for (let i = 0; i < n; i++) {
      const th = rnd(Math.PI * 2), ph = Math.acos(rnd(-1, 1)), s = sp * rnd(0.3, 1);
      sys.emit(p.x, p.y, p.z, Math.sin(ph) * Math.cos(th) * s, Math.cos(ph) * s * (o.spread ?? 1) + (o.up ?? 0), Math.sin(ph) * Math.sin(th) * s, lf * rnd(0.6, 1.2), sz, sz * 0.2, col.r, col.g, col.b, 1, o.grav ?? 0, o.drag ?? 2);
    }
  }
  sparks(p: THREE.Vector3, color = 0xffdd88, n = 10, speed = 9) { this.burst(p, { n, color, speed, size: 0.22, life: 0.45, grav: 14, drag: 1 }); }
  dust(p: THREE.Vector3, n = 8, size = 2, color = 0x9a9488) {
    col.setHex(color);
    for (let i = 0; i < n; i++) {
      const a = rnd(Math.PI * 2), s = rnd(1, 4);
      this.smoke.emit(p.x + rnd(-1, 1), p.y + rnd(0, 0.5), p.z + rnd(-1, 1), Math.cos(a) * s, rnd(0.5, 2.5), Math.sin(a) * s, rnd(1, 2.2), size * 0.4, size * rnd(1.2, 2), col.r, col.g, col.b, 0.5, -0.2, 1.5);
    }
  }
  smokePuff(p: THREE.Vector3, n = 4, size = 2.5, dark = true) {
    for (let i = 0; i < n; i++) {
      const c = dark ? rnd(0.08, 0.2) : rnd(0.5, 0.8);
      this.smoke.emit(p.x + rnd(-0.5, 0.5), p.y, p.z + rnd(-0.5, 0.5), rnd(-0.6, 0.6), rnd(1.5, 3.5), rnd(-0.6, 0.6), rnd(1.5, 3), size * 0.4, size * 1.6, c, c, c, 0.55, -0.4, 0.8);
    }
  }
  glow(p: THREE.Vector3, color: number, size = 1, life = 0.25) {
    col.setHex(color); this.add.emit(p.x, p.y, p.z, 0, 0, 0, life, size, size * 0.1, col.r, col.g, col.b, 0.9, 0, 0);
  }
  trail(p: THREE.Vector3, color: number, size = 0.5, life = 0.3, jitter = 0.1) {
    col.setHex(color); this.add.emit(p.x + rnd(-jitter, jitter), p.y + rnd(-jitter, jitter), p.z + rnd(-jitter, jitter), 0, 0, 0, life, size, size * 0.1, col.r, col.g, col.b, 0.85, 0, 0);
  }
  debrisBurst(p: THREE.Vector3, n: number, color: number, speed = 8, size = 0.5, up = 4) {
    const fy = this.floorFn(p.x, p.y, p.z);
    for (let i = 0; i < n; i++) {
      const a = rnd(Math.PI * 2), s = speed * rnd(0.3, 1);
      this.debris.spawn(p.x + rnd(-0.5, 0.5), p.y + rnd(0, 0.5), p.z + rnd(-0.5, 0.5), Math.cos(a) * s, rnd(0.4, 1) * speed * 0.7 + up, Math.sin(a) * s, size * rnd(0.4, 1.3), color, fy);
    }
  }
  glass(p: THREE.Vector3, n = 10) {
    this.burst(p, { n, color: 0xbfe9ff, speed: 7, size: 0.18, life: 0.9, grav: 12, drag: 0.5 });
    this.debrisBurst(p, Math.ceil(n / 3), 0x9ed8f0, 5, 0.18, 2);
  }

  // ------- rings / spheres -------
  private ringItem(kind: 'ring' | 'sphere'): Ring {
    const f = this.ringFree.find((r) => r.kind === kind);
    if (f) { this.ringFree.splice(this.ringFree.indexOf(f), 1); return f; }
    const m = new THREE.Mesh(kind === 'ring' ? this.ringGeo : this.sphGeo, new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
    m.frustumCulled = false; this.scene.add(m);
    return { m, t: 0, dur: 1, r0: 0, r1: 1, a: 1, kind };
  }
  shockwave(p: THREE.Vector3, r1: number, color = 0xffffff, dur = 0.6, opts: { r0?: number; normal?: THREE.Vector3; alpha?: number; sphere?: boolean; thick?: number } = {}) {
    if (this.rings.length > 40) return;
    const it = this.ringItem(opts.sphere ? 'sphere' : 'ring');
    it.t = 0; it.dur = dur; it.r0 = opts.r0 ?? 0.3; it.r1 = r1; it.a = opts.alpha ?? 0.9;
    (it.m.material as THREE.MeshBasicMaterial).color.setHex(color);
    it.m.position.copy(p); it.m.visible = true;
    if (!opts.sphere) { it.m.quaternion.setFromUnitVectors(_v.set(0, 0, 1), opts.normal ?? UP); }
    else it.m.quaternion.identity();
    this.rings.push(it);
  }
  groundRing(p: THREE.Vector3, r1: number, color = 0xffffff, dur = 0.6) { this.shockwave(_v.set(p.x, p.y + 0.15, p.z).clone(), r1, color, dur, { normal: UP }); }
  telegraph(p: THREE.Vector3, r: number, dur: number, color = 0xff2222) {
    let t = this.teleFree.pop();
    if (!t) {
      const m = new THREE.Mesh(new THREE.CircleGeometry(1, 40), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, opacity: 0.4, fog: false }));
      m.rotation.x = -Math.PI / 2; this.scene.add(m); t = { m, t: 0, dur: 1 };
    }
    t.t = 0; t.dur = dur; (t.m.material as THREE.MeshBasicMaterial).color.setHex(color);
    t.m.position.set(p.x, this.floorFn(p.x, p.y + 1, p.z) + 0.12, p.z); t.m.scale.setScalar(r); t.m.visible = true; this.teles.push(t);
    return t;
  }

  // ------- beams -------
  beam(a: THREE.Vector3, b: THREE.Vector3, color: number, width: number, life = 0.08) {
    if (this.beams.length > 14) return;
    let bm = this.beamFree.pop();
    if (!bm) {
      const g = new THREE.Group();
      const geo = new THREE.CylinderGeometry(1, 1, 1, 10, 1, true);
      const core = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
      const glow = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
      g.add(core, glow); g.frustumCulled = false; core.frustumCulled = glow.frustumCulled = false; this.scene.add(g); bm = { g, t: 0, life };
    }
    bm.t = 0; bm.life = life; bm.g.visible = true;
    const dir = _v.copy(b).sub(a); const len = dir.length(); dir.normalize();
    bm.g.position.copy(a).addScaledVector(dir, len / 2);
    bm.g.quaternion.setFromUnitVectors(UP, dir);
    (bm.g.children[1] as THREE.Mesh).material = (bm.g.children[1] as THREE.Mesh).material; ((bm.g.children[1] as THREE.Mesh).material as THREE.MeshBasicMaterial).color.setHex(color);
    bm.g.children[0].scale.set(width * 0.35, len, width * 0.35);
    bm.g.children[1].scale.set(width, len, width);
    this.beams.push(bm);
  }

  // ------- lightning -------
  lightning(a: THREE.Vector3, b: THREE.Vector3, color = 0x9fd8ff, life = 0.25, width = 0.18, jitter = 1.2) {
    if (this.bolts.length > 24) this.bolts.shift();
    const n = Math.max(5, Math.min(18, Math.ceil(a.distanceTo(b) / 2.5)));
    const bolt: Bolt = { pts: Array.from({ length: n + 1 }, () => new THREE.Vector3()), a: a.clone(), b: b.clone(), t: 0, life, width, jitter, color, refresh: 0 };
    this.regen(bolt); this.bolts.push(bolt);
  }
  private regen(bt: Bolt) {
    const n = bt.pts.length - 1;
    for (let i = 0; i <= n; i++) {
      const f = i / n; const p = bt.pts[i].copy(bt.a).lerp(bt.b, f);
      const j = i === 0 || i === n ? 0 : bt.jitter * Math.sin(f * Math.PI) * 1.4;
      p.x += rnd(-j, j); p.y += rnd(-j, j); p.z += rnd(-j, j);
    }
  }
  /** Sky strike */
  strike(p: THREE.Vector3, color = 0x9fd8ff, height = 70) {
    this.lightning(_v.set(p.x + rnd(-6, 6), p.y + height, p.z + rnd(-6, 6)).clone(), p, color, 0.35, 0.45, 3.5);
    this.flashLight(p.clone().setY(p.y + 4), color, 8, 0.35, 70);
    this.sparks(p, color, 14, 12);
    this.groundRing(p, 5, color, 0.4);
  }

  flashLight(p: THREE.Vector3, color: number, intensity: number, dur: number, dist = 50) {
    let f = this.flashes[0];
    for (const x of this.flashes) if (x.t >= x.dur || x.l.intensity < f.l.intensity) f = x;
    f.l.position.copy(p); f.l.color.setHex(color); f.l.distance = dist; f.base = intensity * 40; f.t = 0; f.dur = dur;
  }
  explosion(p: THREE.Vector3, radius = 5, color = 0xffa040) {
    this.flashLight(p, color, 5 * Math.min(3, radius / 4), 0.45, radius * 9);
    this.shockwave(p, radius * 1.6, 0xffe0a0, 0.45, { sphere: true, alpha: 0.7, r0: 0.5 });
    this.groundRing(p, radius * 2.2, color, 0.55);
    const n = Math.min(60, Math.floor(10 + radius * 5));
    this.burst(p, { n, color, speed: radius * 2.2, size: radius * 0.25, life: 0.7, drag: 3, spread: 0.7 });
    this.burst(p, { n: Math.floor(n / 2), color: 0xfff0b0, speed: radius * 3, size: radius * 0.1, life: 0.5, grav: 8, drag: 1 });
    this.smokePuff(p, Math.min(10, 3 + Math.floor(radius)), radius * 0.9);
    this.debrisBurst(p, Math.min(14, Math.floor(radius * 2)), 0x4a4a52, radius * 1.6, 0.45, radius);
    this.shakeAt(p, radius * 0.12);
    this.decal(p, UP, radius * 1.4, 0);
  }

  decal(p: THREE.Vector3, n: THREE.Vector3, size: number, kind: 0 | 1) {
    const d = this.decals[this.decalHead]; this.decalHead = (this.decalHead + 1) % this.decals.length;
    d.m.material = this.decalMats[kind]; d.m.visible = true; d.t = 0;
    d.m.position.copy(p).addScaledVector(n, 0.06); d.m.quaternion.setFromUnitVectors(_v.set(0, 0, 1), n); d.m.rotateZ(rnd(6));
    d.m.scale.setScalar(size);
  }

  // ------- feedback -------
  shake(a: number) { this.shakeAmt = Math.min(1.6, Math.max(this.shakeAmt, a)); }
  shakeAt(p: THREE.Vector3, a: number) { this.shake(a / (1 + p.distanceTo(this.focus) * 0.045)); }
  hitStop(d: number) { this.hitStopT = Math.max(this.hitStopT, d); }
  flashScreen(a: number, color = '#ffffff') { this.screenFlash = Math.max(this.screenFlash, a); this.screenFlashColor = color; }

  text(p: THREE.Vector3, str: string, color = '#ffffff', big = false) {
    if (!this.overlay || this.texts.length > 24) return;
    const el = this.textFree.pop() || document.createElement('div');
    el.className = 'dmg-text'; el.textContent = str;
    el.style.color = color; el.style.fontSize = big ? '30px' : '19px'; el.style.display = 'block';
    this.overlay.appendChild(el);
    this.texts.push({ el, p: p.clone().add(new THREE.Vector3(rnd(-0.4, 0.4), 0, rnd(-0.4, 0.4))), t: 0, max: big ? 1.1 : 0.85 });
  }

  update(dt: number, cam: THREE.PerspectiveCamera, w: number, h: number) {
    this.add.update(dt); this.smoke.update(dt); this.debris.update(dt);
    // rings
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i]; r.t += dt; const f = r.t / r.dur;
      if (f >= 1) { r.m.visible = false; this.ringFree.push(r); this.rings.splice(i, 1); continue; }
      const e = 1 - Math.pow(1 - f, 2.2);
      r.m.scale.setScalar(r.r0 + (r.r1 - r.r0) * e);
      (r.m.material as THREE.MeshBasicMaterial).opacity = r.a * (1 - f);
    }
    for (let i = this.teles.length - 1; i >= 0; i--) {
      const t = this.teles[i]; t.t += dt; const f = t.t / t.dur;
      if (f >= 1) { t.m.visible = false; this.teleFree.push(t); this.teles.splice(i, 1); continue; }
      (t.m.material as THREE.MeshBasicMaterial).opacity = 0.15 + 0.35 * Math.abs(Math.sin(f * 14)) * (0.5 + f * 0.5);
    }
    for (let i = this.beams.length - 1; i >= 0; i--) {
      const b = this.beams[i]; b.t += dt;
      if (b.t >= b.life) { b.g.visible = false; this.beamFree.push(b); this.beams.splice(i, 1); }
    }
    // bolts -> instances
    let k = 0;
    for (let i = this.bolts.length - 1; i >= 0; i--) {
      const bt = this.bolts[i]; bt.t += dt; bt.refresh += dt;
      if (bt.t >= bt.life) { this.bolts.splice(i, 1); continue; }
      if (bt.refresh > 0.045) { bt.refresh = 0; this.regen(bt); }
      const fade = 1 - bt.t / bt.life;
      for (let s = 0; s < bt.pts.length - 1; s++) {
        for (let layer = 0; layer < 2; layer++) {
          if (k >= this.boltMax) break;
          const a = bt.pts[s], b = bt.pts[s + 1];
          const len = a.distanceTo(b) + 0.05;
          _v.copy(a).add(b).multiplyScalar(0.5);
          _m.lookAt(a, b, UP); _q.setFromRotationMatrix(_m);
          const wd = bt.width * (layer === 0 ? 1 : 3) * (0.5 + fade * 0.5);
          _m.compose(_v, _q, _s.set(wd, wd, len));
          this.boltMesh.setMatrixAt(k, _m);
          if (layer === 0) col.setRGB(1, 1, 1); else col.setHex(bt.color).multiplyScalar(0.7 * fade + 0.1);
          this.boltMesh.setColorAt(k, col);
          k++;
        }
      }
    }
    this.boltMesh.count = k; this.boltMesh.instanceMatrix.needsUpdate = true; if (this.boltMesh.instanceColor) this.boltMesh.instanceColor.needsUpdate = true;
    // lights
    for (const f of this.flashes) {
      f.t += dt; const x = Math.max(0, 1 - f.t / f.dur); f.l.intensity = f.base * x * x;
    }
    // decals fade
    for (const d of this.decals) if (d.m.visible) { d.t += dt; if (d.t > 25) d.m.visible = false; else if (d.t > 18) (d.m.material as THREE.MeshBasicMaterial).opacity = 1; }
    // texts
    for (let i = this.texts.length - 1; i >= 0; i--) {
      const t = this.texts[i]; t.t += dt;
      if (t.t >= t.max) { t.el.remove(); t.el.style.display = 'none'; this.textFree.push(t.el); this.texts.splice(i, 1); continue; }
      _v.copy(t.p); _v.y += t.t * 2.2; _v.project(cam);
      if (_v.z > 1) { t.el.style.opacity = '0'; continue; }
      const f = t.t / t.max;
      t.el.style.opacity = String(1 - f * f);
      t.el.style.transform = `translate(${((_v.x + 1) / 2) * w}px, ${((1 - _v.y) / 2) * h}px) translate(-50%,-50%) scale(${1 + (1 - f) * 0.25})`;
    }
    this.shakeAmt = Math.max(0, this.shakeAmt - dt * 2.4);
    this.screenFlash = Math.max(0, this.screenFlash - dt * 2.2);
  }
  dispose() {
    this.scene.remove(this.add.points, this.smoke.points, this.debris.mesh, this.boltMesh);
    this.add.points.geometry.dispose(); this.smoke.points.geometry.dispose(); this.debris.mesh.geometry.dispose();
    for (const r of [...this.rings, ...this.ringFree]) { this.scene.remove(r.m); (r.m.material as THREE.Material).dispose(); }
    for (const f of this.flashes) this.scene.remove(f.l);
    for (const d of this.decals) this.scene.remove(d.m);
    this.texts.forEach((t) => t.el.remove());
  }
}
