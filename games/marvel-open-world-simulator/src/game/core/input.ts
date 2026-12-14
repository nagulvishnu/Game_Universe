// Keyboard + mouse input with configurable keybinds and pointer lock
import { DEFAULT_KEYS, type Action } from '../config';

export class Input {
  keys = new Set<string>();
  pressed = new Set<string>();
  released = new Set<string>();
  binds: Record<Action, string> = { ...DEFAULT_KEYS };
  dx = 0; dy = 0;
  lmb = false; rmb = false;
  lmbPressed = false; rmbPressed = false; lmbReleased = false; rmbReleased = false;
  locked = false;
  enabled = false;
  el: HTMLElement | null = null;
  onUnlock: (() => void) | null = null;
  private lockedAt = 0;
  private cleanup: (() => void)[] = [];

  attach(el: HTMLElement) {
    this.el = el;
    const add = <K extends keyof WindowEventMap>(t: K, f: (e: WindowEventMap[K]) => void, target: any = window) => {
      target.addEventListener(t, f as any); this.cleanup.push(() => target.removeEventListener(t, f as any));
    };
    add('keydown', (e) => {
      if (!this.enabled) return;
      if (['Tab', 'Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
      if (!e.repeat) this.pressed.add(e.code);
      this.keys.add(e.code);
    });
    add('keyup', (e) => { this.keys.delete(e.code); this.released.add(e.code); });
    add('mousedown', (e) => {
      if (!this.enabled) return;
      if (e.button === 0) { this.lmb = true; this.lmbPressed = true; }
      if (e.button === 2) { this.rmb = true; this.rmbPressed = true; }
      if (!this.locked) this.requestLock();
    }, el);
    add('mouseup', (e) => {
      if (e.button === 0) { this.lmb = false; this.lmbReleased = true; }
      if (e.button === 2) { this.rmb = false; this.rmbReleased = true; }
    });
    add('mousemove', (e) => { if (this.locked && this.enabled) { this.dx += e.movementX; this.dy += e.movementY; } });
    add('contextmenu', (e) => e.preventDefault(), el);
    add('blur', () => { this.keys.clear(); this.lmb = false; this.rmb = false; });
    document.addEventListener('pointerlockchange', this.plc);
    this.cleanup.push(() => document.removeEventListener('pointerlockchange', this.plc));
  }
  private plc = () => {
    const was = this.locked;
    this.locked = document.pointerLockElement === this.el;
    if (was && !this.locked && performance.now() - this.lockedAt > 400) this.onUnlock?.();
  };
  requestLock() {
    try { const p: any = this.el?.requestPointerLock(); if (p && p.catch) p.catch(() => { /* denied */ }); this.lockedAt = performance.now(); } catch { /* unsupported */ }
  }
  exitLock() { if (document.pointerLockElement) document.exitPointerLock(); this.locked = false; }
  down(a: Action) { return this.keys.has(this.binds[a]); }
  hit(a: Action) { return this.pressed.has(this.binds[a]); }
  up(a: Action) { return this.released.has(this.binds[a]); }
  rawDown(code: string) { return this.keys.has(code); }
  rawHit(code: string) { return this.pressed.has(code); }
  endFrame() {
    this.pressed.clear(); this.released.clear();
    this.dx = 0; this.dy = 0;
    this.lmbPressed = this.rmbPressed = this.lmbReleased = this.rmbReleased = false;
  }
  clearAll() { this.keys.clear(); this.lmb = this.rmb = false; this.endFrame(); }
  dispose() { this.cleanup.forEach((f) => f()); this.cleanup = []; }
}
