import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { useGame } from '../game/store';
import { MOVES } from '../game/data/moves';
import { TYPE_COLORS } from '../game/data/types';
import { rt } from '../game/rt';

export function useTouchDevice() {
  const [touch, setTouch] = useState(() => matchMedia('(pointer: coarse)').matches);
  useEffect(() => {
    const query = matchMedia('(pointer: coarse)'), change = () => setTouch(query.matches);
    query.addEventListener('change', change); return () => query.removeEventListener('change', change);
  }, []);
  return touch;
}

/** Touch owns only its synthetic keys; pointer capture permits simultaneous move,
 * look and attack. Cancel/blur/pause/unmount always release them. */
export default function TouchControls() {
  const touch = useTouchDevice(), panel = useGame((s) => s.panel), dialogue = useGame((s) => s.dialogue);
  const owned = useRef(new Set<string>()), stick = useRef<number | null>(null), look = useRef<{ id: number; x: number; y: number } | null>(null);
  useGame((s) => s.hud);
  const [skills, setSkills] = useState(false);
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const key = (action: string, down: boolean) => {
    const code = useGame.getState().settings.keys[action]; if (!code) return;
    if (down === owned.current.has(code)) return;
    if (down) owned.current.add(code); else owned.current.delete(code);
    window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code, bubbles: true, cancelable: true }));
  };
  useEffect(() => {
    const reset = () => {
      rt.input.tabHeld = false;
      for (const code of owned.current) { rt.input.keys.delete(code); rt.input.pressed.delete(code); }
      owned.current.clear(); stick.current = null; look.current = null; setKnob({ x: 0, y: 0 });
    };
    const hidden = () => { if (document.hidden) reset(); };
    window.addEventListener('blur', reset); document.addEventListener('visibilitychange', hidden);
    return () => { reset(); window.removeEventListener('blur', reset); document.removeEventListener('visibilitychange', hidden); };
  }, [panel, dialogue]);
  if (!touch || panel || dialogue) return null;
  const button = (label: string, action: string) => {
    const slot = /^move([1-4])$/.exec(action), id = slot ? rt.player?.mon?.moves[Number(slot[1]) - 1] : null;
    const move = id ? MOVES[id] : null, cd = id ? rt.player?.cd[id] ?? 0 : 0;
    return <button key={action} aria-label={label} className="touch-action rounded-xl border border-white/25 bg-slate-950/75 min-h-11 min-w-0 px-1 py-1 text-[10px] font-bold text-white active:bg-amber-500/70" onPointerDown={(e) => { e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); key(action, true); }} onPointerUp={() => key(action, false)} onPointerCancel={() => key(action, false)} onLostPointerCapture={() => key(action, false)} style={move ? { borderColor: TYPE_COLORS[move.type] } : undefined}>
      {move ? <><span className="block max-w-20 truncate">{move.name}</span><span className="block text-[9px] opacity-75">{cd > 0 ? `${cd.toFixed(1)}s` : move.type}</span></> : label}
    </button>;
  };
  const move = (e: PointerEvent<HTMLDivElement>) => {
    if (stick.current !== e.pointerId) return;
    const b = e.currentTarget.getBoundingClientRect(), dx = e.clientX - b.left - b.width / 2, dy = e.clientY - b.top - b.height / 2;
    const d = Math.hypot(dx, dy), k = Math.min(1, 40 / Math.max(1, d)); setKnob({ x: dx * k, y: dy * k });
    key('left', dx < -15); key('right', dx > 15); key('forward', dy < -15); key('back', dy > 15);
  };
  const stop = () => { stick.current = null; setKnob({ x: 0, y: 0 }); for (const a of ['left', 'right', 'forward', 'back']) key(a, false); };
  return <div className="pointer-events-none absolute inset-0 z-20 select-none" aria-label="Touch controls">
    <div aria-label="Drag to look" className="pointer-events-auto absolute left-[32%] right-3 top-[28%] bottom-[36%] touch-none" onPointerDown={(e) => { if (look.current) return; e.currentTarget.setPointerCapture(e.pointerId); look.current = { id: e.pointerId, x: e.clientX, y: e.clientY }; }} onPointerMove={(e) => { const p = look.current; if (!p || p.id !== e.pointerId) return; rt.input.dx += (e.clientX - p.x) * 2; rt.input.dy += (e.clientY - p.y) * 2; p.x = e.clientX; p.y = e.clientY; }} onPointerUp={() => { look.current = null; }} onPointerCancel={() => { look.current = null; }} onLostPointerCapture={() => { look.current = null; }} />
    <div className="pointer-events-auto absolute left-3 bottom-[max(1rem,env(safe-area-inset-bottom))] w-[34vw] max-w-[160px] flex flex-col items-center gap-2">
      <div className="grid w-full grid-cols-2 gap-1">{button('Sprint / Dodge', 'sprint')}{button('Dive / Descend', 'descend')}</div>
      <div role="group" aria-label="Movement joystick" className="relative h-28 w-28 touch-none rounded-full border-2 border-white/30 bg-slate-950/50" onPointerDown={(e) => { if (stick.current !== null) return; stick.current = e.pointerId; e.currentTarget.setPointerCapture(e.pointerId); move(e); }} onPointerMove={move} onPointerUp={stop} onPointerCancel={stop} onLostPointerCapture={stop}>
        <div className="absolute left-9 top-9 h-9 w-9 rounded-full border border-white/40 bg-white/40" style={{ transform: `translate(${knob.x}px,${knob.y}px)` }} />
      </div>
    </div>
    <div className="pointer-events-auto absolute right-3 bottom-[max(1rem,env(safe-area-inset-bottom))] grid w-[52vw] max-w-[260px] grid-cols-3 gap-1.5">
      {button('Move 1', 'move1')}{button('Move 2', 'move2')}{button('Move 3', 'move3')}
      {button('Ultimate', 'move4')}{button('Jump / Fly', 'jump')}{button('Interact', 'interact')}
      {button('Target', 'target')}{button('Switch', 'switch')}{button('Throw Ball', 'ball')}
    </div>
    {skills && <div aria-label="Extra touch actions" className="pointer-events-auto absolute right-3 bottom-48 grid grid-cols-3 gap-1 max-w-[65vw] rounded-xl bg-slate-950/90 p-2">
      {button('Mega / Bond', 'mega')}{button('Mega Y', 'megaY')}{button('Dynamax', 'max')}
      {button('Z-Move', 'zmove')}{button('Evolve', 'evolve')}{button('Feed Berry', 'feed')}{button('Cycle Ball', 'cycleBall')}
    </div>}
    <div className="pointer-events-auto absolute right-3 top-[max(0.5rem,env(safe-area-inset-top))] flex gap-1">
      <button aria-label="Extra actions" aria-expanded={skills} className="rounded-lg border border-white/25 bg-slate-950/80 px-2 text-xs text-white" onClick={() => setSkills((s) => !s)}>Skills</button>
      {button('Map', 'map')}{button('Team', 'team')}{button('Powers', 'powers')}
      <button aria-label="Pause game" className="rounded-lg border border-white/25 bg-slate-950/80 px-3 py-2 text-xs text-white" onClick={() => useGame.getState().setPanel('pause')}>Pause</button>
    </div>
  </div>;
}
