import { useEffect, useRef, useState } from 'react';
import { current, useStore } from '../game/state/store';
import { ATTACHMENTS, WEAPONS, AMMO_NAMES } from '../game/data/weapons';
import { ARMOR_TIERS, HELMET_TIERS, ITEMS, RARITY_COLOR } from '../game/data/items';
import { CharacterPreview } from '../game/render/CharacterPreview';
import { WeaponPreview } from '../game/render/WeaponPreview';
import { CHARACTERS } from '../game/data/characters';
import { angDiff, formatTime } from '../game/util';
import { SettingsPanel } from './Screens';
import { MAP_PX } from '../game/world/terrain';

const Bar = ({
  v,
  max,
  color,
  h = 'h-3',
}: {
  v: number;
  max: number;
  color: string;
  h?: string;
}) => (
  <div className={`${h} bg-black/60 border border-white/20 overflow-hidden`}>
    <div
      className="h-full transition-all duration-150"
      style={{ width: `${Math.max(0, Math.min(100, (v / max) * 100))}%`, background: color }}
    />
  </div>
);

/* ------------------------------ MINIMAP ------------------------------ */
export function Minimap({ size = 204 }: { size?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const id = setInterval(() => {
      const g = current.game,
        cv = ref.current;
      if (!g || !cv || !g.world.mapCanvas) return;
      const ctx = cv.getContext('2d')!;
      const f = g.pose?.subject ?? g.player;
      const k = size / 300;
      const w = g.world;
      ctx.clearRect(0, 0, size, size);
      ctx.save();
      ctx.beginPath();
      ctx.arc(size / 2, size / 2, size / 2 - 2, 0, Math.PI * 2);
      ctx.clip();
      ctx.fillStyle = '#123e66';
      ctx.fillRect(0, 0, size, size);
      ctx.translate(size / 2, size / 2);
      const rot = f.yaw - Math.PI;
      ctx.rotate(rot);
      ctx.scale(k, k);
      ctx.translate(-f.pos.x, -f.pos.z);
      ctx.drawImage(w.mapCanvas!, -w.half, -w.half, w.size, w.size);
      const z = g.zone;
      if (g.mode === 'match') {
        ctx.lineWidth = 3 / k;
        ctx.strokeStyle = '#38bdf8';
        ctx.beginPath();
        ctx.arc(z.cx, z.cz, z.r, 0, 7);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(255,255,255,0.9)';
        ctx.lineWidth = 2 / k;
        ctx.beginPath();
        const tr = z.state === 'shrink' ? z.toR : z.nextR;
        ctx.arc(
          z.state === 'shrink' ? z.toCx : z.nextCx,
          z.state === 'shrink' ? z.toCz : z.nextCz,
          tr,
          0,
          7,
        );
        ctx.stroke();
        for (const p of g.pings) {
          const a = g.time - p.t;
          if (a < 3.5) {
            ctx.fillStyle = `rgba(244,63,94,${1 - a / 3.5})`;
            ctx.beginPath();
            ctx.arc(p.x, p.z, 8 + a * 6, 0, 7);
            ctx.fill();
          }
        }
      }
      for (const d of w.districts) {
        ctx.save();
        ctx.translate(d.x, d.z);
        ctx.rotate(-rot);
        ctx.scale(1 / k, 1 / k);
        ctx.font = 'bold 10px sans-serif';
        ctx.textAlign = 'center';
        ctx.lineWidth = 3;
        ctx.strokeStyle = 'rgba(0,0,0,0.75)';
        ctx.fillStyle = '#fff';
        ctx.strokeText(d.name, 0, 0);
        ctx.fillText(d.name, 0, 0);
        ctx.restore();
      }
      const mk = (m: [number, number] | null, col: string) => {
        if (!m) return;
        ctx.save();
        ctx.translate(m[0], m[1]);
        ctx.rotate(-rot);
        ctx.scale(1 / k, 1 / k);
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.moveTo(0, -9);
        ctx.lineTo(6, 0);
        ctx.lineTo(0, 9);
        ctx.lineTo(-6, 0);
        ctx.fill();
        ctx.restore();
      };
      mk(g.navMarker, '#fde047');
      mk(g.landingMarker, '#22d3ee');
      ctx.restore();
      // Outer tactical bezel
      ctx.strokeStyle = 'rgba(125,211,252,0.75)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(size / 2, size / 2, size / 2 - 2, 0, Math.PI * 2);
      ctx.stroke();
      // Center player chevron
      ctx.fillStyle = '#fff';
      ctx.strokeStyle = '#000';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(size / 2, size / 2 - 9);
      ctx.lineTo(size / 2 + 6, size / 2 + 7);
      ctx.lineTo(size / 2, size / 2 + 3);
      ctx.lineTo(size / 2 - 6, size / 2 + 7);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.font = 'bold 11px sans-serif';
      ctx.textAlign = 'center';
      ctx.save();
      ctx.translate(size / 2, size / 2);
      ctx.rotate(rot + Math.PI);
      ctx.fillStyle = '#fb7185';
      ctx.fillText('N', 0, -size / 2 + 14);
      ctx.restore();
    }, 50);
    return () => clearInterval(id);
  }, [size]);
  return (
    <canvas
      ref={ref}
      width={size}
      height={size}
      className="rounded-full shadow-[0_0_28px_rgba(56,189,248,0.42)]"
    />
  );
}

