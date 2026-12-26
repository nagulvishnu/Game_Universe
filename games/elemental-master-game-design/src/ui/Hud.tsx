import { useEffect, useRef } from "react";
import { useStore } from "../game/state/store";
import { settings } from "../game/state/settings";
import { session } from "./session";
import { Bar, Btn } from "./kit";

function Compass({ deg }: { deg: number }) {
  // camYaw 0 looks toward -Z (north)
  const heading = (360 - deg) % 360;
  const marks = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
  return (
    <div className="relative mx-auto h-6 w-72 overflow-hidden rounded-full border border-amber-200/25 bg-black/45">
      {marks.map((m, i) => {
        const d = ((i * 45 - heading + 540) % 360) - 180;
        return Math.abs(d) < 100 ? <span key={m} className="absolute top-0.5 -translate-x-1/2 text-xs font-bold text-amber-100" style={{ left: `${50 + d / 2}%`, opacity: 1 - Math.abs(d) / 130 }}>{m}</span> : null;
      })}
      <div className="absolute bottom-0 left-1/2 h-1.5 w-px bg-amber-300" />
    </div>
  );
}

export function Hud() {
  const h = useStore((s) => s.hud);
  const toasts = useStore((s) => s.toasts);
  const banner = useStore((s) => s.banner);
  const mini = useRef<HTMLCanvasElement>(null);
  useEffect(() => { if (session.game) session.game.minimap = mini.current; });
  const cine = session.game?.cinematic;
  return (
    <div className="pointer-events-none absolute inset-0 select-none text-white">
      {banner && (
        <div key={banner.key} className="banner absolute inset-x-0 top-[17%] text-center">
          <div className="font-display text-4xl font-black uppercase tracking-[0.2em] text-amber-100 [text-shadow:0_3px_18px_#000]">{banner.title}</div>
          <div className="mx-auto my-1 h-px w-80 bg-gradient-to-r from-transparent via-amber-300 to-transparent" />
          <div className="text-sm text-amber-50/90 [text-shadow:0_1px_4px_#000]">{banner.sub}</div>
        </div>
      )}
      {cine?.kind === "intro" && h?.boss && (
        <div className="absolute inset-0">
          <div className="absolute inset-x-0 top-0 h-[11%] bg-black" />
          <div className="absolute inset-x-0 bottom-0 flex h-[20%] flex-col items-center justify-center bg-black">
            <div className="font-display text-3xl font-black uppercase tracking-[0.3em] text-red-200">{h.boss.name}</div>
            <div className="text-sm italic text-slate-300">{h.boss.title} — “{session.game?.boss?.bd.intro}”</div>
            <div className="mt-1 text-[11px] text-slate-500">Space to skip</div>
          </div>
        </div>
      )}
      {h && !cine && (
        <>
          {/* vitals */}
          <div className="absolute left-3 top-3 w-72 space-y-1">
            <div className="flex items-center gap-2">
              <div className="font-display flex h-11 w-11 items-center justify-center rounded-full border-2 border-amber-300 bg-slate-950/80 text-lg font-black text-amber-200">{h.level}</div>
              <div className="flex-1 space-y-1">
                <Bar v={h.hp} max={h.maxHp} color="linear-gradient(#f87171,#b91c1c)" className="h-4" label={`${Math.ceil(h.hp)} / ${h.maxHp}${h.shield > 0 ? `  🛡${Math.round(h.shield)}` : ""}`} />
                <Bar v={h.mp} max={h.maxMp} color="linear-gradient(#60a5fa,#1d4ed8)" label={`${Math.floor(h.mp)} / ${h.maxMp}`} />
                <Bar v={h.st} max={h.maxSt} color="linear-gradient(#a3e635,#4d7c0f)" className="h-2" />
              </div>
            </div>
            <Bar v={h.xp} max={h.xpNext} color="#c084fc" className="h-1.5" />
            <div className="flex justify-between text-[11px] text-slate-200 [text-shadow:0_1px_2px_#000]">
              <span>EXP {h.xp}/{h.xpNext}</span><span>🪙 {h.gold} · 🧪 {h.potions}</span>
            </div>
            <div className="text-xs [text-shadow:0_1px_2px_#000]">{h.buffs}</div>
            {h.underwater && <Bar v={h.breath} max={100} color="#67e8f9" label="Breath" />}
          </div>
          {/* compass, boss */}
          <div className="absolute inset-x-0 top-2">
            <Compass deg={h.compass} />
            {h.mode && <div className="mx-auto mt-1 w-fit rounded bg-black/60 px-3 py-0.5 text-sm font-bold text-amber-200">{h.mode}</div>}
            {h.boss && (
              <div className="mx-auto mt-2 w-[min(560px,42vw)] text-center">
                <div className="font-display text-lg font-bold tracking-widest text-red-100 [text-shadow:0_2px_6px_#000]">{h.boss.name} <span className="text-xs">{h.boss.statuses}</span></div>
                <Bar v={h.boss.hp} max={h.boss.max} color="linear-gradient(#fb7185,#881337)" className="h-3.5" />
                <Bar v={h.boss.stagger} max={1} color="#fbbf24" className="mt-0.5 h-1.5" />
                <div className="text-[11px] text-slate-200 [text-shadow:0_1px_2px_#000]">{h.boss.phase}</div>
              </div>
            )}
            {h.target && (
              <div className="mx-auto mt-2 w-60 text-center">
                <div className="text-xs font-bold [text-shadow:0_1px_3px_#000]">{h.locked ? "◎ " : ""}{h.target.level && <span className="mr-1 text-amber-300">{h.target.level}</span>}{h.target.name} {h.target.statuses}</div>
                <Bar v={h.target.hp} max={h.target.max} color="#ef4444" className="h-2" />
                <Bar v={h.target.stagger} max={1} color="#fbbf24" className="mt-px h-1" />
              </div>
            )}
          </div>
          {/* minimap & quest */}
          <div className="absolute right-3 top-3 w-52 text-right">
            <canvas ref={mini} width={180} height={180} className="ml-auto h-44 w-44 rounded-full border-2 border-amber-300/70 shadow-lg shadow-black/60" />
            <div className="mt-1 text-xs font-bold text-amber-100 [text-shadow:0_1px_3px_#000]">{h.region}</div>
            <div className="text-[11px] capitalize text-slate-200 [text-shadow:0_1px_3px_#000]">{h.clock} · {h.weather}{settings.showFps ? ` · ${h.fps} fps` : ""}</div>
            {h.quest && (
              <div className="mt-2 rounded-md border-r-2 border-amber-300 bg-black/45 p-2 text-right">
                <div className="font-display text-sm font-bold text-amber-200">{h.quest.name}</div>
                <div className="text-xs text-slate-100">{h.quest.step}</div>
                {h.questDist > 0 && <div className="text-[11px] text-amber-300">◆ {h.questDist} m</div>}
              </div>
            )}
          </div>
          {h.combo > 2 && (
            <div className="absolute right-[8%] top-[52%] text-right">
              <div key={h.combo} className="pop font-display text-5xl font-black italic text-amber-300 [text-shadow:0_3px_10px_#000]">{h.combo}</div>
              <div className="text-xs font-bold tracking-[0.3em] [text-shadow:0_1px_3px_#000]">COMBO</div>
            </div>
          )}
          {h.prompt && <div className="absolute bottom-32 left-1/2 -translate-x-1/2 rounded-full border border-amber-300/50 bg-black/70 px-4 py-1.5 text-sm font-semibold text-amber-100">{h.prompt}</div>}
          {/* ability bar */}
          <div className="absolute bottom-3 left-1/2 flex -translate-x-1/2 items-end gap-1.5">
            {h.slots.map((s, i) => {
              const ult = i === h.slots.length - 1;
              return (
                <div key={i} className={`relative flex items-center justify-center overflow-hidden rounded-lg border-2 bg-slate-950/75 ${ult ? "h-16 w-16" : "h-13 w-13"}`} style={{ borderColor: s.el, boxShadow: ult && h.ult >= 100 ? `0 0 18px ${s.el}` : undefined }} title={s.name}>
                  {ult && <div className="absolute inset-x-0 bottom-0 opacity-35" style={{ height: `${h.ult}%`, background: s.el }} />}
                  <span className={ult ? "text-3xl" : "text-2xl"}>{s.icon}</span>
                  {s.cd > 0 && <div className="absolute inset-0 flex items-center justify-center bg-black/70 text-sm font-bold">{s.cd.toFixed(s.cd < 3 ? 1 : 0)}</div>}
                  <span className="absolute left-0.5 top-0 text-[10px] font-bold text-amber-200">{s.key}</span>
                  {s.cost > 0 && <span className="absolute bottom-0 right-0.5 text-[9px] text-sky-300">{s.cost}</span>}
                </div>
              );
            })}
          </div>
          {/* weapon */}
          <div className="absolute bottom-3 left-3 rounded-lg border border-amber-200/25 bg-slate-950/70 px-3 py-2">
            <div className="flex items-center gap-2"><span className="text-2xl">{h.weaponIcon}</span><div><div className="text-sm font-bold">{h.weapon}</div><div className="text-[11px] text-slate-400">Mastery {h.weaponLvl} · Durability {Math.ceil(h.dur)}%</div></div></div>
            <div className="mt-1 text-[10px] text-slate-500">1–7 switch · LMB light/charge · RMB heavy · C guard</div>
          </div>
          <div className="pointer-events-auto absolute bottom-3 right-3 flex w-52 flex-wrap justify-end gap-1">
            {([["character", "Stats"], ["skills", "K Skills"], ["inventory", "I Bag"], ["map", "M Map"], ["journal", "J Quests"], ["pause", "Esc Menu"]] as const).map(([p, l]) => (
              <Btn key={p} tone="ghost" className="bg-black/55 px-2 py-1 text-[11px]" onClick={() => session.game?.openPanel(p)}>{l}</Btn>
            ))}
          </div>
        </>
      )}
      <div className="absolute bottom-28 right-3 flex w-80 flex-col items-end gap-1">
        {toasts.map((t) => <div key={t.id} className="toast rounded bg-black/65 px-3 py-1 text-right text-xs font-semibold" style={{ color: t.color }}>{t.text}</div>)}
      </div>
    </div>
  );
}
