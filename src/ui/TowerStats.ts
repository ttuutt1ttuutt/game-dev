import {
  CLASSES,
  DEATH_BURST,
  ICE,
  SUPPORT,
  attackSpeedLabel,
  towerDeathDamage,
} from "../data/campaign";
import type { Digit } from "../entities/Digit";
import type { GameSession } from "../systems/GameSession";
import type { Icon } from "./elements";
export type TowerStat = { icon: Icon; label: string; value: string };
const number = (n: number) => String(Number(n.toFixed(2)));
const entry = (
  icon: Icon,
  label: string,
  value: string | number,
): TowerStat => ({
  icon,
  label,
  value: typeof value === "number" ? number(value) : value,
});
const isAttacker = (d: Digit) => !["collector", "healer"].includes(d.kind);
function healing(d: Digit, g: GameSession): TowerStat[] {
  const healer = d.kind === "healer",
    multiplier = g.support.healingMultiplier;
  return [
    entry(
      "range",
      "Heal radius",
      healer ? SUPPORT.healerRadius : SUPPORT.collectorRadius,
    ),
    entry(
      "base",
      "Tower healing",
      `${number(100 * (healer ? SUPPORT.healerPercent : SUPPORT.collectorPercent) * multiplier)}% / ${healer ? SUPPORT.healerInterval : SUPPORT.collectorInterval}s`,
    ),
    ...(healer
      ? [
          entry(
            "base",
            "Kingdom healing",
            `${number(100 * SUPPORT.healerKingdomPercent * multiplier)}% / ${SUPPORT.healerInterval}s`,
          ),
        ]
      : []),
  ];
}
export function towerOverviewStats(d: Digit, g: GameSession): TowerStat[] {
  if (d.kind === "collector")
    return [
      entry("tiles", "Collect radius", d.pickupRadius),
      entry("speed", "Move speed", d.speed),
    ];
  if (d.kind === "healer")
    return [...healing(d, g), entry("speed", "Move speed", d.speed)];
  return [
    entry("damage", "Damage", d.damage),
    entry("speed", "Move speed", d.speed),
  ];
}
export function towerFullStats(d: Digit, g: GameSession): TowerStat[] {
  const c = CLASSES[d.kind],
    stats: TowerStat[] = [
      entry("damage", "Damage", d.damage),
      entry("base", "Health", `${number(d.health)} / ${number(d.maxHealth)}`),
    ];
  if (d.speed > 0) stats.push(entry("speed", "Move speed", d.speed));
  if (d.pickupRadius > 0)
    stats.push(entry("tiles", "Collect radius", d.pickupRadius));
  if (isAttacker(d)) {
    if (c.damage > 0) stats.push(entry("damage", "Base damage", c.damage));
    if (d.damageCap > 0) stats.push(entry("damage", "Damage cap", d.damageCap));
    if (d.attackInterval > 0)
      stats.push(
        entry(
          "speed",
          "Attack speed",
          attackSpeedLabel(d.attackInterval / g.ability.haste),
        ),
      );
    if (d.range > 0) stats.push(entry("range", "Attack range", d.range));
    if (c.pierce > 0)
      stats.push(
        entry("damage", "Armour piercing", `${number(c.pierce * 100)}%`),
      );
    if (d.volleySize > 1)
      stats.push(entry("damage", "Projectiles", d.volleySize));
    if (d.formationDamage > 0)
      stats.push(
        entry("damage", "Formation damage", `+${number(d.formationDamage)}`),
      );
    if (d.formationRate > 0)
      stats.push(
        entry(
          "speed",
          "Formation fire bonus",
          `+${number(d.formationRate * c.interval * 100)}%`,
        ),
      );
    if (d.slowsOnHit)
      stats.push(
        entry(
          "speed",
          "Subtraction slow",
          `${d.grid[2]}% · max ${Math.min(95, d.grid[2]! * 5)}% · 4s`,
        ),
      );
  }
  if (d.kind === "collector" || d.kind === "healer")
    stats.push(...healing(d, g));
  if (d.kind === "collector" && g.research.collectorChance > 0)
    stats.push(
      entry(
        "experience",
        "Windfall chance",
        `${number(g.research.collectorChance * 100)}%`,
      ),
    );
  if (d.kind === "ice")
    stats.push(
      entry("speed", "Frost slow", `${number((1 - ICE.slow) * 100)}%`),
      entry("range", "Frost radius", ICE.radius),
      entry("damage", "Frost damage", `${number(ICE.dps)} / s`),
      entry("speed", "Frost duration", `${ICE.duration}s`),
    );
  if (d.kind === "lumberjack")
    stats.push(
      entry("range", "Cleave angle", "90°"),
      entry("damage", "Tree damage", d.treeDamage),
      entry(
        "speed",
        "Tree slices",
        `${number((d.lumberjackMastery ? 2 : 1) / d.attackInterval)} / s`,
      ),
      entry(
        "experience",
        "Tree experience",
        d.lumberjackMastery ? "2–10 XP" : "2–4 XP",
      ),
      entry("energy", "Energy per slice", 4),
    );
  stats.push(
    entry(
      "base",
      "Regeneration",
      `${number(0.5 * g.support.healingMultiplier)} HP / s`,
    ),
  );
  const burst = towerDeathDamage(c.cost);
  if (burst > 0)
    stats.push(
      entry("damage", "Death burst", burst),
      entry("range", "Burst radius", DEATH_BURST.radius),
    );
  return stats;
}
