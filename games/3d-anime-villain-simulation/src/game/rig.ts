import * as THREE from 'three';
import { FORMS, ITEM_MAP, OUTFITS, type LookCfg, type Outfit } from './data';
import { buildWeaponMesh } from './weapons3d';

export interface Look {
  skin: string; hairStyle: number; hairColor: string; eyeColor: string; face: number; outfit: Outfit; coat: string; coatColor: string; glove: string; gloveColor: string;
  acc: string[]; aura: string; scale: number; form: number; outline: boolean;
}
export function resolveLook(c: { look: LookCfg; outfit: string; armor: string; accs: string[] }, formId: number): Look {
  const f = FORMS[formId] ?? FORMS[0];
  const oitem = ITEM_MAP[c.outfit]; const aitem = ITEM_MAP[c.armor];
  const acc = [...c.look.acc, ...c.accs.map((a) => ITEM_MAP[a]?.acc ?? '')].filter(Boolean);
  return {
    skin: c.look.skin, hairStyle: formId >= 2 ? 5 : c.look.hairStyle, hairColor: f.hair || c.look.hairColor, eyeColor: f.eye || c.look.eyeColor, face: c.look.face,
    outfit: OUTFITS[oitem?.outfit ?? 'street'], coat: aitem?.coat ?? c.look.coat, coatColor: aitem ? aitem.color : c.look.coatColor, glove: c.look.glove, gloveColor: c.look.gloveColor,
    acc, aura: formId ? f.aura : c.look.aura, scale: 1, form: formId, outline: true,
  };
}

