import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { abilityUnlocked, signalQuests, startQuest, toggleWheel, xpForLevel, type GameSignal, type QuestEvent } from "../core/progression";
import { writeSave, type SlotId } from "../core/save";
import { ABILITIES, ABILITY_MAP } from "../data/skills";
import { CONVERSATIONS, LYRA_BARKS, QUEST_MAP, SPEAKERS } from "../data/story";
import { INTERACTS, NPCS, SPAWN_ZONES, TRIALS } from "../data/world";
import { WEAPON_ORDER } from "../data/items";
import type { Conversation, DialogueLine, SaveData, Settings } from "../types";
import { Abilities } from "./abilities";
import { Enemies, type Actor } from "./actors";
import { AudioEngine, type MusicMood } from "./audio";
import { Bosses } from "./bosses";
import { Combat } from "./combat";
import { Effects } from "./effects";
import { Input } from "./input";
import { Interactions } from "./interactions";
import { angleDiff, turnToward } from "./physics";
import { Player } from "./player";
import { ARENAS, World, districtAt } from "./world";

export type Panel = "pause" | "inventory" | "character" | "skills" | "journal" | "map" | "codex" | "settings" | "shop" | "workshop" | "travel" | "saves" | "appearance" | "dead" | "ending";

export interface CinematicDef {
  title: string;
  subtitle: string;
  lines: DialogueLine[];
  focus: () => THREE.Vector3;
  radius: number;
  duration: number;
}

interface DialogueState {
  lines: DialogueLine[];
  index: number;
  conv: Conversation;
  choosing: boolean;
  chosen: boolean;
  onClose?: (choice: number) => void;
  choice: number;
}

export interface HudData {
  hp: number; maxHp: number; energy: number; maxEnergy: number; stamina: number; maxStamina: number;
  xp: number; xpNeed: number; level: number; skillPoints: number; attrPoints: number;
  weapon: string; skillCd: number;
  ability: { id: string; cd: number; max: number; ready: boolean };
  combo: number; counter: boolean; barrier: number; buff: number; overdrive: number; timeSlow: number;
  medgel: number; cell: number;
  boss: { name: string; title: string; hp: number; max: number; poise: number; maxPoise: number; phase: number; shielded: boolean; weakness: string } | null;
  enemies: { x: number; y: number; hp: number; poise: number; name: string; stagger: boolean; lock: boolean; exec: boolean }[];
  quest: { title: string; text: string; progress: string } | null;
  marker: { x: number; y: number; dist: number; edge: boolean } | null;
  prompt: string;
  district: string;
  trial: { time: number; ring: number; total: number } | null;
  speed: number | null;
  aiming: boolean;
  fps: number;
}

const QUALITY = {
  low: { pr: 0.7, bloom: false, draw: 150, particles: 0.35, shadows: false },
  medium: { pr: 1, bloom: true, draw: 210, particles: 0.65, shadows: false },
  high: { pr: 1.35, bloom: true, draw: 290, particles: 1, shadows: true },
  ultra: { pr: 2, bloom: true, draw: 420, particles: 1.3, shadows: true },
};

const FinalShader = {
  uniforms: { tDiffuse: { value: null }, uSlow: { value: 0 }, uDamage: { value: 0 }, uFlash: { value: 0 }, uSpeed: { value: 0 }, uTime: { value: 0 } },
  vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
  fragmentShader: `uniform sampler2D tDiffuse; uniform float uSlow,uDamage,uFlash,uSpeed,uTime; varying vec2 vUv;
    void main(){
      vec2 d=vUv-0.5; float r=length(d);
      vec2 uv=vUv+d*sin(r*40.0-uTime*8.0)*0.004*uSlow;
      float ab=0.0015*r+0.012*uSlow*r+0.01*uDamage*r+0.008*uSpeed*r;
      vec3 c=vec3(texture2D(tDiffuse,uv+d*ab).r, texture2D(tDiffuse,uv).g, texture2D(tDiffuse,uv-d*ab).b);
      if(uSpeed>0.01){ for(int i=1;i<5;i++) c+=texture2D(tDiffuse,uv-d*float(i)*0.012*uSpeed*smoothstep(0.2,0.7,r)).rgb; c/=5.0; }
      float g=dot(c,vec3(0.299,0.587,0.114));
      c=mix(c,vec3(g*0.7,g*0.85,g*1.25),uSlow*0.65);
      c*=1.0-smoothstep(0.45,0.95,r)*0.45;
      c=mix(c,vec3(0.8,0.0,0.1),uDamage*smoothstep(0.2,0.75,r));
      c=mix(c,vec3(1.0),uFlash);
      gl_FragColor=vec4(c,1.0);
    }`,
};

export class Game {
  renderer: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(62, 1, 0.2, 1200);
  private composer: EffectComposer;
  private bloom: UnrealBloomPass;
  private finalPass: ShaderPass;
  world: World;
  fx = new Effects();
  audio: AudioEngine;
  input: Input;
  player: Player;
  combat: Combat;
  abilities: Abilities;
  enemies: Enemies;
  bosses: Bosses;
  interactions: Interactions;

  time = 0;
  camYaw = Math.PI;
  camPitch = 0.22;
  private camDist = 6.5;
  private camTarget = new THREE.Vector3();
  lockTarget: Actor | null = null;
  aiming = false;
  noise = 0;
  hitstop = 0;
  private slow = { scale: 1, t: 0 };
  damageFlash = 0;
  screenFlash = 0;
  finisherCam = 0;
  inCombat = false;

