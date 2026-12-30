import * as THREE from "three";
import { hashString, makeRng } from "../core/random";
import { Humanoid, locomotionPose, type Locomotion, type Look } from "../entities/humanoid";
import { disposeTree } from "../render/geo";
import { settlementLayout, type Service, type ServiceType } from "../render/structures";
import { LOCATIONS, type WorldLocation } from "../world/locations";

export type NpcRole = ServiceType | "citizen" | "guard" | "elder" | "herbalist" | "smith" | "fisher";

export interface Npc {
  id: string;
  name: string;
  role: NpcRole;
  loc: WorldLocation;
  model: Humanoid;
  pos: THREE.Vector3;
  yaw: number;
  home: [number, number];
  work: [number, number];
  target: [number, number];
  wait: number;
  phase: number;
  patrolIndex: number;
  indoors: boolean;
  talking: number;
  /** A named resident's own line of dialogue, when they have one. */
  line?: string;
}

/** One named resident per city, each speaking about the sub-region the city sits in. */
const NAMED_RESIDENTS: Record<string, { name: string; line: string; look: Look }> = {
  "city-relay-haven": { name: "Maerwen Ashgrove", line: "The old relay towers remember every signal we ever sent. Some of them still answer.", look: { hair: 0xd8d8e0, hairStyle: 2, tunic: 0x4f8a5b, eyes: "#4a9a5a" } },
  "city-greenmoor-depot": { name: "Sela Thornwick", line: "Build high, friend. The bramble grows over anything left on the ground.", look: { hair: 0xb5651d, hairStyle: 1, tunic: 0x6b8f3c, eyes: "#8a5a30" } },
  "city-icerail-station": { name: "Bjorn Icebrand", line: "The rail line goes quiet in the blizzard. Keep your voice low and your footing lower.", look: { hair: 0xe8e8f0, tunic: 0x4a5a7a, eyes: "#2b7fd8" } },
  "city-northwatch-array": { name: "Ilse Frostmantle", line: "The sensor masts hum when the ice cracks. Never cross the frozen lake at dusk.", look: { hair: 0xd0c8e0, hairStyle: 2, tunic: 0x6a8fb0, eyes: "#7ab0d8" } },
  "city-solene-dome": { name: "Tamir al-Rahn", line: "Drink before you are thirsty. The dunes bury the pipelines and forget nothing.", look: { hair: 0x20202a, tunic: 0xd9a84a, eyes: "#8a5a30" } },
  "city-mirage-checkpoint": { name: "Yara Sandwell", line: "The road you see at noon is never the road that is there at dusk. Trust the markers.", look: { hair: 0x3b2a20, hairStyle: 1, tunic: 0xc9704a, eyes: "#8a5a30" } },
  "city-port-helix": { name: "Captain Oren Tidewell", line: "Our beacon has guided ships home for a hundred years. Mind the wrecks past the bay.", look: { hair: 0x7a6a5a, tunic: 0x2f5f9a, eyes: "#2b7fd8" } },
  "city-tidewatch": { name: "Nell Brightwater", line: "Listen for the whistle at the cliffs. It means the storms are close.", look: { hair: 0xe8c36a, hairStyle: 1, tunic: 0x3f9fc4, eyes: "#2b7fd8" } },
  "city-cinder-foundry": { name: "Dorn Emberlock", line: "The furnaces run day and night. Carry water and keep clear of the slag pours.", look: { hair: 0x20202a, tunic: 0x8a3a2e, eyes: "#c0392b" } },
  "city-prism-works": { name: "Lira Glasswing", line: "The shimmer caverns throw your own light back. Trust the sound more than the sight.", look: { hair: 0xb9b2dd, hairStyle: 2, tunic: 0x6a4fc4, eyes: "#7a4ab0" } },
  "city-skyrest-platform": { name: "Caelan Starwright", line: "The sky-platforms drift on the winds. Some of the old relays still hum at night.", look: { hair: 0xf2d27a, hairStyle: 2, tunic: 0xe9b84a, eyes: "#8fb7ff" } },
  "city-last-beacon": { name: "Old Wendel Hart", line: "The old roads were swallowed by the wilds long ago. Follow the beacon, not the paths.", look: { hair: 0xd0d0d0, tunic: 0x6a5a3c, eyes: "#8a7a5a" } },
};

