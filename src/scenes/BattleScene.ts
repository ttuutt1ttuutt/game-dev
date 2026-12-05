import Phaser from "phaser";
import { WORLD, BALANCE, type Point } from "../data/balance";
import { CLASSES, ENEMIES, type DigitClass } from "../data/campaign";
import { GameSession } from "../systems/GameSession";
import type { Digit } from "../entities/Digit";
import { GameUI } from "../ui/GameUI";
import type { SaveData, StorageLike } from "../systems/InventoryStore";
export class BattleScene extends Phaser.Scene {
  private session!: GameSession;
  private ui!: GameUI;
  private ink!: Phaser.GameObjects.Graphics;
  private labels = new Map<Digit, Phaser.GameObjects.Text>();
  private accumulator = 0;
  private placing: DigitClass | null = null;
  private moving: Digit | null = null;
  private pointerPoint: Point = { x: 0, y: 0 };
  private pressed: {
    digit: Digit;
    origin: Point;
    point: Point;
    started: number;
    dragged: boolean;
  } | null = null;
  private lossShown = false;
  private wave = -1;
  private bank?: SaveData;
  private bossText!: Phaser.GameObjects.Text;
  constructor() {
    super("battle");
  }
  create() {
    let storage: StorageLike | undefined;
    try {
      storage = localStorage;
    } catch {}
    this.session = new GameSession(Math.random, storage, this.bank);
    this.bank = this.session.bank;
    this.labels = new Map();
    this.accumulator = 0;
    this.pressed = null;
    this.placing = null;
    this.moving = null;
    this.lossShown = false;
    this.wave = -1;
    this.ink = this.add.graphics();
    this.bossText = this.add
      .text(WORLD.width / 2, 24, "", {
        fontFamily: "Arial",
        fontSize: 14,
        color: "#f1cc75",
      })
      .setOrigin(0.5);
    this.ui = new GameUI(
      this.session,
      () => this.scene.restart(),
      (kind) => {
        this.placing = kind;
        this.moving = null;
        this.ui.hideDigit();
        this.ui.toast(
          `Deploy ${CLASSES[kind].name}: click open ground · ${CLASSES[kind].cost} Energy. Escape cancels.`,
        );
      },
      (digit) => {
        this.moving = digit;
        this.placing = null;
        this.ui.toast(
          "Click a destination. Your Digit will drift there. Escape cancels.",
        );
      },
    );
    // The sidebar changes the canvas parent width after Phaser boots.
    this.scale.refresh();
    this.input.on("pointerdown", this.down, this);
    this.input.on("pointermove", this.pointerMove, this);
    this.input.on("pointerup", this.up, this);
    this.input.on("pointerupoutside", this.cancelHold, this);
    this.input.keyboard?.on("keydown-ESC", () => {
      this.cancelHold();
      this.placing = null;
      this.moving = null;
      this.ui.hideDigit();
      this.ui.toast("");
    });
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.cancelHold();
      this.ui.destroy();
      this.input.off("pointerdown", this.down, this);
      this.input.off("pointermove", this.pointerMove, this);
      this.input.off("pointerup", this.up, this);
      this.input.off("pointerupoutside", this.cancelHold, this);
      this.input.keyboard?.removeAllListeners("keydown-ESC");
    });
  }
  private point(pointer: Phaser.Input.Pointer): Point {
    return {
      x: Phaser.Math.Clamp(
        pointer.worldX,
        WORLD.margin,
        WORLD.width - WORLD.margin,
      ),
      y: Phaser.Math.Clamp(
        pointer.worldY,
        WORLD.margin,
        WORLD.height - WORLD.margin,
      ),
    };
  }
  private down(pointer: Phaser.Input.Pointer) {
    if (this.session.outcome === "lost" || this.ui.workshop.dialog.open) return;
    const p = this.point(pointer);
    this.pointerPoint = p;
    const d = [...this.session.combat.digits]
      .reverse()
      .find((d) => Math.hypot(d.x - p.x, d.y - p.y) < 33);
    if (d && !this.placing) {
      this.session.selected = d.id;
      this.moving = null;
      this.pressed = {
        digit: d,
        origin: { x: d.x, y: d.y },
        point: p,
        started: performance.now(),
        dragged: false,
      };
      return;
    }
    try {
      if (this.placing) {
        this.session.deploy(this.placing, p);
        this.placing = null;
        this.ui.showDigit(this.session.digit!);
        this.ui.toast("Digit deployed.");
      } else if (this.moving ?? this.session.digit) {
        const digit = this.moving ?? this.session.digit!;
        this.session.moveDigit(digit, p);
        this.moving = null;
        this.ui.hideDigit();
        this.ui.toast("Destination set.");
      }
    } catch (e) {
      this.ui.toast((e as Error).message);
    }
  }
  private pointerMove(pointer: Phaser.Input.Pointer) {
    this.pointerPoint = this.point(pointer);
    if (this.pressed && pointer.isDown) {
      const press = this.pressed;
      if (
        performance.now() - press.started > 180 ||
        Math.hypot(
          this.pointerPoint.x - press.point.x,
          this.pointerPoint.y - press.point.y,
        ) > 8
      ) {
        press.dragged = true;
        press.digit.held = true;
        press.digit.destination = null;
        press.digit.x = this.pointerPoint.x;
        press.digit.y = this.pointerPoint.y;
        this.ui.hideDigit();
      }
    }
  }
  private up(pointer: Phaser.Input.Pointer) {
    if (!this.pressed) return;
    const press = this.pressed;
    this.pressed = null;
    press.digit.held = false;
    if (press.dragged) {
      const p = this.point(pointer);
      try {
        this.session.moveDigit(press.digit, p);
      } catch {
        press.digit.destination = press.origin;
        this.ui.toast(
          "That landing spot is occupied. Returning to the previous position.",
        );
      }
    } else {
      this.ui.showDigit(press.digit);
      this.ui.toast("Click ground to move, or hold and drag this Digit.");
    }
  }
  private cancelHold() {
    if (!this.pressed) return;
    const press = this.pressed;
    press.digit.held = false;
    if (press.dragged) press.digit.destination = press.origin;
    this.pressed = null;
  }
  private pulse(x: number, y: number, color: number, text?: string) {
    const effect = this.add.circle(x, y, 7, color, 0.6);
    this.tweens.add({
      targets: effect,
      scale: 3,
      alpha: 0,
      duration: 280,
      onComplete: () => effect.destroy(),
    });
    if (text) {
      const label = this.add.text(x, y - 10, text, {
        fontSize: 12,
        fontFamily: "Arial",
        color: "#e6f4cf",
      });
      this.tweens.add({
        targets: label,
        y: y - 40,
        alpha: 0,
        duration: 650,
        onComplete: () => label.destroy(),
      });
    }
  }
  update(_time: number, delta: number) {
    if (!this.session) return;
    const s = this.session;
    if (
      this.pressed &&
      !this.pressed.dragged &&
      performance.now() - this.pressed.started > 180
    ) {
      this.pressed.dragged = true;
      this.pressed.digit.held = true;
      this.pressed.digit.destination = null;
      this.ui.hideDigit();
    }
    if (!s.paused) {
      this.accumulator += Math.min(delta / 1000, 0.25) * s.speed;
      while (this.accumulator >= 1 / 60) {
        for (const e of s.update(1 / 60)) {
          if (e.type === "shot" && e.digit) {
            const label = this.labels.get(e.digit);
            if (label)
              this.tweens.add({
                targets: label,
                scale: 1.15,
                duration: 70,
                yoyo: true,
              });
          } else
            this.pulse(
              e.x,
              e.y,
              e.type === "escape" ||
                e.type === "tower-hit" ||
                e.type === "tower-defeat"
                ? 0xef9477
                : e.type === "level"
                  ? 0x83dbef
                  : 0xc4e99c,
              e.type === "level"
                ? "LEVEL UP"
                : e.type === "defeat" && e.drop !== undefined
                  ? `+ ${e.drop} tile`
                  : undefined,
            );
        }
        this.accumulator -= 1 / 60;
      }
    }
    for (const [d, label] of this.labels)
      if (!s.combat.digits.includes(d)) {
        this.tweens.killTweensOf(label);
        label.destroy();
        this.labels.delete(d);
      }
    if (this.pressed && !this.pressed.digit.alive) this.pressed = null;
    if (this.moving && !this.moving.alive) this.moving = null;
    if (s.waves.index !== this.wave) {
      this.wave = s.waves.index;
      const label = this.add
        .text(
          WORLD.width / 2,
          140,
          `LEVEL ${this.wave + 1} · ${s.waves.current.name.toUpperCase()}`,
          { fontFamily: "Arial", fontSize: 23, color: "#c9eaa4" },
        )
        .setOrigin(0.5);
      this.tweens.add({
        targets: label,
        alpha: 0,
        y: 90,
        delay: 1700,
        duration: 600,
        onComplete: () => label.destroy(),
      });
    }
    this.draw();
    this.ui.sync();
    if (s.outcome === "lost" && !this.lossShown) {
      this.lossShown = true;
      this.cancelHold();
      this.ui.hideDigit();
      this.ui.workshop.openDefeat();
    }
  }
  private polygon(
    x: number,
    y: number,
    radius: number,
    sides: number,
    rotation = 0,
  ) {
    const points: Phaser.Geom.Point[] = [];
    for (let i = 0; i < sides; i++) {
      const angle = -Math.PI / 2 + (i * Math.PI * 2) / sides + rotation;
      points.push(
        new Phaser.Geom.Point(
          x + Math.cos(angle) * radius,
          y + Math.sin(angle) * radius,
        ),
      );
    }
    return points;
  }
  private drawRoute(a: Point, b: Point) {
    const distance = Math.hypot(b.x - a.x, b.y - a.y);
    this.ink.lineStyle(2, 0xc3c9c8, 0.45);
    this.ink.fillStyle(0xc3c9c8, 0.45);
    for (let step = 0; step < distance; step += 10) {
      this.ink.fillCircle(
        a.x + ((b.x - a.x) * step) / distance,
        a.y + ((b.y - a.y) * step) / distance,
        1.7,
      );
    }
    this.ink.strokeCircle(b.x, b.y, 7);
  }
  private draw() {
    const g = this.ink,
      s = this.session;
    g.clear();
    for (let x = 25; x < WORLD.width; x += 35)
      for (let y = 20; y < WORLD.height; y += 35) {
        g.fillStyle(0x64867b, 0.16);
        g.fillCircle(x, y, 1);
      }
    const home = WORLD.center;
    // Kingdom is the only landmark. Enemies can approach it from all directions.
    g.fillStyle(0x0e2429, 0.6);
    g.fillEllipse(home.x, home.y + 31, 108, 36);
    g.fillStyle(0x345b50);
    g.fillRoundedRect(home.x - 34, home.y - 25, 68, 59, 8);
    g.lineStyle(2, 0xc4e99c);
    g.strokeRoundedRect(home.x - 34, home.y - 25, 68, 59, 8);
    g.fillStyle(0xc4e99c);
    for (const x of [-30, -5, 20]) g.fillRect(home.x + x, home.y - 38, 12, 20);
    g.fillStyle(0x132b2e);
    g.fillRoundedRect(home.x - 9, home.y + 7, 18, 27, 5);
    g.fillStyle(0x132b2e);
    g.fillRect(home.x - 39, home.y + 48, 78, 5);
    g.fillStyle(s.combat.baseHealth > 30 ? 0xc4e99c : 0xef9477);
    g.fillRect(
      home.x - 39,
      home.y + 48,
      (78 * s.combat.baseHealth) / BALANCE.baseHealth,
      5,
    );
    const selected = s.digit;
    if (selected && !this.ui.popup.hidden) {
      g.lineStyle(1, CLASSES[selected.kind].color, 0.22);
      g.strokeCircle(selected.x, selected.y, selected.range);
    }
    if (this.placing) {
      const color = CLASSES[this.placing].color;
      g.lineStyle(2, color, 0.4);
      g.strokePoints(
        this.polygon(
          this.pointerPoint.x,
          this.pointerPoint.y,
          30,
          Number(CLASSES[this.placing].numeral),
        ),
        true,
      );
    }
    if (this.moving) this.drawRoute(this.moving, this.pointerPoint);
    for (const d of s.combat.digits) {
      const c = CLASSES[d.kind],
        hover = d.held || !!d.destination,
        rotation = d.held ? Math.sin(this.time.now / 140) * 0.18 : 0,
        y = d.y - (hover ? 12 : 0);
      if (d.destination) this.drawRoute(d, d.destination);
      g.fillStyle(0x071618, hover ? 0.6 : 0.35);
      g.fillEllipse(d.x, d.y + 23, hover ? 63 : 48, hover ? 23 : 15);
      const points = this.polygon(d.x, y, 29, Number(c.numeral), rotation);
      g.fillStyle(c.color, 0.17);
      g.fillPoints(points, true);
      g.lineStyle(s.selected === d.id ? 3 : 2, c.color, 0.9);
      g.strokePoints(points, true);
      if (s.ability.remaining > 0) {
        g.lineStyle(2, 0x83dbef, 0.6);
        g.strokePoints(
          this.polygon(d.x, y, 36, Number(c.numeral), rotation),
          true,
        );
      }
      let label = this.labels.get(d);
      if (!label) {
        label = this.add
          .text(d.x, y, c.numeral, {
            fontFamily: "Arial",
            fontSize: 34,
            fontStyle: "bold",
            color: `#${c.color.toString(16)}`,
          })
          .setOrigin(0.5);
        this.labels.set(d, label);
      }
      label.setPosition(d.x, y).setRotation(rotation);
      g.fillStyle(0x102329);
      g.fillRect(d.x - 25, d.y + 34, 50, 4);
      g.fillStyle(d.health / d.maxHealth > 0.4 ? c.color : 0xef9477);
      g.fillRect(d.x - 25, d.y + 34, (50 * d.health) / d.maxHealth, 4);
      this.ui.positionMenu(d);
    }
    const bosses = s.combat.enemies.filter((e) => e.isBoss);
    for (const e of s.combat.enemies) {
      const c = ENEMIES[e.kind],
        r = c.radius;
      if (c.auraRadius) {
        g.lineStyle(1, c.color, 0.25);
        g.strokeCircle(e.x, e.y, c.auraRadius);
      }
      if (e.speedBuff > 1) {
        g.lineStyle(2, 0x89d5a4, 0.7);
        g.strokeCircle(e.x, e.y, r + 4);
      }
      g.fillStyle(0x071618, 0.4);
      g.fillEllipse(e.x, e.y + r, r * 2, 10);
      g.fillStyle(c.color);
      if (e.kind === "fast")
        g.fillTriangle(e.x, e.y - r, e.x - r, e.y + r, e.x + r, e.y + r);
      else
        g.fillRoundedRect(
          e.x - r,
          e.y - r,
          r * 2,
          r * 2,
          e.kind === "armored" ? 2 : 6,
        );
      g.fillStyle(0x422f35);
      g.fillCircle(e.x - 4, e.y - 2, 2);
      g.fillCircle(e.x + 4, e.y - 2, 2);
      g.fillStyle(0x12292d);
      g.fillRect(e.x - r, e.y - r - 8, 2 * r, 3);
      g.fillStyle(c.color);
      g.fillRect(e.x - r, e.y - r - 8, (2 * r * e.health) / e.maxHealth, 3);
      if (e.isBoss) {
        g.lineStyle(3, 0xf1cc75);
        g.strokePoints(
          this.polygon(
            e.x,
            e.y,
            r + 4,
            e.kind === "juggernaut" ? 6 : e.kind === "wraith" ? 8 : 5,
          ),
          true,
        );
        if (e.warning || e.charging) {
          g.lineStyle(4, 0xffd778, 0.55 + Math.sin(this.time.now / 80) * 0.4);
          g.strokeCircle(e.x, e.y, r + 15);
        }
      }
    }
    this.bossText
      .setPosition(WORLD.width / 2, 12)
      .setOrigin(0.5, 0)
      .setLineSpacing(20);
    this.bossText.setText(
      bosses
        .map(
          (e) =>
            `${ENEMIES[e.kind].name.toUpperCase()} · ${Math.ceil(e.health)} / ${Math.ceil(e.maxHealth)}${e.warning ? " · ABILITY INCOMING" : ""}`,
        )
        .join("\n"),
    );
    bosses.forEach((e, i) => {
      g.fillStyle(0x102329);
      g.fillRect(350, 33 + i * 34, 420, 4);
      g.fillStyle(ENEMIES[e.kind].color);
      g.fillRect(350, 33 + i * 34, (420 * e.health) / e.maxHealth, 4);
    });
    for (const p of s.combat.projectiles) {
      g.fillStyle(CLASSES[p.source.kind].color, 0.2);
      g.fillCircle(p.x, p.y, 7);
      g.fillStyle(CLASSES[p.source.kind].color);
      g.fillCircle(p.x, p.y, p.source.kind === "heavy" ? 4 : 2.5);
    }
  }
}