// ───── 5-band cel-shaded materials / geometry caches ─────
let gradient: THREE.DataTexture | null = null;
const getGrad = () => {
  if (!gradient) {
    gradient = new THREE.DataTexture(new Uint8Array([58, 108, 162, 214, 255]), 5, 1, THREE.RedFormat);
    gradient.minFilter = THREE.NearestFilter;
    gradient.magFilter = THREE.NearestFilter;
    gradient.needsUpdate = true;
  }
  return gradient;
};
const matCache = new Map<string, THREE.Material>();
export function toon(color: string, emissive = '', ei = 0, opts: { metal?: boolean; transparent?: boolean; opacity?: number; side?: THREE.Side; add?: boolean } = {}): THREE.Material {
  const key = [color, emissive, ei, opts.metal, opts.transparent, opts.opacity, opts.side, opts.add].join('|');
  let m = matCache.get(key); if (m) return m;
  if (opts.metal) m = new THREE.MeshStandardMaterial({ color, metalness: 0.72, roughness: 0.28, emissive: emissive || '#000', emissiveIntensity: ei });
  else m = new THREE.MeshToonMaterial({ color, gradientMap: getGrad(), emissive: emissive || '#000', emissiveIntensity: ei });
  if (opts.transparent || opts.add) { m.transparent = true; m.opacity = opts.opacity ?? 1; m.depthWrite = false; }
  if (opts.add) m.blending = THREE.AdditiveBlending;
  if (opts.side !== undefined) m.side = opts.side;
  matCache.set(key, m); return m;
}
const glow = (color: string, opacity = 1) => { const k = 'glow' + color + opacity; let m = matCache.get(k); if (!m) { m = new THREE.MeshBasicMaterial({ color, transparent: opacity < 1, opacity, toneMapped: false }); matCache.set(k, m); } return m; };
const OUTLINE = new THREE.ShaderMaterial({
  side: THREE.BackSide,
  vertexShader: 'void main(){ vec3 p = position + normal*0.0135; gl_Position = projectionMatrix*modelViewMatrix*vec4(p,1.0);} ',
  fragmentShader: 'void main(){ gl_FragColor = vec4(0.015,0.012,0.038,1.0);} ',
});
const geoCache = new Map<string, THREE.BufferGeometry>();
function geo(key: string, f: () => THREE.BufferGeometry) { let g = geoCache.get(key); if (!g) { g = f(); geoCache.set(key, g); } return g; }
const limb = (len: number, r0: number, r1: number) => geo(`limb${len}${r0}${r1}`, () => new THREE.CylinderGeometry(r0, r1, len, 12).translate(0, -len / 2, 0));
const sph = (r: number, w = 16, h = 12) => geo(`s${r}${w}${h}`, () => new THREE.SphereGeometry(r, w, h));
const box = (x: number, y: number, z: number) => geo(`b${x}${y}${z}`, () => new THREE.BoxGeometry(x, y, z));
const cyl = (r0: number, r1: number, h: number, s = 14, open = false) => geo(`c${r0}${r1}${h}${s}${open}`, () => new THREE.CylinderGeometry(r0, r1, h, s, 1, open));
const cone = (r: number, len: number, s = 6) => geo(`cn${r}${len}${s}`, () => new THREE.ConeGeometry(r, len, s).translate(0, len / 2, 0));
const torus = (r: number, t: number, arc = Math.PI * 2) => geo(`t${r}${t}${arc}`, () => new THREE.TorusGeometry(r, t, 8, 24, arc));
let auraTex: THREE.Texture | null = null;
function getAuraTex(): THREE.Texture {
  if (auraTex) return auraTex;
  if (typeof document === 'undefined') {
    const buf = new Uint8Array(64 * 4);
    for (let y = 0; y < 64; y++) {
      const t = y / 63;
      const a = t < 0.22 ? t / 0.22 : 1 - (t - 0.22) / 0.78;
      const o = y * 4;
      buf[o] = 255; buf[o + 1] = 255; buf[o + 2] = 255; buf[o + 3] = Math.round(Math.max(0, a) * 230);
    }
    auraTex = new THREE.DataTexture(buf, 1, 64, THREE.RGBAFormat);
    auraTex.needsUpdate = true;
    return auraTex;
  }
  const c = document.createElement('canvas'); c.width = 4; c.height = 64; const g = c.getContext('2d')!;
  const gr = g.createLinearGradient(0, 0, 0, 64); gr.addColorStop(0, 'rgba(255,255,255,0.0)'); gr.addColorStop(0.22, 'rgba(255,255,255,0.9)'); gr.addColorStop(0.68, 'rgba(255,255,255,0.38)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 4, 64); auraTex = new THREE.CanvasTexture(c); return auraTex;
}

// ───── rig ─────
export const N_POSE = 28;
const P = { HY: 0, RP: 1, RR: 2, RY: 3, SX: 4, SY: 5, SZ: 6, HX: 7, HYW: 8, LSX: 9, LSZ: 10, LEX: 11, LSY: 12, RSX: 13, RSZ: 14, REX: 15, RSY: 16, LHX: 17, LHZ: 18, LKX: 19, LAX: 20, RHX: 21, RHZ: 22, RKX: 23, RAX: 24, MO: 25, EO: 26, BR: 27 };
export interface Strand { g: THREE.Group; q: THREE.Quaternion; w: number; ph: number }
export interface Rig {
  root: THREE.Group; body: THREE.Group; look: Look; pose: Float32Array; tgt: Float32Array; t: number; phase: number; blinkT: number; flow: number;
  j: Record<'spine' | 'chest' | 'neck' | 'head' | 'shL' | 'shR' | 'elL' | 'elR' | 'hipL' | 'hipR' | 'knL' | 'knR' | 'anL' | 'anR', THREE.Group>;
  handR: THREE.Group; handL: THREE.Group; eyes: THREE.Object3D[]; mouth: THREE.Mesh; brows: THREE.Object3D[]; hair: Strand[]; cloth: Strand[]; wings: THREE.Group[]; spinners: THREE.Object3D[];
  aura: THREE.Group; auraMats: THREE.Material[]; weapon: string; wGroup: THREE.Group[]; browBase: number; eyeBase: number;
}
export interface AnimState {
  mode: string; speed: number; atkP: number; combo: number; wtype: string; heavy: boolean; lean: number; vy: number; boost: number; fly01: number; castP: number; transP: number;
  hit: number; landP: number; ride: boolean; style: string;
}
export const defaultAnim = (): AnimState => ({ mode: 'idle', speed: 0, atkP: 0, combo: 0, wtype: '', heavy: false, lean: 0, vy: 0, boost: 0, fly01: 0, castP: 0, transP: 0, hit: 0, landP: 0, ride: false, style: '' });

const tmpEul = new THREE.Euler(); const UP = new THREE.Vector3(0, 1, 0); const tq = new THREE.Quaternion(); const tv = new THREE.Vector3();

export function buildRig(look: Look, castShadow = true): Rig {
  const L = look; const o = L.outfit; const ol = L.outline;
  const root = new THREE.Group(); const body = new THREE.Group(); const HIP = 0.99; body.position.y = HIP; root.add(body); root.scale.setScalar(L.scale);
  const skin = toon(L.skin);
  const darkSkin = toon(new THREE.Color(L.skin).multiplyScalar(0.76).getStyle());
  const blushMat = glow('#ff6b8b', 0.2);

  const mk = (g: THREE.BufferGeometry, m: THREE.Material, p: THREE.Object3D, x = 0, y = 0, z = 0, outline = true) => {
    const me = new THREE.Mesh(g, m); me.position.set(x, y, z); me.castShadow = castShadow; if (ol && outline) me.add(new THREE.Mesh(g, OUTLINE)); p.add(me); return me;
  };
  const grp = (p: THREE.Object3D, x = 0, y = 0, z = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); p.add(g); return g; };
  const hair: Strand[] = []; const cloth: Strand[] = []; const wings: THREE.Group[] = []; const spinners: THREE.Object3D[] = [];
  const strand = (parent: THREE.Object3D, list: Strand[], g0: THREE.BufferGeometry, m: THREE.Material, pos: number[], dir: number[], w: number, noOutline = false) => {
    const g = grp(parent, pos[0], pos[1], pos[2]); tv.set(dir[0], dir[1], dir[2]).normalize(); g.quaternion.setFromUnitVectors(UP, tv);
    mk(g0, m, g, 0, 0, 0, !noOutline); list.push({ g, q: g.quaternion.clone(), w, ph: Math.random() * 6 }); return g;
  };

  // ── Pelvis, Tactical Belt & Torso ──
  const pants = toon(o.bottom); const top = toon(o.top); const trim = toon(o.trim, o.trim, 0.35);
  const goldMat = toon('#eab308', '#b45309', 0.2, { metal: true });
  const beltM = toon(o.belt, '', 0, { metal: o.belt.startsWith('#d') });

  const pelvis = mk(cyl(0.15, 0.14, 0.2, 14), pants, body, 0, -0.02, 0); pelvis.scale.z = 0.68;
  const belt = mk(cyl(0.154, 0.154, 0.044, 14), beltM, body, 0, 0.09, 0); belt.scale.z = 0.72;
  // Side utility pouches on belt
  for (const sx of [-1, 1]) {
    mk(box(0.036, 0.055, 0.052), toon('#181622'), body, sx * 0.145, 0.085, 0.02, false);
  }
  const spine = grp(body, 0, 0.07, 0);
  const abd = mk(cyl(0.136, 0.15, 0.2, 14), top, spine, 0, 0.1, 0); abd.scale.z = 0.66;
  mk(box(0.048, 0.036, 0.016), goldMat, spine, 0, 0.02, 0.106, false); // belt buckle

  const chest = grp(spine, 0, 0.21, 0);
  const ch = mk(cyl(0.188, 0.136, 0.31, 16), top, chest, 0, 0.14, 0); ch.scale.z = 0.67;

  // ── Detailed Outfit Styles ──
  if (o.style === 'suit') {
    // Crisp dress shirt V + lapels + tie + tie clip
    mk(box(0.085, 0.2, 0.008), toon('#f1f5f9'), chest, 0, 0.18, 0.121, false);
    mk(box(0.03, 0.24, 0.012), trim, chest, 0, 0.145, 0.125, false);
    mk(box(0.034, 0.008, 0.015), goldMat, chest, 0, 0.17, 0.128, false);
    for (const sx of [-1, 1]) {
      const lapel = mk(box(0.034, 0.2, 0.01), toon('#1f202c'), chest, sx * 0.048, 0.18, 0.122, false);
      lapel.rotation.z = sx * 0.18;
    }
  } else if (o.style === 'regal') {
    // Imperial Regalia: gilded high collar, royal sash, gold epaulettes & chest crest
    const col = mk(cyl(0.085, 0.095, 0.075, 14, true), goldMat, chest, 0, 0.295, 0, false); col.scale.z = 0.85;
    mk(box(0.042, 0.27, 0.012), trim, chest, 0, 0.145, 0.124, false);
    const sash = mk(box(0.055, 0.34, 0.014), toon('#991b1b', '#dc2626', 0.25), chest, 0, 0.15, 0.126, false);
    sash.rotation.z = 0.52;
    mk(sph(0.028, 10, 8), goldMat, chest, 0, 0.22, 0.13, false);
    for (const sx of [-1, 1]) {
      mk(box(0.09, 0.028, 0.11), goldMat, chest, sx * 0.19, 0.285, 0, false);
    }
  } else if (o.style === 'ninja') {
    // Crimson Shinobi: crossed chest straps, high shinobi collar & kunai belt accent
    for (const sx of [-1, 1]) {
      const stp = mk(box(0.035, 0.31, 0.012), trim, chest, 0, 0.15, 0.123, false);
      stp.rotation.z = sx * 0.48;
    }
    mk(cyl(0.078, 0.088, 0.07, 12), toon('#160b10'), chest, 0, 0.295, 0, false);
    mk(box(0.34, 0.03, 0.2), trim, chest, 0, 0.02, 0, false).scale.z = 0.68;
  } else if (o.style === 'hoodie') {
    // Neon Streetwear: sculpted cyber-hood + glowing neon trim lines
    const hd = mk(torus(0.112, 0.036), top, chest, 0, 0.305, -0.018); hd.rotation.x = Math.PI / 2 - 0.28;
    mk(box(0.19, 0.022, 0.014), glow(o.trim), chest, 0, 0.09, 0.126, false);
    for (const sx of [-1, 1]) {
      mk(box(0.014, 0.25, 0.012), glow(o.trim), chest, sx * 0.075, 0.15, 0.124, false);
    }
  } else if (o.style === 'tee') {
    // Street rebel emblem + collar rib
    mk(torus(0.072, 0.014), trim, chest, 0, 0.285, 0.01, false).rotation.x = Math.PI / 2;
    mk(box(0.075, 0.075, 0.01), trim, chest, 0.055, 0.19, 0.124, false).rotation.z = Math.PI / 4;
  } else if (o.style === 'armorsuit') {
    // Void Monarch: faceted obsidian cuirass + glowing singularity core + ribs
    const cuirass = mk(cyl(0.194, 0.144, 0.26, 8), toon('#26163c', o.trim, 0.28, { metal: true }), chest, 0, 0.165, 0.005);
    cuirass.scale.z = 0.72;
    mk(sph(0.038, 12, 10), glow(o.trim), chest, 0, 0.2, 0.132, false);
    mk(torus(0.052, 0.007), trim, chest, 0, 0.2, 0.13, false);
  }

  // ── Coats, Trenchcoats, Cloaks & Heavy Plate Armor ──
  if (L.coat !== 'none') {
    const cm = toon(L.coatColor, '', 0, { side: THREE.DoubleSide, metal: L.coat === 'armor' });
    if (L.coat === 'armor') {
      const pl = mk(cyl(0.205, 0.155, 0.3, 10), cm, chest, 0, 0.155, 0.01); pl.scale.z = 0.74;
      mk(box(0.12, 0.18, 0.03), goldMat, chest, 0, 0.17, 0.135, false);
      mk(sph(0.03, 10, 8), glow(L.aura), chest, 0, 0.2, 0.15, false);
      mk(box(0.3, 0.08, 0.05), goldMat, spine, 0, 0.01, 0.105);
      // Armored hip tassets
      for (const sx of [-1, 1]) {
        const tas = grp(body, sx * 0.155, 0.02, 0);
        mk(box(0.04, 0.22, 0.18), cm, tas, 0, -0.1, 0);
        cloth.push({ g: tas, q: tas.quaternion.clone(), w: 0.35, ph: sx });
      }
    } else {
      const sh = mk(geo('coatshell', () => new THREE.CylinderGeometry(0.204, 0.174, 0.4, 16, 1, true, 0.48, Math.PI * 2 - 0.96)), cm, chest, 0, 0.105, 0);
      sh.scale.z = 0.72;
      sh.material = cm;
      // High villain popped collar on jacket & trench
      if (L.coat === 'jacket' || L.coat === 'trench') {
        const col = mk(geo('coatcol', () => new THREE.CylinderGeometry(0.115, 0.095, 0.085, 14, 1, true, 0.65, Math.PI * 2 - 1.3)), cm, chest, 0, 0.315, -0.01, false);
        col.scale.z = 0.9;
      }
      if (L.coat === 'trench' || L.coat === 'cloak') {
        const len = L.coat === 'trench' ? 0.78 : 0.98;
        for (const sx of [-1, 1]) {
          const g = grp(body, sx * 0.082, -0.04, -0.1); mk(box(0.155, len, 0.022), cm, g, 0, -len / 2, 0, false); cloth.push({ g, q: g.quaternion.clone(), w: 1, ph: sx });
        }
        for (const sx of [-1, 1]) {
          const g = grp(body, sx * 0.142, -0.04, 0.02); mk(box(0.085, len * 0.82, 0.02), cm, g, 0, -len * 0.41, 0, false); cloth.push({ g, q: g.quaternion.clone(), w: 0.45, ph: sx + 1 });
        }
        if (L.coat === 'cloak') {
          const g = grp(chest, 0, 0.3, -0.125); mk(box(0.42, 1.12, 0.022), cm, g, 0, -0.56, 0, false); cloth.push({ g, q: g.quaternion.clone(), w: 1.25, ph: 0.3 });
          mk(sph(0.2, 14, 10), cm, chest, 0, 0.3, -0.02).scale.set(1.32, 0.36, 0.92);
          mk(sph(0.028, 10, 8), goldMat, chest, 0, 0.27, 0.125, false); // cloak clasp
        }
      } else {
        const g = grp(body, 0, 0.0, -0.1); mk(box(0.31, 0.21, 0.02), cm, g, 0, -0.1, 0, false); cloth.push({ g, q: g.quaternion.clone(), w: 0.6, ph: 0 });
      }
    }
  }

  // ── Sculpted Anime Neck, Head, Face & Layered Eyes ──
  const neck = grp(chest, 0, 0.3, 0);
  mk(cyl(0.046, 0.054, 0.105, 12), skin, neck, 0, 0.022, 0, false);
  const head = grp(neck, 0, 0.11, 0.0);

  const faceShape = [
    { ew: 0.034, eh: 0.037, tilt: 0.17, brow: 0.14 },
    { ew: 0.037, eh: 0.046, tilt: -0.04, brow: -0.02 },
    { ew: 0.035, eh: 0.031, tilt: 0.12, brow: 0.38 },
    { ew: 0.033, eh: 0.028, tilt: 0.05, brow: 0.22 },
  ][L.face % 4];

  // Cranium + sculpted anime chin/jawline
  mk(sph(0.142, 24, 18), skin, head, 0, 0.064, 0, true).scale.set(0.93, 1.04, 0.98);
  const jaw = mk(cyl(0.112, 0.056, 0.1, 14), skin, head, 0, -0.008, 0.018, false);
  jaw.scale.set(0.92, 1, 0.94);
  mk(sph(0.058, 12, 10), skin, head, 0, -0.048, 0.036, false).scale.set(0.95, 0.72, 0.95);

  // Sculpted ears
  for (const sx of [-1, 1]) {
    const ear = mk(sph(0.028, 10, 8), skin, head, sx * 0.13, 0.05, -0.005, false);
    ear.scale.set(0.55, 1.15, 0.78);
    ear.rotation.z = -sx * 0.15;
  }

  // Multi-layered Anime Eyes + Brows + Subtle Blush
  const eyes: THREE.Object3D[] = []; const brows: THREE.Object3D[] = [];
  const irisM = toon(L.eyeColor, L.eyeColor, L.form ? 1.35 : 0.45);
  const limbalM = glow(new THREE.Color(L.eyeColor).multiplyScalar(0.32).getStyle());
  const browColor = new THREE.Color(L.hairColor).multiplyScalar(0.68).getStyle();

  for (const sx of [-1, 1]) {
    const eg = grp(head, sx * 0.051, 0.058, 0.124);
    eg.rotation.y = sx * 0.3;
    eg.rotation.z = sx * -faceShape.tilt * 0.5;

    const white = mk(geo('eyew', () => new THREE.CircleGeometry(1, 20)), glow('#f8fafc'), eg, 0, 0, 0, false);
    white.scale.set(faceShape.ew, faceShape.eh, 1);

    const limbal = mk(geo('eyelimb', () => new THREE.CircleGeometry(1, 20)), limbalM, eg, 0, -0.001, 0.0008, false);
    limbal.scale.set(faceShape.ew * 0.76, faceShape.eh * 0.91, 1);

    const iris = mk(geo('eyei', () => new THREE.CircleGeometry(1, 20)), irisM, eg, 0, -0.002, 0.0015, false);
    iris.scale.set(faceShape.ew * 0.68, faceShape.eh * 0.84, 1);

    const pup = mk(geo('eyep', () => new THREE.CircleGeometry(1, 16)), glow('#07050c'), eg, 0, -0.002, 0.0024, false);
    pup.scale.set(faceShape.ew * (L.form >= 2 ? 0.18 : 0.31), faceShape.eh * (L.form >= 2 ? 0.62 : 0.48), 1);

    // Dual anime eye catchlights
    const hl = mk(geo('eyehl1', () => new THREE.CircleGeometry(1, 12)), glow('#ffffff'), eg, sx * -0.008, 0.012, 0.0032, false);
    hl.scale.set(0.0082, 0.0082, 1);
    const hl2 = mk(geo('eyehl2', () => new THREE.CircleGeometry(1, 10)), glow('#ffffff', 0.85), eg, sx * 0.009, -0.012, 0.0032, false);
    hl2.scale.set(0.0044, 0.0044, 1);

    // Thick anime upper lash line + wing tip + subtle lower lash
    const lash = mk(box(faceShape.ew * 2.35, 0.0075, 0.005), glow('#090612'), eg, 0, faceShape.eh * 0.94, 0.004, false);
    lash.rotation.z = sx * -faceShape.tilt;
    mk(box(faceShape.ew * 1.25, 0.0032, 0.003), glow('#1f1630'), eg, 0, -faceShape.eh * 0.94, 0.003, false);

    // Subtle cheek blush
    const bl = mk(geo('blush', () => new THREE.CircleGeometry(1, 12)), blushMat, head, sx * 0.072, 0.022, 0.118, false);
    bl.rotation.y = sx * 0.42;
    bl.scale.set(0.02, 0.01, 1);

    eyes.push(eg);
    const br = mk(box(0.054, 0.0095, 0.007), toon(browColor), head, sx * 0.052, 0.114, 0.123, false);
    br.rotation.y = sx * 0.3;
    br.rotation.z = sx * -faceShape.brow;
    brows.push(br);
  }

  // Stylized anime nose bridge + mouth
  const nose = mk(cone(0.0075, 0.02, 4), darkSkin, head, 0, 0.028, 0.136, false);
  nose.rotation.x = Math.PI * 0.42;
  const mouth = mk(box(0.036, 0.007, 0.006), glow('#6a1a24'), head, 0, -0.02, 0.129, false);

  // ── Layered 6 Anime Hairstyles + Specular Angel-Ring Sheen ──
  const hm = toon(L.hairColor, L.hairColor, L.form ? 0.42 : 0.07);
  const sheenColor = new THREE.Color(L.hairColor).lerp(new THREE.Color('#ffffff'), 0.42).getStyle();
  const sheenMat = glow(sheenColor, 0.48);

  const cap = mk(geo('haircap', () => new THREE.SphereGeometry(0.155, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.62)), hm, head, 0, 0.066, -0.012);
  cap.rotation.x = -0.48;
  cap.scale.set(1.01, 1.03, 1.05);

  // Anime "angel-ring" hair sheen arc
  const sheen = mk(torus(0.132, 0.006, Math.PI * 0.72), sheenMat, head, 0, 0.145, 0.035, false);
  sheen.rotation.set(Math.PI * 0.44, 0, Math.PI * 0.14);

  const S = (len: number, r: number, pos: number[], dir: number[], w: number) => strand(head, hair, cone(r, len, 6), hm, pos, dir, w);
  const mir = (len: number, r: number, pos: number[], dir: number[], w: number) => { S(len, r, pos, dir, w); if (pos[0] !== 0) S(len, r, [-pos[0], pos[1], pos[2]], [-dir[0], dir[1], dir[2]], w); };
  const bang = () => {
    mir(0.135, 0.042, [0, 0.162, 0.102], [0, -1, 0.3], 1);
    mir(0.125, 0.035, [0.046, 0.165, 0.092], [0.24, -1, 0.25], 1);
    mir(0.115, 0.031, [0.092, 0.152, 0.072], [0.78, -1, 0.15], 1);
    // Cheek-framing anime side locks
    mir(0.17, 0.026, [0.125, 0.095, 0.045], [0.18, -1, 0.12], 0.85);
  };

  switch (L.hairStyle % 6) {
    case 0: // Spiky Rebel
      mir(0.25, 0.062, [0, 0.205, -0.02], [0, 1, -0.15], -1);
      mir(0.23, 0.056, [0.072, 0.192, 0.02], [0.45, 1, -0.05], -1);
      mir(0.21, 0.052, [0.112, 0.152, -0.02], [1, 0.7, -0.2], -1);
      mir(0.23, 0.056, [0.072, 0.152, -0.1], [0.4, 0.7, -0.9], -1);
      mir(0.27, 0.062, [0, 0.122, -0.14], [0, 0.3, -1], -1);
      S(0.14, 0.024, [0.02, 0.22, 0.03], [0.15, 1, 0.35], -1.2); // anime ahoge cowlick
      bang();
      break;
    case 1: // Slick Villain
      strand(head, hair, cone(0.125, 0.46, 7), hm, [0, 0.12, -0.12], [0, -1, -0.3], 1);
      mir(0.21, 0.052, [0.062, 0.202, -0.04], [0.2, 0.4, -1], -1);
      mir(0.21, 0.052, [0, 0.212, -0.02], [0, 0.4, -1], -1);
      mir(0.14, 0.034, [0.13, 0.1, 0.02], [0.65, -0.8, 0.1], 1);
      mir(0.11, 0.028, [0.055, 0.18, 0.105], [0.35, -0.35, 0.9], 0.6);
      break;
    case 2: // High Ponytail
      bang();
      mir(0.11, 0.032, [0.13, 0.1, 0.0], [1, -0.6, 0], 1);
      strand(head, hair, cone(0.078, 0.54, 7), hm, [0, 0.195, -0.14], [0, -0.52, -1], 1.35);
      strand(head, hair, cone(0.048, 0.42, 6), hm, [0.03, 0.19, -0.145], [0.15, -0.65, -1], 1.45);
      mk(torus(0.052, 0.014), trim, head, 0, 0.195, -0.15, false);
      break;
    case 3: // Wild Messy Cut
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        const r = 0.1 + (i % 3) * 0.02;
        mir(0.11 + (i % 4) * 0.026, 0.046, [Math.sin(a) * r, 0.19 + (i % 2) * 0.03, Math.cos(a) * r - 0.04], [Math.sin(a), 0.8, Math.cos(a) * 0.7 - 0.2], -0.75);
      }
      bang();
      break;
    case 4: // Sovereign Long Flow
      strand(head, hair, cone(0.145, 0.74, 8), hm, [0, 0.14, -0.105], [0, -1, -0.12], 1.25);
      for (const sx of [-1, 1]) {
        strand(head, hair, cone(0.062, 0.54, 6), hm, [sx * 0.13, 0.1, 0.0], [sx * 0.1, -1, 0], 1.05);
        strand(head, hair, cone(0.052, 0.45, 6), hm, [sx * 0.112, 0.1, 0.062], [sx * 0.2, -1, 0.1], 1.05);
      }
      bang();
      break;
    default: // Awakened Flame Spikes
      for (let i = 0; i < 7; i++) {
        const x = (i - 3) * 0.046;
        mir(0.32 + (i % 3) * 0.075, 0.064, [Math.abs(x), 0.205, -0.03 - Math.abs(x) * 0.5], [Math.sign(x) * (Math.abs(x) * 3 + 0.05), 1, -0.58], -1.25);
      }
      mir(0.25, 0.062, [0.102, 0.152, -0.06], [1, 0.6, -0.5], -1);
      mir(0.27, 0.062, [0.0, 0.122, -0.14], [0, 0.4, -1], -1);
      bang();
  }

  // ── Accessories & Awakened Form Ornaments ──
  const has = (a: string) => L.acc.includes(a);
  if (has('mask')) {
    mk(sph(0.102, 14, 10), toon('#f1f5f9'), head, 0, -0.002, 0.052, false).scale.set(0.96, 0.64, 0.92);
    mk(box(0.074, 0.009, 0.006), glow('#18181b'), head, 0, -0.025, 0.132, false);
    for (const sx of [-1, 1]) mk(box(0.011, 0.032, 0.006), glow('#18181b'), head, sx * 0.022, -0.038, 0.13, false);
  }
  if (has('goggles')) {
    mk(torus(0.149, 0.012), toon('#1f2937'), head, 0, 0.122, 0, false).rotation.x = Math.PI / 2;
    for (const sx of [-1, 1]) {
      mk(cyl(0.035, 0.035, 0.024, 14), toon('#111827', '', 0, { metal: true }), head, sx * 0.055, 0.122, 0.128, false).rotation.x = Math.PI / 2;
      mk(cyl(0.029, 0.029, 0.026, 14), glow('#00e5ff'), head, sx * 0.055, 0.122, 0.13, false).rotation.x = Math.PI / 2;
    }
  }
  if (has('headband')) {
    mk(torus(0.147, 0.012), toon('#181822'), head, 0, 0.116, 0, false).rotation.x = Math.PI / 2 - 0.05;
    mk(box(0.074, 0.036, 0.01), toon('#cbd5e1', '', 0, { metal: true }), head, 0, 0.116, 0.15, false);
  }
  if (has('earring')) {
    for (const sx of [-1, 1]) {
      mk(torus(0.012, 0.0025), goldMat, head, sx * 0.134, 0.024, 0, false).rotation.y = Math.PI / 2;
      mk(sph(0.011, 8, 6), glow('#ff2e57'), head, sx * 0.135, 0.008, 0, false);
    }
  }
  if (has('visor')) mk(box(0.25, 0.042, 0.052), glow('#ff2040', 0.9), head, 0, 0.06, 0.122, false);
  if (has('halo') || L.form >= 4) {
    const h = mk(torus(0.18, 0.013), glow('#ffd54a'), head, 0, 0.365, -0.02, false); h.rotation.x = Math.PI / 2; spinners.push(h);
    if (L.form >= 4) {
      const h2 = mk(torus(0.23, 0.007), glow('#ff3b5c', 0.85), head, 0, 0.365, -0.02, false); h2.rotation.x = Math.PI / 2 + 0.18; spinners.push(h2);
    }
  }
  if (has('crown') || L.form >= 4) {
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const tall = i % 2 === 0 ? 0.095 : 0.062;
      const c = mk(cone(0.017, tall, 4), toon('#ffd54a', '#ffb300', 0.85, { metal: true }), head, Math.sin(a) * 0.112, 0.22, Math.cos(a) * 0.112, false);
      c.rotation.x = Math.cos(a) * 0.2; c.rotation.z = -Math.sin(a) * 0.2;
    }
    mk(torus(0.112, 0.013), toon('#ffd54a', '#ffb300', 0.85, { metal: true }), head, 0, 0.22, 0, false).rotation.x = Math.PI / 2;
  }
  if (L.form >= 3) {
    for (const sx of [-1, 1]) {
      const g = grp(head, sx * 0.082, 0.205, 0.01); g.rotation.z = -sx * 0.48; g.rotation.x = -0.28;
      mk(cone(0.036, 0.25, 7), toon('#190d2c', L.aura, 0.6), g, 0, 0, 0);
      mk(torus(0.032, 0.006), glow(L.aura), g, 0, 0.03, 0, false).rotation.x = Math.PI / 2;
    }
  }
  if (has('scarf')) {
    mk(torus(0.076, 0.036), toon('#d4143a'), neck, 0, 0.012, 0, false).rotation.x = Math.PI / 2;
    const g = grp(neck, 0.042, 0.0, -0.082); mk(box(0.074, 0.52, 0.014), toon('#d4143a'), g, 0, -0.26, 0, false); cloth.push({ g, q: g.quaternion.clone(), w: 1.5, ph: 0.2 });
    const g2 = grp(neck, -0.042, 0.0, -0.082); mk(box(0.074, 0.4, 0.014), toon('#b01030'), g2, 0, -0.2, 0, false); cloth.push({ g: g2, q: g2.quaternion.clone(), w: 1.7, ph: 1.2 });
  }
  if (has('cape') || L.form >= 3) {
    const g = grp(chest, 0, 0.3, -0.132);
    const cc = L.form >= 3 ? '#0c0820' : L.aura;
    mk(box(0.44, 1.18, 0.016), toon(cc, L.form >= 3 ? L.aura : '', L.form >= 3 ? 0.3 : 0, { side: THREE.DoubleSide }), g, 0, -0.59, 0, false);
    cloth.push({ g, q: g.quaternion.clone(), w: 1.32, ph: 0.7 });
  }

  // ── Articulated Arms, Gauntlets & Pauldrons ──
  const sleeveLong = o.style !== 'tee'; const sleeveM = sleeveLong ? top : skin; const gloveM = L.glove === 'none' ? skin : toon(L.gloveColor);
  const arm = (side: 1 | -1) => {
    const sh = grp(chest, side * 0.215, 0.28, 0); mk(sph(0.058, 12, 10), top, sh, 0, 0, 0, true);
    mk(limb(0.29, 0.048, 0.042), sleeveM, sh, 0, 0, 0);
    if (o.style === 'tee') mk(limb(0.13, 0.051, 0.049), top, sh, 0, 0, 0, false);
    const el = grp(sh, 0, -0.29, 0); mk(sph(0.041, 10, 8), sleeveM, el, 0, 0, 0, false);
    mk(limb(0.27, 0.041, 0.033), L.glove === 'long' ? gloveM : sleeveLong ? sleeveM : skin, el, 0, 0, 0);
    if (L.glove === 'gauntlet' || L.coat === 'armor') {
      mk(limb(0.16, 0.049, 0.043), toon('#7a8294', '', 0, { metal: true }), el, 0, -0.1, 0);
      mk(torus(0.046, 0.006), goldMat, el, 0, -0.11, 0, false).rotation.x = Math.PI / 2;
    }
    const hand = grp(el, 0, -0.29, 0);
    mk(sph(0.047, 12, 10), gloveM, hand, 0, -0.01, 0).scale.set(1, 1.15, 0.85);
    if (L.glove === 'fingerless') mk(box(0.072, 0.03, 0.052), skin, hand, 0, -0.05, 0, false);
    if (L.coat === 'armor' || L.form >= 2 || o.style === 'armorsuit') {
      const pd = mk(sph(0.088, 12, 10), toon(L.form >= 2 ? '#1a1026' : L.coatColor, L.form >= 2 ? L.aura : '', L.form >= 2 ? 0.55 : 0, { metal: true }), sh, side * 0.022, 0.032, 0);
      pd.scale.set(1.14, 0.72, 1.06);
      if (L.form >= 2) {
        const spk = mk(cone(0.024, 0.11, 5), glow(L.aura), sh, side * 0.075, 0.055, 0, false);
        spk.rotation.z = -side * 0.85;
      }
    }
    return { sh, el, hand };
  };
  const aL = arm(1), aR = arm(-1);

  // ── Articulated Legs, Knee Guards & Strapped Combat Boots ──
  const bootM = toon(o.boots);
  const leg = (side: 1 | -1) => {
    const hip = grp(body, side * 0.088, -0.07, 0); mk(limb(0.47, 0.083, 0.063), pants, hip, 0, 0, 0);
    const kn = grp(hip, 0, -0.47, 0); mk(sph(0.056, 10, 8), pants, kn, 0, 0, 0, false); mk(limb(0.45, 0.061, 0.043), pants, kn, 0, 0, 0);
    mk(limb(0.21, 0.054, 0.048), bootM, kn, 0, -0.24, 0);
    mk(torus(0.054, 0.008), trim, kn, 0, -0.245, 0, false).rotation.x = Math.PI / 2; // boot cuff trim
    if (L.coat === 'armor' || o.style === 'armorsuit' || o.style === 'ninja') {
      mk(sph(0.06, 10, 8), toon(L.coat === 'armor' ? L.coatColor : '#1f202e', '', 0, { metal: true }), kn, 0, 0.0, 0.034).scale.set(0.95, 1.05, 0.78);
    }
    const an = grp(kn, 0, -0.45, 0);
    mk(box(0.096, 0.076, 0.25), bootM, an, 0, -0.02, 0.05);
    mk(sph(0.049, 10, 8), bootM, an, 0, -0.02, 0.17).scale.set(1, 0.8, 0.9);
    mk(box(0.102, 0.016, 0.265), toon('#262834'), an, 0, -0.058, 0.05, false); // lugged boot sole
    return { hip, kn, an };
  };
  const lL = leg(1), lR = leg(-1);

  // ── Awakened Form Energy Wings ──
  if (L.form >= 3) {
    const wm = toon(L.aura, L.aura, 1.2, { add: true, opacity: 0.85 });
    for (const sx of [-1, 1]) {
      const wg = grp(chest, sx * 0.085, 0.245, -0.125);
      const n = L.form >= 4 ? 6 : 4;
      for (let i = 0; i < n; i++) {
        const f = grp(wg, 0, 0, 0);
        f.rotation.z = sx * (0.45 + i * 0.25);
        f.rotation.x = 0.36;
        mk(cone(0.048, 0.58 + (n - i) * 0.13, 4), wm, f, 0, 0, 0, false);
      }
      wings.push(wg);
    }
  }
  if (L.form >= 2) mk(sph(0.042, 10, 8), glow(L.aura), chest, 0, 0.2, 0.128, false);

  // ── Multi-Shell Energy Aura + Ground Power Ring ──
  const aura = new THREE.Group(); const auraMats: THREE.Material[] = [];
  const am = new THREE.MeshBasicMaterial({ color: L.aura, map: getAuraTex(), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
  auraMats.push(am);
  for (let i = 0; i < 3; i++) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.42 + i * 0.085, 0.64 + i * 0.11, 2.25 + i * 0.3, 20, 1, true), am);
    m.position.y = 1.0 + i * 0.12;
    m.userData.i = i;
    aura.add(m);
  }
  const groundRing = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.72, 32).rotateX(-Math.PI / 2), am);
  groundRing.position.y = 0.03;
  groundRing.userData.ring = true;
  aura.add(groundRing);
  aura.visible = false; root.add(aura);

  const rig: Rig = {
    root, body, look: L, pose: new Float32Array(N_POSE), tgt: new Float32Array(N_POSE), t: Math.random() * 10, phase: 0, blinkT: 2, flow: 0,
    j: { spine, chest, neck, head, shL: aL.sh, shR: aR.sh, elL: aL.el, elR: aR.el, hipL: lL.hip, hipR: lR.hip, knL: lL.kn, knR: lR.kn, anL: lL.an, anR: lR.an },
    handR: aR.hand, handL: aL.hand, eyes, mouth, brows, hair, cloth, wings, spinners, aura, auraMats, weapon: '', wGroup: [], browBase: faceShape.brow, eyeBase: 1,
  };
  return rig;
}

