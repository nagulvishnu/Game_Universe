import type { DialogueLine, Element, WeaponId } from '../types';

export type Step =
  | { type: 'talk'; npc: string; text: string; dialogue: DialogueLine[] }
  | { type: 'kill'; target: string; count: number; text: string }
  | { type: 'interact'; obj: string; text: string; dialogue?: DialogueLine[] }
  | { type: 'reach'; x: number; z: number; text: string }
  | { type: 'boss'; boss: string; text: string }
  | { type: 'collect'; item: string; count: number; text: string; npc: string; dialogue: DialogueLine[] };

export interface QuestDef {
  id: string;
  name: string;
  main?: boolean;
  giver: string; // npc id that offers side quests; '' for main
  requires?: string;
  requiresFlag?: string;
  steps: Step[];
  reward: { xp: number; gold: number; items?: [string, number][]; weapon?: WeaponId; element?: Element; flag?: string };
  summary: string;
}

const L = (who: string, text: string, choices?: DialogueLine['choices']): DialogueLine => ({ who, text, choices });

export const MAIN_QUESTS: QuestDef[] = [
  {
    id: 'prologue', name: 'Prologue: The Awakening', main: true, giver: '',
    summary: 'A routine survey uncovers something that knows your name.',
    steps: [
      { type: 'talk', npc: 'lyra', text: 'Speak with Lyra in Hearthglen', dialogue: [
        L('Lyra', 'There you are, Wren. The survey crew dug up something east of the village. It is humming.'),
        L('Lyra', 'Walk with WASD, look with the mouse, and hold Shift to sprint. Yes, I am going to fuss.'),
        L('Wren', 'You always do.'),
      ] },
      { type: 'interact', obj: 'relic', text: 'Examine the strange relic (south-east of Hearthglen)', dialogue: [
        L('Relic', '...KEEPER...'),
        L('Wren', 'It is warm. Like it was waiting for my hand.'),
        L('Lyra', 'Something is coming out of the trees. Blade up!'),
      ] },
      { type: 'kill', target: 'blightwolf', count: 1, text: 'Defeat the corrupted beast (left click: attack, Ctrl/C: dodge)' },
      { type: 'talk', npc: 'maren', text: 'Report to Elder Maren', dialogue: [
        L('Elder Maren', 'Violet eyes, black veins. The old songs call that the Hunger.'),
        L('Elder Maren', 'Seven seals hold it asleep. If that relic woke for you, the first one is failing. It lies in the north-west ruins.'),
        L('Wren', 'Why me?'),
        L('Elder Maren', 'Would you rather the answer be comforting, or true?', [
          { text: 'True. Always.', reply: 'Then we will find it together, however ugly.', resolve: 1 },
          { text: 'Comforting, for now.', reply: 'Then: because you are kind. That is also true.', resolve: -1 },
        ]),
      ] },
      { type: 'interact', obj: 'seal1', text: 'Find the First Seal in the north-west ruins', dialogue: [
        L('Bram', 'Cracked clean through. And the roots around it are moving the wrong way.'),
        L('Lyra', 'The Titan that guarded this place... it is not guarding anymore.'),
      ] },
    ],
    reward: { xp: 220, gold: 80, weapon: 'daggers', items: [['potion', 3]] },
  },
  {
    id: 'ch1', name: 'Chapter 1: Whispers of Verdant Reach', main: true, giver: '', requires: 'prologue',
    summary: 'The forest is sick. Its warden is sicker.',
    steps: [
      { type: 'talk', npc: 'bram', text: 'Ask Bram about the corruption', dialogue: [
        L('Bram', 'Wolves are hunting at noon. Spiders in the open. Cull a few goblins too; they are hauling violet stone.'),
        L('Bram', 'Press Tab to lock on. Press Q for your weapon art, E and R for magic. Z and X change element.'),
      ] },
      { type: 'kill', target: 'wolf', count: 3, text: 'Hunt corrupted Thornwolves' },
      { type: 'kill', target: 'goblin', count: 2, text: 'Drive off Moss Goblins' },
      { type: 'interact', obj: 'rec1', text: 'Read the ancient record in the north-west ruins', dialogue: [
        L('Record I', 'We found seven forces holding the world upright. We borrowed them to make seven locks.'),
        L('Record I', 'The Warden of the first lock will keep it until the rot reaches its heart.'),
      ] },
      { type: 'boss', boss: 'titan', text: 'Confront the Elderwood Titan (north-east glade)' },
    ],
    reward: { xp: 500, gold: 200, element: 'lightning', weapon: 'spear' },
  },
  {
    id: 'ch2', name: 'Chapter 2: Secrets Beneath the Tides', main: true, giver: '', requires: 'ch1',
    summary: 'Fishermen vanish off Saltmere.',
    steps: [
      { type: 'talk', npc: 'nami', text: 'Travel west to Saltmere and speak with Harbormaster Nami', dialogue: [
        L('Harbormaster Nami', 'They go out, the water goes flat, and then there is nobody in the boat.'),
        L('Harbormaster Nami', 'Find their nets. South of the pier, in the shallows.'),
      ] },
      { type: 'interact', obj: 'nets', text: 'Investigate the torn nets', dialogue: [L('Lyra', 'These were cut from below. And there is carved stone out in the deep.')] },
      { type: 'kill', target: 'drowned', count: 3, text: 'Put the Drowned Raiders to rest' },
      { type: 'interact', obj: 'ruin', text: 'Swim out to the Drowned Altar (hold C to dive)', dialogue: [
        L('Altar', 'The sea people fed the second lock with memory of the tide. When they forgot the song, it opened its mouth.'),
        L('Wren', 'They were not taken by a monster. They were called.'),
      ] },
      { type: 'boss', boss: 'leviathan', text: 'Slay the Abyssal Leviathan (south shallows)' },
    ],
    reward: { xp: 800, gold: 320, element: 'ice', weapon: 'greatsword', items: [['tonic_heat', 3]] },
  },
  {
    id: 'ch3', name: 'Chapter 3: The Burning Crown', main: true, giver: '', requires: 'ch2',
    summary: 'A dead dragon court still wears its crown.',
    steps: [
      { type: 'talk', npc: 'kael', text: 'Cross Cinder Pass and meet Forgemaster Hask', dialogue: [
        L('Forgemaster Hask', 'My great-line forged for dragons. The last of them sat too long on the third lock and it cooked his wits.'),
        L('Forgemaster Hask', 'Wear something heat-warded, or bring tonics. The air itself will bite.'),
      ] },
      { type: 'interact', obj: 'forge', text: 'Search the cold Dragon Forge', dialogue: [L('Hask\'s ledger', 'The crown was forged to hold the seal shut. It only works while its wearer chooses to stay.')] },
      { type: 'kill', target: 'emberhound', count: 4, text: 'Break the Ember Hound packs' },
      { type: 'boss', boss: 'sovereign', text: 'Dethrone the Inferno Sovereign (north-east caldera)' },
    ],
    reward: { xp: 1200, gold: 500, weapon: 'pistols', items: [['tonic_heat', 3]] },
  },
  {
    id: 'ch4', name: 'Chapter 4: The Shadow Within', main: true, giver: '', requires: 'ch3',
    summary: 'Someone else carries the mark.',
    steps: [
      { type: 'talk', npc: 'vesna', text: 'Cross Mourner\'s Bridge to Duskmoor', dialogue: [
        L('Warden Vesna', 'Villages do not burn here. They simply stop answering.'),
        L('Warden Vesna', 'A young man with silver hair asked after you. Not kindly.'),
      ] },
      { type: 'talk', npc: 'kaelen', text: 'Confront Kaelen', dialogue: [
        L('Kaelen', 'Show me your palm. Yes. Same mark. We are not heroes, Wren. We are spare keys.'),
        L('Wren', 'Keys?', [
          { text: 'Then we turn the lock together.', reply: '...Nobody has offered me "together" before. Ask again when you have seen more.', resolve: 2, flag: 'befriended_kaelen' },
          { text: 'Speak for yourself.', reply: 'I always have. It has not helped.', resolve: -1 },
        ]),
      ] },
      { type: 'interact', obj: 'shrine', text: 'Purify the Desecrated Shrine', dialogue: [
        L('Vision', 'A keeper stands before the fourth lock holding an axe. She has your eyes. She is crying.'),
        L('Vision', 'The keepers were not born. They were cut from the thing they guard.'),
      ] },
      { type: 'kill', target: 'ghoul', count: 4, text: 'Lay the Mire Ghouls to rest' },
      { type: 'boss', boss: 'executioner', text: 'Face the Void Executioner (south-west court)' },
    ],
    reward: { xp: 1800, gold: 700, element: 'shadow' },
  },
  {
    id: 'ch5', name: 'Chapter 5: The Fallen Heavens', main: true, giver: '', requires: 'ch4',
    summary: 'The records above the clouds do not lie. They only omit.',
    steps: [
      { type: 'talk', npc: 'aurel', text: 'Climb to Halcyon (via Aurora Span or Ladder of Embers)', dialogue: [
        L('Archivist Aurel', 'The Arbiter sealed the archive. It judges everyone who seeks the sixth account.'),
      ] },
      { type: 'interact', obj: 'mirror', text: 'Look into the Guardian Mirror (south-west islet)', dialogue: [L('Mirror', 'The seven guardians were the seven who volunteered to never leave.')] },
      { type: 'interact', obj: 'rec5', text: 'Reach the high islet and read the Truth of the Seals (needs Double Jump)', dialogue: [
        L('Record V', 'The Devourer was the world\'s own appetite, the force that lets old things end. We were afraid of ending.'),
        L('Record V', 'So we locked it away. Since then, nothing corrupted can die properly. It only rots.'),
      ] },
      { type: 'boss', boss: 'arbiter', text: 'Contest the Seraphic Arbiter\'s verdict' },
    ],
    reward: { xp: 2400, gold: 1000, element: 'light' },
  },
  {
    id: 'ch6', name: 'Chapter 6: Frozen Memories', main: true, giver: '', requires: 'ch5',
    summary: 'A king froze a kingdom so he would not have to forget it.',
    steps: [
      { type: 'talk', npc: 'yrsa', text: 'Speak with Chieftain Yrsa in Snowrest', dialogue: [L('Chieftain Yrsa', 'Under the lake there are people mid-step. He kept them. Go and see what he kept them from.')] },
      { type: 'interact', obj: 'memory', text: 'Touch the Frozen Memory', dialogue: [
        L('Memory', 'You were here before. A child, carried south in a wool blanket, as the last keeper stayed behind.'),
        L('Wren', 'My mother was the sixth keeper.'),
        L('Lyra', 'Wren... you do not have to stay behind just because she did.'),
      ] },
      { type: 'kill', target: 'frostwolf', count: 4, text: 'Thin the Rime Wolf packs' },
      { type: 'boss', boss: 'monarch', text: 'Thaw the Glacial Monarch' },
    ],
    reward: { xp: 3400, gold: 1400 },
  },
  {
    id: 'ch7', name: 'Chapter 7: The Final Eclipse', main: true, giver: '', requires: 'ch6',
    summary: 'Descend. Decide what ends.',
    steps: [
      { type: 'talk', npc: 'delver', text: 'Take the Magma Stair or Gravewater Tunnel to Undergate', dialogue: [L('Delver Quill', 'The last lock is below. It has been knocking.')] },
      { type: 'interact', obj: 'gate', text: 'Open the Seventh Lock', dialogue: [
        L('Kaelen', 'Last chance to walk away, key.'),
        L('Wren', 'Are you coming or not?'),
        L('Devourer', 'KEEPER. YOU OPEN WHAT YOUR KIND CLOSED.'),
      ] },
      { type: 'boss', boss: 'devourer', text: 'Fight the Eclipse Devourer (south-east chasm)' },
    ],
    reward: { xp: 9000, gold: 4000, flag: 'story_complete' },
  },
];

