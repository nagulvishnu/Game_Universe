"use client";
import { useMemo, useState } from "react";
import { audio } from "@/game/audio";
import { BASE_ELEMENTS } from "@/game/data/elements";
import { xpForLevel } from "@/game/data/balance";
import { ACHIEVEMENTS, COSMETICS, ITEMS, MAX_PASSIVES, PASSIVES, SKILL_NODES, computeLoadout, masteryLevel, masteryProgress } from "@/game/data/progression";
import { getEngine } from "@/game/engine/fusion";
import { startMatch } from "@/game/runtime";
import { DEFAULT_KEYS, defaultSave } from "@/game/save";
import { runSelfTests, TestResult } from "@/game/selftest";
import { useGame } from "@/game/store";
import { ATTR_IDS, ATTR_INFO, STATUS_INFO } from "@/game/types";
import { BackBar, Bar, Btn, ElementIcon, Panel, rarityColor } from "./common";

// ───────────── Main menu ─────────────
export function MenuScreen() {
  const go = useGame((s) => s.go);
  const save = useGame((s) => s.save);
  const notes = useGame((s) => s.notes);
  const total = getEngine().recipes.size;
  const glyphs = useMemo(() => BASE_ELEMENTS.map((e, i) => ({ e, left: (i * 61) % 100, top: (i * 37) % 90, d: 5 + (i % 5), s: 30 + (i % 4) * 14 })), []);
  const items: [string, string, () => void, boolean?][] = [
    ["⚔ PvE Rooms", "pve", () => go("pve"), true], ["🏆 PvP Arena", "pvp", () => go("pvp")], ["📖 Elemental Codex", "codex", () => go("codex")], ["🔮 Loadout", "loadout", () => go("loadout")],
    ["⭐ Progression", "prog", () => go("progression")], ["🧙 Character", "char", () => go("character")], ["🛒 Armory & Wardrobe", "shop", () => go("shop")], ["📜 Profile", "profile", () => go("profile")],
    ["⚙ Settings", "settings", () => go("settings")], ["🧪 Dev Report & Tests", "report", () => go("report")],
  ];
  return (
    <div className="relative h-full overflow-hidden">
      <div className="absolute inset-0" style={{ background: "radial-gradient(ellipse at 50% 20%, #3a1f7a 0%, #150b30 50%, #07040f 100%)" }} />
      {glyphs.map((g) => (<div key={g.e.id} className="float absolute opacity-40" style={{ left: `${g.left}%`, top: `${g.top}%`, animationDelay: `${g.d * -1}s`, animationDuration: `${g.d + 3}s` }}><ElementIcon id={g.e.id} size={g.s} /></div>))}
      <div className="relative z-10 grid h-full grid-cols-[1fr_380px] items-center gap-6 p-10">
        <div>
          <div className="title-font mb-2 text-xs uppercase tracking-[0.6em] text-fuchsia-300">Anime elemental combat arena</div>
          <h1 className="shine-text title-font text-7xl font-black leading-none">ELEMENTAL<br />CHAOS</h1>
          <p className="mt-5 max-w-xl text-white/75">Master sixteen elements. Fuse them mid-battle. Every new reaction you discover is yours forever — {total} fusion recipes across six generations await, some hidden entirely.</p>
          <div className="mt-6 flex flex-wrap gap-3 text-sm">
            <span className="chip">Level {save.level}</span><span className="chip">Fusions {save.recipes.length}/{total}</span><span className="chip">Gold {save.gold}</span><span className="chip">Rating {save.rating}</span>
          </div>
          {notes.length > 0 && <div className="mt-4 max-w-xl rounded border border-amber-400/40 bg-amber-500/10 p-2 text-xs text-amber-200">{notes.join(" ")}</div>}
          <div className="mt-8 flex gap-3"><Btn variant="primary" className="px-8 py-3 text-lg" onClick={() => startMatch({ mode: "survival", arena: "ember", label: "Quick Survival" })}>▶ Quick Play (Survival)</Btn><Btn onClick={() => go("pve")}>Choose mode</Btn></div>
        </div>
        <Panel title={`${save.name} · ${save.title}`}>
          <div className="mb-3 text-xs"><div className="flex justify-between"><span>Level {save.level}</span><span>{save.xp}/{xpForLevel(save.level)} XP</span></div><Bar value={save.xp} max={xpForLevel(save.level)} color="#7aa8ff" height={6} /></div>
          {(save.attrPoints > 0 || save.skillPoints > 0) && <div className="mb-3 rounded bg-emerald-500/15 p-2 text-xs text-emerald-200">Unspent: {save.attrPoints} attribute pts · {save.skillPoints} skill pts</div>}
          <div className="flex flex-col gap-2">{items.map(([label, key, fn, p]) => <Btn key={key} variant={p ? "primary" : undefined} className="text-left" onClick={fn}>{label}</Btn>)}</div>
        </Panel>
      </div>
    </div>
  );
}

