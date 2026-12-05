# Digit Frontier

A single-player 2D tower-defence MVP built with Phaser 3, TypeScript, Vite and npm. Milestones **1–5** are implemented: battlefield, safe formulas, resources and progression, five-wave campaign, procedural visuals, controls and hosting preparation. No external art, accounts, secrets or services are needed.

## Run on your computer

1. Install **Node.js 24 LTS** and open this folder in VS Code (Node 22.12+ is also supported).
2. Open **Terminal → New Terminal** and run:

   ```sh
   npm ci
   npm run dev
   ```

3. Open the local address printed by Vite. It is a playable browser game, not a native desktop executable.

```sh
npm test        # campaign, combat, economy, formulas, progression and abilities
npm run build   # TypeScript checks and production build in dist/
npm run preview # serve the production build locally
```

In the Codex cloud machine, if npm's default cache is unavailable, use `npm ci --cache /workspace/.npm-cache` instead.

## Play

- Seven (Balanced) starts free at **site 2**. You begin with **200 Energy** and 10 base health. Select one of seven sites on the battlefield or in the deployment menu below it.
- Deploy Balanced (70 Energy), Rapid (80) or Heavy (100). Every purchase has a cost confirmation. Placement lasts for the expedition; Digits cannot be sold or attacked.
- Click **Start wave** when ready. There are five waves with a preview and unlimited preparation time between them. Digits automatically target the living enemy furthest along the path within range.
- Kills grant Energy and XP to the Digit delivering the final hit. Wave completion awards bonus Energy and Research Points. XP increases damage and attack speed, up to level 5. Upgrades increase damage, up to rank 3.
- At level 2, spend 60 Energy on one permanent specialisation: **Precision** increases damage ×1.4 but interval ×1.2; **Reach** increases range ×1.25 but damage ×0.85. Review the stat preview before confirming.
- Research **Addition** for free, then **Multiplication** for 2 RP, then **Exponents** for 4 RP. Subtraction, division and parentheses are available initially. The formula workshop below the field operates on the selected Digit only.
- **Numerical Surge** gives every Digit 1.8× attack speed for 6 simulation seconds, with a 25-second cooldown. Use it during waves. **Pause** freezes simulation; **Speed: 2×** doubles simulation and cooldown timers. Preparation time also recharges Surge.
- Clear all five waves to win. Base health reaching zero loses. Boss escape deals 10 base damage. **Restart expedition** resets all run progress after confirmation.

### Enemies and strategy

| Enemy     |   HP | Speed | Armour | Energy | Base damage | Identity                                         |
| --------- | ---: | ----: | -----: | -----: | ----------: | ------------------------------------------------ |
| Scout     |   48 |    57 |      0 |      9 |           1 | Steady opening enemy                             |
| Runner    |   30 |   105 |      0 |      8 |           1 | Fast purple triangle; Rapid excels               |
| Bastion   |  155 |    39 |      8 |     18 |           2 | Steel square; Heavy ignores 75% of armour        |
| Null King | 1400 |    27 |      6 |    120 |          10 | Gold crown; ring warns of a 2.8× movement charge |

Armour subtracts from each hit after piercing, with minimum damage 1. The boss telegraphs at seconds 5–6.5 of each 8-second cycle, then charges until the cycle ends. A boss health bar appears at the top of the battlefield. Digits have no health because enemies attack only the base.

A verified starting approach is Heavy at site 1 and Rapid at site 4, then add coverage near the upper and final turns with earned Energy. Both this mixed team and a different class/placement arrangement complete the campaign in automated tests. Formula builds and specialisations offer further choices; this is initial prototype balance, not exhaustive balance certification.

## Formula workshop

Use **Clear**, type a number and **Add number**, then append operators and more numbers. **Undo** removes the last token. Parentheses override precedence. The editor never executes player code; a bounded recursive-descent parser validates the constructed expression. Unsupported syntax, missing operands, division by zero and out-of-bounds stats disable review without changing the active build.

For example, after unlocking Multiplication, build damage `5 × 3 + 2` for raw result 17. The preview displays raw results and current → proposed effective combat stats. Press **Review changes → Confirm formulas** to apply; Cancel leaves combat unchanged. Editing is free and does not pause combat. Use Pause to experiment without enemies advancing. Selecting another Digit discards the unconfirmed draft.

Raw-result limits are damage 4–40, attacks/second 0.5–4, range 80–240. Expressions allow 120 characters and 40 tokens, with intermediate magnitudes at most one billion. Exponents are right-associative, bind before unary minus, and require each base in −16…16 and an integer power in 0…4. Research unlocks the syntax; it does not bypass stat bounds. For example, `2 ^ 4` yields damage 16.

For raw formula results D, S and R:

- Effective damage = D / sqrt(S / (1 / 0.65)) / sqrt(R / 162).
- Attack interval = sqrt(D / 14) / S seconds.
- Range = R pixels.

Class multipliers, levels, upgrade ranks and specialisation are then applied, and the preview includes them. Balanced uses these values directly. Rapid uses ×0.5 damage, ×0.42 interval, ×0.95 range. Heavy uses ×2.7 damage, ×2 interval, ×1.1 range. Higher damage slows attacks; greater speed/range reduces per-hit damage. Applying preserves cooldown progress and the damage already captured by airborne projectiles.

## Architecture and working together

- `src/data/`: path, class, enemy, economy, wave, ability and formula tuning.
- `src/entities/`: renderer-independent Digit, Enemy and Projectile state.
- `src/systems/CombatSystem.ts`: targeting, movement, projectiles, armour and combat events.
- `src/systems/GameSession.ts`: campaign orchestration and validated purchases/actions.
- `src/systems/WaveSystem.ts`, `ResearchSystem.ts`, `AbilitySystem.ts`: independent reusable gameplay systems.
- `src/systems/FormulaSystem.ts`: safe arithmetic and base stat mapping.
- `src/ui/`: keyboard-accessible DOM deployment, confirmation, research and formula controls.
- `src/scenes/`: Phaser battlefield, range circles, enemy silhouettes, boss telegraphs, hit, upgrade and level feedback.
- `tests/`: rule tests and full campaign simulations at 30/60/144 Hz, including alternative builds and loss conditions.

Combat uses a fixed 60 Hz simulation with seconds-based movement and cooldowns. Long browser stalls are capped rather than causing a large catch-up burst. All game resources are local. For two developers, work on separate branches and run `npm test` and `npm run build` before merging; data/systems and scenes/UI are natural areas to divide.

## GitHub Pages

The Vite build uses relative asset URLs so it works under `/game-dev/`. `.github/workflows/pages.yml` validates every push to `main` and pull request. Publication is **manual**:

1. Push this project to GitHub.
2. In the repository, open **Settings → Pages → Build and deployment → Source**, select **GitHub Actions**.
3. Open **Actions → Validate and publish Digit Frontier → Run workflow**, choose **main**, then **Run workflow**.
4. Wait for the build and deploy jobs to succeed. Open the URL reported by the deploy job / Pages settings.

Repository permissions or GitHub plan restrictions can affect Pages availability. No live site is claimed until the workflow actually succeeds. These instructions prepare hosting without making every development push publish a new version.

## Known limits

This is a complete small MVP, with one battlefield and five fixed waves. The first interface is desktop-focused, while DOM controls wrap on narrow screens and the battlefield scales. There is no sound, native PC packaging, or saved in-progress run. Local victory count is optional and may be blocked by browser privacy settings; restarting still resets the run. Phaser's production chunk triggers Vite's size advisory; builds remain valid. Advanced mathematics beyond bounded powers, equipment, multiplayer and additional maps are outside this MVP.