// ───── Bespoke 3D Weapons Attachment ─────
export function setWeapon(rig: Rig, wtype: string, color: string, big = false, weaponId = '', upgradeLevel = 0) {
  const key = [wtype, color, big, weaponId, upgradeLevel].join('|');
  if (rig.weapon === key) return;
  rig.weapon = key;
  for (const g of rig.wGroup) g.parent?.remove(g);
  rig.wGroup = [];
  if (!wtype) return;

  const built = buildWeaponMesh({
    weaponId,
    wtype,
    color,
    big,
    upgradeLevel,
    castShadow: true,
  });
  rig.handR.add(built.right);
  rig.wGroup.push(built.right);
  if (built.left) {
    rig.handL.add(built.left);
    rig.wGroup.push(built.left);
  }
}

// ───── animation ─────
const kf = (p: number, k: number[][]) => {
  if (p <= k[0][0]) return k[0][1]; for (let i = 1; i < k.length; i++) { if (p <= k[i][0]) { const a = k[i - 1], b = k[i]; const t = (p - a[0]) / (b[0] - a[0]); const e = t * t * (3 - 2 * t); return a[1] + (b[1] - a[1]) * e; } } return k[k.length - 1][1];
};
const bump = (p: number) => Math.sin(Math.min(1, Math.max(0, p)) * Math.PI);

