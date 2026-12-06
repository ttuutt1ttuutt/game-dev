import { test } from "node:test";
import assert from "node:assert/strict";
import { GameSession } from "../src/systems/GameSession";
import { CombatSystem } from "../src/systems/CombatSystem";
import { Digit } from "../src/entities/Digit";
import { Enemy } from "../src/entities/Enemy";
import { Wall } from "../src/entities/Wall";
import { CLASSES } from "../src/data/campaign";
import { WATER_SHAPES } from "../src/data/balance";

test("ranged damage arrives with the projectile and in-flight arrows survive the shooter", () => {
  const c = new CombatSystem(),
    d = c.digit,
    e = new Enemy("archer", { x: d.x - 160, y: d.y });
  d.cooldown = 100;
  e.attackers.add(d);
  c.enemies = [e];
  c.update(0);
  assert.equal(d.health, d.maxHealth);
  assert.equal(c.enemyProjectiles.length, 1);
  assert.equal(c.enemyProjectiles[0].kind, "arrow");
  e.health = 0;
  c.update(0.2);
  assert.equal(d.health, d.maxHealth);
  c.update(0.6);
  assert.equal(d.health, d.maxHealth - 10);
  assert.equal(c.enemyProjectiles.length, 0);
});
test("mage orbs splash nearby towers at impact without instant damage", () => {
  const c = new CombatSystem(),
    a = c.digit,
    b = new Digit("rapid", { x: a.x, y: a.y + 25 }, 2),
    e = new Enemy("mage", { x: a.x - 150, y: a.y });
  a.cooldown = b.cooldown = 100;
  c.digits = [a, b];
  c.enemies = [e];
  e.attackers.add(a);
  c.update(0);
  assert.equal(a.health, a.maxHealth);
  assert.equal(c.enemyProjectiles[0].kind, "magic");
  c.update(1);
  assert.equal(a.health, a.maxHealth - 12);
  assert.equal(b.health, b.maxHealth - 12);
});
test("ranged wall attacks respect their cooldown and apply on impact", () => {
  const c = new CombatSystem(),
    e = new Enemy("archer", { x: 1320, y: 1200 }),
    w = new Wall(1400, 1200, Math.PI / 2);
  c.digits = [];
  c.enemies = [e];
  c.walls = [w];
  c.update(0);
  assert.equal(w.health, 200);
  assert.equal(c.enemyProjectiles.length, 1);
  for (let i = 0; i < 6; i++) c.update(0.05);
  assert.equal(c.enemyProjectiles.length, 0);
  assert.equal(w.health, 190);
  assert.ok(e.attackClock > 0);
});
test("defender groups contain only three mixed units and react to attacks on their kingdom", () => {
  const g = new GameSession(() => 0.9),
    o = g.frontier.outposts[0],
    d = g.digit!;
  assert.deepEqual(
    o.guards.map((e) => e.kind),
    ["sentinel", "archer", "mage"],
  );
  d.x = o.x + 225;
  d.y = o.y;
  d.cooldown = 100;
  const guard = o.guards[0],
    start = guard.x;
  g.update(0);
  assert.equal(guard.x, start);
  o.castle.attackers.add(d);
  g.update(0.1);
  assert.ok(guard.x > start);
  assert.ok(guard.attackers.has(d));
  d.x = o.x + 500;
  for (let i = 0; i < 100; i++) g.update(0.05);
  for (const e of o.guards) {
    assert.ok(Math.hypot(e.x - o.x, e.y - o.y) <= 240);
    assert.ok(Math.hypot(e.x - e.guardPost!.x, e.y - e.guardPost!.y) < 5);
  }
});
test("barrel aim eases along the shortest arc, and the axe sweeps left to right then returns", () => {
  const d = new Digit();
  d.aim = Math.PI;
  d.animate(0.05);
  assert.ok(d.renderAim > 0 && d.renderAim < Math.PI);
  for (let i = 0; i < 30; i++) d.animate(0.05);
  assert.ok(Math.abs(d.renderAim - Math.PI) < 0.001);
  d.swing();
  const left = d.weaponAngle;
  d.animate(0.2);
  const right = d.weaponAngle;
  assert.ok(right > left);
  d.animate(0.2);
  assert.equal(d.swingClock, 0);
  assert.equal(d.weaponAngle, d.renderAim);
});
test("tower and enemy wobble affect rendering positions without changing logical movement", () => {
  const d = new Digit();
  d.destination = { x: d.x + 100, y: d.y };
  const y = d.y,
    first = d.hoverY;
  d.animate(0.2);
  assert.notEqual(d.hoverY, first);
  assert.equal(d.y, y);
  const e = new Enemy("basic", { x: 1400, y: 1200 });
  e.update(0.1);
  assert.ok(e.moving);
  assert.ok(Math.abs(e.renderY - e.y) <= 2);
  assert.notEqual(e.renderY, e.y);
});
test("resurrection has no battle-resource carryover while deposited tiles remain safe", () => {
  const g = new GameSession();
  g.energy = 9999;
  g.experience = 8888;
  g.research.points = 99;
  g.tiles.bag = { "n:7": 3 };
  g.depositTile(7);
  const r = g.resurrect();
  assert.deepEqual(r, {
    tiles: {},
    energy: 0,
    experience: 0,
    researchPoints: 0,
  });
  const next = new GameSession(() => 0.5, undefined, g.bank);
  assert.equal(next.energy, 240);
  assert.equal(next.experience, 0);
  assert.equal(next.research.points, 0);
  assert.equal(next.bank.pendingTiles?.["n:7"], 1);
});
test("damage cap starts at 20 and advances by ten for all towers through 50", () => {
  const g = new GameSession();
  g.energy = 1000;
  assert.equal(g.damageInputCap, 20);
  for (const cap of [30, 40, 50]) {
    g.upgradeDamageInput();
    assert.equal(g.damageInputCap, cap);
    assert.ok(g.combat.digits.every((d) => d.inputCap === cap));
  }
});
test("Lumberjack combat cone is shorter and excludes enemies at the former outer range", () => {
  assert.equal(CLASSES.lumberjack.range, 46);
  const c = new CombatSystem(),
    d = new Digit("lumberjack", { x: 1400, y: 1200 }),
    near = new Enemy("basic", { x: 1450, y: 1200 }),
    far = new Enemy("basic", { x: 1470, y: 1200 });
  c.digits = [d];
  c.enemies = [near, far];
  c.update(0);
  assert.equal(near.health, 28);
  assert.equal(far.health, 32);
});
test("river banks form a continuous irregular polygon", () => {
  const river = WATER_SHAPES[2];
  assert.ok(river.length > 80);
  assert.ok(river.every((p) => Number.isFinite(p.x) && Number.isFinite(p.y)));
  assert.ok(new Set(river.map((p) => Math.round(p.x))).size > 20);
  assert.ok(
    Math.max(...river.map((p) => p.y)) - Math.min(...river.map((p) => p.y)) >
      150,
  );
});
