"use client";
import { useGame } from "@/game/store";

const ICONS: Record<string, string> = { city: "🏰", village: "🏠", dungeon: "🕳️", landmark: "✦", boss: "💀", quest: "❗", marker: "📍" };
const WEATHER: Record<string, string> = { sunny: "☀️ Clear", cloudy: "☁️ Cloudy", rain: "🌧️ Rain", storm: "⛈️ Storm", fog: "🌫️ Fog", snow: "❄️ Snow", windy: "🍃 Windy" };

function Bar({ value, max, color, label, width }: { value: number; max: number; color: string; label: string; width: number }) {
  return (
    <div className="relative h-4 overflow-hidden rounded-full border border-black/50 bg-black/55" style={{ width }}>
      <div className={`h-full ${color} transition-[width] duration-150`} style={{ width: `${Math.max(0, Math.min(100, (value / max) * 100))}%` }} />
      <span className="absolute inset-0 px-2 text-[10px] font-bold leading-4 drop-shadow">{label} {value}/{max}</span>
    </div>
  );
}

export function Toasts() {
  const toasts = useGame((s) => s.toasts);
  const tones = { info: "text-slate-100", good: "text-emerald-300", discover: "text-amber-200", level: "text-yellow-300", warn: "text-rose-300" };
  return (
    <div className="pointer-events-none absolute left-4 top-4 z-30 flex w-72 max-w-[40vw] flex-col items-start gap-1.5">
      {toasts.map((t) => (
        <div key={t.id} className="toast chip px-4 py-1.5">
          <div className={`title-font font-bold ${tones[t.tone]} ${t.tone === "level" || t.tone === "discover" ? "text-lg" : "text-sm"}`}>{t.title}</div>
          {t.text && <div className="text-xs text-slate-300">{t.text}</div>}
        </div>
      ))}
    </div>
  );
}

