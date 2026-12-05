import { WORLD, type Point } from "../data/balance";
import { LOOT } from "../data/campaign";
import type { Tile, SymbolTile } from "./TileSystem";
export type BoxContents = {
  numbers: number[];
  symbols: SymbolTile[];
  experience: number;
};
export type Loot =
  | { id: number; x: number; y: number; kind: "experience"; amount: number }
  | {
      id: number;
      x: number;
      y: number;
      kind: "tile";
      tile: Tile;
      availableIn?: number;
    }
  | { id: number; x: number; y: number; kind: "package" }
  | {
      id: number;
      x: number;
      y: number;
      kind: "lootbox";
      contents: BoxContents;
    };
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
  update(dt: number) {
    for (const item of this.items)
      if (item.kind === "tile" && item.availableIn)
        item.availableIn = Math.max(0, item.availableIn - dt);
  }
  tile(point: Point, tile: Tile, availableIn = 0) {
    this.items.push({
      id: this.next++,
      x: point.x,
      y: point.y,
      kind: "tile",
      tile,
      availableIn,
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
  drops(point: Point, level: number, symbols: SymbolTile[] = ["+", "−"]) {
    const rolls = Math.min(5, 2 + Math.floor((level - 1) / 8));
    for (let i = 0; i < rolls; i++)
      if (this.random() < LOOT.experienceChance) {
        const roll = this.random(),
          amount =
            (roll < 0.6 ? 1 : roll < 0.9 ? 2 : 5) +
            Math.floor((level - 1) / 10);
        this.experience(
          {
            x: point.x + Math.cos(i * 2.4) * 14,
            y: point.y + Math.sin(i * 2.4) * 14,
          },
          amount,
        );
      }
    if (this.random() < LOOT.numberChance) {
      const band = numberRange(level);
      this.tile(
        { x: point.x + 12, y: point.y + 8 },
        band.min + Math.floor(this.random() * (band.max - band.min + 1)),
      );
    }
    if (this.random() < LOOT.symbolChance)
      this.tile(
        { x: point.x - 12, y: point.y + 8 },
        symbols[Math.floor(this.random() * symbols.length)] ?? "+",
      );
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
  waveBox(level: number, symbols: SymbolTile[], valid: (p: Point) => boolean) {
    if (this.random() >= 0.25) return false;
    let point: Point | undefined;
    for (let i = 0; i < 80; i++) {
      const p = {
        x: 80 + this.random() * (WORLD.width - 160),
        y: 80 + this.random() * (WORLD.height - 160),
      };
      if (valid(p)) {
        point = p;
        break;
      }
    }
    if (!point)
      for (let x = 100; x < WORLD.width - 100 && !point; x += 100)
        for (let y = 100; y < WORLD.height - 100; y += 100)
          if (valid({ x, y })) {
            point = { x, y };
            break;
          }
    if (!point) return false;
    const band = numberRange(level),
      contents: BoxContents = {
        numbers: [],
        symbols: [],
        experience: 10 + level * 3,
      };
    for (let i = 0; i < Math.min(20, 3 + Math.floor(level / 3)); i++)
      contents.numbers.push(
        band.min + Math.floor(this.random() * (band.max - band.min + 1)),
      );
    for (let i = 0; i < Math.min(8, 1 + Math.floor(level / 5)); i++)
      contents.symbols.push(
        symbols[Math.floor(this.random() * symbols.length)] ?? "+",
      );
    this.items.push({ id: this.next++, ...point, kind: "lootbox", contents });
    return true;
  }
  starter() {
    // A complete small-number set guarantees a useful opening regardless of RNG.
    const numbers = [1, 2, 3, 4, 5, 6, 7];
    for (let i = 0; i < 3; i++) numbers.push(1 + Math.floor(this.random() * 7));
    const symbols: SymbolTile[] = ["+", "+", "+", "+", "−"];
    return { numbers, symbols, experience: 40 };
  }
}