const NAMES = ["Ada", "Bram", "Cael", "Dori", "Edda", "Finn", "Greta", "Hollis", "Isla", "Joren", "Kesta", "Lio", "Mira", "Nils", "Oona", "Perrin", "Runa", "Soren", "Tamsin", "Ulric", "Vera", "Wren", "Ysa", "Zev"];
const TITLES: Partial<Record<NpcRole, string>> = { merchant: "Merchant", blacksmith: "Blacksmith", inn: "Innkeeper", guild: "Guild Clerk", stable: "Stablehand", harbor: "Harbourmaster", guard: "Guard", citizen: "Villager" };

/** Named Halvar Station characters are the story quest givers. */
const HEARTH: Partial<Record<ServiceType, [NpcRole, string]>> = { blacksmith: ["smith", "Bram the Fabricator"] };

export function createSettlementNpcs(loc: WorldLocation): Npc[] {
  const rng = makeRng(hashString(loc.id) + 99);
  const { houses, services } = settlementLayout(loc);
  const npcs: Npc[] = [];
  const pick = <T,>(a: T[]) => a[Math.floor(rng() * a.length)];
  const homeSpot = (): [number, number] => {
    const h = houses.length ? pick(houses) : { x: 25, z: 25, rot: 0, d: 4 };
    return [h.x + Math.sin(h.rot) * (h.d / 2 + 1.2), h.z + Math.cos(h.rot) * (h.d / 2 + 1.2)];
  };
  const add = (role: NpcRole, name: string, work: [number, number], look: Look, weapon?: "spear") => {
    const model = new Humanoid(look, false);
    if (weapon) model.setWeapon(weapon, 0xc9d3de);
    const home = homeSpot();
    npcs.push({
      id: `${loc.id}:${role}:${npcs.length}`, name, role, loc, model, work, home, target: [work[0], work[1]], wait: rng() * 3, phase: rng() * 6, patrolIndex: Math.floor(rng() * 4), indoors: false, talking: 0,
      pos: new THREE.Vector3(loc.x + work[0], loc.y, loc.z + work[1]), yaw: rng() * 6,
    });
  };
  const look = (tunic?: number): Look => ({
    hair: pick([0x3b2a20, 0xb5651d, 0xe8c36a, 0x20202a, 0x9c4a3e, 0xd8d8e0, 0x4a6fbf]), hairStyle: Math.floor(rng() * 3), tunic: tunic ?? pick([0x8a5a44, 0x4f8a5b, 0x6a6fae, 0xb0605a, 0xc9974a, 0x6b8f9c]),
    pants: pick([0x3d3a45, 0x5a4636, 0x36505a]), skin: pick([0xffdcc2, 0xf0c09a, 0xc98f68, 0x9a6448]), eyes: pick(["#2b7fd8", "#4a9a5a", "#8a5a30", "#7a4ab0"]),
  });
  const behind = (s: Service): [number, number] => {
    const a = Math.atan2(-s.x, -s.z);
    return [s.x - Math.sin(a) * 1.5, s.z - Math.cos(a) * 1.5];
  };
  for (const s of services) {
    if (s.type === "waystone") continue;
    const special = loc.id === "hearthvale" ? HEARTH[s.type] : undefined;
    add(special?.[0] ?? s.type, special?.[1] ?? `${pick(NAMES)} the ${TITLES[s.type]}`, behind(s), look(s.type === "blacksmith" ? 0x55555f : undefined));
  }
  if (loc.id === "hearthvale") {
    add("elder", "Dispatcher Maren", [3.5, 6], { hair: 0xe8e8f0, hairStyle: 2, tunic: 0x6a4a9a, trim: 0xf2c14e, cape: 0x4a2f70, eyes: "#7a4ab0" });
    add("herbalist", "Pip the Medic", [-7, 4], { hair: 0x5fae5a, hairStyle: 1, tunic: 0xd9b45a, eyes: "#4a9a5a" });
    add("fisher", "Dockmaster Teague", [-18, 3], { hair: 0xd0d0d0, tunic: 0x3f6f8a, eyes: "#2b7fd8" });
    add("guard", "Captain Rhea", [6, 26], { hair: 0xc0392b, hairStyle: 1, armor: 0xb9c4d2, helmet: 0xb9c4d2, tunic: 0x9c3b3b, cape: 0x9c3b3b }, "spear");
  }
  const city = loc.kind === "city";
  const named = NAMED_RESIDENTS[loc.id];
  if (named) {
    add("citizen", named.name, [(rng() - 0.5) * 16, (rng() - 0.5) * 16], named.look);
    npcs[npcs.length - 1].line = named.line;
  }
  for (let i = 0; i < (city ? 9 : 4); i++) add("citizen", pick(NAMES), [(rng() - 0.5) * 30, (rng() - 0.5) * 30], look());
  for (let i = 0; i < (city ? 4 : 1); i++) add("guard", `Guard ${pick(NAMES)}`, [(rng() - 0.5) * 20, 26], { armor: 0xaab4c4, helmet: 0xaab4c4, tunic: 0x35508a, hair: 0x3b2a20 }, "spear");
  return npcs;
}

