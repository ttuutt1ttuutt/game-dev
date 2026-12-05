import { test } from "node:test";
import assert from "node:assert/strict";
import { GameSession } from "../src/systems/GameSession";
import {
  TileSystem,
  tileKey,
  tileCount,
  validateRecipe,
  type Recipe,
} from "../src/systems/TileSystem";
import {
  emptySave,
  loadInventory,
  persistInventory,
  recoverSupplies,
} from "../src/systems/InventoryStore";

test("tile grammar strictly enforces number, symbol, number", () => {
  assert.equal(validateRecipe([5, "×", 3]), 15);
  assert.throws(() => validateRecipe([1, "÷", 0]));
  for (const recipe of [
    [1, 2, 3],
    ["+", 1, 2],
    [1, "+", 2, 3],
    [999, "+", 1],
  ])
    assert.throws(() => validateRecipe(recipe as unknown as Recipe));
});
test("kill drop can yield no tile, number tile or symbol tile", () => {
  const none = new TileSystem(() => 0.9);
  const before = tileCount(none.bag);
  assert.equal(none.drop(), null);
  assert.equal(tileCount(none.bag), before);
  const numberValues = [0.1, 0.9, 0.2];
  let i = 0;
  const num = new TileSystem(() => numberValues[i++ % 3]);
  assert.equal(typeof num.drop(), "number");
  const sym = new TileSystem(() => 0.1);
  assert.equal(typeof sym.drop(), "string");
});
test("duplicate operands require two owned tiles and failed equips do not mutate", () => {
  const t = new TileSystem();
  t.bag = { [tileKey(7)]: 1, [tileKey("+")]: 1 };
  const bag = { ...t.bag };
  assert.throws(() => t.equip([7, "+", 7]));
  assert.deepEqual(t.bag, bag);
});
test("equipped tiles are reusable within the same stat without duplication", () => {
  const t = new TileSystem();
  t.bag = { [tileKey(7)]: 2, [tileKey("+")]: 1 };
  t.equip([7, "+", 7]);
  assert.equal(tileCount(t.bag), 0);
  t.equip([7, "+", 7], [7, "+", 7]);
  assert.equal(tileCount(t.bag), 0);
});
test("stat application validates bounds, operator locks and tile ownership atomically", () => {
  const g = new GameSession();
  const before = JSON.stringify(g.tiles.bag),
    damage = g.digit!.damage;
  assert.throws(() => g.applyRecipe("damage", [7, "×", 7]));
  assert.equal(g.digit!.damage, damage);
  assert.equal(JSON.stringify(g.tiles.bag), before);
  assert.throws(() => g.applyRecipe("speed", [7, "+", 7]));
  assert.equal(JSON.stringify(g.tiles.bag), before);
  const preview = g.previewRecipe("damage", [7, "+", 7]);
  g.applyRecipe("damage", [7, "+", 7]);
  assert.equal(g.digit!.damage, preview.damage);
  assert.deepEqual(g.digit!.installed.damage, [7, "+", 7]);
  assert.equal(g.tiles.bag[tileKey(7)], 0);
  g.applyRecipe("damage", [7, "+", 7]);
  assert.equal(g.tiles.bag[tileKey(7)], 0);
});
test("recovery retains exactly floor(30 percent) across the entire tile bag", () => {
  const tiles = Object.fromEntries(
    Array.from({ length: 10 }, (_, i) => [tileKey(i), 1]),
  );
  const r = recoverSupplies(tiles, 99, 9);
  assert.equal(tileCount(r.tiles), 3);
  assert.equal(r.energy, 29);
  assert.equal(r.researchPoints, 2);
});
test("recovery includes socketed tiles and persists once across reloads", () => {
  let value: string | null = null;
  const storage = {
    getItem: () => value,
    setItem: (_key: string, data: string) => {
      value = data;
    },
  };
  const g = new GameSession(() => 0.9, storage);
  g.applyRecipe("damage", [7, "+", 7]);
  const total = tileCount(g.tiles.bag) + 3;
  g.combat.baseHealth = 0;
  g.update(0);
  assert.equal(tileCount(g.recovered!.tiles), Math.floor(total * 0.3));
  const restored = new GameSession(() => 0.9, storage);
  assert.deepEqual(restored.bank, g.bank);
  g.update(10);
  assert.deepEqual(loadInventory(storage), g.bank);
  restored.packSupplies();
  assert.equal(restored.bank.energy, 0);
  assert.equal(tileCount(restored.bank.tiles), 0);
  assert.equal(loadInventory(storage).energy, 0);
  assert.equal(restored.energy, 240 + 72);
});
test("saved supplies cannot be withdrawn after combat starts", () => {
  const g = new GameSession();
  g.bank.energy = 50;
  g.startWave();
  assert.throws(() => g.packSupplies());
  assert.equal(g.bank.energy, 50);
});
test("malformed and blocked storage cannot crash a run", () => {
  assert.deepEqual(
    loadInventory({ getItem: () => "{", setItem: () => {} }),
    emptySave(),
  );
  const bad = {
    getItem: () =>
      JSON.stringify({
        version: 1,
        tiles: { "n:7": 2, "n:": 5, "s:!": 2, "n:4": -1 },
        energy: -2,
        researchPoints: "oops",
        bestLevel: 4,
      }),
    setItem: () => {
      throw Error("blocked");
    },
  };
  const result = loadInventory(bad);
  assert.equal(result.tiles["n:7"], 2);
  assert.equal(result.tiles["n:"], undefined);
  assert.equal(result.energy, 0);
  assert.equal(persistInventory(result, bad), false);
  const g = new GameSession(() => 0.5, bad);
  g.combat.baseHealth = 0;
  assert.doesNotThrow(() => g.update(0));
  assert.equal(g.storageAvailable, false);
});
