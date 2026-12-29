export const ABILITIES = {
  pulse: { radius: 6, damage: 38, invuln: 0.75 },
  siphon: { radius: 7.5, damage: 40, heal: 6, cap: 24 },
  shield: { amount: 35, duration: 6, radius: 4, damage: 20 },
  shadow: { damage: 44, radius: 3.2 },
  flare: { damage: 48, radius: 3 },
} as const;

export function absorbDamage(shield: number, incoming: number) {
  const available = Math.max(0, shield);
  const damage = Math.max(0, incoming);
  const blocked = Math.min(available, damage);
  return { blocked, remaining: damage - blocked, shield: available - blocked };
}

export function siphonHealing(hits: number, hp: number, maxHp: number) {
  if (hits <= 0 || hp >= maxHp) return 0;
  return Math.min(ABILITIES.siphon.cap, Math.floor(hits) * ABILITIES.siphon.heal, Math.max(0, maxHp - hp));
}
