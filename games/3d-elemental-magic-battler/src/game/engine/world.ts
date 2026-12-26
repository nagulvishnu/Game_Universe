/* Simulation core: fighters, projectiles, zones and scheduled effects. */
import { audio } from '../audio';
import { el } from '../fusion';
import { applyStatus, damage } from './combat';
import { newId, type Fighter, type Projectile, type Zone } from './entities';
import type { FX } from './fx';

export const ARENA_RADIUS = 17;

export interface WorldHooks {
  onDamage?: (src: Fighter, t: Fighter, amount: number, styles: string[]) => void;
  onKill?: (t: Fighter, src: Fighter | null) => void;
  onReaction?: (src: Fighter | null, t: Fighter, kind: string) => void;
}

export class World {
  time = 0;
  hitstop = 0;
  slowmo = 0;
  fighters: Fighter[] = [];
  projectiles: Projectile[] = [];
  zones: Zone[] = [];
  private tasks: { at: number; fn: () => void }[] = [];
  /** projectiles of the other team crawl while a time stop is active */
  timeStop: { team: number; until: number } | null = null;

  constructor(public fx: FX, public hooks: WorldHooks = {}) {}

  after(delay: number, fn: () => void) { this.tasks.push({ at: this.time + delay, fn }); }

  setAnim(f: Fighter, anim: Fighter['anim'], dur: number) {
    if (f.dead && anim !== 'defeat') return;
    f.anim = anim; f.animT = 0; f.animDur = dur;
  }

  foes(team: number) { return this.fighters.filter((f) => f.team !== team && !f.dead); }

  nearestFoe(f: { x: number; z: number; team: number }): Fighter | null {
    let best: Fighter | null = null, bd = Infinity;
    for (const o of this.fighters) {
      if (o.team === f.team || o.dead) continue;
      const d = (o.x - f.x) ** 2 + (o.z - f.z) ** 2;
      if (d < bd) { bd = d; best = o; }
    }
    return best;
  }

  kill(t: Fighter, src: Fighter | null) {
    if (t.dead) return;
    t.hp = 0; t.dead = true; t.deadT = 0; t.charge = null; t.statuses = {}; t.shield = 0;
    this.setAnim(t, 'defeat', 1);
    this.fx.explosion(t.x, t.z, t.elements[0], t.kind === 'boss' ? 6 : 2.2);
    if (t.kind === 'boss' || t.kind === 'player') { this.fx.shake(0.8); this.slowmo = 0.9; }
    audio.explosion(t.kind === 'boss' ? 2 : 0.8);
    this.hooks.onKill?.(t, src);
  }

  clearHazards() {
    this.projectiles = [];
    this.zones = [];
    this.tasks = [];
    this.timeStop = null;
    this.slowmo = 0;
    this.hitstop = 0;
  }

  update(dt: number) {
    this.time += dt;
    const due = this.tasks.filter((t) => t.at <= this.time);
    if (due.length) {
      this.tasks = this.tasks.filter((t) => t.at > this.time);
      due.forEach((t) => t.fn());
    }
    if (this.timeStop && this.timeStop.until < this.time) this.timeStop = null;
    for (const f of this.fighters) this.updateFighter(f, dt);
    this.separate();
    for (const z of this.zones) this.updateZone(z, dt);
    for (const p of this.projectiles) this.updateProjectile(p, dt);
    this.collideProjectiles();
    this.projectiles = this.projectiles.filter((p) => !p.dead);
    this.zones = this.zones.filter((z) => !z.dead);
  }

