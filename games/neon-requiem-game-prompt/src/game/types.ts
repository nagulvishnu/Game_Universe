export type WeaponId = "katana" | "dual" | "heavy" | "pistols" | "rifle" | "scythe";

export type AttrKey =
  | "health"
  | "energy"
  | "stamina"
  | "attack"
  | "defense"
  | "critChance"
  | "critDamage"
  | "speed"
  | "power"
  | "recovery";

export interface Appearance {
  hair: number;
  hairColor: string;
  eyeColor: string;
  outfit: number;
  armorStyle: number;
  accessory: number;
  weaponSkin: number;
  energyColor: string;
}

export type CurrencyKey = "credits" | "shards" | "scrip";

export interface QuestProgress {
  stage: number;
  count: number;
  done: boolean;
  /** ids already counted for interact objectives */
  seen: string[];
}

export interface SaveData {
  version: number;
  name: string;
  appearance: Appearance;
  level: number;
  xp: number;
  attrPoints: number;
  skillPoints: number;
  attributes: Record<AttrKey, number>;
  skills: string[];
  inventory: Record<string, number>;
  weapons: WeaponId[];
  equippedWeapon: WeaponId;
  weaponLevels: Partial<Record<WeaponId, number>>;
  weaponMods: Partial<Record<WeaponId, string>>;
  armor: string[];
  armorLevels: Record<string, number>;
  equippedArmor: string;
  implants: string[];
  equippedAbility: string;
  wheel: string[];
  currency: Record<CurrencyKey, number>;
  quests: Record<string, QuestProgress>;
  trackedQuest: string;
  flags: Record<string, number>;
  relations: { mara: number; orchid: number; lyra: number; ren: number };
  discovered: string[];
  opened: string[];
  logs: string[];
  bosses: string[];
  terminals: string[];
  trials: Record<string, number>;
  playtime: number;
  position: [number, number, number];
  timeOfDay: number;
  ending: string;
}

export interface Settings {
  quality: "low" | "medium" | "high" | "ultra";
  adaptive: boolean;
  music: number;
  sfx: number;
  ambient: number;
  dialogue: number;
  sensitivity: number;
  invertY: boolean;
  shake: number;
  difficulty: "story" | "normal" | "hard";
  vibration: boolean;
  showFps: boolean;
  touch: boolean;
  keys: Record<string, string>;
}

export const DEFAULT_KEYS: Record<string, string> = {
  forward: "KeyW",
  back: "KeyS",
  left: "KeyA",
  right: "KeyD",
  jump: "Space",
  sprint: "ShiftLeft",
  walk: "KeyV",
  dodge: "ControlLeft",
  dodgeAlt: "KeyC",
  interact: "KeyE",
  ability: "KeyQ",
  skill: "KeyR",
  finisher: "KeyF",
  grapple: "KeyG",
  lock: "KeyT",
  vehicle: "KeyX",
  heal: "KeyH",
  restore: "KeyJ",
  inventory: "Tab",
  map: "KeyM",
  journal: "KeyL",
  skills: "KeyK",
};

export const DEFAULT_SETTINGS: Settings = {
  quality: "high",
  adaptive: true,
  music: 0.55,
  sfx: 0.7,
  ambient: 0.5,
  dialogue: 0.8,
  sensitivity: 1,
  invertY: false,
  shake: 1,
  difficulty: "normal",
  vibration: true,
  showFps: false,
  touch: false,
  keys: { ...DEFAULT_KEYS },
};

export interface DialogueLine {
  who: string;
  text: string;
}

export interface DialogueChoice {
  text: string;
  /** effects applied when chosen */
  flag?: [string, number];
  relation?: Partial<SaveData["relations"]>;
  next?: DialogueLine[];
}

export interface Conversation {
  lines: DialogueLine[];
  choices?: DialogueChoice[];
}
