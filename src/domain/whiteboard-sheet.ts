// Ported 1:1 from the site (lib/whiteboard-sheet.ts). Re-port instead of hand-editing; anything the app changes on purpose is
// marked [MOBILE] (docs/spec/101-sync-contract.md §3).
import type { Box, ImageData, TextData, WhiteboardView } from "./whiteboard";

/*
 * Лист доски — чистые правила (тесты — tests/whiteboard-sheet.test.ts). Страница доски — книжный лист А4 в клетку 5 мм, а не
 * бесконечное поле (решение владельца 01.01.2027: «строгость экзамена»): писать можно только на нём, записи не утащить за
 * край, вид не уезжает с листа, а PDF доски — те же листы.
 *
 * Координаты листа — от его левого верхнего угла, четыре единицы на миллиметр.
 */

export const SHEET = { width: 840, height: 1188 } as const;
export const SHEET_BOX: Box = { minX: 0, minY: 0, maxX: SHEET.width, maxY: SHEET.height };
/** Клетка 5 мм, как в тетради. */
export const SHEET_CELL = 20;
/**
 * Линия, которую ведут за край, обрезается листом. Сама она за ним ещё сантиметр продолжается: иначе у края появлялся бы
 * изгиб, которого рука не рисовала.
 */
export const SHEET_BLEED = 40;

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

export function isOnSheet(x: number, y: number) {
  return x >= 0 && x <= SHEET.width && y >= 0 && y <= SHEET.height;
}

/** Ближайшая точка листа; bleed — насколько за край ещё можно. */
export function clampToSheet(x: number, y: number, bleed = 0) {
  return { x: clamp(x, 0 - bleed, SHEET.width + bleed), y: clamp(y, 0 - bleed, SHEET.height + bleed) };
}

export function fitsSheet(box: Box) {
  return isOnSheet(box.minX, box.minY) && isOnSheet(box.maxX, box.maxY);
}

/** Часть прямоугольника на листе; null — он весь мимо. */
export function sheetPart(box: Box): Box | null {
  const min = clampToSheet(box.minX, box.minY);
  const max = clampToSheet(box.maxX, box.maxY);

  return max.x > min.x && max.y > min.y ? { minX: min.x, minY: min.y, maxX: max.x, maxY: max.y } : null;
}

/** Сдвиг, при котором прямоугольник не уходит за край дальше, чем уже есть. */
export function clampShift(box: Box, dx: number, dy: number) {
  return {
    dx: clamp(dx, Math.min(0, -box.minX), Math.max(0, SHEET.width - box.maxX)),
    dy: clamp(dy, Math.min(0, -box.minY), Math.max(0, SHEET.height - box.maxY))
  };
}

/** Сдвиг копии относительно оригинала: у правого и нижнего края — в обратную сторону, чтобы копия его не закрыла. */
export function copyShift(box: Box, offset: number) {
  return clampShift(
    box,
    box.maxX + offset > SHEET.width ? -offset : offset,
    box.maxY + offset > SHEET.height ? -offset : offset
  );
}

/** Во сколько раз можно увеличить прямоугольник от левого верхнего угла, чтобы он остался на листе. */
export function maxSheetScale(box: Box) {
  return Math.max(
    1,
    Math.min((SHEET.width - box.minX) / Math.max(1, box.maxX - box.minX), (SHEET.height - box.minY) / Math.max(1, box.maxY - box.minY))
  );
}

/** Картинка целиком на листе: больше листа — уменьшается, за краем — придвигается. */
export function fitImageOnSheet({ x, y, w, h }: ImageData): ImageData {
  const ratio = Math.min(1, SHEET.width / w, SHEET.height / h);
  const width = w * ratio;
  const height = h * ratio;

  return { x: clamp(x, 0, SHEET.width - width), y: clamp(y, 0, SHEET.height - height), w: width, h: height };
}

