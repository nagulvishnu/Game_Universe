/* Stylised low-poly mages and creatures with procedural, blended animation. */
import * as THREE from 'three';
import { el } from '../fusion';
import type { Style } from '../types';
import type { Fighter } from '../engine/entities';
import { STATUS_COLOR } from '../engine/combat';
import type { Particles } from './particles';
import { additiveMat, C, GEO, glowSprite, mote, palette, solidMat } from './styles';
import { runeTexture } from './textures';

const std = (color: THREE.ColorRepresentation, o: THREE.MeshStandardMaterialParameters = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness: 0.65, metalness: 0.1, ...o });

function part(parent: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0, sx = 1, sy = sx, sz = sx) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.scale.set(sx, sy, sz);
  m.castShadow = true;
  parent.add(m);
  return m;
}

const G = {
  robe: new THREE.CylinderGeometry(0.28, 0.52, 0.85, 10),
  torso: new THREE.CylinderGeometry(0.34, 0.27, 0.62, 10),
  belt: new THREE.CylinderGeometry(0.33, 0.33, 0.1, 12),
  head: new THREE.SphereGeometry(0.25, 14, 12),
  hood: new THREE.SphereGeometry(0.31, 14, 10, Math.PI * 0.72, Math.PI * 1.56, 0, Math.PI * 0.7),
  hat: new THREE.ConeGeometry(0.3, 0.6, 10),
  brim: new THREE.CylinderGeometry(0.45, 0.45, 0.04, 16),
  limb: new THREE.CylinderGeometry(0.1, 0.085, 0.55, 8).translate(0, -0.275, 0),
  leg: new THREE.CylinderGeometry(0.12, 0.1, 0.6, 8).translate(0, -0.3, 0),
  cape: new THREE.PlaneGeometry(0.7, 1.15, 1, 6).translate(0, -0.575, 0),
  horn: new THREE.ConeGeometry(0.08, 0.38, 6),
};

const GESTURE: Record<Style, 'thrust' | 'overhead' | 'sweep' | 'push' | 'raise'> = {
  fire: 'thrust', lightning: 'thrust', ice: 'thrust', metal: 'thrust', crystal: 'thrust',
  earth: 'overhead', gravity: 'overhead',
  wind: 'sweep', water: 'sweep', shadow: 'sweep',
  sound: 'push', time: 'push', arcane: 'push',
  light: 'raise', nature: 'raise', poison: 'raise',
};

interface Pose { aRx: number; aRz: number; aLx: number; aLz: number; lR: number; lL: number; lean: number; bob: number; twist: number; fall: number }
const REST: Pose = { aRx: 0, aRz: 0.16, aLx: 0, aLz: -0.16, lR: 0, lL: 0, lean: 0, bob: 0, twist: 0, fall: 0 };

export class FighterView {
  group = new THREE.Group();
  private body = new THREE.Group();
  private pivot = new THREE.Group();
  private armR = new THREE.Group(); private armL = new THREE.Group();
  private legR = new THREE.Group(); private legL = new THREE.Group();
  private cape?: THREE.Mesh;
  private hands: THREE.Sprite[] = [];
  private orbs: THREE.Group[] = [];
  private pose: Pose = { ...REST };
  private mats: THREE.MeshStandardMaterial[] = [];
  private robeMat!: THREE.MeshStandardMaterial;
  private shield: THREE.Mesh;
  private ice: THREE.Mesh;
  private ring: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private label?: THREE.Sprite;
  private phase = Math.random() * 6;
  private prevY = 0;
  private squash = 0;
  private rot = 0;
  private elementsKey = '';
  private wisp: boolean;

