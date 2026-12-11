import { useEffect, useRef } from 'react';
import { TYPE_COLOR, TYPE_ICON, type TypeId } from '../game/data';
import { drawMonster } from '../game/art';

export function MonAvatar({ sp, size = 72, mega = false, item, facing = 1 }: { sp: string; size?: number; mega?: boolean; item?: string; facing?: 1 | -1 }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current; if (!cv) return;
    const dpr = window.devicePixelRatio || 1;
    cv.width = size * dpr; cv.height = size * dpr;
    const c = cv.getContext('2d')!;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, size, size);
    drawMonster(c, sp, size * 0.5, size * 0.9, size * 0.72, { facing, t: 0.4, mega, item });
  }, [sp, size, mega, item, facing]);
  return <canvas ref={ref} style={{ width: size, height: size }} className="shrink-0" />;
}

export function TypePill({ t, small = false }: { t: TypeId; small?: boolean }) {
  return (
    <span
      style={{ background: TYPE_COLOR[t] }}
      className={`inline-flex items-center gap-1 rounded-full font-bold uppercase tracking-wide text-slate-950 border border-black/30 ${small ? 'px-1.5 py-0.5 text-[10px]' : 'px-2 py-0.5 text-xs'}`}
    >
      <span>{TYPE_ICON[t]}</span>{t}
    </span>
  );
}

export function HpBar({ hp, max, tall = false }: { hp: number; max: number; tall?: boolean }) {
  const p = Math.max(0, Math.min(1, hp / Math.max(1, max)));
  const col = p > 0.5 ? '#48d868' : p > 0.22 ? '#f5c032' : '#e8453c';
  return (
    <div className={`w-full rounded-full bg-black/55 border border-white/20 overflow-hidden ${tall ? 'h-3.5' : 'h-2.5'}`}>
      <div style={{ width: `${p * 100}%`, background: col }} className="h-full transition-[width] duration-300 rounded-full" />
    </div>
  );
}
