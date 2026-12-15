import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { CHENNAI_LANDMARKS } from '../game/world/chennai';
import { lots, P, WORLD_W } from '../game/world/city';

type Surface = 'stone' | 'glass' | 'leaf' | 'water' | 'light';
/** Merge static details by surface, rather than creating a draw call for every ornament. */
class Sculpture {
  parts = new Map<Surface, THREE.BufferGeometry[]>();
  add(g: THREE.BufferGeometry, color: string, x: number, y: number, z: number, surface: Surface = 'stone', rotation: [number, number, number] = [0, 0, 0]) {
    g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...rotation)));
    g.translate(x, y, z);
    const c = new THREE.Color(color), n = g.attributes.position.count;
    const colors = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { colors[i * 3] = c.r; colors[i * 3 + 1] = c.g; colors[i * 3 + 2] = c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const arr = this.parts.get(surface) ?? []; arr.push(g); this.parts.set(surface, arr);
  }
  box(x: number, y: number, z: number, w: number, h: number, d: number, c: string, surface: Surface = 'stone', ry = 0) { this.add(new THREE.BoxGeometry(w, h, d), c, x, y, z, surface, [0, ry, 0]); }
  cyl(x: number, y: number, z: number, r: number, h: number, c: string, rTop = r) { this.add(new THREE.CylinderGeometry(rTop, r, h, 10), c, x, y, z); }
  ball(x: number, y: number, z: number, sx: number, sy: number, sz: number, c: string, surface: Surface = 'stone', ry = 0) { const g = new THREE.SphereGeometry(1, 10, 7); g.scale(sx, sy, sz); this.add(g, c, x, y, z, surface, [0, ry, 0]); }
  finish(name: string, x: number, z: number) {
    const group = new THREE.Group(); group.name = `landmark:${name}`; group.position.set(x, 0, z);
    for (const [surface, parts] of this.parts) {
      const geo = mergeGeometries(parts, false); parts.forEach(g => g.dispose());
      if (!geo) throw new Error(`Unable to merge ${name}/${surface}`);
      const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: surface === 'glass' ? 0.18 : surface === 'water' ? 0.24 : 0.8, metalness: surface === 'glass' ? 0.45 : surface === 'water' ? 0.25 : 0.04 });
      if (surface === 'glass') { mat.emissive.set('#31596b'); mat.emissiveIntensity = 0.18; }
      if (surface === 'light') { mat.emissive.set('#ffcd83'); mat.emissiveIntensity = 0.45; }
      const mesh = new THREE.Mesh(geo, mat); mesh.name = `${name}:${surface}`; mesh.castShadow = surface !== 'water'; mesh.receiveShadow = true; group.add(mesh);
    }
    return group;
  }
}

