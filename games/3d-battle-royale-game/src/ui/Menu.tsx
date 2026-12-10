import React, { useState } from 'react';
import {
  DIFFS,
  MAPS,
  MODES,
  OPERATORS,
  RARITY_COLORS,
  WEAPONS,
  type Biome,
  type Difficulty,
  type WeaponId,
} from '../game/data';
import { clearScores, getLifetime, getScores } from '../game/storage';
import { sfx } from '../game/audio';
import { Preview3D } from './Preview3D';
import { WEAPON_SHORT, WeaponIcon } from './WeaponIcon';

interface Props {
  name: string;
  setName: (n: string) => void;
  mode: string;
  setMode: (m: string) => void;
  map: string;
  setMap: (m: string) => void;
  operatorId: string;
  setOperatorId: (id: string) => void;
  diff: Difficulty;
  setDiff: (d: Difficulty) => void;
  onPlay: () => void;
  isTouch: boolean;
}

const RARITY_NAMES = ['COMMON', 'UNCOMMON', 'RARE', 'EPIC', 'LEGENDARY'];
const ALL_WEAPONS: WeaponId[] = ['ar', 'sniper', 'smg', 'shotgun', 'lmg', 'burst', 'revolver', 'pistol', 'axe', 'knife'];
const BIOME_SWATCH: Record<Biome, [string, string]> = {
  green: ['#2d542c', '#4ade80'],
  desert: ['#8c6d43', '#fbbf24'],
  snow: ['#64748b', '#f8fafc'],
  tropical: ['#0d9488', '#34d399'],
  volcanic: ['#362d2a', '#ef4444'],
};
const hex = (n: number) => '#' + n.toString(16).padStart(6, '0');

export function ScoreTable({ highlight = -1, compact = false }: { highlight?: number; compact?: boolean }) {
  const list = getScores().slice(0, compact ? 5 : 8);
  if (list.length === 0) {
    return <div className="text-xs text-slate-500 py-2 text-center">No drops recorded yet — deploy to set a record.</div>;
  }
  return (
    <div className="space-y-1">
      {list.map((s, i) => (
        <div
          key={i}
          className={`flex items-center justify-between text-xs rounded-lg px-2.5 py-1.5 border ${
            i === highlight
              ? 'bg-amber-400/20 border-amber-400 text-white'
              : 'bg-slate-900/65 border-slate-800/80 text-slate-200'
          }`}
        >
          <div className="flex items-center gap-2 truncate">
            <span className={`font-display font-black ${i === 0 ? 'text-amber-400' : 'text-slate-400'}`}>#{i + 1}</span>
            <span className="font-bold truncate">{s.name}</span>
            <span className="text-[10px] text-slate-400">
              {s.place === 1 ? '🏆 WIN' : `#${s.place}/${s.total}`} · {s.kills}K
            </span>
          </div>
          <span className="font-display font-black text-amber-300">{s.score}</span>
        </div>
      ))}
    </div>
  );
}

