// Procedural anime-style hero models (toon shading + ink outlines) and the procedural pose animator
import * as THREE from 'three';
import type { HeroId } from '../heroData';

const GRAD = (() => {
  const d = new Uint8Array([85, 85, 100, 255, 170, 170, 180, 255, 255, 255, 255, 255]);
  const t = new THREE.DataTexture(d, 3, 1, THREE.RGBAFormat);
  t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; return t;
})();

export class Builder {
  mats = new Map<string, THREE.Material>();
  all: THREE.Material[] = [];
  outline = new THREE.MeshBasicMaterial({ color: 0x0a0a16, side: THREE.BackSide });
  constructor() { this.all.push(this.outline); }
  toon(color: number, emissive = 0): THREE.MeshToonMaterial {
    const k = color + ':' + emissive;
    let m = this.mats.get(k) as THREE.MeshToonMaterial;
    if (!m) { m = new THREE.MeshToonMaterial({ color, gradientMap: GRAD, emissive, emissiveIntensity: emissive ? 0.6 : 0 }); this.mats.set(k, m); this.all.push(m); }
    return m;
  }
  glow(color: number): THREE.MeshBasicMaterial {
    const k = 'g' + color;
    let m = this.mats.get(k) as THREE.MeshBasicMaterial;
    if (!m) { m = new THREE.MeshBasicMaterial({ color }); this.mats.set(k, m); this.all.push(m); }
    return m;
  }
  addGlow(color: number): THREE.MeshBasicMaterial {
    const k = 'a' + color;
    let m = this.mats.get(k) as THREE.MeshBasicMaterial;
    if (!m) { m = new THREE.MeshBasicMaterial({ color, blending: THREE.AdditiveBlending, transparent: true, opacity: 0.85, depthWrite: false }); this.mats.set(k, m); this.all.push(m); }
    return m;
  }
  mk(geo: THREE.BufferGeometry, mat: THREE.Material, parent: THREE.Object3D, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1, outline = true): THREE.Mesh {
    const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.scale.set(sx, sy, sz); m.castShadow = true;
    if (outline && !(mat instanceof THREE.MeshBasicMaterial)) {
      const o = new THREE.Mesh(geo, this.outline); o.scale.setScalar(1.07); m.add(o);
    }
    parent.add(m); return m;
  }
  dispose() { this.all.forEach((m) => m.dispose()); }
}

export interface Rig {
  root: THREE.Group; body: THREE.Group; torso: THREE.Group; head: THREE.Group;
  armL: THREE.Group; armR: THREE.Group; foreL: THREE.Group; foreR: THREE.Group; handL: THREE.Group; handR: THREE.Group;
  legL: THREE.Group; legR: THREE.Group; shinL: THREE.Group; shinR: THREE.Group;
  extras: Record<string, THREE.Object3D>;
  b: Builder; scale: number;
  tick: (t: number, speed: number, flying: number) => void;
  geos: THREE.BufferGeometry[];
}

export interface Opts {
  scale: number; cw?: number; cd?: number; limb?: number; legLimb?: number; head?: number; shoulder?: number;
  skin: number; top: number; bottom: number; boots: number; gloves: number; belt?: number; forearm?: number;
  bareTorso?: boolean; bareArms?: boolean; bareLegs?: boolean; shorts?: number;
  cowl?: number; eye?: number; eyeGlow?: boolean; hair?: { color: number; kind: 'short' | 'long' | 'pony' };
  helmet?: number; faceplate?: number; visor?: number; noFace?: boolean;
}

const sph = (r: number, w = 14, h = 10) => new THREE.SphereGeometry(r, w, h);
const cap = (r: number, l: number) => new THREE.CapsuleGeometry(r, l, 4, 10);

