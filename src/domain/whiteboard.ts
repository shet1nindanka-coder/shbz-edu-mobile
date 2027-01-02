// Ported 1:1 from the site (lib/whiteboard.ts) — only the imports differ. Re-port instead of hand-editing;
// anything the app changes on purpose is marked [MOBILE]. The API layer re-exports these types
// (`src/api/types/board.ts`), so the domain and the wire cannot drift (docs/spec/95-sync-whiteboard.md §3.4).
/* eslint-disable @typescript-eslint/array-type -- the site writes `Array<…>`; the body stays verbatim to re-port */
import { MAX_DECODED_PIXELS, readImageSize } from "./solution-photo-format";
import { countSheetOwners, isForeignSheet, type SheetOwners } from "./whiteboard-owners";
import { clampToSheet, fitImageOnSheet, MAX_SHEET_SCALE, MIN_SHEET_SCALE, SHEET, SHEET_BLEED, sheetPart } from "./whiteboard-sheet";

/*
 * Доска занятия — чистые правила (без БД и браузера; тесты — tests/whiteboard.test.ts).
 *
 * Решения владельца 15.12.2026:
 * - одна общая доска на занятие: рисуют ведущие и все участники, ведущий может выключить
 *   рисование ученикам («только смотрят») и очистить страницу; с 01.01.2027 на групповом занятии у каждого
 *   ученика свой лист, на чужом он только смотрит (lib/whiteboard-owners.ts);
 * - доска живёт недолго: открывается за 30 минут до начала по расписанию и держится час после
 *   конца по расписанию, потом удаляется целиком. Досрочное завершение урока (finishedAt) окно
 *   не сокращает — доской можно пользоваться, пока она не удалена;
 * - инструменты: перо, маркер, ластик, фото и картинки, условие номера (текст — только в его карточке).
 *
 * Координаты — в пикселях при масштабе 1, от угла листа. Страница доски — лист А4 (lib/whiteboard-sheet.ts): за его край не
 * пишут, и записи с него не уходят.
 */

export const WHITEBOARD_OPEN_BEFORE_MS = 30 * 60_000;
export const WHITEBOARD_KEEP_AFTER_MS = 60 * 60_000;

/** PDF доски хранится 7 дней после её закрытия (решение владельца 18.12.2026; lib/whiteboard-archive.ts). */
export const WHITEBOARD_PDF_KEEP_MS = 7 * 24 * 60 * 60_000;

/** До какого момента хранится PDF доски, закрывшейся в `closesAt`. */
export function whiteboardPdfExpiresAt(closesAt: Date) {
  return new Date(closesAt.getTime() + WHITEBOARD_PDF_KEEP_MS);
}

/** Листов на доске любого занятия (решение владельца 01.01.2027; раньше — по странице на ученика и одна учителю). */
export const WHITEBOARD_MAX_PAGES = 30;
/** Новых листов от одного ученика: добавляет их и он, но разобрать все тридцать один не может. */
export const WHITEBOARD_MAX_PAGES_PER_STUDENT = 10;
/** Последние листы — ведущему: втроём ученики разобрали бы всё, а удалить лист нельзя. */
export const WHITEBOARD_LEADER_PAGE_RESERVE = 5;

/** Именной лист получает каждый, даже когда учеников тридцать: сверх именных на любой доске есть место ещё для десяти. */
const WHITEBOARD_SPARE_PAGES = 10;
/** Номер листа дальше этого — не с нашей доски (учеников на занятии не больше 30, OPEN_LESSON_MAX_CAPACITY). */
export const WHITEBOARD_PAGE_CEILING = 60;