export default function Menu({
  name,
  setName,
  mode,
  setMode,
  map,
  setMap,
  operatorId,
  setOperatorId,
  diff,
  setDiff,
  onPlay,
  isTouch,
}: Props) {
  const curMode = MODES.find((m) => m.id === mode) ?? MODES[0];
  const [tab, setTab] = useState<'br' | 'room'>(curMode.room ? 'room' : 'br');
  const [poseWeapon, setPoseWeapon] = useState<WeaponId>('ar');
  const [armoryOpen, setArmoryOpen] = useState(false);
  const [inspectWeapon, setInspectWeapon] = useState<WeaponId>('sniper');
  const [scores, setScores] = useState(() => getScores());
  const life = getLifetime();
  const bestScore = scores.length > 0 ? scores[0].score : 0;

  const pickTab = (t: 'br' | 'room') => {
    sfx('ui');
    setTab(t);
    if (t === 'room' && !curMode.room) setMode('room4');
    if (t === 'br' && curMode.room) setMode('classic');
  };

  const shownModes = MODES.filter((m) => (tab === 'room' ? m.room : !m.room));
  const selMap = MAPS.find((m) => m.id === map) ?? MAPS[0];
  const selOp = OPERATORS.find((o) => o.id === operatorId) ?? OPERATORS[0];

  const wInspect = WEAPONS[inspectWeapon];
  const wRpm = Math.round(60 / wInspect.rate);
  const wDps = Math.round((wInspect.dmg * (wInspect.pellets || 1)) / wInspect.rate);

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center overflow-y-auto p-3 sm:p-5 select-none menu-in"
      style={{
        background:
          'radial-gradient(ellipse at 70% 35%, rgba(15,23,42,0.28) 0%, rgba(5,8,15,0.78) 65%, rgba(3,6,12,0.92) 100%)',
      }}
    >
      <div className="relative z-10 w-full max-w-6xl grid grid-cols-1 lg:grid-cols-12 gap-4 my-auto">
        {/* LEFT COLUMN (7 cols): Masthead + Deployment Config */}
        <div className="lg:col-span-7 flex flex-col gap-3">
          {/* Header Banner */}
          <div className="panel p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="inline-flex items-center gap-2 px-2.5 py-0.5 rounded-full bg-amber-500/15 border border-amber-400/40 text-amber-300 text-[11px] font-bold tracking-[0.2em]">
                <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse" />
                TACTICAL 3D BATTLE ROYALE · 5 BIOMES · 10 WEAPONS
              </div>
              <h1 className="font-display text-3xl sm:text-5xl font-black tracking-tight mt-1 leading-none text-white">
                DROPZONE <span className="text-amber-400">50</span>
              </h1>
            </div>

            <button
              onClick={() => {
                sfx('ui');
                setArmoryOpen(true);
              }}
              className="px-3.5 py-2 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/45 text-sky-200 text-xs font-extrabold tracking-widest uppercase transition flex items-center gap-2 cursor-pointer"
            >
              <WeaponIcon id="sniper" className="w-9 h-4 text-sky-300" />
              3D Armory
            </button>
          </div>

          {/* Mode + Map + Deploy Card */}
          <div className="panel p-4 sm:p-5 space-y-3.5">
            {/* Callsign + Mode Tabs */}
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
              <div className="flex-1">
                <label className="text-[11px] uppercase tracking-widest text-slate-400 font-bold">Operator Callsign</label>
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value.toUpperCase().slice(0, 14))}
                  maxLength={14}
                  placeholder="YOUR NAME"
                  className="mt-1 w-full bg-slate-900/85 border border-slate-700/80 focus:border-amber-400 rounded-lg px-3 py-1.5 text-white font-bold tracking-wider outline-none text-sm"
                />
              </div>

              <div className="flex gap-1.5 bg-slate-900/80 p-1 rounded-xl border border-slate-700/70">
                <button
                  onClick={() => pickTab('br')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-extrabold tracking-wider uppercase transition cursor-pointer ${
                    tab === 'br'
                      ? 'bg-amber-400 text-slate-950 shadow shadow-amber-500/30'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  🪂 Battle Royale
                </button>
                <button
                  onClick={() => pickTab('room')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-extrabold tracking-wider uppercase transition cursor-pointer ${
                    tab === 'room'
                      ? 'bg-rose-500 text-white shadow shadow-rose-500/30'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  ⚔️ Arena TDM
                </button>
              </div>
            </div>

            {/* Mode Grid */}
            <div>
              <div className="flex items-center justify-between mb-1.5 gap-2">
                <span className="text-[11px] uppercase tracking-widest text-slate-400 font-bold">
                  {tab === 'room' ? 'Close-Quarters Room Match' : 'Drop Playlist'}
                </span>
                <span className="text-[11px] text-slate-400 truncate">{curMode.desc}</span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {shownModes.map((m) => {
                  const sel = mode === m.id;
                  const room = !!m.room;
                  return (
                    <button
                      key={m.id}
                      onClick={() => setMode(m.id)}
                      className={`text-left p-2.5 rounded-xl border transition cursor-pointer ${
                        sel
                          ? room
                            ? 'border-rose-400 bg-rose-500/15 shadow-lg shadow-rose-500/15'
                            : 'border-amber-400 bg-amber-400/15 shadow-lg shadow-amber-500/15'
                          : 'border-slate-700/70 bg-slate-900/55 hover:border-slate-500'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-extrabold text-white text-sm tracking-wide leading-tight">{m.name}</span>
                        <span className="text-base">{m.icon}</span>
                      </div>
                      <div className={`text-[10px] font-bold tracking-wider mt-0.5 ${room ? 'text-rose-300' : 'text-amber-300/90'}`}>
                        {m.tag}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Theater Map Selector */}
            <div>
              <div className="flex items-center justify-between mb-1.5 gap-2">
                <span className="text-[11px] uppercase tracking-widest text-slate-400 font-bold">Combat Theater</span>
                <span className="text-[11px] text-amber-300/90 font-semibold truncate">
                  {selMap.name} — <span className="text-slate-400 font-normal">{selMap.desc}</span>
                </span>
              </div>
              <div className="grid grid-cols-5 gap-1.5">
                {MAPS.map((mp) => {
                  const sel = map === mp.id;
                  const sw = BIOME_SWATCH[mp.biome];
                  return (
                    <button
                      key={mp.id}
                      onClick={() => setMap(mp.id)}
                      className={`p-2 rounded-xl border text-center transition cursor-pointer ${
                        sel
                          ? 'border-amber-400 bg-amber-400/15 shadow shadow-amber-500/15'
                          : 'border-slate-700/70 bg-slate-900/55 hover:border-slate-500'
                      }`}
                    >
                      <div
                        className="h-3.5 w-full rounded mb-1 border border-white/15"
                        style={{ background: `linear-gradient(135deg, ${sw[0]} 0%, ${sw[1]} 100%)` }}
                      />
                      <div className="text-[11px] font-extrabold text-white leading-tight truncate">
                        {mp.icon} {mp.name.split(' ')[0]}
                      </div>
                      <div className="text-[9px] font-bold tracking-wider text-slate-400 truncate">{mp.tag.split('·').pop()?.trim()}</div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* AI Skill + Deploy Button */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-end gap-3 pt-1">
              <div className="sm:w-56">
                <label className="text-[11px] uppercase tracking-widest text-slate-400 font-bold">Bot Threat</label>
                <div className="grid grid-cols-3 gap-1.5 mt-1">
                  {(['easy', 'normal', 'hard'] as Difficulty[]).map((d) => (
                    <button
                      key={d}
                      onClick={() => {
                        sfx('ui');
                        setDiff(d);
                      }}
                      className={`py-2 rounded-lg font-extrabold text-[11px] tracking-widest border transition cursor-pointer ${
                        diff === d
                          ? 'bg-amber-400 text-slate-950 border-amber-300'
                          : 'bg-slate-900/70 text-slate-300 border-slate-700 hover:border-slate-500'
                      }`}
                    >
                      {DIFFS[d].label}
                    </button>
                  ))}
                </div>
              </div>

              <button onClick={onPlay} className="btn-primary flex-1 py-3.5 rounded-xl font-display text-base sm:text-lg uppercase cursor-pointer">
                {tab === 'room' ? '⚔️ Enter Combat Arena' : '🪂 Deploy To Dropzone'}
              </button>
            </div>
          </div>

          {/* Career + Controls Compact Footer */}
          <div className="panel px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-4">
              <div>
                <span className="text-slate-400 uppercase text-[10px] tracking-wider block">Drops</span>
                <span className="font-black text-white text-base">{life.games}</span>
              </div>
              <div>
                <span className="text-slate-400 uppercase text-[10px] tracking-wider block">Wins</span>
                <span className="font-black text-amber-400 text-base">{life.wins}</span>
              </div>
              <div>
                <span className="text-slate-400 uppercase text-[10px] tracking-wider block">Elims</span>
                <span className="font-black text-rose-400 text-base">{life.kills}</span>
              </div>
              <div>
                <span className="text-slate-400 uppercase text-[10px] tracking-wider block">Best</span>
                <span className="font-black text-emerald-400 text-base">{bestScore}</span>
              </div>
            </div>
            {isTouch ? (
              <div className="text-[11px] text-slate-400">
                Left thumb move · Right drag aim · Tap <b className="text-slate-200">FIRE / AIM / USE</b>
              </div>
            ) : (
              <div className="text-[11px] text-slate-400 flex flex-wrap gap-x-3 gap-y-1">
                <span><b className="text-slate-200">WASD</b> Move</span>
                <span><b className="text-slate-200">LMB/RMB</b> Fire/Scope</span>
                <span><b className="text-slate-200">1-3</b> Weapons</span>
                <span><b className="text-slate-200">E</b> Vehicle/Swap</span>
                <span><b className="text-slate-200">G/B/H</b> Util</span>
                <span><b className="text-slate-200">M</b> Map</span>
              </div>
            )}
          </div>
        </div>

        {/* RIGHT COLUMN (5 cols): Live 360° 3D Operator Showcase + Skins + Records */}
        <div className="lg:col-span-5 flex flex-col gap-3">
          <div className="panel p-4 flex-1 flex flex-col">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-[10px] uppercase tracking-[0.2em] text-amber-300 font-bold">ACTIVE 3D OPERATOR · DRAG 360°</div>
                <div className="text-xl font-black text-white tracking-wide leading-tight">
                  {selOp.name} <span className="text-xs font-bold text-slate-400">· {selOp.role}</span>
                </div>
              </div>
              <button
                onClick={() => {
                  sfx('ui');
                  setInspectWeapon(poseWeapon);
                  setArmoryOpen(true);
                }}
                className="text-[11px] font-bold text-sky-300 hover:text-sky-200 underline underline-offset-4 cursor-pointer"
              >
                Inspect Gun →
              </button>
            </div>

            {/* 3D Operator Turntable Canvas */}
            <div className="relative h-60 sm:h-68 my-2 rounded-xl bg-gradient-to-b from-slate-900/45 via-slate-950/65 to-slate-950/90 border border-slate-800/90 overflow-hidden">
              <Preview3D mode="operator" operatorId={operatorId} weaponId={poseWeapon} className="w-full h-full" />
              <div className="pointer-events-none absolute bottom-2 left-2.5 right-2.5 flex items-center justify-between text-[10px] text-slate-400 font-semibold">
                <span>DRAG TO ROTATE</span>
                <span className="px-2 py-0.5 rounded bg-slate-900/85 border border-slate-700/70 text-slate-200 font-bold">
                  {WEAPONS[poseWeapon].name.toUpperCase()}
                </span>
              </div>
            </div>

            {/* 6 Operator Skins Selector */}
            <div className="mb-2.5">
              <div className="text-[10px] uppercase tracking-widest text-slate-400 font-bold mb-1.5">Operator Loadout Skin</div>
              <div className="grid grid-cols-3 gap-1.5">
                {OPERATORS.map((op) => {
                  const active = op.id === operatorId;
                  return (
                    <button
                      key={op.id}
                      onClick={() => setOperatorId(op.id)}
                      className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg border text-left transition cursor-pointer ${
                        active
                          ? 'border-amber-400 bg-amber-400/15 text-white'
                          : 'border-slate-700/70 bg-slate-900/60 text-slate-300 hover:border-slate-500'
                      }`}
                    >
                      <span
                        className="w-3 h-3 rounded-full shrink-0 border border-white/30"
                        style={{ background: hex(op.shirt), boxShadow: `0 0 8px ${hex(op.accent)}88` }}
                      />
                      <span className="text-xs font-extrabold truncate">{op.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Showcase Weapon Cycler */}
            <div>
              <div className="text-[10px] uppercase tracking-widest text-slate-400 font-bold mb-1.5">Showcase Weapon Pose</div>
              <div className="grid grid-cols-5 gap-1">
                {ALL_WEAPONS.map((wid) => {
                  const active = wid === poseWeapon;
                  return (
                    <button
                      key={wid}
                      onClick={() => {
                        sfx('ui');
                        setPoseWeapon(wid);
                      }}
                      className={`py-1 px-1 rounded-lg border flex flex-col items-center transition cursor-pointer ${
                        active
                          ? 'border-sky-400 bg-sky-500/15 text-white'
                          : 'border-slate-800 bg-slate-900/55 text-slate-400 hover:text-slate-200 hover:border-slate-600'
                      }`}
                      title={WEAPONS[wid].name}
                    >
                      <WeaponIcon id={wid} className="w-9 h-4" />
                      <span className="text-[9px] font-bold uppercase tracking-wider truncate max-w-full">
                        {WEAPON_SHORT[wid]}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Compact High-Score Strip */}
          {scores.length > 0 && (
            <div className="panel p-3.5">
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-[10px] uppercase tracking-widest text-slate-400 font-bold">Top Match Records</span>
                <button
                  onClick={() => {
                    clearScores();
                    setScores([]);
                  }}
                  className="text-[10px] text-slate-500 hover:text-rose-400 cursor-pointer"
                >
                  Reset
                </button>
              </div>
              <div className="space-y-1 max-h-24 overflow-y-auto pr-1">
                {scores.slice(0, 4).map((s, i) => (
                  <div
                    key={i}
                    className="flex items-center justify-between text-xs bg-slate-900/60 border border-slate-800/80 rounded-lg px-2.5 py-1"
                  >
                    <div className="flex items-center gap-2 truncate">
                      <span className={`font-black ${i === 0 ? 'text-amber-400' : 'text-slate-400'}`}>#{i + 1}</span>
                      <span className="font-bold text-white truncate">{s.name}</span>
                      <span className="text-[10px] text-slate-400">
                        {s.place === 1 ? '🏆 WIN' : `#${s.place}`} · {s.kills}K
                      </span>
                    </div>
                    <span className="font-black text-amber-300">{s.score}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* 3D ARMORY MODAL (All 10 Bespoke 3D Weapons + Ballistics Telemetry) */}
      {armoryOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-md flex items-center justify-center p-3 sm:p-6"
          onClick={() => setArmoryOpen(false)}
        >
          <div
            className="panel w-full max-w-4xl p-5 sm:p-6 space-y-4 border border-sky-400/35"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div>
                <div className="text-[11px] font-bold tracking-[0.22em] text-sky-300 uppercase">
                  DROPZONE ORDNANCE LAB · 360° WEAPON INSPECTOR
                </div>
                <h2 className="font-display text-2xl sm:text-3xl font-black text-white tracking-wide">{wInspect.name}</h2>
              </div>
              <button
                onClick={() => setArmoryOpen(false)}
                className="px-3.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-sm cursor-pointer"
              >
                ✕ Close
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-stretch">
              {/* 3D Weapon Turntable */}
              <div className="md:col-span-7 relative h-64 sm:h-72 rounded-xl bg-gradient-to-b from-slate-900/70 to-slate-950 border border-slate-800 overflow-hidden">
                <Preview3D mode="weapon" operatorId={operatorId} weaponId={inspectWeapon} className="w-full h-full" />
                <div className="pointer-events-none absolute top-3 left-3 flex items-center gap-2">
                  <span
                    className="px-2.5 py-0.5 rounded text-[10px] font-black tracking-widest text-slate-950"
                    style={{ background: hex(RARITY_COLORS[wInspect.rarity]) }}
                  >
                    {RARITY_NAMES[wInspect.rarity]}
                  </span>
                  <span className="px-2 py-0.5 rounded bg-slate-900/90 border border-slate-700 text-[10px] font-bold text-slate-300 uppercase">
                    {wInspect.kind === 'melee'
                      ? 'MELEE BLADE'
                      : wInspect.burst
                        ? `${wInspect.burst}-RD BURST`
                        : wInspect.zoom <= 30
                          ? '8× BOLT OPTIC'
                          : wInspect.auto
                            ? 'FULL-AUTO'
                            : 'SEMI-AUTO'}
                  </span>
                </div>
                <div className="pointer-events-none absolute bottom-2.5 left-3 right-3 flex justify-between text-[10px] text-slate-400 font-semibold">
                  <span>DRAG TO ORBIT 360° · DOUBLE-CLICK AUTO-SPIN</span>
                  {wInspect.ammo && <span className="uppercase text-amber-300">AMMO: {wInspect.ammo}</span>}
                </div>
              </div>

              {/* Ballistic Stat Bars */}
              <div className="md:col-span-5 bg-slate-900/75 border border-slate-800 rounded-xl p-4 flex flex-col justify-between space-y-3">
                <div className="space-y-2.5">
                  <StatBar
                    label="Damage / Shot"
                    value={wInspect.pellets > 1 ? `${wInspect.dmg}×${wInspect.pellets}` : `${wInspect.dmg}`}
                    pct={Math.min(100, ((wInspect.dmg * wInspect.pellets) / 115) * 100)}
                    color="bg-rose-400"
                  />
                  <StatBar
                    label="Fire Rate"
                    value={`${wRpm} RPM`}
                    pct={Math.min(100, (wRpm / 800) * 100)}
                    color="bg-amber-400"
                  />
                  <StatBar
                    label="Burst DPS"
                    value={`${wDps}/s`}
                    pct={Math.min(100, (wDps / 220) * 100)}
                    color="bg-orange-400"
                  />
                  <StatBar
                    label="Effective Range"
                    value={`${wInspect.range}m`}
                    pct={Math.min(100, (wInspect.range / 260) * 100)}
                    color="bg-sky-400"
                  />
                  <StatBar
                    label="Magazine"
                    value={wInspect.kind === 'melee' ? '∞' : `${wInspect.mag} rds`}
                    pct={wInspect.kind === 'melee' ? 100 : Math.min(100, (wInspect.mag / 75) * 100)}
                    color="bg-emerald-400"
                  />
                </div>

                <button
                  onClick={() => {
                    sfx('ui');
                    setPoseWeapon(inspectWeapon);
                    setArmoryOpen(false);
                  }}
                  className="w-full py-2 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs tracking-widest uppercase transition cursor-pointer"
                >
                  Equip In Operator Showcase
                </button>
              </div>
            </div>

            {/* All 10 Weapon Selector Strip */}
            <div className="grid grid-cols-5 sm:grid-cols-10 gap-1.5 pt-1">
              {ALL_WEAPONS.map((wid) => {
                const w = WEAPONS[wid];
                const sel = wid === inspectWeapon;
                return (
                  <button
                    key={wid}
                    onClick={() => {
                      sfx('ui');
                      setInspectWeapon(wid);
                    }}
                    className={`p-2 rounded-xl border flex flex-col items-center gap-1 transition cursor-pointer ${
                      sel
                        ? 'border-sky-400 bg-sky-500/20 text-white shadow shadow-sky-500/20'
                        : 'border-slate-800 bg-slate-900/65 text-slate-400 hover:text-white hover:border-slate-600'
                    }`}
                  >
                    <WeaponIcon id={wid} className="w-11 h-5" />
                    <span className="text-[10px] font-extrabold tracking-wider uppercase">{WEAPON_SHORT[wid]}</span>
                    <span className="w-6 h-0.5 rounded-full" style={{ background: hex(RARITY_COLORS[w.rarity]) }} />
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

const StatBar: React.FC<{ label: string; value: string; pct: number; color: string }> = ({ label, value, pct, color }) => (
  <div>
    <div className="flex justify-between text-xs mb-1">
      <span className="text-slate-400 font-semibold uppercase tracking-wider text-[11px]">{label}</span>
      <span className="text-white font-black">{value}</span>
    </div>
    <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
      <div className={`h-full rounded-full transition-all duration-300 ${color}`} style={{ width: `${Math.max(6, pct)}%` }} />
    </div>
  </div>
);