export function buildHumanoid(o: Opts): Rig {
  const b = new Builder();
  const cw = o.cw ?? 1, cd = o.cd ?? 1, lm = o.limb ?? 1, ll = o.legLimb ?? 1, hs = o.head ?? 1, sh = o.shoulder ?? 1;
  const root = new THREE.Group();
  const body = new THREE.Group(); body.position.y = 0.92; root.add(body);
  const T = (c: number) => b.toon(c);
  // pelvis
  b.mk(new THREE.CylinderGeometry(0.2 * cw, 0.18 * cw, 0.2, 12), T(o.bareLegs && o.shorts ? o.shorts : o.bottom), body, 0, -0.02, 0, 1, 1, 0.78);
  // torso
  const torso = new THREE.Group(); torso.position.y = 0.08; body.add(torso);
  const chestMat = T(o.bareTorso ? o.skin : o.top);
  b.mk(new THREE.CylinderGeometry(0.27 * cw, 0.19 * cw, 0.56, 14), chestMat, torso, 0, 0.3, 0, 1, 1, 0.62 * cd);
  b.mk(new THREE.CylinderGeometry(0.18 * cw, 0.18 * cw, 0.14, 12), T(o.bareTorso ? o.skin : o.top), torso, 0, 0.02, 0, 1, 1, 0.65 * cd);
  if (o.belt !== undefined) b.mk(new THREE.CylinderGeometry(0.2 * cw, 0.2 * cw, 0.06, 14), T(o.belt), torso, 0, 0.0, 0, 1, 1, 0.7 * cd);
  // neck + head
  b.mk(new THREE.CylinderGeometry(0.06 * hs, 0.07 * hs, 0.1, 8), T(o.skin), torso, 0, 0.6, 0, 1, 1, 1, false);
  const head = new THREE.Group(); head.position.set(0, 0.64, 0); torso.add(head);
  const hr = 0.135 * hs;
  const skull = b.mk(sph(hr, 18, 14), T(o.helmet ?? o.skin), head, 0, hr * 1.05, 0, 0.95, 1.08, 1);
  void skull;
  const eyes: THREE.Mesh[] = [];
  if (!o.noFace) {
    const ec = o.eye ?? 0x222233;
    for (const s of [-1, 1]) {
      const white = b.mk(new THREE.BoxGeometry(0.05 * hs, 0.032 * hs, 0.01), o.faceplate || o.visor ? b.glow(o.visor ?? 0xffffff) : b.glow(0xffffff), head, s * 0.05 * hs, hr * 1.2, hr * 0.93, 1, 1, 1, false);
      white.rotation.z = -s * 0.2;
      if (!o.faceplate && !o.visor) { const p = b.mk(new THREE.BoxGeometry(0.026 * hs, 0.028 * hs, 0.012), b.glow(ec), head, s * 0.05 * hs, hr * 1.2, hr * 0.95, 1, 1, 1, false); eyes.push(p); } else eyes.push(white);
    }
    if (!o.faceplate && !o.visor && !o.helmet) b.mk(new THREE.BoxGeometry(0.05 * hs, 0.008, 0.01), b.glow(0x5a2a2a), head, 0, hr * 0.72, hr * 0.94, 1, 1, 1, false);
  }
  if (o.faceplate) {
    const fg = new THREE.SphereGeometry(hr * 1.05, 16, 12, Math.PI / 2 - 0.85, 1.7, 0.45, 1.9);
    const fp = b.mk(fg, T(o.faceplate), head, 0, hr * 1.05, 0, 0.95, 1.08, 1);
    fp.name = 'faceplate';
  }
  if (o.cowl !== undefined) {
    const cg = new THREE.SphereGeometry(hr * 1.08, 18, 12, 0, Math.PI * 2, 0, 1.78);
    const cm = b.mk(cg, T(o.cowl), head, 0, hr * 1.05, 0, 0.95, 1.08, 1); cm.rotation.x = -0.4;
  }
  if (o.hair) {
    const hc = T(o.hair.color);
    const hg = new THREE.SphereGeometry(hr * 1.1, 16, 12, 0, Math.PI * 2, 0, 1.7);
    const hm = b.mk(hg, hc, head, 0, hr * 1.08, 0, 0.97, 1.08, 1.02); hm.rotation.x = -0.45;
    if (o.hair.kind === 'long') b.mk(new THREE.BoxGeometry(hr * 2.1, 0.4, 0.09), hc, head, 0, hr * 0.2, -hr * 0.85);
    if (o.hair.kind === 'pony') {
      const pony = new THREE.Group(); pony.position.set(0, hr * 1.3, -hr * 0.95); head.add(pony);
      b.mk(cap(0.045, 0.3), hc, pony, 0, -0.17, -0.03).rotation.x = 0.15;
      b.mk(cap(0.05, 0.14), hc, pony, 0, -0.38, -0.02);
      b.mk(new THREE.BoxGeometry(hr * 2, 0.2, 0.08), hc, head, 0, hr * 0.4, -hr * 0.9);
      (head as any).pony = pony;
    }
  }
  // shoulders / arms
  const mkArm = (side: number) => {
    const arm = new THREE.Group(); arm.position.set(side * 0.3 * cw, 0.5, 0); torso.add(arm);
    b.mk(sph(0.095 * sh * lm, 12, 10), T(o.bareArms ? o.skin : o.top), arm, 0, 0, 0);
    b.mk(cap(0.068 * lm, 0.2), T(o.bareArms ? o.skin : o.top), arm, 0, -0.18, 0);
    const fore = new THREE.Group(); fore.position.y = -0.36; arm.add(fore);
    b.mk(sph(0.058 * lm, 10, 8), T(o.bareArms ? o.skin : o.top), fore, 0, 0, 0, 1, 1, 1, false);
    b.mk(cap(0.06 * lm, 0.2), T(o.forearm ?? o.gloves), fore, 0, -0.17, 0);
    const hand = new THREE.Group(); hand.position.y = -0.36; fore.add(hand);
    b.mk(sph(0.07 * lm, 10, 8), T(o.gloves), hand, 0, -0.02, 0);
    return { arm, fore, hand };
  };
  const L = mkArm(1), R = mkArm(-1);
  // legs
  const mkLeg = (side: number) => {
    const leg = new THREE.Group(); leg.position.set(side * 0.11 * cw, -0.05, 0); body.add(leg);
    b.mk(cap(0.095 * ll, 0.28), T(o.bareLegs ? o.skin : o.bottom), leg, 0, -0.23, 0);
    const shin = new THREE.Group(); shin.position.y = -0.46; leg.add(shin);
    b.mk(sph(0.08 * ll, 10, 8), T(o.bareLegs ? o.skin : o.bottom), shin, 0, 0, 0, 1, 1, 1, false);
    b.mk(cap(0.075 * ll, 0.3), T(o.bareLegs ? o.skin : o.bottom), shin, 0, -0.22, 0);
    b.mk(new THREE.CylinderGeometry(0.085 * ll, 0.075 * ll, 0.26, 10), T(o.boots), shin, 0, -0.3, 0);
    b.mk(new THREE.BoxGeometry(0.13 * ll, 0.09, 0.3 * ll), T(o.boots), shin, 0, -0.42, 0.06 * ll);
    return { leg, shin };
  };
  const lL = mkLeg(1), lR = mkLeg(-1);
  if (o.shorts && o.bareLegs) { for (const s of [-1, 1]) b.mk(new THREE.CylinderGeometry(0.115 * ll * cw, 0.13 * ll * cw, 0.3, 10), T(o.shorts), body, s * 0.11 * cw, -0.2, 0, 1, 1, 1); }

  root.scale.setScalar(o.scale);
  const rig: Rig = {
    root, body, torso, head, armL: L.arm, armR: R.arm, foreL: L.fore, foreR: R.fore, handL: L.hand, handR: R.hand,
    legL: lL.leg, legR: lR.leg, shinL: lL.shin, shinR: lR.shin, extras: { eyes: eyes[0] as any }, b, scale: o.scale,
    tick: () => { /* replaced per hero */ }, geos: [],
  };
  (rig as any).eyeMeshes = eyes;
  const pony = (head as any).pony as THREE.Group | undefined;
  rig.tick = (t, speed) => { if (pony) pony.rotation.x = 0.2 + Math.sin(t * 5) * 0.12 * Math.min(1, speed / 6) + Math.sin(t * 1.4) * 0.05; };
  return rig;
}

const star = (r: number) => {
  const s = new THREE.Shape(); const n = 5;
  for (let i = 0; i < n * 2; i++) { const a = (i / (n * 2)) * Math.PI * 2 + Math.PI / 2; const rr = i % 2 ? r * 0.42 : r; const x = Math.cos(a) * rr, y = Math.sin(a) * rr; i ? s.lineTo(x, y) : s.moveTo(x, y); }
  return new THREE.ShapeGeometry(s);
};

export function buildShield(b: Builder, r = 0.42): THREE.Group {
  const g = new THREE.Group();
  const ring = (rad: number, mat: THREE.Material, z: number) => { const m = b.mk(new THREE.CylinderGeometry(rad, rad, 0.05, 28), mat, g, 0, 0, z, 1, 1, 1, false); m.rotation.x = Math.PI / 2; };
  ring(r, b.toon(0xd01c2c), 0); ring(r * 0.78, b.toon(0xf4f4f4), 0.012); ring(r * 0.58, b.toon(0xd01c2c), 0.022); ring(r * 0.4, b.toon(0x1c4fb8), 0.032);
  const st = b.mk(star(r * 0.34), b.glow(0xffffff), g, 0, 0, 0.06, 1, 1, 1, false);
  void st;
  const rim = new THREE.Mesh(new THREE.TorusGeometry(r, 0.018, 6, 28), b.toon(0xcfd6e0)); g.add(rim);
  return g;
}

