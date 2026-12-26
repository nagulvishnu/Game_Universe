/* Main menu, PvE mode selection and local duel setup. */
import { useState } from 'react';
import { BOSSES } from '../game/engine/ai';
import { TRIALS, type Mode, type SessionConfig } from '../game/engine/session';
import { el, FUSION_COUNT } from '../game/fusion';
import { keyLabel } from '../game/input';
import { xpForLevel } from '../game/progression';
import { THEMES } from '../game/render/themes';
import { useStore } from '../game/store';
import { cn } from '../utils/cn';
import { Btn, CharacterPicker, ElementPicker, Gem, Panel, Screen } from './common';

export type ScreenId = 'menu' | 'pve' | 'pvp' | 'codex' | 'profile' | 'loadout' | 'settings' | 'game';

export function MainMenu({ go }: { go: (s: ScreenId) => void }) {
  const p = useStore((s) => s.profile);
  const b = useStore((s) => s.settings.bindings);
  const items: [ScreenId, string, string][] = [
    ['pve', 'Play PvE', 'Survival, bosses, trials & dungeons'],
    ['pvp', 'Local PvP', 'Two mages, one keyboard'],
    ['codex', 'Elemental Codex', `${p.discovered.length} / ${FUSION_COUNT} fusions discovered`],
    ['profile', 'Player Profile', p.points ? `${p.points} attribute points to spend!` : 'Stats, gear & achievements'],
    ['loadout', 'Spell Loadout', `${el(p.loadout[0]).name} + ${el(p.loadout[1]).name}`],
    ['settings', 'Settings', 'Graphics, audio & controls'],
  ];
  const k = (i: number) => (['up', 'left', 'down', 'right'] as const).map((a) => keyLabel(b[i][a])).join(' ');
  return (
    <div className="absolute inset-0 overflow-y-auto bg-gradient-to-r from-black/85 via-black/45 to-transparent">
      <div className="flex min-h-full max-w-md flex-col justify-center gap-2 px-6 py-6">
        <div className="mb-2">
          <p className="font-display text-xs tracking-[0.5em] text-violet-300">SIXTEEN ELEMENTS · INFINITE FURY</p>
          <h1 className="title-glow font-display text-5xl leading-none font-black sm:text-6xl">ELEMENTAL<br />CHAOS</h1>
        </div>
        {items.map(([id, name, desc], i) => (
          <Btn key={id} variant={i === 0 ? 'primary' : 'ghost'} className="!px-5 !py-2.5 text-left" onClick={() => go(id)}>
            <span className="block text-base font-bold">{name}</span>
            <span className={cn('block font-sans text-xs tracking-normal', i === 0 ? 'text-stone-900/80' : 'text-violet-200/70')}>{desc}</span>
          </Btn>
        ))}
        <div className="mt-2 text-xs text-violet-200/70">
          <div className="mb-1">Lv {p.level} {p.title} · {p.xp}/{xpForLevel(p.level)} XP · {p.essence} ✦ Essence</div>
          <div>P1: {k(0)} move · {keyLabel(b[0].primary)}/{keyLabel(b[0].secondary)} attack · {keyLabel(b[0].fusion)} fuse · {keyLabel(b[0].special)} special · {keyLabel(b[0].dodge)} dodge · {keyLabel(b[0].ultimate)} ultimate</div>
        </div>
      </div>
    </div>
  );
}

function ArenaPicker({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
      {THEMES.map((t) => (
        <button key={t.id} onClick={() => onChange(t.id)} className={cn('font-display h-16 cursor-pointer rounded-lg border-2 text-xs font-bold tracking-wide transition hover:brightness-125', value === t.id ? 'border-amber-300' : 'border-white/10')}
          style={{ background: `radial-gradient(ellipse at 50% 110%, ${t.accent}aa, ${t.skyBottom} 45%, ${t.skyTop})`, textShadow: '0 1px 4px #000' }}>
          {t.name}
        </button>
      ))}
    </div>
  );
}

const MODES: { id: Mode; name: string; icon: string; desc: string }[] = [
  { id: 'survival', name: 'Survival', icon: '🌊', desc: 'Endless, escalating waves. A boss every 10th wave.' },
  { id: 'boss', name: 'Boss Challenge', icon: '👑', desc: 'Four elemental sovereigns with three phases each.' },
  { id: 'trial', name: 'Elemental Trials', icon: '📜', desc: 'Master reactions through special objectives.' },
  { id: 'dungeon', name: 'Dungeon Rooms', icon: '🚪', desc: 'Five linked chambers. Pick a boon between each.' },
  { id: 'challenge', name: 'Challenge Arena', icon: '⏱️', desc: '90 seconds. Chase the gold medal.' },
  { id: 'practice', name: 'Practice Grounds', icon: '🎯', desc: 'Dummies, infinite mana, swap elements live.' },
];

