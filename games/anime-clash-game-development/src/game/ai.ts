import { ACTIONS, type Action } from "./data";
import type { PlayerInput } from "./input";

export type CpuDifficulty = "casual" | "rival" | "master";

export interface AiFighterView {
  pos: { x: number; y: number; z: number };
  state: string;
  ki: number;
  ultMeter: number;
  xf: number;
  transformed: boolean;
  guard: number;
  lightIdx: number;
  cd: { s1: number; s2: number; sig: number };
}

export interface AiProjectileView {
  pos: { x: number; y: number; z: number };
  vel: { x: number; y: number; z: number };
  ownerIdx: number;
}

const DIFF_CFG: Record<CpuDifficulty, { react: number; aggro: number; blockRate: number; comboRate: number }> = {
  casual: { react: 0.28, aggro: 0.45, blockRate: 0.32, comboRate: 0.45 },
  rival: { react: 0.14, aggro: 0.72, blockRate: 0.62, comboRate: 0.78 },
  master: { react: 0.07, aggro: 0.9, blockRate: 0.85, comboRate: 0.94 },
};

function blankActions(): Record<Action, boolean> {
  const o = {} as Record<Action, boolean>;
  for (const a of ACTIONS) o[a] = false;
  return o;
}

export class CpuBrain {
  private decisionTimer = 0;
  private strafeDir = 1;
  private strafeTimer = 0;
  private holdBlock = 0;
  private comboFollow = 0;

  constructor(public difficulty: CpuDifficulty = "rival") {}

  reset() {
    this.decisionTimer = 0;
    this.strafeTimer = 0;
    this.holdBlock = 0;
    this.comboFollow = 0;
  }

  think(
    dt: number,
    me: AiFighterView,
    opp: AiFighterView,
    projectiles: AiProjectileView[] = [],
    myIdx = 1
  ): PlayerInput {
    const held = blankActions();
    const pressed = blankActions();
    const cfg = DIFF_CFG[this.difficulty];

    const dx = opp.pos.x - me.pos.x;
    const dz = opp.pos.z - me.pos.z;
    const dist = Math.hypot(dx, dz) || 0.001;
    const nx = dx / dist;
    const nz = dz / dist;

    this.decisionTimer -= dt;
    this.strafeTimer -= dt;
    if (this.strafeTimer <= 0) {
      this.strafeTimer = 0.7 + Math.random() * 1.1;
      this.strafeDir = Math.random() < 0.5 ? -1 : 1;
    }

    // Detect incoming projectile or close opponent attack
    const projThreat = projectiles.some((p) => {
      if (p.ownerIdx === myIdx) return false;
      const px = me.pos.x - p.pos.x;
      const pz = me.pos.z - p.pos.z;
      const pd = Math.hypot(px, pz);
      return pd < 4.5 && px * p.vel.x + pz * p.vel.z > 0;
    });
    const meleeThreat = opp.state === "attack" && dist < 3.1;

    if ((projThreat || meleeThreat) && me.guard > 22 && this.holdBlock <= 0 && Math.random() < cfg.blockRate * dt * 12) {
      this.holdBlock = 0.22 + Math.random() * 0.25;
      pressed.block = true;
    }

    if (this.holdBlock > 0) {
      this.holdBlock -= dt;
      held.block = true;
      return { held, pressed, ax: 0, az: 0 };
    }

    // Continue active light combo chain smoothly
    if (me.state === "attack" && this.comboFollow > 0 && this.decisionTimer <= 0) {
      this.comboFollow--;
      this.decisionTimer = 0.11;
      if (this.comboFollow === 0 && Math.random() < 0.45) pressed.heavy = true;
      else pressed.light = true;
      return { held, pressed, ax: nx * 0.6, az: nz * 0.6 };
    }

    let ax = 0;
    let az = 0;
    if (dist > 2.35) {
      // Close distance with slight lateral weave
      ax = nx * 0.92 + -nz * this.strafeDir * 0.28;
      az = nz * 0.92 + nx * this.strafeDir * 0.28;
    } else if (dist < 1.15) {
      ax = -nx * 0.35 + -nz * this.strafeDir * 0.5;
      az = -nz * 0.35 + nx * this.strafeDir * 0.5;
    } else {
      ax = -nz * this.strafeDir * 0.55;
      az = nx * this.strafeDir * 0.55;
    }
    const mag = Math.hypot(ax, az);
    if (mag > 1) {
      ax /= mag;
      az /= mag;
    }

    if (ax > 0.25) held.right = true;
    if (ax < -0.25) held.left = true;
    if (az < -0.25) held.up = true;
    if (az > 0.25) held.down = true;

    if (this.decisionTimer <= 0) {
      this.decisionTimer = cfg.react * (0.75 + Math.random() * 0.6);
      const r = Math.random();

      // Priority 1: Awaken form when full
      if (!me.transformed && me.xf >= 100 && dist > 1.8 && r < 0.75) {
        pressed.transform = true;
        return { held, pressed, ax: 0, az: 0 };
      }
      // Priority 2: Unleash Ultimate when opponent is in range
      if (me.ultMeter >= 100 && dist < 5.5 && opp.state !== "down" && r < cfg.aggro) {
        pressed.ult = true;
        return { held, pressed, ax, az };
      }
      // Priority 3: Close-range offense
      if (dist <= 2.35 && opp.state !== "down") {
        if (r < 0.52 * cfg.aggro) {
          pressed.light = true;
          this.comboFollow = Math.random() < cfg.comboRate ? 2 : 1;
        } else if (r < 0.76 * cfg.aggro) {
          pressed.heavy = true;
        } else if (me.cd.s2 <= 0 && me.ki >= 25 && r < 0.9 * cfg.aggro) {
          pressed.s2 = true;
        }
      } else if (dist > 2.35 && dist < 7.5) {
        // Mid-range: gap-closer S2, projectile S1, or dash in
        if (me.cd.s2 <= 0 && me.ki >= 25 && r < 0.34 * cfg.aggro) {
          pressed.s2 = true;
        } else if (me.cd.s1 <= 0 && me.ki >= 20 && r < 0.66 * cfg.aggro) {
          pressed.s1 = true;
        } else if (dist > 4.2 && r < 0.82 * cfg.aggro) {
          pressed.dash = true;
        }
      } else if (dist >= 7.5) {
        if (me.cd.s1 <= 0 && me.ki >= 20 && r < 0.5 * cfg.aggro) {
          pressed.s1 = true;
        } else if (r < 0.8) {
          pressed.dash = true;
        }
      }
    }

    return { held, pressed, ax, az };
  }
}
