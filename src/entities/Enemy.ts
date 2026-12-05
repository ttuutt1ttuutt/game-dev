import { ENEMIES, type EnemyKind } from "../data/campaign";
import { WORLD, type Point } from "../data/balance";
export class Enemy {
  x: number;
  y: number;
  health: number;
  age = 0;
  travelled = 0;
  escaped = false;
  constructor(
    public kind: EnemyKind = "basic",
    position: Point = { x: 10, y: WORLD.height / 2 },
    private scale = 1,
  ) {
    this.x = position.x;
    this.y = position.y;
    this.health = this.maxHealth;
  }
  get maxHealth() {
    return ENEMIES[this.kind].health * this.scale;
  }
  get warning() {
    return this.kind === "boss" && this.age % 8 >= 5 && this.age % 8 < 6.5;
  }
  get charging() {
    return this.kind === "boss" && this.age % 8 >= 6.5;
  }
  get alive() {
    return this.health > 0 && !this.escaped;
  }
  get distanceToHome() {
    return Math.hypot(this.x - WORLD.center.x, this.y - WORLD.center.y);
  }
  update(dt: number) {
    if (!this.alive) return;
    this.age += dt;
    const distance = this.distanceToHome;
    const step = Math.min(
      Math.max(0, distance - WORLD.homeRadius),
      ENEMIES[this.kind].speed * (this.charging ? 2.8 : 1) * dt,
    );
    if (distance > 0) {
      this.x += ((WORLD.center.x - this.x) * step) / distance;
      this.y += ((WORLD.center.y - this.y) * step) / distance;
    }
    this.travelled += step;
    if (this.distanceToHome <= WORLD.homeRadius + 0.001) this.escaped = true;
  }
}
