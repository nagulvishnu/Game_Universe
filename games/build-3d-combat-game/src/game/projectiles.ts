import * as THREE from 'three';
import type { Game, Hit } from './engine';
import type { Enemy } from './enemy';

export type ProjKind = 'bullet' | 'orb' | 'wave' | 'lance' | 'fire' | 'dark' | 'rock' | 'meteor';

export interface Proj {
  kind: ProjKind;
  mesh: THREE.Object3D;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  radius: number;
  life: number;
  color: THREE.Color;
  friendly: boolean;
  hit?: Hit;
  dmg: number;
  pierce: boolean;
  seen: Set<number>;
  target: Enemy | null;
  homing: number;
  /** explosion radius on impact (0 = none) */
  blast: number;
  gravity: number;
}

function arcGeo() {
  const shape = new THREE.Shape();
  shape.absarc(0, 0, 1, Math.PI * 0.12, Math.PI * 0.88, false);
  shape.absarc(0, -0.45, 1.12, Math.PI * 0.78, Math.PI * 0.22, true);
  return new THREE.ShapeGeometry(shape, 16).rotateX(Math.PI / 2).translate(0, 0, -0.6);
}

export class Projectiles {
  list: Proj[] = [];
  private pool = new Map<ProjKind, THREE.Object3D[]>();
  private geos: Record<string, THREE.BufferGeometry> = {
    ball: new THREE.IcosahedronGeometry(1, 2),
    rock: new THREE.DodecahedronGeometry(1, 0),
    arc: arcGeo(),
    lance: new THREE.ConeGeometry(0.22, 2.6, 6).rotateX(Math.PI / 2),
  };
  private mats = new Map<string, THREE.Material>();

  constructor(private g: Game) {}

