import { useEffect, useState } from 'react';
import * as THREE from 'three';
import { useGame } from '../store';
import { rt } from '../rt';
import { UNDER_ZONES } from '../data/underwater';
import { PUZZLES } from '../data/puzzles';
import { LEGENDARIES } from '../data/legendaries';
import { isPuzzleComplete, puzzleProgress } from '../systems/puzzles';

function buildZone(id: string): THREE.Group {
  const g = new THREE.Group();
  const z = UNDER_ZONES.find((u) => u.id === id)!;
  const coral = new THREE.MeshStandardMaterial({ color: z.region === 'flame' ? '#ff8a5a' : '#ff8ac8', emissive: z.region === 'flame' ? '#ff5a2a' : '#ff60b0', emissiveIntensity: 0.5, roughness: 0.6 });
  const rock = new THREE.MeshStandardMaterial({ color: '#4a5a62', roughness: 1 });
  const geo = new THREE.ConeGeometry(0.7, 2.4, 5);
  const inst = new THREE.InstancedMesh(geo, coral, 36);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3();
  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * Math.PI * 2 * 3.7, r = 5 + (i % 6) * (z.r / 7);
    s.setScalar(0.6 + (i % 4) * 0.35);
    m.compose(new THREE.Vector3(z.x + Math.cos(a) * r, z.floorY + 1, z.z + Math.sin(a) * r), q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), a), s);
    inst.setMatrixAt(i, m);
  }
  inst.instanceMatrix.needsUpdate = true; g.add(inst);
  const rockGeo = new THREE.DodecahedronGeometry(1.6, 0);
  const rocks = new THREE.InstancedMesh(rockGeo, rock, 12);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2, r = z.r * 0.7;
    m.compose(new THREE.Vector3(z.x + Math.cos(a) * r, z.floorY + 0.6, z.z + Math.sin(a) * r), new THREE.Quaternion(), new THREE.Vector3(1 + (i % 3) * 0.4, 0.8, 1));
    rocks.setMatrixAt(i, m);
  }
  rocks.instanceMatrix.needsUpdate = true; g.add(rocks);
  const glow = new THREE.PointLight('#7fe3f0', 1.8, z.r * 2, 1.6);
  glow.position.set(z.x, z.floorY + 8, z.z); g.add(glow);
  return g;
}

export default function WorldFeatures() {
  const hud = useGame((s) => s.hud);
  const flags = useGame((s) => s.flags);
  const [underGroup, setUnderGroup] = useState<THREE.Group | null>(null);
  useEffect(() => {
    const id = rt.underwaterZone;
    if (!id) { setUnderGroup(null); return; }
    const g = buildZone(id); setUnderGroup(g);
    return () => {
      setUnderGroup(null);
      g.traverse((o) => { const mesh = o as THREE.Mesh; if (mesh.geometry) mesh.geometry.dispose(); const mat = mesh.material as THREE.Material | THREE.Material[] | undefined; if (Array.isArray(mat)) mat.forEach((x) => x.dispose()); else mat?.dispose(); });
    };
  }, [hud]);
  void flags;
  return (
    <>
      {underGroup && <primitive object={underGroup} />}
      <group>
        {PUZZLES.map((p) => p.switches.map((sw, i) => {
          const done = isPuzzleComplete(p.id) || i < puzzleProgress(p.id);
          return (
            <mesh key={p.id + i} position={[sw.x, 0.9, sw.z]}>
              <coneGeometry args={[0.5, 1.8, 6]} />
              <meshStandardMaterial color={done ? '#7aff9a' : p.color} emissive={done ? '#7aff9a' : p.color} emissiveIntensity={done ? 1.4 : 0.8} />
            </mesh>
          );
        }))}
        {LEGENDARIES.map((l) => (
          <mesh key={l.id} position={[l.x, (l.y ?? 0) + 1.2, l.z]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[2.6, 0.2, 8, 24]} />
            <meshStandardMaterial color={flags['legend_done_' + l.id] ? '#7aff9a' : '#ffe04a'} emissive={flags['legend_done_' + l.id] ? '#7aff9a' : '#ffe04a'} emissiveIntensity={1.2} />
          </mesh>
        ))}
      </group>
    </>
  );
}
