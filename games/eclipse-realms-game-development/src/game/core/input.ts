export const DEFAULT_BINDINGS = {
  forward: 'KeyW', back: 'KeyS', left: 'KeyA', right: 'KeyD',
  jump: 'Space', sprint: 'ShiftLeft', walk: 'CapsLock', dodge: 'ControlLeft', dive: 'KeyC', guard: 'KeyV',
  light: 'Mouse0', heavy: 'Mouse2', ability: 'KeyQ', skill1: 'KeyE', skill2: 'KeyR', ultimate: 'KeyF',
  interact: 'KeyG', potion: 'KeyH', mount: 'KeyT', lock: 'Tab', elementPrev: 'KeyZ', elementNext: 'KeyX',
  weapon1: 'Digit1', weapon2: 'Digit2', weapon3: 'Digit3', weapon4: 'Digit4', weapon5: 'Digit5', weapon6: 'Digit6', weapon7: 'Digit7',
  map: 'KeyM', inventory: 'KeyI', journal: 'KeyJ', skills: 'KeyK', bestiary: 'KeyB',
};
export type Action = keyof typeof DEFAULT_BINDINGS;
export type Bindings = Record<Action, string>;

export const keyLabel = (code: string) =>
  code.replace('Key', '').replace('Digit', '').replace('Mouse0', 'LMB').replace('Mouse2', 'RMB').replace('Mouse1', 'MMB').replace('Left', '').replace('Control', 'Ctrl');

export class Input {
  held = new Set<string>();
  private pressedSet = new Set<string>();
  private releasedSet = new Set<string>();
  dx = 0;
  dy = 0;
  wheel = 0;
  enabled = false;
  locked = false;
  bindings: Bindings;
  onUiKey: (code: string) => void = () => {};
  private cleanup: (() => void)[] = [];
  private el: HTMLElement;

  constructor(el: HTMLElement, bindings: Bindings) {
    this.el = el;
    this.bindings = bindings;
    const on = <K extends keyof WindowEventMap>(t: EventTarget, type: K, fn: (e: WindowEventMap[K]) => void, opts?: AddEventListenerOptions) => {
      t.addEventListener(type, fn as EventListener, opts);
      this.cleanup.push(() => t.removeEventListener(type, fn as EventListener, opts));
    };
    on(window, 'keydown', (e) => {
      if (e.target instanceof HTMLInputElement) return;
      if (e.code === 'Tab' || e.code === 'Space' || (e.ctrlKey && this.enabled) || e.code.startsWith('Arrow')) e.preventDefault();
      if (!e.repeat) {
        this.onUiKey(e.code);
        if (this.enabled) this.pressedSet.add(e.code);
      }
      this.held.add(e.code);
    });
    on(window, 'keyup', (e) => {
      this.held.delete(e.code);
      if (this.enabled) this.releasedSet.add(e.code);
    });
    on(el, 'mousedown', (e) => {
      if (!this.enabled) return;
      if (!this.locked) this.requestLock();
      const code = `Mouse${e.button}`;
      this.held.add(code);
      this.pressedSet.add(code);
      e.preventDefault();
    });
    on(window, 'mouseup', (e) => {
      const code = `Mouse${e.button}`;
      if (this.held.delete(code)) this.releasedSet.add(code);
    });
    on(window, 'mousemove', (e) => {
      // Without pointer lock (e.g. embedded previews) dragging rotates the camera.
      if (this.locked || (e.buttons && this.enabled)) {
        this.dx += e.movementX;
        this.dy += e.movementY;
      }
    });
    on(el, 'wheel', (e) => { this.wheel += Math.sign(e.deltaY); }, { passive: true });
    on(el, 'contextmenu', (e) => e.preventDefault());
    on(document, 'pointerlockchange' as keyof WindowEventMap, () => {
      this.locked = document.pointerLockElement === this.el;
    });
    on(window, 'blur', () => this.held.clear());
  }

  requestLock() {
    try {
      const r = this.el.requestPointerLock?.() as unknown as Promise<void> | undefined;
      r?.catch?.(() => {});
    } catch {
      /* pointer lock unavailable: drag to look */
    }
  }

  releaseLock() {
    if (document.pointerLockElement) document.exitPointerLock();
  }

  private match(set: Set<string>, a: Action) {
    const code = this.bindings[a];
    if (set.has(code)) return true;
    if (a === 'dodge' && set.has('ControlRight')) return true;
    if (a === 'sprint' && set.has('ShiftRight')) return true;
    return false;
  }
  down(a: Action) { return this.match(this.held, a); }
  pressed(a: Action) { return this.match(this.pressedSet, a); }
  released(a: Action) { return this.match(this.releasedSet, a); }
  /** Virtual press, used by on-screen buttons and tests. */
  tap(a: Action) { this.pressedSet.add(this.bindings[a]); }

  endFrame() {
    this.pressedSet.clear();
    this.releasedSet.clear();
    this.dx = this.dy = this.wheel = 0;
  }

  dispose() {
    this.cleanup.forEach((f) => f());
    this.releaseLock();
  }
}
