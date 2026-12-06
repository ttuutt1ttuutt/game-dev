import type { GameSession } from "../systems/GameSession";
import type { CalculationMode, CalcIndex } from "../systems/CalculatorSystem";
import { readTile, tileKey, type Tile } from "../systems/TileSystem";
import { button, el, stat } from "./elements";
const MIME = "application/x-digit-frontier-calculator";
type Drag = { source: "bag" | "slot"; tile: Tile; index?: CalcIndex };
export class CalculatorView {
  readonly root = el("section", "calculator-view");
  private mode: CalculationMode = "merge";
  private active: CalcIndex = 0;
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
  private drag(node: HTMLElement, data: Drag) {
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
        const d = JSON.parse(e.dataTransfer?.getData(MIME) ?? "null") as Drag;
        if (
          !d ||
          !["bag", "slot"].includes(d.source) ||
          readTile(tileKey(d.tile)) === null ||
          (d.source === "slot" &&
            (![0, 1, 2, 3, 4].includes(d.index!) ||
              this.game.calculator.grid[d.index!] !== d.tile))
        )
          throw new Error("Drag an available tile.");
        action(d);
      });
    };
  }
  private render() {
    const g = this.game,
      calc = g.calculator;
    this.root.replaceChildren();
    const tabs = el("nav", "calculator-tabs");
    for (const [mode, label] of [
      ["merge", "Merge tiles"],
      ["split", "Split with minus"],
      ["salvage", "Salvage tiles"],
    ] as const)
      tabs.append(
        button(
          label,
          () => {
            this.mode = mode;
            this.active = 0;
            if (mode === "salvage") calc.remove(1);
            if (mode !== "merge")
              for (const i of [2, 3, 4] as const) calc.remove(i);
            this.render();
          },
          this.mode === mode ? "selected" : "",
        ),
      );
    this.root.append(
      tabs,
      el(
        "p",
        "muted",
        this.mode === "merge"
          ? "Build a three- or five-tile expression. Multiplication/division come before addition/subtraction."
          : "split" === this.mode
            ? "Split N − K into two number tiles: N − K and K."
            : "Consume a number tile for 2 Energy and 4 XP per digit value.",
      ),
    );
    const grid = el("div", `expression-grid calculator-grid mode-${this.mode}`);
    const indices: CalcIndex[] =
      this.mode === "merge"
        ? [0, 1, 2, 3, 4]
        : this.mode === "split"
          ? [0, 1]
          : [0];
    for (const index of indices) {
      const tile = calc.grid[index],
        wrap = el("div", "slot-wrap"),
        b = button(
          "",
          () => {
            this.active = index;
            this.render();
          },
          `expression-slot ${index === this.active ? "selected" : ""}`,
        );
      b.setAttribute(
        "aria-label",
        `Calculator ${index % 2 ? "symbol " + (index + 1) / 2 : "number " + (index / 2 + 1)} slot`,
      );
      b.setAttribute("aria-pressed", String(index === this.active));
      b.append(
        el(
          "small",
          "",
          `${index % 2 ? "SYMBOL" : "NUMBER"} ${index % 2 ? (index + 1) / 2 : index / 2 + 1}`,
        ),
        el("strong", "", tile == null ? "—" : String(tile)),
      );
      if (tile != null) this.drag(b, { source: "slot", index, tile });
      this.drop(b, (d) => {
        if (d.source === "slot") calc.move(d.index!, index);
        else calc.set(index, d.tile);
        this.active = index;
      });
      wrap.append(b);
      if (tile != null)
        wrap.append(
          button(
            "×",
            () => this.attempt(() => calc.remove(index)),
            "return-tile",
          ),
        );
      grid.append(wrap);
    }
    if (this.mode === "split") {
      const select = el("select", "split-part"),
        n = calc.grid[0] ?? 2;
      select.setAttribute("aria-label", "Subtract value");
      this.part = Math.min(this.part, Math.max(1, n - 1));
      for (let i = 1; i < n; i++) {
        const o = el("option", "", String(i));
        o.value = String(i);
        select.append(o);
      }
      select.value = String(this.part);
      select.onchange = () => {
        this.part = Number(select.value);
        this.render();
      };
      grid.append(select);
    }
    let preview: ReturnType<typeof calc.preview> | undefined,
      error = "";
    try {
      preview = calc.preview(this.mode, this.part);
    } catch (e) {
      error = (e as Error).message;
    }
    const output = el("output", "expression-result");
    output.setAttribute("aria-label", "Calculator result");
    output.append(
      el("small", "", this.mode === "salvage" ? "SALVAGE" : "FINAL TILE"),
      el(
        "strong",
        "",
        preview
          ? this.mode === "salvage"
            ? `+${preview.experienceReward} XP`
            : preview.outputs.join(" & ")
          : "",
      ),
    );
    grid.append(output);
    this.root.append(grid);
    if (error) this.root.append(el("p", "calculator-hint muted", error));
    const actions = el("div", "calculator-actions");
    const apply = button(
      this.mode === "merge"
        ? "Create final tile"
        : this.mode === "split"
          ? "Split number tile"
          : "Salvage number tile",
      () => this.attempt(() => calc.execute(this.mode, this.part)),
      "primary",
    );
    apply.disabled =
      !preview ||
      g.energy < (preview?.energy ?? Infinity) ||
      g.experience < (preview?.experience ?? Infinity) ||
      g.outcome === "lost";
    actions.append(
      apply,
      stat(
        "energy",
        this.mode === "salvage" ? "Energy received" : "Energy cost / owned",
        this.mode === "salvage"
          ? String(
              (preview?.reward ?? 0) * (g.energyBottleRemaining > 0 ? 1.1 : 1),
            )
          : `${preview?.energy ?? "—"} / ${g.energy}`,
      ),
      stat(
        "experience",
        this.mode === "salvage" ? "XP received" : "XP cost / owned",
        this.mode === "salvage"
          ? String(preview?.experienceReward ?? 0)
          : `${preview?.experience ?? "—"} / ${g.experience}`,
      ),
    );
    this.root.append(actions);
    const inventory = el("section", "tile-return-zone");
    inventory.setAttribute("aria-label", "Calculator tile inventory");
    inventory.append(
      el("h3", "", "Available tiles · drag a slot here to return it"),
    );
    this.drop(inventory, (d) => {
      if (d.source === "slot") calc.remove(d.index!);
    });
    const bag = el("div", "tile-bag");
    for (const [key, count] of Object.entries(g.tiles.bag)) {
      const tile = readTile(key);
      if (tile === null || count <= 0) continue;
      const b = button(
        "",
        () =>
          this.attempt(() => {
            const matches = indices.filter(
              (i) => Boolean(i % 2) === (typeof tile === "string"),
            );
            if (!matches.length)
              throw new Error("Select a number tile for salvage.");
            const index = matches.includes(this.active)
              ? this.active
              : (matches.find((i) => calc.grid[i] == null) ?? matches[0]);
            calc.set(index, tile);
            this.active = ((index + 1) % 5) as CalcIndex;
          }),
        `tile ${typeof tile === "string" ? "symbol-tile" : ""}`,
      );
      b.setAttribute("aria-label", `Calculator tile ${tile}, ${count} owned`);
      b.append(el("strong", "", String(tile)), el("small", "", `×${count}`));
      this.drag(b, { source: "bag", tile });
      bag.append(b);
    }
    if (!bag.childElementCount)
      bag.append(el("p", "muted", "No available tiles."));
    inventory.append(bag);
    this.root.append(inventory);
  }
}
