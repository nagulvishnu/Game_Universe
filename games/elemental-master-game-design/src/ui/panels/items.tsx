/* Inventory & equipment, crafting/forge, merchant and inn storage. */
import { useState } from "react";
import { ITEMS, RARITY_COLOR, RECIPES, SHOP_STOCK, ENCHANT_COST, type ItemDef, type Category } from "../../game/data/items";
import { ELEMENTS, ELEMENT_INFO, type Element } from "../../game/data/elements";
import { POIS } from "../../game/data/world";
import {
  addItem, countItem, equipItem, getItem, isEquipped, stackable, canCraft, craft, upgradeCost, upgradeItem, enchantItem, repairCost, repairAll, sellPrice, derived,
  type Character, type ItemInst,
} from "../../game/state/character";
import { toast } from "../../game/state/store";
import { audio } from "../../game/engine/audio";
import { commit, session } from "../session";
import { Btn, Card, H } from "../kit";

const statText = (d: ItemDef, up = 0) => {
  const out: string[] = [];
  if (d.dmg) out.push(`Weapon power ×${(d.dmg * (1 + up * 0.1)).toFixed(2)}`);
  for (const [k, v] of Object.entries(d.stats || {})) {
    if (k === "elementDmg") for (const [e, x] of Object.entries(v as object)) out.push(`+${Math.round((x as number) * 100)}% ${e} damage`);
    else out.push(`+${(v as number) < 1 ? Math.round((v as number) * 100) + "%" : Math.round((v as number) * (1 + up * 0.1))} ${k}`);
  }
  return out.join(" · ");
};
const nearVillage = () => { const p = session.game!.player.pos; return POIS.some((q) => q.type === "village" && Math.hypot(q.x - p.x, q.z - p.z) < 60); };

function ItemRow({ it, sel, onClick, c }: { it: ItemInst; sel?: boolean; onClick: () => void; c: Character }) {
  const d = ITEMS[it.id];
  return (
    <button onClick={onClick} className={`flex w-full items-center gap-2 rounded border px-2 py-1 text-left text-sm ${sel ? "border-amber-300 bg-amber-500/15" : "border-white/10 bg-white/5"}`}>
      <span>{d.icon}</span>
      <span className="flex-1" style={{ color: RARITY_COLOR[d.rarity] }}>{d.name}{it.up ? ` +${it.up}` : ""}{it.ench ? ` ${ELEMENT_INFO[it.ench].icon}` : ""}</span>
      {isEquipped(c, it.uid) && <span className="rounded bg-emerald-900 px-1 text-[10px] text-emerald-200">E</span>}
      {it.qty > 1 && <span className="text-xs text-slate-400">×{it.qty}</span>}
    </button>
  );
}

