/* Canvas host: drives the simulation, syncs views and runs the dynamic camera. */
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Bloom, EffectComposer, ToneMapping, Vignette } from '@react-three/postprocessing';
import { ToneMappingMode } from 'postprocessing';
import { useEffect, useRef, type RefObject } from 'react';
import * as THREE from 'three';
import { audio } from '../audio';
import { makeEnemy, updateAI } from '../engine/ai';
import type { Fighter } from '../engine/entities';
import { Session, type SessionConfig } from '../engine/session';
import { World } from '../engine/world';
import { useStore, type Settings } from '../store';
import { Arena } from './arena';
import { FighterView } from './characters';
import { setShaderTime } from './styles';
import { theme } from './themes';
import { VFX } from './vfx';

interface SceneProps {
  config: SessionConfig | null;
  settings: Settings;
  overlay: RefObject<HTMLDivElement | null>;
  flash: RefObject<HTMLDivElement | null>;
  onSession?: (s: Session) => void;
}

const DEMO = ['fire', 'lightning', 'ice', 'crystal', 'arcane', 'shadow', 'water', 'nature', 'magma', 'plasma', 'prism', 'singularity'];
const pick = () => DEMO[Math.floor(Math.random() * DEMO.length)];

interface Runtime {
  vfx: VFX; arena: Arena; session: Session | null; demo: World | null; world: World;
  views: Map<number, FighterView>; time: number; themeId: string;
  cam: THREE.Vector3; look: THREE.Vector3;
}

function spawnDemo(world: World, team: number) {
  const f = makeEnemy('elite', pick(), 3);
  f.team = team; f.x = team ? 7 : -7; f.z = 0; f.color = team ? '#ff3b52' : '#2f7bff';
  f.scale = 1.15; f.stats.hp = f.hp = 260; f.ai!.skill = 0.9;
  world.fighters.push(f);
}

