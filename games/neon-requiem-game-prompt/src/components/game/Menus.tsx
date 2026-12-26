"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { motion } from "framer-motion";
import * as P from "@/game/core/progression";
import { listSaves, SLOTS, type SlotInfo } from "@/game/core/save";
import { CURRENCY_LABEL, ITEMS, MAX_ARMOR_LEVEL, MAX_WEAPON_LEVEL, RARITY_COLOR, RECIPES, SHOPS, WEAPONS, WEAPON_ORDER, armorUpgradeCost, weaponUpgradeCost, type Cost } from "@/game/data/items";
import { ABILITIES, SKILLS, TREES } from "@/game/data/skills";
import { ENDINGS, LOGS, QUESTS, SPEAKERS } from "@/game/data/story";
import { DISTRICTS, INTERACTS, NPCS, TRAM_STOPS, WORLD_HALF } from "@/game/data/world";
import { ENEMIES } from "@/game/engine/actors";
import { BOSSES } from "@/game/engine/bosses";
import type { Game, Panel } from "@/game/engine/game";
import type { SaveData, Settings } from "@/game/types";
import { AppearanceEditor, SaveSlotList, SettingsForm } from "./shared";

const TABS: [Panel, string][] = [["pause", "Resume"], ["inventory", "Inventory"], ["character", "Status"], ["workshop", "Equipment"], ["skills", "Skills"], ["journal", "Journal"], ["map", "Map"], ["codex", "Codex"], ["appearance", "Style"], ["saves", "Save / Load"], ["settings", "Settings"]];

const rarity = (id: string) => <span style={{ color: RARITY_COLOR[ITEMS[id].rarity] }}>{ITEMS[id].name}</span>;

function costText(c: Cost) {
  const parts: string[] = [];
  if (c.credits) parts.push(`${c.credits} cr`);
  if (c.shards) parts.push(`${c.shards} shards`);
  if (c.scrip) parts.push(`${c.scrip} scrip`);
  for (const [id, n] of Object.entries(c.items ?? {})) if (n > 0) parts.push(`${n} ${ITEMS[id].name}`);
  return parts.join(" · ");
}

function bonusText(id: string, level = 0) {
  return Object.entries(ITEMS[id].bonus ?? {}).map(([k, v]) => `+${Math.round(v! * (1 + 0.25 * level))} ${k}`).join(", ");
}

interface Props {
  game: Game;
  settings: Settings;
  onSettings: (s: Settings) => void;
  onQuit: () => void;
  onLoad: (d: SaveData) => void;
}

