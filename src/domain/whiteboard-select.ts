// Ported 1:1 from the site (lib/whiteboard-select.ts) — only the imports differ. Re-port instead of hand-editing;
// anything the app changes on purpose is marked [MOBILE]. The API layer re-exports the presence types
// (`src/api/types/board.ts`, docs/spec/93-sync-whiteboard.md §3.4).
/* eslint-disable @typescript-eslint/array-type -- the site writes `Array<…>`; the body stays verbatim to re-port */
/*
 * Доска занятия: выделение, фигуры, перенос и масштаб группы, присутствие участников — чистые
 * правила без браузера (тесты — tests/whiteboard-select.test.ts). Образец поведения — онлайн-доски
 * вроде Unidraw и выделение рамкой в Windows (решение владельца 16.12.2026).
 */
import {
  strokeBounds,
  WHITEBOARD_COORD_LIMIT,
  type Box,
  type ImageData,
  type StrokeData,
  type TextData,
  type WhiteboardItem,
  type WhiteboardItemData
} from "./whiteboard";

/* ───────────── фигуры ───────────── */

export type ShapeKind = "rect" | "ellipse" | "diamond" | "triangle" | "line" | "arrow";

export const SHAPE_KINDS: readonly ShapeKind[] = ["rect", "ellipse", "diamond", "triangle", "line", "arrow"];

const ELLIPSE_SEGMENTS = 72;

function round1(value: number) {
  return Math.round(value * 10) / 10;
}

/**
 * Точки фигуры по двум углам протяжки. constrain (зажат Shift): квадрат, круг, равные стороны,
 * а у прямой и стрелки — шаг 45°.
 */
export function shapePoints(kind: ShapeKind, x0: number, y0: number, x1: number, y1: number, constrain = false): number[] {
  let dx = x1 - x0;
  let dy = y1 - y0;

  if (constrain) {
    if (kind === "line" || kind === "arrow") {
      const angle = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * (Math.PI / 4);
      const length = Math.hypot(dx, dy);
      dx = Math.cos(angle) * length;
      dy = Math.sin(angle) * length;
    } else {
      const side = Math.max(Math.abs(dx), Math.abs(dy));
      dx = Math.sign(dx || 1) * side;
      dy = Math.sign(dy || 1) * side;
    }
  }

  const ex = x0 + dx;
  const ey = y0 + dy;
  const left = Math.min(x0, ex);
  const right = Math.max(x0, ex);
  const top = Math.min(y0, ey);
  const bottom = Math.max(y0, ey);
  const cx = (left + right) / 2;
  const cy = (top + bottom) / 2;
  let points: number[];

  switch (kind) {
    case "line":
    case "arrow":
      points = [x0, y0, ex, ey];
      break;
    case "rect":
      points = [left, top, right, top, right, bottom, left, bottom, left, top];
      break;
    case "diamond":
      points = [cx, top, right, cy, cx, bottom, left, cy, cx, top];
      break;
    case "triangle":
      points = [cx, top, right, bottom, left, bottom, cx, top];
      break;
    case "ellipse": {
      const rx = (right - left) / 2;
      const ry = (bottom - top) / 2;
      points = [];

      for (let index = 0; index <= ELLIPSE_SEGMENTS; index += 1) {
        const angle = (index / ELLIPSE_SEGMENTS) * Math.PI * 2;
        points.push(cx + Math.cos(angle) * rx, cy + Math.sin(angle) * ry);
      }
      break;
    }
  }

  return points.map(round1);
}

/** Ломаная без сглаживания (фигуры); у стрелки — наконечник на конце. */
export function straightPath(points: readonly number[], arrow = false, width = 2): string {
  if (points.length < 2) {
    return "";
  }

  let path = `M${round1(points[0])} ${round1(points[1])}`;

  for (let index = 2; index < points.length; index += 2) {
    path += `L${round1(points[index])} ${round1(points[index + 1])}`;
  }

  if (arrow && points.length >= 4) {
    const ex = points[points.length - 2];
    const ey = points[points.length - 1];
    const sx = points[points.length - 4];
    const sy = points[points.length - 3];
    const angle = Math.atan2(ey - sy, ex - sx);
    const head = Math.max(12, width * 4);
    const spread = Math.PI / 7;
    path += `M${round1(ex - head * Math.cos(angle - spread))} ${round1(ey - head * Math.sin(angle - spread))}`;
    path += `L${round1(ex)} ${round1(ey)}`;
    path += `L${round1(ex - head * Math.cos(angle + spread))} ${round1(ey - head * Math.sin(angle + spread))}`;
  }

  return path;
}

