import { isCut, horizontal, minLength } from "./plan.js";
import { center, corners, rotatePoint } from "./geometry.js";

export const scene = { items: [], selected: null, zoom: 1, origin: { x: 0, y: 0 } };

export function gridSize() {
  return scene.zoom < 0.2 ? 100 : scene.zoom < 0.5 ? 50 : 10;
}

export function screenPoint({ x, y }) {
  return { x: scene.origin.x + x * scene.zoom, y: scene.origin.y + y * scene.zoom };
}

export function screenRect(r) {
  return { ...screenPoint(r), w: r.w * scene.zoom, h: r.h * scene.zoom, angle: r.angle };
}

// Store a cut relative to its host so its position and depth follow the wall.
export function cutBox(cut, padding = 3) {
  const host = scene.items[cut.wall];
  const box = screenRect(host);
  const alongX = horizontal(cut.side);
  const depth = host.type === "solid" ? (alongX ? box.h : box.w) : 0;
  const start = (alongX ? box.x : box.y) + cut.offset * scene.zoom;
  let cross = alongX ? box.y : box.x;
  if (cut.side === "bottom") cross += box.h - depth;
  if (cut.side === "right") cross += box.w - depth;
  const length = cut.width * scene.zoom;
  return alongX
    ? { x: start, y: cross - padding, w: length, h: depth + 2 * padding }
    : { x: cross - padding, y: start, w: depth + 2 * padding, h: length };
}

export function handles(r) {
  if (isCut(r.type)) {
    const { x, y, w, h } = cutBox(r);
    if (horizontal(r.side)) return w < 32 ? [] : [{ x, y: y + h / 2 }, { x: x + w, y: y + h / 2 }];
    return h < 32 ? [] : [{ x: x + w / 2, y }, { x: x + w / 2, y: y + h }];
  }
  const box = screenRect(r);
  const points = corners(box);
  if (r.type !== "outlet") return points;
  // Keep short outlets draggable by their center icon.
  return box.w + box.h >= 40 ? [points[0], points[2]] : [];
}

export function snap(value, axis, size = 0) {
  const step = gridSize();
  let best = Math.round(value / step) * step;
  let distance = step / 2;
  for (const r of scene.items) {
    if (r === scene.selected || r.angle || r.type === "outlet" || isCut(r.type)) continue;
    for (const edge of [r[axis], r[axis] + (axis === "x" ? r.w : r.h)]) {
      for (const candidate of [edge, edge - size]) {
        if (Math.abs(value - candidate) < distance) {
          best = candidate;
          distance = Math.abs(value - candidate);
        }
      }
    }
  }
  return best;
}

export function gridPoint(x, y) {
  return { x: snap((x - scene.origin.x) / scene.zoom, "x"), y: snap((y - scene.origin.y) / scene.zoom, "y") };
}

export function worldPoint(x, y) {
  return { x: (x - scene.origin.x) / scene.zoom, y: (y - scene.origin.y) / scene.zoom };
}

export function wallAt(x, y, alongX) {
  let best = null;
  let distance = 9;
  const along = alongX ? x : y;
  const cross = alongX ? y : x;
  scene.items.forEach((r, wall) => {
    if (r.type !== "room" && r.type !== "solid") return;
    const b = screenRect(r);
    const start = alongX ? b.x : b.y;
    const length = alongX ? b.w : b.h;
    const near = alongX ? b.y : b.x;
    const depth = alongX ? b.h : b.w;
    if (along < start - 3 || along > start + length + 3) return;
    if (r.type === "solid") {
      if (length < depth) return;
      const gap = Math.max(near - cross, cross - near - depth, 0);
      if (gap <= distance) {
        best = { wall, side: alongX ? "top" : "left" };
        distance = gap;
      }
      return;
    }
    for (const side of alongX ? ["top", "bottom"] : ["left", "right"]) {
      const far = side === "bottom" || side === "right";
      const edge = far ? near + depth : near;
      const gap = Math.abs(edge - cross);
      if (gap >= distance) continue;
      // A room edge inside another room is not a wall after merging.
      const outside = edge + (far ? 1 : -1) * scene.zoom / 2;
      const covered = scene.items.some(other => {
        if (other === r || other.type !== "room") return false;
        const box = screenRect(other);
        const px = alongX ? x : outside;
        const py = alongX ? outside : y;
        return px >= box.x && px <= box.x + box.w && py >= box.y && py <= box.y + box.h;
      });
      if (!covered) {
        best = { wall, side };
        distance = gap;
      }
    }
  });
  return best;
}

export function wallLength(cut) {
  const host = scene.items[cut.wall];
  return horizontal(cut.side) ? host.w : host.h;
}

export function wallOffset(cut, point) {
  const host = scene.items[cut.wall];
  const value = horizontal(cut.side) ? point.x - host.x : point.y - host.y;
  return Math.max(0, Math.min(wallLength(cut), value));
}

export function moveCut(cut, offset) {
  cut.offset = Math.max(0, Math.min(wallLength(cut) - cut.width, offset));
}

export function fitsCuts(host, w, h) {
  if (host.type !== "room" && host.type !== "solid") return true;
  const wall = scene.items.indexOf(host);
  return !scene.items.some(r => r.wall === wall && r.offset + r.width > (horizontal(r.side) ? w : h));
}

export function handleAt(x, y) {
  if (!scene.selected) return -1;
  return handles(scene.selected).findIndex(p => Math.hypot(x - p.x, y - p.y) <= 9);
}

export function hitsAt(x, y) {
  const hits = scene.items.filter(r => {
    if (isCut(r.type)) {
      const b = cutBox(r);
      return x >= b.x - 4 && x <= b.x + b.w + 4 && y >= b.y - 4 && y <= b.y + b.h + 4;
    }
    const b = screenRect(r);
    if (r.type === "outlet") {
      return Math.hypot(x - b.x - b.w / 2, y - b.y - b.h / 2) <= 12 ||
        (x >= b.x - 7 && x <= b.x + b.w + 7 && y >= b.y - 7 && y <= b.y + b.h + 7);
    }
    const point = r.angle ? rotatePoint({ x, y }, center(b), -r.angle) : { x, y };
    return point.x >= b.x - 2 && point.x <= b.x + b.w + 2 &&
      point.y >= b.y - 2 && point.y <= b.y + b.h + 2;
  });
  const markers = hits.filter(r => r.type === "outlet" || isCut(r.type));
  if (markers.length) return markers.reverse();
  const layer = { room: 0, overhang: 1, solid: 2, furniture: 3 };
  return hits.reverse().sort((a, b) => layer[b.type] - layer[a.type]);
}

export function outletBox(anchor, end, horizontal, direction) {
  const delta = horizontal ? end.x - anchor.x : end.y - anchor.y;
  const length = Math.max(minLength, direction < 0 ? -delta : delta);
  const w = horizontal ? length : 0;
  const h = horizontal ? 0 : length;
  return {
    x: direction < 0 ? anchor.x - w : anchor.x,
    y: direction < 0 ? anchor.y - h : anchor.y, w, h
  };
}
