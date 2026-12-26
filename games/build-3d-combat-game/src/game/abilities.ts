import * as THREE from 'three';
import type { Game, Hit } from './engine';
import type { Enemy } from './enemy';
import { SKILLS, SkillId, WEAPONS } from './data';
import { useApp } from '../store';
import { audio } from './audio';

const V = () => new THREE.Vector3();
const rand = (a: number, b: number) => a + Math.random() * (b - a);

const skillHit = (from: THREE.Vector3, dmg: number, color: number, extra: Partial<Hit> = {}): Hit => ({
  dmg, color, from: from.clone(), knock: 6, poise: 35, kind: 'skill', crit: 0.1, stop: 0.05, shake: 0.15, sfx: 'hit_magic', ...extra,
});

/** Where a targeted ability should land. */
function targetPoint(g: Game, range: number, fallback: number) {
  const p = g.player;
  const e = p.aim(range, false);
  if (e) return e.pos.clone().setY(0);
  return p.pos.clone().setY(0).addScaledVector(p.forward, fallback);
}

export function castSkill(g: Game, id: SkillId): boolean {
  const p = g.player;
  const def = SKILLS[id];
  const app = useApp.getState();
  const training = app.mode === 'training';
  if (!training && id !== 'dragon' && !app.save.unlocked.includes(id)) return false;
  if ((p.skillCd[id] ?? 0) > 0) {
    audio.play('deny');
    return false;
  }
  if (id === 'dragon' && p.ult < 100) {
    audio.play('deny');
    g.feed('Ultimate not charged — land hits to fill it', '#ffb13d');
    return false;
  }
  if (p.mp < def.cost) {
    audio.play('deny');
    g.feed('Not enough mana', '#77aaff');
    return false;
  }
  if (!p.grounded && id !== 'shadow') return false;
  p.mp -= def.cost;
  p.skillCd[id] = training ? Math.min(def.cd, 2.5) : def.cd;
  if (id === 'dragon') p.ult = 0;
  g.skillName(def.name, def.color);
  SKILL_FX[id](g);
  return true;
}

