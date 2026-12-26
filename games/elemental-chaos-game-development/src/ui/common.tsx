"use client";
import type { ButtonHTMLAttributes, ReactNode } from "react";
import { audio } from "@/game/audio";
import { getEngine } from "@/game/engine/fusion";

export function Btn({ variant, onClick, children, className = "", ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "danger" | "ghost" }) {
  return (
    <button
      {...rest}
      className={`btn ${variant ?? ""} ${className}`}
      onMouseEnter={() => audio.ui("hover")}
      onClick={(e) => { audio.resume(); audio.ui(variant === "ghost" ? "back" : "click"); onClick?.(e); }}
    >
      {children}
    </button>
  );
}

export function Panel({ title, children, className = "", right }: { title?: ReactNode; children: ReactNode; className?: string; right?: ReactNode }) {
  return (
    <section className={`glass p-4 ${className}`}>
      {(title || right) && (
        <div className="mb-3 flex items-center justify-between">
          <h2 className="title-font text-lg font-bold uppercase text-amber-200">{title}</h2>
          {right}
        </div>
      )}
      {children}
    </section>
  );
}

export function ElementIcon({ id, size = 40, dim = false, className = "" }: { id: string; size?: number; dim?: boolean; className?: string }) {
  const el = getEngine().get(id);
  if (!el) return <div style={{ width: size, height: size }} className="rounded-full bg-slate-700" />;
  return (
    <div
      className={`grid shrink-0 place-items-center rounded-full font-bold ${className}`}
      style={{
        width: size, height: size, fontSize: size * 0.5,
        background: dim ? "#1b1630" : `radial-gradient(circle at 30% 25%, ${el.color2}, ${el.color} 70%)`,
        boxShadow: dim ? "none" : `0 0 ${size / 3}px ${el.color}88, inset 0 0 ${size / 4}px #0006`,
        color: "#1a0d2e", border: `2px solid ${dim ? "#3a3060" : el.color2}`, filter: dim ? "grayscale(1) brightness(.5)" : "none",
      }}
      title={el.name}
    >
      {el.icon}
    </div>
  );
}

export function Bar({ value, max, color, height = 10, label, back = "#1a1330" }: { value: number; max: number; color: string; height?: number; label?: string; back?: string }) {
  const pct = Math.max(0, Math.min(100, (value / Math.max(1, max)) * 100));
  return (
    <div className="relative w-full overflow-hidden rounded-full border border-white/10" style={{ height, background: back }}>
      <div className="h-full rounded-full transition-[width] duration-150" style={{ width: `${pct}%`, background: `linear-gradient(90deg, ${color}, ${color}cc)`, boxShadow: `0 0 8px ${color}` }} />
      {label && <div className="absolute inset-0 grid place-items-center text-[10px] font-bold text-white drop-shadow">{label}</div>}
    </div>
  );
}

export function BackBar({ title, onBack, children }: { title: string; onBack: () => void; children?: ReactNode }) {
  return (
    <div className="mb-4 flex items-center gap-3">
      <Btn variant="ghost" onClick={onBack}>← Back</Btn>
      <h1 className="title-font text-2xl font-bold uppercase text-white">{title}</h1>
      <div className="ml-auto flex items-center gap-2">{children}</div>
    </div>
  );
}

export const rarityColor: Record<string, string> = { common: "#b8c0cc", uncommon: "#6bff9b", rare: "#5ab0ff", epic: "#c070ff", legendary: "#ffb030", mythic: "#ff5ad0" };
