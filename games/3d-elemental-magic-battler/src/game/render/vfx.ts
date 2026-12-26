/* The effects director: implements the engine's FX interface and renders live
 * projectiles, zones and spell sequences with pooled three.js objects. */
import * as THREE from 'three';
import { el } from '../fusion';
import type { FX } from '../engine/fx';
import type { World } from '../engine/world';
import type { Projectile, Zone } from '../engine/entities';
import type { Style } from '../types';
import { Particles, SHAPE } from './particles';
import { additiveMat, buildBody, buildWave, C, energyMat, GEO, mote, palette, solidMat, splash, trail, type Body } from './styles';
import { decalTexture, runeTexture } from './textures';

const R = (s = 1) => (Math.random() - 0.5) * 2 * s;

interface Effect { t: number; dur: number; obj?: THREE.Object3D; update?: (k: number, dt: number) => void; done?: () => void }

class Bolt {
  static SEG = 14;
  mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private arr = new Float32Array(Bolt.SEG * 2 * 6 * 3);
  t = 0; dur = 0; re = 0;
  a = new THREE.Vector3(); b = new THREE.Vector3();
  constructor() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.arr, 3).setUsage(THREE.DynamicDrawUsage));
    this.mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
  }
  regen() {
    const n = Bolt.SEG, a = this.a, b = this.b, len = a.distanceTo(b);
    let px = a.x, py = a.y, pz = a.z, i = 0;
    const w = 0.07 + Math.min(0.1, len * 0.006);
    const push = (x: number, y: number, z: number) => { this.arr[i++] = x; this.arr[i++] = y; this.arr[i++] = z; };
    for (let s = 1; s <= n; s++) {
      const k = s / n, j = s === n ? 0 : Math.min(1.1, len * 0.09);
      const x = a.x + (b.x - a.x) * k + R(j), y = a.y + (b.y - a.y) * k + R(j * 0.6), z = a.z + (b.z - a.z) * k + R(j);
      for (const [ox, oy, oz] of [[w, 0, w], [0, w, 0]]) {
        push(px - ox, py - oy, pz - oz); push(px + ox, py + oy, pz + oz); push(x + ox, y + oy, z + oz);
        push(px - ox, py - oy, pz - oz); push(x + ox, y + oy, z + oz); push(x - ox, y - oy, z - oz);
      }
      px = x; py = y; pz = z;
    }
    this.mesh.geometry.attributes.position.needsUpdate = true;
  }
}

interface ProjView { body: Body; key: string; lastX: number; lastZ: number; seen: number; styles: Style[] }
interface ZoneView { obj: THREE.Group; update: (z: Zone, t: number, dt: number) => void; seen: number }

export class VFX implements FX {
  root = new THREE.Group();
  particles: Particles;
  shakeAmt = 0;
  private time = 0;
  private frame = 0;
  private effects: Effect[] = [];
  private bolts: Bolt[] = [];
  private lights: { l: THREE.PointLight; v: number }[] = [];
  private projs = new Map<number, ProjView>();
  private zones = new Map<number, ZoneView>();
  private pool = new Map<string, Body[]>();
  private debris: THREE.InstancedMesh;
  private debrisData: { x: number; y: number; z: number; vx: number; vy: number; vz: number; t: number; s: number }[] = [];
  private debrisIdx = 0;
  private dummy = new THREE.Object3D();
  private texts: { el: HTMLDivElement; p: THREE.Vector3; t: number; dur: number }[] = [];
  private textPool: HTMLDivElement[] = [];
  private decals: Effect[] = [];
  world: World | null = null;

  constructor(cap: number, private overlay: HTMLElement, private flashEl: HTMLElement, private opts: { shake: boolean; numbers: boolean }) {
    this.particles = new Particles(cap);
    this.root.add(this.particles.add.points, this.particles.solid.points);
    for (let i = 0; i < 36; i++) { const b = new Bolt(); this.bolts.push(b); this.root.add(b.mesh); }
    for (let i = 0; i < 4; i++) { const l = new THREE.PointLight('#ffffff', 0, 14, 1.6); this.lights.push({ l, v: 0 }); this.root.add(l); }
    this.debris = new THREE.InstancedMesh(GEO.tetra, new THREE.MeshStandardMaterial({ roughness: 0.7, flatShading: true, emissive: '#222222' }), 180);
    this.debris.frustumCulled = false;
    this.dummy.scale.setScalar(0);
    this.dummy.updateMatrix();
    for (let i = 0; i < 180; i++) {
      this.debris.setMatrixAt(i, this.dummy.matrix);
      this.debris.setColorAt(i, C('#888888'));
      this.debrisData.push({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, t: 9, s: 0 });
    }
    this.root.add(this.debris);
  }

