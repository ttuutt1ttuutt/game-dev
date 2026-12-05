import Phaser from "phaser";
import { BattleScene } from "./scenes/BattleScene";
import "./style.css";
new Phaser.Game({
  type: Phaser.AUTO,
  parent: "game",
  width: 1120,
  height: 680,
  backgroundColor: "#192e32",
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  scene: [BattleScene],
  render: { antialias: true },
});
