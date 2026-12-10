import { useEffect } from 'react';
import { GameCanvas } from './game/render/GameCanvas';
import { current, useStore } from './game/state/store';
import {
  ArmoryScreen,
  CharacterSelect,
  Lobby,
  Loading,
  MainMenu,
  SettingsScreen,
  StatsScreen,
} from './ui/Screens';
import { EndScreens, Hud, Inventory, PauseMenu, WorldMap } from './ui/Hud';
import { audio } from './game/audio/audio';

function Playing() {
  const overlay = useStore((s) => s.overlay);
  const setOverlay = useStore((s) => s.setOverlay);
  const game = current.game;

  useEffect(() => {
    const kd = (e: KeyboardEvent) => {
      const st = useStore.getState();
      const g = current.game;
      if (!g || st.screen !== 'playing') return;
      if (e.code === 'Tab') {
        e.preventDefault();
        if (e.repeat) return;
        if (st.overlay === 'inventory') {
          setOverlay('none');
          current.input?.lock();
        } else if (st.overlay === 'none') {
          setOverlay('inventory');
        }
      } else if (e.code === 'KeyM') {
        if (e.repeat) return;
        if (st.overlay === 'map') {
          setOverlay('none');
          current.input?.lock();
        } else if (st.overlay === 'none') {
          setOverlay('map');
        }
      } else if (e.code === 'Escape') {
        if (st.overlay === 'inventory' || st.overlay === 'map' || st.overlay === 'pause') {
          setOverlay('none');
          current.input?.lock();
        } else if (st.overlay === 'none' && !g.ended && g.player.alive) {
          setOverlay('pause');
        }
      }
    };
    window.addEventListener('keydown', kd);
    return () => window.removeEventListener('keydown', kd);
  }, [setOverlay]);

  useEffect(() => {
    audio.setVolumes(useStore.getState().settings.music, useStore.getState().settings.sfx);
  }, []);

  if (!game) return null;
  const hud = useStore.getState().hud;

  return (
    <div className="absolute inset-0">
      <GameCanvas game={game} />
      <Hud />
      <EndScreens />
      {overlay === 'inventory' && <Inventory />}
      {overlay === 'map' && <WorldMap />}
      {overlay === 'pause' && <PauseMenu />}
      {!hud && <div className="absolute inset-0 pointer-events-none" />}
      {overlay === 'none' && (
        <div className="pointer-events-none absolute inset-x-0 bottom-2 flex justify-center">
          <div className="rounded-full border border-white/10 bg-black/45 px-3.5 py-0.5 text-[10px] tracking-[0.22em] uppercase text-sky-100/55 backdrop-blur-sm">
            Click viewport to lock aim · TAB Loadout · M Map · ESC Pause
          </div>
        </div>
      )}
    </div>
  );
}

export default function App() {
  const screen = useStore((s) => s.screen);
  const epoch = useStore((s) => s.epoch);
  return (
    <div className="fixed inset-0 overflow-hidden bg-[#05060f]">
      {screen === 'menu' && <MainMenu />}
      {screen === 'select' && <CharacterSelect />}
      {screen === 'armory' && <ArmoryScreen />}
      {screen === 'lobby' && <Lobby />}
      {screen === 'settings' && <SettingsScreen />}
      {screen === 'stats' && <StatsScreen />}
      {screen === 'loading' && <Loading />}
      {screen === 'playing' && <Playing key={epoch} />}
    </div>
  );
}