/** До скольких листов на доске новый ещё может добавить этот участник. */
export function whiteboardPagesFor(role: WhiteboardRole, owners: SheetOwners) {
  const limit = Math.min(WHITEBOARD_PAGE_CEILING, Math.max(WHITEBOARD_MAX_PAGES, countSheetOwners(owners) + 1 + WHITEBOARD_SPARE_PAGES));

  return role === "leader" ? limit : limit - WHITEBOARD_LEADER_PAGE_RESERVE;
}
/** Всех элементов на доске, включая мягко удалённые: защита базы от бесконечного рисования. */
export const WHITEBOARD_MAX_ITEMS = 8000;
/** Элементов одного ученика на доске (с удалёнными): ученик не может забить доску всем. */
export const WHITEBOARD_MAX_ITEMS_PER_STUDENT = 3000;
/** Точек (пар x, y) во всех линиях одного запроса: тело запроса не разрастается до мегабайт. */
export const WHITEBOARD_MAX_POINTS_PER_REQUEST = 30_000;
export const WHITEBOARD_MAX_IMAGES = 60;
/** Запас элементов и картинок, до которого ученики не дописывают: ведущему всегда есть место. */
export const WHITEBOARD_LEADER_RESERVE = 1000;
export const WHITEBOARD_LEADER_IMAGE_RESERVE = 15;
/** Картинок одного ученика на доске. */
export const WHITEBOARD_MAX_IMAGES_PER_STUDENT = 15;
/** Картинка после сжатия в браузере (JPEG до 1600 px) весит сотни КБ; это потолок с запасом. */
export const WHITEBOARD_MAX_IMAGE_BYTES = 4 * 1024 * 1024;
/** Длинная сторона картинки, до которой браузер сжимает фото перед отправкой. */
export const WHITEBOARD_IMAGE_MAX_SIDE = 1600;
/** Точек в одной линии (пар x, y). */
export const WHITEBOARD_MAX_STROKE_POINTS = 3000;
export const WHITEBOARD_MAX_TEXT_LENGTH = 3000;
/** Операций в одном запросе: браузер копит линии и шлёт пачкой. */
export const WHITEBOARD_MAX_OPS = 200;
/** id во всех «стереть» и «вернуть» одного запроса: очистить целую доску и вернуть её — с запасом. */
export const WHITEBOARD_MAX_IDS_PER_REQUEST = WHITEBOARD_MAX_ITEMS * 2;
/** Координаты мира — в разумных пределах, чтобы битое число не уводило вид в бесконечность. */
export const WHITEBOARD_COORD_LIMIT = 1_000_000;

export const WHITEBOARD_PEN_COLORS = ["#1f2328", "#1e66f5", "#e03131", "#2f9e44", "#f08c00", "#7048e8"] as const;
export const WHITEBOARD_HIGHLIGHTER_COLORS = ["#ffd43b", "#8ce99a", "#faa2c1", "#74c0fc"] as const;
export const WHITEBOARD_PEN_WIDTHS = [2, 4, 8] as const;
export const WHITEBOARD_HIGHLIGHTER_WIDTHS = [14, 24, 36] as const;
/** Прозрачность маркера: под ним видно написанное. */
export const WHITEBOARD_HIGHLIGHTER_OPACITY = 0.38;

export type WhiteboardItemKindName = "STROKE" | "IMAGE" | "TEXT";

export type StrokeData = {
  tool: "pen" | "highlighter";
  color: string;
  width: number;
  /** Плоский список x0, y0, x1, y1, … */
  points: number[];
  /** Фигура (прямоугольник, эллипс, ромб, треугольник, прямая, стрелка): ломаная без сглаживания. */
  straight?: true;
  /** Стрелка: наконечник на последней точке. */
  arrow?: true;
};

export type ImageData = { x: number; y: number; w: number; h: number };

export type TextData = {
  x: number;
  y: number;
  text: string;
  color: string;
  size: number;
  /** Карточка условия номера: другого текста на доске нет (решение владельца 18.12.2026). */
  card: true;
  /** Ширина карточки. */
  w?: number;
};

export type WhiteboardItemData = StrokeData | ImageData | TextData;

export type WhiteboardItem = {
  id: string;
  page: number;
  kind: WhiteboardItemKindName;
  authorId: string | null;
  data: WhiteboardItemData;
  createdAt: string;
};

export type WhiteboardState = {
  pageCount: number;
  studentsLocked: boolean;
  teacherPage: number;
  owners: SheetOwners;
};

/* ───────────── окно жизни ───────────── */

type LessonTiming = { startsAt: Date | string | null; durationMinutes: number };

export type WhiteboardWindow = { opensAt: Date; closesAt: Date };

/** Когда доска открывается и когда удаляется; null — у занятия нет времени. */
export function whiteboardWindow(lesson: LessonTiming): WhiteboardWindow | null {
  if (!lesson.startsAt) {
    return null;
  }

  const start = new Date(lesson.startsAt).getTime();

  if (!Number.isFinite(start)) {
    return null;
  }

  const end = start + Math.max(0, lesson.durationMinutes) * 60_000;

  return {
    opensAt: new Date(start - WHITEBOARD_OPEN_BEFORE_MS),
    closesAt: new Date(end + WHITEBOARD_KEEP_AFTER_MS)
  };
}

