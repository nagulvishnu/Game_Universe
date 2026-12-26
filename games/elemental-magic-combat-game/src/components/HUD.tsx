import { useGameUi } from "../game/modes";
import type { World } from "../game/world";
import { useStore, ACTIONS } from "../game/store";
import type { Action, Session } from "../game/store";
import { niceKey } from "../game/input";
import { ELEMENTS } from "../game/elements";
import { xpForLevel } from "../game/progression";
import type { HudPlayer } from "../game/types";
import { Bar, Btn, ElementBadge } from "./ui";
import { audio } from "../game/audio";

const STATUS_ICON: Record<string, string> = { burn: "🔥", freeze: "🧊", poison: "☠️", paralyze: "⚡", slow: "🐌", soaked: "💧", root: "🌿", weaken: "💔", haste: "💨" };

function KeyCap({ k, icon, cd, label, glow, sub }: { k: string; icon: string; cd?: [number, number]; label: string; glow?: boolean; sub?: string }) {
  const pct = cd && cd[0] > 0 ? Math.min(1, cd[0] / Math.max(0.1, cd[1])) : 0;
  return (
    <div className="relative flex flex-col items-center" title={label}>
      <div className={`relative flex h-11 w-11 items-center justify-center overflow-hidden rounded-lg border bg-slate-900/80 text-xl ${glow ? "border-fuchsia-300 shadow-[0_0_14px_#e879f9]" : "border-amber-200/30"}`}>
        <span className={pct > 0 ? "opacity-40" : ""}>{icon}</span>
        {pct > 0 && <div className="absolute inset-x-0 bottom-0 bg-black/70" style={{ height: `${pct * 100}%` }} />}
        {pct > 0 && <span className="absolute text-xs font-bold text-white">{cd![0].toFixed(cd![0] < 10 ? 1 : 0)}</span>}
      </div>
      <span className="mt-0.5 rounded bg-black/60 px-1.5 text-[10px] font-bold text-amber-200">{k}</span>
      {sub && <span className="absolute -top-1.5 -right-1 rounded bg-black/80 px-1 text-[8px] text-slate-300">{sub}</span>}
    </div>
  );
}

function PlayerPanel({ p, side, pve }: { p: HudPlayer; side: "left" | "right"; pve: boolean }) {
  const bindings = useStore((s) => s.profile.settings.bindings[p.slot]);
  const profile = useStore((s) => s.profile);
  const key = (a: Action) => niceKey(bindings[a]);
  const e0 = ELEMENTS[p.elements[0]], e1 = ELEMENTS[p.elements[1]], fe = ELEMENTS[p.elements[p.focus]];
  const accent = p.slot === 0 ? "#4ab8ff" : "#ff6a5a";
  const known = p.fusionName && !profile.discovered.length ? false : true;
  void known; void ACTIONS;
  return (
    <div className={`w-[360px] rounded-xl border bg-slate-950/70 p-3 backdrop-blur-sm ${p.alive ? "" : "opacity-60"}`} style={{ borderColor: accent + "99", boxShadow: `0 0 18px ${accent}33` }}>
      <div className={`mb-1.5 flex items-center justify-between ${side === "right" ? "flex-row-reverse" : ""}`}>
        <span className="text-sm font-black tracking-widest" style={{ color: accent, fontFamily: "Cinzel, Georgia, serif" }}>{p.name.toUpperCase()}</span>
        <div className="flex gap-1">{p.status.map((s) => <span key={s} title={s} className="text-sm">{STATUS_ICON[s]}</span>)}</div>
      </div>
      <div className="relative">
        <Bar value={p.hp} max={p.maxHp} h={16} color="linear-gradient(90deg,#e11d48,#fb923c,#facc15)" label={`${Math.ceil(p.hp)} / ${Math.ceil(p.maxHp)}`} />
        {p.shield > 0 && <div className="absolute inset-x-0 -bottom-1 h-1 rounded bg-cyan-300" style={{ width: `${Math.min(100, (p.shield / p.maxHp) * 100 * 2)}%` }} />}
      </div>
      <div className="mt-1.5"><Bar value={p.mana} max={p.maxMana} h={10} color="linear-gradient(90deg,#2563eb,#38bdf8)" label={`${Math.floor(p.mana)}`} /></div>
      {pve && <div className="mt-1.5 flex items-center gap-2"><span className="text-[10px] font-bold text-amber-200">LV {profile.level}</span><div className="flex-1"><Bar value={profile.xp} max={xpForLevel(profile.level)} h={6} color="linear-gradient(90deg,#a855f7,#f0abfc)" /></div></div>}
      <div className="mt-2 flex items-center gap-2">
        <div className="flex items-center gap-1.5 rounded-lg bg-black/40 px-1.5 py-1">
          <ElementBadge id={p.elements[0]} size={30} ring={p.focus === 0} />
          <span className="text-lg">{p.fusionPrimed ? "💥" : "⚗️"}</span>
          <ElementBadge id={p.elements[1]} size={30} ring={p.focus === 1} />
        </div>
        <div className="text-[10px] leading-tight text-slate-300">
          <div className="font-bold text-amber-200">{e0.name} + {e1.name}</div>
          <div className={p.fusionPrimed ? "font-bold text-fuchsia-300" : p.fusionReady ? "text-emerald-300" : "text-slate-500"}>{p.fusionPrimed ? "FUSION PRIMED!" : p.fusionReady ? "Fusion ready" : "Fusion charging"}</div>
        </div>
      </div>
      <div className="mt-2 flex justify-between gap-1">
        <KeyCap k={key("primary")} icon={e0.icon} cd={p.cds.F} label={`Primary: ${e0.name} (hold: charged spell)`} sub="1" />
        <KeyCap k={key("secondary")} icon={e1.icon} cd={p.cds.G} label={`Secondary: ${e1.name} (hold: charged spell)`} sub="2" />
        <KeyCap k={key("special")} icon={fe.icon} cd={p.cds.Q} label="Special" sub="SP" />
        <KeyCap k={key("fusion")} icon={p.fusionPrimed ? "💥" : "⚗️"} cd={p.cds.R} label="Fusion" glow={p.fusionReady && p.fusionPrimed} />
        <KeyCap k={key("ultimate")} icon="☄️" cd={p.cds.T} label="Ultimate" sub="ULT" />
        <KeyCap k={key("dodge")} icon="💨" cd={p.cds.E} label="Dodge" />
      </div>
      {p.charge > 0 && <div className="mt-1.5"><Bar value={p.charge} max={1} h={5} color="linear-gradient(90deg,#f0abfc,#fde047)" /></div>}
    </div>
  );
}

