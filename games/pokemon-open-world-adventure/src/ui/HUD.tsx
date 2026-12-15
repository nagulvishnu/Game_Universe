import { useTouchDevice } from './TouchControls';
import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { useGame, maxHpOf } from '../game/store';
import { rt } from '../game/rt';
import { pl, popups, useUI } from '../game/systems/state';
import { MOVES } from '../game/data/moves';
import { ALL_SPECIES, xpNeed, MEGA_FORMS } from '../game/data/species';
import { TYPE_COLORS } from '../game/data/types';
import { ITEMS } from '../game/data/items';
import { heightAt, regionAt, colorAt } from '../game/world/terrain';

const keyName = (c: string) => (c ?? '')
  .replace(/^Key/, '').replace(/^Digit/, '').replace(/^Numpad/, 'Num ')
  .replace('ArrowUp', '↑').replace('ArrowDown', '↓').replace('ArrowLeft', '←').replace('ArrowRight', '→')
  .replace('ShiftLeft', 'Shift').replace('ShiftRight', 'R-Shift')
  .replace('ControlLeft', 'Ctrl').replace('ControlRight', 'R-Ctrl')
  .replace('Space', 'Space').replace('Escape', 'Esc');

const Bar = ({ v, c, h = 'h-2.5', bg = 'bg-black/50' }: { v: number; c: string; h?: string; bg?: string }) => (
  <div className={`${bg} ${h} rounded-full overflow-hidden ring-1 ring-white/10 shadow-inner`}>
    <div className="h-full rounded-full transition-[width] duration-150 ease-out" style={{ width: `${Math.max(0, Math.min(1, v)) * 100}%`, background: c }} />
  </div>
);

function WorldOverlay() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const root = ref.current!; const pop: HTMLDivElement[] = [], bars: HTMLDivElement[] = [];
    for (let i = 0; i < 28; i++) {
      const d = document.createElement('div');
      d.className = 'absolute font-black pointer-events-none whitespace-nowrap';
      d.style.textShadow = '0 2px 5px #000, 0 0 8px rgba(0,0,0,0.8)';
      d.style.display = 'none';
      root.appendChild(d); pop.push(d);
    }
    for (let i = 0; i < 12; i++) {
      const d = document.createElement('div'); d.className = 'absolute pointer-events-none'; d.style.display = 'none';
      d.innerHTML = '<div class="n text-[11px] font-bold text-white text-center px-1.5 py-px rounded bg-black/35" style="text-shadow:0 1px 3px #000"></div><div class="mt-0.5 w-24 h-2 bg-black/70 rounded-full overflow-hidden border border-white/25 shadow"><div class="b h-full transition-[width] duration-100"></div></div>';
      root.appendChild(d); bars.push(d);
    }
    const mark = document.createElement('div');
    mark.className = 'absolute pointer-events-none text-red-300 font-black text-2xl';
    mark.style.textShadow = '0 0 10px rgba(255,60,60,0.9), 0 2px 4px #000';
    mark.textContent = '▼';
    mark.style.display = 'none';
    root.appendChild(mark);

    const v = new THREE.Vector3(); let raf = 0, last = performance.now();
    const loop = () => {
      raf = requestAnimationFrame(loop);
      const now = performance.now(), dt = Math.min(0.05, (now - last) / 1000); last = now;
      const cam = rt.camera; const gs = useGame.getState();
      if (!cam || gs.screen !== 'play' || !rt.player) return;
      const W = root.clientWidth, H = root.clientHeight;
      if (!gs.panel) for (let i = popups.length - 1; i >= 0; i--) { popups[i].t += dt; if (popups[i].t > 1.1) popups.splice(i, 1); }
      pop.forEach((el, i) => {
        const p = popups[i]; if (!p) { el.style.display = 'none'; return; }
        v.set(p.x, p.y + p.t * 1.6, p.z).project(cam);
        if (v.z > 1) { el.style.display = 'none'; return; }
        el.style.display = 'block'; el.textContent = p.text; el.style.color = p.color; el.style.fontSize = p.big ? '28px' : '18px';
        el.style.left = `${(v.x * 0.5 + 0.5) * W}px`; el.style.top = `${(-v.y * 0.5 + 0.5) * H}px`; el.style.transform = 'translate(-50%,-50%)'; el.style.opacity = String(Math.min(1, (1.1 - p.t) * 2));
      });
      const P = rt.player; let bi = 0;
      const cand: typeof rt.ents = [];
      for (const e of rt.ents) {
        if (!e.alive || e === P || e.kind === 'npc' || e.kind === 'decoy' || e.kind === 'captive' || e.kind === 'sanct' || e.inCage) continue;
        if (e.kind === 'ally') continue;
        const d = Math.hypot(e.pos.x - P.pos.x, e.pos.z - P.pos.z);
        if (d > 32 && e !== rt.target) continue;
        if (e.kind === 'wild' && e.hp >= e.maxHp && e !== rt.target && !e.ai.aggro) continue;
        cand.push(e);
      }
      cand.sort((a, b) => (a === rt.target ? -1 : b === rt.target ? 1 : 0));
      for (const e of cand) {
        if (bi >= bars.length) break;
        v.set(e.pos.x, e.pos.y + e.height + 0.6, e.pos.z).project(cam);
        if (v.z > 1) continue;
        const el = bars[bi++]; el.style.display = 'block'; el.style.left = `${(v.x * 0.5 + 0.5) * W}px`; el.style.top = `${(-v.y * 0.5 + 0.5) * H}px`; el.style.transform = `translate(-50%,-100%) scale(${e === rt.target ? 1.18 : 0.92})`;
        const hostileCol = e.team === 'order' ? 'linear-gradient(90deg,#fb7185,#ef4444)' : e.ai.aggro ? 'linear-gradient(90deg,#fb923c,#f97316)' : 'linear-gradient(90deg,#4ade80,#22c55e)';
        (el.querySelector('.n') as HTMLElement).textContent = `${e.name}  Lv.${e.level}${e.status ? ' · ' + e.status.toUpperCase() : ''}`;
        const b = el.querySelector('.b') as HTMLElement; b.style.width = `${Math.max(0, e.hp / e.maxHp) * 100}%`; b.style.background = hostileCol;
        if (e === rt.target) {
          v.set(e.pos.x, e.pos.y + e.height + 1.6, e.pos.z).project(cam);
          mark.style.display = 'block'; mark.style.left = `${(v.x * 0.5 + 0.5) * W}px`; mark.style.top = `${(-v.y * 0.5 + 0.5) * H}px`; mark.style.transform = `translate(-50%,-100%) scale(${1 + Math.sin(now / 150) * 0.12})`;
        }
      }
      for (; bi < bars.length; bi++) bars[bi].style.display = 'none';
      if (!rt.target || !rt.target.alive) mark.style.display = 'none';
    };
    loop();
    return () => { cancelAnimationFrame(raf); root.innerHTML = ''; };
  }, []);
  return <div ref={ref} aria-hidden="true" className="absolute inset-0 overflow-hidden pointer-events-none" />;
}