const side = (id: string, name: string, giver: string, summary: string, steps: Step[], reward: QuestDef['reward'], extra: Partial<QuestDef> = {}): QuestDef => ({ id, name, giver, summary, steps, reward, ...extra });

export const SIDE_QUESTS: QuestDef[] = [
  side('herbs', 'Fever in Hearthglen', 'sister', 'Sister Aine is out of fever-leaf.', [
    { type: 'collect', item: 'herb', count: 4, npc: 'sister', text: 'Bring Sister Aine 4 herbs', dialogue: [L('Sister Aine', 'The children will sleep tonight. Take these.')] },
  ], { xp: 120, gold: 60, items: [['potion', 4]] }),
  side('track', 'Bram\'s Lesson', 'bram', 'A silver stag walks at night. Follow its trail.', [
    { type: 'reach', x: -55, z: 66, text: 'Follow the silver tracks west (check the clues)' },
    { type: 'boss', boss: 'moonhorn', text: 'Hunt the Moonhorn Ancient at night' },
  ], { xp: 500, gold: 250, items: [['elixir', 2]] }),
  side('spiders', 'Silk for the Smith', 'orin', 'Orin wants silk bowstrings.', [
    { type: 'kill', target: 'spider', count: 3, text: 'Hunt Silkstalkers (bolder at night)' },
    { type: 'talk', npc: 'orin', text: 'Return to Orin', dialogue: [L('Orin', 'Good length. Here, I reforged something for you.')] },
  ], { xp: 180, gold: 90, items: [['gear_rare', 1]] }),
  side('net', 'Dorro\'s Supper', 'dorro', 'Old Dorro cannot cast anymore.', [
    { type: 'collect', item: 'fish', count: 3, npc: 'dorro', text: 'Catch 3 fish for Dorro', dialogue: [L('Old Dorro', 'Smells like being young. My wife\'s charm is yours.')] },
  ], { xp: 260, gold: 140, items: [['gear_rare', 1]] }),
  side('pearls', 'A Dowry of Pearls', 'saltmerch', 'Ona needs pearls before her daughter\'s wedding.', [
    { type: 'collect', item: 'pearl', count: 2, npc: 'saltmerch', text: 'Bring Ona 2 pearls', dialogue: [L('Fishwife Ona', 'Bless you. She will never know what these cost.')] },
  ], { xp: 420, gold: 400 }),
  side('golems', 'Stone That Sleeps', 'cindersmith', 'Basalt golems sit on the best veins.', [
    { type: 'kill', target: 'magmagolem', count: 2, text: 'Defeat 2 Basalt Golems' },
    { type: 'talk', npc: 'cindersmith', text: 'Return to Ember Vell', dialogue: [L('Ember Vell', 'Starmetal. Finally. Your share, warded against heat.')] },
  ], { xp: 700, gold: 350, items: [['heat_charm', 1], ['starmetal', 3]] }),
  side('lamps', 'Keep the Lamps', 'vesna', 'Graveyard lamps need ghost essence.', [
    { type: 'collect', item: 'essence', count: 4, npc: 'vesna', text: 'Bring Vesna 4 essence', dialogue: [L('Warden Vesna', 'One more night of light. That is how we count here.')] },
  ], { xp: 1100, gold: 500, items: [['elixir', 3]] }),
  side('oathbreaker', 'The Oath-Broken', 'kaelen', 'Kaelen wants a knight put down. It was his teacher.', [
    { type: 'kill', target: 'darkknight', count: 1, text: 'Defeat a Hollow Knight' },
    { type: 'talk', npc: 'kaelen', text: 'Tell Kaelen', dialogue: [
      L('Kaelen', 'Did he say anything?'),
      L('Wren', '...', [
        { text: 'He thanked me.', reply: 'You are a terrible liar. Thank you.', resolve: 1, flag: 'befriended_kaelen' },
        { text: 'Nothing. He was gone long ago.', reply: 'Yes. I suppose he was.', resolve: 0 },
      ]),
    ] },
  ], { xp: 1300, gold: 600, items: [['gear_epic', 1]] }),
  side('sentinel', 'Last Orders', 'aurel', 'A sentinel still enforces a curfew from a vanished age.', [
    { type: 'kill', target: 'sentinel', count: 1, text: 'Retire an Aurelian Sentinel' },
    { type: 'talk', npc: 'aurel', text: 'Return to Aurel', dialogue: [L('Archivist Aurel', 'I have recorded its service. Someone should.')] },
  ], { xp: 1500, gold: 700, items: [['stardust', 4]] }),
  side('raptors', 'Clear Skies', 'halmerch', 'Raptors keep stealing Iva\'s cargo.', [
    { type: 'kill', target: 'skyhawk', count: 3, text: 'Down 3 Gale Raptors' },
    { type: 'talk', npc: 'halmerch', text: 'Return to Iva', dialogue: [L('Skytrader Iva', 'My cargo lives! Mostly.')] },
  ], { xp: 1200, gold: 900 }),
  side('icepuzzle', 'The Three Stones', 'yrsa', 'Three runes guard a vault. Order: Wind, Star, then Ice.', [
    { type: 'interact', obj: 'chest_puzzle_f', text: 'Solve the rune puzzle east of Snowrest and open the vault' },
  ], { xp: 1600, gold: 600 }),
  side('fur', 'Winter Stores', 'frostmerch', 'Sefa needs hides before the storm.', [
    { type: 'collect', item: 'hide', count: 5, npc: 'frostmerch', text: 'Bring Sefa 5 hides', dialogue: [L('Trapper Sefa', 'That is three families warm.')] },
  ], { xp: 1300, gold: 800, items: [['tonic_heat', 2], ['elixir', 2]] }),
  side('name', 'The City\'s Name', 'delver', 'Find the seventh record.', [
    { type: 'interact', obj: 'rec7', text: 'Read Record VII in the north of the Depths', dialogue: [L('Record VII', 'The city was called Aubade: the song sung at dawn by lovers who must part.')] },
    { type: 'talk', npc: 'delver', text: 'Tell Quill', dialogue: [L('Delver Quill', '...Aubade. Nine years. Aubade.')] },
  ], { xp: 2000, gold: 1200, items: [['voidglass', 3]] }),
  side('lyra_tale', 'Lyra: Marginalia', 'lyra', 'Lyra wants all the earlier records understood.', [
    { type: 'interact', obj: 'rec2', text: 'Recover Record II off Tidemark' },
    { type: 'interact', obj: 'rec3', text: 'Recover Record III in the Highlands' },
    { type: 'interact', obj: 'rec4', text: 'Recover Record IV in Shadowfall' },
    { type: 'interact', obj: 'rec6', text: 'Recover Record VI in Frostveil' },
    { type: 'talk', npc: 'lyra', text: 'Return to Lyra', dialogue: [L('Lyra', 'Put together, they describe a fourth way. The locks can be opened gently, if a keeper becomes a door instead of a wall.')] },
  ], { xp: 3000, gold: 1000, flag: 'knows_merge' }, { requires: 'prologue' }),
];

