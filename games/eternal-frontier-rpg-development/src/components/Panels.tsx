"use client";
import { useState } from "react";
import { item, ITEMS, RARITY_COLOR, RECIPES, type Slot } from "@/game/data/items";
import { BOSSES, SPECIES } from "@/game/data/species";
import { WILD_BOSSES } from "@/game/data/wildBosses";
import { QUESTS } from "@/game/data/quests";
import { keyLabel } from "@/game/input";
import { useGame, type PanelId } from "@/game/store";
import * as rules from "@/game/systems/rules";
import { tierCost, tierOf, MAX_TIER } from "@/game/systems/enhance";
import { ENHANCEMENT_TREES } from "@/game/data/enhancements";
import type { ItemStack, Settings } from "@/game/systems/rules";
import { BIOMES } from "@/game/world/biomes";
import { LOCATION_BY_ID, LOCATIONS } from "@/game/world/locations";
import { WorldMap } from "./WorldMap";

const SLOTS: Slot[] = ["weapon", "helmet", "armor", "gloves", "boots", "accessory"];
const ICON: Record<string, string> = { weapon: "⚔️", armor: "🛡️", consumable: "🧪", material: "🪨", quest: "✉️" };
const label = (k: string) => ({ critDamage: "crit damage", crit: "crit %" })[k] ?? k;

function useEngine() {
  useGame((s) => s.version);
  return useGame((s) => s.engine)!;
}

function ItemName({ stack }: { stack: ItemStack }) {
  const def = item(stack.id);
  return (
    <span style={{ color: RARITY_COLOR[def.rarity] }} className="font-bold">
      {def.name}
      {stack.upgrade ? ` +${stack.upgrade}` : ""}
      {stack.qty > 1 ? ` ×${stack.qty}` : ""}
    </span>
  );
}

function StatList({ stack, compare }: { stack: ItemStack; compare?: ItemStack }) {
  const a = rules.itemStats(stack), b = compare ? rules.itemStats(compare) : {};
  const keys = [...new Set([...Object.keys(a), ...Object.keys(b)])] as (keyof typeof a)[];
  return (
    <div className="text-xs">
      {keys.map((k) => {
        const diff = (a[k] ?? 0) - (b[k] ?? 0);
        return (
          <div key={k} className="flex justify-between capitalize">
            <span>{label(k)}</span>
            <span>
              {a[k] ?? 0}
              {compare && diff !== 0 && <b className={diff > 0 ? "ml-2 text-emerald-300" : "ml-2 text-rose-300"}>{diff > 0 ? "▲" : "▼"}{Math.abs(diff)}</b>}
            </span>
          </div>
        );
      })}
    </div>
  );
}

