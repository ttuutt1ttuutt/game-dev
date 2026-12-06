import { enemyCodex } from "./EnemyCodex";
import {
  enemyTier,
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
  private shopResult = "";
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
    this.show(`Digit ${CLASSES[d.kind].numeral} · modify stats`, origin);
    this.card.classList.add("compact-workshop");
    this.renderStats();
  }
  private renderStats() {
    const d = this.digit!;
    this.content.replaceChildren();
    this.content.append(
      el("h3", "", "Damage"),
      el(
        "p",
        "muted",
        d.dividesBullets
          ? `Base ${CLASSES[d.kind].damage} + first digit, shared across the right digit’s bullets. First-digit limit: ${this.game.damageInputCap}.`
          : `Base ${CLASSES[d.kind].damage} + equation bonus. Damage input limit: ${this.game.damageInputCap}. Upgrade the limit at the kingdom.`,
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
        el("p", "muted", "Hits slow by 15% for 4 seconds; stacks cap at 75%."),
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
    this.content.replaceChildren();
    this.content.append(
      stat(
        "base",
        "Kingdom health",
        `${Math.ceil(this.game.combat.baseHealth)}/100`,
      ),
    );
    const card = el("section", "upgrade-card");
    card.append(
      el("h3", "", "Increase damage input"),
      el(
        "p",
        "muted",
        "Applies to all current and future towers. Every level raises the permitted equation addition by 10.",
      ),
      el(
        "strong",
        "",
        `${this.game.damageInputCap} → ${this.game.damageInputCap + 10}`,
      ),
    );
    const buy = button(
      `Upgrade damage input · ${this.game.damageInputCap} → ${this.game.damageInputCap + 10} · ${this.game.upgradeCost} Energy`,
      () =>
        this.confirm(
          `Spend ${this.game.upgradeCost} Energy to increase every tower’s damage input limit by 10?`,
          () => this.game.upgradeDamageInput(),
          () => this.renderKingdom(),
        ),
      "primary",
    );
    buy.classList.add("damage-input-upgrade");
    buy.disabled =
      this.game.energy < this.game.upgradeCost || this.game.outcome === "lost";
    card.append(buy);
    const capacity = el("section", "upgrade-card");
    capacity.append(
      el("h3", "", "Tower limit"),
      el(
        "p",
        "muted",
        `All unit classes count towards the team limit. Each upgrade adds 1 space. ${this.game.combat.digits.length} deployed · ${this.game.towerLimit} → ${this.game.towerLimit + 1} maximum.`,
      ),
    );
    const expand = button(
      `Expand team · ${this.game.towerLimitCost} Energy`,
      () =>
        this.confirm(
          `Spend ${this.game.towerLimitCost} Energy for 1 more tower space?`,
          () => this.game.upgradeTowerLimit(),
          () => this.renderKingdom(),
        ),
      "primary",
    );
    expand.disabled =
      this.game.energy < this.game.towerLimitCost ||
      this.game.outcome === "lost";
    capacity.append(expand);
    const ricochet = el("section", "upgrade-card");
    ricochet.append(
      el("h3", "", "Ricochet rounds"),
      el(
        "p",
        "muted",
        "Bullets bounce to the closest unhit enemy within four tower widths (224 world units). Rank I: one bounce at 25% damage. Rank II: two bounces at 50% damage per jump. Armour still applies; ice and melee do not ricochet.",
      ),
    );
    const cost = this.game.ricochetCost;
    const bounce = button(
      cost === null ? "Ricochet complete" : `Upgrade ricochet · ${cost} Energy`,
      () =>
        this.confirm(
          `Spend ${cost} Energy for the next ricochet upgrade?`,
          () => this.game.upgradeRicochet(),
          () => this.renderKingdom(),
        ),
      "primary",
    );
    bounce.disabled =
      cost === null ||
      this.game.energy < (cost ?? Infinity) ||
      this.game.outcome === "lost";
    ricochet.append(bounce);
    this.content.append(ricochet);
    const launcher = el("section", "upgrade-card");
    launcher.append(
      el("h3", "", "Automated launcher"),
      el(
        "p",
        "muted",
        `Every ${LAUNCHER.interval}s, launch a large ${LAUNCHER.radius}-radius bomb for ${LAUNCHER.damage} area damage at the enemy furthest from the kingdom. Rank 2 adds a second bomb at the closest enemy. Impacts lock onto the selected location. Installed: ${this.game.combat.launcherRank}/2.`,
      ),
    );
    const launcherCost = this.game.launcherCost;
    const install = button(
      launcherCost === null
        ? "Launchers complete"
        : `Install launcher · ${launcherCost} Energy`,
      () =>
        this.confirm(
          `Spend ${launcherCost} Energy to install the next launcher?`,
          () => this.game.upgradeLauncher(),
          () => this.renderKingdom(),
        ),
      "primary",
    );
    install.disabled =
      launcherCost === null ||
      this.game.energy < (launcherCost ?? Infinity) ||
      this.game.outcome === "lost";
    launcher.append(install);
    const walls = el("section", "upgrade-card");
    walls.append(
      el("h3", "", "Defensive walls"),
      el(
        "p",
        "muted",
        "Three blocks form one wall with shared health. Rotate freely before placing. Enemies strike walls obstructing their route; friendly towers navigate around them. The Healing Paradise research branch unlocks stronger tiers up to 800 HP.",
      ),
    );
    const tier = el("select");
    tier.setAttribute("aria-label", "Wall tier");
    for (let i = 0; i <= this.game.wallTier; i++) {
      const option = el(
        "option",
        "",
        `${WALL.health[i]} HP · ${WALL.costs[i]} Energy`,
      );
      option.value = String(i);
      tier.append(option);
    }
    const wallBuy = button(
      "Place wall",
      () => {
        const selected = Number(tier.value);
        this.dismiss();
        this.placeWall(selected);
      },
      "primary",
    );
    const syncWall = () => {
      wallBuy.disabled =
        this.game.energy < WALL.costs[Number(tier.value)] ||
        this.game.outcome === "lost";
    };
    tier.onchange = syncWall;
    syncWall();
    walls.append(tier, wallBuy);
    this.content.append(launcher, walls);
    this.content.append(capacity);
    this.content.append(
      card,
      el(
        "p",
        "kingdom-description",
        `Kingdom support radius: ${SUPPORT.kingdomInner} inner / ${SUPPORT.kingdomOuter} outer. At every wave’s end, towers receive 15% max-HP healing inside and 11.25% in the extended area (75% strength). Outside 400 receives no kingdom healing. Damage-input upgrades remain global.`,
      ),
    );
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
    this.content.replaceChildren();
    this.content.append(
      stat("experience", "Experience", String(this.game.experience)),
      el(
        "p",
        "muted",
        "Buy T1–T4 number lootboxes for random numbers in their listed range. Bonus symbols can be any symbol, including locked ones; research is still needed to equip them.",
      ),
    );
    const ability = el("section", "upgrade-card");
    ability.append(
      el("h3", "", "Abilities"),
      el(
        "p",
        "muted",
        "Unlock Numerical Surge for this expedition: all shooters fire 1.8× faster for 6 seconds. Reusable with a 25-second cooldown; retained in wave checkpoints.",
      ),
    );
    const unlock = button(
      this.game.surgeUnlocked
        ? "Surge unlocked"
        : "Unlock Numerical Surge · 200 XP",
      () =>
        this.confirm(
          "Spend 200 XP to unlock Numerical Surge for this expedition?",
          () => this.game.buySurge(),
          () => this.renderExperienceShop(),
        ),
      "primary",
    );
    unlock.disabled =
      this.game.surgeUnlocked ||
      this.game.experience < 200 ||
      this.game.outcome === "lost";
    ability.append(unlock);
    this.content.append(ability);
    if (this.shopResult) {
      const notice = el("p", "shop-result", this.shopResult);
      notice.setAttribute("role", "status");
      this.content.append(notice);
    }
    const boxes = el("section", "number-box-shop");
    for (const box of NUMBER_BOXES) {
      const card = el("section", "upgrade-card");
      const cost = this.game.numberBoxCost(box.tier);
      card.append(
        el("h3", "", `T${box.tier} number lootbox`),
        el(
          "p",
          "muted",
          `One random number ${box.min}–${box.max} · ${(box.symbolChance * 100).toFixed(1)}% chance of one extra random symbol.`,
        ),
      );
      const buy = button(
        `Buy T${box.tier} box · ${cost} XP`,
        () =>
          this.purchase(buy, () => {
            const prize = this.game.buyNumberBox(box.tier);
            this.shopResult = `T${box.tier} opened · number ${prize.number}${prize.symbol ? ` + bonus ${prize.symbol} symbol` : ""}`;
          }),
        "primary",
      );
      buy.disabled =
        this.game.experience < cost ||
        this.game.outcome === "lost" ||
        performance.now() < this.purchaseUntil;
      card.append(buy);
      boxes.append(card);
    }
    const market = el("div", "tile-market-layout");
    const stock = el("section", "tile-market-stock");
    const inventory = el("aside", "shop-inventory");
    inventory.setAttribute("aria-label", "Available inventory");
    inventory.append(
      el("h3", "", "Your inventory"),
      el(
        "small",
        "muted",
        "Available tiles · equipped and safe tiles stay reserved",
      ),
    );
    const list = el("div", "shop-inventory-tiles");
    for (const [key, count] of Object.entries(this.game.tiles.bag)) {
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
      list.append(el("p", "muted", "No available tiles yet."));
    inventory.append(
      list,
      el(
        "p",
        "muted",
        `Surge: ${this.game.surgeUnlocked ? "unlocked" : "not purchased"}`,
      ),
    );
    stock.append(boxes);
    market.append(stock, inventory);
    this.content.append(market);
    const symbols = el("section", "upgrade-card");
    symbols.append(el("h3", "", "Symbol tiles"));
    for (const symbol of ["+", "−", "×", "÷", "^"] as const) {
      const cost = EXPERIENCE_SHOP.symbolCost(symbol),
        b = button(`${symbol} · ${cost} XP`, () =>
          this.purchase(b, () => {
            this.game.buyTile(symbol);
            this.shopResult = `Purchased ${symbol} symbol`;
          }),
        );
      b.disabled =
        this.game.experience < cost ||
        this.game.outcome === "lost" ||
        performance.now() < this.purchaseUntil;
      symbols.append(b);
    }
    stock.append(symbols);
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
    this.content.append(new CalculatorView(this.game).root);
  }
  openInventory(origin?: DOMRect) {
    this.show("Your inventory", origin);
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
    const r = this.game.recovered;
    this.content.append(
      el(
        "p",
        "muted",
        `Level ${Math.max(1, this.game.waves.index + 1)} · ${this.game.combat.defeated} enemies defeated.`,
      ),
    );
    if (r)
      this.content.append(
        el(
          "p",
          "",
          "Retry restores the wave-start tower formation, modifications and health. Purchased upgrades stay paid and unlocked. Keep 25% of unspent resource gains and 10% of gained tiles (rounded down, maximum 5). Press Resume after restoring.",
        ),
      );
    this.content.append(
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
  }
  destroy() {
    this.disposed = true;
    clearTimeout(this.purchaseTimer);
    this.dialog.remove();
  }
}
