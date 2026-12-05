import type { Point } from "../data/balance";
export class Wall {
  static readonly radius = 23;
  health: number;
  constructor(
    public x: number,
    public y: number,
    public angle = 0,
    public maxHealth = 200,
  ) {
    this.health = maxHealth;
  }
  get alive() {
    return this.health > 0;
  }
  get blocks() {
    return [-36, 0, 36].map((offset) => ({
      x: this.x + Math.cos(this.angle) * offset,
      y: this.y + Math.sin(this.angle) * offset,
      radius: Wall.radius,
    }));
  }
}
export function segmentDistance(p: Point, a: Point, b: Point) {
  const dx = b.x - a.x,
    dy = b.y - a.y,
    len = dx * dx + dy * dy;
  const t = len
    ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len))
    : 0;
  return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy);
}
