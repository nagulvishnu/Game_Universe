/* Keyboard + mouse input with pointer lock and a graceful fallback when it is unavailable. */

export class Input {
  keys = new Set<string>();
  private pressed = new Set<string>();
  mouseDX = 0;
  mouseDY = 0;
  wheel = 0;
  locked = false;
  enabled = false;
  private el: HTMLElement;
  onEscape: () => void = () => {};
  private cleanups: (() => void)[] = [];

  constructor(el: HTMLElement) {
    this.el = el;
    const on = <K extends keyof WindowEventMap>(target: Window | Document | HTMLElement, type: K | string, fn: (e: never) => void, opts?: AddEventListenerOptions) => {
      target.addEventListener(type, fn as EventListener, opts);
      this.cleanups.push(() => target.removeEventListener(type, fn as EventListener, opts));
    };

    on(window, 'keydown', (e: KeyboardEvent) => {
      if (e.code === 'Escape' || e.code === 'KeyP') {
        if (!e.repeat) this.onEscape();
        return;
      }
      if (!this.enabled) return;
      if (e.code === 'Tab' || e.code === 'Space' || e.ctrlKey || e.code.startsWith('Arrow') || e.code === 'AltLeft') e.preventDefault();
      this.keys.add(e.code);
      if (!e.repeat) this.pressed.add(e.code);
    });
    on(window, 'keyup', (e: KeyboardEvent) => this.keys.delete(e.code));
    on(window, 'blur', () => this.keys.clear());
    on(el, 'mousedown', (e: MouseEvent) => {
      if (!this.enabled) return;
      e.preventDefault();
      if (!this.locked) this.lock();
      const k = `Mouse${e.button}`;
      this.keys.add(k);
      this.pressed.add(k);
    });
    on(window, 'mouseup', (e: MouseEvent) => this.keys.delete(`Mouse${e.button}`));
    on(window, 'contextmenu', (e: Event) => e.preventDefault());
    on(window, 'mousemove', (e: MouseEvent) => {
      if (!this.enabled) return;
      // Without pointer lock, moving over the game view still steers the camera.
      if (this.locked || e.target === this.el) {
        this.mouseDX += Math.max(-200, Math.min(200, e.movementX || 0));
        this.mouseDY += Math.max(-200, Math.min(200, e.movementY || 0));
      }
    });
    on(window, 'wheel', (e: WheelEvent) => {
      if (this.enabled) this.wheel += Math.sign(e.deltaY);
    });
    on(document, 'pointerlockchange', () => {
      const was = this.locked;
      this.locked = document.pointerLockElement === this.el;
      if (was && !this.locked && this.enabled) this.onEscape();
    });
    on(window, 'beforeunload', (e: BeforeUnloadEvent) => {
      // Guards against Ctrl+W closing the tab mid-fight.
      if (this.enabled) e.preventDefault();
    });
  }

  lock() {
    try {
      const r = this.el.requestPointerLock?.() as unknown as Promise<void> | undefined;
      r?.catch?.(() => {});
    } catch {
      /* not allowed in this frame */
    }
  }

  unlock() {
    if (document.pointerLockElement) document.exitPointerLock();
  }

  setEnabled(v: boolean) {
    this.enabled = v;
    this.keys.clear();
    this.pressed.clear();
    this.mouseDX = this.mouseDY = this.wheel = 0;
    if (!v) {
      this.locked = false;
      this.unlock();
    }
  }

  down(code: string) {
    return this.keys.has(code);
  }

  /** consumes a press event */
  hit(...codes: string[]) {
    let r = false;
    for (const c of codes) if (this.pressed.delete(c)) r = true;
    return r;
  }

  endFrame() {
    this.pressed.clear();
    this.mouseDX = this.mouseDY = this.wheel = 0;
  }

  dispose() {
    this.cleanups.forEach((c) => c());
    this.unlock();
  }
}
