// Ported 1:1 from the site (lib/photo-crop.ts) — only the imports differ. Re-port instead of hand-editing;
// anything the app changes on purpose is marked [MOBILE]. Owned by the student area (94 R19).
/**
 * Обрезка фото решения перед отправкой (урок и ДЗ): чистая геометрия без браузерных API.
 * Окно обрезки — components/photo-crop-dialog.tsx.
 *
 * Рамка хранится в долях (0…1) от фото в том виде, как его видит ученик, то есть уже
 * повёрнутого. Так рамка не зависит от размера экрана (повернули телефон — рамка на месте),
 * а при повороте фото поворачивается вместе с ним. В пиксели исходника её переводит
 * cropSourceRect — по ним канвас вырезает кусок перед общей подготовкой фото.
 */
import { classifySolutionFile } from "./solution-photo-format";

export type CropRect = { x: number; y: number; width: number; height: number };
export type CropSize = { width: number; height: number };
/** Поворот по часовой стрелке. */
export type QuarterTurn = 0 | 90 | 180 | 270;
/** За что тянут: край, угол или вся рамка. */
export type CropHandle = "n" | "s" | "e" | "w" | "ne" | "nw" | "se" | "sw" | "move";

export const CROP_HANDLES: readonly Exclude<CropHandle, "move">[] = ["nw", "n", "ne", "e", "se", "s", "sw", "w"];

/** Рамка на всё фото. */
export const FULL_CROP: CropRect = { x: 0, y: 0, width: 1, height: 1 };

/**
 * Меньше рамку не сжать (в пикселях экрана): за её углы должно быть удобно взяться пальцем,
 * а номер решения в такую рамку всё равно не поместится.
 */
export const CROP_MIN_SIDE_PX = 48;

/**
 * Насколько рамка может не доходить до края фото, чтобы обрезки ещё не было: палец чуть
 * задел угол — фото уходит как есть, без лишнего пережатия.
 */
const UNTOUCHED_EPSILON = 0.005;

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

export function nextQuarterTurn(rotation: QuarterTurn): QuarterTurn {
  return ((rotation + 90) % 360) as QuarterTurn;
}

/** Размер фото после поворота: на 90° и 270° ширина и высота меняются местами. */
export function rotatedSize(size: CropSize, rotation: QuarterTurn): CropSize {
  return rotation === 90 || rotation === 270 ? { width: size.height, height: size.width } : { ...size };
}

/**
 * Рамка после поворота фото на 90° по часовой стрелке: точка (u, v) переходит в (1 − v, u).
 * Ученик повернул фото — рамка остаётся на том же куске решения.
 */
export function rotateCropClockwise(rect: CropRect): CropRect {
  return { x: 1 - rect.y - rect.height, y: rect.x, width: rect.height, height: rect.width };
}

/** Вписывает фото в область экрана с сохранением пропорций и ставит по центру. */
export function containSize(content: CropSize, box: CropSize) {
  if (!(content.width > 0) || !(content.height > 0) || !(box.width > 0) || !(box.height > 0)) {
    return { width: 0, height: 0, left: 0, top: 0 };
  }

  const scale = Math.min(box.width / content.width, box.height / content.height);
  const width = content.width * scale;
  const height = content.height * scale;

  return { width, height, left: (box.width - width) / 2, top: (box.height - height) / 2 };
}

/** Доли → пиксели области, где показано фото. */
export function cropToPixels(rect: CropRect, bounds: CropSize): CropRect {
  return {
    x: rect.x * bounds.width,
    y: rect.y * bounds.height,
    width: rect.width * bounds.width,
    height: rect.height * bounds.height
  };
}

/** Пиксели области → доли; пустая область даёт рамку на всё фото. */
export function cropToFractions(rect: CropRect, bounds: CropSize): CropRect {
  if (!(bounds.width > 0) || !(bounds.height > 0)) {
    return { ...FULL_CROP };
  }

  return {
    x: rect.x / bounds.width,
    y: rect.y / bounds.height,
    width: rect.width / bounds.width,
    height: rect.height / bounds.height
  };
}

/**
 * Возвращает рамку в границы фото и не даёт ей стать меньше minSide (если фото само
 * меньше — рамка во всё фото). Единицы любые, лишь бы общие у рамки, границ и minSide.
 */
export function clampCropRect(rect: CropRect, bounds: CropSize, minSide: number = CROP_MIN_SIDE_PX): CropRect {
  const minWidth = Math.min(minSide, bounds.width);
  const minHeight = Math.min(minSide, bounds.height);
  const width = clamp(Number.isFinite(rect.width) ? rect.width : bounds.width, minWidth, bounds.width);
  const height = clamp(Number.isFinite(rect.height) ? rect.height : bounds.height, minHeight, bounds.height);

  return {
    x: clamp(Number.isFinite(rect.x) ? rect.x : 0, 0, bounds.width - width),
    y: clamp(Number.isFinite(rect.y) ? rect.y : 0, 0, bounds.height - height),
    width,
    height
  };
}