export function buildHammer(b: Builder, scale = 1): THREE.Group {
  const g = new THREE.Group();
  const handle = b.mk(new THREE.CylinderGeometry(0.025, 0.028, 0.5, 8), b.toon(0x5a3a22), g, 0, 0.2, 0);
  void handle;
  b.mk(new THREE.BoxGeometry(0.34, 0.17, 0.17), b.toon(0xaab4c4), g, 0, 0.5, 0);
  b.mk(new THREE.BoxGeometry(0.36, 0.05, 0.19), b.toon(0x6a7488), g, 0, 0.5, 0);
  b.mk(new THREE.BoxGeometry(0.03, 0.18, 0.18), b.toon(0xd8dfe9), g, 0.12, 0.5, 0, 1, 1, 1, false);
  b.mk(new THREE.SphereGeometry(0.03, 8, 6), b.toon(0xb8860b), g, 0, -0.06, 0, 1, 1, 1, false);
  g.scale.setScalar(scale);
  return g;
}

function flame(b: Builder, color: number, len: number, w: number) {
  const g = new THREE.Group();
  const c = new THREE.Mesh(new THREE.ConeGeometry(w, len, 8, 1, true), b.addGlow(color)); c.position.y = -len / 2; c.rotation.x = Math.PI; g.add(c);
  const c2 = new THREE.Mesh(new THREE.ConeGeometry(w * 0.5, len * 0.7, 8, 1, true), b.addGlow(0xffffff)); c2.position.y = -len * 0.35; c2.rotation.x = Math.PI; g.add(c2);
  g.visible = false; return g;
}

