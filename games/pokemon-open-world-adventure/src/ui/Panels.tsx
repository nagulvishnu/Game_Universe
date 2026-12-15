import { PUZZLE_BY_ID } from '../game/data/puzzles';
import { objectiveDestination, travelHint } from '../game/data/guidance';
import { EXPLORATION_REWARDS, explorationCount } from '../game/data/campaign';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useGame, maxHpOf, canEvolve, activeTeamUids, isFlexSlot } from '../game/store';
import { ALL_SPECIES, DEX_ORDER, statsFor, xpNeed, ABILITIES, MEGA_FORMS, bst } from '../game/data/species';
import { MOVES, TUTOR_MOVES } from '../game/data/moves';
import { TYPE_COLORS } from '../game/data/types';
import { ITEMS, SHOP } from '../game/data/items';
import { QUESTS } from '../game/data/quests';
import { REGIONS, VILLAGES, CAMPS, HIDDEN, ARENAS, GATE_POS, SANCT_POS, WORLD_LIMIT } from '../game/data/world';
import { heightAt } from '../game/world/terrain';
import { rt } from '../game/rt';
import { Modal, Btn } from './Menus';
import { useUI } from '../game/systems/state';
import { startEvolution, switchTo, teleportPlayer } from '../game/systems/player';
import { playerHealItem } from '../game/systems/combat';
import { Z_CRYSTALS, GIGANTAMAX } from '../game/data/transformations';
import { CAVES } from '../game/data/caves';

const keyName = (c: string) => (c ?? '').replace(/^Key/, '').replace(/^Digit/, '').replace('ShiftLeft', 'Shift').replace('Space', 'Space');


const Chip = ({ t }: { t: string }) => (
  <span className="text-[10px] px-2 py-0.5 rounded-full font-black uppercase text-white shadow-sm" style={{ background: TYPE_COLORS[t as keyof typeof TYPE_COLORS] }}>{t}</span>
);

const Stat = ({ l, v, max = 200, c = '#fbbf24' }: { l: string; v: number; max?: number; c?: string }) => (
  <div className="flex items-center gap-2 text-xs">
    <span className="w-8 opacity-70 font-semibold">{l}</span>
    <div className="flex-1 h-2 bg-black/40 rounded-full overflow-hidden ring-1 ring-white/10"><div className="h-full rounded-full" style={{ width: `${Math.min(100, (v / max) * 100)}%`, background: c }} /></div>
    <span className="w-9 text-right font-bold tabular-nums">{v}</span>
  </div>
);

const Orb = ({ t, size = 44 }: { t: string; size?: number }) => (
  <div className="rounded-full shrink-0 ring-2 ring-white/15 shadow" style={{ width: size, height: size, background: `radial-gradient(circle at 30% 30%, #fff, ${TYPE_COLORS[t as keyof typeof TYPE_COLORS]} 55%, #0008)` }} />
);

