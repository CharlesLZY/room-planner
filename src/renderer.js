import { isCut, horizontal, palette } from "./plan.js";
import { scene, gridSize, screenRect, screenPoint, cutBox, handles } from "./scene.js";
import { center, radians } from "./geometry.js";

const canvas = document.querySelector("canvas");
const ctx = canvas.getContext("2d");

function drawGrid() {
  const step = gridSize() * scene.zoom;
  for (const interval of [step, step * 5]) {
    ctx.beginPath();
    for (let x = scene.origin.x % interval; x < canvas.clientWidth; x += interval) {
      ctx.moveTo(Math.floor(x) + 0.5, 0);
      ctx.lineTo(Math.floor(x) + 0.5, canvas.clientHeight);
    }
    for (let y = scene.origin.y % interval; y < canvas.clientHeight; y += interval) {
      ctx.moveTo(0, Math.floor(y) + 0.5);
      ctx.lineTo(canvas.clientWidth, Math.floor(y) + 0.5);
    }
    ctx.strokeStyle = interval === step ? "#6667550c" : "#66675518";
    ctx.lineWidth = 1;
    ctx.stroke();
  }
}

function clipOutside({ x, y, w, h }) {
  ctx.beginPath();
  ctx.rect(0, 0, canvas.clientWidth, canvas.clientHeight);
  ctx.rect(x, y, w, h);
  ctx.clip("evenodd");
}

function drawDoor(cut) {
  const { x, y, w, h } = cutBox(cut);
  const alongX = horizontal(cut.side);
  const length = alongX ? w : h;
  const depth = Math.max(13, alongX ? h : w);
  ctx.save();
  ctx.translate(x + w / 2, y + h / 2);
  if (!alongX) ctx.rotate(Math.PI / 2);
  ctx.strokeStyle = "#5f5f59";
  ctx.fillStyle = "#fff";
  ctx.lineWidth = 1.25;
  ctx.fillRect(-length / 2, -2, length, 4);
  ctx.strokeRect(-length / 2, -2, length, 4);
  ctx.fillStyle = "#383934";
  for (const end of [-length / 2, length / 2]) {
    ctx.fillRect(end - 1.5, -depth / 2, 3, depth);
  }
  ctx.restore();
}

