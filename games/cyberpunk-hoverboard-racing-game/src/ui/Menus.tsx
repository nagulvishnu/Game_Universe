import { motion } from "framer-motion";
import { useEffect, useState } from "react";
import { boardById } from "../game/config";
import { quitToMenu, resumeGame, startRun } from "../game/engine";
import { ACHIEVEMENTS, dailyFor, todayKey } from "../game/progression";
import { useProfile } from "../store/profile";
import { useUI, type Screen } from "../store/ui";
import { Button, CoinIcon, Wallet } from "./common";
import { SettingsBody } from "./Panels";

export function MainMenu() {
  const setScreen = useUI((s) => s.setScreen);
  const best = useProfile((s) => s.life.bestDistance);
  const equipped = useProfile((s) => s.equipped);
  const daily = useProfile((s) => s.daily);
  const items: [Screen, string, string][] = [
    ["garage", "Hoverboard Garage", "🛹"],
    ["upgrades", "Upgrades", "⬆"],
    ["missions", "Missions", "◎"],
    ["achievements", "Achievements", "🏆"],
    ["stats", "Statistics", "▤"],
    ["settings", "Settings", "⚙"],
  ];
  const dailyLeft = dailyFor(todayKey()).filter((m) => !daily[m.id]?.done).length;

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="menu-shade absolute inset-0 overflow-y-auto">
      <div className="absolute right-4 top-4 hidden sm:block"><Wallet /></div>
      <div className="flex min-h-full max-w-xl flex-col justify-end gap-3 p-4 sm:justify-center sm:p-10">
        <motion.div initial={{ x: -50, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={{ type: "spring", damping: 16 }} className="mb-auto pt-2 sm:mb-2 sm:pt-0">
          <div className="text-[11px] uppercase tracking-[0.5em] text-cyan-200/80">Anti-gravity endless racing</div>
          <h1 className="title font-display">
            <span data-text="NEON">NEON</span>
            <span data-text="VELOCITY">VELOCITY</span>
          </h1>
        </motion.div>
        <div className="sm:hidden"><Wallet /></div>
        <motion.div initial={{ y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.15 }} className="flex max-w-sm flex-col gap-2">
          <Button variant="primary" onClick={startRun} className="!py-4 text-2xl">▶ PLAY</Button>
          <div className="grid grid-cols-2 gap-2">
            {items.map(([id, label, icon]) => (
              <Button key={id} onClick={() => setScreen(id)} className="!justify-start !px-3 !text-xs">
                <span className="w-5 text-base">{icon}</span> {label}
                {id === "missions" && dailyLeft > 0 && <span className="ml-auto rounded-full bg-fuchsia-500 px-1.5 text-[10px]">{dailyLeft}</span>}
              </Button>
            ))}
          </div>
          <div className="flex justify-between text-xs uppercase tracking-widest text-cyan-100/70">
            <span>Riding: {boardById(equipped).name}</span>
            <span>Best: {best.toLocaleString()} m</span>
          </div>
        </motion.div>
      </div>
    </motion.div>
  );
}

export function PauseMenu() {
  const settings = useUI((s) => s.pauseSettings);
  const setSettings = useUI((s) => s.setPauseSettings);
  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="absolute inset-0 flex items-center justify-center overflow-y-auto bg-[#050316]/70 p-4 backdrop-blur-sm">
      <motion.div initial={{ scale: 0.9, y: 20 }} animate={{ scale: 1, y: 0 }} className="panel my-auto flex w-full max-w-sm flex-col gap-3 p-6">
        <h2 className="text-center font-display text-3xl tracking-widest text-cyan-200">{settings ? "SETTINGS" : "PAUSED"}</h2>
        {settings ? (
          <>
            <SettingsBody inRun />
            <Button onClick={() => setSettings(false)}>← Back</Button>
          </>
        ) : (
          <>
            <Button variant="primary" onClick={resumeGame}>▶ Resume</Button>
            <Button onClick={startRun}>↻ Restart</Button>
            <Button onClick={() => setSettings(true)}>⚙ Settings</Button>
            <Button variant="danger" onClick={quitToMenu}>⌂ Main Menu</Button>
            <p className="text-center text-[11px] text-cyan-100/60">Coins and progress from this run are kept.</p>
          </>
        )}
      </motion.div>
    </motion.div>
  );
}