/* ------------------------------ WORLD MAP ------------------------------ */
export function WorldMap() {
  const ref = useRef<HTMLCanvasElement>(null);
  const setOverlay = useStore((s) => s.setOverlay);
  const S = Math.max(
    180,
    Math.min(
      window.innerHeight - 90,
      window.innerWidth < 760 ? window.innerWidth - 32 : window.innerWidth - 360,
    ),
  );
  useEffect(() => {
    const draw = () => {
      const g = current.game,
        cv = ref.current;
      if (!g || !cv || !g.world.mapCanvas) return;
      const ctx = cv.getContext('2d')!,
        w = g.world,
        k = S / w.size;
      ctx.clearRect(0, 0, S, S);
      ctx.drawImage(w.mapCanvas!, 0, 0, S, S);
      const X = (x: number) => (x + w.half) * k,
        Y = (z: number) => (z + w.half) * k;
      const z = g.zone;
      if (g.mode === 'match') {
        ctx.lineWidth = 4;
        ctx.strokeStyle = '#38bdf8';
        ctx.beginPath();
        ctx.arc(X(z.cx), Y(z.cz), z.r * k, 0, 7);
        ctx.stroke();
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 2;
        ctx.beginPath();
        const tr = z.state === 'shrink' ? z.toR : z.nextR;
        ctx.arc(
          X(z.state === 'shrink' ? z.toCx : z.nextCx),
          Y(z.state === 'shrink' ? z.toCz : z.nextCz),
          tr * k,
          0,
          7,
        );
        ctx.stroke();
        if (g.plane.active) {
          ctx.strokeStyle = 'rgba(255,255,255,0.85)';
          ctx.setLineDash([10, 8]);
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(X(g.plane.start.x), Y(g.plane.start.z));
          ctx.lineTo(X(g.plane.end.x), Y(g.plane.end.z));
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.fillStyle = '#fff';
          ctx.font = '22px sans-serif';
          ctx.fillText('✈', X(g.plane.pos.x) - 11, Y(g.plane.pos.z) + 8);
        }
      }
      for (const d of w.districts) {
        ctx.font = 'bold 15px sans-serif';
        ctx.textAlign = 'center';
        ctx.lineWidth = 4;
        ctx.strokeStyle = 'rgba(0,0,0,0.75)';
        ctx.fillStyle = d.color;
        ctx.strokeText(d.name, X(d.x), Y(d.z));
        ctx.fillText(d.name, X(d.x), Y(d.z));
      }
      const mk = (m: [number, number] | null, col: string, lbl: string) => {
        if (!m) return;
        ctx.fillStyle = col;
        ctx.strokeStyle = '#000';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(X(m[0]), Y(m[1]) - 16);
        ctx.lineTo(X(m[0]) + 10, Y(m[1]));
        ctx.lineTo(X(m[0]), Y(m[1]) + 16);
        ctx.lineTo(X(m[0]) - 10, Y(m[1]));
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#fff';
        ctx.font = 'bold 12px sans-serif';
        ctx.fillText(lbl, X(m[0]), Y(m[1]) - 22);
      };
      mk(g.landingMarker, '#22d3ee', 'LANDING');
      mk(g.navMarker, '#fde047', 'MARKER');
      const p = g.player;
      ctx.save();
      ctx.translate(X(p.pos.x), Y(p.pos.z));
      ctx.rotate(Math.PI - p.yaw);
      ctx.fillStyle = '#fff';
      ctx.strokeStyle = '#000';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, -12);
      ctx.lineTo(8, 9);
      ctx.lineTo(0, 4);
      ctx.lineTo(-8, 9);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    };
    draw();
    const id = setInterval(draw, 100);
    return () => clearInterval(id);
  }, [S]);
  const click = (e: React.MouseEvent) => {
    const g = current.game;
    if (!g) return;
    const r = ref.current!.getBoundingClientRect();
    const x = ((e.clientX - r.left) / S) * g.world.size - g.world.half,
      z = ((e.clientY - r.top) / S) * g.world.size - g.world.half;
    const landing = g.player.state === 'plane';
    const cur = landing ? g.landingMarker : g.navMarker;
    if (cur && Math.hypot(cur[0] - x, cur[1] - z) < 20) {
      if (landing) g.landingMarker = null;
      else g.navMarker = null;
    } else g.setMarker(x, z, landing);
  };
  const g = current.game;
  const inPlane = g?.player.state === 'plane';
  return (
    <div className="anime-br-world-map absolute inset-0 bg-black/80 flex items-center justify-center gap-6 pointer-events-auto anim-pop">
      <canvas
        ref={ref}
        width={S}
        height={S}
        onClick={click}
        className="border-2 border-sky-300/60 cursor-crosshair shadow-[0_0_50px_rgba(56,189,248,0.35)]"
      />
      <div className="anime-br-map-info w-76 panel p-5 space-y-3">
        <div className="logo text-3xl">VANTARA ISLAND</div>
        <div className="text-xs text-white/75 leading-relaxed">
          {inPlane
            ? 'Click the tactical map to place your LANDING MARKER (cyan). Press SPACE when aligned to drop from the transport aircraft.'
            : 'Click anywhere on the island to set a tactical navigation waypoint (gold). Click again to clear.'}
        </div>
        <div className="space-y-1 text-xs">
          {g?.world.districts.map((d) => (
            <div key={d.id} className="flex items-center gap-2">
              <span className="w-3 h-3 rounded-xs" style={{ background: d.color }} />
              <span className="font-semibold">{d.name}</span>
              <span className="ml-auto text-amber-300/80">
                {'★'.repeat(Math.max(1, Math.round(d.loot * 1.5)))}
              </span>
            </div>
          ))}
        </div>
        <div className="text-xs text-white/60 border-t border-white/15 pt-2">
          <span className="text-sky-300">━</span> Active Zone ·{' '}
          <span className="text-white">━</span> Next Safe Zone
        </div>
        <button
          className="btn sm w-full"
          onClick={() => {
            setOverlay('none');
            current.input?.lock();
          }}
        >
          <span>Close Map (M)</span>
        </button>
      </div>
    </div>
  );
}

