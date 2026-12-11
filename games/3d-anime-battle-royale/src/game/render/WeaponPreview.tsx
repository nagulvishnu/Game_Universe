import { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { WEAPONS, WeaponInst } from '../data/weapons';
import { buildWeapon } from './weaponModels';
import { gradientMap } from './materials';

function WeaponTurntable({
  inst,
  yawOffset,
  pitchOffset,
  autoSpin,
}: {
  inst: WeaponInst;
  yawOffset: number;
  pitchOffset: number;
  autoSpin: boolean;
}) {
  const groupRef = useRef<THREE.Group>(null);
  const def = WEAPONS[inst.id];

  const model = useMemo(() => {
    const built = buildWeapon(inst);
    // Center the weapon around its visual midpoint so rotation orbits cleanly
    const box = new THREE.Box3().setFromObject(built);
    const center = box.getCenter(new THREE.Vector3());
    const wrapper = new THREE.Group();
    built.position.sub(center);
    wrapper.add(built);
    const span = Math.max(0.45, box.getSize(new THREE.Vector3()).length());
    const normScale = 1.18 / span;
    wrapper.scale.setScalar(normScale);
    return wrapper;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inst.id, inst.att.sight, inst.att.muzzle, inst.att.grip, inst.att.mag, def]);

  useEffect(() => {
    const holder = groupRef.current;
    if (!holder) return;
    holder.add(model);
    return () => {
      model.removeFromParent();
    };
  }, [model]);

  useFrame((state) => {
    const holder = groupRef.current;
    if (!holder) return;
    const baseYaw = autoSpin ? Math.PI * 0.52 + Math.sin(state.clock.elapsedTime * 0.55) * 0.38 : Math.PI * 0.52;
    holder.rotation.y = baseYaw + yawOffset;
    holder.rotation.x = 0.08 + pitchOffset;
    holder.position.y = Math.sin(state.clock.elapsedTime * 1.4) * 0.015;
  });

  return <group ref={groupRef} />;
}

export function WeaponPreview({
  inst,
  interactive = true,
  autoSpin = true,
  className = '',
}: {
  inst: WeaponInst;
  interactive?: boolean;
  autoSpin?: boolean;
  className?: string;
}) {
  const grad = useMemo(() => gradientMap(), []);
  void grad;
  const [yaw, setYaw] = useState(0);
  const [pitch, setPitch] = useState(0);
  const dragRef = useRef<{ x: number; y: number; y0: number; p0: number } | null>(null);

  return (
    <div
      className={`relative select-none ${interactive ? 'cursor-grab active:cursor-grabbing' : ''} ${className}`}
      onPointerDown={(e) => {
        if (!interactive) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        dragRef.current = { x: e.clientX, y: e.clientY, y0: yaw, p0: pitch };
      }}
      onPointerMove={(e) => {
        const d = dragRef.current;
        if (!d) return;
        setYaw(d.y0 + (e.clientX - d.x) * 0.012);
        setPitch(Math.max(-0.55, Math.min(0.55, d.p0 + (e.clientY - d.y) * 0.008)));
      }}
      onPointerUp={() => {
        dragRef.current = null;
      }}
      onPointerCancel={() => {
        dragRef.current = null;
      }}
      onDoubleClick={() => {
        setYaw(0);
        setPitch(0);
      }}
    >
      <Canvas
        dpr={[1, 1.75]}
        camera={{ fov: 30, position: [0, 0.06, 2.35] }}
        gl={{ antialias: true, alpha: true }}
      >
        <ambientLight intensity={1.35} />
        <directionalLight position={[3, 4, 4]} intensity={2.8} color="#fff5ea" />
        <directionalLight position={[-4, 2, -2]} intensity={1.7} color="#60a5fa" />
        <directionalLight position={[0, -3, 2]} intensity={0.9} color="#c084fc" />
        <WeaponTurntable inst={inst} yawOffset={yaw} pitchOffset={pitch} autoSpin={autoSpin && dragRef.current === null} />
      </Canvas>
      {interactive && (
        <div className="pointer-events-none absolute bottom-2 right-3 text-[10px] tracking-[0.22em] uppercase text-sky-200/60">
          Drag to inspect 360° · Double-click reset
        </div>
      )}
    </div>
  );
}
