import { WAVES } from "../data/campaign";
import { Enemy } from "../entities/Enemy";
export class WaveSystem {
  index = -1;
  active = false;
  spawned = 0;
  clock = 0;
  get next() {
    return WAVES[this.index + 1];
  }
  get current() {
    return WAVES[this.index];
  }
  start() {
    if (this.active || !this.next) throw new Error("No wave available.");
    this.index++;
    this.active = true;
    this.spawned = 0;
    this.clock = 0.5;
  }
  update(dt: number): Enemy[] {
    const result: Enemy[] = [];
    if (!this.active) return result;
    this.clock -= dt;
    while (this.clock <= 0 && this.spawned < this.current.enemies.length) {
      result.push(new Enemy(this.current.enemies[this.spawned++]));
      this.clock += this.current.interval;
    }
    return result;
  }
  get allSpawned() {
    return this.active && this.spawned === this.current.enemies.length;
  }
}
