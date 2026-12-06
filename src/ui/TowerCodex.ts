import {
  CLASSES,
  DAMAGE_CAPS,
  attackSpeedLabel,
  type DigitClass,
} from "../data/campaign";
import { button, el, stat } from "./elements";
import { towerPortrait } from "./UnitArt";
export function towerCodex(container: HTMLElement) {
  const kinds = Object.keys(CLASSES) as DigitClass[],
    pageSize = matchMedia("(max-width:600px)").matches ? 1 : 2;
  let page = 0;
  const book = el("section", "enemy-codex-book");
  book.setAttribute("aria-label", "Tower codex book");
  const nav = el("nav", "codex-navigation"),
    counter = el("span");
  const prev = button("← Previous page", () => {
      page--;
      render();
    }),
    next = button("Next page →", () => {
      page++;
      render();
    });
  nav.append(prev, counter, next);
  container.append(book, nav);
  function render() {
    book.replaceChildren();
    for (const kind of kinds.slice(
      page * pageSize,
      page * pageSize + pageSize,
    )) {
      const c = CLASSES[kind],
        leaf = el("article", "codex-leaf"),
        stats = el("div", "codex-stats");
      const archetype =
        kind === "collector"
          ? "Loot support"
          : kind === "healer"
            ? "Healing support"
            : kind === "lumberjack"
              ? "Melee harvester"
              : kind === "ice"
                ? "Magic control"
                : "Ranged shooter";
      leaf.append(
        el("small", "codex-index", `ARCHETYPE · ${archetype}`),
        towerPortrait(kind),
        el("h3", "", `${c.name} ${c.numeral}`),
        el("p", "", c.description),
      );
      stats.append(
        stat("base", "Health", String(c.health)),
        stat("damage", "Base damage", String(c.damage)),
        stat("damage", "Damage cap", String(DAMAGE_CAPS[kind])),
        stat(
          "speed",
          "Attack speed",
          ["collector", "healer"].includes(kind)
            ? "—"
            : attackSpeedLabel(c.interval),
        ),
        stat("range", "Range", String(c.range)),
        stat("speed", "Movement", String(c.speed)),
      );
      leaf.append(stats, el("small", "", `Purchase: ${c.cost} Energy`));
      book.append(leaf);
    }
    prev.disabled = page === 0;
    next.disabled = page >= Math.ceil(kinds.length / pageSize) - 1;
    counter.textContent = `${page + 1} / ${Math.ceil(kinds.length / pageSize)}`;
  }
  render();
}
