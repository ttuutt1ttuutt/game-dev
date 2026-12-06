import { towerOverviewStats } from "./TowerStats";
import { towerPortrait } from "./UnitArt";
import { animateVisibility } from "./motion";
import type { Enemy } from "../entities/Enemy";
import {
  CLASSES,
  attackSpeedLabel,
  ENEMIES,
  DEATH_BURST,
  towerDeathDamage,
  type DigitClass,
} from "../data/campaign";
import { GameSession } from "../systems/GameSession";
import type { Digit } from "../entities/Digit";
import { tileCount } from "../systems/TileSystem";
import { Workshop } from "./Workshop";
import { button, el, icon, stat, actionLabel } from "./elements";
export interface CameraControls {
  placeWall: (tier: number) => void;
  recenter: () => void;
  zoom: (direction: number) => void;
  refresh: () => void;
}
export class GameUI {
  readonly popup = el("aside", "digit-menu tower-inspector");
  readonly workshop: Workshop;
  private hud = el("section", "hud");
  private controls = el("section", "world-controls");
  private values: HTMLElement[] = [];
  private wave = el("strong");
  private towerCount = el("small", "tower-count");
  private bottleStatus = el("small", "bottle-status");
  private hoverStatsEnabled = true;
  private hoverToggle = el("input");
  private timer = el("span", "muted");
  private pause!: HTMLButtonElement;
  private speed!: HTMLButtonElement;
  private surge!: HTMLButtonElement;
  private advance!: HTMLButtonElement;
  private message = el("p", "game-message");
  private bossList = el("div", "boss-list");
  private popupDigit?: Digit;
  private pinnedDigit?: Digit;
  private hoverUntil = 0;
  private logList = el("ol", "message-log-list");
  private signature = "";
  private healthLabel?: HTMLElement;
  private deploys: HTMLButtonElement[] = [];
  private layout = el("div", "battle-layout");
  private battlefield: HTMLElement;
  private pickup = el("p", "drop-notice");
  private resizeObserver: ResizeObserver;
  private resizeFrame = 0;
  private placementBar = el("section", "wall-placement-controls");
  private supply = el("p", "supply-notice");
  private enemyPopup = el("aside", "enemy-inspector");
  private hoveredEnemy?: Enemy;
  private enemySignature = "";
  private waveTitle = el("section", "wave-announcement");
  private seenWave = 0;
  private seenRetry = 0;
  private seenSupply = 0;
  private supplyUntil = 0;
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
    const codex = button("Enemy codex", () =>
      this.workshop.openCodex(codex.getBoundingClientRect()),
    );
    actionLabel(codex, "Enemy codex", "book");
    const research = button("Discoveries", () =>
      this.workshop.openResearch(research.getBoundingClientRect()),
    );
    const inventory = button("Inventory", () =>
      this.workshop.openInventory(inventory.getBoundingClientRect()),
    );
    const xp = button("Experience shop", () =>
      this.workshop.openExperienceShop(xp.getBoundingClientRect()),
    );
    const calculator = button("Calculator", () =>
      this.workshop.openCalculator(calculator.getBoundingClientRect()),
    );
    actionLabel(calculator, "Calculator", "calculator");
    actionLabel(xp, "Experience shop", "shop");
    actionLabel(research, "Discoveries", "points");
    actionLabel(inventory, "Inventory", "inventory");
    const towerBook = button("Tower codex", () =>
      this.workshop.openTowerCodex(towerBook.getBoundingClientRect()),
    );
    actionLabel(towerBook, "Tower codex", "book");
    actions.append(calculator, xp, research, inventory, codex, towerBook);
    const preferences = el("label", "hover-preference");
    this.hoverToggle.type = "checkbox";
    try {
      this.hoverStatsEnabled =
        localStorage.getItem("digit-frontier-hover-stats") !== "off";
    } catch {}
    this.hoverToggle.checked = this.hoverStatsEnabled;
    this.hoverToggle.onchange = () =>
      this.setHoverStats(this.hoverToggle.checked);
    preferences.append(this.hoverToggle, el("span", "", "Hover to see stats"));
    preferences.title =
      "Turn hover previews on or off. Clicking a tower always opens its overview.";
    const supplyPreference = el("label", "hover-preference");
    const supplyToggle = el("input");
    supplyToggle.type = "checkbox";
    try {
      game.supplyPointers =
        localStorage.getItem("digit-frontier-supply-pointers") !== "off";
    } catch {}
    supplyToggle.checked = game.supplyPointers;
    supplyToggle.onchange = () => {
      game.supplyPointers = supplyToggle.checked;
      try {
        localStorage.setItem(
          "digit-frontier-supply-pointers",
          supplyToggle.checked ? "on" : "off",
        );
      } catch {}
    };
    supplyPreference.append(
      supplyToggle,
      el("span", "", "Supply box pointers"),
    );
    this.hud.append(this.bottleStatus, actions, preferences, supplyPreference);