export function buildHero(id: HeroId): Rig {
  switch (id) {
    case 'ironman': {
      const rig = buildHumanoid({ scale: 1, cw: 1.02, skin: 0xd6a37a, top: 0xc8101e, bottom: 0xb30d1c, boots: 0xe0b030, gloves: 0xe0b030, forearm: 0xe0b030, helmet: 0xc8101e, faceplate: 0xe0b030, visor: 0xbff4ff, belt: 0xe0b030, shoulder: 1.15 });
      const b = rig.b;
      const rg = b.mk(new THREE.CylinderGeometry(0.06, 0.06, 0.03, 16), b.glow(0xc8f6ff), rig.torso, 0, 0.42, 0.17, 1, 1, 1, false); rg.rotation.x = Math.PI / 2;
      const rr = b.mk(new THREE.TorusGeometry(0.075, 0.015, 8, 18), b.toon(0xe0b030), rig.torso, 0, 0.42, 0.165, 1, 1, 1, false);
      void rr; rig.extras.reactor = rg;
      b.mk(new THREE.BoxGeometry(0.2, 0.1, 0.05), b.toon(0xe0b030), rig.torso, 0, 0.22, 0.12, 1, 1, 1);
      b.mk(new THREE.BoxGeometry(0.06, 0.38, 0.16), b.toon(0xe0b030), rig.torso, 0.12, 0.3, 0.13, 1, 1, 1, false);
      b.mk(new THREE.BoxGeometry(0.06, 0.38, 0.16), b.toon(0xe0b030), rig.torso, -0.12, 0.3, 0.13, 1, 1, 1, false);
      for (const [h, k] of [[rig.handL, 'L'], [rig.handR, 'R']] as const) {
        const pm = b.mk(new THREE.SphereGeometry(0.05, 10, 8), b.glow(0xc8f6ff), h, 0, -0.07, 0.0, 1, 0.5, 1, false); rig.extras['palm' + k] = pm;
        const f = flame(b, 0x7fd8ff, 0.5, 0.07); f.position.y = -0.08; h.add(f); rig.extras['hflame' + k] = f;
      }
      for (const [s, k] of [[rig.shinL, 'L'], [rig.shinR, 'R']] as const) {
        const f = flame(b, 0x7fd8ff, 0.8, 0.09); f.position.set(0, -0.46, 0); s.add(f); rig.extras['fflame' + k] = f;
        b.mk(new THREE.CylinderGeometry(0.04, 0.04, 0.02, 10), b.glow(0xc8f6ff), s, 0, -0.455, 0, 1, 1, 1, false);
      }
      rig.tick = (t, _s, fly) => {
        for (const k of ['hflameL', 'hflameR', 'fflameL', 'fflameR']) {
          const f = rig.extras[k]; f.visible = fly > 0.2;
          if (f.visible) { f.scale.set(1, 0.7 + Math.random() * 0.6 + fly * 0.4, 1); }
        }
        (rig.extras.reactor as THREE.Mesh).scale.setScalar(1 + Math.sin(t * 4) * 0.12);
      };
      return rig;
    }
    case 'cap': {
      const rig = buildHumanoid({ scale: 1, cw: 1.04, skin: 0xe3b48f, top: 0x1c46a8, bottom: 0x183c90, boots: 0xb81c2a, gloves: 0xb81c2a, belt: 0x6a4a28, cowl: 0x1c46a8, eye: 0x3a6acc, shoulder: 1.1, hair: undefined });
      const b = rig.b;
      const st = b.mk(star(0.085), b.glow(0xffffff), rig.torso, 0, 0.42, 0.162, 1, 1, 1, false); void st;
      [0.1, 0.15, 0.2, 0.25].forEach((y, i) => b.mk(new THREE.CylinderGeometry(0.205 - y * 0.05, 0.205 - y * 0.05, 0.035, 14), b.toon(i % 2 ? 0xf4f4f4 : 0xd01c2c), rig.torso, 0, y - 0.1, 0, 1, 1, 0.63, false));
      for (const s of [-1, 1]) { const w = b.mk(new THREE.BoxGeometry(0.1, 0.03, 0.04), b.toon(0xffffff), rig.head, s * 0.145, 0.17, 0.01, 1, 1, 1, false); w.rotation.z = s * 0.4; }
      const wA = b.mk(new THREE.BoxGeometry(0.05, 0.06, 0.012), b.toon(0xffffff), rig.head, 0, 0.27, 0.12, 1, 1, 1, false); void wA;
      const shield = buildShield(b, 0.4); rig.extras.shield = shield; rig.foreL.add(shield);
      return rig;
    }
    case 'hulk': {
      const rig = buildHumanoid({ scale: 1.9, cw: 1.55, cd: 1.35, limb: 1.9, legLimb: 1.55, head: 0.78, shoulder: 1.5, skin: 0x3fb54a, top: 0x3fb54a, bottom: 0x3fb54a, boots: 0x3fb54a, gloves: 0x3fb54a, bareTorso: true, bareArms: true, bareLegs: true, shorts: 0x6a3aa0, hair: { color: 0x15151a, kind: 'short' }, eye: 0x9cff7a });
      const b = rig.b;
      for (const s of [-1, 1]) {
        b.mk(sph(0.13, 12, 10), b.toon(0x3fb54a), rig.torso, s * 0.14, 0.42, 0.1, 1, 0.9, 0.7);
        b.mk(sph(0.11, 10, 8), b.toon(0x3fb54a), rig.torso, s * 0.2, 0.62, -0.02, 1, 0.8, 1);
        const br = b.mk(new THREE.BoxGeometry(0.06, 0.015, 0.02), b.toon(0x101010), rig.head, s * 0.05, 0.2, 0.12, 1, 1, 1, false); br.rotation.z = s * 0.4;
      }
      for (const k of [0.22, 0.12, 0.02]) b.mk(new THREE.BoxGeometry(0.2, 0.07, 0.04), b.toon(0x37a342), rig.torso, 0, k + 0.05, 0.1, 1, 1, 1, false);
      b.mk(new THREE.BoxGeometry(0.15, 0.07, 0.1), b.toon(0x3fb54a), rig.head, 0, 0.04, 0.05); // jaw
      rig.extras.rage = b.mk(sph(0.8, 14, 10), b.addGlow(0x6dff6d), rig.body, 0, 0.3, 0, 1, 1.2, 1, false);
      rig.extras.rage.visible = false;
      rig.tick = (t) => { const r = rig.extras.rage; if (r.visible) { r.scale.setScalar(1 + Math.sin(t * 10) * 0.06); } };
      return rig;
    }
    case 'thor': {
      const rig = buildHumanoid({ scale: 1.1, cw: 1.1, cd: 1.05, limb: 1.08, skin: 0xe6b894, top: 0x2c3342, bottom: 0x232832, boots: 0x3a2a20, gloves: 0x3a2a20, forearm: 0xaeb8c8, bareArms: true, belt: 0x6b4a2a, hair: { color: 0xe6c85a, kind: 'long' }, eye: 0x59b8ff, shoulder: 1.15 });
      const b = rig.b;
      for (const s of [-1, 1]) {
        b.mk(new THREE.CylinderGeometry(0.06, 0.06, 0.03, 14), b.toon(0xc0c8d8), rig.torso, s * 0.1, 0.44, 0.15, 1, 1, 1, false).rotation.x = Math.PI / 2;
        const sp = b.mk(new THREE.CylinderGeometry(0.09, 0.07, 0.06, 10), b.toon(0xc0c8d8), rig.torso, s * 0.33, 0.55, 0);
        void sp;
      }
      b.mk(new THREE.BoxGeometry(0.16, 0.13, 0.04), b.toon(0xc9d1e0), rig.head, 0, 0.0, 0.11, 1, 1, 1, false); // beard
      for (const s of [-1, 1]) { const w = b.mk(new THREE.BoxGeometry(0.015, 0.1, 0.02), b.toon(0xc0c8d8), rig.head, s * 0.13, 0.22, 0.04, 1, 1, 1, false); void w; }
      // cape
      const cg = new THREE.PlaneGeometry(0.66, 1.15, 6, 9); cg.translate(0, -0.575, 0);
      const base = Float32Array.from(cg.attributes.position.array as Float32Array);
      const cape = new THREE.Mesh(cg, new THREE.MeshToonMaterial({ color: 0xc8102e, gradientMap: GRAD, side: THREE.DoubleSide }));
      b.all.push(cape.material as THREE.Material); cape.position.set(0, 0.57, -0.17); cape.castShadow = true; rig.torso.add(cape);
      rig.extras.cape = cape;
      const hL = buildHammer(b, 1), hR = buildHammer(b, 1);
      hL.rotation.x = Math.PI / 2; hR.rotation.x = Math.PI / 2; hL.position.y = -0.04; hR.position.y = -0.04;
      rig.handL.add(hL); rig.handR.add(hR); rig.extras.hammerL = hL; rig.extras.hammerR = hR;
      const aura = b.mk(sph(0.9, 12, 8), b.addGlow(0x8fd0ff), rig.body, 0, 0.3, 0, 1, 1.2, 1, false); aura.visible = false; rig.extras.aura = aura;
      rig.tick = (t, speed, fly) => {
        const pos = cg.attributes.position as THREE.BufferAttribute;
        const sp = Math.min(1, speed / 14);
        for (let i = 0; i < pos.count; i++) {
          const x = base[i * 3], y = base[i * 3 + 1]; const f = -y / 1.15;
          const back = f * (0.1 + sp * 0.5 + fly * 0.4);
          pos.setZ(i, -back + Math.sin(t * 4.5 + f * 5 + x * 3) * 0.045 * f * (1 + sp * 2));
          pos.setX(i, x * (1 + f * 0.25 * sp) + Math.sin(t * 3 + f * 4) * 0.03 * f);
        }
        pos.needsUpdate = true; cg.computeVertexNormals();
        if (aura.visible) aura.scale.setScalar(1 + Math.sin(t * 14) * 0.08);
      };
      return rig;
    }
    case 'hawkeye': {
      const rig = buildHumanoid({ scale: 0.98, cw: 0.98, skin: 0xe0ac86, top: 0x4a2a7a, bottom: 0x2c2634, boots: 0x201c28, gloves: 0x201c28, forearm: 0x2c2634, bareArms: true, belt: 0x7a5a2a, hair: { color: 0xc8a050, kind: 'short' }, eye: 0x4a6aa8, shoulder: 1.05 });
      const b = rig.b;
      const mask = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.145, 0.07, 14, 1, true, -1.25, 2.5), new THREE.MeshToonMaterial({ color: 0x5a2f94, gradientMap: GRAD, side: THREE.DoubleSide }));
      b.all.push(mask.material as THREE.Material); mask.position.set(0, 0.19, 0); mask.scale.set(0.95, 1, 1.05); rig.head.add(mask);
      b.mk(new THREE.BoxGeometry(0.03, 0.55, 0.03), b.toon(0x1c1822), rig.torso, 0.08, 0.3, 0.145, 1, 1, 1, false).rotation.z = 0.55;
      b.mk(new THREE.BoxGeometry(0.03, 0.55, 0.03), b.toon(0x1c1822), rig.torso, -0.08, 0.3, 0.145, 1, 1, 1, false).rotation.z = -0.55;
      // quiver
      const q = new THREE.Group(); q.position.set(-0.08, 0.35, -0.2); q.rotation.z = 0.35; q.rotation.x = -0.15; rig.torso.add(q);
      b.mk(new THREE.CylinderGeometry(0.06, 0.05, 0.5, 8), b.toon(0x3a2a1c), q, 0, 0.05, 0);
      for (let i = 0; i < 5; i++) { b.mk(new THREE.CylinderGeometry(0.008, 0.008, 0.22, 4), b.toon(0xd0d0d0), q, (i - 2) * 0.016, 0.38, (i % 2) * 0.02, 1, 1, 1, false); b.mk(new THREE.BoxGeometry(0.03, 0.05, 0.005), b.toon(i % 2 ? 0xf59e0b : 0x9a50e0), q, (i - 2) * 0.016, 0.47, (i % 2) * 0.02, 1, 1, 1, false); }
      // bow
      const bow = new THREE.Group();
      const R = 0.46;
      const bg = new THREE.TorusGeometry(R, 0.022, 6, 22, Math.PI); bg.rotateZ(-Math.PI / 2); bg.rotateY(-Math.PI / 2); bg.scale(1, 1, 0.38); bg.translate(0, 0, -R * 0.38);
      bow.add(new THREE.Mesh(bg, b.toon(0x2a2a34)));
      const bg2 = new THREE.TorusGeometry(R, 0.012, 6, 22, Math.PI); bg2.rotateZ(-Math.PI / 2); bg2.rotateY(-Math.PI / 2); bg2.scale(1.02, 1.0, 0.38); bg2.translate(0, 0, -R * 0.38);
      const lim = new THREE.Mesh(bg2, b.glow(0xf59e0b)); bow.add(lim);
      const string = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, R * 2, 4), b.glow(0xe8e8e8)); string.position.z = -R * 0.38; bow.add(string);
      rig.extras.string = string;
      bow.position.set(0, -0.05, 0); rig.handL.add(bow); rig.extras.bow = bow;
      return rig;
    }
    case 'spiderman': {
      const rig = buildHumanoid({ scale: 0.96, cw: 0.93, cd: 0.94, limb: 0.96, legLimb: 0.98, head: 1.03, skin: 0xe8b890, top: 0xc8101e, bottom: 0x1b3fa8, boots: 0xc8101e, gloves: 0xc8101e, forearm: 0xc8101e, belt: 0x1b3fa8, cowl: 0xc8101e, visor: 0xffffff, shoulder: 1.0 });
      const b = rig.b;
      const dark = b.toon(0x101018);
      const webMat = b.toon(0x2a0a12);
      const web = (x: number, y: number, z: number, w: number, h: number) => b.mk(new THREE.BoxGeometry(w, h, 0.012), webMat, rig.torso, x, y, z, 1, 1, 1, false);
      for (const s of [-1, 1]) {
        for (let i = -1; i <= 1; i++) web(s * (0.09 + i * 0.045), 0.3 + i * 0.05, 0.17, 0.008, 0.1);
        web(s * 0.13, 0.13, 0.15, 0.1, 0.008);
        const shoulderWeb = b.mk(new THREE.BoxGeometry(0.1, 0.008, 0.012), webMat, rig.torso, s * 0.27, 0.5, 0.08, 1, 1, 1, false);
        void shoulderWeb;
      }
      const spider = new THREE.Group(); rig.torso.add(spider);
      b.mk(cap(0.035, 0.075), dark, spider, 0, 0.02, 0.185, 1, 1, 0.5, false);
      b.mk(sph(0.042, 10, 8), dark, spider, 0, 0.1, 0.185, 1, 1, 0.6, false);
      for (const s of [-1, 1]) for (let i = 0; i < 3; i++) {
        const leg = b.mk(new THREE.BoxGeometry(0.11, 0.009, 0.012), dark, spider, s * 0.075, 0.045 + i * 0.024, 0.185, 1, 1, 1, false);
        leg.rotation.z = s * (0.35 + i * 0.25);
      }
      rig.extras.spider = spider;
      for (const [hand, key] of [[rig.foreL, 'L'], [rig.foreR, 'R']] as const) {
        const shooter = b.mk(new THREE.BoxGeometry(0.1, 0.045, 0.09), b.toon(0xb8c0cc), hand, 0, -0.26, 0.075, 1, 1, 1, false);
        void shooter; rig.extras['web' + key] = shooter;
      }
      return rig;
    }
    case 'widow': {
      const rig = buildHumanoid({ scale: 0.96, cw: 0.9, cd: 0.9, limb: 0.9, legLimb: 0.92, head: 0.98, skin: 0xe8bea0, top: 0x16161e, bottom: 0x121218, boots: 0x0c0c10, gloves: 0x0c0c10, belt: 0x6a1a1a, hair: { color: 0xb02a1c, kind: 'pony' }, eye: 0x3a7a5a, shoulder: 0.95 });
      const b = rig.b;
      const bb = b.mk(new THREE.BoxGeometry(0.06, 0.06, 0.02), b.glow(0xe21b1b), rig.torso, 0, 0.0, 0.14, 1, 1, 1, false); bb.rotation.z = Math.PI / 4;
      for (const [f, k] of [[rig.foreL, 'L'], [rig.foreR, 'R']] as const) {
        const band = b.mk(new THREE.CylinderGeometry(0.068, 0.068, 0.05, 10), b.glow(0x59c8ff), f, 0, -0.2, 0, 1, 1, 1, false); rig.extras['band' + k] = band;
      }
      const mkGun = () => {
        const g = new THREE.Group();
        b.mk(new THREE.BoxGeometry(0.045, 0.14, 0.06), b.toon(0x1d1d24), g, 0, -0.1, 0.0);
        b.mk(new THREE.BoxGeometry(0.04, 0.05, 0.16), b.toon(0x2c2c36), g, 0, -0.15, 0.0).rotation.x = Math.PI / 2 - Math.PI / 2;
        b.mk(new THREE.BoxGeometry(0.035, 0.26, 0.04), b.toon(0x2c2c36), g, 0, -0.22, 0.015);
        b.mk(new THREE.BoxGeometry(0.01, 0.01, 0.01), b.glow(0x59c8ff), g, 0, -0.35, 0.015, 1, 1, 1, false);
        return g;
      };
      const gL = mkGun(), gR = mkGun(); rig.handL.add(gL); rig.handR.add(gR); rig.extras.gunL = gL; rig.extras.gunR = gR;
      return rig;
    }
  }
}

