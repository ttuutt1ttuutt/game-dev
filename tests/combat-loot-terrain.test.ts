import { test } from "node:test";
import assert from "node:assert/strict";
import { GameSession } from "../src/systems/GameSession";
import { CombatSystem } from "../src/systems/CombatSystem";
import { Digit } from "../src/entities/Digit";
import { Enemy } from "../src/entities/Enemy";
import { NUMBER_BOXES } from "../src/data/campaign";
import { OBSTACLES, WATERS, WORLD } from "../src/data/balance";
import { tileCount } from "../src/systems/TileSystem";

test("Lumberjack cleaves nearby enemies in a 90-degree forward cone, sparing rear and distant units", () => {
  const c = new CombatSystem(),
    d = new Digit("lumberjack", { x: 1400, y: 1200 });
  const front = new Enemy("basic", { x: 1450, y: 1200 }),
    side = new Enemy("basic", { x: 1440, y: 1225 }),
    rear = new Enemy("basic", { x: 1350, y: 1200 }),
    far = new Enemy("basic", { x: 1500, y: 1200 });
  c.digits = [d];
  c.enemies = [front, side, rear, far];
  c.update(0);
  assert.equal(front.health, front.maxHealth - 4);
  assert.equal(side.health, side.maxHealth - 4);
  assert.equal(rear.health, rear.maxHealth);
  assert.equal(far.health, far.maxHealth);
});
test("ranged enemies pursue support from a distance; melee enemies only aggro at contact or after being hit", () => {
  for (const kind of ["basic", "spitter"] as const) {
    const c = new CombatSystem(),
      d = new Digit("collector", { x: 1400, y: 1200 });
    const e = new Enemy(kind, { x: 1300, y: 1200 });
    c.digits = [d];
    c.enemies = [e];
    c.update(0.1);
    assert.equal(d.health, d.maxHealth);
    if (kind === "spitter") {
      assert.equal(c.enemyProjectiles.length, 1);
      c.update(0.5);
      assert.ok(d.health < d.maxHealth);
    }
  }
  const c = new CombatSystem(),
    d = new Digit("healer", { x: 1400, y: 1200 }),
    e = new Enemy("basic", { x: 1375, y: 1200 });
  c.digits = [d];
  c.enemies = [e];
  c.update(0);
  assert.ok(d.health < d.maxHealth);
});
test("each number box rolls its promised range, charges once, rejects invalid/poor purchases and can award any symbol", () => {
  for (const box of NUMBER_BOXES)
    for (const high of [false, true]) {
      const draws = [high ? 0.999 : 0, 0, 0.999];
      let i = 0;
      const g = new GameSession(() => draws[i++] ?? 0.9);
      g.experience = 3000;
      const prize = g.buyNumberBox(box.tier);
      assert.equal(prize.number, high ? box.max : box.min);
      assert.equal(prize.symbol, "^");
      assert.equal(g.experience, 3000 - box.cost);
      assert.equal(tileCount(g.tiles.bag), 2);
    }
  const g = new GameSession();
  g.experience = 14;
  assert.throws(() => g.buyNumberBox(1));
  assert.throws(() => g.buyNumberBox(5));
  assert.throws(() => g.buyTile(1));
  assert.equal(g.experience, 14);
  assert.equal(tileCount(g.tiles.bag), 0);
});
test("tiered bonus-symbol odds are exactly 0.4, 0.6, 0.8 and 1 percent", () => {
  for (const box of NUMBER_BOXES) {
    let count = 0;
    for (let k = 0; k < 1000; k++) {
      const rolls = [0.5, k / 1000, 0.5];
      let i = 0;
      const g = new GameSession(() => rolls[i++] ?? 0.5);
      g.experience = 3000;
      if (g.buyNumberBox(box.tier).symbol) count++;
    }
    assert.equal(count, Math.round(box.symbolChance * 1000));
  }
});
test("combined research unlocks division and multiplication, splitting is free, and minus slow replaces the split discovery", () => {
  const g = new GameSession();
  assert.ok(g.research.unlocked.has("split"));
  assert.throws(() => g.research.validateSymbol("÷"));
  g.research.points = 10;
  g.discover("multiplication");
  g.research.validateSymbol("×");
  g.research.validateSymbol("÷");
  assert.ok(g.research.visibleNodes().some((n) => n.id === "minusSlow"));
  assert.ok(
    !g.research
      .visibleNodes()
      .some((n) => n.id === "split" || n.id === "division"),
  );
});
test("division shares base plus first digit exactly across n bullets, including fractional packets", () => {
  for (const n of [1, 3, 50]) {
    const c = new CombatSystem(),
      d = c.digit;
    d.grid = [10, "÷", n];
    const e = new Enemy("basic", { x: d.x - 100, y: d.y });
    e.health = 1000;
    c.enemies = [e];
    c.update(0);
    assert.equal(c.projectiles.length, n);
    assert.equal(d.damage, 15);
    assert.ok(
      Math.abs(c.projectiles.reduce((s, p) => s + p.damage, 0) - 15) < 1e-9,
    );
    for (const p of c.projectiles) {
      p.x = e.x;
      p.y = e.y;
    }
    d.cooldown = 100;
    c.update(0);
    assert.ok(Math.abs(e.health - 985) < 1e-8);
  }
});
test("division distributes over multiple targets and clamps the first digit at the class cap", () => {
  const c = new CombatSystem(),
    d = c.digit;
  d.grid = [12, "÷", 4];
  const a = new Enemy("basic", { x: d.x - 100, y: d.y }),
    b = new Enemy("basic", { x: d.x - 110, y: d.y });
  c.enemies = [a, b];
  c.update(0);
  assert.equal(new Set(c.projectiles.map((p) => p.target)).size, 2);
  d.grid = [50, "÷", 50];
  assert.equal(d.result, 1);
  assert.equal(d.volleySize, 50);
  assert.equal(d.damage, d.damageCap + 5);
});
test("minus hits stack to 5 × n%, survive shooter death, expire after four seconds and do not increase damage", () => {
  const g = new GameSession();
  g.research.points = 10;
  g.discover("multiplication");
  g.discover("minusSlow");
  const d = g.digit!;
  d.grid = [8, "−", 3];
  assert.equal(d.damage, 10);
  const e = new Enemy("basic", { x: d.x - 110, y: d.y });
  e.health = 1000;
  g.combat.enemies = [e];
  g.combat.update(0);
  assert.ok(g.combat.projectiles[0].slowOnHit);
  d.health = 0;
  for (let i = 0; i < 6; i++)
    g.combat.projectiles.push({
      x: e.x,
      y: e.y,
      target: e,
      damage: 1,
      source: d,
      slowOnHit: true,
    });
  g.combat.update(0);
  assert.equal(e.minusSlow, 0.15);
  g.combat.update(0);
  assert.equal(e.slowMultiplier, 0.85);
  g.combat.projectiles = [];
  g.combat.update(4);
  assert.equal(e.minusSlow, 0);
  assert.equal(e.slowMultiplier, 1);
});
test("all three equipped tiles scatter on death once and cannot be instantly recollected", () => {
  const g = new GameSession(),
    d = g.digit!;
  d.grid = [7, "+", 7];
  d.health = 0;
  g.update(0);
  const drops = g.loot.items.filter((i) => i.kind === "tile");
  assert.equal(drops.length, 3);
  assert.equal(new Set(drops.map((i) => `${i.x},${i.y}`)).size, 3);
  assert.deepEqual(d.grid, [null, null, null]);
  g.update(0);
  assert.equal(g.loot.items.filter((i) => i.kind === "tile").length, 3);
});
test("muzzle follows hover height and rectangle reaches the body", () => {
  const d = new Digit();
  d.aim = Math.PI / 2;
  const resting = d.muzzles()[0];
  d.destination = { x: d.x + 100, y: d.y };
  const hovering = d.muzzles()[0];
  assert.equal(resting.y - hovering.y, 5);
  assert.equal(Math.hypot(hovering.x - d.x, hovering.y - d.hoverY), 38);
});
test("successful wave-box spawns produce a distinct notification serial exactly once", () => {
  const g = new GameSession(() => 0.1);
  g.startWave();
  assert.equal(g.supplySerial, 1);
  assert.match(g.supplyNotice, /Supply box dropped at/);
  g.update(0);
  assert.equal(g.supplySerial, 1);
  const none = new GameSession(() => 0.9);
  none.startWave();
  assert.equal(none.supplySerial, 0);
});
test("water and smaller tree footprints block paths, while clicking obstacles chooses a clear side", () => {
  const g = new GameSession();
  assert.ok(WATERS.length > 0);
  assert.ok(
    OBSTACLES.filter((o) => o.kind === "tree").length <
      (100 * WORLD.width * WORLD.height) / (3200 * 2400),
  );
  for (const w of WATERS) assert.equal(g.navigation.valid(w, 24, true), false);
  const rock = OBSTACLES.find((o) => o.kind === "rock")!;
  g.moveDigit(g.digit!, rock);
  assert.ok(g.digit!.destination);
  assert.ok(g.navigation.valid(g.digit!.destination!, 24, true));
  assert.ok(
    Math.hypot(
      g.digit!.destination!.x - rock.x,
      g.digit!.destination!.y - rock.y,
    ) >
      rock.radius + 24,
  );
});
