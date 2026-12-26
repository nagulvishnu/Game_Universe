import * as THREE from "three";
import { abilityUnlocked, addItem, count, grantXp, questAvailable, signalQuests } from "../core/progression";
import { ITEMS, WEAPONS } from "../data/items";
import { ABILITIES } from "../data/skills";
import { CONVERSATIONS, LOGS, LYRA_BARKS, QUESTS, QUEST_MAP, SPEAKERS } from "../data/story";
import { DISTRICTS, INTERACTS, NPCS, TRAM_STOPS, TRIALS, type InteractDef, type NpcDef } from "../data/world";
import { applyPose, box, createHumanoid, cyl, glow, idlePose, mesh, sphere, torus, toon, type Humanoid } from "./models";
import { moveBody, turnToward } from "./physics";
import { districtAt, groundHeight, waterAt, ARENAS } from "./world";
import type { Game } from "./game";

interface Npc {
  def: NpcDef;
  model: Humanoid;
  pos: THREE.Vector3;
  marker: THREE.Mesh;
  yaw: number;
}

export interface Vehicle {
  kind: "bike" | "car";
  group: THREE.Group;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  yaw: number;
  speed: number;
}

const ARENA_WAVES = [["soldier", "soldier", "drone", "drone"], ["assassin", "mutant", "soldier", "assassin"], ["enforcer", "hunter", "mutant"]];

export class Interactions {
  npcs: Npc[] = [];
  vehicles: Vehicle[] = [];
  riding: Vehicle | null = null;
  onTram = false;
  private bike: Vehicle;
  trial: { id: string; ring: number; time: number; mesh: THREE.Mesh; next: THREE.Mesh } | null = null;
  arena: { wave: number; delay: number } | null = null;
  private eventTimer = 80;
  event: { kind: "ambush" | "supply" | "surge"; pos: THREE.Vector3; time: number; mesh: THREE.Object3D | null } | null = null;
  prompt = "";
  private action: (() => void) | null = null;
  private engineT = 0;

  constructor(private g: Game) {
    for (const def of NPCS) {
      const model = createHumanoid({
        suit: def.color, trim: "#d8d8e8", skin: "#f6cdb4", hairColor: def.hair, eyeColor: "#66ccff", energy: "#ffd9a0",
        hair: (def.id.length + def.hair.charCodeAt(1)) % 4, outfit: def.id === "orchid" || def.id === "kessler" || def.id === "silas" ? 2 : 0,
        armor: def.id === "mara" ? 1 : 0, accessory: def.id === "kessler" || def.id === "pip" ? 2 : 0,
      });
      model.root.position.set(...def.pos);
      if (def.id === "pip") model.root.scale.setScalar(0.85);
      const marker = mesh(model.root, sphere(0.14), glow("#ffd166", 3), 0, 2.45, 0);
      marker.scale.set(0.8, 1.7, 0.8);
      g.scene.add(model.root);
      this.npcs.push({ def, model, pos: new THREE.Vector3(...def.pos), marker, yaw: 0 });
    }
    this.bike = this.makeVehicle("bike", new THREE.Vector3(0, -100, 0), 0);
    for (const [x, z, yaw] of [[-8, 262, 0], [-214, 96, 1.6], [20, -38, 3.1], [-214, -168, 0.8]] as const) this.makeVehicle("car", new THREE.Vector3(x, 0, z), yaw);
    for (const id of g.data.opened) g.world.setInteractState(id, true);
  }

  get arenaActive() {
    return !!this.arena;
  }

