import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useMemo, useRef, useState } from "react";
import { audio } from "../game/audio";
import { pushInputEvent, touch } from "../game/input";
import { fmtTime, GameSession, ordinal } from "../game/session";
import { useStore, type RunConfig } from "../game/store";
import { getVehicle, BIKES, CARS } from "../game/vehicles";
import GameScene, { cameraNames } from "../three/GameScene";
import { Button } from "./common";
import { Slider } from "./Menus";

/** Re-render the HUD ~20 times a second without coupling it to the render loop. */
function useTicker(ms = 50) {
  const [, set] = useState(0);
  useEffect(() => {
    const id = window.setInterval(() => set((n) => n + 1), ms);
    return () => window.clearInterval(id);
  }, [ms]);
}

function Speedometer({ session }: { session: GameSession }) {
  const st = session.player;
  const kmh = Math.round(session.speedKmh);
  const max = Math.ceil((session.perf.top * 3.6 * 1.2) / 50) * 50;
  const arc = 270;
  const angle = (v: number) => -135 + (Math.min(v, max) / max) * arc;
  const C = 2 * Math.PI * 80;
  const frac = (arc / 360) * Math.min(1, kmh / max);
  const gear = st.gear === -1 ? "R" : st.gear === 0 ? "N" : st.gear;
  return (
    <svg viewBox="0 0 200 200" className="h-32 w-32 drop-shadow-xl sm:h-48 sm:w-48">
      <circle cx="100" cy="100" r="94" fill="rgba(5,7,12,0.7)" stroke="rgba(255,255,255,0.12)" />
      <g transform="rotate(135 100 100)" fill="none" strokeWidth="9">
        <circle cx="100" cy="100" r="80" stroke="rgba(255,255,255,0.12)" strokeDasharray={`${(C * arc) / 360} ${C}`} />
        <circle cx="100" cy="100" r="80" stroke={st.nitroOn ? "#38bdf8" : "#ff4438"} strokeDasharray={`${C * frac} ${C}`} style={{ transition: "stroke-dasharray 80ms linear" }} />
        <circle cx="100" cy="100" r="68" strokeWidth="4" stroke={st.rpm > 0.9 ? "#ef4444" : "#fbbf24"} strokeDasharray={`${2 * Math.PI * 68 * 0.75 * st.rpm} 999`} />
      </g>
      {Array.from({ length: 11 }, (_, i) => (
        <line key={i} x1="100" y1="13" x2="100" y2={i % 5 === 0 ? 24 : 19} stroke="white" opacity="0.5" transform={`rotate(${-135 + i * 27} 100 100)`} />
      ))}
      <line x1="100" y1="100" x2="100" y2="36" stroke="#fff" strokeWidth="2" opacity="0.35" style={{ transform: `rotate(${angle(kmh)}deg)`, transformOrigin: "100px 100px", transition: "transform 80ms linear" }} />
      <text x="100" y="108" textAnchor="middle" fill="#fff" fontSize="46" fontWeight="900" fontStyle="italic">{kmh}</text>
      <text x="100" y="125" textAnchor="middle" fill="#94a3b8" fontSize="11" letterSpacing="2">KM/H</text>
      <rect x="84" y="140" width="32" height="30" rx="6" fill="#111827" stroke="#fbbf24" />
      <text x="100" y="162" textAnchor="middle" fill="#fbbf24" fontSize="20" fontWeight="900">{gear}</text>
    </svg>
  );
}

