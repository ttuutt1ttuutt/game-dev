import { test } from "node:test";
import assert from "node:assert/strict";
import { GameSession } from "../src/systems/GameSession";
import { CombatSystem } from "../src/systems/CombatSystem";
import { Enemy } from "../src/entities/Enemy";
import { Digit } from "../src/entities/Digit";
import {
  ResearchSystem,
  researchNode,
  roman,
} from "../src/systems/ResearchSystem";
import { LootSystem } from "../src/systems/LootSystem";
import { CLASSES, RICOCHET } from "../src/data/campaign";

test("group selection toggles living towers and issues distinct reachable destinations atomically", () => {
  const g = new GameSession();
  g.energy = 500;
  const d = g.deploy("rapid", { x: 1700, y: 1200 });
  g.setGroup([1, d.id]);
  assert.equal(g.group.size, 2);
  assert.equal(g.moveGroup({ x: 1600, y: 1400 }), 2);
  const a = g.combat.digits[0].destination!,
    b = d.destination!;
  assert.ok(Math.hypot(a.x - b.x, a.y - b.y) >= 60);
  g.setGroup([d.id], true);
  assert.deepEqual([...g.group], [1]);
  const before = g.combat.digits[0].destination;
  assert.throws(() => g.moveGroup({ x: -10000, y: -10000 }));
  assert.equal(g.combat.digits[0].destination, before);
});
test("ricochet upgrades cost 500 then 2500 and cap at two", () => {
  const g = new GameSession();
  assert.throws(() => g.upgradeRicochet());
  g.energy = 3000;
  g.upgradeRicochet();
  assert.equal(g.energy, 2500);
  g.upgradeRicochet();
  assert.equal(g.energy, 0);
  assert.throws(() => g.upgradeRicochet());
});
test("ricochet chooses closest unhit target, retains 50% original damage on both bounces and never revisits", () => {
  const c = new CombatSystem(),
    d = c.digit;
  d.cooldown = 100;
  const a = new Enemy("basic", { x: 1300, y: 1200 }),
    b = new Enemy("basic", { x: 1250, y: 1200 }),
    z = new Enemy("basic", { x: 1200, y: 1200 });
  c.enemies = [a, b, z];
  c.projectiles = [
    {
      x: a.x,
      y: a.y,
      target: a,
      damage: 20,
      source: d,
      bounceTargets: 2,
      bounceFraction: 0.5,
      visited: new Set([a]),
    },
  ];
  c.update(0);
  assert.equal(a.health, a.maxHealth - 20);
  assert.equal(c.projectiles[0].target, b);
  c.projectiles[0].x = b.x;
  c.projectiles[0].y = b.y;
  c.update(0);
  assert.equal(b.health, b.maxHealth - 10);
  assert.equal(c.projectiles[0].target, z);
  c.projectiles[0].x = z.x;
  c.projectiles[0].y = z.y;
  c.update(0);
  assert.equal(z.health, z.maxHealth - 10);
  assert.equal(c.projectiles.length, 0);
  assert.equal(RICOCHET.radius, 224);
});
test("out-of-range enemies do not receive ricochets", () => {
  const c = new CombatSystem(),
    d = c.digit;
  d.cooldown = 100;
  const a = new Enemy("basic", { x: 1300, y: 1200 }),
    b = new Enemy("basic", { x: 1000, y: 1200 });
  c.enemies = [a, b];
  c.projectiles = [
    {
      x: a.x,
      y: a.y,
      target: a,
      damage: 8,
      source: d,
      bounceTargets: 1,
      bounceFraction: 0.25,
    },
  ];
  c.update(0);
  assert.equal(b.health, b.maxHealth);
  assert.equal(c.projectiles.length, 0);
});
test("Lumberjack is melee and still fights when no Energy is left", () => {
  const g = new GameSession(),
    d = g.deploy("lumberjack", { x: 1400, y: 1300 });
  g.energy = 0;
  const e = new Enemy("basic", { x: d.x - 50, y: d.y });
  g.combat.enemies = [e];
  g.combat.digits = [d];
  g.update(0);
  assert.equal(e.health, e.maxHealth - 4);
  assert.equal(g.combat.projectiles.length, 0);
  assert.equal(CLASSES.lumberjack.cost, 60);
});
test("eight paid slices fell a 30-HP tree, produce 2–4 physical XP, and tree regrows at 120 seconds", () => {
  const g = new GameSession(() => 0.5);
  const tree = g.frontier.trees.find((t) =>
    g.navigation.valid({ x: t.x + 65, y: t.y }, 27, true),
  )!;
  const d = new Digit("lumberjack", { x: tree.x + 65, y: tree.y }, 20);
  g.combat.digits = [d];
  g.combat.enemies = [];
  g.energy = 32;
  for (let i = 0; i < 8; i++) {
    d.cooldown = 0;
    g.frontier.update(0, g);
  }
  assert.equal(tree.health, 0);
  assert.equal(g.energy, 0);
  assert.equal(tree.regrow, 120);
  const xp = g.loot.items.find((i) => i.kind === "experience");
  assert.ok(xp && xp.kind === "experience" && xp.amount === 3);
  g.combat.digits = [];
  g.frontier.update(119, g);
  assert.equal(tree.health, 0);
  g.frontier.update(1, g);
  assert.equal(tree.health, 30);
  d.cooldown = 0;
  g.combat.digits = [d];
  g.frontier.update(0, g);
  assert.equal(tree.health, 30);
});
test("tree obstacles disappear and return in pathfinding after regeneration", () => {
  const g = new GameSession();
  const tree = g.frontier.trees[0];
  assert.equal(g.navigation.valid(tree, 10), false);
  tree.health = 0;
  tree.regrow = 120;
  // Force the same navigation refresh used when the final slice lands.
  (g as any).refreshWalls();
  assert.equal(g.navigation.valid(tree, 10), true);
  g.frontier.update(120, g);
  (g as any).refreshWalls();
  assert.equal(g.navigation.valid(tree, 10), false);
});
test("rival kingdoms and their sentinels stay in their territories; remote guards do not block waves", () => {
  const g = new GameSession(() => 0.9);
  assert.equal(g.frontier.outposts.length, 2);
  assert.equal(g.combat.enemies.filter((e) => e.guardHome).length, 34);
  const o = g.frontier.outposts[0],
    guard = o.guards[0];
  g.combat.digits = [new Digit("heavy", { x: o.x + 235, y: o.y }, 1)];
  g.combat.digits[0].health = 100000;
  for (let i = 0; i < 300; i++) g.combat.update(1 / 60);
  for (const e of o.guards)
    assert.ok(Math.hypot(e.x - o.x, e.y - o.y) <= 340.1);
  g.combat.digits[0].x = o.x + 1400;
  g.combat.digits[0].health = 300;
  g.combat.enemyProjectiles = [];
  for (let i = 0; i < 60; i++) g.combat.update(1 / 60);
  assert.equal(g.combat.digits[0].health, 300);
  const fresh = new GameSession(() => 0.9);
  fresh.waves.start();
  fresh.waves.spawned = fresh.waves.current.enemies.length;
  fresh.waves.clock = 100;
  fresh.update(0);
  assert.equal(fresh.waves.active, false);
});
test("conquest pays RP, XP and capacity once and dismisses the defeated kingdom's guards", () => {
  const g = new GameSession(() => 0.9),
    o = g.frontier.outposts[0];
  o.castle.health = 1;
  const d = g.digit!;
  g.combat.projectiles = [
    { x: o.x, y: o.y, target: o.castle, damage: 10, source: d },
  ];
  g.update(0);
  assert.equal(o.conquered, true);
  assert.ok(o.guards.every((e) => !e.alive));
  assert.equal(g.research.points, 3);
  assert.equal(g.experience, 150);
  assert.equal(g.towerLimit, 11);
  assert.ok(!g.combat.enemies.some((e) => e.outpostId === o.id));
  g.frontier.conquer(o.castle, g);
  assert.equal(g.experience, 150);
});
test("Healing Paradise adds 10 max/current HP once for existing and future towers, without reviving dead units", () => {
  const g = new GameSession();
  g.research.points = 100;
  const d = g.digit!;
  d.health = 100;
  g.discover("healingParadise");
  assert.equal(d.maxHealth, 200);
  assert.equal(d.health, 110);
  g.discover("safe-1");
  assert.equal(d.health, 110);
  g.energy = 1000;
  const next = g.deploy("rapid", { x: 1700, y: 1200 });
  assert.equal(next.maxHealth, 150);
  assert.equal(next.health, 150);
});
test("Safe and sound I–IV multiply all healing, while wall upgrades branch from Healing Paradise without flat HP bonuses", () => {
  const g = new GameSession();
  g.research.points = 100;
  assert.throws(() => g.discover("walls-1"));
  g.discover("healingParadise");
  const d = g.digit!;
  d.health = 100;
  const healer = new Digit("healer", { x: d.x - 80, y: d.y }, 3);
  g.combat.digits.push(healer);
  for (let i = 1; i <= 4; i++) g.discover(`safe-${i}`);
  g.support.update(3, g.combat);
  assert.ok(Math.abs(d.health - (110.8 + 1.62)) < 1e-8);
  g.discover("walls-1");
  g.discover("walls-2");
  g.discover("walls-3");
  g.energy = 1000;
  const w = g.placeWall({ x: 1300, y: 1400 }, 0, 3);
  assert.equal(w.maxHealth, 800);
  assert.equal(w.health, 800);
  assert.equal(researchNode("walls-1")?.parent, "healingParadise");
  assert.equal(researchNode("defensive-1"), undefined);
});
test("research prices follow stages and repeated names use Roman numerals", () => {
  const r = new ResearchSystem();
  for (const node of r.visibleNodes()) {
    let depth = 1,
      parent = node.parent;
    while (parent) {
      const n = researchNode(parent);
      assert.ok(n);
      depth++;
      parent = n.parent;
    }
    assert.ok(
      node.cost >= 1 && node.cost <= 10,
      `${node.id}: ${node.cost} at stage ${depth}`,
    );
  }
  assert.equal(roman(14), "XIV");
  assert.equal(researchNode("discount-2")?.name, "Tile economy II");
  assert.equal(researchNode("safe-4")?.name, "Safe and sound IV");
});
test("higher-level kills leave more XP while number quality stays low", () => {
  const first = new LootSystem(() => 0.001),
    late = new LootSystem(() => 0.001);
  first.items = [];
  late.items = [];
  first.drops({ x: 1000, y: 1000 }, 1);
  late.drops({ x: 1000, y: 1000 }, 30);
  const total = (l: LootSystem) =>
    l.items.reduce((s, i) => s + (i.kind === "experience" ? i.amount : 0), 0);
  assert.ok(total(late) > total(first));
  const small = first.items.find(
      (i) => i.kind === "tile" && typeof i.tile === "number",
    ),
    large = late.items.find(
      (i) => i.kind === "tile" && typeof i.tile === "number",
    );
  assert.ok(
    small &&
      large &&
      small.kind === "tile" &&
      large.kind === "tile" &&
      large.tile === small.tile &&
      Number(large.tile) <= 10,
  );
});

