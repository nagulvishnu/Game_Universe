/** Living allied medics restore two hit points per second; never resurrect. */
export function covenantMend(hp: number, max: number, dt: number) {
  return hp <= 0 ? hp : Math.min(max, hp + Math.max(0, dt) * 2);
}
