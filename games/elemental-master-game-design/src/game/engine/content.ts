/* Open-world population: NPCs, spawning, temples, treasures, boss territories, events and interactions. */
import * as THREE from "three";
import { NPCS, type Npc } from "../data/story";
import { POIS, poi, REGIONS, REGION_IDS, LEGENDARY_SPOTS, type Poi, type RegionId } from "../data/world";
import { CREATURES, BOSSES } from "../data/creatures";
import { ITEMS } from "../data/items";
import { ABILITIES, ELEMENT_INFO, FUSIONS, type DamageType, type Element } from "../data/elements";
import { addItem, countItem } from "../state/character";
import { toast, banner } from "../state/store";
import { audio } from "./audio";
import { npcModel, type Model, Box, Cone, Cyl, Ico, part } from "./models";
import { height, surface, regionAt, rng, inCelestial } from "./worldgen";
import { compose, type Prop } from "./world";
import { Boss, Creature } from "./ai";
import { say, closeDialog } from "./quests";
import type { Game } from "./game";

export interface Interaction { label: string; run: () => void }
interface NpcObj { npc: Npc; model: Model; pos: THREE.Vector3; mark: THREE.Mesh }
interface Temple { poi: Poi; el: Element; braziers: { pos: THREE.Vector3; mesh: THREE.Mesh; lit: number }[]; sequence: number[] | null; next: number; showT: number }
interface Chest { id: string; pos: THREE.Vector3; mesh: THREE.Group; lid: THREE.Object3D }

const TEMPLE_REWARD_HINT: Record<string, string> = { fire: "Light all four braziers with Fire.", lightning: "Charge the coils with Lightning in the order they pulse.", water: "Quench all four braziers with Water.", light: "Restore the lanterns with Light in the order they pulse.", wind: "Spin the four vanes with Wind in the order they pulse.", earth: "Raise the four stones with Earth in the order they pulse." };

export class Content {
  npcs: NpcObj[] = [];
  private temples: Temple[] = [];
  private chests: Chest[] = [];
  private spawnT = 0;
  private eventT = 200;
  private event: { x: number; z: number; ids: Creature[] } | null = null;
  private legendCd: Record<string, number> = {};
  private fishing: { t: number; bite: number; pos: THREE.Vector3; bob: THREE.Mesh } | null = null;
  private bossCd: Record<string, number> = {};
  private group = new THREE.Group();
  interaction: Interaction | null = null;

