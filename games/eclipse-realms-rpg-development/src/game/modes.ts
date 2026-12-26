import * as THREE from "three";
import { BOSSES, SEAL_BOSSES } from "./data/bosses";
import { CREATURES } from "./data/creatures";
import { ELEMENTS, ELEMENT_IDS, type ElementId } from "./data/combat";
import { POIS, REGIONS, type RegionId } from "./data/world";
import { newStatus, type Hit } from "./entity";
import { makeHumanoid, animateHumanoid } from "./models/humanoid";
import { ARENA, DUNGEON, height } from "./world/terrain";
import { audio } from "./audio";
import { loadRecords, storeRecords } from "./save";
import { banner, game, makeGear, giveGear, toast, useUI, type ModeId } from "./state";
import type { Creature } from "./creatures";
import type { Boss } from "./boss";
import type { Dummy, Engine } from "./engine";

export interface ModeOptions {
  trial?: string;
  quarry?: string;
  region?: RegionId;
  tier?: number;
  ownHero?: boolean; // entered from the open world: keep the story hero
}

export const TRIALS = [
  { id: "weapon", name: "Weapon Mastery", desc: "Break 8 training constructs with your weapon within 60s." },
  { id: "dodge", name: "Perfect Dodge", desc: "Dodge at the last instant 5 times. 90s." },
  { id: "parry", name: "Parry Challenge", desc: "Tap V just before each blow. Parry 5 times. 90s." },
  { id: "time", name: "Time Trial", desc: "Race through 10 rings. Sprint and jump. 45s." },
  { id: "damage", name: "Damage Challenge", desc: "Deal as much damage as possible in 20s." },
  { id: "element", name: "Elemental Trial", desc: "Each foe only yields to its weakness. Cycle T, imbue G. 120s." },
];
export const QUARRIES = ["colossus", "stormfang", "admiral", "moonstag", "dreadmaw"];
export const EXPEDITION_REGIONS: RegionId[] = ["ashen", "shadow", "celestial", "frost", "abyss"];

/** Rewards earned in challenge modes, merged into the story save when the player leaves. */
export const pendingRewards = { gold: 0, xp: 0, items: {} as Record<string, number> };

interface Marker {
  pos: THREE.Vector3;
  mesh: THREE.Object3D;
  label: string;
  range: number;
  act: () => void;
}

export class Modes {
  title = "";
  attackBonus = 1;
  damageTaken = 1;
  finished = false;
  private objects: THREE.Object3D[] = [];
  private colliders: ReturnType<Engine["physics"]["box"]>[] = [];
  private markers: Marker[] = [];
  private t = 0;
  private stage = 0;
  private score = 0;
  private count = 0;
  private wait = -1;
  private limit = 0;
  private opts: ModeOptions = {};
  private rooms: { x: number; z: number; type: string; cleared: boolean; started: boolean; door?: { mesh: THREE.Mesh; col: ReturnType<Engine["physics"]["box"]> } }[] = [];
  private puzzleOrder: number[] = [];
  private puzzleAt = 0;
  private trapTimer = 0;
  private beacon: THREE.Vector3 | null = null;

  constructor(private g: Engine) {}

  private get mode(): ModeId {
    return this.g.mode;
  }

  start(mode: ModeId, opts: ModeOptions) {
    this.opts = opts;
    const g = this.g;
    if (mode === "explore") {
      for (const p of POIS) if (p.kind === "waypoint" && !game.profile.discovered.includes(p.id)) game.profile.discovered.push(p.id);
      return;
    }
    if (mode === "story") return;
    g.creatures.ambient = mode === "expedition";
    if (mode === "bossrush") {
      this.title = "Boss Rush";
      this.enterArena("verdant");
      this.wait = 2.5;
      banner("Boss Rush", "Seven sovereigns. No mercy.");
    } else if (mode === "survival") {
      this.title = "Survival Arena";
      this.enterArena("ashen");
      this.wait = 3;
      banner("Survival Arena", "Endure the waves");
    } else if (mode === "trials") {
      this.title = TRIALS.find((x) => x.id === opts.trial)?.name ?? "Combat Trial";
      this.enterArena("celestial");
      this.setupTrial(opts.trial ?? "weapon");
    } else if (mode === "dungeon") {
      this.buildDungeon(opts.region ?? "verdant", opts.tier ?? 1);
    } else if (mode === "hunts") {
      this.setupHunt(opts.quarry ?? "colossus");
    } else if (mode === "expedition") {
      this.setupExpedition(opts.region ?? "ashen");
    }
  }

