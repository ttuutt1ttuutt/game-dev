import { NAVIGATION } from "./NavigationSystem";
import { createWave, INTERMISSION, type Wave } from "../data/campaign";
import { WORLD } from "../data/balance";
import { Enemy } from "../entities/Enemy";
export class WaveSystem {
  index = -1;
  active = false;
  spawned = 0;
  clock = 0;
  countdown = INTERMISSION;
  checkpoint = false;
  pauseAtCheckpoint = false;
  current: Wave = createWave(1);
  constructor(private random: () => number = Math.random) {}
  get next() {
    return createWave(this.index + 2);
  }
  start() {
    if (this.active) throw new Error("A wave is already active.");
    if (this.checkpoint) throw new Error("Continue from the checkpoint first.");
    this.index++;
    this.current = createWave(this.index + 1);
    this.active = true;
    this.spawned = 0;
    this.clock = 0.5;
  }
  setCheckpointPause(enabled: boolean) {
    this.pauseAtCheckpoint = enabled;
    if (!enabled) this.checkpoint = false;
    else if (!this.active && this.index >= 0 && (this.index + 1) % 5 === 0)
      this.checkpoint = true;
  }
  continue() {
    this.checkpoint = false;
  }
  complete() {
    this.active = false;
    this.countdown = INTERMISSION;
    this.checkpoint = (this.index + 1) % 5 === 0 && this.pauseAtCheckpoint;
  }
  update(dt: number): Enemy[] {
    if (!this.active) {
      if (!this.checkpoint) {
        this.countdown = Math.max(0, this.countdown - dt);
        if (this.countdown === 0) this.start();
      }
      return [];
    }
    const result: Enemy[] = [];
    this.clock -= dt;
    while (this.clock <= 0 && this.spawned < this.current.enemies.length) {
      let p = { x: WORLD.center.x + 600, y: WORLD.center.y };
      for (let attempt = 0; attempt < 30; attempt++) {
        const angle = this.random() * Math.PI * 2 + attempt * 2.39996,
          radius = 570 + this.random() * 180;
        p = {
          x: WORLD.center.x + Math.cos(angle) * radius,
          y: WORLD.center.y + Math.sin(angle) * radius,
        };
        if (NAVIGATION.valid(p, 48)) break;
      }
      result.push(
        new Enemy(
          this.current.enemies[this.spawned++],
          p,
          this.current.healthScale,
        ),
      );
      this.clock += this.current.interval;
    }
    return result;
  }
  get allSpawned() {
    return this.active && this.spawned === this.current.enemies.length;
  }
}
