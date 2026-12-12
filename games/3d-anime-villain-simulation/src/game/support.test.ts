import { expect, it } from 'vitest';
import { covenantMend } from './support';
import { SKILLS, ITEM_MAP, REGIONS } from './data';
it('medic healing is bounded, time based and never revives', () => {
 expect(covenantMend(50, 100, 2)).toBe(54);
 expect(covenantMend(99, 100, 2)).toBe(100);
 expect(covenantMend(0, 100, 2)).toBe(0);
 expect(covenantMend(50, 100, -2)).toBe(50);
});
it('covenant lore and gear are wired into live catalogs', () => {
 expect(SKILLS.find(s => s.id === 'eclipse_mend')?.fx).toBe('heal');
 expect(ITEM_MAP.covenant.atk).toBe(36);
 expect(REGIONS[0].name).toBe('Eclipse Quarter');
});
