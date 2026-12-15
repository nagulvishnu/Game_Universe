export function flankingPoint(id: number, x: number, z: number, targetX: number, targetZ: number) {
  const angle = Math.atan2(z - targetZ, x - targetX) + (id % 2 ? 0.45 : -0.45);
  return { x: targetX + Math.cos(angle) * 1.8, z: targetZ + Math.sin(angle) * 1.8 };
}
export function mayCommitAttack(otherWindups: number): boolean { return otherWindups < 2; }
export class EncounterEpochs<T extends object> {
  private epochs = new WeakMap<T, number>();
  token(owner: T): number { return this.epochs.get(owner) ?? 0; }
  cancel(owner: T) { this.epochs.set(owner, this.token(owner) + 1); }
  valid(owner: T, token: number): boolean { return this.token(owner) === token; }
}
