import type { BikeModel } from '../game/types';

const FOOD_ART: Record<string, { icon: string; tone: string; accent: string; label: string }> = {
  water: { icon: '💧', tone: 'from-sky-400/25 via-cyan-300/10 to-slate-950', accent: '#7dd3fc', label: 'COLD & REFRESHING' },
  juice: { icon: '🍋', tone: 'from-lime-400/25 via-yellow-300/10 to-slate-950', accent: '#bef264', label: 'FRESHLY SQUEEZED' },
  tea: { icon: '☕', tone: 'from-amber-500/25 via-orange-300/10 to-slate-950', accent: '#fbbf24', label: 'KADAI FAVOURITE' },
  snack: { icon: '🍌', tone: 'from-yellow-400/25 via-orange-300/10 to-slate-950', accent: '#fde047', label: 'QUICK BITE' },
  breakfast: { icon: '🍽️', tone: 'from-orange-400/25 via-amber-300/10 to-slate-950', accent: '#fdba74', label: 'BREAKFAST SPECIAL' },
  lunch: { icon: '🍛', tone: 'from-rose-400/25 via-orange-300/10 to-slate-950', accent: '#fb923c', label: 'HOMESTYLE MEALS' },
  dinner: { icon: '🫓', tone: 'from-orange-400/25 via-rose-300/10 to-slate-950', accent: '#fb923c', label: 'HOT OFF THE TAWA' },
  biryani: { icon: '🍲', tone: 'from-amber-400/25 via-rose-300/10 to-slate-950', accent: '#fbbf24', label: 'DUM COOKED' },
  feast: { icon: '🍱', tone: 'from-fuchsia-400/25 via-amber-300/10 to-slate-950', accent: '#e879f9', label: 'CHEF’S SPECIAL' },
};

export function FoodArtwork({ id, name }: { id: string; name: string }) {
  const art = FOOD_ART[id] ?? FOOD_ART.snack;
  return (
    <div role="img" aria-label={`${name} illustration`} className={`relative flex h-28 items-center justify-center overflow-hidden bg-gradient-to-br ${art.tone}`}>
      <div className="absolute -left-7 -top-10 h-24 w-24 rounded-full blur-2xl" style={{ backgroundColor: `${art.accent}20` }} />
      <div className="absolute inset-x-0 bottom-0 h-8 bg-gradient-to-t from-black/25 to-transparent" />
      <span className="relative -rotate-6 select-none text-6xl drop-shadow-[0_8px_12px_rgba(0,0,0,.4)] transition duration-300 group-hover:rotate-0 group-hover:scale-110" aria-hidden="true">{art.icon}</span>
      <span className="absolute bottom-2 left-3 text-[8px] font-black tracking-[0.18em]" style={{ color: art.accent }}>{art.label}</span>
      <span className="absolute right-3 top-2 h-1.5 w-1.5 rounded-full" style={{ backgroundColor: art.accent, boxShadow: `0 0 12px ${art.accent}` }} />
    </div>
  );
}

export function BikeArtwork({ model }: { model: BikeModel }) {
  const color = model.color;
  const cat = model.category;
  const isSports = cat === 'sports';
  const isCruiser = cat === 'cruiser';
  const isAdv = cat === 'adventure';
  const isPremium = cat === 'premium';
  const forkStroke = isSports || isPremium ? '#f59e0b' : '#cbd5e1';
  return (
    <div role="img" aria-label={`${model.name} motorcycle illustration`} className="relative overflow-hidden bg-[radial-gradient(ellipse_at_52%_75%,rgba(255,255,255,.1),transparent_58%),linear-gradient(145deg,#26354a,#111724_70%)]">
      <span className="absolute left-3 top-3 rounded-full border border-white/10 bg-black/25 px-2.5 py-1 text-[8px] font-black uppercase tracking-[0.16em] text-amber-200">{model.category}</span>
      <svg viewBox="0 0 360 170" className="h-36 w-full drop-shadow-[0_12px_14px_rgba(0,0,0,.5)]" role="presentation">
        <defs>
          <linearGradient id={`tank-${model.id}`} x1="0" x2="1" y1="0" y2="1">
            <stop stopColor={color} />
            <stop offset="1" stopColor={color} stopOpacity=".58" />
          </linearGradient>
          <linearGradient id={`metal-${model.id}`} x1="0" x2="1">
            <stop stopColor="#64748b" />
            <stop offset=".5" stopColor="#e2e8f0" />
            <stop offset="1" stopColor="#475569" />
          </linearGradient>
        </defs>
        <ellipse cx="180" cy="145" rx="128" ry="8" fill="#020617" opacity=".58" />
        <g fill="#0b1018" stroke="#94a3b8" strokeWidth="4">
          <circle cx="92" cy="116" r="37" />
          <circle cx="92" cy="116" r="24" fill="none" stroke="#64748b" strokeWidth="2" />
          <circle cx="270" cy="116" r="37" />
          <circle cx="270" cy="116" r="24" fill="none" stroke="#64748b" strokeWidth="2" />
        </g>
        <g stroke={`url(#metal-${model.id})`} strokeLinecap="round" strokeLinejoin="round" fill="none">
          <path d="M92 116 144 72 187 116 122 116 144 72 214 73 270 116" strokeWidth="7" />
          <path d="m135 69-14-8m0 0 23-4" strokeWidth="4" />
          {isCruiser ? (
            <path d="m182 122 88 2" stroke="#e2e8f0" strokeWidth="7" />
          ) : isPremium || isSports ? (
            <path d="m194 120 44-16 20-8" stroke="#cbd5e1" strokeWidth="7" />
          ) : (
            <path d="m200 120 42-4 18-3" strokeWidth="6" />
          )}
        </g>
        {/* Front Fork */}
        <path d="M238 54 270 116" stroke={forkStroke} strokeWidth="7" strokeLinecap="round" />
        {/* Category Bodywork */}
        <path d="M137 69q18-19 48-13l32 14-14 25q-24 13-54 3l-19-13z" fill={`url(#tank-${model.id})`} stroke="#fff" strokeOpacity=".24" strokeWidth="2" />
        {isSports && (
          <>
            <path d="M212 58 262 66 248 102 198 108z" fill={color} opacity=".9" />
            <path d="M226 42q22-4 34 20l-28 2z" fill="#38bdf8" opacity=".45" />
            <path d="M138 66 96 52l28 22z" fill={color} />
          </>
        )}
        {isAdv && (
          <>
            <path d="M242 58 286 68 254 74z" fill={color} />
            <path d="M234 32 248 58" stroke="#93c5fd" strokeWidth="5" strokeLinecap="round" opacity=".7" />
            <rect x="96" y="72" width="34" height="26" rx="4" fill="#94a3b8" stroke="#e2e8f0" strokeWidth="1.5" />
          </>
        )}
        {isCruiser && (
          <>
            <path d="M108 52v22" stroke="#e2e8f0" strokeWidth="4" strokeLinecap="round" />
            <circle cx="252" cy="64" r="9" fill="#fef3c7" stroke="#e2e8f0" strokeWidth="2" />
          </>
        )}
        <path d="M160 54q15-9 38-3l19 11-2 7-46-5z" fill={isCruiser || isAdv ? '#4a2c18' : '#111827'} stroke="#94a3b8" strokeOpacity=".5" strokeWidth="2" />
        <path d="M176 96h22v24h-28z" fill="#475569" stroke="#cbd5e1" strokeWidth="2" />
      </svg>
      <div className="absolute bottom-2 right-3 text-[8px] font-bold tracking-[0.14em] text-slate-400">3D SHOWROOM MODEL</div>
    </div>
  );
}
