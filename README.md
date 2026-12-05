# Digit Frontier — Endless Frontier

A single-player, open-field digit shooter / tower-defence game built with **Phaser 3, TypeScript, Vite and npm**. This version replaces the fixed path, deployment sites, five-wave ending and free-form formula editor with movable polygon Digits, an endless central-kingdom defence, and collectible tile recipes.

## Run locally

Install Node.js **24 LTS** (minimum 22.12), open the project in VS Code, then use **Terminal → New Terminal**:

```sh
npm ci
npm run dev
```

Open the local address Vite prints. To test and build:

```sh
npm test
npm run build
npm run preview
```

In the cloud workspace, use `npm ci --cache /workspace/.npm-cache` if the default npm cache is unavailable. No external artwork, account, credential or service is required.

## Play and move

Your kingdom is at the centre of an empty field. Enemies enter from all four edges and move straight towards it. Seven starts nearby, with 240 Energy and 100 base health. Defenders target the enemy closest to the kingdom within their range.

- **Click a Digit** to expand a small menu showing damage, shots per second, range and progression. Icons identify each stat and the Base, Energy, Research Points and Tiles counters.
- **Click open ground** with a Digit selected to give it a destination. A translucent grey route appears, the Digit lifts above its shadow, and it glides at a constant 55 world pixels/second. You can also use the menu's **Move Digit** button.
- **Hold for 180 ms, or begin dragging**, to pick up a Digit. It swings while held and follows your pointer. Release to place it. An invalid landing returns it to its previous location. Held Digits stop firing; gliding Digits keep firing. Escape cancels movement/deployment or returns a held Digit.
- **Deploy** a class from the dock, then click valid ground. Costs are shown before selecting. The kingdom and other towers need landing clearance; the team limit is nine. Placement itself charges Energy, and movement is free.
- Digits have one polygon side per numeral: Rapid **3** is a triangle, Balanced **7** a heptagon, and Heavy **9** a nonagon.

| Class      |       Cost | Identity                                       |
| ---------- | ---------: | ---------------------------------------------- |
| Balanced 7 |  70 Energy | Flexible damage and reach                      |
| Rapid 3    |  80 Energy | Low damage, fast attacks, good against runners |
| Heavy 9    | 100 Energy | Powerful slow shots; ignores 75% of armour     |

Enemies cannot attack Digits. Scouts, runners, armoured bastions and the Null King damage the kingdom when they reach it. Armour subtracts damage from each hit, with minimum damage 1. The boss has a gold health bar and telegraphs before charging.

## Tile workshop

Every kill has a **65% chance** to drop one tile. Of successful drops, 28% are symbol tiles and 72% number tiles. Drops go directly into the expedition bag, with a notice and combat feedback. A starter tile set lets you experiment immediately.

Choose **Modify numbers** in the Digit menu. A full-viewport modal dims and blurs the battlefield and smoothly expands from the menu. Opening a preview pauses simulation and closing it restores your previous pause state. Reduced-motion preferences are respected. Escape closes the preview.

The workshop has exactly three boxes:

**[number tile] [symbol tile] [number tile] → result**

1. Choose Damage, Attacks per second or Range.
2. Click a box, then a tile in your bag. The editor automatically advances to the next box.
3. Check the result and the simple current → proposed stat preview.
4. Select **Apply tiles**, then confirm.

No arbitrary expression input exists in this editor. Two equal operands require two physical copies of that tile. Recipes must use owned tiles and valid operators, avoid division by zero, and keep the chosen raw stat within its limits. Incomplete/invalid recipes never spend tiles. Existing tiles equipped to the same stat can be reused in its replacement recipe; unused previous tiles return to the bag. Tiles equipped to another stat/Digit remain reserved there.

Examples: damage `7 + 7 = 14`, speed `3 ÷ 2 = 1.5`, range `80 + 80 = 160`. Number tiles include larger values for range builds, not just single-digit numbers. The raw-result limits remain damage 4–40, attacks/second 0.5–4 and range 80–240.

### Trade-offs and progression

For raw damage D, speed S and range R:

- Effective damage = D / sqrt(S / (1 / 0.65)) / sqrt(R / 162).
- Attack interval = sqrt(D / 14) / S seconds.
- Range = R pixels.

Class multipliers, levels, upgrade ranks and specialisations are then included in the preview. Greater damage slows firing; faster firing and longer range reduce per-hit damage. Shots already in flight retain their original damage, and applying a recipe preserves cooldown progress.