  private makeVehicle(kind: "bike" | "car", pos: THREE.Vector3, yaw: number): Vehicle {
    const g = new THREE.Group();
    if (kind === "bike") {
      mesh(g, box(0.45, 0.4, 1.8), toon("#242a48"), 0, 0.7, 0, 0.07);
      mesh(g, box(0.5, 0.35, 0.6), toon("#e8ecf6"), 0, 0.95, 0.55, 0.07).rotation.x = -0.5;
      for (const z of [-0.95, 0.95]) {
        mesh(g, torus(0.36, 0.13), toon("#111118"), 0, 0.45, z).rotation.y = Math.PI / 2;
        mesh(g, torus(0.36, 0.035), glow("#4ff2ff", 2.6), 0, 0.45, z).rotation.y = Math.PI / 2;
      }
      mesh(g, box(0.48, 0.06, 1.4), glow("#ff4fd8", 2), 0, 0.55, 0);
    } else {
      mesh(g, box(2, 0.55, 3.8), toon("#7a2b6e"), 0, 0.2, 0, 0.04);
      mesh(g, box(1.6, 0.5, 1.8), toon("#1a2440"), 0, 0.7, -0.3, 0.05);
      for (const x of [-0.9, 0.9]) for (const z of [-1.4, 1.4]) mesh(g, cyl(0.42, 0.3, 0.18), glow("#4ff2ff", 2), x, -0.1, z);
      mesh(g, box(1.7, 0.1, 0.05), glow("#fff2c0", 3), 0, 0.25, 1.93);
      mesh(g, box(1.7, 0.1, 0.05), glow("#ff2244", 3), 0, 0.25, -1.93);
    }
    g.position.copy(pos);
    g.rotation.y = yaw;
    this.g.scene.add(g);
    const v: Vehicle = { kind, group: g, pos: pos.clone(), vel: new THREE.Vector3(), yaw, speed: 0 };
    this.vehicles.push(v);
    return v;
  }

  // ---------- dialogue with NPCs ----------
  private questTalk(npc: string): boolean {
    const g = this.g;
    return Object.entries(g.data.quests).some(([id, p]) => {
      if (p.done) return false;
      const o = QUEST_MAP[id]?.stages[p.stage]?.obj;
      return (o?.type === "talk" && o.npc === npc) || (o?.type === "collect" && o.npc === npc && Object.entries(o.items).every(([i, n]) => count(g.data, i) >= n));
    });
  }
  private offerFrom(npc: string) {
    return QUESTS.find((q) => q.giver === npc && questAvailable(this.g.data, q));
  }

  talk(n: Npc) {
    const g = this.g;
    if (this.questTalk(n.def.id)) {
      g.handleQuestEvents(signalQuests(g.data, { type: "talk", npc: n.def.id }));
      return;
    }
    const offer = this.offerFrom(n.def.id);
    if (offer) {
      const conv = CONVERSATIONS[offer.offer!];
      g.openDialogue(
        {
          lines: conv.lines,
          choices: [
            { text: `Accept: ${offer.title}` },
            { text: "Not right now" },
          ],
        },
        (i) => {
          if (i === 0) g.startQuest(offer.id);
          if (n.def.shop) g.openShop(n.def.shop);
        },
      );
      return;
    }
    if (n.def.shop) g.openShop(n.def.shop);
    else if (n.def.workshop) g.setPanel("workshop");
    else g.openDialogue(CONVERSATIONS[n.def.chat]);
  }

  // ---------- world objects ----------
  private visible(def: InteractDef) {
    if ((def.kind === "log" || def.kind === "recorder" || def.kind === "crate" || def.kind === "jammer" || def.kind === "chest" || def.kind === "secretdoor") && this.g.data.opened.includes(def.id)) return false;
    return true;
  }

  private promptFor(def: InteractDef): string {
    const g = this.g;
    const used = g.data.opened.includes(def.id);
    if ((def.kind === "console" || def.kind === "memory" || def.kind === "vault") && used) return "";
    if (def.kind === "terminal") return `${def.label} terminal — save & fast travel`;
    return def.label;
  }

