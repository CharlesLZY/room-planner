export const radians = degrees => degrees * Math.PI / 180;

export function center({ x, y, w, h }) {
  return { x: x + w / 2, y: y + h / 2 };
}

export function rotatePoint(point, pivot, angle) {
  const cos = Math.cos(radians(angle));
  const sin = Math.sin(radians(angle));
  const dx = point.x - pivot.x;
  const dy = point.y - pivot.y;
  return { x: pivot.x + dx * cos - dy * sin, y: pivot.y + dx * sin + dy * cos };
}

export function corners(box) {
  const { x, y, w, h, angle } = box;
  const points = [{ x, y }, { x: x + w, y }, { x: x + w, y: y + h }, { x, y: y + h }];
  return angle ? points.map(p => rotatePoint(p, center(box), angle)) : points;
}

export function bounds(box) {
  if (!box.angle) return box;
  const cos = Math.abs(Math.cos(radians(box.angle)));
  const sin = Math.abs(Math.sin(radians(box.angle)));
  const w = box.w * cos + box.h * sin;
  const h = box.w * sin + box.h * cos;
  return { x: box.x + (box.w - w) / 2, y: box.y + (box.h - h) / 2, w, h };
}

export function rotationHandle(box) {
  const pivot = center(box);
  return rotatePoint({ x: pivot.x, y: box.y - 34 }, pivot, box.angle);
}

export function rotationAngle(box, start, pointer, snap) {
  const pivot = center(box);
  const bearing = p => Math.atan2(p.y - pivot.y, p.x - pivot.x);
  const degrees = box.angle + (bearing(pointer) - bearing(start)) * 180 / Math.PI;
  const nearest = Math.round(degrees / 90) * 90;
  if (snap && Math.abs(nearest - degrees) <= 4) return (nearest + 360) % 360;
  return ((Math.round(degrees * 10) + 3600) % 3600) / 10;
}

// Project into the furniture's axes, keeping the opposite corner fixed.
export function resizeRotated(anchor, pointer, angle) {
  const local = rotatePoint(pointer, anchor, -angle);
  const dx = Math.round(local.x - anchor.x);
  const dy = Math.round(local.y - anchor.y);
  const w = Math.abs(dx);
  const h = Math.abs(dy);
  const pivot = rotatePoint({ x: anchor.x + dx / 2, y: anchor.y + dy / 2 }, anchor, angle);
  return { x: Math.round(pivot.x - w / 2), y: Math.round(pivot.y - h / 2), w, h };
}
