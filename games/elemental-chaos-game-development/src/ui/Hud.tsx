"use client";
import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import { audio } from "@/game/audio";
import { xpForLevel } from "@/game/data/balance";
import { getEngine } from "@/game/engine/fusion";
import { attachInput, configureInput, inputState, requestLock, setInputActive } from "@/game/input";
import { HudSnap, currentMatch } from "@/game/runtime";
import { useGame } from "@/game/store";
import { STATUS_INFO } from "@/game/types";
import { Bar, Btn, ElementIcon, Panel, rarityColor } from "./common";

const GameCanvas = dynamic(() => import("@/render/World3D"), { ssr: false });

const fmtTime = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

function SpellButton({ id, s }: { id: string; s: HudSnap["spells"][string] }) {
  const pct = s.max > 0 ? Math.min(1, s.cd / s.max) : 0;
  return (
    <div className="relative h-14 w-14 overflow-hidden rounded-lg border-2 text-center" style={{ borderColor: s.ready ? s.color : "#3a3060", background: "rgba(15,10,30,.85)", boxShadow: s.ready ? `0 0 12px ${s.color}88` : "none" }} title={s.name}>
      <div className="absolute inset-0 opacity-30" style={{ background: `radial-gradient(circle, ${s.color}, transparent 70%)` }} />
      <div className="relative mt-1 px-0.5 text-[9px] font-bold leading-tight text-white">{s.name}</div>
      {pct > 0 && <div className="absolute inset-x-0 bottom-0 bg-black/70" style={{ height: `${pct * 100}%` }} />}
      {pct > 0 && <div className="absolute inset-0 grid place-items-center text-sm font-black text-white">{s.cd.toFixed(1)}</div>}
      <div className="absolute bottom-0 left-0 right-0 bg-black/60 text-[9px] font-bold text-amber-200">{s.key}{s.cost > 0 ? ` · ${s.cost}` : ""}</div>
      {id === "ultimate" && !s.ready && <div className="absolute inset-0 bg-black/40" />}
    </div>
  );
}

