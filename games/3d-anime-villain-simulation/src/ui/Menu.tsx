import { useEffect, useState } from 'react';
import { useGame } from '../game/store';
import {
  AURAS, COATS, DEFAULT_LOOK, EYEC, FACES, FIRST, FORMS, GLOVES, HAIRC, HAIRSTYLES, HEROES, ITEMS, RCOL, RIVALS, SKINS,
  type Item,
} from '../game/data';
import { listSaves, loadSlot, type SaveMeta } from '../game/save';
import { initAudio, musicSet } from '../game/audio';
import { Btn, Chip, ItemArt, Rb, money } from './common';
import { Controls, Customize, Settings } from './Panels';
import { SaveSlots } from './Overlay';
import { Preview3D } from './Preview3D';

const WEAPON_ITEMS = ITEMS.filter((i) => i.cat === 'Weapons');
const ACC_OPTS = ['headband', 'scarf', 'goggles', 'mask', 'earring'] as const;

function ArmoryCodex({ onBack }: { onBack: () => void }) {
  const [tab, setTab] = useState<'weapons' | 'forms' | 'dossiers'>('weapons');
  const [selWep, setSelWep] = useState<Item>(WEAPON_ITEMS[1] ?? WEAPON_ITEMS[0]);
  const [selForm, setSelForm] = useState(1);

  return (
    <div className="glass rounded-2xl p-5 w-[min(940px,95vw)] max-h-[88vh] flex flex-col fadein pointer-events-auto">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 mb-3 border-b border-white/10">
        <div>
          <div className="text-[10px] uppercase tracking-[0.28em] text-rose-400 font-bold">v2.0 · Eclipse Covenant Archives</div>
          <div className="title-font text-2xl text-white">COVENANT ARMORY &amp; THREAT DOSSIERS</div>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <Chip on={tab === 'weapons'} onClick={() => setTab('weapons')}>3D Weapons ({WEAPON_ITEMS.length})</Chip>
          <Chip on={tab === 'forms'} onClick={() => setTab('forms')}>Forms ({FORMS.length})</Chip>
          <Chip on={tab === 'dossiers'} onClick={() => setTab('dossiers')}>Heroes &amp; Rivals ({HEROES.length + RIVALS.length})</Chip>
          <Btn onClick={onBack} className="ml-1">← Back</Btn>
        </div>
      </div>

      <p className="mb-3 text-xs text-emerald-200">The Eclipse Quarter shelters neutral medics. Recruit members with the Medic skill and keep them within ten meters to regenerate health. Covenant Edge and Eclipse Covenant bring the sanctuary’s jade light into battle.</p>
      {tab === 'weapons' && (
        <div className="grid grid-cols-1 md:grid-cols-[1.08fr_1fr] gap-4 min-h-0 overflow-y-auto scroll pr-1">
          <div className="space-y-3">
            <Preview3D item={selWep} height={295} />
            <div className="p-3.5 rounded-xl bg-black/35 border border-white/10">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-[10px] uppercase tracking-widest text-white/50">{selWep.wtype} weapon</div>
                  <div className="text-xl font-extrabold" style={{ color: RCOL[selWep.rarity] }}>{selWep.name}</div>
                </div>
                <Rb r={selWep.rarity} />
              </div>
              <p className="text-xs text-white/70 mt-1.5">{selWep.desc}</p>
              {selWep.special && (
                <div className="text-xs text-amber-300 mt-2 px-2.5 py-1.5 rounded-lg bg-amber-400/8 border border-amber-300/20">
                  ★ {selWep.special}
                </div>
              )}
              {selWep.stats && (
                <div className="grid grid-cols-3 gap-2 mt-3">
                  {Object.entries(selWep.stats).map(([k, v]) => (
                    <div key={k} className="inventory-detail-stat">
                      <span className="text-white/45">{k}</span>
                      <b>{v}</b>
                    </div>
                  ))}
                </div>
              )}
              <div className="flex items-center justify-between text-xs text-white/45 mt-2.5 pt-2 border-t border-white/10">
                <span>Black Market Estimate</span>
                <b className="text-amber-200">{money(selWep.price)}</b>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 content-start overflow-y-auto scroll max-h-[430px] pr-1">
            {WEAPON_ITEMS.map((w) => {
              const rc = RCOL[w.rarity];
              return (
                <button
                  type="button"
                  key={w.id}
                  onClick={() => setSelWep(w)}
                  style={{ ['--rc' as string]: rc }}
                  className={`card p-2 text-left ${selWep.id === w.id ? 'sel' : ''} ${
                    w.rarity === 'Mythic' ? 'mythic' : w.rarity === 'Divine' ? 'divine' : ''
                  }`}
                >
                  <div className="shine" />
                  <div className="flex justify-center py-0.5"><ItemArt item={w} size={58} /></div>
                  <div className="text-[11px] font-bold truncate text-center" style={{ color: rc }}>{w.name}</div>
                  <div className="text-[9px] text-center text-white/55 uppercase">ATK {w.atk} • {w.wtype}</div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {tab === 'forms' && (
        <div className="grid grid-cols-1 md:grid-cols-[1.05fr_1fr] gap-4 min-h-0 overflow-y-auto scroll pr-1">
          <Preview3D form={selForm} height={360} />
          <div className="space-y-2">
            {FORMS.map((f) => (
              <button
                type="button"
                key={f.id}
                onClick={() => setSelForm(f.id)}
                className={`w-full text-left p-3 rounded-xl border transition cursor-pointer ${
                  selForm === f.id
                    ? 'bg-rose-500/20 border-rose-400 shadow-[0_0_20px_rgba(255,46,87,0.2)]'
                    : 'bg-white/4 border-white/10 hover:border-white/25'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="w-3 h-3 rounded-full" style={{ background: f.aura, boxShadow: `0 0 10px ${f.aura}` }} />
                    <span className="font-extrabold text-sm" style={{ color: f.aura }}>{f.name}</span>
                  </div>
                  <span className="text-[11px] font-bold text-amber-300">
                    Lv {f.lvl} • ×{f.dmg} DMG • ×{f.fly} Fly
                  </span>
                </div>
                <div className="text-xs text-white/65 mt-1">{f.desc}</div>
              </button>
            ))}
          </div>
        </div>
      )}

      {tab === 'dossiers' && (
        <div className="min-h-0 overflow-y-auto scroll space-y-3 pr-1">
          <div className="text-[11px] uppercase tracking-widest text-sky-300 font-bold">
            World Hero Alliance Guardians — Exploit Weaknesses for 1.5× Damage
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {HEROES.map((h) => (
              <div key={h.id} className="p-3 rounded-xl bg-white/4 border border-white/10">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-extrabold text-sm" style={{ color: h.color }}>{h.name}</span>
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-white/8 text-white/70">Lv {h.lvl} • HP {h.hp}</span>
                </div>
                <div className="text-[11px] text-white/55">{h.title}</div>
                <div className="text-[10px] text-white/45 italic mt-1">"{h.line}"</div>
                <div className="mt-2 flex flex-wrap gap-1.5 text-[10px]">
                  <span className="px-2 py-0.5 rounded bg-sky-500/15 border border-sky-400/30 text-sky-200">
                    Power: {h.power}
                  </span>
                  <span className="px-2 py-0.5 rounded bg-amber-400/20 border border-amber-300/40 text-amber-200 font-bold">
                    1.5× Weak: {h.weak}
                  </span>
                </div>
              </div>
            ))}
          </div>

          <div className="text-[11px] uppercase tracking-widest text-purple-300 font-bold pt-2">
            Rival Syndicate Overlords
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {RIVALS.map((r) => (
              <div key={r.id} className="p-3 rounded-xl bg-purple-500/8 border border-purple-400/25">
                <div className="flex items-center justify-between">
                  <span className="font-extrabold text-sm" style={{ color: r.color }}>{r.name}</span>
                  <span className="text-[10px] text-purple-200">Lv {r.lvl} • HP {r.hp}</span>
                </div>
                <div className="text-[11px] text-white/60">{r.title} • {r.org}</div>
                <div className="text-[10px] text-white/45 mt-1">{r.style}</div>
                <div className="text-[11px] text-amber-300 font-bold mt-1.5">
                  Bounty: {money(r.reward.money)} + {r.reward.rep} REP
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export function Menu() {
  const s = useGame();
  const [page, setPage] = useState<'main' | 'new' | 'load' | 'settings' | 'controls' | 'codex'>('main');
  const [name, setName] = useState('Kuro');
  const [slot, setSlot] = useState('slot1');
  const [bestSave, setBestSave] = useState<SaveMeta | null>(null);
  const [previewForm, setPreviewForm] = useState(0);

  useEffect(() => {
    listSaves().then((all) => {
      const best = all.filter(Boolean).sort((a, b) => b!.at - a!.at)[0] ?? null;
      setBestSave(best);
    });
  }, [page]);

  const cont = async () => {
    initAudio();
    if (!bestSave) return;
    const r = await loadSlot(bestSave.slot);
    if (r) s.applySave(r.data, bestSave.slot === 'auto' ? 'slot1' : bestSave.slot);
  };

  const start = () => {
    initAudio();
    if (s.settings.music) musicSet(true);
    s.newGame(slot, name.trim() || 'Nameless', { ...s.look });
    setTimeout(() => document.querySelector('canvas')?.requestPointerLock?.(), 100);
  };

  const randomizeVillain = () => {
    const pick = <T,>(arr: readonly T[]) => arr[Math.floor(Math.random() * arr.length)];
    setName(pick(FIRST));
    const accPick = Math.random() < 0.65 ? [pick(ACC_OPTS)] : [];
    s.setLook({
      face: Math.floor(Math.random() * FACES.length),
      hairStyle: Math.floor(Math.random() * HAIRSTYLES.length),
      hairColor: pick(HAIRC),
      eyeColor: pick(EYEC),
      skin: pick(SKINS),
      coat: pick(COATS),
      coatColor: pick(['#2b2b36', '#7f1d1d', '#1e3a8a', '#14532d', '#e5e7eb', '#581c87', '#92400e']),
      glove: pick(GLOVES),
      gloveColor: pick(['#15151a', '#7f1d1d', '#e5e7eb', '#1e3a8a', '#92400e']),
      acc: accPick,
      aura: pick(AURAS),
    });
  };

  const wideModal = page === 'new' || page === 'codex';

  return (
    <div
      className="absolute inset-0 z-20 pointer-events-none"
      style={{
        background: wideModal
          ? 'radial-gradient(circle at 50% 45%, rgba(12,10,28,0.72), rgba(4,5,12,0.92))'
          : 'linear-gradient(90deg, rgba(4,6,14,0.44) 0%, rgba(5,6,12,0.12) 32%, rgba(5,6,12,0.32) 55%, rgba(5,6,12,0.92) 100%)',
      }}
      onMouseDown={() => initAudio()}
    >
      {!wideModal && (
        <>
          <div className="absolute top-8 left-6 sm:left-10 w-[min(450px,42vw)] pointer-events-none">
            <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-rose-500/15 border border-rose-400/35 text-[9px] uppercase tracking-[0.26em] text-rose-200 font-bold mb-2">
              Open-World 3D Anime Villain RPG
            </div>
            <div
              className="title-font text-5xl xl:text-7xl leading-none text-white whitespace-nowrap"
              style={{ textShadow: '0 0 34px rgba(255,46,87,0.8), 4px 4px 0 #552d8f' }}
            >
              STICK<span className="text-rose-500">VERSE</span>
            </div>
            <div
              className="title-font text-lg xl:text-2xl tracking-[0.28em] text-fuchsia-300 mt-1 whitespace-nowrap"
              style={{ textShadow: '0 0 16px #a855f7' }}
            >
              RISE OF THE DARK EMPIRE
            </div>
            <div className="w-48 h-px bg-gradient-to-r from-rose-400 via-fuchsia-400 to-transparent mt-4" />
            <div className="text-sm text-white/80 mt-3 max-w-[300px] italic">
              Start as nobody. Forge Mythic 3D weapons. Build your syndicate. Conquer all 9 districts.
            </div>
          </div>

          <div className="hidden sm:block absolute bottom-6 left-10 w-[min(320px,34vw)] text-xs leading-relaxed text-white/55 pointer-events-none">
            Fly from the first second — double-tap <b className="text-rose-300">SPACE</b>. Wield 12 bespoke 3D weapons, unleash 46 powers, and awaken 5 dark forms.
          </div>
        </>
      )}

      {wideModal ? (
        <div className="absolute inset-0 flex items-center justify-center p-3 sm:p-6 pointer-events-auto">
          {page === 'codex' && <ArmoryCodex onBack={() => setPage('main')} />}
          {page === 'new' && (
            <div className="glass rounded-2xl p-5 w-[min(920px,95vw)] max-h-[90vh] flex flex-col fadein">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 mb-3 border-b border-white/10">
                <div>
                  <div className="text-[10px] uppercase tracking-[0.26em] text-rose-400 font-bold">Character Forging Studio</div>
                  <div className="title-font text-2xl text-white">CREATE YOUR VILLAIN</div>
                </div>
                <div className="flex gap-2">
                  <Btn onClick={randomizeVillain}>🎲 Randomize</Btn>
                  <Btn onClick={() => s.setLook(DEFAULT_LOOK)}>Reset</Btn>
                  <Btn onClick={() => setPage('main')}>← Back</Btn>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-[320px_1fr] gap-4 min-h-0 overflow-y-auto scroll pr-1">
                <div className="space-y-2.5">
                  <Preview3D form={previewForm} height={310} />
                  <div>
                    <div className="text-[10px] uppercase tracking-widest text-white/45 mb-1">Preview Transformation</div>
                    <div className="flex flex-wrap gap-1">
                      {FORMS.map((f) => (
                        <Chip key={f.id} on={previewForm === f.id} onClick={() => setPreviewForm(f.id)}>
                          {f.id === 0 ? 'Base' : f.name.split(' ')[0]}
                        </Chip>
                      ))}
                    </div>
                  </div>
                  <div className="p-3 rounded-xl bg-black/35 border border-white/10 space-y-2.5">
                    <div className="flex gap-2 items-center">
                      <span className="text-[10px] text-white/50 uppercase tracking-widest w-16">Name</span>
                      <input
                        type="text"
                        value={name}
                        maxLength={16}
                        onChange={(e) => setName(e.target.value)}
                        className="flex-1"
                      />
                    </div>
                    <div className="flex gap-1.5 items-center text-xs">
                      <span className="text-[10px] text-white/50 uppercase tracking-widest w-16">Slot</span>
                      {(['slot1', 'slot2', 'slot3'] as const).map((x, i) => (
                        <Chip key={x} on={slot === x} onClick={() => setSlot(x)}>Slot {i + 1}</Chip>
                      ))}
                    </div>
                  </div>
                  <Btn big primary className="w-full" onClick={start}>
                    Begin Your Rise ▶
                  </Btn>
                </div>

                <div className="min-h-0 overflow-y-auto scroll pr-1">
                  <Customize compact />
                </div>
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="absolute right-0 top-0 bottom-0 w-[min(540px,94vw)] p-6 sm:p-8 flex flex-col justify-center pointer-events-auto">
          {page === 'main' && (
            <div className="glass rounded-2xl p-6 flex flex-col gap-2.5 fadein">
              <div className="text-[10px] uppercase tracking-[0.32em] text-cyan-200/75 mb-0.5">
                Villain Operations Uplink
              </div>
              <Btn big primary disabled={!bestSave} onClick={cont}>
                {bestSave ? (
                  <span className="flex flex-col items-center leading-tight">
                    <span>▶ Continue — {bestSave.name}</span>
                    <span className="text-[10px] font-semibold tracking-wider text-white/80 mt-0.5">
                      Lv {bestSave.level} • {money(bestSave.money)} • {bestSave.terr}/9 Territories
                    </span>
                  </span>
                ) : (
                  '▶ Continue'
                )}
              </Btn>
              <Btn big primary={!bestSave} onClick={() => setPage('new')}>New Villain Campaign</Btn>
              <div className="grid grid-cols-2 gap-2">
                <Btn big onClick={() => setPage('load')}>Load Empire</Btn>
                <Btn big onClick={() => setPage('codex')} className="border-purple-400/45 text-purple-200">
                  3D Armory &amp; Lore
                </Btn>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <Btn onClick={() => setPage('settings')}>Settings</Btn>
                <Btn onClick={() => setPage('controls')}>Controls</Btn>
              </div>
              <div className="text-[10px] text-white/45 leading-relaxed mt-1.5 border-t border-white/10 pt-3">
                WASD move • Mouse look • SPACE×2 fly • SHIFT boost • Q dash • F / Click combo • E/R/V powers • T transform • Z cycle 3D weapon • G interact
              </div>
            </div>
          )}

          {page === 'load' && (
            <div className="glass rounded-xl p-5 fadein">
              <div className="title-font text-2xl text-rose-400 mb-3">LOAD EMPIRE</div>
              <SaveSlots mode="load" />
              <div className="mt-3"><Btn onClick={() => setPage('main')}>← Back</Btn></div>
            </div>
          )}

          {page === 'settings' && (
            <div className="glass rounded-xl p-5 h-[80vh] flex flex-col fadein">
              <div className="title-font text-2xl text-rose-400 mb-3">SETTINGS</div>
              <div className="flex-1 min-h-0"><Settings /></div>
              <div className="mt-3"><Btn onClick={() => setPage('main')}>← Back</Btn></div>
            </div>
          )}

          {page === 'controls' && (
            <div className="glass rounded-xl p-5 h-[80vh] flex flex-col fadein">
              <div className="title-font text-2xl text-rose-400 mb-3">CONTROLS</div>
              <div className="flex-1 min-h-0 overflow-y-auto scroll pr-3"><Controls /></div>
              <div className="mt-3"><Btn onClick={() => setPage('main')}>← Back</Btn></div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
