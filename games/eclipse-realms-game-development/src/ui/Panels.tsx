import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useUI } from '../state/store';
import type { Engine } from '../game/engine';
import { ITEMS, RARITY_COLOR, RECIPES, SHOP_STOCK, SKILL_GARDEN } from '../game/data/items';
import { ELEMENTS, WEAPONS, WEAPON_IDS } from '../game/data/combat';
import * as P from '../game/systems/progression';
import { ALL_QUESTS, QUEST_BY_ID, RECORD_TEXT, SIDE_QUESTS, ENDINGS } from '../game/data/story';
import { CREATURES } from '../game/data/creatures';
import { BOSSES } from '../game/data/bosses';
import { OBJECTS, REGIONS, NPCS } from '../game/data/world';
import { loadRecords } from '../game/core/save';
import { TRIALS } from '../game/systems/modes';
import type { GearSlot, Profile } from '../game/types';

export function Window({ title, onClose, children, wide }: { title: string; onClose?: () => void; children: ReactNode; wide?: boolean }) {
  return (
    <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/55 p-3 backdrop-blur-[2px]">
      <div className={`glass flex max-h-full w-full flex-col rounded-2xl ${wide ? 'max-w-5xl' : 'max-w-2xl'}`}>
        <div className="flex items-center justify-between border-b border-amber-300/20 px-5 py-3">
          <h2 className="title-font text-xl font-bold text-amber-200">{title}</h2>
          {onClose && <button className="btn !py-1 text-sm" onClick={onClose}>✕ Close</button>}
        </div>
        <div className="scroll overflow-y-auto p-5 text-sm">{children}</div>
      </div>
    </div>
  );
}

const Tabs = ({ tabs, value, onChange }: { tabs: string[]; value: string; onChange: (t: string) => void }) => (
  <div className="mb-3 flex flex-wrap gap-1.5">{tabs.map((t) => <button key={t} className={`btn !py-1 ${value === t ? '!border-amber-300 brightness-150' : 'opacity-70'}`} onClick={() => onChange(t)}>{t}</button>)}</div>
);

const costText = (p: Profile, cost: [string, number][], gold: number) => (
  <span className="text-xs">
    {cost.map(([i, n]) => <span key={i} className={`mr-2 ${(p.inv[i] ?? 0) >= n ? 'text-emerald-300' : 'text-rose-300'}`}>{ITEMS[i].icon}{ITEMS[i].name} {p.inv[i] ?? 0}/{n}</span>)}
    {gold > 0 && <span className={p.gold >= gold ? 'text-emerald-300' : 'text-rose-300'}>🪙{gold}</span>}
  </span>
);

const SLOTS: GearSlot[] = ['armor', 'helmet', 'gloves', 'boots', 'accessory', 'relic'];
const RORDER = ['common', 'uncommon', 'rare', 'epic', 'legendary', 'mythic'];

