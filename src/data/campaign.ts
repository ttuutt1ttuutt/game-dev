export const CLASSES = {
  lumberjack: {
    name: "Lumberjack",
    numeral: "4",
    color: 0xe4b987,
    cost: 60,
    health: 190,
    damage: 4,
    interval: 1,
    range: 46,
    pierce: 0,
    speed: 115,
    pickup: 36,
    description:
      "Melee: 4 damage. Click trees to approach and cut (30 HP): 4 Energy per slice, 2–4 XP per tree. Regrows in 120s.",
  },
  balanced: {
    name: "Balanced",
    numeral: "5",
    color: 0xbce982,
    cost: 60,
    health: 190,
    damage: 5,
    interval: 0.75,
    range: 195,
    pierce: 0,
    speed: 85,
    pickup: 36,
    description: "Balanced shooter. 5 base damage, 85 move speed.",
  },
  rapid: {
    name: "Rapid",
    numeral: "3",
    color: 0x83dbef,
    cost: 50,
    health: 140,
    damage: 3,
    interval: 0.32,
    range: 180,
    pierce: 0,
    speed: 120,
    pickup: 36,
    description: "Fast firing and movement. 3 base damage, 120 move speed.",
  },
  heavy: {
    name: "Heavy",
    numeral: "7",
    color: 0xf4bc76,
    cost: 90,
    health: 300,
    damage: 8,
    interval: 1.15,
    range: 225,
    pierce: 0.75,
    speed: 50,
    pickup: 36,
    description: "Armour piercing. 8 base damage, 50 move speed.",
  },
  collector: {
    name: "Collector",
    numeral: "8",
    color: 0xd8a9ef,
    cost: 120,
    health: 170,
    damage: 0,
    interval: 1,
    range: 0,
    pierce: 0,
    speed: 175,
    pickup: 232.5,
    description:
      "Collects within 232.5; heals nearby allies 1% every 2s. Fastest movement.",
  },
  healer: {
    name: "Healer",
    numeral: "6",
    color: 0xf4a7b9,
    cost: 250,
    health: 180,
    damage: 0,
    interval: 3,
    range: 180,
    pierce: 0,
    speed: 75,
    pickup: 36,
    description: "Heals nearby allies 5% and kingdom 2% every 3 seconds.",
  },
  ice: {
    name: "Ice Blaster",
    numeral: "4",
    color: 0xa1e6fa,
    cost: 200,
    health: 210,
    damage: 2,
    interval: 2.4,
    range: 165,
    pierce: 0,
    speed: 65,
    pickup: 36,
    description:
      "Magical frost bypasses stronghold resistance. 50% slow and small damage over a 4-second field.",
  },
} as const;
export type DigitClass = keyof typeof CLASSES;
export interface EnemySpec {
  name: string;
  health: number;
  speed: number;
  armor: number;
  reward: number;
  color: number;
  radius: number;
  damage: number;
  attackInterval: number;
  attackRange: number;
  boss: boolean;
  auraRadius: number;
  auraSpeed: number;
  auraDamage: number;
  splash: number;
}
const enemy = (
  data: Partial<EnemySpec> &
    Pick<EnemySpec, "name" | "health" | "speed" | "color">,
): EnemySpec => {
  const ranged = (data.attackRange ?? 34) >= 100;
  const other = ranged ? 1 : 0.9;
  return {
    boss: false,
    ...data,
    health: Math.round(
      Math.round(
        Math.round(Math.round(Math.round(data.health * 0.7) * 1.1) * 1.5) * other,
      ) * 0.95,
    ),
    damage: (data.damage ?? 8) * 1.5 * (ranged ? 0.7 : 0.9),
    speed: data.speed * 1.5 * other * 0.8,
    armor: (data.armor ?? 0) * 1.5 * other,
    attackRange: (data.attackRange ?? 34) * 1.5 * (ranged ? 0.7 : 0.9),
    attackInterval: (data.attackInterval ?? 1.35) / other,
    auraRadius: (data.auraRadius ?? 0) * other,
    auraSpeed: 1 + ((data.auraSpeed ?? 1) - 1) * other,
    auraDamage: 1 + ((data.auraDamage ?? 1) - 1) * other,
    splash: (data.splash ?? 0) * other,
    reward: Math.round((data.reward ?? 12) * 0.9),
    radius: (data.radius ?? 12) * 0.9,
  };
};
export const ENEMIES = {
  archer: enemy({
    name: "Stronghold Archer",
    health: 150,
    speed: 38,
    damage: 10,
    attackRange: 180,
    attackInterval: 1.6,
    color: 0xd6bd80,
    radius: 14,
    reward: 22,
  }),
  mage: enemy({
    name: "Stronghold Mage",
    health: 130,
    speed: 32,
    damage: 12,
    attackRange: 165,
    attackInterval: 2.2,
    splash: 44,
    color: 0xb99ce8,
    radius: 15,
    reward: 25,
  }),
  fortress: enemy({
    name: "Rival Kingdom",
    health: 850,
    speed: 0,
    color: 0xd5a76d,
    radius: 48,
    damage: 0,
    reward: 0,
  }),
  sentinel: enemy({
    name: "Kingdom Sentinel",
    health: 230,
    armor: 3,
    damage: 14,
    speed: 40,
    color: 0xe2a2bc,
    radius: 18,
    reward: 24,
  }),
  basic: enemy({ name: "Marauder", health: 32, speed: 26, color: 0xe18b70 }),
  fast: enemy({
    name: "Raider",
    health: 24,
    speed: 45,
    color: 0xdea5eb,
    damage: 9,
    attackInterval: 0.65,
    reward: 10,
  }),
  armored: enemy({
    name: "Bastion",
    health: 105,
    speed: 19,
    color: 0xa4b2c5,
    armor: 8,
    damage: 23,
    attackInterval: 1.6,
    radius: 18,
    reward: 22,
  }),
  spitter: enemy({
    name: "Hex Spitter",
    health: 55,
    speed: 23,
    color: 0xdfd477,
    damage: 15,
    attackInterval: 1.4,
    attackRange: 145,
    radius: 14,
    reward: 18,
  }),
  brute: enemy({
    name: "Breaker",
    health: 180,
    speed: 21,
    color: 0xf18f67,
    damage: 32,
    attackInterval: 2,
    radius: 23,
    armor: 3,
    reward: 28,
  }),
  buffer: enemy({
    name: "War Herald",
    health: 85,
    speed: 30,
    color: 0x89d5a4,
    auraRadius: 160,
    auraSpeed: 1.25,
    auraDamage: 1.25,
    radius: 17,
    reward: 24,
  }),
  boss: enemy({
    name: "The Null King",
    health: 620,
    speed: 11,
    color: 0xf1cc75,
    armor: 7,
    damage: 36,
    attackInterval: 1.8,
    attackRange: 48,
    radius: 36,
    boss: true,
    reward: 150,
  }),
  juggernaut: enemy({
    name: "Iron Colossus",
    health: 1150,
    speed: 9,
    color: 0xef9a76,
    armor: 12,
    damage: 42,
    attackInterval: 3,
    attackRange: 62,
    radius: 47,
    boss: true,
    splash: 110,
    reward: 210,
  }),
  wraith: enemy({
    name: "Crown of Ruin",
    health: 800,
    speed: 13,
    color: 0xbba1ee,
    armor: 4,
    auraRadius: 210,
    auraSpeed: 1.4,
    auraDamage: 1.4,
    radius: 40,
    boss: true,
    reward: 190,
  }),
} satisfies Record<string, EnemySpec>;
export type EnemyKind = keyof typeof ENEMIES;
export const enemyTier = (level: number) =>
  Math.min(10, Math.max(1, Math.ceil(level / 10)));