  private updateFighter(f: Fighter, dt: number) {
    f.animT += dt;
    f.flashT = Math.max(0, f.flashT - dt);
    if (f.dead) { f.deadT += dt; f.y = Math.max(0, f.y - dt * 8); return; }
    const slowT = f.statuses.timeslow ? 0.55 : 1;
    f.invuln = Math.max(0, f.invuln - dt);
    f.castLock = Math.max(0, f.castLock - dt * slowT);
    const cdRate = slowT;
    for (const k in f.cds) { const key = k as keyof Fighter['cds']; f.cds[key] = Math.max(0, f.cds[key] - dt * cdRate); }
    f.mana = Math.min(f.stats.mana, f.mana + dt * 9);
    f.ult = Math.min(100, f.ult + dt * 1.4);
    if (f.shieldT > 0) { f.shieldT -= dt; if (f.shieldT <= 0) f.shield = 0; }
    for (const k in f.statuses) {
      const id = k as keyof Fighter['statuses'];
      const s = f.statuses[id]!;
      s.t -= dt;
      if (s.dps) {
        damage(this, s.src, f, s.dps * s.stacks * dt, { dot: true, element: id === 'burn' ? 'fire' : 'poison' });
        if (f.dead) return;
      }
      if (s.t <= 0) delete f.statuses[id];
    }
    const locked = !!(f.statuses.freeze || f.statuses.paralyze);
    if (f.anim !== 'idle' && f.anim !== 'charge' && f.anim !== 'victory' && f.animT >= f.animDur) this.setAnim(f, 'idle', 1);

    let speed = f.stats.speed * slowT;
    if (f.statuses.slow) speed *= 0.6;
    if (f.statuses.root || locked) speed = 0;
    if (f.charge) speed *= 0.55;
    if (f.anim === 'ultimate') speed *= 0.2;
    else if (f.castLock > 0) speed *= 0.6;
    let vx = f.moveX * speed, vz = f.moveZ * speed;
    if (f.dashT > 0) { f.dashT -= dt; vx = f.dashX; vz = f.dashZ; }
    f.moving = Math.hypot(vx, vz);
    f.x += (vx + f.kx) * dt;
    f.z += (vz + f.kz) * dt;
    const damp = Math.exp(-dt * 7);
    f.kx *= damp; f.kz *= damp;
    if (f.y > 0 || f.vy > 0) {
      f.vy -= 30 * dt;
      f.y += f.vy * dt;
      if (f.y <= 0) { f.y = 0; f.vy = 0; this.fx.ring(f.x, f.z, '#d8d0c0', 1.6, 0.35); }
    }
    if (!locked && f.moving > 0.5 && f.castLock <= 0 && !f.charge && f.kind !== 'dummy') {
      f.facing = turn(f.facing, Math.atan2(vx, vz), dt * 14);
    }
    const d = Math.hypot(f.x, f.z), max = ARENA_RADIUS - f.radius;
    if (d > max) { f.x *= max / d; f.z *= max / d; }
  }

