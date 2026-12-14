// Pooled projectile system shared by heroes and enemies
import * as THREE from 'three';
import type { Engine } from './engine';
import type { Enemy } from '../ai/enemies';
import type { Box, Car, Prop } from '../world/city';
import type { Target } from './combat';

export interface HitInfo {
  kind: 'enemy' | 'building' | 'ground' | 'prop' | 'car' | 'player' | 'target';
  point: THREE.Vector3; normal: THREE.Vector3; enemy?: Enemy; box?: Box; car?: Car; prop?: Prop; target?: Target;
}
export type ProjKind = 'bolt' | 'orb' | 'missile' | 'arrow' | 'bullet' | 'laser';
export interface Proj {
  kind: ProjKind; mesh: THREE.Object3D; pos: THREE.Vector3; vel: THREE.Vector3; life: number; r: number; team: 'player' | 'enemy';
  grav: number; homing: Enemy | null; turn: number; color: number; trail: boolean; trailSize: number; age: number; data: any;
  onHit: (p: Proj, h: HitInfo) => boolean | void; onUpdate?: (p: Proj, dt: number) => void; onExpire?: (p: Proj) => void; skipPlayer?: boolean;
}
export interface ProjOpts {
  kind: ProjKind; pos: THREE.Vector3; vel: THREE.Vector3; team: 'player' | 'enemy'; color: number; size?: number; life?: number; r?: number; grav?: number;
  homing?: Enemy | null; turn?: number; trail?: boolean; trailSize?: number; data?: any; skipPlayer?: boolean;
  onHit: Proj['onHit']; onUpdate?: Proj['onUpdate']; onExpire?: Proj['onExpire'];
}

const UP = new THREE.Vector3(0, 1, 0);
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3();

export function segDist(a: THREE.Vector3, b: THREE.Vector3, p: THREE.Vector3, out?: THREE.Vector3): number {
  _a.copy(b).sub(a); const l2 = _a.lengthSq();
  const t = l2 < 1e-8 ? 0 : Math.max(0, Math.min(1, _b.copy(p).sub(a).dot(_a) / l2));
  const c = out ?? _c; c.copy(a).addScaledVector(_a, t);
  return c.distanceTo(p);
}

