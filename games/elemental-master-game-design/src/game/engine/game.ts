import * as THREE from "three";
import { ABILITIES, ELEMENT_INFO, abilitiesOf, type DamageType, type Element } from "../data/elements";
import { ITEMS, WEAPONS, type WeaponType } from "../data/items";
import { BOSSES, type CreatureDef } from "../data/creatures";
import { REGIONS, POIS, type RegionId } from "../data/world";
import { QUESTS } from "../data/story";
import { addItem, countItem, gainXp, getItem, removeItem, autoSlot, abilityXpNext, elementXpNext, weaponXpNext, xpNext, MASTERY_MAX, TECHNIQUES, passiveRank, effective, type Character, type Effective } from "../state/character";
import { settings, type Settings } from "../state/settings";
import { useStore, toast, banner, type Hud, type Panel } from "../state/store";
import { saveGame } from "../state/save";
import { audio } from "./audio";
import { Input } from "./input";
import { World, type Prop } from "./world";
import { Fx } from "./fx";
import { Magic } from "./magic";
import { Player } from "./player";
import { Creature, Boss } from "./ai";
import { Content } from "./content";
import { Quests, closeDialog } from "./quests";
import { Modes } from "./modes";
import type { Actor, Hit } from "./combat";
import { height, regionAt, colorAt, instance } from "./worldgen";
import { Cyl, Ico } from "./models";

