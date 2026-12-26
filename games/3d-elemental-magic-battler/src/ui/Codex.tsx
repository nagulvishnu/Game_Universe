/* Node-based fusion tree. Columns are generations; lines are recipes. */
import { useEffect, useMemo, useState } from 'react';
import { ALL_ELEMENTS, el, FUSION_COUNT } from '../game/fusion';
import { masteryLevel, masteryProgress } from '../game/progression';
import { useStore } from '../game/store';
import type { ElementDef } from '../game/types';
import { cn } from '../utils/cn';
import { Btn, Gem, Panel, Screen } from './common';

const COL = 200, ROW = 54, W = 150;
const GEN_NAMES = ['Base', 'Primary', 'Advanced', 'Rare', 'Legendary', 'Secret'];
const SEEN_KEY = 'ec-codex-seen';

function layout() {
  const nodes = ALL_ELEMENTS.filter((e) => !e.id.startsWith('unstable'));
  const pos: Record<string, { x: number; y: number }> = {};
  const gens = [...new Set(nodes.map((n) => n.gen))].sort((a, b) => a - b);
  const height = Math.max(...gens.map((g) => nodes.filter((n) => n.gen === g).length)) * ROW + 30;
  for (const g of gens) {
    const col = nodes.filter((n) => n.gen === g);
    if (g > 0) {
      const bary = (n: ElementDef) => (pos[n.parents![0]].y + pos[n.parents![1]].y) / 2;
      col.sort((a, b) => bary(a) - bary(b));
    }
    const step = g === 0 ? (height - 30) / col.length : Math.min(ROW * 2.4, (height - 30) / col.length);
    const top = 30 + (height - 30 - step * col.length) / 2;
    col.forEach((n, i) => { pos[n.id] = { x: g * COL + 10, y: top + i * step }; });
  }
  return { nodes, pos, height, width: gens.length * COL };
}

