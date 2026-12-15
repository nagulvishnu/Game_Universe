import type { Ent } from '../rt';
import type { Move } from '../data/moves';
import { battleLook } from '../data/presentation';
import { fx } from './fx';

/** Short anticipation/readability cues, using existing bounded effect pools.
 * No timers, targets or damage changes; an accepted move owns its own timing.
 */
export function attackCue(att: Ent, mv: Move, color: string) {
  const look = battleLook(mv.type, mv.kind === 'melee' || mv.kind === 'dash');
  const x = att.pos.x, y = att.pos.y + 0.08, z = att.pos.z, r = Math.max(0.5, att.height * 0.4);
  if (look === 'physical') fx.arc(x, y + att.height * 0.4, z, att.yaw, '#fff1cf', r, 0.16, -0.3);
  else if (look === 'embers') {
    for (let i = 0; i < 7; i++) { const a = i * 2.4; fx.emit(x + Math.sin(a) * r, y, z + Math.cos(a) * r, 0, 2 + i * 0.25, 0, color, 0.1, 0.35, -2); }
  } else if (look === 'splash') fx.ring(x, y, z, '#9beaff', r * 1.6, 0.3);
  else if (look === 'leaves') {
    for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; fx.emit(x + Math.cos(a) * r, y + 0.2, z + Math.sin(a) * r, -Math.sin(a) * 2, 1.5, Math.cos(a) * 2, i % 2 ? color : '#d4f48c', 0.13, 0.45, -0.5); }
  } else fx.ring(x, y, z, color, r, 0.2);
}
export function impactCue(t: Ent, mv: Move, color: string) {
  const look = battleLook(mv.type, mv.kind === 'melee' || mv.kind === 'dash');
  const x = t.pos.x, y = t.pos.y + t.height * 0.5, z = t.pos.z;
  if (look === 'physical') fx.flash(x, y, z, '#fff4dd', 0.55, 0.12);
  else if (look === 'splash') {
    fx.ring(x, t.pos.y + 0.12, z, '#d1f5ff', 1.3, 0.35);
    fx.burst({ x, y, z }, color, 7, 3, 0.1, 0.5, 8, 2);
  } else if (look === 'embers') fx.burst({ x, y, z }, color, 6, 1.5, 0.12, 0.55, -3, 1);
  else if (look === 'leaves') {
    for (let i = 0; i < 5; i++) { const a = i * 2.4; fx.emit(x, y, z, Math.cos(a) * 3, 1, Math.sin(a) * 3, i % 2 ? color : '#d9f783', 0.16, 0.5, 1); }
  }
}
