import { SURGE } from "../data/campaign";
export class AbilitySystem {
  remaining = 0;
  cooldown = 0;
  activate() {
    if (this.cooldown > 0) throw new Error("Numerical Surge is recharging.");
    this.remaining = SURGE.duration;
    this.cooldown = SURGE.cooldown;
  }
  update(dt: number) {
    this.remaining = Math.max(0, this.remaining - dt);
    this.cooldown = Math.max(0, this.cooldown - dt);
  }
  get haste() {
    return this.remaining > 0 ? SURGE.multiplier : 1;
  }
}
