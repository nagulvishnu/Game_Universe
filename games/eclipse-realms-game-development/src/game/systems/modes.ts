import * as THREE from 'three';
import type { Engine } from '../engine';
import { BOSSES, STORY_BOSSES } from '../data/bosses';
import { REGION_SPAWNS, CREATURES } from '../data/creatures';
import { REGIONS, TOWNS, HUNT_TRAILS } from '../data/world';
import type { RegionId } from '../types';
import { Actor } from '../entities/actor';
import { Boss } from '../entities/boss';
import { Geo, toonMat, sharedGlow } from '../models/toon';
import { grant, addItem } from './progression';
import { loadRecords, storeRecords } from '../core/save';
import { ARENA_ORIGIN, terrainHeight, liquidAt, cellRegion } from '../world/terrain';

export interface ModeOptions { region?: RegionId; trial?: string; hunt?: string }
export interface Mode {
  update(dt: number): void;
  hud(): { title: string; lines: string[] };
  marker?(): { x: number; z: number } | null;
  onKill?(a: Actor): void;
  onParry?(): void;
  onPerfect?(): void;
}

const AX = ARENA_ORIGIN + 500;
const fmt = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
const alive = (g: Engine) => g.actors.filter((a) => a.alive && !(a instanceof Dummy)).length;

/** Banks rewards from repeatable modes into the story save when one exists. */
function reward(g: Engine, items: [string, number][]) {
  const lines: string[] = [];
  const bank = g.bank;
  if (bank) {
    items.forEach(([i, n]) => lines.push(grant(bank, i, n)));
    g.saveBank();
    lines.push('Banked into your story save.');
  } else lines.push('Start a story save to keep rewards from modes.');
  return lines;
}

/** Stationary training target. */
export class Dummy extends Actor {
  total = 0;
  constructor(x: number, z: number) {
    const mat = toonMat();
    const root = new THREE.Group();
    root.add(new Geo().cyl(0x6b4a30, 0.12, 0.2, 1.2, { p: [0, 0.6, 0] }).cyl(0xd8b878, 0.45, 0.4, 1.1, { p: [0, 1.6, 0] }).ball(0xd8b878, 0.33, { p: [0, 2.4, 0] }).torus(0xc0392b, 0.28, 0.04, { p: [0, 1.6, 0.42] }).mesh(mat));
    super({ root, mat, animate() {} });
    this.pos.set(x, 0, z);
    this.hp = this.maxHp = 1e9;
    this.poiseMax = 200;
    this.radius = 0.6;
    this.height = 2.6;
    this.name = 'Training Dummy';
  }
  update(g: import('../entities/actor').Host, dt: number) {
    this.tickStatus(g, dt);
    this.total += 1e9 - this.hp;
    this.hp = 1e9;
    this.sync(g.time, dt);
  }
}

function bossRush(g: Engine): Mode {
  let index = 0, wait = 3, time = 0, boss: Boss | null = null;
  g.enterArena(0x3a2a4a, 0xff6a3a, 28);
  return {
    update(dt) {
      time += dt;
      if (!boss) {
        wait -= dt;
        if (wait <= 0) {
          const id = STORY_BOSSES[index];
          boss = g.spawnBoss(id, AX, -10, 0.42 + index * 0.05);
          boss.atk *= Math.min(1, 0.55 + index * 0.08);
          boss.begin(g);
        }
      } else if (!boss.alive) {
        index++;
        boss = null;
        wait = 5;
        const rec = loadRecords();
        rec.bossRush = Math.max(rec.bossRush, index);
        storeRecords(rec);
        if (index >= STORY_BOSSES.length) g.finishMode(true, 'Boss Rush Conquered', [`All seven sovereigns in ${fmt(time)}`, ...reward(g, [['gold', 2000], ['starmetal', 5], ['gear_legendary', 1]])]);
        else {
          g.player.hp = Math.min(g.player.stats.maxHp, g.player.hp + g.player.stats.maxHp * 0.6);
          g.player.mana = g.player.stats.maxMana;
          addItem(g.profile, 'potion', 1);
          g.message('Catch your breath. The next challenger approaches.');
        }
      }
    },
    hud: () => ({ title: 'Boss Rush', lines: [`Boss ${Math.min(index + 1, 7)} / 7`, `Time ${fmt(time)}`, boss ? boss.name : `Next in ${Math.max(0, wait).toFixed(0)}s`] }),
  };
}