  private separate() {
    const fs = this.fighters;
    for (let i = 0; i < fs.length; i++) {
      for (let j = i + 1; j < fs.length; j++) {
        const a = fs[i], b = fs[j];
        if (a.dead || b.dead) continue;
        const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz) || 0.01, min = a.radius + b.radius;
        if (d < min) {
          const push = (min - d) / 2, nx = dx / d, nz = dz / d;
          const wa = a.kind === 'boss' || a.kind === 'dummy' ? 0 : 1, wb = b.kind === 'boss' || b.kind === 'dummy' ? 0 : 1;
          a.x -= nx * push * wa; a.z -= nz * push * wa;
          b.x += nx * push * wb; b.z += nz * push * wb;
        }
      }
    }
  }

  private inTimeField(x: number, z: number, team: number) {
    return this.zones.some((o) => o.team !== team && o.status === 'timeslow' && o.kind === 'field' && Math.hypot(o.x - x, o.z - z) < o.radius);
  }

  private updateProjectile(p: Projectile, dt: number) {
    if (p.dead) return;
    let k = 1;
    if (this.timeStop && this.timeStop.team !== p.team) k = 0.12;
    else if (this.inTimeField(p.x, p.z, p.team)) k = 0.35;
    const step = dt * k;
    p.life -= step;
    if (p.homing > 0) {
      const t = this.nearestFoe(p);
      if (t) {
        const cur = Math.atan2(p.dx, p.dz);
        const a = turn(cur, Math.atan2(t.x - p.x, t.z - p.z), p.homing * step);
        p.dx = Math.sin(a); p.dz = Math.cos(a);
      }
    }
    /* gravity wells bend enemy shots */
    for (const z of this.zones) {
      if (!z.pull || (z.team === p.team && z.kind !== 'singularity')) continue;
      const dx = z.x - p.x, dz = z.z - p.z, d = Math.hypot(dx, dz);
      if (d < z.radius && d > 0.3) {
        p.dx += (dx / d) * z.pull * step * 0.22;
        p.dz += (dz / d) * z.pull * step * 0.22;
        const l = Math.hypot(p.dx, p.dz) || 1; p.dx /= l; p.dz /= l;
      }
    }
    p.x += p.dx * p.speed * step;
    p.z += p.dz * p.speed * step;

    for (const t of this.fighters) {
      if (t.team === p.team || t.dead || p.hit.has(t.id)) continue;
      const rx = t.x - p.x, rz = t.z - p.z;
      if (p.pull) {
        const d = Math.hypot(rx, rz);
        if (d < 5 && d > 0.5 && t.kind !== 'boss' && t.kind !== 'dummy') { t.x -= (rx / d) * p.pull * step; t.z -= (rz / d) * p.pull * step; }
      }
      const touching = p.wave
        ? Math.abs(rx * p.dx + rz * p.dz) < 0.9 + t.radius && Math.abs(rx * p.dz - rz * p.dx) < p.radius + t.radius
        : Math.hypot(rx, rz) < p.radius + t.radius;
      if (!touching || t.invuln > 0) continue;
      p.hit.add(t.id);
      this.impactProjectile(p, t);
      if (!p.pierce && !p.wave) { p.dead = true; return; }
    }
    if (p.life <= 0 || Math.hypot(p.x, p.z) > ARENA_RADIUS + 0.5) {
      p.dead = true;
      if (!p.wave) this.detonate(p, null);
    }
  }

  private impactProjectile(p: Projectile, t: Fighter) {
    damage(this, p.owner, t, p.dmg, { element: p.element, kb: p.kb, dx: p.dx, dz: p.dz, status: p.status, statusTime: p.statusTime, fusion: p.slot === 'fusion' });
    audio.impact(el(p.element).styles[0], p.size);
    if (p.chain > 0) this.chain(p.owner, t, p.dmg * 0.55, p.element, p.chain);
    if (p.wave) this.fx.burst(t.x, 1.2, t.z, p.element, 1);
    else this.detonate(p, t);
  }

  private detonate(p: Projectile, direct: Fighter | null) {
    const def = el(p.element);
    if (p.explode > 0) {
      this.fx.explosion(p.x, p.z, p.element, p.explode);
      audio.explosion(Math.min(1.5, p.explode / 2.5));
      if (p.explode > 2.4) this.fx.shake(0.35);
      for (const o of this.fighters) {
        if (o === direct || o.team === p.team || o.dead) continue;
        const dx = o.x - p.x, dz = o.z - p.z, d = Math.hypot(dx, dz) || 1;
        if (d < p.explode + o.radius) damage(this, p.owner, o, p.dmg * 0.6, { element: p.element, kb: p.kb + 4, dx: dx / d, dz: dz / d, status: p.status, fusion: p.slot === 'fusion' });
      }
    } else {
      this.fx.burst(p.x, p.y, p.z, p.element, p.size);
      if (!direct) audio.impact(def.styles[0], p.size * 0.5);
    }
    if (p.leave > 0) {
      this.zones.push({
        id: newId(), kind: 'field', element: p.element, team: p.team, owner: p.owner, x: p.x, z: p.z,
        radius: Math.max(2, p.explode * 0.9), t: 0, dur: p.leave, tick: 0.3, dmg: p.dmg * 0.14, pull: 0, chain: 0, leave: 0,
        status: p.status ?? def.status, slot: p.slot, dead: false,
      });
    }
  }

  chain(src: Fighter, from: Fighter, dmg: number, element: string, jumps: number) {
    const seen = new Set([from.id]);
    let cur = from;
    const color = el(element).color;
    for (let i = 0; i < jumps; i++) {
      const next = this.foes(src.team)
        .filter((f) => !seen.has(f.id) && Math.hypot(f.x - cur.x, f.z - cur.z) < 8)
        .sort((a, b) => Math.hypot(a.x - cur.x, a.z - cur.z) - Math.hypot(b.x - cur.x, b.z - cur.z))[0];
      if (!next) {
        for (let k = 0; k < 3; k++) this.fx.lightning(cur.x, 1.2, cur.z, cur.x + (Math.random() - 0.5) * 4, 0.1, cur.z + (Math.random() - 0.5) * 4, color);
        break;
      }
      this.fx.lightning(cur.x, 1.2, cur.z, next.x, 1.2, next.z, color);
      damage(this, src, next, dmg, { element });
      seen.add(next.id);
      cur = next;
    }
  }

  private collideProjectiles() {
    const ps = this.projectiles;
    for (let i = 0; i < ps.length; i++) {
      const a = ps[i];
      if (a.dead) continue;
      for (let j = i + 1; j < ps.length; j++) {
        const b = ps[j];
        if (b.dead || a.team === b.team) continue;
        const dx = a.x - b.x, dz = a.z - b.z;
        const rr = a.radius * (a.wave ? 0.7 : 1) + b.radius * (b.wave ? 0.7 : 1);
        if (dx * dx + dz * dz > rr * rr) continue;
        const pa = a.dmg * (a.heavy ? 2.2 : 1) * (a.wave ? 1.5 : 1);
        const pb = b.dmg * (b.heavy ? 2.2 : 1) * (b.wave ? 1.5 : 1);
        const mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2;
        this.fx.burst(mx, 1.2, mz, pa >= pb ? b.element : a.element, 1.3);
        this.fx.ring(mx, mz, '#ffffff', 1.8, 0.3);
        audio.impact(el(b.element).styles[0], 1);
        if (pa > pb * 1.5) b.dead = true;
        else if (pb > pa * 1.5) { a.dead = true; break; }
        else { a.dead = true; b.dead = true; break; }
      }
    }
  }

  private updateZone(z: Zone, dt: number) {
    if (z.dead) return;
    z.t += dt;
    z.tick -= dt;
    if (z.kind === 'bladestorm') {
      z.x = z.owner.x; z.z = z.owner.z;
      if (z.owner.dead) z.dead = true;
      for (const p of this.projectiles) {
        if (p.team !== z.team && !p.heavy && !p.wave && Math.hypot(p.x - z.x, p.z - z.z) < z.radius * 0.6) { p.dead = true; this.fx.burst(p.x, p.y, p.z, p.element, 0.7); }
      }
    }
    if (z.kind === 'tornado') {
      const t = this.nearestFoe(z);
      if (t) {
        const dx = t.x - z.x, dz = t.z - z.z, d = Math.hypot(dx, dz);
        if (d > 0.3) { z.x += (dx / d) * 3.6 * dt; z.z += (dz / d) * 3.6 * dt; }
      }
    }
    if (z.pull) {
      for (const f of this.foes(z.team)) {
        if (f.kind === 'boss' || f.kind === 'dummy') continue;
        const dx = z.x - f.x, dz = z.z - f.z, d = Math.hypot(dx, dz);
        if (d < z.radius * 1.15 && d > 0.4) {
          const s = z.pull * dt * (f.dashT > 0 ? 0.2 : 0.55);
          f.x += (dx / d) * s; f.z += (dz / d) * s;
        }
      }
    }
    if (z.kind === 'trap') {
      if (z.t > 0.6 && this.foes(z.team).some((f) => Math.hypot(f.x - z.x, f.z - z.z) < z.radius * 0.7 + f.radius)) {
        z.dead = true;
        this.fx.pillar(z.x, z.z, z.element, z.radius);
        this.fx.explosion(z.x, z.z, z.element, z.radius);
        audio.impact(el(z.element).styles[0], 1.8);
        this.areaHit(z.owner, z.x, z.z, z.radius, z.dmg, { element: z.element, status: z.status, statusTime: z.statusTime, slot: z.slot });
        if (z.leave) this.zones.push({ ...z, id: newId(), kind: 'field', t: 0, dur: z.leave, dmg: z.dmg * 0.15, tick: 0.4, status: el(z.element).status, leave: 0, dead: false });
      }
    } else if (z.tick <= 0 && z.kind !== 'singularity') {
      z.tick = z.kind === 'bladestorm' ? 0.35 : 0.5;
      for (const f of this.foes(z.team)) {
        if (Math.hypot(f.x - z.x, f.z - z.z) < z.radius + f.radius * 0.5) {
          damage(this, z.owner, f, z.dmg, { element: z.element, status: z.status, statusTime: z.status === 'freeze' || z.status === 'root' || z.status === 'paralyze' ? 0.45 : z.status === 'timeslow' ? 0.8 : undefined, fusion: z.slot === 'fusion' });
          if (z.chain && Math.random() < 0.4) this.fx.lightning(z.x, 4, z.z, f.x, 1, f.z, el(z.element).color);
        }
      }
    }
    if (z.t >= z.dur && !z.dead) {
      z.dead = true;
      if (z.kind === 'singularity') {
        this.fx.explosion(z.x, z.z, z.element, z.radius);
        this.fx.flash(el(z.element).color, 0.55);
        this.fx.shake(1);
        audio.explosion(2);
        this.areaHit(z.owner, z.x, z.z, z.radius * 0.75, z.dmg, { element: z.element, status: z.status, statusTime: z.statusTime, kb: 14, slot: z.slot });
      }
    }
  }

  areaHit(src: Fighter, x: number, z: number, radius: number, dmg: number, o: { element: string; status?: Zone['status']; statusTime?: number; kb?: number; slot?: string; chain?: number }) {
    let hit = 0;
    for (const f of this.foes(src.team)) {
      const dx = f.x - x, dz = f.z - z, d = Math.hypot(dx, dz) || 0.01;
      if (d > radius + f.radius) continue;
      if (damage(this, src, f, dmg, { element: o.element, status: o.status, statusTime: o.statusTime, kb: o.kb, dx: dx / d, dz: dz / d, fusion: o.slot === 'fusion' })) {
        hit++;
        if (o.chain) this.chain(src, f, dmg * 0.4, o.element, o.chain);
        if (o.status) applyStatus(this, f, o.status, src, dmg, o.statusTime);
      }
    }
    /* wind spreads fire and poison clouds */
    if (el(o.element).styles.includes('wind')) {
      for (const zn of this.zones) {
        const s = el(zn.element).styles;
        if (zn.kind === 'field' && (s.includes('fire') || s.includes('poison')) && Math.hypot(zn.x - x, zn.z - z) < radius + zn.radius) zn.radius = Math.min(7, zn.radius * 1.35);
      }
    }
    return hit;
  }
}

export function turn(cur: number, target: number, max: number) {
  let d = target - cur;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return cur + Math.max(-max, Math.min(max, d));
}
