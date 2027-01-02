// Ported from the site (tests/whiteboard-sheet.test.ts): the same cases against the ported module; below them the app's own insets.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import test from "node:test";
import { parseBoardRegion, parseImageData, parseStrokeData, screenToWorld, type TextData } from "@/domain/whiteboard";
import {
  clampSheetView,
  clampShift,
  clampToSheet,
  copyShift,
  fitCardOnSheet,
  fitImageOnSheet,
  followSheetView,
  isOnSheet,
  isWholeSheet,
  maxSheetScale,
  placeCardOnSheet,
  resizeSheetView,
  SHEET,
  SHEET_BLEED,
  SHEET_CELL,
  sheetGridPath,
  sheetPart,
  sheetTopLine,
  showSheetPart,
  wholeSheetView,
  wideSheetView
} from "@/domain/whiteboard-sheet";
import { boardInsets } from "@/screens/board/board-insets";

// Страница доски — лист А4 в клетку 5 мм (решение владельца 01.01.2027).
const PHONE = { width: 375, height: 667 };
const TABLET = { width: 768, height: 1024 };
const DESKTOP = { width: 1440, height: 900 };
const SCREENS = [PHONE, { width: 320, height: 568 }, { width: 812, height: 375 }, TABLET, { width: 1180, height: 820 }, DESKTOP];

test("лист — А4 стоймя, в ширину 42 клетки по 5 мм", () => {
  assert.equal(SHEET.width / SHEET.height, 210 / 297);
  assert.equal(SHEET.width / SHEET_CELL, 210 / 5);
  assert.equal(sheetGridPath().match(/V/g)?.length, 41);
  assert.equal(sheetGridPath().match(/H/g)?.length, 59);
});

test("за край листа не пишется, кто бы ни прислал линию: дальше полей она обрезается", () => {
  const line = parseStrokeData({ tool: "pen", color: "#000000", width: 4, points: [10, 10, 5000, 20, -900, 9000] });

  assert.deepEqual(line?.points, [10, 10, SHEET.width + SHEET_BLEED, 20, -SHEET_BLEED, SHEET.height + SHEET_BLEED]);
  assert.equal(isOnSheet(0, 0) && isOnSheet(840, 1188), true);
  assert.equal(isOnSheet(-1, 5) || isOnSheet(5, 1189), false);
  assert.deepEqual(clampToSheet(-5, 2000), { x: 0, y: 1188 });
});

test("картинка — целиком на листе: большая уменьшается без искажений, у края придвигается", () => {
  assert.deepEqual(fitImageOnSheet({ x: 100, y: 100, w: 300, h: 200 }), { x: 100, y: 100, w: 300, h: 200 });
  assert.deepEqual(fitImageOnSheet({ x: 700, y: -50, w: 300, h: 200 }), { x: 540, y: 0, w: 300, h: 200 });
  assert.deepEqual(parseImageData({ x: 0, y: 0, w: 1680, h: 840 }), { x: 0, y: 0, w: 840, h: 420 });
});

test("перенос и увеличение останавливаются у края; уже вылезшее можно только вернуть", () => {
  const box = { minX: 700, minY: 100, maxX: 800, maxY: 200 };

  assert.deepEqual(clampShift(box, 500, -500), { dx: 40, dy: -100 });
  assert.deepEqual(clampShift(box, -50, 30), { dx: -50, dy: 30 });
  assert.deepEqual(clampShift({ minX: -30, minY: 0, maxX: 70, maxY: 50 }, -10, 0), { dx: 0, dy: 0 });
  assert.deepEqual(clampShift({ minX: -30, minY: 0, maxX: 70, maxY: 50 }, 15, 0), { dx: 15, dy: 0 });
  assert.equal(maxSheetScale(box), 1.4);
  assert.equal(maxSheetScale({ minX: 800, minY: 0, maxX: 860, maxY: 10 }), 1);
});

test("копия не ложится точно на оригинал и у нижнего правого угла", () => {
  assert.deepEqual(copyShift({ minX: 100, minY: 100, maxX: 200, maxY: 200 }, 24), { dx: 24, dy: 24 });
  assert.deepEqual(copyShift({ minX: 700, minY: 1100, maxX: 835, maxY: 1180 }, 24), { dx: -24, dy: -24 });
});

test("условие ложится на лист целиком: у низа поднимается, длиннее листа — мельче", () => {
  const card: TextData = { x: 400, y: 1000, text: "№ 1", color: "#000000", size: 16, card: true, w: 560 };
  const low = fitCardOnSheet(card, { minX: 400, minY: 1000, maxX: 960, maxY: 1400 });

  assert.deepEqual([low.x, low.y, low.size], [260, 768, 16]);

  const long = fitCardOnSheet(card, { minX: 400, minY: 1000, maxX: 960, maxY: 1000 + 2296 });
  assert.deepEqual([long.y, long.size], [20, 8]);
  // Помещается — не трогаем.
  const fine = { ...card, x: 100, y: 200 };
  assert.deepEqual(fitCardOnSheet(fine, { minX: 100, minY: 200, maxX: 660, maxY: 500 }), fine);
});

