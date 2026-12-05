import { CLASSES, ENEMIES, type DigitClass } from "../data/campaign";
import { WORLD } from "../data/balance";
import { GameSession } from "../systems/GameSession";
import type { Digit } from "../entities/Digit";
import { tileCount } from "../systems/TileSystem";
import { Workshop } from "./Workshop";
import { button, el, icon, stat } from "./elements";
export interface CameraControls {
  recenter: () => void;
  zoom: (direction: number) => void;
  project: (p: { x: number; y: number }) => { x: number; y: number };
}
export class GameUI {
  readonly popup = el("aside", "digit-menu");
  readonly workshop: Workshop;
  private hud = el("section", "hud");
  private controls = el("section", "world-controls");
  private values: HTMLElement[] = [];
  private wave = el("strong");
  private timer = el("span", "muted");
  private pause!: HTMLButtonElement;
  private speed!: HTMLButtonElement;
  private surge!: HTMLButtonElement;
  private advance!: HTMLButtonElement;
  private message = el("p", "game-message");
  private bossList = el("div", "boss-list");
  private popupDigit?: Digit;
  private signature = "";
  private healthLabel?: HTMLElement;
  private deploys: HTMLButtonElement[] = [];
  private layout = el("div", "battle-layout");
  private battlefield: HTMLElement;
  private pickup = el("p", "drop-notice");
  private seenPickup = 0;
  private pickupUntil = 0;
  constructor(
    private game: GameSession,
    restart: () => void,
    resurrect: () => void,
    private place: (kind: DigitClass) => void,
    private move: (d: Digit) => void,
    private camera: CameraControls,
  ) {
    this.hud.setAttribute("aria-label", "Kingdom resources");
    for (const [key, label] of [
      ["base", "Base"],
      ["energy", "Energy"],
      ["experience", "Experience"],
      ["points", "Research Points"],
      ["tiles", "Tiles in bag"],
    ] as const) {
      const item = stat(key, label, "0");
      this.values.push(item.querySelector("strong")!);
      this.hud.append(item);
    }
    const actions = el("div", "hud-actions");
    const research = button("Discoveries", () =>
      this.workshop.openResearch(research.getBoundingClientRect()),
    );
    const inventory = button("Inventory", () =>
      this.workshop.openInventory(inventory.getBoundingClientRect()),
    );
    const xp = button("Experience shop", () =>
      this.workshop.openExperienceShop(xp.getBoundingClientRect()),
    );
    actions.append(xp, research, inventory);
    this.hud.append(actions);
    const waveInfo = el("div", "wave-info");
    waveInfo.append(this.wave, this.timer);
    this.advance = button(
      "Start level 1 now",
      () =>
        this.run(() =>
          game.waves.checkpoint ? game.continue() : game.startWave(),
        ),
      "primary",
    );
    this.pause = button("Pause", () => {
      game.paused = !game.paused;
    });
    this.speed = button("1×", () => {
      const speeds = [1, 2, 4, 8] as const;
      game.speed = speeds[(speeds.indexOf(game.speed) + 1) % speeds.length];
    });
    this.speed.setAttribute("aria-label", "Game speed");
    const fresh = button("New expedition", () => this.workshop.openRestart());
    const rebirth = button("Resurrect", () => this.workshop.openResurrect());
    const recenter = button("⌖", camera.recenter);
    recenter.setAttribute("aria-label", "Recenter kingdom");
    const out = button("−", () => camera.zoom(-1)),
      into = button("+", () => camera.zoom(1));
    out.setAttribute("aria-label", "Zoom out");
    into.setAttribute("aria-label", "Zoom in");
    const check = el("input");
    check.type = "checkbox";
    check.onchange = () => game.waves.setCheckpointPause(check.checked);
    const label = el("label", "checkpoint-option");
    label.append(check, document.createTextNode("Pause every 5 levels"));
    this.controls.append(
      waveInfo,
      this.advance,
      this.pause,
      this.speed,
      fresh,
      rebirth,
      recenter,
      out,
      into,
      label,
      this.message,
      this.bossList,
    );
    this.message.setAttribute("role", "status");
    const dock = el("aside", "deployment-dock shop-sidebar");
    dock.setAttribute("aria-label", "Digit shop");
    dock.append(el("h3", "eyebrow", "DIGIT SHOP"));
    for (const kind of Object.keys(CLASSES) as DigitClass[]) {
      const c = CLASSES[kind],
        b = button(`${c.numeral} ${c.name} · ${c.cost}`, () => place(kind));
      b.title = c.description;
      b.prepend(icon("energy"));
      dock.append(b);
      this.deploys.push(b);
    }
    const ability = el("section", "ability-card");
    this.surge = button("Numerical Surge", () => this.run(() => game.surge()));
    ability.append(
      el("h3", "eyebrow", "ABILITY"),
      this.surge,
      el("p", "muted", "All shooters fire 1.8× faster for 6s. Cooldown: 25s."),
    );
    dock.append(ability, this.pickup);
    this.battlefield = document.querySelector("#game")!;
    this.battlefield.before(this.hud, this.controls, this.layout);
    this.layout.append(dock, this.battlefield);
    this.battlefield.append(this.popup);
    this.popup.hidden = true;
    this.workshop = new Workshop(game, restart, resurrect);
  }
  private run(action: () => void) {
    try {
      action();
      this.toast("");
    } catch (e) {
      this.toast((e as Error).message);
    }
  }
  toast(text: string) {
    this.message.textContent = text;
  }
  showDigit(d: Digit) {
    this.popupDigit = d;
    this.signature = "";
    this.popup.hidden = false;
    this.sync();
  }
  hideDigit() {
    this.popup.hidden = true;
  }
  positionMenu(d: Digit) {
    if (this.popup.hidden || d !== this.popupDigit) return;
    const canvas = this.battlefield.querySelector("canvas");
    if (!canvas) return;
    const p = this.camera.project(d),
      width = canvas.clientWidth,
      height = canvas.clientHeight,
      x = (p.x / WORLD.viewWidth) * width,
      y = (p.y / WORLD.viewHeight) * height;
    this.popup.style.visibility =
      x < 0 || x > width || y < 0 || y > height ? "hidden" : "visible";
    const boxWidth = Math.min(240, width - 16);
    this.popup.style.width = `${boxWidth}px`;
    const boxHeight = this.popup.offsetHeight,
      home = this.camera.project(WORLD.center),
      hx = (home.x / WORLD.viewWidth) * width,
      hy = (home.y / WORLD.viewHeight) * height;
    const raw =
      d.x < WORLD.center.x
        ? [
            [x - boxWidth - 38, y - 70],
            [x + 38, y - 70],
            [x - boxWidth / 2, y - boxHeight - 40],
            [x - boxWidth / 2, y + 40],
          ]
        : [
            [x + 38, y - 70],
            [x - boxWidth - 38, y - 70],
            [x - boxWidth / 2, y - boxHeight - 40],
            [x - boxWidth / 2, y + 40],
          ];
    const positions = raw
      .map(([left, top], i) => {
        left = Math.max(8, Math.min(width - boxWidth - 8, left));
        top = Math.max(8, Math.min(height - boxHeight - 8, top));
        const coversHome =
          hx > left - 50 &&
          hx < left + boxWidth + 50 &&
          hy > top - 50 &&
          hy < top + boxHeight + 50;
        return { left, top, score: i + (coversHome ? 1000 : 0) };
      })
      .sort((a, b) => a.score - b.score);
    this.popup.style.left = `${positions[0].left}px`;
    this.popup.style.top = `${positions[0].top}px`;
  }
  sync() {
    const g = this.game;
    this.values[0].textContent = `${g.combat.baseHealth}/100`;
    this.values[1].textContent = String(g.energy);
    this.values[2].textContent = String(g.experience);
    this.values[3].textContent = String(g.research.points);
    this.values[4].textContent = String(tileCount(g.tiles.bag));
    this.wave.textContent =
      g.outcome === "lost"
        ? "KINGDOM FALLEN"
        : g.waves.active
          ? `LEVEL ${g.waves.index + 1}`
          : `PREPARING LEVEL ${g.waves.index + 2}`;
    this.timer.textContent = g.waves.active
      ? `${g.combat.enemies.length} enemies · ${g.loot.items.length} loot items`
      : g.waves.checkpoint
        ? "Checkpoint paused"
        : `Next wave in ${Math.ceil(g.waves.countdown)} seconds`;
    this.advance.textContent = g.waves.checkpoint
      ? "Continue expedition"
      : `Start level ${g.waves.index + 2} now`;
    this.advance.disabled = g.waves.active || g.outcome === "lost";
    this.pause.textContent = g.paused ? "Resume" : "Pause";
    this.pause.disabled = g.outcome === "lost";
    this.speed.textContent = `${g.speed}×`;
    this.surge.textContent =
      g.ability.remaining > 0
        ? `Surge · ${Math.ceil(g.ability.remaining)}s`
        : g.ability.cooldown > 0
          ? `Surge · ${Math.ceil(g.ability.cooldown)}s`
          : "Numerical Surge";
    this.surge.disabled =
      !g.waves.active || g.ability.cooldown > 0 || g.outcome === "lost";
    this.deploys.forEach(
      (b, i) =>
        (b.disabled =
          g.energy < Object.values(CLASSES)[i].cost ||
          g.combat.digits.length >= 9 ||
          g.outcome === "lost"),
    );
    if (g.pickupSerial !== this.seenPickup) {
      this.seenPickup = g.pickupSerial;
      this.pickupUntil = performance.now() + 4000;
      this.pickup.textContent = g.lastPickup;
    }
    this.pickup.hidden = performance.now() > this.pickupUntil;
    const bosses = g.combat.enemies.filter((e) => e.isBoss);
    while (this.bossList.childElementCount > bosses.length)
      this.bossList.lastElementChild?.remove();
    bosses.forEach((e, i) => {
      let row = this.bossList.children[i] as HTMLElement;
      if (!row) {
        row = el("div", "boss-row");
        row.append(el("span"), el("progress"));
        this.bossList.append(row);
      }
      row.querySelector("span")!.textContent =
        `${ENEMIES[e.kind].name} · ${Math.ceil(e.health)}/${Math.ceil(e.maxHealth)}${e.warning ? " · ABILITY INCOMING" : ""}`;
      const bar = row.querySelector("progress")!;
      bar.max = e.maxHealth;
      bar.value = e.health;
    });
    const d = this.popupDigit;
    if (d && !g.combat.digits.includes(d)) this.hideDigit();
    if (d && !this.popup.hidden) {
      const signature = String(d.id);
      if (signature !== this.signature) {
        this.signature = signature;
        this.popup.replaceChildren();
        const heading = el("div", "section-heading");
        heading.append(
          el(
            "strong",
            "",
            `${CLASSES[d.kind].name} ${CLASSES[d.kind].numeral}`,
          ),
          button("×", () => this.hideDigit(), "menu-close"),
        );
        this.healthLabel = el("small", "muted");
        this.popup.append(heading, this.healthLabel);
        const stats = el("div", "mini-stats");
        stats.append(
          stat("damage", "Damage", String(d.damage)),
          stat("speed", "Move speed", String(d.speed)),
          stat("tiles", "Collect radius", String(d.pickupRadius)),
        );
        this.popup.append(stats);
        if (d.kind !== "collector") {
          const modify = button(
            "Modify stats",
            () => this.workshop.openNumbers(d, modify.getBoundingClientRect()),
            "primary",
          );
          this.popup.append(modify);
        }
        this.popup.append(
          button("Move tower", () => {
            this.move(d);
            this.hideDigit();
          }),
        );
      }
      if (this.healthLabel)
        this.healthLabel.textContent = `♥ ${Math.ceil(d.health)}/${d.maxHealth} HP`;
      const damage = this.popup.querySelector(".mini-stats .stat strong");
      if (damage) damage.textContent = String(Number(d.damage.toFixed(2)));
      this.positionMenu(d);
    }
  }
  destroy() {
    this.workshop.destroy();
    this.popup.remove();
    this.hud.remove();
    this.controls.remove();
    this.layout.before(this.battlefield);
    this.layout.remove();
  }
}