/* ───────────── выделение ───────────── */

export function normalizeBox(x0: number, y0: number, x1: number, y1: number): Box {
  return { minX: Math.min(x0, x1), minY: Math.min(y0, y1), maxX: Math.max(x0, x1), maxY: Math.max(y0, y1) };
}

export function boxesIntersect(a: Box, b: Box) {
  return a.minX <= b.maxX && a.maxX >= b.minX && a.minY <= b.maxY && a.maxY >= b.minY;
}

function segmentHitsBox(ax: number, ay: number, bx: number, by: number, box: Box) {
  // Конец внутри рамки — задел.
  const inside = (x: number, y: number) => x >= box.minX && x <= box.maxX && y >= box.minY && y <= box.maxY;

  if (inside(ax, ay) || inside(bx, by)) {
    return true;
  }

  // Иначе — пересекает ли отрезок одну из сторон рамки.
  const edges: Array<[number, number, number, number]> = [
    [box.minX, box.minY, box.maxX, box.minY],
    [box.maxX, box.minY, box.maxX, box.maxY],
    [box.maxX, box.maxY, box.minX, box.maxY],
    [box.minX, box.maxY, box.minX, box.minY]
  ];
  const cross = (x1: number, y1: number, x2: number, y2: number, x3: number, y3: number) => (x2 - x1) * (y3 - y1) - (y2 - y1) * (x3 - x1);

  return edges.some(([cx, cy, dx, dy]) => {
    const d1 = cross(cx, cy, dx, dy, ax, ay);
    const d2 = cross(cx, cy, dx, dy, bx, by);
    const d3 = cross(ax, ay, bx, by, cx, cy);
    const d4 = cross(ax, ay, bx, by, dx, dy);

    return d1 * d2 < 0 && d3 * d4 < 0;
  });
}

/**
 * Что выделяет рамка (как в Windows и онлайн-досках): всё, что она задела. Линия — если рамка
 * задела хоть один её отрезок (рамка внутри большого круга круг не выделяет); текст и картинка —
 * если их прямоугольник пересекается с рамкой. boundsOf — настоящий прямоугольник элемента
 * (текст браузер меряет сам).
 */
export function itemsInMarquee(items: readonly WhiteboardItem[], box: Box, boundsOf: (item: WhiteboardItem) => Box): string[] {
  return items
    .filter((item) => {
      const bounds = boundsOf(item);

      if (!boxesIntersect(bounds, box)) {
        return false;
      }

      if (item.kind !== "STROKE") {
        return true;
      }

      const points = (item.data as StrokeData).points;

      if (points.length === 2) {
        return segmentHitsBox(points[0], points[1], points[0], points[1], box);
      }

      for (let index = 0; index < points.length - 2; index += 2) {
        if (segmentHitsBox(points[index], points[index + 1], points[index + 2], points[index + 3], box)) {
          return true;
        }
      }

      return false;
    })
    .map((item) => item.id);
}

function clampCoord(value: number) {
  return round1(Math.max(-WHITEBOARD_COORD_LIMIT, Math.min(WHITEBOARD_COORD_LIMIT, value)));
}

/** Сдвиг элемента на (dx, dy) — данные целиком, как их принимает сервер. */
export function translateItemData(item: Pick<WhiteboardItem, "kind" | "data">, dx: number, dy: number): WhiteboardItemData {
  if (item.kind === "STROKE") {
    const stroke = item.data as StrokeData;

    return { ...stroke, points: stroke.points.map((value, index) => clampCoord(value + (index % 2 === 0 ? dx : dy))) };
  }

  const data = item.data as ImageData | TextData;

  return { ...data, x: clampCoord(data.x + dx), y: clampCoord(data.y + dy) };
}