/**
 * Рамка после перетаскивания: start — рамка в момент касания, dx/dy — сдвиг пальца или мыши.
 * Край, за который тянут, ходит до границы фото и не ближе minSide к противоположному краю;
 * вся рамка («move») сдвигается целиком и упирается в границы, не меняя размера.
 */
export function dragCropRect(
  start: CropRect,
  handle: CropHandle,
  dx: number,
  dy: number,
  bounds: CropSize,
  minSide: number = CROP_MIN_SIDE_PX
): CropRect {
  const rect = clampCropRect(start, bounds, minSide);

  if (handle === "move") {
    return {
      ...rect,
      x: clamp(rect.x + dx, 0, bounds.width - rect.width),
      y: clamp(rect.y + dy, 0, bounds.height - rect.height)
    };
  }

  const minWidth = Math.min(minSide, bounds.width);
  const minHeight = Math.min(minSide, bounds.height);
  let left = rect.x;
  let top = rect.y;
  let right = rect.x + rect.width;
  let bottom = rect.y + rect.height;

  if (handle.includes("w")) {
    left = clamp(left + dx, 0, right - minWidth);
  }

  if (handle.includes("e")) {
    right = clamp(right + dx, left + minWidth, bounds.width);
  }

  if (handle.includes("n")) {
    top = clamp(top + dy, 0, bottom - minHeight);
  }

  if (handle.includes("s")) {
    bottom = clamp(bottom + dy, top + minHeight, bounds.height);
  }

  return { x: left, y: top, width: right - left, height: bottom - top };
}

/** Рамка на всё фото и без поворота — обрезать нечего, файл уходит как есть. */
export function isUntouchedCrop(rect: CropRect, rotation: QuarterTurn) {
  return (
    rotation === 0 &&
    rect.x <= UNTOUCHED_EPSILON &&
    rect.y <= UNTOUCHED_EPSILON &&
    rect.x + rect.width >= 1 - UNTOUCHED_EPSILON &&
    rect.y + rect.height >= 1 - UNTOUCHED_EPSILON
  );
}

/** Точка повёрнутого фото (доли) → точка исходника (доли). Обратное к повороту по часовой. */
function toSourcePoint(u: number, v: number, rotation: QuarterTurn): [number, number] {
  switch (rotation) {
    case 90:
      return [v, 1 - u];
    case 180:
      return [1 - u, 1 - v];
    case 270:
      return [1 - v, u];
    default:
      return [u, v];
  }
}

/**
 * Рамка (доли повёрнутого фото) → прямоугольник в пикселях исходного файла, целый и внутри
 * кадра. По нему канвас берёт кусок исходника (drawImage с source-прямоугольником) и уже
 * потом поворачивает его.
 */
export function cropSourceRect(rect: CropRect, source: CropSize, rotation: QuarterTurn): CropRect {
  const safe = clampCropRect(rect, { width: 1, height: 1 }, 0);
  const [ax, ay] = toSourcePoint(safe.x, safe.y, rotation);
  const [bx, by] = toSourcePoint(safe.x + safe.width, safe.y + safe.height, rotation);
  const left = clamp(Math.round(Math.min(ax, bx) * source.width), 0, Math.max(0, source.width - 1));
  const top = clamp(Math.round(Math.min(ay, by) * source.height), 0, Math.max(0, source.height - 1));
  const right = clamp(Math.round(Math.max(ax, bx) * source.width), left + 1, Math.max(left + 1, source.width));
  const bottom = clamp(Math.round(Math.max(ay, by) * source.height), top + 1, Math.max(top + 1, source.height));

  return { x: left, y: top, width: right - left, height: bottom - top };
}

/**
 * Размер готового снимка: вырезанный кусок после поворота, длинная сторона не больше maxSide
 * (тот же предел 2560 px, что у снимков камеры и подготовки фото); меньший кусок не растягивается.
 */
export function cropOutputSize(sourceRect: CropRect, rotation: QuarterTurn, maxSide: number): CropSize {
  const turned = rotatedSize({ width: sourceRect.width, height: sourceRect.height }, rotation);

  if (!(turned.width > 0) || !(turned.height > 0)) {
    return { width: 0, height: 0 };
  }

  const scale = Math.min(1, maxSide / Math.max(turned.width, turned.height));

  return {
    width: Math.max(1, Math.round(turned.width * scale)),
    height: Math.max(1, Math.round(turned.height * scale))
  };
}

/**
 * Каким из выбранных файлов показать окно обрезки: фото (не PDF и не чужой формат) из тех,
 * что ещё помещаются в лимит, — лишние всё равно не войдут, и резать их незачем. Каждый файл
 * считается за одно место: PDF может занять больше, тогда лишнее отсечёт подготовка фото.
 * Формат, который браузер не нарисует (HEIC в Chrome), окно пропустит само.
 */
export function cropQueuePlan(files: readonly { name: string; type: string }[], room: number): boolean[] {
  return files.map((file, index) => {
    if (index >= room) {
      return false;
    }

    const kind = classifySolutionFile(file.name, file.type);

    return kind !== "pdf" && kind !== "unsupported";
  });
}
