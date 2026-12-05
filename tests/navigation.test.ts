import { test } from "node:test";
import assert from "node:assert/strict";
import { NavigationSystem, NAVIGATION } from "../src/systems/NavigationSystem";
import { WORLD } from "../src/data/balance";
import { Digit } from "../src/entities/Digit";
test("pathfinding detours around a blocking obstacle and every path segment is safe", () => {
  const nav = new NavigationSystem([{ x: 200, y: 150, radius: 48 }], 400, 300),
    start = { x: 50, y: 150 },
    goal = { x: 350, y: 150 },
    path = nav.findPath(start, goal, 18);
  assert.ok(path.length > 1);
  let previous = start;
  for (const point of path) {
    assert.ok(nav.clear(previous, point, 18));
    previous = point;
  }
  assert.deepEqual(path.at(-1), goal);
});
test("blocked destinations are rejected instead of moving through a tree", () => {
  const nav = new NavigationSystem([{ x: 200, y: 150, radius: 48 }], 400, 300);
  assert.deepEqual(nav.findPath({ x: 50, y: 150 }, { x: 200, y: 150 }, 18), []);
});
test("tower routes avoid the kingdom and finish at their requested location", () => {
  const d = new Digit(),
    goal = { x: WORLD.center.x + 150, y: WORLD.center.y };
  d.setDestination(goal);
  let previous = { x: d.x, y: d.y };
  for (const p of d.route) {
    assert.ok(NAVIGATION.clear(previous, p, 27, true));
    previous = p;
  }
  for (let i = 0; i < 1000 && d.destination; i++) {
    d.move(1 / 60);
    assert.ok(
      Math.hypot(d.x - WORLD.center.x, d.y - WORLD.center.y) >
        WORLD.homeRadius + 26,
    );
  }
  assert.equal(d.destination, null);
  assert.ok(Math.hypot(d.x - goal.x, d.y - goal.y) < 0.01);
});
test("all tested forest-edge boss spawn points can navigate to the kingdom", () => {
  for (let i = 0; i < 16; i++) {
    const angle = (i * Math.PI) / 8,
      p = {
        x: WORLD.center.x + Math.cos(angle) * 650,
        y: WORLD.center.y + Math.sin(angle) * 650,
      };
    if (NAVIGATION.valid(p, 47))
      assert.ok(
        NAVIGATION.findPath(p, WORLD.center, 47).length > 0,
        `angle ${i}`,
      );
  }
});
