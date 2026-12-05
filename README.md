# Digit Frontier — Endless Frontier

A single-player Phaser 3 / TypeScript tower-defence game with an open battlefield, a central kingdom, movable polygon Digits, collectible calculation tiles and endless waves.

## Run and test

Install Node.js **24 LTS** (minimum 22.12). Open this project in VS Code, then **Terminal → New Terminal**:

```sh
npm ci
npm run dev
```

Open the local address printed by Vite.

```sh
npm test
npm run build
npm run preview
```

In the cloud environment, use `npm ci --cache /workspace/.npm-cache` if the default cache is unavailable. No credentials, external artwork or services are required.

## Current update

- Stronger enemies: Marauders, Raiders, Bastions, ranged Hex Spitters, Breakers and War Heralds.
- Three giant boss types: the charging **Null King**, area-attacking **Iron Colossus**, and kingdom-rushing **Crown of Ruin**. Boss waves occur on multiples of 3 or 5; level 9+ can contain multiple bosses, with individual health bars.
- Towers have HP, can be attacked and permanently destroyed during an expedition. Balanced has 180 HP, Rapid 135 HP, Heavy 280 HP. Tower health does not regenerate automatically.
- Hunters pursue nearby Digits. Spitters attack from range. Heralds and Crown of Ruin bypass towers and rush the kingdom while buffing nearby enemies. Buff auras are visible; multiple auras use the strongest bonus rather than multiplying together.
- **5% total chance per kill** of one tile drop. Successful drops are 72% numbers / 28% symbols.
- **Empty tile inventory at the start** of every expedition. Existing safe supplies can still be brought in explicitly before level 1.
- Number tiles are integers **1–50**, and both operands are **permanently consumed** when a build is confirmed. Symbol tiles remain reusable. Spent numbers are not recovered on defeat.
- One compact **Build power** calculation replaces the separate damage / speed / range editor tabs.
- Deployment is in the **left shop sidebar**.

## Core play

Seven starts free near the kingdom, with 240 Energy and 100 base health. Use the left shop to select Balanced (70 Energy), Rapid (80) or Heavy (100), then click valid open ground to deploy. There is a nine-Digit limit. Destroyed towers free a team slot; replacing them costs Energy as usual.

Click a Digit to open its compact stat menu. Click ground to send it gliding along a translucent dotted route at 55 world pixels/second. Alternatively, hold for 180 ms or drag to pick it up, then release to place it. Held towers swing and stop firing, but **remain vulnerable to enemy attacks**. Invalid drops return to the previous position. Escape cancels movement/deployment. The numeral determines its polygon: 3 is a triangle, 7 a heptagon, 9 a nonagon.

Towers target the enemy closest to the kingdom within range. Armour subtracts from each projectile hit, with minimum damage 1. Heavy ignores 75% of armour. Attacks already in flight can still land after their tower is destroyed, but destroyed towers gain no XP.

Kills grant Energy and XP; wave completion grants bonus Energy and Research Points. Levels improve damage and firing speed, up to level 5. The **Upgrades** preview retains three damage ranks and the level-2 Precision / Reach specialisation choice. Upgrades do not repair health.

## Compact tile workshop

Choose **Modify numbers** in a Digit's menu. The animated preview dims the background and pauses simulation, restoring the previous pause state when closed. Escape closes it, and reduced-motion preferences are respected.

The only expression grid is:

**[number] [symbol] [number] → Build power**

Choose a box, then an owned tile. No free-form expression input or separate attribute tabs remain. The result must be **1–50**, and a single recipe previews all three resulting combat stats using their icons. Equal operands require two number tiles. Invalid recipes, locked operators or missing tiles never spend resources.

**Apply build → Confirm** permanently consumes both number tiles. The middle symbol must be owned but remains reusable. Replacing a build requires two new number tiles; previous numbers never return. Example: `7 + 7 = 14` consumes two 7 tiles while retaining the + tile.

The result P maps to raw attributes as follows:

- Damage rating D = 4 + 0.72 × P.
- Firing rating S = 3.6 / (1 + P / 10).
- Range rating R = 100 + 2.8 × P.

The existing trade-off mapping then applies:

- Effective damage = D / sqrt(S / (1 / 0.65)) / sqrt(R / 162).
- Attack interval = sqrt(D / 14) / S seconds.
- Range = R pixels.