export function Inventory({ engine, done }: { engine: Engine; done: () => void }) {
  const [tab, setTab] = useState('Equipment');
  const [sort, setSort] = useState('Rarity');
  const bump = useUI((s) => s.bump);
  const p = engine.profile;
  const s = P.computeStats(p);
  const act = (f: () => unknown) => { f(); engine.player.refresh(); engine.audio.play('ui'); bump(); };
  const items = Object.entries(p.inv).filter(([, n]) => n > 0).sort((a, b) => {
    const x = ITEMS[a[0]], y = ITEMS[b[0]];
    return sort === 'Name' ? x.name.localeCompare(y.name) : sort === 'Type' ? x.type.localeCompare(y.type) : RORDER.indexOf(y.rarity) - RORDER.indexOf(x.rarity);
  });
  return (
    <Window title={`Inventory · ${p.gold} gold`} onClose={done} wide>
      <Tabs tabs={['Equipment', 'Weapons', 'Items', 'Character']} value={tab} onChange={setTab} />
      {tab === 'Equipment' && (
        <div className="space-y-1.5">
          {[...p.gear].sort((a, b) => SLOTS.indexOf(a.slot) - SLOTS.indexOf(b.slot) || RORDER.indexOf(b.rarity) - RORDER.indexOf(a.rarity)).map((g) => {
            const on = p.equipped[g.slot] === g.uid;
            const c = P.gearUpgradeCost(g);
            return (
              <div key={g.uid} className={`flex flex-wrap items-center gap-2 rounded-lg border p-2 ${on ? 'border-amber-300/70 bg-amber-300/10' : 'border-white/10'}`}>
                <div className="min-w-48 flex-1">
                  <b style={{ color: RARITY_COLOR[g.rarity] }}>{g.name}{g.level ? ` +${g.level}` : ''}</b> <span className="text-xs opacity-60">{g.rarity} {g.slot}</span>
                  <div className="text-xs opacity-80">{g.atk ? `ATK ${g.atk}  ` : ''}{g.def ? `DEF ${g.def}  ` : ''}{g.hp ? `HP ${g.hp}  ` : ''}{g.crit ? `CRIT ${g.crit}%  ` : ''}{g.luck ? `LUCK ${g.luck}  ` : ''}{g.heat ? '🔥 Heat ward  ' : ''}· Durability {Math.round(g.durability)}%</div>
                  {g.level < 5 && <div>{costText(p, c.cost, c.gold)}</div>}
                </div>
                <button className="btn !py-0.5" onClick={() => act(() => (on ? delete p.equipped[g.slot] : (p.equipped[g.slot] = g.uid)))}>{on ? 'Unequip' : 'Equip'}</button>
                <button className="btn !py-0.5" disabled={g.level >= 5 || !P.canAfford(p, c.cost, c.gold)} onClick={() => act(() => P.upgradeGear(p, g.uid))}>Upgrade</button>
                <button className="btn !py-0.5" disabled={on} onClick={() => act(() => engine.sellGear(g.uid))}>Sell {P.gearSellValue(g)}</button>
              </div>
            );
          })}
        </div>
      )}
      {tab === 'Weapons' && (
        <div className="grid gap-2 md:grid-cols-2">
          {WEAPON_IDS.map((id) => {
            const w = WEAPONS[id], st = p.weapons[id], c = P.weaponUpgradeCost(st.level);
            return (
              <div key={id} className={`rounded-lg border p-2.5 ${p.weapon === id ? 'border-amber-300/70 bg-amber-300/10' : 'border-white/10'} ${st.owned ? '' : 'opacity-50'}`}>
                <b>{w.icon} {w.name} {st.level ? `+${st.level}` : ''}</b> {st.enchant && <span style={{ color: ELEMENTS[st.enchant].css }}>({ELEMENTS[st.enchant].name})</span>}
                <div className="text-xs opacity-70">{w.advantage}</div>
                <div className="text-xs">Q: <b>{w.ability.name}</b> — {w.ability.desc}</div>
                <div className="text-xs">Power {Math.round(P.weaponPower(p, id))} · Mastery {Math.min(10, Math.floor(st.mastery / 60))}/10 · Durability {Math.round(st.durability)}%</div>
                {st.owned ? (
                  <>
                    <div className="mt-1">{st.level < 10 && costText(p, c.cost, c.gold)}</div>
                    <div className="mt-1 flex flex-wrap items-center gap-1">
                      <button className="btn !py-0.5" onClick={() => act(() => engine.player.switchWeapon(id))} disabled={p.weapon === id}>Wield</button>
                      <button className="btn !py-0.5" disabled={st.level >= 10 || !P.canAfford(p, c.cost, c.gold)} onClick={() => act(() => P.upgradeWeapon(p, id))}>Upgrade</button>
                      <span className="ml-2 text-xs opacity-70">Enchant (2 mats + 100g):</span>
                      {p.elements.map((e) => <button key={e} title={`${ELEMENTS[e].name}: 2× ${ITEMS[P.ENCHANT_MATERIAL[e]].name}`} className="btn !px-1.5 !py-0" disabled={(p.inv[P.ENCHANT_MATERIAL[e]] ?? 0) < 2 || p.gold < 100} onClick={() => act(() => P.enchantWeapon(p, id, e))}>{ELEMENTS[e].icon}</button>)}
                    </div>
                  </>
                ) : <div className="mt-1 text-xs text-amber-200">Locked — earned through the main story.</div>}
              </div>
            );
          })}
        </div>
      )}
      {tab === 'Items' && (
        <>
          <div className="mb-2 flex items-center gap-2 text-xs">Sort: <Tabs tabs={['Rarity', 'Name', 'Type']} value={sort} onChange={setSort} /></div>
          <div className="grid gap-1.5 md:grid-cols-2">
            {items.map(([id, n]) => {
              const it = ITEMS[id];
              return (
                <div key={id} className="flex items-center gap-2 rounded-lg border border-white/10 p-2">
                  <span className="text-xl">{it.icon}</span>
                  <div className="flex-1"><b style={{ color: RARITY_COLOR[it.rarity] }}>{it.name}</b> ×{n} <span className="text-[10px] uppercase opacity-50">{it.type}</span><div className="text-xs opacity-70">{it.desc}</div></div>
                  {it.use && <button className="btn !py-0.5" onClick={() => act(() => engine.useItem(id))}>Use</button>}
                </div>
              );
            })}
            {!items.length && <div className="opacity-60">Your pack is empty.</div>}
          </div>
        </>
      )}
      {tab === 'Character' && (
        <div className="grid gap-4 md:grid-cols-2">
          <div>
            <h3 className="title-font mb-1 text-amber-200">Attributes · {p.attrPoints} points</h3>
            {([['vigor', 'Vigor', '+18 HP, +1 DEF'], ['might', 'Might', '+3 attack'], ['spirit', 'Spirit', '+8 mana, +3.5% skill power'], ['agility', 'Agility', 'speed, stamina, crit'], ['fortune', 'Fortune', '+luck, +crit, +crit damage']] as const).map(([k, n, d]) => (
              <div key={k} className="mb-1 flex items-center gap-2"><b className="w-16">{n}</b><span className="w-8 text-right">{p.attrs[k]}</span><span className="flex-1 text-xs opacity-60">{d}</span><button className="btn !py-0" disabled={p.attrPoints < 1} onClick={() => act(() => P.spendAttr(p, k))}>+</button></div>
            ))}
          </div>
          <div>
            <h3 className="title-font mb-1 text-amber-200">Statistics</h3>
            {[['Level', p.level], ['Experience', `${p.xp} / ${P.xpToNext(p.level)}`], ['Health', s.maxHp], ['Mana', s.maxMana], ['Stamina', s.maxStamina], ['Attack', s.attack], ['Defense', s.defense], ['Luck', s.luck], ['Critical chance', `${s.crit.toFixed(1)}%`], ['Critical damage', `${Math.round(s.critDmg * 100)}%`], ['Movement speed', `${Math.round(s.speed * 100)}%`]].map(([k, v]) => (
              <div key={k} className="flex justify-between border-b border-white/5 py-0.5"><span className="opacity-70">{k}</span><b>{v}</b></div>
            ))}
          </div>
        </div>
      )}
    </Window>
  );
}

