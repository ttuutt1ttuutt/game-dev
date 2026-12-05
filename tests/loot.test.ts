import { test } from "node:test";
import assert from "node:assert/strict";
import { LootSystem, numberRange } from "../src/systems/LootSystem";
import { GameSession } from "../src/systems/GameSession";
import { Enemy } from "../src/entities/Enemy";
import { WORLD } from "../src/data/balance";
test("50 percent experience roll and independent 1 percent number roll", () => {
  let xp = 0,
    tiles = 0;
  for (let i = 0; i < 1000; i++) {
    const sequence = [i / 1000, 0.5, i / 1000, 0.5];
    let c = 0;
    const l = new LootSystem(() => sequence[c++]);
    l.items = []; // account for the weighted XP draw only on successful XP rolls
    const values =
      i < 500 ? [i / 1000, 0.5, i / 1000, 0.5] : [i / 1000, i / 1000, 0.5];
    c = 0;
    const t = new LootSystem(() => values[c++]);
    t.items = [];
    t.drops({ x: 1000, y: 1000 }, 1);
    xp += t.items.filter((x) => x.kind === "experience").length;
    tiles += t.items.filter((x) => x.kind === "tile").length;
  }
  assert.equal(xp, 500);
  assert.equal(tiles, 10);
});
test("XP drops are worth 1, 2 or 5 and number bands increase with level", () => {
  for (const [roll, amount] of [
    [0.1, 1],
    [0.8, 2],
    [0.99, 5],
  ]) {
    let i = 0;
    const values = [0.1, roll, 0.9],
      l = new LootSystem(() => values[i++]);
    l.items = [];
    l.drops({ x: 1000, y: 1000 }, 1);
    assert.equal((l.items[0] as { amount: number }).amount, amount);
  }
  assert.ok(numberRange(10).min > numberRange(1).min);
  assert.ok(numberRange(10).max > numberRange(1).max);
  assert.equal(numberRange(100).max, 50);
});
test("loot is not automatically granted; normal and collector pickup radii differ", () => {
  const g = new GameSession();
  g.loot.items = [
    {
      id: 99,
      x: g.digit!.x - 100,
      y: g.digit!.y,
      kind: "experience",
      amount: 5,
    },
  ];
  g.update(0);
  assert.equal(g.experience, 0);
  g.energy = 250;
  g.deploy("collector", { x: g.digit!.x - 180, y: g.digit!.y });
  g.update(0);
  assert.equal(g.experience, 5);
  assert.equal(g.loot.items.length, 0);
  assert.equal(g.digit!.damage, 0);
});
test("killing enemies does not directly grant experience or number tiles", () => {
  const g = new GameSession(() => 0.1);
  const d = g.digit!,
    e = new Enemy("basic", { x: d.x - 120, y: d.y });
  e.health = 1;
  g.combat.enemies = [e];
  g.combat.projectiles = [{ x: e.x, y: e.y, target: e, damage: 10, source: d }];
  g.update(0);
  assert.equal(g.experience, 0);
  assert.equal(Object.keys(g.tiles.bag).length, 0);
  assert.ok(g.loot.items.some((i) => i.kind === "experience"));
});

test("destroyed tower slots become distinct physical loot items", () => {
  const g = new GameSession(),
    d = g.digit!;
  d.grid = [2, "+", 3];
  d.health = 1;
  d.cooldown = 100;
  const enemy = new Enemy("basic", { x: d.x - 20, y: d.y });
  enemy.attackers.add(d);
  g.combat.enemies = [enemy];
  g.update(0);
  assert.equal(g.combat.digits.length, 0);
  const items = g.loot.items.filter((i) => i.kind === "tile");
  assert.equal(items.length, 3);
  assert.equal(new Set(items.map((i) => i.id)).size, 3);
});