function drawOutlet(r) {
  const { x, y, w, h } = screenRect(r);
  const length = w || h;
  ctx.save();
  ctx.translate(x + w / 2, y + h / 2);
  if (h) ctx.rotate(Math.PI / 2);
  ctx.fillStyle = "black";
  ctx.strokeStyle = r === scene.selected ? "#ef6122" : "white";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(-length / 2, -5, length, 10, 3);
  ctx.stroke();
  ctx.fill();
  ctx.beginPath();
  ctx.arc(0, 0, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "white";
  ctx.fillRect(-4.5, -5, 2, 6);
  ctx.fillRect(2.5, -5, 2, 6);
  ctx.beginPath();
  ctx.arc(0, 4, 1.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function label(text, centerX, centerY) {
  ctx.save();
  ctx.font = '600 12px "Segoe UI", sans-serif';
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const size = ctx.measureText(text).width + 14;
  ctx.fillStyle = "#2c2d29";
  ctx.beginPath();
  ctx.roundRect(centerX - size / 2, centerY - 11, size, 22, 5);
  ctx.fill();
  ctx.fillStyle = "white";
  ctx.fillText(text, centerX, centerY);
  ctx.restore();
}

function drawFurniture(item) {
  const box = screenRect(item);
  const pivot = center(box);
  const { w, h } = box;
  ctx.save();
  ctx.translate(pivot.x, pivot.y);
  ctx.rotate(radians(item.angle));
  ctx.beginPath();
  ctx.roundRect(-w / 2, -h / 2, w, h, 3);
  ctx.fillStyle = palette[item.color];
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = "#39363070";
  ctx.stroke();
  if (item.name && w > 14 && h > 16) {
    ctx.clip();
    ctx.fillStyle = "#383631";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = '600 13px "Segoe UI", sans-serif';
    ctx.fillText(item.name, 0, 0, w - 12);
  }
  ctx.restore();
}

function drawMeasure({ start, end }) {
  const a = screenPoint(start);
  const b = screenPoint(end);
  const distance = Math.hypot(end.x - start.x, end.y - start.y);
  ctx.save();
  ctx.strokeStyle = "#ef6122";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x, b.y);
  ctx.stroke();
  ctx.fillStyle = "white";
  for (const p of [a, b]) {
    ctx.beginPath();
    ctx.arc(p.x, p.y, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  label(`${Math.round(distance * 10) / 10} cm`, (a.x + b.x) / 2, (a.y + b.y) / 2 - 17);
  ctx.restore();
}

function drawSelection(r, gesture) {
  const cut = isCut(r.type);
  const { x, y, w, h } = cut ? cutBox(r) : screenRect(r);
  ctx.save();
  ctx.strokeStyle = "#ef6122";
  ctx.lineWidth = 2;
  if (r.type === "furniture") {
    ctx.save();
    ctx.translate(x + w / 2, y + h / 2);
    ctx.rotate(radians(r.angle));
    ctx.strokeRect(-w / 2, -h / 2, w, h);
    if (gesture?.kind !== "draw") {
      ctx.beginPath();
      ctx.moveTo(0, -h / 2);
      ctx.lineTo(0, -h / 2 - 24);
      ctx.stroke();
    }
    ctx.restore();
  } else if (r.type !== "outlet") ctx.strokeRect(x, y, w, h);
  ctx.fillStyle = "white";
  for (const point of handles(r)) {
    ctx.fillRect(point.x - 4, point.y - 4, 8, 8);
    ctx.strokeRect(point.x - 4, point.y - 4, 8, 8);
  }
  if (r.type === "furniture" && gesture?.kind !== "draw") {
    if (gesture?.kind === "rotate") label(`${r.angle}\u00b0`, x + w / 2, y + h / 2);
    ctx.restore();
    return;
  }
  if (cut) label(`${r.width} cm`, x + w / 2, y - 23);
  else if (r.w) label(`${r.w} cm`, x + w / 2, y - 23);
  ctx.translate(x - 23, y + h / 2);
  ctx.rotate(-Math.PI / 2);
  if (r.h) label(`${r.h} cm`, 0, 0);
  ctx.restore();
}

export function draw(gesture, measurement) {
  ctx.clearRect(0, 0, canvas.clientWidth, canvas.clientHeight);
  drawGrid();
  const rooms = new Path2D();
  const solids = new Path2D();
  const overhangs = new Path2D();
  const surfaces = [];
  const cuts = [];
  const outlets = [];
  const furniture = [];
  function add(r) {
    if (r.type === "furniture") {
      furniture.push(r);
      return;
    }
    if (isCut(r.type)) {
      cuts.push(r);
      return;
    }
    if (r.type === "outlet") {
      outlets.push(r);
      return;
    }
    const { x, y, w, h } = screenRect(r);
    if (r.type === "overhang") {
      surfaces.push({ x, y, w, h });
      overhangs.rect(x, y, w, h);
    } else {
      (r.type === "room" ? rooms : solids).rect(x, y, w, h);
    }
  }
  scene.items.forEach(add);
  if (gesture?.kind === "draw" && scene.selected) add(scene.selected);

  // Fill the whole nonzero path after stroking so only exterior walls remain.
  ctx.save();
  for (const cut of cuts) clipOutside(cutBox(cut));
  ctx.lineWidth = 6;
  ctx.strokeStyle = "#383934";
  ctx.stroke(rooms);
  ctx.restore();
  ctx.fillStyle = "#fff9f0";
  ctx.fill(rooms);
  ctx.save();
  ctx.clip(rooms);
  drawGrid();
  ctx.restore();
  if (surfaces.length) {
    ctx.fillStyle = "rgba(110, 110, 110, .16)";
    ctx.fill(overhangs);
    ctx.save();
    // Clip out every interior so adjoining surfaces have one dashed perimeter.
    surfaces.forEach(clipOutside);
    ctx.strokeStyle = "#848484";
    ctx.lineWidth = 3;
    ctx.setLineDash([6, 4]);
    ctx.stroke(overhangs);
    ctx.restore();
  }
  ctx.save();
  for (const cut of cuts) {
    if (scene.items[cut.wall].type === "solid") clipOutside(cutBox(cut, 0));
  }
  ctx.fillStyle = "#383934";
  ctx.fill(solids);
  ctx.restore();
  for (const cut of cuts) {
    if (cut.type === "door") drawDoor(cut);
  }
  furniture.forEach(drawFurniture);
  outlets.forEach(drawOutlet);
  if (scene.selected) drawSelection(scene.selected, gesture);
  if (measurement) drawMeasure(measurement);
}
