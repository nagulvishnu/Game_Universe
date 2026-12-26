import * as THREE from "three";
import { ABILITIES, ELEMENTS, WEAPONS, type AbilityKind, type Attack, type ElementId, type WeaponDef } from "./data/combat";
import { ITEMS } from "./data/items";
import { resolveElement, type Hit, type Target } from "./entity";
import { Telegraph, inShape, type Shape } from "./vfx";
import { Creature } from "./creatures";
import { height } from "./world/terrain";
import { audio } from "./audio";
import { addItem, addXp, bestiary, game, questEvent, toast } from "./state";
import type { Engine } from "./engine";

interface Projectile {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  enemy: boolean;
  damage: number;
  element?: ElementId;
  color: number;
  radius: number;
  pierce: boolean;
  splash: number;
  stagger: number;
  knock: number;
  crit: boolean;
  heavy: boolean;
  hit: Set<Target>;
}

export interface HazardOpts {
  shape: Shape;
  delay: number;
  damage: number;
  element?: ElementId;
  owner?: { alive: boolean };
  ground?: boolean; // can be jumped over
  linger?: number;
  lingerDamage?: number;
  chill?: boolean;
  onLand?: () => void;
  silent?: boolean;
}
interface Hazard extends HazardOpts {
  t: number;
  tg: Telegraph;
  landed: boolean;
  tick: number;
}

const UP = new THREE.Vector3(0, 1, 0);

export class Combat {
  projectiles: Projectile[] = [];
  hazards: Hazard[] = [];
  private timeline: { t: number; fn: () => void }[] = [];
  private projGeo = new THREE.SphereGeometry(1, 8, 6);
  private arrowGeo = new THREE.ConeGeometry(0.5, 4, 5).rotateX(Math.PI / 2);
  combo = 0;
  comboTimer = 0;
  private lastImbueProc = 0;

  constructor(private g: Engine) {}

  after(delay: number, fn: () => void) {
    this.timeline.push({ t: delay, fn });
  }

  targets(): Target[] {
    const out: Target[] = [];
    for (const c of this.g.creatures.list) if (c.alive) out.push(c);
    for (const b of this.g.bosses) if (b.alive && b.targetable) out.push(b);
    for (const d of this.g.dummies) if (d.alive && d.targetable) out.push(d);
    return out;
  }

  inRadius(c: THREE.Vector3, r: number) {
    return this.targets().filter((t) => Math.hypot(t.pos.x - c.x, t.pos.z - c.z) < r + t.radius && Math.abs(t.pos.y - c.y) < 9);
  }

  inArc(origin: THREE.Vector3, yaw: number, range: number, arc: number) {
    return this.targets().filter((t) => {
      const dx = t.pos.x - origin.x, dz = t.pos.z - origin.z, d = Math.hypot(dx, dz);
      if (d > range + t.radius) return false;
      if (t.pos.y - origin.y > 4 || origin.y - (t.pos.y + t.height) > 2.5) return false;
      if (d < t.radius + 0.9 || arc > 6) return true;
      let a = Math.atan2(dx, dz) - yaw;
      a = Math.atan2(Math.sin(a), Math.cos(a));
      return Math.abs(a) < arc / 2 + Math.atan2(t.radius, d);
    });
  }

  /** Central damage pipeline for anything the hero (or their summons) deals. */
  damage(t: Target, hit: Hit): number {
    if (!t.alive) return 0;
    const g = this.g;
    const stats = g.stats;
    let label = "";
    if (!hit.dot) {
      const wet = g.world.weather === "rain" || g.world.weather === "storm" || g.player.swimming;
      const r = resolveElement(t, hit, wet, stats.comboElement);
      hit.amount *= r.mult;
      label = r.label;
      if (hit.crit) hit.amount *= stats.critDmg;
    }
    hit.amount *= g.damageMult * (0.93 + Math.random() * 0.14);
    hit.stagger *= stats.stagger;
    const dealt = t.takeHit(hit);
    if (dealt <= 0) {
      if (!hit.dot) g.floater(t.pos, t.height, "IMMUNE", "immune");
      return 0;
    }
    const at = hit.point ?? t.pos.clone().setY(t.pos.y + t.height * 0.6);
    g.floater(at, 0.3, `${Math.round(dealt)}${label ? ` ${label}` : ""}`, hit.dot ? "dot" : hit.crit ? "crit" : label === "RESIST" ? "resist" : label ? "weak" : "normal");
    if (!hit.dot) {
      const color = hit.element ? ELEMENTS[hit.element].color : 0xfff0c0;
      g.vfx.burst(at, color, hit.crit || hit.heavy ? 18 : 8, hit.heavy ? 9 : 6, hit.heavy ? 0.4 : 0.25, 0.4);
      if (hit.crit) g.vfx.shockwave(at, 0xffe070, 2.4, 0.3);
      audio.sfx(hit.crit ? "crit" : "hit");
      this.combo++;
      this.comboTimer = 3.2;
      g.player.ult = Math.min(100, g.player.ult + (hit.heavy ? 3.5 : 1.6) * stats.ultGain);
      if (label === "SHATTER") {
        g.vfx.burst(at, 0xc8f4ff, 40, 11, 0.4, 0.8);
        audio.sfx("ice");
      }
    }
    if (stats.lifesteal) g.heal(dealt * stats.lifesteal, true);
    if (!t.alive && t instanceof Creature) this.reward(t);
    return dealt;
  }

