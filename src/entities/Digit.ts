import { DIGIT_POSITION, WORLD, type Point } from "../data/balance";
import { DEFAULT_FORMULAS, type FormulaConfig } from "../data/formulas";
import { CLASSES, PROGRESSION, type DigitClass } from "../data/campaign";
import { previewFormulas, type FormulaPreview } from "../systems/FormulaSystem";
export type Specialization = "precision" | "reach";
export class Digit {
  destination: Point | null = null;
  held = false;
  health: number;
  buildPower: number | null = null;
  get maxHealth() {
    return CLASSES[this.kind].health;
  }
  get alive() {
    return this.health > 0;
  }
  x: number;
  y: number;
  damage = 14;
  range = 162;
  attackInterval = 0.65;
  cooldown = 0;
  formulas = { ...DEFAULT_FORMULAS };
  level = 1;
  xp = 0;
  rank = 0;
  specialization: Specialization | null = null;
  constructor(
    public kind: DigitClass = "balanced",
    position = { ...DIGIT_POSITION },
    public id = 1,
  ) {
    this.health = this.maxHealth;
    this.x = position.x;
    this.y = position.y;
    this.recalculate();
  }
  move(dt: number) {
    if (!this.destination || this.held) return;
    const dx = this.destination.x - this.x,
      dy = this.destination.y - this.y,
      distance = Math.hypot(dx, dy),
      step = WORLD.towerSpeed * dt;
    if (distance <= step) {
      this.x = this.destination.x;
      this.y = this.destination.y;
      this.destination = null;
    } else {
      this.x += (dx / distance) * step;
      this.y += (dy / distance) * step;
    }
  }
  get xpNeeded() {
    return 3 + this.level * 2;
  }
  get upgradeCost() {
    return PROGRESSION.upgradeBase + this.rank * PROGRESSION.upgradeStep;
  }
  preview(
    config: FormulaConfig,
    rank = this.rank,
    specialization = this.specialization,
  ): FormulaPreview {
    const p = previewFormulas(config, true),
      c = CLASSES[this.kind];
    return {
      ...p,
      damage:
        p.damage *
        c.damage *
        (1 +
          (this.level - 1) * PROGRESSION.levelDamage +
          rank * PROGRESSION.rankDamage) *
        (specialization === "precision"
          ? 1.4
          : specialization === "reach"
            ? 0.85
            : 1),
      attackInterval:
        ((p.attackInterval * c.interval) /
          (1 + (this.level - 1) * PROGRESSION.levelHaste)) *
        (specialization === "precision" ? 1.2 : 1),
      range: p.range * c.range * (specialization === "reach" ? 1.25 : 1),
    };
  }
  applyFormulas(config: FormulaConfig, exponents = false) {
    previewFormulas(config, exponents);
    const copy = { ...config };
    this.setStats(this.preview(copy));
    this.formulas = copy;
  }
  recalculate() {
    this.setStats(this.preview(this.formulas));
  }
  private setStats(p: FormulaPreview) {
    this.cooldown *= p.attackInterval / this.attackInterval;
    this.damage = p.damage;
    this.range = p.range;
    this.attackInterval = p.attackInterval;
  }
  gainXp(amount: number) {
    this.xp += amount;
    while (this.level < PROGRESSION.maxLevel && this.xp >= this.xpNeeded) {
      this.xp -= this.xpNeeded;
      this.level++;
    }
    if (this.level === PROGRESSION.maxLevel) this.xp = 0;
    this.recalculate();
  }
}
