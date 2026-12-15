import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { P, RW, WORLD_W, districtOfBlock } from '../game/world/city';

/** Sidewalk treatments, not a replacement road graph: existing GPS/save coordinates stay stable. */
export function buildNeighborhoodStreets() {
  const root = new THREE.Group(); root.name = 'chennai-neighborhood-streets';
  const batches = new Map<string, THREE.BufferGeometry[]>();
  const tile = (x: number, z: number, w: number, d: number, color: string) => {
    const g = new THREE.PlaneGeometry(w, d); g.rotateX(-Math.PI / 2); g.translate(x, 0.075, z);
    const list = batches.get(color) ?? []; list.push(g); batches.set(color, list);
  };
  for (let i = 0; i < 9; i++) for (let j = 0; j < 10; j++) {
    const district = districtOfBlock(i, j), x = i * P, z = j * P;
    if (district === 'residential') {
      // Terracotta walking edge and chalk kolam diamonds, clear of junctions/traffic lanes.
      tile(x + 52, z + RW / 2 + 2, 70, 2.4, '#b58b6b');
      for (let n = 0; n < 4; n++) {
        const g = new THREE.RingGeometry(0.48, 0.56, 4); g.rotateZ(Math.PI / 4); g.rotateX(-Math.PI / 2); g.translate(x + 28 + n * 16, 0.09, z + 9);
        const list = batches.get('#f5e6c9') ?? []; list.push(g); batches.set('#f5e6c9', list);
      }
    } else if (district === 'it') {
      tile(x + 52, z + 9, 72, 2.2, '#697f89'); tile(x + 52, z + 9, 60, 0.22, '#b2d7d1');
    } else if (district === 'commercial') {
      for (let n = 0; n < 12; n++) tile(x + 19 + n * 6, z + 9, 5.7, 2.6, n % 2 ? '#9e7171' : '#d4b5a0');
    } else if (district === 'airport') {
      tile(x + 52, z + 9, 72, 2.3, '#70878b');
      for (let n = 0; n < 8; n++) tile(x + 24 + n * 8, z + 9, 3, 0.4, '#e1d7a2');
    } else if (district === 'industrial') {
      for (let n = 0; n < 14; n++) tile(x + 17 + n * 5, z + 8.2, 2.5, 0.8, n % 2 ? '#b8a143' : '#464f55');
    }
  }
  // Curved coastal pedestrian lane, outside the road grid but inside the sandy promenade.
  for (let n = 0; n < 100; n++) {
    const z = n * 10 + 5, x = WORLD_W + 23 + Math.sin(z / 95) * 7;
    tile(x, z, 4.2, 10.5, '#c7b89a');
    tile(x - 2.15, z, 0.16, 10.5, '#eee1b7');
  }
  for (const [color, list] of batches) {
    const merged = mergeGeometries(list, false); list.forEach((g) => g.dispose());
    if (merged) { const material = new THREE.MeshStandardMaterial({ color, roughness: 0.95, side: THREE.DoubleSide }); const mesh = new THREE.Mesh(merged, material); mesh.receiveShadow = true; root.add(mesh); }
  }
  return root;
}
