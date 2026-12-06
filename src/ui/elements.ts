export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className = "",
  text?: string,
) {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}
export function button(text: string, action: () => void, className = "") {
  const node = el("button", className, text);
  node.type = "button";
  node.onclick = action;
  return node;
}
export const ICONS = {
  book: "M12 5Q7 1 2 4v16q5-3 10 1 5-4 10-1V4q-5-3-10 1v16M5 8h4m-4 4h4m6-4h4m-4 4h4",
  calculator: "M5 2h14v20H5V2Zm3 4h8M8 11h1m5 0h1m-7 4h1m5 0h1m-7 4h1m5 0h1",
  shop: "m3 9 2-6h14l2 6M4 9v12h16V9M8 21v-7h8v7M3 9q3 5 6 0 3 5 6 0 3 5 6 0",
  inventory: "M3 7h18v14H3V7Zm-1-4h20v4H2V3Zm7 9h6",
  play: "m8 4 12 8-12 8V4",
  pause: "M7 4h3v16H7V4Zm7 0h3v16h-3V4",
  restart: "M4 10a8 8 0 1 1 1 8M4 3v7h7",
  resurrect: "M12 3v18M5 8l7-5 7 5M5 16l7 5 7-5",

  experience: "m12 2 3 7 7 3-7 3-3 7-3-7-7-3 7-3 3-7",
  base: "M3 21V8h4V4h4v4h2V4h4v4h4v13H3Zm7 0v-7h4v7",
  energy: "m13 2-9 12h7l-1 8 10-13h-8l1-7",
  points: "M9 3h6M10 3v7L4 20q0 1 2 1h12q2 0 2-1l-6-10V3M8 15h8",
  damage: "m4 20 3-3m-2-4 6 6M8 16 20 4l-6 1-9 9",
  speed: "M9 2h6M12 7v6l4 2M20 13a8 8 0 1 1-16 0 8 8 0 0 1 16 0Z",
  range: "M12 2v4m0 12v4M2 12h4m12 0h4M19 12a7 7 0 1 1-14 0 7 7 0 0 1 14 0Z",
  tiles: "M4 3h11v15H4V3Zm4 18h12V7M8 8h3m-3 5h3",
  level: "m12 3 3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1 3-6",
};
export type Icon = keyof typeof ICONS;
export function icon(name: Icon) {
  const span = el("span", "icon");
  span.setAttribute("aria-hidden", "true");
  span.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="${ICONS[name]}"/></svg>`;
  return span;
}
export function stat(name: Icon, label: string, value: string) {
  const node = el("div", `stat stat-${name}`);
  const info = el("div");
  info.append(el("small", "", label), el("strong", "", value));
  node.append(icon(name), info);
  return node;
}

export function actionLabel(node: HTMLButtonElement, text: string, name: Icon) {
  let label = node.querySelector<HTMLElement>(".button-label");
  if (!label) {
    node.replaceChildren();
    label = el("span", "button-label");
    node.append(icon(name), label);
    node.classList.add("icon-button");
    node.dataset.icon = name;
  }
  if (node.dataset.icon !== name) {
    node.querySelector(".icon")?.replaceWith(icon(name));
    node.dataset.icon = name;
  }
  if (label.textContent !== text) label.textContent = text;
}
