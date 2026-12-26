"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { useGame } from "@/game/store";
import { newGame, migrate, type GameData } from "@/game/systems/rules";
import { deleteSlot, listSlots, loadSlot, saveSlot, type SlotInfo } from "@/game/systems/save";
import { SettingsView } from "./Panels";

export function MainMenu() {
  const engine = useGame((s) => s.engine);
  const [slots, setSlots] = useState<SlotInfo[]>([]);
  const [view, setView] = useState<"main" | "new" | "saves" | "settings">("main");
  const [confirm, setConfirm] = useState<string | null>(null);
  const [name, setName] = useState("Aster");
  const file = useRef<HTMLInputElement>(null);
  const importSlot = useRef(1);

  const refresh = useCallback(() => {
    listSlots().then(setSlots).catch((e) => useGame.getState().toast("Storage unavailable", String(e), "warn"));
  }, []);
  useEffect(refresh, [refresh]);

  const latest = slots.filter((s) => s.data).sort((a, b) => b.data!.savedAt - a.data!.savedAt)[0];

  const begin = (slot: number, data: GameData) => {
    if (!engine) return;
    engine.audio.unlock();
    useGame.setState({ screen: "loading", slot });
    // give the loading screen a frame before the burst of world generation
    setTimeout(() => {
      engine.start(data);
      const deadline = Date.now() + 8000;
      const reveal = () => {
        if (engine.streamer.stats.pending > 60 && Date.now() < deadline) return setTimeout(reveal, 150);
        useGame.setState({ screen: "playing", panel: null, dialogue: null });
        void engine.save();
      };
      reveal();
    }, 80);
  };
  const resume = async (slot: number) => {
    const loaded = await loadSlot(slot);
    if (!loaded) return;
    if (loaded.recovered) useGame.getState().toast("Save recovered", "The latest record was damaged; loaded the backup.", "warn");
    begin(slot, loaded.data);
  };
  const exportSave = (data: GameData) => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: "application/json" }));
    a.download = `eternal-frontier-${data.name}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  return (
    <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-gradient-to-b from-[#0b0d1c]/30 via-transparent to-[#0b0d1c]/80 p-4">
      <h1 className="title-font bg-gradient-to-b from-[#fff6d5] via-[#ffd27a] to-[#b9772a] bg-clip-text text-center text-5xl font-black text-transparent drop-shadow-[0_6px_16px_rgba(0,0,0,0.6)] sm:text-7xl">
        ETERNAL FRONTIER
      </h1>
      <p className="title-font mb-8 mt-1 text-center text-sm tracking-[0.35em] text-white drop-shadow-[0_2px_6px_black]">A WORLD THAT WAITS TO BE WALKED</p>

      {view === "main" && (
        <div className="flex w-64 flex-col gap-2.5">
          <button className="btn btn-gold py-2 text-lg" disabled={!latest || !engine} onClick={() => latest && resume(latest.slot)}>Continue</button>
          <button className="btn py-2 text-lg" disabled={!engine} onClick={() => setView("new")}>New Game</button>
          <button className="btn py-2" onClick={() => { refresh(); setView("saves"); }}>Save Management</button>
          <button className="btn py-2" onClick={() => setView("settings")}>Settings</button>
          {latest && <p className="text-center text-xs text-white/80">{latest.data!.name} · Lv {latest.data!.player.level} · slot {latest.slot}</p>}
        </div>
      )}

      {(view === "new" || view === "saves") && (
        <div className="frame w-[560px] max-w-full p-5">
          <h2 className="title-font mb-3 text-xl font-bold text-amber-300">{view === "new" ? "Begin a new journey" : "Save Management"}</h2>
          {view === "new" && (
            <label className="mb-3 block text-sm">
              Adventurer&apos;s name
              <input className="ml-2 rounded border border-amber-300/40 bg-black/40 px-2 py-1" value={name} maxLength={18} onChange={(e) => setName(e.target.value)} />
            </label>
          )}
          {slots.map(({ slot, data }) => (
            <div key={slot} className="chip mb-2 flex items-center gap-2 p-3">
              <div className="flex-1 text-sm">
                <b>Slot {slot}</b>
                <div className="text-xs text-slate-300">{data ? `${data.name} · Lv ${data.player.level} · ${Math.floor(data.playTime / 60)} min · ${new Date(data.savedAt).toLocaleString()}` : "Empty"}</div>
              </div>
              {view === "new" ? (
                <button
                  className="btn btn-gold text-sm"
                  onClick={() => {
                    if (data && confirm !== `new${slot}`) return setConfirm(`new${slot}`);
                    begin(slot, newGame(name.trim() || "Adventurer"));
                  }}
                >
                  {confirm === `new${slot}` ? "Overwrite?" : "Start here"}
                </button>
              ) : (
                <>
                  {data && <button className="btn btn-gold text-xs" onClick={() => resume(slot)}>Load</button>}
                  {data && <button className="btn text-xs" onClick={() => exportSave(data)}>Export</button>}
                  <button className="btn text-xs" onClick={() => { importSlot.current = slot; file.current?.click(); }}>Import</button>
                  {data && (
                    <button className="btn text-xs" onClick={async () => { if (confirm !== `del${slot}`) return setConfirm(`del${slot}`); await deleteSlot(slot); setConfirm(null); refresh(); }}>
                      {confirm === `del${slot}` ? "Sure?" : "Delete"}
                    </button>
                  )}
                </>
              )}
            </div>
          ))}
          <input
            ref={file}
            type="file"
            accept="application/json"
            className="hidden"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (!f) return;
              let data: GameData | null = null;
              try { data = migrate(JSON.parse(await f.text())); } catch { data = null; }
              if (!data) return useGame.getState().toast("Import failed", "That is not a valid save file.", "warn");
              await saveSlot(importSlot.current, data);
              refresh();
            }}
          />
          <button className="btn mt-1" onClick={() => { setView("main"); setConfirm(null); }}>Back</button>
        </div>
      )}

      {view === "settings" && (
        <div className="frame scroll max-h-[70vh] w-[760px] max-w-full p-5">
          <SettingsView />
          <button className="btn mt-3" onClick={() => setView("main")}>Back</button>
        </div>
      )}
    </div>
  );
}
