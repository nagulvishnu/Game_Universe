import * as THREE from "three";
import { hash2, hashString, makeRng } from "./core/random";
import { item, ITEMS } from "./data/items";
import { BOSSES, SPECIES, type Element } from "./data/species";
import { WILD_BOSSES, WILD_BY_ID, WILD_RESPAWN_DAYS, WILD_SIGHT_RANGE, type WildBoss } from "./data/wildBosses";
import { halvarLabel } from "./world/halvar";
import { subRegionAt, SUB_REGION_BY_ID } from "./world/regions";
import { Player } from "./entities/player";
import { Zephyr } from "./entities/zephyr";
import { cameraDelta, touchControlsEnabled, TOUCH_HELD, zoomDistance, type TouchAction } from "./input";
import { Effects } from "./render/fx";
import { uniforms } from "./render/geo";
import { Environment, weatherFor, type Weather } from "./render/sky";
import { houseDoor, settlementLayout, shopDoor, type Service, type ServiceType } from "./render/structures";
import { useGame, type Dialogue, type Hud } from "./store";
import { Audio, type Mood } from "./systems/audio";
import { ZEPHYR_SPECIALS, type ZephyrSpecialId } from "./systems/zephyr";
import { DungeonScene, type Gate, type Interactable } from "./systems/dungeonScene";
import { InteriorScene, type InteriorSpec, type InteriorTarget } from "./systems/interiorScene";
import { ELEMENT_COLOR, Monster, type MonsterContext, type Projectile, type SpawnOptions } from "./systems/monsters";
import { createSettlementNpcs, disposeNpc, rumour, updateNpc, type Npc } from "./systems/npcs";
import * as rules from "./systems/rules";
import type { GameData, Settings } from "./systems/rules";
import { saveSettings, saveSlot } from "./systems/save";
import { BIOMES } from "./world/biomes";
import { DUNGEON_SPECIES, ROOM, RUNE_NAMES } from "./world/dungeon";
import { LOCATION_BY_ID, LOCATIONS, type WorldLocation } from "./world/locations";
import { LIGHTHOUSE_DOOR } from "./world/plan";
import { QUALITY, WorldStreamer } from "./world/streaming";
import { biomeIndexAt, heightAt, islandsNear, slopeAt, WORLD_HALF } from "./world/terrain";
import { seasonAt } from "./world/seasons";
import { PROLOGUE, PROLOGUE_END } from "./data/story";

const SPAWN_CELL = 72;

/** Names and trim colours for the walk-in shops. */
const SHOP_NAME: Record<ServiceType, string> = { merchant: "Merchant's Shop", blacksmith: "Blacksmith's Forge", inn: "The Inn", guild: "Guild Hall", stable: "Stables", harbor: "Harbour", waystone: "Waystone" };
const SHOP_ACCENT: Record<ServiceType, number> = { merchant: 0xe8604c, blacksmith: 0x55606e, inn: 0x4d8fcb, guild: 0x8456b8, stable: 0x9a7240, harbor: 0x2f9c9a, waystone: 0x8ff0ff };
const DAY_SECONDS = 1200;
export const FOG_CELL = 500;
const STARTER: [string, number, number, number][] = [
  ["recon_scout", 40, 108, 1], ["recon_scout", -30, 120, 1], ["ridge_hunter", -108, 92, 2], ["ridge_hunter", -114, 100, 2], ["siege_crab", 118, 70, 3], ["nano_swarm", 80, 150, 3], ["tunnel_stinger", -70, 150, 2], ["recon_scout", 110, -40, 1],
];

export class Engine {
  renderer: THREE.WebGLRenderer;
  camera = new THREE.PerspectiveCamera(60, 1, 0.3, 16000);
  overworld = new THREE.Scene();
  streamer: WorldStreamer;
  env = new Environment();
  fx = new Effects();
  audio = new Audio();
  player: Player;
  zephyr: Zephyr;
  dungeon: DungeonScene | null = null;
  /** A house, shop or the lighthouse the player is inside. */
  interior: InteriorScene | null = null;
  private interiorHost: WorldLocation | null = null;
  monsters: Monster[] = [];
  npcs = new Map<string, Npc[]>();
  data: GameData;
  settings: Settings;
  context: MonsterContext;
  hitStop = 0;
  inCombat = false;
  paused = false;
  fps = 60;
  weatherOverride: Weather | null = null;
  private projectiles: Projectile[] = [];
  private raf = 0;
  private last = 0;
  private time = 0;
  private slowTick = 0;
  private hudTick = 0;
  private saveTick = 0;
  private spawned = new Set<string>();
  private cleared = new Map<string, number>();
  private returnPoint = new THREE.Vector3();
  private messageCooldown = 0;
  private menuMode = true;
  private headless = false;
  private wasPaused = false;
  private disposed = false;
  private cleanup: (() => void)[] = [];
  private talking: Npc | null = null;
  private bossNotice = new Set<string>();
  private wildAnchors = new Map<string, THREE.Vector3>();
  private lookPointers = new Map<number, { x: number; y: number }>();

  constructor(private canvas: HTMLCanvasElement, settings: Settings) {
    this.settings = settings;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.data = rules.newGame();
    this.streamer = new WorldStreamer(QUALITY[settings.quality]);
    this.streamer.isHarvested = (id) => (this.data.world.harvested[id] ?? 0) > this.data.playTime;
    this.player = new Player(this);
    this.zephyr = new Zephyr(this);
    this.overworld.add(this.streamer.root, this.env.group);
    this.overworld.fog = this.env.fog;
    this.player.attach(this.overworld);
    this.zephyr.attach(this.overworld);
    this.overworld.add(this.fx.group);
    this.env.onThunder = () => this.audio.play("thunder");
    this.context = {
      player: this.player.pos, playerAlive: true, playerCrouching: false, playerAirborne: false, noise: 0, night: false, weather: "sunny", fx: this.fx, monsters: this.monsters,
      groundAt: (x, z, y) => this.groundAt(x, z, y),
      depthAt: (x, z) => this.depthAt(x, z),
      resolve: (p, r) => this.resolve(p, r),
      hitPlayer: (d, from, el, kb) => this.player.takeHit(d, from, el, kb),
      shoot: (from, dir, speed, damage, element, friendly) => this.shoot(from, dir, speed, damage, element, friendly),
      summon: (id, x, z) => {
        const m = this.spawn(id, x, z, { level: Math.max(1, BOSSES.find((b) => b.summons === id)?.level ?? 5) });
        m.damage(0.001, this.player.pos, this.context, 0, 0);
      },
      sound: (sfx, pitch, at) => {
        const d = at.distanceTo(this.player.pos);
        if (d < 60) this.audio.play(sfx, pitch, 1 - d / 70);
      },
    };
    this.applySettings(settings, false);
    this.bindInput();
    this.enterMenu();
    this.last = performance.now();
    const loop = (now: number) => {
      if (this.disposed) return;
      this.raf = requestAnimationFrame(loop);
      const raw = Math.min(0.1, (now - this.last) / 1000);
      this.last = now;
      this.fps += (1 / Math.max(raw, 0.001) - this.fps) * 0.05;
      this.frame(Math.min(raw, 0.05));
    };
    this.raf = requestAnimationFrame(loop);
  }

  get scene() {
    return this.dungeon?.scene ?? this.interior?.scene ?? this.overworld;
  }

  /** Advance the simulation by fixed steps without drawing (automated play-testing). */
  step(seconds: number) {
    this.headless = true;
    for (let t = 0; t < seconds; t += 1 / 30) this.frame(1 / 30);
    this.headless = false;
  }

  /* ---------- lifecycle ---------- */

  enterMenu() {
    this.leaveDungeon(false);
    this.menuMode = true;
    this.clearActors();
    this.data = rules.newGame();
    this.player.setMount("none");
    this.zephyr.reset();
    this.player.teleport(0, 14);
    this.player.model.root.visible = false;
    this.streamer.update(0, 14, 0, true);
  }

  start(data: GameData) {
    this.leaveDungeon(false);
    this.clearActors();
    this.data = data;
    this.menuMode = false;
    this.cleared.clear();
    this.bossNotice.clear();
    this.wildAnchors.clear();
    const p = data.player;
    this.player.setMount("none");
    this.zephyr.reset();
    this.player.dead = 0;
    this.player.buffs = {};
    this.player.cooldowns = {};
    this.player.model.root.visible = true;
    this.streamer.update(p.x, p.z, this.time, true);
    // resume on the ground (or floating), never in mid-air after a flight
    this.player.teleport(p.x, p.z, Math.max(this.groundAt(p.x, p.z, p.y + 1), -1.15));
    this.player.yaw = p.yaw;
    this.player.camYaw = p.yaw + Math.PI;
    this.player.camPitch = 0.28;
    if (p.hp <= 0) p.hp = rules.derived(data).health;
    rules.syncQuestProgress(data);
    useGame.getState().bump();
    if (!data.world.introSeen) setTimeout(() => this.openStory(0), 800);
  }

  /** Shows one scene of the opening story. The last scene ends the intro and summons Zephyr. */
  openStory(index: number) {
    if (index >= PROLOGUE_END) {
      this.data.world.introSeen = true;
      this.closeDialogue();
      this.zephyr.summon();
      useGame.getState().toast("Zephyr is with you", "Your father's robot will follow you now.", "good");
      void this.save();
      return;
    }
    const scene = PROLOGUE[index];
    this.openDialogue({ name: scene.speaker, text: scene.text, options: [{ label: index === PROLOGUE_END - 1 ? "Begin" : "Continue", action: `story:${index + 1}` }] });
  }