function computePose(rig: Rig, s: AnimState, o: Float32Array) {
  o.fill(0); const t = rig.t; const run = Math.min(1, Math.max(0, (s.speed - 4.5) / 7)); const a = Math.min(1, s.speed / 5);
  const armed = !!s.wtype && s.wtype !== 'special';
  o[P.LSZ] = 0.1; o[P.RSZ] = 0.1; o[P.LEX] = -0.22; o[P.REX] = armed ? -1.1 : -0.22; o[P.RSX] = armed ? -0.35 : 0; o[P.LHZ] = 0.03; o[P.RHZ] = 0.03; o[P.EO] = 1; o[P.MO] = 0;
  const m = s.mode;
  if (m === 'idle' || m === 'run') {
    const breath = Math.sin(t * 1.9);
    const sway = Math.sin(t * 0.95);
    o[P.SX] = breath * 0.024; o[P.HX] = Math.sin(t * 1.15) * 0.034; o[P.HY] = breath * 0.009; o[P.LSZ] += breath * 0.025; o[P.RSZ] += breath * 0.025;
    if (m === 'idle') {
      o[P.HYW] = Math.sin(t * 0.58) * 0.065;
      o[P.SY] = sway * 0.04 + (armed ? -0.14 : 0);
      o[P.RY] = -sway * 0.03 + (armed ? 0.12 : 0);
      o[P.RR] = sway * 0.022;
      o[P.SZ] = -sway * 0.018;
      o[P.HY] += Math.sin(t * 2.2) * 0.01 - (armed ? 0.025 : 0);
      if (armed) { o[P.LHX] = -0.12; o[P.RHX] = 0.12; o[P.LKX] = 0.16; o[P.RKX] = 0.14; o[P.LSX] = -0.18 + breath * 0.03; }
    }
    if (m === 'run' && a > 0.02) {
      const ph = rig.phase; const sn = Math.sin(ph), cs = Math.cos(ph); const A = 0.54 + run * 0.68;
      o[P.LHX] = -sn * A * a; o[P.RHX] = sn * A * a; o[P.LKX] = (Math.max(0, cs) * (0.78 + run * 0.95) + 0.08) * a; o[P.RKX] = (Math.max(0, -cs) * (0.78 + run * 0.95) + 0.08) * a;
      o[P.LAX] = sn * 0.28 * a; o[P.RAX] = -sn * 0.28 * a;
      o[P.RY] = -sn * 0.14 * a; o[P.RR] = sn * 0.055 * a + s.lean * 0.22;
      o[P.LSX] = sn * (0.6 + run * 0.38) * a; o[P.LEX] = -0.35 - run * 0.92; o[P.SY] = sn * 0.24 * a; o[P.SZ] = -sn * 0.05 * a;
      o[P.SX] = 0.07 + run * 0.2; o[P.HX] = -0.06 - run * 0.12; o[P.HYW] = -sn * 0.06 * a;
      o[P.HY] = -Math.abs(cs) * 0.048 * a - run * 0.055;
      if (armed) { o[P.RSX] = -0.34 + sn * 0.22 * a; o[P.REX] = -1.02 + cs * 0.08 * a; } else { o[P.RSX] = -sn * (0.6 + run * 0.38) * a; o[P.REX] = -0.35 - run * 0.92; }
      o[P.RP] = 0.05 + run * 0.12;
    }
  } else if (m === 'air') {
    const up = Math.max(0, Math.min(1, s.vy / 8)); const dn = 1 - up;
    o[P.LHX] = -0.5 - up * 0.4; o[P.LKX] = 0.9 + up * 0.3; o[P.RHX] = 0.2 + dn * 0.3; o[P.RKX] = 0.5 + dn * 0.4;
    o[P.LSZ] = 0.4 + dn * 1.0; o[P.RSZ] = 0.4 + dn * 1.0; o[P.LSX] = -0.6 * up; o[P.RSX] = -0.6 * up; o[P.LEX] = -0.5; o[P.REX] = -0.5; o[P.SX] = 0.05; o[P.HX] = -0.1; o[P.MO] = 0.3;
  } else if (m === 'fly' || m === 'dive') {
    const f = s.fly01; const b = s.boost; const dive = m === 'dive';
    o[P.RP] = dive ? 1.5 : 0.1 + f * 0.9 + b * 0.4; o[P.RR] = s.lean * 0.7; o[P.HX] = -o[P.RP] * 0.75; o[P.HY] = (1 - f) * Math.sin(t * 2.2) * 0.04;
    const fl = Math.sin(t * 9) * 0.05 * b;
    if (dive || b > 0.3) { o[P.LSX] = -2.9 + fl; o[P.RSX] = -2.9 - fl; o[P.LSZ] = 0.05; o[P.RSZ] = 0.05; o[P.LEX] = -0.05; o[P.REX] = armed && !dive ? -0.1 : -0.05; o[P.LHX] = 0.12; o[P.RHX] = 0.12; o[P.LKX] = 0.12; o[P.RKX] = 0.2; o[P.LHZ] = 0.03; o[P.RHZ] = -0.03; o[P.EO] = 0.8; o[P.MO] = 0.5; o[P.BR] = 0.3; }
    else {
      o[P.LSX] = 0.35 - f * 0.4; o[P.RSX] = 0.15 - f * 0.9; o[P.LSZ] = 0.35; o[P.RSZ] = 0.25; o[P.LEX] = -0.4; o[P.REX] = armed ? -1.0 : -0.4;
      o[P.LHX] = -0.1 + Math.sin(t * 2.1) * 0.08 - f * 0.1; o[P.RHX] = 0.1 + Math.sin(t * 2.1 + 1) * 0.08; o[P.LKX] = 0.4 + f * 0.3; o[P.RKX] = 0.3 + f * 0.3; o[P.LAX] = 0.4; o[P.RAX] = 0.4; o[P.SX] = 0.05; o[P.SY] = s.lean * 0.3;
    }
  } else if (m === 'dash') {
    o[P.RP] = 0.75; o[P.HX] = -0.5; o[P.LSX] = 1.1; o[P.RSX] = 1.1; o[P.LEX] = -0.6; o[P.REX] = -0.6; o[P.LHX] = -0.9; o[P.LKX] = 0.9; o[P.RHX] = 0.9; o[P.RKX] = 0.2; o[P.EO] = 0.7; o[P.BR] = 0.3;
  } else if (m === 'land') {
    const c = 1 - s.landP; o[P.HY] = -0.36 * c; o[P.LHX] = -1.0 * c; o[P.RHX] = -0.8 * c; o[P.LKX] = 1.8 * c; o[P.RKX] = 1.7 * c; o[P.SX] = 0.5 * c; o[P.HX] = -0.35 * c; o[P.RSX] = -0.4 * c; o[P.RSZ] = 0.1 + 0.7 * c; o[P.LSZ] = 0.1 + 0.9 * c; o[P.LSX] = 0.3 * c; o[P.LAX] = 0.5 * c; o[P.RAX] = 0.5 * c;
  } else if (m === 'block') {
    o[P.LSX] = -1.2; o[P.RSX] = -1.3; o[P.LSZ] = -0.45; o[P.RSZ] = -0.4; o[P.LEX] = -2.3; o[P.REX] = -2.3; o[P.SX] = 0.15; o[P.HX] = 0.15; o[P.LKX] = 0.4; o[P.RKX] = 0.4; o[P.LHX] = -0.3; o[P.RHX] = 0.2; o[P.BR] = 0.4; o[P.HY] = -0.05;
  } else if (m === 'hit') {
    const h = s.hit; o[P.SX] = -0.35 * h; o[P.HX] = 0.45 * h; o[P.LSX] = 0.6 * h; o[P.RSX] = 0.6 * h; o[P.LSZ] = 0.1 + 0.9 * h; o[P.RSZ] = 0.1 + 0.9 * h; o[P.LKX] = 0.3 * h; o[P.RKX] = 0.5 * h; o[P.EO] = 0.3; o[P.MO] = 0.8; o[P.RP] = -0.2 * h; o[P.BR] = 0.5;
  } else if (m === 'dead') {
    o[P.RP] = -1.5; o[P.HY] = -0.78; o[P.LSZ] = 0.9; o[P.RSZ] = 0.9; o[P.LHZ] = 0.2; o[P.RHZ] = 0.2; o[P.LKX] = 0.1; o[P.RKX] = 0.25; o[P.HX] = 0.2; o[P.EO] = 0.05; o[P.LEX] = -0.3; o[P.REX] = -0.2; o[P.LSX] = 0.4;
  } else if (m === 'transform') {
    const p = Math.min(1, s.transP); const sh = Math.sin(t * 60) * 0.03 * (1 - p * 0.5);
    o[P.LSZ] = 0.4 + 1.0 * Math.min(1, p * 2.2); o[P.RSZ] = 0.4 + 1.0 * Math.min(1, p * 2.2); o[P.LEX] = -0.5 + sh; o[P.REX] = -0.5 - sh; o[P.HX] = -0.5; o[P.SX] = -0.2 + sh; o[P.HY] = 0.12 * p + sh; o[P.LKX] = 0.5; o[P.RKX] = 0.5; o[P.MO] = 1; o[P.BR] = 0.55; o[P.EO] = 0.7; o[P.LSX] = -0.4; o[P.RSX] = -0.4;
  } else if (m === 'ride') {
    o[P.HY] = -0.44; o[P.LHX] = -1.35; o[P.RHX] = -1.35; o[P.LKX] = 1.4; o[P.RKX] = 1.4; o[P.LHZ] = 0.2; o[P.RHZ] = 0.2; o[P.LSX] = -1.15; o[P.RSX] = -1.15; o[P.LEX] = -0.5; o[P.REX] = -0.5; o[P.SX] = 0.35; o[P.HX] = -0.3; o[P.RR] = s.lean * 0.4;
  } else if (m === 'cast') {
    const p = s.castP; const ch = kf(p, [[0, 0], [0.3, 1], [0.5, 0], [1, 0]]); const th = kf(p, [[0, 0], [0.3, 0], [0.45, 1], [1, 0.6]]);
    o[P.LSX] = -0.9 - th * 0.65 + ch * 0.2; o[P.RSX] = -0.9 - th * 0.65 + ch * 0.2; o[P.LSZ] = 0.15 - ch * 0.1; o[P.RSZ] = 0.15 - ch * 0.1; o[P.LEX] = -1.5 + th * 1.4; o[P.REX] = -1.5 + th * 1.4; o[P.SX] = -0.1 * ch + 0.12 * th; o[P.HX] = -0.1;
    o[P.LHX] = -0.4; o[P.RHX] = 0.3; o[P.LKX] = 0.4; o[P.RKX] = 0.3; o[P.MO] = th * 0.6; o[P.BR] = 0.35; o[P.RP] = 0.05;
    if (s.mode === 'cast' && s.fly01 > 0) { o[P.RP] = 0.1 + s.fly01 * 0.5; o[P.LHX] = 0.05; o[P.RHX] = 0.1; }
  } else if (m === 'attack') {
    attackPose(s, o);
  }
  o[P.MO] = Math.max(o[P.MO], 0); o[P.EO] = Math.max(0.05, o[P.EO]);
  if (s.hit > 0 && m !== 'hit' && m !== 'dead') { o[P.SX] -= 0.2 * s.hit; o[P.HX] += 0.2 * s.hit; o[P.MO] = 0.6; o[P.EO] = 0.5; }
}

