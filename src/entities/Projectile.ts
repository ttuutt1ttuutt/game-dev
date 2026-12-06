import { Enemy } from "./Enemy";
import { Digit } from "./Digit";
export interface Projectile {
  x: number;
  y: number;
  target: Enemy;
  damage: number;
  source: Digit;
  divided?: boolean;
  slowOnHit?: boolean;
  slowAmount?: number;
  bounceTargets?: number;
  bounceFraction?: number;
  bounceDamage?: number;
  visited?: Set<Enemy>;
}
