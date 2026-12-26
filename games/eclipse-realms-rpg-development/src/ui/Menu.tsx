"use client";
import { useEffect, useState } from "react";
import { BOSSES } from "@/game/data/bosses";
import { CREATURES } from "@/game/data/creatures";
import { REGIONS, type RegionId } from "@/game/data/world";
import { TRIALS, QUARRIES, EXPEDITION_REGIONS, type ModeOptions } from "@/game/modes";
import { loadGame, loadRecords } from "@/game/save";
import { newProfile, useUI, type ModeId, type Profile } from "@/game/state";
import { SettingsForm } from "./Panels";

type View = "main" | "new" | "modes" | "settings" | "credits";
const HAIR = ["#e8e4ff", "#2a1a14", "#d8a040", "#c0402a", "#3a70d0", "#e070b0"];
const OUTFIT = ["#2d4a8a", "#7a2438", "#2a6a4a", "#4a2a70", "#2a2a34", "#d8d0c0"];

export default function Menu({ start }: { start: (mode: ModeId, options?: ModeOptions, fresh?: Profile) => void }) {
  const [view, setView] = useState<View>("main");
  const [save, setSave] = useState<{ label: string; level: number; savedAt: number } | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [look, setLook] = useState({ hair: HAIR[0], outfit: OUTFIT[0] });
  const [region, setRegion] = useState<RegionId>("verdant");
  const [tier, setTier] = useState(1);
  const toasts = useUI((s) => s.toasts);
  const records = loadRecords();

  useEffect(() => {
    void loadGame().then((s) => setSave(s ? { label: s.label, level: s.profile.level, savedAt: s.savedAt } : null));
  }, []);

  const item = "title-font block w-64 border-l-2 border-transparent py-2 pl-4 text-left text-xl tracking-[0.12em] text-amber-50/90 transition hover:border-amber-300 hover:bg-gradient-to-r hover:from-amber-300/20 hover:text-white";
  const card = "frame rounded-lg p-4";
  const chip = "btn text-sm";

  return (
    <div className="absolute inset-0 bg-cover bg-center" style={{ backgroundImage: "url(./images/menu.jpg)" }}>
      <div className="absolute inset-0 bg-gradient-to-r from-[#05060e] via-[#05060ecc] to-transparent" />
      <div className="relative flex h-full flex-col px-[6vw] py-[5vh]">
        <header>
          <h1 className="title-font text-[clamp(2.6rem,6vw,5rem)] font-bold leading-none tracking-[0.1em] text-amber-100 drop-shadow-[0_0_30px_rgba(180,120,255,0.55)]">ECLIPSE REALMS</h1>
          <p className="title-font mt-2 tracking-[0.45em] text-violet-200/80">THE SEVEN SEALS OF ETERNITY</p>
        </header>

        {view === "main" && (
          <nav className="rise mt-[6vh] space-y-1">
            <button className={item} onClick={() => (save && !confirm ? (setConfirm(true), setView("new")) : setView("new"))}>New Game</button>
            <button className={`${item} disabled:opacity-30`} disabled={!save} onClick={() => start("story")}>Continue</button>
            {save && <p className="pl-5 text-xs text-slate-300">Level {save.level} · {save.label} · {new Date(save.savedAt).toLocaleString()}</p>}
            <button className={item} onClick={() => setView("modes")}>Game Modes</button>
            <button className={item} onClick={() => setView("settings")}>Settings</button>
            <button className={item} onClick={() => setView("credits")}>Credits</button>
          </nav>
        )}

        {view === "new" && (
          <div className={`${card} rise mt-8 max-w-md`}>
            <h2 className="title-font mb-3 text-2xl text-amber-100">Shape your Vessel</h2>
            {(["hair", "outfit"] as const).map((k) => (
              <div key={k} className="mb-3">
                <p className="mb-1 text-sm uppercase tracking-widest text-slate-400">{k}</p>
                <div className="flex gap-2">
                  {(k === "hair" ? HAIR : OUTFIT).map((c) => (
                    <button key={c} aria-label={`${k} ${c}`} onClick={() => setLook({ ...look, [k]: c })} className={`h-9 w-9 rounded-full border-2 ${look[k] === c ? "border-amber-200" : "border-white/10"}`} style={{ background: c }} />
                  ))}
                </div>
              </div>
            ))}
            {save && <p className="mb-3 text-sm text-rose-300">A new story replaces your current save (Level {save.level}) at the first autosave.</p>}
            <div className="flex gap-2">
              <button className="btn" onClick={() => start("story", {}, Object.assign(newProfile(), look))}>Begin the Story</button>
              <button className="btn" onClick={() => setView("main")}>Back</button>
            </div>
          </div>
        )}

        {view === "modes" && (
          <div className="rise scroll mt-5 min-h-0 flex-1">
            <button className={`${chip} mb-3`} onClick={() => setView("main")}>← Back</button>
            <p className="mb-3 max-w-3xl text-sm text-slate-300">Story and Exploration share your save. Challenge modes use your saved hero (or a level 14 champion) and pay rewards back to your save without touching the story.</p>
            <div className="grid max-w-5xl gap-3 pb-6 md:grid-cols-2">
              <div className={card}>
                <h3 className="title-font text-lg text-amber-100">A · Story Adventure</h3>
                <p className="mb-2 text-sm text-slate-300">The campaign: a prologue, seven chapters and three endings.</p>
                <button className={chip} onClick={() => (save ? start("story") : setView("new"))}>{save ? "Continue story" : "Begin"}</button>
              </div>
              <div className={card}>
                <h3 className="title-font text-lg text-amber-100">B · Open-World Exploration</h3>
                <p className="mb-2 text-sm text-slate-300">All waystones open, every lair awake. Roam freely.</p>
                <button className={chip} onClick={() => start("explore")}>Explore</button>
              </div>
              <div className={card}>
                <h3 className="title-font text-lg text-amber-100">C · Boss Rush</h3>
                <p className="mb-2 text-sm text-slate-300">Seven sovereigns in a row.{records.bossRushBest ? ` Best: ${records.bossRushBest}s` : ""}</p>
                <button className={chip} onClick={() => start("bossrush")}>Challenge</button>
              </div>
              <div className={card}>
                <h3 className="title-font text-lg text-amber-100">D · Dungeon Expeditions</h3>
                <p className="mb-2 text-sm text-slate-300">Generated halls with traps, puzzles, elites and a boss. Cleared: {records.dungeons}</p>
                <div className="flex flex-wrap gap-2">
                  <select className="btn bg-[#141828] text-sm" value={region} onChange={(e) => setRegion(e.target.value as RegionId)}>
                    {Object.values(REGIONS).map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
                  </select>
                  <select className="btn bg-[#141828] text-sm" value={tier} onChange={(e) => setTier(+e.target.value)}>
                    {[1, 2, 3].map((t) => <option key={t} value={t}>Tier {t}</option>)}
                  </select>
                  <button className={chip} onClick={() => start("dungeon", { region, tier })}>Enter</button>
                </div>
              </div>
              <div className={card}>
                <h3 className="title-font text-lg text-amber-100">E · Survival Arena</h3>
                <p className="mb-2 text-sm text-slate-300">Endless waves with run upgrades.</p>
                <button className={chip} onClick={() => start("survival")}>Survive</button>
                {records.survival.slice(0, 5).map((s, i) => <p key={i} className="mt-1 text-xs text-slate-400">#{i + 1} · {s.score} pts · wave {s.wave} · {s.date}</p>)}
              </div>
              <div className={card}>
                <h3 className="title-font text-lg text-amber-100">F · Combat Trials</h3>
                <div className="mt-2 grid grid-cols-2 gap-2">
                  {TRIALS.map((t) => (
                    <button key={t.id} className={chip} title={t.desc} onClick={() => start("trials", { trial: t.id })}>
                      {t.name}
                      {records.trials[t.id] !== undefined && <span className="block text-xs text-emerald-300">Best {records.trials[t.id]}{t.id === "damage" ? " dmg" : "s"}</span>}
                    </button>
                  ))}
                </div>
              </div>
              <div className={card}>
                <h3 className="title-font text-lg text-amber-100">G · Legendary Hunts</h3>
                <p className="mb-2 text-sm text-slate-300">Follow the evidence, then face the quarry.</p>
                <div className="flex flex-wrap gap-2">
                  {QUARRIES.map((q) => <button key={q} className={chip} onClick={() => start("hunts", { quarry: q })}>{BOSSES[q]?.name ?? CREATURES[q].name.split(",")[0]}{records.hunts.includes(q) ? " ✓" : ""}</button>)}
                </div>
              </div>
              <div className={card}>
                <h3 className="title-font text-lg text-amber-100">H · Expedition</h3>
                <p className="mb-2 text-sm text-slate-300">Two potions, three relics, one way out. Successes: {records.expeditions}</p>
                <div className="flex flex-wrap gap-2">
                  {EXPEDITION_REGIONS.map((r) => <button key={r} className={chip} onClick={() => start("expedition", { region: r })}>{REGIONS[r].name}</button>)}
                </div>
              </div>
            </div>
          </div>
        )}

        {view === "settings" && (
          <div className={`${card} rise scroll mt-6 min-h-0 max-w-lg`}>
            <SettingsForm />
            <button className="btn mt-3" onClick={() => setView("main")}>Back</button>
          </div>
        )}

        {view === "credits" && (
          <div className={`${card} rise mt-8 max-w-lg text-sm leading-relaxed text-slate-200`}>
            <h2 className="title-font mb-2 text-2xl text-amber-100">Credits</h2>
            <p>An original game: world, story, characters and creatures created for Eclipse Realms.</p>
            <p className="mt-2">All 3D models and animations are procedural. All music and sound effects are synthesised live with the Web Audio API. Menu key art is AI-generated for this project.</p>
            <p className="mt-2">Built with Next.js, React, TypeScript, Three.js, React Three Fiber, Rapier and Zustand.</p>
            <button className="btn mt-3" onClick={() => setView("main")}>Back</button>
          </div>
        )}
        <div className="mt-auto text-xs text-slate-400">Best with keyboard + mouse on desktop · Headphones recommended</div>
      </div>
      <div className="absolute bottom-4 right-4 space-y-1">{toasts.map((t) => <div key={t.id} className="frame rounded px-3 py-2 text-sm">{t.text}</div>)}</div>
    </div>
  );
}
