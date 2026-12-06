# Digit Frontier

An endless browser tower-defense game built with TypeScript, Phaser and Vite. Defend the kingdom with polygonal digit towers, collect physical loot, and use owned tiles to modify attacks or create new numbers.

## Run locally

```sh
npm ci
npm test
npm run dev
```

Open the URL printed by Vite. `npm run build` checks TypeScript and generates `dist`; `npm run preview` serves that build. In the cloud workspace, `npm ci --cache /workspace/.npm-cache` can use the workspace cache. No secrets or external services are required.

## Publish on GitHub Pages

Pushes to `main` run validation. To publish the live game, open **GitHub → Actions → Validate and publish Digit Frontier → Run workflow → main**. Publishing is a separate manual workflow action. Pages must use GitHub Actions as its source.

## Battlefield and controls

The **6,400 × 4,800** world has four times the original area. The kingdom remains centered, surrounded by the original starting clearing; the expanded frontier contains forest, rocks, irregular ponds and a curved river. These are movement obstacles, with smaller collision footprints than their artwork.

- Click a tower to select it, then click ground to move. Routes avoid obstacles; clicking an obstacle chooses a reachable spot beside it. Towers cannot be dragged.
- Tower overviews are compact: attackers show Damage and Move speed, Collectors show collection radius and movement, and Healers show their healing radius/rates and movement. Attacking towers also show their equipped tiles. Hover an enemy for HP, damage, range and squad/resistance information.
- The right sidebar’s **Hover to see stats** checkbox disables both tower and enemy hover previews. This preference persists in the browser; clicking a tower always opens its overview.
- Right-click towers or right-drag a selection box to command a group without opening previews.
- Drag the map to pan, scroll to zoom, or use **− / + / Recenter kingdom**. Hold **Ctrl** while placing towers to repeat a purchase; release Ctrl to stop.
- **Pause** stops simulation. Speed cycles **1× / 2× / 4× / 8×**. Effects, bottle duration, movement and waves use simulation time.

The left Digit shop shows tower artwork, free spaces and deployed/maximum counts. Its separate collapse button hides the tower list. The ability card remains below it. The right sidebar stacks Base HP, Energy, Experience, Research Points and bag totals, followed by Calculator, Experience shop, Discoveries, Inventory and both codices.

The desktop battlefield leaves space below the map and is capped at 760 pixels high. The game and dialogs fit the viewport. Inventory lists can scroll; the research map supports pan/zoom within its page. Panels expand/minimise with animation; selected slots/items use a bright contrasting outline. Reduced-motion preferences are respected.

## Allied towers

| Tower         | Energy | Base damage | Damage cap |  HP | Movement | Role                                           |
| ------------- | -----: | ----------: | ---------: | --: | -------: | ---------------------------------------------- |
| Lumberjack 4  |     60 |           4 |         25 | 190 |      115 | Short forward melee cleave; cuts trees         |
| Balanced 5    |     60 |           5 |         40 | 190 |       85 | General ranged attacker                        |
| Rapid 3       |     50 |           3 |         20 | 140 |      120 | Very fast fire; fast movement                  |
| Heavy 7       |     90 |           8 |         60 | 300 |       50 | Durable; pierces 75% of armour                 |
| Collector 8   |    120 |           0 |          — | 170 |      175 | Pickup radius 232.5; nearby healing            |
| Healer 6      |    250 |           0 |          — | 180 |       75 | Heals allies and kingdom                       |
| Ice Blaster 4 |    200 |           2 |         30 | 210 |       65 | Magical frost; range 165; one burst every 2.4s |

Attack-speed stats display **Very slow / Slow / Moderate / Fast / Very fast**, derived from firing interval. Tower and enemy codices use their actual unit artwork and list an **archetype** classification.

Shooters have slim grey barrels under their hulls, matching bullet width and smoothly turning toward targets. Lumberjacks animate their axe sweep; moving units gently bob. Towers explode on death, dealing a small 90-radius physical burst of `clamp(round(cost × 0.06), 3, 18)`. All three equipped tiles scatter on the floor, with a 0.35-second landing delay.

The nine-unit starting limit includes support units. Each kingdom capacity upgrade adds **one space**, with costs increasing by 150 Energy per level. Conquering a stronghold adds two spaces.

### Full stats, damage caps and equipped tiles