export default function Menus(props: Props) {
  const { game } = props;
  useSyncExternalStore(game.subscribe, () => game.version, () => 0);
  const panel = game.panel;
  if (!panel) return null;
  const s = game.data;
  const done = () => game.refresh();
  const act = (ok: boolean, sound = "ui_buy") => {
    game.audio.sfx(ok ? sound : "ui_error");
    done();
  };

  if (panel === "dead")
    return (
      <div className="absolute inset-0 grid place-items-center bg-[#1a0410]/85">
        <motion.div initial={{ opacity: 0, scale: 1.3 }} animate={{ opacity: 1, scale: 1 }} className="text-center">
          <h2 className="text-6xl font-black italic tracking-widest text-rose-500">FLATLINE</h2>
          <p className="my-3 text-sm opacity-75">LYRA: &quot;Rebooting you from the last terminal. Don&apos;t make a habit of this.&quot;</p>
          <button className="nr-btn active mr-2" onClick={() => game.respawn()}>Reboot at terminal</button>
          <button className="nr-btn" onClick={props.onQuit}>Main menu</button>
        </motion.div>
      </div>
    );

  if (panel === "ending") {
    const e = ENDINGS[Number(s.ending) || 1];
    return (
      <div className="nr-scroll absolute inset-0 bg-[#050310]/95 p-6 text-center">
        <motion.div initial={{ opacity: 0, y: 60 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 2 }} className="mx-auto max-w-xl py-10">
          <p className="text-xs tracking-[0.5em] opacity-60">ENDING</p>
          <h2 className="nr-title mb-6 text-6xl">{e.title}</h2>
          {e.text.map((t, i) => <motion.p key={i} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1.2 + i * 1.4, duration: 1 }} className="mb-3">{t}</motion.p>)}
          <p className="mt-4 text-sm opacity-80">{s.flags.core_choice === 1 ? "Mara read the data core aloud on every screen in the city." : "Orchid still owns a copy of the truth, and prices it by the hour."} {s.flags.ren_choice === 1 ? "Ren sits with the sleepers, waiting for one face in particular." : "Ren's blade stands in the research zone. Nobody moves it."}</p>
          <p className="mt-6 text-sm opacity-60">{s.name} · Level {s.level} · {Math.floor(s.playtime / 60)} minutes · {s.logs.length}/{LOGS.length} logs</p>
          <h3 className="mt-8 text-sm font-bold tracking-widest">NEON REQUIEM</h3>
          <p className="text-xs opacity-60">All characters, art, sound and music are original and generated in code. Thank you for playing.</p>
          <button className="nr-btn active mr-2 mt-6" onClick={() => game.setPanel(null)}>Keep exploring</button>
          <button className="nr-btn mt-6" onClick={props.onQuit}>Main menu</button>
        </motion.div>
      </div>
    );
  }

  const title = panel === "shop" ? SHOPS[game.shop].name : panel === "travel" ? "Transit Terminal" : TABS.find((t) => t[0] === panel)?.[1] ?? "Menu";

  return (
    <div className="absolute inset-0 flex items-center justify-center bg-black/60 p-2 sm:p-6">
      <motion.div key={panel} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.16 }} className="nr-panel flex h-full max-h-[46rem] w-full max-w-5xl flex-col p-3 sm:p-5">
        <nav className="flex flex-wrap gap-1">
          {TABS.map(([id, label]) => (
            <button key={id} className={`nr-btn ${panel === id ? "active" : ""}`} onClick={() => game.setPanel(id === "pause" ? null : id)}>{label}</button>
          ))}
        </nav>
        <div className="my-3 flex flex-wrap items-baseline justify-between gap-2 border-b border-cyan-300/20 pb-2">
          <h2 className="text-2xl font-black italic tracking-widest">{panel === "pause" ? "PAUSED" : title.toUpperCase()}</h2>
          <div className="text-xs">
            <span className="text-amber-300">{s.currency.credits} credits</span> · <span className="text-fuchsia-300">{s.currency.shards} shards</span> · <span className="text-emerald-300">{s.currency.scrip} scrip</span>
          </div>
        </div>
        <div className="nr-scroll min-h-0 flex-1 pr-1">
          {panel === "pause" && <PauseScreen {...props} />}
          {panel === "inventory" && <Inventory game={game} act={act} />}
          {panel === "character" && <Character game={game} act={act} />}
          {panel === "workshop" && <Workshop game={game} act={act} />}
          {panel === "skills" && <Skills game={game} act={act} />}
          {panel === "journal" && <Journal game={game} done={done} />}
          {panel === "map" && <WorldMap game={game} />}
          {panel === "travel" && <><p className="mb-2 text-sm opacity-75">Game saved. Choose a terminal to travel to.</p><WorldMap game={game} /></>}
          {panel === "codex" && <Codex game={game} />}
          {panel === "shop" && <Shop game={game} act={act} />}
          {panel === "appearance" && (
            <div className="max-w-md">
              <p className="mb-3 text-sm opacity-75">Changes appear on your Warden immediately. Unlock more looks from merchants and caches.</p>
              <AppearanceEditor value={s.appearance} unlocked={s.inventory} onChange={(a) => {
                s.appearance = a;
                game.appearanceChanged();
              }} />
            </div>
          )}
          {panel === "saves" && <Saves {...props} />}
          {panel === "settings" && <div className="max-w-xl"><SettingsForm settings={props.settings} onChange={props.onSettings} /></div>}
        </div>
      </motion.div>
    </div>
  );
}

type Act = (ok: boolean, sound?: string) => void;

