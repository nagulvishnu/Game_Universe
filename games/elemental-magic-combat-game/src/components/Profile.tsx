import { useState } from "react";
import { ACHIEVEMENTS, CHARACTERS, ITEMS, PASSIVES, STAT_UPGRADES, masteryLevel, masteryProgress, xpForLevel } from "../game/progression";
import { computeStats, titlesOf, unlockedElements, useStore } from "../game/store";
import { ELEMENTS } from "../game/elements";
import { FUSION_IDS } from "../game/fusions";
import { Bar, Btn, ElementBadge, Panel, ScreenFrame } from "./ui";
import { LoadoutPicker, SpellList } from "./pickers";

const TABS = ["Attributes", "Equipment", "Passives", "Mastery", "Cosmetics", "Achievements", "Statistics"] as const;

export function ProfileScreen() {
  const p = useStore((s) => s.profile);
  const st = useStore();
  const [tab, setTab] = useState<(typeof TABS)[number]>("Attributes");
  const { stats } = computeStats(p, false);
  const titles = titlesOf(p);
  return (
    <ScreenFrame title="PLAYER PROFILE" subtitle="Progression applies to PvE. PvP uses normalized stats.">
      <div className="mx-auto grid max-w-6xl grid-cols-[300px_1fr] gap-5">
        <div className="space-y-3">
          <Panel>
            <div className="text-center">
              <div className="mx-auto mb-2 flex h-20 w-20 items-center justify-center rounded-full border-4 border-amber-300 bg-gradient-to-b from-indigo-700 to-fuchsia-800 text-4xl shadow-[0_0_30px_#f59e0b66]">🧙</div>
              <div className="text-2xl font-black text-amber-100" style={{ fontFamily: "Cinzel, Georgia, serif" }}>Level {p.level}</div>
              <select value={p.title} onChange={(e) => st.patch((q) => { q.title = e.target.value; })} className="mt-1 rounded border border-amber-200/30 bg-slate-900 px-2 py-1 text-sm text-amber-200">
                {titles.map((t) => <option key={t}>{t}</option>)}
              </select>
              <div className="mt-3"><Bar value={p.xp} max={xpForLevel(p.level)} h={12} color="linear-gradient(90deg,#a855f7,#f0abfc)" label={`${p.xp} / ${xpForLevel(p.level)} XP`} /></div>
              <div className="mt-3 flex justify-around text-sm"><span className="text-amber-300">✦ {Math.round(p.essence)}</span><span className="text-emerald-300">⭐ {p.points} pts</span></div>
            </div>
          </Panel>
          <Panel title="Combat Stats">
            <div className="space-y-1 text-sm">
              {[["Health", Math.round(stats.hp)], ["Mana", Math.round(stats.mana)], ["Attack", `${Math.round(stats.attack)}%`], ["Defense", stats.defense.toFixed(1)], ["Spell Power", `+${Math.round(stats.spellPower)}%`], ["Crit Chance", `${(stats.critChance * 100).toFixed(0)}%`], ["Crit Damage", `${(stats.critDmg * 100).toFixed(0)}%`], ["Speed", stats.speed.toFixed(1)], ["Cooldown Reduction", `${(stats.cdr * 100).toFixed(0)}%`], ["Mana Regen", `${stats.manaRegen.toFixed(1)}/s`]].map(([k, v]) => (
                <div key={k as string} className="flex justify-between border-b border-white/5 pb-0.5"><span className="text-slate-400">{k}</span><span className="font-bold text-slate-100">{v}</span></div>
              ))}
            </div>
          </Panel>
        </div>
        <div>
          <div className="mb-3 flex flex-wrap gap-2">{TABS.map((t) => <Btn key={t} small variant={tab === t ? "gold" : "dark"} onClick={() => setTab(t)}>{t}</Btn>)}</div>
          {tab === "Attributes" && (
            <Panel title={`Attribute Upgrades — ${p.points} points available`}>
              <div className="grid grid-cols-2 gap-3">
                {STAT_UPGRADES.map((u) => (
                  <div key={u.key} className="flex items-center gap-3 rounded-lg bg-black/30 p-3">
                    <span className="text-2xl">{u.icon}</span>
                    <div className="flex-1"><div className="font-bold text-amber-100">{u.name}</div><div className="text-xs text-slate-400">{u.per} • Rank {p.upgrades[u.key]}/{u.max}</div><Bar value={p.upgrades[u.key]} max={u.max} h={5} color="linear-gradient(90deg,#f59e0b,#fde047)" /></div>
                    <Btn small disabled={p.points < 1 || p.upgrades[u.key] >= u.max} onClick={() => st.upgrade(u.key)}>+</Btn>
                  </div>
                ))}
              </div>
              <p className="mt-3 text-xs text-slate-400">Earn 2 points each level and 1 from each boss victory.</p>
            </Panel>
          )}
          {tab === "Equipment" && (
            <div className="space-y-3">
              {(["weapon", "robe", "relic"] as const).map((slot) => (
                <Panel key={slot} title={slot === "weapon" ? "Staff" : slot === "robe" ? "Robe" : "Relic"}>
                  <div className="grid grid-cols-2 gap-2">
                    {ITEMS.filter((i) => i.slot === slot).map((it) => {
                      const owned = p.itemsOwned.includes(it.id), eq = p.equipped[slot] === it.id;
                      return (
                        <div key={it.id} className={`flex items-center justify-between rounded-lg border p-2 ${eq ? "border-amber-300 bg-amber-300/10" : "border-slate-700 bg-black/30"}`}>
                          <div><div className="font-bold text-slate-100">{it.name}</div><div className="text-xs text-slate-400">{it.desc || "—"}</div>{!owned && <div className="text-[10px] text-amber-300">Lv {it.level} • ✦ {it.cost}</div>}</div>
                          {owned ? <Btn small variant={eq ? "green" : "dark"} onClick={() => st.equip(it.id)}>{eq ? "Equipped" : "Equip"}</Btn> : <Btn small disabled={p.essence < it.cost || p.level < it.level} onClick={() => st.buyItem(it.id)}>Buy</Btn>}
                        </div>
                      );
                    })}
                  </div>
                </Panel>
              ))}
            </div>
          )}
          {tab === "Passives" && (
            <Panel title="Passive Skills (equip up to 3)">
              <div className="grid grid-cols-2 gap-2">
                {PASSIVES.map((ps) => {
                  const owned = p.passivesOwned.includes(ps.id), on = p.passivesOn.includes(ps.id);
                  return (
                    <div key={ps.id} className={`flex items-center gap-3 rounded-lg border p-3 ${on ? "border-emerald-300 bg-emerald-300/10" : "border-slate-700 bg-black/30"}`}>
                      <span className="text-3xl">{ps.icon}</span>
                      <div className="flex-1"><div className="font-bold text-slate-100">{ps.name}</div><div className="text-xs text-slate-400">{ps.desc}</div>{!owned && <div className="text-[10px] text-amber-300">Lv {ps.level} • ✦ {ps.cost}</div>}</div>
                      {owned ? <Btn small variant={on ? "green" : "dark"} onClick={() => st.togglePassive(ps.id)}>{on ? "On" : "Off"}</Btn> : <Btn small disabled={p.essence < ps.cost || p.level < ps.level} onClick={() => st.buyPassive(ps.id)}>Buy</Btn>}
                    </div>
                  );
                })}
              </div>
            </Panel>
          )}
          {tab === "Mastery" && (
            <Panel title="Elemental Mastery">
              <div className="grid grid-cols-2 gap-2">
                {unlockedElements(p).map((id) => {
                  const xp = p.mastery[id] ?? 0;
                  return (
                    <div key={id} className="flex items-center gap-3 rounded-lg bg-black/30 p-2">
                      <ElementBadge id={id} size={36} />
                      <div className="flex-1"><div className="flex justify-between text-sm"><span className="font-bold">{ELEMENTS[id].name}</span><span className="text-amber-300">Lv {masteryLevel(xp)}</span></div><Bar value={masteryProgress(xp)} max={1} h={6} color="linear-gradient(90deg,#f59e0b,#fde047)" /></div>
                    </div>
                  );
                })}
              </div>
              <p className="mt-3 text-xs text-slate-400">Cast spells to gain mastery. Lv3: cheaper primary • Lv5: stronger secondary • Lv7: faster special • Lv10: ultimate +25%. (PvE only)</p>
            </Panel>
          )}
          {tab === "Cosmetics" && (
            <Panel title="Robes & Characters">
              <div className="grid grid-cols-4 gap-3">
                {CHARACTERS.map((c) => {
                  const locked = p.level < c.level;
                  return (
                    <div key={c.id} className={`rounded-xl border p-3 text-center ${locked ? "border-slate-700 opacity-50" : "border-amber-200/30"}`}>
                      <div className="mx-auto mb-2 h-16 w-11 rounded-t-full" style={{ background: `linear-gradient(${c.robe}, ${c.hat})`, borderTop: `7px solid ${c.accent}`, boxShadow: `0 0 14px ${c.accent}66` }} />
                      <div className="text-sm font-bold">{c.name}</div>
                      <div className="mb-2 text-[10px] text-slate-400">{locked ? `Unlocks at level ${c.level}` : "Unlocked"}</div>
                      <div className="flex justify-center gap-1">{[0, 1].map((slot) => <Btn key={slot} small variant={p.chars[slot] === c.id ? "green" : "dark"} disabled={locked} onClick={() => st.patch((q) => { q.chars[slot] = c.id; })}>P{slot + 1}</Btn>)}</div>
                    </div>
                  );
                })}
              </div>
            </Panel>
          )}
          {tab === "Achievements" && (
            <Panel title={`Achievements — ${p.achievements.length}/${ACHIEVEMENTS.length}`}>
              <div className="grid grid-cols-2 gap-2">
                {ACHIEVEMENTS.map((a) => {
                  const done = p.achievements.includes(a.id);
                  return (
                    <div key={a.id} className={`flex items-center gap-3 rounded-lg border p-3 ${done ? "border-amber-300/60 bg-amber-300/10" : "border-slate-700 bg-black/30 opacity-60"}`}>
                      <span className={`text-3xl ${done ? "" : "grayscale"}`}>{a.icon}</span>
                      <div><div className="font-bold text-slate-100">{a.name}</div><div className="text-xs text-slate-400">{a.desc}</div>{a.title && <div className="text-[10px] text-amber-300">Title: {a.title}</div>}</div>
                    </div>
                  );
                })}
              </div>
            </Panel>
          )}
          {tab === "Statistics" && (
            <Panel title="Player Statistics">
              <div className="grid grid-cols-3 gap-2 text-sm">
                {[["Enemies defeated", p.counters.kills], ["Damage dealt", Math.round(p.counters.damage)], ["Spells cast", p.counters.casts], ["Fusions cast", p.counters.fusions], ["Ultimates cast", p.counters.ults], ["Critical hits", p.counters.crits], ["PvP matches", p.counters.pvpMatches], ["PvP wins", p.counters.pvpWins], ["Bosses defeated", p.counters.bosses], ["Best survival wave", p.counters.survivalBest], ["Dungeons cleared", p.counters.dungeons], ["Challenge best", p.counters.challengeBest], ["Trials cleared", p.counters.trials], ["Perfect dodges", p.counters.perfectDodges], ["Deaths", p.counters.deaths], ["Playtime", `${Math.floor(p.counters.playtime / 60)}m`], ["Fusions discovered", `${p.discovered.length}/${FUSION_IDS.length}`]].map(([k, v]) => (
                  <div key={k as string} className="rounded-lg bg-black/30 p-3"><div className="text-xs text-slate-400">{k}</div><div className="text-xl font-black text-amber-100">{v}</div></div>
                ))}
              </div>
              <div className="mt-4"><Btn small variant="red" onClick={() => { if (confirm("Reset ALL progress, discoveries and settings?")) { st.resetProfile(); } }}>Reset Progress</Btn></div>
            </Panel>
          )}
        </div>
      </div>
    </ScreenFrame>
  );
}

