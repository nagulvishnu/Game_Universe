import GameCanvas from './components/GameCanvas';
import HUD from './components/HUD';
import Menus from './components/Menus';
import { useApp } from './store';

export default function App() {
  const screen = useApp((s) => s.screen);
  return (
    <main className="fixed inset-0 overflow-hidden bg-[#0a0520] font-body">
      <GameCanvas />
      {(screen === 'playing' || screen === 'paused') && <HUD />}
      <Menus />
    </main>
  );
}