function attackPose(s: AnimState, o: Float32Array) {
  const p = s.atkP; const c = s.combo % 3; const w = s.wtype; const lvl = bump(p); const alt = s.combo % 2 ? -1 : 1;
  o[P.EO] = 0.85; o[P.BR] = 0.4; o[P.MO] = kf(p, [[0, 0], [0.3, 0.1], [0.5, 0.9], [1, 0]]);
  const lunge = (f: number) => { o[P.LHX] = -0.55 * f; o[P.LKX] = 0.55 * f; o[P.RHX] = 0.45 * f; o[P.RKX] = 0.25 * f; o[P.LHZ] = 0.1 * f; o[P.RHZ] = 0.15 * f; o[P.HY] = -0.07 * f; };
  const fly = s.fly01 > 0.01;
  const R = (a: number[][]) => kf(p, a);
  if (s.heavy && (w === 'sword' || w === 'dagger' || w === 'dual' || w === 'greatsword' || w === 'scythe' || w === '')) {
    o[P.RSX] = R([[0, -0.4], [0.45, -3.1], [0.6, -3.1], [0.75, -0.15], [1, -0.4]]); o[P.LSX] = R([[0, -0.2], [0.45, -2.9], [0.6, -2.9], [0.75, -0.3], [1, -0.2]]); o[P.REX] = R([[0, -1], [0.45, -0.4], [0.75, -0.1], [1, -0.8]]); o[P.LEX] = R([[0, -0.3], [0.45, -0.5], [0.75, -0.1], [1, -0.3]]);
    o[P.SX] = R([[0, 0], [0.45, -0.35], [0.75, 0.6], [1, 0]]); o[P.HX] = R([[0, 0], [0.45, -0.3], [0.75, 0.3], [1, 0]]); o[P.RSZ] = 0.1; o[P.LSZ] = 0.1; o[P.HY] = R([[0, 0], [0.45, 0.05], [0.75, -0.25], [1, 0]]) * (fly ? 0.3 : 1);
    o[P.LHX] = -0.6 * lvl; o[P.RHX] = 0.6 * lvl; o[P.LKX] = 0.9 * lvl; o[P.RKX] = 0.5 * lvl; return;
  }
  if (w === 'spear') {
    o[P.RSX] = R([[0, -0.7], [0.25, -0.3], [0.45, -1.5], [1, -0.7]]); o[P.REX] = R([[0, -1], [0.25, -2.0], [0.45, -0.1], [1, -1]]); o[P.LSX] = R([[0, -1.0], [0.25, -0.8], [0.45, -1.4], [1, -1.0]]); o[P.LEX] = R([[0, -1], [0.25, -1.6], [0.45, -0.3], [1, -1]]);
    o[P.SY] = R([[0, 0], [0.25, -0.6], [0.45, 0.5], [1, 0]]); o[P.SX] = R([[0, 0], [0.25, -0.1], [0.45, 0.25], [1, 0]]); lunge(lvl * 1.6); o[P.LHX] = -0.9 * lvl; o[P.LKX] = 0.7 * lvl; return;
  }
  if (w === 'scythe') {
    o[P.RSX] = -1.25; o[P.LSX] = -1.1; o[P.RSZ] = R([[0, -0.9], [0.3, -1.3], [0.55, 1.1], [1, 0.1]]); o[P.LSZ] = R([[0, -0.6], [0.3, -0.9], [0.55, 0.9], [1, 0.1]]); o[P.REX] = -0.5; o[P.LEX] = -0.7;
    o[P.SY] = R([[0, 1.1], [0.3, 1.4], [0.55, -1.6], [1, 0]]) * alt; o[P.SX] = 0.15; lunge(lvl); return;
  }
  if (w === 'energy' || w === 'special') {
    o[P.RSX] = R([[0, -1.3], [0.15, -1.55], [0.3, -1.3], [1, -1.2]]); o[P.REX] = R([[0, -0.4], [0.15, -0.05], [1, -0.4]]); o[P.LSX] = w === 'special' ? R([[0, -1.0], [0.2, -1.6], [1, -1.0]]) : -0.6; o[P.LEX] = -1.0; o[P.SY] = -0.25; o[P.SX] = R([[0, 0], [0.15, -0.1], [1, 0]]); o[P.HX] = -0.05; lunge(0.4); return;
  }
  if (w === '' || w === 'martial') {
    if (c === 2) { o[P.RHX] = R([[0, 0], [0.3, -0.3], [0.5, -1.55], [1, 0]]); o[P.RKX] = R([[0, 0.2], [0.3, 1.5], [0.5, 0.05], [1, 0.2]]); o[P.LKX] = 0.4; o[P.LHX] = 0.3; o[P.SX] = R([[0, 0], [0.5, 0.3], [1, 0]]) - 0.1; o[P.LSX] = -0.7; o[P.RSX] = 0.6; o[P.LSZ] = 0.6; o[P.RSZ] = 0.6; o[P.LEX] = -1.2; o[P.REX] = -0.7; return; }
    const side = c === 0 ? 'R' : 'L'; const sx = side === 'R' ? P.RSX : P.LSX, ex = side === 'R' ? P.REX : P.LEX, ox = side === 'R' ? P.LSX : P.RSX, oe = side === 'R' ? P.LEX : P.REX;
    o[sx] = R([[0, -0.5], [0.2, -0.2], [0.4, -1.58], [1, -0.5]]); o[ex] = R([[0, -1.8], [0.2, -2.3], [0.4, -0.04], [1, -1.5]]); o[ox] = -0.6; o[oe] = -1.9;
    o[P.SY] = R([[0, 0], [0.2, side === 'R' ? 0.5 : -0.5], [0.4, side === 'R' ? -0.5 : 0.5], [1, 0]]); lunge(lvl); return;
  }
  const two = w === 'greatsword' || c === 2;
  const sd = w === 'dual' && c % 2 === 1 ? 'L' : 'R';
  const aS = sd === 'R' ? P.RSX : P.LSX, aZ = sd === 'R' ? P.RSZ : P.LSZ, aE = sd === 'R' ? P.REX : P.LEX;
  if (c === 0) { o[aS] = R([[0, -0.5], [0.28, -2.6], [0.5, -0.8], [1, -0.4]]); o[aZ] = R([[0, 0.3], [0.28, 1.0], [0.5, -0.3], [1, 0.2]]); o[aE] = R([[0, -0.8], [0.28, -0.4], [0.5, -0.12], [1, -0.8]]); o[P.SY] = R([[0, 0], [0.28, 0.7], [0.5, -0.8], [1, 0]]) * (sd === 'R' ? 1 : -1); o[P.SX] = R([[0, 0], [0.28, -0.1], [0.5, 0.3], [1, 0]]); }
  else if (c === 1) { o[aS] = R([[0, -1.4], [0.25, -1.5], [0.5, -1.45], [1, -0.4]]); o[aZ] = R([[0, 1.3], [0.25, 1.5], [0.5, -0.9], [1, 0.2]]); o[aE] = R([[0, -0.6], [0.5, -0.1], [1, -0.8]]); o[P.SY] = R([[0, 0.9], [0.25, 0.95], [0.5, -1.0], [1, 0]]) * (sd === 'R' ? 1 : -1); o[P.SX] = 0.1 * lvl; }
  else { o[P.RSX] = R([[0, -0.5], [0.3, -3.0], [0.5, -0.2], [1, -0.4]]); o[P.LSX] = R([[0, -0.3], [0.3, -2.8], [0.5, -0.3], [1, -0.2]]); o[P.REX] = R([[0, -1], [0.3, -0.4], [0.5, -0.1], [1, -0.8]]); o[P.LEX] = -0.4 * lvl; o[P.SX] = R([[0, 0], [0.3, -0.25], [0.5, 0.45], [1, 0]]); o[P.HX] = R([[0, 0], [0.3, -0.2], [0.5, 0.25], [1, 0]]); }
  if (two && c !== 2) { o[P.LSX] = o[P.RSX] * 0.9; o[P.LSZ] = o[P.RSZ] * 0.6; o[P.LEX] = -0.6; }
  if (w === 'dual' && c === 2) { o[P.LSX] = o[P.RSX]; }
  lunge(lvl);
}

