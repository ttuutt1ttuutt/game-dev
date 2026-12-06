import { OBSTACLES, OUTPOSTS, type Obstacle } from "../data/balance";
import { ENEMIES } from "../data/campaign";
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
    const castle = new Enemy("fortress", o);
    castle.outpostId = id;
    const guards = Array.from({ length: 3 }, (_, i) => {
      const angle = (i * Math.PI * 2) / 3;
      const e = new Enemy((["sentinel", "archer", "mage"] as const)[i], {
        x: o.x + Math.cos(angle) * 120,
        y: o.y + Math.sin(angle) * 120,
      });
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
    g.combat.enemies.push(
      ...this.outposts.flatMap((o) => [o.castle, ...o.guards]),
    );
  }
  alertGuards() {
    for (const outpost of this.outposts)
      if (!outpost.conquered) {
        const attackers = new Set([
          ...outpost.castle.attackers,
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
    g.experience += 150;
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
      tree.health = Math.max(0, tree.health - 4);
      d.cooldown = d.attackInterval;
      d.swing();
      d.aim = Math.atan2(tree.y - d.y, tree.x - d.x);
      events.push({ type: "chop", x: tree.x, y: tree.y, digit: d, amount: 4 });
      if (tree.health === 0) {
        tree.regrow = 120;
        changed = true;
        g.loot.experience(tree, 2 + Math.floor(g.roll() * 3));
      }
    }
    return { events, changed };
  }
}
