"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { ABILITIES, ELEMENTS, ELEMENT_IDS, SKILLS, WEAPONS, type AbilityKind } from "@/game/data/combat";
import { BOSSES, BOSS_IDS } from "@/game/data/bosses";
import { CREATURES } from "@/game/data/creatures";
import { ITEMS, RARITY, RECIPES, SHOP, type Gear, type Recipe } from "@/game/data/items";
import { LORE, QUESTS, questById } from "@/game/data/story";
import { POIS, REGIONS } from "@/game/data/world";
import { audio } from "@/game/audio";
import { storeSettings } from "@/game/save";
import {
  ENCHANT_COST, activeStep, bump, buy, canAfford, craft, enchant, enhance, enhanceCost, game, gearKey, hasAbility, moveStorage, repairAll, sell, sellGear, sellValue,
  startQuest, toast, unlockSkill, upgradeAbility, useUI, computeStats, type PanelId, type Settings,
} from "@/game/state";
import { engineRef } from "./GameApp";
import { mapImage, toMap } from "./mapImage";

const itemName = (id: string) => ITEMS[id]?.name ?? id;
const costText = (cost: Record<string, number>, gold: number) =>
  [...Object.entries(cost).map(([k, v]) => `${itemName(k)} ${game.profile.inventory[k] ?? 0}/${v}`), gold ? `${gold}g` : ""].filter(Boolean).join(" · ");

export function SettingsForm() {
  const s = useUI((x) => x.settings);
  const set = (patch: Partial<Settings>) => {
    const next = { ...useUI.getState().settings, ...patch };
    useUI.setState({ settings: next });
    storeSettings(next);
    audio.apply(next);
  };
  const slider = (label: string, key: "master" | "music" | "sfx" | "ambience" | "sensitivity", max = 1) => (
    <label className="mb-2 flex items-center justify-between gap-4 text-sm">
      {label}
      <input type="range" min={key === "sensitivity" ? 0.2 : 0} max={max} step={0.05} value={s[key]} onChange={(e) => set({ [key]: +e.target.value })} className="w-52 accent-amber-300" />
    </label>
  );
  const choice = <K extends keyof Settings>(label: string, key: K, options: [Settings[K], string][]) => (
    <div className="mb-2 flex items-center justify-between gap-4 text-sm">
      {label}
      <div className="flex gap-1">{options.map(([v, n]) => <button key={n} className={`btn text-xs ${s[key] === v ? "btn-on" : ""}`} onClick={() => set({ [key]: v } as Partial<Settings>)}>{n}</button>)}</div>
    </div>
  );
  return (
    <div>
      <h2 className="title-font mb-3 text-2xl text-amber-100">Settings</h2>
      {choice("Graphics quality", "quality", [["low", "Low"], ["medium", "Medium"], ["high", "High"]])}
      {choice("Performance mode", "performance", [[false, "Off"], [true, "On"]])}
      {choice("Difficulty", "difficulty", [["story", "Story"], ["normal", "Normal"], ["hard", "Hard"]])}
      {choice("Death penalty (materials/gold)", "penalty", [[0, "None"], [10, "10%"], [25, "25%"]])}
      {choice("Camera shake", "shake", [[true, "On"], [false, "Off"]])}
      {choice("Damage numbers", "damageNumbers", [[true, "On"], [false, "Off"]])}
      {slider("Mouse sensitivity", "sensitivity", 2.5)}
      {slider("Master volume", "master")}
      {slider("Music", "music")}
      {slider("Effects", "sfx")}
      {slider("Ambience", "ambience")}
    </div>
  );
}

function GearCard({ g, children }: { g: Gear; children?: ReactNode }) {
  const stats = Object.entries(g.stats).map(([k, v]) => `${k} ${v < 1 ? `+${Math.round(v * 100)}%` : `+${Math.round(v * (1 + g.plus * 0.12))}`}`).join(", ");
  return (
    <div className="rounded border bg-black/30 p-2 text-sm" style={{ borderColor: RARITY[g.rarity].css }}>
      <p style={{ color: RARITY[g.rarity].css }}>{g.name}{g.plus ? ` +${g.plus}` : ""}</p>
      <p className="text-xs text-slate-400">{RARITY[g.rarity].name} {g.weapon ? WEAPONS[g.weapon].name : g.slot}{g.enchant ? ` · ${ELEMENTS[g.enchant].name}` : ""} · durability {Math.round(g.durability)}%</p>
      <p className="text-xs text-slate-300">{stats}</p>
      <div className="mt-1 flex flex-wrap gap-1">{children}</div>
    </div>
  );
}

