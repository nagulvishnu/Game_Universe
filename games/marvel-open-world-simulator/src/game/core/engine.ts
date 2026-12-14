// Engine: renderer, game loop, camera rig, aiming, hero switching, interaction, HUD feed, save/load
import * as THREE from 'three';
import { Input } from './input';
import { AudioSys } from './audio';
import { FX } from './fx';
import { Projectiles } from './projectiles';
import { Combat } from './combat';
import { Overlay } from './overlay';
import { Player } from './player';
import { City } from '../world/city';
import { Environment } from '../world/environment';
import { EnemyManager, type Enemy, type DealDmg, type EnemyType } from '../ai/enemies';
import { MissionSystem } from '../missions/missions';
import { Hero, type HurtInfo } from '../heroes/base';
import { IronMan, Thor } from '../heroes/flyers';
import { Cap, Hulk } from '../heroes/ground';
import { Hawkeye, Widow } from '../heroes/archers';
import { SpiderMan } from '../heroes/spider';
import { HERO_IDS, HEROES, SLOTS, levelDmg, maxEnergyOf, maxHpOf, modOf, xpForLevel, type HeroId, type Slot } from '../heroData';
import { BOSS_DEFS } from '../ai/bosses';
import { DISTRICTS, PRESETS, districtAt, type DistrictId, type Preset } from '../config';
import { useGame, useUI, type Hud } from '../store';
import { writeSlot, type SaveData } from '../save';

export interface RT { hp: number; maxHp: number; energy: number; maxEnergy: number; ult: number; cd: Record<Slot, number>; cdMax: Record<Slot, number>; dead: boolean; reviveT: number }
const V = THREE.Vector3;
const _a = new V(), _b = new V(), _c = new V();
const lerpAng = (a: number, b: number, t: number) => { let d = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI; if (d < -Math.PI) d += Math.PI * 2; return a + d * Math.min(1, t); };

export class CameraRig {
  yaw = 0; pitch = 0.28; aimZoom = 0; dist = 6; fov = 70; pos = new V(); snap = true; menuT = 0;
  constructor(public e: Engine) {}
  lookDir(out = new V()) { return this.e.camera.getWorldDirection(out); }
}

export class Engine {
  renderer!: THREE.WebGLRenderer; scene = new THREE.Scene(); camera = new THREE.PerspectiveCamera(70, 1, 0.1, 2400);
  input = new Input(); audio = new AudioSys(); fx!: FX; city!: City; env!: Environment; projectiles!: Projectiles; combat!: Combat; enemies!: EnemyManager; missions!: MissionSystem; overlay!: Overlay;
  player = new Player(); heroes: Partial<Record<HeroId, Hero>> = {}; hero!: Hero; heroId: HeroId = 'ironman';
  rt = {} as Record<HeroId, RT>;
  cam = new CameraRig(this);
  aim = { point: new V(), enemy: null as Enemy | null, dist: 100 };
  lockTarget: Enemy | null = null; locks: Enemy[] = [];
  container!: HTMLElement; preset: Preset = PRESETS.medium; quality: 'low' | 'medium' | 'high' = 'medium';
  time = 0; disposed = false; mode: 'menu' | 'game' = 'menu'; active = false; ready = false;
  timeScale = 1; slowTarget = 1; heroExempt = false; cineT = 0; cineMax = 1; cineSlow = 0.4; cineMode: 'hero' | 'boss' = 'hero'; cineBoss: Enemy | null = null; inputLocked = false;
  scanT = 0; randomMarkers: { pos: THREE.Vector3; t: number }[] = [];
  downT = 0; hudT = 0; saveT = 60; fpsAvg = 60; fpsT = 0; lowT = 0; dynScale = 1; frames = 0; last = 0; raf = 0; discoverT = 0; lastDistrict: DistrictId | '' = ''; musicT = 0;
  introDone = false; destroyed = 0; clockText = ''; promptText = '';
  villainT = 55; villainBoss: Enemy | null = null; civToastT = 0; rampageT = 0;
  get ui() { return useUI.getState(); }

