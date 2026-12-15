import { disposeOwnedGroup } from './disposeOwnedGroup';
import { mulberry32 } from '../world/layout';
import { useEffect, useState } from 'react';
import * as THREE from 'three';
import { useGame } from '../store';
import { CAVE_BY_ID, CAVE_COLORS, type CaveDef } from '../data/caves';
import { chunkManager } from './chunks';

function buildCave(cave: CaveDef): THREE.Group {
  const g = new THREE.Group();
  const random = mulberry32([...cave.id].reduce((n, c) => n * 31 + c.charCodeAt(0), 17));
  const col = CAVE_COLORS[cave.theme];
  const floorMat = new THREE.MeshStandardMaterial({ color: col.floor, roughness: 0.95, metalness: 0.05 });
  const wallMat = new THREE.MeshStandardMaterial({ color: col.wall, roughness: 0.9, side: THREE.DoubleSide });
  const glowMat = new THREE.MeshStandardMaterial({ color: col.glow, emissive: col.glow, emissiveIntensity: 1.5, roughness: 0.3 });

  const floor = new THREE.Mesh(new THREE.CircleGeometry(cave.radius, 40), floorMat);
  floor.rotation.x = -Math.PI / 2; floor.position.set(cave.interior[0], cave.floorY, cave.interior[1]);
  g.add(floor);

  const walls = new THREE.Mesh(new THREE.CylinderGeometry(cave.radius + 3, cave.radius + 3, 26, 40, 1, true), wallMat);
  walls.position.set(cave.interior[0], cave.floorY + 12, cave.interior[1]);
  g.add(walls);

  const crystalGeo = new THREE.ConeGeometry(0.9, 3.4, 5);
  const crystals = new THREE.InstancedMesh(crystalGeo, glowMat, 46);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(1, 1, 1), pos = new THREE.Vector3();
  for (let i = 0; i < 46; i++) {
    const a = random() * Math.PI * 2, r = 8 + random() * (cave.radius - 10);
    pos.set(cave.interior[0] + Math.cos(a) * r, cave.floorY + 1.2, cave.interior[1] + Math.sin(a) * r);
    q.setFromEuler(new THREE.Euler((random() - 0.5) * 0.4, random() * 6.28, (random() - 0.5) * 0.4));
    sc.setScalar(0.6 + random() * 1.5); m.compose(pos, q, sc); crystals.setMatrixAt(i, m);
  }
  crystals.instanceMatrix.needsUpdate = true; g.add(crystals);

  // Themed perimeter silhouettes leave the central combat/navigation lane clear.
  const ruins = cave.theme === 'ruins', forest = cave.theme === 'forest';
  const formationGeo = ruins ? new THREE.CylinderGeometry(1, 1.3, 10, 6) : new THREE.ConeGeometry(forest ? 2.4 : 1.4, 10, forest ? 7 : 5);
  const formations = new THREE.InstancedMesh(formationGeo, wallMat, 18);
  for (let i = 0; i < 18; i++) {
    const a = i / 18 * Math.PI * 2, radius = cave.radius - 5;
    pos.set(cave.interior[0] + Math.cos(a) * radius, cave.floorY + (forest || ruins ? 4 : 21), cave.interior[1] + Math.sin(a) * radius);
    q.setFromEuler(new THREE.Euler(forest || ruins ? 0 : Math.PI, a, forest ? Math.sin(i) * 0.3 : 0));
    sc.set(1, 0.7 + random() * 0.6, 1); m.compose(pos, q, sc); formations.setMatrixAt(i, m);
  }
  formations.instanceMatrix.needsUpdate = true; g.add(formations);

  const exit = new THREE.Mesh(new THREE.TorusGeometry(3.2, 0.28, 8, 28), glowMat);
  exit.position.set(cave.exit[0], cave.floorY + 3.4, cave.exit[1]);
  g.add(exit);

  const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(1.8, 2.4, 1.6, 8), wallMat);
  pedestal.position.set(cave.treasure[0], cave.floorY + 0.8, cave.treasure[1]);
  g.add(pedestal);
  const prize = new THREE.Mesh(new THREE.OctahedronGeometry(1.1, 0), glowMat);
  prize.position.set(cave.treasure[0], cave.floorY + 2.4, cave.treasure[1]);
  prize.name = 'treasure:' + cave.id; g.add(prize);

  const p1 = new THREE.PointLight(col.glow, 2.4, cave.radius * 2.2, 1.4);
  p1.position.set(cave.interior[0], cave.floorY + 9, cave.interior[1]); g.add(p1);
  const p2 = new THREE.PointLight(col.glow, 1.2, cave.radius * 1.6, 1.6);
  p2.position.set(cave.treasure[0], cave.floorY + 4, cave.treasure[1]); g.add(p2);
  return g;
}

export default function CaveInterior() {
  const id = useGame((s) => s.cave);
  const [group, setGroup] = useState<THREE.Group | null>(null);
  useEffect(() => {
    if (!id || !CAVE_BY_ID[id]) { setGroup(null); return; }
    const g = buildCave(CAVE_BY_ID[id]);
    const terrainVisible = chunkManager.root.visible;
    chunkManager.root.visible = false;
    setGroup(g);
    return () => {
      chunkManager.root.visible = terrainVisible;
      setGroup(null);
      disposeOwnedGroup(g);
    };
  }, [id]);
  return group ? <primitive object={group} /> : null;
}
