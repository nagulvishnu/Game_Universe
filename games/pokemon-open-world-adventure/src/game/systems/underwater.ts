import * as THREE from 'three';
import { rt, removeEnt } from '../rt';
import { useGame } from '../store';
import { UNDER_ZONES, zoneAt, type UnderwaterZone } from '../data/underwater';
import { makeCreature } from './ents';
import { fx } from './fx';
import { sfx } from './audio';

const zoneEnts = new Map<string, ReturnType<typeof makeCreature>[]>();
let spawnTimer = 0;

export function updateUnderwater(dt: number) {
  const p = rt.player; if (!p) return;
  const zone = zoneAt(p.pos.x, p.pos.z, p.pos.y);
  const gs = useGame.getState();
  if (zone?.id !== rt.underwaterZone) {
    rt.underwaterZone = zone?.id ?? null;
    if (zone) {
      gs.discover('loc', zone.id); gs.emit('underwater', zone.id);
      gs.notify('Discovered ' + zone.name, 'discover');
      gs.showBanner(zone.name, 'Underwater discovery');
      sfx('water', 1, p.pos);
    }
  }
  for (const [id, list] of zoneEnts) {
    if (id === zone?.id) continue;
    for (const e of list) if (rt.ents.includes(e)) removeEnt(e);
    zoneEnts.delete(id);
  }
  if (!zone) return;
  spawnTimer -= dt; if (spawnTimer > 0) return; spawnTimer = 3;
  let list = zoneEnts.get(zone.id) ?? [];
  list = list.filter((e) => rt.ents.includes(e));
  if (list.length >= 3) { zoneEnts.set(zone.id, list); return; }
  const sp = zone.species[Math.floor(Math.random() * zone.species.length)];
  const a = Math.random() * 6.28, r = 6 + Math.random() * (zone.r - 10);
  const e = makeCreature(sp, 8 + Math.floor(Math.random() * 5), { pos: new THREE.Vector3() });
  e.pos.set(zone.x + Math.cos(a) * r, zone.floorY + 1.6, zone.z + Math.sin(a) * r);
  e.ai.home.copy(e.pos); e.ai.t = 1;
  list.push(e); zoneEnts.set(zone.id, list);
  if (Math.random() < 0.7) fx.emit(p.pos.x, p.pos.y + 0.4, p.pos.z, (Math.random() - 0.5) * 0.4, 1.2, (Math.random() - 0.5) * 0.4, '#bfefff', 0.12, 1.4, -1);
}

export function underwaterInteract(): boolean {
  const p = rt.player; if (!p || !rt.underwaterZone) return false;
  const zone: UnderwaterZone | undefined = UNDER_ZONES.find((z) => z.id === rt.underwaterZone);
  if (!zone) return false;
  const gs = useGame.getState();
  if (Math.hypot(p.pos.x - zone.treasure.x, p.pos.z - zone.treasure.z) < 6 && !gs.flags['ut_' + zone.id]) {
    gs.setFlag('ut_' + zone.id); gs.addItem(zone.treasure.item, zone.treasure.n);
    useGame.setState({ coins: useGame.getState().coins + zone.treasure.coins });
    gs.emit('underwater', zone.id); sfx('caught', 1, p.pos);
    fx.burst(p.pos.clone().setY(p.pos.y + 0.6), '#ffe04a', 30, 8, 0.4, 1, 0, 3);
    gs.notify('Sunken treasure recovered! +' + zone.treasure.coins + ' coins', 'capture');
    return true;
  }
  if (Math.hypot(p.pos.x - zone.relic.x, p.pos.z - zone.relic.z) < 6 && !gs.flags['ur_' + zone.id]) {
    gs.setFlag('ur_' + zone.id); gs.addItem(zone.relic.item, zone.relic.n);
    gs.discover('loc', zone.relic.id); gs.emit('underwater', zone.relic.id);
    sfx('pick', 1.4, p.pos); fx.ring(p.pos.x, p.pos.y, p.pos.z, '#7fe3f0', 5, 0.8);
    gs.notify('Ancient artifact discovered: ' + zone.relic.id.replace('relic_', ''), 'quest');
    return true;
  }
  return false;
}