function MiniMap({ session }: { session: GameSession }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const draw = () => {
      const g = ref.current?.getContext("2d");
      if (!g) return;
      const t = session.track;
      const size = 150;
      g.clearRect(0, 0, size, size);
      let map: (x: number, z: number) => [number, number];
      let from = 0;
      let to = t.samples.length;
      const circuit = session.config.mode === "circuit";
      const me = t.at(session.player.s);
      if (circuit) {
        let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
        for (const p of t.samples) {
          minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x); minZ = Math.min(minZ, p.z); maxZ = Math.max(maxZ, p.z);
        }
        const k = (size - 16) / Math.max(maxX - minX, maxZ - minZ);
        // x is mirrored so that right turns appear as right turns
        map = (x, z) => [size / 2 - (x - (minX + maxX) / 2) * k, size / 2 - (z - (minZ + maxZ) / 2) * k];
      } else {
        const c = Math.cos(me.heading), s = Math.sin(me.heading);
        map = (x, z) => {
          const dx = x - me.x, dz = z - me.z;
          const right = -dx * c + dz * s;
          const fwd = dx * s + dz * c;
          return [size / 2 + right * 0.25, size * 0.75 - fwd * 0.25];
        };
        const i = Math.floor(t.wrap(session.player.s) / 2);
        from = i - 60;
        to = i + 250;
        if (!t.closed) {
          from = Math.max(0, from);
          to = Math.min(t.samples.length, to);
        }
      }
      g.lineWidth = circuit ? 5 : 7;
      g.strokeStyle = "rgba(255,255,255,0.7)";
      g.lineJoin = "round";
      g.beginPath();
      for (let i = from; i <= to; i += 3) {
        if (circuit && i >= t.samples.length) break;
        const p = t.sample(i);
        const [x, y] = map(p.x, p.z);
        if (i === from) g.moveTo(x, y);
        else g.lineTo(x, y);
      }
      if (circuit) g.closePath();
      g.stroke();
      const dot = (s: number, d: number, color: string, r: number) => {
        const p = t.at(s);
        const [x, y] = map(p.x - Math.cos(p.heading) * d, p.z + Math.sin(p.heading) * d);
        g.fillStyle = color;
        g.beginPath();
        g.arc(x, y, r, 0, Math.PI * 2);
        g.fill();
      };
      if (circuit) dot(0, 0, "#22c55e", 4);
      if (!circuit) for (const c of session.traffic.cars) if (c.active && c.s - session.player.s < 250 && c.s - session.player.s > -60) dot(c.s, c.d, c.dir < 0 ? "#fb923c" : "#94a3b8", 2.5);
      for (const r of session.racers) dot(r.s, r.d, r.color, 3.5);
      dot(session.player.s, session.player.d, "#ff3b30", 5);
    };
    draw();
    const id = window.setInterval(draw, 80);
    return () => window.clearInterval(id);
  }, [session]);
  return <canvas ref={ref} width={150} height={150} className="h-24 w-24 rounded-xl bg-black/50 ring-1 ring-white/10 sm:h-36 sm:w-36" />;
}

