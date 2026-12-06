import { CampSystem } from "./CampSystem";
import { cloneWaveState } from "./WaveSnapshot";
import { FrontierSystem } from "./FrontierSystem";
import { Wall } from "../entities/Wall";
import { SupportSystem } from "./SupportSystem";
import { CalculatorSystem } from "./CalculatorSystem";
import {
  CLASSES,
  DAMAGE_CAPS,
  ENERGY_BOTTLE,
  KINGDOM_HEALING,
  SYMBOL_PACKS,
  RESEARCH_GEMS,
  WALL,
  LAUNCHER,
  RICOCHET,
  NUMBER_BOXES,
  ENEMIES,
  PROGRESSION,
  KINGDOM,
  EXPERIENCE_SHOP,
  SURGE,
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
  SYMBOL_TILES,
} from "./TileSystem";
import { LootSystem } from "./LootSystem";
import { NAVIGATION, NavigationSystem } from "./NavigationSystem";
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
  frontier = new FrontierSystem();
  camps = new CampSystem();
  group = new Set<number>();
  conqueredCapacity = 0;
  navigation = NAVIGATION;
  private enemyNavigation = NAVIGATION;
  private wallCount = 0;
  private boxWave = -1;
  private checkpoint?: ReturnType<GameSession["waveState"]>;
  waveSerial = 0;
  retrySerial = 0;
  lastRetrySummary = "";
  private permanentSpent = { energy: 0, experience: 0, researchPoints: 0 };
  surgeUnlocked = false;
  energyBottleRemaining = 0;
  kingdomHealingRank = 0;
  private securedResearch = 0;
  private rewardedMilestones = new Set<number>();
  energy = PROGRESSION.startingEnergy;
  private experienceValue = 0;
  get experience() {
    return this.experienceValue;
  }
  set experience(value: number) {
    this.experienceValue = Math.round(value);
  }
  selected = 1;
  paused = false;
  supplyPointers = true;
  speed: 1 | 2 | 4 | 8 = 1;
  damageInputRank = 0;
  towerLimitRank = 0;
  bank: SaveData;
  recovered: Supplies | null = null;
  storageAvailable: boolean;
  lastPickup = "";
  pickupSerial = 0;
  supplyNotice = "";
  supplySerial = 0;
  constructor(
    private random: () => number = Math.random,
    private storage?: StorageLike,
    retainedBank?: SaveData,
  ) {
    this.waves = new WaveSystem(random);
    this.loot = new LootSystem(random);
    this.bank = retainedBank ?? loadInventory(storage);
    this.bank.energy = 0;
    this.bank.experience = 0;
    this.bank.researchPoints = 0;
    this.bank.pendingTiles ??= {};
    this.storageAvailable = !!storage;
    this.research.unlock("addition");
    this.frontier.install(this);
    this.refreshWalls();
  }
  get digit() {
    return this.combat.digits.find((d) => d.id === this.selected);
  }
  get outcome() {
    return this.combat.baseHealth <= 0 ? "lost" : "active";
  }
  get damageInputCap() {
    return (
      DAMAGE_CAPS.balanced +
      this.damageInputRank * KINGDOM.damageCapStep +
      this.research.rank("math") * 2
    );
  }
  energyAward(amount: number) {
    return (
      amount *
      0.55 *
      (this.energyBottleRemaining > 0 ? ENERGY_BOTTLE.multiplier : 1)
    );
  }
  gainEnergy(amount: number) {
    this.energy += this.energyAward(amount);
  }
  gainExperience(amount: number) {
    const received = Math.round(amount);
    this.experience += received;
    return received;
  }
  buyEnergyBottle() {
    this.editable();
    if (this.experience < ENERGY_BOTTLE.cost)
      throw new Error("Not enough experience.");
    if (this.energyBottleRemaining > 0)
      throw new Error("The Energy Bottle is already active.");
    this.experience -= ENERGY_BOTTLE.cost;
    this.permanentSpent.experience += ENERGY_BOTTLE.cost;
    this.energyBottleRemaining = ENERGY_BOTTLE.duration;
  }
  buyResearchPoint() {
    this.editable();
    if (this.experience < RESEARCH_GEMS.price)
      throw new Error("Not enough experience.");
    this.experience -= RESEARCH_GEMS.price;
    this.permanentSpent.experience += RESEARCH_GEMS.price;
    this.research.points++;
    this.securedResearch++;
  }
  buySymbolPack(tier: number) {
    this.editable();
    const pack = SYMBOL_PACKS.find((p) => p.tier === tier);
    if (!pack) throw new Error("Unknown symbol pack.");
    if (this.experience < pack.cost) throw new Error("Not enough experience.");
    const symbols: Tile[] = [];
    for (let i = 0; i < 3; i++) {
      const roll = this.random();
      const group =
        roll < pack.basic
          ? ["+", "−"]
          : roll < pack.basic + pack.advanced
            ? ["×", "÷"]
            : ["^"];
      const symbol = group[
        Math.min(group.length - 1, Math.floor(this.random() * group.length))
      ] as Tile;
      symbols.push(symbol);
    }
    this.experience -= pack.cost;
    for (const tile of symbols) addTile(this.tiles.bag, tile);
    return symbols;
  }
  get kingdomHealingCost() {
    return KINGDOM_HEALING.costs[this.kingdomHealingRank] ?? null;
  }
  upgradeKingdomHealing() {
    this.editable();
    const cost = this.kingdomHealingCost;
    if (cost === null) throw new Error("Kingdom healing is fully upgraded.");
    if (this.energy < cost) throw new Error("Not enough Energy.");
    this.energy -= cost;
    this.permanentSpent.energy += cost;
    this.kingdomHealingRank++;
    this.support.kingdomHeal =
      KINGDOM_HEALING.fractions[this.kingdomHealingRank];
  }
  get upgradeCost() {
    return KINGDOM.upgradeCost(this.damageInputRank);
  }
  get towerLimit() {
    return (
      PROGRESSION.maxDigits +
      this.towerLimitRank * KINGDOM.towerLimitStep +
      this.conqueredCapacity
    );
  }
  get towerLimitCost() {
    return KINGDOM.towerLimitCost(this.towerLimitRank);
  }
  upgradeTowerLimit() {
    this.editable();
    if (this.energy < this.towerLimitCost)
      throw new Error("Not enough Energy.");
    this.permanentSpent.energy += this.towerLimitCost;
    this.energy -= this.towerLimitCost;
    this.towerLimitRank++;
  }
  roll() {
    return this.random();
  }
  setGroup(ids: number[], toggle = false) {
    if (!toggle) this.group.clear();
    for (const id of ids)
      if (this.combat.digits.some((d) => d.id === id && d.alive)) {
        if (toggle && this.group.has(id)) this.group.delete(id);
        else this.group.add(id);
      }
  }
  moveGroup(p: Point) {
    this.editable();
    const units = this.combat.digits.filter(
      (d) => d.alive && this.group.has(d.id),
    );
    const assigned: { d: Digit; point: Point; route: Point[] }[] = [];
    for (const d of units) {
      let found = false;
      for (let ring = 0; ring < 10 && !found; ring++)
        for (let k = 0; k < Math.max(1, ring * 8); k++) {
          const a = (k * Math.PI * 2) / Math.max(1, ring * 8),
            point = {
              x: p.x + Math.cos(a) * ring * 66,
              y: p.y + Math.sin(a) * ring * 66,
            };
          if (
            !this.navigation.valid(point, 24, true) ||
            assigned.some(
              (x) => Math.hypot(x.point.x - point.x, x.point.y - point.y) < 60,
            ) ||
            this.combat.digits.some(
              (other) =>
                !this.group.has(other.id) &&
                Math.hypot(other.x - point.x, other.y - point.y) < 60,
            )
          )
            continue;
          const route = this.navigation.findPath(d, point, 24, true);
          if (!route.length) continue;
          assigned.push({ d, point, route });
          found = true;
          break;
        }
      if (!found)
        throw new Error("Not enough reachable clear ground for the group.");
    }
    for (const { d, point, route } of assigned) {
      d.destination = point;
      d.route = route;
    }
    return assigned.length;
  }
  get ricochetCost() {
    return RICOCHET.costs[this.combat.ricochetRank] ?? null;
  }
  upgradeRicochet() {
    this.editable();
    const cost = this.ricochetCost;
    if (cost === null) throw new Error("Ricochet is fully upgraded.");
    if (this.energy < cost) throw new Error("Not enough Energy.");
    this.permanentSpent.energy += cost;
    this.energy -= cost;
    this.combat.ricochetRank++;
  }
  get launcherCost() {
    return LAUNCHER.costs[this.combat.launcherRank] ?? null;
  }
  upgradeLauncher() {
    this.editable();
    const cost = this.launcherCost;
    if (cost === null) throw new Error("Both launchers are already installed.");
    if (this.energy < cost) throw new Error("Not enough Energy.");
    this.permanentSpent.energy += cost;
    this.energy -= cost;
    this.combat.launcherRank++;
  }
  buySurge() {
    this.editable();
    if (this.surgeUnlocked) throw new Error("Surge is already unlocked.");
    if (this.experience < SURGE.unlockCost)
      throw new Error("Not enough experience.");
    this.permanentSpent.experience += SURGE.unlockCost;
    this.experience -= SURGE.unlockCost;
    this.surgeUnlocked = true;
  }
  get wallTier() {
    return Math.min(3, this.research.rank("walls"));
  }
  canPlaceWall(p: Point, angle: number, tier = 0) {
    if (
      !Number.isFinite(angle) ||
      !Number.isInteger(tier) ||
      tier < 0 ||
      tier > this.wallTier
    )
      return false;
    return new Wall(p.x, p.y, angle, WALL.health[tier]).blocks.every(
      (block) =>
        this.navigation.valid(block, Wall.radius, true) &&
        this.combat.digits.every(
          (d) => Math.hypot(d.x - block.x, d.y - block.y) > Wall.radius + 30,
        ) &&
        this.combat.enemies.every(
          (e) =>
            Math.hypot(e.x - block.x, e.y - block.y) >
            Wall.radius + ENEMIES[e.kind].radius + 2,
        ) &&
        this.combat.digits.every(
          (d) =>
            !d.destination ||
            Math.hypot(d.destination.x - block.x, d.destination.y - block.y) >
              Wall.radius + 30,
        ) &&
        this.loot.items.every(
          (item) =>
            Math.hypot(item.x - block.x, item.y - block.y) > Wall.radius + 28,
        ),
    );
  }
  placeWall(p: Point, angle: number, tier = 0) {
    this.editable();
    if (!this.canPlaceWall(p, angle, tier))
      throw new Error(
        "Choose clear ground away from units, loot, obstacles and the kingdom.",
      );
    const cost = WALL.costs[tier];
    if (this.energy < cost) throw new Error("Not enough Energy.");
    const wall = new Wall(p.x, p.y, angle, WALL.health[tier]);
    this.energy -= cost;
    this.combat.walls.push(wall);
    this.syncResearch();
    this.refreshWalls();
    return wall;
  }
  private refreshWalls() {
    this.combat.walls = this.combat.walls.filter((w) => w.alive);
    this.wallCount = this.combat.walls.length;
    this.navigation = new NavigationSystem([
      ...this.frontier.obstacles,
      ...this.combat.walls.flatMap((w) => w.blocks),
    ]);
    const enemyNav = new NavigationSystem(this.frontier.obstacles);
    this.enemyNavigation = enemyNav;
    for (const e of this.combat.enemies) e.setNavigation(enemyNav);
    for (const d of this.combat.digits) {
      d.navigation = this.navigation;
      if (d.destination) {
        const route = this.navigation.findPath(d, d.destination, 24, true);
        d.route = route;
        if (!route.length) d.destination = null;
      }
    }
  }
  private waveLoot() {
    if (!this.waves.active || this.boxWave === this.waves.index) return;
    this.boxWave = this.waves.index;
    this.camps.trySpawn(this);
    const symbols = SYMBOL_TILES.filter((s) => {
      try {
        this.research.validateSymbol(s);
        return true;
      } catch {
        return false;
      }
    });
    const dropped = this.loot.waveBox(
      this.waves.index + 1,
      symbols,
      (p) =>
        this.navigation.valid(p, 35, true) &&
        this.loot.items.every((i) => Math.hypot(i.x - p.x, i.y - p.y) > 75) &&
        this.combat.digits.some(
          (d) => this.navigation.findPath(d, p, 24, true).length > 0,
        ),
    );
    if (dropped) {
      const box = this.loot.items[this.loot.items.length - 1];
      this.supplyNotice = `Supply box dropped at (${Math.round(box.x)}, ${Math.round(box.y)}) · move a tower there to collect it.`;
      this.supplySerial++;
    }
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
      this.navigation.valid(p, 24, true) &&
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
    const tree =
      d.kind === "lumberjack"
        ? this.frontier.trees.find(
            (t) =>
              t.health > 0 && Math.hypot(t.x - p.x, t.y - p.y) <= t.radius + 18,
          )
        : undefined;
    const outpost = this.frontier.outposts.find(
      (o) => !o.conquered && Math.hypot(o.x - p.x, o.y - p.y) <= 65,
    );
    const target = tree ?? outpost;
    if (target) {
      const radius = tree
        ? tree.radius + 39
        : d.kind === "lumberjack"
          ? 82
          : Math.max(95, Math.min(190, d.range * 0.85));
      const start = Math.atan2(d.y - target.y, d.x - target.x);
      let approach: Point | undefined;
      for (let i = 0; i < 24; i++) {
        const a = start + (i * Math.PI) / 12,
          q = {
            x: target.x + Math.cos(a) * radius,
            y: target.y + Math.sin(a) * radius,
          };
        if (
          this.canPlace(q, d) &&
          this.navigation.findPath(d, q, 24, true).length
        ) {
          approach = q;
          break;
        }
      }
      if (!approach) throw new Error("No clear approach to that target.");
      p = approach;
    }
    if (!target && !this.navigation.valid(p, 24, true)) {
      let nearest: Point | undefined;
      for (let ring = 1; ring <= 12 && !nearest; ring++)
        for (let k = 0; k < 32; k++) {
          const a = (k * Math.PI) / 16,
            q = {
              x: p.x + Math.cos(a) * ring * 14,
              y: p.y + Math.sin(a) * ring * 14,
            };
          if (
            this.canPlace(q, d) &&
            this.navigation.findPath(d, q, 24, true).length
          ) {
            nearest = q;
            break;
          }
        }
      if (nearest) p = nearest;
    }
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
    d.capBonus =
      this.damageInputRank * KINGDOM.damageCapStep +
      this.research.rank("math") * 2;
    d.navigation = this.navigation;
    this.energy -= CLASSES[kind].cost;
    this.combat.digits.push(d);
    if (kind === "lumberjack") this.research.lumberjackPurchases++;
    this.syncResearch();
    this.selected = d.id;
    return d;
  }
  upgradeDamageInput() {
    this.editable();
    if (this.energy < this.upgradeCost) throw new Error("Not enough Energy.");
    this.permanentSpent.energy += this.upgradeCost;
    this.energy -= this.upgradeCost;
    this.damageInputRank++;
    for (const d of this.combat.digits)
      d.capBonus =
        this.damageInputRank * KINGDOM.damageCapStep +
        this.research.rank("math") * 2;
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
      return d.result === null ? "Use a valid, non-negative equation." : "";
    } catch (e) {
      return (e as Error).message;
    }
  }
  discover(id: string) {
    this.editable();
    const points = this.research.points;
    this.research.unlock(id);
    this.permanentSpent.researchPoints += points - this.research.points;
    if (id.startsWith("walls-"))
      for (const wall of this.combat.walls)
        if (wall.alive) {
          const next = WALL.health[this.wallTier];
          const increase = Math.max(0, next - wall.maxHealth);
          wall.maxHealth += increase;
          wall.health += increase;
        }
    this.syncResearch();
    for (const d of this.combat.digits)
      d.capBonus =
        this.damageInputRank * KINGDOM.damageCapStep +
        this.research.rank("math") * 2;
  }
  private syncResearch() {
    const hp = this.research.unlocked.has("healingParadise") ? 10 : 0;
    for (const d of this.combat.digits) {
      const bonus =
        hp +
        (d.kind === "lumberjack" && this.research.unlocked.has("lumberjack-1")
          ? CLASSES.lumberjack.health * 0.25
          : 0);
      const change = bonus - d.bonusHealth;
      d.bonusHealth = bonus;
      d.lumberjackDamage =
        d.kind === "lumberjack" && this.research.unlocked.has("lumberjack-2")
          ? 2
          : 0;
      d.lumberjackMastery =
        d.kind === "lumberjack" && this.research.unlocked.has("lumberjack-3");
      if (d.alive) d.health = Math.min(d.maxHealth, d.health + change);
    }
    for (const d of this.combat.digits)
      d.minusSlowEnabled = this.research.unlocked.has("minusSlow");
    this.support.healingMultiplier =
      1 + 0.02 * Math.min(4, this.research.rank("safe"));
  }
  numberBoxCost(tier: number) {
    const box = NUMBER_BOXES.find((b) => b.tier === tier);
    if (!box) throw new Error("Unknown number lootbox tier.");
    return Math.max(2, box.cost - 4 * this.research.rank("discount"));
  }
  buyNumberBox(tier: number) {
    this.editable();
    const box = NUMBER_BOXES.find((b) => b.tier === tier);
    if (!box) throw new Error("Unknown number lootbox tier.");
    const cost = this.numberBoxCost(tier);
    if (this.experience < cost) throw new Error("Not enough experience.");
    const number =
      box.min + Math.floor(this.random() * (box.max - box.min + 1));
    const symbol =
      this.random() < box.symbolChance
        ? SYMBOL_TILES[Math.floor(this.random() * SYMBOL_TILES.length)]
        : null;
    this.experience -= cost;
    addTile(this.tiles.bag, number);
    if (symbol) addTile(this.tiles.bag, symbol);
    return { number, symbol, cost };
  }
  buyTile(_tile: Tile) {
    throw new Error("Buy a symbol pack or number lootbox instead.");
  }
  startWave() {
    this.editable();
    this.waves.start();
    this.waveLoot();
    this.captureWave();
  }
  surge() {
    this.editable();
    if (!this.surgeUnlocked)
      throw new Error(
        `Unlock Numerical Surge in the experience shop for ${SURGE.unlockCost} XP.`,
      );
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
  private waveState() {
    return {
      combat: this.combat,
      waves: this.waves,
      research: this.research,
      ability: this.ability,
      tiles: this.tiles,
      calculatorGrid: this.calculator.grid,
      support: this.support,
      kingdomHealingRank: this.kingdomHealingRank,
      energyBottleRemaining: this.energyBottleRemaining,
      loot: this.loot,
      frontier: this.frontier,
      camps: this.camps,
      conqueredCapacity: this.conqueredCapacity,
      boxWave: this.boxWave,
      surgeUnlocked: this.surgeUnlocked,
      energy: this.energy,
      experience: this.experience,
      selected: this.selected,
      damageInputRank: this.damageInputRank,
      towerLimitRank: this.towerLimitRank,
      bank: this.bank,
    };
  }
  private captureWave() {
    this.checkpoint = cloneWaveState(this.waveState());
    this.permanentSpent = { energy: 0, experience: 0, researchPoints: 0 };
    this.securedResearch = 0;
    this.waveSerial++;
  }
  get retryLevel() {
    return this.checkpoint?.waves.current.level ?? 1;
  }
  resurrect() {
    if (!this.checkpoint) {
      // Before the first wave, preserve the player's preparations as wave one's setup.
      this.combat.baseHealth = 100;
      this.waves.start();
      this.waveLoot();
      this.captureWave();
    }
    const state = cloneWaveState(this.checkpoint!);
    const retainedUpgrades = {
      damageInputRank: this.damageInputRank,
      towerLimitRank: this.towerLimitRank,
      kingdomHealingRank: this.kingdomHealingRank,
      energyBottleRemaining: this.energyBottleRemaining,
      surgeUnlocked: this.surgeUnlocked,
      research: cloneWaveState(this.research),
      launcherRank: this.combat.launcherRank,
      ricochetRank: this.combat.ricochetRank,
    };
    const retained = (
      start: number,
      current: number,
      spent: number,
      round = Math.floor,
    ) => {
      const remainingStart = Math.max(0, start - spent);
      return {
        total:
          remainingStart + round(Math.max(0, current - remainingStart) * 0.25),
        gain: round(Math.max(0, current - remainingStart) * 0.25),
      };
    };
    const energy = retained(
      state.energy,
      this.energy,
      this.permanentSpent.energy,
    );
    const experience = retained(
      state.experience,
      this.experience,
      this.permanentSpent.experience,
      Math.round,
    );
    const points = retained(
      state.research.points + this.securedResearch,
      this.research.points,
      this.permanentSpent.researchPoints,
    );
    const owned = (s: ReturnType<GameSession["waveState"]>) => {
      const bag = { ...s.tiles.bag };
      for (const source of [s.bank.tiles, s.bank.pendingTiles ?? {}])
        for (const [key, n] of Object.entries(source))
          bag[key] = (bag[key] ?? 0) + n;
      for (const grid of [
        s.calculatorGrid,
        ...s.combat.digits.map((d) => d.grid),
      ])
        for (const tile of grid) if (tile !== null) addTile(bag, tile);
      return bag;
    };
    const initialTiles = owned(state),
      currentTiles = owned(this.waveState()),
      gainedTiles: Tile[] = [];
    for (const [key, count] of Object.entries(currentTiles)) {
      const tile = readTile(key);
      if (tile !== null)
        for (let i = 0; i < Math.max(0, count - (initialTiles[key] ?? 0)); i++)
          gainedTiles.push(tile);
    }
    const keptTiles: Tile[] = [];
    const allowance = Math.min(5, Math.floor(gainedTiles.length * 0.1));
    for (let i = 0; i < allowance; i++) {
      const index = Math.min(
        gainedTiles.length - 1,
        Math.floor(this.random() * gainedTiles.length),
      );
      keptTiles.push(gainedTiles.splice(index, 1)[0]);
    }
    const { calculatorGrid, bank, ...battle } = state;
    const bestLevel = Math.max(this.bank.bestLevel, bank.bestLevel);
    Object.assign(this.bank, bank, { bestLevel });
    Object.assign(this, battle);
    this.calculator.grid = calculatorGrid;
    this.damageInputRank = retainedUpgrades.damageInputRank;
    this.towerLimitRank = retainedUpgrades.towerLimitRank;
    this.surgeUnlocked = retainedUpgrades.surgeUnlocked;
    this.kingdomHealingRank = retainedUpgrades.kingdomHealingRank;
    this.energyBottleRemaining = retainedUpgrades.energyBottleRemaining;
    this.support.kingdomHeal =
      KINGDOM_HEALING.fractions[this.kingdomHealingRank];
    this.research = retainedUpgrades.research;
    this.research.points = points.total;
    this.energy = energy.total;
    this.experience = experience.total;
    this.combat.launcherRank = retainedUpgrades.launcherRank;
    this.combat.ricochetRank = retainedUpgrades.ricochetRank;
    this.syncResearch();
    if (this.research.rank("walls") > state.research.rank("walls"))
      for (const wall of this.combat.walls)
        if (wall.alive) {
          const delta = Math.max(
            0,
            WALL.health[this.wallTier] - wall.maxHealth,
          );
          wall.maxHealth += delta;
          wall.health += delta;
        }
    for (const d of this.combat.digits)
      d.capBonus =
        this.damageInputRank * KINGDOM.damageCapStep +
        this.research.rank("math") * 2;
    for (const tile of keptTiles) addTile(this.tiles.bag, tile);
    this.lastRetrySummary = `Retained +${energy.gain} Energy · +${experience.gain} XP · +${points.gain} RP · ${keptTiles.length} tiles. Purchased upgrades kept.`;
    this.group.clear();
    this.recovered = null;
    this.lastPickup = "";
    this.supplyNotice = "";
    this.paused = true;
    this.refreshWalls();
    this.save();
    this.captureWave();
    this.retrySerial++;
  }
  private collect(): CombatEvent[] {
    const events: CombatEvent[] = [];
    for (let i = this.loot.items.length - 1; i >= 0; i--) {
      const item = this.loot.items[i],
        d = this.combat.digits.find(
          (d) =>
            d.alive && Math.hypot(d.x - item.x, d.y - item.y) <= d.pickupRadius,
        );
      if (!d || (item.kind === "tile" && (item.availableIn ?? 0) > 0)) continue;
      this.loot.items.splice(i, 1);
      let collectedAmount = 0;
      if (item.kind === "experience") {
        const extra =
          d.kind === "collector" &&
          this.research.collectorChance > 0 &&
          this.random() < this.research.collectorChance
            ? 3
            : 0;
        collectedAmount = Math.round(item.amount + extra);
        this.gainExperience(collectedAmount);
        this.lastPickup = `+${collectedAmount} experience${extra ? " (windfall +3)" : ""}`;
      } else if (item.kind === "research") {
        this.research.points += item.amount;
        collectedAmount = item.amount;
        this.lastPickup = `+${item.amount} Research Points`;
      } else if (item.kind === "tile") {
        addTile(this.tiles.bag, item.tile);
        this.lastPickup = `+${item.tile} tile`;
      } else {
        const contents =
          item.kind === "lootbox" ? item.contents : this.loot.starter();
        for (const tile of [...contents.numbers, ...contents.symbols])
          addTile(this.tiles.bag, tile);
        const received = this.gainExperience(contents.experience);
        this.lastPickup = `${item.kind === "lootbox" ? "Lootbox" : "Starter package"} opened · ${contents.numbers.length} numbers + ${contents.symbols.length} symbols + ${received} XP`;
      }
      events.push({
        type: "pickup",
        x: item.x,
        y: item.y,
        amount: collectedAmount,
        resource: item.kind === "research" ? "research" : "experience",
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
    if (this.combat.walls.filter((w) => w.alive).length !== this.wallCount)
      this.refreshWalls();
    this.energyBottleRemaining = Math.max(0, this.energyBottleRemaining - dt);
    this.loot.update(dt);
    this.ability.update(dt);
    const previousWave = this.waves.index;
    const spawned = this.waves.update(dt);
    for (const e of spawned) e.setNavigation(this.enemyNavigation);
    this.combat.enemies.push(...spawned);
    this.waveLoot();
    if (this.waves.index !== previousWave) this.captureWave();
    this.combat.formationRank = this.research.formationRank;
    for (const d of this.combat.digits)
      d.capBonus =
        this.damageInputRank * KINGDOM.damageCapStep +
        this.research.rank("math") * 2;
    this.frontier.alertGuards(this.combat.digits);
    const events = this.combat.update(dt, this.ability.haste);
    for (const id of this.group)
      if (!this.combat.digits.some((d) => d.id === id && d.alive))
        this.group.delete(id);
    const frontier = this.frontier.update(dt, this);
    events.push(...frontier.events);
    if (frontier.changed) this.refreshWalls();
    events.push(...this.support.update(dt, this.combat));
    for (const e of events) {
      if (e.type === "defeat" && e.enemy) {
        if (this.frontier.conquer(e.enemy, this)) continue;
        this.gainEnergy(ENEMIES[e.enemy.kind].reward);
        const level =
          Math.max(1, this.waves.index + 1, e.enemy.lootLevel) +
          (e.enemy.kind === "sentinel"
            ? 7
            : e.enemy.kind === "brute"
              ? 3
              : e.enemy.kind === "armored"
                ? 2
                : 0);
        if (e.enemy.isBoss)
          this.loot.bossDrops(e, level, Math.max(1, this.waves.index + 1));
        else
          this.loot.drops(
            e,
            level,
            SYMBOL_TILES.filter((s) => {
              try {
                this.research.validateSymbol(s);
                return true;
              } catch {
                return false;
              }
            }),
            Math.max(1, this.waves.index + 1),
          );
        if (
          this.research.unlocked.has("extraExperience") &&
          this.random() < 0.1
        )
          this.loot.experience({ x: e.x - 12, y: e.y + 10 }, 1);
      }
      if (e.type === "tower-defeat" && e.digit) {
        for (let i = 0; i < e.digit.grid.length; i++) {
          const tile = e.digit.grid[i];
          if (tile !== null) {
            const a = (i * Math.PI * 2) / 3;
            this.loot.tile(
              {
                x: e.digit.x + Math.cos(a) * 30,
                y: e.digit.y + Math.sin(a) * 30,
              },
              tile,
              0.35,
            );
          }
        }
        e.digit.grid = [null, null, null];
      }
    }
    this.camps.update(this);
    events.push(...this.collect());
    if (
      this.combat.baseHealth <= 0 ||
      !this.combat.digits.some((d) => d.alive)
    ) {
      this.combat.baseHealth = 0;
      this.recover();
    } else if (
      this.waves.allSpawned &&
      !this.combat.enemies.some(
        (e) => e.outpostId === null && e.campId === null,
      )
    ) {
      this.gainEnergy(this.waves.current.energy);
      events.push(...this.support.endWave(this.combat));
      this.waves.complete();
      if ((this.waves.index + 1) % 5 === 0) {
        const level = this.waves.index + 1;
        if (!this.rewardedMilestones.has(level)) {
          this.rewardedMilestones.add(level);
          this.research.points++;
          this.securedResearch++;
          this.lastPickup = "Five-wave milestone · +1 Research Point";
          this.pickupSerial++;
        }
        this.unlockDeposits();
      }
      this.combat.projectiles = [];
      this.combat.enemyProjectiles = [];
    }
    return events;
  }
}