export function LoadoutScreen() {
  const p = useStore((s) => s.profile);
  const patch = useStore((s) => s.patch);
  const [who, setWho] = useState<"pve" | "p1" | "p2">("pve");
  const val = p.loadouts[who];
  return (
    <ScreenFrame title="SPELL LOADOUT" subtitle="Pick two elements: tap = primary bolt, hold = charged secondary, Fusion key combines them!">
      <div className="mx-auto max-w-6xl">
        <div className="mb-3 flex gap-2">
          {([["pve", "PvE / Solo"], ["p1", "PvP Player 1"], ["p2", "PvP Player 2"]] as const).map(([k, l]) => <Btn key={k} small variant={who === k ? "gold" : "dark"} onClick={() => setWho(k)}>{l}</Btn>)}
        </div>
        <div className="grid grid-cols-[420px_1fr] gap-5">
          <LoadoutPicker label="Equipped Elements" value={val} onChange={(v) => patch((q) => { q.loadouts[who] = v; })} />
          <div className="grid grid-cols-2 gap-3"><SpellList elemId={val[0]} /><SpellList elemId={val[1]} /></div>
        </div>
        <Panel className="mt-4" title="How fusion works">
          <ul className="list-disc space-y-1 pl-5 text-sm text-slate-300">
            <li>Equip two elements and press the <b>Fusion</b> key in battle to merge them into a powerful combined spell.</li>
            <li>First time a recipe works, it's <b>permanently discovered</b> and added to your Codex and loadout options.</li>
            <li>Cast both of your elements within ~3 seconds of each other to <b>PRIME</b> your fusion: +30% damage and 40% cheaper.</li>
            <li>Equip discovered fusion elements to chain deeper generations (e.g. Magma + Lightning → Volcanic Plasma).</li>
          </ul>
        </Panel>
      </div>
    </ScreenFrame>
  );
}
