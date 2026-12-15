import { useEffect } from 'react';
import { useGame } from './game/store';
import GameCanvas from './game/GameCanvas';
import HUD from './ui/HUD';
import TouchControls from './ui/TouchControls';
import { MainMenu, PauseMenu, SettingsPanel, Help } from './ui/Menus';
import { TeamPanel, Dex, MapPanel, Journal, Inventory, Shop, Tutor, Powers } from './ui/Panels';
import { Credits, ProjectX } from './ui/Ending';

function PanelHost() {
  const panel = useGame((s) => s.panel); const set = useGame((s) => s.setPanel);
  switch (panel) {
    case 'pause': return <PauseMenu />;
    case 'settings': return <SettingsPanel onClose={() => set('pause')} />;
    case 'help': return <Help onClose={() => set('pause')} />;
    case 'team': case 'sanct': return <TeamPanel />;
    case 'dex': return <Dex />;
    case 'map': return <MapPanel />;
    case 'journal': return <Journal />;
    case 'inv': return <Inventory />;
    case 'shop': return <Shop />;
    case 'tutor': return <Tutor />;
    case 'powers': return <Powers />;
    default: return null;
  }
}

export default function App() {
  const screen = useGame((s) => s.screen);
  useEffect(() => { useGame.getState().init(); }, []);
  return (
    <div className="fixed inset-0 bg-black overflow-hidden" style={{ fontFamily: 'ui-rounded, "Trebuchet MS", system-ui, sans-serif' }}>
      {screen === 'menu' && <MainMenu />}
      {screen === 'play' && (<><GameCanvas /><HUD /><TouchControls /><PanelHost /></>)}
      {screen === 'ending' && <Credits />}
      {screen === 'projectx' && <ProjectX />}
    </div>
  );
}
