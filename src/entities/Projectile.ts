import { Enemy } from "./Enemy";
import { Digit } from "./Digit";
export interface Projectile {
  x: number;
  y: number;
  target: Enemy;
  damage: number;
  source: Digit;
}
