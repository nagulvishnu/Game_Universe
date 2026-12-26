import { motion } from "framer-motion";
import type { ReactNode } from "react";
import { sfx, initAudio } from "../game/audio";
import { levelFromXp } from "../game/progression";
import { useProfile } from "../store/profile";
import { useUI } from "../store/ui";

export function Button({ children, onClick, variant = "ghost", disabled, className = "", label }: {
  children: ReactNode;
  onClick?: () => void;
  variant?: "primary" | "ghost" | "danger";
  disabled?: boolean;
  className?: string;
  label?: string;
}) {
  return (
    <motion.button
      type="button"
      aria-label={label}
      disabled={disabled}
      whileHover={disabled ? undefined : { scale: 1.035 }}
      whileTap={disabled ? undefined : { scale: 0.96 }}
      onClick={(e) => {
        initAudio();
        sfx.click();
        e.currentTarget.blur(); // keep Space/Enter free for gameplay
        onClick?.();
      }}
      className={`btn btn-${variant} ${className}`}
    >
      {children}
    </motion.button>
  );
}

export function Wallet() {
  const wallet = useProfile((s) => s.wallet);
  const xp = useProfile((s) => s.xp);
  const { level, into, need } = levelFromXp(xp);
  return (
    <div className="flex items-center gap-3">
      <div className="panel px-3 py-1.5">
        <div className="flex items-baseline justify-between gap-4 text-[11px] uppercase tracking-widest text-cyan-200/70">
          <span className="font-bold text-violet-300">Lv {level}</span>
          <span>{into}/{need} XP</span>
        </div>
        <Bar value={into / need} color="#b56bff" className="mt-1 w-32" />
      </div>
      <div className="panel flex items-center gap-2 px-3 py-2 font-display text-lg text-amber-300">
        <CoinIcon /> {wallet.toLocaleString()}
      </div>
    </div>
  );
}

export const CoinIcon = () => (
  <span className="inline-block h-3.5 w-3.5 shrink-0 rounded-full border-2 border-amber-200 bg-amber-400 shadow-[0_0_10px_#ffc93d]" />
);

export function Bar({ value, color = "#2ee6ff", className = "" }: { value: number; color?: string; className?: string }) {
  return (
    <div className={`h-1.5 overflow-hidden rounded-full bg-white/10 ${className}`}>
      <div className="h-full rounded-full transition-[width] duration-200" style={{ width: `${Math.min(100, Math.max(0, value * 100))}%`, background: color, boxShadow: `0 0 8px ${color}` }} />
    </div>
  );
}

export function Page({ title, children, wide }: { title: string; children: ReactNode; wide?: boolean }) {
  const setScreen = useUI((s) => s.setScreen);
  return (
    <motion.div initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="absolute inset-0 overflow-y-auto bg-[#050316]/80 backdrop-blur-md">
      <div className={`mx-auto flex min-h-full flex-col gap-4 p-4 sm:p-6 ${wide ? "max-w-6xl" : "max-w-3xl"}`}>
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Button onClick={() => setScreen("menu")} label="Back to menu">← Back</Button>
            <h2 className="font-display text-xl tracking-widest text-white sm:text-3xl">{title}</h2>
          </div>
          <Wallet />
        </header>
        {children}
      </div>
    </motion.div>
  );
}