test("условие встаёт сверху на свободное место, а не поверх написанного", () => {
  const card: TextData = { x: 40, y: 20, text: "№ 1", color: "#000000", size: 16, card: true, w: 560 };
  const box = { minX: 40, minY: 20, maxX: 600, maxY: 74 };
  const line = (minY: number, maxY: number, minX = 60, maxX = 400) => ({ minX, minY, maxX, maxY });

  // Пустой лист — самый верх.
  assert.deepEqual(placeCardOnSheet(card, box, [], 0), card);
  // Сверху уже пишут — под записью.
  assert.equal(placeCardOnSheet(card, box, [line(30, 70), line(90, 140)], 0).y, 160);
  // Запись справа от карточки не мешает.
  assert.equal(placeCardOnSheet(card, box, [line(30, 70, 640, 800)], 0).y, 20);
  // Смотрят на середину листа — туда и кладём, а не на невидимый верх.
  assert.equal(placeCardOnSheet(card, box, [], 611).y, 620);
  // Ниже места нет — сверху, если там пусто.
  assert.equal(placeCardOnSheet(card, box, [line(600, 1180)], 611).y, 20);
  // Исписан весь лист — туда, куда смотрят.
  assert.equal(placeCardOnSheet(card, box, [line(0, 1188)], 611).y, 620);
  // Длинное условие уменьшается и остаётся на листе.
  const long = placeCardOnSheet(card, { ...box, maxY: 20 + 2296 }, [], 400);
  assert.deepEqual([long.y, long.size], [20, 8]);
});

test("карточка ушла под панели или за край — лист докручивается, на виду — стоит", () => {
  const view = wideSheetView(DESKTOP);
  const top = { minX: 40, minY: 20, maxX: 600, maxY: 80 };
  const below = { minX: 40, minY: 1000, maxX: 600, maxY: 1100 };

  assert.equal(showSheetPart(view, top, DESKTOP), view);

  const shown = showSheetPart(view, below, DESKTOP);
  assert.ok(sheetTopLine(shown, DESKTOP) <= 1000 && screenToWorld(shown, 0, DESKTOP.height - 136).y >= 1100);
  assert.equal(shown.scale, view.scale);
});

test("рамка «Сдать» — только по листу: мимо листа сдавать нечего", () => {
  assert.deepEqual(parseBoardRegion(0, { minX: -300, minY: 100, maxX: 400, maxY: 9000 }), {
    page: 0,
    box: { minX: 0, minY: 100, maxX: 400, maxY: SHEET.height }
  });
  assert.equal(parseBoardRegion(0, { minX: -300, minY: 100, maxX: -20, maxY: 400 }), null);
  assert.equal(sheetPart({ minX: 900, minY: 0, maxX: 1000, maxY: 50 }), null);
});

test("лист открывается во всю ширину с верхней строки, но не крупнее натурального", () => {
  for (const size of SCREENS) {
    const view = wideSheetView(size);
    const right = view.x + SHEET.width * view.scale;

    assert.ok(view.scale <= 1 && view.x >= 0 && right <= size.width, `${size.width}×${size.height}`);
    assert.ok(screenToWorld(view, size.width / 2, 90).y < 60, "видна верхняя строка");
  }

  assert.equal(wideSheetView(DESKTOP).scale, 1);
  assert.equal(Math.round(wideSheetView(PHONE).scale * 100), 42);
});

test("«лист целиком» виден весь и не уходит под панели", () => {
  for (const size of SCREENS) {
    const view = wholeSheetView(size);

    assert.ok(view.x >= 0 && view.x + SHEET.width * view.scale <= size.width);
    assert.ok(view.y >= 50 && view.y + SHEET.height * view.scale <= size.height - 90, `${size.width}×${size.height}`);
    assert.equal(isWholeSheet(view, size), true);
  }

  assert.equal(isWholeSheet(wideSheetView(DESKTOP), DESKTOP), false);
});

test("вид не уезжает с листа: мельче целого листа и мимо него не бывает", () => {
  for (const size of SCREENS) {
    for (const view of [
      { x: 99_999, y: 99_999, scale: 2 },
      { x: -99_999, y: -99_999, scale: 2 },
      { x: 0, y: 0, scale: 0.01 }
    ]) {
      const shown = clampSheetView(view, size);
      const center = screenToWorld(shown, size.width / 2, size.height / 2);

      assert.ok(isOnSheet(center.x, center.y), `${size.width}×${size.height}`);
      assert.ok(shown.scale >= wholeSheetView(size).scale);
      // Повторно ничего не меняет: иначе лист дрожал бы на каждом кадре.
      assert.deepEqual(clampSheetView(shown, size), shown);
    }
  }
});

