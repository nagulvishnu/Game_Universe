/**
 * The AI-beast enemy roster and the world map of seven continents.
 * Names were approved by the user.
 */

export type BeastFamily = "drone" | "scout" | "crawler" | "swarm" | "walker" | "hunter" | "shielded";

export interface BeastFamilyDef {
  id: BeastFamily;
  name: string;
  /** 1 (weakest) to 4 (strongest). */
  threat: number;
  role: string;
}

export const BEAST_FAMILIES: readonly BeastFamilyDef[] = [
  { id: "drone", name: "Patrol Drone", threat: 1, role: "Flies patrols and calls for backup." },
  { id: "scout", name: "Recon Scout", threat: 1, role: "Runs ahead and marks targets." },
  { id: "crawler", name: "Crawler", threat: 2, role: "Burrows under roads and ambushes from below." },
  { id: "swarm", name: "Nano Swarm", threat: 2, role: "Many small units that overwhelm one target at a time." },
  { id: "walker", name: "Walker", threat: 3, role: "Heavy legged frame with cannons." },
  { id: "hunter", name: "Hunter", threat: 3, role: "Fast predator built from animal and machine parts." },
  { id: "shielded", name: "Shield Bearer", threat: 4, role: "Protected by an energy shield until it is broken." },
];

export interface Continent {
  number: number;
  name: string;
  /** Mixed environments (a continent has several). */
  environments: readonly string[];
  /** Number of states, including the capital. */
  states: number;
  /** The commander who rules from the capital. */
  commander: string;
  /** The beast family the commander favours. */
  favourite: BeastFamily;
}

export const CONTINENTS: readonly Continent[] = [
  { number: 1, name: "Halvar", environments: ["coast", "city district", "ruined highland"], states: 10, commander: "Dr. Helena Crane", favourite: "walker" },
  { number: 2, name: "Sorrel", environments: ["forest", "river farmland", "old rail towns"], states: 10, commander: "Dr. Marcus Drell", favourite: "scout" },
  { number: 3, name: "Ostmark", environments: ["frozen tundra", "industrial zone", "mountain pass"], states: 10, commander: "Dr. Elin Frost", favourite: "shielded" },
  { number: 4, name: "Qadira", environments: ["desert", "oil fields", "port cities"], states: 10, commander: "Dr. Samir Haddad", favourite: "hunter" },
  { number: 5, name: "Tamar Reach", environments: ["jungle", "dams and mines", "river delta"], states: 10, commander: "Dr. Kofi Mensah", favourite: "swarm" },
  { number: 6, name: "Brindle", environments: ["mountains", "tunnel networks", "research campus"], states: 10, commander: "Dr. Ilse Brandt", favourite: "crawler" },
  { number: 7, name: "Veyra", environments: ["capital ruins", "the Beastking's lab", "sea cliffs"], states: 10, commander: "Dr. Victor Hale", favourite: "drone" },
];

/** Total state bosses across the world: 7 continents of 10 states. */
export const TOTAL_STATES = CONTINENTS.reduce((n, c) => n + c.states, 0);
