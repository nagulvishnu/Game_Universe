import type { Settings } from "../types";

/** Unified keyboard, mouse, gamepad and touch input with edge detection. */
export class Input {
  private down = new Set<string>();
  private pressedSet = new Set<string>();
  private releasedSet = new Set<string>();
  private padPrev: boolean[] = [];
  lookX = 0;
  lookY = 0;
  private padMove = { x: 0, y: 0 };
  touchMove = { x: 0, y: 0 };
  usingPad = false;
  enabled = true;
  locked = false;
  onEscape: () => void = () => {};
  onLockLost: () => void = () => {};
  private cleanup: (() => void)[] = [];

  constructor(private el: HTMLElement, public settings: Settings) {
    const on = <K extends keyof WindowEventMap>(t: K, f: (e: WindowEventMap[K]) => void, opts?: AddEventListenerOptions) => {
      window.addEventListener(t, f as EventListener, opts);
      this.cleanup.push(() => window.removeEventListener(t, f as EventListener, opts));
    };
    on("keydown", (e) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA") return;
      if (e.code === "Escape") {
        this.onEscape();
        return;
      }
      if (this.enabled && (e.code === "Tab" || e.code === "Space" || e.ctrlKey || e.code.startsWith("Arrow"))) e.preventDefault();
      if (!e.repeat) this.press(e.code);
      this.usingPad = false;
    });
    on("keyup", (e) => this.release(e.code));
    on("mousedown", (e) => {
      if (!this.enabled || !(e.target instanceof HTMLCanvasElement)) return;
      if (!this.locked && !this.settings.touch) this.requestLock();
      this.press(`Mouse${e.button}`);
    });
    on("mouseup", (e) => this.release(`Mouse${e.button}`));
    on("mousemove", (e) => {
      if (!this.enabled) return;
      if (this.locked || (e.buttons & 3 && e.target instanceof HTMLCanvasElement)) {
        this.lookX += Math.max(-200, Math.min(200, e.movementX));
        this.lookY += Math.max(-200, Math.min(200, e.movementY));
      }
    });
    on("wheel", (e) => {
      if (!this.enabled || !(e.target instanceof HTMLCanvasElement)) return;
      // a wheel notch is a momentary press
      const code = e.deltaY > 0 ? "WheelDown" : "WheelUp";
      this.press(code);
      this.down.delete(code);
    }, { passive: true });
    on("contextmenu", (e) => {
      if (e.target instanceof HTMLCanvasElement) e.preventDefault();
    });
    on("blur", () => this.clear());
    const lockChange = () => {
      const was = this.locked;
      this.locked = document.pointerLockElement === this.el;
      if (was && !this.locked) this.onLockLost();
    };
    document.addEventListener("pointerlockchange", lockChange);
    this.cleanup.push(() => document.removeEventListener("pointerlockchange", lockChange));
  }

  requestLock() {
    try {
      const p = this.el.requestPointerLock() as unknown as Promise<void> | undefined;
      p?.catch?.(() => {});
    } catch {
      /* pointer lock unavailable */
    }
  }
  exitLock() {
    if (document.pointerLockElement) document.exitPointerLock();
    this.locked = false;
  }

  press(code: string) {
    if (!this.down.has(code)) this.pressedSet.add(code);
    this.down.add(code);
  }
  release(code: string) {
    if (this.down.delete(code)) this.releasedSet.add(code);
  }
  clear() {
    this.down.clear();
    this.pressedSet.clear();
    this.releasedSet.clear();
    this.touchMove = { x: 0, y: 0 };
  }

  private codes(action: string): string[] {
    const k = this.settings.keys;
    if (action === "light") return ["Mouse0", "PadX", "TouchLight"];
    if (action === "heavy") return ["Mouse2", "PadY", "TouchHeavy"];
    const out = [k[action] ?? action, `Pad:${action}`, `Touch:${action}`];
    if (action === "dodge") out.push(k.dodgeAlt);
    if (action === "lock") out.push("Mouse1");
    return out;
  }
  held(a: string) {
    return this.codes(a).some((c) => this.down.has(c));
  }
  pressed(a: string) {
    return this.codes(a).some((c) => this.pressedSet.has(c));
  }
  released(a: string) {
    return this.codes(a).some((c) => this.releasedSet.has(c));
  }
  rawPressed(code: string) {
    return this.pressedSet.has(code);
  }

  /** x = right, y = forward, length <= 1 */
  move(): { x: number; y: number } {
    let x = (this.held("right") ? 1 : 0) - (this.held("left") ? 1 : 0) + this.padMove.x + this.touchMove.x;
    let y = (this.held("forward") ? 1 : 0) - (this.held("back") ? 1 : 0) + this.padMove.y + this.touchMove.y;
    const l = Math.hypot(x, y);
    if (l > 1) {
      x /= l;
      y /= l;
    }
    return { x, y };
  }

  pollGamepad(dt: number) {
    const pad = typeof navigator !== "undefined" && navigator.getGamepads ? Array.from(navigator.getGamepads()).find((p) => p) : null;
    if (!pad) {
      this.padMove = { x: 0, y: 0 };
      return;
    }
    const dz = (v: number) => (Math.abs(v) < 0.18 ? 0 : v);
    this.padMove = { x: dz(pad.axes[0] ?? 0), y: -dz(pad.axes[1] ?? 0) };
    const rx = dz(pad.axes[2] ?? 0);
    const ry = dz(pad.axes[3] ?? 0);
    this.lookX += rx * 900 * dt;
    this.lookY += ry * 600 * dt;
    // standard mapping
    const map = ["Pad:jump", "Pad:dodge", "PadX", "PadY", "Pad:ability", "Pad:skill", "Pad:grapple", "Pad:finisher", "Pad:map", "Pad:inventory", "Pad:sprint", "Pad:lock", "Pad:heal", "Pad:restore", "Pad:vehicle", "Pad:interact"];
    pad.buttons.forEach((b, i) => {
      const is = b.pressed || b.value > 0.5;
      if (is !== !!this.padPrev[i]) {
        const code = map[i];
        if (code) {
          if (is) this.press(code);
          else this.release(code);
        }
        if (is) {
          this.usingPad = true;
          if (i === 9) this.onEscape();
        }
        this.padPrev[i] = is;
      }
    });
  }

  vibrate(strength: number, ms: number) {
    if (!this.settings.vibration || !this.usingPad) return;
    const pad = Array.from(navigator.getGamepads?.() ?? []).find((p) => p);
    const act = (pad as unknown as { vibrationActuator?: { playEffect: (t: string, o: object) => Promise<unknown> } })?.vibrationActuator;
    act?.playEffect("dual-rumble", { duration: ms, strongMagnitude: strength, weakMagnitude: strength * 0.6 }).catch(() => {});
  }

  endFrame() {
    this.pressedSet.clear();
    this.releasedSet.clear();
    this.lookX = 0;
    this.lookY = 0;
  }

  dispose() {
    this.exitLock();
    this.cleanup.forEach((f) => f());
  }
}
