// Ported from the site (tests/whiteboard-select.test.ts): the same cases against the ported modules.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import test from "node:test";
import { itemBounds, parseStrokeData, parseTextData, type WhiteboardItem } from "@/domain/whiteboard";
import {
  itemsInMarquee,
  laserTrailPath,
  normalizeBox,
  parsePresenceUpdate,
  presenceColor,
  presenceInitials,
  presenceLabel,
  recolorItemData,
  scaleItemData,
  shapePoints,
  straightPath,
  topStrokeAt,
  translateItemData
} from "@/domain/whiteboard-select";

const stroke = (id: string, points: number[]): WhiteboardItem => ({
  id,
  page: 0,
  kind: "STROKE",
  authorId: "u1",
  data: { tool: "pen", color: "#000000", width: 2, points },
  createdAt: "2026-12-16T10:00:00.000Z"
});

test("фигуры: прямоугольник замкнут, Shift делает квадрат и шаг 45° у прямой", () => {
  assert.deepEqual(shapePoints("rect", 10, 10, 40, 30), [10, 10, 40, 10, 40, 30, 10, 30, 10, 10]);
  assert.deepEqual(shapePoints("rect", 0, 0, 40, 10, true), [0, 0, 40, 0, 40, 40, 0, 40, 0, 0]);
  const [, , ex, ey] = shapePoints("line", 0, 0, 100, 10, true);
  assert.equal(ey, 0);
  assert.equal(ex, 100.5);
  const ellipse = shapePoints("ellipse", 0, 0, 100, 50);
  assert.deepEqual(ellipse.slice(0, 2), ellipse.slice(-2));
  assert.equal(shapePoints("triangle", 0, 0, 10, 10).length, 8);
});

test("стрелка рисуется с наконечником, фигура — без сглаживания", () => {
  assert.equal(straightPath([0, 0, 10, 0, 10, 10]), "M0 0L10 0L10 10");
  assert.match(straightPath([0, 0, 100, 0], true, 2), /^M0 0L100 0M.+L100 0L.+$/);
});

test("рамка выделяет задетое: линию через рамку, но не большой круг вокруг рамки", () => {
  const through = stroke("through", [0, 50, 100, 50]);
  const ring = stroke("ring", shapePoints("ellipse", -200, -200, 300, 300));
  const outside = stroke("outside", [500, 500, 600, 600]);
  const image: WhiteboardItem = { id: "img", page: 0, kind: "IMAGE", authorId: "u1", data: { x: 40, y: 40, w: 100, h: 100 }, createdAt: "" };
  const box = normalizeBox(60, 60, 30, 30);
  assert.deepEqual(itemsInMarquee([through, ring, outside, image], box, itemBounds).sort(), ["img", "through"]);
});

test("клик выбирает верхнюю линию под точкой, мимо линий — ничего", () => {
  const strokes = [stroke("lower", [0, 0, 100, 0]), stroke("upper", [50, -50, 50, 50]), stroke("away", [0, 90, 100, 90])];
  assert.equal(topStrokeAt(strokes, 50, 2, 8), "upper");
  assert.equal(topStrokeAt(strokes, 10, 2, 8), "lower");
  assert.equal(topStrokeAt(strokes, 10, 45, 8), null);
});