  // ---------------------------------------------------------------- setup
  mount(container: HTMLElement) {
    this.container = container;
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace; this.renderer.toneMapping = THREE.ACESFilmicToneMapping; this.renderer.toneMappingExposure = 1.0;
    this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.type = THREE.PCFShadowMap;
    const cv = this.renderer.domElement; cv.className = 'game-canvas'; container.appendChild(cv);
    this.input.attach(cv); this.input.onUnlock = () => { if (this.active && useUI.getState().screen === 'playing') useUI.getState().go('pause'); };
    this.fx = new FX(this.scene, PRESETS.high.particles, PRESETS.high.debris);
    this.overlay = new Overlay(container, this); this.fx.overlay = this.overlay.root;
    window.addEventListener('resize', this.resize); this.resize();
  }
  init(onProgress?: (f: number) => void) {
    const s = useGame.getState().settings;
    this.quality = s.quality; this.preset = PRESETS[s.quality];
    this.env = new Environment(this.scene, this.fx, this.audio, 60);
    this.city = new City(this.fx, this.audio, this.preset);
    this.city.build(onProgress); this.scene.add(this.city.group);
    this.city.onDestroy = (kind, pos) => { this.destroyed++; this.missions?.onDestroy(kind); useGame.getState().addCash(kind === 'building' || kind === 'collapse' ? 6 : 2); void pos; };
    this.city.onCivilianHurt = (pos, killed) => { if (killed) { this.fx.flashLight(pos, 0xff3040, 1.5, 0.4, 10); if (this.civToastT <= 0) { this.civToastT = 5; this.ui.toast('CIVILIAN DOWN', '#ff6b4a'); } } };
    this.projectiles = new Projectiles(this); this.combat = new Combat(this); this.enemies = new EnemyManager(this); this.missions = new MissionSystem(this);
    this.initRT(); this.applySettings();
    useGame.subscribe((st, prev) => { if (st.settings !== prev.settings) this.applySettings(); });
    this.city.syncCollected(useGame.getState().collected);
    this.heroId = useGame.getState().selected; this.hero = this.getHero(this.heroId); this.hero.activate();
    this.env.time = 15.5; this.env.dayCycle = false;
    this.ready = true; this.last = performance.now(); this.raf = requestAnimationFrame(this.loop);
  }
  resize = () => {
    if (!this.container) return; const w = this.container.clientWidth || window.innerWidth, h = this.container.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h, false); this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); this.overlay.resize(w, h); this.fx.setScale(h);
  };
  applySettings() {
    const s = useGame.getState().settings;
    this.input.binds = s.keys; this.audio.setVolumes(s.master, s.sfx, s.music);
    this.env.enabledWeather = s.weather; this.env.dayCycle = s.dayCycle && this.mode === 'game';
    this.setQuality(s.quality);
  }
  setQuality(q: 'low' | 'medium' | 'high') {
    this.quality = q; const p = PRESETS[q]; this.preset = p; this.city.preset = p;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, p.pixel) * this.dynScale);
    const sun = this.env.sun; const sz = p.shadow;
    sun.castShadow = sz > 0; this.renderer.shadowMap.enabled = sz > 0;
    if (sz > 0 && sun.shadow.mapSize.x !== sz) { sun.shadow.mapSize.set(sz, sz); sun.shadow.map?.dispose(); (sun.shadow as any).map = null; }
    this.env.shadowSize = q === 'low' ? 45 : q === 'medium' ? 60 : 85; this.env.farBase = p.far;
    (this.camera as any).far = p.far + 800; this.camera.updateProjectionMatrix();
    this.fx.limit(p.particles, p.debris); this.resize();
  }
  getHero(id: HeroId): Hero {
    let h = this.heroes[id];
    if (!h) { h = id === 'ironman' ? new IronMan(this) : id === 'cap' ? new Cap(this) : id === 'hulk' ? new Hulk(this) : id === 'thor' ? new Thor(this) : id === 'hawkeye' ? new Hawkeye(this) : id === 'spiderman' ? new SpiderMan(this) : new Widow(this); this.heroes[id] = h; }
    return h;
  }
  initRT() {
    const g = useGame.getState();
    for (const id of HERO_IDS) {
      const hs = g.heroes[id]; const cd = {} as Record<Slot, number>, cdMax = {} as Record<Slot, number>; for (const s of SLOTS) { cd[s] = 0; cdMax[s] = 1; }
      this.rt[id] = { hp: maxHpOf(id, hs), maxHp: maxHpOf(id, hs), energy: maxEnergyOf(id, hs), maxEnergy: maxEnergyOf(id, hs), ult: 0, cd, cdMax, dead: false, reviveT: 0 };
    }
  }
  syncStats(id: HeroId) {
    const hs = useGame.getState().heroes[id]; const r = this.rt[id]; const fh = r.hp / r.maxHp, fe = r.energy / r.maxEnergy;
    r.maxHp = maxHpOf(id, hs); r.maxEnergy = maxEnergyOf(id, hs); r.hp = Math.max(r.hp, Math.min(r.maxHp, fh * r.maxHp + 40)); r.energy = fe * r.maxEnergy;
  }

  // ---------------------------------------------------------------- state control
  /** Called by UI when the screen changes */
  setActive(on: boolean) {
    if (on === this.active) return; this.active = on; this.input.enabled = on;
    if (!on) { this.input.clearAll(); this.input.exitLock(); } else { this.input.clearAll(); }
    if (on) this.audio.init();
  }
  startGame(kind: 'new' | 'continue' | 'resume', data?: SaveData) {
    this.audio.init();
    if (kind === 'new') { useGame.getState().reset(); this.resetWorld(); }
    else if (kind === 'continue' && data) { useGame.getState().load(data); this.resetWorld(); this.env.time = data.timeOfDay; }
    this.mode = 'game'; this.env.dayCycle = useGame.getState().settings.dayCycle;
    if (kind !== 'resume' && this.env.time > 17 && this.env.time < 19) this.env.time = 9.5;
    this.applySettings();
    this.cam.snap = true; this.audio.setMode('explore');
    if (kind !== 'resume' && !this.introDone) { this.introDone = true; this.ui.showIntro('MARVEL HEROES', 'Seven heroes. One city. Press TAB to switch.', 3800); }
  }
  returnToMenu() { this.mode = 'menu'; this.env.dayCycle = false; this.env.time = 15.5; this.audio.setMode('off'); }
  resetWorld() {
    this.missions.abort(true); this.enemies.clearAll(); this.projectiles.clearTeam('player'); this.projectiles.clearTeam('enemy'); this.combat.targets.length = 0;
    for (const h of Object.values(this.heroes)) h?.reset();
    this.initRT(); this.city.syncCollected(useGame.getState().collected);
    this.heroId = useGame.getState().selected; this.hero?.deactivate(); this.hero = this.getHero(this.heroId); this.hero.activate();
    const P = this.player; P.pos.set(9, 0.05, 9); P.vel.set(0, 0, 0); P.yaw = 0; this.cam.yaw = Math.PI; this.cam.snap = true; this.lockTarget = null; this.locks = []; this.downT = 0; this.scanT = 0;
    this.fx.hitStopT = 0; this.slowTarget = 1; this.heroExempt = false; this.timeScale = 1; this.cineT = 0; this.destroyed = 0;
    this.villainBoss = null; this.villainT = 55 + Math.random() * 40; this.rampageT = 0;
  }
  switchHero(id: HeroId, force = false) {
    if (id === this.heroId && !force) return;
    if (this.rt[id].dead && !force) { this.ui.toast(`${HEROES[id].name} is down — recovering`, '#ff6b4a'); return; }
    const P = this.player;
    this.hero.deactivate();
    this.heroId = id; this.hero = this.getHero(id); useGame.getState().select(id);
    if (this.rt[id].dead) { this.rt[id].dead = false; this.rt[id].hp = this.rt[id].maxHp * 0.4; }
    this.hero.activate(); this.lockTarget = null; this.locks = [];
    const c = P.center().clone(); const col = new THREE.Color(HEROES[id].color).getHex();
    this.fx.burst(c, { n: 30, color: col, speed: 9, size: 0.8, life: 0.7 }); this.fx.shockwave(c, 7, col, 0.5, { sphere: true, alpha: 0.5 }); this.fx.groundRing(P.pos, 6, col, 0.5); this.fx.flashLight(c, col, 4, 0.4, 40);
    this.audio.play('switch', null, 1); this.ui.flashSwitch(id);
    this.cam.snap = false; this.slowTarget = 1; this.heroExempt = false;
  }
  teleport(x: number, z: number, y?: number) {
    const P = this.player; this.hero.stopFlying?.(); P.pos.set(x, y ?? 0.05, z);
    if (y === undefined) { const g = this.city.groundAt(x, z, 2); P.pos.y = isFinite(g) ? g + 0.05 : 0.05; }
    P.vel.set(0, 0, 0); this.cam.snap = true; this.fx.flashScreen(0.5, '#ffffff');
  }
  /** Fast travel to a surface point; lands on the street */
  fastTravel(x: number, z: number) { this.teleport(x, z); this.ui.toast('Fast travel', '#7ac8ff'); }
  saveGame(slot: number) {
    const d = useGame.getState().serialize(); d.timeOfDay = this.env.time;
    const ok = writeSlot(slot, d); if (slot !== 0) this.ui.toast(ok ? `Game saved to slot ${slot}` : 'Save failed — storage unavailable', ok ? '#7ee06a' : '#ff6b4a');
    return ok;
  }
  screenBusy() { return this.cineT > 0 || !!this.missions.active && this.enemies.list.some((x) => x.boss && !x.dead); }

  // ---------------------------------------------------------------- stats & combat hooks
  stat(key: 'dmg' | 'crit'): number {
    const hs = useGame.getState().heroes[this.heroId];
    if (key === 'dmg') return levelDmg(hs) * (1 + modOf(this.heroId, hs, 'damage'));
    return 0.08 + (this.heroId === 'hawkeye' ? 0 : 0);
  }
  enemyDmgScale() { const g = useGame.getState().heroes; let s = 0; for (const id of HERO_IDS) s += g[id].level; return 1 + (s / 6 - 1) * 0.02; }
  detectMod() {
    const P = this.player; let m = 1;
    if (P.crouching) m *= 0.6; if (P.stealth > 0) m *= 1 - 0.8 * P.stealth; if (P.inCover) m *= 0.7; if (this.heroId === 'hulk') m *= 1.4; if (P.flying) m *= 1.2; if (P.sprinting) m *= 1.15;
    if (this.env.night > 0.6) m *= 0.85; m *= 1 - Math.min(0.6, this.hero.mod('detect'));
    return Math.max(0.1, m);
  }
  makeNoise(p: THREE.Vector3, r: number) { this.enemies.noise(p, r); }
  drainEnergy(n: number) { this.rt[this.heroId].energy = Math.max(0, this.rt[this.heroId].energy - n); }
  onDealDamage(dmg: number, _en: Enemy, _crit: boolean) {
    const r = this.rt[this.heroId]; const ultMod = modOf(this.heroId, useGame.getState().heroes[this.heroId], 'ult');
    if (this.hero.id === this.heroId) r.ult = Math.min(100, r.ult + dmg * 0.045 * (1 + ultMod));
  }
  onEnemyKilled(en: Enemy, o: DealDmg) {
    const g = useGame.getState(); const xp = Math.round(en.def.xp * (o.src === 'takedown' ? 1.2 : 1));
    const lv = g.addXp(this.heroId, xp); g.addCash(en.def.cash);
    this.fx.text(_a.copy(en.pos).setY(en.pos.y + en.height + 1), `+${xp} XP`, '#7ee06a', false);
    const r = this.rt[this.heroId]; r.ult = Math.min(100, r.ult + (en.boss ? 40 : 7)); r.energy = Math.min(r.maxEnergy, r.energy + 4);
    if (lv) { this.syncStats(this.heroId); r.hp = r.maxHp; r.energy = r.maxEnergy; this.ui.showBanner('LEVEL UP!', `${HEROES[this.heroId].name} — level ${g.heroes[this.heroId].level}  (+1 skill point)`, '#ffd23a'); this.audio.play('mission', null, 0.7); this.fx.groundRing(this.player.pos, 8, 0xffd23a, 0.8); }
    this.missions.onKill(en, o);
    if (en.boss) { this.ui.toast(`${en.def.name} DEFEATED`, '#ffd23a'); this.audio.play('mission', null, 1); }
    this.fx.hitStop(en.boss ? 0.12 : 0.03);
  }
  hurtPlayer(amount: number, from: THREE.Vector3, o: HurtInfo = {}): number {
    const r = this.rt[this.heroId]; const P = this.player;
    if (r.dead || P.invuln > 0 || this.cineT > 0) return 0;
    let a = this.hero.onHurt(amount, o);
    if (a <= 0.01) return 0;
    r.hp -= a; r.ult = Math.min(100, r.ult + a * 0.08);
    this.hero.hurtT = a > 7 ? 0.3 : 0.1; this.ui.damageFlash(); this.fx.shake(Math.min(0.5, a * 0.015)); this.audio.play('hurt', null, 0.7);
    if (o.knock) { const d = _b.copy(P.pos).sub(from).setY(0); if (d.lengthSq() < 0.01) d.set(Math.sin(P.yaw), 0, Math.cos(P.yaw)).negate(); d.normalize(); const k = o.knock * (P.bodyScale > 1.5 ? 0.35 : 1); P.vel.x += d.x * k; P.vel.z += d.z * k; if (k > 8) { P.vel.y = Math.max(P.vel.y, 3); P.onGround = false; } }
    this.fx.text(_a.copy(P.pos).setY(P.pos.y + P.height * P.bodyScale + 0.5), `-${Math.round(a)}`, '#ff6b4a');
    if (r.hp <= 0) this.heroDown();
    return a;
  }
  heroDown() {
    const r = this.rt[this.heroId]; r.hp = 0; r.dead = true; r.reviveT = 30; this.downT = 2.2;
    this.hero.reset(); this.ui.toast(`${HEROES[this.heroId].name} is down!`, '#ff4a4a'); this.audio.play('hurt', null, 1); this.fx.hitStop(0.1);
  }
  private afterDown() {
    const next = HERO_IDS.find((h) => !this.rt[h].dead && h !== this.heroId);
    if (next) { this.switchHero(next, true); this.ui.toast(`${HEROES[next].name} takes over`, '#7ac8ff'); return; }
    for (const id of HERO_IDS) { this.rt[id].dead = false; this.rt[id].hp = this.rt[id].maxHp * 0.5; this.rt[id].energy = this.rt[id].maxEnergy; }
    const g = useGame.getState(); g.addCash(-Math.floor(g.currency * 0.1));
    this.enemies.clearAll(); this.missions.abort(true); this.hero.reset(); this.teleport(9, 9);
    this.ui.showBanner('ALL HEROES DOWN', 'Recovered at the safehouse (−10% cash)', '#ff4a4a');
  }

  // ---------------------------------------------------------------- queries
  aimDir(origin: THREE.Vector3): THREE.Vector3 {
    const t = this.lockTarget && !this.lockTarget.dead ? this.lockTarget.center() : this.aim.point;
    return new V().copy(t).sub(origin).normalize();
  }
  enemiesInView(range: number, minDot: number): Enemy[] {
    const f = this.camera.getWorldDirection(new V()); const cp = this.camera.position; const out: { e: Enemy; d: number }[] = [];
    for (const en of this.enemies.list) {
      if (en.dead) continue; const to = _a.copy(en.center()).sub(cp); const dist = to.length(); if (dist > range || dist < 2) continue;
      const dot = to.divideScalar(dist).dot(f); if (dot < minDot) continue;
      out.push({ e: en, d: 1 - dot + dist * 0.0005 });
    }
    return out.sort((a, b) => a.d - b.d).map((x) => x.e);
  }
  hitscan(origin: THREE.Vector3, dir: THREE.Vector3, range: number) {
    let best = range; let enemy: Enemy | null = null; let target: any = null;
    for (const en of this.enemies.list) {
      if (en.dead || en.state === 'grabbed') continue; const c = en.center(); const t = _a.copy(c).sub(origin).dot(dir); if (t < 0 || t > best) continue;
      const d = _b.copy(origin).addScaledVector(dir, t).distanceTo(c); if (d < en.radius + 0.1) { best = t; enemy = en; }
    }
    for (const tg of this.combat.targets) { if (!tg.alive) continue; const t = _a.copy(tg.pos).sub(origin).dot(dir); if (t < 0 || t > best) continue; if (_b.copy(origin).addScaledVector(dir, t).distanceTo(tg.pos) < tg.radius) { best = t; target = tg; enemy = null; } }
    const w = this.city.raycast(origin, dir, best, 1);
    if (w && w.dist < best) return { point: w.point, normal: w.normal, kind: w.kind, enemy: null as Enemy | null, target: null as any, dist: w.dist };
    const point = origin.clone().addScaledVector(dir, best);
    return { point, normal: dir.clone().negate(), kind: enemy ? 'enemy' : target ? 'target' : best >= range ? 'none' : 'ground', enemy, target, dist: best };
  }
  cinematic(dur: number, slow = 0.4) { this.cineT = Math.max(this.cineT, dur); this.cineMax = Math.max(this.cineMax, dur); this.cineSlow = slow; this.cineMode = 'hero'; }
  startBossIntro(en: Enemy) {
    en.bs.init = true; en.bs.intro = true; en.bs.phase = 0; en.bs.st = 'idle'; en.bs.t = 0; en.bs.cd = 2.5; en.bs.stun = 0; en.bs.strikes = [];
    this.cineT = 3.6; this.cineMax = 3.6; this.cineSlow = 0.7; this.cineMode = 'boss'; this.cineBoss = en;
    this.ui.showIntro(en.def.name, en.boss!.title + ' — ' + en.boss!.intro, 3600); this.audio.play('boss', null, 1); this.fx.shake(0.6);
  }

  /** Roaming supervillain invasions — a powerful boss and its squad appear in the city. */
  private updateVillains(dt: number) {
    this.civToastT = Math.max(0, this.civToastT - dt);
    if (this.mode !== 'game') return;
    if (this.villainBoss?.dead) {
      this.villainBoss = null; this.villainT = 110 + Math.random() * 90;
      this.ui.showBanner('VILLAIN DEFEATED', 'THE CITY IS SAFE — FOR NOW', '#4ade80');
      useGame.getState().addCash(400);
      return;
    }
    if (this.villainBoss) {
      this.rampageT -= dt;
      if (this.rampageT <= 0 && this.cineT <= 0) {
        this.rampageT = 3 + Math.random() * 3;
        const b = this.villainBoss;
        const a = Math.random() * Math.PI * 2, r = 8 + Math.random() * 34;
        const at = new V(b.pos.x + Math.cos(a) * r, 0, b.pos.z + Math.sin(a) * r);
        const ev = this.city.nextEvent();
        this.city.hurtCivilians(at, 18, 45, 'villain', ev);
        this.city.damageArea(at, 10, 85, { kind: 'explosive', force: 16, struct: 260, src: 'villain', event: ev });
        this.combat.area(at.clone().setY(1), 9, 42, { type: 'explosive', force: 13, stagger: 0.9, src: 'villain', event: ev });
        this.fx.explosion(at.clone().setY(1.5), 8, 0xff6030);
        this.fx.groundRing(at, 20, 0xff8040, 0.65);
        this.fx.shockwave(at.clone().setY(1), 13, 0xff6030, 0.45, { sphere: true, alpha: 0.5 });
        this.fx.text(at.clone().setY(7), 'RAMPAGE', '#ff6b4a', true);
        this.fx.shakeAt(at, 0.5); this.audio.play('explosion', at, 0.9);
      }
      return;
    }
    this.villainT -= dt;
    if (this.villainT > 0) return;
    const P = this.player;
    if (this.missions.active || this.cineT > 0 || P.pos.x > 800) { this.villainT = 15; return; }
    const ids = ['colossus', 'kross', 'voss', 'nova', 'overlord'];
    const id = ids[Math.floor(Math.random() * ids.length)];
    const p = this.city.randomStreet(Math.random, P.pos, 70, 110);
    const boss = this.enemies.spawn('boss', p, { boss: id });
    this.villainBoss = boss;
    const squad: EnemyType[] = ['elite', 'heavy', 'robot', 'soldier', 'merc'];
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      this.enemies.spawn(squad[i % squad.length], new V(p.x + Math.cos(a) * 6, 0, p.z + Math.sin(a) * 6), { patrol: false });
    }
    boss.alert(this, true);
    // arrival impact: smash the street, panic the crowd, then cut to the villain
    const ev = this.city.nextEvent();
    this.city.hurtCivilians(p, 26, 55, 'villain', ev);
    this.city.damageArea(p, 18, 110, { kind: 'explosive', force: 22, struct: 300, src: 'villain', event: ev });
    this.city.scare(p, 170);
    this.fx.explosion(p.clone().setY(2), 12, 0xff5020);
    this.fx.groundRing(p, 32, 0xff8040, 0.8);
    this.fx.shockwave(p.clone().setY(1.5), 20, 0xff6030, 0.6, { sphere: true, alpha: 0.6 });
    this.fx.flashScreen(0.45, '#ff2020'); this.fx.shake(1);
    this.ui.showBanner('VILLAIN ATTACK', `${BOSS_DEFS[id].name} — ${DISTRICTS[districtAt(p.x, p.z) as DistrictId].name.toUpperCase()}`, '#ef2d3a');
    this.startBossIntro(boss);
    this.rampageT = 5;
    this.villainT = 999;
  }

  // ---------------------------------------------------------------- loop
  loop = (now: number) => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.loop);
    const raw = Math.min(0.05, (now - this.last) / 1000); this.last = now;
    this.frames++; this.fpsT += raw;
    if (this.fpsT >= 1) { this.fpsAvg = this.frames / this.fpsT; this.frames = 0; this.fpsT = 0; this.adaptQuality(); }
    try {
      if (this.mode === 'game' && this.active) this.updatePlaying(raw);
      else if (this.mode === 'menu') this.updateMenu(raw);
      else this.renderIdle(raw);
    } catch (err) { console.error('Frame error', err); }
    this.renderer.render(this.scene, this.camera);
  };
  private adaptQuality() {
    const s = useGame.getState().settings; if (!s.auto || !this.active) return;
    if (this.fpsAvg < 36) this.lowT++; else this.lowT = Math.max(0, this.lowT - 1);
    if (this.lowT >= 3) {
      this.lowT = 0;
      if (this.dynScale > 0.75) { this.dynScale -= 0.1; this.setQuality(this.quality); }
      else if (this.quality === 'high') this.setQuality('medium'); else if (this.quality === 'medium') this.setQuality('low');
    }
  }
  private updateMenu(raw: number) {
    this.time += raw; const cam = this.camera; this.cam.menuT += raw * 0.05;
    const R = 160, a = this.cam.menuT; cam.position.set(Math.cos(a) * R + 20, 85 + Math.sin(a * 2) * 10, -190 + Math.sin(a) * R); cam.lookAt(0, 55, -200);
    this.env.update(raw, cam, new V(0, 0, -200), new V(0, 0, -200)); this.city.blockers.length = 0; this.city.update(raw, new V(0, 0, -200), cam.position, this.env.night);
    this.fx.focus.copy(cam.position); this.fx.update(raw, cam, this.overlay.w, this.overlay.h);
  }
  private renderIdle(raw: number) { void raw; }

  private updatePlaying(raw: number) {
    const P = this.player, inp = this.input;
    // time scale
    const hs = this.fx.hitStopT > 0; if (hs) this.fx.hitStopT -= raw;
    const tgt = Math.min(this.slowTarget, this.cineT > 0 ? this.cineSlow : 1);
    this.timeScale += (tgt - this.timeScale) * Math.min(1, raw * 8);
    const dt = raw * (hs ? 0.04 : this.timeScale); const heroDt = this.heroExempt ? raw * (hs ? 0.1 : 1) : dt;
    this.time += dt; this.cineT = Math.max(0, this.cineT - raw);
    if (this.cineT <= 0) this.cineBoss = null;
    useGame.setState({ playtime: useGame.getState().playtime + raw });
    this.global(dt);
    this.updateAim();
    this.city.blockers[0] = P.pos;
    this.fx.focus.copy(P.pos);
    // hero
    if (this.rt[this.heroId].dead) { this.downT -= raw; if (this.downT <= 0) this.afterDown(); }
    this.hero.update(heroDt);
    this.updateBackground(dt);
    // world
    this.env.underground = P.pos.x > 800 && P.pos.y < -20; this.audio.setUnderground(this.env.underground);
    this.audio.listener.copy(this.camera.position);
    this.env.update(dt, this.camera, P.pos, P.pos);
    this.city.update(dt, P.pos, this.camera.position, this.env.night);
    this.enemies.update(dt); this.projectiles.update(dt); this.combat.update(dt); this.missions.update(dt);
    this.updateVillains(dt);
    this.collect();
    this.updateCamera(raw);
    this.fx.update(dt, this.camera, this.overlay.w, this.overlay.h);
    this.overlay.update();
    // world discovery & music
    this.discoverT -= raw; if (this.discoverT <= 0) { this.discoverT = 0.5; this.discover(); }
    this.musicT -= raw; if (this.musicT <= 0) { this.musicT = 1; const boss = this.enemies.list.some((x) => x.boss && !x.dead && x.bs.intro); const combat = this.enemies.list.some((x) => !x.dead && x.state === 'combat' && x.pos.distanceTo(P.pos) < 70); this.audio.setMode(boss ? 'boss' : combat ? 'combat' : 'explore'); }
    for (let i = this.randomMarkers.length - 1; i >= 0; i--) { this.randomMarkers[i].t -= dt; if (this.randomMarkers[i].t <= 0) this.randomMarkers.splice(i, 1); }
    // autosave
    this.saveT -= raw; if (this.saveT <= 0) { this.saveT = 60; this.saveGame(0); }
    this.hudT -= raw; if (this.hudT <= 0) { this.hudT = 0.1; this.pushHud(); }
    inp.endFrame();
  }

  private global(dt: number) {
    const inp = this.input, ui = useUI.getState(); void dt;
    if (inp.hit('pause')) { ui.go('pause'); return; }
    if (inp.hit('map')) { ui.go('map'); return; }
    if (inp.hit('heroMenu')) { ui.go('heroes'); return; }
    if (inp.hit('skills')) { ui.go('skills'); return; }
    if (inp.hit('missions')) { ui.go('missions'); return; }
    for (let i = 0; i < HERO_IDS.length; i++) if (inp.rawHit('Digit' + (i + 1)) || inp.rawHit('Numpad' + (i + 1))) this.switchHero(HERO_IDS[i]);
    if (inp.hit('lock')) {
      if (this.lockTarget) { this.lockTarget = null; this.audio.play('ui', null, 0.5); }
      else { const t = this.enemiesInView(90, 0.8)[0]; if (t) { this.lockTarget = t; this.audio.play('alert', t.pos, 0.6); } else ui.toast('No target in view', '#aaa'); }
    }
    if (this.lockTarget && (this.lockTarget.dead || this.lockTarget.pos.distanceTo(this.player.pos) > 140)) this.lockTarget = null;
    if (inp.hit('interact')) this.interact();
  }

  private interactTarget(): { text: string; run: () => void } | null {
    const P = this.player;
    const hp = this.hero.interactPrompt(); if (hp) return { text: hp, run: () => this.hero.interact() };
    for (const h of this.city.hatches) if (Math.hypot(h.pos.x - P.pos.x, h.pos.z - P.pos.z) < 3.4 && Math.abs(h.pos.y - P.pos.y) < 4) return { text: h.label, run: () => { this.teleport(h.dest.x, h.dest.z, h.dest.y); this.audio.play('switch', null, 0.8); } };
    for (const it of this.missions.interactables()) if (Math.hypot(it.pos.x - P.pos.x, it.pos.z - P.pos.z) < it.radius + 0.5 * P.bodyScale && Math.abs(it.pos.y - P.pos.y) < 5) return { text: it.prompt, run: it.action };
    return null;
  }
  interact() { const t = this.interactTarget(); if (t) t.run(); }

  private updateAim() {
    const cam = this.camera; const o = cam.position; const d = cam.getWorldDirection(_c); const A = this.aim;
    let best = 170; let enemy: Enemy | null = null;
    const hit = this.city.raycast(o, d, best, 2); if (hit) best = hit.dist;
    const camDist = o.distanceTo(this.player.pos);
    for (const en of this.enemies.list) {
      if (en.dead || en.state === 'grabbed') continue; const c = en.center(); const t = _a.copy(c).sub(o).dot(d); if (t < camDist * 0.7 || t > best + 1) continue;
      const dd = _b.copy(o).addScaledVector(d, t).distanceTo(c); if (dd < en.radius * 1.15 + 0.35 + t * 0.012) { best = Math.min(best, t); enemy = en; }
    }
    for (const tg of this.combat.targets) { if (!tg.alive) continue; const t = _a.copy(tg.pos).sub(o).dot(d); if (t < camDist || t > best) continue; if (_b.copy(o).addScaledVector(d, t).distanceTo(tg.pos) < tg.radius + 0.4) best = t; }
    A.point.copy(o).addScaledVector(d, best); A.enemy = enemy; A.dist = best;
  }

  private updateBackground(dt: number) {
    for (const id of HERO_IDS) {
      const r = this.rt[id];
      if (id === this.heroId) {
        if (!r.dead && !this.enemies.list.some((x) => !x.dead && x.state === 'combat' && x.pos.distanceTo(this.player.pos) < 60)) r.hp = Math.min(r.maxHp, r.hp + r.maxHp * 0.008 * dt);
        continue;
      }
      if (r.dead) { r.reviveT -= dt; if (r.reviveT <= 0) { r.dead = false; r.hp = r.maxHp * 0.4; this.ui.toast(`${HEROES[id].name} is back on their feet`, '#7ee06a'); } continue; }
      r.hp = Math.min(r.maxHp, r.hp + r.maxHp * 0.01 * dt); r.energy = Math.min(r.maxEnergy, r.energy + HEROES[id].regen * 2 * dt);
      for (const s of SLOTS) if (r.cd[s] > 0) r.cd[s] = Math.max(0, r.cd[s] - dt);
    }
  }

  private collect() {
    const got = this.city.collectNear(this.player.center(), 2.6 * Math.max(1, this.player.bodyScale * 0.7), new Set());
    for (const c of got) {
      const g = useGame.getState(); g.collect(c.id); g.addCash(30); const lv = g.addXp(this.heroId, 30); if (lv) this.syncStats(this.heroId);
      this.audio.play('pickup', c.pos, 1); this.fx.burst(c.pos, { n: 20, color: 0x7ff0ff, speed: 6, size: 0.7 }); this.fx.shockwave(c.pos, 5, 0x7ff0ff, 0.4, { sphere: true });
      this.ui.toast(`Data core collected (${g.collected.length}/${this.city.collectibles.length})  +$30`, '#7ff0ff');
    }
  }
  private discover() {
    const P = this.player; const g = useGame.getState();
    for (const l of this.city.landmarks) if (!g.discovered.includes(l.id) && Math.hypot(l.x - P.pos.x, l.z - P.pos.z) < 55 && (l.district === 'underground') === (P.pos.x > 800)) { g.discover(l.id); this.ui.toast(`Location discovered: ${l.name}`, '#7ac8ff'); this.audio.play('pickup', null, 0.5); }
    const d = districtAt(P.pos.x, P.pos.z);
    if (d !== this.lastDistrict) { this.lastDistrict = d; if (!g.discovered.includes('d:' + d)) { g.discover('d:' + d); this.ui.showBanner(DISTRICTS[d].name.toUpperCase(), 'New district discovered', DISTRICTS[d].color); } else this.ui.toast(`Entering ${DISTRICTS[d].name}`, DISTRICTS[d].color); }
  }

  // ---------------------------------------------------------------- camera
  private updateCamera(raw: number) {
    const P = this.player, c = this.cam, cam = this.camera, inp = this.input, s = useGame.getState().settings, hero = this.hero;
    if (inp.locked) { c.yaw -= inp.dx * 0.0022 * s.sens; c.pitch += inp.dy * 0.0022 * s.sens * (s.invertY ? -1 : 1); }
    const k = 1.9 * raw * s.sens; if (inp.rawDown('ArrowLeft')) c.yaw += k; if (inp.rawDown('ArrowRight')) c.yaw -= k; if (inp.rawDown('ArrowUp')) c.pitch -= k; if (inp.rawDown('ArrowDown')) c.pitch += k;
    c.pitch = Math.max(-1.3, Math.min(1.25, c.pitch));
    if (this.lockTarget && !P.aiming && this.cineT <= 0) { const t = this.lockTarget.center(); c.yaw = lerpAng(c.yaw, Math.atan2(t.x - P.pos.x, t.z - P.pos.z), raw * 2.5); const hd = Math.hypot(t.x - P.pos.x, t.z - P.pos.z); c.pitch += (Math.atan2(P.pos.y + 1.5 - t.y, hd) * 0.6 + 0.12 - c.pitch) * Math.min(1, raw * 2); }
    const sc = hero.def.scale; const speed = P.vel.length();
    const baseDist = (this.heroId === 'hulk' ? 11 : this.heroId === 'thor' ? 6.8 : 5.4) * (P.flying ? 1.25 : 1) + (P.flying ? Math.min(3, speed * 0.05) : 0);
    const zoom = Math.min(1, c.aimZoom);
    const dist = baseDist + (Math.max(2.4, 2.8 * sc) - baseDist) * zoom;
    const fwd = _a.set(Math.sin(c.yaw) * Math.cos(c.pitch), -Math.sin(c.pitch), Math.cos(c.yaw) * Math.cos(c.pitch));
    const right = _b.set(-Math.cos(c.yaw), 0, Math.sin(c.yaw));
    const target = _c.set(P.pos.x, P.pos.y + 1.55 * sc * (this.heroId === 'hulk' ? 0.9 : 1), P.pos.z);
    const shoulder = (0.5 + 0.55 * zoom) * sc * (this.heroId === 'hulk' ? 0.9 : 1);
    const tgt = target.clone().addScaledVector(right, shoulder);
    const desired = tgt.clone().addScaledVector(fwd, -dist);
    const frac = this.city.clearFraction(tgt, desired); const useD = Math.max(0.7, dist * Math.min(1, frac));
    desired.copy(tgt).addScaledVector(fwd, -useD);
    if (this.cineT > 0) this.cinematicCam(raw, desired, tgt);
    // smoothing
    const sm = c.snap ? 1 : 1 - Math.exp(-raw * (P.flying ? 12 : 20)); c.snap = false;
    c.pos.lerp(desired, this.cineT > 0 ? 1 - Math.exp(-raw * 4) : sm);
    cam.position.copy(c.pos);
    if (this.cineT > 0) { cam.lookAt(this.cineLook); }
    else { cam.rotation.order = 'YXZ'; cam.rotation.y = c.yaw + Math.PI; cam.rotation.x = -c.pitch; cam.rotation.z = 0; }
    const sh = this.fx.shakeAmt * 0.32 * s.shake; if (sh > 0.001) { cam.position.x += (Math.random() - 0.5) * sh; cam.position.y += (Math.random() - 0.5) * sh; cam.position.z += (Math.random() - 0.5) * sh; cam.rotation.z += (Math.random() - 0.5) * sh * 0.05; }
    const fovT = (s.fov + (P.flying ? Math.min(24, speed * 0.4) : 0) + (P.sprinting ? 4 : 0)) / (1 + 0.5 * c.aimZoom);
    c.fov += (fovT - c.fov) * Math.min(1, raw * 8); if (Math.abs(cam.fov - c.fov) > 0.01) { cam.fov = c.fov; cam.updateProjectionMatrix(); }
    if (cam.position.y < this.city.baseGround(cam.position.x, cam.position.z) + 0.3 && isFinite(this.city.baseGround(cam.position.x, cam.position.z))) cam.position.y = this.city.baseGround(cam.position.x, cam.position.z) + 0.3;
  }
  cineLook = new V();
  private cinematicCam(raw: number, desired: THREE.Vector3, tgt: THREE.Vector3) {
    void raw; const P = this.player; const prog = 1 - this.cineT / this.cineMax;
    if (this.cineMode === 'boss' && this.cineBoss) {
      const b = this.cineBoss; const ctr = b.pos.clone(); ctr.y += b.height * 0.55;
      const ang = Math.atan2(P.pos.x - b.pos.x, P.pos.z - b.pos.z) + (prog - 0.5) * 1.6; const d = b.radius * 2.8 + 9 - prog * 3;
      desired.set(ctr.x + Math.sin(ang) * d, ctr.y + b.height * 0.1 + 2 - prog * 1.5, ctr.z + Math.cos(ang) * d); this.cineLook.copy(ctr);
    } else {
      const ctr = P.center().clone(); const a = this.cam.yaw + Math.PI + prog * 2.4; const d = 6.5 * this.hero.def.scale + prog * 3;
      desired.set(ctr.x + Math.sin(a) * d, ctr.y + 1.2 + prog * 1.5, ctr.z + Math.cos(a) * d); this.cineLook.copy(ctr);
      const cl = this.city.clearFraction(ctr, desired); if (cl < 1) desired.copy(ctr).lerp(desired, Math.max(0.2, cl));
    }
    void tgt;
  }

  // ---------------------------------------------------------------- HUD
  private pushHud() {
    const P = this.player, r = this.rt[this.heroId], hero: any = this.hero, g = useGame.getState(), hs = g.heroes[this.heroId];
    const cds = SLOTS.map((s) => (r.cd[s] > 0 ? Math.min(1, r.cd[s] / Math.max(0.01, r.cdMax[s])) : 0));
    const id = this.heroId; const L = this.locks.length;
    const active = id === 'ironman' ? [false, L > 0 || P.aiming, hero.beamT >= 0, hero.shieldT > 0, false, hero.odT > 0]
      : id === 'cap' ? [false, P.blocking, hero.sState !== 'hand', false, false, hero.sState === 'storm']
      : id === 'hulk' ? [false, false, !!hero.grabbed, false, !!hero.held, hero.rageT > 0]
      : id === 'thor' ? [false, hero.hammerState !== 'hand', false, false, hero.stormT > 0, hero.godT > 0]
      : id === 'hawkeye' ? [false, P.aiming, false, hero.sniperT > 0, false, !!hero.rain]
      : id === 'spiderman' ? [false, P.aiming || !!hero.anchor, hero.senseT > 0, false, hero.zipT > 0, hero.frenzyT > 0]
      : [false, P.aiming, hero.stealthMode, false, hero.scanT > 0, !!hero.ghost];
    const mode = hero.anchor ? 'WEB SWING' : hero.frenzyT > 0 ? 'AMAZING SPIDER-MAN' : hero.rageT > 0 ? 'RAGE' : hero.odT > 0 ? 'OVERDRIVE' : hero.godT > 0 ? 'GOD OF THUNDER' : hero.sniperT > 0 ? 'SNIPER FOCUS' : hero.ghost ? 'GHOST ASSAULT' : hero.stealthMode ? (P.stealth > 0.5 ? 'STEALTH' : 'REVEALED') : P.flying ? 'FLIGHT' : P.inCover ? 'IN COVER' : P.crouching ? 'CROUCH' : '';
    let boss: Hud['boss'] = null; for (const en of this.enemies.list) if (en.boss && !en.dead && en.bs.intro) { boss = { name: en.def.name, hp: en.hp / en.maxHp, phase: en.bs.phase + 1, maxPhase: en.boss.phases }; break; }
    let alert = 0; for (const en of this.enemies.list) if (!en.dead && en.state !== 'combat') alert = Math.max(alert, en.awareness);
    const m = this.missions.active; const lines = this.missions.lines();
    const prompt = this.interactTarget()?.text ?? '';
    const party = HERO_IDS.map((h) => ({ hp: this.rt[h].hp, max: this.rt[h].maxHp, dead: this.rt[h].dead }));
    const dmin = P.pos.x > 800 ? 'underground' : districtAt(P.pos.x, P.pos.z);
    const extra = id === 'hawkeye' ? `${hero.arrowName} arrow` : id === 'widow' ? (hero.charges?.length ? `${hero.charges.length} charge armed` : '') : id === 'cap' ? (hero.sState === 'hand' ? 'Shield ready' : 'Shield away') : id === 'ironman' ? (L ? `${L} locked` : '') : id === 'spiderman' ? (hero.senseT > 0 ? 'SPIDER-SENSE ACTIVE' : hero.frenzyT > 0 ? 'FRENZY' : '') : '';
    this.ui.setHud({
      hero: id, hp: r.hp, hpMax: r.maxHp, en: r.energy, enMax: r.maxEnergy, ult: r.ult, cds, active, prompt, mission: m?.def.name ?? '', objectives: lines, timer: m?.timeLeft ?? null,
      boss, party, district: DISTRICTS[dmin as DistrictId].name, clock: this.env.clock, weather: this.env.weatherLabel, fps: Math.round(this.fpsAvg), mode,
      crosshair: hero.sniperT > 0 ? 'sniper' : P.aiming ? 'aim' : 'default', combo: this.combat.combo > 1 ? this.combat.combo : 0, alert, lockCount: L, level: hs.level, xpFrac: hs.level >= 20 ? 1 : hs.xp / xpForLevel(hs.level), cash: g.currency, extra,
    });
  }
  /** snapshot for minimap / world map */
  mapState() {
    return { px: this.player.pos.x, pz: this.player.pos.z, yaw: this.cam.yaw, enemies: this.enemies.list.filter((e) => !e.dead), markers: this.missions.markers(), random: this.randomMarkers, collectibles: this.city.collectibles, scan: this.scanT > 0, ug: this.player.pos.x > 800 };
  }

  dispose() {
    this.disposed = true; cancelAnimationFrame(this.raf); window.removeEventListener('resize', this.resize);
    this.input.dispose(); this.audio.dispose(); this.enemies?.dispose(); this.projectiles?.dispose(); this.fx?.dispose(); this.env?.dispose(); this.overlay?.dispose();
    for (const h of Object.values(this.heroes)) h?.dispose(); this.city?.dispose(); this.renderer?.dispose(); this.renderer?.domElement.remove();
  }
}
void HEROES;