// ───────────── Loadout ─────────────
export function LoadoutScreen() {
  const go = useGame((s) => s.go); const save = useGame((s) => s.save); const setSlot = useGame((s) => s.setSlot); const setSec = useGame((s) => s.setSecondary);
  const eng = getEngine();
  const [slot, setSlotIdx] = useState(0); const [view, setView] = useState<string>(save.slots[0] ?? "fire");
  const el = eng.get(view)!;
  const owned = save.discovered.map((id) => eng.get(id)!).filter(Boolean);
  const fusion = save.slots[0] && save.secondary ? eng.resolve(save.slots[0], save.secondary, useGame.getState().knowledge()) : null;
  return (
    <div className="h-full overflow-auto p-6">
      <BackBar title="Element Selection & Spell Loadout" onBack={() => go("menu")} />
      <div className="grid grid-cols-[360px_1fr_380px] gap-4">
        <Panel title="Equipped slots (keys 1–8)">
          <div className="grid grid-cols-4 gap-2">{save.slots.map((s, i) => (<button key={i} onClick={() => { setSlotIdx(i); if (s) setView(s); }} className={`flex flex-col items-center rounded-lg border p-2 ${slot === i ? "border-white bg-white/10" : "border-white/10 bg-black/30"}`}>{s ? <ElementIcon id={s} size={44} /> : <div className="grid h-11 w-11 place-items-center rounded-full border border-dashed border-white/30 text-white/30">+</div>}<span className="mt-1 text-[10px]">{i + 1} · {s ? eng.get(s)?.name : "empty"}</span></button>))}</div>
          <Btn className="mt-2 w-full" onClick={() => setSlot(slot, null)}>Clear slot {slot + 1}</Btn>
          <div className="mt-4 text-sm font-bold text-amber-200">Secondary (fusion partner)</div>
          <div className="mt-1 flex flex-wrap gap-1">{save.slots.filter((s): s is string => !!s).map((s) => (<button key={s} onClick={() => setSec(s)} className={`rounded-full p-0.5 ${save.secondary === s ? "ring-2 ring-fuchsia-400" : ""}`}><ElementIcon id={s} size={32} /></button>))}</div>
          <div className="mt-4 rounded-lg bg-black/40 p-2 text-xs">
            <div className="mb-1 font-bold text-fuchsia-200">Fusion preview: slot 1 + secondary</div>
            {fusion?.status === "known" && <div>Known: <b style={{ color: fusion.recipe.color }}>{fusion.recipe.name}</b> — {fusion.recipe.signature.desc}</div>}
            {fusion && fusion.status !== "known" && fusion.status !== "unowned" && <div className="text-amber-200">Untested pair — experiment with F in combat to find out what happens.</div>}
            {(!fusion || fusion.status === "unowned") && <div className="text-white/60">Pick elements.</div>}
          </div>
        </Panel>
        <Panel title={`Spell kit — ${el.name}`}>
          <div className="mb-3 flex items-center gap-3"><ElementIcon id={el.id} size={56} /><div><div className="font-bold" style={{ color: el.color }}>{el.role}</div><div className="text-xs text-white/70">{el.desc}</div><div className="mt-1 flex gap-1">{el.statuses.map((s) => <span key={s} className="chip" style={{ color: STATUS_INFO[s].color }}>{STATUS_INFO[s].icon} {STATUS_INFO[s].name}</span>)}</div></div></div>
          {(["primary", "alt", "aoe", "utility", "ultimate"] as const).map((k) => { const s = el.kit[k]; return (
            <div key={k} className="mb-2 rounded-lg border border-white/10 bg-black/30 p-2 text-sm"><div className="flex justify-between"><b style={{ color: s.color }}>{{ primary: "LMB", alt: "RMB", aoe: "Q", utility: "E", ultimate: "R" }[k]} · {s.name}</b><span className="text-xs text-white/50">{s.category} · {s.kind}</span></div><div className="text-xs text-white/70">{s.desc}</div><div className="mt-1 text-[11px] text-white/50">Damage ×{s.damage} · {s.ultimate ? "needs full ultimate meter" : `Mana ${s.cost} · CD ${s.cd}s`}{s.radius ? ` · radius ${s.radius}` : ""}</div></div>); })}
          {el.generation === 0 && <div className="text-xs"><b className="text-amber-200">Mastery {masteryLevel(save.mastery[el.id] ?? 0)}/10</b> — upgrades at levels 3 / 6 / 9:{el.upgrades.map((u, i) => <div key={i} className="text-white/60">• {u}</div>)}</div>}
        </Panel>
        <Panel title="Discovered elements">
          <div className="grid max-h-[70vh] grid-cols-3 gap-2 overflow-auto">{owned.map((e) => (
            <button key={e.id} onClick={() => setView(e.id)} onDoubleClick={() => setSlot(slot, e.id)} className={`flex flex-col items-center rounded-lg border p-2 ${view === e.id ? "border-white bg-white/10" : "border-white/10 bg-black/30"}`}><ElementIcon id={e.id} size={38} /><span className="mt-1 text-[10px] font-bold">{e.name}</span><span className="text-[9px] text-white/40">Gen {e.generation}</span></button>))}</div>
          <Btn variant="primary" className="mt-3 w-full" onClick={() => { setSlot(slot, view); audio.ui("click"); }}>Equip {el.name} in slot {slot + 1}</Btn>
          <div className="mt-1 text-[11px] text-white/50">Tip: double-click an element to equip it. Fusion elements you discover appear here permanently.</div>
        </Panel>
      </div>
    </div>
  );
}

