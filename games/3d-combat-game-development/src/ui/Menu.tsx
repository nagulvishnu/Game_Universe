import type { CSSProperties } from "react";
import { CHARACTERS, WEAPONS, characterFor, getSkills } from "../game/data";
import type { HudState } from "../game/data";
import type { Game } from "../game/engine";
import { CharacterArt } from "./CharacterArt";
import { Icon, skillIcon } from "./Icons";

const skillOrder = [0, 1, 2, 4, 5, 6, 3];

export function Menu({ hud, game }: { hud: HudState; game: () => Game }) {
  const c = characterFor(hud.character);
  const skills = getSkills(c.id);
  const weapon = WEAPONS.find((w) => w.id === hud.starterWeapon) ?? WEAPONS[0];
  const hasRecord = hud.record.score > 0 || hud.record.wave > 0 || hud.record.combo > 0;
  return <section className="rift-menu" aria-label="Riftbreaker menu" style={{ "--accent": c.css } as CSSProperties}>
    <div className="rift-menu__inner">
      <header className="rift-menu__header">
        <div className="rift-brand">
          <div className="rift-kicker"><i /> 3D ARENA COMBAT <span> / </span> SURVIVE THE RIFT</div>
          <h1>RIFT<span>BREAKER</span><b>.</b></h1>
          <p>One arena. Endless enemies. Make every hit count.</p>
        </div>
        <div className="rift-record" aria-label="Personal best">
          <span><Icon name="ult" /> Personal best</span>
          {hasRecord ? <div><b>{hud.record.score.toLocaleString()}</b><small>Wave {hud.record.wave} <i>·</i> Combo {hud.record.combo}</small></div> : <div><b>—</b><small>Personal best: no runs recorded yet</small></div>}
        </div>
        <button className="rift-fight" onClick={() => game().start()}><span>Fight</span><Icon name="chevron" /></button>
      </header>

      <div className="rift-menu__body">
        <div className="rift-main">
          <section aria-labelledby="rift-characters-title">
            <div className="rift-section-title"><h2 id="rift-characters-title"><span>01</span> Choose your breaker</h2><p>Three heroes. Three ways to fight.</p></div>
            <div className="rift-characters">
              {CHARACTERS.map((hero) => <button key={hero.id} type="button" aria-label={`Select ${hero.name}`} aria-description={`${hero.role}. ${hero.passiveDesc}`} aria-pressed={c.id === hero.id} onClick={() => game().selectCharacter(hero.id)} className={`rift-character ${c.id === hero.id ? "is-selected" : ""}`} style={{ "--card-accent": hero.css } as CSSProperties}>
                <div className="rift-character__art"><CharacterArt character={hero} /></div>
                <div className="rift-character__text"><span>{hero.role}</span><b>{hero.name}</b><small>{hero.title}</small><em>{hero.id === "kael" ? "15% damage resist" : hero.id === "nyx" ? "3 dodges · +18% speed" : "15% faster cooldowns"}</em></div>
                <span className="rift-character__check">{c.id === hero.id ? <Icon name="check" /> : <span>0{CHARACTERS.indexOf(hero) + 1}</span>}</span>
              </button>)}
            </div>
          </section>

          <section aria-labelledby="rift-weapons-title">
            <div className="rift-section-title"><h2 id="rift-weapons-title"><span>02</span> Starter weapon</h2><p>Switch any time with 1–5 / wheel.</p></div>
            <div className="rift-weapons">
              {WEAPONS.map((w, i) => <button key={w.id} type="button" aria-label={`Starter weapon: ${w.name}`} aria-pressed={hud.starterWeapon === w.id} onClick={() => game().selectStarterWeapon(w.id)} title={`${w.primary}. Special: ${w.secondary}.`} className={`rift-weapon ${hud.starterWeapon === w.id ? "is-selected" : ""}`} style={{ "--weapon-accent": w.css } as CSSProperties}>
                <div><Icon name={w.id} /><kbd>{i + 1}</kbd></div><b>{w.name}</b><small>{w.primary}</small>
              </button>)}
            </div>
          </section>

          <section aria-labelledby="rift-skills-title">
            <div className="rift-section-title"><h2 id="rift-skills-title"><span>03</span> Your abilities</h2><p>Shared skills + your hero’s signature and ultimate.</p></div>
            <div className="rift-skills">
              {skillOrder.map((index) => {
                const s = skills[index];
                const cd = Math.round(s.cd * c.cooldown * 10) / 10;
                return <div key={s.id} className={`rift-skill ${s.id === "signature" || s.id === "ult" ? "is-hero" : ""}`} title={s.desc}>
                  <div className="rift-skill__icon"><Icon name={skillIcon(s, c.id)} /></div><div><b>{s.name}</b><small>{s.desc}</small></div><kbd>{s.key}</kbd><span>{s.cd ? `${cd}s` : "100 rage"}</span>
                </div>;
              })}
            </div>
          </section>
        </div>

        <aside className="rift-side">
          <section className="rift-profile" aria-label={`${c.name} details`}>
            <div className="rift-profile__top"><span><i /> SELECTED BREAKER</span><span>0{CHARACTERS.indexOf(c) + 1} / 03</span></div>
            <div className="rift-profile__hero"><div><span>{c.role}</span><h2>{c.name}</h2><p>{c.title}</p></div><CharacterArt character={c} /></div>
            <p className="rift-profile__description">{c.description}</p>
            <div className="rift-stats">
              <div><span>Health</span><b>{c.hp}</b></div><div><span>Speed</span><b>{Math.round(c.speed * 100)}<small>%</small></b></div><div><span>Damage</span><b>{Math.round(c.damage * 100)}<small>%</small></b></div><div><span>Crit</span><b>{Math.round(c.crit * 100)}<small>%</small></b></div>
            </div>
            <div className="rift-passive"><div><Icon name={c.id === "kael" ? "shield" : c.id === "nyx" ? "shadow" : "flare"} /></div><div><span>PASSIVE · {c.passive}</span><p>{c.passiveDesc}</p></div></div>
            <div className="rift-profile__weapon"><Icon name={weapon.id} /><div><span>STARTER WEAPON</span><b>{weapon.name} <small>· {weapon.secondary}</small></b></div></div>
          </section>

          <section className="rift-guide" aria-label="Controls and tips">
            <div className="rift-section-title"><h2><span>04</span> Field guide</h2></div>
            <div className="rift-controls">
              <span><kbd>WASD</kbd> Move</span><span><kbd>Mouse</kbd> Aim</span><span><kbd>LMB / J</kbd> Attack</span><span><kbd>RMB / K</kbd> Special</span><span><kbd>Space</kbd> Dodge</span><span><kbd>Esc / P</kbd> Pause</span><span><kbd>M</kbd> Mute</span>
            </div>
            <p><b>Perfect dodge:</b> dodge through an attack at the last moment for slow motion. Frozen enemies take +30% damage.</p>
            <p><b>Rift Surges begin on wave 2.</b> Stand inside the ring to seal it for Overdrive, or leave it to erupt and fight reinforcements.</p>
            <p><b>Rift Contracts:</b> Complete optional Rift Contracts for score and rage. Choose blessings between waves; press <kbd>1–3</kbd> to pick or <kbd>R</kbd> to reroll.</p>
          </section>
        </aside>
      </div>
      <footer className="rift-menu__footer"><span><i /> THE RIFT IS WAITING.</span><span>Built for keyboard &amp; mouse · touch controls supported</span></footer>
    </div>
  </section>;
}
