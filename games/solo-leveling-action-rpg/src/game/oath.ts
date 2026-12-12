/** One pulse per formation, not per soldier. Prevents army-size healing exploits. */
export function formationHeal(hp: number, maxHp: number, defenders: number) {
  if (hp <= 0 || defenders <= 0) return hp;
  return Math.min(maxHp, hp + maxHp * Math.min(0.02, defenders * 0.005));
}
