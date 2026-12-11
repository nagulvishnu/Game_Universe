import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { GrannyModel } from '../game/granny';
import { makeCrossbow, makeDart, makeHammer, makeKey, makeTorch, makeTrap, setTrapAngle } from '../game/props';
import { cn } from '../utils/cn';

export type ShowcaseSubject = 'granny' | 'crossbow' | 'hammer' | 'keys' | 'trap' | 'torch';

interface SubjectMeta {
  id: ShowcaseSubject;
  label: string;
  tag: string;
  desc: string;
}

export const SHOWCASE_ITEMS: SubjectMeta[] = [
  {
    id: 'granny',
    label: 'Granny',
    tag: 'The Stalker',
    desc: 'Hears every dropped bottle, creaking floorboard, and sprinting footstep. Wields a barbed-wire & railroad-spike bat.',
  },
  {
    id: 'crossbow',
    label: 'Crossbow',
    tag: '15s Knockout',
    desc: 'Walnut & recurve steel tranquilizer crossbow. Fires crimson sedative darts [3] that drop Granny to her knees.',
  },
  {
    id: 'hammer',
    label: 'Claw Hammer',
    tag: 'Breach & Disarm',
    desc: 'Forged hickory claw hammer [4]. Pries the nailed plank off the Front Door and smashes rusted bear traps.',
  },
  {
    id: 'keys',
    label: 'Skeleton Keys',
    tag: '4 Manor Locks',
    desc: 'Brass & Silver keys open the Study and Master Bedroom, guarding the Padlock Key and Front Door Key.',
  },
  {
    id: 'trap',
    label: 'Bear Trap',
    tag: 'Hallway Hazard',
    desc: 'Laid in shadowed corridors. Pins you in place and alerts Granny unless spotted with your torch or smashed.',
  },
  {
    id: 'torch',
    label: 'Tactical Torch',
    tag: 'Left-Hand Rig',
    desc: 'Anodized Maglite beam [F]. Essential in dark halls, though its bulb flickers violently when Granny is near.',
  },
];

