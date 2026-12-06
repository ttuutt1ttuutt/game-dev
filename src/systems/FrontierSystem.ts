import { OBSTACLES, OUTPOSTS, type Obstacle } from "../data/balance";
import { ENEMIES, tierScale } from "../data/campaign";
import { NavigationSystem } from "./NavigationSystem";
import { Enemy } from "../entities/Enemy";
import type { GameSession } from "./GameSession";
import type { CombatEvent } from "./CombatSystem";
export type TreeState = Obstacle & {
  id: number;
  health: number;
  regrow: number;
};
export class FrontierSystem {
  trees: TreeState[] = OBSTACLES.filter((o) => o.kind === "tree").map(
    (o, id) => ({ ...o, id, health: 30, regrow: 0 }),
  );
  outposts = OUTPOSTS.map((o, id) => {
    const castle = new Enemy("fortress", o, 4);
    castle.outpostId = id;
    castle.damageReduction = 0.5;
    const kinds = [
      "archer",
      "archer",
      "mage",
      ...Array(7).fill("armored"),
      ...Array(5).fill("sentinel"),
      "boss",
      "juggernaut",
    ] as import("../data/campaign").EnemyKind[];
    const guards = kinds.map((kind, i) => {
      const angle = (i * Math.PI * 2) / kinds.length;
      const radius = i < 3 ? 105 : i < 15 ? 170 : 205;
      const e = new Enemy(
        kind,
        {
          x: o.x + Math.cos(angle) * radius,
          y: o.y + Math.sin(angle) * radius,
        },
        (ENEMIES[kind].boss ? 10 : 3) * tierScale(ENEMIES[kind].boss ? 5 : 3),
        ENEMIES[kind].boss ? 5 : 3,
      );
      e.damageReduction = 0.5;
      e.guardHome = { x: o.x, y: o.y };
      e.guardPost = { x: e.x, y: e.y };
      e.outpostId = id;
      return e;
    });
    return { ...o, id, castle, guards, conquered: false };
  });
  get obstacles() {
    return [
      ...OBSTACLES.filter((o) => o.kind !== "tree"),
      ...this.trees.filter((t) => t.health > 0),
      ...OUTPOSTS.map((o) => ({ ...o, radius: 48 })),
    ];
  }
  install(g: GameSession) {
    const navigation = new NavigationSystem(this.obstacles);
    for (const outpost of this.outposts) {
      const placed: Enemy[] = [];
      for (const guard of outpost.guards) {
        const preferred = { x: guard.x, y: guard.y };
        let found = false;
        for (let ring = 0; ring <= 8 && !found; ring++)
          for (let i = 0; i < 32; i++) {
            const angle = (i * Math.PI) / 16,
              p = {
                x: preferred.x + Math.cos(angle) * ring * 18,
                y: preferred.y + Math.sin(angle) * ring * 18,
              };
            if (
              Math.hypot(p.x - outpost.x, p.y - outpost.y) > 225 ||
              !navigation.valid(p, ENEMIES[guard.kind].radius + 3) ||
              placed.some(
                (e) =>
                  Math.hypot(e.x - p.x, e.y - p.y) <
                  ENEMIES[e.kind].radius + ENEMIES[guard.kind].radius + 5,
              )
            )
              continue;
            guard.x = p.x;
            guard.y = p.y;
            guard.guardPost = { ...p };
            placed.push(guard);
            found = true;
            break;
          }
      }
    }
    g.combat.enemies.push(
      ...this.outposts.flatMap((o) => [o.castle, ...o.guards]),
    );
  }
  alertGuards(digits: import("../entities/Digit").Digit[] = []) {
    for (const outpost of this.outposts)
      if (!outpost.conquered) {
        const attackers = new Set([
          ...outpost.castle.attackers,
          ...digits.filter(
            (d) =>
              d.alive && Math.hypot(d.x - outpost.x, d.y - outpost.y) <= 310,
          ),
          ...outpost.guards.flatMap((g) => [...g.attackers]),
        ]);
        for (const guard of outpost.guards)
          for (const d of attackers) if (d.alive) guard.attackers.add(d);
      }
  }
  conquer(enemy: Enemy, g: GameSession) {
    if (enemy.kind !== "fortress") return false;
    const o = this.outposts.find((o) => o.castle === enemy);
    if (!o || o.conquered) return true;
    o.conquered = true;
    for (const guard of o.guards) guard.health = 0;
    g.research.points += 3;
    g.gainExperience(150);
    g.conqueredCapacity += 2;
    g.combat.enemies = g.combat.enemies.filter((e) => e.outpostId !== o.id);
    g.lastPickup = `${o.name} conquered · +3 RP · +150 XP · +2 tower spaces`;
    g.pickupSerial++;
    return true;
  }
  update(
    dt: number,
    g: GameSession,
  ): { events: CombatEvent[]; changed: boolean } {
    for (const outpost of this.outposts)
      if (!outpost.conquered)
        for (const guard of outpost.guards) {
          if (!guard.alive) continue;
          guard.guardRadius = 340;
          guard.patrolClock -= dt;
          if (guard.patrolClock <= 0) {
            guard.patrolClock = 2 + g.roll() * 3;
            const a = guard.age * 0.23 + guard.x * 0.01;
            const radius = guard.isBoss ? 180 : 120 + g.roll() * 100;
            const post = {
              x: outpost.x + Math.cos(a) * radius,
              y: outpost.y + Math.sin(a) * radius,
            };
            if (g.navigation.valid(post, ENEMIES[guard.kind].radius + 3))
              guard.guardPost = post;
          }
        }
    let changed = false;
    const events: CombatEvent[] = [];
    for (const tree of this.trees) {
      if (tree.health > 0) continue;
      tree.regrow = Math.max(0, tree.regrow - dt);
      if (tree.regrow > 0) continue;
      const clear =
        [...g.combat.digits, ...g.combat.enemies].every(
          (a) => Math.hypot(a.x - tree.x, a.y - tree.y) > tree.radius + 32,
        ) &&
        g.combat.walls.every(
          (w) =>
            !w.alive ||
            w.blocks.every(
              (b) =>
                Math.hypot(b.x - tree.x, b.y - tree.y) >
                tree.radius + b.radius + 4,
            ),
        );
      if (clear) {
        tree.health = 30;
        changed = true;
      }
    }
    for (const d of g.combat.digits) {
      if (!d.alive || d.kind !== "lumberjack" || d.cooldown > 0 || g.energy < 4)
        continue;
      if (
        g.combat.enemies.some(
          (e) =>
            e.alive &&
            Math.hypot(e.x - d.x, e.y - d.y) <=
              d.range + ENEMIES[e.kind].radius,
        )
      )
        continue;
      const tree = this.trees
        .filter(
          (t) =>
            t.health > 0 && Math.hypot(t.x - d.x, t.y - d.y) <= t.radius + 58,
        )
        .sort(
          (a, b) =>
            Math.hypot(a.x - d.x, a.y - d.y) - Math.hypot(b.x - d.x, b.y - d.y),
        )[0];
      if (!tree) continue;
      g.energy -= 4;
      tree.health = Math.max(0, tree.health - d.treeDamage);
      d.cooldown = d.attackInterval / (d.lumberjackMastery ? 2 : 1);
      d.swing();
      d.aim = Math.atan2(tree.y - d.y, tree.x - d.x);
      events.push({
        type: "chop",
        x: tree.x,
        y: tree.y,
        digit: d,
        amount: d.treeDamage,
      });
      if (tree.health === 0) {
        tree.regrow = 120;
        changed = true;
        g.loot.experience(
          tree,
          2 + Math.floor(g.roll() * (d.lumberjackMastery ? 9 : 3)),
        );
      }
    }
    return { events, changed };
  }
}