function Minimap() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current!; const g = c.getContext('2d')!; const S = 150, N = 30, R = 150;
    const terr = document.createElement('canvas'); terr.width = N; terr.height = N; const tg = terr.getContext('2d')!;
    let lastT = 0; const col = [0, 0, 0];
    const draw = () => {
      const P = rt.player; const gs = useGame.getState();
      if (!P || gs.screen !== 'play' || gs.panel || gs.dialogue) return;
      const now = performance.now();
      if (now - lastT > 500) {
        lastT = now; const id = tg.createImageData(N, N);
        for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
          const x = P.pos.x + (i / N - 0.5) * 2 * R, z = P.pos.z + (j / N - 0.5) * 2 * R, h = heightAt(x, z);
          if (h < -0.1) { const d = Math.min(1, -h / 25); id.data.set([40 - d * 20, 120 - d * 50, 200 - d * 60, 255], (j * N + i) * 4); }
          else { colorAt(x, z, h, 0, col); id.data.set([col[0] * 255, col[1] * 255, col[2] * 255, 255], (j * N + i) * 4); }
        }
        tg.putImageData(id, 0, 0);
      }
      g.clearRect(0, 0, S, S); g.save(); g.beginPath(); g.arc(S / 2, S / 2, S / 2 - 2, 0, 7); g.clip();
      g.imageSmoothingEnabled = true; g.drawImage(terr, 0, 0, S, S);
      g.fillStyle = 'rgba(0,0,0,0.12)'; g.fillRect(0, 0, S, S);
      const to = (x: number, z: number): [number, number] => [S / 2 + ((x - P.pos.x) / R) * (S / 2), S / 2 + ((z - P.pos.z) / R) * (S / 2)];
      for (const e of rt.ents) {
        if (!e.alive || e === P) continue;
        const [x, y] = to(e.pos.x, e.pos.z); if (Math.hypot(x - S / 2, y - S / 2) > S / 2) continue;
        g.fillStyle = e.team === 'order' ? '#ff4a6a' : e.kind === 'npc' ? '#ffe04a' : e.kind === 'boss' ? '#ff00ff' : e.kind === 'ally' ? '#4aff9a' : e.kind === 'captive' ? '#6ad8ff' : '#ffffff99';
        g.fillRect(x - 1.5, y - 1.5, e.kind === 'boss' ? 6 : 3, e.kind === 'boss' ? 6 : 3);
      }
      g.restore();
      g.strokeStyle = 'rgba(255,255,255,0.55)'; g.lineWidth = 2; g.beginPath(); g.arc(S / 2, S / 2, S / 2 - 2, 0, 7); g.stroke();
      g.save(); g.translate(S / 2, S / 2); g.rotate(-P.yaw + Math.PI); g.fillStyle = '#fff'; g.strokeStyle = 'rgba(0,0,0,0.5)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(0, -7); g.lineTo(5, 5); g.lineTo(-5, 5); g.closePath(); g.fill(); g.stroke(); g.restore();
      g.fillStyle = 'rgba(255,255,255,0.75)'; g.font = 'bold 10px sans-serif'; g.textAlign = 'center'; g.fillText('N', S / 2, 12);
    };
    const iv = setInterval(draw, 100); draw();
    return () => clearInterval(iv);
  }, []);
  return <canvas ref={ref} width={150} height={150} className="rounded-full shadow-xl bg-black/30 ring-2 ring-white/15 w-[clamp(96px,13vw,156px)] h-auto" />;
}

