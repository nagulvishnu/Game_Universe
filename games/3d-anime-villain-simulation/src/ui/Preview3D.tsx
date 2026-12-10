import { useMemo, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { buildRig, defaultAnim, resolveLook, setAura, setWeapon, updateRig } from '../game/rig';
import { buildWeaponMesh } from '../game/weapons3d';
import { ITEM_MAP, RCOL, type Item } from '../game/data';
import { useGame } from '../game/store';

export type PreviewPose = 'auto' | 'idle' | 'attack' | 'fly' | 'cast';

function FloorSigil({ color }: { color: string }) {
  const outer = useRef<THREE.Mesh>(null);
  const inner = useRef<THREE.Mesh>(null);
  useFrame((_, dt) => {
    if (outer.current) outer.current.rotation.z += dt * 0.45;
    if (inner.current) inner.current.rotation.z -= dt * 0.75;
  });
  return (
    <group position={[0, -0.02, 0]} rotation={[-Math.PI / 2, 0, 0]}>
      <mesh>
        <circleGeometry args={[1.05, 48]} />
        <meshBasicMaterial color={color} transparent opacity={0.14} />
      </mesh>
      <mesh ref={outer}>
        <ringGeometry args={[0.98, 1.04, 48]} />
        <meshBasicMaterial color={color} transparent opacity={0.6} toneMapped={false} />
      </mesh>
      <mesh ref={inner}>
        <ringGeometry args={[0.68, 0.72, 6]} />
        <meshBasicMaterial color="#ffffff" transparent opacity={0.35} toneMapped={false} />
      </mesh>
    </group>
  );
}

function RigModel({
  item,
  form,
  pose = 'auto',
  yawOffset = 0,
  dragging = false,
}: {
  item?: Item;
  form?: number;
  pose?: PreviewPose;
  yawOffset?: number;
  dragging?: boolean;
}) {
  // Reactive Zustand selectors so live character customization updates immediately!
  const look = useGame((s) => s.look);
  const sOutfit = useGame((s) => s.outfit);
  const sArmor = useGame((s) => s.armor);
  const sAccs = useGame((s) => s.accs);
  const sWeapon = useGame((s) => s.weapon);
  const wlvMap = useGame((s) => s.wlv);

  const grp = useRef<THREE.Group>(null);
  const autoYaw = useRef(0.35);

  const state = useMemo(() => {
    let outfit = sOutfit;
    let armor = sArmor;
    let accs = sAccs;
    let weapon = sWeapon;
    if (item?.cat === 'Outfits') outfit = item.id;
    else if (item?.cat === 'Armor') armor = item.id;
    else if (item?.cat === 'Accessories') accs = [...new Set([...accs, item.id])];
    else if (item?.cat === 'Weapons') weapon = item.id;
    return { look, outfit, armor, accs, weapon };
  }, [item, look, sOutfit, sArmor, sAccs, sWeapon]);

  const f = form ?? 0;
  const upgradeLv = state.weapon ? (wlvMap[state.weapon] ?? 0) : 0;

  const rig = useMemo(() => {
    const r = buildRig(resolveLook(state, f), false);
    const w = ITEM_MAP[state.weapon];
    if (w && w.wtype) {
      setWeapon(r, w.wtype, w.color, w.id === 'photon_cannon', w.id, upgradeLv);
    }
    return r;
  }, [state, f, upgradeLv]);

  const anim = useMemo(() => defaultAnim(), []);

  useFrame((_, dt) => {
    const d = Math.min(dt, 0.05);
    const w = ITEM_MAP[state.weapon];
    anim.wtype = w?.wtype ?? '';

    const activePose = pose === 'auto' ? (item?.cat === 'Weapons' ? 'attack' : 'idle') : pose;
    if (activePose === 'attack') {
      anim.mode = 'attack';
      anim.atkP = ((performance.now() / 1000) % 1.35) / 1.35;
      anim.combo = Math.floor(performance.now() / 1350) % 3;
      anim.fly01 = 0;
    } else if (activePose === 'fly') {
      anim.mode = 'fly';
      anim.fly01 = 0.65;
      anim.boost = 0;
      anim.lean = Math.sin(performance.now() / 900) * 0.25;
    } else if (activePose === 'cast') {
      anim.mode = 'cast';
      anim.castP = ((performance.now() / 1000) % 1.6) / 1.6;
      anim.fly01 = 0;
    } else {
      anim.mode = 'idle';
      anim.fly01 = 0;
    }

    const auraLevel =
      f > 0 ? 0.62
      : activePose === 'cast' ? 0.5
      : item?.rarity === 'Divine' || item?.rarity === 'Mythic' ? 0.35
      : 0;

    updateRig(rig, anim, d, f > 0 || activePose === 'fly' ? 0.45 : 0.08);
    setAura(
      rig,
      auraLevel,
      f > 0 ? rig.look.aura : item ? RCOL[item.rarity] : rig.look.aura,
    );

    if (!dragging) autoYaw.current += d * 0.55;
    if (grp.current) {
      grp.current.rotation.y = autoYaw.current + yawOffset;
      grp.current.position.y = activePose === 'fly' ? 0.14 + Math.sin(performance.now() / 550) * 0.05 : -0.05;
    }
  });

  return (
    <group ref={grp}>
      <primitive object={rig.root} />
    </group>
  );
}

function StandaloneWeaponModel({
  item,
  upgradeLevel = 0,
  yawOffset = 0,
  pitchOffset = 0,
  dragging = false,
}: {
  item: Item;
  upgradeLevel?: number;
  yawOffset?: number;
  pitchOffset?: number;
  dragging?: boolean;
}) {
  const holder = useRef<THREE.Group>(null);
  const spinYaw = useRef(0.65);

  const { pivot, fitScale } = useMemo(() => {
    const built = buildWeaponMesh({
      weaponId: item.id,
      wtype: item.wtype ?? 'sword',
      color: item.color,
      big: item.id === 'photon_cannon',
      upgradeLevel,
      castShadow: false,
    });
    const assembly = new THREE.Group();
    if (built.left) {
      // Crossed dual-blade showcase arrangement
      built.right.position.set(0.14, 0, 0);
      built.right.rotation.set(0, 0.2, 0.35);
      built.left.position.set(-0.14, 0, 0);
      built.left.rotation.set(0, -0.2, -0.35);
      assembly.add(built.right, built.left);
    } else {
      // Present weapon along X/Y diagonal for dramatic profile silhouette
      built.right.rotation.y = Math.PI / 2;
      built.right.rotation.z = item.wtype === 'energy' || item.wtype === 'special' ? 0.08 : 0.36;
      assembly.add(built.right);
    }

    const box = new THREE.Box3().setFromObject(assembly);
    const center = new THREE.Vector3();
    const size = new THREE.Vector3();
    box.getCenter(center);
    box.getSize(size);
    assembly.position.sub(center);

    const maxDim = Math.max(size.x, size.y, size.z, 0.4);
    const p = new THREE.Group();
    p.add(assembly);
    return { pivot: p, fitScale: 2.15 / maxDim };
  }, [item, upgradeLevel]);

  useFrame((_, dt) => {
    const d = Math.min(dt, 0.05);
    if (!dragging) spinYaw.current += d * 0.72;
    if (holder.current) {
      holder.current.rotation.y = spinYaw.current + yawOffset;
      holder.current.rotation.x = 0.16 + pitchOffset;
      holder.current.position.y = 0.95 + Math.sin(performance.now() / 650) * 0.04;
    }
    pivot.traverse((c) => {
      if (c.userData.spin !== undefined) {
        const a = (performance.now() / 1000) * 3 + c.userData.spin;
        c.position.x = Math.sin(a) * 0.24;
        c.position.y = Math.cos(a) * 0.24;
      }
      if (c.userData.spinRing !== undefined) {
        c.rotation.z += d * c.userData.spinRing;
      }
    });
  });

  return (
    <group ref={holder} scale={fitScale}>
      <primitive object={pivot} />
    </group>
  );
}

export function WeaponPreview3D({ item, height = 220 }: { item: Item; height?: number }) {
  const upgradeLv = useGame((s) => s.wlv[item.id] ?? 0);
  const rc = RCOL[item.rarity];
  const [drag, setDrag] = useState(false);
  const [yaw, setYaw] = useState(0);
  const [pitch, setPitch] = useState(0);
  const last = useRef({ x: 0, y: 0 });

  return (
    <div
      style={{ height }}
      className="relative rounded-xl overflow-hidden border border-white/15 select-none cursor-grab active:cursor-grabbing"
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        setDrag(true);
        last.current = { x: e.clientX, y: e.clientY };
      }}
      onPointerMove={(e) => {
        if (!drag) return;
        const dx = e.clientX - last.current.x;
        const dy = e.clientY - last.current.y;
        last.current = { x: e.clientX, y: e.clientY };
        setYaw((v) => v + dx * 0.012);
        setPitch((v) => Math.max(-0.6, Math.min(0.6, v + dy * 0.008)));
      }}
      onPointerUp={() => setDrag(false)}
      onPointerCancel={() => setDrag(false)}
    >
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background: `radial-gradient(circle at 50% 42%, ${rc}33 0%, rgba(18,12,34,0.95) 58%, #07060f 100%)`,
        }}
      />
      <Canvas
        camera={{ position: [0, 1.15, 3.35], fov: 38 }}
        onCreated={({ camera }) => camera.lookAt(0, 0.92, 0)}
        gl={{ antialias: true, alpha: true }}
        dpr={[1, 1.5]}
      >
        <ambientLight intensity={1.25} />
        <directionalLight position={[3.5, 4.5, 3.5]} intensity={2.8} />
        <directionalLight position={[-3, 2, -2.5]} intensity={1.6} color={rc} />
        <pointLight position={[0, 1.2, 2.2]} intensity={5} color={item.color} />
        <StandaloneWeaponModel
          item={item}
          upgradeLevel={upgradeLv}
          yawOffset={yaw}
          pitchOffset={pitch}
          dragging={drag}
        />
        <FloorSigil color={rc} />
      </Canvas>
      <div className="absolute bottom-1.5 left-2.5 text-[9px] uppercase tracking-[0.18em] text-white/45 pointer-events-none">
        Drag to inspect 360°
      </div>
      {upgradeLv > 0 && (
        <div className="absolute top-2 left-2.5 px-1.5 py-0.5 rounded bg-amber-400/20 border border-amber-300/40 text-[9px] font-black text-amber-200 pointer-events-none">
          FORGED +{upgradeLv}
        </div>
      )}
    </div>
  );
}