function Inventory() {
  const engine = useEngine();
  const data = engine.data;
  const [sort, setSort] = useState<rules.SortKey>("type");
  const [selected, setSelected] = useState<string | null>(null);
  const list = rules.sortInventory(data.inventory, sort);
  const stack = list.find((s) => s.uid === selected) ?? Object.values(data.equipment).find((s) => s?.uid === selected);
  const def = stack ? item(stack.id) : null;
  const worn = def?.slot ? data.equipment[def.slot] : undefined;
  return (
    <div className="ef-inventory-grid">
      <div className="ef-inventory-equipment">
        <h3 className="title-font mb-2 text-amber-300">Equipment</h3>
        {SLOTS.map((slot) => {
          const s = data.equipment[slot];
          return (
            <button key={slot} className="btn mb-1.5 block w-full text-left text-xs" onClick={() => s && setSelected(s.uid)}>
              <span className="block text-[10px] uppercase text-slate-400">{slot}</span>
              {s ? <ItemName stack={s} /> : <span className="text-slate-500">empty</span>}
            </button>
          );
        })}
      </div>
      <div>
        <div className="ef-sort mb-2 flex flex-wrap items-center gap-1 text-xs">
          Sort:
          {(["type", "rarity", "name", "value"] as const).map((k) => (
            <button key={k} className={`btn text-xs ${sort === k ? "btn-gold" : ""}`} onClick={() => setSort(k)}>{k}</button>
          ))}
        </div>
        <div className="scroll ef-inventory-list grid max-h-[55vh] grid-cols-2 content-start gap-1.5 pr-1">
          {list.map((s) => (
            <button key={s.uid} className={`btn text-left text-xs ${selected === s.uid ? "ring-2 ring-amber-300" : ""}`} onClick={() => setSelected(s.uid)}>
              {ICON[item(s.id).kind]} <ItemName stack={s} />
            </button>
          ))}
        </div>
      </div>
      <div className="chip p-3">
        {stack && def ? (
          <>
            <ItemName stack={stack} />
            <div className="text-[11px] uppercase text-slate-400">{def.rarity} {def.weapon ?? def.slot ?? def.kind}{def.level && def.level > 1 ? ` · requires Lv ${def.level}` : ""}</div>
            <p className="my-2 text-xs text-slate-300">{def.description}</p>
            <StatList stack={stack} compare={worn && worn.uid !== stack.uid ? worn : undefined} />
            {stack.durability !== undefined && <div className="mt-1 text-xs">Durability {Math.ceil(stack.durability)}%{stack.durability <= 0 && " (broken: repair at a forge)"}</div>}
            <div className="mt-1 text-xs text-slate-400">Sells for {rules.sellPrice(stack)} gold</div>
            <div className="mt-3 flex flex-col gap-1.5">
              {def.slot && worn?.uid !== stack.uid && <button className="btn btn-gold" onClick={() => engine.action((d) => rules.equip(d, stack.uid))}>Equip</button>}
              {def.slot && worn?.uid === stack.uid && <button className="btn" onClick={() => engine.action((d) => rules.unequip(d, def.slot!))}>Unequip</button>}
              {def.effect && <button className="btn btn-gold" onClick={() => engine.consume(stack.uid)}>Use</button>}
            </div>
          </>
        ) : (
          <p className="text-xs text-slate-400">Select an item to inspect and compare it.</p>
        )}
      </div>
    </div>
  );
}

