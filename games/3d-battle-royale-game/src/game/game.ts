import * as THREE from 'three';
import {
  WEAPONS, MODES, DIFFS, BOT_NAMES, SHIRTS, RARITY_COLORS,
  MAPS, getMap, BIOME_SKY, BIOME_MAP_PALETTE, DEFAULT_MAP, getOperator,
  type MapDef, type ModeDef, type Difficulty, type WeaponId, type WeaponDef, type VehicleType, type AmmoType,
} from './data';
import { Actor, Vehicle, type Loot, type Phase } from './actor';
import { World, rayCyl } from './world';
import { FX } from './fx';
import { makeHuman, setHumanWeapon, setHumanTag, disposeHumanTag, makePlane, makeVehicle, weaponModel, basic, makeLootBox, makeSupplyItem, mat } from './models';
import { sfx, setEngine, setVolume } from './audio';
import { updateBot, initBot } from './bots';
import { getSettings, saveSettings, getOperatorSel, type Settings } from './storage';

export type GameState = 'menu' | 'playing' | 'paused' | 'over';

export interface Hud {
  alive: number; total: number; kills: number; score: number;
  hp: number; armor: number; phase: Phase;
  weapon: string; wid: WeaponId; mag: number; reserve: number; isGun: boolean;
  slots: { id: WeaponId | null; active: boolean }[];
  gren: number; bomb: number; medkits: number; heal: number; reload: number;
  zoneLabel: string; zoneTime: number; zoneKind: 'wait' | 'shrink' | 'final'; inZone: boolean;
  prompt: string | null; speed: number; vehicle: string | null; vehHp: number; alt: number;
  scoped: boolean; hint: string | null; touchAct: boolean;
  spread: number;
  heading: number;
  streak: number;
  streakLeft: number;
  teamMode: boolean;
  teamAlive: number;
  foeAlive: number;
  myScore: number;
  foeScore: number;
  scoreLimit: number;
  respawnLeft: number;
  spectating: boolean;
  overtimeHint: boolean;
  deathRecap: { src: string; wp: string; dmg: number; head: boolean; t: number }[];
}
export interface Result {
  win: boolean; place: number; total: number; kills: number; dmg: number; time: number; score: number; mode: string; map: string; hs: number;
}
export interface UI {
  onHud(h: Hud): void;
  onFeed(text: string, kind: string): void;
  onToast(t: string, sub: string, kind: string): void;
  onState(s: GameState): void;
  onOver(r: Result): void;
  onHit(kill: boolean, head: boolean): void;
  onHurt(zone: boolean, from?: number): void;
  onPick(text: string, color: number): void;
}

interface Zone {
  cx: number; cz: number; r: number;
  fx: number; fz: number; fr: number;
  tx: number; tz: number; tr: number;
  phase: number; stage: 'wait' | 'shrink' | 'final'; t: number; dur: number; dps: number;
}
interface Plane { dx: number; dz: number; sx: number; sz: number; len: number; p: number; speed: number; alt: number; x: number; z: number; mesh: THREE.Group }
interface Proj { x: number; y: number; z: number; vx: number; vy: number; vz: number; fuse: number; owner: Actor; type: 'grenade' | 'bomb'; mesh: THREE.Mesh; trail: number }

const SPHERE = new THREE.SphereGeometry(1, 12, 9);
const RING = new THREE.RingGeometry(0.55, 0.8, 24).rotateX(-Math.PI / 2);
const BEAM = new THREE.CylinderGeometry(0.25, 0.25, 40, 8, 1, true).translate(0, 20, 0);
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const rnd = (a: number, b: number) => a + Math.random() * (b - a);

export class Game {
  canvas: HTMLCanvasElement;
  minimap: HTMLCanvasElement;
  overlay: HTMLElement;
  ui: UI;
  isTouch: boolean;
  renderer: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  camera: THREE.PerspectiveCamera;
  fx: FX;
  sky!: THREE.Mesh;
  sun!: THREE.DirectionalLight;
  weather: 'clear' | 'rain' = 'clear';
  rain: THREE.InstancedMesh | null = null;
  rainDrops: { x: number; y: number; z: number; s: number }[] = [];
  clouds: THREE.InstancedMesh[] = [];
  hemi!: THREE.HemisphereLight;
  private rDummy = new THREE.Object3D();
  worldGroup = new THREE.Group();
  actorGroup = new THREE.Group();
  world!: World;
  mode: ModeDef = MODES[0];
  mapDef: MapDef = MAPS[0];
  diff: Difficulty = 'normal';
  botSkill = 0.8;
  playerName = 'YOU';
  playerOperator = getOperatorSel();
  state: GameState = 'menu';
  actors: Actor[] = [];
  vehicles: Vehicle[] = [];
  loot: Loot[] = [];
  projs: Proj[] = [];
  player!: Actor;
  plane: Plane | null = null;
  zone!: Zone;
  zoneMesh: THREE.Mesh | null = null;
  zoneTex: THREE.CanvasTexture | null = null;
  time = 0;
  endAt = 0;
  finished = false;
  airdropAt = 0;
  lastPlayerShot = -10;
  airdrops: { x: number; z: number }[] = [];
  lootId = 0;
  hs = 0;
  bonusScore = 0;
  /** arena modes: kills per team */
  teamScore: Record<number, number> = {};
  /** true when player's team won (used when player is dead but team survived) */
  pendingWin: boolean | null = null;
  /** arena time limit tied → next kill wins */
  overtime = false;

  keys = new Set<string>();
  input = { fire: false, ads: false, jump: false, brake: false, sprint: false, mx: 0, my: 0, lookX: 0, lookY: 0 };
  prevFire = false;
  locked = false;
  noLock = false;
  lastLook = 0;
  mapOpen = false;
  fullmap: HTMLCanvasElement | null = null;
  deathRecap: { src: string; wp: string; dmg: number; head: boolean; t: number }[] = [];
  settings: Settings = getSettings();

  camYaw = 0;
  camPitch = 0;
  camDist = 4;
  shake = 0;
  fov = 72;
  slow = 0;
  lastKillT = -10;
  streak = 0;
  hudT = 0;
  mapT = 0;
  cleanT = 0;
  raf = 0;
  lastT = 0;
  perfAcc = 0;
  perfN = 0;
  pr = 1;
  maxPr = 1;
  camTmp = new THREE.Vector3();
  camDir = new THREE.Vector3();
  playerJumpAt = 0.92; // auto-eject near end of flight; SPACE ejects anytime
  lastKillInfo = '';
  dmgTaken = 0;

