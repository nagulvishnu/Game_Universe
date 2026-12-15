import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { CHENNAI_LANDMARKS } from '../game/world/chennai';
import { poiById, WORLD_D, WORLD_W } from '../game/world/city';
import { rt } from '../game/runtime';
import { buildChennaiLandmarks, disposeChennaiLandmarks } from './chennaiGeometry';

function LandmarkBoard({ id, name, tamil, color }: { id: string; name: string; tamil: string; color: string }) {
  const group = useRef<THREE.Group>(null);
  const [fontReady, setFontReady] = useState(false);
  useEffect(() => {
    let live = true;
    if (typeof document.fonts?.load !== 'function') return;
    document.fonts.load('400 38px "Noto Sans Tamil"', tamil).then(() => { if (live) setFontReady(true); }).catch(() => {});
    return () => { live = false; };
  }, [tamil]);
  const texture = useMemo(() => {
    const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 256;
    const ctx = cv.getContext('2d')!;
    ctx.fillStyle = '#173c3c'; ctx.fillRect(0, 0, 1024, 256);
    ctx.strokeStyle = color; ctx.lineWidth = 10; ctx.strokeRect(8, 8, 1008, 240);
    ctx.fillStyle = '#fff2d5'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    let font = 54; ctx.font = `600 ${font}px system-ui, sans-serif`;
    while (ctx.measureText(name).width > 940 && font > 24) ctx.font = `600 ${--font}px system-ui, sans-serif`;
    ctx.fillText(name, 512, 92); ctx.font = '400 38px "Noto Sans Tamil", system-ui, sans-serif'; ctx.fillStyle = color; ctx.fillText(tamil, 512, 177);
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
  }, [name, tamil, color, fontReady]);
  useEffect(() => () => texture.dispose(), [texture]);
  const poi = poiById.get(id);
  useFrame(() => {
    if (!group.current || !poi) return;
    const x = rt.mode === 'walk' ? rt.walk.x : rt.bike.x, z = rt.mode === 'walk' ? rt.walk.z : rt.bike.z;
    group.current.visible = Math.hypot(poi.x - x, poi.z - z) < 210;
  });
  if (!poi) return null;
  return <group ref={group} position={[poi.x - 12, 0, poi.z + 2]}>
    {[-3.1, 3.1].map(x => <mesh key={x} position={[x, 1.9, 0]}><cylinderGeometry args={[0.08, 0.08, 3.8, 6]} /><meshStandardMaterial color="#56706b" /></mesh>)}
    <mesh position={[0, 3.5, 0]}><planeGeometry args={[7.8, 1.95]} /><meshBasicMaterial map={texture} side={THREE.DoubleSide} /></mesh>
  </group>;
}

export function ChennaiLandmarks() {
  const scene = useMemo(buildChennaiLandmarks, []);
  const foam = useRef<THREE.Group>(null);
  useEffect(() => () => disposeChennaiLandmarks(scene), [scene]);
  useFrame(({ clock }) => {
    if (foam.current) foam.current.position.x = Math.sin(clock.elapsedTime * 0.55) * 2.5;
  });
  return <group>
    <primitive object={scene} />
    {CHENNAI_LANDMARKS.map(l => <LandmarkBoard key={l.id} {...l} />)}
    <group ref={foam}>
      {[0, 1, 2].map(n => <mesh key={n} position={[WORLD_W + 76 + n * 9, 0.055 + n * 0.003, WORLD_D / 2]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[0.9 + n * 0.4, WORLD_D + 150]} /><meshBasicMaterial color="#c4e7df" transparent opacity={0.32 - n * 0.07} depthWrite={false} />
      </mesh>)}
    </group>
  </group>;
}
