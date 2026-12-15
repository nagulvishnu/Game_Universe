import { rt } from '../rt';
import { useGame } from '../store';
import { CHALLENGES, CHALLENGE_BY_ID, type BattleChallenge } from '../data/challenges';
import { makeCreature } from './ents';
import { fx } from './fx';
import { sfx } from './audio';

export function nearbyChallenge() {
  const p = rt.player; if (!p || rt.interior || rt.cave || rt.underwaterZone) return null;
  let best: { def: BattleChallenge; distance: number } | null = null;
  for (const def of CHALLENGES) {
    const d = Math.hypot(p.pos.x - def.x, p.pos.z - def.z);
    if (d < 6 && (!best || d < best.distance)) best = { def, distance: d };
  }
  return best;
}

export function startChallenge(def: BattleChallenge): boolean {
  const gs = useGame.getState();
  if (gs.flags['challenge_' + def.id]) { gs.notify('You have already won this challenge.', 'info'); return false; }
  if (rt.challenge) { gs.notify('Finish the current challenge first.', 'warn'); return false; }
  const p = rt.player!;
  const e = makeCreature(def.opponent, def.level, { pos: p.pos.clone(), kind: 'wild', team: 'order' });
  e.rid = 'challenge:' + def.id; e.ai.aggro = true; e.ai.target = p;
  e.name = def.name + ' - ' + e.name;
  rt.challenge = { id: def.id, remaining: 1 };
  sfx('roar', 1, p.pos);
  fx.ring(p.pos.x, p.pos.y + 0.2, p.pos.z, '#ff8a3a', 5, 0.7);
  gs.showBanner(def.name, def.desc);
  gs.notify('Challenge started!', 'quest');
  return true;
}

export function completeChallenge(id: string) {
  const def = CHALLENGE_BY_ID[id]; if (!def) return;
  const gs = useGame.getState();
  if (gs.flags['challenge_' + id]) return;
  gs.setFlag('challenge_' + id); gs.emit('challenge', id);
  gs.addItem(def.reward.item, def.reward.n);
  useGame.setState({ coins: useGame.getState().coins + def.reward.coins });
  gs.notify(def.name + ' won! +' + def.reward.coins + ' coins', 'quest');
  rt.challenge = null;
}
