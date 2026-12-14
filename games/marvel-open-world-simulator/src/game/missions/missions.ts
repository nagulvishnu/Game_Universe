// Mission framework: story missions, hideouts, rescues, convoy interception, timed & destruction challenges, hero trials, bosses
import * as THREE from 'three';
import type { Engine } from '../core/engine';
import type { Enemy, EnemyType, DealDmg } from '../ai/enemies';
import type { Target, DealOpts } from '../core/combat';
import { roadCenter } from '../world/city';
import { UG, type DistrictId } from '../config';
import { useGame } from '../store';
import { HEROES, type HeroId } from '../heroData';
import type { SpawnPoint } from '../world/city';

const V = THREE.Vector3;
const roadPt = (gx: number, gz: number) => new V(roadCenter(gx), 0, roadCenter(gz));
const rnd = (a: number, b: number) => a + Math.random() * (b - a);

export interface Objective { text: string; done: boolean; progress: number; total: number }
export interface MarkerD { pos: THREE.Vector3; label: string; color: string }
export interface MissionDef {
  id: string; name: string; type: string; district: DistrictId; desc: string; hero?: HeroId; pos: THREE.Vector3; time?: number;
  reward: { xp: number; cash: number; sp?: number; item?: string }; requires?: number; setup: (m: ActiveMission, e: Engine) => void;
}
interface Interactable { pos: THREE.Vector3; radius: number; prompt: string; action: () => void; active: () => boolean }

class MTarget implements Target {
  alive = true; hp: number; maxHp: number; mesh: THREE.Group; vel = new V(); lastMsg = 0;
  constructor(public id: string, public kind: string, public pos: THREE.Vector3, public radius: number, hp: number, mesh: THREE.Group, public e: Engine, public onDie: (t: MTarget) => void, public only?: string, public update?: (t: MTarget, dt: number) => void) {
    this.hp = this.maxHp = hp; this.mesh = mesh; mesh.position.copy(pos); e.scene.add(mesh);
  }
  hit(dmg: number, o: DealOpts) {
    if (!this.alive) return;
    if (this.only && o.src !== this.only) { if (this.e.time - this.lastMsg > 1.5) { this.lastMsg = this.e.time; this.e.fx.text(this.pos, `USE ${HEROES[this.only as HeroId]?.name.toUpperCase() ?? this.only}!`, '#ffcc66'); } return; }
    this.hp -= dmg; this.e.fx.sparks(this.pos, 0xffcc66, 6, 8); this.e.fx.text(this.pos, String(Math.round(dmg)), '#fff');
    if (this.hp <= 0) { this.alive = false; this.e.fx.explosion(this.pos, this.kind === 'truck' || this.kind === 'generator' ? 6 : 2.5, 0xff9040); this.e.audio.play('explosion', this.pos, 0.9); this.e.scene.remove(this.mesh); this.onDie(this); }
  }
}

