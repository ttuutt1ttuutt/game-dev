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

- **Hover over a tower** to preview its stats and three equipped tiles; **click it** to pin a compact stats panel **over the upper-right corner of the map**. Opening it keeps the map dimensions and camera unchanged. Close it with ×. Hovering does not change the selected tower. On narrow screens the panel scrolls within the map height. **Click clear ground** to order it to move; its dotted route shows how it navigates around tree trunks, rocks, water and the kingdom. Clicking an obstacle orders the tower to a reachable clear spot beside it.
- **Right-click towers** to toggle them into a movement group without opening previews. **Right-drag** draws a selection box. **Left-click clear ground** to give the group spaced, reachable destinations; Escape clears the selection. Group commands validate every route before moving any unit.
- Tower drag-and-drop is disabled. **Dragging the map pans the camera**, even if the drag begins over a tower. It does not relocate the tower.
- **Scroll over the map** to zoom in/out. The + / − controls provide an alternative. **⌖ Recenter kingdom** pans back to your home.
- The visible canvas is a viewport into a **6400 × 4800** (four times the original area) world, not the edge of the battlefield. The lighter forest, irregular ponds, small lake and continuous curved river are real movement obstacles; leaves/shadows are decoration. Collision footprints are slightly smaller than the artwork. The world is larger than the viewport but is finite.
- **Pause** freezes simulation, while **1× → 2× → 4× → 8×** cycles simulation speed. Previews also pause and restore the prior pause state. Speed affects movement, combat, loot collection, wave timers and cooldowns.

The collapsible left **Digit shop** deploys units onto clear ground after you choose a class. Hold **Ctrl** while clicking to place multiple units of that class; release Ctrl to finish. Energy is charged when the placement succeeds. The initial nine-unit limit includes support units; kingdom upgrades add **one space per level**, and each conquered rival kingdom adds two spaces. Movement is free and uses class-specific speed, not dragging.

| Unit          |       Cost | Base damage | Move speed | Role                                                                |
| ------------- | ---------: | ----------: | ---------: | ------------------------------------------------------------------- |
| Lumberjack 4  |  60 Energy |   4 (melee) |         85 | Cuts trees for physical XP, paying Energy per slice                 |
| Rapid 3       |  50 Energy |           3 |        120 | Fast shooter                                                        |
| Balanced 5    |  60 Energy |           5 |         85 | Flexible shooter                                                    |
| Heavy 7       |  90 Energy |           8 |         50 | Durable; ignores 75% of armour                                      |
| Collector 8   | 120 Energy |           0 |        175 | Collects/heals within 232.5; heals nearby allies 1% every 2 seconds |
| Healer 6      | 250 Energy |           0 |         75 | Heals allies 5% and kingdom 2% every 3 seconds, within 180          |
| Ice Blaster 4 | 200 Energy |           2 |         65 | Short-range snow burst every 3.5 seconds; 85-radius frost field     |

Shooters have slim grey rectangular barrels, matching their bullet diameter, drawn beneath opaque hulls so the digit stays visible. Barrels smoothly turn toward targets; bullets originate at the displayed muzzle. Towers gently bob when moving. The model supports multiple barrels for future upgrades. Ice fields last four seconds, slow enemies by 50% and deal 1.5 damage per second. Support healing uses maximum HP, cannot revive units and excludes the healer itself.

Towers have HP and can be destroyed. On combat death, a tower emits a small 90-radius explosion that damages nearby enemies but not friendly towers or the kingdom. Flat damage is `clamp(round(purchase cost × 0.06), 3, 18)`: Rapid 3, Balanced 4, Heavy 5, Ice Blaster 12, Collector 7, Healer 15. Slotted damage bonuses do not increase it. Each tower explodes once, and explosion kills use the normal reward/drop rules. Collectors and Healers do not attack. Moving towers navigate static obstacles and placed walls; units do not physically block one another. Initial movement and firing values are configured in `src/data/campaign.ts`.

## Start with the package

The starting bag is empty. A **starter package sits to the left of the kingdom**, close to your free Balanced 5. Select your tower, click the package location and let it walk close enough to break it open.

The package contains **ten number tiles**, all from **1–7** (one of each plus three random extras), **four + symbols**, **one − symbol** and **40 XP**. Addition and subtraction are available immediately. **Multiplication and division** are unlocked together by one discovery. Exponents require their own discovery, even when the symbol tile is owned. Calculator splitting is available from the start. Every full expedition restart starts with a new package. A wave retry restores the package/loot state captured at that wave’s start.