export function Hud() {
  const hud = useGame((s) => s.hud);
  const dialogue = useGame((s) => s.dialogue);
  const engine = useGame((s) => s.engine);
  const setPanel = useGame((s) => s.setPanel);
  if (!hud) return null;
  const rel = (b: number) => ((b - hud.heading + 540) % 360) - 180;
  return (
    <div className="pointer-events-none absolute inset-0 z-10" data-testid="hud">
      {hud.underwater && <div className="absolute inset-0 bg-cyan-800/35" />}
      {hud.hp < hud.maxHp * 0.25 && <div className="absolute inset-0 shadow-[inset_0_0_120px_rgba(220,20,40,0.55)]" />}

      {/* compass */}
      <div className="chip absolute left-1/2 top-3 h-12 w-[420px] max-w-[34vw] -translate-x-1/2 overflow-hidden">
        {["N", "NE", "E", "SE", "S", "SW", "W", "NW"].map((d, i) => {
          const r = rel(i * 45);
          return Math.abs(r) < 90 ? (
            <span key={d} className={`title-font absolute top-1 -translate-x-1/2 text-xs font-bold ${d === "N" ? "text-rose-300" : "text-slate-200"}`} style={{ left: `${50 + r / 1.8}%` }}>{d}</span>
          ) : null;
        })}
        {hud.compass.map((m, i) => {
          const r = rel(m.bearing);
          const clamped = Math.max(-86, Math.min(86, r));
          if (Math.abs(r) > 90 && m.kind !== "quest") return null;
          return (
            <span key={i} title={m.label} className="absolute bottom-0.5 -translate-x-1/2 text-center text-[10px] leading-tight" style={{ left: `${50 + clamped / 1.8}%` }}>
              <span className="block text-sm leading-4">{ICONS[m.kind]}</span>
              {m.distance > 999 ? `${(m.distance / 1000).toFixed(1)}km` : `${m.distance}m`}
            </span>
          );
        })}
        <span className="absolute left-1/2 top-0 h-2 w-px bg-amber-300" />
      </div>

      {/* vitals */}
      <div className="absolute bottom-4 left-4 flex flex-col gap-1.5">
        <div className="chip flex items-center gap-3 px-3 py-1.5">
          <span className="title-font text-2xl font-black text-amber-300">Lv {hud.level}</span>
          <span className="text-xs text-slate-300">🪙 {hud.gold}<br />{hud.weapon}</span>
        </div>
        <Bar label="HP" value={hud.hp} max={hud.maxHp} color="bg-gradient-to-r from-rose-700 to-rose-400" width={270} />
        <Bar label="MP" value={hud.mp} max={hud.maxMp} color="bg-gradient-to-r from-sky-700 to-sky-400" width={230} />
        <Bar label="SP" value={hud.sp} max={hud.maxSp} color="bg-gradient-to-r from-emerald-700 to-emerald-400" width={230} />
        <div className="h-1.5 w-[270px] overflow-hidden rounded-full bg-black/55" title={`XP ${hud.xp}/${hud.xpNext}`}>
          <div className="h-full bg-amber-300" style={{ width: `${(hud.xp / hud.xpNext) * 100}%` }} />
        </div>
      </div>

      {/* skills */}
      <div className="absolute bottom-4 left-1/2 flex -translate-x-1/2 gap-2">
        {hud.skills.map((s, i) => (
          <div key={s.id} className="chip relative flex h-14 w-14 items-center justify-center overflow-hidden text-2xl" title={s.unlocked ? s.name : `${s.name} (level ${s.level})`}>
            <span className={s.unlocked ? "" : "opacity-25 grayscale"}>{s.icon}</span>
            {s.unlocked && s.ready < 1 && <div className="absolute inset-x-0 top-0 bg-black/70" style={{ height: `${(1 - s.ready) * 100}%` }} />}
            <span className="absolute left-1 top-0 text-[10px] font-bold text-amber-200">{i + 1}</span>
            {!s.unlocked && <span className="absolute bottom-0 text-[9px] font-bold">Lv{s.level}</span>}
          </div>
        ))}
      </div>

      {/* location & quest */}
      <div className="absolute right-4 top-3 w-72 max-w-[30vw] text-right">
        <div className="chip px-3 py-2">
          <div className="title-font text-base font-bold text-amber-200">{hud.place}</div>
          <div className="text-xs text-slate-300">{hud.region}</div>
          <div className="text-xs text-slate-300">{hud.time} · {WEATHER[hud.weather]}</div>
        </div>
        {hud.quest && (
          <div className="chip mt-2 px-3 py-2 text-left">
            <div className="title-font text-sm font-bold text-amber-300">❗ {hud.quest.name}</div>
            {hud.quest.objectives.map((o) => (
              <div key={o.text} className={`text-xs ${o.done ? "text-emerald-300 line-through" : "text-slate-200"}`}>◆ {o.text}</div>
            ))}
          </div>
        )}
      </div>

      <div className="pointer-events-auto absolute bottom-24 right-4 flex max-w-[220px] flex-wrap justify-end gap-1.5 xl:bottom-4 xl:max-w-none">
        {([["inventory", "🎒", "I"], ["character", "🧝", "C"], ["map", "🗺️", "M"], ["journal", "📜", "J"], ["craft", "⚗️", "K"], ["bestiary", "🐾", "L"], ["pause", "⚙️", "Esc"]] as const).map(([panel, icon, key]) => (
          <button key={panel} className="chip h-11 w-11 cursor-pointer text-lg hover:brightness-150" title={`${panel} (${key})`} aria-label={panel} onClick={() => setPanel(panel)}>
            {icon}
            <span className="block text-[8px] leading-none text-amber-200">{key}</span>
          </button>
        ))}
        <div className="w-full text-right text-[10px] text-white/50">{hud.fps} fps · {hud.mode}</div>
      </div>

      {hud.boss ? (
        <div className="absolute left-1/2 top-[68px] w-[520px] max-w-[70vw] -translate-x-1/2 text-center">
          <div className="title-font text-lg font-black text-rose-200 drop-shadow-[0_2px_4px_black]">{hud.boss.name} <span className="text-sm font-normal">· {hud.boss.title} · Phase {hud.boss.phase}</span></div>
          <div className="h-3 overflow-hidden rounded-full border border-amber-300/60 bg-black/70">
            <div className="h-full bg-gradient-to-r from-rose-800 via-rose-500 to-orange-400 transition-[width]" style={{ width: `${(hud.boss.hp / hud.boss.max) * 100}%` }} />
          </div>
        </div>
      ) : hud.target ? (
        <div className="absolute left-1/2 top-[68px] w-64 -translate-x-1/2 text-center">
          <div className="text-xs font-bold drop-shadow-[0_1px_2px_black]">Lv {hud.target.level} {hud.target.name}</div>
          <div className="h-2 overflow-hidden rounded-full bg-black/70"><div className="h-full bg-rose-500" style={{ width: `${(hud.target.hp / hud.target.max) * 100}%` }} /></div>
        </div>
      ) : null}

      {hud.prompt && !dialogue && (
        <button className="chip pointer-events-auto absolute bottom-28 left-1/2 -translate-x-1/2 cursor-pointer px-4 py-2 text-sm font-bold" onClick={() => engine?.interact()}>
          <kbd className="mr-2 rounded border border-amber-300/60 bg-amber-300/20 px-1.5">E</kbd>
          {hud.prompt}
        </button>
      )}

      {dialogue && (
        <div className="frame pointer-events-auto absolute bottom-24 left-1/2 w-[620px] max-w-[94vw] -translate-x-1/2 p-5" data-testid="dialogue">
          <div className="title-font mb-1 text-lg font-bold text-amber-300">{dialogue.name}</div>
          <p className="mb-3 text-sm leading-relaxed">{dialogue.text}</p>
          <div className="flex flex-col gap-1.5">
            {dialogue.options.map((o) => (
              <button key={o.label} className="btn text-left text-sm" onClick={() => engine?.choose(o.action)}>▸ {o.label}</button>
            ))}
          </div>
        </div>
      )}

      {hud.dead && (
        <div className="absolute inset-0 flex items-center justify-center bg-black/60">
          <div className="title-font text-5xl font-black text-rose-300">You have fallen</div>
        </div>
      )}
    </div>
  );
}