  /* ---------- helpers ---------- */
  private fx(dur: number, obj: THREE.Object3D | undefined, update: (k: number, dt: number) => void, done?: () => void) {
    if (obj) this.root.add(obj);
    if (this.effects.length > 260) { const old = this.effects.shift()!; this.remove(old); }
    const e: Effect = { t: 0, dur, obj, update, done };
    this.effects.push(e);
    update(0, 0);
    return e;
  }
  private remove(e: Effect) {
    if (e.obj) {
      this.root.remove(e.obj);
      e.obj.traverse((o) => { if (o.userData.own) (o as THREE.Mesh<THREE.BufferGeometry, THREE.Material>).material.dispose(); });
    }
    e.done?.();
  }
  private light(x: number, y: number, z: number, color: THREE.Color, v: number) {
    const s = this.lights.reduce((a, b) => (a.v < b.v ? a : b));
    s.l.position.set(x, y, z);
    s.l.color.copy(color);
    s.v = v;
  }
  /** unique material that can fade; disposed with its effect */
  private fadeMesh(geo: THREE.BufferGeometry, color: THREE.Color, opts: { map?: THREE.Texture; additive?: boolean } = {}) {
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, ...(opts.map ? { map: opts.map } : {}), transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: opts.additive === false ? THREE.NormalBlending : THREE.AdditiveBlending }));
    m.userData.own = true;
    return m;
  }
  private chunk(x: number, z: number, color: THREE.Color, n: number, power: number) {
    const count = Math.ceil(n * this.particles.density);
    for (let i = 0; i < count; i++) {
      const idx = this.debrisIdx++ % 180, d = this.debrisData[idx], a = Math.random() * 6.28, v = power * (0.3 + Math.random());
      Object.assign(d, { x: x + R(0.4), y: 0.3, z: z + R(0.4), vx: Math.cos(a) * v, vz: Math.sin(a) * v, vy: 3 + Math.random() * power * 1.4, t: 0, s: 0.07 + Math.random() * 0.17 });
      this.debris.setColorAt(idx, color);
    }
    if (this.debris.instanceColor) this.debris.instanceColor.needsUpdate = true;
  }
  private decal(x: number, z: number, radius: number, style: Style, c: THREE.Color) {
    const kind = style === 'fire' || style === 'light' || style === 'lightning' ? 'scorch' : style === 'earth' || style === 'metal' || style === 'sound' || style === 'gravity' ? 'crack' : style === 'ice' || style === 'crystal' ? 'frost' : 'splat';
    const hot = style === 'fire' || style === 'lightning' || style === 'light';
    const m = this.fadeMesh(GEO.groundPlane, hot ? c.clone() : style === 'earth' ? C('#140c06').clone() : c.clone(), { map: decalTexture(kind), additive: style !== 'earth' && style !== 'shadow' });
    m.position.set(x, 0.035 + Math.random() * 0.01, z);
    m.rotation.y = Math.random() * 6.28;
    m.scale.setScalar(radius);
    const e = this.fx(4.5, m, (k) => { m.material.opacity = 0.75 * (1 - k * k); });
    this.decals.push(e);
    if (this.decals.length > 22) { const old = this.decals.shift()!; old.t = old.dur; }
  }

  /* ---------- FX interface ---------- */
  burst(x: number, y: number, z: number, element: string, size: number) {
    const d = el(element);
    d.styles.slice(0, 2).forEach((s, i) => { const [c, c2] = palette(element, i); splash(this.particles, s, x, y, z, c, c2, size * (i ? 0.7 : 1)); });
    this.ring(x, z, d.color, size * 1.2, 0.3, Math.max(0.15, y));
    this.light(x, y, z, C(d.color), 14 * size);
    if (d.styles.some((s) => s === 'ice' || s === 'crystal' || s === 'earth' || s === 'metal')) this.chunk(x, z, C(d.color), 5 * size, 3);
  }

  explosion(x: number, z: number, element: string, radius: number) {
    const d = el(element), [c, c2] = palette(element), P = this.particles;
    d.styles.slice(0, 2).forEach((s, i) => {
      const [a, b] = palette(element, i);
      const n = P.count(16 * radius);
      for (let k = 0; k < n; k++) {
        const an = Math.random() * 6.28, v = radius * (1.2 + Math.random() * 2.4);
        mote(P, s, x, 0.4 + Math.random(), z, a, b, Math.cos(an) * v, R(2) + 1.5, Math.sin(an) * v, 1.3);
      }
      splash(P, s, x, 1, z, a, b, Math.min(2.6, radius * 0.45));
    });
    /* shock dome */
    const dome = this.fadeMesh(GEO.sphere, c);
    dome.position.set(x, 0.2, z);
    this.fx(0.42, dome, (k) => { dome.scale.setScalar(0.3 + radius * (1 - Math.pow(1 - k, 3))); dome.material.opacity = 0.26 * (1 - k); });
    const inner = new THREE.Mesh(GEO.sphere, energyMat(c, c2, 0.22, 0.45));
    inner.position.set(x, 0.6, z);
    this.fx(0.28, inner, (k) => inner.scale.setScalar(radius * 0.42 * Math.sin(Math.min(1, k * 1.2) * Math.PI) + 0.01));
    this.ring(x, z, d.color, radius * 1.15, 0.5);
    this.ring(x, z, d.color2, radius * 0.75, 0.35);
    this.decal(x, z, radius * 0.8, d.styles[0], c);
    this.chunk(x, z, d.styles.includes('earth') ? C('#6a5038') : c, 5 * radius, radius);
    this.light(x, 1.5, z, c, 18 + radius * 5);
  }

  ring(x: number, z: number, color: string, radius: number, dur = 0.45, y = 0.08) {
    const m = this.fadeMesh(GEO.torus, C(color));
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, y, z);
    this.fx(dur, m, (k) => {
      const s = 0.2 + radius * (1 - Math.pow(1 - k, 2.5));
      m.scale.set(s, s, 1 + (1 - k) * 2);
      m.material.opacity = 1 - k;
    });
  }

  lightning(x1: number, y1: number, z1: number, x2: number, y2: number, z2: number, color: string) {
    const b = this.bolts.find((q) => !q.mesh.visible) ?? this.bolts[0];
    b.a.set(x1, y1, z1); b.b.set(x2, y2, z2);
    b.t = 0; b.dur = 0.28; b.re = 0;
    b.mesh.material.color.set(color);
    b.mesh.visible = true;
    b.regen();
  }

  beam(x1: number, z1: number, x2: number, z2: number, element: string, width: number) {
    const d = el(element), [c, c2] = palette(element), P = this.particles;
    const dx = x2 - x1, dz = z2 - z1, len = Math.hypot(dx, dz);
    const g = new THREE.Group();
    g.position.set((x1 + x2) / 2, 1.25, (z1 + z2) / 2);
    g.rotation.y = Math.atan2(dx, dz);
    const layer = (r: number, mat: THREE.Material) => { const m = new THREE.Mesh(GEO.cyl, mat); m.rotation.x = Math.PI / 2; m.scale.set(r, len, r); g.add(m); return m; };
    const core = layer(0.12 * width, additiveMat(C('#ffffff'), 0.95));
    const mid = layer(0.3 * width, energyMat(c, c2, 0.04, 0.75));
    const outer = layer(0.55 * width, additiveMat(c, 0.28));
    this.fx(0.45, g, (k) => {
      const s = k < 0.2 ? k * 5 : 1 - (k - 0.2) / 0.8;
      core.scale.set(0.14 * width * s, len, 0.14 * width * s);
      mid.scale.set(0.34 * width * s, len, 0.34 * width * s);
      outer.scale.set(0.62 * width * s, len, 0.62 * width * s);
    });
    for (let i = 0; i < len; i += 0.55) {
      const k = i / len;
      d.styles.slice(0, 2).forEach((st, j) => { const [a, b] = palette(element, j); mote(P, st, x1 + dx * k + R(0.4), 1.25 + R(0.4), z1 + dz * k + R(0.4), a, b, R(3), R(3), R(3)); });
    }
    if (d.styles.includes('lightning')) for (let i = 0; i < 3; i++) this.lightning(x1, 1.25, z1, x2 + R(1), 1.25 + R(1), z2 + R(1), i ? d.color : '#ffffff');
    this.muzzle(x1, 1.25, z1, element);
    this.light(x1 + dx * 0.35, 2, z1 + dz * 0.35, c, 50);
  }

  warn(x: number, z: number, radius: number, color: string, delay: number) {
    const outer = this.fadeMesh(GEO.groundPlane, C(color), { map: runeTexture() });
    const fill = this.fadeMesh(GEO.disc, C(color));
    outer.position.set(x, 0.06, z); fill.position.set(x, 0.05, z);
    outer.scale.setScalar(radius);
    const g = new THREE.Group(); g.add(outer, fill);
    this.fx(delay, g, (k) => {
      fill.scale.setScalar(Math.max(0.01, radius * k));
      fill.material.opacity = 0.3;
      outer.material.opacity = 0.4 + 0.5 * k;
      outer.rotation.y = k * 3;
    });
  }

  drop(x: number, z: number, element: string, delay: number, size: number) {
    const d = el(element), [c, c2] = palette(element), P = this.particles;
    const style = d.styles[0];
    if (d.styles.includes('lightning')) {
      this.fx(delay, undefined, () => { if (Math.random() < 0.12) this.lightning(x + R(1), 14, z + R(1), x + R(2), 9, z + R(2), d.color2); }, () => {
        for (let i = 0; i < 4; i++) this.lightning(x + R(2), 18, z + R(2), x, 0.1, z, i === 0 ? '#ffffff' : d.color);
        for (let i = 0; i < 5; i++) this.lightning(x, 0.3, z, x + R(size * 1.6), 0.1, z + R(size * 1.6), d.color);
        this.flash(d.color, 0.14);
      });
    }
    if (style === 'light' || style === 'time') {
      /* a column of radiance descends */
      const col = this.fadeMesh(GEO.cyl, c), core = this.fadeMesh(GEO.cyl, C('#ffffff'));
      const g = new THREE.Group(); g.position.set(x, 10, z); g.add(col, core);
      this.fx(delay + 0.55, g, (k) => {
        const hitK = delay / (delay + 0.55);
        const w = k < hitK ? 0.04 + (k / hitK) * 0.08 : Math.max(0, 1 - (k - hitK) / (1 - hitK));
        col.scale.set(size * w * 0.9, 20, size * w * 0.9);
        core.scale.set(size * w * 0.4, 20, size * w * 0.4);
        col.material.opacity = 0.55; core.material.opacity = 0.85;
        if (k > hitK) for (let i = 0; i < P.count(6); i++) mote(P, style, x + R(size * 0.6), Math.random() * 7, z + R(size * 0.6), c, c2, R(1), 4, R(1), 1.4);
      });
      return;
    }
    const body = this.getBody(element);
    const sx = x + R(6) - 4, sz = z - 5 + R(3);
    const s = Math.max(1.4, size * 0.75);
    body.obj.scale.setScalar(s);
    this.fx(delay, body.obj, (k, dt) => {
      const e = k * k;
      body.obj.position.set(sx + (x - sx) * e, 16 * (1 - e) + 0.6, sz + (z - sz) * e);
      body.obj.lookAt(x, 0, z);
      body.update(this.time);
      d.styles.slice(0, 2).forEach((st, j) => { const [a, b] = palette(element, j); trail(P, st, body.obj.position.x, body.obj.position.y, body.obj.position.z, a, b, s * 0.85, dt); });
    }, () => this.release(element, body));
  }

  pillar(x: number, z: number, element: string, radius: number) {
    const d = el(element), [c, c2] = palette(element), P = this.particles;
    const style = d.styles[0];
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    const solid = d.styles.find((s) => s === 'earth' || s === 'ice' || s === 'crystal' || s === 'nature' || s === 'metal');
    if (solid) {
      const mat = solid === 'earth' ? solidMat(C('#8a6844'), 0.08, 0, 1) : solid === 'ice' ? solidMat(C('#bfe8ff'), 0.5, 0.2, 0.08, 0.85) : solid === 'crystal' ? solidMat(c, 0.7, 0.4, 0.05) : solid === 'metal' ? solidMat(C('#c8d4e4'), 0.15, 0.95, 0.2) : solidMat(C('#2f8a3a'), 0.3);
      const geo = solid === 'crystal' || solid === 'ice' ? GEO.octa : GEO.cone;
      for (let i = 0; i < 7; i++) {
        const m = new THREE.Mesh(geo, mat);
        const a = (i / 7) * 6.28 + R(0.3), r = i === 0 ? 0 : radius * (0.25 + Math.random() * 0.45);
        const h = (i === 0 ? 2.6 : 1.1 + Math.random() * 1.2) * Math.min(1.4, radius * 0.6);
        m.position.set(Math.cos(a) * r, 0, Math.sin(a) * r);
        m.scale.set(radius * 0.17, h * (geo === GEO.octa ? 0.8 : 1), radius * 0.17);
        m.position.y = geo === GEO.cone ? h / 2 - 0.1 : h * 0.3;
        m.rotation.set(Math.sin(a) * 0.35, R(3), -Math.cos(a) * 0.35);
        g.add(m);
      }
    } else {
      const col = new THREE.Mesh(GEO.cyl, energyMat(c, c2, 0.2, 0.6));
      col.scale.set(radius * 0.45, 4.5, radius * 0.45);
      col.position.y = 2.2;
      g.add(col);
    }
    this.fx(0.75, g, (k, dt) => {
      const up = k < 0.15 ? k / 0.15 : k > 0.65 ? 1 - (k - 0.65) / 0.35 : 1;
      g.scale.set(solid ? 1 : Math.max(0.01, up), Math.max(0.01, up), solid ? 1 : Math.max(0.01, up));
      for (let i = 0; i < P.count(dt * 70 * Math.min(2, radius * 0.5)); i++) {
        const st = d.styles[Math.random() < 0.6 ? 0 : d.styles.length > 1 ? 1 : 0];
        mote(P, st, x + R(radius * 0.5), Math.random() * 0.8, z + R(radius * 0.5), c, c2, R(1.5), 3 + Math.random() * 6, R(1.5), 1.2);
      }
    });
    this.ring(x, z, d.color, radius * 1.1, 0.4);
    this.decal(x, z, radius * 0.7, style, c);
    this.chunk(x, z, style === 'earth' ? C('#7a5a3c') : c, 4, 3);
  }

  slash(x: number, z: number, dir: number, element: string, radius: number, angle: number) {
    const d = el(element), [c, c2] = palette(element);
    const geo = new THREE.RingGeometry(radius * 0.45, radius, 32, 1, -Math.PI / 2 - angle / 2, angle).rotateX(-Math.PI / 2);
    const m = this.fadeMesh(geo, c), m2 = this.fadeMesh(geo, C('#ffffff'));
    const g = new THREE.Group(); g.add(m, m2); g.position.set(x, 1.1, z);
    m2.scale.setScalar(0.85); m2.position.y = 0.05;
    this.fx(0.3, g, (k) => {
      g.rotation.y = dir + Math.PI + (k - 0.5) * 0.9;
      g.scale.setScalar(0.65 + k * 0.45);
      m.material.opacity = 1 - k; m2.material.opacity = (1 - k) * 0.6;
    }, () => geo.dispose());
    for (let i = 0; i < this.particles.count(30); i++) {
      const a = dir + R(angle / 2), r = radius * (0.5 + Math.random() * 0.5);
      mote(this.particles, d.styles[0], x + Math.sin(a) * r, 1 + R(0.3), z + Math.cos(a) * r, c, c2, Math.sin(a) * 3, 0, Math.cos(a) * 3, 1.2);
    }
  }

  gather(fighter: number, a: string, b: string, dur: number) {
    const f = this.world?.fighters.find((q) => q.id === fighter);
    if (!f) return;
    const A = this.getBody(a), B = this.getBody(b), P = this.particles;
    const g = new THREE.Group(); g.add(A.obj, B.obj);
    this.fx(dur, g, (k, dt) => {
      const fx = Math.sin(f.facing), fz = Math.cos(f.facing);
      const cx = f.x + fx * 1.1, cz = f.z + fz * 1.1;
      const spread = 2.4 * (1 - k * k), swirl = k * 7;
      [[A, a, 1], [B, b, -1]].forEach(([body, id, sign]) => {
        const s = sign as number, bd = body as Body;
        const side = Math.cos(swirl) * spread * s;
        bd.obj.position.set(cx + fz * side, 1.5 + Math.sin(swirl) * spread * 0.45 * s, cz - fx * side);
        bd.obj.scale.setScalar(0.6 + k * 0.9);
        bd.update(this.time);
        const def = el(id as string), [c, c2] = palette(id as string);
        trail(P, def.styles[0], bd.obj.position.x, bd.obj.position.y, bd.obj.position.z, c, c2, 1, dt);
      });
    }, () => {
      this.release(a, A); this.release(b, B);
      const x = f.x + Math.sin(f.facing) * 1.1, z = f.z + Math.cos(f.facing) * 1.1;
      this.burst(x, 1.5, z, a, 1.8); this.burst(x, 1.5, z, b, 1.8);
      this.ring(x, z, '#ffffff', 3, 0.4, 1.5);
      this.shake(0.3);
    });
    this.castCircle(fighter, a, dur + 0.2);
    this.castCircle(fighter, b, dur + 0.2);
  }

  castCircle(fighter: number, element: string, dur: number) {
    const f = this.world?.fighters.find((q) => q.id === fighter);
    if (!f) return;
    const [c, c2] = palette(element), P = this.particles, style = el(element).styles[0];
    const m = this.fadeMesh(GEO.groundPlane, c, { map: runeTexture() });
    const spinDir = Math.random() < 0.5 ? 1 : -1;
    this.fx(dur, m, (k, dt) => {
      m.position.set(f.x, 0.07 + Math.random() * 0.02, f.z);
      m.scale.setScalar(f.scale * 2 * Math.min(1, k * 5));
      m.rotation.y = k * 5 * spinDir;
      m.material.opacity = k > 0.75 ? (1 - k) * 4 : 1;
      /* energy spiralling inward */
      for (let i = 0; i < P.count(dt * 45); i++) {
        const a = Math.random() * 6.28, r = 2 * f.scale;
        mote(P, style, f.x + Math.cos(a) * r, 0.2 + Math.random() * 2.4, f.z + Math.sin(a) * r, c, c2, -Math.cos(a) * 5, 0.5, -Math.sin(a) * 5, 0.7);
      }
    });
  }

  muzzle(x: number, y: number, z: number, element: string) {
    const d = el(element);
    d.styles.slice(0, 2).forEach((s, i) => { const [c, c2] = palette(element, i); splash(this.particles, s, x, y, z, c, c2, 0.45); });
    this.light(x, y, z, C(d.color), 9);
  }

  text(x: number, y: number, z: number, str: string, color: string, big = false) {
    if (!this.opts.numbers && /^\d/.test(str)) return;
    if (this.texts.length > 40) { const old = this.texts.shift()!; old.el.remove(); this.textPool.push(old.el); }
    const d = this.textPool.pop() ?? document.createElement('div');
    d.className = 'float-text' + (big ? ' big' : '');
    d.textContent = str;
    d.style.color = color;
    this.overlay.appendChild(d);
    this.texts.push({ el: d, p: new THREE.Vector3(x, y, z), t: 0, dur: big ? 1.3 : 0.8 });
  }

  shake(n: number) { if (this.opts.shake) this.shakeAmt = Math.min(1.2, Math.max(this.shakeAmt, n)); }

  flash(color: string, alpha: number) {
    this.flashEl.style.background = color;
    this.flashEl.style.opacity = String(Math.max(Number(this.flashEl.style.opacity) || 0, this.opts.shake ? alpha : alpha * 0.4));
  }

  /* ---------- live entities ---------- */
  private getBody(element: string): Body {
    const b = this.pool.get(element)?.pop() ?? buildBody(element);
    b.obj.rotation.set(0, 0, 0);
    b.obj.scale.setScalar(1);
    return b;
  }
  private release(element: string, b: Body) {
    this.root.remove(b.obj);
    let arr = this.pool.get(element);
    if (!arr) this.pool.set(element, (arr = []));
    if (arr.length < 16) arr.push(b);
  }

  private syncProjectile(p: Projectile, dt: number) {
    let v = this.projs.get(p.id);
    if (!v) {
      const body = p.wave ? buildWave(p.element, p.radius) : this.getBody(p.element);
      this.root.add(body.obj);
      v = { body, key: p.wave ? '' : p.element, lastX: p.x, lastZ: p.z, seen: 0, styles: el(p.element).styles };
      this.projs.set(p.id, v);
    }
    v.seen = this.frame;
    const o = v.body.obj;
    o.position.set(p.x, p.y, p.z);
    o.rotation.y = Math.atan2(p.dx, p.dz);
    v.body.update(this.time + p.id);
    const P = this.particles;
    if (p.wave) {
      for (let i = 0; i < P.count(dt * 120); i++) {
        const s = R(p.radius), idx = Math.random() < 0.65 || v.styles.length < 2 ? 0 : 1;
        const [c, c2] = palette(p.element, idx);
        mote(P, v.styles[idx], p.x + p.dz * s - p.dx * Math.abs(s) * 0.25, Math.random() * 1.6, p.z - p.dx * s - p.dz * Math.abs(s) * 0.25, c, c2, p.dx * 3, 1, p.dz * 3, 1.2);
      }
    } else {
      o.scale.setScalar(p.size);
      const mx = (v.lastX + p.x) / 2, mz = (v.lastZ + p.z) / 2;
      v.styles.slice(0, 3).forEach((st, i) => {
        const [c, c2] = palette(p.element, i);
        const k = p.size * (i ? 0.7 : 1);
        trail(P, st, p.x, p.y, p.z, c, c2, k, dt * (i ? 0.6 : 0.8));
        trail(P, st, mx, p.y, mz, c, c2, k * 0.8, dt * 0.35);
      });
      if (v.styles.includes('lightning') && Math.random() < dt * 14) this.lightning(p.x, p.y, p.z, p.x + R(1.8), p.y + R(1.2), p.z + R(1.8), el(p.element).color);
      if (v.styles.includes('time') && Math.random() < dt * 14) this.ring(p.x, p.z, el(p.element).color, 0.8 * p.size, 0.35, p.y);
    }
    v.lastX = p.x; v.lastZ = p.z;
  }

  private buildZone(z: Zone): ZoneView {
    const d = el(z.element), [c, c2] = palette(z.element), P = this.particles;
    const g = new THREE.Group();
    const circle = this.fadeMesh(GEO.groundPlane, c, { map: runeTexture() });
    circle.position.y = 0.05;
    const fill = this.fadeMesh(GEO.disc, c, { additive: !d.styles.includes('shadow') });
    fill.position.y = 0.04;
    g.add(circle, fill);
    const extra: ((z: Zone, t: number, dt: number) => void)[] = [];
    const style = (i: number) => d.styles[i % d.styles.length];
    const emit = (zz: Zone, dt: number, rate: number, fn: (a: number, r: number, i: number) => void) => {
      const n = P.count(dt * rate);
      for (let i = 0; i < n; i++) fn(Math.random() * 6.28, Math.sqrt(Math.random()) * zz.radius, i);
    };
    if (z.kind === 'field') {
      extra.push((zz, _t, dt) => emit(zz, dt, 14 * zz.radius, (a, r, i) => {
        const [x, y] = palette(z.element, i);
        mote(P, style(i), zz.x + Math.cos(a) * r, 0.15 + Math.random() * 0.6, zz.z + Math.sin(a) * r, x, y, R(0.6), Math.random() * 1.5, R(0.6), 1.6);
      }));
      if (d.styles.includes('ice')) extra.push((zz, _t, dt) => emit(zz, dt, 40, (a, r) => P.emit({ x: zz.x + Math.cos(a) * r, y: 4 + Math.random(), z: zz.z + Math.sin(a) * r, vx: 4, vy: -5, color: C('#ffffff'), life: 0.8, size: 0.22, end: 0.2 })));
      if (d.styles.includes('time')) {
        const dome = this.fadeMesh(GEO.lowSphere, c2);
        dome.material.wireframe = true;
        const hand = this.fadeMesh(GEO.box, c);
        g.add(dome, hand);
        extra.push((zz, t) => {
          dome.scale.setScalar(zz.radius); dome.rotation.y = t * 0.3; dome.material.opacity = 0.25;
          hand.scale.set(0.1, 0.05, zz.radius * 0.9);
          hand.rotation.y = -t * 0.8;
          hand.position.set(Math.sin(-t * 0.8) * zz.radius * 0.45, 0.12, Math.cos(-t * 0.8) * zz.radius * 0.45);
        });
      }
    } else if (z.kind === 'tornado') {
      const rings: THREE.Mesh[] = [];
      for (let i = 0; i < 7; i++) {
        const m = new THREE.Mesh(GEO.torus, additiveMat(i % 2 ? c2 : c, 0.55));
        m.rotation.x = Math.PI / 2;
        g.add(m); rings.push(m);
      }
      const funnel = new THREE.Mesh(new THREE.CylinderGeometry(1, 0.25, 1, 20, 4, true), energyMat(c, c2, 0.08, 0.32));
      g.add(funnel);
      extra.push((zz, t, dt) => {
        rings.forEach((m, i) => {
          const k = (i + 1) / 7, s = zz.radius * (0.2 + k * 0.65);
          m.position.set(Math.sin(t * 7 + i) * 0.18, k * 4.2, Math.cos(t * 6 + i * 1.7) * 0.18);
          m.scale.set(s, s, 3);
        });
        funnel.position.y = 2.2; funnel.scale.set(zz.radius * 0.8, 4.4, zz.radius * 0.8); funnel.rotation.y = -t * 8;
        emit(zz, dt, 110, (_a, _r, i) => {
          const h = Math.random() * 4.5, r = zz.radius * (0.2 + h / 6), a = Math.random() * 6.28;
          const [x, y] = palette(z.element, i);
          mote(P, style(i), zz.x + Math.cos(a) * r, h, zz.z + Math.sin(a) * r, x, y, -Math.sin(a) * 9, 2, Math.cos(a) * 9, 1.1);
        });
        if (d.styles.includes('lightning') && Math.random() < dt * 9) this.lightning(zz.x + R(2), 5, zz.z + R(2), zz.x + R(3), 0.1, zz.z + R(3), d.color);
      });
    } else if (z.kind === 'singularity') {
      const core = new THREE.Mesh(GEO.sphere, energyMat(C('#000000'), C('#08001a'), 0.05));
      const halo = new THREE.Mesh(GEO.sphere, energyMat(c, c2, 0.15, 0.35));
      const rings = [0, 1, 2].map((i) => { const m = new THREE.Mesh(GEO.torus, additiveMat(i === 1 ? c2 : c, 0.9)); g.add(m); return m; });
      g.add(core, halo);
      extra.push((zz, t, dt) => {
        const k = zz.t / zz.dur, s = 0.6 + k * 0.9 - (k > 0.88 ? (k - 0.88) * 12 : 0);
        core.position.y = halo.position.y = 2;
        core.scale.setScalar(Math.max(0.05, s));
        halo.scale.setScalar(Math.max(0.05, s * 1.35));
        rings.forEach((m, i) => { m.position.y = 2; m.scale.setScalar(Math.max(0.1, s * (1.8 + i * 0.5))); m.rotation.set(1.2 + i * 0.5 + Math.sin(t + i), t * (2 + i), t * 3); });
        emit(zz, dt, 150, (a, _r, i) => {
          const r = zz.radius * (0.6 + Math.random() * 0.5), y = Math.random() * 3.5;
          P.emit({ x: zz.x + Math.cos(a) * r, y, z: zz.z + Math.sin(a) * r, vx: -Math.cos(a) * r * 1.7 - Math.sin(a) * 4, vy: (2 - y) * 1.6, vz: -Math.sin(a) * r * 1.7 + Math.cos(a) * 4, color: i % 2 ? c : c2, life: 0.55, size: 0.45, end: 0.05, shape: i % 3 === 0 ? SHAPE.star : SHAPE.glow });
        });
        if (Math.random() < dt * 2.5) this.ring(zz.x, zz.z, d.color2, zz.radius * 0.4, 0.4, 2);
      });
    } else if (z.kind === 'trap') {
      const bud = new THREE.Mesh(GEO.ico, solidMat(c, 0.6));
      g.add(bud);
      extra.push((zz, t, dt) => {
        bud.position.y = 0.3 + Math.sin(t * 3) * 0.08;
        bud.scale.setScalar(0.28);
        bud.rotation.y = t;
        emit(zz, dt, 7, (a, r) => mote(P, style(0), zz.x + Math.cos(a) * r, 0.1, zz.z + Math.sin(a) * r, c, c2, 0, 0.5, 0, 0.8));
      });
    } else if (z.kind === 'bladestorm') {
      const blades: THREE.Mesh[] = [];
      for (let i = 0; i < 12; i++) {
        const m = new THREE.Mesh(GEO.octa, solidMat(i % 3 ? C('#d8e4f4') : c, 0.3, 0.95, 0.2));
        m.scale.set(0.09, 0.22, 0.75);
        g.add(m); blades.push(m);
      }
      extra.push((zz, t, dt) => {
        blades.forEach((m, i) => {
          const a = t * (5 + (i % 3)) + (i / 12) * 6.28, r = zz.radius * (0.45 + (i % 3) * 0.24);
          m.position.set(Math.cos(a) * r, 0.6 + (i % 3) * 0.55, Math.sin(a) * r);
          m.rotation.set(0, -a, t * 12);
        });
        emit(zz, dt, 60, (a) => mote(P, style(Math.random() < 0.5 ? 0 : 1), zz.x + Math.cos(a) * zz.radius * 0.8, 0.5 + Math.random() * 1.5, zz.z + Math.sin(a) * zz.radius * 0.8, c, c2, -Math.sin(a) * 8, 0, Math.cos(a) * 8, 0.6));
      });
    }
    this.root.add(g);
    return {
      obj: g,
      seen: 0,
      update: (zz, t, dt) => {
        g.position.set(zz.x, 0, zz.z);
        const fade = Math.min(1, zz.t * 5) * Math.min(1, (zz.dur - zz.t) * 2.5);
        circle.scale.setScalar(zz.radius);
        fill.scale.setScalar(zz.radius);
        circle.rotation.y = t * 0.7;
        circle.material.opacity = 0.75 * fade;
        fill.material.opacity = (zz.kind === 'trap' ? 0.08 : 0.17) * fade * (1 + Math.sin(t * 6) * 0.25);
        for (const fn of extra) fn(zz, t, dt);
      },
    };
  }

  update(dt: number, camera: THREE.Camera, width: number, height: number) {
    this.time += dt;
    this.frame++;
    const w = this.world;
    if (w) {
      for (const p of w.projectiles) this.syncProjectile(p, dt);
      for (const z of w.zones) {
        let v = this.zones.get(z.id);
        if (!v) { v = this.buildZone(z); this.zones.set(z.id, v); }
        v.seen = this.frame;
        v.update(z, this.time, dt);
      }
    }
    for (const [id, v] of this.projs) if (v.seen !== this.frame) {
      if (v.key) this.release(v.key, v.body);
      else { this.root.remove(v.body.obj); (v.body.obj.children[0] as THREE.Mesh).geometry.dispose(); }
      this.projs.delete(id);
    }
    for (const [id, v] of this.zones) if (v.seen !== this.frame) {
      this.remove({ t: 0, dur: 0, obj: v.obj });
      this.zones.delete(id);
    }
    /* effects may spawn more effects while updating */
    const list = this.effects;
    this.effects = [];
    const alive: Effect[] = [];
    for (const e of list) {
      e.t += dt;
      if (e.t >= e.dur) { this.remove(e); continue; }
      e.update?.(e.t / e.dur, dt);
      alive.push(e);
    }
    this.effects = alive.concat(this.effects);

    for (const b of this.bolts) {
      if (!b.mesh.visible) continue;
      b.t += dt; b.re += dt;
      if (b.t >= b.dur) { b.mesh.visible = false; continue; }
      if (b.re > 0.045) { b.re = 0; b.regen(); }
      b.mesh.material.opacity = 1 - b.t / b.dur;
    }
    for (const s of this.lights) { s.v *= Math.exp(-dt * 7); s.l.intensity = s.v; }
    let dirty = false;
    for (let i = 0; i < 180; i++) {
      const d = this.debrisData[i];
      if (d.t > 1.6) continue;
      dirty = true;
      d.t += dt; d.vy -= 20 * dt;
      d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt;
      if (d.y < 0.08) { d.y = 0.08; d.vy *= -0.35; d.vx *= 0.7; d.vz *= 0.7; }
      this.dummy.position.set(d.x, d.y, d.z);
      this.dummy.rotation.set(d.x * 3, d.z * 3, d.t * 2);
      this.dummy.scale.setScalar(d.t > 1.6 ? 0 : d.s * Math.min(1, (1.6 - d.t) * 3));
      this.dummy.updateMatrix();
      this.debris.setMatrixAt(i, this.dummy.matrix);
    }
    if (dirty) this.debris.instanceMatrix.needsUpdate = true;
    this.particles.update(dt);
    this.shakeAmt *= Math.exp(-dt * 6);

    const fo = Number(this.flashEl.style.opacity) || 0;
    if (fo > 0) this.flashEl.style.opacity = String(fo < 0.01 ? 0 : fo * Math.exp(-dt * 7));

    const v = new THREE.Vector3();
    for (let i = this.texts.length - 1; i >= 0; i--) {
      const t = this.texts[i];
      t.t += dt;
      if (t.t >= t.dur) { t.el.remove(); this.textPool.push(t.el); this.texts.splice(i, 1); continue; }
      v.copy(t.p); v.y += t.t * 1.2;
      v.project(camera);
      t.el.style.transform = `translate(${((v.x + 1) / 2) * width}px, ${((1 - v.y) / 2) * height}px) translate(-50%,-50%) scale(${t.t < 0.12 ? 1.6 - t.t * 5 : 1})`;
      t.el.style.opacity = String(v.z > 1 ? 0 : Math.min(1, (t.dur - t.t) * 3));
    }
  }

  dispose() {
    for (const e of this.effects) this.remove(e);
    this.effects = [];
    for (const [, v] of this.zones) this.remove({ t: 0, dur: 0, obj: v.obj });
    this.zones.clear();
    this.particles.dispose();
    this.debris.dispose();
    for (const b of this.bolts) { b.mesh.geometry.dispose(); b.mesh.material.dispose(); }
    this.texts.forEach((t) => t.el.remove());
  }
}