## Physical loot and experience

Ordinary enemy kills leave physical experience with reduced drop odds. Each kill independently rolls:

- **Two 50% XP-drop rolls** initially; additional rolls unlock at higher loot levels, up to five. Each bob is worth **1, 2 or 5 XP** initially (60% / 30% / 10%), with a higher minimum at later levels.
- **4%** chance of a physical random number tile.
- **0.5%** chance of a **+ or −** tile.
- From **wave 20**, a separate **0.01%** chance of a **× or ÷** tile (equally likely), even if the research is still locked. Enemy kills never drop ^.

Neither is granted until a living tower is in collection range. Move a tower to the item, or use a Collector to gather a larger area. Loot does not disappear on a timer. Enemy and supply-box numbers are **1–5 on 98% of number rolls**, with **2% yielding 6–10**, at every wave. Numbers above 10 are reserved for the shop (or player calculations). Stronger roles still improve XP yields, without increasing number quality. Ordinary enemy Energy rewards are reduced by approximately **10%**, rounded to whole Energy.

Experience is a **shared spendable currency**, not automatic per-tower levelling. Energy rewards still arrive on kills; Research Points still arrive on wave completion. The HUD shows all currencies separately.

Open **Experience shop** for **number lootboxes**, replacing direct number purchases. Each purchase immediately grants one uniformly random number and may also grant one random symbol. Bonus symbols can be **+, −, ×, ÷ or ^**, regardless of research; research is still required to equip locked operators.

| Box | Number range | XP price | Extra symbol chance |
| --- | ------------ | -------: | ------------------: |
| T1  | 1–5          |       15 |                0.4% |
| T2  | 6–10         |       35 |                0.6% |
| T3  | 11–15        |       65 |                0.8% |
| T4  | 16–20        |      100 |                1.0% |

**Tile economy** reduces each box price by 1 XP per rank (minimum 1). Individual symbols remain available: **+ 15 XP**, **− 20 XP**, **×/÷ 150 XP**, **^ 300 XP**. Purchases show odds and display their result immediately, with a 0.2-second cooldown. Numbers above 20 can be created using the calculator.

When a tower is destroyed, **all equipped tiles** scatter as separate ground items, including duplicate numbers. They have a brief 0.35-second landing delay before collection. Nothing is lost to a random death-drop roll. Shots already in flight can still land after the shooter dies.

Nearby uncollected XP bobs merge after **five simulation seconds**, within a **110-unit** area. Merged bobs use **3, 5, 7, 10, 15, 25, 30 or 50 XP** denominations; larger totals split into multiple bobs, and 1–2 XP remainders stay intact. No XP is lost or created. Bigger bobs have larger artwork, and distant loot stays where it dropped.

The Experience shop shows an **available inventory panel beside the merchandise**, listing bag tile counts and Surge ownership. Equipped/calculator/safe tiles are reserved separately. Lootbox and symbol purchases are immediate, with a **spinner and 0.2-second shared cooldown**; they no longer open confirmation prompts. Costs and results update after purchase. Other upgrade confirmations remain.

## Modify stats: damage only

Select a shooter and press **Modify stats**. The animated page currently contains **Damage** only:

**[number] [symbol] [number] → damage addition**

Drag number/symbol tiles from the inventory onto matching slots. Tiles stay in those slots when you close and reopen the page. Drag a slotted tile down into the inventory area to return it. You can also click a slot and then a tile, and use the small return button to return a tile; these are keyboard-friendly alternatives.

Tiles are **reserved while slotted, not consumed**. Equal operands require two owned copies. Slot swaps and returns do not duplicate tiles. Incomplete grids leave the result empty and give no bonus. Invalid/negative/over-limit expressions also give no bonus and explain the problem, while retaining the tiles so you can rearrange them.

For +, −, × and ^, a valid result **adds to raw base damage**. For example, a Balanced 5 with `2 + 3 = 5` deals **5 base + 5 addition = 10**, rather than replacing base damage. On projectile shooters, **A ÷ N** instead fires **N bullets** whose **total damage is base damage + A**. The first digit must fit the damage-input cap. Each bullet deals `(base + A) / N` before armour. Bullets spread across enemies in range or all focus the sole target. Fractional packets retain their exact total instead of rounding up to one damage. Ice and melee units retain the arithmetic division addition.