  constructor(private g: Game) {
    g.scene.add(this.group);
    NPCS.forEach((npc, i) => {
      const v = poi(npc.village);
      const x = v.x + npc.dx, z = v.z + npc.dz;
      const model = npcModel(npc.color, i);
      const pos = new THREE.Vector3(x, height(x, z), z);
      model.group.position.copy(pos);
      model.group.rotation.y = Math.atan2(-npc.dx, -npc.dz);
      const mark = new THREE.Mesh(Cone(0.18, 0.45, 4), new THREE.MeshBasicMaterial({ color: 0xffd040 }));
      mark.rotation.x = Math.PI; mark.position.set(0, 2.55, 0); model.group.add(mark);
      this.group.add(model.group);
      this.npcs.push({ npc, model, pos, mark });
    });
    for (const p of POIS.filter((p) => p.type === "temple")) {
      const el = p.data as Element;
      const braziers = [[-5, -3], [5, -3], [5, 5], [-5, 5]].map(([dx, dz]) => {
        const pos = new THREE.Vector3(p.x + dx, height(p.x + dx, p.z + dz), p.z + dz);
        const base = new THREE.Mesh(Cyl(0.3, 0.55, 1.2), new THREE.MeshLambertMaterial({ color: 0x7a7060 })); base.position.copy(pos).y += 0.7; this.group.add(base);
        const mesh = new THREE.Mesh(Ico(0.45), new THREE.MeshBasicMaterial({ color: 0x303038 })); mesh.position.copy(pos).y += 1.7; this.group.add(mesh);
        return { pos, mesh, lit: 0 };
      });
      const seq = ["lightning", "light", "wind", "earth"].includes(el) ? [2, 0, 3, 1] : null;
      this.temples.push({ poi: p, el, braziers, sequence: seq, next: 0, showT: 0 });
    }
    // treasure chests scattered through every region
    const r = rng(4242);
    for (const id of REGION_IDS) {
      const R = REGIONS[id];
      let made = 0;
      for (let i = 0; i < 80 && made < 6; i++) {
        const x = R.x + (r() - 0.5) * 300, z = R.z + (r() - 0.5) * 300;
        const h = height(x, z);
        if (h < 1 || regionAt(x, z) !== id || (id === "celestial" && h < 45) || POIS.some((p) => Math.hypot(p.x - x, p.z - z) < 20)) continue;
        const mesh = new THREE.Group(); mesh.position.set(x, h, z); mesh.rotation.y = r() * 6;
        const wood = new THREE.MeshLambertMaterial({ color: 0x8a5a28 }), gold = new THREE.MeshLambertMaterial({ color: 0xe0b040, emissive: 0x805010 });
        part(mesh, Box(1.2, 0.7, 0.8), wood, 0, 0.35, 0);
        const lid = new THREE.Group(); lid.position.set(0, 0.7, -0.4); mesh.add(lid);
        part(lid, Box(1.24, 0.3, 0.84), wood, 0, 0.15, 0.4); part(lid, Box(0.16, 0.34, 0.88), gold, 0, 0.15, 0.4); part(mesh, Box(0.2, 0.2, 0.08), gold, 0, 0.55, 0.42);
        this.group.add(mesh);
        this.chests.push({ id: `chest_${id}_${made}`, pos: mesh.position, mesh, lid });
        made++;
      }
    }
    // sunken treasure around the drowned forum
    const forum = poi("ruin_tidemark");
    [[9, 6], [-11, -8]].forEach(([dx, dz], i) => {
      const mesh = new THREE.Group(); mesh.position.set(forum.x + dx, height(forum.x + dx, forum.z + dz), forum.z + dz);
      part(mesh, Box(1.2, 0.7, 0.8), new THREE.MeshLambertMaterial({ color: 0x5a6a48 }), 0, 0.35, 0);
      const lid = new THREE.Group(); lid.position.set(0, 0.7, -0.4); mesh.add(lid);
      part(lid, Box(1.24, 0.3, 0.84), new THREE.MeshLambertMaterial({ color: 0xe0b040, emissive: 0x806010 }), 0, 0.15, 0.4);
      this.group.add(mesh);
      this.chests.push({ id: `chest_tidemark_sunk${i}`, pos: mesh.position, mesh, lid });
    });
    // footprints that lead hunters to legendary beasts and boss arenas
    const prints: [THREE.BufferGeometry, number, number, number, number, number, number, number][] = [];
    const trail = (fx: number, fz: number, tx: number, tz: number, color: number, size: number) => {
      const len = Math.hypot(tx - fx, tz - fz), yaw = Math.atan2(tx - fx, tz - fz);
      for (let s = 0; s < len; s += 3.2) {
        const side = Math.round(s / 3.2) % 2 ? 0.7 : -0.7;
        const x = fx + ((tx - fx) * s) / len + Math.cos(yaw) * side, z = fz + ((tz - fz) * s) / len - Math.sin(yaw) * side;
        const h = height(x, z);
        if (h > 0.2 && !(inCelestial(x, z) && h < 45)) prints.push([Cyl(size, size, 0.08, 7), color, x, h + 0.1, z, 0, yaw, 0]);
      }
    };
    for (const [, s] of Object.entries(LEGENDARY_SPOTS)) trail(s.x - 55, s.z + 40, s.x, s.z, 0xffd860, 0.42);
    for (const p of POIS.filter((p) => p.type === "boss" && p.region !== "celestial")) trail(p.x + 20, p.z + 75, p.x + 4, p.z + 34, 0x2a1c18, 0.8);
    const pm = new THREE.Mesh(compose(prints), new THREE.MeshBasicMaterial({ vertexColors: true }));
    this.group.add(pm);
  }

  setVisible(v: boolean) { this.group.visible = v; }

