import type { Attribute, FormulaConfig } from "../data/formulas";
import { evaluateExpression } from "./FormulaSystem";
export type SymbolTile = "+" | "−" | "×" | "÷" | "^";
export type Tile = number | SymbolTile;
export type TileBag = Record<string, number>;
export type Recipe = readonly [number, SymbolTile, number];
export const NUMBER_TILES = [
  0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 16, 20, 40, 80, 120, 160,
] as const;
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
export function recipeConfig(
  formulas: FormulaConfig,
  attribute: Attribute,
  recipe: Recipe,
) {
  validateRecipe(recipe);
  return { ...formulas, [attribute]: recipeText(recipe) };
}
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
  constructor(private random: () => number = Math.random) {
    for (const tile of [
      1,
      1,
      2,
      2,
      3,
      4,
      5,
      7,
      7,
      8,
      10,
      20,
      40,
      80,
      80,
      160,
      "+",
      "+",
      "−",
      "×",
      "÷",
    ] as Tile[])
      addTile(this.bag, tile);
  }
  drop(): Tile | null {
    if (this.random() >= 0.65) return null;
    const symbols = this.random() < 0.28;
    const pool: readonly Tile[] = symbols ? SYMBOL_TILES : NUMBER_TILES;
    const tile =
      pool[Math.min(pool.length - 1, Math.floor(this.random() * pool.length))];
    addTile(this.bag, tile);
    return tile;
  }
  available(recipe: Recipe, previous?: Recipe) {
    const owned = { ...this.bag };
    if (previous) for (const tile of previous) addTile(owned, tile);
    return Object.entries(needs(recipe)).every(
      ([key, n]) => (owned[key] ?? 0) >= n,
    );
  }
  equip(recipe: Recipe, previous?: Recipe) {
    validateRecipe(recipe);
    if (!this.available(recipe, previous))
      throw new Error(
        "You do not own enough of these tiles. Each box needs its own tile.",
      );
    if (previous) for (const tile of previous) addTile(this.bag, tile);
    for (const [key, n] of Object.entries(needs(recipe))) this.bag[key] -= n;
  }
}
