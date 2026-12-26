"use client";
import { useEffect, useRef, useState } from "react";
import { ABILITIES, ELEMENTS, WEAPONS } from "@/game/data/combat";
import { POIS } from "@/game/data/world";
import { isInstance } from "@/game/world/terrain";
import { game, hasAbility, useUI } from "@/game/state";
import { engineRef } from "./GameApp";
import { MAP_EXTENT, mapImage, toMap } from "./mapImage";

function Bar({ value, max, color, w, label }: { value: number; max: number; color: string; w: number; label: string }) {
  return (
    <div className="relative mb-1 h-3.5 overflow-hidden rounded-sm border border-white/20 bg-black/60" style={{ width: w }} aria-label={label}>
      <div className="h-full transition-[width] duration-150" style={{ width: `${Math.min(100, (value / max) * 100)}%`, background: color }} />
      <span className="absolute inset-0 text-center text-[10px] leading-[13px] text-white [text-shadow:0_1px_2px_#000]">{label} {Math.ceil(value)}/{Math.round(max)}</span>
    </div>
  );
}

function Minimap() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const id = window.setInterval(() => {
      const e = engineRef.current, c = ref.current;
      if (!e || !c) return;
      const ctx = c.getContext("2d")!;
      const { x, z, yaw, creatures } = e.mapState;
      const S = c.width, range = 110, scale = S / (range * 2);
      ctx.clearRect(0, 0, S, S);
      ctx.save();
      ctx.beginPath();
      ctx.arc(S / 2, S / 2, S / 2 - 2, 0, 6.29);
      ctx.clip();
      ctx.fillStyle = "#14121f";
      ctx.fillRect(0, 0, S, S);
      if (!isInstance(x)) {
        const img = mapImage();
        const src = (range / (MAP_EXTENT * 2)) * img.width;
        ctx.drawImage(img, toMap(x, img.width) - src, toMap(z, img.width) - src, src * 2, src * 2, 0, 0, S, S);
      }
      const dot = (px: number, pz: number, color: string, r: number, clampEdge = false) => {
        let dx = (px - x) * scale, dy = (pz - z) * scale;
        const d = Math.hypot(dx, dy);
        if (d > S / 2 - 6) {
          if (!clampEdge) return;
          dx *= (S / 2 - 6) / d;
          dy *= (S / 2 - 6) / d;
        }
        ctx.fillStyle = color;
        ctx.strokeStyle = "#000";
        ctx.beginPath();
        ctx.arc(S / 2 + dx, S / 2 + dy, r, 0, 6.29);
        ctx.fill();
        ctx.stroke();
      };
      if (e.open) {
        for (const p of POIS) {
          if (p.kind === "waypoint" && game.profile.discovered.includes(p.id)) dot(p.x - 4, p.z + 3, "#50e0ff", 3.5);
          else if (p.kind === "village") dot(p.x, p.z, "#ffd070", 4);
          else if (p.kind === "npc") dot(p.x, p.z, "#fff060", 2.5);
          else if (p.kind === "lair" && game.profile.discovered.includes(p.id) && !game.profile.bossesDefeated.includes(p.data!)) dot(p.x, p.z, "#d040ff", 5);
        }
      }
      for (const p of creatures) dot(p.x, p.z, "#ff4050", 3);
      const q = e.questMarker ?? e.modes.guide;
      if (q && q.x !== undefined) dot(q.x, q.z!, "#ffdc30", 5, true);
      ctx.translate(S / 2, S / 2);
      ctx.rotate(Math.PI - yaw);
      ctx.fillStyle = "#fff";
      ctx.strokeStyle = "#000";
      ctx.beginPath();
      ctx.moveTo(0, -8);
      ctx.lineTo(6, 6);
      ctx.lineTo(0, 3);
      ctx.lineTo(-6, 6);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }, 100);
    return () => window.clearInterval(id);
  }, []);
  return <canvas ref={ref} width={168} height={168} className="rounded-full border-2 border-amber-200/50 shadow-xl" aria-label="Minimap" />;
}

