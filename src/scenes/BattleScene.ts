import Phaser from "phaser";
import { BALANCE, PATH } from "../data/balance";
import { CombatSystem } from "../systems/CombatSystem";
import { FormulaEditor } from "../ui/FormulaEditor";
export class BattleScene extends Phaser.Scene {
  private combat = new CombatSystem();
  private ink!: Phaser.GameObjects.Graphics;
  private stats!: Phaser.GameObjects.Text;
  private status!: Phaser.GameObjects.Text;
  private counter!: Phaser.GameObjects.Text;
  private numeral!: Phaser.GameObjects.Text;
  private paused = false;
  private accumulator = 0;
  private rangeVisible = true;
  constructor() {
    super("battle");
  }
  private label(
    x: number,
    y: number,
    text: string,
    size = 14,
    color = "#dfeadf",
  ) {
    return this.add.text(x, y, text, {
      fontFamily: "Arial, sans-serif",
      fontSize: size,
      color,
    });
  }
  private button(x: number, y: number, text: string, action: () => void) {
    const b = this.label(x, y, text, 13, "#c9eaa4")
      .setPadding(12, 10)
      .setBackgroundColor("#314b47")
      .setInteractive({ useHandCursor: true });
    b.on("pointerdown", action);
    b.on("pointerover", () => b.setAlpha(0.75));
    b.on("pointerout", () => b.setAlpha(1));
    return b;
  }
  create() {
    this.combat = new CombatSystem();
    this.paused = false;
    this.accumulator = 0;
    this.ink = this.add.graphics();
    const editor = new FormulaEditor(this.combat.digit);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => editor.destroy());
    this.label(28, 22, "SECTOR 01  /  THE VERDANT PASS", 12, "#bbcebc");
    this.status = this.label(28, 49, "", 15);
    this.counter = this.label(580, 24, "", 12, "#bbcebc");
    this.label(30, 526, "INCOMING", 11, "#a7c3b7");
    this.label(30, 546, "12 scouts • steady movement • 40 health", 13);
    this.label(870, 33, "YOUR DEFENDER", 11, "#bce982");
    this.label(870, 62, "Seven", 32);
    this.label(870, 108, "BALANCED DIGIT", 11, "#a7c3b7");
    this.label(
      870,
      151,
      "A steady hand at the frontier.\nAutomatically targets the enemy\nfurthest along the trail.",
      13,
      "#b3c6bd",
    ).setLineSpacing(7);
    this.stats = this.label(
      870,
      236,
      "DAMAGE                     14\n\nATTACK INTERVAL    0.65 s\n\nRANGE                        162",
      13,
    );
    this.label(870, 365, "FIELD NOTES", 11, "#bce982");
    this.label(
      870,
      392,
      "The dotted circle is Seven’s\nreach. Watch the trail light up\nwhen a scout comes close.",
      13,
      "#b3c6bd",
    ).setLineSpacing(7);
    this.button(870, 487, "Restart", () => this.scene.restart());
    const pause = this.button(970, 487, "Pause", () => {
      this.paused = !this.paused;
      pause.setText(this.paused ? "Resume" : "Pause");
    });
    this.label(870, 551, "MILESTONE 2 / FORMULA WORKSHOP", 10, "#8da79e");
    this.numeral = this.label(330, 294, "7", 52, "#d8f4ad")
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true });
    this.numeral.on(
      "pointerdown",
      () => (this.rangeVisible = !this.rangeVisible),
    );
    this.label(330, 349, "SEVEN", 10, "#cbe5b6").setOrigin(0.5);
  }
  update(_time: number, delta: number) {
    if (!this.paused) {
      this.accumulator += Math.min(delta / 1000, 0.25);
      while (this.accumulator >= 1 / 60) {
        for (const event of this.combat.update(1 / 60)) {
          if (event.type === "shot") {
            this.tweens.add({
              targets: this.numeral,
              scaleX: 1.16,
              scaleY: 0.9,
              duration: 90,
              yoyo: true,
            });
          } else {
            const flash = this.add.circle(
              event.x,
              event.y,
              event.type === "defeat" ? 13 : 7,
              event.type === "escape" ? 0xef9477 : 0xd9f2a5,
            );
            this.tweens.add({
              targets: flash,
              alpha: 0,
              scale: 2.5,
              duration: 280,
              onComplete: () => flash.destroy(),
            });
          }
        }
        this.accumulator -= 1 / 60;
      }
    }
    this.draw();
    const c = this.combat;
    this.status.setText(
      c.outcome === "won"
        ? "PASS SECURED  /  All scouts cleared"
        : c.outcome === "lost"
          ? "BASE LOST  /  Restart to try again"
          : this.paused
            ? "PAUSED  /  Take a breather"
            : "SCOUT PATROL  /  Defend the base",
    );
    this.stats.setText(
      `DAMAGE                     ${c.digit.damage.toFixed(2)}\n\nATTACK INTERVAL    ${c.digit.attackInterval.toFixed(2)} s\n\nRANGE                        ${c.digit.range.toFixed(0)}`,
    );
    this.counter.setText(
      `BASE ${c.baseHealth}/${BALANCE.baseHealth}     CLEARED ${c.defeated}/${BALANCE.enemyCount}`,
    );
  }
  private draw() {
    const g = this.ink;
    g.clear();
    g.fillStyle(0x182d30);
    g.fillRect(842, 0, 278, 600);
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
    if (this.rangeVisible) {
      g.fillStyle(0xbce982, 0.035);
      g.fillCircle(330, 300, this.combat.digit.range);
      g.lineStyle(1, 0xbce982, 0.35);
      g.strokeCircle(330, 300, this.combat.digit.range);
    }
    g.fillStyle(0x112c2a);
    g.fillEllipse(330, 326, 72, 25);
    g.fillStyle(0x426c51);
    g.fillCircle(330, 300, 33);
    g.lineStyle(2, 0xc3e590);
    g.strokeCircle(330, 300, 33);
    g.fillStyle(0x193b38);
    g.fillRoundedRect(772, 328, 59, 74, 12);
    g.lineStyle(2, 0x9ccba0);
    g.strokeRoundedRect(772, 328, 59, 74, 12);
    g.fillStyle(0xc4e99c);
    g.fillTriangle(787, 370, 801, 343, 815, 370);
    g.fillRect(797, 367, 8, 17);
    for (const e of this.combat.enemies) {
      g.fillStyle(0x102523, 0.4);
      g.fillEllipse(e.x, e.y + 15, 31, 12);
      g.fillStyle(0xe18b70);
      g.fillRoundedRect(e.x - 13, e.y - 13, 26, 26, 8);
      g.fillStyle(0x422f35);
      g.fillCircle(e.x - 5, e.y - 2, 2);
      g.fillCircle(e.x + 5, e.y - 2, 2);
      g.fillStyle(0x172f2b);
      g.fillRect(e.x - 15, e.y - 23, 30, 3);
      g.fillStyle(0xe8c293);
      g.fillRect(e.x - 15, e.y - 23, (30 * e.health) / BALANCE.enemyHealth, 3);
    }
    for (const p of this.combat.projectiles) {
      g.fillStyle(0xcff792, 0.18);
      g.fillCircle(p.x, p.y, 9);
      g.fillStyle(0xd8f6a7);
      g.fillCircle(p.x, p.y, 4);
    }
  }
}