/** Карточка условия целиком на листе; box — как её померил браузер. Длинное условие уменьшается. */
export function fitCardOnSheet(card: TextData, box: Box): TextData {
  const height = box.maxY - box.minY;
  const width = box.maxX - box.minX;
  const ratio = Math.min(1, (SHEET.height - SHEET_CELL * 2) / height, (SHEET.width - SHEET_CELL * 2) / width);

  return {
    ...card,
    size: ratio < 1 ? Math.max(8, Math.floor(card.size * ratio)) : card.size,
    x: Math.round(clamp(card.x, SHEET_CELL, SHEET.width - SHEET_CELL - width * ratio)),
    y: Math.round(clamp(card.y, SHEET_CELL, SHEET.height - SHEET_CELL - height * ratio))
  };
}

/**
 * Куда встаёт новая карточка условия: на первое свободное место сверху листа, а не поверх написанного (тестировщики,
 * 01.01.2027). Ищем от верхней видимой строки вниз, потом от начала листа; места нет нигде — у верхней видимой строки.
 */
export function placeCardOnSheet(card: TextData, box: Box, taken: readonly Box[], topLine: number): TextData {
  const first = Math.max(SHEET_CELL, Math.ceil(topLine / SHEET_CELL) * SHEET_CELL);
  const placed = fitCardOnSheet({ ...card, x: SHEET_CELL * 2, y: SHEET_CELL }, box);
  const ratio = placed.size / card.size;
  const right = placed.x + (box.maxX - box.minX) * ratio + SHEET_CELL / 2;
  const height = (box.maxY - box.minY) * ratio;
  const isFree = (y: number) =>
    !taken.some((other) => other.minX < right && other.maxX > placed.x && other.minY < y + height + SHEET_CELL / 2 && other.maxY > y - SHEET_CELL / 2);

  for (const from of [first, SHEET_CELL]) {
    for (let y = from; y + height <= SHEET.height - SHEET_CELL; y += SHEET_CELL) {
      if (isFree(y)) {
        return { ...placed, y };
      }
    }
  }

  return fitCardOnSheet({ ...placed, y: first }, { minX: 0, minY: 0, maxX: (box.maxX - box.minX) * ratio, maxY: height });
}

/** Клетка листа одним SVG-путём — для PDF и снимка (на экране её рисует фон листа). */
export function sheetGridPath() {
  const lines: string[] = [];

  for (let x = SHEET_CELL; x < SHEET.width; x += SHEET_CELL) {
    lines.push(`M${x} 0V${SHEET.height}`);
  }

  for (let y = SHEET_CELL; y < SHEET.height; y += SHEET_CELL) {
    lines.push(`M0 ${y}H${SHEET.width}`);
  }

  return lines.join("");
}

/* ───────────── вид ───────────── */

/**
 * below — сколько ещё закрыто над нижними панелями: настолько дальше лист прокручивается.
 * [MOBILE] above — the same at the top: what stands there in the middle (the bar of a selection, the question of «Сдать», whom he watches) takes 50 – 120 points
 * of a phone, and the first lines of the sheet lay under it. insets — the app's own islands stand elsewhere and there are safe areas, so the screen gives its
 * own (`boardInsets`).
 */
export type ViewportSize = { width: number; height: number; below?: number; above?: number; insets?: SheetInsets };
export type SheetInsets = { top: number; bottom: number; side: number };

/** Сколько места у краёв экрана занимают плавающие панели: лист докручивается так, чтобы они его не закрывали. */
const INSETS = { top: 76, bottom: 136, side: 12 } as const;
/** Телефон лёжа: панели плотнее, а высоты мало. */
const LOW_INSETS = { top: 58, bottom: 100, side: 12 } as const;
export const MIN_SHEET_SCALE = 0.1;
export const MAX_SHEET_SCALE = 6;

const insetsOf = (size: ViewportSize) => size.insets ?? (size.height <= 480 ? LOW_INSETS : INSETS); // [MOBILE] size.insets

function wholeScale(size: ViewportSize) {
  const { top, bottom, side } = insetsOf(size);

  return Math.max(MIN_SHEET_SCALE, Math.min((size.width - side * 2) / SHEET.width, (size.height - top - bottom) / SHEET.height));
}

