import { BALANCE } from "../data/balance";
import { ENEMIES, CLASSES } from "../data/campaign";
import { Digit } from "../entities/Digit";
import { Enemy } from "../entities/Enemy";
import type { Projectile } from "../entities/Projectile";
export type CombatEvent = {
  type: "shot" | "hit" | "defeat" | "escape" | "level";
  x: number;
  y: number;
  enemy?: Enemy;
  digit?: Digit;
  amount?: number;
  drop?: import("./TileSystem").Tile;
};
export class CombatSystem {
  digits: Digit[] = [new Digit()];
  enemies: Enemy[] = [];
  projectiles: Projectile[] = [];
  baseHealth = BALANCE.baseHealth;
  defeated = 0;
  get digit() {
    return this.digits[0];
  }
  get outcome() {
    return this.baseHealth <= 0 ? "lost" : "active";
  }
  update(dt: number, haste = 1): CombatEvent[] {
    if (this.baseHealth <= 0) return [];
    const events: CombatEvent[] = [];
    for (const e of this.enemies) {
      e.update(dt);
      if (e.escaped) {
        this.baseHealth = Math.max(0, this.baseHealth - ENEMIES[e.kind].leak);
        events.push({ type: "escape", x: e.x, y: e.y, enemy: e });
      }
    }
    for (const d of this.digits) {
      d.move(dt);
      if (d.held) continue;
      d.cooldown = Math.max(0, d.cooldown - dt * haste);
      const target = this.enemies
        .filter((e) => e.alive && Math.hypot(e.x - d.x, e.y - d.y) <= d.range)
        .sort((a, b) => a.distanceToHome - b.distanceToHome)[0];
      if (target && d.cooldown <= 0) {
        this.projectiles.push({
          x: d.x,
          y: d.y,
          target,
          damage: d.damage,
          source: d,
        });
        d.cooldown = d.attackInterval;
        events.push({ type: "shot", x: d.x, y: d.y, digit: d });
      }
    }
    this.projectiles = this.projectiles.filter((p) => {
      if (!p.target.alive) return false;
      const distance = Math.hypot(p.target.x - p.x, p.target.y - p.y),
        step = BALANCE.projectileSpeed * dt;
      if (distance <= step) {
        const amount = Math.max(
          1,
          p.damage -
            ENEMIES[p.target.kind].armor * (1 - CLASSES[p.source.kind].pierce),
        );
        p.target.health = Math.max(0, p.target.health - amount);
        events.push({ type: "hit", x: p.target.x, y: p.target.y, amount });
        if (!p.target.alive) {
          this.defeated++;
          const before = p.source.level;
          p.source.gainXp(p.target.kind === "boss" ? 8 : 1);
          events.push({
            type: "defeat",
            x: p.target.x,
            y: p.target.y,
            enemy: p.target,
          });
          if (p.source.level > before)
            events.push({
              type: "level",
              x: p.source.x,
              y: p.source.y,
              digit: p.source,
            });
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