export function Codex({ back }: { back: () => void }) {
  const profile = useStore((s) => s.profile);
  const update = useStore((s) => s.update);
  const [sel, setSel] = useState('fire');
  const { nodes, pos, height, width } = useMemo(layout, []);
  const known = useMemo(() => new Set([...ALL_ELEMENTS.filter((e) => e.gen === 0).map((e) => e.id), ...profile.discovered]), [profile.discovered]);
  const [fresh] = useState<Set<string>>(() => {
    let seen: string[] = [];
    try { seen = JSON.parse(localStorage.getItem(SEEN_KEY) ?? '[]'); } catch { /* ignore */ }
    return new Set(useStore.getState().profile.discovered.filter((d) => !seen.includes(d)));
  });
  useEffect(() => { try { localStorage.setItem(SEEN_KEY, JSON.stringify(profile.discovered)); } catch { /* ignore */ } }, [profile.discovered]);

  const d = el(sel);
  const isKnown = known.has(sel);
  const parentsKnown = d.parents?.every((p) => known.has(p));
  const lineage = new Set<string>([sel, ...(d.parents ?? [])]);
  const usedIn = nodes.filter((n) => n.parents?.includes(sel));

  return (
    <Screen title="ELEMENTAL CODEX" sub={`${profile.discovered.length} of ${FUSION_COUNT} fusions discovered. Equip two elements and press Fusion in battle to discover more.`} onBack={back}>
      <div className="flex flex-col gap-3 lg:flex-row">
        <Panel className="max-h-[75vh] min-h-[320px] flex-1 overflow-auto !p-2">
          <svg width={width} height={height} className="select-none">
            {GEN_NAMES.map((n, i) => <text key={n} x={i * COL + 10 + W / 2} y={16} textAnchor="middle" className="font-display fill-amber-200/80 text-[11px] tracking-widest">GEN {i} · {n.toUpperCase()}</text>)}
            {nodes.flatMap((n) => (n.parents ?? []).map((p) => {
              const a = pos[p], b = pos[n.id];
              const hot = n.id === sel || p === sel;
              const vis = known.has(n.id) && known.has(p);
              if (!vis && n.id !== sel && !(n.parents!.every((q) => known.has(q)) && !n.secret)) return null;
              const x1 = a.x + W, y1 = a.y + 20, x2 = b.x, y2 = b.y + 20;
              return <path key={n.id + p} d={`M${x1},${y1} C${x1 + 40},${y1} ${x2 - 40},${y2} ${x2},${y2}`} fill="none"
                stroke={vis || hot ? el(n.id).color : '#554a80'} strokeWidth={hot || fresh.has(n.id) ? 3 : 1.2} opacity={hot ? 1 : vis ? 0.35 : 0.25}
                strokeDasharray={vis ? undefined : '4 4'} className={fresh.has(n.id) ? 'codex-link' : undefined} />;
            }))}
            {nodes.map((n) => {
              const p = pos[n.id], k = known.has(n.id);
              return (
                <g key={n.id} transform={`translate(${p.x},${p.y})`} onClick={() => setSel(n.id)} className="cursor-pointer">
                  <g className={fresh.has(n.id) ? 'codex-new' : undefined}>
                    <rect width={W} height={40} rx={20} fill={k ? '#1a1236' : '#0b0816'} stroke={sel === n.id ? '#fcd34d' : k ? n.color : '#2e2750'} strokeWidth={sel === n.id ? 2.5 : 1.3} opacity={lineage.has(n.id) || sel === n.id ? 1 : 0.92} />
                    <circle cx={20} cy={20} r={15} fill={k ? n.color : '#171230'} opacity={k ? 0.9 : 1} />
                    <text x={20} y={25} textAnchor="middle" fontSize={14} fill="#7c6fb0">{k ? n.icon : '?'}</text>
                    <text x={42} y={24} fontSize={11.5} fill={k ? '#f5f0ff' : '#5d5488'} fontWeight={600}>{k ? n.name : '? ? ?'}</text>
                  </g>
                </g>
              );
            })}
          </svg>
        </Panel>
        <Panel className="w-full overflow-y-auto lg:max-h-[75vh] lg:w-80">
          <div className="mb-2 flex items-center gap-3">
            <Gem id={sel} size={52} unknown={!isKnown} />
            <div>
              <h2 className="font-display text-xl font-black" style={{ color: isKnown ? d.color : '#8a7fc0' }}>{isKnown ? d.name : 'Unknown Element'}</h2>
              <p className="text-xs text-violet-300/70">Generation {d.gen} · {GEN_NAMES[Math.min(5, d.gen)]}</p>
            </div>
          </div>
          {d.parents && (
            <div className="mb-2 flex flex-wrap items-center gap-2 rounded-lg bg-black/40 p-2 text-sm">
              {isKnown || (parentsKnown && !d.secret)
                ? d.parents.map((p, i) => <button key={p} className="flex cursor-pointer items-center gap-1" onClick={() => setSel(p)}>{i > 0 && <span className="mr-1">+</span>}<Gem id={p} size={24} unknown={!known.has(p)} />{el(p).name}</button>)
                : <span className="text-violet-300/60">Hidden recipe. Discover its ingredients first.</span>}
            </div>
          )}
          {isKnown ? (
            <>
              <p className="mb-2 text-sm text-violet-100/90">{d.desc}</p>
              {d.status && <p className="mb-2 text-xs text-violet-300">Applies: <b className="capitalize">{d.status}</b></p>}
              <ul className="mb-2 space-y-1 text-xs">
                {d.fusion && <li className="flex justify-between gap-2"><span className="text-violet-400">Fusion</span><b className="text-amber-200">{d.fusion.name}</b></li>}
                {(['primary', 'secondary', 'special', 'ultimate'] as const).map((s) => <li key={s} className="flex justify-between gap-2"><span className="text-violet-400 capitalize">{s}</span><b>{d[s].name}</b></li>)}
              </ul>
              {(() => {
                const xp = d.styles.reduce((a, s) => a + (profile.mastery[s] ?? 0), 0) / d.styles.length;
                return (
                  <div className="mb-3">
                    <div className="flex justify-between text-xs"><span>Mastery {masteryLevel(xp)}/10</span><span className="text-emerald-300">+{masteryLevel(xp) * 3}% damage (PvE)</span></div>
                    <div className="h-1.5 rounded bg-black/60"><div className="h-full rounded bg-emerald-400" style={{ width: `${masteryProgress(xp) * 100}%` }} /></div>
                  </div>
                );
              })()}
              <div className="flex gap-2">
                {([0, 1] as const).map((i) => (
                  <Btn key={i} className={cn('!px-2 !py-1 !text-xs', profile.loadout[i] === sel && '!border-amber-300')} disabled={profile.loadout[1 - i] === sel}
                    onClick={() => update((p) => { const l: [string, string] = [...p.loadout]; l[i] = sel; p.loadout = l; })}>Equip {i ? 'Secondary' : 'Primary'}</Btn>
                ))}
              </div>
            </>
          ) : <p className="text-sm text-violet-300/60">Its nature remains a mystery{parentsKnown && !d.secret ? '. You hold both ingredients: equip them and fuse in battle!' : '.'}</p>}
          {usedIn.length > 0 && isKnown && (
            <div className="mt-3 border-t border-violet-300/15 pt-2">
              <p className="mb-1 text-xs text-violet-300">Used in {usedIn.length} recipe{usedIn.length > 1 ? 's' : ''}</p>
              <div className="flex flex-wrap gap-1">{usedIn.map((n) => <button key={n.id} className="cursor-pointer" onClick={() => setSel(n.id)} title={known.has(n.id) ? n.name : '???'}><Gem id={n.id} size={28} unknown={!known.has(n.id)} /></button>)}</div>
            </div>
          )}
        </Panel>
      </div>
    </Screen>
  );
}
