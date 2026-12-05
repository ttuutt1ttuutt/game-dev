import { ENEMIES, type EnemyKind } from "../data/campaign";
import { WORLD, type Point } from "../data/balance";
export class Enemy {
  x: number;
  y: number;
  health: number;
  age = 0;
  travelled = 0;
  escaped = false;
  attackClock = 0;
  speedBuff = 1;
  damageBuff = 1;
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
  get isBoss() {
    return ENEMIES[this.kind].boss;
  }
  get warning() {
    return this.isBoss && this.age % 8 >= 5 && this.age % 8 < 6.5;
  }
  get charging() {
    return this.isBoss && this.age % 8 >= 6.5;
  }
  get alive() {
    return this.health > 0 && !this.escaped;
  }
  get distanceToHome() {
    return Math.hypot(this.x - WORLD.center.x, this.y - WORLD.center.y);
  }
  advanceClock(dt: number) {
    this.age += dt;
    this.attackClock = Math.max(0, this.attackClock - dt);
  }
  moveTowards(point: Point, dt: number, stop: number) {
    const dx = point.x - this.x,
      dy = point.y - this.y,
      distance = Math.hypot(dx, dy);
    const step = Math.min(
      Math.max(0, distance - stop),
      ENEMIES[this.kind].speed *
        this.speedBuff *
        (this.charging
          ? this.kind === "boss"
            ? 2.4
            : this.kind === "wraith"
              ? 1.7
              : 1
          : 1) *
        dt,
    );
    if (distance > 0) {
      this.x += (dx / distance) * step;
      this.y += (dy / distance) * step;
    }
    this.travelled += step;
  }
  update(dt: number) {
    if (!this.alive) return;
    this.advanceClock(dt);
    this.moveTowards(WORLD.center, dt, WORLD.homeRadius);
    if (this.distanceToHome <= WORLD.homeRadius + 0.001) this.escaped = true;
  }
}