test("следят за учителем: на экране то же место листа, и верхняя строка не под панелями", () => {
  for (const size of SCREENS) {
    for (const part of [
      { minX: 0, minY: 0, maxX: 840, maxY: 824 },
      { minX: 200, minY: 300, maxX: 500, maxY: 620 }
    ]) {
      const view = followSheetView(part, size);
      const from = screenToWorld(view, 0, 50);
      const to = screenToWorld(view, size.width, size.height);

      assert.ok(from.x <= part.minX && from.y <= part.minY, `${size.width}×${size.height}`);
      assert.ok(to.x >= part.maxX - 0.01 && to.y >= part.maxY - 0.01, `${size.width}×${size.height}`);
    }
  }
});

test("поворот планшета: лист во всю ширину таким и остаётся, и строка под рукой — та же", () => {
  const turned = { width: TABLET.height, height: TABLET.width };
  const reading = clampSheetView({ ...wideSheetView(TABLET), y: -100 }, TABLET);
  const after = resizeSheetView(reading, TABLET, turned);

  assert.equal(after.scale, wideSheetView(turned).scale);
  assert.ok(Math.abs(screenToWorld(after, 0, 76).y - screenToWorld(reading, 0, 76).y) < 1);
  assert.equal(isWholeSheet(resizeSheetView(wholeSheetView(TABLET), TABLET, turned), turned), true);
  // Свой масштаб не трогаем.
  assert.equal(resizeSheetView(clampSheetView({ x: 0, y: 0, scale: 2 }, TABLET), TABLET, turned).scale, 2);
});

// ── [MOBILE] the islands of the app (docs/spec/101-sync-contract.md §3.3) ──

/** width, height, safe area, whole %, full width %, board units in the room at full width (`null` — all of the sheet: both views are one). */
const WINDOWS: readonly (readonly [number, number, number, number, number, number, number | null])[] = [
  [320, 568, 20, 0, 30, 36, 995],
  [360, 480, 24, 0, 27, 41, 781],
  [375, 667, 20, 0, 39, 43, 1074],
  [402, 874, 62, 34, 46, 46, null],
  [430, 932, 59, 34, 49, 49, null],
  [768, 1024, 24, 20, 65, 89, 876],
  [820, 1180, 24, 20, 78, 95, 984],
  [1024, 768, 24, 20, 44, 100, 520],
  [1180, 820, 24, 20, 48, 100, 572]
];

test("[MOBILE] in every window the sheet stands between the islands, whole and at full width", () => {
  for (const [width, height, top, bottom, whole, wide, units] of WINDOWS) {
    const name = `${width} × ${height}`;
    const phone = width < 768;
    const insets = boardInsets({ height, safe: { top, bottom }, phone });
    const size = { width, height, insets };
    const room = height - insets.top - insets.bottom;
    const both = [wholeSheetView(size), wideSheetView(size)] as const;

    assert.deepEqual(both.map((view) => Math.round(view.scale * 100)), [whole, wide], name);
    assert.equal(units === null, isWholeSheet(both[1], size), name);
    if (units !== null) assert.equal(Math.round(room / both[1].scale), units, name);
    for (const view of both) {
      assert.ok(view.x >= insets.side - 0.01 && view.x + SHEET.width * view.scale <= width - insets.side + 0.01, name);
      assert.ok(view.y >= insets.top - 0.01, `${name}: the first line is not under the islands`);
    }
    assert.ok(both[0].y + SHEET.height * both[0].scale <= height - insets.bottom + 0.01, `${name}: nor is the last`);
    assert.equal(both[1].y, units === null ? both[0].y : insets.top, name);
  }
});

test("[MOBILE] what the column over the tools takes more lets the sheet scroll further and moves nothing", () => {
  const size = { width: 375, height: 667, insets: boardInsets({ height: 667, safe: { top: 20, bottom: 0 }, phone: true }) };
  const view = wideSheetView(size);
  const end = { ...view, y: -99_999 };

  assert.deepEqual(clampSheetView(view, { ...size, below: 52 }), view);
  assert.equal(clampSheetView(end, size).y - clampSheetView(end, { ...size, below: 52 }).y, 52);
});

test("[MOBILE] turned and turned back from what was done, not from the window between: the view is the same", () => {
  const upright = { width: 820, height: 1180, insets: boardInsets({ height: 1180, safe: { top: 24, bottom: 20 }, phone: false }) };
  const half = { width: 405, height: 1180, insets: boardInsets({ height: 1180, safe: { top: 24, bottom: 20 }, phone: true }) };
  const seen = clampSheetView({ ...wideSheetView(upright), y: 40 }, upright);

  // In half a window the sheet at full width IS the whole sheet: the way back through it would end in the whole sheet.
  assert.equal(isWholeSheet(resizeSheetView(seen, upright, half), half), true);
  assert.deepEqual(resizeSheetView(seen, upright, upright), seen);
});
