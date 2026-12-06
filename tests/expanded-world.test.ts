import { test } from "node:test";
import assert from "node:assert/strict";
import { WORLD, OBSTACLES, OUTPOSTS } from "../src/data/balance";
import { NavigationSystem } from "../src/systems/NavigationSystem";
import { LootSystem } from "../src/systems/LootSystem";

test("expanded world doubles both dimensions, quadruples area and keeps the kingdom at its centre", () => {
  assert.equal(WORLD.width, 6400);
  assert.equal(WORLD.height, 4800);
  assert.equal((WORLD.width * WORLD.height) / (3200 * 2400), 4);
  assert.equal(WORLD.center.x, WORLD.minX + WORLD.width / 2);
  assert.equal(WORLD.center.y, WORLD.minY + WORLD.height / 2);
  assert.ok(OUTPOSTS[0].x < 0 && OUTPOSTS[0].y < 0);
  assert.ok(OUTPOSTS[1].x > 3200 && OUTPOSTS[1].y > 2400);
  assert.ok(OBSTACLES.some((o) => o.x < 0));
  assert.ok(OBSTACLES.some((o) => o.y < 0));
  assert.ok(OBSTACLES.some((o) => o.x > 3200));
  assert.ok(OBSTACLES.some((o) => o.y > 2400));
});
test("pathfinding detours correctly in the new northwest region and respects all four world edges", () => {
  const nav = new NavigationSystem([{ x: -400, y: -400, radius: 70 }]),
    start = { x: -700, y: -400 },
    goal = { x: -100, y: -400 },
    route = nav.findPath(start, goal, 25);
  assert.ok(route.length > 1);
  let previous = start;
  for (const p of route) {
    assert.ok(nav.valid(p, 25));
    assert.ok(nav.clear(previous, p, 25));
    previous = p;
  }
  assert.deepEqual(route.at(-1), goal);
  assert.equal(nav.valid({ x: WORLD.minX + 24, y: 0 }, 25), false);
  assert.equal(nav.valid({ x: 0, y: WORLD.minY + 24 }, 25), false);
  assert.equal(
    nav.valid({ x: WORLD.minX + WORLD.width - 24, y: 0 }, 25),
    false,
  );
  assert.equal(
    nav.valid({ x: 0, y: WORLD.minY + WORLD.height - 24 }, 25),
    false,
  );
});
test("random supply boxes can use both newly opened corners", () => {
  for (const roll of [0, 0.999]) {
    let n = 0;
    const l = new LootSystem(() => (n++ === 0 ? 0 : roll));
    l.items = [];
    assert.equal(
      l.waveBox(1, ["+"], () => true),
      true,
    );
    const box = l.items[0];
    assert.ok(box.x > WORLD.minX && box.x < WORLD.minX + WORLD.width);
    assert.ok(box.y > WORLD.minY && box.y < WORLD.minY + WORLD.height);
    if (!roll) {
      assert.ok(box.x < 0 && box.y < 0);
    } else {
      assert.ok(box.x > 3200 && box.y > 2400);
    }
  }
});