    const waveInfo = el("div", "wave-info");
    waveInfo.append(this.wave, this.timer);
    this.advance = button(
      "Start level 1 now",
      () => this.run(() => game.startWave()),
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
    const fresh = button("Restart expedition", () =>
      this.workshop.openRestart(),
    );
    const rebirth = button("Resurrect", () => this.workshop.openResurrect());
    const recenter = button("⌖", camera.recenter);
    recenter.setAttribute("aria-label", "Recenter kingdom");
    const out = button("−", () => camera.zoom(-1)),
      into = button("+", () => camera.zoom(1));
    out.setAttribute("aria-label", "Zoom out");
    into.setAttribute("aria-label", "Zoom in");
    actionLabel(fresh, "Restart expedition", "restart");
    fresh.classList.add("restart-expedition");
    actionLabel(rebirth, "Resurrect", "resurrect");
    const runActions = el("div", "run-actions");
    runActions.append(this.advance, this.pause, this.speed, rebirth);

    this.controls.append(
      waveInfo,
      runActions,
      recenter,
      out,
      into,
      fresh,
      this.message,
      this.bossList,
    );
    const log = el("details", "message-log");
    log.append(el("summary", "", "Message log"), this.logList);
    let logClosing = false;
    log.querySelector("summary")!.onclick = (e) => {
      e.preventDefault();
      if (logClosing) return;
      if (!log.open) {
        log.open = true;
        animateVisibility(this.logList, true);
      } else {
        logClosing = true;
        animateVisibility(this.logList, false);
        setTimeout(() => {
          log.open = false;
          logClosing = false;
        }, 210);
      }
    };
    this.logList.setAttribute("role", "log");
    this.logList.setAttribute("aria-label", "Expedition messages");
    this.controls.append(log);
    this.message.setAttribute("role", "status");
    this.supply.setAttribute("role", "status");
    this.supply.setAttribute("aria-live", "polite");
    this.supply.hidden = true;
    this.controls.append(this.supply);
    const dock = el("aside", "deployment-dock shop-sidebar");
    dock.setAttribute("aria-label", "Digit shop");
    const shopContent = el("div", "shop-content");
    const toggle = button(
      "▾",
      () => {
        const collapsed = this.layout.classList.toggle("shop-collapsed");
        if (!collapsed) animateVisibility(shopContent, true);
        toggle.textContent = collapsed ? "▸" : "▾";
        toggle.setAttribute(
          "aria-label",
          collapsed ? "Expand Digit shop" : "Collapse Digit shop",
        );
        toggle.setAttribute("aria-expanded", String(!collapsed));
      },
      "shop-toggle",
    );
    toggle.setAttribute("aria-label", "Collapse Digit shop");
    toggle.setAttribute("aria-expanded", "true");
    const shopHeading = el("div", "digit-shop-heading");
    shopHeading.append(el("strong", "", "Digit shop"), this.towerCount, toggle);
    dock.append(shopHeading, shopContent);
    for (const kind of Object.keys(CLASSES) as DigitClass[]) {
      const c = CLASSES[kind],
        b = button("", () => place(kind));
      b.append(
        towerPortrait(kind),
        el("span", "tower-shop-label", `${c.name} · ${c.cost}`),
      );
      b.setAttribute("aria-label", `${c.name} tower · ${c.cost} Energy`);
      b.title = c.description;
      shopContent.append(b);
      this.deploys.push(b);
    }
    const ability = el("section", "ability-card");
    this.surge = button("Numerical Surge", () => this.run(() => game.surge()));
    ability.append(
      el("h3", "eyebrow", "ABILITY"),
      this.surge,
      el(
        "p",
        "muted",
        "Unlock in the experience shop for 400 XP. Shooters fire 1.8× faster for 6s; 25s cooldown.",
      ),
    );
    const leftRail = el("aside", "left-rail");
    leftRail.append(dock, ability, this.pickup);
    this.battlefield = document.querySelector("#game")!;
    this.battlefield.before(this.controls, this.layout);
    this.layout.append(leftRail, this.battlefield, this.hud);
    this.battlefield.append(this.popup, this.enemyPopup, this.waveTitle);
    this.enemyPopup.hidden = true;
    this.enemyPopup.setAttribute("aria-label", "Enemy preview");
    this.waveTitle.setAttribute("role", "status");
    this.waveTitle.setAttribute("aria-live", "polite");
    this.popup.setAttribute("aria-label", "Tower preview");
    this.resizeObserver = new ResizeObserver(() => {
      cancelAnimationFrame(this.resizeFrame);
      this.resizeFrame = requestAnimationFrame(() => camera.refresh());
    });
    this.resizeObserver.observe(this.battlefield);
    this.popup.hidden = true;
    this.controls.append(this.placementBar);
    this.placementBar.hidden = true;
    this.workshop = new Workshop(game, restart, resurrect, camera.placeWall);
  }
  showWallPlacement(change: (degrees: number) => void, cancel: () => void) {
    this.placementBar.replaceChildren();
    animateVisibility(this.placementBar, true);
    const angle = el("input");
    angle.type = "range";
    angle.min = "0";
    angle.max = "359";
    angle.step = "1";
    angle.value = "0";
    angle.setAttribute("aria-label", "Wall angle");
    const label = el("span", "", "0°");
    const sync = () => {
      label.textContent = `${angle.value}°`;
      change(Number(angle.value));
    };
    angle.oninput = sync;
    this.placementBar.append(
      el("strong", "", "Place wall · rotate, then click map"),
      button("↶ 15°", () => {
        angle.value = String((Number(angle.value) + 345) % 360);
        sync();
      }),
      angle,
      label,
      button("↷ 15°", () => {
        angle.value = String((Number(angle.value) + 15) % 360);
        sync();
      }),
      button("Cancel wall", cancel),
    );
  }
  hideWallPlacement() {
    animateVisibility(this.placementBar, false);
  }
  private run(action: () => void) {
    try {
      action();
      this.toast("");
    } catch (e) {
      this.toast((e as Error).message);
    }
  }
  private record(text: string) {
    if (!text) return;
    this.logList.prepend(el("li", "", text));
    while (this.logList.children.length > 40)
      this.logList.lastElementChild?.remove();
  }
  toast(text: string) {
    this.message.textContent = text;
    this.record(text);
  }
  get inspectedDigit() {
    return this.popup.hidden ? undefined : this.popupDigit;
  }
  setHoverStats(enabled: boolean) {
    this.hoverStatsEnabled = enabled;
    this.hoverToggle.checked = enabled;
    this.hoverUntil = 0;
    try {
      localStorage.setItem(
        "digit-frontier-hover-stats",
        enabled ? "on" : "off",
      );
    } catch {}
    if (!enabled) {
      this.hoverEnemy();
      if (this.popupDigit !== this.pinnedDigit) {
        if (this.pinnedDigit?.alive) this.presentDigit(this.pinnedDigit);
        else this.hideDigit();
      }
    }
  }
  hoverDigit(d?: Digit) {
    if (!this.hoverStatsEnabled) return;
    if (this.workshop.dialog.open) return;
    if (d) {
      this.hoverUntil = 0;
      if (this.popupDigit?.id !== d.id || this.popup.hidden)
        this.presentDigit(d);
    } else if (this.popupDigit !== this.pinnedDigit && !this.hoverUntil)
      this.hoverUntil = performance.now() + 350;
  }

