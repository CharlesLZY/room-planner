import { isCut, horizontal, minLength, palette } from "./plan.js";
import { load, save, setupImport } from "./storage.js";
import {
  scene, gridSize, screenRect, snap, gridPoint, worldPoint, wallAt, wallLength, wallOffset,
  moveCut, fitsCuts, handleAt, hitsAt, outletBox
} from "./scene.js";
import { bounds, corners, rotationHandle, rotationAngle, resizeRotated } from "./geometry.js";
import { draw } from "./renderer.js";
import { setupToolbar, highlightTool } from "./toolbar.js";

const canvas = document.querySelector("canvas");
const ctx = canvas.getContext("2d");
const rotate = document.querySelector("#rotate");
const furnitureOptions = document.querySelector("#furniture-options");
const nameInput = document.querySelector("#name");
const colors = document.querySelector("#colors");
const wallHint = document.querySelector("#wall-hint");
const empty = document.querySelector("#empty");
const dimensions = document.querySelector("#dimensions");
const widthInput = document.querySelector("#width");
const heightInput = document.querySelector("#height");
const lengthInput = document.querySelector("#length");

const minus = document.querySelector("#minus");
const plus = document.querySelector("#plus");
const minZoom = 0.1;

let gesture = null;
let tool = "room";
let measurement = null;

for (const [color, fill] of Object.entries(palette)) {
  const swatch = document.createElement("button");
  swatch.title = color;
  swatch.setAttribute("aria-label", color);
  swatch.style.backgroundColor = fill;
  swatch.onclick = () => {
    scene.selected.color = color;
    save();
    render();
  };
  colors.append(swatch);
}

nameInput.oninput = () => {
  scene.selected.name = nameInput.value;
  save();
  render();
};
nameInput.onkeydown = event => {
  if (!event.isComposing && (event.key === "Enter" || event.key === "Escape")) nameInput.blur();
};

function render() {
  draw(gesture, measurement);

  empty.hidden = scene.items.length > 0 || !!scene.selected || !!measurement;
  wallHint.hidden = !isCut(tool) || !scene.items.length || !!scene.selected;
  dimensions.hidden = !scene.selected || gesture?.kind === "draw";
  const furniture = scene.selected?.type === "furniture" && !dimensions.hidden;
  furnitureOptions.hidden = !furniture;
  rotate.hidden = !furniture;
  if (furniture) {
    const handle = rotationHandle(screenRect(scene.selected));
    rotate.style.left = `${handle.x}px`;
    rotate.style.top = `${handle.y}px`;
    if (document.activeElement !== nameInput) nameInput.value = scene.selected.name;
    for (const swatch of colors.children) {
      swatch.setAttribute("aria-pressed", swatch.title === scene.selected.color);
    }
  }
  if (scene.selected && !dimensions.hidden) {
    const outlet = scene.selected.type === "outlet";
    const cut = isCut(scene.selected.type);
    widthInput.parentElement.hidden = outlet;
    widthInput.previousElementSibling.textContent = cut ? "Width" : "W";
    heightInput.parentElement.hidden = outlet || cut;
    lengthInput.parentElement.hidden = !outlet;
    if (outlet && document.activeElement !== lengthInput) lengthInput.value = scene.selected.w || scene.selected.h;
    if (!outlet && document.activeElement !== widthInput) widthInput.value = cut ? scene.selected.width : scene.selected.w;
    if (!cut && !outlet && document.activeElement !== heightInput) heightInput.value = scene.selected.h;
  }
  document.querySelector("#grid-key span").textContent = `${gridSize()} cm grid`;
  document.querySelector("output").value = `${Math.round(scene.zoom * 100)}%`;
  minus.disabled = scene.zoom <= minZoom;
  plus.disabled = scene.zoom >= 4;
}

