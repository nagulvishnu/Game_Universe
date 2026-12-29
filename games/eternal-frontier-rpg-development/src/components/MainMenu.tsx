"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { useGame } from "@/game/store";
import { newGame, migrate, type GameData } from "@/game/systems/rules";
import { deleteSlot, listSlots, loadSlot, saveSlot, type SlotInfo } from "@/game/systems/save";
import { SettingsView } from "./Panels";
import { UiIcon } from "./UiIcons";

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
  const back = () => { setView("main"); setConfirm(null); };

  return (
    <div className="ef-menu" data-testid="main-menu">
      <div className="ef-menu-content">
        <header className="ef-brand">
          <div className="ef-brand-mark" aria-hidden="true"><i /><UiIcon name="compass" size={30} /><i /></div>
          <p className="ef-eyebrow">An open-world fantasy adventure</p>
          <h1 className="title-font">ETERNAL FRONTIER</h1>
          <p className="ef-tagline title-font">A WORLD THAT WAITS TO BE WALKED</p>
        </header>

        {view === "main" && <div className="ef-menu-actions">
          <button type="button" className={`ef-menu-button ${latest ? "ef-menu-button--primary" : ""}`} disabled={!latest || !engine} onClick={() => latest && resume(latest.slot)}><UiIcon name="play" size={22} /><span>Continue</span><UiIcon name="chevron" size={18} /></button>
          <button type="button" className={`ef-menu-button ${!latest ? "ef-menu-button--primary" : ""}`} disabled={!engine} onClick={() => setView("new")}><UiIcon name="new" size={22} /><span>New Game</span><UiIcon name="chevron" size={18} /></button>
          <button type="button" className="ef-menu-button" onClick={() => { refresh(); setView("saves"); }}><UiIcon name="save" size={21} /><span>Save Management</span><UiIcon name="chevron" size={18} /></button>
          <button type="button" className="ef-menu-button" onClick={() => setView("settings")}><UiIcon name="settings" size={21} /><span>Settings</span><UiIcon name="chevron" size={18} /></button>
          <div className="ef-menu-save">{latest ? <><span className="ef-menu-save-dot" />{latest.data!.name} <i>·</i> Lv {latest.data!.player.level} <i>·</i> Slot {latest.slot}</> : <><span className="ef-menu-save-dot" />Your next adventure starts here.</>}</div>
        </div>}

        {(view === "new" || view === "saves") && <section className="frame ef-menu-panel" aria-label={view === "new" ? "Begin a new journey" : "Save Management"}>
          <header className="ef-menu-panel-heading"><div><span>YOUR JOURNEY</span><h2 className="title-font">{view === "new" ? "Begin a new journey" : "Save Management"}</h2></div><button type="button" className="ef-back" aria-label="Back" onClick={back}><UiIcon name="back" size={22} /></button></header>
          {view === "new" && <label className="ef-name-label">Adventurer&apos;s name<input value={name} maxLength={18} onChange={(e) => setName(e.target.value)} placeholder="Adventurer" /></label>}
          <div className="ef-save-slots">{slots.map(({ slot, data }) => <div key={slot} className="ef-save-row chip"><div className="ef-save-number">{String(slot).padStart(2, "0")}</div><div className="ef-save-info"><b>Slot {slot}{data ? ` · ${data.name}` : ""}</b><span>{data ? `Lv ${data.player.level} · ${Math.floor(data.playTime / 60)} min · ${new Date(data.savedAt).toLocaleString()}` : "Empty — a new story awaits"}</span></div><div className="ef-save-actions">{view === "new" ? <button type="button" className="btn btn-gold" onClick={() => { if (data && confirm !== `new${slot}`) return setConfirm(`new${slot}`); begin(slot, newGame(name.trim() || "Adventurer")); }}>{confirm === `new${slot}` ? "Overwrite?" : "Start here"}</button> : <>{data && <button type="button" className="btn btn-gold" onClick={() => resume(slot)}>Load</button>}{data && <button type="button" className="btn" onClick={() => exportSave(data)}>Export</button>}<button type="button" className="btn" onClick={() => { importSlot.current = slot; file.current?.click(); }}>Import</button>{data && <button type="button" className="btn" onClick={async () => { if (confirm !== `del${slot}`) return setConfirm(`del${slot}`); await deleteSlot(slot); setConfirm(null); refresh(); }}>{confirm === `del${slot}` ? "Sure?" : "Delete"}</button>}</>}</div></div>)}</div>
          <input ref={file} type="file" accept="application/json" className="hidden" onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ""; if (!f) return; let data: GameData | null = null; try { data = migrate(JSON.parse(await f.text())); } catch { data = null; } if (!data) return useGame.getState().toast("Import failed", "That is not a valid save file.", "warn"); await saveSlot(importSlot.current, data); refresh(); }} />
          <button type="button" className="ef-menu-bottom btn" onClick={back}><UiIcon name="back" size={17} /> Back</button>
        </section>}

        {view === "settings" && <section className="frame ef-menu-panel ef-menu-settings" aria-label="Settings"><header className="ef-menu-panel-heading"><div><span>MAKE IT YOURS</span><h2 className="title-font">Settings</h2></div><button type="button" className="ef-back" aria-label="Back" onClick={back}><UiIcon name="back" size={22} /></button></header><SettingsView /><button type="button" className="ef-menu-bottom btn" onClick={back}><UiIcon name="back" size={17} /> Back</button></section>}

        <footer className="ef-menu-footer"><span>KEYBOARD &amp; MOUSE</span><i /> <span>TOUCH CONTROLS AVAILABLE</span></footer>
      </div>
    </div>
  );
}
