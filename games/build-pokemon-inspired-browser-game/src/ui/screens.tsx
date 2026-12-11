import { SPECIES, STARTERS, burstMoveOf } from '../game/data';
import type { Game } from '../game/engine';
import { MonAvatar, TypePill } from './common';

export function TitleScreen({ g }: { g: Game }) {
  const has = g.hasSave();
  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center p-4 text-center">
      <div className="float-slow mb-3">
        <div className="inline-block px-3 py-1 rounded-full bg-amber-300 text-slate-950 font-extrabold text-xs tracking-widest mb-2 border-2 border-slate-900">
          ★ CHRONICLE OF THE STAR CROWN • v2.0 ★
        </div>
        <h1
          className="pixel-font text-3xl sm:text-5xl text-amber-300 leading-snug"
          style={{ textShadow: '0 5px 0 #1d1a33, 0 0 24px rgba(255,210,60,0.55)' }}
        >
          MONSTER QUEST
        </h1>
        <p className="text-sm sm:text-base font-semibold text-slate-900/85 bg-white/75 backdrop-blur px-4 py-1 rounded-full inline-block mt-2 border border-slate-900/20">
          Tame 44 Monsters • Wield Weapon Relics • Unleash Synergy Overdrive &amp; Mega Evolution
        </p>
      </div>

      <div className="card-ui rounded-3xl p-5 sm:p-6 max-w-md w-full mt-2 space-y-3">
        {has && (
          <button
            onClick={() => { g.sfx.click(); g.loadSave(); }}
            className="btn-game w-full py-3 rounded-2xl bg-emerald-400 text-slate-950 font-extrabold text-lg"
          >
            ▶ Continue Journey
          </button>
        )}
        <button
          onClick={() => { g.sfx.click(); g.screen = 'starter'; g.emit(); }}
          className="btn-game w-full py-3 rounded-2xl bg-amber-400 text-slate-950 font-extrabold text-lg"
        >
          ★ New Adventure
        </button>
        <div className="text-xs text-white/75 pt-1 leading-relaxed">
          Move with <b>WASD / Arrows</b> • Talk to Town Elders with <b>Space / E</b> for story &amp; free Relics • Unleash <b>⚡ Burst [Q]</b> &amp; <b>✨ Mega [E]</b> in battle!
        </div>
      </div>
    </div>
  );
}

export function StarterScreen({ g }: { g: Game }) {
  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center p-4 overflow-y-auto">
      <div className="card-ui rounded-3xl p-5 sm:p-6 max-w-3xl w-full">
        <div className="text-center mb-4">
          <div className="text-xs font-bold uppercase tracking-widest text-amber-300">Professor Willow&apos;s Sanctuary — Leafton</div>
          <h2 className="font-extrabold text-2xl sm:text-3xl mt-0.5">Choose Your Partner Monster!</h2>
          <p className="text-xs sm:text-sm text-white/75 mt-1">
            Eight Star Shards slumber in the Gym Badges of Aetheria. Your partner begins with its own 💎 Mega Stone!
          </p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {STARTERS.map((id) => {
            const sp = SPECIES[id];
            const final = SPECIES[SPECIES[sp.evo!.to].evo!.to];
            const burst = burstMoveOf({ uid: '0', sp: id, level: 5, xp: 0, hp: 20 });
            return (
              <div key={id} className="rounded-2xl p-4 bg-white/8 border border-white/20 flex flex-col items-center text-center">
                <MonAvatar sp={id} size={104} />
                <div className="font-extrabold text-lg mt-1">{sp.name}</div>
                <div className="my-1"><TypePill t={sp.types[0]} /></div>
                <p className="text-[11px] text-white/75 leading-snug my-1">{sp.lore}</p>
                <div className="text-[11px] text-amber-200 font-semibold mb-1">⚡ {burst.name}</div>
                <div className="text-[11px] text-white/65 mb-3">Evolves into <b>{final.name}</b> ({final.types.join('/')})</div>
                <button
                  onClick={() => { g.sfx.heal(); g.startNew(id); }}
                  className="mt-auto btn-game w-full py-2 rounded-xl bg-amber-400 text-slate-950 font-extrabold text-sm"
                >
                  Choose {sp.name}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export function EvolutionOverlay({ g }: { g: Game }) {
  const cur = g.curEvo; if (!cur) return null;
  const done = g.evoT > 2.0;
  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-6 flex justify-center px-4">
      <div className="card-ui rounded-2xl px-6 py-3.5 text-center max-w-lg w-full">
        <div className="text-xs uppercase tracking-widest text-amber-300 font-bold">✨ Evolution ✨</div>
        <div className="font-extrabold text-lg sm:text-xl mt-0.5">
          {done
            ? `Congratulations! ${SPECIES[cur.from].name} evolved into ${SPECIES[cur.to].name}!`
            : `What? ${SPECIES[cur.from].name} is evolving!`}
        </div>
      </div>
    </div>
  );
}

export function VictoryScreen({ g }: { g: Game }) {
  const caught = Object.keys(g.p.caught).length;
  const total = Object.keys(SPECIES).length;
  return (
    <div className="absolute inset-0 flex items-center justify-center p-4 overflow-y-auto">
      <div className="card-ui rounded-3xl p-6 max-w-2xl w-full text-center">
        <div className="text-4xl mb-1">👑</div>
        <div className="text-xs font-bold uppercase tracking-widest text-amber-300">Hall of Fame — Star Crown Restored</div>
        <h2 className="pixel-font text-xl sm:text-3xl text-amber-300 mt-1" style={{ textShadow: '0 4px 0 #1d1a33' }}>
          GRAND CHAMPION!
        </h2>
        <p className="text-sm text-white/80 mt-2">
          You conquered all 8 Gyms, united the Star Shards, and triumphed over Champion Aurora!
        </p>
        <div className="flex flex-wrap justify-center gap-3 my-4">
          {g.p.team.map((m) => (
            <div key={m.uid} className="rounded-2xl px-3 py-2 bg-white/8 border border-amber-300/40 flex flex-col items-center">
              <MonAvatar sp={m.sp} size={68} mega item={m.item} />
              <div className="font-extrabold text-xs">{SPECIES[m.sp].name}</div>
              <div className="text-[11px] text-amber-300">Lv.{m.level}</div>
            </div>
          ))}
        </div>
        <div className="grid grid-cols-3 gap-2 text-xs bg-black/30 rounded-2xl p-3 mb-4">
          <div><div className="text-white/60">SCORE</div><div className="font-extrabold text-base text-amber-300">{g.p.score}</div></div>
          <div><div className="text-white/60">CAUGHT</div><div className="font-extrabold text-base text-emerald-300">{caught}/{total}</div></div>
          <div><div className="text-white/60">BADGES</div><div className="font-extrabold text-base text-sky-300">8 / 8 ★</div></div>
        </div>
        <div className="flex flex-wrap justify-center gap-3">
          <button
            onClick={() => { g.sfx.click(); g.screen = 'world'; g.emit(); }}
            className="btn-game px-5 py-2.5 rounded-2xl bg-emerald-400 text-slate-950 font-extrabold"
          >
            Continue Exploring (Catch All {total}!)
          </button>
          <button
            onClick={() => { g.sfx.click(); g.screen = 'starter'; g.emit(); }}
            className="btn-game px-5 py-2.5 rounded-2xl bg-amber-400 text-slate-950 font-extrabold"
          >
            New Game+
          </button>
        </div>
      </div>
    </div>
  );
}
