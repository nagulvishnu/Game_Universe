import type { Game } from "../game/engine/game";
import type { Character } from "../game/state/character";
import { useStore } from "../game/state/store";

/** The single running game, shared with UI panels. */
export const session: { game: Game | null; pending: { char: Character; open?: "modes"; intro?: boolean } | null } = { game: null, pending: null };

export function startGame(char: Character, opts: { open?: "modes"; intro?: boolean } = {}) {
  session.pending = { char, ...opts };
  useStore.setState({ screen: "playing", panel: null, dialog: null, result: null, hud: null, toasts: [], banner: null, loading: "Shaping the world…", version: useStore.getState().version + 1 });
}
export function quitToTitle() {
  useStore.setState({ screen: "title", panel: null, dialog: null, result: null, hud: null, banner: null, toasts: [] });
}
/** Call after mutating character data from a menu. */
export function commit() {
  session.game?.player.recompute();
  useStore.getState().bump();
}
