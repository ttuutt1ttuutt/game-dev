# Digit Frontier — Woodland Expedition

A single-player Phaser 3 / TypeScript game: command movable numerical shooters, explore a wooded battlefield, gather physical loot and defend a central kingdom through endless waves.

## Run locally

Install **Node.js 24 LTS** (minimum 22.12), open the folder in VS Code, then **Terminal → New Terminal**:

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

In the cloud workspace, use `npm ci --cache /workspace/.npm-cache` if the default cache is unavailable. No account, secret, external artwork or service is required.

## Map controls

- **Click a tower** to expand its stats and controls in the **right sidebar**. The inspector stays docked there while you pan or move the unit; its close button collapses it. On narrow screens it opens as a right-edge drawer. **Click clear ground** to order it to move; its dotted route shows how it navigates around tree trunks, rocks and the kingdom.
- Tower drag-and-drop is disabled. **Dragging the map pans the camera**, even if the drag begins over a tower. It does not relocate the tower.
- **Scroll over the map** to zoom in/out. The + / − controls provide an alternative. **⌖ Recenter kingdom** pans back to your home.
- The visible canvas is a viewport into a **3200 × 2400** world, not the edge of the battlefield. Trees and rocks are real movement obstacles; leaves/shadows are decoration. The world is larger than the viewport but is finite.
- **Pause** freezes simulation, while **1× → 2× → 4× → 8×** cycles simulation speed. Previews also pause and restore the prior pause state. Speed affects movement, combat, loot collection, wave timers and cooldowns.

The left **Digit shop** deploys units onto clear ground after you choose a class. Energy is charged when the placement succeeds. The nine-unit limit includes collectors. Movement is free and uses class-specific speed, not dragging.

| Unit        |           Cost | Base damage | Move speed | Collection radius | Role                                                |
| ----------- | -------------: | ----------: | ---------: | ----------------: | --------------------------------------------------- |
| Rapid 3     |      80 Energy |           3 |        120 |                36 | Fast movement and firing                            |
| Balanced 5  |      70 Energy |           5 |         85 |                36 | Flexible shooter                                    |
| Heavy 7     |     100 Energy |           7 |         50 |                36 | Slow, durable; ignores 75% of armour                |
| Collector 8 | **250 Energy** |           0 |    **155** |           **155** | Fastest unit; gathers every item in its larger area |

Towers have HP and can be destroyed. On combat death, a tower emits a small 90-radius explosion that damages nearby enemies but not friendly towers or the kingdom. Flat damage is `clamp(round(purchase cost × 0.06), 4, 18)`: Balanced 4, Rapid 5, Heavy 6, Collector 15. Slotted damage bonuses do not increase it. Each tower explodes once, and explosion kills use the normal reward/drop rules. Collectors do not attack. Moving targets navigate static obstacles; units do not physically block one another. Initial movement and firing values are configured in `src/data/campaign.ts`.

## Start with the package

The starting bag is empty. A **starter package sits to the left of the kingdom**, close to your free Balanced 5. Select your tower, click the package location and let it walk close enough to break it open.

The package contains **five number tiles** (2, 3, 5, 7, 10) and **three random distinct basic symbols**. Addition, subtraction, multiplication and division are available immediately. Exponents remain a Research Points discovery. Every fresh expedition, including resurrection, starts with a new package.

## Physical loot and experience

Each enemy kill independently rolls:

- **50%** chance of a physical experience pickup, worth **1, 2 or 5 XP** (70% / 25% / 5% among successful XP drops).
- **1%** chance of a physical random number tile.

Neither is granted until a living tower is in collection range. Move a tower to the item, or use a Collector to gather a larger area. Loot does not disappear on a timer. Dropped number ranges increase with the current level, capped at 50: early levels give smaller values; higher levels have a higher minimum and maximum. Symbols come from the package or experience shop, not ordinary kill drops.

Experience is a **shared spendable currency**, not automatic per-tower levelling. Energy rewards still arrive on kills; Research Points still arrive on wave completion. The HUD shows all currencies separately.

Open **Experience shop** to buy tiles with collected XP. Numbers cost `40 + 8 × value` XP, and available values expand with level. Basic symbols cost **600 XP**, and ^ costs **1200 XP**. Symbols cost more than even a 50 tile. Purchases require confirmation; owning a locked ^ does not bypass research.

When a tower is destroyed, its slotted tiles drop onto the ground for another unit to collect. Shots already in flight can still land after the shooter dies.

## Modify stats: damage only

Select a shooter and press **Modify stats**. The animated page currently contains **Damage** only:

**[number] [symbol] [number] → damage addition**

Drag number/symbol tiles from the inventory onto matching slots. Tiles stay in those slots when you close and reopen the page. Drag a slotted tile down into the inventory area to return it. You can also click a slot and then a tile, and use the small return button to return a tile; these are keyboard-friendly alternatives.

Tiles are **reserved while slotted, not consumed**. Equal operands require two owned copies. Slot swaps and returns do not duplicate tiles. Incomplete grids leave the result empty and give no bonus. Invalid/negative/over-limit expressions also give no bonus and explain the problem, while retaining the tiles so you can rearrange them.

