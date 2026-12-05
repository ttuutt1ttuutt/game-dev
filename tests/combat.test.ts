import { test } from "node:test";
import assert from "node:assert/strict";
import { Enemy } from "../src/entities/Enemy";
import { CombatSystem } from "../src/systems/CombatSystem";
import { BALANCE } from "../src/data/balance";
test("movement follows corners and reaches the base with large or small steps", () => {
  const a = new Enemy(),
    b = new Enemy();
  a.update(12);
  for (let i = 0; i < 720; i++) b.update(1 / 60);
  assert.ok(Math.hypot(a.x - b.x, a.y - b.y) < 0.001);
  a.update(100);
  assert.equal(a.escaped, true);
});
test("digit targets the furthest enemy within range", () => {
  const c = new CombatSystem();
  c.spawnClock = 100;
  const a = new Enemy(),
    b = new Enemy();
  a.x = 320;
  a.y = 300;
  a.travelled = 10;
  b.x = 340;
  b.y = 300;
  b.travelled = 30;
  c.enemies = [a, b];
  c.update(0);
  assert.equal(c.projectiles[0].target, b);
});
test("patrol completes through real movement, targeting, projectiles and damage", () => {
  for (const dt of [1 / 30, 1 / 60, 1 / 144]) {
    const c = new CombatSystem();
    let hits = 0;
    for (let i = 0; i < 120 / dt && c.outcome === "active"; i++)
      hits += c.update(dt).filter((e) => e.type === "hit").length;
    assert.equal(c.outcome, "won");
    assert.equal(c.defeated, BALANCE.enemyCount);
    assert.equal(c.baseHealth, 10);
    assert.ok(hits >= 36);
  }
});
test("undefended base loses and terminal states stop simulation", () => {
  const c = new CombatSystem();
  c.digit.range = 0;
  for (let i = 0; i < 120 * 60 && c.outcome === "active"; i++) c.update(1 / 60);
  assert.equal(c.outcome, "lost");
  const health = c.baseHealth;
  assert.deepEqual(c.update(1), []);
  assert.equal(c.baseHealth, health);
});
