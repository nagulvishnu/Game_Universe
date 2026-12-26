import * as THREE from "three";
import { ITEMS, WEAPONS, WEAPON_TYPES, type WeaponType, type Hit as WHit } from "../data/items";
import { ELEMENT_INFO, type DamageType, type Element } from "../data/elements";
import { derived, effective, getItem, passiveRank, TECHNIQUES, type Derived } from "../state/character";
import { settings } from "../state/settings";
import { toast, useStore } from "../state/store";
import { audio } from "./audio";
import { Actor, strike, type Hit } from "./combat";
import { humanoid, weaponMesh, creatureModel, type Model, type Action } from "./models";
import { angleDiff } from "./magic";
import { height, surface, inCelestial } from "./worldgen";
import type { Game } from "./game";

interface Attack { def: WHit; t: number; dur: number; done: boolean; kind: "light" | "heavy" | "charged"; }
const UP = THREE.Object3D.DEFAULT_UP;

export class Player extends Actor {
  model: Model;
  private weapon3d: { main: THREE.Group; off?: THREE.Group; skin: { flash: (a: number, c?: number) => void; dispose: () => void } } | null = null;
  private mount: Model | null = null;
  d!: Derived;
  mp = 100; stamina = 100; ult = 0;
  weapon: WeaponType = "sword";
  cooldowns: Record<string, number> = {};
  atk: Attack | null = null;
  private combo = 0; private comboT = 0; private queued: "light" | "heavy" | null = null;
  private hold = 0; charging = 0;
  private dodgeT = 0; private dodgeCd = 0; private dodgeDir = new THREE.Vector3();
  private iframes = 0; guardT = -1; guarding = false;
  private castT = 0; private hurtT = 0;
  velY = 0; grounded = true; private jumps = 0;
  swimming = false; climbing = false; mounted = false; diving = false; sprinting = false;
  breath = 100;
  stealth = 0;
  private shields: { hp: number; t: number; reduce: number; reflect: number; color: number; mesh: THREE.Mesh }[] = [];
  private regens: { rate: number; t: number }[] = [];
  buffs: Record<string, number> = {};
  infusion: { el: Element; t: number } | null = null;
  dead = false; private deadT = 0; victoryT = 0;
  camYaw = 0; camPitch = 0.3; camDist = 8; private camPos = new THREE.Vector3();
  lock: Actor | null = null;
  lastSafe = new THREE.Vector3();
  private stepT = 0; private slide = new THREE.Vector3(); combatT = 0;

  constructor(private g: Game) {
    super();
    this.name = "Sealbearer";
    this.radius = 0.45;
    this.model = humanoid({ cloth: 0x2a3f7a, trim: 0xe0b24a, cape: 0xb03a3a, hair: 0xf0e0b0, hairStyle: "spiky" });
    g.scene.add(this.model.group);
    this.recompute();
    this.hp = this.d.maxHp; this.mp = this.d.maxMp; this.stamina = this.d.maxStamina;
    this.setWeapon(g.char.loadout.weapon, true);
  }

  recompute() {
    const prevMax = this.d?.maxHp;
    this.d = derived(this.g.char);
    this.maxHp = this.d.maxHp;
    if (prevMax && this.d.maxHp > prevMax) this.hp += this.d.maxHp - prevMax;
    this.hp = Math.min(this.hp, this.maxHp); this.mp = Math.min(this.mp, this.d.maxMp);
  }
  refill() { this.recompute(); this.hp = this.maxHp; this.mp = this.d.maxMp; this.stamina = this.d.maxStamina; this.breath = 100; this.statuses = {}; this.dead = false; this.deadT = 0; }

  setWeapon(w: WeaponType, silent = false) {
    const c = this.g.char;
    if (!c.weaponEquip[w] || !getItem(c, c.weaponEquip[w])) { const owned = c.inventory.find((i) => ITEMS[i.id].weapon === w); if (!owned) { if (!silent) toast(`You own no ${WEAPONS[w].name}.`, "#ff9090"); return; } c.weaponEquip[w] = owned.uid; }
    this.weapon = w; c.loadout.weapon = w; this.atk = null; this.combo = 0; this.charging = 0;
    this.weapon3d?.main.removeFromParent(); this.weapon3d?.off?.removeFromParent(); this.weapon3d?.skin.dispose();
    const inst = getItem(c, c.weaponEquip[w])!;
    const rarity = ITEMS[inst.id].rarity;
    const el = inst.ench || this.infusion?.el;
    const color = el ? ELEMENT_INFO[el].color : rarity === "Mythic" ? 0xff8090 : rarity === "Legendary" ? 0xffd070 : rarity === "Rare" ? 0x9fd0ff : 0xd0d8e0;
    const m = weaponMesh(w, color, el || rarity === "Mythic" ? 0.6 : 0.1);
    this.model.hand!.add(m.main); if (m.off) this.model.offhand!.add(m.off);
    this.weapon3d = m;
    this.recompute();
    if (!silent) { audio.sfx("ui"); toast(`${WEAPONS[w].icon} ${ITEMS[inst.id].name}`); }
  }

  get damageBuff() { return (this.buffs.power ? 1.2 : 1) * (this.buffs.warcry ? 1.3 : 1) * (this.buffs.conduit ? 1.25 : 1) * (this.g.tempBuff.damage || 1); }
  get weaponElement(): DamageType { const i = getItem(this.g.char, this.g.char.weaponEquip[this.weapon]); return this.infusion?.el || i?.ench || "physical"; }
  weaponDamage() {
    const c = this.g.char, def = WEAPONS[this.weapon], i = getItem(c, c.weaponEquip[this.weapon])!;
    const attr = { strength: this.d.physMult, intelligence: this.d.magicMult, precision: this.d.precMult, agility: this.d.agiMult }[def.attr];
    return def.dmg * (ITEMS[i.id].dmg || 1) * (1 + i.up * 0.1) * (1 + (c.weapons[this.weapon].level - 1) * 0.045) * attr * (i.dur <= 0 ? 0.5 : 1);
  }

