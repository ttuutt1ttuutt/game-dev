import { CLASSES } from "../data/campaign";
import { FORMULA_RULES, type Attribute } from "../data/formulas";
import type { Digit } from "../entities/Digit";
import { DISCOVERIES, type Discovery } from "../systems/ResearchSystem";
import { GameSession } from "../systems/GameSession";
import {
  NUMBER_TILES,
  SYMBOL_TILES,
  readTile,
  tileKey,
  tileCount,
  validateRecipe,
  type Recipe,
  type SymbolTile,
  type Tile,
} from "../systems/TileSystem";
import { button, el, icon, stat } from "./elements";
export class Workshop {
  readonly dialog = el("dialog", "workshop-dialog");
  private card = el("section", "workshop-card");
  private content = el("div", "workshop-content");
  private title = el("h2");
  private priorPause = false;
  private draft: [number | null, SymbolTile | null, number | null] = [
    null,
    null,
    null,
  ];
  private active: 0 | 1 | 2 = 0;
  private attribute: Attribute = "damage";
  private digit?: Digit;
  private disposed = false;
  private closing = false;
  constructor(
    private game: GameSession,
    private restart: () => void,
  ) {
    this.dialog.setAttribute("aria-label", "Digit Frontier preview");
    const header = el("header", "workshop-heading");
    const title = el("div");
    title.append(
      el("small", "eyebrow", "DIGIT FRONTIER / WORKSHOP"),
      this.title,
    );
    const close = button("×", () => this.close(), "close-button");
    close.setAttribute("aria-label", "Close preview");
    header.append(title, close);
    this.card.append(header, this.content);
    this.dialog.append(this.card);
    document.body.append(this.dialog);
    this.dialog.addEventListener("cancel", (event) => {
      event.preventDefault();
      this.close();
    });
    this.dialog.addEventListener("click", (event) => {
      if (event.target === this.dialog) this.close();
    });
  }
  private show(title: string, origin?: DOMRect) {
    this.title.textContent = title;
    if (!this.dialog.open) {
      this.priorPause = this.game.paused;
      this.game.paused = true;
      this.dialog.showModal();
      this.closing = false;
      const rect = this.card.getBoundingClientRect();
      const dx = origin
          ? origin.x + origin.width / 2 - (rect.x + rect.width / 2)
          : 0,
        dy = origin
          ? origin.y + origin.height / 2 - (rect.y + rect.height / 2)
          : 20;
      if (!matchMedia("(prefers-reduced-motion: reduce)").matches)
        this.card.animate(
          [
            { opacity: 0, transform: `translate(${dx}px,${dy}px) scale(.16)` },
            { opacity: 1, transform: "translate(0,0) scale(1)" },
          ],
          { duration: 300, easing: "cubic-bezier(.2,.8,.2,1)" },
        );
    }
    this.content.replaceChildren();
  }
  close() {
    if (!this.dialog.open || this.closing) return;
    this.closing = true;
    const finish = () => {
      if (this.disposed) return;
      this.dialog.close();
      this.game.paused = this.priorPause;
      this.closing = false;
    };
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
      finish();
      return;
    }
    this.card
      .animate(
        [
          { opacity: 1, transform: "scale(1)" },
          { opacity: 0, transform: "scale(.94)" },
        ],
        { duration: 140, easing: "ease-in" },
      )
      .finished.then(finish)
      .catch(finish);
  }
  private attempt(action: () => void, success?: () => void) {
    try {
      action();
      success?.();
    } catch (error) {
      this.content.append(el("p", "error", (error as Error).message));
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
    box.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }
  openNumbers(digit: Digit, origin?: DOMRect) {
    this.digit = digit;
    this.game.selected = digit.id;
    this.draft = [null, null, null];
    this.active = 0;
    this.show(`Digit ${CLASSES[digit.kind].numeral} · modify numbers`, origin);
    this.renderNumbers();
  }
  private recipe(): Recipe | null {
    return this.draft.every((v) => v !== null) ? (this.draft as Recipe) : null;
  }
  private isLocked(symbol: SymbolTile) {
    return (
      (symbol === "×" && !this.game.research.unlocked.has("multiplication")) ||
      (symbol === "^" && !this.game.research.unlocked.has("exponents"))
    );
  }
  private renderNumbers() {
    this.content.replaceChildren();
    const digit = this.digit!;
    const tabs = el("nav", "attribute-tabs");
    for (const attribute of ["damage", "speed", "range"] as Attribute[]) {
      const b = button(
        FORMULA_RULES[attribute].label,
        () => {
          this.attribute = attribute;
          this.renderNumbers();
        },
        this.attribute === attribute ? "selected" : "",
      );
      b.prepend(icon(attribute === "speed" ? "speed" : attribute));
      tabs.append(b);
    }
    this.content.append(tabs);
    const label = el(
      "p",
      "muted",
      "Choose a box, then a tile. Each box holds exactly one tile.",
    );
    this.content.append(label);
    const grid = el("div", "expression-grid");
    for (const index of [0, 1, 2] as const) {
      const b = button(
        "",
        () => {
          this.active = index;
          this.renderNumbers();
        },
        `expression-slot ${this.active === index ? "selected" : ""}`,
      );
      b.setAttribute(
        "aria-label",
        `${index === 1 ? "Symbol" : index === 0 ? "Left number" : "Right number"} slot`,
      );
      b.append(
        el("small", "", index === 1 ? "SYMBOL" : "NUMBER"),
        el(
          "strong",
          "",
          this.draft[index] === null ? "?" : String(this.draft[index]),
        ),
      );
      grid.append(b);
    }
    const result = el("output", "expression-result");
    result.setAttribute("aria-label", "Expression result");
    let resultText = "?";
    const recipe = this.recipe();
    if (recipe)
      try {
        resultText = Number(validateRecipe(recipe).toFixed(3)).toString();
      } catch {
        resultText = "!";
      }
    result.append(
      el("small", "", "RESULT"),
      el("strong", "", `= ${resultText}`),
    );
    grid.append(result);
    this.content.append(grid);
    const preview = el("section", "simple-preview");
    const current = [digit.damage, 1 / digit.attackInterval, digit.range];
    let next: number[] | null = null,
      error = "Choose all three tiles to preview your build.";
    if (recipe)
      try {
        const p = this.game.previewRecipe(this.attribute, recipe);
        next = [p.damage, 1 / p.attackInterval, p.range];
        error = "";
      } catch (e) {
        error = (e as Error).message;
      }
    for (const [i, key] of (["damage", "speed", "range"] as const).entries()) {
      const value = `${current[i].toFixed(i === 2 ? 0 : 1)}${next ? " → " + next[i].toFixed(i === 2 ? 0 : 1) : ""}`;
      preview.append(
        stat(
          key,
          key === "speed"
            ? "Attacks / sec"
            : key === "damage"
              ? "Damage"
              : "Range",
          value,
        ),
      );
    }
    this.content.append(preview);
    const rule = FORMULA_RULES[this.attribute];
    this.content.append(
      el(
        "p",
        recipe && error ? "error" : "muted",
        error ||
          `Valid build · ${rule.label} result must stay between ${rule.min} and ${rule.max}.`,
      ),
    );
    const bagHeading = el("div", "section-heading");
    bagHeading.append(
      el(
        "h3",
        "",
        this.active === 1 ? "Your symbol tiles" : "Your number tiles",
      ),
      el("small", "muted", "Tiles are equipped, not destroyed."),
    );
    this.content.append(bagHeading);
    const bag = el("div", "tile-bag");
    const pool: readonly Tile[] =
      this.active === 1 ? SYMBOL_TILES : NUMBER_TILES;
    for (const tile of pool) {
      const count =
        (this.game.tiles.bag[tileKey(tile)] ?? 0) +
        (digit.installed[this.attribute]?.filter((value) => value === tile)
          .length ?? 0);
      let reserved = 0;
      this.draft.forEach((value, i) => {
        if (i !== this.active && value === tile) reserved++;
      });
      const locked = typeof tile === "string" && this.isLocked(tile);
      const b = button(
        "",
        () => {
          if (this.active === 1) this.draft[1] = tile as SymbolTile;
          else this.draft[this.active] = tile as number;
          this.active = this.active === 0 ? 1 : this.active === 1 ? 2 : 0;
          this.renderNumbers();
        },
        `tile ${typeof tile === "string" ? "symbol-tile" : ""}`,
      );
      b.append(
        el("strong", "", String(tile)),
        el("small", "", locked ? "LOCKED" : `×${count}`),
      );
      b.setAttribute("aria-label", `Tile ${tile}, ${count} owned`);
      b.disabled = count - reserved <= 0 || locked;
      b.title = locked
        ? "Unlock this symbol with Research Points."
        : `${count - reserved} available`;
      bag.append(b);
    }
    this.content.append(bag);
    const actions = el("div", "modal-actions");
    const apply = button(
      "Apply tiles",
      () => {
        if (!recipe) return;
        this.confirm(
          "Equip these three tiles? Any tiles already equipped to this stat return to your bag.",
          () => this.game.applyRecipe(this.attribute, recipe),
          () => {
            this.draft = [null, null, null];
            this.renderNumbers();
          },
        );
      },
      "primary",
    );
    apply.disabled = !next || this.game.outcome === "lost";
    actions.append(
      apply,
      button("Clear boxes", () => {
        this.draft = [null, null, null];
        this.active = 0;
        this.renderNumbers();
      }),
    );
    this.content.append(actions);
  }
  openUpgrades(digit: Digit, origin?: DOMRect) {
    this.digit = digit;
    this.game.selected = digit.id;
    this.show(`Digit ${CLASSES[digit.kind].numeral} · progression`, origin);
    this.renderUpgrades();
  }
  private renderUpgrades() {
    this.content.replaceChildren();
    const d = this.digit!;
    this.content.append(
      el(
        "p",
        "muted",
        `Level ${d.level} · XP ${d.xp}/${d.xpNeeded} · Rank ${d.rank}/3`,
      ),
    );
    const upgrade = d.preview(d.formulas, d.rank + 1);
    const box = el("section", "upgrade-card");
    box.append(
      el("h3", "", "Power upgrade"),
      stat(
        "damage",
        "Damage",
        `${d.damage.toFixed(1)} → ${upgrade.damage.toFixed(1)}`,
      ),
    );
    const b = button(
      `Upgrade · ${d.upgradeCost} Energy`,
      () =>
        this.confirm(
          `Spend ${d.upgradeCost} Energy?`,
          () => this.game.upgrade(),
          () => this.renderUpgrades(),
        ),
      "primary",
    );
    b.disabled =
      d.rank >= 3 ||
      this.game.energy < d.upgradeCost ||
      this.game.outcome === "lost";
    box.append(b);
    this.content.append(box);
    for (const choice of ["precision", "reach"] as const) {
      const p = d.preview(d.formulas, d.rank, choice),
        card = el("section", "upgrade-card");
      card.append(
        el("h3", "", choice === "precision" ? "Precision" : "Reach"),
        el(
          "p",
          "muted",
          choice === "precision"
            ? "Higher damage, slower firing."
            : "Longer range, lower damage.",
        ),
        el(
          "p",
          "",
          `⚔ ${d.damage.toFixed(1)} → ${p.damage.toFixed(1)} · ◎ ${d.range.toFixed(0)} → ${p.range.toFixed(0)} · ${(1 / p.attackInterval).toFixed(1)} attacks/s`,
        ),
      );
      const choose = button(
        d.specialization === choice ? "Equipped" : `Choose · 60 Energy`,
        () =>
          this.confirm(
            "This specialisation is permanent for the expedition. Spend 60 Energy?",
            () => this.game.specialize(choice),
            () => this.renderUpgrades(),
          ),
      );
      choose.disabled =
        !!d.specialization ||
        d.level < 2 ||
        this.game.energy < 60 ||
        this.game.outcome === "lost";
      card.append(choose);
      this.content.append(card);
    }
    this.content.append(el("p", "muted", "Specialisations unlock at level 2."));
  }
  openResearch(origin?: DOMRect) {
    this.show("Research Points · discoveries", origin);
    this.renderResearch();
  }
  private renderResearch() {
    this.content.replaceChildren();
    this.content.append(
      stat("points", "Research Points", String(this.game.research.points)),
    );
    for (const key of Object.keys(DISCOVERIES) as Discovery[]) {
      const info = DISCOVERIES[key],
        card = el("section", "upgrade-card");
      card.append(el("h3", "", info.name), el("p", "muted", info.description));
      const b = button(
        this.game.research.unlocked.has(key)
          ? "Discovered"
          : `Discover · ${info.cost} Research Points`,
        () =>
          this.confirm(
            `Spend ${info.cost} Research Points to discover ${info.name}?`,
            () => this.game.research.unlock(key),
            () => this.renderResearch(),
          ),
      );
      b.disabled =
        this.game.research.unlocked.has(key) ||
        this.game.research.points < info.cost ||
        this.game.outcome === "lost";
      card.append(b);
      this.content.append(card);
    }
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
        "On defeat, 30% of your loose and equipped tiles, remaining Energy, and Research Points are recovered (rounded down). Deployed Digits reset. Saved supplies stay here until you bring them into a new run.",
      ),
    );
    for (const [title, bag, energy, points] of [
      [
        "Expedition bag",
        this.game.tiles.bag,
        this.game.energy,
        this.game.research.points,
      ],
      [
        "Safe inventory",
        this.game.bank.tiles,
        this.game.bank.energy,
        this.game.bank.researchPoints,
      ],
    ] as const) {
      const section = el("section", "upgrade-card");
      const resources = el("div", "simple-preview inventory-resources");
      resources.append(
        stat("energy", "Energy", String(energy)),
        stat("points", "Research Points", String(points)),
        stat("tiles", "Tiles", String(tileCount(bag))),
      );
      section.append(el("h3", "", title), resources);
      const tiles = el("div", "tile-bag");
      for (const [key, n] of Object.entries(bag)) {
        if (n <= 0) continue;
        const tile = readTile(key);
        if (tile === null) continue;
        const chip = el("div", "tile");
        chip.append(el("strong", "", String(tile)), el("small", "", `×${n}`));
        tiles.append(chip);
      }
      section.append(tiles);
      this.content.append(section);
    }
    const pack = button(
      "Bring saved supplies into this run",
      () =>
        this.confirm(
          "Move all safe supplies into this expedition? Unrecovered supplies can be lost on defeat.",
          () => this.game.packSupplies(),
          () => this.renderInventory(),
        ),
      "primary",
    );
    pack.disabled =
      this.game.waves.index !== -1 ||
      this.game.outcome === "lost" ||
      tileCount(this.game.bank.tiles) +
        this.game.bank.energy +
        this.game.bank.researchPoints ===
        0;
    this.content.append(
      pack,
      el(
        "p",
        "muted",
        `Best level reached: ${this.game.bank.bestLevel}. Supplies can be brought in before level 1 only.`,
      ),
    );
    if (!this.game.storageAvailable)
      this.content.append(
        el(
          "p",
          "error",
          "Browser storage is unavailable. Keep this tab open: safe inventory cannot be saved across reloads.",
        ),
      );
  }
  openDefeat() {
    this.show("The kingdom has fallen");
    const g = this.game,
      r = g.recovered;
    this.content.append(
      el(
        "p",
        "eyebrow",
        `LEVEL ${Math.max(1, g.waves.index + 1)} · ${g.combat.defeated} ENEMIES DEFEATED`,
      ),
      el("h3", "", "A little survives. A new frontier awaits."),
    );
    if (r) {
      const stats = el("section", "simple-preview");
      stats.append(
        stat("tiles", "Recovered tiles", String(tileCount(r.tiles))),
        stat("energy", "Recovered Energy", String(r.energy)),
        stat("points", "Recovered Research Points", String(r.researchPoints)),
      );
      this.content.append(stats);
    }
    this.content.append(
      el(
        "p",
        "muted",
        "30% of your supplies were sent to the safe inventory. Your deployed Digits reset.",
      ),
    );
    if (!g.storageAvailable)
      this.content.append(
        el(
          "p",
          "error",
          "Storage is unavailable. Recovery is retained for this tab only.",
        ),
      );
    this.content.append(
      button("New expedition", () => this.restart(), "primary"),
      button("View inventory", () => this.openInventory()),
    );
  }
  destroy() {
    this.disposed = true;
    this.dialog.remove();
  }
}