  private reward(c: Creature) {
    const g = this.g;
    const d = c.def;
    audio.sfx("die");
    g.vfx.burst(c.pos.clone().setY(c.pos.y + c.height * 0.5), d.colors[2] || 0xd8c8ff, 26, 6, 0.4, 0.9, -1);
    const b = bestiary(d.id);
    b.kills++;
    const p = game.profile;
    const stats = g.stats;
    const xp = Math.round(d.xp * (c.maxHp / d.hp));
    addXp(xp);
    const gold = d.temper === "passive" ? 0 : Math.round(d.xp * (0.25 + Math.random() * 0.25));
    p.gold += gold;
    for (const [item, chance] of d.drops) {
      if (ITEMS[item] && Math.random() < chance * (1 + stats.luck * 0.01)) addItem(item, 1);
    }
    g.floater(c.pos, c.height + 0.4, `+${xp} XP`, "xp");
    questEvent("kill", d.id);
    g.modes.onKill(c);
    if (d.temper === "legendary") {
      toast(`Legendary creature felled: ${d.name}`, "quest");
      g.onLegendaryKill(d.id);
    }
  }

  private rollCrit(bonus = 0) {
    return Math.random() < this.g.stats.crit + bonus;
  }

  // ---------- weapons ----------
  private weaponPower(w: WeaponDef) {
    return this.g.stats.attack * w.power * this.g.modes.attackBonus;
  }

  private imbueElement(): ElementId | undefined {
    const p = game.profile;
    if (p.imbue && this.g.player.mp > 2) return p.element;
    const gear = p.gear.find((x) => x.uid === p.equipped[`weapon:${p.weapon}`]);
    return gear?.enchant;
  }

  private onImbuedHit(t: Target, dealt: number, element: ElementId) {
    const g = this.g;
    const now = g.clock;
    if (element === "shadow") g.heal(dealt * 0.06, true);
    else if (element === "light") g.player.mp = Math.min(g.stats.maxMana, g.player.mp + 2);
    if (now - this.lastImbueProc < 0.3) return;
    this.lastImbueProc = now;
    const from = t.pos.clone().setY(t.pos.y + t.height * 0.6);
    if (element === "lightning") {
      for (const o of this.inRadius(t.pos, 7).filter((x) => x !== t).slice(0, 3)) {
        const to = o.pos.clone().setY(o.pos.y + o.height * 0.6);
        g.vfx.bolt(from, to, 0xd8c0ff, 0.06);
        this.damage(o, { amount: dealt * 0.4, element, stagger: 4, knock: 1, from, crit: false });
      }
    } else if (element === "wind") {
      g.vfx.shockwave(from, 0x8dffc4, 3.4, 0.3);
      for (const o of this.inRadius(t.pos, 3).filter((x) => x !== t)) this.damage(o, { amount: dealt * 0.3, element, stagger: 4, knock: 6, from: g.player.pos, crit: false });
    }
  }

  private finished = new WeakMap<Target, number>();
  private finishable(t: Target) {
    const state = (t as { state?: string }).state;
    return state === "stagger" && this.g.clock - (this.finished.get(t) ?? -99) > 6;
  }

