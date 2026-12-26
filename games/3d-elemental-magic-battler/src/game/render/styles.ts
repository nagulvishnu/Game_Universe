/* The visual language of each element: trails, bursts and 3D projectile bodies. */
import * as THREE from 'three';
import { el } from '../fusion';
import type { Style } from '../types';
import { Particles, SHAPE } from './particles';
import { glowTexture, runeTexture } from './textures';

const colorCache = new Map<string, THREE.Color>();
export const C = (hex: string) => {
  let c = colorCache.get(hex);
  if (!c) { c = new THREE.Color(hex); colorCache.set(hex, c); }
  return c;
};

/** Colors for a style inside an element (fusions keep their own palette). */
export function palette(element: string, i = 0): [THREE.Color, THREE.Color] {
  const d = el(element);
  return i === 0 ? [C(d.color), C(d.color2)] : [C(d.color2), C(d.color)];
}

const R = (s = 1) => (Math.random() - 0.5) * 2 * s;

interface Look { shape: number; solid?: boolean; gravity: number; drag: number; rise: number; life: number; size: number; end: number; alt?: 'smoke' | 'shard' | 'bubble' | 'star' }
const LOOK: Record<Style, Look> = {
  fire: { shape: SHAPE.glow, gravity: -4, drag: 2, rise: 1, life: 0.45, size: 0.75, end: 0.05, alt: 'smoke' },
  water: { shape: SHAPE.bubble, gravity: 9, drag: 1, rise: 1, life: 0.5, size: 0.32, end: 0.12, alt: 'star' },
  earth: { shape: SHAPE.smoke, solid: true, gravity: 1, drag: 3, rise: 0.4, life: 0.6, size: 0.55, end: 1.1, alt: 'shard' },
  wind: { shape: SHAPE.smoke, gravity: 0, drag: 2, rise: 0, life: 0.35, size: 0.5, end: 1.0 },
  lightning: { shape: SHAPE.star, gravity: 0, drag: 5, rise: 0, life: 0.2, size: 0.65, end: 0.1 },
  ice: { shape: SHAPE.shard, gravity: 4, drag: 2, rise: 0.2, life: 0.55, size: 0.45, end: 0.1, alt: 'smoke' },
  nature: { shape: SHAPE.shard, solid: true, gravity: 2.5, drag: 2, rise: 0.4, life: 0.7, size: 0.4, end: 0.2, alt: 'star' },
  metal: { shape: SHAPE.star, gravity: 12, drag: 1, rise: 0.6, life: 0.3, size: 0.3, end: 0.05, alt: 'shard' },
  light: { shape: SHAPE.star, gravity: -1, drag: 3, rise: 0.2, life: 0.5, size: 0.6, end: 0.05 },
  shadow: { shape: SHAPE.smoke, solid: true, gravity: -1.5, drag: 2, rise: 0.4, life: 0.7, size: 0.7, end: 1.2, alt: 'star' },
  sound: { shape: SHAPE.bubble, gravity: 0, drag: 4, rise: 0, life: 0.35, size: 0.3, end: 1.1 },
  poison: { shape: SHAPE.bubble, gravity: -1.5, drag: 2, rise: 0.4, life: 0.7, size: 0.38, end: 0.5, alt: 'smoke' },
  crystal: { shape: SHAPE.shard, gravity: 6, drag: 1.5, rise: 0.7, life: 0.6, size: 0.45, end: 0.1, alt: 'star' },
  gravity: { shape: SHAPE.glow, gravity: 0, drag: 1, rise: 0, life: 0.5, size: 0.4, end: 0.05, alt: 'smoke' },
  time: { shape: SHAPE.bubble, gravity: 0, drag: 3, rise: 0, life: 0.55, size: 0.25, end: 0.8, alt: 'star' },
  arcane: { shape: SHAPE.star, gravity: -0.5, drag: 2.5, rise: 0.2, life: 0.55, size: 0.5, end: 0.05 },
};
const SHAPES = { smoke: SHAPE.smoke, shard: SHAPE.shard, bubble: SHAPE.bubble, star: SHAPE.star };

