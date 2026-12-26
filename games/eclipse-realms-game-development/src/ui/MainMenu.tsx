import { useState } from 'react';
import keyart from '../assets/keyart.jpg';
import { Window } from './Panels';
import { TRIALS } from '../game/systems/modes';
import { REGIONS, REGION_IDS } from '../game/data/world';
import { BOSSES, HUNT_BOSSES } from '../game/data/bosses';
import { loadRecords } from '../game/core/save';
import type { ModeId, RegionId } from '../game/types';
import type { ModeOptions } from '../game/systems/modes';

interface Props {
  hasSave: boolean;
  saveInfo: string;
  onNew: () => void;
  onContinue: () => void;
  onMode: (m: ModeId, o: ModeOptions) => void;
  onSettings: () => void;
}

const MODES: { id: ModeId; name: string; icon: string; desc: string }[] = [
  { id: 'story', name: 'Story Adventure', icon: '📖', desc: 'The Seven Seals of Eternity: prologue, seven chapters, side quests, three endings.' },
  { id: 'free', name: 'Free Exploration', icon: '🗺️', desc: 'Roam all seven regions with every weapon and element. Bosses respawn.' },
  { id: 'bossrush', name: 'Boss Rush', icon: '👑', desc: 'All seven story bosses back to back with rising difficulty.' },
  { id: 'dungeon', name: 'Dungeon Expeditions', icon: '🌀', desc: 'Guards, traps, a rune puzzle, a champion and a master.' },
  { id: 'survival', name: 'Survival Arena', icon: '🌊', desc: 'Endless waves. A champion every fifth wave.' },
  { id: 'trials', name: 'Combat Trials', icon: '🎯', desc: 'Perfect dodge, parry, damage, time attack and mastery.' },
  { id: 'hunts', name: 'Legendary Hunts', icon: '🐾', desc: 'Track clues and take down a rare monster.' },
  { id: 'expedition', name: 'Expedition', icon: '🎒', desc: 'Limited supplies. Recover caches, then extract alive.' },
];

export default function MainMenu({ hasSave, saveInfo, onNew, onContinue, onMode, onSettings }: Props) {
  const [view, setView] = useState<'main' | 'modes' | 'credits' | 'confirm'>('main');
  const [pick, setPick] = useState<ModeId | null>(null);
  const rec = loadRecords();
  const choose = (m: ModeId) => {
    if (m === 'story') { if (hasSave) onContinue(); else onNew(); }
    else if (m === 'dungeon' || m === 'trials' || m === 'hunts' || m === 'expedition') setPick(m);
    else onMode(m, {});
  };
  return (
    <div className="absolute inset-0 overflow-hidden">
      <img src={keyart} alt="" className="drift absolute inset-0 h-full w-full object-cover" />
      <div className="absolute inset-0 bg-gradient-to-r from-[#07060f]/95 via-[#07060f]/55 to-transparent" />
      <div className="relative flex h-full flex-col justify-center gap-6 px-[6vw]">
        <div>
          <h1 className="title-font bg-gradient-to-b from-amber-100 via-amber-300 to-amber-600 bg-clip-text text-5xl font-black text-transparent md:text-7xl">ECLIPSE REALMS</h1>
          <p className="title-font text-violet-200/90">The Seven Seals of Eternity</p>
        </div>
        <div className="flex w-64 flex-col gap-2">
          <button className="btn btn-gold py-2.5 text-lg" onClick={() => (hasSave ? setView('confirm') : onNew())}>New Game</button>
          <button className="btn py-2" disabled={!hasSave} onClick={onContinue}>Continue{hasSave && <div className="text-[11px] opacity-70">{saveInfo}</div>}</button>
          <button className="btn py-2" onClick={() => setView('modes')}>Game Modes</button>
          <button className="btn py-2" onClick={onSettings}>Settings</button>
          <button className="btn py-2" onClick={() => setView('credits')}>Credits</button>
        </div>
        <p className="max-w-md text-xs text-white/60">Keyboard and mouse. WASD move · mouse look · LMB/RMB attack · E/R/F magic · Q weapon art · C or Ctrl dodge · V parry</p>
      </div>

      {view === 'confirm' && (
        <Window title="Begin anew?" onClose={() => setView('main')}>
          <p className="mb-3">A new game will overwrite your autosave. Your manual save is kept.</p>
          <button className="btn btn-gold" onClick={onNew}>Start new game</button>
        </Window>
      )}
      {view === 'modes' && !pick && (
        <Window title="Game Modes" onClose={() => setView('main')} wide>
          <div className="grid gap-3 md:grid-cols-2">
            {MODES.map((m) => (
              <button key={m.id} className="btn !p-3 text-left" onClick={() => choose(m.id)}>
                <div className="title-font text-lg">{m.icon} {m.name}</div>
                <div className="text-xs opacity-75">{m.desc}</div>
                {m.id === 'bossrush' && <div className="text-[11px] text-amber-200">Best: {rec.bossRush}/7</div>}
                {m.id === 'survival' && <div className="text-[11px] text-amber-200">Best wave: {rec.survival}</div>}
              </button>
            ))}
          </div>
          <p className="mt-3 text-xs opacity-60">Arena modes use a level 14+ sandbox loadout. If you have a story save, mode rewards are banked into it.</p>
        </Window>
      )}
      {pick && (
        <Window title={MODES.find((m) => m.id === pick)!.name} onClose={() => setPick(null)}>
          <div className="grid gap-2 md:grid-cols-2">
            {(pick === 'dungeon' || pick === 'expedition') && REGION_IDS.map((r: RegionId) => (
              <button key={r} className="btn text-left" onClick={() => onMode(pick, { region: r })}>
                <b>{REGIONS[r].name}</b><div className="text-xs opacity-70">Level {REGIONS[r].level}{pick === 'dungeon' && rec.dungeons[r] ? ` · best ${rec.dungeons[r]}s` : ''}</div>
              </button>
            ))}
            {pick === 'trials' && Object.entries(TRIALS).map(([id, t]) => (
              <button key={id} className="btn text-left" onClick={() => onMode('trials', { trial: id })}>
                <b>{t.name}</b><div className="text-xs opacity-70">{t.desc} {t.goal}.</div>{rec.trials[id] !== undefined && <div className="text-[11px] text-amber-200">Record {rec.trials[id]}</div>}
              </button>
            ))}
            {pick === 'hunts' && HUNT_BOSSES.map((id) => (
              <button key={id} className="btn text-left" onClick={() => onMode('hunts', { hunt: id })}>
                <b>{BOSSES[id].name}</b><div className="text-xs opacity-70">{REGIONS[BOSSES[id].region].name} · Lv {BOSSES[id].level}{BOSSES[id].nightOnly ? ' · night' : ''}{rec.hunts[id] ? ` · best ${rec.hunts[id]}s` : ''}</div>
              </button>
            ))}
          </div>
        </Window>
      )}
      {view === 'credits' && (
        <Window title="Credits" onClose={() => setView('main')}>
          <p>Eclipse Realms — an original single-player fantasy action RPG.</p>
          <p className="mt-2 text-xs opacity-80">Built with React, TypeScript, Vite, Three.js, React Three Fiber, Drei, Rapier and Zustand. All character, creature and world models are generated procedurally in code; all music and sound effects are synthesised with the Web Audio API. Title key art was AI-generated for this project.</p>
        </Window>
      )}
    </div>
  );
}
