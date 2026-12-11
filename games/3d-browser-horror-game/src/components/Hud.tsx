import type { HudState } from '../game/game';
import type { ActiveTool } from '../game/props';
import { cn } from '../utils/cn';
import {
  BottleIcon,
  CrossbowIcon,
  EarIcon,
  HammerIcon,
  HeartPulseIcon,
  KeyIcon,
  PadlockIcon,
  PlankIcon,
  SkullIcon,
  TorchIcon,
} from './Icons';

export interface Msg {
  id: number;
  text: string;
  tone: 'info' | 'warn' | 'good' | 'bad';
}

interface Props {
  hud: HudState;
  messages: Msg[];
  note: { title: string; text: string } | null;
  showControls: boolean;
  onSelectTool?: (tool: ActiveTool) => void;
}

function KeySlot({ owned, label, sub, children, tint }: { owned: boolean; label: string; sub?: string; children: React.ReactNode; tint: string }) {
  return (
    <div className={cn('flex w-[58px] flex-col items-center transition-opacity duration-300', owned ? 'opacity-100' : 'opacity-30')}>
      <div
        className="flex h-10 w-10 items-center justify-center rounded-md border bg-black/55 backdrop-blur-sm transition-all duration-300"
        style={{
          borderColor: owned ? tint : 'rgba(255,255,255,0.12)',
          boxShadow: owned ? `0 0 12px ${tint}55, inset 0 0 8px ${tint}22` : 'none',
        }}
      >
        {children}
      </div>
      <span className="mt-1 text-center text-[8.5px] font-semibold uppercase leading-tight tracking-wider text-stone-300/85">{label}</span>
      {sub && <span className="text-center text-[8px] uppercase tracking-wider text-emerald-400/90">{sub}</span>}
    </div>
  );
}

function ToolButton({
  hotkey,
  owned,
  active,
  label,
  badge,
  tint,
  onClick,
  children,
}: {
  hotkey: string;
  owned: boolean;
  active: boolean;
  label: string;
  badge?: string;
  tint: string;
  onClick?: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      disabled={!owned}
      onClick={onClick}
      className={cn(
        'pointer-events-auto relative flex w-[64px] flex-col items-center transition-all duration-200',
        owned ? 'cursor-pointer opacity-100' : 'cursor-default opacity-30',
      )}
    >
      <div
        className={cn(
          'relative flex h-11 w-11 items-center justify-center rounded-md border bg-black/60 backdrop-blur-sm transition-all',
          active && owned && 'scale-105 ring-1 ring-amber-300/80',
        )}
        style={{
          borderColor: active && owned ? '#fbbf24' : owned ? tint : 'rgba(255,255,255,0.12)',
          boxShadow: active && owned ? '0 0 16px rgba(251,191,36,0.45)' : owned ? `0 0 10px ${tint}40` : 'none',
        }}
      >
        <span className="absolute left-1 top-0.5 text-[8px] font-bold text-stone-400">{hotkey}</span>
        {children}
        {badge && (
          <span className="absolute -bottom-1 -right-1.5 rounded-full border border-black/50 bg-stone-800 px-1.5 text-[9px] font-bold text-amber-200">
            {badge}
          </span>
        )}
      </div>
      <span className={cn('mt-1 text-center text-[8.5px] font-semibold uppercase tracking-wider', active && owned ? 'text-amber-200' : 'text-stone-300/85')}>
        {label}
      </span>
    </button>
  );
}

const fmtClock = (s: number) => {
  const m = Math.floor(s / 60);
  const r = Math.floor(s % 60);
  return `${m}:${r.toString().padStart(2, '0')}`;
};