/** A single particle flavoured by a style. */
export function mote(P: Particles, style: Style, x: number, y: number, z: number, c: THREE.Color, c2: THREE.Color, vx: number, vy: number, vz: number, k = 1) {
  const l = LOOK[style];
  const alt = l.alt && Math.random() < 0.28;
  const dark = style === 'shadow' || (alt && l.alt === 'smoke' && style === 'fire');
  P.emit({
    x, y, z, vx, vy: vy + l.rise * Math.random() * 2, vz,
    color: dark ? (style === 'fire' ? C('#2a1c18') : C('#1c0830')) : Math.random() < 0.5 ? c : c2,
    life: l.life * (0.7 + Math.random() * 0.6) * (alt && l.alt === 'smoke' ? 1.7 : 1),
    size: l.size * k * (0.6 + Math.random() * 0.8),
    end: l.end * k * (alt && l.alt === 'smoke' ? 2.5 : 1),
    gravity: l.gravity, drag: l.drag,
    shape: alt ? SHAPES[l.alt!] : l.shape,
    solid: l.solid || dark,
    alpha: style === 'wind' ? 0.35 : dark ? 0.55 : 1,
  });
}

/** Continuous trail behind a moving thing. */
export function trail(P: Particles, style: Style, x: number, y: number, z: number, c: THREE.Color, c2: THREE.Color, k: number, dt: number) {
  const n = P.count(dt * 55);
  for (let i = 0; i < n; i++) {
    mote(P, style, x + R(0.22 * k), y + R(0.22 * k), z + R(0.22 * k), c, c2, R(0.8), R(0.8), R(0.8), k);
    if (style === 'gravity') {
      const a = Math.random() * 6.28, r = 1.3 * k;
      P.emit({ x: x + Math.cos(a) * r, y: y + R(r), z: z + Math.sin(a) * r, vx: -Math.cos(a) * 4, vz: -Math.sin(a) * 4, color: c2, life: 0.28, size: 0.22, shape: SHAPE.star });
    }
    if (style === 'lightning' && Math.random() < 0.5) P.emit({ x: x + R(0.6 * k), y: y + R(0.6 * k), z: z + R(0.6 * k), color: c2, life: 0.08, size: 0.9 * k, shape: SHAPE.star });
  }
  if (Math.random() < dt * 30) P.emit({ x, y, z, color: c, life: 0.22, size: 1.7 * k, end: 0.3, alpha: 0.45 });
}

/** Impact burst. */
export function splash(P: Particles, style: Style, x: number, y: number, z: number, c: THREE.Color, c2: THREE.Color, size: number) {
  const n = P.count(22 * size);
  const sp = 5 + size * 2.5;
  for (let i = 0; i < n; i++) {
    const a = Math.random() * 6.28, u = R(1), h = Math.sqrt(1 - u * u), v = sp * (0.35 + Math.random() * 0.8);
    mote(P, style, x, y, z, c, c2, Math.cos(a) * h * v, Math.abs(u) * v * 0.8, Math.sin(a) * h * v, Math.min(1.8, 0.7 + size * 0.35));
  }
  P.emit({ x, y, z, color: C('#ffffff'), life: 0.1, size: 1.6 * size, end: 2.4 * size, alpha: 0.6 });
  P.emit({ x, y, z, color: c, life: 0.3, size: 2.2 * size, end: 3 * size, alpha: 0.35 });
}

/* ---------- 3D bodies ---------- */

const energyVert = /* glsl */ `
uniform float time; uniform float distort;
varying vec3 vN; varying vec3 vV; varying vec3 vP; varying float vD;
void main(){
  vec3 p = position;
  float n = sin(p.x*9.0 + time*11.0) * sin(p.y*8.0 - time*9.0) * sin(p.z*10.0 + time*7.0)
          + 0.5*sin(p.x*17.0 - time*13.0 + p.y*15.0);
  p += normal * n * distort;
  vD = n; vP = position;
  vec4 mv = modelViewMatrix * vec4(p,1.0);
  vN = normalize(normalMatrix * normal); vV = -mv.xyz;
  gl_Position = projectionMatrix * mv;
}`;
const energyFrag = /* glsl */ `
uniform float time; uniform vec3 colorA; uniform vec3 colorB; uniform float crack; uniform float opacity;
varying vec3 vN; varying vec3 vV; varying vec3 vP; varying float vD;
void main(){
  float f = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 1.5);
  float w = sin(vP.x*13.0 + time*6.0 + sin(vP.y*11.0 - time*4.0)*2.0) * sin(vP.z*12.0 - time*5.0 + vP.y*7.0);
  vec3 col = mix(colorA, colorB, clamp(w*0.7 + 0.5 + vD*0.3, 0.0, 1.0));
  col += vec3(1.0) * (1.0 - f) * 0.35;
  col += colorB * f * 0.9;
  if (crack > 0.5) {
    float line = 1.0 - smoothstep(0.02, 0.22, abs(w));
    col = mix(vec3(0.09,0.05,0.04), colorA*2.2 + colorB*0.4, line);
  }
  gl_FragColor = vec4(min(col, max(colorA, colorB) * 1.25 + 0.12), opacity);
}`;

