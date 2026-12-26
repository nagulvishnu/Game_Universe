/* Centralised keyboard input with independent, rebindable controls per player. */
export type Action = 'up' | 'down' | 'left' | 'right' | 'primary' | 'secondary' | 'fusion' | 'special' | 'dodge' | 'ultimate';
export type Bindings = Record<Action, string>;

export const ACTIONS: { id: Action; label: string }[] = [
  { id: 'up', label: 'Move Forward' }, { id: 'left', label: 'Move Left' }, { id: 'down', label: 'Move Back' }, { id: 'right', label: 'Move Right' },
  { id: 'primary', label: 'Primary Attack' }, { id: 'secondary', label: 'Secondary Attack' }, { id: 'fusion', label: 'Fusion' },
  { id: 'special', label: 'Special' }, { id: 'dodge', label: 'Dodge' }, { id: 'ultimate', label: 'Ultimate' },
];

export const DEFAULT_BINDINGS: [Bindings, Bindings] = [
  { up: 'KeyW', left: 'KeyA', down: 'KeyS', right: 'KeyD', primary: 'KeyF', secondary: 'KeyG', fusion: 'KeyR', special: 'KeyQ', dodge: 'KeyE', ultimate: 'KeyT' },
  { up: 'ArrowUp', left: 'ArrowLeft', down: 'ArrowDown', right: 'ArrowRight', primary: 'KeyK', secondary: 'KeyL', fusion: 'KeyO', special: 'KeyI', dodge: 'KeyP', ultimate: 'KeyU' },
];

export const keyLabel = (code: string) =>
  code.replace(/^Key/, '').replace(/^Digit/, '').replace(/^Arrow(Up)$/, '↑').replace(/^Arrow(Down)$/, '↓')
    .replace(/^Arrow(Left)$/, '←').replace(/^Arrow(Right)$/, '→').replace(/^Numpad/, 'Num ');

class InputManager {
  bindings: [Bindings, Bindings] = [{ ...DEFAULT_BINDINGS[0] }, { ...DEFAULT_BINDINGS[1] }];
  held = new Set<string>();
  /* edge buffers so very short taps are never lost between frames */
  private pressed = new Set<string>();
  private released = new Set<string>();
  private listeners = new Set<(code: string) => void>();
  private attached = false;

  attach() {
    if (this.attached) return;
    this.attached = true;
    window.addEventListener('keydown', (e) => {
      const bound = this.bindings.some((b) => Object.values(b).includes(e.code));
      if (bound || e.code === 'Space') {
        const tag = (e.target as HTMLElement)?.tagName;
        if (tag !== 'INPUT' && tag !== 'SELECT') e.preventDefault();
      }
      if (!e.repeat) {
        this.held.add(e.code);
        this.pressed.add(e.code);
        this.listeners.forEach((l) => l(e.code));
      }
    });
    window.addEventListener('keyup', (e) => {
      if (this.held.delete(e.code)) this.released.add(e.code);
    });
    window.addEventListener('blur', () => this.clear());
  }
  onPress(fn: (code: string) => void) { this.listeners.add(fn); return () => { this.listeners.delete(fn); }; }
  isHeld(p: number, a: Action) { return this.held.has(this.bindings[p][a]); }
  wasPressed(p: number, a: Action) { return this.pressed.has(this.bindings[p][a]); }
  wasReleased(p: number, a: Action) { return this.released.has(this.bindings[p][a]); }
  endFrame() { this.pressed.clear(); this.released.clear(); }
  clear() { this.held.forEach((c) => this.released.add(c)); this.held.clear(); this.pressed.clear(); }
}

export const input = new InputManager();
