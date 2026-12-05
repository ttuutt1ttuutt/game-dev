/** Bounded arithmetic grammar. No identifiers, function calls, or executable code. */
export function evaluateExpression(
  expression: string,
  exponents = false,
): number {
  if (!expression.trim()) throw new Error("Add a number to begin.");
  if (expression.length > 120)
    throw new Error("Keep formulas under 120 characters.");
  const source = expression
    .replaceAll("×", "*")
    .replaceAll("÷", "/")
    .replaceAll("−", "-");
  const tokens = source.match(/(?:\d+(?:\.\d*)?|\.\d+)|[()+*/^-]|\S/g) ?? [];
  if (tokens.length > 40) throw new Error("Use at most 40 formula tokens.");
  let position = 0;
  const checked = (value: number) => {
    if (!Number.isFinite(value) || Math.abs(value) > 1e9)
      throw new Error("Formula result is too large.");
    return value;
  };
  function primary(): number {
    const token = tokens[position++];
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
  function power(): number {
    const base = primary();
    if (tokens[position] !== "^") return base;
    if (!exponents) throw new Error("Research Exponents first.");
    position++;
    const exponent = unary();
    if (
      !Number.isInteger(exponent) ||
      exponent < 0 ||
      exponent > 4 ||
      Math.abs(base) > 16
    )
      throw new Error(
        "Exponents require a base from −16 to 16 and an integer power from 0 to 4.",
      );
    return checked(base ** exponent);
  }
  function unary(): number {
    if (tokens[position] === "+" || tokens[position] === "-") {
      const op = tokens[position++];
      return checked((op === "-" ? -1 : 1) * unary());
    }
    return power();
  }
  function product(): number {
    let value = unary();
    while (tokens[position] === "*" || tokens[position] === "/") {
      const operator = tokens[position++];
      const right = unary();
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
