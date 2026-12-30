/**
 * Bio-enhancement trees: the hero's body and senses are upgraded with serums and implants.
 * Each tree is unlocked by rescuing a captured scientist.
 */

export type EnhancementStat = "strength" | "reflexes" | "senses" | "shields" | "hacking";

export interface EnhancementTier {
  id: string;
  name: string;
  /** Points gained in the tree's stat at this tier. */
  amount: number;
  description: string;
}

export interface EnhancementTree {
  id: EnhancementStat;
  name: string;
  summary: string;
  /** Captured scientist who unlocks this tree. */
  scientist: string;
  /** Continent where that scientist is held (1 to 7). */
  continent: number;
  tiers: readonly EnhancementTier[];
}

export const ENHANCEMENT_TREES: readonly EnhancementTree[] = [
  {
    id: "strength",
    name: "Muscle Synthesis",
    summary: "Denser muscle and reinforced bone for heavier weapons.",
    scientist: "Dr. Mira Okafor",
    continent: 1,
    tiers: [
      { id: "strength-1", name: "Dense Fibre", amount: 4, description: "Stronger strikes with melee weapons." },
      { id: "strength-2", name: "Reinforced Frame", amount: 8, description: "Heavier weapons no longer slow you." },
      { id: "strength-3", name: "Servo Grip", amount: 12, description: "Carry more and hold recoil steady." },
      { id: "strength-4", name: "Titan Lattice", amount: 16, description: "Crushing blows that stagger large beasts." },
    ],
  },
  {
    id: "reflexes",
    name: "Neural Reflex",
    summary: "Faster nerves: quicker dodges, sharper timing, longer sprints.",
    scientist: "Dr. Idris Vance",
    continent: 2,
    tiers: [
      { id: "reflexes-1", name: "Quickened Signal", amount: 4, description: "Shorter reaction time to attacks." },
      { id: "reflexes-2", name: "Adrenal Pump", amount: 8, description: "Faster sprint and recovery." },
      { id: "reflexes-3", name: "Slow Time", amount: 12, description: "A brief window to dodge when a beast lunges." },
      { id: "reflexes-4", name: "Ghost Step", amount: 16, description: "Silent movement that beasts miss." },
    ],
  },
  {
    id: "senses",
    name: "Sensor Overlay",
    summary: "Enhanced eyes and ears that see through smoke and find weak points.",
    scientist: "Dr. Yuna Sato",
    continent: 3,
    tiers: [
      { id: "senses-1", name: "Night Eyes", amount: 4, description: "See clearly in darkness and fog." },
      { id: "senses-2", name: "Heat Map", amount: 8, description: "Warm bodies glow through walls." },
      { id: "senses-3", name: "Weak-Point Scan", amount: 12, description: "Highlights where a beast is most vulnerable." },
      { id: "senses-4", name: "Full Spectrum", amount: 16, description: "Sees hidden AI-beast patrols and traps." },
    ],
  },
  {
    id: "shields",
    name: "Nano Shield",
    summary: "Nanite weave that repairs wounds and soaks up damage.",
    scientist: "Dr. Tomas Reyes",
    continent: 4,
    tiers: [
      { id: "shields-1", name: "Clotting Weave", amount: 4, description: "Slowly repairs small wounds." },
      { id: "shields-2", name: "Dermal Plating", amount: 8, description: "Reduces every hit taken." },
      { id: "shields-3", name: "Kinetic Buffer", amount: 12, description: "Absorbs part of the damage from explosions." },
      { id: "shields-4", name: "Aegis Core", amount: 16, description: "A recharging shield that protects you in battle." },
    ],
  },
  {
    id: "hacking",
    name: "Neural Link",
    summary: "Interface with machines: disable drones, reroute doors, and read data.",
    scientist: "Dr. Anya Lindqvist",
    continent: 5,
    tiers: [
      { id: "hacking-1", name: "Handshake", amount: 4, description: "Open simple electronic locks." },
      { id: "hacking-2", name: "Override", amount: 8, description: "Briefly disable a drone or turret." },
      { id: "hacking-3", name: "Backdoor", amount: 12, description: "Turn a weak AI-beast to your side for a while." },
      { id: "hacking-4", name: "Root Access", amount: 16, description: "Take control of a patrol and reroute its orders." },
    ],
  },
];

export const ENHANCEMENT_BY_ID = new Map(ENHANCEMENT_TREES.map((t) => [t.id, t]));

/** Points a tree has at a given tier (0 for none; 1 to 4 for tiers). */
export function enhancementPoints(tree: EnhancementTree, tier: number): number {
  return tier <= 0 ? 0 : tree.tiers[Math.min(tier, tree.tiers.length) - 1].amount;
}
