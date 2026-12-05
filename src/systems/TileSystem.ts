import { evaluateExpression } from "./FormulaSystem";
export type SymbolTile = "+" | "−" | "×" | "÷" | "^";
export type Tile = number | SymbolTile;
export type TileBag = Record<string, number>;
export type Recipe = readonly [number, SymbolTile, number];
export const NUMBER_TILES = Array.from({ length: 50 }, (_, i) => i + 1);
export const SYMBOL_TILES: SymbolTile[] = ["+", "−", "×", "÷", "^"];
export const tileKey = (tile: Tile) =>
  typeof tile === "number" ? `n:${tile}` : `s:${tile}`;
export function readTile(key: string): Tile | null {
  if (key.startsWith("n:")) {
    const n = Number(key.slice(2));
    return key === `n:${n}` && NUMBER_TILES.includes(n) ? n : null;
  }
  const s = key.slice(2) as SymbolTile;
  return key.startsWith("s:") && SYMBOL_TILES.includes(s) ? s : null;
}
export const tileCount = (bag: TileBag) =>
  Object.values(bag).reduce((a, b) => a + b, 0);
export const recipeText = (r: Recipe) => r.join(" ");
export function validateRecipe(r: Recipe) {
  if (
    r.length !== 3 ||
    !NUMBER_TILES.includes(r[0]) ||
    typeof r[0] !== "number" ||
    !NUMBER_TILES.includes(r[2]) ||
    typeof r[2] !== "number" ||
    !SYMBOL_TILES.includes(r[1])
  )
    throw new Error("Use number · symbol · number.");
  return evaluateExpression(recipeText(r), true);
}
export function addTile(bag: TileBag, tile: Tile, amount = 1) {
  const key = tileKey(tile);
  bag[key] = (bag[key] ?? 0) + amount;
}
export class TileSystem {
  bag: TileBag = {};
  take(tile: Tile) {
    const key = tileKey(tile);
    if (!(this.bag[key] > 0)) throw new Error("That tile is not available.");
    if (--this.bag[key] === 0) delete this.bag[key];
  }
}
