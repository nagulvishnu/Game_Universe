import * as THREE from "three";
import { box, cyl, merge, toon } from "../render/geo";

/** The hoverboard is the rider's only mount. It rides the ground and hovers over water and low ground. */
export type HoverState = "ground" | "flying" | "landing";

/** Ground speeds and hover speeds of the hoverboard, in units per second. */
export const HOVER_SPEEDS = { ground: { normal: 14, boost: 22 }, hover: { normal: 24, boost: 36 } } as const;

/** Vertical motion of the hoverboard: Space lifts off, C lands, and the height is capped low. */
export const HOVER_FLIGHT = { rise: 9, descend: 12, takeoff: 2.4, maxAltitude: 7, dismountClearance: 1.8 } as const;

/** Builds the hoverboard: a dark deck with a glowing underside and a footpad for the rider. */
export function buildHoverboard(): THREE.Mesh {
  return new THREE.Mesh(merge([
    { geo: box(1.1, 0.12, 2.6), color: 0x3a4a5c, pos: [0, 0, 0] },
    { geo: box(1.2, 0.04, 2.4), color: 0x7fe6ff, pos: [0, -0.08, 0] },
    { geo: box(0.9, 0.05, 0.5), color: 0x24303d, pos: [0, 0.09, -0.6] },
    { geo: cyl(0.16, 0.16, 0.05, 10), color: 0xffd23f, pos: [0, -0.12, 1.1] },
  ]), toon({ vertexColors: true }));
}
