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
  pendingTiles?: TileBag;
}
export const emptySave = (): SaveData => ({
  version: 1,
  tiles: {},
  pendingTiles: {},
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
    for (const field of ["tiles", "pendingTiles"] as const) {
      const bag = (save[field] ??= {});
      if (data[field] && typeof data[field] === "object")
        for (const [key, value] of Object.entries(data[field])) {
          const tile = readTile(key);
          const legacy = /^n:(0|80|120|160)$/.test(key)
            ? Math.max(1, Math.min(50, Number(key.slice(2))))
            : null;
          const target =
            tile !== null ? key : legacy !== null ? tileKey(legacy) : null;
          if (target) bag[target] = (bag[target] ?? 0) + bounded(value);
        }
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
/** Resurrection saves no loose tiles or research; only one fifth of Energy and XP. */
export function recoverSupplies(
  _tiles: TileBag,
  energy: number,
  _researchPoints: number,
  experience = 0,
): Supplies {
  return {
    tiles: {},
    energy: Math.floor(energy * 0.2),
    researchPoints: 0,
    experience: Math.floor(experience * 0.2),
  };
}