const SKILL_FX: Record<SkillId, (g: Game) => void> = {
  flame(g) {
    const p = g.player;
    p.iframes = Math.max(p.iframes, 0.5);
    audio.play('fire');
    p.startCast('groundCast', 0.62, 0.42, () => {
      const c = p.pos.clone();
      g.fx.dome(c, 8, 0xff6a1a, 0.6);
      g.fx.ring(c, 9, 0xffa030, 0.55);
      g.fx.ring(c, 6, 0xff3010, 0.4);
      g.fx.pillar(c, 0.9, 8, 0xff6a10, 0.6);
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2;
        g.after(0.06, () => g.fx.pillar(V().set(c.x + Math.cos(a) * 5.5, 0, c.z + Math.sin(a) * 5.5), 0.9, rand(3, 5), 0xff5a14, 0.65));
      }
      g.fx.burst(c.clone().setY(0.8), 0xff7a18, 80, 18, { size: 0.24, life: 0.8, up: 4, gravity: 5 });
      g.fx.burst(c.clone().setY(1), 0xffe080, 50, 24, { size: 0.12, life: 0.5, stretch: 0.05 });
      g.fx.crack(c, 11, 0xff5a10);
      g.fx.light(c, 0xff6a1a, 3, 0.5);
      g.areaDamage(c, 8, skillHit(c, 75, 0xff7a2a, { knock: 13, poise: 80, status: 'burn', statusDur: 3.5, launch: 6, stop: 0.09, shake: 0.4 }));
      g.flashScreen(0xff7a20, 0.14);
      g.shake(0.55);
      audio.play('explosion');
    });
  },

  thunder(g) {
    const p = g.player;
    const first = p.aim(26, false);
    p.iframes = Math.max(p.iframes, 0.4);
    p.startCast('skyCast', 0.65, 0.4, () => {
      const list: (Enemy | THREE.Vector3)[] = g.enemies.filter((e) => !e.dead && e.pos.distanceTo(p.pos) < 26)
        .sort((a, b) => (a === first ? -1 : b === first ? 1 : a.pos.distanceTo(p.pos) - b.pos.distanceTo(p.pos)))
        .slice(0, 5);
      if (!list.length) for (let i = 1; i <= 3; i++) list.push(p.pos.clone().addScaledVector(p.forward, i * 4));
      // with few targets, the main one takes extra strikes
      while (list.length < 3) list.push(list[0]);
      list.forEach((t, i) => {
        g.after(i * 0.11, () => {
          const at = t instanceof THREE.Vector3 ? t.clone() : t.pos.clone();
          const top = at.clone().add(V().set(rand(-4, 4), 24, rand(-4, 4)));
          const hitP = at.clone().setY(0.2);
          g.fx.bolt(top, hitP, 0xffe866, 0.35, 0.28);
          g.fx.bolt(top, hitP, 0x88bbff, 0.3, 0.12);
          g.fx.pillar(at, 0.4, 12, 0xffe060, 0.28);
          g.fx.ring(at, 3.4, 0xffe866, 0.35);
          g.fx.sparks(at.clone().setY(1), 0xffee70, 34, 1.3);
          g.fx.crack(at, 4);
          g.fx.light(at, 0xffee80, 6, 0.25);
          g.areaDamage(at, 2.6, skillHit(top.setY(at.y), 62, 0xffe866, { knock: 4, poise: 60, stop: 0.07, shake: 0.3 }));
          g.flashScreen(0xfff4b0, 0.18);
          g.shake(0.35);
          audio.play('thunder');
        });
      });
    });
  },

  shadow(g) {
    const p = g.player;
    p.aim(14, false);
    const dir = p.forward;
    const start = p.pos.clone();
    p.iframes = Math.max(p.iframes, 0.75);
    audio.play('dash');
    audio.play('teleport');
    p.startCast('dashStab', 0.5, 0.1, () => {
      g.fx.burst(p.chest(), 0x9a40ff, 30, 6, { size: 0.45, life: 0.45 });
      p.blink(dir.x * 11, dir.z * 11);
      p.hidden = 0.1;
      const end = p.pos.clone();
      const mid = start.clone().lerp(end, 0.5);
      for (let i = 0; i <= 12; i++) {
        const at = start.clone().lerp(end, i / 12);
        at.y += 1;
        g.fx.burst(at, i % 2 ? 0xb06bff : 0x5020a0, 6, 2, { size: 0.55, life: 0.4 });
      }
      g.fx.bolt(start.clone().setY(1.1), end.clone().setY(1.1), 0xb06bff, 0.4, 0.2);
      g.fx.arc(mid.clone().setY(1.1), p.yaw + Math.PI / 2, 6.5, 0xb06bff, { arc: 1.9, dur: 0.35 });
      const seg = end.clone().sub(start);
      const len2 = seg.lengthSq() || 1;
      const hits = g.enemies.filter((e) => {
        if (e.dead) return false;
        const u = Math.max(0, Math.min(1, e.pos.clone().sub(start).dot(seg) / len2));
        return e.pos.distanceTo(start.clone().addScaledVector(seg, u)) < 2.6 + e.def.radius;
      });
      for (const e of hits) g.damageEnemy(e, skillHit(start, 55, 0xb06bff, { knock: 2, poise: 30, stop: 0.08 }));
      // delayed second cut
      g.after(0.32, () => {
        for (const e of hits) {
          if (e.dead) continue;
          g.fx.arc(e.chest(), rand(0, 6), 2.6, 0xd090ff, { tilt: rand(-1.2, 1.2), dur: 0.25 });
          g.damageEnemy(e, skillHit(start, 45, 0xd090ff, { knock: 8, poise: 40, stop: 0.1, shake: 0.3, sfx: 'hit_blade' }));
        }
      });
      g.shake(0.25);
    });
  },

  ice(g) {
    const p = g.player;
    p.iframes = Math.max(p.iframes, 0.5);
    p.startCast('groundCast', 0.65, 0.42, () => {
      const c = p.pos.clone();
      g.fx.dome(c, 10, 0x7fdcff, 0.7);
      g.fx.ring(c, 11, 0xbfefff, 0.6);
      g.fx.burst(c.clone().setY(0.8), 0xaee8ff, 90, 20, { size: 0.2, life: 0.8, gravity: 4 });
      const geo = new THREE.ConeGeometry(0.35, 1.6, 5).translate(0, 0.8, 0);
      const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0x8fe0ff).multiplyScalar(1.2), transparent: true, opacity: 0.8 });
      const spikes = new THREE.InstancedMesh(geo, mat, 56);
      const d = new THREE.Object3D();
      const data = Array.from({ length: 56 }, (_, i) => {
        const r = i < 18 ? 3.5 : i < 38 ? 6.2 : 9;
        const a = (i / (i < 18 ? 18 : i < 38 ? 20 : 18)) * Math.PI * 2 + rand(-0.1, 0.1);
        return { x: c.x + Math.cos(a) * r, z: c.z + Math.sin(a) * r, s: rand(0.6, 1.4), a, delay: r * 0.018 };
      });
      g.fx.custom(spikes, 1.9, (k, t) => {
        data.forEach((s, i) => {
          const u = Math.max(0, Math.min(1, (t - s.delay) / 0.14));
          d.position.set(s.x, 0, s.z);
          d.rotation.set(Math.sin(s.a) * 0.35, 0, -Math.cos(s.a) * 0.35);
          d.scale.set(s.s, s.s * u * (k > 0.75 ? 1 - (k - 0.75) * 4 : 1), s.s);
          d.updateMatrix();
          spikes.setMatrixAt(i, d.matrix);
        });
        spikes.instanceMatrix.needsUpdate = true;
        mat.opacity = k > 0.75 ? (1 - k) * 3.2 : 0.8;
      }, () => { geo.dispose(); mat.dispose(); spikes.dispose(); });
      g.areaDamage(c, 10, skillHit(c, 40, 0x9fe8ff, { knock: 1, poise: 10, status: 'freeze', statusDur: 3.8, stop: 0.09 }));
      g.fx.light(c, 0x7fdcff, 5, 0.6);
      g.flashScreen(0x9fe8ff, 0.25);
      g.shake(0.35);
      audio.play('ice');
    });
  },

  wind(g) {
    const p = g.player;
    p.aim(22, true);
    p.startCast('forwardCast', 0.5, 0.42, () => {
      const hit = skillHit(p.pos, 34, 0x8dffc4, { knock: 7, poise: 22, stop: 0.025, shake: 0.08, sfx: 'hit_blade' });
      for (let i = 0; i < 7; i++) {
        const a = p.yaw + (i - 3) * 0.17;
        const from = p.pos.clone().add(V().set(Math.sin(a) * 1.2, 1.1 + (i % 2) * 0.25, Math.cos(a) * 1.2));
        g.projectiles.spawn('wave', from, V().set(Math.sin(a) * 26, 0, Math.cos(a) * 26), 0x8dffc4, { radius: 1.05, life: 0.9, hit, pierce: true });
      }
      g.fx.ring(p.pos, 4, 0x8dffc4, 0.35);
      g.fx.dust(p.pos, 14, 3);
      g.shake(0.2);
      audio.play('wind');
      g.after(0.1, () => audio.play('swing_heavy'));
    });
  },

  meteor(g) {
    const p = g.player;
    const at = targetPoint(g, 30, 11);
    p.iframes = Math.max(p.iframes, 0.6);
    p.startCast('skyCast', 0.75, 0.4, () => {
      g.fx.telegraph('circle', at.x, at.z, 7.5, 1.0, { color: 0xff8a20 });
      const from = at.clone().add(V().set(-12, 28, -8));
      const vel = at.clone().sub(from).multiplyScalar(1);
      const hit = skillHit(at, 230, 0xff6a2a, { knock: 18, poise: 200, status: 'burn', statusDur: 4, launch: 9, stop: 0.16, shake: 0.7, sfx: 'hit_heavy' });
      g.projectiles.spawn('meteor', from, vel, 0xff6a1a, { radius: 1.5, life: 1.4, blast: 7.5, hit });
      audio.play('meteor');
      g.after(1.0, () => {
        g.fx.pillar(at, 3.5, 16, 0xff7a20, 0.9);
        g.fx.dome(at, 9, 0xffb050, 0.7);
        g.fx.burst(at.clone().setY(1), 0xffa030, 130, 24, { size: 0.3, life: 1, gravity: 14, up: 6, stretch: 0.02 });
        g.fx.dust(at, 50, 8);
        g.fx.light(at, 0xff6a1a, 8, 0.7);
        g.world.spawnDebris(at, 18, 0x5a4050, 12, 0.6);
        g.flashScreen(0xffa040, 0.45);
        g.shake(0.85);
        audio.play('bigboom');
      });
    });
  },

  void(g) {
    const p = g.player;
    const at = targetPoint(g, 26, 9);
    p.iframes = Math.max(p.iframes, 0.4);
    audio.play('void');
    p.startCast('forwardCast', 0.55, 0.42, () => {
      const c = at.clone().setY(1.6);
      const orb = new THREE.Group();
      const core = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), new THREE.MeshBasicMaterial({ color: 0x0a0014 }));
      const shell = new THREE.Mesh(new THREE.SphereGeometry(1.25, 24, 16), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xa040ff).multiplyScalar(1.6), transparent: true, opacity: 0.4, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.BackSide }));
      const ring = new THREE.Mesh(new THREE.TorusGeometry(2, 0.07, 6, 48), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xd070ff).multiplyScalar(2) }));
      orb.add(core, shell, ring);
      orb.position.copy(c);
      g.fx.custom(orb, 1.5, (k, t, dt) => {
        const s = Math.min(1, t * 4) * (1 + Math.sin(t * 30) * 0.06) * (k > 0.9 ? 1 - (k - 0.9) * 8 : 1);
        orb.scale.setScalar(Math.max(0.05, s));
        ring.rotation.x += dt * 7;
        ring.rotation.y += dt * 5;
        for (let i = 0; i < 4; i++) {
          const d = V().randomDirection().multiplyScalar(rand(3, 7));
          g.fx.emit({ x: c.x + d.x, y: Math.max(0.1, c.y + d.y * 0.5), z: c.z + d.z, vx: -d.x * 2.6 + d.z * 1.5, vy: -d.y * 1.3, vz: -d.z * 2.6 - d.x * 1.5, color: new THREE.Color(i % 2 ? 0xc44bff : 0x6030ff), size: 0.2, life: 0.36, stretch: 0.07, drag: 0 });
        }
        // drag everything toward the singularity
        for (const e of g.enemies) {
          if (e.dead || e.type === 'boss') continue;
          const dx = c.x - e.pos.x, dz = c.z - e.pos.z;
          const dist = Math.hypot(dx, dz);
          if (dist < 13 && dist > 1.2) {
            const f = Math.min(dist - 1.2, (e.type === 'golem' ? 3 : 10) * dt);
            g.world.moveCharacter(e.ch, e.pos, (dx / dist) * f, 0, (dz / dist) * f);
            e.cancel();
            e.staggerT = Math.max(e.staggerT, 0.2);
          }
        }
      }, () => {
        for (const m of [core, shell, ring]) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); }
      });
      g.after(1.5, () => {
        g.fx.dome(c, 9, 0xc44bff, 0.6, true);
        g.fx.dome(c, 6, 0xffffff, 0.3, true);
        g.fx.ring(at, 11, 0xc44bff, 0.6);
        g.fx.burst(c, 0xd070ff, 120, 26, { size: 0.3, life: 0.8, stretch: 0.04 });
        g.fx.crack(at, 10, 0xa040ff);
        g.fx.light(c, 0xc44bff, 8, 0.5);
        g.areaDamage(at, 8.5, skillHit(at, 165, 0xd070ff, { knock: 16, poise: 120, launch: 8, stop: 0.14, shake: 0.6 }));
        g.flashScreen(0xc44bff, 0.35);
        g.shake(0.65);
        audio.play('bigboom');
      });
    });
  },

  dragon(g) {
    const p = g.player;
    const target = targetPoint(g, 34, 12);
    const origin = p.pos.clone();
    const yaw0 = Math.atan2(target.x - origin.x, target.z - origin.z);
    p.iframes = 3.4;
    g.slowmo(0.7, 0.3);
    g.camPull = 3.2;
    g.banner('DRAGON FURY', 'The ancient flame answers', false);
    g.flashScreen(0xffc050, 0.3);
    audio.play('dragon');
    p.startCast('skyCast', 1.3, 0.35, () => {
      const group = new THREE.Group();
      const bodyGeo = new THREE.IcosahedronGeometry(1, 1);
      const bodyMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xff8a20).multiplyScalar(1.5), transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false });
      const SEG = 30;
      const body = new THREE.InstancedMesh(bodyGeo, bodyMat, SEG);
      body.frustumCulled = false;
      const finGeo = new THREE.ConeGeometry(0.35, 1.4, 4).translate(0, 0.9, 0);
      const finMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffd060).multiplyScalar(2) });
      const fins = new THREE.InstancedMesh(finGeo, finMat, SEG);
      fins.frustumCulled = false;
      const head = new THREE.Group();
      const gold = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffb030).multiplyScalar(1.6) });
      const white = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffffff).multiplyScalar(3) });
      const add = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, rx = 0, rz = 0) => {
        const m = new THREE.Mesh(geo, mat);
        m.position.set(x, y, z);
        m.rotation.set(rx, 0, rz);
        head.add(m);
        return m;
      };
      add(new THREE.BoxGeometry(1.5, 1, 1.6), gold, 0, 0.1, 0);
      add(new THREE.ConeGeometry(0.75, 1.8, 4), gold, 0, 0.15, 1.6, Math.PI / 2);
      const jaw = add(new THREE.ConeGeometry(0.55, 1.6, 4), gold, 0, -0.55, 1.2, Math.PI / 2 + 0.35);
      for (const s of [-1, 1]) {
        add(new THREE.ConeGeometry(0.22, 2.2, 5), white, s * 0.6, 0.9, -0.9, -1.15, -s * 0.35);
        add(new THREE.SphereGeometry(0.17, 8, 6), white, s * 0.6, 0.4, 0.82);
        add(new THREE.ConeGeometry(0.07, 2.4, 4), gold, s * 0.9, -0.1, 0.9, -0.9, -s * 1.2);
        add(new THREE.ConeGeometry(0.1, 0.45, 4), white, s * 0.35, -0.25, 1.9, Math.PI);
      }
      group.add(body, fins, head);

      const orbitR = 10;
      const pathAt = (u: number, out: THREE.Vector3) => {
        if (u < 0.28) {
          const k = Math.max(0, u) / 0.28;
          const a = yaw0 + Math.PI + k * Math.PI * 2.6;
          const r = 2.5 + k * 4;
          return out.set(origin.x + Math.sin(a) * r, 0.5 + k * 7, origin.z + Math.cos(a) * r);
        }
        if (u < 0.78) {
          const k = (u - 0.28) / 0.5;
          const a = yaw0 + Math.PI + Math.PI * 2.6 + k * Math.PI * 3.2;
          const blend = Math.min(1, k * 3);
          const cx = origin.x + (target.x - origin.x) * blend, cz = origin.z + (target.z - origin.z) * blend;
          const r = 6.5 + (orbitR - 6.5) * blend - Math.max(0, k - 0.7) * 14;
          return out.set(cx + Math.sin(a) * r, 2 + Math.abs(Math.cos(k * Math.PI * 3)) * 3 + (1 - blend) * 5, cz + Math.cos(a) * r);
        }
        const k = (u - 0.78) / 0.22;
        const a = yaw0 + Math.PI + Math.PI * 5.8;
        const r = orbitR - 0.3 * 14;
        const sx = target.x + Math.sin(a) * r, sz = target.z + Math.cos(a) * r;
        const h = Math.sin(Math.min(1, k) * Math.PI) * 11;
        return out.set(sx + (target.x - sx) * k, 2 + h - Math.max(0, k - 0.6) * 4.5, sz + (target.z - sz) * k);
      };
      const d = new THREE.Object3D();
      const pos = V(), next = V();
      const dur = 3.2;
      let tick = 0;
      g.fx.custom(group, dur, (k, _t, dt) => {
        for (let i = 0; i < SEG; i++) {
          const u = k - 0.012 * (i + 1.6);
          pathAt(u, pos);
          pathAt(u + 0.008, next);
          d.position.copy(pos);
          d.lookAt(next);
          const s = u < 0 ? 0 : (1 - i / SEG) * 0.95 + 0.25;
          d.scale.set(s, s, s * 1.3);
          d.updateMatrix();
          body.setMatrixAt(i, d.matrix);
          d.scale.setScalar(i % 2 ? 0 : s * 0.8);
          d.updateMatrix();
          fins.setMatrixAt(i, d.matrix);
          if (i % 3 === 0 && u > 0 && dt > 0) g.fx.emit({ x: pos.x + rand(-0.6, 0.6), y: pos.y + rand(-0.6, 0.6), z: pos.z + rand(-0.6, 0.6), vy: rand(0, 2), color: new THREE.Color(i % 2 ? 0xff5a10 : 0xffc040), size: rand(0.4, 0.9), life: 0.45 });
        }
        body.instanceMatrix.needsUpdate = fins.instanceMatrix.needsUpdate = true;
        pathAt(k, head.position);
        pathAt(k + 0.01, next);
        head.lookAt(next);
        head.scale.setScalar(1.25 * Math.min(1, k * 8));
        jaw.rotation.x = Math.PI / 2 + 0.4 + Math.sin(k * 60) * 0.2;
        tick -= dt;
        if (tick <= 0 && dt > 0) {
          tick = 0.2;
          const hp = head.position;
          g.fx.light(hp, 0xff8a20, 5, 0.25);
          const ground = V().set(hp.x, 0.15, hp.z);
          g.fx.ring(ground, 3.5, 0xff9a30, 0.35);
          for (const e of [...g.enemies]) {
            if (!e.dead && Math.hypot(e.pos.x - hp.x, e.pos.z - hp.z) < 5 + e.def.radius) {
              g.damageEnemy(e, skillHit(origin, 46, 0xffa030, { kind: 'ult', knock: 3, poise: 30, stop: 0.03, shake: 0.18, sfx: 'hit_heavy', status: 'burn' }));
            }
          }
          g.shake(0.18);
        }
      }, () => {
        [bodyGeo, finGeo].forEach((x) => x.dispose());
        [bodyMat, finMat, gold, white].forEach((x) => x.dispose());
        head.children.forEach((c) => (c as THREE.Mesh).geometry.dispose());
        body.dispose();
        fins.dispose();
      });
      g.after(dur - 0.05, () => {
        const at = target.clone();
        g.fx.dome(at, 16, 0xffa030, 0.9);
        g.fx.dome(at, 9, 0xfff0c0, 0.5);
        g.fx.pillar(at, 5, 30, 0xffb040, 1.4);
        g.fx.ring(at, 20, 0xffd060, 0.9);
        g.fx.ring(at, 13, 0xff5010, 0.6);
        g.fx.burst(at.clone().setY(1.5), 0xffb030, 220, 32, { size: 0.4, life: 1.2, gravity: 9, up: 6, drag: 2 });
        g.fx.crack(at, 16, 0xff7a20);
        g.fx.dust(at, 50, 10);
        g.fx.light(at, 0xffa030, 10, 0.9);
        g.world.spawnDebris(at, 22, 0x6a4a50, 14, 0.6);
        g.areaDamage(at, 15, skillHit(at, 280, 0xffc040, { kind: 'ult', knock: 20, poise: 300, launch: 10, stop: 0.22, shake: 0.9, sfx: 'hit_heavy' }));
        g.flashScreen(0xffe0a0, 0.7);
        g.shake(1);
        g.slowmo(0.6, 0.3);
        audio.play('bigboom');
      });
    });
  },
};

