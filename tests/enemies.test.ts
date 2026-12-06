import { test } from "node:test";
import assert from "node:assert/strict";
import { CombatSystem } from "../src/systems/CombatSystem";
import { Enemy } from "../src/entities/Enemy";
import { Digit } from "../src/entities/Digit";
import { ENEMIES, createWave } from "../src/data/campaign";
test("buff auras improve nearby enemies without stacking multiplicatively", () => {
  const c = new CombatSystem();
  c.digits = [];
  const a = new Enemy("buffer", { x: 1200, y: 1200 }),
    b = new Enemy("buffer", { x: 1200, y: 1220 }),
    e = new Enemy("basic", { x: 1220, y: 1200 });
  c.enemies = [a, b, e];
  c.update(0);
  assert.equal(e.speedBuff, ENEMIES.buffer.auraSpeed);
  assert.equal(e.damageBuff, ENEMIES.buffer.auraDamage);
});
test("spitters retaliate at range when provoked", () => {
  const c = new CombatSystem(),
    d = c.digit;
  d.cooldown = 100;
  const e = new Enemy("spitter", { x: d.x - 130, y: d.y });
  e.attackers.add(d);
  c.enemies = [e];
  c.update(0);
  assert.equal(d.health, d.maxHealth);
  assert.equal(c.enemyProjectiles.length, 1);
  c.update(0.6);
  assert.equal(d.health, d.maxHealth - ENEMIES.spitter.damage);
});
test("Colossus telegraphs before an empowered splash attack", () => {
  const c = new CombatSystem(),
    a = c.digit,
    b = new Digit("rapid", { x: a.x, y: a.y + 65 }, 2);
  a.cooldown = b.cooldown = 100;
  c.digits.push(b);
  const e = new Enemy("juggernaut", { x: a.x - 55, y: a.y });
  e.attackers.add(a);
  e.age = 5.1;
  c.enemies = [e];
  c.update(0);
  assert.equal(a.health, a.maxHealth);
  c.update(1.5);
  assert.ok(a.health < a.maxHealth);
  assert.ok(b.health < b.maxHealth);
});
test("endless waves keep all three boss types and mixed enemy roles", () => {
  const types = new Set<string>();
  for (const n of [10, 15, 20, 25, 30])
    for (const k of createWave(n).enemies) if (ENEMIES[k].boss) types.add(k);
  assert.equal(types.size, 3);
  assert.ok(createWave(30).enemies.filter((k) => ENEMIES[k].boss).length === 2);
});

test("bosses begin at ten and occur only every five waves", () => {
  for (let n = 1; n <= 100; n++) {
    assert.equal(
      createWave(n).enemies.some((k) => ENEMIES[k].boss),
      n >= 10 && n % 5 === 0,
      `wave ${n}`,
    );
  }
});

test("early boss waves contain one boss, with multiple bosses only from wave thirty", () => {
  for (let wave = 1; wave <= 100; wave++) {
    const bosses = createWave(wave).enemies.filter(k => ENEMIES[k].boss);
    const expected = wave < 10 || wave % 5 !== 0 ? 0 : wave < 30 ? 1 : wave < 45 ? 2 : 3;
    assert.equal(bosses.length, expected, `wave ${wave}`);
  }
});
