import { contactPosition } from '../game/logic/experience';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { buildNeighborhoodStreets } from './neighborhoodGeometry';
import { useFrame } from '@react-three/fiber';
import { PEOPLE } from '../game/experienceData';
import { rt } from '../game/runtime';
import { Person } from './Models';
import { makeSignTexture } from './City';


function Contact({ index }: { index: number }) {
  const n = PEOPLE[index], p = contactPosition(n.id)!;
  const ref = useRef<THREE.Group>(null);
  const tex = useMemo(() => makeSignTexture(`${n.name} · Talk`, '#173c3c', '#fff2d5', 256, 64), [n.name]);
  useEffect(() => () => tex.dispose(), [tex]);
  useFrame(() => {
    const q = rt.mode === 'walk' ? rt.walk : rt.bike;
    if (ref.current) ref.current.visible = Math.hypot(q.x - p.x, q.z - p.z) < 100;
  });
  return <group ref={ref} position={[p.x, 0, p.z]}><Person variant={n.variant} shirt={n.shirt} pose="stand"/><mesh position={[0, 2.25, 0]}><planeGeometry args={[2.1, 0.52]}/><meshBasicMaterial map={tex} side={THREE.DoubleSide}/></mesh><mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.06, 0]}><ringGeometry args={[0.6, 0.7, 16]}/><meshBasicMaterial color="#e3ba68"/></mesh></group>;
}
export function NeighborhoodLife() {
  const scene = useMemo(buildNeighborhoodStreets, []);
  useEffect(() => () => scene.traverse((o) => { if (o instanceof THREE.Mesh) { o.geometry.dispose(); const materials = Array.isArray(o.material) ? o.material : [o.material]; materials.forEach((m) => m.dispose()); } }), [scene]);
  return <group><primitive object={scene}/>{PEOPLE.map((n, i) => <Contact key={n.id} index={i}/>)}</group>;
}
