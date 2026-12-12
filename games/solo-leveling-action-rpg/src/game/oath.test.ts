import { describe, expect, it } from 'vitest';
import { formationHeal } from './oath';
import { ITEMS, SHADOW_CODEX } from './data';
import { derive } from './store';
import { freshSave } from './save';

describe('Sovereign Oath v2', () => {
  it('caps formation healing, never revives, and respects absent defenders', () => {
    expect(formationHeal(50, 100, 1)).toBe(50.5);
    expect(formationHeal(50, 100, 100)).toBe(52);
    expect(formationHeal(99, 100, 4)).toBe(100);
    expect(formationHeal(0, 100, 4)).toBe(0);
    expect(formationHeal(50, 100, 0)).toBe(50);
  });
  it('new shop equipment improves derived stats and has discoverable lore', () => {
    const s = freshSave(); const before = derive(s);
    s.equip.weapon = 'eclipse_fang'; s.equip.armor = 'sovereign_mantle';
    const after = derive(s);
    expect(after.maxHp).toBeGreaterThan(before.maxHp);
    expect(ITEMS.eclipse_fang.shop).toBe(true);
    expect(SHADOW_CODEX.some(c => c.name === 'The Eclipse Vault')).toBe(true);
  });
});
