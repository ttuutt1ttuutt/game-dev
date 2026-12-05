import { test } from "node:test";
import assert from "node:assert/strict";
import { CombatSystem } from "../src/systems/CombatSystem";
import { Enemy } from "../src/entities/Enemy";
import { Digit } from "../src/entities/Digit";
import { WORLD } from "../src/data/balance";
test("base damage is 3/5/8, collector is noncombat, movement is class-specific", () => {
  assert.equal(new Digit("rapid").damage, 3);
  assert.equal(new Digit().damage, 5);
  assert.equal(new Digit("heavy").damage, 8);
  assert.equal(new Digit("collector").damage, 0);
  assert.ok(new Digit("collector").speed > new Digit("rapid").speed);
  assert.ok(new Digit("rapid").speed > new Digit().speed);
  assert.ok(new Digit().speed > new Digit("heavy").speed);
});
test("melee enemies ignore unprovoking towers beyond contact distance and walk toward kingdom", () => {
  const c = new CombatSystem();
  c.digit.cooldown = 100;
  const e = new Enemy("basic", { x: c.digit.x - 80, y: c.digit.y });
  c.enemies = [e];
  c.update(0.1);
  assert.equal(c.digit.health, c.digit.maxHealth);
  assert.ok(e.x > c.digit.x - 80);
});
test("a real hit provokes retaliation only while the attacker is closer than kingdom", () => {
  const c = new CombatSystem(),
    d = c.digit,
    e = new Enemy("basic", { x: d.x - 100, y: d.y });
  d.cooldown = 100;
  c.enemies = [e];
  c.projectiles = [{ x: e.x, y: e.y, target: e, damage: 1, source: d }];
  c.update(0);
  assert.ok(e.attackers.has(d));
  e.x = d.x - 20;
  e.y = d.y;
  c.update(0);
  assert.ok(d.health < d.maxHealth);
  e.x = WORLD.center.x - 55;
  e.y = WORLD.center.y;
  const hp = d.health;
  c.update(0);
  assert.equal(d.health, hp);
});
test("enemies remain alive at the kingdom and repeatedly deal smaller damage on cooldown", () => {
  const c = new CombatSystem();
  c.digits = [];
  const e = new Enemy("basic", { x: WORLD.center.x - 45, y: WORLD.center.y });
  c.enemies = [e];
  c.update(0);
  assert.equal(c.enemies.length, 1);
  assert.equal(e.health, e.maxHealth);
  assert.equal(c.baseHealth, 99);
  c.update(0.5);
  assert.equal(c.baseHealth, 99);
  c.update(1);
  assert.equal(c.baseHealth, 98);
  assert.equal(c.enemies.length, 1);
});
test("retaliating enemies destroy towers and clean up attacker references", () => {
  const c = new CombatSystem(),
    d = c.digit,
    e = new Enemy("basic", { x: d.x - 20, y: d.y });
  d.health = 1;
  d.cooldown = 100;
  e.attackers.add(d);
  c.enemies = [e];
  const events = c.update(0);
  assert.equal(c.digits.length, 0);
  assert.equal(events.filter((e) => e.type === "tower-defeat").length, 1);
  c.update(0.1);
  assert.equal(e.attackers.size, 0);
});
test("in-flight shots still resolve after their tower dies", () => {
  const c = new CombatSystem(),
    d = c.digit,
    e = new Enemy("basic", { x: d.x - 100, y: d.y });
  e.health = 1;
  c.enemies = [e];
  c.projectiles = [{ x: e.x, y: e.y, target: e, damage: 10, source: d }];
  d.health = 0;
  c.update(0);
  assert.equal(c.defeated, 1);
  assert.equal(c.digits.length, 0);
});
