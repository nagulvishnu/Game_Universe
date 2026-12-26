import { useState } from 'react';
import { cn } from '../utils/cn';
import { Quality, useApp } from '../store';
import { MAX_UPGRADE, SKILL_ORDER, SKILLS, SkillId, upgradeCost, WEAPONS, xpForLevel } from '../game/data';
import { gameRef } from '../game/ref';
import { audio } from '../game/audio';

const click = () => {
  audio.init();
  audio.play('ui');
};

function Btn({ children, onClick, primary, small, disabled, className }: { children: React.ReactNode; onClick: () => void; primary?: boolean; small?: boolean; disabled?: boolean; className?: string }) {
  return (
    <button
      disabled={disabled}
      onMouseEnter={() => audio.play('ui_hover')}
      onClick={() => {
        click();
        onClick();
      }}
      className={cn(
        '-skew-x-6 rounded-md border font-display font-bold tracking-[0.15em] text-white transition-all enabled:hover:scale-[1.03] enabled:active:scale-95 disabled:cursor-not-allowed disabled:opacity-40',
        small ? 'px-3 py-1.5 text-xs' : 'px-6 py-3 text-sm',
        primary
          ? 'border-cyan-200/70 bg-gradient-to-r from-blue-600 to-violet-600 shadow-[0_0_24px_rgba(90,140,255,0.55)]'
          : 'border-white/25 bg-slate-900/70 enabled:hover:border-cyan-300/70 enabled:hover:bg-indigo-900/70',
        className,
      )}
    >
      {children}
    </button>
  );
}

function Modal({ title, children, onClose, wide }: { title: string; children: React.ReactNode; onClose: () => void; wide?: boolean }) {
  return (
    <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm">
      <div className={cn('flex max-h-full w-full flex-col rounded-xl border border-white/20 bg-gradient-to-b from-indigo-950/95 to-slate-950/95 shadow-2xl', wide ? 'max-w-4xl' : 'max-w-lg')}>
        <div className="flex items-center justify-between border-b border-white/10 px-6 py-3">
          <h2 className="font-display text-xl font-black tracking-[0.25em] text-white">{title}</h2>
          <Btn small onClick={onClose}>CLOSE</Btn>
        </div>
        <div className="overflow-y-auto p-6">{children}</div>
      </div>
    </div>
  );
}

function Slider({ label, value, min, max, step, onChange, fmt }: { label: string; value: number; min: number; max: number; step: number; onChange: (v: number) => void; fmt?: (v: number) => string }) {
  return (
    <label className="flex items-center gap-4 text-sm text-white">
      <span className="w-36 text-white/80">{label}</span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} className="flex-1 accent-cyan-400" />
      <span className="w-12 text-right tabular-nums text-cyan-200">{fmt ? fmt(value) : `${Math.round(value * 100)}%`}</span>
    </label>
  );
}

function SettingsPanel({ close }: { close: () => void }) {
  const s = useApp((st) => st.settings);
  const set = useApp((st) => st.setSettings);
  const fullscreen = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else {
        await document.documentElement.requestFullscreen();
        // lets Ctrl-based shortcuts reach the game instead of the browser
        await (navigator as unknown as { keyboard?: { lock?: (k: string[]) => Promise<void> } }).keyboard?.lock?.(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ControlLeft', 'Tab']);
      }
    } catch {
      /* fullscreen blocked by the host page */
    }
  };
  return (
    <Modal title="SETTINGS" onClose={close}>
      <div className="space-y-4">
        <Slider label="Master volume" value={s.master} min={0} max={1} step={0.05} onChange={(v) => set({ master: v })} />
        <Slider label="Music volume" value={s.music} min={0} max={1} step={0.05} onChange={(v) => set({ music: v })} />
        <Slider label="Effects volume" value={s.sfx} min={0} max={1} step={0.05} onChange={(v) => set({ sfx: v })} />
        <Slider label="Mouse sensitivity" value={s.sensitivity} min={0.3} max={2.5} step={0.1} onChange={(v) => set({ sensitivity: v })} fmt={(v) => v.toFixed(1)} />
        <Slider label="Camera shake" value={s.shake} min={0} max={1.5} step={0.1} onChange={(v) => set({ shake: v })} />
        <div className="flex items-center gap-4 text-sm">
          <span className="w-36 text-white/80">Graphics quality</span>
          <div className="flex gap-2">
            {(['low', 'medium', 'high'] as Quality[]).map((q) => (
              <Btn key={q} small primary={s.quality === q} onClick={() => set({ quality: q })}>{q.toUpperCase()}</Btn>
            ))}
          </div>
        </div>
        <label className="flex items-center gap-3 text-sm text-white/85">
          <input type="checkbox" checked={s.numbers} onChange={(e) => set({ numbers: e.target.checked })} className="accent-cyan-400" /> Show damage numbers
        </label>
        <label className="flex items-center gap-3 text-sm text-white/85">
          <input type="checkbox" checked={s.invertY} onChange={(e) => set({ invertY: e.target.checked })} className="accent-cyan-400" /> Invert camera Y
        </label>
        <Btn small onClick={fullscreen}>TOGGLE FULLSCREEN</Btn>
      </div>
    </Modal>
  );
}