  showDigit(d: Digit) {
    this.pinnedDigit = d;
    this.hoverUntil = 0;
    this.presentDigit(d);
  }
  private presentDigit(d: Digit) {
    this.popupDigit = d;
    this.signature = "";
    this.popup.hidden = false;
    this.layout.classList.add("inspecting");
    this.sync();
    animateVisibility(this.popup, true);
  }
  hoverEnemy(enemy?: Enemy) {
    if (!this.hoverStatsEnabled) enemy = undefined;
    if (this.workshop.dialog.open) enemy = undefined;
    if (enemy === this.hoveredEnemy) return;
    this.hoveredEnemy = enemy;
    this.enemySignature = "";
    this.battlefield.classList.toggle("enemy-inspecting", !!enemy);
    if (enemy) {
      this.renderEnemy();
      animateVisibility(this.enemyPopup, true);
    } else animateVisibility(this.enemyPopup, false);
  }
  private renderEnemy() {
    const enemy = this.hoveredEnemy;
    if (!enemy) return;
    const spec = enemy.spec;
    const signature = `${spec.name}:${enemy.tier}:${Math.ceil(enemy.health)}:${enemy.damageBuff}`;
    if (signature === this.enemySignature) return;
    this.enemySignature = signature;
    this.enemyPopup.replaceChildren(
      el(
        "small",
        "eyebrow",
        `ENEMY · T${enemy.tier}${enemy.isBoss ? " · BOSS" : ""}`,
      ),
      el("strong", "", spec.name),
    );
    const stats = el("div", "mini-stats");
    stats.append(
      stat(
        "base",
        "HP",
        `${Math.ceil(enemy.health)}/${Math.ceil(enemy.maxHealth)}`,
      ),
      stat(
        "damage",
        "Damage",
        Number((spec.damage * enemy.damageBuff).toFixed(1)).toString(),
      ),
      stat("range", "Attack range", spec.attackRange.toFixed(0)),
    );
    this.enemyPopup.append(stats);
    if (enemy.squad !== null)
      this.enemyPopup.append(el("small", "muted", "Coordinated enemy squad"));
    if (enemy.damageReduction)
      this.enemyPopup.append(
        el(
          "small",
          "guard-resistance",
          "Stronghold guard · 50% physical resistance · magical frost bypasses it",
        ),
      );
  }