function survival(g: Engine): Mode {
  let wave = 0, wait = 3, score = 0;
  const order: RegionId[] = ['verdant', 'tidemark', 'ashen', 'shadow', 'celestial', 'frost', 'abyss'];
  g.enterArena(0x2f3f35, 0x7cff8a, 28);
  return {
    update(dt) {
      if (alive(g) > 0) return;
      if (wait <= 0) {
        if (wave > 0) {
          g.player.hp = Math.min(g.player.stats.maxHp, g.player.hp + g.player.stats.maxHp * 0.2);
          if (wave % 3 === 0) addItem(g.profile, 'potion', 1);
        }
        wait = 3;
        return;
      }
      wait -= dt;
      if (wait > 0) return;
      wave++;
      const rec = loadRecords();
      rec.survival = Math.max(rec.survival, wave - 1);
      storeRecords(rec);
      g.banner(`Wave ${wave}`, wave % 5 === 0 ? 'A champion approaches' : 'Hold your ground');
      const region = order[Math.min(6, Math.floor((wave - 1) / 2))];
      const pool = REGION_SPAWNS[region].filter((id) => CREATURES[id].temper !== 'passive' && CREATURES[id].body !== 'fish' && (wave > 3 || CREATURES[id].temper !== 'elite') && CREATURES[id].hp < 600);
      if (wave % 5 === 0) g.spawnBoss(['moonhorn', 'colossus', 'behemoth', 'roc', 'wyrm'][(wave / 5 - 1) % 5], AX, -14, 0.25 + wave * 0.02).begin(g);
      const n = wave % 5 === 0 ? 2 : Math.min(10, 2 + wave);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        g.spawnCreature(pool[i % pool.length], AX + Math.cos(a) * 19, Math.sin(a) * 19, { aggro: true, level: 4 + wave });
      }
    },
    onKill(a) { score += Math.round(a.maxHp / 2); },
    hud: () => ({ title: 'Survival Arena', lines: [`Wave ${Math.max(1, wave)}`, `Enemies ${alive(g)}`, `Score ${score}`, `Best wave ${loadRecords().survival}`] }),
  };
}

export const TRIALS: Record<string, { name: string; desc: string; goal: string }> = {
  dodge: { name: 'Perfect Dodge', desc: 'Dodge strikes at the last instant.', goal: '6 perfect dodges in 60s' },
  parry: { name: 'Parry Mastery', desc: 'Press V just before a blow lands.', goal: '5 parries in 60s' },
  damage: { name: 'Damage Challenge', desc: 'Unload everything on a dummy.', goal: '4,000 damage in 30s' },
  time: { name: 'Time Attack', desc: 'Clear 15 foes as fast as possible.', goal: 'Finish within 150s' },
  mastery: { name: 'Weapon Mastery', desc: 'Build an unbroken combo.', goal: '30-hit combo in 60s' },
};

