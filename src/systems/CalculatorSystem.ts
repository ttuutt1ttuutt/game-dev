import type { Grid } from "../entities/Digit";
import { CALCULATOR } from "../data/campaign";
import {
  addTile,
  readTile,
  tileKey,
  validateRecipe,
  type Tile,
  type Recipe,
} from "./TileSystem";
import type { GameSession } from "./GameSession";
export type CalculationMode = "merge" | "split";
export class CalculatorSystem {
  grid: Grid = [null, null, null];
  constructor(private owner: GameSession) {}
  set(index: 0 | 1 | 2, tile: Tile) {
    if (this.owner.outcome === "lost")
      throw new Error("Start a living expedition first.");
    if (
      readTile(tileKey(tile)) === null ||
      (index === 1) !== (typeof tile === "string")
    )
      throw new Error("Use a matching number or symbol slot.");
    if (typeof tile === "string") this.owner.research.validateSymbol(tile);
    this.owner.tiles.take(tile);
    const old = this.grid[index];
    if (old !== null) addTile(this.owner.tiles.bag, old);
    (this.grid as (Tile | null)[])[index] = tile;
  }
  remove(index: 0 | 1 | 2) {
    const tile = this.grid[index];
    if (tile !== null) {
      addTile(this.owner.tiles.bag, tile);
      this.grid[index] = null;
    }
  }
  move(from: 0 | 1 | 2, to: 0 | 1 | 2) {
    if (this.owner.outcome === "lost")
      throw new Error("Start a living expedition first.");
    if ((from === 1) !== (to === 1))
      throw new Error("Use a matching number or symbol slot.");
    const value = this.grid[from];
    (this.grid as (Tile | null)[])[from] = this.grid[to];
    (this.grid as (Tile | null)[])[to] = value;
  }
  preview(mode: CalculationMode, part = 1) {
    if (this.owner.outcome === "lost")
      throw new Error("Start a living expedition first.");
    const factor = this.owner.research.calculatorFactor;
    let outputs: number[], scale: number;
    if (mode === "split") {
      if (!this.owner.research.unlocked.has("split"))
        throw new Error("Research Divide a digit first.");
      const n = this.grid[0];
      if (n === null || this.grid[1] !== "−")
        throw new Error(
          "Place a number and a minus tile in the first two boxes.",
        );
      if (!Number.isInteger(part) || part < 1 || part >= n)
        throw new Error(
          "Choose two positive parts that sum to the original number.",
        );
      outputs = [n - part, part];
      scale = n * 1.15;
    } else {
      if (this.grid.some((t) => t === null))
        throw new Error("Fill number · symbol · number.");
      const recipe = this.grid as Recipe;
      this.owner.research.validateSymbol(recipe[1]);
      const result = validateRecipe(recipe);
      if (!Number.isInteger(result) || result < 1 || result > 50)
        throw new Error("The final tile must be a whole number from 1 to 50.");
      outputs = [result];
      scale = (recipe[0] + recipe[2] + result) * CALCULATOR.factor[recipe[1]];
    }
    return {
      outputs,
      energy: Math.max(1, Math.ceil((3 + scale / 6) * factor)),
      experience: Math.max(1, Math.ceil((6 + scale / 3) * factor)),
    };
  }
  execute(mode: CalculationMode, part = 1) {
    const p = this.preview(mode, part);
    if (this.owner.energy < p.energy || this.owner.experience < p.experience)
      throw new Error("Not enough Energy or experience.");
    this.owner.energy -= p.energy;
    this.owner.experience -= p.experience;
    this.grid[0] = null;
    if (mode === "merge") this.grid[2] = null;
    else this.remove(2);
    for (const value of p.outputs) addTile(this.owner.tiles.bag, value);
    return p;
  }
}