export function HUD({ world, session }: { world: World; session: Session }) {
  const hud = useGameUi((s) => s.hud);
  const paused = useGameUi((s) => s.paused);
  const result = useGameUi((s) => s.result);
  const setScreen = useStore((s) => s.setScreen);
  const start = useStore((s) => s.start);
  const bindings = useStore((s) => s.profile.settings.bindings);
  const players: HudPlayer[] = hud?.players ?? [];
  const m = hud?.mode;
  const pvp = session.mode === "pvp" || session.mode === "practice";
  const quit = () => { useGameUi.setState({ paused: false, result: null }); setScreen("menu"); };
  const restart = () => { useGameUi.setState({ paused: false, result: null }); const { nonce, ...rest } = session; void nonce; start(rest); };
  return (
    <div className="pointer-events-none absolute inset-0 text-slate-100" style={{ fontFamily: "Cinzel, Georgia, serif" }}>
      {/* player panels */}
      <div className="absolute left-3 top-3">{players[0] && <PlayerPanel p={players[0]} side="left" pve={!pvp} />}</div>
      <div className="absolute right-3 top-3">{players[1] && <PlayerPanel p={players[1]} side="right" pve={false} />}</div>

      {/* top center */}
      <div className="absolute left-1/2 top-3 -translate-x-1/2 text-center">
        {m?.kind === "pvp" && (
          <div className="rounded-xl border border-amber-200/30 bg-slate-950/75 px-6 py-2 backdrop-blur">
            <div className="text-xs tracking-[0.3em] text-slate-400">ROUND {m.round} • BEST OF {m.bestOf}</div>
            <div className="flex items-center justify-center gap-4">
              <span className="text-3xl font-black text-sky-400">{m.score[0]}</span>
              <span className={`text-3xl font-black ${m.time <= 10 ? "animate-pulse text-rose-400" : "text-amber-100"}`}>{m.time}</span>
              <span className="text-3xl font-black text-rose-400">{m.score[1]}</span>
            </div>
          </div>
        )}
        {m?.kind === "practice" && <div className="rounded-xl border border-amber-200/30 bg-slate-950/75 px-6 py-2 text-sm text-amber-200">PRACTICE • Infinite mana • ESC for menu</div>}
        {m?.kind === "pve" && (
          <div className="min-w-[280px] rounded-xl border border-amber-200/30 bg-slate-950/75 px-5 py-2 backdrop-blur">
            <div className="text-xs tracking-[0.25em] text-amber-300">{m.title.toUpperCase()}</div>
            <div className="text-sm text-slate-200">{m.objective}</div>
            <div className="text-sm font-bold text-emerald-300">{m.progress}</div>
            {m.timer !== null && <div className={`text-xl font-black ${m.timer < 10 ? "animate-pulse text-rose-400" : "text-amber-100"}`}>⏱ {m.timer}s</div>}
          </div>
        )}
        {m?.boss && (
          <div className="mx-auto mt-2 w-[420px] rounded-lg border border-rose-400/40 bg-black/70 px-3 py-1.5">
            <div className="flex justify-between text-xs font-bold text-rose-200"><span>{m.boss.name}</span><span>PHASE {m.boss.phase}</span></div>
            <Bar value={m.boss.hp} max={m.boss.max} h={14} color="linear-gradient(90deg,#9f1239,#f43f5e,#fb923c)" />
          </div>
        )}
      </div>

      {/* banner */}
      {hud?.banner && (
        <div key={hud.banner.text + hud.banner.sub} className="absolute inset-x-0 top-[28%] flex flex-col items-center" style={{ animation: "bannerPop 2.2s ease-out forwards" }}>
          <div className="text-5xl font-black tracking-[0.2em] text-amber-100 drop-shadow-[0_0_20px_rgba(255,200,80,0.9)]">{hud.banner.text}</div>
          {hud.banner.sub && <div className="mt-1 text-lg tracking-widest text-amber-300">{hud.banner.sub}</div>}
        </div>
      )}
      {m?.kind === "pvp" && m.phase === "intro" && (
        <div className="absolute inset-x-0 top-[40%] flex justify-center"><div key={m.count} className="text-9xl font-black text-white drop-shadow-[0_0_30px_rgba(255,255,255,0.8)]" style={{ animation: "bannerPop 1s ease-out" }}>{m.count}</div></div>
      )}

      {/* controls cheat */}
      <div className="absolute bottom-2 left-1/2 -translate-x-1/2 rounded bg-black/40 px-3 py-1 text-[10px] text-slate-400">
        Tap attack = bolt • Hold attack = charge secondary spell • Cast both elements quickly to PRIME a fusion • ESC pause
      </div>

      {/* dungeon choices */}
      {m?.choices && (
        <div className="pointer-events-auto absolute inset-0 flex flex-col items-center justify-center bg-black/60 backdrop-blur-sm">
          <h2 className="mb-6 text-4xl font-black tracking-widest text-amber-200">ROOM CLEARED — CHOOSE A REWARD</h2>
          <div className="flex gap-5">
            {m.choices.map((c: any) => (
              <button key={c.id} onClick={() => (world.mode as any).pick(c.id)} className="w-60 rounded-xl border border-amber-300/50 bg-slate-900/90 p-5 text-center transition hover:scale-105 hover:border-amber-200 hover:shadow-[0_0_30px_#fbbf2488]">
                <div className="text-5xl">{c.icon}</div>
                <div className="mt-2 text-xl font-bold text-amber-200">{c.name}</div>
                <div className="mt-1 text-sm text-slate-300">{c.desc}</div>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* pause */}
      {paused && !result && (
        <div className="pointer-events-auto absolute inset-0 flex items-center justify-center bg-black/70 backdrop-blur-sm">
          <div className="w-[560px] rounded-2xl border border-amber-200/30 bg-slate-950/90 p-8 text-center">
            <h2 className="mb-5 text-4xl font-black tracking-widest text-amber-200">PAUSED</h2>
            <div className="mb-6 grid grid-cols-2 gap-4 text-left text-xs text-slate-300">
              {[0, 1].map((pl) => (
                <div key={pl} className="rounded-lg bg-black/40 p-3">
                  <div className={`mb-1 font-bold ${pl ? "text-rose-300" : "text-sky-300"}`}>PLAYER {pl + 1}</div>
                  {(["up", "left", "down", "right", "jump", "primary", "secondary", "fusion", "special", "dodge", "ultimate"] as Action[]).map((a) => (
                    <div key={a} className="flex justify-between"><span className="capitalize">{a}</span><span className="font-bold text-amber-200">{niceKey(bindings[pl][a])}</span></div>
                  ))}
                </div>
              ))}
            </div>
            <div className="flex justify-center gap-3">
              <Btn onClick={() => useGameUi.setState({ paused: false })}>Resume</Btn>
              <Btn variant="blue" onClick={restart}>Restart</Btn>
              <Btn variant="red" onClick={quit}>Quit to Menu</Btn>
            </div>
          </div>
        </div>
      )}

      {/* result */}
      {result && (
        <div className="pointer-events-auto absolute inset-0 flex items-center justify-center bg-black/70 backdrop-blur-sm">
          <div className="w-[560px] rounded-2xl border border-amber-200/40 bg-slate-950/90 p-8 text-center shadow-[0_0_60px_#fbbf2433]" style={{ animation: "bannerPop 0.6s ease-out" }}>
            <h2 className={`text-5xl font-black tracking-widest ${result.win ? "text-amber-200" : "text-rose-300"}`}>{result.title}</h2>
            <p className="mt-1 text-slate-300">{result.subtitle}</p>
            <div className="my-4 space-y-1 text-sm text-slate-200">{result.lines.map((l, i) => <div key={i}>{l}</div>)}</div>
            <div className="mb-5 flex justify-center gap-6 text-lg font-bold"><span className="text-fuchsia-300">+{Math.round(result.xp)} XP</span><span className="text-amber-300">+{Math.round(result.essence)} ✦ Essence</span></div>
            <div className="flex justify-center gap-3">
              <Btn onClick={() => { audio.ui("ok"); restart(); }}>{session.mode === "pvp" ? "Rematch" : "Play Again"}</Btn>
              <Btn variant="dark" onClick={quit}>Main Menu</Btn>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