  private strike(t: Target, amount: number, atk: Attack, element: ElementId | undefined, heavy: boolean, from: THREE.Vector3) {
    const stagger = element === "light" ? atk.stagger * 1.4 : atk.stagger;
    // finishing blow: a heavy strike on a staggered foe
    if (heavy && this.finishable(t)) {
      this.finished.set(t, this.g.clock);
      amount *= t.isBoss ? 2 : 3;
      this.g.slowmo(0.8, 0.25);
      this.g.hitstop(0.2);
      this.g.vfx.shake = 1;
      const at = t.pos.clone().setY(t.pos.y + t.height * 0.55);
      this.g.floater(at, 1.2, "FINISHER", "crit");
      this.g.vfx.shockwave(at, 0xffffff, 7, 0.5);
      this.g.vfx.burst(at, 0xffe890, 50, 13, 0.45, 0.8);
      this.g.vfx.bolt(at.clone().add(new THREE.Vector3(-3, 2.5, 0)), at.clone().add(new THREE.Vector3(3, -1.5, 0)), 0xffffff, 0.2, 0.45, 0);
      audio.sfx("boom");
    }
    const dealt = this.damage(t, { amount, element, stagger, knock: atk.knock, from, crit: this.rollCrit(WEAPONS[game.profile.weapon].crit), heavy });
    if (dealt > 0 && element) this.onImbuedHit(t, dealt, element);
    return dealt;
  }

  /** Execute the active frame of a weapon attack. */
  attack(atk: Attack, w: WeaponDef, kind: "light" | "heavy" | "charged" | "special", aim: THREE.Vector3) {
    const g = this.g;
    const p = g.player;
    const element = this.imbueElement();
    if (game.profile.imbue && p.mp > 2) p.mp -= kind === "light" ? 1.4 : 4;
    const color = element ? ELEMENTS[element].color : w.color;
    audio.weapon(w.sound);
    g.creatures.noise(p.pos, w.sound === "gun" || w.sound === "heavy" ? 24 : 11);
    this.wear(kind === "light" ? 0.06 : 0.2);
    const amount = this.weaponPower(w) * atk.mult;
    // elemental strikes and staff casts wake nearby braziers and mirrors
    const spark = w.id === "staff" ? game.profile.element : element;
    if (spark) g.triggerElement(spark, p.pos, 5);
    const heavy = kind !== "light";
    if (atk.projectile) {
      const pr = atk.projectile;
      const el = w.id === "staff" ? game.profile.element : element;
      const col = el ? ELEMENTS[el].color : w.color;
      const origin = p.pos.clone().add(new THREE.Vector3(Math.sin(p.yaw) * 0.6, 1.35, Math.cos(p.yaw) * 0.6));
      const base = aim.clone().sub(origin).normalize();
      for (let i = 0; i < pr.count; i++) {
        const off = pr.count === 1 ? 0 : (i / (pr.count - 1) - 0.5) * pr.spread;
        const ring = pr.spread > 6;
        const dir = ring ? new THREE.Vector3(Math.sin((i / pr.count) * 6.283), -0.02, Math.cos((i / pr.count) * 6.283)) : base.clone().applyAxisAngle(UP, off);
        this.shoot(origin, dir, pr.speed, { damage: amount, element: el, color: col, radius: pr.radius, pierce: !!pr.pierce, splash: pr.splash ?? 0, stagger: atk.stagger, knock: atk.knock, crit: this.rollCrit(w.crit), heavy, arrow: w.id === "bow" });
      }
      if (w.id === "pistols") g.vfx.burst(origin, 0xffd070, 4, 3, 0.25, 0.15);
      if (kind === "charged") {
        g.vfx.shockwave(origin, col, 2.5, 0.3);
        g.vfx.shake = Math.max(g.vfx.shake, 0.3);
      }
      return;
    }
    const hits = this.inArc(p.pos, p.yaw, atk.range, atk.arc);
    let landed = false;
    for (const t of hits) landed = this.strike(t, amount, atk, element, heavy, p.pos) > 0 || landed;
    const front = p.pos.clone().add(new THREE.Vector3(Math.sin(p.yaw) * atk.range * 0.7, 0.3, Math.cos(p.yaw) * atk.range * 0.7));
    if (landed) {
      g.hitstop(atk.hitstop);
      g.vfx.shake = Math.max(g.vfx.shake, atk.hitstop * 4);
    }
    if (atk.swing === "overhead" || kind === "charged") {
      g.vfx.shockwave(front.clone().setY(height(front.x, front.z) + 0.2), color, kind === "charged" ? atk.range + 1 : 3.5, 0.45);
      g.vfx.ground(front.x, front.z, 2, element ? color : 0xc8b48a, kind === "charged" ? 36 : 18, 6);
      audio.sfx("boom");
      g.vfx.shake = Math.max(g.vfx.shake, 0.45);
    }
    // weapon-specific elemental synergies
    if (element === "lightning" && w.id === "spear" && heavy) {
      const end = p.pos.clone().add(new THREE.Vector3(Math.sin(p.yaw) * 14, 1, Math.cos(p.yaw) * 14));
      const start = p.pos.clone().setY(p.pos.y + 1.2);
      g.vfx.bolt(start, end, 0xd8c0ff, 0.18, 0.3, 0.7);
      for (const t of this.targets()) if (inShape({ kind: "line", x: p.pos.x, z: p.pos.z, dir: p.yaw, len: 14, w: 2.4 }, t.pos.x, t.pos.z, t.radius)) this.damage(t, { amount: amount * 0.7, element, stagger: 16, knock: 4, from: p.pos, crit: false });
      audio.sfx("thunder");
    } else if (element === "wind" && w.id === "greatsword" && heavy) {
      this.shoot(p.pos.clone().setY(p.pos.y + 1), new THREE.Vector3(Math.sin(p.yaw), 0, Math.cos(p.yaw)), 28, { damage: amount * 0.7, element, color, radius: 1.8, pierce: true, splash: 0, stagger: 20, knock: 8, crit: false, heavy: true });
    } else if (element === "fire" && w.id === "sword" && kind !== "light") {
      g.vfx.ground(front.x, front.z, 3, 0xff6a20, 30, 8);
      for (const t of this.inRadius(front, 3)) this.damage(t, { amount: amount * 0.35, element, stagger: 6, knock: 2, from: p.pos, crit: false });
    } else if (element === "ice" && w.id === "daggers" && kind !== "light") {
      for (const t of hits) t.status.frozen = t.isBoss ? 0 : 2;
    }
    // chopping trees yields timber
    const tree = g.world.harvestTree(p.pos.x + Math.sin(p.yaw) * 1.4, p.pos.z + Math.cos(p.yaw) * 1.4, 1.2, g.clock);
    if (tree) {
      addItem("wood", w.id === "greatsword" ? 2 : 1);
      g.vfx.burst(new THREE.Vector3(tree.x, p.pos.y + 1.2, tree.z), 0xc89a60, 14, 4, 0.2, 0.7);
    }
  }

