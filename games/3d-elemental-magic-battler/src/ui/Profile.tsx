/* Player profile, spell loadout/upgrades and settings screens. */
import { useEffect, useState } from 'react';
import { el } from '../game/fusion';
import { ACTIONS, DEFAULT_BINDINGS, input, keyLabel, type Action, type Bindings } from '../game/input';
import { ACHIEVEMENTS, ATTRIBUTES, COSMETICS, GEAR, PASSIVES, upgradeCost, xpForLevel } from '../game/progression';
import { computeStats, useStore, type Settings } from '../game/store';
import { cn } from '../utils/cn';
import { Btn, CharacterPicker, ElementPicker, Gem, Panel, Screen } from './common';

const H = ({ children }: { children: string }) => <h3 className="font-display mb-2 font-bold tracking-wider text-amber-200">{children}</h3>;

export function ProfileScreen({ back }: { back: () => void }) {
  const { profile: p, update, buyAttr } = useStore();
  const stats = computeStats(p);
  return (
    <Screen title="PLAYER PROFILE" sub={`Level ${p.level} ${p.title} · ${p.essence} ✦ Essence`} onBack={back}>
      <div className="mb-3 h-2 rounded bg-black/60"><div className="h-full rounded bg-gradient-to-r from-violet-500 to-fuchsia-400" style={{ width: `${(p.xp / xpForLevel(p.level)) * 100}%` }} /></div>
      <div className="grid gap-3 lg:grid-cols-3">
        <Panel>
          <H>{`Attributes (${p.points} points)`}</H>
          {ATTRIBUTES.map((a) => (
            <div key={a.id} className="flex items-center gap-2 border-b border-violet-300/10 py-1 text-sm">
              <span className="flex-1">{a.label}</span>
              <span className="tabular-nums text-emerald-200">{a.fmt(stats[a.id])}</span>
              <span className="w-10 text-right text-xs text-violet-400">{p.attrs[a.id] ?? 0}/{a.max}</span>
              <Btn className="!px-2 !py-0 !text-base" disabled={!p.points || (p.attrs[a.id] ?? 0) >= a.max} onClick={() => buyAttr(a.id)}>+</Btn>
            </div>
          ))}
          <p className="mt-2 text-xs text-violet-300/60">Applies to PvE only. Duels are always normalized.</p>
          {Object.keys(p.attrs).length > 0 && <Btn className="mt-2 !py-1 !text-xs" onClick={() => update((d) => { d.points += Object.values(d.attrs).reduce((s, v) => s + (v ?? 0), 0); d.attrs = {}; })}>Respec (free)</Btn>}
        </Panel>
        <Panel>
          <H>{`Passives (${p.passives.length}/2)`}</H>
          <div className="space-y-1">
            {PASSIVES.map((s) => {
              const on = p.passives.includes(s.id), locked = p.level < s.level;
              return (
                <button key={s.id} disabled={locked} onClick={() => update((d) => { d.passives = on ? d.passives.filter((x) => x !== s.id) : [...d.passives, s.id].slice(-2); })}
                  className={cn('w-full cursor-pointer rounded border p-1.5 text-left text-xs disabled:cursor-not-allowed disabled:opacity-40', on ? 'border-amber-300 bg-amber-500/10' : 'border-violet-300/15')}>
                  <b>{s.name}</b> {locked && `(Lv ${s.level})`}<div className="text-violet-200/70">{s.desc}</div>
                </button>
              );
            })}
          </div>
          <div className="mt-3"><H>Equipment</H></div>
          {(['staff', 'robe', 'charm'] as const).map((slot) => (
            <label key={slot} className="mb-1 flex items-center gap-2 text-sm">
              <span className="w-12 capitalize">{slot}</span>
              <select className="flex-1 rounded border border-violet-300/25 bg-[#130c28] p-1 text-xs" value={p.gear[slot] ?? ''} onChange={(e) => update((d) => { d.gear = { ...d.gear, [slot]: e.target.value || undefined }; })}>
                <option value="">— none —</option>
                {GEAR.filter((g) => g.slot === slot && p.ownedGear.includes(g.id)).map((g) => <option key={g.id} value={g.id}>{g.name} ({g.desc})</option>)}
              </select>
            </label>
          ))}
          <p className="text-xs text-violet-300/60">{p.ownedGear.length}/{GEAR.length} found. Earn gear from achievements.</p>
          <div className="mt-3"><H>Robe Colors</H></div>
          <div className="flex flex-wrap gap-2">
            {COSMETICS.map((c) => {
              const ok = !c.need || p.achievements.includes(c.need);
              return <button key={c.id} disabled={!ok} title={ok ? c.name : `Locked: ${ACHIEVEMENTS.find((a) => a.id === c.need)?.name}`} onClick={() => update((d) => { d.cosmetic = c.id; })}
                className={cn('h-8 w-8 cursor-pointer rounded-full border-2 disabled:cursor-not-allowed disabled:opacity-25', p.cosmetic === c.id ? 'border-white' : 'border-transparent')} style={{ background: c.color }} />;
            })}
          </div>
        </Panel>
        <Panel>
          <H>Achievements & Titles</H>
          <div className="max-h-64 space-y-1 overflow-y-auto pr-1">
            {ACHIEVEMENTS.map((a) => {
              const got = p.achievements.includes(a.id);
              return (
                <div key={a.id} className={cn('flex items-center gap-2 rounded border p-1.5 text-xs', got ? 'border-amber-300/40' : 'border-violet-300/10 opacity-55')}>
                  <span>{got ? '🏆' : '🔒'}</span>
                  <div className="flex-1"><b>{a.name}</b><div className="text-violet-200/70">{a.desc}</div></div>
                  {got && a.title && <Btn className={cn('!px-2 !py-0.5 !text-[10px]', p.title === a.title && '!border-amber-300')} onClick={() => update((d) => { d.title = a.title!; })}>{p.title === a.title ? '✓ Title' : 'Use title'}</Btn>}
                </div>
              );
            })}
          </div>
          <div className="mt-3"><H>Statistics</H></div>
          <dl className="grid grid-cols-2 gap-x-3 text-xs">
            {([['Battles', p.stats.matches], ['Victories', p.stats.wins], ['Defeats', p.stats.losses], ['Kills', p.stats.kills], ['Bosses slain', p.stats.bosses], ['Fusions cast', p.stats.fusions], ['PvE damage', p.stats.damage], ['Best wave', p.stats.bestWave], ['Best score', p.stats.bestChallenge], ['Duels', p.stats.pvpMatches], ['Dungeons', p.stats.dungeons], ['Discoveries', p.discovered.length]] as const).map(([k, v]) => (
              <div key={k} className="flex justify-between border-b border-violet-300/10"><dt className="text-violet-300">{k}</dt><dd>{v}</dd></div>
            ))}
          </dl>
        </Panel>
      </div>
    </Screen>
  );
}

