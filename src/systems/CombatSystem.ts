import { BALANCE, WORLD } from "../data/balance";
import { ENEMIES, CLASSES } from "../data/campaign";
import { Digit } from "../entities/Digit";
import { Enemy } from "../entities/Enemy";
import type { Projectile } from "../entities/Projectile";
export type CombatEvent = {
  type:
    | "shot"
    | "hit"
    | "defeat"
    | "base-hit"
    | "pickup"
    | "tower-hit"
    | "tower-defeat";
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
    // Movement resolves first so hunters use current tower positions.
    for (const d of this.digits) if (d.alive) d.move(dt);
    for (const e of this.enemies) {
      e.speedBuff = 1;
      e.damageBuff = 1;
    }
    for (const source of this.enemies) {
      const spec = ENEMIES[source.kind];
      if (!source.alive || !spec.auraRadius) continue;
      for (const e of this.enemies)
        if (
          e !== source &&
          e.alive &&
          Math.hypot(e.x - source.x, e.y - source.y) <= spec.auraRadius
        ) {
          e.speedBuff = Math.max(
            e.speedBuff,
            spec.auraSpeed *
              (source.kind === "wraith" && source.charging ? 1.35 : 1),
          );
          e.damageBuff = Math.max(
            e.damageBuff,
            spec.auraDamage *
              (source.kind === "wraith" && source.charging ? 1.35 : 1),
          );
        }
    }
    for (const e of this.enemies) {
      if (!e.alive) continue;
      const spec = ENEMIES[e.kind];
      for (const d of e.attackers)
        if (!d.alive || !this.digits.includes(d)) e.attackers.delete(d);
      const target = [...e.attackers]
        .filter((d) => Math.hypot(d.x - e.x, d.y - e.y) < e.distanceToHome)
        .sort(
          (a, b) =>
            Math.hypot(a.x - e.x, a.y - e.y) - Math.hypot(b.x - e.x, b.y - e.y),
        )[0];
      if (target) {
        e.advanceClock(dt);
        e.moveTowards(target, dt, spec.attackRange);
        if (
          Math.hypot(target.x - e.x, target.y - e.y) <=
            spec.attackRange + 0.001 &&
          e.attackClock === 0 &&
          !(e.kind === "juggernaut" && e.warning)
        ) {
          e.attackClock = spec.attackInterval;
          const victims = spec.splash
            ? this.digits.filter(
                (d) =>
                  d.alive &&
                  Math.hypot(d.x - target.x, d.y - target.y) <= spec.splash,
              )
            : [target];
          for (const d of victims) {
            const amount = spec.damage * e.damageBuff * (e.charging ? 1.4 : 1);
            d.health = Math.max(0, d.health - amount);
            events.push({
              type: "tower-hit",
              x: d.x,
              y: d.y,
              enemy: e,
              digit: d,
              amount,
            });
            if (!d.alive) {
              d.destination = null;
              events.push({
                type: "tower-defeat",
                x: d.x,
                y: d.y,
                digit: d,
                enemy: e,
              });
            }
          }
        }
      } else {
        e.update(dt);
        if (
          e.distanceToHome <= WORLD.homeRadius + spec.radius + 0.01 &&
          e.attackClock === 0
        ) {
          e.attackClock = Math.max(1.2, spec.attackInterval);
          const amount = Math.max(
            1,
            Math.round(spec.damage * 0.15 * e.damageBuff),
          );
          this.baseHealth = Math.max(0, this.baseHealth - amount);
          events.push({
            type: "base-hit",
            x: WORLD.center.x,
            y: WORLD.center.y,
            enemy: e,
            amount,
          });
        }
      }
    }
    this.digits = this.digits.filter((d) => d.alive);
    for (const d of this.digits) {
      if (d.kind === "collector") continue;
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
        if (p.source.alive) p.target.attackers.add(p.source);
        events.push({ type: "hit", x: p.target.x, y: p.target.y, amount });
        if (!p.target.alive) {
          this.defeated++;
          events.push({
            type: "defeat",
            x: p.target.x,
            y: p.target.y,
            enemy: p.target,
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