/** Крупнее натурального размера лист сам не раскрываем: на широком экране строка стала бы длиннее взмаха руки. */
function wideScale(size: ViewportSize) {
  return Math.max(wholeScale(size), Math.min(1, (size.width - insetsOf(size).side * 2) / SHEET.width));
}

/**
 * Вид не уезжает с листа: мельче, чем лист целиком, не бывает; узкий лист стоит по центру, широкий двигается до своих краёв.
 */
export function clampSheetView(view: WhiteboardView, size: ViewportSize): WhiteboardView {
  const { top, bottom, side } = insetsOf(size);
  const scale = clamp(view.scale, wholeScale(size), MAX_SHEET_SCALE);
  const width = SHEET.width * scale;
  const height = SHEET.height * scale;
  const roomX = size.width - side * 2;
  const roomY = size.height - top - bottom;
  // [MOBILE] Also a sheet that is seen whole: on a tall phone its last lines lie under the notes, and there was no other way to them.
  const middle = top + (roomY - height) / 2;
  const lowest = size.height - bottom - (size.below ?? 0) - height;
  const highest = top + (size.above ?? 0);

  return {
    scale,
    x: width <= roomX ? (size.width - width) / 2 : clamp(view.x, size.width - side - width, side),
    y: height <= roomY ? clamp(view.y, Math.min(middle, lowest), Math.max(middle, highest)) : clamp(view.y, lowest, highest)
  };
}

/** [MOBILE] The sheet as it is opened: from its first line, and one that fits the window in the middle of it, whatever stands over it now. */
function atRest(scale: number, size: ViewportSize) {
  return clampSheetView({ x: 0, y: Infinity, scale }, { ...size, above: 0 });
}

/** Лист целиком. */
export function wholeSheetView(size: ViewportSize) {
  return atRest(wholeScale(size), size);
}

/** Лист во всю ширину экрана, с верхней строки — так он открывается: писать удобно сразу. */
export function wideSheetView(size: ViewportSize) {
  return atRest(wideScale(size), size);
}

/** То же место листа, что на экране у другого, — под верхними панелями, а не за ними. */
export function followSheetView(part: Box, size: ViewportSize): WhiteboardView {
  const { top, side } = insetsOf(size);
  const width = Math.max(1, part.maxX - part.minX);
  const scale = Math.min((size.width - side * 2) / width, (size.height - top) / Math.max(1, part.maxY - part.minY));

  return clampSheetView({ scale, x: (size.width - width * scale) / 2 - part.minX * scale, y: top - part.minY * scale }, size);
}

/** Строка листа сразу под верхними панелями. */
export function sheetTopLine(view: WhiteboardView, size: ViewportSize) {
  return (insetsOf(size).top - view.y) / view.scale;
}

/** Часть листа ушла под панели или за край экрана — лист докручивается до неё; видна целиком — стоит, где стоял. */
export function showSheetPart(view: WhiteboardView, part: Box, size: ViewportSize): WhiteboardView {
  const { top, bottom } = insetsOf(size);

  if (part.minY >= sheetTopLine(view, size) && part.maxY <= (size.height - bottom - view.y) / view.scale) {
    return view;
  }

  return clampSheetView({ ...view, y: top - (part.minY - SHEET_CELL) * view.scale }, size);
}

export function isWholeSheet(view: WhiteboardView, size: ViewportSize) {
  return Math.abs(view.scale - wholeScale(size)) < 0.001;
}

/** Экран повернули или окно растянули: лист во всю ширину и лист целиком такими и остаются, место на листе — прежнее. */
export function resizeSheetView(view: WhiteboardView, from: ViewportSize, to: ViewportSize): WhiteboardView {
  const scale = isWholeSheet(view, from) ? wholeScale(to) : Math.abs(view.scale - wideScale(from)) < 0.001 ? wideScale(to) : view.scale;

  return clampSheetView({ scale, x: (view.x / view.scale) * scale, y: insetsOf(to).top - sheetTopLine(view, from) * scale }, to);
}
