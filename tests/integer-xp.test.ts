import { test } from "node:test";
import assert from "node:assert/strict";
import { GameSession } from "../src/systems/GameSession";
import { LootSystem } from "../src/systems/LootSystem";
import {
  NUMBER_BOXES,
  SYMBOL_PACKS,
  ENERGY_BOTTLE,
  RESEARCH_GEMS,
  SURGE,
  ENEMIES,
  tierScale,
  type EnemyKind,
} from "../src/data/campaign";
import { Enemy } from "../src/entities/Enemy";
import { NavigationSystem } from "../src/systems/NavigationSystem";
import { WORLD } from "../src/data/balance";

test("XP rewards and balances round to nearest whole units, while Energy keeps its precision", () => {
  const g = new GameSession();
  g.experience = 10.49;
  assert.equal(g.experience, 10);
  g.experience = 10.5;
  assert.equal(g.experience, 11);
  for (const value of [0.49, 0.5, 1.49, 1.5, 7.75]) {
    g.experience = 0;
    assert.equal(g.gainExperience(value), Math.round(value));
    assert.equal(g.experience, Math.round(value));
  }
  g.energy = 0;
  g.gainEnergy(11);
  assert.equal(g.energy, 11 * 0.55);
});
test("every fixed XP price is twice its previous value and discounted prices retain that ratio", () => {
  assert.deepEqual(
    NUMBER_BOXES.map((b) => b.cost),
    [70, 200, 560, 1240],
  );
  assert.deepEqual(
    SYMBOL_PACKS.map((p) => p.cost),
    [200, 800, 2000],
  );
  assert.equal(ENERGY_BOTTLE.cost, 500);
  assert.equal(RESEARCH_GEMS.price, 4000);
  assert.equal(SURGE.unlockCost, 400);
  const g = new GameSession();
  for (let rank = 0; rank <= 5; rank++) {
    g.research.unlocked.clear();
    if (rank) g.research.unlocked.add(`discount-${rank}`);
    for (const [i, previous] of [35, 100, 280, 620].entries())
      assert.equal(g.numberBoxCost(i + 1), 2 * (previous - rank * 2));
  }
});
test("all generated ground XP and supply XP are whole, and merging does not award the scale twice", () => {
  const l = new LootSystem(() => 0);
  l.items = [];
  l.drops({ x: 1000, y: 1000 }, 1);
  assert.deepEqual(
    l.items.filter((i) => i.kind === "experience").map((i) => i.amount),
    [1, 1],
  );
  assert.equal(l.starter().experience, 40);
  l.waveBox(1, ["+"], () => true);
  assert.equal(
    l.items.find((i) => i.kind === "lootbox")?.contents.experience,
    13,
  );
  l.items = [];
  for (const amount of [1, 2, 5, 100, 200])
    l.experience({ x: 1000, y: 1000 }, amount);
  const total = l.items.reduce(
    (s, i) => s + (i.kind === "experience" ? i.amount : 0),
    0,
  );
  l.update(5);
  assert.equal(
    l.items.reduce((s, i) => s + (i.kind === "experience" ? i.amount : 0), 0),
    total,
  );
  assert.ok(
    l.items.every((i) => i.kind !== "experience" || Number.isInteger(i.amount)),
  );
});
test("XP retry gains round to nearest while Energy and RP keep their existing floor rule", () => {
  const g = new GameSession(() => 0.9);
  g.energy = 100;
  g.experience = 100;
  g.research.points = 10;
  g.startWave();
  g.energy += 10;
  g.experience += 10;
  g.research.points += 2;
  g.resurrect();
  assert.equal(g.experience, 103);
  assert.equal(g.energy, 102);
  assert.equal(g.research.points, 10);
  assert.match(g.lastRetrySummary, /\+3 XP/);
});
test("calculator XP prices double after discount and rounding, without changing its Energy price", () => {
  const g = new GameSession();
  g.calculator.grid = [2, "+", 3, null, null];
  let p = g.calculator.preview("merge");
  assert.equal(p.energy, 5);
  assert.equal(p.experience, 20);
  g.research.unlocked.add("splitEfficiency-5");
  p = g.calculator.preview("merge");
  assert.equal(p.energy, 5);
  assert.equal(p.experience, 18);
  g.calculator.grid = [7, null, null, null, null];
  const salvage = g.calculator.preview("salvage");
  assert.equal(salvage.reward, 14);
  assert.equal(salvage.experienceReward, 28);
});
test("collector windfall, conquest and camps show their actual doubled whole XP rewards", () => {
  const g = new GameSession(() => 0);
  g.research.unlocked.add("collectorLuck-3");
  g.energy = 1000;
  const c = g.deploy("collector", { x: 1400, y: 1300 });
  g.loot.items = [];
  g.loot.experience(c, 1);
  g.update(0);
  assert.equal(g.experience, 4);
  assert.match(g.lastPickup, /\+4 experience/);
  g.frontier.conquer(g.frontier.outposts[0].castle, g);
  assert.equal(g.experience, 154);
  assert.match(g.lastPickup, /\+150 XP/);
});
test("twenty-percent movement reduction applies to every enemy kind and remains uniform across tiers", () => {
  const previous: Record<EnemyKind, number> = {
    archer: 57,
    mage: 48,
    fortress: 0,
    sentinel: 54,
    basic: 35.1,
    fast: 60.75,
    armored: 25.65,
    spitter: 34.5,
    brute: 28.35,
    buffer: 40.5,
    boss: 14.85,
    juggernaut: 12.15,
    wraith: 17.55,
  };
  for (const kind of Object.keys(previous) as EnemyKind[]) {
    assert.ok(
      Math.abs(ENEMIES[kind].speed - previous[kind] * 0.8) < 1e-9,
      kind,
    );
    for (const tier of [1, 2, 10]) {
      const e = new Enemy(kind, undefined, tierScale(tier), tier);
      assert.ok(
        Math.abs(e.spec.speed - previous[kind] * 0.8 * tierScale(tier)) < 1e-7,
        `${kind} T${tier}`,
      );
    }
    if (previous[kind] > 0) {
      const e = new Enemy(kind, { x: WORLD.center.x + 600, y: WORLD.center.y });
      e.setNavigation(new NavigationSystem([]));
      const x = e.x;
      e.update(1);
      assert.ok(
        Math.abs(x - e.x - previous[kind] * 0.8) < 1e-8,
        `${kind} actual walking`,
      );
    }
  }
});