  panel: Panel | null = null;
  shop = "juno";
  dialogue: DialogueState | null = null;
  private dialogueQueue: { conv: Conversation; onClose?: (c: number) => void }[] = [];
  cinematic: (CinematicDef & { t: number; line: number; angle: number }) | null = null;
  toasts: { id: number; text: string }[] = [];
  bannerText: { title: string; sub: string; t: number } | null = null;
  barkText: { text: string; t: number } | null = null;
  tutorial = "";
  wheelOpen = false;
  wheelPick = "";
  private wheelHold = 0;
  private wheelVec = { x: 0, y: 0 };

  version = 0;
  private listeners = new Set<() => void>();
  private raf = 0;
  private last = 0;
  private hudTimer = 0;
  private autoTimer = 0;
  private scheduled: { t: number; fn: () => void }[] = [];
  private toastId = 1;
  private disposed = false;
  private fps = 60;
  private lowTime = 0;
  private highTime = 0;
  private resScale = 1;
  private resizeObs: ResizeObserver;
  onRecord: (category: string, value: number) => void = () => {};

  constructor(private host: HTMLElement, public data: SaveData, public settings: Settings, audio: AudioEngine) {
    this.audio = audio;
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.domElement.style.display = "block";
    this.renderer.domElement.setAttribute("data-testid", "game-canvas");
    host.appendChild(this.renderer.domElement);
    this.input = new Input(this.renderer.domElement, settings);
    this.input.onEscape = () => this.escape();
    this.input.onLockLost = () => {
      if (!this.panel && !this.dialogue && !this.cinematic && !this.disposed) this.setPanel("pause");
    };

    this.world = new World(this.renderer, this.scene);
    this.scene.add(this.fx.group);
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(512, 512), 0.45, 0.35, 0.9);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
    this.finalPass = new ShaderPass(FinalShader);
    this.composer.addPass(this.finalPass);

    this.player = new Player(this);
    this.combat = new Combat(this);
    this.abilities = new Abilities(this);
    this.enemies = new Enemies(this);
    this.bosses = new Bosses(this);
    this.interactions = new Interactions(this);
    this.camTarget.copy(this.player.pos);

