import { NAVIGATION } from "./NavigationSystem";
import {
  createWave,
  ENEMIES,
  INTERMISSION,
  type EnemyKind,
  type Wave,
} from "../data/campaign";
import { WORLD, type Point } from "../data/balance";
import { Enemy } from "../entities/Enemy";

/** Half the population forms squads. Keep bosses with AOE mages, tanks ahead of ranged. */
export function planFormations(kinds: EnemyKind[]): EnemyKind[][] {
  const pool = [...kinds],
    batches: EnemyKind[][] = [];
  let budget = Math.floor(kinds.length * 0.5);
  const take = (test: (k: EnemyKind) => boolean) => {
    const i = pool.findIndex(test);
    return i < 0 ? undefined : pool.splice(i, 1)[0];
  };
  while (budget >= 2) {
    const size = budget === 5 ? 3 : Math.min(4, budget),
      squad: EnemyKind[] = [];
    const boss = take((k) => ENEMIES[k].boss);
    if (boss) {
      squad.push(boss);
      const mage = take((k) => k === "mage");
      if (mage) squad.push(mage);
    } else {
      const tank = take((k) => k === "armored" || k === "brute");
      if (tank) squad.push(tank);
      const ranged = take((k) => ENEMIES[k].attackRange >= 100);
      if (ranged) squad.push(ranged);
    }
    while (squad.length < size && pool.length) {
      const reserveMages = pool.some((k) => ENEMIES[k].boss);
      squad.push(
        take((k) => !ENEMIES[k].boss && (!reserveMages || k !== "mage")) ??
          pool.shift()!,
      );
    }
    squad.sort(
      (a, b) =>
        Number(ENEMIES[b].boss) - Number(ENEMIES[a].boss) ||
        Number(b === "armored" || b === "brute") -
          Number(a === "armored" || a === "brute") ||
        ENEMIES[a].attackRange - ENEMIES[b].attackRange,
    );
    batches.push(squad);
    budget -= size;
  }
  // Interleave solitary arrivals with squads, preserving the population and variety.
  const result: EnemyKind[][] = [];
  for (const batch of batches) {
    result.push(batch);
    if (pool.length) result.push([pool.shift()!]);
  }
  return [...result, ...pool.map((k) => [k])];
}
export class WaveSystem {
  index = -1;
  active = false;
  spawned = 0;
  clock = 0;
  countdown = INTERMISSION;
  current: Wave = createWave(1);
  private batches: EnemyKind[][] = [];
  private batchIndex = 0;
  constructor(private random: () => number = Math.random) {}
  get next() {
    return createWave(this.index + 2);
  }
  start() {
    if (this.active) throw new Error("A wave is already active.");
    this.index++;
    this.current = createWave(this.index + 1);
    this.active = true;
    this.spawned = 0;
    this.clock = 0.5;
    this.batches = planFormations(this.current.enemies);
    this.batchIndex = 0;
  }
  complete() {
    this.active = false;
    this.countdown = INTERMISSION;
  }
  private spawnPoint(
    angle: number,
    radius: number,
    lateral: number,
    clearance: number,
  ): Point {
    const original = {
      x: WORLD.center.x + Math.cos(angle) * radius - Math.sin(angle) * lateral,
      y: WORLD.center.y + Math.sin(angle) * radius + Math.cos(angle) * lateral,
    };
    if (NAVIGATION.valid(original, clearance)) return original;
    // Prefer a nearby clear offset, keeping the squad's approach direction intact.
    for (let ring = 1; ring <= 12; ring++)
      for (let i = 0; i < 16; i++) {
        const a = (i * Math.PI) / 8,
          p = {
            x: original.x + Math.cos(a) * ring * 18,
            y: original.y + Math.sin(a) * ring * 18,
          };
        if (NAVIGATION.valid(p, clearance)) return p;
      }
    return { ...WORLD.center, x: WORLD.center.x + 600 };
  }
  update(dt: number): Enemy[] {
    if (!this.active) {
      this.countdown = Math.max(0, this.countdown - dt);
      if (!this.countdown) this.start();
      return [];
    }
    const result: Enemy[] = [];
    this.clock -= dt;
    while (this.clock <= 0 && this.spawned < this.current.enemies.length) {
      const kinds = this.batches[this.batchIndex++] ?? [
          this.current.enemies[this.spawned],
        ],
        angle = this.random() * Math.PI * 2,
        radius =
          750 +
          this.random() *
            (Math.min(
              2600,
              (WORLD.width / 2 - 180) /
                Math.max(0.001, Math.abs(Math.cos(angle))),
              (WORLD.height / 2 - 180) /
                Math.max(0.001, Math.abs(Math.sin(angle))),
            ) -
              750),
        squadId = this.batchIndex;
      const members = kinds.map((kind, i) => {
        const ranged = ENEMIES[kind].attackRange >= 100;
        const point = this.spawnPoint(
          angle,
          radius + (ranged ? 90 : Math.floor(i / 3) * 55),
          i === 0 ? 0 : (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 50,
          ENEMIES[kind].radius + 5,
        );
        const enemy = new Enemy(
          kind,
          point,
          this.current.healthScale,
          this.current.tier,
        );
        if (kinds.length > 1) enemy.squad = squadId;
        return enemy;
      });
      if (members.length > 1) {
        const leader = members[0];
        for (const follower of members.slice(1)) {
          follower.formationLeader = leader;
          follower.formationOffset = {
            x: follower.x - leader.x,
            y: follower.y - leader.y,
          };
        }
      }
      result.push(...members);
      this.spawned += members.length;
      this.clock += this.current.interval * members.length;
    }
    return result;
  }
  get allSpawned() {
    return this.active && this.spawned === this.current.enemies.length;
  }
}
