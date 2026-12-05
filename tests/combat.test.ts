import { test } from "node:test";
import assert from "node:assert/strict";
import { Enemy } from "../src/entities/Enemy";
import { Digit } from "../src/entities/Digit";
import { CombatSystem } from "../src/systems/CombatSystem";
import { WORLD } from "../src/data/balance";
test("enemies approach the central kingdom from any direction and never overshoot", () => {
  for (const point of [
    { x: 0, y: 340 },
    { x: 1120, y: 340 },
    { x: 560, y: 0 },
    { x: 560, y: 680 },
  ]) {
    const e = new Enemy("basic", point);
    const distance = e.distanceToHome;
    e.update(1);
    assert.ok(e.distanceToHome < distance);
    e.update(1000);
    assert.equal(e.escaped, true);
    assert.ok(Math.abs(e.distanceToHome - WORLD.homeRadius) < 0.001);
  }
});
test("radial movement is independent of timestep", () => {
  const a = new Enemy("basic", { x: 12, y: 24 }),
    b = new Enemy("basic", { x: 12, y: 24 });
  a.update(4);
  for (let i = 0; i < 240; i++) b.update(1 / 60);
  assert.ok(Math.hypot(a.x - b.x, a.y - b.y) < 0.001);
});
test("targets the enemy closest to the kingdom, not oldest travelled", () => {
  const c = new CombatSystem();
  c.digit.x = 460;
  c.digit.y = 340;
  const a = new Enemy("basic", { x: 360, y: 340 }),
    b = new Enemy("basic", { x: 480, y: 340 });
  a.travelled = 1000;
  c.enemies = [a, b];
  c.update(0);
  assert.equal(c.projectiles[0].target, b);
});
test("damage, kills and experience resolve once", () => {
  const c = new CombatSystem(),
    e = new Enemy("basic", { x: 450, y: 340 });
  c.enemies = [e];
  let kills = 0;
  for (let i = 0; i < 400; i++)
    kills += c.update(1 / 60).filter((event) => event.type === "defeat").length;
  assert.equal(kills, 1);
  assert.equal(c.digit.xp, 1);
  assert.equal(c.enemies.length, 0);
});
test("heavy shots pierce armour", () => {
  for (const kind of ["balanced", "heavy"] as const) {
    const c = new CombatSystem();
    c.digits = [new Digit(kind)];
    const e = new Enemy("armored", { x: c.digit.x, y: c.digit.y });
    c.enemies = [e];
    c.update(0);
    assert.equal(
      e.health,
      e.maxHealth - Math.max(1, c.digit.damage - (kind === "heavy" ? 2 : 8)),
    );
  }
});
test("tower glides at a constant speed and lands exactly, independent of frames", () => {
  const a = new Digit(),
    b = new Digit();
  a.destination = { x: 800, y: 340 };
  b.destination = { x: 800, y: 340 };
  a.move(2);
  for (let i = 0; i < 120; i++) b.move(1 / 60);
  assert.ok(Math.abs(a.x - 570) < 0.001);
  assert.ok(Math.abs(a.x - b.x) < 0.001);
  a.move(100);
  assert.deepEqual({ x: a.x, y: a.y }, { x: 800, y: 340 });
  assert.equal(a.destination, null);
});
test("held towers neither drift nor fire; they resume on release", () => {
  const c = new CombatSystem();
  c.digit.held = true;
  c.digit.destination = { x: 600, y: 340 };
  const x = c.digit.x;
  c.enemies = [new Enemy("basic", { x: x - 20, y: 340 })];
  c.update(0.1);
  assert.equal(c.digit.x, x);
  assert.equal(c.projectiles.length, 0);
  c.digit.held = false;
  const events = c.update(0.1);
  assert.ok(c.digit.x > x);
  assert.ok(events.some((e) => e.type === "shot"));
});
test("boss telegraphs before charging", () => {
  const boss = new Enemy("boss");
  boss.update(5.1);
  assert.equal(boss.warning, true);
  boss.update(1.5);
  assert.equal(boss.charging, true);
});