function trials(g: Engine, id: string): Mode {
  const t = TRIALS[id];
  let time = 0, count = 0, strike = 2, spawned = 0, countdown = 2.5;
  let dummy: Dummy | null = null;
  g.enterArena(0x32384f, 0x66d8ff, 22);
  if (id === 'damage' || id === 'mastery') { dummy = new Dummy(AX, -6); g.addActor(dummy); }
  const finish = (win: boolean, score: number, line: string) => {
    const rec = loadRecords();
    const prev = rec.trials[id];
    if (win && (prev === undefined || (id === 'time' ? score < prev : score > prev))) rec.trials[id] = Math.round(score);
    storeRecords(rec);
    g.finishMode(win, win ? `${t.name} Complete` : `${t.name} Failed`, [line, ...(win ? reward(g, [['gold', 150], ['starmetal', 1]]) : ['Goal: ' + t.goal])]);
  };
  const need = id === 'dodge' ? 6 : 5;
  g.banner(t.name, t.goal);
  return {
    update(dt) {
      if (countdown > 0) { countdown -= dt; return; }
      time += dt;
      if (id === 'dodge' || id === 'parry') {
        g.player.hp = g.player.stats.maxHp;
        g.player.stamina = g.player.stats.maxStamina;
        strike -= dt;
        if (strike <= 0) {
          strike = 1.6 + Math.random() * 1.2;
          const p = g.player.pos;
          const fx = p.x + Math.sin(g.player.yaw) * 3, fz = p.z + Math.cos(g.player.yaw) * 3;
          g.telegraph({ kind: 'circle', x: p.x, z: p.z, r: 2.6, dur: 0.95, onFire: (inside) => {
            const c = new THREE.Vector3(fx, 0, fz);
            g.vfx.pillar(new THREE.Vector3(p.x, 0, p.z), 0x66d8ff, 1.4, 7, 0.35);
            g.audio.play('slam', 0.6);
            if (inside) g.hurtPlayer(10, c);
          } });
        }
        if (count >= need) finish(true, 120 - time, `${count} in ${time.toFixed(1)}s`);
        else if (time > 60) finish(false, 0, `${count}/${need}`);
      } else if (id === 'damage') {
        if (time > 30) finish(dummy!.total >= 4000, dummy!.total, `${Math.round(dummy!.total)} damage dealt`);
      } else if (id === 'mastery') {
        if (g.player.combo >= 30) finish(true, g.player.comboBest, `${g.player.combo}-hit combo`);
        else if (time > 60) finish(false, 0, `Best combo ${g.player.comboBest}`);
      } else {
        g.player.stamina = g.player.stats.maxStamina;
        while (spawned < 15 && alive(g) < 4) {
          const a = Math.random() * 6.28;
          g.spawnCreature(['wolf', 'goblin', 'spider', 'drowned', 'ghoul'][spawned % 5], AX + Math.cos(a) * 16, Math.sin(a) * 16, { aggro: true, level: 8 });
          spawned++;
        }
        if (count >= 15) finish(time <= 150, time, `Cleared in ${time.toFixed(1)}s`);
        else if (time > 150) finish(false, 0, `${count}/15 defeated`);
      }
    },
    onKill() { if (id === 'time') count++; },
    onPerfect() { if (id === 'dodge') { count++; g.audio.play('pickup'); } },
    onParry() { if (id === 'parry') { count++; g.audio.play('pickup'); } },
    hud: () => ({
      title: `Trial · ${t.name}`,
      lines: countdown > 0 ? [`Ready... ${Math.ceil(countdown)}`, t.desc] : [t.goal, `Time ${time.toFixed(1)}s`, id === 'damage' ? `Damage ${Math.round(dummy!.total)}` : id === 'mastery' ? `Combo ${g.player.combo} (best ${g.player.comboBest})` : `Progress ${count}/${id === 'time' ? 15 : need}`],
    }),
  };
}

