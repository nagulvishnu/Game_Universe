import * as THREE from "three";
import { ELEMENT_INFO, type DamageType, type Element, type Mods } from "../data/elements";
import type { WeaponType } from "../data/items";
import { passiveRank } from "../state/character";
import { audio } from "./audio";
import type { Game } from "./game";

export type Status = "burn" | "wet" | "chill" | "frozen" | "shock" | "mark" | "radiant" | "mud" | "blind";
export interface Hit {
  amount: number; el: DamageType; from: THREE.Vector3; source: "player" | "enemy" | "env" | "ally";
  stagger?: number; knock?: number; ability?: string; weapon?: WeaponType; mods?: Mods; melee?: boolean; dot?: boolean; attacker?: Actor; noReact?: boolean;
}

export class Actor {
  pos = new THREE.Vector3();
  push = new THREE.Vector3();
  yaw = 0;
  hp = 1; maxHp = 1; alive = true;
  radius = 0.6; height = 1.8;
  statuses: Partial<Record<Status, number>> = {};
  burnDps = 0;
  stagger = 0; poise = 60; stunned = 0;
  weak: Element[] = []; resist: Element[] = [];
  corrupted = false; boss = false; elite = false;
  flashT = 0; private reactCd = 0; private chillStacks = 0; private dotT = 0;
  name = "";
  /** invulnerability (intro sequences, submerged bosses) */
  untargetable = false;

  has(s: Status) { return (this.statuses[s] || 0) > 0; }
  addStatus(s: Status, t: number) {
    if (this.boss && (s === "frozen" || s === "blind")) t *= 0.35;
    this.statuses[s] = Math.max(this.statuses[s] || 0, t);
  }
  get frozen() { return this.has("frozen"); }
  get disabled() { return this.stunned > 0 || this.frozen; }
  get speedMult() { return (this.has("chill") ? 0.6 : 1) * (this.has("mud") ? 0.5 : 1); }
  statusText() {
    const icons: Record<Status, string> = { burn: "🔥", wet: "💧", chill: "❄️", frozen: "🧊", shock: "⚡", mark: "👁️", radiant: "✨", mud: "🟤", blind: "🌫️" };
    return (Object.keys(this.statuses) as Status[]).filter((s) => this.has(s)).map((s) => icons[s]).join("") + (this.stunned > 0 ? "💫" : "");
  }
  tickStatuses(g: Game, dt: number) {
    for (const k of Object.keys(this.statuses) as Status[]) {
      this.statuses[k]! -= dt;
      if (this.statuses[k]! <= 0) delete this.statuses[k];
    }
    this.reactCd -= dt;
    this.stunned = Math.max(0, this.stunned - dt);
    this.stagger = Math.max(0, this.stagger - dt * this.poise * 0.08);
    this.flashT -= dt;
    this.dotT += dt;
    if (this.dotT > 0.5) {
      this.dotT = 0;
      if (this.has("burn") && this.burnDps > 0) strike(g, this, { amount: this.burnDps * 0.5, el: "fire", from: this.pos, source: "player", dot: true, noReact: true });
    }
    const c = new THREE.Vector3(this.pos.x, this.pos.y + this.height * 0.6, this.pos.z);
    if (this.has("burn") && Math.random() < dt * 14) g.fx.field(c, this.radius, 0xff7a20, 1, 2.2, 0.5, 0.35);
    if (this.has("wet") && Math.random() < dt * 5) g.fx.field(c, this.radius, 0x60b0ff, 1, -1.5, 0.4, 0.16);
    if (this.has("shock") && Math.random() < dt * 8) g.fx.field(c, this.radius, 0xf0e080, 1, 0.5, 0.2, 0.3);
    if (this.has("mark") && Math.random() < dt * 4) g.fx.field(c, this.radius * 0.5, 0xc050ff, 1, 1.5, 0.5, 0.25);
    if (this.has("chill") && Math.random() < dt * 4) g.fx.field(c, this.radius, 0xc8f4ff, 1, 0.3, 0.6, 0.2);
  }

