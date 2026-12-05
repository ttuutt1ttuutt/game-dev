import { test } from "node:test";
import assert from "node:assert/strict";
import { GameSession } from "../src/systems/GameSession";
import { AbilitySystem } from "../src/systems/AbilitySystem";
import { WaveSystem } from "../src/systems/WaveSystem";
import { ResearchSystem } from "../src/systems/ResearchSystem";
import {
  evaluateExpression,
  previewFormulas,
} from "../src/systems/FormulaSystem";
import { DEFAULT_FORMULAS } from "../src/data/formulas";
import { CLASSES, PROGRESSION, WAVES } from "../src/data/campaign";

test("deployment validates occupancy, resources and site without spending on errors", () => {
  const g = new GameSession();
  assert.throws(() => g.deploy("heavy"));
  assert.equal(g.energy, 200);
  g.selected = 0;
  g.deploy("heavy");
  assert.equal(g.energy, 100);
  assert.equal(g.combat.digits.length, 2);
  g.selected = 3;
  g.deploy("rapid");
  g.selected = 4;
  assert.throws(() => g.deploy("balanced"));
  assert.equal(g.energy, 20);
  g.selected = 99;
  assert.throws(() => g.deploy("balanced"));
});
test("upgrade and specialisation costs, caps, preview and level eligibility", () => {
  const g = new GameSession(),
    d = g.digit!;
  assert.throws(() => g.specialize("reach"));
  const preview = d.preview(d.formulas, 1);
  g.upgrade();
  assert.equal(g.energy, 155);
  assert.equal(d.damage, preview.damage);
  d.gainXp(5);
  assert.equal(d.level, 2);
  const p = d.preview(d.formulas, d.rank, "reach");
  g.specialize("reach");
  assert.equal(g.energy, 95);
  assert.equal(d.range, p.range);
  assert.equal(d.damage, p.damage);
  assert.throws(() => g.specialize("precision"));
  g.upgrade();
  assert.equal(g.energy, 20);
  assert.throws(() => g.upgrade());
  assert.equal(g.energy, 20);
});
test("XP carries across levels and caps at max without hidden infinite levelling", () => {
  const g = new GameSession(),
    d = g.digit!;
  d.gainXp(1000);
  assert.equal(d.level, PROGRESSION.maxLevel);
  assert.equal(d.xp, 0);
  assert.ok(d.damage > 14);
});
test("research is ordered, rejects duplicate charges and gates formula application", () => {
  const g = new GameSession(),
    r = g.research;
  assert.throws(() => r.unlock("multiplication"));
  assert.throws(() => g.setFormulas({ ...DEFAULT_FORMULAS, damage: "7 + 7" }));
  r.unlock("addition");
  g.setFormulas({ ...DEFAULT_FORMULAS, damage: "7 + 7" });
  assert.equal(g.digit!.damage, 14);
  assert.throws(() => r.unlock("addition"));
  assert.throws(() => r.unlock("multiplication"));
  r.points = 6;
  r.unlock("multiplication");
  r.unlock("exponents");
  assert.equal(r.points, 0);
  g.setFormulas({ ...DEFAULT_FORMULAS, damage: "2 ^ 4" });
  assert.equal(g.digit!.damage, 16);
  assert.throws(() => g.setFormulas({ ...DEFAULT_FORMULAS, damage: "2 ^ 5" }));
  assert.equal(g.digit!.damage, 16);
});
test("exponents have correct precedence and bounded right associativity", () => {
  assert.throws(() => evaluateExpression("2 ^ 3"));
  assert.equal(evaluateExpression("2 ^ 2 ^ 2", true), 16);
  assert.equal(evaluateExpression("-2 ^ 2", true), -4);
  assert.equal(evaluateExpression("(-2) ^ 2", true), 4);
  for (const e of ["2 ^ -1", "2 ^ .5", "17 ^ 2", "2 ^ 5", "0 ^ -1"])
    assert.throws(() => evaluateExpression(e, true));
  assert.throws(() =>
    previewFormulas({ ...DEFAULT_FORMULAS, damage: "2 ^ 4" }),
  );
});
test("Surge duration, recharge and pause timers", () => {
  const a = new AbilitySystem();
  a.activate();
  assert.equal(a.haste, 1.8);
  assert.throws(() => a.activate());
  a.update(6);
  assert.equal(a.haste, 1);
  assert.equal(a.cooldown, 19);
  a.update(19);
  a.activate();
  const g = new GameSession();
  assert.throws(() => g.surge());
  g.startWave();
  g.surge();
  g.paused = true;
  g.update(5);
  assert.equal(g.ability.cooldown, 25);
  assert.equal(g.waves.spawned, 0);
  g.paused = false;
  g.update(0.5);
  assert.equal(g.waves.spawned, 1);
});
test("wave spawner catches up and prevents overlap", () => {
  const w = new WaveSystem();
  w.start();
  assert.throws(() => w.start());
  assert.equal(w.update(30).length, 8);
  assert.equal(w.allSpawned, true);
  assert.equal(w.update(30).length, 0);
});
function campaign(
  dt: number,
  plan: readonly (readonly [number, keyof typeof CLASSES])[],
) {
  const g = new GameSession();
  let waveRewards = 0;
  for (let wave = 0; wave < 5; wave++) {
    for (const [site, kind] of plan) {
      g.selected = site;
      if (!g.digit && g.energy >= CLASSES[kind].cost) g.deploy(kind);
    }
    for (const d of g.combat.digits) {
      g.selected = d.site;
      if (d.rank < 3 && g.energy >= d.upgradeCost) g.upgrade();
    }
    g.startWave();
    let time = 0;
    while (g.waves.active && g.outcome === "active" && time < 160) {
      if (g.ability.cooldown === 0) g.surge();
      g.update(dt);
      time += dt;
    }
    assert.equal(g.waves.active, false, `wave ${wave + 1} did not clear`);
    waveRewards += WAVES[wave].research;
    assert.equal(g.research.points, waveRewards);
    const energy = g.energy;
    g.update(1);
    assert.equal(g.energy, energy, "wave reward must not repeat");
  }
  return g;
}
test("full campaign wins with earned resources at 30, 60 and 144 Hz", () => {
  for (const dt of [1 / 30, 1 / 60, 1 / 144]) {
    const g = campaign(dt, [
      [0, "heavy"],
      [3, "rapid"],
      [4, "heavy"],
      [5, "balanced"],
      [2, "rapid"],
      [6, "heavy"],
    ]);
    assert.equal(g.outcome, "won");
    assert.equal(g.combat.defeated, 61);
    assert.ok(g.combat.baseHealth > 0);
    assert.equal(g.combat.digits.length, 7);
    assert.ok(g.combat.digits.some((d) => d.level > 1));
    assert.throws(() => g.startWave());
    assert.throws(() => g.upgrade());
  }
});
test("alternative placement and class strategy also wins", () => {
  const g = campaign(1 / 60, [
    [0, "balanced"],
    [3, "heavy"],
    [4, "rapid"],
    [5, "heavy"],
    [2, "balanced"],
    [6, "rapid"],
  ]);
  assert.equal(g.outcome, "won");
});
test("an undefended expedition loses and cannot farm terminal rewards", () => {
  const g = new GameSession();
  g.combat.digits = [];
  for (let wave = 0; wave < 5 && g.outcome === "active"; wave++) {
    g.startWave();
    for (let i = 0; i < 10000 && g.waves.active && g.outcome === "active"; i++)
      g.update(1 / 60);
  }
  assert.equal(g.outcome, "lost");
  const before = g.energy;
  assert.deepEqual(g.update(60), []);
  assert.equal(g.energy, before);
  assert.throws(() => g.startWave());
});