  private wear(amount: number) {
    const p = game.profile;
    const gear = p.gear.find((x) => x.uid === p.equipped[`weapon:${p.weapon}`]);
    if (gear && gear.durability > 0) {
      gear.durability = Math.max(0, gear.durability - amount);
      if (gear.durability === 0) toast("Your weapon is broken — repair it at a blacksmith or with a Repair Kit", "warn");
    }
  }

  shoot(origin: THREE.Vector3, dir: THREE.Vector3, speed: number, o: { damage: number; element?: ElementId; color: number; radius: number; pierce?: boolean; splash?: number; stagger: number; knock: number; crit?: boolean; heavy?: boolean; enemy?: boolean; arrow?: boolean }) {
    if (this.projectiles.length > 140) return;
    const mesh = new THREE.Mesh(o.arrow ? this.arrowGeo : this.projGeo, new THREE.MeshBasicMaterial({ color: o.color }));
    mesh.scale.setScalar(o.arrow ? Math.max(0.22, o.radius * 0.4) : o.radius * 0.45);
    mesh.position.copy(origin);
    mesh.lookAt(origin.clone().add(dir));
    this.g.scene.add(mesh);
    this.projectiles.push({ mesh, vel: dir.clone().multiplyScalar(speed), life: o.enemy ? 3.5 : 1.4, enemy: !!o.enemy, damage: o.damage, element: o.element, color: o.color, radius: o.radius, pierce: !!o.pierce, splash: o.splash ?? 0, stagger: o.stagger, knock: o.knock, crit: !!o.crit, heavy: !!o.heavy, hit: new Set() });
  }

  enemyShot(from: THREE.Vector3, dir: THREE.Vector3, speed: number, damage: number, element: ElementId | undefined, color: number) {
    this.shoot(from, dir, speed, { damage, element, color, radius: 0.6, stagger: 0, knock: 0, enemy: true });
    audio.weapon("magic");
  }

  private removeProjectile(i: number) {
    const p = this.projectiles[i];
    p.mesh.removeFromParent();
    (p.mesh.material as THREE.Material).dispose();
    this.projectiles.splice(i, 1);
  }

  private explode(at: THREE.Vector3, r: number, damage: number, element: ElementId | undefined, stagger: number) {
    const g = this.g;
    const color = element ? ELEMENTS[element].color : 0xffc060;
    g.vfx.shockwave(at, color, r, 0.4);
    g.vfx.burst(at, color, 30, r * 2.2, 0.55, 0.6);
    audio.sfx("boom");
    for (const t of this.inRadius(at, r)) this.damage(t, { amount: damage, element, stagger, knock: 7, from: at, crit: this.rollCrit(), heavy: true });
  }

