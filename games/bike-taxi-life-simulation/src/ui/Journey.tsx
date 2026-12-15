import { useState } from 'react';
import { useGame } from '../game/store';
import { CHAPTERS, CONTRACTS, PEOPLE, TUTORIAL, type RiderLook } from '../game/experienceData';
import { BADGES, cleanLook, startJourneyJob, talkTo } from '../game/logic/experience';
import { poiById } from '../game/world/city';
import { CHENNAI_LANDMARKS } from '../game/world/chennai';
import { rt } from '../game/runtime';
import { startNavigation } from '../game/actions';
import { Btn, Modal } from './common';
import { speak } from '../game/localAmbience';

export function WardrobeBody() {
  const g = useGame((s) => s.g)!;
  const [look, setLook] = useState({ ...g.experience.look });
  const act = useGame((s) => s.act), save = useGame((s) => s.save), toast = useGame((s) => s.toast);
  const edit = <K extends keyof RiderLook>(key: K, value: RiderLook[K]) => setLook((l) => ({ ...l, [key]: value }));
  return <div className="space-y-4">
    <p className="text-sm text-slate-300">All appearance options are free. Helmet stays on while riding. Your saved look is used on foot and on the bike.</p>
    <div className="flex items-center gap-4 rounded-xl bg-slate-800 p-4"><svg role="img" aria-label="Outfit color preview" width="90" height="125" viewBox="0 0 90 125"><circle cx="45" cy="23" r="17" fill={look.skin}/><path d="M28 22 Q27 0 46 5 Q63 5 63 22" fill={look.hair}/><path d="M28 43 L11 58 L22 72 L28 65 L28 94 L63 94 L63 65 L70 72 L81 58 L62 43 Z" fill={look.shirt}/><path d="M29 94 L44 94 L42 124 L28 124 Z M48 94 L62 94 L64 124 L49 124 Z" fill={look.trousers}/>{look.glasses && <path d="M29 23 h32 M30 23 v7 h12 v-7 M48 23 v7 h12 v-7" fill="none" stroke="#111" strokeWidth="2"/>}</svg><div><b>{look.clothing} · {look.hairstyle}</b><p className="text-xs text-slate-400">Color preview · see your full 3D rider after applying</p><div className="mt-2 h-6 w-10 rounded-t-full" style={{ background: look.helmet }} title="Helmet color" /></div></div>
    <div className="grid grid-cols-2 gap-3">{(['shirt', 'helmet', 'skin', 'hair', 'trousers', 'accent'] as const).map((key) => <label key={key} className="flex items-center justify-between gap-2 text-sm capitalize">{key}<input aria-label={`${key} color`} type="color" value={look[key]} onChange={(e) => edit(key, e.target.value)} /></label>)}</div>
    <label className="block text-sm">Outfit <select className="ml-2 rounded bg-slate-700 p-2" value={look.clothing} onChange={(e) => edit('clothing', e.target.value as RiderLook['clothing'])}>{['shirt', 'office', 'kurta', 'salwar', 'sari', 'worker'].map((v) => <option key={v}>{v}</option>)}</select></label>
    <label className="block text-sm">Hair style <select className="ml-2 rounded bg-slate-700 p-2" value={look.hairstyle} onChange={(e) => edit('hairstyle', e.target.value as RiderLook['hairstyle'])}>{['crop', 'swept', 'bun', 'braid'].map((v) => <option key={v}>{v}</option>)}</select></label>
    {(['glasses', 'moustache'] as const).map((key) => <label key={key} className="mr-4 inline-flex gap-2 text-sm capitalize"><input type="checkbox" checked={look[key]} onChange={(e) => edit(key, e.target.checked)}/>{key}</label>)}
    {(['height', 'build'] as const).map((key) => <label key={key} className="block text-sm capitalize">{key} {look[key].toFixed(2)}<input aria-label={key} className="w-full" type="range" min={key === 'height' ? 0.9 : 0.85} max={key === 'height' ? 1.12 : 1.2} step={0.01} value={look[key]} onChange={(e) => edit(key, Number(e.target.value))}/></label>)}
    {g.company && <label className="flex gap-2 text-sm"><input type="checkbox" checked={g.player.wearUniform} onChange={(e) => act((s) => { s.player.wearUniform = e.target.checked; })}/>Wear {g.company.branding.name} uniform (overrides shirt color)</label>}
    <Btn onClick={() => { act((s) => { s.experience.look = cleanLook(look); }); save('manual'); toast('Rider appearance saved'); }}>Apply & save look</Btn>
  </div>;
}
export function JourneyPanel() {
  const [tab, setTab] = useState('Story');
  const g = useGame((s) => s.g)!;
  const act = useGame((s) => s.act), close = useGame((s) => s.closePanel), toast = useGame((s) => s.toast), save = useGame((s) => s.save);
  const e = g.experience, day = Math.floor(g.time / 1440);
  const start = (id: string) => {
    const r = act((s) => startJourneyJob(s, id)); toast(r.message);
    if (r.ride) { rt.target = { x: r.ride.pickup.x, z: r.ride.pickup.z, kind: 'pickup' }; rt.route = r.ride.pickupPts ?? null; save('manual'); close(); }
  };
  const go = (id: string) => { startNavigation(id); close(); };
  return <Modal title="Your Chennai Journey" icon="✦" wide>
    <div className="mb-4 flex flex-wrap gap-2">{['Story', 'Local jobs', 'People', 'City journal', 'Milestones', 'Wardrobe', 'Getting started'].map((t) => <Btn small tone={tab === t ? 'amber' : 'slate'} key={t} onClick={() => setTab(t)}>{t}</Btn>)}</div>
    {tab === 'Story' && <div className="space-y-3"><p className="text-sm text-slate-300">From your first fare to a city of familiar faces. {e.chapters.length}/8 chapters complete. Ordinary fares, company management and free roam remain available throughout.</p>{e.chapters.length === CHAPTERS.length && <div className="rounded-xl border border-amber-400 p-4"><h3 className="text-xl text-amber-300">A City That Knows Your Name</h3><p>You started with an old motorcycle and a room at Mariamman Lodge. Meena, Arun, Kavya and Ibrahim now know they can count on you. This is not the end of your working life: build your company, explore every landmark, and keep your promises.</p><p className="mt-2 text-xs">Ride to Riches · A fictional Chennai-inspired city · Built with React, Three.js and locally bundled Noto Sans Tamil (OFL). Synthesized ambience; optional device speech. Thank you for playing.</p><Btn small onClick={() => { act((s) => { s.experience.endingSeen = true; }); save('manual'); }}>Continue my life in Chennai</Btn></div>}{CHAPTERS.map((j, i) => { const done = e.chapters.includes(j.id), available = CHAPTERS.slice(0, i).every((j) => e.chapters.includes(j.id)); return <article key={j.id} className="rounded-xl bg-slate-800 p-4"><h3 className="font-bold">{done ? '✓ ' : !available ? '🔒 ' : ''}{j.title}</h3><p className="my-2 text-sm text-slate-300">{done ? j.finish : j.intro}</p><p className="mb-2 text-xs text-slate-400">{poiById.get(j.pickup)?.name} → {poiById.get(j.dest)?.name} · fare + ₹{j.bonus} community grant</p>{!done && <Btn small disabled={!available || !!g.activeRideId || !!g.myBooking} onClick={() => start(j.id)}>Start chapter</Btn>}</article>; })}</div>}
    {tab === 'Local jobs' && <div className="space-y-3"><p className="text-sm text-slate-300">Eight neighborhood contracts, available once per game day. No speed bonus: arrive safely. A failed or cancelled pickup can be retried.</p>{CONTRACTS.map((j) => <article key={j.id} className="rounded-xl bg-slate-800 p-3"><h3 className="font-bold">{j.title}</h3><p className="my-2 text-xs">{poiById.get(j.pickup)?.name} → {poiById.get(j.dest)?.name} · fare + ₹{j.bonus} grant</p><Btn small disabled={!!g.activeRideId || !!g.myBooking || e.jobs[j.id] === day} onClick={() => start(j.id)}>{e.jobs[j.id] === day ? 'Completed today' : 'Take local job'}</Btn></article>)}</div>}
    {tab === 'People' && <div className="grid gap-3 sm:grid-cols-2">{PEOPLE.map((n) => <article key={n.id} className="rounded-xl bg-slate-800 p-4"><h3 className="font-bold">{n.name} <span className="text-amber-300">{(e.trust[n.id] ?? 0) >= 50 ? '· Friend' : '· Acquaintance'}</span></h3><p className="text-xs text-slate-400">{n.role}</p><p className="my-2 text-sm">“{n.greeting}”</p><p className="mb-2 text-xs">Trust {e.trust[n.id] ?? 0}/100 · Meet at {poiById.get(n.poi)?.name}. Conversations improve trust once each game day.</p><Btn small onClick={() => go(n.poi)}>Find {n.name}</Btn></article>)}</div>}
    {tab === 'City journal' && <div className="grid gap-3 sm:grid-cols-2">{CHENNAI_LANDMARKS.map((p) => <article key={p.id} className="rounded-xl bg-slate-800 p-3"><h3 className="font-bold">{e.visits.includes(p.id) ? '✓ ' : '◇ '}{p.name}</h3><p className="text-sm text-amber-200" lang="ta">{p.tamil}</p><p className="my-2 text-xs text-slate-300">{p.description}</p><Btn small onClick={() => go(p.id)}>Navigate</Btn></article>)}</div>}
    {tab === 'Milestones' && <div className="grid gap-3 sm:grid-cols-2">{BADGES.map((b) => <article key={b.id} className="rounded-xl bg-slate-800 p-4"><h3 className="font-bold">{e.badges.includes(b.id) ? '★' : '☆'} {b.title}</h3><p className="text-sm text-slate-300">{b.text}</p></article>)}</div>}
    {tab === 'Wardrobe' && <WardrobeBody/>}
    {tab === 'Getting started' && <div className="space-y-3">{TUTORIAL.map((t) => <article key={t.id} className="rounded-xl bg-slate-800 p-4"><h3 className="font-bold">{t.title}</h3><p className="my-2 text-sm">{t.text}</p><Btn small tone={e.tutorial.includes(t.id) ? 'green' : 'slate'} onClick={() => act((s) => { s.experience.tutorial = s.experience.tutorial.includes(t.id) ? s.experience.tutorial.filter((id) => id !== t.id) : [...s.experience.tutorial, t.id]; })}>{e.tutorial.includes(t.id) ? '✓ Practiced' : 'Mark practiced'}</Btn></article>)}</div>}
  </Modal>;
}
export function DialoguePanel({ id }: { id?: string }) {
  const g = useGame((s) => s.g)!;
  const act = useGame((s) => s.act), toast = useGame((s) => s.toast);
  const [reply, setReply] = useState('');
  const n = PEOPLE.find((n) => n.id === id);
  if (!n) return null;
  return <Modal title={n.name} icon="💬"><p className="text-xs text-amber-200">{n.role} · Trust {g.experience.trust[n.id] ?? 0}/100</p><p className="my-4">{reply || n.greeting}</p><p className="mb-4" lang="ta">{n.tamil}</p><div className="flex flex-wrap gap-2">{[n.choice, n.other].map((choice, i) => <Btn key={choice} small onClick={() => { const r = act((s) => talkTo(s, n.id, i)); if (!r.ok) toast(r.message); else { setReply(r.message); speak(r.message, g); } }}>{choice}</Btn>)}</div></Modal>;
}