Class, level, rank and specialisation modifiers are included in the preview. Higher build power favours damage per hit and range over firing speed; it does not simply improve every stat. Current projectiles keep their captured damage, and changes preserve cooldown progress.

Addition, subtraction and division are available initially. **Discoveries** spends Research Points on Multiplication (2) and then Exponents (4). A collected locked symbol cannot be used until discovered. Powers require a base in −16…16 and integer exponent 0…4, and still respect the build-power limit. All parsing is bounded and uses no executable player code.

Older browser saves preserve their safe inventory quantities: former 0 tiles become 1, and former 80/120/160 tiles become 50. New drops and recipes accept only 1–50.

## Enemy roles and bosses

Hunters aggro nearby towers and stop in attack range; they move towards the kingdom when there is no nearby living tower. Moving a tower can draw a hunter away, but holding it does not make it invulnerable. Ranged Spitters can attack outside melee distance.

War Heralds move directly towards the kingdom and grant nearby enemies 1.25× speed and damage. Crown of Ruin has a larger, stronger aura and increases its pressure during its empowered phase. Prioritise them before they reach the kingdom.

The Null King charges and hits harder after its gold warning. Iron Colossus winds up an empowered area strike that can damage several nearby towers, so spread your team. Bosses have large silhouettes, distinctive colours and separate named health bars. Enemy counts, health and mixed compositions continue scaling in the endless game; simultaneous wave membership is capped at 160 for memory bounds.

## Wave controls and recovery

Waves auto-start after a **30-second intermission**. **Start level now** skips the wait. **Pause every 5 levels** is optional and off by default; it can also be enabled during a fifth-level intermission to hold the remaining timer. Continue or uncheck it to resume. Normal Pause freezes combat, movement and timers. **1× / 2×** changes simulation speed. **Numerical Surge** grants 1.8× firing speed for six simulation seconds, with a 25-second cooldown.

On defeat, recovery occurs once:

- `floor(unspent tile total × 0.30)` tiles across the bag;
- `floor(remaining Energy × 0.30)`;
- `floor(Research Points × 0.30)`.

Consumed number tiles, destroyed or deployed Digits, levels, builds and discoveries are not recovered. Safe supplies and best level are saved locally in this browser. Use **Inventory → Bring saved supplies into this run** before level 1 to transfer them out of safety. New expeditions start empty unless you explicitly bring saved supplies. Abandoning a living run gives no recovery. If browser storage is blocked, safe supplies are kept only across restarts in the current tab; no in-progress battle is saved.

## Code layout and validation

- `src/data/campaign.ts`: class HP, enemy roles / damage / auras / bosses, generated waves, progression and loot rates.
- `src/entities/`: Digit health/movement/progression, Enemy movement/combat clocks, projectile state.
- `src/systems/CombatSystem.ts`: enemy targeting, aura application, tower destruction, projectiles and combat events.
- `src/systems/TileSystem.ts`: the 1–50 pool, empty starting bag, 5% drops, strict recipes, number consumption and shared build mapping.
- `src/systems/GameSession.ts`: validated purchases, build application, wave rewards and recovery.
- `src/systems/InventoryStore.ts`: defensive persistence, legacy tile migration and recovery.
- `src/ui/`: HUD, left shop, compact Digit menu and animated previews.
- `src/scenes/BattleScene.ts`: procedural rendering, tower HP bars, boss bars, pointer movement and effects.

Simulation uses fixed 60 Hz steps with a bounded catch-up interval. Tests cover damage / destruction / enemy cooldowns, ranged hunters, base-rushing buffers, boss area damage, empty inventory, exact 5% drop thresholds, consumable ownership, shared builds, storage migration, checkpoints and recovery. Seeded opening-wave runs are checked at 30/60/144 Hz. This is deliberately harder than the previous version; late-game balance is still initial.

## GitHub Pages

Relative asset URLs support `/game-dev/`. The existing workflow validates pushes to `main` and pull requests. To publish or update the website:

1. Select **Settings → Pages → Source → GitHub Actions**.
2. Open **Actions → Validate and publish Digit Frontier → Run workflow** on `main`.
3. Open the URL from the successful deployment job.

Pushing source does not publish the live website automatically. Known limits: one battlefield, desktop-focused play, no sound/native packaging/accounts, no in-progress save. Phaser's large production chunk triggers Vite's size advisory; the build remains valid.
