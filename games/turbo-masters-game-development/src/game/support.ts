/** Bounded pit service. The race controller enforces location, hold time and lap limits. */
export function pitService(damage: number, nitro: number, capacity: number) {
  return { damage: Math.max(0, damage - 0.5), nitro: Math.min(capacity, nitro + capacity * 0.4) };
}
