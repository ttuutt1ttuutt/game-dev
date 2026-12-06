import { WORLD, type Point } from "../data/balance";
import {
  CAMP,
  ENEMIES,
  enemyTier,
  tierScale,
  type EnemyKind,
} from "../data/campaign";
import { Enemy } from "../entities/Enemy";
import type { GameSession } from "./GameSession";
export class CampSystem {
  camps: {
    id: number;
    x: number;
    y: number;
    members: Enemy[];
    raiding: boolean;
    cleared: boolean;
  }[] = [];
  trySpawn(g: GameSession) {
    if (g.roll() >= CAMP.chance) return;
    const kinds: EnemyKind[] = [
      "armored",
      "sentinel",
      "brute",
      "archer",
      "mage",
    ];
    for (let attempt = 0; attempt < 80; attempt++) {
      const p: Point = {
        x: WORLD.minX + 250 + g.roll() * (WORLD.width - 500),
        y: WORLD.minY + 250 + g.roll() * (WORLD.height - 500),
      };
      if (
        Math.hypot(p.x - WORLD.center.x, p.y - WORLD.center.y) < 900 ||
        g.frontier.outposts.some(
          (o) => Math.hypot(o.x - p.x, o.y - p.y) < 650,
        ) ||
        !g.navigation.valid(p, 45)
      )
        continue;
      const positions = Array.from({ length: CAMP.troops }, (_, i) => ({
        x: p.x + Math.cos((i * Math.PI * 2) / 5) * 90,
        y: p.y + Math.sin((i * Math.PI * 2) / 5) * 90,
      }));
      if (positions.some((pos) => !g.navigation.valid(pos, 30))) continue;
      const id = this.camps.length + 1,
        raiding = g.roll() < 0.5,
        tier = Math.min(10, Math.max(2, enemyTier(g.waves.index + 1) + 1));
      const members = positions.map((pos) => {
        const kind =
            kinds[
              Math.min(kinds.length - 1, Math.floor(g.roll() * kinds.length))
            ],
          e = new Enemy(kind, pos, tierScale(tier) * 3, tier);
        e.campId = id;
        e.setNavigation(g.navigation);
        if (!raiding) {
          e.guardHome = { ...p };
          e.guardPost = { ...pos };
          e.guardRadius = 300;
        }
        return e;
      });
      this.camps.push({ id, ...p, members, raiding, cleared: false });
      g.combat.enemies.push(...members);
      g.supplyNotice = `Enemy camp spotted · ${Math.round(p.x)}, ${Math.round(p.y)} · ${raiding ? "raiding party" : "fortified patrol"}`;
      g.supplySerial++;
      return;
    }
  }
  update(g: GameSession) {
    for (const camp of this.camps)
      if (!camp.cleared && camp.members.every((e) => !e.alive)) {
        camp.cleared = true;
        const xp = 100 + Math.floor(g.roll() * 51);
        g.research.points++;
        const received = g.gainExperience(xp * 2);
        g.lastPickup = `Camp defeated · +1 RP · +${received} XP`;
        g.pickupSerial++;
      }
  }
}
