import { AnimatePresence, motion } from "framer-motion";
import { POWERS } from "../game/config";
import { activatePower, jump, moveLane, pauseGame, releaseJump, slide } from "../game/engine";
import { useUI } from "../store/ui";
import { Bar, CoinIcon } from "./common";

export default function Hud() {
  const hud = useUI((s) => s.hud);
  const next = hud.inventory[0];

  return (
    <div className="pointer-events-none absolute inset-0 select-none">
      <div className="absolute left-3 top-3 sm:left-5 sm:top-4">
        <div className="panel min-w-36 px-4 py-2">
          <div className="hud-label">Score {hud.multiplier > 1 && <span className="ml-1 text-violet-300">×{hud.multiplier}</span>}</div>
          <div className="font-display text-2xl text-white sm:text-3xl">{hud.score.toLocaleString()}</div>
          <div className="mt-0.5 flex items-center gap-2 font-display text-base text-amber-300"><CoinIcon /> {hud.coins}</div>
        </div>
      </div>

      <div className="absolute left-1/2 top-3 -translate-x-1/2 text-center sm:top-4">
        <div className="font-display text-2xl text-cyan-200 drop-shadow-[0_0_12px_#2ee6ff] sm:text-4xl">{hud.distance.toLocaleString()}<span className="ml-1 text-sm">m</span></div>
        <AnimatePresence mode="wait">
          <motion.div key={hud.env} initial={{ opacity: 0, letterSpacing: "0.6em" }} animate={{ opacity: 1, letterSpacing: "0.3em" }} exit={{ opacity: 0 }} className="hidden whitespace-nowrap text-[10px] uppercase text-fuchsia-200/80 sm:block">
            {hud.env}
          </motion.div>
        </AnimatePresence>
      </div>

      <div className="absolute right-3 top-3 flex flex-col items-end gap-2 sm:right-5 sm:top-4">
        <button type="button" aria-label="Pause" onClick={(e) => { e.currentTarget.blur(); pauseGame(); }} className="btn btn-ghost pointer-events-auto !px-4 !py-2">❚❚</button>
        <div className="panel px-3 py-1.5 text-right">
          <div className="font-display text-xl text-white sm:text-2xl">{hud.speed}<span className="ml-1 text-[10px] text-cyan-200/70">km/h</span></div>
          <Bar value={(hud.speed - 90) / 320} className="w-20 sm:w-28" color="#ff2bd6" />
          <div className="mt-1 text-[10px] uppercase tracking-widest text-violet-300">Level {hud.level}</div>
        </div>
      </div>

      {/* active timed power-ups */}
      <div className="absolute left-3 top-32 flex w-40 flex-col gap-1.5 sm:left-5 sm:top-36 sm:w-48">
        <AnimatePresence>
          {hud.active.map((a) => (
            <motion.div key={a.id} initial={{ x: -60, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ x: -60, opacity: 0 }} className="panel px-3 py-1.5" style={{ borderColor: POWERS[a.id].color }}>
              <div className="flex justify-between text-[11px] font-bold uppercase text-white">
                <span>{POWERS[a.id].icon} {POWERS[a.id].name}</span>
                <span>{a.left.toFixed(1)}s</span>
              </div>
              <Bar value={a.left / a.total} color={POWERS[a.id].color} className="mt-1" />
            </motion.div>
          ))}
        </AnimatePresence>
      </div>

      {/* stored power-ups */}
      <div className="power-dock pointer-events-auto absolute bottom-24 left-1/2 flex -translate-x-1/2 items-end gap-2 sm:bottom-6 sm:left-auto sm:right-5 sm:translate-x-0 sm:flex-row-reverse">
        <button
          type="button"
          onClick={(e) => { e.currentTarget.blur(); activatePower(); }}
          className="panel flex h-16 min-w-44 items-center gap-3 px-3 text-left transition-opacity"
          style={{ borderColor: next ? POWERS[next].color : undefined, boxShadow: next ? `0 0 24px ${POWERS[next].color}88` : undefined, opacity: next ? (hud.cooldown > 0 ? 0.55 : 1) : 0.45 }}
        >
          <span className="text-3xl">{next ? POWERS[next].icon : "·"}</span>
          <span>
            <span className="block font-display text-xs text-white">{next ? POWERS[next].name : "No power-up"}</span>
            <span className="hud-label">{next ? (hud.cooldown > 0 ? "Recharging" : "Space / Tap") : "Collect one"}</span>
          </span>
        </button>
        {hud.inventory.slice(1).map((id, i) => (
          <div key={i} className="panel flex h-11 w-11 items-center justify-center text-xl" style={{ borderColor: POWERS[id].color }}>{POWERS[id].icon}</div>
        ))}
      </div>

      {/* touch controls */}
      <div className="touch-controls pointer-events-auto absolute inset-x-0 bottom-3 justify-between px-3">
        <div className="flex gap-2">
          <TouchButton label="Move left" onDown={() => moveLane(-1)}>◀</TouchButton>
          <TouchButton label="Move right" onDown={() => moveLane(1)}>▶</TouchButton>
        </div>
        <div className="flex gap-2">
          <TouchButton label="Slide" onDown={slide}>▼</TouchButton>
          <TouchButton label="Jump" onDown={jump} onUp={releaseJump}>▲</TouchButton>
        </div>
      </div>

      {hud.countdown > 0 && (
        <div className="absolute inset-0 flex items-center justify-center">
          <motion.div key={hud.countdown} initial={{ scale: 2, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="font-display text-8xl text-cyan-200 drop-shadow-[0_0_30px_#2ee6ff]">{hud.countdown}</motion.div>
        </div>
      )}

      {hud.distance < 70 && (
        <div className="panel absolute left-1/2 top-40 sm:top-24 w-max max-w-[92vw] -translate-x-1/2 px-4 py-2 text-center text-xs uppercase tracking-widest text-cyan-100/90">
          A/D switch lanes · W jump (hold to glide) · S slide · Space power-up
          <div className="mt-1 text-[10px] text-fuchsia-200/70">or swipe on screen</div>
        </div>
      )}
    </div>
  );
}

function TouchButton({ children, onDown, onUp, label }: { children: string; onDown: () => void; onUp?: () => void; label: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      className="panel h-16 w-16 touch-none text-2xl text-cyan-200 active:bg-cyan-400/30"
      onPointerDown={(e) => { e.preventDefault(); onDown(); }}
      onPointerUp={onUp}
      onPointerLeave={onUp}
      onPointerCancel={onUp}
    >
      {children}
    </button>
  );
}

export function Toasts() {
  const toasts = useUI((s) => s.toasts);
  return (
    <div className="pointer-events-none absolute left-1/2 top-24 z-30 flex w-max max-w-[92vw] -translate-x-1/2 flex-col items-center gap-2">
      <AnimatePresence>
        {toasts.map((t) => (
          <motion.div key={t.id} initial={{ opacity: 0, y: -12, scale: 0.9 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -12 }} className="panel px-4 py-1.5 text-sm font-semibold text-white" style={{ borderColor: t.color, boxShadow: `0 0 18px ${t.color}66` }}>
            {t.text}
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}
