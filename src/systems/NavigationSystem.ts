import { WORLD, OBSTACLES, type Point, type Obstacle } from "../data/balance";
class Queue {
  private heap: { id: number; score: number }[] = [];
  get length() {
    return this.heap.length;
  }
  push(id: number, score: number) {
    const item = { id, score };
    this.heap.push(item);
    let i = this.heap.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (this.heap[p].score <= score) break;
      this.heap[i] = this.heap[p];
      i = p;
    }
    this.heap[i] = item;
  }
  pop() {
    const first = this.heap[0],
      last = this.heap.pop()!;
    if (this.heap.length) {
      let i = 0;
      while (i * 2 + 1 < this.heap.length) {
        let c = i * 2 + 1;
        if (
          c + 1 < this.heap.length &&
          this.heap[c + 1].score < this.heap[c].score
        )
          c++;
        if (this.heap[c].score >= last.score) break;
        this.heap[i] = this.heap[c];
        i = c;
      }
      this.heap[i] = last;
    }
    return first.id;
  }
}
export class NavigationSystem {
  readonly cell = 40;
  private caches = new Map<string, Uint8Array>();
  private buckets = new Map<
    string,
    { x: number; y: number; radius: number }[]
  >();
  constructor(
    readonly obstacles: readonly Pick<
      Obstacle,
      "x" | "y" | "radius"
    >[] = OBSTACLES,
    readonly width = WORLD.width,
    readonly height = WORLD.height,
    readonly minX = width === WORLD.width ? WORLD.minX : 0,
    readonly minY = height === WORLD.height ? WORLD.minY : 0,
  ) {
    for (const obstacle of obstacles)
      for (
        let x = Math.floor((obstacle.x - obstacle.radius) / 160);
        x <= Math.floor((obstacle.x + obstacle.radius) / 160);
        x++
      )
        for (
          let y = Math.floor((obstacle.y - obstacle.radius) / 160);
          y <= Math.floor((obstacle.y + obstacle.radius) / 160);
          y++
        ) {
          const key = `${x}:${y}`,
            bucket = this.buckets.get(key) ?? [];
          bucket.push(obstacle);
          this.buckets.set(key, bucket);
        }
  }
  private nearby(minX: number, minY: number, maxX: number, maxY: number) {
    const found = new Set<{ x: number; y: number; radius: number }>();
    for (let x = Math.floor(minX / 160); x <= Math.floor(maxX / 160); x++)
      for (let y = Math.floor(minY / 160); y <= Math.floor(maxY / 160); y++)
        for (const o of this.buckets.get(`${x}:${y}`) ?? []) found.add(o);
    return found;
  }
  valid(p: Point, radius = 25, castle = false) {
    if (
      !Number.isFinite(p.x) ||
      !Number.isFinite(p.y) ||
      p.x < this.minX + radius ||
      p.y < this.minY + radius ||
      p.x > this.minX + this.width - radius ||
      p.y > this.minY + this.height - radius
    )
      return false;
    if (
      castle &&
      Math.hypot(p.x - WORLD.center.x, p.y - WORLD.center.y) <
        WORLD.homeRadius + radius
    )
      return false;
    for (const o of this.nearby(
      p.x - radius - 2,
      p.y - radius - 2,
      p.x + radius + 2,
      p.y + radius + 2,
    ))
      if (Math.hypot(p.x - o.x, p.y - o.y) <= o.radius + radius + 2)
        return false;
    return true;
  }
  clear(a: Point, b: Point, radius = 25, castle = false) {
    const dx = b.x - a.x,
      dy = b.y - a.y,
      length = dx * dx + dy * dy;
    const nearby = [
      ...this.nearby(
        Math.min(a.x, b.x) - radius - 2,
        Math.min(a.y, b.y) - radius - 2,
        Math.max(a.x, b.x) + radius + 2,
        Math.max(a.y, b.y) + radius + 2,
      ),
    ];
    const circles = castle
      ? [...nearby, { ...WORLD.center, radius: WORLD.homeRadius }]
      : nearby;
    return circles.every((o) => {
      const t = length
        ? Math.max(
            0,
            Math.min(1, ((o.x - a.x) * dx + (o.y - a.y) * dy) / length),
          )
        : 0;
      return (
        Math.hypot(a.x + dx * t - o.x, a.y + dy * t - o.y) >
        o.radius + radius + 1
      );
    });
  }
  findPath(start: Point, goal: Point, radius = 25, castle = false): Point[] {
    if (!this.valid(goal, radius, castle)) return [];
    if (this.clear(start, goal, radius, castle)) return [{ ...goal }];
    const cols = Math.ceil(this.width / this.cell),
      rows = Math.ceil(this.height / this.cell),
      n = cols * rows,
      key = `${radius}:${castle}`;
    let blocked = this.caches.get(key);
    const point = (id: number) => ({
      x: this.minX + ((id % cols) + 0.5) * this.cell,
      y: this.minY + (Math.floor(id / cols) + 0.5) * this.cell,
    });
    if (!blocked) {
      blocked = new Uint8Array(n);
      for (let i = 0; i < n; i++)
        if (!this.valid(point(i), radius, castle)) blocked[i] = 1;
      this.caches.set(key, blocked);
    }
    const connector = (p: Point) => {
      let best = -1,
        distance = Infinity;
      const cx = Math.floor((p.x - this.minX) / this.cell),
        cy = Math.floor((p.y - this.minY) / this.cell);
      for (let y = Math.max(0, cy - 3); y <= Math.min(rows - 1, cy + 3); y++)
        for (
          let x = Math.max(0, cx - 3);
          x <= Math.min(cols - 1, cx + 3);
          x++
        ) {
          const id = y * cols + x;
          if (blocked![id]) continue;
          const q = point(id),
            d = Math.hypot(p.x - q.x, p.y - q.y);
          if (d < distance && this.clear(p, q, radius, castle)) {
            best = id;
            distance = d;
          }
        }
      return best;
    };
    const from = connector(start),
      to = connector(goal);
    if (from < 0 || to < 0) return [];
    const costs = new Float64Array(n).fill(Infinity),
      previous = new Int32Array(n).fill(-1),
      closed = new Uint8Array(n),
      queue = new Queue();
    costs[from] = 0;
    queue.push(from, 0);
    while (queue.length) {
      const id = queue.pop();
      if (closed[id]) continue;
      closed[id] = 1;
      if (id === to) break;
      const x = id % cols,
        y = Math.floor(id / cols);
      for (const [dx, dy] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
        [1, 1],
        [1, -1],
        [-1, 1],
        [-1, -1],
      ]) {
        const nx = x + dx,
          ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
        const next = ny * cols + nx;
        if (
          blocked[next] ||
          closed[next] ||
          (dx && dy && (blocked[y * cols + nx] || blocked[ny * cols + x]))
        )
          continue;
        if (!this.clear(point(id), point(next), radius, castle)) continue;
        const cost = costs[id] + Math.hypot(dx, dy);
        if (cost >= costs[next]) continue;
        costs[next] = cost;
        previous[next] = id;
        queue.push(
          next,
          cost + Math.hypot(nx - (to % cols), ny - Math.floor(to / cols)),
        );
      }
    }
    if (!closed[to]) return [];
    const path: Point[] = [{ ...goal }];
    for (let id = to; id !== -1; id = previous[id]) {
      path.unshift(point(id));
      if (id === from) break;
    }
    const smooth: Point[] = [];
    let anchor = start;
    for (let i = 0; i < path.length;) {
      let last = i;
      for (let j = i + 1; j < path.length; j++) {
        if (this.clear(anchor, path[j], radius, castle)) last = j;
      }
      smooth.push(path[last]);
      anchor = path[last];
      i = last + 1;
    }
    return smooth;
  }
}
export const NAVIGATION = new NavigationSystem();
export function followRoute(
  actor: Point,
  route: Point[],
  distance: number,
  goal: Point,
  stop = 0,
) {
  while (distance > 0 && route.length) {
    const left = Math.hypot(goal.x - actor.x, goal.y - actor.y) - stop;
    if (left <= 0.001) break;
    const p = route[0],
      dx = p.x - actor.x,
      dy = p.y - actor.y,
      d = Math.hypot(dx, dy);
    if (d < 0.001) {
      route.shift();
      continue;
    }
    const step = Math.min(distance, d, left);
    actor.x += (dx / d) * step;
    actor.y += (dy / d) * step;
    distance -= step;
    if (step >= d - 0.001) route.shift();
  }
}
