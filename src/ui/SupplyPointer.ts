import type { Point } from "../data/balance";
/** World-space marker with a constant screen-size inset at any camera zoom. */
export function supplyPointer(
  point: Point,
  view: { x: number; y: number; width: number; height: number },
  zoom: number,
) {
  const inset = 24 / zoom;
  const cx = view.x + view.width / 2,
    cy = view.y + view.height / 2;
  const dx = point.x - cx,
    dy = point.y - cy;
  const visible =
    point.x >= view.x + inset &&
    point.x <= view.x + view.width - inset &&
    point.y >= view.y + inset &&
    point.y <= view.y + view.height - inset;
  if (visible)
    return { x: point.x, y: point.y - 36 / zoom, angle: Math.PI / 2 };
  const factor = Math.min(
    (view.width / 2 - inset) / Math.max(0.001, Math.abs(dx)),
    (view.height / 2 - inset) / Math.max(0.001, Math.abs(dy)),
  );
  return {
    x: cx + dx * factor,
    y: cy + dy * factor,
    angle: Math.atan2(dy, dx),
  };
}