**Modify stats** is available on every tower, including supports. It opens an **All stats** tab with the unit’s current active attributes and special effects. Zero/inactive perks are omitted; Damage is always shown, including 0 for supports. Attack speed and damage cap appear here rather than in the overview. Attacking towers have a separate **Damage tiles** tab so the stat table and equation editor both fit without an outer page scroll.

Tower modification remains a three-slot **number · symbol · number** grid. Tiles are reserved while slotted and can be returned by dragging them into the bag. Valid non-negative results add to the tower's base damage, **clamped to that tower's cap**. Exceeding the cap uses the maximum bonus instead of disabling the expression. For example, a Balanced tower with cap 40 and `50 × 50` deals **5 + 40** damage.

Division splits the volley into the right digit's number of projectiles. Their combined damage is **base damage + min(first digit, tower cap)**; projectiles share targets or focus one enemy. Multiplication and division require the same discovery. Subtraction-slow research makes **x − n add n% slow per hit for four seconds**, stacking to **5 × n%** (95% absolute cap, refreshed on hit). Damage still uses the subtracted result. Ice slow is separate.

Kingdom damage-cap upgrades add 10 to every class's individual cap. Applied mathematics adds two per rank, up to five ranks. Collector and Healer do not gain attacks from tiles.

### Healing and lumberjacks

Collector heals surrounding allies **1% max HP every two seconds**. Healer restores **5%** to nearby towers and **2%** to the kingdom every three seconds. Their support pulses do not heal themselves or revive units. All living allied towers also regenerate **0.5 HP/sec** by default, boosted by healing research. Enemies and the kingdom do not regenerate.

Kingdom end-wave healing starts **locked**. Five upgrades cost **500 / 2,000 / 5,000 / 12,000 / 25,000 Energy** and heal **6 / 12 / 18 / 24 / 30% max HP**. Inner radius is 200; outer radius is 400 with 75% effect strength. Healing research can improve lower ranks, while the final amount stays capped at 30% inside / 22.5% outside.

Lumberjack attacks use a 90-degree forward cone within 46 units plus enemy radius. Trees have 30 HP; every 4-damage slice costs 4 Energy. A felled tree drops **2–4 XP** and regrows after 120 simulation seconds, waiting for units/walls to clear its trunk.

## Economy and ground loot

**XP gains and XP prices are doubled** into a whole-number currency scale, including calculator costs and number-box discounts. XP balances, pickups, receipts and retry gains round to the nearest whole number. Energy gains are **10% higher** across kills, wave rewards and salvage; costs and starting funds stay unchanged. Fractional Energy remains supported. Starting Energy remains 240; fresh bags start empty. Move a tower into pickup range to collect floor loot; Collector covers a larger area. Loot does not expire.

The starter package left of the kingdom contains **ten numbers in 1–7, four +, one − and 40 XP**. Each wave independently has a 25% chance of dropping an additional supply box at a reachable location. Supply contents grow with the wave, use unlocked symbols, and keep number tiles at 10 or below. A banner and message log announce the location. Small 48%-opacity arrows indicate starter/supply boxes, including boxes beyond the camera view. Disable **Supply box pointers** in the sidebar; the preference survives reloads.

Ordinary kills initially make two **50% XP-drop rolls**, rising to five rolls at higher loot levels. Initial bob values are **1 / 2 / 5 XP**, with higher values for stronger enemies. Experience echoes adds a separate 10% roll for an extra 1-XP bob. Collector windfall can add 3 XP to a pickup.

Nearby XP bobs uncollected for five seconds merge within 110 units, preserving their exact total. Denominations include **3, 5, 7, 10, 15, 25, 30, 50, 100, 200 and 300**. Whole-number remainders remain intact; totals above 300 split into multiple bobs. A 300-XP bob has visibly larger artwork.

Enemy tile rolls are slightly more generous:

- **0.4%** number tile. Of these, 98% are 1–5 and 2% are 6–10.
- **0.05%** +/− symbol, split equally.
- From **wave 20**, an independent **0.001%** ×/÷ symbol roll. Enemy kills do not drop exponents.

Bosses guarantee five large XP bobs, three low-number tiles and **1–2 physical Research Point gems**. Ordinary enemies have a **0.02% gem roll**: lower tiers award one on a hit, stronger enemies may award two, and a single enemy never drops more than two RP. Gems require collection. Completing waves **5, 10, 15… guarantees 1 automatic RP**, once per milestone per expedition, retained across retries without re-awarding. Stronghold and camp completion rewards remain separate.

### Experience shop

Purchases are immediate and show a spinner with a **0.2-second shared cooldown**. An adjacent inventory lists available bag tiles. Three shop tabs keep the page compact.

