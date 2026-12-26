import { AnimatePresence } from "framer-motion";
import { useEffect } from "react";
import { setVolumes } from "./game/audio";
import { bindInput } from "./game/input";
import GameScene from "./scene/GameScene";
import { useProfile } from "./store/profile";
import { useUI } from "./store/ui";
import Garage from "./ui/Garage";
import Hud, { Toasts } from "./ui/Hud";
import { GameOver, MainMenu, PauseMenu } from "./ui/Menus";
import { Achievements, Missions, SettingsPage, Stats, Upgrades } from "./ui/Panels";

export default function App() {
  const screen = useUI((s) => s.screen);
  const music = useProfile((s) => s.settings.music);
  const fx = useProfile((s) => s.settings.sfx);

  useEffect(() => bindInput(), []);
  useEffect(() => setVolumes(music, fx), [music, fx]);
  useEffect(() => useProfile.getState().ensureDaily(), []);

  return (
    <main className="fixed inset-0 overflow-hidden bg-[#050316] text-white">
      <div className="absolute inset-0">
        <GameScene />
      </div>
      {(screen === "playing" || screen === "paused") && <Hud />}
      <AnimatePresence>
        {screen === "menu" && <MainMenu key="menu" />}
        {screen === "paused" && <PauseMenu key="pause" />}
        {screen === "gameover" && <GameOver key="over" />}
        {screen === "garage" && <Garage key="garage" />}
        {screen === "upgrades" && <Upgrades key="upgrades" />}
        {screen === "missions" && <Missions key="missions" />}
        {screen === "achievements" && <Achievements key="ach" />}
        {screen === "stats" && <Stats key="stats" />}
        {screen === "settings" && <SettingsPage key="settings" />}
      </AnimatePresence>
      <Toasts />
    </main>
  );
}