export function LoadoutScreen({ back }: { back: () => void }) {
  const { profile: p, update, upgradeSpell } = useStore();
  const [a, b] = p.loadout;
  const slots = [['primary', a], ['secondary', b], ['special', a], ['ultimate', b]] as const;
  const keys = useStore((s) => s.settings.bindings[0]);
  return (
    <Screen title="SPELL LOADOUT" sub={`${p.essence} ✦ Essence — earned by winning battles and discovering fusions`} onBack={back}>
      <div className="grid gap-3 lg:grid-cols-2">
        <div><CharacterPicker player={0} /><ElementPicker label="Equipped Elements" value={p.loadout} onChange={(v) => update((d) => { d.loadout = v; })} /></div>
        <Panel>
          <H>Your Spells</H>
          {slots.map(([slot, id]) => {
            const spell = el(id)[slot], lv = p.upgrades[`${id}:${slot}`] ?? 0;
            return (
              <div key={slot} className="mb-2 flex items-center gap-3 rounded-lg border border-violet-300/15 p-2">
                <Gem id={id} />
                <div className="flex-1">
                  <div className="text-sm font-bold">{spell.name} <span className="text-xs font-normal text-violet-400">[{keyLabel(keys[slot])}] {slot}</span></div>
                  <div className="text-xs text-violet-200/70">{spell.dmg} {spell.pattern === 'shield' ? 'shield' : 'power'} · {spell.mana} mana · {spell.cd}s · {spell.pattern} {'★'.repeat(lv)}{'☆'.repeat(3 - lv)}</div>
                </div>
                <Btn className="!px-2 !py-1 !text-xs" disabled={lv >= 3 || p.essence < upgradeCost(lv)} onClick={() => upgradeSpell(id, slot)}>{lv >= 3 ? 'MAX' : `+10% (${upgradeCost(lv)}✦)`}</Btn>
              </div>
            );
          })}
          <p className="text-xs text-violet-300/60">Hold an attack key to charge it: bigger, stronger, costs more mana. Fusion combines both equipped elements; cast both attacks shortly before fusing for +25% Resonance.</p>
        </Panel>
      </div>
    </Screen>
  );
}