| Number box | Number range | XP cost | Bonus symbol chance |
| ---------- | ------------ | ------: | ------------------: |
| T1         | 1–5          |      70 |                0.4% |
| T2         | 6–10         |     200 |                0.6% |
| T3         | 11–15        |     560 |                0.8% |
| T4         | 16–20        |   1,240 |                  1% |

| Symbol pack | Count | XP cost |   +/− |    ×/÷ | Exponent |
| ----------- | ----: | ------: | ----: | -----: | -------: |
| Beginner    |     3 |     200 | 99.8% |   0.2% |       0% |
| Advanced    |     3 |     800 |   75% | 24.92% |    0.08% |
| Elite       |     3 |   2,000 |   25% |    50% |      25% |

Each symbol rolls independently; choices within +/− or ×/÷ are equally likely. Owning a locked symbol does not unlock its research. Separate direct symbol sales are removed.

**Supplies & RP** sells:

- **Energy Bottle: 500 XP.** All new Energy awards are multiplied by 1.1 for five active-game minutes. Pausing freezes the timer. Another bottle cannot be bought while one is active.
- **Research Point: 4,000 XP** for one RP.
- **Numerical Surge: 400 XP** to unlock a reusable 1.8× firing-rate ability lasting six seconds, with a 25-second cooldown.

### Calculator

The calculator has **five slots: number · symbol · number · symbol · number**. A shorter three-tile expression also works when both extra slots are empty. Standard operator precedence applies; for example, `2 + 3 × 4` produces 14. Drag/drop or click owned tiles into matching slots and return them to the inventory without consuming them.

Merging consumes the numbers and the displayed Energy/XP costs. Symbols stay reserved and reusable. Results must be whole positive numbers from 1–50. Split mode is available by default: `7 − 3` produces 4 and 3, consuming the original number and costs while preserving the minus symbol.

**Salvage tiles** consumes the number in its first slot for **2.2 Energy and 4 XP per value**: 1 yields 2.2 Energy and 4 XP, 7 yields 15.4 Energy and 28 XP. These are the final advertised salvage amounts; an active Energy Bottle also boosts its Energy yield. Invalid/incomplete/unaffordable actions leave ownership unchanged.

## Discoveries

Discoveries fills the page with a radial tree: mathematics, fortune, formations, healing and forestry radiate from a shared center. All five stage-one root discoveries cost **1 RP**. The page opens at the shared center; **Center** returns there and **Fit tree** shows all nodes. Wheel zooms and drag pans inside the map. Selecting a node displays its description and purchase action without an outer page scroll. Repeated ranks use Roman numerals.

| Branch              | Maximum rank | Effect                                             | Rank costs in RP  |
| ------------------- | -----------: | -------------------------------------------------- | ----------------- |
| Tile economy        |            V | −4 XP per number-box rank, maximum −20             | 2 / 3 / 5 / 7 / 9 |
| Collector windfall  |          III | 2 / 4 / 6% chance for +3 collected XP              | 3 / 6 / 10        |
| United front        |          III | Improves the base formation damage/fire-rate bonus | 3 / 6 / 10        |
| Applied mathematics |            V | +2 to every class damage cap per rank              | 2 / 3 / 5 / 7 / 9 |
| Precise calculation |            V | −2% calculator costs per rank, up to 10%           | 2 / 3 / 5 / 7 / 9 |

The original Stronger allies discovery grants each connected trio +1 base damage and +0.1 shots/s, with a grey-yellow aura. United front increases that per-trio effect by the same amounts per rank. Links reach 135 units.

Healing Paradise adds 10 max/current HP to living towers and benefits future towers. Safe and sound I–IV boosts healing by 2 / 4 / 6 / 8%. Its wall branch upgrades walls to **400 / 600 / 800 HP**, unlocking higher-cost purchases. Research immediately upgrades every living existing wall's current and maximum HP by the same difference, preserving damage already taken; destroyed walls are not revived.

Lumberjack research tracks successful purchases during the expedition (including lost towers, retained on retries): **3 purchases + 1 RP** unlocks Lumberjack blessing (+25% base max/current HP); **5 purchases + 2 RP** unlocks Seasoned axes (+2 base and tree damage); **10 purchases + 1 RP** unlocks Lumberjack mastery (tree XP 2–10, double chopping speed, ×1.5 damage against enemies and trees while the Lumberjack is below 30% health). Bonuses apply to existing and future Lumberjacks. Mastery does not double combat attack speed or Energy cost per slice.

