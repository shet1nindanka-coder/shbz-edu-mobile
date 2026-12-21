// Ported 1:1 from the site (tests/photo-crop.test.ts): the geometry of the photo crop (docs/spec/93-sync-student.md
// §3.5, §6; 94 R19).
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import test from "node:test";
import assert from "node:assert/strict";
import {
  clampCropRect,
  containSize,
  cropOutputSize,
  cropQueuePlan,
  cropSourceRect,
  cropToFractions,
  cropToPixels,
  dragCropRect,
  FULL_CROP,
  isUntouchedCrop,
  nextQuarterTurn,
  rotateCropClockwise,
  rotatedSize,
  type CropRect,
  type QuarterTurn
} from "../src/domain/photo-crop";

const near = (actual: CropRect, expected: CropRect) => {
  for (const key of ["x", "y", "width", "height"] as const) {
    assert.ok(Math.abs(actual[key] - expected[key]) < 1e-9, `${key}: ${actual[key]} ≠ ${expected[key]}`);
  }
};

test("поворот: четыре четверти по кругу, размер на 90° и 270° меняет стороны", () => {
  assert.equal(nextQuarterTurn(0), 90);
  assert.equal(nextQuarterTurn(270), 0);
  assert.deepEqual(rotatedSize({ width: 4000, height: 3000 }, 90), { width: 3000, height: 4000 });
  assert.deepEqual(rotatedSize({ width: 4000, height: 3000 }, 180), { width: 4000, height: 3000 });
  assert.deepEqual(rotatedSize({ width: 4000, height: 3000 }, 270), { width: 3000, height: 4000 });
});

test("rotateCropClockwise: рамка поворачивается вместе с фото, четыре поворота возвращают её", () => {
  const rect = { x: 0.1, y: 0.2, width: 0.3, height: 0.5 };
  // Верхний левый угол уходит вправо: x = 1 − (y + h).
  near(rotateCropClockwise(rect), { x: 0.3, y: 0.1, width: 0.5, height: 0.3 });

  let turned = rect;
  for (let step = 0; step < 4; step += 1) {
    turned = rotateCropClockwise(turned);
  }
  near(turned, rect);
  near(rotateCropClockwise(FULL_CROP), FULL_CROP);
});

test("containSize: фото вписывается в экран по центру с сохранением пропорций", () => {
  assert.deepEqual(containSize({ width: 4000, height: 3000 }, { width: 400, height: 600 }), {
    width: 400,
    height: 300,
    left: 0,
    top: 150
  });
  assert.deepEqual(containSize({ width: 0, height: 10 }, { width: 400, height: 600 }), {
    width: 0,
    height: 0,
    left: 0,
    top: 0
  });
});

test("доли ↔ пиксели экрана: перевод туда и обратно не меняет рамку", () => {
  const bounds = { width: 320, height: 480 };
  const rect = { x: 0.25, y: 0.5, width: 0.5, height: 0.25 };
  assert.deepEqual(cropToPixels(rect, bounds), { x: 80, y: 240, width: 160, height: 120 });
  near(cropToFractions(cropToPixels(rect, bounds), bounds), rect);
  assert.deepEqual(cropToFractions(rect, { width: 0, height: 0 }), FULL_CROP);
});

test("clampCropRect: рамка не выходит за фото и не меньше минимума", () => {
  const bounds = { width: 300, height: 200 };
  assert.deepEqual(clampCropRect({ x: -20, y: 150, width: 100, height: 100 }, bounds, 48), {
    x: 0,
    y: 100,
    width: 100,
    height: 100
  });
  assert.deepEqual(clampCropRect({ x: 10, y: 10, width: 5, height: 1000 }, bounds, 48), {
    x: 10,
    y: 0,
    width: 48,
    height: 200
  });
  // Фото меньше минимума — рамка во всё фото.
  assert.deepEqual(clampCropRect({ x: 5, y: 5, width: 1, height: 1 }, { width: 30, height: 20 }, 48), {
    x: 0,
    y: 0,
    width: 30,
    height: 20
  });
  assert.deepEqual(clampCropRect({ x: Number.NaN, y: 0, width: 50, height: 50 }, bounds, 48), {
    x: 0,
    y: 0,
    width: 50,
    height: 50
  });
});

test("dragCropRect: угол тянется до края фото и не ближе минимума к противоположному углу", () => {
  const bounds = { width: 300, height: 400 };
  const start = { x: 50, y: 50, width: 200, height: 300 };

  // Правый нижний угол наружу — упирается в край.
  assert.deepEqual(dragCropRect(start, "se", 500, 500, bounds, 48), { x: 50, y: 50, width: 250, height: 350 });
  // Левый верхний угол внутрь мимо правого нижнего — рамка не меньше 48.
  assert.deepEqual(dragCropRect(start, "nw", 1000, 1000, bounds, 48), { x: 202, y: 302, width: 48, height: 48 });
  // Левый верхний наружу — до нуля.
  assert.deepEqual(dragCropRect(start, "nw", -100, -100, bounds, 48), { x: 0, y: 0, width: 250, height: 350 });
});