With **Subzero subtraction** researched, valid minus equations also apply **15% movement slow per hit for four seconds**, stacking to **75% reduction**. New hits refresh the duration. Slow effects on bullets survive the shooter's death. Ice and minus use the stronger reduction, rather than multiplying past the cap.

Attack rate, movement and range are not changed by this grid. Number tiles remain integers 1–50; expression results can include fractions if valid. Safe parsing never executes player code.

## Kingdom and global upgrades

**Click the kingdom** to see its health and upgrades. The old per-tower Power upgrade and specialisation pages have been replaced by kingdom-wide progression.

**Increase damage input** starts at **20**, then increases by **10 per upgrade** (20 → 30 → 40 → 50…). This raises the maximum permitted equation addition for **all existing and future shooters**. It does not directly add 10 damage to every tower. A previously over-limit slotted equation activates as soon as the upgraded limit allows it. Upgrade cost is 100 Energy initially, then +100 Energy per level. Upgrades reset on a fresh expedition.

**Tower limit** upgrades add **2 unit spaces** each (9 → 11 → 13…), costing 150 Energy initially and +150 per additional upgrade. They apply immediately and reset with the expedition.

The kingdom has a **200-radius inner aura** and a **400-radius outer aura**. At wave completion it heals living towers by **15% max HP** inside, or **11.25%** in the outer area (75% strength). Towers beyond 400 receive no kingdom wave healing. Selecting the kingdom displays both rings. Damage-input upgrades apply globally.

## Discoveries and calculator

**Discoveries** opens a connected research map. Drag to pan; the mouse wheel zooms around the cursor instead of scrolling vertically. The + / − buttons also zoom (25%–200%). Selecting a node shows its prerequisites, cost and effect. Stage I discoveries cost **1–2 RP**, stage II **2–3 RP**, and each further stage adds one to that range. Repeated discovery names use **Roman numerals**. Repeatable branches extend as you purchase tiers:

- **Multiplication and division → Exponents → Applied mathematics** (repeatable +1 damage-input cap).
- **Multiplication and division → Subzero subtraction → Precise calculation** (repeatable calculator cost reduction). Calculator splitting is a default ability, not a purchased discovery.
- **Experience echoes** adds a separate 10% kill roll for an extra physical 1-XP bob; branches into **Tile economy** (−1 number-shop XP cost per tier) and **Collector windfall** (initial 2% chance to collect +3 XP per bob).
- **Stronger allies** gives each connected group of three nearby towers +1 base damage and +0.1 shots/second. A grey-yellow aura indicates the formation; links reach 135 units. Repeatable formation research strengthens the bonus.
- **Healing Paradise** gives all existing and future towers **+10 maximum HP**, adding 10 current HP to living towers when researched. Its **Safe and sound I–IV** branch boosts every healing amount by **2% / 4% / 6% / 8%** in total (multipliers 1.02–1.08). Its other branch unlocks the **400 / 600 / 800 HP wall tiers**. Wall HP uses these tiers, without flat +10 HP bonuses.

**Calculator** creates owned number tiles independently of tower damage grids. Drag tiles from the inventory into matching slots, drag number slots onto each other to swap, or drag slotted tiles down into the inventory to return them. Clicking tiles and using × remain available. The merge/split action has adjacent **Energy cost / owned** and **XP cost / owned** counters. Merge two numbers with an unlocked symbol into a whole-number tile from 1–50. Inputs are consumed, while the symbol stays reserved and reusable. Energy and XP costs increase with operand/result values and operation tier; the preview shows both prices before confirmation. Incomplete, invalid or unaffordable calculations consume nothing.

Available by default, **Divide a digit** split mode consumes one tile and uses a minus symbol with a selected subtraction value: **7 − 3 produces 4 and 3**, **14 − 2 produces 12 and 2**. Both outputs must be positive. The minus symbol remains reusable. Return reserved tiles using their × buttons; calculator slots are included in the wave-start snapshot and restored on a wave retry.

Pages expand smoothly from their opening control over a darkened background, including when switching previews. Reduced-motion preferences are respected. Stats use distinct colours: red damage, gold experience, mint Energy, purple Research Points and blue range/speed.

## Enemies and endless waves

