import { useState, useEffect } from "react";
import { useStore, toast, type Panel } from "../game/state/store";
import { saveGame, loadGame, listSaves, type SlotId } from "../game/state/save";
import { session, startGame, quitToTitle } from "./session";
import { Attributes, Skills, Garden, Mastery, Fusion, Loadouts } from "./panels/progression";
import { Inventory, Crafting, Shop, Inn } from "./panels/items";
import { WorldMap, Journal, Bestiary, Records, GameModes, SettingsPanel } from "./panels/world";
import { Btn, Card, H } from "./kit";

const TABS: [Exclude<Panel, null>, string][] = [
  ["pause", "⏸ Menu"], ["character", "Attributes"], ["skills", "Skill Trees"], ["garden", "Skill Garden"], ["mastery", "Mastery & Evolution"], ["fusion", "Fusion"], ["loadout", "Loadouts"],
  ["inventory", "Inventory"], ["crafting", "Crafting"], ["map", "World Map"], ["journal", "Quests"], ["bestiary", "Bestiary"], ["records", "Records"], ["modes", "Game Modes"], ["settings", "Settings"],
];

function Pause() {
  const g = session.game!;
  const [saves, setSaves] = useState<{ slot: SlotId; time: number; level: number }[]>([]);
  const refresh = () => void listSaves().then(setSaves);
  useEffect(refresh, []);
  const save = async (slot: SlotId) => {
    if (g.player.pos.x < 2000) g.char.pos = { x: g.player.pos.x, z: g.player.pos.z };
    await saveGame(slot, g.char); toast("Game saved."); refresh();
  };
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <div className="space-y-2">
        <H>Paused</H>
        <Btn className="w-full py-2" onClick={() => g.closePanel()}>Resume</Btn>
        <Btn tone="violet" className="w-full py-2" onClick={() => {
          // in fullscreen, supporting browsers let the game capture Ctrl+W and friends
          void document.documentElement.requestFullscreen?.().then(() => (navigator as unknown as { keyboard?: { lock?: () => Promise<void> } }).keyboard?.lock?.()).catch(() => {});
          g.closePanel();
        }}>Play fullscreen</Btn>
        {g.modes.active && <Btn tone="red" className="w-full py-2" onClick={() => { g.closePanel(); g.modes.exit(); }}>Leave activity</Btn>}
        {!g.modes.active && <Btn tone="ghost" className="w-full py-2" onClick={() => { g.closePanel(); g.travel(g.char.checkpoint.x, g.char.checkpoint.z); }}>Return to checkpoint ({g.char.checkpoint.name})</Btn>}
        <Btn tone="ghost" className="w-full py-2" onClick={() => quitToTitle()}>Save & quit to title</Btn>
        <Card className="text-xs text-slate-300">
          <b>Controls</b><br />WASD move · Shift sprint · Space jump · Ctrl dodge · C guard/parry (dive when swimming)<br />B walk · Alt also dodges<br />LMB light/charged · RMB heavy · Q weapon skill · E R Z X abilities · F ultimate<br />1–7 weapons · Tab lock-on · G interact · V potion · H mount<br />I inventory · K skills · J journal · M map · Esc menu<br /><span className="text-slate-500">Tip: browsers reserve Ctrl+W — rebind dodge in Settings if you prefer another key.</span>
        </Card>
      </div>
      <div>
        <H>Save slots</H>
        {(["manual1", "manual2", "manual3", "auto"] as SlotId[]).map((slot) => {
          const s = saves.find((x) => x.slot === slot);
          return (
            <Card key={slot} className="mb-2 flex items-center gap-2">
              <div className="flex-1 text-sm"><b className="capitalize">{slot.replace("manual", "Slot ")}</b><div className="text-xs text-slate-400">{s ? `Level ${s.level} · ${new Date(s.time).toLocaleString()}` : "Empty"}</div></div>
              {slot !== "auto" && <Btn disabled={g.modes.active} onClick={() => void save(slot)}>Save</Btn>}
              <Btn tone="ghost" disabled={!s} onClick={() => void loadGame(slot).then((c) => { if (c) { quitToTitle(); setTimeout(() => startGame(c), 50); } else toast("Save is corrupted.", "#ff8080"); })}>Load</Btn>
            </Card>
          );
        })}
      </div>
    </div>
  );
}

export function Panels() {
  const panel = useStore((s) => s.panel);
  const arg = useStore((s) => s.panelArg);
  useStore((s) => s.version);
  const g = session.game;
  if (!panel || !g) return null;
  const c = g.char;
  return (
    <div className="absolute inset-0 z-20 flex items-center justify-center bg-black/60 p-2 backdrop-blur-sm">
      <div className="flex h-full max-h-[94vh] w-full max-w-6xl flex-col rounded-xl border border-amber-300/35 bg-slate-950/95 text-slate-100 shadow-2xl">
        <div className="flex flex-wrap items-center gap-1 border-b border-amber-300/20 p-2">
          {TABS.map(([id, label]) => <button key={id} onClick={() => g.openPanel(id)} className={`rounded px-2 py-1 text-xs font-bold uppercase tracking-wider ${panel === id ? "bg-amber-500/25 text-amber-200" : "text-slate-400 hover:text-white"}`}>{label}</button>)}
          <Btn tone="red" className="ml-auto" onClick={() => g.closePanel()}>✕</Btn>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto p-4">
          {panel === "pause" && <Pause />}
          {panel === "character" && <Attributes c={c} />}
          {panel === "skills" && <Skills c={c} />}
          {panel === "garden" && <Garden c={c} goto={() => g.openPanel("skills")} />}
          {panel === "mastery" && <Mastery c={c} />}
          {panel === "fusion" && <Fusion c={c} />}
          {panel === "loadout" && <Loadouts c={c} />}
          {panel === "inventory" && <Inventory c={c} />}
          {panel === "crafting" && <Crafting key={arg} c={c} start={arg} />}
          {panel === "shop" && <Shop c={c} kind={arg} />}
          {panel === "inn" && <Inn c={c} open={(p, a) => g.openPanel(p, a)} />}
          {panel === "map" && <WorldMap c={c} />}
          {panel === "journal" && <Journal c={c} />}
          {panel === "bestiary" && <Bestiary c={c} />}
          {panel === "records" && <Records c={c} />}
          {panel === "modes" && <GameModes c={c} tab={arg} />}
          {panel === "settings" && <SettingsPanel />}
        </div>
      </div>
    </div>
  );
}
