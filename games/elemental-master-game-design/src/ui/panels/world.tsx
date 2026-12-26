/* World map, quest journal, bestiary, boss records, game modes and settings. */
import { useEffect, useRef, useState } from "react";
import { QUESTS, LORE, ENDINGS, type EndingId } from "../../game/data/story";
import { CREATURES, BOSSES, BOSS_ORDER, type CreatureDef } from "../../game/data/creatures";
import { POIS, REGIONS, REGION_IDS, LEGENDARY_SPOTS, type Poi } from "../../game/data/world";
import { ELEMENT_INFO } from "../../game/data/elements";
import { ITEMS } from "../../game/data/items";
import { settings, saveSettings, PRESETS, DEFAULT_KEYS, type Preset } from "../../game/state/settings";
import type { Character } from "../../game/state/character";
import { toast } from "../../game/state/store";
import { audio } from "../../game/engine/audio";
import { mapImage, worldToMap } from "../../game/engine/game";
import { commit, session } from "../session";
import { Btn, Card, H } from "../kit";

const COLORS: Record<string, string> = { village: "#ffe070", boss: "#ff4060", dungeon: "#c070ff", temple: "#60e0ff", seal: "#ffffff", secret: "#80ff90", landmark: "#d0c0a0", wreck: "#d0a060", forge: "#ff9040" };

