import { motion } from "framer-motion";
import { useEffect, useState } from "react";
import { UPGRADES, UPGRADE_MAX, boardById, upgradeCost } from "../game/config";
import { sfx, setVolumes } from "../game/audio";
import { ACHIEVEMENTS, MISSIONS, dailyFor, levelFromXp, tierReward, tierTarget, type MissionDef } from "../game/progression";
import { useProfile, type Quality } from "../store/profile";
import { Bar, Button, CoinIcon, Page } from "./common";

export function Upgrades() {
  const { upgrades, wallet, buyUpgrade } = useProfile();
  return (
    <Page title="UPGRADES">
      <div className="grid gap-3 sm:grid-cols-2">
        {UPGRADES.map((u, i) => {
          const level = upgrades[u.id];
          const max = level >= UPGRADE_MAX;
          const cost = upgradeCost(u.base, level);
          return (
            <motion.div key={u.id} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }} className="panel flex flex-col gap-2 p-4">
              <div className="flex items-center gap-3">
                <span className="text-3xl">{u.icon}</span>
                <div>
                  <div className="font-display text-sm text-white">{u.name}</div>
                  <div className="text-xs text-cyan-100/60">{u.desc}</div>
                </div>
              </div>
              <div className="flex gap-1">
                {Array.from({ length: UPGRADE_MAX }, (_, n) => (
                  <div key={n} className={`h-2 flex-1 rounded-sm ${n < level ? "bg-cyan-300 shadow-[0_0_8px_#2ee6ff]" : "bg-white/10"}`} />
                ))}
              </div>
              <div className="flex justify-between text-xs">
                <span className="text-cyan-200">Now: {u.effect(level)}</span>
                {!max && <span className="text-fuchsia-300">Next: {u.effect(level + 1)}</span>}
              </div>
              <Button variant="primary" disabled={max || wallet < cost} onClick={() => buyUpgrade(u.id) && sfx.reward()}>
                {max ? "MAXED" : <span className="inline-flex items-center gap-2">Upgrade <CoinIcon /> {cost.toLocaleString()}</span>}
              </Button>
            </motion.div>
          );
        })}
      </div>
    </Page>
  );
}

function MissionRow({ title, progress, target, coins, xp, done, tag }: { title: string; progress: number; target: number; coins: number; xp: number; done?: boolean; tag?: string }) {
  return (
    <div className={`panel p-3 ${done ? "!border-emerald-400/60" : ""}`}>
      <div className="flex justify-between gap-3 text-sm text-white">
        <span>{done && "✔ "}{title} {tag && <span className="ml-1 text-[10px] text-violet-300">{tag}</span>}</span>
        <span className="shrink-0 text-xs text-amber-300">{coins}c · {xp}xp</span>
      </div>
      <Bar value={progress / target} className="mt-2" color={done ? "#4dffb0" : "#2ee6ff"} />
      <div className="mt-1 text-right text-[11px] text-cyan-100/60">{Math.floor(Math.min(progress, target)).toLocaleString()} / {target.toLocaleString()}</div>
    </div>
  );
}

export function Missions() {
  const { missions, daily, dailyKey, ensureDaily } = useProfile();
  useEffect(() => ensureDaily(), [ensureDaily]);
  return (
    <Page title="MISSIONS">
      <h3 className="hud-label !text-fuchsia-300">Today’s daily missions · reset at midnight</h3>
      {dailyFor(dailyKey).map((m: MissionDef) => (
        <MissionRow key={m.id} title={m.title(m.target)} progress={daily[m.id]?.progress ?? 0} target={m.target} coins={m.coins} xp={m.xp} done={daily[m.id]?.done} />
      ))}
      <h3 className="hud-label mt-2">Career missions · rewards grow with each tier</h3>
      {MISSIONS.map((m) => {
        const st = missions[m.id] ?? { progress: 0, tier: 0 };
        const target = tierTarget(m, st.tier);
        return <MissionRow key={m.id} title={m.title(target)} tag={`TIER ${st.tier + 1}`} progress={st.progress} target={target} coins={tierReward(m.coins, st.tier)} xp={tierReward(m.xp, st.tier)} />;
      })}
    </Page>
  );
}

