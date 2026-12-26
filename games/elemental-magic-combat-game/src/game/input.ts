import type { Intent } from "./types";
import { ACTIONS, useStore } from "./store";
import type { Action } from "./store";

/** Centralized keyboard manager with independent per-player bindings. */
class InputManager {
  down = new Set<string>();
  pressed = new Set<string>();
  released = new Set<string>();
  capture: ((code: string) => void) | null = null;
  attached = false;
  onPause: (() => void) | null = null;

  private keydown = (e: KeyboardEvent) => {
    if (this.capture) {
      e.preventDefault();
      const cb = this.capture; this.capture = null; cb(e.code); return;
    }
    if (e.code === "Escape" && !e.repeat) this.onPause?.();
    if (this.isBound(e.code)) e.preventDefault();
    if (e.repeat) return;
    if (!this.down.has(e.code)) this.pressed.add(e.code);
    this.down.add(e.code);
  };
  private keyup = (e: KeyboardEvent) => {
    if (this.isBound(e.code)) e.preventDefault();
    this.down.delete(e.code);
    this.released.add(e.code);
  };
  private blur = () => { this.down.clear(); };

  isBound(code: string) {
    const b = useStore.getState().profile.settings.bindings;
    return ACTIONS.some((a) => b[0][a] === code || b[1][a] === code) || code.startsWith("Arrow") || code === "Space";
  }
  attach() {
    if (this.attached) return;
    this.attached = true;
    window.addEventListener("keydown", this.keydown);
    window.addEventListener("keyup", this.keyup);
    window.addEventListener("blur", this.blur);
  }
  detach() {
    this.attached = false;
    window.removeEventListener("keydown", this.keydown);
    window.removeEventListener("keyup", this.keyup);
    window.removeEventListener("blur", this.blur);
    this.down.clear(); this.pressed.clear(); this.released.clear();
  }
  endFrame() { this.pressed.clear(); this.released.clear(); }

  key(player: number, a: Action) { return useStore.getState().profile.settings.bindings[player][a]; }
  isDown(player: number, a: Action) { return this.down.has(this.key(player, a)); }
  wasPressed(player: number, a: Action) { return this.pressed.has(this.key(player, a)); }
  wasReleased(player: number, a: Action) { return this.released.has(this.key(player, a)); }

  /** Build an intent using a camera-forward vector so movement is camera-relative. */
  intent(player: number, fx: number, fz: number): Intent {
    let f = 0, r = 0;
    if (this.isDown(player, "up")) f += 1;
    if (this.isDown(player, "down")) f -= 1;
    if (this.isDown(player, "right")) r += 1;
    if (this.isDown(player, "left")) r -= 1;
    const rx = -fz, rz = fx;
    let mx = fx * f + rx * r, mz = fz * f + rz * r;
    const l = Math.hypot(mx, mz);
    if (l > 1) { mx /= l; mz /= l; }
    const atk = (a: Action) => ({ pressed: this.wasPressed(player, a), held: this.isDown(player, a), released: this.wasReleased(player, a) });
    return {
      mx, mz,
      jump: this.wasPressed(player, "jump"),
      dodge: this.wasPressed(player, "dodge"),
      atk: [atk("primary"), atk("secondary")],
      special: this.wasPressed(player, "special"),
      fusion: this.wasPressed(player, "fusion"),
      ultimate: this.wasPressed(player, "ultimate"),
    };
  }
  held(): string[] { return Array.from(this.down); }
}

export const input = new InputManager();

export function keyLabel(code: string) {
  return code.replace("Key", "").replace("Arrow", "↕").replace("ArrowUp", "↑").replace("Space", "SPACE").replace("Digit", "");
}
export function niceKey(code: string) {
  if (code === "ArrowUp") return "↑";
  if (code === "ArrowDown") return "↓";
  if (code === "ArrowLeft") return "←";
  if (code === "ArrowRight") return "→";
  return keyLabel(code);
}