export function WorldMap({ c }: { c: Character }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [sel, setSel] = useState<Poi | null>(null);
  const S = 720;
  const found = (p: Poi) => c.discovered.includes(p.id) || p.type === "village" && c.discovered.includes(p.id) || p.type === "boss";
  useEffect(() => {
    const ctx = ref.current!.getContext("2d")!, g = session.game!;
    ctx.drawImage(mapImage(), 0, 0, S, S);
    ctx.textAlign = "center";
    for (const id of REGION_IDS) {
      const r = REGIONS[id], [x, y] = worldToMap(r.x, r.z, S);
      ctx.strokeStyle = "rgba(255,240,200,.35)"; ctx.setLineDash([6, 6]); ctx.beginPath(); ctx.arc(x, y, (210 / 1800) * S, 0, 7); ctx.stroke(); ctx.setLineDash([]);
      ctx.font = "bold 14px Georgia"; ctx.lineWidth = 3; ctx.strokeStyle = "#000"; ctx.fillStyle = "#fff2c8"; ctx.strokeText(r.name.toUpperCase(), x, y - 34); ctx.fillText(r.name.toUpperCase(), x, y - 34);
      ctx.font = "11px Georgia"; ctx.strokeText(`Lv ${r.level}+`, x, y - 21); ctx.fillText(`Lv ${r.level}+`, x, y - 21);
    }
    for (const p of POIS) {
      if (!found(p) && p.type !== "village") continue;
      if (p.type === "secret" && !c.discovered.includes(p.id)) continue;
      const [x, y] = worldToMap(p.x, p.z, S);
      ctx.fillStyle = c.discovered.includes(p.id) ? COLORS[p.type] || "#fff" : "#777"; ctx.strokeStyle = "#000"; ctx.lineWidth = 2;
      ctx.beginPath(); if (p.type === "village") ctx.rect(x - 5, y - 5, 10, 10); else ctx.arc(x, y, p.type === "boss" ? 6 : 4, 0, 7); ctx.fill(); ctx.stroke();
      if (p.type === "boss" && c.bosses[p.data!]) { ctx.fillStyle = "#fff"; ctx.font = "bold 11px sans-serif"; ctx.fillText("✓", x, y + 4); }
    }
    const m = g.quests.marker();
    if (m) { const [x, y] = worldToMap(m.x, m.z, S); ctx.fillStyle = "#ffd030"; ctx.font = "bold 24px serif"; ctx.strokeStyle = "#000"; ctx.lineWidth = 3; ctx.strokeText("◆", x, y - 6); ctx.fillText("◆", x, y - 6); }
    const p = g.player.pos.x < 2000 ? g.player.pos : c.pos;
    const [px, py] = worldToMap(p.x, p.z, S);
    ctx.fillStyle = "#40ff80"; ctx.strokeStyle = "#000"; ctx.beginPath(); ctx.arc(px, py, 7, 0, 7); ctx.fill(); ctx.stroke();
    if (sel) { const [x, y] = worldToMap(sel.x, sel.z, S); ctx.strokeStyle = "#fff"; ctx.beginPath(); ctx.arc(x, y, 11, 0, 7); ctx.stroke(); }
  });
  const click = (e: React.MouseEvent) => {
    const r = ref.current!.getBoundingClientRect();
    const u = ((e.clientX - r.left) / r.width) * S, v = ((e.clientY - r.top) / r.height) * S;
    const hit = POIS.filter((p) => c.discovered.includes(p.id) || p.type === "village" || p.type === "boss").map((p) => { const [x, y] = worldToMap(p.x, p.z, S); return { p, d: Math.hypot(x - u, y - v) }; }).filter((x) => x.d < 14).sort((a, b) => a.d - b.d)[0];
    setSel(hit?.p || null);
  };
  const canTravel = sel && c.discovered.includes(sel.id) && (sel.type === "village" || sel.type === "temple" || sel.type === "dungeon" || sel.type === "landmark");
  const travel = () => {
    const g = session.game!;
    if (g.modes.active) return toast("Leave the current activity first.", "#ff9090");
    if (g.boss || g.actors.some((a) => a.alive && a.aggro && a.pos.distanceTo(g.player.pos) < 30)) return toast("Cannot fast travel during combat.", "#ff9090");
    g.closePanel(); g.travel(sel!.x, sel!.z + (sel!.type === "village" ? 6 : 9));
  };
  return (
    <div>
      <H>World map</H>
      <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_240px]">
        <canvas ref={ref} width={S} height={S} onClick={click} className="mx-auto aspect-square max-h-[68vh] w-auto max-w-full cursor-pointer rounded-lg border border-amber-300/40" />
        <Card className="h-fit text-sm">
          {sel ? (<><b>{sel.name}</b><div className="capitalize text-slate-400">{sel.type} · {REGIONS[sel.region].name}</div>{canTravel ? <Btn className="mt-2 w-full" onClick={travel}>Fast travel</Btn> : <p className="mt-2 text-xs text-slate-500">{sel.type === "boss" ? "Approach on foot to challenge." : "Fast travel points: discovered villages, temples, dungeons and landmarks."}</p>}</>) : <p className="text-slate-400">Click a marker. Green: you. Gold ◆: tracked objective.</p>}
          <div className="mt-3 space-y-0.5">{Object.entries(COLORS).map(([k, v]) => <div key={k} className="flex items-center gap-2 capitalize"><span className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: v }} />{k}</div>)}</div>
          <div className="mt-2 text-xs text-slate-500">Discovered {c.discovered.length}/{POIS.length} locations</div>
        </Card>
      </div>
    </div>
  );
}