const KEEPERS: NpcRole[] = ["merchant", "blacksmith", "inn", "guild", "stable", "harbor", "smith"];

export function updateNpc(n: Npc, dt: number, t: number, hour: number, weather: string, player: THREE.Vector3, resolve: (p: THREE.Vector3, r: number) => boolean, groundAt: (x: number, z: number) => number) {
  const wet = weather === "rain" || weather === "storm";
  const night = hour >= 21 || hour < 6;
  const distance = n.pos.distanceTo(player);
  n.talking = Math.max(0, n.talking - dt);
  let anim: Locomotion = "idle";
  // daily schedule: shops 7-21, villagers gather at midday and evening, everyone but guards sleeps
  let goal: [number, number] = n.target;
  let stationary = false;
  if (n.role === "guard") {
    const R = n.loc.kind === "city" ? n.loc.radius * 0.85 : 30;
    const points: [number, number][] = [[4, R], [R, 4], [-4, -R], [-R, -4]];
    if (Math.hypot(n.pos.x - n.loc.x - points[n.patrolIndex][0], n.pos.z - n.loc.z - points[n.patrolIndex][1]) < 2) n.patrolIndex = (n.patrolIndex + 1) % 4;
    goal = points[n.patrolIndex];
  } else if (n.role === "elder") {
    goal = night ? n.home : n.work;
    stationary = true;
  } else if (KEEPERS.includes(n.role)) {
    const open = n.role === "inn" || (hour >= 7 && hour < 21);
    goal = open ? n.work : n.home;
    stationary = true;
  } else if (night || (wet && n.role === "citizen")) goal = n.home;
  else {
    n.wait -= dt;
    if (n.wait <= 0) {
      n.wait = 5 + Math.random() * 10;
      const gathering = (hour >= 11.5 && hour < 13.5) || (hour >= 18 && hour < 21);
      const spread = gathering ? 9 : 34;
      n.target = n.role === "citizen" ? [(Math.random() - 0.5) * spread, (Math.random() - 0.5) * spread] : [n.work[0] + (Math.random() - 0.5) * 6, n.work[1] + (Math.random() - 0.5) * 6];
    }
    goal = n.target;
  }
  const gx = n.loc.x + goal[0], gz = n.loc.z + goal[1];
  const d = Math.hypot(gx - n.pos.x, gz - n.pos.z);
  const goingHome = goal === n.home;
  if (n.indoors) {
    if (!goingHome) n.indoors = false;
  } else if (goingHome && d < 1.6) n.indoors = true;

  const facePlayer = n.talking > 0 || (distance < 3.5 && (stationary || d < 1.2));
  if (facePlayer) {
    n.yaw = Math.atan2(player.x - n.pos.x, player.z - n.pos.z);
    anim = n.talking > 0 ? "talk" : "idle";
  } else if (d > 0.8) {
    const speed = wet ? 3 : 1.4;
    const step = Math.min(d, speed * dt);
    const before = n.pos.clone();
    n.pos.x += ((gx - n.pos.x) / d) * step;
    n.pos.z += ((gz - n.pos.z) / d) * step;
    if (resolve(n.pos, 0.35)) {
      // slide around whatever is in the way
      n.pos.x += (-(gz - before.z) / d) * step * 0.9;
      n.pos.z += ((gx - before.x) / d) * step * 0.9;
    }
    n.yaw = Math.atan2(n.pos.x - before.x, n.pos.z - before.z);
    n.phase += step * (wet ? 2.4 : 3.4);
    anim = wet ? "run" : "walk";
  } else if (stationary) {
    n.yaw = Math.atan2(n.loc.x - n.pos.x, n.loc.z - n.pos.z);
    anim = (n.role === "blacksmith" || n.role === "smith") && !goingHome ? "work" : "idle";
  } else if (n.role === "citizen") anim = Math.sin(t * 0.2 + n.phase) > 0.3 ? "talk" : "idle";

  n.model.root.visible = !n.indoors && distance < 130;
  if (!n.model.root.visible) return;
  n.pos.y = groundAt(n.pos.x, n.pos.z);
  n.model.root.position.copy(n.pos);
  n.model.root.rotation.y = n.yaw;
  n.model.apply(locomotionPose(anim, t + n.phase, n.phase, n.role === "guard" ? "spear" : null), dt, 10);
  n.model.flutter(t, anim === "idle" ? 0.5 : 2);
}

