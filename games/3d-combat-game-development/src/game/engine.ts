import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { sfx } from "./audio";
import { ABILITIES, absorbDamage, siphonHealing } from "./abilities";
import { CHARACTERS, UPGRADES, WEAPONS, characterFor, getSkills } from "./data";
import type { CharacterId, Contract, ContractEvent, EnemyIndicator, EnemyKind, HudState, SkillId, SurgeMarker, SurgeState, Upgrade, WeaponId } from "./data";
import { FX, disposeObject } from "./fx";
import { chooseCharacter, chooseWeapon, readLoadout, writeLoadout } from "./loadout";
import { buildArena, makeEnemy, makePlayer, makeWeapon } from "./models";
import type { Arena, EnemyModel, PlayerModel } from "./models";
import { advanceContract, availableUpgrades, getBlessings, pickUpgrades, wavePlan } from "./progression";
import { mergeRecords, readRecords, writeRecords } from "./records";
import { SURGE, createSurge, hasSurge, stepSurge, surgeEnemies } from "./surge";

const R = 24;
const TAU = Math.PI * 2;

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const seg = (k: number, a: number, b: number) => clamp((k - a) / (b - a), 0, 1);
const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);
const lerp = THREE.MathUtils.lerp;
const angleDiff = (a: number, b: number) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
const flatDist = (a: THREE.Vector3, b: THREE.Vector3) => Math.hypot(a.x - b.x, a.z - b.z);
const dirOf = (yaw: number) => new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
const rand = (a: number, b: number) => a + Math.random() * (b - a);

interface Telegraph {
  group: THREE.Group;
  set: (k: number) => void;
}

type AttackType = "melee" | "slam" | "shot" | "ring" | "charge" | "leap";

interface Enemy {
  kind: EnemyKind;
  model: EnemyModel;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  facing: number;
  hp: number;
  max: number;
  radius: number;
  speed: number;
  damage: number;
  mass: number;
  state: "spawn" | "chase" | "windup" | "recover" | "charge";
  t: number;
  dur: number;
  cd: number;
  frozen: number;
  stun: number;
  flash: number;
  squash: number;
  anim: number;
  attack: AttackType;
  target: THREE.Vector3;
  tele: Telegraph | null;
  ice: THREE.Mesh | null;
  chargeHit: boolean;
  dead: boolean;
  bar: THREE.Group;
  barFill: THREE.Mesh;
}

interface Projectile {
  mesh: THREE.Object3D;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  friendly: boolean;
  damage: number;
  radius: number;
  life: number;
  pierce: number;
  hit: Set<Enemy>;
  color: number;
  knock: number;
  explode: number;
}

interface Action {
  t: number;
  dur: number;
  hitAt: number;
  cancel: number;
  done: boolean;
  anim: (k: number) => void;
  onHit: () => void;
  move: number;
}

interface HitOpts {
  knock?: number;
  from?: THREE.Vector3;
  crit?: number;
  stop?: number;
  stun?: number;
  color?: number;
  quiet?: boolean;
}

export class Game {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(45, 1, 0.1, 300);
  private composer: EffectComposer;
  private juice: ShaderPass;
  private fx: FX;
  private arena: Arena;
  private player: PlayerModel;
  private weaponMeshes: THREE.Group[] = [];
  private offDagger: THREE.Group;
  private reticle: THREE.Group;
  private sun: THREE.DirectionalLight;

  private raf = 0;
  private last = performance.now();
  private time = 0;
  private hudTimer = 0;
  private hitstop = 0;
  private slowT = 0;
  private slowScale = 1;
  private camTarget = new THREE.Vector3();
  private ro: ResizeObserver;
  private cleanup: (() => void)[] = [];

  private keys = new Set<string>();
  private mouse = new THREE.Vector2();
  private aim = new THREE.Vector3(0, 0, 5);
  private mouseMoved = false;
  private attackHeld = false;
  private touchMove = new THREE.Vector2();
  private touch = window.matchMedia("(pointer: coarse)").matches;
  private buffer: { type: "attack" | "secondary"; t: number } | null = null;

  private phase: HudState["phase"] = "menu";
  private loadout = readLoadout();
  private pos = new THREE.Vector3();
  private facing = 0;
  private hp = 100;
  private maxHp = 100;
  private rage = 0;
  private weapon = 0;
  private action: Action | null = null;
  private combo = 0;
  private comboTimer = 0;
  private bestCombo = 0;
  private step = 0;
  private stepReset = 0;
  private cds = [0, 0, 0, 0, 0, 0, 0];
  private secCds = [0, 0, 0, 0, 0];
  private shield = 0;
  private shieldTime = 0;
  private shieldVisual: THREE.Group | null = null;
  private dashes = 2;
  private maxDashes = 2;
  private dashRecharge = 0;
  private dashT = 0;
  private dashDir = new THREE.Vector3();
  private perfectUsed = false;
  private invuln = 0;
  private whirlT = 0;
  private whirlTick = 0;
  private ultT = 0;
  private leap: { from: THREE.Vector3; to: THREE.Vector3; t: number } | null = null;
  private walk = 0;

  private power = 1;
  private moveMul = 1;
  private atkSpeed = 1;
  private cdMul = 1;
  private leech = 0;
  private critChance = 0.1;
  private rageMul = 1;
  private volatile = false;

  private enemies: Enemy[] = [];
  private projectiles: Projectile[] = [];
  private pickups: { mesh: THREE.Mesh; t: number }[] = [];
  private timers: { t: number; fn: () => void }[] = [];
  private queue: EnemyKind[] = [];
  private spawnTimer = 0;
  private wave = 0;
  private clearTimer = 0;
  private score = 0;
  private kills = 0;
  private choices: Upgrade[] = [];
  private upgradeCounts: Record<string, number> = {};
  private rerolls = 0;
  private contract: Contract | null = null;
  private contractTargets = new Set<Enemy>();
  private surge: SurgeState | null = null;
  private surgeVisual: { root: THREE.Group; core: THREE.Mesh; rings: THREE.Mesh[] } | null = null;
  private surgeBuff = 0;
  private record = readRecords();
  private newBest = false;
  private banner: HudState["banner"] = null;
  private bannerId = 0;

  constructor(
    private container: HTMLElement,
    overlay: HTMLElement,
    private onHud: (s: HudState) => void,
  ) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    container.appendChild(this.renderer.domElement);
    this.renderer.domElement.style.display = "block";

    this.scene.background = new THREE.Color(0x090714);
    this.scene.fog = new THREE.Fog(0x090714, 40, 85);
    this.scene.add(new THREE.HemisphereLight(0xaab4ff, 0x2a1a30, 1.4));
    this.sun = new THREE.DirectionalLight(0xfff0dd, 2.2);
    this.sun.position.set(12, 24, 10);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    const sc = this.sun.shadow.camera;
    sc.left = sc.bottom = -30;
    sc.right = sc.top = 30;
    this.scene.add(this.sun);

    this.arena = buildArena(this.scene, R);
    this.fx = new FX(this.scene, overlay);
    this.player = makePlayer(this.loadout.character);
    this.scene.add(this.player.root);
    for (const w of WEAPONS) {
      const m = makeWeapon(w.id);
      m.visible = false;
      this.player.handR.add(m);
      this.weaponMeshes.push(m);
    }
    this.offDagger = makeWeapon("daggers");
    this.offDagger.visible = false;
    this.player.handL.add(this.offDagger);
    this.reset();