## Enemy progression, strongholds and camps

Base enemy HP, damage, armour, movement and attack range are increased by **50%** over the preceding balance. T1 covers waves 1–10, T2 11–20, up to T10 from wave 91. Each tier multiplies those combat stats by another **1.5**. Attack intervals remain unchanged across tiers. The latest difficulty adjustment reduces ranged archetypes’ damage and range by **30%** while retaining their other stats. Non-ranged enemies receive **10% lower health, damage, armour, movement, range, attack rate and applicable aura/splash effects**; collision size and rewards stay unchanged. After these class adjustments, **all enemy movement is reduced by a further 20%**, including ranged enemies, guards, bosses and camp troops. All enemy health is reduced by a further **5%** (rounded to whole HP).

Waves 1–4 contain weak/balanced melee enemies. Ranged troops arrive at wave 5, armour at 7, heralds at 8 and brutes at 9. Wave populations remain 25% below the older population formula. Half the population arrives in squads: tanks ahead of ranged troops, melee packs, and bosses with AOE Mage escorts. Enemies spawn from varied distant positions across the expanded frontier instead of a fixed ring.

Wave bosses begin at **10**, then 15, 20, 25…; each of those first four boss waves has exactly **one boss**. Wave 30 introduces two bosses, rising to three from wave 45; territorial stronghold bosses do not announce an incoming wave. Each wave has a translucent center title and a red boss subtitle when appropriate. Waves auto-start after 30-second breaks; Pause is always available.

Two strongholds at **(−500, −300)** and **(3700, 2700)** each have 17 defenders: three ranged, seven tanks, five strong melee and two elite bosses. Guards wear knight armour, patrol their territory and scan for player towers. They rally to nearby intruders or attacks and return to their patrol area. Physical damage is reduced by 50%; magical frost bypasses that reduction. Normal enemies do not attack stronghold units. Conquest grants **3 RP, 150 XP and +2 tower spaces** once.

Each new wave has a **0.05% chance** to spawn a camp of five strong random troops. A camp either sends raiders toward the kingdom or defends its location. Defeating all five grants **1 RP and 200–300 XP**, once. Camps do not block normal wave completion. The roll and camp state are included in the wave checkpoint, preventing extra rolls on retries.

## Kingdom engineering and retries

Kingdom ricochet upgrades cost **500 / 2,500 / 7,500 Energy**. Ranks I–III bounce to **1 / 2 / 3 extra enemies** for **5 / 10 / 15%** of the original damage. Each jump picks the closest unhit enemy within 224 units. Ice bursts and melee do not ricochet.

Automated launchers cost 1,000 then 5,000 Energy. A bomb targets the furthest enemy every eight seconds; rank II also targets the closest enemy. Bombs use physical AOE damage. Walls cost 100 Energy at 200 HP, then 175 / 250 / 350 Energy for researched 400 / 600 / 800 HP versions. Rotate the three-block placement before clicking the map.

**Resurrect** retries the current wave, restoring its starting towers, positions, equipped/calculator tiles, health, walls, terrain and loot. It stays paused until Resume. Purchased research and global upgrades remain unlocked and paid; their spending is not refunded. Retain 25% of unspent resource gains and 10% of net gained tiles (maximum five). XP recovery rounds to the nearest whole number; Energy, RP and tile recovery retain their previous rounding-down rules. Moving owned tiles between slots/bag/storage does not count as a new gain. Retained gains become the next attempt's baseline.

Bought and guaranteed milestone RP remains secured, and an Energy Bottle's current timer does not rewind during a retry. Retained wall research applies to restored walls. Kingdom destruction or losing all towers opens a **compact defeat banner** with retry and safe-inventory actions, keeping the battlefield visible behind it.

**Restart expedition** resets battle resources, upgrades and the map, retaining safe inventory. Bag tiles can be deposited into safe storage, unlocking at the next completed fifth wave. Withdraw only during breaks after waves 5, 10, 15…; a retry restores the checkpoint's tile/storage state to prevent duplicate deposits. Safe tiles and best level use browser local storage. In-progress wave checkpoints live only in the current tab and are not saved across reloads.

## Validation

`npm test` covers economy awards, research bounds, ownership and calculator operations, combat and healing, tier scaling, physical loot/gems, XP merging, camps, formations, terrain/pathfinding, storage and retries. Browser checks exercise native map input, drag/drop, purchases, responsive panels, viewport fit and production assets under a Pages-style subdirectory.