  private mat(color: number, boost: number, opacity = 1) {
    const key = `${color}_${boost}_${opacity}`;
    let m = this.mats.get(key);
    if (!m) {
      m = new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(boost), transparent: true, opacity, blending: opacity < 1 ? THREE.AdditiveBlending : THREE.NormalBlending, depthWrite: opacity >= 1, side: THREE.DoubleSide });
      this.mats.set(key, m);
    }
    return m;
  }

  private acquire(kind: ProjKind, color: number): THREE.Object3D {
    let o = this.pool.get(kind)?.pop();
    if (!o) {
      o = new THREE.Group();
      if (kind === 'rock' || kind === 'meteor') {
        o.add(new THREE.Mesh(this.geos.rock, new THREE.MeshLambertMaterial({ color: 0x4a3848, emissive: 0x331108 })), new THREE.Mesh(this.geos.ball));
        o.children[1].scale.setScalar(1.35);
      } else if (kind === 'wave') {
        o.add(new THREE.Mesh(this.geos.arc), new THREE.Mesh(this.geos.arc));
        o.children[1].position.z = -0.35;
        o.children[1].scale.setScalar(0.85);
      } else if (kind === 'lance') o.add(new THREE.Mesh(this.geos.lance), new THREE.Mesh(this.geos.lance));
      else o.add(new THREE.Mesh(this.geos.ball), new THREE.Mesh(this.geos.ball));
      this.g.scene.add(o);
    }
    const [a, b] = o.children as THREE.Mesh[];
    a.scale.set(1, 1, 1);
    if (kind === 'rock' || kind === 'meteor') b.material = this.mat(color, 1.6, 0.35);
    else {
      a.material = this.mat(color, 2.6);
      b.material = this.mat(color, 1.6, 0.4);
      if (kind === 'bullet') {
        a.scale.set(0.5, 0.5, 4);
        b.scale.set(1.2, 1.2, 4.5);
      } else if (kind === 'orb' || kind === 'fire' || kind === 'dark') {
        a.material = this.mat(kind === 'dark' ? 0x20002a : 0xffffff, kind === 'dark' ? 1 : 1.6);
        a.scale.setScalar(0.6);
        b.scale.setScalar(1.25);
        b.material = this.mat(color, 2.2, 0.65);
      } else if (kind === 'lance') b.scale.set(2, 2, 1.25);
    }
    o.visible = true;
    return o;
  }

  spawn(kind: ProjKind, from: THREE.Vector3, vel: THREE.Vector3, color: number, opts: Partial<Omit<Proj, 'kind' | 'mesh' | 'pos' | 'vel' | 'color' | 'seen'>> = {}) {
    if (this.list.length > 90) this.release(0);
    const mesh = this.acquire(kind, color);
    const p: Proj = {
      kind, mesh, pos: from.clone(), vel: vel.clone(), color: new THREE.Color(color), radius: 0.3, life: 2, friendly: true,
      dmg: 0, pierce: false, seen: new Set(), target: null, homing: 0, blast: 0, gravity: 0, ...opts,
    };
    mesh.scale.setScalar(p.radius);
    mesh.position.copy(p.pos);
    this.list.push(p);
    return p;
  }

  private release(i: number) {
    const p = this.list[i];
    p.mesh.visible = false;
    let arr = this.pool.get(p.kind);
    if (!arr) this.pool.set(p.kind, (arr = []));
    arr.push(p.mesh);
    this.list.splice(i, 1);
  }

  private impact(p: Proj) {
    const g = this.g;
    const c = p.color.getHex();
    if (p.blast > 0) {
      const at = p.pos.clone();
      g.fx.dome(at, p.blast, c, 0.4, true);
      g.fx.ring(at, p.blast * 1.15, c, 0.4);
      g.fx.burst(at, c, 34, p.blast * 4, { size: 0.22, life: 0.5, gravity: 6, up: 2 });
      g.fx.light(at, c, 3, 0.3);
      if (p.friendly && p.hit) {
        g.areaDamage(at, p.blast, p.hit);
        g.audio.play('explosion');
        g.shake(0.18 + p.blast * 0.04);
      } else if (!p.friendly) {
        const pp = g.player.pos;
        if (Math.hypot(pp.x - at.x, pp.z - at.z) < p.blast && pp.y < 3) g.player.hurt(p.dmg * g.enemyDmgMul, at, true);
        g.fx.dust(at, 14, p.blast);
        g.world.spawnDebris(at, 5, 0x5a4868, 5, 0.3);
        g.audio.play('explosion');
      }
      if (p.kind === 'meteor' || p.kind === 'rock') g.fx.crack(at, p.blast * 2.2);
    } else g.fx.sparks(p.pos, c, 8, 0.5);
  }

  update(dt: number) {
    const g = this.g;
    if (dt <= 0) return;
    const prev = new THREE.Vector3();
    for (let i = this.list.length - 1; i >= 0; i--) {
      const p = this.list[i];
      p.life -= dt;
      if (p.homing > 0) {
        const tgt = p.friendly ? (p.target && !p.target.dead ? p.target.chest() : null) : g.player.chest();
        if (tgt) {
          const sp = p.vel.length();
          const want = tgt.sub(p.pos).normalize().multiplyScalar(sp);
          p.vel.lerp(want, Math.min(1, p.homing * dt)).setLength(sp);
          if (!p.friendly && p.pos.distanceTo(g.player.chest()) < 2.2) p.homing = 0;
        }
      }
      p.vel.y -= p.gravity * dt;
      prev.copy(p.pos);
      p.pos.addScaledVector(p.vel, dt);
      p.mesh.position.copy(p.pos);
      if (p.kind === 'rock' || p.kind === 'meteor') {
        p.mesh.rotation.x += dt * 5;
        p.mesh.rotation.z += dt * 3;
      } else p.mesh.lookAt(p.pos.x + p.vel.x, p.pos.y + p.vel.y, p.pos.z + p.vel.z);

      // particle trail
      if (p.kind !== 'bullet') {
        const n = p.kind === 'meteor' ? 4 : 1;
        for (let k = 0; k < n; k++) {
          g.fx.emit({
            x: p.pos.x + (Math.random() - 0.5) * p.radius, y: p.pos.y + (Math.random() - 0.5) * p.radius, z: p.pos.z + (Math.random() - 0.5) * p.radius,
            vx: (Math.random() - 0.5) * 2, vy: Math.random() * 1.5, vz: (Math.random() - 0.5) * 2,
            color: p.color, size: p.radius * (p.kind === 'wave' ? 0.3 : 0.9), life: p.kind === 'meteor' ? 0.55 : 0.28, alpha: 0.8,
          });
        }
      }

      let dead = p.life <= 0;
      if (p.gravity > 0 || p.kind === 'meteor') {
        if (p.pos.y <= 0.2) {
          p.pos.y = 0.2;
          this.impact(p);
          this.release(i);
          continue;
        }
      } else if (p.friendly) {
        const segX = p.pos.x - prev.x, segZ = p.pos.z - prev.z;
        const segL = segX * segX + segZ * segZ || 1;
        for (const e of g.enemies) {
          if (e.dead || p.seen.has(e.id) || e.spawnT > 0) continue;
          const u = Math.max(0, Math.min(1, ((e.pos.x - prev.x) * segX + (e.pos.z - prev.z) * segZ) / segL));
          const d = Math.hypot(e.pos.x - prev.x - segX * u, e.pos.z - prev.z - segZ * u);
          const y = prev.y + (p.pos.y - prev.y) * u;
          if (d < e.def.radius + p.radius && y > e.pos.y - p.radius && y < e.pos.y + e.def.height + p.radius) {
            p.seen.add(e.id);
            if (p.blast > 0) {
              this.impact(p);
              dead = true;
              break;
            }
            g.damageEnemy(e, { ...p.hit!, from: prev.clone() });
            if (!p.pierce) {
              dead = true;
              break;
            }
          }
        }
        if (!dead) {
          for (const b of g.world.breakables) {
            if (b.alive && Math.hypot(b.x - p.pos.x, b.z - p.pos.z) < b.r + p.radius && p.pos.y < b.h + 0.6) {
              g.breakProp(b);
              if (!p.pierce) dead = true;
            }
          }
        }
        if (!dead && !p.pierce && g.world.blocked(prev, p.pos)) {
          this.impact(p);
          dead = true;
        }
        if (dead && p.blast > 0 && p.life <= 0) this.impact(p);
      } else {
        const pl = g.player;
        const c = pl.chest();
        if (p.pos.distanceTo(c) < p.radius + 0.55) {
          if (pl.iframes <= 0) {
            pl.hurt(p.dmg * g.enemyDmgMul, prev, false);
            this.impact(p);
            dead = true;
          } else pl.hurt(0, prev);
        } else if (p.pos.y < 0.15 || g.world.blocked(prev, p.pos)) {
          this.impact(p);
          dead = true;
        }
      }
      if (dead) this.release(i);
    }
  }

  clear() {
    for (let i = this.list.length - 1; i >= 0; i--) this.release(i);
  }

  dispose() {
    this.clear();
    Object.values(this.geos).forEach((g) => g.dispose());
    this.mats.forEach((m) => m.dispose());
  }
}