  /* ───── Targeting ───── */
  forward() { return new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw)); }
  private camForward() { return new THREE.Vector3(-Math.sin(this.camYaw), 0, -Math.cos(this.camYaw)); }
  face(dir: THREE.Vector3) { if (dir.lengthSq() > 0.001) this.yaw = Math.atan2(dir.x, dir.z); }
  findTarget(range: number, cone = 0.75) {
    if (this.lock?.alive) return this.lock;
    const f = this.camForward();
    let best: Actor | null = null, score = 1e9;
    for (const a of this.g.actors) {
      if (!a.alive || a.untargetable) continue;
      const dx = a.pos.x - this.pos.x, dz = a.pos.z - this.pos.z, d = Math.hypot(dx, dz);
      if (d > range + a.radius) continue;
      const ang = Math.abs(angleDiff(Math.atan2(dx, dz), Math.atan2(f.x, f.z)));
      if (ang > cone && d > 4) continue;
      const s = d * (1 + ang * 1.5);
      if (s < score) { score = s; best = a; }
    }
    return best;
  }
  aim(range: number) {
    const target = this.findTarget(range + 4);
    const from = this.pos.clone(); from.y += 1.3;
    let dir: THREE.Vector3, point: THREE.Vector3;
    if (target) {
      dir = target.center().sub(from).normalize();
      point = target.pos.clone();
    } else {
      const brazier = this.g.content.brazierAim(this.pos, this.camYaw + Math.PI);
      if (brazier) {
        dir = brazier.clone().setY(brazier.y + 1.5).sub(from).normalize();
        this.face(dir);
        return { target: null, dir, point: brazier.clone() };
      }
      dir = this.camForward();
      dir.y = THREE.MathUtils.clamp((0.28 - this.camPitch) * 0.6, -0.35, 0.4); dir.normalize();
      const dist = THREE.MathUtils.clamp(range * 0.6, 4, 18);
      point = this.pos.clone().add(this.camForward().multiplyScalar(dist));
      point.y = Math.max(height(point.x, point.z), 0);
    }
    this.face(dir);
    return { target, dir, point };
  }
  dash(dir: THREE.Vector3, dist: number) {
    const d = dir.clone().setY(0).normalize();
    for (let s = 0; s < dist; s += 0.5) {
      const nx = this.pos.x + d.x * 0.5, nz = this.pos.z + d.z * 0.5;
      const h = height(nx, nz);
      if ((this.pos.x > 2000 && h < 0) || h - this.pos.y > 2.2) break;
      this.pos.x = nx; this.pos.z = nz;
    }
    this.g.world.collide(this.pos, this.radius);
    this.pos.y = Math.max(this.pos.y, height(this.pos.x, this.pos.z));
    this.face(d); this.velY = 0; this.iframes = Math.max(this.iframes, 0.3);
  }
  teleport(p: THREE.Vector3) { this.pos.set(p.x, Math.max(height(p.x, p.z), 0), p.z); this.velY = 0; this.iframes = 0.25; }
  drag(x: number, z: number) { const nx = this.pos.x + x, nz = this.pos.z + z; if (!(nx > 2000 && height(nx, nz) < 0)) { this.pos.x = nx; this.pos.z = nz; } }
  launch(v: number) { this.velY = v; this.grounded = false; }

  /* ───── Defence & recovery ───── */
  heal(amount: number) {
    if (this.dead || amount <= 0) return;
    const before = this.hp; this.hp = Math.min(this.maxHp, this.hp + amount);
    if (this.hp - before >= 4) this.g.fx.number(this.center().setY(this.pos.y + 2), `+${Math.round(this.hp - before)}`, "#7dff9a");
  }
  regen(total: number, time: number) { this.regens.push({ rate: total / time, t: time }); }
  addShield(hp: number, t: number, o: { reduce: number; reflect: number; color: number }) {
    const mesh = new THREE.Mesh(new THREE.IcosahedronGeometry(1.35, 1), new THREE.MeshBasicMaterial({ color: o.color, wireframe: true, transparent: true, opacity: 0.45 }));
    this.g.scene.add(mesh);
    this.shields.push({ hp, t, ...o, mesh });
  }
  get shield() { return this.shields.reduce((s, x) => s + x.hp, 0); }
  private removeShield(i: number) { const s = this.shields[i]; this.g.scene.remove(s.mesh); s.mesh.geometry.dispose(); (s.mesh.material as THREE.Material).dispose(); this.shields.splice(i, 1); }
  clearEffects() { while (this.shields.length) this.removeShield(0); this.regens = []; this.infusion = null; this.stealth = 0; this.lock = null; this.statuses = {}; }

  damage(hit: Hit) {
    if (this.dead || this.victoryT > 0 || this.g.cinematic || useStore.getState().result) return;
    const env = hit.source === "env";
    if (!env) {
      this.combatT = 6;
      if (this.iframes > 0 || this.dodgeT > 0.08) { if (this.dodgeT > 0) this.g.onDodged(); return; }
      const window = this.g.char.techniques.includes("parrymaster") ? 0.34 : 0.22;
      const facing = Math.abs(angleDiff(Math.atan2(hit.from.x - this.pos.x, hit.from.z - this.pos.z), this.yaw)) < 1.6;
      if (this.guarding && this.guardT <= window && facing) {
        audio.sfx("parry"); this.g.hitStop(0.12); this.g.slowMo(0.35, 0.35); this.g.fx.shake = 0.5;
        this.g.fx.burst(this.center(), 0xffffcc, 30, 9, 0.4, 0.3); this.g.fx.number(this.center().setY(this.pos.y + 2.2), "PARRY!", "#fff080", true);
        if (hit.attacker) hit.attacker.addStagger(this.g, hit.attacker.poise * 0.55);
        this.iframes = 0.4; this.stamina = Math.min(this.d.maxStamina, this.stamina + 20); this.ult = Math.min(100, this.ult + 8);
        if (this.g.char.techniques.includes("parrymaster")) this.mp = Math.min(this.d.maxMp, this.mp + 20);
        this.g.onParry();
        return;
      }
    }
    let amt = hit.amount;
    amt *= hit.el === "physical" ? 1 - this.d.physRes : (1 - this.d.res(hit.el)) * (1 - this.d.physRes * 0.35);
    amt *= 1 - this.d.protect - (this.buffs.guard ? 0.25 : 0);
    if (this.guarding && !env && this.stamina > 0) {
      this.stamina -= amt * 0.35; amt *= 0.25; audio.sfx("block"); this.g.fx.burst(this.center(), 0xffe0a0, 10, 5, 0.3, 0.25);
      if (this.stamina <= 0) { this.stamina = 0; this.hurtT = 0.7; this.guarding = false; }
    }
    for (let i = this.shields.length - 1; i >= 0 && amt > 0; i--) {
      const s = this.shields[i];
      amt *= 1 - s.reduce;
      if (s.reflect && hit.attacker?.alive) strike(this.g, hit.attacker, { amount: amt * s.reflect, el: "light", from: this.pos, source: "player", noReact: true });
      const a = Math.min(s.hp, amt); s.hp -= a; amt -= a;
      if (s.hp <= 0) this.removeShield(i);
    }
    amt = Math.round(amt);
    if (amt <= 0) return;
    this.hp -= amt;
    this.g.fx.number(this.center().setY(this.pos.y + 2), `-${amt}`, "#ff6060", amt > this.maxHp * 0.2);
    if (!env) {
      audio.sfx("hurt");
      if (settings.shake) this.g.fx.shake = Math.min(1, 0.25 + amt / this.maxHp * 2);
      this.iframes = 0.45; this.g.combo = 0;
      const heavy = (hit.stagger || 0) >= 25;
      if (heavy && !(this.weapon === "greatsword" && this.atk && this.g.char.weapons.greatsword.level >= 6)) {
        this.hurtT = 0.3; this.atk = null; this.charging = 0;
        const kb = 1 - passiveRank(this.g.char, "noKnock") * 0.3;
        this.slide.set(this.pos.x - hit.from.x, 0, this.pos.z - hit.from.z).setLength(9 * kb);
      }
      // status effects from elemental attacks
      const resist = 1 - this.d.statusRes;
      if (hit.el === "fire") { this.addStatus("burn", 3 * resist); this.burnDps = this.maxHp * 0.012; }
      if (hit.el === "ice") this.addStatus("chill", 3 * resist);
      if (hit.el === "water") this.addStatus("wet", 5);
    }
    if (this.hp <= 0) { this.hp = 0; this.dead = true; this.alive = true; this.deadT = 0; audio.sfx("die"); this.g.onPlayerDeath(); }
  }

  /* ───── Actions ───── */
  private startAttack(kind: "light" | "heavy" | "charged") {
    const w = WEAPONS[this.weapon];
    let def: WHit;
    if (kind === "light") { if (this.comboT <= 0) this.combo = 0; def = w.light[this.combo % w.light.length]; this.combo++; }
    else def = kind === "heavy" ? w.heavy : w.charged;
    const cost = kind === "light" ? (this.weapon === "greatsword" ? 6 : 2) : kind === "heavy" ? 16 : 26;
    if (this.stamina < cost * 0.5) return;
    this.stamina = Math.max(0, this.stamina - cost);
    const speed = this.d.attackSpeed * (this.weapon === "sword" && this.g.char.weapons.sword.level >= 3 ? 1.1 : 1) * (this.weapon === "bow" && this.g.char.weapons.bow.level >= 3 ? 1.15 : 1) * (this.weapon === "pistols" && this.g.char.weapons.pistols.level >= 3 ? 1.1 : 1);
    this.atk = { def, t: 0, dur: def.time / speed, done: false, kind };
    const t = this.findTarget(w.ranged ? def.range : def.range + 4, 1.0);
    if (t) this.face(t.pos.clone().sub(this.pos)); else this.face(this.camForward());
    if (this.stealth > 0 && !w.ranged) this.g.fx.burst(this.center(), 0x9040ff, 12, 4);
    audio.sfx(this.weapon);
    this.g.action("attack");
  }

  private resolveAttack(a: Attack) {
    const g = this.g, def = a.def, w = WEAPONS[this.weapon], el = this.weaponElement;
    const dmg = this.weaponDamage() * def.mult;
    const color = el === "physical" ? 0xeaf4ff : ELEMENT_INFO[el].color;
    const mastery = g.char.weapons[this.weapon].level;
    if (def.pose === "shoot" || def.pose === "cast" || (w.ranged && this.weapon !== "staff")) {
      const aim = this.aim(def.range);
      const shots = def.shots || 1;
      const bolt = this.weapon === "staff";
      const spellEl = bolt ? (el !== "physical" ? el : (mastery >= 6 ? ((g.char.loadout.actives[0] && effective(g.char, g.char.loadout.actives[0]).el) || "physical") : "physical")) : el;
      for (let i = 0; i < shots; i++) {
        const spread = def.arc >= 6 ? (i / shots) * Math.PI * 2 : (i - (shots - 1) / 2) * (def.arc / Math.max(1, shots - 1));
        const dir = aim.dir.clone().applyAxisAngle(UP, spread || (Math.random() - 0.5) * (this.weapon === "pistols" ? 0.05 : 0));
        const o = this.pos.clone(); o.y += 1.35; o.addScaledVector(dir, 0.8);
        g.magic.shoot({ pos: o, dir, speed: this.weapon === "pistols" ? 70 : this.weapon === "bow" ? 58 : 32, el: spellEl, dmg, range: def.range, stagger: def.stagger, weapon: this.weapon, shape: this.weapon === "bow" ? "arrow" : this.weapon === "pistols" ? "bullet" : "orb", size: a.kind === "charged" ? 2.2 : 1, pierce: this.weapon === "bow" && a.kind === "charged" && mastery >= 6 ? 5 : a.kind === "charged" ? 1 : 0, homing: bolt ? 2 : 0 });
      }
      return;
    }
    const origin = this.pos.clone(); origin.y += 1.15;
    const reach = def.range + (this.weapon === "spear" && mastery >= 3 ? 0.6 : 0);
    if (def.pose === "thrust") { g.fx.beam(origin, this.yaw, reach, 0.16, color, 0.18); }
    else g.fx.slash(origin, this.yaw, Math.min(6.28, def.arc), reach, color, def.pose === "slashL" ? -0.3 : def.pose === "slashR" ? 0.3 : 0);
    if (def.pose === "over") { const p = this.pos.clone().addScaledVector(this.forward(), reach * 0.6); g.fx.ring(p, 3.2, color, 0.4); g.fx.burst(p, 0xc0a070, 18, 7, 0.5, 0.35, 18); g.fx.shake = 0.45; }
    let hits = 0;
    for (const e of g.actors) {
      if (!e.alive || e.untargetable) continue;
      const dx = e.pos.x - this.pos.x, dz = e.pos.z - this.pos.z, d = Math.hypot(dx, dz);
      const dy = e.pos.y - this.pos.y;
      if (d > reach + e.radius || dy > 3.2 || dy < -3 - e.height) continue;
      if (def.arc < 6 && d > e.radius + 0.8 && Math.abs(angleDiff(Math.atan2(dx, dz), this.yaw)) > def.arc / 2 + Math.atan2(e.radius, d)) continue;
      const armorPierce = this.weapon === "spear" && mastery >= 6 && def.pose === "thrust" ? 1.12 : 1;
      // finishing blow: a heavy strike on a staggered, badly wounded foe
      const finisher = a.kind !== "light" && !e.boss && e.disabled && e.hp < e.maxHp * 0.35;
      if (finisher) { g.slowMo(0.6, 0.25); g.fx.number(e.center().setY(e.pos.y + e.height + 0.5), "FINISHER!", "#ff5050", true); g.fx.flashSphere(e.center(), 3, 0xff4040); }
      strike(g, e, { amount: dmg * armorPierce * (finisher ? 4 : 1), el, from: this.pos, source: "player", stagger: def.stagger, knock: a.kind === "light" ? 2.5 : 8, weapon: this.weapon, melee: true, noReact: false });
      if (this.weapon === "daggers" && mastery >= 6 && this.combo % 5 === 0) { e.addStatus("burn", 3); e.burnDps = Math.max(e.burnDps, dmg * 0.3); }
      g.fx.burst(e.center(), color, a.kind === "light" ? 10 : 24, 8, 0.35, 0.3, 14);
      g.weaponHit(this.weapon, e); hits++;
      if (this.d.lifesteal) this.heal(dmg * this.d.lifesteal);
    }
    if (hits) {
      g.hitStop(a.kind === "light" ? 0.045 : 0.1);
      if (settings.shake) g.fx.shake = Math.max(g.fx.shake, a.kind === "light" ? 0.14 : 0.5);
      audio.sfx("hit");
    }
    g.magic.interact(this.pos.clone().addScaledVector(this.forward(), reach * 0.55), reach * 0.55, "physical");
    if (el !== "physical" && hits === 0) g.magic.interact(this.pos.clone().addScaledVector(this.forward(), reach * 0.6), 2, el);
    if (this.weapon === "sword" && mastery >= 6 && a.kind === "light" && this.combo % 4 === 3) this.bladeWave(dmg * 0.7);
    if (this.weapon === "sword" && mastery >= 10 && a.kind === "charged") g.after(0.25, () => this.resolveAttack({ ...a, kind: "heavy" }));
  }
  private bladeWave(dmg: number) {
    const a = this.aim(24);
    const o = this.pos.clone(); o.y += 1.1;
    this.g.magic.shoot({ pos: o, dir: a.dir, speed: 36, el: this.weaponElement, dmg, range: 26, pierce: 5, radius: 1.8, weapon: "sword", shape: "crescent", size: 1.8, stagger: 20 });
  }

  private weaponSkill() {
    const g = this.g, w = this.weapon, m = g.char.weapons[w].level, dmg = this.weaponDamage(), el = this.weaponElement;
    const color = el === "physical" ? 0xeaf4ff : ELEMENT_INFO[el].color;
    this.castT = 0.3; audio.sfx(w);
    switch (w) {
      case "sword": this.bladeWave(dmg * 2.6); break;
      case "daggers": {
        const t = this.findTarget(18, 1.2);
        if (t) { const off = this.pos.clone().sub(t.pos).setY(0).setLength(t.radius + 1); this.teleport(t.pos.clone().add(off)); this.face(t.pos.clone().sub(this.pos)); }
        const n = m >= 10 ? 8 : 5;
        for (let i = 0; i < n; i++) g.after(i * 0.08, () => {
          g.fx.slash(this.pos.clone().setY(this.pos.y + 1.1), this.yaw + (Math.random() - 0.5), 2, 3.2, color, (Math.random() - 0.5) * 1.6, 0.18);
          audio.sfx("daggers");
          for (const e of g.actors) if (e.alive && e.pos.distanceTo(this.pos) < 3.4 + e.radius) { strike(g, e, { amount: dmg * 1.1, el, from: this.pos, source: "player", weapon: w, stagger: 9 }); g.weaponHit(w, e); }
          this.iframes = 0.12;
        });
        break;
      }
      case "greatsword": {
        const a = this.aim(14);
        this.launch(9); const dist = a.target ? Math.min(12, a.target.pos.distanceTo(this.pos)) : 8;
        for (let i = 0; i < 8; i++) g.after(i * 0.07, () => this.drag(a.dir.x * dist / 9, a.dir.z * dist / 9));
        const slam = (r: number, mult: number) => { const p = this.pos.clone(); g.fx.ring(p, r, color, 0.5); g.fx.burst(p, 0xc0a070, 34, 12, 0.7, 0.5, 20); g.fx.shake = 1; audio.sfx("boom"); g.magic.area(p, r, { amount: dmg * mult, el, stagger: 90, weapon: w, knock: 8 }); g.magic.interact(p, r, "earth"); };
        g.after(0.62, () => slam(5.5, 3.2));
        if (m >= 10) g.after(0.95, () => slam(9, 1.8));
        break;
      }
      case "spear": {
        const a = this.aim(16); const start = this.pos.clone(); this.dash(a.dir, 12);
        g.fx.beam(start.setY(start.y + 1), this.yaw, start.distanceTo(this.pos), 0.7, color, 0.35);
        const len = 12;
        for (const e of g.actors) { if (!e.alive) continue; const dx = e.pos.x - start.x, dz = e.pos.z - start.z, along = dx * a.dir.x + dz * a.dir.z; if (along > -1 && along < len + 1.5 && Math.abs(dx * a.dir.z - dz * a.dir.x) < 2 + e.radius) { strike(g, e, { amount: dmg * 2.8, el, from: start, source: "player", weapon: w, stagger: 55, knock: 6 }); g.weaponHit(w, e); } }
        break;
      }
      case "bow": {
        const a = this.aim(32); const p = a.point;
        g.fx.telegraphCircle(p, 6, 0.6, color);
        const n = m >= 10 ? 36 : 18;
        for (let i = 0; i < n; i++) g.after(0.4 + i * (1.6 / n), () => {
          const q = p.clone(); q.x += (Math.random() - 0.5) * 10; q.z += (Math.random() - 0.5) * 10;
          g.magic.shoot({ pos: q.clone().setY(q.y + 14), dir: new THREE.Vector3(0, -1, 0.02), speed: 45, el, dmg: dmg * 0.55, range: 22, radius: 1.4, weapon: w, shape: "arrow" });
        });
        break;
      }
      case "pistols": {
        this.dodgeT = 0.4; this.dodgeDir.copy(this.forward()).negate(); this.iframes = 0.6;
        for (let i = 0; i < 20; i++) g.after(i * 0.035, () => {
          const ang = (i / 20) * Math.PI * 4;
          const dir = new THREE.Vector3(Math.sin(ang), 0, Math.cos(ang));
          const t = i % 2 ? g.magic.nearest(this.pos, 18, new Set()) : null;
          if (t) dir.copy(t.center().sub(this.center()).normalize());
          g.magic.shoot({ pos: this.center().addScaledVector(dir, 0.6), dir, speed: 55, el, dmg: dmg * 0.8, range: 22, weapon: w, shape: "bullet" });
          if (i % 3 === 0) audio.sfx("pistols", 0.6);
        });
        if (m >= 10) g.after(0.8, () => g.magic.spawnZone({ kind: el === "ice" ? "ice" : el === "water" ? "water" : el === "lightning" ? "electric" : "fire", el: el === "physical" ? "fire" : el, pos: this.pos.clone(), r: 5, t: 4, dmg: dmg * 0.5, team: "player", mods: {} }));
        break;
      }
      case "staff": {
        this.mp = Math.min(this.d.maxMp, this.mp + this.d.maxMp * 0.4);
        this.buffs.conduit = m >= 10 ? 20 : 10;
        g.fx.field(this.pos, 1.5, 0x9fd0ff, 60, 4); g.fx.ring(this.pos, 3, 0x9fd0ff);
        break;
      }
    }
  }

  private technique() {
    const g = this.g, c = g.char;
    const id = c.techniques.includes(c.loadout.technique) ? c.loadout.technique : "weaponskill";
    if ((this.cooldowns[id] || 0) > 0) return;
    const def = TECHNIQUES.find((t) => t.id === id)!;
    this.cooldowns[id] = (id === "weaponskill" ? WEAPONS[this.weapon].skillCd : def.cd) * (1 - this.d.cdr);
    if (id === "weaponskill") this.weaponSkill();
    else if (id === "infusion") {
      const first = c.loadout.actives.find(Boolean);
      if (!first) { toast("Equip an elemental ability first.", "#ff9090"); this.cooldowns[id] = 0; return; }
      this.infusion = { el: effective(c, first).el, t: 20 }; this.setWeapon(this.weapon, true);
      g.fx.ring(this.pos, 2.5, ELEMENT_INFO[this.infusion!.el].color);
    } else if (id === "leap") {
      const a = this.aim(16); this.launch(12);
      for (let i = 0; i < 10; i++) g.after(i * 0.08, () => this.drag(a.dir.x * 1.2, a.dir.z * 1.2));
      g.after(0.9, () => { g.fx.ring(this.pos, 7, 0xffd080); g.fx.burst(this.pos, 0xc0a070, 30, 12, 0.6, 0.5, 20); g.fx.shake = 0.9; audio.sfx("boom"); g.magic.area(this.pos.clone(), 7, { amount: this.weaponDamage() * 3, el: this.weaponElement, stagger: 80 }); });
    } else if (id === "warcry") {
      this.buffs.warcry = 10; audio.sfx("roar"); g.fx.ring(this.pos, 9, 0xffc040, 0.7); g.magic.area(this.pos.clone(), 8, { amount: 10, el: "physical", stagger: 60 });
    }
  }

  castSlot(id: string | null, ultimate = false) {
    const g = this.g;
    if (!id) { toast(ultimate ? "No ultimate equipped." : "Empty ability slot — unlock skills with K.", "#c0c0c0"); audio.sfx("error"); return; }
    if (!g.char.skills[id]) return;
    if (this.disabled || this.castT > 0.12) return;
    const def = effective(g.char, id);
    if ((this.cooldowns[id] || 0) > 0) return;
    const isUlt = def.tier === 4;
    const cost = Math.round(isUlt ? def.cost * 0.4 : def.cost);
    if (isUlt && this.ult < 100) { toast(`Ultimate gauge ${Math.floor(this.ult)}% — deal damage to charge.`, "#ffd080"); audio.sfx("error"); return; }
    if (this.mp < cost) { toast("Not enough mana.", "#90b0ff"); audio.sfx("error"); return; }
    this.mp -= cost;
    if (isUlt) { this.ult = 0; g.slowMo(1.1, 0.3); g.fx.shake = 0.6; toast(`✦ ${def.title} ✦`, ELEMENT_INFO[def.el].css); this.iframes = 1.2; }
    const amp = this.buffs.conduit ? 0.85 : 1;
    this.cooldowns[id] = def.cd * amp;
    this.atk = null; this.charging = 0;
    this.castT = isUlt ? 0.7 : 0.35;
    if (this.mounted) this.dismount();
    g.beginCast(def);
    g.magic.cast(def);
    g.action("cast");
  }

  dismount() { this.mounted = false; this.mount?.dispose(); this.mount = null; }
  toggleMount() {
    if (this.mounted) { this.dismount(); return; }
    if (!this.g.char.techniques.includes("mount")) { toast("Learn 'Spirit Stag Mount' in Skills → Techniques.", "#c0c0c0"); return; }
    if (this.combatT > 0 || this.swimming || this.pos.x > 2000) { toast("Cannot mount right now.", "#ff9090"); return; }
    this.mounted = true;
    this.mount = creatureModel({ rig: "deer", size: 1.35, color: 0xe8e0ff, accent: 0x70e0ff });
    this.g.scene.add(this.mount.group);
    this.g.fx.burst(this.center(), 0x90e0ff, 30, 6);
  }

  /* ───── Frame update ───── */
  update(dt: number, control: boolean) {
    const g = this.g, inp = g.input, c = g.char;
    const t = g.time;
    if (control) {
      const sens = 0.0026 * settings.sensitivity;
      this.camYaw -= inp.mouse.dx * sens;
      this.camPitch = THREE.MathUtils.clamp(this.camPitch + inp.mouse.dy * sens, -0.55, 1.25);
      this.camDist = THREE.MathUtils.clamp(this.camDist + inp.mouse.wheel * 0.8, 3.5, 16);
    }
    if (this.dead) {
      this.deadT += dt;
      this.model.animate({ t, move: 0, action: "dead", k: this.deadT }, dt);
      return;
    }
    this.tickStatuses(g, 0); // visuals handled below
    for (const k of Object.keys(this.statuses) as (keyof typeof this.statuses)[]) { this.statuses[k]! -= dt; if (this.statuses[k]! <= 0) delete this.statuses[k]; }
    if (this.has("burn")) { this.hp -= this.burnDps * dt; if (Math.random() < dt * 12) g.fx.field(this.center(), 0.4, 0xff8020, 1, 2); if (this.hp <= 1) this.hp = 1; }

    for (const k of Object.keys(this.cooldowns)) this.cooldowns[k] = Math.max(0, this.cooldowns[k] - dt);
    for (const k of Object.keys(this.buffs)) { this.buffs[k] -= dt; if (this.buffs[k] <= 0) delete this.buffs[k]; }
    if (this.infusion) { this.infusion.t -= dt; if (this.infusion.t <= 0) { this.infusion = null; this.setWeapon(this.weapon, true); } }
    this.iframes -= dt; this.hurtT -= dt; this.castT -= dt; this.comboT -= dt; this.dodgeCd -= dt; this.stealth = Math.max(0, this.stealth - dt); this.combatT -= dt;
    this.mp = Math.min(this.d.maxMp, this.mp + this.d.mpRegen * dt);
    if (this.combatT <= 0) this.hp = Math.min(this.maxHp, this.hp + this.d.hpRegen * dt);
    for (let i = this.regens.length - 1; i >= 0; i--) { const r = this.regens[i]; r.t -= dt; this.hp = Math.min(this.maxHp, this.hp + r.rate * dt); if (Math.random() < dt * 8) g.fx.field(this.pos, 0.7, 0x80ffb0, 1, 2); if (r.t <= 0) this.regens.splice(i, 1); }
    for (let i = this.shields.length - 1; i >= 0; i--) { const s = this.shields[i]; s.t -= dt; s.mesh.position.set(this.pos.x, this.pos.y + 1, this.pos.z); s.mesh.rotation.y += dt; if (s.t <= 0) this.removeShield(i); }
    if (this.lock && (!this.lock.alive || this.lock.pos.distanceTo(this.pos) > 45)) this.lock = null;

    const surf = surface(this.pos.x, this.pos.z);
    const onPlate = g.magic.onPlate(this.pos.x, this.pos.z);
    const wasSwim = this.swimming;
    this.swimming = surf.water && surf.y < -1.15 && this.pos.y < 0.1 && !onPlate;
    if (this.swimming && !wasSwim) { audio.sfx("splash"); g.fx.burst(this.pos.clone().setY(0), 0xc0e8ff, 24, 6); if (this.mounted) this.dismount(); delete this.statuses.burn; }
    if (surf.water && this.pos.y < 0) this.addStatus("wet", 3);
    if ((g.world.weather === "rain" || g.world.weather === "storm") && this.pos.x < 2000) this.addStatus("wet", 1);

    let mx = 0, mz = 0;
    if (control) {
      if (inp.key("forward")) mz += 1;
      if (inp.key("back")) mz -= 1;
      if (inp.key("left")) mx -= 1;
      if (inp.key("right")) mx += 1;
    }
    const f = this.camForward(), r = new THREE.Vector3(-f.z, 0, f.x);
    const move = f.multiplyScalar(mz).add(r.multiplyScalar(mx));
    if (move.lengthSq() > 1) move.normalize();
    const moving = move.lengthSq() > 0.01;
    const busy = this.hurtT > 0;
    const gdt = dt;

    if (control && !busy) {
      // weapon switching, lock-on
      for (let i = 0; i < 7; i++) if (inp.pressed.has("Digit" + (i + 1))) this.setWeapon(WEAPON_TYPES[i]);
      if (inp.hit("lockon")) { if (this.lock) this.lock = null; else { this.lock = this.findTarget(35, 1.4); if (!this.lock) toast("No target in view.", "#c0c0c0"); } }
      if (inp.hit("mount")) this.toggleMount();
      this.guarding = inp.key("guard") && !this.swimming && !this.mounted && this.dodgeT <= 0;
      if (this.guarding) { if (this.guardT < 0) { this.guardT = 0; this.atk = null; const tg = this.findTarget(8, 1.5); if (tg) this.face(tg.pos.clone().sub(this.pos)); else this.face(this.camForward()); } else this.guardT += dt; } else this.guardT = -1;
      // dodge
      if ((inp.hit("dodge") || inp.pressed.has("AltLeft")) && this.dodgeCd <= 0 && this.stamina >= 18 && !this.disabled) {
        this.stamina -= 20; this.atk = null; this.charging = 0;
        this.dodgeT = c.techniques.includes("phantomstep") ? 0.52 : 0.42;
        this.dodgeCd = 0.55 * (1 - passiveRank(c, "dodgeUp") * 0.15);
        this.dodgeDir.copy(moving ? move : this.forward().negate()).normalize();
        if (moving) this.face(this.dodgeDir);
        if (c.techniques.includes("phantomstep")) this.iframes = 0.45;
        audio.sfx("dodge"); g.action("dodge");
        if (this.mounted) this.dismount();
      }
      // jump
      if (inp.hit("jump") && !this.swimming && !this.disabled) {
        const max = 1 + (c.techniques.includes("doublejump") || passiveRank(c, "aerial") ? 1 : 0) + passiveRank(c, "spec_Skydancer");
        if (this.grounded || this.climbing) { this.velY = this.mounted ? 11 : 9.5; this.grounded = false; this.jumps = 1; this.climbing = false; audio.sfx("jump"); }
        else if (this.jumps < max) { this.velY = 9; this.jumps++; audio.sfx("jump"); g.fx.ring(this.pos, 1.5, 0xc0ffe0, 0.3); }
      }
      if (inp.hit("potion")) g.quickPotion();
      // attacks
      if (!this.mounted && !(this.guarding && !this.swimming) && !this.disabled) {
        if (inp.pressed.has("Mouse0")) { if (!this.atk) this.startAttack("light"); else this.queued = "light"; }
        if (inp.pressed.has("Mouse2")) { if (!this.atk) this.startAttack("heavy"); else this.queued = "heavy"; }
        if (inp.down.has("Mouse0")) {
          this.hold += dt;
          if (this.hold > 0.4 && !this.atk) { this.charging += dt; if (Math.random() < dt * 30) g.fx.field(this.pos, 1, this.charging > 0.5 ? 0xffe070 : 0xffffff, 1, 3, 0.5, 0.25); }
        } else {
          if (this.charging > 0.5 && !this.atk) this.startAttack("charged");
          this.hold = 0; this.charging = 0;
        }
        if (inp.hit("skill")) this.technique();
      }
      (["ability1", "ability2", "ability3", "ability4"] as const).forEach((k, i) => { if (inp.hit(k)) this.castSlot(c.loadout.actives[i]); });
      if (inp.hit("ultimate")) this.castSlot(c.loadout.ultimate, true);
    } else { this.guarding = false; this.charging = 0; }

    // attack progress
    if (this.atk) {
      const a = this.atk; a.t += dt;
      if (!a.done && a.t >= a.dur * 0.42) {
        a.done = true;
        this.resolveAttack(a);
      }
      if (a.def.step && a.t < a.dur * 0.5) this.dashStep(this.forward(), (a.def.step / (a.dur * 0.5)) * dt);
      if (a.t >= a.dur) { this.atk = null; this.comboT = 0.45; const q = this.queued; this.queued = null; if (q) this.startAttack(q); }
    }

    // movement
    this.sprinting = control && inp.key("sprint") && moving && this.stamina > 1 && !this.guarding;
    let speed = 7.2 * this.d.moveSpeed * this.speedMult * (this.buffs.swift ? 1.2 : 1) * (g.tempBuff.speed || 1);
    if (this.sprinting) { speed *= 1.55; if (!this.mounted && !this.swimming && this.combatT > 0) this.stamina -= 12 * dt; else if (!this.mounted) this.stamina -= 6 * dt; }
    if (this.mounted) speed *= 1.9;
    if (control && inp.key("walk") && !this.sprinting) speed *= 0.42;
    if (this.guarding) speed *= 0.35;
    if (this.atk) speed *= this.weapon === "pistols" || this.weapon === "bow" ? 0.65 : 0.2;
    if (this.charging > 0) speed *= 0.4;
    if (this.castT > 0) speed *= 0.3;
    if (this.swimming) speed *= (c.techniques.includes("gills") ? 0.95 : 0.65);
    if (busy || this.disabled) speed = 0;

    const prev = this.pos.clone();
    this.climbing = false;
    if (this.dodgeT > 0) {
      this.dodgeT -= dt;
      this.dashStep(this.dodgeDir, 15 * dt);
    } else if (moving && speed > 0) {
      const dir = move.clone().normalize();
      const h0 = height(this.pos.x, this.pos.z), h1 = height(this.pos.x + dir.x * 0.9, this.pos.z + dir.z * 0.9);
      const steep = (h1 - h0) / 0.9 > 0.85 && h1 > this.pos.y + 0.5 && this.pos.x < 2000;
      let vx = move.x * speed, vz = move.z * speed;
      if (surf.ice && this.grounded) { this.slide.lerp(new THREE.Vector3(vx, 0, vz), dt * 1.8); vx = this.slide.x; vz = this.slide.z; }
      if (steep && !this.swimming) {
        if (this.stamina > 2 && !this.mounted) {
          this.climbing = true; const sure = c.techniques.includes("swiftclimb");
          this.stamina -= (sure ? 7 : 14) * dt;
          const up = (sure ? 5 : 3.4) * dt;
          this.pos.y += up; this.velY = 0;
          if (this.pos.y >= h1 - 0.2) { this.pos.x += dir.x * 0.9; this.pos.z += dir.z * 0.9; this.pos.y = h1; }
        }
      } else { this.pos.x += vx * gdt; this.pos.z += vz * gdt; }
      if (!this.atk && this.castT <= 0) {
        const want = this.lock && !this.sprinting ? Math.atan2(this.lock.pos.x - this.pos.x, this.lock.pos.z - this.pos.z) : Math.atan2(dir.x, dir.z);
        this.yaw += angleDiff(want, this.yaw) * Math.min(1, dt * 14);
      }
    } else if (surf.ice && this.grounded && this.slide.lengthSq() > 0.2 && !busy) { this.pos.x += this.slide.x * dt; this.pos.z += this.slide.z * dt; this.slide.multiplyScalar(1 - dt * 1.4); }
    if (busy && this.slide.lengthSq() > 0.1) { this.dashStep(this.slide.clone().normalize(), this.slide.length() * dt); this.slide.multiplyScalar(1 - dt * 5); }

    if (this.pos.x < 2000) { const rr = Math.hypot(this.pos.x, this.pos.z); if (rr > 890) { this.pos.x *= 890 / rr; this.pos.z *= 890 / rr; } }
    else if (height(this.pos.x, this.pos.z) < 0) { this.pos.x = prev.x; this.pos.z = prev.z; }
    g.world.collide(this.pos, this.radius);
    g.magic.blocks(this.pos, this.radius);
    for (const a of g.actors) if (a.alive && !a.untargetable) { const dx = this.pos.x - a.pos.x, dz = this.pos.z - a.pos.z, d = Math.hypot(dx, dz), m = this.radius + a.radius * 0.8; if (d < m && d > 0.01 && Math.abs(a.pos.y - this.pos.y) < a.height && this.dodgeT <= 0) { this.pos.x = a.pos.x + (dx / d) * m; this.pos.z = a.pos.z + (dz / d) * m; } }

    // vertical
    let floor = height(this.pos.x, this.pos.z);
    const s2 = surface(this.pos.x, this.pos.z);
    if (s2.ice) floor = Math.max(floor, 0.15);
    if (g.magic.onPlate(this.pos.x, this.pos.z)) floor = Math.max(floor, 0.25);
    for (const w of g.magic.walls) if (w.el !== "fire") for (const q of w.pts) if (this.pos.y > q.y + 2.4 && Math.hypot(q.x - this.pos.x, q.z - this.pos.z) < 1) floor = Math.max(floor, q.y + 2.7);
    this.diving = false;
    if (this.swimming) {
      const bottom = floor + 0.2;
      let vy = 0;
      if (control && inp.key("guard")) vy = -4.5; else if (control && inp.key("jump")) vy = 4.5; else if (this.pos.y > -1.6) vy = (-1.05 - this.pos.y) * 3;
      this.pos.y = THREE.MathUtils.clamp(this.pos.y + vy * dt, bottom, -1.0);
      if (control && inp.hit("jump") && this.pos.y > -1.3) { this.velY = 7; this.pos.y = 0.15; this.swimming = false; this.grounded = false; }
      else { this.velY = 0; this.grounded = false; }
      this.diving = this.pos.y < -1.8;
    } else if (!this.climbing) {
      if (this.grounded && this.velY <= 0 && this.pos.y - floor < 0.8) { this.pos.y = floor; }
      else {
        this.velY -= 25 * dt * (this.velY < 0 && passiveRank(c, "aerial") > 1 && control && inp.key("jump") ? 0.25 : 1);
        this.pos.y += this.velY * dt;
        this.grounded = false;
      }
      if (this.pos.y <= floor) { if (this.velY < -18) this.damage({ amount: (-this.velY - 18) * 4, el: "physical", from: this.pos, source: "env" }); this.pos.y = floor; this.velY = 0; this.grounded = true; this.jumps = 0; }
      else if (this.pos.y - floor > 0.35) this.grounded = false;
    }
    // drowning, lava, falling into the void
    const breathMax = c.techniques.includes("gills") ? 3 : 1;
    if (this.diving) { this.breath = Math.max(0, this.breath - (5 / breathMax) * dt); if (this.breath <= 0) this.damage({ amount: this.maxHp * 0.08 * dt + 0.6, el: "physical", from: this.pos, source: "env" }); }
    else this.breath = Math.min(100, this.breath + 40 * dt);
    if (s2.lava && this.pos.y < floor + 0.4 && Math.random() < dt * 4) { this.damage({ amount: this.maxHp * 0.07, el: "fire", from: this.pos, source: "env" }); this.addStatus("burn", 2); this.burnDps = this.maxHp * 0.01; }
    if (this.pos.x < 2000 && inCelestial(this.pos.x, this.pos.z) && this.pos.y < 24) { this.pos.copy(this.lastSafe); this.velY = 0; this.grounded = true; this.damage({ amount: this.maxHp * 0.12, el: "physical", from: this.pos, source: "env" }); toast("The winds carry you back.", "#c0e0ff"); }
    else if (this.grounded && !s2.lava && !s2.water && (!inCelestial(this.pos.x, this.pos.z) || floor > 45)) this.lastSafe.copy(this.pos);

    if (!this.sprinting && !this.atk && !this.climbing && this.dodgeT <= 0) this.stamina = Math.min(this.d.maxStamina, this.stamina + this.d.staminaRegen * dt * (this.guarding ? 0.3 : 1));
    this.stamina = Math.max(0, this.stamina);

    // footsteps
    if (this.grounded && moving && speed > 1) { this.stepT -= dt * speed; if (this.stepT <= 0) { this.stepT = this.mounted ? 4 : 2.4; audio.sfx("step"); if (this.sprinting) g.fx.burst(this.pos, 0xc8b890, 2, 2, 0.4, 0.3, 2); } }
    if (this.swimming && moving && Math.random() < dt * 8) g.fx.burst(this.pos.clone().setY(0.1), 0xd0f0ff, 3, 2, 0.4, 0.2);
    if (this.stealth > 0 && Math.random() < dt * 10) g.fx.field(this.pos, 0.5, 0x40206a, 1, 2);
    if (this.weapon3d && this.atk && this.atk.t > this.atk.dur * 0.2 && !WEAPONS[this.weapon].ranged) {
      const tip = new THREE.Vector3(0, this.weapon === "greatsword" ? 1.5 : this.weapon === "spear" ? 1.9 : 0.8, 0); this.weapon3d.main.localToWorld(tip);
      g.fx.particle(tip.x, tip.y, tip.z, 0, 0, 0, this.weaponElement === "physical" ? 0xd8ecff : ELEMENT_INFO[this.weaponElement as Element].color, 0.2, 0.45);
    }

    // pose
    let action: Action = "idle", k = 0, pose = "";
    let anim = moving && speed > 0 ? (this.sprinting ? 1.5 : 1) : 0;
    if (this.victoryT > 0) { this.victoryT -= dt; action = "victory"; }
    else if (this.hurtT > 0) action = "hurt";
    else if (this.dodgeT > 0) { action = "dodge"; k = 1 - this.dodgeT / 0.42; }
    else if (this.mounted) { action = "sit"; anim = 0; }
    else if (this.swimming && !this.atk && this.castT <= 0) action = "swim";
    else if (this.climbing) action = "climb";
    else if (this.castT > 0) { action = "cast"; k = 1 - this.castT / 0.35; }
    else if (this.atk) { action = "attack"; k = (this.atk.t - this.atk.dur * 0.2) / (this.atk.dur * 0.45); pose = this.atk.def.pose; if (this.atk.t < this.atk.dur * 0.2) action = "windup"; }
    else if (this.charging > 0) { action = "windup"; pose = this.weapon === "bow" || this.weapon === "pistols" ? "shoot" : this.weapon === "spear" ? "thrust" : "over"; }
    else if (this.guarding) action = "guard";
    else if (!this.grounded) action = "air";
    this.model.group.position.copy(this.pos);
    if (this.mounted && this.mount) {
      this.mount.group.position.copy(this.pos); this.mount.group.rotation.y = this.yaw;
      this.mount.animate({ t, move: moving ? 1.4 : 0, action: "idle", k: 0 }, dt);
      this.model.group.position.y += 0.75;
    }
    this.model.group.rotation.y = this.yaw;
    this.model.animate({ t, move: anim, action, k, pose }, dt);
    this.model.skin.opacity(this.stealth > 0 ? 0.35 : 1);
    this.model.skin.flash(this.hurtT > 0.1 ? 0.8 : this.charging > 0.5 ? 0.3 : 0, this.hurtT > 0.1 ? 0xff3030 : 0xffe080);
  }

  private dashStep(dir: THREE.Vector3, dist: number) {
    const nx = this.pos.x + dir.x * dist, nz = this.pos.z + dir.z * dist, h = height(nx, nz);
    if ((this.pos.x > 2000 && h < 0) || h - this.pos.y > 1.4) return;
    this.pos.x = nx; this.pos.z = nz;
  }

  updateCamera(dt: number, camera: THREE.PerspectiveCamera) {
    if (this.lock) {
      const want = Math.atan2(this.pos.x - this.lock.pos.x, this.pos.z - this.lock.pos.z);
      this.camYaw += angleDiff(want, this.camYaw) * Math.min(1, dt * 5);
    }
    const big = this.lock?.boss ? 1.35 : 1;
    const focus = this.pos.clone(); focus.y += this.mounted ? 2.6 : 1.7;
    const dist = this.camDist * big;
    const want = new THREE.Vector3(Math.sin(this.camYaw) * Math.cos(this.camPitch), Math.sin(this.camPitch), Math.cos(this.camYaw) * Math.cos(this.camPitch));
    // pull the camera in if terrain would occlude the view
    let d = dist;
    for (let s = 1; s <= dist; s += 0.8) {
      const x = focus.x + want.x * s, z = focus.z + want.z * s, y = focus.y + want.y * s;
      const h = height(x, z);
      if (this.pos.x < 2000 && (h > y - 0.3 || (y < h + 6 && this.g.world.blocksCamera(x, z)))) { d = Math.max(2.2, s - 0.8); break; }
    }
    const target = focus.clone().addScaledVector(want, d);
    const h = height(target.x, target.z);
    if (this.pos.x < 2000) target.y = Math.max(target.y, h + 0.5);
    if (this.camPos.distanceTo(target) > 30) this.camPos.copy(target);
    this.camPos.lerp(target, 1 - Math.exp(-dt * 20));
    camera.position.copy(this.camPos);
    const sh = this.g.fx.shake * (settings.shake ? 1 : 0);
    if (sh > 0) { camera.position.x += (Math.random() - 0.5) * sh * 0.5; camera.position.y += (Math.random() - 0.5) * sh * 0.5; }
    camera.lookAt(focus);
  }
  dispose() { this.clearEffects(); this.dismount(); this.model.dispose(); }
}