export type WhiteboardPhase = "unscheduled" | "upcoming" | "open" | "closed";

export function whiteboardPhase(lesson: LessonTiming, now: number = Date.now()): WhiteboardPhase {
  const window = whiteboardWindow(lesson);

  if (!window) {
    return "unscheduled";
  }

  if (now < window.opensAt.getTime()) {
    return "upcoming";
  }

  return now < window.closesAt.getTime() ? "open" : "closed";
}

/**
 * Почему доска закрылась у того, кто на ней: вышел час после занятия, занятие отменили или доступа больше
 * нет (снял запись, отказался вести — либо вкладка проспала отмену и причины уже не узнать).
 */
export type WhiteboardCloseReason = "expired" | "cancelled" | "noAccess";

/** Куда ведущий зовёт учеников: к себе на лист или каждого на свой. */
export type WhiteboardCall = "teacher" | "own";

/* ───────────── права ───────────── */

export type WhiteboardRole = "leader" | "student";

/** Может ли рисовать и добавлять элементы. */
export function canDrawOnWhiteboard(role: WhiteboardRole, state: Pick<WhiteboardState, "studentsLocked">) {
  return role === "leader" || !state.studentsLocked;
}

/** Может ли рисовать на этом листе: на листе другого ученика — только смотреть. */
export function canDrawOnSheet(role: WhiteboardRole, userId: string, state: Pick<WhiteboardState, "studentsLocked" | "owners">, page: number) {
  return canDrawOnWhiteboard(role, state) && !isForeignSheet(role, userId, state, page);
}

/** Может ли двигать, править и стирать элемент: ведущий — любой, ученик — только свой. */
export function canEditWhiteboardItem(
  role: WhiteboardRole,
  userId: string,
  item: { authorId: string | null },
  state: Pick<WhiteboardState, "studentsLocked">
) {
  if (role === "leader") {
    return true;
  }

  return !state.studentsLocked && item.authorId === userId;
}

/* ───────────── проверка данных ───────────── */

const ID_PATTERN = /^[A-Za-z0-9_-]{8,40}$/;
const COLOR_PATTERN = /^#[0-9a-f]{6}$/i;

export function isWhiteboardItemId(value: unknown): value is string {
  return typeof value === "string" && ID_PATTERN.test(value);
}

function finiteIn(value: unknown, min: number, max: number): number | null {
  return typeof value === "number" && Number.isFinite(value) && value >= min && value <= max ? value : null;
}

/** Точнее десятой доли пикселя координаты и размеры доски не хранятся и не пересылаются. */
export function round1(value: number) {
  return Math.round(value * 10) / 10;
}

/** Координата листа из запроса; null — не число или за пределами мира. */
export function coord(value: unknown) {
  const number = finiteIn(value, -WHITEBOARD_COORD_LIMIT, WHITEBOARD_COORD_LIMIT);

  return number === null ? null : round1(number);
}

function color(value: unknown) {
  return typeof value === "string" && COLOR_PATTERN.test(value) ? value.toLowerCase() : null;
}

export function parseStrokeData(raw: unknown): StrokeData | null {
  if (!raw || typeof raw !== "object") {
    return null;
  }

  const input = raw as Record<string, unknown>;
  const tool = input.tool === "pen" || input.tool === "highlighter" ? input.tool : null;
  const strokeColor = color(input.color);
  const width = finiteIn(input.width, 0.5, 80);

  if (!tool || !strokeColor || width === null || !Array.isArray(input.points)) {
    return null;
  }

  const points = input.points;

  if (points.length < 2 || points.length % 2 !== 0 || points.length > WHITEBOARD_MAX_STROKE_POINTS * 2) {
    return null;
  }

  const parsed: number[] = [];

  for (let index = 0; index < points.length; index += 2) {
    const x = coord(points[index]);
    const y = coord(points[index + 1]);

    if (x === null || y === null) {
      return null;
    }

    const point = clampToSheet(x, y, SHEET_BLEED);
    parsed.push(point.x, point.y);
  }

  const stroke: StrokeData = { tool, color: strokeColor, width: round1(width), points: parsed };

  if (input.straight === true) {
    stroke.straight = true;
  }

  if (input.arrow === true) {
    stroke.arrow = true;
  }

  return stroke;
}

