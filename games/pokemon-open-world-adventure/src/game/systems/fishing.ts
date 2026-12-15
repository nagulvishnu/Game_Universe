import { rt } from '../rt';
import { useGame, makeWildMon } from '../store';
import { FISHING_SPOTS, type FishingSpot } from '../data/fishing';
import { fx } from './fx';
import { sfx } from './audio';

export function startFishing(spot: FishingSpot) {
  if (rt.fishing) return;
  rt.fishing = { spot: spot.id, t: 0, biteAt: 1.4 + Math.random() * 2.2, state: 'waiting' };
  useGame.getState().notify('Casting at ' + spot.name + '...', 'info');
  sfx('water', 1, rt.player?.pos);
}

export function updateFishing(dt: number) {
  const f = rt.fishing; if (!f) return;
  const spot = FISHING_SPOTS.find((s) => s.id === f.spot); if (!spot) { rt.fishing = null; return; }
  f.t += dt;
  if (f.state === 'waiting') {
    if (Math.random() < dt * 0.6) fx.emit(rt.player!.pos.x, rt.player!.pos.y + 0.3, rt.player!.pos.z, 0, 0.6, 0, '#9fd8ff', 0.12, 0.6);
    if (f.t >= f.biteAt) { f.state = 'bite'; f.t = 0; useGame.getState().notify('A bite! Press Q now!', 'quest'); sfx('pick', 1.4, rt.player?.pos); }
  } else if (f.t > 1.4) {
    rt.fishing = null;
    useGame.getState().notify('It got away...', 'info');
  }
}

export function reelFishing(): boolean {
  const f = rt.fishing; if (!f) return false;
  if (f.state !== 'bite') { useGame.getState().notify('Too early — wait for the bite!', 'info'); return false; }
  const spot = FISHING_SPOTS.find((s) => s.id === f.spot);
  rt.fishing = null;
  if (!spot) return false;
  const gs = useGame.getState();
  const rare = Math.random() < 0.16;
  const sp = rare ? spot.rare : spot.pool[Math.floor(Math.random() * spot.pool.length)];
  const mon = makeWildMon(sp, 6 + Math.floor(Math.random() * 6), 'fishing', 45);
  gs.addMon(mon);
  if (!gs.flags['fish_' + spot.id]) { gs.setFlag('fish_' + spot.id); gs.emit('fish', spot.id); }
  gs.discover('loc', 'fish_' + spot.id);
  useGame.setState({ coins: useGame.getState().coins + spot.coins, stats: { ...useGame.getState().stats, captures: useGame.getState().stats.captures + 1 } });
  gs.notify((rare ? 'Rare catch! ' : 'Caught ') + sp + '! +' + spot.coins + ' coins', 'capture');
  sfx('caught', 1, rt.player?.pos);
  fx.burst(rt.player!.pos.clone().setY(rt.player!.pos.y + 0.8), '#9fd8ff', 26, 7, 0.4, 0.9, 0, 3);
  return true;
}