function CountUp({ to }: { to: number }) {
  const [v, setV] = useState(0);
  useEffect(() => {
    let raf = 0;
    const t0 = performance.now();
    const tick = (now: number) => {
      const k = Math.max(0, Math.min(1, (now - t0) / 900));
      setV(Math.round(to * (1 - Math.pow(1 - k, 3))));
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [to]);
  return <>{v.toLocaleString()}</>;
}

export function GameOver() {
  const r = useUI((s) => s.result);
  if (!r) return null;
  const dist = Math.floor(r.run.distance);
  const score = Math.floor(r.run.score);
  const newBest = dist > r.prevBestDistance;
  const diff = dist - r.prevBestDistance;

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="absolute inset-0 overflow-y-auto bg-gradient-to-b from-[#160022]/80 to-[#02030f]/90">
      <div className="flex min-h-full items-center justify-center p-4">
        <motion.div initial={{ y: 40, scale: 0.95 }} animate={{ y: 0, scale: 1 }} className="panel w-full max-w-lg p-5 sm:p-7">
          <h2 className="title-small text-center font-display">RUN TERMINATED</h2>
          {newBest && (
            <motion.div animate={{ scale: [1, 1.08, 1] }} transition={{ repeat: Infinity, duration: 1.2 }} className="mt-1 text-center font-display text-sm text-amber-300">★ NEW PERSONAL BEST ★</motion.div>
          )}
          <div className="mt-4 text-center">
            <div className="hud-label">Final score</div>
            <div className="font-display text-5xl text-white"><CountUp to={score} /></div>
            <div className="text-xs text-cyan-100/60">Previous best score: {r.prevBestScore.toLocaleString()}</div>
          </div>
          <div className="mt-4 grid grid-cols-3 gap-2 text-center">
            <Stat label="Distance" value={<><CountUp to={dist} /> m</>} />
            <Stat label="Coins" value={<span className="inline-flex items-center gap-1.5 text-amber-300"><CoinIcon /><CountUp to={r.run.coins + r.coinsBonus} /></span>} sub={r.coinsBonus ? `incl. +${r.coinsBonus} bonus` : undefined} />
            <Stat label="XP earned" value={<span className="text-violet-300">+<CountUp to={r.xp} /></span>} />
          </div>
          <div className="mt-3 rounded-lg bg-white/5 px-3 py-2 text-center text-sm text-cyan-100">
            {newBest ? `You beat your best by ${diff.toLocaleString()} m!` : `Personal best ${r.prevBestDistance.toLocaleString()} m — ${(-diff).toLocaleString()} m to go`}
          </div>
          <div className="mt-2 text-center text-xs text-cyan-100/60">{r.run.avoided} obstacles avoided · {r.run.powerups} power-ups · {Math.floor(r.run.time)}s survived</div>

          {r.levelUps.length > 0 && <div className="mt-3 text-center font-display text-violet-300">▲ LEVEL {r.levelUps[r.levelUps.length - 1]} REACHED</div>}
          {(r.missions.length > 0 || r.achievements.length > 0) && (
            <div className="mt-3 max-h-36 space-y-1 overflow-y-auto text-sm">
              {r.missions.map((m, i) => (
                <div key={i} className="rounded border border-emerald-400/40 bg-emerald-400/10 px-3 py-1 text-emerald-200">✔ {m}</div>
              ))}
              {r.achievements.map((id) => {
                const a = ACHIEVEMENTS.find((x) => x.id === id)!;
                return (
                  <div key={id} className="rounded border border-amber-300/40 bg-amber-300/10 px-3 py-1 text-amber-200">
                    🏆 {a.name} (+{a.coins} coins){a.board && ` — ${boardById(a.board).name} unlocked!`}
                  </div>
                );
              })}
            </div>
          )}
          <div className="mt-5 grid grid-cols-2 gap-3">
            <Button variant="primary" onClick={startRun}>↻ Retry</Button>
            <Button onClick={quitToMenu}>⌂ Main Menu</Button>
          </div>
          <p className="mt-2 text-center text-[10px] uppercase tracking-widest text-cyan-100/40">Press Enter or R to retry</p>
        </motion.div>
      </div>
    </motion.div>
  );
}

function Stat({ label, value, sub }: { label: string; value: React.ReactNode; sub?: string }) {
  return (
    <div className="rounded-lg border border-cyan-300/20 bg-cyan-300/5 py-2">
      <div className="hud-label">{label}</div>
      <div className="font-display text-lg text-white">{value}</div>
      {sub && <div className="text-[10px] text-amber-200/70">{sub}</div>}
    </div>
  );
}
