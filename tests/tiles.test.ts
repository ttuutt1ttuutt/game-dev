import { test } from "node:test";
import assert from "node:assert/strict";
import { GameSession } from "../src/systems/GameSession";
import {
  TileSystem,
  NUMBER_TILES,
  tileKey,
  tileCount,
  validateRecipe,
  buildConfig,
  type Recipe,
} from "../src/systems/TileSystem";
import {
  loadInventory,
  emptySave,
  persistInventory,
  recoverSupplies,
} from "../src/systems/InventoryStore";

test("new expeditions and tile systems start with no free tiles", () => {
  assert.deepEqual(new TileSystem().bag, {});
  assert.equal(tileCount(new GameSession().tiles.bag), 0);
});
test("number tiles are all integers 1 through 50 and other operands are rejected", () => {
  assert.deepEqual(
    NUMBER_TILES,
    Array.from({ length: 50 }, (_, i) => i + 1),
  );
  for (const n of [0, 51, 80, 160, 1.5, -1])
    assert.throws(() => validateRecipe([n, "+", 1]));
  for (const n of [1, 11, 49, 50])
    assert.doesNotThrow(() => validateRecipe([n, "+", 1]));
});
test("drop threshold is 5 percent total, with number or symbol outcomes", () => {
  assert.equal(new TileSystem(() => 0.05).drop(), null);
  assert.equal(new TileSystem(() => 0.9).drop(), null);
  let i = 0;
  const sequence = [0.0499, 0.9, 0.999];
  assert.equal(new TileSystem(() => sequence[i++ % 3]).drop(), 50);
  assert.equal(new TileSystem(() => 0.01).drop(), "+");
});
test("deterministic sample produces exactly 5 percent successful drops", () => {
  let drops = 0;
  for (let chance = 0; chance < 1000; chance++) {
    let call = 0;
    const t = new TileSystem(() => (call++ === 0 ? chance / 1000 : 0.5));
    if (t.drop() !== null) drops++;
  }
  assert.equal(drops, 50);
});
test("recipes strictly require number-symbol-number", () => {
  assert.equal(validateRecipe([5, "×", 3]), 15);
  for (const r of [
    [1, 2, 3],
    ["+", 1, 2],
    [1, "+", 2, 3],
  ])
    assert.throws(() => validateRecipe(r as unknown as Recipe));
});
test("applying consumes both numbers permanently and preserves the reusable symbol", () => {
  const t = new TileSystem();
  t.bag = { [tileKey(7)]: 2, [tileKey("+")]: 1 };
  t.consume([7, "+", 7]);
  assert.deepEqual(t.bag, { [tileKey("+")]: 1 });
  assert.throws(() => t.consume([7, "+", 7]));
  assert.deepEqual(t.bag, { [tileKey("+")]: 1 });
});
test("duplicate counts and missing symbols reject atomically", () => {
  const t = new TileSystem();
  t.bag = { [tileKey(7)]: 1, [tileKey("+")]: 1 };
  const before = { ...t.bag };
  assert.throws(() => t.consume([7, "+", 7]));
  assert.deepEqual(t.bag, before);
  t.bag = { [tileKey(7)]: 2 };
  assert.throws(() => t.consume([7, "+", 7]));
  assert.equal(t.bag[tileKey(7)], 2);
});
test("one build changes all stats, preview matches applied values and cannot reuse spent numbers", () => {
  const g = new GameSession();
  g.tiles.bag = { [tileKey(7)]: 2, [tileKey("+")]: 1 };
  const p = g.previewBuild([7, "+", 7]);
  const d = g.digit!;
  g.applyBuild([7, "+", 7]);
  assert.equal(d.buildPower, 14);
  assert.equal(d.damage, p.damage);
  assert.equal(d.attackInterval, p.attackInterval);
  assert.equal(d.range, p.range);
  assert.throws(() => g.applyBuild([7, "+", 7]));
  assert.deepEqual(g.tiles.bag, { [tileKey("+")]: 1 });
});
test("build limits and research locks fail before tiles or stats mutate", () => {
  const g = new GameSession();
  g.tiles.bag = { [tileKey(50)]: 2, [tileKey("+")]: 1, [tileKey("×")]: 1 };
  const before = JSON.stringify(g.tiles.bag),
    damage = g.digit!.damage;
  assert.throws(() => g.applyBuild([50, "+", 50]));
  assert.throws(() => g.applyBuild([50, "×", 50]));
  assert.equal(JSON.stringify(g.tiles.bag), before);
  assert.equal(g.digit!.damage, damage);
  assert.throws(() => buildConfig([1, "−", 1]));
});
test("recovery includes only unspent tiles and persists once", () => {
  let data: string | null = null;
  const store = {
    getItem: () => data,
    setItem: (_k: string, v: string) => {
      data = v;
    },
  };
  const g = new GameSession(() => 0.9, store);
  g.tiles.bag = { [tileKey(7)]: 2, [tileKey(5)]: 8, [tileKey("+")]: 1 };
  g.applyBuild([7, "+", 7]);
  g.combat.baseHealth = 0;
  g.update(0);
  assert.equal(tileCount(g.recovered!.tiles), 2);
  assert.equal(g.recovered!.energy, 72);
  const saved = JSON.stringify(g.bank);
  g.update(10);
  assert.equal(JSON.stringify(g.bank), saved);
  const restored = new GameSession(() => 0.9, store);
  assert.deepEqual(restored.bank, g.bank);
  restored.packSupplies();
  assert.equal(restored.energy, 312);
  assert.equal(loadInventory(store).energy, 0);
});
test("legacy saved tiles migrate into the new range without losing quantities", () => {
  const store = {
    getItem: () =>
      JSON.stringify({
        version: 1,
        tiles: { "n:0": 2, "n:80": 3, "n:160": 4, "n:50": 1, "s:+": 1 },
        energy: 10,
      }),
    setItem: () => {},
  };
  const save = loadInventory(store);
  assert.equal(save.tiles["n:1"], 2);
  assert.equal(save.tiles["n:50"], 8);
  assert.equal(tileCount(save.tiles), 11);
});
test("30 percent recovery rounds resources and total tile count down", () => {
  const bag = Object.fromEntries(
    Array.from({ length: 10 }, (_, i) => [tileKey(i + 1), 1]),
  );
  const r = recoverSupplies(bag, 99, 9);
  assert.equal(tileCount(r.tiles), 3);
  assert.equal(r.energy, 29);
  assert.equal(r.researchPoints, 2);
});
test("blocked or malformed storage remains safe, and packing after battle is rejected", () => {
  assert.deepEqual(
    loadInventory({ getItem: () => "{", setItem: () => {} }),
    emptySave(),
  );
  const store = {
    getItem: () => null,
    setItem: () => {
      throw Error("blocked");
    },
  };
  assert.equal(persistInventory(emptySave(), store), false);
  const g = new GameSession(() => 0.5, store);
  g.bank.energy = 50;
  g.startWave();
  assert.throws(() => g.packSupplies());
  assert.equal(g.bank.energy, 50);
  g.combat.baseHealth = 0;
  g.update(0);
  assert.equal(g.storageAvailable, false);
});