export function parseImageData(raw: unknown): ImageData | null {
  if (!raw || typeof raw !== "object") {
    return null;
  }

  const input = raw as Record<string, unknown>;
  const x = coord(input.x);
  const y = coord(input.y);
  const w = finiteIn(input.w, 8, 20_000);
  const h = finiteIn(input.h, 8, 20_000);

  if (x === null || y === null || w === null || h === null) {
    return null;
  }

  const image = fitImageOnSheet({ x, y, w, h });

  return { x: round1(image.x), y: round1(image.y), w: round1(image.w), h: round1(image.h) };
}

export function parseTextData(raw: unknown): TextData | null {
  if (!raw || typeof raw !== "object") {
    return null;
  }

  const input = raw as Record<string, unknown>;
  const x = coord(input.x);
  const y = coord(input.y);
  const textColor = color(input.color);
  const size = finiteIn(input.size, 8, 160);
  const text = typeof input.text === "string" ? input.text.replace(/\u0000/g, "").slice(0, WHITEBOARD_MAX_TEXT_LENGTH) : null;

  if (x === null || y === null || !textColor || size === null || text === null || text.trim().length === 0) {
    return null;
  }

  // Инструмента «Текст» на доске нет (решение владельца 18.12.2026): текст — только карточка условия.
  if (input.card !== true) {
    return null;
  }

  // Высоту карточки знает только браузер (fitCardOnSheet) — здесь угол не уходит с листа.
  const corner = clampToSheet(x, y);
  const data: TextData = { ...corner, text, color: textColor, size: Math.round(size), card: true };

  const w = finiteIn(input.w, 40, SHEET.width);

  if (w !== null) {
    data.w = Math.round(w);
  }

  return data;
}

export function parseItemData(kind: WhiteboardItemKindName, raw: unknown): WhiteboardItemData | null {
  if (kind === "STROKE") {
    return parseStrokeData(raw);
  }

  if (kind === "IMAGE") {
    return parseImageData(raw);
  }

  return parseTextData(raw);
}

export const WHITEBOARD_REGION_MIN = 16;

/** Рамка сдачи решения с доски: страница и часть листа. null — не годится. */
export function parseBoardRegion(rawPage: unknown, rawBox: unknown): { page: number; box: Box } | null {
  const page = parsePage(rawPage, WHITEBOARD_PAGE_CEILING);

  if (page === null || !rawBox || typeof rawBox !== "object") {
    return null;
  }

  const input = rawBox as Record<string, unknown>;
  const [minX, minY, maxX, maxY] = [input.minX, input.minY, input.maxX, input.maxY].map((value) =>
    finiteIn(value, -WHITEBOARD_COORD_LIMIT, WHITEBOARD_COORD_LIMIT)
  );

  if (minX === null || minY === null || maxX === null || maxY === null) {
    return null;
  }

  const box = sheetPart({ minX, minY, maxX, maxY });

  return box && box.maxX - box.minX >= WHITEBOARD_REGION_MIN && box.maxY - box.minY >= WHITEBOARD_REGION_MIN ? { page, box } : null;
}

export function parsePage(value: unknown, pageCount: number): number | null {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 && value < pageCount ? value : null;
}

/* ───────────── операции ───────────── */

export type WhiteboardOp =
  /** Новые линии и карточки условий (картинки — отдельным запросом с файлом). */
  | { type: "create"; items: Array<{ id: string; page: number; kind: "STROKE" | "TEXT"; data: StrokeData | TextData }> }
  /** Сдвиг, размер, цвет: данные элемента целиком; проверяются по виду элемента из базы. */
  | { type: "update"; id: string; data: unknown }
  | { type: "remove"; ids: string[] }
  | { type: "restore"; ids: string[] }
  /** Только ведущий: запрет ученикам и его страница. Новый лист — отдельным запросом (addWhiteboardPage). */
  | { type: "state"; studentsLocked?: boolean; teacherPage?: number };