const timeUniform = { value: 0 };
export const setShaderTime = (t: number) => { timeUniform.value = t; };

const matCache = new Map<string, THREE.Material>();
function cached<T extends THREE.Material>(key: string, make: () => T): T {
  let m = matCache.get(key) as T | undefined;
  if (!m) { m = make(); matCache.set(key, m); }
  return m;
}
export const energyMat = (a: THREE.Color, b: THREE.Color, distort: number, opacity = 1, crack = 0) =>
  cached(`e${a.getHex()}-${b.getHex()}-${distort}-${opacity}-${crack}`, () => new THREE.ShaderMaterial({
    vertexShader: energyVert, fragmentShader: energyFrag, transparent: opacity < 1, depthWrite: opacity >= 1,
    uniforms: { time: timeUniform, distort: { value: distort }, colorA: { value: a }, colorB: { value: b }, crack: { value: crack }, opacity: { value: opacity } },
  }));
export const additiveMat = (c: THREE.Color, opacity = 0.7) =>
  cached(`a${c.getHex()}-${opacity}`, () => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
export const solidMat = (c: THREE.Color, emissive = 0.35, metal = 0.1, rough = 0.6, opacity = 1) =>
  cached(`s${c.getHex()}-${emissive}-${metal}-${rough}-${opacity}`, () => new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: emissive, metalness: metal, roughness: rough, flatShading: true, transparent: opacity < 1, opacity }));

export const GEO = {
  sphere: new THREE.IcosahedronGeometry(1, 4),
  lowSphere: new THREE.IcosahedronGeometry(1, 1),
  ico: new THREE.IcosahedronGeometry(1, 0),
  octa: new THREE.OctahedronGeometry(1, 0),
  dodeca: new THREE.DodecahedronGeometry(1, 0),
  tetra: new THREE.TetrahedronGeometry(1, 0),
  cone: new THREE.ConeGeometry(1, 1, 7),
  openCone: new THREE.ConeGeometry(1, 1, 18, 1, true).rotateX(-Math.PI / 2).translate(0, 0, -0.5),
  torus: new THREE.TorusGeometry(1, 0.06, 6, 40),
  thinTorus: new THREE.TorusGeometry(1, 0.025, 5, 40),
  crescent: new THREE.TorusGeometry(1, 0.14, 6, 24, Math.PI).rotateX(Math.PI / 2),
  cyl: new THREE.CylinderGeometry(1, 1, 1, 16, 1, true),
  box: new THREE.BoxGeometry(1, 1, 1),
  plane: new THREE.PlaneGeometry(2, 2),
  disc: new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2),
  groundPlane: new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2),
};

export interface Body { obj: THREE.Group; update: (t: number) => void }

const mesh = (g: THREE.BufferGeometry, m: THREE.Material, s = 1) => { const o = new THREE.Mesh(g, m); o.scale.setScalar(s); return o; };

export function glowSprite(c: THREE.Color, size: number, opacity = 0.8) {
  const s = new THREE.Sprite(cached(`g${c.getHex()}-${opacity}`, () => new THREE.SpriteMaterial({ map: glowTexture(), color: c, opacity, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })));
  s.scale.setScalar(size);
  return s;
}

type Updater = (t: number) => void;

