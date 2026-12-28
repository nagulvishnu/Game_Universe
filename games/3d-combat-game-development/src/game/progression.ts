import type { Blessing, Contract, ContractEvent, EnemyKind, Upgrade } from "./data.ts";

export interface WavePlan {
  name: string;
  enemies: EnemyKind[];
  contract: Contract;
}

const early: Record<number, EnemyKind[]> = {
  1: ["runner", "grunt", "runner", "grunt", "runner", "grunt", "runner"],
  2: ["grunt", "runner", "mage", "runner", "grunt", "mage", "runner", "grunt", "mage"],
  3: ["runner", "grunt", "brute", "mage", "runner", "grunt", "mage", "runner", "brute", "grunt", "runner", "mage"],
  4: ["mage", "runner", "brute", "grunt", "runner", "mage", "grunt", "brute", "runner", "mage", "grunt", "runner", "grunt", "runner"],
  5: ["boss", "runner", "grunt", "mage", "runner", "brute", "grunt", "mage", "runner", "grunt", "mage", "runner"],
};

const themes = [
  { name: "Rift Rush", weights: [0.28, 0.52, 0.08, 0.12] },
  { name: "The Hexing Hour", weights: [0.22, 0.20, 0.16, 0.42] },
  { name: "Iron & Ash", weights: [0.22, 0.24, 0.38, 0.16] },
  { name: "Riftstorm", weights: [0.30, 0.30, 0.20, 0.20] },
];
const kinds: EnemyKind[] = ["grunt", "runner", "brute", "mage"];

function shuffle<T>(items: T[], random: () => number): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.min(i, Math.max(0, Math.floor(random() * (i + 1))));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function makeContract(wave: number): Contract {
  const cycle = Math.floor((wave - 1) / 5);
  const reward = 200 + Math.min(wave - 1, 20) * 25;
  const base = { progress: 0, status: "active" as const, reward, rage: 15 };
  if (wave % 5 === 0) return { ...base, id: "boss", name: "Warlord Hunter", icon: "♛", description: "Defeat the Crimson Warlord", goal: 1, reward: 600 + cycle * 50, rage: 30 };
  switch (wave % 5) {
    case 1:
      if (cycle % 2 === 1) return { ...base, id: "kills", name: "Rift Hunter", icon: "◎", description: `Defeat ${Math.min(15, 8 + cycle)} enemies`, goal: Math.min(15, 8 + cycle), rage: 20 };
      return { ...base, id: "combo", name: "Chain Reaction", icon: "⚡", description: `Land ${Math.min(20, 8 + cycle * 2)} hits in one combo`, goal: Math.min(20, 8 + cycle * 2) };
    case 2:
      return { ...base, id: "flawless", name: "Untouchable", icon: "◇", description: "Take no damage this wave", goal: 1, rage: 25 };
    case 3:
      if (cycle % 2 === 1) return { ...base, id: "brute", name: "Heavy Hitter", icon: "⚒", description: "Defeat 2 brutes", goal: 2, rage: 25 };
      return { ...base, id: "freeze", name: "Cold Front", icon: "❄", description: `Freeze ${Math.min(5, 3 + cycle)} different enemies`, goal: Math.min(5, 3 + cycle), rage: 20 };
    default:
      return { ...base, id: "perfect", name: "Perfect Timing", icon: "»", description: `Perfect-dodge ${cycle ? 2 : 1} enemy ${cycle ? "attacks" : "attack"}`, goal: cycle ? 2 : 1, rage: 25 };
  }
}

export function wavePlan(wave: number, random = Math.random): WavePlan {
  const w = Math.max(1, Math.floor(wave));
  const contract = makeContract(w);
  if (early[w]) return { name: ["The First Rift", "Shadows Gather", "The Cold Front", "No Turning Back", "The Crimson Warlord"][w - 1], enemies: [...early[w]], contract };
  const boss = w % 5 === 0;
  const theme = themes[(w - 6) % themes.length];
  const count = boss ? 6 + w : 5 + Math.floor(w * 2.4);
  const enemies: EnemyKind[] = [];
  if (boss) enemies.push("boss");
  if (contract.id === "brute") enemies.push("brute", "brute");
  if (contract.id === "freeze" && !boss) enemies.push("grunt", "runner", "mage");
  while (enemies.length < count + (boss ? 1 : 0)) {
    const roll = random();
    let sum = 0;
    let kind: EnemyKind = "mage";
    for (let i = 0; i < kinds.length; i++) {
      sum += theme.weights[i];
      if (roll < sum) { kind = kinds[i]; break; }
    }
    enemies.push(kind);
  }
  if (boss) return { name: "The Crimson Warlord", enemies, contract };
  return { name: theme.name, enemies: shuffle(enemies, random), contract };
}

export function advanceContract(contract: Contract | null, event: ContractEvent, amount = 1): Contract | null {
  if (!contract || contract.status !== "active") return contract;
  if (contract.id === "flawless" && event === "hurt") return { ...contract, status: "failed" };
  let progress = contract.progress;
  if (contract.id === "combo" && event === "hit") progress = Math.max(progress, Math.min(contract.goal, amount));
  else if (contract.id === "flawless" && event === "clear") progress = 1;
  else if (contract.id === "freeze" && event === "freeze" || contract.id === "perfect" && event === "perfect" || contract.id === "boss" && event === "boss" || contract.id === "brute" && event === "brute" || contract.id === "kills" && event === "kill") progress = Math.min(contract.goal, progress + amount);
  if (progress === contract.progress) return contract;
  return { ...contract, progress, status: progress >= contract.goal ? "complete" : "active" };
}

export function availableUpgrades(upgrades: Upgrade[], counts: Record<string, number>): Upgrade[] {
  return upgrades.filter((u) => (counts[u.id] ?? 0) < u.maxStacks);
}

export function pickUpgrades(upgrades: Upgrade[], counts: Record<string, number>, previous: Upgrade[] = [], random = Math.random): Upgrade[] {
  const available = availableUpgrades(upgrades, counts);
  const old = new Set(previous.map((u) => u.id));
  const fresh = shuffle(available.filter((u) => !old.has(u.id)), random);
  const rest = shuffle(available.filter((u) => old.has(u.id)), random);
  return [...fresh, ...rest].slice(0, 3);
}

export function getBlessings(upgrades: Upgrade[], counts: Record<string, number>): Blessing[] {
  return upgrades.filter((u) => counts[u.id] > 0).map((u) => ({ id: u.id, name: u.name, icon: u.icon, count: counts[u.id] }));
}
