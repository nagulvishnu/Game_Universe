import * as THREE from 'three';
import { Geo } from '../models/toon';

const cache = new Map<string, THREE.BufferGeometry>();

/** Shared vegetation / rock geometry used by instanced meshes. */
export function propGeometry(kind: string): THREE.BufferGeometry {
  let g = cache.get(kind);
  if (g) return g;
  const b = new Geo();
  switch (kind) {
    case 'oak':
      b.cyl(0x6b4a30, 0.22, 0.42, 3, { p: [0, 1.5, 0] }, 7).cyl(0x6b4a30, 0.07, 0.13, 1.4, { p: [0.5, 2.9, 0], r: [0, 0, -0.8] }, 5)
        .add(new THREE.IcosahedronGeometry(1.7, 1), 0x4c9a45, { p: [0, 4.1, 0], s: [1.15, 0.85, 1.15] })
        .add(new THREE.IcosahedronGeometry(1.15, 1), 0x66b552, { p: [1.15, 3.5, 0.3] }).add(new THREE.IcosahedronGeometry(1.1, 1), 0x3d8440, { p: [-1.0, 3.4, -0.5] })
        .add(new THREE.IcosahedronGeometry(0.9, 1), 0x7cc660, { p: [0.2, 5.2, 0.2] });
      break;
    case 'ancient':
      b.cyl(0x55402d, 0.55, 1.1, 7, { p: [0, 3.5, 0] }, 9);
      for (let i = 0; i < 5; i++) { const a = i * 1.26; b.cone(0x55402d, 0.35, 2, { p: [Math.cos(a) * 0.95, 0.4, Math.sin(a) * 0.95], r: [Math.sin(a) * 1.1, 0, -Math.cos(a) * 1.1] }, 5).add(new THREE.IcosahedronGeometry(2.1, 1), i % 2 ? 0x2f6f3c : 0x3f8a48, { p: [Math.cos(a) * 2.2, 7.3 + (i % 3) * 0.6, Math.sin(a) * 2.2], s: [1.1, 0.7, 1.1] }); }
      b.add(new THREE.IcosahedronGeometry(2.4, 1), 0x4a9a50, { p: [0, 9, 0], s: [1.1, 0.75, 1.1] });
      break;
    case 'pine':
      b.cyl(0x5a4030, 0.18, 0.3, 1.6, { p: [0, 0.8, 0] }, 6);
      for (let i = 0; i < 4; i++) b.cone(i % 2 ? 0x2f5f58 : 0x376d62, 1.6 - i * 0.3, 1.7, { p: [0, 2 + i * 0.95, 0] }, 9).cone(0xf2f8ff, (1.6 - i * 0.3) * 0.55, 0.6, { p: [0, 2.6 + i * 0.95, 0] }, 9);
      break;
    case 'palm':
      for (let i = 0; i < 5; i++) b.cyl(i % 2 ? 0x8a6a45 : 0x9a7a52, 0.17 - i * 0.012, 0.21 - i * 0.012, 0.95, { p: [i * i * 0.05, 0.45 + i * 0.9, 0], r: [0, 0, -i * 0.09] }, 7);
      for (let i = 0; i < 7; i++) { const a = (i / 7) * Math.PI * 2; b.cone(i % 2 ? 0x3f9a4e : 0x55b35c, 0.45, 2.6, { p: [1.25 + Math.cos(a) * 1.15, 4.55, Math.sin(a) * 1.15], r: [Math.sin(a) * 1.85, 0, -Math.cos(a) * 1.85], s: [1, 1, 0.18] }, 4); }
      break;
    case 'charred':
      b.cyl(0x231c1c, 0.14, 0.38, 3.2, { p: [0, 1.6, 0] }, 6).cyl(0x231c1c, 0.04, 0.12, 1.5, { p: [0.5, 2.7, 0], r: [0, 0, -0.9] }, 5).cyl(0x231c1c, 0.03, 0.1, 1.2, { p: [-0.4, 2.2, 0.2], r: [0.3, 0, 0.9] }, 5)
        .gem(0xff6a22, 0.1, { p: [0.18, 1.2, 0.24] }).gem(0xff8a32, 0.07, { p: [-0.12, 2.1, 0.2] });
      break;
    case 'dead':
      b.cyl(0x3a3340, 0.16, 0.45, 3.6, { p: [0, 1.8, 0], r: [0, 0, 0.08] }, 6);
      for (let i = 0; i < 5; i++) { const a = i * 2.4; b.cyl(0x3a3340, 0.02, 0.11, 1.7, { p: [Math.cos(a) * 0.55, 2.4 + i * 0.35, Math.sin(a) * 0.55], r: [Math.sin(a) * 1.05, 0, -Math.cos(a) * 1.05] }, 4); }
      b.ball(0x5b3d78, 0.55, { p: [0.4, 3.9, 0], s: [1, 0.5, 1] }, 7);
      break;
    case 'sakura':
      b.cyl(0x8a6f66, 0.18, 0.34, 2.4, { p: [0, 1.2, 0] }, 7).add(new THREE.IcosahedronGeometry(1.45, 1), 0xffb7d5, { p: [0, 3.2, 0], s: [1.2, 0.75, 1.2] })
        .add(new THREE.IcosahedronGeometry(0.95, 1), 0xffd2e6, { p: [1, 2.8, 0.3] }).add(new THREE.IcosahedronGeometry(0.85, 1), 0xf59ac4, { p: [-0.9, 2.7, -0.3] });
      break;
    case 'glowshroom':
      b.cyl(0x8b86a8, 0.16, 0.3, 2.6, { p: [0, 1.3, 0] }, 7).add(new THREE.SphereGeometry(1.25, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), 0x3ff0d0, { p: [0, 2.5, 0], s: [1, 0.65, 1] })
        .cyl(0x1f8f8a, 1.2, 0.3, 0.2, { p: [0, 2.45, 0] }, 10).add(new THREE.SphereGeometry(0.5, 8, 5, 0, Math.PI * 2, 0, Math.PI / 2), 0xb981ff, { p: [0.8, 1.2, 0.3] }).cyl(0x8b86a8, 0.08, 0.12, 1.2, { p: [0.8, 0.6, 0.3] }, 5);
      break;
    case 'rock': b.rock(0xffffff, 0.8, { p: [0, 0.3, 0], s: [1.2, 0.8, 1] }).rock(0xdddddd, 0.45, { p: [0.75, 0.15, 0.2] }); break;
    case 'grass':
      for (let i = 0; i < 5; i++) { const a = i * 1.9; b.cone(i % 2 ? 0xffffff : 0xd8d8d8, 0.055, 0.55, { p: [Math.cos(a) * 0.14, 0.25, Math.sin(a) * 0.14], r: [Math.sin(a) * 0.3, 0, -Math.cos(a) * 0.3] }, 3); }
      break;
    case 'flower':
      b.cyl(0x4f8a3f, 0.015, 0.015, 0.35, { p: [0, 0.17, 0] }, 4).gem(0xffffff, 0.09, { p: [0, 0.38, 0], s: [1.2, 0.6, 1.2] }).gem(0xffe27a, 0.04, { p: [0, 0.43, 0] });
      break;
    default:
      b.box(0xffffff, 1, 1, 1);
  }
  g = b.build();
  cache.set(kind, g);
  return g;
}

export const TREE_RADIUS: Record<string, number> = { oak: 0.45, ancient: 1.1, pine: 0.4, palm: 0.3, charred: 0.35, dead: 0.4, sakura: 0.35, glowshroom: 0.35 };
