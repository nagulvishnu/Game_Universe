import { useEffect, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { PerformanceMonitor } from '@react-three/drei';
import * as THREE from 'three';
import { Engine } from '../game/engine';
import { initPhysics } from '../game/world/physics';
import type { Settings } from '../game/core/save';
import { QUALITY } from '../game/world/world';

function Loop({ overlay, settings, onReady }: { overlay: HTMLElement; settings: Settings; onReady: (e: Engine) => void }) {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const camera = useThree((s) => s.camera);
  const setDpr = useThree((s) => s.setDpr);
  const engine = useRef<Engine | null>(null);
  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  useEffect(() => {
    let dead = false;
    void initPhysics().then(() => {
      if (dead) return;
      engine.current = new Engine(gl, scene, camera as THREE.PerspectiveCamera, overlay, settingsRef.current);
      onReady(engine.current);
    });
    return () => {
      dead = true;
      engine.current?.dispose();
      engine.current = null;
    };
  }, [gl, scene, camera, overlay, onReady]);

  useFrame((_, dt) => engine.current?.update(dt));

  // Adaptive resolution: lower the render scale if the frame rate sags.
  const base = Math.min(window.devicePixelRatio, QUALITY[settings.quality].dpr);
  return <PerformanceMonitor onDecline={() => setDpr(Math.max(0.6, base * 0.75))} onIncline={() => setDpr(base)} flipflops={3} />;
}

export default function GameCanvas(props: { overlay: HTMLElement; settings: Settings; idle: boolean; onReady: (e: Engine) => void }) {
  return (
    <Canvas flat frameloop={props.idle ? 'never' : 'always'} shadows={QUALITY[props.settings.quality].shadows > 0 ? { type: THREE.PCFShadowMap } : false} gl={{ antialias: props.settings.quality !== 'performance', powerPreference: 'high-performance' }} dpr={Math.min(window.devicePixelRatio, QUALITY[props.settings.quality].dpr)}>
      <Loop overlay={props.overlay} settings={props.settings} onReady={props.onReady} />
    </Canvas>
  );
}