const smooth = (rate: number, dt: number) => 1 - Math.exp(-rate * dt);
export function updateRig(rig: Rig, s: AnimState, dt: number, speedNorm: number) {
  rig.t += dt; const k = Math.min(0.3, dt);
  if (s.mode === 'run') rig.phase += k * (4.5 + s.speed * 0.62);
  computePose(rig, s, rig.tgt);
  const rate = s.mode === 'attack' ? 34 : s.mode === 'hit' || s.mode === 'cast' ? 22 : s.mode === 'dead' ? 10 : 13; const f = smooth(rate, k);
  for (let i = 0; i < N_POSE; i++) rig.pose[i] += (rig.tgt[i] - rig.pose[i]) * f;
  const q = rig.pose, j = rig.j;
  rig.body.position.y = 0.99 + q[P.HY]; rig.body.rotation.set(q[P.RP], q[P.RY], q[P.RR]);
  j.spine.rotation.set(q[P.SX], q[P.SY], q[P.SZ]); j.chest.rotation.set(q[P.SX] * 0.5, q[P.SY] * 0.6, 0);
  j.neck.rotation.set(q[P.HX] * 0.4, q[P.HYW] * 0.4, 0); j.head.rotation.set(q[P.HX] * 0.6, q[P.HYW] * 0.6, 0);
  j.shL.rotation.set(q[P.LSX], q[P.LSY], q[P.LSZ]); j.shR.rotation.set(q[P.RSX], q[P.RSY], -q[P.RSZ]); j.elL.rotation.x = q[P.LEX]; j.elR.rotation.x = q[P.REX];
  j.hipL.rotation.set(q[P.LHX], 0, q[P.LHZ]); j.hipR.rotation.set(q[P.RHX], 0, -q[P.RHZ]); j.knL.rotation.x = q[P.LKX]; j.knR.rotation.x = q[P.RKX]; j.anL.rotation.x = q[P.LAX] - q[P.LKX] * 0.4 - q[P.LHX] * 0.3; j.anR.rotation.x = q[P.RAX] - q[P.RKX] * 0.4 - q[P.RHX] * 0.3;
  // face
  rig.blinkT -= dt; let blink = 1; if (rig.blinkT < 0) { blink = 0.08; if (rig.blinkT < -0.12) rig.blinkT = 2 + Math.random() * 3; }
  for (const e of rig.eyes) e.scale.y = Math.max(0.06, q[P.EO] * blink);
  rig.mouth.scale.set(1 - q[P.MO] * 0.2, 1 + q[P.MO] * 6, 1);
  rig.brows.forEach((b, i) => { const sx = i === 0 ? -1 : 1; b.rotation.z = sx * -(rig.browBase + q[P.BR]); b.position.y = 0.114 - q[P.BR] * 0.01; });
  // dynamic hair & cloth (pitch wind + lateral whip from spine twist & banking)
  rig.flow = damp2(rig.flow, speedNorm, 6, dt); const fl = rig.flow; const t = rig.t;
  const latWhip = THREE.MathUtils.clamp(-q[P.SY] * 0.45 - s.lean * 0.35, -0.5, 0.5);
  for (const h of rig.hair) {
    const ax = (fl * 0.6 + Math.sin(t * 3.4 + h.ph) * (0.048 + fl * 0.08)) * h.w;
    const az = (latWhip * 0.55 + Math.cos(t * 2.7 + h.ph) * (0.025 + fl * 0.05)) * h.w;
    tq.setFromEuler(tmpEul.set(ax, 0, az));
    h.g.quaternion.copy(h.q).multiply(tq);
  }
  for (const c of rig.cloth) {
    const ax = 0.06 + fl * 0.95 * c.w + Math.sin(t * 4.4 + c.ph) * (0.04 + fl * 0.12);
    const az = latWhip * 0.65 * c.w + Math.cos(t * 3.2 + c.ph) * (0.03 + fl * 0.07);
    tq.setFromEuler(tmpEul.set(ax, 0, az));
    c.g.quaternion.copy(c.q).multiply(tq);
  }
  const wingBeat = s.mode === 'fly' || s.mode === 'dive' ? Math.sin(t * 8.5) * 0.28 : s.mode === 'transform' ? Math.sin(t * 14) * 0.35 : Math.sin(t * 3) * 0.12;
  rig.wings.forEach((w, i) => { const sx = i === 0 ? -1 : 1; w.rotation.y = sx * (0.35 + wingBeat + fl * 0.45); w.rotation.z = sx * (wingBeat * 0.3); });
  for (const sp of rig.spinners) sp.rotation.z += dt * 2;
  // animated weapon rings & orbiting soul wisps
  for (const g of rig.wGroup) {
    g.traverse((c) => {
      if (c.userData.spin !== undefined) {
        const a = t * 3 + c.userData.spin;
        c.position.x = Math.sin(a) * 0.24;
        c.position.y = Math.cos(a) * 0.24;
      }
      if (c.userData.spinRing !== undefined) {
        c.rotation.z += dt * c.userData.spinRing;
      }
    });
  }
}
function damp2(a: number, b: number, k: number, dt: number) { return a + (b - a) * (1 - Math.exp(-k * dt)); }

export function setAura(rig: Rig, intensity: number, color?: string) {
  const v = intensity > 0.02; rig.aura.visible = v; if (!v) return;
  const m = rig.auraMats[0] as THREE.MeshBasicMaterial; m.opacity = Math.min(0.92, intensity * (0.58 + Math.sin(rig.t * 14) * 0.08)); if (color) m.color.set(color);
  rig.aura.children.forEach((c, i) => {
    if (c.userData.ring) {
      const rs = 1 + Math.sin(rig.t * 6) * 0.08 + intensity * 0.22;
      c.scale.set(rs, rs, 1);
      c.rotation.z += 0.03;
      return;
    }
    c.rotation.y += 0.04 * (i + 1);
    const s = 1 + Math.sin(rig.t * 9 + i * 2) * 0.05 + intensity * 0.12;
    c.scale.set(s, 1 + Math.sin(rig.t * 12 + i) * 0.05, s);
  });
}
export function disposeRig(rig: Rig) { rig.root.parent?.remove(rig.root); }