export const MIN_GROUP_SCALE = 0.05;
export const MAX_GROUP_SCALE = 20;

/**
 * Масштаб элемента относительно точки (ax, ay): тянут за уголок выделения. Толщина линии и
 * размер текста меняются вместе с фигурой, в пределах, которые примет сервер.
 */
export function scaleItemData(item: Pick<WhiteboardItem, "kind" | "data">, ax: number, ay: number, factor: number): WhiteboardItemData {
  const f = Math.min(MAX_GROUP_SCALE, Math.max(MIN_GROUP_SCALE, factor));

  if (item.kind === "STROKE") {
    const stroke = item.data as StrokeData;

    return {
      ...stroke,
      width: Math.min(80, Math.max(0.5, round1(stroke.width * f))),
      points: stroke.points.map((value, index) => clampCoord((index % 2 === 0 ? ax : ay) + (value - (index % 2 === 0 ? ax : ay)) * f))
    };
  }

  if (item.kind === "IMAGE") {
    const image = item.data as ImageData;

    return {
      x: clampCoord(ax + (image.x - ax) * f),
      y: clampCoord(ay + (image.y - ay) * f),
      w: Math.min(20_000, Math.max(8, round1(image.w * f))),
      h: Math.min(20_000, Math.max(8, round1(image.h * f)))
    };
  }

  // У карточки условия ширину масштабирует размер (zoom), у простого текста её задаёт содержимое.
  const text = item.data as TextData;

  return {
    ...text,
    x: clampCoord(ax + (text.x - ax) * f),
    y: clampCoord(ay + (text.y - ay) * f),
    size: Math.min(160, Math.max(8, Math.round(text.size * f)))
  };
}

/** Перекрасить элемент (линию или текст); у картинки цвета нет. */
export function recolorItemData(item: Pick<WhiteboardItem, "kind" | "data">, color: string): WhiteboardItemData | null {
  if (item.kind === "IMAGE") {
    return null;
  }

  return { ...(item.data as StrokeData | TextData), color };
}

/** Верхняя линия под точкой (для клика инструментом «Выбрать»): позже нарисованная — сверху. */
export function topStrokeAt(
  strokes: readonly WhiteboardItem[],
  x: number,
  y: number,
  radius: number,
  hit: (stroke: StrokeData, x: number, y: number, radius: number) => boolean
): string | null {
  for (let index = strokes.length - 1; index >= 0; index -= 1) {
    const item = strokes[index];

    if (item.kind === "STROKE" && hit(item.data as StrokeData, x, y, radius)) {
      return item.id;
    }
  }

  return null;
}

/** Прямоугольник линии с толщиной — для рамки выделения. */
export function strokeBoxWithWidth(stroke: StrokeData): Box {
  const box = strokeBounds(stroke.points);
  const half = stroke.width / 2;

  return { minX: box.minX - half, minY: box.minY - half, maxX: box.maxX + half, maxY: box.maxY + half };
}

/* ───────────── присутствие ───────────── */

/** Цвет участника на доске (курсор, метка, кружок «кто онлайн») — один и тот же везде. */
export const PRESENCE_COLORS = ["#e03131", "#1e66f5", "#2f9e44", "#f08c00", "#7048e8", "#0c8599", "#c2255c", "#5c940d"] as const;

export function presenceColor(userId: string): string {
  let hash = 0;

  for (let index = 0; index < userId.length; index += 1) {
    hash = (hash * 31 + userId.charCodeAt(index)) >>> 0;
  }

  return PRESENCE_COLORS[hash % PRESENCE_COLORS.length];
}

/** Подпись у курсора: имя и первая буква фамилии («Анна П.»), чтобы метка не закрывала доску. */
export function presenceLabel(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);

  if (parts.length === 0) {
    return "?";
  }

  return parts.length === 1 ? parts[0] : `${parts[0]} ${parts[1][0]}.`;
}

/** Инициалы для кружка «кто онлайн». */
export function presenceInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);

  return (parts.slice(0, 2).map((part) => part[0]).join("") || "?").toUpperCase();
}

