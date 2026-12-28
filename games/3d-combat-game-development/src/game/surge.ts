import type { EnemyKind, SurgeState } from "./data.ts";

export const SURGE = {
  opensIn: 6,
  duration: 18,
  charge: 3,
  radius: 3.2,
  notice: 3,
  reward: 350,
  rage: 25,
  heal: 15,
  buff: 14,
  damage: 1.3,
  speed: 1.15,
} as const;

export function hasSurge(wave: number): boolean {
  return wave >= 2 && (wave % 5 === 2 || wave % 5 === 4);
}

export function surgePosition(player: { x: number; z: number }, arenaRadius: number, random = Math.random): { x: number; z: number } {
  const base = random() * Math.PI * 2;
  const distance = 8 + random() * 3;
  const limit = arenaRadius - 4;
  let best = { x: 0, z: 0 };
  let bestDistance = -1;
  for (let i = 0; i < 8; i++) {
    const angle = base + i * Math.PI / 4;
    let x = player.x + Math.cos(angle) * distance;
    let z = player.z + Math.sin(angle) * distance;
    const length = Math.hypot(x, z);
    if (length > limit) { x *= limit / length; z *= limit / length; }
    const away = Math.hypot(x - player.x, z - player.z);
    if (away > bestDistance) { best = { x, z }; bestDistance = away; }
    if (away >= 7) return { x, z };
  }
  return best;
}

export function createSurge(player: { x: number; z: number }, arenaRadius: number, random = Math.random): SurgeState {
  return { phase: "waiting", ...surgePosition(player, arenaRadius, random), opensIn: SURGE.opensIn, remaining: SURGE.duration, charge: 0, notice: 0 };
}

export function stepSurge(state: SurgeState | null, dt: number, player: { x: number; z: number }): { state: SurgeState | null; event: "opened" | "sealed" | "erupted" | null } {
  if (!state || dt <= 0 || state.phase === "done") return { state, event: null };
  if (state.phase === "waiting") {
    const opensIn = Math.max(0, state.opensIn - dt);
    return opensIn <= 0 ? { state: { ...state, phase: "active", opensIn: 0 }, event: "opened" } : { state: { ...state, opensIn }, event: null };
  }
  if (state.phase === "active") {
    const remaining = Math.max(0, state.remaining - dt);
    const inside = Math.hypot(player.x - state.x, player.z - state.z) <= SURGE.radius;
    const charge = inside ? Math.min(SURGE.charge, state.charge + dt) : state.charge;
    if (charge >= SURGE.charge) return { state: { ...state, phase: "sealed", remaining, charge, notice: SURGE.notice }, event: "sealed" };
    if (remaining <= 0) return { state: { ...state, phase: "erupted", remaining, charge, notice: SURGE.notice }, event: "erupted" };
    return { state: { ...state, remaining, charge }, event: null };
  }
  const notice = Math.max(0, state.notice - dt);
  return { state: { ...state, notice, phase: notice <= 0 ? "done" : state.phase }, event: null };
}

export function surgeEnemies(wave: number): EnemyKind[] {
  return wave >= 4 ? ["runner", "runner", "mage"] : ["runner", "runner", "runner"];
}