function orbiters(g: THREE.Group, ups: Updater[], n: number, geo: THREE.BufferGeometry, mat: THREE.Material, r: number, s: number, speed: number, stretch = 1) {
  for (let i = 0; i < n; i++) {
    const m = mesh(geo, mat, s);
    if (stretch !== 1) m.scale.set(s * 0.45, s * stretch, s * 0.45);
    g.add(m);
    const off = (i / n) * Math.PI * 2;
    ups.push((t) => {
      const a = t * speed + off;
      m.position.set(Math.cos(a) * r, Math.sin(a) * r * 0.75, Math.sin(a * 0.7 + off) * r * 0.5);
      m.rotation.set(a * 1.3, a, a * 0.7);
    });
  }
}

/** Central mass of a projectile for its primary style. */
function core(g: THREE.Group, ups: Updater[], style: Style, c: THREE.Color, c2: THREE.Color) {
  const add = <T extends THREE.Object3D>(o: T) => { g.add(o); return o; };
  const spin = (o: THREE.Object3D, x: number, y: number, z: number) => ups.push((t) => o.rotation.set(t * x, t * y, t * z));
  switch (style) {
    case 'fire': {
      add(mesh(GEO.sphere, energyMat(C('#fff3b0'), c, 0.05), 0.27));
      add(mesh(GEO.sphere, energyMat(c, c2, 0.19, 0.55), 0.42));
      const tail = add(mesh(GEO.openCone, additiveMat(c, 0.45), 1));
      ups.push((t) => tail.scale.set(0.36 + Math.sin(t * 31) * 0.05, 0.36 + Math.cos(t * 27) * 0.05, 1.3 + Math.sin(t * 19) * 0.25));
      break;
    }
    case 'water': {
      add(mesh(GEO.sphere, energyMat(c, c2, 0.09, 0.85), 0.36));
      const drop = add(mesh(GEO.openCone, additiveMat(c, 0.35)));
      drop.scale.set(0.3, 0.3, 0.9);
      break;
    }
    case 'earth': {
      spin(add(mesh(GEO.dodeca, solidMat(c.clone().multiplyScalar(0.55), 0.08, 0, 1), 0.42)), 4, 3, 1);
      break;
    }
    case 'wind': {
      const blade = add(mesh(GEO.crescent, additiveMat(c, 0.85), 0.75));
      blade.position.z = -0.35;
      const blade2 = add(mesh(GEO.crescent, additiveMat(c2, 0.45), 0.5));
      blade2.position.z = -0.5;
      ups.push((t) => { blade.rotation.z = Math.sin(t * 9) * 0.25; blade2.rotation.z = -blade.rotation.z; });
      break;
    }
    case 'lightning': {
      add(mesh(GEO.sphere, energyMat(C('#ffffff'), c, 0.14), 0.24));
      for (let i = 0; i < 3; i++) {
        const arc = add(mesh(GEO.thinTorus, additiveMat(c2, 0.9), 0.42));
        ups.push((t) => arc.rotation.set(Math.sin(t * 37 + i * 9) * 3, Math.cos(t * 29 + i * 5) * 3, 0));
      }
      break;
    }
    case 'ice': {
      const s = add(mesh(GEO.octa, solidMat(c, 0.55, 0.3, 0.1, 0.85)));
      s.scale.set(0.24, 0.24, 0.75);
      ups.push((t) => { s.rotation.z = t * 9; });
      add(mesh(GEO.octa, additiveMat(c2, 0.35))).scale.set(0.36, 0.36, 0.9);
      break;
    }
    case 'nature': {
      const th = add(mesh(GEO.cone, solidMat(c.clone().multiplyScalar(0.6), 0.3)));
      th.scale.set(0.2, 0.95, 0.2); th.rotation.x = Math.PI / 2;
      add(mesh(GEO.lowSphere, additiveMat(c2, 0.35), 0.3));
      break;
    }
    case 'metal': {
      const s = add(mesh(GEO.octa, solidMat(c, 0.2, 0.95, 0.2)));
      s.scale.set(0.16, 0.34, 0.8);
      ups.push((t) => { s.rotation.z = t * 16; });
      break;
    }
    case 'light': {
      add(mesh(GEO.sphere, additiveMat(C('#ffffff'), 0.95), 0.22));
      const a = add(mesh(GEO.octa, additiveMat(c, 0.8))), b = add(mesh(GEO.octa, additiveMat(c, 0.8)));
      a.scale.set(0.9, 0.07, 0.07); b.scale.set(0.07, 0.9, 0.07);
      ups.push((t) => { a.rotation.z = b.rotation.z = t * 3; });
      break;
    }
    case 'shadow': {
      add(mesh(GEO.sphere, energyMat(C('#050008'), C('#160030'), 0.1), 0.34));
      add(mesh(GEO.sphere, energyMat(c, c2, 0.2, 0.4), 0.5));
      break;
    }
    case 'sound': {
      for (let i = 0; i < 3; i++) {
        const ring = add(mesh(GEO.torus, additiveMat(i % 2 ? c2 : c, 0.85)));
        ups.push((t) => {
          const k = (t * 3.5 + i / 3) % 1;
          ring.scale.setScalar(0.18 + (1 - k) * 0.55);
          ring.position.z = 0.3 - k * 1.2;
        });
      }
      add(mesh(GEO.lowSphere, additiveMat(C('#ffffff'), 0.8), 0.13));
      break;
    }
    case 'poison': {
      add(mesh(GEO.sphere, energyMat(c, c2, 0.16, 0.9), 0.33));
      orbiters(g, ups, 4, GEO.lowSphere, additiveMat(c, 0.7), 0.4, 0.12, 6);
      break;
    }
    case 'crystal': {
      const a = add(mesh(GEO.ico, solidMat(c, 0.75, 0.4, 0.05), 0.3));
      spin(a, 3, 5, 2);
      spin(add(mesh(GEO.octa, additiveMat(c2, 0.45), 0.5)), -4, 2, 3);
      break;
    }
    case 'gravity': {
      add(mesh(GEO.sphere, energyMat(C('#000000'), C('#0c0022'), 0.02), 0.34));
      const d = add(mesh(GEO.torus, additiveMat(c, 0.95), 0.62)), d2 = add(mesh(GEO.thinTorus, additiveMat(c2, 0.9), 0.8));
      ups.push((t) => { d.rotation.set(1.3, t * 2, t * 6); d2.rotation.set(1.8, -t * 3, t * 4); });
      break;
    }
    case 'time': {
      add(mesh(GEO.sphere, energyMat(c, c2, 0.03), 0.2));
      for (let i = 0; i < 3; i++) {
        const ring = add(mesh(GEO.thinTorus, additiveMat(i === 1 ? c2 : c, 0.95), 0.38 + i * 0.11));
        ups.push((t) => ring.rotation.set(t * (2 + i), t * (i === 1 ? -3 : 1.5), i));
      }
      break;
    }
    case 'arcane': {
      add(mesh(GEO.sphere, energyMat(C('#ffffff'), c, 0.07), 0.24));
      const rune = add(mesh(GEO.plane, cached(`rn${c.getHex()}`, () => new THREE.MeshBasicMaterial({ map: runeTexture(), color: c2, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })), 0.62));
      ups.push((t) => { rune.rotation.z = t * 4; });
      break;
    }
  }
}

