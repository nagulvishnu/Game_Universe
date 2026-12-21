import { useState } from 'react';
import type { ReactNode } from 'react';
import {
  MAX_SPECIES, MIN_TRAITS, MAX_TRAITS, SPARKS, TRAITS, FOODS, BODIES,
  createSpecies, validateSpecies, loadSpecies, saveSpecies, randomSpeciesName, defaultColors, bodyFactors,
} from '../game/species';
import type { Species, TraitId, BodyPreset, FoodSource, Spark } from '../game/species';
import { Chip, Btn, Section, Slider, Toggle } from './widgets';
import { Icon } from './icons';

const clone = (s: Species): Species => JSON.parse(JSON.stringify(s)) as Species;
const SPARK = (id: Spark) => SPARKS.find((s) => s.id === id) ?? SPARKS[0];

/** Stylised 2D portrait of a species, reflecting body, colors, parts and spark. */
function SpeciesPreview({ s, size = 150 }: { s: Species; size?: number }) {
  const f = bodyFactors(s.body);
  const sw = f.w * s.scale, sh = f.h * s.scale;
  const c = s.colors;
  const glow = SPARK(s.spark).color;
  return (
    <svg viewBox="0 0 120 160" width={size} height={(size * 160) / 120} aria-label={`${s.name} preview`} role="img">
      <defs>
        <radialGradient id={`bg-${s.id}`} cx="50%" cy="40%" r="70%">
          <stop offset="0%" stopColor={glow} stopOpacity="0.35" />
          <stop offset="100%" stopColor={glow} stopOpacity="0.04" />
        </radialGradient>
        {s.parts.glowEyes && (
          <filter id={`eye-${s.id}`} x="-80%" y="-80%" width="260%" height="260%">
            <feGaussianBlur stdDeviation="1.6" result="b" />
            <feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge>
          </filter>
        )}
      </defs>
      <circle cx="60" cy="76" r="56" fill={`url(#bg-${s.id})`} stroke={glow} strokeOpacity="0.4" />
      <g transform={`translate(60 146) scale(${sw} ${sh}) translate(-60 -146)`}>
        {/* legs */}
        <rect x="50" y="118" width="8" height="26" rx="3" fill={c.pants} />
        <rect x="62" y="118" width="8" height="26" rx="3" fill={c.pants} />
        {/* torso */}
        <rect x="44" y="84" width="32" height="38" rx="9" fill={c.shirt} />
        {/* arms */}
        <rect x="36" y="86" width="8" height="30" rx="4" fill={c.shirt} />
        <rect x="76" y="86" width="8" height="30" rx="4" fill={c.shirt} />
        {/* head */}
        <circle cx="60" cy="66" r="17" fill={c.skin} />
        {/* parts */}
        {s.parts.horns && (
          <>
            <path d="M48 54 L44 42 L53 50 Z" fill="#d8c8a8" />
            <path d="M72 54 L76 42 L67 50 Z" fill="#d8c8a8" />
          </>
        )}
        {s.parts.ears && (
          <>
            <path d="M44 64 L34 58 L44 72 Z" fill={c.skin} />
            <path d="M76 64 L86 58 L76 72 Z" fill={c.skin} />
          </>
        )}
        {s.parts.antennae && (
          <>
            <line x1="54" y1="51" x2="50" y2="40" stroke={c.eyes} strokeWidth="2" />
            <circle cx="50" cy="39" r="2.4" fill={c.eyes} />
            <line x1="66" y1="51" x2="70" y2="40" stroke={c.eyes} strokeWidth="2" />
            <circle cx="70" cy="39" r="2.4" fill={c.eyes} />
          </>
        )}
        {/* eyes */}
        <g filter={s.parts.glowEyes ? `url(#eye-${s.id})` : undefined}>
          <circle cx="54" cy="65" r="3" fill={c.eyes} />
          <circle cx="66" cy="65" r="3" fill={c.eyes} />
        </g>
        <path d="M55 74 Q60 78 65 74" stroke={c.skin} strokeOpacity="0.6" strokeWidth="1.6" fill="none" />
      </g>
    </svg>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <div className="mb-1 text-[12px] font-bold tracking-wider text-white/55">{label}</div>
      {children}
    </div>
  );
}