  /* ── Elemental temple puzzles ── */
  elementAt(p: THREE.Vector3, r: number, el: DamageType) {
    for (const t of this.temples) {
      if (this.g.char.temples.includes(t.poi.id) || Math.hypot(p.x - t.poi.x, p.z - t.poi.z) > 18) continue;
      for (let i = 0; i < t.braziers.length; i++) {
        const b = t.braziers[i];
        if (b.lit > 0 || Math.hypot(p.x - b.pos.x, p.z - b.pos.z) > r + 0.8) continue;
        if (el !== t.el) continue;
        if (t.sequence) {
          if (t.sequence[t.next] !== i) { t.braziers.forEach((x) => (x.lit = 0)); t.next = 0; t.showT = 0.01; toast("The order was wrong. Watch the pulse again.", "#ff9090"); audio.sfx("error"); return; }
          t.next++; b.lit = 999;
        } else b.lit = 16;
        audio.element(el); this.g.fx.burst(b.mesh.position, ELEMENT_INFO[el].color, 30, 6);
        if (t.braziers.every((x) => x.lit > 0)) this.solve(t);
      }
    }
  }
  private solve(t: Temple) {
    const g = this.g, c = g.char;
    c.temples.push(t.poi.id);
    c.skillPts += 2; addItem(c, "mythril", 2); c.gold += 300;
    g.grantXp(400 + REGIONS[t.poi.region].level * 60);
    const unlocked = FUSIONS.filter((f) => f.source === t.poi.id);
    for (const f of unlocked) c.recipes.push(f.id);
    banner("Temple restored", `${t.poi.name} — +2 SP, 2 Mythril${unlocked.map((f) => ` · Fusion discovered: ${ABILITIES[f.id].name}`).join("")}`);
    audio.sfx("level");
    g.fx.flashSphere(new THREE.Vector3(t.poi.x, height(t.poi.x, t.poi.z) + 3, t.poi.z), 10, ELEMENT_INFO[t.el].color, 1);
    g.quests.event("temple", t.poi.id);
    g.autosave();
  }

  /** Projectiles strike braziers directly, so spells can be aimed at them. */
  brazierHit(p: THREE.Vector3, el: DamageType) {
    for (const t of this.temples) {
      if (t.el !== el || this.g.char.temples.includes(t.poi.id)) continue;
      for (const b of t.braziers) if (b.lit <= 0 && Math.hypot(p.x - b.pos.x, p.z - b.pos.z) < 1.3 && Math.abs(p.y - b.pos.y - 1.5) < 2.2) { this.elementAt(b.pos, 0.5, el); return true; }
    }
    return false;
  }

  /** Soft aim: an unlit brazier in front of the caster. */
  brazierAim(p: THREE.Vector3, yaw: number) {
    for (const t of this.temples) {
      if (this.g.char.temples.includes(t.poi.id)) continue;
      for (const b of t.braziers) {
        const dx = b.pos.x - p.x, dz = b.pos.z - p.z, d = Math.hypot(dx, dz);
        if (b.lit <= 0 && d < 16 && d > 0.5 && Math.cos(Math.atan2(dx, dz) - yaw) > 0.95) return b.pos;
      }
    }
    return null;
  }