  use(def: InteractDef) {
    const g = this.g;
    const d = g.data;
    const open = () => {
      if (!d.opened.includes(def.id)) d.opened.push(def.id);
      g.world.setInteractState(def.id, true);
    };
    const at = new THREE.Vector3(...def.pos).add(new THREE.Vector3(0, 1.5, 0));
    switch (def.kind) {
      case "terminal":
        if (!d.terminals.includes(def.id)) {
          d.terminals.push(def.id);
          g.toast(`Fast travel unlocked: ${def.label}`);
          g.onLevels(grantXp(d, 60));
        }
        g.audio.sfx("teleport");
        g.autosave();
        g.setPanel("travel");
        break;
      case "chest": {
        open();
        const l = def.loot!;
        d.currency.credits += l.credits ?? 0;
        d.currency.shards += l.shards ?? 0;
        d.currency.scrip += l.scrip ?? 0;
        const parts: string[] = [];
        if (l.credits) parts.push(`${l.credits} credits`);
        if (l.shards) parts.push(`${l.shards} shards`);
        if (l.scrip) parts.push(`${l.scrip} scrip`);
        for (const [id, n] of Object.entries(l.items ?? {})) {
          addItem(d, id, n);
          parts.push(`${n}× ${ITEMS[id].name}`);
        }
        g.toast(`Cache: ${parts.join(", ")}`);
        g.audio.sfx("chest");
        g.fx.burst(at, "#ffd166", 50, 6, 0.9, 0.15);
        g.onLevels(grantXp(d, 50));
        break;
      }
      case "log": {
        open();
        d.logs.push(def.logId!);
        const log = LOGS.find((x) => x.id === def.logId)!;
        g.openDialogue({ lines: [{ who: "lyra", text: `Data log recovered — "${log.title}".` }, { who: "lyra", text: log.text }] });
        g.audio.sfx("pickup");
        g.onLevels(grantXp(d, 45));
        break;
      }
      case "vault": {
        if ((d.quests.m4?.stage ?? 0) < 1) {
          g.toast("The vault is sealed. Someone in the market might know why.");
          return;
        }
        if (g.enemies.count("vault") > 0) {
          g.toast("Guardians still active!");
          return;
        }
        if (!d.flags.vaultGuards) {
          d.flags.vaultGuards = 1;
          const [x, y, z] = def.pos;
          for (const [t, dx, dz] of [["enforcer", -9, 0], ["assassin", -7, -7], ["assassin", -7, 7]] as const) g.enemies.spawn(t, new THREE.Vector3(x + dx, y, z + dz), "vault", true, "undercity");
          g.bark(["Vault guardians! Clear them first."]);
          return;
        }
        open();
        addItem(d, "datacore", 1);
        g.toast("Syndicate Data Core acquired");
        g.audio.sfx("chest");
        g.signal({ type: "interact", id: def.id });
        break;
      }
      case "secretdoor":
        open();
        g.audio.sfx("door");
        g.toast("Secret room discovered");
        g.bark(LYRA_BARKS.secret);
        g.onLevels(grantXp(d, 180));
        break;
      case "trial":
        this.startTrial(def.id === "trial_sky" ? "sky" : "rooftop");
        break;
      case "arena":
        this.startArena();
        break;
      case "jammer":
        open();
        g.fx.burst(at.add(new THREE.Vector3(0, 2, 0)), "#ff5533", 80, 14, 0.9, 0.2);
        g.audio.sfx("explosion");
        g.signal({ type: "interact", id: def.id });
        break;
      default: {
        open();
        g.audio.sfx(def.kind === "memory" ? "teleport" : "pickup");
        g.fx.ring(at, def.kind === "memory" ? "#8dff6a" : "#4ff2ff", 0.3, 4, 0.5);
        g.toast(def.kind === "memory" ? "Memory archive restored" : def.kind === "recorder" ? "Recorder found" : def.kind === "crate" ? "Juno's crate recovered" : "Done");
        g.onLevels(grantXp(d, 40));
        g.signal({ type: "interact", id: def.id });
        // some terminals are trapped
        if (def.id === "relay1" || def.id === "console2" || def.id === "mem2" || def.id === "uplink1") {
          const [x, , z] = def.pos;
          const types = def.id === "relay1" ? ["drone", "drone"] : def.id === "console2" ? ["soldier", "drone"] : def.id === "mem2" ? ["mutant", "assassin"] : ["hunter", "assassin"];
          types.forEach((t, i) => g.enemies.spawn(t, new THREE.Vector3(x + 7 * (i ? 1 : -1), 0, z + 5), "ambush", true).alert());
          g.bark(["Ambush!"]);
        }
      }
    }
  }