function Inventory() {
  const p = game.profile;
  const [tab, setTab] = useState<"items" | "gear">("gear");
  const [sort, setSort] = useState<"rarity" | "name" | "type">("rarity");
  const s = computeStats(p);
  const items = Object.entries(p.inventory).filter(([id, n]) => n > 0 && ITEMS[id]).sort(([a], [b]) => (sort === "name" ? ITEMS[a].name.localeCompare(ITEMS[b].name) : sort === "type" ? ITEMS[a].type.localeCompare(ITEMS[b].type) : ITEMS[b].rarity - ITEMS[a].rarity));
  const gear = [...p.gear].sort((a, b) => (sort === "name" ? a.name.localeCompare(b.name) : sort === "type" ? gearKey(a).localeCompare(gearKey(b)) : b.rarity - a.rarity));
  const equipped = new Set(Object.values(p.equipped));
  return (
    <div>
      <p className="mb-2 text-sm text-slate-300">HP {s.maxHp} · Mana {s.maxMana} · Attack {Math.round(s.attack)} · Defense {Math.round(s.defense)} · Crit {Math.round(s.crit * 100)}% ×{s.critDmg.toFixed(2)} · Luck {s.luck} · Speed {Math.round(s.speed * 100)}% · {p.gold} gold</p>
      <div className="mb-3 flex gap-2">
        <button className={`btn ${tab === "gear" ? "btn-on" : ""}`} onClick={() => setTab("gear")}>Equipment</button>
        <button className={`btn ${tab === "items" ? "btn-on" : ""}`} onClick={() => setTab("items")}>Items</button>
        <span className="ml-auto self-center text-xs">Sort:</span>
        {(["rarity", "name", "type"] as const).map((k) => <button key={k} className={`btn text-xs ${sort === k ? "btn-on" : ""}`} onClick={() => setSort(k)}>{k}</button>)}
      </div>
      {tab === "gear" ? (
        <div className="grid gap-2 md:grid-cols-3">
          {gear.map((g) => (
            <GearCard key={g.uid} g={g}>
              {equipped.has(g.uid) ? <span className="text-xs text-emerald-300">✓ equipped</span> : (
                <>
                  <button className="btn text-xs" onClick={() => { p.equipped[gearKey(g)] = g.uid; bump(); audio.sfx("pickup"); }}>Equip</button>
                  <button className="btn text-xs" onClick={() => sellGear(g.uid)}>Sell {10 + g.rarity * 20}g</button>
                </>
              )}
              {g.weapon && equipped.has(g.uid) && p.weapon !== g.weapon && <button className="btn text-xs" onClick={() => { p.weapon = g.weapon!; bump(); }}>Wield</button>}
            </GearCard>
          ))}
        </div>
      ) : (
        <div className="grid gap-2 md:grid-cols-3">
          {items.length === 0 && <p>Your bag is empty.</p>}
          {items.map(([id, n]) => (
            <div key={id} className="rounded border bg-black/30 p-2 text-sm" style={{ borderColor: RARITY[ITEMS[id].rarity].css + "88" }}>
              <p style={{ color: RARITY[ITEMS[id].rarity].css }}>{ITEMS[id].name} ×{n}</p>
              <p className="text-xs text-slate-400">{ITEMS[id].desc}</p>
              {ITEMS[id].type === "consumable" && <button className="btn mt-1 text-xs" onClick={() => { engineRef.current?.useItem(id); bump(); }}>Use</button>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function SkillGarden() {
  const p = game.profile;
  const branches = [...new Set(SKILLS.map((s) => s.branch))];
  const learned = (Object.keys(ABILITIES) as AbilityKind[]).filter((a) => hasAbility(p, a) && !ABILITIES[a].ultimate);
  return (
    <div>
      <p className="mb-3 text-amber-200">Skill points: {p.skillPoints}</p>
      <div className="frame mb-4 rounded p-3">
        <p className="mb-2 text-sm text-slate-300">Ability slots (keys 1–4) — ultimates follow your selected element on R</p>
        <div className="flex flex-wrap gap-3">
          {[0, 1, 2, 3].map((i) => (
            <label key={i} className="text-sm">
              {i + 1}:{" "}
              <select className="btn bg-[#141828] text-sm" value={p.abilitySlots[i] ?? ""} onChange={(e) => { const v = (e.target.value || null) as AbilityKind | null; p.abilitySlots = p.abilitySlots.map((x, j) => (j === i ? v : x === v ? null : x)); bump(); }}>
                <option value="">— empty —</option>
                {learned.map((a) => <option key={a} value={a}>{ABILITIES[a].name}</option>)}
              </select>
            </label>
          ))}
        </div>
        {learned.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-2">
            {(Object.keys(ABILITIES) as AbilityKind[]).filter((a) => hasAbility(p, a)).map((a) => (
              <button key={a} className="btn text-xs" disabled={(p.abilityLv[a] ?? 1) >= 5 || p.skillPoints < 1} title={ABILITIES[a].desc} onClick={() => upgradeAbility(a)}>
                {ABILITIES[a].name} Lv {p.abilityLv[a] ?? 1}{(p.abilityLv[a] ?? 1) < 5 ? " ↑1sp" : " max"}
              </button>
            ))}
          </div>
        )}
      </div>
      <div className="grid gap-3 md:grid-cols-3">
        {branches.map((b) => (
          <div key={b}>
            <h3 className="title-font mb-2 border-b border-amber-200/30 text-amber-100">{b}</h3>
            {SKILLS.filter((s) => s.branch === b).map((s) => {
              const has = p.skills.includes(s.id);
              const locked = !!s.req && !p.skills.includes(s.req);
              return (
                <button key={s.id} disabled={has || locked || p.skillPoints < s.cost} onClick={() => { if (unlockSkill(s.id)) audio.sfx("level"); }}
                  className={`mb-1 block w-full rounded border px-2 py-1 text-left text-sm ${has ? "border-emerald-400 bg-emerald-400/15" : locked ? "border-white/10 opacity-40" : "border-amber-200/40 bg-black/30 hover:bg-amber-200/10 disabled:opacity-60"}`}>
                  <span>{s.req ? "↳ " : ""}{s.name}</span><span className="float-right text-xs">{has ? "✓" : `${s.cost} sp`}</span>
                  <span className="block text-xs text-slate-400">{s.ability ? ABILITIES[s.ability].desc : s.desc}</span>
                </button>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}

function WorldMap() {
  const ref = useRef<HTMLCanvasElement>(null);
  const S = 620;
  const p = game.profile;
  useEffect(() => {
    const ctx = ref.current!.getContext("2d")!;
    ctx.drawImage(mapImage(), 0, 0, S, S);
    const at = (x: number, z: number) => [toMap(x, S), toMap(z, S)] as const;
    const text = (t: string, x: number, z: number, color: string, size = 13, dy = 0) => {
      const [px, py] = at(x, z);
      ctx.font = `bold ${size}px Georgia`;
      ctx.textAlign = "center";
      ctx.lineWidth = 3;
      ctx.strokeStyle = "rgba(0,0,0,0.8)";
      ctx.strokeText(t, px, py + dy);
      ctx.fillStyle = color;
      ctx.fillText(t, px, py + dy);
    };
    // region boundaries
    ctx.fillStyle = "rgba(255,240,200,0.55)";
    for (let j = 0; j < 180; j++) for (let i = 0; i < 180; i++) {
      const x = -860 + i * 9.55, z = -860 + j * 9.55;
      const near = Object.values(REGIONS).map((r) => Math.hypot(x - r.x, z - r.z)).sort((a, b) => a - b);
      if (near[1] - near[0] < 7 && near[0] < 420) ctx.fillRect(toMap(x, S), toMap(z, S), 1.5, 1.5);
    }
    for (const r of Object.values(REGIONS)) text(r.name.toUpperCase(), r.x, r.z, "#fff2cc", 14, -34);
    for (const poi of POIS) {
      const seen = p.discovered.includes(poi.id);
      if (poi.kind === "village") text(seen ? `⌂ ${poi.name}` : "⌂ ?", poi.x, poi.z, "#ffd070", 12);
      else if (poi.kind === "waypoint" && seen) text("◆", poi.x - 4, poi.z + 3, "#50e0ff", 17, 14);
      else if (poi.kind === "lair" && seen) text(p.bossesDefeated.includes(poi.data!) ? "✓" : `☠ ${BOSSES[poi.data!].name}`, poi.x, poi.z, "#e070ff", 11);
      else if (poi.kind === "dungeon" && seen) text("▣", poi.x, poi.z, "#ffffff", 14);
      else if ((poi.kind === "ruin" || poi.kind === "temple" || poi.kind === "cave" || poi.kind === "shipwreck") && seen) text("▲", poi.x, poi.z, "#9fffc0", 11);
    }
    const e = engineRef.current!;
    const q = e.questMarker;
    if (q?.x !== undefined) text("★", q.x, q.z!, "#ffe030", 22, 6);
    const m = e.mapState;
    const [x, y] = at(m.x, m.z);
    if (Math.abs(m.x) < 900) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(Math.PI - m.yaw);
      ctx.fillStyle = "#fff";
      ctx.strokeStyle = "#c02040";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, -10);
      ctx.lineTo(7, 7);
      ctx.lineTo(-7, 7);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  });
  const click = (ev: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = ev.currentTarget.getBoundingClientRect();
    const x = ((ev.clientX - rect.left) / rect.width) * 1720 - 860;
    const z = ((ev.clientY - rect.top) / rect.height) * 1720 - 860;
    const wp = POIS.find((q) => q.kind === "waypoint" && p.discovered.includes(q.id) && Math.hypot(q.x - 4 - x, q.z + 3 - z) < 40);
    if (wp) engineRef.current?.fastTravel(wp.id);
  };
  return (
    <div className="flex flex-wrap gap-4">
      <canvas ref={ref} width={S} height={S} onClick={click} className="aspect-square max-h-[68vh] max-w-full cursor-crosshair rounded border border-amber-200/40" />
      <div className="text-sm">
        <p className="mb-2 text-slate-300">◆ waystone (click to fast travel) · ⌂ settlement · ☠ lair · ▣ dungeon · ▲ site · ★ quest</p>
        <FastTravel />
      </div>
    </div>
  );
}

function FastTravel() {
  const list = POIS.filter((q) => q.kind === "waypoint" && game.profile.discovered.includes(q.id));
  return (
    <div>
      <h3 className="title-font mb-2 text-amber-100">Waystones</h3>
      {list.map((w) => <button key={w.id} className="btn mb-1 block w-full text-left text-sm" onClick={() => engineRef.current?.fastTravel(w.id)}>{w.name} <span className="text-slate-400">· Lv {REGIONS[w.region].level}</span></button>)}
    </div>
  );
}

function Journal() {
  const p = game.profile;
  const ids = Object.keys(p.quests).sort((a, b) => Number(p.quests[a].done) - Number(p.quests[b].done));
  return (
    <div className="grid gap-4 md:grid-cols-[2fr_1fr]">
      <div>
        {ids.map((id) => {
          const q = questById(id);
          const s = p.quests[id];
          return (
            <div key={id} className={`frame mb-2 rounded p-3 ${s.done ? "opacity-60" : ""}`}>
              <p className="text-xs uppercase tracking-widest text-violet-300">{q.chapter ?? `${q.kind} quest`}</p>
              <p className="title-font text-lg text-amber-100">{q.name} {s.done && "✓"}</p>
              <p className="text-sm text-slate-300">{q.summary}</p>
              {q.steps.slice(0, s.done ? q.steps.length : s.step + 1).map((st, i) => <p key={i} className={`text-sm ${i < s.step || s.done ? "text-slate-500 line-through" : "text-emerald-200"}`}>• {st.text}</p>)}
              {!s.done && <button className={`btn mt-1 text-xs ${p.tracked === id ? "btn-on" : ""}`} onClick={() => { p.tracked = id; bump(); }}>{p.tracked === id ? "Tracking" : "Track"}</button>}
            </div>
          );
        })}
      </div>
      <div>
        <h3 className="title-font text-amber-100">Lore ({p.lore.length}/{LORE.length})</h3>
        {p.lore.map((i) => <p key={i} className="mb-2 border-l-2 border-cyan-400/50 pl-2 text-sm text-slate-300">{LORE[i]}</p>)}
        {p.lore.length === 0 && <p className="text-sm text-slate-500">Glowing tablets hide across the realms.</p>}
      </div>
    </div>
  );
}

function Bestiary() {
  const b = game.profile.bestiary;
  return (
    <div>
      <h3 className="title-font mb-2 text-xl text-amber-100">Great Beasts</h3>
      <div className="grid gap-2 md:grid-cols-2">
        {BOSS_IDS.map((id) => {
          const d = BOSSES[id], e = b[id];
          const known = !!e && (e.seen > 0 || e.clues > 0);
          return (
            <div key={id} className="frame rounded p-3 text-sm">
              <p className="title-font text-amber-200">{known ? d.name : "??? (undiscovered)"} <span className="text-xs text-violet-300">{d.tier}{d.optional ? " · optional" : ""}</span></p>
              <p className="text-slate-400">Habitat: {REGIONS[d.region].name}{known ? ` — ${d.habitat.split(",")[0]}` : ""}</p>
              {known && (
                <>
                  <p>Weak: <span style={{ color: ELEMENTS[d.weak].css }}>{ELEMENTS[d.weak].name}</span> · Resists: <span style={{ color: ELEMENTS[d.resist].css }}>{ELEMENTS[d.resist].name}</span></p>
                  <p className="text-slate-300">{d.lore}</p>
                  {d.condition && <p className="text-rose-200">Condition: {d.condition}</p>}
                  <p className="text-xs text-slate-400">Drops: {d.drops.map(([i]) => itemName(i)).join(", ")}</p>
                  <p className="text-xs text-slate-400">Encounters {e.seen} · Defeated {e.kills} · Fallen to it {e.deaths} · Clues {e.clues}/3</p>
                </>
              )}
            </div>
          );
        })}
      </div>
      <h3 className="title-font mb-2 mt-4 text-xl text-amber-100">Creatures ({Object.keys(CREATURES).filter((id) => b[id]?.seen || b[id]?.kills).length}/{Object.keys(CREATURES).length})</h3>
      <div className="grid gap-2 md:grid-cols-3">
        {Object.values(CREATURES).filter((c) => b[c.id]?.seen || b[c.id]?.kills).map((c) => (
          <div key={c.id} className="rounded border border-white/15 bg-black/30 p-2 text-xs">
            <p className="text-sm text-amber-100">{c.name} <span className="text-slate-400">· {c.temper}</span></p>
            <p className="text-slate-300">{c.info}</p>
            <p>{c.weak ? `Weak: ${ELEMENTS[c.weak].name} ` : ""}{c.resist ? `· Resists: ${ELEMENTS[c.resist].name}` : ""}</p>
            <p className="text-slate-400">Habitat: {Object.values(REGIONS).filter((r) => r.wildlife.includes(c.id)).map((r) => r.name).join(", ") || "Special"}</p>
            <p className="text-slate-400">Drops: {c.drops.map(([i]) => itemName(i)).join(", ")} · Slain {b[c.id]?.kills ?? 0}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

function RecipeList({ stations }: { stations: Recipe["station"][] }) {
  const p = game.profile;
  return (
    <div className="grid gap-2 md:grid-cols-2">
      {RECIPES.filter((r) => stations.includes(r.station)).map((r) => {
        const locked = r.requiresBoss && !p.bossesDefeated.includes(r.requiresBoss);
        return (
          <div key={r.id} className="flex items-center justify-between gap-2 rounded border border-white/15 bg-black/30 p-2 text-sm">
            <div>
              <p style={{ color: r.gear ? RARITY[r.gear.rarity].css : undefined }}>{locked ? "🔒 " : ""}{r.name}</p>
              <p className="text-xs text-slate-400">{locked ? `Defeat ${BOSSES[r.requiresBoss!].name}` : costText(r.cost, r.gold)}</p>
            </div>
            <button className="btn text-xs" disabled={!!locked || !canAfford(r.cost, r.gold)} onClick={() => { if (craft(r.id)) audio.sfx("pickup"); }}>{r.station === "cook" ? "Cook" : "Craft"}</button>
          </div>
        );
      })}
    </div>
  );
}

function Forge() {
  const [tab, setTab] = useState<"craft" | "enhance">("craft");
  const p = game.profile;
  const equipped = p.gear.filter((g) => Object.values(p.equipped).includes(g.uid));
  const repairCost = p.gear.reduce((s, g) => s + Math.ceil((100 - g.durability) * 0.3), 0);
  return (
    <div>
      <div className="mb-3 flex gap-2">
        <button className={`btn ${tab === "craft" ? "btn-on" : ""}`} onClick={() => setTab("craft")}>Craft</button>
        <button className={`btn ${tab === "enhance" ? "btn-on" : ""}`} onClick={() => setTab("enhance")}>Enhance & Enchant</button>
        <button className="btn ml-auto" disabled={repairCost === 0 || p.gold < repairCost} onClick={() => { repairAll(); audio.sfx("pickup"); }}>Repair all ({repairCost}g)</button>
      </div>
      {tab === "craft" ? <RecipeList stations={["forge", "alchemy"]} /> : (
        <div className="grid gap-2 md:grid-cols-2">
          {equipped.map((g) => {
            const c = enhanceCost(g);
            return (
              <GearCard key={g.uid} g={g}>
                <button className="btn text-xs" disabled={g.plus >= 6 || !canAfford(c.cost, c.gold)} onClick={() => { if (enhance(g.uid)) audio.sfx("level"); }}>{g.plus >= 6 ? "Max" : `Enhance: ${costText(c.cost, c.gold)}`}</button>
                {g.weapon && ELEMENT_IDS.map((e) => (
                  <button key={e} className="btn text-xs" style={{ color: ELEMENTS[e].css }} disabled={g.enchant === e || !canAfford(ENCHANT_COST[e], 100)} title={`${costText(ENCHANT_COST[e], 100)}`} onClick={() => { if (enchant(g.uid, e)) audio.sfx("magic"); }}>{ELEMENTS[e].name}</button>
                ))}
              </GearCard>
            );
          })}
          <p className="col-span-full text-xs text-slate-400">Hover an element to see its material cost (plus 100 gold).</p>
        </div>
      )}
    </div>
  );
}

function Shop() {
  const p = game.profile;
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <div>
        <h3 className="title-font mb-2 text-amber-100">Buy — {p.gold} gold</h3>
        {SHOP.map((s) => {
          const owned = s.gear && p.gear.some((g) => g.name === s.gear!.name);
          return (
            <div key={s.id} className="mb-1 flex items-center justify-between rounded border border-white/10 bg-black/30 px-2 py-1 text-sm">
              <span style={{ color: s.gear ? RARITY[s.gear.rarity].css : undefined }}>{s.gear?.name ?? itemName(s.id)}</span>
              <button className="btn text-xs" disabled={p.gold < s.price || owned} onClick={() => { if (buy(s.id)) audio.sfx("pickup"); }}>{owned ? "Owned" : `${s.price}g`}</button>
            </div>
          );
        })}
      </div>
      <div>
        <h3 className="title-font mb-2 text-amber-100">Sell</h3>
        {Object.entries(p.inventory).filter(([id, n]) => n > 0 && sellValue(id) > 0).map(([id, n]) => (
          <div key={id} className="mb-1 flex items-center justify-between rounded border border-white/10 bg-black/30 px-2 py-1 text-sm">
            <span>{itemName(id)} ×{n}</span>
            <button className="btn text-xs" onClick={() => { sell(id); audio.sfx("ui"); }}>Sell 1 · {sellValue(id)}g</button>
          </div>
        ))}
      </div>
    </div>
  );
}

function Inn() {
  const p = game.profile;
  const [tab, setTab] = useState<"rest" | "cook" | "chest">("rest");
  return (
    <div>
      <div className="mb-3 flex gap-2">
        {(["rest", "cook", "chest"] as const).map((t) => <button key={t} className={`btn capitalize ${tab === t ? "btn-on" : ""}`} onClick={() => setTab(t)}>{t === "chest" ? "Storage chest" : t}</button>)}
      </div>
      {tab === "rest" && (
        <div className="space-y-2">
          <p className="text-slate-300">Resting restores you, saves the game and sets your checkpoint.</p>
          <button className="btn mr-2" onClick={() => engineRef.current?.rest(7)}>Rest until morning</button>
          <button className="btn" onClick={() => engineRef.current?.rest(21.5)}>Rest until night</button>
        </div>
      )}
      {tab === "cook" && <RecipeList stations={["cook", "alchemy"]} />}
      {tab === "chest" && (
        <div className="grid gap-4 md:grid-cols-2">
          {([["Your bag", p.inventory, true], ["Storage", p.storage, false]] as const).map(([title, src, toStore]) => (
            <div key={title}>
              <h3 className="title-font text-amber-100">{title}</h3>
              {Object.entries(src).filter(([, n]) => n > 0).map(([id, n]) => <button key={id} className="btn mb-1 block w-full text-left text-sm" onClick={() => moveStorage(id, toStore)}>{itemName(id)} ×{n} <span className="float-right">{toStore ? "store →" : "← take"}</span></button>)}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function Board() {
  const p = game.profile;
  const region = engineRef.current?.world.region ?? "verdant";
  const offers = QUESTS.filter((q) => q.giver && !p.quests[q.id] && (!q.requires || p.quests[q.requires]?.done));
  const bounties = [...new Set(REGIONS[region].wildlife)].filter((id) => CREATURES[id].temper === "hostile" || CREATURES[id].temper === "elite");
  return (
    <div>
      <h3 className="title-font text-amber-100">Requests</h3>
      {offers.length === 0 && <p className="text-sm text-slate-400">No requests posted right now.</p>}
      {offers.map((q) => (
        <div key={q.id} className="frame mb-2 flex justify-between gap-3 rounded p-2 text-sm">
          <div><p className="text-amber-200">{q.name}</p><p className="text-slate-300">{q.summary}</p></div>
          <button className="btn" onClick={() => startQuest(q.id)}>Accept</button>
        </div>
      ))}
      <h3 className="title-font mt-4 text-amber-100">Bounties — {REGIONS[region].name}</h3>
      {p.bounty && <p className="mb-2 text-emerald-200">Active: {p.bounty.name} {p.bounty.count}/{p.bounty.need} · {p.bounty.gold}g</p>}
      {bounties.map((id) => {
        const c = CREATURES[id];
        const need = c.temper === "elite" ? 1 : 4;
        return (
          <button key={id} className="btn mb-1 mr-2 text-sm" disabled={!!p.bounty} onClick={() => { p.bounty = { target: id, name: `Hunt ${need}× ${c.name}`, need, count: 0, gold: Math.round(c.xp * need * 0.8), xp: c.xp * need }; toast("Bounty accepted", "quest"); bump(); }}>
            {need}× {c.name} · {Math.round(c.xp * need * 0.8)}g
          </button>
        );
      })}
      {p.bounty && <button className="btn ml-2 text-xs" onClick={() => { p.bounty = undefined; bump(); }}>Abandon</button>}
    </div>
  );
}

function BossRecords() {
  const p = game.profile;
  return (
    <div>
      <p className="mb-3 text-slate-300">Seek tracks, hunter records and ravaged camps near each lair to learn a beast&apos;s weakness. Replay fights through Boss Rush and Legendary Hunts.</p>
      <table className="w-full text-left text-sm">
        <thead className="text-amber-200"><tr><th>Beast</th><th>Tier</th><th>Level</th><th>Clues</th><th>Status</th></tr></thead>
        <tbody>
          {BOSS_IDS.map((id) => (
            <tr key={id} className="border-t border-white/10">
              <td className="py-1">{BOSSES[id].name}<span className="block text-xs text-slate-500">{BOSSES[id].habitat}</span></td>
              <td>{BOSSES[id].tier}</td>
              <td>{BOSSES[id].level}</td>
              <td>{p.bestiary[id]?.clues ?? 0}/3</td>
              <td>{p.bossesDefeated.includes(id) ? <span className="text-emerald-300">Slain</span> : <span className="text-slate-400">At large</span>}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Choice() {
  const p = game.profile;
  const commune = p.lore.length >= 8 || !!p.quests.s_vesper?.done;
  const pick = engineRef.current;
  return (
    <div className="text-center">
      <p className="mb-5 text-lg text-slate-200">The Devourer lies broken open before you. It is small, and afraid. What kind of Maker are you?</p>
      <div className="flex flex-wrap justify-center gap-4">
        <button className="frame w-60 rounded-lg p-4 hover:border-amber-200" onClick={() => pick?.chooseEnding("reseal")}><b className="title-font text-amber-200">Reseal</b><p className="text-sm text-slate-300">Become the eighth lock.</p></button>
        <button className="frame w-60 rounded-lg p-4 hover:border-amber-200" onClick={() => pick?.chooseEnding("destroy")}><b className="title-font text-rose-300">Destroy</b><p className="text-sm text-slate-300">End it, and every memory it holds.</p></button>
        <button className="frame w-60 rounded-lg p-4 hover:border-amber-200 disabled:opacity-40" disabled={!commune} onClick={() => pick?.chooseEnding("commune")}><b className="title-font text-violet-300">Commune</b><p className="text-sm text-slate-300">{commune ? "Speak its true name." : "Requires 8 lore tablets, or Vesper's trust."}</p></button>
      </div>
    </div>
  );
}

export default function Panels({ quit }: { quit: () => void }) {
  const panel = useUI((s) => s.panel);
  useUI((s) => s.rev);
  if (!panel) return null;
  const e = engineRef.current;
  const open = (p: PanelId) => e?.openPanel(p);
  const titles: Record<Exclude<PanelId, null>, string> = { pause: "Paused", inventory: "Inventory & Equipment", skills: "Skill Garden", map: "World Map", journal: "Quest Journal", bestiary: "Bestiary", crafting: "Crafting", shop: "Merchant", settings: "Settings", bosses: "Boss Records", storage: "Storage", inn: "Inn", board: "Quest Board", upgrade: "Forge", fasttravel: "Waystone", choice: "The Final Choice" };
  const tabs: [PanelId, string][] = [["inventory", "Bag [I]"], ["skills", "Skills [K]"], ["map", "Map [M]"], ["journal", "Journal [J]"], ["bestiary", "Bestiary [B]"], ["crafting", "Alchemy"], ["bosses", "Bosses"], ["settings", "Settings"]];

  return (
    <div className="absolute inset-0 grid place-items-center bg-black/55 p-4">
      <div className="frame rise flex max-h-[92vh] w-full max-w-5xl flex-col rounded-lg">
        <div className="flex items-center justify-between border-b border-amber-200/25 px-5 py-3">
          <h2 className="title-font text-2xl tracking-widest text-amber-100">{titles[panel]}</h2>
          {panel !== "choice" && <button className="btn" onClick={() => open(null)}>Close [Esc]</button>}
        </div>
        <div className="scroll min-h-0 flex-1 p-5">
          {panel === "pause" && (
            <div className="grid gap-5 md:grid-cols-[14rem_1fr]">
              <div className="space-y-2">
                <button className="btn block w-full" onClick={() => open(null)}>Resume</button>
                <button className="btn block w-full" onClick={() => void e?.save("Manual save", true)}>Save game</button>
                {tabs.map(([p, n]) => <button key={p} className="btn block w-full" onClick={() => open(p)}>{n}</button>)}
                <button className="btn block w-full" onClick={quit}>Quit to menu</button>
              </div>
              <div className="space-y-1 text-sm leading-6 text-slate-300">
                <p><b>Move</b> WASD / arrows · <b>Look</b> mouse (click to capture) or , .</p>
                <p><b>Sprint / Dodge</b> hold / tap Shift (or F) · dodge late for a Perfect Dodge</p>
                <p><b>Attack</b> LMB or L · hold and release to charge · <b>Heavy</b> RMB or O · <b>Special</b> Q</p>
                <p><b>Guard / Parry</b> V · tap right before impact to parry</p>
                <p><b>Jump</b> Space · <b>Dive</b> C · <b>Lock-on</b> Tab · <b>Interact</b> E</p>
                <p><b>Weapon</b> Z / X / wheel · <b>Element</b> T · <b>Imbue</b> G</p>
                <p><b>Abilities</b> 1-4 · <b>Ultimate</b> R · <b>Potions</b> H / N · <b>Mount</b> Y</p>
                <p className="pt-2 text-amber-200">Reactions: chill then heavy = Shatter · water/chill + lightning = Conduct · burn + wind = Wildfire · chill + fire = Melt.</p>
              </div>
            </div>
          )}
          {panel === "inventory" && <Inventory />}
          {panel === "skills" && <SkillGarden />}
          {panel === "map" && <WorldMap />}
          {panel === "journal" && <Journal />}
          {panel === "bestiary" && <Bestiary />}
          {panel === "crafting" && <RecipeList stations={["alchemy"]} />}
          {panel === "upgrade" && <Forge />}
          {panel === "shop" && <Shop />}
          {panel === "inn" && <Inn />}
          {panel === "board" && <Board />}
          {panel === "bosses" && <BossRecords />}
          {panel === "settings" && <div className="max-w-lg"><SettingsForm /></div>}
          {panel === "fasttravel" && <FastTravel />}
          {panel === "choice" && <Choice />}
        </div>
      </div>
    </div>
  );
}
