# Digit Frontier

A small, single-player tower defence game using Phaser 3, TypeScript and Vite. **Milestones 1–2** implement the first playable battlefield and formula workshop; this is not the full five-wave MVP.

## Develop

Use Node.js 22.12+ (Node 24 recommended) and npm.

```sh
npm ci
npm run dev
```

Open the address Vite prints. Seven automatically attacks the scout furthest along the path within range. Twelve scouts enter the pass; destroy them before they reach the base. Click Seven to toggle the range indicator. Pause/resume and restart use the right-hand controls. The scene reports patrol completion or base defeat.

```sh
npm test       # combat, frame-rate independence, formulas and validation
npm run build # strict TypeScript checking and production bundle
npm run preview
```

If npm's default cache is unavailable, append `--cache /workspace/.npm-cache` to `npm ci`.

## Structure

- `src/data/balance.ts`: path geometry and tuning values.
- `src/entities/`: renderer-independent Digit, Enemy and projectile state.
- `src/systems/CombatSystem.ts`: spawning, movement, first-along-path targeting, homing projectiles, damage, base health and patrol outcome.
- `src/data/formulas.ts`: attribute limits, default formulas and trade-off tuning.
- `src/systems/FormulaSystem.ts`: bounded arithmetic parser and effective-stat previews.
- `src/ui/FormulaEditor.ts`: keyboard-accessible structured formula controls and confirmation.
- `src/scenes/BattleScene.ts`: procedural battlefield, status display and visual feedback.
- `src/main.ts`, `src/style.css`: Phaser boot and responsive page shell.

Combat uses a fixed 60 Hz simulation and seconds-based movement/cooldowns. Long browser stalls are capped to prevent a burst of simulation on resume. No external artwork or services are required.

## Current scope and next milestone

One battlefield, one path, one fixed Balanced Digit and one scout patrol. Placement, resources, research, levels, the other classes, boss and five-wave campaign are deliberately deferred. The automatic opening patrol demonstrates combat and can be restarted. No persistence or audio yet. The canvas scales to fit; this first desktop-focused interface uses a fixed logical resolution.

Next: Milestone 3, Energy, Research Points, experience, upgrades and mathematical discoveries. Exponents remain locked out of the parser until that progression is implemented.

`npm run build` produces `dist/` with relative asset URLs suitable for eventual GitHub Pages hosting; deployment automation is deferred to Milestone 5.

## Formula workshop (Milestone 2)

Scroll below the battlefield to edit Seven's independent damage, attacks-per-second and range formulas. Use **Clear**, enter a number and press **Add number**, then append operators and more numbers. **Undo** removes the last token. The displayed expression is constructed with controls rather than executable input. Addition, subtraction, multiplication, division, decimals, negative numbers and parentheses are supported; multiplication and division take precedence. Exponents and other discoveries are deferred.

Try damage `5 × 3 + 2`: clear damage, add 5, press ×, add 3, press +, add 2. The raw result is 17. The preview shows all effective stats before **Review changes → Confirm formulas** applies them. Cancel closes confirmation without applying. Reverting the draft restores Seven's current formulas. Invalid formulas disable review and leave combat unchanged. Try dividing by zero or leaving a trailing operator to see validation. Restart resets formulas and the patrol; builds are not saved between sessions. Combat continues while editing; use Pause for uninterrupted experimentation.

Limits: damage 4–40, attacks/s 0.5–4, range 80–240. Expressions are capped at 120 characters and 40 tokens, with intermediate magnitudes at most one billion. No `eval`, functions or identifiers are accepted.

Trade-offs use raw formula results D, S, R:

- Effective damage = D / sqrt(S / (1 / 0.65)) / sqrt(R / 162).
- Attack interval in seconds = sqrt(D / 14) / S.
- Effective range = R in battlefield pixels.

Thus damage increases slow attacks, and speed/range increases reduce per-hit damage. Defaults preserve Milestone 1 stats exactly. Values are tuned in `src/data/formulas.ts`; these are initial prototype balance rules. Formula editing is free until resources arrive in Milestone 3. Applying preserves cooldown progress and does not modify damage already captured by airborne projectiles. Sidebar stats and the range circle update immediately.
