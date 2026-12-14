import { useEffect, useState } from 'react';
import * as THREE from 'three';
import { useGame } from '../store';
import { INTERIOR_BY_ID, type InteriorDef } from '../data/interiors';
import { chunkManager } from './chunks';

function build(def: InteriorDef): THREE.Group {
  const g = new THREE.Group();
  const [x, , z] = def.floor;
  const accent = def.kind === 'center' ? '#7aff9a' : def.kind === 'shop' ? '#ffd84a' : '#8ad8ff';
  const wallMat = new THREE.MeshStandardMaterial({ color: 0xd8d2c4, roughness: 0.9, side: THREE.DoubleSide });
  const floorMat = new THREE.MeshStandardMaterial({ color: def.kind === 'center' ? 0xd8e8dc : 0xc8c4b8, roughness: 0.85 });
  const glowMat = new THREE.MeshStandardMaterial({ color: accent, emissive: accent, emissiveIntensity: 1.1 });
  const floor = new THREE.Mesh(new THREE.CircleGeometry(def.radius, 32), floorMat);
  floor.rotation.x = -Math.PI / 2; floor.position.set(x, def.floorY, z); g.add(floor);
  const walls = new THREE.Mesh(new THREE.CylinderGeometry(def.radius + 1, def.radius + 1, 8, 32, 1, true), wallMat);
  walls.position.set(x, def.floorY + 4, z); g.add(walls);
  const counter = new THREE.Mesh(new THREE.BoxGeometry(7, 1.5, 2), wallMat);
  counter.position.set(x, def.floorY + 0.75, z - def.radius * 0.55); g.add(counter);
  for (let i = 0; i < 6; i++) {
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.35, 8, 6), glowMat);
    const a = (i / 6) * Math.PI * 2;
    lamp.position.set(x + Math.cos(a) * def.radius * 0.7, def.floorY + 4.5, z + Math.sin(a) * def.radius * 0.7);
    g.add(lamp);
  }
  const portal = new THREE.Mesh(new THREE.TorusGeometry(2.4, 0.22, 8, 24), glowMat);
  portal.rotation.x = Math.PI / 2; portal.position.set(def.exit[0], def.floorY + 3, def.exit[1]); g.add(portal);
  for (const off of [-6, 6]) {
    const sign = new THREE.Mesh(new THREE.BoxGeometry(3, 1.6, 0.2), glowMat);
    sign.position.set(x + off, def.floorY + 2.4, z - def.radius * 0.8); g.add(sign);
  }
  const light = new THREE.PointLight(accent, 2.2, def.radius * 2.5, 1.6);
  light.position.set(x, def.floorY + 6, z); g.add(light);
  return g;
}

export default function InteriorScene() {
  const id = useGame((s) => s.interior);
  const [group, setGroup] = useState<THREE.Group | null>(null);
  useEffect(() => {
    if (!id || !INTERIOR_BY_ID[id]) { setGroup(null); return; }
    const g = build(INTERIOR_BY_ID[id]);
    const visible = chunkManager.root.visible;
    chunkManager.root.visible = false;
    setGroup(g);
    return () => {
      chunkManager.root.visible = visible;
      setGroup(null);
      g.traverse((o) => { const mesh = o as THREE.Mesh; if (mesh.geometry) mesh.geometry.dispose(); const mat = mesh.material as THREE.Material | THREE.Material[] | undefined; if (Array.isArray(mat)) mat.forEach((m) => m.dispose()); else mat?.dispose(); });
    };
  }, [id]);
  return group ? <primitive object={group} /> : null;
}