  constructor(canvas: HTMLCanvasElement, minimap: HTMLCanvasElement, overlay: HTMLElement, ui: UI, isTouch: boolean) {
    this.canvas = canvas;
    this.minimap = minimap;
    this.overlay = overlay;
    this.ui = ui;
    this.isTouch = isTouch;
    setVolume(this.settings.vol);
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: !isTouch, powerPreference: 'high-performance' });
    this.maxPr = Math.min(window.devicePixelRatio || 1, isTouch ? 1.5 : 2);
    this.pr = this.maxPr;
    this.renderer.setPixelRatio(this.pr);
    this.camera = new THREE.PerspectiveCamera(72, 1, 0.3, 800);
    this.camera.rotation.order = 'YXZ';
    this.scene.add(this.camera);
    this.scene.fog = new THREE.Fog(0xb9d6f0, 110, 470);
    this.scene.background = new THREE.Color(0xb9d6f0);
    this.hemi = new THREE.HemisphereLight(0xe3efff, 0x5b7a45, 1.0);
    this.scene.add(this.hemi);
    const sun = new THREE.DirectionalLight(0xfff0d0, 1.5);
    sun.position.set(0.6, 1, 0.35);
    this.sun = sun;
    this.scene.add(sun);
    this.scene.add(this.worldGroup, this.actorGroup);
    this.buildSky();
    this.fx = new FX(this.scene);
    this.resize();
    window.addEventListener('resize', this.resize);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('mousedown', this.onMouseDown);
    window.addEventListener('mouseup', this.onMouseUp);
    window.addEventListener('mousemove', this.onMouseMove);
    window.addEventListener('wheel', this.onWheel, { passive: true });
    window.addEventListener('contextmenu', this.onCtx);
    window.addEventListener('blur', this.onBlur);
    document.addEventListener('pointerlockchange', this.onLockChange);
    document.addEventListener('pointerlockerror', this.onLockError);
    this.buildWorld(this.scaleMode(MODES[0], DEFAULT_MAP), false);
    this.applySky();
    this.lastT = performance.now();
    this.raf = requestAnimationFrame(this.loop);
  }

  dispose() {
    cancelAnimationFrame(this.raf);
    window.removeEventListener('resize', this.resize);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('mousedown', this.onMouseDown);
    window.removeEventListener('mouseup', this.onMouseUp);
    window.removeEventListener('mousemove', this.onMouseMove);
    window.removeEventListener('wheel', this.onWheel);
    window.removeEventListener('contextmenu', this.onCtx);
    window.removeEventListener('blur', this.onBlur);
    document.removeEventListener('pointerlockchange', this.onLockChange);
    document.removeEventListener('pointerlockerror', this.onLockError);
    for (const a of this.actors) disposeHumanTag(a.human);
    this.zoneTex?.dispose();
    setEngine(false);
    this.renderer.dispose();
  }

  /* ------------------------------------------------ setup ------------------------------------------------ */
  buildSky() {
    const geo = new THREE.SphereGeometry(700, 24, 16);
    const cols: number[] = [];
    const top = new THREE.Color(0x2f6fb8), mid = new THREE.Color(0xa8cbe8), hor = new THREE.Color(0xf2d9a8);
    const p = geo.attributes.position;
    const c = new THREE.Color();
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i) / 700;
      if (y > 0.08) c.copy(mid).lerp(top, Math.min(1, (y - 0.08) / 0.7));
      else if (y > -0.05) c.copy(hor).lerp(mid, Math.max(0, (y + 0.05) / 0.13));
      else c.copy(hor).lerp(new THREE.Color(0xc4b89a), Math.min(1, -y * 2.5));
      cols.push(c.r, c.g, c.b);
    }
    geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
    this.sky = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false }));
    this.sky.renderOrder = -10;
    this.scene.add(this.sky);
    // sun disc + glow
    const sunDir = new THREE.Vector3(0.6, 1, 0.35).normalize().multiplyScalar(620);
    const disc = new THREE.Mesh(new THREE.SphereGeometry(22, 16, 12), new THREE.MeshBasicMaterial({ color: 0xfff6d8, fog: false, depthWrite: false }));
    disc.position.copy(sunDir);
    disc.renderOrder = -9;
    const glow = new THREE.Mesh(new THREE.SphereGeometry(55, 16, 12), new THREE.MeshBasicMaterial({ color: 0xffe8a0, transparent: true, opacity: 0.22, fog: false, depthWrite: false }));
    glow.position.copy(sunDir);
    glow.renderOrder = -9;
    this.scene.add(disc, glow);
    // clouds — two layers
    const mkClouds = (n: number, yMin: number, yMax: number, sMin: number, sMax: number, op: number) => {
      const inst = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: op, fog: false }), n);
      const d = new THREE.Object3D();
      for (let i = 0; i < n; i++) {
        const cx = rnd(-450, 450), cz = rnd(-450, 450), cy = rnd(yMin, yMax);
        const s = rnd(sMin, sMax);
        d.position.set(cx, cy, cz);
        d.scale.set(s, rnd(3, 7), s * rnd(0.5, 0.95));
        d.rotation.y = rnd(0, 3);
        d.updateMatrix();
        inst.setMatrixAt(i, d.matrix);
      }
      inst.frustumCulled = false;
      this.scene.add(inst);
      return inst;
    };
    this.clouds = [mkClouds(40, 260, 340, 30, 70, 0.5), mkClouds(25, 180, 230, 18, 40, 0.3)];
  }

  buildRain() {
    if (this.rain) return;
    const n = 550;
    const geo = new THREE.BoxGeometry(0.03, 0.7, 0.03);
    const inst = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ color: 0xaac8e0, transparent: true, opacity: 0.45, fog: true }), n);
    inst.frustumCulled = false;
    this.rainDrops = [];
    const d = new THREE.Object3D();
    for (let i = 0; i < n; i++) {
      const drop = { x: rnd(-40, 40), y: rnd(0, 35), z: rnd(-40, 40), s: rnd(0.8, 1.6) };
      this.rainDrops.push(drop);
      d.position.set(drop.x, drop.y, drop.z);
      d.scale.set(1, drop.s, 1);
      d.updateMatrix();
      inst.setMatrixAt(i, d.matrix);
    }
    inst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.rain = inst;
    this.scene.add(inst);
  }

  updateRain(dt: number) {
    if (!this.rain || this.weather !== 'rain' || !this.player) {
      if (this.rain) this.rain.visible = false;
      return;
    }
    this.rain.visible = true;
    const p = this.player;
    const d = this.rDummy;
    for (let i = 0; i < this.rainDrops.length; i++) {
      const r = this.rainDrops[i];
      r.y -= (28 + r.s * 8) * dt;
      if (r.y < 0) {
        r.y = rnd(28, 38);
        r.x = p.x + rnd(-40, 40);
        r.z = p.z + rnd(-40, 40);
      } else if (Math.abs(r.x - p.x) > 42) {
        r.x = p.x + rnd(-40, 40);
        r.z = p.z + rnd(-40, 40);
      }
      d.position.set(r.x, r.y, r.z);
      d.scale.set(1, r.s, 1);
      d.updateMatrix();
      this.rain.setMatrixAt(i, d.matrix);
    }
    this.rain.instanceMatrix.needsUpdate = true;
  }

  resize = () => {
    const w = window.innerWidth, h = window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  };

  buildWorld(mode: ModeDef, populate: boolean) {
    this.mode = mode;
    for (const a of this.actors) disposeHumanTag(a.human);
    this.scene.remove(this.worldGroup, this.actorGroup);
    this.worldGroup.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh && m.userData.own) {
        m.geometry?.dispose();
        const mm = m.material as THREE.Material | THREE.Material[];
        if (Array.isArray(mm)) mm.forEach((x) => x.dispose());
        else mm?.dispose();
      }
    });
    this.zoneTex?.dispose();
    this.zoneTex = null;
    this.worldGroup = new THREE.Group();
    this.actorGroup = new THREE.Group();
    this.scene.add(this.worldGroup, this.actorGroup);
    this.world = new World(mode.half, mode.towns, Math.floor(Math.random() * 1e9), this.mapDef.biome);
    this.worldGroup.add(this.world.group);
    this.fx.clear();
    this.actors = [];
    this.vehicles = [];
    this.loot = [];
    this.projs = [];
    this.plane = null;
    this.zoneMesh = null;
    this.airdrops = [];
    if (!populate) {
      this.spawnVehicles(mode, true);
      return;
    }
    this.spawnVehicles(mode, false);
    this.spawnLoot(mode);
    this.spawnZone(mode);
    if (!mode.room) this.spawnActors(mode); // arena modes spawn via spawnArena (no plane)
  }

  spawnVehicles(mode: ModeDef, decor: boolean) {
    const types: VehicleType[] = ['car', 'bike', 'truck'];
    const colors = [0xef4444, 0x3b82f6, 0xfacc15, 0x22c55e, 0xf97316, 0xa855f7, 0xe5e7eb];
    const w = this.world;
    for (const t of types) {
      const n = decor ? 1 : mode.vehicles[t];
      for (let i = 0; i < n; i++) {
        const model = makeVehicle(t, colors[Math.floor(Math.random() * colors.length)]);
        const v = new Vehicle(t, model);
        // prefer near roads/towns
        let tries = 0;
        do {
          if (Math.random() < 0.7 && w.towns.length) {
            const tw = w.towns[Math.floor(Math.random() * w.towns.length)];
            const a = Math.random() * 6.28;
            const r = tw.r + rnd(4, 22);
            v.x = tw.x + Math.cos(a) * r;
            v.z = tw.z + Math.sin(a) * r;
          } else {
            v.x = rnd(-mode.half + 25, mode.half - 25);
            v.z = rnd(-mode.half + 25, mode.half - 25);
          }
          tries++;
        } while (w.buildingAt(v.x, v.z, 5) >= 0 && tries < 20);
        const p = { x: v.x, z: v.z };
        w.resolve(p, v.def.r + 1);
        v.x = p.x;
        v.z = p.z;
        v.yaw = Math.random() * 6.28;
        model.group.position.set(v.x, 0, v.z);
        model.group.rotation.y = v.yaw;
        this.worldGroup.add(model.group);
        this.vehicles.push(v);
      }
    }
  }

  spawnZone(mode: ModeDef) {
    // arena (respawn) modes: one big static safe area covering the whole map — no wall, no shrinking
    if (mode.respawn) {
      const r = mode.half * 1.5;
      this.zone = { cx: 0, cz: 0, r, fx: 0, fz: 0, fr: r, tx: 0, tz: 0, tr: r, phase: 0, stage: 'final', t: 0, dur: 9999, dps: 0 };
      return;
    }
    const geo = new THREE.CylinderGeometry(1, 1, 140, 72, 1, true);
    const cv = document.createElement('canvas');
    cv.width = 8;
    cv.height = 64;
    const c = cv.getContext('2d')!;
    const g = c.createLinearGradient(0, 0, 0, 64);
    g.addColorStop(0, 'rgba(56,189,248,0.0)');
    g.addColorStop(0.5, 'rgba(56,189,248,0.55)');
    g.addColorStop(1, 'rgba(56,189,248,0.0)');
    c.fillStyle = g;
    c.fillRect(0, 0, 8, 64);
    const tex = new THREE.CanvasTexture(cv);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(60, 3);
    this.zoneTex = tex;
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: tex, transparent: true, side: THREE.DoubleSide, depthWrite: false, fog: false, color: 0x7dd3fc }));
    m.userData.own = true;
    m.frustumCulled = false;
    m.position.y = 70;
    this.worldGroup.add(m);
    this.zoneMesh = m;
    this.zone = { cx: rnd(-20, 20), cz: rnd(-20, 20), r: mode.startR, fx: 0, fz: 0, fr: 0, tx: 0, tz: 0, tr: 0, phase: 0, stage: 'wait', t: 0, dur: 0, dps: 0 };
    this.startPhase(0);
  }

  startPhase(i: number) {
    const z = this.zone;
    const ph = this.mode.phases[i];
    z.phase = i;
    z.fx = z.cx; z.fz = z.cz; z.fr = z.r;
    z.tr = ph.radius;
    const maxOff = Math.max(0, z.r - ph.radius) * 0.85;
    const a = Math.random() * 6.28;
    const dd = Math.sqrt(Math.random()) * maxOff;
    const lim = this.mode.half - ph.radius * 0.4;
    z.tx = clamp(z.cx + Math.cos(a) * dd, -lim, lim);
    z.tz = clamp(z.cz + Math.sin(a) * dd, -lim, lim);
    z.stage = 'wait';
    z.t = 0;
    z.dur = ph.wait;
    z.dps = ph.dps;
    if (i === 1) this.airdropAt = this.time + 6;
    if (i > 0) this.ui.onToast('SAFE ZONE SET', `Next shrink in ${ph.wait}s`, 'info');
  }

  addLoot(kind: Loot['kind'], x: number, z: number, opts: { wid?: WeaponId; ammo?: AmmoType; amount?: number; rarity?: number; b?: number; y?: number } = {}) {
    let rarity = opts.rarity ?? 0;
    if (kind === 'weapon' && opts.wid) rarity = opts.rarity ?? WEAPONS[opts.wid].rarity;
    if (kind === 'bomb') rarity = 3;
    if (kind === 'shield') rarity = 2;
    const y = opts.y ?? 0;
    const l: Loot = { id: this.lootId++, kind, wid: opts.wid, ammo: opts.ammo, amount: opts.amount ?? 1, x, z, y, rarity, b: opts.b ?? -1, mesh: new THREE.Group(), taken: false, phase: Math.random() * 6 };
    const col = RARITY_COLORS[rarity];
    const ring = new THREE.Mesh(RING, new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.8, depthWrite: false }));
    ring.position.y = 0.08;
    ring.scale.setScalar(1.3);
    l.mesh.add(ring);
    const item = new THREE.Group();
    item.position.y = 0.95;
    if (kind === 'weapon' && opts.wid) {
      const w = weaponModel(opts.wid);
      w.scale.setScalar(1.62);
      w.rotation.y = Math.PI / 2;
      item.add(w);
    } else {
      item.add(makeSupplyItem(kind as 'ammo' | 'medkit' | 'shield' | 'grenade' | 'bomb', opts.ammo));
    }
    l.mesh.add(item);
    l.mesh.userData.item = item;
    if (rarity >= 3) {
      const beam = new THREE.Mesh(BEAM, new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.28, depthWrite: false, side: THREE.DoubleSide, fog: false }));
      l.mesh.add(beam);
    }
    l.mesh.position.set(x, y, z);
    this.worldGroup.add(l.mesh);
    this.loot.push(l);
    return l;
  }

  spawnLoot(mode: ModeDef) {
    const spots = this.world.spots.slice().sort((a, b) => b.y - a.y || Math.random() - 0.5);
    const table: { w: number; f: (x: number, z: number, b: number, y: number) => void }[] = [];
    const wp = (id: WeaponId, w: number) => {
      if (mode.meleeOnly && WEAPONS[id].kind === 'gun') return;
      table.push({ w, f: (x, z, b, y) => this.addLoot('weapon', x, z, { wid: id, b, y }) });
    };
    const am = (t: AmmoType, w: number) => {
      if (mode.meleeOnly) return;
      table.push({ w, f: (x, z, b, y) => this.addLoot('ammo', x, z, { ammo: t, amount: t === 'light' ? 30 : t === 'rifle' ? 24 : 8, b, y }) });
    };
    wp('pistol', 4); wp('smg', 6); wp('shotgun', 5); wp('ar', 5.5); wp('sniper', 1.8);
    wp('lmg', 1.6); wp('burst', 2.4); wp('revolver', 2.4);
    wp('axe', mode.meleeOnly ? 14 : 3);
    wp('knife', 0);
    am('light', 8); am('rifle', 6); am('shell', 4);
    table.push({ w: 9, f: (x, z, b, y) => this.addLoot('medkit', x, z, { b, y }) });
    table.push({ w: 6, f: (x, z, b, y) => this.addLoot('shield', x, z, { b, y }) });
    table.push({ w: mode.meleeOnly ? 12 : 6, f: (x, z, b, y) => this.addLoot('grenade', x, z, { b, y }) });
    table.push({ w: mode.meleeOnly ? 6 : 1.5, f: (x, z, b, y) => this.addLoot('bomb', x, z, { b, y }) });
    const total = table.reduce((s, t) => s + t.w, 0);
    const n = Math.min(mode.loot, spots.length);
    for (let i = 0; i < n; i++) {
      const s = spots[i];
      const heightBonus = s.y > 0 ? 1.3 : 1.0;
      let r = Math.random() * total * heightBonus;
      for (const t of table) {
        r -= t.w;
        if (r <= 0) { t.f(s.x, s.z, s.b, s.y); break; }
      }
    }
  }

  spawnActors(mode: ModeDef) {
    const diff = DIFFS[this.diff];
    this.botSkill = diff.acc;
    const names = BOT_NAMES.slice().sort(() => Math.random() - 0.5);
    const total = mode.players;
    // plane
    const ang = Math.random() * 6.28;
    const dx = Math.cos(ang), dz = Math.sin(ang);
    const len = mode.half * 2 * 1.15;
    const off = rnd(-mode.half * 0.2, mode.half * 0.2);
    const mesh = makePlane();
    mesh.scale.setScalar(0.9);
    this.worldGroup.add(mesh);
    this.plane = { dx, dz, sx: -dx * len / 2 - dz * off, sz: -dz * len / 2 + dx * off, len, p: 0.06, speed: 62, alt: 165, x: 0, z: 0, mesh };
    mesh.rotation.y = Math.atan2(-dx, -dz);
    const ts = mode.teamSize ?? 1;
    const op = getOperator(this.playerOperator);
    for (let i = 0; i < total; i++) {
      const isP = i === 0;
      const color = isP ? op.shirt : SHIRTS[i % SHIRTS.length];
      const a = new Actor(i, isP ? this.playerName : names[i % names.length], isP, makeHuman(color, isP ? -1 : i, isP ? this.playerOperator : undefined), color);
      // teams: solo = everyone own team · duos/squads = player's team 0, rival teams 1..N
      if (ts <= 1) a.team = i;
      else if (i < ts) a.team = 0;
      else a.team = 1 + Math.floor((i - ts) / ts);
      a.yaw = Math.atan2(-dx, -dz);
      a.y = this.plane.alt;
      if (isP) {
        a.guns[0] = { id: 'pistol', mag: 12 };
        a.ammo.light = 36;
        a.slot = 1;
        this.player = a;
        this.camYaw = a.yaw;
        this.camPitch = -0.15;
      } else {
        if (mode.respawn) {
          // arena deathmatch: every rival starts armed so duels fight from second one
          a.guns[0] = { id: 'pistol', mag: 12 };
          a.ammo.light = 36;
          a.slot = 1;
        } else if (!mode.meleeOnly && Math.random() < 0.3) a.guns[0] = { id: 'pistol', mag: 12 };
        // teammates drop right after the player so the squad lands together
        const jumpAt = ts > 1 && a.team === 0 ? this.playerJumpAt + 0.03 * i + rnd(0, 0.04) : rnd(0.1, 0.92);
        initBot(this, a, jumpAt);
      }
      this.syncWeapon(a);
      this.actorGroup.add(a.human.root);
      this.actors.push(a);
    }
    this.updatePlane(0);
  }

  /** Arena deathmatch: skip the plane, spawn both teams armed and facing each other on the ground. */
  spawnArena() {
    const mode = this.mode;
    this.botSkill = DIFFS[this.diff].acc;
    const names = BOT_NAMES.slice().sort(() => Math.random() - 0.5);
    const ts = mode.teamSize ?? 1;
    const h = mode.half;
    const op = getOperator(this.playerOperator);
    for (let i = 0; i < mode.players; i++) {
      const isP = i === 0;
      const color = isP ? op.shirt : SHIRTS[i % SHIRTS.length];
      const a = new Actor(i, isP ? this.playerName : names[i % names.length], isP, makeHuman(color, isP ? -1 : i, isP ? this.playerOperator : undefined), color);
      // arena: player + allies on team 0, everyone else on team 1
      if (ts <= 1) a.team = i;
      else a.team = i < ts ? 0 : 1;
      // team 0 on the west edge, rivals on the east edge, facing arena center
      const side = a.team === 0 ? -1 : 1;
      a.x = side * h * 0.38 + rnd(-5, 5);
      a.z = rnd(-h * 0.2, h * 0.2);
      a.y = 0;
      a.yaw = Math.atan2(a.x, a.z); // look toward center
      a.phase = 'ground';
      a.onGround = true;
      // everyone starts armed so the fight begins immediately
      a.guns[0] = { id: 'pistol', mag: 12 };
      a.ammo.light = 36;
      a.slot = 1;
      if (isP) {
        this.player = a;
        this.camYaw = a.yaw;
        this.camPitch = -0.05;
      } else {
        initBot(this, a, 0);
      }
      this.syncWeapon(a);
      this.actorGroup.add(a.human.root);
      this.actors.push(a);
    }
  }

  /* ------------------------------------------------ match flow ------------------------------------------------ */
  lastCfg: { mode: string; diff: Difficulty; name: string; map: string } = { mode: 'classic', diff: 'normal', name: 'YOU', map: DEFAULT_MAP };

  /** Combine a mode's size with the selected map: scales world half, zone, loot and vehicles together. */
  scaleMode(base: ModeDef, mapId: string): ModeDef {
    this.mapDef = getMap(mapId);
    const mapScale = this.mapDef.half / 355;
    const half = Math.round(base.half * mapScale);
    const k = half / base.half;
    const v = (n: number) => Math.max(n > 0 ? 1 : 0, Math.round(n * k));
    return {
      ...base,
      half,
      towns: Math.max(3, Math.round((this.mapDef.towns * base.towns) / 6)),
      startR: Math.round(base.startR * k),
      loot: Math.round(base.loot * k * k),
      vehicles: { car: v(base.vehicles.car), bike: v(base.vehicles.bike), truck: v(base.vehicles.truck) },
      phases: base.phases.map((p) => ({ ...p, radius: Math.round(p.radius * k) })),
    };
  }

  /** fog/sun/sky tint for the current map + weather; fog range scales with map size */
  applySky() {
    const s = BIOME_SKY[this.mapDef.biome];
    const rain = this.weather === 'rain';
    const sizeK = Math.max(1, this.mode.half / 350);
    const fog = rain ? 0x8aa0b0 : s.fog;
    this.scene.fog = new THREE.Fog(fog, (rain ? 100 : 140) * sizeK, (rain ? 500 : 650) * sizeK);
    this.scene.background = new THREE.Color(fog);
    this.sun.intensity = rain ? 0.7 : s.sunI;
    this.sun.color.set(rain ? 0xc8d8e8 : s.sun);
    this.hemi.intensity = rain ? 0.8 : s.ambI;
    this.hemi.color.set(rain ? 0xd8e2ea : s.amb);
    (this.sky.material as THREE.MeshBasicMaterial).color.set(rain ? 0xc9d4de : s.tint);
  }

  /** rebuild the menu backdrop world on the picked map (menu state only) */
  previewMap(mapId: string) {
    if (this.state !== 'menu') return;
    this.weather = 'clear';
    this.buildWorld(this.scaleMode(MODES[0], mapId), false);
    this.applySky();
  }

  setOperator(id: string) {
    this.playerOperator = id;
  }

  startMatch(modeId: string, diff: Difficulty, name: string, mapId: string = DEFAULT_MAP, operatorId?: string) {
    if (operatorId) this.playerOperator = operatorId;
    const mode = this.scaleMode(MODES.find((m) => m.id === modeId) ?? MODES[0], mapId);
    this.lastCfg = { mode: modeId, diff, name, map: mapId };
    this.diff = diff;
    this.playerName = name || 'YOU';
    this.time = 0;
    this.endAt = 0;
    this.finished = false;
    this.streak = 0;
    this.hs = 0;
    this.bonusScore = 0;
    this.teamScore = {};
    this.pendingWin = null;
    this.overtime = false;
    this.slow = 0;
    this.shake = 0;
    this.dmgTaken = 0;
    this.deathRecap = [];
    this.input.fire = false;
    this.input.ads = false;
    this.keys.clear();
    setEngine(false);
    this.lastPlayerShot = -10;
    this.weather = Math.random() < 0.3 ? 'rain' : 'clear';
    if (this.weather === 'rain') this.buildRain();
    else if (this.rain) this.rain.visible = false;
    this.buildWorld(mode, true);
    this.applySky();
    this.state = 'playing';
    this.ui.onState('playing');
    if (this.weather === 'rain') this.ui.onToast('STORMY DROP', 'Rain reduces visibility — stay sharp', 'info');
    if (mode.room) {
      this.spawnArena();
      this.ui.onToast('FIGHT!', 'Arena deathmatch — no plane, no storm', 'info');
    } else {
      this.ui.onToast('DROP IN!', 'Press SPACE to jump from the plane', 'info');
    }
    this.requestLock();
  }

  restart() {
    this.startMatch(this.lastCfg.mode, this.lastCfg.diff, this.lastCfg.name, this.lastCfg.map);
  }

  toMenu() {
    setEngine(false);
    this.exitLock();
    this.mapOpen = false;
    if (this.fullmap) this.fullmap.style.display = 'none';
    this.weather = 'clear';
    if (this.rain) this.rain.visible = false;
    this.buildWorld(this.scaleMode(MODES[0], this.lastCfg.map), false);
    this.applySky();
    this.state = 'menu';
    this.ui.onState('menu');
  }

  pause() {
    if (this.state !== 'playing') return;
    this.state = 'paused';
    this.input.fire = false;
    this.input.ads = false;
    this.keys.clear();
    setEngine(false);
    this.exitLock();
    this.ui.onState('paused');
  }

  resume() {
    if (this.state !== 'paused') return;
    this.state = 'playing';
    this.lastT = performance.now();
    this.ui.onState('playing');
    this.requestLock();
  }

  requestLock() {
    if (this.isTouch || this.noLock) return;
    try {
      const r = this.canvas.requestPointerLock() as unknown as Promise<void> | undefined;
      if (r && typeof r.catch === 'function') r.catch(() => { /* handled by pointerlockerror */ });
    } catch {
      this.lockErrors++;
      if (this.lockErrors >= 2) this.noLock = true;
    }
  }
  exitLock() {
    if (document.pointerLockElement) document.exitPointerLock();
  }

  finish(win: boolean) {
    if (this.finished) return;
    this.finished = true;
    this.state = 'over';
    this.mapOpen = false;
    if (this.fullmap) this.fullmap.style.display = 'none';
    const p = this.player;
    this.input.fire = false;
    setEngine(false);
    this.exitLock();
    const arena = !!this.mode.scoreLimit;
    const place = win ? 1 : arena ? 2 : p.place || this.mode.players;
    let score = this.liveScore() + Math.max(0, this.mode.players - place + 1) * 20;
    if (arena) score += this.myTeamScore() * 120;
    if (win) score += 1000;
    const res: Result = { win, place, total: this.mode.players, kills: p.kills, dmg: Math.round(p.dmg), time: Math.round(this.time), score: Math.round(score), mode: this.mode.name, map: this.mapDef.name, hs: this.hs };
    sfx(win ? 'win' : 'lose');
    this.ui.onState('over');
    this.ui.onOver(res);
  }

  liveScore() {
    const p = this.player;
    return p.kills * 150 + this.hs * 50 + Math.floor(p.dmg * 0.5) + this.bonusScore;
  }

  aliveCount() {
    let n = 0;
    for (const a of this.actors) if (a.alive) n++;
    return n;
  }

  /* ------------------------------------------------ input ------------------------------------------------ */
  onKeyDown = (e: KeyboardEvent) => {
    if (e.repeat) {
      if (this.state === 'playing' && /^(Space|Arrow|Key[WASD])/.test(e.code)) e.preventDefault();
      return;
    }
    if (this.state === 'paused' && (e.code === 'KeyP' || e.code === 'Escape')) { this.resume(); return; }
    if (this.state === 'over' && (e.code === 'Enter' || e.code === 'KeyR')) { this.restart(); return; }
    if (this.state !== 'playing') return;
    if (/^(Space|Arrow)/.test(e.code)) e.preventDefault();
    this.keys.add(e.code);
    switch (e.code) {
      case 'KeyP': this.pause(); break;
      case 'Space': this.input.jump = true; break;
      case 'Digit1': this.selectSlot(0); break;
      case 'Digit2': this.selectSlot(1); break;
      case 'Digit3': this.selectSlot(2); break;
      case 'KeyQ': this.cycleWeapon(1); break;
      case 'KeyR': this.startReload(this.player); break;
      case 'KeyE': case 'KeyF': this.interact(); break;
      case 'KeyG': this.throwPlayer('grenade'); break;
      case 'KeyB': this.throwPlayer('bomb'); break;
      case 'KeyH': this.useMedkit(); break;
      case 'KeyM': this.toggleMap(); break;
    }
  };
  onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };
  onMouseDown = (e: MouseEvent) => {
    if (this.state !== 'playing' || this.isTouch) return;
    if ((e.target as HTMLElement)?.closest('button, input, a')) return;
    if (!this.locked && !this.noLock) {
      this.requestLock();
      return;
    }
    if (e.button === 0) this.input.fire = true;
    if (e.button === 2) this.input.ads = true;
  };
  onMouseUp = (e: MouseEvent) => {
    if (e.button === 0) this.input.fire = false;
    if (e.button === 2) this.input.ads = false;
  };
  onMouseMove = (e: MouseEvent) => {
    if (this.state !== 'playing' || this.isTouch) return;
    if (this.locked || this.noLock) {
      this.input.lookX += e.movementX;
      this.input.lookY += e.movementY;
    }
  };
  onWheel = (e: WheelEvent) => {
    if (this.state === 'playing') this.cycleWeapon(e.deltaY > 0 ? 1 : -1);
  };
  onCtx = (e: Event) => {
    if (this.state === 'playing') e.preventDefault();
  };
  onBlur = () => {
    if (this.state === 'playing') this.pause();
  };
  lockErrors = 0;
  onLockChange = () => {
    const was = this.locked;
    this.locked = document.pointerLockElement === this.canvas;
    if (this.locked) this.lockErrors = 0;
    if (was && !this.locked && this.state === 'playing') this.pause();
  };
  onLockError = () => {
    this.lockErrors++;
    if (this.lockErrors >= 3) this.noLock = true;
  };

  moveInput() {
    const k = this.keys;
    let x = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0);
    let y = (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0) - (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0);
    x += this.input.mx;
    y += this.input.my;
    const l = Math.hypot(x, y);
    if (l > 1) { x /= l; y /= l; }
    return { x, y, l: Math.min(1, l) };
  }

  /* ------------------------------------------------ player actions ------------------------------------------------ */
  selectSlot(i: number) {
    const p = this.player;
    if (!p.alive || p.phase === 'vehicle') return;
    if (i > 0 && !p.guns[i - 1]) return;
    if (p.slot === i) return;
    p.slot = i;
    p.reload = 0;
    p.burstLeft = 0;
    p.cd = Math.max(p.cd, 0.2);
    this.syncWeapon(p);
    sfx('ui', 0.8);
  }
  cycleWeapon(dir: number) {
    const p = this.player;
    for (let k = 1; k <= 3; k++) {
      const n = (p.slot + dir * k + 6) % 3;
      if (n === 0 || p.guns[n - 1]) { this.selectSlot(n); return; }
    }
  }
  syncWeapon(a: Actor) {
    setHumanWeapon(a.human, a.weaponId);
  }
  startReload(a: Actor) {
    const g = a.gun;
    if (!g || a.reload > 0 || !a.alive) return;
    const def = WEAPONS[g.id];
    if (g.mag >= def.mag) return;
    if (a.isPlayer && a.ammo[def.ammo!] <= 0) return;
    a.reload = def.reload;
    a.burstLeft = 0;
    if (a.isPlayer) sfx('reload');
  }
  finishReload(a: Actor) {
    const g = a.gun;
    if (!g) return;
    const def = WEAPONS[g.id];
    if (!a.isPlayer) { g.mag = def.mag; return; }
    const t = def.ammo!;
    const take = Math.min(def.mag - g.mag, a.ammo[t]);
    g.mag += take;
    a.ammo[t] -= take;
  }

  interact() {
    const p = this.player;
    if (!p.alive) return;
    if (p.vehicle) { this.exitVehicle(p); return; }
    if (p.phase !== 'ground') return;
    const v = this.nearVehicle(p);
    if (v) { this.enterVehicle(p, v); return; }
    const l = this.nearSwap(p);
    if (l && l.wid) this.swapWeapon(p, l);
  }
  nearVehicle(p: Actor): Vehicle | null {
    let best: Vehicle | null = null, bd = 1e9;
    for (const v of this.vehicles) {
      if (v.wreck || v.driver) continue;
      const d = Math.hypot(v.x - p.x, v.z - p.z) - v.def.r;
      if (d < 3.2 && d < bd) { bd = d; best = v; }
    }
    return best;
  }
  nearSwap(p: Actor): Loot | null {
    if (p.guns[0] && p.guns[1] === null) return null;
    let best: Loot | null = null, bd = 1e9;
    for (const l of this.loot) {
      if (l.taken || l.kind !== 'weapon' || !l.wid) continue;
      const def = WEAPONS[l.wid];
      if (def.kind === 'melee' && WEAPONS[p.melee].tier >= def.tier) continue;
      if (def.kind === 'gun' && (!p.guns[0] || !p.guns[1])) continue;
      if (Math.abs(l.y - p.y) > 1.5) continue;
      const d = Math.hypot(l.x - p.x, l.z - p.z);
      if (d < 3 && d < bd) { bd = d; best = l; }
    }
    return best;
  }
  swapWeapon(p: Actor, l: Loot) {
    const def = WEAPONS[l.wid!];
    if (def.kind === 'melee') {
      this.addLoot('weapon', p.x + 0.6, p.z + 0.6, { wid: p.melee, y: p.y });
      p.melee = def.id;
    } else {
      const idx = p.slot > 0 ? p.slot - 1 : 0;
      const old = p.guns[idx]!;
      this.addLoot('weapon', p.x + 0.8, p.z + 0.4, { wid: old.id, y: p.y });
      p.guns[idx] = { id: def.id, mag: def.mag };
      p.ammo[def.ammo!] += def.mag;
      if (p.slot === 0) p.slot = idx + 1;
      p.burstLeft = 0;
      p.reload = 0;
      p.cd = Math.max(p.cd, 0.25);
    }
    this.takeLoot(l, def.name, true);
    this.syncWeapon(p);
  }

  useMedkit() {
    const p = this.player;
    if (!p.alive || p.medkits <= 0 || p.healT > 0 || p.hp >= 100 || p.phase === 'vehicle') return;
    p.healT = 1.6;
    sfx('heal', 0.7);
  }

  throwPlayer(type: 'grenade' | 'bomb') {
    const p = this.player;
    if (!p.alive || p.phase !== 'ground') return;
    if ((type === 'grenade' ? p.gren : p.bomb) <= 0) return;
    const d = this.camDir;
    const dir = new THREE.Vector3(d.x, d.y + 0.3, d.z).normalize();
    this.throwThrowable(p, type, dir.x, dir.y, dir.z, type === 'bomb' ? 17 : 23);
  }

  throwThrowable(a: Actor, type: 'grenade' | 'bomb', dx: number, dy: number, dz: number, speed: number) {
    if (type === 'grenade') { if (a.gren <= 0) return; a.gren--; } else { if (a.bomb <= 0) return; a.bomb--; }
    const m = new THREE.Mesh(SPHERE, type === 'bomb' ? basic(0x15171b) : basic(0x5b8c1a));
    m.scale.setScalar(type === 'bomb' ? 0.36 : 0.22);
    this.worldGroup.add(m);
    a.swing = 1;
    this.projs.push({ x: a.x - Math.sin(a.yaw) * 0.5, y: a.y + 1.6, z: a.z - Math.cos(a.yaw) * 0.5, vx: dx * speed, vy: dy * speed, vz: dz * speed, fuse: type === 'bomb' ? 3.2 : 2.3, owner: a, type, mesh: m, trail: 0 });
    const d = Math.hypot(a.x - this.player.x, a.z - this.player.z);
    sfx('throw', clamp(1 - d / 80, 0, 1));
  }

  /* ------------------------------------------------ vehicles ------------------------------------------------ */
  enterVehicle(a: Actor, v: Vehicle) {
    a.vehicle = v;
    v.driver = a;
    a.phase = 'vehicle';
    a.vx = a.vz = 0;
    a.healT = 0;
    this.ui.onToast(v.def.name.toUpperCase(), 'W/S throttle · A/D steer · SPACE handbrake · E exit', 'info');
    sfx('enter');
  }
  exitVehicle(a: Actor) {
    const v = a.vehicle;
    if (!v) return;
    a.vehicle = null;
    v.driver = null;
    a.phase = 'ground';
    const lx = -Math.cos(v.yaw), lz = Math.sin(v.yaw);
    const p = { x: v.x + lx * (v.def.r + 1.2), z: v.z + lz * (v.def.r + 1.2) };
    this.world.resolve(p, 0.6);
    a.x = p.x; a.z = p.z; a.y = 0;
    a.vx = Math.sin(v.yaw) * -v.speed * 0.4;
    a.vz = Math.cos(v.yaw) * -v.speed * 0.4;
    if (a.isPlayer) setEngine(false);
  }
  hurtVehicle(v: Vehicle, dmg: number, src: Actor | null) {
    if (v.wreck) return;
    v.hp -= dmg;
    if (v.hp <= 0) this.explodeVehicle(v, src);
  }
  explodeVehicle(v: Vehicle, src: Actor | null) {
    v.wreck = true;
    const d = v.driver;
    if (d) {
      this.exitVehicle(d);
      this.damageActor(d, 70, src ?? d, false, 'Explosion');
    }
    this.explode(v.x, 1, v.z, 11, 85, src, true);
    v.model.group.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) m.material = mat(0x1a1c20);
    });
    v.speed = 0;
  }

  updateVehicles(dt: number) {
    const p = this.player;
    for (const v of this.vehicles) {
      const def = v.def;
      const drv = v.driver;
      let thr = 0, st = 0, brake = false;
      if (drv && drv.isPlayer && !v.wreck) {
        const m = this.moveInput();
        thr = m.y; st = m.x;
        brake = this.keys.has('Space') || this.input.brake;
      }
      if (v.wreck) {
        v.speed *= 1 - Math.min(1, 3 * dt);
        v.smoke -= dt;
        if (v.smoke <= 0) {
          v.smoke = 0.07;
          this.fx.emit(v.x + rnd(-1, 1), 1.5, v.z + rnd(-1, 1), rnd(-1, 1), rnd(4, 8), rnd(-1, 1), 1.1, rnd(0.5, 1.2), Math.random() < 0.5 ? 0xff7a1a : 0x2a2a2a, -2);
        }
      } else if (Math.abs(v.speed) > 0.05 || drv || thr !== 0) {
        const target = thr > 0 ? def.max * thr : thr < 0 ? def.max * 0.35 * thr : 0;
        if (thr !== 0) v.speed += clamp(target - v.speed, -def.acc * 1.8 * dt, def.acc * dt);
        else v.speed -= Math.sign(v.speed) * Math.min(Math.abs(v.speed), (drv ? 6 : 14) * dt);
        if (brake) v.speed -= Math.sign(v.speed) * Math.min(Math.abs(v.speed), 40 * dt);
        v.steer += (st - v.steer) * Math.min(1, 9 * dt);
        const sp = v.speed;
        const grip = Math.min(1, Math.abs(sp) / 7);
        const yr = v.steer * def.turn * grip * (1 - 0.45 * Math.min(1, Math.abs(sp) / def.max)) * (sp >= 0 ? 1 : -1) * (brake ? 1.7 : 1);
        v.yaw -= yr * dt;
        v.skid = brake && Math.abs(sp) > 8 ? 1 : 0;
        v.x += -Math.sin(v.yaw) * sp * dt;
        v.z += -Math.cos(v.yaw) * sp * dt;
        const pp = { x: v.x, z: v.z };
        if (this.world.resolve(pp, def.r)) {
          const imp = Math.abs(sp);
          v.x = pp.x; v.z = pp.z;
          if (imp > 6) {
            this.hurtVehicle(v, (imp - 4) * (v.type === 'truck' ? 0.7 : 1.3), drv);
            v.speed = -sp * 0.25;
            this.fx.burst(v.x - Math.sin(v.yaw) * sp * 0.08, 1, v.z - Math.cos(v.yaw) * sp * 0.08, 10, 8, 0.5, 0.18, 0xffd27a, 18, 0.5);
            const dd = Math.hypot(v.x - p.x, v.z - p.z);
            sfx('crash', clamp(1 - dd / 70, 0, 1));
            if (drv === p) this.shake = Math.min(1, this.shake + imp / 45);
          } else v.speed *= 0.7;
        }
        // run over people
        if (Math.abs(v.speed) > 7 && drv) {
          for (const e of this.actors) {
            if (!e.alive || e === drv || e.phase === 'vehicle' || e.phase === 'plane' || e.ramCd > 0) continue;
            if (e.phase !== 'ground' && e.y > 2) continue;
            const d = Math.hypot(e.x - v.x, e.z - v.z);
            if (d < def.r + 0.6) {
              e.ramCd = 0.5;
              const dmg = Math.abs(v.speed) * 2.4 * def.ram;
              const nx = (e.x - v.x) / (d || 1), nz = (e.z - v.z) / (d || 1);
              e.x += nx * 1.5; e.z += nz * 1.5;
              this.fx.burst(e.x, 1, e.z, 14, 7, 0.6, 0.16, 0xb91c1c, 16, 0.6);
              this.damageActor(e, dmg, drv, false, def.name);
              if (drv === p) { this.shake = Math.min(1, this.shake + 0.4); sfx('crash', 0.8); }
              v.speed *= 0.88;
            }
          }
        }
        // fx
        if (Math.abs(sp) > 9 && Math.random() < 0.6 * dt * 30 * (Math.abs(sp) / def.max)) {
          const bz = v.type === 'truck' ? 2.5 : 1.6;
          const cx = v.x + Math.sin(v.yaw) * bz, cz = v.z + Math.cos(v.yaw) * bz;
          this.fx.emit(cx + rnd(-0.6, 0.6), 0.2, cz + rnd(-0.6, 0.6), rnd(-1, 1), rnd(1, 3), rnd(-1, 1), 0.6, rnd(0.3, 0.6), v.skid ? 0xdddddd : 0x9a8a6a, -1);
        }
        if (v.hp < def.hp * 0.35) {
          v.smoke -= dt;
          if (v.smoke <= 0) {
            v.smoke = 0.08;
            this.fx.emit(v.x - Math.sin(v.yaw) * -1.5, 1.4, v.z - Math.cos(v.yaw) * -1.5, rnd(-0.5, 0.5), rnd(2, 4), rnd(-0.5, 0.5), 1.0, rnd(0.4, 0.9), 0x333333, -1);
          }
        }
        if (drv && drv.isPlayer) setEngine(true, Math.min(1, Math.abs(v.speed) / def.max), v.type);
      }
      // visuals
      const m = v.model;
      m.group.position.set(v.x, 0, v.z);
      m.group.rotation.y = v.yaw;
      const grip = Math.min(1, Math.abs(v.speed) / 12);
      const leanTarget = v.type === 'bike' ? -v.steer * grip * 0.45 : -v.steer * grip * 0.05;
      v.lean += (leanTarget - v.lean) * Math.min(1, 8 * dt);
      m.tilt.rotation.z = v.lean;
      const wr = v.type === 'truck' ? 0.68 : v.type === 'bike' ? 0.42 : 0.46;
      for (const w of m.wheels) w.rotation.x -= (v.speed * dt) / wr;
      for (const s of m.steer) s.rotation.y = -v.steer * 0.45;
      if (drv) {
        drv.x = v.x; drv.z = v.z; drv.y = 0;
        drv.yaw = v.yaw;
      }
    }
    if (!(p.vehicle && p.alive)) setEngine(false);
  }

  /* ------------------------------------------------ combat ------------------------------------------------ */
  traceBullet(a: Actor, ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, range: number) {
    let best = range;
    let kind: 'none' | 'static' | 'ground' | 'actor' | 'veh' = 'none';
    let actor: Actor | null = null;
    let veh: Vehicle | null = null;
    let head = false;
    const ts = this.world.ray(ox, oy, oz, dx, dy, dz, range);
    if (ts < best) { best = ts; kind = 'static'; }
    if (dy < -1e-6) {
      const tg = -oy / dy;
      if (tg > 0 && tg < best) { best = tg; kind = 'ground'; }
    }
    for (const e of this.actors) {
      if (e === a || !e.alive || e.team === a.team || e.phase === 'plane' || e.phase === 'vehicle') continue;
      const t = rayCyl(ox, oy, oz, dx, dy, dz, e.x, e.z, 0.5, e.y, e.y + 1.95, best);
      if (t < best) { best = t; kind = 'actor'; actor = e; head = oy + dy * t > e.y + 1.55; }
    }
    for (const v of this.vehicles) {
      if (v.wreck) continue;
      const t = rayCyl(ox, oy, oz, dx, dy, dz, v.x, v.z, v.def.r * 0.9, 0, 2.4, best);
      if (t < best) { best = t; kind = 'veh'; veh = v; actor = null; }
    }
    return { t: best, kind, actor, veh, head };
  }

  fireGun(a: Actor, def: WeaponDef, ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, mx: number, my: number, mz: number, spreadMul: number) {
    const p = this.player;
    const dist = Math.hypot(a.x - p.x, a.z - p.z);
    this.fx.flash(mx, my, mz, 0.1, 0.38, 0.055, 0xffd27a, 0.95);
    this.fx.burst(mx, my, mz, 3, 5, 0.2, 0.07, 0xffc857, 0, 0.2);
    // ejected brass (near shots only, keeps particle cost down)
    if (dist < 70 && def.kind === 'gun') {
      const fxv = -Math.sin(a.yaw), fzv = -Math.cos(a.yaw);
      const rxv = Math.cos(a.yaw), rzv = -Math.sin(a.yaw);
      const ejx = mx - fxv * def.len * 0.7, ejy = my - 0.1, ejz = mz - fzv * def.len * 0.7;
      const cases = def.id === 'lmg' || def.id === 'shotgun' ? 2 : 1;
      for (let i = 0; i < cases; i++) {
        this.fx.emit(ejx, ejy, ejz, rxv * rnd(2, 3.6) + rnd(-0.4, 0.4), rnd(1.6, 3), rzv * rnd(2, 3.6) + rnd(-0.4, 0.4), rnd(0.5, 0.8), 0.04, 0xd9a441, 14);
      }
    }
    sfx(def.id, clamp(1 - dist / 130, 0, 1) * (a.isPlayer ? 1 : 0.8));
    const dmgMul = a.isPlayer ? 1 : 0.72;
    const sp = def.spread * spreadMul;
    for (let i = 0; i < def.pellets; i++) {
      let sx = dx + (Math.random() - 0.5) * 2 * sp;
      let sy = dy + (Math.random() - 0.5) * 2 * sp;
      let sz = dz + (Math.random() - 0.5) * 2 * sp;
      const l = Math.hypot(sx, sy, sz);
      sx /= l; sy /= l; sz /= l;
      const h = this.traceBullet(a, ox, oy, oz, sx, sy, sz, def.range);
      const ex = ox + sx * h.t, ey = oy + sy * h.t, ez = oz + sz * h.t;
      if (h.kind !== 'none' || def.range < 200) this.fx.tracer(mx, my, mz, ex, ey, ez, def.tracer, def.id === 'sniper' ? 0.1 : 0.045);
      else this.fx.tracer(mx, my, mz, ox + sx * 150, oy + sy * 150, oz + sz * 150, def.tracer, 0.045);
      if (h.kind === 'static') {
        this.fx.burst(ex, ey, ez, 4, 5, 0.35, 0.09, 0xc9ced6, 14, 0.4);
        this.fx.burst(ex, ey, ez, 2, 3, 0.2, 0.06, 0xffd27a, 0, 0.3);
      } else if (h.kind === 'ground') {
        this.fx.burst(ex, ey, ez, 4, 4, 0.4, 0.12, 0x8b6b44, 14, 0.5);
      } else if (h.kind === 'actor' && h.actor) {
        const falloff = 1 - 0.4 * (h.t / def.range);
        const dmg = def.dmg * falloff * (h.head ? 1.8 : 1) * dmgMul;
        if (a.isPlayer && h.head) this.hs++;
        this.damageActor(h.actor, dmg, a, h.head, def.name, ex, ey, ez);
      } else if (h.kind === 'veh' && h.veh) {
        this.fx.burst(ex, ey, ez, 5, 6, 0.35, 0.09, 0xffd27a, 10, 0.4);
        this.hurtVehicle(h.veh, def.dmg * 0.55 * dmgMul, a);
        if (h.veh.driver && h.veh.driver !== a) this.damageActor(h.veh.driver, def.dmg * 0.3 * dmgMul, a, false, def.name);
        if (a.isPlayer) this.ui.onHit(false, false);
      }
    }
  }

  playerShoot() {
    const p = this.player;
    const g = p.gun!;
    const def = WEAPONS[g.id];
    g.mag--;
    p.burstLeft = Math.max(0, p.burstLeft - 1);
    p.cd = def.burst && p.burstLeft === 0 ? 0.4 : def.rate;
    const d = this.camDir;
    const cam = this.camera.position;
    const ox = cam.x + d.x * (this.camDist + 0.4), oy = cam.y + d.y * (this.camDist + 0.4), oz = cam.z + d.z * (this.camDist + 0.4);
    const rx = Math.cos(p.yaw), rz = -Math.sin(p.yaw);
    const fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw);
    const mx = p.x + rx * 0.35 + fx * (def.len + 0.3), my = p.y + 1.4 + d.y * def.len, mz = p.z + rz * 0.35 + fz * (def.len + 0.3);
    let sm = 1;
    const mv = Math.hypot(p.vx, p.vz);
    if (mv > 6) sm = 1.7; else if (mv > 1) sm = 1.2;
    if (!p.onGround) sm *= 1.8;
    if (this.input.ads) sm *= 0.45;
    // first-shot accuracy: a settled, untouched trigger lands tighter
    if (this.time - this.lastPlayerShot > 0.35) sm *= 0.5;
    this.lastPlayerShot = this.time;
    this.fireGun(p, def, ox, oy, oz, d.x, d.y, d.z, mx, my, mz, sm);
    p.recoil = 1;
    this.camPitch += def.recoil * (this.input.ads ? 0.6 : 1) * rnd(0.7, 1.2);
    this.camYaw += (Math.random() - 0.5) * def.recoil * 0.7;
    this.shake = Math.min(1, this.shake + def.recoil * 3.2 + 0.03);
    this.fov += def.id === 'sniper' ? 0 : 1.2;
    if (g.mag <= 0) this.startReload(p);
  }

  botShoot(b: Actor, tx: number, ty: number, tz: number, skill: number) {
    const g = b.gun;
    if (!g || b.cd > 0 || b.reload > 0) return;
    const def = WEAPONS[g.id];
    if (g.mag <= 0) { b.reload = def.reload; return; }
    g.mag--;
    b.cd = def.rate * (def.burst ? def.burst * 1.25 : 1) * (1.5 + (1 - Math.min(1, skill)) * 0.9) * (def.auto ? 1 : 1.2);
    const ox = b.x, oy = b.y + 1.5, oz = b.z;
    let dx = tx - ox, dy = ty - oy, dz = tz - oz;
    const l = Math.hypot(dx, dy, dz) || 1;
    dx /= l; dy /= l; dz /= l;
    const err = (0.03 * (1.4 - Math.min(1.2, skill)) + l * 0.0008) ;
    dx += (Math.random() - 0.5) * 2 * err;
    dy += (Math.random() - 0.5) * 2 * err;
    dz += (Math.random() - 0.5) * 2 * err;
    const l2 = Math.hypot(dx, dy, dz);
    dx /= l2; dy /= l2; dz /= l2;
    const mx = ox + dx * (def.len + 0.3), my = oy - 0.15 + dy * def.len, mz = oz + dz * (def.len + 0.3);
    b.recoil = 1;
    this.fireGun(b, def, ox, oy, oz, dx, dy, dz, mx, my, mz, 1);
  }

  meleeAttack(a: Actor) {
    const def = WEAPONS[a.weaponId];
    a.swing = 1;
    a.cd = def.rate * (a.isPlayer ? 1 : 1.25);
    const d0 = Math.hypot(a.x - this.player.x, a.z - this.player.z);
    sfx('swing', clamp(1 - d0 / 50, 0, 1));
    const fx = -Math.sin(a.yaw), fz = -Math.cos(a.yaw);
    let hit = false;
    const wide = def.id === 'axe';
    let bestE: Actor | null = null, bd = 1e9;
    for (const e of this.actors) {
      if (e === a || !e.alive || e.team === a.team || e.phase === 'plane' || e.phase === 'vehicle') continue;
      const dx = e.x - a.x, dz = e.z - a.z;
      const d = Math.hypot(dx, dz);
      if (d > def.range + 0.5) continue;
      const dot = (dx * fx + dz * fz) / (d || 1);
      if (dot < (wide ? -0.15 : 0.35)) continue;
      if (wide) {
        hit = true;
        this.meleeHit(a, e, def, fx, fz);
      } else if (d < bd) { bd = d; bestE = e; }
    }
    if (bestE) { hit = true; this.meleeHit(a, bestE, def, fx, fz); }
    if (hit) {
      sfx('stab', clamp(1 - d0 / 50, 0, 1));
      if (a.isPlayer) this.shake = Math.min(1, this.shake + 0.3);
    }
  }
  meleeHit(a: Actor, e: Actor, def: WeaponDef, fx: number, fz: number) {
    e.x += fx * 0.5;
    e.z += fz * 0.5;
    this.fx.burst(e.x, e.y + 1.2, e.z, 8, 5, 0.5, 0.12, 0xc4162a, 16, 0.5);
    this.damageActor(e, def.dmg * (a.isPlayer ? 1 : 0.8), a, false, def.name, e.x, e.y + 1.2, e.z);
  }

  damageActor(t: Actor, dmg: number, src: Actor | null, head = false, wp = '', px = t.x, py = t.y + 1.2, pz = t.z) {
    if (!t.alive || t.phase === 'plane') return;
    if (src && src !== t && src.team === t.team) return; // no friendly fire
    let d = dmg;
    if (t.armor > 0) {
      const ab = Math.min(t.armor, d * 0.55);
      t.armor -= ab;
      d -= ab;
    }
    t.hp -= d;
    t.squash = 1;
    this.fx.burst(px, py, pz, head ? 8 : 4, 4, 0.5, 0.11, 0xc4162a, 16, 0.4);
    if (src && src.isPlayer && t !== src) {
      src.dmg += Math.min(dmg, Math.max(0, t.hp + d));
      this.showDmg(px, py + 0.3, pz, Math.round(dmg), head, t.hp <= 0);
      if (t.hp > 0) {
        this.ui.onHit(false, head);
        sfx(head ? 'head' : 'hit');
      }
    }
    if (t.isPlayer) {
      t.healT = 0;
      this.shake = Math.min(1, this.shake + 0.25 + dmg / 120);
      this.dmgTaken += d;
      if (src && src !== t) {
        this.deathRecap.push({ src: src.name, wp: wp || 'Weapon', dmg: Math.round(d), head, t: this.time });
        if (this.deathRecap.length > 8) this.deathRecap.shift();
      }
      let from: number | undefined;
      if (src && src !== t) {
        const vx = src.x - t.x, vz = src.z - t.z;
        const dotF = -vx * Math.sin(this.camYaw) - vz * Math.cos(this.camYaw);
        const dotR = vx * Math.cos(this.camYaw) - vz * Math.sin(this.camYaw);
        from = Math.atan2(dotR, dotF) * 180 / Math.PI;
      }
      this.ui.onHurt(false, from);
      sfx('hurt');
    } else if (t.ai && src && src !== t) {
      const ai = t.ai;
      if (!ai.target || !ai.target.alive || Math.random() < 0.5) {
        ai.target = src;
        ai.react = 0.25 + Math.random() * 0.3;
      }
      t.healT = 0;
    }
    if (t.hp <= 0) this.killActor(t, src, wp, head);
  }

  killActor(t: Actor, src: Actor | null, wp: string, head: boolean) {
    if (!t.alive) return;
    const ts = this.mode.teamSize ?? 1;
    if (ts > 1) {
      t.place = new Set(this.actors.filter((a) => a.alive).map((a) => a.team)).size;
    } else {
      t.place = this.aliveCount();
    }
    t.alive = false;
    t.hp = 0;
    if (t.vehicle) this.exitVehicle(t);
    const p = this.player;
    if (src && src !== t) src.kills++;
    this.fx.burst(t.x, t.y + 1, t.z, 20, 7, 0.8, 0.15, 0xc4162a, 16, 0.6);
    const who = src && src !== t ? src.name : 'The Storm';
    const kind = src === p ? 'mine' : t === p ? 'dead' : 'norm';
    // ---------- arena deathmatch: score + respawn ----------
    if (this.mode.respawn) {
      t.deaths++;
      t.respawnT = this.mode.respawn;
      if (src && src !== t) this.teamScore[src.team] = (this.teamScore[src.team] ?? 0) + 1;
      this.ui.onFeed(`${who}|${src && src !== t ? (wp || 'Weapon') + (head ? ' 🎯' : '') : 'Zone'}|${t.name}`, kind);
      if (src === p && t !== p) this.playerKillFx(t, head);
      if (t === p) {
        this.shake = 1;
        this.input.fire = false;
        this.ui.onToast('YOU DIED', `Redeploying in ${this.mode.respawn}s`, 'dead');
      }
      if (this.overtime) this.endOvertime();
      else this.checkRoomScore();
      return;
    }
    // ---------- battle royale: loot drops ----------
    const gx = t.x, gz = t.z;
    t.guns.forEach((g, i) => {
      if (g) this.addLoot('weapon', gx + rnd(-1.4, 1.4), gz + rnd(-1.4, 1.4), { wid: g.id });
      t.guns[i] = null;
    });
    if (t.melee !== 'knife') this.addLoot('weapon', gx + rnd(-1, 1), gz + rnd(-1, 1), { wid: t.melee });
    if (!this.mode.meleeOnly && (t.ammo.light > 0 || !t.isPlayer)) this.addLoot('ammo', gx + rnd(-1, 1), gz + rnd(-1, 1), { ammo: (['light', 'rifle', 'shell'] as AmmoType[])[Math.floor(Math.random() * 3)], amount: 24 });
    if (t.medkits > 0 || Math.random() < 0.35) this.addLoot('medkit', gx + rnd(-1, 1), gz + rnd(-1, 1));
    for (let i = 0; i < Math.min(2, t.gren); i++) this.addLoot('grenade', gx + rnd(-1, 1), gz + rnd(-1, 1));
    if (t.armor > 20) this.addLoot('shield', gx + rnd(-1, 1), gz + rnd(-1, 1));
    // feed
    this.ui.onFeed(`${who}|${src && src !== t ? (wp || 'Weapon') + (head ? ' 🎯' : '') : 'Zone'}|${t.name}`, kind);
    if (src === p && t !== p) this.playerKillFx(t, head);
    if (t === p) {
      this.shake = 1;
      this.input.fire = false;
      setEngine(false);
      const teamLeft = ts > 1 && this.actors.some((a) => a.team === p.team && a.alive);
      if (teamLeft) {
        this.ui.onToast('YOU DIED', 'Spectating your squad', 'dead');
      } else {
        this.endAt = this.time + 2.2;
        this.ui.onToast('YOU DIED', src && src !== t ? `Eliminated by ${src.name}` : 'The storm got you', 'dead');
      }
    }
    // last one / last team standing
    if (!this.endAt) {
      const teamsAlive = new Set(this.actors.filter((a) => a.alive).map((a) => a.team));
      if (teamsAlive.size <= 1 && teamsAlive.has(p.team)) {
        this.pendingWin = true;
        if (p.alive) p.place = 1;
        this.endAt = this.time + 2;
        this.ui.onToast('WINNER WINNER!', ts > 1 ? 'Your team is the last one standing' : 'Last one standing', 'win');
      }
    }
  }

  playerKillFx(t: Actor, head: boolean) {
    this.slow = 0.14;
    this.shake = Math.min(1, this.shake + 0.3);
    sfx('kill');
    this.ui.onHit(true, head);
    this.streak = this.time - this.lastKillT < 7 ? this.streak + 1 : 1;
    this.lastKillT = this.time;
    if (this.streak >= 2) this.bonusScore += (this.streak - 1) * 50;
    const names = ['', 'ELIMINATED', 'DOUBLE KILL!', 'TRIPLE KILL!!', 'QUAD KILL!!!', 'RAMPAGE!!!!', 'UNSTOPPABLE!!!', 'LEGENDARY!!!!'];
    const pts = (head ? 200 : 150) + (this.streak - 1) * 50;
    this.ui.onToast(names[Math.min(7, this.streak)], `${t.name} · +${pts}${this.streak > 1 ? ` ×${this.streak}` : ''}`, 'kill');
  }

  myTeamScore(): number {
    return this.teamScore[this.player.team] ?? 0;
  }

  foeTeamScore(): number {
    let best = 0;
    for (const [k, v] of Object.entries(this.teamScore)) {
      if (+k !== this.player.team) best = Math.max(best, v);
    }
    return best;
  }

  /** arena: a team hit the kill limit */
  checkRoomScore() {
    const m = this.mode;
    if (!m.scoreLimit || this.endAt) return;
    const mine = this.myTeamScore(), theirs = this.foeTeamScore();
    if (mine < m.scoreLimit && theirs < m.scoreLimit) return;
    this.pendingWin = mine > theirs;
    this.endAt = this.time + 1.6;
    this.ui.onToast(this.pendingWin ? 'TEAM VICTORY!' : 'TEAM DEFEAT', `Final ${mine} — ${theirs}`, this.pendingWin ? 'win' : 'dead');
  }

  /** arena overtime: first team to lead after time expires wins */
  endOvertime() {
    if (this.endAt) return;
    const mine = this.myTeamScore(), theirs = this.foeTeamScore();
    if (mine === theirs) return; // still tied — keep sudden death going
    this.pendingWin = mine > theirs;
    this.endAt = this.time + 1.6;
    this.ui.onToast(this.pendingWin ? 'TEAM VICTORY!' : 'TEAM DEFEAT', `Overtime ${mine} — ${theirs}`, this.pendingWin ? 'win' : 'dead');
  }

  /** arena time limit reached */
  endRoomByTime() {
    if (this.endAt || this.overtime) return;
    const mine = this.myTeamScore(), theirs = this.foeTeamScore();
    if (mine === theirs) {
      this.overtime = true;
      this.ui.onToast('SUDDEN DEATH', 'Next kill wins it', 'kill');
      return;
    }
    this.pendingWin = mine > theirs;
    this.endAt = this.time + 1.6;
    this.ui.onToast(this.pendingWin ? 'TIME! YOUR TEAM WINS' : 'TIME! DEFEAT', `Final ${mine} — ${theirs}`, this.pendingWin ? 'win' : 'dead');
  }

  respawnActor(a: Actor) {
    a.alive = true;
    a.hp = 100;
    a.armor = 0;
    a.guns = [{ id: 'pistol', mag: 12 }];
    a.slot = 1;
    a.ammo = { light: 36, rifle: 0, shell: 0 };
    a.melee = 'knife';
    a.medkits = 0;
    a.gren = 0;
    a.bomb = 0;
    a.vx = a.vy = a.vz = 0;
    a.reload = 0;
    a.burstLeft = 0;
    a.healT = 0;
    a.swing = 0;
    a.recoil = 0;
    a.pose = 0;
    a.vehicle = null;
    a.phase = 'ground';
    a.y = 0;
    a.onGround = true;
    a.respawnT = 0;
    const h = this.mode.half;
    const side = a.team === 0 ? -1 : 1; // team 0 spawns west, rivals east
    a.x = side * h * 0.72 + rnd(-12, 12);
    a.z = rnd(-h * 0.35, h * 0.35);
    a.yaw = Math.atan2(-(0 - a.x), -(0 - a.z)); // face arena center
    if (a.ai) {
      a.ai.target = null;
      a.ai.loot = null;
      a.ai.state = 'roam';
      a.ai.roamT = 0;
    }
    this.syncWeapon(a);
    if (a.isPlayer) {
      this.camYaw = a.yaw;
      this.camPitch = -0.1;
      this.input.fire = false;
      this.ui.onToast('REDEPLOYED', 'Pistol + 36 ammo · loot up fast', 'info');
    }
  }

  showDmg(x: number, y: number, z: number, dmg: number, head: boolean, kill: boolean) {
    const v = this.camTmp.set(x, y, z).project(this.camera);
    if (v.z > 1 || v.z < -1) return;
    const el = document.createElement('div');
    el.className = 'dmgnum' + (head ? ' head' : '') + (kill ? ' kill' : '');
    el.textContent = String(dmg);
    el.style.left = `${(v.x * 0.5 + 0.5) * window.innerWidth + rnd(-14, 14)}px`;
    el.style.top = `${(-v.y * 0.5 + 0.5) * window.innerHeight}px`;
    this.overlay.appendChild(el);
    setTimeout(() => el.remove(), 800);
  }

  explode(x: number, y: number, z: number, radius: number, dmg: number, owner: Actor | null, big: boolean) {
    const p = this.player;
    const fx = this.fx;
    fx.flash(x, y + 0.5, z, 0.5, radius * 0.75, 0.28, 0xffb347, 0.95);
    fx.flash(x, y + 0.5, z, 0.3, radius * 1.05, 0.45, 0xffffff, 0.35);
    fx.burst(x, y + 0.5, z, 26 + radius * 2, radius * 1.8, 0.8, 0.45, 0xff7a1a, 6, 0.7);
    fx.burst(x, y + 0.5, z, 16 + radius, radius * 1.2, 0.6, 0.55, 0xffd166, 3, 0.9);
    fx.burst(x, y + 0.5, z, 18, radius * 1.1, 1.6, 0.9, 0x2d2d33, -2, 1.1);
    fx.burst(x, y + 0.3, z, 14, radius * 1.6, 1.0, 0.18, 0x6b5a3a, 18, 0.5);
    const dp = Math.hypot(x - p.x, z - p.z);
    this.shake = Math.min(1, this.shake + clamp(1 - dp / (big ? 70 : 50), 0, 1) * (big ? 1.2 : 0.9));
    sfx('boom', clamp(1.1 - dp / 150, 0.05, 1));
    for (const e of this.actors) {
      if (!e.alive || e.phase === 'plane') continue;
      const d = Math.hypot(e.x - x, e.z - z);
      if (d > radius) continue;
      const k = 1 - d / radius;
      const nx = (e.x - x) / (d || 1), nz = (e.z - z) / (d || 1);
      e.x += nx * k * 2.5;
      e.z += nz * k * 2.5;
      this.damageActor(e, dmg * (0.2 + 0.8 * k), owner ?? e, false, big ? 'Bomb' : 'Grenade', e.x, e.y + 1.2, e.z);
    }
    for (const v of this.vehicles) {
      if (v.wreck) continue;
      const d = Math.hypot(v.x - x, v.z - z);
      if (d > radius + v.def.r) continue;
      v.speed += (Math.random() - 0.5) * 6;
      this.hurtVehicle(v, dmg * (1 - d / (radius + v.def.r)) * 1.1, owner);
    }
  }

  /* ------------------------------------------------ loot ------------------------------------------------ */
  takeLoot(l: Loot, text: string, quiet = false) {
    l.taken = true;
    l.mesh.visible = false;
    const col = RARITY_COLORS[l.rarity];
    this.fx.burst(l.x, 1, l.z, 10, 4, 0.5, 0.1, col, 6, 1);
    if (!quiet) sfx('pickup', 0.9);
    else sfx('pickup', 0.9);
    this.ui.onPick(text, col);
  }

  pickupPlayer() {
    const p = this.player;
    for (const l of this.loot) {
      if (l.taken) continue;
      if (Math.abs(l.y - p.y) > 1.8) continue;
      const dx = l.x - p.x, dz = l.z - p.z;
      if (dx * dx + dz * dz > 5.2) continue;
      switch (l.kind) {
        case 'weapon': {
          const def = WEAPONS[l.wid!];
          if (def.kind === 'melee') {
            if (def.tier > WEAPONS[p.melee].tier) {
              this.addLoot('weapon', p.x + 1, p.z + 1, { wid: p.melee, y: p.y });
              p.melee = def.id;
              this.syncWeapon(p);
              this.takeLoot(l, def.name);
            }
          } else {
            const same = p.guns.findIndex((g) => g && g.id === def.id);
            if (same >= 0) {
              p.ammo[def.ammo!] += def.mag;
              this.takeLoot(l, `${def.name} ammo`);
            } else {
              const empty = p.guns.findIndex((g) => !g);
              if (empty >= 0) {
                p.guns[empty] = { id: def.id, mag: def.mag };
                p.ammo[def.ammo!] += def.mag;
                if (p.slot === 0 || (p.slot === 1 && def.tier > WEAPONS[p.guns[0]!.id].tier && empty === 1)) {
                  p.slot = empty + 1;
                  this.syncWeapon(p);
                }
                this.takeLoot(l, def.name);
              }
            }
          }
          break;
        }
        case 'ammo': p.ammo[l.ammo!] += l.amount; this.takeLoot(l, `+${l.amount} ${l.ammo} ammo`); break;
        case 'medkit': if (p.medkits < 5) { p.medkits++; this.takeLoot(l, 'Medkit'); } break;
        case 'shield': if (p.armor < 100) { p.armor = Math.min(100, p.armor + 50); this.takeLoot(l, 'Armor Vest'); } break;
        case 'grenade': if (p.gren < 6) { p.gren++; this.takeLoot(l, 'Grenade'); } break;
        case 'bomb': if (p.bomb < 3) { p.bomb++; this.takeLoot(l, 'Mega Bomb'); } break;
      }
    }
  }

  pickupBot(b: Actor, l: Loot) {
    if (l.taken) return;
    switch (l.kind) {
      case 'weapon': {
        const def = WEAPONS[l.wid!];
        if (def.kind === 'melee') { if (def.tier > WEAPONS[b.melee].tier) b.melee = def.id; l.taken = true; }
        else {
          const empty = b.guns.findIndex((g) => !g);
          if (empty >= 0) { b.guns[empty] = { id: def.id, mag: def.mag }; l.taken = true; }
          else {
            const lo = WEAPONS[b.guns[0]!.id].tier <= WEAPONS[b.guns[1]!.id].tier ? 0 : 1;
            if (def.tier > WEAPONS[b.guns[lo]!.id].tier) { b.guns[lo] = { id: def.id, mag: def.mag }; l.taken = true; }
          }
        }
        break;
      }
      case 'medkit': b.medkits++; l.taken = true; break;
      case 'shield': b.armor = Math.min(100, b.armor + 50); l.taken = true; break;
      case 'grenade': b.gren++; l.taken = true; break;
      case 'bomb': b.bomb++; l.taken = true; break;
      default: l.taken = true;
    }
    if (l.taken) {
      l.mesh.visible = false;
      this.botEquip(b);
    }
  }

  botEquip(b: Actor) {
    let best = 0, bt = -1;
    b.guns.forEach((g, i) => {
      if (g && WEAPONS[g.id].tier > bt) { bt = WEAPONS[g.id].tier; best = i + 1; }
    });
    b.slot = bt >= 0 ? best : 0;
    this.syncWeapon(b);
  }

  botJump(b: Actor) {
    const ai = b.ai!;
    b.phase = 'fall';
    b.y = this.plane!.alt;
    const ts = this.mode.teamSize ?? 1;
    if (ts > 1 && b.team === this.player.team && !b.isPlayer) {
      // teammates land beside the player
      ai.landX = this.player.x + rnd(-14, 14);
      ai.landZ = this.player.z + rnd(-14, 14);
    } else {
      // pick landing spot: nearest of a few random loot spots to jump point
      let best = this.world.spots[0], bd = 1e9;
      for (let i = 0; i < 6; i++) {
        const s = this.world.spots[Math.floor(Math.random() * this.world.spots.length)];
        const d = Math.hypot(s.x - b.x, s.z - b.z);
        if (d < bd) { bd = d; best = s; }
      }
      ai.landX = best.x + rnd(-3, 3);
      ai.landZ = best.z + rnd(-3, 3);
    }
  }

  airdrop() {
    const z = this.zone;
    const a = Math.random() * 6.28;
    const r = Math.sqrt(Math.random()) * z.tr * 0.8;
    const x = clamp(z.tx + Math.cos(a) * r, -this.mode.half + 15, this.mode.half - 15);
    const zz = clamp(z.tz + Math.sin(a) * r, -this.mode.half + 15, this.mode.half - 15);
    const crate = makeLootBox(0xef4444);
    crate.position.set(x, 0, zz);
    this.worldGroup.add(crate);
    const smoke = new THREE.Mesh(BEAM, new THREE.MeshBasicMaterial({ color: 0xff3b3b, transparent: true, opacity: 0.35, depthWrite: false, side: THREE.DoubleSide, fog: false }));
    smoke.scale.set(2, 3, 2);
    smoke.position.set(x, 0, zz);
    this.worldGroup.add(smoke);
    const prot = { x, z: zz };
    this.world.resolve(prot, 1);
    this.world.addBox(x - 0.8, zz - 0.8, x + 0.8, zz + 0.8, 1.2);
    const pool: WeaponId[] = this.mode.meleeOnly ? ['axe', 'axe'] : ['sniper', 'ar', 'shotgun', 'smg', 'lmg', 'revolver'];
    for (let i = 0; i < 3; i++) {
      const id = pool[Math.floor(Math.random() * pool.length)];
      this.addLoot('weapon', x + Math.cos(i * 2.1) * 2.6, zz + Math.sin(i * 2.1) * 2.6, { wid: id, rarity: 4 });
    }
    this.addLoot('shield', x + 1, zz - 3, { rarity: 4 });
    this.addLoot('bomb', x - 3, zz + 1);
    this.airdrops.push({ x, z: zz });
    this.ui.onToast('AIRDROP LANDED', 'Legendary loot · red smoke on the map', 'info');
    sfx('zone');
  }

  /* ------------------------------------------------ update ------------------------------------------------ */
  updatePlane(dt: number) {
    const pl = this.plane;
    if (!pl) return;
    pl.p += (pl.speed / pl.len) * dt;
    pl.x = pl.sx + pl.dx * pl.len * pl.p;
    pl.z = pl.sz + pl.dz * pl.len * pl.p;
    pl.mesh.position.set(pl.x, pl.alt, pl.z);
    pl.mesh.visible = pl.p < 1.1;
    const prop = pl.mesh.userData.prop as THREE.Object3D | undefined;
    const prop2 = pl.mesh.userData.prop2 as THREE.Object3D | undefined;
    if (prop) prop.rotation.z += dt * 40;
    if (prop2) prop2.rotation.z -= dt * 40;
    for (const a of this.actors) {
      if (a.phase !== 'plane') continue;
      a.x = pl.x; a.z = pl.z; a.y = pl.alt;
      if (a.isPlayer) {
        if (pl.p >= this.playerJumpAt || pl.p > 0.95) this.jumpOut(a);
      } else if (a.alive && pl.p >= a.ai!.jumpAt) this.botJump(a);
    }
  }

  jumpOut(a: Actor) {
    const pl = this.plane!;
    a.phase = 'fall';
    // fly wherever the camera is looking; only sync to plane dir if still facing it
    const fx = -Math.sin(this.camYaw), fz = -Math.cos(this.camYaw);
    const aligned = fx * pl.dx + fz * pl.dz > 0.9;
    const sx = aligned ? pl.dx : fx;
    const sz = aligned ? pl.dz : fz;
    if (aligned) this.camYaw = a.yaw;
    a.vx = sx * 26;
    a.vz = sz * 26;
    a.vy = -4;
    this.camPitch = -0.25;
    sfx('jump');
    this.shake = 0.5;
    this.ui.onToast(
      'SKYDIVE!',
      this.isTouch ? 'STICK STEERS · LOOK DOWN TO DIVE · JUMP = PARACHUTE' : 'WASD STEERS · LOOK DOWN TO DIVE · SPACE = PARACHUTE',
      'info',
    );
  }

  updatePlayer(dt: number) {
    const p = this.player;
    const inp = this.input;
    if (!p.alive) { inp.lookX = inp.lookY = 0; inp.jump = false; return; }
    // look
    const sens = 0.0022 * this.settings.sens * (inp.ads ? 0.55 : 1);
    if (inp.lookX || inp.lookY) this.lastLook = this.time;
    this.camYaw -= inp.lookX * sens;
    this.camPitch -= inp.lookY * sens;
    inp.lookX = inp.lookY = 0;
    this.camPitch = clamp(this.camPitch, -1.45, 1.3);
    // vehicle auto-follow
    if (p.vehicle && this.time - this.lastLook > 1.2) {
      const v = p.vehicle;
      let diff = v.yaw - this.camYaw;
      diff = Math.atan2(Math.sin(diff), Math.cos(diff));
      this.camYaw += diff * Math.min(1, 2.5 * dt) * Math.min(1, Math.abs(v.speed) / 8);
      this.camPitch += (-0.2 - this.camPitch) * Math.min(1, 1.5 * dt);
    }
    p.yaw = this.camYaw;
    p.pitch = this.camPitch;
    const jumpPressed = inp.jump;
    inp.jump = false;
    const m = this.moveInput();
    const fx = -Math.sin(this.camYaw), fz = -Math.cos(this.camYaw);
    const rx = Math.cos(this.camYaw), rz = -Math.sin(this.camYaw);
    p.cd -= dt;
    p.ramCd -= dt;
    p.swing = Math.max(0, p.swing - dt * 4);
    p.recoil = Math.max(0, p.recoil - dt * 10);
    if (p.reload > 0) { p.reload -= dt; if (p.reload <= 0) this.finishReload(p); }

    if (p.phase === 'plane') {
      // jump whenever you want — auto-eject only near the end of the flight
      if (jumpPressed) this.jumpOut(p);
      return;
    }
    if (p.phase === 'fall' || p.phase === 'chute') {
      if (p.phase === 'fall') {
        if (jumpPressed && p.y < 140) this.openChute(p);
        // look down = dive (fast, less travel) · look up/horizontal = glide (far)
        const ld = clamp((-p.pitch + 0.15) / 0.9, 0, 1);
        const hs = 34 - 26 * ld;
        const tvy = -(28 + 34 * ld);
        // full WASD steering; S air-brakes, A/D bank sideways
        const back = Math.max(-m.y, 0);
        const mul = hs * (1 - back * 0.55);
        const wx = fx * m.y * mul + rx * m.x * hs * 0.55;
        const wz = fz * m.y * mul + rz * m.x * hs * 0.55;
        p.vx += (wx - p.vx) * Math.min(1, 3.2 * dt);
        p.vz += (wz - p.vz) * Math.min(1, 3.2 * dt);
        p.vy += (tvy - p.vy) * Math.min(1, 3 * dt);
        if (p.y < 52) this.openChute(p);
      } else {
        // parachute — SPACE cuts it for a fast drop
        if (jumpPressed) {
          p.phase = 'fall';
          p.vy = Math.min(p.vy, -14);
          sfx('click', 0.7);
          if (p.y < 10) this.land(p);
          return;
        }
        const wx = fx * m.y * 16 + rx * m.x * 11, wz = fz * m.y * 16 + rz * m.x * 11;
        p.vx += (wx - p.vx) * Math.min(1, 2.4 * dt);
        p.vz += (wz - p.vz) * Math.min(1, 2.4 * dt);
        p.vy += (-10 - p.vy) * Math.min(1, 4 * dt);
      }
      p.x += p.vx * dt; p.z += p.vz * dt; p.y += p.vy * dt;
      const pp = { x: p.x, z: p.z };
      this.world.resolve(pp, 0.5);
      p.x = pp.x; p.z = pp.z;
      if (p.y <= 0) this.land(p);
      return;
    }
    if (p.phase === 'vehicle') {
      return;
    }

    // ground movement
    const sprinting = (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || inp.sprint || (this.isTouch && m.l > 0.92)) && m.y > 0.1 && !inp.ads;
    let speed = sprinting ? 8.6 : 5.6;
    if (p.healT > 0) speed *= 0.55;
    if (inp.ads) speed *= 0.7;
    const wx = (fx * m.y + rx * m.x) * speed;
    const wz = (fz * m.y + rz * m.x) * speed;
    const acc = p.onGround ? 14 : 3;
    p.vx += (wx - p.vx) * Math.min(1, acc * dt);
    p.vz += (wz - p.vz) * Math.min(1, acc * dt);
    if (jumpPressed && p.onGround) { p.vy = 7.2; p.onGround = false; }
    p.vy -= 24 * dt;
    p.y += p.vy * dt;
    const floorY = this.world.getFloorY(p.x, p.z, p.y);
    if (p.y <= floorY) { p.y = floorY; p.vy = 0; p.onGround = true; }
    p.x += p.vx * dt;
    p.z += p.vz * dt;
    const pp = { x: p.x, z: p.z };
    this.world.resolve(pp, 0.5);
    p.x = pp.x; p.z = pp.z;
    p.speed = Math.hypot(p.vx, p.vz);
    p.walkT += p.speed * dt * 1.1;
    // healing
    if (p.healT > 0) {
      p.healT -= dt;
      if (p.healT <= 0) {
        p.hp = Math.min(100, p.hp + 55);
        p.medkits--;
        this.fx.burst(p.x, 1.2, p.z, 14, 3, 0.8, 0.12, 0x4ade80, -2, 1);
        sfx('heal');
      }
    }
    // aim assist (touch)
    const wantFire = inp.fire && p.healT <= 0;
    if (this.isTouch && wantFire) this.aimAssist(dt);
    // firing
    const def = WEAPONS[p.weaponId];
    const edge = inp.fire && !this.prevFire;
    this.prevFire = inp.fire;
    if (wantFire && p.cd <= 0 && p.reload <= 0) {
      if (def.kind === 'melee') {
        if (def.auto || edge) this.meleeAttack(p);
      } else {
        const cont = def.auto || p.burstLeft > 0;
        if (edge && def.burst && p.burstLeft === 0) p.burstLeft = def.burst;
        if (cont || edge) {
          const g = p.gun!;
          if (g.mag > 0) this.playerShoot();
          else if (p.ammo[def.ammo!] > 0) { p.burstLeft = 0; this.startReload(p); }
          else if (edge) { p.burstLeft = 0; p.cd = 0.25; sfx('click', 0.8); }
        }
      }
    }
    this.pickupPlayer();
  }

  aimAssist(dt: number) {
    const p = this.player;
    const d = this.camDir;
    let best: Actor | null = null, ba = 0.12;
    for (const e of this.actors) {
      if (e === p || !e.alive || e.team === p.team || e.phase === 'plane' || e.phase === 'vehicle') continue;
      const dx = e.x - this.camera.position.x, dy = e.y + 1.3 - this.camera.position.y, dz = e.z - this.camera.position.z;
      const l = Math.hypot(dx, dy, dz);
      if (l > 70) continue;
      const dot = (dx * d.x + dy * d.y + dz * d.z) / l;
      const ang = Math.acos(clamp(dot, -1, 1));
      if (ang < ba) { ba = ang; best = e; }
    }
    if (!best) return;
    const dx = best.x - this.camera.position.x, dy = best.y + 1.3 - this.camera.position.y, dz = best.z - this.camera.position.z;
    const ty = Math.atan2(-dx, -dz);
    const tp = Math.atan2(dy, Math.hypot(dx, dz));
    let dyaw = ty - this.camYaw;
    dyaw = Math.atan2(Math.sin(dyaw), Math.cos(dyaw));
    this.camYaw += dyaw * Math.min(1, 6 * dt);
    this.camPitch += (tp - this.camPitch) * Math.min(1, 6 * dt);
  }

  openChute(p: Actor) {
    if (p.phase !== 'fall') return;
    p.phase = 'chute';
    sfx('chute');
    this.shake = Math.max(this.shake, 0.35);
    this.fov -= 6;
  }

  land(a: Actor) {
    a.y = 0;
    a.vy = 0;
    a.phase = 'ground';
    a.onGround = true;
    this.fx.burst(a.x, 0.2, a.z, 18, 7, 0.7, 0.3, 0xa89572, 6, 0.1);
    if (a.isPlayer) {
      this.shake = Math.max(this.shake, 0.55);
      sfx('land');
      this.ui.onToast('LANDED!', 'Grab loot · glowing items are weapons', 'info');
    } else {
      const d = Math.hypot(a.x - this.player.x, a.z - this.player.z);
      sfx('land', clamp(1 - d / 60, 0, 1) * 0.5);
    }
  }

  updateProjectiles(dt: number) {
    for (let i = this.projs.length - 1; i >= 0; i--) {
      const pr = this.projs[i];
      pr.vy -= 24 * dt;
      pr.x += pr.vx * dt; pr.y += pr.vy * dt; pr.z += pr.vz * dt;
      if (pr.y < 0.25) {
        pr.y = 0.25;
        pr.vy = -pr.vy * 0.4;
        pr.vx *= 0.7; pr.vz *= 0.7;
        if (Math.abs(pr.vy) < 1.5) pr.vy = 0;
      }
      const pp = { x: pr.x, z: pr.z };
      if (this.world.resolve(pp, 0.25)) {
        pr.x = pp.x; pr.z = pp.z;
        pr.vx *= -0.35; pr.vz *= -0.35;
      }
      pr.fuse -= dt;
      pr.mesh.position.set(pr.x, pr.y, pr.z);
      const blink = Math.floor(pr.fuse * (pr.fuse < 1 ? 12 : 5)) % 2 === 0;
      (pr.mesh.material as THREE.MeshBasicMaterial).color.set(blink ? 0xff3030 : pr.type === 'bomb' ? 0x15171b : 0x5b8c1a);
      pr.trail -= dt;
      if (pr.trail <= 0) { pr.trail = 0.04; this.fx.emit(pr.x, pr.y, pr.z, rnd(-0.3, 0.3), rnd(0, 0.6), rnd(-0.3, 0.3), 0.4, 0.12, 0x999999, 0); }
      if (pr.fuse <= 0) {
        this.worldGroup.remove(pr.mesh);
        this.projs.splice(i, 1);
        if (pr.type === 'bomb') this.explode(pr.x, pr.y, pr.z, 15, 190, pr.owner, true);
        else this.explode(pr.x, pr.y, pr.z, 8.5, 100, pr.owner, false);
      }
    }
  }

  updateZone(dt: number) {
    const z = this.zone;
    if (!z || this.mode.respawn) return;
    // hold the countdown while the drop plane is still flying — match time starts once you're out
    if (this.plane && this.plane.p < 1.1) {
      if (this.zoneMesh) {
        this.zoneMesh.scale.set(z.r, 1, z.r);
        this.zoneMesh.position.x = z.cx;
        this.zoneMesh.position.z = z.cz;
        if (this.zoneTex) this.zoneTex.offset.y -= dt * 0.25;
      }
      return;
    }
    z.t += dt;
    if (z.stage === 'wait') {
      if (z.t >= z.dur) {
        z.stage = 'shrink';
        z.t = 0;
        z.dur = this.mode.phases[z.phase].shrink;
        this.ui.onToast('ZONE SHRINKING!', 'Run to the white circle', 'zone');
        sfx('zone');
      }
    } else if (z.stage === 'shrink') {
      const k = Math.min(1, z.t / z.dur);
      z.cx = z.fx + (z.tx - z.fx) * k;
      z.cz = z.fz + (z.tz - z.fz) * k;
      z.r = z.fr + (z.tr - z.fr) * k;
      if (z.t >= z.dur) {
        z.cx = z.tx; z.cz = z.tz; z.r = z.tr;
        if (z.phase + 1 < this.mode.phases.length) this.startPhase(z.phase + 1);
        else { z.stage = 'final'; z.dps = 18; }
      }
    }
    if (this.zoneMesh) {
      this.zoneMesh.scale.set(z.r, 1, z.r);
      this.zoneMesh.position.x = z.cx;
      this.zoneMesh.position.z = z.cz;
      if (this.zoneTex) this.zoneTex.offset.y -= dt * 0.25;
    }
    for (const a of this.actors) {
      if (!a.alive || a.phase === 'plane') continue;
      const d = Math.hypot(a.x - z.cx, a.z - z.cz);
      if (d > z.r) {
        const dmg = z.dps * dt;
        a.hp -= dmg;
        if (a.isPlayer) {
          if (Math.random() < dt * 2) sfx('hurt', 0.4);
          this.shake = Math.max(this.shake, 0.08);
        }
        a.squash = Math.max(a.squash, 0.2);
        if (a.hp <= 0) this.killActor(a, null, 'Zone', false);
      }
    }
    if (this.airdropAt > 0 && this.time >= this.airdropAt) {
      this.airdropAt = 0;
      this.airdrop();
    }
  }

  updateLoot(dt: number) {
    const cam = this.camera.position;
    const visRange = Math.max(120, this.mode.half * 0.35);
    const visRange2 = visRange * visRange;
    for (const l of this.loot) {
      if (l.taken) continue;
      const dx = l.x - cam.x, dz = l.z - cam.z;
      const vis = dx * dx + dz * dz < visRange2;
      l.mesh.visible = vis;
      if (!vis) continue;
      l.phase += dt * 2;
      const item = l.mesh.userData.item as THREE.Object3D;
      item.rotation.y += dt * 1.6;
      item.position.y = 0.95 + Math.sin(l.phase) * 0.12;
    }
    this.cleanT -= dt;
    if (this.cleanT <= 0) {
      this.cleanT = 4;
      this.loot = this.loot.filter((l) => {
        if (l.taken) this.worldGroup.remove(l.mesh);
        return !l.taken;
      });
    }
  }

  animateActors(dt: number) {
    const cam = this.camera.position;
    const visRange = Math.max(160, this.mode.half * 0.45);
    const visRange2 = visRange * visRange;
    for (const a of this.actors) {
      const h = a.human;
      a.squash = Math.max(0, a.squash - dt * 6);
      if (a.phase === 'plane') { h.root.visible = false; continue; }
      const dx = a.x - cam.x, dz = a.z - cam.z;
      if (dx * dx + dz * dz > visRange2 && a.phase !== 'fall') { h.root.visible = false; continue; }
      const inCar = a.phase === 'vehicle' && a.vehicle && a.vehicle.type !== 'bike';
      h.root.visible = !inCar;
      if (inCar) continue;
      const hidden = false;
      void hidden;
      h.root.position.set(a.x, 0, a.z);
      h.shadow.visible = a.alive && a.phase !== 'vehicle';
      const sc = 1 + a.squash * 0.12;
      h.body.scale.set(sc, 1 - a.squash * 0.06, sc);
      // pose
      const targetPose = !a.alive ? -1 : a.phase === 'fall' ? 1 : 0;
      a.pose += (targetPose - a.pose) * Math.min(1, (a.alive ? 6 : 9) * dt);
      let sw = 0;
      let moveAmt = 0;
      let knL = 0, knR = 0;
      if (a.alive && a.phase === 'ground') {
        const sp = a.isPlayer ? a.speed : (a.ai?.speed ?? 0);
        moveAmt = Math.min(1, sp / 6);
        sw = Math.sin(a.walkT) * moveAmt * 0.92;
        knL = Math.max(0, -Math.cos(a.walkT)) * moveAmt * 1.15 + 0.05 * (1 - moveAmt);
        knR = Math.max(0, Math.cos(a.walkT)) * moveAmt * 1.15 + 0.05 * (1 - moveAmt);
        if (!a.isPlayer) a.walkT += sp * dt * 1.1;
      } else if (a.phase === 'fall') {
        sw = Math.sin(this.time * 16 + a.id) * 0.35;
        knL = 0.85 + Math.sin(this.time * 14 + a.id) * 0.15;
        knR = 0.85 - Math.sin(this.time * 14 + a.id) * 0.15;
      }
      const sprintLean = a.alive && a.phase === 'ground' ? -moveAmt * 0.14 : 0;
      h.body.rotation.y = a.yaw + (a.alive && a.phase === 'ground' ? Math.sin(a.walkT) * moveAmt * 0.07 : 0);
      h.body.rotation.x = (a.pose > 0 ? -a.pose * 1.35 : -a.pose * 1.5) + sprintLean;
      h.body.rotation.z = a.alive && a.phase === 'ground' ? -Math.sin(a.walkT) * moveAmt * 0.035 : 0;
      const strideBob = a.alive && a.phase === 'ground' ? Math.abs(Math.sin(a.walkT)) * 0.052 * moveAmt - a.squash * 0.14 : 0;
      let by = a.y + Math.abs(a.pose) * (a.pose > 0 ? 0.9 : 0.15) + strideBob;
      h.canopy.visible = a.phase === 'chute';
      if (h.canopy.visible) {
        h.canopy.rotation.z = Math.sin(this.time * 1.9 + a.id) * 0.08;
        h.canopy.rotation.x = Math.cos(this.time * 1.5 + a.id) * 0.06;
      }
      if (a.phase === 'vehicle') by = 0.25;
      h.body.position.y = by;
      // articulated thigh + knee legs (-Z is forward, so -kn bends knee backward)
      const sqBend = a.squash * 0.65;
      h.legL.rotation.x = sw + sqBend;
      h.legR.rotation.x = -sw + sqBend;
      h.shinL.rotation.x = -(knL + sqBend * 1.5);
      h.shinR.rotation.x = -(knR + sqBend * 1.5);
      if (a.phase === 'chute') {
        const dang = Math.sin(this.time * 2.4 + a.id) * 0.1;
        h.legL.rotation.x = 0.28 + dang;
        h.legR.rotation.x = 0.28 - dang;
        h.shinL.rotation.x = -0.45;
        h.shinR.rotation.x = -0.45;
      }
      // ---- arm animation ----
      const def = WEAPONS[a.weaponId];
      const isGun = def.kind === 'gun';
      const isMelee = def.kind === 'melee';
      const onBike = a.phase === 'vehicle' && a.vehicle?.type === 'bike';
      const relProg = a.reload > 0 && def.reload ? 1 - a.reload / def.reload : 0;
      const relK = a.reload > 0 ? Math.sin(Math.min(1, Math.max(0, relProg)) * Math.PI) : 0;
      // base pitch angle for aiming (positive = looking up)
      let aim = a.alive ? Math.max(-0.7, Math.min(0.9, a.pitch)) : 0;
      let swingAmt = 0;
      if (a.swing > 0 && isMelee) swingAmt = Math.sin(a.swing * Math.PI);
      if (a.phase === 'fall') aim = 1.1;
      if (a.reload > 0) aim -= 0.28 * relK;
      // walk bob for arms + idle breathing
      const armBob = Math.sin(a.walkT) * moveAmt * 0.35;
      const armBob2 = Math.sin(a.walkT + Math.PI) * moveAmt * 0.35;
      const breathe = Math.sin(this.time * 1.8 + a.id * 1.7) * 0.035 * (1 - moveAmt);
      // name tags for teammates + nearby enemies
      const ts0 = this.mode.teamSize ?? 1;
      if (a.alive && ts0 > 1) {
        const ally = a.team === this.player.team;
        const dist = Math.hypot(a.x - this.player.x, a.z - this.player.z);
        if (ally || dist < 40) {
          setHumanTag(h, a.name, ally ? '#4ade80' : '#f87171');
          if (h.tag) h.tag.visible = true;
        } else if (h.tag) h.tag.visible = false;
      } else if (h.tag) h.tag.visible = false;
      // bike riding pose: lean forward, arms on handlebars, bent knees
      if (onBike) {
        h.holder.rotation.x = 1.05;
        h.holder.rotation.z = -0.15;
        h.holder.position.z = -0.08;
        h.armL.rotation.x = 1.05;
        h.armL.rotation.z = 0.15;
        h.legL.rotation.x = 0.72;
        h.legR.rotation.x = 0.72;
        h.shinL.rotation.x = -0.85;
        h.shinR.rotation.x = -0.85;
        h.body.rotation.x = -0.35; // lean forward
        h.head.rotation.x = 0.3;
        h.head.rotation.y = 0;
      } else {
      // RIGHT ARM (holder — grips the weapon)
      if (!a.alive) {
        h.holder.rotation.x = 0.15;
        h.holder.rotation.z = 0.1;
        h.holder.position.z = -0.02;
      } else if (a.phase === 'fall' || a.phase === 'chute') {
        h.holder.rotation.x = 1.0 + armBob * 0.5;
        h.holder.rotation.z = 0.15;
        h.holder.position.z = -0.04;
      } else if (isGun) {
        // gun ready pose + recoil kick + tactical reload cant
        h.holder.rotation.x = 1.25 + aim * 0.55 + a.recoil * 0.18 + armBob * 0.25 + breathe;
        h.holder.rotation.z = -0.13 + armBob * 0.1 - relK * 0.42;
        h.holder.position.z = -0.05 + a.recoil * 0.13;
      } else if (isMelee) {
        // melee: windup & snappy slash arc
        h.holder.rotation.x = 1.55 + aim * 0.3 + armBob * 0.2 + breathe - swingAmt * 1.15;
        h.holder.rotation.z = -0.1 + armBob * 0.15 + swingAmt * 0.25;
        h.holder.position.z = -0.05 - swingAmt * 0.25;
      } else {
        // unarmed: natural swing + idle sway
        h.holder.rotation.x = armBob2 + breathe;
        h.holder.rotation.z = 0.05;
        h.holder.position.z = -0.02;
      }
      // LEFT ARM (support / mag reload / free swing)
      if (!a.alive) {
        h.armL.rotation.x = 0.2;
        h.armL.rotation.z = -0.1;
      } else if (a.phase === 'fall' || a.phase === 'chute') {
        h.armL.rotation.x = 1.0 + armBob2 * 0.5;
        h.armL.rotation.z = -0.15;
      } else if (isGun) {
        if (relK > 0.02) {
          // Mag pouch grab -> receiver slap
          const slap = Math.sin(relProg * Math.PI * 2);
          h.armL.rotation.x = 1.15 - relK * 0.65 + slap * 0.28;
          h.armL.rotation.z = 0.75 - relK * 0.45;
        } else {
          h.armL.rotation.x = 1.15 + aim * 0.5 + armBob * 0.2 + breathe;
          h.armL.rotation.z = 0.75 + armBob * 0.08;
        }
      } else if (isMelee) {
        h.armL.rotation.x = 0.3 + armBob2 + breathe - swingAmt * 0.35;
        h.armL.rotation.z = -0.15;
      } else {
        h.armL.rotation.x = armBob + breathe;
        h.armL.rotation.z = -0.05;
      }
      } // end non-bike
      // weapon orientation: gun barrel follows aim + tactical reload tilt, knife points along arm
      if (h.weapon) {
        h.weapon.rotation.z = isGun ? relK * 0.45 : 0;
        if (isGun) {
          if (!a.alive) h.weapon.rotation.x = -h.holder.rotation.x;
          else if (a.phase === 'fall' || a.phase === 'chute') h.weapon.rotation.x = -h.holder.rotation.x;
          else h.weapon.rotation.x = aim + a.recoil * 0.32 - h.holder.rotation.x - h.body.rotation.x;
        } else if (isMelee) {
          h.weapon.rotation.x = -Math.PI / 2;
        } else {
          h.weapon.rotation.x = 0;
        }
      }
      // head glances toward aim + subtle idle surveillance scan
      if (!onBike) {
        h.head.rotation.x = aim * 0.4 - sprintLean * 0.6;
        h.head.rotation.y = a.alive && moveAmt < 0.12 && a.phase === 'ground' ? Math.sin(this.time * 0.85 + a.id * 2.1) * 0.14 : 0;
      }
      if (!a.isPlayer) {
        a.swing = Math.max(0, a.swing - dt * 4);
        a.recoil = Math.max(0, a.recoil - dt * 10);
      }
    }
  }

  update(dt: number) {
    this.time += dt;
    this.updatePlane(dt);
    this.updatePlayer(dt);
    for (const a of this.actors) {
      if (a.isPlayer || !a.alive) continue;
      a.cd -= dt;
      a.ramCd -= dt;
      if (a.reload > 0) { a.reload -= dt; if (a.reload <= 0) this.finishReload(a); }
      updateBot(this, a, dt);
    }
    this.world.updateDoors(dt, this.actors);
    if (this.mode.respawn && this.state === 'playing') {
      for (const a of this.actors) {
        if (a.alive || a.respawnT <= 0) continue;
        a.respawnT -= dt;
        if (a.respawnT <= 0) this.respawnActor(a);
      }
      if (this.mode.timeLimit && this.time >= this.mode.timeLimit && !this.endAt) this.endRoomByTime();
    }
    this.updateVehicles(dt);
    this.updateProjectiles(dt);
    this.updateZone(dt);
    this.updateLoot(dt);
    this.fx.update(dt);
    if (this.endAt && this.time >= this.endAt && !this.finished) {
      this.finish(this.pendingWin ?? this.player.alive);
    }
  }

  /* ------------------------------------------------ camera ------------------------------------------------ */
  updateCamera(dt: number, real: number) {
    const p = this.player;
    const cam = this.camera;
    let yaw = this.camYaw, pitch = this.camPitch;
    let tx = p.x, ty = p.y + 1.65, tz = p.z;
    let dist = 4.1, shoulder = 0.75;
    const ads = this.input.ads && p.phase === 'ground' && p.alive;
    if (ads) { dist = 2.4; shoulder = 0.55; }
    let baseFov = this.settings.fov;
    if (window.innerWidth < window.innerHeight) baseFov += 10;
    let tfov = baseFov;
    if (p.phase === 'plane') {
      dist = 26; shoulder = 0; ty = p.y + 5;
    } else if (p.phase === 'fall') {
      dist = 7.5; shoulder = 0; ty = p.y + 1.2; tfov += 10;
    } else if (p.phase === 'chute') {
      dist = 8; shoulder = 0.5; ty = p.y + 2.2;
    } else if (p.phase === 'vehicle' && p.vehicle) {
      dist = p.vehicle.def.cam; shoulder = 0; ty = (p.vehicle.type === 'truck' ? 3.2 : 2.2);
      tfov += (Math.abs(p.vehicle.speed) / p.vehicle.def.max) * 12;
    } else if (ads) {
      tfov = WEAPONS[p.weaponId].zoom;
    } else if (this.keys.has('ShiftLeft') && p.speed > 6) tfov += 4;
    if (!p.alive || this.state === 'over') {
      // orbit — spectate a living teammate first in team modes
      const focus = p.alive ? p : this.actors.find((a) => a.alive && a.team === p.team) ?? this.actors.find((a) => a.alive) ?? p;
      const t = this.time * 0.35;
      tx = focus.x; tz = focus.z; ty = focus.y + 1.5;
      yaw = t; pitch = -0.35; dist = 7; shoulder = 0;
      this.camYaw = yaw;
    }
    this.fov += (tfov - this.fov) * Math.min(1, 9 * dt);
    cam.fov = this.fov;
    cam.updateProjectionMatrix();
    const cp = Math.cos(pitch);
    const dx = -Math.sin(yaw) * cp, dy = Math.sin(pitch), dz = -Math.cos(yaw) * cp;
    this.camDir.set(dx, dy, dz);
    const rx = Math.cos(yaw), rz = -Math.sin(yaw);
    let cx = tx - dx * dist + rx * shoulder;
    let cy = ty - dy * dist;
    let cz = tz - dz * dist + rz * shoulder;
    // camera collision
    if (p.phase === 'ground' || p.phase === 'vehicle' || !p.alive) {
      const vx = cx - tx, vy = cy - ty, vz = cz - tz;
      const len = Math.hypot(vx, vy, vz);
      const t = this.world.ray(tx, ty, tz, vx / len, vy / len, vz / len, len);
      if (t < len) {
        const k = Math.max(0.6, t - 0.3);
        cx = tx + (vx / len) * k; cy = ty + (vy / len) * k; cz = tz + (vz / len) * k;
      }
    }
    if (cy < 0.4) cy = 0.4;
    this.camDist = Math.hypot(cx - tx, cy - ty, cz - tz);
    // shake
    this.shake = Math.max(0, this.shake - real * 1.7);
    const s = this.shake * this.shake;
    const t = performance.now() * 0.05;
    cam.position.set(cx + Math.sin(t * 1.3) * s * 0.35, cy + Math.cos(t * 1.7) * s * 0.35, cz + Math.sin(t * 1.1 + 2) * s * 0.35);
    cam.rotation.set(pitch + Math.sin(t * 1.9) * s * 0.03, yaw + Math.cos(t * 1.4) * s * 0.03, Math.sin(t * 1.6) * s * 0.05);
    this.sky.position.copy(cam.position);
  }

  /* ------------------------------------------------ hud ------------------------------------------------ */
  pushHud() {
    const p = this.player;
    if (!p) return;
    const z = this.zone;
    const def = WEAPONS[p.weaponId];
    const g = p.gun;
    const near = p.alive && p.phase === 'ground' ? this.nearVehicle(p) : null;
    const swap = p.alive && p.phase === 'ground' && !near ? this.nearSwap(p) : null;
    let prompt: string | null = null;
    if (p.vehicle) prompt = 'E · EXIT';
    else if (near) prompt = `E · DRIVE ${near.def.name.toUpperCase()}`;
    else if (swap) prompt = `E · SWAP FOR ${WEAPONS[swap.wid!].name.toUpperCase()}`;
    let hint: string | null = null;
    if (p.phase === 'plane') hint = this.isTouch ? 'TAP JUMP TO DROP' : 'PRESS SPACE TO JUMP';
    else if (p.phase === 'fall') hint = this.isTouch ? 'STICK STEERS · LOOK DOWN TO DIVE' : 'WASD STEERS · LOOK DOWN TO DIVE · SPACE = PARACHUTE';
    else if (p.phase === 'chute') hint = this.isTouch ? 'STICK STEERS · JUMP TO LAND' : 'WASD STEERS · SPACE TO LAND';
    const d = z ? Math.hypot(p.x - z.cx, p.z - z.cz) : 0;
    let spread01 = 0;
    if (def.kind === 'gun' && p.phase === 'ground') {
      let sm = 1;
      const mv = Math.hypot(p.vx, p.vz);
      if (mv > 6) sm = 1.7; else if (mv > 1) sm = 1.2;
      if (!p.onGround) sm *= 1.8;
      if (this.input.ads) sm *= 0.45;
      spread01 = clamp((def.spread * sm) / 0.08, 0, 1);
      spread01 = Math.min(1, spread01 + p.recoil * 0.3);
    }
    const heading = ((-this.camYaw * 180 / Math.PI) % 360 + 360) % 360;
    const streakLeft = this.streak > 0 ? Math.max(0, 7 - (this.time - this.lastKillT)) : 0;
    const ts = this.mode.teamSize ?? 1;
    const teamMode = ts > 1;
    const teamAlive = teamMode ? this.actors.filter((a) => a.team === p.team && a.alive).length : 0;
    const foeAlive = teamMode ? this.actors.filter((a) => a.team !== p.team && a.alive).length : 0;
    const arena = !!this.mode.respawn;
    this.ui.onHud({
      alive: this.aliveCount(), total: this.mode.players, kills: p.kills, score: Math.round(this.liveScore()),
      hp: Math.max(0, Math.ceil(p.hp)), armor: Math.ceil(p.armor), phase: p.phase,
      weapon: def.name, wid: def.id, mag: g ? g.mag : 0, reserve: g ? p.ammo[WEAPONS[g.id].ammo!] : 0, isGun: def.kind === 'gun',
      slots: [{ id: p.melee, active: p.slot === 0 }, { id: p.guns[0]?.id ?? null, active: p.slot === 1 }, { id: p.guns[1]?.id ?? null, active: p.slot === 2 }],
      gren: p.gren, bomb: p.bomb, medkits: p.medkits,
      heal: p.healT > 0 ? 1 - p.healT / 1.6 : 0,
      reload: p.reload > 0 && g ? 1 - p.reload / WEAPONS[g.id].reload : 0,
      zoneLabel: arena ? '' : (z ? (z.stage === 'wait' ? 'ZONE CLOSES IN' : z.stage === 'shrink' ? 'ZONE SHRINKING' : 'FINAL ZONE') : ''),
      zoneTime: arena ? 0 : (z ? Math.max(0, z.dur - z.t) : 0),
      zoneKind: arena ? 'final' : (z ? z.stage : 'wait'),
      inZone: arena ? true : (z ? d <= z.r : true),
      prompt, speed: p.vehicle ? Math.round(Math.abs(p.vehicle.speed) * 3.6) : 0,
      vehicle: p.vehicle ? p.vehicle.def.name : null,
      vehHp: p.vehicle ? Math.max(0, p.vehicle.hp / p.vehicle.def.hp) : 0,
      alt: Math.max(0, Math.round(p.y)),
      scoped: !!(this.input.ads && p.weaponId === 'sniper' && p.phase === 'ground' && p.alive),
      hint,
      touchAct: !!prompt,
      spread: spread01,
      heading,
      streak: streakLeft > 0 ? this.streak : 0,
      streakLeft,
      teamMode,
      teamAlive,
      foeAlive,
      myScore: this.myTeamScore(),
      foeScore: this.foeTeamScore(),
      scoreLimit: this.mode.scoreLimit ?? 0,
      respawnLeft: !p.alive && this.mode.respawn ? Math.max(0, Math.ceil(p.respawnT)) : 0,
      spectating: !p.alive && teamMode && !this.mode.respawn && teamAlive > 0,
      overtimeHint: this.overtime,
      deathRecap: this.deathRecap,
    });
  }

  toggleMap() {
    this.mapOpen = !this.mapOpen;
    if (this.fullmap) this.fullmap.style.display = this.mapOpen ? 'block' : 'none';
    if (this.mapOpen) this.drawFullMap();
  }

  setFullmap(c: HTMLCanvasElement) {
    this.fullmap = c;
  }

  updateSettings(s: Partial<Settings>) {
    this.settings = { ...this.settings, ...s };
    saveSettings(this.settings);
    setVolume(this.settings.vol);
  }

  drawFullMap() {
    const c = this.fullmap;
    if (!c || !this.player || !this.zone) return;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    const W = c.width, H = c.height;
    const p = this.player;
    const half = this.mode.half + 20;
    const scale = Math.min(W, H) / (half * 2);
    ctx.clearRect(0, 0, W, H);
    ctx.save();
    ctx.translate(W / 2, H / 2);
    ctx.scale(scale, scale);
    const pal = BIOME_MAP_PALETTE[this.mapDef.biome];
    // ground
    ctx.fillStyle = pal.land;
    ctx.fillRect(-half, -half, half * 2, half * 2);
    // towns
    ctx.fillStyle = pal.town;
    for (const t of this.world.towns) {
      ctx.beginPath();
      ctx.arc(t.x, t.z, t.r, 0, Math.PI * 2);
      ctx.fill();
    }
    // buildings
    ctx.fillStyle = pal.bld;
    for (const b of this.world.buildings) {
      ctx.fillRect(b.x0, b.z0, b.x1 - b.x0, b.z1 - b.z0);
    }
    // plane flight path
    const pl = this.plane;
    if (pl && pl.p < 1.05) {
      ctx.save();
      ctx.setLineDash([8 / scale, 6 / scale]);
      ctx.strokeStyle = 'rgba(251,191,36,0.65)';
      ctx.lineWidth = 2 / scale;
      ctx.beginPath();
      ctx.moveTo(pl.sx, pl.sz);
      ctx.lineTo(pl.sx + pl.dx * pl.len, pl.sz + pl.dz * pl.len);
      ctx.stroke();
      ctx.restore();
    }
    // zone
    const z = this.zone;
    if (!this.mode.respawn) {
      const mapBound = half;
      ctx.fillStyle = 'rgba(56,189,248,0.25)';
      ctx.beginPath();
      ctx.rect(-mapBound, -mapBound, mapBound * 2, mapBound * 2);
      ctx.arc(z.cx, z.cz, Math.max(0.1, z.r), 0, Math.PI * 2, true);
      ctx.fill('evenodd');
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2 / scale;
      ctx.beginPath();
      ctx.arc(z.cx, z.cz, Math.max(0.1, z.r), 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.5 / scale;
      ctx.beginPath();
      ctx.arc(z.tx, z.tz, Math.max(0.1, z.tr), 0, Math.PI * 2);
      ctx.stroke();
      // guide line when outside target safe zone
      const dzx = z.tx - p.x, dzz = z.tz - p.z;
      const distT = Math.hypot(dzx, dzz);
      if (distT > z.tr) {
        ctx.save();
        ctx.setLineDash([5 / scale, 5 / scale]);
        ctx.strokeStyle = 'rgba(255,255,255,0.75)';
        ctx.lineWidth = 1.5 / scale;
        ctx.beginPath();
        ctx.moveTo(p.x, p.z);
        ctx.lineTo(z.tx - (dzx / distT) * z.tr, z.tz - (dzz / distT) * z.tr);
        ctx.stroke();
        ctx.restore();
      }
    }
    // vehicles
    ctx.fillStyle = '#facc15';
    for (const v of this.vehicles) {
      if (v.wreck) continue;
      ctx.fillRect(v.x - 4, v.z - 4, 8, 8);
    }
    // airdrops
    for (const a of this.airdrops) {
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.arc(a.x, a.z, 8, 0, 6.3);
      ctx.fill();
    }
    // actors
    const ts = this.mode.teamSize ?? 1;
    for (const a of this.actors) {
      if (a === p || !a.alive || a.phase === 'plane') continue;
      const ally = ts > 1 && a.team === p.team;
      ctx.fillStyle = ally ? '#4ade80' : '#ef4444';
      ctx.beginPath();
      ctx.arc(a.x, a.z, 4, 0, 6.3);
      ctx.fill();
    }
    // player
    ctx.fillStyle = '#fbbf24';
    ctx.strokeStyle = '#000';
    ctx.lineWidth = 2 / scale;
    ctx.beginPath();
    ctx.arc(p.x, p.z, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // player heading line
    const hx = -Math.sin(this.camYaw), hz = -Math.cos(this.camYaw);
    ctx.beginPath();
    ctx.moveTo(p.x, p.z);
    ctx.lineTo(p.x + hx * 25, p.z + hz * 25);
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 2.5 / scale;
    ctx.stroke();
    ctx.restore();
    // labels
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 14px Rajdhani, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`N ↑  ${Math.round((-this.camYaw * 180 / Math.PI) % 360 + 360) % 360}°`, 16, 24);
    ctx.textAlign = 'right';
    ctx.fillText(`${this.world.towns.length} towns · ${this.world.buildings.length} buildings`, W - 16, 24);
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.fillText('M to close', W / 2, H - 14);
  }

  drawMinimap() {
    const c = this.minimap;
    const ctx = c.getContext('2d');
    if (!ctx || !this.player || !this.zone) return;
    const W = c.width, H = c.height;
    const p = this.player;
    const win = 130;
    const s = W / (win * 2);
    ctx.clearRect(0, 0, W, H);
    ctx.save();
    ctx.beginPath();
    ctx.arc(W / 2, H / 2, W / 2 - 1, 0, Math.PI * 2);
    ctx.clip();
    const pal = BIOME_MAP_PALETTE[this.mapDef.biome];
    ctx.fillStyle = pal.out;
    ctx.fillRect(0, 0, W, H);
    ctx.translate(W / 2, H / 2);
    ctx.rotate(this.camYaw);
    ctx.scale(s, s);
    ctx.translate(-p.x, -p.z);
    // map bounds
    const hf = this.mode.half + 15;
    ctx.fillStyle = pal.out;
    ctx.fillRect(p.x - 400, p.z - 400, 800, 800);
    ctx.fillStyle = pal.land;
    ctx.fillRect(-hf, -hf, hf * 2, hf * 2);
    // buildings
    ctx.fillStyle = pal.bld;
    for (const b of this.world.buildings) {
      if (Math.abs(b.x0 - p.x) > win * 1.5 || Math.abs(b.z0 - p.z) > win * 1.5) continue;
      ctx.fillRect(b.x0, b.z0, b.x1 - b.x0, b.z1 - b.z0);
    }
    // zone (not drawn in arena modes)
    const z = this.zone;
    if (!this.mode.respawn) {
      const mapBound = this.mode.half * 1.5;
      ctx.fillStyle = 'rgba(56,189,248,0.35)';
      ctx.beginPath();
      ctx.rect(p.x - mapBound, p.z - mapBound, mapBound * 2, mapBound * 2);
      ctx.arc(z.cx, z.cz, Math.max(0.1, z.r), 0, Math.PI * 2, true);
      ctx.fill('evenodd');
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2 / s;
      ctx.beginPath();
      ctx.arc(z.cx, z.cz, Math.max(0.1, z.r), 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.5 / s;
      ctx.beginPath();
      ctx.arc(z.tx, z.tz, Math.max(0.1, z.tr), 0, Math.PI * 2);
      ctx.stroke();
      const dzx = z.tx - p.x, dzz = z.tz - p.z;
      const distT = Math.hypot(dzx, dzz);
      if (distT > z.tr) {
        ctx.save();
        ctx.setLineDash([4 / s, 4 / s]);
        ctx.strokeStyle = 'rgba(255,255,255,0.8)';
        ctx.lineWidth = 1.5 / s;
        ctx.beginPath();
        ctx.moveTo(p.x, p.z);
        ctx.lineTo(z.tx - (dzx / distT) * z.tr, z.tz - (dzz / distT) * z.tr);
        ctx.stroke();
        ctx.restore();
      }
    }
    // view cone
    ctx.fillStyle = 'rgba(255,255,255,0.07)';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, win * 0.55, -Math.PI / 2 - 0.6, -Math.PI / 2 + 0.6);
    ctx.closePath();
    ctx.fill();
    // vehicles
    for (const v of this.vehicles) {
      if (v.wreck) continue;
      ctx.fillStyle = '#facc15';
      ctx.fillRect(v.x - 3, v.z - 3, 6, 6);
    }
    for (const a of this.airdrops) {
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.arc(a.x, a.z, 6, 0, 6.3);
      ctx.fill();
    }
    // nearby actors — teammates green, enemies red
    const ts = this.mode.teamSize ?? 1;
    for (const a of this.actors) {
      if (a === p || !a.alive || a.phase === 'plane') continue;
      const ally = ts > 1 && a.team === p.team;
      const d = Math.hypot(a.x - p.x, a.z - p.z);
      if (ally) {
        if (d < 130) {
          ctx.fillStyle = '#4ade80';
          ctx.beginPath();
          ctx.arc(a.x, a.z, 3, 0, 6.3);
          ctx.fill();
        }
      } else if (d < 45 || a.phase === 'chute' || a.phase === 'fall') {
        ctx.fillStyle = '#ef4444';
        ctx.beginPath();
        ctx.arc(a.x, a.z, 3.2, 0, 6.3);
        ctx.fill();
      } else if (d < 110) {
        ctx.fillStyle = 'rgba(239,68,68,0.55)';
        ctx.beginPath();
        ctx.arc(a.x, a.z, 1.8, 0, 6.3);
        ctx.fill();
      }
    }
    const pl = this.plane;
    if (pl && pl.p < 1.1) {
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.arc(pl.x, pl.z, 7, 0, 6.3);
      ctx.fill();
    }
    ctx.restore();
    // player arrow
    ctx.save();
    ctx.translate(W / 2, H / 2);
    ctx.fillStyle = '#fbbf24';
    ctx.strokeStyle = '#000';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, -8);
    ctx.lineTo(6, 6);
    ctx.lineTo(0, 3);
    ctx.lineTo(-6, 6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    // far-enemy rim pips + compass letters
    const heading = ((-this.camYaw * 180 / Math.PI) % 360 + 360) % 360;
    const rimR = W / 2 - 6;
    for (const a of this.actors) {
      if (a === p || !a.alive || a.phase === 'plane') continue;
      const dx = a.x - p.x, dz = a.z - p.z;
      const d = Math.hypot(dx, dz);
      if (d < 110 || d > 260) continue;
      const ally = ts > 1 && a.team === p.team;
      const be = Math.atan2(dx, -dz) * 180 / Math.PI;
      const scr = ((-90 + (be - heading)) * Math.PI) / 180;
      ctx.save();
      ctx.translate(W / 2 + Math.cos(scr) * rimR, H / 2 + Math.sin(scr) * rimR);
      ctx.rotate(scr + Math.PI / 2);
      ctx.fillStyle = ally ? 'rgba(74,222,128,0.9)' : 'rgba(239,68,68,0.85)';
      ctx.beginPath();
      ctx.moveTo(0, -4);
      ctx.lineTo(3.5, 3);
      ctx.lineTo(-3.5, 3);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    const CARD: [number, string][] = [[0, 'N'], [45, 'NE'], [90, 'E'], [135, 'SE'], [180, 'S'], [225, 'SW'], [270, 'W'], [315, 'NW']];
    ctx.font = 'bold 11px Rajdhani, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const [b, label] of CARD) {
      const delta = ((b - heading + 540) % 360) - 180;
      if (Math.abs(delta) > 68) continue;
      const ang = ((-90 + delta) * Math.PI) / 180;
      const x = W / 2 + Math.cos(ang) * (W / 2 - 11);
      const y = H / 2 + Math.sin(ang) * (W / 2 - 11);
      ctx.fillStyle = label.length === 1 ? '#fbbf24' : 'rgba(255,255,255,0.8)';
      ctx.strokeStyle = 'rgba(0,0,0,0.85)';
      ctx.lineWidth = 3;
      ctx.strokeText(label, x, y);
      ctx.fillText(label, x, y);
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(W / 2, H / 2, W / 2 - 1, 0, Math.PI * 2);
    ctx.stroke();
  }

  /* ------------------------------------------------ loop ------------------------------------------------ */
  loop = (now: number) => {
    this.raf = requestAnimationFrame(this.loop);
    let real = Math.min(0.05, (now - this.lastT) / 1000);
    this.lastT = now;
    if (real <= 0) return;
    // adaptive resolution
    this.perfAcc += real;
    this.perfN++;
    if (this.perfAcc > 1.5) {
      const avg = this.perfAcc / this.perfN;
      if (avg > 0.021 && this.pr > 0.7) { this.pr = Math.max(0.7, this.pr - 0.2); this.renderer.setPixelRatio(this.pr); this.resize(); }
      else if (avg < 0.0135 && this.pr < this.maxPr) { this.pr = Math.min(this.maxPr, this.pr + 0.15); this.renderer.setPixelRatio(this.pr); this.resize(); }
      this.perfAcc = 0;
      this.perfN = 0;
    }
    if (this.state === 'menu') {
      const t = now * 0.00006;
      const R = this.mode.half * 0.55;
      this.camera.position.set(Math.cos(t) * R, 55 + Math.sin(t * 2) * 8, Math.sin(t) * R);
      this.camera.lookAt(0, 8, 0);
      this.camera.fov = 62;
      this.camera.updateProjectionMatrix();
      this.sky.position.copy(this.camera.position);
    } else if (this.state === 'playing' || this.state === 'over') {
      let dt = real;
      if (this.slow > 0) { dt *= 0.3; this.slow -= real; }
      this.update(dt);
      this.animateActors(dt);
      this.updateCamera(dt, real);
      this.updateRain(dt);
      this.hudT -= real;
      if (this.hudT <= 0) { this.hudT = 0.09; this.pushHud(); }
      this.mapT++;
      if (this.mapT % 3 === 0) this.drawMinimap();
      if (this.mapOpen && this.mapT % 3 === 0) this.drawFullMap();
    } else if (this.state === 'paused') {
      real = 0;
    }
    this.renderer.render(this.scene, this.camera);
  };
}