  // ---------- trials ----------
  startTrial(id: string) {
    const g = this.g;
    this.endTrial();
    const t = TRIALS[id];
    const ringMesh = new THREE.Mesh(new THREE.TorusGeometry(2.2, 0.14, 8, 32), glow("#3aff88", 2.6));
    const next = new THREE.Mesh(new THREE.TorusGeometry(1.2, 0.06, 8, 24), glow("#2a8855", 1.5));
    g.scene.add(ringMesh, next);
    this.trial = { id, ring: 0, time: t.time, mesh: ringMesh, next };
    g.banner(t.name, `${t.rings.length} rings · ${t.time} seconds`);
    g.audio.sfx("quest");
  }
  private endTrial() {
    if (!this.trial) return;
    this.g.scene.remove(this.trial.mesh, this.trial.next);
    this.trial.mesh.geometry.dispose();
    this.trial.next.geometry.dispose();
    this.trial = null;
  }
  private updateTrial(dt: number) {
    const t = this.trial;
    if (!t) return;
    const g = this.g;
    const def = TRIALS[t.id];
    t.time -= dt;
    const ring = new THREE.Vector3(...def.rings[t.ring]);
    t.mesh.position.copy(ring).add(new THREE.Vector3(0, 1, 0));
    t.mesh.rotation.y += dt * 2;
    const nx = def.rings[t.ring + 1];
    t.next.visible = !!nx;
    if (nx) t.next.position.set(nx[0], nx[1] + 1, nx[2]);
    if (g.player.center.distanceTo(t.mesh.position) < 3) {
      t.ring++;
      g.audio.sfx("pickup");
      g.fx.burst(t.mesh.position, "#3aff88", 30, 7, 0.5);
      g.player.stamina = g.player.stats.maxStamina;
      if (t.ring >= def.rings.length) {
        const elapsed = Math.round((def.time - t.time) * 100) / 100;
        const best = g.data.trials[t.id];
        g.data.trials[t.id] = best ? Math.min(best, elapsed) : elapsed;
        g.banner("TRIAL COMPLETE", `${elapsed.toFixed(2)}s`);
        g.audio.sfx("levelup");
        if (!best) {
          g.data.currency.scrip += 4;
          g.onLevels(grantXp(g.data, 200));
        }
        const id = t.id;
        this.endTrial();
        g.signal({ type: "trial", id });
        g.submitRecord(`trial:${id}`, elapsed);
        return;
      }
    }
    if (t.time <= 0 || g.player.state === "dead") {
      this.endTrial();
      g.toast("Trial failed — try again from the beacon");
    }
  }

  // ---------- arena ----------
  startArena() {
    if (this.arena) return;
    const g = this.g;
    g.enemies.clear();
    this.arena = { wave: 0, delay: 2 };
    g.banner("THE PIT", "Survive three waves");
    g.player.teleport([ARENAS.pit.x, ARENAS.pit.y, ARENAS.pit.z + 8]);
    g.player.yaw = g.camYaw = Math.PI;
  }
  private updateArena(dt: number) {
    const a = this.arena;
    if (!a) return;
    const g = this.g;
    const c = ARENAS.pit;
    const p = g.player.pos;
    const d = Math.hypot(p.x - c.x, p.z - c.z);
    if (d > c.r) {
      p.x = c.x + ((p.x - c.x) / d) * c.r;
      p.z = c.z + ((p.z - c.z) / d) * c.r;
    }
    if (g.enemies.count("arena") > 0) return;
    a.delay -= dt;
    if (a.delay > 0) return;
    if (a.wave >= ARENA_WAVES.length) {
      this.arena = null;
      g.data.currency.scrip += 8;
      g.data.currency.credits += 200;
      g.banner("VICTORY", "+8 Arena Scrip");
      g.audio.sfx("levelup");
      g.player.setState("victory", 2);
      g.signal({ type: "arena", id: "pit" });
      return;
    }
    ARENA_WAVES[a.wave].forEach((t, i, all) => {
      const ang = (i / all.length) * Math.PI * 2;
      g.enemies.spawn(t, new THREE.Vector3(c.x + Math.cos(ang) * 12, c.y, c.z + Math.sin(ang) * 12), "arena", true, "undercity").alert();
    });
    a.wave++;
    a.delay = 2.5;
    g.banner(`WAVE ${a.wave}`, "");
  }