export function PvEMenu({ back, start }: { back: () => void; start: (c: SessionConfig) => void }) {
  const { profile, update } = useStore();
  const [mode, setMode] = useState<Mode>('survival');
  const [arena, setArena] = useState('arcane');
  const [boss, setBoss] = useState('ignar');
  const [trial, setTrial] = useState('thaw');
  const begin = () => {
    const t = TRIALS.find((x) => x.id === trial)!;
    const th = mode === 'boss' ? BOSSES.find((b) => b.id === boss)!.theme : mode === 'trial' ? t.theme : mode === 'dungeon' ? 'nature' : arena;
    start({ mode, theme: th, p1: profile.loadout, bossId: boss, trialId: mode === 'trial' ? trial : undefined });
  };
  return (
    <Screen title="PLAY PvE" sub="Choose your challenge" onBack={back} right={<Btn variant="primary" className="!px-8 !py-3 !text-base" onClick={begin}>Enter Battle ⚔</Btn>}>
      <div className="grid gap-3 sm:grid-cols-3">
        {MODES.map((m) => (
          <button key={m.id} onClick={() => setMode(m.id)} className={cn('cursor-pointer rounded-xl border p-3 text-left transition hover:bg-violet-700/30', mode === m.id ? 'border-amber-300 bg-amber-500/10' : 'border-violet-300/20 bg-[#0d0920]/80')}>
            <div className="text-2xl">{m.icon}</div>
            <div className="font-display font-bold text-amber-100">{m.name}</div>
            <div className="text-xs text-violet-200/70">{m.desc}</div>
          </button>
        ))}
      </div>
      <div className="mt-3 grid gap-3 lg:grid-cols-2">
        {mode !== 'trial' ? <ElementPicker label="Your Loadout" value={profile.loadout} onChange={(v) => update((p) => { p.loadout = v; })} />
          : <Panel><h3 className="font-display mb-2 font-bold text-amber-200">Trial Loadout (fixed)</h3><div className="flex items-center gap-3">{TRIALS.find((t) => t.id === trial)!.loadout.map((id) => <span key={id} className="flex items-center gap-2"><Gem id={id} />{el(id).name}</span>)}</div></Panel>}
        <Panel>
          {mode === 'boss' && (
            <div className="grid gap-2">
              {BOSSES.map((b) => (
                <button key={b.id} onClick={() => setBoss(b.id)} className={cn('flex cursor-pointer items-center gap-3 rounded-lg border p-2 text-left', boss === b.id ? 'border-amber-300 bg-amber-500/10' : 'border-violet-300/15')}>
                  <Gem id={b.element} size={40} />
                  <div><div className="font-display font-bold">{b.name}, {b.title}</div><div className="text-xs text-violet-200/70">{b.desc}</div></div>
                </button>
              ))}
            </div>
          )}
          {mode === 'trial' && (
            <div className="grid gap-2">
              {TRIALS.map((t) => (
                <button key={t.id} onClick={() => setTrial(t.id)} className={cn('cursor-pointer rounded-lg border p-2 text-left', trial === t.id ? 'border-amber-300 bg-amber-500/10' : 'border-violet-300/15')}>
                  <div className="font-display text-sm font-bold">{profile.trials.includes(t.id) ? '✅ ' : ''}{t.name}</div>
                  <div className="text-xs text-violet-200/70">{t.desc}</div>
                </button>
              ))}
            </div>
          )}
          {(mode === 'survival' || mode === 'challenge' || mode === 'practice') && (
            <>
              <h3 className="font-display mb-2 font-bold text-amber-200">Arena</h3>
              <ArenaPicker value={arena} onChange={setArena} />
              <p className="mt-3 text-xs text-violet-200/70">Best wave: {profile.stats.bestWave} · Best challenge score: {profile.stats.bestChallenge}</p>
            </>
          )}
          {mode === 'dungeon' && <p className="text-sm text-violet-200/80">Verdant Hall → Frozen Gallery → Storm Spire → Shadow Vault → Sovereign's Lair.<br /><br />Health carries over between chambers. Choose a boon after each victory. Clearing the dungeon grants 300 XP and 150 Essence.</p>}
        </Panel>
      </div>
    </Screen>
  );
}

export function PvPMenu({ back, start }: { back: () => void; start: (c: SessionConfig) => void }) {
  const { profile, update, settings } = useStore();
  const [arena, setArena] = useState('storm');
  const [bestOf, setBestOf] = useState(3);
  const controls = (i: number) => {
    const b = settings.bindings[i];
    return `${(['up', 'left', 'down', 'right'] as const).map((a) => keyLabel(b[a])).join(' ')} · Attack ${keyLabel(b.primary)}/${keyLabel(b.secondary)} · Fuse ${keyLabel(b.fusion)} · Special ${keyLabel(b.special)} · Dodge ${keyLabel(b.dodge)} · Ult ${keyLabel(b.ultimate)}`;
  };
  return (
    <Screen title="LOCAL DUEL" sub="Both mages use identical competitive stats — no progression bonuses." onBack={back}
      right={<Btn variant="primary" className="!px-8 !py-3 !text-base" onClick={() => start({ mode: 'pvp', theme: arena, p1: profile.loadout, p2: profile.p2Loadout, bestOf })}>Start Duel ⚔</Btn>}>
      <div className="grid gap-3 lg:grid-cols-2">
        <div><CharacterPicker player={0} /><ElementPicker label="PLAYER 1" accent="#6aa8ff" value={profile.loadout} onChange={(v) => update((p) => { p.loadout = v; })} /><p className="mt-1 text-xs text-blue-200/80">{controls(0)}</p></div>
        <div><CharacterPicker player={1} /><ElementPicker label="PLAYER 2" accent="#ff6a7a" value={profile.p2Loadout} onChange={(v) => update((p) => { p.p2Loadout = v; })} /><p className="mt-1 text-xs text-red-200/80">{controls(1)}</p></div>
      </div>
      <Panel className="mt-3">
        <div className="mb-3 flex items-center gap-2">
          <span className="font-display font-bold text-amber-200">Match format:</span>
          {[1, 3, 5].map((n) => <Btn key={n} variant={bestOf === n ? 'primary' : 'ghost'} onClick={() => setBestOf(n)}>Best of {n}</Btn>)}
        </div>
        <ArenaPicker value={arena} onChange={setArena} />
      </Panel>
    </Screen>
  );
}
