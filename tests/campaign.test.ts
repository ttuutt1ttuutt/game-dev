import { test } from "node:test";
import assert from "node:assert/strict";
import { GameSession } from "../src/systems/GameSession";
import { WaveSystem } from "../src/systems/WaveSystem";
import { createWave, ENEMIES } from "../src/data/campaign";
import { WORLD } from "../src/data/balance";
import { AbilitySystem } from "../src/systems/AbilitySystem";
import { evaluateExpression } from "../src/systems/FormulaSystem";

test("deployment and movement validate ground, costs and overlap atomically", () => {
  const g = new GameSession(() => 0.5),
    energy = g.energy;
  assert.throws(() => g.deploy("heavy", WORLD.center));
  assert.equal(g.energy, energy);
  const d = g.deploy("rapid", { x: 660, y: 340 });
  assert.equal(g.energy, energy - 80);
  assert.throws(() => g.deploy("balanced", { x: 660, y: 340 }));
  assert.throws(() => g.moveDigit(d, { x: -1, y: 340 }));
  assert.throws(() => g.moveDigit(d, WORLD.center));
  g.moveDigit(d, { x: 800, y: 500 });
  assert.deepEqual(d.destination, { x: 800, y: 500 });
  assert.equal(g.energy, energy - 80);
});
test("upgrades and permanent specialisations keep previews and resource rules", () => {
  const g = new GameSession(),
    d = g.digit!;
  const p = d.preview(d.formulas, 1);
  g.upgrade();
  assert.equal(g.energy, 195);
  assert.equal(d.damage, p.damage);
  assert.throws(() => g.specialize("reach"));
  d.gainXp(5);
  g.specialize("reach");
  assert.equal(d.specialization, "reach");
  assert.equal(g.energy, 135);
  assert.throws(() => g.specialize("precision"));
});
test("endless wave data keeps scaling beyond the former final level", () => {
  for (const n of [1, 5, 10, 25, 100, 1000]) {
    const w = createWave(n);
    assert.equal(w.level, n);
    assert.ok(w.enemies.length > 0 && w.enemies.length <= 160);
    if (n % 5 === 0) assert.ok(w.enemies.some((kind) => ENEMIES[kind].boss));
  }
  assert.ok(createWave(20).healthScale > createWave(10).healthScale);
  assert.ok(createWave(10).enemies.length > createWave(1).enemies.length);
});
test("30 second intermission automatically starts the next wave", () => {
  const w = new WaveSystem(() => 0.5);
  w.update(29);
  assert.equal(w.active, false);
  w.update(1);
  assert.equal(w.active, true);
  assert.equal(w.index, 0);
  w.update(100);
  w.complete();
  w.update(30);
  assert.equal(w.active, true);
  assert.equal(w.index, 1);
});
test("every fifth level continues automatically unless checkpoint pause is chosen", () => {
  const w = new WaveSystem();
  w.index = 4;
  w.current = createWave(5);
  w.complete();
  assert.equal(w.checkpoint, false);
  w.pauseAtCheckpoint = true;
  w.complete();
  assert.equal(w.checkpoint, true);
  w.update(100);
  assert.equal(w.active, false);
  assert.equal(w.countdown, 30);
  assert.throws(() => w.start());
  w.continue();
  w.update(30);
  assert.equal(w.active, true);
  assert.equal(w.index, 5);
});
test("spawns come from all four edges, walk inward and include bosses", () => {
  const values = [0, 0.4, 0.26, 0.4, 0.51, 0.4, 0.76, 0.4];
  let i = 0;
  const w = new WaveSystem(() => values[i++ % values.length]);
  w.start();
  const enemies = w.update(100);
  assert.equal(enemies.length, createWave(1).enemies.length);
  assert.equal(enemies[0].x, 8);
  assert.equal(enemies[1].x, WORLD.width - 8);
  assert.equal(enemies[2].y, 8);
  assert.equal(enemies[3].y, WORLD.height - 8);
});
test("pause freezes spawns, tower movement and ability clocks", () => {
  const g = new GameSession();
  g.startWave();
  g.surge();
  g.digit!.destination = { x: 300, y: 300 };
  const x = g.digit!.x;
  g.paused = true;
  g.update(50);
  assert.equal(g.waves.spawned, 0);
  assert.equal(g.ability.cooldown, 25);
  assert.equal(g.digit!.x, x);
  g.paused = false;
  g.update(0.5);
  assert.equal(g.waves.spawned, 1);
});
test("Surge expires and recharges", () => {
  const a = new AbilitySystem();
  a.activate();
  assert.equal(a.haste, 1.8);
  assert.throws(() => a.activate());
  a.update(6);
  assert.equal(a.haste, 1);
  a.update(19);
  a.activate();
});
test("research uses ordered discoveries and bounded exponents", () => {
  const g = new GameSession();
  assert.ok(g.research.unlocked.has("addition"));
  assert.throws(() => g.research.unlock("exponents"));
  g.research.points = 6;
  g.research.unlock("multiplication");
  g.research.unlock("exponents");
  assert.equal(g.research.points, 0);
  assert.equal(evaluateExpression("2 ^ 2 ^ 2", true), 16);
  assert.equal(evaluateExpression("-2 ^ 2", true), -4);
  assert.throws(() => evaluateExpression("2 ^ 5", true));
});
function defend(dt: number) {
  let seed = 123;
  const rng = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const g = new GameSession(rng);
  g.deploy("rapid", { x: 660, y: 340 });
  g.deploy("balanced", { x: 560, y: 225 });
  g.deploy("balanced", { x: 560, y: 455 });
  for (let level = 0; level < 7; level++) {
    if (g.outcome === "lost") break;
    for (const d of g.combat.digits) {
      g.selected = d.id;
      if (d.rank < 3 && g.energy >= d.upgradeCost) g.upgrade();
    }
    g.startWave();
    for (
      let i = 0;
      i < 180 / dt && g.waves.active && g.outcome === "active";
      i++
    ) {
      if (g.ability.cooldown === 0) g.surge();
      g.update(dt);
    }
  }
  return g;
}
test("stronger expeditions remain playable through the opening and put towers at risk across frame rates", () => {
  for (const dt of [1 / 30, 1 / 60, 1 / 144]) {
    const g = defend(dt);
    assert.ok(g.waves.index >= 2, `reached ${g.waves.index + 1}`);
    assert.ok(g.combat.defeated > 30);
    assert.ok(
      g.combat.digits.length < 4 ||
        g.combat.digits.some((d) => d.health < d.maxHealth),
    );
  }
});
test("an undefended run loses and recovery is awarded only once", () => {
  const g = new GameSession(() => 0.5);
  g.combat.digits = [];
  for (let i = 0; i < 40000 && g.outcome === "active"; i++) g.update(1 / 60);
  assert.equal(g.outcome, "lost");
  assert.ok(g.recovered);
  const bank = JSON.stringify(g.bank);
  for (let i = 0; i < 100; i++) g.update(1);
  assert.equal(JSON.stringify(g.bank), bank);
  assert.throws(() => g.startWave());
});

test("checkpoint pause can be chosen after a fifth wave has already ended", () => {
  const w = new WaveSystem();
  w.index = 4;
  w.complete();
  w.update(10);
  w.setCheckpointPause(true);
  assert.equal(w.checkpoint, true);
  w.update(100);
  assert.equal(w.countdown, 20);
  w.setCheckpointPause(false);
  w.update(20);
  assert.equal(w.index, 5);
  assert.equal(w.active, true);
});
