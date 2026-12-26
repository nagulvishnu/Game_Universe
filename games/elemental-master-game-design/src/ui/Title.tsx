import { useEffect, useState } from "react";
import { ELEMENTS, ELEMENT_INFO } from "../game/data/elements";
import { listSaves, loadGame, type SlotId } from "../game/state/save";
import { newCharacter, ascend } from "../game/state/character";
import { toast } from "../game/state/store";
import { audio } from "../game/engine/audio";
import { startGame } from "./session";
import { SettingsPanel } from "./panels/world";
import { Btn, Card, H } from "./kit";

type View = "main" | "new" | "continue" | "modes" | "settings" | "credits";

export function Title() {
  const [view, setView] = useState<View>("main");
  const [saves, setSaves] = useState<{ slot: SlotId; time: number; level: number }[]>([]);
  const [confirm, setConfirm] = useState(false);
  useEffect(() => void listSaves().then(setSaves), []);
  const load = async (slot: SlotId, open?: "modes") => {
    audio.init();
    const c = await loadGame(slot);
    if (c) startGame(c, { open }); else toast("That save could not be read.");
  };
  const begin = (mode: "story" | "free" | "ascended", open?: "modes") => {
    audio.init();
    const c = newCharacter();
    if (mode === "ascended") ascend(c);
    if (mode === "free") c.freeRoam = true;
    startGame(c, { open, intro: mode === "story" });
  };
  const item = "font-display w-64 border-0 border-b border-amber-200/20 bg-transparent py-2 text-xl uppercase tracking-[0.25em] text-amber-50/90 transition hover:border-amber-300 hover:text-amber-300 disabled:opacity-30";
  return (
    <div className="title-bg relative h-full w-full overflow-y-auto text-slate-100">
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        {ELEMENTS.map((e, i) => (
          <div key={e} className="orb absolute flex h-14 w-14 items-center justify-center rounded-full text-2xl" style={{ left: `${50 + Math.cos((i / 8) * Math.PI * 2) * 40}%`, top: `${50 + Math.sin((i / 8) * Math.PI * 2) * 40}%`, background: `radial-gradient(circle, ${ELEMENT_INFO[e].css}, transparent 70%)`, animationDelay: `${i * -0.7}s` }}>{ELEMENT_INFO[e].icon}</div>
        ))}
      </div>
      <div className="relative mx-auto flex min-h-full max-w-5xl flex-col items-center justify-center p-6">
        <div className="text-xs uppercase tracking-[0.6em] text-amber-300/80">The Eight Seals of Eternity</div>
        <h1 className="font-display bg-gradient-to-b from-amber-50 via-amber-300 to-amber-700 bg-clip-text text-center text-5xl font-black uppercase tracking-[0.12em] text-transparent drop-shadow-[0_4px_24px_rgba(251,191,36,.35)] md:text-7xl">Elemental Master</h1>
        <div className="my-4 h-px w-96 max-w-full bg-gradient-to-r from-transparent via-amber-300 to-transparent" />
        {view === "main" && (
          <div className="flex flex-col items-center">
            <button className={item} onClick={() => { audio.init(); setView("new"); }}>New Game</button>
            <button className={item} disabled={!saves.length} onClick={() => void load(saves[0].slot)}>Continue</button>
            {saves.length > 0 && <button className="text-xs text-slate-400 hover:text-amber-200" onClick={() => setView("continue")}>choose a save slot</button>}
            <button className={item} onClick={() => { audio.init(); setView("modes"); }}>Game Modes</button>
            <button className={item} onClick={() => setView("settings")}>Settings</button>
            <button className={item} onClick={() => setView("credits")}>Credits</button>
          </div>
        )}
        {view === "new" && (
          <div className="grid w-full gap-3 md:grid-cols-3">
            {([["story", "📖 Story Adventure", "Begin at Willowmere as an untrained Sealbearer. Learn to fight, attune to your first element and follow the campaign."], ["free", "🧭 Free Exploration", "A fresh character with the objective tracker hidden. Wander, hunt and grow at your own pace."], ["ascended", "✨ Ascended Start", "Level 35 with all eight elements learned, upgraded gear and points to spend. Ideal for trying builds, fusions, bosses and modes."]] as const).map(([k, t, d]) => (
              <Card key={k} className="flex flex-col bg-slate-950/70"><H>{t}</H><p className="flex-1 text-sm text-slate-300">{d}</p>
                <Btn className="mt-3" tone={saves.some((s) => s.slot === "auto") && confirm ? "red" : "gold"} onClick={() => { if (saves.some((s) => s.slot === "auto") && !confirm) { setConfirm(true); toast("Starting anew overwrites the autosave. Manual slots are kept. Press again to confirm."); return; } begin(k); }}>{confirm ? "Confirm (overwrites autosave)" : "Begin"}</Btn>
              </Card>
            ))}
          </div>
        )}
        {view === "continue" && (
          <div className="w-full max-w-md space-y-2">{saves.map((s) => <Btn key={s.slot} className="w-full py-2" onClick={() => void load(s.slot)}>{s.slot} — Level {s.level} — {new Date(s.time).toLocaleString()}</Btn>)}</div>
        )}
        {view === "modes" && (
          <Card className="max-w-xl bg-slate-950/80 text-center">
            <H>Game Modes</H>
            <p className="text-sm text-slate-300">Boss Rush, Dungeon Expeditions, Survival Arena, Combat Trials, Legendary Hunts and Expedition Mode all use your character, equipment and skills. Rewards carry back into the world.</p>
            <div className="mt-3 flex flex-wrap justify-center gap-2">
              {saves.length > 0 && <Btn onClick={() => void load(saves[0].slot, "modes")}>Use latest hero (Lv {saves[0].level})</Btn>}
              <Btn tone="violet" onClick={() => begin("ascended", "modes")}>Use an Ascended hero</Btn>
              <Btn tone="ghost" onClick={() => begin("free", "modes")}>Use a fresh hero</Btn>
            </div>
            {saves.some((s) => s.slot === "auto") && <p className="mt-2 text-[11px] text-slate-500">New heroes replace the autosave slot.</p>}
          </Card>
        )}
        {view === "settings" && <div className="w-full rounded-xl bg-slate-950/90 p-4"><SettingsPanel /></div>}
        {view === "credits" && (
          <Card className="max-w-lg bg-slate-950/80 text-center text-sm text-slate-300">
            <H>Credits</H>
            <p>Elemental Master — an original fantasy world, story and design.</p>
            <p>All models, animation, visual effects, music and sound are generated procedurally in code; no third-party assets.</p>
            <p>Built with React, TypeScript, Three.js, Zustand, Tailwind CSS and Vite (MIT-licensed libraries).</p>
          </Card>
        )}
        {view !== "main" && <Btn tone="ghost" className="mt-4" onClick={() => { setView("main"); setConfirm(false); }}>← Back</Btn>}
        <div className="mt-6 text-center text-[11px] text-slate-500">Keyboard and mouse required · Saves stay in this browser</div>
      </div>
    </div>
  );
}
