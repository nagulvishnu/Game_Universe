import * as THREE from 'three';
import { rt } from '../rt';
import { useGame } from '../store';
import { PUZZLES, PUZZLE_BY_ID, type PuzzleDef } from '../data/puzzles';
import { fx } from './fx';
import { sfx } from './audio';

const flag = (p: string, i: number) => 'puzzle_' + p + '_' + i;
export const isPuzzleComplete = (id: string) => !!useGame.getState().flags['puzzle_' + id];

export function puzzleProgress(id: string): number {
  const p = PUZZLE_BY_ID[id]; if (!p) return 0;
  const gs = useGame.getState(); let n = 0;
  for (let i = 0; i < p.switches.length; i++) if (!gs.flags[flag(id, i)]) break; else n++;
  return n;
}

export function activateSwitch(p: PuzzleDef, index: number): boolean {
  const gs = useGame.getState();
  if (isPuzzleComplete(p.id)) { gs.notify(p.name + ' is already active.', 'info'); return false; }
  const progress = puzzleProgress(p.id);
  if (index !== progress) {
    for (let i = 0; i < p.switches.length; i++) if (gs.flags[flag(p.id, i)]) { useGame.setState({ flags: { ...useGame.getState().flags, [flag(p.id, i)]: false } }); }
    gs.notify('The seals reset. ' + p.clue, 'warn');
    sfx('hit', 0.8, rt.player?.pos);
    return false;
  }
  useGame.setState({ flags: { ...useGame.getState().flags, [flag(p.id, index)]: true } });
  sfx('pick', 1 + index * 0.1, rt.player?.pos);
  const s = p.switches[index];
  fx.ring(s.x, 0.3, s.z, p.color, 3, 0.6);
  fx.burst(new THREE.Vector3().set(s.x, 1, s.z), p.color, 16, 5, 0.35, 0.8, 0, 3);
  gs.notify(p.switches[index].label + ' activated (' + (index + 1) + '/' + p.switches.length + ')', 'quest');
  if (puzzleProgress(p.id) === p.switches.length) {
    useGame.setState({ flags: { ...useGame.getState().flags, ['puzzle_' + p.id]: true } });
    gs.addItem(p.reward.item, p.reward.n);
    useGame.setState({ coins: useGame.getState().coins + p.reward.coins });
    gs.emit('puzzle', p.id);
    gs.showBanner(p.name + ' Solved', '+ ' + p.reward.n + ' ' + p.reward.item);
    sfx('quest', 1, rt.player?.pos);
  }
  return true;
}

export function nearbyPuzzleSwitch(): { puzzle: PuzzleDef; index: number; distance: number } | null {
  const p = rt.player; if (!p || rt.cave || rt.interior || rt.underwaterZone) return null;
  let best: { puzzle: PuzzleDef; index: number; distance: number } | null = null;
  for (const puzzle of PUZZLES) {
    if (isPuzzleComplete(puzzle.id)) continue;
    for (let i = 0; i < puzzle.switches.length; i++) {
      if (useGame.getState().flags[flag(puzzle.id, i)]) continue;
      const s = puzzle.switches[i], d = Math.hypot(p.pos.x - s.x, p.pos.z - s.z);
      if (d < 5 && (!best || d < best.distance)) best = { puzzle, index: i, distance: d };
    }
  }
  return best;
}