/* ------------------------------ INVENTORY WITH LIVE 3D WEAPON INSPECTOR ------------------------------ */
export function Inventory() {
  const hud = useStore((s) => s.hud);
  const setOverlay = useStore((s) => s.setOverlay);
  const g = current.game;
  if (!hud || !g) return null;
  const ui = g.ui;
  const slotNames = ['PRIMARY [1]', 'SECONDARY [2]', 'SIDEARM [3]'];
  const slotsKeys: ('sight' | 'mag' | 'muzzle' | 'grip')[] = ['sight', 'mag', 'muzzle', 'grip'];
  const attOwned = Object.entries(hud.atts).filter(([, n]) => n > 0);
  const inspectedSlot = hud.slots[hud.cur] ?? hud.slots.find(Boolean) ?? null;

  return (
    <div className="absolute inset-0 bg-black/75 flex items-center justify-center p-3 pointer-events-auto anim-pop overflow-y-auto">
      <div className="panel w-[1140px] max-w-[96vw] p-5 sm:p-6 grid grid-cols-1 lg:grid-cols-3 gap-5 text-sm">
        {/* Column 1: Weapons & Live 3D Weapon Preview */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <div className="logo text-2xl">ARSENAL</div>
            {inspectedSlot && (
              <span className="chip">{inspectedSlot.name} 3D View</span>
            )}
          </div>

          {inspectedSlot && (
            <div className="border border-sky-400/25 bg-black/45 p-1">
              <WeaponPreview
                inst={{ id: inspectedSlot.id, mag: inspectedSlot.mag, att: inspectedSlot.att }}
                className="h-32 w-full"
              />
            </div>
          )}

          {hud.slots.map((s, i) => (
            <div
              key={i}
              className={`border p-2.5 transition ${
                hud.cur === i ? 'border-sky-300 bg-sky-500/15' : 'border-white/15 bg-black/30'
              }`}
            >
              <div className="flex justify-between text-[10px] tracking-widest text-white/55">
                <span>{slotNames[i]}</span>
                {s && <span>{s.cat}</span>}
              </div>
              {s ? (
                <>
                  <div className="flex items-center justify-between mt-0.5">
                    <div
                      className="font-black italic text-lg"
                      style={{ color: RARITY_COLOR[WEAPONS[s.id].rarity] }}
                    >
                      {s.name}
                    </div>
                    <div className="font-bold">
                      {s.mag}/{s.magSize} ·{' '}
                      <span className="text-white/60">{hud.ammo[s.ammo as 'light']}</span>
                    </div>
                  </div>
                  <div className="grid grid-cols-4 gap-1 mt-1.5">
                    {slotsKeys.map((k) => (
                      <button
                        key={k}
                        disabled={!s.att[k]}
                        onClick={() => ui.detach(i, k)}
                        className="text-[10px] border border-white/20 bg-black/35 p-1 truncate disabled:opacity-35 hover:border-rose-400"
                        title={s.att[k] ? 'Click to detach' : `Empty ${k} slot`}
                      >
                        {s.att[k]
                          ? ATTACHMENTS[s.att[k]!].name.replace(' Sight', '').replace('Recoil ', '')
                          : k.toUpperCase()}
                      </button>
                    ))}
                  </div>
                  <div className="flex gap-2 mt-2">
                    <button className="btn sm" onClick={() => ui.equip(i)}>
                      <span>Equip</span>
                    </button>
                    <button className="btn sm" onClick={() => ui.dropSlot(i)}>
                      <span>Drop</span>
                    </button>
                  </div>
                </>
              ) : (
                <div className="text-white/35 text-xs py-2">Empty Weapon Slot</div>
              )}
            </div>
          ))}

          <div className="text-[10px] font-bold tracking-[0.22em] text-sky-300 pt-1">
            STASHED ATTACHMENTS
          </div>
          {attOwned.length === 0 && (
            <div className="text-white/40 text-xs">
              No loose mods — loot optics, suppressors, foregrips &amp; extended mags.
            </div>
          )}
          {attOwned.map(([id, n]) => (
            <div key={id} className="flex items-center gap-1.5 text-xs bg-black/30 px-2 py-1 border border-white/10">
              <span className="flex-1 font-semibold" style={{ color: RARITY_COLOR[ATTACHMENTS[id].rarity] }}>
                {ATTACHMENTS[id].name} ×{n}
              </span>
              {[0, 1, 2].map((i) => {
                const s = hud.slots[i];
                const ok =
                  !!s && (!ATTACHMENTS[id].cats || ATTACHMENTS[id].cats!.includes(s.cat as 'AR'));
                return (
                  <button
                    key={i}
                    disabled={!ok}
                    onClick={() => ui.attach(i, id)}
                    className="px-2 py-0.5 border border-white/25 disabled:opacity-25 hover:bg-sky-500/30"
                  >
                    →{i + 1}
                  </button>
                );
              })}
              <button
                className="px-2 py-0.5 border border-white/25 hover:bg-rose-500/30"
                onClick={() => ui.dropItem('attach', id)}
              >
                ✕
              </button>
            </div>
          ))}
        </div>

        {/* Column 2: Armor, Helmet, Backpack & Health */}
        <div className="space-y-3">
          <div className="logo text-2xl">PROTECTION</div>
          {[
            {
              k: 'armor',
              n: 'BALLISTIC VEST',
              lv: hud.armor,
              hp: hud.armorHp,
              max: hud.armorMax,
              name: ARMOR_TIERS[hud.armor].name,
              c: '#38bdf8',
            },
            {
              k: 'helmet',
              n: 'TACTICAL HELMET',
              lv: hud.helmet,
              hp: hud.helmetHp,
              max: hud.helmetMax,
              name: HELMET_TIERS[hud.helmet].name,
              c: '#c084fc',
            },
          ].map((e) => (
            <div key={e.k} className="border border-white/15 bg-black/30 p-3 space-y-1.5">
              <div className="flex justify-between">
                <span className="text-[10px] font-bold tracking-widest text-white/55">{e.n}</span>
                <span className="font-bold">{e.lv ? e.name : 'Unarmored'}</span>
              </div>
              <Bar v={e.hp} max={e.max || 1} color={e.c} />
              <div className="flex justify-between text-xs">
                <span className="text-white/55">
                  Integrity {e.max ? Math.round((e.hp / e.max) * 100) : 0}%
                </span>
                {e.lv > 0 && (
                  <button
                    className="text-rose-300 hover:underline"
                    onClick={() => ui.dropItem(e.k, '')}
                  >
                    Drop
                  </button>
                )}
              </div>
            </div>
          ))}

          <div className="border border-white/15 bg-black/30 p-3 space-y-1.5">
            <div className="flex justify-between">
              <span className="text-[10px] font-bold tracking-widest text-white/55">BACKPACK</span>
              <span className="font-bold">{hud.packName}</span>
            </div>
            <Bar v={hud.load} max={hud.cap} color="#fbbf24" />
            <div className="flex justify-between text-xs">
              <span className="text-white/55">
                Load {hud.load} / {hud.cap}
              </span>
              {hud.pack > 0 && (
                <button
                  className="text-rose-300 hover:underline"
                  onClick={() => ui.dropItem('backpack', '')}
                >
                  Drop
                </button>
              )}
            </div>
          </div>

          <div className="border border-white/15 bg-black/30 p-3 space-y-1.5">
            <div className="flex justify-between">
              <span className="text-[10px] font-bold tracking-widest text-white/55">VITALITY</span>
              <span className="font-black text-emerald-300">{hud.hp} / 100 HP</span>
            </div>
            <Bar v={hud.hp} max={100} color={hud.hp > 35 ? '#4ade80' : '#f87171'} h="h-4" />
          </div>
        </div>

        {/* Column 3: Medical, Ordnance & Ammo */}
        <div className="space-y-3">
          <div className="logo text-2xl">ORDNANCE &amp; MEDS</div>
          {(['bandage', 'medkit'] as const).map((id) => (
            <div key={id} className="flex items-center gap-2 border border-white/15 bg-black/30 p-2.5">
              <div className="flex-1">
                <div className="font-bold">{ITEMS[id].name}</div>
                <div className="text-xs text-white/55">
                  {id === 'bandage'
                    ? '2.2s channel · +15 HP (up to 75)'
                    : '4.2s channel · Full 100 HP restore'}
                </div>
              </div>
              <div className="font-black text-lg">×{hud.heal[id]}</div>
              <button
                disabled={hud.heal[id] <= 0}
                className="btn sm"
                onClick={() => ui.heal(id)}
              >
                <span>Use</span>
              </button>
              <button
                disabled={hud.heal[id] <= 0}
                className="px-2 text-rose-300"
                onClick={() => ui.dropItem('heal', id)}
              >
                ✕
              </button>
            </div>
          ))}

          {(['frag', 'smoke', 'flash'] as const).map((id) => (
            <div
              key={id}
              className={`flex items-center gap-2 border p-2.5 ${
                hud.selThrow === id ? 'border-amber-300 bg-amber-500/15' : 'border-white/15 bg-black/30'
              }`}
            >
              <div className="flex-1 font-bold">{ITEMS[id].name}</div>
              <div className="font-black text-lg">×{hud.throws[id]}</div>
              <button
                disabled={hud.throws[id] <= 0}
                className="btn sm"
                onClick={() => ui.throwSel(id)}
              >
                <span>Equip</span>
              </button>
              <button
                disabled={hud.throws[id] <= 0}
                className="px-2 text-rose-300"
                onClick={() => ui.dropItem('throw', id)}
              >
                ✕
              </button>
            </div>
          ))}

          <div className="text-[10px] font-bold tracking-[0.22em] text-sky-300">AMMUNITION RESERVES</div>
          <div className="grid grid-cols-2 gap-2">
            {(['light', 'rifle', 'sniper', 'shell'] as const).map((a) => (
              <div
                key={a}
                className="border border-white/15 bg-black/30 p-2.5 flex items-center justify-between"
              >
                <div>
                  <div className="text-[11px] text-white/60">{AMMO_NAMES[a]}</div>
                  <div className="font-black text-base">{hud.ammo[a]}</div>
                </div>
                <button
                  disabled={hud.ammo[a] <= 0}
                  className="text-rose-300 text-xs hover:underline disabled:opacity-30"
                  onClick={() => ui.dropItem('ammo', a)}
                >
                  Drop 30
                </button>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-3 flex flex-wrap justify-between items-center gap-3 border-t border-white/15 pt-3">
          <div className="text-xs text-white/55">
            Press <b>TAB</b> to return to combat · Drag weapon preview to inspect attachments
          </div>
          <button
            className="btn sm"
            onClick={() => {
              setOverlay('none');
              current.input?.lock();
            }}
          >
            <span>Resume Combat</span>
          </button>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------ PRECISION TACTICAL COMPASS ------------------------------ */
const COMPASS_MARKS: { deg: number; label: string; major: boolean; col?: string }[] = [
  { deg: 0, label: 'N', major: true, col: '#fb7185' },
  { deg: 30, label: '30', major: false },
  { deg: 45, label: 'NE', major: true },
  { deg: 60, label: '60', major: false },
  { deg: 90, label: 'E', major: true },
  { deg: 120, label: '120', major: false },
  { deg: 135, label: 'SE', major: true },
  { deg: 150, label: '150', major: false },
  { deg: 180, label: 'S', major: true },
  { deg: 210, label: '210', major: false },
  { deg: 225, label: 'SW', major: true },
  { deg: 240, label: '240', major: false },
  { deg: 270, label: 'W', major: true },
  { deg: 300, label: '300', major: false },
  { deg: 315, label: 'NW', major: true },
  { deg: 330, label: '330', major: false },
];

function Compass({
  yaw,
  px,
  pz,
  landing,
  nav,
  pings,
}: {
  yaw: number;
  px: number;
  pz: number;
  landing: [number, number] | null;
  nav: [number, number] | null;
  pings: { x: number; z: number; age: number }[];
}) {
  // In engine coordinates: North (-Z) corresponds to yaw = Math.PI, East (+X) = Math.PI/2, South (+Z) = 0, West (-X) = -Math.PI/2
  const headingDeg = (((Math.PI - yaw) * 180) / Math.PI + 3600) % 360;

  return (
    <div className="flex flex-col items-center">
      <div
        className="relative w-[340px] sm:w-[420px] h-7 overflow-hidden border-y border-sky-200/25 bg-black/50 backdrop-blur-sm"
        style={{
          maskImage: 'linear-gradient(90deg,transparent,#000 16%,#000 84%,transparent)',
        }}
      >
        {COMPASS_MARKS.map((m) => {
          const worldAngle = Math.PI - (m.deg * Math.PI) / 180;
          const rel = angDiff(yaw, worldAngle);
          if (Math.abs(rel) > 1.45) return null;
          const leftPct = 50 - (rel / 1.45) * 46;
          return (
            <div
              key={m.deg}
              className="absolute inset-y-0 flex flex-col items-center justify-between py-0.5"
              style={{ left: `${leftPct}%`, transform: 'translateX(-50%)' }}
            >
              <span
                className={
                  m.major
                    ? 'text-[11px] font-black tracking-wider'
                    : 'text-[9px] font-semibold text-white/55'
                }
                style={m.col ? { color: m.col } : undefined}
              >
                {m.label}
              </span>
              <span className={`w-px ${m.major ? 'h-1.5 bg-white/70' : 'h-1 bg-white/30'}`} />
            </div>
          );
        })}

        {/* Gunshot danger radar blips on compass */}
        {pings.map((pg, idx) => {
          const ang = Math.atan2(pg.x - px, pg.z - pz);
          const rel = angDiff(yaw, ang);
          const clamped = Math.max(-1.4, Math.min(1.4, rel));
          const leftPct = 50 - (clamped / 1.45) * 46;
          return (
            <div
              key={idx}
              className="absolute top-1 h-2.5 w-2.5 rotate-45 bg-rose-500 shadow-[0_0_10px_#f43f5e]"
              style={{
                left: `${leftPct}%`,
                transform: 'translateX(-50%) rotate(45deg)',
                opacity: Math.max(0, 1 - pg.age / 3.2),
              }}
            />
          );
        })}

        {/* Waypoint & Landing markers */}
        {[
          landing ? { pos: landing, col: '#22d3ee', tag: 'DROP' } : null,
          nav ? { pos: nav, col: '#fde047', tag: 'PIN' } : null,
        ].map((mk, idx) => {
          if (!mk) return null;
          const ang = Math.atan2(mk.pos[0] - px, mk.pos[1] - pz);
          const rel = angDiff(yaw, ang);
          const clamped = Math.max(-1.4, Math.min(1.4, rel));
          const leftPct = 50 - (clamped / 1.45) * 46;
          return (
            <div
              key={idx}
              className="absolute top-0.5 text-[10px] font-black px-1 rounded-xs bg-black/70"
              style={{
                left: `${leftPct}%`,
                color: mk.col,
                transform: 'translateX(-50%)',
              }}
            >
              ◆ {mk.tag}
            </div>
          );
        })}

        <div className="absolute left-1/2 bottom-0 w-0 h-0 -translate-x-1/2 border-x-4 border-x-transparent border-b-4 border-b-sky-300" />
      </div>
      <div className="mt-0.5 rounded-xs bg-black/65 border border-white/15 px-2 py-px text-[10px] font-black tracking-widest text-sky-200">
        {String(Math.round(headingDeg) % 360).padStart(3, '0')}°
      </div>
    </div>
  );
}

/* ------------------------------ TACTICAL HUD ------------------------------ */
export function Hud() {
  const hud = useStore((s) => s.hud);
  if (!hud) return null;
  const w = hud.weapon;
  const g = current.game;
  const zoneTxt =
    hud.mode === 'training'
      ? 'TRAINING RANGE'
      : hud.zone.final
        ? 'FINAL SAFE ZONE'
        : hud.zone.state === 'wait'
          ? `ZONE ${hud.zone.phase} · ${formatTime(hud.zone.timer)}`
          : `ZONE ${hud.zone.phase} CLOSING · ${formatTime(hud.zone.timer)}`;
  const hitAge = hud.time - hud.hitT;
  const lastAge = hud.time - hud.lastHit.t;
  const lowAmmo = w && w.mag <= Math.max(2, Math.floor(w.magSize * 0.2));

  return (
    <div className="anime-br-hud absolute inset-0 pointer-events-none text-white">
      {hud.hurt > 0.02 && (
        <div
          className="absolute inset-0"
          style={{ boxShadow: `inset 0 0 160px rgba(255,0,40,${Math.min(0.75, hud.hurt)})` }}
        />
      )}
      {hud.zone.outside && hud.mode === 'match' && hud.state !== 'plane' && (
        <div
          className="absolute inset-0"
          style={{
            boxShadow: 'inset 0 0 200px rgba(40,120,255,0.8)',
            animation: 'zoneflash 1s infinite',
          }}
        />
      )}
      {hud.flash > 0.02 && (
        <div className="absolute inset-0 bg-white" style={{ opacity: Math.min(1, hud.flash) }} />
      )}

      {/* Illuminated Mil-Dot Tactical Scope Overlay */}
      {hud.scoped && (
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(circle at center, transparent 0, transparent 31vh, rgba(3,5,12,0.97) 31.8vh)',
          }}
        >
          <div
            className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-sky-300/45 shadow-[0_0_40px_rgba(56,189,248,0.25)_inset]"
            style={{ width: '63vh', height: '63vh' }}
          >
            {/* Horizontal & Vertical stadia hairs */}
            <div className="absolute left-1/2 top-0 bottom-0 w-px bg-white/55" />
            <div className="absolute top-1/2 left-0 right-0 h-px bg-white/55" />
            {/* Mil-dot ticks */}
            {[-3, -2, -1, 1, 2, 3].map((n) => (
              <div
                key={`x${n}`}
                className="absolute top-1/2 h-2 w-px -translate-y-1/2 bg-sky-300"
                style={{ left: `calc(50% + ${n * 24}px)` }}
              />
            ))}
            {[1, 2, 3, 4].map((n) => (
              <div
                key={`y${n}`}
                className="absolute left-1/2 w-2.5 h-px -translate-x-1/2 bg-sky-300"
                style={{ top: `calc(50% + ${n * 24}px)` }}
              />
            ))}
            {/* Illuminated center chevron dot */}
            <div className="absolute left-1/2 top-1/2 h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-rose-500 shadow-[0_0_8px_#f43f5e]" />
            {w && (
              <div className="absolute bottom-5 left-1/2 -translate-x-1/2 rounded bg-black/70 border border-sky-400/35 px-2.5 py-0.5 text-[10px] font-black tracking-widest text-sky-200">
                {w.zoom.toFixed(1)}× OPTIC · {w.name}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Directional damage arc indicators */}
      {hud.dmgInd.map((d, i) => (
        <div
          key={i}
          className="absolute left-1/2 top-1/2"
          style={{
            transform: `translate(-50%,-50%) rotate(${(-d.ang * 180) / Math.PI}deg)`,
            opacity: Math.max(0, 1 - d.age / 2.2),
          }}
        >
          <div className="absolute -top-[185px] left-1/2 -translate-x-1/2 w-24 h-7 rounded-t-full bg-gradient-to-b from-rose-500/95 to-transparent" />
        </div>
      ))}

      {/* Top Match Telemetry & Precision Compass */}
      <div className="anime-br-compass absolute top-2.5 left-1/2 -translate-x-1/2 flex flex-col items-center gap-1.5">
        <div className="flex gap-1.5 items-stretch text-xs sm:text-sm">
          <div className="hud-glass sk px-4 py-1">
            <div className="font-black tracking-wider">
              <span className="text-sky-300 mr-1">ALIVE</span>
              {hud.alivecount}
              <span className="text-white/45 text-[11px]">/{hud.total}</span>
            </div>
          </div>
          <div className="sk bg-gradient-to-r from-rose-600/80 to-pink-600/75 border border-rose-300/45 px-4 py-1">
            <div className="font-black tracking-wider">☠ {hud.kills}</div>
          </div>
          <div className="hud-glass sk px-4 py-1">
            <div className="font-black tracking-wider text-sky-100">⏱ {formatTime(hud.time)}</div>
          </div>
        </div>

        <Compass
          yaw={hud.yaw}
          px={hud.px}
          pz={hud.pz}
          landing={hud.landing}
          nav={hud.nav}
          pings={hud.pings}
        />

        {hud.zone.outside && hud.mode === 'match' && hud.state === 'ground' && (
          <div className="anim-pop sk bg-rose-600/85 border border-rose-200 px-4 py-0.5 text-[11px] font-black tracking-widest">
            ⚠ OUTSIDE SAFE ZONE — {hud.zone.dist}m TO PLAY AREA
          </div>
        )}

        {hud.toasts.slice(-3).map((t, i) => (
          <div
            key={i}
            className="anim-pop hud-glass sk px-5 py-1 text-xs font-bold tracking-wide text-sky-100"
          >
            {t}
          </div>
        ))}
      </div>

      {/* Top-Right Minimap & Zone Status */}
      <div className="anime-br-minimap-panel absolute top-3.5 right-4 flex flex-col items-center gap-1.5">
        <Minimap />
        <div
          className={`sk px-3.5 py-1 text-[11px] font-black tracking-widest border ${
            hud.zone.state === 'shrink'
              ? 'bg-rose-600/75 border-rose-300'
              : 'bg-sky-600/60 border-sky-300/70'
          }`}
        >
          {zoneTxt}
        </div>
        {hud.mode === 'match' && (
          <div className="text-[10px] tracking-wider text-white/65">
            Storm {hud.zone.dmg}/s · <b>[M]</b> Map
          </div>
        )}
      </div>

      {/* Top-Left Elimination Feed */}
      <div className="anime-br-killfeed absolute top-3.5 left-4 flex flex-col gap-1 w-80">
        {hud.feed.slice(-5).map((f, i) => (
          <div
            key={i}
            className={`anim-slide text-xs px-2.5 py-1 border-l-4 backdrop-blur-sm ${
              f.me
                ? 'bg-rose-950/80 border-rose-400'
                : f.you
                  ? 'bg-emerald-950/80 border-emerald-400'
                  : 'bg-black/55 border-sky-300/40'
            }`}
          >
            {f.killer ? (
              <>
                <b>{f.killer}</b>{' '}
                <span className="text-sky-200/70">
                  [{f.weapon}
                  {f.head ? ' ◎' : ''}]
                </span>{' '}
                <b>{f.victim}</b>
              </>
            ) : (
              <>
                <b>{f.victim}</b>{' '}
                <span className="text-white/60">
                  fell to {f.weapon === 'zone' ? 'the storm' : f.weapon}
                </span>
              </>
            )}
          </div>
        ))}
      </div>

      {/* Dynamic Reticle, Hitmarker & Floating Damage Popups */}
      {hud.alive && hud.state === 'ground' && !hud.scoped && (
        <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2">
          <div
            className={`relative ${
              hud.aiming ? 'w-3.5 h-3.5' : hud.sprinting ? 'w-10 h-10 opacity-65' : 'w-7 h-7'
            } transition-all duration-150`}
          >
            <div className="absolute left-1/2 -top-1 w-0.5 h-2 -translate-x-1/2 bg-white shadow-[0_0_3px_#000]" />
            <div className="absolute left-1/2 -bottom-1 w-0.5 h-2 -translate-x-1/2 bg-white shadow-[0_0_3px_#000]" />
            <div className="absolute top-1/2 -left-1 h-0.5 w-2 -translate-y-1/2 bg-white shadow-[0_0_3px_#000]" />
            <div className="absolute top-1/2 -right-1 h-0.5 w-2 -translate-y-1/2 bg-white shadow-[0_0_3px_#000]" />
            <div className="absolute left-1/2 top-1/2 w-1 h-1 -translate-x-1/2 -translate-y-1/2 rounded-full bg-sky-300" />
          </div>

          {hitAge < 0.32 && (
            <div
              className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 text-3xl font-black"
              style={{
                color: hud.hitKill ? '#f43f5e' : hud.hitHead ? '#fbbf24' : '#fff',
                opacity: 1 - hitAge / 0.32,
                textShadow: '0 0 12px rgba(0,0,0,0.85)',
              }}
            >
              ✕
            </div>
          )}

          {lastAge < 1.15 && (
            <div
              className="absolute left-5 -top-9 font-black italic text-xl whitespace-nowrap"
              style={{
                color: hud.lastHit.head ? '#fde047' : '#ffffff',
                opacity: 1 - lastAge / 1.15,
                transform: `translateY(${-lastAge * 18}px)`,
                textShadow: '0 2px 6px rgba(0,0,0,0.95)',
              }}
            >
              {Math.round(hud.lastHit.amt)}
              {hud.lastHit.head ? ' CRIT!' : ''}
            </div>
          )}
        </div>
      )}

      {/* Center Action Prompts & Channel Bars */}
      <div className="anime-br-prompt absolute left-1/2 bottom-40 -translate-x-1/2 flex flex-col items-center gap-2">
        {lowAmmo && hud.reload < 0 && hud.alive && (
          <div className="sk bg-rose-600/80 border border-rose-200 px-3.5 py-0.5 text-[11px] font-black tracking-widest">
            {w?.mag === 0 ? 'EMPTY — PRESS [R] RELOAD' : 'LOW AMMO [R]'}
          </div>
        )}
        {hud.prompt && hud.alive && (
          <div
            className="anim-pop hud-glass sk border-2 px-5 py-1.5 text-sm font-black tracking-wide"
            style={{ borderColor: hud.prompt.color, color: hud.prompt.color }}
          >
            {hud.prompt.text}
          </div>
        )}
        {hud.reload >= 0 && (
          <div className="hud-glass px-4 py-2 w-60">
            <div className="flex justify-between text-[10px] font-black tracking-widest text-amber-200 mb-1">
              <span>RELOADING</span>
              <span>{Math.round(hud.reload * 100)}%</span>
            </div>
            <Bar v={hud.reload * 100} max={100} color="#fbbf24" h="h-2" />
          </div>
        )}
        {hud.healing && (
          <div className="hud-glass px-4 py-2 w-60">
            <div className="flex justify-between text-[10px] font-black tracking-widest text-emerald-200 mb-1">
              <span>USING {hud.healing.toUpperCase()}</span>
              <span>{hud.healT.toFixed(1)}s</span>
            </div>
            <Bar v={(1 - hud.healT / hud.healTotal) * 100} max={100} color="#4ade80" h="h-2" />
          </div>
        )}
        {hud.state === 'plane' && (
          <div className="text-center hud-glass px-6 py-3">
            <div className="text-3xl sm:text-4xl font-black italic logo">DROP WINDOW OPEN</div>
            <div className="text-[11px] text-sky-100/85 tracking-[0.25em] mt-1 font-bold">
              [M] PLACE DROP MARKER · [SPACE] LAUNCH FROM AIRCRAFT
            </div>
          </div>
        )}
        {(hud.state === 'freefall' || hud.state === 'chute') && g && (
          <div className="hud-glass text-xs font-bold tracking-widest px-4 py-1.5">
            {hud.state === 'freefall'
              ? 'W DIVE · A/D STEER · SPACE DEPLOY CHUTE'
              : 'W GLIDE · S FLARE · A/D STEER'}
            {hud.landing
              ? ` · DROP PIN ${Math.round(Math.hypot(hud.landing[0] - hud.px, hud.landing[1] - hud.pz))}m`
              : ''}
          </div>
        )}
      </div>

      {/* Bottom-Left Vitals, Shields & Stance Panel */}
      <div
        className={`anime-br-vitals absolute left-4 bottom-5 w-80 hud-glass p-3.5 space-y-2 ${
          hud.hp > 0 && hud.hp <= 35 ? 'hp-crit border-rose-400/70' : ''
        }`}
      >
        <div className="flex items-center justify-between text-xs">
          <span className="font-black tracking-[0.22em] text-emerald-300">HEALTH</span>
          <div className="flex items-center gap-2">
            <span className="px-1.5 py-0.5 text-[9px] font-extrabold tracking-widest uppercase border border-white/20 bg-white/5">
              {hud.sprinting ? 'SPRINT' : hud.stance.toUpperCase()}
            </span>
            <span className="font-black text-base">{hud.hp}</span>
          </div>
        </div>
        <Bar
          v={hud.hp}
          max={100}
          color={
            hud.hp > 35
              ? 'linear-gradient(90deg,#10b981,#4ade80,#a7f3d0)'
              : 'linear-gradient(90deg,#dc2626,#fb7185)'
          }
          h="h-3.5"
        />

        <div className="grid grid-cols-2 gap-2.5 pt-0.5">
          <div>
            <div className="flex justify-between text-[10px] font-bold tracking-wider text-sky-300 mb-0.5">
              <span>VEST {hud.armor ? `L${hud.armor}` : '—'}</span>
              <span>{hud.armor ? hud.armorHp : 0}</span>
            </div>
            <Bar v={hud.armorHp} max={hud.armorMax || 1} color="#38bdf8" h="h-2" />
          </div>
          <div>
            <div className="flex justify-between text-[10px] font-bold tracking-wider text-violet-300 mb-0.5">
              <span>HELM {hud.helmet ? `L${hud.helmet}` : '—'}</span>
              <span>{hud.helmet ? hud.helmetHp : 0}</span>
            </div>
            <Bar v={hud.helmetHp} max={hud.helmetMax || 1} color="#c084fc" h="h-2" />
          </div>
        </div>

        <div className="flex items-center gap-2 pt-0.5">
          <span className="text-[10px] font-bold tracking-wider text-amber-300">PACK</span>
          <div className="flex-1">
            <Bar v={hud.load} max={hud.cap} color="#fbbf24" h="h-1.5" />
          </div>
          <span className="text-[10px] text-white/70 font-semibold">
            {hud.load}/{hud.cap}
          </span>
        </div>

        {hud.vehicle && (
          <div className="border-t border-white/15 pt-2 mt-1">
            <div className="flex justify-between text-xs font-black text-amber-200 mb-1">
              <span>🚙 {hud.vehicle.name}</span>
              <span>{hud.vehicle.speed} KM/H</span>
            </div>
            <Bar v={hud.vehicle.hp} max={100} color="#f59e0b" h="h-2" />
          </div>
        )}
      </div>

      {/* Bottom-Right Detailed Weapon & Attachment Deck */}
      <div className="anime-br-weapons absolute right-4 bottom-5 w-84 flex flex-col items-end gap-2">
        {/* 3 Weapon Slot Tabs */}
        <div className="flex gap-1.5 w-full justify-end">
          {hud.slots.map((s, i) => {
            const active = hud.cur === i;
            const rCol = s ? RARITY_COLOR[WEAPONS[s.id].rarity] : '#475569';
            return (
              <div
                key={i}
                className={`sk flex-1 border px-2.5 py-1 text-xs transition ${
                  active
                    ? 'border-amber-300 bg-amber-500/22 shadow-[0_0_16px_rgba(251,191,36,0.25)]'
                    : 'border-white/20 bg-black/55 opacity-80'
                }`}
                style={{ borderBottomWidth: 3, borderBottomColor: rCol }}
              >
                <div className="flex justify-between text-[9px] text-white/50 font-bold">
                  <span>[{i + 1}]</span>
                  {s && <span>{s.mag}</span>}
                </div>
                <div className="font-black italic truncate" style={{ color: s ? rCol : '#64748b' }}>
                  {s ? s.name : 'EMPTY'}
                </div>
              </div>
            );
          })}
        </div>

        {/* Active Weapon Telemetry & Attachment Readout */}
        <div className="hud-glass w-full px-4 py-2.5">
          {w ? (
            <>
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="flex items-center gap-1.5">
                    <span
                      className="font-black italic text-lg tracking-wider"
                      style={{ color: RARITY_COLOR[w.rarity] }}
                    >
                      {w.name}
                    </span>
                    {w.suppress && (
                      <span className="px-1.5 py-px text-[9px] font-bold uppercase bg-sky-500/20 border border-sky-300/40 text-sky-200">
                        SILENCED
                      </span>
                    )}
                  </div>
                  <div className="text-[10px] font-bold tracking-[0.2em] text-white/55 uppercase">
                    {w.cat} · {w.mode}
                  </div>
                </div>

                <div className="text-right leading-none">
                  <span
                    className={`text-4xl font-black ${
                      w.mag === 0 ? 'text-rose-400' : lowAmmo ? 'text-amber-300' : 'text-white'
                    }`}
                  >
                    {w.mag}
                  </span>
                  <span className="text-lg font-bold text-white/50"> / {w.reserve}</span>
                </div>
              </div>

              {/* Live 4-slot attachment indicator row */}
              <div className="mt-2 grid grid-cols-4 gap-1 border-t border-white/10 pt-1.5">
                {(['sight', 'muzzle', 'grip', 'mag'] as const).map((slot) => {
                  const aid = w.att[slot];
                  return (
                    <div
                      key={slot}
                      className={`px-1.5 py-0.5 text-center text-[9px] font-bold uppercase truncate border ${
                        aid
                          ? 'border-sky-300/50 bg-sky-500/18 text-sky-100'
                          : 'border-white/10 bg-black/30 text-white/30'
                      }`}
                    >
                      {aid
                        ? ATTACHMENTS[aid].name
                            .replace(' Sight', '')
                            .replace('Recoil ', '')
                            .replace('Extended Magazine', 'Ext Mag')
                        : slot}
                    </div>
                  );
                })}
              </div>
            </>
          ) : (
            <div className="py-2 text-right font-black tracking-wider text-white/60">
              UNARMED — SCAVENGE WEAPONS [F]
            </div>
          )}
        </div>

        {/* Quick-Use Meds & Grenade Strip */}
        <div className="flex gap-1.5 text-xs">
          <div className="hud-glass sk px-3 py-1 font-bold">
            <span className="text-white/45 mr-1">[4]</span>🩹 {hud.heal.bandage} · ✚{' '}
            {hud.heal.medkit}
          </div>
          <div className="hud-glass sk px-3 py-1 font-bold">
            <span className="text-white/45 mr-1">[G]</span>
            {hud.selThrow === 'frag' ? '💣' : hud.selThrow === 'smoke' ? '☁' : '⚡'}{' '}
            {hud.throws[hud.selThrow]} <span className="text-white/40 text-[10px]">[X]</span>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------ END SCREENS ------------------------------ */
export function EndScreens() {
  const hud = useStore((s) => s.hud);
  const { startGame, leaveGame, profile } = useStore();
  const [spectate, setSpectate] = useState(false);
  if (!hud || hud.mode !== 'match') return null;
  const r = hud.result;
  const ch = CHARACTERS.find((c) => c.id === profile.charId) ?? CHARACTERS[0];
  const Stats = ({ r }: { r: NonNullable<typeof hud.result> }) => (
    <div className="grid grid-cols-2 gap-x-8 gap-y-2 text-sm">
      {[
        ['PLACEMENT', `#${r.placement} / ${r.total}`],
        ['ELIMINATIONS', r.kills],
        ['SURVIVAL TIME', formatTime(r.survival)],
        ['DAMAGE DEALT', r.damage],
        ['HEADSHOTS', r.headshots],
        ['DISTANCE', `${Math.round(r.distance)} m`],
      ].map(([k, v]) => (
        <div key={String(k)} className="flex justify-between border-b border-white/15 pb-1">
          <span className="text-white/60 tracking-widest text-xs">{k}</span>
          <span className="font-black">{v}</span>
        </div>
      ))}
    </div>
  );
  const again = () => {
    leaveGame();
    setTimeout(() => startGame(profile.mode), 50);
  };
  if (hud.ended && r?.won) {
    return (
      <div className="absolute inset-0 pointer-events-none">
        <div className="absolute inset-x-0 top-0 h-44 bg-gradient-to-b from-amber-400/40 to-transparent" />
        <div className="absolute left-[5vw] top-[8vh] anim-pop">
          <div className="logo text-7xl sm:text-8xl">CHAMPION</div>
          <div className="text-xl sm:text-2xl font-black tracking-[0.5em] text-amber-200">
            LAST SURVIVOR OF VANTARA
          </div>
          <div className="mt-2 text-sky-200 font-bold">
            {ch.name} — {ch.title}
          </div>
        </div>
        <div className="absolute left-[5vw] top-[40vh] w-[26rem] max-w-[90vw] panel p-5 pointer-events-auto anim-slide">
          <Stats r={r} />
          <div className="flex gap-3 mt-5">
            <button className="btn hot sm" onClick={again}>
              <span>Drop Again</span>
            </button>
            <button className="btn sm" onClick={leaveGame}>
              <span>Main Menu</span>
            </button>
          </div>
        </div>
      </div>
    );
  }
  if (!hud.alive && r && !spectate) {
    return (
      <div className="absolute inset-0 bg-black/65 flex items-center justify-center p-4 pointer-events-auto">
        <div className="panel p-7 sm:p-8 w-[34rem] max-w-[94vw] anim-pop">
          <div
            className="text-5xl sm:text-6xl font-black italic text-rose-400"
            style={{ textShadow: '0 4px 0 #000' }}
          >
            ELIMINATED
          </div>
          <div className="text-sm text-white/70 mt-1">
            Defeated by <b className="text-white">{r.killedBy || 'Unknown'}</b>
          </div>
          <div className="my-4 text-center">
            <div className="text-xs tracking-[0.4em] text-white/60">FINAL PLACEMENT</div>
            <div className="text-7xl font-black italic logo">#{r.placement}</div>
          </div>
          <Stats r={r} />
          <div className="flex flex-wrap gap-3 mt-6">
            <button
              className="btn sm"
              onClick={() => {
                setSpectate(true);
                current.input?.lock();
              }}
            >
              <span>Spectate</span>
            </button>
            <button className="btn hot sm" onClick={again}>
              <span>Play Again</span>
            </button>
            <button className="btn sm" onClick={leaveGame}>
              <span>Main Menu</span>
            </button>
          </div>
        </div>
      </div>
    );
  }
  if (!hud.alive && spectate) {
    return (
      <div className="absolute inset-x-0 bottom-6 flex justify-center pointer-events-none px-4">
        <div className="panel px-6 py-3 flex flex-wrap items-center gap-4 pointer-events-auto">
          <div className="text-xs tracking-widest text-white/60">
            {hud.ended ? `MATCH COMPLETE — WINNER: ${hud.winner}` : 'SPECTATING'}
          </div>
          <div className="font-black text-sky-200">{hud.spectating}</div>
          <div className="text-xs text-white/50">SPACE / Click: Next Combatant</div>
          <button className="btn sm" onClick={() => setSpectate(false)}>
            <span>Match Summary</span>
          </button>
          <button className="btn sm" onClick={leaveGame}>
            <span>Main Menu</span>
          </button>
        </div>
      </div>
    );
  }
  if (hud.ended && !r?.won && hud.alive === false && r) return null;
  return null;
}

export function PauseMenu() {
  const { setOverlay, leaveGame } = useStore();
  const [settings, setSettings] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const mode = useStore((s) => s.hud?.mode);
  return (
    <div className="absolute inset-0 bg-black/75 flex items-center justify-center p-4 pointer-events-auto">
      <div className="panel p-7 sm:p-8 w-[34rem] max-w-[94vw] anim-pop">
        <div className="logo text-5xl mb-6">PAUSED</div>
        {settings ? (
          <>
            <SettingsPanel compact />
            <button className="btn sm mt-5" onClick={() => setSettings(false)}>
              <span>← Back</span>
            </button>
          </>
        ) : confirm ? (
          <div>
            <div className="mb-4 text-sm text-white/85">
              {mode === 'training'
                ? 'Exit the firing range and return to the command deck?'
                : 'Leave this match? Your current placement & stats will be recorded.'}
            </div>
            <div className="flex gap-3">
              <button className="btn hot sm" onClick={leaveGame}>
                <span>Confirm Exit</span>
              </button>
              <button className="btn sm" onClick={() => setConfirm(false)}>
                <span>Stay in Match</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-3.5">
            <button
              className="btn hot"
              onClick={() => {
                setOverlay('none');
                current.input?.lock();
              }}
            >
              <span>▶ Resume Combat</span>
            </button>
            <button
              className="btn"
              onClick={() => {
                setOverlay('inventory');
              }}
            >
              <span>⌖ Open Loadout (TAB)</span>
            </button>
            <button className="btn" onClick={() => setSettings(true)}>
              <span>⚙ Settings</span>
            </button>
            <button className="btn" onClick={() => setConfirm(true)}>
              <span>{mode === 'training' ? 'Leave Range' : 'Leave Match'}</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

export { CharacterPreview, MAP_PX };