export type PresenceView = { minX: number; minY: number; maxX: number; maxY: number };

export type PresenceUpdate = {
  page: number;
  x: number | null;
  y: number | null;
  laser: boolean;
  /**
   * Точки указки с прошлой отправки, по касаниям: s — номер касания, p — точки (x0, y0, x1, y1, …).
   * Указатель шлётся раз в 50 мс, а след нужен весь; разные касания не соединяются линией.
   */
  trail: LaserSegment[];
  /** Видимая часть доски — за ней может следить другой участник (нажав на его кружок). */
  view: PresenceView | null;
};

export type LaserSegment = { s: number; p: number[] };

/** Точек указки в одной отправке (пар). */
export const PRESENCE_MAX_TRAIL_POINTS = 100;

function finite(value: unknown, limit = WHITEBOARD_COORD_LIMIT) {
  return typeof value === "number" && Number.isFinite(value) && Math.abs(value) <= limit ? round1(value) : null;
}

/** Позиция указателя и вид участника (вид шлёт ведущий — по нему следят ученики). */
export function parsePresenceUpdate(raw: unknown, maxPages: number): PresenceUpdate | null {
  if (!raw || typeof raw !== "object") {
    return null;
  }

  const input = raw as Record<string, unknown>;
  const page = typeof input.page === "number" && Number.isInteger(input.page) && input.page >= 0 && input.page < maxPages ? input.page : null;

  if (page === null) {
    return null;
  }

  const x = input.x === null || input.x === undefined ? null : finite(input.x);
  const y = input.y === null || input.y === undefined ? null : finite(input.y);

  if ((x === null) !== (y === null) || (input.x !== null && input.x !== undefined && x === null)) {
    return null;
  }

  let view: PresenceView | null = null;

  if (input.view && typeof input.view === "object") {
    const box = input.view as Record<string, unknown>;
    const minX = finite(box.minX);
    const minY = finite(box.minY);
    const maxX = finite(box.maxX);
    const maxY = finite(box.maxY);

    if (minX === null || minY === null || maxX === null || maxY === null || maxX <= minX || maxY <= minY) {
      return null;
    }

    view = { minX, minY, maxX, maxY };
  }

  const trail: LaserSegment[] = [];
  let trailPoints = 0;

  if (input.trail !== undefined) {
    if (!Array.isArray(input.trail) || input.trail.length > PRESENCE_MAX_TRAIL_POINTS) {
      return null;
    }

    for (const raw of input.trail) {
      const segment = raw as { s?: unknown; p?: unknown } | null;
      const stroke = segment?.s;
      const points = segment?.p;

      if (
        typeof stroke !== "number" ||
        !Number.isInteger(stroke) ||
        stroke < 0 ||
        !Array.isArray(points) ||
        points.length === 0 ||
        points.length % 2 !== 0
      ) {
        return null;
      }

      trailPoints += points.length / 2;

      if (trailPoints > PRESENCE_MAX_TRAIL_POINTS) {
        return null;
      }

      const parsed: number[] = [];

      for (const value of points) {
        const number = finite(value);

        if (number === null) {
          return null;
        }

        parsed.push(number);
      }

      trail.push({ s: stroke, p: parsed });
    }
  }

  return { page, x, y, laser: input.laser === true, trail, view };
}

/** Точка следа указки; brk — первая точка нового касания (с ней не соединяется предыдущая). */
export type LaserPoint = { x: number; y: number; brk?: boolean };

/**
 * Путь следа указки: каждое касание — отдельный кусок (M), внутри касания — линия (L). Одиночная
 * точка (тап) рисуется точкой. Раньше все касания соединялись в одну линию.
 */
export function laserTrailPath(points: readonly LaserPoint[]): string {
  let path = "";

  points.forEach((point, index) => {
    const start = index === 0 || point.brk;
    path += `${start ? "M" : "L"}${round1(point.x)} ${round1(point.y)}`;

    const next = points[index + 1];

    if (start && (!next || next.brk)) {
      path += "l0.01 0";
    }
  });

  return path;
}
