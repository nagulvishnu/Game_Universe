/* Attributes, skill trees, skill garden, mastery/evolution, fusion and loadouts. */
import { useState } from "react";
import { ABILITIES, ELEMENTS, ELEMENT_INFO, FUSIONS, PASSIVES, SKILL_COST, abilitiesOf, type Element } from "../../game/data/elements";
import { WEAPONS, WEAPON_TYPES } from "../../game/data/items";
import { POIS } from "../../game/data/world";
import {
  ATTRS, ATTR_INFO, TECHNIQUES, MASTERY_MAX, spendAttr, unlockCheck, unlockAbility, upgradeRank, learnPassive, fusionStatus, doFusion, effective, branchesFor,
  derived, abilityXpNext, elementXpNext, weaponXpNext, xpNext, type Character, type Build,
} from "../../game/state/character";
import { toast } from "../../game/state/store";
import { audio } from "../../game/engine/audio";
import { commit, session } from "../session";
import { Bar, Btn, Card, H } from "../kit";

const pct = (n: number) => `${Math.round(n * 100)}%`;
export function safeToEdit() {
  const g = session.game!;
  if (g.modes.active) return false;
  const p = g.player.pos;
  if (POIS.some((q) => q.type === "village" && Math.hypot(q.x - p.x, q.z - p.z) < 60)) return true;
  return !g.actors.some((a) => a.alive && a.aggro && a.pos.distanceTo(p) < 40);
}

export function Attributes({ c }: { c: Character }) {
  const d = derived(c);
  return (
    <div className="grid gap-4 lg:grid-cols-[1.3fr_1fr]">
      <div>
        <H>Attributes — {c.attrPts} points</H>
        <Card className="mb-2"><div className="mb-1 flex justify-between text-sm"><span>Level {c.level}</span><span>{c.xp} / {xpNext(c.level)} EXP</span></div><Bar v={c.xp} max={xpNext(c.level)} color="#c084fc" /><p className="mt-1 text-[11px] text-slate-400">Each level: +3 attribute points, +1 skill point (+2 every fifth level). Respec at any inn.</p></Card>
        {ATTRS.map((a) => (
          <div key={a} className="flex items-center gap-3 border-b border-white/5 py-1.5">
            <div className="w-28 font-semibold capitalize">{a}</div>
            <div className="w-8 text-right font-bold text-amber-200">{c.attrs[a]}</div>
            <div className="flex-1 text-xs text-slate-400">{ATTR_INFO[a]}</div>
            <Btn disabled={c.attrPts < 1} onClick={() => { spendAttr(c, a); commit(); }}>+1</Btn>
            <Btn tone="ghost" disabled={c.attrPts < 5} onClick={() => { spendAttr(c, a, 5); commit(); }}>+5</Btn>
          </div>
        ))}
      </div>
      <div>
        <H>Derived statistics</H>
        <Card>
          {([["Maximum HP", d.maxHp], ["Maximum Mana", d.maxMp], ["Maximum Stamina", d.maxStamina], ["HP regeneration", d.hpRegen.toFixed(1) + "/s"], ["Mana regeneration", d.mpRegen.toFixed(1) + "/s"],
            ["Physical damage", pct(d.physMult)], ["Spell damage", pct(d.magicMult)], ["Ranged precision", pct(d.precMult)], ["Critical chance", pct(d.crit)], ["Critical damage", pct(d.critDmg)],
            ["Physical resistance", pct(d.physRes)], ["Cooldown reduction", pct(d.cdr)], ["Status resistance", pct(d.statusRes)], ["Attack speed", pct(d.attackSpeed)], ["Movement speed", pct(d.moveSpeed)]] as const).map(([k, v]) => (
            <div key={k} className="flex justify-between py-0.5 text-sm"><span className="text-slate-400">{k}</span><b>{v}</b></div>
          ))}
          <div className="mt-2 border-t border-white/10 pt-2 text-xs">
            <div className="mb-1 text-slate-400">Elemental resistance · damage</div>
            <div className="grid grid-cols-2 gap-x-3">{ELEMENTS.map((e) => <div key={e} className="flex justify-between"><span style={{ color: ELEMENT_INFO[e].css }}>{ELEMENT_INFO[e].name}</span><span>{pct(d.res(e))} · {pct(d.elemMult(e))}</span></div>)}</div>
          </div>
        </Card>
      </div>
    </div>
  );
}

