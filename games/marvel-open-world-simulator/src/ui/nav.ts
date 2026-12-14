import { useUI } from '../game/store';
import { getEngine } from './portraits';

export function resume() { useUI.getState().go('playing'); getEngine()?.input.requestLock(); }
export function back() {
  const ui = useUI.getState(); const from = ui.from;
  if (from === 'playing') resume(); else ui.go(from === 'pause' ? 'pause' : 'menu');
}
export const inGame = () => getEngine()?.mode === 'game';
