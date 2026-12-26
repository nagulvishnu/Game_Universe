/* Instanced game modes. All share the character, combat, loot and progression systems. */
import * as THREE from "three";
import { CREATURES, BOSS_ORDER, type CreatureDef } from "../data/creatures";
import { REGIONS, LEGENDARY_SPOTS, type RegionId } from "../data/world";
import { WEAPONS } from "../data/items";
import { addItem } from "../state/character";
import { useStore, toast, banner } from "../state/store";
import { audio } from "./audio";
import { INSTANCE_X } from "./worldgen";
import { say, closeDialog } from "./quests";
import { Ico, Torus, Cone, Cyl } from "./models";
import type { Game } from "./game";

export type ModeKind = "survival" | "bossrush" | "dungeon" | "trial" | "expedition";

CREATURES.dummy = { id: "dummy", name: "Training Effigy", rig: "treant", size: 0.9, color: 0x9a7a4a, accent: 0xff6040, hp: 160, speed: 0, xp: 4, temper: "passive", weak: [], resist: [], attacks: [], drops: [], habitat: "verdant", desc: "A practice target." } as CreatureDef;
CREATURES.sparring = { id: "sparring", name: "Sparring Construct", rig: "knight", size: 1.2, color: 0x6a6a7a, accent: 0x40c0ff, hp: 99999, speed: 4, xp: 0, temper: "hostile", weak: [], resist: [], drops: [], habitat: "verdant", desc: "It never tires.", attacks: [{ kind: "melee", name: "Cut", dmg: 10, range: 3.2, windup: 0.75, cd: 1.6 }, { kind: "charge", name: "Lunge", dmg: 12, range: 14, windup: 0.9, cd: 6 }] } as CreatureDef;

export class Modes {
  kind: ModeKind | null = null;
  label = "";
  private arg = "";
  private t = 0;
  private wave = 0;
  private score = 0;
  private state = "";
  private returnPos = new THREE.Vector3();
  private markers: { mesh: THREE.Object3D; x: number; z: number; data: number; done: boolean }[] = [];
  private gates: { z: number; open: boolean; mesh: THREE.Mesh }[] = [];
  private room = 0;
  private hits = 0;
  private count = 0;
  private seq = 0;
  hunt: string | null = null;

  constructor(private g: Game) {}
  get active() { return this.kind !== null; }

