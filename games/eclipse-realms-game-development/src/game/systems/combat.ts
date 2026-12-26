import * as THREE from 'three';
import type { Actor, Projectile, Telegraph, Zone } from '../entities/actor';
import { Boss, Pillar } from '../entities/boss';
import type { Element } from '../types';
import { ELEMENTS } from '../data/combat';
import type { Engine } from '../engine';
import { computeStats, has } from './progression';

export interface Hit {
  amount: number; // raw damage before target modifiers
  element?: Element;
  heavy?: boolean;
  stagger?: number;
  knock?: number;
  from: THREE.Vector3;
  source: 'melee' | 'ranged' | 'skill' | 'ally' | 'dot';
  noReact?: boolean;
  finisher?: boolean;
}

/** Applies a player (or creature) hit, including elemental reactions. Returns damage dealt. */
export function damageActor(g: Engine, a: Actor, h: Hit): number {
  if (!a.alive || !a.targetable) return 0;
  if (a instanceof Boss && a.state === 'dormant') a.begin(g);
  if (a instanceof Boss && a.invulnerable) { g.vfx.number(a.center(), 'IMMUNE', '#9aa4b8', 0.9); return 0; }
  const p = g.profile;
  const fromPlayer = h.source !== 'ally';
  const st = a.st;
  const center = a.center();
  let dmg = h.amount;
  let color = h.element ? ELEMENTS[h.element].css : '#ffffff';
  let big = 1;
  const label: string[] = [];
  const reactMult = has(p, 'm3') ? 1.3 : 1;
  let stagger = h.stagger ?? 6;

  if (h.element && a.weak === h.element) { dmg *= 1.4; stagger *= 1.3; label.push('WEAK'); }
  if (h.element && a.resist === h.element) { dmg *= 0.6; label.push('RESIST'); }

  if (fromPlayer && !h.noReact) {
    // Reactions are gated per target so they cannot be chained without limit.
    if (st.frozen > 0 && (h.heavy || h.element === 'fire') && st.reactCd <= 0) {
      dmg *= 1 + 0.6 * reactMult; st.frozen = 0; st.reactCd = 1.5; label.push('SHATTER'); big = 1.4;
      g.vfx.burst(center, 0xbfefff, 40, 9, 0.5, 0.7, -14, 1); g.audio.play('ice');
    }
    if (h.element === 'lightning' && st.wet > 0 && st.reactCd <= 0) {
      dmg *= 1 + 0.3 * reactMult; st.reactCd = 1.5; st.stun = 0.8; label.push('CONDUCT');
      let n = 0;
      for (const o of g.actors) {
        if (n >= 3 || o === a || !o.alive || o.st.wet <= 0 || o.distTo(a.pos.x, a.pos.z) > 9) continue;
        g.vfx.lightningLine(center, o.center());
        damageActor(g, o, { ...h, amount: h.amount * 0.5, noReact: true, from: a.pos });
        n++;
      }
    }
    if (h.element === 'wind' && st.burn > 0 && st.reactCd <= 0) {
      st.reactCd = 2; label.push('SPREAD');
      for (const o of g.actors) if (o !== a && o.alive && o.distTo(a.pos.x, a.pos.z) < 6) { o.st.burn = st.burn; o.st.burnDps = st.burnDps; g.vfx.lightningLine(center, o.center(), 0xff8a3a); }
    }
    switch (h.element) {
      case 'fire':
        if (st.wet > 0) { st.wet = 0; dmg *= 1.15; label.push('STEAM'); g.vfx.burst(center, 0xddddff, 20, 3, 0.8, 1, 3, 1); }
        else { st.burn = 4; st.burnDps = h.amount * 0.12; }
        break;
      case 'ice':
        if (st.wet > 0 || Math.random() < 0.3 || h.heavy) st.frozen = st.wet > 0 ? 3.2 : 1.8;
        break;
      case 'lightning': if (Math.random() < 0.2) st.stun = 0.6; break;
      case 'shadow': if (Math.random() < 0.3 && !(a instanceof Boss)) st.confuse = 4; break;
      case 'light': if (a.corrupted) { st.weaken = 6; } break;
    }
  }
  if (st.weaken > 0) dmg *= 1.2;
  if (st.stun > 0 && h.element === 'lightning') dmg *= 1.05;

  if (fromPlayer && h.source !== 'dot') {
    const stats = computeStats(p);
    // weapon-specific advantages
    const behind = Math.cos(Math.atan2(h.from.x - a.pos.x, h.from.z - a.pos.z) - a.yaw) < -0.35;
    if (p.weapon === 'daggers' && h.source === 'melee' && behind) { dmg *= 1.6; label.push('BACKSTAB'); }
    if (a instanceof Boss) {
      if (a.exposed) { dmg *= 1.4 + (has(p, 'c3') ? 0.3 : 0); label.push('WEAK POINT'); big = Math.max(big, 1.25); }
      else if (behind && a.def.model === 'stag') { dmg *= 1.3 + (has(p, 'c3') ? 0.3 : 0); label.push('FLANK'); }
      if (a.armored) { dmg *= 0.45; label.push('ARMOURED'); }
    }
    if (h.finisher && has(p, 'w4') && a.hp < a.maxHp * 0.25) dmg *= 1.4;
    if (g.player.empower > 0 && h.source !== 'skill') { dmg *= 1.5; g.player.empower = 0; label.push('COUNTER'); }
    if (Math.random() * 100 < stats.crit) { dmg *= stats.critDmg; big = Math.max(big, 1.5); color = '#ffd84a'; label.push('CRIT'); }
    dmg *= 0.92 + Math.random() * 0.16;
  }
  dmg = Math.max(1, Math.round(dmg));
  // Burst damage cannot skip a boss phase: health holds at the threshold until the transition plays.
  const nextPhase = a instanceof Boss ? a.def.phases[a.phase + 1] : undefined;
  if (nextPhase) dmg = Math.min(dmg, Math.max(0, Math.ceil(a.hp - (a.maxHp * nextPhase.at - 1))));
  a.hp -= dmg;
  a.flash = 0.8;
  if (fromPlayer) a.tagged = true;

  if (h.knock && !(a instanceof Boss) && !(a instanceof Pillar)) {
    const dx = a.pos.x - h.from.x, dz = a.pos.z - h.from.z, l = Math.hypot(dx, dz) || 1;
    const k = h.knock / Math.max(0.7, a.radius * 1.4);
    a.knock.x += (dx / l) * k * 2.2; a.knock.z += (dz / l) * k * 2.2;
  }
  if (a.staggerT <= 0) {
    a.poise += stagger * (p.weapon === 'sword' && h.finisher ? 1.5 : 1);
    if (a.poise >= a.poiseMax) {
      a.poise = 0;
      a.staggerT = a instanceof Boss ? 4 : 1.2;
      if (a instanceof Boss) { a.onStagger(g); g.slowmo(0.5, 0.35); g.shake(0.7); }
      label.push('STAGGER');
    }
  }

  if (fromPlayer) {
    g.noise(a.pos.x, a.pos.z);
    g.vfx.number(new THREE.Vector3(a.pos.x, a.pos.y + a.height + 0.2, a.pos.z), label.length ? `${dmg} ${label[label.length - 1]}` : `${dmg}`, color, big);
    if (h.source !== 'dot') {
      g.player.registerHit(dmg);
      const hitColor = h.element ? ELEMENTS[h.element].color : 0xfff2c0;
      g.vfx.burst(center, hitColor, big > 1.2 ? 22 : 10, big > 1.2 ? 9 : 5, 0.35, 0.35, -8, a.radius);
      g.audio.play(big > 1.2 ? 'crit' : 'hit');
      if (h.source === 'melee') {
        g.hitstop(h.heavy || big > 1.2 ? 0.085 : 0.04);
        g.shake(h.heavy ? 0.35 : 0.12);
        g.vfx.ring(new THREE.Vector3(center.x, center.y, center.z), hitColor, 0.2, h.heavy ? 2.4 : 1.2, 0.25);
      }
    }
  }
  a.onDamaged(g, h.from);
  if (a.hp <= 0) g.killActor(a, fromPlayer || a.tagged, h.heavy || h.finisher);
  return dmg;
}

