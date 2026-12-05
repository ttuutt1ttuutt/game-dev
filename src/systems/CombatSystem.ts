import { BALANCE } from "../data/balance";
import { Digit } from "../entities/Digit";
import { Enemy } from "../entities/Enemy";
import type { Projectile } from "../entities/Projectile";
export type CombatEvent = {
  type: "shot" | "hit" | "defeat" | "escape";
  x: number;
  y: number;
};
export class CombatSystem {
  digit = new Digit();
  enemies: Enemy[] = [];
  projectiles: Projectile[] = [];
  baseHealth = BALANCE.baseHealth;
  spawned = 0;
  defeated = 0;
  spawnClock = 0.5;
  get outcome(): "active" | "won" | "lost" {
    if (this.baseHealth <= 0) return "lost";
    return this.spawned === BALANCE.enemyCount && this.enemies.length === 0
      ? "won"
      : "active";
  }
  update(dt: number): CombatEvent[] {
    const events: CombatEvent[] = [];
    if (this.outcome !== "active") return events;
    this.spawnClock -= dt;
    if (this.spawned < BALANCE.enemyCount && this.spawnClock <= 0) {
      this.enemies.push(new Enemy());
      this.spawned++;
      this.spawnClock += BALANCE.spawnInterval;
    }
    for (const enemy of this.enemies) {
      enemy.update(dt);
      if (enemy.escaped) {
        this.baseHealth = Math.max(0, this.baseHealth - 1);
        events.push({ type: "escape", x: enemy.x, y: enemy.y });
      }
    }
    this.digit.cooldown = Math.max(0, this.digit.cooldown - dt);
    const target = this.enemies
      .filter(
        (e) =>
          e.alive &&
          Math.hypot(e.x - this.digit.x, e.y - this.digit.y) <=
            this.digit.range,
      )
      .sort((a, b) => b.travelled - a.travelled)[0];
    if (target && this.digit.cooldown <= 0) {
      this.projectiles.push({
        x: this.digit.x,
        y: this.digit.y,
        target,
        damage: this.digit.damage,
      });
      this.digit.cooldown = this.digit.attackInterval;
      events.push({ type: "shot", x: this.digit.x, y: this.digit.y });
    }
    this.projectiles = this.projectiles.filter((p) => {
      if (!p.target.alive) return false;
      const distance = Math.hypot(p.target.x - p.x, p.target.y - p.y),
        step = BALANCE.projectileSpeed * dt;
      if (distance <= step) {
        p.target.health = Math.max(0, p.target.health - p.damage);
        events.push({ type: "hit", x: p.target.x, y: p.target.y });
        if (!p.target.alive) {
          this.defeated++;
          events.push({ type: "defeat", x: p.target.x, y: p.target.y });
        }
        return false;
      }
      p.x += ((p.target.x - p.x) * step) / distance;
      p.y += ((p.target.y - p.y) * step) / distance;
      return true;
    });
    this.enemies = this.enemies.filter((e) => e.alive);
    return events;
  }
}
