import { DIGIT_POSITION, type Point } from "../data/balance";
import { CLASSES, DAMAGE_CAPS, type DigitClass } from "../data/campaign";
import { NAVIGATION, followRoute } from "../systems/NavigationSystem";
import { validateRecipe, type Tile } from "../systems/TileSystem";
export type Grid = [
  number | null,
  import("../systems/TileSystem").SymbolTile | null,
  number | null,
];
export class Digit {
  navigation = NAVIGATION;
  x: number;
  y: number;
  health: number;
  destination: Point | null = null;
  route: Point[] = [];
  cooldown = 0;
  aim = 0;
  renderAim = 0;
  visualTime = 0;
  swingClock = 0;
  animate(dt: number) {
    this.visualTime += dt;
    const delta = Math.atan2(
      Math.sin(this.aim - this.renderAim),
      Math.cos(this.aim - this.renderAim),
    );
    this.renderAim += delta * (1 - Math.exp(-14 * dt));
    this.swingClock = Math.max(0, this.swingClock - dt);
  }
  swing() {
    this.swingClock = 0.36;
  }
  get weaponAngle() {
    if (!this.swingClock) return this.renderAim;
    const p = 1 - this.swingClock / 0.36;
    const sweep =
      p < 2 / 3
        ? -0.9 + 1.8 * (0.5 - 0.5 * Math.cos(p * 1.5 * Math.PI))
        : 0.9 * (1 - (p - 2 / 3) * 3);
    return this.renderAim + sweep;
  }
  get bulletRadius() {
    return this.kind === "heavy" ? 4 : 2.5;
  }
  barrelCount = 1;
  bonusHealth = 0;
  lumberjackDamage = 0;
  lumberjackMastery = false;
  get damageMultiplier() {
    return this.lumberjackMastery && this.health < this.maxHealth * 0.3
      ? 1.5
      : 1;
  }
  get treeDamage() {
    return (4 + this.lumberjackDamage) * this.damageMultiplier;
  }
  get minusSlowAmount() {
    return this.slowsOnHit ? this.grid[2]! / 100 : 0;
  }
  minusSlowEnabled = false;
  formationDamage = 0;
  formationRate = 0;
  formationActive = false;
  grid: Grid = [null, null, null];
  capBonus = 0;
  get damageCap() {
    return DAMAGE_CAPS[this.kind] + this.capBonus;
  }
  get inputCap() {
    return this.damageCap;
  }
  set inputCap(value: number) {
    this.capBonus = value - DAMAGE_CAPS[this.kind];
  }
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
    return CLASSES[this.kind].health + this.bonusHealth;
  }
  get range() {
    return CLASSES[this.kind].range;
  }
  get attackInterval() {
    return 1 / (1 / CLASSES[this.kind].interval + this.formationRate);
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
      const [a, op, b] = this.grid as [number, string, number];
      const v =
        op === "+"
          ? a + b
          : op === "−"
            ? a - b
            : op === "×"
              ? a * b
              : op === "÷"
                ? b === 0
                  ? NaN
                  : a / b
                : op === "^"
                  ? a ** b
                  : NaN;
      return Number.isFinite(v) && v >= 0 ? Math.min(v, this.damageCap) : null;
    } catch {
      return null;
    }
  }
  get dividesBullets() {
    return (
      this.result !== null &&
      this.grid[1] === "÷" &&
      !["ice", "lumberjack", "collector", "healer"].includes(this.kind)
    );
  }
  get volleySize() {
    return this.dividesBullets ? this.grid[2]! : 1;
  }
  get slowsOnHit() {
    return (
      this.minusSlowEnabled && this.grid[1] === "−" && this.result !== null
    );
  }
  get damage() {
    return this.kind === "collector" || this.kind === "healer"
      ? 0
      : (CLASSES[this.kind].damage +
          this.lumberjackDamage +
          this.formationDamage +
          (this.dividesBullets
            ? Math.min(this.damageCap, this.grid[0]!)
            : (this.result ?? 0))) *
          this.damageMultiplier;
  }
  get hoverY() {
    return (
      this.y - (this.destination ? 5 + Math.sin(this.visualTime * 8) * 1.5 : 0)
    );
  }
  muzzles(angle = this.renderAim) {
    const forward = { x: Math.cos(angle), y: Math.sin(angle) },
      side = { x: -forward.y, y: forward.x };
    return Array.from(
      { length: Math.max(1, Math.min(4, Math.floor(this.barrelCount))) },
      (_, i) => {
        const offset = (i - (this.barrelCount - 1) / 2) * 9;
        return {
          x: this.x + forward.x * 38 + side.x * offset,
          y: this.hoverY + forward.y * 38 + side.y * offset,
        };
      },
    );
  }
  setDestination(point: Point) {
    const route = this.navigation.findPath(this, point, 24, true);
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
