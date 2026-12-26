"use client";
import { useEffect } from "react";
import { audio } from "@/game/audio";
import { useGame } from "@/game/store";
import { CodexScreen } from "./Codex";
import { DiscoveryOverlay, GameView, Toasts } from "./Hud";
import { MatchmakingScreen, PveScreen, PvpScreen } from "./Modes";
import { CharacterScreen, LoadoutScreen, MenuScreen, ProfileScreen, ProgressionScreen, ReportScreen, ResultsScreen, RewardsScreen, SettingsScreen, ShopScreen } from "./Screens";

export default function App() {
  const init = useGame((s) => s.init);
  const loaded = useGame((s) => s.loaded);
  const screen = useGame((s) => s.screen);
  const settings = useGame((s) => s.save.settings);
  useEffect(() => { void init(); }, [init]);
  useEffect(() => { audio.setVolumes({ master: settings.master, music: settings.music, sfx: settings.sfx }); }, [settings.master, settings.music, settings.sfx]);
  useEffect(() => {
    const unlock = () => { audio.resume(); };
    window.addEventListener("pointerdown", unlock, { once: true });
    return () => window.removeEventListener("pointerdown", unlock);
  }, []);
  // ambient menu music
  useEffect(() => {
    if (!loaded) return;
    if (screen === "playing") return;
    audio.startMusic(58); audio.setIntensity(0.05);
  }, [screen === "playing", loaded]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!loaded) return <div className="grid h-full place-items-center text-xl text-white/70">Loading save data…</div>;
  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#0a0716]" style={{ background: screen === "playing" ? "#000" : "radial-gradient(ellipse at top, #1c1040, #07040f)" }}>
      {screen === "menu" && <MenuScreen />}
      {screen === "pve" && <PveScreen />}
      {screen === "pvp" && <PvpScreen />}
      {screen === "matchmaking" && <MatchmakingScreen />}
      {screen === "codex" && <CodexScreen />}
      {screen === "loadout" && <LoadoutScreen />}
      {screen === "progression" && <ProgressionScreen />}
      {screen === "character" && <CharacterScreen />}
      {screen === "shop" && <ShopScreen />}
      {screen === "profile" && <ProfileScreen />}
      {screen === "settings" && <SettingsScreen />}
      {screen === "results" && <ResultsScreen />}
      {screen === "rewards" && <RewardsScreen />}
      {screen === "report" && <ReportScreen />}
      {screen === "lobby" && <PvpScreen />}
      {screen === "playing" && <GameView />}
      <DiscoveryOverlay />
      <Toasts />
    </div>
  );
}
