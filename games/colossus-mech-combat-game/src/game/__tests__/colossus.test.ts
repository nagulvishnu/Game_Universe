import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  WEAPONS,
  MECHS,
  MECH_BY_ID,
  SKINS,
  MONSTERS,
  ALL_MONSTERS,
  BOSS_LIST,
  THEMES,
  MISSIONS,
  COMMAND_NPCS,
  WAR_ARCHIVES,
  ACHIEVEMENTS,
  DEFAULT_BINDS,
  levelFromXp,
} from '../data';
import { useStore, useHud, missionUnlocked, bossUnlocked, isMechUnlocked } from '../store';
import { buildMech, buildMonster, weaponMesh } from '../models';
import { FX } from '../fx';
import { World } from '../world';
import { Game } from '../engine';
import { spawnEnemy } from '../enemies';

// 1. Data & v2.0 Sky-Bastion Roster Verification
assert.equal(Object.keys(WEAPONS).length, 17, 'Expected 17 mech weapons including glaive & gauss');
assert.ok(WEAPONS.glaive && WEAPONS.gauss, 'Astral Glaive & Chrono Gauss Rifle must exist');
assert.equal(MECHS.length, 11, 'Expected 11 playable mechs including Astral Seraph');
assert.equal(MECH_BY_ID.seraph.name, 'ASTRAL SERAPH');
assert.equal(SKINS.length, 8, 'Expected 8 custom mech skins');
assert.equal(ALL_MONSTERS.length, 31, 'Expected 31 cataloged Kaiju + Bosses');
assert.equal(Object.keys(MONSTERS).length, 31, 'Expected 31 total monster definitions');
assert.equal(BOSS_LIST.length, 7, 'Expected 7 multi-phase Titan bosses including Chronovore');
assert.ok(MONSTERS.aetherwing && MONSTERS.chronovore, 'Aetherwing & Chronovore must exist');
assert.equal(Object.keys(THEMES).length, 9, 'Expected 9 arena themes including Orbital Sky-Bastion');
assert.ok(THEMES.sky_bastion, 'sky_bastion arena theme must exist');
assert.equal(MISSIONS.length, 12, 'Expected 12 campaign operations');
assert.equal(COMMAND_NPCS.length, 4, 'Expected 4 EDF Command Bridge officers');
assert.equal(WAR_ARCHIVES.length, 5, 'Expected 5 declassified War Archive chapters');
assert.equal(ACHIEVEMENTS.length, 18, 'Expected 18 achievements');
assert.equal(DEFAULT_BINDS.drone, 'KeyX', 'Expected KeyX default drone overdrive keybind');
assert.equal(DEFAULT_BINDS.slot1, 'Digit1', 'Expected Digit1 weapon slot 1 keybind');

// 2. Store & Progression
const st = useStore.getState();
assert.ok(isMechUnlocked(st.profile, MECH_BY_ID.aegis), 'Starter mech Aegis must be unlocked');
assert.ok(missionUnlocked(st.profile, 0), 'Mission 1 must be unlocked');
assert.ok(bossUnlocked(st.profile, 'abyssalrex'), 'First boss Abyssal Rex must be unlocked in Boss Assault');
assert.equal(levelFromXp(0).level, 1);

// 3. Procedural 3D Mech, Escort Drone, Weapons & Kaiju Models
for (const m of MECHS) {
  const cust = st.profile.mechs[m.id].cust;
  const model = buildMech(m, cust);
  assert.ok(model.group.children.length > 0, `Mech ${m.id} must build 3D geometry`);
  assert.ok(model.drone.children.length >= 4, `Mech ${m.id} must include orbiting 3D Aegis Escort Drone`);
  model.setTransform(1);
  model.update(1.5, 0.016, {
    move: 0.7,
    atk: 0.4,
    atkType: 'slash',
    combo: 1,
    ranged: false,
    air: false,
    vy: 0,
    dash: false,
    hit: 0,
    guard: false,
    dead: 0,
    fire: 0.2,
    charge: 0,
    fly: !!m.transform.fly,
    drone: 8.5,
  });
  assert.ok(model.drone.scale.x > 1.1, 'Drone Overdrive pose must enlarge escort drone');
  model.dispose();
}

const matA = new THREE.MeshStandardMaterial();
const matB = new THREE.MeshStandardMaterial();
const matC = new THREE.MeshStandardMaterial();
const matD = new THREE.MeshStandardMaterial();
const glaiveMesh = weaponMesh('glaive', matA, matB, matC, matD);
const gaussMesh = weaponMesh('gauss', matA, matB, matC, matD);
assert.ok(glaiveMesh.g.children.length >= 4, 'Astral Glaive 3D mesh must build twin blades');
assert.ok(gaussMesh.g.children.length >= 4, 'Chrono Gauss Rifle 3D mesh must build accelerator coils');