  /* ── Population ── */
  populate(initial = false) {
    const g = this.g, p = g.player.pos;
    if (p.x > 2000) return;
    const near = g.actors.filter((a) => a.alive && !a.boss && a.pos.distanceTo(p) < 100).length;
    const night = g.char.time < 0.22 || g.char.time > 0.8;
    const target = (night ? 18 : 15);
    let need = target - near, tries = 0;
    while (need > 0 && tries++ < (initial ? 60 : 4)) {
      const a = Math.random() * 6.28, d = initial ? 28 + Math.random() * 60 : 55 + Math.random() * 35;
      const x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d;
      const region = regionAt(x, z), R = REGIONS[region];
      const h = height(x, z);
      if (POIS.some((q) => (q.type === "village" && Math.hypot(q.x - x, q.z - z) < 55) || (q.type === "boss" && Math.hypot(q.x - x, q.z - z) < 45))) continue;
      let pool = R.creatures.filter((id) => (night || !CREATURES[id].night) && (CREATURES[id].aquatic ? h < -1.5 : h > 0.6));
      if (night && region !== "abyss" && Math.random() < 0.15) pool = ["phantom"].filter(() => h > 0.6 && region !== "celestial");
      if (region === "celestial" && h < 45) continue;
      if (!pool.length) continue;
      let id = pool[Math.floor(Math.random() * pool.length)];
      if (CREATURES[id].elite && (Math.random() < 0.6 || g.actors.some((x) => x.alive && x.def.id === id))) continue;
      // gentle onboarding: only soft wildlife near the first village
      if (Math.hypot(x, z) < 110 && CREATURES[id].temper !== "passive" && id !== "wolf") id = "deer";
      const n = CREATURES[id].temper === "pack" ? 3 : CREATURES[id].temper === "passive" ? 2 : 1;
      for (let i = 0; i < n && need > 0; i++, need--) {
        const sx = x + (Math.random() - 0.5) * 6, sz = z + (Math.random() - 0.5) * 6;
        g.spawn(id, new THREE.Vector3(sx, Math.max(height(sx, sz), CREATURES[id].aquatic ? -0.6 : 0), sz));
      }
    }
    // despawn the far-away
    for (let i = g.actors.length - 1; i >= 0; i--) {
      const a = g.actors[i];
      if (a.alive && !a.boss && a.pos.distanceTo(p) > 140) { a.dispose(); g.actors.splice(i, 1); }
    }
  }

  private checkBosses() {
    const g = this.g, p = g.player.pos;
    for (const b of POIS.filter((q) => q.type === "boss")) {
      const d = Math.hypot(p.x - b.x, p.z - b.z), id = b.data!;
      const existing = g.actors.find((a) => a.boss && a.def.id === id && a.alive) as Boss | undefined;
      if (existing) { if (d > 80) { existing.dispose(); g.actors.splice(g.actors.indexOf(existing), 1); g.boss = null; toast(`${existing.name} returns to slumber.`); } continue; }
      if (d < 26 && !g.boss && !g.char.bosses[id] && (this.bossCd[id] || 0) <= g.time) {
        if (id === "eclipse" && !["elderwood", "leviathan", "inferno", "executioner", "seraph", "glacial"].every((k) => g.char.bosses[k])) {
          this.bossCd[id] = g.time + 12; toast("The Eighth Door is sealed. Six regional guardians still hold their seals.", "#ff80b0"); continue;
        }
        g.startBoss(id, new THREE.Vector3(b.x, height(b.x, b.z - 8), b.z - 8));
      }
    }
    for (const [id, s] of Object.entries(LEGENDARY_SPOTS)) {
      const d = Math.hypot(p.x - s.x, p.z - s.z);
      if (d < 75 && (this.legendCd[id] || 0) <= g.time && !g.actors.some((a) => a.def.id === id)) {
        this.legendCd[id] = g.time + 600;
        const c = g.spawn(id, new THREE.Vector3(s.x, Math.max(0, height(s.x, s.z)), s.z));
        toast(`A legendary presence stirs: ${c.name}`, "#ffb43a"); audio.sfx("roar");
      }
    }
  }

  private worldEvent() {
    const g = this.g, p = g.player.pos;
    const region = regionAt(p.x, p.z);
    for (let i = 0; i < 20; i++) {
      const a = Math.random() * 6.28, x = p.x + Math.cos(a) * 60, z = p.z + Math.sin(a) * 60;
      if (height(x, z) < 1 || (region === "celestial" && height(x, z) < 45) || POIS.some((q) => q.type === "village" && Math.hypot(q.x - x, q.z - z) < 60)) continue;
      const pool: Record<RegionId, string> = { verdant: "blightwolf", tidemark: "raider", ashen: "firewolf", shadowfall: "assassin", celestial: "windspirit", frostveil: "frostwolf", abyss: "voidling" };
      const ids = [0, 1, 2, 3].map((k) => { const c = g.spawn(pool[region], new THREE.Vector3(x + k * 2 - 3, height(x, z), z + (k % 2) * 3), 1.15); c.corrupted = true; return c; });
      this.event = { x, z, ids };
      banner("World Event: Corruption Surge", `A rift has opened nearby in ${REGIONS[region].name}.`);
      audio.sfx("quest");
      return;
    }
  }
  eventMarker() { return this.event; }

