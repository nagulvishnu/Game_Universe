import type { ReactNode } from 'react';
import { Icon } from './icons';

export function Chip({ active, onClick, children, color = '#9fb4ff' }: { active?: boolean; onClick: () => void; children: ReactNode; color?: string }) {
  return (
    <button onClick={onClick} aria-pressed={!!active} className="rounded-lg border px-3 py-1.5 text-[13px] font-semibold transition hover:scale-[1.03]"
      style={{ borderColor: active ? color : 'rgba(255,255,255,0.14)', background: active ? color + '33' : 'rgba(255,255,255,0.04)', color: active ? '#fff' : '#b8c4ee', boxShadow: active ? `0 0 14px ${color}44` : undefined }}>{children}</button>
  );
}

export function Btn({ onClick, children, color = '#ffd24d', icon, small, disabled }: { onClick: () => void; children: ReactNode; color?: string; icon?: string; small?: boolean; disabled?: boolean }) {
  return (
    <button onClick={onClick} disabled={disabled} className={`flex items-center justify-center gap-2 rounded-xl font-bold tracking-wide transition hover:scale-[1.03] active:scale-95 ${small ? 'px-3 py-1.5 text-[12px]' : 'px-4 py-2.5 text-[14px]'}`}
      style={{ background: `linear-gradient(135deg, ${color}dd, ${color}77)`, color: '#07080f', boxShadow: `0 0 20px ${color}44` }}>
      {icon && <Icon name={icon} size={small ? 14 : 17} />}{children}
    </button>
  );
}

export function Section({ title, desc, children }: { title: string; desc?: string; children: ReactNode }) {
  return (
    <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
      <h3 className="display text-[13px] font-bold tracking-[0.2em] text-white/85">{title}</h3>
      {desc && <p className="mt-1 text-[13px] text-white/55">{desc}</p>}
      <div className="mt-3">{children}</div>
    </section>
  );
}

export function Slider({ label, value, min, max, step = 1, onChange, fmt }: { label: string; value: number; min: number; max: number; step?: number; onChange: (v: number) => void; fmt?: (v: number) => string }) {
  const id = label.replace(/\W/g, '');
  return (
    <div className="py-1.5">
      <div className="mb-1 flex justify-between text-[13px]"><label htmlFor={id} className="text-white/75">{label}</label><span className="font-bold tabular-nums text-amber-200">{fmt ? fmt(value) : value}</span></div>
      <input id={id} type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(parseFloat(e.target.value))} />
    </div>
  );
}

export function Toggle({ label, value, onChange, desc }: { label: string; value: boolean; onChange: (v: boolean) => void; desc?: string }) {
  return (
    <button role="switch" aria-checked={value} onClick={() => onChange(!value)} className="flex w-full items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 text-left transition hover:bg-white/[0.06]">
      <span><span className="block text-[14px] font-semibold text-white/90">{label}</span>{desc && <span className="block text-[12px] text-white/50">{desc}</span>}</span>
      <span className="relative h-6 w-11 shrink-0 rounded-full transition" style={{ background: value ? 'linear-gradient(90deg,#6bff9a,#3dd9ff)' : 'rgba(255,255,255,0.15)' }}><span className="absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all" style={{ left: value ? 22 : 2 }} /></span>
    </button>
  );
}