test("dragCropRect: край меняет только свою сторону", () => {
  const bounds = { width: 300, height: 400 };
  const start = { x: 50, y: 50, width: 200, height: 300 };
  assert.deepEqual(dragCropRect(start, "e", -30, 99, bounds, 48), { x: 50, y: 50, width: 170, height: 300 });
  assert.deepEqual(dragCropRect(start, "n", 99, 20, bounds, 48), { x: 50, y: 70, width: 200, height: 280 });
  assert.deepEqual(dragCropRect(start, "w", -80, 0, bounds, 48), { x: 0, y: 50, width: 250, height: 300 });
  assert.deepEqual(dragCropRect(start, "s", 0, -400, bounds, 48), { x: 50, y: 50, width: 200, height: 48 });
});

test("dragCropRect: рамка двигается целиком и упирается в границы, не меняя размера", () => {
  const bounds = { width: 300, height: 400 };
  const start = { x: 50, y: 50, width: 200, height: 300 };
  assert.deepEqual(dragCropRect(start, "move", 10, -10, bounds), { x: 60, y: 40, width: 200, height: 300 });
  assert.deepEqual(dragCropRect(start, "move", 500, 500, bounds), { x: 100, y: 100, width: 200, height: 300 });
  assert.deepEqual(dragCropRect(start, "move", -500, -500, bounds), { x: 0, y: 0, width: 200, height: 300 });
});

test("isUntouchedCrop: рамка во всё фото без поворота — обрезки нет", () => {
  assert.equal(isUntouchedCrop(FULL_CROP, 0), true);
  assert.equal(isUntouchedCrop({ x: 0.002, y: 0, width: 0.997, height: 1 }, 0), true);
  assert.equal(isUntouchedCrop(FULL_CROP, 90), false);
  assert.equal(isUntouchedCrop({ x: 0.1, y: 0, width: 0.9, height: 1 }, 0), false);
});

test("cropSourceRect: без поворота доли просто умножаются на размер исходника", () => {
  assert.deepEqual(cropSourceRect({ x: 0.25, y: 0.5, width: 0.5, height: 0.25 }, { width: 4000, height: 3000 }, 0), {
    x: 1000,
    y: 1500,
    width: 2000,
    height: 750
  });
});

test("cropSourceRect: с поворотом рамка переводится в пиксели неповёрнутого исходника", () => {
  const source = { width: 4000, height: 3000 };
  // Верхняя полоса повёрнутого на 90° фото — это левая полоса исходника.
  const topStrip = { x: 0, y: 0, width: 1, height: 0.25 };
  assert.deepEqual(cropSourceRect(topStrip, source, 90), { x: 0, y: 0, width: 1000, height: 3000 });
  // На 180° — нижняя полоса исходника.
  assert.deepEqual(cropSourceRect(topStrip, source, 180), { x: 0, y: 2250, width: 4000, height: 750 });
  // На 270° — правая полоса исходника.
  assert.deepEqual(cropSourceRect(topStrip, source, 270), { x: 3000, y: 0, width: 1000, height: 3000 });
  // Левая полоса повёрнутого на 90° — нижняя полоса исходника.
  assert.deepEqual(cropSourceRect({ x: 0, y: 0, width: 0.5, height: 1 }, source, 90), {
    x: 0,
    y: 1500,
    width: 4000,
    height: 1500
  });
});

test("cropSourceRect: рамка, повёрнутая вместе с фото, указывает на тот же кусок исходника", () => {
  const source = { width: 3024, height: 4032 };
  const rect = { x: 0.12, y: 0.3, width: 0.4, height: 0.25 };
  const expected = cropSourceRect(rect, source, 0);
  let turned = rect;
  let rotation: QuarterTurn = 0;

  for (let step = 0; step < 3; step += 1) {
    turned = rotateCropClockwise(turned);
    rotation = nextQuarterTurn(rotation);
    assert.deepEqual(cropSourceRect(turned, source, rotation), expected, `поворот ${rotation}`);
  }
});

test("cropSourceRect: результат целый, внутри кадра и не пустой", () => {
  const rect = cropSourceRect({ x: 0.9999, y: -0.5, width: 0.00001, height: 2 }, { width: 10, height: 10 }, 0);
  assert.ok(rect.x >= 0 && rect.y >= 0 && rect.width >= 1 && rect.height >= 1);
  assert.ok(rect.x + rect.width <= 10 && rect.y + rect.height <= 10);
});

test("cropOutputSize: поворот меняет стороны, длинная сторона не больше предела", () => {
  assert.deepEqual(cropOutputSize({ x: 0, y: 0, width: 4000, height: 3000 }, 90, 2560), { width: 1920, height: 2560 });
  assert.deepEqual(cropOutputSize({ x: 0, y: 0, width: 800, height: 600 }, 0, 2560), { width: 800, height: 600 });
  assert.deepEqual(cropOutputSize({ x: 0, y: 0, width: 0, height: 600 }, 0, 2560), { width: 0, height: 0 });
});

test("cropQueuePlan: окно обрезки — только для фото, которые помещаются в лимит", () => {
  const files = [
    { name: "a.jpg", type: "image/jpeg" },
    { name: "scan.pdf", type: "application/pdf" },
    { name: "b.heic", type: "" },
    { name: "notes.docx", type: "" },
    { name: "c.png", type: "image/png" }
  ];
  assert.deepEqual(cropQueuePlan(files, 10), [true, false, true, false, true]);
  assert.deepEqual(cropQueuePlan(files, 1), [true, false, false, false, false]);
  assert.deepEqual(cropQueuePlan(files, 0), [false, false, false, false, false]);
});
