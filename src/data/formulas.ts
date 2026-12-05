export const FORMULA_RULES = {
  damage: { label: "Damage", min: 4, max: 40, initial: "14" },
  speed: { label: "Attacks per second", min: 0.5, max: 4, initial: "1 / 0.65" },
  range: { label: "Range", min: 80, max: 240, initial: "162" },
} as const;
export type Attribute = keyof typeof FORMULA_RULES;
export type FormulaConfig = Record<Attribute, string>;
export const DEFAULT_FORMULAS: FormulaConfig = Object.fromEntries(
  Object.entries(FORMULA_RULES).map(([key, rule]) => [key, rule.initial]),
) as FormulaConfig;
export const FORMULA_BALANCE = {
  damageBaseline: 14,
  speedBaseline: 1 / 0.65,
  rangeBaseline: 162,
  tradeoffExponent: 0.5,
};