export function Skills({ engine, done }: { engine: Engine; done: () => void }) {
  const bump = useUI((s) => s.bump);
  const p = engine.profile;
  return (
    <Window title={`Skill Garden · ${p.skillPoints} skill points`} onClose={done} wide>
      <div className="grid gap-3 md:grid-cols-3">
        {SKILL_GARDEN.map((b) => (
          <div key={b.branch} className="rounded-xl border p-3" style={{ borderColor: b.color + '55' }}>
            <div className="title-font mb-2 font-bold" style={{ color: b.color }}>{b.icon} {b.branch}</div>
            {b.nodes.map((n, i) => {
              const owned = p.skills.includes(n.id);
              return (
                <div key={n.id}>
                  {i > 0 && <div className="ml-5 h-2.5 w-0.5" style={{ background: owned ? b.color : '#ffffff22' }} />}
                  <button disabled={owned || !P.canLearn(p, n.id)} onClick={() => { P.learn(p, n.id); engine.player.refresh(); engine.audio.play('levelup'); bump(); }}
                    className="btn w-full text-left disabled:!cursor-default" style={owned ? { opacity: 1, borderColor: b.color, background: b.color + '33' } : undefined}>
                    <b>{owned ? '✿ ' : '○ '}{n.name}</b><div className="text-xs opacity-80">{n.desc}</div>
                  </button>
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </Window>
  );
}

export function Journal({ engine, done }: { engine: Engine; done: () => void }) {
  const [tab, setTab] = useState('Active');
  const bump = useUI((s) => s.bump);
  const p = engine.profile;
  return (
    <Window title="Quest Journal" onClose={done}>
      <Tabs tabs={['Active', 'Completed', 'Records']} value={tab} onChange={setTab} />
      {engine.mode !== 'story' && tab !== 'Records' && <div className="opacity-70">Quests are tracked in Story Adventure.</div>}
      {engine.mode === 'story' && tab === 'Active' && ALL_QUESTS.filter((q) => p.quests[q.id] && !p.quests[q.id].done).map((q) => (
        <div key={q.id} className={`mb-2 rounded-lg border p-3 ${p.tracked === q.id ? 'border-amber-300/70' : 'border-white/10'}`}>
          <div className="flex justify-between"><b className={q.main ? 'text-amber-300' : 'text-cyan-200'}>{q.main ? '★ ' : ''}{q.name}</b><button className="btn !py-0 text-xs" onClick={() => { p.tracked = q.id; bump(); }}>{p.tracked === q.id ? 'Tracked' : 'Track'}</button></div>
          <div className="text-xs italic opacity-70">{q.summary}</div>
          {q.steps.map((s, i) => i <= p.quests[q.id].step && <div key={i} className={`text-xs ${i < p.quests[q.id].step ? 'line-through opacity-40' : ''}`}>• {s.text} {i === p.quests[q.id].step && engine.quests.progress(q.id)}</div>)}
        </div>
      ))}
      {engine.mode === 'story' && tab === 'Completed' && ALL_QUESTS.filter((q) => p.quests[q.id]?.done).map((q) => <div key={q.id} className="mb-1">✔ <b>{QUEST_BY_ID[q.id].name}</b> <span className="text-xs opacity-60">{q.summary}</span></div>)}
      {tab === 'Records' && OBJECTS.filter((o) => o.kind === 'record').map((o) => (
        <div key={o.id} className="mb-2 rounded-lg border border-white/10 p-3">
          <b>{p.records.includes(o.id) ? o.name : '??? — undiscovered'}</b>
          {p.records.includes(o.id) && RECORD_TEXT[o.id].map((t) => <p key={t} className="text-xs italic opacity-80">{t}</p>)}
        </div>
      ))}
    </Window>
  );
}

export function Bestiary({ engine, done }: { engine: Engine; done: () => void }) {
  const [tab, setTab] = useState('Creatures');
  const p = engine.profile;
  return (
    <Window title="Bestiary" onClose={done} wide>
      <Tabs tabs={['Creatures', 'Bosses & Legends']} value={tab} onChange={setTab} />
      <div className="grid gap-2 md:grid-cols-2">
        {tab === 'Creatures' && Object.values(CREATURES).map((c) => {
          const e = p.bestiary[c.id];
          return (
            <div key={c.id} className={`rounded-lg border border-white/10 p-2 ${e ? '' : 'opacity-35'}`}>
              <b>{e ? c.name : '???'}</b> <span className="text-xs opacity-60">{REGIONS[c.region].name} · {e ? c.temper : 'unknown'}</span>
              {e && <div className="text-xs">{c.info}<br />Attack: {c.attack} · Weak: {c.weak ?? '—'} · Resists: {c.resist ?? '—'}<br />Drops: {c.drops.map(([i]) => ITEMS[i].name).join(', ')}<br /><span className="text-amber-200">Defeated {e.kills}</span></div>}
            </div>
          );
        })}
        {tab === 'Bosses & Legends' && Object.values(BOSSES).map((b) => {
          const e = p.bestiary[b.id], log = p.bossLog[b.id];
          return (
            <div key={b.id} className={`rounded-lg border border-white/10 p-2 ${e ? '' : 'opacity-45'}`}>
              <b>{e || !b.hidden ? b.name : '??? Legendary creature'}</b> <span className="text-xs opacity-60">{REGIONS[b.region].name} · {b.tier} · Lv {b.level}</span>
              {e ? <div className="text-xs">{b.personality}<br />Weak: {b.weak} · Resists: {b.resist}<br />Weak point: {b.weakpoint}<br />Attacks: {[...new Set(b.phases.flatMap((ph) => ph.attacks))].join(', ')}<br />Drops: {b.reward.name}, {b.materials.map(([m]) => ITEMS[m].name).join(', ')}<br /><span className="text-amber-200">Victories {log?.kills ?? 0} · Defeats {log?.deaths ?? 0} {log?.best ? `· Best ${log.best}s` : ''}</span></div>
                : <div className="text-xs">Not yet encountered. {b.hidden ? 'Follow strange tracks.' : ''}</div>}
            </div>
          );
        })}
      </div>
    </Window>
  );
}

export function Crafting({ engine, done }: { engine: Engine; done: () => void }) {
  const [tab, setTab] = useState(engine.shopMode === 'cook' ? 'Cooking' : engine.shopMode === 'alchemy' ? 'Alchemy' : 'Forge');
  const bump = useUI((s) => s.bump);
  const toast = useUI((s) => s.toast);
  const p = engine.profile;
  const station = tab === 'Cooking' ? 'cook' : tab === 'Alchemy' ? 'alchemy' : 'forge';
  return (
    <Window title="Crafting" onClose={done}>
      <Tabs tabs={['Forge', 'Alchemy', 'Cooking']} value={tab} onChange={setTab} />
      {station === 'forge' && (
        <div className="mb-3 flex items-center justify-between rounded-lg border border-amber-300/30 p-2">
          <span>Repair all equipment — 🪙{P.repairCost(p)}</span>
          <button className="btn" disabled={!P.repairCost(p) || p.gold < P.repairCost(p)} onClick={() => { P.repairAll(p); engine.audio.play('mine'); engine.player.refresh(); bump(); }}>Repair</button>
        </div>
      )}
      {RECIPES.filter((r) => r.station === station).map((r) => {
        const gear = r.out.startsWith('gear:') ? r.out.split(':') : null;
        return (
          <div key={r.id} className="mb-1.5 flex items-center gap-2 rounded-lg border border-white/10 p-2">
            <div className="flex-1"><b>{gear ? <span style={{ color: RARITY_COLOR[gear[2] as keyof typeof RARITY_COLOR] }}>{gear[2]} {gear[1]}</span> : `${ITEMS[r.out].icon} ${ITEMS[r.out].name}`}</b><div>{costText(p, r.cost, r.gold)}</div></div>
            <button className="btn" disabled={!P.canAfford(p, r.cost, r.gold)} onClick={() => { const n = P.craft(p, r.id); if (n) { toast(`Crafted ${n}`, 'good'); engine.audio.play('pickup'); } bump(); }}>Craft</button>
          </div>
        );
      })}
      <div className="text-xs opacity-60">Weapon upgrades and enchantments are in Inventory → Weapons.</div>
    </Window>
  );
}

export function Shop({ engine, done }: { engine: Engine; done: () => void }) {
  const [tab, setTab] = useState('Buy');
  const bump = useUI((s) => s.bump);
  const p = engine.profile;
  return (
    <Window title={`Merchant · ${p.gold} gold`} onClose={done}>
      <Tabs tabs={['Buy', 'Sell']} value={tab} onChange={setTab} />
      {tab === 'Buy' && SHOP_STOCK.map(([id, price]) => (
        <div key={id} className="mb-1 flex items-center gap-2 rounded-lg border border-white/10 p-2">
          <span>{ITEMS[id].icon}</span><div className="flex-1"><b>{ITEMS[id].name}</b> <span className="text-xs opacity-60">owned {p.inv[id] ?? 0}</span><div className="text-xs opacity-70">{ITEMS[id].desc}</div></div>
          <button className="btn" disabled={p.gold < price} onClick={() => { engine.buy(id); bump(); }}>🪙{price}</button>
        </div>
      ))}
      {tab === 'Sell' && Object.entries(p.inv).filter(([id, n]) => n > 0 && ITEMS[id].value > 0).map(([id, n]) => (
        <div key={id} className="mb-1 flex items-center gap-2 rounded-lg border border-white/10 p-2">
          <span>{ITEMS[id].icon}</span><div className="flex-1">{ITEMS[id].name} ×{n}</div>
          <button className="btn" onClick={() => { engine.sell(id); bump(); }}>Sell 🪙{Math.ceil(ITEMS[id].value * 0.5)}</button>
        </div>
      ))}
    </Window>
  );
}

export function Storage({ engine, done }: { engine: Engine; done: () => void }) {
  const bump = useUI((s) => s.bump);
  const p = engine.profile;
  const move = (from: Record<string, number>, to: Record<string, number>, id: string) => {
    to[id] = (to[id] ?? 0) + from[id];
    delete from[id];
    engine.audio.play('ui');
    bump();
  };
  const col = (title: string, from: Record<string, number>, to: Record<string, number>, arrow: string) => (
    <div>
      <h3 className="title-font mb-1 text-amber-200">{title}</h3>
      {Object.entries(from).filter(([id, n]) => n > 0 && ITEMS[id].type !== 'quest').map(([id, n]) => (
        <button key={id} className="btn mb-1 flex w-full justify-between" onClick={() => move(from, to, id)}><span>{ITEMS[id].icon} {ITEMS[id].name} ×{n}</span><span>{arrow}</span></button>
      ))}
    </div>
  );
  return (
    <Window title="Inn Storage" onClose={done}>
      <p className="mb-2 text-xs opacity-70">Stored materials are safe from the death penalty.</p>
      <div className="grid grid-cols-2 gap-3">{col('Carried', p.inv, p.storage, '→')}{col('Stored', p.storage, p.inv, '←')}</div>
    </Window>
  );
}

export function Board({ engine, done }: { engine: Engine; done: () => void }) {
  const p = engine.profile;
  const bump = useUI((s) => s.bump);
  return (
    <Window title="Hunter's Guild · Quest Board" onClose={done}>
      {engine.mode === 'story' && SIDE_QUESTS.map((q) => (
        <div key={q.id} className="mb-1.5 flex items-center gap-2 rounded-lg border border-white/10 p-2">
          <div className="flex-1"><b>{q.name}</b><div className="text-xs opacity-70">{q.summary} — {NPCS.find((n) => n.id === q.giver)?.name} · {q.reward.xp} XP, {q.reward.gold}g</div></div>
          {p.quests[q.id] ? <span className="text-xs text-amber-200">{p.quests[q.id].done ? 'Completed' : 'Active'}</span> : <button className="btn" disabled={!engine.quests.available(q)} onClick={() => { engine.quests.start(q.id); bump(); }}>Accept</button>}
        </div>
      ))}
      <h3 className="title-font mt-3 text-amber-200">Legendary leads</h3>
      {[['Moonhorn Ancient', 'Silver hoofprints west of Hearthglen. Night only.'], ['Drowned Colossus', 'Wet prints north of Saltmere.'], ['Magma Behemoth', 'Glassed footprints south-east of Cinderhold.'], ['Tempest Roc', 'Crackling feathers in Halcyon.'], ['Rimefang Wyrm', 'A road-wide furrow north-east of Snowrest.']].map(([n, t]) => <div key={n} className="text-xs"><b>{n}</b> — {t}</div>)}
    </Window>
  );
}

export function BossRecords({ engine, done }: { engine: Engine; done: () => void }) {
  const r = loadRecords();
  const p = engine.profile;
  return (
    <Window title="Boss Records" onClose={done}>
      <div className="mb-3">Boss Rush best: <b>{r.bossRush}/7</b> · Survival best wave: <b>{r.survival}</b> · Expeditions extracted: <b>{r.expeditions}</b></div>
      <div className="mb-2 text-xs">{Object.entries(r.trials).map(([k, v]) => <span key={k} className="mr-3">{TRIALS[k]?.name}: {v}</span>)}</div>
      {Object.values(BOSSES).map((b) => {
        const l = p.bossLog[b.id];
        return <div key={b.id} className="flex justify-between border-b border-white/5 py-0.5"><span>{l || !b.hidden ? b.name : '???'}</span><span className="text-xs">{l ? `${l.kills} wins · ${l.deaths} defeats${l.best ? ` · best ${l.best}s` : ''}` : '—'}</span></div>;
      })}
    </Window>
  );
}

export function Fishing({ engine, done }: { engine: Engine; done: () => void }) {
  const [state, setState] = useState<'idle' | 'waiting' | 'bite' | 'result'>('idle');
  const [msg, setMsg] = useState('Cast your line, then strike when the float dips.');
  const timer = useRef(0);
  const biteAt = useRef(0);
  useEffect(() => () => clearTimeout(timer.current), []);
  const press = () => {
    if (state === 'idle' || state === 'result') {
      setState('waiting');
      setMsg('Waiting for a bite...');
      engine.audio.play('splash', 0.5);
      timer.current = window.setTimeout(() => {
        setState('bite'); setMsg('BITE! Strike now!'); biteAt.current = performance.now(); engine.audio.play('warn');
        timer.current = window.setTimeout(() => { setState('result'); setMsg('It slipped away.'); }, 900);
      }, 1200 + Math.random() * 3000);
    } else {
      clearTimeout(timer.current);
      if (state === 'bite') {
        const perfect = performance.now() - biteAt.current < 420;
        engine.catchFish(perfect);
        setMsg(perfect ? 'Perfect strike!' : 'Caught one!');
      } else setMsg('Too early — the fish scattered.');
      setState('result');
    }
  };
  return (
    <Window title="Fishing" onClose={done}>
      <div className="flex flex-col items-center gap-3">
        <div className={`text-6xl ${state === 'bite' ? 'animate-bounce' : state === 'waiting' ? 'animate-pulse' : ''}`}>{state === 'bite' ? '❗' : '🎣'}</div>
        <div>{msg}</div>
        <button className="btn btn-gold px-8 py-2" onMouseDown={press}>{state === 'waiting' || state === 'bite' ? 'Strike!' : 'Cast line'}</button>
        <div className="text-xs opacity-60">Fish in your pack: {engine.profile.inv.fish ?? 0}. Rain brings more.</div>
      </div>
    </Window>
  );
}

export function Ending({ engine }: { engine: Engine }) {
  return (
    <Window title="The Seventh Seal">
      <p className="mb-4 italic">The Devourer lies broken open, its single eye on you. It is not pleading. It is waiting to see what kind of keeper you are.</p>
      <div className="space-y-2">
        <button className="btn w-full text-left" onClick={() => engine.chooseEnding('reseal')}><b>Reseal the seven locks.</b><div className="text-xs opacity-70">Keep the world safe, and keep watch forever.</div></button>
        <button className="btn w-full text-left" onClick={() => engine.chooseEnding('destroy')}><b>Destroy the Devourer.</b><div className="text-xs opacity-70">End the threat — and endings themselves.</div></button>
        <button className="btn w-full text-left" disabled={!engine.canMerge()} onClick={() => engine.chooseEnding('merge')}><b>Become a door, not a wall. ({ENDINGS.merge.name})</b><div className="text-xs opacity-70">Requires Lyra's "Marginalia" quest and a resolve toward truth.</div></button>
      </div>
    </Window>
  );
}
