import { test } from "node:test";
import assert from "node:assert/strict";
import { GameSession } from "../src/systems/GameSession";
import { Enemy } from "../src/entities/Enemy";
import { Digit } from "../src/entities/Digit";
import { Wall } from "../src/entities/Wall";
import { LootSystem } from "../src/systems/LootSystem";
import { ResearchSystem, researchNode } from "../src/systems/ResearchSystem";
import { CombatSystem } from "../src/systems/CombatSystem";
import { WORLD } from "../src/data/balance";
import {
  CLASSES,
  DAMAGE_CAPS,
  ENEMIES,
  NUMBER_BOXES,
  SYMBOL_PACKS,
  ENERGY_BOTTLE,
  LOOT,
  RICOCHET,
  tierScale,
  attackSpeedLabel,
} from "../src/data/campaign";

test("XP sources use the doubled whole-number scale, including boxes and conquest", () => {
  const l = new LootSystem(() => 0);
  l.items = [];
  l.experience({ x: 0, y: 0 }, 1);
  assert.equal((l.items[0] as { amount: number }).amount, 1);
  assert.equal(l.starter().experience, 40);
  l.waveBox(1, ["+"], () => true);
  assert.equal(
    l.items.find((i) => i.kind === "lootbox")?.contents.experience,
    13,
  );
  const g = new GameSession(() => 0.9);
  g.loot.items = [];
  g.loot.experience(g.digit!, 5);
  g.update(0);
  assert.equal(g.experience, 5);
  g.update(0);
  assert.equal(g.experience, 5);
  g.frontier.conquer(g.frontier.outposts[0].castle, g);
  assert.equal(g.experience, 155);
});
test("Energy awards receive a ten percent increase; bottle increases every new award by ten percent without changing costs", () => {
  const g = new GameSession(() => 0.9);
  g.energy = 0;
  g.gainEnergy(100);
  assert.equal(g.energy, 100 * 0.55);
  g.experience = 500;
  g.buyEnergyBottle();
  assert.equal(g.experience, 0);
  assert.equal(g.energyBottleRemaining, 300);
  g.gainEnergy(100);
  assert.equal(g.energy, 100 * 0.55 + 100 * 0.55 * 1.1);
  assert.throws(() => g.buyEnergyBottle());
  g.paused = true;
  g.update(60);
  assert.equal(g.energyBottleRemaining, 300);
  g.paused = false;
  g.update(1);
  assert.equal(g.energyBottleRemaining, 299);
  g.energyBottleRemaining = 0.01;
  g.update(0.02);
  assert.equal(g.energyBottleRemaining, 0);
  g.energy = 0;
  g.gainEnergy(100);
  assert.equal(g.energy, 100 * 0.55);
});
test("kill and wave Energy both use the shared boosted-award rule", () => {
  const g = new GameSession(() => 0.9),
    d = g.digit!,
    enemy = new Enemy("basic", { x: d.x - 100, y: d.y });
  g.energy = 0;
  enemy.health = 1;
  g.combat.enemies = [enemy];
  g.combat.projectiles = [
    { x: enemy.x, y: enemy.y, target: enemy, source: d, damage: 10 },
  ];
  g.update(0);
  assert.equal(g.energy, ENEMIES.basic.reward * 0.55);
  g.waves.start();
  g.waves.spawned = g.waves.current.enemies.length;
  g.combat.enemies = [];
  const before = g.energy;
  g.update(0);
  assert.equal(g.energy, before + g.waves.current.energy * 0.55);
  assert.equal(g.research.points, 0);
});
test("Energy Bottle purchases stay paid and their timer does not rewind on retry", () => {
  const g = new GameSession(() => 0.9);
  g.experience = 1000;
  g.startWave();
  g.buyEnergyBottle();
  g.update(10);
  const timer = g.energyBottleRemaining;
  g.resurrect();
  assert.equal(g.experience, 500);
  assert.equal(g.energyBottleRemaining, timer);
  assert.equal(g.energyBottleRemaining, 290);
});
test("research can be bought for 4000 XP and purchased RP survives retry without free refunds", () => {
  const g = new GameSession(() => 0.9);
  assert.throws(() => g.buyResearchPoint());
  g.experience = 10000;
  g.startWave();
  g.buyResearchPoint();
  g.buyResearchPoint();
  g.discover("multiplication");
  g.resurrect();
  assert.equal(g.experience, 2000);
  assert.equal(g.research.points, 0);
  assert.ok(g.research.unlocked.has("multiplication"));
  g.resurrect();
  assert.equal(g.experience, 2000);
});
test("research gems are physical, low tiers award one on a hit, high tiers at most two, bosses always one or two", () => {
  const low = new LootSystem(() => 0);
  low.items = [];
  low.drops({ x: 100, y: 100 }, 1);
  assert.equal(low.items.filter((i) => i.kind === "research").length, 1);
  assert.equal(
    (low.items.find((i) => i.kind === "research") as { amount: number }).amount,
    1,
  );
  const high = new LootSystem(() => 0.99999);
  high.items = [];
  high.bossDrops({ x: 100, y: 100 }, 100);
  assert.equal(
    (high.items.find((i) => i.kind === "research") as { amount: number })
      .amount,
    2,
  );
  const g = new GameSession();
  g.loot.items = [];
  g.loot.researchGem({ x: g.digit!.x - 200, y: g.digit!.y }, 2);
  g.update(0);
  assert.equal(g.research.points, 0);
  g.loot.items[0].x = g.digit!.x;
  g.update(0);
  assert.equal(g.research.points, 2);
  g.update(0);
  assert.equal(g.research.points, 2);
});
test("tile-drop rates ease progression and number prices are exact", () => {
  assert.equal(LOOT.numberChance, 0.004);
  assert.equal(LOOT.symbolChance, 0.0005);
  assert.equal(LOOT.advancedSymbolChance, 0.00001);
  assert.deepEqual(
    NUMBER_BOXES.map((b) => b.cost),
    [70, 200, 560, 1240],
  );
});
test("five calculator slots respect precedence and consume three numbers while retaining both operators", () => {
  const g = new GameSession();
  g.research.points = 10;
  g.discover("multiplication");
  g.energy = 1000;
  g.experience = 1000;
  g.tiles.bag = { "n:2": 1, "n:3": 1, "n:4": 1, "s:+": 1, "s:×": 1 };
  const recipe = [2, "+", 3, "×", 4] as const;
  recipe.forEach((t, i) => g.calculator.set(i as 0, t));
  assert.deepEqual(g.calculator.preview("merge").outputs, [14]);
  g.calculator.execute("merge");
  assert.deepEqual(g.calculator.grid, [null, "+", null, "×", null]);
  assert.equal(g.tiles.bag["n:14"], 1);
  g.calculator.remove(1);
  g.calculator.remove(3);
  assert.equal(g.tiles.bag["s:+"], 1);
  assert.equal(g.tiles.bag["s:×"], 1);
});
test("calculator rejects partial suffixes and mismatched moves without consuming any resources", () => {
  const g = new GameSession();
  g.calculator.grid = [2, "+", 3, "+", null];
  const before = g.energy;
  assert.throws(() => g.calculator.execute("merge"));
  assert.equal(g.energy, before);
  assert.throws(() => g.calculator.move(0, 3));
  assert.throws(() => g.calculator.set(4, "+"));
});
test("salvage yields 2.2 Energy and four XP per value and is amplified by an active Energy Bottle", () => {
  const g = new GameSession();
  g.energy = 0;
  g.experience = 0;
  g.tiles.bag = { "n:7": 1 };
  g.calculator.set(0, 7);
  g.calculator.execute("salvage");
  assert.equal(g.energy, 28 * 0.55);
  assert.equal(g.experience, 28);
  assert.throws(() => g.calculator.execute("salvage"));
  g.tiles.bag = { "n:2": 1 };
  g.calculator.set(0, 2);
  g.energyBottleRemaining = 30;
  g.calculator.execute("salvage");
  assert.equal(g.energy, 28 * 0.55 + 8 * 0.55 * 1.1);
  assert.equal(g.experience, 36);
});
test("symbol pack prices, counts, group boundaries and exponent odds follow the new packs", () => {
  assert.deepEqual(
    SYMBOL_PACKS.map((p) => p.cost),
    [200, 800, 2000],
  );
  for (const [tier, roll, symbol] of [
    [1, 0.99799, "+"],
    [1, 0.998, "×"],
    [2, 0.75, "×"],
    [2, 0.9993, "^"],
    [3, 0.24, "+"],
    [3, 0.25, "×"],
    [3, 0.75, "^"],
  ] as const) {
    let i = 0;
    const g = new GameSession(() => (i++ % 2 === 0 ? roll : 0));
    g.experience = 10000;
    const result = g.buySymbolPack(tier);
    assert.equal(result.length, tier === 1 ? 1 : 3);
    assert.ok(result.every((t) => t === symbol));
  }
});
test("capped research has finite visible nodes, linear perks and expensive final ranks", () => {
  const r = new ResearchSystem();
  for (const [key, limit] of Object.entries({
    discount: 5,
    collectorLuck: 3,
    formation: 3,
    math: 5,
    splitEfficiency: 5,
  })) {
    assert.equal(researchNode(`${key}-${limit + 1}`), undefined);
    assert.ok((researchNode(`${key}-${limit}`)?.cost ?? 0) >= 8);
  }
  r.unlocked.add("collectorLuck-3");
  r.unlocked.add("splitEfficiency-5");
  assert.equal(r.collectorChance, 0.06);
  assert.equal(r.calculatorFactor, 0.9);
  assert.ok(r.visibleNodes().every(Boolean));
  const g = new GameSession();
  g.research.unlocked.add("discount-5");
  assert.equal(g.numberBoxCost(1), 50);
});
test("wall research raises current and maximum HP equally, preserves damage and persists through retry", () => {
  const g = new GameSession(() => 0.9);
  g.research.points = 100;
  g.combat.walls = [new Wall(1400, 1300)];
  const w = g.combat.walls[0];
  w.health = 60;
  g.startWave();
  g.discover("healingParadise");
  g.discover("walls-1");
  assert.equal(w.maxHealth, 400);
  assert.equal(w.health, 260);
  g.resurrect();
  assert.equal(g.combat.walls[0].maxHealth, 400);
  assert.equal(g.combat.walls[0].health, 260);
});
test("Kingdom healing is absent initially, has five paid ranks and reaches 30 percent with 75-percent outer strength", () => {
  const g = new GameSession();
  g.energy = 100000;
  const inner = g.digit!;
  inner.health = 10;
  g.support.endWave(g.combat);
  assert.equal(inner.health, 10);
  for (let i = 0; i < 5; i++) g.upgradeKingdomHealing();
  assert.equal(g.kingdomHealingRank, 5);
  assert.equal(g.support.kingdomHeal, 0.3);
  assert.equal(g.kingdomHealingCost, null);
  assert.throws(() => g.upgradeKingdomHealing());
  const outer = new Digit(
    "balanced",
    { x: WORLD.center.x + 300, y: WORLD.center.y },
    2,
  );
  outer.health = 10;
  g.combat.digits.push(outer);
  g.support.endWave(g.combat);
  assert.equal(inner.health, 67);
  assert.ok(Math.abs(outer.health - 52.75) < 1e-8);
});
test("individual class damage caps clamp large operations, division volleys and powers", () => {
  for (const kind of ["rapid", "balanced", "heavy"] as const) {
    const d = new Digit(kind);
    d.grid = [50, "×", 50];
    assert.equal(d.damage, CLASSES[kind].damage + DAMAGE_CAPS[kind]);
    d.grid = [50, "÷", 2];
    assert.equal(d.volleySize, 2);
    assert.equal(
      d.damage,
      CLASSES[kind].damage + Math.min(50, DAMAGE_CAPS[kind]),
    );
    d.grid = [50, "^", 50];
    assert.equal(d.result, DAMAGE_CAPS[kind]);
  }
});
test("Applied mathematics adds two per rank to each different class cap", () => {
  const g = new GameSession();
  g.energy = 1000;
  const r = g.deploy("rapid", { x: 1700, y: 1200 }),
    h = g.deploy("heavy", { x: 1800, y: 1200 });
  g.research.unlocked.add("math-5");
  g.update(0);
  assert.equal(r.damageCap, 30);
  assert.equal(h.damageCap, 70);
  assert.equal(g.combat.digit.damageCap, 50);
});
test("subtraction slow is one percent per hit up to five percent and expires", () => {
  const e = new Enemy();
  e.applyMinusSlow();
  assert.equal(e.minusSlow, 0.01);
  for (let i = 0; i < 20; i++) e.applyMinusSlow();
  assert.equal(e.minusSlow, 0.05);
  const c = new CombatSystem();
  c.enemies = [e];
  c.update(4);
  assert.equal(e.minusSlow, 0);
});
test("ricochet has three ranks with 5/10/15-percent damage and three additional targets at rank three", () => {
  assert.deepEqual(RICOCHET.fractions, [0, 0.05, 0.1, 0.15]);
  assert.deepEqual(RICOCHET.targets, [0, 1, 2, 3]);
  const g = new GameSession();
  g.energy = 10500;
  g.upgradeRicochet();
  g.upgradeRicochet();
  g.upgradeRicochet();
  assert.equal(g.energy, 0);
  assert.equal(g.combat.ricochetRank, 3);
  assert.throws(() => g.upgradeRicochet());
});
test("enemy tiers scale HP, damage, armour, movement and range by 50 percent per tier, preserving attack speed", () => {
  const a = new Enemy("armored"),
    b = new Enemy("armored", undefined, tierScale(2), 2),
    c = new Enemy("armored", undefined, tierScale(3), 3);
  assert.equal(b.maxHealth, a.maxHealth * 1.5);
  for (const key of ["damage", "armor", "speed", "attackRange"] as const) {
    assert.equal(b.spec[key], a.spec[key] * 1.5);
    assert.equal(c.spec[key], a.spec[key] * 2.25);
  }
  assert.equal(a.spec.attackInterval, b.spec.attackInterval);
  assert.equal(ENEMIES.basic.damage, 10.8);
  assert.equal(ENEMIES.basic.speed, 35.1 * 0.8);
});
test("large XP bobs reach 300 without losing whole XP during merges", () => {
  const l = new LootSystem();
  l.items = [];
  for (let i = 0; i < 1401; i++) l.experience({ x: 1000, y: 1000 }, 1);
  l.update(5);
  const xp = l.items.filter((i) => i.kind === "experience");
  assert.equal(
    xp.reduce((s, i) => s + i.amount, 0),
    1401,
  );
  assert.ok(xp.some((i) => i.amount === 300));
  assert.ok(xp.every((i) => i.amount <= 300));
});
test("unit speeds, Ice Blaster buffs and attack-speed labels are descriptive", () => {
  assert.equal(CLASSES.lumberjack.speed, 115);
  assert.equal(CLASSES.ice.range, 165);
  assert.equal(CLASSES.ice.interval, 2.4);
  assert.deepEqual([3, 1.5, 0.9, 0.5, 0.3].map(attackSpeedLabel), [
    "Very slow",
    "Slow",
    "Moderate",
    "Fast",
    "Very fast",
  ]);
});

test("kingdom healing remains capped at thirty percent even with healing research bonuses", () => {
  const g = new GameSession();
  g.support.kingdomHeal = 0.3;
  g.support.healingMultiplier = 1.08;
  const d = g.digit!;
  d.health = 10;
  g.support.endWave(g.combat);
  assert.equal(d.health, 67);
});