// ───────────── Progression ─────────────
export function ProgressionScreen() {
  const go = useGame((s) => s.go); const save = useGame((s) => s.save); const st = useGame.getState();
  const spendAttr = useGame((s) => s.spendAttr); const spendSkill = useGame((s) => s.spendSkill); const respec = useGame((s) => s.respec);
  const [tab, setTab] = useState<"attr" | "skills" | "passives" | "mastery" | "ach">("attr");
  const [el, setEl] = useState("fire");
  const lo = computeLoadout(save, false);
  const eng = getEngine();
  return (
    <div className="h-full overflow-auto p-6">
      <BackBar title="Character Progression" onBack={() => go("menu")}><span className="chip">Attribute pts {save.attrPoints}</span><span className="chip">Skill pts {save.skillPoints}</span><span className="chip">Gold {save.gold}</span></BackBar>
      <div className="mb-3 flex gap-2">{([["attr", "Attributes"], ["skills", "Elemental skill trees"], ["passives", "Passives"], ["mastery", "Mastery"], ["ach", "Achievements & titles"]] as const).map(([k, n]) => <button key={k} className={`btn ${tab === k ? "primary" : ""}`} onClick={() => setTab(k)}>{n}</button>)}</div>
      {tab === "attr" && (
        <div className="grid grid-cols-[1fr_340px] gap-4">
          <Panel title="Attributes" right={<Btn onClick={respec}>Respec (100+ gold)</Btn>}>
            {ATTR_IDS.map((a) => (<div key={a} className="mb-2 flex items-center gap-3 rounded-lg bg-black/30 p-2"><div className="flex-1"><b>{ATTR_INFO[a].name}</b> <span className="text-xs text-white/50">{ATTR_INFO[a].desc}</span><div className="text-xs text-white/60">+{ATTR_INFO[a].per}{ATTR_INFO[a].unit} per point · {save.attrs[a] ?? 0}/{ATTR_INFO[a].cap}</div></div><Btn disabled={save.attrPoints <= 0 || (save.attrs[a] ?? 0) >= ATTR_INFO[a].cap} onClick={() => spendAttr(a)}>＋</Btn></div>))}
          </Panel>
          <Panel title="Resulting stats (PvE)"><div className="space-y-1 text-sm">{([["Health", lo.stats.maxHp], ["Mana", lo.stats.maxMana], ["Attack", lo.stats.attack], ["Defense", lo.stats.defense], ["Spell power", lo.stats.spellPower + "%"], ["Crit chance", lo.stats.critChance.toFixed(1) + "%"], ["Crit damage", lo.stats.critDamage + "%"], ["Move speed", lo.stats.moveSpeed.toFixed(1)], ["Cooldown reduction", lo.stats.cdr.toFixed(1) + "%"], ["Mastery", lo.stats.mastery]] as [string, number | string][]).map(([k, v]) => <div key={k} className="flex justify-between border-b border-white/5"><span className="text-white/60">{k}</span><b>{typeof v === "number" ? Math.round(v * 10) / 10 : v}</b></div>)}</div><div className="mt-3 text-xs text-sky-200">PvP uses normalized stats — these numbers only apply in PvE.</div></Panel>
        </div>
      )}
      {tab === "skills" && (
        <div className="grid grid-cols-[220px_1fr] gap-4">
          <Panel title="Elements"><div className="grid grid-cols-4 gap-1">{BASE_ELEMENTS.map((e) => <button key={e.id} onClick={() => setEl(e.id)} className={`rounded-full p-0.5 ${el === e.id ? "ring-2 ring-white" : ""}`}><ElementIcon id={e.id} size={38} /></button>)}</div></Panel>
          <Panel title={`${eng.get(el)!.name} skill tree`}>
            <div className="mb-2 text-xs text-white/60">Skill points can be spent on Intensity first, then Efficiency or Potency. Fusion spells benefit from the average of their component elements.</div>
            <div className="grid grid-cols-3 gap-3">{SKILL_NODES.filter((n) => n.element === el).map((n) => { const r = save.skills[n.id] ?? 0; const locked = n.req && !(save.skills[n.req] ?? 0); return (
              <div key={n.id} className="rounded-lg border border-white/10 bg-black/30 p-3" style={{ opacity: locked ? 0.5 : 1 }}><b style={{ color: eng.get(el)!.color }}>{n.name}</b><div className="text-xs text-white/60">{n.desc}</div><div className="mt-2 flex gap-1">{Array.from({ length: n.max }, (_, i) => <div key={i} className="h-2 flex-1 rounded" style={{ background: i < r ? eng.get(el)!.color : "#2a2248" }} />)}</div><Btn className="mt-2 w-full" disabled={save.skillPoints <= 0 || r >= n.max || !!locked} onClick={() => spendSkill(n.id)}>Rank up ({r}/{n.max})</Btn></div>); })}</div>
          </Panel>
        </div>
      )}
      {tab === "passives" && (
        <Panel title={`Passives — equip up to ${MAX_PASSIVES} (tradeoffs matter)`}><div className="grid grid-cols-2 gap-2">{PASSIVES.map((p) => { const un = save.unlockedPassives.includes(p.id); const eq = save.passives.includes(p.id); return (
          <div key={p.id} className={`rounded-lg border p-3 ${eq ? "border-emerald-400 bg-emerald-500/10" : "border-white/10 bg-black/30"}`}><div className="flex justify-between"><b>{p.name}</b><span className="text-xs text-white/50">Lv {p.level} · {p.cost} SP</span></div><div className="text-xs text-white/70">{p.desc}</div>{un ? <Btn className="mt-2" onClick={() => st.togglePassive(p.id)}>{eq ? "Unequip" : "Equip"}</Btn> : <Btn className="mt-2" disabled={save.level < p.level || save.skillPoints < p.cost} onClick={() => st.unlockPassive(p.id)}>Unlock</Btn>}</div>); })}</div></Panel>
      )}
      {tab === "mastery" && (
        <Panel title="Element mastery"><div className="grid grid-cols-2 gap-3">{BASE_ELEMENTS.map((e) => { const m = masteryProgress(save.mastery[e.id] ?? 0); return (<div key={e.id} className="flex items-center gap-3 rounded-lg bg-black/30 p-2"><ElementIcon id={e.id} size={40} /><div className="flex-1"><div className="flex justify-between text-sm"><b>{e.name}</b><span>Mastery {m.level}/10</span></div><Bar value={m.cur} max={Math.max(1, m.need)} color={e.color} height={7} /><div className="text-[11px] text-white/50">+{(m.level * 3)}% damage · gain mastery by casting and landing hits</div></div></div>); })}</div></Panel>
      )}
      {tab === "ach" && (
        <div className="grid grid-cols-[1fr_320px] gap-4">
          <Panel title={`Achievements ${save.achievements.length}/${ACHIEVEMENTS.length}`}><div className="grid grid-cols-2 gap-2">{ACHIEVEMENTS.map((a) => { const done = save.achievements.includes(a.id); const v = a.stat === "level" ? save.level : save.stats[a.stat] ?? 0; return (<div key={a.id} className={`rounded-lg border p-2 ${done ? "border-amber-300 bg-amber-500/10" : "border-white/10 bg-black/30"}`}><b>{done ? "🏆 " : ""}{a.name}</b><div className="text-xs text-white/60">{a.desc}</div><Bar value={Math.min(v, a.goal)} max={a.goal} color="#ffd24a" height={5} /><div className="text-[10px] text-white/50">{Math.min(v, a.goal)}/{a.goal} · {a.gold}g{a.title ? ` · title “${a.title}”` : ""}</div></div>); })}</div></Panel>
          <Panel title="Titles"><div className="flex flex-col gap-2">{save.titles.map((t) => <Btn key={t} variant={save.title === t ? "primary" : undefined} onClick={() => st.patch((s) => { s.title = t; })}>{t}</Btn>)}</div></Panel>
        </div>
      )}
    </div>
  );
}