export function TeamPanel() {
  const gs = useGame(); const ui = useUI();
  const [tab, setTab] = useState<'team' | 'sanct'>(gs.panel === 'sanct' ? 'sanct' : 'team');
  const [sel, setSel] = useState(gs.activeUid);
  const [sSel, setSSel] = useState(ui.inspect || '');
  const close = () => gs.setPanel(null);
  const residents = gs.residents.map((u) => gs.mons[u]).filter(Boolean);
  const selectedResident = sSel ? gs.mons[sSel] : null;
  const activeTeam = activeTeamUids(gs.teamSlots);

  const detail = (mon: any, editable: boolean) => {
    if (!mon) return null;
    const sp = ALL_SPECIES[mon.sp]; const st = statsFor(mon.sp, mon.level); const ab = ABILITIES[sp.ability];
    const learned: string[] = mon.learned ?? [];
    const mf = MEGA_FORMS[mon.sp];
    const slotIdx = gs.teamSlots.indexOf(mon.uid);
    const inActive = slotIdx >= 0;
    const evoTo = sp.next ? ALL_SPECIES[sp.next.to] : null;
    return (
      <div className="space-y-3">
        <div className="flex items-center gap-3">
          <Orb t={sp.types[0]} size={60} />
          <div>
            <div className="text-2xl font-black text-shadow-sm">{mon.nick ?? sp.name} <span className="text-amber-300 text-lg">Lv.{mon.level}</span></div>
            <div className="flex gap-1.5 mt-1 flex-wrap">{sp.types.map((t: string) => <Chip key={t} t={t} />)}{mon.orig && <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-300/30 text-emerald-100 font-bold">ORIGINAL</span>}{inActive && <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-500/20 border border-amber-300/30 text-amber-100 font-bold">TEAM SLOT {slotIdx + 1}</span>}</div>
          </div>
        </div>
        <div className="text-sm text-white/80 leading-relaxed">{sp.desc}</div>
        <div className="grid grid-cols-2 gap-x-6 gap-y-1.5">
          <Stat l="HP" v={maxHpOf(mon)} max={260} c="#4ade80" />
          <Stat l="ATK" v={st.atk} />
          <Stat l="DEF" v={st.def} />
          <Stat l="SPD" v={st.spd} c="#38bdf8" />
        </div>
        <div className="text-xs text-white/80 flex flex-wrap gap-x-3 gap-y-1 rounded-lg bg-white/5 border border-white/10 px-3 py-2">
          <span>HP: <b>{Math.ceil(mon.hp)}</b> / {maxHpOf(mon)}</span>
          <span>EXP: <b>{mon.xp}/{xpNeed(mon.level)}</b></span>
          <span className="text-pink-300">Friendship {mon.fr}%</span>
          {mon.how && <span className="opacity-80">Joined: {mon.how}</span>}
        </div>
        {ab && <div className="text-xs bg-white/5 border border-white/10 rounded-lg p-3"><b className="text-amber-300">{ab.name}</b> — {ab.desc}</div>}
        <div className="text-xs bg-white/5 border border-white/10 rounded-lg p-3 space-y-1">
          <div className="font-black tracking-[0.12em] text-amber-300">EVOLUTION</div>
          <div>{evoTo ? <>Next: <b>{evoTo.name}</b> at Lv.{sp.next!.level} {canEvolve(mon) ? <span className="text-emerald-300 font-bold">(Ready!)</span> : <span className="opacity-70">(Lv.{mon.level}/{sp.next!.level})</span>}</> : <span>Final form reached.</span>}</div>
        </div>
        <div className="space-y-1.5">
          <div className="text-xs font-black tracking-[0.18em] text-amber-300">MOVES</div>
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="flex items-center gap-2 text-sm">
              <span className="w-14 opacity-70 text-xs">{i === 3 ? 'ULT' : `Slot ${i + 1}`}</span>
              <select
                disabled={!editable}
                value={mon.moves[i] ?? ''}
                onChange={(e) => gs.setMove(mon.uid, i, e.target.value)}
                className="flex-1 bg-slate-800/80 border border-white/10 rounded-md px-2 py-1.5 text-sm disabled:opacity-60"
              >
                <option value="">- empty -</option>
                {learned.filter((id) => !!MOVES[id]).filter((id) => (MOVES[id].ult ? i === 3 : i !== 3)).map((id) => (
                  <option key={id} value={id} title={`${MOVES[id].type.toUpperCase()} • ${MOVES[id].kind} • ${MOVES[id].cd}s • ${MOVES[id].cost ?? 0} energy\n${MOVES[id].desc}`}>{MOVES[id].name} • {MOVES[id].type}{MOVES[id].ult ? ' • ULT' : ''} • {MOVES[id].power || '-'} pw • {MOVES[id].cd}s • {MOVES[id].cost ?? 0} en</option>
                ))}
              </select>
            </div>
          ))}
          {mon.moves.filter((id: string) => !!id && !!MOVES[id]).map((id: string, i: number) => (
            <div key={'equip' + i} className="text-[11px] text-white/60 leading-snug"><b className="text-amber-200">{MOVES[id].name}</b> — {MOVES[id].desc}</div>
          ))}
          <div className="text-[11px] text-white/50 leading-relaxed">Known: {learned.filter((id) => MOVES[id]).map((id) => MOVES[id].name).join(', ') || '-'}</div>
        </div>
        <div className="flex flex-wrap gap-2 pt-1">
          {canEvolve(mon) && <Btn tone="purple" onClick={() => { if (mon.uid === gs.activeUid) { close(); setTimeout(() => startEvolution(), 250); } else if (activeTeam.includes(mon.uid)) { close(); switchTo(mon.uid); setTimeout(() => startEvolution(), 450); } else { gs.evolve(mon.uid); setSel(mon.uid); } }}>Evolve</Btn>}
          {inActive && mon.uid !== gs.activeUid && (!mon.orig || gs.unlocked[mon.uid]) && <Btn tone="green" onClick={() => { close(); switchTo(mon.uid); }}>Switch In</Btn>}
          {mon.orig && !gs.unlocked[mon.uid] && <div className="text-[11px] text-amber-200/85">This original partner is still locked. Rescue them from an Order cage to add them to the team.</div>}
          {!mon.orig && !inActive && <><Btn small tone="green" onClick={() => { gs.assignTeamSlot(4, mon.uid); setSel(mon.uid); }}>Assign Slot 5</Btn><Btn small tone="green" onClick={() => { gs.assignTeamSlot(5, mon.uid); setSel(mon.uid); }}>Assign Slot 6</Btn></>}
          {!mon.orig && inActive && isFlexSlot(slotIdx) && <Btn small tone="red" onClick={() => gs.clearTeamSlot(slotIdx)}>Remove from Team</Btn>}
          {gs.inv.rareCandy > 0 && <Btn small onClick={() => { gs.giveXp(mon.uid, xpNeed(mon.level) - mon.xp); useGame.setState({ inv: { ...useGame.getState().inv, rareCandy: (useGame.getState().inv.rareCandy ?? 1) - 1 } }); }}>Use Rare Candy ({gs.inv.rareCandy})</Btn>}
        </div>
        {mf && <div className="text-xs text-fuchsia-100 bg-fuchsia-900/30 border border-fuchsia-300/20 rounded-lg p-3 leading-relaxed">Special form: <b>{ALL_SPECIES[mf.x].name}{mf.y ? ` / ${ALL_SPECIES[mf.y].name}` : ''}</b> — {gs.inv[mf.stone] > 0 ? 'stone owned' : 'stone not owned'}{mf.y ? (gs.inv[mf.yStone!] > 0 ? ' • alt stone owned' : '') : ''}</div>}
        {!mon.orig && inActive && <div className="text-[11px] text-white/55">Active flexible Pokémon cannot be removed by sanctuary actions; clear their slot first.</div>}
      </div>
    );
  };

  const doms = [['Forest', 0], ['Grassland', 1], ['Lagoon', 2], ['Mountain', 3], ['Tropical', 4]] as const;
  const domeOf = (sp: string) => {
    const s = ALL_SPECIES[sp];
    return s.hab === 'water' || s.types.includes('water') ? 2
      : s.types.some((t: string) => ['rock', 'fire', 'steel', 'ground'].includes(t)) ? 3
      : s.hab === 'air' || s.types.includes('flying') ? 4
      : s.types.some((t: string) => t === 'grass' || t === 'bug') ? 0
      : 1;
  };

  return (
    <Modal title="Team & Sanctuary" onClose={close} wide>
      <div className="flex flex-wrap gap-2 mb-4">
        <Btn small tone={tab === 'team' ? 'amber' : 'slate'} onClick={() => setTab('team')}>Team ({activeTeam.length}/6)</Btn>
        <Btn small tone={tab === 'sanct' ? 'amber' : 'slate'} onClick={() => setTab('sanct')}>Sanctuary ({residents.length})</Btn>
        {gs.discRegions.includes('sanctuary') && <Btn small tone="green" onClick={() => { close(); setTimeout(() => teleportPlayer(SANCT_POS[0], SANCT_POS[1] + 24), 100); }}>Travel to Sanctuary</Btn>}
      </div>
      {tab === 'team' ? (
        <div className="grid md:grid-cols-[300px_1fr] gap-5">
          <div className="space-y-2">
            {gs.teamSlots.map((uid, i) => {
              const mm = uid ? gs.mons[uid] : null;
              const sp = mm ? ALL_SPECIES[mm.sp] : null;
              const isOrig = i < 4;
              const locked = !!mm?.orig && !gs.unlocked[mm.uid];
              return (
                <button
                  key={i}
                  onClick={() => uid && setSel(uid)}
                  className={`w-full text-left p-2.5 rounded-xl border flex gap-3 items-center transition ${uid && sel === uid ? 'bg-amber-500/20 border-amber-300/60 ring-1 ring-amber-200/20' : 'bg-white/5 border-white/10 hover:bg-white/10'} ${!uid ? 'opacity-70' : ''}`}
                >
                  <Orb t={sp ? sp.types[0] : 'normal'} size={42} />
                  <div className="flex-1 min-w-0">
                    <div className="font-black truncate">{locked ? 'Not yet found' : sp ? sp.name : isOrig ? 'Locked Original' : 'Empty Flexible Slot'} {uid === gs.activeUid && <span className="text-[10px] text-emerald-300 ml-1">ACTIVE</span>}</div>
                    <div className="text-xs opacity-70">{locked ? 'Rescue from an Order cage' : mm ? `Lv.${mm.level} • HP ${Math.ceil(mm.hp)}/${maxHpOf(mm)}` : isOrig ? 'Permanent original slot' : 'Assign from Sanctuary'}</div>
                    <div className="text-[10px] opacity-60">{isOrig ? 'Permanent' : 'Flexible'} slot {i + 1}</div>
                  </div>
                  {mm && canEvolve(mm) && <span className="text-purple-300 text-lg" title="Ready to evolve">↑</span>}
                </button>
              );
            })}
          </div>
          <div>{gs.mons[sel] ? detail(gs.mons[sel], true) : <div className="text-white/60">Select a team member.</div>}</div>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-center text-xs">
            {doms.map(([n, i]) => (
              <div key={n} className="rounded-xl bg-white/5 border border-white/10 p-2.5">
                <div className="font-black text-amber-200">{n} Dome</div>
                <div className="text-xl font-black mt-0.5">{residents.filter((r) => domeOf(r.sp) === i).length}</div>
              </div>
            ))}
          </div>
          {residents.length === 0 ? (
            <div className="text-white/65 text-sm leading-relaxed rounded-xl bg-white/5 border border-white/10 p-4">
              No sanctuary residents waiting for assignment. Captured or recruited Pokémon appear here when not in an active flexible slot.
            </div>
          ) : (
            <div className="grid md:grid-cols-[1fr_1fr] gap-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-[48vh] overflow-y-auto pr-1 content-start">
                {residents.map((r) => (
                  <button
                    key={r.uid}
                    onClick={() => { setSSel(r.uid); setSel(r.uid); }}
                    className={`text-left p-2.5 rounded-xl border flex gap-2.5 items-center transition ${sSel === r.uid ? 'bg-amber-500/20 border-amber-300/60' : 'bg-white/5 border-white/10 hover:bg-white/10'}`}
                  >
                    <Orb t={ALL_SPECIES[r.sp].types[0]} size={34} />
                    <div className="min-w-0">
                      <div className="font-bold text-sm truncate">{ALL_SPECIES[r.sp].name}</div>
                      <div className="text-[10px] opacity-70">Lv.{r.level} • ❤{r.fr}% • {r.how}</div>
                    </div>
                  </button>
                ))}
              </div>
              <div>{selectedResident ? detail(selectedResident, true) : <div className="text-white/60 text-sm">Select a resident to inspect, assign to Slot 5/6, or manage moves.</div>}</div>
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}

export function Powers() {
  const gs = useGame();
  const crystals = Z_CRYSTALS.map((c) => ({ ...c, owned: (gs.inv[c.item] ?? 0) > 0, known: gs.zCrystals.includes(c.id) }));
  const caves = CAVES.map((c) => ({ ...c, cleared: gs.cavesCleared.includes(c.id) || !!gs.flags['treasure_' + c.id], found: gs.discLocs.includes(c.id) }));
  const gmax = Object.entries(GIGANTAMAX).map(([sp, def]) => ({ sp, def, unlocked: gs.powers.gmax.includes(sp) }));
  return (
    <Modal title="Powers & Discoveries" onClose={() => gs.setPanel(null)} wide>
      <div className="space-y-4 text-sm">
        <section>
          <div className="font-black text-amber-300 tracking-[0.18em] text-xs mb-2">Z-CRYSTALS ({crystals.filter((c) => c.owned).length}/{crystals.length})</div>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
            {crystals.map((c) => (
              <div key={c.id} className={`rounded-xl border p-2.5 ${c.owned ? 'border-amber-300/50 bg-amber-500/15' : 'border-white/10 bg-white/5 opacity-60'}`}>
                <Chip t={c.type} />
                <div className="font-bold mt-1 text-xs">{c.known ? c.name : '???'}</div>
                <div className="text-[10px] opacity-70">{c.owned ? `x${gs.inv[c.item]} • ${keyName(gs.settings.keys.zmove)} to unleash` : c.known ? 'Spent or not found' : 'Undiscovered'}</div>
              </div>
            ))}
          </div>
        </section>
        <section className="grid md:grid-cols-2 gap-4">
          <div>
            <div className="font-black text-amber-300 tracking-[0.18em] text-xs mb-2">UNDERGROUND ({caves.filter((c) => c.found).length}/{caves.length})</div>
            <div className="space-y-1.5 max-h-[26vh] overflow-y-auto pr-1">
              {caves.map((c) => <div key={c.id} className={`rounded-lg border px-3 py-2 ${c.found ? 'border-emerald-300/30 bg-emerald-900/15' : 'border-white/10 bg-white/5'}`}>
                <div className="font-bold text-xs">{c.found ? c.name : '???'} <span className="opacity-60">{c.cleared ? '- cleared' : ''}</span></div>
                <div className="text-[10px] opacity-70">{c.found ? c.text : 'A hidden entrance awaits discovery.'}</div>
              </div>)}
            </div>
          </div>
          <div>
            <div className="font-black text-amber-300 tracking-[0.18em] text-xs mb-2">TRANSFORMATIONS</div>
            <div className="rounded-xl border border-white/10 bg-white/5 p-3 space-y-2 text-xs">
              <div>Dynamax: <b className={gs.powers.max ? 'text-emerald-300' : 'text-white/50'}>{gs.powers.max ? 'Unlocked - press ' + keyName(gs.settings.keys.max) : 'Locked'}</b></div>
              {gmax.map((g) => <div key={g.sp}>{g.def.desc.split(':')[0]}: <b className={g.unlocked ? 'text-emerald-300' : 'text-white/50'}>{g.unlocked ? 'Unlocked' : 'Locked'}</b></div>)}
            </div>
            <div className="mt-2 text-[11px] text-white/60">Z-Energy charges by landing hits. Mega Evolution and Z-Moves cannot be combined with Dynamax.</div>
          </div>
        </section>
      </div>
    </Modal>
  );
}

export function Dex() {
  const gs = useGame(); const [sel, setSel] = useState<string>('');
  const seen = DEX_ORDER.filter((s) => (gs.dex[s.id] ?? 0) >= 1).length;
  const caught = DEX_ORDER.filter((s) => (gs.dex[s.id] ?? 0) >= 2).length;
  const sp = sel ? ALL_SPECIES[sel] : null;
  return (
    <Modal title="Pokédex" onClose={() => gs.setPanel(null)} wide>
      <div className="flex flex-wrap items-center gap-3 mb-3 text-sm text-white/80">
        <span>Registered <b className="text-amber-300">{seen}</b></span>
        <span className="opacity-40">·</span>
        <span>Befriended/Caught <b className="text-emerald-300">{caught}</b></span>
        <span className="opacity-40">·</span>
        <span>of {DEX_ORDER.length}</span>
      </div>
      <div className="grid md:grid-cols-[1fr_350px] gap-5">
        <div className="grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-5 gap-2 max-h-[56vh] overflow-y-auto pr-1 content-start">
          {DEX_ORDER.map((s) => {
            const k = gs.dex[s.id] ?? 0;
            return (
              <button
                key={s.id}
                onClick={() => k && setSel(s.id)}
                className={`p-2 rounded-xl border text-center transition ${sel === s.id ? 'border-amber-300 bg-amber-500/20' : 'border-white/10 bg-white/5 hover:bg-white/10'} ${!k ? 'opacity-50' : ''}`}
              >
                <div className="mx-auto w-9 h-9 rounded-full ring-1 ring-white/10" style={{ background: k ? `radial-gradient(circle at 30% 30%, #fff, ${TYPE_COLORS[s.types[0]]})` : '#1f2937' }} />
                <div className="text-[10px] opacity-60 mt-1">#{String(s.dex).padStart(3, '0')}</div>
                <div className="text-xs font-bold truncate">{k ? s.name : '???'}</div>
                <div className="text-[9px] text-emerald-200/80 h-3">{k >= 2 ? 'caught' : k ? 'seen' : ''}</div>
              </button>
            );
          })}
        </div>
        <div className="rounded-2xl bg-white/5 border border-white/10 p-4 text-sm space-y-2.5">
          {sp ? (
            <>
              <div className="flex items-center gap-3">
                <Orb t={sp.types[0]} size={46} />
                <div>
                  <div className="text-xl font-black leading-tight">{sp.name}</div>
                  <div className="flex gap-1.5 mt-1">{sp.types.map((t) => <Chip key={t} t={t} />)}</div>
                </div>
              </div>
              <div className="text-white/80 leading-relaxed">{sp.desc}</div>
              <div className="text-xs text-white/75 grid grid-cols-2 gap-1.5">
                <div>Habitat: <b>{(sp.reg ?? ['—']).join(', ')}</b></div>
                <div>Type: <b className="capitalize">{sp.hab ?? 'land'}</b></div>
                <div>Rarity: <b className="capitalize">{sp.rar ?? 'playable'}</b></div>
                <div>Temperament: <b className="capitalize">{sp.tmp ?? 'friendly'}</b></div>
              </div>
              <div className="space-y-1 pt-1">
                <Stat l="HP" v={sp.base[0]} max={160} c="#4ade80" />
                <Stat l="ATK" v={sp.base[1]} max={160} />
                <Stat l="DEF" v={sp.base[2]} max={160} />
                <Stat l="SPD" v={sp.base[3]} max={160} c="#38bdf8" />
              </div>
              <div className="text-xs opacity-70 pt-1">Base total {bst(sp.id)} · Ability: {ABILITIES[sp.ability]?.name}{sp.noct ? ' · Nocturnal' : ''}{sp.prey ? ' · Hunter' : ''}</div>
            </>
          ) : (
            <div className="text-white/55 leading-relaxed">Select a registered Pokémon. Get close to wild Pokémon to register them.</div>
          )}
        </div>
      </div>
    </Modal>
  );
}

export function MapPanel() {
  const gs = useGame(); const ref = useRef<HTMLCanvasElement>(null); const S = 620;
  const [hover, setHover] = useState('');
  const tx = (x: number) => ((x + WORLD_LIMIT) / (WORLD_LIMIT * 2)) * S;
  const tz = (z: number) => ((z + WORLD_LIMIT) / (WORLD_LIMIT * 2)) * S;
  const base = useMemo(() => {
    const c = document.createElement('canvas'); const N = 140; c.width = N; c.height = N; const g = c.getContext('2d')!; const id = g.createImageData(N, N);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const x = (i / N) * WORLD_LIMIT * 2 - WORLD_LIMIT, z = (j / N) * WORLD_LIMIT * 2 - WORLD_LIMIT, h = heightAt(x, z);
      let disc = false; for (const r of REGIONS) if (gs.discRegions.includes(r.id) && Math.hypot(x - r.c[0], z - r.c[1]) < r.r * 1.15) disc = true;
      const o = (j * N + i) * 4; let rgb: number[];
      if (!disc) rgb = [18, 24, 40];
      else if (h < -0.2) { const d = Math.min(1, -h / 30); rgb = [50 - d * 30, 120 - d * 60, 190 - d * 70]; }
      else if (h < 2) rgb = [225, 210, 150];
      else if (h < 30) rgb = [100 + h, 175 - h, 80];
      else if (h < 80) rgb = [140, 135, 120];
      else rgb = [235, 240, 245];
      id.data.set([rgb[0], rgb[1], rgb[2], 255], o);
    }
    g.putImageData(id, 0, 0); return c;
  }, [gs.discRegions]);

  useEffect(() => {
    const c = ref.current!; const g = c.getContext('2d')!; g.imageSmoothingEnabled = true; g.drawImage(base, 0, 0, S, S);
    g.font = 'bold 12px sans-serif'; g.textAlign = 'center';
    for (const r of REGIONS) if (gs.discRegions.includes(r.id)) {
      g.fillStyle = '#fff'; g.strokeStyle = '#000'; g.lineWidth = 3;
      g.strokeText(r.name.toUpperCase(), tx(r.c[0]), tz(r.c[1]));
      g.fillText(r.name.toUpperCase(), tx(r.c[0]), tz(r.c[1]));
    }
    const dot = (x: number, z: number, col: string, s = 4, sq = false) => {
      g.fillStyle = col; g.strokeStyle = '#000'; g.lineWidth = 1.5; g.beginPath();
      if (sq) g.rect(tx(x) - s, tz(z) - s, s * 2, s * 2); else g.arc(tx(x), tz(z), s, 0, 7);
      g.fill(); g.stroke();
    };
    for (const v of VILLAGES) if (gs.discLocs.includes('v:' + v.id)) dot(v.x, v.z, '#ffe04a', 5, true);
    for (const a of ARENAS) if (gs.discLocs.includes(a.id)) dot(a.x, a.z, gs.bossesDone.includes(a.boss) ? '#888' : '#ff4af0', 6);
    for (const h of HIDDEN) if (gs.discLocs.includes(h.id)) dot(h.x, h.z, '#4affc0', 4);
    for (const c of CAMPS) if (gs.discLocs.includes('c:' + c.id)) dot(c.x, c.z, gs.cleared.includes(c.id) ? '#777' : '#ff3a4a', 4.5);
    dot(GATE_POS[0], GATE_POS[1], '#7affd8', 6);
    if (gs.discRegions.includes('sanctuary')) dot(SANCT_POS[0], SANCT_POS[1], '#9affd8', 7);
    const P = rt.player; if (P) {
      g.save(); g.translate(tx(P.pos.x), tz(P.pos.z)); g.rotate(-P.yaw + Math.PI);
      g.fillStyle = '#fff'; g.strokeStyle = '#d00'; g.lineWidth = 2;
      g.beginPath(); g.moveTo(0, -9); g.lineTo(7, 7); g.lineTo(-7, 7); g.closePath(); g.fill(); g.stroke();
      g.restore();
    }
  }, [base]);

  const near = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * WORLD_LIMIT * 2 - WORLD_LIMIT;
    const z = ((e.clientY - r.top) / r.height) * WORLD_LIMIT * 2 - WORLD_LIMIT;
    let best = '', bd = 40;
    const test = (px: number, pz: number, name: string) => { const d = Math.hypot(px - x, pz - z); if (d < bd) { bd = d; best = name; } };
    for (const v of VILLAGES) if (gs.discLocs.includes('v:' + v.id)) test(v.x, v.z, v.name);
    for (const a of ARENAS) if (gs.discLocs.includes(a.id)) test(a.x, a.z, `${a.name} (guardian ${gs.bossesDone.includes(a.boss) ? 'defeated' : 'awaits'})`);
    for (const h of HIDDEN) if (gs.discLocs.includes(h.id)) test(h.x, h.z, h.name);
    for (const c of CAMPS) if (gs.discLocs.includes('c:' + c.id)) test(c.x, c.z, `${c.name} ${gs.cleared.includes(c.id) ? '(cleared)' : '(Order camp)'}`);
    test(GATE_POS[0], GATE_POS[1], 'Sanctuary Gate');
    setHover(best);
  };

  const travel = VILLAGES.filter((v) => gs.discLocs.includes('v:' + v.id));
  return (
    <Modal title="World Map" onClose={() => gs.setPanel(null)} wide>
      <div className="grid md:grid-cols-[auto_1fr] gap-5">
        <div>
          <canvas
            ref={ref}
            width={S}
            height={S}
            onMouseMove={near}
            onMouseLeave={() => setHover('')}
            className="rounded-2xl border border-white/20 max-w-full shadow-xl"
            style={{ width: 'min(620px, 60vh)', height: 'min(620px, 60vh)' }}
          />
          <div className="text-xs mt-2 h-4 text-amber-200 font-medium">{hover}</div>
        </div>
        <div className="space-y-3 text-sm">
          <div className="font-black text-amber-300 tracking-[0.18em] text-xs">LEGEND</div>
          <div className="grid grid-cols-2 gap-1.5 text-xs text-white/80">
            <span className="flex items-center gap-2"><span className="w-3 h-3 rounded-sm bg-[#ffe04a] border border-black/50 inline-block" /> Settlement</span>
            <span className="flex items-center gap-2"><span className="w-3 h-3 rounded-full bg-[#ff4af0] border border-black/50 inline-block" /> Guardian arena</span>
            <span className="flex items-center gap-2"><span className="w-3 h-3 rounded-full bg-[#4affc0] border border-black/50 inline-block" /> Hidden discovery</span>
            <span className="flex items-center gap-2"><span className="w-3 h-3 rounded-full bg-[#ff3a4a] border border-black/50 inline-block" /> Order camp</span>
            <span className="flex items-center gap-2"><span className="w-3 h-3 rotate-45 bg-white border border-red-700 inline-block" /> Player</span>
            <span className="flex items-center gap-2"><span className="w-3 h-3 rounded-full bg-[#7affd8] border border-black/50 inline-block" /> Gate / Sanctuary</span>
          </div>
          <div className="font-black text-amber-300 tracking-[0.18em] text-xs pt-1">REGIONS</div>
          <div className="space-y-1.5 max-h-[28vh] overflow-y-auto pr-1">
            {REGIONS.map((r) => (
              <div key={r.id} className="flex gap-2 items-start">
                <span className="w-3 h-3 rounded-full mt-1 shrink-0 ring-1 ring-white/20" style={{ background: gs.discRegions.includes(r.id) ? r.color : '#444' }} />
                <div className="text-xs">
                  <b>{gs.discRegions.includes(r.id) ? r.name : '???'}</b>
                  <div className="opacity-70 leading-relaxed">{gs.discRegions.includes(r.id) ? r.desc : 'Undiscovered — keep exploring!'}</div>
                </div>
              </div>
            ))}
          </div>
          <div className="text-xs rounded-lg bg-white/5 border border-white/10 px-3 py-2 flex flex-wrap gap-x-4 gap-y-1">
            <span>Hidden discoveries: <b className="text-emerald-300">{HIDDEN.filter((h) => gs.discLocs.includes(h.id)).length}/{HIDDEN.length}</b></span>
            <span>Camps cleared: <b>{gs.cleared.length}/{CAMPS.length}</b></span>
          </div>
          {travel.length > 0 && (
            <>
              <div className="font-black text-amber-300 tracking-[0.18em] text-xs pt-1">FAST TRAVEL</div>
              <div className="flex flex-wrap gap-2">
                {travel.map((v) => (
                  <Btn key={v.id} small tone="blue" disabled={!!rt.siege} onClick={() => { gs.setPanel(null); setTimeout(() => teleportPlayer(v.x + 8, v.z + 8), 80); }}>
                    {v.name}
                  </Btn>
                ))}
              </div>
            </>
          )}
        </div>
      </div>
    </Modal>
  );
}

export function Journal() {
  const gs = useGame();
  const groups = [['Main Story', QUESTS.filter((q) => q.main)], ['Guardians', QUESTS.filter((q) => q.guardian)], ['Side Activities', QUESTS.filter((q) => !q.main && !q.guardian)]] as const;
  return (
    <Modal title="Quest Journal" onClose={() => gs.setPanel(null)} wide>
      <div className="mb-4 rounded-xl bg-emerald-400/10 p-3 text-sm">
        <b>Exploration: {explorationCount(gs.discLocs)} landmarks</b>
        <p className="text-white/70">{(() => { const next = EXPLORATION_REWARDS.find((r) => !gs.flags['explorer_' + r.n]); return next ? `Next: ${next.name} at ${next.n} landmarks · ${next.coins} coins + ${next.amount} ${ITEMS[next.item]?.name ?? next.item}` : 'All exploration milestones claimed!'; })()}</p>
        <p className="text-white/60 text-xs mt-1">Direction hints use the surface map. Cave objectives point to their entrance. Open Map for terrain and discovered travel points.</p>
      </div>
      <div className="grid md:grid-cols-3 gap-5">
        {groups.map(([name, list]) => (
          <div key={name} className="space-y-3">
            <div className="font-black text-amber-300 tracking-[0.18em] text-xs">{name.toUpperCase()}</div>
            {list.filter((q) => gs.quests[q.id]).length === 0 && <div className="text-xs text-white/50">Nothing here yet.</div>}
            {list.filter((q) => gs.quests[q.id]).map((q) => {
              const st = gs.quests[q.id];
              const done = st.state === 'done';
              return (
                <div key={q.id} className={`rounded-xl border p-3.5 ${done ? 'border-emerald-500/30 bg-emerald-900/15 opacity-75' : 'border-amber-300/30 bg-white/5'}`}>
                  <div className="font-black text-sm flex items-start gap-2"><span className={done ? 'text-emerald-300' : 'text-amber-300'}>{done ? '✓' : '◆'}</span><span>{q.title}</span></div>
                  <div className="text-xs text-white/70 mt-1 leading-relaxed">{q.desc}</div>
                  <div className="mt-2 space-y-1">
                    {q.objs.map((o, i) => (
                      <div key={o.id} className="text-xs flex justify-between gap-2">
                        <span className={st.prog[i] >= o.n ? 'line-through opacity-60' : ''}>• {o.text}
                          {st.state === 'active' && st.prog[i] < o.n && (() => { const target = objectiveDestination(o); return target ? <span className="block mt-1 text-cyan-200">{target.name} · {travelHint(rt.player?.pos ?? gs.pos ?? { x: 0, z: 36 }, target)} · ({target.x}, {target.z})</span> : null; })()}
                          {o.type === 'puzzle' && o.key && st.state === 'active' && <span className="block mt-1 text-amber-200/80">{PUZZLE_BY_ID[o.key]?.clue}</span>}
                        </span>
                        {o.n > 1 && <span className="tabular-nums text-white/70">{st.prog[i]}/{o.n}</span>}
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </Modal>
  );
}

export function Inventory() {
  const gs = useGame();
  const items = Object.keys(gs.inv).filter((k) => gs.inv[k] > 0 && ITEMS[k]);
  return (
    <Modal title="Inventory" onClose={() => gs.setPanel(null)}>
      <div className="flex flex-wrap items-center gap-4 mb-4 text-sm">
        <span className="px-3 py-1.5 rounded-lg bg-amber-500/15 border border-amber-300/30 text-amber-200 font-bold">Coins: {gs.coins}</span>
        <span className="px-3 py-1.5 rounded-lg bg-yellow-500/10 border border-yellow-300/20 text-yellow-200 font-semibold">Star Shards: {gs.inv.starShard ?? 0}</span>
      </div>
      <div className="grid sm:grid-cols-2 gap-2.5">
        {items.length === 0 && <div className="text-white/60">Empty. Explore to find items!</div>}
        {items.map((id) => {
          const it = ITEMS[id];
          return (
            <div key={id} className="rounded-xl bg-white/5 border border-white/10 p-3 flex gap-3 items-center">
              <div className="w-10 h-10 rounded-full flex items-center justify-center text-lg font-black shrink-0 shadow-inner" style={{ background: it.color + '33', color: it.color, border: `2px solid ${it.color}` }}>{it.icon}</div>
              <div className="flex-1 min-w-0">
                <div className="font-bold">{it.name} <span className="text-amber-300">×{gs.inv[id]}</span></div>
                <div className="text-[11px] text-white/60 leading-tight mt-0.5">{it.desc}</div>
              </div>
              {(it.kind === 'heal' || id === 'rareCandy' || id === 'berry') && (
                <Btn
                  small
                  tone="green"
                  onClick={() => {
                    if (id === 'berry') {
                      const m = gs.mons[gs.activeUid];
                      if (m.hp < maxHpOf(m)) playerHealItem(id);
                      else gs.notify('HP is full. Throw berries at wild Pokémon with Z!', 'info');
                    } else if (!playerHealItem(id)) gs.notify('No effect right now.', 'info');
                  }}
                >
                  Use
                </Btn>
              )}
              {it.kind === 'ball' && (
                <Btn small tone={gs.ballSel === id ? 'amber' : 'slate'} onClick={() => useGame.setState({ ballSel: id })}>
                  {gs.ballSel === id ? 'Selected' : 'Select'}
                </Btn>
              )}
            </div>
          );
        })}
      </div>
    </Modal>
  );
}

export function Shop() {
  const gs = useGame();
  return (
    <Modal title="Poké Mart" onClose={() => gs.setPanel(null)}>
      <div className="text-amber-300 font-bold mb-3">Your coins: {gs.coins}</div>
      <div className="grid gap-2.5">
        {SHOP.map((id) => {
          const it = ITEMS[id];
          return (
            <div key={id} className="flex items-center gap-3 rounded-xl bg-white/5 border border-white/10 p-3">
              <div className="w-10 h-10 rounded-full flex items-center justify-center font-black shrink-0" style={{ color: it.color, border: `2px solid ${it.color}`, background: it.color + '22' }}>{it.icon}</div>
              <div className="flex-1 min-w-0">
                <div className="font-bold">{it.name} <span className="text-xs text-white/50">(have {gs.inv[id] ?? 0})</span></div>
                <div className="text-xs text-white/60 mt-0.5">{it.desc}</div>
              </div>
              <Btn small tone="amber" disabled={gs.coins < (it.price ?? 0)} onClick={() => gs.buy(id)}>{it.price} coins</Btn>
            </div>
          );
        })}
      </div>
    </Modal>
  );
}

export function Tutor() {
  const gs = useGame(); const [uid, setUid] = useState(gs.activeUid);
  const owned = Object.values(gs.mons).filter((mon) => !!ALL_SPECIES[mon.sp]);
  const m = gs.mons[uid] && ALL_SPECIES[gs.mons[uid].sp] ? gs.mons[uid] : owned[0];
  if (!m) return <Modal title="Move Tutor" onClose={() => gs.setPanel(null)}><p className="text-sm text-white/70">You have no Pokémon to teach yet.</p></Modal>;
  return (
    <Modal title="Move Tutor" onClose={() => gs.setPanel(null)}>
      <div className="text-sm mb-3 text-white/80">Trade <b className="text-yellow-300">Star Shards</b> (you have {gs.inv.starShard ?? 0}) to teach powerful moves. Equip them in Team &gt; Moves.</div>
      <div className="flex gap-2 mb-3 flex-wrap">
        {owned.map((mon) => (
          <Btn key={mon.uid} small tone={mon.uid === m.uid ? 'amber' : 'slate'} onClick={() => setUid(mon.uid)}>
            {ALL_SPECIES[mon.sp].name}{mon.nick ? ` "${mon.nick}"` : ''}
          </Btn>
        ))}
      </div>
      <div className="grid gap-2.5">
        {TUTOR_MOVES.map((mv) => {
          const has = m.learned.includes(mv.id);
          return (
            <div key={mv.id} className="flex items-center gap-3 rounded-xl bg-white/5 border border-white/10 p-3">
              <Chip t={mv.type} />
              <div className="flex-1 min-w-0">
                <div className="font-bold flex flex-wrap items-center gap-2">
                  <span>{mv.name}</span>
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-white/10 uppercase tracking-wide">{mv.kind}</span>
                  {mv.status && <span className="text-[10px] px-1.5 py-0.5 rounded bg-black/30 uppercase" style={{ color: TYPE_COLORS[mv.type] }}>{mv.status.s} {Math.round(mv.status.p * 100)}%</span>}
                </div>
                <div className="text-xs text-white/65 mt-1">{mv.fixed ? 'Fixed damage' : mv.power ? `${mv.power} power` : 'Utility'} | {mv.cd}s cooldown | {mv.cost ?? 0} energy{mv.crit ? ` | ${Math.round(mv.crit * 100)}% crit` : ''}{mv.heal ? ` | drains ${Math.round(mv.heal * 100)}%` : ''}</div>
                <div className="text-xs text-white/60 mt-0.5">{mv.desc}</div>
              </div>
              <Btn small tone="green" disabled={has || (gs.inv.starShard ?? 0) < (mv.tutor ?? 0)} onClick={() => gs.learnTutor(uid, mv.id)}>
                {has ? 'Known' : `Shard ${mv.tutor}`}
              </Btn>
            </div>
          );
        })}
      </div>
    </Modal>
  );
}