function Character() {
  const engine = useEngine();
  const data = engine.data;
  const d = engine.player.stats;
  const rows: [string, string | number][] = [
    ["Level", data.player.level], ["Experience", `${data.player.xp} / ${rules.xpToNext(data.player.level)}`], ["Health", d.health], ["Mana", d.mana], ["Stamina", d.stamina],
    ["Attack", d.attack], ["Defense", d.defense], ["Luck", d.luck], ["Critical chance", `${d.crit.toFixed(1)}%`], ["Critical damage", `${d.critDamage}%`], ["Movement speed", `${d.speed}%`],
  ];
  return (
    <div className="ef-character-grid">
      <div>
        <h3 className="title-font mb-2 text-amber-300">Status</h3>
        {rows.map(([k, v]) => (
          <div key={k} className="flex justify-between border-b border-white/10 py-1 text-sm"><span className="text-slate-300">{k}</span><b>{v}</b></div>
        ))}
      </div>
      <div>
        <h3 className="title-font mb-2 text-amber-300">Attributes <span className="text-sm text-emerald-300">{data.player.points} points</span></h3>
        {rules.ATTRIBUTES.map((a) => (
          <div key={a.id} className="mb-2 flex items-center justify-between">
            <div><b>{a.name}</b> {data.player.attributes[a.id]}<div className="text-[11px] text-slate-400">{a.effect}</div></div>
            <button className="btn btn-gold" disabled={!data.player.points} aria-label={`Increase ${a.name}`} onClick={() => engine.action((g) => rules.spendPoint(g, a.id))}>+</button>
          </div>
        ))}
      </div>
      <div>
        <h3 className="title-font mb-2 text-amber-300">Bio-enhancements <span className="text-sm text-emerald-300">{data.enhancements?.points ?? 0} points</span></h3>
        {ENHANCEMENT_TREES.map((t) => {
          const enh = data.enhancements;
          const tier = tierOf(enh, t.id);
          const unlocked = !!enh?.unlocked.includes(t.id);
          const next = tier < MAX_TIER ? t.tiers[tier] : null;
          const cost = tierCost(tier);
          return (
            <div key={t.id} className={`mb-2 text-sm ${unlocked ? "" : "opacity-50"}`}>
              <div className="flex items-center justify-between gap-2">
                <b>{t.name}</b>
                <span className="text-xs text-slate-400">{tier}/{MAX_TIER}</span>
              </div>
              <div className="text-xs text-slate-400">{t.summary}</div>
              {!unlocked ? (
                <div className="text-xs text-slate-300">Locked. Rescue the captured scientist on continent {t.continent}.</div>
              ) : next ? (
                <div className="flex items-center justify-between gap-2 text-xs text-slate-300">
                  <span>Next: {next.name}. {next.description}</span>
                  <button className="btn btn-gold" disabled={(enh?.points ?? 0) < cost} onClick={() => engine.action((g) => rules.installEnhancement(g, t.id))}>Install ({cost})</button>
                </div>
              ) : <div className="text-xs text-emerald-300">Fully installed.</div>}
            </div>
          );
        })}
      </div>
      <div>
        <h3 className="title-font mb-2 text-amber-300">Skills</h3>
        {rules.SKILLS.map((s, i) => (
          <div key={s.id} className={`mb-2 text-sm ${data.player.level < s.level ? "opacity-45" : ""}`}>
            <b>{s.icon} {s.name}</b> <span className="text-xs text-slate-400">key {i + 1} · {s.mana} MP · Lv {s.level}</span>
            <div className="text-xs text-slate-300">{s.description}</div>
          </div>
        ))}
        <h3 className="title-font mb-1 mt-3 text-amber-300">Travel unlocked</h3>
        <div className="text-sm">Zephyr, your travel companion: follows you, carries you when mounted (V), and flies.</div>
        <div className="text-xs text-slate-400">{data.world.unlocks.join(", ") || "Other mounts are earned through quests or services."}</div>
        <h3 className="title-font mb-1 mt-3 text-amber-300">Equipment bonuses</h3>
        {SLOTS.map((s) => data.equipment[s] && (
          <div key={s} className="text-xs"><ItemName stack={data.equipment[s]!} />: {Object.entries(rules.itemStats(data.equipment[s]!)).map(([k, v]) => `+${v} ${label(k)}`).join(", ")}</div>
        ))}
      </div>
    </div>
  );
}

function Journal() {
  const engine = useEngine();
  const bump = useGame((s) => s.bump);
  const data = engine.data;
  return (
    <div className="ef-journal-grid">
      <div className="scroll max-h-[60vh] pr-2">
        <h3 className="title-font mb-2 text-amber-300">Active quests</h3>
        {!data.quests.active.length && <p className="text-sm text-slate-400">No active quests. Speak with Dispatcher Maren at Halvar Station, or visit a guild board.</p>}
        {data.quests.active.map((state) => {
          const q = rules.questDef(state.id)!;
          const tracked = data.quests.tracked === q.id;
          return (
            <div key={q.id} className="chip mb-2 p-3">
              <div className="flex items-center justify-between gap-2">
                <div><span className="title-font font-bold text-amber-200">{q.name}</span> <span className="text-[11px] uppercase text-slate-400">{q.category}</span></div>
                <button className={`btn text-xs ${tracked ? "btn-gold" : ""}`} onClick={() => { data.quests.tracked = q.id; bump(); }}>{tracked ? "Tracking" : "Track"}</button>
              </div>
              <p className="my-1 text-xs text-slate-300">{q.summary}</p>
              {q.objectives.map((o, i) => (
                <div key={o.text} className={`text-xs ${state.progress[i] >= o.count ? "text-emerald-300" : ""}`}>◆ {o.text} ({state.progress[i]}/{o.count})</div>
              ))}
              <div className="mt-1 text-[11px] text-slate-400">Reward: {q.rewards.xp} XP, {q.rewards.gold} gold{q.rewards.unlock ? `, unlocks ${q.rewards.unlock}` : ""}</div>
            </div>
          );
        })}
      </div>
      <div>
        <h3 className="title-font mb-2 text-amber-300">Completed ({data.quests.done.length}/{QUESTS.length})</h3>
        {data.quests.done.map((id) => <div key={id} className="text-sm text-emerald-300">✓ {rules.questDef(id)?.name}</div>)}
      </div>
    </div>
  );
}