/** Операция кладёт или правит карточку условия (текст с формулами KaTeX): это может только ведущий, из окна «Условие». */
export function whiteboardOpHasCard(op: WhiteboardOp): boolean {
  if (op.type === "create") {
    return op.items.some((item) => item.kind === "TEXT");
  }

  if (op.type === "update") {
    return Boolean(op.data && typeof op.data === "object" && (op.data as { card?: unknown }).card === true);
  }

  return false;
}

function parseIds(raw: unknown): string[] | null {
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > WHITEBOARD_MAX_ITEMS) {
    return null;
  }

  return raw.every(isWhiteboardItemId) ? Array.from(new Set(raw as string[])) : null;
}

/**
 * Разбор операций из запроса. Страницы и данные проверяются сразу; права и существование
 * элементов — при записи. null — запрос битый целиком (браузер шлёт только правильное).
 */
export function parseWhiteboardOps(raw: unknown, pageCount: number): WhiteboardOp[] | null {
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > WHITEBOARD_MAX_OPS) {
    return null;
  }

  const ops: WhiteboardOp[] = [];

  for (const entry of raw) {
    if (!entry || typeof entry !== "object") {
      return null;
    }

    const input = entry as Record<string, unknown>;

    switch (input.type) {
      case "create": {
        if (!Array.isArray(input.items) || input.items.length === 0 || input.items.length > WHITEBOARD_MAX_OPS) {
          return null;
        }

        const items: Extract<WhiteboardOp, { type: "create" }>["items"] = [];

        for (const rawItem of input.items) {
          const item = rawItem as Record<string, unknown> | null;
          const kind = item?.kind === "STROKE" || item?.kind === "TEXT" ? item.kind : null;
          const page = parsePage(item?.page, pageCount);

          if (!item || !kind || page === null || !isWhiteboardItemId(item.id)) {
            return null;
          }

          const data = kind === "STROKE" ? parseStrokeData(item.data) : parseTextData(item.data);

          if (!data) {
            return null;
          }

          items.push({ id: item.id, page, kind, data } as (typeof items)[number]);
        }

        ops.push({ type: "create", items });
        break;
      }
      case "update": {
        if (!isWhiteboardItemId(input.id) || !input.data || typeof input.data !== "object") {
          return null;
        }

        ops.push({ type: "update", id: input.id, data: input.data });
        break;
      }
      case "remove":
      case "restore": {
        const ids = parseIds(input.ids);

        if (!ids) {
          return null;
        }

        ops.push({ type: input.type, ids });
        break;
      }
      case "state": {
        const op: Extract<WhiteboardOp, { type: "state" }> = { type: "state" };

        if (typeof input.studentsLocked === "boolean") {
          op.studentsLocked = input.studentsLocked;
        }

        if (input.teacherPage !== undefined) {
          const page = parsePage(input.teacherPage, WHITEBOARD_PAGE_CEILING);

          if (page === null) {
            return null;
          }

          op.teacherPage = page;
        }

        ops.push(op);
        break;
      }
      default:
        return null;
    }
  }

  // Точки считаются и в правках (update): перенос группы линий — те же мегабайты, что и новые линии.
  const pointsOf = (data: unknown) => {
    const points = (data as { points?: unknown } | null)?.points;
    return Array.isArray(points) ? points.length / 2 : 0;
  };
  const points = ops.reduce(
    (sum, op) =>
      sum +
      (op.type === "create" ? op.items.reduce((count, item) => count + pointsOf(item.data), 0) : op.type === "update" ? pointsOf(op.data) : 0),
    0
  );

  const ids = ops.reduce((sum, op) => sum + (op.type === "remove" || op.type === "restore" ? op.ids.length : 0), 0);

  return points > WHITEBOARD_MAX_POINTS_PER_REQUEST || ids > WHITEBOARD_MAX_IDS_PER_REQUEST ? null : ops;
}

/* ───────────── линия во время письма ───────────── */

/**
 * Кусок линии, которую ещё пишут (решение владельца 16.12.2026: написанное должно появляться у
 * других как можно быстрее, а не после отрыва пера). Куски не хранятся: сервер только рассылает их,
 * готовая линия приходит обычным create с тем же id (strokeId) и заменяет черновик.
 * points — только новые точки с прошлого куска; seq — номер куска; cancel — линию бросили.
 */