function setTool(next, selection = null) {
  tool = next;
  measurement = null;
  scene.selected = selection;
  if (isCut(tool)) wallHint.textContent = "Drag along a room edge or solid wall.";
  highlightTool(tool);
  canvas.style.cursor = tool === "select" ? "default" : "crosshair";
  empty.querySelector("h2").textContent = {
    room: "Draw your first room", solid: "Draw a solid block",
    overhang: "Draw an overhang", door: "Draw a wall first", opening: "Draw a wall first",
    outlet: "Place an outlet", select: "Choose a drawing tool",
    furniture: "Draw your furniture", ruler: "Measure a distance"
  }[tool];
  const hints = {
    ruler: "Drag between two points to measure in cm.",
    outlet: "Click or drag along a wall, then set the length."
  };
  empty.querySelector("p").textContent = isCut(tool) ? "Use Room or Solid to create a wall."
    : hints[tool] ?? "Drag on the grid, then enter the exact size.";
  render();
}

setupToolbar(next => {
  cancelGesture();
  setTool(next);
});

function fitPlan() {
  const { clientWidth: width, clientHeight: height } = canvas;
  scene.zoom = 1;
  scene.origin = { x: 0, y: 0 };
  if (scene.items.length) {
    let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity;
    for (const item of scene.items) {
      if (isCut(item.type)) continue;
      const r = bounds(item);
      left = Math.min(left, r.x);
      top = Math.min(top, r.y);
      right = Math.max(right, r.x + r.w);
      bottom = Math.max(bottom, r.y + r.h);
    }
    scene.zoom = Math.max(minZoom, Math.min(1, width * 0.8 / (right - left), height * 0.65 / (bottom - top)));
    scene.origin.x = (width - (left + right) * scene.zoom) / 2;
    scene.origin.y = (height - (top + bottom) * scene.zoom) / 2;
  }
  setTool(scene.items.length ? "select" : "room");
}

function zoomAt(factor, x = canvas.clientWidth / 2, y = canvas.clientHeight / 2) {
  if (gesture) return;
  const next = Math.min(4, Math.max(minZoom, scene.zoom * factor));
  scene.origin.x = x - (x - scene.origin.x) * next / scene.zoom;
  scene.origin.y = y - (y - scene.origin.y) * next / scene.zoom;
  scene.zoom = next;
  render();
}

minus.onclick = () => zoomAt(1 / 1.25);
plus.onclick = () => zoomAt(1.25);
canvas.onwheel = event => {
  event.preventDefault();
  zoomAt(event.deltaY < 0 ? 1.1 : 1 / 1.1, event.offsetX, event.offsetY);
};

rotate.onpointerdown = event => {
  if (gesture || event.button !== 0) return;
  const rect = canvas.getBoundingClientRect();
  canvas.setPointerCapture(event.pointerId);
  gesture = {
    kind: "rotate", pointerId: event.pointerId, moved: false,
    x: event.clientX - rect.left, y: event.clientY - rect.top, before: { ...scene.selected }
  };
  canvas.style.cursor = "grabbing";
};

canvas.onpointerdown = event => {
  if (gesture || event.button !== 0) return;
  document.activeElement.blur();
  const { offsetX: x, offsetY: y, pointerId } = event;
  canvas.setPointerCapture(pointerId);
  const handle = handleAt(x, y);
  if (tool === "ruler") {
    const start = worldPoint(x, y);
    measurement = { start, end: start };
    gesture = { kind: "measure" };
  } else if (tool !== "select") {
    gesture = { kind: "draw", anchor: gridPoint(x, y) };
    if (tool === "outlet") scene.selected = { type: tool, ...gesture.anchor, w: minLength, h: 0 };
  } else if (handle >= 0 && isCut(scene.selected.type)) {
    gesture = { kind: "resize", before: { ...scene.selected }, handle };
  } else if (handle >= 0) {
    const opposite = scene.selected.type === "outlet" ? (1 - handle) * 2 : (handle + 2) % 4;
    gesture = { kind: "resize", anchor: corners(scene.selected)[opposite], before: { ...scene.selected }, handle };
  } else {
    const hits = hitsAt(x, y);
    const index = hits[0]?.type === "furniture" && scene.selected?.type !== "furniture"
      ? -1 : hits.indexOf(scene.selected);
    scene.selected = hits[index] ?? hits[0] ?? null;
    gesture = scene.selected
      ? { kind: "move", before: { ...scene.selected }, onClick: hits[(index + 1) % hits.length] }
      : { kind: "pan", before: { ...scene.origin } };
  }
  Object.assign(gesture, { x, y, pointerId, moved: false });
  render();
};

