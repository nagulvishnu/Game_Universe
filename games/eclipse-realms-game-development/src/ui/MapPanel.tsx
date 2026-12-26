import { useState } from 'react';
import type { Engine } from '../game/engine';
import { CONNECTIONS, OBJECTS, REGIONS, REGION_IDS, TOWNS, passPoint, HUNT_TRAILS } from '../game/data/world';
import { BOSSES } from '../game/data/bosses';

const pc = (v: number) => `${((v + 450) / 900) * 100}%`;

export default function MapPanel({ engine }: { engine: Engine }) {
  const [url] = useState(() => { engine.computeMap(); return engine.mapImage?.toDataURL() ?? ''; });
  const [hover, setHover] = useState('Hover a marker. Click an attuned waystone ◆ to fast travel.');
  const p = engine.profile;
  const pos = engine.player.pos;
  const inArena = pos.x > 2000;
  const target = engine.mode === 'story' ? engine.quests.target() : engine.modeObj?.marker?.();
  const mark = (x: number, z: number, icon: string, label: string, cls = '', onClick?: () => void) => (
    <button key={label + x + z} onMouseEnter={() => setHover(label)} onClick={onClick}
      className={`absolute -translate-x-1/2 -translate-y-1/2 leading-none drop-shadow-[0_1px_2px_black] ${onClick ? 'cursor-pointer hover:scale-150' : 'cursor-default'} ${cls}`}
      style={{ left: pc(x), top: pc(z) }} aria-label={label}>{icon}</button>
  );
  return (
    <div className="flex flex-col items-center gap-3">
      <div className="relative aspect-square w-[min(70vh,80vw)] overflow-hidden rounded-xl border border-amber-300/40">
        <img src={url} className="absolute inset-0 h-full w-full" alt="World map of the seven regions" />
        <svg viewBox="-450 -450 900 900" className="pointer-events-none absolute inset-0 h-full w-full">
          {[-150, 150].map((v) => <g key={v} stroke="rgba(255,240,200,0.35)" strokeDasharray="6 8" strokeWidth="2"><line x1={v} y1={-450} x2={v} y2={450} /><line x1={-450} y1={v} x2={450} y2={v} /></g>)}
          {CONNECTIONS.map((c) => { const [x, z] = passPoint(c.a, c.b); return <g key={c.name}><circle cx={x} cy={z} r="6" fill="#fff3c4" stroke="#3b2a10" strokeWidth="2" /><text x={x} y={z - 9} fontSize="11" textAnchor="middle" fill="#fff6d8" stroke="#000" strokeWidth="2.5" paintOrder="stroke">{c.name}</text></g>; })}
          {REGION_IDS.map((id) => <text key={id} x={REGIONS[id].cx} y={REGIONS[id].cz - 105} fontSize="21" fontWeight="bold" textAnchor="middle" fill="#fff" stroke="#000" strokeWidth="4" paintOrder="stroke" className="title-font">{REGIONS[id].name}<tspan x={REGIONS[id].cx} dy="16" fontSize="12">Lv {REGIONS[id].level}</tspan></text>)}
        </svg>
        {REGION_IDS.map((id) => mark(TOWNS[id].x, TOWNS[id].z, '🏠', `${TOWNS[id].name} (settlement)`, 'text-base'))}
        {OBJECTS.filter((o) => o.kind === 'dungeon').map((o) => mark(o.x, o.z, '🌀', `${o.name} (dungeon)`, 'text-sm'))}
        {Object.values(BOSSES).filter((b) => !b.hidden || p.bestiary[b.id] || HUNT_TRAILS[b.id]?.every((_, i) => p.flags[`clue_${b.id}_${i}`])).map((b) => mark(b.arena[0], b.arena[1], p.bosses.includes(b.id) ? '✔️' : '💀', `${b.name} · Lv ${b.level}${p.bosses.includes(b.id) ? ' (defeated)' : ''}`, 'text-base'))}
        {OBJECTS.filter((o) => o.secret && (p.discovered.includes(o.name) || p.opened.includes(o.id))).map((o) => mark(o.x, o.z, '✨', `${o.name} (secret)`, 'text-xs'))}
        {OBJECTS.filter((o) => o.kind === 'record' && (p.records.includes(o.id) || p.discovered.includes(o.name))).map((o) => mark(o.x, o.z, '📜', o.name, 'text-xs'))}
        {OBJECTS.filter((o) => o.kind === 'waystone').map((o) => {
          const open = p.waystones.includes(o.id);
          return mark(o.x, o.z, '◆', `${o.name}${open ? ' — click to travel' : ' (not attuned)'}`, `text-xl font-bold ${open ? 'text-cyan-300' : 'text-slate-500'}`, open ? () => engine.fastTravel(o.id) : undefined);
        })}
        {target && mark(target.x, target.z, '⭐', 'Current objective', 'text-2xl animate-pulse z-10')}
        {!inArena && mark(pos.x, pos.z, '🧭', 'You are here', 'text-2xl z-20')}
      </div>
      <div className="text-sm text-amber-100">{hover}</div>
    </div>
  );
}