export function setOpacity(rig: Rig, a: number) {
  for (const m of rig.b.all) {
    const mm = m as THREE.Material & { opacity: number };
    const additive = (m as THREE.MeshBasicMaterial).blending === THREE.AdditiveBlending;
    if (additive) continue;
    mm.transparent = a < 0.99; mm.opacity = a; mm.depthWrite = a > 0.6;
  }
}
export function disposeRig(rig: Rig) {
  rig.root.traverse((o) => { const m = o as THREE.Mesh; if (m.geometry) m.geometry.dispose(); });
  rig.b.dispose();
}

// ===================== Animator =====================
export type Loc = 'idle' | 'walk' | 'run' | 'sprint' | 'air' | 'fall' | 'fly' | 'hover' | 'crouch' | 'slide' | 'roll' | 'death' | 'hit' | 'land' | 'stealth';
export interface AnimIn {
  loc: Loc; speed: number; act: string; actP: number; dt: number; t: number;
  lift?: number; tilt?: number; bank?: number; draw?: number; alt?: boolean; rollP?: number; deathP?: number; crouchAmt?: number; vy?: number;
}
const KEYS = ['by', 'rx', 'ry', 'rz', 'tx', 'ty', 'tz', 'hx', 'hy', 'alx', 'aly', 'alz', 'el', 'arx', 'ary', 'arz', 'er', 'll', 'llz', 'kl', 'lr', 'lrz', 'kr'] as const;
type Pose = Record<(typeof KEYS)[number], number>;
const zero = (): Pose => { const p: any = {}; for (const k of KEYS) p[k] = 0; return p; };
const sstep = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

