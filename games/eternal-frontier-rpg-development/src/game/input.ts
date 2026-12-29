export type TouchPreference = "auto" | "on" | "off";
export type TouchAction = "attack" | "heavy" | "block" | "dodge" | "jump" | "interact" | "potion" | "sprint" | "crouch" | "dive" | "horse" | "griffin" | "boat" | "zephyrSummon" | "zephyrMount" | "zephyr1" | "zephyr2" | "zephyr3" | "skill1" | "skill2" | "skill3" | "skill4";

export const TOUCH_HELD = new Set<TouchAction>(["attack", "block", "sprint", "jump", "dive"]);

export function keyLabel(code?: string) {
  if (!code) return "—";
  if (code === "ShiftLeft" || code === "ShiftRight") return "Shift";
  if (code === "ControlLeft" || code === "ControlRight") return "Ctrl";
  if (code === "AltLeft" || code === "AltRight") return "Alt";
  if (code.startsWith("Arrow")) return code.slice(5);
  return code.replace(/^(Key|Digit)/, "");
}

export interface Stick { x: number; y: number }

export function touchControlsEnabled(preference: TouchPreference = "auto", automatic = false) {
  return preference === "on" || (preference === "auto" && automatic);
}

/** Screen-space joystick: x is right, y is down; the outer edge is full speed. */
export function joystickVector(dx: number, dy: number, radius: number, deadZone = 0.12): Stick {
  if (!Number.isFinite(dx) || !Number.isFinite(dy) || !Number.isFinite(radius) || radius <= 0) return { x: 0, y: 0 };
  const distance = Math.hypot(dx, dy);
  if (distance <= radius * deadZone) return { x: 0, y: 0 };
  const factor = Math.min(1, distance / radius) / distance;
  return { x: dx * factor, y: dy * factor };
}

/** Combine digital keyboard input with the analog stick without doubling diagonal speed. */
export function movementInput(keyX: number, keyY: number, stick: Stick): Stick {
  const x = keyX || stick.x, y = keyY || stick.y;
  const length = Math.hypot(x, y);
  return length > 1 ? { x: x / length, y: y / length } : { x, y };
}

export function cameraDelta(dx: number, dy: number, sensitivity = 1) {
  const scale = 0.0045 * (Number.isFinite(sensitivity) ? Math.max(0.3, Math.min(2.5, sensitivity)) : 1);
  return { yaw: Number.isFinite(dx) ? -dx * scale : 0, pitch: Number.isFinite(dy) ? dy * scale : 0 };
}

export function zoomDistance(current: number, previous: number, next: number) {
  if (!Number.isFinite(current) || !Number.isFinite(previous) || !Number.isFinite(next) || previous <= 0 || next <= 0) return current;
  return Math.max(3, Math.min(16, current * previous / next));
}