    this.reticle = new THREE.Group();
    const rm = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.6, depthWrite: false });
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.34, 0.44, 24), rm);
    ring.rotation.x = -Math.PI / 2;
    this.reticle.add(ring);
    this.scene.add(this.reticle);

    const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
    this.composer = new EffectComposer(this.renderer, target);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.composer.addPass(new UnrealBloomPass(new THREE.Vector2(512, 512), 0.5, 0.4, 0.9));
    this.juice = new ShaderPass({
      uniforms: {
        tDiffuse: { value: null }, uAb: { value: 0 }, uFlash: { value: 0 },
        uColor: { value: new THREE.Color() }, uDanger: { value: 0 }, uSlow: { value: 0 },
      },
      vertexShader: "varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }",
      fragmentShader: `
        uniform sampler2D tDiffuse; uniform float uAb,uFlash,uDanger,uSlow; uniform vec3 uColor; varying vec2 vUv;
        void main(){
          vec2 d = vUv - 0.5;
          float a = uAb * 0.018;
          vec3 c = vec3(texture2D(tDiffuse, vUv + d*a).r, texture2D(tDiffuse, vUv).g, texture2D(tDiffuse, vUv - d*a).b);
          float gray = dot(c, vec3(0.3,0.6,0.1));
          c = mix(c, vec3(gray) * vec3(0.8,0.9,1.3), uSlow * 0.45);
          float v = smoothstep(0.25, 0.8, length(d));
          c *= 1.0 - v * 0.45;
          c = mix(c, vec3(0.5,0.0,0.02), v * uDanger);
          c += uColor * uFlash * (0.25 + v);
          gl_FragColor = vec4(c, 1.0);
        }`,
    });
    this.composer.addPass(this.juice);
    this.composer.addPass(new OutputPass());

    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(container);
    this.resize();
    this.bindInput();
    this.emit();
    this.loop = this.loop.bind(this);
    this.raf = requestAnimationFrame(this.loop);
  }

  // ───────────────────────── public API ─────────────────────────

  start() {
    sfx.unlock();
    if (this.phase === "playing" || this.phase === "paused" || this.phase === "upgrade") this.saveRun();
    this.reset();
    this.mouseMoved = false;
    this.phase = "playing";
    this.nextWave();
    this.emit();
  }

  toMenu() {
    if (this.phase === "playing" || this.phase === "paused" || this.phase === "upgrade") this.saveRun();
    this.reset();
    this.phase = "menu";
    this.emit();
  }

  togglePause() {
    if (this.phase === "playing") this.phase = "paused";
    else if (this.phase === "paused") this.phase = "playing";
    this.attackHeld = false;
    this.keys.clear();
    this.touchMove.set(0, 0);
    this.emit();
  }

  chooseUpgrade(id: string) {
    if (this.phase !== "upgrade") return;
    const upgrade = this.choices.find((u) => u.id === id);
    if (!upgrade || (this.upgradeCounts[id] ?? 0) >= upgrade.maxStacks) return;
    switch (id) {
      case "power": this.power *= 1.2; break;
      case "vigor": this.maxHp += 30; this.hp = this.maxHp; break;
      case "swift": this.moveMul *= 1.12; break;
      case "haste": this.atkSpeed *= 1.15; break;
      case "focus": this.cdMul *= 0.85; break;
      case "leech": this.leech += 0.03; break;
      case "crit": this.critChance += 0.12; break;
      case "rage": this.rageMul *= 1.35; break;
      case "dash": this.maxDashes += 1; this.dashes = this.maxDashes; break;
      case "boom": this.volatile = true; break;
    }
    this.upgradeCounts[id] = (this.upgradeCounts[id] ?? 0) + 1;
    sfx.pickup();
    this.skipUpgrade();
  }

  rerollUpgrades() {
    if (this.phase !== "upgrade" || this.rerolls <= 0) return;
    this.rerolls--;
    this.choices = pickUpgrades(UPGRADES, this.upgradeCounts, this.choices);
    sfx.swap();
    this.emit();
  }

  skipUpgrade() {
    if (this.phase !== "upgrade") return;
    this.choices = [];
    this.rerolls = 0;
    this.phase = "playing";
    this.nextWave();
    this.emit();
  }

  setTouchMove(x: number, y: number) {
    this.touch = true;
    this.touchMove.set(x, y);
  }

  press(cmd: "attackDown" | "attackUp" | "secondary" | "dodge" | "cycle" | SkillId) {
    this.touch = true;
    sfx.unlock();
    if (cmd === "attackUp") this.attackHeld = false;
    if (this.phase !== "playing") return;
    if (cmd === "attackDown") {
      this.attackHeld = true;
      this.buffer = { type: "attack", t: 0.25 };
    } else if (cmd === "secondary") this.buffer = { type: "secondary", t: 0.25 };
    else if (cmd === "dodge") this.dodge();
    else if (cmd === "cycle") this.equip((this.weapon + 1) % WEAPONS.length);
    else if (cmd !== "attackUp") this.useSkill(getSkills(this.loadout.character).findIndex((s) => s.id === cmd));
  }

  cast(i: number) {
    sfx.unlock();
    this.useSkill(i);
  }

  castSecondary() {
    sfx.unlock();
    if (this.phase === "playing") this.buffer = { type: "secondary", t: 0.25 };
  }

  selectCharacter(id: CharacterId) {
    if (this.phase !== "menu" || !CHARACTERS.some((c) => c.id === id)) return;
    this.loadout = chooseCharacter(id, this.loadout);
    writeLoadout(this.loadout);
    sfx.unlock();
    sfx.swap();
    this.reset();
    this.emit();
  }

  selectStarterWeapon(id: WeaponId) {
    if (this.phase !== "menu" || !WEAPONS.some((w) => w.id === id)) return;
    this.loadout = chooseWeapon(id, this.loadout);
    writeLoadout(this.loadout);
    sfx.unlock();
    sfx.swap();
    this.equip(WEAPONS.findIndex((w) => w.id === this.loadout.weapon), true);
    this.emit();
  }

  selectWeapon(i: number) {
    if (this.phase === "playing" && i >= 0 && i < WEAPONS.length) this.equip(i);
  }

  dispose() {
    cancelAnimationFrame(this.raf);
    this.ro.disconnect();
    this.cleanup.forEach((f) => f());
    this.fx.dispose();
    disposeObject(this.scene);
    this.composer.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.renderer.domElement.remove();
  }

  // ───────────────────────── setup ─────────────────────────

  private bindInput() {
    const on = <K extends keyof (WindowEventMap & DocumentEventMap)>(t: EventTarget, type: K, fn: (e: (WindowEventMap & DocumentEventMap)[K]) => void, o?: AddEventListenerOptions) => {
      t.addEventListener(type, fn as EventListener, o);
      this.cleanup.push(() => t.removeEventListener(type, fn as EventListener, o));
    };
    const el = this.renderer.domElement;

    on(window, "keydown", (e) => {
      if (e.code === "Space" || e.code.startsWith("Arrow")) e.preventDefault();
      if (e.repeat) return;
      sfx.unlock();
      if (e.code === "Escape" || e.code === "KeyP") return this.togglePause();
      if (e.code === "KeyM") { sfx.setMuted(!sfx.muted); this.emit(); }
      if (this.phase === "upgrade") {
        const choice = ["Digit1", "Digit2", "Digit3"].indexOf(e.code);
        if (choice >= 0 && this.choices[choice]) this.chooseUpgrade(this.choices[choice].id);
        if (e.code === "KeyR") this.rerollUpgrades();
        return;
      }
      if (this.phase !== "playing") return;
      this.keys.add(e.code);
      const digit = ["Digit1", "Digit2", "Digit3", "Digit4", "Digit5"].indexOf(e.code);
      if (digit >= 0) this.equip(digit);
      if (e.code === "Space") this.dodge();
      if (e.code === "KeyQ") this.useSkill(0);
      if (e.code === "KeyE") this.useSkill(1);
      if (e.code === "KeyR") this.useSkill(2);
      if (e.code === "KeyF") this.useSkill(3);
      if (e.code === "KeyZ") this.useSkill(4);
      if (e.code === "KeyX") this.useSkill(5);
      if (e.code === "KeyC") this.useSkill(6);
      if (e.code === "KeyJ") this.buffer = { type: "attack", t: 0.25 };
      if (e.code === "KeyK" || e.code === "ShiftLeft") this.buffer = { type: "secondary", t: 0.25 };
    });
    on(window, "keyup", (e) => this.keys.delete(e.code));

    const setMouse = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) return;
      this.mouse.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      this.mouseMoved = true;
    };
    on(window, "pointermove", (e) => {
      if (e.pointerType === "mouse") {
        this.touch = false;
        setMouse(e);
      }
    });
    on(el, "pointerdown", (e) => {
      sfx.unlock();
      if (e.pointerType === "touch") return;
      this.touch = false;
      setMouse(e);
      if (this.phase !== "playing") return;
      if (e.button === 0) {
        this.attackHeld = true;
        this.buffer = { type: "attack", t: 0.25 };
      } else if (e.button === 2) this.buffer = { type: "secondary", t: 0.25 };
    });
    on(window, "pointerup", (e) => {
      if (e.pointerType === "mouse" && e.button === 0) this.attackHeld = false;
    });
    on(window, "pointercancel", () => { this.attackHeld = false; this.touchMove.set(0, 0); });
    on(this.container, "contextmenu", (e) => e.preventDefault());
    let wheelAt = 0;
    on(el, "wheel", (e) => {
      e.preventDefault();
      if (this.phase !== "playing" || performance.now() - wheelAt < 150) return;
      wheelAt = performance.now();
      this.equip((this.weapon + (e.deltaY > 0 ? 1 : WEAPONS.length - 1)) % WEAPONS.length);
    }, { passive: false });
    const pauseOnFocusLoss = () => {
      this.keys.clear();
      this.attackHeld = false;
      this.touchMove.set(0, 0);
      if (this.phase === "playing") this.togglePause();
    };
    on(window, "blur", pauseOnFocusLoss);
    on(document, "visibilitychange", () => { if (document.hidden) pauseOnFocusLoss(); });
  }

  private resize() {
    const w = this.container.clientWidth || 1;
    const h = this.container.clientHeight || 1;
    this.renderer.setSize(w, h);
    this.composer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  private reset() {
    this.enemies.forEach((e) => this.removeEnemy(e));
    this.enemies = [];
    this.projectiles.forEach((p) => this.removeObj(p.mesh));
    this.projectiles = [];
    this.pickups.forEach((p) => this.removeObj(p.mesh));
    this.pickups = [];
    this.timers = [];
    this.queue = [];
    this.pos.set(0, 0, 0);
    const character = characterFor(this.loadout.character);
    this.hp = this.maxHp = character.hp;
    this.rage = 0;
    this.action = null;
    this.combo = this.bestCombo = this.comboTimer = 0;
    this.cds = getSkills(character.id).map(() => 0);
    this.secCds = WEAPONS.map(() => 0);
    this.shield = this.shieldTime = 0;
    this.clearShield();
    this.dashes = this.maxDashes = character.dashes;
    this.dashRecharge = this.dashT = this.invuln = this.whirlT = this.ultT = this.slowT = this.hitstop = 0;
    this.perfectUsed = false;
    this.stepReset = 0;
    this.leap = null;
    this.buffer = null;
    this.attackHeld = false;
    this.keys.clear();
    this.touchMove.set(0, 0);
    this.power = character.damage;
    this.moveMul = character.speed;
    this.cdMul = character.cooldown;
    this.atkSpeed = this.rageMul = 1;
    this.leech = 0;
    this.critChance = character.crit;
    this.volatile = false;
    this.wave = this.score = this.kills = this.clearTimer = 0;
    this.spawnTimer = 0;
    this.choices = [];
    this.upgradeCounts = {};
    this.rerolls = 0;
    this.contract = null;
    this.contractTargets.clear();
    this.clearSurge();
    this.surgeBuff = 0;
    this.newBest = false;
    this.banner = null;
    this.facing = 0;
    this.player.root.rotation.set(0, 0, 0);
    this.player.appearance(character.id);
    this.equip(WEAPONS.findIndex((w) => w.id === this.loadout.weapon), true);
  }

  private removeObj(o: THREE.Object3D) {
    this.scene.remove(o);
    disposeObject(o);
  }

  private after(t: number, fn: () => void) {
    this.timers.push({ t, fn });
  }

  private say(text: string, sub = "") {
    this.banner = { text, sub, id: ++this.bannerId };
  }

  private saveRun() {
    if (this.score <= 0 && this.wave <= 0 && this.bestCombo <= 0) return;
    const result = mergeRecords(this.record, { score: this.score, wave: this.wave, combo: this.bestCombo });
    this.record = result.record;
    this.newBest ||= result.newBest;
    writeRecords(this.record);
  }

  private contractEvent(event: ContractEvent, amount = 1) {
    const next = advanceContract(this.contract, event, amount);
    if (next === this.contract) return;
    this.contract = next;
    if (next?.status === "complete") {
      this.score += next.reward;
      this.rage = Math.min(100, this.rage + next.rage);
      sfx.pickup();
      this.fx.number(this.pos, `CONTRACT +${next.reward}`, "#ffd23f", 1.4);
      this.fx.ring(this.pos, 4, 0xffd23f, 0.5);
    }
  }

  private equip(i: number, silent = false) {
    if (!silent && (i === this.weapon || this.leap)) return;
    this.weapon = i;
    this.action = null;
    this.step = 0;
    this.weaponMeshes.forEach((m, j) => (m.visible = i === j));
    this.offDagger.visible = WEAPONS[i].id === "daggers";
    if (!silent) {
      sfx.swap();
      const p = this.pos.clone().setY(1.3);
      this.fx.burst(p, WEAPONS[i].color, { count: 18, speed: 5, gravity: 0, up: 1 });
      this.fx.ring(this.pos, 2, WEAPONS[i].color, 0.3);
    }
  }

  // ───────────────────────── loop ─────────────────────────

  private loop(now: number) {
    this.raf = requestAnimationFrame(this.loop);
    const real = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    let dt = real;
    if (this.phase === "paused") dt = 0;
    else if (this.hitstop > 0) {
      this.hitstop -= real;
      dt = 0;
    } else if (this.slowT > 0) {
      this.slowT -= real;
      dt = real * this.slowScale;
    }
    this.time += dt;

    this.updateAim();
    if (this.phase === "playing" && dt > 0) {
      this.updateTimers(dt);
      this.updatePlayer(dt);
      this.updateSurge(dt);
      this.updateEnemies(dt);
      this.updateProjectiles(dt);
      this.updatePickups(dt);
      this.updateWaves(dt);
    } else if (this.phase !== "playing" && this.phase !== "paused") {
      this.animatePlayer(dt, false);
    }

    this.ambient(dt);
    this.fx.update(dt, this.phase === "paused" ? 0 : real);
    this.updateCamera(real);
    this.fx.updateNumbers(this.phase === "paused" ? 0 : real, this.camera, this.container.clientWidth, this.container.clientHeight);

    const u = this.juice.uniforms;
    u.uAb.value = this.fx.aberration;
    u.uFlash.value = this.fx.flash;
    u.uColor.value.copy(this.fx.flashColor);
    u.uDanger.value = this.phase === "playing" && this.hp < this.maxHp * 0.3 ? 0.35 + Math.sin(now * 0.006) * 0.15 : 0;
    u.uSlow.value = lerp(u.uSlow.value, this.slowT > 0 ? 1 : 0, 0.15);
    this.composer.render();

    this.hudTimer -= real;
    if (this.hudTimer <= 0) {
      this.hudTimer = 0.06;
      if (this.phase === "playing") this.emit();
    }
  }

  private emit() {
    const boss = this.enemies.find((e) => e.kind === "boss");
    this.onHud({
      phase: this.phase,
      hp: Math.max(0, this.hp),
      maxHp: this.maxHp,
      rage: this.rage,
      weapon: this.weapon,
      character: this.loadout.character,
      starterWeapon: this.loadout.weapon,
      shield: this.shield,
      shieldMax: this.loadout.character === "kael" ? ABILITIES.shield.amount : 0,
      shieldTime: this.shieldTime,
      skillCd: [...this.cds],
      skillMax: getSkills(this.loadout.character).map((s) => s.cd * this.cdMul),
      secondaryCd: this.secCds[this.weapon],
      secondaryMax: WEAPONS[this.weapon].secondaryCd * this.cdMul,
      dashes: this.dashes,
      maxDashes: this.maxDashes,
      wave: this.wave,
      enemies: this.enemies.length + this.queue.length,
      score: this.score,
      combo: this.combo,
      comboTimer: this.comboTimer / 3,
      kills: this.kills,
      bestCombo: this.bestCombo,
      boss: boss ? { hp: boss.hp, max: boss.max } : null,
      choices: this.choices,
      blessings: getBlessings(UPGRADES, this.upgradeCounts),
      rerolls: this.rerolls,
      contract: this.contract,
      indicators: this.phase === "playing" ? this.enemyIndicators() : [],
      surge: this.surge,
      surgeMarker: this.phase === "playing" ? this.surgeMarker() : null,
      surgeBuff: this.surgeBuff,
      record: this.record,
      newBest: this.newBest,
      banner: this.banner,
    });
  }

  private enemyIndicators(): EnemyIndicator[] {
    const out: EnemyIndicator[] = [];
    const seen = new Set<string>();
    for (const e of this.enemies) {
      if (e.state === "spawn" || e.dead) continue;
      const p = e.pos.clone().setY(1).project(this.camera);
      if (p.z < -1 || p.z > 1 || Math.abs(p.x) <= 0.83 && Math.abs(p.y) <= 0.72) continue;
      const x = clamp(p.x, -0.9, 0.9);
      const y = clamp(p.y, -0.75, 0.75);
      const key = `${Math.round(x * 10)},${Math.round(y * 10)}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ x: (x + 1) * 50, y: (1 - y) * 50, angle: Math.atan2(-p.y, p.x) * 180 / Math.PI, kind: e.kind });
      if (out.length === 8) break;
    }
    return out;
  }

  private surgeMarker(): SurgeMarker | null {
    if (this.surge?.phase !== "active") return null;
    const p = new THREE.Vector3(this.surge.x, 1, this.surge.z).project(this.camera);
    if (p.z < -1 || p.z > 1 || Math.abs(p.x) <= 0.82 && Math.abs(p.y) <= 0.7) return null;
    const x = clamp(p.x, -0.88, 0.88);
    const y = clamp(p.y, -0.72, 0.72);
    return { x: (x + 1) * 50, y: (1 - y) * 50, angle: Math.atan2(-p.y, p.x) * 180 / Math.PI };
  }

  private updateCamera(real: number) {
    const narrow = clamp(1.25 / this.camera.aspect, 1, 1.8);
    const menu = this.phase === "menu";
    const want = this.pos.clone();
    if (!menu && !this.touch) want.lerp(this.aim, 0.14);
    this.camTarget.lerp(want, 1 - Math.exp(-real * 7));
    if (menu) {
      const a = performance.now() * 0.00012;
      this.camera.position.set(Math.sin(a) * 10, 6, Math.cos(a) * 10);
      this.camera.lookAt(0, 1.2, 0);
    } else {
      const s = this.ultT > 0 ? 1.25 : 1;
      const goal = new THREE.Vector3(0, 17 * narrow * s, 12.5 * narrow * s).add(this.camTarget);
      this.camera.position.lerp(goal, 1 - Math.exp(-real * 8));
      this.camera.lookAt(this.camera.position.x, this.camera.position.y - 17 * narrow * s, this.camera.position.z - 12.5 * narrow * s);
    }
    if (this.phase !== "paused") {
      const t = this.fx.trauma * this.fx.trauma;
      this.camera.position.x += rand(-1, 1) * t * 0.9;
      this.camera.position.y += rand(-1, 1) * t * 0.9;
      this.camera.rotation.z += rand(-1, 1) * t * 0.04;
    }
  }

  private updateAim() {
    if (this.touch || !this.mouseMoved) {
      const e = this.nearest(this.pos, 16);
      if (e) this.aim.copy(e.pos);
      else this.aim.copy(this.pos).addScaledVector(dirOf(this.facing), 6);
    } else {
      const ray = new THREE.Raycaster();
      ray.setFromCamera(this.mouse, this.camera);
      const hit = ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.8), new THREE.Vector3());
      if (hit) this.aim.set(hit.x, 0, hit.z);
    }
    this.reticle.visible = this.phase === "playing";
    this.reticle.position.set(this.aim.x, 0.1, this.aim.z);
    this.reticle.scale.setScalar(1 + Math.sin(performance.now() * 0.008) * 0.08);
  }

  private ambient(dt: number) {
    if (dt <= 0) return;
    this.arena.runes.rotation.y += dt * 0.12;
    for (let i = 0; i < this.arena.braziers.length; i++) {
      if (Math.random() < dt * 8) this.fx.mote(this.arena.braziers[i], i % 2 ? 0xff7a22 : 0x8855ff, 0.14, 0.8, rand(1, 2.5), 0.6);
    }
    if (Math.random() < dt * 14) {
      this.fx.mote(new THREE.Vector3(rand(-R, R), rand(0.2, 3), rand(-R, R)), 0x5544cc, 0.05, 2.5, 0.4);
    }
  }

  private updateTimers(dt: number) {
    const due: (() => void)[] = [];
    for (let i = this.timers.length - 1; i >= 0; i--) {
      this.timers[i].t -= dt;
      if (this.timers[i].t <= 0) due.unshift(this.timers[i].fn), this.timers.splice(i, 1);
    }
    due.forEach((f) => f());
  }

  // ───────────────────────── player ─────────────────────────

  private moveInput() {
    const v = new THREE.Vector3();
    const k = this.keys;
    if (k.has("KeyW") || k.has("ArrowUp")) v.z -= 1;
    if (k.has("KeyS") || k.has("ArrowDown")) v.z += 1;
    if (k.has("KeyA") || k.has("ArrowLeft")) v.x -= 1;
    if (k.has("KeyD") || k.has("ArrowRight")) v.x += 1;
    v.x += this.touchMove.x;
    v.z += this.touchMove.y;
    if (v.lengthSq() > 1) v.normalize();
    return v;
  }

  private updatePlayer(dt: number) {
    for (let i = 0; i < this.cds.length; i++) this.cds[i] = Math.max(0, this.cds[i] - dt);
    for (let i = 0; i < this.secCds.length; i++) this.secCds[i] = Math.max(0, this.secCds[i] - dt);
    if (this.shieldTime > 0) {
      this.shieldTime = Math.max(0, this.shieldTime - dt);
      if (this.shieldTime <= 0 || this.shield <= 0) this.clearShield();
      else if (this.shieldVisual) {
        this.shieldVisual.position.copy(this.pos).setY(1.1);
        this.shieldVisual.rotation.y += dt * 0.7;
      }
    }
    this.invuln = Math.max(0, this.invuln - dt);
    this.ultT = Math.max(0, this.ultT - dt);
    this.surgeBuff = Math.max(0, this.surgeBuff - dt);
    this.stepReset -= dt;
    if (this.stepReset <= 0) this.step = 0;
    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) this.combo = 0;
    }
    if (this.dashes < this.maxDashes) {
      this.dashRecharge += dt;
      if (this.dashRecharge >= 1.4 * this.cdMul) {
        this.dashes++;
        this.dashRecharge = 0;
      }
    }

    const move = this.moveInput();
    const moving = move.lengthSq() > 0.02;

    if (this.leap) {
      const l = this.leap;
      l.t += dt / 0.55;
      const k = Math.min(1, l.t);
      this.pos.lerpVectors(l.from, l.to, k);
      this.pos.y = Math.sin(k * Math.PI) * 5;
      if (k >= 1) {
        this.leap = null;
        this.pos.y = 0;
        this.leapImpact();
      }
    } else if (this.dashT > 0) {
      this.dashT -= dt;
      this.pos.addScaledVector(this.dashDir, 26 * dt);
      for (let i = 0; i < 3; i++) {
        this.fx.mote(this.pos.clone().setY(rand(0.4, 1.8)), WEAPONS[this.weapon].color, 0.22, 0.28, 0, 0.6);
      }
    } else {
      const slow = this.action ? this.action.move : this.whirlT > 0 ? 0.95 : 1;
      this.pos.addScaledVector(move, 8 * this.moveMul * (this.surgeBuff > 0 ? SURGE.speed : 1) * slow * dt);
    }
    this.clampArena(this.pos, 0.6);

    if (!this.action && !this.leap && this.whirlT <= 0) {
      const aimYaw = Math.atan2(this.aim.x - this.pos.x, this.aim.z - this.pos.z);
      this.facing += angleDiff(aimYaw, this.facing) * Math.min(1, dt * 22);
    }

    // input -> actions
    if (this.buffer) {
      this.buffer.t -= dt;
      if (this.buffer.t <= 0) this.buffer = null;
    }
    const free = !this.leap && this.whirlT <= 0 && this.dashT <= 0 && (!this.action || this.action.t / this.action.dur >= this.action.cancel);
    if (free) {
      if (this.buffer?.type === "secondary") {
        this.buffer = null;
        this.secondary();
      } else if (this.buffer?.type === "attack" || this.attackHeld || this.keys.has("KeyJ")) {
        this.buffer = null;
        this.attack();
      }
    }

    if (this.action) {
      const a = this.action;
      a.t += dt * this.atkSpeed;
      const k = Math.min(1, a.t / a.dur);
      if (!a.done && k >= a.hitAt) {
        a.done = true;
        a.onHit();
      }
      if (k >= 1 && this.action === a) this.action = null;
    }

    if (this.whirlT > 0) this.updateWhirl(dt);
    this.animatePlayer(dt, moving);
  }

  private animatePlayer(dt: number, moving: boolean) {
    const p = this.player;
    p.root.position.copy(this.pos);
    p.root.rotation.y = this.facing;
    if (moving) this.walk += dt * 13 * this.moveMul;
    const swing = moving ? Math.sin(this.walk) * 0.8 : 0;
    p.legL.rotation.x = swing;
    p.legR.rotation.x = -swing;
    p.body.position.y = moving ? Math.abs(Math.cos(this.walk)) * 0.1 : Math.sin(this.time * 2.5) * 0.03;
    p.cape.rotation.x = lerp(p.cape.rotation.x, moving || this.dashT > 0 ? 1.0 : 0.22 + Math.sin(this.time * 2) * 0.05, Math.min(1, dt * 8));
    p.body.rotation.set(this.dashT > 0 ? 0.45 : 0, 0, 0);

    const id = WEAPONS[this.weapon].id;
    const k = 1 - Math.exp(-dt * 18);
    const rest = (g: THREE.Group, x: number, y: number) => {
      g.rotation.x = lerp(g.rotation.x, x, k);
      g.rotation.y = lerp(g.rotation.y, y, k);
      g.position.z = lerp(g.position.z, 0, k);
    };
    if (this.whirlT > 0) {
      p.armR.rotation.set(0, -1.5, 0);
      p.armL.rotation.set(0, 1.5, 0);
      p.body.rotation.y = this.time * 26;
    } else if (this.leap) {
      p.armR.rotation.set(-2.4, 0.3, 0);
      p.armL.rotation.set(-2.4, -0.3, 0);
    } else if (this.action) {
      this.action.anim(Math.min(1, this.action.t / this.action.dur));
    } else {
      if (id === "staff") rest(p.armR, -0.3, -0.15);
      else if (id === "bow") rest(p.armR, 0.1, 0.1);
      else if (id === "hammer") rest(p.armR, 0.45, -0.3);
      else rest(p.armR, 0.4 - swing * 0.2, -0.35);
      rest(p.armL, id === "daggers" ? 0.4 : 0.9 + swing * 0.4, id === "daggers" ? 0.35 : 0);
    }
    const blink = this.invuln > 0 && this.dashT <= 0 && this.ultT <= 0 && this.phase === "playing";
    const glowAmt = blink && Math.floor(this.time * 18) % 2 === 0 ? 0.8 : 0;
    p.mats.forEach((m) => m.emissive.setRGB(glowAmt, glowAmt * 0.3, glowAmt * 0.3));
    this.sun.position.set(this.pos.x + 12, 24, this.pos.z + 10);
    this.sun.target.position.copy(this.pos);
    this.sun.target.updateMatrixWorld();
  }

  private clampArena(v: THREE.Vector3, margin: number) {
    const d = Math.hypot(v.x, v.z);
    if (d > R - margin) {
      v.x *= (R - margin) / d;
      v.z *= (R - margin) / d;
    }
  }

  private faceAim() {
    this.facing = Math.atan2(this.aim.x - this.pos.x, this.aim.z - this.pos.z);
  }

  private act(dur: number, hitAt: number, cancel: number, anim: (k: number) => void, onHit: () => void, move = 0.25) {
    this.action = { t: 0, dur, hitAt, cancel, done: false, anim, onHit, move };
  }

  private lunge(dist: number) {
    const e = this.nearest(this.pos, dist + 2.5);
    if (e && flatDist(e.pos, this.pos) < e.radius + 1.6) return;
    this.pos.addScaledVector(dirOf(this.facing), dist);
    this.clampArena(this.pos, 0.6);
  }

  private meleeArc(range: number, arc: number, dmg: number, opts: HitOpts) {
    let n = 0;
    for (const e of [...this.enemies]) {
      if (e.state === "spawn") continue;
      const d = flatDist(e.pos, this.pos);
      if (d > range + e.radius) continue;
      const a = Math.atan2(e.pos.x - this.pos.x, e.pos.z - this.pos.z);
      if (arc < TAU && d > e.radius + 0.8 && Math.abs(angleDiff(a, this.facing)) > arc / 2 + 0.15) continue;
      this.damageEnemy(e, dmg, { from: this.pos, ...opts });
      n++;
    }
    return n;
  }

  private areaHit(center: THREE.Vector3, radius: number, dmg: number, opts: HitOpts = {}) {
    let n = 0;
    for (const e of [...this.enemies]) {
      if (e.state === "spawn" || e.dead) continue;
      if (flatDist(e.pos, center) <= radius + e.radius) {
        this.damageEnemy(e, dmg, { from: center, ...opts });
        n++;
      }
    }
    return n;
  }

  private attack() {
    this.faceAim();
    const id = WEAPONS[this.weapon].id;
    const color = WEAPONS[this.weapon].color;
    const p = this.player;
    const at = () => this.pos.clone().setY(1.2);
    this.stepReset = 1.1;

    if (id === "sword") {
      const s = this.step % 3;
      this.step++;
      if (s < 2) {
        const dir = s === 0 ? 1 : -1;
        this.act(0.36, 0.25, 0.62, (k) => {
          const e = easeOut(seg(k, 0.15, 0.6));
          p.armR.rotation.set(s === 0 ? 0 : 0.15, lerp(-2.1 * dir, 1.8 * dir, e), 0);
          p.body.rotation.y = lerp(-0.5 * dir, 0.5 * dir, e) * (1 - seg(k, 0.7, 1));
        }, () => {
          sfx.swing(s === 0 ? 1 : 1.2);
          this.lunge(0.6);
          this.fx.slash(at(), this.facing, 2.9, 3.9, color, dir, 0.28, dir * 0.12);
          this.meleeArc(3.6, 2.7, 22 + s * 3, { knock: 7, stop: 0.045, color });
        });
      } else {
        this.act(0.55, 0.28, 0.75, (k) => {
          p.armR.rotation.set(0, -1.5, 0);
          p.body.rotation.y = easeOut(seg(k, 0.08, 0.7)) * TAU;
          p.body.position.y = Math.sin(seg(k, 0, 0.7) * Math.PI) * 0.6;
        }, () => {
          sfx.swing(0.7);
          sfx.heavySwing();
          this.lunge(1.2);
          this.fx.slash(at(), this.facing, TAU, 4.6, color, 1, 0.36);
          this.fx.slash(at().setY(0.7), this.facing + Math.PI, TAU, 3.6, 0xffffff, 1, 0.3);
          this.fx.ring(this.pos, 5, color);
          if (this.meleeArc(4.3, TAU, 46, { knock: 16, stop: 0.1, color })) {
            this.fx.shake(0.35);
            this.fx.aberration = 0.8;
          }
        });
      }
    } else if (id === "hammer") {
      const s = this.step % 2;
      this.step++;
      if (s === 0) {
        this.act(0.7, 0.42, 0.75, (k) => {
          const wind = easeOut(seg(k, 0, 0.32));
          const hit = easeOut(seg(k, 0.34, 0.58));
          p.armR.rotation.set(0, lerp(lerp(0, -2.5, wind), 1.9, hit), 0);
          p.body.rotation.y = lerp(-0.8 * wind, 0.8, hit) * (1 - seg(k, 0.75, 1));
        }, () => {
          sfx.heavySwing();
          this.lunge(0.8);
          this.fx.slash(at(), this.facing, 3.6, 4.5, color, 1, 0.36, 0.1);
          if (this.meleeArc(4.2, 3.4, 52, { knock: 17, stop: 0.09, color })) this.fx.shake(0.35);
        });
      } else {
        this.act(0.82, 0.55, 0.85, (k) => {
          const wind = easeOut(seg(k, 0, 0.42));
          const hit = seg(k, 0.45, 0.56);
          p.armR.rotation.set(lerp(lerp(0.4, -2.3, wind), 0.75, hit * hit), 0.35, 0);
          p.body.rotation.x = -0.25 * wind * (1 - hit) + 0.45 * hit * (1 - seg(k, 0.75, 1));
        }, () => {
          const c = this.pos.clone().addScaledVector(dirOf(this.facing), 2.6);
          this.slamFx(c, 3.8, color);
          this.areaHit(c, 3.6, 80, { knock: 14, stop: 0.12, stun: 0.6, color });
        }, 0.1);
      }
    } else if (id === "daggers") {
      const s = this.step % 4;
      this.step++;
      const finisher = s === 3;
      const dir = s % 2 === 0 ? 1 : -1;
      this.act(finisher ? 0.34 : 0.19, 0.3, finisher ? 0.8 : 0.7, (k) => {
        const e = easeOut(seg(k, 0.05, 0.55));
        if (finisher) {
          p.armR.rotation.set(lerp(-1, 0.6, e), lerp(-1.6, 0.7, e), 0);
          p.armL.rotation.set(lerp(-1, 0.6, e), lerp(1.6, -0.7, e), 0);
        } else {
          const arm = dir === 1 ? p.armR : p.armL;
          const other = dir === 1 ? p.armL : p.armR;
          arm.rotation.set(0, lerp(-1.4 * dir, 0.9 * dir, e), 0);
          arm.position.z = Math.sin(e * Math.PI) * 0.35;
          other.rotation.set(0.5, -0.4 * dir, 0);
          other.position.z = 0;
          p.body.rotation.y = 0.35 * dir * e;
        }
      }, () => {
        sfx.swing(1.7 + s * 0.1);
        this.lunge(finisher ? 1.3 : 0.45);
        this.fx.slash(at(), this.facing, 2.2, 3, color, dir, 0.18, dir * 0.3);
        if (finisher) this.fx.slash(at(), this.facing, 2.2, 3.4, 0xffffff, -1, 0.24, -0.45);
        const n = this.meleeArc(2.9, 2, finisher ? 30 : 12, { knock: finisher ? 10 : 2.5, crit: 0.2, stop: finisher ? 0.08 : 0.025, color });
        if (n && finisher) this.fx.shake(0.22);
      }, 0.55);
    } else if (id === "bow") {
      this.act(0.34, 0.45, 0.85, (k) => {
        const rel = seg(k, 0.45, 0.6);
        p.armR.rotation.set(0.05, 0.25, 0);
        p.armR.position.z = -0.15 * rel * (1 - seg(k, 0.6, 1));
        p.armL.rotation.set(0.05, -0.7, 0);
        p.armL.position.z = lerp(0, -0.45, seg(k, 0, 0.45)) * (1 - rel);
      }, () => {
        sfx.shoot();
        this.fireArrow(this.facing, 26, 2);
        this.fx.burst(at().addScaledVector(dirOf(this.facing), 1.2), color, { count: 5, speed: 4, gravity: 0 });
      }, 0.6);
    } else {
      this.act(0.5, 0.42, 0.85, (k) => {
        const e = seg(k, 0.3, 0.45);
        p.armR.rotation.set(lerp(lerp(-0.3, -1.3, easeOut(seg(k, 0, 0.3))), 0.15, e), 0, 0);
        p.armL.rotation.set(-0.3, -0.5, 0);
      }, () => {
        sfx.fire();
        const d = dirOf(this.facing);
        const m = new THREE.Mesh(new THREE.IcosahedronGeometry(0.38, 1), new THREE.MeshBasicMaterial({ color: 0xffaa44 }));
        this.shoot(m, at().addScaledVector(d, 1.3), d.multiplyScalar(22), {
          damage: 34, radius: 0.5, life: 1.2, color, explode: 2.6, knock: 8,
        });
      }, 0.45);
    }
  }

  private secondary() {
    const w = WEAPONS[this.weapon];
    if (this.secCds[this.weapon] > 0) return;
    this.secCds[this.weapon] = w.secondaryCd * this.cdMul;
    this.faceAim();
    const p = this.player;
    const color = w.color;
    const at = () => this.pos.clone().setY(1.2);

    if (w.id === "sword") {
      this.act(0.45, 0.35, 0.7, (k) => {
        const e = easeOut(seg(k, 0.25, 0.55));
        p.armR.rotation.set(lerp(0.7, -0.9, e), lerp(-1.8, 1.2, e), 0);
      }, () => {
        sfx.swing(0.6);
        sfx.zap();
        const d = dirOf(this.facing);
        const m = new THREE.Group();
        const geo = new THREE.TorusGeometry(2.2, 0.18, 4, 32, Math.PI * 0.75);
        const t = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
        t.rotation.set(Math.PI / 2, 0, Math.PI / 2 - Math.PI * 0.375);
        t.position.z = -1.8;
        t.scale.z = 0.4;
        m.add(t);
        this.shoot(m, at().addScaledVector(d, 1.5), d.multiplyScalar(24), {
          damage: 55, radius: 2.1, life: 0.85, color, pierce: 99, knock: 12,
        });
        this.fx.slash(at(), this.facing, 2.6, 3.8, color, 1, 0.3, -0.6);
        this.fx.shake(0.2);
      });
    } else if (w.id === "hammer") {
      const to = this.aim.clone();
      const d = to.clone().sub(this.pos);
      if (d.length() > 11) to.copy(this.pos).addScaledVector(d.normalize(), 11);
      this.clampArena(to, 0.6);
      this.action = null;
      this.leap = { from: this.pos.clone(), to, t: 0 };
      this.invuln = Math.max(this.invuln, 0.65);
      sfx.dash();
      this.fx.ring(this.pos, 2.5, color, 0.3);
    } else if (w.id === "daggers") {
      const e = this.nearest(this.aim, 7);
      const from = this.pos.clone();
      if (e && flatDist(e.pos, this.pos) < 14) {
        const d = e.pos.clone().sub(this.pos).setY(0).normalize();
        this.pos.copy(e.pos).addScaledVector(d, e.radius + 0.8).setY(0);
        this.facing = Math.atan2(-d.x, -d.z);
      } else {
        const d = this.aim.clone().sub(this.pos);
        this.pos.addScaledVector(d.normalize(), Math.min(7, flatDist(this.aim, this.pos)));
      }
      this.clampArena(this.pos, 0.6);
      sfx.dash();
      for (let i = 0; i <= 12; i++) {
        this.fx.mote(from.clone().lerp(this.pos, i / 12).setY(1.2), color, 0.35, 0.3 + i * 0.015, 0, 0.3);
      }
      this.fx.burst(from.setY(1), 0x662266, { count: 20, speed: 4, gravity: -3, size: 0.25 });
      this.invuln = Math.max(this.invuln, 0.4);
      this.act(0.28, 0.2, 0.8, (k) => {
        const s = easeOut(seg(k, 0, 0.5));
        p.armR.rotation.set(lerp(-1.2, 0.6, s), lerp(-1.5, 0.8, s), 0);
        p.armL.rotation.set(lerp(-1.2, 0.6, s), lerp(1.5, -0.8, s), 0);
      }, () => {
        sfx.swing(2);
        this.fx.slash(at(), this.facing, 3, 3.4, color, 1, 0.25, 0.6);
        this.fx.slash(at(), this.facing, 3, 3.4, 0xffffff, -1, 0.25, -0.6);
        if (this.meleeArc(3, 3, 48, { knock: 6, crit: 1, stop: 0.1, color })) this.fx.shake(0.3);
      });
    } else if (w.id === "bow") {
      this.act(0.5, 0.45, 0.8, (k) => {
        p.armR.rotation.set(lerp(-0.6, 0.05, seg(k, 0, 0.4)), 0.25, 0);
        p.armL.rotation.set(0, -0.7, 0);
        p.armL.position.z = -0.45 * seg(k, 0, 0.4) * (1 - seg(k, 0.45, 0.55));
      }, () => {
        sfx.shoot();
        sfx.zap();
        for (let i = -4; i <= 4; i++) this.fireArrow(this.facing + i * 0.12, 26, 3);
        this.pos.addScaledVector(dirOf(this.facing), -1.5);
        this.clampArena(this.pos, 0.6);
        this.fx.shake(0.25);
        this.fx.ring(this.pos, 3, color, 0.3);
      });
    } else {
      this.act(0.42, 0.35, 0.75, (k) => {
        p.armR.rotation.set(lerp(-1.5, 0, seg(k, 0.2, 0.35)), 0, 0);
        p.armL.rotation.set(lerp(-1.5, 0, seg(k, 0.2, 0.35)), 0, 0);
      }, () => this.chainLightning());
    }
  }

  private chainLightning() {
    sfx.zap();
    let from = this.pos.clone().setY(1.5).addScaledVector(dirOf(this.facing), 1.4);
    let search = this.aim;
    let range = 8;
    const used = new Set<Enemy>();
    for (let i = 0; i < 7; i++) {
      const e = this.nearest(search, range, used) ?? (i === 0 ? this.nearest(this.pos, 13) : null);
      if (!e) break;
      used.add(e);
      const to = e.pos.clone().setY(1.2);
      const a = from.clone();
      this.after(i * 0.055, () => {
        this.fx.lightning(a, to);
        this.fx.lightning(a, to, 0xffffff);
        this.fx.burst(to, 0x88ccff, { count: 10 });
        this.fx.light(to, 0x66aaff, 40, 0.2);
        sfx.zap();
        if (!e.dead) this.damageEnemy(e, 48, { knock: 2, stun: 0.7, stop: i === 0 ? 0.06 : 0, color: 0x88ccff });
      });
      from = to;
      search = e.pos;
      range = 8;
    }
    if (!used.size) {
      this.fx.lightning(from, this.aim.clone().setY(0.2));
      this.fx.burst(this.aim.clone().setY(0.3), 0x88ccff);
    } else this.fx.shake(0.3);
  }

  private leapImpact() {
    const c = this.pos.clone();
    this.slamFx(c, 6, 0xffaa33);
    this.fx.pillar(c, 1.6, 0xffaa33, 0.35, 6);
    this.areaHit(c, 5.5, 85, { knock: 20, stop: 0.13, stun: 1, color: 0xffaa33 });
    this.fx.shake(0.3);
  }

  private slamFx(c: THREE.Vector3, radius: number, color: number) {
    sfx.slam();
    sfx.explosion();
    this.fx.ring(c, radius * 1.2, color, 0.45);
    this.fx.ring(c, radius * 0.8, 0xffffff, 0.3);
    this.fx.sphere(c.clone().setY(0.3), radius * 0.5, color, 0.22);
    this.fx.scorch(c, radius * 0.6);
    this.fx.chunks(c.clone().setY(0.2), 0x55506e, 22, 0.25, 10);
    this.fx.burst(c.clone().setY(0.4), color, { count: 40, speed: 14, size: 0.15 });
    this.fx.light(c, color, 60, 0.35);
    this.fx.shake(0.55);
    this.fx.aberration = 1;
  }

  private dodge() {
    if (this.dashes <= 0 || this.dashT > 0 || this.leap || this.phase !== "playing") return;
    this.dashes--;
    const m = this.moveInput();
    this.dashDir.copy(m.lengthSq() > 0.02 ? m.normalize() : dirOf(this.facing));
    this.dashT = 0.2;
    this.invuln = Math.max(this.invuln, 0.34);
    this.perfectUsed = false;
    this.action = null;
    sfx.dash();
    this.fx.ring(this.pos, 1.8, 0xaaddff, 0.25);
  }

  private useSkill(i: number) {
    const s = getSkills(this.loadout.character)[i];
    if (!s || this.phase !== "playing" || this.leap || this.ultT > 0) return;
    if (s.id === "ult") {
      if (this.rage < 100) return;
      this.rage = 0;
      this.ultimate();
      this.emit();
      return;
    }
    if (this.cds[i] > 0) return;
    this.cds[i] = s.cd * this.cdMul;
    this.action = null;

    if (s.id === "whirl") {
      this.whirlT = 2.2;
      this.whirlTick = 0;
      this.say("WHIRLWIND");
    } else if (s.id === "frost") {
      sfx.frost();
      this.say("FROST NOVA");
      const c = this.pos.clone();
      this.fx.ring(c, 9, 0x88ddff, 0.55);
      this.fx.ring(c, 7, 0xffffff, 0.4);
      this.fx.sphere(c.clone().setY(0.8), 7, 0x2266aa, 0.4);
      this.fx.burst(c.clone().setY(0.8), 0xaaeeff, { count: 80, speed: 18, gravity: 4, drag: 3 });
      this.fx.light(c, 0x66ccff, 70, 0.6);
      this.fx.screenFlash(0x66ccff, 0.3);
      this.fx.shake(0.4);
      for (let n = 0; n < 36; n++) {
        const a = rand(0, TAU);
        const d = rand(2, 7.5);
        const mat = new THREE.MeshStandardMaterial({ color: 0xbbeeff, emissive: 0x3388cc, transparent: true, opacity: 0.85, flatShading: true });
        const spike = new THREE.Mesh(new THREE.ConeGeometry(0.25, rand(1, 2.2), 5), mat);
        spike.position.set(c.x + Math.cos(a) * d, 0, c.z + Math.sin(a) * d);
        spike.rotation.set(rand(-0.3, 0.3), 0, rand(-0.3, 0.3));
        this.fx.add(spike, 1.6, (k) => {
          spike.scale.y = easeOut(seg(k, 0, 0.1 + d * 0.015));
          mat.opacity = 0.85 * (1 - seg(k, 0.6, 1));
        });
      }
      for (const e of this.enemies) {
        if (e.state !== "spawn" && flatDist(e.pos, c) < 8.5 + e.radius) this.freeze(e, e.kind === "boss" ? 1.2 : 3);
      }
      this.areaHit(c, 8.5, 30, { stop: 0.1, color: 0x88ddff });
    } else if (s.id === "meteor") {
      this.meteor();
    } else if (s.id === "pulse") {
      this.riftPulse();
    } else if (s.id === "siphon") {
      this.soulSiphon();
    } else if (s.id === "signature") {
      if (this.loadout.character === "kael") this.aegis();
      else if (this.loadout.character === "nyx") this.shadowClone();
      else this.solarFlare();
    }
    this.emit();
  }

  private clearShield() {
    this.shield = this.shieldTime = 0;
    if (this.shieldVisual) this.removeObj(this.shieldVisual);
    this.shieldVisual = null;
  }

  private riftPulse() {
    const c = this.pos.clone();
    this.say("RIFT PULSE", "escape the swarm");
    this.invuln = Math.max(this.invuln, ABILITIES.pulse.invuln);
    sfx.rift();
    this.fx.ring(c, 7, 0x66eeff, 0.5);
    this.fx.ring(c, 4.5, 0xffffff, 0.35);
    this.fx.sphere(c.clone().setY(0.8), 5.5, 0x4488ff, 0.35);
    this.fx.burst(c.clone().setY(1), 0x88eeff, { count: 62, speed: 16, size: 0.16, gravity: 2 });
    this.fx.light(c, 0x66eeff, 55, 0.4);
    this.fx.shake(0.28);
    this.areaHit(c, ABILITIES.pulse.radius, ABILITIES.pulse.damage, { knock: 24, stun: 0.75, stop: 0.06, color: 0x66eeff });
  }

  private soulSiphon() {
    const c = this.pos.clone();
    this.say("SOUL SIPHON", "steal their strength");
    sfx.rift();
    this.fx.ring(c, 8, 0xd48bff, 0.55);
    this.fx.ring(c, 5, 0x6e39bb, 0.45);
    this.fx.sphere(c.clone().setY(0.8), 6, 0x8e42cc, 0.3);
    const targets = this.enemies.filter((e) => e.state !== "spawn" && !e.dead && flatDist(e.pos, c) <= ABILITIES.siphon.radius + e.radius);
    for (const e of targets.slice(0, 8)) {
      const to = e.pos.clone().setY(1.2);
      this.fx.lightning(to, c.clone().setY(1.3), 0xd48bff);
      this.fx.burst(to, 0xba66ff, { count: 13, speed: 6, gravity: -2 });
    }
    const hits = this.areaHit(c, ABILITIES.siphon.radius, ABILITIES.siphon.damage, { knock: 3, color: 0xd48bff });
    if (hits) {
      const heal = siphonHealing(hits, this.hp, this.maxHp);
      if (heal > 0) {
        this.hp += heal;
        this.fx.number(c, `+${Math.ceil(heal)} HP`, "#c89bff", 1.3);
        sfx.pickup();
      }
    }
  }

  private aegis() {
    const c = this.pos.clone();
    this.say("AEGIS FIELD", "35 damage absorbed · 6 seconds");
    this.clearShield();
    this.shield = ABILITIES.shield.amount;
    this.shieldTime = ABILITIES.shield.duration;
    const root = new THREE.Group();
    const shell = new THREE.Mesh(new THREE.IcosahedronGeometry(1.45, 1), new THREE.MeshBasicMaterial({ color: 0x77ddff, wireframe: true, transparent: true, opacity: 0.28, blending: THREE.AdditiveBlending, depthWrite: false }));
    const ring = new THREE.Mesh(new THREE.RingGeometry(1.2, 1.32, 48), new THREE.MeshBasicMaterial({ color: 0x77ddff, transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = -0.95;
    root.add(shell, ring);
    root.position.copy(c).setY(1.1);
    this.scene.add(root);
    this.shieldVisual = root;
    sfx.rift();
    this.fx.ring(c, 4.5, 0x77ddff, 0.45);
    this.fx.burst(c.clone().setY(1), 0x77ddff, { count: 34, speed: 8, gravity: 0 });
    this.areaHit(c, ABILITIES.shield.radius, ABILITIES.shield.damage, { knock: 10, stun: 0.4, color: 0x77ddff });
  }

  private shadowEcho(at: THREE.Vector3, facing: number, color = 0xd58bff) {
    const group = new THREE.Group();
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending, depthWrite: false });
    const part = (w: number, h: number, d: number, x: number, y: number, z = 0) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      m.position.set(x, y, z);
      group.add(m);
    };
    part(0.6, 0.75, 0.35, 0, 1.15);
    part(0.42, 0.42, 0.38, 0, 1.8);
    part(0.19, 0.66, 0.24, -0.18, 0.45);
    part(0.19, 0.66, 0.24, 0.18, 0.45);
    part(0.18, 0.65, 0.2, -0.43, 1.2, 0.15);
    part(0.18, 0.65, 0.2, 0.43, 1.2, 0.15);
    group.position.copy(at).setY(0.1);
    group.rotation.y = facing;
    this.fx.add(group, 0.6, (k) => {
      mat.opacity = (1 - k) * 0.75;
      group.position.y = 0.1 + Math.sin(k * Math.PI) * 0.28;
    });
  }

  private shadowClone() {
    this.faceAim();
    const c = this.pos.clone();
    const d = dirOf(this.facing);
    const side = new THREE.Vector3(d.z, 0, -d.x);
    this.say("SHADOW CLONE", "two echoes, one target");
    this.invuln = Math.max(this.invuln, 0.4);
    sfx.dash();
    for (const sign of [-1, 1]) {
      const at = c.clone().addScaledVector(side, 2.8 * sign).addScaledVector(d, 2.2);
      this.clampArena(at, 1);
      this.shadowEcho(at, this.facing);
      this.fx.ring(at, 3.4, 0xd58bff, 0.35);
      this.fx.slash(at.clone().setY(1), this.facing, 3.3, 3.1, 0xd58bff, sign, 0.3, sign * 0.25);
      this.areaHit(at, ABILITIES.shadow.radius, ABILITIES.shadow.damage, { knock: 7, stun: 0.55, color: 0xd58bff });
    }
  }

  private solarFlare() {
    this.faceAim();
    const c = this.pos.clone();
    const d = dirOf(this.facing);
    this.say("SOLAR FLARE", "three chained explosions");
    sfx.fire();
    for (let i = 0; i < 3; i++) {
      const at = c.clone().addScaledVector(d, 3.2 + i * 3.1);
      this.clampArena(at, 1);
      this.fx.ring(at, 3, 0xff9e46, 0.35 + i * 0.12);
      this.after(i * 0.19, () => {
        sfx.explosion();
        this.fx.sphere(at.clone().setY(0.8), 3, 0xffa348, 0.32);
        this.fx.ring(at, 4.5, 0xffcc66, 0.4);
        this.fx.burst(at.clone().setY(0.8), 0xff8b3e, { count: 32, speed: 12, size: 0.17 });
        this.fx.light(at, 0xff8b3e, 42, 0.3);
        this.areaHit(at, ABILITIES.flare.radius, ABILITIES.flare.damage, { knock: 11, color: 0xff9e46 });
      });
    }
  }

  private updateWhirl(dt: number) {
    this.whirlT -= dt;
    this.whirlTick -= dt;
    sfx.whirl();
    for (const e of this.enemies) {
      const d = flatDist(e.pos, this.pos);
      if (e.state !== "spawn" && d < 8 && d > 2.2) {
        const pull = (e.kind === "boss" ? 0.8 : 6 / e.mass) * dt;
        e.pos.x += ((this.pos.x - e.pos.x) / d) * pull;
        e.pos.z += ((this.pos.z - e.pos.z) / d) * pull;
      }
    }
    const color = WEAPONS[this.weapon].color;
    for (let i = 0; i < 2; i++) {
      const a = rand(0, TAU);
      const d = rand(1.5, 5);
      this.fx.mote(new THREE.Vector3(this.pos.x + Math.cos(a) * d, rand(0.2, 2.5), this.pos.z + Math.sin(a) * d), color, 0.14, 0.25, 3);
    }
    if (this.whirlTick <= 0) {
      this.whirlTick = 0.17;
      this.fx.slash(this.pos.clone().setY(rand(0.7, 1.7)), rand(0, TAU), 4.6, rand(3.8, 4.8), color, 1, 0.24, rand(-0.12, 0.12));
      if (this.meleeArc(4.5, TAU, 15, { knock: 1, stop: 0.012, color })) this.fx.shake(0.1);
      if (this.whirlT <= 0.17) {
        this.fx.ring(this.pos, 7, color);
        this.meleeArc(5, TAU, 30, { knock: 20, stop: 0.08, color });
        this.fx.shake(0.4);
      }
    }
  }

  private meteor() {
    const target = this.aim.clone().setY(0);
    this.clampArena(target, 1);
    this.say("METEOR");
    sfx.fire();
    const tele = this.telegraph(target, 5.5, 0xff8822);
    const rock = new THREE.Group();
    rock.add(new THREE.Mesh(new THREE.DodecahedronGeometry(1.5, 0), new THREE.MeshStandardMaterial({ color: 0x552211, emissive: 0xff4400, emissiveIntensity: 1.4, flatShading: true })));
    const start = target.clone().add(new THREE.Vector3(-9, 24, -6));
    const dur = 0.85;
    this.fx.add(rock, dur, (k) => {
      rock.position.lerpVectors(start, target, k * k);
      rock.rotation.set(k * 9, k * 6, 0);
      tele.set(k);
      if (k > 0) for (let i = 0; i < 3; i++) this.fx.mote(rock.position, i ? 0xff5511 : 0xffcc33, 0.6, 0.35, 1, 1.5);
    });
    this.after(dur, () => {
      this.removeObj(tele.group);
      sfx.explosion();
      sfx.slam();
      this.fx.sphere(target.clone().setY(1), 6, 0xff6611, 0.45);
      this.fx.sphere(target.clone().setY(1), 3, 0xffee88, 0.3);
      this.fx.pillar(target, 3, 0xff7722, 0.6, 14);
      this.fx.ring(target, 9, 0xff8833, 0.6);
      this.fx.scorch(target, 4.5);
      this.fx.burst(target.clone().setY(1), 0xff6611, { count: 110, speed: 20, size: 0.22, life: 0.9 });
      this.fx.chunks(target.clone().setY(0.3), 0x4a2a20, 30, 0.35, 14);
      this.fx.light(target, 0xff6611, 120, 0.7);
      this.fx.screenFlash(0xff7722, 0.45);
      this.fx.shake(0.9);
      this.fx.aberration = 1.5;
      this.areaHit(target, 5.5, 130, { knock: 22, stop: 0.14, stun: 0.5, color: 0xff6622 });
      for (let i = 1; i <= 9; i++) {
        this.after(i * 0.4, () => {
          this.areaHit(target, 4, 9, { color: 0xff6622, quiet: true });
          for (let j = 0; j < 16; j++) {
            const a = rand(0, TAU);
            const d = Math.sqrt(Math.random()) * 4.2;
            this.fx.mote(new THREE.Vector3(target.x + Math.cos(a) * d, 0.3, target.z + Math.sin(a) * d), j % 3 ? 0xff5511 : 0xffbb22, 0.28, 0.6, rand(1, 4));
          }
        });
      }
    });
  }

  private phantomSword(at: THREE.Vector3) {
    const color = Math.random() > 0.5 ? 0xffdd66 : 0x88ddff;
    const g = new THREE.Group();
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.35, 2.8, 0.08), mat);
    blade.position.y = 1.6;
    const guard = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.15, 0.15), mat);
    guard.position.y = 3;
    g.add(blade, guard);
    g.rotation.y = rand(0, TAU);
    this.fx.add(g, 0.75, (k) => {
      const fall = seg(k, 0, 0.25);
      g.position.set(at.x, (1 - fall * fall) * 14, at.z);
      mat.opacity = 1 - seg(k, 0.5, 1);
    });
    this.after(0.19, () => {
      this.fx.ring(at, 2.6, color, 0.3);
      this.fx.burst(at.clone().setY(0.4), color, { count: 14, speed: 10 });
      this.areaHit(at, 2.3, 34, { knock: 4, stun: 0.5, color });
      this.fx.shake(0.14);
      sfx.hit();
    });
  }

  private ultimate() {
    sfx.ultimate();
    this.say(characterFor(this.loadout.character).ultimate.name.toUpperCase(), "ultimate unleashed");
    this.ultT = 3;
    this.invuln = 3.4;
    this.slowT = 2.6;
    this.slowScale = 0.55;
    if (this.loadout.character === "nyx") { this.eclipse(); return; }
    if (this.loadout.character === "solara") { this.supernova(); return; }
    this.fx.screenFlash(0xffdd66, 0.6);
    this.fx.pillar(this.pos, 1.5, 0xffdd66, 0.9, 20);
    this.fx.ring(this.pos, 14, 0xffdd66, 0.8);
    for (let i = 0; i < 42; i++) {
      this.after(0.25 + i * 0.032, () => {
        const targets = this.enemies.filter((e) => e.state !== "spawn");
        let at: THREE.Vector3;
        if (targets.length && i % 3 !== 2) at = targets[i % targets.length].pos.clone();
        else at = this.pos.clone().add(new THREE.Vector3(rand(-11, 11), 0, rand(-9, 9)));
        this.phantomSword(at.setY(0));
      });
    }
    this.after(1.85, () => {
      sfx.explosion();
      sfx.slam();
      const c = this.pos.clone();
      this.fx.sphere(c.clone().setY(1), 14, 0xaa8833, 0.5);
      this.fx.ring(c, 24, 0xffffff, 0.7);
      this.fx.ring(c, 19, 0xffdd66, 0.8);
      this.fx.burst(c.clone().setY(1.5), 0xffdd66, { count: 140, speed: 28, size: 0.2, life: 0.9, gravity: 5 });
      this.fx.screenFlash(0xffffff, 0.8);
      this.fx.shake(1);
      this.fx.aberration = 2;
      this.areaHit(c, 22, 100, { knock: 24, stop: 0.2, color: 0xffdd66 });
    });
  }

  private eclipse() {
    const c = this.pos.clone();
    this.fx.screenFlash(0x9e57ff, 0.5);
    this.fx.sphere(c.clone().setY(1), 11, 0x6426ad, 0.65);
    this.fx.ring(c, 15, 0xd58bff, 0.7);
    for (let i = 0; i < 18; i++) {
      this.after(0.15 + i * 0.07, () => {
        const targets = this.enemies.filter((e) => e.state !== "spawn" && !e.dead);
        const at = targets.length ? targets[i % targets.length].pos.clone() : c.clone().add(new THREE.Vector3(rand(-9, 9), 0, rand(-9, 9)));
        this.shadowEcho(at, this.facing);
        this.fx.slash(at.clone().setY(1), this.facing + i, 3.7, 3.5, 0xd58bff, i % 2 ? -1 : 1, 0.28);
        this.fx.burst(at.clone().setY(1), 0xd58bff, { count: 15, speed: 8 });
        this.areaHit(at, 3.3, 35, { knock: 4, stun: 0.4, color: 0xd58bff });
      });
    }
    this.after(1.65, () => {
      sfx.explosion();
      this.fx.ring(c, 20, 0xffffff, 0.65);
      this.fx.ring(c, 16, 0xd58bff, 0.7);
      this.fx.burst(c.clone().setY(1), 0xd58bff, { count: 100, speed: 25, size: 0.2 });
      this.fx.shake(0.85);
      this.areaHit(c, 17, 95, { knock: 20, stop: 0.15, color: 0xd58bff });
    });
  }

  private supernova() {
    const c = this.pos.clone();
    this.fx.screenFlash(0xff8e44, 0.65);
    this.fx.pillar(c, 2, 0xffb54f, 0.8, 20);
    for (let i = 0; i < 3; i++) {
      this.after(0.2 + i * 0.55, () => {
        const radius = [7, 13, 20][i];
        sfx.explosion();
        this.fx.ring(c, radius, i === 2 ? 0xffffff : 0xffb54f, 0.6);
        this.fx.ring(c, radius * 0.8, 0xff6e36, 0.5);
        this.fx.sphere(c.clone().setY(1), radius * 0.75, 0xff8e44, 0.38);
        this.fx.burst(c.clone().setY(1), 0xffa348, { count: 65 + i * 20, speed: 19 + i * 3, size: 0.18 });
        this.fx.light(c, 0xff8e44, 75, 0.5);
        this.fx.shake(0.3 + i * 0.2);
        this.areaHit(c, radius, [60, 75, 100][i], { knock: 12 + i * 5, stop: i === 2 ? 0.12 : 0.04, color: 0xffa348 });
      });
    }
  }

  private hurtPlayer(dmg: number, from: THREE.Vector3) {
    if (this.phase !== "playing") return;
    if (this.invuln > 0) {
      if (this.dashT > 0 && !this.perfectUsed) {
        this.perfectUsed = true;
        this.slowT = 1.1;
        this.slowScale = 0.3;
        this.rage = Math.min(100, this.rage + 15);
        this.dashes = Math.min(this.maxDashes, this.dashes + 1);
        this.contractEvent("perfect");
        sfx.perfect();
        this.fx.number(this.pos, "PERFECT!", "#7ff6ff", 1.6);
        this.fx.ring(this.pos, 5, 0x7ff6ff, 0.6);
      }
      return;
    }
    const incoming = dmg * characterFor(this.loadout.character).reduction;
    const absorbed = absorbDamage(this.shield, incoming);
    const blocked = absorbed.blocked;
    if (blocked > 0) {
      this.shield = absorbed.shield;
      this.fx.number(this.pos, `-${Math.ceil(blocked)} SHIELD`, "#77ddff", 1.15);
      this.fx.ring(this.pos, 2.2, 0x77ddff, 0.3);
      if (this.shield <= 0) this.clearShield();
    }
    const remaining = absorbed.remaining;
    if (remaining <= 0) { this.invuln = 0.3; return; }
    this.hp -= remaining;
    this.invuln = 0.45;
    this.combo = 0;
    this.comboTimer = 0;
    this.contractEvent("hurt");
    sfx.hurt();
    this.fx.number(this.pos, `-${Math.round(remaining)}`, "#ff4455", 1.3);
    this.fx.burst(this.pos.clone().setY(1.3), 0xff2233, { count: 16 });
    this.fx.screenFlash(0xff0022, 0.4);
    this.fx.shake(0.45);
    this.fx.aberration = 1.2;
    this.hitstop = Math.max(this.hitstop, 0.05);
    const d = this.pos.clone().sub(from).setY(0).normalize();
    if (!this.leap) this.pos.addScaledVector(d, 0.5);
    if (this.hp <= 0) this.die();
  }

  private die() {
    this.hp = 0;
    this.phase = "dead";
    this.attackHeld = false;
    this.saveRun();
    this.slowT = 2;
    this.slowScale = 0.3;
    sfx.gameOver();
    const c = characterFor(this.loadout.character);
    this.fx.chunks(this.pos.clone().setY(1), c.armor, 30, 0.3, 10);
    this.fx.burst(this.pos.clone().setY(1), c.visor, { count: 60, speed: 12 });
    this.player.root.rotation.x = -Math.PI / 2;
    this.player.root.position.y = 0.3;
    this.emit();
  }

  // ───────────────────────── projectiles ─────────────────────────

  private shoot(
    mesh: THREE.Object3D,
    pos: THREE.Vector3,
    vel: THREE.Vector3,
    o: Partial<Projectile> & { damage: number; color: number },
  ) {
    mesh.position.copy(pos);
    mesh.lookAt(pos.clone().add(vel));
    this.scene.add(mesh);
    this.projectiles.push({
      mesh, pos, vel, friendly: true, radius: 0.3, life: 1, pierce: 0, hit: new Set(), knock: 4, explode: 0, ...o,
    });
  }

  private fireArrow(yaw: number, damage: number, pierce: number) {
    const d = dirOf(yaw);
    const m = new THREE.Group();
    m.add(new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.09, 1.3), new THREE.MeshBasicMaterial({ color: 0xddffdd })));
    const tip = new THREE.Mesh(new THREE.OctahedronGeometry(0.18), new THREE.MeshBasicMaterial({ color: 0x66ff66 }));
    tip.position.z = 0.7;
    m.add(tip);
    this.shoot(m, this.pos.clone().setY(1.3).addScaledVector(d, 1.2), d.multiplyScalar(38), {
      damage, pierce, color: 0x77ff77, life: 0.8, radius: 0.35, knock: 5,
    });
  }

  private updateProjectiles(dt: number) {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      if (!p) continue;
      p.life -= dt;
      p.pos.addScaledVector(p.vel, dt);
      p.mesh.position.copy(p.pos);
      this.fx.mote(p.pos, p.color, p.explode ? 0.3 : p.friendly ? 0.11 : 0.18, 0.2, 0, p.explode ? 0.5 : 0.1);
      let gone = p.life <= 0 || Math.hypot(p.pos.x, p.pos.z) > R + 1;
      let impact = false;
      if (p.friendly) {
        for (const e of [...this.enemies]) {
          if (gone) break;
          if (e.state === "spawn" || e.dead || p.hit.has(e)) continue;
          if (flatDist(e.pos, p.pos) < e.radius + p.radius) {
            p.hit.add(e);
            if (p.explode) {
              gone = impact = true;
            } else {
              this.damageEnemy(e, p.damage, { knock: p.knock, from: p.pos.clone().addScaledVector(p.vel, -0.05), stop: 0.03, color: p.color });
              if (p.pierce-- <= 0) gone = true;
            }
          }
        }
        if (p.explode && gone) impact = true;
      } else if (flatDist(this.pos, p.pos) < 0.55 + p.radius && this.pos.y < 1.5) {
        this.hurtPlayer(p.damage, p.pos.clone().sub(p.vel));
        if (this.dashT <= 0) gone = true;
      }
      if (impact) {
        sfx.explosion();
        this.fx.sphere(p.pos.clone(), p.explode, p.color, 0.28);
        this.fx.ring(p.pos, p.explode * 1.4, 0xffaa44, 0.35);
        this.fx.burst(p.pos, 0xff7722, { count: 30, speed: 12 });
        this.fx.scorch(p.pos, 1.3);
        this.fx.light(p.pos, p.color, 45, 0.3);
        this.fx.shake(0.22);
        this.areaHit(p.pos, p.explode, p.damage, { knock: p.knock, stop: 0.05, color: p.color });
      }
      if (gone) {
        this.removeObj(p.mesh);
        const idx = this.projectiles.indexOf(p);
        if (idx >= 0) this.projectiles.splice(idx, 1);
      }
    }
  }

  private updatePickups(dt: number) {
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const p = this.pickups[i];
      p.t += dt;
      p.mesh.rotation.y += dt * 3;
      p.mesh.position.y = 0.8 + Math.sin(p.t * 4) * 0.2;
      const d = flatDist(p.mesh.position, this.pos);
      if (d < 4) p.mesh.position.lerp(this.pos.clone().setY(1), Math.min(1, dt * (5 - d)));
      if (d < 1 || p.t > 14) {
        if (d < 1) {
          this.hp = Math.min(this.maxHp, this.hp + 15);
          sfx.pickup();
          this.fx.number(this.pos, "+15", "#66ff99", 1.2);
          this.fx.burst(this.pos.clone().setY(1), 0x55ff88, { count: 14, gravity: -4 });
        }
        this.removeObj(p.mesh);
        this.pickups.splice(i, 1);
      }
    }
  }

  // ───────────────────────── enemies ─────────────────────────

  private nearest(p: THREE.Vector3, range: number, skip?: Set<Enemy>) {
    let best: Enemy | null = null;
    let bd = range;
    for (const e of this.enemies) {
      if (e.state === "spawn" || skip?.has(e)) continue;
      const d = flatDist(e.pos, p) - e.radius;
      if (d < bd) {
        bd = d;
        best = e;
      }
    }
    return best;
  }

  private nextWave() {
    this.wave++;
    const plan = wavePlan(this.wave);
    const boss = this.wave % 5 === 0;
    this.queue = plan.enemies;
    this.contract = plan.contract;
    this.contractTargets.clear();
    this.clearSurge();
    if (hasSurge(this.wave)) this.surge = createSurge(this.pos, R);
    this.spawnTimer = 0.8;
    this.clearTimer = 0;
    sfx.wave();
    this.say(boss ? "BOSS WAVE" : `WAVE ${this.wave}`, boss ? "The Crimson Warlord awakens" : `${plan.name} · Slay them all`);
  }

  private clearSurge() {
    this.removeSurgeVisual();
    this.surge = null;
  }

  private removeSurgeVisual() {
    if (this.surgeVisual) this.removeObj(this.surgeVisual.root);
    this.surgeVisual = null;
  }

  private openSurge() {
    if (!this.surge) return;
    const root = new THREE.Group();
    root.position.set(this.surge.x, 0, this.surge.z);
    const disk = new THREE.Mesh(new THREE.CircleGeometry(SURGE.radius, 48), new THREE.MeshBasicMaterial({ color: 0x5522aa, transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide }));
    disk.rotation.x = -Math.PI / 2;
    disk.position.y = 0.08;
    const ground = new THREE.Mesh(new THREE.RingGeometry(SURGE.radius - 0.2, SURGE.radius, 64), new THREE.MeshBasicMaterial({ color: 0xaa77ff, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = 0.1;
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.7, 0), new THREE.MeshStandardMaterial({ color: 0x88ddff, emissive: 0x6633ff, emissiveIntensity: 2.5, metalness: 0.3, roughness: 0.2 }));
    core.position.y = 1.5;
    const rings = [0x88ddff, 0xc184ff].map((color, i) => {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(1.15 + i * 0.25, 0.065, 8, 48), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false }));
      ring.position.y = 1.5;
      ring.rotation.x = i ? 0.6 : -0.6;
      return ring;
    });
    root.add(disk, ground, core, ...rings);
    this.scene.add(root);
    this.surgeVisual = { root, core, rings };
    const p = new THREE.Vector3(this.surge.x, 0, this.surge.z);
    this.fx.ring(p, 5, 0xaa77ff, 0.7);
    this.fx.pillar(p, 1.8, 0x8844ff, 0.7, 8);
    this.fx.light(p, 0x8844ff, 55, 0.7);
    sfx.rift();
    this.say("RIFT SURGE", "Stand in the ring to seal it");
  }

  private updateSurge(dt: number) {
    if (!this.surge) return;
    const result = stepSurge(this.surge, dt, this.pos);
    this.surge = result.state;
    if (result.event === "opened") this.openSurge();
    if (result.event === "sealed" && this.surge) {
      const p = new THREE.Vector3(this.surge.x, 0, this.surge.z);
      this.removeSurgeVisual();
      this.score += SURGE.reward;
      this.rage = Math.min(100, this.rage + SURGE.rage);
      this.hp = Math.min(this.maxHp, this.hp + SURGE.heal);
      this.surgeBuff = SURGE.buff;
      this.fx.ring(p, 7, 0x77eeff, 0.65);
      this.fx.pillar(p, 2.5, 0x77eeff, 0.7, 11);
      this.fx.burst(p.clone().setY(1.3), 0x77eeff, { count: 65, speed: 13, size: 0.18, life: 0.7 });
      this.fx.light(p, 0x77eeff, 80, 0.6);
      this.fx.number(this.pos, `RIFT +${SURGE.reward}`, "#8ff5ff", 1.4);
      sfx.pickup();
      this.say("RIFT SEALED", "Overdrive: +30% damage · +15% speed");
    } else if (result.event === "erupted" && this.surge) {
      const p = new THREE.Vector3(this.surge.x, 0, this.surge.z);
      const kinds = surgeEnemies(this.wave);
      const cap = Math.min(24, 9 + this.wave);
      this.removeSurgeVisual();
      for (let i = 0; i < kinds.length; i++) {
        const a = i / kinds.length * TAU;
        const at = p.clone().add(new THREE.Vector3(Math.cos(a) * 2.2, 0, Math.sin(a) * 2.2));
        if (this.enemies.length < cap) this.spawn(kinds[i], at);
        else this.queue.push(kinds[i]);
      }
      this.clearTimer = 0;
      this.fx.ring(p, 7, 0xff4466, 0.65);
      this.fx.pillar(p, 2.5, 0xff4466, 0.65, 10);
      this.fx.burst(p.clone().setY(1), 0xff4466, { count: 70, speed: 14, size: 0.18, life: 0.7 });
      this.fx.light(p, 0xff4466, 75, 0.6);
      this.fx.shake(0.3);
      sfx.explosion();
      this.say("RIFT ERUPTED", "Reinforcements incoming");
    }
    if (this.surge?.phase === "done") this.clearSurge();
    if (this.surge?.phase === "active" && this.surgeVisual) {
      const v = this.surgeVisual;
      const progress = this.surge.charge / SURGE.charge;
      v.core.position.y = 1.5 + Math.sin(this.time * 3) * 0.2;
      v.core.rotation.set(this.time * 0.6, this.time * 1.2, 0);
      v.core.scale.setScalar(0.8 + progress * 0.6);
      v.rings[0].rotation.y = this.time * 1.4;
      v.rings[1].rotation.y = -this.time * 1.1;
      if (Math.random() < dt * 16) {
        const a = rand(0, TAU);
        const p = new THREE.Vector3(this.surge.x + Math.cos(a) * 2.8, rand(0.3, 2), this.surge.z + Math.sin(a) * 2.8);
        this.fx.mote(p, progress > 0 ? 0x88ddff : 0xc184ff, 0.16, 0.6, 1.2);
      }
    }
  }

  private updateWaves(dt: number) {
    this.spawnTimer -= dt;
    const cap = Math.min(24, 9 + this.wave);
    if (this.queue.length && this.spawnTimer <= 0 && this.enemies.length < cap) {
      const batch = Math.min(this.queue.length, 3);
      for (let i = 0; i < batch; i++) this.spawn(this.queue.shift()!);
      this.spawnTimer = 1.6;
    }
    if (!this.queue.length && !this.enemies.length) {
      this.clearTimer += dt;
      if (this.clearTimer > 1.6) {
        this.contractEvent("clear");
        this.clearSurge();
        this.phase = "upgrade";
        this.attackHeld = false;
        this.keys.clear();
        this.touchMove.set(0, 0);
        this.choices = pickUpgrades(UPGRADES, this.upgradeCounts);
        this.rerolls = availableUpgrades(UPGRADES, this.upgradeCounts).length > this.choices.length ? 1 : 0;
        this.hp = Math.min(this.maxHp, this.hp + this.maxHp * 0.25);
        this.projectiles.forEach((p) => this.removeObj(p.mesh));
        this.projectiles = [];
        this.emit();
      }
    }
  }

  private spawn(kind: EnemyKind, at?: THREE.Vector3) {
    const pos = new THREE.Vector3();
    if (at) {
      pos.copy(at).setY(0);
      this.clampArena(pos, 1.5);
    } else for (let i = 0; i < 12; i++) {
      const a = rand(0, TAU);
      const d = rand(8, R - 3);
      pos.set(Math.cos(a) * d, 0, Math.sin(a) * d);
      if (flatDist(pos, this.pos) > 9) break;
    }
    const scale = 1 + (this.wave - 1) * 0.13;
    const stats = {
      grunt: { hp: 65, speed: 3.6, dmg: 10, r: 0.6, mass: 1 },
      runner: { hp: 40, speed: 6, dmg: 8, r: 0.5, mass: 0.7 },
      brute: { hp: 240, speed: 2.4, dmg: 22, r: 1.1, mass: 3.5 },
      mage: { hp: 55, speed: 3, dmg: 11, r: 0.6, mass: 0.9 },
      boss: { hp: 1800, speed: 3, dmg: 24, r: 1.8, mass: 14 },
    }[kind];
    const model = makeEnemy(kind);
    model.root.position.copy(pos).setY(-3);
    this.scene.add(model.root);

    const bar = new THREE.Group();
    const bg = new THREE.Mesh(new THREE.PlaneGeometry(1.34, 0.17), new THREE.MeshBasicMaterial({ color: 0x000000, depthTest: false }));
    const fillGeo = new THREE.PlaneGeometry(1.26, 0.1);
    fillGeo.translate(0.63, 0, 0);
    const fill = new THREE.Mesh(fillGeo, new THREE.MeshBasicMaterial({ color: 0xff3355, depthTest: false }));
    fill.position.x = -0.63;
    bg.renderOrder = 10;
    fill.renderOrder = 11;
    bar.add(bg, fill);
    bar.visible = false;
    this.scene.add(bar);

    const color = kind === "boss" ? 0xff2244 : 0xaa44ff;
    this.fx.pillar(pos, stats.r * 1.3, color, 0.9, 9);
    this.fx.ring(pos, stats.r * 3, color, 0.8);

    const hp = stats.hp * scale;
    this.enemies.push({
      kind, model, pos, vel: new THREE.Vector3(), facing: 0, hp, max: hp, radius: stats.r, speed: stats.speed * rand(0.9, 1.1),
      damage: stats.dmg * (1 + (this.wave - 1) * 0.07), mass: stats.mass, state: "spawn", t: 0, dur: kind === "boss" ? 1.8 : 0.9,
      cd: rand(0.3, 1.2), frozen: 0, stun: 0, flash: 0, squash: 0, anim: rand(0, 6), attack: "melee",
      target: new THREE.Vector3(), tele: null, ice: null, chargeHit: false, dead: false, bar, barFill: fill,
    });
  }

  private removeEnemy(e: Enemy) {
    this.removeObj(e.model.root);
    this.removeObj(e.bar);
    if (e.tele) this.removeObj(e.tele.group);
    if (e.ice) this.removeObj(e.ice);
    e.tele = null;
    e.ice = null;
  }

  private freeze(e: Enemy, dur: number) {
    e.frozen = dur;
    if (!this.contractTargets.has(e)) {
      this.contractTargets.add(e);
      this.contractEvent("freeze");
    }
    if (e.state === "windup" || e.state === "charge") this.interrupt(e);
    if (!e.ice) {
      e.ice = new THREE.Mesh(
        new THREE.IcosahedronGeometry(e.radius * 1.6, 0),
        new THREE.MeshStandardMaterial({ color: 0xaaddff, emissive: 0x2266aa, transparent: true, opacity: 0.4, flatShading: true, depthWrite: false }),
      );
      e.ice.scale.y = 1.4;
      this.scene.add(e.ice);
    }
  }

  private interrupt(e: Enemy) {
    if (e.tele) this.removeObj(e.tele.group);
    e.tele = null;
    e.state = "recover";
    e.t = 0;
    e.dur = 0.3;
  }

  private damageEnemy(e: Enemy, base: number, o: HitOpts = {}) {
    if (e.dead) return;
    const crit = !o.quiet && Math.random() < this.critChance + (o.crit ?? 0);
    const dmg = base * this.power * (this.surgeBuff > 0 ? SURGE.damage : 1) * rand(0.9, 1.1) * (crit ? 1.9 : 1) * (e.frozen > 0 ? 1.3 : 1);
    const dealt = Math.min(e.hp, dmg);
    e.hp -= dmg;
    e.flash = 0.1;
    e.squash = 1;
    if (o.from && o.knock) {
      const d = e.pos.clone().sub(o.from).setY(0).normalize();
      e.vel.addScaledVector(d, o.knock / e.mass);
    }
    if (o.stun && e.kind !== "boss") e.stun = Math.max(e.stun, e.kind === "brute" ? o.stun * 0.4 : o.stun);
    // light enemies get staggered out of their wind-up
    if (e.state === "windup" && !o.quiet && (e.kind === "runner" || e.kind === "mage" || (e.kind === "grunt" && (o.knock ?? 0) > 6))) {
      this.interrupt(e);
    }

    const p = e.pos.clone().setY(e.kind === "boss" ? 2.5 : 1.2);
    this.fx.number(p, String(Math.round(dmg)), crit ? "#ffd23f" : "#ffffff", crit ? 1.5 : o.quiet ? 0.7 : 1);
    if (!o.quiet) {
      this.fx.burst(p, o.color ?? 0xffffff, { count: crit ? 16 : 7, speed: crit ? 13 : 9, size: 0.11 });
      this.fx.chunks(p, e.model.color, 2, 0.11, 7);
      sfx.hit(crit);
      this.combo++;
      this.comboTimer = 3;
      this.bestCombo = Math.max(this.bestCombo, this.combo);
      this.contractEvent("hit", this.combo);
    }
    if (o.stop) this.hitstop = Math.max(this.hitstop, o.stop * (crit ? 1.3 : 1));
    if (crit) this.fx.shake(0.1);
    if (this.ultT <= 0) this.rage = Math.min(100, this.rage + dealt * 0.055 * this.rageMul);
    if (this.leech) this.hp = Math.min(this.maxHp, this.hp + dealt * this.leech);
    if (e.hp <= 0) this.kill(e);
  }

  private kill(e: Enemy) {
    e.dead = true;
    const i = this.enemies.indexOf(e);
    if (i >= 0) this.enemies.splice(i, 1);
    this.removeEnemy(e);
    this.kills++;
    this.contractEvent("kill");
    if (e.kind === "brute") this.contractEvent("brute");
    if (e.kind === "boss") this.contractEvent("boss");
    const value = { grunt: 100, runner: 90, brute: 300, mage: 150, boss: 3000 }[e.kind];
    this.score += Math.round(value * (1 + Math.min(this.combo, 100) * 0.02));
    const p = e.pos.clone().setY(1);
    const big = e.kind === "boss" || e.kind === "brute";
    sfx.kill();
    this.fx.chunks(p, e.model.color, big ? 40 : 16, big ? 0.32 : 0.2, big ? 13 : 9);
    this.fx.burst(p, 0xff6644, { count: big ? 45 : 18, speed: 12 });
    this.fx.ring(e.pos, e.radius * 4, 0xffffff, 0.3);
    this.fx.scorch(e.pos, e.radius * 1.4, 0x220011);
    this.fx.shake(big ? 0.45 : 0.12);
    if (e.kind === "boss") {
      this.slowT = 2;
      this.slowScale = 0.25;
      this.fx.screenFlash(0xffffff, 0.8);
      this.fx.pillar(e.pos, 3, 0xffdd66, 1.2, 25);
      this.say("WARLORD SLAIN", "Victory is yours... for now");
      sfx.explosion();
    } else if (!this.queue.length && !this.enemies.length) {
      this.slowT = 0.8;
      this.slowScale = 0.3;
    }
    if (e.kind === "boss" || Math.random() < (e.kind === "brute" ? 0.6 : 0.1)) {
      const m = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.35),
        new THREE.MeshStandardMaterial({ color: 0x44ff88, emissive: 0x22ff66, emissiveIntensity: 2 }),
      );
      m.position.copy(e.pos).setY(0.8);
      this.scene.add(m);
      this.pickups.push({ mesh: m, t: 0 });
    }
    if (this.volatile) {
      const c = e.pos.clone();
      this.after(0.12, () => {
        this.fx.sphere(c.clone().setY(0.8), 2.8, 0xff5522, 0.25);
        this.fx.ring(c, 3.5, 0xff8844, 0.3);
        sfx.explosion();
        this.areaHit(c, 3, 28, { knock: 8, color: 0xff6633 });
      });
    }
  }

  private telegraph(at: THREE.Vector3, radius: number, color = 0xff2233, line = 0): Telegraph {
    const group = new THREE.Group();
    const mk = (o: number) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity: o, depthWrite: false, side: THREE.DoubleSide });
    let fill: THREE.Mesh;
    if (line) {
      const bg = new THREE.PlaneGeometry(radius * 2, line);
      bg.rotateX(-Math.PI / 2);
      bg.translate(0, 0, line / 2);
      const base = new THREE.Mesh(bg, mk(0.18));
      fill = new THREE.Mesh(bg.clone(), mk(0.35));
      group.add(base, fill);
    } else {
      const bg = new THREE.CircleGeometry(radius, 40);
      bg.rotateX(-Math.PI / 2);
      const ring = new THREE.RingGeometry(radius - 0.12, radius, 48);
      ring.rotateX(-Math.PI / 2);
      fill = new THREE.Mesh(bg.clone(), mk(0.35));
      group.add(new THREE.Mesh(bg, mk(0.13)), new THREE.Mesh(ring, mk(0.8)), fill);
    }
    group.position.set(at.x, 0.07, at.z);
    this.scene.add(group);
    const set = (k: number) => {
      if (line) fill.scale.z = Math.max(0.001, k);
      else fill.scale.setScalar(Math.max(0.001, k));
    };
    set(0);
    return { group, set };
  }

  private enemyShot(e: Enemy, yaw: number, speed: number) {
    const m = new THREE.Mesh(new THREE.IcosahedronGeometry(0.3, 0), new THREE.MeshBasicMaterial({ color: e.kind === "boss" ? 0xff4466 : 0xff66ff }));
    const d = dirOf(yaw);
    this.shoot(m, e.pos.clone().setY(1.2).addScaledVector(d, e.radius), d.multiplyScalar(speed), {
      damage: e.kind === "boss" ? e.damage * 0.5 : e.damage, friendly: false, color: e.kind === "boss" ? 0xff2255 : 0xcc33ff, life: 4, radius: 0.25,
    });
  }

  private startAttack(e: Enemy, dist: number) {
    e.state = "windup";
    e.t = 0;
    const toP = Math.atan2(this.pos.x - e.pos.x, this.pos.z - e.pos.z);
    e.facing = toP;
    const ahead = (d: number) => e.pos.clone().addScaledVector(dirOf(toP), d);
    if (e.kind === "grunt") {
      e.attack = "melee";
      e.dur = 0.65;
      e.target.copy(ahead(1.2));
      e.tele = this.telegraph(e.target, 1.5);
    } else if (e.kind === "runner") {
      e.attack = "melee";
      e.dur = 0.45;
      e.target.copy(ahead(1.3));
      e.tele = this.telegraph(e.target, 1.1);
    } else if (e.kind === "brute") {
      e.attack = "slam";
      e.dur = 1.1;
      e.target.copy(ahead(1.8));
      e.tele = this.telegraph(e.target, 3.4);
    } else if (e.kind === "mage") {
      e.attack = "shot";
      e.dur = 0.8;
    } else {
      const r = Math.random();
      const enraged = e.hp < e.max * 0.5;
      const speedUp = enraged ? 0.75 : 1;
      if (dist < 7 && r < 0.45) {
        e.attack = "slam";
        e.dur = 1.15 * speedUp;
        e.target.copy(e.pos);
        e.tele = this.telegraph(e.target, 7);
      } else if (r < 0.6) {
        e.attack = "ring";
        e.dur = 0.9 * speedUp;
      } else if (r < 0.8) {
        e.attack = "charge";
        e.dur = 0.95 * speedUp;
        e.tele = this.telegraph(e.pos, 1.9, 0xff2233, 18);
        e.tele.group.rotation.y = toP;
      } else {
        e.attack = "leap";
        e.dur = 1.2 * speedUp;
        e.target.copy(this.pos).setY(0);
        e.tele = this.telegraph(e.target, 5);
      }
    }
  }

  private resolveAttack(e: Enemy) {
    if (e.tele) this.removeObj(e.tele.group);
    e.tele = null;
    e.state = "recover";
    e.t = 0;
    e.dur = e.kind === "boss" ? 0.7 : 0.45;
    e.cd = e.kind === "mage" ? rand(1.8, 3) : e.kind === "boss" ? rand(0.6, 1.3) : rand(0.7, 1.5);
    const near = (c: THREE.Vector3, r: number) => flatDist(this.pos, c) < r + 0.4 && this.pos.y < 1.5;
    switch (e.attack) {
      case "melee":
        sfx.swing(0.8);
        this.fx.slash(e.pos.clone().setY(1), e.facing, 2.2, 2.4, 0xff3344, 1, 0.22);
        e.pos.addScaledVector(dirOf(e.facing), e.kind === "runner" ? 0.9 : 0.4);
        if (near(e.target, e.kind === "runner" ? 1.1 : 1.5)) this.hurtPlayer(e.damage, e.pos);
        break;
      case "slam": {
        const r = e.kind === "boss" ? 7 : 3.4;
        sfx.slam();
        this.fx.ring(e.target, r * 1.1, 0xff3322, 0.4);
        this.fx.chunks(e.target.clone().setY(0.2), 0x55506e, 20, 0.25, 10);
        this.fx.scorch(e.target, r * 0.6);
        this.fx.shake(e.kind === "boss" ? 0.6 : 0.3);
        if (near(e.target, r)) this.hurtPlayer(e.damage, e.target);
        break;
      }
      case "shot": {
        sfx.fire();
        const a = Math.atan2(this.pos.x - e.pos.x, this.pos.z - e.pos.z);
        this.enemyShot(e, a, 11);
        if (this.wave >= 6) {
          this.enemyShot(e, a - 0.3, 11);
          this.enemyShot(e, a + 0.3, 11);
        }
        break;
      }
      case "ring": {
        const volleys = e.hp < e.max * 0.5 ? 3 : 2;
        for (let v = 0; v < volleys; v++) {
          this.after(v * 0.45, () => {
            if (e.dead) return;
            sfx.fire();
            for (let i = 0; i < 18; i++) this.enemyShot(e, (i / 18) * TAU + v * 0.17, 9);
          });
        }
        e.dur = 1.3;
        if (e.hp < e.max * 0.5 && this.enemies.length < 6) this.queue.push("runner", "runner", "grunt");
        break;
      }
      case "charge":
        e.state = "charge";
        e.dur = 0.62;
        e.chargeHit = false;
        sfx.dash();
        break;
      case "leap":
        e.pos.copy(e.target);
        sfx.slam();
        sfx.explosion();
        this.fx.ring(e.target, 6.5, 0xff2233, 0.5);
        this.fx.pillar(e.target, 2.5, 0xff2233, 0.4, 7);
        this.fx.chunks(e.target.clone().setY(0.2), 0x55506e, 26, 0.3, 12);
        this.fx.shake(0.7);
        if (near(e.target, 5)) this.hurtPlayer(e.damage * 1.2, e.target);
        break;
    }
  }

  private updateEnemies(dt: number) {
    for (const e of [...this.enemies]) {
      if (e.dead) continue;
      const m = e.model;
      e.flash = Math.max(0, e.flash - dt);
      e.squash = Math.max(0, e.squash - dt * 6);
      e.stun = Math.max(0, e.stun - dt);
      if (e.frozen > 0) {
        e.frozen -= dt;
        if (e.frozen <= 0 && e.ice) {
          this.fx.burst(e.pos.clone().setY(1), 0xaaeeff, { count: 14 });
          this.removeObj(e.ice);
          e.ice = null;
        }
      }
      e.pos.addScaledVector(e.vel, dt);
      e.vel.multiplyScalar(Math.exp(-dt * 8));

      const dx = this.pos.x - e.pos.x;
      const dz = this.pos.z - e.pos.z;
      const dist = Math.hypot(dx, dz) || 0.001;
      const active = e.frozen <= 0 && e.stun <= 0;
      let y = 0;
      let moving = false;

      if (e.state === "spawn") {
        e.t += dt;
        y = -3 * (1 - easeOut(seg(e.t / e.dur, 0, 1)));
        if (e.t >= e.dur) e.state = "chase";
      } else if (active) {
        if (e.state === "chase") {
          e.cd -= dt;
          e.facing += angleDiff(Math.atan2(dx, dz), e.facing) * Math.min(1, dt * 8);
          let dir = 1;
          if (e.kind === "mage") dir = dist > 11 ? 1 : dist < 7 ? -0.8 : 0;
          const reach = { grunt: 2.1, runner: 2.2, brute: 3.4, mage: 14, boss: 20 }[e.kind];
          if (e.kind !== "mage" && dist < e.radius + 1.1) dir = 0;
          if (dir) {
            e.pos.x += (dx / dist) * e.speed * dir * dt;
            e.pos.z += (dz / dist) * e.speed * dir * dt;
            moving = true;
          }
          if (e.cd <= 0 && dist < reach) this.startAttack(e, dist);
        } else if (e.state === "windup") {
          e.t += dt;
          const k = e.t / e.dur;
          e.tele?.set(Math.min(1, k));
          if (e.attack === "leap") y = Math.sin(seg(k, 0.3, 1) * Math.PI) * 7;
          if (e.attack === "shot" || e.attack === "ring") {
            if (Math.random() < dt * 40) this.fx.mote(e.pos.clone().setY(2), 0xff55ff, 0.18, 0.4, 1, e.radius * 3);
          }
          if (k >= 1) this.resolveAttack(e);
        } else if (e.state === "charge") {
          e.t += dt;
          e.pos.addScaledVector(dirOf(e.facing), 30 * dt);
          this.fx.mote(e.pos.clone().setY(1.5), 0xff2244, 0.7, 0.35, 0, 2);
          if (!e.chargeHit && flatDist(this.pos, e.pos) < e.radius + 0.8) {
            e.chargeHit = true;
            this.hurtPlayer(e.damage, e.pos);
          }
          if (e.t >= e.dur) {
            e.state = "recover";
            e.t = 0;
            e.dur = 0.8;
          }
        } else {
          e.t += dt;
          if (e.t >= e.dur) e.state = "chase";
        }
      }

      // separation
      for (const o of this.enemies) {
        if (o === e) continue;
        const sx = e.pos.x - o.pos.x;
        const sz = e.pos.z - o.pos.z;
        const min = e.radius + o.radius;
        const d2 = sx * sx + sz * sz;
        if (d2 < min * min && d2 > 0.0001) {
          const d = Math.sqrt(d2);
          const push = ((min - d) / d) * 0.5 * (o.mass / (o.mass + e.mass));
          e.pos.x += sx * push;
          e.pos.z += sz * push;
        }
      }
      this.clampArena(e.pos, e.radius);

      if (active && moving) e.anim += dt * e.speed * 3;
      m.root.position.set(e.pos.x, y, e.pos.z);
      m.root.rotation.y = e.facing;
      const sq = Math.sin(e.squash * Math.PI) * 0.22;
      m.body.scale.set(1 + sq, 1 - sq, 1 + sq);
      m.body.position.y = moving ? Math.abs(Math.sin(e.anim)) * 0.18 : 0;
      m.body.rotation.z = moving ? Math.sin(e.anim) * 0.09 : 0;
      m.body.rotation.x = -e.squash * 0.25;
      let armX = 0.2;
      if (e.state === "windup") armX = -2 * easeOut(seg(e.t / e.dur, 0, 0.7));
      else if (e.state === "recover") armX = lerp(0.8, 0.2, e.t / e.dur);
      else if (e.state === "charge") armX = 0;
      m.arm.rotation.x = armX;

      for (const mat of m.mats) {
        if (mat.userData.base === undefined) {
          mat.userData.base = mat.emissive.getHex();
          mat.userData.int = mat.emissiveIntensity;
        }
        if (e.flash > 0) {
          mat.emissive.setRGB(1, 1, 1);
          mat.emissiveIntensity = 1.6;
        } else {
          mat.emissive.setHex(e.frozen > 0 ? 0x225588 : mat.userData.base);
          mat.emissiveIntensity = mat.userData.int;
        }
      }
      e.ice?.position.set(e.pos.x, e.radius * 1.3, e.pos.z);

      e.bar.visible = e.hp < e.max && e.kind !== "boss";
      e.bar.position.set(e.pos.x, e.kind === "brute" ? 3.5 : 2.7, e.pos.z);
      e.bar.quaternion.copy(this.camera.quaternion);
      e.barFill.scale.x = Math.max(0.001, e.hp / e.max);
    }
  }
}
