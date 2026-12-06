import { test } from "node:test";
import assert from "node:assert/strict";
import { GameSession } from "../src/systems/GameSession";
import { Enemy } from "../src/entities/Enemy";
import { Digit } from "../src/entities/Digit";
import {
  createWave,
  ENEMIES,
  enemyTier,
  tierScale,
} from "../src/data/campaign";
import { tileCount } from "../src/systems/TileSystem";

test("wave populations are 25 percent lower, with rounding, and early waves are melee-only", () => {
  for (let level = 1; level <= 150; level++) {
    const wave = createWave(level);
    assert.equal(
      wave.enemies.length,
      Math.round(Math.min(7 + level * 3, 160) * 0.75),
    );
    if (level <= 4)
      assert.ok(wave.enemies.every((k) => k === "basic" || k === "fast"));
  }
  assert.ok(createWave(5).enemies.includes("spitter"));
});
test("all enemy health values are reduced and boss movement stays slow", () => {
  assert.equal(ENEMIES.basic.health, 32);
  assert.equal(ENEMIES.fast.health, 26);
  assert.equal(ENEMIES.fortress.health, 885);
  for (const kind of ["boss", "juggernaut", "wraith"] as const)
    assert.ok(ENEMIES[kind].speed <= 19.5);
});
test("T1 covers waves 1–10, tiers cap at ten, and scaled stats agree with the codex model", () => {
  assert.equal(enemyTier(1), 1);
  assert.equal(enemyTier(10), 1);
  assert.equal(enemyTier(11), 2);
  assert.equal(enemyTier(90), 9);
  assert.equal(enemyTier(91), 10);
  assert.equal(enemyTier(999), 10);
  const a = new Enemy("spitter"),
    b = new Enemy("spitter", undefined, tierScale(2), 2),
    z = new Enemy("spitter", undefined, tierScale(10), 10);
  assert.equal(b.maxHealth, a.maxHealth * 1.5);
  assert.equal(b.spec.damage, a.spec.damage * 1.5);
  assert.ok(b.spec.speed > a.spec.speed);
  assert.ok(b.spec.attackRange > a.spec.attackRange);
  assert.ok(b.spec.attackInterval === a.spec.attackInterval);
  assert.equal(z.maxHealth, a.maxHealth * tierScale(10));
  assert.equal(createWave(10).healthScale, 1);
});
test("wave spawns receive their tier and health/damage scaling", () => {
  const g = new GameSession(() => 0.5);
  g.waves.index = 9;
  g.startWave();
  g.update(0.5);
  const enemy = g.combat.enemies.find((e) => e.outpostId === null)!;
  assert.equal(enemy.tier, 2);
  assert.equal(enemy.maxHealth, ENEMIES[enemy.kind].health * 1.5);
  assert.equal(enemy.spec.damage, ENEMIES[enemy.kind].damage * 1.5);
});
test("retry restores five modified towers, exact positions/HP, currencies and global upgrades", () => {
  const g = new GameSession(() => 0.5);
  g.energy = 5000;
  g.experience = 777;
  g.research.points = 15;
  for (const [i, kind] of (
    ["rapid", "heavy", "collector", "healer"] as const
  ).entries())
    g.deploy(kind, { x: 1700 + i * 70, y: 1200 });
  for (const d of g.combat.digits) {
    if (d.kind !== "collector" && d.kind !== "healer") d.grid = [2, "+", 3];
    d.health -= 10;
  }
  g.upgradeDamageInput();
  g.upgradeTowerLimit();
  g.combat.ricochetRank = 1;
  g.combat.launcherRank = 1;
  g.tiles.bag = { "n:7": 8, "s:+": 3 };
  g.startWave();
  const expected = g.combat.digits.map((d) => ({
      kind: d.kind,
      x: d.x,
      y: d.y,
      hp: d.health,
      grid: [...d.grid],
    })),
    energy = g.energy;
  g.combat.digits[0].grid = [null, null, null];
  g.combat.digits[1].health = 0;
  g.combat.digits[2].x = 1000;
  g.combat.digits = [];
  g.energy = 0;
  g.experience = 0;
  g.research.points = 0;
  g.tiles.bag = {};
  g.combat.baseHealth = 0;
  g.resurrect();
  assert.deepEqual(
    g.combat.digits.map((d) => ({
      kind: d.kind,
      x: d.x,
      y: d.y,
      hp: d.health,
      grid: [...d.grid],
    })),
    expected,
  );
  assert.equal(g.energy, energy);
  assert.equal(g.experience, 777);
  assert.equal(g.research.points, 15);
  assert.equal(g.damageInputCap, 50);
  assert.equal(g.towerLimit, 10);
  assert.deepEqual(g.tiles.bag, { "n:7": 8, "s:+": 3 });
  assert.equal(g.combat.baseHealth, 100);
  assert.equal(g.combat.ricochetRank, 1);
  assert.equal(g.combat.launcherRank, 1);
  assert.equal(g.waves.current.level, 1);
  assert.equal(g.waves.spawned, 0);
  assert.equal(g.waves.active, true);
  assert.equal(g.paused, true);
  assert.ok(g.digit instanceof Digit);
});
test("repeated retries use an immutable checkpoint and do not duplicate deposited or collected loot", () => {
  const g = new GameSession(() => 0.5);
  g.tiles.bag = { "n:7": 3 };
  g.startWave();
  const startingItems = g.loot.items.length;
  for (let attempt = 0; attempt < 3; attempt++) {
    g.depositTile(7);
    g.experience = 0;
    g.loot.items = [];
    g.digit!.health = 1;
    g.resurrect();
    assert.equal(tileCount(g.tiles.bag), 3);
    assert.equal(tileCount(g.bank.pendingTiles ?? {}), 0);
    assert.equal(g.experience, 0);
    assert.equal(g.loot.items.length, startingItems);
    assert.equal(g.digit!.health, g.digit!.maxHealth);
  }
});
test("automatic wave starts capture a checkpoint before combat and replace the previous checkpoint", () => {
  const g = new GameSession(() => 0.5);
  g.waves.countdown = 0.01;
  g.energy = 700;
  g.update(0.02);
  assert.equal(g.waveSerial, 1);
  g.energy = 600;
  g.resurrect();
  assert.equal(g.energy, 700);
  g.paused = false;
  g.waves.complete();
  g.waves.countdown = 0.01;
  g.energy = 900;
  g.digit!.grid = [3, "+", 4];
  g.update(0.02);
  assert.equal(g.waves.current.level, 2);
  g.energy = 0;
  g.digit!.grid = [null, null, null];
  g.resurrect();
  assert.equal(g.retryLevel, 2);
  assert.equal(g.waves.current.level, 2);
  assert.equal(g.energy, 900);
  assert.deepEqual(g.digit!.grid, [3, "+", 4]);
});
test("retry preserves shared outpost/entity references and support healing still works", () => {
  const g = new GameSession(() => 0.5);
  g.energy = 1000;
  g.deploy("healer", { x: 1500, y: 1310 });
  g.combat.digit.health = 100;
  g.startWave();
  g.update(0.25);
  g.resurrect();
  const o = g.frontier.outposts[0];
  assert.equal(
    g.combat.enemies.find((e) => e === o.castle),
    o.castle,
  );
  assert.ok(g.combat.enemies.includes(o.guards[0]));
  const healer = g.combat.digits.find((d) => d.kind === "healer")!;
  g.paused = false;
  g.update(3);
  assert.ok(g.combat.digit.health > 100);
  assert.ok(healer.alive);
});
test("losing all towers ends the attempt and retry restores the wave-start setup", () => {
  const g = new GameSession(() => 0.5);
  g.startWave();
  g.digit!.health = 0;
  g.update(0);
  assert.equal(g.outcome, "lost");
  g.resurrect();
  assert.equal(g.outcome, "active");
  assert.equal(g.combat.digits.length, 1);
  assert.equal(g.waves.spawned, 0);
});
test("a kingdom defeat restores the same wave and removing its collected rewards rolls back", () => {
  const g = new GameSession(() => 0.5);
  g.startWave();
  g.combat.baseHealth = 0;
  g.update(0);
  g.resurrect();
  assert.equal(g.retryLevel, 1);
  assert.equal(g.combat.baseHealth, 100);
  assert.equal(g.combat.enemies.filter((e) => e.outpostId === null).length, 0);
});

