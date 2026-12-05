import type { GameSession } from "../systems/GameSession";
import type { CalculationMode } from "../systems/CalculatorSystem";
import { readTile, type Tile } from "../systems/TileSystem";
import { button, el, stat } from "./elements";
export class CalculatorView {
  readonly root = el("section", "calculator-view");
  private mode: CalculationMode = "merge";
  private active: 0 | 1 | 2 = 0;
  private part = 1;
  constructor(private game: GameSession) {
    this.render();
  }
  private attempt(action: () => void) {
    try {
      action();
      this.render();
    } catch (e) {
      this.root.querySelector(".action-error")?.remove();
      this.root.append(el("p", "error action-error", (e as Error).message));
    }
  }
  private render() {
    this.root.replaceChildren();
    const calc = this.game.calculator;
    const modes = el("nav", "calculator-tabs");
    modes.append(
      button(
        "Merge tiles",
        () => {
          this.mode = "merge";
          this.render();
        },
        this.mode === "merge" ? "selected" : "",
      ),
      button(
        "Split with minus",
        () => {
          this.mode = "split";
          calc.remove(2);
          this.render();
        },
        this.mode === "split" ? "selected" : "",
      ),
    );
    this.root.append(
      modes,
      el(
        "p",
        "muted",
        this.mode === "merge"
          ? "Use two number tiles and a reusable symbol to create one final number tile."
          : "Divide a digit research is required. Subtract a value to split one number into the remainder and the subtracted value. For example, 7 − 3 yields 4 and 3.",
      ),
    );
    const grid = el("div", "expression-grid");
    for (const index of [0, 1, 2] as const) {
      if (this.mode === "split" && index === 2) {
        const select = el("select", "split-part");
        select.setAttribute("aria-label", "Subtract value");
        const n = calc.grid[0] ?? 2;
        this.part = Math.min(this.part, Math.max(1, n - 1));
        for (let k = 1; k < n; k++) {
          const option = el("option", "", String(k));
          option.value = String(k);
          select.append(option);
        }
        select.value = String(this.part);
        select.onchange = () => {
          this.part = Number(select.value);
          this.render();
        };
        grid.append(select);
        continue;
      }
      const tile = calc.grid[index],
        wrap = el("div", "slot-wrap"),
        b = button(
          "",
          () => {
            this.active = index;
            this.render();
          },
          `expression-slot ${this.active === index ? "selected" : ""}`,
        );
      b.setAttribute(
        "aria-label",
        `Calculator ${index === 1 ? "symbol" : index === 0 ? "left number" : "right number"} slot`,
      );
      b.append(
        el("small", "", index === 1 ? "SYMBOL" : "NUMBER"),
        el("strong", "", tile === null ? "—" : String(tile)),
      );
      wrap.append(b);
      if (tile !== null)
        wrap.append(
          button(
            "×",
            () => this.attempt(() => calc.remove(index)),
            "return-tile",
          ),
        );
      grid.append(wrap);
    }
    const result = el("output", "expression-result");
    result.setAttribute("aria-label", "Calculator result");
    let preview: ReturnType<typeof calc.preview> | null = null,
      error = "";
    try {
      preview = calc.preview(this.mode, this.part);
    } catch (e) {
      error = (e as Error).message;
    }
    result.append(
      el("small", "", "FINAL TILE"),
      el("strong", "", preview ? preview.outputs.join(" + ") : ""),
    );
    grid.append(result);
    this.root.append(grid);
    if (preview) {
      const costs = el("div", "simple-preview");
      costs.append(
        stat("energy", "Energy cost", String(preview.energy)),
        stat("experience", "Experience cost", String(preview.experience)),
      );
      this.root.append(costs);
    } else this.root.append(el("p", "muted", error));
    const bag = el("div", "tile-bag");
    for (const [key, count] of Object.entries(this.game.tiles.bag)) {
      if (count <= 0) continue;
      const tile = readTile(key);
      if (tile === null) continue;
      const b = button(
        "",
        () =>
          this.attempt(() => {
            const index =
              typeof tile === "string"
                ? 1
                : this.active === 2 && this.mode === "merge"
                  ? 2
                  : 0;
            calc.set(index, tile);
            this.active = index === 0 ? 1 : index === 1 ? 2 : 0;
          }),
        `tile ${typeof tile === "string" ? "symbol-tile" : ""}`,
      );
      b.setAttribute("aria-label", `Calculator tile ${tile}, ${count} owned`);
      b.append(el("strong", "", String(tile)), el("small", "", `×${count}`));
      bag.append(b);
    }
    this.root.append(el("h3", "", "Your available tiles"), bag);
    const apply = button(
      this.mode === "merge" ? "Create final tile" : "Split number tile",
      () => {
        const box = el("div", "review-box");
        this.root.querySelector(".review-box")?.remove();
        box.append(
          el(
            "p",
            "",
            this.mode === "merge"
              ? "Consume both numbers and pay the shown costs? The symbol stays in its slot."
              : "Consume the original number and pay the shown costs? The minus symbol stays in its slot.",
          ),
          button(
            "Confirm calculation",
            () => this.attempt(() => calc.execute(this.mode, this.part)),
            "primary",
          ),
        );
        this.root.append(box);
      },
      "primary",
    );
    apply.disabled =
      !preview ||
      this.game.energy < (preview?.energy ?? Infinity) ||
      this.game.experience < (preview?.experience ?? Infinity) ||
      this.game.outcome === "lost";
    this.root.append(
      apply,
      el(
        "p",
        "muted",
        "Only whole, positive final tiles from 1 to 50 can be created. Costs scale with operand values, result and operation tier.",
      ),
    );
  }
}