  // ---------- dynamic events ----------
  private startEvent() {
    const g = this.g;
    const p = g.player.pos;
    const a = Math.random() * 6.28;
    const pos = new THREE.Vector3(p.x + Math.cos(a) * 22, 0, p.z + Math.sin(a) * 22);
    pos.y = groundHeight(pos.x, pos.z);
    if (Math.abs(pos.y - p.y) > 4 || Math.abs(pos.x) > 440 || Math.abs(pos.z) > 440 || g.world.colliders.query(pos.x, pos.z, 2).some((b) => pos.x > b.x1 - 1 && pos.x < b.x2 + 1 && pos.z > b.z1 - 1 && pos.z < b.z2 + 1 && b.y1 < pos.y + 2 && b.y2 > pos.y + 0.2)) return false;
    const kind = (["ambush", "supply", "surge"] as const)[Math.floor(Math.random() * 3)];
    let m: THREE.Object3D | null = null;
    if (kind !== "ambush") {
      m = new THREE.Group();
      if (kind === "supply") mesh(m, box(1.4, 1, 1.4), toon("#2a6a5a"), 0, 0.5, 0, 0.06);
      else mesh(m, sphere(0.6), glow("#c77dff", 2.5), 0, 1.2, 0);
      mesh(m, cyl(0.15, 0.15, 40), glow(kind === "supply" ? "#5cf2a2" : "#c77dff", 1.6), 0, 21, 0);
      m.position.copy(pos);
      g.scene.add(m);
    } else {
      const types = districtAt(pos.x, pos.z).level > 6 ? ["assassin", "soldier", "hunter"] : ["drone", "drone", "soldier"];
      types.forEach((t, i) => g.enemies.spawn(t, pos.clone().add(new THREE.Vector3(i * 2 - 2, 0, i)), "event", true));
    }
    this.event = { kind, pos, time: 60, mesh: m };
    g.toast(kind === "ambush" ? "WORLD EVENT: Choir patrol inbound" : kind === "supply" ? "WORLD EVENT: Supply drop nearby (green beam)" : "WORLD EVENT: Ether surge (violet beam)");
    g.audio.sfx("alert");
    return true;
  }
  private endEvent(success: boolean) {
    const g = this.g;
    const e = this.event;
    if (!e) return;
    if (e.mesh) g.scene.remove(e.mesh);
    this.event = null;
    this.eventTimer = 100 + Math.random() * 60;
    if (!success) return;
    g.audio.sfx("chest");
    if (e.kind === "ambush") {
      g.data.currency.credits += 150;
      g.toast("Patrol destroyed: +150 credits");
      g.onLevels(grantXp(g.data, 80));
    } else if (e.kind === "supply") {
      addItem(g.data, "medgel", 2);
      addItem(g.data, "cell", 1);
      addItem(g.data, "circuit", 2);
      g.toast("Supply drop: 2 Med-Gel, 1 Ether Cell, 2 Circuits");
    } else {
      addItem(g.data, "crystal", 2);
      g.data.currency.shards += 2;
      g.player.energy = g.player.stats.maxEnergy;
      g.toast("Ether surge absorbed: +2 crystals, +2 shards");
    }
  }