/** Satellite decoration of a style — used on top of another style's core for fusions. */
function decor(g: THREE.Group, ups: Updater[], style: Style, c: THREE.Color, c2: THREE.Color, fused: boolean) {
  const r = fused ? 0.68 : 0.55;
  switch (style) {
    case 'fire': if (fused) orbiters(g, ups, 3, GEO.sphere, energyMat(c, c2, 0.3, 0.7), r, 0.15, 9); break;
    case 'water': if (fused) { orbiters(g, ups, 3, GEO.sphere, energyMat(c, c2, 0.15, 0.6), r, 0.16, -7); g.add(mesh(GEO.sphere, energyMat(c, c2, 0.1, 0.35), 0.55)); } break;
    case 'earth': orbiters(g, ups, 5, GEO.dodeca, solidMat(C('#7a5a3a'), 0.1, 0, 1), r, 0.13, 5); break;
    case 'wind': { const a = mesh(GEO.thinTorus, additiveMat(c2, 0.6), 0.72), b = mesh(GEO.thinTorus, additiveMat(c, 0.45), 0.55); b.position.z = -0.4; g.add(a, b); ups.push((t) => { a.rotation.set(0.5, t * 9, 0); b.rotation.set(-0.6, -t * 7, 0); }); break; }
    case 'lightning': if (fused) for (let i = 0; i < 4; i++) { const arc = mesh(GEO.thinTorus, additiveMat(C('#cfe8ff'), 0.9), 0.55); g.add(arc); ups.push((t) => { arc.rotation.set(Math.sin(t * 41 + i * 7) * 3, Math.cos(t * 33 + i * 3) * 3, 0); arc.visible = Math.sin(t * 50 + i * 2) > -0.3; }); } break;
    case 'ice': orbiters(g, ups, 4, GEO.octa, solidMat(c2, 0.6, 0.2, 0.1, 0.9), r, 0.2, 6, 1.1); break;
    case 'nature': orbiters(g, ups, 5, GEO.octa, solidMat(C('#4fd060'), 0.45), r, 0.15, 7, 1); break;
    case 'metal': orbiters(g, ups, 4, GEO.octa, solidMat(C('#d8e4f0'), 0.25, 0.95, 0.2), r, 0.28, 11, 1.2); break;
    case 'light': if (fused) orbiters(g, ups, 4, GEO.octa, additiveMat(c2, 0.9), r, 0.12, 5); break;
    case 'shadow': if (fused) g.add(mesh(GEO.sphere, energyMat(C('#20003c'), c2, 0.24, 0.35), 0.6)); break;
    case 'sound': if (fused) { const ring = mesh(GEO.torus, additiveMat(c2, 0.7)); g.add(ring); ups.push((t) => ring.scale.setScalar(0.4 + ((t * 3) % 1) * 0.6)); } break;
    case 'poison': orbiters(g, ups, 5, GEO.lowSphere, additiveMat(C('#9dff20'), 0.6), r, 0.1, 8); break;
    case 'crystal': orbiters(g, ups, 5, GEO.octa, solidMat(c2, 0.85, 0.3, 0.05), r, 0.22, 4, 1); break;
    case 'gravity': orbiters(g, ups, 6, GEO.tetra, solidMat(c, 0.6), r + 0.15, 0.07, 10); break;
    case 'time': { const a = mesh(GEO.thinTorus, additiveMat(c, 0.8), 0.75), b = mesh(GEO.thinTorus, additiveMat(c2, 0.8), 0.85); g.add(a, b); ups.push((t) => { a.rotation.set(t * 3, 0.6, 0); b.rotation.set(0.9, -t * 2, 0); }); break; }
    case 'arcane': if (fused) orbiters(g, ups, 3, GEO.ico, additiveMat(c2, 0.85), r, 0.12, 6); break;
  }
}