Kills grant Energy and XP to the attacking Digit; levels increase damage and attack speed up to level 5. The compact menu's **Upgrades** page retains damage upgrades (three ranks) and level-2 specialisations: Precision trades speed for damage; Reach trades damage for range. Purchases show their effects and require confirmation.

The **Discoveries** button spends **Research Points** on Multiplication (2), then Exponents (4). Addition, subtraction, division and parentheses in the internal parser are available from the start, although the tile editor always stays limited to its three-box recipe. Collected locked symbols remain in your inventory until discovered. Exponents require each base in −16…16 and integer power 0…4, and still obey the stat limits. The parser executes no player-written code.

## Endless waves and controls

The first wave and each subsequent wave start automatically after a **30-second intermission**. **Start level now** skips the remaining preparation time. There is no final victory condition: later levels increase enemy counts and health, introduce mixed types, and include a boss every fifth level. Counts cap at 160 per wave to bound memory; health keeps increasing.

By default, level 5, 10, 15, etc. also auto-continue. Check **Pause every 5 levels** if you want optional checkpoint breaks. A chosen checkpoint holds the preparation timer until you press **Continue expedition**. Unchecking the option releases a checkpoint. Ordinary Pause remains available at any time.

**Numerical Surge** grants 1.8× attack speed for six seconds, with a 25-second cooldown. **Pause** freezes enemies, gliding, spawning and timers. **1× / 2×** changes simulation speed, including intermissions and cooldowns. Modal previews also pause simulation so you can edit without losing preparation time.

## Defeat and persistent inventory

When the kingdom falls, recovery happens **once**:

- Keep exactly `floor(total owned tiles × 0.30)` across the combined loose and equipped tiles. Tile types are sampled deterministically across the bag.
- Keep `floor(remaining Energy × 0.30)` and `floor(Research Points × 0.30)`.
- Deployed Digits, their levels, upgrades, formulas and discoveries reset.

Recovered supplies are sent to the **safe inventory**, saved in this browser using local storage. They do not automatically enter the next expedition. Before level 1 starts, open **Inventory → Bring saved supplies into this run**, review and confirm. This transfers supplies out of the safe inventory and into the current run. The best level reached is also retained. Safe inventory is local to this browser/device; it is not a GitHub or online account save.

**New expedition** deliberately abandons a living run without recovery, after confirmation. Existing safe supplies remain. If browser storage is blocked, the game reports that limitation and keeps safe supplies across restarts in the current tab; reload persistence is unavailable. In-progress battles are not saved.

## Code organisation and validation

- `src/data/balance.ts`: world dimensions, kingdom and movement tuning.
- `src/data/campaign.ts`: classes, enemies, generated endless waves, progression and Surge.
- `src/entities/`: renderer-independent Digit movement/progression, radial enemies and projectiles.
- `src/systems/GameSession.ts`: validated actions, economy, tile application and one-time recovery.
- `src/systems/TileSystem.ts`: typed tiles, strict three-slot recipes, ownership and drops.
- `src/systems/InventoryStore.ts`: defensive storage loading and 30% recovery.
- `src/systems/CombatSystem.ts`, `WaveSystem.ts`, `AbilitySystem.ts`, `ResearchSystem.ts`: separate gameplay systems.
- `src/systems/FormulaSystem.ts`: bounded, safe arithmetic and stat mapping.
- `src/ui/`: compact HUD/menu, full-screen animated previews, tile grid, research, upgrades and inventory.
- `src/scenes/BattleScene.ts`: procedural world rendering, pointer/hold/drag input and effects.

Simulation uses fixed 60 Hz steps and seconds-based movement/cooldowns; large browser stalls are capped. Tests cover radial movement, targeting, constant-speed drift, held-tower firing, tile ownership/duplicates/atomicity, recipe bounds, drops, storage failures, reload recovery, automatic waves and opt-in checkpoints. Seeded runs survive beyond level 5 at 30/60/144 Hz. This checks playability, not exhaustive late-game balance.

## GitHub Pages

Relative asset URLs support hosting under `/game-dev/`. The existing workflow validates pushes to `main` and pull requests. To publish:

1. In GitHub, open **Settings → Pages → Source → GitHub Actions**.
2. Open **Actions → Validate and publish Digit Frontier → Run workflow**, choose `main`, and run it.
3. Open the URL reported by the successful deployment job.

The source being pushed does not itself publish the live site. Run the manual workflow again to update a previously published site.

Known limits: one battlefield, no sound/native packaging/accounts, no in-progress save, and initial endless balance. Phaser's production chunk still triggers Vite's size advisory; the production build remains valid.
