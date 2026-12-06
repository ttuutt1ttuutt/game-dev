export function roman(n: number) {
  let text = "";
  for (const [value, letters] of [
    [1000, "M"],
    [900, "CM"],
    [500, "D"],
    [400, "CD"],
    [100, "C"],
    [90, "XC"],
    [50, "L"],
    [40, "XL"],
    [10, "X"],
    [9, "IX"],
    [5, "V"],
    [4, "IV"],
    [1, "I"],
  ] as const)
    while (n >= value) {
      text += letters;
      n -= value;
    }
  return text;
}
export interface ResearchNode {
  id: string;
  name: string;
  description: string;
  cost: number;
  parent: string | null;
  x: number;
  y: number;
  branch: "math" | "fortune" | "formation" | "forestry" | "healing";
  rank?: number;
  purchases?: number;
}
const fixed: ResearchNode[] = [
  {
    id: "multiplication",
    name: "Multiplication and division",
    description:
      "Unlock × and ÷. Projectile division fires the right digit’s number of bullets, sharing base damage plus the left digit. Calculator division still yields a number tile.",
    cost: 1,
    parent: null,
    x: 70,
    y: 70,
    branch: "math",
  },
  {
    id: "minusSlow",
    name: "Subzero subtraction",
    description:
      "Minus equations retain their damage subtraction and x − n hits add n% slow for 4s, stacking up to 5 × n% (maximum 95%).",
    cost: 3,
    parent: "multiplication",
    x: 330,
    y: 170,
    branch: "math",
  },
  {
    id: "exponents",
    name: "Exponents",
    description: "Unlock ^. Bases ±16, integer powers 0–4.",
    cost: 3,
    parent: "multiplication",
    x: 330,
    y: 25,
    branch: "math",
  },
  {
    id: "extraExperience",
    name: "Experience echoes",
    description:
      "Each defeated enemy has a separate 10% chance to drop one extra 1-XP bob.",
    cost: 1,
    parent: null,
    x: 70,
    y: 390,
    branch: "fortune",
  },
  {
    id: "strongerAllies",
    name: "Stronger allies",
    description:
      "Each group of 3 nearby allies gives its connected formation +1 base damage and +0.1 shots/s. Grey-yellow aura; 135-pixel link range.",
    cost: 1,
    parent: null,
    x: 70,
    y: 750,
    branch: "formation",
  },
];
for (let tier = 1; tier <= 3; tier++)
  fixed.push({
    id: `walls-${tier}`,
    name: ["Reinforced walls", "Steel walls", "Citadel walls"][tier - 1],
    description: `Unlock ${200 + tier * 200}-HP walls for ${[175, 250, 350][tier - 1]} Energy each. Existing walls immediately gain the same increase in current and maximum HP.`,
    cost: tier + 1,
    parent: tier === 1 ? "healingParadise" : `walls-${tier - 1}`,
    x: 330 + (tier - 1) * 260,
    y: 1340,
    branch: "healing",
  });
fixed.push({
  id: "healingParadise",
  name: "Healing Paradise",
  description:
    "Increase maximum and current health of all living towers by 10. New towers also receive +10 maximum HP.",
  cost: 1,
  parent: null,
  x: 70,
  y: 1160,
  branch: "healing",
});
for (let rank = 1; rank <= 4; rank++)
  fixed.push({
    id: `safe-${rank}`,
    name: `Safe and sound ${roman(rank)}`,
    description: `All healing amounts are boosted by ${rank * 2}% in total (×${(1 + 0.02 * rank).toFixed(2)}). Includes passive regeneration, Collector, Healer and end-of-wave kingdom healing.`,
    cost: rank + 1,
    parent: rank === 1 ? "healingParadise" : `safe-${rank - 1}`,
    x: 330 + (rank - 1) * 260,
    y: 1110,
    branch: "healing",
  });
for (let rank = 1; rank <= 3; rank++)
  fixed.push({
    id: `lumberjack-${rank}`,
    name: ["Lumberjack blessing", "Seasoned axes", "Lumberjack mastery"][
      rank - 1
    ],
    description: [
      "After 3 Lumberjack purchases: all Lumberjacks gain 25% maximum and current health.",
      "After 5 Lumberjack purchases: all Lumberjacks gain +2 base damage.",
      "After 10 Lumberjack purchases: trees drop 2–10 XP, chopping is twice as fast, and Lumberjacks deal ×1.5 damage to every target while below 30% health.",
    ][rank - 1],
    cost: rank === 2 ? 2 : 1,
    purchases: [3, 5, 10][rank - 1],
    parent: rank === 1 ? null : `lumberjack-${rank - 1}`,
    branch: "forestry",
    x: 0,
    y: 0,
  });
