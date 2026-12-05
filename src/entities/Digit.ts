import { BALANCE, DIGIT_POSITION } from "../data/balance";
import { DEFAULT_FORMULAS, type FormulaConfig } from "../data/formulas";
import { previewFormulas } from "../systems/FormulaSystem";
export class Digit {
  x = DIGIT_POSITION.x;
  y = DIGIT_POSITION.y;
  damage = BALANCE.damage;
  range = BALANCE.range;
  attackInterval = BALANCE.cooldown;
  formulas = { ...DEFAULT_FORMULAS };
  cooldown = 0;
  applyFormulas(config: FormulaConfig) {
    const preview = previewFormulas(config);
    // Preserve cooldown progress rather than granting a free shot on every edit.
    this.cooldown *= preview.attackInterval / this.attackInterval;
    this.formulas = { ...config };
    this.damage = preview.damage;
    this.range = preview.range;
    this.attackInterval = preview.attackInterval;
  }
}
