import type { GameSession } from "../systems/GameSession";
import type { CalculationMode } from "../systems/CalculatorSystem";
import { readTile, tileKey, type Tile } from "../systems/TileSystem";
import { button, el, stat } from "./elements";
const MIME = "application/x-digit-frontier-calculator";
type Drag = { source: "bag" | "slot"; tile: Tile; index?: 0 | 1 | 2 };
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
  private draggable(node: HTMLElement, data: Drag) {
    node.draggable = true;
    node.ondragstart = (e) => {
      e.dataTransfer?.setData(MIME, JSON.stringify(data));
      if (e.dataTransfer) e.dataTransfer.effectAllowed = "move";
    };
  }
  private drop(node: HTMLElement, action: (d: Drag) => void) {
    node.ondragover = (e) => {
      if (Array.from(e.dataTransfer?.types ?? []).includes(MIME)) {
        e.preventDefault();
        node.classList.add("drag-over");
      }
    };
    node.ondragleave = () => node.classList.remove("drag-over");
    node.ondrop = (e) => {
      e.preventDefault();
      e.stopPropagation();
      node.classList.remove("drag-over");
      this.attempt(() => {
        const d = JSON.parse(
          e.dataTransfer?.getData(MIME) ?? "null",
        ) as Drag | null;
        if (
          !d ||
          !["bag", "slot"].includes(d.source) ||
          readTile(tileKey(d.tile)) === null
        )
          throw new Error("Drag an available calculator tile.");
        if (
          d.source === "slot" &&
          (![0, 1, 2].includes(d.index as number) ||
            this.game.calculator.grid[d.index!] !== d.tile)
        )
          throw new Error("That slot has changed.");
        action(d);
      });
    };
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
      if (tile !== null) this.draggable(b, { source: "slot", tile, index });
      this.drop(b, (data) => {
        if (data.source === "slot") calc.move(data.index!, index);
        else calc.set(index, data.tile);
        this.active = index;
      });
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
    if (!preview) this.root.append(el("p", "muted", error));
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
      this.draggable(b, { source: "bag", tile });
      b.setAttribute("aria-label", `Calculator tile ${tile}, ${count} owned`);
      b.append(el("strong", "", String(tile)), el("small", "", `×${count}`));
      bag.append(b);
    }
    const returns = el("section", "tile-return-zone");
    returns.setAttribute("aria-label", "Calculator tile inventory");
    this.drop(returns, (data) => {
      if (data.source === "slot") calc.remove(data.index!);
    });
    returns.append(
      el("h3", "", "Your available tiles · drag slotted tiles here to return"),
      bag,
    );
    this.root.append(returns);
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
    const actions = el("div", "calculator-actions");
    actions.append(
      apply,
      stat(
        "energy",
        "Energy cost / owned",
        `${preview?.energy ?? "—"} / ${this.game.energy}`,
      ),
      stat(
        "experience",
        "XP cost / owned",
        `${preview?.experience ?? "—"} / ${this.game.experience}`,
      ),
    );
    this.root.append(
      actions,
      el(
        "p",
        "muted",
        "Only whole, positive final tiles from 1 to 50 can be created. Costs scale with operand values, result and operation tier.",
      ),
    );
  }
}
