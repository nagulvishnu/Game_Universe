export const CONTROL_ACTIONS = [
  ['KeyW', 'Accelerate / forward'], ['KeyS', 'Brake / reverse'], ['KeyA', 'Steer left'], ['KeyD', 'Steer right'],
  ['Space', 'Nitro boost'], ['ShiftLeft', 'Sprint'], ['KeyE', 'Interact / mount'], ['KeyH', 'Horn'],
  ['KeyC', 'Camera'], ['KeyL', 'Headlights'], ['KeyY', 'Accept offer'], ['KeyN', 'Decline offer'], ['KeyZ', 'Left indicator'], ['KeyX', 'Right indicator'],
] as const;
export function canonicalKey(code: string, bindings: Record<string, string>): string {
  const bound = Object.entries(bindings).find(([, value]) => value === code);
  if (bound) return bound[0];
  if (bindings[code] && bindings[code] !== code) return '';
  return code;
}
export function bindKey(bindings: Record<string, string>, action: string, code: string): string | null {
  if (!/^(Key[A-Z]|Digit[0-9]|Space|Shift(Left|Right))$/.test(code)) return 'Use a letter, number, Space or Shift.';
  if (['KeyF', 'KeyM'].includes(code)) return 'F (phone) and M (map) are reserved. Escape always pauses.';
  if (CONTROL_ACTIONS.some(([key]) => key !== action && (bindings[key] ?? key) === code)) return 'That key is already in use. Reassign the other action first.';
  return null;
}
export function gamepadKeys(p: Pick<Gamepad, 'axes' | 'buttons'>): string[] {
  const pressed = (i: number) => !!p.buttons[i]?.pressed;
  const x = p.axes[0] ?? 0, y = p.axes[1] ?? 0;
  return [x < -0.25 || pressed(14) ? 'KeyA' : '', x > 0.25 || pressed(15) ? 'KeyD' : '', y < -0.25 || pressed(7) || pressed(12) ? 'KeyW' : '', y > 0.25 || pressed(6) || pressed(13) ? 'KeyS' : '', pressed(0) ? 'KeyE' : '', pressed(1) ? 'Space' : '', pressed(2) ? 'KeyH' : '', pressed(3) ? 'KeyC' : '', pressed(4) ? 'KeyY' : '', pressed(5) ? 'KeyN' : '', pressed(9) ? 'Escape' : '', pressed(8) ? 'KeyM' : ''].filter(Boolean);
}