export class ActiveMission {
  objs: Objective[] = []; t = 0; timeLeft: number | null = null; done = false;
  targets: MTarget[] = []; objects: THREE.Object3D[] = []; inter: Interactable[] = []; enemies: Enemy[] = [];
  getMarkers: () => MarkerD[] = () => [];
  onKill?: (en: Enemy, o: DealDmg) => void; onDestroy?: (kind: string) => void; update?: (dt: number) => void;
  constructor(public def: MissionDef, public e: Engine) { if (def.time) this.timeLeft = def.time; }
  obj(text: string, total = 1) { this.objs.push({ text, done: false, progress: 0, total }); return this.objs.length - 1; }
  inc(i: number, n = 1) { const o = this.objs[i]; if (o.done) return; o.progress = Math.min(o.total, o.progress + n); if (o.progress >= o.total) { o.done = true; this.e.audio.play('pickup', null, 0.8); this.e.ui.toast(`Objective complete: ${o.text}`, '#7ee06a'); } }
  spawn(types: EnemyType[], c: THREE.Vector3, radius: number, o: { patrol?: boolean; aggro?: boolean; boss?: string; y?: number } = {}) {
    const out: Enemy[] = [];
    types.forEach((t, i) => {
      const a = (i / types.length) * 6.28 + Math.random(); const r = types.length > 1 ? radius * rnd(0.4, 1) : 0;
      const p = new V(c.x + Math.cos(a) * r, o.y ?? c.y, c.z + Math.sin(a) * r);
      let k = 0; while (this.e.city.inBox(p.x, p.y + 1, p.z) && k++ < 8) { p.x += 3; p.z += 2; }
      const en = this.e.enemies.spawn(t, p, { mission: this.def.id, patrol: o.patrol, aggro: o.aggro, boss: o.boss, floorY: p.y }); this.enemies.push(en); out.push(en);
    });
    return out;
  }
  target(t: MTarget) { this.targets.push(t); this.e.combat.targets.push(t); return t; }
  add(o: THREE.Object3D) { this.e.scene.add(o); this.objects.push(o); return o; }
  cleanup() {
    for (const t of this.targets) { if (t.alive) { t.alive = false; this.e.scene.remove(t.mesh); } }
    for (const o of this.objects) { this.e.scene.remove(o); o.traverse((x) => { const m = x as THREE.Mesh; m.geometry?.dispose?.(); }); }
    for (const en of this.enemies) { if (!en.dead && !en.boss) { /* leftovers become ambient */ en.mission = null; } }
    this.targets = []; this.objects = []; this.inter = [];
  }
}

function beaconMesh(color: number, ring = false): THREE.Group {
  const g = new THREE.Group();
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.2, 60, 14, 1, true), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
  beam.position.y = 30; if (!ring) g.add(beam);
  const r = new THREE.Mesh(new THREE.TorusGeometry(ring ? 6 : 2.4, ring ? 0.5 : 0.25, 8, 28), new THREE.MeshBasicMaterial({ color, fog: false })); g.add(r);
  if (!ring) r.rotation.x = Math.PI / 2;
  g.userData.ring = r; return g;
}
function droneMesh(color: number): THREE.Group {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(new THREE.SphereGeometry(0.7, 12, 10), new THREE.MeshToonMaterial({ color: 0x4a5568 })));
  g.add(new THREE.Mesh(new THREE.TorusGeometry(1.1, 0.08, 6, 20), new THREE.MeshBasicMaterial({ color })));
  const eye = new THREE.Mesh(new THREE.SphereGeometry(0.28, 8, 6), new THREE.MeshBasicMaterial({ color })); eye.position.z = 0.55; g.add(eye);
  return g;
}

export class MissionSystem {
  active: ActiveMission | null = null;
  defs: MissionDef[] = [];
  constructor(public e: Engine) { this.buildDefs(); }

  isCompleted(id: string) { return useGame.getState().completed.includes(id); }
  status(d: MissionDef): 'locked' | 'available' | 'completed' {
    if (this.isCompleted(d.id)) return 'completed';
    if (d.requires && useGame.getState().completed.filter((c) => c !== d.id).length < d.requires) return 'locked';
    return 'available';
  }
  allowSpawn(_sp: SpawnPoint) { return true; }
  bossReady(en: Enemy) { return !en.mission || (this.active?.def.id === en.mission); }
  markers(): MarkerD[] { return this.active ? this.active.getMarkers() : []; }
  interactables() { return this.active ? this.active.inter.filter((i) => i.active()) : []; }
  lines() { return this.active ? this.active.objs.map((o) => ({ text: o.total > 1 ? `${o.text} (${o.progress}/${o.total})` : o.text, done: o.done })) : []; }

