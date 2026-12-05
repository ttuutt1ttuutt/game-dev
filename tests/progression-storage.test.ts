import { test } from "node:test";
import assert from "node:assert/strict";
import { GameSession } from "../src/systems/GameSession";
import { LootSystem } from "../src/systems/LootSystem";
import { loadInventory } from "../src/systems/InventoryStore";
import { tileCount } from "../src/systems/TileSystem";
import { EXPERIENCE_SHOP } from "../src/data/campaign";
import { NAVIGATION } from "../src/systems/NavigationSystem";
import { Enemy } from "../src/entities/Enemy";

function finish(g: GameSession, level: number) {
  g.waves.index = level - 1;
  g.waves.active = true;
  g.waves.spawned = g.waves.current.enemies.length;
  g.waves.clock = 100;
  g.combat.enemies = [];
  g.update(0);
}

test("deposits persist, unlock at fifth-wave completion and can only be withdrawn in checkpoint breaks", () => {
  let value: string | null = null;
  const storage = {
    getItem: () => value,
    setItem: (_: string, v: string) => {
      value = v;
    },
  };
  const g = new GameSession(() => 0.5, storage);
  g.tiles.bag = { "n:7": 3, "s:+": 1 };
  g.depositTile(7);
  assert.equal(g.tiles.bag["n:7"], 2);
  assert.equal(loadInventory(storage).pendingTiles?.["n:7"], 1);
  assert.throws(() => g.withdrawTile(7));
  assert.throws(() => g.packSupplies());
  finish(g, 4);
  assert.throws(() => g.withdrawTile(7));
  finish(g, 5);
  assert.equal(g.canWithdraw, true);
  assert.equal(g.bank.tiles["n:7"], 1);
  g.withdrawTile(7);
  assert.equal(g.tiles.bag["n:7"], 3);
  g.depositTile(7); // deposits during this window wait until wave ten
  assert.throws(() => g.withdrawTile(7));
  g.depositTile("+");
  g.startWave();
  assert.equal(g.canWithdraw, false);
  assert.throws(() => g.packSupplies());
  finish(g, 10);
  g.packSupplies();
  assert.equal(g.tiles.bag["n:7"], 3);
  assert.equal(g.tiles.bag["s:+"], 1);
  assert.equal(tileCount(g.bank.tiles), 0);
});

test("only deposited tiles survive resurrection, including locked deposits; fresh runs wait for wave five", () => {
  const g = new GameSession();
  g.tiles.bag = { "n:7": 5, "s:+": 1 };
  g.depositTile(7);
  g.setGridSlot(0, 7);
  g.calculator.set(0, 7);
  g.research.points = 30;
  g.experience = 99;
  g.energy = 101;
  const r = g.resurrect();
  assert.deepEqual(r, {
    tiles: {},
    energy: 20,
    experience: 19,
    researchPoints: 0,
  });
  const next = new GameSession(() => 0.5, undefined, g.bank);
  next.claimRecovery(r);
  assert.equal(next.energy, 260);
  assert.equal(next.experience, 19);
  assert.equal(next.research.points, 0);
  assert.equal(tileCount(next.tiles.bag), 0);
  assert.equal(next.bank.pendingTiles?.["n:7"], 1);
  assert.throws(() => next.packSupplies());
  finish(next, 5);
  next.packSupplies();
  assert.equal(next.tiles.bag["n:7"], 1);
  assert.equal(tileCount(next.tiles.bag), 1);
});

test("starter contains ten numbers in 1–7, four plus and one minus, plus physical-package XP", () => {
  for (const random of [() => 0, () => 0.999999]) {
    const l = new LootSystem(random),
      p = l.starter();
    assert.equal(p.numbers.length, 10);
    assert.ok(p.numbers.every((n) => n >= 1 && n <= 7));
    assert.equal(p.symbols.filter((s) => s === "+").length, 4);
    assert.equal(p.symbols.filter((s) => s === "−").length, 1);
    assert.equal(p.experience, 40);
  }
  const g = new GameSession();
  assert.equal(g.experience, 0);
  g.loot.items[0].x = g.digit!.x;
  g.loot.items[0].y = g.digit!.y;
  g.update(0);
  assert.equal(g.experience, 40);
  assert.equal(tileCount(g.tiles.bag), 15);
});

test("boss kills always leave large physical XP rewards, three numbers and two symbols", () => {
  const g = new GameSession(() => 0.9999);
  const d = g.digit!,
    e = new Enemy("boss", { x: d.x - 200, y: d.y });
  e.health = 1;
  g.waves.index = 9;
  g.combat.enemies = [e];
  g.combat.projectiles = [{ x: e.x, y: e.y, target: e, damage: 10, source: d }];
  g.update(0);
  const xp = g.loot.items.filter((i) => i.kind === "experience");
  assert.equal(xp.length, 5);
  assert.equal(
    xp.reduce((s, i) => s + (i.kind === "experience" ? i.amount : 0), 0),
    200,
  );
  assert.equal(
    g.loot.items.filter((i) => i.kind === "tile" && typeof i.tile === "number")
      .length,
    3,
  );
  assert.equal(
    g.loot.items.filter((i) => i.kind === "tile" && typeof i.tile === "string")
      .length,
    2,
  );
  assert.equal(g.experience, 0);
});

test("small numbers and basic signs are affordable and larger numbers still scale", () => {
  for (let n = 1; n <= 5; n++)
    assert.ok(
      EXPERIENCE_SHOP.numberCost(n) >= 10 &&
        EXPERIENCE_SHOP.numberCost(n) <= 25,
    );
  for (const s of ["+", "−"])
    assert.ok(
      EXPERIENCE_SHOP.symbolCost(s) >= 10 &&
        EXPERIENCE_SHOP.symbolCost(s) <= 25,
    );
  assert.ok(EXPERIENCE_SHOP.numberCost(50) > EXPERIENCE_SHOP.numberCost(5));
});

test("kingdom capacity upgrades permit deployment beyond nine and charge increasing Energy atomically", () => {
  const g = new GameSession();
  g.energy = 10000;
  const before = g.energy,
    cost = g.towerLimitCost;
  g.upgradeTowerLimit();
  assert.equal(g.towerLimit, 11);
  assert.equal(g.energy, before - cost);
  assert.ok(g.towerLimitCost > cost);
  for (let x = 1000; x <= 2100 && g.combat.digits.length < 11; x += 100)
    for (let y = 900; y <= 1500 && g.combat.digits.length < 11; y += 100) {
      if (NAVIGATION.valid({ x, y }, 27) && g.canPlace({ x, y }))
        g.deploy("rapid", { x, y });
    }
  assert.equal(g.combat.digits.length, 11);
  assert.throws(
    () => g.deploy("rapid", { x: 1300, y: 1500 }),
    /Team limit: 11/,
  );
  g.energy = 0;
  assert.throws(() => g.upgradeTowerLimit());
  assert.equal(g.towerLimit, 11);
});