export class Projectiles {
  list: Proj[] = [];
  free: Record<string, THREE.Object3D[]> = {};
  group = new THREE.Group();
  geo: Record<string, THREE.BufferGeometry>;
  max = 90;
  constructor(public e: Engine) {
    e.scene.add(this.group);
    this.geo = {
      bolt: new THREE.CylinderGeometry(0.07, 0.07, 1.1, 6).rotateX(Math.PI / 2),
      orb: new THREE.SphereGeometry(0.5, 10, 8),
      bullet: new THREE.CylinderGeometry(0.035, 0.035, 0.9, 5).rotateX(Math.PI / 2),
      laser: new THREE.CylinderGeometry(0.06, 0.06, 1.6, 6).rotateX(Math.PI / 2),
      arrowShaft: new THREE.CylinderGeometry(0.02, 0.02, 1.0, 5).rotateX(Math.PI / 2),
      arrowHead: new THREE.ConeGeometry(0.06, 0.2, 6).rotateX(Math.PI / 2).translate(0, 0, 0.55),
      missileBody: new THREE.CylinderGeometry(0.12, 0.12, 0.8, 8).rotateX(Math.PI / 2),
      missileNose: new THREE.ConeGeometry(0.12, 0.3, 8).rotateX(Math.PI / 2).translate(0, 0, 0.55),
    };
  }
  private make(kind: ProjKind, color: number): THREE.Object3D {
    const pool = this.free[kind]; let m = pool?.pop();
    if (!m) {
      const g = new THREE.Group();
      const add = (geo: THREE.BufferGeometry, c: number, additive = true) => {
        const mat = new THREE.MeshBasicMaterial({ color: c, transparent: additive, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending, depthWrite: !additive, fog: false });
        const mesh = new THREE.Mesh(geo, mat); g.add(mesh); return mesh;
      };
      if (kind === 'bolt') { add(this.geo.bolt, color).scale.setScalar(2); add(this.geo.bolt, 0xffffff).scale.set(0.8, 0.8, 1); }
      else if (kind === 'orb') { add(this.geo.orb, color); add(this.geo.orb, 0xffffff).scale.setScalar(0.5); }
      else if (kind === 'bullet') { add(this.geo.bullet, color); }
      else if (kind === 'laser') { add(this.geo.laser, color).scale.set(2, 2, 1); add(this.geo.laser, 0xffffff).scale.set(0.7, 0.7, 1); }
      else if (kind === 'arrow') { add(this.geo.arrowShaft, 0xe8dcc0, false); add(this.geo.arrowHead, 0xcfd6e0, false); add(this.geo.arrowShaft, color).scale.set(2.2, 2.2, 0.9); }
      else { add(this.geo.missileBody, 0xd8dce4, false); add(this.geo.missileNose, 0xd02020, false); add(this.geo.orb, color).scale.setScalar(0.28); (g.children[2] as THREE.Mesh).position.z = -0.5; }
      m = g; (m as any).kindKey = kind;
    }
    // recolor glowing parts
    m.traverse((o) => { const me = o as THREE.Mesh; if (me.isMesh) { const mt = me.material as THREE.MeshBasicMaterial; if (mt.blending === THREE.AdditiveBlending && mt.color.getHex() !== 0xffffff) mt.color.setHex(color); } });
    m.visible = true; this.group.add(m); return m;
  }
  spawn(o: ProjOpts): Proj {
    if (this.list.length >= this.max) this.remove(this.list[0]);
    const mesh = this.make(o.kind, o.color);
    const size = o.size ?? 1; mesh.scale.setScalar(size);
    const p: Proj = {
      kind: o.kind, mesh, pos: o.pos.clone(), vel: o.vel.clone(), life: o.life ?? 4, r: o.r ?? 0.4, team: o.team, grav: o.grav ?? 0, homing: o.homing ?? null, turn: o.turn ?? 4,
      color: o.color, trail: o.trail ?? true, trailSize: o.trailSize ?? 0.4, age: 0, data: o.data ?? {}, onHit: o.onHit, onUpdate: o.onUpdate, onExpire: o.onExpire, skipPlayer: o.skipPlayer,
    };
    mesh.position.copy(p.pos); this.orient(p);
    this.list.push(p); return p;
  }
  private orient(p: Proj) { if (p.vel.lengthSq() > 0.01) { _d.copy(p.pos).add(p.vel); p.mesh.lookAt(_d); } }
  remove(p: Proj) {
    const i = this.list.indexOf(p); if (i >= 0) this.list.splice(i, 1);
    p.mesh.visible = false; this.group.remove(p.mesh);
    const k = (p.mesh as any).kindKey as string; (this.free[k] ||= []).push(p.mesh);
  }
  clearTeam(team: 'player' | 'enemy') { for (const p of [...this.list]) if (p.team === team) this.remove(p); }
  update(dt: number) {
    const e = this.e;
    for (const p of [...this.list]) {
      p.age += dt;
      p.onUpdate?.(p, dt);
      if (!this.list.includes(p)) continue;
      if (p.homing && !p.homing.dead) {
        _a.copy(p.homing.center()).sub(p.pos); const sp = p.vel.length();
        _a.normalize().multiplyScalar(sp);
        p.vel.lerp(_a, Math.min(1, p.turn * dt)); p.vel.setLength(sp);
      }
      const prev = _c.copy(p.pos).clone();
      p.vel.y -= p.grav * dt;
      p.pos.addScaledVector(p.vel, dt);
      p.mesh.position.copy(p.pos); this.orient(p);
      if (p.trail && Math.random() < 0.9) e.fx.trail(p.pos, p.color, p.trailSize, 0.28, 0.04);
      p.life -= dt;
      let hit: HitInfo | null = null; let hd = Infinity;
      const seg = prev.distanceTo(p.pos);
      if (p.team === 'player') {
        for (const en of e.enemies.list) {
          if (en.dead || en.state === 'grabbed') continue;
          const cp = _d; const d = segDist(prev, p.pos, en.center(), cp);
          if (d < en.radius + p.r) { const dd = prev.distanceTo(cp); if (dd < hd) { hd = dd; hit = { kind: 'enemy', enemy: en, point: cp.clone(), normal: prev.clone().sub(p.pos).normalize() }; } }
        }
        for (const t of e.combat.targets) {
          if (!t.alive) continue; const cp = _d; const d = segDist(prev, p.pos, t.pos, cp);
          if (d < t.radius + p.r) { const dd = prev.distanceTo(cp); if (dd < hd) { hd = dd; hit = { kind: 'target', target: t, point: cp.clone(), normal: prev.clone().sub(p.pos).normalize() }; } }
        }
      } else if (!p.skipPlayer) {
        const pc = e.player.center(); const cp = _d; const d = segDist(prev, p.pos, pc, cp);
        if (d < e.player.radius * e.player.bodyScale + p.r) { hd = prev.distanceTo(cp); hit = { kind: 'player', point: cp.clone(), normal: prev.clone().sub(p.pos).normalize() }; }
      }
      if (seg > 0.001) {
        _b.copy(p.pos).sub(prev).normalize();
        const w = e.city.raycast(prev, _b, seg + 0.2, 0.9);
        if (w && w.dist < hd) { hd = w.dist; hit = { kind: w.kind as HitInfo['kind'], point: w.point, normal: w.normal, box: w.box, car: w.car, prop: w.prop }; }
      }
      if (hit) {
        const consumed = p.onHit(p, hit);
        if (consumed !== false) { this.remove(p); continue; }
      }
      if (p.life <= 0 || Math.abs(p.pos.x) > 2500 || p.pos.y < -300 || p.pos.y > 800) { p.onExpire?.(p); this.remove(p); }
    }
  }
  dispose() { this.e.scene.remove(this.group); Object.values(this.geo).forEach((g) => g.dispose()); }
}
void UP;