const CONTROLS: [string, string][] = [
  ['W A S D', 'Move'], ['Mouse / Arrows', 'Camera'], ['Space', 'Jump'], ['Shift', 'Sprint'], ['Ctrl or C', 'Dodge roll (i-frames)'],
  ['Left click (or J)', 'Attack — hold to chain combo'], ['Right click (or K)', 'Heavy attack — hold to charge the staff'], ['Q', 'Weapon special'],
  ['E / R', 'Skill 1 / Skill 2'], ['Z / X', 'Cycle the skill in slot E / R'], ['F', 'Ultimate: Dragon Fury'], ['1 – 6 / Wheel', 'Switch weapon'],
  ['Tab / Middle click', 'Lock-on target'], ['B', 'Forge (upgrades)'], ['Esc or P', 'Pause'],
];

function ControlsPanel({ close }: { close: () => void }) {
  return (
    <Modal title="CONTROLS" onClose={close} wide>
      <div className="grid gap-x-8 gap-y-2 md:grid-cols-2">
        {CONTROLS.map(([k, v]) => (
          <div key={k} className="flex items-center gap-3 text-sm">
            <span className="w-36 shrink-0 rounded border border-white/25 bg-black/40 px-2 py-0.5 text-center text-xs font-bold text-cyan-200">{k}</span>
            <span className="text-white/85">{v}</span>
          </div>
        ))}
      </div>
      <p className="mt-4 rounded border border-amber-300/30 bg-amber-500/10 p-3 text-xs text-amber-100">
        Browsers reserve Ctrl+W (close tab). Use <b>C</b> to dodge while running forward, or switch on fullscreen in Settings.
      </p>
      <div className="mt-4 space-y-1 text-xs text-white/70">
        <p>• Knights block frontal light attacks — use heavy attacks, skills, or get behind them.</p>
        <p>• Twin Fangs deal 1.8× damage from behind. Swinging into fireballs deflects them.</p>
        <p>• Dodging at the last moment triggers a slow-motion Perfect Dodge.</p>
        <p>• Break glowing crystals for health and mana.</p>
      </div>
    </Modal>
  );
}

