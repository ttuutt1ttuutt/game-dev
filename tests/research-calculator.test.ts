import { test } from "node:test";
import assert from "node:assert/strict";
import { ResearchSystem, researchNode } from "../src/systems/ResearchSystem";
import { GameSession } from "../src/systems/GameSession";
import { tileCount } from "../src/systems/TileSystem";
import { Enemy } from "../src/entities/Enemy";
test("research branches validate parent, currency and repeats with capped ranks", () => {
  const r = new ResearchSystem();
  r.points = 100000;
  assert.throws(() => r.unlock("division"));
  r.unlock("multiplication");
  r.unlock("exponents");
  for (let n = 1; n <= 5; n++) r.unlock(`math-${n}`);
  assert.equal(r.rank("math"), 5);
  assert.equal(researchNode("math-6"), undefined);
  assert.ok(r.visibleNodes().some((n) => n.id === "math-5"));
  const points = r.points;
  assert.throws(() => r.unlock("math-20"));
  assert.throws(() => r.unlock("unknown"));
  assert.equal(r.points, points);
});
test("number discount is exactly two XP for the first rank and applies to purchases", () => {
  const g = new GameSession();
  g.research.points = 10;
  g.discover("extraExperience");
  g.discover("discount-1");
  assert.equal(g.numberBoxCost(1), 33);
  g.experience = 100;
  g.buyNumberBox(1);
  assert.equal(g.experience, 67);
});
test("experience echo research creates a separate physical bob; collector windfall adds 1.5", () => {
  const g = new GameSession(() => 0.01);
  g.research.points = 20;
  g.discover("extraExperience");
  g.discover("collectorLuck-1");
  g.energy = 250;
  const collector = g.deploy("collector", { x: 1400, y: 1250 });
  g.loot.items = [
    { id: 98, x: collector.x, y: collector.y, kind: "experience", amount: 1 },
  ];
  g.update(0);
  assert.equal(g.experience, 2.5);
  const enemy = new Enemy("basic", { x: 1000, y: 1200 });
  enemy.health = 1;
  g.combat.enemies = [enemy];
  g.combat.projectiles = [
    {
      x: enemy.x,
      y: enemy.y,
      target: enemy,
      damage: 10,
      source: g.combat.digits[0],
    },
  ];
  g.update(0);
  assert.equal(g.loot.items.filter((i) => i.kind === "experience").length, 3);
});
test("calculator merge spends only on a valid affordable confirmation and preserves symbol", () => {
  const g = new GameSession();
  g.tiles.bag = { "n:2": 1, "n:3": 1, "s:+": 1 };
  g.calculator.set(0, 2);
  g.calculator.set(1, "+");
  g.calculator.set(2, 3);
  const before = JSON.stringify(g.calculator.grid),
    energy = g.energy;
  assert.throws(() => g.calculator.execute("merge"));
  assert.equal(JSON.stringify(g.calculator.grid), before);
  assert.equal(g.energy, energy);
  g.experience = 100;
  const p = g.calculator.preview("merge");
  g.calculator.execute("merge");
  assert.equal(g.energy, energy - p.energy);
  assert.equal(g.experience, 100 - p.experience);
  assert.equal(g.tiles.bag["n:5"], 1);
  assert.deepEqual(g.calculator.grid, [null, "+", null, null, null]);
  g.calculator.remove(1);
  assert.equal(g.tiles.bag["s:+"], 1);
});
test("calculator rejects fractions/zero/out-of-range and costs increase with operand size", () => {
  const g = new GameSession();
  g.research.points = 20;
  g.discover("multiplication");
  g.calculator.grid = [2, "+", 3];
  const small = g.calculator.preview("merge");
  g.calculator.grid = [10, "×", 5];
  const large = g.calculator.preview("merge");
  assert.ok(large.energy > small.energy && large.experience > small.experience);
  for (const recipe of [
    [2, "÷", 3],
    [50, "+", 50],
    [2, "−", 2],
  ] as const) {
    g.calculator.grid = [...recipe];
    assert.throws(() => g.calculator.preview("merge"));
  }
});
test("default split mode consumes one tile and creates two conserving its numeric value", () => {
  const g = new GameSession();
  g.calculator.grid = [10, "−", null];
  assert.deepEqual(g.calculator.preview("split", 3).outputs, [7, 3]);
  g.research.points = 20;
  g.discover("multiplication");
  g.experience = 100;
  const p = g.calculator.execute("split", 3);
  assert.deepEqual(p.outputs, [7, 3]);
  g.calculator.grid = [7, "−", null];
  assert.deepEqual(g.calculator.preview("split", 3).outputs, [4, 3]);
  g.calculator.grid = [14, "−", null];
  assert.deepEqual(g.calculator.preview("split", 2).outputs, [12, 2]);
  g.calculator.grid = [null, "−", null];
  assert.equal(g.tiles.bag["n:3"], 1);
  assert.equal(g.tiles.bag["n:7"], 1);
  assert.deepEqual(g.calculator.grid, [null, "−", null]);
  assert.equal(tileCount(g.tiles.bag), 2);
});
test("calculator reserved tiles are restored from the wave snapshot", () => {
  const g = new GameSession();
  g.tiles.bag = { "n:2": 3, "n:3": 3, "s:+": 1 };
  g.calculator.set(0, 2);
  g.calculator.set(1, "+");
  g.calculator.set(2, 3);
  g.startWave();
  g.calculator.remove(0);
  g.resurrect();
  assert.deepEqual(g.calculator.grid, [2, "+", 3, null, null]);
  assert.equal(tileCount(g.tiles.bag), 4);
});