**Ranged enemies** first hunt the nearest living **Collector or Healer** when it is closer than the kingdom, even without being provoked. Melee enemies no longer pursue distant support units automatically; they engage nearby units at contact distance or retaliate against attackers. Territorial guards retain their defense boundary. Otherwise they head for the kingdom, subject to the existing attacker rule. A projectile hit records its attacker. An enemy switches towards a living tower that actually hit it **only when that tower is closer than the kingdom**; it checks distances again as positions change. Ordinary shooters still need to provoke an enemy to draw it away from the kingdom.

At the kingdom, an enemy **stays alive and repeatedly attacks** on its cooldown. Each kingdom hit is deliberately smaller than its tower attack. Defenders must kill it; reaching the kingdom no longer makes it disappear or automatically completes its wave. Nearby Herald/Crown auras still buff enemies. Bosses retain charging, area strikes and aura roles, with distinct health bars.

Enemy base HP has been increased by **10% over the previous balance** (after its earlier 30% reduction), and each wave has **25% fewer enemies** than its previous population formula (rounded to the nearest enemy). Waves **1–4 contain only Marauders and weaker Raiders**; Hex Spitters arrive at wave 5, armoured units at 7, heralds at 8 and brutes at 9. **T1 covers waves 1–10**, T2 covers 11–20, up to **T10 at wave 91 onward**. Each tier adds 25% of base HP, damage and armour; movement increases 5%, range 2.5%, and attack frequency 3% per tier. Tier stats cap at T10 while population, spawn pressure and boss mixtures continue the endless progression. Bosses now move slowly (base speeds 9–13) with only a modest 15% movement surge during their signalled ability.

**Half of each wave**, rounded down, arrives in coordinated squads of 2–4, interleaved with solitary arrivals. Squads share an approach direction and pace: tanks lead, ranged units follow behind, all-melee packs travel together, and wave bosses have AOE Mage escorts. Retaliating against a nearby tower can break formation. Squad composition preserves the wave population.

**Enemy codex** opens a two-page book with enemy descriptions, health, damage, range, speed, armour and attack interval. Turn pages and select T1–T10 to inspect the exact scaled stats. **Hover an enemy** on the map for a compact live HP/damage/range card. Each wave opens with a central fading **“Wave X: …”** title; boss waves add a red **BOSS INCOMING** warning.

Waves auto-start after a **30-second interval** once the previous wave is cleared. **Start level now** skips the remaining wait. Use **Pause** whenever needed; there is no automatic fifth-wave pause. Health, count and enemy mixtures scale over the endless expedition; bosses first appear at **wave 10**, then **15, 20, 25…**, rotating three boss types with multiple bosses later. Waves 1–9 contain no bosses. Each boss guarantees five physical XP pickups worth `20 + 2 × level` each (**200 total XP at wave 10**), **three low-number tiles**. Symbols now use the same 0.5% basic / wave-20 0.01% advanced rolls instead of guaranteed boss symbols. Move towers to collect them; advanced symbols still require their discoveries.

**Numerical Surge** must first be **unlocked for 200 XP** in the Experience shop, once per expedition. The unlock survives wave retries and resets on a full expedition restart. Its reusable button is below the Digit shop, with its description: all shooters fire **1.8× faster for six simulation seconds**, with a **25-second cooldown**. Collectors and Healers receive no firing benefit.

## Lumberjacks, forests and conquest

The **Lumberjack** costs **60 Energy**, has **190 HP**, and deals **4 melee damage** once per second in a **90° forward cone** within 46 units plus the victim’s collision radius. Its axe swings left to right with a rotating tip. Rear and distant enemies are spared. Click a tree to assign a clear approach position. When no enemy is in melee range, it automatically cuts a nearby tree. Trees have **30 HP**; each slice deals 4 damage and costs **4 Energy**. The final slice leaves **2–4 physical XP** at the stump. With less than 4 Energy, it stops cutting and continues fighting enemies. Felled trees stop blocking routes and regenerate after **120 simulation seconds**, waiting if a unit or wall occupies the trunk. The forest and research bonuses reset with the expedition.

