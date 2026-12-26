import * as THREE from 'three';
import { Input } from './core/input';
import { AudioEngine } from './core/audio';
import { saveProfile, storeSettings, type Settings, type Slot } from './core/save';
import { Physics } from './world/physics';
import { World, QUALITY } from './world/world';
import { VFX } from './systems/vfx';
import { CombatSystem, damageActor } from './systems/combat';
import { Player } from './entities/player';
import { Actor, type Host, type HurtOpts, type Projectile, type Telegraph, type Zone } from './entities/actor';
import { Enemy } from './entities/enemy';
import { Boss, Clone, Pillar } from './entities/boss';
import { buildHumanoid } from './models/humanoid';
import { Geo, sharedGlow, toonMat, disposeObject } from './models/toon';
import { CREATURES, REGION_SPAWNS } from './data/creatures';
import { BOSSES, STORY_BOSSES } from './data/bosses';
import { NPCS, OBJECTS, REGIONS, REGION_IDS, TOWNS, ISLANDS, HUNT_TRAILS, type NpcDef, type ObjDef } from './data/world';
import { ELEMENTS, ELEMENT_SKILLS, WEAPONS, WEAPON_IDS } from './data/combat';
import { ITEMS, SHOP_STOCK } from './data/items';
import { RECORD_TEXT, ENDINGS, QUEST_BY_ID } from './data/story';
import { CLIMBS } from './data/climbs';
import { Quests } from './systems/quests';
import { createMode, Dummy, type Mode, type ModeOptions } from './systems/modes';
import { addItem, addXp, cloneGear, computeStats, deathPenalty, grant, has, xpToNext, gearSellValue } from './systems/progression';
import { terrainHeight, groundHeight, cellRegion, liquidAt, inWorld, hash, noise, roadDistance, ARENA_ORIGIN } from './world/terrain';
import { useUI, type Hud, type Panel } from '../state/store';
import type { DialogueLine, ModeId, Profile, RegionId } from './types';

interface Interact { x: number; z: number; label: string; fn: () => void; y?: number }
interface Spawner { id: string; x: number; z: number; count: number; members: Enemy[]; active: boolean; nextAt: number }
interface NpcLive { def: NpcDef; rig: ReturnType<typeof buildHumanoid>; marker: THREE.Mesh; y: number }

const AX = ARENA_ORIGIN + 500;
const DEFEAT_MODES: ModeId[] = ['bossrush', 'dungeon', 'survival', 'trials', 'hunts', 'expedition'];

export class Engine implements Host {
  input: Input;
  audio = new AudioEngine();
  phys = new Physics();
  world: World;
  vfx: VFX;
  combat: CombatSystem;
  player: Player;
  actors: Actor[] = [];
  profile!: Profile;
  bank: Profile | null = null;
  mode: ModeId = 'story';
  options: ModeOptions = {};
  modeObj: Mode | null = null;
  quests!: Quests;
  time = 0;
  cameraYaw = Math.PI;
  cameraPitch = 0.32;
  camDist = 7.5;
  lockTarget: Actor | null = null;
  noiseAt = { x: 0, z: 0, t: -9 };
  region: RegionId = 'verdant';
  weather = 'clear';
  settings: Settings;
  minimap: HTMLCanvasElement | null = null;
  mapImage: HTMLCanvasElement | null = null;
  running = false;
  fps = 60;
  onSwitchMode: (mode: ModeId, opts: ModeOptions) => void = () => {};

  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private renderer: THREE.WebGLRenderer;
  private overlay: HTMLElement;
  private actorRoot = new THREE.Group();
  private props = new THREE.Group();
  private arena = new THREE.Group();
  private timers: { at: number; fn: () => void }[] = [];
  private hitstopT = 0;
  private slowT = 0;
  private slowScale = 1;
  private shakeAmt = 0;
  private spawners: Spawner[] = [];
  private spawnAcc = 0;
  private npcs = new Map<string, NpcLive>();
  private worldBosses = new Map<string, Boss>();
  private bossCooldown = new Map<string, number>();
  private interacts: Interact[] = [];
  private current: Interact | null = null;
  private bounds: ((x: number, z: number) => boolean) | null = null;
  private gates: THREE.Object3D[] = [];
  private corral: ((p: THREE.Vector3) => void) | null = null; // keeps creatures inside arenas
  private gatesOpen = 0;
  private hudAcc = 0;
  private saveAcc = 0;
  private weatherT = 20;
  private hintAt: Record<string, number> = {};
  private nodeCooldown = new Map<string, number>();
  private runeProgress: Record<string, number> = {};
  private mood: THREE.Mesh | null = null;
  private finished = false;
  private bannerId = 1;
  private introBoss: Boss | null = null;
  private trackedMarker: THREE.Group;

