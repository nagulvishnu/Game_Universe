import { CHARACTERS, WEAPONS } from "./data.ts";
import type { CharacterId, Loadout, WeaponId } from "./data.ts";

const KEY = "riftbreaker.loadout.v1";
type StorageReader = Pick<Storage, "getItem">;
type StorageWriter = Pick<Storage, "setItem">;

export function normalizeLoadout(value: unknown): Loadout {
  const raw = value && typeof value === "object" ? value as Partial<Loadout> : {};
  const character = CHARACTERS.find((c) => c.id === raw.character) ?? CHARACTERS[0];
  const weapon = WEAPONS.find((w) => w.id === raw.weapon)?.id ?? character.starter;
  return { character: character.id, weapon };
}

export function chooseCharacter(id: CharacterId, current: Loadout): Loadout {
  const character = CHARACTERS.find((c) => c.id === id) ?? CHARACTERS[0];
  return { character: character.id, weapon: current.character === character.id ? current.weapon : character.starter };
}

export function chooseWeapon(id: WeaponId, current: Loadout): Loadout {
  return { character: current.character, weapon: WEAPONS.some((w) => w.id === id) ? id : current.weapon };
}

export function readLoadout(storage?: StorageReader): Loadout {
  try {
    const source = storage ?? globalThis.localStorage;
    return normalizeLoadout(JSON.parse(source.getItem(KEY) ?? "null"));
  } catch {
    return normalizeLoadout(null);
  }
}

export function writeLoadout(loadout: Loadout, storage?: StorageWriter) {
  try {
    (storage ?? globalThis.localStorage).setItem(KEY, JSON.stringify(normalizeLoadout(loadout)));
  } catch {
    // Storage may be unavailable in private or sandboxed contexts.
  }
}