export function Hud({ snap }: { snap: HudSnap }) {
  const save = useGame((s) => s.save);
  const eng = getEngine();
  const need = xpForLevel(save.level);
  const f = snap.fusion;
  const fusColor = f.state === "known" ? f.color : f.state === "unknown" ? "#ffd24a" : f.state === "locked" ? "#ffb84a" : "#777";
  return (
    <div className="pointer-events-none absolute inset-0 select-none text-white">
      {/* damage / status overlays */}
      <div className="absolute inset-0" style={{ boxShadow: `inset 0 0 ${80 + snap.hurt * 120}px rgba(255,0,40,${snap.hurt * 0.6 + (snap.hp / snap.maxHp < 0.25 ? 0.25 : 0)})` }} />
      {snap.blind && <div className="absolute inset-0 bg-white/60" />}
      {/* crosshair */}
      <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2">
        <div className="h-2 w-2 rounded-full border border-white/90" style={{ boxShadow: "0 0 6px #fff" }} />
        {snap.charge > 0 && <div className="absolute -left-6 top-4 w-14"><Bar value={snap.charge} max={1} color="#ffd24a" height={5} /></div>}
      </div>
      {/* top center */}
      <div className="absolute left-1/2 top-3 w-[520px] -translate-x-1/2 text-center">
        <div className="title-font text-xs uppercase tracking-widest text-amber-200">{snap.info.label}</div>
        <div className="flex items-center justify-center gap-4 text-lg font-bold">
          {snap.info.timer !== null && <span className="rounded bg-black/50 px-2">⏱ {fmtTime(snap.info.timer)}</span>}
          <span className="rounded bg-black/50 px-2 text-sm">{snap.info.objective}</span>
        </div>
        {snap.info.scores.length > 0 && (
          <div className="mt-1 flex justify-center gap-3 text-sm font-bold">
            {snap.info.scores.map((s) => <span key={s.team} className={`rounded px-2 py-0.5 ${s.you ? "bg-sky-600/70" : "bg-rose-700/70"}`}>{s.name}: {s.score}</span>)}
          </div>
        )}
        {snap.info.progress && <div className="mt-1 text-sm text-emerald-300">{snap.info.progress}</div>}
        {snap.restriction && <div className="mt-1 text-xs font-bold text-orange-300">Trial rule: {snap.restriction}</div>}
        {snap.normalized && <div className="text-[10px] uppercase tracking-widest text-sky-300">Competitive stat normalization active</div>}
      </div>
      {snap.info.boss && (
        <div className="absolute left-1/2 top-24 w-[560px] -translate-x-1/2">
          <div className="title-font text-center text-sm font-bold text-rose-200">{snap.info.boss.name}{snap.info.boss.boss ? ` — ${snap.info.boss.boss.title}` : ""}</div>
          <Bar value={snap.info.boss.hp} max={snap.info.boss.maxHp} color="#ff4a5a" height={14} />
        </div>
      )}
      {snap.target && !snap.target.boss && (
        <div className="absolute left-1/2 top-24 w-60 -translate-x-1/2 rounded-lg bg-black/55 p-2" style={{ marginTop: snap.info.boss ? 50 : 0 }}>
          <div className="flex justify-between text-xs font-bold"><span>{snap.locked ? "🔒 " : ""}{snap.target.name}</span><span>{Math.ceil(snap.target.hp)}</span></div>
          <Bar value={snap.target.hp} max={snap.target.max} color={snap.target.elite ? "#ffd24a" : "#ff6b6b"} height={8} />
          <div className="mt-1 flex gap-1">{snap.target.statuses.map((s) => <span key={s} title={STATUS_INFO[s].name} style={{ color: STATUS_INFO[s].color }}>{STATUS_INFO[s].icon}</span>)}</div>
        </div>
      )}
      {snap.info.banner && <div key={snap.info.banner} className="banner title-font absolute left-1/2 top-[30%] -translate-x-1/2 text-center text-4xl font-black uppercase text-amber-100" style={{ textShadow: "0 0 30px #ff9a3a, 0 4px 0 #000" }}>{snap.info.banner}</div>}
      {/* top-left: level + statuses */}
      <div className="absolute left-4 top-4 w-64">
        <div className="flex items-center justify-between text-xs font-bold"><span className="text-amber-200">Lv {save.level} · {save.title}</span><span>{save.xp}/{need} XP</span></div>
        <Bar value={save.xp} max={need} color="#7aa8ff" height={5} />
        <div className="mt-2 flex flex-wrap gap-1">{snap.statuses.map((s) => <span key={s.id} className="chip" style={{ color: STATUS_INFO[s.id].color }}>{STATUS_INFO[s.id].icon} {STATUS_INFO[s.id].name} {s.t.toFixed(0)}s</span>)}</div>
      </div>
      {/* right: feed */}
      <div className="absolute right-4 top-4 flex w-80 flex-col items-end gap-1">
        {snap.feed.map((x) => <div key={x.id} className="slide-in rounded bg-black/55 px-2 py-0.5 text-right text-xs font-bold" style={{ color: x.color, opacity: Math.min(1, x.t) }}>{x.text}</div>)}
      </div>
      {snap.info.scores.length === 0 && null}
      {/* bottom-left: bars */}
      <div className="absolute bottom-4 left-4 w-80">
        <div className="mb-1 text-xs font-bold text-rose-200">HP {Math.ceil(snap.hp)} / {Math.round(snap.maxHp)} {snap.absorb > 0 && <span className="text-sky-300">(+{Math.ceil(snap.absorb)} shield)</span>}</div>
        <Bar value={snap.hp} max={snap.maxHp} color="#ff4a5a" height={16} />
        <div className="mb-1 mt-2 text-xs font-bold text-sky-200">MANA {Math.floor(snap.mana)} / {Math.round(snap.maxMana)}</div>
        <Bar value={snap.mana} max={snap.maxMana} color="#4aa8ff" height={12} />
        <div className="mb-1 mt-2 text-xs font-bold text-amber-200">ULTIMATE {Math.floor(snap.ult)}%</div>
        <Bar value={snap.ult} max={100} color="#ffd24a" height={8} />
      </div>
      {/* bottom-center: element slots + spells */}
      <div className="absolute bottom-4 left-1/2 flex -translate-x-1/2 flex-col items-center gap-2">
        <div className="flex gap-3">
          {(["primary", "alt", "aoe", "utility", "ultimate"] as const).map((k) => <SpellButton key={k} id={k} s={snap.spells[k]} />)}
        </div>
        <div className="flex gap-1.5 rounded-xl bg-black/50 p-1.5">
          {snap.slots.map((s, i) => (
            <div key={i} className="relative" style={{ opacity: s ? 1 : 0.35 }}>
              <div className={`rounded-full p-0.5 ${i === snap.active ? "ring-2 ring-white" : ""} ${s && s === snap.secondary ? "ring-2 ring-fuchsia-400" : ""}`}>
                {s ? <ElementIcon id={s} size={38} /> : <div className="h-[38px] w-[38px] rounded-full border border-dashed border-white/20" />}
              </div>
              <div className="absolute -bottom-1 left-1/2 -translate-x-1/2 rounded bg-black/70 px-1 text-[9px] font-bold">{i + 1}</div>
              {i === snap.active && <div className="absolute -top-2 left-1/2 -translate-x-1/2 text-[10px] text-white">▼</div>}
              {s && s === snap.secondary && <div className="absolute -top-2 left-1/2 -translate-x-1/2 text-[10px] text-fuchsia-300">◆</div>}
            </div>
          ))}
        </div>
      </div>
      {/* bottom-right: fusion */}
      <div className="absolute bottom-4 right-4 w-72 rounded-xl border bg-black/60 p-3" style={{ borderColor: fusColor, boxShadow: `0 0 16px ${fusColor}55` }}>
        <div className="title-font mb-1 text-xs uppercase tracking-widest text-fuchsia-200">Fusion · F</div>
        <div className="flex items-center gap-2">
          {f.a ? <ElementIcon id={f.a} size={34} /> : null}<span>+</span>{f.b ? <ElementIcon id={f.b} size={34} /> : null}<span>→</span>
          {f.state === "known" && f.name ? <ElementIcon id={eng.find(f.a, f.b)?.id ?? f.a} size={40} /> : <div className="grid h-10 w-10 place-items-center rounded-full border-2 border-dashed text-xl" style={{ borderColor: fusColor, color: fusColor }}>?</div>}
        </div>
        {f.state === "known" && <div className="mt-1 text-xs"><b style={{ color: f.color }}>{f.name}</b> <span style={{ color: rarityColor[f.rarity ?? "common"] }}>· Gen {f.gen}</span><div className="text-white/70">{f.desc}</div><div className="mt-1"><SpellMini s={snap.spells.fusion} /></div></div>}
        {f.state === "unknown" && <div className="mt-1 text-xs font-bold text-amber-200">Untested combination — press F to experiment. Unknown pairs may reveal a brand-new element (small mana cost if nothing happens).</div>}
        {f.state === "locked" && <div className="mt-1 text-xs text-orange-300">The elements resonate, but you lack: {f.missing?.join(", ")}</div>}
        {f.state === "invalid" && <div className="mt-1 text-xs text-white/60">These elements don't react. Try a different pair (wheel / X cycles the 2nd element, hold G + number sets it).</div>}
        {f.state === "same" && <div className="mt-1 text-xs text-white/60">Choose a different second element (mouse wheel / X).</div>}
      </div>
      {!snap.alive && (
        <div className="absolute inset-0 grid place-items-center bg-black/50">
          <div className="text-center"><div className="title-font text-5xl font-black text-rose-300">DEFEATED</div>{snap.respawn > 0 && <div className="mt-2 text-xl">Respawning in {snap.respawn.toFixed(1)}…</div>}</div>
        </div>
      )}
      {snap.fps > 0 && useGame.getState().save.settings.showFps && <div className="absolute bottom-1 left-1/2 text-[10px] text-lime-300">{snap.fps} FPS</div>}
    </div>
  );
}

function SpellMini({ s }: { s: HudSnap["spells"][string] }) {
  return <div className="flex items-center gap-2 text-[11px]"><span className="rounded px-1 font-bold" style={{ background: s.color + "55" }}>{s.name}</span><span>Mana {s.cost}</span><span>CD {s.max.toFixed(0)}s</span>{s.cd > 0 && <span className="text-amber-300">({s.cd.toFixed(1)}s)</span>}</div>;
}

function PauseMenu({ onResume }: { onResume: () => void }) {
  const [confirm, setConfirm] = useState(false);
  const s = useGame((st) => st.save);
  return (
    <div className="pointer-events-auto absolute inset-0 z-20 grid place-items-center bg-black/65 backdrop-blur-sm">
      <Panel title="Paused" className="w-[440px]">
        <div className="flex flex-col gap-2">
          <Btn variant="primary" onClick={onResume}>Resume</Btn>
          <div className="text-xs text-white/70">
            <b>Controls</b>: WASD move · Mouse aim · LMB primary · RMB alt (hold to charge) · Q area · E utility · R ultimate · F fusion · Space jump · Shift sprint · C dodge · B block · Tab lock-on · 1-8 choose element · wheel/X second element · G+number set second element · Esc pause
          </div>
          <div className="text-xs text-white/60">Graphics: {s.settings.quality} (change in Settings; applies to next match) · {currentMatch?.world.loadout.normalized ? "Stats normalized" : "Progression stats active"}</div>
          {!confirm ? <Btn variant="danger" onClick={() => setConfirm(true)}>Leave match</Btn> : (
            <div className="flex gap-2"><Btn variant="danger" className="flex-1" onClick={() => currentMatch?.abandon()}>Confirm leave</Btn><Btn variant="ghost" className="flex-1" onClick={() => setConfirm(false)}>Cancel</Btn></div>
          )}
        </div>
      </Panel>
    </div>
  );
}

export function GameView() {
  const [snap, setSnap] = useState<HudSnap | null>(null);
  const [paused, setPaused] = useState(false);
  const [locked, setLocked] = useState(false);
  const match = currentMatch;
  const go = useGame((s) => s.go);
  const settings = useGame((s) => s.save.settings);
  const pausedRef = useRef(false);

  useEffect(() => {
    if (!match) { go("menu"); return; }
    const pause = () => { if (match.ended || pausedRef.current) return; pausedRef.current = true; match.paused = true; setInputActive(false); setPaused(true); };
    configureInput({ keys: settings.keys, sensitivity: settings.sensitivity, invertY: settings.invertY, onPause: pause });
    const detach = attachInput();
    setInputActive(true);
    requestLock();
    const id = setInterval(() => { if (match && !match.ended) { setSnap(match.snapshot()); setLocked(inputState.locked || inputState.freeLook); } }, 90);
    const onVis = () => { if (document.hidden) pause(); };
    document.addEventListener("visibilitychange", onVis);
    return () => { clearInterval(id); detach(); setInputActive(false); document.removeEventListener("visibilitychange", onVis); };
  }, [match]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!match) return null;
  const resume = () => { pausedRef.current = false; match.paused = false; setPaused(false); setInputActive(true); audio.resume(); requestLock(); };
  return (
    <div className="absolute inset-0">
      <GameCanvas match={match} />
      {snap && <Hud snap={snap} />}
      {!paused && !locked && snap && (
        <div className="pointer-events-none absolute inset-x-0 bottom-32 text-center"><span className="rounded bg-black/70 px-4 py-2 text-sm font-bold text-amber-200">Click to capture the mouse and take control</span></div>
      )}
      {paused && <PauseMenu onResume={resume} />}
      <FlashOverlay />
    </div>
  );
}

function FlashOverlay() {
  const [o, setO] = useState({ a: 0, c: "#fff" });
  useEffect(() => { const id = setInterval(() => { const w = currentMatch?.world; if (w) setO({ a: w.flashScreen, c: w.flashColor }); }, 60); return () => clearInterval(id); }, []);
  return <div className="pointer-events-none absolute inset-0" style={{ background: o.c, opacity: o.a * 0.5 }} />;
}

export function DiscoveryOverlay() {
  const q = useGame((s) => s.discoveryQueue);
  const pop = useGame((s) => s.popDiscovery);
  const id = q[0];
  useEffect(() => { if (!id) return; const t = setTimeout(pop, 5200); return () => clearTimeout(t); }, [id, pop]);
  if (!id) return null;
  const r = getEngine().recipes.get(id); if (!r) return null;
  const [a, b] = r.inputs;
  return (
    <div key={id} className="pointer-events-none fixed inset-0 z-40 grid place-items-center">
      <div className="absolute inset-0" style={{ background: `radial-gradient(circle at center, ${r.color}55, #000000aa 70%)`, animation: "fade-up .5s both" }} />
      <div className="relative text-center">
        <div className="absolute left-1/2 top-1/2 -z-10 h-[520px] w-[520px] -translate-x-1/2 -translate-y-1/2 rounded-full opacity-50" style={{ background: `conic-gradient(from 0deg, transparent, ${r.color}, transparent, ${r.color2}, transparent, ${r.color}, transparent)`, animation: "spin-slow 6s linear infinite", maskImage: "radial-gradient(circle, transparent 28%, black 30%, transparent 70%)", WebkitMaskImage: "radial-gradient(circle, transparent 28%, black 30%, transparent 70%)" }} />
        <div className="title-font text-sm uppercase tracking-[0.5em] text-amber-200">New Element Discovered</div>
        <div className="reveal mx-auto my-4 grid h-36 w-36 place-items-center rounded-full text-7xl" style={{ background: `radial-gradient(circle at 30% 25%, ${r.color2}, ${r.color})`, boxShadow: `0 0 80px ${r.color}, 0 0 160px ${r.color}88`, color: "#1a0d2e" }}>{r.icon}</div>
        <div className="shine-text title-font text-6xl font-black uppercase" style={{ animation: "fade-up .8s .4s both, shine 4s linear infinite" }}>{r.name}</div>
        <div className="mt-3 flex items-center justify-center gap-3 text-xl" style={{ animation: "fade-up .6s .7s both" }}><ElementIcon id={a} size={40} /> + <ElementIcon id={b} size={40} /> = <span className="font-bold" style={{ color: r.color }}>{r.name}</span></div>
        <div className="mt-2 text-sm" style={{ color: rarityColor[r.rarity], animation: "fade-up .6s .9s both" }}>Generation {r.generation} · {r.rarity.toUpperCase()} · {r.role}</div>
        <div className="mx-auto mt-2 max-w-md text-sm text-white/80" style={{ animation: "fade-up .6s 1.1s both" }}>{r.desc}</div>
        <div className="mt-3 text-xs font-bold text-emerald-300" style={{ animation: "fade-up .6s 1.3s both" }}>Permanently saved to your Codex — now available for loadouts.</div>
      </div>
    </div>
  );
}

export function Toasts() {
  const toasts = useGame((s) => s.toasts);
  return (
    <div className="pointer-events-none fixed bottom-24 left-1/2 z-50 flex -translate-x-1/2 flex-col items-center gap-2">
      {toasts.map((t) => (
        <div key={t.id} className="fade-up glass px-4 py-2 text-sm font-bold" style={{ color: t.kind === "achievement" ? "#ffd24a" : t.kind === "level" ? "#7aff9b" : t.kind === "warn" ? "#ff9a9a" : "#fff", borderColor: t.kind === "achievement" ? "#ffd24a" : undefined }}>
          {t.kind === "achievement" ? "🏆 " : t.kind === "level" ? "⬆ " : ""}{t.text}
        </div>
      ))}
    </div>
  );
}