function PauseScreen({ game, onQuit }: Props) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <div className="flex flex-col items-start gap-2">
        <button className="nr-btn nr-menu-btn active" onClick={() => game.setPanel(null)}>Resume</button>
        <button className="nr-btn nr-menu-btn" onClick={() => game.save("slot1").then((ok) => ok && game.toast("Saved to slot 1"))}>Quick save (slot 1)</button>
        <button className="nr-btn nr-menu-btn" onClick={() => {
          game.setPanel(null);
          game.respawn();
        }}>Unstuck (return to terminal)</button>
        <button className="nr-btn nr-menu-btn" onClick={() => game.save("auto").then(onQuit)}>Save &amp; quit to title</button>
      </div>
      <div className="nr-card text-xs leading-6">
        <b className="tracking-widest">FIELD MANUAL</b><br />
        Left click: light attack / fire · Right click: heavy / aim · Hold right: launcher or charged strike<br />
        Space jump · Shift sprint / wall run · Ctrl or C dodge, or slide while sprinting<br />
        F parry — or execute a staggered enemy · T lock on · G grapple (hold to swing)<br />
        Q cast ability, hold Q for the wheel · R weapon skill · 1–6 weapons<br />
        E interact · X motorcycle · H heal · J energy · Tab menu · M map · Esc pause<br />
        Dodge at the last instant for a PERFECT counter window.
      </div>
    </div>
  );
}

