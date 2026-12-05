export interface Point {
  x: number;
  y: number;
}
export const PATH: Point[] = [
  { x: -25, y: 270 },
  { x: 200, y: 270 },
  { x: 200, y: 420 },
  { x: 430, y: 420 },
  { x: 430, y: 210 },
  { x: 695, y: 210 },
  { x: 695, y: 365 },
  { x: 813, y: 365 },
];
export const BALANCE = {
  baseHealth: 10,
  enemyHealth: 40,
  enemySpeed: 55,
  damage: 14,
  cooldown: 0.65,
  range: 162,
  projectileSpeed: 450,
  spawnInterval: 1.65,
  enemyCount: 12,
};
export const DIGIT_POSITION = { x: 330, y: 300 };