  constructor(private f: Fighter, label?: string) {
    const role = f.ai?.role;
    this.wisp = role === 'wisp';
    this.group.add(this.pivot);
    this.pivot.add(this.body);
    this.robeMat = this.mat(std(f.color, { emissive: f.color, emissiveIntensity: 0.12 }));
    const dark = this.mat(std(new THREE.Color(f.color).multiplyScalar(0.35)));
    const trim = this.mat(std('#e8c060', { metalness: 0.7, roughness: 0.3 }));
    const skin = this.mat(std(f.kind === 'player' ? '#f0c8a0' : '#4a4458'));
    const eyes = std('#ffffff', { emissive: f.kind === 'player' ? '#bfe4ff' : '#ff4030', emissiveIntensity: 2 });

    if (role === 'dummy') {
      const wood = this.mat(std('#6a4828')), straw = this.mat(std('#c8a860', { roughness: 1 }));
      part(this.body, GEO.box, wood, 0, 0.55, 0, 0.18, 1.1, 0.18);
      part(this.body, GEO.lowSphere, straw, 0, 1.25, 0, 0.42, 0.55, 0.42);
      part(this.body, GEO.box, wood, 0, 1.4, 0, 1.3, 0.12, 0.12);
      part(this.body, GEO.lowSphere, straw, 0, 2.02, 0, 0.25);
      part(this.body, GEO.torus, this.mat(std('#c02020')), 0, 1.25, 0.44, 0.22, 0.22, 1);
    } else if (this.wisp) {
      const [c, c2] = palette(f.elements[0]);
      part(this.body, GEO.ico, this.mat(std(c, { emissive: c, emissiveIntensity: 0.8, flatShading: true })), 0, 1.3, 0, 0.42);
      part(this.body, GEO.lowSphere, eyes, -0.13, 1.36, 0.36, 0.07);
      part(this.body, GEO.lowSphere, eyes, 0.13, 1.36, 0.36, 0.07);
      for (let i = 0; i < 4; i++) {
        const g = new THREE.Group();
        part(g, GEO.tetra, this.mat(std(c2, { emissive: c2, emissiveIntensity: 0.6, flatShading: true })), 0, 0, 0, 0.16);
        this.body.add(g); this.orbs.push(g);
      }
    } else {
      for (const [leg, sx] of [[this.legR, -0.17], [this.legL, 0.17]] as const) {
        leg.position.set(sx, 0.66, 0);
        part(leg, G.leg, dark);
        part(leg, GEO.box, dark, 0, -0.6, 0.06, 0.2, 0.13, 0.32);
        this.body.add(leg);
      }
      part(this.body, G.robe, this.robeMat, 0, 0.74, 0);
      part(this.body, G.torso, this.robeMat, 0, 1.33, 0);
      part(this.body, G.belt, trim, 0, 1.04, 0);
      part(this.body, GEO.octa, trim, 0, 1.4, 0.34, 0.09, 0.13, 0.06);
      part(this.body, G.head, skin, 0, 1.87, 0);
      part(this.body, GEO.lowSphere, eyes, -0.09, 1.9, 0.225, 0.035);
      part(this.body, GEO.lowSphere, eyes, 0.09, 1.9, 0.225, 0.035);
      const look = f.kind === 'player' ? f.look ?? 'hood' : role === 'caster' ? 'hat' : role === 'guardian' ? 'helm' : role === 'boss' || role === 'elite' ? 'crown' : role === 'brute' ? 'horns' : 'hood';
      const heavy = role === 'brute' || look === 'helm' || role === 'boss' || role === 'elite';
      for (const sx of [-0.4, 0.4]) part(this.body, GEO.lowSphere, heavy ? dark : trim, sx, 1.58, 0, heavy ? 0.24 : 0.14, heavy ? 0.18 : 0.1, heavy ? 0.24 : 0.16);
      for (const [arm, sx] of [[this.armR, -0.44], [this.armL, 0.44]] as const) {
        arm.position.set(sx, 1.55, 0);
        part(arm, G.limb, this.robeMat);
        part(arm, GEO.lowSphere, skin, 0, -0.6, 0, role === 'brute' ? 0.19 : 0.12);
        const s = glowSprite(C(el(f.elements[0]).color), 0.55, 0.9);
        s.position.set(0, -0.65, 0);
        arm.add(s); this.hands.push(s);
        this.body.add(arm);
      }
      if (look === 'horns') for (const sx of [-0.2, 0.2]) part(this.body, G.horn, trim, sx, 2.14, 0).rotation.z = -sx * 2.2;
      else if (look === 'hat') { part(this.body, G.brim, dark, 0, 2.05, 0); part(this.body, G.hat, this.robeMat, 0, 2.35, 0); }
      else if (look === 'helm') {
        part(this.body, G.head, this.mat(std('#9aa4b4', { metalness: 0.8, roughness: 0.3 })), 0, 1.97, -0.02, 1.15, 0.95, 1.15);
        part(this.armL, GEO.dodeca, this.mat(std('#8a94a8', { metalness: 0.8, roughness: 0.35, flatShading: true })), 0.1, -0.45, 0.15, 0.4, 0.55, 0.12);
      } else if (look === 'crown') {
        for (let i = 0; i < 7; i++) { const a = (i / 7) * 6.28; part(this.body, G.horn, trim, Math.cos(a) * 0.22, 2.18, Math.sin(a) * 0.22, 0.8, role === 'boss' ? 1.1 : 0.7, 0.8); }
      } else part(this.body, G.hood, this.robeMat, 0, 1.9, -0.02).rotation.y = 0;
      this.cape = new THREE.Mesh(G.cape, this.mat(std(new THREE.Color(f.color).multiplyScalar(0.55), { side: THREE.DoubleSide })));
      this.cape.position.set(0, 1.62, -0.34);
      this.body.add(this.cape);
      /* element accessories */
      const count = role === 'boss' ? 6 : 2;
      for (let i = 0; i < count; i++) { const g = new THREE.Group(); this.body.add(g); this.orbs.push(g); }
    }
    this.group.scale.setScalar(f.scale);

    this.ring = new THREE.Mesh(GEO.groundPlane, new THREE.MeshBasicMaterial({ map: runeTexture(), color: f.kind === 'player' ? f.color : '#ff4040', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: f.kind === 'player' ? 0.85 : 0.35 }));
    this.ring.scale.setScalar(f.radius * 1.7 / f.scale);
    this.ring.position.y = 0.05;
    this.group.add(this.ring);
    this.shield = new THREE.Mesh(GEO.lowSphere, new THREE.MeshBasicMaterial({ color: '#8fd0ff', wireframe: true, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.shield.position.y = 1.2;
    this.shield.add(new THREE.Mesh(GEO.sphere, additiveMat(C('#4090ff'), 0.13)));
    this.group.add(this.shield);
    this.ice = new THREE.Mesh(GEO.ico, new THREE.MeshStandardMaterial({ color: '#c8f0ff', emissive: '#3080b0', emissiveIntensity: 0.6, transparent: true, opacity: 0.55, flatShading: true, depthWrite: false }));
    this.ice.position.y = 1.15;
    this.ice.scale.set(0.85, 1.35, 0.85);
    this.group.add(this.ice);
    if (label) {
      const c = document.createElement('canvas'); c.width = 128; c.height = 64;
      const g = c.getContext('2d')!;
      g.font = 'bold 40px sans-serif'; g.textAlign = 'center'; g.lineWidth = 8; g.strokeStyle = '#000';
      g.strokeText(label, 64, 40); g.fillStyle = f.color; g.fillText(label, 64, 40);
      g.beginPath(); g.moveTo(52, 48); g.lineTo(76, 48); g.lineTo(64, 62); g.fill();
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
      this.label = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, toneMapped: false }));
      this.label.scale.set(1.1, 0.55, 1);
      this.label.position.y = 3;
      this.label.renderOrder = 20;
      this.group.add(this.label);
    }
  }

