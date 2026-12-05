import { DIGIT_POSITION, type Point } from "../data/balance";
import { CLASSES, type DigitClass } from "../data/campaign";
import { NAVIGATION, followRoute } from "../systems/NavigationSystem";
import { validateRecipe, type Tile } from "../systems/TileSystem";
export type Grid = [
  number | null,
  import("../systems/TileSystem").SymbolTile | null,
  number | null,
];
export class Digit {
  x: number;
  y: number;
  health: number;
  destination: Point | null = null;
  route: Point[] = [];
  cooldown = 0;
  grid: Grid = [null, null, null];
  inputCap = 40;
  constructor(
    public kind: DigitClass = "balanced",
    position: Point = { ...DIGIT_POSITION },
    public id = 1,
  ) {
    this.x = position.x;
    this.y = position.y;
    this.health = this.maxHealth;
  }
  get alive() {
    return this.health > 0;
  }
  get maxHealth() {
    return CLASSES[this.kind].health;
  }
  get range() {
    return CLASSES[this.kind].range;
  }
  get attackInterval() {
    return CLASSES[this.kind].interval;
  }
  get speed() {
    return CLASSES[this.kind].speed;
  }
  get pickupRadius() {
    return CLASSES[this.kind].pickup;
  }
  get result(): number | null {
    if (this.grid.some((t) => t === null)) return null;
    try {
      const v = validateRecipe(
        this.grid as [
          number,
          import("../systems/TileSystem").SymbolTile,
          number,
        ],
      );
      return v >= 0 && v <= this.inputCap ? v : null;
    } catch {
      return null;
    }
  }
  get damage() {
    return this.kind === "collector"
      ? 0
      : CLASSES[this.kind].damage + (this.result ?? 0);
  }
  setDestination(point: Point) {
    const route = NAVIGATION.findPath(this, point, 27, true);
    if (!route.length) throw new Error("No clear route to that location.");
    this.destination = { ...point };
    this.route = route;
  }
  move(dt: number) {
    if (!this.destination) return;
    followRoute(this, this.route, this.speed * dt, this.destination);
    if (
      Math.hypot(this.x - this.destination.x, this.y - this.destination.y) <
      0.01
    ) {
      this.destination = null;
      this.route = [];
    }
  }
}