interface Style { stride: number; arm: number; bob: number; lean: number; freq: number; out: number; sway: number }
const STYLE: Record<string, Style> = {
  ironman: { stride: 0.72, arm: 0.5, bob: 0.03, lean: 0.16, freq: 1.0, out: 0.1, sway: 0 },
  cap: { stride: 0.85, arm: 0.85, bob: 0.04, lean: 0.2, freq: 1.05, out: 0.14, sway: 0.02 },
  hulk: { stride: 0.7, arm: 0.45, bob: 0.1, lean: 0.28, freq: 0.6, out: 0.5, sway: 0.14 },
  thor: { stride: 0.8, arm: 0.6, bob: 0.05, lean: 0.17, freq: 0.88, out: 0.18, sway: 0.04 },
  hawkeye: { stride: 0.85, arm: 0.7, bob: 0.035, lean: 0.24, freq: 1.12, out: 0.12, sway: 0 },
  widow: { stride: 0.8, arm: 0.7, bob: 0.03, lean: 0.32, freq: 1.18, out: 0.08, sway: 0 },
  spiderman: { stride: 0.9, arm: 0.8, bob: 0.035, lean: 0.34, freq: 1.2, out: 0.12, sway: 0.06 },
  enemy: { stride: 0.75, arm: 0.6, bob: 0.04, lean: 0.2, freq: 1.0, out: 0.12, sway: 0 },
  robot: { stride: 0.55, arm: 0.35, bob: 0.02, lean: 0.1, freq: 0.9, out: 0.1, sway: 0 },
  heavy: { stride: 0.5, arm: 0.3, bob: 0.07, lean: 0.12, freq: 0.7, out: 0.4, sway: 0.1 },
};
const crouchLegs = (P: Pose, a: number) => { P.ll = -a; P.kl = 2 * a; P.lr = -a * 0.9; P.kr = 1.9 * a; P.by = -0.92 * (1 - Math.cos(a)); };

export class Animator {
  cur = zero(); tgt = zero(); phase = 0; st: Style; hero: string;
  constructor(public rig: Rig, style: string, hero = style) { this.st = STYLE[style] || STYLE.enemy; this.hero = hero; }

