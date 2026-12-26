import { settings } from "../state/settings";

export class Input {
  down = new Set<string>();
  pressed = new Set<string>();
  released = new Set<string>();
  mouse = { dx: 0, dy: 0, wheel: 0 };
  dragging = false;
  private off: (() => void)[] = [];

  constructor(private canvas: HTMLCanvasElement, private onKey: (code: string) => void, private isBlocked: () => boolean) {
    const on = <K extends keyof WindowEventMap>(t: EventTarget, e: K, fn: (ev: WindowEventMap[K]) => void, opts?: AddEventListenerOptions) => {
      t.addEventListener(e, fn as EventListener, opts);
      this.off.push(() => t.removeEventListener(e, fn as EventListener, opts));
    };
    on(window, "keydown", (e) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
      if (["Tab", "Space", "ControlLeft", "AltLeft"].includes(e.code) || (e.ctrlKey && ["KeyW", "KeyS", "KeyD", "KeyR", "KeyF", "KeyG"].includes(e.code))) e.preventDefault();
      if (!e.repeat) { this.onKey(e.code); if (!this.isBlocked()) { this.down.add(e.code); this.pressed.add(e.code); } }
    });
    on(window, "keyup", (e) => { this.down.delete(e.code); this.released.add(e.code); });
    on(canvas, "mousedown", (e) => {
      if (this.isBlocked()) return;
      // first click captures the mouse; attacks register once captured (or when capture is unavailable)
      if (document.pointerLockElement !== canvas) { this.lock(); if (e.button === 0) { this.dragging = true; } }
      const c = "Mouse" + e.button;
      this.down.add(c); this.pressed.add(c);
    });
    on(window, "mouseup", (e) => { const c = "Mouse" + e.button; this.down.delete(c); this.released.add(c); this.dragging = false; });
    on(window, "mousemove", (e) => {
      if (document.pointerLockElement === canvas || this.dragging || (e.buttons & 4) !== 0) { this.mouse.dx += e.movementX; this.mouse.dy += e.movementY; }
    });
    on(canvas, "wheel", (e) => { this.mouse.wheel += Math.sign(e.deltaY); }, { passive: true });
    on(canvas, "contextmenu", (e) => e.preventDefault());
    on(window, "blur", () => this.down.clear());
  }
  lock() {
    try { const p = this.canvas.requestPointerLock() as unknown as Promise<void> | undefined; p?.catch?.(() => {}); } catch { /* drag-look fallback */ }
  }
  unlock() { if (document.pointerLockElement) document.exitPointerLock(); this.down.clear(); }
  key(action: string) { return this.down.has(settings.keys[action]); }
  hit(action: string) { return this.pressed.has(settings.keys[action]); }
  endFrame() { this.pressed.clear(); this.released.clear(); this.mouse.dx = this.mouse.dy = this.mouse.wheel = 0; }
  dispose() { this.off.forEach((f) => f()); this.unlock(); }
}