  /** Elemental reactions. Returns the damage multiplier. A short internal cooldown stops any pair from dominating. */
  private react(g: Game, hit: Hit): number {
    const el = hit.el;
    if (el === "physical") {
      if (this.frozen && (hit.stagger || 0) >= 25) { delete this.statuses.frozen; g.fx.burst(this.center(), 0xdffaff, 26, 9, 0.7, 0.4); label(g, this, "SHATTER!", "#cdf4ff"); return 1.6; }
      return 1;
    }
    if (this.reactCd > 0) return 1;
    let mult = 1, name = "";
    const c = this.center();
    if (el === "lightning" && this.has("wet")) {
      name = "ELECTROCUTE"; mult = 1.6; this.stunned = Math.max(this.stunned, this.boss ? 0.3 : 1);
      for (const o of g.actors) if (o !== (this as Actor) && o.alive && o.has("wet") && o.pos.distanceTo(this.pos) < 9) { g.fx.lightning(c, o.center()); strike(g, o, { ...hit, amount: hit.amount * 0.5, noReact: true }); }
    } else if (el === "ice" && this.has("wet")) { name = "FLASH FREEZE"; mult = 1.2; delete this.statuses.wet; this.addStatus("frozen", 2); }
    else if ((el === "fire" && (this.has("frozen") || this.has("chill"))) || (el === "ice" && this.has("burn"))) {
      name = "MELT"; mult = 1.7; delete this.statuses.frozen; delete this.statuses.chill; delete this.statuses.burn; g.magic.steam(this.pos, 3);
    } else if ((el === "fire" && this.has("wet")) || (el === "water" && this.has("burn"))) {
      name = "STEAM"; mult = 0.85; delete this.statuses.wet; delete this.statuses.burn; g.magic.steam(this.pos, 4.5);
    } else if (el === "wind" && this.has("burn")) {
      name = "WILDFIRE"; mult = 1.2;
      for (const o of g.actors) if (o !== (this as Actor) && o.alive && o.pos.distanceTo(this.pos) < 7) { o.addStatus("burn", 4); o.burnDps = Math.max(o.burnDps, this.burnDps); g.fx.lightning(c, o.center(), 0xff8030); }
      this.addStatus("burn", 5);
    } else if (el === "wind" && this.has("chill")) {
      name = "BLIZZARD"; mult = 1.2;
      for (const o of g.actors) if (o !== (this as Actor) && o.alive && o.pos.distanceTo(this.pos) < 7) o.addStatus("chill", 4);
      this.addStatus("chill", 6);
    } else if (el === "earth" && this.has("shock")) { name = "CONDUCTION"; mult = 1.4; this.stunned = Math.max(this.stunned, 0.6); }
    else if (el === "earth" && this.has("wet")) { name = "MIRE"; this.addStatus("mud", 5); delete this.statuses.wet; }
    else if (el === "light" && this.has("mark")) { name = "PURGE"; mult = 1.7; delete this.statuses.mark; g.fx.flashSphere(c, 3, 0xfff0a0); }
    else if (el === "shadow" && this.has("radiant")) { name = "ECLIPSE"; mult = 1.55; delete this.statuses.radiant; g.fx.flashSphere(c, 3, 0x8030c0); }
    else if (el === "lightning" && this.has("mark")) {
      name = "VOID CHARGE"; mult = 1.35;
      const o = g.actors.find((a) => a !== (this as Actor) && a.alive && a.pos.distanceTo(this.pos) < 10);
      if (o) { g.fx.lightning(c, o.center(), 0x9040ff); strike(g, o, { ...hit, el: "shadow", amount: hit.amount * 0.6, noReact: true }); }
    } else if (el === "light" && this.has("wet")) { name = "HALLOWED TIDE"; mult = 1.1; g.player.heal(g.player.d.maxHp * 0.04); }
    if (name) { this.reactCd = 1.4; label(g, this, name, ELEMENT_INFO[el].css); }
    return mult;
  }
  center() { return new THREE.Vector3(this.pos.x, this.pos.y + this.height * 0.55, this.pos.z); }

  applyElement(g: Game, el: DamageType, amount: number, mods?: Mods) {
    const P = (id: string) => passiveRank(g.char, id);
    const dur = 1 + P("controlDur") * 0.15;
    if (el === "fire") { this.addStatus("burn", 4); this.burnDps = Math.max(this.burnDps * (this.has("burn") ? 1 : 0), amount * 0.12 * (1 + P("burnDmg") * 0.3)); }
    if (el === "water") this.addStatus("wet", 8);
    if (el === "ice") {
      this.addStatus("chill", 4 * (1 + P("spec_Frostwarden") * 0.25) * dur);
      if (++this.chillStacks >= 4) { this.chillStacks = 0; this.addStatus("frozen", 1.5 * (1 + P("freezeDur") * 0.25)); }
    }
    if (el === "lightning") this.addStatus("shock", 3);
    if (el === "shadow") this.addStatus("mark", mods?.mark || 4);
    if (el === "light") this.addStatus("radiant", 5);
    if (mods?.freeze) this.addStatus("frozen", mods.freeze * (1 + P("freezeDur") * 0.25) * dur);
    if (mods?.stun) this.stunned = Math.max(this.stunned, mods.stun * (this.boss ? 0.15 : 1) * dur);
    if (mods?.mark) this.addStatus("mark", mods.mark);
  }