export type WhiteboardLiveChunk = {
  strokeId: string;
  page: number;
  seq: number;
  tool: StrokeData["tool"];
  color: string;
  width: number;
  points: number[];
  cancel?: boolean;
};

/** Точек (пар) в одном куске: браузер шлёт куски раз в ~30 мс, это с огромным запасом. */
export const WHITEBOARD_LIVE_MAX_POINTS = 1000;

export function parseLiveChunk(raw: unknown): WhiteboardLiveChunk | null {
  if (!raw || typeof raw !== "object") {
    return null;
  }

  const input = raw as Record<string, unknown>;
  const page = parsePage(input.page, WHITEBOARD_PAGE_CEILING);
  const seq = typeof input.seq === "number" && Number.isInteger(input.seq) && input.seq >= 0 && input.seq <= 1_000_000 ? input.seq : null;

  if (!isWhiteboardItemId(input.strokeId) || page === null || seq === null) {
    return null;
  }

  const cancel = input.cancel === true;
  // Отмена проходит и при запрете рисовать, поэтому точек не несёт: иначе запрет обходился бы ею.
  const points = !cancel && Array.isArray(input.points) ? input.points : [];

  if (points.length > WHITEBOARD_LIVE_MAX_POINTS * 2 || (!cancel && points.length === 0)) {
    return null;
  }

  // Стиль и точки проверяются тем же разбором, что и у готовой линии (пустой кусок отмены — без точек).
  const stroke = parseStrokeData({ tool: input.tool, color: input.color, width: input.width, points: cancel ? [0, 0] : points });

  if (!stroke) {
    return null;
  }

  return {
    strokeId: input.strokeId,
    page,
    seq,
    tool: stroke.tool,
    color: stroke.color,
    width: stroke.width,
    points: cancel ? [] : stroke.points,
    ...(cancel ? { cancel: true } : {})
  };
}

/**
 * Порядок кусков у получателя. Браузер шлёт куски, не дожидаясь ответа на предыдущий (иначе на
 * медленной сети линия росла бы рывками раз в пинг), поэтому сеть может их переставить. Кусок
 * кладётся по номеру: подряд идущие — сразу, забежавший вперёд — ждёт пропущенный (до
 * WHITEBOARD_LIVE_GAP_MS, потом flushLiveGap отдаёт всё по порядку), опоздавший — отбрасывается.
 * Возвращает точки, которые можно дорисовать сейчас, по порядку.
 */
export type LiveOrderState = { nextSeq: number; pending: Map<number, number[]> };

export const WHITEBOARD_LIVE_GAP_MS = 150;

export function acceptLiveChunk(state: LiveOrderState, seq: number, points: readonly number[]): number[] {
  if (seq < state.nextSeq) {
    return [];
  }

  if (seq > state.nextSeq) {
    state.pending.set(seq, [...points]);
    return [];
  }

  const ready = [...points];
  state.nextSeq += 1;

  while (state.pending.has(state.nextSeq)) {
    ready.push(...(state.pending.get(state.nextSeq) ?? []));
    state.pending.delete(state.nextSeq);
    state.nextSeq += 1;
  }

  return ready;
}

/** Пропущенный кусок так и не пришёл: отдаём отложенные по порядку, пропуск — прямой отрезок. */
export function flushLiveGap(state: LiveOrderState): number[] {
  const seqs = [...state.pending.keys()].sort((a, b) => a - b);
  const ready = seqs.flatMap((seq) => state.pending.get(seq) ?? []);
  state.pending.clear();

  if (seqs.length > 0) {
    state.nextSeq = seqs[seqs.length - 1] + 1;
  }

  return ready;
}

/**
 * Сколько точек дорисовать за кадр, если пришло больше, чем показано. Точки появляются не скачком,
 * а за 2–3 кадра (~16 мс каждый): пачка, задержанная сетью, разворачивается плавно, а отставание
 * не копится.
 */
export function liveRevealPoints(backlogPoints: number): number {
  return backlogPoints <= 0 ? 0 : Math.max(1, Math.ceil(backlogPoints / 3));
}

/* ───────────── геометрия ───────────── */

/**
 * Прореживание точек линии: соседняя точка ближе minDistance не добавляет ничего, кроме веса.
 * Первая и последняя точки остаются всегда.
 */