function dungeon(g: Engine, region: RegionId): Mode {
  const R = REGIONS[region];
  const boss = Object.values(BOSSES).find((b) => b.region === region && !b.hidden)!;
  const pool = REGION_SPAWNS[region].filter((i) => CREATURES[i].temper === 'hostile' && CREATURES[i].body !== 'fish');
  const fighters = pool.length ? pool : ['drowned'];
  const elite = REGION_SPAWNS[region].find((i) => CREATURES[i].temper === 'elite') ?? fighters[0];
  const level = Math.max(3, boss.level - 3);
  const ROOM = 34;
  g.enterDungeon(R.rock, boss.accent, 5, ROOM);
  let room = 0, cleared = false, time = 0, runeNext = 0, trapT = 0, started = false;
  const zOf = (r: number) => -r * ROOM;
  const runes: THREE.Mesh[] = [];
  const names = ['Guard Hall', 'Trap Gallery', 'Rune Chamber', 'Champion\'s Court', 'Throne of ' + boss.name];
  // rune puzzle: touch them in the order shown by their pillar height (shortest first)
  const order = [2, 0, 1];
  const runeSpots = order.map((h, i) => ({ x: AX - 7 + i * 7, z: zOf(2) - 6, h }));
  for (const s of runeSpots) {
    const m = new Geo().cyl(0x77738a, 0.5, 0.65, 1 + s.h * 0.8, { p: [0, (1 + s.h * 0.8) / 2, 0] }, 6).mesh(toonMat());
    m.position.set(s.x, 0, s.z);
    const gem = new Geo().gem(0xffffff, 0.34).mesh(sharedGlow.clone(), false);
    (gem.material as THREE.MeshBasicMaterial).color.set(0x556080);
    gem.position.y = 1.6 + s.h * 0.8;
    m.add(gem);
    runes.push(gem);
    g.addProp(m);
  }
  const lit = new Set<number>();
  runeSpots.forEach((s, i) => g.addInteract({ x: s.x, z: s.z, label: 'Touch rune', fn: () => {
    if (room !== 2 || cleared) return;
    if (s.h === runeNext) {
      runeNext++;
      lit.add(i);
      (runes[i].material as THREE.MeshBasicMaterial).color.set(0x7ff6ff);
      g.audio.play('pickup');
      if (runeNext === 3) { cleared = true; g.message('The seal yields. The way opens.'); }
    } else {
      runeNext = 0;
      lit.clear();
      runes.forEach((r) => (r.material as THREE.MeshBasicMaterial).color.set(0x556080));
      g.message('The runes go dark. Begin with the humblest stone.');
      g.hurtPlayer(g.player.stats.maxHp * 0.08, g.player.pos, { unblockable: true });
    }
  } }));

  const spawn = (id: string, dx: number, dz: number, lv = level, rare = false) => g.spawnCreature(id, AX + dx, zOf(room) + dz, { aggro: true, level: lv, rare });
  const enter = () => {
    g.banner(names[room], `${R.name} · Room ${room + 1} of 5`);
    g.setRoom(room);
    if (room === 0) for (let i = 0; i < 5; i++) spawn(fighters[i % fighters.length], -10 + i * 5, -8);
    if (room === 1) for (let i = 0; i < 2; i++) spawn(fighters[i % fighters.length], -6 + i * 12, -11);
    if (room === 2) g.message('Touch the runes from the shortest pillar to the tallest.');
    if (room === 3) { spawn(elite, 0, -8, level + 2, true); spawn(fighters[0], -8, -6); spawn(fighters[0], 8, -6); }
    if (room === 4) { const b = g.spawnBoss(boss.id, AX, zOf(4) - 6, 0.55); b.atk *= 0.8; b.begin(g); }
  };

  return {
    update(dt) {
      time += dt;
      if (!started) { started = true; enter(); }
      if (room === 1) {
        trapT -= dt;
        if (trapT <= 0) {
          trapT = 2.2;
          const phase = Math.floor(time / 2.2) % 3;
          for (let i = 0; i < 4; i++) {
            const x = AX - 12 + ((i * 3 + phase) % 5) * 6, z = zOf(1) + 8 - i * 5.5;
            g.telegraph({ kind: 'circle', x, z, r: 2.6, dur: 1.2, onFire: (inside) => { g.vfx.pillar(new THREE.Vector3(x, 0, z), 0xff5533, 2, 4, 0.4); if (inside) g.hurtPlayer(g.player.stats.maxHp * 0.12, new THREE.Vector3(x, 0, z), { unblockable: true }); } });
          }
        }
      }
      if (!cleared && room !== 2 && alive(g) === 0) {
        cleared = true;
        if (room === 4) {
          const rec = loadRecords();
          const best = rec.dungeons[region];
          if (!best || time < best) rec.dungeons[region] = Math.round(time);
          storeRecords(rec);
          g.finishMode(true, 'Dungeon Cleared', [`${R.name} in ${fmt(time)}`, ...reward(g, [['gold', 300 + level * 20], ['corestone', 2], ['gear_epic', 1], [boss.materials[0][0], 2]])]);
        } else g.message('Room cleared. The gate opens — walk north.');
      }
      if (cleared && room < 4) {
        g.openGate(room);
        if (g.player.pos.z < zOf(room) - ROOM / 2 - 2) {
          room++;
          cleared = false;
          g.player.hp = Math.min(g.player.stats.maxHp, g.player.hp + g.player.stats.maxHp * 0.25);
          enter();
        }
      }
    },
    marker: () => (cleared && room < 4 ? { x: AX, z: zOf(room) - ROOM / 2 - 4 } : null),
    hud: () => ({ title: `Dungeon · ${R.name}`, lines: [names[room], room === 2 ? `Runes ${runeNext}/3` : `Enemies ${alive(g)}`, `Time ${fmt(time)}`] }),
  };
}

