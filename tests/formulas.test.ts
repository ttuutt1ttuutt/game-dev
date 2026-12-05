import { test } from "node:test";
import assert from "node:assert/strict";
import {
  evaluateExpression as evaluate,
  previewFormulas,
} from "../src/systems/FormulaSystem";
import { DEFAULT_FORMULAS } from "../src/data/formulas";
import { Digit } from "../src/entities/Digit";
import { CombatSystem } from "../src/systems/CombatSystem";
import { Enemy } from "../src/entities/Enemy";

test("precedence, parentheses, left associativity, decimals and display symbols", () => {
  for (const [formula, result] of [
    ["5 × 3 + 2", 17],
    ["(5 + 3) × 2", 16],
    ["12 / 3 / 2", 2],
    ["8 - 3 - 2", 3],
    [".5 + 0.25", 0.75],
    ["−2 + 5", 3],
    ["8 ÷ 2", 4],
  ] as const)
    assert.equal(evaluate(formula), result);
});
test("reject zero division, malformed expressions, code and unsupported operators", () => {
  for (const formula of [
    "",
    "2 / 0",
    "2 / (3 - 3)",
    "1 2",
    "2 +",
    "(2 + 3",
    "2)",
    "2 ** 3",
    "2 ^ 3",
    "Math.random()",
    "alert(1)",
    "1; 2",
    "NaN",
    "Infinity",
    "1e3",
  ])
    assert.throws(() => evaluate(formula), undefined, formula);
});
test("bound parser work and numeric results", () => {
  assert.throws(() => evaluate("1".repeat(121)));
  assert.throws(() => evaluate("+ ".repeat(40) + "1"));
  assert.throws(() => evaluate("1000000000 * 2"));
});
test("defaults retain original stats and bounds reject invalid builds", () => {
  const p = previewFormulas(DEFAULT_FORMULAS);
  assert.equal(p.damage, 14);
  assert.equal(p.attackInterval, 0.65);
  assert.equal(p.range, 162);
  for (const [attribute, formula] of [
    ["damage", "0"],
    ["damage", "41"],
    ["speed", "0"],
    ["speed", "5"],
    ["range", "79"],
    ["range", "241"],
  ])
    assert.throws(() =>
      previewFormulas({ ...DEFAULT_FORMULAS, [attribute]: formula }),
    );
});
test("tradeoffs connect independent formula results to effective stats", () => {
  const damage = previewFormulas({ ...DEFAULT_FORMULAS, damage: "28" });
  assert.ok(damage.damage > 14);
  assert.ok(damage.attackInterval > 0.65);
  const speed = previewFormulas({ ...DEFAULT_FORMULAS, speed: "3" });
  assert.ok(speed.damage < 14);
  assert.ok(speed.attackInterval < 0.65);
  const range = previewFormulas({ ...DEFAULT_FORMULAS, range: "240" });
  assert.equal(range.range, 240);
  assert.ok(range.damage < 14);
});
test("applying is atomic, copies formulas, and preserves cooldown progress", () => {
  const d = new Digit();
  d.cooldown = 0.325;
  const config = { ...DEFAULT_FORMULAS, damage: "28" };
  d.applyFormulas(config);
  assert.equal(d.cooldown / d.attackInterval, 0.5);
  config.damage = "4";
  assert.equal(d.formulas.damage, "28");
  const before = { ...d, formulas: { ...d.formulas } };
  assert.throws(() => d.applyFormulas({ ...DEFAULT_FORMULAS, range: "1 / 0" }));
  assert.deepEqual({ ...d }, before);
});
test("combat uses applied interval, range and damage; airborne shots retain damage", () => {
  const c = new CombatSystem();
  c.spawnClock = 100;
  c.digit.applyFormulas({
    ...DEFAULT_FORMULAS,
    damage: "28",
    speed: "3",
    range: "240",
  });
  const e = new Enemy();
  e.x = c.digit.x + 200;
  e.y = c.digit.y;
  c.enemies = [e];
  c.update(0);
  assert.equal(c.projectiles.length, 1);
  assert.equal(c.digit.cooldown, c.digit.attackInterval);
  const damage = c.digit.damage;
  assert.equal(c.projectiles[0].damage, damage);
  c.digit.applyFormulas(DEFAULT_FORMULAS);
  assert.equal(c.projectiles[0].damage, damage);
  c.update(0.1);
  assert.equal(c.projectiles.length, 1);
});
