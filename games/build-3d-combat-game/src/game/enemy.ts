import * as THREE from 'three';
import type { Game, Hit } from './engine';
import { ENEMIES, EnemyDef, EnemyType } from './data';
import { applyPose, createRig, locomotion, Pose, Rig, sampleClip, STANCE } from './rig';
import type { Telegraph } from './fx';
import { audio } from './audio';

const angleDiff = (a: number, b: number) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

interface Action {
  anim: string;
  dur: number;
  /** progress (0..1) at which the visual strike lands */
  strike: number;
  /** rotate toward the player until this progress */
  track: number;
  events: [number, () => void][];
  move?: (k: number, dt: number) => void;
  cooldown: number;
  melee?: boolean;
  armor?: boolean;
  spin?: boolean;
}

let nextId = 1;

export class Enemy {
  id = nextId++;
  def: EnemyDef;
  rig: Rig;
  ch: ReturnType<Game['world']['makeCharacter']>;
  pos = new THREE.Vector3();
  yaw = 0;
  hp: number;
  maxHp: number;
  poise: number;
  dead = false;
  removed = false;
  deathT = 0;
  aggro = false;
  aggroT: number;
  action: Action | null = null;
  private t = 0;
  private fired = 0;
  private teles: Telegraph[] = [];
  cooldown = 1.2;
  private special = 4;
  private blinkCd = 3;
  staggerT = 0;
  frozenT = 0;
  burnT = 0;
  private burnTick = 0;
  flashT = 0;
  private knock = new THREE.Vector3();
  private vy = 0;
  private walk = Math.random() * 6;
  private moveAmt = 0;
  private time = Math.random() * 10;
  private strafe = Math.random() < 0.5 ? 1 : -1;
  private strafeT = 2;
  private dodgeT = 0;
  private dodgeDir = new THREE.Vector3();
  private seenAttack = 0;
  private hitShake = 0;
  private iceMesh: THREE.Mesh | null = null;
  spawnT = 0.7;
  phase = 1;
  invuln = 0;
  private last = '';
  private stagBar = 0;

  constructor(private g: Game, public type: EnemyType, x: number, z: number, hpMul = 1) {
    this.def = ENEMIES[type];
    this.rig = createRig(type);
    this.maxHp = this.hp = Math.round(this.def.hp * hpMul);
    this.poise = this.def.poise;
    this.pos.set(x, 0, z);
    this.ch = g.world.makeCharacter(this.def.radius, Math.max(this.def.height, this.def.radius * 2.2));
    g.scene.add(this.rig.root);
    this.rig.root.position.copy(this.pos);
    this.rig.root.scale.setScalar(0.01);
    this.aggroT = 3 + Math.random() * 2;
    this.yaw = Math.atan2(g.player.pos.x - x, g.player.pos.z - z);
  }

  get elite() {
    return this.type === 'golem' || this.type === 'knight';
  }

  chest(out = new THREE.Vector3()) {
    return out.set(this.pos.x, this.pos.y + this.def.height * 0.55, this.pos.z);
  }

