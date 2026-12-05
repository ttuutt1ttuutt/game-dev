import Phaser from "phaser";
import { PATH } from "../data/balance";
export function drawTerrain(g: Phaser.GameObjects.Graphics) {
  g.lineStyle(1, 0x304b44, 0.65);
  for (let x = 28; x < 830; x += 34)
    for (let y = 100; y < 500; y += 34) {
      g.fillStyle(0x426151, 0.35);
      g.fillCircle(x, y, 1);
    }
  for (const [x, y, r] of [
    [70, 155, 30],
    [116, 150, 22],
    [570, 440, 32],
    [605, 464, 20],
    [738, 125, 24],
    [75, 440, 22],
  ]) {
    g.fillStyle(0x28473b);
    g.fillCircle(x, y, r);
    g.fillStyle(0x355742);
    g.fillCircle(x - 5, y - 7, r * 0.65);
  }
  g.lineStyle(52, 0x152e2c);
  g.beginPath();
  g.moveTo(PATH[0].x, PATH[0].y);
  for (const p of PATH.slice(1)) g.lineTo(p.x, p.y);
  g.strokePath();
  g.lineStyle(40, 0x7a8161);
  g.beginPath();
  g.moveTo(PATH[0].x, PATH[0].y);
  for (const p of PATH.slice(1)) g.lineTo(p.x, p.y);
  g.strokePath();
  g.lineStyle(2, 0xa6aa7b, 0.4);
  g.beginPath();
  g.moveTo(PATH[0].x, PATH[0].y);
  for (const p of PATH.slice(1)) g.lineTo(p.x, p.y);
  g.strokePath();
}