export function Journal({ c }: { c: Character }) {
  const active = Object.keys(c.quests.active);
  return (
    <div>
      <H>Quest journal — The Eight Seals of Eternity</H>
      <div className="grid gap-3 lg:grid-cols-2">
        <div className="space-y-2">
          {active.map((id) => {
            const q = QUESTS[id], st = c.quests.active[id];
            return (
              <Card key={id} className={c.quests.tracked === id ? "border-amber-300/70" : ""}>
                <div className="text-[11px] uppercase tracking-widest text-amber-400">{q.chapter || q.kind + " quest"}</div>
                <b className="font-display text-lg">{q.name}</b><p className="text-xs text-slate-400">{q.desc}</p>
                <ul className="mt-1 text-sm">{q.steps.slice(0, st.step + 1).map((s, i) => <li key={i} className={i < st.step ? "text-slate-500 line-through" : "text-slate-100"}>{i < st.step ? "✔" : "▸"} {s.text}{i === st.step && (s.count || 1) > 1 ? ` (${st.count}/${s.count})` : ""}</li>)}</ul>
                <div className="mt-1 flex items-center justify-between text-[11px] text-slate-500"><span>{q.xp} EXP · {q.gold}g</span>{c.quests.tracked !== id && <Btn tone="ghost" className="text-xs" onClick={() => { c.quests.tracked = id; c.freeRoam = false; commit(); }}>Track</Btn>}</div>
              </Card>
            );
          })}
          {!active.length && <Card>No active quests. Villagers marked in gold have work, and village quest boards list bounties.</Card>}
        </div>
        <div className="space-y-2">
          <Card><b>Completed ({c.quests.done.length}/{Object.keys(QUESTS).length})</b><div className="text-sm text-slate-400">{c.quests.done.map((id) => <div key={id}>✔ {QUESTS[id].name}</div>)}</div></Card>
          {c.ending && <Card><b>Ending reached: {ENDINGS[c.ending as EndingId].name}</b><p className="text-sm text-slate-300">{ENDINGS[c.ending as EndingId].text}</p></Card>}
          <Card><b>Lore ({c.lore.length}/{Object.keys(LORE).length})</b>{c.lore.map((id) => <details key={id} className="mt-1 text-sm"><summary className="cursor-pointer text-amber-200">{LORE[id].title}</summary><p className="text-slate-300">{LORE[id].text}</p></details>)}{!c.lore.length && <p className="text-xs text-slate-500">Investigate ruins and secret places.</p>}</Card>
        </div>
      </div>
    </div>
  );
}

function Entry({ d, c }: { d: CreatureDef; c: Character }) {
  const rec = c.bestiary[d.id];
  if (!rec) return <Card className="text-sm text-slate-600">??? — undiscovered ({REGIONS[d.habitat as keyof typeof REGIONS]?.name})</Card>;
  const known = rec.kills > 0;
  return (
    <Card className="text-sm">
      <div className="flex items-center gap-2"><span className="h-4 w-4 rounded-full" style={{ background: "#" + d.color.toString(16).padStart(6, "0") }} /><b>{d.name}</b><span className="ml-auto text-[10px] uppercase text-amber-400">{BOSSES[d.id] ? "boss" : d.legendary ? "legendary" : d.elite ? "elite" : d.corrupted ? "corrupted" : d.temper}</span></div>
      <p className="text-xs text-slate-400">{d.desc}</p>
      <div className="text-xs">Habitat: {REGIONS[d.habitat as keyof typeof REGIONS]?.name} · Defeated {rec.kills} · First seen {rec.first}</div>
      {known ? (
        <div className="text-xs">
          <div className="text-emerald-300">Weak: {d.weak.map((e) => ELEMENT_INFO[e].icon + e).join(" ") || "none"}</div>
          <div className="text-red-300">Resists: {d.resist.map((e) => ELEMENT_INFO[e].icon + e).join(" ") || "none"}</div>
          <div className="text-slate-300">Attacks: {[...new Set((BOSSES[d.id]?.phases.flatMap((p) => p.attacks) || d.attacks).map((a) => a.name))].join(", ") || "harmless"}</div>
          <div className="text-slate-400">Drops: {d.drops.map(([i]) => ITEMS[i].name).join(", ") || "—"}</div>
        </div>
      ) : <div className="text-xs text-slate-500">Defeat one to record weaknesses, attacks and drops.</div>}
    </Card>
  );
}
export function Bestiary({ c }: { c: Character }) {
  const [r, setR] = useState<string>("verdant");
  const list = [...Object.values(CREATURES).filter((d) => d.habitat === r && d.id !== "dummy" && d.id !== "sparring"), ...Object.values(BOSSES).filter((b) => b.region === r)];
  return (
    <div>
      <H>Bestiary — {Object.keys(c.bestiary).length} recorded</H>
      <div className="mb-2 flex flex-wrap gap-1">{REGION_IDS.map((id) => <Btn key={id} tone={r === id ? "gold" : "ghost"} onClick={() => setR(id)}>{REGIONS[id].name}</Btn>)}</div>
      <div className="grid gap-2 md:grid-cols-2 xl:grid-cols-3">{list.map((d) => <Entry key={d.id} d={d} c={c} />)}</div>
    </div>
  );
}

