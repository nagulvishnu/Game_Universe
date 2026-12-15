import type { PoiKind } from '../types';

/** A compact, fictionalized Chennai: block positions preserve existing save/road coordinates. */
export const CHENNAI_LANDMARKS: { id: string; name: string; tamil: string; kind: PoiKind; block: [number, number]; description: string; color: string }[] = [
  { id: 'temple-mylapore', name: 'Mylapore Temple Courtyard', tamil: 'மயிலாப்பூர்', kind: 'temple', block: [2, 6], description: 'Pastel gopuram, pillared mandapam, flower stalls and a quiet courtyard inspired by Mylapore.', color: '#e5a458' },
  { id: 'temple-marundeeswarar', name: 'Thiruvanmiyur Temple', tamil: 'திருவான்மியூர்', kind: 'temple', block: [7, 8], description: 'A second Dravidian-style gateway, striped enclosure and shaded walking court.', color: '#b997df' },
  { id: 'harbor', name: 'Chennai Harbor Gate', tamil: 'சென்னை துறைமுகம்', kind: 'harbor', block: [8, 0], description: 'Working container stacks, gantry cranes, a cargo ship and dockside dispatch.', color: '#37b8c5' },
  { id: 'park-semozhi', name: 'Semmozhi Poonga', tamil: 'செம்மொழிப் பூங்கா', kind: 'park', block: [1, 4], description: 'A botanical-inspired garden with walking paths, a pond, pergolas and seating.', color: '#72b87b' },
  { id: 'park-nageswara', name: 'Nageswara Rao Park', tamil: 'நாகேஸ்வர ராவ் பூங்கா', kind: 'park', block: [4, 5], description: 'A leafy neighborhood park with a circular walking loop and shaded benches.', color: '#72b87b' },
  { id: 'park-adyar', name: 'Adyar Green Park', tamil: 'அடையாறு', kind: 'park', block: [4, 8], description: 'A green pause between fares, with garden paths and a central pond.', color: '#72b87b' },
  { id: 'airport', name: 'Chennai International Airport', tamil: 'சென்னை விமான நிலையம்', kind: 'airport', block: [2, 1], description: 'A glass terminal, curved roof, control tower and correctly oriented aircraft.', color: '#70bedc' },
  { id: 'mall', name: 'Royapettah Avenue Mall', tamil: 'ராயப்பேட்டை', kind: 'mall', block: [6, 2], description: 'A Chennai mall-inspired atrium with a glazed facade, canopy and shopping entrance.', color: '#e5a3ac' },
  { id: 'beach', name: 'Marina Beach Promenade', tamil: 'மெரினா கடற்கரை', kind: 'beach', block: [8, 5], description: 'Lighthouse, fishing boats, palms, a promenade and a broad sandy Bay of Bengal coastline.', color: '#5fc6da' },
  { id: 'railway', name: 'Chennai Central Railway Station', tamil: 'சென்னை சென்ட்ரல்', kind: 'railway', block: [4, 4], description: 'Red-brick heritage-inspired frontage, pale arches and a landmark clock tower.', color: '#dc896d' },
];

export const TEMPLE_BLOCKS = new Set(['2,6', '7,8']);
export const HARBOR_BLOCK = '8,0';
export const LANDMARK_BLOCKS = new Set([...TEMPLE_BLOCKS, HARBOR_BLOCK]);
