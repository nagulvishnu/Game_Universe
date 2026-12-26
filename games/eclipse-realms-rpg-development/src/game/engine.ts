import * as THREE from "three";
import { ABILITIES, ELEMENTS, type ElementId } from "./data/combat";
import { BOSSES, SEAL_BOSSES } from "./data/bosses";
import { CREATURES } from "./data/creatures";
import { ITEMS, type Rarity, type Slot } from "./data/items";
import { AMBIENT, ENDINGS, LORE, QUESTS, questById, type EndingId } from "./data/story";
import { POIS, REGIONS, poiById, type Poi } from "./data/world";
import { Input } from "./input";
import { Physics } from "./physics";
import { VFX } from "./vfx";
import { World, QUALITY } from "./world/world";
import type { Built } from "./world/structures";
import { height, isInstance, waterLevel } from "./world/terrain";
import { Player } from "./player";
import { Combat } from "./combat";
import { CreatureSystem } from "./creatures";
import { Boss } from "./boss";
import { Modes, type ModeOptions } from "./modes";
import type { Target, Status } from "./entity";
import { newStatus } from "./entity";
import { makeHumanoid, animateHumanoid } from "./models/humanoid";
import { audio } from "./audio";
import { saveGame } from "./save";
import {
  activeStep, addItem, addXp, banner, bestiary, bump, computeStats, game, giveGear, makeGear, onLevelUp, questEvent, questHooks, removeItem, repairAll, startQuest, toast, useUI, xpForLevel,
  type ModeId, type PanelId, type Stats,
} from "./state";

interface Clone {
  group: THREE.Group;
  rig: ReturnType<typeof makeHumanoid>;
  t: number;
  power: number;
  cd: number;
  swing: number;
}
interface Anim {
  t: number;
  dur: number;
  fn: (f: number, dt: number) => void;
  done?: () => void;
}

export interface Dummy extends Target {
  update: (dt: number) => void;
}

export class Engine {
  input: Input;
  physics = new Physics();
  vfx = new VFX();
  world: World;
  player: Player;
  combat: Combat;
  creatures: CreatureSystem;
  bosses: Boss[] = [];
  dummies: Dummy[] = [];
  modes: Modes;
  stats: Stats;
  clock = 0;
  camYaw = Math.PI;
  private camPitch = 0.32;
  private camDist = 6.2;
  private stop = 0;
  private slow = 0;
  private slowScale = 1;
  private hudTimer = 0;
  lastHurt = -99;
  damageMult = 1;
  invisible = false;
  gravityScale = 1;
  pull: { x: number; z: number; strength: number; t: number } | null = null;
  lock: Target | null = null;
  private lockMarker: THREE.Mesh;
  private clones: Clone[] = [];
  private anims: Anim[] = [];
  private floaters: { el: HTMLSpanElement; pos: THREE.Vector3; t: number; active: boolean }[] = [];
  private floatCursor = 0;
  private cine: { lines: string[]; i: number; t: number; focus: THREE.Vector3; title?: string; done?: () => void; radius: number; boss?: Boss } | null = null;
  private fishing: { t: number; bite: number; spot: THREE.Vector3 } | null = null;
  private interactable: { label: string; act: () => void } | null = null;
  private nodeCooldown = new Map<string, number>();
  private autosave = 0;
  private cineQueue: { lines: string[]; title: string; wait: number }[] = [];
  private deathTimer = -1;
  private lastRegion = "";
  choiceOpen = false;

  constructor(public scene: THREE.Scene, public camera: THREE.PerspectiveCamera, public canvas: HTMLCanvasElement, private layer: HTMLDivElement, public mode: ModeId, options: ModeOptions) {
    const settings = useUI.getState().settings;
    this.input = new Input(canvas);
    // browsers swallow Esc while the mouse is captured, so losing the capture opens the pause menu
    this.input.onLockLost = () => {
      if (!this.paused && !this.cine && this.player.hp > 0 && !this.modes.finished) this.openPanel("pause");
    };
    this.world = new World(scene, this.physics);
    this.world.setQuality(this.quality());
    scene.add(this.vfx.group);
    this.stats = computeStats(game.profile);
    this.player = new Player(this);
    this.combat = new Combat(this);
    this.creatures = new CreatureSystem(this);
    this.modes = new Modes(this);
    this.lockMarker = new THREE.Mesh(new THREE.OctahedronGeometry(0.22), new THREE.MeshBasicMaterial({ color: 0xff3050, depthTest: false }));
    this.lockMarker.renderOrder = 10;
    this.lockMarker.visible = false;
    scene.add(this.lockMarker);
    for (let i = 0; i < 46; i++) {
      const el = document.createElement("span");
      el.className = "floater";
      el.style.display = "none";
      layer.appendChild(el);
      this.floaters.push({ el, pos: new THREE.Vector3(), t: 0, active: false });
    }
    this.world.onThunder = () => {
      audio.sfx("thunder");
      this.vfx.shake = Math.max(this.vfx.shake, 0.12);
    };
    onLevelUp.fn = () => {
      this.stats = computeStats(game.profile);
      this.player.hp = this.stats.maxHp;
      this.player.mp = this.stats.maxMana;
      audio.sfx("level");
      this.vfx.shockwave(this.player.pos.clone().setY(this.player.pos.y + 0.3), 0xffe070, 6, 0.8);
      this.vfx.burst(this.player.pos.clone().setY(this.player.pos.y + 1), 0xffe070, 60, 7, 0.35, 1.2, -2);
    };
    questHooks.step = () => {
      audio.sfx("pickup");
      this.autosave = 0.5;
    };
    questHooks.complete = (id) => this.onQuestComplete(id);
    const p = game.profile;
    this.creatures.cap = { low: 9, medium: 15, high: 22 }[settings.performance ? "low" : settings.quality];
    this.vfx.density = settings.performance ? 0.4 : { low: 0.5, medium: 0.8, high: 1 }[settings.quality];
    this.player.reset(p.pos.x, p.pos.z);
    this.world.stream(p.pos.x, p.pos.z, 99);
    this.world.streamPois(p.pos.x, p.pos.z, (b) => this.onPoiBuilt(b));
    this.modes.start(mode, options);
    this.camYaw = mode === "story" || mode === "explore" ? 2.2 : 0;
    this.player.yaw = this.camYaw;
  }

  private quality() {
    const s = useUI.getState().settings;
    const q = { ...QUALITY[s.quality] };
    if (s.performance) {
      q.radius = Math.min(q.radius, 2);
      q.shadows = 0;
      q.density *= 0.5;
      q.pixelRatio = 0.7;
    }
    return q;
  }
  applySettings() {
    const s = useUI.getState().settings;
    const q = this.quality();
    if (q.radius !== this.world.quality.radius || q.shadows !== this.world.quality.shadows || q.density !== this.world.quality.density) {
      this.world.setQuality(q);
      this.world.stream(this.player.pos.x, this.player.pos.z, 99);
    }
    this.creatures.cap = { low: 9, medium: 15, high: 22 }[s.performance ? "low" : s.quality];
    this.vfx.density = s.performance ? 0.4 : { low: 0.5, medium: 0.8, high: 1 }[s.quality];
    audio.apply(s);
  }
  get pixelRatio() {
    return this.quality().pixelRatio;
  }
  get open() {
    return this.mode === "story" || this.mode === "explore";
  }