Two rival kingdoms stand at **(−500, −300)** in the northwest and **(3700, 2700)** in the southeast. Each has **2,620 HP** and **17 defenders: 3 ranged (2 Archers and 1 Mage), 7 armoured tanks, 5 strong melee Sentinels and 2 elite bosses**. Standard defenders have 3× base health with T3 offensive stats; bosses have 10× base health and T5 offensive stats (roughly 4,770 / 8,860 HP). The kingdom and all defenders reduce physical tower damage by **50%**, after armour. This applies to shots, ricochets, melee, tower death bursts and kingdom bombs. Ice Blaster hits and lingering frost are magical and bypass that resistance. They are not targeted by normal enemies. Guard bosses are territorial defenders, so their presence does not announce a wave boss at the start of the game. Attacking a defender or its kingdom alerts nearby guards to pursue the attacking allies within their **240-radius territory**; they return to their posts when the attacker leaves it. Archers carry tiny bows and fire visible arrows; mages fire visible splash-damage orbs. Ranged damage lands when the projectile arrives, and enemies gently wobble as they move. Click a rival kingdom with a selected tower to approach within attack range, or move a group nearby. Send allies there to destroy the kingdom; conquest pays **3 Research Points, 150 XP and +2 tower capacity**, exactly once. Surviving defenders disperse. Remote guards and kingdoms do not block wave completion. A wave retry restores the outpost state recorded at the wave start; conquests reset on a full expedition restart.

## Kingdom defenses and wave lootboxes

**Automated launcher** costs **1000 Energy** to install. Every eight simulation seconds it targets the enemy furthest from the kingdom and throws a bomb at that location. After 0.9 seconds it explodes within **125 radius**, dealing **28 damage** to all enemies there. The second upgrade costs **5000 Energy** and adds another bomb targeting the closest enemy. Bombs do not home after launch; blast kills use the normal reward rules. Both launchers reset with the expedition.

**Ricochet rounds** cost **500 Energy**, then **2500 Energy**. Rank I adds one bounce at **25%** of the original projectile damage. Rank II reaches two distinct additional enemies, each at **50%** of original damage. Each jump chooses the closest unhit enemy within **four tower widths (224 units)**; armour still applies. Ice bursts and melee attacks do not ricochet.

**Walls** are purchased from the kingdom: one horizontal line of three blocks with a shared **200 HP** pool for **100 Energy**, with no price escalation. Choose a tier, press Place wall, rotate using the **0–359° slider** or ±15° buttons, and click clear ground. The placement ghost shows green/red validity; Energy is charged only on successful placement. **Cancel wall** or Escape exits without charging. Walls cannot overlap units, loot, the kingdom or other obstacles.

Enemies attack walls blocking their planned route and continue once the wall falls. Friendly towers replan around newly placed walls, and paths reopen when walls are destroyed. **Healing Paradise → Reinforced walls → Steel walls → Citadel walls** research unlocks **400 / 600 / 800 HP** versions for **175 / 250 / 350 Energy** each. Existing walls retain their original health. Wave-start walls return on retry; walls reset on a full expedition restart.

Each wave start independently has a **25% chance** to spawn a blue **supply lootbox** at a random reachable clear location. The roll happens once for manual and automatic starts. A distinct **supply-drop banner** announces every successful drop with its map coordinates and stays visible for ten seconds, independently of other status messages. Move a tower into collection range to open it. Level 1 boxes contain **3 numbers, 1 symbol and 13 XP**, less than the starter package. Number and symbol counts and XP increase with wave level (up to 20 numbers and 8 symbols). Symbols are selected only from discoveries already unlocked when the box spawns. Unopened boxes stay on the ground. Retrying restores the wave-start loot state, including any supply box generated for that wave.

## Restart expedition, failure and resurrect

The resource bar combines Base HP, Energy, Experience, Research Points and bag totals with Calculator, Experience shop, Discoveries, Inventory and Enemy codex. Start/Pause, speed and Resurrect sit in the map-controls bar. A message log below the latest status retains the last 40 messages. Panels maximise/minimise with animated transitions; the Digit shop and message log also animate their collapse/expansion. Reduced-motion preferences are respected.