function Compass({ heading, quest }: { heading: number; quest: number | null }) {
  // world: -z is north, +x is east. heading is the camera yaw (atan2(x, z))
  const marks = [["N", Math.PI], ["NE", Math.PI * 0.75], ["E", Math.PI / 2], ["SE", Math.PI / 4], ["S", 0], ["SW", -Math.PI / 4], ["W", -Math.PI / 2], ["NW", -Math.PI * 0.75]] as const;
  const rel = (a: number) => Math.atan2(Math.sin(a - heading), Math.cos(a - heading));
  return (
    <div className="relative h-7 w-80 overflow-hidden border-b border-amber-200/40 bg-gradient-to-b from-black/50 to-transparent">
      {marks.map(([n, a]) => {
        const r = rel(a);
        return Math.abs(r) < 1.4 ? <span key={n} className={`title-font absolute top-1 -translate-x-1/2 text-sm ${n.length === 1 ? "text-amber-100" : "text-slate-400"}`} style={{ left: 160 - r * 110 }}>{n}</span> : null;
      })}
      {quest !== null && <span className="absolute -top-0.5 -translate-x-1/2 text-lg text-yellow-300" style={{ left: 160 - Math.max(-1.4, Math.min(1.4, rel(quest))) * 110 }}>◆</span>}
    </div>
  );
}

