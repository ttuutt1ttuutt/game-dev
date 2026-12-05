export const SITES = [
  { x: 110, y: 180 },
  { x: 330, y: 300 },
  { x: 305, y: 495 },
  { x: 535, y: 320 },
  { x: 575, y: 120 },
  { x: 785, y: 265 },
  { x: 590, y: 460 },
];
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
    health: 48,
    speed: 57,
    armor: 0,
    reward: 9,
    leak: 1,
    color: 0xe18b70,
  },
  fast: {
    name: "Runner",
    health: 30,
    speed: 105,
    armor: 0,
    reward: 8,
    leak: 1,
    color: 0xdea5eb,
  },
  armored: {
    name: "Bastion",
    health: 155,
    speed: 39,
    armor: 8,
    reward: 18,
    leak: 2,
    color: 0xa4b2c5,
  },
  boss: {
    name: "The Null King",
    health: 1400,
    speed: 27,
    armor: 6,
    reward: 120,
    leak: 10,
    color: 0xf1cc75,
  },
} as const;
export type EnemyKind = keyof typeof ENEMIES;
export interface Wave {
  name: string;
  briefing: string;
  enemies: EnemyKind[];
  interval: number;
  energy: number;
  research: number;
}
const repeat = (kind: EnemyKind, n: number): EnemyKind[] =>
  Array.from({ length: n }, () => kind);
export const WAVES: Wave[] = [
  {
    name: "First contact",
    briefing: "8 scouts · steady movement, no armour.",
    enemies: repeat("basic", 8),
    interval: 1.7,
    energy: 45,
    research: 2,
  },
  {
    name: "A quick calculation",
    briefing: "10 runners + 4 scouts · cover the turns with Rapid Digits.",
    enemies: [
      ...repeat("fast", 5),
      ...repeat("basic", 4),
      ...repeat("fast", 5),
    ],
    interval: 0.85,
    energy: 55,
    research: 2,
  },
  {
    name: "Iron arithmetic",
    briefing:
      "6 bastions + 6 scouts · 8 armour absorbs damage per hit. Heavy ignores 75%.",
    enemies: Array.from({ length: 12 }, (_, i) =>
      i % 2 ? "basic" : "armored",
    ),
    interval: 1.45,
    energy: 65,
    research: 3,
  },
  {
    name: "Mixed signals",
    briefing: "12 runners + 6 bastions · mixed speeds split your targeting.",
    enemies: Array.from({ length: 18 }, (_, i) =>
      i % 3 === 0 ? "armored" : "fast",
    ),
    interval: 0.85,
    energy: 75,
    research: 3,
  },
  {
    name: "The Null King",
    briefing:
      "Final boss + 8 escorts · gold warning precedes a charge every 8 seconds. Use Surge!",
    enemies: [
      "basic",
      "fast",
      "armored",
      "boss",
      "fast",
      "basic",
      "armored",
      "fast",
      "fast",
    ],
    interval: 1.4,
    energy: 0,
    research: 0,
  },
];
export const PROGRESSION = {
  startingEnergy: 200,
  upgradeBase: 45,
  upgradeStep: 30,
  specializationCost: 60,
  maxRank: 3,
  maxLevel: 5,
  levelDamage: 0.12,
  rankDamage: 0.2,
  levelHaste: 0.025,
};
export const SURGE = { duration: 6, cooldown: 25, multiplier: 1.8 };
