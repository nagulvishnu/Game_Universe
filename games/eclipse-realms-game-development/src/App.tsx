import { useCallback, useEffect, useRef, useState } from 'react';
import GameCanvas from './ui/GameCanvas';
import MainMenu from './ui/MainMenu';
import HUD from './ui/HUD';
import MapPanel from './ui/MapPanel';
import SettingsPanel from './ui/Settings';
import { Window, Inventory, Skills, Journal, Bestiary, Crafting, Shop, Storage, Board, BossRecords, Fishing, Ending } from './ui/Panels';
import { Toasts, BannerFlash, Dialogue } from './ui/Overlay';
import { useUI, type Panel } from './state/store';
import type { Engine } from './game/engine';
import { loadSettings, storeSettings, latestSave, loadProfile, saveProfile, type Settings } from './game/core/save';
import { newProfile, modeProfile } from './game/systems/progression';
import type { ModeOptions } from './game/systems/modes';
import type { ModeId, Profile } from './game/types';

interface Request { mode: ModeId; options: ModeOptions; profile: Profile; bank: Profile | null }

export default function App() {
  const screen = useUI((s) => s.screen);
  const panel = useUI((s) => s.panel);
  const result = useUI((s) => s.result);
  useUI((s) => s.version);
  const [settings, setSettings] = useState<Settings>(loadSettings);
  const [save, setSave] = useState<{ profile: Profile; ts: number; recovered: boolean } | null>(null);
  const [menuSettings, setMenuSettings] = useState(false);
  const [overlay, setOverlay] = useState<HTMLDivElement | null>(null);
  const [engine, setEngine] = useState<Engine | null>(null);
  const [mounted, setMounted] = useState(false);
  const request = useRef<Request | null>(null);
  const [ticket, setTicket] = useState(0);

  const refreshSave = useCallback(() => { void latestSave().then(setSave); }, []);
  useEffect(() => { refreshSave(); }, [refreshSave]);

  const launch = useCallback((r: Request) => {
    request.current = r;
    useUI.setState({ screen: 'loading', panel: null, mode: r.mode });
    setMounted(true);
    setTicket((t) => t + 1);
  }, []);

  const startMode = useCallback(async (mode: ModeId, options: ModeOptions) => {
    const s = await latestSave();
    const story = s?.profile ?? null;
    let profile: Profile;
    if (mode === 'free') profile = modeProfile(story, Math.max(14, story?.level ?? 0));
    else {
      const level: Record<string, number> = { verdant: 8, tidemark: 12, ashen: 16, shadow: 21, celestial: 25, frost: 29, abyss: 32 };
      const byHunt: Record<string, number> = { moonhorn: 12, colossus: 14, behemoth: 19, roc: 26, wyrm: 30 };
      const want = mode === 'bossrush' ? 24 : mode === 'hunts' ? byHunt[options.hunt!] : options.region ? level[options.region] : 14;
      profile = modeProfile(story, Math.max(want, story?.level ?? 0));
    }
    launch({ mode, options, profile, bank: story });
  }, [launch]);

  const startStory = useCallback((profile: Profile) => launch({ mode: 'story', options: {}, profile, bank: null }), [launch]);
  const newGame = () => {
    const p = newProfile();
    void saveProfile('auto', p).then(() => startStory(p));
  };
  const continueGame = async () => {
    const s = await latestSave();
    if (s) startStory(s.profile);
  };

  // start the requested session once the engine exists
  useEffect(() => {
    const r = request.current;
    if (!engine || !r) return;
    const t = setTimeout(() => {
      request.current = null;
      engine.audio.start();
      engine.audio.applyVolumes();
      useUI.setState({ screen: 'game' });
      engine.start(r.mode, r.profile, r.bank, r.options);
      if (save?.recovered && r.mode === 'story') useUI.getState().toast('Your latest save was damaged; a backup was restored.', 'bad');
      (window as unknown as { __eclipse: unknown }).__eclipse = { engine, ui: useUI };
    }, 60);
    return () => clearTimeout(t);
  }, [engine, ticket]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!engine) return;
    engine.onSwitchMode = (m, o) => void startMode(m, o);
  }, [engine, startMode]);

  const updateSettings = useCallback((s: Settings) => {
    setSettings(s);
    storeSettings(s);
    engine?.applySettings(s);
  }, [engine]);

  const close = useCallback(() => useUI.setState({ panel: null }), []);
  const toMenu = useCallback(async () => {
    if (engine) {
      await engine.autosave();
      engine.quit();
    }
    useUI.setState({ screen: 'menu', panel: null, hud: null, result: null, dialogue: null });
    refreshSave();
  }, [engine, refreshSave]);

  // global UI keys
  useEffect(() => {
    if (!engine) return;
    let lockPausedAt = 0;
    engine.input.onUiKey = (code) => {
      const ui = useUI.getState();
      if (ui.screen !== 'game') return;
      const b = engine.settings.bindings;
      if (ui.dialogue) {
        if (code === 'Space' || code === 'Enter' || code === b.interact) engine.advanceDialogue();
        else if (/^Digit[1-3]$/.test(code)) engine.advanceDialogue(Number(code.slice(5)) - 1);
        return;
      }
      if (ui.panel === 'victory' || ui.panel === 'defeat' || ui.panel === 'ending') return;
      const toggle: Record<string, Panel> = { [b.map]: 'map', [b.inventory]: 'inventory', [b.journal]: 'journal', [b.skills]: 'skills', [b.bestiary]: 'bestiary' };
      if (code === 'Escape' && performance.now() - lockPausedAt < 250) return;
      if (code === 'Escape' || code === 'KeyP') {
        useUI.setState({ panel: ui.panel ? null : 'pause' });
        if (!ui.panel) engine.input.releaseLock();
      } else if (code in toggle) {
        useUI.setState({ panel: ui.panel === toggle[code] ? null : toggle[code] });
        engine.input.releaseLock();
      }
    };
    // Browsers swallow Esc while the pointer is locked, so losing the lock also pauses.
    let wasLocked = false;
    const onLock = () => {
      const locked = !!document.pointerLockElement;
      const ui = useUI.getState();
      if (wasLocked && !locked && ui.screen === 'game' && !ui.panel && !ui.dialogue) { lockPausedAt = performance.now(); useUI.setState({ panel: 'pause' }); }
      wasLocked = locked;
    };
    const guard = (e: BeforeUnloadEvent) => { if (useUI.getState().screen === 'game') { void engine.autosave(); e.preventDefault(); } };
    document.addEventListener('pointerlockchange', onLock);
    window.addEventListener('beforeunload', guard);
    return () => { document.removeEventListener('pointerlockchange', onLock); window.removeEventListener('beforeunload', guard); };
  }, [engine]);

  const mode = engine?.mode;
  const pauseBtn = (label: string, fn: () => void, disabled = false) => <button className="btn py-2" onClick={fn} disabled={disabled}>{label}</button>;
  const open = (p: Panel) => () => useUI.setState({ panel: p });

  return (
    <div className="relative h-full w-full overflow-hidden">
      {mounted && overlay && (
        <div className="absolute inset-0">
          <GameCanvas overlay={overlay} settings={settings} idle={screen === 'menu'} onReady={setEngine} />
        </div>
      )}
      <div ref={setOverlay} className="pointer-events-none absolute inset-0 overflow-hidden" />

      {screen === 'menu' && <MainMenu hasSave={!!save} saveInfo={save ? `Level ${save.profile.level} · ${new Date(save.ts).toLocaleString()}` : ''} onNew={newGame} onContinue={() => void continueGame()} onMode={(m, o) => void startMode(m, o)} onSettings={() => setMenuSettings(true)} />}
      {screen === 'menu' && menuSettings && <SettingsPanel settings={settings} onChange={updateSettings} done={() => setMenuSettings(false)} />}

      {screen === 'loading' && (
        <div className="absolute inset-0 z-40 flex flex-col items-center justify-center gap-3 bg-[#07060f]">
          <div className="h-12 w-12 animate-spin rounded-full border-4 border-amber-300 border-t-transparent" />
          <div className="title-font text-amber-200">Weaving the realms…</div>
        </div>
      )}

      {screen === 'game' && engine?.profile && (
        <>
          <HUD engine={engine} />
          <BannerFlash />
          <Dialogue engine={engine} />
          <Toasts />
          {panel === 'pause' && (
            <Window title="Paused" onClose={close}>
              <div className="grid grid-cols-2 gap-2">
                {pauseBtn('Resume', close)}
                {pauseBtn('World Map (M)', open('map'))}
                {pauseBtn('Inventory & Equipment (I)', open('inventory'))}
                {pauseBtn('Skill Garden (K)', open('skills'))}
                {pauseBtn('Quest Journal (J)', open('journal'))}
                {pauseBtn('Bestiary (B)', open('bestiary'))}
                {pauseBtn('Boss Records', open('records'))}
                {pauseBtn('Settings', open('settings'))}
                {pauseBtn('Save game', () => void engine.autosave('manual').then(() => useUI.getState().toast('Game saved.', 'good')), mode !== 'story')}
                {pauseBtn('Load manual save', () => void loadProfile('manual').then((s) => (s ? startStory(s.profile) : useUI.getState().toast('No manual save yet.', 'bad'))), mode !== 'story')}
                {pauseBtn('Return to checkpoint', () => engine.respawn(), mode !== 'story' && mode !== 'free')}
                {pauseBtn('Quit to main menu', () => void toMenu())}
              </div>
            </Window>
          )}
          {panel === 'map' && <Window title="World Map · Seven Realms" onClose={close} wide><MapPanel engine={engine} /></Window>}
          {panel === 'inventory' && <Inventory engine={engine} done={close} />}
          {panel === 'skills' && <Skills engine={engine} done={close} />}
          {panel === 'journal' && <Journal engine={engine} done={close} />}
          {panel === 'bestiary' && <Bestiary engine={engine} done={close} />}
          {panel === 'crafting' && <Crafting engine={engine} done={close} />}
          {panel === 'shop' && <Shop engine={engine} done={close} />}
          {panel === 'storage' && <Storage engine={engine} done={close} />}
          {panel === 'board' && <Board engine={engine} done={close} />}
          {panel === 'records' && <BossRecords engine={engine} done={close} />}
          {panel === 'fishing' && <Fishing engine={engine} done={close} />}
          {panel === 'settings' && <SettingsPanel settings={settings} onChange={updateSettings} done={close} />}
          {panel === 'ending' && <Ending engine={engine} />}
          {panel === 'victory' && (
            <Window title={`🏆 ${result?.title ?? 'Victory'}`}>
              {result?.lines.map((l) => <p key={l} className="mb-1">{l}</p>)}
              <div className="mt-4 flex gap-2">
                {mode === 'story' && <button className="btn btn-gold" onClick={close}>Keep exploring</button>}
                {mode !== 'story' && <button className="btn btn-gold" onClick={() => void startMode(engine.mode, engine.options)}>Play again</button>}
                {mode !== 'story' && save && <button className="btn" onClick={() => void continueGame()}>Return to story</button>}
                <button className="btn" onClick={() => void toMenu()}>Main menu</button>
              </div>
            </Window>
          )}
          {panel === 'defeat' && (
            <Window title={`💀 ${result?.title ?? 'Defeat'}`}>
              {result?.lines.map((l) => <p key={l} className="mb-1">{l}</p>)}
              <div className="mt-4 flex gap-2">
                {(mode === 'story' || mode === 'free') && <button className="btn btn-gold" onClick={() => engine.respawn()}>Respawn at checkpoint</button>}
                {mode !== 'story' && mode !== 'free' && <button className="btn btn-gold" onClick={() => void startMode(engine.mode, engine.options)}>Try again</button>}
                <button className="btn" onClick={() => void toMenu()}>Main menu</button>
              </div>
            </Window>
          )}
        </>
      )}
    </div>
  );
}
