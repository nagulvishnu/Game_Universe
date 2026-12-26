import { useEffect } from "react";
import { initSave, useStore } from "./game/store";
import { MainMenu, PvESelect, PvPSetup } from "./components/Menu";
import { Codex } from "./components/Codex";
import { LoadoutScreen, ProfileScreen } from "./components/Profile";
import { SettingsScreen } from "./components/Settings";
import { GameView } from "./components/GameScene";
import { NoticeCenter } from "./components/Overlays";
import { audio } from "./game/audio";

export default function App() {
  const loaded = useStore((s) => s.loaded);
  const screen = useStore((s) => s.screen);
  const volume = useStore((s) => s.profile.settings.volume);
  const ambient = useStore((s) => s.profile.settings.ambient);
  useEffect(() => { initSave(); }, []);
  useEffect(() => { audio.applyVolume(); }, [volume, ambient]);
  if (!loaded) {
    return <div className="flex h-screen w-screen items-center justify-center bg-[#0a0620] text-2xl tracking-[0.4em] text-amber-200" style={{ fontFamily: "Cinzel, Georgia, serif" }}>ELEMENTAL CHAOS…</div>;
  }
  return (
    <>
      {screen === "menu" && <MainMenu />}
      {screen === "pve" && <PvESelect />}
      {screen === "pvp" && <PvPSetup />}
      {screen === "codex" && <Codex />}
      {screen === "profile" && <ProfileScreen />}
      {screen === "loadout" && <LoadoutScreen />}
      {screen === "settings" && <SettingsScreen />}
      {screen === "game" && <GameView />}
      <NoticeCenter />
    </>
  );
}
