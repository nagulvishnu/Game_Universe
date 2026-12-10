import { useEffect, useRef } from 'react';
import {
  FORMS, HEROES, ITEM_MAP, MISSIONS, REGIONS, RIVALS, SKILL_MAP, STAGES, THREAT_NAMES, xpFor, regionCenter,
} from '../game/data';
import { missionAvail, ownedTerr, progressOf, rankOf, useGame, useHud } from '../game/store';
import { G } from '../game/runtime';
import { Bar, ItemArt, SkillGlyph } from './common';

const HERO_BY_NAME = Object.fromEntries(HEROES.map((h) => [h.name, h]));
const RIVAL_BY_NAME = Object.fromEntries(RIVALS.map((r) => [r.name, r]));

function styleRank(combo: number): { grade: string; label: string; color: string } {
  if (combo >= 30) return { grade: 'SSS', label: 'DEMON GOD', color: '#fde047' };
  if (combo >= 20) return { grade: 'SS', label: 'OVERLORD', color: '#ff2e57' };
  if (combo >= 14) return { grade: 'S', label: 'CATACLYSM', color: '#c084fc' };
  if (combo >= 9) return { grade: 'A', label: 'ANNIHILATOR', color: '#fb7185' };
  if (combo >= 5) return { grade: 'B', label: 'RUTHLESS', color: '#38bdf8' };
  if (combo >= 3) return { grade: 'C', label: 'VICIOUS', color: '#34d399' };
  return { grade: 'D', label: 'SAVAGE', color: '#e5e7eb' };
}

function Radar() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    let raf = 0;
    const S = 148;
    const R = S / 2;
    const draw = () => {
      const cv = ref.current;
      if (cv) {
        const g = cv.getContext('2d')!;
        g.clearRect(0, 0, S, S);
        g.save();
        g.beginPath();
        g.arc(R, R, R - 2, 0, Math.PI * 2);
        g.clip();

        const bg = g.createRadialGradient(R, R, 6, R, R, R);
        bg.addColorStop(0, 'rgba(22, 16, 42, 0.92)');
        bg.addColorStop(1, 'rgba(6, 7, 16, 0.95)');
        g.fillStyle = bg;
        g.fillRect(0, 0, S, S);

        g.strokeStyle = 'rgba(168, 85, 247, 0.22)';
        g.lineWidth = 1;
        for (const r of [24, 48, 70]) {
          g.beginPath();
          g.arc(R, R, r, 0, Math.PI * 2);
          g.stroke();
        }

        // Camera forward FOV cone
        g.fillStyle = 'rgba(255, 46, 87, 0.11)';
        g.beginPath();
        g.moveTo(R, R);
        g.arc(R, R, R - 4, -Math.PI / 2 - 0.44, -Math.PI / 2 + 0.44);
        g.closePath();
        g.fill();

        const p = G.p;
        const yaw = p.camYaw;
        const fx = -Math.sin(yaw);
        const fz = -Math.cos(yaw);
        const rx = Math.cos(yaw);
        const rz = -Math.sin(yaw);
        const sc = 0.52;

        const dot = (x: number, z: number, c: string, r = 3, square = false) => {
          const dx = x - p.pos.x;
          const dz = z - p.pos.z;
          let X = (dx * rx + dz * rz) * sc;
          let Y = -(dx * fx + dz * fz) * sc;
          const l = Math.hypot(X, Y);
          if (l > R - 7) {
            X *= (R - 7) / l;
            Y *= (R - 7) / l;
          }
          g.fillStyle = c;
          if (square) {
            g.fillRect(R + X - r, R + Y - r, r * 2, r * 2);
          } else {
            g.beginPath();
            g.arc(R + X, R + Y, r, 0, Math.PI * 2);
            g.fill();
          }
        };

        // HQ marker (-80, 0)
        dot(-80, 0, '#ffd23f', 3.5, true);

        // Region Command Towers
        const terr = useGame.getState().terr;
        for (const rg of REGIONS) {
          const c = regionCenter(rg);
          const st = terr[rg.id]?.state;
          const owned = st === 'Villain-Controlled' || st === 'Fully Conquered';
          dot(c.x, c.z, owned ? '#a855f7' : '#ff2e57', 3.2, true);
        }

        // Vehicles
        for (const v of G.vehicles) {
          if (v.ai !== 'wreck' && Math.abs(v.pos.x - p.pos.x) < 150 && v.group) {
            dot(v.pos.x, v.pos.z, 'rgba(251,191,36,0.75)', 1.8);
          }
        }

        // Actors
        for (const a of G.actors) {
          if (!a.alive || Math.abs(a.pos.x - p.pos.x) > 160) continue;
          dot(
            a.pos.x,
            a.pos.z,
            a.team === 'hero' ? '#4aa3ff' : a.team === 'enemy' ? '#ff4455' : a.team === 'ally' ? '#34d399' : '#6b7280',
            a.boss ? 4.8 : a.team === 'civ' ? 1.5 : 2.8,
          );
        }

        // Waypoint
        if (G.waypoint) {
          dot(G.waypoint.x, G.waypoint.z, '#34d399', 4.4);
        }

        // Rotating Cardinal N/E/S/W labels around radar rim
        g.font = 'bold 8px sans-serif';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        const dirs: [string, number, number, string][] = [
          ['N', 0, -1, '#ff5579'],
          ['E', 1, 0, 'rgba(255,255,255,0.55)'],
          ['S', 0, 1, 'rgba(255,255,255,0.55)'],
          ['W', -1, 0, 'rgba(255,255,255,0.55)'],
        ];
        for (const [lbl, wx, wz, col] of dirs) {
          const X = wx * rx + wz * rz;
          const Y = -(wx * fx + wz * fz);
          g.fillStyle = col;
          g.fillText(lbl, R + X * (R - 9), R + Y * (R - 9));
        }

        g.restore();
        g.strokeStyle = 'rgba(168, 85, 247, 0.65)';
        g.lineWidth = 2;
        g.beginPath();
        g.arc(R, R, R - 1.5, 0, Math.PI * 2);
        g.stroke();

        // Player arrow
        g.fillStyle = '#fff';
        g.beginPath();
        g.moveTo(R, R - 6);
        g.lineTo(R + 4.2, R + 4.5);
        g.lineTo(R, R + 2);
        g.lineTo(R - 4.2, R + 4.5);
        g.closePath();
        g.fill();
      }
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, []);

  return (
    <canvas
      ref={ref}
      width={148}
      height={148}
      className="hud-radar w-[148px] h-[148px] rounded-full"
      style={{ boxShadow: '0 0 22px rgba(124, 58, 237, 0.45)' }}
    />
  );
}

