import {
  FORMULA_RULES,
  FORMULA_BALANCE,
  type Attribute,
  type FormulaConfig,
} from "../data/formulas";

/** Bounded arithmetic grammar. No identifiers, function calls, or executable code. */
export function evaluateExpression(expression: string): number {
  if (!expression.trim()) throw new Error("Add a number to begin.");
  if (expression.length > 120)
    throw new Error("Keep formulas under 120 characters.");
  const source = expression
    .replaceAll("×", "*")
    .replaceAll("÷", "/")
    .replaceAll("−", "-");
  const tokens = source.match(/(?:\d+(?:\.\d*)?|\.\d+)|[()+*/-]|\S/g) ?? [];
  if (tokens.length > 40) throw new Error("Use at most 40 formula tokens.");
  let position = 0;
  const checked = (value: number) => {
    if (!Number.isFinite(value) || Math.abs(value) > 1e9)
      throw new Error("Formula result is too large.");
    return value;
  };
  function primary(): number {
    const token = tokens[position++];
    if (token === "+" || token === "-")
      return checked((token === "-" ? -1 : 1) * primary());
    if (token === "(") {
      const value = sum();
      if (tokens[position++] !== ")")
        throw new Error("Close every opening parenthesis.");
      return value;
    }
    if (!token || !/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(token))
      throw new Error("Expected a number or opening parenthesis.");
    return checked(Number(token));
  }
  function product(): number {
    let value = primary();
    while (tokens[position] === "*" || tokens[position] === "/") {
      const operator = tokens[position++];
      const right = primary();
      if (operator === "/" && right === 0)
        throw new Error("Cannot divide by zero.");
      value = checked(operator === "*" ? value * right : value / right);
    }
    return value;
  }
  function sum(): number {
    let value = product();
    while (tokens[position] === "+" || tokens[position] === "-") {
      const operator = tokens[position++];
      const right = product();
      value = checked(operator === "+" ? value + right : value - right);
    }
    return value;
  }
  const result = sum();
  if (position !== tokens.length)
    throw new Error(
      "Add an operator between numbers; only + − × ÷ and parentheses are supported.",
    );
  return result;
}
export interface FormulaPreview {
  results: Record<Attribute, number>;
  damage: number;
  attackInterval: number;
  range: number;
}
export function previewFormulas(config: FormulaConfig): FormulaPreview {
  const results = {} as Record<Attribute, number>;
  for (const attribute of Object.keys(FORMULA_RULES) as Attribute[]) {
    const rule = FORMULA_RULES[attribute];
    try {
      const value = evaluateExpression(config[attribute]);
      if (value < rule.min || value > rule.max)
        throw new Error(`Result must be between ${rule.min} and ${rule.max}.`);
      results[attribute] = value;
    } catch (error) {
      throw new Error(`${rule.label}: ${(error as Error).message}`);
    }
  }
  const b = FORMULA_BALANCE;
  return {
    results,
    damage:
      results.damage /
      ((results.speed / b.speedBaseline) ** b.tradeoffExponent *
        (results.range / b.rangeBaseline) ** b.tradeoffExponent),
    attackInterval:
      (results.damage / b.damageBaseline) ** b.tradeoffExponent / results.speed,
    range: results.range,
  };
}