  private openChest(ch: Chest) {
    const g = this.g, c = g.char;
    c.chests.push(ch.id);
    const region = REGION_IDS.find((r) => ch.id.includes(r))!;
    const tier = REGIONS[region].level;
    const gold = Math.round((40 + tier * 12) * (1 + Math.random()));
    c.gold += gold;
    const pool = tier < 12 ? ["potion", "ether", "iron", "charmluck", "oldcoin", "warden_gloves"] : tier < 28 ? ["grandpotion", "mythril", "oldcoin", "warden_armor", "warden_helmet", "bandblade", "goldidol"] : ["grandpotion", "mythril", "goldidol", "ancient_helmet", "ancient_boots", "charmvital"];
    const loot = pool[Math.floor(Math.random() * pool.length)];
    addItem(c, loot, 1);
    toast(`Treasure: ${ITEMS[loot].icon} ${ITEMS[loot].name} and ${gold} gold`, "#ffd86a");
    g.grantXp(40 + tier * 8);
    audio.sfx("pickup"); g.fx.burst(ch.pos.clone().setY(ch.pos.y + 1), 0xffd860, 30, 5);
  }

  private fishSpot() {
    const g = this.g, p = g.player.pos, f = g.player.forward();
    for (let d = 2; d < 7; d += 1) {
      const x = p.x + f.x * d, z = p.z + f.z * d, s = surface(x, z);
      if (s.water && s.y < -0.4) return new THREE.Vector3(x, 0, z);
    }
    return null;
  }