  private mat(m: THREE.MeshStandardMaterial) { this.mats.push(m); m.userData.base = [m.emissive.clone(), m.emissiveIntensity]; return m; }

  private syncElements() {
    const f = this.f, key = f.elements.join('|');
    if (key === this.elementsKey || this.wisp) return;
    this.elementsKey = key;
    this.orbs.forEach((g, i) => {
      g.clear();
      const e = el(f.elements[i % 2]);
      part(g, GEO.ico, solidMat(C(e.color), 0.9), 0, 0, 0, 0.11);
      g.add(glowSprite(C(e.color), 0.7, 0.75));
    });
    this.hands.forEach((h, i) => { h.material = glowSprite(C(el(f.elements[i]).color), 1, 0.9).material; });
  }

  update(dt: number, time: number, P: Particles) {
    const f = this.f;
    this.syncElements();
    this.group.position.set(f.x, f.y, f.z);
    let d = f.facing - this.rot;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    this.rot += d * Math.min(1, dt * 20);
    this.group.rotation.y = this.rot;

    const frozen = !!f.statuses.freeze && !f.dead;
    const T: Pose = { ...REST };
    const speed = f.moving;
    if (!frozen) this.phase += dt * (speed > 0.4 ? 3.5 + speed * 1.35 : 2);
    const s = Math.sin(this.phase);
    if (speed > 0.4) {
      const run = Math.min(1, speed / 6);
      const amp = 0.35 + run * 0.7;
      T.lR = s * amp; T.lL = -s * amp;
      T.aRx = -s * amp * 0.8; T.aLx = s * amp * 0.8;
      T.lean = run * 0.24;
      T.bob = Math.abs(Math.cos(this.phase)) * 0.11 * run;
      T.twist = s * 0.12 * run;
    } else {
      T.bob = s * 0.025;
      T.aRz = 0.2 + s * 0.04; T.aLz = -0.2 - s * 0.04;
    }
    if (f.y > 0.15) { T.lR = -0.7; T.lL = 0.35; T.aRz = 1.2; T.aLz = -1.2; }
    const k = f.animT / Math.max(0.01, f.animDur);
    switch (f.anim) {
      case 'cast': {
        const wind = k < 0.25;
        switch (GESTURE[f.gesture ?? 'fire']) {
          case 'overhead': T.aRx = wind ? -2.9 : -0.9; T.aLx = wind ? -2.9 : -0.9; T.lean = wind ? -0.25 : 0.45; T.lR = -0.3; T.lL = 0.3; break;
          case 'sweep': T.aRx = -1.45; T.aRz = wind ? 1.5 : -0.8; T.aLz = -1; T.twist = wind ? -0.8 : 0.7; T.lean = 0.12; break;
          case 'push': T.aRx = wind ? -0.6 : -1.55; T.aLx = wind ? -0.6 : -1.55; T.aRz = wind ? 0.7 : -0.25; T.aLz = wind ? -0.7 : 0.25; T.lean = wind ? -0.15 : 0.26; T.lR = -0.35; T.lL = 0.4; break;
          case 'raise': T.aRx = wind ? -0.3 : -2.2; T.aLx = -0.5; T.aLz = -0.9; T.lean = -0.08; T.bob = wind ? -0.08 : 0.14; break;
          default: T.aRx = wind ? -0.5 : -1.7; T.aRz = 0; T.aLx = 0.45; T.twist = wind ? -0.35 : 0.3; T.lean = 0.16;
        }
        break;
      }
      case 'charge': {
        const c = f.charge?.t ?? 1;
        const j = Math.sin(time * 40) * 0.05 * Math.min(1, c);
        T.aRx = -1.35 + j; T.aLx = -1.35 - j; T.aRz = -0.45; T.aLz = 0.45; T.lean = -0.12; T.lR = -0.3; T.lL = 0.35; T.bob = -0.1;
        break;
      }
      case 'fusion': {
        if (k < 0.6) { T.aRx = -0.5; T.aLx = -0.5; T.aRz = 1.8 - k * 2; T.aLz = -1.8 + k * 2; T.lean = -0.1; }
        else { T.aRx = -1.6; T.aLx = -1.6; T.aRz = -0.3; T.aLz = 0.3; T.lean = 0.3; }
        break;
      }
      case 'ultimate': {
        if (k < 0.55) { T.aRx = -2.9; T.aLx = -2.9; T.aRz = 0.35; T.aLz = -0.35; T.lean = -0.22; T.bob = Math.sin(Math.min(1, k * 2) * 1.57) * 0.45; }
        else { T.aRx = -1.5; T.aLx = -1.5; T.lean = 0.38; T.lR = -0.5; T.lL = 0.45; }
        break;
      }
      case 'slam': {
        if (k < 0.6) { T.aRx = -2.8; T.aLx = -2.8; T.lR = -1; T.lL = -0.4; T.lean = -0.2; }
        else { T.aRx = -0.6; T.aLx = -0.6; T.lean = 0.6; T.bob = -0.22; T.lR = -0.7; T.lL = 0.5; }
        break;
      }
      case 'hit': T.lean = -0.45 * (1 - k); T.aRz = 0.9; T.aLz = -0.9; T.twist = Math.sin(k * 20) * 0.2 * (1 - k); break;
      case 'victory': {
        T.aRx = -2.8 + Math.sin(time * 8) * 0.25; T.aLx = -2.8 - Math.sin(time * 8) * 0.25; T.aRz = 0.5; T.aLz = -0.5;
        T.bob = Math.abs(Math.sin(time * 5)) * 0.35; T.lean = -0.1;
        break;
      }
      case 'defeat': T.fall = 1; T.aRz = 1.4; T.aLz = -1.4; T.lR = 0.2; T.lL = -0.25; break;
    }
    const p = this.pose;
    const a = frozen ? 0 : 1 - Math.exp(-dt * (f.anim === 'defeat' ? 8 : 18));
    for (const key in p) { const q = key as keyof Pose; p[q] += (T[q] - p[q]) * a; }
    this.armR.rotation.set(p.aRx, 0, -p.aRz);
    this.armL.rotation.set(p.aLx, 0, -p.aLz);
    this.legR.rotation.x = p.lR; this.legL.rotation.x = p.lL;

    if (this.prevY > 0.1 && f.y <= 0) this.squash = 1;
    this.prevY = f.y;
    this.squash = Math.max(0, this.squash - dt * 6);
    this.body.scale.set(1 + this.squash * 0.18, 1 - this.squash * 0.22, 1 + this.squash * 0.18);
    this.body.position.y = p.bob + (this.wisp ? Math.sin(time * 4) * 0.18 : 0);
    this.body.rotation.y = p.twist;

    /* dodge: a full roll around the hips */
    let roll = 0;
    if (f.anim === 'dodge') roll = Math.min(1, k) * Math.PI * 2;
    const rx = p.lean + roll - p.fall * 1.5;
    this.pivot.position.set(0, 0.9, 0);
    this.pivot.rotation.x = rx;
    this.body.position.y -= 0.9;
    this.pivot.position.y = 0.9 - p.fall * 0.65 - (roll ? Math.sin(Math.min(1, k) * Math.PI) * 0.25 : 0);
    if (this.cape) this.cape.rotation.x = 0.08 + Math.min(1.1, speed * 0.12) + Math.sin(time * 6 + this.phase) * 0.06;

    if (this.wisp) this.orbs.forEach((g, i) => { const an = time * 4 + i * 1.57; g.position.set(Math.cos(an) * 0.8, 1.3 + Math.sin(an * 1.3) * 0.3, Math.sin(an) * 0.8); g.rotation.set(an, an, 0); });
    else this.orbs.forEach((g, i) => {
      const an = time * 1.6 + (i / this.orbs.length) * 6.28;
      g.position.set(Math.cos(an) * 0.75, 1.75 + Math.sin(an * 2) * 0.15, Math.sin(an) * 0.55 - 0.15);
      g.visible = !f.dead;
    });

    /* hit flash + status tint */
    const flash = f.flashT > 0;
    for (const m of this.mats) {
      const [base, int] = m.userData.base as [THREE.Color, number];
      if (flash) { m.emissive.set('#ffffff'); m.emissiveIntensity = 0.9; }
      else { m.emissive.copy(base); m.emissiveIntensity = int; }
    }
    this.hands.forEach((h) => h.scale.setScalar(f.charge ? 0.8 + Math.min(1.1, f.charge.t) * 1.4 : f.anim === 'cast' || f.anim === 'ultimate' || f.anim === 'fusion' ? 1.3 : 0.5));

    if (f.charge && f.charge.t > 0.25) {
      const id = f.elements[f.charge.slot === 'primary' ? 0 : 1];
      const [c, c2] = palette(id), style = el(id).styles[0];
      const c01 = Math.min(1, (f.charge.t - 0.25) / 0.85);
      const fx = f.x + Math.sin(f.facing) * 0.9, fz = f.z + Math.cos(f.facing) * 0.9;
      for (let i = 0; i < P.count(dt * (40 + c01 * 90)); i++) {
        const an = Math.random() * 6.28, r = 1 + c01, yy = (Math.random() - 0.5) * r;
        mote(P, style, fx + Math.cos(an) * r, 1.35 + yy, fz + Math.sin(an) * r, c, c2, -Math.cos(an) * r * 3.5, -yy * 3, -Math.sin(an) * r * 3.5, 0.6 + c01 * 0.5);
      }
      P.emit({ x: fx, y: 1.35, z: fz, color: c, life: 0.08, size: 0.7 + c01 * 2.2 });
    }

    /* status particles */
    if (!f.dead) for (const id in f.statuses) {
      const sid = id as keyof Fighter['statuses'];
      if (Math.random() < dt * 22) {
        const color = C(STATUS_COLOR[sid]);
        const up = sid === 'burn' || sid === 'poison' ? 2 : sid === 'wet' ? -2 : 0.3;
        P.emit({ x: f.x + (Math.random() - 0.5) * f.radius * 2, y: 0.3 + Math.random() * 1.8 * f.scale, z: f.z + (Math.random() - 0.5) * f.radius * 2, vy: up, color, life: 0.6, size: sid === 'burn' ? 0.45 : 0.28, shape: sid === 'poison' || sid === 'wet' || sid === 'timeslow' ? 3 : sid === 'paralyze' ? 4 : sid === 'root' ? 2 : 0 });
      }
    }

    this.ice.visible = frozen;
    this.shield.visible = f.shield > 0 && !f.dead;
    if (this.shield.visible) {
      (this.shield.material as THREE.MeshBasicMaterial).color.copy(C(el(f.shieldElement).color));
      this.shield.scale.setScalar(1.3 + Math.sin(time * 5) * 0.03);
      this.shield.rotation.y = time;
    }
    this.ring.rotation.y = time * 0.8 - this.rot;
    this.ring.position.y = 0.05 - f.y / f.scale;
    this.ring.visible = !f.dead;
    if (this.label) this.label.visible = !f.dead;
    if (f.dead && f.kind !== 'player') this.group.position.y = -Math.max(0, f.deadT - 1) * 1.6;
    this.group.visible = !(f.dead && f.kind !== 'player' && f.deadT > 2);
  }

  dispose() {
    this.mats.forEach((m) => m.dispose());
    this.ring.material.dispose();
    (this.shield.material as THREE.Material).dispose();
    (this.ice.material as THREE.Material).dispose();
    this.label?.material.map?.dispose();
    this.label?.material.dispose();
  }
}
