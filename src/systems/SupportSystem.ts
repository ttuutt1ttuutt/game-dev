import { SUPPORT } from "../data/campaign";
import { WORLD } from "../data/balance";
import type { Digit } from "../entities/Digit";
import type { CombatSystem, CombatEvent } from "./CombatSystem";
export function kingdomStrength(d: { x: number; y: number }) {
  const distance = Math.hypot(d.x - WORLD.center.x, d.y - WORLD.center.y);
  return distance <= SUPPORT.kingdomInner
    ? 1
    : distance <= SUPPORT.kingdomOuter
      ? SUPPORT.outerStrength
      : 0;
}
export function applyFormations(digits: Digit[], rank: number) {
  for (const d of digits) {
    d.formationDamage = 0;
    d.formationRate = 0;
    d.formationActive = false;
  }
  if (!rank) return;
  const visited = new Set<Digit>();
  for (const first of digits) {
    if (!first.alive || visited.has(first)) continue;
    const group = [first];
    visited.add(first);
    for (let i = 0; i < group.length; i++)
      for (const d of digits)
        if (
          d.alive &&
          !visited.has(d) &&
          Math.hypot(group[i].x - d.x, group[i].y - d.y) <= SUPPORT.formationGap
        ) {
          visited.add(d);
          group.push(d);
        }
    const bonus = Math.floor(group.length / 3) * rank;
    if (!bonus) continue;
    for (const d of group) {
      d.formationActive = true;
      d.formationDamage = bonus;
      d.formationRate = 0.1 * bonus;
    }
  }
}
export class SupportSystem {
  healingMultiplier = 1;
  kingdomHeal = 0;
  private clocks = new Map<Digit, number>();
  private heal(
    d: Digit,
    percent: number,
    events: CombatEvent[],
    maxPercent = Infinity,
  ) {
    if (!d.alive) return;
    const amount = Math.min(
      d.maxHealth - d.health,
      d.maxHealth * Math.min(maxPercent, percent * this.healingMultiplier),
    );
    if (amount > 0) {
      d.health += amount;
      events.push({ type: "heal", x: d.x, y: d.y, digit: d, amount });
    }
  }
  update(dt: number, combat: CombatSystem) {
    const events: CombatEvent[] = [];
    for (const d of combat.digits)
      if (d.alive)
        d.health = Math.min(
          d.maxHealth,
          d.health + 0.5 * dt * this.healingMultiplier,
        );
    for (const source of this.clocks.keys())
      if (!source.alive || !combat.digits.includes(source))
        this.clocks.delete(source);
    for (const source of combat.digits) {
      if (
        !source.alive ||
        (source.kind !== "collector" && source.kind !== "healer")
      )
        continue;
      const healer = source.kind === "healer",
        interval = healer ? SUPPORT.healerInterval : SUPPORT.collectorInterval,
        radius = healer ? SUPPORT.healerRadius : SUPPORT.collectorRadius;
      let clock = (this.clocks.get(source) ?? interval) - dt;
      while (clock <= 0.000001) {
        clock += interval;
        for (const d of combat.digits)
          if (
            d !== source &&
            Math.hypot(d.x - source.x, d.y - source.y) <= radius
          )
            this.heal(
              d,
              healer ? SUPPORT.healerPercent : SUPPORT.collectorPercent,
              events,
            );
        if (
          healer &&
          combat.baseHealth > 0 &&
          Math.hypot(source.x - WORLD.center.x, source.y - WORLD.center.y) <=
            radius
        ) {
          const amount = Math.min(
            100 - combat.baseHealth,
            100 * SUPPORT.healerKingdomPercent * this.healingMultiplier,
          );
          if (amount > 0) {
            combat.baseHealth += amount;
            events.push({ type: "heal", ...WORLD.center, amount });
          }
        }
      }
      this.clocks.set(source, clock);
    }
    return events;
  }
  endWave(combat: CombatSystem) {
    const events: CombatEvent[] = [];
    for (const d of combat.digits)
      this.heal(
        d,
        this.kingdomHeal * kingdomStrength(d),
        events,
        0.3 * kingdomStrength(d),
      );
    return events;
  }
}