function Scene({ config, settings, overlay, flash, onSession }: SceneProps) {
  const { scene, camera, size, viewport } = useThree();
  const rt = useRef<Runtime | null>(null);

  useEffect(() => {
    const q = settings.quality;
    const th = theme(config?.theme ?? 'arcane');
    const vfx = new VFX(q === 'low' ? 1800 : q === 'medium' ? 4000 : 7000, overlay.current!, flash.current!, settings);
    const arena = new Arena(th, q === 'high');
    let session: Session | null = null, demo: World | null = null;
    audio.duck(!config);
    if (config) {
      session = new Session(config, vfx);
      onSession?.(session);
      audio.startAmbience(th.drone, th.wind);
    } else {
      demo = new World(vfx);
      spawnDemo(demo, 0); spawnDemo(demo, 1);
    }
    const world = session?.world ?? demo!;
    vfx.world = world;
    scene.add(arena.group, vfx.root);
    scene.fog = new THREE.Fog(th.fog, 34, 90);
    rt.current = { vfx, arena, session, demo, world, views: new Map(), time: 0, cam: new THREE.Vector3(0, 16, 24), look: new THREE.Vector3(), themeId: th.id };
    camera.position.set(0, 18, 26);
    return () => {
      const r = rt.current!;
      for (const v of r.views.values()) { scene.remove(v.group); v.dispose(); }
      scene.remove(r.arena.group, r.vfx.root);
      r.arena.dispose();
      r.vfx.dispose();
      r.session?.dispose();
      audio.stopAmbience();
      rt.current = null;
    };
    // the view is remounted (keyed) for every new battle
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useFrame((_, delta) => {
    const r = rt.current;
    if (!r) return;
    const dt = Math.min(delta, 1 / 20);
    const paused = !!r.session?.paused;
    const world = r.world;
    if (r.session) {
      r.session.update(dt);
      /* dungeon chambers change scenery */
      if (r.session.cfg.mode === 'dungeon') {
        const id = ['nature', 'frozen', 'storm', 'shadow', 'ember'][Math.max(0, r.session.wave - 1) % 5];
        if (id !== r.themeId) {
          scene.remove(r.arena.group); r.arena.dispose();
          r.arena = new Arena(theme(id), settings.quality === 'high');
          scene.add(r.arena.group);
          (scene.fog as THREE.Fog).color.set(theme(id).fog);
          r.themeId = id;
        }
      }
    } else if (r.demo) {
      for (const f of world.fighters) updateAI(world, f, dt);
      world.update(dt * 0.85);
      for (const team of [0, 1]) if (!world.fighters.some((f) => f.team === team && (!f.dead || f.deadT < 2))) {
        world.fighters = world.fighters.filter((f) => f.team !== team);
        spawnDemo(world, team);
      }
    }
    if (paused) return;
    const slow = world.slowmo > 0 ? 0.45 : world.hitstop > 0 ? 0.08 : 1;
    const vdt = dt * slow;
    r.time += vdt;
    setShaderTime(r.time);

    const present = new Set<number>();
    for (const f of world.fighters) {
      present.add(f.id);
      let v = r.views.get(f.id);
      if (!v) {
        const label = r.session?.cfg.mode === 'pvp' ? `P${f.team + 1}` : undefined;
        v = new FighterView(f, label);
        r.views.set(f.id, v);
        scene.add(v.group);
      }
      v.update(vdt, r.time, r.vfx.particles);
    }
    for (const [id, v] of r.views) if (!present.has(id)) { scene.remove(v.group); v.dispose(); r.views.delete(id); }

    const cam = camera as THREE.PerspectiveCamera;
    r.vfx.particles.setScale((size.height * viewport.dpr) / (2 * Math.tan((cam.fov * Math.PI) / 360)));
    r.arena.update(vdt, r.time, r.vfx.particles);

    /* ----- camera ----- */
    const aspect = size.width / Math.max(1, size.height);
    const want = new THREE.Vector3(), look = new THREE.Vector3();
    if (!r.session) {
      const a = r.time * 0.07;
      want.set(Math.sin(a) * 21, 10.5, Math.cos(a) * 21);
      look.set(0, 0.5, 0);
    } else if (r.session.pvp) {
      const [p1, p2] = r.session.players as [Fighter, Fighter];
      const mx = (p1.x + p2.x) / 2, mz = (p1.z + p2.z) / 2;
      const dist = Math.min(40, Math.max(15, (Math.abs(p1.x - p2.x) * 1.05) / Math.min(1.9, aspect) + 11, Math.abs(p1.z - p2.z) * 1.15 + 13));
      look.set(mx, 0.6, mz);
      want.set(mx, dist * 0.68, mz + dist * 0.74);
    } else {
      const p = r.session.players[0];
      const boss = world.fighters.find((f) => f.kind === 'boss' && !f.dead);
      let bx = 0, bz = 0, extra = 0;
      if (boss) {
        bx = THREE.MathUtils.clamp((boss.x - p.x) * 0.3, -4, 4);
        bz = THREE.MathUtils.clamp((boss.z - p.z) * 0.3, -4, 3);
        extra = Math.min(5, Math.hypot(boss.x - p.x, boss.z - p.z) * 0.25);
      }
      const k = aspect < 1.2 ? 1.35 : 1;
      look.set(p.x * 0.85 + bx, 0.6, p.z + bz - 0.6);
      want.set(p.x * 0.85 + bx, (11.5 + extra) * k, p.z + bz + (11.2 + extra) * k);
    }
    const s = 1 - Math.exp(-dt * 3.2);
    r.cam.lerp(want, s);
    r.look.lerp(look, s);
    cam.position.copy(r.cam);
    const shake = r.vfx.shakeAmt;
    if (shake > 0.01) {
      cam.position.x += (Math.random() - 0.5) * shake * 0.7;
      cam.position.y += (Math.random() - 0.5) * shake * 0.7;
    }
    cam.lookAt(r.look);
    cam.updateMatrixWorld();
    r.vfx.update(vdt, cam, size.width, size.height);
  });
  return null;
}

export function GameView({ config, onSession }: { config: SessionConfig | null; onSession?: (s: Session) => void }) {
  const settings = useStore((s) => s.settings);
  const overlay = useRef<HTMLDivElement>(null);
  const flash = useRef<HTMLDivElement>(null);
  const q = settings.quality;
  return (
    <div className="absolute inset-0 overflow-hidden">
      <Canvas
        dpr={q === 'low' ? 0.85 : q === 'medium' ? [1, 1.25] : [1, 1.75]}
        shadows={q === 'high'}
        camera={{ fov: 46, near: 0.5, far: 400, position: [0, 18, 26] }}
        gl={{ antialias: q !== 'low', powerPreference: 'high-performance' }}
      >
        <Scene config={config} settings={settings} overlay={overlay} flash={flash} onSession={onSession} />
        {q !== 'low' && (
          <EffectComposer multisampling={q === 'high' ? 4 : 0}>
            <Bloom mipmapBlur intensity={0.85} luminanceThreshold={0.68} luminanceSmoothing={0.2} />
            <Vignette offset={0.25} darkness={0.55} />
            <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
          </EffectComposer>
        )}
      </Canvas>
      <div ref={flash} className="pointer-events-none absolute inset-0 mix-blend-screen" style={{ opacity: 0 }} />
      <div ref={overlay} className="pointer-events-none absolute inset-0 overflow-hidden" />
    </div>
  );
}