export function Inventory({ c }: { c: Character }) {
  const [cat, setCat] = useState<Category | "all">("all");
  const [sort, setSort] = useState<"type" | "rarity" | "name" | "value">("rarity");
  const [sel, setSel] = useState<string>("");
  const order = ["Common", "Uncommon", "Rare", "Epic", "Legendary", "Mythic"];
  const list = c.inventory.filter((i) => cat === "all" || ITEMS[i.id].cat === cat).sort((a, b) => {
    const x = ITEMS[a.id], y = ITEMS[b.id];
    return sort === "rarity" ? order.indexOf(y.rarity) - order.indexOf(x.rarity) : sort === "name" ? x.name.localeCompare(y.name) : sort === "value" ? y.price - x.price : x.cat.localeCompare(y.cat) || x.name.localeCompare(y.name);
  });
  const it = getItem(c, sel), d = it && ITEMS[it.id];
  const cur = d?.weapon ? getItem(c, c.weaponEquip[d.weapon]) : d?.slot ? getItem(c, c.equip[d.slot]) : undefined;
  const stats = derived(c);
  return (
    <div>
      <H>Inventory & equipment — 🪙 {c.gold}</H>
      <div className="mb-2 flex flex-wrap items-center gap-1">
        {(["all", "weapon", "armor", "accessory", "relic", "consumable", "material", "quest", "treasure"] as const).map((k) => <Btn key={k} tone={cat === k ? "gold" : "ghost"} className="capitalize" onClick={() => setCat(k)}>{k}</Btn>)}
        <select value={sort} onChange={(e) => setSort(e.target.value as typeof sort)} className="ml-auto rounded border border-white/20 bg-slate-950 p-1 text-sm">
          <option value="rarity">Sort: rarity</option><option value="type">Sort: type</option><option value="name">Sort: name</option><option value="value">Sort: value</option>
        </select>
      </div>
      <div className="grid gap-3 lg:grid-cols-[1fr_1fr_0.8fr]">
        <div className="max-h-[55vh] space-y-1 overflow-y-auto pr-1">{list.map((i) => <ItemRow key={i.uid} c={c} it={i} sel={sel === i.uid} onClick={() => setSel(i.uid)} />)}</div>
        <Card>
          {it && d ? (
            <>
              <div className="text-3xl">{d.icon}</div>
              <div className="font-display text-lg font-bold" style={{ color: RARITY_COLOR[d.rarity] }}>{d.name}{it.up ? ` +${it.up}` : ""}</div>
              <div className="text-xs text-slate-400">{d.rarity} {d.cat}{d.weapon ? ` · ${d.weapon} · durability ${Math.ceil(it.dur)}%` : ""} · value {d.price}</div>
              <p className="my-2 text-sm">{d.desc}</p>
              <div className="text-sm text-emerald-300">{statText(d, it.up)}</div>
              {it.ench && <div className="text-sm" style={{ color: ELEMENT_INFO[it.ench].css }}>Enchanted: {it.ench} (+8% damage)</div>}
              {cur && cur.uid !== it.uid && <div className="mt-2 rounded border border-white/10 p-2 text-xs"><b>Currently equipped: {ITEMS[cur.id].name}{cur.up ? ` +${cur.up}` : ""}</b><div className="text-slate-400">{statText(ITEMS[cur.id], cur.up)}</div></div>}
              <div className="mt-3 flex gap-2">
                {(d.slot || d.weapon) && !isEquipped(c, it.uid) && <Btn onClick={() => { equipItem(c, it.uid); if (d.weapon) session.game!.player.setWeapon(d.weapon); commit(); }}>Equip</Btn>}
                {d.slot && !d.weapon && isEquipped(c, it.uid) && <Btn tone="ghost" onClick={() => { for (const [k, v] of Object.entries(c.equip)) if (v === it.uid) delete c.equip[k as keyof typeof c.equip]; commit(); }}>Unequip</Btn>}
                {d.use && <Btn onClick={() => { session.game!.useItem(it.uid); commit(); }}>Use</Btn>}
              </div>
            </>
          ) : <p className="text-slate-500">Select an item to inspect and compare.</p>}
        </Card>
        <Card>
          <b>Equipped</b>
          {(["helmet", "armor", "gloves", "boots", "accessory", "accessory2", "relic"] as const).map((s) => {
            const e = getItem(c, c.equip[s]);
            return <button key={s} onClick={() => e && setSel(e.uid)} className="mt-1 block w-full rounded border border-white/10 px-2 py-1 text-left text-xs"><span className="capitalize text-slate-500">{s.replace("2", " II")}</span><div style={{ color: e ? RARITY_COLOR[ITEMS[e.id].rarity] : "#555" }}>{e ? `${ITEMS[e.id].icon} ${ITEMS[e.id].name}${e.up ? ` +${e.up}` : ""}` : "empty"}</div></button>;
          })}
          <div className="mt-2 text-xs text-slate-300">HP {stats.maxHp} · Defence {Math.round(stats.defense)} · Crit {Math.round(stats.crit * 100)}%</div>
        </Card>
      </div>
    </div>
  );
}

