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
  bossDrops(point: Point, level: number) {
    // Guaranteed physical rewards, collected by moving a tower into range.
    for (let i = 0; i < 5; i++) {
      const angle = (i * Math.PI * 2) / 5;
      this.experience(
        {
          x: point.x + Math.cos(angle) * 32,
          y: point.y + Math.sin(angle) * 32,
        },
        20 + level * 2,
      );
    }
    const range = numberRange(level);
    for (let i = 0; i < 3; i++)
      this.tile(
        { x: point.x - 24 + i * 24, y: point.y + 16 },
        range.min + Math.floor(this.random() * (range.max - range.min + 1)),
      );
    const symbols: SymbolTile[] = ["+", "−", "×", "÷", "^"];
    for (let i = 0; i < 2; i++)
      this.tile(
        { x: point.x - 14 + i * 28, y: point.y - 16 },
        symbols[Math.floor(this.random() * symbols.length)],
      );
  }
  starter() {
    // A complete small-number set guarantees a useful opening regardless of RNG.
    const numbers = [1, 2, 3, 4, 5, 6, 7];
    for (let i = 0; i < 3; i++) numbers.push(1 + Math.floor(this.random() * 7));
    const symbols: SymbolTile[] = ["+", "+", "+", "+", "−"];
    return { numbers, symbols, experience: 40 };
  }
}
