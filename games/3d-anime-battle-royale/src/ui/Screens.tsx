import { useEffect, useMemo, useState } from 'react';
import { CHARACTERS, lookFor } from '../game/data/characters';
import { MODES, GFX_PRESETS, GfxPreset, MatchMode } from '../game/data/config';
import { RARITY_COLOR } from '../game/data/items';
import {
  AMMO_NAMES,
  ATTACHMENTS,
  AttachSlot,
  WEAPONS,
  WeaponCat,
  WeaponInst,
  weaponStats,
} from '../game/data/weapons';
import { CharacterPreview } from '../game/render/CharacterPreview';
import { WeaponPreview } from '../game/render/WeaponPreview';
import { useStore } from '../game/state/store';
import { audio } from '../game/audio/audio';
import { formatTime } from '../game/util';

export function Logo({ size = 'text-7xl' }: { size?: string }) {
  return (
    <div>
      <div className="inline-flex items-center gap-2 rounded-full border border-sky-400/30 bg-sky-500/10 px-3 py-0.5 text-[10px] font-bold tracking-[0.35em] text-sky-300">
        VANTARA ISLAND · v2.0 DAWNWARDEN
      </div>
      <div className={`logo mt-1.5 ${size} leading-none`}>LAST DROP</div>
      <div className="mt-2 text-xs font-extrabold tracking-[0.46em] text-sky-100/80 sm:text-sm">
        50 ENTER. ONE SURVIVES. ORACLE REMEMBERS.
      </div>
      <details className="mt-3 max-w-md text-xs normal-case tracking-normal text-emerald-200"><summary className="cursor-pointer">Oracle Chronicle & Field Manual</summary><p className="mt-2">Oracle’s neutral field medics shelter at the centers of Green Valley and Frost Ridge. Press F within six meters for +35 health, once every sixty seconds. Training medic: (12, 12). The DAWN-9 burst rifle and Dawnwarden outfit carry their colors. The storm does not respect sanctuary — watch your zone timer.</p></details>
    </div>
  );
}

const SHOWCASE_WEAPONS = ['ar01', 'viper', 'longshot', 'phantom', 'titan', 'thunder12'] as const;