export function SettingsScreen({ back }: { back: () => void }) {
  const { settings, setSettings, reset } = useStore();
  const [listen, setListen] = useState<[number, Action] | null>(null);
  const [held, setHeld] = useState<string[]>([]);
  const [confirm, setConfirm] = useState(false);
  useEffect(() => {
    const t = setInterval(() => setHeld([...input.held]), 80);
    return () => clearInterval(t);
  }, []);
  useEffect(() => {
    if (!listen) return;
    return input.onPress((code) => {
      if (code !== 'Escape') {
        const b: [Bindings, Bindings] = [{ ...settings.bindings[0] }, { ...settings.bindings[1] }];
        const [p, a] = listen;
        /* swap if the key was already bound so no two actions collide */
        for (const bb of b) for (const k of Object.keys(bb) as Action[]) if (bb[k] === code) bb[k] = b[p][a];
        b[p][a] = code;
        setSettings({ bindings: b });
      }
      setListen(null);
    });
  }, [listen, settings.bindings, setSettings]);
  const slider = (label: string, key: 'volume' | 'ambience') => (
    <label className="mb-2 flex items-center gap-3 text-sm"><span className="w-32">{label}</span>
      <input type="range" min={0} max={1} step={0.05} value={settings[key]} onChange={(e) => setSettings({ [key]: Number(e.target.value) } as Partial<Settings>)} className="flex-1 accent-amber-400" />
    </label>
  );
  return (
    <Screen title="SETTINGS" onBack={back}>
      <div className="grid gap-3 lg:grid-cols-2">
        <Panel>
          <H>Graphics</H>
          <div className="mb-1 flex gap-2">{(['low', 'medium', 'high'] as const).map((q) => <Btn key={q} variant={settings.quality === q ? 'primary' : 'ghost'} className="capitalize" onClick={() => setSettings({ quality: q })}>{q}</Btn>)}</div>
          <p className="mb-3 text-xs text-violet-300/60">Low: no bloom, fewer particles. High: shadows, sharper image, more particles.</p>
          <label className="mb-1 flex items-center gap-2 text-sm"><input type="checkbox" checked={settings.shake} onChange={(e) => setSettings({ shake: e.target.checked })} /> Screen shake & strong flashes</label>
          <label className="mb-3 flex items-center gap-2 text-sm"><input type="checkbox" checked={settings.numbers} onChange={(e) => setSettings({ numbers: e.target.checked })} /> Damage numbers</label>
          <H>Audio</H>
          {slider('Master volume', 'volume')}
          {slider('Arena ambience', 'ambience')}
          <H>Save Data</H>
          <Btn variant="danger" onClick={() => { if (confirm) { reset(); setConfirm(false); } else setConfirm(true); }}>{confirm ? 'Click again to erase all progress' : 'Reset progress'}</Btn>
        </Panel>
        <Panel>
          <H>Controls</H>
          <div className="grid grid-cols-[1fr_auto_auto] items-center gap-x-3 gap-y-1 text-sm">
            <span /><b className="text-blue-300">Player 1</b><b className="text-red-300">Player 2</b>
            {ACTIONS.map((a) => (
              <div key={a.id} className="contents">
                <span>{a.label}</span>
                {[0, 1].map((i) => <Btn key={i} className={cn('w-24 !py-0.5 !text-xs', listen?.[0] === i && listen[1] === a.id && '!border-amber-300 animate-pulse')} onClick={() => setListen([i, a.id])}>{listen?.[0] === i && listen[1] === a.id ? 'press key' : keyLabel(settings.bindings[i][a.id])}</Btn>)}
              </div>
            ))}
          </div>
          <Btn className="mt-2 !text-xs" onClick={() => setSettings({ bindings: [{ ...DEFAULT_BINDINGS[0] }, { ...DEFAULT_BINDINGS[1] }] })}>Restore default keys</Btn>
          <div className="mt-3 rounded-lg bg-black/40 p-2 text-xs">
            <b>Key rollover test:</b> hold several keys. {held.length ? <span className="text-emerald-300">Detected {held.length}: {held.map(keyLabel).join(' + ')}</span> : <span className="text-violet-300/60">none held</span>}
            <p className="mt-1 text-violet-300/60">Some keyboards drop keys when many are held at once ("ghosting"). If a combination is missed, rebind that action.</p>
          </div>
        </Panel>
      </div>
    </Screen>
  );
}
