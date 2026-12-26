import { BALANCE } from "../data/balance";
import { BASE_ELEMENTS } from "../data/elements";
import { FusionRecipeDef, RECIPES, Requirements } from "../data/recipes";
import { ElementDef, Spell, SpellSlot, mkSpell } from "../types";

export interface FusionRecipe extends FusionRecipeDef {
  tags: string[];
  signature: Spell;
}

export interface Knowledge {
  discoveredElements: Set<string>;
  discoveredRecipes: Set<string>;
  level: number;
  masteryLevel: (element: string) => number;
}

export type ResolveResult =
  | { status: "invalid" }
  | { status: "unowned"; missing: string[] }
  | { status: "locked"; recipe: FusionRecipe; missing: string[] }
  | { status: "known"; recipe: FusionRecipe }
  | { status: "new"; recipe: FusionRecipe };

const sortKey = (a: string, b: string) => [a, b].sort().join("+");
const orderedKey = (a: string, b: string) => `${a}>${b}`;

export class FusionEngine {
  recipes = new Map<string, FusionRecipe>();
  elements = new Map<string, ElementDef>();
  private byKey = new Map<string, string>();

  constructor(base: ElementDef[] = BASE_ELEMENTS) {
    for (const e of base) this.elements.set(e.id, e);
  }

  /** Dynamically register a recipe. Returns an error string on failure (never throws). */
  register(def: FusionRecipeDef): { ok: true } | { ok: false; error: string } {
    const [a, b] = def.inputs;
    if (this.recipes.has(def.id) || this.elements.has(def.id)) return { ok: false, error: `Duplicate id ${def.id}` };
    if (!this.elements.has(a) || !this.elements.has(b)) return { ok: false, error: `${def.id}: unknown input (${a}, ${b})` };
    if (def.inputs.includes(def.id)) return { ok: false, error: `${def.id}: output equals input` };
    const k = def.ordered ? orderedKey(a, b) : sortKey(a, b);
    // duplicate prevention: an unordered recipe blocks both orders; an ordered one blocks only its order.
    if (this.byKey.has(k) || this.byKey.has(orderedKey(a, b)) || this.byKey.has(orderedKey(b, a)) || this.byKey.has(sortKey(a, b))) {
      return { ok: false, error: `${def.id}: duplicate recipe ${a} + ${b}` };
    }
    const ea = this.elements.get(a)!;
    const eb = this.elements.get(b)!;
    // An output can never be of an earlier generation than its most advanced input.
    const expected = Math.max(ea.generation, eb.generation);
    if (def.generation < Math.max(1, expected)) return { ok: false, error: `${def.id}: generation ${def.generation} < required ${expected}` };
    const tags = Array.from(new Set([...ea.tags, ...eb.tags]));
    const signature = this.buildSignature(def, tags);
    const recipe: FusionRecipe = { ...def, tags, signature };
    this.recipes.set(def.id, recipe);
    this.byKey.set(k, def.id);
    this.elements.set(def.id, this.buildElement(recipe));
    return { ok: true };
  }

  registerMany(defs: FusionRecipeDef[]) {
    const errors: string[] = [];
    // Register in generation order so inputs exist.
    for (const d of [...defs].sort((x, y) => x.generation - y.generation)) {
      const res = this.register(d);
      if (!res.ok) errors.push(res.error);
    }
    return errors;
  }

  private buildSignature(def: FusionRecipeDef, tags: string[]): Spell {
    const g = def.generation;
    return mkSpell({
      id: `fusion.${def.id}`,
      name: def.name,
      color: def.color,
      color2: def.color2,
      tags,
      category: `Fusion · Gen ${g}`,
      cost: BALANCE.fusionManaByGen[Math.min(g, 6)],
      cd: BALANCE.fusionCdByGen[Math.min(g, 6)],
      ...def.spell,
      damage: (def.spell.damage ?? 1) * BALANCE.fusionDamageScale,
    });
  }