  begin() {
    if (this.open) {
      // reconcile anything interrupted by quitting mid-sequence
      for (const id of game.profile.bossesDefeated) questEvent("boss", id);
      if (game.profile.bossesDefeated.includes("devourer") && !game.profile.ending) {
        this.choiceOpen = true;
        this.openPanel("choice");
        return;
      }
    }
    if (this.mode === "story" && game.profile.quests.m0?.step === 0 && !game.profile.opened.includes("prologue")) {
      game.profile.opened.push("prologue");
      this.cinematic(
        [
          "Ten thousand years ago, the Makers locked seven seals against a hunger they could not kill.",
          "Then the Makers vanished, and the world forgot what the seals were for.",
          "Three nights ago, the first seal began to weep.",
          "Beneath the shrine where it wept, you opened your eyes.",
        ],
        this.player.pos.clone(),
        () => banner("Prologue: The Awakening", "WASD move · Mouse look · LMB attack · Shift dodge · E interact"),
        "THE SEVEN SEALS OF ETERNITY",
      );
    } else if (this.open) banner(REGIONS[this.world.region].name, this.mode === "explore" ? "Free exploration" : "Your journey continues");
  }

  // ---------- services used by subsystems ----------
  hitstop(s: number) {
    this.stop = Math.max(this.stop, s);
  }
  slowmo(dur: number, scale: number) {
    this.slow = dur;
    this.slowScale = scale;
  }
  animate(dur: number, fn: (f: number, dt: number) => void, done?: () => void) {
    this.anims.push({ t: 0, dur, fn, done });
  }
  floater(pos: THREE.Vector3, offset: number, text: string, kind: string) {
    if (!useUI.getState().settings.damageNumbers && kind !== "xp") return;
    const f = this.floaters[this.floatCursor];
    this.floatCursor = (this.floatCursor + 1) % this.floaters.length;
    f.active = true;
    f.t = 0;
    f.pos.set(pos.x + (Math.random() - 0.5) * 0.8, pos.y + offset + 0.3, pos.z + (Math.random() - 0.5) * 0.8);
    f.el.textContent = text;
    f.el.className = `floater floater-${kind}`;
  }
  heal(amount: number, silent = false) {
    if (this.player.hp <= 0) return;
    const before = this.player.hp;
    this.player.hp = Math.min(this.stats.maxHp, this.player.hp + amount);
    if (!silent && this.player.hp > before) this.floater(this.player.pos, 2, `+${Math.round(this.player.hp - before)}`, "heal");
  }

  hurtPlayer(amount: number, element: ElementId | undefined, from: THREE.Vector3, opts: { attacker?: { takeHit: Target["takeHit"]; pos: THREE.Vector3; status?: Status }; heavy?: boolean; chill?: boolean; dot?: boolean }) {
    const p = this.player;
    if (p.hp <= 0 || this.cine || this.modes.finished) return;
    const settings = useUI.getState().settings;
    if (!opts.dot) {
      if (p.iframes > 0) {
        if (p.action?.kind === "dodge" && p.dodgeAge < 0.3) {
          this.slowmo(0.9, 0.3);
          p.ult = Math.min(100, p.ult + 12);
          p.sta = Math.min(this.stats.maxStamina, p.sta + 25);
          p.dodgeAge = 9;
          this.floater(p.pos, 2.2, "PERFECT DODGE", "weak");
          audio.sfx("parry");
          this.modes.onPerfectDodge();
        }
        return;
      }
      if (p.parryAge < 0.24) {
        p.parryAge = 9;
        p.iframes = 0.5;
        this.floater(p.pos, 2.2, "PARRY!", "crit");
        audio.sfx("parry");
        this.hitstop(0.12);
        this.vfx.shockwave(p.pos.clone().setY(p.pos.y + 1.2), 0xfff0a0, 3, 0.35);
        this.vfx.burst(p.pos.clone().setY(p.pos.y + 1.2), 0xfff0a0, 24, 8, 0.25, 0.4);
        p.ult = Math.min(100, p.ult + 10);
        p.sta = Math.min(this.stats.maxStamina, p.sta + 20);
        opts.attacker?.takeHit({ amount: this.stats.attack * 0.6, stagger: 80, knock: 6, from: p.pos, crit: false, heavy: true });
        this.modes.onParry();
        return;
      }
    }
    const diff = { story: 0.55, normal: 1, hard: 1.45 }[settings.difficulty];
    let dmg = amount * diff * (100 / (100 + this.stats.defense * 2.2)) * this.modes.damageTaken;
    if (p.blocking && !opts.dot && p.sta > 8) {
      dmg *= 0.3;
      p.sta -= opts.heavy ? 28 : 14;
      audio.sfx("parry");
    }
    if (p.shield > 0) {
      const absorbed = Math.min(p.shield, dmg);
      p.shield -= absorbed;
      dmg -= absorbed;
      if (dmg <= 0) return;
    }
    p.hp -= dmg;
    this.lastHurt = this.clock;
    this.combat.combo = 0;
    this.floater(p.pos, 1.8, `-${Math.max(1, Math.round(dmg))}`, "hurt");
    audio.sfx("hurt");
    this.vfx.shake = Math.max(this.vfx.shake, opts.heavy ? 0.55 : 0.25);
    this.layer.classList.remove("hurt-flash");
    void this.layer.offsetWidth;
    this.layer.classList.add("hurt-flash");
    if (opts.chill || element === "ice") p.chilled = 2.5;
    if (!opts.dot) {
      const big = opts.heavy || dmg > this.stats.maxHp * 0.12;
      if (big && !p.blocking) p.interrupt(0.34);
      p.iframes = 0.35;
      const g = game.profile.gear.find((x) => x.uid === game.profile.equipped.armor);
      if (g) g.durability = Math.max(0, g.durability - 0.5);
      if (from.distanceTo(p.pos) > 0.5) this.vfx.burst(p.pos.clone().setY(p.pos.y + 1.2), 0xff5060, 10, 5, 0.25, 0.3);
    }
    if (p.hp <= 0) this.die();
  }

  knockPlayer(x: number, z: number, power: number) {
    this.animate(0.3, (f, dt) => {
      const res = this.physics.move(x * power * (1 - f) * dt, 0, z * power * (1 - f) * dt, true);
      this.player.pos.set(res.x, res.y, res.z);
    });
  }
  dashPlayer(dir: THREE.Vector3, dist: number) {
    for (let i = 0; i < 12; i++) {
      const res = this.physics.move((dir.x * dist) / 12, 0.02, (dir.z * dist) / 12, false);
      this.player.pos.set(res.x, Math.max(res.y, height(res.x, res.z)), res.z);
      this.physics.teleport(this.player.pos.x, this.player.pos.y, this.player.pos.z);
    }
  }

  safeZone(x: number, z: number) {
    return !isInstance(x) && POIS.some((p) => p.kind === "village" && Math.hypot(p.x - x, p.z - z) < 36);
  }

  lockOrNearest(range: number, frontOnly = false): Target | null {
    if (this.lock && this.lock.alive && this.lock.pos.distanceTo(this.player.pos) < range + this.lock.radius + 4) return this.lock;
    let best: Target | null = null, score = Infinity;
    for (const t of this.combat.targets()) {
      const d = t.pos.distanceTo(this.player.pos) - t.radius;
      if (d > range) continue;
      const a = Math.atan2(t.pos.x - this.player.pos.x, t.pos.z - this.player.pos.z) - this.camYaw;
      const off = Math.abs(Math.atan2(Math.sin(a), Math.cos(a)));
      if (frontOnly && off > 1.1 && d > 2.5) continue;
      const s = d + off * 6;
      if (s < score) {
        score = s;
        best = t;
      }
    }
    return best;
  }

