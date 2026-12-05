import {
  CLASSES,
  ENEMIES,
  PROGRESSION,
  SITES,
  WAVES,
  type DigitClass,
} from "../data/campaign";
import type { FormulaConfig } from "../data/formulas";
import { Digit, type Specialization } from "../entities/Digit";
import { CombatSystem, type CombatEvent } from "./CombatSystem";
import { WaveSystem } from "./WaveSystem";
import { ResearchSystem } from "./ResearchSystem";
import { AbilitySystem } from "./AbilitySystem";
export class GameSession {
  combat = new CombatSystem();
  waves = new WaveSystem();
  research = new ResearchSystem();
  ability = new AbilitySystem();
  energy = PROGRESSION.startingEnergy;
  selected = 1;
  paused = false;
  speed: 1 | 2 = 1;
  get digit() {
    return this.combat.digits.find((d) => d.site === this.selected);
  }
  get outcome() {
    return this.combat.baseHealth <= 0
      ? "lost"
      : this.waves.index === WAVES.length - 1 && !this.waves.active
        ? "won"
        : "active";
  }
  private editable() {
    if (this.outcome !== "active")
      throw new Error("Restart to begin a new expedition.");
  }
  deploy(kind: DigitClass) {
    this.editable();
    if (!SITES[this.selected] || this.digit)
      throw new Error("Select an empty deployment site.");
    const cost = CLASSES[kind].cost;
    if (this.energy < cost) throw new Error("Not enough Energy.");
    const d = new Digit(kind, SITES[this.selected], this.selected);
    this.energy -= cost;
    this.combat.digits.push(d);
    return d;
  }
  upgrade() {
    this.editable();
    const d = this.digit;
    if (!d) throw new Error("Select a Digit.");
    if (d.rank >= PROGRESSION.maxRank)
      throw new Error("Maximum upgrade rank reached.");
    if (this.energy < d.upgradeCost) throw new Error("Not enough Energy.");
    this.energy -= d.upgradeCost;
    d.rank++;
    d.recalculate();
  }
  specialize(choice: Specialization) {
    this.editable();
    const d = this.digit;
    if (!d || d.level < 2 || d.specialization)
      throw new Error(
        "Specialisation requires level 2 and may be chosen once.",
      );
    if (this.energy < PROGRESSION.specializationCost)
      throw new Error("Not enough Energy.");
    this.energy -= PROGRESSION.specializationCost;
    d.specialization = choice;
    d.recalculate();
  }
  setFormulas(config: FormulaConfig) {
    this.editable();
    const d = this.digit;
    if (!d) throw new Error("Select a Digit.");
    this.research.validate(config);
    d.applyFormulas(config, this.research.unlocked.has("exponents"));
  }
  startWave() {
    this.editable();
    this.waves.start();
  }
  surge() {
    this.editable();
    if (!this.waves.active) throw new Error("Start a wave before using Surge.");
    this.ability.activate();
  }
  update(dt: number): CombatEvent[] {
    if (this.paused || this.outcome !== "active") return [];
    this.ability.update(dt);
    this.combat.enemies.push(...this.waves.update(dt));
    const events = this.combat.update(dt, this.ability.haste);
    for (const e of events)
      if (e.type === "defeat" && e.enemy)
        this.energy += ENEMIES[e.enemy.kind].reward;
    if (
      this.combat.baseHealth > 0 &&
      this.waves.allSpawned &&
      !this.combat.enemies.length
    ) {
      this.waves.active = false;
      this.combat.projectiles = [];
      this.energy += this.waves.current.energy;
      this.research.points += this.waves.current.research;
    }
    return events;
  }
}