  update(a: AnimIn) {
    const P = this.tgt, st = this.st, S = this.st;
    for (const k of KEYS) P[k] = 0;
    const idleBreath = Math.sin(a.t * 1.8);
    const sp = a.speed;
    this.phase += a.dt * st.freq * (6 + Math.min(sp, 22) * 0.62) * (a.loc === 'crouch' ? 0.7 : 1);
    const ph = this.phase, s = Math.sin(ph), c = Math.cos(ph);
    const hero = this.hero;
    switch (a.loc) {
      case 'idle': case 'stealth':
        P.tx = 0.03 + idleBreath * 0.012; P.alz = st.out + idleBreath * 0.02; P.arz = -st.out - idleBreath * 0.02;
        P.el = -0.18 - idleBreath * 0.03; P.er = -0.18 - idleBreath * 0.03; P.lrz = -0.04; P.llz = 0.04;
        if (hero === 'hulk') { P.tx = 0.2 + idleBreath * 0.03; P.el = P.er = -0.45; P.by = -0.04 + idleBreath * 0.012; P.hx = 0.2; }
        if (hero === 'widow') { P.ll = -0.12; P.lr = 0.1; P.kl = 0.15; P.kr = 0.1; P.el = P.er = -0.5; P.by = -0.02; }
        if (hero === 'cap') { P.ll = -0.1; P.lr = 0.1; P.el = -0.4; P.er = -0.5; P.ty = 0.1; }
        if (hero === 'thor') { P.el = P.er = -0.3; P.arz = -0.25; P.alz = 0.25; }
        if (hero === 'hawkeye') { P.ty = 0.08; P.ll = -0.06; P.lr = 0.08; }
        if (hero === 'spiderman') { P.ll = -0.22; P.lr = 0.16; P.kl = 0.34; P.kr = 0.26; P.el = P.er = -0.62; P.tx = 0.12; P.by = -0.06; P.alz = 0.16; P.arz = -0.16; }
        break;
      case 'walk': case 'run': case 'sprint': {
        const sf = a.loc === 'sprint' ? 1.3 : a.loc === 'run' ? 1 : 0.62;
        const A = st.stride * sf;
        P.ll = s * A; P.lr = -s * A; P.kl = Math.max(0, -c) * A * 1.5 + 0.05; P.kr = Math.max(0, c) * A * 1.5 + 0.05;
        P.alx = -P.ll * st.arm; P.arx = -P.lr * st.arm; P.alz = st.out * 0.7; P.arz = -st.out * 0.7;
        P.el = -0.35 - sf * 0.55; P.er = -0.35 - sf * 0.55;
        P.by = -st.bob * (1 - Math.abs(s)) * (0.5 + sf) - 0.01;
        P.tx = st.lean * sf * 0.8; P.rx = st.lean * sf * 0.25; P.ty = -s * 0.14 * sf; P.tz = s * st.sway;
        P.hx = -st.lean * sf * 0.5;
        if (hero === 'widow' && a.loc !== 'walk') { P.ty = -s * 0.25; P.el = P.er = -1.2; P.alx = -0.2 + P.alx * 0.4; P.arx = -0.2 + P.arx * 0.4; }
        if (hero === 'hulk') { P.alz = 0.55 + Math.abs(c) * 0.2; P.arz = -0.55 - Math.abs(c) * 0.2; }
        break;
      }
      case 'crouch': {
        const mv = Math.min(1, sp / 3);
        crouchLegs(P, 0.85); P.ll += s * 0.4 * mv; P.lr -= s * 0.4 * mv; P.kl += Math.max(0, -c) * 0.4 * mv; P.kr += Math.max(0, c) * 0.4 * mv;
        P.tx = 0.32; P.alx = -0.5; P.arx = -0.5; P.el = P.er = -1.1; P.alz = 0.1; P.arz = -0.1; P.hx = -0.25;
        if (hero === 'widow') { P.tx = 0.42; P.el = P.er = -1.4; P.alx = P.arx = -0.9; }
        if (hero === 'hulk') { P.alz = 0.6; P.arz = -0.6; }
        break;
      }
      case 'land': crouchLegs(P, 0.75); P.tx = 0.4; P.alx = P.arx = -0.2; P.alz = 0.8; P.arz = -0.8; P.el = P.er = -0.4; break;
      case 'air':
        P.ll = -0.6; P.kl = 0.9; P.lr = 0.25; P.kr = 0.4; P.alx = -0.4; P.arx = -0.2; P.alz = 0.8; P.arz = -0.8; P.el = P.er = -0.5; P.tx = 0.1;
        if (hero === 'hulk') { P.alz = 1.1; P.arz = -1.1; P.alx = -0.8; P.arx = -0.8; P.tx = 0.3; P.ll = -0.9; P.kl = 1.2; P.lr = -0.2; P.kr = 0.5; }
        break;
      case 'fall':
        P.ll = -0.25; P.lr = 0.3; P.kl = 0.35; P.kr = 0.3; P.alx = -0.8; P.arx = -0.8; P.alz = 1.3; P.arz = -1.3; P.el = P.er = -0.6; P.tx = -0.05; P.hx = -0.3;
        break;
      case 'fly': {
        const tl = a.tilt ?? 1.2;
        P.rx = tl; P.rz = a.bank ?? 0; P.ll = 0.15; P.lr = 0.3; P.kl = 0.15; P.kr = 0.08;
        P.tx = -tl * 0.18; P.hx = -tl * 0.45;
        if (hero === 'ironman') { P.alx = 0.25; P.arx = 0.25; P.alz = 0.25; P.arz = -0.25; P.el = P.er = -0.1; P.by = 0.05; P.lr = 0.05; P.ll = 0.05; P.kl = P.kr = 0.05; }
        else if (hero === 'thor') { P.arx = -3.0; P.arz = -0.1; P.er = -0.05; P.alx = 0.4; P.alz = 0.3; P.el = -0.2; }
        else { P.arx = -3.0; P.alx = -3.0; P.arz = -0.1; P.alz = 0.1; }
        break;
      }
      case 'hover':
        P.rx = (a.tilt ?? 0.1) ; P.rz = a.bank ?? 0; P.by = Math.sin(a.t * 2.2) * 0.04;
        P.ll = 0.12; P.lr = -0.1; P.kl = 0.35; P.kr = 0.55; P.alz = 0.6; P.arz = -0.6; P.alx = 0.05; P.arx = 0.05; P.el = P.er = -0.3; P.tx = 0.05; P.hx = -0.1;
        if (hero === 'thor') { P.arx = -0.7; P.er = -1.2; P.arz = -0.3; }
        break;
      case 'slide': P.by = -0.52; P.rx = -1.05; P.ll = -1.25; P.lr = -1.1; P.kl = 0.2; P.kr = 0.4; P.tx = 0.25; P.alx = -0.9; P.arx = -0.4; P.alz = 0.3; P.arz = -0.5; P.el = -0.8; P.er = -0.9; break;
      case 'roll': crouchLegs(P, 1.3); P.tx = 0.9; P.alx = P.arx = -1.2; P.el = P.er = -1.8; P.hx = 0.4; break;
      case 'hit': P.tx = -0.35; P.hx = -0.4; P.alx = P.arx = 0.6; P.alz = 0.6; P.arz = -0.6; P.el = P.er = -0.6; P.ll = -0.2; P.lr = 0.3; P.kl = 0.3; break;
      case 'death': {
        const p = sstep(0, 0.6, a.deathP ?? 1);
        P.rx = -1.45 * p; P.by = -0.8 * p; P.alx = P.arx = 0.3 * p; P.alz = 1.1 * p; P.arz = -1.1 * p; P.ll = -0.2 * p; P.lr = 0.2 * p; P.hx = -0.4 * p;
        break;
      }
    }
    // ---------- action overlays ----------
    if (a.act && a.act !== 'none') this.action(P, a);
    // smoothing
    const k = 1 - Math.exp(-a.dt * (a.act && a.act !== 'none' ? 28 : 16));
    const C = this.cur;
    for (const key of KEYS) C[key] += (P[key] - C[key]) * k;
    const r = this.rig;
    r.body.position.y = 0.92 + C.by + (a.lift ?? 0);
    r.body.rotation.set(C.rx, C.ry, C.rz);
    if (a.loc === 'roll') r.body.rotation.x = (a.rollP ?? 0) * Math.PI * 2;
    r.torso.rotation.set(C.tx, C.ty, C.tz); r.head.rotation.set(C.hx, C.hy, 0);
    r.armL.rotation.set(C.alx, C.aly, C.alz); r.foreL.rotation.x = C.el;
    r.armR.rotation.set(C.arx, C.ary, C.arz); r.foreR.rotation.x = C.er;
    r.legL.rotation.set(C.ll, 0, C.llz); r.shinL.rotation.x = C.kl;
    r.legR.rotation.set(C.lr, 0, C.lrz); r.shinR.rotation.x = C.kr;
    // bow stays vertical in hand
    const bow = r.extras.bow; if (bow) bow.rotation.x = -(C.alx + C.el);
    void S;
  }

