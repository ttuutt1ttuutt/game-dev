import { Wall } from "../entities/Wall";
import { applyFormations } from "./SupportSystem";
import { BALANCE, WORLD } from "../data/balance";
import {
  ENEMIES,
  tierScale,
  CLASSES,
  DEATH_BURST,
  ICE,
  LAUNCHER,
  RICOCHET,
  towerDeathDamage,
} from "../data/campaign";
import { Digit } from "../entities/Digit";
import { Enemy } from "../entities/Enemy";
import type { Projectile } from "../entities/Projectile";
export type CombatEvent = {
  type:
    | "bomb-launch"
    | "bomb-explode"
    | "wall-hit"
    | "wall-defeat"
    | "chop"
    | "melee"
    | "heal"
    | "shot"
    | "hit"
    | "defeat"
    | "base-hit"
    | "pickup"
    | "tower-hit"
    | "tower-defeat"
    | "tower-explosion";
  x: number;
  y: number;
  enemy?: Enemy;
  digit?: Digit;
  amount?: number;
  resource?: "research" | "experience";
  radius?: number;
  drop?: import("./TileSystem").Tile;
};
export type EnemyProjectile = {
  x: number;
  y: number;
  source: Enemy;
  target: Digit | Wall | null;
  damage: number;
  splash: number;
  kind: "arrow" | "magic";
  remaining: number;
  speed: number;
};
export class CombatSystem {
  enemyProjectiles: EnemyProjectile[] = [];
  ricochetRank = 0;
  walls: Wall[] = [];
  launcherRank = 0;
  private launcherClock = 0;
  bombs: { x: number; y: number; remaining: number }[] = [];
  private exploded = new WeakSet<Digit>();
  formationRank = 0;
  iceFields: {
    x: number;
    y: number;
    remaining: number;
    clock: number;
    source: Digit;
  }[] = [];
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
  private damageEnemy(
    enemy: Enemy,
    amount: number,
    events: CombatEvent[],
    source?: Digit,
    damageType: "physical" | "magic" = "physical",
  ) {
    if (!enemy.alive) return;
    if (damageType !== "magic") amount *= 1 - enemy.damageReduction;
    enemy.health = Math.max(0, enemy.health - amount);
    if (source?.alive) enemy.attackers.add(source);
    events.push({ type: "hit", x: enemy.x, y: enemy.y, enemy, amount });
    if (!enemy.alive) {
      this.defeated++;
      events.push({ type: "defeat", x: enemy.x, y: enemy.y, enemy });
    }
  }
  private towerDeath(d: Digit, events: CombatEvent[]) {
    if (this.exploded.has(d)) return;
    this.exploded.add(d);
    d.destination = null;
    d.route = [];
    const amount = towerDeathDamage(CLASSES[d.kind].cost) * d.damageMultiplier;
    events.push({ type: "tower-defeat", x: d.x, y: d.y, digit: d });
    events.push({
      type: "tower-explosion",
      x: d.x,
      y: d.y,
      digit: d,
      amount,
      radius: DEATH_BURST.radius,
    });
    for (const enemy of this.enemies)
      if (
        enemy.alive &&
        Math.hypot(enemy.x - d.x, enemy.y - d.y) <= DEATH_BURST.radius
      )
        this.damageEnemy(enemy, amount, events);
  }
  private fireEnemy(
    source: Enemy,
    target: Digit | Wall | null,
    damage: number,
    events: CombatEvent[],
  ) {
    const goal = target ?? WORLD.center;
    source.aim = Math.atan2(goal.y - source.y, goal.x - source.x);
    this.enemyProjectiles.push({
      x: source.x + Math.cos(source.aim) * 14,
      y: source.renderY + Math.sin(source.aim) * 14,
      source,
      target,
      damage,
      splash: source.kind === "mage" ? 44 : 0,
      kind: source.kind === "mage" ? "magic" : "arrow",
      speed:
        (source.kind === "mage" ? 160 : 220) * 1.5 * tierScale(source.tier),
      remaining: Math.max(
        5,
        Math.hypot(goal.x - source.x, goal.y - source.y) /
          ((source.kind === "mage" ? 160 : 220) *
            1.5 *
            tierScale(source.tier)) +
          2,
      ),
    });
  }
  private updateEnemyProjectiles(dt: number, events: CombatEvent[]) {
    this.enemyProjectiles = this.enemyProjectiles.filter((p) => {
      p.remaining -= dt;
      if (
        p.remaining <= 0 ||
        (p.target instanceof Digit && !p.target.alive) ||
        (p.target instanceof Wall && !p.target.alive) ||
        (!p.target && this.baseHealth <= 0)
      )
        return false;
      const goal = p.target ?? WORLD.center,
        dx = goal.x - p.x,
        dy = goal.y - p.y,
        distance = Math.hypot(dx, dy),
        step = p.speed * dt;
      if (distance <= step) {
        if (p.target instanceof Wall) {
          p.target.health = Math.max(0, p.target.health - p.damage);
          events.push({
            type: p.target.alive ? "wall-hit" : "wall-defeat",
            x: goal.x,
            y: goal.y,
            amount: p.damage,
          });
        } else if (p.target instanceof Digit) {
          const victims = p.splash
            ? this.digits.filter(
                (d) =>
                  d.alive && Math.hypot(d.x - goal.x, d.y - goal.y) <= p.splash,
              )
            : [p.target];
          for (const d of victims) {
            d.health = Math.max(0, d.health - p.damage);
            events.push({
              type: "tower-hit",
              x: d.x,
              y: d.y,
              digit: d,
              enemy: p.source,
              amount: p.damage,
            });
            if (!d.alive) this.towerDeath(d, events);
          }
        } else {
          this.baseHealth = Math.max(0, this.baseHealth - p.damage);
          events.push({
            type: "base-hit",
            ...WORLD.center,
            enemy: p.source,
            amount: p.damage,
          });
        }
        return false;
      }
      if (distance) {
        p.x += (dx / distance) * step;
        p.y += (dy / distance) * step;
      }
      return true;
    });
  }
  update(dt: number, haste = 1): CombatEvent[] {
    if (this.baseHealth <= 0) return [];
    const events: CombatEvent[] = [];
    for (const d of this.digits) if (!d.alive) this.towerDeath(d, events);
    // Movement resolves first so hunters use current tower positions.
    for (const d of this.digits) if (d.alive) d.move(dt);
    applyFormations(this.digits, this.formationRank);
    for (const e of this.enemies) {
      e.minusClock = Math.max(0, e.minusClock - dt);
      if (e.minusClock === 0) {
        e.minusSlow = 0;
        e.minusCap = 0;
      }
      e.slowMultiplier = 1 - e.minusSlow;
    }
    for (const field of this.iceFields) {
      const elapsed = Math.min(dt, field.remaining);
      for (const e of this.enemies)
        if (e.alive && Math.hypot(e.x - field.x, e.y - field.y) <= ICE.radius)
          e.slowMultiplier = Math.min(e.slowMultiplier, ICE.slow);
      field.remaining = Math.max(0, field.remaining - dt);
      field.clock += elapsed;
      while (field.clock >= 0.5) {
        field.clock -= 0.5;
        for (const e of this.enemies)
          if (e.alive && Math.hypot(e.x - field.x, e.y - field.y) <= ICE.radius)
            this.damageEnemy(e, ICE.dps * 0.5, events, field.source, "magic");
      }
    }
    this.iceFields = this.iceFields.filter((f) => f.remaining > 0);
    for (const e of this.enemies) {
      e.speedBuff = 1;
      e.damageBuff = 1;
    }
    for (const source of this.enemies) {
      const spec = source.spec;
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
      const spec = e.spec;
      for (const d of e.attackers)
        if (!d.alive || !this.digits.includes(d)) e.attackers.delete(d);
      if (e.kind === "fortress") continue;
      const guardCandidates = e.guardHome
        ? this.digits.filter(
            (d) =>
              d.alive &&
              (Math.hypot(d.x - e.guardHome!.x, d.y - e.guardHome!.y) <=
                e.guardRadius ||
                (e.isRanged &&
                  Math.hypot(d.x - e.x, d.y - e.y) <= spec.attackRange)) &&
              (e.attackers.has(d) ||
                Math.hypot(d.x - e.x, d.y - e.y) <= spec.attackRange + 20),
          )
        : null;
      const supports = this.digits.filter(
        (d) =>
          d.alive &&
          (d.kind === "collector" || d.kind === "healer") &&
          Math.hypot(d.x - e.x, d.y - e.y) < e.distanceToHome,
      );
      const candidates =
        guardCandidates ??
        (e.isRanged && supports.length
          ? supports
          : [
              ...new Set([
                ...e.attackers,
                ...this.digits.filter(
                  (d) =>
                    d.alive &&
                    Math.hypot(d.x - e.x, d.y - e.y) <= spec.attackRange + 20,
                ),
              ]),
            ].filter(
              (d) => Math.hypot(d.x - e.x, d.y - e.y) < e.distanceToHome,
            ));
      const target = candidates.sort(
        (a, b) =>
          Math.hypot(a.x - e.x, a.y - e.y) - Math.hypot(b.x - e.x, b.y - e.y),
      )[0];
      e.advanceClock(dt);
      const stop = target
        ? spec.attackRange
        : e.guardHome
          ? 4
          : WORLD.homeRadius + (e.isRanged ? spec.attackRange : spec.radius);
      const inFormation =
        !target &&
        !e.guardHome &&
        e.formationLeader?.alive &&
        e.formationLeader.distanceToHome >
          WORLD.homeRadius + spec.attackRange + 65;
      const goal =
        inFormation && e.formationOffset
          ? {
              x: e.formationLeader!.x + e.formationOffset.x,
              y: e.formationLeader!.y + e.formationOffset.y,
            }
          : (target ?? e.guardPost ?? WORLD.center);
      const squad =
        e.squad !== null && !target
          ? this.enemies.filter(
              (other) =>
                other.alive && other.squad === e.squad && !other.guardHome,
            )
          : [];
      const pace =
        squad.length > 1
          ? Math.min(1, ...squad.map((other) => other.spec.speed / spec.speed))
          : 1;
      const wall = e.moveTowards(
        goal,
        dt * pace,
        inFormation ? 6 : stop,
        this.walls,
        spec.attackRange,
      );
      if (wall) {
        if (e.attackClock === 0 && !(e.kind === "juggernaut" && e.warning)) {
          const amount = spec.damage * e.damageBuff;
          e.attackClock = spec.attackInterval;
          if (e.isRanged) {
            this.fireEnemy(e, wall, amount, events);
            continue;
          }
          wall.health = Math.max(0, wall.health - amount);
          e.attackClock = spec.attackInterval;
          events.push({
            type: wall.alive ? "wall-hit" : "wall-defeat",
            x: wall.x,
            y: wall.y,
            amount,
          });
        }
        continue;
      }
      if (target) {
        if (
          Math.hypot(target.x - e.x, target.y - e.y) <=
            spec.attackRange + 0.001 &&
          e.attackClock === 0 &&
          !(e.kind === "juggernaut" && e.warning)
        ) {
          e.attackClock = spec.attackInterval;
          e.aim = Math.atan2(target.y - e.y, target.x - e.x);
          if (e.isRanged) {
            this.fireEnemy(e, target, spec.damage * e.damageBuff, events);
            continue;
          }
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
            if (!d.alive) this.towerDeath(d, events);
          }
        }
      } else {
        if (
          !e.guardHome &&
          e.distanceToHome <=
            WORLD.homeRadius +
              (e.isRanged ? spec.attackRange : spec.radius) +
              0.01 &&
          e.attackClock === 0
        ) {
          e.attackClock = Math.max(1.2, spec.attackInterval);
          const amount = Math.max(
            1,
            Math.round(spec.damage * 0.15 * e.damageBuff),
          );
          if (e.isRanged) {
            this.fireEnemy(e, null, amount, events);
            continue;
          }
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
    this.updateEnemyProjectiles(dt, events);
    for (const bomb of this.bombs) {
      bomb.remaining -= dt;
      if (bomb.remaining <= 0) {
        for (const e of this.enemies)
          if (
            e.alive &&
            Math.hypot(e.x - bomb.x, e.y - bomb.y) <= LAUNCHER.radius
          )
            this.damageEnemy(e, LAUNCHER.damage, events);
        events.push({
          type: "bomb-explode",
          x: bomb.x,
          y: bomb.y,
          radius: LAUNCHER.radius,
          amount: LAUNCHER.damage,
        });
      }
    }
    this.bombs = this.bombs.filter((b) => b.remaining > 0);
    this.launcherClock = Math.max(0, this.launcherClock - dt);
    const living = this.enemies
      .filter((e) => e.alive)
      .sort((a, b) => a.distanceToHome - b.distanceToHome);
    if (this.launcherRank && living.length && this.launcherClock === 0) {
      const targets = [living[living.length - 1]];
      if (this.launcherRank >= 2) targets.push(living[0]);
      for (const target of targets) {
        this.bombs.push({
          x: target.x,
          y: target.y,
          remaining: LAUNCHER.flight,
        });
        events.push({ type: "bomb-launch", x: target.x, y: target.y });
      }
      this.launcherClock = LAUNCHER.interval;
    }
    this.digits = this.digits.filter((d) => d.alive);
    for (const d of this.digits) {
      if (d.kind === "collector" || d.kind === "healer") continue;
      d.cooldown = Math.max(0, d.cooldown - dt * haste);
      const target = this.enemies
        .filter(
          (e) =>
            e.alive &&
            Math.hypot(e.x - d.x, e.y - d.y) <=
              d.range + (d.kind === "lumberjack" ? ENEMIES[e.kind].radius : 0),
        )
        .sort((a, b) => a.distanceToHome - b.distanceToHome)[0];
      if (target) d.aim = Math.atan2(target.y - d.y, target.x - d.x);
      d.animate(dt);
      if (target && d.cooldown <= 0) {
        if (d.kind === "lumberjack") {
          d.swing();
          for (const victim of this.enemies) {
            if (!victim.alive) continue;
            const dx = victim.x - d.x,
              dy = victim.y - d.y,
              distance = Math.hypot(dx, dy);
            const front =
              distance === 0
                ? 1
                : (dx * Math.cos(d.aim) + dy * Math.sin(d.aim)) / distance;
            if (
              distance <= d.range + ENEMIES[victim.kind].radius &&
              front >= Math.cos(Math.PI / 4)
            ) {
              this.damageEnemy(
                victim,
                Math.max(1, d.damage - victim.spec.armor),
                events,
                d,
              );
              if (d.slowsOnHit) victim.applyMinusSlow(d.minusSlowAmount);
            }
          }
          events.push({ type: "melee", x: target.x, y: target.y, digit: d });
        } else if (d.kind === "ice") {
          for (const e of this.enemies)
            if (
              e.alive &&
              Math.hypot(e.x - target.x, e.y - target.y) <= ICE.radius
            ) {
              this.damageEnemy(e, d.damage, events, d, "magic");
              if (d.slowsOnHit) e.applyMinusSlow(d.minusSlowAmount);
            }
          this.iceFields.push({
            x: target.x,
            y: target.y,
            remaining: ICE.duration,
            clock: 0,
            source: d,
          });
        } else {
          const pool = this.enemies
            .filter(
              (e) => e.alive && Math.hypot(e.x - d.x, e.y - d.y) <= d.range,
            )
            .sort((a, b) => a.distanceToHome - b.distanceToHome);
          const muzzles = d.muzzles(),
            count = d.dividesBullets ? d.volleySize : muzzles.length;
          for (let i = 0; i < count; i++) {
            const muzzle = muzzles[i % muzzles.length],
              victim = d.dividesBullets ? pool[i % pool.length] : target;
            this.projectiles.push({
              x: muzzle.x,
              y: muzzle.y,
              target: victim,
              damage: d.damage / (d.dividesBullets ? count : 1),
              source: d,
              divided: d.dividesBullets,
              slowOnHit: d.slowsOnHit,
              slowAmount: d.minusSlowAmount,
              bounceTargets: RICOCHET.targets[this.ricochetRank],
              bounceFraction: RICOCHET.fractions[this.ricochetRank],
              visited: new Set([victim]),
            });
          }
        }
        d.cooldown = d.attackInterval;
        const muzzle = d.muzzles()[0];
        events.push({ type: "shot", x: muzzle.x, y: muzzle.y, digit: d });
      }
    }
    const bounces: Projectile[] = [];
    this.projectiles = this.projectiles.filter((p) => {
      if (!p.target.alive) return false;
      const distance = Math.hypot(p.target.x - p.x, p.target.y - p.y),
        step = BALANCE.projectileSpeed * dt;
      if (distance <= step) {
        const amount = Math.max(
          p.divided ? 0 : 1,
          p.damage - p.target.spec.armor * (1 - CLASSES[p.source.kind].pierce),
        );
        this.damageEnemy(p.target, amount, events, p.source);
        if (p.slowOnHit && p.target.alive)
          p.target.applyMinusSlow(p.slowAmount ?? p.source.minusSlowAmount);
        if ((p.bounceTargets ?? 0) > 0) {
          const visited = p.visited ?? new Set([p.target]);
          const next = this.enemies
            .filter(
              (e) =>
                e.alive &&
                !visited.has(e) &&
                Math.hypot(e.x - p.target.x, e.y - p.target.y) <=
                  RICOCHET.radius,
            )
            .sort(
              (a, b) =>
                Math.hypot(a.x - p.target.x, a.y - p.target.y) -
                Math.hypot(b.x - p.target.x, b.y - p.target.y),
            )[0];
          if (next) {
            visited.add(next);
            bounces.push({
              x: p.target.x,
              y: p.target.y,
              target: next,
              source: p.source,
              divided: p.divided,
              slowOnHit: p.slowOnHit,
              damage: p.bounceDamage ?? p.damage * (p.bounceFraction ?? 0),
              bounceDamage:
                p.bounceDamage ?? p.damage * (p.bounceFraction ?? 0),
              bounceTargets: (p.bounceTargets ?? 0) - 1,
              bounceFraction: p.bounceFraction,
              visited,
            });
          }
        }
        return false;
      }
      p.x += ((p.target.x - p.x) * step) / distance;
      p.y += ((p.target.y - p.y) * step) / distance;
      return true;
    });
    this.projectiles.push(...bounces);
    this.enemies = this.enemies.filter((e) => e.alive);
    return events;
  }
}