export default function HUD() {
  const touch = useTouchDevice();
  const gs = useGame();
  void gs.hud;
  const p = rt.player; const mon = gs.mons[gs.activeUid];
  const [, setT] = useState(0);
  useEffect(() => { const i = setInterval(() => setT((t) => t + 1), 1000); return () => clearInterval(i); }, []);
  if (!p || !mon) return null;
  const sp = ALL_SPECIES[p.sp];
  const keys = gs.settings.keys;
  const moves = mon.moves;
  const f = MEGA_FORMS[mon.sp];
  const hasStone = !!f && (gs.inv[f.stone] > 0 || (f.yStone && gs.inv[f.yStone] > 0));
  const now = Date.now();
  const notifs = gs.notifs.filter((n) => now - n.t < 4500);
  const team = gs.teamSlots.map((u, i) => ({ slot: i, u, m: u ? gs.mons[u] : null, locked: !!u && !!gs.mons[u]?.orig && !gs.unlocked[u] }));
  const reg = regionAt(p.pos.x, p.pos.z);
  const hh = Math.floor(rt.time), mm = Math.floor((rt.time % 1) * 60);
  const ballId = gs.ballSel; const wk = rt.weather.kind;
  const locked = useUI.getState().locked;
  const hpPct = p.hp / p.maxHp;
  const hpColor = hpPct > 0.5 ? 'linear-gradient(90deg,#4ade80,#a3e635)' : hpPct > 0.25 ? 'linear-gradient(90deg,#facc15,#f59e0b)' : 'linear-gradient(90deg,#f87171,#ef4444)';
  const hintKeys = [
    ['TAB', 'Switch'], ['Q', 'Interact'], ['B', 'Ball'], ['Z', 'Berry'], ['T', 'Target'],
    ['G', 'Mega'], ['Y', 'Evolve'], ['U', 'Dynamax'], ['N', 'Z-Move'], ['L', 'Powers'], ['M', 'Map'], ['J', 'Journal'], ['I', 'Items'], ['P', 'Dex'], ['C', 'Team'], ['Esc', 'Pause'],
  ];
  return (
    <div className={`absolute inset-0 pointer-events-none select-none text-white ${touch ? 'touch-hud' : ''}`}>
      <WorldOverlay />
      {gs.underwater && <div className="absolute inset-0" style={{ background: 'radial-gradient(circle at 50% 40%, rgba(56,189,248,0.12), rgba(2,30,60,0.6))' }} />}
      {gs.flashWhite > 0 && <div className="absolute inset-0 bg-white" style={{ opacity: gs.flashWhite }} />}
      {gs.fade > 0 && <div className="absolute inset-0 bg-black" style={{ opacity: gs.fade, transition: 'opacity 0.8s' }} />}
      {gs.letterbox && <><div className="absolute top-0 inset-x-0 h-[11vh] bg-black/65" /><div className="absolute bottom-0 inset-x-0 h-[11vh] bg-black/65" /></>}
      {p.hp < p.maxHp * 0.25 && p.alive && <div className="absolute inset-0" style={{ boxShadow: 'inset 0 0 140px rgba(239,68,68,0.45)', animation: 'pulseGlow 1.2s ease-in-out infinite' }} />}

      {!gs.letterbox && (
        <>
          <div className="status-card absolute top-3 left-3 w-[min(340px,50vw)] ui-glass rounded-2xl p-3.5 shadow-xl">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="font-black text-lg leading-tight tracking-wide text-shadow-sm truncate">{p.name} <span className="text-sm font-bold text-amber-300">Lv.{mon.level}</span></div>
                <div className="flex gap-1 mt-1 flex-wrap">{p.types.map((t) => <span key={t} className="text-[10px] px-1.5 py-0.5 rounded-full font-bold uppercase shadow" style={{ background: TYPE_COLORS[t] }}>{t}</span>)}</div>
              </div>
            </div>
            <div className="text-[11px] mt-2 flex justify-between text-white/85"><span className="font-semibold">HP</span><span className="tabular-nums">{Math.ceil(p.hp)} / {p.maxHp}</span></div>
            <Bar v={hpPct} c={hpColor} h="h-3.5" />
            <div className="grid grid-cols-2 gap-x-3 gap-y-1 mt-2">
              <div>
                <div className="text-[10px] opacity-75 mb-0.5">ENERGY</div>
                <Bar v={pl.energy / pl.maxEnergy} c="linear-gradient(90deg,#38bdf8,#818cf8)" h="h-2" />
              </div>
              <div>
                <div className="text-[10px] opacity-75 mb-0.5 flex justify-between"><span>EXP</span><span className="tabular-nums">{mon.xp}/{xpNeed(mon.level)}</span></div>
                <Bar v={mon.xp / xpNeed(mon.level)} c="linear-gradient(90deg,#a78bfa,#c084fc)" h="h-2" />
              </div>
            </div>
            {pl.breath < 0.999 && <div className="mt-2"><div className="text-[10px] mb-0.5 text-cyan-200 font-semibold">OXYGEN</div><Bar v={pl.breath} c="linear-gradient(90deg,#67e8f9,#22d3ee)" h="h-2" /></div>}
            {p.status && <div className="mt-2 inline-flex px-2 py-0.5 rounded-md text-xs font-bold uppercase bg-amber-500/20 border border-amber-300/40 text-amber-200">Status: {p.status}</div>}
            {f && (
              <div className="mt-2.5 rounded-xl bg-white/5 border border-white/10 p-2">
                {rt.mega.active ? (
                  <>
                    <div className="text-xs font-black text-fuchsia-300 flex justify-between"><span>{sp.name.toUpperCase()}</span><span>{Math.ceil(rt.mega.t)}s</span></div>
                    <div className="mt-1"><Bar v={rt.mega.t / 60} c="linear-gradient(90deg,#e879f9,#f472b6,#fb923c)" h="h-2.5" /></div>
                  </>
                ) : (
                  <>
                    <div className="text-[10px] opacity-80 flex justify-between gap-2"><span>{mon.sp === 'greninja' ? 'BATTLE BOND' : 'MEGA ENERGY'}</span><span className="text-right">{gs.megaEnergy >= 100 && hasStone ? `Press ${keyName(keys.mega)}${f.y && gs.inv[f.yStone!] ? ` / ${keyName(keys.megaY)}` : ''}` : hasStone ? `${Math.floor(gs.megaEnergy)}%` : 'Need stone'}</span></div>
                    <div className="mt-1"><Bar v={gs.megaEnergy / 100} c={gs.megaEnergy >= 100 ? 'linear-gradient(90deg,#e879f9,#facc15)' : 'linear-gradient(90deg,#a855f7,#c084fc)'} h="h-2" /></div>
                  </>
                )}
              </div>
            )}
            {rt.max.active && (
              <div className="mt-2.5 rounded-xl bg-white/5 border border-fuchsia-300/30 p-2">
                <div className="text-xs font-black text-fuchsia-200 flex justify-between"><span>{rt.max.kind === 'gigantamax' ? 'GIGANTAMAX' : 'DYNAMAX'}</span><span>{Math.ceil(rt.max.t)}s</span></div>
                <div className="mt-1"><Bar v={rt.max.t / 30} c="linear-gradient(90deg,#b46aff,#ffd84a)" h="h-2.5" /></div>
              </div>
            )}
            {gs.powers.max && !rt.max.active && (
              <div className="mt-2">
                <div className="text-[10px] opacity-80 flex justify-between"><span>Z-ENERGY {rt.zCharge >= 100 ? `READY (${keyName(keys.zmove)})` : ''}</span><span className="tabular-nums">{Math.floor(rt.zCharge)}%</span></div>
                <Bar v={rt.zCharge / 100} c={rt.zCharge >= 100 ? 'linear-gradient(90deg,#ffd84a,#ff8a3a)' : 'linear-gradient(90deg,#a855f7,#e879f9)'} h="h-2" />
                {gs.zCrystals.length > 0 && <div className="text-[10px] text-amber-200/80 mt-0.5">Once per battle • Crystals: {gs.zCrystals.length} • {keyName(keys.max)} Dynamax</div>}
              </div>
            )}
          </div>

          <div className="desktop-only absolute top-[min(268px,44vh)] left-3 grid grid-cols-3 gap-1.5 max-md:top-[min(208px,36vh)] max-w-[min(280px,48vw)]">
            {team.map(({ slot, u, m, locked }) => (
              <div key={slot} className={`w-[clamp(54px,7.2vw,80px)] rounded-xl px-1.5 py-1.5 border text-[10px] backdrop-blur-sm shadow ${u && u === gs.activeUid ? 'bg-amber-500/25 border-amber-300/70 ring-1 ring-amber-200/30' : 'bg-slate-900/55 border-white/10'} ${locked ? 'opacity-45' : ''}`}>
                <div className="font-bold truncate text-shadow-sm">{locked ? '???' : m ? ALL_SPECIES[m.sp].name : slot < 4 ? '???' : 'Empty'}</div>
                {m && !locked ? <Bar v={m.hp / maxHpOf(m)} c="#4ade80" h="h-1.5" /> : <div className="h-1.5" />}
                <div className="opacity-75 mt-0.5 flex justify-between"><span>{locked ? 'Locked' : m ? `Lv.${m.level}` : slot < 4 ? 'Locked' : 'Flex'}</span><span>{slot + 1}</span></div>
              </div>
            ))}
          </div>

          <div className="region-card absolute top-3 right-3 flex flex-col items-end gap-1.5">
            {!touch && <Minimap />}
            <div className="ui-glass rounded-xl px-3 py-1.5 text-xs text-right min-w-[150px]">
              <div className="font-bold text-shadow-sm" style={{ color: reg.color }}>{reg.name}</div>
              <div className="opacity-85">{String(hh).padStart(2, '0')}:{String(mm).padStart(2, '0')} · {wk === 'clear' ? (rt.time > 19.5 || rt.time < 5 ? 'Night' : 'Clear') : wk.charAt(0).toUpperCase() + wk.slice(1)}{rt.fps ? ` · ${Math.round(rt.fps)} fps` : ''}</div>
            </div>
            <div className="desktop-only ui-glass rounded-xl px-3 py-1.5 text-xs flex gap-2 items-center">
              <span className="text-amber-300 font-bold">Coins {gs.coins}</span>
              <span className="opacity-40">|</span>
              <span style={{ color: ITEMS[ballId].color }} className="font-semibold">{ITEMS[ballId].name} ×{gs.inv[ballId] ?? 0}</span>
              <span className="opacity-40">|</span>
              <span className="text-sky-300">Berry ×{gs.inv.berry ?? 0}</span>
            </div>
          </div>

          <div className="desktop-only absolute bottom-[4.2rem] left-1/2 -translate-x-1/2 flex items-end gap-2.5">
            {[0, 1, 2, 3].map((i) => {
              const id = moves[i]; const mv = id ? MOVES[id] : null; const cd = id ? Math.max(0, p.cd[id] ?? 0) : 0; const k = mv ? cd / (mv.cd || 1) : 0;
              const noE = mv ? pl.energy < (mv.cost ?? 0) : false;
              const ready = !!mv && cd <= 0 && !noE;
              const isUlt = i === 3;
              const accent = mv ? TYPE_COLORS[mv.type] : '#64748b';
              const role = mv ? (mv.kind === 'self' ? 'BUFF' : mv.kind === 'dash' ? 'RUSH' : mv.kind === 'aoe' ? 'BURST' : mv.kind === 'line' ? 'BEAM' : mv.kind === 'stream' ? 'STREAM' : mv.kind === 'multi' ? 'STORM' : mv.kind === 'projectile' ? 'SHOT' : 'STRIKE') : '';
              const tip = mv ? `${mv.name} - ${mv.type.toUpperCase()} ${role}${mv.ult ? ' ULTIMATE' : ''}\n${mv.power ? 'Power ' + mv.power : mv.fixed ? 'Fixed damage' : 'Utility'} | CD ${mv.cd}s | Cost ${mv.cost ?? 0}${mv.status ? ' | ' + mv.status.s.toUpperCase() + ' ' + Math.round(mv.status.p * 100) + '%' : ''}${mv.heal ? ' | Heal ' + Math.round(mv.heal * 100) + '%' : ''}${mv.crit ? ' | Crit ' + Math.round(mv.crit * 100) + '%' : ''}\n${mv.desc}` : (isUlt ? 'Ultimate slot unlocks with your final moveset' : 'Empty move slot');
              return (
                <div
                  key={i}
                  title={tip}
                  className={`group relative ${isUlt ? 'w-[96px] h-[104px] -mb-1' : 'w-[84px] h-[96px]'} rounded-2xl border overflow-hidden backdrop-blur-md shadow-lg transition-all duration-150 ${!mv ? 'opacity-45' : 'hover:-translate-y-0.5'} ${ready ? 'scale-[1.02]' : ''}`}
                  style={{
                    borderColor: mv ? accent : 'rgba(255,255,255,0.2)',
                    background: 'linear-gradient(180deg, rgba(15,23,42,0.92), rgba(15,23,42,0.68))',
                    boxShadow: ready ? `0 0 0 1px ${accent}99, 0 0 22px ${accent}33, 0 10px 26px rgba(0,0,0,0.38)` : '0 8px 20px rgba(0,0,0,0.28)',
                  }}
                >
                  {mv && <div className="absolute inset-0" style={{ background: `radial-gradient(circle at 50% 115%, ${accent}66, transparent 62%), linear-gradient(180deg, ${accent}22, transparent 45%)`, opacity: ready ? 0.95 : 0.55 }} />}
                  {ready && <div className="absolute inset-0 pointer-events-none" style={{ boxShadow: `inset 0 0 0 1px ${accent}55` }} />}
                  <div className="absolute top-1 left-1.5 text-[10px] font-black bg-black/55 border border-white/15 rounded px-1.5 py-px z-10">{keyName(keys['move' + (i + 1)])}</div>
                  <div className="absolute top-1 right-1.5 z-10 flex flex-col items-end gap-0.5">
                    {mv?.ult && <div className="text-[9px] text-amber-200 font-black tracking-wide px-1 rounded bg-amber-500/20 border border-amber-300/30">ULT</div>}
                    {mv && <div className="text-[8px] font-black px-1 rounded bg-black/40 border border-white/10" style={{ color: accent }}>{role}</div>}
                  </div>
                  <div className="absolute inset-x-1.5 top-6 z-10 flex justify-between items-center text-[9px] font-bold text-white/85">
                    {mv ? <span className="px-1 py-px rounded bg-black/35 uppercase" style={{ color: accent }}>{mv.type}</span> : <span />}
                    {mv && <span className="px-1 py-px rounded bg-cyan-500/15 text-cyan-100 border border-cyan-300/20">E {mv.cost ?? 0}</span>}
                  </div>
                  <div className="absolute inset-x-1.5 bottom-1.5 z-10 text-center">
                    <div className="text-[11px] leading-tight font-black text-shadow-sm line-clamp-2">{mv ? mv.name : isUlt ? 'Ultimate' : 'Empty'}</div>
                    {mv && <div className="mt-1 flex items-center justify-center gap-1 text-[9px] font-bold">
                      <span className="px-1 rounded bg-white/10">{mv.fixed ? 'FXD' : mv.power ? mv.power : '--'} {mv.fixed ? '' : mv.power ? 'PW' : ''}</span>
                      <span className="px-1 rounded bg-white/10">{mv.cd}s</span>
                    </div>}
                    {mv?.status && <div className="mt-0.5 text-[9px] font-bold uppercase" style={{ color: accent }}>{mv.status.s} {Math.round(mv.status.p * 100)}%</div>}
                    {mv && !mv.status && mv.heal ? <div className="mt-0.5 text-[9px] font-bold text-emerald-300">DRAIN {Math.round(mv.heal * 100)}%</div> : null}
                  </div>
                  {cd > 0 && (
                    <div className="absolute inset-0 bg-slate-950/50 flex flex-col justify-end z-20">
                      <div className="absolute inset-x-0 bottom-0 bg-slate-950/75" style={{ height: `${k * 100}%` }} />
                      <div className="relative text-center text-base font-black pb-3 text-shadow-sm">{cd.toFixed(1)}</div>
                    </div>
                  )}
                  {noE && cd <= 0 && <div className="absolute inset-0 bg-blue-900/45 z-20 flex items-center justify-center text-[10px] font-black text-cyan-100">LOW ENERGY</div>}
                </div>
              );
            })}
          </div>

          <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none">
            <div className="relative w-6 h-6">
              <div className="absolute left-1/2 top-0 bottom-0 w-px bg-white/70 -translate-x-1/2" />
              <div className="absolute top-1/2 left-0 right-0 h-px bg-white/70 -translate-y-1/2" />
              <div className="absolute left-1/2 top-1/2 w-1.5 h-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white/90 shadow" />
            </div>
          </div>

          {gs.prompt && !gs.dialogue && (
            <div className="absolute bottom-[138px] left-1/2 -translate-x-1/2 px-5 py-2.5 rounded-2xl ui-glass border-amber-300/40 text-amber-50 font-bold shadow-xl text-center" style={{ animation: 'floaty 2.2s ease-in-out infinite' }}>
              {gs.prompt}
            </div>
          )}

          {rt.underwaterZone && !gs.dialogue && (
            <div className="absolute top-[124px] left-1/2 -translate-x-1/2 px-4 py-1.5 rounded-xl ui-glass border-sky-300/40 text-sky-100 font-black text-xs tracking-widest uppercase">
              Underwater • {rt.underwaterZone.replace('u_', '').replace(/_/g, ' ')}
            </div>
          )}
          {rt.challenge && !gs.dialogue && (
            <div className="absolute top-[156px] left-1/2 -translate-x-1/2 px-4 py-1.5 rounded-xl ui-glass border-orange-300/40 text-orange-100 font-black text-xs tracking-widest uppercase">
              Challenge in progress • Defeat the opponent
            </div>
          )}

          {rt.fishing && !gs.dialogue && (
            <div className="absolute bottom-[196px] left-1/2 -translate-x-1/2 px-6 py-3 rounded-2xl ui-glass border-sky-300/50 text-sky-50 font-black text-center shadow-xl" style={{ borderColor: rt.fishing.state === 'bite' ? '#ffe04a' : undefined, animation: 'popin .18s ease-out both' }}>
              {rt.fishing.state === 'bite' ? 'BITE! Press Q to reel in' : 'Fishing... wait for the bite'}
            </div>
          )}

          {gs.bossBar && (
            <div className="absolute top-4 left-1/2 -translate-x-1/2 w-[min(520px,90vw)] ui-glass rounded-2xl px-4 py-2.5">
              <div className="text-center font-black tracking-[0.22em] text-sm uppercase text-shadow">{gs.bossBar.name}</div>
              <div className="mt-1.5 h-4 rounded-full bg-black/70 border border-white/25 overflow-hidden relative">
                <div className="h-full transition-[width] duration-150" style={{ width: `${(gs.bossBar.hp / gs.bossBar.max) * 100}%`, background: gs.bossBar.shield ? 'linear-gradient(90deg,#60a5fa,#a5f3fc)' : 'linear-gradient(90deg,#dc2626,#f97316,#fbbf24)' }} />
              </div>
              {gs.bossBar.note && <div className="text-center text-xs mt-1.5 text-cyan-100 font-bold text-shadow-sm">{gs.bossBar.note}</div>}
            </div>
          )}

          {gs.siegeBar && (
            <div className="absolute top-[98px] left-1/2 -translate-x-1/2 w-[min(420px,88vw)] ui-glass rounded-xl px-4 py-2">
              <div className="text-center text-xs font-black tracking-widest text-emerald-200">DEFEND THE SANCTUARY · {gs.siegeBar.text}</div>
              <div className="mt-1 h-3 rounded-full bg-black/70 border border-emerald-200/40 overflow-hidden"><div className="h-full transition-[width] duration-150" style={{ width: `${gs.siegeBar.integrity}%`, background: gs.siegeBar.integrity > 40 ? 'linear-gradient(90deg,#34d399,#a7f3d0)' : 'linear-gradient(90deg,#ef4444,#f87171)' }} /></div>
              <div className="text-center text-[10px] opacity-80 mt-0.5">Dome integrity {Math.round(gs.siegeBar.integrity)}%</div>
            </div>
          )}

          {gs.ringHud && <div className="absolute top-24 left-1/2 -translate-x-1/2 px-4 py-1.5 rounded-xl ui-glass border-sky-300/40 font-black text-sky-100 text-shadow-sm">{gs.ringHud}</div>}

          {gs.capture && now - gs.capture.t < 3500 && (
            <div className="absolute top-[30%] left-1/2 -translate-x-1/2 px-6 py-3 rounded-2xl ui-glass text-3xl font-black text-center text-amber-100 text-shadow-lg" style={{ animation: 'popin .2s ease-out both' }}>
              {gs.capture.text}
            </div>
          )}

          {gs.banner && now - gs.banner.t < 4200 && (
            <div className="absolute top-[21%] inset-x-0 text-center pointer-events-none" style={{ animation: 'fadeinout 4.2s ease both' }}>
              <div className="inline-block px-8 py-3 rounded-3xl bg-black/25 backdrop-blur-sm border border-white/10">
                <div className="text-4xl sm:text-5xl font-black tracking-[0.16em] uppercase text-shadow-lg" style={{ background: 'linear-gradient(180deg,#fff7d6,#ffd166)', WebkitBackgroundClip: 'text', color: 'transparent' }}>{gs.banner.text}</div>
                {gs.banner.sub && <div className="mt-2 text-base sm:text-lg text-amber-50 tracking-wide text-shadow">{gs.banner.sub}</div>}
              </div>
            </div>
          )}

          <div aria-live="polite" className="absolute right-3 top-[300px] flex flex-col gap-1.5 items-end w-[min(360px,46vw)]">
            {notifs.map((n) => (
              <div
                key={n.id}
                className="px-3.5 py-2 rounded-xl text-sm font-semibold border backdrop-blur-md shadow-lg text-shadow-sm"
                style={{
                  animation: 'slidein .28s ease both',
                  background: n.kind === 'warn' ? 'rgba(127,29,29,.82)' : n.kind === 'evo' ? 'rgba(88,28,135,.85)' : n.kind === 'quest' ? 'rgba(30,64,175,.85)' : n.kind === 'discover' ? 'rgba(6,95,70,.85)' : n.kind === 'capture' ? 'rgba(157,23,77,.85)' : 'rgba(15,23,42,.82)',
                  borderColor: 'rgba(255,255,255,.22)',
                }}
              >
                {n.text}
              </div>
            ))}
          </div>

          <div className="desktop-only absolute bottom-1.5 left-1/2 -translate-x-1/2 w-[min(1100px,96vw)]">
            <div className="flex flex-wrap justify-center gap-1.5 px-2">
              {hintKeys.map(([k, label]) => (
                <span key={k + label} className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-black/35 border border-white/10 text-[10px] text-white/75 backdrop-blur-sm">
                  <span className="font-black text-amber-200">{k}</span><span>{label}</span>
                </span>
              ))}
            </div>
          </div>
        </>
      )}

      <Wheel />
      {!touch && !locked && !gs.panel && !gs.dialogue && rt.playing && (
        <div className="absolute inset-0 flex items-center justify-center bg-black/35 pointer-events-auto cursor-pointer backdrop-blur-[1px]" onClick={() => document.querySelector('canvas')?.requestPointerLock?.()}>
          <div className="px-7 py-4 rounded-2xl ui-glass border-white/25 font-black text-xl tracking-wide text-shadow" style={{ animation: 'popin .2s ease-out both' }}>Click to take control</div>
        </div>
      )}
      <DialogueBox />
    </div>
  );
}

