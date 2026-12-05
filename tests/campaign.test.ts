import { test } from "node:test";
import assert from "node:assert/strict";
import { GameSession } from "../src/systems/GameSession";
import { WaveSystem } from "../src/systems/WaveSystem";
import { createWave, CLASSES } from "../src/data/campaign";
import { WORLD } from "../src/data/balance";
test("30-second countdown and opt-in fifth-wave checkpoints", () => {
  const w = new WaveSystem();
  w.update(29);
  assert.equal(w.active, false);
  w.update(1);
  assert.equal(w.active, true);
  w.index = 4;
  w.active = false;
  w.complete();
  w.setCheckpointPause(true);
  w.update(100);
  assert.equal(w.active, false);
  w.continue();
  w.update(30);
  assert.equal(w.index, 5);
  assert.equal(w.active, true);
});
test("spawns are off-centre, navigable and waves scale indefinitely", () => {
  const w = new WaveSystem(() => 0.5);
  w.start();
  const enemies = w.update(100);
  assert.equal(enemies.length, createWave(1).enemies.length);
  assert.ok(enemies.every((e) => e.distanceToHome > 500));
  assert.ok(createWave(20).healthScale > createWave(10).healthScale);
});
test("pause freezes movement, ability and spawning", () => {
  const g = new GameSession();
  g.experience = 200;
  g.buySurge();
  g.startWave();
  g.surge();
  g.moveDigit(g.digit!, { x: WORLD.center.x - 200, y: WORLD.center.y });
  const p = { x: g.digit!.x, y: g.digit!.y };
  g.paused = true;
  g.update(10);
  assert.equal(g.waves.spawned, 0);
  assert.equal(g.ability.cooldown, 25);
  assert.deepEqual({ x: g.digit!.x, y: g.digit!.y }, p);
});
test("deployment enforces costs, geometry and collector price", () => {
  const g = new GameSession();
  g.energy = 119;
  assert.throws(() => g.deploy("collector", { x: 1400, y: 1250 }));
  assert.throws(() => g.deploy("rapid", WORLD.center));
  assert.equal(g.energy, 119);
  g.energy = 120;
  g.deploy("collector", { x: 1400, y: 1250 });
  assert.equal(g.energy, 0);
  assert.equal(g.digit!.pickupRadius, 232.5);
});
test("early defence can collect the package, configure damage, and clear waves at several frame rates", () => {
  for (const dt of [1 / 30, 1 / 60, 1 / 144]) {
    let seed = 123;
    const rng = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    const g = new GameSession(rng);
    g.moveDigit(g.digit!, { x: 1420, y: 1200 });
    for (let t = 0; t < 3; t += dt) g.update(dt);
    assert.equal(g.loot.items.length, 0);
    g.moveDigit(g.digit!, { x: 1500, y: 1200 });
    for (let t = 0; t < 2; t += dt) g.update(dt);
    const symbols = Object.keys(g.tiles.bag).filter((k) => k.startsWith("s:"));
    if (symbols.includes("s:+")) {
      g.setGridSlot(0, 7);
      g.setGridSlot(1, "+");
      g.setGridSlot(2, 6);
    } else {
      g.setGridSlot(0, 7);
      g.setGridSlot(1, "−");
      g.setGridSlot(2, 3);
    }
    g.deploy("rapid", { x: 1700, y: 1200 });
    g.deploy("balanced", { x: 1600, y: 1080 });
    g.deploy("balanced", { x: 1600, y: 1320 });
    g.startWave();
    for (
      let t = 0;
      t < 180 && g.waves.active && g.outcome === "active";
      t += dt
    ) {
      if (g.surgeUnlocked && g.ability.cooldown === 0) g.surge();
      g.update(dt);
    }
    assert.equal(g.outcome, "active");
    assert.equal(g.waves.active, false);
    assert.ok(g.combat.defeated >= 10);
    assert.equal(g.research.points, 1);
  }
});
