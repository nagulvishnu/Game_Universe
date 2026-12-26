import { useEffect, useState } from 'react';
import type { Settings } from '../game/core/save';
import { DEFAULT_BINDINGS, keyLabel, type Action } from '../game/core/input';
import { Window } from './Panels';
import type { Quality } from '../game/types';

export default function SettingsPanel({ settings, onChange, done }: { settings: Settings; onChange: (s: Settings) => void; done: () => void }) {
  const [binding, setBinding] = useState<Action | null>(null);
  useEffect(() => {
    if (!binding) return;
    const assign = (code: string) => {
      const next = { ...settings.bindings };
      // swap with any action already using this key
      const other = (Object.keys(next) as Action[]).find((a) => next[a] === code);
      if (other) next[other] = next[binding];
      next[binding] = code;
      onChange({ ...settings, bindings: next });
      setBinding(null);
    };
    const key = (e: KeyboardEvent) => { e.preventDefault(); e.stopPropagation(); if (e.code === 'Escape') setBinding(null); else assign(e.code); };
    const mouse = (e: MouseEvent) => { e.preventDefault(); assign(`Mouse${e.button}`); };
    window.addEventListener('keydown', key, true);
    const t = setTimeout(() => window.addEventListener('mousedown', mouse, true), 100);
    return () => { clearTimeout(t); window.removeEventListener('keydown', key, true); window.removeEventListener('mousedown', mouse, true); };
  }, [binding, settings, onChange]);

  const slider = (label: string, key: 'master' | 'music' | 'sfx' | 'shake' | 'sensitivity', max: number) => (
    <label className="flex items-center gap-3"><span className="w-36">{label}</span><input className="flex-1 accent-amber-400" type="range" min={0} max={max} step={0.05} value={settings[key]} onChange={(e) => onChange({ ...settings, [key]: Number(e.target.value) })} /><span className="w-10 text-right text-xs">{Math.round(settings[key] * 100)}%</span></label>
  );

  return (
    <Window title="Settings" onClose={done}>
      <h3 className="title-font mb-1 text-amber-200">Graphics preset</h3>
      <div className="mb-3 flex flex-wrap gap-2">
        {(['performance', 'low', 'medium', 'high'] as Quality[]).map((q) => <button key={q} className={`btn capitalize ${settings.quality === q ? '!border-amber-300 brightness-150' : 'opacity-70'}`} onClick={() => onChange({ ...settings, quality: q })}>{q}</button>)}
      </div>
      <div className="space-y-1.5">
        {slider('Master volume', 'master', 1)}
        {slider('Music', 'music', 1)}
        {slider('Sound effects', 'sfx', 1)}
        {slider('Camera shake', 'shake', 1.5)}
        {slider('Mouse sensitivity', 'sensitivity', 2.5)}
        <label className="flex gap-3"><span className="w-36">Damage numbers</span><input type="checkbox" checked={settings.damageNumbers} onChange={(e) => onChange({ ...settings, damageNumbers: e.target.checked })} /></label>
      </div>
      <h3 className="title-font mb-1 mt-4 text-amber-200">Key bindings</h3>
      <p className="mb-2 text-xs opacity-70">Note: browsers reserve Ctrl+W. Use C to dodge while moving forward, or rebind dodge.</p>
      <div className="grid grid-cols-2 gap-1 md:grid-cols-3">
        {(Object.keys(DEFAULT_BINDINGS) as Action[]).map((a) => (
          <button key={a} className="btn flex justify-between !px-2 !py-1 text-xs" onClick={(e) => { e.stopPropagation(); setBinding(a); }}>
            <span className="capitalize">{a.replace(/([0-9])/, ' $1')}</span><b className="text-amber-200">{binding === a ? 'press…' : keyLabel(settings.bindings[a])}</b>
          </button>
        ))}
      </div>
      <button className="btn mt-3" onClick={() => onChange({ ...settings, bindings: { ...DEFAULT_BINDINGS } })}>Reset bindings</button>
    </Window>
  );
}
