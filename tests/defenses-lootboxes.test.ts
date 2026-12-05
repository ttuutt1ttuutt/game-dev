import { test } from "node:test";
import assert from "node:assert/strict";
import { GameSession } from "../src/systems/GameSession";
import { CombatSystem } from "../src/systems/CombatSystem";
import { LootSystem } from "../src/systems/LootSystem";
import { Digit } from "../src/entities/Digit";
import { Enemy } from "../src/entities/Enemy";
import { Wall, segmentDistance } from "../src/entities/Wall";
import { LAUNCHER, CLASSES, SUPPORT } from "../src/data/campaign";
import { WORLD } from "../src/data/balance";
import { tileCount } from "../src/systems/TileSystem";

test("support prices and collector collection/healing range are updated", () => {
  assert.equal(CLASSES.collector.cost, 120);
  assert.equal(CLASSES.healer.cost, 250);
  assert.equal(CLASSES.collector.pickup, 232.5);
  assert.equal(SUPPORT.collectorRadius, 232.5);
});
test("unprovoked enemies prioritize nearest support when closer than kingdom, otherwise kingdom", () => {
  for (const kind of ["collector", "healer"] as const) {
    const c = new CombatSystem(),
      e = new Enemy("basic", { x: 1300, y: 1200 }),
      support = new Digit(kind, { x: 1325, y: 1200 }, 2);
    c.digits = [support];
    c.enemies = [e];
    c.update(0);
    assert.ok(support.health < support.maxHealth);
    assert.equal(c.baseHealth, 100);
    const near = new Enemy("basic", { x: 1554, y: 1200 });
    c.enemies = [near];
    const hp = support.health;
    c.update(0);
    assert.equal(support.health, hp);
    assert.ok(c.baseHealth < 100);
  }
});
test("launcher upgrades enforce exact sequential prices and bounded rank", () => {
  const g = new GameSession();
  assert.throws(() => g.upgradeLauncher());
  g.energy = 6000;
  g.upgradeLauncher();
  assert.equal(g.energy, 5000);
  assert.equal(g.combat.launcherRank, 1);
  g.upgradeLauncher();
  assert.equal(g.energy, 0);
  assert.equal(g.combat.launcherRank, 2);
  assert.throws(() => g.upgradeLauncher());
  assert.equal(g.combat.launcherRank, 2);
});
test("bombs aim at farthest then nearest, wait for impact, damage an area and credit kills once", () => {
  const c = new CombatSystem();
  c.digits = [];
  c.launcherRank = 2;
  const near = new Enemy("armored", { x: 1400, y: 1200 }),
    far = new Enemy("armored", { x: 1100, y: 1200 }),
    cluster = new Enemy("armored", { x: 1100, y: 1230 });
  // furthest is the cluster member, and both far enemies lie in its blast.
  c.enemies = [near, far, cluster];
  c.update(0);
  assert.equal(c.bombs.length, 2);
  assert.equal(c.bombs[0].y, 1230);
  assert.equal(c.bombs[1].x, 1400);
  const hp = far.health;
  c.update(0.4);
  assert.equal(far.health, hp);
  far.health = 1;
  cluster.health = 1;
  const events = c.update(0.5);
  assert.equal(c.defeated, 2);
  assert.equal(events.filter((e) => e.type === "defeat").length, 2);
  assert.equal(c.bombs.length, 0);
  assert.equal(near.health, near.maxHealth - LAUNCHER.damage);
  c.update(0);
  assert.equal(c.defeated, 2);
});
test("wall placement is rotated, rejects overlaps atomically, uses fixed prices and researched HP", () => {
  const g = new GameSession();
  g.energy = 1000;
  assert.throws(() => g.placeWall(WORLD.center, 0));
  assert.equal(g.energy, 1000);
  const w = g.placeWall({ x: 1300, y: 1200 }, Math.PI / 2);
  assert.equal(w.health, 200);
  assert.equal(g.energy, 900);
  assert.ok(Math.abs(w.blocks[0].x - 1300) < 1e-9);
  assert.equal(w.blocks[0].y, 1164);
  assert.throws(() => g.placeWall({ x: 1300, y: 1200 }, 0));
  assert.throws(() => g.placeWall({ x: 1250, y: 1400 }, 0, 1));
  assert.equal(g.energy, 900);
  g.research.points = 30;
  g.discover("healingParadise");
  g.discover("walls-1");
  g.discover("walls-2");
  g.discover("walls-3");
  const strong = g.placeWall({ x: 1300, y: 1400 }, 0, 3);
  assert.equal(strong.maxHealth, 800);
  assert.equal(g.energy, 550);
  g.placeWall({ x: 1700, y: 1400 }, 0);
  assert.equal(g.energy, 450);
});
test("enemies stop at and destroy blocking walls before advancing to kingdom", () => {
  const c = new CombatSystem();
  c.digits = [];
  const wall = new Wall(1400, 1200, Math.PI / 2),
    e = new Enemy("basic", { x: 1320, y: 1200 });
  c.walls = [wall];
  c.enemies = [e];
  for (let i = 0; i < 300; i++) c.update(1 / 60);
  assert.ok(wall.health < 200);
  assert.equal(c.baseHealth, 100);
  assert.ok(e.x <= 1400);
  wall.health = 1;
  e.attackClock = 0;
  const events = c.update(0);
  assert.equal(wall.health, 0);
  assert.ok(events.some((e) => e.type === "wall-defeat"));
  const x = e.x;
  for (let i = 0; i < 120; i++) c.update(1 / 60);
  assert.ok(e.x > x);
});
test("friendly towers reroute around new walls and gain a clear route after their destruction", () => {
  const g = new GameSession();
  const d = g.digit!;
  g.moveDigit(d, { x: 1300, y: 1230 });
  const w = g.placeWall({ x: 1360, y: 1230 }, Math.PI / 2);
  assert.ok(d.route.length > 1);
  let p = { x: d.x, y: d.y };
  for (const next of d.route) {
    for (const b of w.blocks)
      assert.ok(segmentDistance(b, p, next) > Wall.radius + 27);
    p = next;
  }
  g.moveDigit(d, { x: w.x, y: w.y });
  assert.ok(d.destination && g.navigation.valid(d.destination, 24, true));
  w.health = 0;
  g.update(0);
  assert.equal(g.combat.walls.length, 0);
  assert.ok(g.canPlace({ x: w.x, y: w.y }));
});
test("wave box chance is 25 percent, scales content, and restricts symbols to supplied unlocks", () => {
  let count = 0;
  for (let i = 0; i < 100; i++) {
    let first = true;
    const l = new LootSystem(() => {
      if (first) {
        first = false;
        return i / 100;
      }
      return 0.5;
    });
    if (l.waveBox(1, ["+", "−"], () => true)) count++;
  }
  assert.equal(count, 25);
  const l = new LootSystem(() => 0.1);
  l.waveBox(1, ["+", "−"], () => true);
  l.waveBox(20, ["+", "−", "×"], () => true);
  const boxes = l.items.filter((i) => i.kind === "lootbox");
  assert.equal(boxes.length, 2);
  if (boxes[0].kind !== "lootbox" || boxes[1].kind !== "lootbox") throw Error();
  assert.ok(boxes[0].contents.numbers.length < 10);
  assert.ok(boxes[0].contents.symbols.length < 5);
  assert.ok(
    boxes[1].contents.numbers.length > boxes[0].contents.numbers.length,
  );
  assert.ok(boxes[1].contents.experience > boxes[0].contents.experience);
  assert.ok(boxes[0].contents.symbols.every((s) => s === "+" || s === "−"));
});
test("manual and automatic waves roll only once and unopened boxes give no inventory", () => {
  const g = new GameSession(() => 0.1);
  g.startWave();
  const count = g.loot.items.filter((i) => i.kind === "lootbox").length;
  assert.equal(count, 1);
  g.update(0);
  g.update(0);
  assert.equal(g.loot.items.filter((i) => i.kind === "lootbox").length, 1);
  assert.equal(tileCount(g.tiles.bag), 0);
  const box = g.loot.items.find((i) => i.kind === "lootbox")!;
  box.x = g.digit!.x;
  box.y = g.digit!.y;
  g.update(0);
  assert.ok(g.experience > 0);
  assert.ok(tileCount(g.tiles.bag) > 0);
  const auto = new GameSession(() => 0.1);
  auto.update(30);
  assert.equal(auto.loot.items.filter((i) => i.kind === "lootbox").length, 1);
});
test("Surge purchase is a one-time 200 XP unlock per expedition; cooldown and pause remain effective", () => {
  const g = new GameSession(() => 0.9);
  g.startWave();
  assert.throws(() => g.surge());
  g.experience = 199;
  assert.throws(() => g.buySurge());
  assert.equal(g.experience, 199);
  g.experience = 200;
  g.buySurge();
  assert.equal(g.experience, 0);
  assert.throws(() => g.buySurge());
  g.surge();
  assert.equal(g.ability.haste, 1.8);
  assert.throws(() => g.surge());
  g.paused = true;
  g.update(20);
  assert.equal(g.ability.remaining, 6);
  g.paused = false;
  g.update(6);
  assert.equal(g.ability.haste, 1);
});