  // ---------- vehicles ----------
  summonBike() {
    const g = this.g;
    const p = g.player;
    if (this.riding) {
      this.dismount();
      return;
    }
    if (g.bosses.active || this.arena || !p.grounded || p.state !== "move" || p.pos.y < -4 || p.swimming) {
      g.toast("Cannot summon the motorcycle here");
      return;
    }
    this.bike.pos.copy(p.pos);
    this.bike.yaw = p.yaw;
    this.bike.speed = 0;
    g.fx.burst(p.center, "#4ff2ff", 40, 6, 0.5);
    g.audio.sfx("teleport");
    this.mount(this.bike);
  }
  private mount(v: Vehicle) {
    const g = this.g;
    this.riding = v;
    g.player.setState("ride");
    g.camYaw = v.yaw;
    g.lockTarget = null;
  }
  dismount() {
    const g = this.g;
    const v = this.riding;
    if (!v) return;
    this.riding = null;
    const side = new THREE.Vector3(Math.cos(v.yaw), 0, -Math.sin(v.yaw));
    let at = v.pos.clone().addScaledVector(side, 1.6);
    if (g.world.colliders.query(at.x, at.z, 0.4).some((b) => at.x > b.x1 - 0.4 && at.x < b.x2 + 0.4 && at.z > b.z1 - 0.4 && at.z < b.z2 + 0.4 && b.y2 > at.y + 0.5 && b.y1 < at.y + 1.7)) at = v.pos.clone();
    g.player.teleport(at);
    g.player.yaw = v.yaw;
    if (v.kind === "bike") v.pos.set(0, -100, 0);
  }

  private updateVehicles(dt: number) {
    const g = this.g;
    const v = this.riding;
    for (const o of this.vehicles) {
      if (o === v) continue;
      o.group.position.copy(o.pos);
      if (o.kind === "car") o.group.position.y += 0.7 + Math.sin(g.time * 2 + o.pos.x) * 0.08;
      o.group.rotation.set(0, o.yaw, 0);
    }
    if (!v) return;
    const m = g.input.move();
    const max = v.kind === "bike" ? 40 : 32;
    const boost = g.input.held("sprint") ? 1.3 : 1;
    if (m.y > 0.1) v.speed += (max * boost - v.speed) * dt * 0.9 * m.y;
    else if (m.y < -0.1) v.speed = Math.max(-9, v.speed - 38 * dt);
    else v.speed *= 1 - 0.7 * dt;
    if (g.input.held("jump")) v.speed *= 1 - 3.5 * dt;
    const steer = m.x * Math.min(1, Math.abs(v.speed) / 7) * (v.kind === "bike" ? 2.1 : 1.7);
    v.yaw -= steer * dt * Math.sign(v.speed || 1);
    const fwd = new THREE.Vector3(Math.sin(v.yaw), 0, Math.cos(v.yaw));
    const want = fwd.multiplyScalar(v.speed);
    v.vel.x += (want.x - v.vel.x) * Math.min(1, dt * (v.kind === "bike" ? 7 : 3));
    v.vel.z += (want.z - v.vel.z) * Math.min(1, dt * (v.kind === "bike" ? 7 : 3));
    v.vel.y -= 30 * dt;
    const before = v.pos.clone();
    const r = moveBody(g.world.colliders, v.pos, v.vel, dt, v.kind === "bike" ? 0.7 : 1.3, 1.4, v.vel.y <= 0);
    // hover cars skim water, bikes sink into it
    const water = waterAt(v.pos.x, v.pos.y + 0.2, v.pos.z);
    if (water) {
      if (v.kind === "car") {
        v.pos.y = water.water!;
        v.vel.y = 0;
      } else {
        this.dismount();
        return;
      }
    }
    if (r.wall) {
      const moved = before.distanceTo(v.pos);
      if (Math.abs(v.speed) > 14 && moved < Math.abs(v.speed) * dt * 0.6) {
        g.fx.addShake(0.5);
        g.fx.burst(v.pos, "#ffd166", 20, 8, 0.4);
        g.audio.sfx("hit");
        v.speed *= -0.25;
      }
    }
    // ram enemies
    if (Math.abs(v.speed) > 12)
      for (const e of g.enemies.list)
        if (e.alive && e.pos.distanceTo(v.pos) < e.radius + 1.4) {
          e.damage(Math.abs(v.speed) * 2.5, { stagger: 80, knock: 18, launch: true, from: v.pos });
          g.audio.sfx("hit");
          v.speed *= 0.75;
        }
    v.group.position.copy(v.pos);
    if (v.kind === "car") v.group.position.y += 0.8;
    v.group.rotation.set(0, v.yaw, v.kind === "bike" ? steer * Math.min(1, Math.abs(v.speed) / 30) * 0.35 : steer * 0.08, "YXZ");
    const p = g.player;
    p.pos.copy(v.pos);
    if (v.kind === "car") p.pos.y += 0.6;
    p.yaw = v.yaw;
    p.vel.set(v.vel.x, 0, v.vel.z);
    p.pose(dt);
    if (Math.abs(v.speed) > 10 && Math.random() < 0.8) g.fx.burst(v.pos.clone().addScaledVector(want.normalize(), -1.4 * Math.sign(v.speed)).add(new THREE.Vector3(0, 0.4, 0)), v.kind === "bike" ? "#4ff2ff" : "#ff4fd8", 2, 2, 0.35, 0.16, 0);
    this.engineT -= dt;
    if (this.engineT <= 0 && Math.abs(v.speed) > 2) {
      this.engineT = 0.14 - Math.min(0.08, Math.abs(v.speed) * 0.002);
      g.audio.sfx("engine", 0.5 + Math.abs(v.speed) / 40);
    }
  }