test("retry keeps one quarter of net resource gains and can progress across repeated attempts", () => {
  const g = new GameSession(() => 0.5);
  g.energy = 200;
  g.experience = 100;
  g.research.points = 4;
  g.startWave();
  g.energy += 80;
  g.experience += 43;
  g.research.points += 4;
  g.resurrect();
  assert.equal(g.energy, 220);
  assert.equal(g.experience, 111);
  assert.equal(g.research.points, 5);
  g.energy += 80;
  g.experience += 40;
  g.research.points += 4;
  g.resurrect();
  assert.equal(g.energy, 240);
  assert.equal(g.experience, 121);
  assert.equal(g.research.points, 6);
});
test("new research and kingdom upgrades remain purchased without refunding their costs", () => {
  const g = new GameSession(() => 0.5);
  g.energy = 5000;
  g.experience = 1000;
  g.research.points = 10;
  g.startWave();
  g.discover("multiplication");
  g.discover("healingParadise");
  const spentRp = 10 - g.research.points;
  g.upgradeDamageInput();
  g.upgradeTowerLimit();
  g.upgradeLauncher();
  g.upgradeRicochet();
  g.buySurge();
  const paidEnergy = g.energy,
    paidXp = g.experience;
  g.energy += 100;
  g.experience += 40;
  g.research.points += 4;
  g.resurrect();
  assert.equal(g.energy, paidEnergy + 25);
  assert.equal(g.experience, paidXp + 10);
  assert.equal(g.research.points, 10 - spentRp + 1);
  assert.ok(g.research.unlocked.has("multiplication"));
  assert.ok(g.research.unlocked.has("healingParadise"));
  assert.equal(g.digit!.bonusHealth, 10);
  assert.equal(g.damageInputCap, 50);
  assert.equal(g.towerLimit, 10);
  assert.equal(g.combat.launcherRank, 1);
  assert.equal(g.combat.ricochetRank, 1);
  assert.equal(g.surgeUnlocked, true);
  const unchanged = [g.energy, g.experience, g.research.points];
  g.resurrect();
  assert.deepEqual([g.energy, g.experience, g.research.points], unchanged);
});
test("upgrades bought with newly earned RP remain unlocked without producing a negative balance", () => {
  const g = new GameSession(() => 0.5);
  g.startWave();
  g.research.points = 2;
  g.discover("multiplication");
  g.resurrect();
  assert.equal(g.research.points, 0);
  assert.ok(g.research.unlocked.has("division"));
});
test("retry retains ten percent of gained tiles, rounded down and capped at five", () => {
  for (const [gained, expected] of [
    [0, 0],
    [9, 0],
    [10, 1],
    [49, 4],
    [50, 5],
    [100, 5],
  ]) {
    const g = new GameSession(() => 0.5);
    g.tiles.bag = { "n:2": 2 };
    g.startWave();
    g.tiles.bag["n:7"] = gained;
    g.resurrect();
    assert.equal(g.tiles.bag["n:2"], 2);
    assert.equal(g.tiles.bag["n:7"] ?? 0, expected);
    assert.equal(tileCount(g.tiles.bag), 2 + expected);
  }
});
test("moving checkpoint tiles between grids and safe storage does not count as tile gains", () => {
  const g = new GameSession(() => 0.5);
  g.tiles.bag = { "n:7": 20, "s:+": 1 };
  g.startWave();
  g.setGridSlot(0, 7);
  g.setGridSlot(1, "+");
  g.setGridSlot(2, 7);
  for (let i = 0; i < 10; i++) g.depositTile(7);
  g.resurrect();
  assert.equal(tileCount(g.tiles.bag), 21);
  assert.equal(tileCount(g.bank.pendingTiles ?? {}), 0);
  assert.deepEqual(g.digit!.grid, [null, null, null]);
});