function hunt(g: Engine, id: string): Mode {
  const def = BOSSES[id];
  const trail = HUNT_TRAILS[id];
  let found = 0, boss: Boss | null = null, time = 0;
  const [sx, sz] = [trail[0].pos[0] + 6, trail[0].pos[1] + 8];
  if (def.nightOnly) g.profile.time = 22;
  g.warp(sx, sz);
  const prints = trail.map((c, i) => {
    const m = new Geo();
    for (let k = 0; k < 5; k++) m.add(new THREE.CircleGeometry(0.28, 8).rotateX(-Math.PI / 2), def.accent, { p: [(k % 2 ? 0.4 : -0.4), 0.12, k * 0.7 - 1.4], s: [0.8, 1, 1.3] });
    const mesh = m.mesh(sharedGlow, false);
    mesh.position.set(c.pos[0], g.ground(c.pos[0], c.pos[1], 60), c.pos[1]);
    mesh.visible = i === 0;
    g.addProp(mesh);
    g.addInteract({ x: c.pos[0], z: c.pos[1], label: 'Examine tracks', fn: () => {
      if (i !== found) return;
      found++;
      g.audio.play('pickup');
      g.message(c.clue);
      if (prints[found]) prints[found].visible = true;
      else g.message(`The trail ends at the lair. ${def.weakpoint}`);
    } });
    return mesh;
  });
  g.banner(def.name, 'Follow the tracks');
  return {
    update(dt) {
      time += dt;
      prints.forEach((p, i) => { if (i < 3) p.scale.setScalar(i === found ? 1 + Math.sin(g.time * 4) * 0.12 : 1); });
      if (found >= trail.length && !boss && Math.hypot(g.player.pos.x - def.arena[0], g.player.pos.z - def.arena[1]) < 70) {
        boss = g.spawnBoss(id, def.arena[0], def.arena[1], 1);
      }
      if (boss && !boss.alive) {
        const rec = loadRecords();
        if (!rec.hunts[id] || time < rec.hunts[id]) rec.hunts[id] = Math.round(time);
        storeRecords(rec);
        boss = null;
        const r = def.reward;
        g.finishMode(true, 'Legendary Hunt Complete', [`${def.name} felled in ${fmt(time)}`, `Materials: ${def.materials.map(([m, n]) => `${m} ×${n}`).join(', ')}`, ...reward(g, [...def.materials, ['gear_epic', 1], ['gold', 500]]), `Signature reward in Story: ${r.name}`]);
        found = -99;
      }
    },
    marker: () => (found < 0 ? null : found < trail.length ? { x: trail[found].pos[0], z: trail[found].pos[1] } : { x: def.arena[0], z: def.arena[1] }),
    hud: () => ({ title: `Hunt · ${def.name}`, lines: [`Clues ${Math.max(0, Math.min(found, 3))}/3`, `Weakness: ${def.weak}`, `Time ${fmt(time)}`] }),
  };
}