export function Achievements() {
  const p = useProfile();
  const level = levelFromXp(p.xp).level;
  return (
    <Page title="ACHIEVEMENTS">
      <div className="text-sm text-cyan-100/70">{p.achievements.length} / {ACHIEVEMENTS.length} unlocked</div>
      <div className="grid gap-3 sm:grid-cols-2">
        {ACHIEVEMENTS.map((a) => {
          const got = p.achievements.includes(a.id);
          const run = { distance: 0, coins: 0, avoided: 0, powerups: 0, boosts: 0, airCoins: 0, time: 0, cleanDistance: 0, score: 0, tokens: 0 };
          const v = got ? a.goal : a.value({ life: p.life, run, level, boards: p.owned.length, missions: p.missionsCompleted });
          return (
            <div key={a.id} className={`panel p-3 ${got ? "!border-amber-300/70 shadow-[0_0_16px_#ffc93d44]" : ""}`}>
              <div className="flex items-center gap-3">
                <span className={`text-2xl ${got ? "" : "opacity-30 grayscale"}`}>🏆</span>
                <div className="flex-1">
                  <div className="font-display text-sm text-white">{a.name}</div>
                  <div className="text-xs text-cyan-100/60">{a.desc}</div>
                </div>
              </div>
              <Bar value={v / a.goal} color={got ? "#ffc93d" : "#b56bff"} className="mt-2" />
              <div className="mt-1 flex justify-between text-[11px]">
                <span className="text-fuchsia-300">{a.board ? `Unlocks ${boardById(a.board).name}` : ""}</span>
                <span className="text-amber-300">{a.coins}c{a.xp ? ` · ${a.xp}xp` : ""}</span>
              </div>
            </div>
          );
        })}
      </div>
    </Page>
  );
}

export function Stats() {
  const p = useProfile();
  const L = p.life;
  const f = (n: number) => Math.floor(n).toLocaleString();
  const rows: [string, string][] = [
    ["Total distance", `${f(L.distance)} m`],
    ["Best distance", `${f(L.bestDistance)} m`],
    ["Total coins", f(L.coins)],
    ["Total runs", f(L.runs)],
    ["Obstacles avoided", f(L.avoided)],
    ["Power-ups collected", f(L.powerups)],
    ["Total score", f(L.score)],
    ["Best score", f(L.bestScore)],
    ["Boards owned", `${p.owned.length} / 10`],
    ["Achievements", `${p.achievements.length} / ${ACHIEVEMENTS.length}`],
    ["Missions completed", f(p.missionsCompleted)],
    ["Player level", f(levelFromXp(p.xp).level)],
    ["Total experience", `${f(p.xp)} XP`],
    ["Speed boosts used", f(L.boosts)],
    ["Airborne coins", f(L.airCoins)],
    ["Time in the city", `${Math.floor(L.time / 60)}m ${Math.floor(L.time % 60)}s`],
  ];
  return (
    <Page title="STATISTICS">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {rows.map(([k, v], i) => (
          <motion.div key={k} initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: i * 0.025 }} className="panel p-3">
            <div className="hud-label">{k}</div>
            <div className="font-display text-xl text-white">{v}</div>
          </motion.div>
        ))}
      </div>
    </Page>
  );
}

export function SettingsBody({ inRun = false }: { inRun?: boolean }) {
  const { settings, setSettings, reset } = useProfile();
  const [confirm, setConfirm] = useState(false);
  useEffect(() => setVolumes(settings.music, settings.sfx), [settings.music, settings.sfx]);
  return (
    <div className="flex flex-col gap-4 text-white">
      {(["music", "sfx"] as const).map((k) => (
        <label key={k} className="block">
          <div className="mb-1 flex justify-between text-xs uppercase tracking-widest text-cyan-200">
            <span>{k === "music" ? "Music volume" : "Sound effects"}</span>
            <span>{Math.round(settings[k] * 100)}%</span>
          </div>
          <input type="range" min={0} max={1} step={0.05} value={settings[k]} onChange={(e) => setSettings({ [k]: Number(e.target.value) })} onPointerUp={() => k === "sfx" && sfx.coin()} className="w-full accent-cyan-300" />
        </label>
      ))}
      <div>
        <div className="mb-1 text-xs uppercase tracking-widest text-cyan-200">Graphics quality</div>
        <div className="grid grid-cols-3 gap-2">
          {(["low", "medium", "high"] as Quality[]).map((q) => (
            <Button key={q} variant={settings.quality === q ? "primary" : "ghost"} onClick={() => setSettings({ quality: q })}>{q}</Button>
          ))}
        </div>
      </div>
      <Button onClick={() => setSettings({ shake: !settings.shake })}>Camera shake: {settings.shake ? "ON" : "OFF"}</Button>
      {!inRun && (
        <Button
          variant="danger"
          onClick={() => {
            if (confirm) reset();
            setConfirm(!confirm);
          }}
        >
          {confirm ? "Tap again to erase all progress" : "Reset progress"}
        </Button>
      )}
    </div>
  );
}

export function SettingsPage() {
  return (
    <Page title="SETTINGS">
      <div className="panel p-5"><SettingsBody /></div>
      <div className="panel p-4 text-sm leading-7 text-cyan-100/80">
        <div className="hud-label mb-1">Controls</div>
        A / ← move left · D / → move right<br />
        W / ↑ jump (hold to glide) · S / ↓ slide (fast-fall in mid-air)<br />
        Space use stored power-up · Esc / P pause<br />
        Touch or mouse: swipe on the track, or use the on-screen buttons.
      </div>
    </Page>
  );
}
