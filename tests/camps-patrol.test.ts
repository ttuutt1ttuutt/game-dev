import { test } from "node:test";
import assert from "node:assert/strict";
import { GameSession } from "../src/systems/GameSession";
import { WORLD } from "../src/data/balance";
function campSession(raiding: boolean) {
  const draws: number[] = [];
  let calls = 0;
  const g = new GameSession(() => {
    calls++;
    return draws.shift() ?? 0.9;
  });
  let point: { x: number; y: number } | undefined;
  for (
    let x = WORLD.minX + 350;
    x < WORLD.minX + WORLD.width - 350 && !point;
    x += 100
  )
    for (
      let y = WORLD.minY + 350;
      y < WORLD.minY + WORLD.height - 350;
      y += 100
    ) {
      const p = { x, y };
      if (
        Math.hypot(x - WORLD.center.x, y - WORLD.center.y) < 900 ||
        g.frontier.outposts.some((o) => Math.hypot(x - o.x, y - o.y) < 650) ||
        !g.navigation.valid(p, 45)
      )
        continue;
      const poses = Array.from({ length: 5 }, (_, i) => ({
        x: x + Math.cos((i * Math.PI * 2) / 5) * 90,
        y: y + Math.sin((i * Math.PI * 2) / 5) * 90,
      }));
      if (poses.every((q) => g.navigation.valid(q, 30))) {
        point = p;
        break;
      }
    }
  assert.ok(point);
  draws.push(
    0,
    (point.x - WORLD.minX - 250) / (WORLD.width - 500),
    (point.y - WORLD.minY - 250) / (WORLD.height - 500),
    raiding ? 0.1 : 0.9,
    0.1,
    0.3,
    0.5,
    0.7,
    0.9,
    0.9,
  );
  return { g, calls: () => calls };
}

test("camps roll once per new wave, contain five strong random troops and persist through retry without rerolling", () => {
  const { g, calls } = campSession(true);
  g.startWave();
  assert.equal(g.camps.camps.length, 1);
  const camp = g.camps.camps[0];
  assert.equal(camp.members.length, 5);
  assert.equal(camp.raiding, true);
  assert.ok(camp.members.every((e) => e.campId === camp.id && !e.guardHome));
  const before = calls();
  g.resurrect();
  assert.equal(calls(), before);
  assert.equal(g.camps.camps.length, 1);
  assert.deepEqual([g.camps.camps[0].x, g.camps.camps[0].y], [camp.x, camp.y]);
  assert.ok(g.combat.enemies.includes(g.camps.camps[0].members[0]));
});
test("defensive camps guard their area and are excluded from wave completion", () => {
  const { g } = campSession(false);
  g.startWave();
  const camp = g.camps.camps[0];
  assert.ok(camp.members.every((e) => e.guardHome && e.guardPost));
  g.waves.spawned = g.waves.current.enemies.length;
  g.update(0);
  assert.equal(g.waves.active, false);
  assert.equal(camp.cleared, false);
});
test("defeating all five camp troops awards one RP and 200–300 XP only once", () => {
  const { g } = campSession(true);
  g.startWave();
  for (const e of g.camps.camps[0].members) e.health = 0;
  g.update(0);
  assert.equal(g.research.points, 1);
  assert.ok(g.experience >= 200 && g.experience <= 300);
  const xp = g.experience;
  g.update(0);
  assert.equal(g.experience, xp);
  assert.equal(g.research.points, 1);
});
test("stronghold guards patrol and scan for nearby towers without being attacked first", () => {
  const g = new GameSession(() => 0.9),
    o = g.frontier.outposts[0],
    d = g.digit!;
  d.cooldown = 100;
  const initial = o.guards.map((e) => ({ x: e.x, y: e.y }));
  for (let i = 0; i < 30; i++) g.update(0.1);
  assert.ok(
    o.guards.some(
      (e, i) => Math.hypot(e.x - initial[i].x, e.y - initial[i].y) > 2,
    ),
  );
  d.x = o.x + 290;
  d.y = o.y;
  d.health = 100000;
  g.update(0.1);
  assert.ok(o.guards.every((e) => e.attackers.has(d)));
  assert.ok(o.guards.every((e) => Math.hypot(e.x - o.x, e.y - o.y) < 350));
});
test("wave spawns vary beyond the old fixed ring and remain inside the expanded map", () => {
  let seed = 12;
  const g = new GameSession(() => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  });
  g.startWave();
  const enemies = g.waves.update(1000);
  assert.ok(enemies.some((e) => e.distanceToHome > 1500));
  assert.ok(enemies.every((e) => g.navigation.valid(e, 5)));
  assert.ok(
    new Set(enemies.map((e) => Math.floor(e.distanceToHome / 200))).size >= 2,
  );
});

test("stronghold ranged guards fire at an unprovoking tower in weapon range outside the melee patrol leash", () => {
  const g = new GameSession(),
    o = g.frontier.outposts[0],
    archer = o.guards.find((e) => e.kind === "archer")!,
    d = g.digit!;
  g.combat.enemies = [archer];
  d.x = archer.x + archer.spec.attackRange - 10;
  d.y = archer.y;
  d.cooldown = 100;
  assert.ok(Math.hypot(d.x - o.x, d.y - o.y) > archer.guardRadius);
  g.combat.update(0);
  assert.equal(g.combat.enemyProjectiles.length, 1);
  assert.equal(g.combat.enemyProjectiles[0].target, d);
});
