import { useState } from 'react';
import type { Settings } from '../game/game';
import { loadEscapeStats, type Difficulty } from '../game/storage';
import { cn } from '../utils/cn';
import { Preview3D } from './Preview3D';

interface Props {
  settings: Settings;
  difficulty: Difficulty;
  onDifficultyChange: (d: Difficulty) => void;
  onChange: (s: Settings) => void;
  onPlay: (d: Difficulty) => void;
}

export function Slider({
  label,
  value,
  min,
  max,
  step,
  onChange,
  fmt,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (v: number) => void;
  fmt: (v: number) => string;
}) {
  return (
    <label className="block">
      <div className="mb-1.5 flex justify-between text-[11px] uppercase tracking-[0.2em] text-stone-400">
        <span>{label}</span>
        <span className="text-stone-300">{fmt(value)}</span>
      </div>
      <input
        type="range"
        className="w-full"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(parseFloat(e.target.value))}
      />
    </label>
  );
}

export const KEYS: [string, string][] = [
  ['W A S D', 'Move'],
  ['Mouse', 'Look around'],
  ['Shift', 'Run (drains stamina)'],
  ['C / Ctrl', 'Crouch (silent)'],
  ['E / R-Click', 'Interact / hide'],
  ['F', 'Toggle tactical torch'],
  ['1 – 4 / Wheel', 'Equip Torch / Bottle / Crossbow / Hammer'],
  ['Click / Q', 'Use equipped tool / fire dart'],
  ['Esc / P', 'Pause'],
];

const DIFFICULTIES: { id: Difficulty; name: string; sub: string; badge: string }[] = [
  { id: 'ghost', name: 'Ghost', sub: 'Explore undisturbed · Solve locks', badge: 'Practice' },
  { id: 'normal', name: 'Stalker', sub: 'Classic 5 nights · Keen hearing', badge: 'Standard' },
  { id: 'nightmare', name: 'Nightmare', sub: '3 nights · Fast & relentless', badge: 'Extreme' },
];

