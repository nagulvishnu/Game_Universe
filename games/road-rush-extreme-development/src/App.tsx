import { useEffect } from "react";
import { audio } from "./game/audio";
import { useStore } from "./game/store";
import Showroom from "./three/Showroom";
import GameScreen from "./ui/GameScreen";
import { CustomScreen, GarageScreen, UpgradeScreen } from "./ui/Garage";
import { GoalsScreen, MainMenu, ModesScreen, SettingsScreen, StatsScreen } from "./ui/Menus";

export default function App() {
  const screen = useStore((s) => s.screen);
  const music = useStore((s) => s.settings.music);
  const sfx = useStore((s) => s.settings.sfx);

  useEffect(() => {
    audio.setVolumes(music, sfx);
  }, [music, sfx]);

  // browsers only allow audio after a user gesture
  useEffect(() => {
    const unlock = () => audio.unlock();
    window.addEventListener("pointerdown", unlock);
    window.addEventListener("keydown", unlock);
    return () => {
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
    };
  }, []);

  return (
    <main className="fixed inset-0 overflow-hidden bg-[#07090f] font-sans">
      {screen === "game" ? (
        <GameScreen />
      ) : (
        <>
          <Showroom centered={false} />
          {screen === "menu" && <MainMenu />}
          {screen === "modes" && <ModesScreen />}
          {screen === "garage" && <GarageScreen />}
          {screen === "upgrades" && <UpgradeScreen />}
          {screen === "custom" && <CustomScreen />}
          {screen === "missions" && <GoalsScreen key="m" kind="missions" />}
          {screen === "achievements" && <GoalsScreen key="a" kind="achievements" />}
          {screen === "stats" && <StatsScreen />}
          {screen === "settings" && <SettingsScreen />}
        </>
      )}
    </main>
  );
}
