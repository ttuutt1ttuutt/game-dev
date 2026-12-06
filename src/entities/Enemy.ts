import { Wall, segmentDistance } from "./Wall";
import { ENEMIES, tierScale, type EnemyKind } from "../data/campaign";
import { WORLD, type Point } from "../data/balance";
import type { Digit } from "./Digit";
import { NAVIGATION, followRoute } from "../systems/NavigationSystem";
export class Enemy {
  navigation = NAVIGATION;
  damageReduction = 0;
  squad: number | null = null;
  formationLeader: Enemy | null = null;
  formationOffset: Point | null = null;
  patrolClock = 0;
  campId: number | null = null;
  guardHome: Point | null = null;
  guardPost: Point | null = null;
  guardRadius = 240;
  outpostId: number | null = null;
  x: number;
  y: number;
  health: number;
  age = 0;
  aim = 0;
  moving = false;
  get renderY() {
    return (
      this.y + (this.moving ? Math.sin(this.age * 9 + this.x * 0.01) * 2 : 0)
    );
  }
  attackClock = 0;
  speedBuff = 1;
  slowMultiplier = 1;
  minusSlow = 0;
  minusClock = 0;
  minusCap = 0;
  applyMinusSlow(amount = 0.01) {
    this.minusCap = Math.max(this.minusCap, Math.min(0.95, amount * 5));
    this.minusSlow = Math.min(this.minusCap, this.minusSlow + amount);
    this.minusClock = 4;
  }
  damageBuff = 1;
  attackers = new Set<Digit>();
  route: Point[] = [];
  private routeGoal: Point | null = null;
  private repath = 0;
  constructor(
    public kind: EnemyKind = "basic",
    point: Point = { x: 1100, y: 1200 },
    private scale = 1,
    public tier = 1,
  ) {
    this.x = point.x;
    this.y = point.y;
    this.health = this.maxHealth;
  }
  setNavigation(nav: typeof NAVIGATION) {
    this.navigation = nav;
    this.route = [];
    this.routeGoal = null;
  }
  get isRanged() {
    return ["archer", "mage", "spitter"].includes(this.kind);
  }
  get spec() {
    const base = ENEMIES[this.kind],
      rank = this.tier - 1;
    return {
      ...base,
      health: this.maxHealth,
      damage: base.damage * tierScale(this.tier),
      armor: base.armor * tierScale(this.tier),
      speed: base.speed * tierScale(this.tier),
      attackRange: base.attackRange * tierScale(this.tier),
      attackInterval: base.attackInterval,
    };
  }
  get lootLevel() {
    return Math.max(1, Math.round(1 + (this.scale - 1) / 0.22));
  }
  get maxHealth() {
    return ENEMIES[this.kind].health * this.scale;
  }
  get alive() {
    return this.health > 0;
  }
  get isBoss() {
    return ENEMIES[this.kind].boss;
  }
  get distanceToHome() {
    return Math.hypot(this.x - WORLD.center.x, this.y - WORLD.center.y);
  }
  get warning() {
    return this.isBoss && this.age % 8 >= 5 && this.age % 8 < 6.5;
  }
  get charging() {
    return this.isBoss && this.age % 8 >= 6.5;
  }
  advanceClock(dt: number) {
    this.age += dt;
    this.attackClock = Math.max(0, this.attackClock - dt);
    this.repath = Math.max(0, this.repath - dt);
  }
  moveTowards(
    goal: Point,
    dt: number,
    stop: number,
    walls: Wall[] = [],
    wallStop = stop,
  ) {
    this.moving = false;
    if (Math.hypot(goal.x - this.x, goal.y - this.y) <= stop) return;
    const radius = ENEMIES[this.kind].radius;
    if (
      !this.routeGoal ||
      Math.hypot(goal.x - this.routeGoal.x, goal.y - this.routeGoal.y) > 25 ||
      (!this.route.length && this.repath === 0)
    ) {
      let approach = goal;
      if (!this.navigation.valid(goal, radius)) {
        const angle = Math.atan2(this.y - goal.y, this.x - goal.x);
        for (let i = 0; i < 16; i++) {
          const a = angle + (i * Math.PI) / 8,
            p = {
              x: goal.x + Math.cos(a) * (stop - 1),
              y: goal.y + Math.sin(a) * (stop - 1),
            };
          if (this.navigation.valid(p, radius)) {
            approach = p;
            break;
          }
        }
      }
      this.route = this.navigation.findPath(this, approach, radius, false);
      this.routeGoal = { ...goal };
      this.repath = 0.8;
    }
    const speed =
      this.spec.speed *
      this.speedBuff *
      this.slowMultiplier *
      (this.charging ? 1.15 : 1);
    let anchor: Point = this;
    for (const waypoint of this.route) {
      let closest: { wall: Wall; block: Point; distance: number } | undefined;
      for (const wall of walls)
        if (wall.alive)
          for (const block of wall.blocks) {
            if (segmentDistance(block, anchor, waypoint) > radius + Wall.radius)
              continue;
            const distance = Math.hypot(block.x - this.x, block.y - this.y);
            if (!closest || distance < closest.distance)
              closest = { wall, block, distance };
          }
      if (closest) {
        const old = { x: this.x, y: this.y };
        followRoute(
          this,
          this.route,
          speed * dt,
          closest.block,
          wallStop + Wall.radius,
        );
        this.moving = Math.hypot(this.x - old.x, this.y - old.y) > 0.0001;
        if (
          Math.hypot(this.x - closest.block.x, this.y - closest.block.y) <=
          wallStop + Wall.radius + 0.01
        )
          return closest.wall;
        return;
      }
      anchor = waypoint;
    }
    const old = { x: this.x, y: this.y };
    followRoute(this, this.route, speed * dt, goal, stop);
    this.moving = Math.hypot(this.x - old.x, this.y - old.y) > 0.0001;
  }
  update(dt: number) {
    if (!this.alive) return;
    this.advanceClock(dt);
    this.moveTowards(
      WORLD.center,
      dt,
      WORLD.homeRadius + ENEMIES[this.kind].radius,
    );
  }
}