function TouchControls() {
  const hold = (key: keyof typeof touch) => ({
    onPointerDown: (e: React.PointerEvent) => {
      e.preventDefault();
      audio.unlock();
      (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
      touch[key] = true;
    },
    onPointerUp: () => (touch[key] = false),
    onPointerCancel: () => (touch[key] = false),
    onLostPointerCapture: () => (touch[key] = false),
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
  });
  const cls = "pointer-events-auto flex touch-none select-none items-center justify-center rounded-2xl bg-black/45 font-black text-white ring-2 ring-white/25 active:bg-red-600/70";
  useEffect(() => () => {
    Object.keys(touch).forEach((k) => (touch[k as keyof typeof touch] = false));
  }, []);
  return (
    <>
      <div className="absolute bottom-3 left-3 flex gap-2">
        <div {...hold("left")} className={`${cls} h-20 w-20 text-3xl`}>◀</div>
        <div {...hold("right")} className={`${cls} h-20 w-20 text-3xl`}>▶</div>
      </div>
      <div className="absolute bottom-3 right-3 grid grid-cols-2 gap-2">
        <div {...hold("nitro")} className={`${cls} h-14 w-18 text-sm text-sky-300`}>NITRO</div>
        <div {...hold("hand")} className={`${cls} h-14 w-18 text-sm`}>DRIFT</div>
        <div {...hold("brake")} className={`${cls} h-20 w-18 text-sm`}>BRAKE</div>
        <div {...hold("gas")} className={`${cls} h-20 w-18 text-sm text-emerald-300`}>GAS</div>
      </div>
    </>
  );
}

function Hud({ session }: { session: GameSession }) {
  useTicker();
  const settings = useStore((s) => s.settings);
  const mode = session.config.mode;
  const st = session.player;
  const isTouch = settings.touch === "on" || (settings.touch === "auto" && window.matchMedia("(pointer: coarse)").matches);
  const count = Math.ceil(session.countdown - 0.6);
  const names = cameraNames(session.isBike);
  const box = "rounded-xl bg-black/55 px-3 py-1.5 text-white ring-1 ring-white/10 backdrop-blur-sm";
  const stat = (label: string, value: string, extra = "") => (
    <div className={box}>
      <div className="text-[10px] uppercase tracking-widest text-white/50">{label}</div>
      <div className={`font-black italic leading-tight tabular-nums sm:text-2xl ${extra}`}>{value}</div>
    </div>
  );
  const progress = mode === "traffic" || mode === "timetrial" ? Math.min(1, (st.s - session.startS) / (session.finishS - session.startS)) : 0;
  const missions = session.missionProgress();
  return (
    <div className="pointer-events-none absolute inset-0 select-none overflow-hidden">
      {st.nitroOn && <div className="absolute inset-0 shadow-[inset_0_0_120px_30px_rgba(56,189,248,0.35)]" />}
      {session.speedKmh > 190 && <div className="speedlines absolute inset-0" style={{ opacity: Math.min(0.6, (session.speedKmh - 190) / 200) + (st.nitroOn ? 0.25 : 0) }} />}

      <div className="absolute left-2 right-40 top-2 flex flex-wrap items-start gap-2 sm:left-4 sm:right-64 sm:top-4">
        {mode === "circuit" && (
          <>
            {stat("Position", `${ordinal(session.position)} / ${session.racers.length + 1}`, "text-amber-300")}
            {stat("Lap", `${Math.min(session.lap, session.laps)} / ${session.laps}`)}
            {stat("Time", fmtTime(session.time))}
            {session.lapTimes.length > 0 && stat("Best lap", fmtTime(Math.min(...session.lapTimes)))}
          </>
        )}
        {mode === "timetrial" && (
          <>
            {stat("Time", fmtTime(session.time), session.time > session.par[2] ? "text-red-400" : "")}
            {stat(session.time <= session.par[0] ? "Gold target" : session.time <= session.par[1] ? "Silver target" : "Bronze target", fmtTime(session.time <= session.par[0] ? session.par[0] : session.time <= session.par[1] ? session.par[1] : session.par[2]), "text-amber-300")}
            {stat("Checkpoint", `${session.checkpoints.filter((c) => c.passed).length} / 5`)}
          </>
        )}
        {(mode === "endless" || mode === "traffic") && (
          <>
            {stat("Score", Math.floor(session.score).toLocaleString(), "text-amber-300")}
            {stat("Distance", `${(session.distance / 1000).toFixed(2)} km`)}
            <div className={box}>
              <div className="text-[10px] uppercase tracking-widest text-white/50">Hull {Math.round(session.health)}%</div>
              <div className="mt-1 h-2.5 w-24 overflow-hidden rounded bg-white/15">
                <div className={`h-full ${session.health > 40 ? "bg-emerald-400" : "bg-red-500"}`} style={{ width: `${session.health}%` }} />
              </div>
            </div>
          </>
        )}
        {mode === "free" && (
          <>
            {stat("Distance", `${(session.distance / 1000).toFixed(2)} km`)}
            {stat("Region", session.track.theme(st.s).name)}
          </>
        )}
        {(mode === "endless" || mode === "free" || mode === "traffic") && stat("Coins", `◉ ${session.coins}`, "text-amber-300")}
        {session.driftScore > 0 && stat("Drift", session.driftScore.toLocaleString(), "text-fuchsia-300")}
      </div>

      <div className="absolute right-2 top-2 flex flex-col items-end gap-2 sm:right-4 sm:top-4">
        <div className="flex gap-2">
          <button className={`${box} pointer-events-auto text-xs font-bold`} onClick={() => pushInputEvent("camera")}>
            📷 {names[settings.camera % names.length]}
          </button>
          <button className={`${box} pointer-events-auto text-sm font-black`} onClick={() => pushInputEvent("pause")} aria-label="Pause">
            ❚❚
          </button>
        </div>
        <MiniMap session={session} />
        <div className="hidden w-52 space-y-1 sm:block [@media(max-height:640px)]:hidden">
          {missions.map((m) => (
            <div key={m.title} className="rounded-lg bg-black/45 px-2 py-1 text-[11px] text-white">
              <div className="flex justify-between gap-2">
                <span className="truncate text-white/80">{m.title}</span>
                <span className="shrink-0 text-amber-300">{m.text}</span>
              </div>
              <div className="h-0.5 bg-white/15">
                <div className="h-full bg-amber-400" style={{ width: `${m.pct}%` }} />
              </div>
            </div>
          ))}
        </div>
      </div>

      {progress > 0 && (
        <div className="absolute left-1/2 top-24 h-1.5 w-52 -translate-x-1/2 overflow-hidden rounded bg-black/50 sm:top-4 sm:w-72">
          <div className="h-full bg-gradient-to-r from-red-500 to-amber-300" style={{ width: `${progress * 100}%` }} />
        </div>
      )}

      <div className="absolute left-1/2 top-[22%] flex -translate-x-1/2 flex-col items-center gap-1">
        <AnimatePresence>
          {session.popups.map((p) => (
            <motion.div
              key={p.id}
              initial={{ scale: 1.5, opacity: 0, y: 10 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -18 }}
              className={`whitespace-nowrap text-lg font-black uppercase italic sm:text-2xl ${{ good: "text-emerald-300", bad: "text-red-400", info: "text-white", gold: "text-amber-300" }[p.tone]}`}
              style={{ textShadow: "0 2px 8px #000" }}
            >
              {p.text}
            </motion.div>
          ))}
        </AnimatePresence>
        {session.driftBank > 30 && <div className="text-xl font-black italic text-fuchsia-300" style={{ textShadow: "0 2px 8px #000" }}>DRIFT {Math.round(Math.abs(st.drift) * 57.3)}° · {Math.round(session.driftBank)}</div>}
      </div>

      {(session.phase === "countdown" || (mode !== "free" && mode !== "endless" && session.time > 0 && session.time < 0.8)) && count <= 3 && (
        <motion.div key={Math.max(0, count)} initial={{ scale: 2.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="absolute inset-x-0 top-[34%] text-center text-8xl font-black italic text-white" style={{ textShadow: "0 0 30px #ef4444" }}>
          {count > 0 ? count : "GO!"}
        </motion.div>
      )}
      {(mode === "endless" || mode === "free") && session.time < 6 && !isTouch && (
        <div className="absolute inset-x-0 bottom-3 pr-52 text-center text-sm font-bold text-white/90" style={{ textShadow: "0 1px 4px #000" }}>
          W accelerate · A / D steer · Space drift · Shift nitro · C camera
        </div>
      )}

      <div className={`absolute flex items-end gap-3 ${isTouch ? "bottom-40 right-2 scale-90 sm:bottom-3 sm:right-44 sm:scale-100" : "bottom-3 right-3"}`}>
        <div className="flex flex-col items-center gap-1">
          <div className="relative h-28 w-4 overflow-hidden rounded-full bg-black/60 ring-1 ring-white/20 sm:h-40">
            <div className="absolute bottom-0 w-full bg-gradient-to-t from-blue-600 to-cyan-300" style={{ height: `${st.nitro * 100}%` }} />
          </div>
          <span className="text-[10px] font-black text-sky-300">N₂O</span>
        </div>
        <Speedometer session={session} />
      </div>
      {isTouch && <TouchControls />}
    </div>
  );
}

function PauseMenu({ session, onQuit }: { session: GameSession; onQuit: (to: "menu" | "garage") => void }) {
  const { restartRun, settings, setSettings, owned, startRun } = useStore();
  const mode = session.config.mode;
  const names = cameraNames(session.isBike);
  const bank = () => session.commit(false);
  return (
    <div className="absolute inset-0 z-20 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <motion.div initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="max-h-full w-full max-w-sm space-y-3 overflow-y-auto rounded-2xl bg-[#0d1018] p-5 text-white ring-1 ring-white/15">
        <h2 className="text-center text-3xl font-black uppercase italic">Paused</h2>
        <Button variant="primary" className="w-full py-3" onClick={() => (session.paused = false)}>Resume</Button>
        <Button className="w-full" onClick={() => { bank(); restartRun(); }}>Restart</Button>
        <Button className="w-full" onClick={() => setSettings({ camera: (settings.camera + 1) % names.length })}>Camera: {names[settings.camera % names.length]}</Button>
        {mode === "free" && (
          <label className="block text-sm">
            Test another vehicle
            <select
              className="mt-1 w-full rounded-lg bg-white/10 p-2 text-white"
              value={session.spec.id}
              onChange={(e) => {
                bank();
                const env = session.track.at(session.player.s).env;
                startRun({ mode, env, vehicleId: e.target.value });
              }}
            >
              {[...CARS, ...BIKES].map((v) => (
                <option key={v.id} value={v.id} className="bg-slate-900">
                  {v.name}
                  {owned.includes(v.id) ? "" : " (test drive)"}
                </option>
              ))}
            </select>
          </label>
        )}
        <Slider label="Music" value={settings.music} onChange={(music) => setSettings({ music })} />
        <Slider label="Effects" value={settings.sfx} onChange={(sfx) => setSettings({ sfx })} />
        <div className="grid grid-cols-2 gap-2">
          <Button onClick={() => { bank(); onQuit("garage"); }}>Garage</Button>
          <Button variant="danger" onClick={() => { bank(); onQuit("menu"); }}>Quit to menu</Button>
        </div>
        {(mode === "free" || mode === "endless") && <p className="text-center text-xs text-white/45">Coins & distance are saved when you leave.</p>}
      </motion.div>
    </div>
  );
}

function Results({ session, onQuit }: { session: GameSession; onQuit: (to: "menu" | "garage" | "modes") => void }) {
  const restartRun = useStore((s) => s.restartRun);
  const r = session.result!;
  const row = (l: string, v: string, cls = "") => (
    <div className="flex justify-between border-b border-white/5 py-1">
      <span className="text-white/60">{l}</span>
      <span className={`font-bold tabular-nums ${cls}`}>{v}</span>
    </div>
  );
  return (
    <div className="absolute inset-0 z-20 flex items-center justify-center bg-black/60 p-3 backdrop-blur-sm">
      <motion.div initial={{ y: 60, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="flex max-h-full w-full max-w-2xl flex-col rounded-2xl bg-[#0d1018]/95 text-white ring-1 ring-white/15">
        <div className={`rounded-t-2xl bg-gradient-to-r p-4 text-center ${r.success ? "from-red-600 to-orange-500" : "from-slate-700 to-slate-600"}`}>
          <div className="text-xs uppercase tracking-[0.3em] text-white/70">{r.subtitle}</div>
          <motion.h2 initial={{ scale: 2 }} animate={{ scale: 1 }} transition={{ type: "spring" }} className="text-4xl font-black uppercase italic">
            {r.position === 1 ? "🏆 " : ""}{r.title}
          </motion.h2>
          {r.medal !== undefined && <div className="text-lg">{["No medal", "🥉 Bronze medal", "🥈 Silver medal", "🥇 Gold medal"][r.medal]}</div>}
        </div>
        <div className="grid min-h-0 gap-4 overflow-y-auto p-4 text-sm sm:grid-cols-2">
          <div>
            {r.position && row("Finishing position", `${ordinal(r.position)} of ${r.entrants}`, "text-amber-300")}
            {row("Total time", fmtTime(r.time))}
            {r.bestLap !== undefined && row("Best lap", fmtTime(r.bestLap))}
            {row("Distance", `${(r.distance / 1000).toFixed(2)} km`)}
            {row("Top speed", `${Math.round(r.topSpeed)} km/h`)}
            {row("Near misses / overtakes", `${session.nearMisses} / ${session.overtakes}`)}
            {row("Crashes", String(session.crashes))}
            {r.previousBest !== undefined && row("Previous best", session.config.mode === "endless" ? `${(r.previousBest / 1000).toFixed(2)} km` : fmtTime(r.previousBest))}
            {r.newBest && <div className="mt-1 text-center font-black text-emerald-300">★ NEW PERSONAL BEST ★</div>}
            {r.targets && r.targets.map(([l, t]) => row(`${l} target`, fmtTime(t), r.time <= t && r.medal ? "text-emerald-300" : ""))}
            {r.standings && (
              <div className="mt-3">
                {r.standings.map((s, i) => (
                  <div key={s.name} className={`flex justify-between rounded px-2 py-0.5 ${s.you ? "bg-red-500/30 font-bold" : ""}`}>
                    <span>{i + 1}. {s.name} <span className="text-white/40">{s.you ? getVehicle(session.spec.id).name : ""}</span></span>
                    <span className="tabular-nums">{fmtTime(s.time)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
          <div>
            <h3 className="text-xs font-bold uppercase tracking-widest text-orange-400">Rewards</h3>
            {r.breakdown.map(([l, v]) => row(l, `◉ ${v}`))}
            <motion.div initial={{ scale: 0.6 }} animate={{ scale: 1 }} transition={{ delay: 0.25, type: "spring" }} className="my-2 flex justify-around rounded-xl bg-white/5 p-3">
              <div className="text-2xl font-black text-amber-300">◉ +{r.coins.toLocaleString()}</div>
              <div className="text-2xl font-black text-orange-400">+{r.xp} XP</div>
            </motion.div>
            {r.completed.map((g) => (
              <div key={g.id} className="mb-1 rounded-lg bg-emerald-500/15 px-2 py-1 ring-1 ring-emerald-400/30">
                ✓ <b>{g.title}</b> <span className="text-amber-300">+◉{g.coins}</span> <span className="text-orange-300">+{g.xp}XP</span>
                {g.unlock && <span className="text-cyan-300"> · new {g.unlock[0]} unlocked</span>}
              </div>
            ))}
            {session.missionProgress().map((m) => row(m.title, m.text, "text-xs"))}
          </div>
        </div>
        <div className="flex flex-wrap gap-2 border-t border-white/10 p-3">
          <Button variant="primary" className="flex-1" onClick={restartRun}>↻ Race again</Button>
          <Button onClick={() => onQuit("modes")}>Modes</Button>
          <Button onClick={() => onQuit("garage")}>Garage</Button>
          <Button onClick={() => onQuit("menu")}>Menu</Button>
        </div>
      </motion.div>
    </div>
  );
}

function ActiveRun({ config }: { config: RunConfig }) {
  const session = useMemo(() => new GameSession(config), [config]);
  const go = useStore((s) => s.go);
  const music = useStore((s) => s.settings.music);
  const sfx = useStore((s) => s.settings.sfx);
  useEffect(() => audio.setVolumes(music, sfx), [music, sfx]);
  useEffect(() => {
    // bank progress if the tab is closed mid-run
    const bank = () => session.commit(false);
    window.addEventListener("pagehide", bank);
    return () => window.removeEventListener("pagehide", bank);
  }, [session]);
  useTicker(120);
  return (
    <div className="absolute inset-0">
      <GameScene session={session} />
      {session.phase !== "finished" && <Hud session={session} />}
      {session.paused && session.phase !== "finished" && <PauseMenu session={session} onQuit={go} />}
      {session.phase === "finished" && session.result && <Results session={session} onQuit={go} />}
    </div>
  );
}

export default function GameScreen() {
  const run = useStore((s) => s.run)!;
  const runKey = useStore((s) => s.runKey);
  // a fresh object per restart guarantees a fresh session
  const config = useMemo(() => ({ ...run }), [run, runKey]); // eslint-disable-line react-hooks/exhaustive-deps
  return <ActiveRun key={runKey} config={config} />;
}