function Craft({ forge }: { forge: boolean }) {
  const engine = useEngine();
  const data = engine.data;
  return (
    <div className="scroll ef-craft-grid grid max-h-[55vh] grid-cols-2 gap-2 pr-1">
      {RECIPES.filter((r) => forge ? r.station === "forge" : true).map((r) => {
        const def = item(r.out);
        const error = rules.canCraft(data, r.id, forge);
        return (
          <div key={r.id} className="chip flex items-center justify-between gap-2 p-2">
            <div className="text-xs">
              <b style={{ color: RARITY_COLOR[def.rarity] }}>{def.name}{r.qty > 1 ? ` ×${r.qty}` : ""}</b>
              <div className="text-slate-400">
                {r.needs.map(([id, n]) => <span key={id} className={`mr-2 ${rules.countItem(data, id) >= n ? "text-emerald-300" : ""}`}>{ITEMS.get(id)!.name} {rules.countItem(data, id)}/{n}</span>)}
                {r.gold ? `${r.gold} gold` : ""}
              </div>
            </div>
            <button className="btn text-xs" disabled={!!error} title={error ?? "Craft"} onClick={() => engine.action((d) => rules.craft(d, r.id, forge))}>
              {r.station === "forge" && !forge ? "Forge only" : "Craft"}
            </button>
          </div>
        );
      })}
    </div>
  );
}

