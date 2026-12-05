import { LOOT } from "../data/campaign";
import type { FormulaConfig } from "../data/formulas";
import { evaluateExpression } from "./FormulaSystem";
export type SymbolTile = "+" | "−" | "×" | "÷" | "^";
export type Tile = number | SymbolTile;
export type TileBag = Record<string, number>;
export type Recipe = readonly [number, SymbolTile, number];
export const NUMBER_TILES: readonly number[] = Array.from(
  { length: 50 },
  (_, i) => i + 1,
);
export const SYMBOL_TILES: SymbolTile[] = ["+", "−", "×", "÷", "^"];
export const tileKey = (tile: Tile) =>
  typeof tile === "number" ? `n:${tile}` : `s:${tile}`;
export function readTile(key: string): Tile | null {
  if (key.startsWith("n:")) {
    const n = Number(key.slice(2));
    return key === `n:${n}` &&
      NUMBER_TILES.includes(n as (typeof NUMBER_TILES)[number])
      ? n
      : null;
  }
  const symbol = key.slice(2) as SymbolTile;
  return key.startsWith("s:") && SYMBOL_TILES.includes(symbol) ? symbol : null;
}
export const tileCount = (bag: TileBag) =>
  Object.values(bag).reduce((a, b) => a + b, 0);
export const recipeText = (recipe: Recipe) => recipe.join(" ");
export function validateRecipe(recipe: Recipe) {
  if (
    recipe.length !== 3 ||
    typeof recipe[0] !== "number" ||
    typeof recipe[2] !== "number" ||
    !NUMBER_TILES.includes(recipe[0] as (typeof NUMBER_TILES)[number]) ||
    !NUMBER_TILES.includes(recipe[2] as (typeof NUMBER_TILES)[number]) ||
    !SYMBOL_TILES.includes(recipe[1])
  )
    throw new Error("Use exactly number · symbol · number tiles.");
  return evaluateExpression(recipeText(recipe), true);
}
export function addTile(bag: TileBag, tile: Tile, amount = 1) {
  const key = tileKey(tile);
  bag[key] = (bag[key] ?? 0) + amount;
}
export function needs(recipe: Recipe): TileBag {
  const bag: TileBag = {};
  for (const tile of recipe) addTile(bag, tile);
  return bag;
}
export class TileSystem {
  bag: TileBag = {};
  constructor(private random: () => number = Math.random) {}
  drop(): Tile | null {
    if (this.random() >= LOOT.dropChance) return null;
    const symbols = this.random() < LOOT.symbolChance;
    const pool: readonly Tile[] = symbols ? SYMBOL_TILES : NUMBER_TILES;
    const tile =
      pool[Math.min(pool.length - 1, Math.floor(this.random() * pool.length))];
    addTile(this.bag, tile);
    return tile;
  }
  available(recipe: Recipe) {
    return Object.entries(needs(recipe)).every(
      ([key, n]) => (this.bag[key] ?? 0) >= n,
    );
  }
  consume(recipe: Recipe) {
    validateRecipe(recipe);
    if (!this.available(recipe))
      throw new Error("Not enough tiles. Equal numbers need two copies.");
    for (const tile of [recipe[0], recipe[2]]) {
      const key = tileKey(tile);
      this.bag[key]--;
      if (this.bag[key] === 0) delete this.bag[key];
    }
  }
}
export function buildConfig(recipe: Recipe): FormulaConfig {
  const power = validateRecipe(recipe);
  if (power < 1 || power > 50)
    throw new Error("Build power must be between 1 and 50.");
  return {
    damage: String(4 + 0.72 * power),
    speed: String(3.6 / (1 + power / 10)),
    range: String(100 + 2.8 * power),
  };
}