  private clearActors() {
    this.monsters.forEach((m) => m.dispose());
    this.monsters.length = 0;
    this.spawned.clear();
    for (const list of this.npcs.values()) list.forEach(disposeNpc);
    this.npcs.clear();
    this.projectiles.forEach((p) => this.removeProjectile(p));
    this.projectiles = [];
    this.fx.clear();
  }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.cleanup.forEach((f) => f());
    this.clearActors();
    this.streamer.dispose();
    this.audio.dispose();
    this.renderer.dispose();
  }

  applySettings(settings: Settings, persist = true) {
    const changed = this.settings.quality !== settings.quality;
    if (this.settings.touchControls !== settings.touchControls) this.releasePointer();
    this.settings = settings;
    const q = QUALITY[settings.quality];
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, q.pixelRatio));
    this.renderer.shadowMap.enabled = q.shadow > 0;
    this.env.sun.castShadow = q.shadow > 0;
    if (q.shadow) {
      this.env.sun.shadow.mapSize.set(q.shadow, q.shadow);
      this.env.sun.shadow.map?.dispose();
      this.env.sun.shadow.map = null;
    }
    if (changed) this.streamer.setQuality(q);
    this.audio.setVolume(settings.volume, settings.music);
    this.resize();
    if (persist) void saveSettings(settings).catch(() => {});
  }

  resize() {
    const w = this.canvas.clientWidth || window.innerWidth, h = this.canvas.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  async save(silent = true) {
    if (this.menuMode) return;
    // saving underground resumes at the dungeon entrance
    const p = this.indoors() ? this.returnPoint : this.player.pos;
    Object.assign(this.data.player, { x: p.x, y: p.y, z: p.z, yaw: this.player.yaw });
    try {
      await saveSlot(useGame.getState().slot, this.data);
      if (!silent) useGame.getState().toast("Journey saved", `Slot ${useGame.getState().slot}`, "good");
    } catch (error) {
      useGame.getState().toast("Could not save", String(error), "warn");
    }
  }

  /* ---------- input ---------- */

  releasePointer() {
    if (document.pointerLockElement) document.exitPointerLock();
    this.player.keys.clear();
    this.player.mouseLeft = this.player.mouseRight = false;
    this.player.resetTouch();
    this.lookPointers.clear();
  }

  touchEnabled() {
    return touchControlsEnabled(this.settings.touchControls, window.matchMedia("(pointer: coarse), (max-width: 760px)").matches);
  }

  setTouchMove(x: number, y: number) {
    if (x === 0 && y === 0) this.player.touchMove = { x: 0, y: 0 };
    if (this.menuMode || useGame.getState().panel || useGame.getState().dialogue) return;
    const length = Math.hypot(x, y);
    if (!Number.isFinite(length)) return;
    this.player.touchMove = length > 1 ? { x: x / length, y: y / length } : { x, y };
  }

  touchAction(action: TouchAction, held = true) {
    if (this.menuMode || useGame.getState().panel || useGame.getState().dialogue) return;
    if (TOUCH_HELD.has(action)) {
      if (held) this.player.touchHeld.add(action);
      else this.player.touchHeld.delete(action);
    }
    if (!held) return;
    this.audio.unlock();
    if (action === "attack") this.player.startAttack(false);
    if (action === "heavy") this.player.startAttack(true);
    if (action === "dodge") this.player.startDodge();
    if (action === "jump") this.player.jump();
    if (action === "interact") this.interact();
    if (action === "potion") this.quickPotion();
    if (action === "crouch" && this.player.mount === "none") this.player.crouching = !this.player.crouching;
    if (action === "horse" || action === "griffin" || action === "boat") this.player.toggleMount(action);
    if (action === "zephyrSummon") this.player.summonPet();
    if (action === "zephyrMount") this.player.togglePetMount();
    if (action === "dive" && this.player.mount === "pet") this.player.landPet();
    const special = /^zephyr([1-3])$/.exec(action);
    if (special) this.zephyrSpecial(Number(special[1]) - 1);
    if (action.startsWith("skill")) this.player.useSkill(Number(action.slice(5)) - 1);
    if (action.startsWith("zephyr") || action === "jump" && this.player.mount === "pet") this.publishHud();
  }

  private lookTouch(dx: number, dy: number) {
    const delta = cameraDelta(dx, dy, this.settings.touchSensitivity);
    this.player.camYaw += delta.yaw;
    this.player.camPitch = Math.max(-0.55, Math.min(1.35, this.player.camPitch + delta.pitch));
  }

  private bindInput() {
    const listen = <K extends keyof WindowEventMap>(type: K, fn: (e: WindowEventMap[K]) => void, options?: AddEventListenerOptions) => {
      window.addEventListener(type, fn, options);
      this.cleanup.push(() => window.removeEventListener(type, fn, options));
    };
    listen("resize", () => this.resize());
    listen("keydown", (e) => {
      if (this.menuMode) return;
      const store = useGame.getState();
      const keys = this.settings.keys;
      if (["Tab", "Space", "ArrowUp", "ArrowDown"].includes(e.code)) e.preventDefault();
      if (e.code === "Escape") {
        if (e.repeat) return;
        if (store.dialogue) this.closeDialogue();
        else store.setPanel(store.panel ? null : "pause");
        return;
      }
      const panels: [string, Parameters<typeof store.setPanel>[0]][] = [["inventory", "inventory"], ["character", "character"], ["status", "character"], ["map", "map"], ["journal", "journal"], ["craft", "craft"], ["bestiary", "bestiary"], ["zephyr", "zephyr"]];
      const panel = panels.find(([action]) => keys[action] === e.code);
      const canDive = this.player.state === "swim" || this.player.mount === "griffin" || (this.player.mount === "pet" && this.player.petFlight !== "ground");
      if (panel && !(e.code === keys.dive && canDive && !store.panel && !store.dialogue) && !e.repeat) {
        this.audio.play("ui");
        store.setPanel(store.panel === panel[1] ? null : panel[1]);
        return;
      }
      if (store.panel || store.dialogue) return;
      this.audio.unlock();
      this.player.keys.add(e.code);
      if (e.repeat) return;
      const is = (a: string) => keys[a] === e.code;
      if (is("jump")) this.player.jump();
      if (is("dodge")) this.player.startDodge();
      if (is("heavy")) this.player.startAttack(true);
      if (is("interact")) this.interact();
      if (is("crouch") && this.player.mount === "none") this.player.crouching = !this.player.crouching;
      if (is("scope")) this.player.toggleScope();
      if (is("mount")) this.player.toggleMount("horse");
      if (is("fly")) this.player.toggleMount("griffin");
      if (is("boat")) this.player.toggleMount("boat");
      if (is("dive") && this.player.mount === "pet") this.player.landPet();
      if (is("zephyrSummon")) this.player.summonPet();
      if (is("zephyrMount")) this.player.togglePetMount();
      [0, 1, 2].forEach((i) => is(`zephyr${i + 1}`) && this.zephyrSpecial(i));
      if (is("zephyrSummon") || is("zephyrMount") || is("jump") && this.player.mount === "pet") this.publishHud();
      if (is("potion")) this.quickPotion();
      [0, 1, 2, 3].forEach((i) => is(`skill${i + 1}`) && this.player.useSkill(i));
    });
    listen("keyup", (e) => this.player.keys.delete(e.code));
    listen("blur", () => { this.releasePointer(); if (!this.menuMode && !useGame.getState().panel && !useGame.getState().dialogue) useGame.getState().setPanel("pause"); });
    let dragging = false;
    const down = (e: MouseEvent) => {
      if (this.menuMode) return;
      const store = useGame.getState();
      if (store.panel || store.dialogue) return;
      this.audio.unlock();
      dragging = true;
      if (document.pointerLockElement !== this.canvas) {
        // first click captures the mouse; dragging still rotates if capture is refused
        try { void Promise.resolve(this.canvas.requestPointerLock()).catch(() => {}); } catch { /* unsupported */ }
      }
      if (e.button === 0) { this.player.mouseLeft = true; this.player.startAttack(false); }
      if (e.button === 2) this.player.mouseRight = true;
    };
    this.canvas.addEventListener("mousedown", down);
    this.cleanup.push(() => this.canvas.removeEventListener("mousedown", down));
    listen("mouseup", (e) => {
      dragging = false;
      if (e.button === 0) this.player.mouseLeft = false;
      if (e.button === 2) this.player.mouseRight = false;
    });
    listen("mousemove", (e) => {
      if (this.menuMode || (document.pointerLockElement !== this.canvas && !dragging)) return;
      const s = 0.0024 * this.settings.sensitivity;
      this.player.camYaw -= e.movementX * s;
      this.player.camPitch = Math.max(-0.55, Math.min(1.35, this.player.camPitch + e.movementY * s));
    });
    const lookDistance = () => {
      const [a, b] = [...this.lookPointers.values()];
      return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
    };
    const touchDown = (e: PointerEvent) => {
      if (e.pointerType === "mouse" || this.menuMode || useGame.getState().panel || useGame.getState().dialogue || !this.touchEnabled()) return;
      e.preventDefault();
      this.audio.unlock();
      try { this.canvas.setPointerCapture(e.pointerId); } catch { /* synthetic pointer */ }
      this.lookPointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    };
    const touchMove = (e: PointerEvent) => {
      const previous = this.lookPointers.get(e.pointerId);
      if (!previous) return;
      e.preventDefault();
      const before = lookDistance();
      const dx = e.clientX - previous.x, dy = e.clientY - previous.y;
      this.lookPointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this.lookPointers.size > 1) {
        const after = lookDistance();
        if (before && after) this.player.camDistance = zoomDistance(this.player.camDistance, before, after);
      } else this.lookTouch(dx, dy);
    };
    const touchEnd = (e: PointerEvent) => { this.lookPointers.delete(e.pointerId); };
    this.canvas.addEventListener("pointerdown", touchDown);
    this.canvas.addEventListener("pointermove", touchMove);
    this.canvas.addEventListener("pointerup", touchEnd);
    this.canvas.addEventListener("pointercancel", touchEnd);
    this.canvas.addEventListener("lostpointercapture", touchEnd);
    this.cleanup.push(() => {
      this.canvas.removeEventListener("pointerdown", touchDown);
      this.canvas.removeEventListener("pointermove", touchMove);
      this.canvas.removeEventListener("pointerup", touchEnd);
      this.canvas.removeEventListener("pointercancel", touchEnd);
      this.canvas.removeEventListener("lostpointercapture", touchEnd);
    });
    listen("wheel", (e) => {
      if (this.menuMode || useGame.getState().panel) return;
      this.player.camDistance = Math.max(3, Math.min(16, this.player.camDistance + Math.sign(e.deltaY)));
    }, { passive: true });
    listen("contextmenu", (e) => e.preventDefault());
    listen("pagehide", () => void this.save());
    const hidden = () => { if (document.visibilityState === "hidden") { this.releasePointer(); if (!this.menuMode && !useGame.getState().panel && !useGame.getState().dialogue) useGame.getState().setPanel("pause"); void this.save(); } };
    document.addEventListener("visibilitychange", hidden);
    this.cleanup.push(() => document.removeEventListener("visibilitychange", hidden));
  }

  /* ---------- world queries ---------- */

  terrainOnly(x: number, z: number) {
    return heightAt(x, z);
  }

  /** True inside a dungeon, house, shop or the lighthouse: no streaming, spawns or sky. */
  private indoors() {
    return this.dungeon !== null || this.interior !== null;
  }

  groundAt(x: number, z: number, y: number): number {
    if (this.interior) return this.interior.floorAt(x, z);
    if (this.dungeon) return 0;
    let h = heightAt(x, z);
    for (const island of islandsNear(x, z, 80)) if (y > island.y - 3 && Math.hypot(x - island.x, z - island.z) < island.r) h = Math.max(h, island.y);
    return h;
  }

  depthAt(x: number, z: number) {
    return this.indoors() ? 0 : -heightAt(x, z);
  }

  resolve(pos: THREE.Vector3, radius: number): boolean {
    let hit = false;
    const indoor = this.dungeon ?? this.interior;
    const colliders = indoor ? indoor.colliders : this.streamer.collidersNear(pos.x, pos.z);
    const base = indoor ? 0 : null;
    for (const c of colliders) {
      // flying high above clears every obstacle
      if (base === null && pos.y > heightAt(c.x, c.z) + 14) continue;
      const dx = pos.x - c.x, dz = pos.z - c.z;
      if (c.hw !== undefined) {
        const cos = Math.cos(c.rot ?? 0), sin = Math.sin(c.rot ?? 0);
        let lx = dx * cos - dz * sin, lz = dx * sin + dz * cos;
        const px = c.hw + radius - Math.abs(lx), pz = c.hd! + radius - Math.abs(lz);
        if (px <= 0 || pz <= 0) continue;
        if (px < pz) lx += Math.sign(lx || 1) * px;
        else lz += Math.sign(lz || 1) * pz;
        pos.x = c.x + lx * cos + lz * sin;
        pos.z = c.z - lx * sin + lz * cos;
        hit = true;
      } else {
        const d = Math.hypot(dx, dz), min = c.r + radius;
        if (d < min && d > 0.0001) {
          pos.x = c.x + (dx / d) * min;
          pos.z = c.z + (dz / d) * min;
          hit = true;
        }
      }
    }
    if (!indoor) {
      pos.x = Math.max(-WORLD_HALF, Math.min(WORLD_HALF, pos.x));
      pos.z = Math.max(-WORLD_HALF, Math.min(WORLD_HALF, pos.z));
    }
    return hit;
  }

  blockedAt(p: THREE.Vector3) {
    const indoor = this.dungeon ?? this.interior;
    return !!indoor && p.y < 4.6 && indoor.colliders.some((c) => c.hw !== undefined && Math.abs(p.x - c.x) < c.hw! + 0.2 && Math.abs(p.z - c.z) < c.hd! + 0.2);
  }

  /** Creatures and the player occupy space: nobody stands inside anybody else. */
  private separateBodies() {
    const p = this.player.pos;
    for (let i = 0; i < this.monsters.length; i++) {
      const a = this.monsters[i];
      if (!a.alive) continue;
      const dx = a.pos.x - p.x, dz = a.pos.z - p.z;
      const d = Math.hypot(dx, dz) || 0.001;
      const min = a.radius * 0.75 + 0.55;
      if (d < min && Math.abs(a.pos.y - p.y) < a.model.height && this.player.dodge <= 0) {
        const push = min - d;
        // big beasts shove the player; small ones give way
        const share = a.species.scale > 2 ? 0 : 1;
        a.pos.x += (dx / d) * push * share;
        a.pos.z += (dz / d) * push * share;
        p.x -= (dx / d) * push * (1 - share);
        p.z -= (dz / d) * push * (1 - share);
      }
      for (let j = i + 1; j < this.monsters.length; j++) {
        const b = this.monsters[j];
        if (!b.alive) continue;
        const ex = b.pos.x - a.pos.x, ez = b.pos.z - a.pos.z;
        const gap = Math.hypot(ex, ez) || 0.001;
        const room = (a.radius + b.radius) * 0.7;
        if (gap >= room) continue;
        const push = (room - gap) / 2;
        a.pos.x -= (ex / gap) * push; a.pos.z -= (ez / gap) * push;
        b.pos.x += (ex / gap) * push; b.pos.z += (ez / gap) * push;
      }
    }
  }

  /* ---------- combat ---------- */

  bestTarget(from: THREE.Vector3, camYaw: number, range: number): Monster | null {
    const fx = -Math.sin(camYaw), fz = -Math.cos(camYaw);
    let best: Monster | null = null, score = Infinity;
    for (const m of this.monsters) {
      if (!m.alive) continue;
      const dx = m.pos.x - from.x, dz = m.pos.z - from.z;
      const d = Math.hypot(dx, dz) - m.radius;
      if (d > range) continue;
      const facing = (dx * fx + dz * fz) / (Math.hypot(dx, dz) || 1);
      if (facing < (d < 3 ? -0.3 : 0.75)) continue;
      const s = d * (2 - facing);
      if (s < score) { score = s; best = m; }
    }
    return best;
  }

  shoot(from: THREE.Vector3, dir: THREE.Vector3, speed: number, damage: number, element: Element, friendly: boolean, pierce = false) {
    const arrow = friendly && element === "physical";
    const geo = arrow ? new THREE.CylinderGeometry(0.035, 0.035, 1, 4).rotateX(Math.PI / 2) : pierce ? new THREE.TorusGeometry(1.2, 0.12, 4, 16, Math.PI).rotateX(Math.PI / 2) : new THREE.IcosahedronGeometry(friendly ? 0.25 : 0.4, 0);
    const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: arrow ? 0xf4e2b0 : pierce ? 0x9fe8ff : ELEMENT_COLOR[element] }));
    mesh.position.copy(from);
    mesh.lookAt(from.clone().add(dir));
    this.scene.add(mesh);
    this.projectiles.push({ pos: from.clone(), vel: dir.clone().multiplyScalar(speed), damage, element, friendly, life: arrow ? 2 : 1.6, mesh, pierce, hit: new Set() });
  }

  private removeProjectile(p: Projectile) {
    p.mesh.removeFromParent();
    p.mesh.geometry.dispose();
    (p.mesh.material as THREE.Material).dispose();
  }

  private updateProjectiles(dt: number) {
    this.projectiles = this.projectiles.filter((p) => {
      p.life -= dt;
      p.pos.addScaledVector(p.vel, dt);
      p.mesh.position.copy(p.pos);
      if (p.element !== "physical" && Math.random() < 0.6) this.fx.burst(p.pos, ELEMENT_COLOR[p.element], 1, 0.6, 0, 0.3);
      let gone = p.life <= 0 || p.pos.y < this.groundAt(p.pos.x, p.pos.z, p.pos.y) - 0.1 || this.blockedAt(p.pos);
      if (p.friendly) {
        for (const m of this.monsters) {
          if (gone || !m.alive || p.hit!.has(m)) continue;
          if (Math.hypot(m.pos.x - p.pos.x, m.pos.z - p.pos.z) < m.radius + (p.pierce ? 1.2 : 0.35) && p.pos.y > m.pos.y - 0.5 && p.pos.y < m.pos.y + m.model.height + 0.5) {
            p.hit!.add(m);
            this.player.strike(m, 1, p.pierce ? 30 : 12, 3, false, p.damage);
            if (!p.pierce) gone = true;
          }
        }
      } else if (Math.hypot(this.player.pos.x - p.pos.x, this.player.pos.z - p.pos.z) < 0.7 && Math.abs(p.pos.y - this.player.pos.y - 1) < 1.2) {
        this.player.takeHit(p.damage, p.pos.clone().addScaledVector(p.vel, -0.1), p.element, 3);
        gone = true;
      }
      if (gone) {
        this.fx.burst(p.pos, ELEMENT_COLOR[p.element], 10, 4);
        this.removeProjectile(p);
      }
      return !gone;
    });
  }

  spawn(id: string, x: number, z: number, options: SpawnOptions = {}) {
    const m = new Monster(id, x, z, this.groundAt(x, z, 9999), options);
    this.scene.add(m.model.root);
    this.monsters.push(m);
    return m;
  }

  onKill(m: Monster) {
    const data = this.data;
    const entry = (data.world.bestiary[m.species.id] ??= { seen: true, kills: 0 });
    entry.seen = true;
    entry.kills++;
    const luck = rules.derived(data).luck;
    const loot: [string, number][] = [];
    for (const drop of m.species.drops) if (m.boss || Math.random() < 0.55 + luck * 0.008) loot.push([drop, m.boss ? 1 : 1 + (Math.random() < 0.15 + m.elite * 0.3 ? 1 : 0)]);
    if (!m.boss && Math.random() < 0.06 + m.elite * 0.2) loot.push(["minor_potion", 1]);
    const gold = m.boss ? m.level * 40 : Math.round((1 + m.level) * (0.6 + Math.random()) * (1 + m.elite));
    for (const [id, n] of loot) rules.addItem(data, id, n);
    data.player.gold += m.species.temperament === "passive" ? 0 : gold;
    if (loot.length) useGame.getState().toast("Loot", loot.map(([id, n]) => `${item(id).name} ×${n}`).join(", "));
    this.award(rules.killXp(m.level, data.player.level, m.boss ? 14 : m.elite === 2 ? 8 : m.elite ? 3 : 1));
    rules.progressQuests(data, "kill", m.species.id);
    if (m.boss) {
      if (WILD_BY_ID.has(m.boss.id)) (data.world.wildFelled ??= {})[m.boss.id] = data.world.day;
      else if (!data.world.bosses.includes(m.boss.id)) data.world.bosses.push(m.boss.id);
      rules.progressQuests(data, "boss", m.boss.id, 0);
      useGame.getState().toast("LEGEND FELLED", `${m.boss.name}, ${m.boss.title}`, "level");
      this.audio.play("level");
      void this.save();
    }
    if (m.elite === 2 && this.dungeon) this.completeDungeon();
    if (m.spawnKey && !this.monsters.some((o) => o !== m && o.alive && o.spawnKey === m.spawnKey)) this.cleared.set(m.spawnKey, this.data.playTime + 420);
    this.checkQuests();
  }

  award(xp: number) {
    this.zephyr.gainXp(xp);
    const levels = rules.grantXp(this.data, xp);
    this.fx.number(this.player.pos.clone().setY(this.player.pos.y + 2.6), `+${xp} XP`, "#8ff0b0");
    if (levels) {
      this.audio.play("level");
      this.fx.burst(this.player.pos.clone().setY(this.player.pos.y + 1), 0xffe58a, 90, 6, -2, 1.4);
      this.fx.shockwave(this.player.pos, 6, 0.8, 0xffe58a);
      useGame.getState().toast(`Level ${this.data.player.level}!`, `+${levels * rules.POINTS_PER_LEVEL} attribute points (press C)`, "level");
    }
  }

  checkQuests() {
    rules.syncQuestProgress(this.data);
    const completed = rules.collectCompleted(this.data);
    if (completed.length) queueMicrotask(() => void this.save());
    for (const { quest, levels } of completed) {
      const r = quest.rewards;
      const extras = [...(r.items ?? []).map(([id, n]) => `${item(id).name} ×${n}`), r.unlock ? `${r.unlock} unlocked!` : ""].filter(Boolean).join(", ");
      useGame.getState().toast(`Quest complete: ${quest.name}`, `+${r.xp} XP, +${r.gold} gold${extras ? `, ${extras}` : ""}`, "good");
      this.audio.play("quest");
      if (levels) useGame.getState().toast(`Level ${this.data.player.level}!`, "Attribute points earned", "level");
    }
    useGame.getState().bump();
  }

  say(text: string) {
    if (this.messageCooldown > 0) return;
    this.messageCooldown = 1.5;
    useGame.getState().toast(text, undefined, "warn");
  }

  get isMenu() { return this.menuMode; }

  toast(title: string, text?: string, tone: "info" | "good" | "discover" | "level" | "warn" = "info") {
    useGame.getState().toast(title, text, tone);
  }

  /** Fires Zephyr's special in slot `index` (keys 5, 6, 7 by default). */
  zephyrSpecial(index: number) {
    const spec = ZEPHYR_SPECIALS[index];
    if (!spec || this.player.dead || useGame.getState().panel || useGame.getState().dialogue) return;
    const reason = this.zephyr.useSpecial(spec.id as ZephyrSpecialId);
    if (reason) this.say(reason);
    this.publishHud();
  }

  quickPotion() {
    const stack = this.data.inventory.find((s) => s.id === "potion") ?? this.data.inventory.find((s) => s.id === "minor_potion" || s.id === "cooked_meat");
    if (stack) this.consume(stack.uid);
    else this.say("No healing items");
  }

  consume(uid: string) {
    const stack = this.data.inventory.find((s) => s.uid === uid);
    if (!stack) return;
    const effect = item(stack.id).effect;
    if (!effect) return;
    const d = this.player.stats, p = this.data.player;
    p.hp = Math.min(d.health, p.hp + (effect.heal ?? 0));
    p.mp = Math.min(d.mana, p.mp + (effect.mana ?? 0));
    p.sp = Math.min(d.stamina, p.sp + (effect.stamina ?? 0));
    if (effect.buff) this.player.buffs[effect.buff] = effect.seconds ?? 60;
    if (effect.blast) {
      const b = effect.blast;
      for (const m of this.monsters) if (m.alive && m.pos.distanceTo(this.player.pos) <= b.radius) m.damage(b.damage, this.player.pos, this.context, 0, 2);
      this.fx.shockwave(this.player.pos.clone(), b.radius, 0.8, 0xffb36b);
    }
    rules.removeItem(this.data, stack.id, 1);
    this.audio.play("heal");
    this.fx.burst(this.player.pos.clone().setY(this.player.pos.y + 1), 0x9dffb0, 30, 2, -3, 0.9);
    useGame.getState().bump();
  }

  /* ---------- interaction ---------- */

  private near(): { prompt: string; run: () => void } | null {
    const p = this.player.pos;
    const flat = (x: number, z: number) => Math.hypot(x - p.x, z - p.z);
    if (this.interior) {
      const host = this.interiorHost;
      const t: InteriorTarget | undefined = this.interior.targets.find((i) => flat(i.x, i.z) < 2.2);
      if (!t) return null;
      if (t.kind === "exit") return { prompt: t.label, run: () => this.leaveInterior() };
      if (t.kind === "counter" && host) return this.service(host, { type: t.service as ServiceType, x: 0, z: 0 });
      if (t.kind === "look") return { prompt: t.label, run: () => this.openDialogue({ name: this.interior!.spec.name, text: t.text ?? "", options: [{ label: "Close", action: "close" }] }) };
      return null;
    }
    if (this.dungeon) {
      const d = this.dungeon;
      const target = d.interactables.find((i) => flat(i.x, i.z) < (i.kind === "exit" ? 2.4 : 2.2) && !(i.kind === "chest" && this.data.world.opened.includes(i.id)));
      if (target) return { prompt: target.label, run: () => this.useDungeonObject(target) };
      const gate = d.gates.find((g) => !g.open && flat(g.x, g.z) < 3.4);
      if (gate) return { prompt: gate.kind === "locked" ? "Unlock the great door" : gate.kind === "sealed" ? "Examine the sealed door" : "Examine the cracked wall", run: () => this.useGate(gate) };
      return null;
    }
    for (const list of this.npcs.values())
      for (const n of list) if (!n.indoors && flat(n.pos.x, n.pos.z) < 2.8) return { prompt: `Talk to ${n.name}`, run: () => this.talk(n) };
    for (const loc of LOCATIONS) {
      if (Math.abs(loc.x - p.x) > 200 || Math.abs(loc.z - p.z) > 200) continue;
      if (loc.landmark === "lighthouse" && flat(loc.x + LIGHTHOUSE_DOOR.x, loc.z + LIGHTHOUSE_DOOR.z) < 3.2) {
        const door: [number, number] = [loc.x + LIGHTHOUSE_DOOR.x, loc.z + LIGHTHOUSE_DOOR.z];
        return { prompt: "Climb inside the lighthouse", run: () => this.enterInterior(loc, { kind: "lighthouse", name: loc.name, seed: hashString(loc.id), wall: 0xd9d4c8, accent: 0xe8bd55 }, door) };
      }
      if (loc.kind === "dungeon" && flat(loc.x, loc.z + 1) < 4.5) return { prompt: `Enter ${loc.name}`, run: () => this.enterDungeon(loc) };
      if (loc.kind !== "city" && loc.kind !== "village") continue;
      const layout = settlementLayout(loc);
      for (const s of layout.services) {
        if (s.type === "waystone" || s.type === "harbor") {
          if (flat(loc.x + s.x, loc.z + s.z) < (s.type === "waystone" ? 4 : 4.2)) return this.service(loc, s);
        } else {
          // shops are walk-in: the counter is inside
          const [dx, dz] = shopDoor(s);
          if (flat(loc.x + dx, loc.z + dz) < 2.4) {
            const spec: InteriorSpec = { kind: "shop", name: SHOP_NAME[s.type], seed: hashString(loc.id + s.type), wall: 0xd9c49a, accent: SHOP_ACCENT[s.type], service: s.type };
            return { prompt: `Enter the ${SHOP_NAME[s.type].toLowerCase()}`, run: () => this.enterInterior(loc, spec, [loc.x + dx, loc.z + dz]) };
          }
        }
      }
      for (let i = 0; i < layout.houses.length; i++) {
        const [dx, dz] = houseDoor(layout.houses[i]);
        if (flat(loc.x + dx, loc.z + dz) < 2.2) {
          const spec: InteriorSpec = { kind: "house", name: `${loc.name} House`, seed: hashString(loc.id) + i, wall: 0xd9c49a, accent: 0x7a5a8a };
          return { prompt: "Enter the house", run: () => this.enterInterior(loc, spec, [loc.x + dx, loc.z + dz]) };
        }
      }
    }
    const node = this.streamer.nearestNode(p.x, p.z, 2.4);
    if (node && Math.abs(node.y - p.y) < 3) {
      return {
        prompt: `Gather ${item(node.item).name}`,
        run: () => {
          node.mesh.visible = false;
          this.data.world.harvested[node.id] = this.data.playTime + 600;
          const n = 1 + (Math.random() < rules.derived(this.data).luck * 0.02 ? 1 : 0);
          rules.addItem(this.data, node.item, n);
          this.player.interactAnimation("interact", 0.55);
          this.audio.play("pickup");
          this.fx.burst(node.mesh.position.clone().setY(node.y + 0.7), 0xfff0a0, 16, 3);
          useGame.getState().toast("Gathered", `${item(node.item).name} ×${n}`);
          rules.progressQuests(this.data, "collect", node.item, 0);
          this.checkQuests();
        },
      };
    }
    return null;
  }

  private service(loc: WorldLocation, s: Service) {
    const store = useGame.getState();
    const open = this.data.world.hour >= 7 && this.data.world.hour < 21;
    const label: Record<Service["type"], string> = { waystone: "Attune to the waystone", merchant: "Browse the market", blacksmith: "Use the forge", inn: "Rest at the inn", guild: "Read the guild board", stable: "Visit the stable", harbor: "Visit the harbour" };
    return {
      prompt: label[s.type],
      run: () => {
        this.audio.play("ui");
        if (s.type === "waystone") {
          if (!this.data.world.waystones.includes(loc.id)) {
            this.data.world.waystones.push(loc.id);
            store.toast("Waystone attuned", `You can now travel to ${loc.name}`, "good");
          }
          store.setPanel("travel");
        } else if (s.type === "inn") {
          this.openDialogue({ name: "Inn", text: "A warm bed for 10 gold. When shall we wake you?", options: [{ label: "Sleep until morning (07:00)", action: "rest:7" }, { label: "Rest until dusk (19:00)", action: "rest:19" }, { label: "Not now", action: "close" }] });
        } else if (!open && s.type !== "guild") {
          this.say("Closed for the night. Open 07:00 to 21:00.");
        } else if (s.type === "merchant") store.setPanel("shop");
        else if (s.type === "blacksmith") store.setPanel("smith");
        else if (s.type === "guild") this.guildBoard(loc);
        else {
          const kind = s.type === "stable" ? "horse" : "boat";
          const price = kind === "horse" ? 900 : 700;
          const owned = this.data.world.unlocks.includes(kind);
          this.openDialogue({
            name: s.type === "stable" ? "Stable" : "Harbour",
            text: owned ? `Your ${kind} is well cared for. Press ${kind === "horse" ? "R" : "B"} to use it.` : `A sturdy ${kind} of your own costs ${price} gold.`,
            options: owned ? [{ label: "Farewell", action: "close" }] : [{ label: `Buy a ${kind} (${price} gold)`, action: `buy:${kind}:${price}` }, { label: "Maybe later", action: "close" }],
          });
        }
      },
    };
  }

  private guildBoard(loc: WorldLocation) {
    const data = this.data;
    // the courier objective ends at the Relay Haven guild
    rules.progressQuests(data, "deliver", `${loc.id}:guild`);
    this.checkQuests();
    const level = data.player.level;
    const local = SPECIES.filter((s) => s.biomes.includes(loc.biome) && s.level <= level + 5 && s.temperament !== "passive" && !s.rare);
    const pool = local.length ? local : SPECIES.filter((s) => s.biomes.includes(loc.biome)).slice(0, 3);
    const rng = makeRng(hashString(loc.id) + data.world.day);
    const prey = pool[Math.floor(rng() * pool.length)];
    const hunt = `hunt|${prey.id}|${3 + Math.floor(rng() * 3)}|${prey.level}`;
    const drop = prey.drops[0];
    const supply = `gather|${drop}|${4 + Math.floor(rng() * 3)}|${prey.level}`;
    const options = [hunt, supply]
      .filter((id) => !data.quests.active.some((a) => a.id === id))
      .map((id) => { const q = rules.questDef(id)!; return { label: `${q.name} ×${q.objectives[0].count} (${q.rewards.gold} gold, ${q.rewards.xp} XP)`, action: `accept:${id}` }; });
    this.openDialogue({ name: `${loc.name} Guild`, text: options.length ? "Fresh contracts on the board. Payment on completion." : "You already hold every contract posted today.", options: [...options, { label: "Leave", action: "close" }] });
  }

  openDialogue(dialogue: Dialogue) {
    this.releasePointer();
    useGame.setState({ dialogue, panel: null });
  }

  closeDialogue() {
    this.talking = null;
    useGame.setState({ dialogue: null });
  }

  talk(n: Npc) {
    this.talking = n;
    n.talking = 30;
    this.audio.play("ui");
    const data = this.data;
    const offers = rules.availableQuests(data, n.role);
    const activeHere = data.quests.active.filter((a) => rules.questDef(a.id)?.giver === n.role);
    rules.progressQuests(data, "talk", n.role);
    this.checkQuests();
    const stillOffered = rules.availableQuests(data, n.role);
    const greetings: Record<string, string> = {
      elder: "The world is far larger than our little valley, child. Walk it with open eyes.",
      smith: "Good steel wants good ore. Bring me some and I'll make it sing.",
      herbalist: "Sunleaf by day, glowcap by night. The land provides if you look.",
      fisher: "The western sea has islands no chart remembers.",
      guard: "Stay on your guard past the fences.",
      merchant: "Fine wares! Well... wares.",
      inn: "You look like you could use a soft bed.",
      guild: "Contracts are posted on the board.",
      citizen: data.world.hour < 11 ? "Lovely morning for it." : data.world.hour > 19 ? "Best be indoors soon." : "Good day, traveller.",
    };
    let text = n.line ?? greetings[n.role] ?? "Hello there.";
    if (this.context.weather === "rain" || this.context.weather === "storm") text = "Dreadful weather! " + text;
    if (stillOffered.length) text = stillOffered[0].summary;
    else if (activeHere.length && offers.length === 0) text = "How goes the task? Come back when it's done.";
    const options = stillOffered.map((q) => ({ label: `Accept: ${q.name}`, action: `accept:${q.id}` }));
    options.push({ label: "Heard any rumours?", action: "rumour" });
    if (n.role === "merchant") options.push({ label: "Show me your goods", action: "panel:shop" });
    if (n.role === "smith" || n.role === "blacksmith") options.push({ label: "Open the forge", action: "panel:smith" });
    options.push({ label: "Farewell", action: "close" });
    this.openDialogue({ name: n.name, text, options });
  }

  choose(action: string) {
    const data = this.data;
    const [kind, a, b] = action.split(":");
    const store = useGame.getState();
    this.audio.play("ui");
    if (kind === "close") return this.closeDialogue();
    if (kind === "story") return this.openStory(Number(a));
    if (kind === "panel") return store.setPanel(a as "shop" | "smith");
    if (kind === "accept") {
      const id = action.slice(7);
      rules.acceptQuest(data, id);
      store.toast("Quest accepted", rules.questDef(id)!.name, "good");
      this.closeDialogue();
      return this.checkQuests();
    }
    if (kind === "rumour") {
      const n = this.talking;
      if (!n) return this.closeDialogue();
      const r = rumour(n.loc, data.world.discovered, Math.floor(Math.random() * 1000));
      if (r.target && !data.world.markers.some((m) => m.x === r.target!.x && m.z === r.target!.z)) data.world.markers.push({ x: r.target.x, z: r.target.z, label: `Rumour: ${r.target.name}` });
      return this.openDialogue({ name: n.name, text: `${r.text}${r.target ? " I've marked it on your map." : ""}`, options: [{ label: "Tell me another", action: "rumour" }, { label: "Thank you", action: "close" }] });
    }
    if (kind === "rest") {
      if (data.player.gold < 10) return this.openDialogue({ name: "Inn", text: "Come back when your purse is heavier.", options: [{ label: "Leave", action: "close" }] });
      data.player.gold -= 10;
      const hour = Number(a);
      if (hour <= data.world.hour) data.world.day++;
      data.world.hour = hour;
      const d = rules.derived(data);
      Object.assign(data.player, { hp: d.health, mp: d.mana, sp: d.stamina });
      this.closeDialogue();
      store.toast("Well rested", `It is now ${String(hour).padStart(2, "0")}:00`, "good");
      return void this.save();
    }
    if (kind === "buy") {
      const price = Number(b);
      if (data.player.gold < price) { this.say("Not enough gold"); return this.closeDialogue(); }
      data.player.gold -= price;
      data.world.unlocks.push(a);
      store.toast(`${a === "horse" ? "Horse" : "Boat"} unlocked`, `Press ${a === "horse" ? "R" : "B"} to use it`, "good");
      this.closeDialogue();
    }
  }

  /* ---------- dungeons ---------- */

  enterDungeon(loc: WorldLocation) {
    useGame.setState({ screen: "loading" });
    this.player.setMount("none");
    this.returnPoint.set(loc.x, this.groundAt(loc.x, loc.z + 5, loc.y), loc.z + 5);
    this.clearActors();
    this.dungeon = new DungeonScene(loc, new Set(this.data.world.opened));
    this.player.attach(this.dungeon.scene);
    this.dungeon.scene.add(this.fx.group);
    const [ex, ez] = this.dungeon.entry;
    this.player.teleport(ex, ez, 0);
    this.player.camYaw = 0;
    this.player.camPitch = 0.55;
    this.player.yaw = Math.PI;
    const layout = this.dungeon.layout;
    const pool = DUNGEON_SPECIES[layout.type];
    const rng = makeRng(hashString(loc.id) + 77);
    const done = this.data.world.dungeons.includes(loc.id);
    layout.rooms.forEach((room, i) => {
      const x = room.gx * ROOM, z = room.gz * ROOM;
      const add = (id: string, dx: number, dz: number, options: SpawnOptions = {}) => this.spawn(id, x + dx, z + dz, { level: layout.level, leash: ROOM * 0.9, ...options });
      if (room.kind === "fight") for (let k = 0; k < 2 + Math.floor(rng() * 2); k++) add(pool[Math.floor(rng() * 2)], (rng() - 0.5) * 9, (rng() - 0.5) * 9);
      if (room.kind === "trap" || room.kind === "vault" || (room.kind === "key" && i)) add(pool[0], 0, -5);
      if (room.kind === "miniboss") add(pool[2], 0, -2, { elite: 1, level: layout.level + 1 });
      if (room.kind === "boss" && !done) add(pool[loc.id === "mossroot" ? 2 : (hashString(loc.id) % 2) + 1], 0, -3, { elite: 2, level: layout.level + 1 });
    });
    setTimeout(() => {
      useGame.setState({ screen: "playing" });
      useGame.getState().toast(loc.name, `Level ${layout.level} ${layout.type}`, "discover");
    }, 350);
  }

  /* ---------- houses, shops and the lighthouse ---------- */

  enterInterior(host: WorldLocation, spec: InteriorSpec, door: [number, number]) {
    useGame.setState({ screen: "loading" });
    this.player.setMount("none");
    this.returnPoint.set(door[0], this.groundAt(door[0], door[1], host.y), door[1]);
    this.clearActors();
    this.interiorHost = host;
    this.interior = new InteriorScene(spec);
    this.player.attach(this.interior.scene);
    this.interior.scene.add(this.fx.group);
    const [ex, ez] = this.interior.entry;
    this.player.teleport(ex, ez, 0);
    this.player.camYaw = 0;
    this.player.camPitch = 0.45;
    this.player.yaw = Math.PI;
    setTimeout(() => {
      useGame.setState({ screen: "playing" });
      useGame.getState().toast(spec.name, spec.kind === "lighthouse" ? "Climb the ramp to the gallery" : "Step inside", "discover");
    }, 350);
  }

  leaveInterior() {
    if (!this.interior) return;
    this.clearActors();
    this.player.attach(this.overworld);
    this.overworld.add(this.fx.group);
    this.interior.dispose();
    this.interior = null;
    this.interiorHost = null;
    this.player.teleport(this.returnPoint.x, this.returnPoint.z);
    this.player.camPitch = 0.28;
    this.streamer.update(this.returnPoint.x, this.returnPoint.z, this.time, true);
    void this.save();
  }

  leaveDungeon(restore = true) {
    if (!this.dungeon) return;
    this.clearActors();
    this.player.attach(this.overworld);
    this.overworld.add(this.fx.group);
    this.dungeon.dispose();
    this.dungeon = null;
    if (restore) {
      this.player.teleport(this.returnPoint.x, this.returnPoint.z);
      this.player.camPitch = 0.28;
      this.streamer.update(this.returnPoint.x, this.returnPoint.z, this.time, true);
      void this.save();
    }
  }

  private completeDungeon() {
    const d = this.dungeon!;
    const id = d.loc.id;
    if (!this.data.world.dungeons.includes(id)) this.data.world.dungeons.push(id);
    const lv = d.layout.level;
    const rewards: [string, number][] = [[lv > 24 ? "starsilver" : lv > 12 ? "silver_ore" : "iron_ore", 3], [lv > 12 ? "potion" : "minor_potion", 2]];
    if (lv >= 7) rewards.push([(["iron_helm", "iron_gauntlets", "iron_greaves", "silver_sword", "chitin_plate", "wyvern_spear"])[hashString(id) % (lv > 16 ? 6 : 3)], 1]);
    for (const [i, n] of rewards) rules.addItem(this.data, i, n);
    this.data.player.gold += 80 + lv * 25;
    useGame.getState().toast("Dungeon cleared!", rewards.map(([i, n]) => `${item(i).name} ×${n}`).join(", "), "good");
    this.audio.play("chest");
    this.award(150 + lv * 60);
    rules.progressQuests(this.data, "dungeon", id, 0);
    void this.save();
  }

  private useGate(gate: Gate) {
    const d = this.dungeon!;
    if (gate.kind === "locked") {
      if (!this.data.world.opened.includes(`${d.loc.id}:${d.layout.keyRoom}:key`)) return this.say("Locked. A key must be somewhere nearby.");
      d.openGate(gate);
      this.audio.play("chest");
      useGame.getState().toast("The great door grinds open", undefined, "good");
    } else if (gate.kind === "sealed") this.say("Sealed by magic. Four rune stones stand nearby...");
    else this.say("The stone here is weak. A good strike might break it.");
  }

  hitDungeonWalls(pos: THREE.Vector3, forward: THREE.Vector3, reach: number) {
    if (!this.dungeon) return;
    for (const gate of this.dungeon.gates) {
      if (gate.kind !== "cracked" || gate.open) continue;
      const dx = gate.x - pos.x, dz = gate.z - pos.z, d = Math.hypot(dx, dz);
      if (d < reach + 1.5 && (dx * forward.x + dz * forward.z) / (d || 1) > 0.4) {
        this.dungeon.openGate(gate);
        this.fx.burst(new THREE.Vector3(gate.x, 2, gate.z), 0xcbb894, 80, 8, 14, 1);
        this.audio.play("crit", 0.5);
        useGame.getState().toast("A hidden passage!", "The cracked wall crumbles away", "discover");
        this.award(40 + this.dungeon.layout.level * 8);
      }
    }
  }

  private useDungeonObject(target: Interactable) {
    const d = this.dungeon!;
    if (target.kind === "exit") return this.leaveDungeon();
    if (target.kind === "mural") {
      return this.openDialogue({ name: "Faded mural", text: `Painted figures kneel in turn before four symbols: ${d.layout.runeOrder.map((r) => RUNE_NAMES[r]).join(", then the ")}.`, options: [{ label: "Remember it", action: "close" }] });
    }
    if (target.kind === "rune") {
      const result = d.touchRune(target.rune!);
      this.audio.play(result === "reset" ? "hurt" : "magic", 0.8 + target.rune! * 0.2);
      if (result === "solved") {
        useGame.getState().toast("Puzzle solved", "A seal breaks somewhere close", "discover");
        this.award(80 + d.layout.level * 12);
      } else if (result === "reset") this.say("The stones go dark. That was not the order.");
      return;
    }
    if (target.kind === "chest") {
      this.data.world.opened.push(target.id);
      (target.object as THREE.Object3D).rotation.x = -1.2;
      target.object!.position.set(0, 0.9, -0.5);
      this.player.interactAnimation("interact", 0.6);
      this.audio.play("chest");
      this.fx.burst(new THREE.Vector3(target.x, 1.2, target.z), 0xffe58a, 40, 4, 5, 1);
      const lv = d.layout.level;
      const gold = (target.loot === "key" ? 20 : 70) + lv * (target.loot === "key" ? 4 : 14);
      this.data.player.gold += gold;
      const items: [string, number][] =
        target.loot === "vault" ? [[lv > 20 ? "starsilver" : "mana_crystal", 3], ["potion", 2]]
        : target.loot === "secret" ? [[["lucky_charm", "fang_necklace", "star_helm", "sky_boots"][hashString(d.loc.id) % (lv > 20 ? 4 : 2)], 1], ["ether", 2]]
        : [["minor_potion", 2]];
      for (const [i, n] of items) rules.addItem(this.data, i, n);
      useGame.getState().toast(target.loot === "key" ? "Found the old key!" : "Treasure!", `${gold} gold, ${items.map(([i, n]) => `${ITEMS.get(i)!.name} ×${n}`).join(", ")}`, "good");
      this.checkQuests();
    }
  }

  interact() {
    if (!this.player.dead) this.near()?.run();
  }

  /* ---------- travel ---------- */

  travel(id: string) {
    const loc = LOCATION_BY_ID.get(id);
    if (!loc || !this.data.world.waystones.includes(id)) return;
    if (this.inCombat) return this.say("You cannot travel during combat");
    this.leaveDungeon(false);
    useGame.setState({ screen: "loading", panel: null });
    setTimeout(() => {
      this.clearActors();
      this.player.setMount("none");
      const dist = Math.hypot(loc.x - this.player.pos.x, loc.z - this.player.pos.z);
      this.data.world.hour = (this.data.world.hour + Math.min(8, dist / 3000)) % 24;
      this.streamer.update(loc.x, loc.z + 7, this.time, true);
      this.player.teleport(loc.x, loc.z + 7);
      useGame.setState({ screen: "playing" });
      void this.save();
    }, 60);
  }

  respawn() {
    const data = this.data;
    const p = this.player.pos;
    let best = LOCATION_BY_ID.get("hearthvale")!;
    const from = this.indoors() ? this.returnPoint : p;
    for (const id of data.world.waystones) {
      const l = LOCATION_BY_ID.get(id)!;
      if (Math.hypot(l.x - from.x, l.z - from.z) < Math.hypot(best.x - from.x, best.z - from.z)) best = l;
    }
    const lost = Math.floor(data.player.gold * 0.1);
    data.player.gold -= lost;
    const d = rules.derived(data);
    Object.assign(data.player, { hp: d.health, mp: d.mana, sp: d.stamina });
    this.leaveDungeon(false);
    this.clearActors();
    this.streamer.update(best.x, best.z + 7, this.time, true);
    this.player.teleport(best.x, best.z + 7);
    useGame.getState().toast("You awaken", `${best.name}'s waystone called you back. Lost ${lost} gold.`, "warn");
    void this.save();
  }

  /* ---------- simulation ---------- */

  private updateSpawns() {
    if (this.indoors()) return;
    const p = this.player.pos;
    const night = this.context.night;
    // retire the distant and the dead
    for (let i = this.monsters.length - 1; i >= 0; i--) {
      const m = this.monsters[i];
      const far = Math.hypot(m.pos.x - p.x, m.pos.z - p.z) > (m.boss ? 230 : 190);
      if ((far && !m.engaged) || m.deadFor > 4) {
        if (m.spawnKey && m.alive) this.spawned.delete(m.spawnKey);
        m.dispose();
        this.monsters.splice(i, 1);
      }
    }
    const present = new Set(this.monsters.map((m) => m.spawnKey));
    for (const key of this.spawned) if (!present.has(key) && (this.cleared.get(key) ?? 0) < this.data.playTime) this.spawned.delete(key);

    for (const boss of BOSSES) {
      const lair = LOCATION_BY_ID.get(`lair-${boss.id}`)!;
      const d = Math.hypot(lair.x - p.x, lair.z - p.z);
      if (d > 140 || this.data.world.bosses.includes(boss.id) || this.monsters.some((m) => m.species.id === boss.id)) continue;
      const h = this.data.world.hour;
      const ready = !boss.condition || (boss.condition === "night" && night) || (boss.condition === "storm" && this.env.weather === "storm") || (boss.condition === "dawn" && h >= 5 && h < 9) || (boss.condition === "fourBosses" && this.data.world.bosses.length >= 4);
      if (ready) this.spawn(boss.id, lair.x, lair.z, { spawnKey: `boss:${boss.id}` });
      else if (d < 80 && !this.bossNotice.has(boss.id)) {
        this.bossNotice.add(boss.id);
        useGame.getState().toast("The lair lies silent", boss.conditionText, "discover");
      }
    }

    this.updateWildBosses(night);

    STARTER.forEach(([id, x, z, level], i) => {
      const key = `starter:${i}`;
      if (this.spawned.has(key) || (this.cleared.get(key) ?? 0) > this.data.playTime || Math.hypot(x - p.x, z - p.z) > 140) return;
      this.spawned.add(key);
      this.spawn(id, x, z, { level, spawnKey: key });
    });

    const cx = Math.floor(p.x / SPAWN_CELL), cz = Math.floor(p.z / SPAWN_CELL);
    for (let i = -2; i <= 2; i++)
      for (let j = -2; j <= 2; j++) {
        if (this.monsters.length >= 28) return;
        const gx = cx + i, gz = cz + j, key = `${gx},${gz}`;
        if (this.spawned.has(key) || (this.cleared.get(key) ?? 0) > this.data.playTime) continue;
        const rng = makeRng(Math.floor(hash2(gx, gz, 500) * 1e9) + (night ? 1 : 0));
        if (rng() > 0.45) continue;
        const x = (gx + 0.2 + rng() * 0.6) * SPAWN_CELL, z = (gz + 0.2 + rng() * 0.6) * SPAWN_CELL;
        const d = Math.hypot(x - p.x, z - p.z);
        if (d < 40 || d > 165) continue;
        if (LOCATIONS.some((l) => Math.abs(l.x - x) < 200 && Math.hypot(l.x - x, l.z - z) < l.radius + (l.kind === "village" || l.kind === "city" ? 45 : 15))) continue;
        const biome = BIOMES[biomeIndexAt(x, z)].id;
        const h = heightAt(x, z);
        const water = h < -3;
        const starterZone = Math.hypot(x, z) < 450;
        const rare = rng() < 0.07;
        const zone = subRegionAt(x, z, biome).id;
        const options = SPECIES.filter((s) => s.biomes.includes(biome) && (!s.zone || s.zone === zone) && !!s.aquatic === water && !!s.rare === rare && (night || s.active !== "night") && (!starterZone || s.level <= 4));
        if (!options.length || (!water && (h < 1 || slopeAt(x, z) > 0.8))) continue;
        const species = options[Math.floor(rng() * options.length)];
        const pack = species.rare || species.scale > 1.3 ? 1 : species.predator || species.temperament === "passive" ? 2 + Math.floor(rng() * 2) : 1 + Math.floor(rng() * 2);
        this.spawned.add(key);
        for (let k = 0; k < pack; k++) this.spawn(species.id, x + (k ? rng() * 8 - 4 : 0), z + (k ? rng() * 8 - 4 : 0), { level: species.level + Math.floor(rng() * 3), spawnKey: key });
      }
  }

  /** Where a wild boss roams: the sub-region seed, nudged to nearby dry land. */
  private wildAnchor(wb: WildBoss): THREE.Vector3 {
    const cached = this.wildAnchors.get(wb.id);
    if (cached) return cached;
    const region = SUB_REGION_BY_ID.get(wb.wild.region)!;
    let found = new THREE.Vector3(region.x, 0, region.z);
    search: for (let r = 0; r <= 500; r += 50) {
      for (let k = 0; k < (r === 0 ? 1 : 8); k++) {
        const a = (k / 8) * Math.PI * 2;
        const x = region.x + Math.cos(a) * r, z = region.z + Math.sin(a) * r;
        if (heightAt(x, z) >= 1 && slopeAt(x, z) < 0.6) { found = new THREE.Vector3(x, 0, z); break search; }
      }
    }
    this.wildAnchors.set(wb.id, found);
    return found;
  }

  /** Wild bosses roam their sub-region once the player is close and their conditions hold. */
  private updateWildBosses(night: boolean) {
    const p = this.player.pos;
    const day = this.data.world.day;
    const season = seasonAt(day, this.data.world.hour).id;
    for (const wb of WILD_BOSSES) {
      if (this.monsters.some((m) => m.species.id === wb.id)) continue;
      const anchor = this.wildAnchor(wb);
      if (Math.hypot(anchor.x - p.x, anchor.z - p.z) > WILD_SIGHT_RANGE) continue;
      const felled = this.data.world.wildFelled?.[wb.id];
      if (felled !== undefined && day - felled < WILD_RESPAWN_DAYS) continue;
      const w = wb.wild.when;
      const ready = this.data.player.level >= w.minLevel
        && (!w.hours || (w.hours === "night" ? night : !night))
        && (!w.weather || w.weather.includes(this.env.weather))
        && (!w.season || w.season.includes(season));
      if (ready) {
        this.spawn(wb.id, anchor.x, anchor.z, { home: anchor, leash: 150, level: wb.level });
        const place = SUB_REGION_BY_ID.get(wb.wild.region)?.name ?? "the wilds";
        useGame.getState().toast("Something stirs", `${wb.title} is roaming ${place}`, "discover");
      } else if (!this.bossNotice.has(wb.id)) {
        this.bossNotice.add(wb.id);
        useGame.getState().toast("Something restless", w.text, "discover");
      }
    }
  }

  private updateSettlements() {
    if (this.indoors()) return;
    const p = this.player.pos;
    for (const loc of LOCATIONS) {
      if (loc.kind !== "city" && loc.kind !== "village") continue;
      const d = Math.hypot(loc.x - p.x, loc.z - p.z);
      const list = this.npcs.get(loc.id);
      if (!list && d < loc.radius + 90) {
        const made = createSettlementNpcs(loc);
        made.forEach((n) => this.overworld.add(n.model.root));
        this.npcs.set(loc.id, made);
      } else if (list && d > loc.radius + 160) {
        list.forEach(disposeNpc);
        this.npcs.delete(loc.id);
      }
    }
  }

  private discover() {
    if (this.indoors()) return;
    const p = this.player.pos;
    const w = this.data.world;
    const fx = Math.floor(p.x / FOG_CELL), fz = Math.floor(p.z / FOG_CELL);
    const reach = p.y > 60 ? 2 : 1;
    for (let i = -reach; i <= reach; i++)
      for (let j = -reach; j <= reach; j++) {
        const key = `${fx + i},${fz + j}`;
        if (!w.explored.includes(key)) w.explored.push(key);
      }
    for (const loc of LOCATIONS) {
      if (w.discovered.includes(loc.id)) continue;
      const range = { city: 240, village: 130, landmark: 100, dungeon: 70, boss: 90 }[loc.kind];
      if (Math.hypot(loc.x - p.x, loc.z - p.z) > range) continue;
      w.discovered.push(loc.id);
      useGame.getState().toast(`Discovered: ${loc.name}`, loc.description, "discover");
      this.audio.play("quest");
      this.award({ city: 120, village: 60, landmark: 50, dungeon: 55, boss: 90 }[loc.kind]);
      rules.progressQuests(this.data, "discover", loc.id, 0);
      this.checkQuests();
    }
  }

  private trackedTarget(): { x: number; z: number; label: string } | null {
    const state = this.data.quests.active.find((a) => a.id === this.data.quests.tracked) ?? this.data.quests.active[0];
    if (!state) return null;
    const q = rules.questDef(state.id)!;
    const i = q.objectives.findIndex((o, k) => state.progress[k] < o.count);
    const o = q.objectives[i];
    if (!o) return null;
    let id: string | null = null;
    if (o.type === "discover" || o.type === "dungeon") id = o.target === "any" ? null : o.target;
    if (o.type === "boss" && o.target !== "any") id = `lair-${o.target}`;
    if (o.type === "deliver") id = o.target.split(":")[0];
    if (o.type === "talk") return { x: 0, z: 0, label: q.name };
    const loc = id ? LOCATION_BY_ID.get(id) : null;
    return loc ? { x: loc.x, z: loc.z, label: q.name } : null;
  }

  private publishHud() {
    const data = this.data, p = this.player, d = p.stats, pos = p.pos;
    const bearingTo = (x: number, z: number) => ((Math.atan2(x - pos.x, -(z - pos.z)) * 180) / Math.PI + 360) % 360;
    const marks: Hud["compass"] = [];
    const push = (x: number, z: number, label: string, kind: string) => marks.push({ bearing: bearingTo(x, z), distance: Math.round(Math.hypot(x - pos.x, z - pos.z)), label, kind });
    if (!this.dungeon) {
      for (const l of LOCATIONS) if (Math.hypot(l.x - pos.x, l.z - pos.z) < 900 && data.world.discovered.includes(l.id) && !(l.kind === "boss" && data.world.bosses.includes(l.bossId!))) push(l.x, l.z, l.name, l.kind);
      marks.sort((a, b) => a.distance - b.distance);
      marks.length = Math.min(marks.length, 5);
      const t = this.trackedTarget();
      if (t) push(t.x, t.z, t.label, "quest");
      for (const m of data.world.markers.slice(-4)) push(m.x, m.z, m.label, "marker");
    }
    const active = data.quests.active.find((a) => a.id === data.quests.tracked) ?? data.quests.active[0];
    const q = active ? rules.questDef(active.id) : null;
    const boss = this.monsters.find((m) => m.alive && (m.boss || m.elite === 2) && m.engaged);
    const target = p.target?.alive && !p.target.boss && p.target.elite < 2 && p.target.pos.distanceTo(pos) < 30 ? p.target : null;
    const place = this.interior ? this.interior.spec.name : this.dungeon ? this.dungeon.loc.name : LOCATIONS.find((l) => Math.abs(l.x - pos.x) < 200 && Math.hypot(l.x - pos.x, l.z - pos.z) < l.radius + 40)?.name ?? "The wilds";
    const h = data.world.hour;
    const hud: Hud = {
      hp: Math.ceil(data.player.hp), maxHp: d.health, mp: Math.floor(data.player.mp), maxMp: d.mana, sp: Math.floor(data.player.sp), maxSp: d.stamina,
      level: data.player.level, xp: data.player.xp, xpNext: rules.xpToNext(data.player.level), gold: data.player.gold,
      heading: ((((-p.camYaw * 180) / Math.PI) % 360) + 360) % 360,
      region: this.interior ? "Indoors" : this.dungeon ? "Underground" : `${halvarLabel(pos.x, pos.z)} · ${subRegionAt(pos.x, pos.z, BIOMES[biomeIndexAt(pos.x, pos.z)].id).name} · ${BIOMES[biomeIndexAt(pos.x, pos.z)].name}`,
      place, time: `${seasonAt(data.world.day, h).name} ${seasonAt(data.world.day, h).dayInSeason} · ${String(Math.floor(h)).padStart(2, "0")}:${String(Math.floor((h % 1) * 60)).padStart(2, "0")}`,
      weather: this.env.weather,
      prompt: p.dead || useGame.getState().dialogue ? "" : this.near()?.prompt ?? "",
      quest: q && active ? { name: q.name, objectives: q.objectives.map((o, i) => ({ text: `${o.text}${o.count > 1 ? ` (${active.progress[i]}/${o.count})` : ""}`, done: active.progress[i] >= o.count })) } : null,
      compass: marks,
      boss: boss ? { name: boss.name, title: boss.boss?.title ?? "Dungeon Guardian", hp: Math.max(0, boss.hp), max: boss.maxHp, phase: boss.phase + 1 } : null,
      target: target ? { name: target.name, level: target.level, hp: Math.max(0, target.hp), max: target.maxHp } : null,
      skills: rules.SKILLS.map((s) => ({ id: s.id, icon: s.icon, name: s.name, level: s.level, unlocked: data.player.level >= s.level, ready: 1 - (p.cooldowns[s.id] ?? 0) / s.cooldown })),
      mode: p.mount !== "none" ? p.mount : p.state,
      petMode: p.mount === "pet" ? p.petFlight : null,
      petBoosting: p.petBoosting,
      zephyr: {
        present: data.companion.present, mounted: p.mount === "pet", level: data.companion.level, xp: data.companion.xp, xpNext: this.zephyr.xpNext,
        hp: this.zephyr.maxHealth, maxHp: this.zephyr.maxHealth, energy: Math.floor(this.zephyr.energy), maxEnergy: Math.floor(this.zephyr.maxEnergy),
        shield: Math.ceil(this.zephyr.shield), attack: this.zephyr.stats.attack, speed: this.zephyr.stats.speed,
        specials: ZEPHYR_SPECIALS.map((s) => ({ id: s.id, name: s.name, icon: s.icon, level: s.level, energy: s.energy, flight: s.requires === "flight", unlocked: data.companion.level >= s.level, ready: 1 - this.zephyr.cooldown(s.id) / s.cooldown })),
      },
      underground: !!this.dungeon,
      weapon: data.equipment.weapon ? item(data.equipment.weapon.id).name : "Unarmed",
      potions: data.inventory.filter((s) => s.id === "potion" || s.id === "minor_potion" || s.id === "cooked_meat").reduce((n, s) => n + s.qty, 0),
      dead: p.dead > 0,
      scoped: p.scoped,
      underwater: p.underwater,
      fps: Math.round(this.fps),
    };
    useGame.setState({ hud });
  }

  private frame(dt: number) {
    this.time += dt;
    this.messageCooldown -= dt;
    const store = useGame.getState();
    if (this.menuMode) {
      const a = this.time * 0.035;
      const y = this.player.pos.y;
      this.camera.position.set(Math.sin(a) * 105, y + 34, Math.cos(a) * 105);
      this.camera.lookAt(0, y + 6, 0);
      this.streamer.update(0, 14, this.time);
      this.env.update(dt, 17.4, "sunny", "verdant", this.camera.position, this.player.pos);
      this.streamer.setSky(this.env.horizon, 0.9);
      this.audio.update("menu", 0.3, 0, 0, false, false);
      this.renderer.render(this.overworld, this.camera);
      return;
    }
    // menus pause the single-player world
    const paused = this.paused || store.panel !== null;
    // keep whatever was done in a menu (purchases, equipment, attributes)
    if (this.wasPaused && !paused) void this.save();
    this.wasPaused = paused;
    if (this.hitStop > 0) { this.hitStop -= dt; dt *= 0.15; }
    const data = this.data;
    const pos = this.player.pos;
    const biome = biomeIndexAt(pos.x, pos.z);
    const weather = this.weatherOverride ?? weatherFor(biome, data.world.day, data.world.hour);
    if (!paused) {
      data.playTime += dt;
      data.world.hour += (dt * 24) / DAY_SECONDS;
      if (data.world.hour >= 24) { data.world.hour -= 24; data.world.day++; }
      const ctx = this.context;
      ctx.playerAlive = !this.player.dead;
      ctx.playerCrouching = this.player.crouching;
      ctx.playerAirborne = this.player.airborne || this.player.mount === "griffin" || (this.player.mount === "pet" && this.player.petFlight !== "ground");
      ctx.noise = this.player.noise;
      ctx.night = !this.indoors() && (data.world.hour >= 19.5 || data.world.hour < 5.5);
      ctx.weather = this.indoors() ? "sunny" : weather;
      this.player.update(dt);
      this.zephyr.update(dt);
      for (const m of this.monsters) {
        const d = Math.hypot(m.pos.x - pos.x, m.pos.z - pos.z);
        m.model.root.visible = d < 150;
        if (d < 110 || m.engaged || !m.alive) m.update(dt, ctx);
        if (d < 28 && m.model.root.visible) (data.world.bestiary[m.species.id] ??= { seen: true, kills: 0 }).seen = true;
      }
      this.separateBodies();
      for (const [, list] of this.npcs)
        for (const n of list) updateNpc(n, dt, this.time, data.world.hour, weather, pos, (p, r) => this.resolve(p, r), (x, z) => heightAt(x, z) + 0.08);
      this.updateProjectiles(dt);
      this.fx.update(dt);
      if (this.dungeon?.update(this.time, pos) && !this.player.dead) {
        this.player.takeHit(8 + this.dungeon.layout.level * 3, pos.clone().setY(pos.y - 1), "physical", 0);
      }
      this.inCombat = this.monsters.some((m) => m.hostile && m.pos.distanceTo(pos) < 45);
      this.slowTick -= dt;
      if (this.slowTick <= 0) {
        this.slowTick = 0.4;
        this.updateSpawns();
        this.updateSettlements();
        this.discover();
      }
      this.saveTick += dt;
      if (this.saveTick > 20 && !this.player.dead && !this.inCombat) { this.saveTick = 0; void this.save(); }
    }
    this.player.updateCamera(this.camera, dt);
    if (!this.indoors()) {
      this.streamer.update(pos.x, pos.z, this.time);
      this.env.update(dt, data.world.hour, weather, BIOMES[biome].id, this.camera.position, pos, data.world.day);
      this.streamer.setSky(this.env.horizon, 0.3 + this.env.daylight * 0.7);
    } else uniforms.time.value = this.time;
    const boss = this.monsters.some((m) => m.engaged && m.alive && (m.boss || m.elite === 2));
    const town = !this.indoors() && this.npcs.size > 0 && [...this.npcs.values()].some((l) => l[0] && Math.hypot(l[0].loc.x - pos.x, l[0].loc.z - pos.z) < l[0].loc.radius);
    const mood: Mood = boss ? "boss" : this.inCombat ? "combat" : this.dungeon ? "dungeon" : this.interior ? "town" : town ? "town" : this.context.night ? "night" : "explore";
    const rain = weather === "rain" ? 0.7 : weather === "storm" ? 1 : 0;
    this.audio.update(mood, uniforms.wind.value, rain, pos.y < 3 && !this.indoors() ? 1 - Math.max(0, pos.y) / 3 : 0, !this.context.night && !rain && biome === 0, this.context.night && biome !== 1);
    if (!this.headless) this.renderer.render(this.scene, this.camera);
    this.hudTick -= dt;
    if (this.hudTick <= 0) { this.hudTick = 0.1; this.publishHud(); }
  }

  /* ---------- panel actions ---------- */

  action(fn: (data: GameData) => string | null | boolean | void) {
    const result = fn(this.data);
    if (typeof result === "string") this.say(result);
    else if (result === false) this.say("Not possible");
    else this.audio.play("ui");
    this.checkQuests();
  }
}