export function thinStrokePoints(points: readonly number[], minDistance: number): number[] {
  if (points.length <= 4) {
    return [...points];
  }

  const result = [points[0], points[1]];
  const last = points.length - 2;

  for (let index = 2; index < last; index += 2) {
    const dx = points[index] - result[result.length - 2];
    const dy = points[index + 1] - result[result.length - 1];

    if (dx * dx + dy * dy >= minDistance * minDistance) {
      result.push(points[index], points[index + 1]);
    }
  }

  result.push(points[last], points[last + 1]);

  return result;
}

/**
 * SVG-путь линии: сглаживание квадратичными кривыми через середины отрезков. Одна точка —
 * короткий отрезок нулевой длины (с круглыми концами это точка).
 */
export function strokePath(points: readonly number[]): string {
  if (points.length < 2) {
    return "";
  }

  const x0 = round1(points[0]);
  const y0 = round1(points[1]);

  if (points.length === 2) {
    return `M${x0} ${y0}L${round1(x0 + 0.01)} ${y0}`;
  }

  if (points.length === 4) {
    return `M${x0} ${y0}L${round1(points[2])} ${round1(points[3])}`;
  }

  let path = `M${x0} ${y0}`;

  for (let index = 2; index < points.length - 2; index += 2) {
    const cx = points[index];
    const cy = points[index + 1];
    const mx = (cx + points[index + 2]) / 2;
    const my = (cy + points[index + 3]) / 2;
    path += `Q${round1(cx)} ${round1(cy)} ${round1(mx)} ${round1(my)}`;
  }

  path += `L${round1(points[points.length - 2])} ${round1(points[points.length - 1])}`;

  return path;
}

export type Box = { minX: number; minY: number; maxX: number; maxY: number };

export function strokeBounds(points: readonly number[]): Box {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (let index = 0; index < points.length; index += 2) {
    minX = Math.min(minX, points[index]);
    maxX = Math.max(maxX, points[index]);
    minY = Math.min(minY, points[index + 1]);
    maxY = Math.max(maxY, points[index + 1]);
  }

  return { minX, minY, maxX, maxY };
}

function distanceToSegmentSquared(px: number, py: number, ax: number, ay: number, bx: number, by: number) {
  const dx = bx - ax;
  const dy = by - ay;
  const lengthSquared = dx * dx + dy * dy;
  const t = lengthSquared === 0 ? 0 : Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lengthSquared));
  const cx = ax + t * dx - px;
  const cy = ay + t * dy - py;

  return cx * cx + cy * cy;
}

/** Задевает ли ластик радиуса radius в точке (x, y) линию (с учётом её толщины). */
export function strokeHit(stroke: Pick<StrokeData, "points" | "width">, x: number, y: number, radius: number): boolean {
  const reach = radius + stroke.width / 2;
  const points = stroke.points;
  const bounds = strokeBounds(points);

  if (x < bounds.minX - reach || x > bounds.maxX + reach || y < bounds.minY - reach || y > bounds.maxY + reach) {
    return false;
  }

  if (points.length === 2) {
    return distanceToSegmentSquared(x, y, points[0], points[1], points[0], points[1]) <= reach * reach;
  }

  for (let index = 0; index < points.length - 2; index += 2) {
    if (distanceToSegmentSquared(x, y, points[index], points[index + 1], points[index + 2], points[index + 3]) <= reach * reach) {
      return true;
    }
  }

  return false;
}

/* ───────────── вид (сдвиг и масштаб) ───────────── */

/** Экран = мир × scale + (x, y). */
export type WhiteboardView = { x: number; y: number; scale: number };

export function clampScale(scale: number) {
  return Math.min(MAX_SHEET_SCALE, Math.max(MIN_SHEET_SCALE, scale));
}

export function screenToWorld(view: WhiteboardView, sx: number, sy: number) {
  return { x: (sx - view.x) / view.scale, y: (sy - view.y) / view.scale };
}

/** Масштаб вокруг точки экрана: точка мира под пальцем (курсором) остаётся на месте. */
export function zoomAt(view: WhiteboardView, sx: number, sy: number, nextScale: number): WhiteboardView {
  const scale = clampScale(nextScale);
  const world = screenToWorld(view, sx, sy);

  return { scale, x: sx - world.x * scale, y: sy - world.y * scale };
}