export function Hud({ hud, messages, note, showControls, onSelectTool }: Props) {
  const danger = Math.min(1, hud.fear * 0.7 + hud.damage * 0.6);
  const noiseBars = 6;
  const lit = Math.round(hud.noise * noiseBars);
  const noiseLabel = hud.noise < 0.12 ? 'Silent' : hud.noise < 0.4 ? 'Quiet' : hud.noise < 0.7 ? 'Noisy' : 'LOUD';
  const bpm = Math.round(66 + hud.fear * 98 + (hud.exhausted ? 22 : 0));

  return (
    <div className="horror-hud pointer-events-none absolute inset-0 overflow-hidden">
      {/* Fear vignette */}
      <div
        className="absolute inset-0"
        style={{ background: `radial-gradient(ellipse at center, rgba(0,0,0,0) 42%, rgba(110,0,0,${(danger * 0.75).toFixed(3)}) 100%)` }}
      />
      {hud.damage > 0.02 && <div className="absolute inset-0 bg-red-900" style={{ opacity: Math.min(0.55, hud.damage * 0.5) }} />}
      <div className="film-grain" />

      {/* Crosshair (precision reticle when Crossbow equipped) */}
      {!hud.hidden && (
        <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2">
          {hud.activeTool === 'crossbow' ? (
            <div className="relative flex h-5 w-5 items-center justify-center">
              <div className={cn('h-3.5 w-3.5 rounded-full border', hud.darts > 0 ? 'border-amber-300/85' : 'border-stone-500/60')} />
              <div className="absolute h-1 w-1 rounded-full bg-red-400" />
            </div>
          ) : (
            <div
              className={cn(
                'rounded-full border transition-all duration-150',
                hud.prompt ? (hud.promptTone === 'locked' ? 'h-3 w-3 border-red-400/90' : 'h-3 w-3 border-amber-200/90') : 'h-1.5 w-1.5 border-white/60 bg-white/50',
              )}
            />
          )}
        </div>
      )}

      {/* Interaction Prompt */}
      {hud.prompt && (
        <div className="absolute left-1/2 top-[56%] -translate-x-1/2">
          <div
            className={cn(
              'flex items-center gap-2 rounded-md border bg-black/65 px-3 py-1.5 text-sm tracking-wide backdrop-blur-sm',
              hud.promptTone === 'locked' ? 'border-red-500/40 text-red-300' : 'border-amber-200/35 text-amber-100',
            )}
          >
            <span className="rounded border border-current px-1.5 py-[1px] text-xs font-bold">E</span>
            <span>{hud.prompt}</span>
          </div>
        </div>
      )}

      {/* Hidden Banner */}
      {hud.hidden && (
        <div className="absolute inset-x-0 top-[15%] flex justify-center">
          <div className="font-type anim-flicker rounded bg-black/55 px-4 py-1 text-xs uppercase tracking-[0.35em] text-stone-300/85">
            {hud.hideType === 'bed' ? 'Under the bed' : 'In the wardrobe'} — hold your breath
          </div>
        </div>
      )}

      {/* Granny Tranquilized / Stunned Countdown */}
      {hud.stunLeft > 0.1 && (
        <div className="absolute inset-x-0 top-[15%] flex justify-center">
          <div className="flex items-center gap-2 rounded-full border border-emerald-400/50 bg-emerald-950/75 px-4 py-1 text-xs font-semibold uppercase tracking-[0.24em] text-emerald-200 shadow-[0_0_20px_rgba(16,185,129,0.35)] backdrop-blur-sm">
            <span className="h-2 w-2 animate-ping rounded-full bg-emerald-400" />
            <span>Granny Down · {hud.stunLeft.toFixed(1)}s</span>
          </div>
        </div>
      )}

      {/* Bear Trap Alert */}
      {hud.trapped && (
        <div className="absolute inset-x-0 top-[22%] flex justify-center">
          <div className="font-horror anim-shiver text-3xl text-red-500 drop-shadow-[0_0_12px_rgba(255,0,0,0.6)]">STUCK IN A BEAR TRAP!</div>
        </div>
      )}

      {/* Chase Alert */}
      {hud.grannyState === 'chase' && !hud.hidden && hud.stunLeft <= 0 && (
        <div className="absolute inset-x-0 top-[21%] flex justify-center">
          <div className="font-horror anim-flicker text-4xl uppercase tracking-[0.2em] text-red-500 drop-shadow-[0_0_16px_rgba(255,0,0,0.75)]">
            She sees you — run
          </div>
        </div>
      )}

      {/* Top-Left: Day, Mode, Room & Timer */}
      <div className="horror-hud-day absolute left-5 top-5">
        <div className="flex items-center gap-3 rounded-md border border-white/10 bg-black/55 px-3 py-2 backdrop-blur-sm">
          <div>
            <div className="flex items-center gap-2 text-[9px] uppercase tracking-[0.26em] text-stone-400">
              <span>{hud.difficulty === 'ghost' ? 'Ghost Mode' : hud.difficulty === 'nightmare' ? 'Nightmare' : 'Day'}</span>
              <span className="text-stone-500">· {fmtClock(hud.elapsed)}</span>
            </div>
            <div className="font-horror text-3xl leading-none text-red-600">
              {hud.day}
              <span className="text-lg text-stone-500"> / {hud.maxDays}</span>
            </div>
          </div>
          <div className="flex gap-1">
            {Array.from({ length: hud.maxDays }).map((_, i) => (
              <SkullIcon
                key={i}
                color={i < hud.day - 1 ? '#7a1010' : i === hud.day - 1 ? '#e8e0d0' : '#444'}
                className={cn('h-4 w-4', i < hud.day - 1 && 'opacity-60')}
              />
            ))}
          </div>
        </div>
        {hud.room && <div className="mt-1 pl-1 text-[10px] font-semibold uppercase tracking-[0.28em] text-stone-400">{hud.room}</div>}
      </div>

      {/* Top-Center: Objective + Front Door Lock Checklist */}
      <div className="horror-hud-objective absolute inset-x-0 top-5 flex flex-col items-center gap-1.5 px-44">
        <div className="max-w-xl rounded-md border border-white/10 bg-black/50 px-4 py-1.5 text-center text-[11px] uppercase tracking-[0.16em] text-stone-200/90 backdrop-blur-sm">
          <span className="mr-2 font-bold text-red-500">Objective</span>
          {hud.objective}
        </div>
        <div className="flex items-center gap-2 rounded-full border border-white/10 bg-black/50 px-3 py-0.5 text-[9.5px] uppercase tracking-[0.18em] backdrop-blur-sm">
          <span className="text-stone-500">Front Door:</span>
          <span className={cn('flex items-center gap-1', hud.plankRemoved ? 'text-emerald-400 line-through' : 'text-amber-300/90')}>
            <PlankIcon color={hud.plankRemoved ? '#34d399' : '#fbbf24'} className="h-3.5 w-3.5" />
            Plank
          </span>
          <span className="text-stone-600">·</span>
          <span className={cn(hud.padlockUnlocked ? 'text-emerald-400 line-through' : 'text-red-300/90')}>Padlock</span>
          <span className="text-stone-600">·</span>
          <span className={cn(hud.deadboltUnlocked ? 'text-emerald-400 line-through' : 'text-sky-300/90')}>Deadbolt</span>
        </div>
      </div>

      {/* Top-Right: Quick Controls */}
      {showControls && (
        <div className="horror-hud-controls anim-fadein absolute right-5 top-5 rounded-md border border-white/10 bg-black/60 p-3 text-[11px] leading-5 text-stone-300 backdrop-blur-sm">
          <div className="mb-1 text-[10px] uppercase tracking-[0.3em] text-stone-500">Survival Controls</div>
          <div>
            <b className="text-amber-200">WASD</b> move · <b className="text-amber-200">Shift</b> sprint · <b className="text-amber-200">C</b> crouch
          </div>
          <div>
            <b className="text-amber-200">E</b> interact / hide · <b className="text-amber-200">F</b> torch
          </div>
          <div>
            <b className="text-amber-200">1–4 / Wheel</b> equip tool · <b className="text-amber-200">Click / Q</b> use
          </div>
          <div>
            <b className="text-amber-200">P / Esc</b> pause
          </div>
        </div>
      )}

      {/* Bottom-Left: Keys & Clickable Tool Belt */}
      <div className="horror-hud-inventory absolute bottom-5 left-5 flex flex-wrap items-end gap-1.5 rounded-lg border border-white/10 bg-black/50 p-2 backdrop-blur-sm">
        <KeySlot owned={hud.brass} label="Brass" sub={hud.studyOpen ? 'Used' : undefined} tint="#d4a72c">
          <KeyIcon color="#d4a72c" className="h-6 w-6" />
        </KeySlot>
        <KeySlot owned={hud.silver} label="Silver" sub={hud.masterOpen ? 'Used' : undefined} tint="#cfd8e0">
          <KeyIcon color="#cfd8e0" className="h-6 w-6" />
        </KeySlot>
        <KeySlot owned={hud.padlock} label="Padlock" sub={hud.padlockUnlocked ? 'Open' : undefined} tint="#e5484d">
          <PadlockIcon color="#e5484d" className="h-6 w-6" />
        </KeySlot>
        <KeySlot owned={hud.doorKey} label="Exit Key" sub={hud.deadboltUnlocked ? 'Open' : undefined} tint="#4aa3ff">
          <KeyIcon color="#4aa3ff" className="h-6 w-6" />
        </KeySlot>

        <div className="mx-1 h-11 w-px bg-white/15" />

        <ToolButton
          hotkey="1"
          owned={true}
          active={hud.activeTool === 'none'}
          label="Hands"
          tint="#94a3b8"
          onClick={() => onSelectTool?.('none')}
        >
          <TorchIcon color="#ffe9a8" className="h-5 w-5" />
        </ToolButton>
        <ToolButton
          hotkey="2"
          owned={hud.bottles > 0}
          active={hud.activeTool === 'bottle'}
          label="Bottle"
          badge={hud.bottles > 0 ? `${hud.bottles}` : undefined}
          tint="#5fbf7a"
          onClick={() => onSelectTool?.('bottle')}
        >
          <BottleIcon color="#5fbf7a" className="h-6 w-6" />
        </ToolButton>
        <ToolButton
          hotkey="3"
          owned={hud.crossbow}
          active={hud.activeTool === 'crossbow'}
          label="Crossbow"
          badge={hud.crossbow ? `${hud.darts}` : undefined}
          tint="#f59e0b"
          onClick={() => onSelectTool?.('crossbow')}
        >
          <CrossbowIcon color="#f59e0b" className="h-6 w-6" />
        </ToolButton>
        <ToolButton
          hotkey="4"
          owned={hud.hammer}
          active={hud.activeTool === 'hammer'}
          label="Hammer"
          tint="#cbd5e1"
          onClick={() => onSelectTool?.('hammer')}
        >
          <HammerIcon color="#cbd5e1" className="h-6 w-6" />
        </ToolButton>
      </div>

      {/* Bottom-Center: Messages + Stamina */}
      <div className="horror-hud-stamina absolute inset-x-0 bottom-5 flex flex-col items-center gap-2">
        <div className="flex flex-col items-center gap-2">
          {messages.map((m) => (
            <div
              key={m.id}
              className={cn(
                'anim-toast max-w-xl rounded-md border bg-black/70 px-4 py-2 text-center text-sm tracking-wide backdrop-blur-sm',
                m.tone === 'bad' && 'border-red-600/50 text-red-300',
                m.tone === 'warn' && 'border-amber-500/40 text-amber-200',
                m.tone === 'good' && 'border-emerald-500/40 text-emerald-200',
                m.tone === 'info' && 'border-white/15 text-stone-200',
              )}
            >
              {m.text}
            </div>
          ))}
        </div>
        <div className="h-1.5 w-52 overflow-hidden rounded-full bg-white/10">
          <div
            className={cn('h-full rounded-full transition-[width] duration-100', hud.exhausted ? 'bg-red-600' : 'bg-stone-300/85')}
            style={{ width: `${Math.round(hud.stamina * 100)}%` }}
          />
        </div>
      </div>

      {/* Bottom-Right: Pulse Monitor + Acoustic Noise + Torch */}
      <div className="horror-hud-status absolute bottom-5 right-5 flex flex-col items-end gap-2">
        {hud.noLock && (
          <div className="rounded-md border border-amber-500/30 bg-black/60 px-3 py-1.5 text-[10px] uppercase tracking-widest text-amber-200/90 backdrop-blur-sm">
            Drag to look · [Q] use tool · [Esc] pause
          </div>
        )}
        <div className="flex items-center gap-3 rounded-md border border-white/10 bg-black/50 px-3 py-1.5 backdrop-blur-sm">
          <div className="flex items-center gap-1.5 border-r border-white/10 pr-2.5">
            <HeartPulseIcon color={hud.fear > 0.45 ? '#ef4444' : '#7bd88f'} />
            <span className={cn('text-[10px] font-bold tracking-wider', hud.fear > 0.45 ? 'text-red-400' : 'text-stone-300')}>{bpm} BPM</span>
          </div>
          <EarIcon color={hud.noise > 0.55 ? '#ff5a5a' : '#aaa'} />
          <div className="flex items-end gap-[3px]">
            {Array.from({ length: noiseBars }).map((_, i) => (
              <div
                key={i}
                className="w-1.5 rounded-sm transition-colors duration-100"
                style={{
                  height: 6 + i * 3,
                  background: i < lit ? (i < 2 ? '#7bd88f' : i < 4 ? '#f1c453' : '#ff4d4d') : 'rgba(255,255,255,0.12)',
                }}
              />
            ))}
          </div>
          <span className={cn('w-11 text-[10px] font-semibold uppercase tracking-widest', hud.noise > 0.7 ? 'text-red-400' : 'text-stone-400')}>
            {noiseLabel}
          </span>
        </div>
        <div className="flex items-center gap-2 rounded-md border border-white/10 bg-black/50 px-3 py-1.5 text-[11px] uppercase tracking-widest text-stone-400 backdrop-blur-sm">
          <TorchIcon color={hud.flashlight ? '#ffe9a8' : '#666'} />
          <span className={hud.flashlight ? 'text-amber-200' : 'text-stone-500'}>[F] Torch {hud.flashlight ? 'On' : 'Off'}</span>
          {hud.crouch && <span className="ml-2 text-emerald-300">Crouching</span>}
        </div>
      </div>

      {/* Lore Note Reader */}
      {note && (
        <div className="absolute inset-0 flex items-center justify-center bg-black/45">
          <div
            className="anim-rise relative max-w-md -rotate-1 rounded-sm px-8 py-7 shadow-[0_20px_60px_rgba(0,0,0,0.85)]"
            style={{ background: 'linear-gradient(135deg,#d9d0ad 0%,#bfb28a 60%,#a89a72 100%)', color: '#2b2013' }}
          >
            <div
              className="absolute inset-0 rounded-sm opacity-30"
              style={{ background: 'radial-gradient(circle at 80% 90%, rgba(90,20,10,0.6), transparent 30%)' }}
            />
            <div className="font-type relative mb-3 text-xs uppercase tracking-[0.3em] text-[#6b4a2b]">{note.title}</div>
            <p className="font-type relative text-[15px] leading-7">{note.text}</p>
            <div className="font-type relative mt-5 text-right text-[11px] uppercase tracking-widest text-[#7a5a3a]">Press E to put it down</div>
          </div>
        </div>
      )}
    </div>
  );
}
