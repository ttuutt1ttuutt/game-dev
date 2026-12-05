import { Enemy } from "./Enemy";
export interface Projectile {
  x: number;
  y: number;
  target: Enemy;
  damage: number;
}