export default function Hud() {
  const hud = useUI((s) => s.hud);
  const boss = useUI((s) => s.boss);
  const prompt = useUI((s) => s.prompt);
  const toasts = useUI((s) => s.toasts);
  const banner = useUI((s) => s.banner);
  const fishing = useUI((s) => s.fishing);
  const cine = useUI((s) => s.cinematic);
  const [help, setHelp] = useState(true);
  useEffect(() => {
    const t = window.setTimeout(() => setHelp(false), 30000);
    return () => window.clearTimeout(t);
  }, []);
  if (!hud) return null;
  if (cine) return null;
  const el = ELEMENTS[hud.element];
  const ult = Object.values(ABILITIES).find((a) => a.ultimate && a.element === hud.element)!;
  const lowHp = hud.hp / hud.maxHp < 0.28;

  return (
    <div className="pointer-events-none absolute inset-0">
      {lowHp && <div className="absolute inset-0 shadow-[inset_0_0_120px_20px_rgba(200,0,30,0.45)]" />}

      <div className="absolute left-4 top-4">
        <div className="flex items-center gap-3">
          <div className="title-font grid h-14 w-14 rotate-45 place-items-center border-2 border-amber-200/70 bg-black/60">
            <span className="-rotate-45 text-xl text-amber-100">{hud.level}</span>
          </div>
          <div className="ml-2">
            <Bar label="HP" value={hud.hp} max={hud.maxHp} color="linear-gradient(90deg,#a51d35,#ff5a6a)" w={270} />
            <Bar label="MP" value={hud.mp} max={hud.maxMp} color="linear-gradient(90deg,#1d4fa5,#5ab0ff)" w={230} />
            <Bar label="SP" value={hud.sta} max={hud.maxSta} color="linear-gradient(90deg,#2a7a3a,#8ae06a)" w={200} />
          </div>
        </div>
        <div className="mt-2 h-1 w-80 bg-white/10"><div className="h-full bg-amber-300" style={{ width: `${(hud.xp / hud.xpNext) * 100}%` }} /></div>
        <p className="mt-1 text-xs text-amber-100/80 [text-shadow:0_1px_3px_#000]">XP {hud.xp}/{hud.xpNext} · {hud.gold} gold</p>
        {hud.quest && (
          <div className="mt-3 w-80 border-l-2 border-amber-300 bg-gradient-to-r from-black/60 to-transparent py-1.5 pl-3">
            <p className="title-font text-sm text-amber-200">{hud.quest.name}</p>
            <p className="text-sm text-slate-100">{hud.quest.text}</p>
            {hud.quest.angle !== null && <p className="text-xs text-slate-300"><span className="inline-block text-yellow-300" style={{ transform: `rotate(${hud.heading - hud.quest.angle}rad)` }}>▲</span> {hud.quest.dist} m</p>}
          </div>
        )}
        {hud.objective && <div className="title-font mt-3 border-l-2 border-rose-300 bg-black/50 px-3 py-2 text-lg text-rose-100">{hud.objective}</div>}
      </div>

      <div className="absolute left-1/2 top-2 -translate-x-1/2 text-center">
        <Compass heading={hud.heading} quest={hud.quest?.angle ?? null} />
        {boss && (
          <div className="rise mt-2 w-[min(560px,44vw)]">
            <p className="title-font text-xl tracking-widest text-amber-100 [text-shadow:0_2px_6px_#000]">{boss.name}</p>
            <p className="text-[11px] uppercase tracking-[0.25em] text-violet-200">{boss.tier} · {boss.phase}{boss.enraged ? " · ENRAGED" : ""}</p>
            <div className="mt-1 h-3.5 border border-amber-200/50 bg-black/70"><div className={`h-full transition-[width] duration-200 ${boss.enraged ? "bg-red-600" : "bg-gradient-to-r from-purple-700 to-rose-500"}`} style={{ width: `${(boss.hp / boss.max) * 100}%` }} /></div>
            <div className="mx-auto mt-0.5 h-1.5 w-2/3 bg-black/60"><div className="h-full bg-yellow-300" style={{ width: `${Math.min(100, boss.stagger * 100)}%` }} /></div>
            {boss.known && <p className="mt-0.5 text-xs text-slate-200">{boss.weak}</p>}
          </div>
        )}
      </div>

      <div className="absolute right-4 top-4 flex flex-col items-end gap-1">
        <Minimap />
        <p className="title-font text-sm text-amber-100 [text-shadow:0_1px_4px_#000]">{hud.region}</p>
        <p className="text-xs capitalize text-slate-200 [text-shadow:0_1px_3px_#000]">{hud.clock} · {hud.weather}</p>
        <div className="mt-2 space-y-1">{toasts.map((t) => <div key={t.id} className={`rise frame max-w-xs rounded px-3 py-1.5 text-sm ${t.tone === "loot" ? "text-emerald-200" : t.tone === "quest" ? "text-amber-200" : t.tone === "warn" ? "text-rose-300" : ""}`}>{t.text}</div>)}</div>
      </div>

      {banner && !boss?.enraged && (
        <div key={banner.id} className="rise absolute left-1/2 top-[20%] -translate-x-1/2 whitespace-nowrap text-center">
          <p className="title-font text-4xl tracking-[0.18em] text-amber-100 [text-shadow:0_0_24px_rgba(160,100,255,0.8),0_2px_6px_#000]">{banner.title}</p>
          {banner.sub && <p className="mt-1 text-sm text-slate-100 [text-shadow:0_1px_4px_#000]">{banner.sub}</p>}
        </div>
      )}

      {hud.combo > 1 && (
        <div className="absolute right-[12%] top-[46%] text-right">
          <p key={hud.combo} className="rise title-font text-5xl font-bold text-amber-200 [text-shadow:0_2px_8px_#000]">{hud.combo}</p>
          <p className="text-xs tracking-[0.3em] text-amber-100">COMBO</p>
        </div>
      )}
      {hud.breath < 99 && <div className="absolute left-1/2 top-[62%] h-2 w-48 -translate-x-1/2 bg-black/60"><div className="h-full bg-cyan-300" style={{ width: `${hud.breath}%` }} /></div>}
      {hud.charge > 0.25 && <div className="absolute left-1/2 top-[58%] h-1.5 w-32 -translate-x-1/2 bg-black/60"><div className={`h-full ${hud.charge > 0.65 ? "bg-white" : "bg-sky-400"}`} style={{ width: `${Math.min(100, (hud.charge / 0.65) * 100)}%` }} /></div>}

      {prompt && <div className="rise frame absolute bottom-36 left-1/2 -translate-x-1/2 whitespace-nowrap rounded px-4 py-2 text-sm"><kbd className="mr-2 rounded border border-amber-200/60 px-1.5 text-amber-100">E</kbd>{prompt}</div>}
      {fishing && <div className={`frame absolute bottom-48 left-1/2 -translate-x-1/2 rounded px-5 py-3 text-center ${fishing === "bite" ? "animate-pulse text-2xl text-yellow-200" : ""}`}>{fishing === "bite" ? "❗ A BITE — press E now!" : "Waiting for a bite… (move to stop)"}</div>}

      <div className="absolute bottom-4 left-1/2 flex -translate-x-1/2 items-end gap-2">
        <div className="frame mr-2 rounded px-3 py-2 text-center">
          <p className="title-font text-sm text-amber-100">{WEAPONS[hud.weapon].name}</p>
          <p className="text-[11px]" style={{ color: el.css }}>{el.name}{hud.imbue ? " · imbued" : ""}</p>
          <p className="text-[10px] text-slate-400">Q {hud.specialCd > 0 ? `${hud.specialCd.toFixed(1)}s` : "special ready"}</p>
        </div>
        {hud.slots.map((s, i) => {
          const a = s.id ? ABILITIES[s.id] : null;
          const poor = a ? hud.mp < a.mana : false;
          return (
            <div key={i} className="frame relative h-16 w-16 overflow-hidden rounded" style={{ borderColor: a ? ELEMENTS[a.element].css : undefined, opacity: poor ? 0.55 : 1 }}>
              <span className="absolute left-1 top-0 text-[10px] text-slate-300">{i + 1}</span>
              <span className="grid h-full place-items-center px-1 text-center text-[10px] leading-tight" style={{ color: a ? ELEMENTS[a.element].css : "#667" }}>{a?.name ?? "empty"}</span>
              {s.cd > 0 && <><div className="absolute inset-x-0 bottom-0 bg-black/75" style={{ height: `${Math.min(100, (s.cd / s.max) * 100)}%` }} /><span className="absolute inset-0 grid place-items-center text-lg font-bold">{Math.ceil(s.cd)}</span></>}
            </div>
          );
        })}
        <div className="relative grid h-20 w-20 place-items-center rounded-full border-2" style={{ borderColor: el.css, background: `conic-gradient(${el.css} ${hud.ult * 3.6}deg, rgba(0,0,0,0.65) 0)` }}>
          <div className="grid h-[68px] w-[68px] place-items-center rounded-full bg-[#10121f] text-center text-[10px] leading-tight">
            <span><b className="text-amber-100">R</b><br />{ult.name}<br />{hasAbility(game.profile, ult.id) ? `${Math.floor(hud.ult)}%` : "locked"}</span>
          </div>
        </div>
        <div className="frame ml-2 rounded px-3 py-2 text-xs">
          <p>H · Health ×{hud.potions}</p>
          <p>N · Mana ×{hud.mpotions}</p>
        </div>
      </div>

      {help ? (
        <div className="frame absolute bottom-28 left-4 rounded p-3 text-[11px] leading-5 text-slate-200">
          <p><b>WASD</b> move · <b>Mouse</b> look · <b>Shift</b> tap dodge / hold sprint</p>
          <p><b>LMB</b> attack (hold: charge) · <b>RMB</b> heavy · <b>Q</b> special</p>
          <p><b>V</b> parry/guard · <b>Tab</b> lock-on · <b>Space</b> jump · <b>C</b> dive</p>
          <p><b>Z/X</b> or wheel: weapon · <b>T</b> element · <b>G</b> imbue</p>
          <p><b>1-4</b> abilities · <b>R</b> ultimate · <b>Y</b> mount · <b>E</b> interact</p>
          <p><b>I</b> bag · <b>K</b> skills · <b>M</b> map · <b>J</b> journal · <b>B</b> bestiary · <b>Esc</b> menu</p>
        </div>
      ) : (
        <div className="absolute bottom-4 left-4 text-[11px] text-slate-300 [text-shadow:0_1px_3px_#000]">Esc — menu & controls · {hud.locked ? "🔒 locked on" : hud.mounted ? "mounted" : hud.swimming ? "swimming" : "Tab lock-on"}</div>
      )}
    </div>
  );
}
