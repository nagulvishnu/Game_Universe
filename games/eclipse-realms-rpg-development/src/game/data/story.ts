export type StepType = "talk" | "reach" | "kill" | "interact" | "boss" | "collect" | "fish";

export interface Line {
  who: string;
  text: string;
}

export interface Step {
  type: StepType;
  target: string; // npc id | poi id | creature id | boss id | item id
  count?: number;
  text: string;
  lines?: Line[];
}

export interface Quest {
  id: string;
  kind: "main" | "side" | "character" | "hidden";
  chapter?: string;
  name: string;
  summary: string;
  giver?: string; // npc id offering it
  requires?: string;
  steps: Step[];
  reward: { xp: number; gold: number; items?: [string, number][]; gear?: { weapon?: string; slot: string; rarity: number; name: string }; skillPoints?: number };
  cinematic?: string[];
}

const L = (who: string, text: string): Line => ({ who, text });

export const QUESTS: Quest[] = [
  {
    id: "m0", kind: "main", chapter: "Prologue", name: "The Awakening", summary: "You woke at a ruined shrine with no memory and a mark that glows near old stone.",
    steps: [
      { type: "talk", target: "maren", text: "Speak with Elder Maren in Willowmere (press E)", lines: [L("Elder Maren", "You're awake. Three nights ago the old shrine lit up like noon, and we found you beneath it."), L("You", "I don't remember anything."), L("Elder Maren", "Your hand remembers. That mark is the Makers' script. The forest has been sick since you arrived — or perhaps it was sick, and called for you."), L("Elder Maren", "Take up your blade. Something pale is prowling west of the village. Left click to strike, right click for heavy blows, Shift to dodge.")] },
      { type: "kill", target: "hollowling", count: 3, text: "Destroy the Hollowlings near the First Seal Shrine" },
      { type: "interact", target: "seal_first", text: "Touch the First Seal", lines: [L("The Seal", "SEVEN WERE LOCKED. ONE IS WEEPING. SIX WILL FOLLOW."), L("The Seal", "CHILD OF THE MAKERS — THE DEVOURER WAKES.")] },
    ],
    reward: { xp: 120, gold: 60, items: [["hp_potion", 3], ["mp_potion", 2]], skillPoints: 1 },
    cinematic: ["The seal cracks. Far off, six answering lights flare across the world, and one by one they dim.", "THE SEVEN SEALS OF ETERNITY"],
  },
  {
    id: "m1", kind: "main", chapter: "Chapter 1", name: "Whispers of Verdant Reach", summary: "Trace the corruption in the forest to its root.", requires: "m0",
    steps: [
      { type: "talk", target: "bram", text: "Meet Hunter Bram in Willowmere", lines: [L("Hunter Bram", "Elder says you killed the pale things. Good. Because they're the small ones."), L("Hunter Bram", "Wolves run in daylight now, deer won't drink from the Mirror Pool. Start at Mossfall Ruins, north-west. The stones there are bleeding sap.")] },
      { type: "reach", target: "ruin_mossfall", text: "Investigate Mossfall Ruins" },
      { type: "kill", target: "wolf", count: 4, text: "Thin the corrupted wolf packs" },
      { type: "talk", target: "bram", text: "Report back to Bram", lines: [L("Hunter Bram", "Roots under the ruins, all running to one place: Elderwood Hollow. The Titan there used to leave honeycomb out for lost children."), L("Hunter Bram", "Whatever's in it now isn't him. Its heart is soft wood — fire will bite. Read the signs near its lair if you want to know more.")] },
      { type: "boss", target: "elderwood", text: "Defeat the Elderwood Titan in its Hollow (north-west)" },
    ],
    reward: { xp: 350, gold: 150, skillPoints: 2, items: [["stew", 2]] },
    cinematic: ["The Seal of Life steadies. Green returns to the Reach.", "But the mark on your hand burns toward the sea."],
  },
  {
    id: "m2", kind: "main", chapter: "Chapter 2", name: "Secrets Beneath the Tides", summary: "Fishermen are vanishing from Saltmarrow.", requires: "m1",
    steps: [
      { type: "talk", target: "isla", text: "Travel south to Saltmarrow and speak with Fisher Isla", lines: [L("Fisher Isla", "My brother rowed out to check his pots. The sea was flat as a plate. Then the lantern just... went under."), L("Fisher Isla", "There's an old stone eye on the eastern rocks — the Drowned Observatory. He used to say it hummed.")] },
      { type: "reach", target: "ruin_drowned", text: "Explore the Drowned Observatory (swim: C dives)" },
      { type: "interact", target: "ruin_drowned", text: "Read the Observatory's memory-stone", lines: [L("Memory-Stone", "Here stood Thalassa, city of the tide-keepers. We gave the Seal of Tides to the Mother of the Deep, that she might never sleep."), L("You", "She didn't abandon her post. The seal broke and she's trying to replace her wards... with fishermen.")] },
      { type: "boss", target: "leviathan", text: "Face the Abyssal Leviathan in the shallows" },
    ],
    reward: { xp: 700, gold: 300, skillPoints: 2, items: [["pearl", 3]] },
    cinematic: ["One by one, lanterns surface. The missing come home on the morning tide.", "East, the mountains are smoking."],
  },
  {
    id: "m3", kind: "main", chapter: "Chapter 3", name: "The Burning Crown", summary: "The volcanic corruption has a king.", requires: "m2",
    steps: [
      { type: "talk", target: "rook", text: "Find Captain Rook at Cinderwatch (east)", lines: [L("Captain Rook", "I held the Bastion with two hundred. I came down with nine."), L("Captain Rook", "Retake what you can. Golems first — they anchor the fire.")] },
      { type: "reach", target: "ruin_bastion", text: "Scout the Fallen Bastion" },
      { type: "kill", target: "golem", count: 2, text: "Destroy the Magma Golems" },
      { type: "boss", target: "inferno", text: "Defeat the Inferno Sovereign" },
    ],
    reward: { xp: 1300, gold: 500, skillPoints: 2, items: [["ember", 4]] },
    cinematic: ["The lava dims to the colour of old coals.", "Rook removes his helmet, and for the first time in a year, he sleeps."],
  },
  {
    id: "m4", kind: "main", chapter: "Chapter 4", name: "The Shadow Within", summary: "A rival knows more about you than you do.", requires: "m3",
    steps: [
      { type: "talk", target: "vesper", text: "Meet the stranger Vesper in Gloamhollow (west)", lines: [L("Vesper", "So. You're the other one."), L("You", "The other what?"), L("Vesper", "The Makers didn't die, they bottled themselves. Two vessels woke. You got a village and a kindly elder. I got the dark."), L("Vesper", "The Cursed Knights guard the Executioner's gate. Prove you're not dead weight.")] },
      { type: "kill", target: "cursed", count: 3, text: "Break the Cursed Knights" },
      { type: "interact", target: "portal_shadow", text: "Look into the Shadow Rift", lines: [L("Your Reflection", "You locked it away. You. Ten thousand years ago."), L("Your Reflection", "Every Maker who sealed the Devourer left a piece of themselves to wake when the locks failed. You are a key.")] },
      { type: "boss", target: "executioner", text: "Defeat the Void Executioner" },
    ],
    reward: { xp: 2200, gold: 700, skillPoints: 3, items: [["void_essence", 4]] },
    cinematic: ["Vesper watches the headsman fall and does not look relieved.", "\"If you're a key,\" she says, \"then keys can be broken. Remember that.\""],
  },
  {
    id: "m5", kind: "main", chapter: "Chapter 5", name: "The Fallen Heavens", summary: "The truth about the seals waits above the clouds.", requires: "m4",
    steps: [
      { type: "talk", target: "seren", text: "Climb north to Aurelle and consult Oracle Seren", lines: [L("Oracle Seren", "The seals were never walls. They are seven memories the Makers cut out of themselves: life, tides, flame, shadow, heaven, winter... and grief."), L("Oracle Seren", "Kindle the Light Mirrors by the temple. Only light magic will wake them.")] },
      { type: "interact", target: "mirror_1", text: "Wake the first Light Mirror (use light magic nearby)" },
      { type: "interact", target: "mirror_2", text: "Wake the second Light Mirror" },
      { type: "boss", target: "seraph", text: "Stand trial before the Seraphic Arbiter" },
    ],
    reward: { xp: 3400, gold: 1000, skillPoints: 3, items: [["celestite", 4]] },
    cinematic: ["The Arbiter shows you a memory: a Maker weeping as she cuts her own sorrow away.", "The sorrow opens its eyes. It is hungry."],
  },
  {
    id: "m6", kind: "main", chapter: "Chapter 6", name: "Frozen Memories", summary: "A city frozen to survive holds the guardians' history.", requires: "m5",
    steps: [
      { type: "talk", target: "ivo", text: "Find Sage Ivo at Hearthrime (north-west)", lines: [L("Sage Ivo", "My grandmother's grandmother tended the Archive. Every guardian you've fought is named in it — as a volunteer."), L("Sage Ivo", "They chose to hold the seals. No one told them how long it would be.")] },
      { type: "reach", target: "ruin_archive", text: "Enter the Frozen Archive" },
      { type: "interact", target: "ruin_archive", text: "Thaw the last record", lines: [L("Record of the Makers", "If you are hearing this, we failed, or you are one of us."), L("Record of the Makers", "Grief cannot be killed. It can be locked again, at the price of a key. It can be destroyed, at the price of all it remembers. Or..."), L("Record of Makers", "...it can be heard. None of us were brave enough to try.")] },
      { type: "boss", target: "monarch", text: "Defeat the Glacial Monarch" },
    ],
    reward: { xp: 5000, gold: 1400, skillPoints: 3, items: [["frost_shard", 5], ["tonic", 2]] },
    cinematic: ["The city thaws. Ten thousand sleepers draw a first breath.", "Beneath your feet, something enormous turns over."],
  },
  {
    id: "m7", kind: "main", chapter: "Chapter 7", name: "The Final Eclipse", summary: "Descend into the Abyssal Depths and end it.", requires: "m6",
    steps: [
      { type: "talk", target: "echo", text: "Descend (south-east) to the Last Lantern and speak with the Echo", lines: [L("Echo of the Maker", "Hello, me."), L("Echo of the Maker", "The Devourer is what we could not bear to feel. It has been alone in the dark ever since."), L("Echo of the Maker", "Walk through our city. Then decide what kind of Maker you are.")] },
      { type: "reach", target: "ruin_city", text: "Walk the City of Makers" },
      { type: "boss", target: "devourer", text: "Confront the Eclipse Devourer in the Sealed Chamber" },
    ],
    reward: { xp: 9000, gold: 3000, skillPoints: 5 },
  },

  // Side quests
  {
    id: "s_bram", kind: "character", name: "The Hunter's Daughter", summary: "Bram once lost a child in the woods. The Glimmerkit led her out.", giver: "bram", requires: "m0",
    steps: [
      { type: "kill", target: "spider", count: 3, text: "Clear the spiders from the old path" },
      { type: "reach", target: "cave_whisper", text: "Search Whisperroot Cave for the lost ribbon" },
      { type: "talk", target: "bram", text: "Return the ribbon to Bram", lines: [L("Hunter Bram", "...That's hers. She's grown now, lives past the coast. Never knew I kept looking for this."), L("Hunter Bram", "Take my old knives. They were always better in faster hands.")] },
    ],
    reward: { xp: 260, gold: 80, gear: { slot: "weapon", weapon: "daggers", rarity: 2, name: "Bram's Old Knives" } },
  },
  {
    id: "s_maren", kind: "side", name: "Tools of the Trade", summary: "Smith Orrin needs material; Elder Maren asks you to help him arm the village.", giver: "maren", requires: "m0",
    steps: [
      { type: "collect", target: "wood", count: 6, text: "Gather 6 Heartwood (strike trees, open chests)" },
      { type: "collect", target: "ore", count: 3, text: "Mine 3 Iron Ore" },
      { type: "talk", target: "maren", text: "Return to Elder Maren", lines: [L("Elder Maren", "Orrin's been hammering since you left the room. This came out of the fire for you.")] },
    ],
    reward: { xp: 200, gold: 60, gear: { slot: "weapon", weapon: "greatsword", rarity: 1, name: "Orrin's Cleaver" } },
  },
  {
    id: "s_isla", kind: "character", name: "A Lantern for Tam", summary: "Isla wants to send a proper farewell lantern out to sea.", giver: "isla", requires: "m2",
    steps: [
      { type: "fish", target: "fishing", count: 2, text: "Catch 2 fish for the farewell feast" },
      { type: "reach", target: "wreck_gannet", text: "Set the lantern down at the Wreck of the Gannet" },
      { type: "talk", target: "isla", text: "Return to Isla", lines: [L("Fisher Isla", "Tam came home, you know. Said he'd dreamed of a great eye, weeping."), L("Fisher Isla", "The lantern was for the ones who didn't. Thank you.")] },
    ],
    reward: { xp: 900, gold: 350, items: [["fish_rare", 1], ["pearl", 3]] },
  },
  {
    id: "s_rook", kind: "character", name: "Nine Names", summary: "Rook cannot bring himself to return to the watchtower.", giver: "rook", requires: "m3",
    steps: [
      { type: "reach", target: "climb_2", text: "Climb the Watchtower Scarp (hold W at the vines)" },
      { type: "kill", target: "firewolf", count: 4, text: "Drive off the Cinder Wolves" },
      { type: "talk", target: "rook", text: "Bring Rook the muster roll", lines: [L("Captain Rook", "Two hundred names. I'll read every one. Then I'll build them something that doesn't burn.")] },
    ],
    reward: { xp: 1600, gold: 600, gear: { slot: "helmet", rarity: 3, name: "Rook's Visor" } },
  },
  {
    id: "s_vesper", kind: "character", name: "The Other Vessel", summary: "Vesper wants to know if a vessel can be more than a key.", giver: "vesper", requires: "m4",
    steps: [
      { type: "kill", target: "assassin", count: 3, text: "Defeat the assassins hunting Vesper" },
      { type: "reach", target: "cave_barrow", text: "Meet Vesper's memory at the Hollow Barrow" },
      { type: "talk", target: "vesper", text: "Speak with Vesper", lines: [L("Vesper", "I was going to feed you to the Devourer and take your village. Seemed fair."), L("Vesper", "...Less so now. When you go down there, listen before you swing. For both of us.")] },
    ],
    reward: { xp: 2600, gold: 700, gear: { slot: "relic", rarity: 4, name: "Vesper's Other Half" } },
  },
  {
    id: "h_warden", kind: "hidden", name: "The Warden's Braziers", summary: "Three cold braziers stand east of the village. Fire might wake them.",
    steps: [
      { type: "interact", target: "brazier_1", text: "Light the braziers with fire magic (1/3)" },
      { type: "interact", target: "brazier_2", text: "Light the braziers with fire magic (2/3)" },
      { type: "interact", target: "brazier_3", text: "Light the braziers with fire magic (3/3)" },
      { type: "boss", target: "colossus", text: "Best the Ember Colossus" },
    ],
    reward: { xp: 700, gold: 300, skillPoints: 2 },
  },
  {
    id: "h_lore", kind: "hidden", name: "Fragments of the Makers", summary: "Lore tablets lie scattered across all seven realms. Together they say something no one else has.",
    steps: [{ type: "collect", target: "lore_any", count: 10, text: "Read 10 Lore Tablets" }],
    reward: { xp: 2000, gold: 800, skillPoints: 3 },
    cinematic: ["The fragments agree: the Devourer was once called by a name. You remember it now."],
  },
];

