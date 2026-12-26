"use client";
import { useEffect, useMemo, useState } from "react";
import { BASE_ELEMENTS } from "@/game/data/elements";
import { masteryLevel, masteryProgress } from "@/game/data/progression";
import { FusionRecipe, getEngine } from "@/game/engine/fusion";
import { useGame } from "@/game/store";
import { STATUS_INFO } from "@/game/types";
import { BackBar, Bar, ElementIcon, Panel, rarityColor } from "./common";

interface NodePos { id: string; x: number; y: number; gen: number; recipe?: FusionRecipe }
const COL = 200; const ROW = 56;

function layout(recipes: FusionRecipe[]) {
  const pos = new Map<string, NodePos>();
  const depth = new Map<string, number>();
  BASE_ELEMENTS.forEach((e, i) => { pos.set(e.id, { id: e.id, x: 40, y: 30 + i * ROW, gen: 0 }); depth.set(e.id, 0); });
  // column = dependency depth (an output always sits right of both of its inputs)
  const pending = [...recipes];
  let guard = 0;
  while (pending.length && guard++ < 50) {
    for (let k = pending.length - 1; k >= 0; k--) { const r = pending[k]; const [a, b] = r.inputs; if (depth.has(a) && depth.has(b)) { depth.set(r.id, Math.max(depth.get(a)!, depth.get(b)!) + 1); pending.splice(k, 1); } }
  }
  const maxGen = Math.max(0, ...[...depth.values()]);
  for (let g = 1; g <= maxGen; g++) {
    const rs = recipes.filter((r) => depth.get(r.id) === g).map((r) => ({ r, avg: (pos.get(r.inputs[0])!.y + pos.get(r.inputs[1])!.y) / 2 })).sort((a, b) => a.avg - b.avg);
    let last = -Infinity;
    for (const { r, avg } of rs) { const y = Math.max(avg, last + ROW * 0.9); last = y; pos.set(r.id, { id: r.id, x: 40 + g * COL, y, gen: r.generation, recipe: r }); }
  }
  return { pos, maxGen };
}

