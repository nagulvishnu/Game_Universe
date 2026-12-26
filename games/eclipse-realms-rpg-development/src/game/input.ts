export class Input {
  private down = new Set<string>();
  private edges = new Set<string>();
  private ups = new Set<string>();
  dx = 0;
  dy = 0;
  wheel = 0;
  private dragging = false;
  private off: (() => void)[] = [];
  onLockLost: (() => void) | null = null;
  private wasLocked = false;

  constructor(private el: HTMLElement) {
    const on = <K extends keyof WindowEventMap>(t: Window | HTMLElement, type: K, fn: (e: WindowEventMap[K]) => void, opts?: AddEventListenerOptions) => {
      t.addEventListener(type, fn as EventListener, opts);
      this.off.push(() => t.removeEventListener(type, fn as EventListener));
    };
    on(window, "keydown", (e) => {
      if (e.code === "Tab" || e.code === "Space" || e.code.startsWith("Arrow")) e.preventDefault();
      if (e.repeat) return;
      this.down.add(e.code);
      this.edges.add(e.code);
    });
    on(window, "keyup", (e) => {
      this.down.delete(e.code);
      this.ups.add(e.code);
    });
    on(window, "blur", () => this.down.clear());
    const lockChange = () => {
      const locked = document.pointerLockElement === el;
      if (this.wasLocked && !locked) this.onLockLost?.();
      this.wasLocked = locked;
    };
    document.addEventListener("pointerlockchange", lockChange);
    this.off.push(() => document.removeEventListener("pointerlockchange", lockChange));
    on(el, "mousedown", (e) => {
      e.preventDefault();
      if (document.pointerLockElement !== el) {
        this.dragging = true;
        try {
          const r = el.requestPointerLock() as unknown as Promise<void> | undefined;
          r?.catch?.(() => {});
        } catch {
          /* pointer lock unavailable: drag to look */
        }
      }
      this.down.add(`Mouse${e.button}`);
      this.edges.add(`Mouse${e.button}`);
    });
    on(window, "mouseup", (e) => {
      this.dragging = false;
      this.down.delete(`Mouse${e.button}`);
      this.ups.add(`Mouse${e.button}`);
    });
    on(window, "mousemove", (e) => {
      if (document.pointerLockElement === el || this.dragging) {
        this.dx += e.movementX;
        this.dy += e.movementY;
      }
    });
    on(el, "wheel", (e) => {
      this.wheel += Math.sign(e.deltaY);
    }, { passive: true });
    on(el, "contextmenu", (e) => e.preventDefault());
  }

  held(c: string) {
    return this.down.has(c);
  }
  pressed(c: string) {
    return this.edges.has(c);
  }
  released(c: string) {
    return this.ups.has(c);
  }
  endFrame() {
    this.edges.clear();
    this.ups.clear();
    this.dx = this.dy = this.wheel = 0;
  }
  releasePointer() {
    if (document.pointerLockElement === this.el) document.exitPointerLock();
  }
  clear() {
    this.down.clear();
    this.endFrame();
  }
  dispose() {
    this.off.forEach((f) => f());
    this.releasePointer();
  }
}
