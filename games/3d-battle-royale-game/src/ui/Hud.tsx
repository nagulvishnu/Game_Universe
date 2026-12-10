import { RARITY_COLORS, WEAPONS } from '../game/data';
import type { Game, Hud as HudData } from '../game/game';
import { WEAPON_SHORT, WeaponIcon } from './WeaponIcon';

export interface FeedItem { id: number; text: string; kind: string; }
export interface PickItem { id: number; text: string; color: number; }
export interface ToastItem { id: number; t: string; sub: string; kind: string; }

interface Props {
  hud: HudData;
  game: Game | null;
  feed: FeedItem[];
  picks: PickItem[];
  toast: ToastItem | null;
  hit: { k: number; kill: boolean; head: boolean };
  hurt: { k: number; ang: number | null };
  isTouch: boolean;
  muted: boolean;
  onMute: () => void;
  onPause: () => void;
}

const fmt = (s: number) => `${Math.floor(s / 60)}:${Math.floor(s % 60).toString().padStart(2, '0')}`;
const hex = (n: number) => '#' + n.toString(16).padStart(6, '0');

export default function Hud({
  hud,
  game,
  feed,
  picks,
  toast,
  hit,
  hurt,
  isTouch,
  muted,
  onMute,
  onPause,
}: Props) {
  const spreadPx = Math.round(9 + hud.spread * 360);
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];

  return (
    <div className="br-hud fixed inset-0 pointer-events-none select-none overflow-hidden">
      {/* Storm outside-zone vignette */}
      {!hud.inZone && <div className="fixed inset-0 zone-vignette pointer-events-none" />}

      {/* Speedlines during freefall or high-speed vehicle */}
      {(hud.phase === 'fall' || hud.speed > 78) && (
        <div className="fixed inset-0 speedlines opacity-55 pointer-events-none" />
      )}

      {/* Hurt flash + directional arc */}
      {hurt.k > 0 && (
        <>
          <div key={`v-${hurt.k}`} className="fixed inset-0 hurt-vignette pointer-events-none" />
          {hurt.ang !== null && (
            <div key={`d-${hurt.k}`} className="fixed left-1/2 top-1/2 w-56 h-56 hurt-dir pointer-events-none">
              <div
                className="w-full h-full rounded-full border-t-8 border-rose-500/90"
                style={{ transform: `rotate(${hurt.ang}rad)` }}
              />
            </div>
          )}
        </>
      )}

      {/* Precision 8× Ballistic Mil-Dot Sniper Scope */}
      {hud.scoped && (
        <div className="fixed inset-0 z-10 pointer-events-none">
          <div className="fixed inset-0 scope-mask" />
          <svg className="fixed inset-0 w-full h-full" viewBox="0 0 1000 1000" preserveAspectRatio="xMidYMid slice">
            <line x1="0" y1="500" x2="476" y2="500" stroke="rgba(15,23,42,0.92)" strokeWidth="1.7" />
            <line x1="524" y1="500" x2="1000" y2="500" stroke="rgba(15,23,42,0.92)" strokeWidth="1.7" />
            <line x1="500" y1="0" x2="500" y2="476" stroke="rgba(15,23,42,0.92)" strokeWidth="1.7" />
            <line x1="500" y1="524" x2="500" y2="1000" stroke="rgba(15,23,42,0.92)" strokeWidth="1.7" />
            <circle cx="500" cy="500" r="245" fill="none" stroke="rgba(56,189,248,0.35)" strokeWidth="1.4" />
            {[-140, -105, -70, -35, 35, 70, 105, 140].map((off) => (
              <g key={off}>
                <line x1={500 + off} y1="495" x2={500 + off} y2="505" stroke="rgba(15,23,42,0.88)" strokeWidth="1.5" />
                <line x1="495" y1={500 + off} x2="505" y2={500 + off} stroke="rgba(15,23,42,0.88)" strokeWidth="1.5" />
              </g>
            ))}
            <path d="M494 505 L500 498 L506 505" fill="none" stroke="#ef4444" strokeWidth="2.1" />
            <circle cx="500" cy="500" r="2.3" fill="#ef4444" />
          </svg>
          <div className="fixed left-1/2 top-[calc(50%+155px)] -translate-x-1/2 flex items-center gap-3 text-[11px] font-bold tracking-[0.22em] text-sky-300/95 bg-slate-950/80 px-3.5 py-1 rounded-full border border-sky-400/35">
            <span>8.0× AWM OPTIC</span>
            <span className="text-slate-500">·</span>
            <span className="text-emerald-300">ZERO 250M</span>
          </div>
        </div>
      )}

      {/* TOP-LEFT: Match Counters + Kill Streak */}
      <div className="br-stats fixed top-3 left-3 flex flex-wrap items-center gap-2">
        <div className="panel px-3 py-1.5 flex items-baseline gap-1.5">
          <span className="text-[10px] font-bold uppercase tracking-widest text-slate-400">
            {hud.teamMode && !hud.scoreLimit ? 'SQUAD' : 'ALIVE'}
          </span>
          <span className="font-display text-lg sm:text-xl font-black text-amber-400">
            {hud.teamMode && !hud.scoreLimit ? `${hud.teamAlive}v${hud.foeAlive}` : hud.alive}
          </span>
          {!hud.teamMode && <span className="text-xs text-slate-500">/{hud.total}</span>}
        </div>
        <div className="panel px-3 py-1.5 flex items-baseline gap-1.5">
          <span className="text-[10px] font-bold uppercase tracking-widest text-slate-400">ELIMS</span>
          <span className="font-display text-lg sm:text-xl font-black text-rose-400">{hud.kills}</span>
        </div>
        <div className="hidden sm:flex panel px-3 py-1.5 items-baseline gap-1.5">
          <span className="text-[10px] font-bold uppercase tracking-widest text-slate-400">PTS</span>
          <span className="font-display text-lg font-black text-white">{hud.score}</span>
        </div>
        {hud.streak >= 2 && hud.streakLeft > 0 && (
          <div className="streak-badge px-2.5 py-1 rounded-lg bg-amber-400 text-slate-950 font-display text-xs font-black tracking-wider">
            🔥 {hud.streak}× STREAK
          </div>
        )}
      </div>

      {/* TOP-CENTER UNIFIED STACK: Compass + Zone/Room Scoreboard (Eliminates Overlap!) */}
      <div className="fixed top-2.5 left-1/2 -translate-x-1/2 flex flex-col items-center gap-1.5">
        <div className="panel px-3 py-1 flex items-center gap-3">
          {dirs.map((d, i) => {
            const ang = i * 45;
            const diff = ((ang - hud.heading + 540) % 360) - 180;
            if (Math.abs(diff) > 75) return null;
            return (
              <span
                key={d}
                className={`text-xs font-extrabold ${d === 'N' ? 'text-amber-400' : d.length === 1 ? 'text-white' : 'text-slate-400'}`}
              >
                {d}
              </span>
            );
          })}
          <span className="text-[11px] font-bold text-amber-300 border-l border-slate-700 pl-2">{hud.heading}°</span>
        </div>

        {hud.scoreLimit > 0 ? (
          <div className="br-team-score panel px-3.5 py-1.5 flex items-center gap-3">
            <div className="flex items-center gap-1.5">
              <span className="text-[10px] font-extrabold tracking-wider text-emerald-300">ALLY</span>
              <span className="font-display text-xl font-black text-emerald-400">{hud.myScore}</span>
            </div>
            <div className="text-center border-x border-slate-700/80 px-2.5">
              <div className={`text-[11px] font-black tracking-widest ${hud.overtimeHint ? 'text-amber-300 animate-pulse' : 'text-white'}`}>
                {hud.overtimeHint ? 'SUDDEN DEATH' : fmt(hud.zoneTime)}
              </div>
              <div className="text-[9px] font-bold tracking-wider text-slate-400">FIRST TO {hud.scoreLimit}</div>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="font-display text-xl font-black text-rose-400">{hud.foeScore}</span>
              <span className="text-[10px] font-extrabold tracking-wider text-rose-300">RIVAL</span>
            </div>
          </div>
        ) : (
          <div
            className={`px-3 py-0.5 rounded-full text-xs font-extrabold tracking-wider border backdrop-blur-sm ${
              !hud.inZone
                ? 'bg-sky-500/30 border-sky-300 text-sky-100 animate-pulse'
                : hud.zoneKind === 'shrink'
                  ? 'bg-rose-500/25 border-rose-400/70 text-rose-200'
                  : 'bg-slate-950/75 border-slate-700/70 text-slate-200'
            }`}
          >
            {!hud.inZone
              ? '⚡ OUTSIDE SAFE ZONE — MOVE IN!'
              : hud.zoneKind === 'final'
                ? 'FINAL SAFE ZONE'
                : `${hud.zoneLabel} · ${fmt(hud.zoneTime)}`}
          </div>
        )}
      </div>

      {/* TOP-RIGHT: Map / Audio / Pause Controls (above App.tsx's minimap at right:12, top:60) + Killfeed below minimap */}
      <div className="br-map-controls fixed top-3 right-3 flex flex-col items-end">
        <div className="flex items-center gap-1.5">
          <button
            onClick={() => game?.toggleMap()}
            className="pointer-events-auto panel px-2.5 py-1.5 text-xs font-extrabold text-slate-200 hover:border-amber-400 cursor-pointer"
            title="Tactical Map (M)"
          >
            🗺 MAP
          </button>
          <button
            onClick={onMute}
            className="pointer-events-auto panel px-2.5 py-1.5 text-xs font-extrabold text-slate-200 hover:border-amber-400 cursor-pointer"
            title="Mute Audio"
          >
            {muted ? '🔇' : '🔊'}
          </button>
          {!isTouch && (
            <button
              onClick={onPause}
              className="pointer-events-auto panel px-2.5 py-1.5 text-xs font-extrabold text-slate-200 hover:border-amber-400 cursor-pointer"
              title="Pause (P)"
            >
              ❚❚
            </button>
          )}
        </div>

        {/* Spacer reserving room for App.tsx's circular minimap canvas */}
        <div id="minimap-slot" className="w-[150px] h-[162px] pointer-events-none" />

        {/* Killfeed */}
        <div className="flex flex-col items-end gap-1 max-w-[265px] mt-1">
          {feed.map((f) => {
            const [a, w, b] = f.text.split('|');
            return (
              <div
                key={f.id}
                className={`feed-in px-2.5 py-1 rounded-md text-xs font-bold border backdrop-blur-sm ${
                  f.kind === 'mine'
                    ? 'bg-amber-500/20 border-amber-400/70 text-amber-100'
                    : f.kind === 'dead'
                      ? 'bg-rose-500/25 border-rose-400/70 text-rose-100'
                      : 'bg-slate-950/75 border-slate-700/60 text-slate-200'
                }`}
              >
                <span className="text-white">{a}</span>
                <span className="text-slate-400 mx-1.5">[{w}]</span>
                <span className="text-rose-300">{b}</span>
              </div>
            );
          })}
        </div>
      </div>

      {/* CENTER TOAST BANNER */}
      {toast && (
        <div key={toast.id} className="fixed top-28 left-1/2 -translate-x-1/2 text-center toast-in">
          <div
            className={`font-display text-2xl sm:text-3xl font-black tracking-widest drop-shadow-[0_2px_10px_rgba(0,0,0,0.9)] ${
              toast.kind === 'kill'
                ? 'text-amber-300'
                : toast.kind === 'win'
                  ? 'text-emerald-300'
                  : toast.kind === 'dead'
                    ? 'text-rose-400'
                    : 'text-sky-200'
            }`}
          >
            {toast.t}
          </div>
          {toast.sub && <div className="text-xs sm:text-sm font-bold text-slate-200 tracking-wider mt-0.5">{toast.sub}</div>}
        </div>
      )}

      {/* Arena Respawn Countdown + Death Recap */}
      {hud.respawnLeft > 0 && (
        <div className="fixed inset-x-0 top-1/2 -translate-y-1/2 flex flex-col items-center gap-2">
          <div className="panel border-rose-400/70 px-7 py-4 text-center shadow-2xl">
            <div className="text-xs font-extrabold tracking-[0.25em] text-rose-300">ELIMINATED</div>
            <div className="font-display text-2xl sm:text-3xl font-black text-white mt-0.5">
              REDEPLOYING IN {hud.respawnLeft.toFixed(1)}s
            </div>
            {hud.deathRecap.length > 0 && (
              <div className="mt-2 pt-2 border-t border-slate-800 text-xs text-slate-300 space-y-0.5">
                {hud.deathRecap.slice(-3).map((d, i) => (
                  <div key={i}>
                    <span className="text-rose-300 font-bold">{d.src}</span> · {d.wp} ({d.dmg}{d.head ? ' 🎯' : ''})
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Spectating squad indicator */}
      {hud.spectating && (
        <div className="fixed top-28 left-1/2 -translate-x-1/2 panel border-emerald-400/70 px-4 py-1 text-xs font-extrabold tracking-widest text-emerald-200">
          👁 SPECTATING SQUADMATE
        </div>
      )}

      {/* Dynamic Crosshair + Hitmarker */}
      {hud.phase !== 'plane' && !hud.scoped && (
        <div className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2">
          <div className="relative" style={{ width: spreadPx * 2, height: spreadPx * 2 }}>
            <span className="absolute left-1/2 top-0 -translate-x-1/2 w-[2px] h-2.5 bg-white shadow-[0_0_4px_#000]" />
            <span className="absolute left-1/2 bottom-0 -translate-x-1/2 w-[2px] h-2.5 bg-white shadow-[0_0_4px_#000]" />
            <span className="absolute top-1/2 left-0 -translate-y-1/2 h-[2px] w-2.5 bg-white shadow-[0_0_4px_#000]" />
            <span className="absolute top-1/2 right-0 -translate-y-1/2 h-[2px] w-2.5 bg-white shadow-[0_0_4px_#000]" />
            <span className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-1 h-1 rounded-full bg-amber-300" />
          </div>
        </div>
      )}

      {hit.k > 0 && (
        <div
          key={hit.k}
          className={`fixed left-1/2 top-1/2 w-5 h-5 border-2 pointer-events-none ${
            hit.kill
              ? 'border-rose-400 hitmarker--kill'
              : hit.head
                ? 'border-amber-300 hitmarker--head'
                : 'border-white hitmarker'
          }`}
        />
      )}

      {/* Reload / Heal Progress Bar */}
      {(hud.reload > 0 || hud.heal > 0) && (
        <div className="fixed left-1/2 top-[58%] -translate-x-1/2 panel px-4 py-1.5 flex items-center gap-2.5">
          <div className="w-28 h-2 bg-slate-800 rounded-full overflow-hidden">
            <div
              className={`h-full ${hud.heal > 0 ? 'bg-emerald-400' : 'bg-amber-400'}`}
              style={{ width: `${Math.round((hud.heal > 0 ? hud.heal : hud.reload) * 100)}%` }}
            />
          </div>
          <span className="text-xs font-extrabold tracking-wider text-white">
            {hud.heal > 0 ? 'PATCHING UP' : 'RELOADING'}
          </span>
        </div>
      )}

      {/* Interaction Prompt + Hint + Pickup Stack */}
      {hud.prompt && (
        <div className="fixed left-1/2 bottom-36 sm:bottom-32 -translate-x-1/2 panel border-amber-400/70 text-amber-200 px-4 py-1.5 rounded-full text-xs sm:text-sm font-extrabold tracking-wider shadow-lg">
          {hud.prompt}
        </div>
      )}
      {hud.hint && !isTouch && (
        <div className="fixed left-1/2 top-24 -translate-x-1/2 panel px-3 py-1 text-xs font-bold text-slate-200 pulse-text">
          {hud.hint}
        </div>
      )}
      <div className="fixed left-3 bottom-36 flex flex-col gap-1">
        {picks.map((pk) => (
          <div
            key={pk.id}
            className="pick-in px-2.5 py-0.5 rounded bg-slate-950/85 border text-xs font-extrabold tracking-wider"
            style={{ borderColor: hex(pk.color), color: hex(pk.color) }}
          >
            + {pk.text}
          </div>
        ))}
      </div>

      {/* Freefall / Parachute Altimeter */}
      {(hud.phase === 'fall' || hud.phase === 'chute') && (
        <div className="fixed right-5 top-1/2 -translate-y-1/2 flex items-center gap-2">
          <div className="h-44 w-2.5 bg-slate-950/80 border border-slate-600 rounded-full relative overflow-hidden">
            <div
              className="absolute bottom-0 inset-x-0 bg-gradient-to-t from-amber-400 to-sky-400"
              style={{ height: `${Math.min(100, (hud.alt / 165) * 100)}%` }}
            />
          </div>
          <div className="text-xs font-extrabold text-white drop-shadow">{Math.round(hud.alt)}m</div>
        </div>
      )}

      {/* BOTTOM-LEFT: Vitals (Armor + HP) & Vehicle Telemetry */}
      <div className="br-vitals fixed bottom-3 left-3 w-60 sm:w-72 space-y-1.5">
        {hud.vehicle && (
          <div className="panel border-amber-400/50 px-3 py-1.5 flex items-center justify-between text-xs font-bold">
            <span className="text-amber-300">🚗 {hud.vehicle}</span>
            <span className="text-white">{Math.round(hud.speed)} km/h</span>
            <span className="text-emerald-300">{Math.round(hud.vehHp)}%</span>
          </div>
        )}
        <div className="panel p-2.5 space-y-1.5">
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-extrabold text-sky-300 w-9">SHLD</span>
            <div className="flex-1 h-2.5 bg-slate-800 rounded-full overflow-hidden">
              <div className="h-full bg-gradient-to-r from-sky-500 to-cyan-300 transition-all" style={{ width: `${hud.armor}%` }} />
            </div>
            <span className="text-xs font-black text-sky-200 w-8 text-right">{Math.round(hud.armor)}</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-extrabold text-emerald-300 w-9">HP</span>
            <div className="flex-1 h-3.5 bg-slate-800 rounded-full overflow-hidden">
              <div
                className={`h-full transition-all ${
                  hud.hp > 55 ? 'bg-gradient-to-r from-emerald-500 to-lime-400' : hud.hp > 25 ? 'bg-amber-400' : 'bg-rose-500'
                }`}
                style={{ width: `${hud.hp}%` }}
              />
            </div>
            <span className="text-sm font-black text-white w-8 text-right">{Math.round(hud.hp)}</span>
          </div>
        </div>
      </div>

      {/* BOTTOM-CENTER: Upgraded 3-Slot Weapon Deck with Custom SVG Silhouettes & Rarity Bars */}
      <div className="hidden sm:flex fixed bottom-3 left-1/2 -translate-x-1/2 items-end gap-2">
        {hud.slots.map((s, i) => {
          const wDef = s.id ? WEAPONS[s.id] : null;
          const rCol = wDef ? hex(RARITY_COLORS[wDef.rarity]) : '#334155';
          const modeLabel = wDef
            ? wDef.kind === 'melee'
              ? 'MELEE'
              : wDef.burst
                ? 'BURST'
                : wDef.zoom <= 30
                  ? '8× OPTIC'
                  : wDef.auto
                    ? 'AUTO'
                    : 'SEMI'
            : '';
          return (
            <button
              key={i}
              onClick={() => game?.selectSlot(i)}
              className={`pointer-events-auto relative w-32 h-[72px] rounded-xl border px-2.5 py-1.5 text-left transition cursor-pointer overflow-hidden ${
                s.active
                  ? 'bg-slate-900/95 border-amber-400 -translate-y-1 shadow-lg shadow-amber-500/25 slot-pop'
                  : 'bg-slate-950/80 border-slate-700/75 opacity-85 hover:opacity-100 hover:border-slate-500'
              }`}
            >
              <div className="flex items-center justify-between text-[10px] font-bold">
                <span className={`px-1.5 rounded ${s.active ? 'bg-amber-400 text-slate-950 font-black' : 'bg-slate-800 text-slate-400'}`}>
                  {i + 1}
                </span>
                {modeLabel && <span className="text-[9px] tracking-wider text-slate-400 font-extrabold">{modeLabel}</span>}
              </div>

              {s.id && wDef ? (
                <>
                  <div className="flex items-center justify-center mt-1">
                    <WeaponIcon id={s.id} className={`w-16 h-6 ${s.active ? 'text-white' : 'text-slate-300'}`} />
                  </div>
                  <div className="text-[11px] font-extrabold text-white truncate leading-tight text-center">{WEAPON_SHORT[s.id]}</div>
                  <div className="absolute inset-x-0 bottom-0 h-1" style={{ background: rCol }} />
                </>
              ) : (
                <div className="text-xs text-slate-600 font-bold mt-4 text-center">EMPTY</div>
              )}
            </button>
          );
        })}
      </div>

      {/* BOTTOM-RIGHT: Active Weapon Telemetry + Consumables */}
      <div className="br-weapon-info fixed bottom-3 right-3 flex flex-col items-end gap-1.5">
        {!isTouch && (
          <div className="flex gap-1.5 text-xs font-extrabold">
            <div className="panel px-2.5 py-1">➕ {hud.medkits} <span className="text-slate-500">H</span></div>
            <div className="panel px-2.5 py-1">💣 {hud.gren} <span className="text-slate-500">G</span></div>
            {hud.bomb > 0 && (
              <div className="panel border-rose-400/70 text-rose-200 px-2.5 py-1">🧨 {hud.bomb} <span className="text-rose-300">B</span></div>
            )}
          </div>
        )}
        <div className="panel px-3.5 py-2 text-right min-w-[148px]">
          <div className="flex items-center justify-end gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-400">
            <WeaponIcon id={hud.wid} className="w-8 h-3.5 text-amber-300" />
            <span className="truncate">{hud.weapon}</span>
          </div>
          {hud.isGun ? (
            <div className="leading-none mt-0.5">
              <span className={`font-display text-2xl sm:text-3xl font-black ${hud.mag <= 2 ? 'text-rose-400 ammo-low' : 'text-white'}`}>
                {hud.mag}
              </span>
              <span className="text-sm sm:text-base font-bold text-slate-400"> / {hud.reserve}</span>
            </div>
          ) : (
            <div className="font-display text-xl sm:text-2xl font-black text-amber-300 leading-none mt-0.5">MELEE</div>
          )}
        </div>
      </div>
    </div>
  );
}