export function Preview3D({
  item,
  form,
  height = 300,
  showControls = true,
}: {
  item?: Item;
  form?: number;
  height?: number;
  showControls?: boolean;
}) {
  const isWeapon = item?.cat === 'Weapons';
  const [weaponMode, setWeaponMode] = useState<'weapon' | 'wielder'>('weapon');
  const [pose, setPose] = useState<PreviewPose>('auto');
  const [drag, setDrag] = useState(false);
  const [yaw, setYaw] = useState(0);
  const lastX = useRef(0);
  const lookAura = useGame((s) => s.look.aura);
  const sigilColor = item ? RCOL[item.rarity] : lookAura || '#a855f7';

  if (isWeapon && item && weaponMode === 'weapon') {
    return (
      <div className="relative">
        <WeaponPreview3D item={item} height={height} />
        {showControls && (
          <button
            type="button"
            onClick={() => setWeaponMode('wielder')}
            className="absolute top-2 right-2 z-10 px-2 py-1 rounded-md bg-black/70 hover:bg-rose-500/30 border border-white/15 text-[9px] font-bold uppercase tracking-wider text-white/85 cursor-pointer transition"
          >
            View Wielder
          </button>
        )}
      </div>
    );
  }

  return (
    <div
      style={{ height }}
      className="relative rounded-xl overflow-hidden border border-white/15 select-none cursor-grab active:cursor-grabbing bg-[radial-gradient(circle_at_50%_38%,#2e1b4f,#080711_72%)]"
      onPointerDown={(e) => {
        if ((e.target as HTMLElement).closest('button')) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        setDrag(true);
        lastX.current = e.clientX;
      }}
      onPointerMove={(e) => {
        if (!drag) return;
        const dx = e.clientX - lastX.current;
        lastX.current = e.clientX;
        setYaw((v) => v + dx * 0.012);
      }}
      onPointerUp={() => setDrag(false)}
      onPointerCancel={() => setDrag(false)}
    >
      <Canvas
        camera={{ position: [0, 1.22, item ? 4.95 : 5.15], fov: 37 }}
        onCreated={({ camera }) => camera.lookAt(0, 1.03, 0)}
        gl={{ antialias: true, alpha: true }}
        dpr={[1, 1.5]}
      >
        <ambientLight intensity={1.15} />
        <directionalLight position={[3, 4.2, 3.2]} intensity={2.5} />
        <directionalLight position={[-3.2, 2.2, -2]} intensity={1.5} color={sigilColor} />
        <pointLight position={[0, 1.1, 2.2]} intensity={5.5} color="#ff4d7a" />
        <RigModel item={item} form={form} pose={pose} yawOffset={yaw} dragging={drag} />
        <FloorSigil color={sigilColor} />
      </Canvas>

      {showControls && (
        <>
          <div className="absolute bottom-2 left-2 right-2 flex items-center justify-between gap-1 pointer-events-none">
            <span className="text-[9px] uppercase tracking-[0.16em] text-white/40">Drag 360°</span>
            {!isWeapon && (
              <div className="flex gap-1 pointer-events-auto">
                {([
                  ['idle', 'Idle'],
                  ['attack', 'Combat'],
                  ['fly', 'Fly'],
                  ['cast', 'Power'],
                ] as const).map(([k, label]) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setPose(k)}
                    className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider border transition cursor-pointer ${
                      (pose === 'auto' ? k === 'idle' : pose === k)
                        ? 'bg-rose-500/35 border-rose-400 text-white'
                        : 'bg-black/55 border-white/15 text-white/60 hover:text-white'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}
          </div>
          {isWeapon && (
            <button
              type="button"
              onClick={() => setWeaponMode('weapon')}
              className="absolute top-2 right-2 z-10 px-2 py-1 rounded-md bg-black/70 hover:bg-rose-500/30 border border-white/15 text-[9px] font-bold uppercase tracking-wider text-white/85 cursor-pointer transition"
            >
              3D Weapon Close-Up
            </button>
          )}
        </>
      )}
    </div>
  );
}