function expedition(g: Engine, region: RegionId): Mode {
  const R = REGIONS[region], town = TOWNS[region];
  g.profile.inv.potion = 3;
  g.profile.inv.elixir = 1;
  delete g.profile.inv.stew; delete g.profile.inv.feast; delete g.profile.inv.grill;
  g.warp(town.x, town.z + 18);
  const spot = (seed: number) => {
    for (let i = 0; i < 80; i++) {
      const a = seed + i * 0.47, r = 55 + ((i * 13) % 50);
      const x = town.x + Math.cos(a) * r, z = town.z + Math.sin(a) * r;
      if (region === 'celestial') break;
      const h = terrainHeight(x, z), liq = liquidAt(x, z);
      if (cellRegion(x, z) === region && (!liq || h > liq.level) && Math.abs(h - R.base) < 6) return { x, z };
    }
    const sky = [[222, -227], [390, -228], [382, -382], [220, -380]];
    const s = sky[Math.floor(seed / 1.4) % 4];
    return { x: s[0] + 6, z: s[1] + 4 };
  };
  const caches = [spot(0.3), spot(2.4), spot(4.5)];
  const exit = region === 'celestial' ? { x: 302, z: -327 } : spot(1.4);
  let got = 0, time = 8 * 60;
  const meshes = caches.map((c, i) => {
    const m = new Geo().box(0x8a5a2f, 1, 0.7, 0.8, { p: [0, 0.4, 0] }).box(0xd9a93f, 1.05, 0.1, 0.85, { p: [0, 0.65, 0] }).mesh(toonMat());
    m.add(new Geo().cyl(0xffd76a, 0.15, 0.15, 14, { p: [0, 7.5, 0] }, 6).mesh(sharedGlow, false));
    m.position.set(c.x, g.ground(c.x, c.z, 60), c.z);
    g.addProp(m);
    g.addInteract({ x: c.x, z: c.z, label: 'Recover supply cache', fn: () => {
      if (!meshes[i].visible) return;
      meshes[i].visible = false;
      got++;
      g.audio.play('pickup');
      addItem(g.profile, 'potion', 1);
      g.message(`Cache recovered (${got}/3). Something heard you.`);
      for (let k = 0; k < 2 + i; k++) {
        const pool = REGION_SPAWNS[region].filter((id) => CREATURES[id].temper === 'hostile' && CREATURES[id].body !== 'fish');
        g.spawnCreature(pool[k % Math.max(1, pool.length)] ?? 'wolf', c.x + Math.cos(k * 2) * 9, c.z + Math.sin(k * 2) * 9, { aggro: true, level: g.profile.level + 2 });
      }
      if (got === 3) { beacon.visible = true; g.banner('Extract!', 'Reach the green beacon'); }
    } });
    return m;
  });
  const beacon = new Geo().cyl(0x66ff9a, 0.7, 0.7, 40, { p: [0, 20, 0] }, 10).mesh(new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.55 }), false);
  beacon.position.set(exit.x, g.ground(exit.x, exit.z, 60), exit.z);
  beacon.visible = false;
  g.addProp(beacon);
  g.banner(`Expedition: ${R.name}`, 'Recover 3 caches, then extract');
  return {
    update(dt) {
      time -= dt;
      if (got === 3 && Math.hypot(g.player.pos.x - exit.x, g.player.pos.z - exit.z) < 4) {
        const rec = loadRecords();
        rec.expeditions++;
        storeRecords(rec);
        g.finishMode(true, 'Extraction Successful', [`${fmt(8 * 60 - time)} in the field`, ...reward(g, [['gold', 450], ['starmetal', 3], ['corestone', 1], ['gear_rare', 2]])]);
        got = -1;
      }
      if (time <= 0 && got >= 0) { got = -1; g.finishMode(false, 'Expedition Lost', ['You did not extract in time. All haul is forfeit.']); }
    },
    marker: () => (got === 3 ? exit : got < 0 ? null : caches[meshes.findIndex((m) => m.visible)]),
    hud: () => ({ title: `Expedition · ${R.name}`, lines: [`Caches ${Math.max(0, got)}/3`, `Time left ${fmt(Math.max(0, time))}`, `Potions ${g.profile.inv.potion ?? 0} (no resupply)`] }),
  };
}

export function createMode(g: Engine, id: string, o: ModeOptions): Mode | null {
  if (id === 'bossrush') return bossRush(g);
  if (id === 'survival') return survival(g);
  if (id === 'trials') return trials(g, o.trial ?? 'dodge');
  if (id === 'dungeon') return dungeon(g, o.region ?? 'verdant');
  if (id === 'hunts') return hunt(g, o.hunt ?? 'moonhorn');
  if (id === 'expedition') return expedition(g, o.region ?? 'verdant');
  return null;
}
