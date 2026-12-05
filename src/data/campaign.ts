export const CLASSES = {
  balanced: {
    name: "Balanced",
    numeral: "7",
    color: 0xbce982,
    cost: 70,
    health: 180,
    damage: 1,
    interval: 1,
    range: 1,
    pierce: 0,
    description: "Flexible damage and reach.",
  },
  rapid: {
    name: "Rapid",
    numeral: "3",
    color: 0x83dbef,
    cost: 80,
    health: 135,
    damage: 0.5,
    interval: 0.42,
    range: 0.95,
    pierce: 0,
    description: "Quick shots for fragile runners.",
  },
  heavy: {
    name: "Heavy",
    numeral: "9",
    color: 0xf4bc76,
    cost: 100,
    health: 280,
    damage: 2.7,
    interval: 2,
    range: 1.1,
    pierce: 0.75,
    description: "Slow, powerful shots; ignores 75% of armour.",
  },
} as const;
export type DigitClass = keyof typeof CLASSES;
export interface EnemySpec {
  name: string;
  health: number;
  speed: number;
  armor: number;
  reward: number;
  leak: number;
  color: number;
  radius: number;
  behavior: "hunt" | "base";
  damage: number;
  attackInterval: number;
  attackRange: number;
  aggroRange: number;
  boss: boolean;
  auraRadius: number;
  auraSpeed: number;
  auraDamage: number;
  splash: number;
}
const enemy = (
  data: Partial<EnemySpec> &
    Pick<EnemySpec, "name" | "health" | "speed" | "color">,
): EnemySpec => ({
  armor: 0,
  reward: 12,
  leak: 6,
  radius: 12,
  behavior: "hunt",
  damage: 12,
  attackInterval: 1.2,
  attackRange: 34,
  aggroRange: 180,
  boss: false,
  auraRadius: 0,
  auraSpeed: 1,
  auraDamage: 1,
  splash: 0,
  ...data,
});
export const ENEMIES = {
  basic: enemy({ name: "Marauder", health: 65, speed: 26, color: 0xe18b70 }),
  fast: enemy({
    name: "Raider",
    health: 42,
    speed: 45,
    color: 0xdea5eb,
    damage: 9,
    attackInterval: 0.65,
    aggroRange: 220,
    reward: 10,
    leak: 5,
  }),
  armored: enemy({
    name: "Bastion",
    health: 190,
    speed: 19,
    color: 0xa4b2c5,
    armor: 8,
    damage: 23,
    attackInterval: 1.6,
    radius: 18,
    reward: 22,
    leak: 12,
  }),
  spitter: enemy({
    name: "Hex Spitter",
    health: 90,
    speed: 23,
    color: 0xdfd477,
    damage: 15,
    attackInterval: 1.4,
    attackRange: 145,
    aggroRange: 300,
    radius: 14,
    reward: 18,
  }),
  brute: enemy({
    name: "Breaker",
    health: 290,
    speed: 21,
    color: 0xf18f67,
    damage: 32,
    attackInterval: 2,
    radius: 23,
    armor: 3,
    reward: 28,
    leak: 16,
  }),
  buffer: enemy({
    name: "War Herald",
    health: 135,
    speed: 30,
    color: 0x89d5a4,
    behavior: "base",
    auraRadius: 160,
    auraSpeed: 1.25,
    auraDamage: 1.25,
    radius: 17,
    reward: 24,
    leak: 14,
  }),
  boss: enemy({
    name: "The Null King",
    health: 1100,
    speed: 18,
    color: 0xf1cc75,
    armor: 7,
    damage: 36,
    attackInterval: 1.8,
    aggroRange: 260,
    attackRange: 48,
    radius: 36,
    boss: true,
    reward: 150,
    leak: 35,
  }),
  juggernaut: enemy({
    name: "Iron Colossus",
    health: 1900,
    speed: 14,
    color: 0xef9a76,
    armor: 12,
    damage: 42,
    attackInterval: 3,
    attackRange: 62,
    aggroRange: 270,
    radius: 47,
    boss: true,
    splash: 110,
    reward: 210,
    leak: 45,
  }),
  wraith: enemy({
    name: "Crown of Ruin",
    health: 1250,
    speed: 27,
    color: 0xbba1ee,
    armor: 4,
    behavior: "base",
    auraRadius: 210,
    auraSpeed: 1.4,
    auraDamage: 1.4,
    radius: 40,
    boss: true,
    reward: 190,
    leak: 40,
  }),
} satisfies Record<string, EnemySpec>;
export type EnemyKind = keyof typeof ENEMIES;
export interface Wave {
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
  const count = Math.min(7 + level * 3, 160),
    enemies: EnemyKind[] = [];
  for (let i = 0; i < count; i++)
    enemies.push(
      level >= 4 && i % 9 === 0
        ? "brute"
        : level >= 3 && i % 7 === 0
          ? "buffer"
          : level >= 2 && i % 6 === 0
            ? "spitter"
            : level >= 3 && i % 5 === 0
              ? "armored"
              : level >= 2 && i % 3 === 0
                ? "fast"
                : "basic",
    );
  const bossWave = level % 3 === 0 || level % 5 === 0;
  if (bossWave) {
    const bosses: EnemyKind[] = ["boss", "juggernaut", "wraith"];
    const n = Math.min(3, 1 + Math.floor(level / 9));
    for (let i = 0; i < n; i++)
      enemies[Math.floor(((i + 1) * count) / (n + 1))] =
        bosses[(Math.floor(level / 3) - 1 + i + bosses.length) % bosses.length];
  }
  return {
    level,
    name: bossWave
      ? "Siege of giants"
      : level >= 3
        ? "The warband advances"
        : level === 2
          ? "Hunters on the horizon"
          : "First contact",
    briefing: `${count} enemies · ${bossWave ? "Giant bosses · " : ""}${level >= 3 ? "Heralds rush the kingdom; hunters attack your Digits." : "Defend your Digits and the kingdom."}`,
    enemies,
    interval: Math.max(0.23, 1.65 - level * 0.065),
    energy: 40 + level * 6,
    research: 1 + Math.floor(level / 5),
    healthScale: 1 + (level - 1) * 0.22,
  };
}
export const LOOT = { dropChance: 0.05, symbolChance: 0.28 };
export const PROGRESSION = {
  startingEnergy: 240,
  upgradeBase: 45,
  upgradeStep: 30,
  specializationCost: 60,
  maxRank: 3,
  maxLevel: 5,
  levelDamage: 0.12,
  rankDamage: 0.2,
  levelHaste: 0.025,
  maxDigits: 9,
};
export const SURGE = { duration: 6, cooldown: 25, multiplier: 1.8 };
export const INTERMISSION = 30;
