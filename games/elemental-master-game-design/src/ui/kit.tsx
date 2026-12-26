import type { ButtonHTMLAttributes, ReactNode } from "react";
import { audio } from "../game/engine/audio";
import { cn } from "../utils/cn";

export function Btn({ className, children, onClick, tone = "gold", ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { tone?: "gold" | "ghost" | "red" | "violet" }) {
  return (
    <button
      {...p}
      onClick={(e) => { audio.sfx("ui"); onClick?.(e); }}
      className={cn(
        "rounded-md border px-3 py-1.5 text-sm font-semibold tracking-wide transition-all disabled:cursor-not-allowed disabled:opacity-40 enabled:hover:-translate-y-px enabled:hover:brightness-125",
        tone === "gold" && "border-amber-300/60 bg-gradient-to-b from-amber-700/80 to-amber-950/90 text-amber-50",
        tone === "ghost" && "border-white/15 bg-white/5 text-slate-200",
        tone === "red" && "border-red-400/50 bg-red-950/70 text-red-100",
        tone === "violet" && "border-violet-300/50 bg-gradient-to-b from-violet-700/80 to-indigo-950/90 text-violet-50",
        className,
      )}
    >
      {children}
    </button>
  );
}
export const Card = ({ className, children }: { className?: string; children: ReactNode }) => (
  <div className={cn("rounded-lg border border-amber-200/15 bg-slate-900/70 p-3", className)}>{children}</div>
);
export const H = ({ children }: { children: ReactNode }) => <h3 className="font-display mb-2 text-base font-bold uppercase tracking-[0.18em] text-amber-200">{children}</h3>;
export const Bar = ({ v, max, color, className, label }: { v: number; max: number; color: string; className?: string; label?: string }) => (
  <div className={cn("relative h-3 overflow-hidden rounded-sm border border-black/60 bg-black/55", className)}>
    <div className="h-full transition-[width] duration-150" style={{ width: `${Math.max(0, Math.min(100, (v / (max || 1)) * 100))}%`, background: color }} />
    {label && <span className="absolute inset-0 flex items-center justify-center text-[10px] font-bold leading-none text-white [text-shadow:0_1px_2px_#000]">{label}</span>}
  </div>
);
