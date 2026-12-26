import { useCallback, useEffect, useState } from 'react';
import { audio } from './game/audio';
import type { Session, SessionConfig } from './game/engine/session';
import { input } from './game/input';
import { GameView } from './game/render/GameView';
import { useStore } from './game/store';
import { Codex } from './ui/Codex';
import { Hud } from './ui/Hud';
import { MainMenu, PvEMenu, PvPMenu, type ScreenId } from './ui/Menus';
import { LoadoutScreen, ProfileScreen, SettingsScreen } from './ui/Profile';

export default function App() {
  const ready = useStore((s) => s.ready);
  const load = useStore((s) => s.load);
  const toasts = useStore((s) => s.toasts);
  const quality = useStore((s) => s.settings.quality);
  const [screen, setScreen] = useState<ScreenId>('menu');
  const [config, setConfig] = useState<SessionConfig | null>(null);
  const [run, setRun] = useState(0);
  const [session, setSession] = useState<Session | null>(null);

  useEffect(() => {
    input.attach();
    void load();
    const unlock = () => audio.unlock();
    window.addEventListener('pointerdown', unlock);
    window.addEventListener('keydown', unlock);
    return () => { window.removeEventListener('pointerdown', unlock); window.removeEventListener('keydown', unlock); };
  }, [load]);

  const start = useCallback((c: SessionConfig) => {
    audio.unlock();
    input.clear();
    setSession(null);
    setConfig(c);
    setRun((r) => r + 1);
    setScreen('game');
  }, []);
  const exit = useCallback(() => { setSession(null); setConfig(null); setScreen('menu'); }, []);
  const back = () => setScreen('menu');

  if (!ready) return <div className="flex h-screen items-center justify-center bg-[#07040f] font-display text-violet-200">Gathering the elements…</div>;

  const playing = screen === 'game' && config;
  return (
    <main className="fixed inset-0 overflow-hidden bg-[#07040f] text-violet-50" onContextMenu={(e) => e.preventDefault()}>
      {playing ? <GameView key={`${run}-${quality}`} config={config} onSession={setSession} /> : <GameView key={`demo-${quality}`} config={null} />}
      {playing && <Hud key={run} session={session} onExit={exit} onRematch={() => start({ ...config })} />}
      {screen === 'menu' && <MainMenu go={setScreen} />}
      {screen === 'pve' && <PvEMenu back={back} start={start} />}
      {screen === 'pvp' && <PvPMenu back={back} start={start} />}
      {screen === 'codex' && <Codex back={back} />}
      {screen === 'profile' && <ProfileScreen back={back} />}
      {screen === 'loadout' && <LoadoutScreen back={back} />}
      {screen === 'settings' && <SettingsScreen back={back} />}
      <div className="pointer-events-none absolute top-24 right-3 z-30 flex w-72 flex-col gap-2">
        {toasts.map((t) => (
          <div key={t.id} className="toast flex gap-3 rounded-lg border border-amber-300/40 bg-[#140c2a]/95 p-3 shadow-xl">
            <span className="text-2xl">{t.icon}</span>
            <div><div className="font-display text-sm font-bold text-amber-200">{t.title}</div><div className="text-xs">{t.body}</div></div>
          </div>
        ))}
      </div>
    </main>
  );
}