canvas.onpointermove = event => {
  const { offsetX: x, offsetY: y } = event;
  if (!gesture) {
    if (tool !== "select") return;
    const handle = handleAt(x, y);
    if (handle < 0) canvas.style.cursor = hitsAt(x, y).length ? "move" : "grab";
    else if (isCut(scene.selected.type)) canvas.style.cursor = horizontal(scene.selected.side) ? "ew-resize" : "ns-resize";
    else if (scene.selected.type === "outlet") canvas.style.cursor = scene.selected.w ? "ew-resize" : "ns-resize";
    else canvas.style.cursor = handle % 2 ? "nesw-resize" : "nwse-resize";
    return;
  }
  if (gesture.pointerId !== event.pointerId) return;
  const dx = x - gesture.x;
  const dy = y - gesture.y;
  if (!gesture.moved && Math.hypot(dx, dy) < 3) return;
  gesture.moved = true;
  const { kind, before, anchor } = gesture;
  if (kind === "measure") {
    measurement.end = worldPoint(x, y);
  } else if (kind === "rotate") {
    scene.selected.angle = rotationAngle(screenRect(before), gesture, { x, y }, !event.altKey);
  } else if (kind === "pan") {
    scene.origin = { x: before.x + dx, y: before.y + dy };
    canvas.style.cursor = "grabbing";
  } else if (isCut(tool)) {
    const wall = wallAt(gesture.x, gesture.y, Math.abs(dx) >= Math.abs(dy));
    scene.selected = null;
    if (wall) {
      const start = wallOffset(wall, anchor);
      const end = wallOffset(wall, gridPoint(x, y));
      if (end !== start) {
        scene.selected = { type: tool, ...wall, offset: Math.min(start, end), width: Math.abs(end - start) };
      }
    }
  } else if (isCut(before?.type)) {
    if (kind === "move") {
      const delta = horizontal(before.side) ? dx : dy;
      moveCut(scene.selected, before.offset + Math.round(delta / scene.zoom));
    } else {
      const end = wallOffset(before, gridPoint(x, y));
      const fixed = gesture.handle ? before.offset : before.offset + before.width;
      if (end !== fixed) {
        scene.selected.offset = Math.min(fixed, end);
        scene.selected.width = Math.abs(end - fixed);
      }
    }
  } else if (kind === "move" && before.angle) {
    scene.selected.x = before.x + Math.round(dx / scene.zoom);
    scene.selected.y = before.y + Math.round(dy / scene.zoom);
  } else if (kind === "move") {
    scene.selected.x = Math.abs(dx) < 3 ? before.x : snap(before.x + dx / scene.zoom, "x", scene.selected.w);
    scene.selected.y = Math.abs(dy) < 3 ? before.y : snap(before.y + dy / scene.zoom, "y", scene.selected.h);
  } else if (kind === "resize" && before.angle) {
    const box = resizeRotated(anchor, worldPoint(x, y), before.angle);
    if (box.w && box.h) Object.assign(scene.selected, box);
  } else if (scene.selected?.type === "outlet") {
    const horizontal = before ? before.w > 0 : Math.abs(dx) >= Math.abs(dy);
    const direction = before ? (gesture.handle ? 1 : -1) : (horizontal ? dx : dy);
    Object.assign(scene.selected, outletBox(anchor, gridPoint(x, y), horizontal, direction));
  } else {
    const end = gridPoint(x, y);
    const box = {
      x: Math.min(anchor.x, end.x), y: Math.min(anchor.y, end.y),
      w: Math.abs(end.x - anchor.x), h: Math.abs(end.y - anchor.y)
    };
    if (kind === "draw") {
      scene.selected = box.w && box.h ? { type: tool, ...box } : null;
      if (scene.selected && tool === "furniture") {
        Object.assign(scene.selected, { color: "Sand", name: "", angle: 0 });
      }
    } else if (box.w && box.h && fitsCuts(scene.selected, box.w, box.h)) Object.assign(scene.selected, box);
  }
  render();
};