  start(id: string) {
    const d = this.defs.find((x) => x.id === id); if (!d) return false;
    if (this.status(d) === 'locked') { this.e.ui.toast(`Complete ${d.requires} missions to unlock`, '#ff6b4a'); return false; }
    if (this.active) this.abort(true);
    if (d.hero && this.e.heroId !== d.hero) this.e.switchHero(d.hero, true);
    const m = new ActiveMission(d, this.e); this.active = m;
    d.setup(m, this.e);
    this.e.ui.showBanner(d.name.toUpperCase(), d.type, '#facc15'); this.e.audio.play('alert', null, 0.8);
    return true;
  }
  abort(silent = false) {
    if (!this.active) return;
    const m = this.active; this.active = null; m.cleanup();
    for (const en of this.e.enemies.list) if (en.mission === m.def.id && !en.dead) en.mission = null;
    if (!silent) this.e.ui.toast('Mission abandoned', '#aaa');
  }
  fail(reason: string) {
    if (!this.active) return; const n = this.active.def.name; this.abort(true);
    this.e.ui.showBanner('MISSION FAILED', `${n} — ${reason}`, '#ff4a4a'); this.e.audio.play('hurt', null, 1);
  }
  complete() {
    const m = this.active; if (!m) return; const d = m.def; this.active = null; m.cleanup();
    const g = useGame.getState(); const hid = this.e.heroId;
    const first = !g.completed.includes(d.id);
    const lv = g.addXp(hid, d.reward.xp * (first ? 1 : 0.4));
    for (const h of Object.keys(HEROES) as HeroId[]) if (h !== hid) g.addXp(h, Math.round(d.reward.xp * 0.3));
    g.addCash(d.reward.cash * (first ? 1 : 0.4));
    if (d.reward.sp && first) { const hs = { ...g.heroes[hid] }; hs.sp += d.reward.sp; useGame.setState({ heroes: { ...g.heroes, [hid]: hs } }); }
    g.completeMission(d.id); if (d.reward.item) g.addReward(d.reward.item);
    this.e.ui.showBanner('MISSION COMPLETE', `${d.name}  •  +${d.reward.xp} XP  •  +$${d.reward.cash}`, '#7ee06a'); this.e.audio.play('mission', null, 1);
    if (lv) { this.e.syncStats(hid); this.e.ui.toast(`${HEROES[hid].name} reached level ${useGame.getState().heroes[hid].level}!`, '#ffd23a'); }
    if (d.reward.item) this.e.ui.toast(`Reward unlocked: ${d.reward.item}`, '#c084fc');
    this.e.saveGame(0);
  }
  onKill(en: Enemy, o: DealDmg) { this.active?.onKill?.(en, o); }
  onDestroy(kind: string) { this.active?.onDestroy?.(kind); }

  update(dt: number) {
    const m = this.active; if (!m) return;
    m.t += dt; m.update?.(dt);
    if (m.timeLeft !== null) { m.timeLeft -= dt; if (m.timeLeft <= 0 && !m.objs.every((o) => o.done)) { this.fail('Time ran out'); return; } }
    if (m.objs.length && m.objs.every((o) => o.done)) this.complete();
  }

