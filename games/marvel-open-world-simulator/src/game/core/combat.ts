// Shared combat framework: area/line damage, knockback, targets, crits, ult charge
import * as THREE from 'three';
import type { Engine } from './engine';
import type { Enemy, DmgType } from '../ai/enemies';
import { segDist } from './projectiles';

export interface Target {
  id: string; kind: string; pos: THREE.Vector3; radius: number; hp: number; maxHp: number; alive: boolean;
  hit: (dmg: number, o: DealOpts) => void;
}
export interface DealOpts {
  type?: DmgType; force?: number; src?: string; stagger?: number; struct?: number; stun?: number; crit?: boolean; noText?: boolean; heroKey?: string;
  noCrit?: boolean; sneak?: boolean; lift?: number; event?: number;
}
const _v = new THREE.Vector3(), _w = new THREE.Vector3();

export class Combat {
  targets: Target[] = [];
  combo = 0; comboT = 0;
  constructor(public e: Engine) {}

  /** Roll a critical hit for the active hero */
  rollCrit(): boolean { return Math.random() < this.e.stat('crit'); }
  dmgMul(): number { return this.e.stat('dmg'); }

  hitEnemy(en: Enemy, dmg: number, dir: THREE.Vector3, o: DealOpts = {}): number {
    if (en.dead) return 0;
    const crit = o.crit ?? (!o.noCrit && this.rollCrit());
    const d = dmg * this.dmgMul() * (crit ? 1.8 : 1);
    const dd = en.takeDamage(d, { dir, force: o.force ?? 0, src: o.src ?? this.e.heroId, type: o.type ?? 'physical', stagger: o.stagger ?? 0, crit, stun: o.stun, lift: o.lift }, this.e);
    if (dd > 0) {
      this.e.onDealDamage(dd, en, crit);
      if (this.combo === 0 || this.comboT > 0) this.combo++;
      this.comboT = 2.5;
      this.e.city.hurtCivilians(en.center(), 2.2, d * 0.3, o.src, o.event);
    }
    return dd;
  }
  /** Damage everything in a sphere: enemies, targets, props, vehicles, buildings */
  area(c: THREE.Vector3, radius: number, dmg: number, o: DealOpts & { kind?: string; falloff?: boolean } = {}): number {
    const ev = o.event ?? this.e.city.nextEvent();
    let n = 0;
    // Primary civilian path: the blast itself. All nested paths share the event token.
    this.e.city.hurtCivilians(c, radius + 1, dmg * 0.7, o.src, ev);
    for (const en of this.e.enemies.list) {
      if (en.dead || en.state === 'grabbed') continue;
      const d = en.center().distanceTo(c) - en.radius;
      if (d > radius) continue;
      const f = o.falloff === false ? 1 : 1 - Math.max(0, d) / radius * 0.55;
      const dir = _v.copy(en.center()).sub(c).setY(0.25).normalize().clone();
      this.hitEnemy(en, dmg * f, dir, { ...o, event: ev, force: (o.force ?? 0) * f });
      n++;
    }
    for (const t of this.targets) {
      if (!t.alive) continue; if (t.pos.distanceTo(c) - t.radius > radius) continue;
      t.hit(dmg * this.dmgMul(), o); n++;
    }
    this.e.city.damageArea(c, radius, dmg * 0.4, { kind: o.type, force: (o.force ?? 0) * 0.9, src: o.src, struct: o.struct ?? 0, event: ev });
    return n;
  }
  /** Beam / line damage along a segment */
  line(a: THREE.Vector3, b: THREE.Vector3, width: number, dmg: number, o: DealOpts = {}): number {
    let n = 0; const dir = _w.copy(b).sub(a).normalize().clone();
    for (const en of this.e.enemies.list) {
      if (en.dead) continue;
      if (segDist(a, b, en.center()) < en.radius + width) { this.hitEnemy(en, dmg, dir, o); n++; }
    }
    for (const t of this.targets) if (t.alive && segDist(a, b, t.pos) < t.radius + width) { t.hit(dmg * this.dmgMul(), o); n++; }
    return n;
  }
  update(dt: number) {
    if (this.comboT > 0) { this.comboT -= dt; if (this.comboT <= 0) this.combo = 0; }
    for (let i = this.targets.length - 1; i >= 0; i--) if (!this.targets[i].alive) this.targets.splice(i, 1);
  }
}
