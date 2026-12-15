import { MobileResolutionBudget } from './data/performance';
import { useEffect, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { rt } from './rt';
import { useGame } from './store';
import Env from './scene/Env';
import CaveInterior from './scene/CaveInterior';
import InteriorScene from './scene/InteriorScene';
import { chunkManager, QUAL } from './scene/chunks';
import { fx } from './systems/fx';
import { bindInput, updatePlayer, updateCamera } from './systems/player';
import { updateEnts, updateSpawns, updateSites, updateSanctuary, updateCaveSpawns } from './systems/ents';
import { updateCombat } from './systems/combat';
import { updateBosses, updateBossSites, updateTeles, teleGroup } from './systems/boss';
import { updateStory, startSession } from './systems/story';
import { updateAudio, initAudio, applyVolumes } from './systems/audio';
import { updateFishing } from './systems/fishing';
import { updateUnderwater } from './systems/underwater';
import WorldFeatures from './scene/WorldFeatures';
import { useUI } from './systems/state';
import './models';

function Loop() {
  const { camera, scene, gl, setDpr } = useThree();
  const resolution = useRef(new MobileResolutionBudget());
  const mobile = useRef(typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches);
  const acc = useRef({ hud: 0, dex: 0, fps: 0, n: 0 });
  const stepAcc = useRef(0);
  useEffect(() => {
    rt.scene = scene; rt.camera = camera as THREE.PerspectiveCamera; fx.init();
    const off = bindInput(gl.domElement);
    const lc = () => useUI.setState({ locked: !!document.pointerLockElement });
    document.addEventListener('pointerlockchange', lc);
    initAudio(); applyVolumes();
    const gs = useGame.getState();
    fx.setScale(QUAL[gs.settings.quality].particles); rt.quality = gs.settings.quality;
    const isNew = !gs.flags.intro;
    startSession(isNew);
    if (isNew) gs.setFlag('intro');
    return () => { off?.(); document.removeEventListener('pointerlockchange', lc); rt.playing = false; if (document.pointerLockElement) document.exitPointerLock(); };
  }, [scene, camera, gl]);
  useEffect(() => useGame.subscribe((s, p) => { if (s.settings !== p.settings) { applyVolumes(); fx.setScale(QUAL[s.settings.quality].particles); rt.quality = s.settings.quality; } }), []);

  useFrame((_, delta) => {
    const real = Math.min(delta, 0.1);
    const gs = useGame.getState();
    if (gs.screen !== 'play' || !rt.playing || !rt.player) { rt.input.pressed.clear(); return; }
    if (mobile.current && !gs.panel && !gs.dialogue) {
      const scale = resolution.current.sample(delta);
      const cap = gs.settings.quality === 'high' ? 1.6 : gs.settings.quality === 'med' ? 1.25 : 1;
      const dpr = Math.min(window.devicePixelRatio || 1, cap) * scale;
      if (Math.abs(gl.getPixelRatio() - dpr) > 0.02) setDpr(dpr);
    } else resolution.current.reset();
    rt.frame++;
    const a = acc.current; a.fps += real; a.n++; if (a.fps > 0.5) { rt.fps = a.n / a.fps; a.fps = 0; a.n = 0; }
    const paused = !!gs.panel || !!gs.dialogue;
    if (rt.slowT > 0) rt.slowT -= real;
    const wheel = useUI.getState().wheel;
    rt.timeScale = wheel ? 0.25 : rt.slowT > 0 ? 0.25 : 1;
    if (gs.flashWhite > 0) useGame.setState({ flashWhite: Math.max(0, gs.flashWhite - real * 1.4) });
    const P = rt.player;
    let steps = 0;
    if (!paused) {
      const STEP = 1 / 60;
      stepAcc.current += real * rt.timeScale;
      while (stepAcc.current >= STEP && steps < 4) {
        stepAcc.current -= STEP; steps++;
        let dt = STEP;
        if (rt.hitStop > 0) { rt.hitStop -= STEP; dt *= 0.08; }
        updatePlayer(dt, STEP);
        updateEnts(dt);
        updateCombat(dt);
        updateBosses(dt);
        updateBossSites(dt); updateSites(dt); updateSpawns(dt); updateSanctuary(dt); updateCaveSpawns(dt); updateFishing(dt); updateUnderwater(dt);
        updateStory(dt);
        fx.update(dt); updateTeles(dt);
        rt.input.pressed.clear();
      }
      if (steps >= 4) stepAcc.current = 0;
      if (steps > 0) {
        chunkManager.update(P.pos.x, P.pos.z, useGame.getState().settings.quality, 1);
        updateAudio(real);
        a.dex += real;
        if (a.dex > 0.8) { a.dex = 0; for (const e of rt.ents) if ((e.kind === 'wild' || e.kind === 'boss') && !e.isHuman && e.alive && Math.hypot(e.pos.x - P.pos.x, e.pos.z - P.pos.z) < 32) gs.seeDex(e.sp, 1); }
      }
    } else stepAcc.current = 0;
    updateCamera(real);
    a.hud += real; if (a.hud > 0.1) { a.hud = 0; useGame.setState({ hud: useGame.getState().hud + 1 }); }
  });
  return null;
}

export default function GameCanvas() {
  const [hidden, setHidden] = useState(document.hidden);
  useEffect(() => {
    const visibility = () => {
      setHidden(document.hidden);
      if (document.hidden) { const gs = useGame.getState(); if (gs.screen === 'play') { void gs.saveGame(); if (!gs.dialogue && !gs.panel) gs.setPanel('pause'); } }
    };
    const pagehide = () => { if (useGame.getState().screen === 'play') void useGame.getState().saveGame(); };
    document.addEventListener('visibilitychange', visibility); window.addEventListener('pagehide', pagehide);
    return () => { document.removeEventListener('visibilitychange', visibility); window.removeEventListener('pagehide', pagehide); };
  }, []);
  const quality = useGame((s) => s.settings.quality);
  const q = QUAL[quality];
  return (
    <Canvas
      frameloop={hidden ? 'never' : 'always'}
      shadows={q.shadow} dpr={[1, quality === 'high' ? 1.6 : quality === 'med' ? 1.25 : 1]}
      camera={{ fov: 65, near: 0.2, far: 2200 }}
      gl={{ antialias: quality !== 'low', powerPreference: 'high-performance' }}
      style={{ position: 'absolute', inset: 0 }}
    >
      <Loop />
      <Env />
      <CaveInterior />
      <InteriorScene />
      <WorldFeatures />
      <primitive object={chunkManager.root} />
      <primitive object={rt.group} />
      <primitive object={fx.root} />
      <primitive object={teleGroup} />
    </Canvas>
  );
}
