import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { rt, type Ped } from '../game/runtime';
import { useGame } from '../game/store';
import { initPeds } from '../game/world/trafficSim';
import { Person } from './Models';
import { characterStyle } from './characterStyle';

const COUNT = 240;
const PARTS = ['body', 'head', 'hair', 'thigh', 'shin', 'sleeve', 'forearm', 'hand', 'shoe', 'cloth', 'bag'] as const;
type Part = typeof PARTS[number];
const paired = (key: Part) => ['thigh', 'shin', 'sleeve', 'forearm', 'hand', 'shoe'].includes(key);

function NearCitizen({ ped }: { ped: Ped }) {
  const group = useRef<THREE.Group>(null);
  useFrame(() => {
    if (!group.current) return;
    group.current.visible = !!ped.alive && ped.hidden <= 0;
    group.current.position.set(ped.x, 0.04, ped.z); group.current.rotation.y = ped.heading;
  });
  return <group ref={group} name={`near-citizen-${ped.id}`}><Person shirt={ped.shirt} variant={ped.id} pose="walk" getMotion={() => ({ speed: ped.moving ? ped.speed : 0, stride: ped.phase })} /></group>;
}

/** Rounded, articulated instanced silhouettes, with at most eight full-detail nearby citizens. */
export function Pedestrians() {
  useMemo(() => initPeds(COUNT), []);
  const refs = useRef<Partial<Record<Part, THREE.InstancedMesh>>>({});
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const styles = useMemo(() => rt.peds.map(p => characterStyle(p.id)), []);
  const [nearIds, setNearIds] = useState<number[]>([]);
  const nearSet = useMemo(() => new Set(nearIds), [nearIds]);
  const lastSelection = useRef(0);
  useEffect(() => {
    const c = new THREE.Color();
    rt.peds.forEach((p, i) => {
      const style = styles[i];
      const colors: Record<Part, string> = { body: p.shirt, head: style.skin, hair: style.hair, thigh: style.trousers, shin: style.trousers, sleeve: p.shirt, forearm: style.skin, hand: style.skin, shoe: '#303333', cloth: p.shirt, bag: style.accent };
      for (const key of PARTS) {
        for (let side = 0; side < (paired(key) ? 2 : 1); side++) refs.current[key]?.setColorAt(paired(key) ? i * 2 + side : i, c.set(colors[key]));
      }
    });
    for (const mesh of Object.values(refs.current)) if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [styles]);

  useFrame((_, dt) => {
    const playerX = rt.mode === 'walk' ? rt.walk.x : rt.bike.x, playerZ = rt.mode === 'walk' ? rt.walk.z : rt.bike.z;
    const game = useGame.getState();
    if (!game.g || game.ui.screen !== 'game') return;
    lastSelection.current += dt;
    if (lastSelection.current >= 0.4) {
      lastSelection.current = 0;
      const limit = game.g.settings.quality === 'low' ? 0 : game.g.settings.quality === 'high' ? 8 : 4;
      const next = rt.peds.filter(p => p.alive && p.hidden <= 0 && Math.hypot(p.x - playerX, p.z - playerZ) < 28)
        .sort((a, b) => Math.hypot(a.x - playerX, a.z - playerZ) - Math.hypot(b.x - playerX, b.z - playerZ)).slice(0, limit).map(p => p.id).sort((a, b) => a - b);
      if (next.join(',') !== nearIds.join(',')) setNearIds(next);
    }
    rt.peds.forEach((p, i) => {
      const style = styles[i], sin = Math.sin(p.heading), cos = Math.cos(p.heading);
      const show = !!p.alive && p.hidden <= 0 && !nearSet.has(p.id) && Math.hypot(p.x - playerX, p.z - playerZ) < 200;
      const scale = show ? style.height : 0;
      const swing = p.moving ? Math.sin(p.phase) : 0, bob = Math.abs(swing) * 0.025;
      const set = (part: Part, side: number, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1, angle = 0) => {
        dummy.position.set(p.x + (x * cos + z * sin) * style.height, (y + bob) * style.height, p.z + (-x * sin + z * cos) * style.height);
        dummy.rotation.set(0, p.heading, 0); dummy.rotateX(angle); dummy.scale.set(scale * sx, scale * sy, scale * sz); dummy.updateMatrix();
        refs.current[part]?.setMatrixAt(paired(part) ? i * 2 + side : i, dummy.matrix);
      };
      set('body', 0, 0, 1.14, 0, style.build, 1, 1);
      set('head', 0, 0, 1.65, 0, 1, 1.17, 0.97);
      set('hair', 0, 0, 1.74, -0.025, 1.04, 0.6, 1.02);
      const long = ['kurta', 'sari', 'salwar'].includes(style.clothing);
      set('cloth', 0, 0, 0.79, 0, long ? 1 : 0, long ? 1 : 0, long ? 1 : 0);
      const bag = style.clothing === 'office' || style.clothing === 'salwar';
      set('bag', 0, 0.25, 0.86, -0.03, bag ? 1 : 0, bag ? 1 : 0, bag ? 1 : 0);
      for (let side = 0; side < 2; side++) {
        const sign = side ? 1 : -1, hip = sign * swing * 0.52;
        const knee = p.moving ? Math.max(0, -sign * Math.cos(p.phase)) * 0.5 : 0.02;
        const kz = -Math.sin(hip) * 0.35, ky = 0.82 - Math.cos(hip) * 0.35;
        set('thigh', side, sign * 0.115, 0.82 - Math.cos(hip) * 0.175, -Math.sin(hip) * 0.175, 1, 1, 1, hip);
        set('shin', side, sign * 0.115, ky - Math.cos(hip + knee) * 0.175, kz - Math.sin(hip + knee) * 0.175, 1, 1, 1, hip + knee);
        set('shoe', side, sign * 0.115, Math.max(0.08, ky - Math.cos(hip + knee) * 0.35), kz - Math.sin(hip + knee) * 0.35 + 0.06);
        const arm = -hip * 0.85;
        set('sleeve', side, sign * 0.26, 1.21, -Math.sin(arm) * 0.13, 1, 1, 1, arm);
        set('forearm', side, sign * 0.27, 0.97, -Math.sin(arm) * 0.34, 1, 1, 1, arm - 0.16);
        set('hand', side, sign * 0.27, 0.81, -Math.sin(arm) * 0.48);
      }
    });
    for (const mesh of Object.values(refs.current)) mesh.instanceMatrix.needsUpdate = true;
  });
  return <>
    {PARTS.map(part => <instancedMesh key={part} name={`crowd-${part}`} ref={mesh => { if (mesh) refs.current[part] = mesh; else delete refs.current[part]; }} args={[undefined, undefined, COUNT * (paired(part) ? 2 : 1)]} frustumCulled={false}>
      {part === 'body' ? <capsuleGeometry args={[0.21, 0.2, 3, 8]} /> : part === 'head' || part === 'hair' ? <sphereGeometry args={[0.14, 8, 6]} /> : part === 'hand' ? <sphereGeometry args={[0.06, 6, 4]} /> : part === 'cloth' ? <cylinderGeometry args={[0.2, 0.26, 0.43, 8]} /> : part === 'bag' ? <boxGeometry args={[0.18, 0.29, 0.18]} /> : part === 'shoe' ? <boxGeometry args={[0.16, 0.12, 0.27]} /> : <capsuleGeometry args={[part === 'sleeve' ? 0.068 : part === 'forearm' ? 0.048 : 0.073, part === 'sleeve' || part === 'forearm' ? 0.13 : 0.22, 3, 6]} />}
      <meshStandardMaterial roughness={0.86} />
    </instancedMesh>)}
    {nearIds.map(id => { const ped = rt.peds.find(p => p.id === id); return ped ? <NearCitizen key={id} ped={ped} /> : null; })}
  </>;
}
