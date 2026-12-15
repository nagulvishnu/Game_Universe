import { useEffect, useState } from 'react';
import { useGame } from '../game/store';
import { rt } from '../game/runtime';
import { discover } from '../game/logic/experience';
import { gamepadKeys } from '../game/controls';
import { playSoundscape, soundscape } from '../game/localAmbience';
import { startAudio } from '../game/audio';

/** Uses the same input path as the keyboard, including rebinding and pause guards. */
export function ExperienceOverlay() {
  const g = useGame((s) => s.g)!;
  const ui = useGame((s) => s.ui);
  const open = useGame((s) => s.openPanel);
  const [caption, setCaption] = useState('');
  const [pad, setPad] = useState(false);
  const o = g.experience.options;
  const touch = o.touch === 'on' || o.touch === 'auto' && (navigator.maxTouchPoints > 0 || matchMedia('(pointer: coarse)').matches);
  useEffect(() => { document.documentElement.classList.toggle('rider-touch', touch); return () => document.documentElement.classList.remove('rider-touch'); }, [touch]);
  useEffect(() => {
    let ticks = 0;
    const id = setInterval(() => {
      const s = useGame.getState(), q = s.g;
      if (!q || s.ui.panel || document.hidden) return;
      const p = rt.mode === 'walk' ? rt.walk : rt.bike;
      s.act((q) => discover(q, p.x, p.z));
      setCaption(soundscape(q, p.x, p.z).caption);
      if (++ticks % 6 === 0) playSoundscape(q, p.x, p.z);
    }, 1000);
    return () => clearInterval(id);
  }, []);
  useEffect(() => {
    document.documentElement.style.setProperty('--rider-text-scale', String(o.textScale));
    document.documentElement.classList.toggle('rider-contrast', o.highContrast);
    document.documentElement.classList.toggle('rider-reduced-motion', o.reducedMotion);
    return () => { document.documentElement.style.removeProperty('--rider-text-scale'); document.documentElement.classList.remove('rider-contrast', 'rider-reduced-motion'); };
  }, [o.textScale, o.highContrast, o.reducedMotion]);
  useEffect(() => {
    let held = new Set<string>(), frame = 0, connected = false;
    const emit = (key: string, down: boolean) => {
      const code = useGame.getState().g?.experience.options.bindings[key] ?? key;
      window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code, bubbles: true }));
    };
    const release = () => { held.forEach((key) => emit(key, false)); held.clear(); };
    const loop = () => {
      const s = useGame.getState();
      const pads = navigator.getGamepads?.() ?? [];
      const p = Array.from(pads).find((p) => p?.connected);
      if (!!p !== connected) { connected = !!p; setPad(connected); }
      const keys = new Set(p && !document.hidden && s.ui.screen === 'game' ? gamepadKeys(p).filter((k) => !s.ui.panel || k === 'Escape') : []);
      held.forEach((key) => { if (!keys.has(key)) emit(key, false); });
      keys.forEach((key) => { if (!held.has(key)) emit(key, true); });
      held = keys; frame = requestAnimationFrame(loop);
    };
    frame = requestAnimationFrame(loop); window.addEventListener('blur', release);
    return () => { cancelAnimationFrame(frame); release(); window.removeEventListener('blur', release); };
  }, []);
  const pulse = (code: string) => {
    startAudio();
    const physical = o.bindings[code] ?? code;
    window.dispatchEvent(new KeyboardEvent('keydown', { code: physical, bubbles: true }));
    window.dispatchEvent(new KeyboardEvent('keyup', { code: physical, bubbles: true }));
  };
  return <>
    <div className="journey-launch absolute right-3 top-24 z-20 flex gap-2"><button className="rounded-lg border border-amber-300/50 bg-slate-950/90 px-3 py-2 text-sm font-bold text-amber-200" onClick={() => open('journey')}>✦ Journey</button><button aria-label="Pause and settings" className="rounded-lg bg-slate-950/90 px-3 text-white" onClick={() => open('pause')}>Ⅱ</button></div>
    {!ui.panel && o.captions && caption && <div className="soundscape-caption pointer-events-none absolute left-1/2 top-24 z-10 max-w-[45vw] -translate-x-1/2 rounded bg-slate-950/80 px-2 py-1 text-center text-xs text-slate-200">♪ {caption}{pad ? ' · Controller connected' : ''}</div>}
    {touch && !ui.panel && !ui.phone && <div className="touch-driving pointer-events-none absolute inset-x-0 bottom-20 z-30 flex items-end justify-between px-3" aria-label="Touch driving controls">
      <div className="grid grid-cols-3 gap-2"><span/>{hold('KeyW', '↑', 'Accelerate or walk forward')}<span/>{hold('KeyA', '←', 'Steer left')}{hold('KeyS', '↓', 'Brake or reverse')}{hold('KeyD', '→', 'Steer right')}</div>
      <div className="flex max-w-[52vw] flex-wrap justify-end gap-2">{[['KeyE', 'Interact'], ['KeyH', 'Horn'], ['Space', 'Boost'], ['KeyY', 'Accept'], ['KeyN', 'Decline'], ['KeyC', 'Camera'], ['KeyF', 'Phone'], ['KeyM', 'Map']].map(([code, label]) => code === 'KeyH' ? hold(code, label, label) : <button key={code} className="pointer-events-auto min-h-12 rounded-xl border border-white/30 bg-slate-950/90 px-3 text-sm font-bold text-white" onClick={() => pulse(code)}>{label}</button>)}</div>
    </div>}
  </>;
  function hold(code: string, label: string, aria: string) {
    const send = (down: boolean) => { startAudio(); const physical = useGame.getState().g?.experience.options.bindings[code] ?? code; window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code: physical, bubbles: true })); };
    return <button key={code} aria-label={aria} className="pointer-events-auto h-14 min-w-14 touch-none select-none rounded-xl border border-white/40 bg-slate-950/90 px-3 text-xl font-bold text-white" onPointerDown={(e) => { e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); send(true); }} onPointerUp={(e) => { send(false); e.currentTarget.releasePointerCapture(e.pointerId); }} onPointerCancel={() => send(false)} onLostPointerCapture={() => send(false)} onContextMenu={(e) => e.preventDefault()}>{label}</button>;
  }
}
