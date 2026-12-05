import type { FormulaConfig } from "../data/formulas";
export const DISCOVERIES = {
  addition: {
    name: "Addition",
    cost: 0,
    description:
      "Unlock +. Subtraction and division are available from the start.",
  },
  multiplication: {
    name: "Multiplication",
    cost: 2,
    description: "Unlock ×; requires Addition.",
  },
  exponents: {
    name: "Exponents",
    cost: 4,
    description:
      "Unlock ^; requires Multiplication. Base ±16, integer power 0–4.",
  },
} as const;
export type Discovery = keyof typeof DISCOVERIES;
export class ResearchSystem {
  points = 0;
  unlocked = new Set<Discovery>();
  unlock(key: Discovery) {
    const order = Object.keys(DISCOVERIES) as Discovery[],
      index = order.indexOf(key);
    if (this.unlocked.has(key)) throw new Error("Already discovered.");
    if (index > 0 && !this.unlocked.has(order[index - 1]))
      throw new Error("Complete the previous discovery first.");
    const cost = DISCOVERIES[key].cost;
    if (this.points < cost) throw new Error("Not enough Research Points.");
    this.points -= cost;
    this.unlocked.add(key);
  }
  validate(config: FormulaConfig) {
    for (const expression of Object.values(config)) {
      if (expression.includes("+") && !this.unlocked.has("addition"))
        throw new Error("Research Addition to use +.");
      if (/[×*]/.test(expression) && !this.unlocked.has("multiplication"))
        throw new Error("Research Multiplication to use ×.");
      if (expression.includes("^") && !this.unlocked.has("exponents"))
        throw new Error("Research Exponents to use ^.");
    }
  }
}