export type Discovery = string;
export function researchNode(id: string): ResearchNode | undefined {
  if (id === "addition" || id === "split" || id === "division")
    return {
      id,
      name:
        id === "split"
          ? "Divide a digit"
          : id === "division"
            ? "Division"
            : "Addition",
      description:
        id === "split"
          ? "Available by default: split one number into two positive parts in the calculator."
          : "Basic operation.",
      cost: 0,
      parent: id === "division" ? "multiplication" : null,
      x: 0,
      y: 0,
      branch: "math",
    };
  const node = fixed.find((n) => n.id === id);
  if (node) return node;
  const match =
    /^(discount|collectorLuck|formation|math|splitEfficiency)-(\d+)$/.exec(id);
  if (!match) return;
  const rank = Number(match[2]);
  if (!Number.isSafeInteger(rank) || rank < 1) return;
  const limits: Record<string, number> = {
    discount: 5,
    collectorLuck: 3,
    formation: 3,
    math: 5,
    splitEfficiency: 5,
  };
  if (rank > limits[match[1]]) return;
  const kind = match[1],
    previous =
      rank > 1
        ? `${kind}-${rank - 1}`
        : kind === "discount" || kind === "collectorLuck"
          ? "extraExperience"
          : kind === "formation"
            ? "strongerAllies"
            : kind === "math"
              ? "exponents"
              : "minusSlow";
  const properties = {
    discount: {
      name: `Tile economy ${roman(rank)}`,
      description: "Reduce every number-lootbox price by 4 XP (minimum 2).",
      x: 330 + (rank - 1) * 260,
      y: 350,
      branch: "fortune",
    },
    collectorLuck: {
      name: `Collector windfall ${roman(rank)}`,
      description: `Collector XP bobs have ${rank * 2}% chance to grant +3 XP. Maximum 6%.`,
      x: 330 + (rank - 1) * 260,
      y: 500,
      branch: "fortune",
    },
    formation: {
      name: `United front ${roman(rank)}`,
      description: `Formation bonus per trio becomes +${rank + 1} base damage and +${((rank + 1) * 0.1).toFixed(1)} shots/s.`,
      x: 330 + (rank - 1) * 260,
      y: 750,
      branch: "formation",
    },
    math: {
      name: `Applied mathematics ${roman(rank)}`,
      description:
        "Increase every tower’s individual damage cap by 2. Maximum five ranks.",
      x: 850 + (rank - 1) * 260,
      y: 25,
      branch: "math",
    },
    splitEfficiency: {
      name: `Precise calculation ${roman(rank)}`,
      description: `Calculator costs reduced by ${rank * 2}%. Maximum five ranks (10%).`,
      x: 590 + (rank - 1) * 260,
      y: 170,
      branch: "math",
    },
  }[kind as "discount"];
  return {
    id,
    parent: previous,
    rank,
    cost: (kind === "collectorLuck" || kind === "formation"
      ? [3, 6, 10]
      : [2, 3, 5, 7, 9])[rank - 1],
    ...properties,
  } as ResearchNode;
}
export class ResearchSystem {
  points = 0;
  lumberjackPurchases = 0;
  unlocked = new Set<Discovery>(["split"]);
  rank(prefix: string) {
    let rank = 0;
    for (const id of this.unlocked) {
      const m = new RegExp(`^${prefix}-(\\d+)$`).exec(id);
      if (m) rank = Math.max(rank, Number(m[1]));
    }
    return rank;
  }
  get formationRank() {
    return this.unlocked.has("strongerAllies") ? 1 + this.rank("formation") : 0;
  }
  get collectorChance() {
    return 0.02 * Math.min(3, this.rank("collectorLuck"));
  }
  get calculatorFactor() {
    return 1 - 0.02 * Math.min(5, this.rank("splitEfficiency"));
  }
  visibleNodes() {
    const nodes = [...fixed];
    for (const prefix of [
      "discount",
      "collectorLuck",
      "formation",
      "math",
      "splitEfficiency",
    ])
      for (let n = 1; n <= 5; n++) {
        const node = researchNode(`${prefix}-${n}`);
        if (node) nodes.push(node);
      }
    return nodes;
  }
  unlock(id: Discovery) {
    const n = researchNode(id);
    if (!n) throw new Error("Unknown discovery.");
    if (this.unlocked.has(id)) throw new Error("Already discovered.");
    if (n.parent && !this.unlocked.has(n.parent))
      throw new Error("Research the connected parent first.");
    if (this.lumberjackPurchases < (n.purchases ?? 0))
      throw new Error(
        `Requires ${n.purchases} Lumberjack purchases (${this.lumberjackPurchases} so far).`,
      );
    if (this.points < n.cost) throw new Error("Not enough Research Points.");
    this.points -= n.cost;
    this.unlocked.add(id);
    if (id === "multiplication") this.unlocked.add("division");
  }
  validateSymbol(symbol: string) {
    if (/[×*]/.test(symbol) && !this.unlocked.has("multiplication"))
      throw new Error("Research Multiplication and division first.");
    if (/[÷/]/.test(symbol) && !this.unlocked.has("multiplication"))
      throw new Error("Research Multiplication and division first.");
    if (symbol.includes("^") && !this.unlocked.has("exponents"))
      throw new Error("Research Exponents first.");
  }
}

/** Five disciplines radiate from a shared center; sibling branches fan apart. */
export function researchLayout(nodes: ResearchNode[]) {
  const placed: ResearchNode[] = [];
  const roots = nodes.filter((n) => !n.parent);
  const place = (
    node: ResearchNode,
    angle: number,
    depth: number,
    spread: number,
  ) => {
    const radius = 270 + (depth - 1) * 245;
    placed.push({
      ...node,
      x: Math.cos(angle) * radius - 90,
      y: Math.sin(angle) * radius - 43,
    });
    const children = nodes.filter((n) => n.parent === node.id);
    children.forEach((child, i) =>
      place(
        child,
        angle + (i - (children.length - 1) / 2) * spread,
        depth + 1,
        spread * 0.6,
      ),
    );
  };
  roots.forEach((root, i) =>
    place(root, -Math.PI / 2 + (i * Math.PI * 2) / roots.length, 1, 0.54),
  );
  const left = Math.min(-100, ...placed.map((n) => n.x)) - 40;
  const top = Math.min(-60, ...placed.map((n) => n.y)) - 40;
  return {
    nodes: placed.map((n) => ({ ...n, x: n.x - left, y: n.y - top })),
    center: { x: -left, y: -top },
    width: Math.max(...placed.map((n) => n.x + 180)) - left + 40,
    height: Math.max(...placed.map((n) => n.y + 86)) - top + 40,
  };
}