const inputCls = 'w-full rounded-lg border border-white/15 bg-slate-950/70 px-3 py-2 text-[14px] text-white outline-none transition focus:border-amber-300/60';

export function ArchiveTab() {
  const [list, setList] = useState<Species[]>(() => loadSpecies());
  const [draft, setDraft] = useState<Species | null>(null);
  const [isNew, setIsNew] = useState(false);
  const [msg, setMsg] = useState('');

  const persist = (next: Species[]) => { setList(next); saveSpecies(next); };
  const patch = (p: Partial<Species>) => { if (draft) { setDraft({ ...draft, ...p }); setMsg(''); } };

  const startNew = () => {
    if (list.length >= MAX_SPECIES) { setMsg(`The Archive holds at most ${MAX_SPECIES} species`); return; }
    setDraft(createSpecies()); setIsNew(true); setMsg('');
  };
  const open = (s: Species) => { setDraft(clone(s)); setIsNew(false); setMsg(''); };
  const cancel = () => { setDraft(null); setIsNew(false); setMsg(''); };
  const save = () => {
    if (!draft) return;
    const err = validateSpecies(draft);
    if (err) { setMsg(err); return; }
    const next = isNew ? [...list, draft] : list.map((x) => (x.id === draft.id ? draft : x));
    persist(next); cancel();
  };
  const remove = () => {
    if (!draft) return;
    persist(list.filter((x) => x.id !== draft.id)); cancel();
  };
  const toggleTrait = (id: TraitId) => {
    if (!draft) return;
    const has = draft.traits.includes(id);
    if (has && draft.traits.length <= MIN_TRAITS) { setMsg(`Nature needs at least ${MIN_TRAITS} traits`); return; }
    if (!has && draft.traits.length >= MAX_TRAITS) { setMsg(`Nature allows at most ${MAX_TRAITS} traits`); return; }
    patch({ traits: has ? draft.traits.filter((t) => t !== id) : [...draft.traits, id] });
  };

  return (
    <div className="flex flex-col gap-4 lg:flex-row">
      {/* ------- roster ------- */}
      <div className="w-full shrink-0 lg:w-[300px]">
        <Section title="ARCHIVE OF LIFE" desc="Design the peoples of your worlds. They persist across planets and universes.">
          <div className="mb-3 flex items-center justify-between text-[12px] text-white/55">
            <span className="font-bold tracking-widest">SPECIES</span>
            <span className="tabular-nums text-amber-200">{list.length} / {MAX_SPECIES}</span>
          </div>
          <div className="flex flex-col gap-2">
            {list.length === 0 && (
              <div className="rounded-xl border border-dashed border-white/20 p-4 text-center text-[13px] text-white/50">
                The Archive is empty.<br />Create your first people.
              </div>
            )}
            {list.map((s) => (
              <button key={s.id} onClick={() => open(s)} className="flex items-center gap-3 rounded-xl border px-2.5 py-2 text-left transition hover:scale-[1.02]"
                style={{ borderColor: draft?.id === s.id ? SPARK(s.spark).color : 'rgba(255,255,255,0.12)', background: draft?.id === s.id ? SPARK(s.spark).color + '1c' : 'rgba(255,255,255,0.03)' }}>
                <span className="grid h-11 w-11 shrink-0 place-items-center overflow-hidden rounded-lg" style={{ background: '#0a0d1a' }}>
                  <SpeciesPreview s={s} size={40} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[14px] font-bold text-white">{s.name}</span>
                  <span className="flex items-center gap-1.5 text-[11px] text-white/55">
                    <span className="inline-block h-2 w-2 rounded-full" style={{ background: SPARK(s.spark).color }} />
                    {SPARK(s.spark).name} · {FOODS.find((f) => f.id === s.food)?.name}
                  </span>
                </span>
              </button>
            ))}
            <Btn onClick={startNew} icon="Dna" color="#6bff9a" disabled={list.length >= MAX_SPECIES}>NEW SPECIES</Btn>
          </div>
        </Section>
      </div>

      {/* ------- editor ------- */}
      <div className="min-w-0 flex-1">
        {!draft ? (
          <Section title="SPECIES FORGE" desc="Pick a species from the archive, or forge a new one — how they look, what they eat, their nature, and whether they are born with powers or with brilliant minds.">
            <div className="grid place-items-center rounded-2xl border border-dashed border-white/15 py-10 text-center">
              <Icon name="Dna" size={40} color="#6bff9a" className="opacity-70" />
              <p className="mt-3 max-w-[420px] text-[13px] text-white/55">Every world needs people. Forge a species, then in later steps assign them to the planets you create.</p>
              <div className="mt-4"><Btn onClick={startNew} icon="Sparkles" color="#ffd24d">FORGE A SPECIES</Btn></div>
            </div>
          </Section>
        ) : (
          <div className="flex flex-col gap-4">
            {/* identity + preview */}
            <Section title={isNew ? 'FORGE A SPECIES' : `EDITING · ${draft.name}`}>
              <div className="flex flex-col gap-4 sm:flex-row">
                <div className="grid shrink-0 place-items-center rounded-2xl border border-white/10 bg-[#070a14] p-2">
                  <SpeciesPreview s={draft} size={150} />
                </div>
                <div className="flex min-w-0 flex-1 flex-col gap-3">
                  <Field label="NAME">
                    <div className="flex gap-2">
                      <input className={inputCls} value={draft.name} maxLength={24} onChange={(e) => patch({ name: e.target.value })} aria-label="Species name" />
                      <button onClick={() => patch({ name: randomSpeciesName() })} title="Random name" className="grid w-10 shrink-0 place-items-center rounded-lg border border-white/15 bg-white/5 transition hover:bg-white/10"><Icon name="Sparkles" size={16} color="#ffd24d" /></button>
                    </div>
                  </Field>
                  <Field label="LORE">
                    <input className={inputCls} value={draft.lore} maxLength={140} placeholder="One line of legend…" onChange={(e) => patch({ lore: e.target.value })} aria-label="Species lore" />
                  </Field>
                  <div className="grid grid-cols-2 gap-2">
                    <Field label="BODY">
                      <select className={inputCls} value={draft.body} onChange={(e) => patch({ body: e.target.value as BodyPreset })} aria-label="Body preset">
                        {BODIES.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                      </select>
                    </Field>
                    <Field label="SIZE">
                      <div className="pt-1"><Slider label="Scale" value={draft.scale} min={0.8} max={1.3} step={0.02} onChange={(v) => patch({ scale: v })} fmt={(v) => `${Math.round(v * 100)}%`} /></div>
                    </Field>
                  </div>
                </div>
              </div>
            </Section>

            {/* origin spark */}
            <Section title="ORIGIN SPARK" desc="What drives their civilization?">
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {SPARKS.map((sp) => {
                  const active = draft.spark === sp.id;
                  return (
                    <button key={sp.id} onClick={() => patch({ spark: sp.id })} className="rounded-xl border p-3 text-left transition hover:scale-[1.01]"
                      style={{ borderColor: active ? sp.color : 'rgba(255,255,255,0.12)', background: active ? sp.color + '22' : 'rgba(255,255,255,0.03)', boxShadow: active ? `0 0 18px ${sp.color}44` : undefined }}>
                      <div className="flex items-center gap-2">
                        <span className="grid h-7 w-7 place-items-center rounded-lg" style={{ background: sp.color + '33' }}><Icon name={sp.id === 'arcane' ? 'Zap' : 'Atom'} size={15} color={sp.color} /></span>
                        <span className="text-[15px] font-black" style={{ color: active ? '#fff' : '#c8d2f0' }}>{sp.name}</span>
                        <span className="ml-auto rounded-full px-2 py-0.5 text-[10px] font-bold tracking-wider" style={{ background: sp.color + '2a', color: sp.color }}>{sp.tag}</span>
                      </div>
                      <p className="mt-1.5 text-[12px] leading-snug text-white/60">{sp.desc}</p>
                    </button>
                  );
                })}
              </div>
            </Section>

            {/* nature + food */}
            <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
              <Section title={`NATURE · pick ${MIN_TRAITS}–${MAX_TRAITS}`} desc="How they behave — and how they react to you.">
                <div className="flex flex-wrap gap-2">
                  {TRAITS.map((t) => (
                    <Chip key={t.id} active={draft.traits.includes(t.id)} color={t.color} onClick={() => toggleTrait(t.id)}>{t.name}</Chip>
                  ))}
                </div>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {TRAITS.filter((t) => draft.traits.includes(t.id)).map((t) => (
                    <span key={t.id} className="rounded-md px-2 py-1 text-[11px]" style={{ background: t.color + '22', color: t.color }}>{t.desc}</span>
                  ))}
                </div>
              </Section>
              <Section title="FOOD SOURCE" desc="What sustains them — and what their planet must provide.">
                <div className="flex flex-wrap gap-2">
                  {FOODS.map((f) => (
                    <Chip key={f.id} active={draft.food === f.id} color={f.color} onClick={() => patch({ food: f.id as FoodSource })}>{f.name}</Chip>
                  ))}
                </div>
                <p className="mt-3 rounded-lg bg-white/5 px-3 py-2 text-[12px] text-white/60">
                  {FOODS.find((f) => f.id === draft.food)?.needs}
                </p>
              </Section>
            </div>

            {/* colors + parts */}
            <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
              <Section title="COLORS" desc="Skin, eyes and clothing.">
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {(['skin', 'eyes', 'shirt', 'pants'] as const).map((k) => (
                    <Field key={k} label={k.toUpperCase()}>
                      <input type="color" aria-label={`${k} color`} value={draft.colors[k]} onChange={(e) => patch({ colors: { ...draft.colors, [k]: e.target.value } })}
                        className="h-9 w-full cursor-pointer rounded-lg border border-white/15 bg-slate-950/70 p-1" />
                    </Field>
                  ))}
                </div>
                <div className="mt-3 flex gap-2">
                  <button onClick={() => patch({ colors: defaultColors(draft.spark) })} className="rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-[12px] font-bold text-white/70 transition hover:bg-white/10">Reset to spark palette</button>
                </div>
              </Section>
              <Section title="FEATURES" desc="Signature body details.">
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <Toggle label="Horns" value={draft.parts.horns} onChange={(v) => patch({ parts: { ...draft.parts, horns: v } })} />
                  <Toggle label="Pointed ears" value={draft.parts.ears} onChange={(v) => patch({ parts: { ...draft.parts, ears: v } })} />
                  <Toggle label="Antennae" value={draft.parts.antennae} onChange={(v) => patch({ parts: { ...draft.parts, antennae: v } })} />
                  <Toggle label="Glowing eyes" value={draft.parts.glowEyes} onChange={(v) => patch({ parts: { ...draft.parts, glowEyes: v } })} />
                </div>
              </Section>
            </div>

            {/* actions */}
            <div className="flex flex-wrap items-center gap-2">
              <Btn onClick={save} icon="Save" color="#6bff9a">{isNew ? 'CREATE SPECIES' : 'SAVE CHANGES'}</Btn>
              <Btn onClick={cancel} color="#9fb4ff">CANCEL</Btn>
              {!isNew && <Btn onClick={remove} icon="X" color="#ff6a6a">DELETE</Btn>}
              {msg && <span className="text-[13px] font-semibold text-rose-300">{msg}</span>}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
