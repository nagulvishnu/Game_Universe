import { useState } from 'react';
import { ITEMS, SPECIES, TYPE_COLOR, TYPE_ICON, burstMoveOf, isPhysical, maxHp, movesOf, rootOf, stoneName, typeMult, xpNeed } from '../game/data';
import type { Game } from '../game/engine';
import { HpBar, MonAvatar, TypePill } from './common';

export function BattlePanel({ g }: { g: Game }) {
  const [sub, setSub] = useState<'none' | 'bag' | 'team'>('none');
  const b = g.battle!;
  const pm = g.activePlayer(), em = g.activeEnemy();
  const pSp = SPECIES[pm.sp], eSp = SPECIES[em.sp];
  const moves = movesOf(pm);
  const burstMv = burstMoveOf(pm);
  const canMega = g.canMega();
  const canBurst = g.canBurst();
  const root = rootOf(pm.sp);
  const heldDef = pm.item ? ITEMS[pm.item] : undefined;

  const orbs = ['orb', 'great', 'ultra'].filter((k) => (g.p.bag[k] || 0) > 0);
  const meds = ['potion', 'super', 'hyper', 'revive'].filter((k) => (g.p.bag[k] || 0) > 0);

  return (
    <div className="pointer-events-none absolute inset-0 flex flex-col justify-between p-2.5 sm:p-4">
      {/* Top row: enemy status */}
      <div className="flex items-start justify-between gap-2">
        <div className="card-ui pointer-events-auto rounded-2xl px-3.5 py-2.5 w-64 sm:w-76">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="font-extrabold text-base sm:text-lg truncate">{eSp.name}</span>
              {b.eMega && <span className="text-xs px-1.5 py-0.5 rounded bg-pink-500 font-bold">MEGA</span>}
              {em.item && <span title={ITEMS[em.item]?.name}>{ITEMS[em.item]?.icon}</span>}
              {g.p.caught[em.sp] && b.kind === 'wild' && <span title="Already caught" className="text-xs">🔴</span>}
            </div>
            <span className="text-xs font-bold text-amber-300 shrink-0">Lv.{em.level}</span>
          </div>
          <div className="flex gap-1 my-1">{eSp.types.map((t) => <TypePill key={t} t={t} small />)}</div>
          <HpBar hp={em.hp} max={maxHp(em)} tall />
          <div className="flex items-center justify-between mt-1 text-[11px] text-white/75">
            <span>{b.kind === 'wild' ? 'Wild Monster' : b.trainer?.name}</span>
            <div className="flex gap-1">
              {b.enemy.map((m, i) => (
                <span key={i} className={`w-2.5 h-2.5 rounded-full border border-black/50 ${m.hp > 0 ? 'bg-red-400' : 'bg-slate-600'}`} />
              ))}
            </div>
          </div>
        </div>

        {/* Player status card */}
        <div className="card-ui pointer-events-auto rounded-2xl px-3.5 py-2.5 w-68 sm:w-84">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="font-extrabold text-base sm:text-lg truncate">{pSp.name}</span>
              {b.pMega && <span className="text-xs px-1.5 py-0.5 rounded bg-pink-500 font-bold">MEGA</span>}
              {heldDef && <span title={`${heldDef.name}: ${heldDef.desc}`} className="text-sm">{heldDef.icon}</span>}
            </div>
            <span className="text-xs font-bold text-amber-300 shrink-0">Lv.{pm.level}</span>
          </div>
          <div className="flex gap-1 my-1">{pSp.types.map((t) => <TypePill key={t} t={t} small />)}</div>
          <HpBar hp={pm.hp} max={maxHp(pm)} tall />
          <div className="flex justify-between text-[11px] text-white/80 mt-0.5">
            <span>HP {pm.hp}/{maxHp(pm)}</span>
            <div className="flex gap-1 items-center">
              {g.p.team.map((m, i) => (
                <span key={m.uid} className={`w-2.5 h-2.5 rounded-full border border-black/50 ${i === b.pIdx ? 'ring-2 ring-amber-300' : ''} ${m.hp > 0 ? 'bg-emerald-400' : 'bg-slate-600'}`} />
              ))}
            </div>
          </div>
          {/* EXP + Synergy Overdrive Bars */}
          <div className="grid grid-cols-2 gap-1.5 mt-1.5">
            <div>
              <div className="flex justify-between text-[9px] text-sky-200/80 font-bold mb-0.5">
                <span>EXP</span><span>{Math.floor((pm.xp / xpNeed(pm.level)) * 100)}%</span>
              </div>
              <div className="w-full h-1.5 rounded-full bg-black/50 overflow-hidden">
                <div style={{ width: `${Math.min(100, (pm.xp / xpNeed(pm.level)) * 100)}%` }} className="h-full bg-sky-400 transition-[width] duration-300" />
              </div>
            </div>
            <div>
              <div className="flex justify-between text-[9px] text-amber-300 font-bold mb-0.5">
                <span>⚡ SYNERGY</span><span>{Math.round(b.synergy)}%</span>
              </div>
              <div className="w-full h-1.5 rounded-full bg-black/50 overflow-hidden">
                <div
                  style={{ width: `${Math.min(100, b.synergy)}%` }}
                  className={`h-full transition-[width] duration-300 ${b.synergy >= 100 ? 'bg-amber-300 animate-pulse' : 'bg-amber-500'}`}
                />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom dock: log + command grid */}
      <div className="pointer-events-auto card-ui rounded-2xl p-2.5 sm:p-3.5 max-w-4xl w-full mx-auto">
        <div className="flex items-center justify-between gap-2 mb-2 px-1">
          <p className="text-sm sm:text-base font-semibold text-amber-100 min-h-[1.4em]">{b.log}</p>
          {sub !== 'none' && (
            <button onClick={() => setSub('none')} className="btn-game px-3 py-1 rounded-lg bg-slate-700 text-xs font-bold shrink-0">← Back</button>
          )}
        </div>

        {sub === 'none' && (
          <div className="grid grid-cols-1 md:grid-cols-12 gap-2">
            {/* 4 moves */}
            <div className="md:col-span-7 grid grid-cols-2 gap-2">
              {moves.map((mv, idx) => {
                const eff = typeMult(mv.type, eSp.types);
                const stab = pSp.types.includes(mv.type);
                const relicBoost = heldDef?.boostTypes?.includes(mv.type);
                const tag = eff === 0 ? 'NO EFFECT' : eff >= 2 ? `SUPER ×${eff}` : eff < 1 ? 'WEAK' : stab ? 'STAB' : '';
                return (
                  <button
                    key={mv.id}
                    disabled={!b.menu}
                    onClick={() => g.act({ t: 'move', move: mv })}
                    style={{ background: TYPE_COLOR[mv.type] }}
                    className="btn-game rounded-xl px-2.5 py-2 text-left text-slate-950 relative overflow-hidden"
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="font-extrabold text-sm sm:text-base leading-tight truncate">
                        <span className="mr-1">{TYPE_ICON[mv.type]}</span>{mv.name}
                      </span>
                      <span className="text-[10px] font-black bg-black/20 px-1.5 py-0.5 rounded">{idx + 1}</span>
                    </div>
                    <div className="flex items-center justify-between text-[11px] font-bold mt-0.5 opacity-90">
                      <span>{isPhysical(mv.type) ? '⚔️' : '✨'} PWR {mv.power}{relicBoost ? ` ${heldDef?.icon}+25%` : ''}</span>
                      {tag && <span className={`px-1.5 rounded text-[10px] ${eff >= 2 ? 'bg-emerald-950 text-emerald-200' : eff < 1 ? 'bg-black/35 text-white' : 'bg-white/40'}`}>{tag}</span>}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Right actions: Burst + Mega + Bag + Team + Run */}
            <div className="md:col-span-5 grid grid-cols-2 gap-2">
              <button
                disabled={!canBurst}
                onClick={() => g.act({ t: 'burst' })}
                title={`${burstMv.name} (PWR 120 + 18% Heal) — Charges to 100% in combat`}
                className={`btn-game rounded-xl px-2.5 py-2 font-extrabold text-xs sm:text-sm text-slate-950 ${canBurst ? 'burst-btn' : 'bg-slate-700 text-white/60'}`}
              >
                {canBurst ? `⚡ ${burstMv.name} [Q]` : `⚡ Burst ${Math.round(b.synergy)}%`}
              </button>
              <button
                disabled={!b.menu || !canMega}
                onClick={() => g.act({ t: 'mega' })}
                title={g.p.stones[root] ? `Activate ${stoneName(root)}!` : `Find or buy ${stoneName(root)} at a Mart`}
                className={`btn-game rounded-xl px-2.5 py-2 font-extrabold text-xs sm:text-sm text-slate-950 ${canMega ? 'mega-btn' : 'bg-slate-700 text-white/60'}`}
              >
                {b.pMega ? '✨ MEGA ACTIVE' : canMega ? '✨ MEGA [E]' : '✨ Mega Stone'}
              </button>
              <button disabled={!b.menu} onClick={() => setSub('bag')} className="btn-game rounded-xl px-3 py-2 bg-amber-400 text-slate-950 font-extrabold text-sm">🎒 Bag / Catch</button>
              <button disabled={!b.menu} onClick={() => setSub('team')} className="btn-game rounded-xl px-3 py-2 bg-sky-400 text-slate-950 font-extrabold text-sm">🐾 Switch</button>
              <button disabled={!b.menu || b.kind !== 'wild'} onClick={() => g.act({ t: 'run' })} className="col-span-2 btn-game rounded-xl px-3 py-1.5 bg-slate-300 text-slate-950 font-extrabold text-xs sm:text-sm">🏃 Run Away</button>
            </div>
          </div>
        )}

        {sub === 'bag' && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 max-h-44 overflow-y-auto">
            {b.kind === 'wild' && orbs.map((id) => (
              <button key={id} onClick={() => { setSub('none'); g.act({ t: 'item', id }); }} className="btn-game rounded-xl p-2 bg-rose-500 text-white text-left">
                <div className="font-extrabold text-sm">{ITEMS[id].icon} {ITEMS[id].name} ×{g.p.bag[id]}</div>
                <div className="text-[11px] opacity-90">{ITEMS[id].desc}</div>
              </button>
            ))}
            {meds.map((id) => (
              <button key={id} onClick={() => { setSub('none'); g.act({ t: 'item', id, target: b.pIdx }); }} className="btn-game rounded-xl p-2 bg-emerald-500 text-slate-950 text-left">
                <div className="font-extrabold text-sm">{ITEMS[id].icon} {ITEMS[id].name} ×{g.p.bag[id]}</div>
                <div className="text-[11px] opacity-90">Use on {pSp.name}</div>
              </button>
            ))}
            {orbs.length === 0 && meds.length === 0 && <div className="col-span-4 text-center text-white/70 py-4 text-sm">No usable battle items in your Bag!</div>}
          </div>
        )}

        {sub === 'team' && (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-48 overflow-y-auto">
            {g.p.team.map((m, i) => {
              const sp = SPECIES[m.sp];
              return (
                <button
                  key={m.uid}
                  disabled={i === b.pIdx || m.hp <= 0}
                  onClick={() => { setSub('none'); g.act({ t: 'switch', idx: i }); }}
                  className="btn-game rounded-xl p-2 bg-slate-800 text-white flex items-center gap-2 text-left"
                >
                  <MonAvatar sp={m.sp} size={44} item={m.item} />
                  <div className="min-w-0 flex-1">
                    <div className="font-bold text-xs truncate">{sp.name} <span className="text-amber-300">Lv.{m.level}</span></div>
                    <HpBar hp={m.hp} max={maxHp(m)} />
                    <div className="text-[10px] text-white/70">{m.hp}/{maxHp(m)} HP</div>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
