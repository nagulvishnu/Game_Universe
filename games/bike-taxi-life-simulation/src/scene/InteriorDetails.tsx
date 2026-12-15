import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { PoiKind } from '../game/types';
import { useGame } from '../game/store';
import { Bike } from './Models';

/** Small thematic props placed above counters or at the room edges, leaving hotspot paths clear. */
export function InteriorDetails({ kind, hw, hd }: { kind: PoiKind; hw: number; hd: number }) {
  const fan = useRef<THREE.Group>(null);
  const reduced = useGame((s) => s.g!.experience.options.reducedMotion);
  useFrame((_, dt) => { if (fan.current && !reduced) fan.current.rotation.y += dt * 5; });
  const cafe = kind === 'restaurant' || kind === 'hotel';
  const transit = ['airport', 'railway', 'bus'].includes(kind);
  return <group name={`interior-details-${kind}`}>
    <mesh position={[0, 3.25, 0]}><cylinderGeometry args={[0.045, 0.045, 0.5, 8]}/><meshStandardMaterial color="#675e4d"/></mesh>
    <group ref={fan} position={[0, 3.05, 0]}>{[0, 1, 2].map((i) => <group rotation={[0, i * Math.PI * 2 / 3, 0]} key={i}><mesh position={[0.65, 0, 0]}><boxGeometry args={[1.35, 0.035, 0.22]}/><meshStandardMaterial color="#b5a58d"/></mesh></group>)}</group>
    {/* High clerestory panes make each interior less of an enclosed box. */}
    {[-1, 1].map((side) => <mesh key={side} position={[side * (hw - 0.12), 2.6, 0]} rotation={[0, Math.PI / 2, 0]}><planeGeometry args={[3.8, 0.8]}/><meshStandardMaterial color="#94b8c0" emissive="#527d8b" emissiveIntensity={0.35} side={THREE.DoubleSide}/></mesh>)}
    {cafe && <group position={[0, 1.05, -4]}>
      {[-1.3, 0, 1.3].map((x) => <group key={x} position={[x, 0, 0]}><mesh position={[0, 0.18, 0]}><cylinderGeometry args={[0.28, 0.23, 0.36, 12]}/><meshStandardMaterial color="#c7d1d0" metalness={0.65} roughness={0.3}/></mesh><mesh position={[0, 0.38, 0]}><cylinderGeometry args={[0.3, 0.3, 0.04, 12]}/><meshStandardMaterial color="#aebfbc" metalness={0.6}/></mesh></group>)}
      <mesh position={[2.1, 0.08, 0.25]} rotation={[-Math.PI / 2, 0, 0]}><circleGeometry args={[0.36, 12]}/><meshStandardMaterial color="#5b9956"/></mesh>
    </group>}
    {kind === 'garage' && <><group position={[0, 0.6, 0.5]} rotation={[0, Math.PI / 2, 0]} scale={0.9}><Bike color="#486c6a" modelId="kaveri100"/></group>{[0, 1, 2].map((n) => <mesh key={n} position={[-hw + 0.35, 1.4, -1 + n * 1.1]} rotation={[0, Math.PI / 2, 0]}><torusGeometry args={[0.4, 0.12, 6, 16]}/><meshStandardMaterial color="#242829"/></mesh>)}</>}
    {kind === 'hospital' && <group position={[0, 2.3, -hd + 0.13]}><mesh><boxGeometry args={[1.1, 0.28, 0.06]}/><meshBasicMaterial color="#dc645b"/></mesh><mesh><boxGeometry args={[0.28, 1.1, 0.06]}/><meshBasicMaterial color="#dc645b"/></mesh></group>}
    {transit && <group position={[0, 2.65, -hd + 0.15]}><mesh><boxGeometry args={[6, 0.8, 0.08]}/><meshStandardMaterial color="#0d2530"/></mesh>{[0, 1, 2, 3, 4].map((i) => <mesh key={i} position={[-2.3 + i * 1.1, 0, 0.06]}><boxGeometry args={[0.75, 0.07, 0.02]}/><meshBasicMaterial color={i % 2 ? '#f3ca6e' : '#b5e0d9'}/></mesh>)}</group>}
    {kind === 'home' && <mesh position={[-1.5, 0.04, 0.5]} rotation={[-Math.PI / 2, 0, 0]}><planeGeometry args={[2.8, 1.8]}/><meshStandardMaterial color="#aa7552"/></mesh>}
    {['hq', 'branch', 'bank', 'hotel', 'office'].includes(kind) && [-1, 1].map((s) => <group key={s} position={[s * (hw - 0.7), 0, -hd + 0.8]}><mesh position={[0, 0.3, 0]}><cylinderGeometry args={[0.3, 0.22, 0.6, 8]}/><meshStandardMaterial color="#97684c"/></mesh><mesh position={[0, 1.05, 0]}><sphereGeometry args={[0.48, 8, 6]}/><meshStandardMaterial color="#557a4e"/></mesh></group>)}
  </group>;
}
