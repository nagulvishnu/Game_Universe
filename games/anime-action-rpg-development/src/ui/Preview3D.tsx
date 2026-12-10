import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { HeroRig, HeroLook } from '../game/models';
import { useGame } from '../game/store';
import { ELEM_COLOR, Item, RAR, RARITY_HEX, TF_STAGES, WType, WEAPON_META } from '../game/data';

export interface Preview3DProps {
  overrideWeapon?: Item | null;
  previewWtype?: WType;
  height?: number;
  compact?: boolean;
}

export default function Preview3D({ overrideWeapon, previewWtype, height = 300, compact = false }: Preview3DProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const rigRef = useRef<HeroRig | null>(null);
  const yawRef = useRef(0.35);
  const dragRef = useRef<{ active: boolean; x: number }>({ active: false, x: 0 });
  const [poseMode, setPoseMode] = useState<'idle' | 'slash' | 'awaken'>('idle');
  const poseRef = useRef(poseMode);
  poseRef.current = poseMode;

  const appearance = useGame((s) => s.appearance);
  const equipment = useGame((s) => s.equipment);
  const tfStage = useGame((s) => s.player.tfStage);

  useEffect(() => {
    const el = hostRef.current;
    if (!el) return;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(34, Math.max(1, el.clientWidth) / Math.max(1, el.clientHeight), 0.1, 30);
    camera.position.set(0, 1.38, 4.15);
    camera.lookAt(0, 1.05, 0);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    } catch {
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(Math.max(1, el.clientWidth), Math.max(1, el.clientHeight));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    el.innerHTML = '';
    el.appendChild(renderer.domElement);

    const amb = new THREE.HemisphereLight(0xd9c8ff, 0x1a102c, 1.35);
    scene.add(amb);
    const key = new THREE.DirectionalLight(0xfff2dc, 2.1);
    key.position.set(3, 5, 4);
    scene.add(key);
    const rim = new THREE.DirectionalLight(0xa855f7, 1.6);
    rim.position.set(-3.5, 3, -3);
    scene.add(rim);

    // Pedestal rune ring
    const ped = new THREE.Group();
    const disc = new THREE.Mesh(
      new THREE.CylinderGeometry(1.05, 1.18, 0.08, 32),
      new THREE.MeshStandardMaterial({ color: 0x18112b, roughness: 0.45, metalness: 0.4, emissive: 0x3b1d6e, emissiveIntensity: 0.35 })
    );
    disc.position.y = -0.04;
    ped.add(disc);
    const runeRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.98, 0.02, 8, 48),
      new THREE.MeshBasicMaterial({ color: 0xc084fc, transparent: true, opacity: 0.75 })
    );
    runeRing.rotation.x = Math.PI / 2;
    runeRing.position.y = 0.01;
    ped.add(runeRing);
    scene.add(ped);

    const rig = new HeroRig();
    rigRef.current = rig;
    scene.add(rig.root);

    const onResize = () => {
      if (!el) return;
      const w = Math.max(1, el.clientWidth);
      const h = Math.max(1, el.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    let raf = 0;
    let last = performance.now();
    let atkClock = 0;
    const styles = ['slashR', 'slashL', 'spin', 'overhead'];
    let styleIdx = 0;

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (!dragRef.current.active) yawRef.current += dt * 0.48;
      rig.root.rotation.y = yawRef.current;
      runeRing.rotation.z -= dt * 0.7;

      const mode = poseRef.current;
      if (mode === 'slash') {
        atkClock += dt * 1.35;
        if (atkClock >= 1) {
          atkClock = 0;
          styleIdx = (styleIdx + 1) % styles.length;
        }
        rig.update(dt, { state: 'attack', speed: 0, style: styles[styleIdx], t: atkClock });
      } else if (mode === 'awaken') {
        atkClock = Math.min(1, atkClock + dt * 0.9);
        rig.update(dt, { state: 'transform', speed: 0, t: 0.75 });
      } else {
        atkClock = 0;
        rig.update(dt, { state: 'idle', speed: 0 });
      }

      renderer.render(scene, camera);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', onResize);
      rig.dispose();
      renderer.dispose();
      rigRef.current = null;
    };
  }, []);

  useEffect(() => {
    const rig = rigRef.current;
    if (!rig) return;
    const it = (x?: Item) => (x ? { color: x.color, r: RAR.indexOf(x.rarity) } : undefined);
    const w = overrideWeapon?.slot === 'weapon' ? overrideWeapon : equipment.weapon;
    const wt: WType = previewWtype || w?.wtype || 'sword';
    const wcol = previewWtype ? WEAPON_META[previewWtype].color : (w?.color ?? 0xaab4c4);
    const stage = TF_STAGES[(tfStage || 1) - 1] || TF_STAGES[0];
    const tf = poseMode === 'awaken' ? Math.max(1, tfStage) : 0;

    const look: HeroLook = {
      hairStyle: appearance.hair,
      hairColor: appearance.hairColor,
      outfit: appearance.outfit,
      accessory: appearance.accessory,
      items: {
        helmet: overrideWeapon?.slot === 'helmet' ? it(overrideWeapon) : it(equipment.helmet),
        chest: overrideWeapon?.slot === 'chest' ? it(overrideWeapon) : it(equipment.chest),
        gloves: overrideWeapon?.slot === 'gloves' ? it(overrideWeapon) : it(equipment.gloves),
        boots: overrideWeapon?.slot === 'boots' ? it(overrideWeapon) : it(equipment.boots),
        accessory: overrideWeapon?.slot === 'accessory' ? it(overrideWeapon) : it(equipment.accessory),
      },
      wtype: wt,
      wcolor: wcol,
      welem: !previewWtype && w?.element && w.element !== 'none' ? ELEM_COLOR[w.element] : (previewWtype === 'scythe' ? 0xff2d6f : 0),
      wglow: !previewWtype && w && RAR.indexOf(w.rarity) >= 2 ? RARITY_HEX[w.rarity] : 0xc084fc,
      tf,
      tfColor: stage.color,
      tfHair: stage.hair,
    };
    rig.look(look);
  }, [appearance, equipment, overrideWeapon, previewWtype, poseMode, tfStage]);

  return (
    <div
      className="relative overflow-hidden rounded-xl border border-violet-400/25 bg-gradient-to-b from-violet-950/55 via-[#0d081c] to-[#070510] select-none"
      style={{ height }}
      onPointerDown={(e) => { dragRef.current = { active: true, x: e.clientX }; }}
      onPointerMove={(e) => {
        if (!dragRef.current.active) return;
        yawRef.current += (e.clientX - dragRef.current.x) * 0.012;
        dragRef.current.x = e.clientX;
      }}
      onPointerUp={() => { dragRef.current.active = false; }}
      onPointerLeave={() => { dragRef.current.active = false; }}
    >
      <div ref={hostRef} className="h-full w-full cursor-grab active:cursor-grabbing" />
      <div className="pointer-events-none absolute left-2.5 top-2 text-[10px] font-bold uppercase tracking-[0.2em] text-violet-300/80">
        360° 3D Armory · Drag to Rotate
      </div>
      {!compact && (
        <div className="absolute bottom-2 left-1/2 flex -translate-x-1/2 gap-1.5">
          {([
            ['idle', 'Stance'],
            ['slash', 'Combo'],
            ['awaken', 'Awaken'],
          ] as const).map(([k, lbl]) => (
            <button
              key={k}
              type="button"
              onClick={() => setPoseMode(k)}
              className={`rounded-md px-2.5 py-0.5 text-[11px] font-bold transition ${
                poseMode === k
                  ? 'bg-violet-500 text-white shadow-[0_0_10px_#a855f7]'
                  : 'bg-black/60 text-zinc-300 hover:bg-violet-900/60'
              }`}
            >
              {lbl}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
