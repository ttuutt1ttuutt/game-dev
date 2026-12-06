import {
  CLASSES,
  ENEMIES,
  type DigitClass,
  type EnemyKind,
} from "../data/campaign";
import { el } from "./elements";
const hex = (n: number) => `#${n.toString(16).padStart(6, "0")}`;
const polygon = (n: number, r: number, cx = 50, cy = 48) =>
  Array.from(
    { length: n },
    (_, i) =>
      `${cx + Math.cos((i * Math.PI * 2) / n) * r},${cy + Math.sin((i * Math.PI * 2) / n) * r}`,
  ).join(" ");
export function towerPortrait(kind: DigitClass) {
  const c = CLASSES[kind],
    node = el("span", "unit-art");
  node.setAttribute("aria-label", `${c.name} tower`);
  const gun = ["collector", "healer", "lumberjack"].includes(kind)
    ? ""
    : '<rect x="50" y="45" width="39" height="5" fill="#818b8e"/>';
  const axe =
    kind === "lumberjack"
      ? '<path d="M65 48H85" stroke="#b29b77" stroke-width="4"/><path d="M94 48 81 39 81 57Z" fill="#c7d5d3"/>'
      : "";
  node.innerHTML = `<svg viewBox="0 0 100 100" role="img"><ellipse cx="51" cy="76" rx="29" ry="9" fill="#07181c" opacity=".5"/>${gun}<polygon points="${polygon(Number(c.numeral), 29)}" fill="#233e40" stroke="${hex(c.color)}" stroke-width="3"/>${axe}<text x="50" y="58" text-anchor="middle" fill="${hex(c.color)}" font-family="Arial" font-size="30" font-weight="bold">${c.numeral}</text></svg>`;
  return node;
}
export function enemyArchetype(kind: EnemyKind) {
  return ENEMIES[kind].boss
    ? "Boss"
    : kind === "fortress"
      ? "Stronghold"
      : kind === "armored" || kind === "brute" || kind === "sentinel"
        ? "Armoured melee"
        : kind === "mage"
          ? "AOE spellcaster"
          : ["archer", "spitter"].includes(kind)
            ? "Ranged attacker"
            : kind === "buffer"
              ? "Aura support"
              : kind === "fast"
                ? "Melee skirmisher"
                : "Melee fighter";
}
export function enemyPortrait(kind: EnemyKind, armored = false) {
  const c = ENEMIES[kind],
    node = el("span", "unit-art enemy-art");
  node.setAttribute("aria-label", `${c.name} appearance`);
  const color = hex(c.color);
  let body =
    kind === "fast"
      ? `<path d="M50 20 22 76 78 76Z" fill="${color}"/>`
      : kind === "fortress"
        ? `<path d="M20 75V33h11V20h10v13h18V20h10v13h11v42Z" fill="${color}"/><path d="M43 75V52h14v23" fill="#19292c"/>`
        : `<rect x="23" y="21" width="54" height="54" rx="${kind === "armored" ? 2 : 9}" fill="${color}"/>`;
  if (kind !== "fortress")
    body +=
      '<circle cx="43" cy="45" r="3" fill="#422f35"/><circle cx="57" cy="45" r="3" fill="#422f35"/>';
  if (c.boss)
    body += `<polygon points="${polygon(kind === "juggernaut" ? 6 : kind === "wraith" ? 8 : 5, 38)}" fill="none" stroke="${color}" stroke-width="3"/>`;
  if (armored || kind === "sentinel" || kind === "armored")
    body +=
      '<path d="M30 32Q50 16 70 32V44H30Z" fill="#687c8a" stroke="#bac8d0" stroke-width="2"/><path d="M34 39h32M50 34v21" stroke="#23313b" stroke-width="4"/><path d="M32 57 39 54 44 57V68l-6 7-6-7Z" fill="#9eabb1" stroke="#d3d9dc"/>';
  if (["archer", "mage", "spitter"].includes(kind))
    body +=
      '<path d="M83 34Q98 47 83 62V34" fill="none" stroke="#cfb27d" stroke-width="2"/>';
  node.innerHTML = `<svg viewBox="0 0 100 100" role="img"><ellipse cx="52" cy="80" rx="29" ry="7" fill="#07181c" opacity=".3"/>${body}</svg>`;
  return node;
}