  /** Where ranged attacks should fly: the locked/soft-aimed target, else the camera direction. */
  aimPoint(from: THREE.Vector3) {
    const t = this.lock?.alive ? this.lock : this.lockOrNearest(36, true);
    if (t) {
      const a = Math.atan2(t.pos.x - from.x, t.pos.z - from.z) - this.camYaw;
      if (this.lock === t || Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) < 0.45) return t.pos.clone().setY(t.pos.y + t.height * 0.55);
    }
    const dir = new THREE.Vector3(Math.sin(this.camYaw), 0, Math.cos(this.camYaw));
    const p = from.clone().addScaledVector(dir, 25);
    p.y = from.y + 1.35 - (this.camPitch - 0.3) * 18;
    return p;
  }

  decoyFor(pos: THREE.Vector3) {
    let best: THREE.Vector3 | null = null, d = 18;
    for (const c of this.clones) {
      const x = c.group.position.distanceTo(pos);
      if (x < d) {
        d = x;
        best = c.group.position;
      }
    }
    return best;
  }

  spawnClones(dur: number, power: number) {
    for (let i = 0; i < 2; i++) {
      const rig = makeHumanoid({ cloth: 0x1a0c30, trim: 0x7a40ff, skin: 0x3a2a60, hair: 0x9060ff, eyes: 0xd090ff, cape: 0x2a1050 });
      const group = new THREE.Group();
      group.add(rig.root);
      const a = this.player.yaw + (i ? 2 : -2);
      group.position.set(this.player.pos.x + Math.sin(a) * 2.5, this.player.pos.y, this.player.pos.z + Math.cos(a) * 2.5);
      this.scene.add(group);
      this.clones.push({ group, rig, t: dur, power, cd: i * 0.4, swing: 1 });
      this.vfx.burst(group.position.clone().setY(group.position.y + 1), 0x9060ff, 25, 4, 0.35, 0.6, 0);
    }
  }

  private updateClones(dt: number) {
    for (let i = this.clones.length - 1; i >= 0; i--) {
      const c = this.clones[i];
      c.t -= dt;
      c.cd -= dt;
      c.swing += dt * 2.5;
      const pos = c.group.position;
      const foe = this.combat.inRadius(pos, 14)[0];
      let speed = 0;
      if (foe) {
        const d = Math.hypot(foe.pos.x - pos.x, foe.pos.z - pos.z);
        c.group.rotation.y = Math.atan2(foe.pos.x - pos.x, foe.pos.z - pos.z);
        if (d > foe.radius + 1.6) {
          speed = 9;
          pos.x += Math.sin(c.group.rotation.y) * speed * dt;
          pos.z += Math.cos(c.group.rotation.y) * speed * dt;
        } else if (c.cd <= 0) {
          c.cd = 0.8;
          c.swing = 0;
          this.combat.damage(foe, { amount: c.power, element: "shadow", stagger: 8, knock: 1, from: pos, crit: false });
        }
      }
      pos.y = height(pos.x, pos.z);
      animateHumanoid(c.rig, c.swing < 1 ? { state: "attack", t: this.clock, speed, p: c.swing, swing: "slashR" } : { state: speed ? "sprint" : "idle", t: this.clock, speed, p: 0 }, dt);
      if (Math.random() < dt * 8) this.vfx.emit(pos.x, pos.y + Math.random() * 1.7, pos.z, 0, 0.6, 0, 0x7040d0, 0.6, 0.35);
      if (c.t <= 0) {
        this.vfx.burst(pos.clone().setY(pos.y + 1), 0x9060ff, 20, 4, 0.3, 0.5, 0);
        c.group.removeFromParent();
        this.clones.splice(i, 1);
      }
    }
  }

  /** Elemental magic interacting with the environment. */
  triggerElement(el: ElementId, at: THREE.Vector3, radius: number) {
    const p = game.profile;
    for (const b of this.world.structures) {
      const poi = b.poi;
      if (poi.kind !== "puzzle" || poi.data !== el || p.opened.includes(poi.id) || Math.hypot(poi.x - at.x, poi.z - at.z) > radius) continue;
      p.opened.push(poi.id);
      if (b.lit) b.lit.visible = true;
      audio.sfx("level");
      this.vfx.burst(b.group.position.clone().setY(b.group.position.y + 2), ELEMENTS[el].color, 50, 8, 0.4, 1, 0);
      toast(`${poi.name} awakens`, "quest");
      if (poi.data === "fire") {
        if (!p.quests.h_warden) startQuest("h_warden");
        // braziers may be lit in any order; progress counts them
        const lit = ["brazier_1", "brazier_2", "brazier_3"].filter((i) => p.opened.includes(i)).length;
        const q = p.quests.h_warden;
        if (q && !q.done) q.step = Math.max(q.step, Math.min(3, lit));
        if (lit === 3) banner("The Warden's Circle stirs", "A hidden boss awaits nearby");
      } else questEvent("interact", poi.id);
      this.autosave = 1;
      bump();
    }
  }

  useItem(id: string) {
    const p = this.player;
    if (p.hp <= 0 || !(game.profile.inventory[id] > 0)) {
      if (ITEMS[id]) toast(`No ${ITEMS[id].name} left`, "warn");
      return;
    }
    const s = this.stats;
    if (id === "hp_potion") {
      if (p.hp >= s.maxHp) return;
      this.heal(s.maxHp * 0.45);
    } else if (id === "mp_potion") p.mp = Math.min(s.maxMana, p.mp + s.maxMana * 0.55);
    else if (id === "stew") {
      this.heal(s.maxHp);
      game.profile.buff = { kind: "stew", until: game.profile.playtime + 180 };
    } else if (id === "grill") {
      this.heal(s.maxHp * 0.3);
      game.profile.buff = { kind: "grill", until: game.profile.playtime + 180 };
    } else if (id === "tonic") p.ult = 100;
    else if (id === "repair_kit") repairAll(true);
    else return;
    removeItem(id);
    audio.sfx("heal");
    this.vfx.burst(p.pos.clone().setY(p.pos.y + 1), id === "mp_potion" ? 0x60a0ff : 0x70ff90, 24, 3, 0.3, 0.9, -3);
    this.stats = computeStats(game.profile);
  }

  // ---------- cinematics & dialogue ----------
  cinematic(lines: string[], focus: THREE.Vector3, done?: () => void, title?: string, radius = 9, boss?: Boss) {
    this.cine = { lines, i: 0, t: 0, focus: focus.clone(), done, title, radius, boss };
    this.input.releasePointer();
    useUI.setState({ cinematic: { text: lines[0], title }, panel: null });
  }
  skipCinematic() {
    const c = this.cine;
    if (!c) return;
    this.cine = null;
    useUI.setState({ cinematic: null });
    if (c.boss) c.boss.awaken(true);
    c.done?.();
  }
  bossCinematic(b: Boss) {
    this.cinematic(b.def.intro, b.pos.clone().setY(b.pos.y + b.height * 0.4), () => banner(b.def.name, `${b.def.title} · ${b.def.tier} · Lv ${b.def.level}`), b.def.name, b.height * 2 + 6);
  }

  talk(lines: { who: string; text: string }[], done?: () => void) {
    this.input.releasePointer();
    useUI.setState({ dialogue: { lines, i: 0, done } });
  }
  advanceDialogue() {
    const d = useUI.getState().dialogue;
    if (!d) return;
    audio.sfx("ui");
    if (d.i + 1 < d.lines.length) useUI.setState({ dialogue: { ...d, i: d.i + 1 } });
    else {
      useUI.setState({ dialogue: null });
      d.done?.();
      bump();
    }
  }

  openPanel(panel: PanelId) {
    useUI.setState({ panel });
    if (panel) this.input.releasePointer();
    this.input.clear();
  }

  private onQuestComplete(id: string) {
    const q = questById(id);
    this.autosave = 0.5;
    if (q.cinematic) this.cineQueue.push({ lines: q.cinematic, title: q.name, wait: id === "m0" ? 0.5 : 3 });
  }

  chooseEnding(e: EndingId) {
    const p = game.profile;
    p.ending = e;
    this.choiceOpen = false;
    this.openPanel(null);
    this.cinematic(ENDINGS[e].lines, this.player.pos.clone().setY(this.player.pos.y + 1), () => {
      this.player.victory = 6;
      useUI.setState({ result: { kind: "victory", title: ENDINGS[e].title, lines: ["THE SEVEN SEALS OF ETERNITY is complete.", `Level ${p.level} · ${Math.round(p.playtime / 60)} minutes played`, "The world remains open for hunts and exploration."], mode: this.mode } });
      this.save("Story complete");
    }, ENDINGS[e].title, 8);
  }

  // ---------- bosses ----------
  spawnBoss(id: string, x: number, z: number, scale = 1) {
    const b = new Boss(this, id, x, z, scale);
    this.bosses.push(b);
    b.onDeath = () => this.onBossDeath(b);
    return b;
  }

  bossAvailable(id: string) {
    const p = game.profile;
    const def = BOSSES[id];
    if (p.bossesDefeated.includes(id)) return false;
    if (id === "colossus") return ["brazier_1", "brazier_2", "brazier_3"].every((i) => p.opened.includes(i));
    if (id === "stormfang") return this.world.weather === "storm";
    if (id === "admiral") return this.world.night > 0.6;
    if (id === "devourer" && !SEAL_BOSSES.every((s) => p.bossesDefeated.includes(s))) return false;
    if (this.mode === "explore") return true;
    if (def.optional) return true;
    const quest = QUESTS.find((q) => q.kind === "main" && q.steps.some((s) => s.type === "boss" && s.target === id));
    return !!quest && !!p.quests[quest.id];
  }

  private updateBosses(dt: number) {
    const p = this.player.pos;
    if (this.open) {
      for (const poi of POIS) {
        if (poi.kind !== "lair") continue;
        const d = Math.hypot(poi.x - p.x, poi.z - p.z);
        const existing = this.bosses.find((b) => b.def.id === poi.data);
        if (!existing && d < 75 && this.bossAvailable(poi.data!)) {
          this.spawnBoss(poi.data!, poi.x, poi.z);
          if (d > 30) toast("You feel a great presence nearby...", "warn");
        } else if (existing) {
          if (existing.state === "dormant" && d < 22 && this.player.hp > 0) {
            game.profile.checkpoint = { x: poi.x, z: poi.z + 34, name: `Outside ${poi.name}` };
            this.save("Before " + BOSSES[poi.data!].name);
            existing.awaken();
          } else if (existing.fighting && d > 55) {
            existing.reset();
            toast(`You fled. ${existing.def.name} returns to slumber.`, "warn");
          } else if ((d > 130 && existing.alive) || (!existing.alive && existing.state === "dead" && d > 90)) {
            existing.dispose();
            this.bosses.splice(this.bosses.indexOf(existing), 1);
          }
        }
      }
    }
    for (const b of this.bosses) b.update(dt);
  }

  private onBossDeath(b: Boss) {
    const d = b.def;
    bestiary(d.id).kills++;
    if (this.modes.onBossDeath(b)) return;
    const p = game.profile;
    if (!p.bossesDefeated.includes(d.id)) p.bossesDefeated.push(d.id);
    p.gold += d.gold;
    for (const [item, n] of d.drops) addItem(item, n);
    const gearSlots: Slot[] = ["accessory", "relic", "boots", "gloves", "helmet", "armor"];
    const slot = gearSlots[Object.keys(BOSSES).indexOf(d.id) % gearSlots.length];
    const rarity = ({ Normal: 3, Elite: 3, Legendary: 4, "World-Ending": 5 } as const)[d.tier] as Rarity;
    const relic = makeGear(slot, rarity, `${d.name.replace("The ", "")}'s ${slot[0].toUpperCase() + slot.slice(1)}`);
    giveGear(p, relic);
    toast(`Exclusive reward: ${relic.name}`, "loot");
    this.player.victory = 2.2;
    audio.sfx("level");
    addXp(d.xp);
    // progress is committed before the farewell lines so quitting can never strand a quest
    questEvent("boss", d.id);
    this.save(`${d.name} defeated`);
    this.talk([{ who: d.name, text: d.death }], () => {
      if (d.id === "devourer") {
        this.choiceOpen = true;
        this.openPanel("choice");
      }
    });
    banner("VICTORY", `${d.name} has fallen · +${d.gold} gold`);
  }

  private questSpawnTimer = 0;
  /** Make sure the prey of an active hunting objective actually appears near its grounds. */
  private supplyQuestTargets(dt: number) {
    this.questSpawnTimer -= dt;
    if (!this.open || this.questSpawnTimer > 0) return;
    this.questSpawnTimer = 3;
    const pp = this.player.pos;
    for (const id of Object.keys(game.profile.quests)) {
      const st = activeStep(id);
      if (st?.type !== "kill") continue;
      const near = this.creatures.list.filter((c) => c.alive && c.def.id === st.target && c.pos.distanceTo(pp) < 70).length;
      if (near >= Math.min(3, st.count ?? 1)) continue;
      let x: number, z: number;
      if (st.target === "hollowling") {
        const seal = poiById("seal_first")!;
        if (Math.hypot(seal.x - pp.x, seal.z - pp.z) > 80) continue;
        x = seal.x - 14;
        z = seal.z - 4;
      } else {
        if (!REGIONS[this.world.region].wildlife.includes(st.target)) continue;
        const a = this.camYaw + (Math.random() - 0.5) * 2;
        x = pp.x + Math.sin(a) * 30;
        z = pp.z + Math.cos(a) * 30;
      }
      if (this.safeZone(x, z) || height(x, z) < waterLevel(x, z)) continue;
      const c = this.creatures.spawn(st.target, x + (Math.random() - 0.5) * 8, z + (Math.random() - 0.5) * 8);
      this.vfx.burst(c.pos.clone().setY(c.pos.y + 1), 0xc0ffc0, 16, 4, 0.3, 0.6);
    }
  }

  onLegendaryKill(id: string) {
    this.modes.onLegendary(id);
  }

  // ---------- death ----------
  private die() {
    const p = this.player;
    p.hp = 0;
    p.action = null;
    this.deathTimer = 2.2;
    audio.sfx("die");
    this.slowmo(1.5, 0.4);
    for (const b of this.bosses) if (b.fighting) bestiary(b.def.id).deaths++;
  }

  private showDefeat() {
    const lines: string[] = [];
    if (this.open) {
      const prof = game.profile;
      const pct = useUI.getState().settings.penalty / 100;
      const lost: string[] = [];
      if (pct > 0) {
        for (const [id, n] of Object.entries(prof.inventory)) {
          if (ITEMS[id]?.type !== "material") continue;
          const l = Math.floor(n * pct);
          if (l > 0) {
            removeItem(id, l);
            lost.push(`${l} ${ITEMS[id].name}`);
          }
        }
        const gold = Math.floor(prof.gold * pct);
        prof.gold -= gold;
        if (gold) lost.push(`${gold} gold`);
      }
      lines.push(lost.length ? `Dropped: ${lost.join(", ")}` : "You lost no materials.");
      lines.push("Level, skills, equipment and quests are preserved.", `Return to: ${prof.checkpoint.name}`);
    } else lines.push(...this.modes.defeatLines());
    this.input.releasePointer();
    useUI.setState({ result: { kind: "defeat", title: "You have fallen", lines, mode: this.mode }, boss: null });
  }

  respawn() {
    const c = game.profile.checkpoint;
    for (const b of this.bosses) b.dispose();
    this.bosses = [];
    this.combat.clear();
    this.creatures.clear();
    this.lock = null;
    this.gravityScale = 1;
    this.pull = null;
    this.teleport(c.x, c.z);
    this.player.reset(c.x, c.z);
    useUI.setState({ result: null });
    this.save("Respawn");
  }

  teleport(x: number, z: number) {
    this.world.stream(x, z, 99);
    this.world.streamPois(x, z, (b) => this.onPoiBuilt(b));
    this.player.pos.set(x, height(x, z), z);
    this.physics.teleport(x, this.player.pos.y + 0.1, z);
    this.player.vy = 0;
    this.lock = null;
    this.physics.step();
  }

  fastTravel(poiId: string) {
    const p = poiById(poiId);
    if (!p || !game.profile.discovered.includes(poiId)) return;
    if (this.bosses.some((b) => b.fighting)) return toast("Cannot fast travel during a boss fight", "warn");
    this.openPanel(null);
    this.creatures.clear();
    this.combat.clear();
    for (const b of this.bosses) b.dispose();
    this.bosses = [];
    this.teleport(p.x - 4, p.z + 7);
    audio.sfx("magic");
    banner(REGIONS[p.region].name, p.name);
    this.vfx.burst(this.player.pos.clone().setY(this.player.pos.y + 1), 0x60e0ff, 60, 8, 0.4, 1, 0);
  }

  // ---------- saving ----------
  async save(label: string, manual = false) {
    if (!this.open || !game.persist) {
      if (manual) toast("Progress is recorded when the challenge ends", "warn");
      return;
    }
    if (manual && this.bosses.some((b) => b.fighting)) return toast("You cannot save during a boss fight", "warn");
    const p = game.profile;
    if (this.player.hp > 0 && !this.bosses.some((b) => b.fighting)) p.pos = { x: this.player.pos.x, z: this.player.pos.z };
    const ok = await saveGame(p, label);
    if (manual || !ok) toast(ok ? "Game saved" : "Saving failed — storage unavailable", ok ? "info" : "warn");
  }

  rest(toTime: number) {
    const p = game.profile;
    p.time = toTime;
    this.player.hp = this.stats.maxHp;
    this.player.mp = this.stats.maxMana;
    this.player.sta = this.stats.maxStamina;
    p.checkpoint = { x: this.player.pos.x, z: this.player.pos.z, name: `${REGIONS[this.world.region].name} Inn` };
    this.save("Rested at an inn");
    this.openPanel(null);
    banner("Rested", toTime < 12 ? "Morning breaks" : "Night falls");
    audio.sfx("heal");
  }

  // ---------- interaction ----------
  onPoiBuilt(b: Built) {
    const p = game.profile;
    const id = b.poi.id;
    if (b.poi.kind === "chest" && p.opened.includes(id) && b.flag) b.flag.rotation.x = -1.9;
    if (b.poi.kind === "puzzle" && b.lit) b.lit.visible = p.opened.includes(id);
  }

  private openChest(id: string, region: keyof typeof REGIONS, lid?: THREE.Object3D, rich = false) {
    const p = game.profile;
    if (p.opened.includes(id)) return;
    p.opened.push(id);
    if (lid) lid.rotation.x = -1.9;
    audio.sfx("level");
    const lvl = REGIONS[region].level;
    const gold = 30 + lvl * 8 + Math.floor(Math.random() * 40);
    p.gold += gold;
    toast(`+${gold} gold`, "loot");
    const mats = ["ore", "wood", "crystal", "hp_potion", "mp_potion", "herb", { verdant: "silk", tidemark: "pearl", ashen: "ember", shadow: "void_essence", celestial: "celestite", frost: "frost_shard", abyss: "void_essence" }[region]];
    for (let i = 0; i < 3; i++) addItem(mats[Math.floor(Math.random() * mats.length)], 1 + Math.floor(Math.random() * 2));
    if (rich || Math.random() < 0.45) {
      const slots: Slot[] = ["helmet", "armor", "gloves", "boots", "accessory", "relic"];
      const roll = Math.random() * 100 + lvl + this.stats.luck + (rich ? 35 : 0);
      const rarity = (roll > 135 ? 4 : roll > 105 ? 3 : roll > 70 ? 2 : roll > 35 ? 1 : 0) as Rarity;
      const g = makeGear(slots[Math.floor(Math.random() * slots.length)], rarity);
      giveGear(p, g);
      toast(`Found ${g.name}`, "loot");
    }
    addXp(20 + lvl * 4);
    this.autosave = 1;
  }

  private talkTo(npc: string, name: string) {
    const p = game.profile;
    // 1. active quest step
    for (const id of Object.keys(p.quests)) {
      const st = activeStep(id);
      if (st?.type === "talk" && st.target === npc) return this.talk(st.lines ?? [{ who: name, text: "..." }], () => questEvent("talk", npc));
    }
    // 2. offer a new quest
    const offer = QUESTS.find((q) => q.giver === npc && !p.quests[q.id] && (!q.requires || p.quests[q.requires]?.done));
    if (offer) return this.talk([{ who: name, text: offer.summary }, { who: name, text: `${offer.steps[0].text}. Will you help?` }], () => startQuest(offer.id));
    const lines = AMBIENT[npc] ?? ["Safe travels."];
    this.talk([{ who: name, text: lines[Math.floor(Math.random() * lines.length)] }]);
  }

  private interactionFor(b: Built): { label: string; act: () => void; range: number } | null {
    const poi = b.poi;
    const p = game.profile;
    const questStep = Object.keys(p.quests).some((q) => activeStep(q)?.type === "interact" && activeStep(q)?.target === poi.id);
    switch (poi.kind) {
      case "waypoint":
        return { range: 7, label: "Waystone — save & fast travel", act: () => {
          p.checkpoint = { x: this.player.pos.x, z: this.player.pos.z, name: poi.name };
          this.save("Waystone");
          toast("Checkpoint set", "quest");
          this.openPanel("fasttravel");
        } };
      case "npc": return { range: 3.5, label: `Talk to ${poi.name}`, act: () => this.talkTo(poi.npc!, poi.name) };
      case "inn": return { range: 3.5, label: `${poi.name} — rest, cook, storage`, act: () => this.openPanel("inn") };
      case "blacksmith": return { range: 3.5, label: `${poi.name} — forge & upgrade`, act: () => this.openPanel("upgrade") };
      case "merchant": return { range: 3.5, label: `${poi.name} — trade`, act: () => this.openPanel("shop") };
      case "healer": return { range: 3.5, label: `${poi.name} — healing`, act: () => {
        this.player.hp = this.stats.maxHp;
        this.player.mp = this.stats.maxMana;
        audio.sfx("heal");
        this.talk([{ who: poi.name, text: "There. Good as new. Try to stay that way." }]);
      } };
      case "board": return { range: 3.5, label: "Quest Board", act: () => this.openPanel("board") };
      case "guild": return { range: 3.5, label: "Hunters' Guild — boss records", act: () => this.openPanel("bosses") };
      case "chest":
        return p.opened.includes(poi.id) ? null : { range: 2.6, label: "Open chest", act: () => this.openChest(poi.id, poi.region, b.flag) };
      case "climb":
        if (Math.abs(this.player.pos.y - (b.climb?.top ?? 0)) < 2 && !p.opened.includes(poi.id + "_chest")) return { range: 4, label: "Open lookout chest", act: () => this.openChest(poi.id + "_chest", poi.region, undefined, true) };
        return { range: 5.5, label: "Vine wall — hold W to climb", act: () => toast("Walk into the vines and hold W") };
      case "updraft": {
        const isle = b.platforms?.[0];
        if (isle && Math.hypot(this.player.pos.x - isle.x, this.player.pos.z - isle.z) < 3 && Math.abs(this.player.pos.y - isle.y) < 2 && !p.opened.includes(poi.id + "_chest"))
          return { range: 99, label: "Open sky chest", act: () => this.openChest(poi.id + "_chest", poi.region, undefined, true) };
        return null;
      }
      case "node_herb": case "node_ore": case "node_crystal": {
        if ((this.nodeCooldown.get(poi.id) ?? -999) + 180 > this.clock) return null;
        const item = poi.kind === "node_herb" ? "herb" : poi.kind === "node_ore" ? "ore" : "crystal";
        return { range: 2.8, label: poi.kind === "node_herb" ? "Gather Moonherb" : `Mine ${poi.name}`, act: () => {
          this.nodeCooldown.set(poi.id, this.clock);
          if (b.flag) b.flag.visible = false;
          this.player.action = { kind: "cast", t: 0, dur: 0.6 };
          audio.weapon(item === "herb" ? "dagger" : "heavy");
          this.vfx.burst(b.group.position.clone().setY(b.group.position.y + 0.7), item === "herb" ? 0x60ffb0 : 0xffd090, 20, 5, 0.2, 0.6);
          addItem(item, item === "crystal" ? 1 : 1 + (Math.random() < 0.5 ? 1 : 0));
        } };
      }
      case "fishing":
        return { range: 5, label: "Cast a fishing line", act: () => {
          this.fishing = { t: 0, bite: 2 + Math.random() * 5, spot: this.player.pos.clone() };
          useUI.setState({ fishing: "waiting" });
          audio.sfx("splash");
        } };
      case "lore":
        return { range: 2.8, label: "Read the tablet", act: () => {
          if (!p.opened.includes(poi.id)) {
            p.opened.push(poi.id);
            const next = LORE.findIndex((_, i) => !p.lore.includes(i));
            if (next >= 0) p.lore.push(next);
            addXp(30);
            if (!p.quests.h_lore) startQuest("h_lore");
            questEvent("collect", "lore_any", 0);
          }
          this.talk([{ who: "Lore Tablet", text: LORE[p.lore[p.lore.length - 1] ?? 0] }]);
        } };
      case "clue":
        return { range: 3, label: `Examine ${poi.name}`, act: () => {
          const def = BOSSES[poi.data!];
          const entry = bestiary(poi.data!);
          if (!p.opened.includes(poi.id)) {
            p.opened.push(poi.id);
            entry.clues++;
            addXp(25);
          }
          this.modes.onClue(poi.id);
          const text = poi.name === "Monster Tracks" ? `Huge tracks, still fresh. They lead toward ${def.habitat}.` : poi.name === "Hunter's Record" ? `"${def.name}: weak to ${ELEMENTS[def.weak].name}, shrugs off ${ELEMENTS[def.resist].name}. ${def.condition ?? "Study its wind-up before you commit."}"` : `The camp is wrecked. Scorch and claw marks suggest a ${def.tier.toLowerCase()} beast. ${def.lore}`;
          this.talk([{ who: poi.name, text }]);
        } };
      case "dungeon":
        return { range: 5, label: `Enter ${poi.name}`, act: () => window.dispatchEvent(new CustomEvent("eclipse:dungeon", { detail: poi.region })) };
      case "cave":
        return p.opened.includes(poi.id) ? null : { range: 5, label: "Search the cave hoard", act: () => this.openChest(poi.id, poi.region, undefined, true) };
      case "seal": case "ruin": case "portal": case "temple": case "shipwreck":
        if (questStep) return { range: 6, label: `Investigate ${poi.name}`, act: () => {
          const id = Object.keys(p.quests).find((q) => activeStep(q)?.type === "interact" && activeStep(q)?.target === poi.id);
          const st = id ? activeStep(id) : null;
          if (st) this.talk(st.lines ?? [], () => questEvent("interact", poi.id));
        } };
        if (poi.kind === "temple" && !p.opened.includes(poi.id)) return { range: 6, label: "Claim the temple offering", act: () => this.openChest(poi.id, poi.region, undefined, true) };
        return null;
      default: return null;
    }
  }

  private updateInteraction() {
    const pp = this.player.pos;
    let best: { label: string; act: () => void } | null = null;
    let bd = Infinity;
    if (this.open) {
      for (const b of this.world.structures) {
        const poi = b.poi;
        const d = Math.hypot(poi.x - pp.x, poi.z - pp.z);
        if ((poi.kind === "node_herb" || poi.kind === "node_ore" || poi.kind === "node_crystal") && b.flag && !b.flag.visible && (this.nodeCooldown.get(poi.id) ?? 0) + 180 < this.clock) b.flag.visible = true;
        if (d > 24) continue;
        this.visit(poi, d);
        const it = this.interactionFor(b);
        if (it && d < it.range && d < bd) {
          bd = d;
          best = it;
        }
      }
    }
    this.interactable = this.modes.interaction() ?? best;
    const prompt = this.fishing ? null : (this.interactable?.label ?? null);
    if (useUI.getState().prompt !== prompt) useUI.setState({ prompt });
  }

  private visit(poi: Poi, d: number) {
    const p = game.profile;
    const range = poi.kind === "village" ? 24 : poi.kind === "climb" ? 9 : 14;
    if (d > range) return;
    questEvent("reach", poi.id, 1);
    if (!["village", "ruin", "temple", "cave", "dungeon", "lair", "shipwreck", "waypoint", "portal", "seal", "climb"].includes(poi.kind)) return;
    if (poi.kind === "waypoint" && d > 10) return;
    if (p.discovered.includes(poi.id)) return;
    p.discovered.push(poi.id);
    addXp(40 + REGIONS[poi.region].level * 3);
    audio.sfx("pickup");
    if (poi.kind === "village") {
      banner(poi.name, "Settlement discovered");
      p.checkpoint = { x: poi.x, z: poi.z + 8, name: poi.name };
      this.autosave = 1;
    } else toast(`Discovered: ${poi.name}`, "quest");
    bump();
  }

  private updateFishing(dt: number) {
    const f = this.fishing;
    if (!f) return;
    f.t += dt;
    const biting = f.t > f.bite && f.t < f.bite + 1.1;
    const state = biting ? "bite" : "waiting";
    if (useUI.getState().fishing !== state) {
      useUI.setState({ fishing: state });
      if (biting) audio.sfx("bite");
    }
    const moved = f.spot.distanceTo(this.player.pos) > 1.5 || this.player.hp <= 0;
    const press = this.input.pressed("KeyE") || this.input.pressed("Mouse0");
    if (press && f.t > 0.4) {
      if (biting) {
        const r = Math.random() + this.stats.luck * 0.002;
        const region = this.world.region;
        const fish = r > 0.94 ? "fish_rare" : region === "tidemark" ? "fish_sea" : "fish_river";
        addItem(fish, 1);
        addXp(15);
        questEvent("fish", "fishing");
        audio.sfx("pickup");
      } else toast("Too early — the fish slipped away", "warn");
    }
    if (moved || (press && f.t > 0.4) || f.t > f.bite + 1.1) {
      if (!moved && f.t > f.bite + 1.1) toast("It got away", "warn");
      this.fishing = null;
      useUI.setState({ fishing: null });
    }
  }

  // ---------- main loop ----------
  get paused() {
    const s = useUI.getState();
    return !!(s.panel || s.dialogue || s.result || s.upgradeChoices);
  }

  private handleMenuKeys() {
    const s = useUI.getState();
    const i = this.input;
    if (this.cine) {
      if (i.pressed("Space") || i.pressed("Enter") || i.pressed("Escape")) {
        this.skipCinematic();
        i.clear();
      }
      return;
    }
    if (s.result || s.upgradeChoices) return;
    if (s.dialogue) {
      if (i.pressed("KeyE") || i.pressed("Space") || i.pressed("Enter") || i.pressed("Mouse0")) {
        this.advanceDialogue();
        i.clear();
      }
      return;
    }
    if (this.choiceOpen) return;
    if (i.pressed("Escape") || i.pressed("KeyP")) return this.openPanel(s.panel ? null : "pause");
    const keys: Record<string, PanelId> = { KeyI: "inventory", KeyK: "skills", KeyM: "map", KeyJ: "journal", KeyB: "bestiary" };
    for (const [k, panel] of Object.entries(keys)) if (i.pressed(k)) return this.openPanel(s.panel === panel ? null : panel);
  }

  update(realDt: number) {
    const dt = Math.min(realDt, 0.05);
    const input = this.input;
    this.handleMenuKeys();
    const ui = useUI.getState();
    this.stats = computeStats(game.profile);

    if (!this.paused) {
      let scale = 1;
      if (this.stop > 0) {
        this.stop -= dt;
        scale = 0.04;
      } else if (this.slow > 0) {
        this.slow -= dt;
        scale = this.slowScale;
      }
      const sdt = dt * scale;
      if (this.cine) this.updateCinematic(dt);
      else {
        this.clock += sdt;
        game.profile.playtime += dt;
        if (this.open) game.profile.time = (game.profile.time + sdt / 45) % 24;
        this.look();
        if (input.pressed("Tab") || input.pressed("Mouse1")) this.toggleLock();
        if (input.pressed("KeyE") && this.interactable && !this.fishing && this.player.hp > 0) this.interactable.act();
        this.updateFishing(sdt);
        if (!useUI.getState().panel && !useUI.getState().dialogue) this.player.update(sdt);
        this.physics.step();
        this.creatures.update(sdt);
        this.supplyQuestTargets(sdt);
        this.updateBosses(sdt);
        for (const d of this.dummies) d.update(sdt);
        this.combat.update(sdt);
        this.updateClones(sdt);
        this.modes.update(sdt);
        for (let i = this.anims.length - 1; i >= 0; i--) {
          const a = this.anims[i];
          if (!a) continue;
          a.t += sdt;
          a.fn(Math.min(1, a.t / a.dur), sdt);
          if (a.t >= a.dur) {
            this.anims.splice(i, 1);
            a.done?.();
          }
        }
        this.updateInteraction();
        // story cutscenes wait for a calm moment
        const next = this.cineQueue[0];
        if (next && !this.paused && this.player.hp > 0 && !this.bosses.some((b) => b.fighting)) {
          next.wait -= sdt;
          if (next.wait <= 0) {
            this.cineQueue.shift();
            this.cinematic(next.lines, this.player.pos.clone().setY(this.player.pos.y + 1), undefined, next.title, 11);
          }
        }
        if (this.deathTimer > 0) {
          this.deathTimer -= dt;
          if (this.deathTimer <= 0) this.showDefeat();
        }
        if (this.autosave > 0) {
          this.autosave -= dt;
          if (this.autosave <= 0) this.save("Autosave");
        }
      }
      this.vfx.update(sdt);
      this.world.update(sdt, this.player.pos, this.camera.position, this.open ? game.profile.time : 11);
    }
    this.world.stream(this.player.pos.x, this.player.pos.z, 1);
    this.world.streamPois(this.player.pos.x, this.player.pos.z, (b) => this.onPoiBuilt(b));
    this.updateCamera(dt);
    this.updateFloaters(dt);
    this.hudTimer -= dt;
    if (this.hudTimer <= 0) {
      this.hudTimer = 0.08;
      this.pushHud();
      this.updateAudio();
    }
    if (ui.panel) this.player.group.visible = true;
    input.endFrame();
  }

  private look() {
    const s = useUI.getState().settings.sensitivity * 0.0026;
    this.camYaw -= this.input.dx * s;
    this.camPitch = THREE.MathUtils.clamp(this.camPitch + this.input.dy * s, -0.45, 1.25);
    if (this.input.held("Comma")) this.camYaw += 0.035;
    if (this.input.held("Period")) this.camYaw -= 0.035;
    if (this.lock) {
      if (!this.lock.alive || this.lock.pos.distanceTo(this.player.pos) > 45) this.lock = null;
      else {
        const want = Math.atan2(this.lock.pos.x - this.player.pos.x, this.lock.pos.z - this.player.pos.z);
        const d = Math.atan2(Math.sin(want - this.camYaw), Math.cos(want - this.camYaw));
        this.camYaw += d * 0.12;
      }
    }
  }

  private toggleLock() {
    if (this.lock) this.lock = null;
    else {
      this.lock = this.lockOrNearest(32);
      if (!this.lock) toast("No target in range");
    }
  }

  private updateCamera(dt: number) {
    const p = this.player.pos;
    const boss = this.bosses.find((b) => b.fighting);
    const want = boss ? 9 + boss.def.size * 1.5 : this.player.mounted ? 8.5 : this.mode === "dungeon" ? 7.5 : 6.2;
    this.camDist += (want - this.camDist) * Math.min(1, dt * 3);
    if (this.cine) return;
    const head = new THREE.Vector3(p.x, p.y + 1.65, p.z);
    const pitch = this.mode === "dungeon" ? Math.max(this.camPitch, 0.65) : this.camPitch;
    const dir = new THREE.Vector3(-Math.sin(this.camYaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(this.camYaw) * Math.cos(pitch));
    let dist = this.camDist;
    for (let i = 1; i <= 8; i++) {
      const d = (this.camDist * i) / 8;
      const x = head.x + dir.x * d, z = head.z + dir.z * d;
      if (head.y + dir.y * d < height(x, z) + 0.35) {
        dist = Math.max(2, d - 0.6);
        break;
      }
    }
    const wall = this.physics.wallDistance(head.x, head.y, head.z, dir.x, dir.y, dir.z, dist);
    if (wall < dist) dist = Math.max(1.2, wall - 0.3);
    const pos = head.clone().addScaledVector(dir, dist);
    pos.y = Math.max(pos.y, height(pos.x, pos.z) + 0.5);
    this.camera.position.lerp(pos, 1 - Math.exp(-dt * 22));
    if (this.camera.position.distanceTo(pos) > 30) this.camera.position.copy(pos);
    const look = head.clone();
    if (this.lock) look.lerp(this.lock.pos.clone().setY(this.lock.pos.y + this.lock.height * 0.5), 0.3);
    this.camera.lookAt(look);
    if (useUI.getState().settings.shake && this.vfx.shake > 0) {
      const s = this.vfx.shake * this.vfx.shake * 0.55;
      this.camera.position.x += (Math.random() - 0.5) * s;
      this.camera.position.y += (Math.random() - 0.5) * s;
      this.camera.position.z += (Math.random() - 0.5) * s;
    }
    this.lockMarker.visible = !!this.lock;
    if (this.lock) {
      this.lockMarker.position.set(this.lock.pos.x, this.lock.pos.y + this.lock.height + 0.8, this.lock.pos.z);
      this.lockMarker.rotation.y += dt * 4;
    }
  }

  private updateCinematic(dt: number) {
    const c = this.cine!;
    c.t += dt;
    const dur = Math.max(2.8, c.lines[c.i].length * 0.05);
    const a = this.camYaw + Math.PI + c.i * 0.8 + c.t * 0.12;
    const r = c.radius - c.t * 0.3;
    const x = c.focus.x + Math.sin(a) * r, z = c.focus.z + Math.cos(a) * r;
    this.camera.position.set(x, Math.max(height(x, z) + 1.2, c.focus.y + r * 0.2), z);
    this.camera.lookAt(c.focus);
    for (const b of this.bosses) if (b.state === "intro") b.update(dt * 0.6);
    if (c.t > dur) {
      c.t = 0;
      c.i++;
      if (c.i >= c.lines.length) {
        this.cine = null;
        useUI.setState({ cinematic: null });
        for (const b of this.bosses) if (b.state === "intro") b.awaken(true);
        c.done?.();
      } else useUI.setState({ cinematic: { text: c.lines[c.i], title: c.title } });
    }
  }

  private updateFloaters(dt: number) {
    const w = this.layer.clientWidth, h = this.layer.clientHeight;
    const v = new THREE.Vector3();
    for (const f of this.floaters) {
      if (!f.active) continue;
      f.t += dt;
      v.copy(f.pos);
      v.y += f.t * 1.3;
      v.project(this.camera);
      if (f.t > 1.1 || v.z > 1) {
        f.el.style.display = "none";
        if (f.t > 1.1) f.active = false;
        continue;
      }
      f.el.style.display = "block";
      f.el.style.opacity = String(Math.min(1, (1.1 - f.t) * 3));
      f.el.style.transform = `translate(-50%,-50%) translate(${((v.x + 1) / 2) * w}px, ${((1 - v.y) / 2) * h}px) scale(${f.t < 0.12 ? 1.5 - f.t * 4 : 1})`;
    }
  }

  private questTarget(): { name: string; text: string; dist: number; angle: number | null; x?: number; z?: number } | null {
    const p = game.profile;
    let id = p.tracked;
    if (!p.quests[id] || p.quests[id].done) id = Object.keys(p.quests).find((q) => !p.quests[q].done && questById(q).kind === "main") ?? Object.keys(p.quests).find((q) => !p.quests[q].done) ?? "";
    const st = id ? activeStep(id) : null;
    if (!st) return null;
    let t: { x: number; z: number } | undefined;
    if (st.type === "talk") t = POIS.find((q) => q.npc === st.target);
    else if (st.type === "reach" || st.type === "interact") t = poiById(st.target);
    else if (st.type === "boss") t = POIS.find((q) => q.kind === "lair" && q.data === st.target);
    else if (st.type === "kill") {
      let best = Infinity;
      for (const c of this.creatures.list) {
        if (c.alive && c.def.id === st.target && c.pos.distanceTo(this.player.pos) < best) {
          best = c.pos.distanceTo(this.player.pos);
          t = { x: c.pos.x, z: c.pos.z };
        }
      }
      if (!t) {
        const region = (Object.values(REGIONS).find((r) => r.wildlife.includes(st.target)) ?? REGIONS.verdant);
        if (st.target === "hollowling") t = poiById("seal_first");
        else if (this.world.region !== region.id) t = region;
      }
    } else if (st.type === "fish") t = POIS.find((q) => q.kind === "fishing" && q.region === this.world.region);
    const q = questById(id);
    const count = st.count && st.count > 1 ? ` (${st.type === "collect" ? Math.min(st.count, st.target === "lore_any" ? p.lore.length : (p.inventory[st.target] ?? 0)) : p.quests[id].count}/${st.count})` : "";
    const dx = t ? t.x - this.player.pos.x : 0, dz = t ? t.z - this.player.pos.z : 0;
    return { name: q.name, text: st.text + count, dist: Math.round(Math.hypot(dx, dz)), angle: t ? Math.atan2(dx, dz) : null, x: t?.x, z: t?.z };
  }

  get questMarker() {
    return this.open ? this.questTarget() : null;
  }

  private pushHud() {
    const pl = this.player, p = game.profile, s = this.stats;
    const hh = Math.floor(p.time), mm = Math.floor((p.time % 1) * 60);
    if (this.open && this.world.region !== this.lastRegion) {
      if (this.lastRegion && !this.cine) banner(REGIONS[this.world.region].name, `Recommended level ${REGIONS[this.world.region].level}`);
      this.lastRegion = this.world.region;
    }
    const boss = this.bosses.find((b) => b.fighting && b.state !== "intro") ?? null;
    useUI.setState({
      hud: {
        hp: Math.max(0, pl.hp), maxHp: s.maxHp, mp: pl.mp, maxMp: s.maxMana, sta: pl.sta, maxSta: s.maxStamina, ult: pl.ult, breath: pl.breath,
        level: p.level, xp: p.xp, xpNext: xpForLevel(p.level), gold: p.gold, weapon: p.weapon, element: p.element, imbue: p.imbue,
        slots: p.abilitySlots.map((id) => ({ id, cd: id ? (pl.cooldowns[id] ?? 0) : 0, max: id ? ABILITIES[id].cooldown : 1 })),
        specialCd: pl.specialCd, combo: this.combat.combo, heading: this.camYaw, region: this.open ? REGIONS[this.world.region].name : this.modes.title, clock: `${hh.toString().padStart(2, "0")}:${mm.toString().padStart(2, "0")}`, weather: this.world.weather,
        potions: p.inventory.hp_potion ?? 0, mpotions: p.inventory.mp_potion ?? 0, locked: !!this.lock, mounted: pl.mounted, swimming: pl.swimming,
        quest: this.open ? this.questTarget() : null, objective: this.modes.objective(), charge: pl.charge,
      },
      boss: boss ? { name: boss.def.name, title: boss.def.title, tier: boss.def.tier, hp: Math.max(0, boss.hp), max: boss.maxHp, stagger: boss.staggerFraction, phase: `Phase ${boss.phase + 1}/${boss.def.phases.length} — ${boss.def.phases[boss.phase].title}`, enraged: boss.enraged, weak: `${ELEMENTS[boss.def.weak].name} weak · ${ELEMENTS[boss.resist!].name} resist`, known: (p.bestiary[boss.def.id]?.clues ?? 0) > 0 || (p.bestiary[boss.def.id]?.kills ?? 0) > 0 } : null,
    });
    // record encounters for the bestiary
    for (const c of this.creatures.list) if (c.alive && c.pos.distanceTo(pl.pos) < 22 && CREATURES[c.def.id]) {
      const b = bestiary(c.def.id);
      if (!b.seen) {
        b.seen = 1;
        toast(`Bestiary: ${c.def.name}`);
      }
    }
  }

  private updateAudio() {
    const boss = this.bosses.some((b) => b.fighting);
    const fight = this.creatures.list.some((c) => c.alive && c.aggroed && c.pos.distanceTo(this.player.pos) < 22 && c.def.temper !== "passive") || this.clock - this.lastHurt < 4;
    audio.setTheme(REGIONS[this.world.region].music);
    audio.setIntensity(boss ? 2 : fight ? 1 : 0);
    const w = this.world.weather;
    const water = this.player.swimming ? 1 : this.world.region === "tidemark" || Math.hypot(this.player.pos.x - 55, this.player.pos.z) < 60 ? 0.6 : 0.08;
    audio.ambience(w === "wind" || w === "snow" || w === "storm" || this.world.region === "celestial" ? 1 : 0.3, w === "rain" || w === "storm" ? 1 : 0, water);
  }

  get mapState() {
    return { x: this.player.pos.x, z: this.player.pos.z, yaw: this.player.yaw, creatures: this.creatures.list.filter((c) => c.alive && c.aggroed).map((c) => c.pos) };
  }

  newStatus() {
    return newStatus();
  }

  dispose() {
    onLevelUp.fn = null;
    questHooks.complete = null;
    questHooks.step = null;
    this.modes.dispose();
    for (const b of this.bosses) b.dispose();
    this.creatures.clear();
    this.combat.dispose();
    for (const c of this.clones) c.group.removeFromParent();
    this.player.dispose();
    this.world.dispose();
    this.vfx.dispose();
    this.vfx.group.removeFromParent();
    this.lockMarker.removeFromParent();
    this.lockMarker.geometry.dispose();
    (this.lockMarker.material as THREE.Material).dispose();
    this.input.dispose();
    this.physics.dispose();
    this.layer.innerHTML = "";
    audio.setIntensity(0);
    audio.ambience(0, 0, 0);
  }
}