/** Прямоугольник элемента в мире (текст — примерно: точная высота известна только в браузере). */
export function itemBounds(item: Pick<WhiteboardItem, "kind" | "data">): Box {
  if (item.kind === "STROKE") {
    const stroke = item.data as StrokeData;
    const box = strokeBounds(stroke.points);
    const half = stroke.width / 2;

    return { minX: box.minX - half, minY: box.minY - half, maxX: box.maxX + half, maxY: box.maxY + half };
  }

  if (item.kind === "IMAGE") {
    const image = item.data as ImageData;

    return { minX: image.x, minY: image.y, maxX: image.x + image.w, maxY: image.y + image.h };
  }

  const text = item.data as TextData;
  const lines = text.text.split("\n").length;

  return {
    minX: text.x,
    minY: text.y,
    maxX: text.x + (text.w ?? Math.min(800, text.text.length * text.size * 0.6)),
    maxY: text.y + lines * text.size * 1.6
  };
}

/**
 * Что из снимка доски видит нейросеть: всё, что сделали ученики, по которым она разрешена, и линии с карточками ведущих.
 * Фото, которые положил ведущий, — нет: на них бывает работа другого ученика. Автор неизвестен (аккаунт удалён) — тоже нет.
 */
export function itemsForAi(items: readonly WhiteboardItem[], authors: { leaders: ReadonlySet<string>; students: ReadonlySet<string> }) {
  return items.filter(
    ({ authorId, kind }) => authorId !== null && (authors.students.has(authorId) || (kind !== "IMAGE" && authors.leaders.has(authorId)))
  );
}

export function unionBounds(boxes: readonly Box[]): Box | null {
  if (boxes.length === 0) {
    return null;
  }

  return boxes.reduce((all, box) => ({
    minX: Math.min(all.minX, box.minX),
    minY: Math.min(all.minY, box.minY),
    maxX: Math.max(all.maxX, box.maxX),
    maxY: Math.max(all.maxY, box.maxY)
  }));
}

/** Размер картинки на доске: в пределах maxWidth × maxHeight мира, без увеличения. */
export function fitImageSize(width: number, height: number, maxWidth: number, maxHeight: number) {
  const ratio = Math.min(1, maxWidth / width, maxHeight / height);

  return { w: Math.max(8, Math.round(width * ratio)), h: Math.max(8, Math.round(height * ratio)) };
}

/**
 * Ладонь и стилус: пока на устройстве не было стилуса, палец рисует. Как только появился
 * стилус, касание пальцем только двигает и масштабирует доску — ладонь, лежащая на экране,
 * не оставляет следов (так делают GoodNotes и Notability).
 */
export function touchDraws(penSeen: boolean) {
  return !penSeen;
}

/** Опознаёт PNG и JPEG по первым байтам: тип из запроса не доверяем. */
export function sniffWhiteboardImage(bytes: Uint8Array): "image/png" | "image/jpeg" | null {
  if (bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
    return "image/png";
  }

  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return "image/jpeg";
  }

  return null;
}

/**
 * Годится ли картинка для доски: PNG или JPEG с кадром не больше MAX_DECODED_PIXELS, как у фото решений.
 * Размер — из заголовка, пиксели не распаковываются: файл в 48 КБ может заявлять кадр в 400 Мп, а
 * распаковывали бы его браузеры всех участников и Chromium снимка доски. Размер не читается — тоже
 * отказ: такую картинку никто не покажет, а пропуск был бы обходом потолка.
 */
export function inspectWhiteboardImage(
  bytes: Uint8Array
): { ok: true; mime: "image/png" | "image/jpeg" } | { ok: false; reason: "badImage" | "tooManyPixels" } {
  const mime = sniffWhiteboardImage(bytes);
  const size = mime && readImageSize(bytes);

  if (!size || size.width * size.height === 0) {
    return { ok: false, reason: "badImage" };
  }

  return size.width * size.height > MAX_DECODED_PIXELS ? { ok: false, reason: "tooManyPixels" } : { ok: true, mime };
}

/** Случайный id элемента (браузер задаёт сам: линия рисуется до ответа сервера). */
export function newWhiteboardItemId(random: () => number = Math.random): string {
  const alphabet = "abcdefghijklmnopqrstuvwxyz0123456789";
  let id = "";

  for (let index = 0; index < 20; index += 1) {
    id += alphabet[Math.floor(random() * alphabet.length)];
  }

  return id;
}