  get forward() {
    return new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw));
  }

  freeze(dur: number) {
    if (this.dead || this.invuln > 0) return;
    const d = this.type === 'boss' ? dur * 0.35 : this.type === 'golem' ? dur * 0.6 : dur;
    this.cancel();
    this.frozenT = Math.max(this.frozenT, d);
    if (!this.iceMesh) {
      this.iceMesh = new THREE.Mesh(
        new THREE.IcosahedronGeometry(1, 0),
        new THREE.MeshBasicMaterial({ color: 0x8fe4ff, transparent: true, opacity: 0.38, depthWrite: false }),
      );
      this.iceMesh.scale.set(this.def.radius * 1.5, this.def.height * 0.62, this.def.radius * 1.5);
      this.iceMesh.position.y = this.def.height * 0.5;
      this.rig.root.add(this.iceMesh);
    }
    this.iceMesh.visible = true;
  }

  /** Is this enemy currently guarding against a hit coming from `from`? */
  guards(from: THREE.Vector3) {
    if (this.type !== 'knight' || this.action || this.staggerT > 0 || this.frozenT > 0) return false;
    const a = Math.atan2(from.x - this.pos.x, from.z - this.pos.z);
    return Math.abs(angleDiff(a, this.yaw)) < 1.25;
  }

  /** Apply damage that has already been resolved by the game. */
  receive(dmg: number, hit: Hit, dirX: number, dirZ: number) {
    this.hp -= dmg;
    this.aggro = true;
    this.flashT = hit.kind === 'dot' ? 0.05 : 0.11;
    if (hit.kind !== 'dot') this.hitShake = 0.16;
    const w = this.def.weight;
    const armored = this.action?.armor || this.type === 'boss';
    const k = (hit.knock * (armored ? 0.25 : 1)) / w;
    this.knock.x += dirX * k;
    this.knock.z += dirZ * k;
    if (hit.launch && w < 2) this.vy = hit.launch;
    if (this.hp <= 0) {
      this.die(dirX, dirZ, hit);
      return;
    }
    if (hit.status === 'freeze') this.freeze(hit.statusDur ?? 3);
    if (hit.status === 'burn') this.burnT = hit.statusDur ?? 3;
    this.poise -= hit.poise;
    this.stagBar = 3;
    if (this.poise <= 0) {
      this.poise = this.def.poise;
      this.cancel();
      this.staggerT = this.type === 'boss' ? 2.6 : this.type === 'golem' ? 1.8 : this.type === 'knight' ? 1.3 : 0.6;
      this.t = 0;
      if (this.elite || this.type === 'boss') {
        this.g.overlay.text(this.chest().add(new THREE.Vector3(0, 1.2, 0)), 'BREAK!', 'label');
        audio.play('break');
      }
    } else if (!this.action && this.staggerT <= 0 && this.type !== 'boss' && this.type !== 'golem' && this.type !== 'knight' && hit.kind !== 'dot') {
      this.staggerT = 0.26;
      this.t = 0;
    }
  }

  cancel() {
    this.action = null;
    for (const t of this.teles) t.dead = true;
    this.teles.length = 0;
    this.dodgeT = 0;
  }

  private die(dx: number, dz: number, hit: Hit) {
    this.dead = true;
    this.hp = 0;
    this.cancel();
    this.deathT = 0;
    this.frozenT = 0;
    if (this.iceMesh) this.iceMesh.visible = false;
    this.g.world.removeCharacter(this.ch);
    this.yaw = Math.atan2(-dx, -dz);
    if (this.type === 'goblin') {
      this.knock.set(dx * (8 + hit.knock * 0.5), 0, dz * (8 + hit.knock * 0.5));
      this.vy = 8;
    } else if (this.type === 'mage') {
      this.vy = 2.5;
      this.knock.set(0, 0, 0);
    }
    this.g.onEnemyDeath(this);
  }

  private tele(shape: 'circle' | 'sector' | 'line', x: number, z: number, size: number, dur: number, opts: Parameters<Game['fx']['telegraph']>[5] = {}) {
    const t = this.g.fx.telegraph(shape, x, z, size, dur, opts);
    this.teles.push(t);
    return t;
  }

  private begin(a: Action) {
    this.action = a;
    this.t = 0;
    this.fired = 0;
    a.events.sort((x, y) => x[0] - y[0]);
  }

  private distTo(p: THREE.Vector3) {
    return Math.hypot(p.x - this.pos.x, p.z - this.pos.z);
  }

  private strikeArc(range: number, arc: number, dmg: number, heavy = false) {
    const p = this.g.player;
    const d = this.distTo(p.pos);
    const ang = Math.abs(angleDiff(Math.atan2(p.pos.x - this.pos.x, p.pos.z - this.pos.z), this.yaw));
    if (d <= range + 0.4 && (arc >= 6 || ang <= arc / 2 + 0.15) && p.pos.y < 2.4) p.hurt(dmg * this.g.enemyDmgMul, this.pos, heavy);
  }

  private blast(center: THREE.Vector3, radius: number, dmg: number, color: number, heavy = true) {
    const g = this.g;
    g.fx.dome(center, radius, color, 0.5);
    g.fx.ring(center, radius * 1.1, color, 0.45);
    g.fx.burst(center.clone().setY(0.6), color, 40, radius * 3.2, { size: 0.28, life: 0.55, up: 3, gravity: 8 });
    g.fx.dust(center, 18, radius);
    g.fx.light(center, color, 3, 0.35);
    const p = g.player;
    if (Math.hypot(p.pos.x - center.x, p.pos.z - center.z) < radius && p.pos.y < 3) p.hurt(dmg * g.enemyDmgMul, center, heavy);
    g.shake(Math.max(0, 0.4 - this.distTo(p.pos) * 0.008));
  }

  private teleport(x: number, z: number) {
    const g = this.g;
    const col = this.def.color;
    g.fx.burst(this.chest(), col, 24, 5, { size: 0.35, life: 0.4 });
    g.fx.ring(this.pos, 1.6, col, 0.3);
    const r = Math.hypot(x, z);
    if (r > 43) { x *= 43 / r; z *= 43 / r; }
    this.pos.set(x, 0, z);
    g.world.moveCharacter(this.ch, this.pos, 0.01, 0, 0.01);
    g.fx.burst(this.chest(), col, 24, 5, { size: 0.35, life: 0.4 });
    g.fx.pillar(this.pos, 0.8, 3, col, 0.35);
    audio.play('teleport');
    this.yaw = Math.atan2(g.player.pos.x - x, g.player.pos.z - z);
  }

  /* ------------------------------------------------ per-type attacks */

  private melee(anim: string, dur: number, strike: number, range: number, arc: number, dmg: number, extra: Partial<Action> = {}, heavy = false) {
    this.begin({
      anim, dur, strike, track: strike - 0.14, cooldown: 1.4 + Math.random(), melee: true,
      events: [
        [strike - 0.2, () => {
          const head = this.chest();
          head.y = this.pos.y + this.def.height * 0.9;
          this.g.fx.flash(head, 0xff2020, 1.1, 0.2);
        }],
        [strike, () => {
          audio.play('enemy_swing');
          this.g.fx.arc(this.chest(), this.yaw, range, 0xff4050, { arc: Math.min(arc, 6.2), dur: 0.22, dir: anim === 'slashL' ? -1 : 1 });
          this.strikeArc(range, arc, dmg, heavy);
        }],
      ],
      ...extra,
    });
  }

  private fireball() {
    const g = this.g;
    this.begin({
      anim: 'castBig', dur: 1.3, strike: 0.6, track: 0.58, cooldown: 2.4,
      events: [[0.6, () => {
        const from = this.chest().addScaledVector(this.forward, 1).add(new THREE.Vector3(0, 0.5, 0));
        const to = g.player.chest();
        const v = to.sub(from).normalize().multiplyScalar(15);
        g.enemyShot(from, v, this.def.dmg, 0xff6a1a, 0.42);
        audio.play('enemy_shot');
      }]],
      move: (k) => {
        if (k < 0.6 && Math.random() < 0.7) {
          const tip = this.chest().addScaledVector(this.forward, 0.9);
          tip.y += 0.8 + k;
          g.fx.emit({ x: tip.x, y: tip.y, z: tip.z, color: new THREE.Color(0xff7a20), size: 0.3 + k, life: 0.12 });
        }
      },
    });
  }

  private firePillar() {
    const g = this.g;
    const target = g.player.pos.clone().setY(0);
    this.begin({
      anim: 'skyCast', dur: 1.7, strike: 0.72, track: 0.6, cooldown: 2.6,
      events: [
        [0.05, () => { this.tele('circle', target.x, target.z, 3.2, 1.7 * 0.67, { color: 0xff4418 }); }],
        [0.72, () => {
          g.fx.pillar(target, 2.6, 8, 0xff6a1a, 0.8);
          this.blast(target, 3.2, this.def.dmg * 1.5, 0xff6a1a);
          audio.play('fire');
        }],
      ],
    });
  }

  private golemSlam() {
    const g = this.g;
    const c = this.pos.clone().addScaledVector(this.forward, 2.8);
    this.begin({
      anim: 'gsSlam', dur: 2.0, strike: 0.68, track: 0.2, cooldown: 2.2, armor: true, melee: true,
      events: [
        [0.02, () => {
          c.copy(this.pos).addScaledVector(this.forward, 2.8);
          this.tele('circle', c.x, c.z, 4.6, 2.0 * 0.66);
        }],
        [0.68, () => {
          this.blast(c, 4.6, this.def.dmg * 1.25, 0x5effc8);
          g.fx.crack(c, 9);
          g.world.spawnDebris(c, 9, 0x6e6680, 7, 0.45);
          audio.play('explosion');
        }],
      ],
    });
  }

  private golemSweep() {
    this.begin({
      anim: 'gsR', dur: 1.7, strike: 0.62, track: 0.35, cooldown: 2, armor: true, melee: true,
      events: [
        [0.02, () => { this.tele('sector', this.pos.x, this.pos.z, 5.4, 1.7 * 0.6, { yaw: this.yaw, arc: 3.4 }); }],
        [0.62, () => {
          this.strikeArc(5.4, 3.4, this.def.dmg, true);
          this.g.fx.arc(this.chest().setY(1.2), this.yaw, 5.4, 0x5effc8, { arc: 3.4, dur: 0.3 });
          this.g.fx.dust(this.pos.clone().addScaledVector(this.forward, 3), 16, 4);
          audio.play('swing_heavy');
        }],
      ],
    });
  }

  private rockThrow() {
    const g = this.g;
    const target = g.player.pos.clone().setY(0);
    this.begin({
      anim: 'overhead', dur: 1.8, strike: 0.5, track: 0.45, cooldown: 2.5, armor: true,
      events: [
        [0.4, () => { target.copy(g.player.pos).setY(0); this.tele('circle', target.x, target.z, 3, 1.8 * 0.1 + 0.85); }],
        [0.5, () => {
          audio.play('swing_heavy');
          const from = this.pos.clone();
          from.y = 4.4;
          g.lobRock(from, target, 0.85, this.def.dmg);
        }],
      ],
    });
  }

  private dash(dist: number, anim: string, dur: number, dmg: number, color: number) {
    const g = this.g;
    let hit = false;
    this.begin({
      anim, dur, strike: 0.55, track: 0.34, cooldown: 2, armor: this.type === 'boss', melee: this.type !== 'boss',
      events: [
        [0.02, () => { this.tele('line', this.pos.x, this.pos.z, dist, dur * 0.4, { yaw: this.yaw, width: this.def.radius * 2.6 }); }],
        [0.2, () => { if (this.teles.length) this.teles[this.teles.length - 1].mesh.rotation.y = this.yaw; }],
        [0.42, () => audio.play('dash')],
      ],
      move: (k, dt) => {
        if (k < 0.36 && this.teles.length) this.teles[this.teles.length - 1].mesh.rotation.y = this.yaw;
        if (k > 0.42 && k < 0.7) {
          const sp = dist / (dur * 0.28);
          g.world.moveCharacter(this.ch, this.pos, Math.sin(this.yaw) * sp * dt, 0, Math.cos(this.yaw) * sp * dt);
          g.fx.burst(this.chest(), color, 3, 2, { size: this.def.radius * 0.8, life: 0.3 });
          if (!hit && this.distTo(g.player.pos) < this.def.radius + 1.3 && g.player.pos.y < 2.5) hit = g.player.hurt(dmg * g.enemyDmgMul, this.pos, true);
        }
      },
    });
  }

  private think(dt: number, d: number) {
    const g = this.g;
    const p = g.player;
    const toYaw = Math.atan2(p.pos.x - this.pos.x, p.pos.z - this.pos.z);
    this.yaw += angleDiff(toYaw, this.yaw) * (1 - Math.exp(-(this.type === 'golem' ? 3 : 8) * dt));
    const facing = Math.abs(angleDiff(toYaw, this.yaw)) < 0.5;
    let mx = 0, mz = 0;
    const fx = Math.sin(toYaw), fz = Math.cos(toYaw);
    const go = (s: number) => { mx += fx * s; mz += fz * s; };
    const side = (s: number) => { mx += fz * s * this.strafe; mz += -fx * s * this.strafe; };
    this.strafeT -= dt;
    if (this.strafeT <= 0) {
      this.strafe *= -1;
      this.strafeT = 1.5 + Math.random() * 2;
    }
    const sp = this.def.speed;
    const ready = this.cooldown <= 0 && p.state !== 'dead';

    // react to the player's attacks
    if (p.attackId !== this.seenAttack) {
      this.seenAttack = p.attackId;
      const chance = this.type === 'assassin' ? 0.4 : this.type === 'goblin' ? 0.17 : this.type === 'mage' ? 0.2 : 0;
      if (d < 4.2 && this.dodgeT <= 0 && this.blinkCd <= 0 && Math.random() < chance) {
        this.blinkCd = 2.5;
        this.dodgeT = 0.28;
        const s = Math.random() < 0.5 ? 1 : -1;
        this.dodgeDir.set(-fx * 0.75 + fz * s * 0.65, 0, -fz * 0.75 - fx * s * 0.65).normalize();
        g.overlay.text(this.chest().add(new THREE.Vector3(0, 0.9, 0)), 'DODGE', 'label dim');
        g.fx.dust(this.pos, 6, 1);
      }
    }

    switch (this.type) {
      case 'goblin': {
        const slots = g.meleeSlots();
        if (d > 5) go(sp);
        else if (ready && slots) {
          if (d > 2.1) go(sp * 1.1);
          else if (facing) {
            if (Math.random() < 0.3) this.melee('thrust', 0.95, 0.56, 2.9, 1.4, this.def.dmg * 1.3, { move: (k, mdt) => { if (k > 0.45 && k < 0.6 && this.distTo(p.pos) > 1.2) g.world.moveCharacter(this.ch, this.pos, this.forward.x * 9 * mdt, 0, this.forward.z * 9 * mdt); } });
            else this.melee(Math.random() < 0.5 ? 'slashR' : 'slashL', 0.85, 0.52, 2.3, 2.2, this.def.dmg);
          }
        } else {
          go(d > 4 ? sp * 0.4 : d < 3 ? -sp * 0.45 : 0);
          side(sp * 0.45);
        }
        break;
      }
      case 'knight': {
        this.special -= dt;
        if (ready && d > 6 && d < 12 && this.special <= 0 && facing) {
          this.special = 7;
          this.dash(9, 'thrustBig', 1.6, this.def.dmg, 0x7fa0ff);
        } else if (ready && d < 3.4 && g.meleeSlots()) {
          if (Math.random() < 0.55) this.melee('slashR', 1.3, 0.6, 3.5, 2.4, this.def.dmg);
          else this.melee('overhead', 1.55, 0.66, 3.7, 1.2, this.def.dmg * 1.4, { armor: true, events: [
            [0.05, () => { this.tele('sector', this.pos.x, this.pos.z, 3.9, 1.55 * 0.6, { yaw: this.yaw, arc: 1.3 }); }],
            [0.66, () => { this.strikeArc(3.9, 1.3, this.def.dmg * 1.4, true); const c = this.pos.clone().addScaledVector(this.forward, 2.2); g.fx.crack(c, 3.5); g.fx.dust(c, 14, 2); audio.play('hit_heavy'); g.shake(0.2); }],
          ] }, true);
        } else if (d > 2.6) go(sp);
        else side(sp * 0.3);
        break;
      }
      case 'assassin': {
        this.special -= dt;
        if (ready && this.special <= 0 && d < 20) {
          this.special = 4.5 + Math.random() * 2;
          // blink behind the player and strike
          const bx = p.pos.x - Math.sin(p.yaw) * 2.2, bz = p.pos.z - Math.cos(p.yaw) * 2.2;
          this.teleport(bx, bz);
          this.melee('cross', 0.95, 0.56, 3, 2.4, this.def.dmg * 1.35);
        } else if (ready && d < 2.8 && facing && g.meleeSlots()) {
          this.melee('stabR', 0.6, 0.5, 2.7, 1.8, this.def.dmg * 0.8, { cooldown: 0.05 });
          if (Math.random() < 0.5) this.cooldown = 0;
        } else if (ready && d > 2.4) go(sp);
        else {
          go(d < 6 ? -sp * 0.55 : d > 8 ? sp * 0.6 : 0);
          side(sp * 0.7);
        }
        break;
      }
      case 'mage': {
        if (d < 4.5 && this.blinkCd <= 0) {
          this.blinkCd = 6;
          const a = toYaw + Math.PI + (Math.random() - 0.5) * 2;
          this.teleport(this.pos.x + Math.sin(a) * 10, this.pos.z + Math.cos(a) * 10);
        } else if (ready && d < 24 && facing) {
          if (Math.random() < 0.38) this.firePillar();
          else this.fireball();
        } else if (d > 15) go(sp);
        else if (d < 9) go(-sp * 0.8);
        else side(sp * 0.6);
        break;
      }
      case 'golem': {
        this.special -= dt;
        if (ready && d < 5.6 && facing) {
          if (Math.random() < 0.55) this.golemSlam();
          else this.golemSweep();
        } else if (ready && d > 9 && this.special <= 0) {
          this.special = 7;
          this.rockThrow();
        } else if (d > 4) go(sp);
        break;
      }
      case 'boss':
        this.bossThink(dt, d, facing, go);
        break;
    }
    return { mx, mz };
  }

  /* ------------------------------------------------ boss */

  private bossThink(dt: number, d: number, facing: boolean, go: (s: number) => void) {
    const sp = this.def.speed * (1 + (this.phase - 1) * 0.25);
    this.special -= dt;
    if (this.cooldown > 0 || this.g.player.state === 'dead') {
      if (d > 5.5) go(sp);
      return;
    }
    const options: [string, number][] = [];
    if (d < 8) options.push(['cleave', 4], ['slam', 3]);
    else options.push(['orbs', 4], ['slam', 1]);
    if (this.phase >= 2) options.push(['charge', d > 7 ? 4 : 1]);
    if (this.phase >= 3) options.push(['meteors', 3]);
    if (this.special <= 0) options.push(['nova', 5]);
    options.push(['orbs', 1]);
    const minions = this.g.enemies.filter((e) => !e.dead && e !== this).length;
    if (minions < 2) options.push(['summon', this.hp < this.maxHp * 0.9 ? 2.5 : 0.3]);
    const pool = options.filter((o) => o[0] !== this.last);
    let total = pool.reduce((s, o) => s + o[1], 0) * Math.random();
    let pick = pool[0][0];
    for (const [name, w] of pool) {
      total -= w;
      if (total <= 0) { pick = name; break; }
    }
    if ((pick === 'cleave' && !facing)) { go(sp * 0.3); return; }
    this.last = pick;
    this.bossAttack(pick);
  }

  bossAttack(name: string) {
    const g = this.g;
    const fast = 1 - (this.phase - 1) * 0.16;
    const cd = [1.5, 1.0, 0.55][this.phase - 1];
    if (name === 'cleave') {
      const dur = 1.55 * fast;
      const second = this.phase >= 2;
      this.begin({
        anim: 'gsR', dur, strike: 0.62, track: 0.4, cooldown: second ? 0.05 : cd,
        events: [
          [0.02, () => { this.tele('sector', this.pos.x, this.pos.z, 8.5, dur * 0.6, { yaw: this.yaw, arc: 3 }); }],
          [0.62, () => {
            this.strikeArc(8.5, 3, this.def.dmg, true);
            g.fx.arc(this.chest().setY(1.6), this.yaw, 8.5, 0xff2a6d, { arc: 3, dur: 0.35 });
            g.fx.dust(this.pos.clone().addScaledVector(this.forward, 4), 24, 6);
            g.shake(0.3);
            audio.play('swing_heavy');
            if (second && Math.random() < 0.6) g.after(0.4, () => { if (!this.dead && !this.action && this.staggerT <= 0) this.bossAttack('cleave2'); });
          }],
        ],
      });
    } else if (name === 'cleave2') {
      const dur = 1.1 * fast;
      this.begin({
        anim: 'gsL', dur, strike: 0.6, track: 0.45, cooldown: cd,
        events: [
          [0.02, () => { this.tele('sector', this.pos.x, this.pos.z, 8.5, dur * 0.58, { yaw: this.yaw, arc: 3 }); }],
          [0.6, () => { this.strikeArc(8.5, 3, this.def.dmg, true); g.fx.arc(this.chest().setY(1.6), this.yaw, 8.5, 0xa040ff, { arc: 3, dur: 0.35, dir: -1 }); audio.play('swing_heavy'); g.shake(0.25); }],
        ],
      });
    } else if (name === 'slam') {
      const dur = 2.0 * fast;
      this.begin({
        anim: 'gsLeap', dur, strike: 0.66, track: 0.4, cooldown: cd + 0.3,
        events: [
          [0.02, () => { this.tele('circle', this.pos.x, this.pos.z, 6, dur * 0.64); g.banner('GROUND SLAM', 'Jump over the shockwave!', true); audio.play('warning'); }],
          [0.66, () => {
            this.blast(this.pos.clone(), 6, this.def.dmg * 1.3, 0xff2a6d);
            g.fx.crack(this.pos, 13, 0xff2a6d);
            g.world.spawnDebris(this.pos, 14, 0x4a3060, 10, 0.5);
            g.shockwave(this.pos.clone(), 24, 15, this.def.dmg * 0.9, 0xff2a6d);
            if (this.phase >= 3) g.after(0.55, () => !this.dead && g.shockwave(this.pos.clone(), 24, 17, this.def.dmg * 0.8, 0xa040ff));
            g.shake(0.65);
            audio.play('bigboom');
          }],
        ],
      });
    } else if (name === 'orbs') {
      const dur = 1.6 * fast;
      const n = 3 + this.phase * 2;
      this.begin({
        anim: 'skyCast', dur, strike: 0.55, track: 0.9, cooldown: cd,
        events: [[0.55, () => {
          audio.play('enemy_shot');
          audio.play('void');
          for (let i = 0; i < n; i++) {
            g.after(i * 0.11, () => {
              if (this.dead) return;
              const a = this.yaw + (i - (n - 1) / 2) * 0.42;
              const from = this.pos.clone();
              from.y = 4.2;
              from.x += Math.sin(a) * 2;
              from.z += Math.cos(a) * 2;
              const v = new THREE.Vector3(Math.sin(a) * 11, 0.6, Math.cos(a) * 11);
              g.enemyShot(from, v, this.def.dmg * 0.6, 0xc040ff, 0.55, 1.7);
              audio.play('swing_magic');
            });
          }
        }]],
      });
    } else if (name === 'nova') {
      this.special = 16 - this.phase * 2;
      const dur = 3.1 * fast;
      const c = this.pos.clone();
      this.begin({
        anim: 'storm', dur, strike: 0.8, track: 0, cooldown: cd + 0.6, spin: true,
        events: [
          [0.01, () => { this.tele('circle', c.x, c.z, 14, dur * 0.79); g.banner('⚠ ABYSSAL ERUPTION', 'Get out of the circle or dodge the blast!', true); audio.play('warning'); audio.play('void'); }],
          [0.4, () => audio.play('warning')],
          [0.8, () => {
            this.blast(c, 14, this.def.dmg * 2, 0xa040ff);
            g.fx.dome(c, 14, 0xff2a6d, 0.8);
            g.fx.pillar(c, 6, 18, 0xa040ff, 1);
            g.flashScreen(0xc060ff, 0.5);
            g.shake(0.8);
            audio.play('bigboom');
          }],
        ],
        move: () => {
          const a = Math.random() * 6.28, r = 4 + Math.random() * 10;
          g.fx.emit({ x: c.x + Math.cos(a) * r, y: 0.2, z: c.z + Math.sin(a) * r, vx: -Math.cos(a) * r * 0.8, vy: 3, vz: -Math.sin(a) * r * 0.8, color: new THREE.Color(0xc040ff), size: 0.22, life: 0.6, stretch: 0.06 });
        },
      });
    } else if (name === 'summon') {
      this.begin({
        anim: 'groundCast', dur: 1.5, strike: 0.6, track: 0.5, cooldown: cd,
        events: [[0.6, () => {
          audio.play('boss_roar');
          const kinds: EnemyType[] = this.phase === 1 ? ['goblin', 'goblin', 'goblin'] : this.phase === 2 ? ['assassin', 'goblin', 'goblin'] : ['assassin', 'mage', 'goblin'];
          kinds.forEach((k, i) => {
            const a = this.yaw + Math.PI / 2 + (i * Math.PI) / 2;
            g.spawnEnemy(k, this.pos.x + Math.sin(a) * 6, this.pos.z + Math.cos(a) * 6, true);
          });
          g.banner('THE ABYSS ANSWERS', 'Minions summoned');
        }]],
      });
    } else if (name === 'charge') {
      this.dash(20, 'thrustBig', 1.7 * fast, this.def.dmg * 1.2, 0xff2a6d);
      if (this.action) (this.action as Action).cooldown = cd;
    } else if (name === 'meteors') {
      const dur = 2.2;
      this.begin({
        anim: 'skyCast', dur, strike: 0.4, track: 0.8, cooldown: cd,
        events: [[0.3, () => {
          g.banner('⚠ DARK METEORS', 'Keep moving!', true);
          audio.play('warning');
          for (let i = 0; i < 9; i++) {
            g.after(i * 0.2, () => {
              if (this.dead) return;
              const pp = g.player.pos;
              const t = new THREE.Vector3(pp.x + (i % 3 === 0 ? 0 : (Math.random() - 0.5) * 12), 0, pp.z + (i % 3 === 0 ? 0 : (Math.random() - 0.5) * 12));
              this.tele('circle', t.x, t.z, 2.8, 1.0, { color: 0xc040ff });
              const from = t.clone().add(new THREE.Vector3(-6, 20, -4));
              g.lobRock(from, t, 1.0, this.def.dmg, 0xc040ff, true);
            });
          }
        }]],
      });
    }
  }

  private phaseShift() {
    const g = this.g;
    this.phase++;
    this.cancel();
    this.staggerT = 0;
    this.frozenT = 0;
    if (this.iceMesh) this.iceMesh.visible = false;
    this.invuln = 2;
    this.cooldown = 2.1;
    this.special = 2;
    this.begin({ anim: 'skyCast', dur: 2, strike: 0.45, track: 1, cooldown: 0.3, armor: true, events: [[0.45, () => {
      g.fx.dome(this.pos.clone(), 11, 0xff2a6d, 0.8);
      g.fx.pillar(this.pos, 3, 20, 0xff2a6d, 1.2);
      g.fx.crack(this.pos, 12, 0xff2a6d);
      const p = g.player;
      if (this.distTo(p.pos) < 11) p.hurt(8, this.pos, true);
      g.flashScreen(0xff2a6d, 0.4);
      g.shake(0.7);
      audio.play('bigboom');
    }]] });
    audio.play('boss_roar');
    g.banner(this.phase === 2 ? 'THE OVERLORD IS ENRAGED' : 'FINAL FORM: ABYSS UNLEASHED', `Phase ${this.phase}`, true);
    g.slowmo(0.7, 0.35);
  }

  /* ------------------------------------------------ frame */

  update(dt: number) {
    const g = this.g;
    this.time += dt;
    if (this.dead) {
      this.updateDeath(dt);
      return;
    }
    if (this.spawnT > 0) {
      this.spawnT -= dt;
      const k = 1 - Math.max(0, this.spawnT) / 0.7;
      this.rig.root.scale.setScalar(Math.max(0.01, k < 0.8 ? (k / 0.8) * 1.12 : 1.12 - ((k - 0.8) / 0.2) * 0.12));
      this.rig.root.position.copy(this.pos);
      this.rig.root.rotation.y = this.yaw;
      applyPose(this.rig, locomotion(STANCE[6], 0, 0, 0, this.time), dt, 30);
      return;
    }
    this.rig.root.scale.setScalar(1);
    const p = g.player;
    const d = this.distTo(p.pos);
    this.invuln = Math.max(0, this.invuln - dt);
    this.flashT -= dt;
    this.hitShake = Math.max(0, this.hitShake - dt);
    this.stagBar -= dt;
    if (this.stagBar <= 0) this.poise = Math.min(this.def.poise, this.poise + this.def.poise * dt * 0.5);

    if (this.type === 'boss' && this.phase < 3 && this.hp < this.maxHp * (this.phase === 1 ? 0.66 : 0.33)) this.phaseShift();

    if (this.burnT > 0) {
      this.burnT -= dt;
      this.burnTick -= dt;
      if (Math.random() < 0.4) {
        g.fx.emit({ x: this.pos.x + (Math.random() - 0.5) * this.def.radius, y: this.pos.y + Math.random() * this.def.height * 0.8, z: this.pos.z + (Math.random() - 0.5) * this.def.radius, vy: 2, color: new THREE.Color(0xff6a1a), size: 0.25, life: 0.35 });
      }
      if (this.burnTick <= 0) {
        this.burnTick = 0.5;
        g.damageEnemy(this, { dmg: 6, knock: 0, poise: 0, kind: 'dot', color: 0xff7a2a, from: this.pos });
        if (this.dead) return;
      }
    }

    let pose: Pose;
    let rate = 14;
    let mx = 0, mz = 0;
    const stance = this.type === 'golem' ? { ar: [0, 0, -0.35] as [number, number, number], al: [0, 0, 0.35] as [number, number, number], fr: [-0.3, 0, 0] as [number, number, number], fl: [-0.3, 0, 0] as [number, number, number], torso: [0.2, 0, 0] as [number, number, number] }
      : STANCE[this.type === 'assassin' ? 1 : this.type === 'mage' ? 5 : this.type === 'knight' ? 6 : this.type === 'boss' ? 2 : 0];

    if (this.frozenT > 0) {
      this.frozenT -= dt;
      pose = null as unknown as Pose;
      if (this.frozenT <= 0) {
        if (this.iceMesh) this.iceMesh.visible = false;
        g.fx.sparks(this.chest(), 0x9fe8ff, 20, 0.8);
        g.world.spawnDebris(this.chest(), 4, 0xbfefff, 4, 0.2);
      }
    } else if (this.staggerT > 0) {
      this.staggerT -= dt;
      this.t += dt;
      pose = sampleClip('hit', Math.min(0.6, this.t * 2), stance);
      if (this.staggerT > 1) {
        pose = { ...pose, torso: [0.55, Math.sin(this.time * 3) * 0.1, 0], head: [0.4, 0, 0], y: -0.3, ll: [-0.8, 0, 0], sl: [1.2, 0, 0] };
        if (Math.random() < 0.15) g.fx.emit({ x: this.pos.x + (Math.random() - 0.5), y: this.def.height, z: this.pos.z + (Math.random() - 0.5), vy: 1, color: new THREE.Color(0xffe070), size: 0.18, life: 0.5 });
      }
      rate = 24;
    } else if (this.action) {
      const a = this.action;
      this.t += dt;
      const k = this.t / a.dur;
      if (k < a.track) this.yaw += angleDiff(Math.atan2(p.pos.x - this.pos.x, p.pos.z - this.pos.z), this.yaw) * (1 - Math.exp(-7 * dt));
      while (this.fired < a.events.length && k >= a.events[this.fired][0]) {
        a.events[this.fired++][1]();
        if (this.action !== a) break;
      }
      a.move?.(k, dt);
      // remap: slow wind-up, short hold, snap on strike
      const s = a.strike;
      const hold = s * 0.72;
      const c = a.spin ? k : k < hold ? (k / hold) * 0.3 : k < s ? 0.3 + Math.pow((k - hold) / (s - hold), 3) * 0.22 : 0.52 + ((k - s) / (1 - s)) * 0.48;
      pose = sampleClip(a.anim, Math.min(1, c), stance);
      pose.cape = [0.6 + Math.sin(this.time * 9) * 0.15, 0, 0];
      rate = 22;
      if (k >= 1 && this.action === a) {
        this.action = null;
        this.teles.length = 0;
        this.cooldown = a.cooldown;
      }
    } else {
      this.cooldown -= dt;
      this.blinkCd -= dt;
      if (this.dodgeT > 0) {
        this.dodgeT -= dt;
        mx = this.dodgeDir.x * 13;
        mz = this.dodgeDir.z * 13;
        this.yaw = Math.atan2(p.pos.x - this.pos.x, p.pos.z - this.pos.z);
      } else if (this.aggro) {
        const m = this.think(dt, d);
        mx = m.mx;
        mz = m.mz;
      } else {
        this.aggroT -= dt;
        if (d < 22 || this.aggroT <= 0) {
          this.aggro = true;
          g.fx.flash(this.chest().add(new THREE.Vector3(0, this.def.height * 0.6, 0)), 0xffe040, 0.9, 0.35);
        }
      }
      const speed = Math.hypot(mx, mz);
      this.moveAmt += ((speed > 0.3 ? Math.min(1, speed / 3) : 0) - this.moveAmt) * (1 - Math.exp(-9 * dt));
      this.walk += dt * (2 + speed * (this.type === 'golem' || this.type === 'boss' ? 0.8 : 1.5));
      pose = locomotion(stance, this.walk, this.moveAmt, speed > 5.5 ? 1 : 0, this.time);
      if (this.dodgeT > 0) pose = { ...pose, torso: [-0.3, 0, 0], ll: [-0.8, 0, 0], sl: [1.4, 0, 0], y: 0.15 };
      if (this.type === 'knight' && this.aggro) pose = { ...pose, al: [-0.9, -0.55, 0], fl: [-0.6, 0, 0], wl: [1.5, 0.55, 0] };
      if (this.type === 'goblin') pose.torso = [(pose.torso?.[0] ?? 0) + 0.2, pose.torso?.[1] ?? 0, 0];
      if (this.type === 'golem' && this.moveAmt > 0.5 && Math.abs(Math.sin(this.walk)) > 0.98 && d < 22) g.shake(0.06);
    }

    // separation
    for (const o of g.enemies) {
      if (o === this || o.dead) continue;
      const dx = this.pos.x - o.pos.x, dz = this.pos.z - o.pos.z;
      const dd = Math.hypot(dx, dz);
      const min = this.def.radius + o.def.radius + 0.15;
      if (dd < min && dd > 0.001) {
        const push = ((min - dd) / min) * 6 * (o.def.weight / (o.def.weight + this.def.weight));
        mx += (dx / dd) * push;
        mz += (dz / dd) * push;
      }
    }
    {
      const dx = this.pos.x - p.pos.x, dz = this.pos.z - p.pos.z;
      const dd = Math.hypot(dx, dz);
      const min = this.def.radius + 0.5;
      if (dd < min && dd > 0.001 && p.pos.y < this.def.height && p.state !== 'dodge') {
        mx += (dx / dd) * (min - dd) * 14;
        mz += (dz / dd) * (min - dd) * 14;
      }
    }

    if (dt > 0) {
      g.world.moveCharacter(this.ch, this.pos, (mx + this.knock.x * 2) * dt, 0, (mz + this.knock.z * 2) * dt);
      this.knock.multiplyScalar(Math.exp(-7 * dt));
      this.vy -= 22 * dt;
      this.pos.y = Math.max(0, this.pos.y + this.vy * dt);
      if (this.pos.y === 0) this.vy = 0;
    }

    this.rig.root.position.copy(this.pos);
    if (this.hitShake > 0) {
      this.rig.root.position.x += (Math.random() - 0.5) * this.hitShake;
      this.rig.root.position.z += (Math.random() - 0.5) * this.hitShake;
    }
    this.rig.root.rotation.y = this.yaw;
    if (pose) applyPose(this.rig, pose, dt, rate);

    const e = this.rig.mat.emissive;
    if (this.flashT > 0) e.setRGB(0.55, 0.5, 0.5);
    else if (this.frozenT > 0) e.setRGB(0.08, 0.35, 0.6);
    else if (this.invuln > 0) e.setRGB(0.5 + Math.sin(this.time * 20) * 0.3, 0.05, 0.2);
    else if (this.burnT > 0) e.setRGB(0.25, 0.06, 0);
    else if (this.action && this.t / this.action.dur < this.action.strike) {
      const k = this.t / this.action.dur / this.action.strike;
      e.setRGB(k * k * (this.type === 'boss' ? 0.22 : 0.45), 0, 0);
    } else e.setRGB(this.phase === 3 ? 0.06 : 0, 0, 0);
    if (this.type === 'boss' && this.phase > 1 && Math.random() < 0.25 * this.phase) {
      g.fx.emit({ x: this.pos.x + (Math.random() - 0.5) * 3, y: Math.random() * 5, z: this.pos.z + (Math.random() - 0.5) * 3, vy: 3, color: new THREE.Color(this.phase === 3 ? 0xff2a4a : 0xa040ff), size: 0.3, life: 0.6 });
    }
  }

  private updateDeath(dt: number) {
    const g = this.g;
    this.deathT += dt;
    const t = this.deathT;
    const root = this.rig.root;
    this.rig.mat.emissive.setScalar(t < 0.12 ? 0.7 : 0);
    if (dt > 0) {
      this.pos.x += this.knock.x * dt;
      this.pos.z += this.knock.z * dt;
      this.knock.multiplyScalar(Math.exp(-3 * dt));
      this.vy -= (this.type === 'mage' ? 0.5 : 22) * dt;
      this.pos.y = Math.max(0, this.pos.y + this.vy * dt);
      const r = Math.hypot(this.pos.x, this.pos.z);
      if (r > 45) this.pos.multiplyScalar(45 / r);
    }
    root.position.copy(this.pos);
    const col = this.def.color;
    const end = () => {
      g.fx.burst(this.chest(), col, 44, 10, { size: 0.26, life: 0.7, gravity: 7, up: 2 });
      g.fx.burst(this.chest(), 0xffffff, 12, 7, { size: 0.12, life: 0.4, stretch: 0.05 });
      g.fx.ring(this.pos, 2.6, col, 0.4);
      this.removed = true;
    };
    let pose: Pose = sampleClip('death', Math.min(1, t / 0.8), {});
    switch (this.type) {
      case 'goblin':
        pose = { pitch: -t * 13, ar: [-2.5, 0, -0.8], al: [-2.5, 0, 0.8], ll: [-0.8, 0, 0.3], lr: [0.5, 0, -0.3] };
        if (t > 0.65) end();
        break;
      case 'knight':
        pose = t < 0.8
          ? { y: -0.5, sl: [1.9, 0, 0], sr: [1.9, 0, 0], ll: [-0.2, 0, 0], torso: [0.3, 0, 0], head: [0.5, 0, 0], ar: [-0.2, 0, -0.4], al: [-0.2, 0, 0.4] }
          : { pitch: Math.PI / 2, y: -0.8, head: [0.2, 0, 0], ar: [-2.6, 0, -0.5], al: [-2.6, 0, 0.5] };
        if (t > 1.6) end();
        break;
      case 'assassin':
        root.scale.set(Math.max(0.05, 1 - t * 0.8), Math.max(0.05, 1 - t * 0.9), Math.max(0.05, 1 - t * 0.8));
        root.rotation.y += dt * 14;
        pose = { torso: [0.6, 0, 0], ar: [-1, 0, -1.4], al: [-1, 0, 1.4], y: -0.3 };
        g.fx.smoke({ x: this.pos.x + (Math.random() - 0.5), y: Math.random() * 1.4, z: this.pos.z + (Math.random() - 0.5), vy: 1.6, color: new THREE.Color(0x5a2a90), size: 0.7, life: 0.6, grow: 2, alpha: 0.6 });
        if (t > 0.95) end();
        break;
      case 'mage':
        root.rotation.y += dt * (2 + t * 14);
        pose = { torso: [-0.5, 0, 0], head: [-0.6, 0, 0], ar: [-0.3, 0, -2.2], al: [-0.3, 0, 2.2] };
        for (let i = 0; i < 3; i++) g.fx.emit({ x: this.pos.x + (Math.random() - 0.5) * 0.9, y: this.pos.y + Math.random() * 1.8, z: this.pos.z + (Math.random() - 0.5) * 0.9, vy: 2.5, color: new THREE.Color(Math.random() < 0.5 ? 0xff5a10 : 0xffb030), size: 0.35, life: 0.4 });
        if (t > 1.1) {
          end();
          g.fx.dome(this.chest(), 2.5, 0xff6a1a, 0.4, true);
          audio.play('fire');
        }
        break;
      case 'golem':
        pose = { torso: [0.6 + Math.sin(t * 40) * 0.05, 0, Math.sin(t * 33) * 0.06], head: [0.4, 0, 0], y: -Math.min(0.9, t * 0.7), ll: [-0.9, 0, 0], sl: [1.6, 0, 0], lr: [-0.2, 0, 0], sr: [1.5, 0, 0] };
        if (Math.random() < 0.2) g.world.spawnDebris(this.chest(), 1, 0x6e6680, 3, 0.4);
        if (t > 1.3) {
          end();
          g.world.spawnDebris(this.chest(), 22, 0x6e6680, 9, 0.7);
          g.world.spawnDebris(this.chest(), 6, 0x4dffd0, 11, 0.3);
          g.fx.dust(this.pos, 30, 5);
          g.fx.dome(this.chest(), 5, 0x5effc8, 0.6, true);
          g.fx.crack(this.pos, 8);
          g.shake(0.45);
          audio.play('explosion');
        }
        break;
      case 'boss':
        pose = t < 3
          ? { torso: [-0.45 + Math.sin(t * 24) * 0.08, Math.sin(t * 17) * 0.12, 0], head: [-0.6, 0, 0], ar: [-0.4, 0, -1.6], al: [-0.4, 0, 1.6], y: -0.2 }
          : { y: -0.8, sl: [1.9, 0, 0], sr: [1.9, 0, 0], torso: [0.7, 0, 0], head: [0.6, 0, 0], ar: [0, 0, -0.5], al: [0, 0, 0.5] };
        if (t < 3.6 && Math.floor(t / 0.28) !== Math.floor((t - dt) / 0.28)) {
          const c = this.chest().add(new THREE.Vector3((Math.random() - 0.5) * 4, (Math.random() - 0.5) * 4, (Math.random() - 0.5) * 4));
          g.fx.dome(c, 2.5, Math.random() < 0.5 ? 0xff2a6d : 0xa040ff, 0.4, true);
          g.fx.sparks(c, 0xff80b0, 30, 1.4);
          g.fx.bolt(c, c.clone().add(new THREE.Vector3((Math.random() - 0.5) * 8, 6, (Math.random() - 0.5) * 8)), 0xff60a0, 0.25, 0.14);
          g.shake(0.25);
          audio.play('explosion');
        }
        if (t > 4.3) {
          end();
          g.fx.pillar(this.pos, 4, 40, 0xffffff, 1.6);
          g.fx.pillar(this.pos, 7, 25, 0xc060ff, 1.8);
          g.fx.dome(this.pos.clone(), 18, 0xff70b0, 1.2);
          g.fx.burst(this.chest(), 0xffd0e8, 240, 24, { size: 0.35, life: 1.6, gravity: 6, drag: 1.2 });
          g.world.spawnDebris(this.chest(), 30, 0x3a2250, 12, 0.7);
          g.flashScreen(0xffffff, 0.9);
          g.shake(1);
          audio.play('bigboom');
        }
        break;
    }
    applyPose(this.rig, pose, dt, 20);
  }

  dispose() {
    if (!this.dead) this.g.world.removeCharacter(this.ch);
    for (const t of this.teles) t.dead = true;
    this.g.scene.remove(this.rig.root);
    this.rig.mat.dispose();
    if (this.iceMesh) {
      this.iceMesh.geometry.dispose();
      (this.iceMesh.material as THREE.Material).dispose();
    }
  }
}
