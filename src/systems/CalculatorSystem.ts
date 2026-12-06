import { CALCULATOR } from "../data/campaign";
import { evaluateExpression } from "./FormulaSystem";
import {
  addTile,
  readTile,
  tileKey,
  type Tile,
  type SymbolTile,
} from "./TileSystem";
import type { GameSession } from "./GameSession";
export type CalculationMode = "merge" | "split" | "salvage";
export type CalcIndex = 0 | 1 | 2 | 3 | 4;
export type CalculatorGrid = [
  number | null,
  SymbolTile | null,
  number | null,
  SymbolTile | null,
  number | null,
];
export class CalculatorSystem {
  grid: CalculatorGrid = [null, null, null, null, null];
  constructor(private owner: GameSession) {}
  private editable() {
    if (this.owner.outcome === "lost")
      throw new Error("Restore a living wave first.");
  }
  set(index: CalcIndex, tile: Tile) {
    this.editable();
    if (
      !Number.isInteger(index) ||
      index < 0 ||
      index > 4 ||
      readTile(tileKey(tile)) === null ||
      Boolean(index % 2) !== (typeof tile === "string")
    )
      throw new Error("Use a matching number or symbol slot.");
    if (typeof tile === "string") this.owner.research.validateSymbol(tile);
    this.owner.tiles.take(tile);
    const old = this.grid[index];
    if (old != null) addTile(this.owner.tiles.bag, old);
    (this.grid as (Tile | null)[])[index] = tile;
  }
  remove(index: CalcIndex) {
    this.editable();
    const tile = this.grid[index];
    if (tile != null) {
      addTile(this.owner.tiles.bag, tile);
      this.grid[index] = null;
    }
  }
  move(from: CalcIndex, to: CalcIndex) {
    this.editable();
    if (from < 0 || to < 0 || from > 4 || to > 4 || from % 2 !== to % 2)
      throw new Error("Use matching slots.");
    const grid = this.grid as (Tile | null)[],
      old = grid[from];
    grid[from] = grid[to];
    grid[to] = old;
  }
  preview(mode: CalculationMode, part = 1) {
    this.editable();
    const factor = this.owner.research.calculatorFactor;
    let outputs: number[] = [],
      scale = 0,
      reward = 0;
    if (mode === "salvage") {
      const n = this.grid[0];
      if (!n)
        throw new Error("Place a number in the first slot to salvage it.");
      reward = n * 2;
    } else if (mode === "split") {
      const n = this.grid[0];
      if (n == null || this.grid[1] !== "−")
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
      const count = this.grid[3] != null || this.grid[4] != null ? 5 : 3,
        tiles = this.grid.slice(0, count);
      if (tiles.length < count || tiles.some((t) => t == null))
        throw new Error(
          "Fill number · symbol · number; use both extra slots for a longer expression.",
        );
      for (const tile of tiles)
        if (typeof tile === "string") this.owner.research.validateSymbol(tile);
      const result = evaluateExpression(tiles.join(" "), true);
      if (!Number.isInteger(result) || result < 1 || result > 50)
        throw new Error("The final tile must be a whole number from 1 to 50.");
      outputs = [result];
      scale =
        (tiles.reduce<number>(
          (s, t) => s + (typeof t === "number" ? t : 0),
          0,
        ) +
          result) *
        tiles.reduce<number>(
          (s, t) => s * (typeof t === "string" ? CALCULATOR.factor[t] : 1),
          1,
        );
    }
    return {
      outputs,
      energy:
        mode === "salvage"
          ? 0
          : Math.max(1, Math.ceil((3 + scale / 6) * factor)),
      experience:
        mode === "salvage"
          ? 0
          : 2 * Math.max(1, Math.ceil((6 + scale / 3) * factor)),
      reward,
      energyReward: this.owner.energyAward(reward * 2),
      experienceReward: Math.round(reward * 2),
    };
  }
  execute(mode: CalculationMode, part = 1) {
    const p = this.preview(mode, part);
    if (this.owner.energy < p.energy || this.owner.experience < p.experience)
      throw new Error("Not enough Energy or experience.");
    this.owner.energy -= p.energy;
    this.owner.experience -= p.experience;
    this.grid[0] = null;
    if (mode === "salvage") {
      this.owner.gainEnergy(p.reward * 2);
      this.owner.gainExperience(p.experienceReward);
    } else if (mode === "merge") {
      this.grid[2] = null;
      this.grid[4] = null;
    } else for (const index of [2, 3, 4] as const) this.remove(index);
    for (const value of p.outputs) addTile(this.owner.tiles.bag, value);
    return p;
  }
}