export function buildBody(element: string): Body {
  const d = el(element);
  const [c, c2] = palette(element);
  const g = new THREE.Group();
  const ups: Updater[] = [];
  const [a, b] = d.styles;
  if (a === 'fire' && b === 'earth') {
    /* molten rock: glowing cracks */
    const rock = mesh(GEO.lowSphere, energyMat(c, c2, 0.08, 1, 1), 0.45);
    g.add(rock);
    ups.push((t) => rock.rotation.set(t * 3, t * 2, 0));
    decor(g, ups, 'earth', c, c2, true);
    decor(g, ups, 'fire', c, c2, true);
  } else {
    core(g, ups, a, c, c2);
    decor(g, ups, a, c, c2, false);
    if (b) decor(g, ups, b, c2, c, true);
    if (d.styles[2]) decor(g, ups, d.styles[2], c, c2, true);
  }
  g.add(glowSprite(c, b ? 2.3 : 1.7, 0.55));
  return { obj: g, update: (t) => { for (const u of ups) u(t); } };
}

/** Crescent wall used by wave spells. Local +Z is the travel direction. */
export function buildWave(element: string, half: number): Body {
  const [c, c2] = palette(element);
  const g = new THREE.Group();
  const geo = new THREE.CylinderGeometry(1, 1, 1, 24, 3, true, -0.9, 1.8);
  const a = new THREE.Mesh(geo, energyMat(c, c2, 0.06, 0.55));
  const b = new THREE.Mesh(geo, additiveMat(c, 0.35));
  const rad = half / Math.sin(0.9);
  a.position.z = b.position.z = -rad;
  g.add(a, b);
  return {
    obj: g,
    update: (t) => {
      const h = 1.2 + Math.sin(t * 14) * 0.2;
      a.scale.set(rad, h, rad);
      b.scale.set(rad * 1.04, h * 0.55, rad * 1.04);
      b.position.y = h * 0.35;
    },
  };
}