export const questById = (id: string) => QUESTS.find((q) => q.id === id)!;

export const AMBIENT: Record<string, string[]> = {
  maren: ["The forest listens to you. Be kind to it.", "Rest at the inn before you go far."],
  bram: ["Watch the deer. If they run, so should you.", "Night wolves are bolder."],
  isla: ["The tide's honest again. Mostly."],
  rook: ["Ice. Bring ice against anything that glows."],
  vesper: ["Don't mistake my silence for friendship. Yet."],
  seren: ["Light reveals. That is why some people fear it."],
  ivo: ["Fire thaws more than snow."],
  echo: ["We are very tired, you and I."],
};

export const LORE: string[] = [
  "Fragment I — 'We found seven currents beneath the world and called them by the names of our children.'",
  "Fragment II — 'The Verdant warden asked for honeycomb in exchange for eternity. We agreed gladly.'",
  "Fragment III — 'Grief is a force like any other. Unlike the others, it grows when ignored.'",
  "Fragment IV — 'Thalassa will stand as long as the Mother keeps watch.'",
  "Fragment V — 'The king of drakes insists on swallowing the flame. It will hurt him forever. He laughed.'",
  "Fragment VI — 'Our headsman hears it speaking. He says it is only asking questions.'",
  "Fragment VII — 'The Arbiter must test them. A careless hand on a seal is worse than no hand.'",
  "Fragment VIII — 'The northern city chose the ice. We could not talk them out of surviving.'",
  "Fragment IX — 'We will leave pieces of ourselves to wake. Two, in case one breaks.'",
  "Fragment X — 'Before it was the Devourer we called it Elegy.'",
  "Fragment XI — 'Elegy does not want the world. It wants not to be alone in it.'",
  "Fragment XII — 'To whoever wakes: we are sorry. We were afraid.'",
  "Hunter's Note — 'Telegraphs, friend. Every great beast shows you its blow before it lands.'",
  "Fragment XIII — 'Seal the door, and do not listen at it.'",
];

export const ENDINGS = {
  reseal: { title: "Ending: The Eighth Seal", lines: ["You give yourself to the lock, as you did once before.", "The seasons turn. Willowmere leaves honeycomb by the shrine.", "Somewhere below, Elegy is quiet — and so are you."] },
  destroy: { title: "Ending: The Unremembered Dawn", lines: ["Your blade ends ten thousand years of hunger.", "With it goes every memory it held: the Makers, their names, their songs.", "The world is safe. No one remembers why that matters."] },
  commune: { title: "Ending: The Name of Sorrow", lines: ["\"Elegy,\" you say. The Devourer stops.", "Vesper takes your other hand. Grief, divided among the living, becomes something that can be carried.", "Seven seals become seven festivals. No door needs locking again."] },
};
export type EndingId = keyof typeof ENDINGS;
