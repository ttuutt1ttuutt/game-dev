import { test } from "node:test";
import assert from "node:assert/strict";
import { towerFullStats, towerOverviewStats } from "../src/ui/TowerStats";
import { GameSession } from "../src/systems/GameSession";
import { Digit } from "../src/entities/Digit";
import { ENEMIES } from "../src/data/campaign";
import { Enemy } from "../src/entities/Enemy";

test("attacker overviews contain just damage and movement, without hidden attack speed or cap rows", () => {
  const g = new GameSession();
  for (const kind of [
    "rapid",
    "balanced",
    "heavy",
    "lumberjack",
    "ice",
  ] as const) {
    const d = new Digit(kind);
    assert.deepEqual(
      towerOverviewStats(d, g).map((s) => s.label),
      ["Damage", "Move speed"],
    );
  }
});
test("support overviews show their role-specific collection and healing stats", () => {
  const g = new GameSession();
  assert.deepEqual(
    towerOverviewStats(new Digit("collector"), g).map((s) => s.label),
    ["Collect radius", "Move speed"],
  );
  const healer = towerOverviewStats(new Digit("healer"), g);
  assert.deepEqual(
    healer.map((s) => s.label),
    ["Heal radius", "Tower healing", "Kingdom healing", "Move speed"],
  );
  assert.equal(
    healer.find((s) => s.label === "Tower healing")?.value,
    "5% / 3s",
  );
});
test("full support stats always include zero damage but omit inactive firing and damage-cap fields", () => {
  const g = new GameSession();
  for (const kind of ["collector", "healer"] as const) {
    const stats = towerFullStats(new Digit(kind), g);
    assert.equal(stats.find((s) => s.label === "Damage")?.value, "0");
    assert.ok(stats.some((s) => s.label === "Health"));
    assert.ok(stats.some((s) => s.label === "Heal radius"));
    assert.ok(
      stats.every(
        (s) =>
          ![
            "Attack speed",
            "Attack range",
            "Damage cap",
            "Armour piercing",
          ].includes(s.label),
      ),
    );
  }
});
test("full shooter stats include actual cap and descriptive attack speed and omit zero perks", () => {
  const g = new GameSession(),
    rapid = towerFullStats(new Digit("rapid"), g),
    heavy = towerFullStats(new Digit("heavy"), g);
  assert.equal(rapid.find((s) => s.label === "Damage cap")?.value, "20");
  assert.equal(
    rapid.find((s) => s.label === "Attack speed")?.value,
    "Very fast",
  );
  assert.ok(
    rapid.every(
      (s) =>
        ![
          "Armour piercing",
          "Subtraction slow",
          "Formation damage",
          "Projectiles",
          "Windfall chance",
        ].includes(s.label),
    ),
  );
  assert.equal(heavy.find((s) => s.label === "Armour piercing")?.value, "75%");
});
test("special and researched stats appear only while their effects are active", () => {
  const g = new GameSession(),
    d = new Digit("balanced");
  d.minusSlowEnabled = true;
  d.grid = [8, "−", 3];
  d.formationDamage = 2;
  d.formationRate = 0.2;
  let stats = towerFullStats(d, g);
  assert.equal(
    stats.find((s) => s.label === "Subtraction slow")?.value,
    "3% · max 15% · 4s",
  );
  assert.ok(stats.some((s) => s.label === "Formation damage"));
  d.grid = [12, "÷", 3];
  assert.equal(
    towerFullStats(d, g).find((s) => s.label === "Projectiles")?.value,
    "3",
  );
  const collector = new Digit("collector");
  assert.ok(
    !towerFullStats(collector, g).some((s) => s.label === "Windfall chance"),
  );
  g.research.unlocked.add("collectorLuck-3");
  assert.equal(
    towerFullStats(collector, g).find((s) => s.label === "Windfall chance")
      ?.value,
    "6%",
  );
  const ice = towerFullStats(new Digit("ice"), g);
  assert.equal(ice.find((s) => s.label === "Frost slow")?.value, "50%");
  assert.ok(
    towerFullStats(new Digit("lumberjack"), g).some(
      (s) => s.label === "Tree damage",
    ),
  );
});
test("ranged enemy damage and range are thirty percent lower with the global health reduction and movement receives its global reduction", () => {
  const previous = {
    archer: { damage: 15, range: 270, health: 174, speed: 57 },
    mage: { damage: 18, range: 247.5, health: 150, speed: 48 },
    spitter: { damage: 22.5, range: 217.5, health: 65, speed: 34.5 },
  };
  for (const kind of ["archer", "mage", "spitter"] as const) {
    const before = previous[kind],
      spec = ENEMIES[kind];
    assert.equal(spec.damage, before.damage * 0.7);
    assert.equal(spec.attackRange, before.range * 0.7);
    assert.equal(spec.health, Math.round(before.health * 0.95));
    assert.equal(spec.speed, before.speed * 0.8);
  }
  const a = new Enemy("archer"),
    b = new Enemy("archer", undefined, 1.5, 2);
  assert.equal(b.spec.damage, a.spec.damage * 1.5);
  assert.equal(b.spec.attackRange, a.spec.attackRange * 1.5);
});
test("other enemies lose ten percent of combat stats while rewards and collision sizes stay stable", () => {
  const e = ENEMIES.basic;
  assert.equal(e.health, Math.round(Math.round(36 * 0.9) * 0.95));
  assert.equal(e.damage, 12 * 0.9);
  assert.equal(e.speed, 39 * 0.9 * 0.8);
  assert.equal(e.attackRange, 51 * 0.9);
  assert.equal(e.attackInterval, 1.35 / 0.9);
  assert.equal(e.reward, 11);
  assert.equal(e.radius, 10.8);
  assert.equal(ENEMIES.buffer.auraSpeed, 1 + 0.25 * 0.9);
});