export function Records({ c }: { c: Character }) {
  return (
    <div>
      <H>Boss records & statistics</H>
      <div className="grid gap-2 md:grid-cols-2 xl:grid-cols-3">
        {[...BOSS_ORDER, "sealkeeper"].map((id) => {
          const b = BOSSES[id], r = c.bosses[id];
          return <Card key={id}><b className={r ? "text-amber-200" : ""}>{id === "sealkeeper" && !r ? "Hidden boss ???" : b.name}</b><div className="text-xs text-slate-400">{REGIONS[b.region as keyof typeof REGIONS].name}</div><div className="text-sm">{r ? `Defeated ×${r.kills} · best ${r.best}s · first ${r.first}` : "Not yet defeated"}</div><div className="text-xs text-slate-500">{id === "sealkeeper" && !r ? "" : "Weak point: " + b.weakpoint}</div></Card>;
        })}
      </div>
      <Card className="mt-3 grid grid-cols-2 gap-x-6 text-sm md:grid-cols-4">
        <div>Foes defeated: <b>{c.stats.kills}</b></div><div>Deaths: <b>{c.stats.deaths}</b></div><div>Damage dealt: <b>{Math.round(c.stats.damage).toLocaleString()}</b></div><div>Play time: <b>{Math.floor(c.stats.playtime / 60)} min</b></div>
        <div>Survival best: <b>{c.records.survival}</b></div><div>Boss Rush best: <b>{c.records.bossRush}/7</b></div><div>Dungeons cleared: <b>{c.records.dungeons}</b></div><div>Expeditions: <b>{c.records.expeditions}</b></div>
        <div>Legendary hunts: <b>{c.records.hunts.length}/4</b></div><div>Temples: <b>{c.temples.length}/7</b></div>
        <div className="col-span-2">Trial medals: <b>{["mastery", "dodge", "parry", "time", "damage"].map((k) => `${k} ${["–", "🥉", "🥈", "🥇"][c.records.trials[k] || 0]}`).join("  ")}</b></div>
      </Card>
    </div>
  );
}