canvas.onpointerup = event => {
  if (gesture?.pointerId !== event.pointerId) return;
  const { kind, moved, onClick } = gesture;
  gesture = null;
  if (kind === "measure") {
    if (!moved) measurement = null;
    render();
  } else if (kind === "draw") {
    if (!scene.selected) {
      if (isCut(tool)) wallHint.textContent = "Start on a wall and drag along it.";
      return;
    }
    scene.items.push(scene.selected);
    setTool("select", scene.selected);
    save();
  } else {
    if (kind === "move" && !moved) scene.selected = onClick;
    if (moved && kind !== "pan") save();
    render();
  }
};

function cancelGesture() {
  if (!gesture) return;
  if (gesture.kind === "measure") measurement = null;
  else if (gesture.kind === "draw") scene.selected = null;
  else if (gesture.kind === "pan") scene.origin = gesture.before;
  else Object.assign(scene.selected, gesture.before);
  gesture = null;
  render();
}

canvas.onlostpointercapture = event => {
  if (gesture?.pointerId === event.pointerId) cancelGesture();
};

for (const input of [widthInput, heightInput, lengthInput]) {
  function dimension() {
    if (isCut(scene.selected.type)) return "width";
    return input === heightInput || (input === lengthInput && !scene.selected.w) ? "h" : "w";
  }
  input.onfocus = () => input.select();
  input.onkeydown = event => {
    if (event.key === "Escape") input.value = scene.selected[dimension()];
    if (event.key === "Enter" || event.key === "Escape") input.blur();
  };
  input.onblur = () => {
    if (!scene.selected) return;
    const key = dimension();
    const value = input.valueAsNumber;
    const start = key === "width" ? scene.selected.offset : key === "w" ? scene.selected.x : scene.selected.y;
    if (!Number.isSafeInteger(value) || !Number.isSafeInteger(start + value) || value < Number(input.min)) {
      input.value = scene.selected[key];
      alert(`Enter a whole number of at least ${input.min} cm.`);
      return;
    }
    if (key === "width" && start + value > wallLength(scene.selected)) {
      input.value = scene.selected.width;
      alert(`Only ${wallLength(scene.selected) - start} cm remain on this wall.`);
      return;
    }
    if (!fitsCuts(scene.selected, key === "w" ? value : scene.selected.w, key === "h" ? value : scene.selected.h)) {
      input.value = scene.selected[key];
      alert("Move or resize the door or opening first.");
      return;
    }
    scene.selected[key] = value;
    save();
    render();
  };
}

function deleteSelected() {
  if (!scene.selected || gesture) return;
  const wall = scene.items.indexOf(scene.selected);
  const remaining = scene.items.filter(r => r !== scene.selected && r.wall !== wall);
  const indices = new Map(remaining.map((r, i) => [r, i]));
  for (const r of remaining) {
    if (isCut(r.type)) r.wall = indices.get(scene.items[r.wall]);
  }
  scene.items = remaining;
  setTool(scene.items.length ? "select" : "room");
  save();
}

document.querySelector("#delete").onclick = deleteSelected;
document.addEventListener("keydown", event => {
  if (event.target instanceof HTMLInputElement) return;
  if (event.key === "Escape") {
    cancelGesture();
    setTool("select");
  }
  if (!scene.selected || gesture) return;
  if (event.key === "Delete" || event.key === "Backspace") deleteSelected();
  if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(event.key)) {
    event.preventDefault();
    const dx = Number(event.key === "ArrowRight") - Number(event.key === "ArrowLeft");
    const dy = Number(event.key === "ArrowDown") - Number(event.key === "ArrowUp");
    if (isCut(scene.selected.type)) moveCut(scene.selected, scene.selected.offset + (horizontal(scene.selected.side) ? dx : dy));
    else {
      scene.selected.x += dx;
      scene.selected.y += dy;
    }
    save();
    render();
  }
});

setupImport(fitPlan);
load();
let viewport;
new ResizeObserver(() => {
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  canvas.width = Math.round(width * devicePixelRatio);
  canvas.height = Math.round(height * devicePixelRatio);
  ctx.scale(devicePixelRatio, devicePixelRatio);
  if (viewport && scene.items.length) {
    scene.origin.x += (width - viewport.width) / 2;
    scene.origin.y += (height - viewport.height) / 2;
    render();
  } else {
    fitPlan();
  }
  viewport = { width, height };
}).observe(canvas);