function ForgePanel({ close }: { close: () => void }) {
  const save = useApp((s) => s.save);
  const setSave = useApp((s) => s.setSave);
  const reset = useApp((s) => s.resetSave);
  const [confirm, setConfirm] = useState(false);
  const spend = (cost: number, patch: Parameters<typeof setSave>[0]) => {
    if (save.gold < cost) return;
    setSave({ ...patch, gold: save.gold - cost });
    audio.play('levelup');
  };
  const pips = (lv: number) => (
    <span className="tracking-widest text-amber-300">{'◆'.repeat(lv)}<span className="text-white/20">{'◆'.repeat(MAX_UPGRADE - lv)}</span></span>
  );
  const row = (name: string, detail: string, lv: number, buy: (cost: number) => void, color = '#fff') => {
    const cost = upgradeCost(lv);
    return (
      <div key={name} className="flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-black/30 px-3 py-2">
        <div className="min-w-0">
          <div className="truncate text-sm font-bold" style={{ color }}>{name}</div>
          <div className="text-[11px] text-white/60">{detail}</div>
          <div className="text-[10px]">{pips(lv)}</div>
        </div>
        <Btn small disabled={lv >= MAX_UPGRADE || save.gold < cost} onClick={() => buy(cost)}>{lv >= MAX_UPGRADE ? 'MAX' : `◆ ${cost}`}</Btn>
      </div>
    );
  };
  const equip = (id: SkillId, slot: 0 | 1) => {
    const slots = [...save.slots] as [SkillId, SkillId];
    if (slots[1 - slot] === id) slots[1 - slot] = slots[slot];
    slots[slot] = id;
    setSave({ slots });
  };
  return (
    <Modal title="THE FORGE" onClose={close} wide>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2 text-sm text-white">
        <span>Level <b>{save.level}</b> · XP {save.xp}/{xpForLevel(save.level)}</span>
        <span className="font-bold text-amber-300">◆ {save.gold} gold</span>
      </div>
      <h3 className="mb-2 text-xs font-bold tracking-[0.25em] text-cyan-200">WEAPONS · +16% damage per rank</h3>
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {WEAPONS.map((w, i) => row(`${w.icon} ${w.name}`, `Damage +${save.weaponLv[i] * 16}%`, save.weaponLv[i], (c) => spend(c, { weaponLv: save.weaponLv.map((v, k) => (k === i ? v + 1 : v)) }), w.color))}
      </div>
      <h3 className="mb-2 mt-4 text-xs font-bold tracking-[0.25em] text-cyan-200">ATTRIBUTES</h3>
      <div className="grid gap-2 sm:grid-cols-3">
        {row('Vitality', `+${save.hpLv * 30} max HP`, save.hpLv, (c) => spend(c, { hpLv: save.hpLv + 1 }), '#ff7a8a')}
        {row('Endurance', `+${save.stLv * 16} max stamina`, save.stLv, (c) => spend(c, { stLv: save.stLv + 1 }), '#8dffb0')}
        {row('Spirit', `+${save.mpLv * 16} max mana`, save.mpLv, (c) => spend(c, { mpLv: save.mpLv + 1 }), '#70c8ff')}
      </div>
      <h3 className="mb-2 mt-4 text-xs font-bold tracking-[0.25em] text-cyan-200">SKILLS · unlock by level or gold, then assign to E / R</h3>
      <div className="grid gap-2 sm:grid-cols-2">
        {SKILL_ORDER.map((id) => {
          const d = SKILLS[id];
          const owned = save.unlocked.includes(id);
          return (
            <div key={id} className="flex items-center gap-3 rounded-lg border border-white/10 bg-black/30 px-3 py-2">
              <span className={cn('text-2xl', !owned && 'opacity-40 grayscale')}>{d.icon}</span>
              <div className="min-w-0 flex-1">
                <div className="text-sm font-bold" style={{ color: d.color }}>{d.name}</div>
                <div className="text-[11px] leading-tight text-white/60">{d.desc} · {d.cd}s · {d.cost} MP</div>
              </div>
              {owned ? (
                <div className="flex gap-1">
                  <Btn small primary={save.slots[0] === id} onClick={() => equip(id, 0)}>E</Btn>
                  <Btn small primary={save.slots[1] === id} onClick={() => equip(id, 1)}>R</Btn>
                </div>
              ) : (
                <div className="text-right">
                  <Btn small disabled={save.gold < d.price} onClick={() => spend(d.price, { unlocked: [...save.unlocked, id] })}>◆ {d.price}</Btn>
                  <div className="text-[10px] text-white/50">or level {d.unlockLevel}</div>
                </div>
              )}
            </div>
          );
        })}
      </div>
      <div className="mt-5 text-right">
        <Btn
          small
          onClick={() => {
            if (confirm) reset();
            setConfirm(!confirm);
          }}
        >
          {confirm ? 'CLICK AGAIN TO ERASE SAVE' : 'RESET PROGRESS'}
        </Btn>
      </div>
    </Modal>
  );
}

function MainMenu() {
  const save = useApp((s) => s.save);
  const setPanel = useApp((s) => s.setPanel);
  return (
    <div className="absolute inset-0 overflow-y-auto bg-gradient-to-r from-[#0a0520]/90 via-[#0a0520]/45 to-transparent">
      <div className="flex min-h-full flex-col justify-center px-[6vw] py-8">
        <div className="text-xs font-bold tracking-[0.6em] text-cyan-300">AN ANIME ACTION LEGEND</div>
        <h1 className="mt-1 font-display text-6xl font-black italic leading-[0.95] text-white [text-shadow:0_0_30px_rgba(110,120,255,0.8),4px_4px_0_#2a1660] md:text-7xl">
          AETHER
          <br />
          <span className="bg-gradient-to-r from-cyan-300 via-violet-300 to-rose-300 bg-clip-text text-transparent [text-shadow:none]">BLADES</span>
        </h1>
        <p className="mt-3 max-w-md text-sm text-white/75">Six weapons. Eight abilities. Six waves of the abyss — and the Overlord waiting at the end.</p>
        <div className="mt-7 flex w-72 flex-col gap-3">
          <Btn primary onClick={() => gameRef.current?.startRun('campaign')}>▶ START CAMPAIGN</Btn>
          <Btn onClick={() => gameRef.current?.startRun('training')}>TRAINING GROUNDS</Btn>
          <Btn onClick={() => setPanel('forge')}>THE FORGE</Btn>
          <Btn onClick={() => setPanel('controls')}>CONTROLS</Btn>
          <Btn onClick={() => setPanel('settings')}>SETTINGS</Btn>
        </div>
        <div className="mt-6 flex gap-6 text-xs text-white/60">
          <span>LEVEL <b className="text-white">{save.level}</b></span>
          <span>HIGH SCORE <b className="text-amber-300">{save.highScore.toLocaleString()}</b></span>
          <span>BEST WAVE <b className="text-white">{save.bestWave || '—'}</b></span>
        </div>
      </div>
    </div>
  );
}