export function GameModes({ c, tab }: { c: Character; tab: string }) {
  const g = session.game!;
  const go = (fn: () => void) => { useStoreClose(); fn(); g.input.lock(); };
  const useStoreClose = () => g.closePanel();
  const active = g.modes.active;
  return (
    <div>
      <H>Game modes</H>
      {active && <Card className="mb-3 flex items-center justify-between"><span>In progress: {g.modes.status()}</span><Btn tone="red" onClick={() => go(() => g.modes.exit())}>Abandon & return</Btn></Card>}
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        <Card><b>📖 Story Adventure</b><p className="text-xs text-slate-400">Follow the campaign across all seven regions, with main objective tracking.</p><Btn className="mt-2" onClick={() => { c.freeRoam = false; c.quests.tracked = Object.keys(c.quests.active).find((q) => QUESTS[q].kind === "main") || c.quests.tracked; if (active) g.modes.exit(); g.closePanel(); commit(); }}>Track the story</Btn></Card>
        <Card><b>🧭 Free Exploration</b><p className="text-xs text-slate-400">Hide the objective tracker and roam: hunt, gather, fish, solve temples.</p><Btn className="mt-2" onClick={() => { c.freeRoam = true; if (active) g.modes.exit(); g.closePanel(); commit(); }}>{c.freeRoam ? "Active — resume" : "Explore freely"}</Btn></Card>
        <Card><b>👑 Boss Rush</b><p className="text-xs text-slate-400">All seven bosses in sequence, rising difficulty. Record: {c.records.bossRush}/7</p><Btn className="mt-2" onClick={() => go(() => g.modes.start("bossrush"))}>Begin</Btn></Card>
        <Card><b>🌊 Survival Arena</b><p className="text-xs text-slate-400">Endless waves with temporary boons. Best score: {c.records.survival}</p><Btn className="mt-2" onClick={() => go(() => g.modes.start("survival"))}>Enter arena</Btn></Card>
        <Card><b>🏛️ Dungeon Expeditions</b><p className="text-xs text-slate-400">Combat rooms, spike traps, rune puzzle, elite, boss echo.</p><div className="mt-2 flex flex-wrap gap-1">{REGION_IDS.map((r) => <Btn key={r} tone="ghost" className="text-xs" onClick={() => go(() => g.modes.start("dungeon", r))}>{REGIONS[r].name} <span className="opacity-60">{REGIONS[r].level}</span></Btn>)}</div></Card>
        <Card><b>🎒 Expedition Mode</b><p className="text-xs text-slate-400">Limited supplies, relic objectives, extraction before time runs out.</p><div className="mt-2 flex flex-wrap gap-1">{REGION_IDS.map((r) => <Btn key={r} tone="ghost" className="text-xs" onClick={() => go(() => g.modes.start("expedition", r))}>{REGIONS[r].name}</Btn>)}</div></Card>
        <Card><b>🎯 Combat Trials</b><p className="text-xs text-slate-400">Weapon mastery uses your equipped weapon.</p><div className="mt-2 flex flex-wrap gap-1">{(["mastery", "dodge", "parry", "time", "damage"] as const).map((t) => <Btn key={t} tone="ghost" className="capitalize" onClick={() => go(() => g.modes.start("trial", t))}>{t} {["", "🥉", "🥈", "🥇"][c.records.trials[t] || 0]}</Btn>)}</div></Card>
        <Card className={tab === "hunts" ? "border-amber-300 md:col-span-2" : "md:col-span-2"}><b>🐾 Legendary Hunts</b>
          {Object.entries(LEGENDARY_SPOTS).map(([id, s]) => <div key={id} className="mt-1 flex items-center gap-2 text-sm"><div className="flex-1"><b>{c.records.hunts.includes(id) ? "✔ " : ""}{CREATURES[id].name}</b> <span className="text-xs text-slate-500">({REGIONS[CREATURES[id].habitat as keyof typeof REGIONS].name}, Lv {REGIONS[CREATURES[id].habitat as keyof typeof REGIONS].level}+)</span><div className="text-xs text-slate-400">{s.clue}</div></div><Btn onClick={() => go(() => g.modes.startHunt(id))}>Track</Btn></div>)}
        </Card>
      </div>
    </div>
  );
}

