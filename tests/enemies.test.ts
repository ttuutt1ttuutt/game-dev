import { test } from "node:test";
import assert from "node:assert/strict";
import { CombatSystem } from "../src/systems/CombatSystem";
import { Enemy } from "../src/entities/Enemy";
import { Digit } from "../src/entities/Digit";
import { ENEMIES, createWave } from "../src/data/campaign";
test("hunters stop, attack towers, destroy them once, then advance toward kingdom", () => {
  const c = new CombatSystem();
  c.digit.cooldown = 100;
  c.digit.health = 10;
  const d = c.digit;
  const e = new Enemy("basic", { x: d.x - 30, y: d.y });
  c.enemies = [e];
  const events = c.update(0);
  assert.equal(d.health, 0);
  assert.equal(c.digits.length, 0);
  assert.equal(events.filter((e) => e.type === "tower-defeat").length, 1);
  const distance = e.distanceToHome;
  c.update(1);
  assert.ok(e.distanceToHome < distance);
  assert.equal(c.baseHealth, 100);
});
test("hunter attacks respect cooldown instead of dealing per-frame damage", () => {
  const c = new CombatSystem();
  c.digit.cooldown = 100;
  const e = new Enemy("basic", { x: c.digit.x - 30, y: c.digit.y });
  c.enemies = [e];
  c.update(0);
  const hp = c.digit.health;
  for (let i = 0; i < 30; i++) c.update(1 / 60);
  assert.equal(c.digit.health, hp);
  for (let i = 0; i < 60; i++) c.update(1 / 60);
  assert.equal(c.digit.health, hp - ENEMIES.basic.damage);
});
test("base-rushing buffers bypass a nearby tower and buff adjacent hunters", () => {
  const c = new CombatSystem();
  c.digit.cooldown = 100;
  const herald = new Enemy("buffer", { x: 430, y: 340 }),
    hunter = new Enemy("basic", { x: 425, y: 350 });
  c.enemies = [herald, hunter];
  const x = herald.x;
  c.update(0.1);
  assert.ok(herald.x > x);
  assert.equal(herald.attackClock, 0);
  assert.equal(hunter.speedBuff, 1.25);
  assert.equal(hunter.damageBuff, 1.25);
  assert.ok(c.digit.health < c.digit.maxHealth);
});
test("spitters can strike at range while melee hunters must close in", () => {
  const c = new CombatSystem();
  c.digit.cooldown = 100;
  c.enemies = [new Enemy("spitter", { x: c.digit.x - 130, y: c.digit.y })];
  c.update(0);
  assert.equal(c.digit.health, c.digit.maxHealth - ENEMIES.spitter.damage);
});
test("Colossus area attacks damage multiple towers; held towers are still vulnerable", () => {
  const c = new CombatSystem();
  const a = c.digit,
    b = new Digit("rapid", { x: a.x, y: a.y + 70 }, 2);
  a.held = true;
  a.cooldown = b.cooldown = 100;
  c.digits.push(b);
  c.enemies = [new Enemy("juggernaut", { x: a.x - 50, y: a.y })];
  c.update(0);
  assert.equal(a.health, a.maxHealth - 42);
  assert.equal(b.health, b.maxHealth - 42);
});
test("more frequent boss waves contain three distinct giant types and multiple bosses late", () => {
  const seen = new Set<string>();
  for (const level of [3, 5, 6, 9, 10, 12])
    for (const kind of createWave(level).enemies)
      if (ENEMIES[kind].boss) {
        seen.add(kind);
        assert.ok(ENEMIES[kind].radius >= 36);
        assert.ok(ENEMIES[kind].health >= 1000);
      }
  assert.equal(seen.size, 3);
  assert.ok(
    createWave(9).enemies.filter((kind) => ENEMIES[kind].boss).length >= 2,
  );
});
test("destroyed tower projectiles still resolve but cannot award ghost levels", () => {
  const c = new CombatSystem(),
    d = c.digit,
    e = new Enemy("basic", { x: 350, y: 340 });
  e.health = 1;
  c.enemies = [e];
  c.projectiles = [{ x: e.x, y: e.y, target: e, damage: 10, source: d }];
  d.health = 0;
  c.update(0);
  assert.equal(c.digits.length, 0);
  assert.equal(c.defeated, 1);
  assert.equal(d.xp, 0);
});

test("Colossus telegraphs before its empowered area strike", () => {
  const c = new CombatSystem();
  c.digit.cooldown = 100;
  const e = new Enemy("juggernaut", { x: c.digit.x - 50, y: c.digit.y });
  e.age = 5.1;
  c.enemies = [e];
  c.update(0);
  assert.equal(c.digit.health, c.digit.maxHealth);
  c.update(1.5);
  assert.ok(Math.abs(c.digit.health - (c.digit.maxHealth - 42 * 1.4)) < 0.001);
});
