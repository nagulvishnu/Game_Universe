export interface BattleChallenge {
  id: string; name: string; x: number; z: number; region: string;
  opponent: string; level: number; reward: { item: string; n: number; coins: number }; desc: string;
}

export const CHALLENGES: BattleChallenge[] = [
  { id: 'ch_brook', name: 'Brookside Training Match', x: -60, z: 243, region: 'verdant', opponent: 'rattata', level: 9, reward: { item: 'potion', n: 2, coins: 120 }, desc: 'A friendly match against a local trainer.' },
  { id: 'ch_ember', name: 'Emberfall Fire Trial', x: 620, z: 188, region: 'flame', opponent: 'growlithe', level: 15, reward: { item: 'superPotion', n: 1, coins: 200 }, desc: 'Prove yourself against the volcanic academy.' },
  { id: 'ch_tide', name: 'Tidehaven Reef Trial', x: 420, z: 828, region: 'azure', opponent: 'staryu', level: 15, reward: { item: 'ultraBall', n: 3, coins: 220 }, desc: 'A sea-side challenge with a reef specialist.' },
  { id: 'ch_metro', name: 'Foundry Circuit', x: -780, z: 308, region: 'metropolis', opponent: 'shinx', level: 20, reward: { item: 'starShard', n: 3, coins: 300 }, desc: 'The industrial district\'s unofficial champion.' },
  { id: 'ch_sky', name: 'Cloudrest Sky Duel', x: -240, z: -628, region: 'skylands', opponent: 'fletchling', level: 20, reward: { item: 'rareCandy', n: 1, coins: 320 }, desc: 'A duel above the sea of clouds.' },
];

export const CHALLENGE_BY_ID = Object.fromEntries(CHALLENGES.map((c) => [c.id, c])) as Record<string, BattleChallenge>;
