export const CLASSES = {
  balanced: {
    name: "Balanced",
    numeral: "7",
    color: 0xbce982,
    cost: 70,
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
    damage: 2.7,
    interval: 2,
    range: 1.1,
    pierce: 0.75,
    description: "Slow, powerful shots; ignores 75% of armour.",
  },
} as const;
export type DigitClass = keyof typeof CLASSES;
export const ENEMIES = {
  basic: {
    name: "Scout",
    health: 40,
    speed: 22,
    armor: 0,
    reward: 9,
    leak: 4,
    color: 0xe18b70,
  },
  fast: {
    name: "Runner",
    health: 25,
    speed: 38,
    armor: 0,
    reward: 8,
    leak: 3,
    color: 0xdea5eb,
  },
  armored: {
    name: "Bastion",
    health: 110,
    speed: 16,
    armor: 8,
    reward: 18,
    leak: 8,
    color: 0xa4b2c5,
  },
  boss: {
    name: "The Null King",
    health: 450,
    speed: 13,
    armor: 6,
    reward: 120,
    leak: 25,
    color: 0xf1cc75,
  },
} as const;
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
  const count = Math.min(6 + level * 2, 160),
    enemies: EnemyKind[] = [];
  for (let i = 0; i < count; i++)
    enemies.push(
      level % 5 === 0 && i === Math.floor(count / 2)
        ? "boss"
        : level >= 3 && i % 5 === 0
          ? "armored"
          : level >= 2 && i % 3 === 0
            ? "fast"
            : "basic",
    );
  return {
    level,
    name:
      level % 5 === 0
        ? "The Null King returns"
        : level >= 3
          ? "Converging frontiers"
          : level === 2
            ? "Quick calculations"
            : "First contact",
    briefing: `${count} enemies approaching from every edge${level % 5 === 0 ? " · Boss incoming" : ""}`,
    enemies,
    interval: Math.max(0.25, 1.8 - level * 0.065),
    energy: 30 + level * 5,
    research: 1 + Math.floor(level / 5),
    healthScale: 1 + (level - 1) * 0.16,
  };
}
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