export function MainMenu() {
  const { profile, stats, setScreen, startGame } = useStore();
  const ch = CHARACTERS.find((c) => c.id === profile.charId) ?? CHARACTERS[0];
  const look = lookFor(ch.id, profile.skin);
  const [pose, setPose] = useState<'idle' | 'aim' | 'victory'>('idle');
  const [wep, setWep] = useState<string>('ar01');

  useEffect(() => {
    const h = () => {
      audio.init();
      audio.startMusic('menu');
      window.removeEventListener('pointerdown', h);
    };
    window.addEventListener('pointerdown', h);
    return () => window.removeEventListener('pointerdown', h);
  }, []);

  return (
    <div className="absolute inset-0 overflow-y-auto md:overflow-hidden">
      <div className="bgfx" />

      {/* Top player career telemetry bar */}
      <header className="relative z-20 flex flex-wrap items-center justify-between gap-3 px-6 pt-5 sm:px-10">
        <div className="flex items-center gap-3">
          <span
            className="grid h-9 w-9 place-items-center rounded border border-white/25 font-black italic text-sm"
            style={{ background: `${look.accent}33`, borderColor: look.accent }}
          >
            {ch.name.slice(0, 2)}
          </span>
          <div>
            <div className="text-xs font-black tracking-[0.2em] uppercase text-white">
              {profile.name || 'OPERATIVE'}
            </div>
            <div className="text-[10px] tracking-[0.22em] uppercase text-sky-300/80">
              {ch.name} · {ch.skins[profile.skin]?.name}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <div className="hud-glass sk px-3.5 py-1.5">
            <span className="text-white/55 text-[10px] tracking-widest mr-2">WINS</span>
            <b className="text-amber-300 font-black">{stats.wins}</b>
          </div>
          <div className="hud-glass sk px-3.5 py-1.5">
            <span className="text-white/55 text-[10px] tracking-widest mr-2">ELIMS</span>
            <b className="text-rose-300 font-black">{stats.kills}</b>
          </div>
          <div className="hud-glass sk px-3.5 py-1.5">
            <span className="text-white/55 text-[10px] tracking-widest mr-2">MATCHES</span>
            <b className="text-sky-200 font-black">{stats.matches}</b>
          </div>
        </div>
      </header>

      {/* 3D Interactive Hero Showcase */}
      <CharacterPreview
        charId={profile.charId}
        skin={profile.skin}
        pose={pose}
        weaponId={wep}
        armorTier={1}
        className="pointer-events-auto relative h-[46vh] w-full md:absolute md:right-[2vw] md:top-0 md:h-full md:w-[52vw]"
      />

      {/* Left Command Deck */}
      <div className="relative z-20 px-6 pb-8 md:absolute md:left-[5.5vw] md:top-[13vh] md:px-0">
        <div className="anim-slide">
          <Logo size="text-5xl sm:text-7xl" />
        </div>

        <div className="mt-7 flex w-full max-w-[24rem] flex-col gap-3">
          <button className="btn hot" onClick={() => setScreen('lobby')}>
            <span>▶ Drop Into Match</span>
          </button>
          <div className="grid grid-cols-2 gap-3">
            <button className="btn sm" onClick={() => setScreen('select')}>
              <span>★ Fighters</span>
            </button>
            <button className="btn sm" onClick={() => setScreen('armory')}>
              <span>⌖ 3D Armory</span>
            </button>
          </div>
          <button className="btn" onClick={() => startGame('training')}>
            <span>◎ Training Range</span>
          </button>
          <div className="grid grid-cols-2 gap-3">
            <button className="btn sm" onClick={() => setScreen('settings')}>
              <span>⚙ Settings</span>
            </button>
            <button className="btn sm" onClick={() => setScreen('stats')}>
              <span>▤ Career Stats</span>
            </button>
          </div>
        </div>
      </div>

      {/* Right-Bottom Hero Readout & Pose/Weapon Switcher */}
      <div className="relative z-20 hidden md:flex md:flex-col md:items-end right-[5vw] bottom-[7vh] md:absolute gap-2.5">
        <div className="pointer-events-none text-right">
          <div
            className="text-5xl font-black italic tracking-wider"
            style={{ textShadow: '0 4px 0 rgba(0,0,0,.6)' }}
          >
            {ch.name}
          </div>
          <div className="text-xs font-extrabold tracking-[0.28em] text-sky-300">
            {ch.title.toUpperCase()}
          </div>
          <div className="mt-0.5 text-[11px] text-white/60">
            {ch.skins[profile.skin]?.name} · Drag model to rotate 360°
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          {(['idle', 'aim', 'victory'] as const).map((p) => (
            <button
              key={p}
              onClick={() => setPose(p)}
              className={`px-2.5 py-1 text-[10px] font-bold tracking-widest uppercase border transition ${
                pose === p
                  ? 'border-sky-300 bg-sky-500/30 text-white'
                  : 'border-white/15 bg-black/45 text-white/65 hover:border-white/45'
              }`}
            >
              {p}
            </button>
          ))}
          <span className="mx-1 h-4 w-px bg-white/15" />
          {SHOWCASE_WEAPONS.slice(0, 4).map((id) => (
            <button
              key={id}
              onClick={() => setWep(id)}
              className={`px-2 py-1 text-[10px] font-bold tracking-wider uppercase border transition ${
                wep === id
                  ? 'border-amber-300 bg-amber-500/25 text-amber-100'
                  : 'border-white/15 bg-black/45 text-white/60 hover:border-white/45'
              }`}
            >
              {WEAPONS[id].name}
            </button>
          ))}
        </div>
      </div>

      <div className="pointer-events-none hidden lg:block absolute left-[5.5vw] bottom-4 text-[10px] tracking-[0.16em] uppercase text-white/45">
        WASD Move · Mouse Aim · LMB Fire · RMB ADS · Space Jump · Shift Sprint · C Crouch · Z Prone · R Reload · F Pickup · G Grenade · TAB Loadout · M Map
      </div>
    </div>
  );
}

