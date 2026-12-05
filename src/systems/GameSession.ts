import {
  CLASSES,
  ENEMIES,
  PROGRESSION,
  type DigitClass,
} from "../data/campaign";
import { WORLD, type Point } from "../data/balance";
import type { Attribute } from "../data/formulas";
import { Digit, type Specialization } from "../entities/Digit";
import { CombatSystem, type CombatEvent } from "./CombatSystem";
import { WaveSystem } from "./WaveSystem";
import { ResearchSystem } from "./ResearchSystem";
import { AbilitySystem } from "./AbilitySystem";
import {
  TileSystem,
  recipeConfig,
  addTile,
  type Recipe,
  type TileBag,
  type Tile,
} from "./TileSystem";
import {
  loadInventory,
  persistInventory,
  recoverSupplies,
  type StorageLike,
  type Supplies,
  type SaveData,
} from "./InventoryStore";
export class GameSession {
  combat = new CombatSystem();
  waves: WaveSystem;
  research = new ResearchSystem();
  ability = new AbilitySystem();
  tiles: TileSystem;
  energy = PROGRESSION.startingEnergy;
  selected = 1;
  paused = false;
  speed: 1 | 2 = 1;
  bank;
  recovered: Supplies | null = null;
  storageAvailable: boolean;
  lastDrop: Tile | null = null;
  dropSerial = 0;
  constructor(
    random: () => number = Math.random,
    private storage?: StorageLike,
    retainedBank?: SaveData,
  ) {
    this.waves = new WaveSystem(random);
    this.tiles = new TileSystem(random);
    this.bank = retainedBank ?? loadInventory(storage);
    this.storageAvailable = !!storage;
    this.research.unlock("addition");
  }
  get digit() {
    return this.combat.digits.find((d) => d.id === this.selected);
  }
  get outcome() {
    return this.combat.baseHealth <= 0 ? "lost" : "active";
  }
  private editable() {
    if (this.outcome !== "active")
      throw new Error("Start a new expedition to continue.");
  }
  canPlace(point: Point, ignore?: Digit) {
    return (
      Number.isFinite(point.x) &&
      Number.isFinite(point.y) &&
      point.x >= WORLD.margin &&
      point.x <= WORLD.width - WORLD.margin &&
      point.y >= WORLD.margin &&
      point.y <= WORLD.height - WORLD.margin &&
      Math.hypot(point.x - WORLD.center.x, point.y - WORLD.center.y) >=
        WORLD.homeRadius + 40 &&
      this.combat.digits.every(
        (d) =>
          d === ignore ||
          (Math.hypot(
            (d.destination?.x ?? d.x) - point.x,
            (d.destination?.y ?? d.y) - point.y,
          ) >= WORLD.towerSpacing &&
            Math.hypot(d.x - point.x, d.y - point.y) >= WORLD.towerSpacing),
      )
    );
  }
  moveDigit(d: Digit, point: Point) {
    this.editable();
    if (!this.combat.digits.includes(d) || !this.canPlace(point, d))
      throw new Error(
        "Choose open ground away from the kingdom and other Digits.",
      );
    d.destination = { ...point };
  }
  deploy(kind: DigitClass, point: Point) {
    this.editable();
    if (this.combat.digits.length >= PROGRESSION.maxDigits)
      throw new Error("Your team is full (9 Digits).");
    if (!this.canPlace(point))
      throw new Error(
        "Choose open ground away from the kingdom and other Digits.",
      );
    const cost = CLASSES[kind].cost;
    if (this.energy < cost) throw new Error("Not enough Energy.");
    const id = Math.max(...this.combat.digits.map((d) => d.id), 0) + 1;
    const d = new Digit(kind, point, id);
    this.energy -= cost;
    this.combat.digits.push(d);
    this.selected = d.id;
    return d;
  }
  upgrade() {
    this.editable();
    const d = this.digit;
    if (!d) throw new Error("Select a Digit.");
    if (d.rank >= PROGRESSION.maxRank) throw new Error("Maximum rank reached.");
    if (this.energy < d.upgradeCost) throw new Error("Not enough Energy.");
    this.energy -= d.upgradeCost;
    d.rank++;
    d.recalculate();
  }
  specialize(choice: Specialization) {
    this.editable();
    const d = this.digit;
    if (!d || d.level < 2 || d.specialization)
      throw new Error("Reach level 2; choose one specialisation.");
    if (this.energy < 60) throw new Error("Not enough Energy.");
    this.energy -= 60;
    d.specialization = choice;
    d.recalculate();
  }
  previewRecipe(attribute: Attribute, recipe: Recipe) {
    this.editable();
    const d = this.digit;
    if (!d) throw new Error("Select a Digit.");
    const config = recipeConfig(d.formulas, attribute, recipe);
    this.research.validate(config);
    if (!this.tiles.available(recipe, d.installed[attribute]))
      throw new Error("Not enough tiles; duplicate numbers need two copies.");
    return d.preview(config);
  }
  applyRecipe(attribute: Attribute, recipe: Recipe) {
    const preview = this.previewRecipe(attribute, recipe),
      d = this.digit!;
    const config = recipeConfig(d.formulas, attribute, recipe);
    this.tiles.equip(recipe, d.installed[attribute]);
    d.applyFormulas(config, this.research.unlocked.has("exponents"));
    d.installed[attribute] = [...recipe];
    return preview;
  }
  startWave() {
    this.editable();
    this.waves.start();
  }
  continue() {
    this.editable();
    this.waves.continue();
  }
  surge() {
    this.editable();
    if (!this.waves.active) throw new Error("Surge is available during waves.");
    this.ability.activate();
  }
  packSupplies() {
    this.editable();
    if (this.waves.index !== -1)
      throw new Error("Bring saved supplies before the first wave.");
    for (const [key, n] of Object.entries(this.bank.tiles))
      this.tiles.bag[key] = (this.tiles.bag[key] ?? 0) + n;
    this.energy += this.bank.energy;
    this.research.points += this.bank.researchPoints;
    this.bank.tiles = {};
    this.bank.energy = 0;
    this.bank.researchPoints = 0;
    this.storageAvailable = persistInventory(this.bank, this.storage);
  }
  private recover() {
    if (this.recovered) return;
    const owned: TileBag = { ...this.tiles.bag };
    for (const d of this.combat.digits)
      for (const recipe of Object.values(d.installed))
        if (recipe) for (const tile of recipe) addTile(owned, tile);
    this.recovered = recoverSupplies(owned, this.energy, this.research.points);
    for (const [key, n] of Object.entries(this.recovered.tiles))
      this.bank.tiles[key] = (this.bank.tiles[key] ?? 0) + n;
    this.bank.energy += this.recovered.energy;
    this.bank.researchPoints += this.recovered.researchPoints;
    this.bank.bestLevel = Math.max(this.bank.bestLevel, this.waves.index + 1);
    this.storageAvailable = persistInventory(this.bank, this.storage);
  }
  update(dt: number): CombatEvent[] {
    if (this.outcome === "lost") {
      this.recover();
      return [];
    }
    if (this.paused) return [];
    this.ability.update(dt);
    this.combat.enemies.push(...this.waves.update(dt));
    const events = this.combat.update(dt, this.ability.haste);
    for (const e of events)
      if (e.type === "defeat" && e.enemy) {
        this.energy += ENEMIES[e.enemy.kind].reward;
        const drop = this.tiles.drop();
        if (drop !== null) {
          e.drop = drop;
          this.lastDrop = drop;
          this.dropSerial++;
        }
      }
    if (this.combat.baseHealth <= 0) this.recover();
    else if (this.waves.allSpawned && !this.combat.enemies.length) {
      this.energy += this.waves.current.energy;
      this.research.points += this.waves.current.research;
      this.waves.complete();
      this.combat.projectiles = [];
    }
    return events;
  }
}
