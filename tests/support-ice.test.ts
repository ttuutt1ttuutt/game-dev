import { test } from "node:test";
import assert from "node:assert/strict";
import { CombatSystem } from "../src/systems/CombatSystem";
import { SupportSystem, applyFormations } from "../src/systems/SupportSystem";
import { Digit } from "../src/entities/Digit";
import { Enemy } from "../src/entities/Enemy";
import { WORLD } from "../src/data/balance";
import { CLASSES, ICE } from "../src/data/campaign";
test("collector heals one percent every two seconds, plus passive regeneration, clamped to max without reviving", () => {
  const c = new CombatSystem(),
    support = new SupportSystem(),
    d = c.digit,
    collector = new Digit("collector", { x: d.x - 80, y: d.y }, 2),
    dead = new Digit("rapid", { x: d.x - 60, y: d.y }, 3);
  d.health = 100;
  collector.health = 100;
  dead.health = 0;
  c.digits = [d, collector, dead];
  support.update(1.99, c);
  assert.equal(d.health, 100.995);
  support.update(0.01, c);
  assert.ok(Math.abs(d.health - 102.9) < 1e-9);
  assert.ok(Math.abs(collector.health - 101) < 1e-9);
  assert.equal(dead.health, 0);
  support.update(200, c);
  assert.equal(d.health, d.maxHealth);
});
test("healer restores five percent of ally HP and two percent kingdom HP every three seconds", () => {
  const c = new CombatSystem(),
    support = new SupportSystem(),
    d = c.digit,
    healer = new Digit(
      "healer",
      { x: WORLD.center.x - 100, y: WORLD.center.y },
      2,
    );
  d.health = 100;
  c.baseHealth = 80;
  c.digits = [d, healer];
  support.update(2.99, c);
  assert.equal(c.baseHealth, 80);
  support.update(0.01, c);
  assert.equal(d.health, 111);
  assert.equal(c.baseHealth, 82);
});
test("end-wave healing uses full inner strength, 75 percent outer, and no support beyond 400", () => {
  const c = new CombatSystem(),
    support = new SupportSystem();
  const inner = new Digit(
      "balanced",
      { x: WORLD.center.x - 100, y: WORLD.center.y },
      1,
    ),
    outer = new Digit(
      "balanced",
      { x: WORLD.center.x + 300, y: WORLD.center.y },
      2,
    ),
    far = new Digit(
      "balanced",
      { x: WORLD.center.x + 450, y: WORLD.center.y },
      3,
    );
  for (const d of [inner, outer, far]) d.health = 10;
  c.digits = [inner, outer, far];
  support.kingdomHeal = 0.15;
  support.endWave(c);
  assert.equal(inner.health, 38.5);
  assert.ok(Math.abs(outer.health - 31.375) < 1e-9);
  assert.equal(far.health, 10);
});
test("formations need complete trios and grant exact base-damage and shots-per-second bonuses", () => {
  const a = new Digit("balanced", { x: 1400, y: 1200 }, 1),
    b = new Digit("rapid", { x: 1480, y: 1200 }, 2),
    c = new Digit("heavy", { x: 1440, y: 1270 }, 3);
  applyFormations([a, b], 1);
  assert.equal(a.damage, 5);
  applyFormations([a, b, c], 1);
  assert.equal(a.damage, 6);
  assert.ok(Math.abs(1 / a.attackInterval - (1 / 0.75 + 0.1)) < 1e-9);
  assert.equal(c.damage, 9);
  c.x = 1900;
  applyFormations([a, b, c], 1);
  assert.equal(a.damage, 5);
  assert.equal(a.formationActive, false);
});
test("gun projectiles start at the muzzle, with a future multi-barrel hook", () => {
  const c = new CombatSystem(),
    d = c.digit;
  d.barrelCount = 2;
  const target = new Enemy("armored", { x: d.x - 180, y: d.y });
  c.enemies = [target];
  c.update(0);
  assert.equal(c.projectiles.length, 2);
  const muzzles = d.muzzles();
  for (let i = 0; i < 2; i++) {
    assert.equal(c.projectiles[i].x, muzzles[i].x);
    assert.equal(c.projectiles[i].y, muzzles[i].y);
    assert.ok(Math.hypot(muzzles[i].x - d.x, muzzles[i].y - d.y) > 35);
  }
});
test("ice burst hits a wide area, slows by half, applies small DOT and expires at four seconds", () => {
  const c = new CombatSystem(),
    ice = new Digit("ice", { x: 1400, y: 1200 }, 1),
    a = new Enemy("armored", { x: 1500, y: 1200 }),
    b = new Enemy("armored", { x: 1500, y: 1240 });
  c.digits = [ice];
  c.enemies = [a, b];
  const before = a.health;
  c.update(0);
  assert.equal(c.iceFields.length, 1);
  assert.equal(a.health, before - 2);
  assert.equal(b.health, b.maxHealth - 2);
  ice.cooldown = 100;
  c.update(0.5);
  assert.equal(a.slowMultiplier, 0.5);
  assert.ok(a.health < before - 2);
  for (let i = 0; i < 7; i++) c.update(0.5);
  assert.equal(c.iceFields.length, 0);
  c.update(0);
  assert.equal(a.slowMultiplier, 1);
});
test("new class costs, heavy damage and collector speed match the new balance", () => {
  assert.equal(CLASSES.rapid.cost, 50);
  assert.equal(CLASSES.balanced.cost, 60);
  assert.equal(CLASSES.heavy.cost, 90);
  assert.equal(new Digit("heavy").damage, 8);
  assert.equal(CLASSES.healer.cost, 250);
  assert.equal(CLASSES.ice.cost, 200);
  assert.ok(CLASSES.collector.speed > 155);
});

test("frost slow halves actual walking distance on a clear route", () => {
  const normal = new Enemy("basic", { x: 1400, y: 1200 });
  const slowed = new Enemy("basic", { x: 1400, y: 1200 });
  const goal = { x: 1300, y: 1200 };
  slowed.slowMultiplier = 0.5;
  normal.moveTowards(goal, 0.1, 0);
  slowed.moveTowards(goal, 0.1, 0);
  const distance = (e: Enemy) => Math.hypot(e.x - 1400, e.y - 1200);
  assert.ok(distance(normal) > 0);
  assert.ok(Math.abs(distance(slowed) * 2 - distance(normal)) < 1e-8);
});
