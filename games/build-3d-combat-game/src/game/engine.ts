import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { FX, Overlay, BarInfo } from './fx';
import { World, Breakable } from './world';
import { Player } from './player';
import { Enemy } from './enemy';
import { Projectiles } from './projectiles';
import { Input } from './input';
import { audio } from './audio';
import { ARENA_RADIUS, Attack, ENEMIES, EnemyType, SKILL_ORDER, SKILLS, WAVES, WEAPONS, xpForLevel, ZONES } from './data';
import { Mode, useApp, useHud, Settings } from '../store';

export interface Hit {
  dmg: number;
  knock: number;
  poise: number;
  kind: 'light' | 'heavy' | 'shot' | 'skill' | 'ult' | 'dot';
  color: number;
  from: THREE.Vector3;
  crit?: number;
  stop?: number;
  shake?: number;
  sfx?: string;
  status?: 'freeze' | 'burn';
  statusDur?: number;
  launch?: number;
  backstab?: boolean;
}

const angleDiff = (a: number, b: number) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

const FINAL_SHADER = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uFlash: { value: new THREE.Color(0xffffff) },
    uFlashA: { value: 0 },
    uHurt: { value: 0 },
    uChroma: { value: 0 },
    uSlow: { value: 0 },
    uLow: { value: 0 },
  },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse; uniform vec3 uFlash; uniform float uFlashA, uHurt, uChroma, uSlow, uLow;
    varying vec2 vUv;
    vec3 aces(vec3 x){ return clamp((x*(2.51*x+0.03))/(x*(2.43*x+0.59)+0.14), 0.0, 1.0); }
    void main(){
      vec2 d = vUv - 0.5;
      float r2 = dot(d,d);
      vec2 off = d * (uChroma * 0.009 + uSlow * 0.002);
      vec3 c = vec3(texture2D(tDiffuse, vUv + off).r, texture2D(tDiffuse, vUv).g, texture2D(tDiffuse, vUv - off).b);
      c = aces(c * 1.05);
      c = pow(c, vec3(1.0/2.2));
      float l = dot(c, vec3(0.299,0.587,0.114));
      c = mix(vec3(l), c, 1.16 - uSlow * 0.45);
      c = mix(c, c * vec3(0.8,0.85,1.25), uSlow * 0.6);
      c *= 1.0 - r2 * (0.55 + uSlow * 0.5);
      c = mix(c, vec3(0.75,0.0,0.08), clamp((uHurt + uLow) * r2 * 2.1, 0.0, 0.85));
      c += uFlash * uFlashA * 0.4;
      gl_FragColor = vec4(c, 1.0);
    }`,
};

export class Game {
  fx = new FX();
  world: World;
  input: Input;
  overlay: Overlay;
  projectiles: Projectiles;
  player: Player;
  enemies: Enemy[] = [];
  audio = audio;
  camYaw = Math.PI;
  camPitch = 0.3;
  camPull = 0;
  lockTarget: Enemy | null = null;
  enemyDmgMul = 1;
  hurtFlash = 0;

  private composer: EffectComposer;
  private bloom: UnrealBloomPass;
  private final: ShaderPass;
  private hitstopT = 0;
  private stopBudget = 0;
  private slowT = 0;
  private slowScale = 1;
  private trauma = 0;
  private flashA = 0;
  private chroma = 0;
  private time = 0;
  private gameTime = 0;
  private timers: { t: number; fn: () => void }[] = [];
  private shocks: { c: THREE.Vector3; r: number; max: number; speed: number; dmg: number; hit: boolean; mesh: THREE.Mesh }[] = [];
  private swingHits = new Set<string>();
  private hudT = 0;
  private camPos = new THREE.Vector3(0, 6, 20);
  private camTarget = new THREE.Vector3();
  private fov = 58;

  // run state
  private mode: Mode = 'campaign';
  private waveIndex = 0;
  private waveActive = false;
  private intermission = 0;
  private pendingSpawns = 0;
  private score = 0;
  private kills = 0;
  private combo = 0;
  private maxCombo = 0;
  private comboT = 0;
  private runTime = 0;
  private runGold = 0;
  private endTimer = -1;
  private endKind: 'victory' | 'defeat' | null = null;
  private feedList: { id: number; text: string; color: string; t: number }[] = [];
  private bannerState: { id: number; title: string; sub: string; danger?: boolean; t: number } | null = null;
  private uid = 1;
  private lastZone = '';
  private inRun = false;
  private unsub: () => void;
  private perfectCd = 0;

  static async create(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, host: HTMLElement) {
    await RAPIER.init();
    return new Game(renderer, scene, camera, host);
  }

  private constructor(private renderer: THREE.WebGLRenderer, public scene: THREE.Scene, private camera: THREE.PerspectiveCamera, host: HTMLElement) {
    scene.fog = new THREE.FogExp2(0x4a2a58, 0.0085);
    scene.background = new THREE.Color(0x1a1030);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.world = new World();
    scene.add(this.world.group, this.fx.group);
    this.overlay = new Overlay(host);
    this.input = new Input(renderer.domElement);
    this.input.onEscape = () => this.togglePause();
    this.projectiles = new Projectiles(this);
    this.player = new Player(this);
    this.player.reset();

    const rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
    this.composer = new EffectComposer(renderer, rt);
    this.composer.addPass(new RenderPass(scene, camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(512, 512), 0.45, 0.45, 0.95);
    this.composer.addPass(this.bloom);
    this.final = new ShaderPass(FINAL_SHADER);
    this.composer.addPass(this.final);
    this.applySettings(useApp.getState().settings);
    this.unsub = useApp.subscribe((s, prev) => {
      if (s.settings !== prev.settings) this.applySettings(s.settings);
      if (s.save !== prev.save) this.player.refreshStats();
    });
  }

  applySettings(s: Settings) {
    audio.setVolumes(s.master, s.music, s.sfx);
    const pr = s.quality === 'high' ? Math.min(window.devicePixelRatio, 1.5) : s.quality === 'medium' ? Math.min(window.devicePixelRatio, 1.1) : 0.8;
    this.renderer.setPixelRatio(pr);
    this.composer.setPixelRatio(pr);
    this.bloom.enabled = s.quality !== 'low';
    const samples = s.quality === 'high' ? 4 : s.quality === 'medium' ? 2 : 0;
    for (const rt of [this.composer.renderTarget1, this.composer.renderTarget2]) {
      if (rt.samples !== samples) {
        rt.samples = samples;
        rt.dispose();
      }
    }
    this.world.setQuality(s.quality);
    this.fx.density = s.quality === 'high' ? 1 : s.quality === 'medium' ? 0.7 : 0.4;
    this.resize();
  }

  resize() {
    const el = this.renderer.domElement.parentElement;
    const w = el?.clientWidth || window.innerWidth, h = el?.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.composer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  /* ------------------------------------------------ flow */

  startRun(mode: Mode, fromWave = 0) {
    audio.init();
    this.clearBattle();
    this.mode = mode;
    useApp.setState({ mode, screen: 'playing', panel: 'none' });
    this.world.resetProps();
    this.player.equip(0, true);
    this.player.reset();
    this.camYaw = Math.PI;
    this.camPitch = 0.3;
    if (fromWave === 0) {
      this.score = 0;
      this.kills = 0;
      this.maxCombo = 0;
      this.runTime = 0;
      this.runGold = 0;
    }
    this.waveIndex = fromWave;
    this.waveActive = false;
    this.intermission = mode === 'campaign' ? 2.2 : 0;
    this.inRun = true;
    this.input.setEnabled(true);
    this.input.lock();
    if (mode === 'training') {
      this.player.ult = 100;
      this.banner('TRAINING GROUNDS', 'All skills unlocked · Z/X swap skills · N boss · M enemies');
      this.after(1.2, () => this.spawnTraining());
    } else this.banner(fromWave ? 'ONCE MORE' : 'THE ABYSS STIRS', 'Survive six waves and slay the Overlord');
  }

  retryWave() {
    this.startRun('campaign', this.waveIndex);
  }

  toMenu() {
    this.clearBattle();
    this.inRun = false;
    this.input.setEnabled(false);
    this.world.resetProps();
    this.player.reset();
    useApp.setState({ screen: 'menu', panel: 'none' });
  }

  togglePause() {
    const s = useApp.getState();
    if (s.screen === 'playing') {
      if (this.endKind) return;
      this.input.setEnabled(false);
      useApp.setState({ screen: 'paused', panel: 'none' });
      audio.play('ui');
    } else if (s.screen === 'paused') {
      if (s.panel !== 'none') useApp.setState({ panel: 'none' });
      else this.resume();
    } else if (s.panel !== 'none') useApp.setState({ panel: 'none' });
  }

  resume() {
    useApp.setState({ screen: 'playing', panel: 'none' });
    this.input.setEnabled(true);
    this.input.lock();
    audio.init();
  }

  private clearBattle() {
    for (const e of this.enemies) e.dispose();
    this.enemies = [];
    this.projectiles.clear();
    this.fx.clear();
    this.overlay.clear();
    for (const s of this.shocks) this.removeShock(s.mesh);
    this.shocks = [];
    this.timers = [];
    this.swingHits.clear();
    this.lockTarget = null;
    this.hitstopT = this.slowT = this.trauma = this.flashA = this.hurtFlash = this.chroma = 0;
    this.combo = 0;
    this.pendingSpawns = 0;
    this.endTimer = -1;
    this.endKind = null;
    this.camPull = 0;
    this.feedList = [];
    this.bannerState = null;
    this.lastZone = '';
    audio.intensity = 0;
    useHud.setState({ boss: null, feed: [], banner: null, combo: 0 });
  }

  /* ------------------------------------------------ waves */

  private startWave(i: number) {
    const w = WAVES[i];
    this.waveIndex = i;
    this.waveActive = true;
    const boss = w.spawns[0][0] === 'boss';
    this.banner(w.title, w.sub, boss);
    audio.play(boss ? 'boss_roar' : 'warning');
    useApp.getState().setSave({ bestWave: Math.max(useApp.getState().save.bestWave, i + 1) });
    let n = 0;
    for (const [type, count] of w.spawns) {
      const z = ZONES.find((q) => q.id === type)!;
      for (let k = 0; k < count; k++) {
        this.pendingSpawns++;
        this.after((boss ? 1.6 : 0.5) + n * 0.28, () => {
          this.pendingSpawns--;
          const spread = boss ? 0 : 4.5;
          const pull = boss ? 1 : 0.72;
          this.spawnEnemy(type, z.x * pull + (Math.random() - 0.5) * spread * 2, z.z * pull + (boss ? -10 : (Math.random() - 0.5) * spread * 2));
          if (boss) {
            this.shake(0.7);
            this.flashScreen(0xff2a6d, 0.3);
            audio.play('bigboom');
            audio.play('boss_roar');
          }
        });
        n++;
      }
    }
  }

  private spawnTraining() {
    const kinds: EnemyType[] = ['goblin', 'goblin', 'goblin', 'knight', 'assassin', 'mage', 'golem'];
    kinds.forEach((k, i) => {
      const a = Math.PI + (i - 3) * 0.36;
      const r = 11 + (i % 2) * 3;
      this.spawnEnemy(k, Math.sin(a) * r, Math.cos(a) * r + 6);
    });
  }

  spawnEnemy(type: EnemyType, x: number, z: number, minion = false) {
    const r = Math.hypot(x, z);
    if (r > ARENA_RADIUS - 3) {
      x *= (ARENA_RADIUS - 3) / r;
      z *= (ARENA_RADIUS - 3) / r;
    }
    const e = new Enemy(this, type, x, z, this.mode === 'campaign' && !minion ? 1 + this.waveIndex * 0.04 : 1);
    if (minion) e.aggro = true;
    this.enemies.push(e);
    const col = ENEMIES[type].color;
    const at = e.pos.clone();
    this.fx.pillar(at, ENEMIES[type].radius * 1.6, ENEMIES[type].height * 2.4, col, 0.8);
    this.fx.ring(at, ENEMIES[type].radius * 4, col, 0.6);
    this.fx.burst(at.clone().setY(0.5), col, 20, 6, { size: 0.22, life: 0.5, up: 3 });
  }

  meleeSlots() {
    let n = 0;
    for (const e of this.enemies) if (!e.dead && e.action?.melee) n++;
    return n < 3;
  }

  /* ------------------------------------------------ combat */

  after(delay: number, fn: () => void) {
    this.timers.push({ t: delay, fn });
  }

  shake(amount: number) {
    this.trauma = Math.min(1, Math.max(this.trauma, amount) + amount * 0.15);
  }

  hitstop(seconds: number) {
    // a budget stops rapid multi-hits from turning into a slideshow
    if (seconds <= 0 || this.stopBudget > 0.3) return;
    if (seconds > this.hitstopT) {
      this.stopBudget += seconds - this.hitstopT;
      this.hitstopT = seconds;
    }
  }

  slowmo(duration: number, scale: number) {
    this.slowT = Math.max(this.slowT, duration);
    this.slowScale = scale;
  }

  flashScreen(color: number, a: number) {
    if (a < this.flashA) return;
    (this.final.uniforms.uFlash.value as THREE.Color).setHex(color);
    this.flashA = a;
  }

  feed(text: string, color = '#ffffff') {
    this.feedList.push({ id: this.uid++, text, color, t: 3.2 });
    if (this.feedList.length > 5) this.feedList.shift();
  }

  banner(title: string, sub = '', danger = false) {
    this.bannerState = { id: this.uid++, title, sub, danger, t: danger ? 2.4 : 2.8 };
    useHud.setState({ banner: this.bannerState });
  }

  skillName(name: string, color: string) {
    this.overlay.text(this.player.chest().add(new THREE.Vector3(0, 2.5, 0)), name.toUpperCase(), 'skill');
    this.feed(name, color);
  }

  perfectDodge() {
    if (this.perfectCd > 0) return;
    this.perfectCd = 1.5;
    this.slowmo(0.55, 0.3);
    this.player.ult = Math.min(100, this.player.ult + 8);
    this.player.st = Math.min(this.player.maxSt, this.player.st + 20);
    this.overlay.text(this.player.chest().add(new THREE.Vector3(0, 1, 0)), 'PERFECT DODGE', 'skill');
    this.fx.ring(this.player.pos, 3, 0x88ddff, 0.4);
    audio.play('ready');
  }

  private levelMul() {
    return 1 + (useApp.getState().save.level - 1) * 0.045;
  }

  damageEnemy(e: Enemy, hit: Hit): boolean {
    if (e.dead || e.spawnT > 0) return false;
    const center = e.chest();
    if (e.invuln > 0) {
      if (hit.kind !== 'dot') this.overlay.text(center, 'IMMUNE', 'label dim');
      return false;
    }
    const save = useApp.getState().save;
    const fromX = e.pos.x - hit.from.x, fromZ = e.pos.z - hit.from.z;
    const len = Math.hypot(fromX, fromZ);
    const dirX = len > 0.01 ? fromX / len : Math.sin(this.player.yaw);
    const dirZ = len > 0.01 ? fromZ / len : Math.cos(this.player.yaw);
    const contact = center.clone();
    contact.x -= dirX * e.def.radius * 0.8;
    contact.z -= dirZ * e.def.radius * 0.8;

    let dmg = hit.dmg * this.levelMul();
    if (hit.kind === 'light' || hit.kind === 'heavy' || hit.kind === 'shot') dmg *= 1 + save.weaponLv[this.player.weapon] * 0.16;
    dmg *= 1 + Math.min(25, this.combo) * 0.01;

    if (e.guards(hit.from) && (hit.kind === 'light' || hit.kind === 'shot')) {
      e.receive(dmg * 0.12, { ...hit, poise: hit.poise * 0.35, knock: hit.knock * 0.2, status: undefined, launch: 0 }, dirX, dirZ);
      this.fx.sparks(contact, 0xfff0c0, 16, 0.9);
      this.overlay.text(center.setY(center.y + 0.8), 'BLOCK', 'label dim');
      this.hitstop(0.035);
      this.shake(0.08);
      audio.play('block');
      return false;
    }
    let guardBroken = false;
    if (e.guards(hit.from) && hit.kind === 'heavy') guardBroken = true;

    const crit = hit.kind !== 'dot' && Math.random() < (hit.crit ?? 0);
    if (crit) dmg *= 1.9;
    let back = false;
    if (hit.backstab && Math.cos(e.yaw) * dirZ + Math.sin(e.yaw) * dirX > 0.35) {
      back = true;
      dmg *= 1.8;
    }
    if (e.staggerT > 1) dmg *= 1.3;
    dmg = Math.max(1, Math.round(dmg * (0.9 + Math.random() * 0.2)));
    e.receive(dmg, guardBroken ? { ...hit, poise: 999 } : hit, dirX, dirZ);
    if (guardBroken) this.overlay.text(center.clone().setY(center.y + 1.1), 'GUARD BREAK', 'label');

    const settings = useApp.getState().settings;
    const textPos = e.pos.clone().setY(e.pos.y + e.def.height * 0.9);
    if (hit.kind === 'dot') {
      if (settings.numbers) this.overlay.text(textPos, String(dmg), 'dot');
      return true;
    }
    if (settings.numbers) this.overlay.text(textPos, crit ? `${dmg}!` : String(dmg), crit ? 'crit' : hit.kind === 'light' || hit.kind === 'shot' ? '' : 'big');
    if (back) this.overlay.text(textPos.clone().setY(textPos.y + 0.6), 'BACKSTAB', 'label');

    this.combo++;
    this.comboT = 3.2;
    this.maxCombo = Math.max(this.maxCombo, this.combo);
    if (hit.kind !== 'ult') this.player.ult = Math.min(100, this.player.ult + Math.min(dmg, 120) * 0.05);
    this.player.mp = Math.min(this.player.maxMp, this.player.mp + 0.9);

    const heavy = hit.kind !== 'light' && hit.kind !== 'shot';
    this.fx.sparks(contact, hit.color, heavy || crit ? 22 : 10, heavy ? 1.2 : 0.8);
    if (heavy || crit) {
      this.fx.ring(contact, 1.8, hit.color, 0.25, contact.y);
      this.fx.light(contact, hit.color, 2.4, 0.18);
    }
    if (hit.kind === 'light' || hit.kind === 'heavy') this.fx.arc(contact, Math.random() * 6.3, 1.5, 0xffffff, { arc: 1.3, tilt: (Math.random() - 0.5) * 2.6, dur: 0.16, inner: 0.82 });
    audio.play(hit.sfx ?? 'hit_blade');
    if (crit) {
      audio.play('crit');
      this.flashScreen(0xffffff, 0.16);
      this.chroma = Math.max(this.chroma, 0.6);
    }
    this.hitstop((hit.stop ?? 0.03) + (crit ? 0.045 : 0));
    this.shake((hit.shake ?? 0.1) * (crit ? 1.4 : 1));
    return true;
  }

  meleeHit(origin: THREE.Vector3, yaw: number, def: Attack, heavy: boolean, swingId: number) {
    const w = WEAPONS[this.player.weapon];
    let count = 0;
    const base: Hit = {
      dmg: def.dmg, knock: def.knock, poise: def.poise, kind: heavy ? 'heavy' : 'light', color: w.hex, from: origin.clone(),
      crit: w.crit, stop: def.stop, shake: def.shake, sfx: `hit_${w.sfx}`, backstab: this.player.weapon === 1,
      launch: def.kind === 'slam' ? 5 : 0,
    };
    const within = (x: number, z: number, radius: number) => {
      const dx = x - origin.x, dz = z - origin.z;
      const d = Math.hypot(dx, dz);
      if (d - radius > def.range) return false;
      if (def.arc >= 6 || d < radius + 0.6) return true;
      return Math.abs(angleDiff(Math.atan2(dx, dz), yaw)) <= def.arc / 2 + Math.atan2(radius, d);
    };
    for (const e of this.enemies) {
      if (e.dead || !within(e.pos.x, e.pos.z, e.def.radius) || origin.y > e.pos.y + e.def.height + 0.5) continue;
      const key = `${swingId}:${e.id}`;
      if (this.swingHits.has(key)) continue;
      this.swingHits.add(key);
      this.damageEnemy(e, base);
      count++;
    }
    if (this.swingHits.size > 600) this.swingHits.clear();
    for (const b of this.world.breakables) if (b.alive && within(b.x, b.z, b.r)) this.breakProp(b);
    // swinging through enemy projectiles deflects them
    for (const p of this.projectiles.list) {
      if (!p.friendly && !p.gravity && p.kind !== 'meteor' && within(p.pos.x, p.pos.z, p.radius)) {
        p.friendly = true;
        p.hit = { ...base, dmg: p.dmg * 3, kind: 'skill', knock: 9, poise: 40, backstab: false };
        p.vel.multiplyScalar(-1.5);
        p.homing = 0;
        p.life = 2;
        this.overlay.text(p.pos, 'DEFLECT', 'label');
        this.fx.sparks(p.pos, 0xffffff, 20, 1);
        this.hitstop(0.08);
        audio.play('block');
      }
    }
    return count;
  }

  areaDamage(center: THREE.Vector3, radius: number, hit: Hit) {
    let n = 0;
    for (const e of [...this.enemies]) {
      if (e.dead) continue;
      if (Math.hypot(e.pos.x - center.x, e.pos.z - center.z) <= radius + e.def.radius) {
        this.damageEnemy(e, { ...hit, from: center.clone() });
        n++;
      }
    }
    for (const b of this.world.breakables) if (b.alive && Math.hypot(b.x - center.x, b.z - center.z) < radius + b.r) this.breakProp(b);
    return n;
  }

  breakProp(b: Breakable) {
    this.world.breakProp(b);
    const at = new THREE.Vector3(b.x, 0.7, b.z);
    this.fx.sparks(at, b.color, 14, 0.8);
    this.fx.dust(at, 8, 1);
    audio.play('break');
    if (this.mode === 'campaign' && this.inRun) {
      const gold = b.reward * 3;
      const s = useApp.getState();
      s.setSave({ gold: s.save.gold + gold });
      this.runGold += gold;
      this.overlay.text(at.setY(1.6), `+${gold} gold`, 'gold');
    }
    if (b.reward > 1) {
      this.player.mp = Math.min(this.player.maxMp, this.player.mp + 30);
      this.player.hp = Math.min(this.player.maxHp, this.player.hp + 15);
      this.overlay.text(at.setY(2.2), '+15 HP  +30 MP', 'heal');
      audio.play('pickup');
    }
  }

  fireBullet(from: THREE.Vector3, yaw: number, target: Enemy | null, def: Attack, spread: number) {
    const dir = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
    if (target) {
      const d = target.chest().sub(from);
      if (spread) d.applyAxisAngle(new THREE.Vector3(0, 1, 0), spread);
      dir.copy(d).normalize();
    }
    const w = WEAPONS[4];
    this.projectiles.spawn('bullet', from, dir.multiplyScalar(62), 0xffd23a, {
      radius: 0.14, life: 0.7,
      hit: { dmg: def.dmg, knock: def.knock, poise: def.poise, kind: 'shot', color: w.hex, from: from.clone(), crit: w.crit, stop: def.stop, shake: 0.04, sfx: 'hit_gun' },
    });
  }

  fireOrb(from: THREE.Vector3, yaw: number, target: Enemy | null, def: Attack, scale: number, charged = false) {
    const dir = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
    if (target) dir.copy(target.chest().sub(from)).normalize();
    const w = WEAPONS[5];
    const blast = charged ? 1.6 + scale * 0.85 : 1.6 * Math.min(1.5, scale);
    this.projectiles.spawn('orb', from, dir.multiplyScalar(charged ? 26 : 30), w.hex, {
      radius: 0.26 * scale + (charged ? 0.15 : 0), life: 1.5, blast, target, homing: 3,
      hit: {
        dmg: def.dmg, knock: def.knock, poise: def.poise, kind: charged ? 'heavy' : 'light', color: w.hex, from: from.clone(),
        crit: w.crit, stop: charged ? 0.11 : 0.03, shake: def.shake, sfx: 'hit_magic', launch: charged && scale > 3 ? 6 : 0,
      },
    });
    this.fx.flash(from, w.hex, scale, 0.12);
  }

  enemyShot(from: THREE.Vector3, vel: THREE.Vector3, dmg: number, color: number, radius: number, homing = 0) {
    this.projectiles.spawn(color === 0xc040ff ? 'dark' : 'fire', from, vel, color, { friendly: false, dmg, radius, life: 4, homing });
  }

  lobRock(from: THREE.Vector3, target: THREE.Vector3, time: number, dmg: number, color = 0x5effc8, meteor = false) {
    const g = meteor ? 0 : 18;
    const v = target.clone().sub(from).divideScalar(time);
    v.y += 0.5 * g * time;
    const p = this.projectiles.spawn(meteor ? 'meteor' : 'rock', from, v, color, { friendly: false, dmg, radius: meteor ? 0.7 : 0.9, life: time + 0.6, blast: meteor ? 2.8 : 3, gravity: g });
    p.pos.copy(from);
  }

  shockwave(c: THREE.Vector3, max: number, speed: number, dmg: number, color: number) {
    const mesh = new THREE.Mesh(
      new THREE.CylinderGeometry(1, 1, 1, 64, 1, true),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(1.8), transparent: true, opacity: 0.7, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }),
    );
    mesh.position.set(c.x, 0.3, c.z);
    this.scene.add(mesh);
    this.shocks.push({ c: c.clone(), r: 2, max, speed, dmg, hit: false, mesh });
  }

  private removeShock(m: THREE.Mesh) {
    this.scene.remove(m);
    m.geometry.dispose();
    (m.material as THREE.Material).dispose();
  }

  private updateShocks(dt: number) {
    const p = this.player;
    for (let i = this.shocks.length - 1; i >= 0; i--) {
      const s = this.shocks[i];
      s.r += s.speed * dt;
      s.mesh.scale.set(s.r, 0.7, s.r);
      (s.mesh.material as THREE.MeshBasicMaterial).opacity = 0.75 * Math.min(1, (s.max - s.r) / 6);
      const d = Math.hypot(p.pos.x - s.c.x, p.pos.z - s.c.z);
      if (!s.hit && Math.abs(d - s.r) < 0.8 && p.pos.y < 0.8) s.hit = p.hurt(s.dmg * this.enemyDmgMul, s.c, true);
      if (Math.random() < 0.8) {
        const a = Math.random() * 6.28;
        this.fx.dust(new THREE.Vector3(s.c.x + Math.cos(a) * s.r, 0, s.c.z + Math.sin(a) * s.r), 2, 0.8);
      }
      if (s.r >= s.max) {
        this.removeShock(s.mesh);
        this.shocks.splice(i, 1);
      }
    }
  }

  comboBreak() {
    this.combo = Math.floor(this.combo / 2);
  }

  /* ------------------------------------------------ rewards & endings */

  onEnemyDeath(e: Enemy) {
    const def = e.def;
    this.kills++;
    const points = Math.round(def.score * (1 + Math.min(50, this.combo) * 0.02));
    this.score += points;
    audio.play('enemy_die');
    this.fx.sparks(e.chest(), def.color, 26, 1.3);
    this.feed(`${def.name} defeated  +${points}`, '#' + def.color.toString(16).padStart(6, '0'));
    if (this.lockTarget === e) this.lockTarget = this.findLock(e);
    this.player.mp = Math.min(this.player.maxMp, this.player.mp + 8);
    if (this.mode === 'campaign') this.reward(def.xp, def.gold);

    const alive = this.enemies.filter((o) => !o.dead).length;
    if (e.type === 'boss') {
      this.waveActive = false;
      this.slowmo(2.2, 0.22);
      this.hitstop(0.3);
      this.flashScreen(0xffffff, 0.8);
      this.shake(1);
      audio.play('boss_roar');
      audio.intensity = 0;
      for (const o of [...this.enemies]) if (!o.dead) this.damageEnemy(o, { dmg: 9999, knock: 8, poise: 0, kind: 'skill', color: 0xffffff, from: e.pos.clone() });
      this.projectiles.clear();
      this.timers = [];
      this.pendingSpawns = 0;
      this.banner('THE OVERLORD FALLS', 'Light returns to the arena');
      this.player.iframes = 30;
      this.endKind = 'victory';
      this.endTimer = 8;
    } else if (alive === 0 && this.pendingSpawns === 0) {
      // slow-motion finisher on the last kill
      this.slowmo(0.9, 0.22);
      this.hitstop(0.14);
      this.flashScreen(0xffffff, 0.3);
      this.chroma = 1;
      this.camPull = -1.6;
    }
  }

  private reward(xp: number, gold: number) {
    const app = useApp.getState();
    const s = app.save;
    let { level, xp: cur } = s;
    let unlocked = s.unlocked;
    cur += xp;
    this.runGold += gold;
    let leveled = false;
    while (cur >= xpForLevel(level)) {
      cur -= xpForLevel(level);
      level++;
      leveled = true;
    }
    if (leveled) {
      const fresh = SKILL_ORDER.filter((id) => !unlocked.includes(id) && SKILLS[id].unlockLevel <= level);
      unlocked = [...unlocked, ...fresh];
      for (const id of fresh) this.feed(`Skill unlocked: ${SKILLS[id].name} (Z/X to equip)`, SKILLS[id].color);
    }
    app.setSave({ level, xp: cur, gold: s.gold + gold, unlocked });
    if (leveled) {
      this.player.refreshStats(true);
      this.banner(`LEVEL ${level}`, 'Power surges through you — fully restored');
      this.fx.pillar(this.player.pos, 1.4, 9, 0xffe070, 1);
      this.fx.ring(this.player.pos, 5, 0xffd040, 0.7);
      audio.play('levelup');
    }
  }

  onPlayerDeath() {
    this.slowmo(1.4, 0.25);
    this.lockTarget = null;
    this.endKind = 'defeat';
    this.endTimer = 2.4;
    this.banner('YOU HAVE FALLEN', '', true);
  }

  private finish(kind: 'victory' | 'defeat') {
    const app = useApp.getState();
    const score = this.score;
    const newHigh = score > app.save.highScore;
    if (newHigh) app.setSave({ highScore: score });
    useApp.setState({ screen: kind, panel: 'none', stats: { score, kills: this.kills, maxCombo: this.maxCombo, wave: this.waveIndex + 1, time: this.runTime, newHigh, gold: this.runGold } });
    this.input.setEnabled(false);
    audio.intensity = 0;
    audio.play(kind);
    this.overlay.clear();
  }

  /* ------------------------------------------------ lock-on & camera */

  private findLock(exclude: Enemy | null = null) {
    let best: Enemy | null = null, score = Infinity;
    for (const e of this.enemies) {
      if (e.dead || e === exclude) continue;
      const dx = e.pos.x - this.player.pos.x, dz = e.pos.z - this.player.pos.z;
      const d = Math.hypot(dx, dz);
      if (d > 40) continue;
      const s = d * 0.6 + Math.abs(angleDiff(Math.atan2(dx, dz), this.camYaw)) * 14 - (e.type === 'boss' ? 10 : 0);
      if (s < score) {
        score = s;
        best = e;
      }
    }
    return best;
  }

  private updateCamera(dt: number, attract: boolean) {
    const p = this.player.pos;
    const settings = useApp.getState().settings;
    const cam = this.camera;
    let dist = 7.4;
    if (attract) {
      const t = this.time * 0.07;
      const narrow = cam.aspect < 1.2;
      this.camPos.set(Math.sin(t) * 13, 4.6, Math.cos(t) * 13 + 8);
      // look slightly to the side so the hero stands clear of the menu
      this.camTarget.set(p.x - Math.cos(t) * (narrow ? 0 : 3.2), 1.9, p.z + Math.sin(t) * (narrow ? 0 : 3.2));
      cam.position.lerp(this.camPos, 1 - Math.exp(-2 * dt));
      cam.lookAt(this.camTarget);
      return;
    }
    const sens = 0.0024 * settings.sensitivity;
    const i = this.input;
    this.camYaw -= i.mouseDX * sens;
    this.camPitch += i.mouseDY * sens * (settings.invertY ? -1 : 1);
    if (i.down('ArrowLeft')) this.camYaw += dt * 2.4;
    if (i.down('ArrowRight')) this.camYaw -= dt * 2.4;
    if (i.down('ArrowUp')) this.camPitch -= dt * 1.4;
    if (i.down('ArrowDown')) this.camPitch += dt * 1.4;

    const lock = this.lockTarget;
    if (lock && !lock.dead) {
      const want = Math.atan2(lock.pos.x - p.x, lock.pos.z - p.z);
      this.camYaw += angleDiff(want, this.camYaw) * (1 - Math.exp(-5 * dt));
      const d = Math.hypot(lock.pos.x - p.x, lock.pos.z - p.z);
      const wantPitch = lock.type === 'boss' ? (d < 9 ? 0.22 : 0.24) : 0.36;
      this.camPitch += (wantPitch - this.camPitch) * (1 - Math.exp(-2 * dt));
    }
    this.camPitch = Math.max(-0.12, Math.min(1.15, this.camPitch));
    const big = this.enemies.some((e) => !e.dead && (e.type === 'boss' || e.type === 'golem') && e.pos.distanceTo(p) < 20);
    if (big) dist += this.enemies.some((e) => !e.dead && e.type === 'boss') ? 3.8 : 1.6;
    this.camPull += (0 - this.camPull) * (1 - Math.exp(-0.9 * dt));
    dist += this.camPull;

    const target = new THREE.Vector3(p.x, p.y * 0.7 + 1.9, p.z);
    this.camTarget.lerp(target, 1 - Math.exp(-18 * dt));
    if (this.camTarget.distanceTo(target) > 8) this.camTarget.copy(target);
    const fx = Math.sin(this.camYaw) * Math.cos(this.camPitch), fz = Math.cos(this.camYaw) * Math.cos(this.camPitch);
    const dir = new THREE.Vector3(-fx, Math.sin(this.camPitch), -fz);
    const ray = new RAPIER.Ray(this.camTarget, dir);
    const hit = this.world.phys.castRay(ray, dist, true, undefined, 0x00020001);
    if (hit) dist = Math.max(2.6, hit.timeOfImpact - 0.3);
    this.camPos.copy(this.camTarget).addScaledVector(dir, dist);
    this.camPos.y = Math.max(0.5, this.camPos.y);
    cam.position.copy(this.camPos);
    cam.lookAt(this.camTarget.x, this.camTarget.y - 0.2, this.camTarget.z);

    const s = this.trauma * this.trauma * settings.shake;
    if (s > 0.0001) {
      const t = this.time * 38;
      cam.position.x += Math.sin(t * 1.3) * Math.sin(t * 0.7 + 1) * s * 0.55;
      cam.position.y += Math.sin(t * 1.7 + 2) * s * 0.42;
      cam.position.z += Math.cos(t * 1.1) * s * 0.35;
      cam.rotateZ(Math.sin(t * 0.9) * s * 0.035);
    }
    const sprinting = (i.down('ShiftLeft') || i.down('ShiftRight')) && (i.down('KeyW') || i.down('KeyA') || i.down('KeyD') || i.down('KeyS'));
    this.fov += ((sprinting ? 66 : 58) - this.fov) * (1 - Math.exp(-6 * dt));
    const fov = this.fov - this.chroma * 2.5;
    if (Math.abs(cam.fov - fov) > 0.01) {
      cam.fov = fov;
      cam.updateProjectionMatrix();
    }
  }

  /* ------------------------------------------------ frame */

  frame(rawDt: number) {
    const dt = Math.min(rawDt, 0.05);
    const app = useApp.getState();
    const screen = app.screen;
    this.time += dt;
    const playing = screen === 'playing';
    const paused = screen === 'paused';

    this.stopBudget = Math.max(0, this.stopBudget - dt * 0.9);
    let scale = 1;
    if (this.hitstopT > 0) {
      this.hitstopT -= dt;
      scale = 0;
    } else if (this.slowT > 0) {
      this.slowT -= dt;
      scale = this.slowScale;
    }
    const gdt = paused ? 0 : dt * scale;

    if (!paused) {
      this.gameTime += gdt;
      this.perfectCd -= dt;
      if (playing) {
        if (this.input.hit('Tab', 'Mouse1')) {
          this.lockTarget = this.lockTarget ? null : this.findLock();
          audio.play('ui');
        }
        if (this.input.hit('KeyB') && !this.endKind) {
          this.togglePause();
          useApp.setState({ panel: 'forge' });
        }
        if (this.mode === 'training') {
          if (this.input.hit('KeyN') && !this.enemies.some((e) => !e.dead && e.type === 'boss')) {
            this.spawnEnemy('boss', 0, -12);
            this.banner('THE ABYSSAL OVERLORD', 'Training encounter', true);
            audio.play('boss_roar');
          }
          if (this.input.hit('KeyM')) this.spawnTraining();
        }
      }
      if (gdt > 0) {
        this.player.update(gdt);
        for (const e of this.enemies) e.update(gdt);
        for (let i = this.enemies.length - 1; i >= 0; i--) {
          if (this.enemies[i].removed) {
            this.enemies[i].dispose();
            this.enemies.splice(i, 1);
          }
        }
        this.projectiles.update(gdt);
        this.updateShocks(gdt);
        const due: (() => void)[] = [];
        this.timers = this.timers.filter((t) => {
          t.t -= gdt;
          if (t.t <= 0) due.push(t.fn);
          return t.t > 0;
        });
        for (const fn of due) fn();
        if (playing) this.updateRun(gdt);
      }
      this.fx.update(gdt);
      this.world.update(gdt, this.player.pos);
      for (const f of this.world.fires) {
        if (Math.random() < gdt * 14) {
          this.fx.emit({ x: f.x + (Math.random() - 0.5) * 0.4, y: f.y, z: f.z + (Math.random() - 0.5) * 0.4, vy: 1.4 + Math.random(), color: new THREE.Color(Math.random() < 0.5 ? 0xff5a10 : 0xffa030), size: 0.26, life: 0.6 });
        }
      }
    }

    if (this.endKind && screen === 'playing') {
      this.endTimer -= dt;
      if (this.endKind === 'victory' && this.endTimer < 3 && this.player.state !== 'victory') {
        this.player.celebrate();
        this.camPull = -2.5;
      }
      if (this.endTimer <= 0) {
        const k = this.endKind;
        this.endKind = null;
        this.finish(k);
      }
    }

    const attract = screen === 'menu' || screen === 'loading';
    if (attract) {
      const p = this.player;
      p.yaw = Math.atan2(this.camera.position.x - p.pos.x, this.camera.position.z - p.pos.z) + 0.35;
    }
    if (!paused) this.updateCamera(dt, attract);
    this.trauma = Math.max(0, this.trauma - dt * 1.9);
    this.flashA = Math.max(0, this.flashA - dt * 2.6);
    this.hurtFlash = Math.max(0, this.hurtFlash - dt * 1.8);
    this.chroma = Math.max(0, this.chroma - dt * 3);
    const u = this.final.uniforms;
    u.uFlashA.value = this.flashA;
    u.uHurt.value = this.hurtFlash;
    u.uChroma.value = Math.max(this.chroma, this.trauma * this.trauma * this.trauma * 0.6);
    u.uSlow.value = this.slowT > 0 && screen === 'playing' ? 1 : 0;
    u.uLow.value = this.inRun && this.player.hp < this.player.maxHp * 0.3 ? 0.35 + Math.sin(this.time * 5) * 0.15 : 0;

    this.camera.updateMatrixWorld();
    this.updateOverlay(paused ? 0 : dt);
    if (this.inRun) {
      this.hudT -= dt;
      for (const f of this.feedList) f.t -= paused ? 0 : dt;
      this.feedList = this.feedList.filter((f) => f.t > 0);
      if (this.bannerState && !paused) this.bannerState.t -= dt;
      if (this.hudT <= 0) {
        this.hudT = 0.066;
        this.pushHud();
      }
    }
    if (!paused) {
      // keep input edges buffered across hit-stop so presses are never dropped
      if (gdt > 0 || !playing) this.input.endFrame();
      else this.input.mouseDX = this.input.mouseDY = 0;
    }
    this.composer.render(dt);
  }

  private updateRun(dt: number) {
    this.runTime += dt;
    if (this.comboT > 0) {
      this.comboT -= dt;
      if (this.comboT <= 0) this.combo = 0;
    }
    const alive = this.enemies.filter((e) => !e.dead);
    const bossAlive = alive.some((e) => e.type === 'boss');
    audio.intensity = bossAlive ? 2 : alive.length ? 1 : 0;
    if (this.lockTarget?.dead) this.lockTarget = this.findLock();
    this.enemyDmgMul = this.mode === 'training' ? 0.5 : 1;

    const p = this.player.pos;
    const zone = ZONES.find((z) => Math.hypot(p.x - z.x, p.z - z.z) < 11);
    this.lastZone = zone?.name ?? '';

    if (this.mode !== 'campaign' || this.endKind) return;
    if (this.waveActive && alive.length === 0 && this.pendingSpawns === 0) {
      this.waveActive = false;
      if (this.waveIndex < WAVES.length - 1) {
        this.intermission = 6;
        this.waveIndex++;
        const heal = this.player.maxHp * 0.4;
        this.player.hp = Math.min(this.player.maxHp, this.player.hp + heal);
        this.player.mp = this.player.maxMp;
        this.reward(20 + this.waveIndex * 8, 30 + this.waveIndex * 10);
        this.score += this.waveIndex * 250;
        this.banner('WAVE CLEARED', 'Health restored · Press B to visit the Forge');
        audio.play('levelup');
      }
    } else if (!this.waveActive && this.intermission > 0) {
      this.intermission -= dt;
      if (this.intermission <= 0) this.startWave(this.waveIndex);
    }
  }

  private updateOverlay(dt: number) {
    const screen = useApp.getState().screen;
    const show = screen === 'playing' || screen === 'paused';
    this.overlay.root.style.display = show ? '' : 'none';
    if (!show) return;
    const bars: BarInfo[] = [];
    const off: THREE.Vector3[] = [];
    const sorted = this.enemies.filter((e) => !e.dead).sort((a, b) => a.pos.distanceToSquared(this.player.pos) - b.pos.distanceToSquared(this.player.pos));
    for (const e of sorted) {
      off.push(e.chest());
      if (e.type === 'boss' || e.spawnT > 0) continue;
      const d = e.pos.distanceTo(this.player.pos);
      if (d < 30) {
        bars.push({ pos: e.pos.clone().setY(e.pos.y + e.def.height + 0.35), frac: e.hp / e.maxHp, elite: e.elite, frozen: e.frozenT > 0, name: d < 16 ? e.def.name : '', locked: e === this.lockTarget });
      }
    }
    const lock = this.lockTarget && !this.lockTarget.dead ? this.lockTarget.chest() : null;
    this.overlay.update(dt, this.camera, bars, lock, off);
  }

  private pushHud() {
    const p = this.player;
    const app = useApp.getState();
    const training = this.mode === 'training';
    const boss = this.enemies.find((e) => e.type === 'boss');
    const [a, b] = app.save.slots;
    const skills = [a, b, 'dragon' as const].map((id) => {
      const d = SKILLS[id];
      const cd = p.skillCd[id] ?? 0;
      const max = training ? Math.min(d.cd, 2.5) : d.cd;
      return { id, cd, frac: cd / max, cost: d.cost };
    });
    const w = WEAPONS[p.weapon];
    useHud.setState({
      hp: p.hp, maxHp: p.maxHp, st: p.st, maxSt: p.maxSt, mp: p.mp, maxMp: p.maxMp, ult: p.ult,
      weapon: p.weapon, skills,
      specialCd: p.specialCd[p.weapon], specialFrac: p.specialCd[p.weapon] / (training ? 2 : w.special.cd),
      wave: this.waveIndex + 1, totalWaves: WAVES.length,
      enemiesLeft: this.enemies.filter((e) => !e.dead).length + this.pendingSpawns,
      combo: this.combo, comboFrac: this.comboT / 3.2, score: this.score, gold: app.save.gold,
      boss: boss ? { hp: boss.hp, max: boss.maxHp, phase: boss.phase } : null,
      feed: this.feedList.map((f) => ({ id: f.id, text: f.text, color: f.color })),
      banner: this.bannerState && this.bannerState.t > 0 ? this.bannerState : null,
      locked: !!this.lockTarget, zone: this.lastZone, charge: p.state === 'charge' ? Math.max(0.02, p.charge) : 0,
      pointer: this.input.locked,
      intermission: !this.waveActive && this.mode === 'campaign' ? Math.max(0, this.intermission) : 0,
    });
  }

  dispose() {
    this.unsub();
    this.clearBattle();
    this.input.dispose();
    this.overlay.dispose();
    this.projectiles.dispose();
    this.scene.remove(this.world.group, this.fx.group, this.player.rig.root, this.player.trail.mesh, this.player.trailL.mesh);
    this.world.dispose();
    this.composer.dispose();
  }
}