  /** Damage to a creature or boss. */
  receive(g: Game, hit: Hit): number {
    if (!this.alive || this.untargetable) return 0;
    const P = (id: string) => passiveRank(g.char, id);
    const d = g.player.d;
    let amt = hit.amount;
    let crit = false;
    if (hit.el !== "physical") {
      if (this.weak.includes(hit.el)) amt *= 1.5;
      if (this.resist.includes(hit.el)) amt *= 0.5;
    }
    if (hit.source === "player" && !hit.dot) {
      let cc = d.crit + (hit.el === "fire" ? P("fireCrit") * 0.06 : 0);
      if (hit.weapon === "daggers") cc += 0.12 + (g.char.weapons.daggers.level >= 3 ? 0.1 : 0);
      if (Math.random() < cc) { crit = true; amt *= d.critDmg; }
      if (g.player.stealth > 0) { amt *= P("spec_Nightblade") ? 3 : 1.5; crit = true; g.player.stealth = 0; }
      if (this.has("mark")) amt *= 1 + P("markDmg") * 0.15;
      if (this.frozen) amt *= 1 + P("shatter") * 0.2 + P("spec_Cryomancer") * 0.3;
      if (this.corrupted && hit.el === "light") amt *= 1.3 + P("purge") * 0.15;
      amt *= g.player.damageBuff;
    }
    if (hit.mods?.execute && this.hp < this.maxHp * 0.35) amt *= 1 + hit.mods.execute;
    if (!hit.noReact) amt *= this.react(g, hit);
    amt *= this.damageTakenMult(g, hit);
    amt = Math.max(1, Math.round(amt * (0.93 + Math.random() * 0.14)));
    this.hp -= amt;
    if (hit.source === "player") g.char.stats.damage += amt;
    if (!hit.dot && !hit.noReact) this.applyElement(g, hit.el, hit.amount, hit.mods);
    else if (hit.noReact && !hit.dot) this.applyElement(g, hit.el, hit.amount, hit.mods);

    const pos = this.center(); pos.y += this.height * 0.3; pos.x += (Math.random() - 0.5) * this.radius; 
    const color = hit.el === "physical" ? (crit ? "#ffd040" : "#ffffff") : ELEMENT_INFO[hit.el].css;
    if (hit.source !== "enemy") g.fx.number(pos, `${amt}${crit ? "!" : ""}`, color, crit);
    this.flashT = hit.dot ? this.flashT : 0.12;
    if (!hit.dot) {
      let stag = (hit.stagger || 8) * (1 + P("staggerDmg") * 0.25) * (hit.el === "earth" ? 1.6 : 1);
      if (hit.weapon === "greatsword" && g.char.weapons.greatsword.level >= 3) stag *= 1.25;
      this.addStagger(g, stag);
      if (hit.knock) this.shove(hit.from, hit.knock);
      if (hit.mods?.knock && !hit.knock) this.shove(hit.from, hit.mods.knock);
      if (hit.mods?.pull) this.shove(hit.from, -Math.min(hit.mods.pull, this.pos.distanceTo(hit.from) * 2.5));
    }
    this.onDamaged(g, hit);
    if (this.hp <= 0 && this.alive) { this.hp = 0; this.alive = false; g.onKill(this, hit); }
    return amt;
  }
  shove(from: THREE.Vector3, force: number) {
    if (this.boss) return;
    const dx = this.pos.x - from.x, dz = this.pos.z - from.z, l = Math.hypot(dx, dz) || 1;
    const f = force * (this.elite ? 0.4 : 1);
    this.push.x += (dx / l) * f; this.push.z += (dz / l) * f;
  }
  addStagger(g: Game, amount: number) {
    if (this.stunned > 0) return;
    this.stagger += amount;
    if (this.stagger >= this.poise) {
      this.stagger = 0; this.stunned = this.boss ? 3.5 : 1.6;
      label(g, this, "STAGGERED", "#ffe070"); audio.sfx("crit"); this.onStagger(g);
    }
  }
  protected damageTakenMult(_g: Game, _hit: Hit) { return 1; }
  protected onDamaged(_g: Game, _hit: Hit) {}
  protected onStagger(_g: Game) {}
}

function label(g: Game, a: Actor, text: string, color: string) {
  const p = a.center(); p.y += a.height * 0.6; g.fx.number(p, text, color, false);
}
export function strike(g: Game, target: Actor, hit: Hit) { return target.receive(g, hit); }