  private enter(theme: RegionId, circles: [number, number, number][], rects: [number, number, number, number][], color: number, spawnZ = 0) {
    const g = this.g;
    if (g.player.pos.x < 2000) this.returnPos.copy(g.player.pos);
    g.resetWorldState();
    g.world.setInstance(theme, circles, rects, color);
    g.content.setVisible(false);
    g.player.pos.set(INSTANCE_X, 1, spawnZ); g.player.camYaw = Math.PI; g.player.yaw = 0;
    g.player.refill();
    useStore.setState({ panel: null, result: null, dialog: null });
  }
  private at(x: number, z: number) { return new THREE.Vector3(INSTANCE_X + x, 1, z); }
  private spawn(id: string, x: number, z: number, scale = 1) {
    const c = this.g.spawn(id, this.at(x, z), scale);
    c.summoned = true; if (c.def.temper !== "passive") c.aggro = true;
    this.g.fx.flashSphere(c.pos, 2.5, 0x9040ff);
    return c;
  }
  private marker(mesh: THREE.Object3D, x: number, z: number, y = 1.5, data = 0) {
    mesh.position.set(INSTANCE_X + x, y, z); this.g.scene.add(mesh);
    const m = { mesh, x: INSTANCE_X + x, z, data, done: false }; this.markers.push(m); return m;
  }
  private glow(color: number, geo: THREE.BufferGeometry) { return new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color })); }

  start(kind: ModeKind, arg = "") {
    const g = this.g;
    if (this.active) this.cleanup();
    this.kind = kind; this.arg = arg; this.t = 0; this.wave = 0; this.score = 0; this.state = ""; this.room = 0; this.hits = 0; this.count = 0; this.seq = 0;
    g.tempBuff = { damage: 1, speed: 1 };
    const region = (arg in REGIONS ? arg : "verdant") as RegionId;
    const R = REGIONS[region];
    const floor = (c: number) => new THREE.Color(c).multiplyScalar(0.75).getHex();
    if (kind === "survival") {
      this.enter("verdant", [[0, 0, 30]], [], 0x6a6478);
      this.label = "Survival Arena"; this.state = "rest"; this.t = 3;
      banner("Survival Arena", "Escalating waves. Choose a boon after each.");
    } else if (kind === "bossrush") {
      this.enter("verdant", [[0, 0, 34]], [], 0x5a5060, -18);
      g.player.yaw = 0;
      this.label = "Boss Rush"; this.state = "rest"; this.t = 3;
      banner("Boss Rush", "Seven sovereigns, one life.");
    } else if (kind === "dungeon") {
      const circles: [number, number, number][] = [[0, 14, 13], [0, 96, 13], [0, 132, 15], [0, 178, 26]];
      this.enter(region, circles, [[-6, -6, 6, 8], [-5, 24, 5, 86], [-9, 60, 9, 76], [-4, 106, 4, 120], [-4, 145, 4, 156]], floor(R.ground), 0);
      this.label = "Dungeon: " + R.name;
      for (const z of [27, 82, 108, 148]) {
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(12, 5, 0.6), new THREE.MeshBasicMaterial({ color: 0x9050ff, transparent: true, opacity: 0.4, depthWrite: false }));
        mesh.position.set(INSTANCE_X, 3, z); g.scene.add(mesh); this.gates.push({ z, open: false, mesh });
      }
      // spike traps in the long corridor
      for (let i = 0; i < 7; i++) { const trap = new THREE.Group(); for (let k = 0; k < 9; k++) { const s = this.glow(0xc0c0d0, Cone(0.25, 1.3, 5)); s.position.set((k % 3 - 1) * 1.1, 0, Math.floor(k / 3) - 1); trap.add(s); } this.marker(trap, (i % 3 - 1) * 3.2, 36 + i * 6.2, 0.2, i).done = true; }
      // rune pillars puzzle
      [[-6, 92], [6, 92], [6, 101], [-6, 101]].forEach(([x, z], i) => this.marker(this.glow(0x404050, Cyl(0.9, 1.1, 0.5)), x, z, 1.2, 10 + i));
      this.spawnRoom(0);
      banner(this.label, "Clear each chamber to break its ward.");
    } else if (kind === "trial") {
      this.enter("celestial", [[0, 0, 24]], [], 0xb8b0a0, -8);
      this.label = "Combat Trial";
      const w = WEAPONS[g.player.weapon].name;
      if (arg === "mastery") { this.t = 60; for (let i = 0; i < 8; i++) this.spawn("dummy", Math.sin(i * 0.785) * 12, Math.cos(i * 0.785) * 12); banner("Weapon Mastery Trial", `Destroy 8 effigies using your ${w}.`); }
      else if (arg === "dodge") { this.t = 40; banner("Dodge Trial", "Survive 40 seconds. Three hits and you fail."); }
      else if (arg === "parry") { this.t = 75; this.spawn("sparring", 0, 6); banner("Parry Trial", "Parry 6 attacks (hold C just before impact)."); }
      else if (arg === "time") { this.t = 100; this.wave = 0; banner("Time Trial", "Defeat 14 foes as fast as you can."); this.state = "go"; }
      else { this.t = 20; const d = this.spawn("dummy", 0, 6); d.maxHp = d.hp = 1e7; this.score = g.char.stats.damage; banner("Damage Trial", "Deal as much damage as possible in 20 seconds."); }
    } else if (kind === "expedition") {
      this.enter(region, [[0, 0, 62]], [], floor(R.ground2), -54);
      g.player.yaw = 0; g.player.camYaw = Math.PI;
      this.label = "Expedition: " + R.name; this.t = 210; this.count = 3; this.state = "go";
      const spots: [number, number][] = [[-38, -12], [36, -20], [-20, 34], [28, 30], [2, 6]];
      spots.forEach(([x, z], i) => this.marker(this.glow(0x60ffe0, Ico(0.7)), x, z, 2, i));
      const pool = R.creatures.filter((id) => CREATURES[id].temper !== "passive" && !CREATURES[id].aquatic);
      spots.forEach(([x, z], i) => { for (let k = 0; k < 2; k++) { const id = pool[(i + k) % pool.length]; const c = this.g.spawn(id, this.at(x + 4 + k * 3, z + 3)); if (i === 4) c.speedScale = 1.1; } });
      banner(this.label, "Recover 3+ relics and reach extraction. Only 3 field potions.");
    }
    g.fx.shake = 0.3;
  }

  private spawnRoom(room: number) {
    const R = REGIONS[(this.arg in REGIONS ? this.arg : "verdant") as RegionId];
    const pool = R.creatures.filter((id) => !CREATURES[id].aquatic && CREATURES[id].temper !== "passive" && !CREATURES[id].elite);
    const elite = R.creatures.find((id) => CREATURES[id].elite && !CREATURES[id].aquatic) || pool[0];
    if (room === 0) for (let i = 0; i < 4; i++) this.spawn(pool[i % pool.length], (i - 1.5) * 5, 20);
    if (room === 2) { this.spawn(elite, 0, 140, 1.1); for (let i = 0; i < 3; i++) this.spawn(pool[i % pool.length], (i - 1) * 7, 133); }
    if (room === 3) this.g.startBoss(R.boss, this.at(0, 190), 0.4);
  }

  quickPotionLimit() {
    if (this.kind !== "expedition") return true;
    if (this.count <= 0) { toast("No field potions left.", "#ff9090"); return false; }
    this.count--; return true;
  }
  onParry() { if (this.kind === "trial" && this.arg === "parry") { this.hits++; toast(`Parry ${this.hits}/6`, "#fff080"); if (this.hits >= 6) this.finishTrial(true, Math.round(this.t)); } }
  onPlayerHit() { if (this.kind === "trial" && this.arg === "dodge") { this.hits++; toast(`Hit taken (${this.hits}/3)`, "#ff8080"); if (this.hits >= 3) this.finishTrial(false, 0); } }

  private finishTrial(win: boolean, score: number) {
    const g = this.g, c = g.char, key = this.arg;
    let medal = "";
    if (win) {
      const thresholds: Record<string, [number, number]> = { mastery: [40, 25], dodge: [2, 3], parry: [50, 30], time: [60, 35], damage: [1500 + c.level * 150, 700 + c.level * 80] };
      const value = key === "dodge" ? 3 - this.hits : score;
      const [gold, silver] = thresholds[key];
      medal = value >= gold ? "Gold" : value >= silver ? "Silver" : "Bronze";
      const reward = medal === "Gold" ? 400 : medal === "Silver" ? 220 : 100;
      c.gold += reward; g.grantXp(reward + c.level * 15);
      if (medal === "Gold" && !c.records.trials[key + "_sp"]) { c.records.trials[key + "_sp"] = 1; c.skillPts += 1; toast("First gold medal: +1 Skill Point", "#c0a0ff"); }
      c.records.trials[key] = Math.max(c.records.trials[key] || 0, medal === "Gold" ? 3 : medal === "Silver" ? 2 : 1);
    }
    this.end(win, win ? `Trial passed — ${medal} medal` : "Trial failed", win ? [key === "damage" ? `Total damage: ${score}` : key === "dodge" ? `Hits taken: ${this.hits}` : `Time remaining: ${score}s`] : ["Study the telegraphs and try again."], () => this.start("trial", key));
  }

  private end(win: boolean, title: string, lines: string[], retry?: () => void) {
    this.state = "over";
    audio.sfx(win ? "level" : "die");
    if (win) this.g.player.victoryT = 2;
    this.g.after(win ? 1.6 : 0.8, () => {
      useStore.setState({ result: { win, title, lines, buttons: [...(retry ? [{ label: "Play again", action: retry }] : []), { label: "Return to the world", action: () => this.exit() }] } });
    });
    this.g.autosave();
  }

  fail() {
    const g = this.g, c = g.char;
    if (this.state === "over") return;
    if (this.kind === "survival") { c.records.survival = Math.max(c.records.survival, this.score); this.end(false, "Overrun", [`Waves survived: ${this.wave - 1}`, `Score: ${this.score}`, `Best: ${c.records.survival}`], () => this.start("survival")); }
    else if (this.kind === "bossrush") { c.records.bossRush = Math.max(c.records.bossRush, this.wave - 1); this.end(false, "Boss Rush ended", [`Bosses defeated: ${this.wave - 1} / 7`, `Record: ${c.records.bossRush}`], () => this.start("bossrush")); }
    else if (this.kind === "trial") this.finishTrial(false, 0);
    else this.end(false, this.kind === "expedition" ? "Expedition lost" : "Defeated in the depths", ["Your progress and equipment are safe."], () => this.start(this.kind!, this.arg));
  }

  private cleanup() {
    for (const m of this.markers) this.g.scene.remove(m.mesh);
    for (const gate of this.gates) this.g.scene.remove(gate.mesh);
    this.markers = []; this.gates = [];
  }
  exit() {
    if (!this.active) return;
    const g = this.g;
    this.cleanup();
    this.kind = null; g.tempBuff = { damage: 1, speed: 1 };
    g.resetWorldState();
    g.world.clearInstance();
    g.content.setVisible(true);
    g.player.pos.copy(this.returnPos); g.player.refill(); g.player.lastSafe.copy(this.returnPos);
    useStore.setState({ result: null, panel: null });
    g.warmup();
  }

  startHunt(id: string) {
    const g = this.g;
    if (this.active) this.exit();
    const s = LEGENDARY_SPOTS[id];
    this.hunt = id;
    g.travel(s.x - 55, s.z + 40);
    banner("Legendary Hunt: " + CREATURES[id].name, s.clue + " Follow the glowing tracks.");
  }

  private survivalBoons() {
    const g = this.g, pl = g.player;
    const all: [string, () => void][] = [
      ["🗡️ Fury: +20% damage", () => (g.tempBuff.damage *= 1.2)],
      ["💨 Swiftness: +12% move speed", () => (g.tempBuff.speed *= 1.12)],
      ["❤️ Renewal: fully restore HP and mana", () => pl.refill()],
      ["✦ Zeal: fill the ultimate gauge", () => (pl.ult = 100)],
      ["🛡️ Ward: large barrier for the next wave", () => pl.addShield(pl.d.maxHp * 0.6, 60, { reduce: 0.15, reflect: 0, color: 0xffe080 })],
      ["🔥 Elemental surge: +35% damage for 45s", () => (pl.buffs.warcry = 45)],
    ];
    const pick = all.sort(() => Math.random() - 0.5).slice(0, 3);
    say("Arena Spirit", `Wave ${this.wave} cleared · score ${this.score}`, "Choose a temporary boon.", pick.map(([label, fn]) => ({ label, action: () => { fn(); closeDialog(); this.state = "rest"; this.t = 2.5; } })));
  }

  update(dt: number) {
    const g = this.g, pl = g.player, c = g.char;
    if (!this.active || this.state === "over") return;
    const alive = g.actors.filter((a) => a.alive).length;
    if (this.kind === "survival") {
      if (this.state === "rest") {
        this.t -= dt;
        if (this.t <= 0) {
          this.wave++; this.state = "fight";
          banner(`Wave ${this.wave}`, "");
          const pools = [["wolf", "spider"], ["blightwolf", "raider", "salamander"], ["firewolf", "crab", "phantom", "assassin"], ["frostwolf", "cursedknight", "windspirit", "crawler"], ["voidling", "celknight", "darkbeast", "wyvern"]];
          const pool = pools[Math.min(pools.length - 1, Math.floor((this.wave - 1) / 2))];
          const n = Math.min(14, 3 + this.wave);
          const scale = 0.7 + this.wave * 0.08 + c.level * 0.02;
          for (let i = 0; i < n; i++) { const a = (i / n) * 6.28; this.spawn(pool[i % pool.length], Math.sin(a) * 24, Math.cos(a) * 24, scale); }
          if (this.wave % 5 === 0) this.spawn(["treant", "magmagolem", "icetroll", "horror"][(this.wave / 5 - 1) % 4], 0, 22, scale);
        }
      } else if (this.state === "fight" && !alive) {
        this.state = "pick"; this.score += this.wave * 100;
        c.records.survival = Math.max(c.records.survival, this.score);
        c.gold += 20 * this.wave; g.grantXp(30 * this.wave + c.level * 5); if (this.wave % 3 === 0) { addItem(c, "mythril", 1); toast("+1 Mythril"); }
        this.survivalBoons();
      }
    } else if (this.kind === "bossrush") {
      if (this.state === "rest") {
        this.t -= dt;
        if (this.t <= 0) {
          if (this.wave >= BOSS_ORDER.length) return;
          const id = BOSS_ORDER[this.wave]; this.wave++; this.state = "fight";
          const lvlScale = Math.min(1.1, 0.35 + c.level * 0.02);
          g.startBoss(id, this.at(0, 12), lvlScale * (0.8 + this.wave * 0.07));
        }
      } else if (this.state === "fight" && !g.boss && !alive) {
        c.gold += 150 * this.wave; g.grantXp(200 * this.wave); addItem(c, "mythril", 1);
        c.records.bossRush = Math.max(c.records.bossRush, this.wave);
        pl.heal(pl.d.maxHp * 0.55); pl.mp = pl.d.maxMp;
        if (this.wave >= BOSS_ORDER.length) { addItem(c, "ancientsigil", 3); addItem(c, "eclipseshard", 1); this.end(true, "Boss Rush conquered!", ["All seven sovereigns have fallen.", "Rewards: 3× Ancient Sigil, 1× Eclipse Shard"], () => this.start("bossrush")); }
        else { this.state = "rest"; this.t = 6; toast(`Boss ${this.wave}/7 down. +${150 * this.wave} gold. Next in 6s.`, "#ffd86a"); }
      }
    } else if (this.kind === "dungeon") {
      const lp = pl.pos;
      this.gates.forEach((gate) => { if (!gate.open && lp.z > gate.z - 1) lp.z = gate.z - 1; });
      const open = (i: number) => { const gate = this.gates[i]; if (gate && !gate.open) { gate.open = true; gate.mesh.visible = false; audio.sfx("quest"); toast("A ward breaks.", "#c0a0ff"); } };
      if (this.room === 0 && !alive) { open(0); this.room = 1; }
      // traps
      for (const m of this.markers) if (m.data < 10) {
        const phase = (g.time * 0.8 + m.data * 0.37) % 2;
        const up = phase < 0.6;
        m.mesh.position.y = up ? 1.5 : phase > 1.6 ? 1.0 : 0.2;
        if (up && Math.hypot(lp.x - m.x, lp.z - m.z) < 1.8 && lp.y < 2.2) pl.damage({ amount: pl.d.maxHp * 0.12, el: "physical", from: new THREE.Vector3(m.x, 1, m.z), source: "enemy" });
      }
      if (this.room === 1 && lp.z > 72) { open(1); this.room = 1.5; banner("Rune Chamber", "Step on the plates in the order they flash."); this.t = 0; }
      if (this.room === 1.5) {
        this.t += dt;
        const order = [2, 0, 1, 3];
        const flash = Math.floor((this.t % 6) / 0.8);
        for (const m of this.markers) if (m.data >= 10) {
          const i = m.data - 10, mat = (m.mesh as THREE.Mesh).material as THREE.MeshBasicMaterial;
          mat.color.setHex(m.done ? 0x60ff90 : order[flash] === i ? 0xffffff : 0x404050);
          const on = Math.hypot(lp.x - m.x, lp.z - m.z) < 1.1;
          if (on && !m.done && m.mesh.userData.was !== true) {
            if (order[this.seq] === i) { m.done = true; this.seq++; audio.sfx("pickup"); }
            else { this.seq = 0; this.markers.forEach((x) => x.data >= 10 && (x.done = false)); audio.sfx("error"); toast("Wrong order — the runes reset.", "#ff9090"); }
          }
          m.mesh.userData.was = on;
        }
        if (this.seq >= 4) { open(2); this.room = 2; this.spawnRoom(2); addItem(c, "mythril", 1); toast("Puzzle solved: +1 Mythril", "#ffd86a"); }
      }
      if (this.room === 2 && lp.z > 122 && !alive) { open(3); this.room = 2.5; }
      if (this.room === 2.5 && lp.z > 160) { this.room = 3; this.spawnRoom(3); }
      if (this.room === 3 && !g.boss && !alive) {
        const lvl = REGIONS[(this.arg in REGIONS ? this.arg : "verdant") as RegionId].level;
        const gold = 250 + lvl * 25; c.gold += gold; g.grantXp(300 + lvl * 80); addItem(c, "mythril", 2); addItem(c, "goldidol", 1); c.records.dungeons++;
        this.end(true, "Dungeon cleared", [`${gold} gold, 2× Mythril, 1× Golden Idol`, `Dungeons cleared: ${c.records.dungeons}`], () => this.start("dungeon", this.arg));
      }
    } else if (this.kind === "trial") {
      this.t -= dt;
      const a = this.arg;
      if (a === "mastery") { if (!alive) this.finishTrial(true, Math.max(1, Math.round(this.t))); else if (this.t <= 0) this.finishTrial(false, 0); }
      else if (a === "dodge") {
        this.wave -= dt;
        if (this.wave <= 0) {
          this.wave = 0.75;
          const x = pl.pos.x + (Math.random() - 0.5) * 6, z = pl.pos.z + (Math.random() - 0.5) * 6, p = new THREE.Vector3(x, 1, z);
          g.fx.telegraphCircle(p, 3.2, 0.9);
          g.after(0.9, () => { if (this.kind !== "trial") return; g.fx.ring(p, 3.2, 0xff5030); g.fx.burst(p, 0xff7030, 20, 8); audio.sfx("boom", 0.4); if (Math.hypot(pl.pos.x - p.x, pl.pos.z - p.z) < 3.4 && pl.pos.y < 2.5) pl.damage({ amount: 8, el: "fire", from: p, source: "enemy" }); });
        }
        if (this.t <= 0) this.finishTrial(true, 0);
      } else if (a === "parry") { if (this.t <= 0) this.finishTrial(false, 0); pl.hp = Math.max(pl.hp, pl.d.maxHp * 0.5); }
      else if (a === "time") {
        if (this.wave < 14 && alive < 4) { this.spawn(["wolf", "salamander", "raider", "spider"][this.wave % 4], Math.sin(this.wave * 2.1) * 18, Math.cos(this.wave * 2.1) * 18, 0.7 + c.level * 0.02); this.wave++; }
        if (this.wave >= 14 && !alive) this.finishTrial(true, Math.max(1, Math.round(this.t)));
        else if (this.t <= 0) this.finishTrial(false, 0);
      } else if (this.t <= 0) this.finishTrial(true, Math.round(c.stats.damage - this.score));
    } else if (this.kind === "expedition") {
      this.t -= dt;
      const got = this.markers.filter((m) => m.done && m.data < 9).length;
      for (const m of this.markers) {
        if (m.done) continue;
        m.mesh.rotation.y += dt * 2;
        if (Math.random() < dt * 6) g.fx.field(m.mesh.position, 0.6, 0x60ffe0, 1, 3);
        if (Math.hypot(pl.pos.x - m.x, pl.pos.z - m.z) < 2.4) {
          if (m.data < 9) { m.done = true; m.mesh.visible = false; audio.sfx("pickup"); toast(`Relic recovered (${got + 1}/5)`, "#60ffe0"); if (got + 1 === 3) { this.marker(this.glow(0xffe060, Torus(2.6, 0.25)), 0, -55, 1.4, 9).mesh.rotation.x = Math.PI / 2; banner("Extraction open", "Return to the golden ring — or risk more for greater rewards."); } }
          else {
            const gold = 200 * got + c.level * 20; c.gold += gold; g.grantXp(250 * got); addItem(c, "mythril", got - 1); addItem(c, "goldidol", got >= 5 ? 2 : 1); c.records.expeditions++;
            this.end(true, "Extraction successful", [`Relics: ${got}/5`, `${gold} gold, ${got - 1}× Mythril`, `Time left: ${Math.round(this.t)}s`], () => this.start("expedition", this.arg));
            return;
          }
        }
      }
      if (this.t <= 0) this.fail();
    }
  }

  status() {
    if (!this.kind) return this.hunt ? "Hunting: " + CREATURES[this.hunt].name : "";
    if (this.kind === "survival") return `Survival · Wave ${this.wave} · Score ${this.score}`;
    if (this.kind === "bossrush") return `Boss Rush · ${this.wave}/7`;
    if (this.kind === "dungeon") return `${this.label} · Chamber ${Math.floor(this.room) + 1}/4`;
    if (this.kind === "expedition") return `Expedition · ⏱ ${Math.ceil(this.t)}s · Relics ${this.markers.filter((m) => m.done).length}/5 · Field potions ${this.count}`;
    const extra = this.arg === "parry" ? ` · Parries ${this.hits}/6` : this.arg === "dodge" ? ` · Hits ${this.hits}/3` : this.arg === "time" ? ` · Foes ${this.wave - this.g.actors.filter((a) => a.alive).length}/14` : this.arg === "damage" ? ` · Damage ${Math.round(this.g.char.stats.damage - this.score)}` : "";
    return `Trial · ⏱ ${Math.ceil(this.t)}s${extra}`;
  }
}