  // ---------- scaffolding ----------
  private add(o: THREE.Object3D) {
    this.objects.push(o);
    this.g.scene.add(o);
    return o;
  }
  private solid(x: number, y: number, z: number, hx: number, hy: number, hz: number, rot = 0) {
    const c = this.g.physics.box(x, y, z, hx, hy, hz, rot);
    this.colliders.push(c);
    return c;
  }
  private textures: THREE.Texture[] = [];
  /** Procedural flagstone / brick pattern, tinted by the material colour. */
  private stone(repeat: number, brick = false) {
    const c = document.createElement("canvas");
    c.width = c.height = 256;
    const ctx = c.getContext("2d")!;
    ctx.fillStyle = "#6c6c74";
    ctx.fillRect(0, 0, 256, 256);
    const rows = 4, h = 256 / rows;
    for (let r = 0; r < rows; r++) for (let i = -1; i < 4; i++) {
      const w = brick ? 128 : 64, x = i * w + (r % 2) * (w / 2), v = 190 + Math.floor(Math.random() * 60);
      ctx.fillStyle = `rgb(${v},${v},${v + 4})`;
      ctx.fillRect(x + 3, r * h + 3, w - 6, h - 6);
      for (let k = 0; k < 18; k++) {
        ctx.fillStyle = `rgba(0,0,0,${Math.random() * 0.12})`;
        ctx.fillRect(x + Math.random() * w, r * h + Math.random() * h, 3 + Math.random() * 6, 2 + Math.random() * 3);
      }
    }
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeat, brick ? 1 : repeat);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    this.textures.push(t);
    return t;
  }
  private mesh(geo: THREE.BufferGeometry, color: number, x: number, y: number, z: number, emissive = 0, map: THREE.Texture | null = null) {
    const m = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color, emissive, map }));
    m.position.set(x, y, z);
    m.receiveShadow = true;
    this.add(m);
    return m;
  }

  private enterArena(theme: RegionId) {
    const g = this.g;
    g.world.region = theme;
    const col = REGIONS[theme].ground;
    const light = (c: number, f: number) => new THREE.Color(c).lerp(new THREE.Color(0xd8d0c0), f).getHex();
    const floor = this.stone(12);
    const bricks = this.stone(2, true);
    this.mesh(new THREE.CylinderGeometry(ARENA.r + 1, ARENA.r + 1, 0.2, 48), light(col[2], 0.55), ARENA.x, ARENA.y - 0.08, ARENA.z, 0, floor);
    for (const [r, c] of [[26, light(col[0], 0.3)], [24.6, light(col[2], 0.5)], [12, light(col[1], 0.2)], [10.8, light(col[2], 0.62)]] as const) this.mesh(new THREE.CylinderGeometry(r, r, 0.2 + (30 - r) * 0.001, 48), c, ARENA.x, ARENA.y - 0.07, ARENA.z, 0, floor);
    this.solid(ARENA.x, ARENA.y - 1, ARENA.z, 60, 1, 60);
    for (let i = 0; i < 40; i++) {
      const a = (i / 40) * Math.PI * 2;
      const x = ARENA.x + Math.sin(a) * ARENA.r, z = ARENA.z + Math.cos(a) * ARENA.r;
      const wall = this.mesh(new THREE.BoxGeometry(5.9, 3.5 + (i % 2), 1.4), light(col[2], 0.35), x, ARENA.y + 1.7, z, 0, bricks);
      wall.rotation.y = a;
      this.solid(x, ARENA.y + 3, z, 3, 3, 0.7, a);
      if (i % 4 === 0) {
        this.mesh(new THREE.CylinderGeometry(0.7, 0.9, 9, 8), 0xc8bca0, x * 1 - Math.sin(a), ARENA.y + 4.5, z - Math.cos(a));
        this.mesh(new THREE.IcosahedronGeometry(0.6), 0xffaa40, x - Math.sin(a), ARENA.y + 9.6, z - Math.cos(a), 0xff8020);
      }
    }
    g.teleport(ARENA.x, ARENA.z + 16);
    g.player.reset(ARENA.x, ARENA.z + 16);
  }

  private marker(x: number, z: number, color: number, label: string, range: number, act: () => void) {
    const group = new THREE.Group();
    const y = height(x, z);
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.55), new THREE.MeshBasicMaterial({ color }));
    gem.position.y = 1.6;
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 30, 8, 1, true), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.28, depthWrite: false }));
    beam.position.y = 15;
    group.add(gem, beam);
    group.position.set(x, y, z);
    this.add(group);
    const m: Marker = { pos: group.position, mesh: group, label, range, act };
    this.markers.push(m);
    return m;
  }
  private removeMarker(m: Marker) {
    m.mesh.removeFromParent();
    this.markers.splice(this.markers.indexOf(m), 1);
  }

  interaction() {
    const p = this.g.player.pos;
    for (const m of this.markers) if (m.label && Math.hypot(m.pos.x - p.x, m.pos.z - p.z) < m.range) return { label: m.label, act: m.act };
    return null;
  }

  private win(title: string, lines: string[], gold: number, xp: number, items: [string, number][] = []) {
    if (this.finished) return;
    this.finished = true;
    pendingRewards.gold += gold;
    pendingRewards.xp += xp;
    for (const [id, n] of items) pendingRewards.items[id] = (pendingRewards.items[id] ?? 0) + n;
    this.g.player.victory = 8;
    audio.sfx("level");
    setTimeout(() => {
      this.g.input.releasePointer();
      useUI.setState({ result: { kind: "victory", title, lines: [...lines, `Reward: ${gold} gold · ${xp} XP${items.length ? " · " + items.map(([i, n]) => `${n}× ${i.replace(/_/g, " ")}`).join(", ") : ""}`], mode: this.mode }, boss: null });
    }, 1800);
  }
  private fail(reason: string) {
    if (this.finished) return;
    this.finished = true;
    this.g.input.releasePointer();
    useUI.setState({ result: { kind: "defeat", title: "Challenge Failed", lines: [reason, ...this.defeatLines()], mode: this.mode }, boss: null });
  }

  defeatLines(): string[] {
    if (this.mode === "survival") {
      const score = Math.round(this.score), wave = this.stage;
      storeRecords((r) => {
        r.survival.push({ wave, score, date: new Date().toLocaleDateString() });
        r.survival.sort((a, b) => b.score - a.score);
        r.survival = r.survival.slice(0, 8);
      });
      pendingRewards.gold += Math.round(score / 20);
      pendingRewards.xp += score / 8;
      return [`Reached wave ${wave} with ${score} points.`, "Score recorded on the local leaderboard."];
    }
    if (this.mode === "bossrush") return [`Bosses defeated: ${this.stage} of 7.`];
    if (this.mode === "expedition") return ["The expedition's finds were lost."];
    return ["Retry from the Game Modes menu."];
  }

  // ---------- trials ----------
  private dummy(x: number, z: number, hp: number, big = false): Dummy {
    const g = this.g;
    const h = makeHumanoid({ cloth: 0x9a7a4a, trim: 0x6a4a2a, skin: 0xd8b880, hair: 0xc8a860, hairStyle: "helm", eyes: 0xff4040, bulk: big ? 1.8 : 1.2 });
    const group = new THREE.Group();
    group.add(h.root);
    group.scale.setScalar(big ? 2 : 1);
    group.position.set(x, height(x, z), z);
    this.add(group);
    let shake = 0;
    let health = hp;
    const self: Dummy = {
      pos: group.position, radius: big ? 1.1 : 0.55, height: big ? 3.6 : 1.8, alive: true, targetable: true, status: newStatus(),
      takeHit: (hit: Hit) => {
        health -= hit.amount;
        shake = 0.3;
        if (self === this.damageDummy) this.score += hit.amount;
        if (health <= 0) {
          self.alive = false;
          group.visible = false;
          this.count++;
          g.vfx.burst(group.position.clone().setY(group.position.y + 1), 0xd8b880, 40, 8, 0.35, 0.8);
        }
        return hit.amount;
      },
      update: (dt: number) => {
        shake = Math.max(0, shake - dt);
        group.rotation.z = Math.sin(shake * 50) * shake * 0.5;
        animateHumanoid(h, { state: "idle", t: g.clock + x, speed: 0, p: 0 }, dt);
        self.status.burn = Math.max(0, self.status.burn - dt);
      },
    };
    g.dummies.push(self);
    return self;
  }
  private damageDummy: Dummy | null = null;

  private setupTrial(id: string) {
    const cx = ARENA.x, cz = ARENA.z;
    this.limit = { weapon: 60, dodge: 90, parry: 90, time: 45, damage: 20, element: 120 }[id] ?? 60;
    if (id === "weapon") for (let i = 0; i < 8; i++) this.dummy(cx + Math.sin(i * 0.785) * 11, cz + Math.cos(i * 0.785) * 11, this.g.stats.attack * 7);
    if (id === "damage") this.damageDummy = this.dummy(cx, cz, 1e12, true);
    if (id === "time") for (let i = 0; i < 10; i++) {
      const a = i * 2.3, r = 8 + ((i * 7) % 20);
      const x = cx + Math.sin(a) * r, z = cz + Math.cos(a) * r;
      const ring = new THREE.Mesh(new THREE.TorusGeometry(1.6, 0.16, 8, 32), new THREE.MeshBasicMaterial({ color: 0x50ffd0 }));
      ring.position.set(x, ARENA.y + 1.6, z);
      ring.rotation.y = a;
      ring.visible = i === 0;
      this.add(ring);
    }
    if (id === "element") ["wolf", "cursed", "coralbeast", "giant", "golem", "voidling"].forEach((cid, i) => {
      const c = this.g.creatures.spawn(cid, cx + Math.sin(i * 1.047) * 15, cz + Math.cos(i * 1.047) * 15, { temporary: true, scale: 0.55 });
      const orig = c.takeHit.bind(c);
      c.takeHit = (hit) => (hit.element === c.def.weak ? orig(hit) : 0);
    });
    if (id === "dodge" || id === "parry") this.damageTaken = 0.25;
    this.wait = 2;
    banner(this.title, TRIALS.find((t) => t.id === id)!.desc);
  }

  onPerfectDodge() {
    if (this.mode === "trials" && this.opts.trial === "dodge") this.count++;
  }
  onParry() {
    if (this.mode === "trials" && this.opts.trial === "parry") this.count++;
  }

  private updateTrial(dt: number) {
    const id = this.opts.trial!;
    const g = this.g;
    if (this.wait > 0) {
      this.wait -= dt;
      return;
    }
    this.t += dt;
    const p = g.player.pos;
    if (id === "dodge" || id === "parry") {
      this.trapTimer -= dt;
      if (this.trapTimer <= 0) {
        this.trapTimer = 1.6 + Math.random() * 0.9;
        g.combat.hazard({ shape: { kind: "circle", x: p.x, z: p.z, r: 9 }, delay: 0.95, damage: 20, element: "lightning" });
        audio.sfx("warn");
      }
    }
    if (id === "time") {
      const rings = this.objects.filter((o) => (o as THREE.Mesh).geometry?.type === "TorusGeometry");
      const cur = rings[this.count];
      if (cur) {
        cur.rotation.y += dt;
        if (Math.hypot(p.x - cur.position.x, p.z - cur.position.z) < 2 && Math.abs(p.y + 1 - cur.position.y) < 2.5) {
          cur.visible = false;
          this.count++;
          audio.sfx("pickup");
          if (rings[this.count]) rings[this.count].visible = true;
        }
      }
    }
    const goal = { weapon: 8, dodge: 5, parry: 5, time: 10, element: 6 }[id as "weapon"];
    if (id === "element") this.count = 6 - g.creatures.list.filter((c) => c.alive).length;
    if (id === "damage") {
      if (this.t >= this.limit) this.finishTrial(Math.round(this.score), true);
      return;
    }
    if (this.count >= goal) this.finishTrial(+this.t.toFixed(1), false);
    else if (this.t >= this.limit) this.fail("Time ran out.");
  }
  private finishTrial(value: number, higher: boolean) {
    const id = this.opts.trial!;
    const prev = loadRecords().trials[id];
    const best = prev === undefined || (higher ? value > prev : value < prev);
    storeRecords((r) => {
      if (best) r.trials[id] = value;
    });
    this.win("Trial Complete", [higher ? `Damage dealt: ${value}` : `Time: ${value}s`, best ? "New personal record!" : `Record: ${prev}`], 120, 150, [["crystal", 2]]);
  }

  // ---------- boss rush & survival ----------
  private updateRush(dt: number) {
    this.t += dt;
    const order = [...SEAL_BOSSES, "devourer"];
    if (this.wait >= 0) {
      this.wait -= dt;
      if (this.wait < 0) {
        const id = order[this.stage];
        const b = this.g.spawnBoss(id, ARENA.x, ARENA.z - 8, 0.55 + this.stage * 0.04);
        b.awaken(true);
      }
    }
  }

  private spawnWave() {
    const g = this.g;
    this.stage++;
    const n = this.stage;
    banner(`Wave ${n}`, n % 5 === 0 ? "A champion approaches" : "");
    audio.sfx("roar");
    if (n % 5 === 0) {
      const id = ["colossus", "stormfang", "elderwood", "admiral", "inferno", "executioner"][(n / 5 - 1) % 6];
      g.spawnBoss(id, ARENA.x, ARENA.z - 12, 0.4 + n * 0.03).awaken(true);
      return;
    }
    const tiers = [["wolf", "spider", "goblin", "hollowling"], ["raider", "firewolf", "crab", "assassin"], ["cursed", "golem", "voidling", "frostwolf"], ["celknight", "troll", "abyssal", "corrupted"]];
    for (let i = 0; i < Math.min(14, 3 + n); i++) {
      const tier = Math.min(3, Math.floor((n - 1) / 3 + Math.random() * 0.7));
      const id = tiers[tier][Math.floor(Math.random() * 4)];
      const a = Math.random() * 6.28;
      const c = g.creatures.spawn(id, ARENA.x + Math.sin(a) * 27, ARENA.z + Math.cos(a) * 27, { temporary: true, aggro: true, scale: Math.min(1.6, 0.6 + n * 0.06) * (tier > 1 ? 0.6 : 1) });
      g.vfx.burst(c.pos.clone().setY(c.pos.y + 1), 0xff5050, 20, 5, 0.4, 0.7);
    }
  }

  private updateSurvival(dt: number) {
    if (this.wait >= 0) {
      this.wait -= dt;
      if (this.wait < 0) this.spawnWave();
      return;
    }
    const alive = this.g.creatures.list.some((c) => c.alive) || this.g.bosses.some((b) => b.alive);
    if (!alive && this.g.player.hp > 0) {
      this.score += this.stage * 100;
      this.wait = 2.5;
      const pool = [
        { id: "atk", name: "Whetted Spirit", desc: "+15% attack for this run" },
        { id: "def", name: "Stone Hide", desc: "-12% damage taken" },
        { id: "heal", name: "Second Wind", desc: "Restore all health and mana" },
        { id: "pot", name: "Supply Drop", desc: "+2 health and mana potions" },
        { id: "ult", name: "Overcharge", desc: "Ultimate ready now" },
        { id: "glass", name: "Glass Edge", desc: "+30% attack, +15% damage taken" },
      ];
      this.g.input.releasePointer();
      useUI.setState({ upgradeChoices: pool.sort(() => Math.random() - 0.5).slice(0, 3) });
    }
  }

  chooseUpgrade(id: string) {
    const g = this.g;
    if (id === "atk") this.attackBonus *= 1.15;
    else if (id === "def") this.damageTaken *= 0.88;
    else if (id === "heal") {
      g.player.hp = g.stats.maxHp;
      g.player.mp = g.stats.maxMana;
    } else if (id === "pot") {
      game.profile.inventory.hp_potion = (game.profile.inventory.hp_potion ?? 0) + 2;
      game.profile.inventory.mp_potion = (game.profile.inventory.mp_potion ?? 0) + 2;
    } else if (id === "ult") g.player.ult = 100;
    else if (id === "glass") {
      this.attackBonus *= 1.3;
      this.damageTaken *= 1.15;
    }
    audio.sfx("level");
    useUI.setState({ upgradeChoices: null });
  }

  // ---------- dungeon ----------
  private buildDungeon(region: RegionId, tier: number) {
    const g = this.g;
    const S = 28;
    this.title = `${REGIONS[region].name} Dungeon · Tier ${tier}`;
    g.world.region = region;
    const types = ["start", "combat", "trap", "puzzle", "combat", "elite", "miniboss", "boss"];
    const used = new Set(["0,0"]);
    let gx = 0, gz = 0;
    const cells: [number, number][] = [[0, 0]];
    for (let i = 1; i < types.length; i++) {
      // the path only ever heads north, east or west, so it can never trap itself
      const options = [[0, -1], [1, 0], [-1, 0]].filter(([dx, dz]) => !used.has(`${gx + dx},${gz + dz}`));
      const [dx, dz] = options[Math.floor(Math.random() * options.length)];
      gx += dx;
      gz += dz;
      used.add(`${gx},${gz}`);
      cells.push([gx, gz]);
    }
    this.rooms = cells.map(([x, z], i) => ({ x: DUNGEON.x + x * S, z: DUNGEON.z + z * S, type: types[i], cleared: i === 0, started: i === 0 }));
    const col = REGIONS[region].ground;
    const wallColor = new THREE.Color(col[2]).lerp(new THREE.Color(0x9a92a8), 0.5).getHex();
    const floorColor = (c: number) => new THREE.Color(c).lerp(new THREE.Color(0x8a8494), 0.55).getHex();
    const tiles = this.stone(5);
    const bricks = this.stone(2, true);
    const y = DUNGEON.y;
    const side = (cx: number, cz: number, dx: number, dz: number, open: boolean) => {
      const x = cx + (dx * S) / 2, z = cz + (dz * S) / 2;
      const horiz = dz !== 0;
      const seg = (offset: number, len: number) => {
        const w = horiz ? len : 0.8, d = horiz ? 0.8 : len;
        const px = x + (horiz ? offset : 0), pz = z + (horiz ? 0 : offset);
        this.mesh(new THREE.BoxGeometry(w, 4, d), wallColor, px, y + 2, pz, 0, bricks);
        this.mesh(new THREE.BoxGeometry(w + 0.25, 0.3, d + 0.25), 0xb8a070, px, y + 4.1, pz);
        this.mesh(new THREE.IcosahedronGeometry(0.22), 0xffb050, px - (horiz ? 0 : dx * 0.65), y + 2.8, pz - (horiz ? dz * 0.65 : 0), 0xff7a18);
        this.solid(px, y + 3, pz, w / 2, 3, d / 2);
      };
      if (open) {
        seg(-(S / 4 + 1.75), S / 2 - 3.5);
        seg(S / 4 + 1.75, S / 2 - 3.5);
      } else seg(0, S);
    };
    this.rooms.forEach((room, i) => {
      this.mesh(new THREE.BoxGeometry(S, 0.3, S), floorColor(i % 2 ? col[0] : col[2]), room.x, y - 0.14, room.z, 0, tiles);
      this.mesh(new THREE.RingGeometry(5.4, 6, 40).rotateX(-Math.PI / 2), 0xc0a060, room.x, y + 0.03, room.z, 0x302008);
      this.solid(room.x, y - 1, room.z, S / 2, 1, S / 2);
      for (const [dx, dz] of [[0, -1], [0, 1], [1, 0], [-1, 0]]) {
        const nx = room.x + dx * S, nz = room.z + dz * S;
        const link = [this.rooms[i - 1], this.rooms[i + 1]].some((o) => o && o.x === nx && o.z === nz);
        const neighbour = this.rooms.some((o) => o.x === nx && o.z === nz);
        // shared walls are only built once
        if (neighbour && (dx < 0 || dz < 0)) continue;
        side(room.x, room.z, dx, dz, link);
      }
      for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        this.mesh(new THREE.CylinderGeometry(0.5, 0.7, 5, 6), 0x6a6478, room.x + sx * 12, y + 2.5, room.z + sz * 12);
        this.mesh(new THREE.IcosahedronGeometry(0.35), 0xffaa40, room.x + sx * 12, y + 5.4, room.z + sz * 12, 0xff7010);
      }
      const next = this.rooms[i + 1];
      if (next) {
        const x = (room.x + next.x) / 2, z = (room.z + next.z) / 2;
        const horiz = next.z !== room.z;
        const mesh = this.mesh(new THREE.BoxGeometry(horiz ? 7 : 0.5, 4, horiz ? 0.5 : 7), 0x8a40ff, x, y + 2, z, 0x401880);
        room.door = { mesh, col: this.g.physics.box(x, y + 3, z, horiz ? 3.5 : 0.25, 3, horiz ? 0.25 : 3.5) };
      }
    });
    g.teleport(this.rooms[0].x, this.rooms[0].z + 6);
    g.player.reset(this.rooms[0].x, this.rooms[0].z + 6);
    this.openDoor(0);
    banner(this.title, "Clear each chamber to proceed");
  }

  private openDoor(i: number) {
    const r = this.rooms[i];
    r.cleared = true;
    if (!r.door) return;
    r.door.mesh.removeFromParent();
    this.g.physics.remove(r.door.col);
    r.door = undefined;
    audio.sfx("boom");
  }

  private updateDungeon(dt: number) {
    const g = this.g;
    const p = g.player.pos;
    const idx = this.rooms.findIndex((r) => Math.abs(r.x - p.x) < 12.5 && Math.abs(r.z - p.z) < 12.5);
    const room = this.rooms[idx];
    if (!room) return;
    this.stage = Math.max(this.stage, idx);
    const tier = this.opts.tier ?? 1;
    const region = this.opts.region ?? "verdant";
    const scale = (0.7 + tier * 0.35);
    const hostile = REGIONS[region].wildlife.filter((id) => CREATURES[id].temper === "hostile");
    const elite = REGIONS[region].wildlife.find((id) => CREATURES[id].temper === "elite") ?? "guardian";
    const pick = () => hostile[Math.floor(Math.random() * hostile.length)] ?? "wolf";
    const spawn = (id: string, i: number, mult = 1) => {
      const a = i * 1.9;
      const c = g.creatures.spawn(id, room.x + Math.sin(a) * 7, room.z + Math.cos(a) * 7, { temporary: true, aggro: true, scale: scale * mult });
      g.vfx.burst(c.pos.clone().setY(c.pos.y + 1), 0xa050ff, 20, 4, 0.35, 0.6);
      return c;
    };
    if (!room.started) {
      room.started = true;
      if (room.type === "combat") for (let i = 0; i < 3 + tier; i++) spawn(pick(), i);
      if (room.type === "elite") {
        spawn(elite, 0);
        spawn(pick(), 1);
        spawn(pick(), 2);
        banner("Elite Chamber", CREATURES[elite].name);
      }
      if (room.type === "miniboss") {
        const c = spawn(elite, 0, 1.8);
        c.group.scale.setScalar(1.5);
        c.radius *= 1.5;
        c.height *= 1.5;
        banner("Mini-boss", `Ascended ${CREATURES[elite].name}`);
      }
      if (room.type === "boss") {
        const id = POIS.find((q) => q.kind === "lair" && q.region === region)!.data!;
        g.spawnBoss(id, room.x, room.z - 6, 0.3 + tier * 0.22).awaken(true);
      }
      if (room.type === "trap") {
        banner("Trap Hall", "Reach the far plate");
        const next = this.rooms[idx + 1];
        this.marker(room.x + Math.sign(next.x - room.x) * 9, room.z + Math.sign(next.z - room.z) * 9, 0x50ffa0, "Press the release plate", 3, () => {
          this.openDoor(idx);
          this.removeMarker(this.markers[0]);
          audio.sfx("pickup");
        });
      }
      if (room.type === "puzzle") {
        this.puzzleOrder = [0, 1, 2, 3].sort(() => Math.random() - 0.5);
        this.puzzleAt = 0;
        const names = ["Ember", "Frost", "Storm", "Void"];
        const colors = [0xff6a20, 0x70d8ff, 0xd0a0ff, 0x7030c0];
        [[-7, -7], [7, -7], [-7, 7], [7, 7]].forEach(([dx, dz], i) => {
          this.marker(room.x + dx, room.z + dz, colors[i], `Touch the ${names[i]} orb`, 2.8, () => {
            if (this.puzzleOrder[this.puzzleAt] === i) {
              this.puzzleAt++;
              audio.sfx("pickup");
              toast(`${names[i]} answers (${this.puzzleAt}/4)`, "quest");
              if (this.puzzleAt === 4) {
                for (const m of [...this.markers]) this.removeMarker(m);
                this.openDoor(idx);
              }
            } else {
              this.puzzleAt = 0;
              g.hurtPlayer(g.stats.maxHp * 0.1, "lightning", g.player.pos, {});
              toast("The sequence resets", "warn");
            }
          });
        });
        toast(`Carved on the wall: ${this.puzzleOrder.map((i) => names[i]).join(" → ")}`, "quest");
      }
    } else if (!room.cleared) {
      if ((room.type === "combat" || room.type === "elite" || room.type === "miniboss") && !g.creatures.list.some((c) => c.alive)) this.openDoor(idx);
      if (room.type === "trap") {
        this.trapTimer -= dt;
        if (this.trapTimer <= 0) {
          this.trapTimer = 1.1;
          this.count++;
          for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) if ((i + j + this.count) % 2 === 0 && Math.random() < 0.75) g.combat.hazard({ shape: { kind: "circle", x: room.x + i * 4.6, z: room.z + j * 4.6, r: 2 }, delay: 1, damage: 16 * tier, ground: true, silent: true });
        }
      }
    }
  }

  // ---------- hunts ----------
  private setupHunt(quarry: string) {
    const g = this.g;
    const boss = BOSSES[quarry];
    const lair = boss ? POIS.find((p) => p.kind === "lair" && p.data === quarry)! : quarry === "moonstag" ? { x: -60, z: -150 } : { x: 130, z: 90 };
    const name = boss?.name ?? CREATURES[quarry].name;
    this.title = `Legendary Hunt: ${name}`;
    game.profile.time = quarry === "admiral" || quarry === "moonstag" ? 23 : 17;
    const sx = lair.x + 8, sz = lair.z + 70 > 600 ? lair.z - 70 : lair.z + 70;
    g.teleport(sx, sz);
    g.player.reset(sx, sz);
    const hints = ["Broken branches point onward.", "Fresh claw marks. It passed recently.", "Its breathing echoes nearby. It knows you are here."];
    for (let i = 0; i < 3; i++) {
      const f = (i + 1) / 4;
      const x = sx + (lair.x - sx) * f + (i % 2 ? 14 : -14), z = sz + (lair.z - sz) * f;
      const m = this.marker(x, z, 0xffb020, "Study the evidence", 3.5, () => {
        this.removeMarker(m);
        this.count++;
        audio.sfx("pickup");
        toast(`${hints[this.count - 1]} (${this.count}/3)`, "quest");
        if (this.count === 3) {
          if (boss) {
            g.spawnBoss(quarry, lair.x, lair.z, 1).awaken();
            if (quarry === "stormfang") g.world.weather = "storm";
          } else {
            const c = g.creatures.spawn(quarry, lair.x, lair.z, { temporary: true, aggro: true, scale: 2.2 });
            banner(c.def.name, c.def.info);
            audio.sfx("roar");
          }
        }
      });
    }
    banner(this.title, "Track your quarry — follow the amber lights");
    this.beacon = new THREE.Vector3(lair.x, 0, lair.z);
  }

  private finishHunt(id: string, name: string) {
    storeRecords((r) => {
      if (!r.hunts.includes(id)) r.hunts.push(id);
    });
    this.win("Hunt Complete", [`${name} has been brought down.`], 600, 900, [["core_hunt", 1], ["crystal", 3]]);
  }

  // ---------- expedition ----------
  private setupExpedition(region: RegionId) {
    const g = this.g;
    const r = REGIONS[region];
    this.title = `Expedition: ${r.name}`;
    game.profile.inventory = { hp_potion: 2, mp_potion: 1 };
    this.limit = 360;
    const sx = r.x + 4, sz = r.z + 24;
    g.teleport(sx, sz);
    g.player.reset(sx, sz);
    this.beacon = new THREE.Vector3(sx, 0, sz);
    for (let i = 0; i < 3; i++) {
      let x = 0, z = 0;
      for (let k = 0; k < 12; k++) {
        const a = i * 2.1 + Math.random() * 1.4, d = 55 + Math.random() * 40;
        x = r.x + Math.cos(a) * d;
        z = r.z + Math.sin(a) * d;
        const h = height(x, z);
        if (h > (region === "ashen" ? 11 : 2)) break;
      }
      const m = this.marker(x, z, 0x60ff90, "Recover the relic", 3.5, () => {
        this.removeMarker(m);
        this.count++;
        audio.sfx("level");
        toast(`Relic recovered (${this.count}/3)`, "quest");
        for (let j = 0; j < 3; j++) {
          const id = r.wildlife.find((w) => CREATURES[w].temper === "hostile") ?? "wolf";
          g.creatures.spawn(id, x + Math.sin(j * 2) * 10, z + Math.cos(j * 2) * 10, { temporary: true, aggro: true });
        }
        if (this.count === 3) {
          banner("Extract!", "Return to the blue beacon");
          const e = this.marker(sx, sz, 0x40c0ff, "Extract", 4, () => {
            this.removeMarker(e);
            storeRecords((rec) => rec.expeditions++);
            this.win("Expedition Successful", [`Extracted from ${r.name} in ${Math.round(this.t)}s.`], 300 + r.level * 30, 300 + r.level * 40, [["crystal", 4], ["ore", 6], [region === "ashen" ? "ember" : region === "frost" ? "frost_shard" : region === "celestial" ? "celestite" : "void_essence", 5]]);
          });
        }
      });
    }
    banner(this.title, "Limited supplies. Recover 3 relics and extract.");
  }

  // ---------- events ----------
  onClue(_id: string) {
    void _id;
  }
  onKill(c: Creature) {
    if (this.mode === "survival") this.score += c.def.xp * (1 + this.stage * 0.1);
    if (this.mode === "hunts" && c.def.id === this.opts.quarry) this.finishHunt(c.def.id, c.def.name);
  }
  onLegendary(id: string) {
    if (this.mode === "story" || this.mode === "explore") {
      storeRecords((r) => {
        if (!r.hunts.includes(id)) r.hunts.push(id);
      });
      giveGear(game.profile, makeGear("accessory", 4, `${CREATURES[id].name.split(",")[0]} Fang`));
      toast("A legendary trinket drops", "loot");
    }
  }

  /** Returns true if the mode consumed the boss kill (no story rewards). */
  onBossDeath(b: Boss): boolean {
    const g = this.g;
    if (this.mode === "story" || this.mode === "explore") return false;
    if (this.mode === "bossrush") {
      this.stage++;
      banner(`${b.def.name} defeated`, `${this.stage}/7`);
      pendingRewards.gold += 100 * this.stage;
      pendingRewards.xp += 200 * this.stage;
      g.player.hp = Math.min(g.stats.maxHp, g.player.hp + g.stats.maxHp * 0.6);
      g.player.mp = g.stats.maxMana;
      game.profile.inventory.hp_potion = (game.profile.inventory.hp_potion ?? 0) + 1;
      setTimeout(() => {
        const i = g.bosses.indexOf(b);
        if (i >= 0) {
          b.dispose();
          g.bosses.splice(i, 1);
        }
      }, 2500);
      if (this.stage >= 7) {
        const time = Math.round(this.t);
        storeRecords((r) => {
          r.bossRushClears = (r.bossRushClears ?? 0) + 1;
          r.bossRushBest = Math.min(r.bossRushBest ?? Infinity, time);
        });
        this.win("Boss Rush Conquered", [`Total time: ${Math.floor(time / 60)}m ${time % 60}s`], 2000, 4000, [["core_hunt", 1]]);
      } else this.wait = 5;
    } else if (this.mode === "survival") {
      this.score += 500 * this.stage;
      setTimeout(() => {
        const i = g.bosses.indexOf(b);
        if (i >= 0) {
          b.dispose();
          g.bosses.splice(i, 1);
        }
      }, 500);
    } else if (this.mode === "dungeon") {
      const room = this.rooms[this.rooms.length - 1];
      const tier = this.opts.tier ?? 1;
      const m = this.marker(room.x, room.z, 0xffd040, "Open the dungeon's treasure", 3.5, () => {
        this.removeMarker(m);
        storeRecords((r) => r.dungeons++);
        this.win("Dungeon Cleared", [`${this.title} conquered.`], 250 * tier, 400 * tier, [["crystal", 2 * tier], ["ore", 4 * tier], ["core_hunt", tier >= 3 ? 1 : 0]]);
      });
      banner("The treasury opens", "");
    } else if (this.mode === "hunts") this.finishHunt(b.def.id, b.def.name);
    return true;
  }

  objective(): string | null {
    const left = Math.max(0, Math.ceil(this.limit - this.t));
    switch (this.mode) {
      case "bossrush": return `Boss ${Math.min(7, this.stage + 1)} of 7 · ${Math.floor(this.t)}s`;
      case "survival": return `Wave ${this.stage} · Score ${Math.round(this.score)}`;
      case "trials": {
        const id = this.opts.trial!;
        if (id === "damage") return `Damage ${Math.round(this.score)} · ${left}s`;
        const goal = { weapon: 8, dodge: 5, parry: 5, time: 10, element: 6 }[id as "weapon"];
        const weak = id === "element" ? " · " + this.g.creatures.list.filter((c) => c.alive).map((c) => c.def.weak).filter((v, i, a) => v && a.indexOf(v) === i).map((e) => ELEMENTS[e as ElementId].name).join(", ") : "";
        return `${this.count}/${goal} · ${left}s${weak}`;
      }
      case "dungeon": return `Chamber ${this.stage + 1}/${this.rooms.length} · ${this.rooms[this.stage]?.type ?? ""}`;
      case "hunts": return this.count < 3 ? `Evidence ${this.count}/3` : "Slay your quarry";
      case "expedition": return `Relics ${this.count}/3 · ${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}${this.count >= 3 ? " · Extract!" : ""}`;
      default: return null;
    }
  }

  get guide() {
    if (!this.beacon && !this.markers.length) return null;
    const p = this.g.player.pos;
    let best = this.markers[0]?.pos ?? this.beacon;
    for (const m of this.markers) if (m.pos.distanceTo(p) < best!.distanceTo(p)) best = m.pos;
    return best ? { x: best.x, z: best.z } : null;
  }

  update(dt: number) {
    for (const m of this.markers) m.mesh.children[0].rotation.y += dt * 2;
    if (this.finished || this.g.player.hp <= 0) return;
    if (this.mode === "trials") this.updateTrial(dt);
    else if (this.mode === "bossrush") this.updateRush(dt);
    else if (this.mode === "survival") this.updateSurvival(dt);
    else if (this.mode === "dungeon") this.updateDungeon(dt);
    else if (this.mode === "expedition") {
      this.t += dt;
      if (this.t > this.limit) this.fail("The expedition window closed.");
    }
  }

  dispose() {
    for (const o of this.objects) {
      o.removeFromParent();
      o.traverse((c) => {
        const m = c as THREE.Mesh;
        if (this.objects.includes(c) || m.isMesh) m.geometry?.dispose();
      });
    }
    for (const c of this.colliders) this.g.physics.remove(c);
    for (const t of this.textures) t.dispose();
    this.textures = [];
    this.objects = [];
    this.colliders = [];
    this.markers = [];
    this.g.dummies = [];
  }
}
export const ALL_ELEMENTS = ELEMENT_IDS;
