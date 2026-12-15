import { LoopRepeat, Box3, Vector3 } from 'three';
import { useEffect, useMemo, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import { disposeModel } from '../game/rt';
import { instantiate } from '../game/models';
import { PLAYABLE, GMAX_SPECIES, WILD } from '../game/data/species';

const PARTNERS = [
  { id: 'charmander', name: 'Charmander', type: 'Fire', color: '#f7a04e', detail: 'Rounded muzzle, teal eyes, articulated fingers and a curved tail with a soft flame silhouette.' },
  { id: 'torchic', name: 'Torchic', type: 'Fire', color: '#f7bd56', detail: 'A fluffy round chick with a three-feather crest, little wings, spreading toes and a quick waddling gait.' },
  { id: 'treecko', name: 'Treecko', type: 'Grass', color: '#9cce71', detail: 'A wide gecko head, golden slit eyes, toe pads and a broad two-lobed tail. Runs low with its arms swept back.' },
  { id: 'froakie', name: 'Froakie', type: 'Water', color: '#88d1ee', detail: 'Raised golden eyes, pale finger pads and a bubbly foam ruff. Uses a paired-leg hopping gait.' },
];
const ACTIONS = ['idle', 'walk', 'run', 'attack', 'cast', 'hurt', 'sleep', 'swim', 'fly'] as const;
function Model({ id, animation, paused, angle }: { id: string; animation: string; paused: boolean; angle: number }) {
  const model = useMemo(() => {
    const m = instantiate(id);
    m.group.updateMatrixWorld(true);
    const box = new Box3().setFromObject(m.group), size = box.getSize(new Vector3()), center = box.getCenter(new Vector3());
    const scale = Math.min(1 / Math.max(size.y, 0.1), 1.8 / Math.max(size.x, 0.1), 2.5 / Math.max(size.z, 0.1));
    m.group.scale.setScalar(scale); m.group.position.set(-center.x * scale, -box.min.y * scale, -center.z * scale);
    return m;
  }, [id]);
  useEffect(() => {
    model.play(animation, 0.15);
    // Gallery only: loop attacks for inspection; game combat remains one-shot.
    const action = model.actions[animation];
    if (action) { action.setLoop(LoopRepeat, Infinity); action.clampWhenFinished = false; }
  }, [model, animation]);
  useEffect(() => () => {
    disposeModel(model);
  }, [model]);
  useFrame((_, dt) => { if (!paused) model.mixer.update(Math.min(dt, 0.05)); });
  return <group rotation={[0, angle, 0]}><primitive object={model.group} dispose={null}/></group>;
}
export default function PartnerGallery() {
  const [id, setId] = useState('charmander');
  const [animation, setAnimation] = useState('idle');
  const [paused, setPaused] = useState(false), [angle, setAngle] = useState(0);
  const species = [...PLAYABLE, ...GMAX_SPECIES, ...WILD].find((p) => p.id === id)!;
  const partner = PARTNERS.find((p) => p.id === id) ?? { name: species.name, color: '#a7ddef', type: species.types.join(' / '), detail: species.desc || 'Species-specific silhouette, animated eyes and articulated movement. Preview every pose and angle below.' };
  const cls = 'rounded-xl border px-3 py-2 text-sm font-bold transition hover:bg-white/15 focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber-300';
  return <div className="space-y-4">
    <p className="text-sm text-white/70">Inspect the updated partner models without starting a game or changing your save. Drag to orbit; scroll or pinch to zoom.</p>
    <div className="flex flex-wrap gap-2" role="group" aria-label="Choose a partner">{PARTNERS.map((p) => <button key={p.id} className={`${cls} ${id === p.id ? 'border-amber-300 bg-amber-300/15 text-amber-100' : 'border-white/15 bg-white/5'}`} aria-pressed={id === p.id} onClick={() => { setId(p.id); setAngle(0); }}>{p.name}</button>)}</div>
    <label className="block text-sm text-white/80">Explore evolutions, special forms & wild Pokémon
      <select aria-label="Choose any Pokémon" value={id} onChange={(e) => { setId(e.target.value); setAngle(0); }} className="ml-2 max-w-full rounded-lg border border-white/20 bg-slate-900 p-2">
        <optgroup label="Partners & evolutions">{PLAYABLE.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</optgroup>
        <optgroup label="Gigantamax forms">{GMAX_SPECIES.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</optgroup>
        <optgroup label="Wild Pokémon">{WILD.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</optgroup>
      </select>
    </label>
    <div className="relative h-[min(42vh,360px)] min-h-[230px] overflow-hidden rounded-2xl border border-white/15 bg-[#152738]" aria-label={`${partner.name} animated 3D model`}>
      <Canvas dpr={[1, 1.25]} camera={{ position: [0, 0.95, 2.4], fov: 34 }} gl={{ antialias: true, powerPreference: 'low-power' }}>
        <color attach="background" args={['#152738']}/>
        <hemisphereLight args={['#fff8e9', '#344d60', 1.8]}/>
        <directionalLight position={[2, 4, 4]} intensity={2.1} color="#fff2d5"/>
        <directionalLight position={[-3, 2, -2]} intensity={1.6} color="#a1d8f4"/>
        <Model id={id} animation={animation} paused={paused} angle={angle}/>
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.045, 0]}><circleGeometry args={[1.25, 48]}/><meshStandardMaterial color="#273e50" roughness={1}/></mesh>
        <OrbitControls target={[0, 0.45, 0]} minDistance={1.2} maxDistance={4.5} enablePan={false} minPolarAngle={0.25} maxPolarAngle={Math.PI / 2.05}/>
      </Canvas>
      <span className="pointer-events-none absolute left-4 top-3 text-xs font-black uppercase tracking-widest" style={{ color: partner.color }}>{partner.type} · Partner model</span>
    </div>
    <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Preview animation">{ACTIONS.map((a) => <button key={a} className={`${cls} capitalize ${animation === a ? 'border-sky-300 bg-sky-300/15' : 'border-white/15'}`} aria-pressed={animation === a} onClick={() => setAnimation(a)}>{a}</button>)}<button className={`${cls} border-white/20`} onClick={() => setPaused((p) => !p)}>{paused ? 'Play animation' : 'Pause animation'}</button></div>
    <div className="flex flex-wrap gap-2" role="group" aria-label="Model angle">{[['Front', 0], ['Side', Math.PI / 2], ['Back', Math.PI]].map(([label, value]) => <button key={label} className={`${cls} border-white/15`} onClick={() => setAngle(Number(value))}>{label}</button>)}</div>
    <p className="text-sm leading-relaxed text-white/80"><b style={{ color: partner.color }}>{partner.name}</b> — {partner.detail}</p>
    <p className="text-xs text-white/50">These are stylized procedural rigs, not imported official game assets. Includes all partner evolutions, Mega / Bond and Gigantamax forms, plus the wild roster. Models are automatically framed to fit; giant gameplay scale is not applied in this viewer.</p>
  </div>;
}