A valid result **adds to raw base damage**. For example, a Balanced 5 with `2 + 3 = 5` deals **5 base + 5 addition = 10**, rather than replacing base damage. Attack rate, movement and range are not changed by this grid. Number tiles remain integers 1–50; expression results can include fractions if valid. Safe parsing never executes player code.

## Kingdom and global upgrades

**Click the kingdom** to see its health and upgrades. The old per-tower Power upgrade and specialisation pages have been replaced by kingdom-wide progression.

**Increase damage input** starts at **40**, then increases by **10 per upgrade** (40 → 50 → 60…). This raises the maximum permitted equation addition for **all existing and future shooters**. It does not directly add 10 damage to every tower. A previously over-limit slotted equation activates as soon as the upgraded limit allows it. Upgrade cost is 100 Energy initially, then +100 Energy per level. Upgrades reset on a fresh expedition.

## Enemies and endless waves

Enemies head for the kingdom first. A projectile hit records its attacker. An enemy switches towards a living tower that actually hit it **only when that tower is closer than the kingdom**; it checks distances again as positions change. Merely walking near an unprovoked enemy does not attract it.

At the kingdom, an enemy **stays alive and repeatedly attacks** on its cooldown. Each kingdom hit is deliberately smaller than its tower attack. Defenders must kill it; reaching the kingdom no longer makes it disappear or automatically completes its wave. Nearby Herald/Crown auras still buff enemies. Bosses retain charging, area strikes and aura roles, with distinct health bars.

Waves auto-start after a **30-second interval** once the previous wave is cleared. **Start level now** skips the remaining wait. Optional **Pause every 5 levels** checkpoints remain off by default. Health, count and enemy mixtures scale over the endless expedition; three boss types appear on multiples of 3 or 5, with multiple bosses later.

**Numerical Surge** is below the Digit shop, with its description: all shooters fire **1.8× faster for six simulation seconds**, with a **25-second cooldown**. Collectors receive no firing benefit.

## New expedition, failure and resurrect

The top control bar contains separate actions:

- **New expedition** abandons a living run without awarding recovery. Existing safe inventory is retained.
- **Resurrect** deliberately explodes every tower and the kingdom, fades the map to black, then fades in to a fresh map with **30% of owned resources** carried over. The same action is available after defeat.

Recovery is applied exactly once and rounded down: 30% of the combined bag + slotted tile count, remaining Energy, collected experience and Research Points. Ground loot has not been collected and is not owned. Towers, HP, global upgrades and the in-progress map reset. Fresh starting Energy is provided in addition to carried recovery. The new package is available again.

Recovered resources first enter the safe inventory, then resurrection transfers **that recovery only** into the new expedition; older safe supplies stay safe. Normal New expedition does not automatically withdraw anything. The **Inventory** preview can explicitly bring older safe supplies into a run before level 1.

Safe inventory and best level use this browser's local storage. If storage is unavailable, the game reports the limitation and retains safe supplies only across scene restarts in the current tab. In-progress battles are not saved. Existing browser saves load safely; old 0 tiles become 1 and old 80/120/160 tiles become 50.

## Code and validation

- `src/data/balance.ts`: large world, kingdom and deterministic tree/rock obstacle layout.
- `src/data/campaign.ts`: classes, movement/collection radii, enemy roles, endless waves, loot odds, prices and global upgrade costs.
- `src/systems/NavigationSystem.ts`: collision-aware A* routes, safe smoothing and route following.
- `src/systems/LootSystem.ts`: physical XP/number drops, level-scaled number bands and starter package.
- `src/systems/GameSession.ts`: ownership, slotted grids, purchases, global upgrades, collection and one-time recovery.
- `src/systems/CombatSystem.ts`: provoked targeting, repeated kingdom attacks, projectiles and tower destruction.
- `src/ui/`: compact tower menu, draggable tiles, kingdom preview, XP shop, inventory and controls.
- `src/scenes/BattleScene.ts`: camera pan/zoom, ambience, loot/forest rendering and resurrection effects.

Simulation uses fixed 60 Hz steps and caps large catch-up stalls. Tests cover A* segment safety, routes around the kingdom, viable opening defence at 30/60/144 Hz, independent drop rolls, collection ranges, package contents, reserved tile ownership, additive damage, kingdom-wide caps, provoked targeting, recurring base damage, shop costs, persistence and recovery.

## GitHub Pages

Relative assets support `/game-dev/`. To publish or update:

1. Select **Settings → Pages → Source → GitHub Actions**.
2. Open **Actions → Validate and publish Digit Frontier → Run workflow** on `main`.
3. Open the successful deployment's URL.

Pushing code does not publish the website automatically. Known limits: a finite large map, initial endless-game balance, static-obstacle navigation rather than unit-to-unit collision, no sound or native desktop package, no account/cloud save. Phaser's large chunk triggers Vite's size advisory; builds remain valid.
