export interface Point {
  x: number;
  y: number;
}
export interface Obstacle extends Point {
  radius: number;
  kind: "tree" | "rock" | "water";
}
export const WORLD = {
  width: 3200,
  height: 2400,
  viewWidth: 1120,
  viewHeight: 680,
  center: { x: 1600, y: 1200 },
  homeRadius: 38,
  margin: 40,
  towerSpacing: 52,
};
export const OUTPOSTS = [
  { x: 550, y: 450, name: "Northwest Stronghold" },
  { x: 2650, y: 1950, name: "Southeast Stronghold" },
];
export const BALANCE = { baseHealth: 100, projectileSpeed: 480 };
export const DIGIT_POSITION = { x: 1500, y: 1230 };
let seed = 48271;
const random = () => {
  seed = (seed * 16807) % 2147483647;
  return (seed - 1) / 2147483646;
};
export const WATERS: Obstacle[] = [
  { x: 1830, y: 920, radius: 52, kind: "water" },
  { x: 900, y: 1650, radius: 72, kind: "water" },
  ...Array.from({ length: 6 }, (_, i) => ({
    x: 2190 + Math.sin(i * 0.8) * 26,
    y: 530 + i * 35,
    radius: 26,
    kind: "water" as const,
  })),
];
export const WATER_SHAPES: Point[][] = [
  ...WATERS.slice(0, 2).map((w) =>
    Array.from({ length: 40 }, (_, i) => {
      const a = (i * Math.PI) / 20,
        r = w.radius * (0.9 + 0.06 * Math.sin(a * 3) + 0.025 * Math.cos(a * 7));
      return { x: w.x + Math.cos(a) * r, y: w.y + Math.sin(a) * r };
    }),
  ),
  (() => {
    const left: Point[] = [],
      right: Point[] = [];
    for (let i = 0; i <= 50; i++) {
      const t = i / 10,
        x = 2190 + Math.sin(t * 0.8) * 26,
        y = 530 + t * 35,
        dx = 20.8 * Math.cos(t * 0.8),
        length = Math.hypot(dx, 35),
        width = 22 + 3 * Math.sin(t * 1.4);
      left.push({ x: x - (35 / length) * width, y: y + (dx / length) * width });
      right.push({
        x: x + (35 / length) * width,
        y: y - (dx / length) * width,
      });
    }
    return [...left, ...right.reverse()];
  })(),
];
export const OBSTACLES: Obstacle[] = [...WATERS];
for (let x = 180; x < WORLD.width - 100; x += 175)
  for (let y = 160; y < WORLD.height - 100; y += 175) {
    const p = { x: x + (random() - 0.5) * 75, y: y + (random() - 0.5) * 75 };
    if (
      Math.hypot(p.x - WORLD.center.x, p.y - WORLD.center.y) < 290 ||
      OUTPOSTS.some((o) => Math.hypot(p.x - o.x, p.y - o.y) < 320) ||
      WATERS.some((w) => Math.hypot(p.x - w.x, p.y - w.y) < w.radius + 40) ||
      random() < 0.43
    )
      continue;
    const rock = random() < 0.18;
    OBSTACLES.push({
      ...p,
      radius: rock ? 20 + random() * 7 : 13 + random() * 4,
      kind: rock ? "rock" : "tree",
    });
  }
