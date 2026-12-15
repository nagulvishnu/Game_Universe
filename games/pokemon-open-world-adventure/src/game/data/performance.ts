/** Conservative mobile-only pixel budget. Never changes the player's quality setting. */
export class MobileResolutionBudget {
  scale = 1;
  private seconds = 0;
  private frames = 0;
  private stable = 0;
  reset() { this.seconds = 0; this.frames = 0; this.stable = 0; }
  sample(delta: number): number {
    if (!Number.isFinite(delta) || delta <= 0 || delta > 0.25) return this.scale;
    this.seconds += delta; this.frames++;
    if (this.seconds < 4) return this.scale;
    const fps = this.frames / this.seconds;
    if (fps < 27) { this.scale = Math.max(0.65, this.scale - 0.1); this.stable = 0; }
    else if (fps > 52) { if (++this.stable >= 3) { this.scale = Math.min(1, this.scale + 0.05); this.stable = 0; } }
    else this.stable = 0;
    this.seconds = 0; this.frames = 0;
    return this.scale;
  }
}
