import type { ReactNode, SVGProps } from "react";

export type IconName = "hoverboard" | "compass" | "play" | "new" | "save" | "settings" | "back" | "inventory" | "character" | "map" | "journal" | "craft" | "bestiary" | "pause" | "attack" | "heavy" | "block" | "dodge" | "jump" | "interact" | "potion" | "sprint" | "crouch" | "dive" | "horse" | "griffin" | "boat" | "pet" | "more" | "close" | "chevron" | "coin" | "sun" | "moon" | "lock";

const paths: Record<IconName, ReactNode> = {
  compass: <><circle cx="12" cy="12" r="9"/><path d="m15.8 8.2-2.3 5.3-5.3 2.3 2.3-5.3 5.3-2.3Z"/><path d="M12 1v2m0 18v2M1 12h2m18 0h2"/></>,
  play: <path d="m9 5 11 7-11 7V5Z"/>,
  new: <><path d="M12 3v18M3 12h18"/><path d="M5 5l2 2m10 10 2 2M19 5l-2 2M7 17l-2 2"/></>,
  save: <><path d="M5 3h12l4 4v13a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V5a2 2 0 0 1 2-2Z"/><path d="M7 3v6h9V3M7 21v-8h10v8m-3-16v2"/></>,
  settings: <><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 0 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 0 1-4 0v-.2a1.7 1.7 0 0 0-1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 0 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 0 1 0-4h.2a1.7 1.7 0 0 0 1.5-1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 0 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3h.1a1.7 1.7 0 0 0 1-1.5V3a2 2 0 0 1 4 0v.2a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 0 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8v.1a1.7 1.7 0 0 0 1.5 1H21a2 2 0 0 1 0 4h-.2a1.7 1.7 0 0 0-1.5 1Z"/></>,
  back: <path d="m12 19-7-7 7-7m-7 7h15"/>,
  inventory: <><path d="M9 6V4a3 3 0 0 1 6 0v2M6 6h12a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2Z"/><path d="M4 11h16m-10 4h4m-2-2v4"/></>,
  character: <><circle cx="12" cy="8" r="4"/><path d="M4 21v-2a5 5 0 0 1 5-5h6a5 5 0 0 1 5 5v2M8 21v-3m8 3v-3"/></>,
  map: <><path d="m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3V6Z"/><path d="M9 3v15m6-12v15m-4-9 2 2 3-3"/></>,
  journal: <><path d="M5 3h14a1 1 0 0 1 1 1v17H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Zm0 0v15m-1 3a2 2 0 0 1 2-2h14M9 8h7m-7 4h5"/></>,
  craft: <><path d="M9 3h6m-5 0v6l-5 9a2 2 0 0 0 2 3h10a2 2 0 0 0 2-3l-5-9V3M8 15h8"/><path d="M11 18h2"/></>,
  bestiary: <><path d="M8 13c-2 2-4 4-3 6 1 2 3 0 7 0s6 2 7 0c1-2-1-4-3-6-2-2-6-2-8 0Z"/><path d="M6 10c-2 0-3-2-2-4s3-2 4 0 0 4-2 4Zm12 0c2 0 3-2 2-4s-3-2-4 0 0 4 2 4ZM10 7c-1 0-2-1-2-3s3-2 4 0 0 3-2 3Zm4 0c1 0 2-1 2-3s-3-2-4 0 0 3 2 3Z"/></>,
  pause: <><path d="M8 5v14m8-14v14"/><path d="M5 5h3m8 0h3M5 19h3m8 0h3"/></>,
  attack: <><path d="m14 3 7 0v7L10 21l-7-7L14 3Z"/><path d="m8 13 3 3m-5 1 4 4M4 20l-1 1m11-12 4-4"/></>,
  heavy: <><path d="m17 3 4 4-9 9-4-4 9-9ZM3 13l8 8M4 20l-1 1m8-9 2 2M14 4l6 6"/><path d="M3 4v4m-2-2h4m13 13v3m-1.5-1.5h3"/></>,
  block: <><path d="M12 22s7-4 7-11V5l-7-3-7 3v6c0 7 7 11 7 11Z"/><path d="M12 7v10m-4-6 4 3 4-3"/></>,
  dodge: <><path d="M3 13a8 8 0 0 1 13-6l3 3m0-6v6h-6M21 11a8 8 0 0 1-13 6l-3-3m0 6v-6h6"/></>,
  jump: <><path d="M12 20V4m-6 6 6-6 6 6M5 20h14"/></>,
  interact: <><path d="M9 12V5a2 2 0 0 1 4 0v6m0-2a2 2 0 0 1 4 0v3m0-1a2 2 0 0 1 4 0v3c0 5-3 8-7 8h-1c-2 0-3-1-4-2l-5-6a2 2 0 0 1 3-2l2 2"/></>,
  potion: <><path d="M9 3h6m-5 0v6l-4 7a3 3 0 0 0 3 5h6a3 3 0 0 0 3-5l-4-7V3M8 15h8"/><path d="M12 16v3m-1.5-1.5h3"/></>,
  sprint: <><path d="M11 6a2 2 0 1 0 4 0 2 2 0 0 0-4 0ZM11 10l-3 4m3-4 4 3 3 1m-7-4 1 6-4 5m4-5 4 5M3 8h4m-5 4h4m-2 4h2"/></>,
  crouch: <><circle cx="15" cy="5" r="2"/><path d="m12 9-4 4 4 2-3 5m3-5 4 2 3 3M12 9l4 2 3-1M3 21h18"/></>,
  dive: <><path d="M12 3v12m-5-5 5 5 5-5M4 17c2-2 4 2 6 0s4 2 6 0 4 2 4 2M4 21c2-2 4 2 6 0s4 2 6 0 4 2 4 2"/></>,
  horse: <><path d="M7 21v-6l-3-2 1-4 4-3 1-3 2 2 3 1 2 3 3 2-1 3-4-1-2 3v5M8 10h1m3 3 2 3m-7 1h3"/></>,
  griffin: <><path d="M3 13c4 0 5-3 6-6 2 2 3 3 6 3 3 0 4-3 6-4-1 6-4 10-9 12-5-2-8-6-9-5Z"/><path d="M12 18v3m-3 0h6M6 9 3 5m15 4 3-4"/></>,
  hoverboard: <><path d="M2.5 16.5h19c1.2 0 1.6 1.2.7 1.9L19 20H5l-3.2-1.6c-.9-.7-.5-1.9.7-1.9Z"/><path d="M7 11.5v5m10-5v5M8.5 8.5h7"/></>,
  boat: <><path d="M3 15h18l-3 5H6l-3-5Zm9-11v11m0-11 6 8h-6M12 4 6 12h6M3 22c2-2 4 2 6 0s4 2 6 0 4 2 6 0"/></>,
  pet: <><path d="M4 3l5 4h6l5-4-1 9-3 6-4 3-4-3-3-6-1-9Z"/><path d="m5 12 4 1 3 4 3-4 4-1M9 10h.01M15 10h.01m-4 7h2"/></>,
  more: <><circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/></>,
  close: <path d="m6 6 12 12M18 6 6 18"/>,
  chevron: <path d="m9 5 7 7-7 7"/>,
  coin: <><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><path d="M12 9v6m-2-4 2-2 2 2"/></>,
  sun: <><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M19 5l-1.5 1.5m-11 11L5 19"/></>,
  moon: <path d="M20.5 15A9 9 0 0 1 9 3.5 9 9 0 1 0 20.5 15Z"/>,
  lock: <><rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3m-4 4v3"/></>,
};

export function UiIcon({ name, size = 22, ...props }: SVGProps<SVGSVGElement> & { name: IconName; size?: number }) {
  return <svg xmlns="http://www.w3.org/2000/svg" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false" {...props}>{paths[name]}</svg>;
}