  private findInteraction(): Interaction | null {
    const g = this.g, p = g.player.pos, c = g.char;
    if (p.x > 2000 || g.player.mounted) return null;
    if (this.fishing) return { label: this.fishing.t > this.fishing.bite ? "REEL IN!" : "Waiting for a bite… (move to cancel)", run: () => this.reel() };
    for (const n of this.npcs) if (n.pos.distanceTo(p) < 3.2) return { label: `Talk to ${n.npc.name}`, run: () => { n.model.group.rotation.y = Math.atan2(p.x - n.pos.x, p.z - n.pos.z); g.quests.talk(n.npc); } };
    for (const ch of this.chests) if (!c.chests.includes(ch.id) && Math.hypot(ch.pos.x - p.x, ch.pos.z - p.z) < 2.6 && (ch.pos.y > -2 || g.player.diving)) return { label: "Open treasure chest", run: () => this.openChest(ch) };
    for (const v of POIS) if (v.type === "village" && Math.hypot(p.x - (v.x - 7), p.z - (v.z + 11)) < 3) return { label: "Read the quest board", run: () => g.quests.board(v.id) };
    for (const q of POIS) {
      const d = Math.hypot(p.x - q.x, p.z - q.z);
      if (d > 7) continue;
      if (q.type === "seal") return { label: `Examine the ${q.name}`, run: () => this.useSeal(q) };
      if (q.type === "dungeon") return { label: `Enter ${q.name} (dungeon)`, run: () => say(q.name, "Dungeon", "Traps, puzzles, elites and a guardian's echo wait below. Enter?", [{ label: "Descend", action: () => { closeDialog(); g.modes.start("dungeon", q.region); } }, { label: "Not yet", action: closeDialog }]) };
      if (q.type === "temple") {
        const t = this.temples.find((x) => x.poi.id === q.id)!;
        return { label: `Read the inscription — ${q.name}`, run: () => { t.showT = 0.01; say(q.name, ELEMENT_INFO[t.el].name + " temple", c.temples.includes(q.id) ? "The temple is restored." : TEMPLE_REWARD_HINT[t.el] + (Object.keys(c.skills).some((k) => ABILITIES[k].elements.includes(t.el)) ? "" : `\n\nYou have not yet learned ${ELEMENT_INFO[t.el].name} magic.`), [{ label: "Understood", action: closeDialog }]); } };
      }
      if (q.id === "relicshrine") return { label: "Touch the ancient relic", run: () => this.relic() };
      if (q.type === "landmark" || q.type === "wreck" || q.type === "forge") return {
        label: q.data === "underwater" && !g.player.diving ? `Dive (hold C) to reach the ${q.name}` : `Investigate: ${q.name}`, run: () => {
          if (q.data === "underwater" && !g.player.diving) return;
          g.quests.event("use", q.id);
          if (q.id === "wreck1" && !countItem(c, "logbook")) { addItem(c, "logbook"); toast("Recovered: Drowned Logbook"); }
          g.quests.lore("lore_" + q.region);
        },
      };
      if (q.type === "secret") {
        if (q.data === "sealkeeper") return { label: "Approach the Sealwright's Sanctum", run: () => { if (c.temples.length < 4) { toast("The sanctum stays shut. Restore at least 4 temples.", "#b0d0ff"); return; } if (!g.boss) g.startBoss("sealkeeper", new THREE.Vector3(q.x, height(q.x, q.z + 8), q.z + 8)); } };
        const tag = "sec:" + q.id;
        if (!c.chests.includes(tag)) return {
          label: `Search: ${q.name}`, run: () => {
            c.chests.push(tag);
            g.quests.event("reach", q.id);
            if (q.data?.startsWith("lore")) { g.quests.lore(q.data); if (q.data === "lore_sand") c.recipes.push("sandstorm"); if (q.data === "lore_twilight") c.recipes.push("twilight"); addItem(c, "mythril", 1); }
            else { addItem(c, "mythril", 3); addItem(c, "oldcoin", 3); toast("Secret hoard: 3× Mythril, 3× Seal-era Coin", "#ffd86a"); }
            g.grantXp(300);
          },
        };
      }
      if (q.type === "boss" && c.bosses[q.data!] && !g.boss && d < 6) return { label: `Challenge ${BOSSES[q.data!].name} again`, run: () => g.startBoss(q.data!, new THREE.Vector3(q.x, height(q.x, q.z - 14), q.z - 14)) };
    }
    for (const pr of g.world.props) if (pr.alive && !["rock", "bush", "crate", "corrupt"].includes(pr.kind) && Math.hypot(pr.x - p.x, pr.z - p.z) < 2.4) {
      const mining = ["iron", "emberstone", "frostcrystal", "voidessence", "skyshard", "mythril"].includes(pr.kind);
      return { label: `${mining ? "Mine" : "Gather"} ${ITEMS[pr.kind].name}`, run: () => this.gather(pr, mining) };
    }
    if (!g.player.swimming && this.fishSpot()) return { label: "Cast a fishing line", run: () => this.cast() };
    return null;
  }

  private gather(pr: Prop, mining: boolean) {
    const g = this.g, c = g.char;
    const bonus = pr.kind === "moonbloom" && (c.time > 0.8 || c.time < 0.22 || g.world.weather === "rain") ? 2 : 1;
    const n = (pr.kind === "mythril" ? 1 : 1 + Math.floor(Math.random() * 2) + (Math.random() < c.attrs.luck * 0.01 ? 1 : 0)) * bonus;
    addItem(c, pr.kind, n);
    g.world.removeProp(pr);
    toast(`+${n} ${ITEMS[pr.kind].icon} ${ITEMS[pr.kind].name}`);
    audio.sfx(mining ? "block" : "pickup");
    g.fx.burst(new THREE.Vector3(pr.x, pr.y + 0.6, pr.z), mining ? 0xc0c0c0 : 0x80ff80, 14, 4);
    g.grantXp(4, true);
    g.quests.event("collect", pr.kind, n);
  }
  private cast() {
    const pos = this.fishSpot(); if (!pos) return;
    const bob = new THREE.Mesh(Ico(0.18), new THREE.MeshBasicMaterial({ color: 0xff4040 }));
    bob.position.copy(pos); this.g.scene.add(bob);
    this.fishing = { t: 0, bite: 2 + Math.random() * 4, pos: this.g.player.pos.clone(), bob };
    audio.sfx("splash");
  }
  private stopFishing() { if (this.fishing) { this.g.scene.remove(this.fishing.bob); this.fishing = null; } }
  private reel() {
    const f = this.fishing!; const g = this.g, c = g.char;
    if (f.t > f.bite && f.t < f.bite + 1.2) {
      const rare = Math.random() < 0.12 + c.attrs.luck * 0.004 + (g.world.weather === "rain" || g.world.weather === "storm" ? 0.15 : 0);
      const id = rare ? "rarefish" : Math.random() < 0.08 ? "pearl" : "fish";
      addItem(c, id, 1); toast(`You caught: ${ITEMS[id].icon} ${ITEMS[id].name}!`, rare ? "#ffb43a" : "#bfe8ff"); audio.sfx("pickup"); g.quests.event("collect", id, 1); g.grantXp(10, true);
    } else toast("Nothing… the fish slipped away.");
    this.stopFishing();
  }

