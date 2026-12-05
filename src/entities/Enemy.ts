import { ENEMIES, type EnemyKind } from "../data/campaign";
import { PATH } from "../data/balance";
export class Enemy {
  x = PATH[0].x;
  y = PATH[0].y;
  health: number;
  age = 0;
  constructor(public kind: EnemyKind = "basic") {
    this.health = ENEMIES[kind].health;
  }
  get maxHealth() {
    return ENEMIES[this.kind].health;
  }
  get warning() {
    return this.kind === "boss" && this.age % 8 >= 5 && this.age % 8 < 6.5;
  }
  get charging() {
    return this.kind === "boss" && this.age % 8 >= 6.5;
  }
  segment = 1;
  travelled = 0;
  escaped = false;
  get alive() {
    return this.health > 0 && !this.escaped;
  }
  update(dt: number) {
    if (!this.alive) return;
    this.age += dt;
    let remaining = ENEMIES[this.kind].speed * (this.charging ? 2.8 : 1) * dt;
    while (remaining > 0 && this.segment < PATH.length) {
      const goal = PATH[this.segment];
      const distance = Math.hypot(goal.x - this.x, goal.y - this.y);
      const step = Math.min(distance, remaining);
      if (distance > 0) {
        this.x += ((goal.x - this.x) * step) / distance;
        this.y += ((goal.y - this.y) * step) / distance;
      }
      this.travelled += step;
      remaining -= step;
      if (step === distance) this.segment++;
    }
    if (this.segment === PATH.length) this.escaped = true;
  }
}
