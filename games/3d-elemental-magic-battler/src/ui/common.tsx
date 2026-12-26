import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { audio } from '../game/audio';
import { BASE_ELEMENTS } from '../game/elements';
import { el, resolveFusion } from '../game/fusion';
import { CHARACTERS } from '../game/progression';
import { useStore } from '../game/store';
import { cn } from '../utils/cn';

export function Btn({ children, className, variant = 'ghost', onClick, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'ghost' | 'danger' }) {
  return (
    <button
      {...rest}
      onMouseDown={(e) => e.preventDefault()}
      onClick={(e) => { audio.ui(variant === 'primary'); onClick?.(e); }}
      className={cn(
        'font-display cursor-pointer rounded-lg border px-4 py-2 text-sm tracking-wider transition hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-35 disabled:hover:translate-y-0',
        variant === 'primary' && 'border-amber-200/70 bg-gradient-to-b from-amber-400 to-orange-600 font-bold text-stone-950 shadow-lg shadow-orange-900/50 hover:brightness-110',
        variant === 'ghost' && 'border-violet-300/25 bg-violet-950/60 text-violet-50 hover:border-violet-200/60 hover:bg-violet-800/60',
        variant === 'danger' && 'border-red-400/40 bg-red-950/60 text-red-100 hover:bg-red-800/60',
        className,
      )}
    >
      {children}
    </button>
  );
}

export function Panel({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn('rounded-xl border border-violet-300/20 bg-[#0d0920]/85 p-4 shadow-2xl shadow-black/60 backdrop-blur-md', className)}>{children}</div>;
}

export function Screen({ title, sub, onBack, right, children }: { title: string; sub?: string; onBack: () => void; right?: ReactNode; children: ReactNode }) {
  return (
    <div className="absolute inset-0 overflow-y-auto bg-gradient-to-b from-black/80 via-[#0a0618]/75 to-black/85">
      <div className="mx-auto max-w-6xl px-4 py-5">
        <div className="mb-4 flex flex-wrap items-center gap-4">
          <Btn onClick={onBack}>← Back</Btn>
          <div>
            <h1 className="font-display text-2xl font-black tracking-widest text-amber-200">{title}</h1>
            {sub && <p className="text-sm text-violet-200/70">{sub}</p>}
          </div>
          <div className="ml-auto">{right}</div>
        </div>
        {children}
      </div>
    </div>
  );
}

export function Gem({ id, size = 36, unknown = false }: { id: string; size?: number; unknown?: boolean }) {
  const d = el(id);
  return (
    <span
      className="inline-flex shrink-0 items-center justify-center rounded-full border"
      style={{
        width: size, height: size, fontSize: size * 0.48,
        background: unknown ? '#15102a' : `radial-gradient(circle at 35% 30%, ${d.color2}, ${d.color} 45%, #14081f 100%)`,
        borderColor: unknown ? '#3a3260' : d.color,
        boxShadow: unknown ? 'none' : `0 0 ${size * 0.35}px ${d.color}88`,
      }}
    >
      {unknown ? <span className="font-bold text-violet-400/60">?</span> : <span style={{ filter: 'drop-shadow(0 1px 2px #000)' }}>{d.icon}</span>}
    </span>
  );
}

/** Choose two different unlocked elements. */
export function ElementPicker({ value, onChange, label, accent = '#fbbf24' }: { value: [string, string]; onChange: (v: [string, string]) => void; label: string; accent?: string }) {
  const discovered = useStore((s) => s.profile.discovered);
  const choose = (id: string, slot: 0 | 1) => {
    audio.ui();
    const next: [string, string] = [...value];
    if (next[1 - slot] === id) next[1 - slot] = next[slot];
    next[slot] = id;
    onChange(next);
  };
  const fusion = resolveFusion(value[0], value[1]);
  const known = fusion && discovered.includes(fusion.id);
  return (
    <Panel>
      <div className="mb-2 flex items-center justify-between gap-2">
        <h3 className="font-display font-bold tracking-wider" style={{ color: accent }}>{label}</h3>
        <span className="text-[11px] text-violet-300/60">click = primary · right-click = secondary</span>
      </div>
      <div className="mb-3 flex flex-wrap items-center gap-2 text-sm">
        <Gem id={value[0]} /> <b>{el(value[0]).name}</b>
        <span className="text-violet-400">+</span>
        <Gem id={value[1]} /> <b>{el(value[1]).name}</b>
        <span className="text-violet-400">=</span>
        {fusion ? <><Gem id={fusion.id} unknown={!known} /> <b className={known ? '' : 'text-amber-300'}>{known ? fusion.name : 'Undiscovered! Fuse in battle'}</b></> : <span className="text-violet-300/60">Unstable reaction (no recipe)</span>}
      </div>
      {[BASE_ELEMENTS.map((e) => e.id), discovered].map((list, i) => list.length > 0 && (
        <div key={i} className={cn('flex flex-wrap gap-1.5', i && 'mt-2 border-t border-violet-300/15 pt-2')}>
          {list.map((id) => {
            const slot = value[0] === id ? 'I' : value[1] === id ? 'II' : '';
            return (
              <button
                key={id} title={`${el(id).name} — ${el(id).desc}`}
                onClick={() => choose(id, 0)}
                onContextMenu={(e) => { e.preventDefault(); choose(id, 1); }}
                className={cn('relative flex w-[62px] cursor-pointer flex-col items-center rounded-lg border p-1 transition hover:bg-violet-500/20', slot ? 'border-amber-300 bg-amber-400/10' : 'border-transparent')}
              >
                <Gem id={id} size={30} />
                <span className="mt-0.5 w-full truncate text-[10px] text-violet-100">{el(id).name}</span>
                {slot && <span className="absolute -top-1 right-0 rounded bg-amber-300 px-1 text-[9px] font-black text-black">{slot}</span>}
              </button>
            );
          })}
        </div>
      ))}
      <div className="mt-2 flex gap-2">
        <Btn className="!px-3 !py-1 !text-xs" onClick={() => onChange([value[1], value[0]])}>⇄ Swap slots</Btn>
      </div>
    </Panel>
  );
}

export function CharacterPicker({ player }: { player: 0 | 1 }) {
  const { profile, update } = useStore();
  return (
    <div className="mb-2 flex flex-wrap items-center gap-1.5">
      <span className="font-display mr-1 text-xs text-violet-200">Character</span>
      {CHARACTERS.map((c) => (
        <Btn key={c.id} className={cn('!px-2.5 !py-1 !text-xs', profile.looks[player] === c.id && '!border-amber-300 !bg-amber-500/20')}
          onClick={() => update((p) => { const l: [string, string] = [...p.looks]; l[player] = c.id; p.looks = l; })}>
          {c.icon} {c.name}
        </Btn>
      ))}
    </div>
  );
}
