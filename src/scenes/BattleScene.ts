import Phaser from "phaser";
import { BALANCE } from "../data/balance";
import { CLASSES, ENEMIES, SITES, WAVES } from "../data/campaign";
import { GameSession } from "../systems/GameSession";
import { BattlePanel } from "../ui/BattlePanel";
import { FormulaEditor } from "../ui/FormulaEditor";
import { drawTerrain } from "./drawTerrain";
import type { Digit } from "../entities/Digit";
export class BattleScene extends Phaser.Scene {
  private session!: GameSession;
  private ink!: Phaser.GameObjects.Graphics;
  private panel!: BattlePanel;
  private editor?: FormulaEditor;
  private status!: Phaser.GameObjects.Text;
  private stats!: Phaser.GameObjects.Text;
  private boss!: Phaser.GameObjects.Text;
  private numerals = new Map<Digit, Phaser.GameObjects.Text>();
  private accumulator = 0;
  private lastWave = -1;
  private progressionSignature = "";
  private recorded = false;
  private resultScreen?: Phaser.GameObjects.Container;
  private victories = 0;
  private recordLabel!: Phaser.GameObjects.Text;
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
  create() {
    this.session = new GameSession();
    this.accumulator = 0;
    this.lastWave = -1;
    this.recorded = false;
    this.resultScreen = undefined;
    this.progressionSignature = "";
    this.numerals = new Map();
    try {
      const saved = Number(localStorage.getItem("digit-frontier-wins") ?? 0);
      this.victories =
        Number.isFinite(saved) && saved > 0 ? Math.floor(saved) : 0;
    } catch {
      this.victories = 0;
    }
    this.recordLabel = this.label(
      870,
      575,
      `Local victories: ${this.victories}`,
      11,
      "#b3c6bd",
    );
    this.ink = this.add.graphics().setDepth(-1);
    this.status = this.label(28, 24, "", 15);
    this.boss = this.label(260, 72, "", 13, "#f1cc75");
    this.label(870, 28, "DIGIT FRONTIER", 16, "#bce982");
    this.label(870, 60, "THE VERDANT PASS", 11, "#b3c6bd");
    this.stats = this.label(870, 110, "", 14);
    this.stats.setLineSpacing(10);
    this.label(
      870,
      420,
      "Select a numbered site.\nManage your team below.\nEdit formulas below.\n\nGold ring = boss charge\nPurple = fast runner\nSteel = 8 armour",
      13,
      "#b3c6bd",
    ).setLineSpacing(6);
    this.panel = new BattlePanel(
      this.session,
      () => this.scene.restart(),
      () => this.select(),
    );
    this.select();
    SITES.forEach((p, i) => {
      const zone = this.add
        .zone(p.x, p.y, 68, 68)
        .setInteractive({ useHandCursor: true });
      zone.on("pointerdown", () => {
        this.session.selected = i;
        this.select();
      });
      this.label(p.x, p.y + 41, `SITE ${i + 1}`, 9, "#c4d4c2").setOrigin(0.5);
    });
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.panel.destroy();
      this.editor?.destroy();
    });
  }
  private select() {
    this.editor?.destroy();
    this.editor = undefined;
    if (this.session.digit)
      this.editor = new FormulaEditor(this.session.digit, this.session);
    this.panel.sync();
  }
  update(_time: number, delta: number) {
    const s = this.session;
    if (!s) return;
    if (!s.paused) {
      this.accumulator += Math.min(delta / 1000, 0.25) * s.speed;
      while (this.accumulator >= 1 / 60) {
        for (const e of s.update(1 / 60)) {
          if (e.type === "shot" && e.digit) {
            const n = this.numerals.get(e.digit);
            if (n)
              this.tweens.add({
                targets: n,
                scaleX: 1.15,
                scaleY: 0.9,
                duration: 80,
                yoyo: true,
              });
          } else {
            const c =
              e.type === "escape"
                ? 0xef9477
                : e.type === "level"
                  ? 0x83dbef
                  : 0xd9f2a5;
            const particle = this.add.circle(
              e.x,
              e.y,
              e.type === "defeat" ? 12 : 5,
              c,
            );
            this.tweens.add({
              targets: particle,
              alpha: 0,
              scale: 3,
              duration: 280,
              onComplete: () => particle.destroy(),
            });
            if (
              e.type === "level" ||
              (e.type === "hit" && (e.amount ?? 0) > 20)
            ) {
              const t = this.label(
                e.x,
                e.y,
                e.type === "level"
                  ? "LEVEL UP"
                  : `${Math.round(e.amount ?? 0)}`,
                12,
              );
              this.tweens.add({
                targets: t,
                y: e.y - 32,
                alpha: 0,
                duration: 600,
                onComplete: () => t.destroy(),
              });
            }
          }
        }
        this.accumulator -= 1 / 60;
      }
    }
    if (s.waves.index !== this.lastWave) {
      this.lastWave = s.waves.index;
      const t = this.label(
        410,
        145,
        `WAVE ${s.waves.index + 1} · ${s.waves.current.name.toUpperCase()}`,
        21,
        "#d8f4ad",
      ).setOrigin(0.5);
      this.tweens.add({
        targets: t,
        alpha: 0,
        y: 120,
        delay: 1700,
        duration: 700,
        onComplete: () => t.destroy(),
      });
    }
    const progression = s.combat.digits
      .map((d) => `${d.site}:${d.rank}:${d.specialization}`)
      .join("|");
    if (
      this.progressionSignature &&
      progression !== this.progressionSignature &&
      s.digit
    ) {
      const effect = this.add.circle(s.digit.x, s.digit.y, 35, 0xc9eaa4, 0.3);
      this.tweens.add({
        targets: effect,
        scale: 2,
        alpha: 0,
        duration: 600,
        onComplete: () => effect.destroy(),
      });
    }
    this.progressionSignature = progression;
    this.draw();
    this.panel.sync();
    this.editor?.sync();
    if (s.outcome !== "active" && !this.resultScreen) {
      const won = s.outcome === "won";
      this.resultScreen = this.add.container(420, 290).setDepth(10);
      const shade = this.add
        .rectangle(0, 0, 620, 200, 0x102523, 0.96)
        .setStrokeStyle(2, won ? 0xbce982 : 0xef9477);
      const heading = this.label(
        0,
        -50,
        won ? "THE FRONTIER HOLDS" : "THE BASE HAS FALLEN",
        27,
        won ? "#c9eaa4" : "#ef9477",
      ).setOrigin(0.5);
      const summary = this.label(
        0,
        0,
        `${s.combat.defeated} enemies stopped · Base ${s.combat.baseHealth}/${BALANCE.baseHealth}`,
        16,
      ).setOrigin(0.5);
      const hint = this.label(
        0,
        45,
        "Use Restart expedition above to play again.",
        14,
        "#b3c6bd",
      ).setOrigin(0.5);
      this.resultScreen.add([shade, heading, summary, hint]);
    }
    this.status.setText(
      s.outcome === "won"
        ? "VICTORY · THE FRONTIER HOLDS"
        : s.outcome === "lost"
          ? "DEFEAT · BASE LOST"
          : s.paused
            ? "PAUSED"
            : s.waves.active
              ? `WAVE ${s.waves.index + 1}/${WAVES.length} · ${s.waves.current.name.toUpperCase()}`
              : "PREPARE YOUR DEFENCE · START THE NEXT WAVE",
    );
    const d = s.digit;
    this.stats.setText(
      d
        ? `${CLASSES[d.kind].name.toUpperCase()} ${CLASSES[d.kind].numeral}\nLevel ${d.level} · Rank ${d.rank}\nXP ${d.xp}/${d.xpNeeded}\n\nDamage    ${d.damage.toFixed(1)}\nInterval    ${d.attackInterval.toFixed(2)} s\nRange       ${d.range.toFixed(0)}\n\nBase          ${s.combat.baseHealth}/${BALANCE.baseHealth}\nEnergy       ${s.energy}\nResearch   ${s.research.points}`
        : `SITE ${s.selected + 1}\n\nEmpty deployment site.\nChoose a class above.\n\nBase          ${s.combat.baseHealth}/${BALANCE.baseHealth}\nEnergy       ${s.energy}`,
    );
    if (s.outcome === "won" && !this.recorded) {
      this.recorded = true;
      try {
        this.victories++;
        this.recordLabel.setText(`Local victories: ${this.victories}`);
        localStorage.setItem("digit-frontier-wins", String(this.victories));
      } catch {
        /* Storage is optional. */
      }
    }
  }
  private draw() {
    const g = this.ink,
      s = this.session;
    g.clear();
    g.fillStyle(0x182d30);
    g.fillRect(842, 0, 278, 600);
    drawTerrain(g);
    const selected = s.digit;
    if (selected) {
      g.fillStyle(0xbce982, 0.04);
      g.fillCircle(selected.x, selected.y, selected.range);
      g.lineStyle(1, 0xbce982, 0.4);
      g.strokeCircle(selected.x, selected.y, selected.range);
    }
    SITES.forEach((p, i) => {
      const d = s.combat.digits.find((x) => x.site === i),
        color = d ? CLASSES[d.kind].color : 0x6d8e80;
      g.fillStyle(0x102923);
      g.fillCircle(p.x, p.y, 30);
      g.lineStyle(
        i === s.selected ? 3 : 1,
        i === s.selected ? 0xe8f5c8 : color,
        0.9,
      );
      g.strokeCircle(p.x, p.y, 30);
      if (!d) {
        g.lineStyle(2, 0x6d8e80);
        g.lineBetween(p.x - 7, p.y, p.x + 7, p.y);
        g.lineBetween(p.x, p.y - 7, p.x, p.y + 7);
      }
    });
    for (const d of s.combat.digits) {
      const c = CLASSES[d.kind];
      g.fillStyle(c.color, 0.18);
      g.fillCircle(d.x, d.y, 27);
      if (s.ability.remaining > 0) {
        g.lineStyle(3, 0x83dbef, 0.65);
        g.strokeCircle(d.x, d.y, 36 + Math.sin(this.time.now / 130) * 3);
      }
      if (!this.numerals.has(d)) {
        const n = this.label(
          d.x,
          d.y - 4,
          c.numeral,
          44,
          `#${c.color.toString(16)}`,
        ).setOrigin(0.5);
        this.numerals.set(d, n);
        this.label(d.x + 3, d.y + 3, "••", 10, "#102923");
      }
      g.fillStyle(0x102923);
      g.fillCircle(d.x + 7, d.y + 4, 2);
      g.fillCircle(d.x + 14, d.y + 4, 2);
    }
    g.fillStyle(0x193b38);
    g.fillRoundedRect(772, 328, 59, 74, 12);
    g.lineStyle(2, 0x9ccba0);
    g.strokeRoundedRect(772, 328, 59, 74, 12);
    g.fillStyle(0xc4e99c);
    g.fillTriangle(787, 370, 801, 343, 815, 370);
    g.fillRect(797, 367, 8, 17);
    g.fillStyle(0x102923);
    g.fillRect(772, 410, 59, 5);
    g.fillStyle(0xbce982);
    g.fillRect(772, 410, (59 * s.combat.baseHealth) / BALANCE.baseHealth, 5);
    let bossEnemy;
    for (const e of s.combat.enemies) {
      const config = ENEMIES[e.kind],
        r = e.kind === "boss" ? 27 : e.kind === "armored" ? 17 : 13;
      g.fillStyle(0x102523, 0.4);
      g.fillEllipse(e.x, e.y + r, r * 2 + 7, 12);
      g.fillStyle(config.color);
      if (e.kind === "fast")
        g.fillTriangle(e.x + r, e.y, e.x - r, e.y - r, e.x - r, e.y + r);
      else
        g.fillRoundedRect(
          e.x - r,
          e.y - r,
          r * 2,
          r * 2,
          e.kind === "armored" ? 2 : 8,
        );
      if (e.kind === "armored" || e.kind === "boss") {
        g.lineStyle(3, 0x52667a);
        g.strokeRect(e.x - r, e.y - r, r * 2, r * 2);
      }
      if (e.kind === "boss") {
        bossEnemy = e;
        g.fillStyle(0xf8df86);
        g.fillTriangle(e.x - r, e.y - r, e.x - r, e.y - r - 12, e.x, e.y - r);
        g.fillTriangle(e.x, e.y - r, e.x + r, e.y - r - 12, e.x + r, e.y - r);
        if (e.warning || e.charging) {
          g.lineStyle(4, 0xffd778, 0.5 + Math.sin(this.time.now / 70) * 0.4);
          g.strokeCircle(e.x, e.y, r + 12);
        }
      }
      g.fillStyle(0x422f35);
      g.fillCircle(e.x - 5, e.y - 2, 2);
      g.fillCircle(e.x + 5, e.y - 2, 2);
      g.fillStyle(0x172f2b);
      g.fillRect(e.x - r, e.y - r - 10, r * 2, 3);
      g.fillStyle(0xe8c293);
      g.fillRect(e.x - r, e.y - r - 10, (r * 2 * e.health) / e.maxHealth, 3);
    }
    this.boss.setText(
      bossEnemy
        ? `THE NULL KING · ${Math.ceil(bossEnemy.health)}/${bossEnemy.maxHealth}${bossEnemy.warning ? " · CHARGE INCOMING" : bossEnemy.charging ? " · CHARGING" : ""}`
        : "",
    );
    if (bossEnemy) {
      g.fillStyle(0x102923);
      g.fillRect(200, 100, 440, 7);
      g.fillStyle(0xf1cc75);
      g.fillRect(200, 100, (440 * bossEnemy.health) / bossEnemy.maxHealth, 7);
    }
    for (const p of s.combat.projectiles) {
      g.fillStyle(CLASSES[p.source.kind].color, 0.25);
      g.fillCircle(p.x, p.y, 8);
      g.fillStyle(CLASSES[p.source.kind].color);
      g.fillCircle(p.x, p.y, p.source.kind === "heavy" ? 5 : 3);
    }
  }
}
