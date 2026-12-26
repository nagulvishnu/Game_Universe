import { motion } from "framer-motion";
import type { ReactNode } from "react";
import { audio } from "../game/audio";
import { levelFromXp, useStore } from "../game/store";
import { cn } from "../utils/cn";

export function click() {
  audio.unlock();
  audio.click();
}

export function Button({ children, onClick, variant = "ghost", disabled, className }: { children: ReactNode; onClick?: () => void; variant?: "primary" | "ghost" | "gold" | "danger"; disabled?: boolean; className?: string }) {
  const styles = {
    primary: "bg-gradient-to-r from-red-600 to-orange-500 text-white shadow-lg shadow-red-900/40 hover:brightness-110",
    ghost: "bg-white/8 text-white ring-1 ring-white/15 hover:bg-white/15",
    gold: "bg-gradient-to-r from-amber-400 to-yellow-300 text-black hover:brightness-110",
    danger: "bg-red-950/70 text-red-200 ring-1 ring-red-500/40 hover:bg-red-900",
  }[variant];
  return (
    <button
      disabled={disabled}
      onClick={() => {
        click();
        onClick?.();
      }}
      className={cn("rounded-lg px-4 py-2 text-sm font-bold uppercase tracking-wide transition active:scale-95 disabled:cursor-not-allowed disabled:opacity-40", styles, className)}
    >
      {children}
    </button>
  );
}

export function Wallet() {
  const coins = useStore((s) => s.coins);
  const xp = useStore((s) => s.xp);
  const l = levelFromXp(xp);
  return (
    <div className="pointer-events-auto flex items-center gap-2 text-white">
      <div className="rounded-lg bg-black/60 px-3 py-1.5 ring-1 ring-white/10">
        <div className="flex items-center gap-2 text-xs font-bold">
          <span className="text-orange-400">LVL {l.level}</span>
          <span className="text-white/50">{l.into}/{l.need} XP</span>
        </div>
        <div className="mt-1 h-1 w-28 overflow-hidden rounded bg-white/10">
          <div className="h-full bg-gradient-to-r from-orange-500 to-red-500" style={{ width: `${(l.into / l.need) * 100}%` }} />
        </div>
      </div>
      <div className="rounded-lg bg-black/60 px-3 py-2 font-black text-amber-300 ring-1 ring-white/10">◉ {coins.toLocaleString()}</div>
    </div>
  );
}

/** Side panel used by all sub-menus. */
export function Panel({ title, children, wide }: { title: string; children: ReactNode; wide?: boolean }) {
  const go = useStore((s) => s.go);
  return (
    <motion.div
      initial={{ x: -40, opacity: 0 }}
      animate={{ x: 0, opacity: 1 }}
      transition={{ duration: 0.25 }}
      className={cn(
        "absolute inset-x-0 bottom-0 flex max-h-[68%] flex-col border-white/10 bg-gradient-to-b from-[#0b0d14]/92 to-[#0b0d14]/98 text-white backdrop-blur-md min-[901px]:inset-y-0 min-[901px]:right-auto min-[901px]:max-h-none min-[901px]:border-r",
        wide ? "min-[901px]:w-[min(900px,100%)]" : "min-[901px]:w-[460px]",
      )}
    >
      <div className="flex shrink-0 items-center gap-3 border-b border-white/10 p-4">
        <Button onClick={() => go("menu")} className="px-3">←</Button>
        <h2 className="text-xl font-black uppercase italic tracking-wide">{title}</h2>
        <div className="ml-auto max-[500px]:hidden">
          <Wallet />
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-4">{children}</div>
    </motion.div>
  );
}