  constructor(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, overlay: HTMLElement, settings: Settings) {
    this.renderer = renderer;
    this.scene = scene;
    this.camera = camera;
    this.overlay = overlay;
    this.settings = settings;
    this.input = new Input(renderer.domElement, settings.bindings);
    this.world = new World(scene, this.phys);
    this.vfx = new VFX(overlay);
    this.combat = new CombatSystem(this);
    this.player = new Player(this);
    this.trackedMarker = new THREE.Group();
    const beam = new Geo().cyl(0xffd76a, 0.18, 0.18, 26, { p: [0, 17, 0] }, 6).gem(0xffd76a, 0.5, { p: [0, 3.6, 0], s: [1, 1.6, 1] }).mesh(new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.45, depthWrite: false }), false);
    this.trackedMarker.add(beam);
    scene.add(this.actorRoot, this.props, this.arena, this.player.rig.root, this.player.mount.root, this.vfx.group, this.combat.group, this.trackedMarker);
    camera.near = 0.2;
    camera.far = 900;
    camera.fov = 58;
    camera.updateProjectionMatrix();
    this.applySettings(settings);
  }

  applySettings(s: Settings) {
    this.settings = s;
    storeSettings(s);
    this.input.bindings = s.bindings;
    this.audio.volumes = { master: s.master, music: s.music, sfx: s.sfx };
    this.audio.applyVolumes();
    const q = QUALITY[s.quality];
    const changed = this.world.quality !== s.quality;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, q.dpr));
    this.renderer.shadowMap.enabled = q.shadows > 0;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.vfx.density = q.particles;
    this.vfx.showNumbers = s.damageNumbers;
    this.world.setQuality(s.quality);
    if (changed) this.scene.traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.Material | undefined;
      if (m) m.needsUpdate = true;
    });
    if (changed && this.running) this.world.stream(this.player.pos.x, this.player.pos.z, true);
  }

  // ------------------------------------------------------------------ setup
  start(mode: ModeId, profile: Profile, bank: Profile | null, options: ModeOptions = {}) {
    this.stopSession();
    this.mode = mode;
    this.options = options;
    this.profile = profile;
    this.bank = bank;
    this.finished = false;
    this.quests = new Quests(profile, {
      toast: (t, tone) => useUI.getState().toast(t, tone),
      banner: (a, b) => this.banner(a, b),
      talk: (l, d) => this.talk(l, d),
      levelUp: (n) => this.levelUp(n),
      changed: () => useUI.getState().bump(),
    });
    this.world.opened = new Set(profile.opened);
    this.lockTarget = null;
    this.player.refresh(true);
    this.player.alive = true;
    this.player.ult = 0;
    this.player.combo = this.player.comboBest = 0;
    this.player.mana = this.player.stats.maxMana;
    this.player.cd = { ability: 0, skill1: 0, skill2: 0, ultimate: 0 };
    this.player.buffs = { atk: 0, atkT: 0, def: 0, defT: 0, heatT: 0 };
    this.cameraYaw = Math.PI;
    this.cameraPitch = 0.32;
    this.computeMap();

    const arenaMode = mode === 'bossrush' || mode === 'survival' || mode === 'trials' || mode === 'dungeon';
    if (!arenaMode) {
      this.world.setArena(false);
      const [x, y, z] = mode === 'story' ? profile.pos : [0, 2, 14];
      const py = Math.max(y, groundHeight(x, z, y + 1));
      this.player.place(x, z, py);
      this.world.stream(x, z, true);
      this.region = cellRegion(x, z) ?? 'verdant';
    }
    this.modeObj = createMode(this, mode, options);
    if (mode === 'free') {
      profile.waystones = OBJECTS.filter((o) => o.kind === 'waystone').map((o) => o.id);
      useUI.getState().toast('Free Exploration: every element, weapon and waystone is open. Press M to travel.', 'good');
    }
    if (mode === 'story' && profile.playTime === 0) {
      this.banner('Prologue', 'The Awakening');
      this.talk([
        { who: 'Narrator', text: 'Thousands of years ago, seven elemental forces were bound into seven seals, to hold something that wanted only to end things.' },
        { who: 'Narrator', text: 'The people who made them are gone. This morning, an ordinary survey near Hearthglen dug up a relic.' },
        { who: 'Narrator', text: 'You are Wren. Lyra is waiting. (WASD to move, mouse or drag to look, G to interact.)' },
      ]);
    } else if (mode === 'story') this.banner(REGIONS[this.region].name, 'Your journey continues');
    this.running = true;
    this.input.endFrame();
  }

  private stopSession() {
    this.running = false;
    this.timers = [];
    this.combat.clear();
    this.vfx.clearNumbers();
    this.actors.forEach((a) => disposeObject(a.rig.root));
    this.actors = [];
    this.worldBosses.clear();
    this.bossCooldown.clear();
    this.spawners = [];
    this.npcs.forEach((n) => { disposeObject(n.rig.root); n.marker.geometry.dispose(); });
    this.npcs.clear();
    [...this.props.children].forEach(disposeObject);
    [...this.arena.children].forEach(disposeObject);
    this.gates = [];
    this.gatesOpen = 0;
    this.interacts = [];
    this.current = null;
    this.bounds = null;
    this.corral = null;
    this.room = 0;
    this.arenaMood(null);
    this.modeObj = null;
    this.hitstopT = this.slowT = this.shakeAmt = 0;
    this.introBoss = null;
    this.runeProgress = {};
    this.nodeCooldown.clear();
    this.world.clear();
    useUI.setState({ dialogue: null, prompt: null, banner: null, result: null, panel: null, toasts: [], hud: null });
  }

  quit() {
    if (this.running) void this.autosave();
    this.stopSession();
    this.input.releaseLock();
    this.audio.setMusic(REGIONS.verdant.music, 0);
    this.audio.setAmbience(0, 400);
  }

  // ------------------------------------------------------------------ Host
  isNight() { const h = this.profile.time; return h < 6 || h > 19.5; }
  weatherNow() { return this.weather; }
  ground(x: number, z: number, y: number) { return groundHeight(x, z, y); }
  noise(x: number, z: number) { this.noiseAt = { x, z, t: this.time }; }
  shake(a: number) { this.shakeAmt = Math.min(1.2, Math.max(this.shakeAmt, a)); }
  hitstop(t: number) { this.hitstopT = Math.max(this.hitstopT, t); }
  slowmo(dur: number, scale: number) { this.slowT = Math.max(this.slowT, dur); this.slowScale = scale; }
  later(t: number, fn: () => void) { this.timers.push({ at: this.time + t, fn }); }
  message(t: string) { useUI.getState().toast(t); }
  hint(t: string) { if ((this.hintAt[t] ?? -99) < this.time - 20) { this.hintAt[t] = this.time; useUI.getState().toast(t, 'bad'); } }
  banner(title: string, sub: string) {
    const id = this.bannerId++;
    useUI.setState({ banner: { id, title, sub } });
    setTimeout(() => { if (useUI.getState().banner?.id === id) useUI.setState({ banner: null }); }, 3200);
  }
  flash(color: string) { useUI.setState({ flash: { id: this.bannerId++, color } }); }
  hurtPlayer(amount: number, from: THREE.Vector3, opts: HurtOpts = {}) { return this.finished ? false : this.player.takeDamage(amount, from, opts); }
  hurtActor(a: Actor, amount: number, from: THREE.Vector3, element?: import('./types').Element) { damageActor(this, a, { amount, element, from, source: 'ally', stagger: 5 }); }
  shoot(p: Projectile) { this.combat.shoot(p); }
  zone(z: Zone) { this.combat.zone(z); }
  telegraph(t: Telegraph) { this.combat.telegraph(t); }
  cancelTelegraphs(o: Actor) { this.combat.cancel(o); }
  playerPush(x: number, z: number) { this.player.addPush(x, z); }
  playerLaunch() { this.player.launch(); }
  playerChill() {
    if (this.player.chillT <= 0) this.message('Frozen ground — you are slowed!');
    this.player.chillT = 1.2;
  }
  inSanctuary(x: number, z: number) {
    if (x > ARENA_ORIGIN / 2) return false;
    return Object.values(TOWNS).some((t) => (x - t.x) ** 2 + (z - t.z) ** 2 < 27 * 27);
  }
  nearFire() {
    const p = this.player.pos;
    return this.inSanctuary(p.x, p.z) || OBJECTS.some((o) => (o.kind === 'campfire' || o.kind === 'brazier') && Math.hypot(o.x - p.x, o.z - p.z) < 7);
  }
  addActor(a: Actor) {
    this.actors.push(a);
    this.actorRoot.add(a.rig.root);
    a.sync(this.time, 0.016);
  }
  spawnCreature(id: string, x: number, z: number, opts: { aggro?: boolean; rare?: boolean; level?: number } = {}): Enemy | null {
    const def = CREATURES[id];
    if (!def) return null;
    const regionLevel: Record<RegionId, number> = { verdant: 3, tidemark: 9, ashen: 13, shadow: 17, celestial: 22, frost: 26, abyss: 30 };
    const e = new Enemy(def, x, z, opts.level ?? regionLevel[def.region], opts.rare);
    e.pos.y = groundHeight(x, z, 60);
    if (opts.aggro) { e.aggro = true; e.state = 'chase'; }
    this.addActor(e);
    return e;
  }
  spawnBoss(id: string, x: number, z: number, scale = 1): Boss {
    const def = BOSSES[id];
    const b = new Boss(def, x, groundHeight(x, z, 60), z, scale);
    this.addActor(b);
    this.introBoss = b;
    return b;
  }
  safeSpots(boss: Actor) {
    if (boss instanceof Boss && boss.def.id === 'monarch' && boss.home.x < ARENA_ORIGIN / 2) return OBJECTS.filter((o) => o.kind === 'brazier').map((o) => ({ x: o.x, z: o.z }));
    const home = boss instanceof Boss ? boss.home : boss.pos;
    const base = Math.random() * 6.28;
    return [0, 1, 2].map((i) => ({ x: home.x + Math.cos(base + i * 2.1) * 13, z: home.z + Math.sin(base + i * 2.1) * 13 }));
  }
  arenaMood(color: number | null) {
    if (this.mood) { this.mood.geometry.dispose(); (this.mood.material as THREE.Material).dispose(); this.mood.removeFromParent(); this.mood = null; }
    if (color === null) return;
    const boss = this.actors.find((a) => a instanceof Boss) as Boss | undefined;
    if (!boss) return;
    const g = new Geo().add(new THREE.SphereGeometry(34, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), 0xffffff);
    for (let i = 0; i < 22; i++) g.rock(0xffffff, 0.5 + hash(i, 3) * 1.6, { p: [Math.cos(i) * (25 + (i % 4) * 2), 3 + hash(i, 1) * 14, Math.sin(i) * (25 + (i % 3) * 2)] });
    this.mood = new THREE.Mesh(g.build(), new THREE.MeshBasicMaterial({ color, side: THREE.BackSide, transparent: true, opacity: 0.78, depthWrite: false }));
    this.mood.position.copy(boss.home);
    this.scene.add(this.mood);
  }

  // ------------------------------------------------------------------ modes helpers
  addProp(o: THREE.Object3D) { this.props.add(o); }
  addInteract(i: Interact) { this.interacts.push(i); }
  saveBank() { if (this.bank) void saveProfile('auto', this.bank); }

  private arenaFloor(shape: (g: Geo, glow: Geo) => void) {
    this.world.setArena(true);
    const g = new Geo(), glow = new Geo();
    shape(g, glow);
    this.arena.add(g.mesh(toonMat()), glow.mesh(sharedGlow, false));
  }

  enterArena(color: number, accent: number, radius: number) {
    this.arenaFloor((g, glow) => {
      g.cyl(color, radius + 2, radius + 2, 1, { p: [AX, -0.5, 0] }, 48).cyl(0x6f687a, radius * 0.55, radius * 0.55, 0.04, { p: [AX, 0.02, 0] }, 40).cyl(color, radius * 0.5, radius * 0.5, 0.05, { p: [AX, 0.03, 0] }, 40);
      glow.torus(accent, radius + 0.6, 0.14, { p: [AX, 0.1, 0], r: [Math.PI / 2, 0, 0] }).torus(accent, radius * 0.3, 0.05, { p: [AX, 0.07, 0], r: [Math.PI / 2, 0, 0] });
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2, x = AX + Math.cos(a) * (radius + 1.4), z = Math.sin(a) * (radius + 1.4);
        g.cyl(0x8d869c, 0.6, 0.8, 5 + (i % 2) * 2, { p: [x, 2.5 + (i % 2), z] }, 8).box(0x6f687a, 1.6, 0.4, 1.6, { p: [x, 5.2 + (i % 2) * 2, z] });
        glow.gem(accent, 0.4, { p: [x, 6 + (i % 2) * 2, z] });
      }
    });
    this.bounds = (x, z) => (x - AX) ** 2 + z ** 2 < radius * radius;
    this.corral = (p) => {
      const dx = p.x - AX, d = Math.hypot(dx, p.z);
      if (d > radius - 0.5) { p.x = AX + (dx / d) * (radius - 0.5); p.z *= (radius - 0.5) / d; }
    };
    this.player.place(AX, radius - 9, 0);
  }

  enterDungeon(color: number, accent: number, rooms: number, size: number) {
    const half = size / 2;
    this.arenaFloor((g, glow) => {
      for (let r = 0; r < rooms; r++) {
        const z = -r * size;
        g.box(r % 2 ? 0x55506a : 0x625c78, size, 1, size, { p: [AX, -0.5, z] });
        for (const s of [-1, 1]) {
          g.box(color, 1, 5, size, { p: [AX + s * half, 2.5, z] });
          for (let i = -1; i <= 1; i++) { g.box(0x8d869c, 1.6, 6, 1.6, { p: [AX + s * (half - 0.6), 3, z + i * 11] }); glow.gem(accent, 0.35, { p: [AX + s * (half - 1.6), 4.2, z + i * 11] }); }
          g.box(color, half - 4, 5, 1, { p: [AX + s * (half + 4) / 2, 2.5, z - half] });
        }
        g.box(0x8d869c, 1.4, 7, 1.4, { p: [AX - 4.5, 3.5, z - half] }).box(0x8d869c, 1.4, 7, 1.4, { p: [AX + 4.5, 3.5, z - half] }).box(0x8d869c, 10.4, 1, 1.4, { p: [AX, 7, z - half] });
        glow.torus(accent, 5, 0.06, { p: [AX, 0.05, z], r: [Math.PI / 2, 0, 0] });
      }
      g.box(color, size, 5, 1, { p: [AX, 2.5, half] }).box(color, 8, 5, 1, { p: [AX, 2.5, -(rooms - 1) * size - half] });
    });
    for (let r = 0; r < rooms - 1; r++) {
      const gate = new Geo().box(0x7a3df0, 7.6, 4.6, 0.3).mesh(new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.55 }), false);
      gate.position.set(AX, 2.3, -r * size - half);
      this.arena.add(gate);
      this.gates.push(gate);
    }
    this.gatesOpen = 0;
    this.corral = (p) => {
      const back = -this.room * size;
      p.x = THREE.MathUtils.clamp(p.x, AX - half + 1.5, AX + half - 1.5);
      p.z = THREE.MathUtils.clamp(p.z, back - half + 1.5, back + half - 1.5);
    };
    this.bounds = (x, z) => {
      if (Math.abs(x - AX) > half - 1.2 || z > half - 1 || z < -(rooms - 1) * size - half + 1) return false;
      const k = Math.round((-z - half) / size);
      const boundary = -k * size - half;
      if (k >= 0 && k < rooms - 1 && Math.abs(z - boundary) < 0.9) return Math.abs(x - AX) < 3.6 && this.gatesOpen > k;
      return true;
    };
    this.player.place(AX, half - 5, 0);
  }
  private room = 0;
  setRoom(room: number) { this.room = room; this.combat.clear(); }
  openGate(i: number) {
    if (this.gatesOpen > i || !this.gates[i]) return;
    this.gatesOpen = i + 1;
    this.gates[i].visible = false;
    this.audio.play('slam');
  }

  warp(x: number, z: number) {
    const y = groundHeight(x, z, 60);
    this.player.place(x, z, y);
    this.world.stream(x, z, true);
    this.region = cellRegion(x, z) ?? this.region;
    this.actors = this.actors.filter((a) => (a.distTo(x, z) > 120 ? ((a.remove = true), disposeObject(a.rig.root), false) : true));
  }

  allowed(x: number, z: number) {
    if (this.bounds) return this.bounds(x, z);
    return inWorld(x, z) && x > -444;
  }

  finishMode(win: boolean, title: string, lines: string[]) {
    if (this.finished) return;
    this.finished = true;
    this.audio.play(win ? 'levelup' : 'death');
    this.combat.clear();
    this.later(1.2, () => {
      useUI.setState({ panel: win ? 'victory' : 'defeat', result: { title, lines } });
      this.input.releaseLock();
    });
  }

  // ------------------------------------------------------------------ events
  moveInput(): THREE.Vector2 | null {
    const i = this.input;
    const f = (i.down('forward') ? 1 : 0) - (i.down('back') ? 1 : 0);
    const r = (i.down('right') ? 1 : 0) - (i.down('left') ? 1 : 0);
    if (!f && !r) return null;
    const s = Math.sin(this.cameraYaw), c = Math.cos(this.cameraYaw);
    return new THREE.Vector2(s * f - c * r, c * f + s * r).normalize();
  }

  onParry() { this.modeObj?.onParry?.(); }
  onPerfectDodge() { this.modeObj?.onPerfect?.(); }

  private levelUp(n: number) {
    this.player.refresh(true);
    this.audio.play('levelup');
    this.banner(`Level ${this.profile.level}`, `+${n * 3} attribute points, +${n} skill point${n > 1 ? 's' : ''} (I and K)`);
    this.vfx.pillar(this.player.pos, 0xffe27a, 1.4, 10, 1.2);
    this.vfx.ring(this.player.pos, 0xffe27a, 0.5, 6, 0.8);
  }

  killActor(a: Actor, byPlayer: boolean, heavy?: boolean) {
    if (!a.alive) return;
    a.alive = false;
    a.hp = 0;
    a.onDeath(this);
    if (this.lockTarget === a) this.lockTarget = null;
    const p = this.profile;
    if (a instanceof Pillar) {
      const titan = this.actors.find((x) => x instanceof Boss && x.def.id === 'titan') as Boss | undefined;
      if (titan && !titan.armored) { titan.staggerT = 5; titan.onStagger(this); this.message('The root armour collapses!'); }
      return;
    }
    if (a instanceof Clone) return;
    if (a instanceof Boss) { this.bossDefeated(a); return; }
    if (!(a instanceof Enemy)) return;
    this.modeObj?.onKill?.(a);
    this.vfx.burst(a.center(), a.def.corrupted ? 0x9d4bff : 0xfff0c0, 30, 6, 0.45, 0.8, 2, a.radius * 2);
    if (!byPlayer) return;
    const b = (p.bestiary[a.def.id] ??= { seen: 1, kills: 0 });
    b.kills++;
    this.player.ult = Math.min(100, this.player.ult + 3);
    const last = !this.actors.some((o) => o instanceof Enemy && o.alive && o.aggro);
    if ((last && heavy) || a.def.temper === 'elite') { this.slowmo(0.5, 0.3); this.shake(0.4); this.vfx.number(a.center(), 'FINISH!', '#ffd84a', 1.5); }
    const gained = addXp(p, a.def.xp * (a.rare ? 3 : 1) * (this.mode === 'story' || this.mode === 'free' ? 1 : 0.5));
    if (gained) this.levelUp(gained);
    const luck = computeStats(p).luck;
    const loot: string[] = [];
    for (const [item, chance] of a.def.drops) {
      if (Math.random() < chance * (1 + luck * 0.012) || a.rare) loot.push(grant(p, item, 1 + (has(p, 's2') ? 1 : 0) + (a.rare ? 1 : 0)));
    }
    const gold = Math.round(a.def.xp * 0.3 * (a.rare ? 6 : 1));
    if (gold) { p.gold += gold; loot.push(`${gold} gold`); }
    if (a.rare || (a.def.temper === 'elite' && Math.random() < 0.5)) loot.push(grant(p, a.rare ? 'gear_epic' : 'gear_rare', 1));
    if (loot.length) useUI.getState().toast(loot.join(' · '), a.rare ? 'good' : 'info');
    this.quests.onKill(a.def.id);
  }

  private bossDefeated(b: Boss) {
    const p = this.profile, def = b.def;
    this.combat.clear();
    this.actors.forEach((a) => { if (a !== b && a.alive && (a instanceof Enemy || a instanceof Clone)) { a.alive = false; a.remove = true; } });
    this.slowmo(2.2, 0.22);
    this.shake(1);
    this.flash('rgba(255,255,255,0.7)');
    this.vfx.ring(b.pos, def.accent, 1, 22, 1.4);
    this.vfx.pillar(b.pos, def.accent, 4, 40, 2.2);
    this.vfx.burst(b.center(), def.accent, 220, 16, 0.8, 1.8, -4, 3);
    this.audio.play('roar');
    this.audio.play('levelup');
    this.banner(`${def.name} Vanquished`, def.defeat);
    this.bossCooldown.set(def.id, this.time + 200);
    const log = (p.bossLog[def.id] ??= { kills: 0, best: 0, deaths: 0 });
    log.kills++;
    if (!log.best || b.fightTime < log.best) log.best = Math.round(b.fightTime);
    if (this.mode !== 'story' && this.mode !== 'free') return;
    const first = !p.bosses.includes(def.id);
    if (first) p.bosses.push(def.id);
    const lines: string[] = [];
    if (first) {
      const g = cloneGear(def.reward);
      p.gear.push(g);
      lines.push(`Legendary drop: ${g.name}`);
    }
    for (const [m, n] of def.materials) lines.push(grant(p, m, n));
    lines.push(grant(p, 'gold', Math.round(def.xp * 0.4)));
    const lv = addXp(p, def.xp);
    useUI.getState().toast(lines.join(' · '), 'good');
    if (lv) this.later(2.5, () => this.levelUp(lv));
    if (this.mode === 'story') {
      this.later(2, () => {
        this.quests.onBoss(def.id);
        void this.autosave();
        if (def.id === 'devourer') this.later(3, () => { useUI.setState({ panel: 'ending' }); this.input.releaseLock(); });
      });
    }
  }

  canMerge() { return !!this.profile.flags.knows_merge && this.profile.resolve > 0; }
  chooseEnding(key: keyof typeof ENDINGS) {
    this.profile.flags[`ending_${key}`] = true;
    this.profile.flags.story_complete = true;
    void this.autosave();
    useUI.setState({ result: { title: ENDINGS[key].name, lines: [ENDINGS[key].text, 'The world stays open: finish side quests, hunt legends, or try another mode.'] }, panel: 'victory' });
  }

  onPlayerDeath() {
    this.lockTarget = null;
    this.slowmo(1.2, 0.3);
    for (const a of this.actors) if (a instanceof Boss && a.engaged) {
      const log = (this.profile.bossLog[a.def.id] ??= { kills: 0, best: 0, deaths: 0 });
      log.deaths++;
    }
    if (DEFEAT_MODES.includes(this.mode)) { this.finishMode(false, 'Defeated', ['Your run ends here.', ...(this.modeObj?.hud().lines ?? [])]); return; }
    const lost = this.mode === 'story' ? deathPenalty(this.profile) : [];
    this.later(1.2, () => {
      useUI.setState({ panel: 'defeat', result: { title: 'You have fallen', lines: lost.length ? [`Lost: ${lost.join(', ')}`] : ['Nothing was lost.'] } });
      this.input.releaseLock();
    });
  }

  respawn() {
    const ws = OBJECTS.find((o) => o.id === this.profile.checkpoint) ?? OBJECTS[0];
    this.combat.clear();
    for (const [id, b] of this.worldBosses) { disposeObject(b.rig.root); this.worldBosses.delete(id); }
    this.actors = this.actors.filter((a) => (a instanceof Enemy && !a.aggro ? true : (disposeObject(a.rig.root), false)));
    this.spawners.forEach((s) => { s.active = false; s.members = []; });
    this.actors.forEach((a) => disposeObject(a.rig.root));
    this.actors = [];
    this.arenaMood(null);
    this.player.revive();
    this.warp(ws.x, ws.z + 3);
    useUI.setState({ panel: null, result: null });
    void this.autosave();
  }

  // ------------------------------------------------------------------ interaction
  talk(lines: DialogueLine[], done?: () => void) {
    this.dialogueDone = done;
    useUI.setState({ dialogue: { lines, index: 0, reply: null } });
    this.input.releaseLock();
  }
  private dialogueDone?: () => void;

  advanceDialogue(choice?: number) {
    const d = useUI.getState().dialogue;
    if (!d) return;
    const line = d.lines[d.index];
    if (line.choices && !d.reply) {
      if (choice === undefined) return;
      const c = line.choices[choice];
      this.profile.resolve += c.resolve ?? 0;
      if (c.flag) this.profile.flags[c.flag] = true;
      useUI.setState({ dialogue: { ...d, reply: c.reply } });
      return;
    }
    this.audio.play('ui', 0.5);
    if (d.index + 1 < d.lines.length) useUI.setState({ dialogue: { ...d, index: d.index + 1, reply: null } });
    else {
      useUI.setState({ dialogue: null });
      const fn = this.dialogueDone;
      this.dialogueDone = undefined;
      fn?.();
    }
  }

  private openPanel(panel: Panel) {
    useUI.setState({ panel });
    this.input.releaseLock();
    this.input.held.clear();
  }

  shopMode: 'merchant' | 'forge' | 'alchemy' | 'cook' = 'cook';

  private talkTo(n: NpcDef) {
    const service = () => {
      if (n.role === 'merchant') this.openPanel('shop');
      else if (n.role === 'smith') { this.shopMode = 'forge'; this.openPanel('crafting'); }
      else if (n.role === 'inn') this.rest();
      else if (n.role === 'healer') { this.player.hp = this.player.stats.maxHp; this.player.mana = this.player.stats.maxMana; this.audio.play('light'); this.message('Your wounds are mended.'); this.shopMode = 'alchemy'; this.openPanel('crafting'); }
      else if (n.role === 'guild') this.openPanel('board');
    };
    if (this.mode === 'story' && this.quests.onTalk(n.id, service)) return;
    if (['merchant', 'smith', 'inn', 'healer', 'guild'].includes(n.role)) { service(); return; }
    const flag = this.profile.flags.story_complete;
    this.talk([{ who: n.name, text: flag && n.id === 'maren' ? 'The birds came back this morning.' : n.lines[Math.floor(Math.random() * n.lines.length)] }]);
  }

  rest() {
    this.player.hp = this.player.stats.maxHp;
    this.player.mana = this.player.stats.maxMana;
    if (this.isNight()) this.profile.time = 8;
    const town = Object.entries(TOWNS).find(([, t]) => Math.hypot(t.x - this.player.pos.x, t.z - this.player.pos.z) < 40);
    if (town) this.profile.checkpoint = `ws_${town[0]}`;
    void this.autosave();
    this.audio.play('light');
    this.openPanel('storage');
    this.message('You rest well. Game saved; this inn is your safe haven.');
  }

  private useObject(o: ObjDef) {
    const p = this.profile;
    const mesh = this.world.object(o.id);
    switch (o.kind) {
      case 'waystone':
        if (!p.waystones.includes(o.id)) { p.waystones.push(o.id); this.banner('Waystone Attuned', o.name); }
        p.checkpoint = o.id;
        this.player.hp = this.player.stats.maxHp;
        this.player.mana = this.player.stats.maxMana;
        this.audio.play('light');
        void this.autosave();
        this.openPanel('map');
        break;
      case 'chest': {
        if (p.opened.includes(o.id)) return;
        if ((o.id === 'chest_puzzle_v' && !p.flags.rune_v) || (o.id === 'chest_puzzle_f' && !p.flags.rune_f)) { this.message('Sealed by three runes nearby. Find their order.'); return; }
        p.opened.push(o.id);
        this.world.opened.add(o.id);
        const got = (o.loot ?? []).map(([i, n]) => grant(p, i, n));
        if (mesh) mesh.scale.y = 0.45;
        this.vfx.burst(new THREE.Vector3(o.x, this.player.pos.y + 1, o.z), 0xffd76a, 40, 6, 0.35, 0.9, -8);
        this.audio.play('pickup');
        useUI.getState().toast(got.join(' · '), 'good');
        this.quests.onInteract(o.id);
        break;
      }
      case 'ore': case 'herb': {
        if ((this.nodeCooldown.get(o.id) ?? 0) > this.time) { this.message('Nothing left to gather yet.'); return; }
        this.nodeCooldown.set(o.id, this.time + 120);
        const got = (o.loot ?? []).map(([i, n]) => grant(p, i, n + (has(p, 's2') ? 1 : 0)));
        const gained = addXp(p, 6);
        if (gained) this.levelUp(gained);
        this.audio.play(o.kind === 'ore' ? 'mine' : 'pickup');
        this.player.setCast(0.5);
        this.vfx.burst(new THREE.Vector3(o.x, this.player.pos.y + 0.6, o.z), o.kind === 'ore' ? 0xffc080 : 0x88ffaa, 24, 5, 0.3, 0.6, -10);
        useUI.getState().toast('Gathered ' + got.join(', '), 'good');
        break;
      }
      case 'fishing': this.openPanel('fishing'); break;
      case 'campfire': this.shopMode = 'cook'; this.openPanel('crafting'); break;
      case 'board': this.openPanel('board'); break;
      case 'storage': this.openPanel('storage'); break;
      case 'brazier': this.message('The flame is warm. It will shelter you from a blizzard.'); break;
      case 'thorns': this.message('Thick brambles. Fire would burn them away.'); break;
      case 'record': {
        const isNew = !p.records.includes(o.id);
        const used = this.mode === 'story' && this.quests.onInteract(o.id);
        if (isNew) { p.records.push(o.id); const g = addXp(p, 60); if (g) this.levelUp(g); this.message(`Ancient record recovered: ${o.name}`); }
        if (!used) this.talk(RECORD_TEXT[o.id].map((text) => ({ who: o.name, text })));
        break;
      }
      case 'relic':
        if (!(this.mode === 'story' && this.quests.onInteract(o.id))) this.message('It is silent.');
        break;
      case 'rune': {
        const group = o.id.slice(0, 6);
        if (p.flags[group]) { this.message('The runes are already aligned.'); return; }
        const at = this.runeProgress[group] ?? 0;
        if (o.data === at) {
          this.runeProgress[group] = at + 1;
          this.audio.play('ice');
          this.vfx.pillar(new THREE.Vector3(o.x, this.player.pos.y, o.z), 0x7ff6ff, 0.8, 6, 0.8);
          if (at + 1 === 3) { p.flags[group] = true; this.banner('Puzzle Solved', 'The vault unseals'); this.audio.play('levelup'); }
          else this.message(`Rune ${at + 1} of 3 wakes.`);
        } else {
          this.runeProgress[group] = 0;
          this.audio.play('shadow', 0.5);
          this.message(group === 'rune_v' ? 'The runes fade. An inscription: "Sky feeds leaf, leaf feeds root."' : 'The runes fade. An inscription: "Wind, then star, then ice."');
        }
        break;
      }
      case 'dungeon':
        this.talk([{ who: o.name, text: 'A sealed dungeon: five chambers of guards, traps, a rune puzzle, a champion and a master.', choices: [{ text: 'Enter the dungeon', reply: 'The stones part.', flag: 'enter_dungeon' }, { text: 'Not yet', reply: 'The door waits.' }] }], () => {
          if (p.flags.enter_dungeon) {
            delete p.flags.enter_dungeon;
            p.pos = [o.x, this.player.pos.y, o.z + 4];
            void this.autosave().then(() => this.onSwitchMode('dungeon', { region: o.region }));
          }
        });
        break;
    }
  }

  checkThorns(x: number, z: number, element?: string) {
    if (element !== 'fire' || x > ARENA_ORIGIN / 2) return;
    const t = OBJECTS.find((o) => o.kind === 'thorns' && !this.profile.opened.includes(o.id) && Math.hypot(o.x - x, o.z - z) < 4);
    if (!t) return;
    this.profile.opened.push(t.id);
    this.world.opened.add(t.id);
    this.vfx.burst(new THREE.Vector3(t.x, groundHeight(t.x, t.z, 40) + 1, t.z), 0xff7a22, 140, 8, 0.7, 1.4, 4, 4);
    this.audio.play('fire');
    this.world.rebuildRegion(t.region);
    this.world.stream(this.player.pos.x, this.player.pos.z, true);
    this.message('The brambles burn away, revealing a hidden cache!');
  }

  catchFish(perfect: boolean) {
    const p = this.profile;
    const n = 1 + (perfect ? 1 : 0) + (this.weather === 'rain' ? 1 : 0);
    addItem(p, 'fish', n);
    if (perfect && Math.random() < 0.18) { addItem(p, 'pearl', 1); this.message('There is a pearl inside!'); }
    this.audio.play('splash');
    this.message(`Caught ${n} fish.`);
  }

  buy(id: string) {
    const entry = SHOP_STOCK.find((s) => s[0] === id);
    if (!entry || this.profile.gold < entry[1]) return false;
    this.profile.gold -= entry[1];
    addItem(this.profile, id, 1);
    this.audio.play('pickup');
    return true;
  }
  sell(id: string) {
    const it = ITEMS[id];
    if (!it || it.value <= 0 || !(this.profile.inv[id] > 0)) return;
    addItem(this.profile, id, -1);
    this.profile.gold += Math.ceil(it.value * 0.5);
    this.audio.play('pickup');
  }
  sellGear(uid: string) {
    const p = this.profile;
    const g = p.gear.find((x) => x.uid === uid);
    if (!g || Object.values(p.equipped).includes(uid)) return;
    p.gear = p.gear.filter((x) => x.uid !== uid);
    p.gold += gearSellValue(g);
    this.audio.play('pickup');
  }

  useItem(id: string) {
    const it = ITEMS[id];
    const p = this.profile, pl = this.player;
    if (!it?.use || !(p.inv[id] > 0)) return false;
    const u = it.use, s = pl.stats;
    if (u.heal) pl.hp = Math.min(s.maxHp, pl.hp + s.maxHp * u.heal);
    if (u.mana) pl.mana = Math.min(s.maxMana, pl.mana + s.maxMana * u.mana);
    if (u.stamina) pl.stamina = s.maxStamina;
    if (u.heat) pl.buffs.heatT = u.dur ?? 120;
    if (u.atk) { pl.buffs.atk = u.atk; pl.buffs.atkT = u.dur ?? 120; }
    if (u.def) { pl.buffs.def = u.def; pl.buffs.defT = u.dur ?? 120; }
    if (u.ult) pl.ult = 100;
    addItem(p, id, -1);
    this.audio.play('light', 0.6);
    this.vfx.burst(new THREE.Vector3(pl.pos.x, pl.pos.y + 1, pl.pos.z), 0x8aff9a, 24, 3, 0.35, 0.8, 3);
    return true;
  }
  quickPotion() {
    if (!(this.profile.inv.potion > 0)) { this.message('No Healing Draughts left.'); return; }
    if (this.player.hp >= this.player.stats.maxHp) return;
    this.useItem('potion');
  }

  fastTravel(wsId: string) {
    const o = OBJECTS.find((x) => x.id === wsId);
    if (!o || !this.profile.waystones.includes(wsId)) return;
    if (this.actors.some((a) => a instanceof Boss && a.engaged) || DEFEAT_MODES.includes(this.mode)) { this.message('You cannot travel now.'); return; }
    this.warp(o.x, o.z + 3);
    useUI.setState({ panel: null });
    this.banner(o.name, REGIONS[o.region].name);
  }

  autosave(slot: Slot = 'auto') {
    if (this.mode !== 'story' || !this.profile) return Promise.resolve();
    const pl = this.player;
    if (pl.alive && !this.bounds && pl.pos.x < ARENA_ORIGIN / 2) {
      this.profile.pos = [pl.pos.x, Math.round(pl.pos.y * 100) / 100, pl.pos.z];
    }
    return saveProfile(slot, this.profile);
  }

  // ------------------------------------------------------------------ world population
  private buildSpawners() {
    for (const id of REGION_IDS) {
      const R = REGIONS[id], pool = REGION_SPAWNS[id];
      let made = 0;
      for (let i = 0; i < 160 && made < 24; i++) {
        const def = CREATURES[pool[made % pool.length]];
        let x = R.cx + (hash(i, R.cx + 3) - 0.5) * 250, z = R.cz + (hash(R.cz + 7, i) - 0.5) * 250;
        if (id === 'celestial') {
          const isl = ISLANDS[[0, 1, 2, 3, 4][i % 5]];
          const a = hash(i, 5) * 6.28;
          x = isl.x + Math.cos(a) * isl.r * 0.65; z = isl.z + Math.sin(a) * isl.r * 0.65;
          if (i % 5 === 0 && def.temper !== 'passive') continue;
        } else {
          if (Math.hypot(x - TOWNS[id].x, z - TOWNS[id].z) < 48) continue;
          const liq = liquidAt(x, z), h = terrainHeight(x, z);
          if (def.body === 'fish') { x = -385 - hash(i, 2) * 40; z = -90 + hash(i, 4) * 180; }
          else if ((liq && h < liq.level) || Math.abs(h - R.base) > 7) continue;
        }
        if (Object.values(BOSSES).some((b) => Math.hypot(x - b.arena[0], z - b.arena[1]) < 36)) continue;
        this.spawners.push({ id: def.id, x, z, count: def.pack ?? 1, members: [], active: false, nextAt: 0 });
        made++;
      }
    }
    // A few guaranteed encounters near the starting village.
    for (const [id, x, z] of [['deer', -38, 34], ['wolf', 66, 20], ['goblin', 24, 72], ['bird', -18, 24], ['goblin', -75, 10]] as const) this.spawners.push({ id, x, z, count: CREATURES[id].pack ?? 1, members: [], active: false, nextAt: 0 });
  }

  private updateSpawns() {
    if (this.mode !== 'story' && this.mode !== 'free') return;
    if (!this.spawners.length) this.buildSpawners();
    const p = this.player.pos;
    let count = this.actors.length;
    for (const s of this.spawners) {
      const d = Math.hypot(s.x - p.x, s.z - p.z);
      if (s.active) {
        if (s.members.every((m) => m.remove && m.alive)) { s.active = false; s.members = []; }
        else if (s.members.every((m) => !m.alive)) { s.active = false; s.nextAt = this.time + 100; }
        else if (d > 140 && s.members.every((m) => m.distTo(p.x, p.z) > 110)) { s.members.forEach((m) => (m.remove = true)); s.active = false; }
      } else if (d < 75 && d > 26 && this.time >= s.nextAt && count < 30) {
        s.active = true;
        s.members = [];
        for (let i = 0; i < s.count; i++) {
          const e = this.spawnCreature(s.id, s.x + Math.cos(i * 2.4) * i * 1.6, s.z + Math.sin(i * 2.4) * i * 1.6, { rare: Math.random() < 0.035 + computeStats(this.profile).luck * 0.0008 });
          if (e) { s.members.push(e); count++; }
        }
      }
    }
    // quest-critical encounter
    if (this.mode === 'story') {
      const st = this.quests.step('prologue');
      if (st?.type === 'kill' && !this.actors.some((a) => a instanceof Enemy && a.def.id === 'blightwolf' && a.alive) && Math.hypot(p.x - 42, p.z - 44) < 70) {
        const e = this.spawnCreature('blightwolf', 50, 52, { aggro: true, level: 1 });
        if (e) { e.hp = e.maxHp = 150; e.atkMult = 0.6; this.banner('Corrupted Beast', 'Ctrl or C to dodge · V to parry'); }
      }
    }
    // bosses that live in the world
    for (const def of Object.values(BOSSES)) {
      const live = this.worldBosses.get(def.id);
      const d = Math.hypot(def.arena[0] - p.x, def.arena[1] - p.z);
      if (live) {
        if (live.remove) this.worldBosses.delete(def.id);
        else if (d > 150 && !live.engaged) { live.remove = true; this.worldBosses.delete(def.id); }
        continue;
      }
      if (d > 110 || (this.bossCooldown.get(def.id) ?? 0) > this.time) continue;
      let want: boolean;
      if (this.mode === 'free') want = true;
      else if (def.hidden) want = !this.profile.bosses.includes(def.id);
      else {
        const st = this.quests.mainActive() ? this.quests.step(this.quests.mainActive()!.id) : null;
        want = st?.type === 'boss' && st.boss === def.id;
        if (!want && d < 30 && !this.profile.bosses.includes(def.id)) this.hint(`Something vast sleeps beneath this arena. The story will wake ${def.name}.`);
      }
      if (def.nightOnly && !this.isNight()) {
        if (want && d < 30) this.hint(`${def.name} only walks at night. Rest at an inn or wait for dusk.`);
        continue;
      }
      if (want) this.worldBosses.set(def.id, this.spawnBoss(def.id, def.arena[0], def.arena[1], 1));
    }
  }

  private updateNpcs(dt: number) {
    if (this.bounds) return;
    const p = this.player.pos;
    for (const def of NPCS) {
      const d = Math.hypot(def.x - p.x, def.z - p.z);
      let n = this.npcs.get(def.id);
      if (d < 55 && !n) {
        const rig = buildHumanoid({ skin: 0xf2cdb0, hair: def.hair, tunic: def.color, pants: 0x3a3344, accent: 0xc9a25a, style: def.role === 'elder' || def.role === 'healer' ? 'robe' : 'npc', outline: true });
        const marker = new Geo().gem(0xffffff, 0.22, { s: [1, 1.7, 1] }).mesh(sharedGlow.clone(), false);
        const y = groundHeight(def.x, def.z, 40);
        rig.root.position.set(def.x, y, def.z);
        marker.position.y = 2.55;
        rig.root.add(marker);
        if (def.id === 'kaelen') rig.setWeapon?.('sword');
        this.actorRoot.add(rig.root);
        n = { def, rig, marker, y };
        this.npcs.set(def.id, n);
      } else if (n && d > 70) {
        disposeObject(n.rig.root);
        this.npcs.delete(def.id);
        continue;
      }
      if (!n) continue;
      n.rig.animate({ t: this.time + def.x, dt, speed: 0, action: 'idle', phase: 0 });
      const want = d < 8 ? Math.atan2(p.x - def.x, p.z - def.z) : Math.atan2(-(def.x - TOWNS[this.region].x), -(def.z - TOWNS[this.region].z));
      let diff = want - n.rig.root.rotation.y;
      diff = Math.atan2(Math.sin(diff), Math.cos(diff));
      n.rig.root.rotation.y += diff * Math.min(1, dt * 4);
      const mark = this.mode === 'story' ? this.quests.npcMarker(def.id) : null;
      n.marker.visible = !!mark;
      if (mark) {
        (n.marker.material as THREE.MeshBasicMaterial).color.set(mark === '?' ? 0x66ff9a : 0xffcc33);
        n.marker.rotation.y = this.time * 3;
      }
    }
  }

  private findInteract() {
    const p = this.player.pos;
    let best: Interact | null = null, bd = 1e9;
    const consider = (i: Interact, range: number) => {
      const d = Math.hypot(i.x - p.x, i.z - p.z);
      if (d < range && d < bd && (i.y === undefined || Math.abs(i.y - p.y) < 3.5)) { bd = d; best = i; }
    };
    for (const i of this.interacts) consider(i, 3.6);
    if (!this.bounds && (this.mode === 'story' || this.mode === 'free')) {
      for (const n of this.npcs.values()) consider({ x: n.def.x, z: n.def.z, y: n.y, label: `Talk to ${n.def.name}`, fn: () => this.talkTo(n.def) }, 3.2);
      for (const o of OBJECTS) {
        if (Math.abs(o.x - p.x) > 6 || Math.abs(o.z - p.z) > 6) continue;
        if ((o.kind === 'chest' || o.kind === 'thorns') && this.profile.opened.includes(o.id)) continue;
        if (o.id === 'chest_thorn' && !this.profile.opened.includes('thorn1')) continue;
        const verb = { waystone: 'Attune', chest: 'Open', ore: 'Mine', herb: 'Gather', fishing: 'Fish at', record: 'Read', rune: 'Activate', campfire: 'Cook at', board: 'Read', dungeon: 'Enter', brazier: 'Warm at', thorns: 'Inspect', relic: 'Examine', storage: 'Open' }[o.kind];
        const mesh = this.world.object(o.id);
        consider({ x: o.x, z: o.z, y: mesh?.position.y, label: `${verb} ${o.name}`, fn: () => this.useObject(o) }, o.kind === 'thorns' ? 4.5 : 3);
      }
      // a climbable tower's treasure
      for (const c of CLIMBS) {
        if (!this.profile.opened.includes(c.id)) consider({ x: c.x, z: c.z, y: c.top, label: 'Open summit cache', fn: () => {
          this.profile.opened.push(c.id);
          const got = [grant(this.profile, 'gear_epic', 1), grant(this.profile, 'starmetal', 2), grant(this.profile, 'gold', 250)];
          this.audio.play('pickup');
          useUI.getState().toast(got.join(' · '), 'good');
        } }, 3);
      }
    }
    this.current = best;
  }

  private discover() {
    const p = this.player.pos, prof = this.profile;
    const add = (name: string, sub: string) => {
      if (prof.discovered.includes(name)) return;
      prof.discovered.push(name);
      this.banner(name, sub);
      const g = addXp(prof, 40);
      if (g) this.levelUp(g);
    };
    for (const id of REGION_IDS) if (Math.hypot(p.x - TOWNS[id].x, p.z - TOWNS[id].z) < 30) add(TOWNS[id].name, 'Settlement discovered');
    for (const o of OBJECTS) if ((o.kind === 'dungeon' || o.kind === 'record' || o.secret) && Math.hypot(p.x - o.x, p.z - o.z) < 12 && Math.abs(p.y - groundHeight(o.x, o.z, 40, 40)) < 6) add(o.name, o.secret ? 'Secret discovered' : 'Location discovered');
    for (const b of Object.values(BOSSES)) if (!b.hidden && Math.hypot(p.x - b.arena[0], p.z - b.arena[1]) < 30) add(`${b.name}'s Territory`, 'Lair discovered');
    for (const a of this.actors) if (a.alive && a.distTo(p.x, p.z) < 22) {
      const id = a instanceof Enemy ? a.def.id : a instanceof Boss ? a.def.id : null;
      if (id && !prof.bestiary[id]) { prof.bestiary[id] = { seen: 1, kills: 0 }; this.message(`Bestiary: ${a.name} recorded.`); }
    }
    // optional hunt clues in the story world
    if ((this.mode === 'story' || this.mode === 'free') && !this.bounds) {
      for (const [boss, trail] of Object.entries(HUNT_TRAILS)) {
        trail.forEach((c, i) => {
          const key = `clue_${boss}_${i}`;
          if (!prof.flags[key] && Math.hypot(p.x - c.pos[0], p.z - c.pos[1]) < 4) {
            prof.flags[key] = true;
            useUI.getState().toast(`Tracks: ${c.clue}`, 'good');
            this.audio.play('pickup');
          }
        });
      }
    }
  }

  private cycleLock() {
    if (this.lockTarget) {
      this.lockTarget = null;
      return;
    }
    let best: Actor | null = null, score = 1e9;
    for (const a of this.actors) {
      if (!a.alive || !a.targetable || (a instanceof Enemy && a.def.temper === 'passive')) continue;
      const d = a.distTo(this.player.pos.x, this.player.pos.z);
      if (d > 40) continue;
      const ang = Math.atan2(a.pos.x - this.player.pos.x, a.pos.z - this.player.pos.z);
      const off = Math.abs(Math.atan2(Math.sin(ang - this.cameraYaw), Math.cos(ang - this.cameraYaw)));
      const s = d + off * 14 - (a instanceof Boss ? 20 : 0);
      if (s < score) { score = s; best = a; }
    }
    this.lockTarget = best;
    if (best) this.audio.play('ui');
  }

  // ------------------------------------------------------------------ frame
  update(rawDt: number) {
    if (!this.running) return;
    const raw = Math.min(rawDt, 0.05);
    this.fps += (1 / Math.max(0.001, rawDt) - this.fps) * 0.05;
    const ui = useUI.getState();
    const paused = !!ui.panel || !!ui.dialogue || ui.screen !== 'game';
    this.input.enabled = !paused;
    if (paused) {
      if (this.introBoss) this.introBoss = null;
      this.input.endFrame();
      this.hudAcc += raw;
      if (this.hudAcc > 0.2) { this.hudAcc = 0; this.pushHud(); }
      return;
    }
    let scale = 1;
    if (this.hitstopT > 0) { this.hitstopT -= raw; scale = 0.05; }
    else if (this.slowT > 0) { this.slowT -= raw; scale = this.slowScale; }
    const dt = raw * scale;
    this.time += dt;
    this.profile.playTime += raw;
    this.profile.time = (this.profile.time + dt / 30) % 24;

    const i = this.input;
    const sens = this.settings.sensitivity;
    this.cameraYaw -= i.dx * 0.0028 * sens;
    this.cameraPitch = THREE.MathUtils.clamp(this.cameraPitch + i.dy * 0.0022 * sens, -0.45, 1.2);
    if (i.held.has('ArrowLeft')) this.cameraYaw += raw * 2.4;
    if (i.held.has('ArrowRight')) this.cameraYaw -= raw * 2.4;
    if (i.held.has('ArrowUp')) this.cameraPitch = Math.max(-0.45, this.cameraPitch - raw * 1.4);
    if (i.held.has('ArrowDown')) this.cameraPitch = Math.min(1.2, this.cameraPitch + raw * 1.4);
    if (i.pressed('lock')) this.cycleLock();
    if (this.lockTarget && (!this.lockTarget.alive || !this.lockTarget.targetable && !(this.lockTarget instanceof Boss) || this.lockTarget.distTo(this.player.pos.x, this.player.pos.z) > 48)) this.lockTarget = null;

    const due = this.timers.filter((t) => t.at <= this.time);
    this.timers = this.timers.filter((t) => t.at > this.time);
    due.forEach((t) => t.fn());

    if (!this.bounds) this.world.stream(this.player.pos.x, this.player.pos.z);
    this.player.update(dt);
    for (const a of [...this.actors]) {
      a.update(this, dt);
      if (this.corral && !(a instanceof Boss)) this.corral(a.pos);
    }
    this.actors = this.actors.filter((a) => (a.remove ? (disposeObject(a.rig.root), false) : true));
    this.combat.update(dt);
    this.updateNpcs(dt);
    this.modeObj?.update(dt);

    this.spawnAcc += raw;
    if (this.spawnAcc > 0.5) {
      this.spawnAcc = 0;
      this.updateSpawns();
      if (!this.bounds) {
        const id = cellRegion(this.player.pos.x, this.player.pos.z);
        if (id && id !== this.region) { this.region = id; this.banner(REGIONS[id].name, `Recommended level ${REGIONS[id].level}`); this.weatherT = 0; }
        this.discover();
        if (this.mode === 'story') this.quests.onReach(this.player.pos.x, this.player.pos.z);
      }
    }
    this.weatherT -= raw;
    if (this.weatherT <= 0) {
      this.weatherT = 70 + Math.random() * 60;
      const list = REGIONS[this.region].weather;
      this.weather = list[Math.floor(Math.random() * list.length)];
    }

    this.findInteract();
    const prompt = this.current ? this.current.label : null;
    if (prompt !== ui.prompt) useUI.setState({ prompt });
    if (i.pressed('interact') && this.current && this.player.alive) this.current.fn();

    this.updateCamera(raw, dt);
    this.world.update(raw, this.player.pos, this.camera.position, this.profile.time, this.bounds ? 'clear' : this.weather, this.region);
    this.vfx.update(dt, this.camera, this.overlay.clientWidth, this.overlay.clientHeight);

    // quest beacon
    const mk = this.modeObj?.marker?.() ?? (this.mode === 'story' && !this.bounds ? this.quests.target() : null);
    this.trackedMarker.visible = !!mk && Math.hypot(mk.x - this.player.pos.x, mk.z - this.player.pos.z) > 9;
    if (mk) this.trackedMarker.position.set(mk.x, groundHeight(mk.x, mk.z, 60), mk.z);

    const bossFight = this.actors.some((a) => a instanceof Boss && a.alive && a.engaged);
    const combat = this.actors.some((a) => a instanceof Enemy && a.alive && a.aggro && a.distTo(this.player.pos.x, this.player.pos.z) < 30);
    if (combat) this.player.enterCombat();
    this.audio.setMusic(REGIONS[this.region].music, bossFight ? 2 : combat ? 1 : 0);
    const wet = this.weather === 'rain' || this.weather === 'storm';
    this.audio.setAmbience(this.bounds ? 0.01 : wet ? 0.12 : this.weather === 'snow' ? 0.07 : 0.025, wet ? 2500 : 420);
    if (!this.bounds && this.weather === 'storm' && Math.random() < raw * 0.08) { this.flash('rgba(220,230,255,0.45)'); this.audio.play('slam', 0.6); }

    this.saveAcc += raw;
    if (this.saveAcc > 45 && this.player.alive && !bossFight) { this.saveAcc = 0; void this.autosave(); }

    this.hudAcc += raw;
    if (this.hudAcc > 0.1) { this.hudAcc = 0; this.pushHud(); this.drawMinimap(); }
    i.endFrame();
  }

  private updateCamera(raw: number, dt: number) {
    const pl = this.player;
    const cam = this.camera;
    const intro = this.introBoss;
    if (intro && intro.state === 'intro' && intro.alive) {
      const a = intro.t * 0.35 + Math.atan2(pl.pos.x - intro.pos.x, pl.pos.z - intro.pos.z) - 0.5;
      const d = intro.radius * 2 + 9 - intro.t * 0.9;
      const want = new THREE.Vector3(intro.pos.x + Math.sin(a) * d, intro.pos.y + 3 + intro.t * 0.5, intro.pos.z + Math.cos(a) * d);
      cam.position.lerp(want, Math.min(1, raw * 5));
      cam.lookAt(intro.pos.x, intro.pos.y + intro.def.size * 1.3, intro.pos.z);
      if (intro.t < dt * 2 + 0.05) this.banner(intro.def.name, intro.def.intro);
      return;
    }
    if (this.lockTarget) {
      const t = this.lockTarget;
      const want = Math.atan2(t.pos.x - pl.pos.x, t.pos.z - pl.pos.z);
      const d = Math.atan2(Math.sin(want - this.cameraYaw), Math.cos(want - this.cameraYaw));
      this.cameraYaw += d * Math.min(1, raw * 5);
    }
    const bossNear = this.actors.some((a) => a instanceof Boss && a.alive && a.engaged);
    this.camDist += ((bossNear ? 11.5 : pl.riding ? 9.5 : 7.2) - this.camDist) * Math.min(1, raw * 3);
    const target = new THREE.Vector3(pl.pos.x, pl.pos.y + 1.75, pl.pos.z);
    const cp = Math.cos(this.cameraPitch), sp = Math.sin(this.cameraPitch);
    const dir = new THREE.Vector3(-Math.sin(this.cameraYaw) * cp, sp, -Math.cos(this.cameraYaw) * cp);
    let dist = this.camDist;
    // pull in when terrain would block the view
    for (let s = 1; s <= 8; s++) {
      const d = (this.camDist * s) / 8;
      const x = target.x + dir.x * d, y = target.y + dir.y * d, z = target.z + dir.z * d;
      if (y < groundHeight(x, z, y) + 0.3 && x < ARENA_ORIGIN / 2) { dist = Math.max(2.2, d - 0.8); break; }
    }
    const wall = this.phys.wallDistance(target.x, target.y, target.z, dir.x, dir.y, dir.z, dist);
    if (wall < dist) dist = Math.max(1.6, wall - 0.35);
    const pos = target.clone().addScaledVector(dir, dist);
    pos.y = Math.max(pos.y, pos.x < ARENA_ORIGIN / 2 ? terrainHeight(pos.x, pos.z) + 0.5 : 0.4);
    if (this.bounds) {
      // keep the camera inside dungeon side walls
      if (this.mode === 'dungeon') {
        pos.x = THREE.MathUtils.clamp(pos.x, AX - 15.8, AX + 15.8);
        if (pos.z > 16) { pos.y += (pos.z - 16) * 0.45; pos.z = 16; }
      }
    }
    cam.position.lerp(pos, Math.min(1, raw * 18));
    const s = this.shakeAmt * this.settings.shake;
    if (s > 0.001) cam.position.add(new THREE.Vector3((Math.random() - 0.5) * s * 0.55, (Math.random() - 0.5) * s * 0.55, (Math.random() - 0.5) * s * 0.55));
    this.shakeAmt = Math.max(0, this.shakeAmt - raw * 2.8);
    cam.lookAt(target.x + Math.sin(this.cameraYaw) * 1.2, target.y - 0.15, target.z + Math.cos(this.cameraYaw) * 1.2);
  }

  pushHud() {
    const p = this.profile, pl = this.player, s = pl.stats;
    const w = WEAPONS[p.weapon];
    const els = ELEMENT_SKILLS[p.element];
    const boss = this.actors.find((a) => a instanceof Boss && a.alive && a.engaged) as Boss | undefined;
    const t = this.lockTarget && !(this.lockTarget instanceof Boss) ? this.lockTarget : null;
    let quest: Hud['quest'] = null;
    if (this.mode === 'story') {
      const id = this.quests.active(p.tracked) ? p.tracked : this.quests.activeList()[0]?.id;
      if (id) {
        p.tracked = id;
        const st = this.quests.step(id)!;
        const tg = this.quests.target(id);
        quest = { name: QUEST_BY_ID[id].name, text: st.text, progress: this.quests.progress(id), dist: tg ? Math.round(Math.hypot(tg.x - pl.pos.x, tg.z - pl.pos.z)) : null };
      }
    }
    const b = this.input.bindings;
    const label = (c: string) => c.replace('Key', '');
    const skill = (key: string, name: string, cd: number, max: number, mana: number, icon: string, ultLocked = false) => ({ key, name, cd, max, ready: cd <= 0 && pl.mana >= mana && !ultLocked, icon });
    const buffs: string[] = [];
    if (pl.buffs.atkT > 0) buffs.push(`⚔ Attack +${Math.round(pl.buffs.atk * 100)}% ${Math.ceil(pl.buffs.atkT)}s`);
    if (pl.buffs.defT > 0) buffs.push(`🛡 Defence +${Math.round(pl.buffs.def * 100)}% ${Math.ceil(pl.buffs.defT)}s`);
    if (pl.buffs.heatT > 0) buffs.push(`🌿 Heat ward ${Math.ceil(pl.buffs.heatT)}s`);
    if (pl.empower > 0) buffs.push('✦ Counter ready');
    if (p.weapons[p.weapon].durability < 20) buffs.push('⚠ Weapon needs repair');
    const hud: Hud = {
      hp: pl.hp, maxHp: s.maxHp, mana: pl.mana, maxMana: s.maxMana, stamina: pl.stamina, maxStamina: s.maxStamina, ult: pl.ult,
      xp: p.xp, xpNext: xpToNext(p.level), level: p.level, gold: p.gold, potions: p.inv.potion ?? 0,
      weapon: w.name, weaponIcon: w.icon, element: ELEMENTS[p.element].name, elementCss: ELEMENTS[p.element].css,
      skills: [
        skill(label(b.ability), w.ability.name, pl.cd.ability, w.ability.cd, w.ability.mana, w.icon),
        skill(label(b.skill1), els[0].name, pl.cd.skill1, els[0].cd, els[0].mana, ELEMENTS[p.element].icon),
        skill(label(b.skill2), els[1].name, pl.cd.skill2, els[1].cd, els[1].mana, ELEMENTS[p.element].icon),
        skill(label(b.ultimate), els[2].name, 0, 1, 0, '🌟', pl.ult < 100),
      ],
      weapons: WEAPON_IDS.map((id) => ({ icon: WEAPONS[id].icon, owned: p.weapons[id].owned, active: id === p.weapon })),
      combo: pl.combo, charge: pl.charging ? pl.charging / (w.chargeMax || 1) : 0,
      region: this.bounds ? 'Arena' : REGIONS[this.region].name, hour: p.time, weather: this.weather,
      boss: boss ? { name: boss.name, title: boss.def.title, phase: `Phase ${boss.phase + 1} · ${boss.phaseTitle}`, hp: Math.max(0, boss.hp), max: boss.maxHp, poise: boss.staggerT > 0 ? 1 : boss.poise / boss.poiseMax, enraged: boss.enraged, armored: boss.armored, exposed: boss.exposed } : null,
      target: t && !(t instanceof Dummy) ? { name: t.name, hp: Math.max(0, t.hp), max: t.maxHp, level: t.level } : null,
      quest, mode: this.modeObj?.hud() ?? null, locked: !!this.lockTarget, pointerLocked: this.input.locked, swimming: pl.swimming, buffs, fps: Math.round(this.fps),
      heading: this.cameraYaw,
    };
    useUI.setState({ hud });
  }

  // ------------------------------------------------------------------ maps
  computeMap() {
    if (this.mapImage) return;
    const N = 300;
    const c = document.createElement('canvas');
    c.width = c.height = N;
    const ctx = c.getContext('2d')!;
    const img = ctx.createImageData(N, N);
    const col = new THREE.Color(), c2 = new THREE.Color();
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const x = -450 + i * 3, z = -450 + j * 3;
      const id = cellRegion(x, z);
      const h = terrainHeight(x, z);
      const R = id ? REGIONS[id] : null;
      col.set(R ? R.ground : 0x2a5d80);
      if (R) {
        col.lerp(c2.set(R.ground2), noise(x * 0.09, z * 0.09) > 0.55 ? 0.8 : 0);
        const rise = h - R.base;
        if (rise > 7) col.set(R.rock).multiplyScalar(0.9 + Math.min(0.5, (rise - 7) / 30));
        if (roadDistance(x, z) < 3.5 && id !== 'celestial') col.set(0xd9c08a);
        const liq = liquidAt(x, z);
        if (liq && h < liq.level) col.set(liq.kind === 'lava' ? 0xff6a1a : 0x3a8fc0);
        if (id === 'celestial') {
          const top = groundHeight(x, z, 100, 100);
          col.set(top > 0 ? 0x9fd58a : 0xb9c4ee);
        }
        if (groundHeight(x, z, 100, 100) > h + 1) col.set(id === 'celestial' ? 0x9fd58a : 0xcfc7b2);
      }
      const shade = R ? 1 + THREE.MathUtils.clamp((terrainHeight(x - 3, z - 3) - h) * -0.04, -0.2, 0.2) : 1;
      const k = (j * N + i) * 4;
      img.data.set([Math.min(255, col.r ** (1 / 2.2) * 255 * shade), Math.min(255, col.g ** (1 / 2.2) * 255 * shade), Math.min(255, col.b ** (1 / 2.2) * 255 * shade), 255], k);
    }
    ctx.putImageData(img, 0, 0);
    this.mapImage = c;
  }

  private drawMinimap() {
    const cv = this.minimap;
    if (!cv || !this.mapImage) return;
    const ctx = cv.getContext('2d')!;
    const S = cv.width, R = S / 2;
    const p = this.player.pos;
    const arena = p.x > ARENA_ORIGIN / 2;
    const scale = S / (arena ? 70 : 110);
    ctx.clearRect(0, 0, S, S);
    ctx.save();
    ctx.beginPath(); ctx.arc(R, R, R - 2, 0, 6.29); ctx.clip();
    ctx.fillStyle = arena ? '#2a2438' : '#1d2b3a';
    ctx.fillRect(0, 0, S, S);
    ctx.translate(R, R);
    ctx.rotate(this.cameraYaw - Math.PI);
    if (!arena) ctx.drawImage(this.mapImage, (-450 - p.x) * scale, (-450 - p.z) * scale, 900 * scale, 900 * scale);
    const dot = (x: number, z: number, color: string, r: number) => {
      let dx = (x - p.x) * scale, dz = (z - p.z) * scale;
      const d = Math.hypot(dx, dz);
      if (d > R - 8) { dx *= (R - 8) / d; dz *= (R - 8) / d; }
      ctx.fillStyle = color; ctx.beginPath(); ctx.arc(dx, dz, r, 0, 6.29); ctx.fill();
    };
    for (const a of this.actors) if (a.alive && a.distTo(p.x, p.z) < 55) dot(a.pos.x, a.pos.z, a instanceof Boss ? '#ff3d81' : a instanceof Enemy && a.aggro ? '#ff5a4a' : a instanceof Enemy && a.def.temper === 'passive' ? '#c8ffb0' : '#ffb347', a instanceof Boss ? 6 : 2.6);
    for (const n of this.npcs.values()) dot(n.def.x, n.def.z, n.marker.visible ? '#ffd21f' : '#7fd8ff', 3);
    if (!arena) for (const o of OBJECTS) if (o.kind === 'waystone' && this.profile.waystones.includes(o.id) && Math.hypot(o.x - p.x, o.z - p.z) < 80) dot(o.x, o.z, '#66f0ff', 3.5);
    const mk = this.modeObj?.marker?.() ?? (this.mode === 'story' && !arena ? this.quests.target() : null);
    if (mk) dot(mk.x, mk.z, '#ffd76a', 5);
    ctx.restore();
    ctx.save();
    ctx.translate(R, R);
    ctx.rotate(this.cameraYaw - this.player.yaw);
    ctx.fillStyle = '#fff'; ctx.strokeStyle = '#1a1030'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(0, -8); ctx.lineTo(6, 7); ctx.lineTo(0, 3); ctx.lineTo(-6, 7); ctx.closePath(); ctx.stroke(); ctx.fill();
    ctx.restore();
  }

  /** Read-only summary used by tests and the debug hook. */
  snapshot() {
    return {
      mode: this.mode, region: this.region, pos: this.player.pos.toArray(), hp: this.player.hp, actors: this.actors.length,
      bosses: this.actors.filter((a) => a instanceof Boss).map((a) => ({ name: a.name, hp: a.hp, state: (a as Boss).state })),
      chunks: this.world.stats.chunks, regions: this.world.stats.regions,
      calls: this.renderer.info.render.calls, tris: this.renderer.info.render.triangles, storyBosses: STORY_BOSSES.length,
    };
  }

  dispose() {
    this.stopSession();
    this.input.dispose();
    this.audio.dispose();
    this.vfx.dispose();
    this.combat.dispose();
    this.world.dispose();
    this.phys.dispose();
    this.scene.remove(this.actorRoot, this.props, this.arena, this.player.rig.root, this.player.mount.root, this.trackedMarker);
  }
}