export function HUD() {
  const h = useHud();
  const s = useGame();
  const overlay = s.overlay;
  const rank = rankOf(s);
  const tracked = [...s.contracts, ...MISSIONS].find((m) => m.id === s.tracked && missionAvail(s, m));
  const base = tracked?.id.startsWith('c_') ? s.counters['base_' + tracked.id] ?? 0 : 0;
  const tp = tracked ? Math.max(0, Math.min(tracked.need, progressOf(s, tracked) - base)) : 0;
  const hr = Math.floor(h.time);
  const mn = Math.floor((h.time % 1) * 60);
  const f = FORMS[h.form];
  const w = ITEM_MAP[s.weapon];
  const wLv = w ? (s.wlv[w.id] ?? 0) : 0;
  const locked = typeof document !== 'undefined' && !!document.pointerLockElement;
  const dir = G.waypoint ? Math.round(h.wpDist) : -1;

  const bossHero = h.boss ? HERO_BY_NAME[h.boss.name] : undefined;
  const bossRival = h.boss ? RIVAL_BY_NAME[h.boss.name] : undefined;
  const comboStyle = styleRank(h.combo);

  return (
    <div className="absolute inset-0 z-10 pointer-events-none hud-font select-none">
      <div className="absolute inset-0 vignette" />
      {h.boost && <div className="absolute inset-0 speedlines opacity-60" />}
      {h.hp / Math.max(1, h.maxHp) < 0.3 && h.dead === 0 && (
        <div
          className="absolute inset-0"
          style={{ boxShadow: 'inset 0 0 120px rgba(255,0,40,0.55)', animation: 'flicker 1s infinite' }}
        />
      )}

      {/* Awakening Transformation Cinematic Letterbox */}
      {h.cine > 0 && (
        <>
          <div className="absolute top-0 left-0 right-0 h-[12vh] bg-black" />
          <div className="absolute bottom-0 left-0 right-0 h-[12vh] bg-black" />
          <div
            className="absolute inset-0"
            style={{ background: '#fff', opacity: Math.max(0, (h.cine - 0.72) * 3.5) }}
          />
          {h.cine < 0.7 && (
            <div
              className="absolute bottom-[16vh] w-full text-center title-font text-4xl tracking-[0.3em]"
              style={{ color: FORMS[s.formSel].aura, textShadow: `0 0 24px ${FORMS[s.formSel].aura}` }}
            >
              {FORMS[s.formSel].name.toUpperCase()}
            </div>
          )}
        </>
      )}

      {/* Top-Left: Villain Vitals + Stage + Active Objective */}
      <div className="hud-panel hud-vitals absolute top-4 left-4 w-[334px] rounded-xl p-3">
        <div className="flex items-baseline justify-between gap-2">
          <div className="flex items-baseline gap-2 min-w-0">
            <span className="title-font text-2xl text-white truncate" style={{ textShadow: '0 0 10px #ff2e57' }}>
              {s.name}
            </span>
            <span className="px-1.5 py-0.5 rounded bg-rose-500/20 border border-rose-400/40 text-[10px] text-rose-200 font-black shrink-0">
              LV {s.level}
            </span>
          </div>
          {h.form > 0 && (
            <span
              className="text-[10px] font-black px-1.5 py-0.5 rounded shrink-0"
              style={{ background: f.aura, color: '#000' }}
            >
              {f.name.split(' ')[0].toUpperCase()} {Math.ceil(h.formT)}s
            </span>
          )}
        </div>

        <div className="my-1">
          <Bar v={h.hp} max={h.maxHp} color="#ff3355" h={15} label={`VITALITY ${Math.ceil(h.hp)} / ${h.maxHp}`} />
        </div>
        <Bar v={h.en} max={h.maxEn} color="#38bdf8" h={12} label={`DARK ENERGY ${Math.floor(h.en)} / ${h.maxEn}`} />
        <div className="mt-1">
          <Bar v={s.xp} max={xpFor(s.level)} color="#fbbf24" h={4} />
        </div>
        <div className="flex items-center justify-between text-[10px] text-white/55 mt-1">
          <span>{STAGES[rank - 1]}</span>
          <span className="text-purple-300 font-bold">{ownedTerr(s)}/9 Districts</span>
        </div>

        {tracked && (
          <div className="mt-2.5 p-2 rounded-lg border-l-4 border-rose-500 bg-black/50">
            <div className="flex items-center justify-between text-[9px] text-rose-300 font-black">
              <span>{tracked.main ? 'MAIN CAMPAIGN' : 'ACTIVE CONTRACT'}</span>
              {dir >= 0 && <span className="text-emerald-300">▲ {dir}m</span>}
            </div>
            <div className="text-xs font-extrabold text-white mt-0.5">{tracked.title}</div>
            <div className="text-[11px] text-white/65 normal-case tracking-normal leading-snug">{tracked.desc}</div>
            <div className="mt-1.5">
              <Bar v={tp} max={tracked.need} color="#ff2e57" h={8} label={`${tp} / ${tracked.need}`} />
            </div>
          </div>
        )}
        {!tracked && dir >= 0 && <div className="text-[11px] text-emerald-300 mt-1.5 font-bold">▲ Waypoint {dir} m</div>}
      </div>

      {/* Top-Right: Syndicate Treasury, Threat Meter & 60fps Tactical Radar */}
      <div className="hud-panel hud-resources absolute top-4 right-4 flex gap-3.5 items-start rounded-xl p-2.5">
        <div className="text-right">
          <div className="text-2xl font-black text-amber-300" style={{ textShadow: '0 0 12px #f59e0b88' }}>
            ${s.money.toLocaleString()}
          </div>
          <div className="text-xs font-bold text-rose-300">{s.rep.toLocaleString()} INFAMY REP</div>
          <div className="mt-2 flex gap-1 justify-end">
            {Array.from({ length: 7 }).map((_, i) => (
              <i
                key={i}
                className="w-4 h-2.5 rounded-sm"
                style={{
                  background: i < h.threat ? (i < 3 ? '#fb923c' : '#ef4444') : '#2a2a38',
                  boxShadow: i < h.threat ? '0 0 8px #ef4444' : 'none',
                  animation: i < h.threat && h.threat > 3 ? 'flicker 0.7s infinite' : undefined,
                }}
              />
            ))}
          </div>
          <div
            className="text-[10px] font-bold mt-0.5"
            style={{ color: h.threat > 3 ? '#f87171' : h.threat ? '#fb923c' : '#9ca3af' }}
          >
            THREAT {h.threat}: {THREAT_NAMES[h.threat]}
          </div>
        </div>
        <Radar />
      </div>

      {/* Top-Center: District Compass Pill + Boss Weakness Bar + Assault Status + Pointer Lock Pill */}
      <div className="absolute top-3.5 left-1/2 -translate-x-1/2 flex flex-col items-center gap-1.5 w-[min(470px,calc(100vw-24px))]">
        {!locked && !overlay && h.dead === 0 && (
          <button
            type="button"
            onClick={() => document.querySelector('canvas')?.requestPointerLock?.()}
            className="pointer-events-auto px-3.5 py-1 rounded-full bg-black/80 hover:bg-rose-500/30 border border-rose-400/40 text-[10px] font-bold normal-case tracking-wide text-white/85 cursor-pointer transition shadow-lg"
          >
            Click viewport to lock combat camera • Arrow keys / Alt+Mouse also orbit • Esc menu
          </button>
        )}

        {h.boss && (
          <div className="w-full hud-panel rounded-xl px-4 py-2 border-rose-500/45">
            <div className="flex items-baseline justify-between gap-2">
              <div className="truncate">
                <span className="title-font text-lg text-rose-300" style={{ textShadow: '0 0 12px #ff2e57' }}>
                  {h.boss.name}
                </span>
                {(bossHero || bossRival) && (
                  <span className="text-[10px] text-white/55 ml-2 font-bold">
                    {bossHero ? bossHero.title : bossRival?.title}
                  </span>
                )}
              </div>
              <span className="text-xs font-mono font-bold text-white/85 shrink-0">
                {Math.ceil(h.boss.hp)} / {h.boss.max}
              </span>
            </div>
            {(bossHero || bossRival) && (
              <div className="flex items-center justify-between text-[9px] mt-0.5 mb-1">
                <span className="text-sky-300 font-bold">
                  Power: {bossHero ? bossHero.power : bossRival?.power}
                </span>
                {bossHero && (
                  <span className="px-1.5 py-0.5 rounded bg-amber-400/20 border border-amber-300/45 text-amber-200 font-black">
                    1.5× WEAKNESS: {bossHero.weak}
                  </span>
                )}
              </div>
            )}
            <Bar v={h.boss.hp} max={h.boss.max} color="#ff2244" h={13} />
          </div>
        )}

        {G.assault && (
          <div className="hud-panel rounded-lg px-4 py-1 text-center border-orange-400/40">
            <div className="title-font text-base text-orange-300">
              TERRITORY ASSAULT — {G.assault.boss ? 'GUARDIAN SHOWDOWN' : `WAVE ${G.assault.wave}/${G.assault.waves}`}
            </div>
            <div className="text-[10px] text-white/65">Hostiles remaining: {G.assault.alive}</div>
          </div>
        )}

        {h.threat >= 2 && (
          <div className="text-[10px] text-red-300 font-black px-3 py-0.5 rounded-full bg-red-950/60 border border-red-500/35" style={{ animation: 'flicker 1s infinite' }}>
            ⚠ HERO ALLIANCE DISPATCHED — {HEROES.filter((x) => x.threat <= h.threat).length} hero classes hunting you
          </div>
        )}
      </div>

      {/* Tactical Crosshair */}
      {!overlay && h.dead === 0 && !h.vehicle && (
        <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 flex items-center justify-center">
          <div
            className={`rounded-full border transition-all duration-150 ${
              h.boss ? 'w-6 h-6 border-rose-400/80' : 'w-4 h-4 border-white/45'
            }`}
          />
          <div className="absolute w-1.5 h-1.5 rounded-full bg-white/90" style={{ boxShadow: '0 0 8px #ff2e57' }} />
        </div>
      )}

      {/* Context Interaction Prompt */}
      {h.prompt && !overlay && (
        <div className="absolute left-1/2 top-[62%] -translate-x-1/2 text-center fadein">
          <div className="px-4 py-2 rounded-lg hud-panel border-amber-300/60 text-amber-200 text-sm font-bold normal-case tracking-wide">
            {h.prompt}
          </div>
          {h.progress > 0 && (
            <div className="w-56 mx-auto mt-1">
              <Bar v={h.progress} max={1} color="#fbbf24" h={8} />
            </div>
          )}
        </div>
      )}

      {/* Bottom-Left: District Info, Time, Weather & Quick Keys */}
      <div className="hud-location absolute bottom-4 left-4 hud-panel rounded-xl px-3 py-2">
        <div className="text-base font-black text-white leading-tight">{h.region}</div>
        <div className="text-[10px] text-white/65 mt-0.5">
          {h.regionState} • {String(hr).padStart(2, '0')}:{String(mn).padStart(2, '0')} • {h.weather.toUpperCase()} • {h.fps} FPS
        </div>
        <div className="hud-controls text-[9px] text-white/40 mt-1 normal-case tracking-normal">
          [I] Arsenal • [K] Skills • [M] Map • [Tab] Syndicate • [J] Missions • [P] Villain • [Esc] Menu
        </div>
      </div>

      {/* Bottom-Center: Villain Power Deck (E / R / V) + Transformation (T) + 3D Weapon Card (Z) */}
      <div className="hud-skills absolute bottom-4 left-1/2 -translate-x-1/2 flex gap-2.5 items-end">
        {(['e', 'r', 'v'] as const).map((k, i) => {
          const id = k === 'v' && h.form && f.skill ? f.skill : s.eq[k];
          const sk = SKILL_MAP[id];
          const cd = h.cd[i];
          const cdSec = sk && cd > 0 ? (cd * sk.cd).toFixed(1) : '';
          const lowEn = sk ? h.en < sk.cost : false;
          return (
            <div
              key={k}
              className="relative w-[66px] h-[66px] rounded-xl border-2 overflow-hidden"
              style={{
                borderColor: sk ? sk.c1 : '#3f3f52',
                background: 'rgba(8, 9, 20, 0.86)',
                boxShadow: sk && cd === 0 ? `0 0 14px ${sk.c1}66` : 'none',
              }}
            >
              {sk ? (
                <>
                  <div className="absolute inset-0 flex items-center justify-center opacity-60">
                    <SkillGlyph s={sk} size={46} />
                  </div>
                  <div
                    className="absolute inset-x-0.5 bottom-3.5 text-[8px] font-black text-center leading-tight truncate px-0.5"
                    style={{ color: '#fff', textShadow: `0 0 6px ${sk.c1}` }}
                  >
                    {sk.name}
                  </div>
                </>
              ) : (
                <div className="absolute inset-0 flex items-center justify-center text-white/30 text-[9px]">EMPTY</div>
              )}
              {cd > 0 && (
                <div
                  className="absolute left-0 right-0 bottom-0 bg-black/80 flex items-center justify-center text-[11px] font-black text-white"
                  style={{ height: `${cd * 100}%` }}
                >
                  {cdSec}s
                </div>
              )}
              <div className="absolute top-0 left-0 bg-white text-black text-[10px] font-black px-1.5 rounded-br">
                {k.toUpperCase()}
              </div>
              {sk && (
                <div className={`absolute bottom-0 right-0 text-[9px] bg-black/75 px-1 rounded-tl font-bold ${lowEn ? 'text-rose-400' : 'text-sky-300'}`}>
                  {sk.cost}
                </div>
              )}
            </div>
          );
        })}

        <div
          className="relative w-[66px] h-[66px] rounded-xl border-2 flex flex-col items-center justify-center p-1"
          style={{
            borderColor: h.form ? f.aura : '#3f3f52',
            background: 'rgba(8, 9, 20, 0.86)',
            boxShadow: h.form ? `0 0 18px ${f.aura}` : 'none',
          }}
        >
          <div className="absolute top-0 left-0 bg-white text-black text-[10px] font-black px-1.5 rounded-br">T</div>
          <span
            className="w-3.5 h-3.5 rounded-full mb-1"
            style={{
              background: FORMS[h.form ? h.form : s.formSel].aura,
              boxShadow: `0 0 10px ${FORMS[h.form ? h.form : s.formSel].aura}`,
            }}
          />
          <div
            className="text-[8px] font-black text-center leading-tight truncate w-full"
            style={{ color: FORMS[h.form ? h.form : s.formSel].aura }}
          >
            {h.form ? 'ACTIVE' : s.formSel ? FORMS[s.formSel].name.split(' ')[0] : 'BASE'}
          </div>
        </div>

        <div className="hud-panel px-2.5 py-1.5 rounded-xl text-[11px] flex items-center gap-2 h-[66px] min-w-[148px]">
          {w && (
            <div className="shrink-0">
              <ItemArt item={w} size={40} />
            </div>
          )}
          <div className="min-w-0">
            <div className="text-white/45 text-[9px] flex items-center gap-1.5">
              <span>WEAPON [Z]</span>
              {wLv > 0 && <span className="text-amber-300 font-black">+{wLv}</span>}
            </div>
            <b className="block truncate text-xs" style={{ color: w?.color ?? '#999' }}>
              {w ? w.name : 'Bare Fists'}
            </b>
            <div className="text-[9px] text-white/55">
              {w ? `ATK ${Math.round((w.atk ?? 0) * (1 + 0.2 * wLv))} • ${w.wtype}` : 'Unarmed'}
            </div>
          </div>
        </div>
      </div>

      {/* Bottom-Right: Flight/Vehicle Telemetry + Anime Villain Style Rank */}
      <div className="hud-movement absolute bottom-4 right-4 text-right">
        {h.combo > 1 && (
          <div className="mb-2 pop">
            <div className="flex items-baseline justify-end gap-2">
              <span
                className="title-font text-5xl italic leading-none"
                style={{ color: comboStyle.color, textShadow: `0 0 18px ${comboStyle.color}` }}
              >
                {comboStyle.grade}
              </span>
              <div>
                <div className="title-font text-2xl text-white leading-none">{h.combo} HIT</div>
                <div className="text-[9px] font-black tracking-[0.2em]" style={{ color: comboStyle.color }}>
                  {comboStyle.label}
                </div>
              </div>
            </div>
          </div>
        )}

        <div className="hud-panel rounded-xl px-3 py-2">
          {h.vehicle ? (
            <>
              <div className="text-[10px] text-amber-300 font-bold">{h.vehicle}</div>
              <div className="text-3xl font-black title-font leading-none my-0.5">
                {Math.round(h.speed)}
                <span className="text-xs text-white/50"> km/h</span>
              </div>
              <div className="w-36 ml-auto my-1">
                <Bar v={h.vhp} max={1} color="#f59e0b" h={6} />
              </div>
              <div className="text-[9px] text-white/45">G exit • Space drift • Shift nitro</div>
            </>
          ) : (
            <>
              <div className="text-[11px] font-black" style={{ color: h.flying ? '#7dd3fc' : '#c084fc' }}>
                {h.flying ? (h.boost ? '✈ SONIC BOOST' : '✈ DARK FLIGHT') : 'ON FOOT'}
              </div>
              <div className="text-2xl font-black title-font leading-none my-0.5">
                {Math.round(h.speed)}
                <span className="text-xs text-white/50"> km/h</span>
              </div>
              <div className="text-[10px] text-white/55">ALT {Math.round(h.alt)} m</div>
              {!h.flying && <div className="text-[9px] text-sky-300/75">SPACE ×2 to fly</div>}
            </>
          )}
        </div>
      </div>

      {/* Defeat Screen */}
      {h.dead > 0 && (
        <div className="absolute inset-0 bg-black/75 flex flex-col items-center justify-center">
          <div className="title-font text-7xl text-rose-500" style={{ textShadow: '0 0 30px #ff0033' }}>
            DEFEATED
          </div>
          <div className="text-white/65 mt-2 normal-case tracking-normal">
            Emergency extraction returning you to Syndicate Hideout…
          </div>
        </div>
      )}

      {/* Toasts */}
      <div className="absolute right-4 top-[38%] flex flex-col gap-1.5 items-end w-[360px]">
        {s.toasts.map((t) => (
          <div
            key={t.id}
            className="px-3 py-1.5 rounded-lg hud-panel border-r-4 text-xs font-bold normal-case tracking-wide max-w-full"
            style={{ borderColor: t.color, color: t.color, animation: 'slidein .3s ease-out' }}
          >
            {t.text}
          </div>
        ))}
      </div>
    </div>
  );
}
