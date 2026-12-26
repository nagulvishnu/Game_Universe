"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { newSave } from "@/game/core/progression";
import { listSaves, loadSettings, storeSettings, SLOTS, deleteSave, type SlotInfo } from "@/game/core/save";
import { AudioEngine } from "@/game/engine/audio";
import { Game } from "@/game/engine/game";
import { MenuScene } from "@/game/engine/menuScene";
import type { Appearance, SaveData, Settings } from "@/game/types";
import Hud from "./Hud";
import Menus from "./Menus";
import { AppearanceEditor, SaveSlotList, SettingsForm } from "./shared";

type Screen = "title" | "new" | "load" | "settings" | "credits" | "playing";

interface Records {
  [k: string]: { player: string; value: number }[];
}

export default function GameApp() {
  const [screen, setScreen] = useState<Screen>("title");
  const [settings, setSettings] = useState<Settings>(() => loadSettings());
  const [saves, setSaves] = useState<(SlotInfo | null)[]>([]);
  const [game, setGame] = useState<Game | null>(null);
  const [pending, setPending] = useState<SaveData | null>(null);
  const [name, setName] = useState("Vale");
  const [look, setLook] = useState<Appearance>(() => newSave().appearance);
  const [error, setError] = useState("");
  const [records, setRecords] = useState<Records | null>(null);
  const [recordsError, setRecordsError] = useState(false);
  const menuHost = useRef<HTMLDivElement>(null);
  const gameHost = useRef<HTMLDivElement>(null);
  const menu = useRef<MenuScene | null>(null);
  const audio = useRef<AudioEngine | null>(null);
  const settingsRef = useRef(settings);

  const getAudio = useCallback(() => (audio.current ??= new AudioEngine(settingsRef.current)), []);
  const refreshSaves = useCallback(() => {
    listSaves().then(setSaves).catch(() => setSaves([]));
  }, []);

  useEffect(() => {
    refreshSaves();
    const wake = () => getAudio().start();
    window.addEventListener("pointerdown", wake);
    window.addEventListener("keydown", wake);
    return () => {
      window.removeEventListener("pointerdown", wake);
      window.removeEventListener("keydown", wake);
      audio.current?.dispose();
      audio.current = null;
    };
  }, [getAudio, refreshSaves]);

  const inMenu = screen !== "playing";
  useEffect(() => {
    if (!inMenu || !menuHost.current) return;
    try {
      menu.current = new MenuScene(menuHost.current, newSave().appearance);
    } catch {
      setError("WebGL could not start. Enable hardware acceleration or try another browser.");
    }
    return () => {
      menu.current?.dispose();
      menu.current = null;
    };
  }, [inMenu]);

  useEffect(() => {
    if (!menu.current) return;
    menu.current.creator = screen === "new";
    if (screen === "new") menu.current.setAppearance(look);
  }, [screen, look]);

  // create the game once its container exists
  useEffect(() => {
    if (screen !== "playing" || !pending || !gameHost.current) return;
    let g: Game;
    try {
      g = new Game(gameHost.current, pending, settingsRef.current, getAudio());
    } catch (e) {
      console.error(e);
      setError("The game could not start. WebGL 2 is required.");
      setScreen("title");
      return;
    }
    g.onRecord = (category, value) => {
      fetch("/api/records", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ player: g.data.name, category, value }) }).catch(() => {});
    };
    g.start();
    setGame(g);
    const unload = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", unload);
    if (process.env.NODE_ENV !== "production" || new URLSearchParams(location.search).has("debug")) (window as unknown as { nr?: Game }).nr = g;
    return () => {
      window.removeEventListener("beforeunload", unload);
      g.dispose();
      setGame(null);
    };
  }, [screen, pending, getAudio]);

  const updateSettings = (s: Settings) => {
    settingsRef.current = s;
    setSettings(s);
    storeSettings(s);
    game?.applySettings(s);
    audio.current?.apply(s);
  };

  const launch = (data: SaveData) => {
    getAudio().start();
    getAudio().sfx("teleport");
    const touch = window.matchMedia("(pointer: coarse)").matches;
    if (touch && !settingsRef.current.touch) updateSettings({ ...settingsRef.current, touch: true, quality: "low" });
    setPending(data);
    setScreen("playing");
  };

  const quit = () => {
    setPending(null);
    setScreen("title");
    getAudio().setMood("menu");
    getAudio().intensity = 0.1;
    setTimeout(refreshSaves, 300);
  };

  const openCredits = () => {
    setScreen("credits");
    setRecordsError(false);
    fetch("/api/records")
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error("unavailable"))))
      .then(setRecords)
      .catch(() => setRecordsError(true));
  };

  const latest = saves.filter((s): s is SlotInfo => !!s).sort((a, b) => b.savedAt - a.savedAt)[0];

  if (screen === "playing")
    return (
      <div className="nr-root relative h-full w-full overflow-hidden">
        <div ref={gameHost} className="absolute inset-0 touch-none" />
        {game && (
          <>
            <Hud game={game} />
            <Menus game={game} settings={settings} onSettings={updateSettings} onQuit={quit} onLoad={(d) => {
              quit();
              setTimeout(() => launch(d), 50);
            }} />
          </>
        )}
      </div>
    );

  return (
    <div className="nr-root relative h-full w-full overflow-hidden">
      <div ref={menuHost} className="absolute inset-0" />
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#07040f]/10 via-transparent to-[#07040f]/85" />
      <div className="absolute inset-y-0 right-0 flex w-full flex-col items-end justify-center gap-4 p-5 sm:p-12">
        <motion.header initial={{ opacity: 0, x: 40 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.8 }} className={`text-right ${screen !== "title" ? "hidden sm:block" : ""}`}>
          <p className="text-xs tracking-[0.55em] text-cyan-200">ELYSIUM-09 · AFTER THE SILENCE</p>
          <h1 className="nr-title text-5xl leading-none sm:text-7xl">NEON<br />REQUIEM</h1>
        </motion.header>
        {error && <p role="alert" className="max-w-sm bg-red-900/80 p-3 text-sm">{error}</p>}
        <AnimatePresence mode="wait">
          <motion.div key={screen} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} transition={{ duration: 0.18 }} className="flex max-h-[72vh] flex-col items-end">
            {screen === "title" && (
              <nav className="flex flex-col gap-2">
                <button className="nr-btn nr-menu-btn" onClick={() => setScreen("new")}>New Game</button>
                <button className="nr-btn nr-menu-btn" disabled={!latest} onClick={() => latest && launch(latest.data)}>
                  Continue {latest && <span className="ml-1 text-xs opacity-70">Lv {latest.data.level}</span>}
                </button>
                <button className="nr-btn nr-menu-btn" onClick={() => { refreshSaves(); setScreen("load"); }}>Load Game</button>
                <button className="nr-btn nr-menu-btn" onClick={() => setScreen("settings")}>Settings</button>
                <button className="nr-btn nr-menu-btn" onClick={openCredits}>Credits &amp; Records</button>
              </nav>
            )}
            {screen === "new" && (
              <div className="nr-panel nr-scroll w-[min(26rem,92vw)] p-5">
                <h2 className="mb-3 text-lg font-bold tracking-widest">CREATE YOUR WARDEN</h2>
                <label className="mb-3 block text-xs uppercase opacity-70">
                  Name
                  <input value={name} maxLength={16} onChange={(e) => setName(e.target.value)} className="mt-1 w-full border border-cyan-300/40 bg-black/40 px-2 py-1 text-base normal-case" />
                </label>
                <AppearanceEditor value={look} onChange={setLook} />
                <label className="mt-3 block text-xs uppercase opacity-70">
                  Difficulty
                  <select value={settings.difficulty} onChange={(e) => updateSettings({ ...settings, difficulty: e.target.value as Settings["difficulty"] })} className="mt-1 w-full bg-[#140c2c] p-1 text-sm">
                    <option value="story">Story</option>
                    <option value="normal">Normal</option>
                    <option value="hard">Hard</option>
                  </select>
                </label>
                <div className="mt-2 flex justify-between text-xs opacity-70">
                  <button className="nr-btn" onClick={() => menu.current && (menu.current.spin += 0.8)}>Rotate</button>
                </div>
                <div className="mt-4 flex justify-between">
                  <button className="nr-btn" onClick={() => setScreen("title")}>Back</button>
                  <button className="nr-btn active" onClick={() => launch(newSave(name.trim() || "Vale", look))}>Awaken ▶</button>
                </div>
              </div>
            )}
            {screen === "load" && (
              <div className="nr-panel nr-scroll w-[min(28rem,92vw)] p-5">
                <h2 className="mb-3 text-lg font-bold tracking-widest">LOAD GAME</h2>
                <SaveSlotList slots={SLOTS} saves={saves} actions={(info, slot) => info && (
                  <>
                    <button className="nr-btn" onClick={() => launch(info.data)}>Load</button>
                    <button className="nr-btn" onClick={() => window.confirm("Delete this save?") && deleteSave(slot).then(refreshSaves)}>Delete</button>
                  </>
                )} />
                <button className="nr-btn mt-4" onClick={() => setScreen("title")}>Back</button>
              </div>
            )}
            {screen === "settings" && (
              <div className="nr-panel nr-scroll w-[min(34rem,94vw)] p-5">
                <h2 className="mb-3 text-lg font-bold tracking-widest">SETTINGS</h2>
                <SettingsForm settings={settings} onChange={updateSettings} />
                <button className="nr-btn mt-4" onClick={() => setScreen("title")}>Back</button>
              </div>
            )}
            {screen === "credits" && (
              <div className="nr-panel nr-scroll w-[min(30rem,92vw)] p-5 text-sm">
                <h2 className="mb-2 text-lg font-bold tracking-widest">CREDITS</h2>
                <p className="opacity-80">NEON REQUIEM is an original work. Every character, model, texture, effect, sound and piece of music is generated by this game&apos;s own code. Built with Next.js, React, Three.js and Tailwind CSS. Voices use your browser&apos;s speech synthesis.</p>
                <h3 className="mt-4 font-bold tracking-widest text-cyan-200">HALL OF RECORDS</h3>
                {recordsError && <p className="opacity-70">Records are unavailable right now.</p>}
                {!records && !recordsError && <p className="opacity-70">Loading…</p>}
                {records && ([["trial:rooftop", "Rooftop Rush"], ["trial:sky", "Skyward Trial"], ["completion", "Fastest story completion"]] as const).map(([k, label]) => (
                  <div key={k} className="mt-2">
                    <div className="text-xs uppercase opacity-60">{label}</div>
                    {records[k]?.length ? records[k].map((r, i) => (
                      <div key={i} className="flex justify-between"><span>{i + 1}. {r.player}</span><span>{k === "completion" ? `${Math.floor(r.value / 60)} min` : `${r.value.toFixed(2)}s`}</span></div>
                    )) : <div className="opacity-50">No records yet.</div>}
                  </div>
                ))}
                <button className="nr-btn mt-4" onClick={() => setScreen("title")}>Back</button>
              </div>
            )}
          </motion.div>
        </AnimatePresence>
      </div>
      <p className="nr-shadow absolute bottom-3 left-4 text-xs opacity-60">Best with keyboard &amp; mouse or a controller · Headphones recommended</p>
    </div>
  );
}
