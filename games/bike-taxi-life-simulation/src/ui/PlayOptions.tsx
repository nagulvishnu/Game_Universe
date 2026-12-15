import { useState } from 'react';
import { useGame } from '../game/store';
import { CONTROL_ACTIONS, bindKey } from '../game/controls';
import { Btn } from './common';
export function PlayOptions() {
  const g = useGame((s) => s.g)!;
  const act = useGame((s) => s.act), toast = useGame((s) => s.toast);
  const o = g.experience.options;
  const [binding, setBinding] = useState<string | null>(null);
  return <fieldset className="space-y-3 rounded-xl border border-slate-600 p-3"><legend className="px-2 font-bold">Access, sound & controls</legend>
    {(['reducedMotion', 'highContrast', 'captions', 'voice'] as const).map((key) => <label key={key} className="flex gap-2 text-sm"><input type="checkbox" checked={o[key]} onChange={(e) => act((s) => { s.experience.options[key] = e.target.checked; })}/>{{ reducedMotion: 'Reduced motion (no impact shake, dynamic FOV or action transitions)', highContrast: 'High-contrast panels & focus outlines', captions: 'Soundscape captions', voice: 'Read contact replies aloud (device speech, if available)' }[key]}</label>)}
    <label className="block text-sm">Text size {Math.round(o.textScale * 100)}%<input className="w-full" aria-label="Text size" type="range" min={1} max={1.4} step={0.1} value={o.textScale} onChange={(e) => act((s) => { s.experience.options.textScale = Number(e.target.value); })}/></label>
    <label className="block text-sm">Neighborhood ambience {Math.round(o.ambience * 100)}%<input className="w-full" aria-label="Neighborhood ambience" type="range" min={0} max={1} step={0.05} value={o.ambience} onChange={(e) => act((s) => { s.experience.options.ambience = Number(e.target.value); })}/></label>
    <label className="block text-sm">Touch controls <select className="ml-2 rounded bg-slate-700 p-2" value={o.touch} onChange={(e) => act((s) => { s.experience.options.touch = e.target.value as typeof o.touch; })}>{['auto', 'on', 'off'].map((v) => <option key={v}>{v}</option>)}</select></label>
    <details><summary className="cursor-pointer font-semibold">Rebind keyboard</summary><p className="my-2 text-xs text-slate-300">Select a field, then press a new key. Arrow keys stay available for movement. Escape, F and M are reserved. Changes autosave.</p><div className="grid gap-2 sm:grid-cols-2">{CONTROL_ACTIONS.map(([key, label]) => <label className="flex items-center justify-between gap-2 text-xs" key={key}>{label}<input aria-label={`Rebind ${label}`} className="w-24 rounded bg-slate-700 p-2 text-center" readOnly value={binding === key ? 'Press key…' : (o.bindings[key] ?? key).replace('Key', '')} onFocus={() => setBinding(key)} onBlur={() => setBinding(null)} onKeyDown={(e) => { if (e.code === 'Tab') return; e.preventDefault(); e.stopPropagation(); if (e.code === 'Escape') { setBinding(null); e.currentTarget.blur(); return; } const error = bindKey(o.bindings, key, e.code); if (error) toast(error); else { act((s) => { s.experience.options.bindings[key] = e.code; }); setBinding(null); e.currentTarget.blur(); } }}/></label>)}</div><div className="mt-2"><Btn small onClick={() => act((s) => { s.experience.options.bindings = {}; })}>Reset keyboard</Btn></div></details>
    <p className="text-xs text-slate-300">Standard gamepad: left stick/D-pad steer & move; RT accelerate; LT brake; A interact; B boost; X horn; Y camera; LB/RB accept/decline; Back map; Start pause. Connect a controller and press a button. Nonstandard mappings may differ.</p>
  </fieldset>;
}