interface Proj extends Projectile { life: number; hit: Set<Actor>; mesh: THREE.Mesh; boosted?: boolean }
interface LiveZone extends Zone { t: number; acc: number; radius: number; mesh: THREE.Mesh; hitDone?: boolean }
interface LiveTele extends Telegraph { t: number; mesh: THREE.Group }

export class CombatSystem {
  group = new THREE.Group();
  private projs: Proj[] = [];
  private zones: LiveZone[] = [];
  private teles: LiveTele[] = [];
  private free: THREE.Mesh[] = [];
  private geos = {
    arrow: new THREE.ConeGeometry(0.09, 1.1, 5).rotateX(Math.PI / 2),
    bullet: new THREE.SphereGeometry(0.11, 6, 4).scale(1, 1, 3),
    orb: new THREE.IcosahedronGeometry(0.34, 1),
    bolt: new THREE.OctahedronGeometry(0.22).scale(1, 1, 2),
    wave: new THREE.TorusGeometry(1.3, 0.13, 4, 16, Math.PI).rotateX(Math.PI / 2).rotateY(Math.PI),
    disc: new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2),
    edge: new THREE.RingGeometry(0.95, 1, 48).rotateX(-Math.PI / 2),
    wall: new THREE.TorusGeometry(1, 0.012, 4, 64).rotateX(Math.PI / 2),
  };
  private g: Engine;

  constructor(g: Engine) { this.g = g; }

  private flat(color: number, opacity: number) {
    return new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide });
  }

  shoot(p: Projectile) {
    if (this.projs.length > 140) return;
    let mesh = this.free.pop();
    if (!mesh) mesh = new THREE.Mesh(this.geos.orb, new THREE.MeshBasicMaterial({ transparent: true }));
    mesh.geometry = this.geos[p.kind ?? 'orb'];
    (mesh.material as THREE.MeshBasicMaterial).color.set(p.color);
    mesh.scale.setScalar(p.kind ? 1 : (p.radius ?? 0.4) * 1.9);
    mesh.position.set(p.x, p.y, p.z);
    mesh.lookAt(p.x + p.dx, p.y + p.dy, p.z + p.dz);
    mesh.visible = true;
    this.group.add(mesh);
    this.projs.push({ ...p, life: p.life ?? 1.8, hit: new Set(), mesh });
  }

  zone(z: Zone) {
    if (this.zones.length > 40) return;
    const ringOnly = !!z.grow;
    const mesh = new THREE.Mesh(ringOnly ? this.geos.wall : this.geos.disc, this.flat(z.color, ringOnly ? 0.95 : 0.28));
    mesh.position.set(z.x, this.g.ground(z.x, z.z, this.g.player.pos.y + 3) + (ringOnly ? 0.35 : 0.12), z.z);
    mesh.scale.set(z.r, ringOnly ? z.r : 1, z.r);
    mesh.renderOrder = 2;
    this.group.add(mesh);
    this.zones.push({ ...z, t: 0, acc: z.interval, radius: z.r, mesh });
  }

  telegraph(t: Telegraph) {
    const color = 0xff2b3d;
    const y = t.y ?? this.g.ground(t.x, t.z, this.g.player.pos.y + 3);
    const group = new THREE.Group();
    group.position.set(t.x, y + 0.14, t.z);
    const mk = (geo: THREE.BufferGeometry, op: number) => { const m = new THREE.Mesh(geo, this.flat(t.color === 0x7ff6ff ? t.color : color, op)); m.renderOrder = 3; group.add(m); return m; };
    if (t.kind === 'circle') {
      mk(this.geos.disc, 0.17).scale.setScalar(t.r);
      mk(this.geos.edge, 0.9).scale.setScalar(t.r);
      mk(this.geos.disc, 0.3).name = 'fill';
    } else if (t.kind === 'cone') {
      const w = t.width ?? 1;
      const sector = () => new THREE.CircleGeometry(1, 24, -Math.PI / 2 - w / 2, w).rotateX(-Math.PI / 2);
      group.rotation.y = t.yaw ?? 0;
      mk(sector(), 0.18).scale.setScalar(t.r);
      mk(sector(), 0.3).name = 'fill';
    } else {
      const w = t.width ?? 3;
      const plane = () => new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0, 0, 0.5);
      group.rotation.y = t.yaw ?? 0;
      mk(plane(), 0.18).scale.set(w, 1, t.r);
      const f = mk(plane(), 0.3);
      f.name = 'fill';
      f.scale.set(w, 1, 0.01);
    }
    this.group.add(group);
    this.teles.push({ ...t, t: 0, mesh: group });
  }

  private inside(t: Telegraph, p: THREE.Vector3 = this.g.player.pos) {
    const dx = p.x - t.x, dz = p.z - t.z;
    const y = t.y ?? p.y;
    if (p.y - y > 3.5) return false;
    if (t.kind === 'circle') return dx * dx + dz * dz < (t.r + 0.35) ** 2;
    const yaw = t.yaw ?? 0;
    const fwd = dx * Math.sin(yaw) + dz * Math.cos(yaw);
    const side = dx * Math.cos(yaw) - dz * Math.sin(yaw);
    if (t.kind === 'line') return fwd > -1 && fwd < t.r + 0.5 && Math.abs(side) < (t.width ?? 3) / 2 + 0.35;
    const d = Math.hypot(dx, dz);
    return d < t.r && Math.abs(Math.atan2(side, fwd)) < (t.width ?? 1) / 2 + 0.08;
  }

  private dropTele(t: LiveTele) {
    t.mesh.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      (m.material as THREE.Material).dispose();
      if (!Object.values(this.geos).includes(m.geometry as never)) m.geometry.dispose();
    });
    t.mesh.removeFromParent();
  }

  cancel(owner: Actor) {
    this.teles = this.teles.filter((t) => (t.owner === owner ? (this.dropTele(t), false) : true));
    this.zones = this.zones.filter((z) => (z.owner === owner ? ((z.mesh.material as THREE.Material).dispose(), z.mesh.removeFromParent(), false) : true));
  }

  get dangerCount() { return this.teles.length + this.zones.filter((z) => !z.friendly).length; }

  clear() {
    this.teles.forEach((t) => this.dropTele(t));
    this.zones.forEach((z) => { (z.mesh.material as THREE.Material).dispose(); z.mesh.removeFromParent(); });
    this.projs.forEach((p) => { p.mesh.removeFromParent(); this.free.push(p.mesh); });
    this.teles = []; this.zones = []; this.projs = [];
  }

  update(dt: number) {
    const g = this.g;
    const pl = g.player;

    const firing: LiveTele[] = [];
    this.teles = this.teles.filter((t) => {
      t.t += dt;
      const q = Math.min(1, t.t / t.dur);
      const f = t.mesh.getObjectByName('fill')!;
      if (t.kind === 'line') f.scale.set(t.width ?? 3, 1, Math.max(0.01, q * t.r));
      else f.scale.setScalar(Math.max(0.01, q * t.r));
      if (t.t >= t.dur) { firing.push(t); return false; }
      return true;
    });
    for (const t of firing) {
      const hit = this.inside(t);
      const from = pl.freshDodgeOrigin;
      if (!hit && from && this.inside(t, from)) pl.perfectDodge(); // slipped out at the last instant
      t.onFire(hit);
      this.dropTele(t);
    }

    this.zones = this.zones.filter((z) => {
      z.t += dt;
      const delay = z.delay ?? 0;
      const m = z.mesh.material as THREE.MeshBasicMaterial;
      if (z.grow) {
        z.radius += z.grow * dt;
        z.mesh.scale.set(z.radius, z.radius, z.radius);
        m.opacity = 1 - (z.t / z.dur) * 0.6;
        const d = Math.hypot(pl.pos.x - z.x, pl.pos.z - z.z);
        const y = g.ground(pl.pos.x, pl.pos.z, pl.pos.y);
        if (!z.hitDone && Math.abs(d - z.radius) < 0.7 && pl.pos.y - y < 0.7) { z.hitDone = true; g.hurtPlayer(z.damage, new THREE.Vector3(z.x, y, z.z), { knock: 9 }); }
        if (Math.random() < 0.9) { const a = Math.random() * 6.28; g.vfx.burst(new THREE.Vector3(z.x + Math.cos(a) * z.radius, z.mesh.position.y, z.z + Math.sin(a) * z.radius), z.color, 3, 3, 0.45, 0.35); }
      } else if (z.t >= delay) {
        m.opacity = 0.34 + Math.sin(z.t * 9) * 0.08;
        z.acc += dt;
        if (z.pull) {
          for (const a of g.actors) {
            if (!a.alive || a instanceof Boss || a instanceof Pillar) continue;
            const dx = z.x - a.pos.x, dz = z.z - a.pos.z, d = Math.hypot(dx, dz);
            if (d < z.r * 1.8 && d > 0.6) { a.pos.x += (dx / d) * z.pull * dt; a.pos.z += (dz / d) * z.pull * dt; }
          }
        }
        if (Math.random() < 0.5) { const a = Math.random() * 6.28, r = Math.sqrt(Math.random()) * z.r; g.vfx.burst(new THREE.Vector3(z.x + Math.cos(a) * r, z.mesh.position.y + 0.2, z.z + Math.sin(a) * r), z.color, 2, 2, 0.45, 0.6, 4); }
        if (z.acc >= z.interval) {
          z.acc = 0;
          const c = new THREE.Vector3(z.x, z.mesh.position.y, z.z);
          if (z.friendly) {
            for (const a of [...g.actors]) if (a.alive && a.distTo(z.x, z.z) < z.r + a.radius) damageActor(g, a, { amount: z.damage, element: z.element, from: c, source: 'skill', stagger: 7 });
          } else if (Math.hypot(pl.pos.x - z.x, pl.pos.z - z.z) < z.r && Math.abs(pl.pos.y - z.mesh.position.y) < 2) { g.hurtPlayer(z.damage, c, { dot: true, unblockable: true }); if (z.element === 'ice') g.playerChill(); }
        }
      } else m.opacity = 0.12;
      if (z.t >= z.dur + delay) { m.dispose(); z.mesh.removeFromParent(); return false; }
      return true;
    });

    this.projs = this.projs.filter((p) => {
      p.life -= dt;
      const steps = Math.ceil((p.speed * dt) / 0.6);
      let dead = p.life <= 0;
      for (let s = 0; s < steps && !dead; s++) {
        const d = (p.speed * dt) / steps;
        p.x += p.dx * d; p.y += p.dy * d; p.z += p.dz * d;
        const r = p.radius ?? 0.3;
        let explode = false;
        if (p.friendly) {
          if (p.kind === 'arrow' && !p.boosted && this.zones.some((z) => z.friendly && z.element === 'wind' && z.pull && Math.hypot(p.x - z.x, p.z - z.z) < z.r)) {
            p.boosted = true; p.damage *= 1.35; p.speed *= 1.3; p.pierce = true; (p.mesh.material as THREE.MeshBasicMaterial).color.set(0x7dffb0);
          }
          for (const a of g.actors) {
            if (!a.alive || !a.targetable || p.hit.has(a)) continue;
            const lift = a instanceof Boss ? a.elevation : 0;
            if (Math.hypot(a.pos.x - p.x, a.pos.z - p.z) < a.radius + r && p.y > a.pos.y + lift - 0.8 && p.y < a.pos.y + lift + a.height + 0.8) {
              p.hit.add(a);
              if (p.aoe) explode = true;
              else damageActor(g, a, { amount: p.damage, element: p.element, heavy: p.heavy, from: new THREE.Vector3(p.x - p.dx, p.y, p.z - p.dz), source: 'ranged', stagger: p.stagger ?? 5, knock: p.heavy ? 3 : 1 });
              if (!p.pierce) dead = true;
              break;
            }
          }
          g.checkThorns(p.x, p.z, p.element);
        } else {
          const q = pl.pos;
          if (Math.hypot(q.x - p.x, q.z - p.z) < 0.5 + r && p.y > q.y - 0.3 && p.y < q.y + 2) {
            g.hurtPlayer(p.damage, new THREE.Vector3(p.x - p.dx, p.y, p.z - p.dz), { knock: 3, element: p.element });
            dead = true;
          }
        }
        if (p.y < g.ground(p.x, p.z, p.y + 0.5) - 0.1) { dead = true; if (p.aoe) explode = true; }
        if (explode || (dead && p.aoe && p.life <= 0)) {
          dead = true;
          const c = new THREE.Vector3(p.x, p.y, p.z);
          g.vfx.ring(c, p.color, 0.5, p.aoe!); g.vfx.burst(c, p.color, 40, 10, 0.55, 0.6, -6, 1); g.shake(0.3); g.audio.play('slam', 0.6);
          for (const a of [...g.actors]) if (a.alive && a.distTo(p.x, p.z) < p.aoe! + a.radius) damageActor(g, a, { amount: p.damage, element: p.element, heavy: true, from: c, source: 'ranged', stagger: p.stagger ?? 20, knock: 5 });
        }
      }
      p.mesh.position.set(p.x, p.y, p.z);
      if (p.kind === 'orb' || !p.kind) p.mesh.rotation.z += dt * 8;
      if (p.kind !== 'bullet' && Math.random() < 0.6) g.vfx.burst(p.mesh.position, p.color, 1, 0.5, p.kind === 'wave' ? 0.7 : 0.28, 0.3, 0, p.kind === 'wave' ? 2 : 0.1);
      if (dead) { p.mesh.removeFromParent(); this.free.push(p.mesh); return false; }
      return true;
    });
  }

  dispose() {
    this.clear();
    Object.values(this.geos).forEach((g) => g.dispose());
    this.free.forEach((m) => (m.material as THREE.Material).dispose());
    this.group.removeFromParent();
  }
}
