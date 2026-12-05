import { WORLD, type Point } from "../data/balance";
import { LOOT } from "../data/campaign";
import type { Tile, SymbolTile } from "./TileSystem";
export type Loot =
  | { id: number; x: number; y: number; kind: "experience"; amount: number }
  | { id: number; x: number; y: number; kind: "tile"; tile: Tile }
  | { id: number; x: number; y: number; kind: "package" };
export function numberRange(level: number) {
  return {
    min: Math.min(50, 1 + Math.floor((level - 1) * 1.5)),
    max: Math.min(50, 4 + level * 4),
  };
}
export class LootSystem {
  items: Loot[] = [
    { id: 1, x: WORLD.center.x - 180, y: WORLD.center.y, kind: "package" },
  ];
  private next = 2;
  constructor(private random: () => number = Math.random) {}
  tile(point: Point, tile: Tile) {
    this.items.push({
      id: this.next++,
      x: point.x,
      y: point.y,
      kind: "tile",
      tile,
    });
  }
  experience(point: Point, amount: number) {
    this.items.push({
      id: this.next++,
      x: point.x,
      y: point.y,
      kind: "experience",
      amount,
    });
  }
  drops(point: Point, level: number) {
    if (this.random() < LOOT.experienceChance) {
      const roll = this.random();
      this.items.push({
        id: this.next++,
        x: point.x,
        y: point.y,
        kind: "experience",
        amount: roll < 0.7 ? 1 : roll < 0.95 ? 2 : 5,
      });
    }
    if (this.random() < LOOT.numberChance) {
      const range = numberRange(level);
      this.tile(
        { x: point.x + 12, y: point.y + 8 },
        range.min + Math.floor(this.random() * (range.max - range.min + 1)),
      );
    }
  }
  starter() {
    const symbols: SymbolTile[] = ["+", "−", "×", "÷"];
    for (let i = symbols.length - 1; i > 0; i--) {
      const j = Math.floor(this.random() * (i + 1));
      [symbols[i], symbols[j]] = [symbols[j], symbols[i]];
    }
    return { numbers: [2, 3, 5, 7, 10], symbols: symbols.slice(0, 3) };
  }
}
