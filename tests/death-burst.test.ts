import { test } from "node:test";
import assert from "node:assert/strict";
import { CombatSystem } from "../src/systems/CombatSystem";
import { GameSession } from "../src/systems/GameSession";
import { Digit } from "../src/entities/Digit";
import { Enemy } from "../src/entities/Enemy";
import {
  ENEMIES,
  CLASSES,
  DEATH_BURST,
  towerDeathDamage,
  type DigitClass,
} from "../src/data/campaign";
test("burst damage increases with purchase cost and stays capped for future expensive towers", () => {
  const sorted = Object.values(CLASSES).sort((a, b) => a.cost - b.cost);
  for (let i = 1; i < sorted.length; i++)
    assert.ok(
      towerDeathDamage(sorted[i].cost) >= towerDeathDamage(sorted[i - 1].cost),
    );
  assert.equal(towerDeathDamage(100000), DEATH_BURST.maxDamage);
  assert.ok(DEATH_BURST.maxDamage <= 18);
});
test("every tower class bursts once on death, affects nearby enemies and spares distant targets/allies", () => {
  for (const kind of Object.keys(CLASSES) as DigitClass[]) {
    const c = new CombatSystem(),
      d = new Digit(kind),
      ally = new Digit("balanced", { x: d.x + 65, y: d.y }, 2);
    d.health = 0;
    ally.cooldown = 100;
    c.digits = [d, ally];
    const near = new Enemy("armored", { x: d.x - 40, y: d.y }),
      far = new Enemy("basic", { x: d.x - DEATH_BURST.radius - 1, y: d.y });
    c.enemies = [near, far];
    const hp = near.health,
      events = c.update(0);
    assert.equal(near.health, hp - towerDeathDamage(CLASSES[kind].cost));
    assert.equal(far.health, far.maxHealth);
    assert.equal(ally.health, ally.maxHealth);
    assert.equal(c.baseHealth, 100);
    assert.equal(events.filter((e) => e.type === "tower-explosion").length, 1);
    assert.equal(
      events.find((e) => e.type === "tower-explosion")!.radius,
      DEATH_BURST.radius,
    );
    c.digits.push(d);
    assert.equal(
      c.update(0).filter((e) => e.type === "tower-explosion").length,
      0,
    );
  }
});
test("fatal enemy attacks trigger the burst immediately and prevent slain enemies attacking again", () => {
  const c = new CombatSystem(),
    d = c.digit,
    e = new Enemy("basic", { x: d.x - 20, y: d.y });
  d.health = 1;
  d.cooldown = 100;
  e.health = 2;
  e.attackers.add(d);
  c.enemies = [e];
  const events = c.update(0);
  assert.equal(c.digits.length, 0);
  assert.equal(c.enemies.length, 0);
  assert.equal(c.defeated, 1);
  assert.equal(events.filter((e) => e.type === "tower-defeat").length, 1);
  assert.equal(events.filter((e) => e.type === "defeat").length, 1);
  assert.equal(c.update(1).filter((e) => e.type === "defeat").length, 0);
});
test("burst kills follow the normal reward path once, with no duplicate projectile kill", () => {
  const g = new GameSession(() => 0.99),
    d = g.digit!,
    e = new Enemy("basic", { x: d.x - 20, y: d.y });
  g.loot.items = [];
  d.health = 1;
  d.cooldown = 100;
  e.health = 2;
  e.attackers.add(d);
  g.combat.enemies = [e];
  g.combat.projectiles = [
    { x: e.x, y: e.y, target: e, damage: 100, source: d },
  ];
  const energy = g.energy;
  g.update(0);
  assert.equal(g.energy, energy + ENEMIES.basic.reward * 0.55);
  assert.equal(g.combat.defeated, 1);
  assert.equal(g.combat.projectiles.length, 0);
  g.update(0);
  assert.equal(g.energy, energy + ENEMIES.basic.reward * 0.55);
});
