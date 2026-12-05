import { BALANCE, WORLD } from "../data/balance";
import { CLASSES, type DigitClass } from "../data/campaign";
import { GameSession } from "../systems/GameSession";
import type { Digit } from "../entities/Digit";
import { tileCount } from "../systems/TileSystem";
import { Workshop } from "./Workshop";
import { button, el, icon, stat } from "./elements";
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
  private popupDigit?: Digit;
  private healthLabel?: HTMLElement;
  private signature = "";
  private deploymentButtons: HTMLButtonElement[] = [];
  private drop = el("span", "drop-notice");
  private seenDrop = 0;
  private dropUntil = 0;
  constructor(
    private game: GameSession,
    restart: () => void,
    private place: (kind: DigitClass) => void,
    private move: (digit: Digit) => void,
  ) {
    this.hud.setAttribute("aria-label", "Kingdom resources");
    for (const [key, label] of [
      ["base", "Base"],
      ["energy", "Energy"],
      ["points", "Research Points"],
      ["tiles", "Tiles"],
    ] as const) {
      const item = stat(key, label, "0");
      this.values.push(item.querySelector("strong")!);
      this.hud.append(item);
    }
    const buttons = el("div", "hud-actions");
    const research = button("Discoveries", () =>
      this.workshop.openResearch(research.getBoundingClientRect()),
    );
    research.prepend(icon("points"));
    const inventory = button("Inventory", () =>
      this.workshop.openInventory(inventory.getBoundingClientRect()),
    );
    inventory.prepend(icon("tiles"));
    buttons.append(research, inventory);
    this.hud.append(buttons);
    const waveInfo = el("div", "wave-info");
    waveInfo.append(this.wave, this.timer);
    this.controls.append(waveInfo);
    this.advance = button(
      "Start level 1 now",
      () =>
        this.run(() =>
          this.game.waves.checkpoint
            ? this.game.continue()
            : this.game.startWave(),
        ),
      "primary",
    );
    this.pause = button("Pause", () => {
      game.paused = !game.paused;
    });
    this.speed = button("1×", () => {
      game.speed = game.speed === 1 ? 2 : 1;
    });
    this.speed.setAttribute("aria-label", "Game speed");
    this.surge = button("Numerical Surge", () => this.run(() => game.surge()));
    const checkpointLabel = el("label", "checkpoint-option");
    const check = el("input");
    check.type = "checkbox";
    check.onchange = () => {
      game.waves.setCheckpointPause(check.checked);
    };
    checkpointLabel.append(
      check,
      document.createTextNode("Pause every 5 levels"),
    );
    this.controls.append(
      this.advance,
      this.pause,
      this.speed,
      this.surge,
      checkpointLabel,
    );
    const dock = el("aside", "deployment-dock shop-sidebar");
    dock.setAttribute("aria-label", "Digit shop");
    dock.append(el("h3", "eyebrow", "DIGIT SHOP"));
    for (const kind of Object.keys(CLASSES) as DigitClass[]) {
      const c = CLASSES[kind];
      const b = button(`${c.numeral}  ${c.name} · ${c.cost}`, () =>
        place(kind),
      );
      b.title = `${c.description} Select, then click open ground. Cost: ${c.cost} Energy.`;
      b.prepend(icon("energy"));
      this.deploymentButtons.push(b);
      dock.append(b);
    }
    const restartButton = button("New expedition", () =>
      this.workshop.dialog.open ? undefined : this.openRestart(restart),
    );
    dock.append(restartButton, this.drop);
    this.message.setAttribute("role", "status");
    this.controls.append(this.message);
    document.querySelector("#game")!.before(this.hud, this.controls);
    const layout = el("div", "battle-layout");
    const battlefield = document.querySelector<HTMLElement>("#game")!;
    battlefield.before(layout);
    layout.append(dock, battlefield);
    document.querySelector("#game")!.append(this.popup);
    this.popup.hidden = true;
    this.workshop = new Workshop(game, restart);
    this.destroyDock = () => {
      layout.before(battlefield);
      layout.remove();
    };
  }
  private destroyDock: () => void;
  private openRestart(restart: () => void) {
    const dialog = el("dialog", "small-dialog");
    const prior = this.game.paused;
    this.game.paused = true;
    dialog.append(
      el("h2", "", "Start a new expedition?"),
      el(
        "p",
        "muted",
        "Current run supplies will be abandoned. Recovery happens on defeat only. Your safe inventory stays saved.",
      ),
      button(
        "Start new",
        () => {
          dialog.close();
          restart();
        },
        "primary",
      ),
      button("Cancel", () => dialog.close()),
    );
    dialog.addEventListener("close", () => {
      this.game.paused = prior;
      dialog.remove();
    });
    this.auxDialog = dialog;
    document.body.append(dialog);
    dialog.showModal();
  }
  private auxDialog?: HTMLDialogElement;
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
  showDigit(digit: Digit) {
    this.popupDigit = digit;
    this.signature = "";
    this.popup.hidden = false;
    this.sync();
  }
  hideDigit() {
    this.popup.hidden = true;
  }
  positionMenu(digit: Digit) {
    if (this.popup.hidden || digit !== this.popupDigit) return;
    const canvas = document.querySelector("canvas");
    if (!canvas) return;
    const width = canvas.clientWidth,
      height = canvas.clientHeight;
    const x = (digit.x / WORLD.width) * width,
      y = (digit.y / WORLD.height) * height;
    const boxWidth = Math.min(240, width - 16);
    this.popup.style.width = `${boxWidth}px`;
    this.popup.style.left = `${Math.max(8, Math.min(width - boxWidth - 8, x + 28))}px`;
    this.popup.style.top = `${Math.max(8, Math.min(height - this.popup.offsetHeight - 8, y - 100))}px`;
  }
  sync() {
    const g = this.game;
    this.values[0].textContent = `${g.combat.baseHealth}/${BALANCE.baseHealth}`;
    this.values[1].textContent = String(g.energy);
    this.values[2].textContent = String(g.research.points);
    this.values[3].textContent = String(tileCount(g.tiles.bag));
    this.wave.textContent =
      g.outcome === "lost"
        ? "KINGDOM FALLEN"
        : g.waves.active
          ? `LEVEL ${g.waves.index + 1}`
          : `PREPARING LEVEL ${g.waves.index + 2}`;
    this.timer.textContent =
      g.outcome === "lost"
        ? "30% recovered to safe inventory"
        : g.waves.active
          ? `${g.combat.enemies.length} enemies · ${g.waves.spawned}/${g.waves.current.enemies.length} spawned`
          : g.waves.checkpoint
            ? "Checkpoint paused · continue when ready"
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
        ? `⚡ Surge ${Math.ceil(g.ability.remaining)}s`
        : g.ability.cooldown > 0
          ? `Surge · ${Math.ceil(g.ability.cooldown)}s`
          : "Numerical Surge";
    this.surge.disabled =
      !g.waves.active || g.ability.cooldown > 0 || g.outcome === "lost";
    this.deploymentButtons.forEach(
      (b, i) =>
        (b.disabled =
          g.energy < Object.values(CLASSES)[i].cost ||
          g.combat.digits.length >= 9 ||
          g.outcome === "lost"),
    );
    if (g.dropSerial !== this.seenDrop) {
      this.seenDrop = g.dropSerial;
      this.dropUntil = performance.now() + 3000;
      this.drop.textContent = `+ ${g.lastDrop} tile collected`;
    }
    this.drop.hidden = performance.now() > this.dropUntil;
    const d = this.popupDigit;
    if (d && !g.combat.digits.includes(d)) this.hideDigit();
    if (d && !this.popup.hidden) {
      const sig = JSON.stringify([
        d.id,
        d.damage,
        d.range,
        d.attackInterval,
        d.level,
        d.rank,
      ]);
      if (sig !== this.signature) {
        this.signature = sig;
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
          stat("damage", "Damage", d.damage.toFixed(1)),
          stat("speed", "Shots/s", (1 / d.attackInterval).toFixed(1)),
          stat("range", "Range", d.range.toFixed(0)),
        );
        this.popup.append(stats);
        const modify = button(
          "Modify numbers",
          () => this.workshop.openNumbers(d, modify.getBoundingClientRect()),
          "primary",
        );
        const upgrade = button("Upgrades", () =>
          this.workshop.openUpgrades(d, upgrade.getBoundingClientRect()),
        );
        this.popup.append(
          modify,
          button("Move Digit", () => {
            this.move(d);
            this.hideDigit();
          }),
          upgrade,
        );
      }
      if (this.healthLabel)
        this.healthLabel.textContent = `♥ ${Math.ceil(d.health)}/${d.maxHealth} HP · Level ${d.level} · Rank ${d.rank}`;
      this.positionMenu(d);
    }
  }
  destroy() {
    this.auxDialog?.remove();
    this.workshop.destroy();
    this.popup.remove();
    this.hud.remove();
    this.controls.remove();
    this.destroyDock();
  }
}
