import { SupportSystem } from "./SupportSystem";
import { CalculatorSystem } from "./CalculatorSystem";
import {
  CLASSES,
  ENEMIES,
  PROGRESSION,
  KINGDOM,
  EXPERIENCE_SHOP,
  type DigitClass,
} from "../data/campaign";
import { WORLD, type Point } from "../data/balance";
import { Digit } from "../entities/Digit";
import { CombatSystem, type CombatEvent } from "./CombatSystem";
import { WaveSystem } from "./WaveSystem";
import { ResearchSystem } from "./ResearchSystem";
import { AbilitySystem } from "./AbilitySystem";
import {
  TileSystem,
  addTile,
  tileKey,
  readTile,
  recipeText,
  validateRecipe,
  type Recipe,
  type Tile,
} from "./TileSystem";
import { LootSystem, numberRange } from "./LootSystem";
import { NAVIGATION } from "./NavigationSystem";
import {
  loadInventory,
  persistInventory,
  recoverSupplies,
  type StorageLike,
  type SaveData,
  type Supplies,
} from "./InventoryStore";
export class GameSession {
  combat = new CombatSystem();
  waves: WaveSystem;
  research = new ResearchSystem();
  ability = new AbilitySystem();
  tiles = new TileSystem();
  calculator = new CalculatorSystem(this);
  support = new SupportSystem();
  loot: LootSystem;
  energy = PROGRESSION.startingEnergy;
  experience = 0;
  selected = 1;
  paused = false;
  speed: 1 | 2 | 4 | 8 = 1;
  damageInputRank = 0;
  towerLimitRank = 0;
  bank: SaveData;
  recovered: Supplies | null = null;
  storageAvailable: boolean;
  lastPickup = "";
  pickupSerial = 0;
  constructor(
    private random: () => number = Math.random,
    private storage?: StorageLike,
    retainedBank?: SaveData,
  ) {
    this.waves = new WaveSystem(random);
    this.loot = new LootSystem(random);
    this.bank = retainedBank ?? loadInventory(storage);
    this.bank.experience ??= 0;
    this.bank.pendingTiles ??= {};
    this.storageAvailable = !!storage;
    this.research.unlock("addition");
  }
  get digit() {
    return this.combat.digits.find((d) => d.id === this.selected);
  }
  get outcome() {
    return this.combat.baseHealth <= 0 ? "lost" : "active";
  }
  get damageInputCap() {
    return (
      KINGDOM.initialDamageCap +
      this.damageInputRank * KINGDOM.damageCapStep +
      this.research.rank("math")
    );
  }
  get upgradeCost() {
    return KINGDOM.upgradeCost(this.damageInputRank);
  }
  get towerLimit() {
    return PROGRESSION.maxDigits + this.towerLimitRank * KINGDOM.towerLimitStep;
  }
  get towerLimitCost() {
    return KINGDOM.towerLimitCost(this.towerLimitRank);
  }
  upgradeTowerLimit() {
    this.editable();
    if (this.energy < this.towerLimitCost)
      throw new Error("Not enough Energy.");
    this.energy -= this.towerLimitCost;
    this.towerLimitRank++;
  }
  get canWithdraw() {
    return (
      this.outcome === "active" &&
      !this.waves.active &&
      this.waves.index >= 4 &&
      (this.waves.index + 1) % 5 === 0
    );
  }
  depositTile(tile: Tile) {
    this.editable();
    if (readTile(tileKey(tile)) === null) throw new Error("Unknown tile.");
    this.tiles.take(tile);
    addTile((this.bank.pendingTiles ??= {}), tile);
    this.save();
  }
  withdrawTile(tile: Tile) {
    this.editable();
    if (!this.canWithdraw)
      throw new Error("Withdraw during the break after levels 5, 10, 15…");
    const key = tileKey(tile);
    if (readTile(key) === null || !(this.bank.tiles[key] > 0))
      throw new Error("That saved tile is locked or unavailable.");
    if (--this.bank.tiles[key] === 0) delete this.bank.tiles[key];
    addTile(this.tiles.bag, tile);
    this.save();
  }
  private unlockDeposits() {
    for (const [key, count] of Object.entries(this.bank.pendingTiles ?? {}))
      this.bank.tiles[key] = (this.bank.tiles[key] ?? 0) + count;
    this.bank.pendingTiles = {};
    this.save();
  }
  private editable() {
    if (this.outcome === "lost")
      throw new Error("Resurrect or start a new expedition.");
  }
  canPlace(p: Point, ignore?: Digit) {
    return (
      NAVIGATION.valid(p, 27, true) &&
      Math.hypot(p.x - WORLD.center.x, p.y - WORLD.center.y) >=
        WORLD.homeRadius + 36 &&
      this.combat.digits.every(
        (d) =>
          d === ignore ||
          (Math.hypot(d.x - p.x, d.y - p.y) >= WORLD.towerSpacing &&
            Math.hypot(
              (d.destination?.x ?? d.x) - p.x,
              (d.destination?.y ?? d.y) - p.y,
            ) >= WORLD.towerSpacing),
      )
    );
  }
  moveDigit(d: Digit, p: Point) {
    this.editable();
    if (!this.combat.digits.includes(d) || !this.canPlace(p, d))
      throw new Error(
        "Choose clear ground, away from obstacles and other units.",
      );
    d.setDestination(p);
  }
  deploy(kind: DigitClass, p: Point) {
    this.editable();
    if (this.combat.digits.length >= this.towerLimit)
      throw new Error(
        `Team limit: ${this.towerLimit} units. Upgrade at the kingdom.`,
      );
    if (!this.canPlace(p))
      throw new Error(
        "Choose clear ground away from obstacles and the kingdom.",
      );
    if (this.energy < CLASSES[kind].cost) throw new Error("Not enough Energy.");
    const d = new Digit(
      kind,
      p,
      Math.max(0, ...this.combat.digits.map((d) => d.id)) + 1,
    );
    d.inputCap = this.damageInputCap;
    this.energy -= CLASSES[kind].cost;
    this.combat.digits.push(d);
    this.selected = d.id;
    return d;
  }
  upgradeDamageInput() {
    this.editable();
    if (this.energy < this.upgradeCost) throw new Error("Not enough Energy.");
    this.energy -= this.upgradeCost;
    this.damageInputRank++;
    for (const d of this.combat.digits) d.inputCap = this.damageInputCap;
  }
  private selectedUnit() {
    this.editable();
    const d = this.digit;
    if (!d) throw new Error("Select a living tower.");
    if (d.kind === "collector" || d.kind === "healer")
      throw new Error(
        "Support units heal and gather loot; they do not deal damage.",
      );
    return d;
  }
  setGridSlot(index: 0 | 1 | 2, tile: Tile) {
    const d = this.selectedUnit();
    if (
      readTile(tileKey(tile)) === null ||
      (index === 1 && typeof tile !== "string") ||
      (index !== 1 && typeof tile !== "number")
    )
      throw new Error("Use number · symbol · number slots.");
    if (typeof tile === "string") this.research.validateSymbol(tile);
    this.tiles.take(tile);
    const previous = d.grid[index];
    if (previous !== null) addTile(this.tiles.bag, previous);
    if (index === 1) d.grid[1] = tile as import("./TileSystem").SymbolTile;
    else d.grid[index] = tile as number;
  }
  returnGridTile(index: 0 | 1 | 2) {
    const d = this.selectedUnit(),
      tile = d.grid[index];
    if (tile !== null) {
      addTile(this.tiles.bag, tile);
      d.grid[index] = null;
    }
  }
  moveGridTile(from: 0 | 1 | 2, to: 0 | 1 | 2) {
    const d = this.selectedUnit();
    if (from === to) return;
    if ((from === 1) !== (to === 1))
      throw new Error("Numbers and symbols need their matching slots.");
    const old = d.grid[from];
    (d.grid as (Tile | null)[])[from] = d.grid[to];
    (d.grid as (Tile | null)[])[to] = old;
  }
  gridError(d = this.digit) {
    if (!d) return "Select a tower.";
    if (d.grid.some((t) => t === null)) return "";
    try {
      const n = validateRecipe(d.grid as Recipe);
      return n < 0
        ? "Damage addition cannot be negative."
        : n > this.damageInputCap
          ? `Damage input limit is ${this.damageInputCap}. Upgrade it at the kingdom.`
          : "";
    } catch (e) {
      return (e as Error).message;
    }
  }
  numberCost(value: number) {
    return Math.max(
      1,
      EXPERIENCE_SHOP.numberCost(value) - this.research.rank("discount"),
    );
  }
  discover(id: string) {
    this.editable();
    this.research.unlock(id);
    for (const d of this.combat.digits) d.inputCap = this.damageInputCap;
  }
  buyTile(tile: Tile) {
    this.editable();
    if (readTile(tileKey(tile)) === null) throw new Error("Unknown tile.");
    const max = numberRange(Math.max(1, this.waves.index + 1)).max;
    if (typeof tile === "number" && tile > max)
      throw new Error("Reach a higher level to buy this number.");
    const cost =
      typeof tile === "number"
        ? this.numberCost(tile)
        : EXPERIENCE_SHOP.symbolCost(tile);
    if (this.experience < cost) throw new Error("Not enough experience.");
    this.experience -= cost;
    addTile(this.tiles.bag, tile);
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
    if (!this.waves.active) throw new Error("Start a wave first.");
    this.ability.activate();
  }
  packSupplies() {
    this.editable();
    if (!this.canWithdraw)
      throw new Error("Withdraw during the break after levels 5, 10, 15…");
    for (const [key, count] of Object.entries(this.bank.tiles)) {
      this.tiles.bag[key] = (this.tiles.bag[key] ?? 0) + count;
    }
    this.bank.tiles = {};
    this.save();
  }
  private claim(s: Supplies) {
    for (const [key, n] of Object.entries(s.tiles))
      this.tiles.bag[key] = (this.tiles.bag[key] ?? 0) + n;
    this.energy += s.energy;
    this.experience += s.experience ?? 0;
    this.research.points += s.researchPoints;
  }
  claimRecovery(s: Supplies) {
    const actual: Supplies = {
      tiles: {},
      energy: Math.min(s.energy, this.bank.energy),
      experience: Math.min(s.experience ?? 0, this.bank.experience ?? 0),
      researchPoints: 0,
    };
    this.bank.energy -= actual.energy;
    this.bank.experience -= actual.experience;
    this.bank.researchPoints -= actual.researchPoints;
    this.claim(actual);
    this.save();
  }
  private save() {
    this.storageAvailable = persistInventory(this.bank, this.storage);
  }
  private recover() {
    if (this.recovered) return;
    this.recovered = recoverSupplies({}, this.energy, 0, this.experience);
    this.bank.energy += this.recovered.energy;
    this.bank.experience =
      (this.bank.experience ?? 0) + this.recovered.experience;
    this.bank.researchPoints += this.recovered.researchPoints;
    this.bank.bestLevel = Math.max(this.bank.bestLevel, this.waves.index + 1);
    this.save();
  }
  resurrect() {
    this.combat.baseHealth = 0;
    this.recover();
    for (const d of this.combat.digits) d.health = 0;
    this.combat.digits = [];
    this.combat.projectiles = [];
    return this.recovered!;
  }
  private collect(): CombatEvent[] {
    const events: CombatEvent[] = [];
    for (let i = this.loot.items.length - 1; i >= 0; i--) {
      const item = this.loot.items[i],
        d = this.combat.digits.find(
          (d) =>
            d.alive && Math.hypot(d.x - item.x, d.y - item.y) <= d.pickupRadius,
        );
      if (!d) continue;
      this.loot.items.splice(i, 1);
      let collectedAmount = 0;
      if (item.kind === "experience") {
        const extra =
          d.kind === "collector" &&
          this.research.collectorChance > 0 &&
          this.random() < this.research.collectorChance
            ? 3
            : 0;
        collectedAmount = item.amount + extra;
        this.experience += collectedAmount;
        this.lastPickup = `+${collectedAmount} experience${extra ? " (windfall +3)" : ""}`;
      } else if (item.kind === "tile") {
        addTile(this.tiles.bag, item.tile);
        this.lastPickup = `+${item.tile} tile`;
      } else {
        const contents = this.loot.starter();
        for (const tile of [...contents.numbers, ...contents.symbols])
          addTile(this.tiles.bag, tile);
        this.experience += contents.experience;
        this.lastPickup =
          "Starter package opened · 10 numbers + 5 symbols + 40 XP";
      }
      events.push({
        type: "pickup",
        x: item.x,
        y: item.y,
        amount: collectedAmount,
        drop: item.kind === "tile" ? item.tile : undefined,
      });
      this.pickupSerial++;
    }
    return events;
  }
  update(dt: number): CombatEvent[] {
    if (this.outcome === "lost") {
      this.recover();
      return [];
    }
    if (this.paused) return [];
    this.ability.update(dt);
    this.combat.enemies.push(...this.waves.update(dt));
    this.combat.formationRank = this.research.formationRank;
    for (const d of this.combat.digits) d.inputCap = this.damageInputCap;
    const events = this.combat.update(dt, this.ability.haste);
    events.push(...this.support.update(dt, this.combat));
    for (const e of events) {
      if (e.type === "defeat" && e.enemy) {
        this.energy += ENEMIES[e.enemy.kind].reward;
        const level = Math.max(1, this.waves.index + 1);
        if (e.enemy.isBoss) this.loot.bossDrops(e, level);
        else this.loot.drops(e, level);
        if (
          this.research.unlocked.has("extraExperience") &&
          this.random() < 0.1
        )
          this.loot.experience({ x: e.x - 12, y: e.y + 10 }, 1);
      }
      if (e.type === "tower-defeat" && e.digit) {
        for (const tile of e.digit.grid)
          if (tile !== null) this.loot.tile(e.digit, tile);
        e.digit.grid = [null, null, null];
      }
    }
    events.push(...this.collect());
    if (this.combat.baseHealth <= 0) this.recover();
    else if (this.waves.allSpawned && !this.combat.enemies.length) {
      this.energy += this.waves.current.energy;
      this.research.points += this.waves.current.research;
      events.push(...this.support.endWave(this.combat));
      this.waves.complete();
      if ((this.waves.index + 1) % 5 === 0) this.unlockDeposits();
      this.combat.projectiles = [];
    }
    return events;
  }
}
