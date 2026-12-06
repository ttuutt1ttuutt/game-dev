import { WORLD, type Point } from "../data/balance";
import { LOOT, RESEARCH_GEMS } from "../data/campaign";
import type { Tile, SymbolTile } from "./TileSystem";
export type BoxContents = {
  numbers: number[];
  symbols: SymbolTile[];
  experience: number;
};
export type Loot =
  | {
      id: number;
      x: number;
      y: number;
      kind: "experience";
      amount: number;
      age?: number;
    }
  | {
      id: number;
      x: number;
      y: number;
      kind: "tile";
      tile: Tile;
      availableIn?: number;
    }
  | { id: number; x: number; y: number; kind: "research"; amount: number }
  | { id: number; x: number; y: number; kind: "package" }
  | {
      id: number;
      x: number;
      y: number;
      kind: "lootbox";
      contents: BoxContents;
    };
export const XP_DENOMINATIONS = [
  3, 5, 7, 10, 15, 25, 30, 50, 100, 200, 300,
] as const;
export function numberRange(_level: number) {
  return { min: 1, max: 10 };
}
export class LootSystem {
  items: Loot[] = [
    { id: 1, x: WORLD.center.x - 180, y: WORLD.center.y, kind: "package" },
  ];
  private next = 2;
  constructor(private random: () => number = Math.random) {}
  update(dt: number) {
    for (const item of this.items) {
      if (item.kind === "experience") {
        item.age = (item.age ?? 0) + dt;
        item.amount = Math.round(item.amount);
      }
      if (item.kind === "tile" && item.availableIn)
        item.availableIn = Math.max(0, item.availableIn - dt);
    }
    const visited = new Set<number>();
    const old = this.items.filter(
      (i): i is Extract<Loot, { kind: "experience" }> =>
        i.kind === "experience" && (i.age ?? 0) >= 5,
    );
    for (const seed of old) {
      if (visited.has(seed.id)) continue;
      const cluster = old.filter(
        (i) =>
          !visited.has(i.id) && Math.hypot(i.x - seed.x, i.y - seed.y) <= 110,
      );
      for (const i of cluster) visited.add(i.id);
      if (cluster.length < 2) continue;
      const sum = cluster.reduce((total, i) => total + i.amount, 0),
        amounts: number[] = [];
      let remainder = sum;
      for (const value of [...XP_DENOMINATIONS].reverse())
        while (remainder >= value) {
          amounts.push(value);
          remainder -= value;
        }
      if (remainder) amounts.push(remainder);
      if (
        amounts.length >= cluster.length &&
        Math.max(...amounts) <= Math.max(...cluster.map((i) => i.amount))
      )
        continue;
      const x = cluster.reduce((v, i) => v + i.x * i.amount, 0) / sum,
        y = cluster.reduce((v, i) => v + i.y * i.amount, 0) / sum;
      const ids = new Set(cluster.map((i) => i.id));
      this.items = this.items.filter((i) => !ids.has(i.id));
      amounts.forEach((amount, i) =>
        this.experience(
          { x: x + (i % 3) * 14, y: y + Math.floor(i / 3) * 14 },
          amount,
        ),
      );
    }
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
  researchGem(point: Point, amount: number) {
    this.items.push({ id: this.next++, ...point, kind: "research", amount });
  }
  experience(point: Point, amount: number) {
    const received = Math.round(amount);
    if (received <= 0) return;
    this.items.push({
      id: this.next++,
      x: point.x,
      y: point.y,
      kind: "experience",
      amount: received,
      age: 0,
    });
  }
  drops(
    point: Point,
    level: number,
    _symbols: SymbolTile[] = ["+", "−"],
    waveLevel = level,
  ) {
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
    if (this.random() < LOOT.numberChance)
      this.tile({ x: point.x + 12, y: point.y + 8 }, this.enemyNumber());
    this.symbolDrop(point, waveLevel);
    if (this.random() < RESEARCH_GEMS.chance) {
      const amount = level >= 21 ? 1 + Math.floor(this.random() * 2) : 1;
      if (amount) this.researchGem(point, amount);
    }
  }
  private enemyNumber() {
    const rare = this.random() < LOOT.uncommonNumberChance;
    return (rare ? 6 : 1) + Math.floor(this.random() * 5);
  }
  private symbolDrop(point: Point, waveLevel: number) {
    if (this.random() < LOOT.symbolChance)
      this.tile(
        { x: point.x - 12, y: point.y + 8 },
        this.random() < 0.5 ? "+" : "−",
      );
    if (waveLevel >= 20 && this.random() < LOOT.advancedSymbolChance)
      this.tile(
        { x: point.x + 12, y: point.y - 12 },
        this.random() < 0.5 ? "×" : "÷",
      );
  }
  bossDrops(point: Point, level: number, waveLevel = level) {
    this.researchGem(
      { x: point.x + 40, y: point.y },
      1 + Math.floor(this.random() * 2),
    );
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
    for (let i = 0; i < 3; i++)
      this.tile(
        { x: point.x - 24 + i * 24, y: point.y + 16 },
        this.enemyNumber(),
      );
    this.symbolDrop(point, waveLevel);
  }
  waveBox(level: number, symbols: SymbolTile[], valid: (p: Point) => boolean) {
    if (this.random() >= 0.25) return false;
    let point: Point | undefined;
    for (let i = 0; i < 80; i++) {
      const p = {
        x: WORLD.minX + 80 + this.random() * (WORLD.width - 160),
        y: WORLD.minY + 80 + this.random() * (WORLD.height - 160),
      };
      if (valid(p)) {
        point = p;
        break;
      }
    }
    if (!point)
      for (
        let x = WORLD.minX + 100;
        x < WORLD.minX + WORLD.width - 100 && !point;
        x += 100
      )
        for (
          let y = WORLD.minY + 100;
          y < WORLD.minY + WORLD.height - 100;
          y += 100
        )
          if (valid({ x, y })) {
            point = { x, y };
            break;
          }
    if (!point) return false;
    const contents: BoxContents = {
      numbers: [],
      symbols: [],
      experience: 10 + level * 3,
    };
    for (let i = 0; i < Math.min(20, 3 + Math.floor(level / 3)); i++)
      contents.numbers.push(this.enemyNumber());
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