function bench(s: Sculpture, x: number, z: number, ry = 0) {
  // Local bench orientations are composed to keep long park walkways unobstructed.
  const c = Math.cos(ry), n = Math.sin(ry);
  const b = (xx: number, y: number, zz: number, w: number, h: number, d: number, col: string) => s.box(x + xx * c + zz * n, y, z - xx * n + zz * c, w, h, d, col, 'stone', ry);
  b(0, 0.65, 0, 3.5, 0.18, 1, '#9b6541'); b(0, 1.2, -0.45, 3.5, 0.75, 0.14, '#b27b4e');
  b(-1.2, 0.35, 0, 0.18, 0.6, 0.8, '#354e47'); b(1.2, 0.35, 0, 0.18, 0.6, 0.8, '#354e47');
}
function palm(s: Sculpture, x: number, z: number, h = 8) {
  s.cyl(x, h / 2, z, 0.32, h, '#8c7152', 0.2);
  for (let a = 0; a < 6; a++) {
    const r = a * Math.PI / 3;
    s.ball(x + Math.sin(r) * 1.9, h - 0.1, z + Math.cos(r) * 1.9, 0.6, 0.25, 3.1, '#408353', 'leaf', r);
  }
  s.ball(x, h - 0.4, z, 0.5, 0.45, 0.5, '#a99550');
}
function temple(s: Sculpture, alternate: boolean) {
  const cream = '#f1dfbc', red = '#ae493d';
  s.box(0, 0.26, 0, 70, 0.18, 68, '#d6bea0');
  s.box(0, 0.38, -7, 8, 0.08, 50, '#f0d4b2');
  // Split the front wall so the player can walk through the gateway.
  for (const x of [-22.5, 22.5]) s.box(x, 1.5, -33, 23, 3, 2, cream);
  for (const x of [-34, 34]) s.box(x, 1.5, 0, 2, 3, 68, cream);
  s.box(0, 1.5, 33, 68, 3, 2, cream);
  for (let x = -32; x <= 32; x += 4) { if (Math.abs(x) > 11) s.box(x, 1.5, -34.05, 1.7, 3, 0.08, red); s.box(x, 1.5, 34.05, 1.7, 3, 0.08, red); }
  for (let z = -30; z <= 30; z += 4) for (const x of [-35.05, 35.05]) s.box(x, 1.5, z, 0.08, 3, 1.7, red);
  const palette = alternate ? ['#bc9cdd', '#77c4bf', '#e4ad86', '#b4c8e3', '#d78f9e'] : ['#e9af84', '#76c2c3', '#ab99ce', '#dc9aad', '#8fb5d8'];
  // Two piers and a lintel, not an invisible solid block across the entrance.
  s.box(-8, 2.4, -29, 5, 4.8, 8, '#c7a484'); s.box(8, 2.4, -29, 5, 4.8, 8, '#c7a484');
  for (let level = 0; level < 7; level++) {
    const w = 23 - level * 2.45, y = 5.6 + level * 2.25;
    s.box(0, y, -29, w, 1.8, 10 - level * 0.85, palette[level % palette.length]);
    s.box(0, y + 1, -29, w + 1.1, 0.28, 10.5 - level * 0.85, cream);
    for (let q = -2; q <= 2; q++) {
      const x = q * w / 5.2, z = -34.15 + level * 0.4;
      s.ball(x, y + 0.14, z, 0.38, 0.56, 0.32, palette[(level + q + 7) % palette.length]);
      s.ball(x, y + 0.78, z, 0.25, 0.26, 0.25, '#f6d99a');
    }
  }
  for (let x = -3; x <= 3; x += 1.5) { s.cyl(x, 21.3, -29, 0.23, 1.2, '#d8ad53', 0.08); s.ball(x, 22, -29, 0.26, 0.36, 0.26, '#e9c675'); }
  // Rear pillared mandapam and a small vimana, intentionally no deity representation.
  s.box(0, 0.6, 20, 30, 0.7, 22, cream);
  for (const x of [-12, -6, 6, 12]) for (const z of [12, 27]) { s.cyl(x, 3.3, z, 0.55, 5.5, '#c5ad8c'); s.box(x, 6, z, 1.5, 0.5, 1.5, cream); }
  s.box(0, 6.6, 20, 31, 1, 23, '#c79b72');
  for (let i = 0; i < 4; i++) s.box(0, 7.6 + i * 1.4, 20, 13 - i * 2.4, 1.25, 12 - i * 2, palette[i]);
  s.cyl(0, 14, 20, 0.45, 1.7, '#e4bf68', 0.06);
  bench(s, -25, 11, Math.PI / 2); bench(s, 25, 11, -Math.PI / 2);
  // Street-side flower stalls (off the curb pickup corridor).
  for (const x of [-23, 23]) { s.box(x, 1.1, -40, 4, 1.7, 2, '#98704d'); s.box(x, 2.7, -40, 4.7, 0.2, 2.7, '#bd665c'); for (let n = 0; n < 5; n++) s.ball(x - 1.5 + n * 0.75, 2.03, -40, 0.38, 0.16, 0.4, n % 2 ? '#f6ce57' : '#f4eee4'); }
}
function garden(s: Sculpture) {
  s.box(0, 0.24, 0, 79, 0.12, 79, '#759c64');
  s.box(0, 0.34, 0, 6, 0.08, 80, '#d9c8a2'); s.box(0, 0.34, 0, 80, 0.08, 6, '#d9c8a2');
  const ring = new THREE.TorusGeometry(25, 1.8, 4, 44); ring.scale(1, 1, 0.035); s.add(ring, '#d9c8a2', 0, 0.35, 0, 'stone', [Math.PI / 2, 0, 0]);
  s.cyl(12, 0.4, 12, 9, 0.25, '#b7ac8b'); s.ball(12, 0.57, 12, 8.5, 0.12, 8.5, '#4895a2', 'water');
  for (const x of [-30, 30]) for (const z of [-19, 8, 28]) bench(s, x, z, x < 0 ? Math.PI / 2 : -Math.PI / 2);
  for (const x of [-16, -7]) for (const z of [-27, -17]) s.cyl(x, 2, z, 0.18, 3.6, '#977d59');
  for (let i = 0; i < 8; i++) s.box(-11.5, 3.9, -27 + i * 1.45, 12, 0.2, 0.35, '#a28660');
  for (let i = 0; i < 20; i++) { const a = i * Math.PI / 10; s.ball(Math.sin(a) * 33, 0.8, Math.cos(a) * 33, 1.3, 0.65, 1.2, i % 3 ? '#568b4e' : '#c88b99', 'leaf'); }
}
function terminal(s: Sculpture, w: number, d: number) {
  s.box(0, 6, 0, w, 12, d, '#e3e4de');
  s.box(0, 6, d / 2 + 0.04, w - 3, 9, 0.1, '#4d849c', 'glass');
  for (let x = -w / 2 + 4; x < w / 2; x += 7) { s.box(x, 6, d / 2 + 0.15, 0.25, 11, 0.25, '#d3ddd9'); s.box(x, 2.3, d / 2 + 1, 0.3, 4.6, 0.3, '#a7b8bb'); }
  for (let x = -w / 2 + 5; x < w / 2; x += 10) s.ball(x, 12.2, 0, 7.4, 1.4, d / 2 + 3, '#d7dfe0');
  s.box(0, 4.8, d / 2 + 3, w + 4, 0.45, 6, '#e6e8d9');
  s.cyl(w / 2 + 12, 12, -3, 2.4, 24, '#acbfc3'); s.cyl(w / 2 + 12, 25.5, -3, 5, 4, '#446b7b', 5.6); s.cyl(w / 2 + 12, 28, -3, 5.8, 0.8, '#e7e4da');
}
function mall(s: Sculpture, w: number, d: number) {
  s.box(0, 10.5, 0, w, 21, d, '#ead5bf');
  s.box(0, 11, -d / 2 - 0.08, w - 5, 16, 0.15, '#55798c', 'glass');
  for (let y = 5; y < 22; y += 5) s.box(0, y, -d / 2 - 0.35, w, 0.65, 0.6, '#d9ae84');
  for (let x = -w / 2 + 4; x < w / 2; x += 5) s.box(x, 11, -d / 2 - 0.3, 0.35, 19, 0.45, '#dcc8ad');
  s.box(0, 4.4, -d / 2 - 2, w * 0.65, 0.4, 5, '#875654');
  s.box(0, 2.1, -d / 2 - 0.6, 5, 4.2, 0.3, '#3c5c6e', 'glass');
  s.ball(0, 21.5, 0, w * 0.35, 4, d * 0.3, '#7594a0', 'glass');
  for (const x of [-w * 0.4, w * 0.4]) { s.cyl(x, 0.7, -d / 2 - 2, 1.2, 1.3, '#bd9a75'); s.ball(x, 2, -d / 2 - 2, 1.3, 1.1, 1.3, '#507953', 'leaf'); }
}
function station(s: Sculpture, w: number, d: number) {
  s.box(0, 7, 0, w, 14, d, '#b85645');
  s.box(0, 14.3, 0, w + 1, 0.8, d + 1, '#efd8b4');
  for (let x = -w / 2 + 4; x < w / 2; x += 6) {
    s.box(x, 4.1, -d / 2 - 0.12, 3.3, 5, 0.2, '#edd6b9'); s.box(x, 4, -d / 2 - 0.25, 2.6, 4.4, 0.12, '#374a51', 'glass');
    s.ball(x, 6.15, -d / 2 - 0.15, 1.65, 1.65, 0.12, '#eed5b1');
    s.ball(x, 6.1, -d / 2 - 0.3, 1.2, 1.2, 0.1, '#374a51', 'glass');
  }
  s.box(0, 16, -d / 2 + 3, 7.5, 20, 7.5, '#c36a52'); s.box(0, 23, -d / 2 + 3, 8.5, 1, 8.5, '#f2ddbb');
  s.add(new THREE.ConeGeometry(6, 7, 4), '#7c6055', 0, 29, -d / 2 + 3, 'stone', [0, Math.PI / 4, 0]);
  s.ball(0, 21, -d / 2 - 0.9, 2, 2, 0.16, '#f4e3bb');
  s.box(0, 21.6, -d / 2 - 1.1, 0.12, 1.4, 0.1, '#3e4146'); s.box(0.55, 21, -d / 2 - 1.1, 1.2, 0.12, 0.1, '#3e4146');
}
function harbor(s: Sculpture) {
  s.box(0, 0.3, 0, 80, 0.3, 80, '#9ba5a4');
  const colors = ['#b8624a', '#377f88', '#d3a95a', '#507a9a'];
  for (let row = 0; row < 3; row++) for (let col = 0; col < 3; col++) for (let level = 0; level < (col % 2 ? 1 : 2); level++) {
    const x = -24 + col * 12, z = -16 + row * 17, y = 1.45 + level * 2.5;
    s.box(x, y, z, 11.5, 2.5, 9.8, colors[(row + col + level) % 4]);
    for (let q = -5; q <= 5; q += 1.5) s.box(x + q, y, z - 4.95, 0.12, 2.3, 0.12, '#aab7b0');
  }
  for (const z of [-24, 25]) {
    for (const x of [20, 38]) s.box(x, 14, z, 1.5, 28, 2, '#e7b24f');
    s.box(31, 28.5, z, 50, 1.6, 2.5, '#d6a345'); s.box(48, 20, z, 0.16, 16, 0.16, '#535e62'); s.box(48, 11.5, z, 3, 1.2, 2, '#394d54');
    s.box(24, 24.5, z - 2, 6, 3, 4, '#e3e3d4');
  }
  // Pier reaches the sea; the ship is offshore, not parked on the beach.
  s.box(90, 0.85, 0, 100, 1.1, 60, '#8d9c9e');
  s.box(165, 1.8, 0, 20, 5, 74, '#324c5d'); s.box(165, 4.6, 0, 21, 0.5, 72, '#a6a7a1');
  s.box(165, 8, 27, 14, 8, 14, '#e5dfc8'); s.box(165, 10, 34.2, 10, 2, 0.2, '#406d7e', 'glass');
  for (let q = 0; q < 4; q++) s.box(165, 6.5, -25 + q * 12, 15, 3, 10, colors[q]);
}
function marina(s: Sculpture) {
  // Located in the open eastern half of the coastal block.
  s.cyl(0, 0.5, 0, 6.5, 0.7, '#d9c3a5');
  for (let i = 0; i < 6; i++) s.cyl(0, 2.7 + i * 4.3, 0, 3.4, 4.3, i % 2 ? '#f0e5cf' : '#ba5949', 3.3);
  s.cyl(0, 29, 0, 4.3, 1.1, '#e0d1b7'); s.cyl(0, 30.8, 0, 2.8, 2.5, '#457a8e'); s.cyl(0, 32.6, 0, 3.6, 0.9, '#b75b4e', 0.4);
  const promenadeX = WORLD_W + 22 - (8 * P + 78);
  s.box(promenadeX, 0.21, 0, 24, 0.22, 9 * P, '#cdb995');
  s.box(promenadeX - 13, 0.4, 0, 0.4, 0.5, 9 * P, '#f2dfbf');
  for (let z = -4 * P; z <= 4 * P; z += 42) { bench(s, promenadeX + 6, z, -Math.PI / 2); palm(s, promenadeX - 7, z + 12, 7 + (z % 3)); }
  for (let n = 0; n < 6; n++) {
    const z = -175 + n * 63;
    s.ball(promenadeX + 25, 0.65, z, 2.4, 0.8, 6, n % 2 ? '#628fa5' : '#bc7560');
    s.box(promenadeX + 25, 1.2, z, 2.5, 0.15, 7, '#d6b584');
  }
}
function aircraft(s: Sculpture, x: number, z: number) {
  // Fuselage along X, aligned with the runway, unlike the old vertical cylinders.
  s.ball(x, 2.9, z, 15, 1.4, 1.6, '#e9e9df');
  s.box(x, 2.7, z, 5, 0.3, 26, '#d0d9db'); s.box(x - 11, 3.2, z, 3, 0.25, 10, '#9cb7bd');
  s.box(x - 12, 5.1, z, 3.8, 4.5, 0.3, '#bd6150');
  for (const side of [-1, 1]) { s.ball(x + 2, 1.9, z + side * 5, 2.6, 0.8, 0.8, '#758d99'); s.cyl(x - 3, 0.8, z + side * 1, 0.35, 1.2, '#3a454c'); }
  for (let a = -8; a < 10; a += 1.8) for (const side of [-1, 1]) s.ball(x + a, 3.25, z + side * 1.55, 0.35, 0.25, 0.06, '#507b91', 'glass');
}