export function disposeNpc(n: Npc) {
  n.model.root.removeFromParent();
  disposeTree(n.model.root);
}

const direction = (dx: number, dz: number) => ["north", "north-east", "east", "south-east", "south", "south-west", "west", "north-west"][Math.round(((Math.atan2(dx, -dz) + Math.PI * 2) % (Math.PI * 2)) / (Math.PI / 4)) % 8];

/** Real directions to the nearest undiscovered place, so rumours are worth following. */
export function rumour(from: WorldLocation, discovered: string[], seed: number): { text: string; target?: WorldLocation } {
  const unknown = LOCATIONS.filter((l) => l.id !== from.id && !discovered.includes(l.id));
  if (!unknown.length) return { text: "You've seen more of this world than any storyteller I know." };
  const kinds = ["dungeon", "boss", "landmark", "village"] as const;
  const kind = kinds[seed % kinds.length];
  const pool = unknown.filter((l) => l.kind === kind);
  const target = (pool.length ? pool : unknown).reduce((a, b) => (Math.hypot(a.x - from.x, a.z - from.z) < Math.hypot(b.x - from.x, b.z - from.z) ? a : b));
  const dist = Math.hypot(target.x - from.x, target.z - from.z);
  const where = `${dist > 1000 ? `${(dist / 1000).toFixed(1)} km` : `${Math.round(dist / 50) * 50} metres`} to the ${direction(target.x - from.x, target.z - from.z)}`;
  const lead = {
    boss: `Keep your voice down... something enormous lairs at ${target.name},`,
    dungeon: `A shepherd swears he found stairs going down at ${target.name},`,
    landmark: `You should see ${target.name} before you die. It's`,
    village: `Friends of mine settled in ${target.name},`,
    city: `The great city of ${target.name} lies`,
  }[target.kind];
  return { text: `${lead} ${where}.`, target };
}