function Inventory({ game, act }: { game: Game; act: Act }) {
  const s = game.data;
  const groups: [string, string[]][] = [["Consumables", ["consumable"]], ["Materials & Crystals", ["material", "component", "crystal"]], ["Armor & Implants", ["armor", "implant", "mod"]], ["Quest Items", ["quest"]], ["Cosmetics", ["cosmetic"]]];
  return (
    <div className="space-y-3">
      <div>
        <h3 className="mb-1 text-xs font-bold tracking-widest text-cyan-200">WEAPONS</h3>
        <div className="grid gap-2 sm:grid-cols-3">
          {WEAPON_ORDER.filter((w) => s.weapons.includes(w)).map((w) => (
            <div key={w} className="nr-card text-sm">
              <b style={{ color: RARITY_COLOR[WEAPONS[w].rarity] }}>{WEAPONS[w].name}</b> +{s.weaponLevels[w] ?? 0}
              <p className="text-xs opacity-70">{WEAPONS[w].desc}</p>
              <p className="text-xs">Damage {Math.round(P.weaponDamage(s, w))} · {WEAPONS[w].speedLabel}</p>
              <button className="nr-btn mt-1" disabled={s.equippedWeapon === w} onClick={() => { game.combat.switchWeapon(w); act(true, "ui"); }}>{s.equippedWeapon === w ? "Equipped" : "Equip"}</button>
            </div>
          ))}
        </div>
      </div>
      {groups.map(([label, kinds]) => {
        const ids = Object.keys(s.inventory).filter((id) => kinds.includes(ITEMS[id].kind));
        if (!ids.length) return null;
        return (
          <div key={label}>
            <h3 className="mb-1 text-xs font-bold tracking-widest text-cyan-200">{label.toUpperCase()}</h3>
            <div className="grid gap-2 sm:grid-cols-3">
              {ids.map((id) => (
                <div key={id} className="nr-card text-sm">
                  <div>{rarity(id)} <span className="opacity-60">×{s.inventory[id]}</span></div>
                  <div className="text-[10px] uppercase opacity-50">{ITEMS[id].rarity} {ITEMS[id].kind}</div>
                  <p className="text-xs opacity-75">{ITEMS[id].desc}</p>
                  {ITEMS[id].bonus && <p className="text-xs text-emerald-300">{bonusText(id, s.armorLevels[id])}</p>}
                  <div className="mt-1 flex flex-wrap gap-1">
                    {ITEMS[id].kind === "consumable" && <button className="nr-btn" onClick={() => act(game.combat.useConsumable(id), "heal")}>Use</button>}
                    {ITEMS[id].kind === "armor" && (
                      <button className="nr-btn" disabled={s.equippedArmor === id} onClick={() => {
                        s.equippedArmor = id;
                        game.player.rebuild();
                        act(true, "ui");
                      }}>{s.equippedArmor === id ? "Worn" : "Wear"}</button>
                    )}
                    {ITEMS[id].kind === "implant" && <button className="nr-btn" disabled={s.implants.length >= 3} onClick={() => act(P.installImplant(s, id))}>Install</button>}
                    {ITEMS[id].kind === "mod" && (
                      <button className="nr-btn" disabled={s.weaponMods[s.equippedWeapon] === id} onClick={() => {
                        s.weaponMods[s.equippedWeapon] = id;
                        act(true);
                      }}>{s.weaponMods[s.equippedWeapon] === id ? "Fitted" : `Fit to ${WEAPONS[s.equippedWeapon].name}`}</button>
                    )}
                    {P.sellPrice(id) > 0 && ITEMS[id].kind !== "quest" && ITEMS[id].kind !== "cosmetic" && s.equippedArmor !== id && (
                      <button className="nr-btn" onClick={() => act(P.sell(s, id))}>Sell {P.sellPrice(id)}</button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function Character({ game, act }: { game: Game; act: Act }) {
  const s = game.data;
  const st = P.computeStats(s);
  const shown: Record<string, string> = {
    health: `${Math.round(st.maxHealth)}`, energy: `${Math.round(st.maxEnergy)}`, stamina: `${Math.round(st.maxStamina)}`, attack: `${Math.round(st.attack)}`, defense: `${Math.round(st.defense)}`,
    critChance: `${st.critChance.toFixed(1)}%`, critDamage: `${Math.round(st.critDamage)}%`, speed: `${st.speed.toFixed(1)}%`, power: `${Math.round(st.power)}%`, recovery: `${Math.round(st.recovery)}/s`,
  };
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <div>
        <p className="mb-2 text-sm">{s.name} · Level <b>{s.level}</b> · XP {s.xp}/{P.xpForLevel(s.level)} · <b className="text-amber-300">{s.attrPoints} attribute points</b></p>
        {P.ATTR_INFO.map((a) => (
          <div key={a.key} className="flex items-center justify-between border-b border-white/5 py-1 text-sm">
            <span className="w-36">{a.label}</span>
            <span className="w-20 text-right font-bold text-cyan-200">{shown[a.key]}</span>
            <span className="w-20 text-right text-[11px] opacity-50">{a.per}</span>
            <button aria-label={`Increase ${a.label}`} className="nr-btn" disabled={s.attrPoints <= 0} onClick={() => act(P.spendAttribute(s, a.key))}>+</button>
          </div>
        ))}
      </div>
      <div className="space-y-2 text-sm">
        <div className="nr-card">
          <b>Relationships</b>
          {(["lyra", "mara", "orchid", "ren"] as const).map((k) => (
            <div key={k} className="flex justify-between"><span style={{ color: SPEAKERS[k].color }}>{SPEAKERS[k].name}</span><span>{s.relations[k] > 2 ? "Bonded" : s.relations[k] > 0 ? "Warm" : s.relations[k] < 0 ? "Cold" : "Neutral"} ({s.relations[k]})</span></div>
          ))}
        </div>
        <div className="nr-card">
          <b>Implants ({s.implants.length}/3)</b>
          {s.implants.map((id) => (
            <div key={id} className="flex items-center justify-between">
              <span>{rarity(id)} <span className="text-xs text-emerald-300">{bonusText(id, s.armorLevels[id])}</span></span>
              <button className="nr-btn" onClick={() => act(P.installImplant(s, id), "ui")}>Remove</button>
            </div>
          ))}
          {!s.implants.length && <p className="text-xs opacity-60">None installed. Craft or buy implants, then install them from Inventory.</p>}
        </div>
      </div>
    </div>
  );
}

function Workshop({ game, act }: { game: Game; act: Act }) {
  const s = game.data;
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <div className="space-y-2">
        <h3 className="text-xs font-bold tracking-widest text-cyan-200">WEAPON UPGRADES</h3>
        {WEAPON_ORDER.filter((w) => s.weapons.includes(w)).map((w) => {
          const lvl = s.weaponLevels[w] ?? 0;
          const cost = weaponUpgradeCost(lvl);
          return (
            <div key={w} className="nr-card text-sm">
              <div className="flex justify-between gap-2">
                <b style={{ color: RARITY_COLOR[WEAPONS[w].rarity] }}>{WEAPONS[w].name} +{lvl}</b>
                <button className="nr-btn" disabled={lvl >= MAX_WEAPON_LEVEL || !P.canAfford(s, cost)} onClick={() => act(P.upgradeWeapon(s, w))}>{lvl >= MAX_WEAPON_LEVEL ? "Max" : "Upgrade"}</button>
              </div>
              <p className="text-xs opacity-70">Skill: {WEAPONS[w].skillName} — {WEAPONS[w].skillDesc}</p>
              {lvl < MAX_WEAPON_LEVEL && <p className="text-xs">{costText(cost)}</p>}
              {s.weaponMods[w] && <p className="text-xs text-fuchsia-300">Mod: {ITEMS[s.weaponMods[w]!].name}</p>}
            </div>
          );
        })}
        <h3 className="pt-2 text-xs font-bold tracking-widest text-cyan-200">ARMOR & IMPLANT UPGRADES</h3>
        {[...s.armor, ...s.implants].map((id) => {
          const lvl = s.armorLevels[id] ?? 0;
          const cost = armorUpgradeCost(lvl);
          return (
            <div key={id} className="nr-card text-sm">
              <div className="flex justify-between gap-2">
                <span>{rarity(id)} +{lvl}{s.equippedArmor === id ? " (worn)" : ""}</span>
                <button className="nr-btn" disabled={lvl >= MAX_ARMOR_LEVEL || !P.canAfford(s, cost)} onClick={() => act(P.upgradeArmor(s, id))}>{lvl >= MAX_ARMOR_LEVEL ? "Max" : "Upgrade"}</button>
              </div>
              <p className="text-xs text-emerald-300">{bonusText(id, lvl)}</p>
              {lvl < MAX_ARMOR_LEVEL && <p className="text-xs">{costText(cost)}</p>}
            </div>
          );
        })}
      </div>
      <div className="space-y-2">
        <h3 className="text-xs font-bold tracking-widest text-cyan-200">CRAFTING</h3>
        {RECIPES.map((r) => (
          <div key={r.id} className="nr-card text-sm">
            <div className="flex justify-between gap-2">
              <span>{rarity(r.out)} <span className="text-xs opacity-60">(have {s.inventory[r.out] ?? 0})</span></span>
              <button className="nr-btn" disabled={!P.canAfford(s, r.cost)} onClick={() => act(P.craft(s, r.id))}>Craft</button>
            </div>
            <p className="text-xs opacity-70">{ITEMS[r.out].desc}</p>
            <p className="text-xs">{costText(r.cost)}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

function Skills({ game, act }: { game: Game; act: Act }) {
  const s = game.data;
  return (
    <div>
      <p className="mb-2 text-sm"><b className="text-amber-300">{s.skillPoints} skill points</b></p>
      <div className="grid gap-2 md:grid-cols-5">
        {TREES.map((t) => (
          <div key={t.id}>
            <h3 className="mb-1 text-xs font-black uppercase" style={{ color: t.color }}>{t.name}</h3>
            {SKILLS.filter((n) => n.tree === t.id).map((n) => {
              const st = P.skillState(s, n.id);
              return (
                <button key={n.id} disabled={st !== "available"} onClick={() => act(P.learnSkill(s, n.id), "levelup")} className="mb-1 block w-full border p-2 text-left text-xs enabled:cursor-pointer enabled:hover:bg-white/10" style={{ borderColor: st === "locked" ? "#ffffff22" : t.color, background: st === "owned" ? `${t.color}33` : undefined, opacity: st === "locked" ? 0.55 : 1 }}>
                  <b>{n.name}</b> <span className="opacity-60">{st === "owned" ? "✓" : `${n.cost} SP${n.minLevel ? ` · Lv ${n.minLevel}` : ""}`}</span>
                  <div className="opacity-75">{n.desc}</div>
                </button>
              );
            })}
          </div>
        ))}
      </div>
      <h3 className="mb-1 mt-4 text-xs font-bold tracking-widest text-cyan-200">REQUIEM ABILITIES — select, add to wheel ({s.wheel.length}/8) and rank up</h3>
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {ABILITIES.map((a) => {
          const open = P.abilityUnlocked(s, a.id);
          const rank = P.abilityRank(s, a.id);
          const inWheel = s.wheel.includes(a.id);
          return (
            <div key={a.id} className="nr-card text-xs" style={{ opacity: open ? 1 : 0.5 }}>
              <b style={{ color: a.color }}>{a.icon} {a.name}</b> <span className="opacity-60">{a.school} · {a.cost} EN · {a.cooldown}s</span>
              <p className="opacity-75">{a.desc}</p>
              {open ? (
                <div className="mt-1 flex flex-wrap gap-1">
                  <button className={`nr-btn ${inWheel ? "active" : ""}`} onClick={() => act(P.toggleWheel(s, a.id), "ui")}>{inWheel ? "In wheel" : "Add"}</button>
                  <button className="nr-btn" disabled={!inWheel || s.equippedAbility === a.id} onClick={() => { s.equippedAbility = a.id; act(true, "ui"); }}>{s.equippedAbility === a.id ? "Selected" : "Select"}</button>
                  <button className="nr-btn" disabled={rank >= 3 || s.skillPoints < 1} onClick={() => act(P.upgradeAbility(s, a.id))}>Rank {rank}/3</button>
                </div>
              ) : (
                <p className="text-amber-200">Locked — {a.unlock.text}</p>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function Journal({ game, done }: { game: Game; done: () => void }) {
  const s = game.data;
  const active = QUESTS.filter((q) => s.quests[q.id] && !s.quests[q.id].done);
  const complete = QUESTS.filter((q) => s.quests[q.id]?.done);
  const givers = QUESTS.filter((q) => q.giver && P.questAvailable(s, q));
  return (
    <div className="space-y-2">
      {active.map((q) => {
        const p = s.quests[q.id];
        return (
          <div key={q.id} className="nr-card text-sm">
            <div className="flex flex-wrap justify-between gap-2">
              <span><b>{q.title}</b> <span className="text-[10px] uppercase text-fuchsia-300">{q.kind}</span></span>
              <button className={`nr-btn ${s.trackedQuest === q.id ? "active" : ""}`} onClick={() => { s.trackedQuest = q.id; done(); }}>{s.trackedQuest === q.id ? "Tracked" : "Track"}</button>
            </div>
            <p className="text-xs opacity-75">{q.desc}</p>
            {q.stages.map((st, i) => i <= p.stage && <div key={i} className={`text-xs ${i < p.stage ? "line-through opacity-50" : "text-cyan-200"}`}>{i < p.stage ? "✓" : "▸"} {st.text}</div>)}
            <p className="text-xs text-amber-200">Reward: {q.reward.xp} XP {costText({ credits: q.reward.credits, shards: q.reward.shards, scrip: q.reward.scrip, items: q.reward.items })}{q.reward.weapon ? ` · ${WEAPONS[q.reward.weapon].name}` : ""}</p>
          </div>
        );
      })}
      {!active.length && <p className="text-sm opacity-60">No active quests.</p>}
      {givers.length > 0 && <p className="text-xs opacity-75">Available work: {givers.map((q) => `${q.title} (${NPCS.find((n) => n.id === q.giver)?.name})`).join(", ")}</p>}
      {complete.length > 0 && <p className="text-xs opacity-60">Completed: {complete.map((q) => q.title).join(" · ")}</p>}
    </div>
  );
}

function WorldMap({ game }: { game: Game }) {
  const s = game.data;
  const p = game.player.pos;
  const obj = game.objective();
  const terminals = INTERACTS.filter((i) => i.kind === "terminal");
  const secrets = INTERACTS.filter((i) => i.kind === "chest" || i.kind === "log");
  return (
    <div className="grid gap-3 md:grid-cols-[1fr_13rem]">
      <svg viewBox={`${-WORLD_HALF} ${-WORLD_HALF} ${WORLD_HALF * 2} ${WORLD_HALF * 2}`} className="max-h-[60vh] w-full bg-[#0a0720]" role="img" aria-label="World map of Elysium-09">
        {DISTRICTS.map((d) => (
          <g key={d.id}>
            <circle cx={d.x} cy={d.z} r={d.r} fill={d.color} opacity={s.discovered.includes(d.id) ? 0.17 : 0.06} stroke={d.color} strokeWidth={2} />
            <text x={d.x} y={d.z - d.r * 0.55} textAnchor="middle" fill={d.color} fontSize={19} fontWeight={700}>{s.discovered.includes(d.id) ? d.name : "???"}</text>
          </g>
        ))}
        <path d={`${TRAM_STOPS.map((t, i) => `${i ? "L" : "M"}${t.pos[0]} ${t.pos[2]}`).join(" ")} Z`} fill="none" stroke="#4ff2ff" strokeDasharray="6 6" opacity={0.5} />
        <path d="M150 -460 V-190 H400" fill="none" stroke="#d6b3ff" strokeWidth={5} />
        {secrets.filter((i) => !s.opened.includes(i.id) && s.discovered.some((d) => Math.hypot(i.pos[0] - DISTRICTS.find((x) => x.id === d)!.x, i.pos[2] - DISTRICTS.find((x) => x.id === d)!.z) < 90)).map((i) => <circle key={i.id} cx={i.pos[0]} cy={i.pos[2]} r={3} fill={i.kind === "chest" ? "#ffd166" : "#5cf2a2"} />)}
        {NPCS.map((n) => <circle key={n.id} cx={n.pos[0]} cy={n.pos[2]} r={5} fill={n.shop || n.workshop ? "#ffb347" : "#ffffff"}><title>{n.name}</title></circle>)}
        {terminals.map((t) => {
          const open = s.terminals.includes(t.id);
          return (
            <g key={t.id} onClick={() => open && game.fastTravel(t.id)} style={{ cursor: open ? "pointer" : "default" }}>
              <rect x={t.pos[0] - 9} y={t.pos[2] - 9} width={18} height={18} transform={`rotate(45 ${t.pos[0]} ${t.pos[2]})`} fill={open ? "#4ff2ff" : "#555a70"} />
              <title>{t.label}{open ? " — travel" : " — locked"}</title>
            </g>
          );
        })}
        {obj && <circle cx={obj.x} cy={obj.z} r={13} fill="none" stroke="#ffd166" strokeWidth={4}><animate attributeName="r" values="9;18;9" dur="1.4s" repeatCount="indefinite" /></circle>}
        <path d="M0 -13 L9 10 L0 5 L-9 10 Z" fill="#ff4fd8" stroke="#fff" transform={`translate(${p.x} ${p.z}) rotate(${180 - (game.player.yaw * 180) / Math.PI})`} />
      </svg>
      <div className="space-y-1">
        <h3 className="text-xs font-bold tracking-widest text-cyan-200">FAST TRAVEL</h3>
        {terminals.map((t) => (
          <button key={t.id} className="nr-btn w-full !text-left" disabled={!s.terminals.includes(t.id)} onClick={() => game.fastTravel(t.id)}>{s.terminals.includes(t.id) ? t.label : "Undiscovered"}</button>
        ))}
        <p className="pt-2 text-[10px] opacity-60">◆ terminal · ○ objective · ▲ you · white/orange: people · small dots: nearby secrets</p>
      </div>
    </div>
  );
}

function Codex({ game }: { game: Game }) {
  const s = game.data;
  const [tab, setTab] = useState<"people" | "places" | "threats" | "logs">("people");
  return (
    <div>
      <div className="mb-2 flex gap-1">
        {(["people", "places", "threats", "logs"] as const).map((t) => <button key={t} className={`nr-btn ${tab === t ? "active" : ""}`} onClick={() => setTab(t)}>{t}</button>)}
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        {tab === "people" && Object.entries(SPEAKERS).filter(([k]) => k !== "citizen").map(([k, c]) => (
          <div key={k} className="nr-card text-sm"><b style={{ color: c.color }}>{k === "you" ? s.name : c.name}</b> <span className="text-[10px] uppercase opacity-60">{c.role}</span><p className="text-xs opacity-80">{c.bio}</p></div>
        ))}
        {tab === "places" && DISTRICTS.map((d) => (
          <div key={d.id} className="nr-card text-sm"><b style={{ color: d.color }}>{s.discovered.includes(d.id) ? d.name : "Undiscovered"}</b><p className="text-xs opacity-80">Recommended level {d.level}</p></div>
        ))}
        {tab === "threats" && (
          <>
            {Object.values(ENEMIES).map((e) => <div key={e.name} className="nr-card text-sm"><b>{e.name}</b><p className="text-xs opacity-80">{e.desc}</p></div>)}
            {Object.entries(BOSSES).filter(([id]) => s.bosses.includes(id)).map(([id, b]) => <div key={id} className="nr-card text-sm"><b className="text-rose-300">{b.name}</b> — {b.title} ✓<p className="text-xs opacity-80">{b.weakness}</p></div>)}
          </>
        )}
        {tab === "logs" && LOGS.map((l) => (
          <div key={l.id} className="nr-card text-sm">
            <b>{s.logs.includes(l.id) ? l.title : "— missing log —"}</b>
            {s.logs.includes(l.id) && <p className="text-xs opacity-80">{l.text}</p>}
          </div>
        ))}
      </div>
    </div>
  );
}

function Shop({ game, act }: { game: Game; act: Act }) {
  const s = game.data;
  const shop = SHOPS[game.shop];
  const sellable = Object.keys(s.inventory).filter((id) => ["material", "component", "crystal", "consumable"].includes(ITEMS[id].kind));
  return (
    <div className="grid gap-4 md:grid-cols-[2fr_1fr]">
      <div className="grid content-start gap-2 sm:grid-cols-2">
        {shop.stock.map((e, i) => {
          const owned = P.ownsShopEntry(s, game.shop, i);
          const name = e.weapon ? WEAPONS[e.weapon].name : ITEMS[e.item!].name;
          const r = e.weapon ? WEAPONS[e.weapon].rarity : ITEMS[e.item!].rarity;
          return (
            <div key={i} className="nr-card text-sm">
              <b style={{ color: RARITY_COLOR[r] }}>{name}</b> {!e.weapon && s.inventory[e.item!] ? <span className="text-xs opacity-60">×{s.inventory[e.item!]}</span> : null}
              <p className="text-xs opacity-70">{e.weapon ? WEAPONS[e.weapon].desc : ITEMS[e.item!].desc}</p>
              {e.item && ITEMS[e.item].bonus && <p className="text-xs text-emerald-300">{bonusText(e.item)}</p>}
              <button className="nr-btn mt-1" disabled={owned || s.currency[e.currency] < e.price} onClick={() => act(P.buy(s, game.shop, i))}>{owned ? "Owned" : `${e.price} ${CURRENCY_LABEL[e.currency]}`}</button>
            </div>
          );
        })}
      </div>
      <div className="space-y-1">
        <h3 className="text-xs font-bold tracking-widest text-cyan-200">SELL</h3>
        {sellable.map((id) => (
          <div key={id} className="nr-card flex items-center justify-between text-xs">
            <span>{rarity(id)} ×{s.inventory[id]}</span>
            <button className="nr-btn" onClick={() => act(P.sell(s, id))}>+{P.sellPrice(id)}</button>
          </div>
        ))}
        <button className="nr-btn mt-3" onClick={() => game.setPanel(null)}>Leave shop</button>
      </div>
    </div>
  );
}

function Saves({ game, onLoad }: Props) {
  const [saves, setSaves] = useState<(SlotInfo | null)[]>([]);
  const refresh = () => listSaves().then(setSaves);
  useEffect(() => {
    void listSaves().then(setSaves);
  }, []);
  return (
    <div className="max-w-xl">
      <SaveSlotList slots={SLOTS} saves={saves} actions={(info, slot) => (
        <>
          {slot !== "auto" && <button className="nr-btn" onClick={() => game.save(slot).then(refresh)}>Save</button>}
          {info && <button className="nr-btn" onClick={() => window.confirm("Load this save? Unsaved progress is lost.") && onLoad(info.data)}>Load</button>}
        </>
      )} />
      <p className="mt-2 text-xs opacity-60">Autosave runs every minute out of combat and on quest progress. Saves live in this browser (IndexedDB) with a checksum and backup copy.</p>
    </div>
  );
}
