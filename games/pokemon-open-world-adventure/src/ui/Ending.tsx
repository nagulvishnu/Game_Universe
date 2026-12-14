import { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { useGame } from '../game/store';
import { instantiate } from '../game/models';
import { Btn } from './Menus';

export function Credits() {
  const gs = useGame();
  useEffect(() => {
    const t = setTimeout(() => useGame.setState({ screen: 'projectx' }), 26000);
    return () => clearTimeout(t);
  }, []);
  const lines = [
    'THE OBSIDIAN ORDER HAS FALLEN', '',
    'Charmander → Charmeleon → Charizard',
    'Torchic → Combusken → Blaziken',
    'Treecko → Grovyle → Sceptile',
    'Froakie → Frogadier → Greninja',
    '',
    `Playtime ${Math.floor(gs.playTime / 3600)}h ${Math.floor((gs.playTime % 3600) / 60)}m`,
    `Pokémon in the Sanctuary: ${gs.residents.length}`,
    `Hidden places discovered: ${gs.discLocs.filter((l) => l.startsWith('h_')).length}`,
    `Wild Pokémon defeated: ${gs.stats.kills}`,
    '',
    'A world where Pokémon have their own lives.',
    '',
    'Thank you for playing',
    '',
    'POKÉMON WORLD: THE LIVING REALMS',
  ];
  return (
    <div className="absolute inset-0 bg-black text-white overflow-hidden flex justify-center">
      <div className="absolute inset-0" style={{ background: 'radial-gradient(circle at 50% 120%, #3a2a6a, #000 70%)' }} />
      <div className="absolute inset-0" style={{ background: 'radial-gradient(circle at 50% 10%, rgba(255,255,255,0.06), transparent 40%)' }} />
      <div className="relative text-center text-xl sm:text-2xl space-y-3 font-bold tracking-wide px-6" style={{ animation: 'creditroll 26s linear forwards', paddingTop: '100vh' }}>
        {lines.map((l, i) => (
          <div key={i} className={i === 0 || i === lines.length - 1 ? 'text-3xl sm:text-4xl font-black text-amber-300 text-shadow-lg' : i === 7 || i === 8 || i === 9 || i === 10 ? 'text-amber-100/95' : ''}>
            {l || '\u00a0'}
          </div>
        ))}
      </div>
      <div className="absolute bottom-4 right-4"><Btn small onClick={() => useGame.setState({ screen: 'projectx' })}>Skip →</Btn></div>
    </div>
  );
}

function Lab({ onText, onDone }: { onText: (who: string, text: string, big?: boolean) => void; onDone: () => void }) {
  const { camera } = useThree();
  const mew = useMemo(() => instantiate('mewtwo'), []);
  const sci = useMemo(() => [instantiate('npc_scientist'), instantiate('npc_scientist'), instantiate('npc_scientist')], []);
  const t = useRef(0); const stage = useRef(-1); const finished = useRef(false); const capsule = useRef<THREE.Mesh>(null!); const glowL = useRef<THREE.PointLight>(null!);
  useFrame((_, dt) => {
    t.current += dt; const T = t.current;
    if (T > 22 && !finished.current) { finished.current = true; onDone(); }
    mew.mixer.update(dt); sci.forEach((s) => s.mixer.update(dt));
    const k = Math.min(1, T / 22), e = k * k * (3 - 2 * k);
    camera.position.set(Math.sin(T * 0.1) * 1.5, 2.8 + e * 0.6, 22 - e * 15.5); camera.lookAt(0, 3.4, 0);
    mew.group.position.y = 0.6 + Math.sin(T * 0.8) * 0.12;
    const act = T > 8 ? Math.min(1, (T - 8) / 4) : 0;
    (capsule.current.material as THREE.MeshPhysicalMaterial).emissiveIntensity = 0.25 + act * 1.2 + Math.sin(T * 3) * 0.1;
    glowL.current.intensity = 6 + act * 30;
    const steps: [number, string, string, boolean?][] = [
      [0.8, 'Researcher', 'Final readings... genetic stability at one hundred percent.'],
      [4, 'Researcher', "The Overseer's capture network gathered more than enough data. Every Pokémon the Order took... it all led here."],
      [9, 'Researcher', 'Project X is ready.', true],
      [14, '', '', false],
      [16, 'MEWTWO', '', true],
      [20, '', 'IT WILL CONTINUE...', true],
    ];
    let s = -1; steps.forEach((st, i) => { if (T >= st[0]) s = i; });
    if (s !== stage.current) { stage.current = s; const st = steps[s]; if (st) onText(st[1], st[2], st[3]); }
  });
  return (
    <>
      <color attach="background" args={['#04070c']} />
      <fog attach="fog" args={['#04070c', 12, 60]} />
      <ambientLight intensity={0.35} color="#8ab0ff" />
      <pointLight position={[0, 8, 10]} intensity={18} color="#9ad0ff" distance={40} />
      <pointLight ref={glowL} position={[0, 4, 0]} intensity={6} color="#5affc8" distance={30} />
      <mesh rotation={[-Math.PI / 2, 0, 0]}><planeGeometry args={[80, 80]} /><meshStandardMaterial color="#10161e" metalness={0.7} roughness={0.35} /></mesh>
      <mesh position={[0, 12, -14]}><boxGeometry args={[50, 26, 1]} /><meshStandardMaterial color="#0b1118" /></mesh>
      {[-1, 1].map((s) => <mesh key={s} position={[s * 24, 12, 0]}><boxGeometry args={[1, 26, 60]} /><meshStandardMaterial color="#0b1118" /></mesh>)}
      {Array.from({ length: 8 }).map((_, i) => <mesh key={i} position={[(i - 3.5) * 5, 0.2, -12]}><boxGeometry args={[3, 0.4, 1]} /><meshStandardMaterial color="#1a2a3a" emissive="#2a9aff" emissiveIntensity={0.7} /></mesh>)}
      {[-8, 8].map((x) => (
        <group key={x} position={[x, 0, -3]}>
          <mesh position={[0, 1, 0]}><boxGeometry args={[4, 2, 1.6]} /><meshStandardMaterial color="#151e28" /></mesh>
          <mesh position={[0, 2.4, -0.4]} rotation={[-0.3, 0, 0]}><boxGeometry args={[3.6, 1.4, 0.1]} /><meshStandardMaterial color="#0a1a2a" emissive="#4affb0" emissiveIntensity={0.9} /></mesh>
        </group>
      ))}
      <mesh position={[0, 0.3, 0]}><cylinderGeometry args={[3.4, 3.8, 0.6, 32]} /><meshStandardMaterial color="#22303e" metalness={0.8} roughness={0.3} /></mesh>
      <mesh position={[0, 8.2, 0]}><cylinderGeometry args={[3.2, 3.8, 0.6, 32]} /><meshStandardMaterial color="#22303e" metalness={0.8} roughness={0.3} /></mesh>
      <mesh ref={capsule} position={[0, 4.2, 0]}><cylinderGeometry args={[3, 3, 7.6, 32, 1, true]} /><meshPhysicalMaterial color="#6affc8" transparent opacity={0.28} emissive="#2affb0" emissiveIntensity={0.3} side={THREE.DoubleSide} roughness={0.1} /></mesh>
      <primitive object={mew.group} position={[0, 0.6, 0]} scale={1.5} />
      {sci.map((s, i) => <primitive key={i} object={s.group} position={[-9 + i * 1.8 - 2, 0, 4 + (i % 2)]} rotation={[0, 0.8 - i * 0.2, 0]} />)}
      {Array.from({ length: 30 }).map((_, i) => <mesh key={i} position={[Math.sin(i * 2.1) * 2.4, (i * 0.27) % 7.4 + 0.5, Math.cos(i * 2.1) * 2.4]}><sphereGeometry args={[0.06, 6, 6]} /><meshBasicMaterial color="#aaffee" /></mesh>)}
    </>
  );
}

export function ProjectX() {
  const [text, setText] = useState<{ who: string; text: string; big?: boolean }>({ who: '', text: '' });
  const [done, setDone] = useState(false);
  return (
    <div className="absolute inset-0 bg-black text-white">
      <Canvas camera={{ fov: 50, position: [0, 3, 22] }} gl={{ antialias: true }}>
        <Lab onText={(who, t, big) => setText({ who, text: t, big })} onDone={() => setDone(true)} />
      </Canvas>
      <div className="absolute inset-x-0 top-0 h-[10vh] bg-gradient-to-b from-black to-transparent" />
      <div className="absolute inset-x-0 bottom-0 h-[14vh] bg-gradient-to-t from-black to-transparent" />
      <div className="absolute inset-x-0 bottom-[16vh] flex justify-center px-6 pointer-events-none">
        {(text.who || text.text) && (
          <div className="text-center max-w-3xl rounded-2xl bg-black/25 backdrop-blur-sm border border-white/10 px-6 py-4" style={{ animation: 'slideup .4s ease both' }}>
            {text.who && (
              <div
                className={`${text.big && !text.text ? 'text-6xl sm:text-7xl tracking-[0.35em] font-black text-fuchsia-200' : 'text-xs sm:text-sm tracking-[0.2em] text-cyan-300 font-black'}`}
                style={{ textShadow: '0 0 30px rgba(180,120,255,0.9)' }}
              >
                {text.who}
              </div>
            )}
            {text.text && (
              <div className={`${text.big ? 'text-3xl sm:text-5xl font-black tracking-[0.18em]' : 'text-lg sm:text-xl leading-relaxed'} mt-1`} style={{ textShadow: '0 2px 12px #000' }}>
                {text.text}
              </div>
            )}
          </div>
        )}
      </div>
      {!done && <div className="absolute bottom-4 right-4"><Btn small onClick={() => setDone(true)}>Skip →</Btn></div>}
      {done && (
        <div className="absolute bottom-6 inset-x-0 flex justify-center gap-3">
          <Btn tone="amber" onClick={() => { const g = useGame.getState(); g.toMenu(); }}>Return to Main Menu</Btn>
        </div>
      )}
    </div>
  );
}