export const ALL_QUESTS = [...MAIN_QUESTS, ...SIDE_QUESTS];
export const QUEST_BY_ID = Object.fromEntries(ALL_QUESTS.map((q) => [q.id, q]));

export const RECORD_TEXT: Record<string, string[]> = {
  rec1: ['We found seven forces holding the world upright. We borrowed them to make seven locks.'],
  rec2: ['The sea people sang the second lock shut twice a day, with the tides. Their children forgot the words.'],
  rec3: ['The dragon court swore that one of them would always sit upon the third lock. The last has sat nine hundred years.'],
  rec4: ['A keeper is not born. A keeper is a sliver of the Hunger given a face and a conscience.'],
  rec5: ['The Devourer is the force that lets old things end. We were afraid of ending.'],
  rec6: ['The sixth keeper sent her child south in a wool blanket and closed the ice behind her.'],
  rec7: ['The city was called Aubade: the song sung at dawn by lovers who must part.'],
};

export const ENDINGS = {
  reseal: { name: 'The Long Watch', text: 'You close all seven locks and take your mother\'s place at the sixth. The world is safe for another age. In Hearthglen, Lyra leaves a lamp in the window every night, and every night you feel it.' },
  destroy: { name: 'Endless Morning', text: 'You drive the seal-light through the Devourer\'s eye. It dies, and endings die with it. No leaf falls. No wound closes. The world is bright, still, and slowly filling up with things that cannot rest.' },
  merge: { name: 'Aubade', text: 'You do not become a wall. You become a door. The Hunger passes through you a little at a time: old things end, new things begin. Kaelen holds the other side of the frame. At dawn, beneath the earth, someone is singing.' },
};
