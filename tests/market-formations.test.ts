import { test } from "node:test";
import assert from "node:assert/strict";
import { LootSystem, XP_DENOMINATIONS } from "../src/systems/LootSystem";
import { WaveSystem, planFormations } from "../src/systems/WaveSystem";
import { createWave, ENEMIES, KINGDOM, LOOT } from "../src/data/campaign";
import { GameSession } from "../src/systems/GameSession";
import { CombatSystem } from "../src/systems/CombatSystem";
import { Enemy } from "../src/entities/Enemy";
import { Digit } from "../src/entities/Digit";
import { NavigationSystem } from "../src/systems/NavigationSystem";

test("nearby XP bobs merge only after five seconds and preserve every experience point", () => {
  const l = new LootSystem();
  l.items = [];
  for (let i = 0; i < 10; i++) l.experience({ x: 1000 + i, y: 1000 }, 1, true);
  l.update(4.99);
  assert.equal(l.items.length, 10);
  l.update(0.01);
  assert.equal(l.items.length, 1);
  assert.equal(l.items[0].kind, "experience");
  assert.equal((l.items[0] as { amount: number }).amount, 10);
});
test("XP merging uses larger denominations, caps bobs at three hundred and preserves remainders", () => {
  for (const total of [3, 5, 7, 10, 15, 25, 30, 50, 99, 101]) {
    const l = new LootSystem();
    l.items = [];
    for (let i = 0; i < total; i++) l.experience({ x: 1000, y: 1000 }, 1, true);
    l.update(5);
    const xp = l.items.filter((i) => i.kind === "experience");
    assert.equal(
      xp.reduce((s, i) => s + i.amount, 0),
      total,
    );
    assert.ok(
      xp.every(
        (i) =>
          i.amount <= 300 &&
          (i.amount <= 2 || XP_DENOMINATIONS.includes(i.amount as never)),
      ),
    );
  }
});
test("distant or fresh XP is not swept into another cluster and stable denominations do not churn", () => {
  const l = new LootSystem();
  l.items = [];
  l.experience({ x: 1000, y: 1000 }, 1, true);
  l.experience({ x: 1010, y: 1000 }, 2);
  l.experience({ x: 1500, y: 1000 }, 5);
  l.update(4);
  l.experience({ x: 1005, y: 1000 }, 5);
  l.update(1);
  assert.equal(l.items.length, 3);
  const ids = l.items.map((i) => i.id);
  l.update(0.5);
  assert.deepEqual(
    l.items.map((i) => i.id),
    ids,
  );
});
function drops(rolls: number[], wave = 1) {
  let i = 0;
  const l = new LootSystem(() => rolls[i++] ?? 0.99);
  l.items = [];
  l.drops({ x: 1000, y: 1000 }, 1, [], wave);
  return l.items.filter((i) => i.kind === "tile").map((i) => i.tile);
}
test("enemy number tiles use 98 percent 1–5 and two percent 6–10 at every wave", () => {
  for (const wave of [1, 20, 21, 1000]) {
    assert.deepEqual(drops([0.99, 0.99, 0, 0.02, 0.999, 0.99], wave), [5]);
    assert.deepEqual(drops([0.99, 0.99, 0, 0.01999, 0.999, 0.99], wave), [10]);
  }
});
test("basic symbols have a 0.05 percent roll; advanced symbols have a separate 0.001 percent roll starting at wave twenty", () => {
  assert.deepEqual(drops([0.99, 0.99, 0.99, 0.00049999, 0], 1), ["+"]);
  assert.deepEqual(drops([0.99, 0.99, 0.99, 0.0005], 1), []);
  assert.deepEqual(drops([0.99, 0.99, 0.99, 0.99, 0, 0], 19), []);
  assert.deepEqual(drops([0.99, 0.99, 0.99, 0.99, 0.000009999, 0], 20), ["×"]);
  assert.deepEqual(drops([0.99, 0.99, 0.99, 0.99, 0.000009999, 0.99], 20), [
    "÷",
  ]);
  assert.deepEqual(drops([0.99, 0.99, 0.99, 0.99, 0.00001], 20), []);
});
test("boss and supply numbers stay at ten or below even at high waves", () => {
  const l = new LootSystem(() => 0);
  l.items = [];
  l.bossDrops({ x: 1000, y: 1000 }, 100);
  assert.ok(
    l.items.every(
      (i) => i.kind !== "tile" || typeof i.tile !== "number" || i.tile <= 10,
    ),
  );
  l.waveBox(100, ["+"], () => true);
  const box = l.items.find((i) => i.kind === "lootbox");
  assert.ok(
    box?.kind === "lootbox" && box.contents.numbers.every((n) => n <= 10),
  );
});
test("half of every wave is assigned to multi-enemy formations without adding or losing units", () => {
  for (let level = 1; level <= 100; level++) {
    const wave = createWave(level),
      batches = planFormations(wave.enemies);
    assert.deepEqual([...batches.flat()].sort(), [...wave.enemies].sort());
    assert.equal(
      batches.filter((b) => b.length > 1).flat().length,
      Math.floor(wave.enemies.length * 0.5),
    );
  }
});
test("boss squads have an AOE mage escort, and tanks lead ranged units", () => {
  for (const level of [10, 15, 30]) {
    const batches = planFormations(createWave(level).enemies);
    for (const boss of batches.filter((b) => b.some((k) => ENEMIES[k].boss))) {
      assert.ok(boss.length > 1);
      assert.ok(boss.includes("mage"));
      assert.ok(ENEMIES[boss[0]].boss);
    }
  }
  assert.equal(
    planFormations([
      "spitter",
      "armored",
      "basic",
      "basic",
      "basic",
      "basic",
      "basic",
      "basic",
    ])[0][0],
    "armored",
  );
});
test("squads spawn together with ranged behind their leader and navigable positions", () => {
  const w = new WaveSystem(() => 0.25);
  w.index = 8;
  w.start();
  const enemies = w.update(0.5);
  assert.ok(enemies.length > 1);
  const leader = enemies[0],
    mage = enemies.find((e) => e.kind === "mage")!;
  assert.ok(mage);
  assert.equal(mage.formationLeader, leader);
  assert.equal(leader.squad, mage.squad);
  assert.ok(mage.distanceToHome > leader.distanceToHome);
  for (const e of enemies)
    assert.ok(e.navigation.valid(e, ENEMIES[e.kind].radius));
});
test("strongholds have exactly seventeen protected defenders with clear posts and extremely durable bosses", () => {
  const g = new GameSession(),
    nav = new NavigationSystem(g.frontier.obstacles);
  for (const o of g.frontier.outposts) {
    assert.equal(o.guards.length, 17);
    assert.equal(o.guards.filter((e) => e.kind === "armored").length, 7);
    assert.equal(o.guards.filter((e) => e.kind === "sentinel").length, 5);
    assert.equal(o.guards.filter((e) => e.isRanged).length, 3);
    assert.equal(o.guards.filter((e) => e.isBoss).length, 2);
    for (const e of o.guards) {
      assert.equal(e.damageReduction, 0.5);
      assert.ok(nav.valid(e, ENEMIES[e.kind].radius));
      assert.ok(Math.hypot(e.x - o.x, e.y - o.y) <= 240);
      if (e.isBoss) assert.ok(e.maxHealth >= 4000);
    }
  }
});
test("stronghold resistance halves shots, melee, launcher and death bursts; magical frost bypasses it", () => {
  const c = new CombatSystem(),
    d = c.digit,
    e = new Enemy("basic", { x: d.x - 100, y: d.y });
  e.damageReduction = 0.5;
  e.health = 100;
  c.enemies = [e];
  d.cooldown = 100;
  c.projectiles = [{ x: e.x, y: e.y, target: e, source: d, damage: 20 }];
  c.update(0);
  assert.equal(e.health, 90);
  c.bombs = [{ x: e.x, y: e.y, remaining: 0 }];
  c.update(0);
  assert.equal(e.health, 76);
  const ice = new Digit("ice", { x: e.x + 60, y: e.y });
  c.digits = [ice];
  c.update(0);
  assert.equal(e.health, 74);
  c.iceFields = [{ x: e.x, y: e.y, remaining: 4, clock: 0.5, source: ice }];
  ice.cooldown = 100;
  c.update(0);
  assert.equal(e.health, 73.25);
  const axe = new Digit("lumberjack", { x: e.x + 40, y: e.y });
  c.digits = [axe];
  c.iceFields = [];
  c.update(0);
  assert.equal(e.health, 71.25);
  axe.health = 0;
  c.update(0);
  assert.equal(e.health, 69.25);
});
test("normal enemies never attack stronghold units; economy uses fifty-percent XP and one-space upgrades", () => {
  const c = new CombatSystem(),
    g = new GameSession();
  c.digits = [];
  c.enemies = [
    new Enemy("basic", { x: 550, y: 450 }),
    ...g.frontier.outposts[0].guards,
  ];
  const before = c.enemies.map((e) => e.health);
  c.update(1);
  assert.deepEqual(
    c.enemies.map((e) => e.health),
    before,
  );
  assert.equal(LOOT.experienceChance, 0.5);
  assert.equal(KINGDOM.towerLimitStep, 1);
  assert.equal(ENEMIES.basic.reward, 11);
});

test("normal-enemy number and RP drops accept the new rates and reject boundary rolls", () => {
  assert.deepEqual(drops([0.99, 0.99, 0.003999, 0.5, 0]), [1]);
  assert.deepEqual(drops([0.99, 0.99, 0.004]), []);
  for (const [roll, expected] of [[0.00019999, 1], [0.0002, 0]]) {
    const rolls = [0.99, 0.99, 0.99, 0.99, roll];
    const loot = new LootSystem(() => rolls.shift() ?? 0.99);
    loot.items = [];
    loot.drops({ x: 1000, y: 1000 }, 1);
    assert.equal(loot.items.filter(i => i.kind === "research").length, expected);
  }
});