- **Restart expedition**, in red immediately after zoom +, starts a completely new run. It resets battle currencies, towers, upgrades and loot; deposited safe inventory remains.
- **Resurrect** retries the current wave, restoring the tower formation, positions, HP, equipped tiles, calculator slots, kingdom, walls, trees, outposts and loot to their wave-start state. The wave starts over with no wave enemies spawned yet and **stays paused until Resume**. Kingdom destruction or loss of all towers opens the retry screen.
- **Progress retained on retry:** keep **25% of unspent resource gains** above the wave-start balance, after permanent upgrade costs, rounded down separately for Energy, XP and RP. Keep **10% of net gained tiles**, rounded down, with **0–5 tiles per retry**; the retained tiles are chosen randomly from net additions across bag, slots and storage. Moving owned tiles between these locations does not count as earning more tiles.
- **Purchased research and global upgrades stay unlocked and paid for.** Kingdom damage input, tower capacity, launcher, ricochet, Surge and discoveries persist. Their Energy/XP/RP costs are deducted from the original balance before calculating retained gains, so purchases never refund their currency. The restored tower setup receives the retained global upgrades. Retained gains become the new starting balance for another attempt at the same wave.

For example, start with 1,000 Energy, gain 400 and buy a 100-Energy kingdom upgrade. Retry with the upgrade and **1,000 Energy**: 900 original Energy remaining + 25% of 400. Earning 49 additional tiles retains four; earning 50 or more retains at most five. Towers purchased during the attempt are rolled back with the formation; the retained-upgrade rule applies to permanent upgrades.

A complete expedition restart still begins with **240 Energy**, zero XP/RP and a new package. Wave snapshots live in the current tab and are not saved across reloads.

**Inventory** lets you click bag tiles to deposit them in safe storage at any time during a living run. Return slotted tiles to the bag first. Deposits persist for full expedition restarts. Wave retries restore the snapshot’s storage and tile locations before adding retained tile gains, preventing duplicate copies of deposited tiles. Newly deposited tiles unlock at the **next completed fifth level**. Withdraw unlocked tiles individually or all together **only during the break after levels 5, 10, 15…**; starting the next wave closes the window. Deposits made during a withdrawal window wait for the following fifth-level completion. After a full expedition restart, withdrawals wait until the new run reaches level 5; a wave retry keeps the same wave number. Existing saved tiles remain compatible.

Safe inventory and best level use this browser's local storage. If storage is unavailable, the game reports the limitation and retains safe supplies only across scene restarts in the current tab. In-progress battles are not saved. Existing browser saves load safely; old 0 tiles become 1 and old 80/120/160 tiles become 50.

## Code and validation

- `src/data/balance.ts`: large world, kingdom and deterministic tree/rock obstacle layout.
- `src/data/campaign.ts`: classes, movement/collection radii, enemy roles, endless waves, loot odds, prices and global upgrade costs.
- `src/systems/NavigationSystem.ts`: collision-aware A* routes, safe smoothing and route following.
- `src/systems/LootSystem.ts`: physical XP drops, five-second local XP merging, restricted number/symbol drops and starter package.
- `src/systems/GameSession.ts`: ownership, slotted grids, purchases, global upgrades, collection and one-time recovery.
- `src/systems/CombatSystem.ts`: provoked targeting, muzzle projectiles, frost fields and tower destruction.
- `src/systems/FrontierSystem.ts`: regenerating trees, Lumberjack harvesting, guarded kingdoms and one-time conquest rewards.
- `src/systems/SupportSystem.ts`: timed healing, kingdom wave healing and formation buffs.
- `src/systems/ResearchSystem.ts`: connected prerequisites and extending repeatable branches.
- `src/systems/CalculatorSystem.ts`: atomic tile merging/splitting and scaled costs.
- `src/ui/`: compact tower menu, draggable tiles, kingdom preview, XP shop, inventory and controls.
- `src/scenes/BattleScene.ts`: camera pan/zoom, ambience, loot/forest rendering and wave-retry fades.

Simulation uses fixed 60 Hz steps and caps large catch-up stalls. Tests cover A* segment safety, routes around the kingdom, viable opening defence at 30/60/144 Hz, independent drop rolls, collection ranges, package contents, reserved tile ownership, additive damage, kingdom-wide caps, provoked targeting, recurring base damage, shop costs, persistence and recovery.

## GitHub Pages

Relative assets support `/game-dev/`. To publish or update:

1. Select **Settings → Pages → Source → GitHub Actions**.
2. Open **Actions → Validate and publish Digit Frontier → Run workflow** on `main`.
3. Open the successful deployment's URL.

Pushing code does not publish the website automatically. Known limits: a finite large map, initial endless-game balance, static-obstacle navigation rather than unit-to-unit collision, no sound or native desktop package, no account/cloud save. Phaser's large chunk triggers Vite's size advisory; builds remain valid.