  private useSeal(q: Poi) {
    const g = this.g, c = g.char;
    const boss = POIS.find((p) => p.type === "boss" && p.region === q.region)!.data!;
    if (!c.bosses[boss]) { toast(`${BOSSES[boss].name} guards this seal.`, "#ff9090"); return; }
    if (q.id === "s_abyss") {
      if (c.ending) { toast("The last seal is quiet. Your choice has been made."); return; }
      g.quests.finalChoice(); return;
    }
    g.quests.event("use", q.id);
    say(q.name, "Seal examined", "The seal flares at your touch. Memories of those who forged it pour into you — and its light steadies.", [{ label: "Continue", action: closeDialog }]);
    if (!c.flags.includes("seal_" + q.id)) { c.flags.push("seal_" + q.id); c.skillPts += 1; toast("+1 Skill Point", "#c0a0ff"); }
  }

  private relic() {
    const g = this.g, c = g.char;
    const has = Object.keys(c.skills).length > 0;
    if (has) { g.quests.event("use", "relicshrine"); toast("The relic hums in recognition."); return; }
    say("The Relic of Eight", "Choose your first attunement", "Eight voices answer your touch. One speaks louder — which do you heed? (The others can be learned later with skill points.)",
      (Object.keys(ELEMENT_INFO) as Element[]).map((el) => ({
        label: `${ELEMENT_INFO[el].icon} ${ELEMENT_INFO[el].name} — ${ELEMENT_INFO[el].identity}`,
        action: () => { closeDialog(); g.attune(el); g.quests.event("use", "relicshrine"); },
      })));
  }

