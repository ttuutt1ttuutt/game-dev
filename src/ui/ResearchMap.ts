import type { GameSession } from "../systems/GameSession";
import { researchNode, type ResearchNode } from "../systems/ResearchSystem";
import { button, el, stat } from "./elements";
export class ResearchMap {
  readonly root = el("section", "research-view");
  private viewport = el("div", "research-viewport");
  private selected = "multiplication";
  private zoom = 1;
  private pan: { x: number; y: number; left: number; top: number } | null =
    null;
  constructor(private game: GameSession) {
    this.render();
  }
  private render() {
    const left = this.viewport.scrollLeft,
      top = this.viewport.scrollTop;
    this.root.replaceChildren();
    const toolbar = el("div", "research-toolbar");
    toolbar.append(
      stat("points", "Research Points", String(this.game.research.points)),
      button("−", () => {
        this.zoom = Math.max(0.5, this.zoom - 0.15);
        this.render();
      }),
      button("+", () => {
        this.zoom = Math.min(1.5, this.zoom + 0.15);
        this.render();
      }),
      el(
        "span",
        "muted",
        "Drag the map to explore · repeatable branches keep growing",
      ),
    );
    this.root.append(toolbar);
    const nodes = this.game.research.visibleNodes(),
      width = Math.max(...nodes.map((n) => n.x)) + 310,
      height = 970,
      spacer = el("div", "research-spacer"),
      map = el("div", "research-map");
    spacer.style.width = `${width * this.zoom}px`;
    spacer.style.height = `${height * this.zoom}px`;
    map.style.width = `${width}px`;
    map.style.height = `${height}px`;
    map.style.transform = `scale(${this.zoom})`;
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("class", "research-links");
    svg.setAttribute("width", String(width));
    svg.setAttribute("height", String(height));
    for (const n of nodes) {
      if (!n.parent) continue;
      const p = researchNode(n.parent);
      if (!p) continue;
      const line = document.createElementNS(svg.namespaceURI, "path");
      line.setAttribute(
        "d",
        `M ${p.x + 210} ${p.y + 48} C ${p.x + 245} ${p.y + 48}, ${n.x - 35} ${n.y + 48}, ${n.x} ${n.y + 48}`,
      );
      line.setAttribute("class", `link-${n.branch}`);
      svg.append(line);
    }
    map.append(svg);
    for (const n of nodes) {
      const owned = this.game.research.unlocked.has(n.id),
        locked = !!n.parent && !this.game.research.unlocked.has(n.parent);
      const b = button(
        "",
        () => {
          this.selected = n.id;
          this.render();
        },
        `research-node branch-${n.branch} ${owned ? "researched" : ""} ${locked ? "locked" : ""} ${this.selected === n.id ? "chosen" : ""}`,
      );
      b.style.left = `${n.x}px`;
      b.style.top = `${n.y}px`;
      b.setAttribute(
        "aria-label",
        `${n.name}, ${owned ? "researched" : locked ? "locked" : n.cost + " Research Points"}`,
      );
      b.append(
        el("small", "", n.branch.toUpperCase()),
        el("strong", "", n.name),
        el(
          "span",
          "",
          owned ? "DISCOVERED" : `${n.cost} RP${locked ? " · LOCKED" : ""}`,
        ),
      );
      map.append(b);
    }
    spacer.append(map);
    this.viewport = el("div", "research-viewport");
    this.viewport.setAttribute("aria-label", "Research tree map");
    this.viewport.tabIndex = 0;
    this.viewport.append(spacer);
    this.viewport.onpointerdown = (e) => {
      if ((e.target as HTMLElement).closest("button")) return;
      this.pan = {
        x: e.clientX,
        y: e.clientY,
        left: this.viewport.scrollLeft,
        top: this.viewport.scrollTop,
      };
      this.viewport.setPointerCapture(e.pointerId);
    };
    this.viewport.onpointermove = (e) => {
      if (this.pan) {
        this.viewport.scrollLeft = this.pan.left - (e.clientX - this.pan.x);
        this.viewport.scrollTop = this.pan.top - (e.clientY - this.pan.y);
      }
    };
    this.viewport.onpointerup = () => {
      this.pan = null;
    };
    this.viewport.onpointercancel = () => {
      this.pan = null;
    };
    this.root.append(this.viewport);
    this.viewport.scrollLeft = left;
    this.viewport.scrollTop = top;
    const n = researchNode(this.selected)!;
    const details = el("aside", `research-details branch-${n.branch}`);
    details.append(el("h3", "", n.name), el("p", "muted", n.description));
    const owned = this.game.research.unlocked.has(n.id),
      locked = !!n.parent && !this.game.research.unlocked.has(n.parent);
    const buy = button(
      owned ? "Discovered" : `Research · ${n.cost} RP`,
      () => {
        try {
          this.game.discover(n.id);
          this.render();
        } catch (e) {
          details.append(el("p", "error", (e as Error).message));
        }
      },
      "primary",
    );
    buy.disabled =
      owned ||
      locked ||
      this.game.research.points < n.cost ||
      this.game.outcome === "lost";
    details.append(buy);
    if (locked)
      details.append(
        el("p", "muted", `Requires ${researchNode(n.parent!)?.name}.`),
      );
    this.root.append(details);
  }
}
