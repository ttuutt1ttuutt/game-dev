import { NavigationSystem } from "./NavigationSystem";
/** Copy the battle graph, preserving class methods and shared entity references.
 * Functions (including RNG/storage callbacks) stay external to the checkpoint.
 */
export function cloneWaveState<T>(
  value: T,
  seen = new Map<object, unknown>(),
): T {
  if (value === null || typeof value !== "object") return value;
  if (seen.has(value)) return seen.get(value) as T;
  if (value instanceof NavigationSystem) return value;
  if (value instanceof WeakSet) return new WeakSet() as T;
  if (value instanceof Set) {
    const copy = new Set();
    seen.set(value, copy);
    for (const item of value) copy.add(cloneWaveState(item, seen));
    return copy as T;
  }
  if (value instanceof Map) {
    const copy = new Map();
    seen.set(value, copy);
    for (const [key, item] of value)
      copy.set(cloneWaveState(key, seen), cloneWaveState(item, seen));
    return copy as T;
  }
  const copy = Array.isArray(value)
    ? []
    : Object.create(Object.getPrototypeOf(value));
  seen.set(value, copy);
  for (const [key, item] of Object.entries(value))
    copy[key] = cloneWaveState(item, seen);
  return copy;
}