  update(dt: number) {
    const g = this.g, p = g.player.pos, c = g.char;
    for (const n of this.npcs) {
      const d = n.pos.distanceTo(p);
      n.model.group.visible = d < 90;
      if (d < 40) n.model.animate({ t: g.time + n.npc.dx, move: 0, action: "idle", k: 0 }, dt);
      const quest = Object.keys(c.quests.active).some((id) => { const s = g.quests.step(id); return s?.type === "talk" && s.target === n.npc.id; }) || (n.npc.quest || []).some((q) => !c.quests.active[q] && !c.quests.done.includes(q));
      n.mark.visible = quest; n.mark.rotation.y += dt * 3;
    }
    if (p.x > 2000) { this.interaction = null; return; }
    for (const t of this.temples) {
      const near = Math.hypot(p.x - t.poi.x, p.z - t.poi.z) < 40;
      if (!near) continue;
      const solved = c.temples.includes(t.poi.id);
      if (t.showT > 0) t.showT += dt;
      if (t.sequence && !solved && Math.hypot(p.x - t.poi.x, p.z - t.poi.z) < 13 && t.showT === 0) t.showT = 0.01;
      const shown = t.sequence && t.showT > 0 ? t.sequence[Math.floor(t.showT / 0.7)] : undefined;
      if (t.showT > 4.5) t.showT = Math.hypot(p.x - t.poi.x, p.z - t.poi.z) < 13 && t.next === 0 ? 0.01 : -1;
      if (t.showT < 0 && Math.hypot(p.x - t.poi.x, p.z - t.poi.z) > 16) t.showT = 0;
      t.braziers.forEach((b, i) => {
        if (b.lit > 0 && !solved) b.lit -= dt;
        const on = solved || b.lit > 0;
        (b.mesh.material as THREE.MeshBasicMaterial).color.setHex(on ? ELEMENT_INFO[t.el].color : shown === i ? 0xffffff : 0x303038);
        b.mesh.scale.setScalar(shown === i ? 1.5 : 1); b.mesh.rotation.y += dt * (on ? 3 : 0.3);
        if (on && Math.random() < dt * 8) g.fx.field(b.mesh.position, 0.3, ELEMENT_INFO[t.el].color, 1, 1.5);
      });
    }
    for (const ch of this.chests) {
      const open = c.chests.includes(ch.id);
      ch.lid.rotation.x += ((open ? -1.9 : 0) - ch.lid.rotation.x) * Math.min(1, dt * 6);
      ch.mesh.visible = ch.pos.distanceTo(p) < 120;
      if (!open && ch.pos.distanceTo(p) < 30 && Math.random() < dt * 2) g.fx.field(ch.pos, 0.6, 0xffe080, 1, 1, 0.8, 0.2);
    }
    // discovery
    for (const q of POIS) if (!c.discovered.includes(q.id) && Math.hypot(p.x - q.x, p.z - q.z) < (q.type === "village" || q.type === "boss" ? 45 : 22)) {
      c.discovered.push(q.id); banner(q.name, q.type === "boss" ? "Boss territory discovered" : "Location discovered"); g.grantXp(40 + REGIONS[q.region].level * 6, true); audio.sfx("quest");
      if (q.type === "village") { c.checkpoint = { x: q.x, z: q.z + 6, name: q.name }; g.autosave(); }
    }
    for (const q of POIS) if ((q.type === "landmark" || q.type === "secret") && (q.data !== "underwater" || g.player.diving) && Math.hypot(p.x - q.x, p.z - q.z) < 12) g.quests.event("reach", q.id);

    this.spawnT -= dt;
    if (this.spawnT <= 0) { this.spawnT = 1.5; if (!g.boss) this.populate(); this.checkBosses(); }
    this.eventT -= dt;
    if (this.eventT <= 0) { this.eventT = 240; if (!this.event && !g.boss && Math.hypot(p.x, p.z) > 130) this.worldEvent(); }
    if (this.event) {
      if (this.event.ids.every((a) => !a.alive)) { this.event = null; c.gold += 200; addItem(c, "voidessence", 2); g.grantXp(250 + c.level * 30); banner("Rift sealed", "+200 gold, 2× Void Essence"); audio.sfx("quest"); }
      else { const e = this.event; if (Math.hypot(p.x - e.x, p.z - e.z) > 180) this.event = null; else g.fx.field(new THREE.Vector3(e.x, height(e.x, e.z), e.z), 2, 0x9030d0, 3, 6, 1.2, 0.5); }
    }
    if (this.fishing) {
      const f = this.fishing; f.t += dt;
      f.bob.position.y = Math.sin(g.time * 3) * 0.05 + (f.t > f.bite ? -0.15 + Math.sin(g.time * 30) * 0.12 : 0);
      if (f.t > f.bite && f.t - dt <= f.bite) { audio.sfx("splash"); g.fx.burst(f.bob.position, 0xd0f0ff, 16, 4); g.fx.number(f.bob.position.clone().setY(1.5), "!", "#ffe040", true); }
      if (p.distanceTo(f.pos) > 0.8 || f.t > f.bite + 1.3) { if (f.t > f.bite) toast("The fish got away."); this.stopFishing(); }
    }
    this.interaction = this.findInteraction();
  }
  reset() { this.event = null; this.stopFishing(); this.bossCd = {}; this.legendCd = {}; }
  dispose() { this.stopFishing(); this.npcs.forEach((n) => n.model.dispose()); this.g.scene.remove(this.group); }
  cooldownBoss(id: string) { this.bossCd[id] = this.g.time + 45; }
}
