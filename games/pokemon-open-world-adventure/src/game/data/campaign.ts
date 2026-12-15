import type { Objective } from './quests';
import { FINAL_FORMS } from './species.ts';
export interface CampaignEvidence {
  freed: string[]; bossesDone: string[]; discRegions: string[]; discLocs: string[]; flags: Record<string, boolean>;
  inv: Record<string, number>; stats: { captures: number; recruits: number };
  mons: Record<string, { sp: string }>; unlocked: Record<string, boolean>;
}
/** Only durable evidence counts. Never invent victories or reset completed quests. */
export function objectiveEvidence(ob: Objective, s: CampaignEvidence): number {
  const key = ob.key ?? '', proof = s.flags['event_' + ob.type + ':' + key] ? 1 : 0;
  let count = proof;
  switch (ob.type) {
    case 'free': count = key ? +s.freed.includes(key) : s.freed.length; break;
    case 'boss': count = key ? +s.bossesDone.includes(key) : s.bossesDone.length; break;
    case 'reach': count = +s.discRegions.includes(key); break;
    case 'discover': count = key ? +s.discLocs.includes(key) : s.discLocs.filter((id) => id.startsWith('h_')).length; break;
    case 'collect': count = s.inv[key] ?? 0; break;
    case 'flag': count = +!!s.flags[key]; break;
    case 'rescue': count = +!!s.flags['rescued_' + key]; break;
    case 'puzzle': count = +!!s.flags['puzzle_' + key]; break;
    case 'challenge': count = +!!s.flags['challenge_' + key]; break;
    case 'capture': count = s.stats.captures; break;
    case 'recruit': count = s.stats.recruits; break;
    case 'final': count = Object.entries(s.mons).filter(([uid, m]) => uid.startsWith('o_') && s.unlocked[uid] && FINAL_FORMS.includes(m.sp)).length; break;
  }
  return Math.max(0, Math.min(ob.n, Math.max(proof, Number.isFinite(count) ? count : 0)));
}
export const EXPLORATION_REWARDS = [
  { n: 4, coins: 150, item: 'potion', amount: 2, name: 'Trail Finder' },
  { n: 10, coins: 350, item: 'starShard', amount: 3, name: 'Realm Explorer' },
  { n: 20, coins: 600, item: 'rareCandy', amount: 2, name: 'Living Realms Pathfinder' },
] as const;
export function explorationCount(locations: string[]): number {
  return new Set(locations.filter((id) => !id.startsWith('v:') && !id.startsWith('c:') && !id.startsWith('i_'))).size;
}
