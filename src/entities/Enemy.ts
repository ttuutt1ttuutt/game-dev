import { BALANCE, PATH } from "../data/balance";
export class Enemy {
  x = PATH[0].x;
  y = PATH[0].y;
  health = BALANCE.enemyHealth;
  segment = 1;
  travelled = 0;
  escaped = false;
  get alive() {
    return this.health > 0 && !this.escaped;
  }
  update(dt: number) {
    if (!this.alive) return;
    let remaining = BALANCE.enemySpeed * dt;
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
