import { useState } from 'react';
import {
  ITEMS, REGIONS, SHOP_CONSUMABLES, SHOP_HELD, SPECIES, STONE_PRICE, TYPE_COLOR, TYPE_ICON,
  burstMoveOf, calcStats, maxHp, movesOf, rootOf, stoneName, weaknessesOf, xpNeed, type Mon,
} from '../game/data';
import type { Game } from '../game/engine';
import { HpBar, MonAvatar, TypePill } from './common';

function Shell({ title, sub, onClose, children }: { title: string; sub?: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div className="absolute inset-0 bg-black/65 backdrop-blur-sm flex items-center justify-center p-3 z-30" onClick={onClose}>
      <div className="card-ui rounded-3xl w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-white/15 bg-black/25">
          <div>
            <h2 className="font-extrabold text-lg sm:text-xl tracking-wide">{title}</h2>
            {sub && <p className="text-xs text-white/70">{sub}</p>}
          </div>
          <button onClick={onClose} className="btn-game px-3 py-1 rounded-xl bg-rose-500 font-bold text-sm">✕ Close</button>
        </div>
        <div className="p-4 overflow-y-auto flex-1">{children}</div>
      </div>
    </div>
  );
}

// ---------- TEAM / BOX / SYNERGY / CHRONICLE & DEX ----------
export function TeamMenu({ g, onClose }: { g: Game; onClose: () => void }) {
  const [tab, setTab] = useState<'party' | 'box' | 'synergy' | 'chronicle'>('party');
  const [sel, setSel] = useState<number | null>(null);
  const heldIds = Object.keys(g.p.bag).filter((k) => ITEMS[k]?.kind === 'held' && g.p.bag[k] > 0);
  const allSpecies = Object.values(SPECIES);
  const caughtCount = Object.keys(g.p.caught).length;
  const seenCount = Object.keys(g.p.seen).length;

  const renderCard = (m: Mon, idx: number) => {
    const sp = SPECIES[m.sp];
    const st = calcStats(m);
    const hasStone = !!g.p.stones[rootOf(m.sp)];
    const burst = burstMoveOf(m);
    return (
      <div key={m.uid} className={`rounded-2xl p-3 bg-white/5 border ${sel === idx ? 'border-amber-300 ring-2 ring-amber-300' : 'border-white/15'}`}>
        <div className="flex items-center gap-3">
          <MonAvatar sp={m.sp} size={68} mega={hasStone} item={m.item} />
          <div className="flex-1 min-w-0">
            <div className="flex items-center justify-between gap-1">
              <span className="font-extrabold text-base truncate">{idx === 0 ? '★ ' : ''}{sp.name}</span>
              <span className="text-xs font-bold text-amber-300">Lv.{m.level}</span>
            </div>
            <div className="flex flex-wrap gap-1 my-1">
              {sp.types.map((t) => <TypePill key={t} t={t} small />)}
              {hasStone && <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-pink-500/80 font-bold">✨ Mega</span>}
            </div>
            <HpBar hp={m.hp} max={st.hp} />
            <div className="flex justify-between text-[11px] text-white/75 mt-0.5">
              <span>HP {m.hp}/{st.hp}</span>
              <span>EXP {m.xp}/{xpNeed(m.level)}</span>
            </div>
          </div>
        </div>
        <div className="grid grid-cols-5 gap-1 text-center text-[10px] bg-black/30 rounded-lg p-1.5 mt-2">
          <div><div className="text-white/60">ATK</div><div className="font-bold">{st.atk}</div></div>
          <div><div className="text-white/60">DEF</div><div className="font-bold">{st.def}</div></div>
          <div><div className="text-white/60">SPA</div><div className="font-bold">{st.spa}</div></div>
          <div><div className="text-white/60">SPD</div><div className="font-bold">{st.spd}</div></div>
          <div><div className="text-white/60">SPE</div><div className="font-bold">{st.spe}</div></div>
        </div>
        <div className="flex flex-wrap gap-1 mt-2">
          {movesOf(m).map((mv) => (
            <span key={mv.id} style={{ background: TYPE_COLOR[mv.type] }} className="text-[10px] font-bold text-slate-950 px-2 py-0.5 rounded-md">
              {mv.name} ({mv.power})
            </span>
          ))}
          <span className="text-[10px] font-bold text-amber-200 bg-amber-500/25 border border-amber-400/40 px-2 py-0.5 rounded-md">
            ⚡ {burst.name}
          </span>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-1.5 mt-2.5 pt-2 border-t border-white/10 text-xs">
          {m.item ? (
            <button onClick={() => g.unequip(m)} className="px-2 py-1 rounded-lg bg-indigo-500/40 border border-indigo-300/40 font-semibold">
              {ITEMS[m.item].icon} {ITEMS[m.item].name} ✕
            </button>
          ) : heldIds.length > 0 ? (
            <select
              defaultValue=""
              onChange={(e) => { if (e.target.value) g.useBagItem(e.target.value, idx); e.target.value = ''; }}
              className="bg-slate-800 border border-white/25 rounded-lg px-2 py-1 text-xs"
            >
              <option value="">+ Equip Weapon / Relic…</option>
              {heldIds.map((id) => <option key={id} value={id}>{ITEMS[id].icon} {ITEMS[id].name} (×{g.p.bag[id]})</option>)}
            </select>
          ) : <span className="text-white/45">No weapon/relic held</span>}

          <div className="flex gap-1">
            {idx > 0 && <button onClick={() => g.swapTeam(idx, 0)} className="btn-game px-2 py-1 rounded-lg bg-amber-400 text-slate-950 font-bold">Lead</button>}
            <button
              onClick={() => { if (sel === null) setSel(idx); else { if (sel !== idx) g.swapTeam(sel, idx); setSel(null); } }}
              className="btn-game px-2 py-1 rounded-lg bg-slate-600 font-bold"
            >{sel === idx ? 'Cancel' : sel !== null ? 'Swap Here' : 'Move'}</button>
            <button onClick={() => g.toBox(idx)} className="btn-game px-2 py-1 rounded-lg bg-slate-700 font-bold">Box →</button>
          </div>
        </div>
      </div>
    );
  };

  // synergy computation
  const covered = new Set<string>();
  for (const m of g.p.team) for (const t of SPECIES[m.sp].types) covered.add(t);
  const weakCount: Record<string, number> = {};
  for (const m of g.p.team) for (const w of weaknessesOf(SPECIES[m.sp].types)) weakCount[w] = (weakCount[w] || 0) + 1;

  return (
    <Shell title="Monster Team & Chronicle" sub={`Party ${g.p.team.length}/6 • Storage ${g.p.box.length} • Dex ${caughtCount}/${allSpecies.length}`} onClose={onClose}>
      <div className="flex flex-wrap gap-2 mb-3">
        {(['party', 'box', 'synergy', 'chronicle'] as const).map((k) => (
          <button key={k} onClick={() => setTab(k)} className={`btn-game px-3.5 py-1.5 rounded-xl font-bold text-xs sm:text-sm ${tab === k ? 'bg-amber-400 text-slate-950' : 'bg-slate-800 text-white'}`}>
            {k === 'party' ? `🐾 Party (${g.p.team.length})` : k === 'box' ? `📦 Storage (${g.p.box.length})` : k === 'synergy' ? '🔮 Type Synergy' : `📖 Chronicle & Dex (${caughtCount}/${allSpecies.length})`}
          </button>
        ))}
      </div>

      {tab === 'party' && <div className="grid grid-cols-1 md:grid-cols-2 gap-3">{g.p.team.map(renderCard)}</div>}

      {tab === 'box' && (
        g.p.box.length === 0 ? (
          <div className="text-center text-white/60 py-10">Your Storage Box is empty. Extra caught monsters appear here!</div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            {g.p.box.map((m, i) => (
              <div key={m.uid} className="rounded-2xl p-2.5 bg-white/5 border border-white/15 flex items-center gap-2">
                <MonAvatar sp={m.sp} size={52} item={m.item} />
                <div className="flex-1 min-w-0">
                  <div className="font-bold text-sm truncate">{SPECIES[m.sp].name}</div>
                  <div className="text-xs text-amber-300">Lv.{m.level}</div>
                  <button onClick={() => g.fromBox(i)} className="mt-1 btn-game px-2 py-0.5 rounded bg-emerald-400 text-slate-950 text-xs font-bold">+ Party</button>
                </div>
              </div>
            ))}
          </div>
        )
      )}

      {tab === 'synergy' && (
        <div className="space-y-4 text-sm">
          <div className="rounded-2xl p-3.5 bg-white/5 border border-white/15">
            <div className="font-bold mb-2">Party Element Coverage ({covered.size}/14 types)</div>
            <div className="flex flex-wrap gap-1.5">{[...covered].map((t) => <TypePill key={t} t={t as never} />)}</div>
          </div>
          <div className="rounded-2xl p-3.5 bg-white/5 border border-white/15">
            <div className="font-bold mb-1">Shared Weaknesses (watch out when ≥3!)</div>
            <div className="flex flex-wrap gap-2 mt-2">
              {Object.entries(weakCount).sort((a, b) => b[1] - a[1]).map(([t, n]) => (
                <div key={t} className={`flex items-center gap-1.5 px-2.5 py-1 rounded-xl border ${n >= 3 ? 'bg-rose-500/30 border-rose-400' : 'bg-white/5 border-white/15'}`}>
                  <TypePill t={t as never} small /><span className="font-extrabold text-xs">×{n}</span>
                </div>
              ))}
            </div>
          </div>
          <div className="rounded-2xl p-3.5 bg-white/5 border border-white/15">
            <div className="font-bold mb-1">✨ Mega Stones Owned</div>
            <div className="flex flex-wrap gap-1.5 mt-1">
              {Object.keys(g.p.stones).map((r) => (
                <span key={r} className="px-2.5 py-1 rounded-full bg-pink-500/30 border border-pink-300/40 text-xs font-bold">💎 {stoneName(r)}</span>
              ))}
            </div>
          </div>
        </div>
      )}

      {tab === 'chronicle' && (
        <div className="space-y-4">
          <div className="rounded-2xl p-3.5 bg-white/5 border border-white/15">
            <div className="font-extrabold text-amber-300 mb-2">📜 Chronicle of the Star Crown</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {REGIONS.map((r, i) => {
                const unlocked = i <= g.highestRegion();
                const cleared = i < 8 ? g.p.badges[i] : g.p.champion;
                return (
                  <div key={r.name} className={`rounded-xl p-2.5 border ${cleared ? 'bg-emerald-500/15 border-emerald-400/40' : unlocked ? 'bg-amber-400/10 border-amber-300/40' : 'bg-black/30 border-white/10 opacity-55'}`}>
                    <div className="flex items-center justify-between gap-1 text-xs font-extrabold">
                      <span>{unlocked ? r.chapter : `Chapter ${i + 1} — Locked`}</span>
                      <span>{cleared ? '✓ Complete' : unlocked ? 'Active' : '🔒'}</span>
                    </div>
                    {unlocked && <p className="text-[11px] text-white/80 mt-1 leading-snug">{r.story}</p>}
                  </div>
                );
              })}
            </div>
          </div>

          <div className="rounded-2xl p-3.5 bg-white/5 border border-white/15">
            <div className="flex items-center justify-between mb-2">
              <span className="font-extrabold text-sky-300">🐾 Monster Encyclopedia</span>
              <span className="text-xs text-white/75">Seen {seenCount} • Caught {caughtCount}/{allSpecies.length}</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {allSpecies.map((sp, idx) => {
                const isCaught = !!g.p.caught[sp.id];
                const isSeen = isCaught || !!g.p.seen[sp.id];
                return (
                  <div key={sp.id} className={`rounded-xl p-2 border flex items-center gap-2.5 ${isCaught ? 'bg-white/10 border-emerald-400/40' : isSeen ? 'bg-white/5 border-white/15' : 'bg-black/30 border-white/10 opacity-55'}`}>
                    {isSeen ? <MonAvatar sp={sp.id} size={46} /> : <div className="w-[46px] h-[46px] rounded-xl bg-black/40 flex items-center justify-center font-black text-white/40">?</div>}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between text-xs font-extrabold">
                        <span>#{String(idx + 1).padStart(2, '0')} {isSeen ? sp.name : '???'}</span>
                        <span>{isCaught ? '🔴 Caught' : isSeen ? '👁️ Seen' : ''}</span>
                      </div>
                      {isSeen && (
                        <>
                          <div className="flex gap-1 my-0.5">{sp.types.map((t) => <TypePill key={t} t={t} small />)}</div>
                          {sp.lore && <div className="text-[10px] text-white/70 leading-tight">{sp.lore}</div>}
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </Shell>
  );
}

// ---------- BAG ----------
export function BagMenu({ g, onClose }: { g: Game; onClose: () => void }) {
  const [pick, setPick] = useState<string | null>(null);
  const [msg, setMsg] = useState('');
  const entries = Object.entries(g.p.bag).filter(([, n]) => n > 0);
  return (
    <Shell title="Adventurer's Bag" sub={`Money: $${g.p.money}`} onClose={onClose}>
      {msg && <div className="mb-3 px-3 py-2 rounded-xl bg-emerald-500/25 border border-emerald-300/40 text-sm font-bold">{msg}</div>}
      {entries.length === 0 && <div className="text-center text-white/60 py-10">Your bag is empty — visit a Mart or speak to Town Elders!</div>}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        {entries.map(([id, n]) => {
          const d = ITEMS[id]; if (!d) return null;
          const usable = d.kind === 'heal' || d.kind === 'revive' || d.kind === 'candy' || d.kind === 'held';
          return (
            <div key={id} className={`rounded-2xl p-3 bg-white/5 border ${pick === id ? 'border-amber-300' : 'border-white/15'} flex items-center justify-between gap-2`}>
              <div>
                <div className="font-extrabold">{d.icon} {d.name} <span className="text-amber-300">×{n}</span></div>
                <div className="text-xs text-white/70">{d.desc}</div>
              </div>
              {usable && (
                <button onClick={() => setPick(pick === id ? null : id)} className="btn-game px-3 py-1.5 rounded-xl bg-amber-400 text-slate-950 font-bold text-xs shrink-0">
                  {d.kind === 'held' ? 'Equip' : 'Use'}
                </button>
              )}
            </div>
          );
        })}
      </div>
      {pick && (
        <div className="mt-4 pt-3 border-t border-white/15">
          <div className="text-xs font-bold text-amber-200 mb-2">Choose a monster for {ITEMS[pick].name}:</div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {g.p.team.map((m, i) => (
              <button
                key={m.uid}
                onClick={() => { setMsg(g.useBagItem(pick, i)); if ((g.p.bag[pick] || 0) <= 0) setPick(null); }}
                className="btn-game rounded-xl p-2 bg-slate-800 flex items-center gap-2 text-left"
              >
                <MonAvatar sp={m.sp} size={42} item={m.item} />
                <div className="min-w-0 flex-1">
                  <div className="font-bold text-xs truncate">{SPECIES[m.sp].name} Lv.{m.level}</div>
                  <HpBar hp={m.hp} max={maxHp(m)} />
                </div>
              </button>
            ))}
          </div>
        </div>
      )}
    </Shell>
  );
}

// ---------- SHOP ----------
export function ShopMenu({ g, onClose }: { g: Game; onClose: () => void }) {
  const [tab, setTab] = useState<'items' | 'held' | 'stones'>('items');
  const roots = Array.from(new Set([...g.p.team, ...g.p.box].map((m) => rootOf(m.sp))));
  const list = tab === 'items' ? SHOP_CONSUMABLES : SHOP_HELD;
  return (
    <Shell title="Monster Mart & Armory" sub={`Wallet: $${g.p.money}`} onClose={onClose}>
      <div className="flex flex-wrap gap-2 mb-3">
        {([['items', '🧪 Supplies'], ['held', '🗡️ Weapons & Relics'], ['stones', '💎 Mega Stones']] as const).map(([k, label]) => (
          <button key={k} onClick={() => setTab(k)} className={`btn-game px-3.5 py-1.5 rounded-xl font-bold text-sm ${tab === k ? 'bg-sky-400 text-slate-950' : 'bg-slate-800'}`}>
            {label}
          </button>
        ))}
      </div>
      {tab !== 'stones' ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {list.map((id) => {
            const d = ITEMS[id];
            return (
              <div key={id} className="rounded-2xl p-3 bg-white/5 border border-white/15 flex items-center justify-between gap-2">
                <div>
                  <div className="font-extrabold">{d.icon} {d.name} <span className="text-xs text-white/60">(own {g.p.bag[id] || 0})</span></div>
                  <div className="text-xs text-white/70">{d.desc}</div>
                </div>
                <button disabled={g.p.money < d.price} onClick={() => g.buyItem(id, 1)} className="btn-game px-3 py-1.5 rounded-xl bg-emerald-400 text-slate-950 font-extrabold text-xs shrink-0">
                  ${d.price}
                </button>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {roots.map((r) => {
            const owned = !!g.p.stones[r];
            return (
              <div key={r} className="rounded-2xl p-3 bg-white/5 border border-white/15 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <MonAvatar sp={r} size={46} mega />
                  <div>
                    <div className="font-extrabold">💎 {stoneName(r)}</div>
                    <div className="text-xs text-white/70">Mega-evolves the {SPECIES[r].name} line in battle!</div>
                  </div>
                </div>
                <button disabled={owned || g.p.money < STONE_PRICE} onClick={() => g.buyStone(r, STONE_PRICE)} className="btn-game px-3 py-1.5 rounded-xl bg-pink-400 text-slate-950 font-extrabold text-xs shrink-0">
                  {owned ? 'Owned' : `$${STONE_PRICE}`}
                </button>
              </div>
            );
          })}
        </div>
      )}
    </Shell>
  );
}

// ---------- HEALING CENTER ----------
export function CenterMenu({ g, onClose }: { g: Game; onClose: () => void }) {
  return (
    <Shell title="Healing Center" sub="Your monsters are rested and fighting fit!" onClose={onClose}>
      <div className="text-center py-3">
        <div className="text-4xl mb-2">💖</div>
        <p className="font-bold text-emerald-300 mb-4">All party monsters restored to full HP!</p>
        <div className="flex flex-wrap justify-center gap-3 mb-5">
          {g.p.team.map((m) => (
            <div key={m.uid} className="rounded-2xl px-3 py-2 bg-white/5 border border-white/15 flex items-center gap-2">
              <MonAvatar sp={m.sp} size={52} item={m.item} />
              <div className="text-left">
                <div className="font-bold text-sm">{SPECIES[m.sp].name}</div>
                <div className="text-xs text-emerald-300">{m.hp}/{maxHp(m)} HP</div>
              </div>
            </div>
          ))}
        </div>
        <button onClick={onClose} className="btn-game px-6 py-2.5 rounded-2xl bg-emerald-400 text-slate-950 font-extrabold">Back to Adventure</button>
      </div>
    </Shell>
  );
}

// ---------- WORLD MAP & BADGES ----------
export function MapMenu({ g, onClose }: { g: Game; onClose: () => void }) {
  const hi = g.highestRegion();
  return (
    <Shell title="World Map & Gym Badges" sub="Click any unlocked region to fast-travel!" onClose={onClose}>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        {REGIONS.map((r, i) => {
          const unlocked = i <= hi;
          const badge = i < 8 ? g.p.badges[i] : g.p.champion;
          const here = g.p.region === i;
          return (
            <button
              key={r.name}
              disabled={!unlocked}
              onClick={() => g.travelTo(i)}
              className={`btn-game rounded-2xl p-3 text-left ${here ? 'ring-2 ring-amber-300 bg-indigo-900/70' : unlocked ? 'bg-slate-800/90' : 'bg-slate-900/60'}`}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-white/60">#{i + 1} • {r.town}</span>
                {badge && <span className="text-xs px-2 py-0.5 rounded-full bg-amber-400 text-slate-950 font-extrabold">★ {r.badge}</span>}
              </div>
              <div className="font-extrabold text-base mt-0.5 flex items-center gap-1.5">
                <span>{TYPE_ICON[r.gymType]}</span>{r.name}
              </div>
              <div className="text-[11px] text-amber-200/90 font-semibold mt-0.5 truncate">{r.chapter}</div>
              <div className="text-xs text-white/75 mt-0.5">
                {i === 8 ? 'Grand Championship (3 rounds)' : `${r.title} ${r.leader} (${r.gymType.toUpperCase()})`}
              </div>
              {here && <div className="text-[11px] text-amber-300 font-bold mt-1">📍 You are here</div>}
            </button>
          );
        })}
      </div>
    </Shell>
  );
}