function fmtBest(sec: number | null): string {
  if (sec === null) return '--:--';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export function Menu({ settings, difficulty, onDifficultyChange, onChange, onPlay }: Props) {
  const [rightTab, setRightTab] = useState<'arsenal' | 'settings'>('arsenal');
  const stats = loadEscapeStats();

  return (
    <div className="absolute inset-0 flex items-center justify-center overflow-y-auto bg-[radial-gradient(ellipse_at_center,rgba(12,4,4,0.6)_0%,rgba(0,0,0,0.95)_78%)]">
      <div className="film-grain" style={{ opacity: 0.12 }} />
      <div className="relative mx-auto grid w-full max-w-6xl gap-8 px-6 py-6 md:grid-cols-[1.15fr_1fr] md:px-10 md:py-8">
        {/* Left Column: Title, Mode Selector, Escape Dossier & CTA */}
        <div className="flex flex-col justify-center">
          <div className="anim-fadein mb-2 flex items-center gap-3 text-[11px] uppercase tracking-[0.45em] text-stone-400">
            <span className="inline-block h-1.5 w-1.5 rounded-full bg-red-600 shadow-[0_0_8px_#dc2626]" />
            <span>3D First-Person Survival Horror</span>
          </div>
          <h1 className="font-horror blood-text anim-flicker text-6xl leading-[0.92] md:text-8xl">
            Granny&apos;s
            <br />
            House
          </h1>
          <p className="anim-rise mt-4 max-w-lg text-[14px] leading-6 text-stone-300/90" style={{ animationDelay: '0.2s' }}>
            Locked inside a two-story Victorian manor on a stormy night. A nailed plank, padlock, and deadbolt seal the front door — and
            <span className="font-semibold text-red-400"> she hears every creak, bottle, and footstep</span>.
          </p>

          {/* Difficulty Selector */}
          <div className="anim-rise mt-5" style={{ animationDelay: '0.3s' }}>
            <div className="mb-2 text-[10px] font-semibold uppercase tracking-[0.3em] text-red-400">Select Nightmare Intensity</div>
            <div className="grid grid-cols-3 gap-2.5">
              {DIFFICULTIES.map((d) => {
                const active = difficulty === d.id;
                return (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => onDifficultyChange(d.id)}
                    className={cn(
                      'rounded-md border p-2.5 text-left transition-all',
                      active
                        ? 'border-red-600/85 bg-red-950/60 shadow-[0_0_20px_rgba(185,28,28,0.3)]'
                        : 'border-white/10 bg-black/50 hover:border-white/25',
                    )}
                  >
                    <div className="flex items-center justify-between">
                      <span className={cn('text-xs font-bold uppercase tracking-wider', active ? 'text-red-100' : 'text-stone-200')}>
                        {d.name}
                      </span>
                      <span className="rounded bg-white/5 px-1.5 py-0.5 text-[9px] uppercase tracking-wider text-stone-400">{d.badge}</span>
                    </div>
                    <div className="mt-1 text-[11px] leading-snug text-stone-400">{d.sub}</div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Persistent Escape Dossier */}
          <div
            className="anim-rise mt-4 grid grid-cols-4 gap-2 rounded-md border border-white/10 bg-black/50 px-3.5 py-2.5 backdrop-blur-sm"
            style={{ animationDelay: '0.4s' }}
          >
            <div>
              <div className="text-[9px] uppercase tracking-[0.22em] text-stone-500">Escapes</div>
              <div className="font-horror text-xl text-stone-100">{stats.escapes}</div>
            </div>
            <div>
              <div className="text-[9px] uppercase tracking-[0.22em] text-stone-500">Fastest</div>
              <div className="font-horror text-xl text-amber-200">{fmtBest(stats.bestTimeSec)}</div>
            </div>
            <div>
              <div className="text-[9px] uppercase tracking-[0.22em] text-stone-500">Best Night</div>
              <div className="font-horror text-xl text-stone-200">{stats.bestDays !== null ? `Day ${stats.bestDays}` : '--'}</div>
            </div>
            <div>
              <div className="text-[9px] uppercase tracking-[0.22em] text-stone-500">Nightmare</div>
              <div className={cn('font-horror text-xl', stats.nightmareCleared ? 'text-red-400' : 'text-stone-600')}>
                {stats.nightmareCleared ? 'CLEARED' : 'LOCKED'}
              </div>
            </div>
          </div>

          <div className="mt-6 flex flex-wrap items-center gap-5">
            <button
              type="button"
              onClick={() => onPlay(difficulty)}
              className="group relative cursor-pointer rounded-sm border border-red-700/80 bg-red-950/70 px-10 py-3.5 text-lg uppercase tracking-[0.35em] text-red-100 shadow-[0_0_32px_rgba(160,0,0,0.4)] transition-all hover:bg-red-800/75 hover:shadow-[0_0_46px_rgba(220,0,0,0.65)]"
            >
              <span className="font-horror text-2xl tracking-[0.24em]">Enter House</span>
            </button>
            <span className="text-xs uppercase tracking-[0.22em] text-stone-400">🎧 Spatial 3D Audio · Wear Headphones</span>
          </div>
        </div>

        {/* Right Column: Tabbed 3D Evidence Showcase + Controls & Settings */}
        <div
          className="anim-rise flex flex-col rounded-lg border border-white/10 bg-black/60 p-5 backdrop-blur-md"
          style={{ animationDelay: '0.35s' }}
        >
          <div className="mb-4 flex gap-2 border-b border-white/10 pb-3">
            <button
              type="button"
              onClick={() => setRightTab('arsenal')}
              className={cn(
                'flex-1 rounded border px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.22em] transition-colors',
                rightTab === 'arsenal'
                  ? 'border-red-600/70 bg-red-950/55 text-red-100'
                  : 'border-white/10 text-stone-400 hover:border-white/25 hover:text-stone-200',
              )}
            >
              3D Arsenal &amp; Stalker
            </button>
            <button
              type="button"
              onClick={() => setRightTab('settings')}
              className={cn(
                'flex-1 rounded border px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.22em] transition-colors',
                rightTab === 'settings'
                  ? 'border-red-600/70 bg-red-950/55 text-red-100'
                  : 'border-white/10 text-stone-400 hover:border-white/25 hover:text-stone-200',
              )}
            >
              Controls &amp; Settings
            </button>
          </div>

          {rightTab === 'arsenal' ? (
            <div className="space-y-3.5">
              <Preview3D />
              <div className="rounded-md border border-white/10 bg-black/45 p-3 text-xs leading-relaxed text-stone-400">
                <div className="mb-1 text-[10px] font-semibold uppercase tracking-[0.25em] text-amber-200/90">Escape Protocol</div>
                Pry the <b className="text-stone-200">Front Door Plank</b> with the <b className="text-stone-200">Claw Hammer [4]</b>, unlock the
                Study &amp; Master Bedroom for the <b className="text-stone-200">Padlock</b> &amp; <b className="text-stone-200">Door Keys</b>, and use
                <b className="text-stone-200"> Tranquilizer Darts [3]</b> or <b className="text-stone-200">Bottles [2]</b> to survive.
              </div>
            </div>
          ) : (
            <div className="space-y-5">
              <div>
                <div className="mb-2.5 text-[11px] uppercase tracking-[0.3em] text-red-500">Controls</div>
                <div className="grid grid-cols-[118px_1fr] gap-y-1.5 text-xs">
                  {KEYS.map(([k, v]) => (
                    <div key={k} className="contents">
                      <span className="font-semibold text-amber-200/90">{k}</span>
                      <span className="text-stone-400">{v}</span>
                    </div>
                  ))}
                </div>
              </div>
              <div className="space-y-3.5 border-t border-white/10 pt-4">
                <div className="text-[11px] uppercase tracking-[0.3em] text-red-500">Settings</div>
                <Slider
                  label="Volume"
                  value={settings.volume}
                  min={0}
                  max={1}
                  step={0.05}
                  onChange={(v) => onChange({ ...settings, volume: v })}
                  fmt={(v) => `${Math.round(v * 100)}%`}
                />
                <Slider
                  label="Brightness"
                  value={settings.brightness}
                  min={0.5}
                  max={2.2}
                  step={0.05}
                  onChange={(v) => onChange({ ...settings, brightness: v })}
                  fmt={(v) => `${Math.round(v * 100)}%`}
                />
                <Slider
                  label="Mouse sensitivity"
                  value={settings.sensitivity}
                  min={0.3}
                  max={2.5}
                  step={0.05}
                  onChange={(v) => onChange({ ...settings, sensitivity: v })}
                  fmt={(v) => v.toFixed(2)}
                />
                <div>
                  <div className="mb-1.5 text-[11px] uppercase tracking-[0.2em] text-stone-400">Graphics</div>
                  <div className="flex gap-2">
                    {(['high', 'low'] as const).map((q) => (
                      <button
                        key={q}
                        type="button"
                        onClick={() => onChange({ ...settings, quality: q })}
                        className={cn(
                          'flex-1 rounded border px-3 py-1.5 text-xs uppercase tracking-widest transition-colors',
                          settings.quality === q
                            ? 'border-red-600/70 bg-red-900/40 text-red-100'
                            : 'border-white/10 text-stone-400 hover:border-white/30',
                        )}
                      >
                        {q}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