export const tierScale = (tier: number) => 1.5 ** (tier - 1);
export interface Wave {
  tier: number;
  level: number;
  name: string;
  briefing: string;
  enemies: EnemyKind[];
  interval: number;
  energy: number;
  research: number;
  healthScale: number;
}
export function createWave(level: number): Wave {
  const count = Math.round(Math.min(7 + level * 3, 160) * 0.75),
    enemies: EnemyKind[] = [];
  for (let i = 0; i < count; i++)
    enemies.push(
      level >= 9 && i % 9 === 0
        ? "brute"
        : level >= 8 && i % 7 === 0
          ? "buffer"
          : level >= 5 && i % 6 === 0
            ? "spitter"
            : level >= 7 && i % 5 === 0
              ? "armored"
              : level >= 1 && i % 3 === 0
                ? "fast"
                : "basic",
    );
  const bossWave = level >= 10 && level % 5 === 0;
  if (bossWave) {
    const bosses: EnemyKind[] = ["boss", "juggernaut", "wraith"];
    const n = level < 30 ? 1 : Math.min(3, 2 + Math.floor((level - 30) / 15));
    for (let i = 0; i < n; i++)
      enemies[Math.floor(((i + 1) * count) / (n + 1))] =
        bosses[(Math.floor(level / 5) - 2 + i + bosses.length) % bosses.length];
  }
  if (bossWave)
    for (let i = 0; i < enemies.length; i++)
      if (ENEMIES[enemies[i]].boss) {
        const escort = enemies.findIndex(
          (kind, j) => j !== i && !ENEMIES[kind].boss && kind !== "mage",
        );
        if (escort >= 0) enemies[escort] = "mage";
      }
  return {
    tier: enemyTier(level),
    level,
    name: bossWave
      ? "Siege of giants"
      : level >= 3
        ? "The warband advances"
        : level === 2
          ? "Hunters on the horizon"
          : "First contact",
    briefing: `${count} enemies · ${bossWave ? "Giant bosses · " : ""}${level >= 3 ? "Enemies retaliate against nearby towers that hit them." : "Defend your Digits and the kingdom."}`,
    enemies,
    interval: Math.max(0.23, 1.65 - level * 0.065),
    energy: 40 + level * 6,
    research: 1 + Math.floor(level / 5),
    healthScale: tierScale(enemyTier(level)),
  };
}
export const LOOT = {
  experienceChance: 0.5,
  numberChance: 0.004,
  symbolChance: 0.0005,
  advancedSymbolChance: 0.00001,
  uncommonNumberChance: 0.02,
};
export const EXPERIENCE_SHOP = {
  symbolCost: (symbol: string) =>
    symbol === "+" ? 30 : symbol === "−" ? 40 : symbol === "^" ? 600 : 300,
};
export const KINGDOM = {
  towerLimitStep: 1,
  towerLimitCost: (rank: number) => 150 + rank * 150,
  initialDamageCap: 20,
  damageCapStep: 10,
  upgradeCost: (rank: number) => 100 + rank * 100,
};
export const PROGRESSION = { startingEnergy: 240, maxDigits: 9 };
export const SURGE = {
  duration: 6,
  cooldown: 25,
  multiplier: 1.8,
  unlockCost: 400,
};
export const INTERMISSION = 30;