for (const kId of ['ironhide', 'aetherwing', 'chronovore', 'omegabeast']) {
  const km = buildMonster(MONSTERS[kId]);
  assert.ok(km.group.children.length > 0, `Monster ${kId} must build 3D geometry`);
  km.setPhase(1);
  km.update(2.0, 0.016, 0.8, 0.4, 0.2);
  km.dispose();
}

// 4. Procedural 3D World, Orbital Sky-Bastion & EDF Allied Support Units
const worldScene = new THREE.Scene();
const worldFx = new FX(worldScene, 300, 40);
const bastionWorld = new World(worldScene, THEMES.sky_bastion, worldFx, 1, 1);
assert.equal(bastionWorld.turrets.length, 4, 'Orbital Sky-Bastion must deploy 4 allied EDF Aegis Turrets');
assert.equal(bastionWorld.vtols.length, 2, 'Orbital Sky-Bastion must deploy 2 allied Valkyrie VTOL gunships');
assert.ok(bastionWorld.buildings.length > 0, 'Orbital Sky-Bastion must construct destructible defense spires');
bastionWorld.update(0.1, 1.0, new THREE.Vector3(0, 12, 30));
bastionWorld.dispose();
worldFx.dispose();

// 5. Headless Combat Engine Simulation (Astral Seraph, Drone Overdrive, EDF Allies & Comms)
st.unlockAll();
const gameScene = new THREE.Scene();
const cam = new THREE.PerspectiveCamera(65, 16 / 9, 0.5, 900);
const mockGl = {
  shadowMap: { enabled: false, type: THREE.PCFSoftShadowMap },
  toneMapping: THREE.ACESFilmicToneMapping,
  toneMappingExposure: 1,
} as unknown as THREE.WebGLRenderer;

const game = new Game(gameScene, cam, mockGl, {
  mode: 'campaign',
  mission: 10,
  mechId: 'seraph',
  theme: 'sky_bastion',
  diff: 1,
});

assert.ok(game.comms && game.comms.callsign === 'VALKYRIE-1', 'Mission 11 must open with Capt. Kaelen Vos comms');
const fwd = game.facing().clone();
const groundEnemy = spawnEnemy(game, 'ironhide', game.P.pos.clone().addScaledVector(fwd, 12), { instant: true });
const enemy = spawnEnemy(game, 'aetherwing', game.P.pos.clone().addScaledVector(fwd, 32), { instant: true });
game.cine = null;
game.P.lock = groundEnemy;

// Activate Aegis Strike Drone Overdrive
game.drone();
assert.equal(game.drones, 1, 'Drone Overdrive activation must increment drones counter');
assert.ok(game.P.droneT > 9, 'Drone Overdrive must activate 10s timer');

// Execute Astral Glaive melee & Chrono Gauss Rifle ranged shots
const prevEnemyHp = groundEnemy.hp;
game.meleeHit(WEAPONS.glaive);
assert.ok(groundEnemy.hp < prevEnemyHp, 'Astral Glaive dual-arc cleave must damage locked Kaiju');

game.P.lock = enemy;
game.cam.position.copy(game.P.pos).add(new THREE.Vector3(0, 8, -14));
game.cam.lookAt(game.center(enemy));
game.cam.updateMatrixWorld(true);
const hpBeforeGauss = enemy.hp;
game.P.wi = 1; // Astral Seraph slot 2 is gauss
game.model.setWeapon('gauss');
game.model.group.updateWorldMatrix(true, true);
game.fireRanged(WEAPONS.gauss);
assert.ok(enemy.hp < hpBeforeGauss, 'Chrono Gauss Rifle hyper-velocity beam must pierce & damage Kaiju');

// Execute Astral Seraph Special & Ultimate
game.P.en = game.P.maxEn;
game.P.spCd = 0;
game.special();
assert.ok(game.P.spCd > 0, 'Astral Dive special must trigger cooldown');

game.P.ult = 100;
game.ultimate();
assert.equal(game.ults, 1, 'Seraphic Judgment ultimate must execute cleanly');

// Step full engine loop including autonomous drone lances & EDF allied turret/VTOL fire
for (let i = 0; i < 20; i++) {
  game.update(0.05);
}
assert.ok(useHud.getState().allies >= 4, 'HUD telemetry must report active EDF grid allies');

game.dispose();
console.log('Colossus: Age of Titans v2.0.0 — all 5 test suites passed!');
