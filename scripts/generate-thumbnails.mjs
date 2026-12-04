#!/usr/bin/env node
/**
 * Generate bespoke 16:10 vector key-art thumbnails (1200x750) for every game in /games.
 *
 * Pure visual key-art — no baked Verdana title bars that clash with card chrome
 * or duplicate the title rendered immediately below each card.
 */

import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const GAMES_DIR = path.join(ROOT, "games");

function hashString(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const THEMES = {
  drop: {
    bg0: "#050916",
    bg1: "#0d1f3c",
    bg2: "#161132",
    c1: "#38e8ff",
    c2: "#ff5e9c",
    c3: "#ffd269",
  },
  horror: {
    bg0: "#050308",
    bg1: "#180712",
    bg2: "#0b0d17",
    c1: "#ff2d55",
    c2: "#ffb36b",
    c3: "#9d4edd",
  },
  racing: {
    bg0: "#060515",
    bg1: "#1b0b36",
    bg2: "#0a1c36",
    c1: "#ff3df2",
    c2: "#35e6ff",
    c3: "#ffbe55",
  },
  flight: {
    bg0: "#040816",
    bg1: "#0c2246",
    bg2: "#15163a",
    c1: "#5ce1ff",
    c2: "#8f7bff",
    c3: "#ff9e64",
  },
  blade: {
    bg0: "#070612",
    bg1: "#1d0e2e",
    bg2: "#0c182c",
    c1: "#ff5d8f",
    c2: "#48e5ff",
    c3: "#ffe07d",
  },
  monarch: {
    bg0: "#040510",
    bg1: "#130d33",
    bg2: "#091b2e",
    c1: "#9d7bff",
    c2: "#35e6ff",
    c3: "#e879f9",
  },
  mecha: {
    bg0: "#050811",
    bg1: "#101f36",
    bg2: "#1f1229",
    c1: "#ff7a2d",
    c2: "#38e8ff",
    c3: "#ffd24d",
  },
  sports: {
    bg0: "#040a18",
    bg1: "#0c2642",
    bg2: "#181338",
    c1: "#35e6ff",
    c2: "#52ffa8",
    c3: "#ffd24d",
  },
  strategy: {
    bg0: "#060814",
    bg1: "#1a1736",
    bg2: "#122238",
    c1: "#ffb24d",
    c2: "#5ce1ff",
    c3: "#a78bfa",
  },
  world: {
    bg0: "#040b16",
    bg1: "#0b2838",
    bg2: "#16163a",
    c1: "#3fe0a0",
    c2: "#38c8ff",
    c3: "#c084fc",
  },
};

function pickArchetype(meta) {
  const text = [meta.id, meta.title, meta.genre, meta.category, ...(meta.tags || [])]
    .join(" ")
    .toLowerCase();

  if (/horror|granny|nightmare/.test(text)) return "horror";
  if (/battle.?royale|dropzone|last-drop/.test(text)) return "drop";
  if (/racing|turbo|bike|taxi|ride-to-riches/.test(text)) return "racing";
  if (/flight|starfall|skybound|skybreakers|space/.test(text)) return "flight";
  if (/badminton|tennis|sports|beyclash/.test(text)) return "sports";
  if (/chess|bastion|strategy|tower-defense/.test(text)) return "strategy";
  if (/demon-slayer|naruto|shadowstrike|chaos-breaker|anime-clash|fighting/.test(text)) return "blade";
  if (/solo-leveling|dungeon|tower-of-infinity|demon-lord|stickverse|eclipse/.test(text)) return "monarch";
  if (/mech|colossus|sniper|neon-front|hero-city|shooter/.test(text)) return "mecha";
  return "world";
}

function paletteVariant(base, rng) {
  // Subtle deterministic hue shift via swapping c1/c2 on ~40% of worlds so
  // games sharing an archetype still feel unmistakably distinct.
  if (rng() > 0.58) {
    return { ...base, c1: base.c2, c2: base.c1 };
  }
  return base;
}

function renderStars(rng, count, maxY = 560) {
  const parts = [];
  for (let i = 0; i < count; i++) {
    const x = (rng() * 1200).toFixed(1);
    const y = (rng() * maxY).toFixed(1);
    const r = (0.7 + rng() * 2.1).toFixed(2);
    const op = (0.2 + rng() * 0.7).toFixed(2);
    parts.push(`<circle cx="${x}" cy="${y}" r="${r}" fill="#eef6ff" opacity="${op}"/>`);
  }
  return parts.join("");
}

function renderMountainLayer(rng, baseY, amp, color, opacity, steps = 9) {
  const pts = [`0,750`, `0,${baseY.toFixed(0)}`];
  for (let i = 1; i < steps; i++) {
    const x = (1200 / steps) * i;
    const y = baseY - (0.25 + rng() * 0.75) * amp * Math.sin((i / steps) * Math.PI + 0.25);
    pts.push(`${x.toFixed(0)},${y.toFixed(0)}`);
  }
  pts.push(`1200,${(baseY + (rng() - 0.5) * 40).toFixed(0)}`, `1200,750`);
  return `<polygon points="${pts.join(" ")}" fill="${color}" opacity="${opacity}"/>`;
}

function renderHudFrame(p) {
  return `
    <g opacity="0.42" fill="none" stroke="${p.c1}" stroke-width="1.5">
      <path d="M36 78 V36 H78"/>
      <path d="M1122 36 H1164 V78"/>
      <path d="M36 672 V714 H78"/>
      <path d="M1122 714 H1164 V672"/>
    </g>
    <rect x="1" y="1" width="1198" height="748" fill="none" stroke="${p.c1}" stroke-opacity="0.22" stroke-width="2"/>
  `;
}

function buildScene(archetype, p, rng) {
  const cx = Math.round(520 + (rng() - 0.5) * 180);
  const cy = Math.round(320 + (rng() - 0.5) * 60);

  switch (archetype) {
    case "drop": {
      const podX = cx;
      return `
        <circle cx="${cx}" cy="${cy}" r="220" fill="none" stroke="${p.c1}" stroke-opacity="0.22" stroke-width="2" stroke-dasharray="10 8"/>
        <circle cx="${cx}" cy="${cy}" r="145" fill="none" stroke="${p.c2}" stroke-opacity="0.32" stroke-width="2"/>
        <polygon points="${podX - 110},0 ${podX + 110},0 ${podX + 26},590 ${podX - 26},590" fill="url(#beam)" opacity="0.72"/>
        <line x1="${podX}" y1="0" x2="${podX}" y2="610" stroke="#ffffff" stroke-width="4" opacity="0.85"/>
        <g transform="translate(${podX}, ${cy - 20})">
          <polygon points="0,-46 34,12 18,46 -18,46 -34,12" fill="#0d172a" stroke="${p.c1}" stroke-width="3"/>
          <polygon points="0,-24 14,8 0,24 -14,8" fill="${p.c1}" opacity="0.9"/>
          <circle cx="0" cy="64" r="22" fill="${p.c3}" opacity="0.55" filter="url(#soft)"/>
        </g>
        <g stroke="${p.c2}" stroke-opacity="0.45" stroke-width="3" stroke-linecap="round">
          <line x1="${podX - 240}" y1="120" x2="${podX - 170}" y2="330"/>
          <line x1="${podX + 230}" y1="90" x2="${podX + 165}" y2="310"/>
          <line x1="${podX + 320}" y1="180" x2="${podX + 255}" y2="380"/>
        </g>
        ${renderMountainLayer(rng, 560, 150, "#0b1730", 0.85, 10)}
        ${renderMountainLayer(rng, 635, 110, "#050915", 0.96, 8)}
        <ellipse cx="${podX}" cy="605" rx="180" ry="26" fill="${p.c1}" opacity="0.38" filter="url(#soft)"/>
      `;
    }

    case "horror": {
      return `
        <circle cx="770" cy="235" r="155" fill="${p.c1}" opacity="0.24" filter="url(#soft)"/>
        <circle cx="770" cy="235" r="108" fill="url(#sun)"/>
        ${renderMountainLayer(rng, 545, 95, "#140814", 0.88, 8)}
        <!-- Gothic Manor Silhouette -->
        <g transform="translate(560, 520)" fill="#07050c" stroke="${p.c1}" stroke-opacity="0.28" stroke-width="1.5">
          <rect x="-150" y="-130" width="300" height="190"/>
          <polygon points="-175,-130 0,-245 175,-130"/>
          <rect x="-55" y="-235" width="110" height="110"/>
          <polygon points="-72,-235 0,-325 72,-235"/>
          <rect x="-135" y="-195" width="46" height="75"/>
          <polygon points="-145,-195 -112,-255 -79,-195"/>
          <!-- Glowing eerie windows -->
          <rect x="-18" y="-205" width="36" height="52" rx="18" fill="${p.c2}" stroke="none"/>
          <rect x="-105" y="-95" width="28" height="44" rx="4" fill="${p.c1}" opacity="0.85" stroke="none"/>
          <rect x="77" y="-95" width="28" height="44" rx="4" fill="${p.c1}" opacity="0.65" stroke="none"/>
        </g>
        <!-- Twisted foreground silhouettes & mist -->
        <ellipse cx="600" cy="610" rx="540" ry="58" fill="${p.c1}" opacity="0.16" filter="url(#soft)"/>
        <path d="M0 750 L0 460 Q90 420 150 310 L165 320 Q120 425 190 470 L130 510 L140 750 Z" fill="#040308"/>
        <rect x="0" y="620" width="1200" height="130" fill="#040308"/>
      `;
    }

    case "racing": {
      const gridLines = [];
      for (let i = -8; i <= 8; i++) {
        gridLines.push(
          `<line x1="${600 + i * 24}" y1="430" x2="${600 + i * 195}" y2="750" stroke="${p.c1}" stroke-opacity="0.4" stroke-width="2"/>`,
        );
      }
      for (let j = 1; j <= 7; j++) {
        const y = 430 + Math.pow(j / 7, 1.8) * 320;
        gridLines.push(
          `<line x1="0" y1="${y.toFixed(1)}" x2="1200" y2="${y.toFixed(1)}" stroke="${p.c2}" stroke-opacity="${(0.18 + j * 0.07).toFixed(2)}" stroke-width="1.8"/>`,
        );
      }
      const buildings = [];
      for (let x = 40; x < 1140; x += 46) {
        const h = 35 + Math.round(rng() * 125);
        buildings.push(`<rect x="${x}" y="${430 - h}" width="38" height="${h}" fill="#08071a" stroke="${p.c2}" stroke-opacity="0.22"/>`);
      }
      return `
        <circle cx="600" cy="340" r="175" fill="url(#sun)"/>
        <g fill="${p.bg1}">
          <rect x="400" y="345" width="400" height="8"/>
          <rect x="400" y="368" width="400" height="11"/>
          <rect x="400" y="394" width="400" height="14"/>
          <rect x="400" y="422" width="400" height="18"/>
        </g>
        ${buildings.join("")}
        <rect x="0" y="430" width="1200" height="320" fill="#050412"/>
        ${gridLines.join("")}
        <!-- Light trails -->
        <path d="M600 435 Q540 540 240 750" fill="none" stroke="${p.c2}" stroke-width="8" stroke-linecap="round"/>
        <path d="M600 435 Q660 540 960 750" fill="none" stroke="${p.c1}" stroke-width="8" stroke-linecap="round"/>
        <polygon points="600,490 715,575 675,605 525,605 485,575" fill="#0b1024" stroke="${p.c2}" stroke-width="3"/>
        <rect x="515" y="574" width="52" height="12" rx="4" fill="${p.c1}"/>
        <rect x="633" y="574" width="52" height="12" rx="4" fill="${p.c1}"/>
      `;
    }

    case "flight": {
      return `
        <circle cx="900" cy="210" r="145" fill="${p.bg2}" stroke="${p.c1}" stroke-opacity="0.45" stroke-width="2.5"/>
        <ellipse cx="900" cy="210" rx="235" ry="46" transform="rotate(-18 900 210)" fill="none" stroke="${p.c2}" stroke-opacity="0.55" stroke-width="5"/>
        <!-- Contrail & Starfighter -->
        <path d="M120 640 Q420 480 680 320" fill="none" stroke="${p.c1}" stroke-width="18" opacity="0.28" filter="url(#soft)"/>
        <path d="M140 650 Q430 490 680 320" fill="none" stroke="#ffffff" stroke-width="4" opacity="0.85"/>
        <g transform="translate(695, 310) rotate(-31)">
          <polygon points="130,0 -55,-68 -24,-14 -85,-24 -65,0 -85,24 -24,14 -55,68" fill="#0e1930" stroke="${p.c1}" stroke-width="3"/>
          <polygon points="68,0 -8,-14 -8,14" fill="${p.c2}" opacity="0.9"/>
          <circle cx="-72" cy="-12" r="14" fill="${p.c3}"/>
          <circle cx="-72" cy="12" r="14" fill="${p.c3}"/>
        </g>
        ${renderMountainLayer(rng, 610, 90, "#081226", 0.85, 9)}
      `;
    }

    case "blade": {
      return `
        <circle cx="${cx}" cy="295" r="175" fill="url(#sun)" opacity="0.92"/>
        <!-- Dynamic anime slash arcs -->
        <path d="M130 610 Q560 110 1070 210" fill="none" stroke="${p.c1}" stroke-width="26" opacity="0.32" filter="url(#soft)"/>
        <path d="M130 610 Q560 110 1070 210" fill="none" stroke="#ffffff" stroke-width="6" stroke-linecap="round"/>
        <path d="M190 180 Q630 560 1060 470" fill="none" stroke="${p.c2}" stroke-width="20" opacity="0.35" filter="url(#soft)"/>
        <path d="M190 180 Q630 560 1060 470" fill="none" stroke="${p.c2}" stroke-width="5" stroke-linecap="round"/>
        <!-- Warrior crest / emblem silhouette -->
        <g transform="translate(${cx}, 365)">
          <polygon points="0,-135 42,-28 135,0 42,28 0,135 -42,28 -135,0 -42,-28" fill="#090d1c" stroke="${p.c3}" stroke-width="3"/>
          <circle r="28" fill="${p.c1}"/>
        </g>
        ${renderMountainLayer(rng, 600, 120, "#070916", 0.94, 9)}
      `;
    }

    case "monarch": {
      return `
        <!-- Arcane runic rings -->
        <circle cx="600" cy="340" r="230" fill="none" stroke="${p.c1}" stroke-opacity="0.3" stroke-width="2" stroke-dasharray="14 10"/>
        <circle cx="600" cy="340" r="175" fill="none" stroke="${p.c2}" stroke-opacity="0.45" stroke-width="2.5"/>
        <!-- Monolith Portal Gate -->
        <g transform="translate(600, 380)">
          <polygon points="-135,230 -105,-185 -55,-225 -55,230" fill="#090c1d" stroke="${p.c1}" stroke-width="2.5"/>
          <polygon points="135,230 105,-185 55,-225 55,230" fill="#090c1d" stroke="${p.c1}" stroke-width="2.5"/>
          <polygon points="-115,-175 0,-255 115,-175 68,-145 0,-195 -68,-145" fill="#0d1229" stroke="${p.c2}" stroke-width="2.5"/>
          <ellipse cx="0" cy="10" rx="52" ry="165" fill="url(#beam)"/>
          <ellipse cx="0" cy="10" rx="22" ry="120" fill="#ffffff" opacity="0.82"/>
        </g>
        <!-- Floating crystal shards -->
        <polygon points="270,250 292,195 312,255 290,295" fill="${p.c1}" opacity="0.75"/>
        <polygon points="905,230 928,175 948,238 925,278" fill="${p.c2}" opacity="0.75"/>
        ${renderMountainLayer(rng, 615, 95, "#050713", 0.96, 10)}
      `;
    }

    case "mecha": {
      const skyline = [];
      for (let x = 20; x < 1180; x += 68) {
        const h = 90 + Math.round(rng() * 220);
        skyline.push(
          `<rect x="${x}" y="${620 - h}" width="54" height="${h}" fill="#070d1c" stroke="${p.c2}" stroke-opacity="0.22"/>`,
        );
      }
      return `
        ${skyline.join("")}
        <!-- Titan Visor / Tactical Core -->
        <g transform="translate(600, 335)">
          <circle r="195" fill="none" stroke="${p.c2}" stroke-opacity="0.32" stroke-width="2" stroke-dasharray="18 8"/>
          <polygon points="0,-155 148,-52 108,118 0,162 -108,118 -148,-52" fill="#0b1326" stroke="${p.c1}" stroke-width="3.5"/>
          <polygon points="-108,-18 0,24 108,-18 82,-54 0,-22 -82,-54" fill="${p.c1}"/>
          <polygon points="-68,-18 0,8 68,-18 0,-34" fill="#ffffff" opacity="0.88"/>
          <line x1="-240" y1="0" x2="-165" y2="0" stroke="${p.c2}" stroke-width="3"/>
          <line x1="165" y1="0" x2="240" y2="0" stroke="${p.c2}" stroke-width="3"/>
        </g>
        <rect x="0" y="615" width="1200" height="135" fill="#040711"/>
      `;
    }

    case "sports": {
      return `
        <!-- Stadium floodlight beams -->
        <polygon points="120,60 480,650 240,650" fill="${p.c1}" opacity="0.12"/>
        <polygon points="1080,60 960,650 720,650" fill="${p.c2}" opacity="0.12"/>
        <!-- Arena Vortex & Kinetic Arc -->
        <ellipse cx="600" cy="500" rx="430" ry="120" fill="none" stroke="${p.c1}" stroke-opacity="0.5" stroke-width="3"/>
        <ellipse cx="600" cy="500" rx="290" ry="78" fill="none" stroke="${p.c2}" stroke-opacity="0.65" stroke-width="2.5"/>
        <path d="M210 520 Q540 95 940 330" fill="none" stroke="${p.c1}" stroke-width="22" opacity="0.34" filter="url(#soft)"/>
        <path d="M210 520 Q540 95 940 330" fill="none" stroke="#ffffff" stroke-width="6" stroke-linecap="round"/>
        <circle cx="940" cy="330" r="38" fill="${p.c3}" opacity="0.45" filter="url(#soft)"/>
        <circle cx="940" cy="330" r="18" fill="#ffffff" stroke="${p.c1}" stroke-width="5"/>
      `;
    }

    case "strategy": {
      const tiles = [];
      for (let r = -2; r <= 2; r++) {
        for (let c = -3; c <= 3; c++) {
          const tx = 600 + (c - r) * 78;
          const ty = 515 + (c + r) * 34;
          const lit = (r === 0 && c === 0) || (Math.abs(r) + Math.abs(c) === 2 && (c + r) % 2 === 0);
          tiles.push(
            `<polygon points="${tx},${ty - 30} ${tx + 68},${ty} ${tx},${ty + 30} ${tx - 68},${ty}" fill="${lit ? p.c1 : "#0a1226"}" fill-opacity="${lit ? "0.28" : "0.85"}" stroke="${lit ? p.c1 : p.c2}" stroke-opacity="0.55" stroke-width="2"/>`,
          );
        }
      }
      return `
        <circle cx="600" cy="275" r="185" fill="none" stroke="${p.c2}" stroke-opacity="0.28" stroke-width="2" stroke-dasharray="8 8"/>
        ${tiles.join("")}
        <!-- Central Citadel Crown -->
        <g transform="translate(600, 330)">
          <polygon points="0,-165 68,-35 42,135 -42,135 -68,-35" fill="#0d152c" stroke="${p.c1}" stroke-width="3"/>
          <polygon points="0,-130 32,-35 0,95 -32,-35" fill="url(#beam)"/>
          <circle cy="-65" r="16" fill="#ffffff"/>
        </g>
      `;
    }

    case "world":
    default: {
      return `
        <!-- Ringed Planet -->
        <g transform="translate(${cx + 160}, 215)">
          <circle r="118" fill="url(#sun)" opacity="0.9"/>
          <ellipse rx="205" ry="38" transform="rotate(-16)" fill="none" stroke="${p.c2}" stroke-width="5" stroke-opacity="0.65"/>
        </g>
        <!-- Floating World Core -->
        <g transform="translate(${cx - 110}, 315)">
          <circle r="86" fill="${p.c1}" opacity="0.22" filter="url(#soft)"/>
          <polygon points="0,-78 54,0 0,78 -54,0" fill="#0b1d2e" stroke="${p.c1}" stroke-width="3.5"/>
          <polygon points="0,-46 28,0 0,46 -28,0" fill="${p.c1}"/>
        </g>
        ${renderMountainLayer(rng, 505, 145, "#0b2236", 0.78, 9)}
        ${renderMountainLayer(rng, 585, 120, "#071526", 0.9, 10)}
        ${renderMountainLayer(rng, 650, 85, "#040a14", 0.98, 8)}
      `;
    }
  }
}

function generateSvg(meta, folder) {
  const seed = hashString(`${folder}:${meta.id}:${meta.title}`);
  const rng = mulberry32(seed);
  const archetype = pickArchetype(meta);
  const p = paletteVariant(THEMES[archetype], rng);
  const glowX = Math.round(32 + rng() * 36);
  const glowY = Math.round(28 + rng() * 28);
  const safeTitle = String(meta.title).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 750" width="1200" height="750" role="img" aria-label="${safeTitle}">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="0.85" y2="1">
      <stop offset="0%" stop-color="${p.bg0}"/>
      <stop offset="52%" stop-color="${p.bg1}"/>
      <stop offset="100%" stop-color="${p.bg2}"/>
    </linearGradient>
    <radialGradient id="glow" cx="${glowX}%" cy="${glowY}%" r="62%">
      <stop offset="0%" stop-color="${p.c1}" stop-opacity="0.38"/>
      <stop offset="48%" stop-color="${p.c2}" stop-opacity="0.14"/>
      <stop offset="100%" stop-color="${p.bg0}" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="sun" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="${p.c3}"/>
      <stop offset="55%" stop-color="${p.c1}"/>
      <stop offset="100%" stop-color="${p.c2}"/>
    </linearGradient>
    <linearGradient id="beam" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="${p.c2}" stop-opacity="0.05"/>
      <stop offset="50%" stop-color="${p.c1}" stop-opacity="0.65"/>
      <stop offset="100%" stop-color="${p.c3}" stop-opacity="0.95"/>
    </linearGradient>
    <filter id="soft" x="-30%" y="-30%" width="160%" height="160%">
      <feGaussianBlur stdDeviation="24"/>
    </filter>
  </defs>
  <rect width="1200" height="750" fill="url(#bg)"/>
  <rect width="1200" height="750" fill="url(#glow)"/>
  ${renderStars(rng, 42)}
  ${buildScene(archetype, p, rng)}
  ${renderHudFrame(p)}
</svg>
`;
}

let updated = 0;
for (const entry of fs.readdirSync(GAMES_DIR, { withFileTypes: true })) {
  if (!entry.isDirectory() || entry.name.startsWith(".") || entry.name.startsWith("_")) continue;
  const manifestPath = path.join(GAMES_DIR, entry.name, "game.json");
  if (!fs.existsSync(manifestPath)) continue;
  const meta = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  const svg = generateSvg(meta, entry.name);
  fs.writeFileSync(path.join(GAMES_DIR, entry.name, "thumbnail.svg"), svg, "utf8");
  updated++;
}

console.log(`Generated bespoke 16:10 key-art thumbnails for ${updated} games.`);