export function Preview3D() {
  const [subject, setSubject] = useState<ShowcaseSubject>('granny');
  const [fallback, setFallback] = useState(false);
  const mountRef = useRef<HTMLDivElement>(null);
  const subjectRef = useRef<ShowcaseSubject>(subject);
  subjectRef.current = subject;

  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    } catch {
      setFallback(true);
      return;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.18;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(40, 1, 0.05, 25);
    camera.position.set(0, 1.05, 2.55);
    camera.lookAt(0, 0.65, 0);

    scene.add(new THREE.AmbientLight(0x8896b8, 1.25));
    const keyLight = new THREE.SpotLight(0xffe4bd, 11, 10, 0.65, 0.55, 1.4);
    keyLight.position.set(1.8, 3.1, 2.4);
    scene.add(keyLight);
    scene.add(keyLight.target);

    const bloodRim = new THREE.PointLight(0xdc2626, 4.2, 6, 1.5);
    bloodRim.position.set(-1.6, 1.5, -1.4);
    scene.add(bloodRim);

    const coldFill = new THREE.DirectionalLight(0x60a5fa, 1.1);
    coldFill.position.set(-1.4, 0.8, 1.8);
    scene.add(coldFill);

    // Dark stone evidence pedestal
    const stage = new THREE.Group();
    const pedGeo = new THREE.CylinderGeometry(0.68, 0.76, 0.08, 32);
    const pedMat = new THREE.MeshStandardMaterial({ color: 0x161414, roughness: 0.7, metalness: 0.25 });
    const ped = new THREE.Mesh(pedGeo, pedMat);
    ped.position.y = -0.04;
    const rimGeo = new THREE.TorusGeometry(0.69, 0.012, 8, 36);
    const rimMat = new THREE.MeshStandardMaterial({ color: 0x7f1d1d, roughness: 0.35, metalness: 0.8, emissive: 0x450a0a });
    const pedRim = new THREE.Mesh(rimGeo, rimMat);
    pedRim.rotation.x = Math.PI / 2;
    pedRim.position.y = 0.0;
    stage.add(ped, pedRim);
    scene.add(stage);

    const pivot = new THREE.Group();
    scene.add(pivot);

    // Build all 6 showcase exhibits once and toggle visibility cleanly
    const granny = new GrannyModel();
    granny.group.scale.setScalar(0.84);
    granny.group.position.set(0, 0, 0);
    pivot.add(granny.group);

    const crossbowWrap = new THREE.Group();
    const cb = makeCrossbow(true);
    cb.scale.setScalar(2.15);
    cb.rotation.set(0.28, 0.6, -0.15);
    cb.position.set(0, 0.66, 0.08);
    const spareDart = makeDart();
    spareDart.scale.setScalar(2.4);
    spareDart.position.set(0.18, 0.32, 0.16);
    spareDart.rotation.set(0.15, -0.5, 0.35);
    crossbowWrap.add(cb, spareDart);
    pivot.add(crossbowWrap);

    const hammerWrap = new THREE.Group();
    const hm = makeHammer();
    hm.scale.setScalar(2.65);
    hm.position.set(0, 0.32, 0);
    hm.rotation.set(0.2, 0.4, -0.45);
    hammerWrap.add(hm);
    pivot.add(hammerWrap);

    const keysWrap = new THREE.Group();
    const keyIds = ['brass_key', 'silver_key', 'padlock_key', 'door_key'] as const;
    keyIds.forEach((id, idx) => {
      const k = makeKey(id);
      k.scale.multiplyScalar(1.55);
      const angle = (idx / 4) * Math.PI * 2;
      k.position.set(Math.cos(angle) * 0.27, 0.56 + (idx % 2) * 0.14, Math.sin(angle) * 0.27);
      k.rotation.set(0.45, -angle, Math.PI / 3);
      keysWrap.add(k);
    });
    pivot.add(keysWrap);

    const trapObj = makeTrap();
    trapObj.group.scale.setScalar(1.85);
    trapObj.group.position.set(0, 0.22, 0);
    trapObj.group.rotation.x = 0.22;
    pivot.add(trapObj.group);

    const torchWrap = new THREE.Group();
    const { group: torch } = makeTorch();
    torch.scale.setScalar(3.1);
    torch.position.set(0, 0.62, 0);
    torch.rotation.set(0.26, 0.55, -0.2);
    torchWrap.add(torch);
    pivot.add(torchWrap);

    const resize = () => {
      const w = el.clientWidth || 320;
      const h = el.clientHeight || 220;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    resize();
    el.appendChild(renderer.domElement);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';

    let dragging = false;
    let lastX = 0;
    let yaw = 0.35;
    const onDown = (e: PointerEvent) => {
      dragging = true;
      lastX = e.clientX;
    };
    const onMove = (e: PointerEvent) => {
      if (!dragging) return;
      yaw += (e.clientX - lastX) * 0.012;
      lastX = e.clientX;
    };
    const onUp = () => {
      dragging = false;
    };
    renderer.domElement.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('resize', resize);

    let raf = 0;
    let last = performance.now();
    let t = 0;
    const tick = () => {
      raf = requestAnimationFrame(tick);
      const now = performance.now();
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      t += dt;
      if (!dragging) yaw += dt * 0.55;

      const cur = subjectRef.current;
      granny.group.visible = cur === 'granny';
      crossbowWrap.visible = cur === 'crossbow';
      hammerWrap.visible = cur === 'hammer';
      keysWrap.visible = cur === 'keys';
      trapObj.group.visible = cur === 'trap';
      torchWrap.visible = cur === 'torch';

      if (cur === 'granny') {
        granny.setRage(0.45 + 0.35 * Math.sin(t * 2.2));
        granny.update(dt, {
          speed: 0.65,
          running: false,
          attackT: -1,
          stun: false,
          look: Math.sin(t * 1.1) * 0.5,
          time: t,
        });
      } else if (cur === 'trap') {
        const snap = Math.max(0, Math.sin(t * 1.8));
        setTrapAngle(trapObj, snap > 0.75 ? (snap - 0.75) * 4 : 0);
      } else {
        const bob = Math.sin(t * 2.1) * 0.035;
        crossbowWrap.position.y = bob;
        hammerWrap.position.y = bob;
        keysWrap.position.y = bob;
        torchWrap.position.y = bob;
      }

      bloodRim.intensity = 3.8 + Math.sin(t * 7.3) * 0.6;
      pivot.rotation.y = yaw;
      renderer.render(scene, camera);
    };
    raf = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(raf);
      renderer.domElement.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('resize', resize);
      scene.traverse((o) => {
        if (o instanceof THREE.Mesh) {
          o.geometry.dispose();
          if (Array.isArray(o.material)) o.material.forEach((m) => m.dispose());
          else o.material.dispose();
        }
      });
      renderer.dispose();
      if (renderer.domElement.parentElement === el) el.removeChild(renderer.domElement);
    };
  }, []);

  const meta = SHOWCASE_ITEMS.find((x) => x.id === subject) ?? SHOWCASE_ITEMS[0];

  return (
    <div className="flex flex-col rounded-md border border-white/10 bg-black/60 p-3.5">
      <div className="mb-2 flex items-center justify-between">
        <span className="text-[10px] font-semibold uppercase tracking-[0.28em] text-red-400">3D Evidence Locker</span>
        <span className="text-[10px] uppercase tracking-[0.2em] text-stone-500">Drag to rotate 360°</span>
      </div>

      <div
        ref={mountRef}
        className="relative h-48 w-full cursor-grab overflow-hidden rounded border border-red-950/50 bg-[radial-gradient(circle_at_50%_38%,rgba(85,16,16,0.34),rgba(5,5,7,0.96)_76%)] active:cursor-grabbing"
      >
        {fallback && (
          <div className="flex h-full items-center justify-center px-4 text-center text-xs text-stone-400">
            {meta.label} — {meta.tag}
          </div>
        )}
        <div className="pointer-events-none absolute left-2.5 top-2 rounded border border-red-700/40 bg-black/65 px-2 py-0.5 text-[9px] uppercase tracking-[0.22em] text-red-200">
          {meta.tag}
        </div>
      </div>

      <p className="mt-2.5 min-h-[36px] text-xs leading-relaxed text-stone-300/90">{meta.desc}</p>

      <div className="mt-2.5 grid grid-cols-3 gap-1.5">
        {SHOWCASE_ITEMS.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setSubject(item.id)}
            className={cn(
              'rounded border px-2 py-1 text-[10px] font-semibold uppercase tracking-[0.14em] transition-all',
              subject === item.id
                ? 'border-red-600/80 bg-red-950/65 text-red-100 shadow-[0_0_14px_rgba(185,28,28,0.35)]'
                : 'border-white/10 bg-white/[0.02] text-stone-400 hover:border-white/25 hover:text-stone-200',
            )}
          >
            {item.label}
          </button>
        ))}
      </div>
    </div>
  );
}
