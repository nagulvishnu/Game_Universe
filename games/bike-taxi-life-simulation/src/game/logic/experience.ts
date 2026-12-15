import { characterStyle } from '../../scene/characterStyle';
import { CHAPTERS, CONTRACTS, DEFAULT_LOOK, DEFAULT_OPTIONS, freshExperience, PEOPLE, type Experience, type RiderLook } from '../experienceData';
import type { GameState, RideRecord } from '../types';
import { notify, walletTx } from '../state';
import { poiById, snapToRoad } from '../world/city';
import { CHENNAI_LANDMARKS } from '../world/chennai';
import { planRide } from './rideBuilder';

const bounded = (v: unknown, fallback: number, lo: number, hi: number) => typeof v === 'number' && Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : fallback;
const colors = /^#[0-9a-f]{6}$/i;
export function cleanLook(raw: Partial<RiderLook> = {}): RiderLook {
  if (!raw || typeof raw !== 'object') raw = {};
  const l = { ...DEFAULT_LOOK };
  for (const key of ['shirt', 'helmet', 'skin', 'hair', 'trousers', 'accent'] as const) if (typeof raw[key] === 'string' && colors.test(raw[key]!)) l[key] = raw[key]!;
  if (['shirt', 'office', 'kurta', 'salwar', 'sari', 'worker'].includes(raw.clothing ?? '')) l.clothing = raw.clothing!;
  if (['crop', 'swept', 'bun', 'braid'].includes(raw.hairstyle ?? '')) l.hairstyle = raw.hairstyle!;
  l.height = bounded(raw.height, 1, 0.9, 1.12); l.build = bounded(raw.build, 1, 0.85, 1.2);
  l.glasses = raw.glasses === true; l.moustache = raw.moustache === true;
  return l;
}
export function normalizeExperience(raw: unknown): Experience {
  const e = freshExperience();
  if (!raw || typeof raw !== 'object') return e;
  const r = raw as Partial<Experience>;
  e.look = cleanLook(r.look);
  const o = r.options && typeof r.options === 'object' ? r.options : DEFAULT_OPTIONS;
  e.options = { ...DEFAULT_OPTIONS, touch: ['auto', 'on', 'off'].includes(o.touch) ? o.touch : 'auto', bindings: {}, reducedMotion: o.reducedMotion === true, highContrast: o.highContrast === true, captions: o.captions !== false, voice: o.voice === true, textScale: bounded(o.textScale, 1, 1, 1.4), ambience: bounded(o.ambience, 0.45, 0, 1) };
  for (const [k, v] of Object.entries(o.bindings ?? {})) if (/^(Key[A-Z]|Space|Arrow(Up|Down|Left|Right)|ShiftLeft)$/.test(k) && typeof v === 'string' && /^(Key[A-Z]|Digit[0-9]|Space|Arrow(Up|Down|Left|Right)|Shift(Left|Right))$/.test(v) && !['KeyF', 'KeyM'].includes(v)) e.options.bindings[k] = v;
  for (const key of ['chapters', 'visits', 'badges', 'tutorial', 'rewardedRides'] as const) e[key] = Array.isArray(r[key]) ? [...new Set(r[key]!.filter((v) => typeof v === 'string'))].slice(-400) : [];
  for (const key of ['jobs', 'trust', 'conversations'] as const) for (const [id, n] of Object.entries(r[key] ?? {})) if (/^[a-z0-9-]+$/.test(id)) e[key][id] = bounded(n, 0, 0, key === 'trust' ? 100 : 100000);
  e.endingSeen = r.endingSeen === true;
  return e;
}
export function startJourneyJob(s: GameState, id: string): { ok: boolean; message: string; ride?: RideRecord } {
  if (s.activeRideId || s.myBooking) return { ok: false, message: 'Finish your current ride or customer booking first.' };
  if (!s.bikes.some((b) => b.owner === 'player')) return { ok: false, message: 'You need a motorcycle for this job.' };
  const chapter = CHAPTERS.findIndex((j) => j.id === id);
  const j = [...CHAPTERS, ...CONTRACTS].find((j) => j.id === id);
  if (!j) return { ok: false, message: 'Unknown journey job.' };
  if (chapter >= 0 && (s.experience.chapters.includes(id) || CHAPTERS.slice(0, chapter).some((j) => !s.experience.chapters.includes(j.id)))) return { ok: false, message: 'Complete the previous chapter first. Finished chapters are in your journal.' };
  if (chapter < 0 && (s.experience.jobs[id] ?? -1) === Math.floor(s.time / 1440)) return { ok: false, message: 'This contract is complete for today. Come back tomorrow.' };
  const p = poiById.get(j.pickup), d = poiById.get(j.dest);
  if (!p || !d) return { ok: false, message: 'This route is unavailable.' };
  const r = planRide(s, 'personal', p, d, j.category, { type: 'player', fromX: s.player.x, fromZ: s.player.z });
  const n = PEOPLE.find((n) => n.id === j.npc)!;
  r.journeyJob = id; r.passenger.name = n.name; r.passenger.variant = n.variant; r.passenger.skin = characterStyle(n.variant).skin; r.passenger.shirt = n.shirt; r.passenger.personality = 'friendly'; r.customerDelayMin = 0.3;
  r.status = 'enroute'; r.assignedAt = s.time;
  s.offer = null; s.activeRideId = r.id; s.rides.unshift(r);
  while (s.rides.length > 160) { let i = s.rides.length - 1; while (i >= 0 && !['completed', 'cancelled', 'expired'].includes(s.rides[i].status)) i--; if (i < 0) break; s.rides.splice(i, 1); }
  notify(s, j.intro, 'info');
  return { ok: true, message: `Journey started: ${j.title}`, ride: r };
}
/** Called only after the ordinary fare engine has settled a completed personal ride. */
export function rewardJourney(s: GameState, r: RideRecord) {
  if (r.status !== 'completed' || !r.journeyJob || s.experience.rewardedRides.includes(r.id)) return;
  const j = [...CHAPTERS, ...CONTRACTS].find((j) => j.id === r.journeyJob);
  if (!j) return;
  const chapter = CHAPTERS.some((c) => c.id === j.id);
  if (chapter && s.experience.chapters.includes(j.id)) return;
  s.experience.rewardedRides.push(r.id);
  if (s.experience.rewardedRides.length > 300) s.experience.rewardedRides.shift();
  if (chapter) s.experience.chapters.push(j.id);
  else s.experience.jobs[j.id] = Math.floor(s.time / 1440);
  // Separate, labeled community grant; never modifies fare, commission or employee pay.
  walletTx(s, j.bonus, 'journey-bonus', `${j.title} — community grant`, 'income');
  s.experience.trust[j.npc] = Math.min(100, (s.experience.trust[j.npc] ?? 0) + (r.rating && r.rating >= 4 ? 15 : 8));
  notify(s, `${j.finish} Community grant +₹${j.bonus}.`, 'good');
  checkBadges(s);
}
export function contactPosition(id: string) {
  const n = PEOPLE.find((n) => n.id === id), p = n && poiById.get(n.poi);
  if (!p) return null;
  const road = snapToRoad(p.x, p.z), dx = road.px - p.x, dz = road.pz - p.z, len = Math.hypot(dx, dz);
  const off = Math.min(2.5, Math.max(0, len - 8));
  return { x: p.x + (len ? dx / len * off : 0), z: p.z + (len ? dz / len * off : 0) };
}
export function talkTo(s: GameState, id: string, choice: number): { ok: boolean; message: string } {
  const n = PEOPLE.find((n) => n.id === id), p = contactPosition(id);
  if (!n || !p || s.player.interior || s.player.onBike || Math.hypot(s.player.x - p.x, s.player.z - p.z) > 9) return { ok: false, message: 'Walk over to this contact and dismount to talk.' };
  const day = Math.floor(s.time / 1440);
  if ((s.experience.conversations[id] ?? -1) !== day) {
    s.experience.conversations[id] = day;
    s.experience.trust[id] = Math.min(100, (s.experience.trust[id] ?? 0) + (choice === 0 ? 5 : 3));
  }
  checkBadges(s);
  return { ok: true, message: n.response };
}
export function discover(s: GameState, x: number, z: number) {
  if (s.player.interior) return;
  for (const landmark of CHENNAI_LANDMARKS) {
    const p = poiById.get(landmark.id);
    if (p && Math.hypot(p.x - x, p.z - z) < 30 && !s.experience.visits.includes(p.id)) {
      s.experience.visits.push(p.id); notify(s, `Discovered: ${p.name} — added to your city journal.`, 'good');
    }
  }
  checkBadges(s);
}
export const BADGES = [
  { id: 'first-fare', title: 'First fare', text: 'Complete a personal ride.' },
  { id: 'regular', title: 'Neighborhood regular', text: 'Complete 10 personal rides.' },
  { id: 'explorer', title: 'Chennai explorer', text: 'Visit all ten landmarks.' },
  { id: 'friend', title: 'A familiar face', text: 'Reach 50 trust with a recurring contact.' },
  { id: 'founder', title: 'From rider to founder', text: 'Register your company.' },
  { id: 'employer', title: 'Creating opportunity', text: 'Hire your first employee.' },
  { id: 'home', title: 'A place of your own', text: 'Upgrade your home.' },
  { id: 'story', title: 'A city that knows your name', text: 'Finish all eight story chapters.' },
];
export function checkBadges(s: GameState) {
  const eligible = [s.player.ridesDone >= 1, s.player.ridesDone >= 10, s.experience.visits.length >= CHENNAI_LANDMARKS.length, Object.values(s.experience.trust).some((v) => v >= 50), !!s.company, !!s.company?.employees.length, s.player.homeTier >= 2, CHAPTERS.every((j) => s.experience.chapters.includes(j.id))];
  BADGES.forEach((b, i) => { if (eligible[i] && !s.experience.badges.includes(b.id)) { s.experience.badges.push(b.id); notify(s, `Milestone: ${b.title}`, 'good'); } });
}