    this.resizeObs = new ResizeObserver(() => this.resize());
    this.resizeObs.observe(host);
    this.applySettings(settings);
  }

  start() {
    this.last = performance.now();
    const loop = (now: number) => {
      if (this.disposed) return;
      this.raf = requestAnimationFrame(loop);
      // rAF timestamps can predate performance.now(); never step backwards
      const dt = Math.max(0, Math.min(0.05, (now - this.last) / 1000));
      this.last = now;
      this.frame(dt);
    };
    this.raf = requestAnimationFrame(loop);
    if (!this.data.flags.intro) {
      this.data.flags.intro = 1;
      this.player.yaw = this.camYaw = Math.PI;
      this.playCinematic({
        title: "ELYSIUM-09",
        subtitle: "Six years after THE SILENCE",
        lines: [
          { who: "lyra", text: "Wake up. Please wake up. Your core is the only light on this street." },
          { who: "axiom", text: "Signal found. Retrieve the missing piece." },
        ],
        focus: () => this.player.center,
        radius: 6,
        duration: 7,
      });
      this.openDialogue(CONVERSATIONS.awaken);
    }
    else if (this.data.quests.m9?.done && !this.data.ending) this.openDialogue(CONVERSATIONS.ending);
    this.setTutorial("Click the view to capture the mouse. WASD move · Shift sprint · Space jump · Left/Right click attack · Ctrl or C dodge · F parry/finisher");
    this.schedule(16, () => this.setTutorial(""));
  }

  // ---------- UI plumbing ----------
  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };
  notify() {
    this.version++;
    this.listeners.forEach((f) => f());
  }

  toast(text: string) {
    const id = this.toastId++;
    this.toasts = [...this.toasts.slice(-4), { id, text }];
    setTimeout(() => {
      this.toasts = this.toasts.filter((t) => t.id !== id);
      this.notify();
    }, 4200);
    this.notify();
  }
  banner(title: string, sub: string) {
    this.bannerText = { title, sub, t: 3.2 };
    this.notify();
  }
  bark(lines: string[] | undefined) {
    if (!lines?.length) return;
    const text = lines[Math.floor(Math.random() * lines.length)];
    this.barkText = { text, t: 4.5 };
    if (!this.dialogue && !this.cinematic) this.audio.speak("lyra", text);
    this.notify();
  }
  private setTutorial(t: string) {
    this.tutorial = t;
    this.notify();
  }
  flagTutorial(id: string) {
    const tips: Record<string, string> = {
      grapple: "Tap G to reel toward a point. Hold G to swing, then release to fly.",
      wallrun: "Hold Shift while airborne along a wall to run it. Space to wall jump.",
      parry: "Parry opens a counter window — strike back immediately.",
      finisher: "Staggered enemies can be executed with F.",
      ability: "Tap Q to cast. Hold Q to open the ability wheel.",
    };
    if (this.data.flags[`tip_${id}`] || !tips[id]) return;
    this.data.flags[`tip_${id}`] = 1;
    this.setTutorial(tips[id]);
    this.schedule(7, () => this.tutorial === tips[id] && this.setTutorial(""));
  }

  setPanel(p: Panel | null) {
    this.panel = p;
    this.wheelOpen = false;
    this.input.clear();
    if (p) this.input.exitLock();
    else if (!this.settings.touch) this.input.requestLock();
    this.audio.sfx(p ? "ui" : "ui_back");
    this.notify();
  }
  openShop(id: string) {
    this.shop = id;
    this.setPanel("shop");
  }
  private escape() {
    if (this.panel === "dead" || this.panel === "ending") return;
    if (this.dialogue) return;
    if (this.cinematic) {
      this.cinematic.t = this.cinematic.duration;
      return;
    }
    this.setPanel(this.panel ? null : "pause");
  }

  /** Called after any menu mutation of the save data. */
  refresh() {
    this.player.refreshStats();
    this.notify();
  }
  appearanceChanged() {
    this.player.rebuild();
    this.notify();
  }

  // ---------- dialogue & cinematics ----------
  openDialogue(conv: Conversation | undefined, onClose?: (choice: number) => void) {
    if (!conv) return;
    if (this.dialogue) {
      this.dialogueQueue.push({ conv, onClose });
      return;
    }
    this.dialogue = { lines: [...conv.lines], index: 0, conv, choosing: false, chosen: false, onClose, choice: -1 };
    this.input.clear();
    this.input.exitLock();
    if (!this.cinematic) this.speakLine();
    this.notify();
  }
  private speakLine() {
    const l = this.dialogue?.lines[this.dialogue.index];
    if (l) this.audio.speak(l.who, l.text);
  }
  advanceDialogue() {
    const d = this.dialogue;
    if (!d || d.choosing) return;
    this.audio.sfx("ui");
    if (d.index < d.lines.length - 1) {
      d.index++;
      if (d.index === d.lines.length - 1 && d.conv.choices && !d.chosen) d.choosing = true;
      this.speakLine();
    } else if (d.conv.choices && !d.chosen) d.choosing = true;
    else this.closeDialogue();
    this.notify();
  }
  chooseDialogue(i: number) {
    const d = this.dialogue;
    const c = d?.conv.choices?.[i];
    if (!d || !c) return;
    this.audio.sfx("ui_buy");
    if (c.flag) this.data.flags[c.flag[0]] = c.flag[1];
    if (c.relation) for (const [k, v] of Object.entries(c.relation)) this.data.relations[k as keyof SaveData["relations"]] += v;
    d.choice = i;
    d.chosen = true;
    d.choosing = false;
    if (c.flag?.[0] === "core_choice") {
      delete this.data.inventory.datacore;
      if (c.flag[1] === 2) {
        this.data.currency.credits += 1500;
        this.data.currency.scrip += 15;
        this.toast("Orchid pays 1500 credits and 15 scrip");
      } else {
        this.data.currency.shards += 6;
        this.toast("Mara shares the Resistance stockpile: 6 shards");
      }
    }
    if (c.flag?.[0] === "ren_choice") this.player.refreshStats();
    if (c.flag?.[0] === "ending" && c.flag[1] === 3 && (this.data.relations.lyra < 3 || this.data.logs.length < 6)) {
      // requiem needs a bond with LYRA and knowledge of the past
      delete this.data.flags.ending;
      d.lines = [...d.lines, { who: "lyra", text: "I want to... but I'm not enough yet. I don't understand what she felt. (Requiem needs a closer bond with LYRA and at least 6 data logs.) Choose another way, or give me time." }];
      d.index++;
      d.chosen = false;
      this.speakLine();
      this.notify();
      return;
    }
    if (c.next) {
      d.lines = [...d.lines, ...c.next];
      d.index++;
      this.speakLine();
    } else this.closeDialogue();
    this.notify();
  }
  private closeDialogue() {
    const d = this.dialogue;
    this.dialogue = null;
    this.audio.hush();
    this.input.clear();
    d?.onClose?.(d.choice);
    const next = this.dialogueQueue.shift();
    if (next) this.openDialogue(next.conv, next.onClose);
    else if (this.data.flags.ending && !this.data.ending) this.finishGame(this.data.flags.ending);
    else if (!this.panel && !this.settings.touch) this.input.requestLock();
    this.notify();
  }

  private finishGame(ending: number) {
    this.data.ending = String(ending);
    this.audio.setMood("ending");
    void this.save("auto");
    this.submitRecord("completion", Math.round(this.data.playtime));
    this.setPanel("ending");
  }

  playCinematic(c: CinematicDef) {
    this.cinematic = { ...c, t: 0, line: 0, angle: this.camYaw + Math.PI * 0.75 };
    this.lockTarget = null;
    this.input.clear();
    if (c.lines[0] && !this.dialogue) this.audio.speak(c.lines[0].who, c.lines[0].text);
    this.notify();
  }

  // ---------- quests ----------
  questStage(id: string) {
    const p = this.data.quests[id];
    return p && !p.done ? QUEST_MAP[id]?.stages[p.stage] : undefined;
  }
  coreOpen() {
    const q = this.data.quests.m8;
    return !!q && (q.done || q.stage >= 1);
  }
  signal(sig: GameSignal) {
    this.handleQuestEvents(signalQuests(this.data, sig));
  }
  startQuest(id: string) {
    this.handleQuestEvents(startQuest(this.data, id));
  }
  handleQuestEvents(events: QuestEvent[]) {
    for (const e of events) {
      if (e.type === "talk") {
        const key = e.talk!;
        // wait for the boss defeat sequence before talking
        this.schedule(this.cinematic || this.bosses.active ? 2.5 : 0.01, () => this.openDialogue(CONVERSATIONS[key]));
      } else if (e.type === "started") {
        this.toast(`New ${e.quest.kind.toLowerCase()} quest: ${e.quest.title}`);
        this.audio.sfx("quest");
      } else if (e.type === "advanced") {
        this.toast(`Objective updated: ${e.quest.title}`);
        this.audio.sfx("quest");
      } else {
        this.banner("QUEST COMPLETE", `${e.quest.title} · +${e.quest.reward.xp} XP`);
        this.audio.sfx("quest");
        if (e.quest.reward.weapon) this.toast("Rare weapon acquired: Quantum Scythe (press 1-6 to switch)");
        this.onLevels(e.levels ?? 0);
      }
    }
    if (events.length) {
      this.player.refreshStats();
      this.autosave();
      this.notify();
    }
  }

  onLevels(n: number) {
    if (n <= 0) return;
    this.player.refreshStats();
    this.player.hp = this.player.stats.maxHealth;
    this.player.energy = this.player.stats.maxEnergy;
    this.banner(`LEVEL ${this.data.level}`, `+${n * 3} attribute points · +${n} skill point${n > 1 ? "s" : ""}`);
    this.audio.sfx("levelup");
    this.fx.ring(this.player.pos.clone(), "#ffd166", 0.5, 6, 0.8);
    this.fx.burst(this.player.center, "#ffd166", 60, 7, 1, 0.14, -3);
    this.bark(LYRA_BARKS.levelup);
    const fresh = ABILITIES.filter((a) => a.unlock.level && a.unlock.level <= this.data.level && a.unlock.level > this.data.level - n);
    for (const a of fresh) {
      this.toast(`New ability: ${a.name}`);
      if (this.data.wheel.length < 8 && !this.data.wheel.includes(a.id)) toggleWheel(this.data, a.id);
    }
  }

  // ---------- helpers ----------
  targets(): Actor[] {
    const list: Actor[] = this.enemies.list.filter((e) => e.alive);
    if (this.bosses.active?.alive) list.push(this.bosses.active);
    return list;
  }
  nearestTarget(range: number): Actor | null {
    let best: Actor | null = null;
    let bd = range;
    for (const a of this.targets()) {
      const d = a.pos.distanceTo(this.player.pos);
      if (d < bd) {
        bd = d;
        best = a;
      }
    }
    return best;
  }
  slowmo(scale: number, t: number) {
    this.slow = { scale, t };
  }
  schedule(t: number, fn: () => void) {
    this.scheduled.push({ t, fn });
  }

  // ---------- saves ----------
  private snapshot(): SaveData {
    const p = this.player.pos;
    const inside = this.bosses.active || this.interactions.arena;
    if (!inside && this.player.grounded && this.player.state !== "dead") this.data.position = [p.x, p.y, p.z];
    else if (inside) {
      const t = this.nearestTerminal();
      this.data.position = [t.pos[0] + 2, t.pos[1], t.pos[2] + 2];
    }
    return JSON.parse(JSON.stringify(this.data)) as SaveData;
  }
  async save(slot: SlotId) {
    try {
      await writeSave(slot, this.snapshot());
      return true;
    } catch {
      this.toast("Saving failed: browser storage unavailable");
      return false;
    }
  }
  autosave() {
    if (this.player.state === "dead") return;
    this.autoTimer = 0;
    void this.save("auto");
  }
  submitRecord(category: string, value: number) {
    this.onRecord(category, value);
  }

  private nearestTerminal() {
    const list = INTERACTS.filter((i) => i.kind === "terminal" && this.data.terminals.includes(i.id));
    const p = this.player.pos;
    return list.sort((a, b) => Math.hypot(a.pos[0] - p.x, a.pos[2] - p.z) - Math.hypot(b.pos[0] - p.x, b.pos[2] - p.z))[0] ?? INTERACTS.find((i) => i.id === "t_neon")!;
  }

  fastTravel(id: string) {
    const t = INTERACTS.find((i) => i.id === id);
    if (!t || !this.data.terminals.includes(id)) return;
    if (this.bosses.active || this.interactions.arena || this.inCombat) {
      this.toast("Cannot travel during combat");
      return;
    }
    this.interactions.reset();
    this.enemies.clear();
    this.player.teleport([t.pos[0] + 2.5, t.pos[1] + 0.1, t.pos[2] + 2.5]);
    this.camTarget.copy(this.player.pos);
    this.screenFlash = 1;
    this.audio.sfx("teleport");
    this.setPanel(null);
    this.autosave();
  }

  playerDied() {
    this.player.setState("dead");
    this.interactions.dismount();
    this.player.setState("dead");
    this.slowmo(0.3, 1.5);
    this.audio.sfx("hurt");
    this.schedule(1.6, () => this.setPanel("dead"));
  }
  respawn() {
    const t = this.nearestTerminal();
    this.bosses.reset();
    this.interactions.reset();
    this.enemies.clear();
    this.combat.clearProjectiles();
    this.abilities.reset();
    this.player.refreshStats();
    this.player.hp = this.player.stats.maxHealth;
    this.player.energy = this.player.stats.maxEnergy;
    this.player.stamina = this.player.stats.maxStamina;
    this.player.teleport([t.pos[0] + 2.5, t.pos[1] + 0.1, t.pos[2] + 2.5]);
    this.camTarget.copy(this.player.pos);
    this.data.flags.vaultGuards = 0;
    this.lockTarget = null;
    this.setPanel(null);
  }

  // ---------- settings ----------
  applySettings(s: Settings) {
    this.settings = s;
    this.input.settings = s;
    this.audio.apply(s);
    const q = QUALITY[s.quality];
    this.fx.particleScale = q.particles;
    this.bloom.enabled = q.bloom;
    this.renderer.shadowMap.enabled = q.shadows;
    this.world.sun.castShadow = q.shadows;
    this.scene.traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.Material | undefined;
      if (m) m.needsUpdate = true;
    });
    this.resScale = 1;
    this.resize();
    this.notify();
  }
  private resize() {
    const w = this.host.clientWidth || 800;
    const h = this.host.clientHeight || 600;
    const q = QUALITY[this.settings.quality];
    const pr = Math.min(window.devicePixelRatio || 1, q.pr) * this.resScale;
    this.renderer.setPixelRatio(pr);
    this.renderer.setSize(w, h);
    this.composer.setPixelRatio(pr);
    this.composer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  // ---------- main loop ----------
  private frame(raw: number) {
    this.input.pollGamepad(raw);
    this.fps += (1 / Math.max(raw, 0.001) - this.fps) * 0.05;
    this.adapt(raw);
    const paused = !!this.panel || (!!this.dialogue && !this.cinematic);
    if (this.dialogue && !this.cinematic && !this.panel) {
      const d = this.dialogue;
      if (!d.choosing && (this.input.pressed("interact") || this.input.pressed("jump"))) this.advanceDialogue();
      else if (d.choosing) d.conv.choices!.forEach((_, i) => this.input.rawPressed(`Digit${i + 1}`) && this.chooseDialogue(i));
    } else if (this.panel && this.panel !== "dead" && this.panel !== "ending") {
      const map: [string, Panel][] = [["inventory", "inventory"], ["map", "map"], ["journal", "journal"], ["skills", "skills"]];
      for (const [key, panel] of map) if (this.input.pressed(key)) this.setPanel(this.panel === panel ? null : panel);
    }

    if (!paused) this.simulate(raw);
    else {
      this.fx.update(raw * 0.15);
      if (this.dialogue) this.player.pose(raw);
    }
    this.world.update(paused ? 0 : raw, this.time, this.data.timeOfDay, this.player.pos, this.camera.position, QUALITY[this.settings.quality].draw);
    this.updateCamera(raw);

    this.damageFlash = Math.max(0, this.damageFlash - raw * 2.2);
    this.screenFlash = Math.max(0, this.screenFlash - raw * 1.8);
    const u = this.finalPass.uniforms;
    const slowTarget = this.abilities.timeSlow > 0 || this.wheelOpen ? 1 : 0;
    u.uSlow.value += (slowTarget - u.uSlow.value) * Math.min(1, raw * 6);
    u.uDamage.value = this.damageFlash * 0.45;
    u.uFlash.value = this.screenFlash * 0.8;
    const sp = this.interactions.riding ? Math.max(0, (Math.abs(this.interactions.riding.speed) - 22) / 28) : this.player.state === "grapple" || this.player.state === "dodge" ? 0.5 : 0;
    u.uSpeed.value += (sp - u.uSpeed.value) * Math.min(1, raw * 8);
    u.uTime.value = this.time;
    this.composer.render();
    this.input.endFrame();

    if (this.bannerText && (this.bannerText.t -= raw) <= 0) this.bannerText = null;
    if (this.barkText && (this.barkText.t -= raw) <= 0) this.barkText = null;
    this.hudTimer -= raw;
    if (this.hudTimer <= 0 && !this.panel) {
      this.hudTimer = 1 / 15;
      this.notify();
    }
  }

  private adapt(dt: number) {
    if (!this.settings.adaptive || document.hidden) return;
    if (this.fps < 38) this.lowTime += dt;
    else this.lowTime = 0;
    if (this.fps > 56) this.highTime += dt;
    else this.highTime = 0;
    if (this.lowTime > 3 && this.resScale > 0.55) {
      this.resScale -= 0.12;
      this.lowTime = 0;
      this.resize();
    } else if (this.highTime > 10 && this.resScale < 1) {
      this.resScale = Math.min(1, this.resScale + 0.12);
      this.highTime = 0;
      this.resize();
    }
  }

  private simulate(raw: number) {
    let scale = 1;
    if (this.slow.t > 0) {
      this.slow.t -= raw;
      scale = this.slow.scale;
    }
    if (this.hitstop > 0) {
      this.hitstop -= raw;
      scale = 0.04;
    }
    if (this.wheelOpen) scale = 0.12;
    const dt = raw * scale;
    this.time += dt;
    this.data.playtime += raw;
    this.data.timeOfDay = (this.data.timeOfDay + raw / 900) % 1;
    this.noise = Math.max(0, this.noise - raw * 20);
    this.finisherCam = Math.max(0, this.finisherCam - raw);

    this.scheduled = this.scheduled.filter((s) => {
      s.t -= dt;
      if (s.t <= 0) {
        s.fn();
        return false;
      }
      return true;
    });

    if (this.cinematic) {
      const c = this.cinematic;
      c.t += raw;
      const line = Math.min(c.lines.length - 1, Math.floor((c.t / c.duration) * c.lines.length));
      if (line > c.line) {
        c.line = line;
        this.audio.speak(c.lines[line].who, c.lines[line].text);
      }
      if ((c.t > 0.5 && (this.input.pressed("jump") || this.input.pressed("interact"))) || c.t >= c.duration) {
        this.cinematic = null;
        this.audio.hush();
        this.input.clear();
        if (this.dialogue) this.speakLine();
        this.notify();
      }
      this.player.pose(dt);
      this.bosses.update(0, raw);
      this.fx.update(dt);
      return;
    }

    this.controls(raw);
    this.player.update(dt);
    this.interactions.update(dt);
    this.enemies.update(dt);
    this.bosses.update(dt, raw);
    this.combat.updateProjectiles(dt, this.abilities.timeSlow > 0 ? 0.2 : 1);
    this.abilities.update(raw * (scale < 0.2 ? 0 : 1));
    this.fx.update(Math.max(dt, raw * 0.25));
    this.world.setGate(this.coreOpen());

    this.inCombat = !!this.bosses.active || this.enemies.list.some((e) => e.alive && e.state !== "patrol" && e.state !== "investigate" && e.pos.distanceTo(this.player.pos) < 35);
    const p = this.player.pos;
    this.signal({ type: "position", pos: p });
    let mood: MusicMood = districtAt(p.x, p.z).id;
    if (this.bosses.active) mood = this.bosses.active.id as MusicMood;
    this.audio.setMood(this.data.ending && this.cinematic ? "ending" : mood);
    this.audio.intensity += ((this.inCombat ? 1 : this.interactions.riding || this.interactions.trial ? 0.6 : 0.1) - this.audio.intensity) * Math.min(1, raw * 2);
    this.audio.setAmbient(p.y < -4 ? 0.008 : 0.06, p.y < -4 ? 0.14 : 0.07);

    this.autoTimer += raw;
    if (this.autoTimer > 60 && !this.inCombat && this.player.grounded) this.autosave();
  }

  private controls(raw: number) {
    const i = this.input;
    const p = this.player;
    if (i.pressed("inventory")) return this.setPanel("inventory");
    if (i.pressed("map")) return this.setPanel("map");
    if (i.pressed("journal")) return this.setPanel("journal");
    if (i.pressed("skills")) return this.setPanel("skills");
    if (p.state === "dead") return;
    if (i.pressed("heal")) this.combat.useConsumable("medgel");
    if (i.pressed("restore")) this.combat.useConsumable("cell");
    for (let k = 0; k < WEAPON_ORDER.length; k++) if (i.rawPressed(`Digit${k + 1}`)) this.combat.switchWeapon(WEAPON_ORDER[k]);

    // ability: tap to cast, hold for the wheel
    if (i.pressed("ability")) {
      this.wheelHold = 0.001;
      this.wheelVec = { x: 0, y: 0 };
    }
    if (this.wheelHold > 0) {
      this.wheelHold += raw;
      if (this.wheelHold > 0.28 && !this.wheelOpen) {
        this.wheelOpen = true;
        this.wheelPick = this.data.equippedAbility;
        this.notify();
      }
      if (this.wheelOpen) {
        this.wheelVec.x = this.wheelVec.x * 0.92 + i.lookX * 0.02 + i.move().x * 0.5;
        this.wheelVec.y = this.wheelVec.y * 0.92 + i.lookY * 0.02 - i.move().y * 0.5;
        if (Math.hypot(this.wheelVec.x, this.wheelVec.y) > 0.6) {
          const a = (Math.atan2(this.wheelVec.x, -this.wheelVec.y) + Math.PI * 2) % (Math.PI * 2);
          const n = this.data.wheel.length;
          this.wheelPick = this.data.wheel[Math.round((a / (Math.PI * 2)) * n) % n];
        }
      }
      if (!i.held("ability")) {
        if (this.wheelOpen) {
          if (abilityUnlocked(this.data, this.wheelPick)) this.data.equippedAbility = this.wheelPick;
          this.audio.sfx("ui");
        } else this.abilities.use(this.data.equippedAbility);
        this.wheelHold = 0;
        this.wheelOpen = false;
        this.notify();
      }
    }

    // lock-on
    if (this.lockTarget && (!this.lockTarget.alive || this.lockTarget.pos.distanceTo(p.pos) > 48)) this.lockTarget = this.lockTarget.alive ? null : this.nearestTarget(16);
    if (i.pressed("lock")) {
      if (this.lockTarget) this.lockTarget = null;
      else {
        let best: Actor | null = null;
        let bs = Infinity;
        for (const a of this.targets()) {
          const d = a.pos.distanceTo(p.pos);
          const ang = Math.abs(angleDiff(Math.atan2(a.pos.x - p.pos.x, a.pos.z - p.pos.z), this.camYaw));
          if (d < 42 && d + ang * 14 < bs) {
            bs = d + ang * 14;
            best = a;
          }
        }
        this.lockTarget = best;
        if (best) this.audio.sfx("ui");
      }
    }
    const wheel = i.rawPressed("WheelDown") ? 1 : i.rawPressed("WheelUp") ? -1 : 0;
    if (wheel) {
      if (this.lockTarget) {
        const list = this.targets().filter((a) => a.pos.distanceTo(p.pos) < 42);
        if (list.length) this.lockTarget = list[(list.indexOf(this.lockTarget) + wheel + list.length) % list.length];
      } else {
        const owned = WEAPON_ORDER.filter((w) => this.data.weapons.includes(w));
        this.combat.switchWeapon(owned[(owned.indexOf(this.data.equippedWeapon) + wheel + owned.length) % owned.length]);
      }
    }
  }

  private updateCamera(raw: number) {
    const cam = this.camera;
    const p = this.player;
    if (this.cinematic) {
      const c = this.cinematic;
      const f = c.focus();
      const a = c.angle + c.t * 0.28;
      const r = c.radius * (1.2 - Math.min(1, c.t / c.duration) * 0.35);
      const dir = new THREE.Vector3(Math.sin(a), 0.28, Math.cos(a)).normalize();
      const d = this.world.colliders.raycast(f, dir, r);
      cam.position.copy(f).addScaledVector(dir, Math.max(2.5, d - 0.3));
      cam.lookAt(f);
      return;
    }
    const s = this.settings.sensitivity * 0.0024;
    if (!this.wheelOpen && !this.panel && !this.dialogue) {
      this.camYaw -= this.input.lookX * s;
      this.camPitch = Math.max(-0.75, Math.min(1.25, this.camPitch + this.input.lookY * s * (this.settings.invertY ? -1 : 1)));
    }
    const riding = this.interactions.riding;
    if (riding && Math.abs(this.input.lookX) < 1) this.camYaw = turnToward(this.camYaw, riding.yaw, 3, raw);
    if (this.lockTarget && !this.panel) {
      const t = this.lockTarget.pos;
      this.camYaw = turnToward(this.camYaw, Math.atan2(t.x - p.pos.x, t.z - p.pos.z), 7, raw);
      const flat = Math.hypot(t.x - p.pos.x, t.z - p.pos.z);
      const wantPitch = Math.max(-0.1, Math.min(0.55, 0.26 - (this.lockTarget.aimPoint().y - p.pos.y - 1.5) / Math.max(8, flat)));
      this.camPitch += (wantPitch - this.camPitch) * Math.min(1, raw * 3);
    }
    const boss = this.bosses.active;
    let dist = riding ? 8 + Math.abs(riding.speed) * 0.08 : this.interactions.onTram ? 13 : 6.2;
    if (boss && boss.radius > 1.5) dist = 10 + boss.radius;
    if (this.aiming) dist = 3;
    if (this.finisherCam > 0) dist = 3.6;
    if (this.player.state === "dead") dist = 5;
    this.camDist += (dist - this.camDist) * Math.min(1, raw * 6);

    const goal = p.pos.clone().add(new THREE.Vector3(0, this.aiming ? 1.65 : 1.55, 0));
    this.camTarget.x += (goal.x - this.camTarget.x) * Math.min(1, raw * 18);
    this.camTarget.z += (goal.z - this.camTarget.z) * Math.min(1, raw * 18);
    this.camTarget.y += (goal.y - this.camTarget.y) * Math.min(1, raw * 10);
    if (this.camTarget.distanceTo(goal) > 8) this.camTarget.copy(goal);

    let yaw = this.camYaw;
    if (this.finisherCam > 0) yaw += 1.1;
    const fwd = new THREE.Vector3(Math.sin(yaw) * Math.cos(this.camPitch), -Math.sin(this.camPitch), Math.cos(yaw) * Math.cos(this.camPitch));
    const pivot = this.camTarget.clone();
    if (this.aiming) pivot.add(new THREE.Vector3(-Math.cos(yaw), 0, Math.sin(yaw)).multiplyScalar(0.75));
    const back = fwd.clone().negate();
    const d = this.world.colliders.raycast(pivot, back, this.camDist);
    cam.position.copy(pivot).addScaledVector(back, Math.max(0.8, d - 0.25));
    cam.lookAt(pivot.clone().addScaledVector(fwd, 6).add(new THREE.Vector3(0, this.aiming || this.lockTarget ? 0 : 0.35, 0)));
    const sh = this.fx.shake * this.settings.shake;
    if (sh > 0 && !this.panel) {
      cam.position.x += (Math.random() - 0.5) * sh * 0.45;
      cam.position.y += (Math.random() - 0.5) * sh * 0.45;
      cam.rotation.z += (Math.random() - 0.5) * sh * 0.025;
    }
    const fov = 62 + (riding ? Math.abs(riding.speed) * 0.4 : Math.hypot(p.vel.x, p.vel.z) > 11 ? 7 : 0) - (this.aiming ? 18 : 0);
    if (Math.abs(cam.fov - fov) > 0.1) {
      cam.fov += (fov - cam.fov) * Math.min(1, raw * 5);
      cam.updateProjectionMatrix();
    }
  }

  // ---------- data for the HUD ----------
  private project(v: THREE.Vector3) {
    const q = v.clone().project(this.camera);
    return { x: (q.x + 1) / 2, y: (1 - q.y) / 2, behind: q.z > 1 };
  }

  objective(): THREE.Vector3 | null {
    const id = this.data.trackedQuest;
    const stage = this.questStage(id);
    if (!stage) return null;
    const o = stage.obj;
    const npc = (n: string) => {
      const d = NPCS.find((x) => x.id === n);
      return d ? new THREE.Vector3(...d.pos).add(new THREE.Vector3(0, 2, 0)) : null;
    };
    const interact = (ids: string[]) => {
      const seen = this.data.quests[id].seen;
      const list = INTERACTS.filter((x) => ids.includes(x.id) && !seen.includes(x.id)).map((x) => new THREE.Vector3(...x.pos).add(new THREE.Vector3(0, 1.5, 0)));
      return list.sort((a, b) => a.distanceTo(this.player.pos) - b.distanceTo(this.player.pos))[0] ?? null;
    };
    switch (o.type) {
      case "talk":
      case "collect": return npc(o.npc);
      case "interact": return interact(o.ids);
      case "boss": {
        const a = ARENAS[o.boss];
        return this.bosses.active ? null : new THREE.Vector3(a.x, a.y + 2, a.z);
      }
      case "trial": return interact([`trial_${o.id}`]);
      case "arena": return interact(["arena_pit"]);
      case "reach": return new THREE.Vector3(...o.pos);
      case "kill": {
        const live = this.enemies.list.filter((e) => e.alive && (o.enemy === "any" || e.type === o.enemy || e.district === o.enemy));
        if (live.length) return live.sort((a, b) => a.pos.distanceTo(this.player.pos) - b.pos.distanceTo(this.player.pos))[0].aimPoint();
        const z = SPAWN_ZONES.filter((s) => s.types.includes(o.enemy) || s.district === o.enemy).sort((a, b) => Math.hypot(a.pos[0] - this.player.pos.x, a.pos[2] - this.player.pos.z) - Math.hypot(b.pos[0] - this.player.pos.x, b.pos[2] - this.player.pos.z))[0];
        return z ? new THREE.Vector3(z.pos[0], z.pos[1] + 2, z.pos[2]) : null;
      }
    }
  }

  hud(): HudData {
    const p = this.player;
    const st = p.stats;
    const d = this.data;
    const def = ABILITY_MAP[d.equippedAbility];
    const enemies = this.enemies.list
      .filter((e) => e.alive && e.pos.distanceTo(p.pos) < 36 && (e.hp < e.maxHp || e === this.lockTarget || e.state !== "patrol"))
      .map((e) => {
        const s = this.project(e.pos.clone().add(new THREE.Vector3(0, e.height + 0.5, 0)));
        return { x: s.x, y: s.y, behind: s.behind, hp: e.hp / e.maxHp, poise: 1 - e.poise / e.maxPoise, name: e.name, stagger: e.staggerT > 0, lock: e === this.lockTarget, exec: e.executable() };
      })
      .filter((e) => !e.behind);
    const q = d.quests[d.trackedQuest];
    const stage = this.questStage(d.trackedQuest);
    let quest: HudData["quest"] = null;
    if (q && stage) {
      const o = stage.obj;
      const progress = o.type === "kill" ? `${q.count}/${o.count}` : o.type === "interact" && o.ids.length > 1 ? `${q.count}/${o.ids.length}` : "";
      quest = { title: QUEST_MAP[d.trackedQuest].title, text: stage.text, progress };
    }
    let marker: HudData["marker"] = null;
    const obj = this.objective();
    if (obj) {
      const s = this.project(obj);
      let { x, y } = s;
      if (s.behind) {
        x = 1 - x;
        y = 0.9;
      }
      const edge = s.behind || x < 0.06 || x > 0.94 || y < 0.08 || y > 0.88;
      marker = { x: Math.max(0.06, Math.min(0.94, x)), y: Math.max(0.12, Math.min(0.82, y)), dist: obj.distanceTo(p.pos), edge };
    }
    const b = this.bosses.active;
    const t = this.interactions.trial;
    return {
      hp: p.hp, maxHp: st.maxHealth, energy: p.energy, maxEnergy: st.maxEnergy, stamina: p.stamina, maxStamina: st.maxStamina,
      xp: d.xp, xpNeed: xpForLevel(d.level), level: d.level, skillPoints: d.skillPoints, attrPoints: d.attrPoints,
      weapon: d.equippedWeapon, skillCd: this.combat.skillCooldown,
      ability: { id: d.equippedAbility, cd: this.abilities.cooldowns[d.equippedAbility] ?? 0, max: def?.cooldown ?? 1, ready: p.energy >= (def?.cost ?? 0) },
      combo: this.combat.hitCount, counter: this.combat.counter > 0, barrier: this.combat.barrier, buff: this.combat.buff, overdrive: this.abilities.overdrive, timeSlow: this.abilities.timeSlow,
      medgel: d.inventory.medgel ?? 0, cell: d.inventory.cell ?? 0,
      boss: b ? { name: b.name, title: b.title, hp: b.hp, max: b.maxHp, poise: b.staggerT > 0 ? 1 : 1 - b.poise / b.maxPoise, maxPoise: b.maxPoise, phase: b.phase, shielded: b.shielded, weakness: b.def.weakness } : null,
      enemies,
      quest,
      marker,
      prompt: this.interactions.prompt,
      district: this.interactions.districtName(),
      trial: t ? { time: t.time, ring: t.ring, total: TRIALS[t.id].rings.length } : null,
      speed: this.interactions.riding ? Math.abs(this.interactions.riding.speed) * 3.6 : null,
      aiming: this.aiming,
      fps: Math.round(this.fps),
    };
  }

  speakerName(who: string) {
    return who === "you" ? this.data.name : SPEAKERS[who]?.name ?? who;
  }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.resizeObs.disconnect();
    this.input.dispose();
    this.audio.hush();
    this.enemies.clear();
    this.bosses.reset();
    this.player.dispose();
    this.world.dispose();
    this.fx.dispose();
    this.composer.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.renderer.domElement.remove();
  }
}