export function CharacterSelect() {
  const { profile, setProfile, setScreen } = useStore();
  const ch = CHARACTERS.find((c) => c.id === profile.charId) ?? CHARACTERS[0];
  const [pose, setPose] = useState<'idle' | 'aim' | 'victory'>('aim');
  const [weaponId, setWeaponId] = useState<string>('ar01');
  const [gearTier, setGearTier] = useState<number>(1);

  return (
    <div className="absolute inset-0 overflow-y-auto lg:overflow-hidden">
      <div className="bgfx" />

      <div className="relative z-20 flex items-center justify-between px-8 pt-6">
        <div>
          <div className="logo text-3xl sm:text-4xl">SELECT OPERATIVE</div>
          <div className="text-[11px] tracking-[0.32em] text-white/55 mt-0.5">
            DRAG MODEL TO ROTATE 360° · COSMETIC LOADOUTS
          </div>
        </div>
        <button className="btn sm" onClick={() => setScreen('menu')}>
          <span>← Menu</span>
        </button>
      </div>

      {/* Left Fighter Roster */}
      <div className="relative z-20 mx-8 mt-5 flex flex-col gap-2.5 lg:absolute lg:left-8 lg:top-24 lg:mx-0 lg:mt-0 lg:w-72">
        {CHARACTERS.map((c) => {
          const active = c.id === profile.charId;
          return (
            <button
              key={c.id}
              onClick={() => setProfile({ charId: c.id, skin: 0 })}
              className={`sk relative overflow-hidden text-left border-2 p-3.5 transition ${
                active
                  ? 'border-sky-300 bg-sky-500/25 shadow-[0_0_24px_rgba(56,189,248,0.3)]'
                  : 'border-white/15 bg-black/45 hover:border-white/45'
              }`}
            >
              <div className="flex items-center gap-3">
                <span
                  className="h-9 w-2 rounded-sm shrink-0"
                  style={{ background: c.look.accent }}
                />
                <div>
                  <div className="text-xl font-black italic tracking-wider">{c.name}</div>
                  <div className="text-[11px] tracking-wider uppercase text-white/70">
                    {c.title}
                  </div>
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Center 3D Studio Stage */}
      <div className="relative h-[52vh] w-full lg:absolute lg:left-[23vw] lg:top-0 lg:h-full lg:w-[44vw]">
        <CharacterPreview
          charId={profile.charId}
          skin={profile.skin}
          pose={pose}
          weaponId={weaponId}
          armorTier={gearTier}
          helmetTier={gearTier >= 2 ? gearTier : 0}
          className="h-full w-full"
        />
        {/* Stage bottom toolbar */}
        <div className="absolute inset-x-0 bottom-5 z-20 flex flex-wrap items-center justify-center gap-1.5 px-4">
          {(['idle', 'aim', 'victory'] as const).map((p) => (
            <button
              key={p}
              onClick={() => setPose(p)}
              className={`px-2.5 py-1 text-[10px] font-bold tracking-widest uppercase border ${
                pose === p
                  ? 'border-sky-300 bg-sky-500/30 text-white'
                  : 'border-white/20 bg-black/60 text-white/65'
              }`}
            >
              {p}
            </button>
          ))}
          <span className="mx-1 h-4 w-px bg-white/20" />
          {[
            { t: 0, l: 'No Gear' },
            { t: 1, l: 'Vest L1' },
            { t: 2, l: 'Tac L2' },
            { t: 3, l: 'Elite L3' },
          ].map((g) => (
            <button
              key={g.t}
              onClick={() => setGearTier(g.t)}
              className={`px-2.5 py-1 text-[10px] font-bold tracking-wider uppercase border ${
                gearTier === g.t
                  ? 'border-violet-300 bg-violet-500/30 text-white'
                  : 'border-white/20 bg-black/60 text-white/65'
              }`}
            >
              {g.l}
            </button>
          ))}
        </div>
      </div>

      {/* Right Fighter Dossier */}
      <div className="relative z-20 mx-8 my-6 panel p-5 anim-pop lg:absolute lg:right-8 lg:top-24 lg:mx-0 lg:my-0 lg:w-[25rem]">
        <div className="flex items-baseline justify-between gap-2">
          <div className="text-4xl font-black italic">{ch.name}</div>
          <span className="chip">{ch.look.hairStyle} style</span>
        </div>
        <div className="text-sky-300 font-bold tracking-[0.22em] text-xs mt-0.5">
          {ch.title.toUpperCase()}
        </div>
        <p className="mt-3 text-sm leading-relaxed text-white/85">{ch.desc}</p>
        <p className="mt-2 text-xs text-pink-300 italic">“{ch.personality}”</p>

        <div className="mt-4 text-[10px] font-bold tracking-[0.25em] text-white/60">
          OUTFIT COLORWAYS
        </div>
        <div className="mt-2 flex flex-col gap-2">
          {ch.skins.map((s, i) => {
            const lk = lookFor(ch.id, i);
            return (
              <button
                key={s.name}
                onClick={() => setProfile({ skin: i })}
                className={`flex items-center justify-between px-3 py-2 border transition ${
                  profile.skin === i
                    ? 'border-sky-300 bg-sky-500/20'
                    : 'border-white/15 bg-black/30 hover:border-white/45'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <span className="flex overflow-hidden rounded border border-white/30">
                    <i className="h-3.5 w-3.5" style={{ background: lk.top }} />
                    <i className="h-3.5 w-3.5" style={{ background: lk.accent }} />
                    <i className="h-3.5 w-3.5" style={{ background: lk.hair }} />
                  </span>
                  <span className="font-bold text-sm">{s.name}</span>
                </span>
                <span className="chip">{i === 0 ? 'Default' : 'Unlocked'}</span>
              </button>
            );
          })}
        </div>

        <div className="mt-4 text-[10px] font-bold tracking-[0.25em] text-white/60">
          SHOWCASE WEAPON
        </div>
        <div className="mt-1.5 grid grid-cols-3 gap-1.5">
          {SHOWCASE_WEAPONS.map((id) => (
            <button
              key={id}
              onClick={() => setWeaponId(id)}
              className={`px-2 py-1 text-[11px] font-bold border truncate ${
                weaponId === id
                  ? 'border-amber-300 bg-amber-500/20 text-amber-100'
                  : 'border-white/15 bg-black/30 text-white/70 hover:border-white/40'
              }`}
            >
              {WEAPONS[id].name}
            </button>
          ))}
        </div>

        <div className="mt-5 flex flex-wrap gap-3">
          <button className="btn hot sm flex-1" onClick={() => setScreen('lobby')}>
            <span>▶ Deploy Fighter</span>
          </button>
          <button className="btn sm" onClick={() => setScreen('menu')}>
            <span>✔ Save</span>
          </button>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------ 3D WEAPON ARMORY ------------------------------ */
const CAT_FILTERS: ('ALL' | WeaponCat)[] = ['ALL', 'AR', 'SMG', 'SNIPER', 'SHOTGUN', 'LMG', 'PISTOL'];

function StatBar({
  label,
  val,
  pct,
  color = '#38bdf8',
}: {
  label: string;
  val: string;
  pct: number;
  color?: string;
}) {
  return (
    <div>
      <div className="flex justify-between text-[11px] mb-1">
        <span className="tracking-[0.2em] text-white/60 font-semibold">{label}</span>
        <span className="font-black text-white">{val}</span>
      </div>
      <div className="h-2 bg-black/55 border border-white/15 overflow-hidden">
        <div
          className="h-full transition-all duration-200"
          style={{ width: `${Math.max(4, Math.min(100, pct))}%`, background: color }}
        />
      </div>
    </div>
  );
}

export function ArmoryScreen() {
  const { setScreen, startGame } = useStore();
  const [cat, setCat] = useState<'ALL' | WeaponCat>('ALL');
  const [selectedId, setSelectedId] = useState<string>('ar01');
  const [att, setAtt] = useState<WeaponInst['att']>({});

  const weaponList = useMemo(
    () => Object.values(WEAPONS).filter((w) => cat === 'ALL' || w.cat === cat),
    [cat],
  );

  const def = WEAPONS[selectedId] ?? WEAPONS.ar01;
  const inst: WeaponInst = useMemo(
    () => ({ id: def.id, mag: def.mag, att }),
    [def.id, def.mag, att],
  );
  const stats = useMemo(() => weaponStats(inst), [inst]);
  const dps = Math.round(def.dmg * def.pellets * (def.rpm / 60));

  const selectWeapon = (id: string) => {
    setSelectedId(id);
    // Keep only attachments compatible with the newly selected weapon class
    const nextDef = WEAPONS[id];
    const nextAtt: WeaponInst['att'] = {};
    for (const slot of ['sight', 'muzzle', 'grip', 'mag'] as AttachSlot[]) {
      const aid = att[slot];
      if (!aid) continue;
      const adef = ATTACHMENTS[aid];
      if (!adef.cats || adef.cats.includes(nextDef.cat)) nextAtt[slot] = aid;
    }
    setAtt(nextAtt);
  };

  const toggleAttachment = (aid: string) => {
    const adef = ATTACHMENTS[aid];
    setAtt((prev) => ({
      ...prev,
      [adef.slot]: prev[adef.slot] === aid ? undefined : aid,
    }));
  };

  return (
    <div className="absolute inset-0 flex flex-col overflow-y-auto lg:overflow-hidden">
      <div className="bgfx" />

      {/* Top Header */}
      <header className="relative z-20 flex flex-wrap items-center justify-between gap-3 px-6 pt-5 sm:px-8">
        <div>
          <div className="logo text-3xl sm:text-4xl">3D WEAPON ARMORY</div>
          <div className="text-[11px] tracking-[0.3em] text-white/60 mt-0.5">
            INSPECT BALLISTICS, RAILS, RECEIVERS & LIVE 3D ATTACHMENTS
          </div>
        </div>
        <div className="flex gap-3">
          <button className="btn hot sm" onClick={() => startGame('training')}>
            <span>◎ Test in Firing Range</span>
          </button>
          <button className="btn sm" onClick={() => setScreen('menu')}>
            <span>← Back</span>
          </button>
        </div>
      </header>

      {/* Class Filter Chips */}
      <div className="relative z-20 flex flex-wrap gap-1.5 px-6 pt-4 sm:px-8">
        {CAT_FILTERS.map((c) => (
          <button
            key={c}
            onClick={() => setCat(c)}
            className={`px-3 py-1 text-xs font-extrabold tracking-widest border transition ${
              cat === c
                ? 'border-sky-300 bg-sky-500/30 text-white'
                : 'border-white/15 bg-black/45 text-white/65 hover:border-white/45'
            }`}
          >
            {c}
          </button>
        ))}
      </div>

      {/* Main 3-Column Armory Layout */}
      <div className="relative z-20 grid flex-1 grid-cols-1 gap-5 p-6 sm:px-8 lg:min-h-0 lg:grid-cols-12">
        {/* Column 1: Weapon Roster */}
        <div className="flex flex-col gap-2 overflow-y-auto pr-1 lg:col-span-3">
          {weaponList.map((w) => {
            const active = w.id === def.id;
            const rCol = RARITY_COLOR[w.rarity];
            return (
              <button
                key={w.id}
                onClick={() => selectWeapon(w.id)}
                className={`flex items-center justify-between border-l-4 px-3.5 py-2.5 text-left transition ${
                  active
                    ? 'bg-sky-500/20 border-sky-300 shadow-[0_0_20px_rgba(56,189,248,0.22)]'
                    : 'bg-black/45 hover:bg-white/10'
                }`}
                style={{ borderLeftColor: active ? '#7dd3fc' : rCol }}
              >
                <div>
                  <div className="font-black italic text-base tracking-wider">{w.name}</div>
                  <div className="text-[10px] tracking-[0.22em] text-white/55 uppercase">
                    {w.cat} · {w.mode} · {AMMO_NAMES[w.ammo]}
                  </div>
                </div>
                <span
                  className="text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 border"
                  style={{ color: rCol, borderColor: `${rCol}66`, background: `${rCol}18` }}
                >
                  {w.rarity}
                </span>
              </button>
            );
          })}
        </div>

        {/* Column 2: Interactive 360° 3D Weapon Stage + Attachment Workbench */}
        <div className="panel flex flex-col justify-between p-4 lg:col-span-5">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <span
                  className="text-2xl sm:text-3xl font-black italic tracking-wider"
                  style={{ color: RARITY_COLOR[def.rarity] }}
                >
                  {def.name}
                </span>
                {stats.suppress && <span className="chip">Suppressed</span>}
              </div>
              <div className="text-[11px] tracking-[0.22em] text-white/60 uppercase">
                {def.cat} CLASS · {def.mode.toUpperCase()} ACTION · {AMMO_NAMES[def.ammo]}
              </div>
            </div>
            {Object.values(att).some(Boolean) && (
              <button
                onClick={() => setAtt({})}
                className="px-2.5 py-1 text-[10px] font-bold tracking-widest uppercase border border-rose-400/50 text-rose-200 hover:bg-rose-500/20"
              >
                Strip Mods
              </button>
            )}
          </div>

          <WeaponPreview inst={inst} className="my-2 h-60 w-full sm:h-72 lg:flex-1" />

          {/* Live Attachment Workbench */}
          <div className="border-t border-white/15 pt-3">
            <div className="text-[10px] font-bold tracking-[0.25em] text-sky-300 mb-2">
              LIVE ATTACHMENT WORKBENCH (CLICK TO MOUNT ON 3D MODEL)
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
              {Object.values(ATTACHMENTS).map((a) => {
                const compatible = !a.cats || a.cats.includes(def.cat);
                const active = att[a.slot] === a.id;
                return (
                  <button
                    key={a.id}
                    disabled={!compatible}
                    onClick={() => toggleAttachment(a.id)}
                    className={`px-2 py-1.5 text-left border text-[11px] transition disabled:opacity-25 ${
                      active
                        ? 'border-amber-300 bg-amber-500/25 text-white'
                        : 'border-white/15 bg-black/40 text-white/75 hover:border-sky-300/60'
                    }`}
                  >
                    <div className="text-[9px] tracking-widest uppercase text-white/45">
                      {a.slot}
                    </div>
                    <div className="font-bold truncate">
                      {a.name.replace(' Sight', '').replace('Recoil ', '').replace(' Magazine', ' Mag')}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Column 3: Ballistic Telemetry & Specs */}
        <div className="panel flex flex-col justify-between p-5 space-y-4 lg:col-span-4">
          <div>
            <div className="text-xs font-black tracking-[0.26em] text-sky-300 mb-3">
              BALLISTIC PERFORMANCE
            </div>
            <div className="space-y-3">
              <StatBar
                label="DAMAGE PER SHOT"
                val={def.pellets > 1 ? `${def.dmg} × ${def.pellets} (${def.dmg * def.pellets})` : `${def.dmg}`}
                pct={((def.dmg * def.pellets) / 110) * 100}
                color="#f43f5e"
              />
              <StatBar
                label="THEORETICAL DPS"
                val={`${dps} / sec`}
                pct={(dps / 260) * 100}
                color="#fb923c"
              />
              <StatBar
                label="FIRE RATE"
                val={`${def.rpm} RPM`}
                pct={(def.rpm / 1050) * 100}
                color="#fbbf24"
              />
              <StatBar
                label="EFFECTIVE RANGE"
                val={`${def.range} m`}
                pct={(def.range / 380) * 100}
                color="#38bdf8"
              />
              <StatBar
                label="RECOIL STABILITY"
                val={`${Math.max(10, Math.round(100 - stats.recoil * 26))}%`}
                pct={100 - stats.recoil * 26}
                color="#4ade80"
              />
              <StatBar
                label="HIP ACCURACY"
                val={`${Math.max(15, Math.round(100 - stats.spread * 900))}%`}
                pct={100 - stats.spread * 900}
                color="#a78bfa"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5 border-t border-white/15 pt-3 text-xs">
            <div className="bg-black/35 border border-white/10 p-2.5">
              <div className="text-[10px] tracking-widest text-white/50">MAGAZINE</div>
              <div className="text-lg font-black text-sky-200">{stats.magSize} rds</div>
            </div>
            <div className="bg-black/35 border border-white/10 p-2.5">
              <div className="text-[10px] tracking-widest text-white/50">HEADSHOT MULT</div>
              <div className="text-lg font-black text-amber-300">{def.hs}× CRIT</div>
            </div>
            <div className="bg-black/35 border border-white/10 p-2.5">
              <div className="text-[10px] tracking-widest text-white/50">RELOAD TIME</div>
              <div className="text-lg font-black text-white">
                {def.reloadEach ? `${def.reloadEach}s / shell` : `${def.reload}s`}
              </div>
            </div>
            <div className="bg-black/35 border border-white/10 p-2.5">
              <div className="text-[10px] tracking-widest text-white/50">OPTIC ZOOM</div>
              <div className="text-lg font-black text-violet-300">{stats.zoom.toFixed(2)}×</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function Lobby() {
  const { profile, setProfile, setScreen, startGame } = useStore();
  const ch = CHARACTERS.find((c) => c.id === profile.charId) ?? CHARACTERS[0];
  const [seedTxt, setSeedTxt] = useState(profile.seed ? String(profile.seed) : '');

  return (
    <div className="absolute inset-0 overflow-y-auto lg:overflow-hidden">
      <div className="bgfx" />
      <div className="relative z-20 flex items-center justify-between px-8 pt-6">
        <div>
          <div className="logo text-4xl">DEPLOYMENT BRIEFING</div>
          <div className="text-xs tracking-[0.38em] text-white/60 mt-1">
            VANTARA ISLAND · 50 COMBATANTS · SOLO DROP
          </div>
        </div>
        <button className="btn sm" onClick={() => setScreen('menu')}>
          <span>← Menu</span>
        </button>
      </div>

      <CharacterPreview
        charId={profile.charId}
        skin={profile.skin}
        armorTier={2}
        helmetTier={2}
        className="relative h-[44vh] w-full lg:absolute lg:left-[2vw] lg:top-[11vh] lg:h-[82vh] lg:w-[36vw]"
        pose="idle"
      />

      <div className="relative z-20 mx-8 my-6 flex flex-col gap-4 lg:absolute lg:left-[38vw] lg:top-[15vh] lg:mx-0 lg:my-0 lg:w-[36rem]">
        <div className="panel p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex-1 min-w-[14rem]">
            <div className="text-[10px] font-bold tracking-[0.25em] text-sky-300">
              ACTIVE OPERATIVE & CALLSIGN
            </div>
            <div className="text-2xl font-black italic mt-0.5">
              {ch.name}{' '}
              <span className="text-sm text-sky-200/80 not-italic font-semibold">
                · {ch.skins[profile.skin]?.name}
              </span>
            </div>
            <input
              value={profile.name}
              maxLength={14}
              onChange={(e) => setProfile({ name: e.target.value })}
              className="mt-2 w-full bg-black/45 border border-white/20 px-3 py-1.5 text-sm font-bold tracking-wider outline-none focus:border-sky-300"
              placeholder="Enter Callsign"
            />
          </div>
          <button className="btn sm" onClick={() => setScreen('select')}>
            <span>Swap Fighter</span>
          </button>
        </div>

        <div className="panel p-4">
          <div className="text-[10px] font-bold tracking-[0.25em] text-sky-300 mb-2.5">
            SELECT OPERATION MODE
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {(Object.keys(MODES) as MatchMode[]).map((m) => (
              <button
                key={m}
                onClick={() => setProfile({ mode: m })}
                className={`p-3.5 text-left border-2 transition ${
                  profile.mode === m
                    ? 'border-amber-300 bg-amber-500/18 shadow-[0_0_24px_rgba(251,191,36,0.2)]'
                    : 'border-white/15 bg-black/35 hover:border-white/40'
                }`}
              >
                <div className="font-black italic text-lg">{MODES[m].name}</div>
                <div className="text-xs text-white/70 mt-0.5">{MODES[m].desc}</div>
              </button>
            ))}
          </div>

          <div className="mt-3.5 flex flex-wrap items-center gap-2.5 text-xs">
            <span className="text-white/60 tracking-widest font-bold text-[10px]">ISLAND SEED</span>
            <input
              value={seedTxt}
              onChange={(e) => {
                const clean = e.target.value.replace(/\D/g, '');
                setSeedTxt(clean);
                setProfile({ seed: parseInt(clean || '0', 10) });
              }}
              placeholder="Random seed"
              className="bg-black/45 border border-white/20 px-2.5 py-1 w-36 outline-none focus:border-sky-300"
            />
            <span className="text-white/45 text-[11px]">
              Identical seed reproduces loot, flight path &amp; zones
            </span>
          </div>
        </div>

        <div className="panel p-4 flex items-center justify-between">
          <div>
            <div className="text-[10px] font-bold tracking-[0.25em] text-emerald-300">
              ● TRANSPORT AIRCRAFT READY
            </div>
            <div className="font-bold text-sm mt-0.5">
              1 Player + {MODES[profile.mode].bots} Tactical AI Combatants
            </div>
          </div>
          <span className="chip">60 FPS Cel-Shaded</span>
        </div>

        <div className="flex flex-wrap gap-3 pt-1">
          <button className="btn hot flex-1" onClick={() => startGame(profile.mode)}>
            <span>▶ Launch Drop</span>
          </button>
          <button className="btn" onClick={() => setScreen('armory')}>
            <span>⌖ Armory</span>
          </button>
        </div>
      </div>
    </div>
  );
}

export function Loading() {
  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center">
      <div className="bgfx" />
      <div className="relative z-10 text-center px-6">
        <Logo size="text-5xl sm:text-6xl" />
        <div
          className="mt-10 mx-auto w-12 h-12 border-4 border-sky-300 border-t-transparent rounded-full"
          style={{ animation: 'spin 0.85s linear infinite' }}
        />
        <div className="mt-4 text-xs sm:text-sm font-bold tracking-[0.38em] text-sky-100/85">
          PREPARING VANTARA ISLAND &amp; AIRCRAFT ROUTE…
        </div>
      </div>
    </div>
  );
}

function Slider({
  label,
  value,
  min,
  max,
  step,
  onChange,
  fmt,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (v: number) => void;
  fmt?: (v: number) => string;
}) {
  return (
    <label className="block">
      <div className="flex justify-between text-xs tracking-widest text-white/75 mb-1">
        <span>{label}</span>
        <span className="font-bold text-sky-200">{fmt ? fmt(value) : value}</span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(parseFloat(e.target.value))}
      />
    </label>
  );
}

export function SettingsPanel({ compact = false }: { compact?: boolean }) {
  const { settings, setSettings, setGfx, setGfxPreset } = useStore();
  const g = settings.gfx;
  return (
    <div className={`grid ${compact ? 'grid-cols-1' : 'grid-cols-1 md:grid-cols-2'} gap-x-10 gap-y-5`}>
      <div className="space-y-4">
        <div className="text-sky-300 font-black tracking-widest text-xs">CONTROLS &amp; AUDIO</div>
        <Slider
          label="AIM SENSITIVITY"
          value={settings.sens}
          min={0.2}
          max={3}
          step={0.05}
          onChange={(v) => setSettings({ sens: v })}
          fmt={(v) => v.toFixed(2)}
        />
        <Slider
          label="MUSIC VOLUME"
          value={settings.music}
          min={0}
          max={1}
          step={0.05}
          onChange={(v) => setSettings({ music: v })}
          fmt={(v) => Math.round(v * 100) + '%'}
        />
        <Slider
          label="SOUND EFFECTS VOLUME"
          value={settings.sfx}
          min={0}
          max={1}
          step={0.05}
          onChange={(v) => setSettings({ sfx: v })}
          fmt={(v) => Math.round(v * 100) + '%'}
        />
        <label className="flex items-center gap-3 text-sm cursor-pointer">
          <input
            type="checkbox"
            checked={settings.autoPickup}
            onChange={(e) => setSettings({ autoPickup: e.target.checked })}
          />
          Auto-pickup compatible ammo, medical supplies &amp; throwables
        </label>
      </div>
      <div className="space-y-4">
        <div className="text-sky-300 font-black tracking-widest text-xs">
          GRAPHICS QUALITY <span className="text-emerald-300/80 text-[10px]">(UPDATES LIVE)</span>
        </div>
        <div className="flex gap-2">
          {(['low', 'medium', 'high'] as GfxPreset[]).map((p) => (
            <button
              key={p}
              onClick={() => setGfxPreset(p)}
              className={`flex-1 py-2 text-xs font-bold tracking-widest border transition ${
                g.preset === p
                  ? 'border-sky-300 bg-sky-500/25 text-white'
                  : 'border-white/20 hover:border-white/50 text-white/70'
              }`}
            >
              {p.toUpperCase()}
            </button>
          ))}
        </div>
        <Slider
          label="RESOLUTION SCALE"
          value={g.resolution}
          min={0.5}
          max={1}
          step={0.05}
          onChange={(v) => setGfx({ resolution: v })}
          fmt={(v) => Math.round(v * 100) + '%'}
        />
        <Slider
          label="VIEW DISTANCE"
          value={g.viewDist}
          min={250}
          max={800}
          step={50}
          onChange={(v) => setGfx({ viewDist: v })}
          fmt={(v) => v + ' m'}
        />
        <Slider
          label="EFFECTS DENSITY"
          value={g.effects}
          min={0.3}
          max={1}
          step={0.1}
          onChange={(v) => setGfx({ effects: v })}
          fmt={(v) => Math.round(v * 100) + '%'}
        />
        <label className="flex items-center gap-3 text-sm cursor-pointer">
          <input
            type="checkbox"
            checked={g.shadows}
            onChange={(e) => setGfx({ shadows: e.target.checked })}
          />
          Dynamic Sun Shadows
        </label>
        <div className="text-[11px] text-white/45">
          Presets ({Object.values(GFX_PRESETS).map((p) => p.preset).join(' / ')}) apply immediately in-match.
        </div>
      </div>
    </div>
  );
}

export function SettingsScreen() {
  const setScreen = useStore((s) => s.setScreen);
  return (
    <div className="absolute inset-0 overflow-y-auto">
      <div className="bgfx" />
      <div className="relative z-20 mx-auto max-w-5xl px-6 py-8">
        <div className="flex items-center justify-between">
          <div className="logo text-4xl">SETTINGS</div>
          <button className="btn sm" onClick={() => setScreen('menu')}>
            <span>← Back</span>
          </button>
        </div>
        <div className="mt-6 panel p-6 sm:p-8 anim-pop">
          <SettingsPanel />
        </div>
      </div>
    </div>
  );
}

export function StatsScreen() {
  const { stats, setScreen, resetStats } = useStore();
  const winRate = stats.matches > 0 ? Math.round((stats.wins / stats.matches) * 100) + '%' : '0%';
  const kd = stats.matches > 0 ? (stats.kills / Math.max(1, stats.matches - stats.wins)).toFixed(2) : '0.00';
  const cards: [string, string][] = [
    ['MATCHES PLAYED', String(stats.matches)],
    ['VICTORIES', `${stats.wins} (${winRate})`],
    ['ELIMINATIONS', `${stats.kills} (${kd} K/D)`],
    ['TOTAL DAMAGE', Math.round(stats.damage).toLocaleString()],
    ['HEADSHOTS', String(stats.headshots)],
    ['SURVIVAL TIME', formatTime(stats.survival)],
    ['BEST PLACEMENT', stats.bestPlacement ? '#' + stats.bestPlacement : '—'],
    ['DISTANCE TRAVELED', (stats.distance / 1000).toFixed(2) + ' km'],
  ];
  const ws = Object.entries(stats.weaponShots).sort((a, b) => b[1] - a[1]);
  const max = ws[0]?.[1] || 1;

  return (
    <div className="absolute inset-0 overflow-y-auto">
      <div className="bgfx" />
      <div className="relative z-20 mx-auto max-w-6xl px-6 py-8 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="logo text-4xl">CAREER RECORD</div>
          <div className="flex gap-3">
            <button
              className="btn sm"
              onClick={() => {
                if (confirm('Reset all saved statistics?')) resetStats();
              }}
            >
              <span>Reset Stats</span>
            </button>
            <button className="btn sm" onClick={() => setScreen('menu')}>
              <span>← Back</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {cards.map(([k, v]) => (
            <div key={k} className="panel p-4 anim-pop">
              <div className="text-[10px] font-bold tracking-[0.26em] text-white/55">{k}</div>
              <div className="mt-1 text-2xl sm:text-3xl font-black italic text-sky-200">{v}</div>
            </div>
          ))}
        </div>

        <div className="panel p-5">
          <div className="text-xs font-black tracking-[0.26em] text-sky-300 mb-3">
            WEAPON USAGE TELEMETRY (ROUNDS FIRED)
          </div>
          {ws.length === 0 && (
            <div className="text-white/45 text-sm">
              Complete a match or firing-range session to log weapon telemetry.
            </div>
          )}
          <div className="space-y-2.5">
            {ws.slice(0, 9).map(([id, n]) => (
              <div key={id} className="flex items-center gap-3 text-sm">
                <div className="w-32 font-black italic">{WEAPONS[id]?.name ?? id}</div>
                <div className="flex-1 h-3 bg-black/55 border border-white/15">
                  <div
                    className="h-full bg-gradient-to-r from-sky-400 via-violet-400 to-pink-400"
                    style={{ width: `${(n / max) * 100}%` }}
                  />
                </div>
                <div className="w-16 text-right font-bold text-sky-100">{n}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
