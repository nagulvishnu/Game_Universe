import { motion } from "framer-motion";
import { useState } from "react";
import { ACHIEVEMENTS, formatGoal, MISSIONS, type Goal } from "../game/missions";
import { useStore, type Difficulty, type Graphics, type Screen } from "../game/store";
import { getVehicle } from "../game/vehicles";
import { CIRCUITS, ENVS, ENV_ORDER, MODES, TRAFFIC_LEVELS, TRIALS, trialPar, type EnvId, type ModeId } from "../game/world-data";
import { audio } from "../game/audio";
import { fmtTime } from "../game/session";
import { cn } from "../utils/cn";
import { Button, click, Panel, Wallet } from "./common";

export function MainMenu() {
  const go = useStore((s) => s.go);
  const equipped = useStore((s) => s.equipped);
  const v = getVehicle(equipped);
  const lastRun = useStore((s) => s.run);
  const startRun = useStore((s) => s.startRun);
  const items: [string, Screen][] = [
    ["Game Modes", "modes"],
    ["Vehicle Garage", "garage"],
    ["Upgrades", "upgrades"],
    ["Customization", "custom"],
    ["Missions", "missions"],
    ["Achievements", "achievements"],
    ["Statistics", "stats"],
    ["Settings", "settings"],
  ];
  return (
    <div className="pointer-events-none absolute inset-0 flex flex-col text-white">
      <div className="flex justify-end p-4">
        <Wallet />
      </div>
      <motion.div initial={{ y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="pointer-events-auto mt-auto w-full max-w-md p-4 sm:p-8 min-[901px]:my-auto [@media(max-height:620px)]:py-2">
        <h1 className="font-black uppercase italic leading-[0.85] tracking-tighter drop-shadow-2xl">
          <span className="block text-5xl sm:text-7xl">Road Rush:</span>
          <span className="block bg-gradient-to-r from-red-500 via-orange-400 to-amber-300 bg-clip-text pr-3 text-5xl text-transparent sm:text-7xl">Extreme</span>
        </h1>
        <p className="mt-2 text-xs uppercase tracking-[0.3em] text-white/50">Cars &amp; superbikes · real roads</p>
        <Button variant="primary" className="mt-5 w-full py-4 text-xl italic" onClick={() => (lastRun ? startRun({ ...lastRun, vehicleId: equipped }) : go("modes"))}>
          ▶ Play {lastRun ? `· ${MODES.find((m) => m.id === lastRun.mode)!.name}` : ""}
        </Button>
        <div className="mt-2 grid grid-cols-2 gap-2">
          {items.map(([label, s]) => (
            <Button key={s} onClick={() => go(s)} className="bg-black/50 text-left">
              {label}
            </Button>
          ))}
        </div>
        <p className="mt-3 text-xs text-white/50">
          Equipped: <b className="text-white">{v.name}</b>
        </p>
      </motion.div>
    </div>
  );
}

export function ModesScreen() {
  const { equipped, records, startRun, go } = useStore();
  const [mode, setMode] = useState<ModeId | null>(null);
  const v = getVehicle(equipped);
  const best = (m: Record<string, number>, id: string) => (m[`${id}:${v.cat}`] ? fmtTime(m[`${id}:${v.cat}`]) : "—");
  const card = (key: string, title: string, sub: string, right: string, onClick: () => void) => (
    <button
      key={key}
      onClick={() => {
        click();
        onClick();
      }}
      className="flex w-full items-center gap-3 rounded-xl bg-white/5 p-3 text-left ring-1 ring-white/10 transition hover:bg-red-500/20 hover:ring-red-400/60"
    >
      <div className="min-w-0 flex-1">
        <div className="font-black uppercase italic">{title}</div>
        <div className="text-xs text-white/55">{sub}</div>
      </div>
      <div className="shrink-0 text-right text-xs text-amber-300">{right}</div>
    </button>
  );
  const envCard = (id: EnvId | "tour", onClick: () => void) => (
    <button
      key={id}
      onClick={() => {
        click();
        onClick();
      }}
      className="h-20 rounded-xl p-3 text-left font-black uppercase italic ring-1 ring-white/15 transition hover:scale-[1.03]"
      style={{ background: id === "tour" ? "linear-gradient(135deg,#2f6fc4,#ff9a52,#47603a)" : `linear-gradient(160deg, ${ENVS[id].skyTop}, ${ENVS[id].skyBottom} 55%, ${ENVS[id].ground})`, textShadow: "0 2px 6px #000" }}
    >
      {id === "tour" ? "World Tour" : ENVS[id].name}
    </button>
  );
  return (
    <Panel title={mode ? MODES.find((m) => m.id === mode)!.name : "Game Modes"}>
      <div className="mb-3 flex items-center justify-between rounded-lg bg-white/5 px-3 py-2 text-sm">
        <span>
          Riding <b>{v.name}</b>
        </span>
        <Button className="py-1 text-xs" onClick={() => go("garage")}>Change</Button>
      </div>
      <div className="space-y-2">
        {!mode && MODES.map((m) => card(m.id, `${m.icon}  ${m.name}`, m.desc, "›", () => setMode(m.id)))}
        {mode && (
          <Button className="mb-1" onClick={() => setMode(null)}>‹ All modes</Button>
        )}
        {mode === "circuit" && CIRCUITS.map((c) => card(c.id, c.name, `${ENVS[c.env].name} · ${c.laps} laps · ${c.difficulty}`, `Win ◉${c.reward}\nBest ${best(records.bestRace, c.id)}`, () => startRun({ mode, trackId: c.id, vehicleId: equipped })))}
        {mode === "timetrial" &&
          TRIALS.map((t) => card(t.id, t.name, `${ENVS[t.env].name} · ${(t.length / 1000).toFixed(1)} km · ${["No medal", "🥉 Bronze", "🥈 Silver", "🥇 Gold"][records.medals[t.id] ?? 0]}`, `Gold ${fmtTime(trialPar(t.length)[0])} · Best ${best(records.bestTrial, t.id)}`, () => startRun({ mode, trackId: t.id, vehicleId: equipped })))}
        {mode === "traffic" && TRAFFIC_LEVELS.map((t) => card(t.id, t.name, `${ENVS[t.env].name} · ${(t.distance / 1000).toFixed(1)} km · traffic ×${t.density}`, `◉${t.reward} · Best ${best(records.bestRace, t.id)}`, () => startRun({ mode, trackId: t.id, vehicleId: equipped })))}
        {(mode === "endless" || mode === "free") && (
          <>
            <p className="text-sm text-white/60">{mode === "free" ? "Choose where to start. All six regions connect into one loop." : "Choose a road. World Tour changes region every 2.2 km."}</p>
            <div className="grid grid-cols-2 gap-2">
              {mode === "endless" && envCard("tour", () => startRun({ mode, env: "tour", vehicleId: equipped }))}
              {ENV_ORDER.map((e) => envCard(e, () => startRun({ mode, env: e, vehicleId: equipped })))}
            </div>
          </>
        )}
      </div>
    </Panel>
  );
}

export function GoalsScreen({ kind }: { kind: "missions" | "achievements" }) {
  const { stats, claimed } = useStore();
  const list: Goal[] = kind === "missions" ? MISSIONS : ACHIEVEMENTS;
  return (
    <Panel title={kind === "missions" ? "Missions" : "Achievements"}>
      <p className="mb-3 text-sm text-white/60">
        {list.filter((g) => claimed.includes(g.id)).length} / {list.length} completed · rewards are paid automatically
      </p>
      <div className="space-y-2">
        {list.map((g) => {
          const done = claimed.includes(g.id);
          return (
            <div key={g.id} className={cn("rounded-xl p-3 ring-1", done ? "bg-emerald-500/15 ring-emerald-400/40" : "bg-white/5 ring-white/10")}>
              <div className="flex justify-between gap-2">
                <div>
                  <div className="font-black uppercase italic">{done ? "✓ " : kind === "achievements" ? "🏆 " : ""}{g.title}</div>
                  <div className="text-xs text-white/60">{g.desc}</div>
                </div>
                <div className="shrink-0 text-right text-xs">
                  <div className="text-amber-300">◉ {g.coins}</div>
                  <div className="text-orange-300">+{g.xp} XP</div>
                  {g.unlock && <div className="text-cyan-300">+ exclusive {g.unlock[0]}</div>}
                </div>
              </div>
              <div className="mt-2 flex items-center gap-2 text-xs">
                <div className="h-1.5 flex-1 overflow-hidden rounded bg-white/10">
                  <div className="h-full bg-gradient-to-r from-red-500 to-amber-400" style={{ width: `${done ? 100 : Math.min(100, (stats[g.stat] / g.target) * 100)}%` }} />
                </div>
                <span className="text-white/60">{done ? "Complete" : formatGoal(g, stats[g.stat])}</span>
              </div>
            </div>
          );
        })}
      </div>
    </Panel>
  );
}

export function StatsScreen() {
  const { stats, records, owned, coins, xp } = useStore();
  const rows: [string, string][] = [
    ["Total coins", coins.toLocaleString()],
    ["Total XP", xp.toLocaleString()],
    ["Races completed", String(stats.totalRaces)],
    ["Wins", String(stats.wins)],
    ["Distance driven", `${(stats.totalDistance / 1000).toFixed(1)} km`],
    ["Best speed", `${Math.round(stats.bestSpeed)} km/h`],
    ["Longest endless run", `${(stats.bestEndless / 1000).toFixed(2)} km`],
    ["Drift score", Math.round(stats.driftScore).toLocaleString()],
    ["Near misses", String(stats.nearMisses)],
    ["Overtakes", String(stats.overtakes)],
    ["Vehicles unlocked", `${owned.length} / 20`],
    ["Time on the road", `${Math.floor(stats.playTime / 60)} min`],
  ];
  const name = (key: string) => {
    const [id, cat] = key.split(":");
    const t = [...CIRCUITS, ...TRIALS, ...TRAFFIC_LEVELS].find((c) => c.id === id);
    return `${t?.name ?? id} (${cat})`;
  };
  const table = (title: string, m: Record<string, number>) =>
    Object.keys(m).length > 0 && (
      <div className="mt-4">
        <h3 className="mb-1 text-xs font-bold uppercase tracking-widest text-orange-400">{title}</h3>
        {Object.entries(m).map(([k, v]) => (
          <div key={k} className="flex justify-between border-b border-white/5 py-1 text-sm">
            <span className="text-white/70">{name(k)}</span>
            <span className="font-mono">{fmtTime(v)}</span>
          </div>
        ))}
      </div>
    );
  return (
    <Panel title="Statistics">
      <div className="grid grid-cols-2 gap-2">
        {rows.map(([l, v]) => (
          <div key={l} className="rounded-lg bg-white/5 p-3">
            <div className="text-[11px] uppercase text-white/50">{l}</div>
            <div className="text-lg font-black">{v}</div>
          </div>
        ))}
      </div>
      {table("Best lap times", records.bestLap)}
      {table("Best race times", records.bestRace)}
      {table("Time trial records", records.bestTrial)}
    </Panel>
  );
}

export function Slider({ label, value, onChange }: { label: string; value: number; onChange: (v: number) => void }) {
  return (
    <label className="block">
      <div className="flex justify-between text-sm">
        <span>{label}</span>
        <span className="text-white/50">{Math.round(value * 100)}%</span>
      </div>
      <input type="range" min={0} max={1} step={0.05} value={value} onChange={(e) => onChange(Number(e.target.value))} className="w-full accent-red-500" />
    </label>
  );
}

function Choice<T extends string | number>({ label, value, options, onChange }: { label: string; value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <div>
      <div className="mb-1 text-sm">{label}</div>
      <div className="flex gap-1">
        {options.map(([v, text]) => (
          <Button key={String(v)} variant={v === value ? "primary" : "ghost"} className="flex-1 px-2 text-xs" onClick={() => onChange(v)}>
            {text}
          </Button>
        ))}
      </div>
    </div>
  );
}

export function SettingsScreen() {
  const { settings, setSettings, reset } = useStore();
  const [confirm, setConfirm] = useState(false);
  const volume = (p: { music?: number; sfx?: number }) => {
    audio.unlock();
    setSettings(p);
  };
  return (
    <Panel title="Settings">
      <div className="space-y-4">
        <Choice<Graphics> label="Graphics quality" value={settings.graphics} onChange={(graphics) => setSettings({ graphics })} options={[["low", "Low"], ["medium", "Medium"], ["high", "High"]]} />
        <Choice<Difficulty> label="AI difficulty" value={settings.difficulty} onChange={(difficulty) => setSettings({ difficulty })} options={[["easy", "Easy"], ["medium", "Medium"], ["hard", "Hard"]]} />
        <Choice<number> label="Steering assist (road following)" value={settings.assist} onChange={(assist) => setSettings({ assist })} options={[[0, "Off"], [0.35, "Light"], [0.65, "Normal"], [0.95, "Strong"]]} />
        <Choice<"auto" | "on" | "off"> label="On-screen touch controls" value={settings.touch} onChange={(touch) => setSettings({ touch })} options={[["auto", "Auto"], ["on", "On"], ["off", "Off"]]} />
        <Slider label="Music volume" value={settings.music} onChange={(music) => volume({ music })} />
        <Slider label="Sound effects volume" value={settings.sfx} onChange={(sfx) => volume({ sfx })} />
        <div className="rounded-lg bg-white/5 p-3 text-xs leading-6 text-white/70">
          <b className="text-white">Keyboard:</b> W/↑ throttle · S/↓ brake &amp; reverse · A D/← → steer · Space handbrake/drift · Shift nitro · C camera · Esc pause
          <br />
          <b className="text-white">Gamepad:</b> left stick steer · RT/LT throttle &amp; brake · A handbrake · X/RB nitro · Y camera · Start pause
        </div>
        {confirm ? (
          <div className="flex items-center gap-2">
            <span className="text-sm text-red-300">Erase all progress?</span>
            <Button variant="danger" onClick={() => { reset(); setConfirm(false); }}>Yes, erase</Button>
            <Button onClick={() => setConfirm(false)}>Cancel</Button>
          </div>
        ) : (
          <Button variant="danger" onClick={() => setConfirm(true)}>Reset progress</Button>
        )}
      </div>
    </Panel>
  );
}