  // =================================================================== definitions
  private buildDefs() {
    const e = this.e;
    const kills = (m: ActiveMission, idx: number, filter?: (en: Enemy, o: DealDmg) => boolean) => { m.onKill = (en, o) => { if (en.mission === m.def.id && !en.boss && (!filter || filter(en, o))) m.inc(idx); }; };
    const wp = (m: ActiveMission, get: () => THREE.Vector3 | null, label: string, color = '#facc15') => { m.getMarkers = () => { const p = get(); return p ? [{ pos: p, label, color }] : []; }; };
    const bossMission = (id: string, name: string, bossId: string, pos: THREE.Vector3, desc: string, req: number, reward: MissionDef['reward'], guards: EnemyType[], y = 0): MissionDef => ({
      id, name, type: 'Boss Encounter', district: bossId === 'overlord' ? 'underground' : bossId === 'colossus' ? 'industrial' : bossId === 'kross' ? 'military' : bossId === 'voss' ? 'financial' : 'waterfront',
      desc, pos, requires: req, reward,
      setup: (m, eng) => {
        const bi = m.obj(`Defeat ${bossId === 'overlord' ? 'The Overlord' : bossId.toUpperCase()}`);
        const boss = m.spawn(['boss' as EnemyType], pos, 0, { boss: bossId, y })[0];
        if (guards.length) m.spawn(guards, pos, 14, { y, patrol: true });
        m.onKill = (en) => { if (en === boss) { m.inc(bi); eng.fx.hitStop(0.2); eng.cinematic(1.8, 0.2); eng.fx.flashScreen(0.8, '#ffffff'); for (let i = 0; i < 6; i++) setTimeout(() => { if (!eng.disposed) { eng.fx.explosion(en.pos.clone().add(new V(rnd(-4, 4), rnd(1, 8), rnd(-4, 4))), 6, 0xffa040); eng.audio.play('explosion', en.pos, 1); } }, i * 220); } };
        wp(m, () => (boss.dead ? null : boss.pos.clone()), boss.def.name, '#ff4a4a');
      },
    });
    const droneRing = (m: ActiveMission, center: THREE.Vector3, n: number, only: HeroId, radius: number, yMin: number, yMax: number, idx: number, color = 0xffa030) => {
      for (let i = 0; i < n; i++) {
        const a = (i / n) * 6.28; const p = new V(center.x + Math.cos(a) * radius * rnd(0.8, 1.2), rnd(yMin, yMax), center.z + Math.sin(a) * radius * rnd(0.8, 1.2));
        const base = p.clone(); const ph = Math.random() * 6;
        m.target(new MTarget(`dr${i}`, 'drone', p, 1.4, 40, droneMesh(color), e, () => m.inc(idx), only, (t, dt) => { t.pos.y = base.y + Math.sin(e.time * 2 + ph) * 0.8; t.pos.x = base.x + Math.cos(e.time * 0.6 + ph) * 3; t.mesh.position.copy(t.pos); t.mesh.rotation.y += dt * 2; }));
      }
    };
    const D: MissionDef[] = [
      { id: 'm1', name: 'First Response', type: 'Gang Hideout Clearing', district: 'residential', desc: 'A street gang has taken over a block in the Residential District. Clear them out.', pos: roadPt(3, 6), reward: { xp: 140, cash: 220 },
        setup: (m) => { const i = m.obj('Defeat gang members', 6); const c = roadPt(3, 6); m.spawn(['gang', 'gang', 'gang', 'gang', 'gang', 'merc'], c, 10, { patrol: true }); kills(m, i); wp(m, () => (m.objs[i].done ? null : c), 'Gang hideout'); } },
      { id: 'm2', name: 'Hostage Crisis', type: 'Civilian Rescue', district: 'waterfront', desc: 'Mercenaries are holding civilians at the harbor. Rescue all three and neutralize the guards.', pos: roadPt(7, 13), reward: { xp: 190, cash: 300 },
        setup: (m, eng) => {
          const c = roadPt(7, 13); const r = m.obj('Rescue hostages', 3), g = m.obj('Defeat the guards', 4);
          m.spawn(['merc', 'merc', 'merc', 'gang'], c, 12, { patrol: true }); kills(m, g);
          const hs: { pos: THREE.Vector3; mesh: THREE.Group; saved: boolean }[] = [];
          for (let i = 0; i < 3; i++) {
            const p = new V(c.x + (i - 1) * 6, 0, c.z + rnd(-3, 3)); const mesh = new THREE.Group();
            mesh.add(new THREE.Mesh(new THREE.CapsuleGeometry(0.3, 0.9, 3, 8).translate(0, 0.9, 0), new THREE.MeshToonMaterial({ color: 0x59a8ff, emissive: 0x1a4a88 })), new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6).translate(0, 1.8, 0), new THREE.MeshToonMaterial({ color: 0xe8c0a0 })));
            mesh.add(Object.assign(beaconMesh(0x59a8ff), {})); mesh.position.copy(p); m.add(mesh);
            const h = { pos: p, mesh, saved: false }; hs.push(h);
            m.inter.push({ pos: p, radius: 3.2, prompt: 'Rescue hostage', active: () => !h.saved, action: () => { h.saved = true; mesh.visible = false; m.inc(r); eng.fx.burst(p.clone().setY(1.2), { n: 18, color: 0x59a8ff, speed: 5, size: 0.6 }); eng.audio.play('pickup', p, 1); useGame.getState().addCash(40); } });
          }
          wp(m, () => { const h = hs.find((x) => !x.saved); return h ? h.pos : m.objs[g].done ? null : c; }, 'Hostages');
        } },
      { id: 'm3', name: 'Convoy Interception', type: 'Vehicle Interception', district: 'military', desc: 'An armored convoy is moving supplies along the south road. Destroy all three trucks before they escape.', pos: new V(-200, 0, roadCenter(10)), time: 150, reward: { xp: 210, cash: 340 },
        setup: (m, eng) => {
          const z = roadCenter(10) + 4.5; const i = m.obj('Destroy armored trucks', 3);
          for (let k = 0; k < 3; k++) {
            const mesh = new THREE.Group(); const mat = new THREE.MeshToonMaterial({ color: 0x4a5a3a });
            const body = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.4, 6), mat); body.position.y = 1.9; const cab = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.8, 2), new THREE.MeshToonMaterial({ color: 0x3a4a2a })); cab.position.set(0, 1.6, 4); mesh.add(body, cab);
            const light = new THREE.Mesh(new THREE.SphereGeometry(0.3, 8, 6), new THREE.MeshBasicMaterial({ color: 0xff3030 })); light.position.set(0, 3.4, 0); mesh.add(light);
            const p = new V(-260 + k * -40, 0, z); mesh.rotation.y = Math.PI / 2;
            m.target(new MTarget(`tr${k}`, 'truck', p, 3.4, 260, mesh, eng, () => m.inc(i), undefined, (t, dt) => { t.pos.x += 11 * dt; if (t.pos.x > 650) t.pos.x = -650; t.pos.y = 0; t.mesh.position.copy(t.pos); }));
            mesh.position.y = 0;
          }
          wp(m, () => { const t = m.targets.find((x) => x.alive); return t ? t.pos.clone() : null; }, 'Convoy', '#ff8a4a');
        } },
      { id: 'm4', name: 'Rooftop Rush', type: 'Timed Challenge', district: 'downtown', desc: 'Collect eight beacons across the Downtown rooftops before time runs out. Fly, leap or climb!', pos: roadPt(8, 5), time: 110, reward: { xp: 170, cash: 260 },
        setup: (m, eng) => {
          const i = m.obj('Collect rooftop beacons', 8);
          const cands = eng.city.buildings.filter((b) => b.district === 'downtown' && !b.cyl && b.baseH > 38 && !b.collapsed).sort((a, b) => Math.atan2(a.z + 200, a.x) - Math.atan2(b.z + 200, b.x)).filter((_, k) => k % 2 === 0).slice(0, 8);
          const bs = cands.map((b) => { const g = beaconMesh(0xffd23a); g.position.set(b.x, b.baseH + 1, b.z); m.add(g); return { g, got: false }; });
          m.update = (dt) => { bs.forEach((b) => { if (b.got) return; b.g.userData.ring.rotation.z += dt * 2; if (b.g.position.distanceTo(eng.player.pos.clone().setY(eng.player.pos.y + 1)) < 5) { b.got = true; b.g.visible = false; m.inc(i); eng.audio.play('pickup', b.g.position, 1); eng.fx.burst(b.g.position, { n: 20, color: 0xffd23a, speed: 6, size: 0.7 }); } }); };
          wp(m, () => { const b = bs.find((x) => !x.got); return b ? b.g.position : null; }, 'Beacon');
        } },
      { id: 'm5', name: 'Demolition Derby', type: 'Destruction Challenge', district: 'industrial', desc: 'Wreck the Industrial District! Destroy 20 vehicles, props or building sections in 80 seconds.', pos: roadPt(3, 10), time: 80, reward: { xp: 150, cash: 240 },
        setup: (m) => { const i = m.obj('Destroy objects', 20); m.onDestroy = () => m.inc(i); wp(m, () => roadPt(3, 10), 'Industrial District', '#fb923c'); } },
      { id: 'm6', name: 'Machine Uprising', type: 'Robot Elimination', district: 'industrial', desc: 'Combat robots are running wild in the foundry. Scrap them all — a second wave will arrive.', pos: roadPt(2, 10), reward: { xp: 230, cash: 360 },
        setup: (m, eng) => { const i = m.obj('Eliminate robots', 8); const c = roadPt(2, 10); m.spawn(['robot', 'robot', 'robot', 'robot'], c, 10, { patrol: true }); let w2 = false; kills(m, i);
          const base = m.onKill!; m.onKill = (en, o) => { base(en, o); if (!w2 && m.objs[i].progress >= 4) { w2 = true; eng.ui.toast('Second wave inbound!', '#ff6b4a'); m.spawn(['robot', 'robot', 'robot', 'robot'], c, 16, { aggro: true }); } };
          wp(m, () => (m.objs[i].done ? null : c), 'Foundry'); } },
      bossMission('m7', 'Colossus MK-I', 'colossus', roadPt(5, 11), 'A giant combat robot guards the power station. Overload it with electricity.', 2, { xp: 600, cash: 700, sp: 2, item: 'Colossus Core' }, ['robot', 'robot']),
      { id: 'm8', name: 'Operation Blackout', type: 'Enemy Base Infiltration', district: 'military', desc: 'Infiltrate Fort Sentinel and destroy the three generators powering the enemy base.', pos: roadPt(11, 10), reward: { xp: 260, cash: 420 },
        setup: (m, eng) => {
          const i = m.obj('Destroy generators', 3); const gp = [roadPt(10, 10), roadPt(12, 10), roadPt(11, 11)];
          gp.forEach((p, k) => { const mesh = new THREE.Group(); mesh.add(new THREE.Mesh(new THREE.CylinderGeometry(2, 2.4, 4, 12), new THREE.MeshToonMaterial({ color: 0x5a6068 })), (() => { const c = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.2, 4.6, 12), new THREE.MeshBasicMaterial({ color: 0x66ccff })); c.position.set(0, 0.1, 0); return c; })()); const q = p.clone().setY(2); m.target(new MTarget(`gen${k}`, 'generator', q, 3.2, 360, mesh, eng, () => m.inc(i))); m.spawn(['soldier', 'soldier'], p, 6, { patrol: true }); });
          m.spawn(['heavy', 'elite'], roadPt(11, 10), 8, {});
          wp(m, () => { const t = m.targets.find((x) => x.alive); return t ? t.pos.clone() : null; }, 'Generator', '#66ccff');
        } },
      bossMission('m9', 'Commander Kross', 'kross', roadPt(13, 10), 'The military commander coordinates the occupation from his command post.', 3, { xp: 700, cash: 750, sp: 2, item: 'Command Keycard' }, ['soldier', 'soldier', 'heavy']),
      bossMission('m10', 'Dr. Voss', 'voss', roadPt(11, 5), 'A rogue technology specialist besieges the Financial District with drones and shields.', 3, { xp: 750, cash: 800, sp: 2, item: 'Voss Prototype' }, ['robot', 'robot', 'merc']),
      bossMission('m11', 'Nova Wraith', 'nova', roadPt(5, 13), 'A being of pure energy is tearing up the waterfront. Keep moving.', 4, { xp: 850, cash: 900, sp: 2, item: 'Nova Shard' }, []),
      bossMission('m12', 'The Overlord', 'overlord', new V(UG.x + 95, UG.floorY, UG.z), 'Beneath the city lies Black Site Omega — the Overlord\'s lair. End this.', 5, { xp: 2000, cash: 2500, sp: 4, item: 'City Savior Emblem' }, ['elite', 'elite'], UG.floorY),
      { id: 'h1', name: 'Sky Gauntlet', type: 'Iron Man Trial', district: 'downtown', hero: 'ironman', desc: 'Fly through eight rings above Downtown in 80 seconds. Use boost!', pos: roadPt(8, 5), time: 80, reward: { xp: 180, cash: 280 },
        setup: (m, eng) => {
          const i = m.obj('Fly through rings', 8); const pts: THREE.Vector3[] = [];
          for (let k = 0; k < 8; k++) { const a = k * 0.8; pts.push(new V(-20 + Math.cos(a) * (60 + k * 22), 40 + k * 9 + Math.sin(k) * 14, -200 + Math.sin(a) * (60 + k * 22) * 0.8)); }
          let cur = 0; const g = beaconMesh(0x66ddff, true); m.add(g); g.position.copy(pts[0]);
          m.update = (dt) => { g.rotation.y += dt; const ring = g.userData.ring as THREE.Mesh; ring.rotation.z += dt * 2; if (eng.player.center().distanceTo(g.position) < 8) { m.inc(i); cur++; eng.audio.play('pickup', g.position, 1); eng.fx.shockwave(g.position, 12, 0x66ddff, 0.4, { sphere: true }); if (cur < 8) g.position.copy(pts[cur]); else g.visible = false; } g.lookAt(cur < 8 ? (pts[cur + 1] ?? pts[0]) : g.position); };
          wp(m, () => (cur < 8 ? pts[cur] : null), 'Ring', '#66ddff');
        } },
      { id: 'h2', name: 'Shield Mastery', type: 'Captain America Trial', district: 'downtown', hero: 'cap', desc: 'Strike six training drones with the shield. Ricochets count!', pos: roadPt(8, 7), reward: { xp: 180, cash: 280 },
        setup: (m, eng) => { const i = m.obj('Hit drones with the shield', 6); droneRing(m, roadPt(8, 7), 6, 'cap', 16, 3, 7, i, 0x59a8ff); wp(m, () => { const t = m.targets.find((x) => x.alive); return t ? t.pos.clone() : null; }, 'Drone', '#59a8ff'); void eng; } },
      { id: 'h3', name: 'Smash Quota', type: 'Hulk Trial', district: 'industrial', hero: 'hulk', desc: 'Hulk smash! Destroy 12 vehicles, props or building sections.', pos: roadPt(1, 10), time: 90, reward: { xp: 180, cash: 280 },
        setup: (m, eng) => { const i = m.obj('Smash objects as Hulk', 12); m.onDestroy = () => { if (eng.heroId === 'hulk') m.inc(i); }; wp(m, () => roadPt(1, 10), 'Industrial District', '#4ade80'); } },
      { id: 'h4', name: 'Storm Front', type: 'Thor Trial', district: 'waterfront', hero: 'thor', desc: 'Defeat eight criminals using lightning. Bolts, storms and the thunder wave all count.', pos: roadPt(6, 13), reward: { xp: 190, cash: 300 },
        setup: (m) => { const i = m.obj('Defeat enemies with lightning', 8); const c = roadPt(6, 13); m.spawn(['gang', 'gang', 'gang', 'gang', 'merc', 'merc', 'gang', 'gang'], c, 14, { patrol: true }); kills(m, i, (_en, o) => o.type === 'lightning'); wp(m, () => c, 'Criminals', '#60a5fa'); } },
      { id: 'h5', name: 'Marksman Trial', type: 'Hawkeye Trial', district: 'downtown', hero: 'hawkeye', desc: 'Shoot six distant drones with arrows. Try zooming in with the right mouse button!', pos: roadPt(9, 7), reward: { xp: 190, cash: 300 },
        setup: (m, eng) => {
          const i = m.obj('Shoot drones with arrows', 6); const c = roadPt(9, 7);
          for (let k = 0; k < 6; k++) { const p = new V(c.x + 28 + k * 16, 6 + (k % 3) * 5, c.z + (k % 2 ? 4 : -4)); const base = p.clone(); m.target(new MTarget(`dr${k}`, 'drone', p, 1.3, 30, droneMesh(0xf59e0b), eng, () => m.inc(i), 'hawkeye', (t, dt) => { t.pos.y = base.y + Math.sin(eng.time * 2 + k) * 1.2; t.mesh.position.copy(t.pos); t.mesh.rotation.y += dt * 2; })); }
          wp(m, () => { const t = m.targets.find((x) => x.alive); return t ? t.pos.clone() : null; }, 'Drone', '#f59e0b');
        } },
      { id: 'h6', name: 'Ghost Protocol', type: 'Black Widow Trial', district: 'financial', hero: 'widow', desc: 'Silently take down five guards. Use stealth, cover and the F key from close range.', pos: roadPt(12, 5), reward: { xp: 200, cash: 320 },
        setup: (m) => { const i = m.obj('Silent takedowns', 5); const c = roadPt(12, 5); m.spawn(['merc', 'merc', 'merc', 'merc', 'merc'], c, 20, { patrol: true }); kills(m, i, (_en, o) => o.src === 'takedown'); wp(m, () => c, 'Guards', '#59c8ff'); } },
    ];
    this.defs = D;
  }
}
void V;
