import {
  FORMULA_RULES,
  type Attribute,
  type FormulaConfig,
} from "../data/formulas";
import { Digit } from "../entities/Digit";
import { GameSession } from "../systems/GameSession";

/** DOM controls keep the structured editor keyboard-accessible independently of Phaser. */
export class FormulaEditor {
  readonly element = document.createElement("section");
  private draft: FormulaConfig;
  private expressions = new Map<Attribute, HTMLOutputElement>();
  private preview = document.createElement("p");
  private feedback = document.createElement("p");
  private apply = document.createElement("button");
  private confirmation = document.createElement("div");
  constructor(
    private digit: Digit,
    private session: GameSession,
  ) {
    this.draft = { ...digit.formulas };
    const root = this.element;
    root.className = "formula-editor";
    root.setAttribute("aria-label", `${digit.kind} Digit formula workshop`);
    const title = document.createElement("h2");
    title.textContent = `${digit.kind.toUpperCase()} ${digit.site + 1} · formula workshop`;
    root.append(title);
    const help = document.createElement("p");
    help.textContent =
      "Build each expression with number and operator buttons. Powers, then multiplication/division, then addition/subtraction. Research unlocks +, × and ^. Parentheses change the order. Editing does not pause combat.";
    root.append(help);
    for (const attribute of Object.keys(FORMULA_RULES) as Attribute[]) {
      const rule = FORMULA_RULES[attribute];
      const field = document.createElement("fieldset");
      const legend = document.createElement("legend");
      legend.textContent = `${rule.label} · result ${rule.min}–${rule.max}`;
      field.append(legend);
      const expression = document.createElement("output");
      expression.setAttribute("aria-label", `${rule.label} formula`);
      this.expressions.set(attribute, expression);
      field.append(expression);
      const controls = document.createElement("div");
      controls.className = "formula-controls";
      const number = document.createElement("input");
      number.type = "number";
      number.step = "any";
      number.value = "2";
      number.setAttribute("aria-label", `${rule.label} number`);
      controls.append(number);
      const append = (token: string) => {
        if (this.draft[attribute].length + token.length + 1 <= 120) {
          this.draft[attribute] +=
            `${this.draft[attribute] ? " " : ""}${token}`;
          this.refresh();
        } else {
          this.feedback.textContent =
            "Keep formulas under 120 characters. Clear or undo to continue.";
        }
      };
      this.button(controls, "Add number", () => {
        if (
          !number.value ||
          !number.checkValidity() ||
          !Number.isFinite(Number(number.value))
        ) {
          this.feedback.textContent = "Enter a finite number first.";
          return;
        }
        append(number.value);
      });
      for (const op of ["+", "−", "×", "÷", "^", "(", ")"]) {
        const b = this.button(
          controls,
          op,
          () => append(op),
          `${rule.label}: ${op}`,
        );
        const key =
          op === "+"
            ? "addition"
            : op === "×"
              ? "multiplication"
              : op === "^"
                ? "exponents"
                : null;
        if (key) {
          b.dataset.discovery = key;
          b.title = `Requires ${key} research`;
        }
      }
      this.button(controls, "Undo", () => {
        this.draft[attribute] = this.draft[attribute]
          .trim()
          .replace(/\s*\S+$/, "");
        this.refresh();
      });
      this.button(controls, "Clear", () => {
        this.draft[attribute] = "";
        this.refresh();
      });
      field.append(controls);
      root.append(field);
    }
    const tradeoffs = document.createElement("p");
    tradeoffs.textContent =
      "Trade-offs: higher damage slows firing. Faster firing and longer range reduce damage per hit. All effective stats are shown below. Formula changes are free; deploys and upgrades cost Energy.";
    root.append(tradeoffs);
    this.preview.setAttribute("aria-live", "polite");
    this.feedback.setAttribute("role", "status");
    root.append(this.preview, this.feedback);
    this.apply.textContent = "Review changes";
    this.apply.type = "button";
    this.apply.onclick = () => {
      this.confirmation.hidden = false;
    };
    root.append(this.apply);
    this.confirmation.hidden = true;
    const warning = document.createElement("p");
    warning.textContent =
      "Apply the previewed build to the selected Digit? Existing projectiles keep their original damage.";
    this.confirmation.append(warning);
    this.button(this.confirmation, "Confirm formulas", () => {
      try {
        this.session.setFormulas(this.draft);
        this.refresh();
        this.feedback.textContent = "Build applied to the selected Digit.";
      } catch (e) {
        this.feedback.textContent = (e as Error).message;
      }
    });
    this.button(this.confirmation, "Cancel", () => {
      this.confirmation.hidden = true;
    });
    root.append(this.confirmation);
    this.button(root, "Revert draft to current build", () => {
      this.draft = { ...digit.formulas };
      this.refresh();
    });
    document.querySelector(".battle-panel")!.after(root);
    this.sync();
  }
  private button(
    parent: HTMLElement,
    text: string,
    action: () => void,
    label?: string,
  ) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = text;
    button.onclick = action;
    if (label) button.setAttribute("aria-label", label);
    parent.append(button);
    return button;
  }
  private refresh() {
    this.confirmation.hidden = true;
    for (const [attribute, output] of this.expressions)
      output.value = this.draft[attribute] || "(empty)";
    try {
      this.session.research.validate(this.draft);
      const next = this.digit.preview(this.draft);
      if (this.session.outcome !== "active")
        throw new Error("Restart to edit a new expedition.");
      const fmt = (v: number) => v.toFixed(2);
      this.preview.textContent = `Results: damage ${fmt(next.results.damage)}, attacks/s ${fmt(next.results.speed)}, range ${fmt(next.results.range)}. Effective current → preview: damage ${fmt(this.digit.damage)} → ${fmt(next.damage)}; interval ${fmt(this.digit.attackInterval)} s → ${fmt(next.attackInterval)} s; range ${fmt(this.digit.range)} → ${fmt(next.range)}.`;
      this.feedback.textContent = "Valid build. Review and confirm to apply.";
      this.apply.disabled = false;
    } catch (error) {
      this.preview.textContent =
        "Preview unavailable. The selected Digit keeps its current build.";
      this.feedback.textContent = (error as Error).message;
      this.apply.disabled = true;
    }
  }
  private signature = "";
  sync() {
    const signature = JSON.stringify([
      this.digit.damage,
      this.digit.attackInterval,
      this.digit.range,
      [...this.session.research.unlocked],
      this.session.outcome,
    ]);
    if (signature === this.signature) return;
    this.signature = signature;
    for (const b of this.element.querySelectorAll<HTMLButtonElement>(
      "[data-discovery]",
    ))
      b.disabled = !this.session.research.unlocked.has(
        b.dataset.discovery as import("../systems/ResearchSystem").Discovery,
      );
    this.refresh();
  }
  destroy() {
    this.element.remove();
  }
}
