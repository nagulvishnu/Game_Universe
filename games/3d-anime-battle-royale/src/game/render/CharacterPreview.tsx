import { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { lookFor } from '../data/characters';
import { Fighter } from '../engine/types';
import { animateRig, createRig, setRigGear, setRigWeapon } from './characterRig';
import { newWeapon } from '../data/weapons';
import { gradientMap } from './materials';

function Model({
  charId,
  skin,
  pose,
  spin,
  weaponId,
  armorTier,
  helmetTier,
  yawOffset,
}: {
  charId: string;
  skin: number;
  pose: 'idle' | 'victory' | 'aim';
  spin: boolean;
  weaponId: string;
  armorTier: number;
  helmetTier: number;
  yawOffset: number;
}) {
  const holder = useRef<THREE.Group>(null);
  const look = useMemo(() => lookFor(charId, skin), [charId, skin]);
  const rig = useMemo(() => createRig(look), [look]);
  const f = useMemo(() => {
    const x = new Fighter(-1, 'preview', false, charId, look);
    x.state = 'ground';
    x.slots[0] = newWeapon(weaponId);
    x.cur = 0;
    x.armor = armorTier;
    x.helmet = helmetTier;
    x.pack = armorTier > 0 ? 1 : 0;
    return x;
  }, [armorTier, charId, helmetTier, look, weaponId]);

  useEffect(() => {
    holder.current?.add(rig.root);
    return () => {
      rig.root.removeFromParent();
    };
  }, [rig]);

  useFrame((s, dt) => {
    f.victory = pose === 'victory';
    f.aiming = pose === 'aim';
    f.yaw = 0;
    f.pitch = 0;
    const autoYaw = spin ? Math.sin(s.clock.elapsedTime * 0.45) * 0.55 + 0.32 : 0.28;
    f.bodyYaw = autoYaw + yawOffset;
    setRigGear(rig, f);
    setRigWeapon(rig, f.weapon);
    animateRig(rig, f, dt, s.clock.elapsedTime);
  });
  return <group ref={holder} />;
}

export function CharacterPreview({
  charId,
  skin = 0,
  pose = 'idle',
  spin = true,
  weaponId = 'ar01',
  armorTier = 1,
  helmetTier = 0,
  interactive = true,
  className = '',
}: {
  charId: string;
  skin?: number;
  pose?: 'idle' | 'victory' | 'aim';
  spin?: boolean;
  weaponId?: string;
  armorTier?: number;
  helmetTier?: number;
  interactive?: boolean;
  className?: string;
}) {
  const grad = useMemo(() => gradientMap(), []);
  void grad;
  const look = useMemo(() => lookFor(charId, skin), [charId, skin]);
  const [yawOffset, setYawOffset] = useState(0);
  const dragRef = useRef<{ startX: number; baseYaw: number } | null>(null);

  return (
    <div
      className={`select-none ${interactive ? 'cursor-grab active:cursor-grabbing' : ''} ${className}`}
      onPointerDown={(e) => {
        if (!interactive) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        dragRef.current = { startX: e.clientX, baseYaw: yawOffset };
      }}
      onPointerMove={(e) => {
        if (!dragRef.current) return;
        setYawOffset(dragRef.current.baseYaw + (e.clientX - dragRef.current.startX) * 0.012);
      }}
      onPointerUp={() => {
        dragRef.current = null;
      }}
      onPointerCancel={() => {
        dragRef.current = null;
      }}
      onDoubleClick={() => setYawOffset(0)}
    >
      <Canvas
        dpr={[1, 1.75]}
        camera={{ fov: 31, position: [0, 1.24, 4.15] }}
        gl={{ antialias: true, alpha: true }}
        onCreated={({ camera }) => camera.lookAt(0, 0.96, 0)}
      >
        <ambientLight intensity={1.25} />
        <directionalLight position={[3.2, 5.2, 4.2]} intensity={2.6} color="#fff4e6" />
        <directionalLight position={[-4, 2.5, -3]} intensity={1.55} color="#7dd3fc" />
        <directionalLight position={[0, 2, -4]} intensity={1.1} color={look.accent} />
        <Model
          charId={charId}
          skin={skin}
          pose={pose}
          spin={spin && dragRef.current === null}
          weaponId={weaponId}
          armorTier={armorTier}
          helmetTier={helmetTier}
          yawOffset={yawOffset}
        />
        {/* Holographic dual-ring pedestal */}
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, 0]}>
          <ringGeometry args={[0.56, 0.92, 48]} />
          <meshBasicMaterial color={look.accent} transparent opacity={0.38} />
        </mesh>
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.015, 0]}>
          <ringGeometry args={[0.96, 1.01, 48]} />
          <meshBasicMaterial color="#38bdf8" transparent opacity={0.65} />
        </mesh>
      </Canvas>
    </div>
  );
}
