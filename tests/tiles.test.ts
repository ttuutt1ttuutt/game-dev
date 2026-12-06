import { test } from "node:test";
import assert from "node:assert/strict";
import { GameSession } from "../src/systems/GameSession";
import { tileKey, tileCount, validateRecipe } from "../src/systems/TileSystem";
import { WORLD } from "../src/data/balance";
import {
  loadInventory,
  emptySave,
  persistInventory,
} from "../src/systems/InventoryStore";
test("starter supplies are in a physical package, not the starting bag", () => {
  const g = new GameSession(() => 0.5);
  assert.equal(tileCount(g.tiles.bag), 0);
  assert.equal(g.loot.items.filter((x) => x.kind === "package").length, 1);
  g.update(0);
  assert.equal(tileCount(g.tiles.bag), 0);
  g.moveDigit(g.digit!, { x: WORLD.center.x - 180, y: WORLD.center.y });
  for (let i = 0; i < 200; i++) g.update(1 / 60);
  assert.equal(tileCount(g.tiles.bag), 15);
  assert.equal(
    Object.keys(g.tiles.bag).filter((k) => k.startsWith("s:")).length,
    2,
  );
  assert.equal(g.loot.items.length, 0);
});
test("slotting reserves owned tiles, persists between previews and returns them without duplication", () => {
  const g = new GameSession();
  g.tiles.bag = { "n:7": 2, "s:+": 1 };
  g.setGridSlot(0, 7);
  g.setGridSlot(1, "+");
  assert.equal(g.digit!.result, null);
  g.setGridSlot(2, 7);
  assert.equal(g.digit!.result, 14);
  assert.equal(g.digit!.damage, 19);
  assert.equal(tileCount(g.tiles.bag), 0);
  g.returnGridTile(0);
  assert.equal(g.digit!.result, null);
  assert.equal(g.digit!.damage, 5);
  assert.equal(g.tiles.bag["n:7"], 1);
  g.returnGridTile(0);
  assert.equal(g.tiles.bag["n:7"], 1);
});
test("typed slots, ownership and duplicate counts reject atomically", () => {
  const g = new GameSession();
  g.tiles.bag = { "n:3": 1, "s:+": 1 };
  assert.throws(() => g.setGridSlot(1, 3));
  g.setGridSlot(0, 3);
  assert.throws(() => g.setGridSlot(2, 3));
  assert.deepEqual(g.digit!.grid, [3, null, null]);
  assert.throws(() => g.moveGridTile(0, 1));
  g.moveGridTile(0, 2);
  assert.deepEqual(g.digit!.grid, [null, null, 3]);
});
test("kingdom upgrade raises damage input by 10 for current and future towers", () => {
  const g = new GameSession();
  g.research.points = 2;
  g.discover("multiplication");
  g.tiles.bag = { "n:5": 2, "s:×": 1 };
  g.setGridSlot(0, 5);
  g.setGridSlot(1, "×");
  g.setGridSlot(2, 5);
  assert.equal(g.digit!.result, null);
  assert.match(g.gridError(), /20/);
  g.upgradeDamageInput();
  assert.equal(g.damageInputCap, 30);
  assert.equal(g.digit!.result, 25);
  assert.equal(g.digit!.damage, 30);
  const d = g.deploy("rapid", { x: WORLD.center.x + 130, y: WORLD.center.y });
  assert.equal(d.inputCap, 30);
  assert.equal(g.energy, 90);
});
test("experience shop charges shared XP and cannot mint unaffordable tiles", () => {
  const g = new GameSession();
  assert.throws(() => g.buyTile(1));
  g.experience = 1000;
  g.buyNumberBox(1);
  assert.equal(g.experience, 985);
  assert.equal(
    Object.entries(g.tiles.bag)
      .filter(([key]) => key.startsWith("n:"))
      .reduce((sum, [, n]) => sum + n, 0),
    1,
  );
  g.buyTile("+");
  assert.equal(g.experience, 970);
  assert.equal(g.tiles.bag["s:+"], 1);
  assert.throws(() => g.buyTile(50));
});
test("retry restores loose/slotted tiles and resources, while a full restart resets them", () => {
  let saved: string | null = null;
  const storage = {
    getItem: () => saved,
    setItem: (_k: string, v: string) => {
      saved = v;
    },
  };
  const g = new GameSession(() => 0.5, storage);
  g.tiles.bag = { "n:7": 10, "s:+": 3 };
  g.setGridSlot(0, 7);
  g.setGridSlot(1, "+");
  g.setGridSlot(2, 7);
  g.experience = 99;
  g.startWave();
  g.tiles.bag = {};
  g.experience = 0;
  g.resurrect();
  assert.equal(tileCount(g.tiles.bag), 10);
  assert.deepEqual(g.digit!.grid, [7, "+", 7]);
  assert.equal(g.experience, 99);
  assert.equal(g.energy, 240);
  const before = JSON.stringify(g.bank);
  g.resurrect();
  g.update(10);
  assert.equal(JSON.stringify(g.bank), before);
  const fresh = new GameSession(() => 0.5, storage);
  assert.equal(fresh.energy, 240);
  assert.equal(fresh.experience, 0);
  assert.equal(tileCount(fresh.tiles.bag), 0);
  assert.equal(fresh.bank.experience, 0);
  assert.equal(fresh.damageInputCap, 20);
  assert.equal(loadInventory(storage).energy, 0);
});
test("invalid math leaves result empty and removes any damage bonus", () => {
  const g = new GameSession();
  g.tiles.bag = { "n:2": 1, "n:7": 1, "s:−": 1 };
  g.setGridSlot(0, 2);
  g.setGridSlot(1, "−");
  g.setGridSlot(2, 7);
  assert.equal(g.digit!.result, null);
  assert.equal(g.digit!.damage, 5);
  assert.match(g.gridError(), /negative/);
  assert.throws(() => validateRecipe([0, "+", 1]));
});
test("blocked/malformed storage is safe and legacy numbers migrate", () => {
  assert.deepEqual(
    loadInventory({ getItem: () => "{", setItem: () => {} }),
    emptySave(),
  );
  const data = loadInventory({
    getItem: () =>
      JSON.stringify({
        version: 1,
        tiles: { "n:80": 3, "n:0": 2 },
        experience: 7,
      }),
    setItem: () => {},
  });
  assert.equal(data.tiles["n:50"], 3);
  assert.equal(data.tiles["n:1"], 2);
  assert.equal(data.experience, 7);
  assert.equal(
    persistInventory(data, {
      getItem: () => null,
      setItem: () => {
        throw Error("blocked");
      },
    }),
    false,
  );
});
