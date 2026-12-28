import type { SVGProps } from "react";
import type { CharacterId, SkillDef } from "../game/data";

export function Icon({ name, ...props }: SVGProps<SVGSVGElement> & { name: string }) {
  const paths: Record<string, React.ReactNode> = {
    sword: <><path d="m14.5 3 5.5 1-1 5.5-9 9-4-4z"/><path d="m6 12 6 6m-3-3-5 5m-1-1 2 2M15 8l-5 5"/></>,
    hammer: <><path d="m14 3 7 7-3 3-7-7zM8 9l3 3m-1 2-6 6m0-3 3 3"/><path d="m13 6 5 5m-9 2 3 3"/></>,
    daggers: <><path d="m4 3 5 2-2 9-3 3-1-3zm16 0-5 2 2 9 3 3 1-3zM3 14l5 2m8 0 5-2M8 19l-3 3m11-3 3 3"/></>,
    bow: <><path d="M5 3c11 3 11 15 0 18m0-18 8 9-8 9M3 12h18m-3-3 3 3-3 3"/></>,
    staff: <><path d="M7 21 16 6m-1 0 2-3m-2 3 4 1m-4-1-1-3m1 3-3 2"/><path d="M16 4a3 3 0 1 0 3 3"/><path d="m5 19 4 2"/></>,
    whirl: <><path d="M20 9a8 8 0 1 0-1 8M20 9V4m0 5h-5"/><path d="M15 12a3 3 0 1 0-3 3m0 0h3m-3 0v-3"/></>,
    frost: <><path d="M12 2v20M3.3 7l17.4 10M3.3 17 20.7 7M9 4l3 3 3-3M9 20l3-3 3 3M4 10l4-1-1-4m13 9-4 1 1 4M4 14l4 1-1 4m13-9-4-1 1-4"/></>,
    meteor: <><path d="M14 4 9 9m7-2-5 5m6-1-3 3m3 0-3 3"/><circle cx="8" cy="16" r="4"/><path d="m5 19-2 2"/></>,
    pulse: <><circle cx="12" cy="12" r="3"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2"/><path d="M8 12h8m-4-4v8"/></>,
    siphon: <><path d="M12 3c3 3 5 6 5 9a5 5 0 0 1-10 0c0-3 2-6 5-9zM9 12c0 2 1 3 3 3"/><path d="M5 20c4 2 10 2 14 0M3 17l2 3m14 0 2-3"/></>,
    shield: <><path d="M12 3 4 6v6c0 4 4 7 8 9 4-2 8-5 8-9V6z"/><path d="m9 12 2 2 4-4"/></>,
    shadow: <><path d="M8 3c3 0 5 2 5 5v1c3 1 4 3 4 6v3l3 3H4l3-3v-3c0-3 1-5 4-6V8c0-2-1-4-3-5z"/><path d="M10 12h.01m4 0h.01M12 15v2"/></>,
    flare: <><circle cx="12" cy="12" r="4"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2"/></>,
    ult: <><path d="m12 2 2.5 6 6.5.8-4.8 4.4 1.3 6.4L12 16.4l-5.5 3.2 1.3-6.4L3 8.8 9.5 8z"/><path d="M3 20h3m12 0h3"/></>,
    eclipse: <><path d="M19 15A8 8 0 0 1 9 5a8 8 0 1 0 10 10z"/><path d="M17 3v4m-2-2h4m2 5v3m-1.5-1.5h3"/></>,
    supernova: <><path d="m12 2 1.6 5.4L18 4l-1.8 5.4L22 12l-5.8 1.6L18 20l-4.4-3.4L12 22l-1.6-5.4L6 20l1.8-6.4L2 12l5.8-2.6L6 4l4.4 3.4z"/><circle cx="12" cy="12" r="2"/></>,
    dodge: <><path d="m5 6 6 6-6 6m8-12 6 6-6 6"/></>,
    cycle: <><path d="M20 11a8 8 0 1 0-2 6m2-6V6m0 5h-5"/></>,
    attack: <><path d="m14 3 7 7-3 3-7-7zM9 8l7 7m-7-3-6 6m0-3 3 3M14 7l3 3"/></>,
    special: <><path d="m13 2-8 12h6l-1 8 9-13h-6z"/></>,
    pause: <><path d="M8 5v14m8-14v14"/></>,
    sound: <><path d="M11 5 6 9H3v6h3l5 4zM15 8a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14"/></>,
    muted: <><path d="M11 5 6 9H3v6h3l5 4zM16 9l5 6m0-6-5 6"/></>,
    chevron: <><path d="m9 5 7 7-7 7"/></>,
    check: <><path d="m5 12 4 4L19 6"/></>,
    heart: <><path d="M12 20 4 12C-1 6 7 1 12 7c5-6 13-1 8 5z"/></>,
    target: <><circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3"/></>,
    spark: <><path d="m12 2 2 7 7 3-7 2-2 8-2-8-7-2 7-3z"/></>,
  };
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>{paths[name] ?? paths.spark}</svg>;
}

export function skillIcon(skill: SkillDef, character: CharacterId) {
  if (skill.id === "signature") return character === "kael" ? "shield" : character === "nyx" ? "shadow" : "flare";
  if (skill.id === "ult") return character === "nyx" ? "eclipse" : character === "solara" ? "supernova" : "ult";
  return skill.id;
}