  // ---------- hazards ----------
  hazard(o: HazardOpts) {
    const color = o.element ? ELEMENTS[o.element].color : 0xff3040;
    const tg = new Telegraph(o.shape, o.element === "light" || o.element === "ice" ? color : o.element === "shadow" ? 0xc040ff : 0xff2838);
    this.g.scene.add(tg.group);
    this.hazards.push({ ...o, t: 0, tg, landed: false, tick: 0 });
  }

  private land(h: Hazard) {
    const g = this.g;
    const s = h.shape;
    const color = h.element ? ELEMENTS[h.element].color : 0xd8a060;
    let cx = s.x, cz = s.z, r = 3;
    if (s.kind === "circle") r = s.r;
    else if (s.kind === "ring") r = s.r1;
    else if (s.kind === "cone") r = s.r;
    if (s.kind === "line") {
      for (let i = 1; i <= 8; i++) {
        const x = s.x + (Math.sin(s.dir) * s.len * i) / 8, z = s.z + (Math.cos(s.dir) * s.len * i) / 8;
        g.vfx.ground(x, z, s.w / 2, color, 7, 8);
      }
      cx = s.x + (Math.sin(s.dir) * s.len) / 2;
      cz = s.z + (Math.cos(s.dir) * s.len) / 2;
    } else if (s.kind === "cone") {
      for (let i = 0; i < 40; i++) {
        const a = s.dir + (Math.random() - 0.5) * s.half * 2, v = (s.r / 0.5) * (0.4 + Math.random() * 0.6);
        g.vfx.emit(s.x, height(s.x, s.z) + 1.4, s.z, Math.sin(a) * v, Math.random() * 2, Math.cos(a) * v, color, 0.5, 0.8, 1, 1);
      }
    } else {
      g.vfx.shockwave(new THREE.Vector3(cx, height(cx, cz) + 0.3, cz), color, r, 0.4, s.kind === "ring" ? s.r0 : 0.3);
      g.vfx.ground(cx, cz, r, color, Math.min(50, r * 6), 7);
    }
    const near = Math.hypot(g.player.pos.x - cx, g.player.pos.z - cz);
    if (!h.silent) {
      if (near < 30) audio.sfx(h.element === "lightning" ? "thunder" : h.element === "ice" ? "ice" : "boom");
      g.vfx.shake = Math.max(g.vfx.shake, near < 18 ? 0.4 : 0);
    }
    const airborne = g.player.pos.y - height(g.player.pos.x, g.player.pos.z) > 1.1;
    if (h.damage > 0 && inShape(s, g.player.pos.x, g.player.pos.z) && !(h.ground && airborne) && Math.abs(g.player.pos.y - height(cx, cz)) < 9) {
      g.hurtPlayer(h.damage, h.element, new THREE.Vector3(s.x, g.player.pos.y, s.z), { heavy: true, chill: h.chill });
    }
    h.onLand?.();
  }