export function CodexScreen() {
  const go = useGame((s) => s.go);
  const save = useGame((s) => s.save);
  const just = useGame((s) => s.justDiscovered);
  const eng = getEngine();
  const recipes = useMemo(() => [...eng.recipes.values()], [eng]);
  const { pos, maxGen } = useMemo(() => layout(recipes), [recipes]);
  const [sel, setSel] = useState<string>("fire");
  const [tab, setTab] = useState<"tree" | "elements" | "history">("tree");
  const [zoom, setZoom] = useState(1);
  const [query, setQuery] = useState("");
  const [genF, setGenF] = useState<number | "all">("all");
  const found = useMemo(() => new Set(save.discovered), [save.discovered]);
  const secretLeft = recipes.filter((r) => r.secret && !save.recipes.includes(r.id)).length;

  useEffect(() => { if (!just.length) return; const t = setTimeout(() => useGame.setState({ justDiscovered: [] }), 6000); return () => clearTimeout(t); }, [just]);

  const visible = (r: FusionRecipe) => !r.secret || save.recipes.includes(r.id);
  const state = (id: string): "found" | "ready" | "unknown" => {
    if (found.has(id)) return "found";
    const r = eng.recipes.get(id)!;
    return r.inputs.every((i) => found.has(i)) ? "ready" : "unknown";
  };
  const nodes = [...pos.values()].filter((n) => !n.recipe || visible(n.recipe));
  const q = query.trim().toLowerCase();
  const match = (n: NodePos) => {
    if (genF !== "all" && n.gen !== genF) return false;
    if (!q) return true;
    const e = eng.get(n.id)!;
    return found.has(n.id) && (e.name.toLowerCase().includes(q) || e.role.toLowerCase().includes(q));
  };
  const W = 80 + (maxGen + 1) * COL; const H = 70 + Math.max(BASE_ELEMENTS.length * ROW, ...nodes.map((n) => n.y + ROW));
  const total = recipes.length;

  return (
    <div className="h-full overflow-hidden p-5">
      <BackBar title="Elemental Codex" onBack={() => go("menu")}>
        <span className="chip">Elements {save.discovered.length}/{BASE_ELEMENTS.length + total - secretLeft}{secretLeft ? ` + ${secretLeft} hidden` : ""}</span>
        <span className="chip">Fusions {save.recipes.length}/{total}</span>
      </BackBar>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        {(["tree", "elements", "history"] as const).map((t) => <button key={t} className={`btn ${tab === t ? "primary" : ""}`} onClick={() => setTab(t)}>{t === "tree" ? "Fusion Tree" : t === "elements" ? "Elements & Mastery" : "Discovery History"}</button>)}
        <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search discovered…" className="rounded-lg border border-white/20 bg-black/40 px-3 py-2 text-sm outline-none" />
        <select value={genF} onChange={(e) => setGenF(e.target.value === "all" ? "all" : Number(e.target.value))} className="rounded-lg border border-white/20 bg-black/40 px-2 py-2 text-sm">
          <option value="all">All generations</option>{Array.from({ length: Math.max(...recipes.map((r) => r.generation)) + 1 }, (_, i) => <option key={i} value={i}>Generation {i}</option>)}
        </select>
        {tab === "tree" && <><button className="btn" onClick={() => setZoom((z) => Math.min(1.6, z + 0.15))}>＋</button><button className="btn" onClick={() => setZoom((z) => Math.max(0.5, z - 0.15))}>－</button></>}
      </div>
      <div className="grid h-[calc(100%-120px)] grid-cols-[1fr_340px] gap-4">
        <div className="glass overflow-auto">
          {tab === "tree" && (
            <svg width={W * zoom} height={H * zoom} viewBox={`0 0 ${W} ${H}`} style={{ minWidth: W * zoom }}>
              {Array.from({ length: maxGen + 1 }, (_, g) => <text key={g} x={40 + g * COL} y={16} fill="#b9a6ff" fontSize="12" fontWeight="bold" textAnchor="middle" style={{ letterSpacing: 2 }}>{g === 0 ? "BASE" : `TIER ${g}`}</text>)}
              {recipes.filter(visible).flatMap((r) => r.inputs.map((inp) => {
                const a = pos.get(inp)!; const b = pos.get(r.id)!; const st = state(r.id);
                const hot = st === "found"; const faded = st === "unknown" || !match(b);
                const mx = (a.x + b.x) / 2;
                return <path key={`${r.id}-${inp}`} d={`M${a.x + 20},${a.y} C${mx},${a.y} ${mx},${b.y} ${b.x - 20},${b.y}`} fill="none" stroke={hot ? r.color : sel === r.id || sel === inp ? "#ffffff66" : "#6a5aa055"} strokeWidth={hot ? 2.2 : 1.2} strokeDasharray={hot ? "" : "4 4"} opacity={faded ? 0.25 : 1} />;
              }))}
              {nodes.map((n) => {
                const e = eng.get(n.id)!; const st = n.recipe ? state(n.id) : "found"; const isSel = sel === n.id;
                const dim = !match(n);
                return (
                  <g key={n.id} transform={`translate(${n.x},${n.y})`} style={{ cursor: "pointer" }} opacity={dim ? 0.25 : 1} onClick={() => setSel(n.id)}>
                    <g className={just.includes(n.id) ? "node-pop" : st === "ready" ? "node-pulse" : ""} style={{ color: e.color }}>
                      <circle r={isSel ? 24 : 20} fill={st === "found" ? `url(#g-${n.id})` : "#14102a"} stroke={isSel ? "#fff" : st === "found" ? e.color2 : st === "ready" ? "#ffd24a" : "#3a3060"} strokeWidth={isSel ? 3 : 2} strokeDasharray={st === "ready" ? "4 3" : ""} />
                      <defs><radialGradient id={`g-${n.id}`} cx="30%" cy="25%"><stop offset="0%" stopColor={e.color2} /><stop offset="100%" stopColor={e.color} /></radialGradient></defs>
                      <text textAnchor="middle" y={7} fontSize={st === "found" ? 18 : 16} fill={st === "found" ? "#1a0d2e" : st === "ready" ? "#ffd24a" : "#4a4078"}>{st === "found" ? e.icon : "?"}</text>
                    </g>
                    <text y={36} textAnchor="middle" fontSize="10" fontWeight="bold" fill={st === "found" ? "#fff" : "#6a5aa0"}>{st === "found" ? e.name : st === "ready" ? "Undiscovered" : "???"}</text>
                  </g>
                );
              })}
            </svg>
          )}
          {tab === "elements" && (
            <div className="grid grid-cols-2 gap-2 p-3 xl:grid-cols-3">
              {[...eng.elements.values()].filter((e) => found.has(e.id) && match({ id: e.id, gen: e.generation, x: 0, y: 0 })).map((e) => {
                const mp = masteryProgress(save.mastery[e.id] ?? 0);
                return (
                  <button key={e.id} onClick={() => setSel(e.id)} className={`glass flex items-center gap-2 p-2 text-left ${sel === e.id ? "ring-2 ring-white" : ""}`}>
                    <ElementIcon id={e.id} size={42} />
                    <div className="min-w-0 flex-1"><div className="text-sm font-bold">{e.name} <span className="text-[10px] text-white/50">Gen {e.generation}</span></div><div className="truncate text-[11px] text-white/60">{e.role}</div>{e.generation === 0 && <><Bar value={mp.cur} max={Math.max(1, mp.need)} color={e.color} height={5} /><div className="text-[10px] text-white/50">Mastery {mp.level}/10</div></>}</div>
                  </button>
                );
              })}
            </div>
          )}
          {tab === "history" && (
            <div className="p-3">
              {save.history.length === 0 && <div className="p-6 text-center text-white/60">No discoveries yet. Equip two elements, press F in combat and experiment!</div>}
              {save.history.map((h, i) => { const r = eng.recipes.get(h.recipeId); if (!r) return null; return (
                <button key={i} onClick={() => { setSel(r.id); setTab("tree"); }} className="mb-2 flex w-full items-center gap-3 rounded-lg bg-white/5 p-2 text-left hover:bg-white/10">
                  <ElementIcon id={r.id} size={36} /><div className="flex-1"><div className="font-bold" style={{ color: r.color }}>{r.name}</div><div className="text-xs text-white/60">{eng.get(r.inputs[0])?.name} + {eng.get(r.inputs[1])?.name} · Gen {r.generation}</div></div><div className="text-[11px] text-white/50">{new Date(h.time).toLocaleString()}</div>
                </button>); })}
            </div>
          )}
        </div>
        <Details id={sel} />
      </div>
    </div>
  );
}