  private buildElement(r: FusionRecipe): ElementDef {
    const s = r.signature;
    const g = r.generation;
    const firstStatus = s.status[0];
    const base = { color: r.color, color2: r.color2, tags: r.tags };
    const kit: Record<SpellSlot, Spell> = {
      primary: mkSpell({
        ...base, id: `${r.id}.primary`, name: `${r.name} Bolt`, kind: "bolt", category: "Basic projectile", cost: 5, cd: 0.34,
        damage: 0.9 + g * 0.1, speed: 46, size: 0.38, homing: s.homing * 0.4, chain: s.chain > 0 ? 1 : 0,
        pierce: s.pierce > 0 ? 1 : 0, bounce: s.bounce > 0 ? 1 : 0, leech: s.leech * 0.4,
        status: firstStatus ? [{ ...firstStatus, dur: Math.min(firstStatus.dur, 2.5), chance: 0.35 }] : [],
        desc: `Light ${r.name} bolt.`,
      }),
      alt: { ...s, id: `${r.id}.alt`, category: "Signature spell" },
      aoe: mkSpell({
        ...base, id: `${r.id}.aoe`, name: `${r.name} Burst`, kind: "nova", category: "Area attack", cost: 26, cd: 9,
        radius: Math.max(7.5, Math.min(14, s.radius * 0.7)), damage: 2.2 + g * 0.5, knockback: s.knockback > 0 ? s.knockback : 4,
        status: s.status.map((x) => ({ ...x, dur: Math.min(x.dur, 4) })), heal: s.heal * 0.4, cleanse: s.cleanse, desc: `Burst of ${r.name} around you.`,
      }),
      utility: mkSpell({
        ...base, id: `${r.id}.utility`, name: `${r.name} Ward`, kind: "shield", category: "Defense / utility", cost: 20, cd: 11,
        shield: 60 + g * 25, duration: 6, radius: 3.2, reflect: s.reflect, tick: 0.5, damage: 0.3,
        status: firstStatus ? [{ ...firstStatus, dur: Math.min(firstStatus.dur, 2) }] : [], selfStatus: s.selfStatus, desc: `A ward of ${r.name} with a damaging aura.`,
      }),
      ultimate: mkSpell({
        ...s, id: `${r.id}.ultimate`, name: `Grand ${r.name}`, category: "Ultimate", cost: 0, cd: 1, ultimate: true,
        damage: s.damage * 2.1, radius: s.radius * 1.4, duration: s.duration * 1.3, count: Math.ceil(s.count * 1.5),
        heal: s.heal * 1.5, shield: s.shield * 1.4,
      }),
    };
    return {
      id: r.id, name: r.name, generation: r.generation, color: r.color, color2: r.color2, icon: r.icon, theme: r.theme,
      role: r.role, desc: r.desc, statuses: s.status.map((x) => x.id), tags: r.tags, kit,
      upgrades: ["Fusion spells scale with the mastery and skill upgrades of their component elements."],
    };
  }

  find(a: string, b: string): FusionRecipe | undefined {
    const id = this.byKey.get(sortKey(a, b)) ?? this.byKey.get(orderedKey(a, b));
    return id ? this.recipes.get(id) : undefined;
  }

  missingRequirements(req: Requirements | undefined, k: Knowledge): string[] {
    const out: string[] = [];
    if (!req) return out;
    if (req.level && k.level < req.level) out.push(`Player level ${req.level}`);
    for (const m of req.mastery ?? []) {
      if (k.masteryLevel(m.element) < m.level) out.push(`${this.elements.get(m.element)?.name ?? m.element} mastery ${m.level}`);
    }
    for (const rid of req.recipes ?? []) if (!k.discoveredRecipes.has(rid)) out.push(`Discover ${this.recipes.get(rid)?.name ?? rid}`);
    return out;
  }

  /** Check what a given pair of elements would do for this player. */
  resolve(a: string, b: string, k: Knowledge): ResolveResult {
    const missingOwn = [a, b].filter((x) => !k.discoveredElements.has(x));
    if (missingOwn.length) return { status: "unowned", missing: missingOwn };
    const recipe = this.find(a, b);
    if (!recipe) return { status: "invalid" };
    if (k.discoveredRecipes.has(recipe.id)) return { status: "known", recipe };
    const missing = this.missingRequirements(recipe.requires, k);
    if (missing.length) return { status: "locked", recipe, missing };
    return { status: "new", recipe };
  }

  get(id: string) {
    return this.elements.get(id);
  }

  search(query: string, filter: { generation?: number; discovered?: Set<string>; state?: "all" | "found" | "locked"; includeSecret?: boolean } = {}) {
    const q = query.trim().toLowerCase();
    return [...this.recipes.values()].filter((r) => {
      if (filter.generation !== undefined && r.generation !== filter.generation) return false;
      const found = filter.discovered?.has(r.id) ?? false;
      if (r.secret && !found && !filter.includeSecret) return false;
      if (filter.state === "found" && !found) return false;
      if (filter.state === "locked" && found) return false;
      if (!q) return true;
      return found ? (r.name.toLowerCase().includes(q) || r.inputs.some((i) => i.includes(q)) || r.role.toLowerCase().includes(q)) : false;
    });
  }

  /** Validate the whole library. Returns problems (empty = healthy). */
  validate(): string[] {
    const problems: string[] = [];
    const seen = new Set<string>();
    for (const r of this.recipes.values()) {
      const k = sortKey(...r.inputs);
      if (seen.has(k)) problems.push(`Duplicate inputs ${k}`);
      seen.add(k);
      for (const i of r.inputs) if (!this.elements.has(i)) problems.push(`${r.id}: missing input ${i}`);
      if (!r.signature.desc) problems.push(`${r.id}: missing spell description`);
      if (r.signature.cost <= 0) problems.push(`${r.id}: no mana cost`);
      for (const req of r.requires?.mastery ?? []) if (!this.elements.has(req.element)) problems.push(`${r.id}: bad mastery req`);
    }
    return problems;
  }
}

let _engine: FusionEngine | null = null;
export function getEngine(): FusionEngine {
  if (!_engine) {
    _engine = new FusionEngine();
    const errs = _engine.registerMany(RECIPES);
    if (errs.length && typeof console !== "undefined") console.warn("[fusion] recipe registration errors", errs);
  }
  return _engine;
}

/** Plugin API: register new recipes at runtime (mods / future content). */
export function registerRecipes(defs: FusionRecipeDef[]) {
  return getEngine().registerMany(defs);
}
