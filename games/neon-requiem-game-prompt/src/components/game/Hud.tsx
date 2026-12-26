"use client";

import { useSyncExternalStore } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { WEAPONS, WEAPON_ORDER } from "@/game/data/items";
import { ABILITY_MAP } from "@/game/data/skills";
import { SPEAKERS } from "@/game/data/story";
import type { Game } from "@/game/engine/game";
import { keyName } from "./shared";

function Bar({ value, max, color, className = "" }: { value: number; max: number; color: string; className?: string }) {
  return (
    <div className={`nr-bar ${className}`}>
      <i style={{ width: `${Math.max(0, Math.min(100, (value / max) * 100))}%`, background: color }} />
    </div>
  );
}

function TouchControls({ game }: { game: Game }) {
  const hold = (code: string) => ({
    onPointerDown: (e: React.PointerEvent) => {
      e.preventDefault();
      game.input.press(code);
    },
    onPointerUp: () => game.input.release(code),
    onPointerCancel: () => game.input.release(code),
    onPointerLeave: () => game.input.release(code),
  });
  const stick = (e: React.PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    let x = (e.clientX - r.left - r.width / 2) / (r.width / 2);
    let y = -(e.clientY - r.top - r.height / 2) / (r.height / 2);
    const l = Math.hypot(x, y);
    if (l > 1) {
      x /= l;
      y /= l;
    }
    game.input.touchMove = { x, y };
    if (l > 0.95) game.input.press("Touch:sprint");
    else game.input.release("Touch:sprint");
  };
  const stop = () => {
    game.input.touchMove = { x: 0, y: 0 };
    game.input.release("Touch:sprint");
  };
  const buttons: [string, string][] = [["TouchLight", "⚔"], ["TouchHeavy", "💥"], ["Touch:jump", "⤒"], ["Touch:dodge", "⇶"], ["Touch:ability", "✦"], ["Touch:finisher", "◈"], ["Touch:interact", "E"], ["Touch:grapple", "⌇"], ["Touch:lock", "◎"]];
  return (
    <div className="absolute inset-0 touch-none">
      <div
        className="pointer-events-auto absolute right-0 top-16 h-1/2 w-1/2"
        onPointerMove={(e) => {
          game.input.lookX += e.movementX * 2;
          game.input.lookY += e.movementY * 2;
        }}
      />
      <div
        className="pointer-events-auto absolute bottom-8 left-6 h-32 w-32 rounded-full border-2 border-cyan-300/50 bg-black/30"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          stick(e);
        }}
        onPointerMove={(e) => e.buttons && stick(e)}
        onPointerUp={stop}
        onPointerCancel={stop}
      />
      <div className="pointer-events-auto absolute bottom-20 right-3 grid grid-cols-3 gap-2">
        {buttons.map(([code, label]) => (
          <button key={code} className="h-14 w-14 rounded-full border border-fuchsia-300/60 bg-black/45 text-xl" {...hold(code)}>{label}</button>
        ))}
      </div>
      <button className="pointer-events-auto nr-btn absolute right-3 top-1" onClick={() => game.setPanel("pause")}>Menu</button>
    </div>
  );
}