function PauseMenu() {
  const setPanel = useApp((s) => s.setPanel);
  const mode = useApp((s) => s.mode);
  return (
    <div className="absolute inset-0 flex items-center justify-center bg-[#08031a]/65 backdrop-blur-sm">
      <div className="flex w-72 flex-col gap-3 text-center">
        <h2 className="mb-2 font-display text-4xl font-black tracking-[0.3em] text-white">PAUSED</h2>
        <Btn primary onClick={() => gameRef.current?.resume()}>RESUME</Btn>
        <Btn onClick={() => setPanel('forge')}>THE FORGE</Btn>
        <Btn onClick={() => setPanel('controls')}>CONTROLS</Btn>
        <Btn onClick={() => setPanel('settings')}>SETTINGS</Btn>
        <Btn onClick={() => gameRef.current?.startRun(mode)}>RESTART</Btn>
        <Btn onClick={() => gameRef.current?.toMenu()}>QUIT TO MENU</Btn>
      </div>
    </div>
  );
}

function EndScreen({ victory }: { victory: boolean }) {
  const st = useApp((s) => s.stats);
  const setPanel = useApp((s) => s.setPanel);
  const items: [string, string | number][] = [
    ['Score', st.score.toLocaleString()], ['Foes slain', st.kills], ['Max combo', st.maxCombo], ['Wave', Math.min(st.wave, 7)],
    ['Time', `${Math.floor(st.time / 60)}:${String(Math.floor(st.time % 60)).padStart(2, '0')}`], ['Gold earned', st.gold],
  ];
  return (
    <div className={cn('fade-in absolute inset-0 flex items-center justify-center overflow-y-auto p-4 backdrop-blur-[2px]', victory ? 'bg-gradient-to-b from-amber-500/20 to-[#0a0520]/85' : 'bg-gradient-to-b from-rose-900/40 to-[#0a0208]/90')}>
      <div className="w-full max-w-md text-center">
        <h2 className={cn('font-display text-6xl font-black italic tracking-widest', victory ? 'text-amber-200 [text-shadow:0_0_30px_#ffb13d]' : 'text-rose-300 [text-shadow:0_0_30px_#ff1f4f]')}>
          {victory ? 'VICTORY' : 'DEFEAT'}
        </h2>
        <p className="mt-2 text-sm text-white/75">{victory ? 'The Abyssal Overlord has fallen. The arena is yours.' : 'The abyss claims another hero… for now.'}</p>
        {st.newHigh && <div className="combo-pop mt-2 text-sm font-black tracking-[0.3em] text-amber-300">★ NEW HIGH SCORE ★</div>}
        <div className="my-5 grid grid-cols-3 gap-2">
          {items.map(([k, v]) => (
            <div key={k} className="rounded-lg border border-white/15 bg-black/40 py-2">
              <div className="font-display text-xl font-black text-white">{v}</div>
              <div className="text-[10px] tracking-widest text-white/55">{k.toUpperCase()}</div>
            </div>
          ))}
        </div>
        <div className="flex flex-col gap-3">
          {!victory && <Btn primary onClick={() => gameRef.current?.retryWave()}>RETRY THIS WAVE</Btn>}
          <Btn primary={victory} onClick={() => gameRef.current?.startRun('campaign')}>NEW CAMPAIGN</Btn>
          <Btn onClick={() => setPanel('forge')}>THE FORGE</Btn>
          <Btn onClick={() => gameRef.current?.toMenu()}>MAIN MENU</Btn>
        </div>
      </div>
    </div>
  );
}

export default function Menus() {
  const screen = useApp((s) => s.screen);
  const panel = useApp((s) => s.panel);
  const setPanel = useApp((s) => s.setPanel);
  const close = () => setPanel('none');
  return (
    <>
      {screen === 'loading' && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#0a0520] text-white">
          <div className="h-14 w-14 animate-spin rounded-full border-4 border-white/15 border-t-cyan-300" />
          <div className="mt-4 font-display tracking-[0.4em]">FORGING THE ARENA</div>
          <div id="load-error" className="mt-3 max-w-md px-4 text-center text-sm text-rose-300" />
        </div>
      )}
      {screen === 'menu' && <MainMenu />}
      {screen === 'paused' && <PauseMenu />}
      {(screen === 'victory' || screen === 'defeat') && <EndScreen victory={screen === 'victory'} />}
      {panel === 'settings' && <SettingsPanel close={close} />}
      {panel === 'controls' && <ControlsPanel close={close} />}
      {panel === 'forge' && <ForgePanel close={close} />}
    </>
  );
}
