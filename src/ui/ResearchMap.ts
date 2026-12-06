import type { GameSession } from "../systems/GameSession";
import { researchNode, researchLayout } from "../systems/ResearchSystem";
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
    requestAnimationFrame(() => this.focusCenter());
  }
  private focusCenter() {
    const { center } = researchLayout(this.game.research.visibleNodes());
    this.zoom = Math.max(0.35, Math.min(1, this.viewport.clientHeight / 700));
    this.render();
    this.viewport.scrollLeft =
      center.x * this.zoom - this.viewport.clientWidth / 2;
    this.viewport.scrollTop =
      center.y * this.zoom - this.viewport.clientHeight / 2;
  }
  private fit() {
    const { width, height } = researchLayout(this.game.research.visibleNodes());
    this.zoom = Math.min(
      1,
      Math.max(
        0.08,
        Math.min(
          (this.viewport.clientWidth - 12) / width,
          (this.viewport.clientHeight - 12) / height,
        ),
      ),
    );
    this.render();
    this.viewport.scrollLeft = this.viewport.scrollTop = 0;
  }
  private setZoom(
    next: number,
    x = this.viewport.clientWidth / 2,
    y = this.viewport.clientHeight / 2,
  ) {
    this.pan = null;
    const zoom = Math.max(0.08, Math.min(2, next));
    const { width, height } = researchLayout(this.game.research.visibleNodes());
    const offset = (size: number, zoom: number, viewport: number) =>
      Math.max(0, (viewport - size * zoom) / 2);
    const worldX =
        (this.viewport.scrollLeft +
          x -
          offset(width, this.zoom, this.viewport.clientWidth)) /
        this.zoom,
      worldY =
        (this.viewport.scrollTop +
          y -
          offset(height, this.zoom, this.viewport.clientHeight)) /
        this.zoom;
    this.zoom = zoom;
    this.render();
    this.viewport.scrollLeft =
      worldX * zoom + offset(width, zoom, this.viewport.clientWidth) - x;
    this.viewport.scrollTop =
      worldY * zoom + offset(height, zoom, this.viewport.clientHeight) - y;
  }
  private render() {
    const left = this.viewport.scrollLeft,
      top = this.viewport.scrollTop,
      viewportWidth = this.viewport.clientWidth,
      viewportHeight = this.viewport.clientHeight;
    this.root.replaceChildren();
    const toolbar = el("div", "research-toolbar");
    toolbar.append(
      stat("points", "Research Points", String(this.game.research.points)),
      button("−", () => {
        this.setZoom(this.zoom / 1.2);
      }),
      button("+", () => {
        this.setZoom(this.zoom * 1.2);
      }),
      el("span", "muted", "Five paths · scroll to zoom · drag to explore"),
    );
    toolbar.append(
      button("Center", () => this.focusCenter()),
      button("Fit tree", () => this.fit()),
    );
    this.root.append(toolbar);
    const { nodes, width, height, center } = researchLayout(
      this.game.research.visibleNodes(),
    );
    const spacer = el("div", "research-spacer"),
      map = el("div", "research-map");
    spacer.style.width = `${Math.max(viewportWidth, width * this.zoom)}px`;
    spacer.style.height = `${Math.max(viewportHeight, height * this.zoom)}px`;
    map.style.left = `${Math.max(0, (viewportWidth - width * this.zoom) / 2)}px`;
    map.style.top = `${Math.max(0, (viewportHeight - height * this.zoom) / 2)}px`;
    map.style.width = `${width}px`;
    map.style.height = `${height}px`;
    map.style.transform = `scale(${this.zoom})`;
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("class", "research-links");
    svg.setAttribute("width", String(width));
    svg.setAttribute("height", String(height));
    for (const n of nodes) {
      const p = nodes.find((p) => p.id === n.parent);
      const start = p ? { x: p.x + 90, y: p.y + 43 } : center;
      const line = document.createElementNS(svg.namespaceURI, "path");
      line.setAttribute(
        "d",
        `M ${start.x} ${start.y} L ${n.x + 90} ${n.y + 43}`,
      );
      line.setAttribute("class", `link-${n.branch}`);
      svg.append(line);
    }
    map.append(svg);
    const hub = el("div", "research-hub");
    hub.style.left = `${center.x - 90}px`;
    hub.style.top = `${center.y - 55}px`;
    hub.append(
      el("small", "", "DIGIT FRONTIER"),
      el("strong", "", "Discoveries"),
      el("span", "", "Choose your path"),
    );
    map.append(hub);
    for (const n of nodes) {
      const owned = this.game.research.unlocked.has(n.id),
        locked =
          (!!n.parent && !this.game.research.unlocked.has(n.parent)) ||
          this.game.research.lumberjackPurchases < (n.purchases ?? 0);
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
    this.viewport.addEventListener(
      "wheel",
      (e) => {
        e.preventDefault();
        e.stopPropagation();
        const r = this.viewport.getBoundingClientRect();
        this.setZoom(
          this.zoom * Math.exp(-e.deltaY * 0.002),
          e.clientX - r.x,
          e.clientY - r.y,
        );
      },
      { passive: false },
    );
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
      locked =
        (!!n.parent && !this.game.research.unlocked.has(n.parent)) ||
        this.game.research.lumberjackPurchases < (n.purchases ?? 0);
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
    if (n.purchases)
      details.append(
        el(
          "p",
          "muted",
          `Lumberjack purchases: ${this.game.research.lumberjackPurchases} / ${n.purchases}`,
        ),
      );
    if (n.parent && !this.game.research.unlocked.has(n.parent))
      details.append(
        el("p", "muted", `Requires ${researchNode(n.parent!)?.name}.`),
      );
    this.root.append(details);
  }
}
