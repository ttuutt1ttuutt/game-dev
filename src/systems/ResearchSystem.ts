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
  branch: "math" | "fortune" | "formation";
  rank?: number;
}
const fixed: ResearchNode[] = [
  {
    id: "multiplication",
    name: "Multiplication",
    description: "Unlock × in tower equations and the calculator.",
    cost: 2,
    parent: null,
    x: 70,
    y: 70,
    branch: "math",
  },
  {
    id: "division",
    name: "Division",
    description:
      "Unlock ÷. Fractional tower additions are allowed; calculator outputs must be whole tiles.",
    cost: 3,
    parent: "multiplication",
    x: 330,
    y: 25,
    branch: "math",
  },
  {
    id: "split",
    name: "Divide a digit",
    description:
      "Unlock minus-sign splitting in the calculator: N becomes two positive tiles summing to N.",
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
    cost: 4,
    parent: "division",
    x: 590,
    y: 25,
    branch: "math",
  },
  {
    id: "extraExperience",
    name: "Experience echoes",
    description:
      "Each defeated enemy has a separate 10% chance to drop one extra 1-XP bob.",
    cost: 2,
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
    cost: 2,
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
    description: `Unlock ${200 + tier * 200}-HP walls for ${[175, 250, 350][tier - 1]} Energy each. Existing walls stay unchanged.`,
    cost: tier + 1,
    parent: tier === 1 ? "healingParadise" : `walls-${tier - 1}`,
    x: 330 + (tier - 1) * 260,
    y: 1340,
    branch: "formation",
  });
fixed.push({
  id: "healingParadise",
  name: "Healing Paradise",
  description:
    "Increase maximum and current health of all living towers by 10. New towers also receive +10 maximum HP.",
  cost: 2,
  parent: null,
  x: 70,
  y: 1160,
  branch: "formation",
});
for (let rank = 1; rank <= 4; rank++)
  fixed.push({
    id: `safe-${rank}`,
    name: `Safe and sound ${roman(rank)}`,
    description: `All healing amounts are boosted by ${rank * 2}% in total (×${(1 + 0.02 * rank).toFixed(2)}). Includes Collector, Healer and end-of-wave kingdom healing.`,
    cost: rank + 1,
    parent: rank === 1 ? "healingParadise" : `safe-${rank - 1}`,
    x: 330 + (rank - 1) * 260,
    y: 1110,
    branch: "formation",
  });
export type Discovery = string;
export function researchNode(id: string): ResearchNode | undefined {
  if (id === "addition")
    return {
      id,
      name: "Addition",
      description: "Basic addition.",
      cost: 0,
      parent: null,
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
  if (!Number.isSafeInteger(rank) || rank < 1 || rank > 1000000) return;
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
              : "split";
  const properties = {
    discount: {
      name: `Tile economy ${roman(rank)}`,
      description: "Reduce every number-tile shop price by 1 XP (minimum 1).",
      x: 330 + (rank - 1) * 260,
      y: 350,
      branch: "fortune",
    },
    collectorLuck: {
      name: `Collector windfall ${roman(rank)}`,
      description: `Collector XP bobs have ${(100 * (1 - 0.98 ** rank)).toFixed(2)}% chance to grant +3 XP. First rank: 2%.`,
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
        "Increase every tower’s damage-input limit by 1. Repeatable without a final tier.",
      x: 850 + (rank - 1) * 260,
      y: 25,
      branch: "math",
    },
    splitEfficiency: {
      name: `Precise calculation ${roman(rank)}`,
      description: `Calculator costs reduced by ${(100 * (1 - 0.98 ** rank)).toFixed(2)}%. First rank: 2%; diminishing returns.`,
      x: 590 + (rank - 1) * 260,
      y: 170,
      branch: "math",
    },
  }[kind as "discount"];
  return {
    id,
    parent: previous,
    rank,
    cost: rank + (kind === "math" ? 4 : kind === "splitEfficiency" ? 2 : 1),
    ...properties,
  } as ResearchNode;
}
export class ResearchSystem {
  points = 0;
  unlocked = new Set<Discovery>();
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
    return 1 - 0.98 ** this.rank("collectorLuck");
  }
  get calculatorFactor() {
    return 0.98 ** this.rank("splitEfficiency");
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
      for (let n = 1; n <= this.rank(prefix) + 3; n++)
        nodes.push(researchNode(`${prefix}-${n}`)!);
    return nodes;
  }
  unlock(id: Discovery) {
    const n = researchNode(id);
    if (!n) throw new Error("Unknown discovery.");
    if (this.unlocked.has(id)) throw new Error("Already discovered.");
    if (n.parent && !this.unlocked.has(n.parent))
      throw new Error("Research the connected parent first.");
    if (this.points < n.cost) throw new Error("Not enough Research Points.");
    this.points -= n.cost;
    this.unlocked.add(id);
  }
  validateSymbol(symbol: string) {
    if (/[×*]/.test(symbol) && !this.unlocked.has("multiplication"))
      throw new Error("Research Multiplication first.");
    if (/[÷/]/.test(symbol) && !this.unlocked.has("division"))
      throw new Error("Research Division first.");
    if (symbol.includes("^") && !this.unlocked.has("exponents"))
      throw new Error("Research Exponents first.");
  }
}
