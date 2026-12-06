import { test } from "node:test";
import assert from "node:assert/strict";
import { GameSession } from "../src/systems/GameSession";
import { ResearchSystem, researchLayout } from "../src/systems/ResearchSystem";
import { Digit } from "../src/entities/Digit";
import { Enemy } from "../src/entities/Enemy";
import { CLASSES } from "../src/data/campaign";
import { CombatSystem } from "../src/systems/CombatSystem";
import { SupportSystem } from "../src/systems/SupportSystem";
import { supplyPointer } from "../src/ui/SupplyPointer";
const near = (a: number, b: number) =>
  assert.ok(Math.abs(a - b) < 1e-8, `${a} != ${b}`);
test("five research roots cost one RP and the radial layout has no overlapping cards", () => {
  const r = new ResearchSystem();
  const roots = r.visibleNodes().filter((n) => !n.parent);
  assert.equal(roots.length, 5);
  assert.ok(roots.every((n) => n.cost === 1));
  const layout = researchLayout(r.visibleNodes());
  for (const a of layout.nodes) {
    assert.ok(a.x >= 0 && a.y >= 0);
    for (const b of layout.nodes)
      if (a.id !== b.id)
        assert.ok(
          Math.abs(a.x - b.x) >= 180 || Math.abs(a.y - b.y) >= 86,
          `${a.id} overlaps ${b.id}`,
        );
  }
  const rootAngles = layout.nodes
    .filter((n) => !n.parent)
    .map((n) =>
      Math.atan2(n.y + 43 - layout.center.y, n.x + 90 - layout.center.x),
    );
  assert.equal(new Set(rootAngles.map((a) => a.toFixed(2))).size, 5);
});
test("one RP is awarded on every fifth completed wave, never each update or on defeat", () => {
  const g = new GameSession(() => 0.99);
  g.combat.enemies = [];
  for (let wave = 1; wave <= 15; wave++) {
    g.startWave();
    g.waves.spawned = g.waves.current.enemies.length;
    g.update(0);
    assert.equal(g.research.points, Math.floor(wave / 5));
    g.update(0);
    assert.equal(g.research.points, Math.floor(wave / 5));
  }
});
test("Lumberjack purchases gate research, apply to existing/new units, and survive retries", () => {
  const g = new GameSession(() => 0.99);
  g.energy = 10000;
  g.research.points = 20;
  g.towerLimitRank = 20;
  const places = [
    { x: 1400, y: 1400 },
    { x: 1500, y: 1400 },
    { x: 1600, y: 1400 },
    { x: 1700, y: 1400 },
    { x: 1800, y: 1400 },
  ];
  // Clear obstacles for deployment; failed purchases must not count.
  g.frontier.trees.forEach((t) => (t.health = 0));
  (g as any).refreshWalls();
  assert.throws(() => g.discover("lumberjack-1"), /3 Lumberjack/);
  assert.throws(() => g.deploy("lumberjack", { x: 1600, y: 1200 }));
  assert.equal(g.research.lumberjackPurchases, 0);
  const axes: Digit[] = [];
  for (let i = 0; i < 10; i++) {
    const p = { ...places[i % 5], y: 1400 + Math.floor(i / 5) * 100 };
    axes.push(g.deploy("lumberjack", p));
    if (i === 2) g.discover("lumberjack-1");
    if (i === 4) g.discover("lumberjack-2");
  }
  const hp = CLASSES.lumberjack.health * 1.25;
  assert.ok(
    axes.every((d) => d.maxHealth === hp && d.health === hp && d.damage === 6),
  );
  const before = g.research.points;
  g.discover("lumberjack-3");
  assert.equal(g.research.points, before - 1);
  const d = axes[0];
  d.health = d.maxHealth * 0.29;
  assert.equal(d.damage, 9);
  assert.equal(d.treeDamage, 9);
  d.health = d.maxHealth * 0.3;
  assert.equal(d.damage, 6);
  g.startWave();
  g.resurrect();
  assert.equal(g.research.lumberjackPurchases, 10);
  assert.ok(
    g.combat.digits
      .filter((d) => d.kind === "lumberjack")
      .every((d) => d.lumberjackMastery),
  );
});
test("mastery chops twice as fast, changes tree XP to 2–10 and benefits tree damage", () => {
  for (const [roll, xp] of [
    [0, 2],
    [0.9999, 10],
  ]) {
    const g = new GameSession(() => roll);
    g.combat.enemies = [];
    g.energy = 100;
    const tree = g.frontier.trees[0];
    tree.health = 1;
    const d = new Digit("lumberjack", { x: tree.x - 30, y: tree.y });
    d.lumberjackMastery = true;
    d.lumberjackDamage = 2;
    d.health = d.maxHealth * 0.2;
    g.combat.digits = [d];
    g.loot.items = [];
    const result = g.frontier.update(0, g);
    assert.equal(tree.health, 0);
    assert.equal(g.energy, 96);
    assert.equal(d.cooldown, d.attackInterval / 2);
    assert.equal(result.events.find((e) => e.type === "chop")?.amount, 9);
    assert.equal(g.loot.items.find((i) => i.kind === "experience")?.amount, xp);
  }
});
test("subtraction projectile preserves n at firing time and slows last four seconds", () => {
  const c = new CombatSystem();
  const d = c.digit;
  d.minusSlowEnabled = true;
  d.grid = [10, "−", 4];
  const e = new Enemy("basic", { x: d.x - 100, y: d.y });
  e.health = 10000;
  c.enemies = [e];
  c.update(0);
  const shot = c.projectiles[0];
  assert.equal(shot.slowAmount, 0.04);
  d.grid = [10, "+", 4];
  shot.x = e.x;
  shot.y = e.y;
  c.update(0);
  near(e.minusSlow, 0.04);
  for (let i = 0; i < 10; i++) e.applyMinusSlow(0.04);
  near(e.minusSlow, 0.2);
  c.update(3.99);
  near(e.minusSlow, 0.2);
  c.update(0.01);
  near(e.minusSlow, 0);
});
test("all living allied classes regenerate half HP per second, excluding enemies and kingdom", () => {
  const c = new CombatSystem(),
    support = new SupportSystem();
  c.digits = Object.keys(CLASSES).map(
    (k) => new Digit(k as keyof typeof CLASSES),
  );
  c.digits.forEach((d) => (d.health = d.maxHealth - 10));
  c.baseHealth = 50;
  const enemy = new Enemy();
  enemy.health -= 10;
  c.enemies = [enemy];
  const hp = enemy.health;
  support.update(1, c);
  c.digits.forEach((d) => near(d.health, d.maxHealth - 9.5));
  assert.equal(c.baseHealth, 50);
  assert.equal(enemy.health, hp);
  c.digit.health = 0;
  support.update(1, c);
  assert.equal(c.digit.health, 0);
  const g = new GameSession();
  g.digit!.health -= 10;
  const before = g.digit!.health;
  g.paused = true;
  g.update(10);
  assert.equal(g.digit!.health, before);
});
test("supply pointers remain inset on all map edges at every zoom", () => {
  for (const zoom of [0.5, 1, 2])
    for (const point of [
      { x: -5000, y: 200 },
      { x: 5000, y: 200 },
      { x: 200, y: -5000 },
      { x: 200, y: 5000 },
    ]) {
      const view = { x: 0, y: 0, width: 1000 / zoom, height: 600 / zoom };
      const p = supplyPointer(point, view, zoom);
      assert.ok(
        p.x >= 24 / zoom - 1e-8 && p.x <= view.width - 24 / zoom + 1e-8,
      );
      assert.ok(
        p.y >= 24 / zoom - 1e-8 && p.y <= view.height - 24 / zoom + 1e-8,
      );
    }
});

test("milestone RP survives retry but the same fifth wave cannot award it again", () => {
  const g = new GameSession(() => 0.99);
  g.combat.enemies = [];
  g.waves.index = 3;
  g.startWave();
  const finish = () => {
    g.combat.enemies = [];
    g.waves.spawned = g.waves.current.enemies.length;
    g.update(0);
  };
  finish();
  assert.equal(g.research.points, 1);
  g.resurrect();
  assert.equal(g.research.points, 1);
  g.paused = false;
  finish();
  assert.equal(g.research.points, 1);
  g.discover("healingParadise");
  assert.equal(g.research.points, 0);
  g.resurrect();
  assert.equal(g.research.points, 0);
  assert.ok(g.research.unlocked.has("healingParadise"));
  g.paused = false;
  finish();
  assert.equal(g.research.points, 0);
});