export default function Hud({ game }: { game: Game }) {
  useSyncExternalStore(game.subscribe, () => game.version, () => 0);
  const h = game.hud();
  const keys = game.settings.keys;
  const cine = game.cinematic;
  const dlg = game.dialogue;
  const ability = ABILITY_MAP[h.ability.id];
  const line = cine ? cine.lines[cine.line] : dlg?.lines[dlg.index];
  const showHud = !cine && !game.panel;

  return (
    <div className="pointer-events-none absolute inset-0 text-white">
      {showHud && (
        <>
          {/* enemy bars */}
          {h.enemies.map((e, i) => (
            <div key={i} className="absolute w-24 -translate-x-1/2 text-center" style={{ left: `${e.x * 100}%`, top: `${e.y * 100}%` }}>
              {e.lock && <div className="text-xs text-rose-300">◆ {e.name}</div>}
              <Bar value={e.hp} max={1} color="#ff3864" className="!h-[6px]" />
              <Bar value={e.stagger ? 1 : e.poise} max={1} color="#ffd166" className="!h-[3px] mt-[1px]" />
              {e.exec && <div className="nr-shadow animate-pulse text-xs font-bold text-amber-300">[{keyName(keys.finisher)}] FINISH</div>}
            </div>
          ))}

          {/* vitals */}
          <div className="nr-shadow absolute left-3 top-3 w-[min(19rem,48vw)] sm:left-5 sm:top-5">
            <div className="flex items-baseline justify-between text-xs font-bold tracking-widest">
              <span className="text-lg italic">LV {h.level}</span>
              <span className="opacity-70">{h.district}</span>
            </div>
            <Bar value={h.hp} max={h.maxHp} color="linear-gradient(90deg,#ff2b5e,#ff8a8a)" className="!h-[14px]" />
            {h.barrier > 0 && <Bar value={h.barrier} max={h.maxHp} color="#5cf2a2" className="!h-[4px]" />}
            <Bar value={h.energy} max={h.maxEnergy} color="linear-gradient(90deg,#3a7bff,#4ff2ff)" className="mt-1" />
            <Bar value={h.stamina} max={h.maxStamina} color="linear-gradient(90deg,#9dff6a,#fff58a)" className="mt-1 !h-[6px] w-4/5" />
            <Bar value={h.xp} max={h.xpNeed} color="#c77dff" className="mt-1 !h-[4px] w-3/5" />
            <div className="mt-1 text-[11px] tracking-wider opacity-80">
              {Math.ceil(h.hp)} / {Math.round(h.maxHp)} HP
              {(h.skillPoints > 0 || h.attrPoints > 0) && <span className="ml-2 animate-pulse text-amber-300">▲ Points to spend [{keyName(keys.skills)}]</span>}
            </div>
            <div className="mt-1 flex gap-2 text-[11px] font-bold">
              {h.overdrive > 0 && <span className="text-fuchsia-300">OVERDRIVE {h.overdrive.toFixed(0)}</span>}
              {h.timeSlow > 0 && <span className="text-sky-300">TIME DILATION {h.timeSlow.toFixed(0)}</span>}
              {h.buff > 0 && <span className="text-amber-300">STIM {h.buff.toFixed(0)}</span>}
              {h.counter && <span className="animate-pulse text-white">COUNTER!</span>}
            </div>
          </div>

          {/* quest and currency */}
          <div className="nr-shadow absolute right-3 top-3 max-w-[min(20rem,46vw)] text-right sm:right-5 sm:top-5">
            <div className="text-xs tracking-wider">
              <span className="text-amber-300">◈ {game.data.currency.credits}</span>
              <span className="ml-3 text-fuchsia-300">✦ {game.data.currency.shards}</span>
              <span className="ml-3 text-emerald-300">❖ {game.data.currency.scrip}</span>
            </div>
            {h.quest && (
              <div className="mt-2 border-r-2 border-fuchsia-400 bg-gradient-to-l from-black/60 to-transparent py-1 pl-6 pr-2">
                <div className="text-sm font-bold italic">{h.quest.title}</div>
                <div className="text-xs">{h.quest.text} {h.quest.progress && <b className="text-cyan-300">{h.quest.progress}</b>}</div>
              </div>
            )}
            {h.trial && <div className="mt-2 text-xl font-black text-emerald-300">{h.trial.time.toFixed(1)}s · ring {h.trial.ring + 1}/{h.trial.total}</div>}
            {game.settings.showFps && <div className="text-[10px] opacity-60">{h.fps} FPS</div>}
          </div>

          {h.marker && (
            <div className="nr-shadow absolute -translate-x-1/2 -translate-y-1/2 text-center text-amber-300" style={{ left: `${h.marker.x * 100}%`, top: `${h.marker.y * 100}%` }}>
              <div className="text-xl leading-none">{h.marker.edge ? "◈" : "▼"}</div>
              <div className="text-[10px]">{Math.round(h.marker.dist)}m</div>
            </div>
          )}

          {h.boss && (
            <div className="nr-shadow absolute left-1/2 top-32 w-[min(40rem,90vw)] -translate-x-1/2 text-center 2xl:top-5">
              <div className="text-sm font-black italic tracking-[0.3em]">{h.boss.name} <span className="text-xs font-normal opacity-70">— {h.boss.title} · Phase {h.boss.phase + 1}</span></div>
              <Bar value={h.boss.hp} max={h.boss.max} color={h.boss.shielded ? "#8ff6ff" : "linear-gradient(90deg,#c8102e,#ff4fd8)"} className="!h-[12px]" />
              <Bar value={h.boss.poise} max={1} color="#ffd166" className="mx-auto mt-[2px] !h-[4px] w-3/4" />
              <div className="text-[10px] opacity-75">{h.boss.weakness}</div>
            </div>
          )}

          {h.combo > 1 && (
            <div className="nr-shadow absolute right-6 top-1/3 text-right italic">
              <div className="text-4xl font-black text-cyan-200">{h.combo}</div>
              <div className="text-xs tracking-[0.3em]">HITS</div>
            </div>
          )}

          {h.aiming && <div className="absolute left-1/2 top-1/2 h-5 w-5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-cyan-200"><div className="absolute left-1/2 top-1/2 h-1 w-1 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white" /></div>}

          {/* loadout */}
          {!game.settings.touch && (
            <div className="nr-shadow absolute bottom-4 right-4 flex flex-col items-end gap-1">
              <div className="flex gap-1">
                {WEAPON_ORDER.map((w, i) => game.data.weapons.includes(w) && (
                  <div key={w} className={`border px-2 py-0.5 text-[10px] ${h.weapon === w ? "border-cyan-300 bg-cyan-400/25 font-bold" : "border-white/20 bg-black/40"}`}>{i + 1}</div>
                ))}
              </div>
              <div className="text-sm font-bold italic">{WEAPONS[h.weapon as keyof typeof WEAPONS].name}</div>
              <div className="text-[11px] opacity-80">[{keyName(keys.skill)}] {WEAPONS[h.weapon as keyof typeof WEAPONS].skillName} {h.skillCd > 0 ? `· ${h.skillCd.toFixed(0)}s` : "· ready"}</div>
              <div className="flex items-center gap-2">
                <span className="text-[11px]">[{keyName(keys.heal)}] Med-Gel ×{h.medgel}</span>
                <span className="text-[11px]">[{keyName(keys.restore)}] Cell ×{h.cell}</span>
                <div className="relative grid h-14 w-14 place-items-center border-2 bg-black/60 text-2xl" style={{ borderColor: ability?.color, opacity: h.ability.ready ? 1 : 0.5 }}>
                  {ability?.icon}
                  {h.ability.cd > 0 && <div className="absolute inset-x-0 bottom-0 bg-black/75" style={{ height: `${Math.min(100, (h.ability.cd / h.ability.max) * 100)}%` }} />}
                  {h.ability.cd > 0 && <span className="absolute text-sm font-bold">{Math.ceil(h.ability.cd)}</span>}
                  <span className="absolute -left-1 -top-2 bg-black px-1 text-[9px]">{keyName(keys.ability)}</span>
                </div>
              </div>
              <div className="text-[11px]">{ability?.name}</div>
            </div>
          )}

          {h.speed !== null && <div className="nr-shadow absolute bottom-24 left-1/2 -translate-x-1/2 text-3xl font-black italic">{Math.round(h.speed)} <span className="text-sm">km/h</span></div>}

          {h.prompt && !dlg && (
            <div className="absolute bottom-[22%] left-1/2 -translate-x-1/2 whitespace-nowrap border border-cyan-300/60 bg-black/70 px-4 py-1.5 text-sm">
              <b className="mr-2 text-cyan-300">[{keyName(keys.interact)}]</b>{h.prompt}
            </div>
          )}
          {game.tutorial && !dlg && <div className="nr-shadow absolute bottom-24 left-1/2 w-[min(36rem,70vw)] -translate-x-1/2 bg-black/55 px-3 py-1 text-center text-xs sm:bottom-4">{game.tutorial}</div>}
        </>
      )}

      <div className="absolute left-3 top-44 space-y-1">
        <AnimatePresence>
          {game.toasts.map((t) => (
            <motion.div key={t.id} initial={{ opacity: 0, x: -30 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }} className="nr-shadow max-w-xs border-l-2 border-cyan-300 bg-black/60 px-3 py-1 text-xs">{t.text}</motion.div>
          ))}
        </AnimatePresence>
      </div>

      <AnimatePresence>
        {game.bannerText && !cine && (
          <motion.div key={game.bannerText.title} initial={{ opacity: 0, scaleX: 0.6 }} animate={{ opacity: 1, scaleX: 1 }} exit={{ opacity: 0 }} className="absolute inset-x-0 top-[20%] bg-gradient-to-r from-transparent via-black/70 to-transparent py-2 text-center">
            <div className="nr-title text-3xl sm:text-4xl">{game.bannerText.title}</div>
            <div className="text-xs tracking-widest">{game.bannerText.sub}</div>
          </motion.div>
        )}
      </AnimatePresence>

      {game.barkText && !dlg && !cine && !game.panel && (
        <div className="nr-shadow absolute bottom-[30%] left-1/2 w-[min(34rem,80vw)] -translate-x-1/2 text-center text-sm"><b className="text-cyan-300">LYRA </b>{game.barkText.text}</div>
      )}

      {game.wheelOpen && (
        <div className="absolute inset-0 grid place-items-center bg-black/30">
          <div className="relative h-72 w-72 rounded-full border border-fuchsia-300/40 bg-black/55">
            {game.data.wheel.map((id, i) => {
              const a = ABILITY_MAP[id];
              const ang = (i / game.data.wheel.length) * Math.PI * 2;
              const on = game.wheelPick === id;
              return (
                <div key={id} className="absolute grid h-16 w-16 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border-2 bg-[#120a28] text-2xl" style={{ left: `${50 + Math.sin(ang) * 40}%`, top: `${50 - Math.cos(ang) * 40}%`, borderColor: a.color, transform: `translate(-50%,-50%) scale(${on ? 1.28 : 1})`, boxShadow: on ? `0 0 22px ${a.color}` : "none" }}>{a.icon}</div>
              );
            })}
            <div className="absolute inset-0 grid place-items-center text-center text-sm font-bold">{ABILITY_MAP[game.wheelPick]?.name}<br />{ABILITY_MAP[game.wheelPick]?.cost} EN</div>
          </div>
        </div>
      )}

      {cine && (
        <div className="pointer-events-auto absolute inset-0" onClick={() => (cine.t = cine.duration)}>
          <div className="absolute inset-x-0 top-0 h-[11%] bg-black" />
          <div className="absolute inset-x-0 bottom-0 h-[17%] bg-black" />
          <motion.div initial={{ x: -80, opacity: 0 }} animate={{ x: 0, opacity: 1 }} className="nr-shadow absolute bottom-[21%] left-8">
            <div className="nr-title text-4xl sm:text-6xl">{cine.title}</div>
            <div className="text-sm tracking-[0.35em]">{cine.subtitle}</div>
          </motion.div>
          {line && (
            <div className="absolute inset-x-0 bottom-[5%] px-6 text-center text-sm sm:text-base">
              <b style={{ color: SPEAKERS[line.who]?.color }}>{game.speakerName(line.who)}: </b>{line.text}
            </div>
          )}
          <div className="absolute bottom-1 right-3 text-[10px] opacity-60">Space / click to skip</div>
        </div>
      )}

      {dlg && !cine && !game.panel && line && (
        <div className="pointer-events-auto absolute inset-0 flex flex-col justify-end" onClick={() => game.advanceDialogue()}>
          <motion.div initial={{ y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="nr-panel mx-auto mb-5 w-[min(46rem,94vw)] p-4">
            <div className="flex gap-4">
              <div className="grid h-16 w-16 shrink-0 place-items-center border-2 text-2xl font-black italic" style={{ borderColor: SPEAKERS[line.who]?.color, color: SPEAKERS[line.who]?.color }}>{game.speakerName(line.who)[0]}</div>
              <div className="flex-1">
                <div className="font-bold" style={{ color: SPEAKERS[line.who]?.color }}>{game.speakerName(line.who)} <span className="text-[10px] font-normal uppercase opacity-60">{SPEAKERS[line.who]?.role}</span></div>
                <p className="mt-1 text-sm sm:text-base">{line.text}</p>
              </div>
            </div>
            {dlg.choosing ? (
              <div className="mt-3 flex flex-col gap-2">
                {dlg.conv.choices!.map((c, i) => (
                  <button key={i} className="nr-btn !text-left !normal-case !text-sm" onClick={(e) => {
                    e.stopPropagation();
                    game.chooseDialogue(i);
                  }}>{i + 1}. {c.text}</button>
                ))}
              </div>
            ) : (
              <div className="mt-2 text-right text-[11px] opacity-60">Click / {keyName(keys.interact)} to continue ▶</div>
            )}
          </motion.div>
        </div>
      )}

      {game.settings.touch && showHud && !dlg && <TouchControls game={game} />}
    </div>
  );
}