  hideDigit() {
    this.pinnedDigit = undefined;
    this.popupDigit = undefined;
    this.hoverUntil = 0;
    animateVisibility(this.popup, false);
    this.layout.classList.remove("inspecting");
  }
  sync() {
    if (
      this.hoverUntil &&
      performance.now() > this.hoverUntil &&
      !this.popup.matches(":hover")
    ) {
      this.hoverUntil = 0;
      if (this.pinnedDigit?.alive) this.presentDigit(this.pinnedDigit);
      else this.hideDigit();
    }
    const g = this.game;
    if (g.retrySerial !== this.seenRetry) {
      this.seenRetry = g.retrySerial;
      this.seenSupply = g.supplySerial;
      this.seenPickup = g.pickupSerial;
      this.supplyUntil = this.pickupUntil = 0;
    }
    if (g.waveSerial !== this.seenWave) {
      this.seenWave = g.waveSerial;
      const wave = g.waves.current;
      this.waveTitle.replaceChildren(
        el("small", "", `T${wave.tier} · DEFEND THE KINGDOM`),
        el("h2", "", `Wave ${wave.level}: ${wave.name}`),
      );
      if (wave.enemies.some((k) => ENEMIES[k].boss))
        this.waveTitle.append(el("strong", "boss-incoming", "⚠ BOSS INCOMING"));
      this.waveTitle.getAnimations().forEach((a) => a.cancel());
      if (!matchMedia("(prefers-reduced-motion: reduce)").matches)
        this.waveTitle.animate(
          [
            { opacity: 0, transform: "translate(-50%,-50%) scale(.8)" },
            {
              opacity: 0.55,
              transform: "translate(-50%,-50%) scale(1)",
              offset: 0.15,
            },
            { opacity: 0.55, offset: 0.7 },
            { opacity: 0, transform: "translate(-50%,-55%) scale(1.02)" },
          ],
          { duration: 3200, fill: "both" },
        );
      else
        this.waveTitle.animate(
          [{ opacity: 0.55 }, { opacity: 0.55, offset: 0.8 }, { opacity: 0 }],
          { duration: 3200, fill: "both" },
        );
      this.record(
        `Wave ${wave.level}: ${wave.name} · T${wave.tier}${wave.enemies.some((k) => ENEMIES[k].boss) ? " · Boss incoming" : ""}`,
      );
    }
    if (this.hoveredEnemy) {
      if (
        !this.hoveredEnemy.alive ||
        !g.combat.enemies.includes(this.hoveredEnemy)
      )
        this.hoverEnemy();
      else this.renderEnemy();
    }
    this.values[0].textContent = `${Math.ceil(g.combat.baseHealth)}/100`;
    this.towerCount.textContent = `${Math.max(0, g.towerLimit - g.combat.digits.length)} free · ${g.combat.digits.length}/${g.towerLimit}`;
    this.bottleStatus.textContent =
      g.energyBottleRemaining > 0
        ? `Energy ×1.1 · ${Math.ceil(g.energyBottleRemaining)}s`
        : "";
    this.values[1].textContent = String(Number(g.energy.toFixed(2)));
    this.values[2].textContent = String(Math.round(g.experience));
    this.values[3].textContent = String(g.research.points);
    this.values[4].textContent = String(tileCount(g.tiles.bag));
    this.wave.textContent =
      g.outcome === "lost"
        ? "KINGDOM FALLEN"
        : g.waves.active
          ? `LEVEL ${g.waves.index + 1}`
          : `PREPARING LEVEL ${g.waves.index + 2}`;
    this.timer.textContent = g.waves.active
      ? `${g.combat.enemies.filter((e) => e.outpostId === null).length} enemies · ${g.loot.items.length} loot items`
      : `Next wave in ${Math.ceil(g.waves.countdown)} seconds`;
    const advanceLabel = `Start level ${g.waves.index + 2} now`;
    actionLabel(this.advance, advanceLabel, "play");
    this.advance.disabled = g.waves.active || g.outcome === "lost";
    actionLabel(
      this.pause,
      g.paused ? "Resume" : "Pause",
      g.paused ? "play" : "pause",
    );
    this.pause.disabled = g.outcome === "lost";
    actionLabel(this.speed, `${g.speed}×`, "speed");
    const surgeLabel = !g.surgeUnlocked
      ? "Surge · unlock for 400 XP"
      : g.ability.remaining > 0
        ? `Surge · ${Math.ceil(g.ability.remaining)}s`
        : g.ability.cooldown > 0
          ? `Surge · ${Math.ceil(g.ability.cooldown)}s`
          : "Numerical Surge";
    actionLabel(this.surge, surgeLabel, "energy");
    this.surge.disabled =
      !g.surgeUnlocked ||
      !g.waves.active ||
      g.ability.cooldown > 0 ||
      g.outcome === "lost";
    this.deploys.forEach(
      (b, i) =>
        (b.disabled =
          g.energy < Object.values(CLASSES)[i].cost ||
          g.combat.digits.length >= g.towerLimit ||
          g.outcome === "lost"),
    );
    if (g.supplySerial !== this.seenSupply) {
      this.seenSupply = g.supplySerial;
      this.supplyUntil = performance.now() + 10000;
      this.supply.textContent = `▣ ${g.supplyNotice}`;
      this.record(g.supplyNotice);
    }
    this.supply.hidden = performance.now() > this.supplyUntil;
    if (g.pickupSerial !== this.seenPickup) {
      this.seenPickup = g.pickupSerial;
      this.pickupUntil = performance.now() + 4000;
      this.pickup.textContent = g.lastPickup;
      this.record(g.lastPickup);
    }
    this.pickup.hidden = performance.now() > this.pickupUntil;
    const bosses = g.combat.enemies.filter(
      (e) => e.isBoss && e.outpostId === null,
    );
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
      const overview = towerOverviewStats(d, g);
      const signature = `${d.id}:${d.grid.join(":")}:${overview.map((s) => s.label + s.value).join(":")}`;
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
        for (const item of overview)
          stats.append(stat(item.icon, item.label, item.value));
        this.popup.append(stats);
        const modify = button(
          "Modify stats",
          () => this.workshop.openNumbers(d, modify.getBoundingClientRect()),
          "primary",
        );
        this.popup.append(modify);
        const equipped = el("section", "equipped-mini");
        equipped.setAttribute("aria-label", "Equipped tiles");
        equipped.append(el("small", "", "Equipped tiles"));
        const slots = el("div", "equipped-mini-slots");
        for (const tile of d.grid) {
          slots.append(
            el(
              "span",
              `mini-equipped-tile ${typeof tile === "string" ? "symbol-tile" : ""}`,
              tile === null ? "—" : String(tile),
            ),
          );
        }
        equipped.append(slots);
        if (!["collector", "healer"].includes(d.kind))
          this.popup.append(equipped);
      }
      if (this.healthLabel)
        this.healthLabel.textContent = `♥ ${Math.ceil(d.health)}/${d.maxHealth} HP`;
      const damage = this.popup.querySelector(
        ".mini-stats .stat-damage strong",
      );
      if (damage) damage.textContent = String(Number(d.damage.toFixed(2)));
    }
  }
  destroy() {
    this.resizeObserver.disconnect();
    cancelAnimationFrame(this.resizeFrame);
    this.workshop.destroy();
    this.popup.remove();
    this.enemyPopup.remove();
    this.waveTitle.remove();
    this.hud.remove();
    this.controls.remove();
    this.layout.before(this.battlefield);
    this.layout.remove();
  }
}
