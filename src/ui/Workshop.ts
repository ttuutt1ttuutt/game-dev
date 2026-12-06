import { towerFullStats } from "./TowerStats";
import { towerPortrait } from "./UnitArt";
import { towerCodex } from "./TowerCodex";
import { enemyCodex } from "./EnemyCodex";
import {
  enemyTier,
  attackSpeedLabel,
  SYMBOL_PACKS,
  ENERGY_BOTTLE,
  RESEARCH_GEMS,
  SURGE,
  KINGDOM_HEALING,
  CLASSES,
  NUMBER_BOXES,
  EXPERIENCE_SHOP,
  SUPPORT,
  WALL,
  LAUNCHER,
} from "../data/campaign";
import { GameSession } from "../systems/GameSession";
import type { Digit } from "../entities/Digit";
import {
  tileKey,
  readTile,
  tileCount,
  validateRecipe,
  type Tile,
  type Recipe,
} from "../systems/TileSystem";
import { ResearchMap } from "./ResearchMap";
import { CalculatorView } from "./CalculatorView";
import { button, el, icon, stat } from "./elements";
type Drag = { source: "bag" | "slot"; tile: Tile; index?: 0 | 1 | 2 };
const MIME = "application/x-digit-frontier-tile";
export class Workshop {
  readonly dialog = el("dialog", "workshop-dialog");
  private card = el("section", "workshop-card");
  private title = el("h2");
  private content = el("div", "workshop-content");
  private priorPause = false;
  isKingdomPreview = false;
  private closing = false;
  private motionVersion = 0;
  private disposed = false;
  private origin?: DOMRect;
  private digit?: Digit;
  private active: 0 | 1 | 2 = 0;
  private statsTab: "stats" | "tiles" = "stats";
  private shopResult = "";
  private shopTab = "numbers";
  private purchaseUntil = 0;
  private purchaseTimer?: ReturnType<typeof setTimeout>;
  constructor(
    private game: GameSession,
    private restart: () => void,
    private resurrect: () => void,
    private placeWall: (tier: number) => void,
  ) {
    const heading = el("header", "workshop-heading");
    const group = el("div");
    group.append(
      el("small", "eyebrow", "DIGIT FRONTIER / PREVIEW"),
      this.title,
    );
    const close = button("×", () => this.close(), "close-button");
    close.setAttribute("aria-label", "Close preview");
    heading.append(group, close);
    this.card.append(heading, this.content);
    this.dialog.append(this.card);
    this.dialog.setAttribute("aria-label", "Digit Frontier preview");
    document.body.append(this.dialog);
    this.dialog.addEventListener("cancel", (e) => {
      e.preventDefault();
      this.close();
    });
    this.dialog.addEventListener("click", (e) => {
      if (e.target === this.dialog) this.close();
    });
  }
  private show(title: string, origin?: DOMRect) {
    const trigger =
      origin ??
      (document.activeElement instanceof HTMLElement
        ? document.activeElement.getBoundingClientRect()
        : undefined);
    this.origin = trigger;
    this.motionVersion++;
    this.card.getAnimations().forEach((a) => a.cancel());
    this.closing = false;
    this.isKingdomPreview = false;
    this.card.classList.remove(
      "compact-workshop",
      "research-workshop",
      "codex-workshop",
      "shop-workshop",
      "calculator-workshop",
      "inventory-workshop",
      "kingdom-workshop",
      "defeat-workshop",
    );
    this.title.textContent = title;
    this.content.replaceChildren();
    if (!this.dialog.open) {
      this.priorPause = this.game.paused;
      this.game.paused = true;
      this.dialog.showModal();
    }
    const r = this.card.getBoundingClientRect(),
      x = trigger ? trigger.x + trigger.width / 2 - r.x - r.width / 2 : 0,
      y = trigger ? trigger.y + trigger.height / 2 - r.y - r.height / 2 : 15;
    if (!matchMedia("(prefers-reduced-motion: reduce)").matches)
      this.card.animate(
        [
          { opacity: 0, transform: `translate(${x}px,${y}px) scale(.055)` },
          { opacity: 1, transform: "scale(1)" },
        ],
        { duration: 330, easing: "cubic-bezier(.2,.8,.2,1)" },
      );
  }
  dismiss() {
    this.motionVersion++;
    this.card.getAnimations().forEach((a) => a.cancel());
    if (this.dialog.open) this.dialog.close();
    this.game.paused = this.priorPause;
    this.closing = false;
  }
  close() {
    if (!this.dialog.open || this.closing) return;
    this.closing = true;
    const version = ++this.motionVersion;
    this.card.getAnimations().forEach((a) => a.cancel());
    const finish = () => {
      if (!this.disposed && version === this.motionVersion) this.dismiss();
    };
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) finish();
    else {
      const r = this.card.getBoundingClientRect(),
        trigger = this.origin;
      const x = trigger ? trigger.x + trigger.width / 2 - r.x - r.width / 2 : 0;
      const y = trigger
        ? trigger.y + trigger.height / 2 - r.y - r.height / 2
        : 0;
      this.card
        .animate(
          [
            { opacity: 1, transform: "scale(1)" },
            { opacity: 0, transform: `translate(${x}px,${y}px) scale(.055)` },
          ],
          { duration: 230, easing: "cubic-bezier(.4,0,.6,1)" },
        )
        .finished.then(finish)
        .catch(() => {});
    }
  }
  openCodex(origin?: DOMRect) {
    this.show("Enemy codex", origin);
    this.card.classList.add("codex-workshop");
    enemyCodex(this.content, enemyTier(Math.max(1, this.game.waves.index + 1)));
  }
  openTowerCodex(origin?: DOMRect) {
    this.show("Tower codex", origin);
    this.card.classList.add("codex-workshop");
    towerCodex(this.content);
  }
  private attempt(action: () => void, render?: () => void) {
    try {
      action();
      render?.();
    } catch (e) {
      this.content.querySelector(".action-error")?.remove();
      this.content.append(el("p", "error action-error", (e as Error).message));
    }
  }
  private confirm(text: string, action: () => void, back: () => void) {
    this.content.querySelector(".review-box")?.remove();
    const box = el("section", "review-box");
    box.append(
      el("p", "", text),
      button("Confirm", () => this.attempt(action, back), "primary"),
      button("Cancel", back),
    );
    this.content.append(box);
    if (!matchMedia("(prefers-reduced-motion: reduce)").matches)
      box.animate(
        [
          { opacity: 0, transform: "scale(.08)" },
          { opacity: 1, transform: "scale(1)" },
        ],
        { duration: 220, easing: "ease-out" },
      );
    box.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }
  private drag(node: HTMLElement, data: Drag) {
    node.draggable = true;
    node.ondragstart = (e) => {
      e.dataTransfer?.setData(MIME, JSON.stringify(data));
      if (e.dataTransfer) e.dataTransfer.effectAllowed = "move";
    };
  }
  private payload(e: DragEvent): Drag | null {
    try {
      const data = JSON.parse(e.dataTransfer?.getData(MIME) ?? "null");
      if (
        !data ||
        !["bag", "slot"].includes(data.source) ||
        readTile(tileKey(data.tile)) === null ||
        (data.source === "slot" && ![0, 1, 2].includes(data.index))
      )
        return null;
      return data;
    } catch {
      return null;
    }
  }
  openNumbers(d: Digit, origin?: DOMRect) {
    this.digit = d;
    this.game.selected = d.id;
    this.active = 0;
    this.statsTab = "stats";
    this.show(`Digit ${CLASSES[d.kind].numeral} · modify stats`, origin);
    this.card.classList.add("compact-workshop");
    this.renderStats();
  }
  private statsTabs() {
    const tabs = el("nav", "calculator-tabs tower-stats-tabs");
    tabs.append(
      button(
        "All stats",
        () => {
          this.statsTab = "stats";
          this.renderStats();
        },
        this.statsTab === "stats" ? "selected" : "",
      ),
    );
    if (this.digit && !["collector", "healer"].includes(this.digit.kind))
      tabs.append(
        button(
          "Damage tiles",
          () => {
            this.statsTab = "tiles";
            this.renderStats();
          },
          this.statsTab === "tiles" ? "selected" : "",
        ),
      );
    return tabs;
  }
  private renderStats() {
    if (this.statsTab === "tiles") {
      this.renderDamageEditor();
      return;
    }
    const d = this.digit!,
      c = CLASSES[d.kind];
    this.content.replaceChildren(this.statsTabs());
    const heading = el("div", "tower-stats-heading");
    heading.append(
      towerPortrait(d.kind),
      el("h3", "", `${c.name} ${c.numeral}`),
    );
    this.content.append(heading);
    const grid = el("section", "tower-stat-grid");
    grid.setAttribute("aria-label", "Tower full stats");
    for (const s of towerFullStats(d, this.game))
      grid.append(stat(s.icon, s.label, s.value));
    this.content.append(
      grid,
      el(
        "p",
        "muted tower-stats-note",
        ["collector", "healer"].includes(d.kind)
          ? "Healing and collection work automatically. Support towers do not use damage tiles."
          : "Choose Damage tiles to edit the equipped equation. Its damage bonus is limited to this tower’s cap.",
      ),
    );
  }
  private renderDamageEditor() {
    const d = this.digit!;
    this.content.replaceChildren(this.statsTabs());
    this.content.append(
      el("h3", "", "Damage"),
      el(
        "p",
        "muted",
        d.dividesBullets
          ? `Base ${CLASSES[d.kind].damage} + first digit, capped at ${d.damageCap}, shared across the right digit’s bullets.`
          : `Base ${CLASSES[d.kind].damage} + equation bonus, capped at ${d.damageCap}. Larger results use the cap.`,
      ),
    );
    const grid = el("div", "expression-grid");
    for (const i of [0, 1, 2] as const) {
      const wrap = el("div", "slot-wrap");
      const slot = button(
        "",
        () => {
          this.active = i;
          this.renderStats();
        },
        `expression-slot ${this.active === i ? "selected" : ""}`,
      );
      slot.setAttribute(
        "aria-label",
        `${i === 1 ? "Symbol" : i === 0 ? "Left number" : "Right number"} slot`,
      );
      slot.append(
        el("small", "", i === 1 ? "SYMBOL" : "NUMBER"),
        el("strong", "", d.grid[i] === null ? "—" : String(d.grid[i])),
      );
      if (d.grid[i] !== null)
        this.drag(slot, { source: "slot", tile: d.grid[i]!, index: i });
      wrap.ondragover = (e) => {
        e.preventDefault();
      };
      wrap.ondrop = (e) => {
        e.preventDefault();
        const data = this.payload(e);
        if (!data) return;
        this.attempt(
          () => {
            if (data.source === "slot") this.game.moveGridTile(data.index!, i);
            else this.game.setGridSlot(i, data.tile);
          },
          () => this.renderStats(),
        );
      };
      wrap.append(slot);
      if (d.grid[i] !== null) {
        const remove = button(
          "×",
          () =>
            this.attempt(
              () => this.game.returnGridTile(i),
              () => this.renderStats(),
            ),
          "return-tile",
        );
        remove.setAttribute(
          "aria-label",
          `Return ${i === 1 ? "symbol" : i === 0 ? "left number" : "right number"} tile`,
        );
        wrap.append(remove);
      }
      grid.append(wrap);
    }
    const result = el("output", "expression-result");
    result.setAttribute(
      "aria-label",
      d.dividesBullets ? "Damage per shot" : "Damage addition",
    );
    result.append(
      el("small", "", d.dividesBullets ? "DAMAGE / SHOT" : "DAMAGE +"),
      el(
        "strong",
        "",
        d.result === null
          ? ""
          : String(
              Number(
                (d.dividesBullets ? d.damage / d.volleySize : d.result).toFixed(
                  3,
                ),
              ),
            ),
      ),
    );
    grid.append(result);
    this.content.append(
      grid,
      stat("damage", "Total damage", String(Number(d.damage.toFixed(2)))),
    );
    if (d.dividesBullets)
      this.content.append(
        el(
          "p",
          "muted",
          `${d.volleySize} bullets × ${(d.damage / d.volleySize).toFixed(2)} damage = ${d.damage} total. Base damage + first digit; bullets share nearby targets or focus one enemy.`,
        ),
      );
    if (d.slowsOnHit)
      this.content.append(
        el("p", "muted", "Hits slow by 1% for 4 seconds; stacks cap at 5%."),
      );
    const error = this.game.gridError(d);
    this.content.append(
      el(
        "p",
        error ? "error" : "muted",
        error ||
          "Tiles stay in their slots. Drag them down to return them; changes take effect immediately.",
      ),
    );
    const bag = el("section", "tile-return-zone");
    bag.setAttribute("aria-label", "Tile inventory drop area");
    bag.append(
      el("h3", "", "Tile inventory"),
      el(
        "p",
        "muted",
        "Drag a tile onto a matching slot. Drag a slotted tile here to put it back. Clicking tiles and the small return buttons also works.",
      ),
    );
    bag.ondragover = (e) => e.preventDefault();
    bag.ondrop = (e) => {
      e.preventDefault();
      const data = this.payload(e);
      if (data?.source === "slot")
        this.attempt(
          () => this.game.returnGridTile(data.index!),
          () => this.renderStats(),
        );
    };
    const tiles = el("div", "tile-bag");
    for (const [key, n] of Object.entries(this.game.tiles.bag)) {
      if (n <= 0) continue;
      const tile = readTile(key);
      if (tile === null) continue;
      const b = button(
        "",
        () =>
          this.attempt(
            () => {
              let slot = this.active;
              if (typeof tile === "string") slot = 1;
              else if (slot === 1) slot = 0;
              this.game.setGridSlot(slot, tile);
              this.active = slot === 0 ? 1 : slot === 1 ? 2 : 0;
            },
            () => this.renderStats(),
          ),
        `tile ${typeof tile === "string" ? "symbol-tile" : ""}`,
      );
      b.append(el("strong", "", String(tile)), el("small", "", `×${n}`));
      b.setAttribute("aria-label", `Tile ${tile}, ${n} owned`);
      this.drag(b, { source: "bag", tile });
      tiles.append(b);
    }
    bag.append(tiles);
    if (!tiles.childElementCount)
      bag.append(
        el(
          "p",
          "muted",
          "Your bag is empty. Collect the starter package or physical loot, or buy tiles with experience.",
        ),
      );
    this.content.append(bag);
  }
  openKingdom(origin?: DOMRect) {
    this.show("Kingdom · health & upgrades", origin);
    this.isKingdomPreview = true;
    this.renderKingdom();
  }
  private renderKingdom() {
    this.isKingdomPreview = true;
    this.card.classList.add("kingdom-workshop");
    this.content.replaceChildren();
    const g = this.game;
    this.content.append(
      stat("base", "Kingdom HP", `${Math.ceil(g.combat.baseHealth)}/100`),
    );
    const cards = el("div", "kingdom-upgrades");
    const card = (
      title: string,
      description: string,
      label: string,
      cost: number | null,
      action: () => void,
    ) => {
      const section = el("section", "upgrade-card");
      section.append(el("h3", "", title), el("p", "muted", description));
      const b = button(
        cost === null ? "Fully upgraded" : `${label} · ${cost} Energy`,
        () => this.attempt(action, () => this.renderKingdom()),
        "primary",
      );
      b.disabled =
        cost === null || g.energy < (cost ?? Infinity) || g.outcome === "lost";
      section.append(b);
      cards.append(section);
    };
    card(
      "Damage caps",
      `Boost every class cap by 10. Current Rapid ${20 + g.damageInputRank * 10 + g.research.rank("math") * 2}, Balanced ${g.damageInputCap}, Heavy ${60 + g.damageInputRank * 10 + g.research.rank("math") * 2}. Equations clamp at the cap instead of failing.`,
      "Increase damage caps",
      g.upgradeCost,
      () => g.upgradeDamageInput(),
    );
    card(
      "Tower capacity",
      `${g.combat.digits.length}/${g.towerLimit} deployed. Add one space.`,
      "Expand team",
      g.towerLimitCost,
      () => g.upgradeTowerLimit(),
    );
    card(
      "Ricochet rounds",
      "Rank I: 5% / one extra enemy. II: 10% / two. III: 15% / three. Closest unhit target within 224 units.",
      "Upgrade ricochet",
      g.ricochetCost,
      () => g.upgradeRicochet(),
    );
    card(
      "Automated launchers",
      "Launch an AOE bomb at the furthest enemy. Rank II also targets the closest enemy.",
      "Install launcher",
      g.launcherCost,
      () => g.upgradeLauncher(),
    );
    card(
      "Kingdom healing",
      `Rank ${g.kingdomHealingRank}/5 · ${Math.round(KINGDOM_HEALING.fractions[g.kingdomHealingRank] * 100)}% end-wave healing. Radius 200 inner / 400 outer. All outer buffs operate at 75% strength.`,
      "Upgrade healing",
      g.kingdomHealingCost,
      () => g.upgradeKingdomHealing(),
    );
    const walls = el("section", "upgrade-card"),
      select = el("select");
    select.setAttribute("aria-label", "Wall tier");
    for (let i = 0; i <= g.wallTier; i++) {
      const o = el(
        "option",
        "",
        `${WALL.health[i]} HP · ${WALL.costs[i]} Energy`,
      );
      o.value = String(i);
      select.append(o);
    }
    const place = button(
      "Place wall",
      () => {
        const tier = Number(select.value);
        this.dismiss();
        this.placeWall(tier);
      },
      "primary",
    );
    const sync = () =>
      (place.disabled =
        g.energy < WALL.costs[Number(select.value)] || g.outcome === "lost");
    select.onchange = sync;
    sync();
    walls.append(
      el("h3", "", "Defensive walls"),
      el(
        "p",
        "muted",
        "Rotate three blocks before placing. Wall research upgrades existing walls, preserving damage already taken.",
      ),
      select,
      place,
    );
    cards.append(walls);
    this.content.append(cards);
  }
  private purchase(button: HTMLButtonElement, action: () => void) {
    if (performance.now() < this.purchaseUntil) return;
    this.attempt(() => {
      action();
      this.purchaseUntil = performance.now() + 200;
      button.disabled = true;
      button.setAttribute("aria-busy", "true");
      button.prepend(el("span", "purchase-spinner"));
      this.purchaseTimer = setTimeout(() => {
        if (
          !this.disposed &&
          this.dialog.open &&
          this.title.textContent === "Experience shop"
        )
          this.renderExperienceShop();
      }, 200);
    });
  }
  openExperienceShop(origin?: DOMRect) {
    this.show("Experience shop", origin);
    this.shopResult = "";
    this.renderExperienceShop();
  }
  private renderExperienceShop() {
    const g = this.game;
    this.card.classList.add("shop-workshop");
    this.content.replaceChildren();
    const top = el("div", "shop-toolbar"),
      tabs = el("nav", "calculator-tabs");
    top.append(
      stat("experience", "Experience", String(Math.round(g.experience))),
    );
    for (const [id, label] of [
      ["numbers", "Number boxes"],
      ["symbols", "Symbol packs"],
      ["supplies", "Supplies & RP"],
    ])
      tabs.append(
        button(
          label,
          () => {
            this.shopTab = id;
            this.renderExperienceShop();
          },
          this.shopTab === id ? "selected" : "",
        ),
      );
    top.append(tabs);
    this.content.append(top);
    const market = el("div", "tile-market-layout"),
      stock = el("section", "tile-market-stock"),
      inventory = el("aside", "shop-inventory");
    inventory.setAttribute("aria-label", "Available inventory");
    inventory.append(
      el("h3", "", "Your inventory"),
      el("small", "muted", "Available bag tiles"),
    );
    const list = el("div", "shop-inventory-tiles");
    for (const [key, count] of Object.entries(g.tiles.bag)) {
      const tile = readTile(key);
      if (tile !== null && count > 0)
        list.append(
          el(
            "span",
            `inventory-chip ${typeof tile === "string" ? "symbol-tile" : ""}`,
            `${tile} × ${count}`,
          ),
        );
    }
    if (!list.childElementCount)
      list.append(el("p", "muted", "No available tiles."));
    inventory.append(
      list,
      el(
        "p",
        "muted",
        g.energyBottleRemaining > 0
          ? `Energy ×1.1 · ${Math.ceil(g.energyBottleRemaining)}s remaining`
          : "No Energy Bottle active",
      ),
    );
    const products = el("div", "shop-products");
    const product = (
      name: string,
      description: string,
      cost: number,
      action: () => void,
      disabled = false,
    ) => {
      const c = el("section", "upgrade-card");
      const buy = button(
        `Buy ${name} · ${cost} XP`,
        () => this.purchase(buy, action),
        "primary",
      );
      buy.disabled =
        disabled ||
        g.experience < cost ||
        g.outcome === "lost" ||
        performance.now() < this.purchaseUntil;
      c.append(el("h3", "", name), el("p", "muted", description), buy);
      products.append(c);
    };
    if (this.shopTab === "numbers")
      for (const box of NUMBER_BOXES)
        product(
          `T${box.tier} box`,
          `One number ${box.min}–${box.max}. ${(box.symbolChance * 100).toFixed(1)}% bonus symbol chance.`,
          g.numberBoxCost(box.tier),
          () => {
            const p = g.buyNumberBox(box.tier);
            this.shopResult = `T${box.tier} opened · ${p.number}${p.symbol ? " + " + p.symbol : ""}`;
          },
        );
    else if (this.shopTab === "symbols")
      for (const pack of SYMBOL_PACKS)
        product(
          pack.name,
          `${pack.tier === 1 ? 1 : 3} symbol${pack.tier === 1 ? "" : "s"}. ${pack.basic * 100}% +/− · ${(pack.advanced * 100).toFixed(2)}% ×/÷${pack.exponent ? " · " + (pack.exponent * 100).toFixed(2) + "% ^" : ""}. Research still required to equip locked symbols.`,
          pack.cost,
          () => {
            this.shopResult = `${pack.name}: ${g.buySymbolPack(pack.tier).join(" · ")}`;
          },
        );
    else {
      product(
        "Energy Bottle",
        "All Energy received ×1.1 for five active-game minutes. Pausing stops the timer.",
        ENERGY_BOTTLE.cost,
        () => {
          g.buyEnergyBottle();
          this.shopResult = "Energy Bottle active · 5:00";
        },
        g.energyBottleRemaining > 0,
      );
      product(
        "Research Point",
        "Receive one RP immediately.",
        RESEARCH_GEMS.price,
        () => {
          g.buyResearchPoint();
          this.shopResult = "+1 Research Point";
        },
      );
      product(
        "Numerical Surge",
        "Unlock reusable 1.8× fire rate for 6s; 25s cooldown.",
        SURGE.unlockCost,
        () => {
          g.buySurge();
          this.shopResult = "Numerical Surge unlocked";
        },
        g.surgeUnlocked,
      );
    }
    stock.append(products);
    if (this.shopResult) {
      const notice = el("p", "shop-result", this.shopResult);
      notice.setAttribute("role", "status");
      stock.append(notice);
    }
    market.append(stock, inventory);
    this.content.append(market);
  }
  openResearch(origin?: DOMRect) {
    this.show("Research Points · discoveries", origin);
    this.renderResearch();
  }
  private renderResearch() {
    this.card.classList.add("research-workshop");
    this.content.append(new ResearchMap(this.game).root);
  }
  openCalculator(origin?: DOMRect) {
    this.show("Calculator · tile laboratory", origin);
    this.card.classList.add("calculator-workshop");
    this.content.append(new CalculatorView(this.game).root);
  }
  openInventory(origin?: DOMRect) {
    this.show("Your inventory", origin);
    this.card.classList.add("inventory-workshop");
    this.renderInventory();
  }
  private renderInventory() {
    this.content.replaceChildren();
    this.content.append(
      el(
        "p",
        "muted",
        "Resurrection restores the wave-start setup plus 25% of unspent resource gains and 10% of gained tiles (rounded down, maximum 5 tiles). Purchased upgrades and their spending persist. Safe storage is included in the snapshot to prevent duplicating tiles. Deposit bag tiles here to keep them across a full expedition restart. New deposits unlock at the next completed fifth level; withdrawals are available only in the break after levels 5, 10, 15… Return slotted tiles to your bag before depositing.",
      ),
    );
    const g = this.game;
    for (const [name, bag, action, enabled, verb] of [
      [
        "Expedition bag · click to deposit",
        g.tiles.bag,
        (tile: Tile) => g.depositTile(tile),
        g.outcome !== "lost",
        "Deposit",
      ],
      [
        "Safe inventory · available tiles",
        g.bank.tiles,
        (tile: Tile) => g.withdrawTile(tile),
        g.canWithdraw,
        "Withdraw",
      ],
      [
        "Safe inventory · locked until next fifth level",
        g.bank.pendingTiles ?? {},
        null,
        false,
        "Locked",
      ],
    ] as const) {
      const card = el("section", "upgrade-card");
      card.append(
        el("h3", "", name),
        el("p", "muted", `${tileCount(bag)} tiles`),
      );
      const tiles = el("div", "tile-bag");
      for (const [key, n] of Object.entries(bag)) {
        const tile = readTile(key);
        if (tile === null || n <= 0) continue;
        const chip = button(
          "",
          () =>
            this.attempt(
              () => action?.(tile),
              () => this.renderInventory(),
            ),
          "tile",
        );
        chip.setAttribute("aria-label", `${verb} ${tile}, ${n} stored`);
        chip.disabled = !enabled;
        chip.append(el("strong", "", String(tile)), el("small", "", `×${n}`));
        tiles.append(chip);
      }
      card.append(tiles);
      this.content.append(card);
    }
    const pack = button(
      "Withdraw all available tiles",
      () =>
        this.confirm(
          "Withdraw all available saved tiles into this expedition?",
          () => g.packSupplies(),
          () => this.renderInventory(),
        ),
      "primary",
    );
    pack.disabled = !g.canWithdraw || tileCount(g.bank.tiles) === 0;
    this.content.append(
      pack,
      el(
        "p",
        "muted",
        g.canWithdraw
          ? "Withdrawal window open. Starting the next wave closes it. New deposits still wait for the next fifth-level completion."
          : "Withdrawal window closed. Finish level 5, 10, 15… and open Inventory during the break.",
      ),
      el(
        "p",
        "muted",
        `Best level: ${g.bank.bestLevel}. Safe inventory is local to this browser.`,
      ),
    );
    if (!g.storageAvailable)
      this.content.append(
        el(
          "p",
          "error",
          "Storage is unavailable. Safe tiles are retained for this tab only.",
        ),
      );
  }
  openRestart() {
    this.show("Restart expedition");
    this.content.append(
      el(
        "p",
        "",
        "Abandon this living run? No resource recovery is awarded. Existing safe inventory remains.",
      ),
      button(
        "Start new",
        () => {
          this.dismiss();
          this.restart();
        },
        "primary",
      ),
    );
  }
  openResurrect() {
    this.show("Resurrect");
    this.content.append(
      el(
        "p",
        "",
        `Retry wave ${this.game.retryLevel} from its beginning? Restore its starting towers, positions, equipped tiles and kingdom. Keep purchased upgrades and their costs. Retain 25% of unspent resource gains and 10% of gained tiles (rounded down, 0–5 tiles). The restored wave stays paused until you press Resume.`,
      ),
      button(
        "Confirm resurrection",
        () => {
          this.dismiss();
          this.resurrect();
        },
        "primary",
      ),
    );
  }
  openDefeat() {
    this.show("The defence has fallen");
    this.card.classList.add("defeat-workshop");
    const summary = el("div", "defeat-summary");
    summary.append(
      el(
        "strong",
        "",
        `Wave ${Math.max(1, this.game.waves.index + 1)} · ${this.game.combat.defeated} enemies defeated`,
      ),
      el(
        "p",
        "muted",
        "Restore your wave-start tower setup. Purchased upgrades stay paid and unlocked; keep 25% of resource gains and 10% of gained tiles (maximum five).",
      ),
    );
    const actions = el("div", "defeat-actions");
    actions.append(
      button(
        "Resurrect",
        () => {
          this.dismiss();
          this.resurrect();
        },
        "primary",
      ),
      button("View safe inventory", () => this.openInventory()),
    );
    this.content.append(summary, actions);
  }
  destroy() {
    this.disposed = true;
    clearTimeout(this.purchaseTimer);
    this.dialog.remove();
  }
}