export function buildChennaiLandmarks(): THREE.Group {
  const root = new THREE.Group(); root.name = 'Chennai — compact city landmarks';
  for (const landmark of CHENNAI_LANDMARKS) {
    const s = new Sculpture(); let x = landmark.block[0] * P + P / 2, z = landmark.block[1] * P + P / 2;
    if (landmark.kind === 'temple') temple(s, landmark.id.includes('marundeeswarar'));
    else if (landmark.kind === 'park') garden(s);
    else if (landmark.kind === 'harbor') harbor(s);
    else if (landmark.kind === 'beach') { x = 8 * P + 78; marina(s); }
    else {
      const lot = lots.find(l => l.special === landmark.id);
      if (!lot) continue;
      x = (lot.x0 + lot.x1) / 2; z = (lot.z0 + lot.z1) / 2;
      const w = lot.x1 - lot.x0, d = lot.z1 - lot.z0;
      if (landmark.kind === 'airport') terminal(s, w, d);
      if (landmark.kind === 'mall') mall(s, w, d);
      if (landmark.kind === 'railway') station(s, w, d);
    }
    root.add(s.finish(landmark.id, x, z));
  }
  const apron = new Sculpture(); aircraft(apron, 155, 85); aircraft(apron, 350, 85); aircraft(apron, 465, 85); root.add(apron.finish('airport-apron', 0, 0));
  return root;
}

export function disposeChennaiLandmarks(root: THREE.Group) {
  root.traverse(obj => { if (obj instanceof THREE.Mesh) { obj.geometry.dispose(); const materials = Array.isArray(obj.material) ? obj.material : [obj.material]; materials.forEach(m => m.dispose()); } });
}
