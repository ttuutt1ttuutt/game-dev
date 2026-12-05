import { test } from "node:test";
import assert from "node:assert/strict";
import { Enemy } from "../src/entities/Enemy";
import { Digit } from "../src/entities/Digit";
import { CombatSystem } from "../src/systems/CombatSystem";

test("movement follows corners and reaches base across timestep sizes", () => {
  const a = new Enemy(),
    b = new Enemy();
  a.update(12);
  for (let i = 0; i < 720; i++) b.update(1 / 60);
  assert.ok(Math.hypot(a.x - b.x, a.y - b.y) < 0.001);
  a.update(100);
  assert.equal(a.escaped, true);
});
test("targets the furthest living enemy in range", () => {
  const c = new CombatSystem(),
    a = new Enemy(),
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
test("real projectiles kill, reward XP once, and remove dead targets", () => {
  const c = new CombatSystem(),
    e = new Enemy();
  e.x = 320;
  e.y = 300;
  c.enemies = [e];
  let kills = 0;
  for (let i = 0; i < 400; i++)
    kills += c.update(1 / 60).filter((e) => e.type === "defeat").length;
  assert.equal(kills, 1);
  assert.equal(c.defeated, 1);
  assert.equal(c.digit.xp, 1);
  assert.equal(c.enemies.length, 0);
});
test("heavy shots pierce 75 percent of armour", () => {
  for (const kind of ["balanced", "heavy"] as const) {
    const c = new CombatSystem();
    c.digits = [new Digit(kind)];
    const e = new Enemy("armored");
    e.x = 330;
    e.y = 300;
    c.enemies = [e];
    c.update(0);
    assert.equal(
      e.health,
      155 - Math.max(1, c.digit.damage - (kind === "heavy" ? 2 : 8)),
    );
  }
});
test("enemy types have distinct movement, and boss telegraphs before charge", () => {
  const basic = new Enemy(),
    fast = new Enemy("fast"),
    armored = new Enemy("armored"),
    boss = new Enemy("boss");
  for (const e of [basic, fast, armored]) e.update(1);
  assert.ok(
    fast.travelled > basic.travelled && basic.travelled > armored.travelled,
  );
  boss.update(5.1);
  assert.equal(boss.warning, true);
  boss.update(1.5);
  assert.equal(boss.charging, true);
  assert.equal(boss.warning, false);
});
test("base defeat freezes combat and prevents duplicate leaks", () => {
  const c = new CombatSystem();
  c.digits = [];
  c.enemies = [new Enemy("boss")];
  c.update(100);
  assert.equal(c.baseHealth, 0);
  assert.equal(c.outcome, "lost");
  assert.deepEqual(c.update(1), []);
});