function ElementTabs({ el, set, c }: { el: Element; set: (e: Element) => void; c: Character }) {
  return (
    <div className="mb-3 flex flex-wrap gap-1">
      {ELEMENTS.map((e) => (
        <button key={e} onClick={() => set(e)} className="rounded-md border px-2.5 py-1 text-sm font-bold" style={{ borderColor: ELEMENT_INFO[e].css, background: el === e ? ELEMENT_INFO[e].css + "40" : "transparent" }}>
          {ELEMENT_INFO[e].icon} {ELEMENT_INFO[e].name} <span className="text-[10px] opacity-70">{c.elements[e].level}</span>
        </button>
      ))}
    </div>
  );
}

export function Skills({ c }: { c: Character }) {
  const [el, setEl] = useState<Element | "tech">("fire");
  const e = el === "tech" ? null : el;
  return (
    <div>
      <div className="flex items-center justify-between"><H>Skill trees — {c.skillPts} skill points</H><Btn tone={el === "tech" ? "gold" : "ghost"} onClick={() => setEl("tech")}>⚔️ Techniques & mobility</Btn></div>
      <ElementTabs el={(e || "") as Element} set={setEl} c={c} />
      {!e && (
        <div className="grid gap-2 md:grid-cols-2">
          {TECHNIQUES.map((t) => {
            const has = c.techniques.includes(t.id);
            return (
              <Card key={t.id} className="flex items-center gap-3">
                <span className="text-2xl">{t.icon}</span>
                <div className="flex-1"><b>{t.name}</b><div className="text-xs text-slate-400">{t.desc} {t.slot ? "(Q slot)" : "(passive)"}</div></div>
                {has ? <span className="text-xs text-emerald-300">Learned</span> : <Btn disabled={c.skillPts < t.sp || c.level < t.level} onClick={() => { c.skillPts -= t.sp; c.techniques.push(t.id); commit(); }}>{t.sp} SP · Lv {t.level}</Btn>}
              </Card>
            );
          })}
        </div>
      )}
      {e && (
        <>
          <Card className="mb-3">
            <p className="text-sm text-slate-300">{ELEMENT_INFO[e].identity}</p>
            <div className="mt-1 flex items-center gap-2 text-xs"><span>Elemental mastery {c.elements[e].level}/20</span><Bar v={c.elements[e].xp} max={elementXpNext(c.elements[e].level)} color={ELEMENT_INFO[e].css} className="h-2 flex-1" /></div>
          </Card>
          <div className="space-y-3">
            {[1, 2, 3, 4].map((tier) => (
              <div key={tier}>
                <div className="mb-1 text-[11px] font-bold uppercase tracking-widest text-slate-500">{["Basic", "Intermediate", "Advanced", "Ultimate"][tier - 1]}</div>
                <div className="grid gap-2 md:grid-cols-2 xl:grid-cols-3">
                  {abilitiesOf(e).filter((a) => a.tier === tier).map((a) => {
                    const s = c.skills[a.id], why = unlockCheck(c, a.id), ef = effective(c, a.id);
                    return (
                      <Card key={a.id} className={s ? "" : "opacity-85"}>
                        <div className="flex items-start gap-2">
                          <span className="text-2xl">{a.icon}</span>
                          <div className="flex-1">
                            <b style={{ color: s ? ELEMENT_INFO[e].css : undefined }}>{s ? ef.title : a.name}</b>
                            <div className="text-xs text-slate-400">{a.desc}</div>
                            <div className="mt-1 text-[11px] text-slate-500">{a.dmg ? `Power ${Math.round(ef.dmg)} · ` : ""}{ef.cost} MP · {ef.cd.toFixed(1)}s{s ? ` · Mastery ${s.mastery} · Rank ${s.rank}/3` : ""}</div>
                          </div>
                        </div>
                        <div className="mt-2">
                          {!s ? <Btn className="w-full" disabled={!!why} onClick={() => { unlockAbility(c, a.id); audio.element(e); commit(); }}>{why || `Unlock — ${SKILL_COST[a.tier]} SP`}</Btn>
                            : <Btn className="w-full" tone="ghost" disabled={s.rank >= 3 || c.skillPts < SKILL_COST[Math.min(a.tier, 3)]} onClick={() => { upgradeRank(c, a.id); commit(); }}>{s.rank >= 3 ? "Fully ranked" : `Upgrade rank (+14% power) — ${SKILL_COST[Math.min(a.tier, 3)]} SP`}</Btn>}
                        </div>
                      </Card>
                    );
                  })}
                </div>
              </div>
            ))}
            <div>
              <div className="mb-1 text-[11px] font-bold uppercase tracking-widest text-slate-500">Passives & specialisation (◆ choose one path)</div>
              <div className="grid gap-2 md:grid-cols-2 xl:grid-cols-3">
                {PASSIVES.filter((p) => p.el === e).map((p) => {
                  const r = c.passives[p.id] || 0;
                  const blocked = p.exclusive && PASSIVES.some((x) => x.exclusive === p.exclusive && x.id !== p.id && c.passives[x.id]);
                  return (
                    <Card key={p.id} className="flex items-center gap-2">
                      <div className="flex-1"><b>{p.name}</b> <span className="text-xs text-amber-300">{r}/{p.max}</span><div className="text-xs text-slate-400">{p.desc}{p.reqMastery > 1 ? ` Needs mastery ${p.reqMastery}.` : ""}</div></div>
                      <Btn disabled={r >= p.max || !!blocked || c.skillPts < p.cost || c.elements[e].level < p.reqMastery} onClick={() => { const err = learnPassive(c, p.id); if (err) toast(err, "#ff9090"); commit(); }}>{p.cost} SP</Btn>
                    </Card>
                  );
                })}
              </div>
              <p className="mt-1 text-[11px] text-slate-500">Passives only apply while equipped in one of your six passive slots (see Loadouts).</p>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

export function Garden({ c, goto }: { c: Character; goto: () => void }) {
  return (
    <div>
      <H>Skill Garden</H>
      <p className="mb-3 text-sm text-slate-400">Every element is a living tree. It grows taller with elemental mastery and blooms once for each ability you learn; bloom size shows ability mastery.</p>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {ELEMENTS.map((e) => {
          const lvl = c.elements[e].level, ab = abilitiesOf(e), h = 40 + lvl * 4.5;
          return (
            <button key={e} onClick={goto} className="rounded-xl border bg-gradient-to-b from-slate-950 to-emerald-950/40 p-2 text-center hover:brightness-125" style={{ borderColor: ELEMENT_INFO[e].css + "66" }}>
              <svg viewBox="0 0 120 150" className="mx-auto h-40">
                <ellipse cx="60" cy="140" rx="44" ry="7" fill="#3a2a1a" />
                <path d={`M60 140 Q56 ${140 - h / 2} 60 ${140 - h}`} stroke="#8a6a4a" strokeWidth={3 + lvl / 3} fill="none" strokeLinecap="round" />
                {ab.map((a, i) => {
                  const y = 140 - (h * (i + 1.5)) / (ab.length + 1), side = i % 2 ? 1 : -1, x = 60 + side * (18 + (i % 3) * 7), s = c.skills[a.id];
                  return (
                    <g key={a.id}>
                      <path d={`M59 ${y + 10} Q${60 + side * 10} ${y + 6} ${x} ${y}`} stroke="#8a6a4a" strokeWidth="1.6" fill="none" />
                      <circle cx={x} cy={y} r={s ? 4 + s.mastery * 0.8 : 3} fill={s ? ELEMENT_INFO[e].css : "#334155"} style={s ? { filter: `drop-shadow(0 0 5px ${ELEMENT_INFO[e].css})` } : undefined}><title>{a.name}{s ? ` — mastery ${s.mastery}` : " (locked)"}</title></circle>
                    </g>
                  );
                })}
              </svg>
              <div className="font-bold" style={{ color: ELEMENT_INFO[e].css }}>{ELEMENT_INFO[e].icon} {ELEMENT_INFO[e].name}</div>
              <div className="text-[11px] text-slate-400">Mastery {lvl} · {ab.filter((a) => c.skills[a.id]).length}/{ab.length} bloomed</div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function Mastery({ c }: { c: Character }) {
  const list = Object.keys(c.skills).sort((a, b) => c.skills[b].mastery - c.skills[a].mastery);
  return (
    <div>
      <H>Ability mastery & evolution</H>
      <p className="mb-3 text-sm text-slate-400">Land hits with an ability to master it. Mastery 3: improved form · 5: choose an evolution · 8: ascendant form · 10: extra projectile & power. Defeating a regional boss unlocks a fourth branch for its element.</p>
      {!list.length && <p className="text-slate-500">No abilities yet — attune to the relic or unlock a skill.</p>}
      <div className="grid gap-2 lg:grid-cols-2">
        {list.map((id) => {
          const s = c.skills[id], a = ABILITIES[id], ef = effective(c, id);
          return (
            <Card key={id}>
              <div className="flex items-center gap-2"><span className="text-2xl">{a.icon}</span><div className="flex-1"><b style={{ color: ELEMENT_INFO[a.el].css }}>{ef.title}</b><div className="text-[11px] text-slate-400">{a.fusion ? "Fusion · " : ""}Power {Math.round(ef.dmg)} · radius {ef.radius!.toFixed(1)} · {ef.cost} MP · {ef.cd.toFixed(1)}s</div></div><span className="font-display text-lg text-amber-200">{s.mastery}/{MASTERY_MAX}</span></div>
              <Bar v={s.mastery >= MASTERY_MAX ? 1 : s.xp} max={s.mastery >= MASTERY_MAX ? 1 : abilityXpNext(s.mastery)} color={ELEMENT_INFO[a.el].css} className="my-1.5 h-2" />
              <div className="grid grid-cols-2 gap-1">
                {branchesFor(c, id).map((b, i) => (
                  <button key={i} disabled={s.mastery < 5} onClick={() => { s.branch = i; audio.sfx("level"); commit(); }} className={`rounded border p-1.5 text-left text-xs disabled:opacity-40 ${s.branch === i ? "border-amber-300 bg-amber-500/20" : "border-white/10 bg-white/5"}`}>
                    <b>{b.name}</b><div className="text-slate-400">{b.desc}</div>
                  </button>
                ))}
              </div>
              {s.mastery < 5 && <div className="mt-1 text-[11px] text-slate-500">Evolution unlocks at mastery 5.</div>}
            </Card>
          );
        })}
      </div>
    </div>
  );
}

export function Fusion({ c }: { c: Character }) {
  const [sel, setSel] = useState(FUSIONS[0].id);
  const st = fusionStatus(c, sel), a = ABILITIES[sel];
  return (
    <div>
      <H>Ability fusion</H>
      <div className="grid gap-3 lg:grid-cols-[1fr_1.2fr]">
        <div className="space-y-1">
          {(["Rare", "Hidden", "Legendary"] as const).map((r) => (
            <div key={r}>
              <div className={`mt-2 text-[11px] font-bold uppercase tracking-widest ${r === "Legendary" ? "text-amber-400" : r === "Hidden" ? "text-violet-300" : "text-sky-300"}`}>{r}</div>
              {FUSIONS.filter((f) => f.rarity === r).map((f) => {
                const s = fusionStatus(c, f.id), d = ABILITIES[f.id];
                return (
                  <button key={f.id} onClick={() => setSel(f.id)} className={`flex w-full items-center gap-2 rounded border px-2 py-1 text-left text-sm ${sel === f.id ? "border-amber-300 bg-amber-500/15" : "border-white/10"}`}>
                    <span>{s.discovered ? d.icon : "❔"}</span><span className="flex-1">{s.discovered ? d.name : "Undiscovered recipe"}</span>
                    <span className="text-[11px]">{s.unlocked ? "✅" : s.can ? "✨ ready" : ""}</span>
                  </button>
                );
              })}
            </div>
          ))}
        </div>
        <Card className="sticky top-0 h-fit">
          {st.discovered ? (
            <>
              <div className="flex items-center gap-3"><span className="text-5xl">{a.icon}</span><div><div className="font-display text-xl font-bold" style={{ color: ELEMENT_INFO[a.el].css }}>{a.name}</div><div className="text-xs">{a.elements.map((e) => ELEMENT_INFO[e].name).join(" + ")} · {a.cost} MP · {a.cd}s</div></div></div>
              <p className="my-2 text-sm text-slate-300">{a.desc}</p>
              <div className="my-3 flex items-center justify-center gap-3 text-center text-sm">
                {st.recipe.parents.map((p, i) => (
                  <span key={p} className="flex items-center gap-3">{i > 0 && <span className="text-2xl text-amber-300">+</span>}<span className="rounded-full border border-white/20 bg-black/40 px-3 py-2">{p.startsWith("weapon:") ? `${WEAPONS[p.slice(7) as keyof typeof WEAPONS].icon} ${WEAPONS[p.slice(7) as keyof typeof WEAPONS].name}` : `${ABILITIES[p].icon} ${ABILITIES[p].name}`}</span></span>
                ))}
              </div>
              <ul className="mb-3 space-y-0.5 text-sm">{st.reqs.map((r) => <li key={r.text} className={r.ok ? "text-emerald-300" : "text-red-300"}>{r.ok ? "✔" : "✘"} {r.text}</li>)}</ul>
              {st.unlocked ? <div className="text-emerald-300">Fused — equip it in Loadouts, grow it in Mastery.</div> : <Btn tone="violet" className="w-full py-2" disabled={!st.can} onClick={() => { if (doFusion(c, sel)) { audio.sfx("level"); audio.element(a.el); toast(`Fusion created: ${a.name}!`, ELEMENT_INFO[a.el].css); commit(); } }}>Fuse abilities</Btn>}
            </>
          ) : (
            <><div className="text-4xl">❔</div><p className="mt-2 italic text-slate-300">“{st.recipe.hint}”</p><p className="mt-2 text-sm text-slate-500">This recipe is hidden in an ancient temple or a secret place.</p></>
          )}
        </Card>
      </div>
    </div>
  );
}

const PRESET_BUILDS: [string, Partial<Build>][] = [
  ["Fire Berserker", { weapon: "greatsword", actives: ["fireball", "flameburst", "infernowave", "meteor"], ultimate: "cataclysm", passives: ["burnDmg", "fireCrit", "fireEnergy", "spec_Pyromancer", null, null] }],
  ["Shadow Assassin", { weapon: "daggers", actives: ["shadowdash", "phantomstrike", "shadowclone", "voidexplosion"], ultimate: "abysscollapse", passives: ["critDmg", "stealthUp", "markDmg", "spec_Nightblade", null, null] }],
  ["Frost Mage", { weapon: "staff", actives: ["iceshard", "frostnova", "iceprison", "glacialstorm"], ultimate: "absolutezero", passives: ["freezeDur", "iceDmg", "shatter", "spec_Cryomancer", null, null] }],
  ["Lightning Spear Master", { weapon: "spear", actives: ["lightningdash", "chainlightning", "stormspear", "thunderstrike"], ultimate: "divinethunder", passives: ["haste", "critUp", "chainUp", "spec_Stormrider", null, null] }],
  ["Water Guardian", { weapon: "sword", actives: ["waterwhip", "aquashield", "healingcurrent", "tidalwave"], ultimate: "oceanwrath", passives: ["waterEff", "healPower", "controlDur", "spec_Wellkeeper", null, null] }],
  ["Earth Titan", { weapon: "greatsword", actives: ["earthspike", "stonearmor", "earthquake", "boulder"], ultimate: "worldbreaker", passives: ["earthDef", "staggerDmg", "physRes", "noKnock", "spec_Juggernaut", null] }],
  ["Celestial Paladin", { weapon: "sword", actives: ["radiantspear", "holyshield", "lightburst", "divinejudgment"], ultimate: "celestialjudgment", passives: ["protect", "lightHeal", "purge", "spec_Paladin", null, null] }],
  ["Hybrid Elemental Warrior", { weapon: "sword", actives: ["fireball", "windcutter", "earthspike", "chainlightning"], ultimate: null, passives: ["moveUp", "critUp", "fireCrit", "earthDef", null, null] }],
];

export function Loadouts({ c }: { c: Character }) {
  const safe = safeToEdit();
  const [name, setName] = useState("My Build");
  const owned = Object.keys(c.skills);
  const lo = c.loadout;
  const apply = (b: Partial<Build>) => {
    if (b.weapon) session.game!.player.setWeapon(b.weapon, true);
    if (b.actives) lo.actives = b.actives.map((x) => (x && c.skills[x] ? x : null));
    if (b.ultimate !== undefined) lo.ultimate = b.ultimate && c.skills[b.ultimate] ? b.ultimate : null;
    if (b.technique) lo.technique = b.technique;
    if (b.passives) lo.passives = b.passives.map((x) => (x && c.passives[x] ? x : null));
    commit();
  };
  const select = (value: string | null, set: (v: string | null) => void, options: string[], label: (id: string) => string) => (
    <select disabled={!safe} value={value || ""} onChange={(e) => { set(e.target.value || null); commit(); }} className="w-full rounded border border-white/20 bg-slate-950 p-1.5 text-sm disabled:opacity-50">
      <option value="">— empty —</option>
      {options.map((o) => <option key={o} value={o}>{label(o)}</option>)}
    </select>
  );
  const ab = (id: string) => `${ABILITIES[id].icon} ${effective(c, id).title}`;
  return (
    <div>
      <H>Loadouts</H>
      {!safe && <p className="mb-2 text-sm text-red-300">You can only rearrange your loadout in a village or when no enemy is hunting you.</p>}
      <div className="grid gap-3 lg:grid-cols-3">
        <Card>
          <b>Active abilities</b>
          {lo.actives.map((v, i) => <div key={i} className="mt-1 flex items-center gap-2"><span className="w-6 text-amber-300">{["E", "R", "Z", "X"][i]}</span>{select(v, (x) => { const j = x ? lo.actives.indexOf(x) : -1; if (j >= 0) lo.actives[j] = lo.actives[i]; lo.actives[i] = x; }, owned.filter((o) => ABILITIES[o].tier < 4), ab)}</div>)}
          <div className="mt-2 text-sm font-bold">Ultimate (F)</div>
          {select(lo.ultimate, (x) => (lo.ultimate = x), owned.filter((o) => ABILITIES[o].tier === 4), ab)}
          <div className="mt-2 text-sm font-bold">Weapon ability (Q)</div>
          {select(lo.technique, (x) => (lo.technique = x || "weaponskill"), c.techniques.filter((t) => TECHNIQUES.find((q) => q.id === t)?.slot), (t) => TECHNIQUES.find((q) => q.id === t)!.name)}
          <div className="mt-2 text-sm font-bold">Weapon</div>
          <select disabled={!safe} value={lo.weapon} onChange={(e) => { session.game!.player.setWeapon(e.target.value as typeof lo.weapon); commit(); }} className="w-full rounded border border-white/20 bg-slate-950 p-1.5 text-sm">
            {WEAPON_TYPES.map((w) => <option key={w} value={w}>{WEAPONS[w].name} (mastery {c.weapons[w].level})</option>)}
          </select>
        </Card>
        <Card>
          <b>Passive slots</b>
          {lo.passives.map((v, i) => <div key={i} className="mt-1">{select(v, (x) => { const j = x ? lo.passives.indexOf(x) : -1; if (j >= 0) lo.passives[j] = lo.passives[i]; lo.passives[i] = x; }, Object.keys(c.passives), (p) => `${PASSIVES.find((x) => x.id === p)!.name} (${c.passives[p]})`)}</div>)}
          <div className="mt-3 text-sm font-bold">Weapon mastery</div>
          {WEAPON_TYPES.map((w) => (
            <div key={w} className="mt-1" title={WEAPONS[w].upgrades.map((u) => `Lv${u.level}: ${u.text}`).join("\n")}>
              <div className="flex justify-between text-xs"><span>{WEAPONS[w].icon} {WEAPONS[w].name}</span><span>{c.weapons[w].level}/10 · next: {WEAPONS[w].upgrades.find((u) => u.level > c.weapons[w].level)?.text || "complete"}</span></div>
              <Bar v={c.weapons[w].xp} max={weaponXpNext(c.weapons[w].level)} color="#fbbf24" className="h-1.5" />
            </div>
          ))}
        </Card>
        <Card>
          <b>Saved builds</b>
          <div className="mt-1 flex gap-1">
            <input value={name} onChange={(e) => setName(e.target.value)} className="min-w-0 flex-1 rounded border border-white/20 bg-slate-950 px-2 text-sm" />
            <Btn onClick={() => { c.builds = [...c.builds.filter((b) => b.name !== name), { name, ...structuredClone(lo) }]; commit(); }}>Save</Btn>
          </div>
          {c.builds.map((b) => (
            <div key={b.name} className="mt-1 flex items-center gap-1 text-sm"><span className="flex-1">{b.name}</span><Btn disabled={!safe} onClick={() => apply(structuredClone(b))}>Load</Btn><Btn tone="red" onClick={() => { c.builds = c.builds.filter((x) => x !== b); commit(); }}>✕</Btn></div>
          ))}
          <div className="mt-3 text-sm font-bold">Archetypes</div>
          <p className="text-[11px] text-slate-500">Equips whatever you have already learned from each template.</p>
          <div className="mt-1 flex flex-wrap gap-1">{PRESET_BUILDS.map(([n, b]) => <Btn key={n} tone="ghost" disabled={!safe} className="text-xs" onClick={() => apply(b)}>{n}</Btn>)}</div>
        </Card>
      </div>
    </div>
  );
}