  private action(P: Pose, a: AnimIn) {
    const p = a.actP;
    const wind = sstep(0, 0.3, p) * (1 - sstep(0.3, 0.45, p));
    const strike = sstep(0.28, 0.45, p) * (1 - sstep(0.62, 1, p));
    switch (a.act) {
      case 'punchR': P.ty += wind * 0.6 - strike * 0.9; P.arx = 0.9 * wind - 1.65 * strike; P.er = -1.7 * wind - 0.1 * strike; P.ll = -0.35 * (wind + strike); P.tx += 0.2 * strike; P.alx = -0.6 * wind; P.el = -1.2; break;
      case 'punchL': P.ty += -wind * 0.6 + strike * 0.9; P.alx = 0.9 * wind - 1.65 * strike; P.el = -1.7 * wind - 0.1 * strike; P.lr = -0.35 * (wind + strike); P.tx += 0.2 * strike; P.arx = -0.6 * wind; P.er = -1.2; break;
      case 'kick': P.lr = 0.7 * wind - 1.6 * strike; P.kr = 0.8 * wind + 0.1; P.tx = -0.3 * strike; P.alz = 0.8; P.arz = -0.8; break;
      case 'slam': { const r = sstep(0, 0.5, p), s = sstep(0.5, 0.62, p); P.alx = P.arx = -3.0 * r * (1 - s) - 0.3 * s; P.tx = -0.4 * r * (1 - s) + 0.75 * s; P.el = P.er = -0.4; P.by = -0.1 * s; P.ll = -0.4 * s; P.lr = 0.2 * s; P.hx = 0.3 * s; break; }
      case 'throwR': P.ty += wind * 0.7 - strike * 1.0; P.arx = 1.0 * wind - 2.2 * strike; P.er = -0.9 * wind - 0.2 * strike; P.ll = -0.4 * strike; P.tx += 0.15 * strike; break;
      case 'throwL': P.ty += -wind * 0.7 + strike * 1.0; P.alx = 1.0 * wind - 2.2 * strike; P.el = -0.9 * wind - 0.2 * strike; P.lr = -0.4 * strike; P.tx += 0.15 * strike; break;
      case 'shootR': P.arx = -1.5 + 0.25 * Math.pow(1 - p, 2); P.er = -0.05; P.ty = -0.2; P.alx = -0.3; P.alz = 0.4; P.hx = -0.1; break;
      case 'shootL': P.alx = -1.5 + 0.25 * Math.pow(1 - p, 2); P.el = -0.05; P.ty = 0.2; P.arx = -0.3; P.arz = -0.4; break;
      case 'shootBoth': P.alx = P.arx = -1.5 + 0.2 * Math.pow(1 - p, 2); P.el = P.er = -0.05; P.alz = 0.12; P.arz = -0.12; P.tx = 0.05; break;
      case 'beam': P.alx = P.arx = -1.45; P.alz = 0.18; P.arz = -0.18; P.el = P.er = -0.05; P.ll = -0.4; P.lr = 0.3; P.tx = 0.12 + Math.sin(a.t * 40) * 0.01; break;
      case 'aimBow': { const d = a.draw ?? 0; P.alx = -1.55; P.alz = 0.05; P.el = 0; P.arx = -1.45; P.arz = -0.25 - d * 0.3; P.er = -0.4 - d * 1.75; P.ty = -0.5; P.hy = 0.55; P.ll = -0.1; P.lr = 0.15; P.tx = 0.03; P.hx = 0; break; }
      case 'pistols': { P.alx = P.arx = -1.45; P.el = P.er = -0.12; P.alz = 0.08; P.arz = -0.08; P.ty = a.alt ? -0.15 : 0.15; if (a.alt) P.arx += 0.2 * Math.pow(1 - p, 2); else P.alx += 0.2 * Math.pow(1 - p, 2); P.hx = 0; break; }
      case 'cast': { const r = sstep(0, 0.35, p); P.alz = 2.4 * r; P.arz = -2.4 * r; P.el = P.er = -0.2; P.hx = -0.45 * r; P.tx = -0.15 * r; P.by = 0.0; break; }
      case 'castUp': { const r = sstep(0, 0.3, p); P.arx = -3.0 * r; P.arz = -0.15; P.er = -0.1; P.alx = 0.3; P.alz = 0.5; P.hx = -0.55 * r; P.tx = -0.2 * r; break; }
      case 'clap': { P.alz = 1.7 * wind - 0.15 * strike; P.arz = -P.alz; P.alx = P.arx = -1.4 * strike; P.el = P.er = -0.3; P.tx = 0.35 * strike; P.by = -0.12 * strike; break; }
      case 'block': P.alx = P.arx = -0.95; P.el = P.er = -1.7; P.alz = 0.1; P.arz = -0.2; P.tx = 0.12; P.ll = -0.3; P.lr = 0.3; P.hx = 0.05; break;
      case 'bash': P.alx = -1.5 * strike - 0.5; P.arx = -1.2 * strike; P.el = P.er = -1.2; P.tx = 0.45 * strike - 0.1 * wind; P.ll = -0.5 * strike; P.lr = 0.4 * strike; break;
      case 'grab': P.alx = P.arx = -1.35; P.alz = 0.12; P.arz = -0.12; P.el = P.er = -0.4; P.tx = 0.25; P.ll = -0.3; break;
      case 'lift': P.alx = P.arx = -2.9; P.el = P.er = -0.3; P.tx = -0.25; P.alz = 0.15; P.arz = -0.15; break;
      case 'heave': { const s = sstep(0.1, 0.4, p); P.alx = P.arx = -2.9 + 2.2 * s; P.tx = -0.25 + 1.0 * s; P.el = P.er = -0.3; P.ll = -0.5 * s; break; }
      case 'takedown': P.tx = 0.5; P.arx = -1.2 * strike; P.er = -1.3; P.alx = -0.8; P.el = -1.2; crouchLegs(P, 0.7); break;
      case 'scan': P.arx = -1.4; P.alx = -1.3; P.alz = 0.7; P.arz = -0.7; P.el = P.er = -0.3; P.hx = -0.1; break;
      case 'swingR': P.ty += wind * 0.9 - strike * 1.1; P.arx = -2.7 * wind - 0.35 * strike; P.er = -0.6 * wind - 0.15 * strike; P.tx += 0.35 * strike; P.ll = -0.4 * strike; P.lr = 0.2 * strike; break;
      case 'swingL': P.ty += -wind * 0.9 + strike * 1.1; P.alx = -2.7 * wind - 0.35 * strike; P.el = -0.6 * wind - 0.15 * strike; P.tx += 0.35 * strike; P.lr = -0.4 * strike; P.ll = 0.2 * strike; break;
      case 'ult': { const r = sstep(0, 0.3, p); P.alz = 2.0 * r; P.arz = -2.0 * r; P.alx = P.arx = -0.3 * r; P.el = P.er = -0.4; P.hx = -0.5 * r; P.tx = -0.2 * r; break; }
      case 'aimGun': P.arx = -1.45; P.er = -0.1; P.alx = -1.25; P.alz = -0.3; P.el = -0.6; P.ty = -0.15; break;
      case 'stab': P.arx = -1.5 * strike + 0.5 * wind; P.er = -0.2; P.tx = 0.3 * strike; break;
    }
  }
}