  // ---------- per frame ----------
  update(dt: number) {
    const g = this.g;
    const p = g.player;
    this.prompt = "";
    this.action = null;
    let best = 3;
    const consider = (d: number, label: string, fn: () => void) => {
      if (d < best && label) {
        best = d;
        this.prompt = label;
        this.action = fn;
      }
    };

    for (const n of this.npcs) {
      const dist = n.pos.distanceTo(p.pos);
      n.model.root.visible = dist < 70;
      if (dist > 70) continue;
      const want = dist < 7 ? Math.atan2(p.pos.x - n.pos.x, p.pos.z - n.pos.z) : 0;
      n.yaw = turnToward(n.yaw, want, 5, dt);
      n.model.root.rotation.y = n.yaw;
      const pose = idlePose(g.time + n.pos.x);
      if (dist < 7) {
        pose.foreR = [-1.1 + Math.sin(g.time * 3) * 0.15, 0, 0];
      }
      applyPose(n.model, pose, dt, 8);
      const quest = this.questTalk(n.def.id);
      n.marker.visible = quest || !!this.offerFrom(n.def.id);
      n.marker.material = glow(quest ? "#ffd166" : "#4ff2ff", 3);
      n.marker.position.y = 2.45 + Math.sin(g.time * 3) * 0.1;
      consider(dist, `Talk to ${SPEAKERS[n.def.speaker].name === "Citizen" ? n.def.name : SPEAKERS[n.def.speaker].name}`, () => this.talk(n));
    }
    for (const def of INTERACTS) {
      if (Math.abs(def.pos[0] - p.pos.x) > 5 || Math.abs(def.pos[2] - p.pos.z) > 5 || Math.abs(def.pos[1] - p.pos.y) > 3 || !this.visible(def)) continue;
      consider(Math.hypot(def.pos[0] - p.pos.x, def.pos[2] - p.pos.z), this.promptFor(def), () => this.use(def));
    }
    const boss = g.bosses.active;
    if (boss)
      for (const py of boss.pylons) if (py.active) consider(py.pos.distanceTo(p.pos) - 0.6, "Overload pylon", () => boss.overload(py));

    // lift
    const lift = g.world.lift;
    const nearLift = Math.hypot(p.pos.x - lift.x, p.pos.z - lift.z);
    if (nearLift < 7 && Math.abs(p.pos.y - lift.y) < 3) {
      consider(Math.min(2.9, nearLift * 0.5), g.data.flags.boss_seraph ? "Use summit lift" : "Summit lift (no power — SERAPH controls it)", () => {
        if (!g.data.flags.boss_seraph) return;
        lift.target = lift.y > 30 ? 0.12 : 60;
        g.audio.sfx("door");
      });
    } else if (nearLift < 12 && g.data.flags.boss_seraph && Math.abs(p.pos.y - lift.y) > 20) {
      consider(2.9, "Call lift", () => (lift.target = p.pos.y > 30 ? 60 : 0.12));
    }
    if (nearLift < 3.6 && Math.abs(p.pos.y - lift.y) < 0.8 && Math.abs(lift.target - lift.y) > 0.1) {
      p.pos.y = lift.y + 0.02;
      p.vel.y = 0;
    }

    // tram
    const tram = g.world.tram;
    if (this.onTram) {
      p.pos.copy(tram.pos).add(new THREE.Vector3(0, 0.72, 0));
      p.vel.set(0, 0, 0);
      p.model.root.position.copy(p.pos);
      const stop = tram.wait > 0 ? TRAM_STOPS[tram.index].name : `→ ${TRAM_STOPS[(tram.index + 1) % TRAM_STOPS.length].name}`;
      best = 99;
      this.prompt = tram.wait > 0 ? `Leave the tram at ${stop}` : `Riding ${stop}`;
      this.action = tram.wait > 0 ? () => {
        this.onTram = false;
        p.teleport([tram.pos.x + 3.5, 0, tram.pos.z + 1]);
      } : null;
    } else if (tram.wait > 0 && tram.pos.distanceTo(p.pos) < 6) {
      consider(2.8, "Board the automated tram", () => {
        this.onTram = true;
        p.setState("move");
        g.audio.sfx("door");
      });
    }

    for (const v of this.vehicles) if (v.kind === "car" && !this.riding) consider(v.pos.distanceTo(p.pos) - 1.2, "Drive hover car", () => this.mount(v));

    if (this.riding) {
      this.prompt = "Exit vehicle";
      this.action = () => this.dismount();
    }
    if (g.input.pressed("interact") && this.action && p.state !== "dead" && p.state !== "finisher") this.action();
    if (g.input.pressed("vehicle") && p.state !== "dead") this.summonBike();
    this.updateVehicles(dt);
    this.updateTrial(dt);
    this.updateArena(dt);

    // random events
    if (this.event) {
      const e = this.event;
      e.time -= dt;
      if (e.mesh) e.mesh.children[0].rotation.y += dt * 2;
      if (e.kind === "ambush") {
        if (g.enemies.count("event") === 0) this.endEvent(true);
        else if (e.time <= 0) this.endEvent(false);
      } else if (e.pos.distanceTo(p.pos) < 2.5) this.endEvent(true);
      else if (e.time <= 0) this.endEvent(false);
    } else if (!g.bosses.active && !this.arena && !this.trial && !g.inCombat && g.data.quests.m1?.done) {
      this.eventTimer -= dt;
      if (this.eventTimer <= 0 && !this.startEvent()) this.eventTimer = 8;
    }

    // discovery
    const d = districtAt(p.pos.x, p.pos.z);
    if (!g.data.discovered.includes(d.id) && Math.hypot(p.pos.x - d.x, p.pos.z - d.z) < d.r * 0.85) {
      g.data.discovered.push(d.id);
      g.banner(d.name, `Discovered · recommended level ${d.level}`);
      g.bark(LYRA_BARKS[d.id]);
      g.audio.sfx("quest");
      g.onLevels(grantXp(g.data, 120));
    }
  }

  newAbilities(before: string[]) {
    return ABILITIES.filter((a) => abilityUnlocked(this.g.data, a.id) && !before.includes(a.id));
  }
  weaponName() {
    return WEAPONS[this.g.data.equippedWeapon].name;
  }
  districtName() {
    const p = this.g.player.pos;
    return DISTRICTS.find((d) => d.id === districtAt(p.x, p.z).id)!.name;
  }

  reset() {
    this.endTrial();
    this.arena = null;
    this.onTram = false;
    if (this.riding) {
      if (this.riding.kind === "bike") this.riding.pos.set(0, -100, 0);
      this.riding = null;
    }
    this.endEvent(false);
  }
}