export function SettingsPanel({ onChange }: { onChange?: () => void }) {
  const [, force] = useState(0);
  const [binding, setBinding] = useState("");
  const apply = (prev: Preset) => { saveSettings(); audio.applyVolume(); session.game?.settingsChanged(prev); force((n) => n + 1); onChange?.(); };
  useEffect(() => {
    if (!binding) return;
    const fn = (e: KeyboardEvent) => { e.preventDefault(); e.stopPropagation(); if (e.code !== "Escape") settings.keys[binding] = e.code; setBinding(""); saveSettings(); };
    window.addEventListener("keydown", fn, true);
    return () => window.removeEventListener("keydown", fn, true);
  }, [binding]);
  const range = (label: string, key: "renderScale" | "viewDistance" | "effects" | "master" | "music" | "sfx" | "sensitivity", min: number, max: number, step: number) => (
    <label className="flex items-center gap-2 py-1 text-sm"><span className="w-32">{label}</span><input type="range" min={min} max={max} step={step} value={settings[key]} onChange={(e) => { settings[key] = Number(e.target.value); apply(settings.preset); }} className="flex-1 accent-amber-400" /><span className="w-12 text-right text-xs">{settings[key]}</span></label>
  );
  const select = <T extends string | number>(label: string, value: T, options: [T, string][], set: (v: T) => void) => (
    <label className="flex items-center gap-2 py-1 text-sm"><span className="w-32">{label}</span>
      <select value={value} onChange={(e) => { const prev = settings.preset; set(options.find((o) => String(o[0]) === e.target.value)![0]); apply(prev); }} className="flex-1 rounded border border-white/20 bg-slate-950 p-1">{options.map(([v, l]) => <option key={String(v)} value={v}>{l}</option>)}</select>
    </label>
  );
  return (
    <div>
      <H>Settings</H>
      <div className="grid gap-3 lg:grid-cols-3">
        <Card>
          <b>Graphics</b>
          {select<Preset>("Preset", settings.preset, [["performance", "Performance"], ["low", "Low"], ["medium", "Medium"], ["high", "High"]], (v) => Object.assign(settings, PRESETS[v], { preset: v }))}
          {select("Resolution", settings.resolution, [[0, "Native"], [1080, "1080p"], [900, "900p"], [720, "720p"]], (v) => (settings.resolution = v))}
          {range("Render scale", "renderScale", 0.5, 1.5, 0.05)}
          {select("Shadows", settings.shadows, [[0, "Off"], [1, "Standard"], [2, "Soft, high-res"]], (v) => (settings.shadows = v))}
          {range("View distance", "viewDistance", 130, 420, 10)}
          {range("Effects quality", "effects", 0.2, 1, 0.05)}
          {select("Anti-aliasing", settings.antialias ? 1 : 0, [[1, "On (next launch)"], [0, "Off (next launch)"]], (v) => (settings.antialias = !!v))}
          {select("Frame limit", settings.fpsLimit, [[0, "Unlimited (vsync)"], [30, "30"], [60, "60"], [120, "120"]], (v) => (settings.fpsLimit = v))}
          {select("Show FPS", settings.showFps ? 1 : 0, [[1, "Yes"], [0, "No"]], (v) => (settings.showFps = !!v))}
        </Card>
        <Card>
          <b>Audio & play</b>
          {range("Master", "master", 0, 1, 0.05)}{range("Music", "music", 0, 1, 0.05)}{range("Effects", "sfx", 0, 1, 0.05)}{range("Mouse speed", "sensitivity", 0.3, 2.5, 0.1)}
          {select("Difficulty", settings.difficulty, [["story", "Story"], ["normal", "Normal"], ["hard", "Hard"]], (v) => (settings.difficulty = v))}
          {select("Camera shake", settings.shake ? 1 : 0, [[1, "On"], [0, "Off"]], (v) => (settings.shake = !!v))}
          <p className="mt-2 text-xs text-slate-500">Mouse: LMB light (hold to charge) · RMB heavy · wheel zoom · 1–7 weapons. If the browser refuses to capture the mouse, drag to look.</p>
        </Card>
        <Card>
          <div className="flex justify-between"><b>Keybindings</b><Btn tone="ghost" className="text-xs" onClick={() => { settings.keys = { ...DEFAULT_KEYS }; saveSettings(); force((n) => n + 1); }}>Reset</Btn></div>
          <div className="max-h-80 overflow-y-auto">
            {Object.keys(DEFAULT_KEYS).map((k) => (
              <div key={k} className="flex items-center justify-between py-0.5 text-sm"><span className="capitalize">{k.replace(/(\d)/, " $1")}</span><Btn tone={binding === k ? "gold" : "ghost"} className="w-28 text-xs" onClick={() => setBinding(k)}>{binding === k ? "press a key…" : settings.keys[k]?.replace("Key", "")}</Btn></div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}