test("clicking a tree assigns a clear harvesting approach", () => {
  const g = new GameSession();
  const tree = g.frontier.trees.find((t) =>
    g.navigation.valid({ x: t.x + 65, y: t.y }, 27, true),
  )!;
  const d = new Digit("lumberjack", { x: tree.x + 65, y: tree.y }, 20);
  d.navigation = g.navigation;
  g.combat.digits = [d];
  g.moveDigit(d, tree);
  assert.ok(d.destination);
  assert.ok(g.navigation.valid(d.destination, 27, true));
  assert.ok(
    Math.hypot(d.destination.x - tree.x, d.destination.y - tree.y) <=
      tree.radius + 58,
  );
});
test("Lumberjacks can approach and strike the larger rival kingdom body", () => {
  const g = new GameSession(),
    o = g.frontier.outposts[0],
    d = new Digit("lumberjack", { x: o.x + 180, y: o.y }, 20);
  d.navigation = g.navigation;
  g.combat.digits = [d];
  g.moveDigit(d, o);
  assert.ok(d.destination);
  d.x = d.destination.x;
  d.y = d.destination.y;
  d.destination = null;
  d.cooldown = 0;
  g.combat.enemies = [o.castle];
  g.combat.update(0);
  assert.equal(o.castle.health, o.castle.maxHealth - 2);
});