function Shop({ smith }: { smith: boolean }) {
  const engine = useEngine();
  const data = engine.data;
  const [tab, setTab] = useState(smith ? "upgrade" : "buy");
  const level = data.player.level;
  const stock = smith
    ? ["traveler_sword", "iron_greatsword", "ash_spear", "hunter_bow", "katana_steel", "forge_hammer", "combat_spear", "pulse_pistol", "leather_cap", "leather_gloves", ...(level >= 6 ? ["iron_helm", "iron_mail", "iron_gauntlets", "iron_greaves", "pulse_rifle"] : []), ...(level >= 8 ? ["laser_sword", "shock_knife"] : []), ...(level >= 12 ? ["sniper_rifle"] : []), ...(level >= 14 ? ["laser_katana", "energy_hammer", "plasma_spear", "arc_rifle", "plasma_greatblade"] : []), ...(level >= 3 ? ["field_vest"] : []), ...(level >= 8 ? ["recoil_pistol"] : []), ...(level >= 10 ? ["reactive_plate"] : []), ...(level >= 16 ? ["plasma_blade", "ion_revolver"] : []), ...(level >= 18 ? ["exo_frame"] : []), ...(level >= 20 ? ["shock_cleaver"] : []), ...(level >= 26 ? ["aegis_suit"] : []), ...(level >= 30 ? ["null_caster", "plasma_lance"] : []), ...(level >= 36 ? ["void_edge"] : []), ...(level >= 40 ? ["singularity_rail"] : []), "iron_ore"]
    : ["minor_potion", "ether", "stamina_tonic", "cooked_meat", "lucky_charm", "leather_vest", "leather_boots", "apprentice_staff", "twin_fang", "stim", ...(level >= 6 ? ["med_injector"] : []), ...(level >= 8 ? ["potion", "warding_brew", "adrenal_serum", "shock_grenade"] : []), ...(level >= 12 ? ["neural_booster"] : []), ...(level >= 14 ? ["emp_charge"] : []), ...(level >= 20 ? ["nanite_core"] : [])];
  const tabs = smith ? ["upgrade", "forge", "buy", "sell"] : ["buy", "sell"];
  const gear = [...Object.values(data.equipment), ...data.inventory].filter((s): s is ItemStack => !!s && !!item(s.id).slot && item(s.id).slot !== "accessory");
  return (
    <div>
      <div className="ef-shop-tabs mb-3 flex flex-wrap items-center gap-1.5">
        {tabs.map((t) => <button key={t} className={`btn capitalize ${tab === t ? "btn-gold" : ""}`} onClick={() => setTab(t)}>{t}</button>)}
        {smith && <button className="btn" disabled={!rules.repairCost(data)} onClick={() => engine.action((d) => rules.repairAll(d))}>Repair all ({rules.repairCost(data)}g)</button>}
        <span className="ml-auto font-bold text-amber-300">🪙 {data.player.gold}</span>
      </div>
      {tab === "forge" && <Craft forge />}
      {tab !== "forge" && (
        <div className="scroll ef-shop-grid grid max-h-[52vh] grid-cols-2 gap-2 pr-1">
          {tab === "buy" && stock.map((id) => {
            const def = item(id);
            return (
              <div key={id} className="chip flex items-center justify-between p-2 text-xs">
                <div><b style={{ color: RARITY_COLOR[def.rarity] }}>{def.name}</b><div className="text-slate-400">{def.description}</div></div>
                <button className="btn ml-2 shrink-0" disabled={data.player.gold < def.value} onClick={() => engine.action((d) => rules.buy(d, id))}>Buy {def.value}g</button>
              </div>
            );
          })}
          {tab === "sell" && data.inventory.filter((s) => item(s.id).kind !== "quest").map((s) => (
            <div key={s.uid} className="chip flex items-center justify-between p-2 text-xs">
              <ItemName stack={s} />
              <button className="btn" onClick={() => engine.action((d) => rules.sell(d, s.uid))}>Sell {rules.sellPrice(s)}g</button>
            </div>
          ))}
          {tab === "upgrade" && gear.map((s) => {
            const cost = rules.upgradeCost(s);
            const max = (s.upgrade ?? 0) >= 5;
            return (
              <div key={s.uid} className="chip flex items-center justify-between p-2 text-xs">
                <div><ItemName stack={s} /><div className="text-slate-400">{max ? "Fully upgraded" : `${cost.gold}g + ${cost.ore} ${item(cost.oreId).name} (have ${rules.countItem(data, cost.oreId)})`}</div></div>
                <button className="btn" disabled={max || data.player.gold < cost.gold || rules.countItem(data, cost.oreId) < cost.ore} onClick={() => engine.action((d) => rules.upgrade(d, s))}>Upgrade</button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function Bestiary() {
  const engine = useEngine();
  const book = engine.data.world.bestiary;
  const all = [...SPECIES, ...BOSSES, ...WILD_BOSSES];
  const seen = all.filter((s) => book[s.id]?.seen).length;
  return (
    <div>
      <div className="mb-2 text-sm text-slate-300">Recorded {seen} of {all.length} creatures</div>
      <div className="scroll ef-bestiary-grid grid max-h-[58vh] grid-cols-3 gap-2 pr-1">
        {all.map((s) => {
          const e = book[s.id];
          const boss = "title" in s;
          return (
            <div key={s.id} className={`chip p-2 text-xs ${e?.seen ? "" : "opacity-45"}`}>
              <div className="flex items-center gap-2">
                <span className="inline-block h-4 w-4 rounded-full border border-white/30" style={{ background: e?.seen ? `#${s.color.toString(16).padStart(6, "0")}` : "#222" }} />
                <b className={boss ? "text-rose-300" : "text-amber-200"}>{e?.seen ? s.name : "???"}</b>
              </div>
              <div className="text-slate-400">{s.biomes.map((b) => BIOMES.find((x) => x.id === b)!.name).join(", ")}</div>
              {e?.seen && <><div>Lv {s.level} · {boss ? "legend" : s.temperament} · {s.active === "any" ? "day & night" : s.active}</div><div className="text-slate-300">{s.lore}</div><div className="text-slate-400">Slain {e.kills} · Drops {s.drops.map((d) => ITEMS.get(d)!.name).join(", ")}</div></>}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function SettingsView() {
  const settings = useGame((s) => s.settings);
  const engine = useGame((s) => s.engine);
  const [binding, setBinding] = useState<string | null>(null);
  const update = (patch: Partial<Settings>) => {
    const next = { ...settings, ...patch };
    useGame.setState({ settings: next });
    engine?.applySettings(next);
  };
  return (
    <div className="ef-settings-grid">
      <div className="space-y-4 text-sm">
        <div>
          <div className="mb-1 text-amber-300">Graphics quality</div>
          <div className="ef-quality-options flex flex-wrap gap-1">
            {(["low", "medium", "high", "ultra"] as const).map((q) => <button key={q} className={`btn capitalize ${settings.quality === q ? "btn-gold" : ""}`} aria-pressed={settings.quality === q} onClick={() => update({ quality: q })}>{q}</button>)}
          </div>
        </div>
        <div>
          <div className="mb-1 text-amber-300">Touch controls</div>
          <div className="ef-touch-options flex flex-wrap gap-1" aria-label="Touch controls preference">
            {(["auto", "on", "off"] as const).map((mode) => <button key={mode} className={`btn capitalize ${settings.touchControls === mode ? "btn-gold" : ""}`} aria-label={`Touch controls ${mode}`} aria-pressed={settings.touchControls === mode} onClick={() => update({ touchControls: mode })}>{mode}</button>)}
          </div>
          <p className="mt-1 text-xs text-slate-400">Auto shows controls on touch devices or narrow screens.</p>
        </div>
        {([["volume", "Master volume", 0, 1], ["music", "Music", 0, 1], ["sensitivity", "Mouse sensitivity", 0.3, 2.5], ["touchSensitivity", "Touch look sensitivity", 0.3, 2.5]] as const).map(([key, name, min, max]) => (
          <label key={key} className="block">
            <span className="text-amber-300">{name}</span>
            <input type="range" className="w-full accent-amber-400" min={min} max={max} step={0.05} value={settings[key]} onChange={(e) => update({ [key]: Number(e.target.value) })} />
          </label>
        ))}
        <p className="text-xs text-slate-400">Mouse: left click to attack, right click to block/parry, wheel to zoom. Touch: drag to look, pinch to zoom.</p>
        <p className="text-xs text-slate-400">Zephyr follows you from the start. Press {keyLabel(settings.keys.zephyrMount)} to mount or dismount, Jump to rise, Dive to land, and hold Sprint to boost.</p>
      </div>
      <div>
        <div className="mb-1 flex items-center justify-between text-sm text-amber-300">
          Key bindings
          <button className="btn text-xs" onClick={() => update({ keys: rules.DEFAULT_KEYS })}>Reset</button>
        </div>
        <div className="scroll ef-key-grid grid max-h-[50vh] grid-cols-2 gap-1 pr-1">
          {Object.entries(settings.keys).map(([action, code]) => (
            <button
              key={action}
              className={`btn flex justify-between text-xs ${binding === action ? "btn-gold" : ""}`}
              onClick={() => setBinding(action)}
              onKeyDown={(e) => {
                if (binding !== action) return;
                e.preventDefault();
                e.stopPropagation();
                if (e.code !== "Escape") {
                  const keys = { ...settings.keys };
                  const other = Object.keys(keys).find((k) => keys[k] === e.code);
                  if (other) keys[other] = code; // swap to avoid duplicates
                  keys[action] = e.code;
                  update({ keys });
                }
                setBinding(null);
              }}
            >
              <span className="capitalize">{ACTION_LABELS[action] ?? action}</span>
              <span>{binding === action ? "press a key" : keyLabel(code)}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

const ACTION_LABELS: Record<string, string> = {
  zephyrSummon: "Summon / send away Zephyr", zephyrMount: "Mount / dismount Zephyr", zephyr: "Zephyr panel",
  zephyr1: "Zephyr special 1", zephyr2: "Zephyr special 2", zephyr3: "Zephyr special 3",
  scope: "Aim sniper scope",
};

function ZephyrPanel() {
  const hud = useGame((s) => s.hud);
  const settings = useGame((s) => s.settings);
  if (!hud) return null;
  const z = hud.zephyr;
  const bar = (value: number, max: number) => Math.max(0, Math.min(100, max > 0 ? (value / max) * 100 : 0));
  const status = hud.underground ? "Waiting outside, it cannot follow you underground" : !z.present ? "Away. Summon it with " + keyLabel(settings.keys.zephyrSummon) : z.mounted ? (hud.petMode === "flying" ? "Carrying you through the sky" : hud.petMode === "landing" ? "Coming down to land" : "Carrying you on the ground") : "Following at your side";
  const rows: [string, string][] = [
    ["Health", `${z.maxHp}`], ["Attack", `${z.attack}`], ["Speed when ridden", `×${z.speed.toFixed(2)}`], ["Breeze energy", `${z.maxEnergy}`],
  ];
  const controls: [string, string][] = [
    [keyLabel(settings.keys.zephyrSummon), "Summon or send Zephyr away"],
    [keyLabel(settings.keys.zephyrMount), "Mount or dismount (land first)"],
    [keyLabel(settings.keys.jump), "Rise and take off while mounted"],
    [keyLabel(settings.keys.dive), "Descend and land"],
    [keyLabel(settings.keys.sprint), "Boost on ground or in flight"],
    [`${keyLabel(settings.keys.zephyr1)}–${keyLabel(settings.keys.zephyr3)}`, "Zephyr specials"],
  ];
  return (
    <div className="ef-zephyr-panel" data-testid="zephyr-panel">
      <div className="ef-zephyr-head">
        <div className="ef-zephyr-badge">{z.level}</div>
        <div className="min-w-0 flex-1">
          <div className="title-font text-lg text-cyan-200">Zephyr · level {z.level}</div>
          <div className="text-xs text-slate-300">{status}</div>
          <div className="ef-zbar-track mt-2"><i className="ef-zbar ef-zbar--xp" style={{ width: `${bar(z.xp, z.xpNext)}%` }} /></div>
          <div className="mt-1 text-xs text-slate-400">XP {z.xp} / {z.xpNext} · earns a share of everything you win while summoned</div>
        </div>
      </div>
      <div className="ef-zephyr-stats">
        {rows.map(([label, value]) => <div key={label}><small>{label}</small><b>{value}</b></div>)}
      </div>
      <h3 className="title-font mb-1 mt-3 text-amber-300">Special attacks</h3>
      <div className="ef-zephyr-abilities">
        {z.specials.map((sp, i) => {
          const state = !sp.unlocked ? `Unlocks at level ${sp.level}` : sp.ready < 1 ? "Recharging" : z.energy < sp.energy ? "Needs more breeze energy" : sp.flight ? "Ready · needs flight" : "Ready";
          return (
            <div key={sp.id} className={`ef-zephyr-ability ${sp.unlocked ? "" : "ef-zephyr-ability--locked"}`}>
              <span className="ef-zephyr-ability-icon">{sp.icon}</span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2"><b>{sp.name}</b><kbd>{keyLabel(settings.keys[`zephyr${i + 1}`])}</kbd></div>
                <div className="text-xs text-slate-300">{ZEPHYR_DESCRIPTIONS[sp.id]}</div>
                <div className="text-[11px] text-slate-400">{state} · {sp.energy} energy{sp.flight ? " · flight only" : ""} · Lv {sp.level}</div>
              </div>
            </div>
          );
        })}
      </div>
      <h3 className="title-font mb-1 mt-3 text-amber-300">Controls</h3>
      <div className="grid grid-cols-1 gap-1 text-xs">
        {controls.map(([key, text]) => <div key={text} className="flex items-center justify-between gap-2"><kbd className="ef-zephyr-key">{key}</kbd><span className="text-slate-300">{text}</span></div>)}
      </div>
    </div>
  );
}

const ZEPHYR_DESCRIPTIONS: Record<string, string> = {
  gale: "Lunge forward and strike everything in its path.",
  talon: "Dive from the sky onto the ground ahead.",
  gust: "A ring of wind that batters and flings nearby foes.",
  veil: "A prismatic shield that absorbs damage aimed at you.",
};

function Travel() {
  const engine = useEngine();
  const p = engine.player.pos;
  return (
    <div>
      <p className="mb-2 text-sm text-slate-300">Waystones you have attuned ({engine.data.world.waystones.length} of {LOCATIONS.filter((l) => l.kind === "city" || l.kind === "village").length}). Travel takes a little in-game time.</p>
      <div className="scroll ef-travel-grid grid max-h-[55vh] grid-cols-3 gap-2">
        {engine.data.world.waystones.map((id) => {
          const l = LOCATION_BY_ID.get(id)!;
          return (
            <button key={id} className="btn text-left" onClick={() => engine.travel(id)}>
              {l.kind === "city" ? "🏰" : "🏠"} {l.name}
              <span className="block text-xs font-normal text-slate-300">{(Math.hypot(l.x - p.x, l.z - p.z) / 1000).toFixed(1)} km</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function Pause() {
  const engine = useEngine();
  const setPanel = useGame((s) => s.setPanel);
  const slot = useGame((s) => s.slot);
  return (
    <div className="ef-pause-actions mx-auto flex w-64 max-w-full flex-col gap-2">
      <button className="btn btn-gold" onClick={() => setPanel(null)}>Resume</button>
      <button className="btn" onClick={() => void engine.save(false)}>Save now (slot {slot})</button>
      <button className="btn" onClick={() => setPanel("saves")}>Save to another slot</button>
      <button className="btn" onClick={() => setPanel("settings")}>Settings</button>
      <button
        className="btn"
        onClick={async () => {
          await engine.save();
          engine.enterMenu();
          useGame.setState({ screen: "menu", panel: null, hud: null });
        }}
      >
        Save and return to title
      </button>
    </div>
  );
}

function SaveTo() {
  const engine = useEngine();
  const slot = useGame((s) => s.slot);
  return (
    <div className="ef-pause-actions mx-auto flex w-72 max-w-full flex-col gap-2">
      {[1, 2, 3].map((n) => (
        <button key={n} className={`btn ${slot === n ? "btn-gold" : ""}`} onClick={() => { useGame.setState({ slot: n }); void engine.save(false); }}>
          Save into slot {n}{slot === n ? " (current)" : ""}
        </button>
      ))}
      <p className="text-xs text-slate-400">Saving replaces what is in that slot. The previous record is kept as a recovery backup.</p>
    </div>
  );
}

const TITLES: Record<PanelId, string> = {
  inventory: "Inventory", character: "Character", map: "World Map", journal: "Quest Journal", craft: "Field Crafting", shop: "Market", smith: "Blacksmith",
  bestiary: "Bestiary", settings: "Settings", travel: "Waystone Travel", pause: "Paused", saves: "Save Management", zephyr: "Zephyr",
};

export function Panels() {
  const panel = useGame((s) => s.panel);
  const setPanel = useGame((s) => s.setPanel);
  if (!panel) return null;
  return (
    <div className="ef-panel-backdrop" onMouseDown={(e) => e.target === e.currentTarget && setPanel(null)}>
      <section className={`frame scroll ef-panel ${panel === "pause" || panel === "saves" ? "ef-panel--small" : ""}`} data-testid={`panel-${panel}`} role="dialog" aria-modal="true" aria-label={TITLES[panel]}>
        <header className="ef-panel-header"><div><span>ETERNAL FRONTIER</span><h2 className="title-font">{TITLES[panel]}</h2></div><button type="button" className="btn" onClick={() => setPanel(null)} aria-label="Close">✕</button></header>
        {panel === "inventory" && <Inventory />}
        {panel === "character" && <Character />}
        {panel === "map" && <WorldMap />}
        {panel === "journal" && <Journal />}
        {panel === "craft" && <Craft forge={false} />}
        {panel === "shop" && <Shop smith={false} />}
        {panel === "smith" && <Shop smith />}
        {panel === "bestiary" && <Bestiary />}
        {panel === "zephyr" && <ZephyrPanel />}
        {panel === "settings" && <SettingsView />}
        {panel === "travel" && <Travel />}
        {panel === "pause" && <Pause />}
        {panel === "saves" && <SaveTo />}
      </section>
    </div>
  );
}