test("перенос и масштаб группы меняют данные так, как их примет сервер", () => {
  const line = stroke("a", [0, 0, 10, 10]);
  assert.deepEqual((translateItemData(line, 5, -5) as { points: number[] }).points, [5, -5, 15, 5]);

  const scaled = scaleItemData(line, 0, 0, 2) as { points: number[]; width: number };
  assert.deepEqual(scaled.points, [0, 0, 20, 20]);
  assert.equal(scaled.width, 4);
  assert.ok(parseStrokeData(scaled));

  const text = { x: 10, y: 10, text: "ответ", color: "#000000", size: 22, card: true as const };
  const bigger = scaleItemData({ kind: "TEXT", data: text }, 0, 0, 2) as typeof text;
  assert.deepEqual(bigger, { ...text, x: 20, y: 20, size: 44 });
  assert.ok(parseTextData(bigger));

  assert.deepEqual(scaleItemData({ kind: "IMAGE", data: { x: 10, y: 10, w: 100, h: 50 } }, 10, 10, 0.5), { x: 10, y: 10, w: 50, h: 25 });
  // Толщина и размер не выходят за пределы, которые проверяет сервер.
  assert.equal((scaleItemData({ kind: "STROKE", data: { ...line.data, width: 70 } as never }, 0, 0, 5) as { width: number }).width, 80);
});

test("перекрасить можно линию и текст, но не картинку", () => {
  assert.equal((recolorItemData(stroke("a", [0, 0]), "#e03131") as { color: string }).color, "#e03131");
  assert.equal(recolorItemData({ kind: "IMAGE", data: { x: 0, y: 0, w: 10, h: 10 } }, "#e03131"), null);
});

test("фигура сохраняется при разборе данных", () => {
  const shape = parseStrokeData({ tool: "pen", color: "#000000", width: 2, points: [0, 0, 1, 1], straight: true, arrow: true });
  assert.equal(shape?.straight, true);
  assert.equal(shape?.arrow, true);
});

test("присутствие: цвет участника постоянный, подпись короткая", () => {
  assert.equal(presenceColor("user-1"), presenceColor("user-1"));
  assert.equal(presenceLabel("Анна Петрова"), "Анна П.");
  assert.equal(presenceLabel("Илья"), "Илья");
  assert.equal(presenceInitials("анна петрова"), "АП");
});

test("присутствие: позиция и вид проверяются, мусор отклоняется", () => {
  assert.deepEqual(parsePresenceUpdate({ page: 0, x: 1.26, y: 2, laser: true, trail: [{ s: 3, p: [1, 1, 2, 2] }] }, 30), {
    page: 0,
    x: 1.3,
    y: 2,
    laser: true,
    trail: [{ s: 3, p: [1, 1, 2, 2] }],
    view: null
  });
  assert.equal(parsePresenceUpdate({ page: 0, x: 1, y: 1, trail: [{ s: 1, p: [1, 2, 3] }] }, 30), null);
  assert.equal(parsePresenceUpdate({ page: 0, x: 1, y: 1, trail: [{ s: 1, p: new Array(202).fill(1) }] }, 30), null);
  assert.equal(parsePresenceUpdate({ page: 0, x: 1, y: 1, trail: [1, 2] }, 30), null);
  assert.deepEqual(parsePresenceUpdate({ page: 1, x: null, y: null, view: { minX: 0, minY: 0, maxX: 800, maxY: 600 } }, 30), {
    page: 1,
    x: null,
    y: null,
    laser: false,
    trail: [],
    view: { minX: 0, minY: 0, maxX: 800, maxY: 600 }
  });
  assert.equal(parsePresenceUpdate({ page: 0, x: 1 }, 30), null);
  assert.equal(parsePresenceUpdate({ page: 40, x: 1, y: 1 }, 30), null);
  assert.equal(parsePresenceUpdate({ page: 0, x: 1, y: 1, view: { minX: 5, minY: 0, maxX: 1, maxY: 1 } }, 30), null);
  assert.equal(parsePresenceUpdate({ page: 0, x: Number.NaN, y: 1 }, 30), null);
});

test("указка: разные касания не соединяются, тап — точка", () => {
  assert.equal(
    laserTrailPath([{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 50, y: 50, brk: true }, { x: 90, y: 90, brk: true }, { x: 95, y: 90 }]),
    "M0 0L10 0M50 50l0.01 0M90 90L95 90"
  );
  assert.equal(laserTrailPath([{ x: 5, y: 5 }]), "M5 5l0.01 0");
  assert.equal(laserTrailPath([]), "");
});
