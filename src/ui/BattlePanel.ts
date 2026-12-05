import { BALANCE } from "../data/balance";
import {
  CLASSES,
  ENEMIES,
  PROGRESSION,
  SITES,
  WAVES,
  type DigitClass,
} from "../data/campaign";
import { DISCOVERIES, type Discovery } from "../systems/ResearchSystem";
import { GameSession } from "../systems/GameSession";
import type { Specialization } from "../entities/Digit";
export class BattlePanel {
  element = document.createElement("section");
  private command = document.createElement("section");
  private status = document.createElement("p");
  private briefing = document.createElement("p");
  private message = document.createElement("p");
  private stats = document.createElement("p");
  private outcome = document.createElement("h2");
  private select = document.createElement("select");
  private wave!: HTMLButtonElement;
  private pause!: HTMLButtonElement;
  private speed!: HTMLButtonElement;
  private surge!: HTMLButtonElement;
  private dialog = document.createElement("dialog");
  private pending: (() => void) | null = null;
  private priorPause = false;
  private deploys: HTMLButtonElement[] = [];
  private researchButtons: HTMLButtonElement[] = [];
  private upgrades: HTMLButtonElement[] = [];
  constructor(
    private game: GameSession,
    private restart: () => void,
    private selectionChanged: () => void,
  ) {
    const r = this.element;
    r.className = "battle-panel formula-editor";
    r.setAttribute("aria-label", "Expedition controls");
    const title = document.createElement("h2");
    title.textContent = "Your expedition";
    this.command.className = "command-bar";
    this.command.append(this.status, this.outcome);
    this.status.setAttribute("aria-live", "polite");
    this.outcome.setAttribute("aria-live", "assertive");
    const toolbar = document.createElement("div");
    toolbar.className = "formula-controls";
    this.wave = this.button(toolbar, "Start wave", () =>
      this.run(() => game.startWave()),
    );
    this.pause = this.button(toolbar, "Pause", () => {
      game.paused = !game.paused;
    });
    this.speed = this.button(toolbar, "Speed: 1×", () => {
      game.speed = game.speed === 1 ? 2 : 1;
    });
    this.surge = this.button(toolbar, "Numerical Surge", () =>
      this.run(() => game.surge()),
    );
    this.button(toolbar, "Restart expedition", () =>
      this.confirm(
        "Restart? All Energy, research, levels and formulas in this run will reset.",
        restart,
      ),
    );
    this.command.append(toolbar, this.briefing);
    r.append(title);
    const label = document.createElement("label");
    label.textContent = "Selected deployment site ";
    this.select.setAttribute("aria-label", "Deployment site");
    for (let i = 0; i < SITES.length; i++) {
      const o = document.createElement("option");
      o.value = String(i);
      this.select.append(o);
    }
    this.select.value = String(game.selected);
    this.select.onchange = () => {
      game.selected = Number(this.select.value);
      selectionChanged();
    };
    label.append(this.select);
    r.append(label, this.stats);
    const deployment = document.createElement("div");
    deployment.className = "formula-controls";
    for (const kind of Object.keys(CLASSES) as DigitClass[]) {
      const c = CLASSES[kind];
      const b = this.button(
        deployment,
        `Deploy ${c.name} · ${c.cost} Energy`,
        () =>
          this.confirm(
            `${c.name}: ${c.description} Deploy at site ${game.selected + 1} for ${c.cost} Energy?`,
            () => {
              game.deploy(kind);
              selectionChanged();
            },
          ),
      );
      b.title = c.description;
      this.deploys.push(b);
    }
    r.append(deployment);
    const upgrades = document.createElement("div");
    upgrades.className = "formula-controls";
    this.upgrades.push(
      this.button(upgrades, "Upgrade", () => {
        const d = game.digit;
        if (!d) return;
        const p = d.preview(d.formulas, d.rank + 1);
        this.confirm(
          `Upgrade for ${d.upgradeCost} Energy: damage ${d.damage.toFixed(1)} → ${p.damage.toFixed(1)}.`,
          () => game.upgrade(),
        );
      }),
    );
    for (const choice of ["precision", "reach"] as Specialization[])
      this.upgrades.push(
        this.button(upgrades, `Specialise: ${choice} · 60 Energy`, () => {
          const d = game.digit;
          if (!d) return;
          const p = d.preview(d.formulas, d.rank, choice);
          this.confirm(
            `${choice} specialisation is permanent. Damage ${d.damage.toFixed(1)} → ${p.damage.toFixed(1)}; interval ${d.attackInterval.toFixed(2)} → ${p.attackInterval.toFixed(2)} s; range ${d.range.toFixed(0)} → ${p.range.toFixed(0)}. Cost: 60 Energy.`,
            () => game.specialize(choice),
          );
        }),
      );
    r.append(upgrades);
    const heading = document.createElement("h3");
    heading.textContent = "Mathematical discoveries";
    r.append(heading);
    const research = document.createElement("div");
    research.className = "formula-controls";
    for (const key of Object.keys(DISCOVERIES) as Discovery[]) {
      const d = DISCOVERIES[key];
      const b = this.button(research, `${d.name} · ${d.cost} RP`, () =>
        this.confirm(`${d.description} Spend ${d.cost} Research Points?`, () =>
          game.research.unlock(key),
        ),
      );
      b.title = d.description;
      this.researchButtons.push(b);
    }
    r.append(research);
    const tips = document.createElement("details");
    const summary = document.createElement("summary");
    summary.textContent = "How to play · enemy guide";
    tips.append(summary);
    const help = document.createElement("p");
    help.textContent =
      "Start with Seven at site 2. Select an empty site (on the field or above), deploy a Digit, then start the wave. Prepare between waves. Kills grant Energy and XP; wave completion grants Energy and Research Points. Level 2 unlocks a permanent specialisation. Precision trades speed for damage; Reach trades damage for range. Digits cannot be attacked; enemies only damage the base. Numerical Surge gives all Digits 1.8× attack speed for 6 seconds, with a 25-second cooldown. Pause and 2× speed affect simulation and ability timers. Formula workshop is below the field. The boss has 6 armour and telegraphs a charge with a gold ring.";
    tips.append(help);
    for (const [key, e] of Object.entries(ENEMIES)) {
      const p = document.createElement("p");
      p.textContent = `${e.name}: ${e.health} HP · speed ${e.speed} · armour ${e.armor} · ${e.reward} Energy · base damage ${e.leak}${key === "boss" ? " · charge 2.8× speed" : ""}`;
      tips.append(p);
    }
    r.append(tips);
    this.message.setAttribute("role", "status");
    r.append(this.message);
    const text = document.createElement("p");
    text.className = "confirmation-copy";
    this.dialog.append(text);
    this.button(this.dialog, "Confirm", () => {
      const action = this.pending;
      this.dialog.close();
      this.run(() => action?.());
    });
    this.button(this.dialog, "Cancel", () => this.dialog.close());
    this.dialog.addEventListener("close", () => {
      game.paused = this.priorPause;
      this.pending = null;
    });
    this.dialog.addEventListener("cancel", () => {});
    r.append(this.dialog);
    document.querySelector("#game")!.before(this.command);
    document.querySelector("#game")!.after(r);
    this.sync();
  }
  private button(parent: HTMLElement, text: string, action: () => void) {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = text;
    b.onclick = action;
    parent.append(b);
    return b;
  }
  private run(action: () => void) {
    try {
      action();
      this.message.textContent = "";
    } catch (e) {
      this.message.textContent = (e as Error).message;
    }
    this.sync();
  }
  private confirm(text: string, action: () => void) {
    this.priorPause = this.game.paused;
    this.game.paused = true;
    this.pending = action;
    this.dialog.querySelector("p")!.textContent = text;
    this.dialog.showModal();
  }
  sync() {
    const g = this.game,
      d = g.digit,
      terminal = g.outcome !== "active";
    this.status.textContent = `Base ${g.combat.baseHealth}/${BALANCE.baseHealth} · Energy ${g.energy} · Research ${g.research.points} · Wave ${Math.max(0, g.waves.index + 1)}/${WAVES.length} · Enemies ${g.combat.enemies.length} · Cleared ${g.combat.defeated}`;
    this.outcome.textContent =
      g.outcome === "won"
        ? "Victory — the frontier holds!"
        : g.outcome === "lost"
          ? "Defeat — the base has fallen."
          : "";
    this.briefing.textContent = g.waves.active
      ? `Wave ${g.waves.index + 1}: ${g.waves.current.name} · ${g.waves.current.briefing}`
      : g.waves.next
        ? `Next: ${g.waves.next.name} · ${g.waves.next.briefing}`
        : "Expedition complete.";
    this.wave.textContent = `Start wave ${g.waves.index + 2}`;
    this.wave.disabled = terminal || g.waves.active;
    this.pause.textContent = g.paused ? "Resume" : "Pause";
    this.pause.disabled = terminal;
    this.speed.textContent = `Speed: ${g.speed}×`;
    this.surge.textContent =
      g.ability.remaining > 0
        ? `Surge active · ${g.ability.remaining.toFixed(1)} s`
        : g.ability.cooldown > 0
          ? `Surge · ${Math.ceil(g.ability.cooldown)} s`
          : "Numerical Surge · ready";
    this.surge.disabled = terminal || !g.waves.active || g.ability.cooldown > 0;
    this.select.value = String(g.selected);
    for (let i = 0; i < SITES.length; i++) {
      const occupant = g.combat.digits.find((x) => x.site === i);
      this.select.options[i].textContent =
        `Site ${i + 1} · ${occupant ? CLASSES[occupant.kind].name + " Lv " + occupant.level : "empty"}`;
    }
    this.stats.textContent = d
      ? `${CLASSES[d.kind].name} ${CLASSES[d.kind].numeral} · Level ${d.level} · XP ${d.level >= 5 ? "MAX" : `${d.xp}/${d.xpNeeded}`} · Rank ${d.rank}/3 · ${d.specialization ?? "no specialisation"} · Damage ${d.damage.toFixed(1)} · Interval ${d.attackInterval.toFixed(2)} s · Range ${d.range.toFixed(0)}`
      : "Choose a class to deploy here. Costs are shown below. Digit placement is permanent for this expedition.";
    this.deploys.forEach((b, i) => {
      b.disabled = terminal || !!d || g.energy < Object.values(CLASSES)[i].cost;
    });
    this.upgrades[0].textContent = d
      ? `Upgrade · ${d.upgradeCost} Energy`
      : "Upgrade";
    this.upgrades[0].disabled =
      terminal ||
      !d ||
      d.rank >= PROGRESSION.maxRank ||
      g.energy < d.upgradeCost;
    for (const b of this.upgrades.slice(1))
      b.disabled =
        terminal || !d || d.level < 2 || !!d.specialization || g.energy < 60;
    this.researchButtons.forEach((b, i) => {
      const key = (Object.keys(DISCOVERIES) as Discovery[])[i];
      b.textContent = g.research.unlocked.has(key)
        ? `${DISCOVERIES[key].name} ✓`
        : `${DISCOVERIES[key].name} · ${DISCOVERIES[key].cost} RP`;
      b.disabled =
        terminal ||
        g.research.unlocked.has(key) ||
        g.research.points < DISCOVERIES[key].cost ||
        (i > 0 &&
          !g.research.unlocked.has(
            (Object.keys(DISCOVERIES) as Discovery[])[i - 1],
          ));
    });
  }
  destroy() {
    if (this.dialog.open) this.dialog.close();
    this.element.remove();
    this.command.remove();
  }
}