export function Crafting({ c, start }: { c: Character; start: string }) {
  const [tab, setTab] = useState<"craft" | "cook" | "forge" | "upgrade" | "enchant">(start === "forge" || start === "cook" ? start : "craft");
  const forge = nearVillage() || session.game!.player.pos.distanceTo(POIS.find((p) => p.id === "dragonforge") as unknown as import("three").Vector3) < 30;
  const fire = nearVillage();
  const locked = (tab === "forge" || tab === "upgrade" || tab === "enchant") && !forge ? "A forge is required — visit a village smith or the Ancient Dragonforge." : tab === "cook" && !fire ? "You need a village hearth to cook." : "";
  const gear = c.inventory.filter((i) => ITEMS[i.id].slot);
  const need = (needs: Record<string, number>) => Object.entries(needs).map(([m, n]) => <span key={m} className={countItem(c, m) >= n ? "text-emerald-300" : "text-red-300"}>{ITEMS[m].icon} {ITEMS[m].name} {countItem(c, m)}/{n}  </span>);
  return (
    <div>
      <H>Crafting & forge — 🪙 {c.gold}</H>
      <div className="mb-3 flex flex-wrap gap-1">
        {(["craft", "cook", "forge", "upgrade", "enchant"] as const).map((t) => <Btn key={t} tone={tab === t ? "gold" : "ghost"} className="capitalize" onClick={() => setTab(t)}>{t}</Btn>)}
        <Btn className="ml-auto" disabled={!forge || repairCost(c) === 0 || c.gold < repairCost(c)} onClick={() => { repairAll(c); toast("All weapons repaired."); audio.sfx("block"); commit(); }}>Repair all ({repairCost(c)}g)</Btn>
      </div>
      {locked && <p className="mb-2 text-sm text-red-300">{locked}</p>}
      {(tab === "craft" || tab === "cook" || tab === "forge") && (
        <div className="grid gap-2 md:grid-cols-2">
          {RECIPES.filter((r) => r.station === tab).map((r) => {
            const d = ITEMS[r.out];
            const known = !r.req || countItem(c, r.req) > 0;
            return (
              <Card key={r.id} className="flex items-center gap-2">
                <span className="text-2xl">{d.icon}</span>
                <div className="flex-1"><b style={{ color: RARITY_COLOR[d.rarity] }}>{known ? d.name : "??? (boss trophy required)"}</b><div className="text-[11px]">{need(r.needs)}{r.gold ? <span className={c.gold >= r.gold ? "text-amber-300" : "text-red-300"}>🪙{r.gold}</span> : null}</div><div className="text-[11px] text-slate-500">{statText(d) || d.desc}</div></div>
                <Btn disabled={!!locked || !canCraft(c, r.id)} onClick={() => { craft(c, r.id); audio.sfx(tab === "forge" ? "block" : "pickup"); toast(`Crafted ${d.name}`); commit(); }}>{tab === "cook" ? "Cook" : "Make"}</Btn>
              </Card>
            );
          })}
        </div>
      )}
      {tab === "upgrade" && (
        <div className="grid gap-2 md:grid-cols-2">
          {gear.map((i) => {
            const cost = upgradeCost(i);
            return (
              <Card key={i.uid} className="flex items-center gap-2">
                <div className="flex-1"><b style={{ color: RARITY_COLOR[ITEMS[i.id].rarity] }}>{ITEMS[i.id].icon} {ITEMS[i.id].name} +{i.up}</b>{isEquipped(c, i.uid) && <span className="ml-1 text-[10px] text-emerald-300">equipped</span>}{i.up < 10 && <div className="text-[11px]">{need(cost.needs)}🪙{cost.gold}</div>}</div>
                <Btn disabled={!!locked || i.up >= 10 || c.gold < cost.gold || !Object.entries(cost.needs).every(([m, n]) => countItem(c, m) >= n)} onClick={() => { upgradeItem(c, i.uid); audio.sfx("block"); commit(); }}>{i.up >= 10 ? "Max" : "+1"}</Btn>
              </Card>
            );
          })}
        </div>
      )}
      {tab === "enchant" && (
        <div className="space-y-2">
          <p className="text-xs text-slate-400">100 gold plus materials. Weapon enchantments add that element to every attack; armour enchantments raise its damage.</p>
          {gear.filter((i) => isEquipped(c, i.uid)).map((i) => (
            <Card key={i.uid}>
              <b>{ITEMS[i.id].icon} {ITEMS[i.id].name}</b> {i.ench && <span style={{ color: ELEMENT_INFO[i.ench].css }}>({i.ench})</span>}
              <div className="mt-1 flex flex-wrap gap-1">
                {ELEMENTS.map((e: Element) => <Btn key={e} tone="ghost" className="text-xs" title={Object.entries(ENCHANT_COST[e]).map(([m, n]) => `${n}× ${ITEMS[m].name}`).join(", ")}
                  disabled={!!locked || c.gold < 100 || i.ench === e || !Object.entries(ENCHANT_COST[e]).every(([m, n]) => countItem(c, m) >= n)}
                  onClick={() => { enchantItem(c, i.uid, e); const p = session.game!.player; p.setWeapon(p.weapon, true); audio.element(e); commit(); }}>
                  {ELEMENT_INFO[e].icon} {Object.entries(ENCHANT_COST[e]).map(([m, n]) => `${n}${ITEMS[m].icon}`)}</Btn>)}
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

export function Shop({ c, kind }: { c: Character; kind: string }) {
  return (
    <div>
      <H>Merchant — 🪙 {c.gold}</H>
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="space-y-1">
          <b>Buy</b>
          {(SHOP_STOCK[kind] || SHOP_STOCK.general).map((id) => {
            const d = ITEMS[id];
            return (
              <div key={id} className="flex items-center gap-2 rounded border border-white/10 px-2 py-1 text-sm">
                <span>{d.icon}</span><div className="flex-1"><span style={{ color: RARITY_COLOR[d.rarity] }}>{d.name}</span><div className="text-[11px] text-slate-500">{statText(d) || d.desc} {countItem(c, id) ? `· owned ${countItem(c, id)}` : ""}</div></div>
                <Btn disabled={c.gold < d.price} onClick={() => { c.gold -= d.price; addItem(c, id, 1); audio.sfx("pickup"); commit(); }}>{d.price}g</Btn>
              </div>
            );
          })}
        </div>
        <div className="space-y-1">
          <b>Sell</b>
          {c.inventory.filter((i) => !isEquipped(c, i.uid) && ITEMS[i.id].cat !== "quest" && ITEMS[i.id].rarity !== "Mythic" && sellPrice(i.id) > 0).map((i) => (
            <div key={i.uid} className="flex items-center gap-2 rounded border border-white/10 px-2 py-1 text-sm">
              <span>{ITEMS[i.id].icon}</span><span className="flex-1">{ITEMS[i.id].name}{i.qty > 1 ? ` ×${i.qty}` : ""}</span>
              <Btn tone="ghost" onClick={() => { c.gold += sellPrice(i.id); i.qty--; if (i.qty <= 0) c.inventory.splice(c.inventory.indexOf(i), 1); audio.sfx("pickup"); commit(); }}>+{sellPrice(i.id)}g</Btn>
              {i.qty > 1 && <Btn tone="ghost" onClick={() => { c.gold += sellPrice(i.id) * i.qty; c.inventory.splice(c.inventory.indexOf(i), 1); audio.sfx("pickup"); commit(); }}>All</Btn>}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function Inn({ c, open }: { c: Character; open: (p: "loadout" | "crafting", arg?: string) => void }) {
  const move = (from: ItemInst[], to: ItemInst[], i: ItemInst) => {
    from.splice(from.indexOf(i), 1);
    const same = stackable(i.id) && to.find((x) => x.id === i.id);
    if (same) same.qty += i.qty; else to.push(i);
    audio.sfx("pickup"); commit();
  };
  return (
    <div>
      <H>Inn — storage</H>
      <div className="mb-3 flex gap-2"><Btn onClick={() => open("loadout")}>Manage loadouts</Btn><Btn onClick={() => open("crafting", "cook")}>Cook at the hearth</Btn></div>
      <div className="grid gap-3 md:grid-cols-2">
        <Card><b>Carried</b><div className="mt-1 max-h-[50vh] space-y-1 overflow-y-auto">{c.inventory.filter((i) => !isEquipped(c, i.uid) && ITEMS[i.id].cat !== "quest").map((i) => <ItemRow key={i.uid} c={c} it={i} onClick={() => move(c.inventory, c.storage, i)} />)}</div></Card>
        <Card><b>Stored (safe from loss)</b><div className="mt-1 max-h-[50vh] space-y-1 overflow-y-auto">{c.storage.map((i) => <ItemRow key={i.uid} c={c} it={i} onClick={() => move(c.storage, c.inventory, i)} />)}{!c.storage.length && <p className="text-sm text-slate-500">Click carried items to store them.</p>}</div></Card>
      </div>
    </div>
  );
}
