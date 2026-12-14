import test from "node:test";
import assert from "node:assert/strict";
import { corners, resizeRotated, rotationAngle, rotationHandle } from "../src/geometry.js";
import { parsePlan, serialize } from "../src/plan.js";
import { hitsAt, scene } from "../src/scene.js";

const desk = { type: "furniture", x: 40, y: 80, w: 120, h: 40, angle: 0, color: "Sage", name: "Desk" };

test("rotation snaps to quarter turns, including the wrap to zero", () => {
  const start = rotationHandle(desk);
  const nearRight = { x: 200, y: 97 };
  assert.equal(rotationAngle(desk, start, nearRight, true), 90);
  assert.equal(rotationAngle(desk, start, nearRight, false), 88.3);
  assert.equal(rotationAngle(desk, start, { x: 98, y: 0 }, true), 0);
  assert.equal(rotationAngle(desk, start, { x: 150, y: 50 }, true), 45);
});

test("rotated corners are selectable, but the old unrotated bounds are not", () => {
  const rotated = { ...desk, angle: 90 };
  scene.items = [rotated];
  assert.deepEqual(hitsAt(100, 50), [rotated]);
  assert.deepEqual(hitsAt(45, 100), []);
});

test("resizing keeps the opposite rotated corner fixed to cm precision", () => {
  const rotated = { ...desk, angle: 33 };
  const anchor = corners(rotated)[0];
  const end = { x: 175, y: 186 };
  const box = resizeRotated(anchor, end, rotated.angle);
  const [first, , last] = corners({ ...rotated, ...box });
  assert.ok(Math.hypot(first.x - anchor.x, first.y - anchor.y) < 1);
  assert.ok(Math.hypot(last.x - end.x, last.y - end.y) < 1.5);
});

test("furniture survives JSON round trips and only accepts palette colors", () => {
  const plan = [{ ...desk, name: "\u4e66\u684c", angle: 142.7 }];
  assert.deepEqual(parsePlan(serialize(plan)), plan);
  assert.throws(() => parsePlan(serialize([{ ...desk, color: "#abcdef" }])), /Invalid furniture/);
  assert.throws(() => parsePlan(serialize([{ ...desk, angle: 360 }])), /Invalid furniture/);
});