function Details({ id }: { id: string }) {
  const save = useGame((s) => s.save);
  const eng = getEngine();
  const e = eng.get(id);
  if (!e) return <Panel>Select a node</Panel>;
  const r = eng.recipes.get(id);
  const found = save.discovered.includes(id);
  const know = useGame.getState().knowledge();
  const mlevel = masteryLevel(save.mastery[id] ?? 0);
  if (!found) {
    const missing = eng.missingRequirements(r?.requires, know);
    const known = r ? r.inputs.filter((i) => save.discovered.includes(i)) : [];
    return (
      <Panel title="???" className="overflow-auto">
        <div className="mb-3 grid place-items-center"><div className="grid h-24 w-24 place-items-center rounded-full border-2 border-dashed border-white/20 bg-black/50 text-5xl text-white/25">?</div></div>
        <div className="text-center text-sm text-white/70">An undiscovered element{r ? ` of generation ${r.generation}` : ""}.</div>
        {r && <div className="mt-3 space-y-2 text-sm">
          <div className="chip" style={{ color: rarityColor[r.rarity] }}>{r.rarity}</div>
          {known.length > 0 && <div>Known ingredient{known.length > 1 ? "s" : ""}: {known.map((k) => <b key={k} className="mr-1">{eng.get(k)?.name}</b>)}{known.length < 2 && "+ ???"}</div>}
          {r.hint && <div className="rounded bg-amber-500/10 p-2 text-amber-200">Hint: “{r.hint}”</div>}
          <div><b>Requirements</b>{missing.length === 0 ? <div className="text-emerald-300">✔ Ready to attempt (experiment with F in combat)</div> : missing.map((m) => <div key={m} className="text-orange-300">✘ {m}</div>)}
            {r.requires?.level && <div className="text-white/50">Level {r.requires.level} · {(r.requires.mastery ?? []).map((m) => `${eng.get(m.element)?.name} mastery ${m.level}`).join(" · ")}</div>}</div>
        </div>}
      </Panel>
    );
  }
  const sp = r?.signature ?? e.kit.alt;
  return (
    <Panel title={e.name} className="overflow-auto" right={<span className="chip" style={{ color: rarityColor[r?.rarity ?? "common"] }}>Gen {e.generation}{r ? ` · ${r.rarity}` : ""}</span>}>
      <div className="mb-3 flex items-center gap-3"><ElementIcon id={id} size={64} /><div><div className="text-sm font-bold" style={{ color: e.color }}>{e.role}</div><div className="text-[11px] text-white/60">{e.theme}</div></div></div>
      <p className="mb-3 text-sm text-white/80">{e.desc}</p>
      {r && <div className="mb-3 flex items-center gap-2 text-sm"><b>Recipe:</b><ElementIcon id={r.inputs[0]} size={26} />{eng.get(r.inputs[0])?.name} + <ElementIcon id={r.inputs[1]} size={26} />{eng.get(r.inputs[1])?.name}</div>}
      <div className="mb-3 rounded-lg bg-black/40 p-2 text-xs">
        <div className="mb-1 font-bold text-amber-200">{r ? "Signature spell" : "Alternate attack"}: {sp.name} <span className="text-white/50">({sp.kind})</span></div>
        <div className="grid grid-cols-2 gap-x-3 gap-y-0.5 text-white/80">
          <span>Damage ×{sp.damage.toFixed(1)}</span><span>Mana {sp.cost}</span><span>Cooldown {sp.cd}s</span>
          {sp.radius > 0 && <span>Radius {sp.radius}</span>}{sp.range > 0 && sp.kind !== "nova" && <span>Range {sp.range}</span>}
          {sp.pierce > 0 && <span>Pierce {sp.pierce}</span>}{sp.bounce > 0 && <span>Ricochet {sp.bounce}</span>}{sp.chain > 0 && <span>Chain {sp.chain}</span>}{sp.homing > 0 && <span>Homing</span>}{sp.pull !== 0 && <span>{sp.pull > 0 ? "Pull" : "Push"} {Math.abs(sp.pull)}</span>}
          {sp.heal > 0 && <span>Heal {sp.heal}</span>}{sp.shield > 0 && <span>Absorb {sp.shield}</span>}{sp.leech > 0 && <span>Life steal {Math.round(sp.leech * 100)}%</span>}{sp.slowField > 0 && <span>Time ×{sp.slowField}</span>}{sp.reflect && <span>Reflects</span>}{sp.count > 1 && <span>×{sp.count} projectiles</span>}
        </div>
        <div className="mt-1 flex flex-wrap gap-1">{sp.status.map((s, i) => <span key={i} className="chip" style={{ color: STATUS_INFO[s.id].color }}>{STATUS_INFO[s.id].icon} {STATUS_INFO[s.id].name} {s.dur}s</span>)}</div>
        <div className="mt-1 text-white/60">{sp.desc}</div>
      </div>
      <div className="mb-3 text-xs"><b className="text-amber-200">Kit</b>{(["primary", "alt", "aoe", "utility", "ultimate"] as const).map((k) => <div key={k} className="flex justify-between border-b border-white/5 py-0.5"><span className="text-white/60">{k}</span><span>{e.kit[k].name}</span></div>)}</div>
      {e.generation === 0 && <div className="mb-2 text-xs"><b className="text-amber-200">Mastery {mlevel}/10</b><Bar value={masteryProgress(save.mastery[id] ?? 0).cur} max={Math.max(1, masteryProgress(save.mastery[id] ?? 0).need)} color={e.color} height={6} />
        <div className="mt-1 text-white/70">Mastery upgrades:{e.upgrades.map((u, i) => <div key={i} className={mlevel >= (i + 1) * 3 ? "text-emerald-300" : "text-white/40"}>{mlevel >= (i + 1) * 3 ? "✔" : "🔒"} (lvl {(i + 1) * 3}) {u}</div>)}</div></div>}
      {r?.requires && <div className="text-xs text-white/60">Requirements: {[r.requires.level ? `Lv ${r.requires.level}` : "", ...(r.requires.mastery ?? []).map((m) => `${eng.get(m.element)?.name} mastery ${m.level}`)].filter(Boolean).join(" · ")}</div>}
      <div className="mt-2 text-xs text-white/50">Elements used in reactions: {[...new Set(e.tags)].map((t) => eng.get(t)?.name).join(", ")}</div>
    </Panel>
  );
}