// ───────────── Character ─────────────
export function CharacterScreen() {
  const go = useGame((s) => s.go); const save = useGame((s) => s.save); const st = useGame.getState();
  const hair = COSMETICS.find((c) => c.id === save.cosmetics.hair)!.value; const robe = COSMETICS.find((c) => c.id === save.cosmetics.robe)!.value;
  return (
    <div className="h-full overflow-auto p-6">
      <BackBar title="Character Customization" onBack={() => go("menu")} />
      <div className="grid grid-cols-[320px_1fr] gap-4">
        <Panel title="Preview">
          <svg viewBox="0 0 200 260" className="mx-auto h-72">
            <ellipse cx="100" cy="245" rx="55" ry="9" fill="#0008" />
            <path d="M60 235 L75 110 Q100 95 125 110 L140 235 Z" fill={robe} /><rect x="75" y="150" width="50" height="8" fill="#ffd24a" opacity="0.8" />
            <rect x="145" y="60" width="5" height="180" fill="#6b4a2b" /><circle cx="147" cy="56" r="11" fill="#7aeaff" />
            <circle cx="100" cy="85" r="30" fill="#ffe0c8" />
            <path d="M68 85 Q70 45 100 45 Q132 45 132 85 Q120 62 100 62 Q80 62 68 85Z" fill={hair} />
            {[78, 90, 102, 114, 124].map((x, i) => <path key={i} d={`M${x} 55 L${x + 5} ${28 - (i % 2) * 8} L${x + 12} 55Z`} fill={hair} />)}
            <path d="M70 90 Q60 150 78 170" stroke={hair} strokeWidth="10" fill="none" strokeLinecap="round" />
            <ellipse cx="88" cy="88" rx="5" ry="8" fill="#7aeaff" /><ellipse cx="112" cy="88" rx="5" ry="8" fill="#7aeaff" />
          </svg>
          <label className="mt-2 block text-sm">Name<input value={save.name} maxLength={20} onChange={(e) => st.patch((s) => { s.name = e.target.value.replace(/[^\w \-']/g, "").slice(0, 20) || "Wanderer"; })} className="mt-1 w-full rounded-lg border border-white/20 bg-black/40 px-3 py-2 outline-none" /></label>
        </Panel>
        <Panel title="Wardrobe">
          {(["hair", "robe", "aura"] as const).map((k) => (<div key={k} className="mb-4"><div className="mb-1 text-sm font-bold capitalize text-amber-200">{k}</div><div className="flex flex-wrap gap-2">{COSMETICS.filter((c) => c.kind === k).map((c) => { const owned = save.ownedCosmetics.includes(c.id); const on = save.cosmetics[k] === c.id; return (
            <button key={c.id} onClick={() => (owned ? st.equipCosmetic(c.id) : st.buyCosmetic(c.id))} className={`flex w-24 flex-col items-center rounded-lg border p-2 text-xs ${on ? "border-white bg-white/10" : "border-white/10 bg-black/30"}`}><div className="mb-1 h-8 w-8 rounded-full border border-white/30" style={{ background: c.value && c.value !== "element" ? c.value : "conic-gradient(#ff5a1f,#2f8cff,#52c25a,#ffe94a,#ff5a1f)" }} />{c.name}<span className="text-white/50">{owned ? (on ? "equipped" : "owned") : `${c.cost}g`}</span></button>); })}</div></div>))}
        </Panel>
      </div>
    </div>
  );
}

// ───────────── Shop / equipment ─────────────
export function ShopScreen() {
  const go = useGame((s) => s.go); const save = useGame((s) => s.save); const st = useGame.getState();
  return (
    <div className="h-full overflow-auto p-6">
      <BackBar title="Armory — Equipment" onBack={() => go("menu")}><span className="chip">Gold {save.gold}</span></BackBar>
      <div className="mb-3 text-sm text-white/70">Every item has a tradeoff — pick gear that supports your build. Equipment applies in PvE; PvP is normalized.</div>
      <div className="grid grid-cols-3 gap-4">{(["staff", "robe", "charm"] as const).map((slot) => (
        <Panel key={slot} title={slot}>{ITEMS.filter((i) => i.slot === slot).map((i) => { const owned = save.ownedItems.includes(i.id); const eq = save.equipment[slot] === i.id; return (
          <div key={i.id} className={`mb-2 rounded-lg border p-2 ${eq ? "border-emerald-400 bg-emerald-500/10" : "border-white/10 bg-black/30"}`}><div className="flex justify-between"><b style={{ color: rarityColor[i.rarity] }}>{i.name}</b><span className="text-xs text-white/50">{i.rarity}</span></div><div className="text-xs text-white/70">{i.desc}</div><Btn className="mt-1 w-full" disabled={eq} onClick={() => (owned ? st.equipItem(i.id) : st.buyItem(i.id))}>{eq ? "Equipped" : owned ? "Equip" : `Buy (${i.cost}g)`}</Btn></div>); })}</Panel>))}</div>
    </div>
  );
}

// ───────────── Profile ─────────────
export function ProfileScreen() {
  const go = useGame((s) => s.go); const save = useGame((s) => s.save);
  const s = save.stats;
  return (
    <div className="h-full overflow-auto p-6">
      <BackBar title="Player Profile" onBack={() => go("menu")} />
      <div className="grid grid-cols-[360px_1fr] gap-4">
        <Panel title={save.name}>
          <div className="text-amber-200">{save.title}</div><div className="mt-2 text-sm">Level {save.level} · Rating {save.rating} · Gold {save.gold}</div>
          <div className="mt-3 grid grid-cols-2 gap-1 text-sm">{[["Matches", s.matches], ["Wins", s.wins], ["Kills", s.kills], ["Deaths", s.deaths], ["Damage", s.damage], ["Spells cast", s.casts], ["Fusions cast", s.fusionsCast], ["Discoveries", save.recipes.length], ["Reactions", s.reactions], ["Ultimates", s.ultimates], ["Bosses", s.bosses], ["Best wave", save.progress.bestWave], ["PvP wins", s.pvpWins]].map(([k, v]) => <div key={String(k)} className="flex justify-between rounded bg-black/30 px-2 py-1"><span className="text-white/60">{k}</span><b>{Math.round(Number(v ?? 0))}</b></div>)}</div>
          <div className="mt-3 text-xs text-white/50">Local progression is stored in this browser (IndexedDB). Online room data lives on the server.</div>
        </Panel>
        <Panel title="Match history">{save.matches.length === 0 && <div className="p-6 text-center text-white/50">No matches yet.</div>}
          <div className="max-h-[70vh] overflow-auto">{save.matches.map((m) => <div key={m.id} className="mb-1 flex items-center gap-3 rounded bg-black/30 px-3 py-2 text-sm"><b className={m.result === "victory" ? "text-emerald-300" : m.result === "draw" ? "text-amber-200" : "text-rose-300"}>{m.result.toUpperCase()}</b><span className="flex-1">{m.mode} <span className="text-xs text-white/50">· {m.arena}{m.local ? " · local" : ""}</span></span><span className="text-xs">{m.kills}K/{m.deaths}D</span><span className="text-xs text-white/50">+{m.xp}xp +{m.gold}g · {Math.floor(m.duration / 60)}m{m.duration % 60}s</span></div>)}</div></Panel>
      </div>
    </div>
  );
}

// ───────────── Settings ─────────────
export function SettingsScreen() {
  const go = useGame((s) => s.go); const save = useGame((s) => s.save); const st = useGame.getState();
  const set = <K extends keyof typeof save.settings>(k: K, v: (typeof save.settings)[K]) => { st.patch((s) => { s.settings[k] = v; }); audio.setVolumes({ master: k === "master" ? (v as number) : save.settings.master, music: k === "music" ? (v as number) : save.settings.music, sfx: k === "sfx" ? (v as number) : save.settings.sfx }); };
  const [bind, setBind] = useState<string | null>(null);
  const [msg, setMsg] = useState("");
  const [imp, setImp] = useState("");
  const names: Record<string, string> = { forward: "Move forward", back: "Move back", left: "Move left", right: "Move right", jump: "Jump", sprint: "Sprint", dodge: "Dodge", aoe: "Area spell", utility: "Utility spell", ultimate: "Ultimate", fusion: "Fusion", block: "Block", lockon: "Lock-on", cycle: "Cycle 2nd element", fuseHold: "Hold: set 2nd element" };
  const Row = ({ label, children }: { label: string; children: React.ReactNode }) => <div className="mb-2 flex items-center justify-between gap-3 text-sm"><span>{label}</span><div className="w-56">{children}</div></div>;
  return (
    <div className="h-full overflow-auto p-6" onKeyDown={(e) => { if (bind) { e.preventDefault(); st.patch((s) => { s.settings.keys[bind] = e.code; }); setBind(null); } }} tabIndex={0}>
      <BackBar title="Settings" onBack={() => go("menu")} />
      <div className="grid grid-cols-3 gap-4">
        <Panel title="Graphics & audio">
          <Row label="Quality"><select className="w-full rounded-lg border border-white/20 bg-black/40 px-2 py-1" value={save.settings.quality} onChange={(e) => set("quality", e.target.value as "low" | "medium" | "high")}><option value="low">Low (laptops)</option><option value="medium">Medium</option><option value="high">High (bloom, 2x DPR)</option></select></Row>
          <div className="mb-2 text-[11px] text-white/50">Low: 600 particles, no shadows, no AA. Medium: shadows, 1500 particles. High: bloom, soft shadows, 3000 particles.</div>
          {(["master", "music", "sfx"] as const).map((k) => <Row key={k} label={`${k[0].toUpperCase()}${k.slice(1)} volume`}><input type="range" min={0} max={1} step={0.05} value={save.settings[k]} onChange={(e) => set(k, Number(e.target.value))} className="w-full" /></Row>)}
          <Row label="Field of view"><input type="range" min={55} max={100} value={save.settings.fov} onChange={(e) => set("fov", Number(e.target.value))} className="w-full" /></Row>
          <Row label="Mouse sensitivity"><input type="range" min={0.3} max={2.5} step={0.1} value={save.settings.sensitivity} onChange={(e) => set("sensitivity", Number(e.target.value))} className="w-full" /></Row>
          {([["invertY", "Invert Y"], ["shake", "Camera shake"], ["damageNumbers", "Damage numbers"], ["showFps", "Show FPS"]] as const).map(([k, n]) => <Row key={k} label={n}><input type="checkbox" checked={save.settings[k]} onChange={(e) => set(k, e.target.checked)} /></Row>)}
        </Panel>
        <Panel title="Key bindings" right={<Btn onClick={() => st.patch((s) => { s.settings.keys = { ...DEFAULT_KEYS }; })}>Reset</Btn>}>
          <div className="mb-2 text-xs text-white/60">Click a binding then press a key. Mouse: LMB primary, RMB alternate. Number keys 1–8 select elements. Gamepad is supported (sticks, triggers, A/B/X/Y, RB).</div>
          {Object.keys(names).map((k) => <div key={k} className="mb-1 flex items-center justify-between text-sm"><span>{names[k]}</span><button className="btn !py-1" onClick={() => setBind(k)}>{bind === k ? "press a key…" : save.settings.keys[k]?.replace("Key", "").replace("Digit", "")}</button></div>)}
        </Panel>
        <Panel title="Save data">
          <div className="flex flex-col gap-2 text-sm">
            <Btn onClick={() => { void navigator.clipboard?.writeText(JSON.stringify(save)); setMsg("Save copied to clipboard."); }}>Export save (clipboard)</Btn>
            <textarea value={imp} onChange={(e) => setImp(e.target.value)} placeholder="Paste save JSON to import…" className="h-24 rounded-lg border border-white/20 bg-black/40 p-2 text-xs" />
            <Btn onClick={() => setMsg(st.importSave(imp) ? "Imported (validated & migrated)." : "Import failed: invalid JSON.")}>Import save</Btn>
            <Btn variant="danger" onClick={() => { if (confirm("Erase ALL local progress?")) { st.resetSave(); setMsg("Save reset."); } }}>Reset progress</Btn>
            {msg && <div className="text-emerald-300">{msg}</div>}
            <div className="text-[11px] text-white/50">Saves are versioned (v{defaultSave().version}); corrupt data is backed up and recovered automatically.</div>
          </div>
        </Panel>
      </div>
    </div>
  );
}

// ───────────── Results / rewards ─────────────
export function ResultsScreen() {
  const go = useGame((s) => s.go); const r = useGame((s) => s.result);
  if (!r) return <div className="p-10"><Btn onClick={() => go("menu")}>Menu</Btn></div>;
  const win = r.outcome === "victory";
  return (
    <div className="grid h-full place-items-center p-6">
      <Panel className="w-[760px]">
        <div className={`title-font text-center text-6xl font-black ${win ? "text-amber-300" : r.outcome === "draw" ? "text-sky-200" : "text-rose-300"}`} style={{ textShadow: "0 0 30px currentColor" }}>{win ? "VICTORY" : r.outcome === "draw" ? "DRAW" : "DEFEAT"}</div>
        <div className="mt-1 text-center text-white/70">{r.config.label ?? r.config.mode}{r.wave ? ` · Wave ${r.wave}` : ""}{r.config.mode === "ranked" ? ` · Rating ${r.ratingDelta! >= 0 ? "+" : ""}${r.ratingDelta}` : ""}</div>
        <div className="my-4 grid grid-cols-4 gap-2 text-center text-sm">{[["Kills", r.kills], ["Deaths", r.deaths], ["Damage", Math.round(r.damage)], ["Time", `${Math.floor(r.duration / 60)}:${String(Math.floor(r.duration % 60)).padStart(2, "0")}`]].map(([k, v]) => <div key={String(k)} className="rounded-lg bg-black/30 p-2"><div className="text-xs text-white/50">{k}</div><b className="text-lg">{v}</b></div>)}</div>
        {r.scoreboard && <div className="mb-3 rounded-lg bg-black/30 p-2 text-sm"><div className="mb-1 text-xs text-white/50">Scoreboard (local practice match)</div>{r.scoreboard.map((p, i) => <div key={i} className={`flex justify-between px-2 ${p.you ? "font-bold text-sky-200" : ""}`}><span>{p.name}{p.you ? " (you)" : ""} · team {p.team}</span><span>{p.kills} / {p.deaths}</span></div>)}</div>}
        {r.bossesDefeated.length > 0 && <div className="mb-2 text-center text-sm text-rose-200">Bosses defeated: {r.bossesDefeated.join(", ")}</div>}
        <div className="flex justify-center gap-3"><Btn variant="primary" onClick={() => go("rewards")}>Continue → Rewards</Btn></div>
      </Panel>
    </div>
  );
}

export function RewardsScreen() {
  const go = useGame((s) => s.go); const r = useGame((s) => s.result); const save = useGame((s) => s.save);
  const eng = getEngine();
  if (!r) return null;
  return (
    <div className="grid h-full place-items-center p-6">
      <Panel title="Rewards" className="w-[640px]">
        <div className="grid grid-cols-2 gap-3 text-center"><div className="rounded-lg bg-sky-500/15 p-3"><div className="text-xs text-white/60">Experience</div><div className="text-3xl font-black text-sky-200">+{r.xp}</div></div><div className="rounded-lg bg-amber-500/15 p-3"><div className="text-xs text-white/60">Gold</div><div className="text-3xl font-black text-amber-200">+{r.gold}</div></div></div>
        <div className="mt-3 text-sm">Level {save.level}{r.levelsGained > 0 && <b className="ml-2 text-emerald-300">▲ +{r.levelsGained} level{r.levelsGained > 1 ? "s" : ""}! Spend your new attribute & skill points.</b>}</div>
        <Bar value={save.xp} max={xpForLevel(save.level)} color="#7aa8ff" height={8} />
        {r.discoveries.length > 0 && <div className="mt-3"><div className="text-sm font-bold text-amber-200">New discoveries</div><div className="flex flex-wrap gap-2">{r.discoveries.map((d) => <span key={d} className="chip" style={{ color: eng.recipes.get(d)?.color }}><ElementIcon id={d} size={20} /> {eng.recipes.get(d)?.name}</span>)}</div></div>}
        {r.newAchievements.length > 0 && <div className="mt-3 text-sm"><b className="text-amber-200">Achievements:</b> {r.newAchievements.map((a) => ACHIEVEMENTS.find((x) => x.id === a)?.name).join(", ")}</div>}
        <div className="mt-5 flex gap-2"><Btn variant="primary" onClick={() => startMatch(r.config)}>Play again</Btn><Btn onClick={() => go("progression")}>Progression</Btn><Btn onClick={() => go("codex")}>Codex</Btn><Btn variant="ghost" onClick={() => go("menu")}>Main menu</Btn></div>
      </Panel>
    </div>
  );
}

// ───────────── Dev report ─────────────
export function ReportScreen() {
  const go = useGame((s) => s.go);
  const [res, setRes] = useState<TestResult[] | null>(null);
  return (
    <div className="h-full overflow-auto p-6">
      <BackBar title="Development Report" onBack={() => go("menu")}><Btn variant="primary" onClick={() => setRes(runSelfTests())}>Run self-tests</Btn></BackBar>
      <div className="grid grid-cols-2 gap-4">
        <Panel title="Implemented systems">
          <ul className="list-disc space-y-1 pl-5 text-sm text-white/80">
            <li>Third-person controller: WASD, mouse aim (pointer lock), jump, sprint, dodge roll (i-frames), block, lock-on, gamepad, rebindable keys.</li>
            <li>16 base elements × 5 spells (primary, alternate, area, utility, ultimate) with distinct mechanics and statuses.</li>
            <li>Data-driven FusionEngine: {getEngine().recipes.size} recipes (generations 1–6), ordered/unordered, validation, duplicate prevention, mastery/level requirements, secrets, search, runtime registration.</li>
            <li>Live fusion + permanent discovery with cinematic reveal, history and instant Codex update.</li>
            <li>Combat engine: projectiles (pierce, ricochet, homing, chain, arc, explode), beams, novas, cones, zones, traps, walls, shields/reflect, dashes/blinks, summons, rain strikes, time fields; 17 statuses and 10+ elemental reactions.</li>
            <li>PvE: Survival, Boss Rush (6 bosses, 3 phases, telegraphs), Trials, Dungeon, Challenge rooms; 8 enemy archetypes + elites.</li>
            <li>PvP practice vs bots (duel, 2v2, 4v4, FFA, ranked, custom) with normalized stats; online room lobbies via PostgreSQL.</li>
            <li>Progression: attributes, skill trees, passives, mastery, gear tradeoffs, cosmetics, achievements, titles, match history; IndexedDB persistence with versioned migration.</li>
            <li>8 arenas with hazards, destructible props, affinity bonuses; procedural audio and music; pooled particles, instanced rendering, three quality tiers.</li>
          </ul>
        </Panel>
        <Panel title="Known limitations (honest status)">
          <ul className="list-disc space-y-1 pl-5 text-sm text-white/80">
            <li><b>Live online PvP netcode is not implemented.</b> Room lobbies (create/join/ready/teams/host start) are real and server-validated, but matches themselves run locally with bots as stand-ins. A server-authoritative simulation over WebSockets would be the next step; the simulation core (src/game/sim) is already independent of rendering and could be hosted server-side.</li>
            <li>Physics uses a custom deterministic collision layer (circles vs cylinders, floor, arena radius) instead of Rapier — simpler and cheaper for this arena design.</li>
            <li>Characters use procedural primitives with code-driven animation (no skeletal rigs / imported assets).</li>
            <li>Gen 4+ recipes require high mastery/level; balance for the endgame is untested by long-term play.</li>
            <li>Quality setting applies when a match starts.</li>
          </ul>
          <div className="mt-3 text-sm text-white/60">Run the same tests from a terminal with <code>npx tsx scripts/selftest.ts</code>.</div>
        </Panel>
      </div>
      {res && <Panel title={`Self-test results — ${res.filter((r) => r.ok).length}/${res.length} passed`} className="mt-4">{res.map((r) => <div key={r.name} className="flex gap-3 border-b border-white/5 py-1 text-sm"><b className={r.ok ? "text-emerald-300" : "text-rose-300"}>{r.ok ? "PASS" : "FAIL"}</b><span className="flex-1">{r.name}</span><span className="text-xs text-white/50">{r.detail}</span></div>)}</Panel>}
    </div>
  );
}