function Wheel() {
  const ui = useUI(); const gs = useGame();
  if (!ui.wheel) return null;
  const pos = [[0, -170], [150, -85], [150, 85], [0, 170], [-150, 85], [-150, -85]];
  return (
    <div className="absolute inset-0 flex items-center justify-center bg-black/40 backdrop-blur-[2px]">
      <div className="relative w-[520px] h-[520px] max-w-[92vw] max-h-[92vw]">
        <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 text-center text-xs text-white/80 bg-black/30 rounded-xl px-3 py-2 border border-white/10">
          Move mouse<br />release TAB
        </div>
        {gs.teamSlots.map((uid, i) => {
          const m = uid ? gs.mons[uid] : null; const sp = m ? ALL_SPECIES[m.sp] : null;
          const locked = !!m?.orig && !gs.unlocked[m.uid];
          const selected = ui.sel === i;
          return (
            <div
              key={i}
              className={`absolute w-[136px] rounded-2xl border p-2.5 text-center transition-all duration-150 ${selected ? 'scale-110 bg-amber-500/35 border-amber-200 shadow-[0_0_24px_rgba(251,191,36,0.35)]' : 'bg-slate-900/85 border-white/20'} ${!m || locked ? 'opacity-45' : ''}`}
              style={{ left: 260 + pos[i][0] - 68, top: 260 + pos[i][1] - 48 }}
            >
              <div className="w-10 h-10 rounded-full mx-auto mb-1 ring-2 ring-white/20" style={{ background: sp ? `radial-gradient(circle at 30% 30%, #fff, ${TYPE_COLORS[sp.types[0]]})` : '#334155' }} />
              <div className="font-black text-sm text-shadow-sm">{locked ? 'Not yet found' : sp ? sp.name : i < 4 ? 'Locked' : 'Empty Slot'}</div>
              <div className="text-[10px] opacity-70">{locked ? 'Rescue first' : i < 4 ? 'Original' : 'Flexible'}</div>
              {m && !locked && (
                <>
                  <div className="text-[10px] mt-0.5">Lv.{m.level} · {Math.ceil(m.hp)}/{maxHpOf(m)}</div>
                  <div className="mt-1"><Bar v={m.hp / maxHpOf(m)} c="#4ade80" h="h-1.5" /></div>
                </>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function DialogueBox() {
  const d = useGame((s) => s.dialogue); const adv = useGame((s) => s.advance);
  if (!d) return null;
  const l = d.lines[d.i];
  return (
    <div className="absolute inset-x-0 bottom-6 flex justify-center pointer-events-auto px-4" onClick={adv}>
      <div className="max-w-3xl w-full rounded-2xl ui-glass border-amber-200/30 p-5 shadow-2xl cursor-pointer" style={{ animation: 'slideup .2s ease-out both' }}>
        <div className="flex items-center gap-2 mb-1">
          <div className="w-2 h-2 rounded-full bg-amber-300" />
          <div className="text-amber-300 font-black tracking-wide">{l.who}</div>
        </div>
        <div className="text-lg leading-relaxed text-white/95">{l.text}</div>
        <div className="text-right text-xs opacity-60 mt-3">{d.i + 1}/{d.lines.length} · Click / Space to continue</div>
      </div>
    </div>
  );
}
