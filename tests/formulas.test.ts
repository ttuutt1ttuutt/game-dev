import { test } from "node:test";
import assert from "node:assert/strict";
import { evaluateExpression as evaluate } from "../src/systems/FormulaSystem";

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

test("bounded powers follow precedence and reject unsupported exponents", () => {
  assert.equal(evaluate("2 ^ 2 ^ 2", true), 16);
  assert.equal(evaluate("-2 ^ 2", true), -4);
  for (const input of ["2 ^ -1", "2 ^ 5", "17 ^ 2", "2 ^ .5"])
    assert.throws(() => evaluate(input, true));
});