const MAP_SIZE = 512, MAP_SPAN = 1800;
let mapCache: HTMLCanvasElement | null = null;
/** Top-down rendering of the whole world, shared by the map screen and minimap. */
export function mapImage() {
  if (mapCache) return mapCache;
  const cv = document.createElement("canvas"); cv.width = cv.height = MAP_SIZE;
  const ctx = cv.getContext("2d")!, img = ctx.createImageData(MAP_SIZE, MAP_SIZE), c = new THREE.Color();
  for (let j = 0; j < MAP_SIZE; j++) for (let i = 0; i < MAP_SIZE; i++) {
    const x = (i / MAP_SIZE - 0.5) * MAP_SPAN, z = (j / MAP_SIZE - 0.5) * MAP_SPAN;
    const h = height(x, z), h2 = height(x - 4, z - 4);
    colorAt(x, z, h, Math.min(1.2, Math.abs(h - h2) / 6), c);
    const region = regionAt(x, z);
    if (h < 0 && region !== "frostveil" && region !== "abyss") { if (region === "celestial") c.setHex(0xc8d4ff); else c.setHex(h < -5 ? 0x14497a : 0x2a7aa8); }
    const shade = 1 + Math.max(-0.35, Math.min(0.3, (h - h2) * 0.07));
    const k = (j * MAP_SIZE + i) * 4;
    c.convertLinearToSRGB();
    img.data[k] = Math.min(255, c.r * 255 * shade); img.data[k + 1] = Math.min(255, c.g * 255 * shade); img.data[k + 2] = Math.min(255, c.b * 255 * shade); img.data[k + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return (mapCache = cv);
}
export const worldToMap = (x: number, z: number, size: number) => [(x / MAP_SPAN + 0.5) * size, (z / MAP_SPAN + 0.5) * size] as const;
export const mapToWorld = (u: number, v: number) => [(u - 0.5) * MAP_SPAN, (v - 0.5) * MAP_SPAN] as const;

export class Game {
  renderer: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(62, 1, 0.2, 1200);
  input: Input;
  world: World;
  fx: Fx;
  magic: Magic;
  player: Player;
  content: Content;
  quests: Quests;
  modes: Modes;
  actors: Creature[] = [];
  boss: Boss | null = null;
  time = 0;
  difficulty = settings.difficulty;
  tempBuff = { damage: 1, speed: 1 };
  fightUse: Partial<Record<Element, number>> = {};
  combo = 0;
  cinematic: { t: number; dur: number; target: Actor; kind: "intro" | "death" } | null = null;
  minimap: HTMLCanvasElement | null = null;
  private timers: { t: number; fn: () => void }[] = [];
  private freeze = 0;
  private slow = { t: 0, s: 1 };
  private castCredit: Record<string, number> = {};
  private comboT = 0;
  private hudT = 0; private miniT = 0; private saveT = 60; private gameT = 0;
  private raf = 0; private last = performance.now(); private fps = 60;
  private region: RegionId = "verdant";
  private braziers: THREE.Group | null = null;
  private off: (() => void)[] = [];
  private disposed = false;

  constructor(canvas: HTMLCanvasElement, private layer: HTMLDivElement, public char: Character) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: settings.antialias, powerPreference: "high-performance" });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.world = new World(this.scene);
    this.world.onThunder = () => {
      audio.sfx("thunder", 0.8);
      // lightning strikes the land: electrifies water and can hit soaked foes
      const p = this.player.pos.clone(); p.x += (Math.random() - 0.5) * 50; p.z += (Math.random() - 0.5) * 50; p.y = Math.max(0, height(p.x, p.z));
      if (p.x < 2000) { this.fx.lightning(p.clone().setY(p.y + 45), p, 0xd0e0ff, 0.3); this.magic.interact(p, 3, "lightning"); for (const a of this.actors) if (a.alive && !a.boss && a.pos.distanceTo(p) < 5) a.receive(this, { amount: 30, el: "lightning", from: p, source: "env" }); }
    };
    this.fx = new Fx(this.scene, layer);
    this.magic = new Magic(this);
    this.input = new Input(canvas, (c) => this.onKey(c), () => this.blocked);
    this.player = new Player(this);
    this.content = new Content(this);
    this.quests = new Quests(this);
    this.modes = new Modes(this);
    this.player.pos.set(char.pos.x, Math.max(0, height(char.pos.x, char.pos.z)) + 0.1, char.pos.z);
    this.player.lastSafe.copy(this.player.pos);
    this.player.camYaw = 0.35;
    this.applySettings();
    const resize = () => this.resize();
    window.addEventListener("resize", resize);
    const lockChange = () => { if (!document.pointerLockElement && !this.blocked && !this.cinematic && !this.input.dragging) this.openPanel("pause"); };
    document.addEventListener("pointerlockchange", lockChange);
    const hide = () => { if (document.hidden) this.autosave(); };
    document.addEventListener("visibilitychange", hide);
    this.off.push(() => window.removeEventListener("resize", resize), () => document.removeEventListener("pointerlockchange", lockChange), () => document.removeEventListener("visibilitychange", hide));
    this.warmup();
    this.raf = requestAnimationFrame(this.frame);
  }

  get blocked() { const s = useStore.getState(); return !!(s.panel || s.dialog || s.result || s.loading); }

  applySettings() {
    this.difficulty = settings.difficulty;
    const shadows = settings.shadows > 0;
    this.renderer.shadowMap.enabled = shadows;
    this.renderer.shadowMap.type = settings.shadows === 2 ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
    this.world.sun.castShadow = shadows;
    const size = settings.shadows === 2 ? 2048 : 1024;
    if (this.world.sun.shadow.mapSize.x !== size) { this.world.sun.shadow.mapSize.set(size, size); this.world.sun.shadow.map?.dispose(); this.world.sun.shadow.map = null; }
    this.scene.traverse((o) => { if (o instanceof THREE.Mesh) { const m = o.material as THREE.Material; if (m) m.needsUpdate = true; } });
    audio.applyVolume();
    this.resize();
  }
  settingsChanged(prev: Settings["preset"]) { if (prev !== settings.preset) this.world.refresh(); this.applySettings(); this.world.stream(this.player.pos.x, this.player.pos.z, 200); }
  private resize() {
    const c = this.renderer.domElement, w = c.clientWidth || window.innerWidth, h = c.clientHeight || window.innerHeight;
    let ratio = Math.min(window.devicePixelRatio, 1.5) * settings.renderScale;
    if (settings.resolution) ratio = Math.min(ratio, (settings.resolution / h) * settings.renderScale);
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
  }

  /** Build the surroundings immediately (start, travel, leaving an instance). */
  warmup() {
    const p = this.player.pos;
    this.world.stream(p.x, p.z, 200);
    p.y = Math.max(p.y, height(p.x, p.z), 0);
    this.content.populate(true);
    this.region = regionAt(p.x, p.z);
  }

  /* ───── Scheduling & feel ───── */
  after(t: number, fn: () => void) { this.timers.push({ t, fn }); }
  hitStop(d: number) { this.freeze = Math.max(this.freeze, d); }
  slowMo(d: number, s: number) { this.slow = { t: d, s }; }

  private pausedAt = 0;
  openPanel(p: Panel, arg = "") {
    if (p === "pause") this.pausedAt = performance.now();
    useStore.getState().open(p, arg);
    if (p) { this.input.unlock(); audio.sfx("ui"); }
  }
  closePanel() { useStore.getState().open(null); this.input.lock(); }

  private onKey(code: string) {
    const s = useStore.getState();
    if (s.result || s.loading) return;
    if (code === "Escape") {
      if (s.panel === "pause" && performance.now() - this.pausedAt < 250) return;
      if (s.dialog) closeDialog(); else if (s.panel) useStore.getState().open(null); else this.openPanel("pause");
      return;
    }
    if (this.cinematic && (code === "Space" || code === "Enter")) { this.cinematic = null; return; }
    if (s.dialog) { const n = Number(code.replace("Digit", "")); if (n >= 1 && s.dialog.options[n - 1]) s.dialog.options[n - 1].action(); return; }
    const k = settings.keys;
    const map: [string, Panel][] = [[k.map, "map"], [k.inventory, "inventory"], [k.journal, "journal"], [k.skills, "skills"]];
    for (const [key, panel] of map) if (code === key) { if (s.panel === panel) this.closePanel(); else this.openPanel(panel); return; }
  }

  /* ───── Spawning & bosses ───── */
  spawn(id: string, pos: THREE.Vector3, scale = 1) {
    const c = new Creature(this, id, pos, scale);
    this.actors.push(c);
    return c;
  }
  startBoss(id: string, pos: THREE.Vector3, scale = 1) {
    if (this.boss) return;
    for (let i = this.actors.length - 1; i >= 0; i--) if (!this.actors[i].boss && this.actors[i].pos.distanceTo(pos) < 45) { this.actors[i].dispose(); this.actors.splice(i, 1); }
    const b = new Boss(this, id, pos, scale);
    this.actors.push(b); this.boss = b; this.fightUse = {};
    b.yaw = Math.atan2(this.player.pos.x - pos.x, this.player.pos.z - pos.z);
    b.untargetable = true;
    this.cinematic = { t: 0, dur: 4.2, target: b, kind: "intro" };
    audio.sfx("roar");
    const q = this.char.bestiary[id] || { kills: 0, first: new Date().toLocaleDateString() };
    this.char.bestiary[id] = q;
    if (id === "glacial") this.makeBraziers(b.home);
  }
  private makeBraziers(center: THREE.Vector3) {
    const g = new THREE.Group();
    for (let i = 0; i < 4; i++) {
      const a = i * 1.571 + 0.78, x = center.x + Math.sin(a) * 18, z = center.z + Math.cos(a) * 18, y = height(x, z);
      const base = new THREE.Mesh(Cyl(0.5, 0.8, 1.2), new THREE.MeshLambertMaterial({ color: 0x555060 })); base.position.set(x, y + 0.6, z);
      const fire = new THREE.Mesh(Ico(0.5), new THREE.MeshBasicMaterial({ color: 0xff8020 })); fire.position.set(x, y + 1.7, z);
      g.add(base, fire);
    }
    this.braziers = g; this.scene.add(g);
  }
  blizzard(dt: number) {
    const pl = this.player;
    let warm = !!pl.buffs.warm;
    for (const c of this.braziers?.children || []) {
      if (c.position.y && Math.random() < dt * 4) this.fx.field(c.position, 0.4, 0xff9030, 1, 2);
      if (Math.hypot(c.position.x - pl.pos.x, c.position.z - pl.pos.z) < 6) warm = true;
    }
    if (Math.random() < dt * 60) this.fx.particle(pl.pos.x - 15, pl.pos.y + Math.random() * 8, pl.pos.z + (Math.random() - 0.5) * 30, 22, -1, 0, 0xffffff, 1.3, 0.2);
    if (!warm) { pl.addStatus("chill", 0.3); pl.hp = Math.max(1, pl.hp - pl.d.maxHp * 0.008 * dt); }
  }
  spawnIllusions(boss: Creature, n: number) {
    const def: CreatureDef = { ...boss.def, hp: 1, xp: 0, drops: [], temper: "hostile", attacks: [{ kind: "shot", name: "Echo", dmg: 16, range: 34, windup: 0.9, cd: 4 }, { kind: "lunge", name: "Echo Cut", dmg: 20, range: 14, windup: 0.8, cd: 6 }] };
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.28 + Math.random();
      const x = this.player.pos.x + Math.sin(a) * 11, z = this.player.pos.z + Math.cos(a) * 11;
      const c = new Creature(this, boss.def.id, new THREE.Vector3(x, Math.max(height(x, z), 0), z), 1, def);
      c.illusion = true; c.aggro = true; c.summoned = true; c.model.skin.opacity(0.7);
      this.actors.push(c);
      this.fx.burst(c.center(), 0x9040ff, 25, 6);
      this.after(14, () => { if (c.alive) { c.alive = false; this.fx.burst(c.center(), 0x9040ff, 20, 5); } });
    }
    audio.element("shadow");
  }
  onBossPhase(b: Boss) { if (b.mode === "blizzard" && !this.braziers) this.makeBraziers(b.home); }

  /* ───── Rewards ───── */
  grantXp(amount: number, quiet = false) {
    const ups = gainXp(this.char, amount);
    if (!quiet) toast(`+${Math.round(amount)} EXP`, "#b8e0ff");
    if (ups) {
      this.player.recompute(); this.player.refill();
      banner(`Level ${this.char.level}`, `+${ups * 3} attribute points · +skill points (open C / K)`);
      audio.sfx("level");
      this.fx.ring(this.player.pos, 6, 0xffe080, 1); this.fx.field(this.player.pos, 1.5, 0xffe080, 80, 5, 1);
    }
  }
  action(name: "attack" | "dodge" | "cast") {
    this.quests.event("action", name);
    this.noise(this.player.pos, name === "cast" ? 28 : name === "attack" ? 16 : 7);
  }
  /** Sounds draw the attention of nearby creatures; stealth muffles them. */
  noise(p: THREE.Vector3, radius: number) {
    if (this.player.stealth > 0) return;
    for (const a of this.actors) if (a.pos.distanceTo(p) < radius) a.alert(p);
  }
  beginCast(def: Effective) {
    this.castCredit[def.id] = 8;
    for (const e of def.elements) { this.fightUse[e] = (this.fightUse[e] || 0) + 1; this.char.elements[e].uses++; }
  }
  abilityHit(id: string, n: number) {
    const credit = this.castCredit[id] || 0;
    if (credit <= 0) return;
    this.castCredit[id] = credit - 1;
    const first = credit === 8;
    const amount = first ? 9 + Math.min(n, 5) * 2 : 1;
    const c = this.char, s = c.skills[id], def = ABILITIES[id];
    if (!s) return;
    if (first && def.tier < 4) this.player.ult = Math.min(100, this.player.ult + 4);
    if (s.mastery < MASTERY_MAX) {
      s.xp += amount;
      if (s.xp >= abilityXpNext(s.mastery)) {
        s.xp -= abilityXpNext(s.mastery); s.mastery++;
        audio.sfx("level");
        const note = s.mastery === 3 ? " — improved form!" : s.mastery === 5 ? " — choose an evolution (K → Evolution)" : s.mastery === 8 ? " — ascendant form!" : "";
        toast(`${def.icon} ${def.name} mastery ${s.mastery}${note}`, ELEMENT_INFO[def.el].css);
      }
    }
    for (const el of def.elements) {
      const e = c.elements[el];
      if (e.level >= 20) continue;
      e.xp += amount;
      if (e.xp >= elementXpNext(e.level)) { e.xp -= elementXpNext(e.level); e.level++; toast(`${ELEMENT_INFO[el].icon} ${ELEMENT_INFO[el].name} mastery ${e.level}`, ELEMENT_INFO[el].css); this.player.recompute(); }
    }
  }
  weaponHit(type: WeaponType, target: Actor) {
    this.combo++; this.comboT = 3;
    this.player.combatT = 6;
    this.player.ult = Math.min(100, this.player.ult + (type === "pistols" ? 0.7 : type === "greatsword" ? 3.5 : 1.8));
    const w = this.char.weapons[type];
    if (w.level < 10 && target.name !== "Training Effigy") {
      w.xp += type === "pistols" ? 1 : type === "greatsword" ? 4 : 2;
      if (w.xp >= weaponXpNext(w.level)) {
        w.xp -= weaponXpNext(w.level); w.level++;
        const up = WEAPONS[type].upgrades.find((u) => u.level === w.level);
        toast(`${WEAPONS[type].icon} ${WEAPONS[type].name} mastery ${w.level}${up ? " — " + up.text : ""}`, "#ffd080"); audio.sfx("level");
      }
    }
    const inst = getItem(this.char, this.char.weaponEquip[type]);
    if (inst && inst.dur > 0) { inst.dur = Math.max(0, inst.dur - 0.06); if (inst.dur === 0) toast("Your weapon is broken! Visit a smith to repair it.", "#ff8080"); }
  }
  onKill(actor: Actor, hit: Hit) {
    const a = actor as Creature, c = this.char, pl = this.player;
    this.fx.burst(a.center(), a.def.color, 22, 7, 0.7, 0.45, 12);
    if (a.illusion) { a.deadT = 3; this.fx.flashSphere(a.center(), 2.5, 0x9040ff); return; }
    audio.sfx("die", 0.7);
    pl.ult = Math.min(100, pl.ult + 7);
    if (hit.source === "player") this.slowMoFinisher(a);
    if (hit.source !== "player" && hit.source !== "env" && !a.aggro) return;
    const inTrial = this.modes.kind === "trial";
    const rec = (c.bestiary[a.def.id] ||= { kills: 0, first: new Date().toLocaleDateString() });
    rec.kills++; c.stats.kills++;
    this.quests.event("kill", a.def.id);
    if (a.has("burn") && passiveRank(c, "fireEnergy")) { pl.mp = Math.min(pl.d.maxMp, pl.mp + 8 * passiveRank(c, "fireEnergy")); pl.ult = Math.min(100, pl.ult + 3 * passiveRank(c, "fireEnergy")); }
    if (passiveRank(c, "spec_Stormrider")) { delete pl.cooldowns.lightningdash; delete pl.cooldowns.airdash; delete pl.cooldowns.shadowdash; }
    if (inTrial || a.boss) { if (a.boss) this.bossDefeated(a as Boss); return; }
    const scale = a.maxHp / Math.max(1, a.def.hp);
    this.grantXp(a.def.xp * Math.max(0.6, Math.min(2, scale)) * (a.summoned ? 0.6 : 1), true);
    this.fx.number(a.center().setY(a.pos.y + a.height + 0.6), `+${a.def.xp} EXP`, "#b8e0ff");
    const gold = Math.round(a.def.xp * (0.3 + Math.random() * 0.4)); c.gold += gold;
    const got: string[] = [];
    for (const [id, p] of a.def.drops) if (Math.random() < p * (1 + pl.d.luck * 0.008)) { addItem(c, id, 1); got.push(`${ITEMS[id].icon} ${ITEMS[id].name}`); }
    if (got.length) toast("Looted " + got.join(", "));
    if (a.def.legendary) {
      c.skillPts += 2; if (!c.records.hunts.includes(a.def.id)) c.records.hunts.push(a.def.id);
      this.modes.hunt = null;
      banner("Legendary hunt complete", `${a.def.name} — +2 SP`);
      this.autosave();
    }
  }
  private slowMoFinisher(a: Creature) { if (a.elite && !a.boss) this.slowMo(0.7, 0.3); else if (this.actors.every((x) => !x.alive || !x.aggro)) this.slowMo(0.22, 0.4); }

  private bossDefeated(b: Boss) {
    const c = this.char, id = b.def.id, bd = BOSSES[id];
    const first = !c.bosses[id];
    const rec = (c.bosses[id] ||= { kills: 0, best: 9999, first: new Date().toLocaleDateString() });
    rec.kills++; rec.best = Math.min(rec.best, Math.round(b.time2));
    this.boss = null;
    this.content.cooldownBoss(id);
    for (const a of this.actors) if (a !== b && a.summoned && a.alive) { a.alive = false; this.fx.burst(a.center(), 0x9040ff, 12, 5); }
    this.magic.shots.forEach((s) => (s.life = 0));
    if (this.braziers) { this.scene.remove(this.braziers); this.braziers = null; }
    this.slowMo(2.4, 0.25); this.fx.shake = 1.2; audio.sfx("roar");
    this.cinematic = { t: 0, dur: 3, target: b, kind: "death" };
    this.quests.event("boss", id);
    const gold = Math.round(bd.xp * (first ? 0.8 : 0.3)); c.gold += gold;
    const rewards: string[] = [];
    bd.reward.forEach((r, i) => {
      if (i > 0 && !first && Math.random() > 0.5) return;
      const n = ITEMS[r].cat === "material" && i > 0 ? 4 : 1;
      if (!first && ITEMS[r].cat !== "material") return;
      addItem(c, r, n); rewards.push(`${ITEMS[r].icon} ${n}× ${ITEMS[r].name}`);
    });
    if (first) c.skillPts += 3;
    const xp = bd.xp * (first ? 1.5 : 0.5);
    this.grantXp(xp, true);
    if (!this.modes.active) {
      this.player.victoryT = 3;
      this.after(1.2, () => useStore.setState({ result: { win: true, title: `${bd.name} defeated`, lines: [`“${bd.death}”`, "", `Time: ${Math.round(b.time2)}s`, `+${Math.round(xp)} EXP · +${gold} gold${first ? " · +3 Skill Points" : ""}`, ...rewards, first ? "New evolution branch and forge recipes unlocked." : ""], buttons: [{ label: "Continue", action: () => { useStore.setState({ result: null }); this.input.lock(); } }] } }));
    } else toast(`${bd.name} defeated! ${rewards.join(", ")}`, "#ffd86a");
    this.autosave();
  }

  onParry() { this.modes.onParry(); }
  onDodged() {}
  onPlayerDeath() {
    this.char.stats.deaths++; this.combo = 0;
    if (this.modes.active) { this.modes.fail(); return; }
    const c = this.char;
    const lost: string[] = [];
    for (const it of [...c.inventory]) {
      const d = ITEMS[it.id];
      if (d.cat !== "material" || d.rarity === "Mythic") continue;
      const n = Math.floor(it.qty * 0.2);
      if (n > 0) { removeItem(c, it.id, n); lost.push(`${n}× ${d.name}`); }
    }
    this.after(1.6, () => useStore.setState({ result: { win: false, title: "You have fallen", lines: [lost.length ? `Lost on the way back: ${lost.join(", ")}` : "Nothing of value was lost.", "Levels, skills and equipment are never lost."], buttons: [{ label: `Awaken at ${c.checkpoint.name}`, action: () => this.respawn() }] } }));
    this.input.unlock();
  }
  respawn() {
    useStore.setState({ result: null });
    this.resetWorldState();
    this.player.refill();
    this.travel(this.char.checkpoint.x, this.char.checkpoint.z);
    this.autosave();
  }
  resetWorldState() {
    for (const a of this.actors) a.dispose();
    this.actors = []; this.boss = null; this.cinematic = null; this.timers = []; this.combo = 0; this.freeze = 0; this.slow = { t: 0, s: 1 };
    this.magic.clear(); this.fx.clear(); this.content.reset();
    if (this.braziers) { this.scene.remove(this.braziers); this.braziers = null; }
    this.player.clearEffects(); this.player.cooldowns = {}; this.player.atk = null; this.player.velY = 0;
  }
  travel(x: number, z: number) {
    this.resetWorldState();
    this.player.dismount();
    this.player.pos.set(x, Math.max(0, height(x, z)) + 0.1, z);
    this.player.lastSafe.copy(this.player.pos);
    this.warmup();
  }

  /* ───── Items & interactions ───── */
  breakProp(p: Prop) {
    if (!p.alive) return;
    this.world.removeProp(p, 240000);
    const pos = new THREE.Vector3(p.x, p.y + 0.8, p.z);
    this.fx.burst(pos, p.kind === "bush" || p.kind === "herb" ? 0x40a030 : 0xa09070, 24, 8, 0.7, 0.45, 18);
    const loot = p.kind === "rock" ? ["iron", "iron", "emberstone", "frostcrystal", "mythril"] : p.kind === "crate" ? ["potion", "ether", "wood", "oldcoin", "tonic"] : p.kind === "wood" ? ["wood"] : ["herb"];
    if (Math.random() < 0.7) { const id = loot[Math.floor(Math.random() * loot.length)]; addItem(this.char, id, 1); toast(`Found ${ITEMS[id].icon} ${ITEMS[id].name}`); }
    audio.sfx("boom", 0.25);
  }
  purify(p: Prop) {
    if (!p.alive) return;
    this.world.removeProp(p, 600000);
    this.fx.flashSphere(new THREE.Vector3(p.x, p.y + 1, p.z), 3.5, 0xfff0a0, 0.6);
    addItem(this.char, "moonbloom", 2); this.grantXp(60 + this.char.level * 5);
    toast("Corruption purified — the land breathes again.", "#fff0a0");
  }
  elementAt(p: THREE.Vector3, r: number, el: DamageType) { this.content.elementAt(p, r, el); }
  useItem(uid: string) {
    const it = getItem(this.char, uid); if (!it) return false;
    const d = ITEMS[it.id]; if (!d.use) return false;
    if (this.modes.kind === "trial") { toast("No items during trials.", "#ff9090"); return false; }
    if ((d.use.hp || d.use.mp) && !this.modes.quickPotionLimit()) return false;
    const pl = this.player;
    if (d.use.hp) pl.heal(pl.d.maxHp * d.use.hp * (1 + passiveRank(this.char, "healPower") * 0.1));
    if (d.use.mp) pl.mp = Math.min(pl.d.maxMp, pl.mp + pl.d.maxMp * d.use.mp);
    if (d.use.stamina) pl.stamina = pl.d.maxStamina;
    if (d.use.buff) pl.buffs[d.use.buff] = d.use.duration || 120;
    removeItem(this.char, it.id, 1);
    audio.sfx("pickup"); this.fx.field(pl.pos, 1, 0x80ffc0, 20, 3);
    toast(`Used ${d.name}`);
    return true;
  }
  quickPotion() {
    const pl = this.player;
    const need = pl.hp < pl.d.maxHp * 0.75 ? ["potion", "grandpotion", "stew"] : pl.mp < pl.d.maxMp * 0.6 ? ["ether"] : [];
    const id = need.find((x) => countItem(this.char, x) > 0);
    if (!id) { toast(need.length ? "No suitable potion." : "You are already well.", "#c0c0c0"); return; }
    this.useItem(this.char.inventory.find((i) => i.id === id)!.uid);
  }
  attune(el: Element) {
    const c = this.char;
    for (const a of abilitiesOf(el).filter((a) => a.tier === 1)) { if (!c.skills[a.id]) c.skills[a.id] = { xp: 0, mastery: 1, rank: 1 }; autoSlot(c, a.id); }
    banner(`${ELEMENT_INFO[el].name} awakened`, "Press E / R to cast. Open K for the skill trees.");
    audio.element(el); this.fx.ring(this.player.pos, 7, ELEMENT_INFO[el].color, 1); this.fx.field(this.player.pos, 1.5, ELEMENT_INFO[el].color, 90, 6, 1);
  }
  rest() {
    const c = this.char, p = this.player.pos;
    c.time = 0.28; this.player.refill();
    const v = POIS.filter((q) => q.type === "village").sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))[0];
    c.checkpoint = { x: v.x, z: v.z + 6, name: v.name };
    this.world.setWeather("clear", 30);
    this.autosave();
    banner("Morning", `Rested at ${v.name}. Game saved.`);
  }
  autosave() {
    if (this.disposed) return;
    if (this.player.pos.x < 2000 && !this.player.dead) this.char.pos = { x: this.player.pos.x, z: this.player.pos.z };
    void saveGame("auto", this.char);
  }
  techniqueName() { return TECHNIQUES.find((t) => t.id === this.char.loadout.technique)?.name || "Weapon Skill"; }

  /* ───── Main loop ───── */
  private frame = (now: number) => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.frame);
    if (settings.fpsLimit && now - this.last < 1000 / settings.fpsLimit - 1) return;
    const real = Math.min(0.05, Math.max(0.001, (now - this.last) / 1000));
    this.fps += (1 / Math.max(0.001, (now - this.last) / 1000) - this.fps) * 0.05;
    this.last = now;
    const paused = this.blocked && !useStore.getState().result;
    let dt = real;
    if (this.freeze > 0) { this.freeze -= real; dt = 0; }
    else if (this.slow.t > 0) { this.slow.t -= real; dt *= this.slow.s; }
    if (paused) dt = 0;
    this.step(dt, real, paused);
    this.renderer.render(this.scene, this.camera);
    this.input.endFrame();
  };

  private step(dt: number, real: number, paused: boolean) {
    const p = this.player.pos, c = this.char;
    this.gameT += dt; this.time = this.gameT;
    if (dt > 0) {
      c.stats.playtime += real;
      c.time = (c.time + dt / 600) % 1;
      for (let i = this.timers.length - 1; i >= 0; i--) {
        const t = this.timers[i]; if (!t) continue;
        t.t -= dt; if (t.t <= 0) { this.timers.splice(i, 1); t.fn(); }
      }
      const cin = this.cinematic;
      this.player.update(dt, !cin && !this.blocked);
      if (!cin || cin.kind === "death") for (const a of this.actors) a.update(this, dt);
      else { const b = cin.target as Creature; b.model.group.position.copy(b.pos); b.model.group.rotation.y = b.yaw; b.model.animate({ t: this.time, move: 0, action: cin.t > 1.6 && cin.t < 3 ? "windup" : "idle", k: Math.min(1, (cin.t - 1.6)) }, dt); }
      for (let i = this.actors.length - 1; i >= 0; i--) { const a = this.actors[i]; if (!a.alive && a.deadT > 3.2) { a.dispose(); this.actors.splice(i, 1); } else if (!a.alive && a.illusion) a.deadT = Math.max(a.deadT, 3.3); }
      this.magic.update(dt);
      if (!this.modes.active) this.content.update(dt); else this.content.interaction = null;
      this.modes.update(dt);
      this.comboT -= dt; if (this.comboT <= 0) this.combo = 0;
      if (this.input.hit("interact") && this.content.interaction && !cin) { this.content.interaction.run(); this.input.pressed.clear(); }
      this.saveT -= dt; if (this.saveT <= 0) { this.saveT = 60; if (!this.modes.active && !this.boss) this.autosave(); }
    }
    this.world.stream(p.x, p.z, 1);
    const region = regionAt(p.x, p.z);
    if (region !== this.region && p.x < 2000) { this.region = region; banner(REGIONS[region].name, REGIONS[region].desc); }
    this.world.update(dt, p.x, p.y, p.z, this.modes.active ? 0.45 : c.time, p.x > 2000 ? instance.theme : region);
    if (this.player.diving) { this.world.fog.color.setHex(0x0a4a6a); this.world.fog.near = 4; this.world.fog.far = 55; }
    // camera
    const cin = this.cinematic;
    if (cin) {
      cin.t += real;
      const b = cin.target, k = cin.t / cin.dur;
      const base = Math.atan2(this.player.pos.x - b.pos.x, this.player.pos.z - b.pos.z);
      const ang = base + (cin.kind === "intro" ? -0.9 + k * 1.2 : k * 2.4);
      const dist = b.height * (cin.kind === "intro" ? 2.7 - k * 0.7 : 2.4) + 4;
      const x = b.pos.x + Math.sin(ang) * dist, z = b.pos.z + Math.cos(ang) * dist;
      this.camera.position.set(x, Math.max(height(x, z) + 1.5, b.pos.y + b.height * (0.35 + k * 0.4)), z);
      this.camera.lookAt(b.pos.x, b.pos.y + b.height * 0.6, b.pos.z);
      if (cin.t >= cin.dur) this.cinematic = null;
    } else {
      this.player.updateCamera(real, this.camera);
    }
    // bosses become vulnerable once their introduction ends
    if (!this.cinematic && this.boss && this.boss.phase === 0 && this.boss.time2 < 1) this.boss.untargetable = false;
    const cv = this.renderer.domElement;
    this.fx.update(paused ? 0 : dt, this.camera, cv.clientWidth, cv.clientHeight);
    this.layer.style.display = paused ? "none" : "";
    // audio
    const R = REGIONS[p.x > 2000 ? instance.theme : region];
    const fighting = this.actors.some((a) => a.alive && a.aggro);
    audio.setTheme(R.music, this.boss ? 2 : fighting ? 1 : 0);
    this.hudT -= real;
    if (this.hudT <= 0) {
      this.hudT = 0.1;
      audio.ambience(this.player.diving ? "underwater" : p.x > 2000 || region === "abyss" ? "none" : this.world.weather);
      this.pushHud(region);
    }
    this.miniT -= real;
    if (this.miniT <= 0) { this.miniT = 0.12; this.drawMinimap(); }
  }

  private pushHud(region: RegionId) {
    const pl = this.player, c = this.char, s = useStore.getState();
    const slot = (key: string, id: string | null, ult = false) => {
      if (!id || !c.skills[id]) return { key, icon: ult ? "✦" : "", name: ult ? "Ultimate" : "Empty", cd: 0, max: 1, cost: 0, el: "#666" };
      const e = effective(c, id);
      return { key, icon: e.icon, name: e.title, cd: pl.cooldowns[id] || 0, max: e.cd || 1, cost: Math.round(e.tier === 4 ? e.cost * 0.4 : e.cost), el: ELEMENT_INFO[e.el].css };
    };
    const label = (a: string) => settings.keys[a].replace("Key", "").replace("Digit", "").replace("ControlLeft", "Ctrl").replace("ShiftLeft", "Shift");
    const tech = TECHNIQUES.find((t) => t.id === c.loadout.technique) || TECHNIQUES[0];
    const slots = [
      { key: label("skill"), icon: tech.id === "weaponskill" ? WEAPONS[pl.weapon].icon : tech.icon, name: tech.id === "weaponskill" ? WEAPONS[pl.weapon].skillName : tech.name, cd: pl.cooldowns[tech.id] || 0, max: tech.id === "weaponskill" ? WEAPONS[pl.weapon].skillCd : tech.cd, cost: 0, el: "#d8b060" },
      ...c.loadout.actives.map((id, i) => slot(label("ability" + (i + 1)), id)),
      slot(label("ultimate"), c.loadout.ultimate, true),
    ];
    const qid = c.quests.tracked, step = this.quests.step(qid);
    const marker = this.modes.active ? null : this.quests.marker();
    const tgt = pl.lock || (this.boss ? null : pl.findTarget(24, 0.3));
    const inst = getItem(c, c.weaponEquip[pl.weapon]);
    const hour = Math.floor(c.time * 24);
    const hud: Hud = {
      hp: pl.hp, maxHp: pl.d.maxHp, mp: pl.mp, maxMp: pl.d.maxMp, st: pl.stamina, maxSt: pl.d.maxStamina, shield: pl.shield, ult: pl.ult, breath: pl.breath,
      xp: c.xp, xpNext: xpNext(c.level), level: c.level, gold: c.gold, weapon: inst ? ITEMS[inst.id].name + (inst.up ? ` +${inst.up}` : "") : "", weaponIcon: WEAPONS[pl.weapon].icon, weaponLvl: c.weapons[pl.weapon].level, dur: inst?.dur ?? 100,
      slots, region: this.modes.active ? this.modes.label : REGIONS[region].name, weather: this.world.weather, clock: `${String(hour).padStart(2, "0")}:${String(Math.floor((c.time * 24 - hour) * 60 / 10) * 10).padStart(2, "0")}`,
      quest: !this.modes.active && step && !c.freeRoam ? { name: QUESTS[qid].name, step: step.text + (step.count && step.count > 1 ? ` (${c.quests.active[qid].count}/${step.count})` : "") } : null,
      questDist: marker ? Math.round(Math.hypot(marker.x - pl.pos.x, marker.z - pl.pos.z)) : 0,
      prompt: !s.panel && this.content.interaction ? `[${label("interact")}] ${this.content.interaction.label}` : "",
      combo: this.combo,
      target: tgt && tgt.alive && !tgt.boss ? { name: tgt.name, hp: tgt.hp, max: tgt.maxHp, stagger: tgt.stagger / tgt.poise, statuses: (tgt as Creature).statusText(), level: (tgt as Creature).def.legendary ? "LEGENDARY" : tgt.elite ? "ELITE" : tgt.corrupted ? "CORRUPTED" : "" } : null,
      boss: this.boss && this.boss.alive ? { name: this.boss.name, title: this.boss.bd.title, hp: this.boss.hp, max: this.boss.maxHp, stagger: this.boss.stagger / this.boss.poise, phase: this.boss.phaseName + (this.boss.rageOn ? " · ENRAGED" : ""), statuses: this.boss.statusText() } : null,
      mode: this.modes.status(), buffs: Object.entries(pl.buffs).map(([k, v]) => `${({ power: "🍲", guard: "🍢", swift: "🥖", warm: "🥣", warcry: "📣", conduit: "🪄" } as Record<string, string>)[k]} ${Math.ceil(v)}s`).join("  ") + (pl.stealth > 0 ? "  👤 stealth" : "") + (pl.infusion ? `  ${ELEMENT_INFO[pl.infusion.el].icon} infused` : "") + "  " + (pl.has("burn") ? "🔥" : "") + (pl.has("chill") ? "❄️" : "") + (pl.has("wet") ? "💧" : ""),
      fps: Math.round(this.fps), potions: countItem(c, "potion") + countItem(c, "grandpotion"), compass: ((pl.camYaw * 180) / Math.PI % 360 + 360) % 360, underwater: pl.diving, locked: !!pl.lock,
    };
    useStore.setState({ hud });
  }

  private drawMinimap() {
    const cv = this.minimap; if (!cv) return;
    const ctx = cv.getContext("2d")!, W = cv.width, pl = this.player, inst = pl.pos.x > 2000;
    const range = inst ? 45 : 75;
    ctx.save();
    ctx.clearRect(0, 0, W, W);
    ctx.beginPath(); ctx.arc(W / 2, W / 2, W / 2, 0, 7); ctx.clip();
    ctx.fillStyle = "#101020"; ctx.fillRect(0, 0, W, W);
    ctx.translate(W / 2, W / 2); ctx.rotate(pl.camYaw);
    const k = W / 2 / range;
    const dot = (x: number, z: number, color: string, r = 3) => { const dx = (x - pl.pos.x) * k, dz = (z - pl.pos.z) * k; ctx.fillStyle = color; ctx.beginPath(); ctx.arc(dx, dz, r, 0, 7); ctx.fill(); };
    if (!inst) {
      const img = mapImage(), [mx, mz] = worldToMap(pl.pos.x, pl.pos.z, MAP_SIZE), sr = (range * 1.5 / MAP_SPAN) * MAP_SIZE;
      ctx.drawImage(img, mx - sr, mz - sr, sr * 2, sr * 2, -range * 1.5 * k, -range * 1.5 * k, range * 3 * k, range * 3 * k);
      for (const q of POIS) if (Math.abs(q.x - pl.pos.x) < range && Math.abs(q.z - pl.pos.z) < range) dot(q.x, q.z, q.type === "boss" ? "#ff4060" : q.type === "village" ? "#ffe070" : q.type === "dungeon" ? "#c070ff" : "#70e0ff", 4);
      for (const n of this.content.npcs) dot(n.pos.x, n.pos.z, "#80ff80", 2.5);
    } else {
      ctx.fillStyle = "#504860";
      for (const [x, z, r] of instance.circles) { ctx.beginPath(); ctx.arc((x - pl.pos.x) * k, (z - pl.pos.z) * k, r * k, 0, 7); ctx.fill(); }
      for (const [a, b, cc, d] of instance.rects) ctx.fillRect((a - pl.pos.x) * k, (b - pl.pos.z) * k, (cc - a) * k, (d - b) * k);
    }
    for (const a of this.actors) if (a.alive) dot(a.pos.x, a.pos.z, a.boss ? "#ff2040" : a.def.temper === "passive" ? "#d0d0d0" : a.def.legendary ? "#ffb030" : "#ff6050", a.boss ? 6 : 2.5);
    const m = this.modes.active ? null : this.quests.marker();
    if (m) { let dx = (m.x - pl.pos.x) * k, dz = (m.z - pl.pos.z) * k; const l = Math.hypot(dx, dz), max = W / 2 - 8; if (l > max) { dx *= max / l; dz *= max / l; } ctx.fillStyle = "#ffd030"; ctx.strokeStyle = "#000"; ctx.beginPath(); ctx.moveTo(dx, dz - 6); ctx.lineTo(dx + 5, dz); ctx.lineTo(dx, dz + 6); ctx.lineTo(dx - 5, dz); ctx.closePath(); ctx.fill(); ctx.stroke(); }
    const e = this.content.eventMarker(); if (e) dot(e.x, e.z, "#e040ff", 5);
    ctx.restore();
    ctx.save(); ctx.translate(W / 2, W / 2); ctx.rotate(pl.camYaw - pl.yaw + Math.PI);
    ctx.fillStyle = "#fff"; ctx.strokeStyle = "#000"; ctx.beginPath(); ctx.moveTo(0, -8); ctx.lineTo(5, 6); ctx.lineTo(0, 3); ctx.lineTo(-5, 6); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.restore();
  }

  dispose() {
    this.autosave();
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.off.forEach((f) => f());
    this.input.dispose();
    this.resetWorldState();
    this.content.dispose(); this.player.dispose(); this.world.dispose();
    this.renderer.dispose();
  }
}