/** A small secondary effect, independent of a tower's slotted damage bonus. */
export const DEATH_BURST = {
  radius: 90,
  costFactor: 0.06,
  minDamage: 3,
  maxDamage: 18,
};
export function towerDeathDamage(cost: number) {
  return Math.min(
    DEATH_BURST.maxDamage,
    Math.max(DEATH_BURST.minDamage, Math.round(cost * DEATH_BURST.costFactor)),
  );
}

export const SUPPORT = {
  collectorRadius: 232.5,
  collectorPercent: 0.01,
  collectorInterval: 2,
  healerRadius: 180,
  healerPercent: 0.05,
  healerKingdomPercent: 0.02,
  healerInterval: 3,
  formationGap: 135,
  kingdomInner: 200,
  kingdomOuter: 400,
  waveHeal: 0.15,
  outerStrength: 0.75,
};
export const ICE = { radius: 85, duration: 4, slow: 0.5, dps: 1.5 };
export const CALCULATOR = {
  factor: { "+": 1, "−": 1, "×": 1.6, "÷": 2, "^": 3 } as Record<
    string,
    number
  >,
};

export const LAUNCHER = {
  costs: [1000, 5000],
  interval: 8,
  damage: 28,
  radius: 125,
  flight: 0.9,
};
export const WALL = {
  health: [200, 400, 600, 800],
  costs: [100, 175, 250, 350],
};

export const RICOCHET = {
  costs: [500, 2500, 7500],
  radius: 224,
  fractions: [0, 0.05, 0.1, 0.15],
  targets: [0, 1, 2, 3],
};

export const NUMBER_BOXES = [
  { tier: 1, min: 1, max: 5, cost: 70, symbolChance: 0.004 },
  { tier: 2, min: 6, max: 10, cost: 200, symbolChance: 0.006 },
  { tier: 3, min: 11, max: 15, cost: 560, symbolChance: 0.008 },
  { tier: 4, min: 16, max: 20, cost: 1240, symbolChance: 0.01 },
] as const;

export const DAMAGE_CAPS: Record<DigitClass, number> = {
  rapid: 20,
  balanced: 40,
  heavy: 60,
  lumberjack: 25,
  ice: 30,
  collector: 0,
  healer: 0,
};
export const KINGDOM_HEALING = {
  costs: [500, 2000, 5000, 12000, 25000],
  fractions: [0, 0.06, 0.12, 0.18, 0.24, 0.3],
};
export const ENERGY_BOTTLE = { cost: 500, duration: 300, multiplier: 1.1 };
export const RESEARCH_GEMS = { chance: 0.0002, price: 4000 };
export const SYMBOL_PACKS = [
  {
    tier: 1,
    name: "Beginner symbol pack",
    cost: 200,
    basic: 0.998,
    advanced: 0.002,
    exponent: 0,
  },
  {
    tier: 2,
    name: "Advanced symbol pack",
    cost: 800,
    basic: 0.75,
    advanced: 0.2492,
    exponent: 0.0008,
  },
  {
    tier: 3,
    name: "Elite symbol pack",
    cost: 2000,
    basic: 0.25,
    advanced: 0.5,
    exponent: 0.25,
  },
] as const;
export const CAMP = { chance: 0.0005, troops: 5 };
export function attackSpeedLabel(interval: number) {
  return interval >= 2.5
    ? "Very slow"
    : interval >= 1.3
      ? "Slow"
      : interval >= 0.7
        ? "Moderate"
        : interval >= 0.4
          ? "Fast"
          : "Very fast";
}
