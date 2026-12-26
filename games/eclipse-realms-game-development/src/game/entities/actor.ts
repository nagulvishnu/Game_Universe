import * as THREE from 'three';
import type { Rig, Pose } from '../models/humanoid';
import type { Element } from '../types';
import type { VFX } from '../systems/vfx';
import type { AudioEngine } from '../core/audio';
import type { Physics } from '../world/physics';

export interface HurtOpts { knock?: number; unblockable?: boolean; dot?: boolean; attacker?: Actor; element?: Element }

export interface Telegraph {
  kind: 'circle' | 'cone' | 'line';
  x: number; z: number; y?: number;
  r: number; // radius / length
  yaw?: number;
  width?: number; // line width or cone angle
  dur: number;
  color?: number;
  owner?: Actor;
  onFire: (inside: boolean) => void;
}

export interface Projectile {
  x: number; y: number; z: number; dx: number; dy: number; dz: number;
  speed: number; damage: number; friendly: boolean; element?: Element; color: number;
  radius?: number; life?: number; pierce?: boolean; aoe?: number; heavy?: boolean; stagger?: number; kind?: 'arrow' | 'bullet' | 'orb' | 'bolt' | 'wave';
}

export interface Zone {
  x: number; z: number; r: number; dur: number; interval: number; damage: number; friendly: boolean; element?: Element; color: number;
  pull?: number; delay?: number; owner?: Actor; grow?: number; // expanding shockwave speed
}

export interface Host {
  player: { pos: THREE.Vector3; yaw: number; alive: boolean; airborne: boolean; velocity: THREE.Vector3 };
  actors: Actor[];
  vfx: VFX;
  audio: AudioEngine;
  phys: Physics;
  time: number;
  noiseAt: { x: number; z: number; t: number };
  isNight(): boolean;
  weatherNow(): string;
  ground(x: number, z: number, y: number): number;
  hurtPlayer(amount: number, from: THREE.Vector3, opts?: HurtOpts): boolean;
  hurtActor(a: Actor, amount: number, from: THREE.Vector3, element?: Element): void;
  shoot(p: Projectile): void;
  zone(z: Zone): void;
  telegraph(t: Telegraph): void;
  cancelTelegraphs(owner: Actor): void;
  shake(a: number): void;
  spawnCreature(id: string, x: number, z: number, opts?: { aggro?: boolean; rare?: boolean }): Actor | null;
  addActor(a: Actor): void;
  safeSpots(boss: Actor): { x: number; z: number }[];
  arenaMood(color: number | null): void;
  message(text: string): void;
  playerPush(dx: number, dz: number): void;
  playerLaunch(): void;
  playerChill(): void;
  inSanctuary(x: number, z: number): boolean;
}

export abstract class Actor {
  pos = new THREE.Vector3();
  yaw = 0;
  knock = new THREE.Vector3();
  hp = 1;
  maxHp = 1;
  radius = 0.6;
  height = 1.6;
  alive = true;
  remove = false;
  targetable = true;
  tagged = false; // damaged by the player, so later burn kills still count
  weak?: Element;
  resist?: Element;
  corrupted = false;
  name = '';
  level = 1;
  flash = 0;
  deadT = 0;
  poise = 0;
  poiseMax = 30;
  staggerT = 0;
  st = { burn: 0, burnDps: 0, frozen: 0, wet: 0, stun: 0, confuse: 0, weaken: 0, reactCd: 0 };
  rig: Rig;
  anim: Pose['action'] = 'idle';
  animPhase = 0;
  moveSpeed = 0;

  constructor(rig: Rig) { this.rig = rig; }

  get disabled() { return this.st.frozen > 0 || this.st.stun > 0 || this.staggerT > 0; }

  tickStatus(g: Host, dt: number) {
    const s = this.st;
    if (s.burn > 0) {
      s.burn -= dt;
      this.hp -= s.burnDps * dt;
      if (Math.random() < dt * 14) g.vfx.burst(this.center(), 0xff7a22, 2, 1.5, 0.3, 0.5, 3, this.radius);
      if (this.hp <= 0 && this.alive) g.hurtActor(this, 1, this.pos);
    }
    if (s.frozen > 0) s.frozen -= dt;
    if (s.wet > 0) s.wet -= dt;
    if (s.stun > 0) s.stun -= dt;
    if (s.confuse > 0) s.confuse -= dt;
    if (s.weaken > 0) s.weaken -= dt;
    if (s.reactCd > 0) s.reactCd -= dt;
    if (this.staggerT > 0) this.staggerT -= dt;
    else this.poise = Math.max(0, this.poise - dt * this.poiseMax * 0.08);
    this.flash = Math.max(0, this.flash - dt * 6);
  }

  center() { return new THREE.Vector3(this.pos.x, this.pos.y + this.height * 0.55, this.pos.z); }

  face(x: number, z: number, dt: number, rate = 10) {
    const want = Math.atan2(x - this.pos.x, z - this.pos.z);
    let d = want - this.yaw;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    this.yaw += d * Math.min(1, dt * rate);
  }

  distTo(x: number, z: number) { return Math.hypot(this.pos.x - x, this.pos.z - z); }

  sync(t: number, dt: number) {
    const r = this.rig;
    r.root.position.copy(this.pos);
    r.root.rotation.y = this.yaw;
    const frozen = this.st.frozen > 0;
    if (!frozen) r.animate({ t: t + this.radius * 7, dt, speed: this.moveSpeed, action: this.anim, phase: this.animPhase });
    const e = r.mat.emissive;
    if (this.flash > 0) e.setRGB(this.flash, this.flash, this.flash);
    else if (frozen) e.setRGB(0.1, 0.35, 0.55);
    else if (this.st.burn > 0) e.setRGB(0.3, 0.08, 0);
    else if (this.st.confuse > 0) e.setRGB(0.18, 0.03, 0.3);
    else if (this.st.wet > 0) e.setRGB(0, 0.05, 0.14);
    else this.baseEmissive(e);
  }

  protected baseEmissive(e: THREE.Color) { e.setRGB(0, 0, 0); }

  abstract update(g: Host, dt: number): void;
  onDamaged(_g: Host, _from: THREE.Vector3) {}
  onDeath(_g: Host) {}
}
