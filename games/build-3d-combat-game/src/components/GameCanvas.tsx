import { useEffect, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { Game } from '../game/engine';
import { gameRef } from '../game/ref';
import { useApp } from '../store';

function GameLoop({ host }: { host: React.RefObject<HTMLDivElement | null> }) {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const camera = useThree((s) => s.camera);
  const size = useThree((s) => s.size);

  useEffect(() => {
    let cancelled = false;
    let game: Game | null = null;
    Game.create(gl, scene, camera as THREE.PerspectiveCamera, host.current!)
      .then((g) => {
        if (cancelled) {
          g.dispose();
          return;
        }
        game = gameRef.current = g;
        if (location.hash === '#debug') Object.assign(window, { __game: g, __app: useApp });
        useApp.getState().setScreen('menu');
      })
      .catch((err) => {
        console.error(err);
        const el = document.getElementById('load-error');
        if (el) el.textContent = `The game failed to start: ${err?.message ?? err}`;
      });
    return () => {
      cancelled = true;
      game?.dispose();
      gameRef.current = null;
    };
  }, [gl, scene, camera, host]);

  useEffect(() => {
    gameRef.current?.resize();
  }, [size]);

  // priority 1 takes over rendering so the engine can run its own post-processing
  useFrame((_, dt) => gameRef.current?.frame(dt), 1);
  return null;
}

export default function GameCanvas() {
  const host = useRef<HTMLDivElement>(null);
  return (
    <div ref={host} className="absolute inset-0">
      <Canvas flat shadows="soft" gl={{ antialias: false, powerPreference: 'high-performance' }} camera={{ fov: 58, near: 0.2, far: 700, position: [0, 6, 20] }}>
        <GameLoop host={host} />
      </Canvas>
    </div>
  );
}
