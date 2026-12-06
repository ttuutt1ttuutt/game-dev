import { supplyPointer } from "../ui/SupplyPointer";
import { Wall } from "../entities/Wall";
import Phaser from "phaser";
import {
  WORLD,
  OBSTACLES,
  WATERS,
  WATER_SHAPES,
  type Point,
} from "../data/balance";
import {
  CLASSES,
  ENEMIES,
  ICE,
  SUPPORT,
  LAUNCHER,
  type DigitClass,
} from "../data/campaign";
import { GameSession } from "../systems/GameSession";
import { GameUI } from "../ui/GameUI";
import type { Digit } from "../entities/Digit";
import type { SaveData, StorageLike } from "../systems/InventoryStore";
export class BattleScene extends Phaser.Scene {
  private session!: GameSession;
  private ui!: GameUI;
  private ink!: Phaser.GameObjects.Graphics;
  private labels = new Map<Digit, Phaser.GameObjects.Text>();
  private outpostLabels: Phaser.GameObjects.Text[] = [];
  private lootLabels = new Map<number, Phaser.GameObjects.Text>();
  private bank?: SaveData;
  private accumulator = 0;
  private placing: DigitClass | null = null;
  private repeatPlacement = false;
  private releaseControl = (e: KeyboardEvent) => {
    if (e.key === "Control" && this.repeatPlacement) {
      this.placing = null;
      this.repeatPlacement = false;
      this.ui.toast("Multiple placement finished.");
    }
  };
  private moving: Digit | null = null;
  private wallPlacement: { tier: number; angle: number } | null = null;
  private cursor: Point = { ...WORLD.center };
  private gesture: {
    x: number;
    y: number;
    scrollX: number;
    scrollY: number;
    moved: boolean;
    right: boolean;
    worldStart: Point;
  } | null = null;
  private lossShown = false;
  private transitioning = false;
  private wave = -1;
  private refreshInputBounds = () => {
    this.scale.updateBounds();
  };
  private readonly boundsEvents = [
    "mousedown",
    "mousemove",
    "mouseup",
    "touchstart",
    "touchmove",
    "touchend",
    "wheel",
  ] as const;
  private preventContext = (e: Event) => e.preventDefault();
  private preventWheel = (e: WheelEvent) => e.preventDefault();
  constructor() {
    super("battle");
  }
  create(data?: { fade?: boolean }) {
    let storage: StorageLike | undefined;
    try {
      storage = localStorage;
    } catch {}
    this.session = new GameSession(Math.random, storage, this.bank);
    this.bank = this.session.bank;
    this.labels = new Map();
    this.lootLabels = new Map();
    this.outpostLabels = [];
    this.accumulator = 0;
    this.gesture = null;
    this.placing = null;
    this.repeatPlacement = false;
    this.moving = null;
    this.wallPlacement = null;
    this.lossShown = false;
    this.transitioning = false;
    this.wave = -1;
    this.ink = this.add.graphics();
    const cam = this.cameras.main;
    cam
      .setBounds(WORLD.minX, WORLD.minY, WORLD.width, WORLD.height)
      .setZoom(1)
      .centerOn(WORLD.center.x, WORLD.center.y);
    if (data?.fade) cam.fadeIn(650, 0, 0, 0);
    this.ui = new GameUI(
      this.session,
      () => {
        if (!this.transitioning) this.scene.restart({});
      },
      () => this.resurrect(),
      (kind) => {
        this.session.group.clear();
        this.wallPlacement = null;
        this.ui.hideWallPlacement();
        this.placing = kind;
        this.moving = null;
        this.ui.hideDigit();
        this.ui.toast(
          `Deploy ${CLASSES[kind].name}: click clear ground · ${CLASSES[kind].cost} Energy.`,
        );
      },
      (d) => {
        this.moving = d;
        this.placing = null;
        this.ui.toast(
          "Click a destination. Towers navigate around trees and rocks.",
        );
      },
      {
        placeWall: (tier) => {
          this.session.group.clear();
          this.placing = null;
          this.moving = null;
          this.ui.hideDigit();
          this.wallPlacement = { tier, angle: 0 };
          this.ui.showWallPlacement(
            (degrees) => {
              if (this.wallPlacement)
                this.wallPlacement.angle = (degrees * Math.PI) / 180;
            },
            () => {
              this.wallPlacement = null;
              this.ui.hideWallPlacement();
              this.ui.toast("");
            },
          );
          this.ui.toast(
            "Rotate the wall using the angle control, then click clear ground. Escape cancels.",
          );
        },
        recenter: () => cam.pan(WORLD.center.x, WORLD.center.y, 250, "Power2"),
        zoom: (direction) =>
          this.zoom(direction, {
            x: WORLD.viewWidth / 2,
            y: WORLD.viewHeight / 2,
          }),
        refresh: () => this.scale.refresh(),
      },
    );
    this.scale.refresh();
    for (const event of this.boundsEvents)
      this.game.canvas.addEventListener(event, this.refreshInputBounds, {
        capture: true,
        passive: true,
      });
    this.input.on("pointerdown", this.down, this);
    this.input.on("pointermove", this.pointerMove, this);
    this.input.on("pointerup", this.up, this);
    this.input.on("pointerupoutside", this.cancelGesture, this);
    this.input.on("wheel", this.wheel, this);
    this.game.canvas.addEventListener("contextmenu", this.preventContext);
    this.game.canvas.addEventListener("wheel", this.preventWheel, {
      passive: false,
    });
    this.input.keyboard?.on("keyup", this.releaseControl);
    this.input.keyboard?.on("keydown-ESC", () => {
      this.gesture = null;
      this.session.group.clear();
      this.wallPlacement = null;
      this.ui.hideWallPlacement();
      this.placing = null;
      this.moving = null;
      this.ui.hideDigit();
      this.ui.toast("");
    });
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      for (const event of this.boundsEvents)
        this.game.canvas.removeEventListener(
          event,
          this.refreshInputBounds,
          true,
        );
      this.ui.destroy();
      this.input.off("pointerdown", this.down, this);
      this.input.off("pointermove", this.pointerMove, this);
      this.input.off("pointerup", this.up, this);
      this.input.off("pointerupoutside", this.cancelGesture, this);
      this.input.off("wheel", this.wheel, this);
      this.game.canvas.removeEventListener("contextmenu", this.preventContext);
      this.game.canvas.removeEventListener("wheel", this.preventWheel);
      this.input.keyboard?.off("keyup", this.releaseControl);
      this.input.keyboard?.removeAllListeners("keydown-ESC");
    });
  }
  private project(p: Point) {
    const c = this.cameras.main;
    return {
      x: (p.x - c.scrollX - c.width / 2) * c.zoom + c.width / 2,
      y: (p.y - c.scrollY - c.height / 2) * c.zoom + c.height / 2,
    };
  }
  private world(p: Phaser.Input.Pointer) {
    const q = this.cameras.main.getWorldPoint(p.x, p.y);
    return { x: q.x, y: q.y };
  }
  private down(p: Phaser.Input.Pointer) {
    if (this.ui.workshop.dialog.open || this.transitioning) return;
    const c = this.cameras.main;
    c.panEffect.reset();
    this.gesture = {
      x: p.x,
      y: p.y,
      scrollX: c.scrollX,
      scrollY: c.scrollY,
      moved: false,
      right: p.button === 2 || p.rightButtonDown(),
      worldStart: this.world(p),
    };
    this.cursor = this.world(p);
  }
  private pointerMove(p: Phaser.Input.Pointer) {
    this.cursor = this.world(p);
    if (
      !p.isDown &&
      !this.placing &&
      !this.wallPlacement &&
      !this.session.group.size &&
      !this.transitioning &&
      !this.ui.workshop.dialog.open
    ) {
      const hovered = [...this.session.combat.digits]
        .reverse()
        .find(
          (d) =>
            Math.hypot(d.x - this.cursor.x, d.hoverY - this.cursor.y) <= 30,
        );
      this.ui.hoverDigit(hovered);
      this.ui.hoverEnemy(
        hovered
          ? undefined
          : this.session.combat.enemies.find(
              (e) =>
                e.alive &&
                Math.hypot(e.x - this.cursor.x, e.renderY - this.cursor.y) <=
                  ENEMIES[e.kind].radius + 8,
            ),
      );
    }
    if (!this.gesture || !p.isDown) return;
    const dx = p.x - this.gesture.x,
      dy = p.y - this.gesture.y;
    if (Math.hypot(dx, dy) > 6) this.gesture.moved = true;
    if (this.gesture.moved && !this.gesture.right)
      this.cameras.main.setScroll(
        this.gesture.scrollX - dx / this.cameras.main.zoom,
        this.gesture.scrollY - dy / this.cameras.main.zoom,
      );
  }
  private cancelGesture() {
    this.gesture = null;
  }
  private up(p: Phaser.Input.Pointer) {
    const gesture = this.gesture;
    this.gesture = null;
    if (
      !gesture ||
      (!gesture.right && gesture.moved) ||
      this.transitioning ||
      this.ui.workshop.dialog.open
    )
      return;
    const point = this.world(p);
    this.cursor = point;
    if (gesture.right) {
      this.ui.hideDigit();
      this.moving = null;
      this.placing = null;
      this.wallPlacement = null;
      this.ui.hideWallPlacement();
      if (gesture.moved) {
        const a = gesture.worldStart;
        this.session.setGroup(
          this.session.combat.digits
            .filter(
              (d) =>
                d.x >= Math.min(a.x, point.x) &&
                d.x <= Math.max(a.x, point.x) &&
                d.y >= Math.min(a.y, point.y) &&
                d.y <= Math.max(a.y, point.y),
            )
            .map((d) => d.id),
        );
      } else {
        const hit = this.session.combat.digits.find(
          (d) => Math.hypot(d.x - point.x, d.y - point.y) <= 30,
        );
        if (hit) this.session.setGroup([hit.id], true);
      }
      this.ui.toast(
        `${this.session.group.size} towers selected · left-click clear ground to move together. Right-click toggles; right-drag selects an area.`,
      );
      return;
    }
    try {
      if (this.wallPlacement) {
        this.session.placeWall(
          point,
          this.wallPlacement.angle,
          this.wallPlacement.tier,
        );
        this.wallPlacement = null;
        this.ui.hideWallPlacement();
        this.ui.toast("Wall placed.");
        return;
      }
      if (this.placing) {
        const kind = this.placing,
          d = this.session.deploy(kind, point),
          repeat = Boolean((p.event as MouseEvent).ctrlKey);
        this.repeatPlacement = repeat;
        this.placing = repeat ? kind : null;
        if (repeat) this.ui.hideDigit();
        else this.ui.showDigit(d);
        this.ui.toast(
          repeat
            ? `${CLASSES[kind].name} deployed · Ctrl held: click to place another. Release Ctrl to finish.`
            : "Tower deployed.",
        );
        return;
      }
      if (
        Math.hypot(point.x - WORLD.center.x, point.y - WORLD.center.y) <= 55
      ) {
        this.session.group.clear();
        const canvas = this.game.canvas.getBoundingClientRect(),
          center = this.project(WORLD.center);
        this.ui.workshop.openKingdom(
          new DOMRect(
            canvas.x + (center.x / WORLD.viewWidth) * canvas.width,
            canvas.y + (center.y / WORLD.viewHeight) * canvas.height,
            1,
            1,
          ),
        );
        return;
      }
      const d = [...this.session.combat.digits]
        .reverse()
        .find((d) => Math.hypot(d.x - point.x, d.y - point.y) <= 30);
      if (d) {
        this.session.group.clear();
        this.session.selected = d.id;
        this.moving = null;
        this.ui.showDigit(d);
        return;
      }
      if (this.session.group.size) {
        this.session.moveGroup(point);
        this.ui.toast("Group route set.");
        return;
      }
      const selected = this.moving ?? this.session.digit;
      if (selected) {
        this.session.moveDigit(selected, point);
        this.moving = null;
        this.ui.toast("Route set. Drag empty ground to pan; scroll to zoom.");
      }
    } catch (e) {
      this.ui.toast((e as Error).message);
    }
  }
  private zoom(direction: number, p: Point) {
    const c = this.cameras.main,
      before = c.getWorldPoint(p.x, p.y),
      zoom = Phaser.Math.Clamp(c.zoom + direction * 0.12, 0.55, 1.85);
    c.setZoom(zoom);
    c.setScroll(
      before.x - c.width / 2 - (p.x - c.width / 2) / zoom,
      before.y - c.height / 2 - (p.y - c.height / 2) / zoom,
    );
  }
  private wheel(
    pointer: Phaser.Input.Pointer,
    _over: unknown,
    _dx: number,
    dy: number,
  ) {
    if (!this.ui.workshop.dialog.open && !this.transitioning)
      this.zoom(dy < 0 ? 1 : -1, { x: pointer.x, y: pointer.y });
  }
  private pulse(x: number, y: number, color: number, text?: string) {
    const fx = this.add.circle(x, y, 7, color, 0.65);
    this.tweens.add({
      targets: fx,
      scale: 3,
      alpha: 0,
      duration: 300,
      onComplete: () => fx.destroy(),
    });
    if (text) {
      const label = this.add
        .text(x, y - 15, text, {
          fontFamily: "Arial",
          fontSize: 12,
          color: "#e4f1ce",
        })
        .setOrigin(0.5);
      this.tweens.add({
        targets: label,
        y: y - 48,
        alpha: 0,
        duration: 700,
        onComplete: () => label.destroy(),
      });
    }
  }
  private resurrect() {
    if (this.transitioning) return;
    this.transitioning = true;
    this.ui.workshop.dismiss();
    this.ui.hideDigit();
    this.ui.hoverEnemy();
    this.placing = null;
    this.repeatPlacement = false;
    this.wallPlacement = null;
    this.ui.hideWallPlacement();
    this.cameras.main.fadeOut(320, 0, 0, 0);
    this.time.delayedCall(340, () => {
      this.session.resurrect();
      this.tweens.killAll();
      for (const child of [...this.children.list])
        if (child !== this.ink) child.destroy();
      this.labels.clear();
      this.lootLabels.clear();
      this.outpostLabels = [];
      this.accumulator = 0;
      this.lossShown = false;
      this.transitioning = false;
      this.cameras.main.fadeIn(420, 0, 0, 0);
      this.ui.toast(
        `Wave ${this.session.retryLevel} restored · ${this.session.lastRetrySummary} Press Resume when ready.`,
      );
    });
  }
  update(_time: number, delta: number) {
    if (!this.session) return;
    const s = this.session;
    if (!this.transitioning && !s.paused) {
      this.accumulator += Math.min(delta / 1000, 0.25) * s.speed;
      while (this.accumulator >= 1 / 60) {
        for (const e of s.update(1 / 60)) {
          if (e.type === "bomb-launch") {
            const bomb = this.add
              .circle(WORLD.center.x, WORLD.center.y - 25, 11, 0xf1cc75)
              .setStrokeStyle(3, 0x564532);
            const travel = (LAUNCHER.flight * 1000) / s.speed;
            this.tweens.add({
              targets: bomb,
              x: e.x,
              duration: travel,
              ease: "Linear",
            });
            this.tweens.add({
              targets: bomb,
              y: Math.min(e.y, WORLD.center.y) - 100,
              duration: travel / 2,
              onComplete: () => {
                this.tweens.add({
                  targets: bomb,
                  y: e.y,
                  duration: travel / 2,
                  onComplete: () => bomb.destroy(),
                });
              },
            });
          } else if (
            e.type === "tower-explosion" ||
            e.type === "bomb-explode"
          ) {
            const radius = e.radius ?? 90,
              color = e.digit ? CLASSES[e.digit.kind].color : 0xf4bc76;
            const ring = this.add
              .circle(e.x, e.y, 12, color, 0.18)
              .setStrokeStyle(2, color, 0.9);
            this.tweens.add({
              targets: ring,
              scale: radius / 12,
              alpha: 0,
              duration: 340,
              onComplete: () => ring.destroy(),
            });
            for (let i = 0; i < 6; i++) {
              const angle = (i * Math.PI) / 3,
                particle = this.add.circle(e.x, e.y, 4, color);
              this.tweens.add({
                targets: particle,
                x: e.x + Math.cos(angle) * radius * 0.7,
                y: e.y + Math.sin(angle) * radius * 0.7,
                alpha: 0,
                scale: 0.25,
                duration: 300,
                onComplete: () => particle.destroy(),
              });
            }
          } else if ((e.type === "chop" || e.type === "melee") && e.digit) {
            this.pulse(e.x, e.y, e.type === "chop" ? 0xe4c08c : 0xf2b6a4);
            if (e.type === "melee") {
              const d = e.digit,
                fan = this.add.graphics();
              fan.fillStyle(0xf1c298, 0.25);
              fan.fillPoints(
                [
                  new Phaser.Geom.Point(d.x, d.y),
                  ...Array.from(
                    { length: 9 },
                    (_, i) =>
                      new Phaser.Geom.Point(
                        d.x +
                          Math.cos(d.aim - Math.PI / 4 + (i * Math.PI) / 16) *
                            74,
                        d.y +
                          Math.sin(d.aim - Math.PI / 4 + (i * Math.PI) / 16) *
                            74,
                      ),
                  ),
                ],
                true,
              );
              this.tweens.add({
                targets: fan,
                alpha: 0,
                duration: 200,
                onComplete: () => fan.destroy(),
              });
            }
          } else if (e.type === "shot" && e.digit) {
            if (e.digit.kind === "ice") {
              for (let i = 0; i < 7; i++) {
                const angle = e.digit.aim + (i - 3) * 0.1,
                  flake = this.add.circle(e.x, e.y, 3, 0xdaf8ff, 0.9);
                this.tweens.add({
                  targets: flake,
                  x: e.x + Math.cos(angle) * 95,
                  y: e.y + Math.sin(angle) * 95,
                  alpha: 0,
                  scale: 0.4,
                  duration: 330,
                  onComplete: () => flake.destroy(),
                });
              }
            }
            const label = this.labels.get(e.digit);
            if (label)
              this.tweens.add({
                targets: label,
                scale: 1.13,
                duration: 70,
                yoyo: true,
              });
          } else
            this.pulse(
              e.x,
              e.y,
              e.type === "heal"
                ? 0xf2b8c9
                : e.type === "tower-hit" ||
                    e.type === "base-hit" ||
                    e.type === "tower-defeat"
                  ? 0xef9477
                  : 0xc3eb97,
              e.type === "pickup"
                ? e.drop !== undefined
                  ? `+ ${e.drop}`
                  : e.amount
                    ? `+${e.amount} ${e.resource === "research" ? "RP" : "XP"}`
                    : "PACKAGE OPEN"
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
    if (this.moving && !this.moving.alive) this.moving = null;
    if (s.waves.index !== this.wave) {
      this.wave = s.waves.index;
      this.ui.toast(`Level ${this.wave + 1} · ${s.waves.current.name}`);
    }
    this.draw();
    this.ui.sync();
    if (s.outcome === "lost" && !this.lossShown && !this.transitioning) {
      this.lossShown = true;
      this.ui.hideDigit();
      this.ui.workshop.openDefeat();
    }
  }
  private polygon(x: number, y: number, r: number, n: number) {
    return Array.from(
      { length: n },
      (_, i) =>
        new Phaser.Geom.Point(
          x + Math.cos(-Math.PI / 2 + (i * Math.PI * 2) / n) * r,
          y + Math.sin(-Math.PI / 2 + (i * Math.PI * 2) / n) * r,
        ),
    );
  }
  private route(a: Point, b: Point) {
    const length = Math.hypot(a.x - b.x, a.y - b.y),
      g = this.ink;
    g.fillStyle(0xc6cdcc, 0.5);
    for (let d = 0; d < length; d += 10)
      g.fillCircle(
        a.x + ((b.x - a.x) * d) / length,
        a.y + ((b.y - a.y) * d) / length,
        1.5,
      );
  }
  private draw() {
    const g = this.ink,
      s = this.session,
      view = this.cameras.main.worldView;
    g.clear();
    g.fillStyle(0x192e32);
    g.fillRect(WORLD.minX, WORLD.minY, WORLD.width, WORLD.height);
    g.fillStyle(0x284038, 0.4);
    g.fillCircle(WORLD.center.x, WORLD.center.y, 265);
    for (
      let x = Math.max(WORLD.minX + 20, Math.floor(view.x / 60) * 60);
      x < Math.min(WORLD.minX + WORLD.width, view.right + 60);
      x += 60
    )
      for (
        let y = Math.max(WORLD.minY + 20, Math.floor(view.y / 60) * 60);
        y < Math.min(WORLD.minY + WORLD.height, view.bottom + 60);
        y += 60
      ) {
        g.fillStyle(0x789b78, 0.15);
        g.fillCircle(x, y, 1.4);
      }
    for (const shape of WATER_SHAPES) {
      const center = shape.reduce(
        (p, q) => ({
          x: p.x + q.x / shape.length,
          y: p.y + q.y / shape.length,
        }),
        { x: 0, y: 0 },
      );
      const shore = shape.map((p) => ({
        x: center.x + (p.x - center.x) * 1.12,
        y: center.y + (p.y - center.y) * 1.04,
      }));
      g.fillStyle(0x24504f);
      g.fillPoints(shore, true);
      g.fillStyle(0x306e7b);
      g.fillPoints(shape, true);
      g.lineStyle(1, 0x82b5b9, 0.45);
      g.strokePoints(shape, true);
    }
    for (const w of WATERS.slice(0, 2)) {
      g.lineStyle(1, 0x9ccbd0, 0.35);
      for (let i = -1; i <= 1; i++)
        g.lineBetween(
          w.x - 18 + i * 5,
          w.y + i * 14,
          w.x + 13 + i * 5,
          w.y + i * 14,
        );
    }
    for (const o of [
      ...OBSTACLES.filter((o) => o.kind === "rock"),
      ...s.frontier.trees,
    ]) {
      if (
        o.x < view.x - 80 ||
        o.x > view.right + 80 ||
        o.y < view.y - 100 ||
        o.y > view.bottom + 100
      )
        continue;
      g.fillStyle(0x091c20, 0.4);
      g.fillEllipse(o.x + 9, o.y + 15, o.radius * 3, o.radius * 1.7);
      if (o.kind === "tree") {
        const tree = o as import("../systems/FrontierSystem").TreeState;
        if (tree.health <= 0) {
          g.fillStyle(0x75634c);
          g.fillEllipse(tree.x, tree.y, 18, 11);
          g.lineStyle(1, 0xa58d69);
          g.strokeEllipse(tree.x, tree.y, 10, 6);
          continue;
        }
        if (tree.health < 30) {
          g.fillStyle(0xc0d58e);
          g.fillRect(tree.x - 18, tree.y + 30, (36 * tree.health) / 30, 3);
        }
        g.fillStyle(0x6f6650);
        g.fillRect(o.x - 5, o.y - 5, 10, 24);
        g.fillStyle(0x315344);
        g.fillCircle(o.x, o.y - 18, o.radius + 15);
        g.fillStyle(0x3d6550);
        g.fillCircle(o.x - 12, o.y - 24, o.radius + 5);
        g.fillStyle(0x50775a);
        g.fillCircle(o.x + 7, o.y - 31, o.radius - 2);
      } else {
        g.fillStyle(0x526963);
        g.fillPoints(this.polygon(o.x, o.y, o.radius, 6), true);
        g.fillStyle(0x6f8174);
        g.fillTriangle(
          o.x - o.radius,
          o.y,
          o.x,
          o.y - o.radius,
          o.x + o.radius,
          o.y,
        );
      }
    }
    const drawWall = (wall: Wall, ghost = false, valid = true) => {
      for (const block of wall.blocks) {
        const dx = Math.cos(wall.angle) * 16,
          dy = Math.sin(wall.angle) * 16,
          sx = -Math.sin(wall.angle) * 16,
          sy = Math.cos(wall.angle) * 16;
        const points = [
          { x: block.x - dx - sx, y: block.y - dy - sy },
          { x: block.x + dx - sx, y: block.y + dy - sy },
          { x: block.x + dx + sx, y: block.y + dy + sy },
          { x: block.x - dx + sx, y: block.y - dy + sy },
        ];
        g.fillStyle(
          ghost ? (valid ? 0xa4dcb3 : 0xf09d90) : 0x7c8c8e,
          ghost ? 0.45 : 1,
        );
        g.fillPoints(points, true);
        g.lineStyle(2, ghost ? 0xd5ecd3 : 0xb1beb8, 0.8);
        g.strokePoints(points, true);
      }
      if (!ghost) {
        g.fillStyle(0x17282d);
        g.fillRect(wall.x - 36, wall.y + 36, 72, 5);
        g.fillStyle(0xa5d6ac);
        g.fillRect(
          wall.x - 36,
          wall.y + 36,
          (72 * wall.health) / wall.maxHealth,
          5,
        );
      }
    };
    for (const wall of s.combat.walls) if (wall.alive) drawWall(wall);
    if (this.wallPlacement)
      drawWall(
        new Wall(this.cursor.x, this.cursor.y, this.wallPlacement.angle),
        true,
        s.canPlaceWall(
          this.cursor,
          this.wallPlacement.angle,
          this.wallPlacement.tier,
        ),
      );
    for (const bomb of s.combat.bombs) {
      g.lineStyle(2, 0xf0c87c, 0.45);
      g.strokeCircle(bomb.x, bomb.y, LAUNCHER.radius);
    }
    for (const field of s.combat.iceFields) {
      g.fillStyle(0x9ddff5, (0.16 * field.remaining) / ICE.duration);
      g.fillCircle(field.x, field.y, ICE.radius);
      g.lineStyle(1, 0xc8f1ff, (0.4 * field.remaining) / ICE.duration);
      g.strokeCircle(field.x, field.y, ICE.radius);
    }
    const home = WORLD.center;
    if (this.ui.workshop.dialog.open && this.ui.workshop.isKingdomPreview) {
      g.lineStyle(1, 0xc5dc9d, 0.25);
      g.strokeCircle(home.x, home.y, SUPPORT.kingdomInner);
      g.lineStyle(1, 0x9ac9d6, 0.2);
      g.strokeCircle(home.x, home.y, SUPPORT.kingdomOuter);
    }
    g.fillStyle(0x091c20, 0.6);
    g.fillEllipse(home.x, home.y + 32, 116, 38);
    g.fillStyle(s.combat.baseHealth > 0 ? 0x355b4e : 0x463b36);
    g.fillRoundedRect(home.x - 35, home.y - 26, 70, 60, 8);
    g.lineStyle(2, 0xc3eb97);
    g.strokeRoundedRect(home.x - 35, home.y - 26, 70, 60, 8);
    g.fillStyle(0xc3eb97);
    for (const dx of [-30, -5, 20])
      g.fillRect(home.x + dx, home.y - 40, 12, 22);
    g.fillStyle(0x142a2d);
    g.fillRoundedRect(home.x - 9, home.y + 8, 18, 27, 5);
    g.fillStyle(0x102329);
    g.fillRect(home.x - 40, home.y + 48, 80, 5);
    g.fillStyle(0xc3eb97);
    g.fillRect(home.x - 40, home.y + 48, (80 * s.combat.baseHealth) / 100, 5);
    if (this.placing) {
      const c = CLASSES[this.placing];
      g.lineStyle(2, c.color, 0.5);
      g.strokePoints(
        this.polygon(this.cursor.x, this.cursor.y, 29, Number(c.numeral)),
        true,
      );
    }
    for (let i = 0; i < s.combat.launcherRank; i++) {
      const x = home.x + (i === 0 ? -36 : 36);
      g.fillStyle(0x283f47);
      g.fillCircle(x, home.y - 9, 12);
      g.lineStyle(8, 0xb4a875);
      g.lineBetween(x, home.y - 10, x, home.y - 35);
      g.fillStyle(0x172b34);
      g.fillEllipse(x, home.y - 35, 9, 5);
    }
    const selected = this.ui.inspectedDigit ?? s.digit;
    if (
      selected &&
      !this.ui.popup.hidden &&
      selected.kind !== "collector" &&
      selected.kind !== "healer"
    ) {
      g.lineStyle(1, CLASSES[selected.kind].color, 0.25);
      g.strokeCircle(selected.x, selected.y, selected.range);
    }
    for (const d of s.combat.digits) {
      const c = CLASSES[d.kind];
      if (d.destination) {
        let p: Point = d;
        for (const waypoint of d.route) {
          this.route(p, waypoint);
          p = waypoint;
        }
      }
      if (d.kind === "collector" || d.kind === "healer") {
        g.lineStyle(1, c.color, 0.5);
        g.strokeCircle(
          d.x,
          d.y,
          d.kind === "healer" ? SUPPORT.healerRadius : d.pickupRadius,
        );
      }
      if (s.group.has(d.id)) {
        g.lineStyle(3, 0x83d9ee, 0.9);
        g.strokeCircle(d.x, d.y, 38);
      }
      if (d.formationActive) {
        g.fillStyle(0xb8b58a, 0.09);
        g.fillCircle(d.x, d.y, 39);
        g.lineStyle(2, 0xc6bf86, 0.7);
        g.strokeCircle(d.x, d.y, 35);
      }
      g.fillStyle(0x07181c, 0.5);
      g.fillEllipse(d.x, d.y + 24, 55, 18);
      const y = d.hoverY;
      if (!["collector", "healer", "lumberjack"].includes(d.kind))
        for (const tip of d.muzzles()) {
          const dx = Math.cos(d.renderAim),
            dy = Math.sin(d.renderAim),
            w = d.bulletRadius;
          const start = { x: tip.x - dx * 36, y: tip.y - dy * 36 };
          const corners = [
            { x: start.x - dy * w, y: start.y + dx * w },
            { x: tip.x - dy * w, y: tip.y + dx * w },
            { x: tip.x + dy * w, y: tip.y - dx * w },
            { x: start.x + dy * w, y: start.y - dx * w },
          ];
          g.fillStyle(0x818b8e);
          g.fillPoints(corners, true);
        }
      g.fillStyle(0x233e40);
      g.fillPoints(this.polygon(d.x, y, 28, Number(c.numeral)), true);
      g.lineStyle(s.selected === d.id ? 3 : 2, c.color);
      g.strokePoints(this.polygon(d.x, y, 28, Number(c.numeral)), true);
      if (d.kind === "lumberjack") {
        const a = d.weaponAngle,
          dx = Math.cos(a),
          dy = Math.sin(a),
          tip = { x: d.x + dx * 42, y: y + dy * 42 },
          neck = { x: d.x + dx * 29, y: y + dy * 29 };
        g.lineStyle(3, 0xb29b77);
        g.lineBetween(d.x + dx * 16, y + dy * 16, neck.x, neck.y);
        g.fillStyle(0xc7d5d3);
        g.fillTriangle(
          tip.x,
          tip.y,
          neck.x - dy * 9,
          neck.y + dx * 9,
          neck.x + dy * 9,
          neck.y - dx * 9,
        );
      }
      if (
        s.ability.remaining > 0 &&
        d.kind !== "collector" &&
        d.kind !== "healer"
      ) {
        g.lineStyle(2, 0x83dbef, 0.7);
        g.strokePoints(this.polygon(d.x, y, 34, Number(c.numeral)), true);
      }
      let label = this.labels.get(d);
      if (!label) {
        label = this.add
          .text(d.x, y, c.numeral, {
            fontFamily: "Arial",
            fontSize: 32,
            fontStyle: "bold",
            color: `#${c.color.toString(16)}`,
          })
          .setOrigin(0.5);
        this.labels.set(d, label);
      }
      label.setPosition(d.x, y);
      g.fillStyle(0x0d2428);
      g.fillRect(d.x - 24, d.y + 34, 48, 4);
      g.fillStyle(d.health / d.maxHealth > 0.4 ? c.color : 0xef9477);
      g.fillRect(d.x - 24, d.y + 34, (48 * d.health) / d.maxHealth, 4);
    }
    const ids = new Set(s.loot.items.map((i) => i.id));
    for (const [id, label] of this.lootLabels)
      if (!ids.has(id)) {
        label.destroy();
        this.lootLabels.delete(id);
      }
    for (const item of s.loot.items) {
      let label = this.lootLabels.get(item.id);
      if (item.kind === "package" || item.kind === "lootbox") {
        if (s.supplyPointers) {
          const zoom = this.cameras.main.zoom;
          const marker = supplyPointer(item, view, zoom);
          const dx = Math.cos(marker.angle),
            dy = Math.sin(marker.angle),
            size = 8 / zoom;
          g.fillStyle(0xf4d58a, 0.48);
          g.fillTriangle(
            marker.x + dx * size,
            marker.y + dy * size,
            marker.x - dx * size - dy * size * 0.65,
            marker.y - dy * size + dx * size * 0.65,
            marker.x - dx * size + dy * size * 0.65,
            marker.y - dy * size - dx * size * 0.65,
          );
        }
        g.fillStyle(item.kind === "lootbox" ? 0x536b97 : 0x977343);
        g.fillRoundedRect(item.x - 23, item.y - 17, 46, 34, 5);
        g.lineStyle(2, 0xf4d58a);
        g.strokeRoundedRect(item.x - 23, item.y - 17, 46, 34, 5);
        g.fillStyle(0xf4d58a);
        g.fillRect(item.x - 3, item.y - 17, 6, 34);
        if (!label) {
          label = this.add
            .text(
              item.x,
              item.y - 44,
              item.kind === "package"
                ? "STARTER PACKAGE\nMove here to open"
                : "SUPPLY LOOTBOX\nMove here to open",
              {
                fontFamily: "Arial",
                fontSize: 11,
                color: "#e9d8a0",
                align: "center",
              },
            )
            .setOrigin(0.5);
          this.lootLabels.set(item.id, label);
        }
      } else {
        const color =
          item.kind === "experience"
            ? 0xf0d186
            : item.kind === "research"
              ? 0xbca1ff
              : 0xc3eb97;
        const xpRadius =
          item.kind === "experience"
            ? 8 + Math.min(16, Math.sqrt(Math.max(0.5, item.amount)) * 0.9)
            : 10;
        g.fillStyle(color, 0.22);
        g.fillCircle(item.x, item.y, xpRadius + 5);
        g.fillStyle(0x213b35);
        if (item.kind === "experience" || item.kind === "research")
          g.fillPoints(this.polygon(item.x, item.y, xpRadius, 4), true);
        else g.fillRoundedRect(item.x - 10, item.y - 12, 20, 24, 3);
        g.lineStyle(1, color);
        if (item.kind === "experience" || item.kind === "research")
          g.strokePoints(this.polygon(item.x, item.y, xpRadius, 4), true);
        else g.strokeRoundedRect(item.x - 10, item.y - 12, 20, 24, 3);
        if (!label) {
          label = this.add
            .text(
              item.x,
              item.y,
              item.kind === "experience" || item.kind === "research"
                ? String(item.amount) + (item.kind === "research" ? " RP" : "")
                : String(item.tile),
              {
                fontFamily: "Arial",
                fontSize: 11,
                color: `#${color.toString(16)}`,
              },
            )
            .setOrigin(0.5);
          this.lootLabels.set(item.id, label);
        }
      }
    }
    for (const camp of s.camps.camps) {
      g.fillStyle(camp.cleared ? 0x40534b : 0x664e3b, 0.6);
      g.fillCircle(camp.x, camp.y, 48);
      g.lineStyle(6, 0x958268);
      g.lineBetween(camp.x - 22, camp.y + 14, camp.x + 22, camp.y - 10);
      g.lineBetween(camp.x - 20, camp.y - 12, camp.x + 20, camp.y + 14);
      if (!camp.cleared) {
        g.fillStyle(0xe8944c);
        g.fillTriangle(
          camp.x,
          camp.y - 36,
          camp.x - 15,
          camp.y + 8,
          camp.x + 15,
          camp.y + 8,
        );
        g.lineStyle(3, 0xb9a27a);
        g.lineBetween(camp.x + 43, camp.y + 20, camp.x + 43, camp.y - 50);
        g.fillStyle(0xc4757e);
        g.fillTriangle(
          camp.x + 43,
          camp.y - 50,
          camp.x + 70,
          camp.y - 40,
          camp.x + 43,
          camp.y - 30,
        );
      }
    }
    for (const o of s.frontier.outposts) {
      const color = o.conquered ? 0x91d8a2 : 0xe0a3a0;
      g.lineStyle(1, color, 0.2);
      g.strokeCircle(o.x, o.y, 240);
      g.fillStyle(o.conquered ? 0x355d49 : 0x654b58);
      g.fillRoundedRect(o.x - 44, o.y - 35, 88, 74, 5);
      g.fillStyle(color);
      for (let n = 0; n < 3; n++)
        g.fillRect(o.x - 44 + n * 34, o.y - 49, 20, 27);
      g.fillStyle(0x19292c);
      g.fillRect(o.x - 10, o.y + 10, 20, 29);
      if (!o.conquered) {
        g.fillStyle(0x25353b);
        g.fillRect(o.x - 48, o.y + 51, 96, 6);
        g.fillStyle(color);
        g.fillRect(
          o.x - 48,
          o.y + 51,
          (96 * o.castle.health) / o.castle.maxHealth,
          6,
        );
      }
      let label = this.outpostLabels[o.id];
      if (!label) {
        label = this.add
          .text(o.x, o.y - 275, "", {
            fontFamily: "Arial",
            fontSize: 12,
            align: "center",
            color: "#ebd1bb",
            backgroundColor: "#142a30",
            padding: { x: 8, y: 5 },
          })
          .setOrigin(0.5);
        this.outpostLabels[o.id] = label;
      }
      label.setText(
        `${o.name}\n${o.conquered ? "CONQUERED · +2 team spaces" : `${Math.ceil(o.castle.health)}/${o.castle.maxHealth} HP · +3 RP / +150 XP / +2 spaces`}`,
      );
    }
    if (this.gesture?.right && this.gesture.moved) {
      const a = this.gesture.worldStart,
        b = this.cursor;
      g.fillStyle(0x8cd9e9, 0.1);
      g.fillRect(
        Math.min(a.x, b.x),
        Math.min(a.y, b.y),
        Math.abs(a.x - b.x),
        Math.abs(a.y - b.y),
      );
      g.lineStyle(2, 0x8cd9e9, 0.8);
      g.strokeRect(
        Math.min(a.x, b.x),
        Math.min(a.y, b.y),
        Math.abs(a.x - b.x),
        Math.abs(a.y - b.y),
      );
    }
    for (const e of s.combat.enemies) {
      if (e.kind === "fortress") continue;
      const ey = e.renderY;
      const c = ENEMIES[e.kind],
        r = c.radius;
      if (c.auraRadius) {
        g.lineStyle(1, c.color, 0.2);
        g.strokeCircle(e.x, ey, c.auraRadius);
      }
      g.fillStyle(0x07181c, 0.45);
      g.fillEllipse(e.x, ey + r, r * 2, 12);
      g.fillStyle(e.slowMultiplier < 1 ? 0xb9e9f5 : c.color);
      if (e.kind === "fast")
        g.fillTriangle(e.x, ey - r, e.x - r, ey + r, e.x + r, ey + r);
      else
        g.fillRoundedRect(
          e.x - r,
          ey - r,
          r * 2,
          r * 2,
          e.kind === "armored" ? 2 : 6,
        );
      if (e.outpostId !== null) {
        g.fillStyle(0x728796);
        g.fillRoundedRect(e.x - r * 0.8, ey - r * 0.95, r * 1.6, r * 0.9, 3);
        g.lineStyle(Math.max(2, r * 0.12), 0xb9c6cd);
        g.lineBetween(
          e.x - r * 0.75,
          ey - r * 0.25,
          e.x + r * 0.75,
          ey - r * 0.25,
        );
        g.lineStyle(Math.max(2, r * 0.14), 0x22343f);
        g.lineBetween(
          e.x - r * 0.5,
          ey - r * 0.45,
          e.x + r * 0.5,
          ey - r * 0.45,
        );
        g.lineBetween(e.x, ey - r * 0.7, e.x, ey + r * 0.15);
        g.fillStyle(0x9fadb6);
        g.fillPoints(
          [
            { x: e.x - r, y: ey + r * 0.15 },
            { x: e.x - r * 0.35, y: ey + r * 0.15 },
            { x: e.x - r * 0.35, y: ey + r * 0.85 },
            { x: e.x - r * 0.7, y: ey + r * 1.1 },
            { x: e.x - r, y: ey + r * 0.85 },
          ],
          true,
        );
      }
      g.fillStyle(0x422f35);
      g.fillCircle(e.x - 4, ey - 2, 2);
      g.fillCircle(e.x + 4, ey - 2, 2);
      g.fillStyle(0x12292d);
      g.fillRect(e.x - r, ey - r - 8, r * 2, 3);
      g.fillStyle(c.color);
      g.fillRect(e.x - r, ey - r - 8, (r * 2 * e.health) / e.maxHealth, 3);
      if (e.isBoss) {
        g.lineStyle(3, c.color);
        g.strokePoints(
          this.polygon(
            e.x,
            ey,
            r + 4,
            e.kind === "juggernaut" ? 6 : e.kind === "wraith" ? 8 : 5,
          ),
          true,
        );
        if (e.warning || e.charging) {
          g.lineStyle(4, 0xffd778, 0.55 + Math.sin(this.time.now / 80) * 0.4);
          g.strokeCircle(e.x, ey, r + 14);
        }
      }
      if (c.attackRange >= 100) {
        const a = e.aim,
          x = e.x + Math.cos(a) * (r + 5),
          y = ey + Math.sin(a) * (r + 5);
        const points = Array.from({ length: 9 }, (_, i) => {
          const t = -Math.PI / 2 + (i * Math.PI) / 8;
          return {
            x:
              x + Math.cos(a) * Math.cos(t) * 5 - Math.sin(a) * Math.sin(t) * 8,
            y:
              y + Math.sin(a) * Math.cos(t) * 5 + Math.cos(a) * Math.sin(t) * 8,
          };
        });
        g.lineStyle(2, e.kind === "mage" ? 0xc7a8ed : 0xc8ae7a);
        g.strokePoints(points, false);
        g.lineStyle(1, 0xe0d6b6);
        g.lineBetween(points[0].x, points[0].y, points[8].x, points[8].y);
      }
    }
    for (const p of s.combat.enemyProjectiles) {
      if (p.kind === "magic") {
        g.fillStyle(0xbb8ef0, 0.18);
        g.fillCircle(p.x, p.y, 9);
        g.fillStyle(0xd4adff);
        g.fillCircle(p.x, p.y, 4);
      } else {
        const t = p.target ?? WORLD.center,
          a = Math.atan2(t.y - p.y, t.x - p.x);
        g.lineStyle(2, 0xf1c68c);
        g.lineBetween(p.x - Math.cos(a) * 10, p.y - Math.sin(a) * 10, p.x, p.y);
        g.fillStyle(0xf4e2bb);
        g.fillTriangle(
          p.x + Math.cos(a) * 3,
          p.y + Math.sin(a) * 3,
          p.x - Math.sin(a) * 3,
          p.y + Math.cos(a) * 3,
          p.x + Math.sin(a) * 3,
          p.y - Math.cos(a) * 3,
        );
      }
    }
    for (const p of s.combat.projectiles) {
      g.fillStyle(CLASSES[p.source.kind].color, 0.2);
      g.fillCircle(p.x, p.y, 7);
      g.fillStyle(CLASSES[p.source.kind].color);
      g.fillCircle(p.x, p.y, p.source.bulletRadius);
    }
  }
}
