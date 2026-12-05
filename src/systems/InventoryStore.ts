import { readTile, tileKey, type TileBag } from "./TileSystem";
export interface Supplies {
  tiles: TileBag;
  energy: number;
  researchPoints: number;
  experience: number;
}
export interface SaveData extends Supplies {
  version: 1;
  bestLevel: number;
}
export const emptySave = (): SaveData => ({
  version: 1,
  tiles: {},
  energy: 0,
  researchPoints: 0,
  bestLevel: 0,
  experience: 0,
});
export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}
const KEY = "digit-frontier-inventory-v1";
function bounded(value: unknown) {
  return typeof value === "number" && Number.isFinite(value) && value >= 0
    ? Math.min(1e9, Math.floor(value))
    : 0;
}
export function loadInventory(storage?: StorageLike): SaveData {
  try {
    const data = JSON.parse(storage?.getItem(KEY) ?? "null");
    if (!data || data.version !== 1) return emptySave();
    const save = emptySave();
    save.energy = bounded(data.energy);
    save.researchPoints = bounded(data.researchPoints);
    save.bestLevel = bounded(data.bestLevel);
    save.experience = bounded(data.experience);
    if (data.tiles && typeof data.tiles === "object")
      for (const [key, value] of Object.entries(data.tiles)) {
        const tile = readTile(key);
        const legacy = /^n:(0|80|120|160)$/.test(key)
          ? Math.max(1, Math.min(50, Number(key.slice(2))))
          : null;
        const target =
          tile !== null ? key : legacy !== null ? tileKey(legacy) : null;
        if (target)
          save.tiles[target] = (save.tiles[target] ?? 0) + bounded(value);
      }
    return save;
  } catch {
    return emptySave();
  }
}
export function persistInventory(save: SaveData, storage?: StorageLike) {
  try {
    if (!storage) return false;
    storage.setItem(KEY, JSON.stringify(save));
    return true;
  } catch {
    return false;
  }
}
/** Deterministic proportional sample across the whole bag, retaining exactly floor(total * .3). */
export function recoverSupplies(
  tiles: TileBag,
  energy: number,
  researchPoints: number,
  experience = 0,
): Supplies {
  const retained: TileBag = {};
  let total = 0,
    previous = 0;
  for (const [key, count] of Object.entries(tiles).sort()) {
    total += count;
    const next = Math.floor(total * 0.3);
    if (next > previous) retained[key] = next - previous;
    previous = next;
  }
  return {
    tiles: retained,
    energy: Math.floor(energy * 0.3),
    researchPoints: Math.floor(researchPoints * 0.3),
    experience: Math.floor(experience * 0.3),
  };
}
