import { useId } from "react";
import type { CSSProperties } from "react";
import type { CharacterDef } from "../game/data";

export function CharacterArt({ character, className = "" }: { character: CharacterDef; className?: string }) {
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const { id: hero, css } = character;
  const style = { "--portrait-accent": css } as CSSProperties;
  return <svg viewBox="0 0 160 160" className={`character-art ${className}`} style={style} aria-hidden="true">
    <defs>
      <linearGradient id={`${id}-armor`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor={css} stopOpacity=".84"/><stop offset=".48" stopColor={hero === "nyx" ? "#33204d" : hero === "solara" ? "#693a48" : "#263f70"}/><stop offset="1" stopColor="#11172d"/></linearGradient>
      <linearGradient id={`${id}-cape`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor={hero === "nyx" ? "#684392" : hero === "solara" ? "#ac4e48" : "#ae4051"}/><stop offset="1" stopColor="#24162d"/></linearGradient>
      <radialGradient id={`${id}-halo`}><stop offset="0" stopColor={css} stopOpacity=".32"/><stop offset="1" stopColor={css} stopOpacity="0"/></radialGradient>
    </defs>
    <circle cx="80" cy="75" r="70" fill={`url(#${id}-halo)`}/>
    <circle cx="80" cy="75" r="57" fill="none" stroke={css} strokeOpacity=".17" strokeDasharray="2 6"/>
    <path d="M24 142 34 88l18-12 28 9 28-9 18 12 10 54-27 7H51z" fill={`url(#${id}-cape)`} stroke="#11172d" strokeWidth="3"/>
    {hero === "solara" && <><circle cx="80" cy="55" r="39" fill="none" stroke={css} strokeWidth="2" strokeOpacity=".7"/><path d="M80 8v10m-37 8 8 8m66-8-8 8M37 57h8m70 0h8" stroke={css} strokeWidth="2" strokeLinecap="round"/><path d="m80 11 4 8-4 8-4-8z" fill={css}/></>}
    <path d="M48 88 63 77h34l15 11 13 46-18 12H53l-18-12z" fill={`url(#${id}-armor)`} stroke="#11172d" strokeWidth="3"/>
    <path d="M64 81h32l-3 15H67z" fill="#17213c" stroke={css} strokeOpacity=".65"/>
    <path d="m80 91 7 7-7 11-7-11z" fill={css} stroke="#101727" strokeWidth="2"/>
    <path d="M54 105h52m-49 10h46m-42 10h38" stroke={css} strokeOpacity=".28" strokeWidth="2"/>
    {hero === "kael" && <>
      <path d="m52 78-13 7-9 26 19 8 10-28m49-13 13 7 9 26-19 8-10-28" fill={`url(#${id}-armor)`} stroke="#151b31" strokeWidth="3"/>
      <path d="m39 86 13-5 5 9-9 6-15 1m88-11-13-5-5 9 9 6 15 1" fill="none" stroke="#ffcd78" strokeWidth="3"/>
      <path d="M64 35 80 29l16 6 5 24-9 17H68L59 59z" fill={`url(#${id}-armor)`} stroke="#151b31" strokeWidth="3"/>
      <path d="M60 53h40l-3 11H63z" fill="#10182e"/><path d="M64 57h13m6 0h13" stroke={css} strokeWidth="3" strokeLinecap="round"/>
      <path d="M78 29h4l3 19-5 6-5-6z" fill="#d84956" stroke="#16182d" strokeWidth="2"/>
      <path d="m75 67 5 3 5-3" fill="none" stroke={css} strokeOpacity=".6"/>
    </>}
    {hero === "nyx" && <>
      <path d="m51 81-12 8-8 21 15 6 13-23m50-12 12 8 8 21-15 6-13-23" fill="#34204e" stroke="#15172d" strokeWidth="3"/>
      <path d="M53 70 59 40l21-15 21 15 6 30-14 14H67z" fill="#392652" stroke="#17172e" strokeWidth="3"/>
      <path d="m66 44 14-9 14 9 5 20-8 13H69l-8-13z" fill="#10172b" stroke={css} strokeOpacity=".7"/>
      <path d="M68 56h10m4 0h10" stroke={css} strokeWidth="2.5" strokeLinecap="round"/>
      <path d="m73 69 7 3 7-3M59 45l5 25m37-25-5 25" fill="none" stroke={css} strokeOpacity=".5"/>
      <path d="m36 101 8 5-13 29-5-4zm88 0-8 5 13 29 5-4z" fill={css} fillOpacity=".75" stroke="#15172d" strokeWidth="2"/>
    </>}
    {hero === "solara" && <>
      <path d="m51 81-13 9-7 20 15 6 13-23m50-12 13 9 7 20-15 6-13-23" fill={`url(#${id}-armor)`} stroke="#16182d" strokeWidth="3"/>
      <path d="M64 42c4-9 28-9 32 0l3 19-8 16H69l-8-16z" fill="#f2a072" stroke="#251b31" strokeWidth="3"/>
      <path d="M63 43c2-14 31-18 35 2l-9-4-6 6-7-7-8 8-8-1z" fill="#8d3447" stroke="#251b31" strokeWidth="2"/>
      <path d="M64 56h13m6 0h13" stroke="#fff0a4" strokeWidth="2.5" strokeLinecap="round"/>
      <path d="M73 70q7 4 14 0" fill="none" stroke="#762e43" strokeWidth="2"/>
      <path d="M59 45 54 66m47-21 5 21" stroke={css} strokeWidth="2" strokeLinecap="round"/>
      <path d="M121 82v53m-6-49 6-6 6 6-6 6z" stroke={css} strokeWidth="2" fill="#47233b"/>
      <circle cx="121" cy="78" r="4" fill="#ffe19a"/>
    </>}
    <path d="M61 132h38l-5 12H66z" fill="#131a30" stroke={css} strokeOpacity=".55"/>
    <path d="M74 137h12" stroke={css} strokeWidth="2"/>
  </svg>;
}