/* ------------------------------------------------------------------ weapon specials (Q) */

export function weaponSpecial(g: Game): boolean {
  const p = g.player;
  const i = p.weapon;
  const w = WEAPONS[i];
  const s = w.special;
  const training = useApp.getState().mode === 'training';
  if (p.specialCd[i] > 0 || p.mp < s.cost || !p.grounded) {
    audio.play('deny');
    return false;
  }
  p.mp -= s.cost;
  p.specialCd[i] = training ? 2 : s.cd;
  p.attackId++;
  g.skillName(s.name, w.color);
  const col = w.hex;
  const hit = (dmg: number, extra: Partial<Hit> = {}): Hit => ({
    dmg, color: col, from: p.pos.clone(), knock: 8, poise: 40, kind: 'heavy', crit: w.crit, stop: 0.06, shake: 0.2, sfx: `hit_${w.sfx}`, ...extra,
  });

  if (i === 0) {
    p.aim(24, true);
    audio.play('swing_blade');
    p.startCast(s.anim, s.dur, s.at, () => {
      const f = p.forward;
      g.projectiles.spawn('wave', p.pos.clone().addScaledVector(f, 1.6).setY(p.pos.y + 1.1), f.clone().multiplyScalar(30), col, { radius: 3.4, life: 1.1, pierce: true, hit: hit(95, { knock: 12, poise: 70, stop: 0.09, shake: 0.3 }) });
      g.fx.arc(p.chest(), p.yaw, 4, col, { tilt: 1.4, arc: 3 });
      g.fx.ring(p.pos, 4, col, 0.35);
      g.shake(0.3);
      audio.play('wind');
      audio.play('swing_heavy');
    });
  } else if (i === 1) {
    const target = p.aim(14, false);
    if (target) {
      const dx = target.pos.x - p.pos.x, dz = target.pos.z - p.pos.z, d = Math.hypot(dx, dz);
      if (d > 2.5) p.blink(dx * (1 - 2 / d), dz * (1 - 2 / d));
    }
    p.iframes = Math.max(p.iframes, 1.1);
    p.hidden = 0.75;
    audio.play('teleport');
    g.fx.burst(p.chest(), col, 30, 6, { size: 0.4, life: 0.4 });
    p.startCast('cross', s.dur, 0.85, () => {
      const c = p.pos.clone();
      g.fx.ring(c, 8, col, 0.4);
      g.areaDamage(c, 7.5, hit(52, { knock: 10, stop: 0.1, shake: 0.4 }));
      g.fx.burst(p.chest(), col, 50, 12, { size: 0.3, life: 0.5 });
      audio.play('hit_heavy');
    });
    const c = p.pos.clone();
    for (let n = 0; n < 10; n++) {
      g.after(0.06 + n * 0.065, () => {
        const at = c.clone().add(V().set(rand(-3.5, 3.5), rand(0.6, 2), rand(-3.5, 3.5)));
        g.fx.arc(at, rand(0, 6.3), rand(2.4, 3.6), col, { tilt: rand(-1.4, 1.4), dur: 0.2 });
        audio.play('swing_dagger');
        g.areaDamage(c, 6.5, hit(15, { knock: 0.5, poise: 10, stop: 0.015, shake: 0.08 }));
      });
    }
  } else if (i === 2) {
    p.aim(14, false);
    p.iframes = Math.max(p.iframes, 0.8);
    audio.play('swing_heavy');
    p.startCast(s.anim, s.dur, s.at, () => {
      const c = p.pos.clone().addScaledVector(p.forward, 1.8).setY(0);
      const f = p.forward;
      [4.5, 8, 11.5].forEach((r, n) => {
        g.after(n * 0.2, () => {
          g.fx.ring(c, r * 1.1, col, 0.45);
          g.fx.dome(c, r * 0.8, col, 0.35);
          for (let k = 0; k < 12; k++) {
            const a = (k / 12) * Math.PI * 2;
            g.fx.dust(V().set(c.x + Math.cos(a) * r * 0.8, 0, c.z + Math.sin(a) * r * 0.8), 3, 1.4);
          }
          g.areaDamage(c, r, hit(62, { knock: 9, poise: 70, launch: 7, stop: 0.08, shake: 0.35 }));
          g.world.spawnDebris(c.clone().addScaledVector(f, r * 0.5), 5, 0x6a608a, 6, 0.3);
          g.shake(0.5);
          audio.play('explosion');
        });
      });
      for (let n = 0; n < 6; n++) {
        g.after(n * 0.05, () => {
          const at = c.clone().addScaledVector(f, n * 2.2);
          g.fx.crack(at, 4.5);
          g.fx.pillar(at, 0.6, 3.5, col, 0.6);
        });
      }
      g.fx.light(c, col, 5, 0.5);
      g.flashScreen(col, 0.2);
    });
  } else if (i === 3) {
    p.aim(30, true);
    audio.play('swing_spear');
    p.startCast(s.anim, s.dur, s.at, () => {
      const f = p.forward;
      const from = p.pos.clone().addScaledVector(f, 1.5).setY(p.pos.y + 1.3);
      g.projectiles.spawn('lance', from, f.clone().multiplyScalar(48), col, { radius: 1.4, life: 1, pierce: true, hit: hit(130, { knock: 14, poise: 80, stop: 0.1, shake: 0.35 }) });
      g.fx.ring(from, 2.4, col, 0.3, from.y);
      g.fx.bolt(from, from.clone().addScaledVector(f, 26), col, 0.3, 0.14);
      g.shake(0.3);
      audio.play('wind');
      audio.play('hit_heavy');
    });
  } else if (i === 4) {
    p.iframes = Math.max(p.iframes, 0.9);
    audio.play('dash');
    p.startCast(s.anim, s.dur, s.at, () => {
      for (let n = 0; n < 24; n++) {
        g.after(n * 0.036, () => {
          for (let k = 0; k < 2; k++) {
            const yaw = p.yaw + n * 0.52 + k * Math.PI;
            const from = p.chest().add(V().set(Math.sin(yaw), 0, Math.cos(yaw)));
            let target: Enemy | null = null;
            for (const e of g.enemies) {
              const a = Math.atan2(e.pos.x - p.pos.x, e.pos.z - p.pos.z);
              if (!e.dead && Math.abs(Math.atan2(Math.sin(a - yaw), Math.cos(a - yaw))) < 0.6 && e.pos.distanceTo(p.pos) < 24) target = e;
            }
            g.fireBullet(from, yaw, target, { ...w.combo[0], dmg: 17 }, 0);
            g.fx.flash(from, 0xffd040, 0.6, 0.06);
          }
          audio.play('swing_gun');
          g.shake(0.06);
        });
      }
    });
  } else {
    const at = targetPoint(g, 26, 9);
    p.startCast(s.anim, s.dur, s.at, () => {
      g.fx.telegraph('circle', at.x, at.z, 6, 4.6, { color: col });
      audio.play('void');
      for (let n = 0; n < 9; n++) {
        g.after(n * 0.5, () => {
          g.fx.pillar(at, 2.4, 9, col, 0.45);
          g.fx.ring(at, 6.6, col, 0.45);
          for (let k = 0; k < 4; k++) {
            const a = Math.random() * 6.28, r = rand(1, 5.5);
            const top = V().set(at.x + Math.cos(a) * r, 8, at.z + Math.sin(a) * r);
            g.fx.bolt(top, top.clone().setY(0.1), col, 0.2, 0.1);
          }
          g.fx.light(at, col, 3, 0.3);
          g.areaDamage(at, 6, hit(30, { knock: -2.5, poise: 14, stop: 0.01, shake: 0.08, sfx: 'hit_magic' }));
          audio.play('swing_magic');
        });
      }
    });
  }
  return true;
}