  // ---------- abilities ----------
  cast(id: AbilityKind, aim: THREE.Vector3) {
    const g = this.g;
    const p = g.player;
    const def = ABILITIES[id];
    const lv = game.profile.abilityLv[id] ?? 1;
    const power = g.stats.attack * def.power * g.stats.magic * (1 + (lv - 1) * 0.18) * g.modes.attackBonus;
    const el = def.element;
    const color = ELEMENTS[el].color;
    const pos = p.pos.clone();
    const chest = pos.clone().setY(pos.y + 1.2);
    const fwd = new THREE.Vector3(Math.sin(p.yaw), 0, Math.cos(p.yaw));
    const hit = (t: Target, mult = 1, stagger = 14, knock = 4, from: THREE.Vector3 = pos) => this.damage(t, { amount: power * mult, element: el, stagger, knock, from, crit: this.rollCrit(), heavy: true });
    const target = g.lockOrNearest(26);
    const spot = target ? target.pos.clone() : pos.clone().addScaledVector(fwd, 9);
    spot.y = height(spot.x, spot.z);
    audio.sfx("magic");
    g.world && g.triggerElement(el, spot, 9);
    g.triggerElement(el, pos, 9);

    switch (id) {
      case "burst":
        this.explode(chest, 6, power, el, 24);
        g.vfx.ground(pos.x, pos.z, 6, 0xff6a20, 60, 7);
        break;
      case "wave":
        for (let i = 1; i <= 6; i++) this.after(i * 0.07, () => {
          const c = pos.clone().addScaledVector(fwd, i * 2.6);
          c.y = height(c.x, c.z);
          g.vfx.ground(c.x, c.z, 2.6, 0xff6a20, 34, 11);
          g.vfx.shockwave(c.clone().setY(c.y + 0.3), color, 3, 0.3);
          for (const t of this.inRadius(c, 2.8)) hit(t, 0.45, 10, 5);
        });
        break;
      case "meteor": {
        g.slowmo(0.7, 0.35);
        const rock = new THREE.Mesh(new THREE.IcosahedronGeometry(2.2, 1), new THREE.MeshBasicMaterial({ color: 0xff5a10 }));
        rock.position.set(spot.x - 12, spot.y + 30, spot.z - 8);
        g.scene.add(rock);
        g.animate(0.9, (f) => {
          rock.position.lerpVectors(new THREE.Vector3(spot.x - 12, spot.y + 30, spot.z - 8), spot, f * f);
          g.vfx.burst(rock.position, 0xff8a30, 4, 3, 1.2, 0.5, 0);
        }, () => {
          rock.removeFromParent();
          rock.geometry.dispose();
          this.explode(spot.clone().setY(spot.y + 0.5), 10, power, el, 90);
          g.vfx.ground(spot.x, spot.z, 9, 0xff6a20, 110, 14);
          g.vfx.shake = 1;
          g.hitstop(0.18);
        });
        break;
      }
      case "nova":
        g.vfx.shockwave(chest, color, 8, 0.5);
        g.vfx.ground(pos.x, pos.z, 8, 0xc8f0ff, 80, 4);
        audio.sfx("ice");
        for (const t of this.inRadius(pos, 7.5)) {
          hit(t, 1, 12, 1);
          if (!t.isBoss) t.status.frozen = 2.8 + lv * 0.3;
        }
        break;
      case "lance": {
        const dir = aim.clone().sub(chest).normalize();
        this.shoot(chest, dir, 38, { damage: power, element: el, color, radius: 1.2, pierce: true, splash: 0, stagger: 30, knock: 8, crit: this.rollCrit(), heavy: true, arrow: true });
        audio.sfx("ice");
        break;
      }
      case "prison":
        g.slowmo(0.8, 0.35);
        audio.sfx("ice");
        g.vfx.shockwave(chest, color, 15, 0.8);
        for (const t of this.inRadius(pos, 14)) {
          hit(t, 1, 80, 0);
          t.status.frozen = t.isBoss ? 1.5 : 5;
          for (let i = 0; i < 6; i++) {
            const a = i * 1.047;
            g.vfx.bolt(new THREE.Vector3(t.pos.x + Math.cos(a) * t.radius, t.pos.y, t.pos.z + Math.sin(a) * t.radius), new THREE.Vector3(t.pos.x, t.pos.y + t.height + 0.6, t.pos.z), 0xc8f4ff, 0.14, 1.2, 0);
          }
        }
        break;
      case "strike":
        g.vfx.bolt(spot.clone().add(new THREE.Vector3(1, 22, 0)), spot, 0xe0c8ff, 0.25, 0.4, 1.4);
        audio.sfx("thunder");
        this.explode(spot.clone().setY(spot.y + 0.4), 3.8, power, el, 40);
        g.vfx.shake = 0.55;
        break;
      case "chain": {
        let from = chest.clone();
        const done = new Set<Target>();
        let cur = target ?? undefined;
        for (let i = 0; i < 6 && cur; i++) {
          done.add(cur);
          const to = cur.pos.clone().setY(cur.pos.y + cur.height * 0.6);
          g.vfx.bolt(from, to, 0xd8c0ff, 0.1, 0.35, 0.6);
          hit(cur, 1 - i * 0.08, 14, 1);
          from = to;
          cur = this.inRadius(cur.pos, 12).find((t) => !done.has(t));
        }
        audio.sfx("thunder");
        break;
      }
      case "dash": {
        g.slowmo(1, 0.4);
        const foes = this.inRadius(pos, 18).slice(0, 8);
        p.iframes = 1.6;
        let from = chest.clone();
        foes.forEach((t, i) => this.after(i * 0.09, () => {
          const to = t.pos.clone().setY(t.pos.y + 1);
          g.vfx.bolt(from, to, 0xf0e0ff, 0.16, 0.45, 0.8);
          from = to;
          hit(t, 1, 40, 2);
          audio.sfx("thunder");
          if (i === foes.length - 1) g.hitstop(0.15);
        }));
        break;
      }
      case "cutter":
        for (let i = -1; i <= 1; i++) this.shoot(chest, fwd.clone().applyAxisAngle(UP, i * 0.22), 30, { damage: power * 0.55, element: el, color, radius: 0.9, pierce: true, splash: 0, stagger: 8, knock: 3, crit: this.rollCrit() });
        break;
      case "cyclone": {
        const c = spot.clone();
        const dur = 4 + lv * 0.4;
        let tick = 0;
        g.animate(dur, (f, dt) => {
          for (let i = 0; i < 5; i++) {
            const a = f * 60 + i * 1.3, h = Math.random() * 6, r = 0.8 + h * 0.5;
            g.vfx.emit(c.x + Math.cos(a) * r, c.y + h, c.z + Math.sin(a) * r, -Math.sin(a) * 9, 2, Math.cos(a) * 9, 0xbfffe0, 0.35, 0.45);
          }
          for (const t of this.inRadius(c, 8)) if (!t.isBoss) t.pos.lerp(c, Math.min(1, dt * 1.2));
          this.projectiles.forEach((pr) => {
            if (pr.enemy && pr.mesh.position.distanceTo(c) < 8) pr.life = 0;
          });
          tick -= dt;
          if (tick <= 0) {
            tick = 0.5;
            for (const t of this.inRadius(c, 4.5)) hit(t, 1, 6, 0, c);
          }
        });
        break;
      }
      case "airslash":
        g.slowmo(0.9, 0.35);
        p.vy = 14;
        p.iframes = 1.4;
        this.after(0.45, () => {
          p.vy = -30;
          this.after(0.2, () => {
            this.explode(p.pos.clone().setY(p.pos.y + 0.5), 11, power, el, 80);
            for (let i = 0; i < 8; i++) this.shoot(p.pos.clone().setY(p.pos.y + 1), new THREE.Vector3(Math.sin(i * 0.785), 0, Math.cos(i * 0.785)), 26, { damage: power * 0.25, element: el, color, radius: 1.4, pierce: true, splash: 0, stagger: 10, knock: 6 });
            g.hitstop(0.16);
            g.vfx.shake = 0.9;
          });
        });
        break;
      case "shadowdash": {
        const start = pos.clone();
        p.iframes = 0.6;
        g.dashPlayer(fwd, 9);
        g.vfx.bolt(start.setY(start.y + 1), p.pos.clone().setY(p.pos.y + 1), 0x9a50ff, 0.3, 0.35, 0.2);
        for (const t of this.targets()) if (inShape({ kind: "line", x: pos.x, z: pos.z, dir: p.yaw, len: 10, w: 3 }, t.pos.x, t.pos.z, t.radius)) hit(t, 1, 20, 2);
        break;
      }
      case "clones":
        g.spawnClones(8 + lv, power);
        break;
      case "void": {
        g.slowmo(0.9, 0.35);
        const c = spot.clone().setY(spot.y + 2);
        const orb = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), new THREE.MeshBasicMaterial({ color: 0x120024 }));
        orb.position.copy(c);
        g.scene.add(orb);
        g.animate(1.1, (f, dt) => {
          orb.scale.setScalar(0.5 + f * 2.6);
          g.vfx.burst(c, 0xa050ff, 2, 8, 0.4, 0.3, 0);
          for (const t of this.inRadius(c, 11)) if (!t.isBoss) t.pos.lerp(spot, Math.min(1, dt * 2.5));
        }, () => {
          orb.removeFromParent();
          orb.geometry.dispose();
          this.explode(c, 10, power, el, 90);
          g.hitstop(0.18);
          g.vfx.shake = 1;
        });
        break;
      }
      case "radiant": {
        const dir = aim.clone().sub(chest).normalize();
        g.vfx.bolt(chest, chest.clone().addScaledVector(dir, 30), 0xfff4b0, 0.3, 0.35, 0);
        for (const t of this.targets()) {
          const rel = t.pos.clone().setY(t.pos.y + t.height * 0.5).sub(chest);
          const along = rel.dot(dir);
          if (along > 0 && along < 32 && rel.addScaledVector(dir, -along).length() < t.radius + 1.1) hit(t, 1, 35, 5);
        }
        break;
      }
      case "shield":
        p.shield = 60 + g.stats.maxHp * (0.3 + lv * 0.05);
        p.shieldT = 12;
        g.heal(g.stats.maxHp * (0.18 + lv * 0.03));
        g.vfx.shockwave(chest, color, 4, 0.6);
        audio.sfx("heal");
        break;
      case "judgment": {
        g.slowmo(1.1, 0.35);
        const foes = this.inRadius(pos, 20).slice(0, 10);
        const spots = foes.length ? foes.map((t) => t.pos) : [spot];
        spots.forEach((s, i) => this.after(0.25 + i * 0.08, () => {
          g.vfx.bolt(s.clone().setY(s.y + 26), s.clone(), 0xfff4b0, 0.7, 0.6, 0);
          this.explode(s.clone().setY(s.y + 0.4), 3.5, power * 0.9, el, 70);
        }));
        g.heal(g.stats.maxHp * 0.15);
        break;
      }
    }
  }

  update(dt: number) {
    const g = this.g;
    this.comboTimer -= dt;
    if (this.comboTimer <= 0) this.combo = 0;
    for (let i = this.timeline.length - 1; i >= 0; i--) {
      const e = this.timeline[i];
      if (!e) continue;
      e.t -= dt;
      if (e.t <= 0) {
        this.timeline.splice(i, 1);
        e.fn();
      }
    }
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      if (!p) continue;
      p.life -= dt;
      const m = p.mesh.position;
      const steps = Math.max(1, Math.ceil((p.vel.length() * dt) / 0.7));
      let dead = p.life <= 0;
      for (let s = 0; s < steps && !dead; s++) {
        m.addScaledVector(p.vel, dt / steps);
        if (p.enemy) {
          const pl = g.player.pos;
          if (Math.hypot(m.x - pl.x, m.z - pl.z) < p.radius * 0.5 + 0.45 && m.y > pl.y - 0.2 && m.y < pl.y + 2.1) {
            g.hurtPlayer(p.damage, p.element, m.clone().sub(p.vel), {});
            dead = true;
          }
        } else {
          for (const t of this.targets()) {
            if (p.hit.has(t)) continue;
            if (Math.hypot(m.x - t.pos.x, m.z - t.pos.z) < t.radius + p.radius * 0.6 && m.y > t.pos.y - 0.6 && m.y < t.pos.y + t.height + 0.5) {
              p.hit.add(t);
              const dealt = this.damage(t, { amount: p.damage, element: p.element, stagger: p.stagger, knock: p.knock, from: g.player.pos, crit: p.crit, heavy: p.heavy, ranged: true, point: m.clone() });
              if (dealt > 0 && p.element && !p.pierce) this.onImbuedHit(t, dealt, p.element);
              if (!p.pierce) {
                dead = true;
                break;
              }
            }
          }
        }
        if (m.y < height(m.x, m.z)) dead = true;
      }
      if (Math.random() < 0.8) g.vfx.emit(m.x, m.y, m.z, 0, 0, 0, p.color, 0.22, p.radius * 0.7);
      if (dead) {
        if (p.splash && !p.enemy) this.explode(m.clone(), p.splash, p.damage * 0.6, p.element, p.stagger);
        else g.vfx.burst(m, p.color, 5, 3, 0.2, 0.25);
        if (p.element && !p.enemy) g.triggerElement(p.element, m, 2.5);
        const idx = this.projectiles.indexOf(p);
        if (idx >= 0) this.removeProjectile(idx);
      }
    }
    for (let i = this.hazards.length - 1; i >= 0; i--) {
      const h = this.hazards[i];
      if (!h) continue;
      h.t += dt;
      if (!h.landed) {
        if (h.owner && !h.owner.alive) {
          h.tg.dispose();
          this.hazards.splice(i, 1);
          continue;
        }
        h.tg.progress(h.t / h.delay);
        if (h.t >= h.delay) {
          h.landed = true;
          h.t = 0;
          this.land(h);
          if (!h.linger) {
            h.tg.dispose();
            const idx = this.hazards.indexOf(h);
            if (idx >= 0) this.hazards.splice(idx, 1);
          }
        }
      } else {
        h.tick -= dt;
        const s = h.shape;
        if (Math.random() < dt * 20) g.vfx.ground(s.x, s.z, s.kind === "circle" ? s.r : 2, h.element ? ELEMENTS[h.element].color : 0xff8040, 2, 2);
        if (h.tick <= 0 && inShape(s, g.player.pos.x, g.player.pos.z, 0) && g.player.pos.y - height(g.player.pos.x, g.player.pos.z) < 0.8) {
          h.tick = 0.7;
          g.hurtPlayer(h.lingerDamage ?? h.damage * 0.2, h.element, g.player.pos, { dot: true, chill: h.chill });
        }
        if (h.t >= h.linger!) {
          h.tg.dispose();
          this.hazards.splice(i, 1);
        }
      }
    }
  }

  clear() {
    this.timeline = [];
    for (let i = this.projectiles.length - 1; i >= 0; i--) this.removeProjectile(i);
    for (const h of this.hazards) h.tg.dispose();
    this.hazards = [];
    this.combo = 0;
  }

  dispose() {
    this.clear();
    this.projGeo.dispose();
    this.arrowGeo.dispose();
  }
}
