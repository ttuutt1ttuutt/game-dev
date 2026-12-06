import { ENEMIES, tierScale, type EnemyKind } from "../data/campaign";
import { Enemy } from "../entities/Enemy";
import { button, el, stat } from "./elements";
const descriptions: Record<EnemyKind, string> = {
  basic:
    "Balanced melee fighter. Marches toward the kingdom and retaliates against nearby attackers.",
  fast: "Weak but quick melee raider. Low health, rapid strikes.",
  armored:
    "Slow armoured fighter. Armour reduces incoming damage; Heavy towers pierce it.",
  spitter:
    "Ranged attacker. Fires visible projectiles and prioritises nearby support towers.",
  brute: "Heavy melee breaker with a powerful, slow strike.",
  buffer:
    "A war herald whose aura increases nearby enemies’ speed and damage. Heads for the kingdom.",
  archer:
    "Rival kingdom guard. Fires arrows and pursues attackers within its territory.",
  mage: "Rival kingdom guard. Magic projectiles damage nearby towers on impact.",
  sentinel:
    "Durable melee guard. Protects its kingdom and returns when attackers leave its territory.",
  fortress:
    "A rival kingdom with 17 defenders, including two elite bosses. Stronghold units resist 50% of physical damage; magical frost bypasses it. Conquest: 3 RP, 150 XP and two tower spaces.",
  boss: "A slow giant that signals a short charge. First bosses arrive at wave 10, then every fifth wave.",
  juggernaut:
    "A very slow armoured boss. Signals a powerful splash strike before attacking.",
  wraith:
    "A slow boss whose aura strengthens nearby enemies. Signals a short surge of movement.",
};
export function enemyCodex(container: HTMLElement, initialTier: number) {
  const kinds: EnemyKind[] = [
    "fast",
    "basic",
    "spitter",
    "armored",
    "brute",
    "buffer",
    "sentinel",
    "archer",
    "mage",
    "fortress",
    "boss",
    "juggernaut",
    "wraith",
  ];
  let page = 0,
    tier = initialTier;
  const toolbar = el("div", "codex-toolbar"),
    select = el("select");
  select.setAttribute("aria-label", "Enemy tier");
  for (let i = 1; i <= 10; i++) {
    const option = el(
      "option",
      "",
      `T${i} · waves ${(i - 1) * 10 + 1}–${i === 10 ? "∞" : i * 10}`,
    );
    option.value = String(i);
    select.append(option);
  }
  select.value = String(tier);
  toolbar.append(el("label", "", "Field guide · Tier "), select);
  const book = el("section", "enemy-codex-book");
  book.setAttribute("aria-label", "Enemy codex book");
  const nav = el("nav", "codex-navigation"),
    counter = el("span");
  const previous = button("← Previous page", () => {
      page--;
      render();
    }),
    next = button("Next page →", () => {
      page++;
      render();
    });
  nav.append(previous, counter, next);
  container.append(toolbar, book, nav);
  select.onchange = () => {
    tier = Number(select.value);
    render();
  };
  function render() {
    book.replaceChildren();
    for (let side = 0; side < 2; side++) {
      const kind = kinds[page * 2 + side],
        leaf = el("article", "codex-leaf");
      if (!kind) {
        leaf.append(
          el("h3", "", "The frontier continues…"),
          el(
            "p",
            "",
            "Observe your enemies. Adapt your formation. Protect the kingdom.",
          ),
        );
        book.append(leaf);
        continue;
      }
      const enemy = new Enemy(kind, undefined, tierScale(tier), tier),
        spec = enemy.spec;
      const sketch = el(
        "div",
        `codex-sketch ${spec.boss ? "codex-boss" : ""}`,
        spec.boss
          ? "♛"
          : kind === "fortress"
            ? "♜"
            : kind === "mage"
              ? "✧"
              : kind === "archer" || kind === "spitter"
                ? "➶"
                : "◆",
      );
      sketch.style.setProperty(
        "--enemy-ink",
        `#${spec.color.toString(16).padStart(6, "0")}`,
      );
      leaf.append(
        el(
          "small",
          "codex-index",
          `${spec.boss ? "BOSS · " : ""}T${tier} / ${String(page * 2 + side + 1).padStart(2, "0")}`,
        ),
        sketch,
        el("h3", "", spec.name),
        el("p", "", descriptions[kind]),
      );
      const stats = el("div", "codex-stats");
      stats.append(
        stat("base", "Health", String(Math.ceil(enemy.maxHealth))),
        stat("damage", "Damage", spec.damage.toFixed(1)),
        stat("range", "Attack range", spec.attackRange.toFixed(0)),
        stat("speed", "Move speed", spec.speed.toFixed(1)),
      );
      leaf.append(
        stats,
        el(
          "small",
          "",
          `Attack every ${spec.attackInterval.toFixed(2)}s · Armour ${spec.armor.toFixed(1)}`,
        ),
      );
      book.append(leaf);
    }
    previous.disabled = page === 0;
    next.disabled = page === Math.ceil(kinds.length / 2) - 1;
    counter.textContent = `${page + 1} / ${Math.ceil(kinds.length / 2)}`;
    if (!matchMedia("(prefers-reduced-motion: reduce)").matches)
      book.animate(
        [
          {
            opacity: 0.35,
            transform: "perspective(1200px) rotateY(-5deg) scale(.97)",
          },
          { opacity: 1, transform: "none" },
        ],
        { duration: 300, easing: "ease-out" },
      );
  }
  render();
}
