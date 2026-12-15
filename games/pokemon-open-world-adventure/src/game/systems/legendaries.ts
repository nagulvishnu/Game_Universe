import { rt } from '../rt';
import { useGame } from '../store';
import { LEGENDARIES, LEGENDARY_BY_ID, type LegendaryEncounter } from '../data/legendaries';
import { spawnBoss } from './boss';
import { later } from './combat';
import { fx } from './fx';
import { sfx } from './audio';

export function nearbyLegendary() {
  const p = rt.player; if (!p) return null;
  let best: { def: LegendaryEncounter; distance: number } | null = null;
  for (const def of LEGENDARIES) {
    if (def.y !== undefined && Math.abs(p.pos.y - def.y) > 18) continue;
    const d = Math.hypot(p.pos.x - def.x, p.pos.z - def.z);
    if (d < 9 && (!best || d < best.distance)) best = { def, distance: d };
  }
  return best;
}

export function tryLegendary(def: LegendaryEncounter): boolean {
  const gs = useGame.getState();
  if (gs.flags['legend_seen_' + def.id] || gs.bossesDone.includes(def.boss)) {
    gs.notify(def.name + ' has already been encountered.', 'info'); return false;
  }
  if (!gs.flags[def.condition]) {
    gs.notify('The shrine is silent. ' + def.conditionText + ' first.', 'warn'); return false;
  }
  const b = spawnBoss(def.boss);
  if (!b) { gs.notify('The guardian cannot appear right now.', 'warn'); return false; }
  if (def.y !== undefined) { b.pos.y = def.y; b.ai.home.y = def.y; if (b.boss) b.boss.arena.y = def.y; }
  gs.setFlag('legend_seen_' + def.id);
  gs.emit('legendary', def.id);
  rt.lockInput = true;
  useGame.setState({ letterbox: true, flashWhite: 0.7 });
  rt.slowT = 0.5; rt.cam.shake = 0.8; sfx('roar', 1, b.pos);
  fx.burst(b.pos.clone().setY(b.pos.y + 1), '#ffffff', 60, 12, 0.6, 1.6, 0, 4);
  fx.ring(b.pos.x, b.pos.y + 0.3, b.pos.z, '#ffe04a', 10, 1.1);
  gs.showBanner(def.name, 'Legendary Pokémon appears!');
  later(1.2, () => { rt.lockInput = false; useGame.setState({ letterbox: false }); });
  return true;
}

export function legendaryDefeated(id: string) {
  const def = LEGENDARY_BY_ID[id]; if (!def) return;
  const gs = useGame.getState();
  if (gs.flags['legend_done_' + id]) return;
  gs.setFlag('legend_done_' + id); gs.addItem(def.reward.item, def.reward.n);
  gs.notify(def.name + ' has been calmed. You may capture it or leave it in peace.', 'evo');
}
