import type { ReactNode } from "react";
import { ELEMENTS } from "../game/elements";
import { audio } from "../game/audio";
import { useStore } from "../game/store";

export function Btn({ children, onClick, variant = "gold", disabled, className = "", small }: { children: ReactNode; onClick?: () => void; variant?: "gold" | "dark" | "red" | "blue" | "green"; disabled?: boolean; className?: string; small?: boolean }) {
  const v = {
    gold: "from-amber-500/90 to-amber-700/90 border-amber-300/70 text-amber-50 hover:from-amber-400 hover:to-amber-600 shadow-amber-500/30",
    dark: "from-slate-700/80 to-slate-900/80 border-slate-400/30 text-slate-100 hover:from-slate-600 hover:to-slate-800 shadow-black/40",
    red: "from-rose-600/90 to-rose-800/90 border-rose-300/60 text-rose-50 hover:from-rose-500 hover:to-rose-700 shadow-rose-500/30",
    blue: "from-sky-600/90 to-indigo-800/90 border-sky-300/60 text-sky-50 hover:from-sky-500 hover:to-indigo-700 shadow-sky-500/30",
    green: "from-emerald-600/90 to-emerald-800/90 border-emerald-300/60 text-emerald-50 hover:from-emerald-500 hover:to-emerald-700 shadow-emerald-500/30",
  }[variant];
  return (
    <button
      disabled={disabled}
      onMouseEnter={() => !disabled && audio.ui("hover")}
      onClick={() => { if (disabled) return; audio.ui("click"); onClick?.(); }}
      className={`rounded-lg border bg-gradient-to-b font-semibold tracking-wide shadow-lg transition active:scale-95 disabled:cursor-not-allowed disabled:opacity-40 ${small ? "px-3 py-1.5 text-sm" : "px-5 py-2.5"} ${v} ${className}`}
      style={{ fontFamily: "Cinzel, Georgia, serif" }}
    >
      {children}
    </button>
  );
}

export function Panel({ children, className = "", title }: { children: ReactNode; className?: string; title?: string }) {
  return (
    <div className={`rounded-xl border border-amber-200/20 bg-slate-950/70 p-4 shadow-xl backdrop-blur-md ${className}`}>
      {title && <h3 className="mb-3 text-lg font-bold tracking-wider text-amber-200" style={{ fontFamily: "Cinzel, Georgia, serif" }}>{title}</h3>}
      {children}
    </div>
  );
}

export function ElementBadge({ id, size = 44, locked, glow = true, ring }: { id: string; size?: number; locked?: boolean; glow?: boolean; ring?: boolean }) {
  const e = ELEMENTS[id];
  if (!e) return null;
  if (locked) {
    return (
      <div className="flex items-center justify-center rounded-full border border-slate-600 bg-slate-900 text-slate-600" style={{ width: size, height: size, fontSize: size * 0.5 }}>
        <span style={{ filter: "brightness(0)", opacity: 0.6 }}>{e.icon}</span>
      </div>
    );
  }
  return (
    <div
      className={`flex shrink-0 items-center justify-center rounded-full border-2 ${ring ? "ring-2 ring-white/80" : ""}`}
      style={{ width: size, height: size, fontSize: size * 0.5, background: `radial-gradient(circle at 30% 30%, ${e.color2}, ${e.color} 60%, #000 140%)`, borderColor: e.color, boxShadow: glow ? `0 0 ${size * 0.4}px ${e.color}88` : undefined }}
    >
      {e.icon}
    </div>
  );
}

export function ScreenFrame({ title, subtitle, onBack, children, right }: { title: string; subtitle?: string; onBack?: () => void; children: ReactNode; right?: ReactNode }) {
  const setScreen = useStore((s) => s.setScreen);
  return (
    <div className="relative flex h-screen w-screen flex-col overflow-hidden text-slate-100">
      <Background />
      <div className="relative z-10 flex items-center justify-between gap-4 border-b border-amber-200/15 bg-slate-950/60 px-6 py-3 backdrop-blur">
        <div className="flex items-center gap-4">
          <Btn variant="dark" small onClick={() => (onBack ? onBack() : setScreen("menu"))}>← Back</Btn>
          <div>
            <h1 className="text-2xl font-black tracking-widest text-amber-200" style={{ fontFamily: "Cinzel, Georgia, serif" }}>{title}</h1>
            {subtitle && <p className="text-xs text-slate-400">{subtitle}</p>}
          </div>
        </div>
        {right}
      </div>
      <div className="relative z-10 min-h-0 flex-1 overflow-y-auto p-5">{children}</div>
    </div>
  );
}

export function Background() {
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden bg-gradient-to-b from-[#0a0620] via-[#140a30] to-[#2a0f3a]">
      <div className="absolute -left-40 top-10 h-96 w-96 rounded-full bg-fuchsia-600/20 blur-3xl" />
      <div className="absolute -right-32 bottom-0 h-[28rem] w-[28rem] rounded-full bg-sky-500/15 blur-3xl" />
      <div className="absolute left-1/3 top-1/2 h-72 w-72 rounded-full bg-orange-500/10 blur-3xl" />
      {Array.from({ length: 28 }).map((_, i) => (
        <span key={i} className="absolute rounded-full bg-white/70" style={{ left: `${(i * 37) % 100}%`, top: `${(i * 53) % 100}%`, width: 2 + (i % 3), height: 2 + (i % 3), animation: `floaty ${6 + (i % 7)}s ease-in-out ${i * 0.3}s infinite`, opacity: 0.35 }} />
      ))}
    </div>
  );
}

export function Bar({ value, max, color, h = 12, label }: { value: number; max: number; color: string; h?: number; label?: string }) {
  return (
    <div className="relative overflow-hidden rounded-full border border-white/10 bg-black/60" style={{ height: h }}>
      <div className="h-full rounded-full transition-[width] duration-150" style={{ width: `${Math.max(0, Math.min(100, (value / max) * 100))}%`, background: color }} />
      {label && <span className="absolute inset-0 flex items-center justify-center text-[10px] font-bold text-white drop-shadow">{label}</span>}
    </div>
  );
}
