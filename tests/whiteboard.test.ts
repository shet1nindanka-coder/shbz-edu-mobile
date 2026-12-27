// Ported from the site (tests/whiteboard.test.ts): the same cases against the ported module.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import test from "node:test";
import {
  canDrawOnWhiteboard,
  canEditWhiteboardItem,
  fitImageSize,
  fitView,
  inspectWhiteboardImage,
  isWhiteboardItemId,
  itemBounds,
  itemsForAi,
  newWhiteboardItemId,
  parseStrokeData,
  parseTextData,
  parseWhiteboardOps,
  whiteboardOpHasCard,
  sniffWhiteboardImage,
  strokeHit,
  strokePath,
  thinStrokePoints,
  touchDraws,
  whiteboardPhase,
  whiteboardWindow,
  zoomAt,
  screenToWorld,
  WHITEBOARD_MAX_STROKE_POINTS,
  parseLiveChunk,
  acceptLiveChunk,
  flushLiveGap,
  liveRevealPoints,
  // [MOBILE] extra cases below.
  clampScale,
  parseBoardRegion,
  parseImageData,
  parseItemData,
  parsePage,
  strokeBounds,
  unionBounds,
  whiteboardPageLimit,
  WHITEBOARD_PDF_KEEP_MS,
  whiteboardPdfExpiresAt
} from "@/domain/whiteboard";

const start = new Date("2026-12-15T15:00:00Z");
const lesson = { startsAt: start, durationMinutes: 60 };
const minute = 60_000;

test("доска открывается за 30 минут до начала и живёт час после конца", () => {
  const window = whiteboardWindow(lesson);
  assert.equal(window?.opensAt.toISOString(), "2026-12-15T14:30:00.000Z");
  assert.equal(window?.closesAt.toISOString(), "2026-12-15T17:00:00.000Z");

  assert.equal(whiteboardPhase(lesson, start.getTime() - 31 * minute), "upcoming");
  assert.equal(whiteboardPhase(lesson, start.getTime() - 30 * minute), "open");
  assert.equal(whiteboardPhase(lesson, start.getTime() + 60 * minute), "open");
  assert.equal(whiteboardPhase(lesson, start.getTime() + 119 * minute), "open");
  assert.equal(whiteboardPhase(lesson, start.getTime() + 120 * minute), "closed");
});

test("у занятия без времени доски нет", () => {
  assert.equal(whiteboardWindow({ startsAt: null, durationMinutes: 60 }), null);
  assert.equal(whiteboardPhase({ startsAt: null, durationMinutes: 60 }), "unscheduled");
});

test("ведущий рисует всегда, ученик — пока не запретили, и правит только своё", () => {
  assert.equal(canDrawOnWhiteboard("leader", { studentsLocked: true }), true);
  assert.equal(canDrawOnWhiteboard("student", { studentsLocked: false }), true);
  assert.equal(canDrawOnWhiteboard("student", { studentsLocked: true }), false);

  const own = { authorId: "s1" };
  const foreign = { authorId: "t1" };
  assert.equal(canEditWhiteboardItem("student", "s1", own, { studentsLocked: false }), true);
  assert.equal(canEditWhiteboardItem("student", "s1", foreign, { studentsLocked: false }), false);
  assert.equal(canEditWhiteboardItem("student", "s1", own, { studentsLocked: true }), false);
  assert.equal(canEditWhiteboardItem("leader", "t2", own, { studentsLocked: true }), true);
});

test("линия проверяется и округляется; битые данные отклоняются", () => {
  assert.deepEqual(parseStrokeData({ tool: "pen", color: "#1E66F5", width: 4, points: [1.234, 2.345, 3, 4] }), {
    tool: "pen",
    color: "#1e66f5",
    width: 4,
    points: [1.2, 2.3, 3, 4]
  });
  assert.equal(parseStrokeData({ tool: "brush", color: "#000000", width: 4, points: [1, 2] }), null);
  assert.equal(parseStrokeData({ tool: "pen", color: "red", width: 4, points: [1, 2] }), null);
  assert.equal(parseStrokeData({ tool: "pen", color: "#000000", width: 4, points: [1, 2, 3] }), null);
  assert.equal(parseStrokeData({ tool: "pen", color: "#000000", width: 4, points: [1, Number.NaN] }), null);
  assert.equal(parseStrokeData({ tool: "pen", color: "#000000", width: 4, points: [1, 1e9] }), null);
  assert.equal(
    parseStrokeData({ tool: "pen", color: "#000000", width: 4, points: new Array((WHITEBOARD_MAX_STROKE_POINTS + 1) * 2).fill(1) }),
    null
  );
});

test("текст: только карточка условия; пустой не принимается, NUL вычищается, карточка сохраняет ширину", () => {
  // Инструмента «Текст» нет (решение владельца 18.12.2026): обычный текст без card не принимается.
  assert.equal(parseTextData({ x: 0, y: 0, text: "ответ", color: "#000000", size: 22 }), null);
  assert.equal(parseTextData({ x: 0, y: 0, text: "   ", color: "#000000", size: 22, card: true }), null);
  assert.deepEqual(parseTextData({ x: 0, y: 0, text: "a\u0000b", color: "#000000", size: 22, card: true }), {
    x: 0,
    y: 0,
    text: "ab",
    color: "#000000",
    size: 22,
    card: true
  });
  assert.deepEqual(parseTextData({ x: 1, y: 2, text: "№ 1", color: "#000000", size: 16, card: true, w: 560 }), {
    x: 1,
    y: 2,
    text: "№ 1",
    color: "#000000",
    size: 16,
    card: true,
    w: 560
  });
});

test("операции: разбираются целиком или отклоняются целиком", () => {
  const stroke = { tool: "pen", color: "#000000", width: 2, points: [0, 0, 5, 5] };
  const ops = parseWhiteboardOps(
    [
      { type: "create", items: [{ id: "abcdefgh12", page: 0, kind: "STROKE", data: stroke }] },
      { type: "remove", ids: ["abcdefgh12", "abcdefgh12"] },
      { type: "state", studentsLocked: true, pageCount: 3, teacherPage: 2 }
    ],
    30
  );
  assert.ok(ops);
  assert.equal(ops.length, 3);
  assert.deepEqual(ops[1], { type: "remove", ids: ["abcdefgh12"] });

  // Картинка создаётся только отдельным запросом с файлом.
  assert.equal(parseWhiteboardOps([{ type: "create", items: [{ id: "abcdefgh12", page: 0, kind: "IMAGE", data: {} }] }], 30), null);
  assert.equal(parseWhiteboardOps([{ type: "create", items: [{ id: "x", page: 0, kind: "STROKE", data: stroke }] }], 30), null);
  assert.equal(parseWhiteboardOps([{ type: "create", items: [{ id: "abcdefgh12", page: 5, kind: "STROKE", data: stroke }] }], 2), null);
  assert.equal(parseWhiteboardOps([{ type: "state", pageCount: 99 }], 30), null);
  assert.equal(parseWhiteboardOps([{ type: "drop" }], 30), null);
  assert.equal(parseWhiteboardOps([], 30), null);
});

test("id элемента: только безопасные символы и разумная длина", () => {
  assert.equal(isWhiteboardItemId(newWhiteboardItemId()), true);
  assert.equal(isWhiteboardItemId("short"), false);
  assert.equal(isWhiteboardItemId("abc/def/ghi"), false);
});

test("прореживание оставляет концы линии и убирает слишком близкие точки", () => {
  const thinned = thinStrokePoints([0, 0, 0.1, 0, 0.2, 0, 5, 0, 5.1, 0, 10, 0], 1);
  assert.deepEqual(thinned, [0, 0, 5, 0, 10, 0]);
  assert.deepEqual(thinStrokePoints([0, 0, 1, 1], 5), [0, 0, 1, 1]);
});

test("путь линии: точка, отрезок и сглаженная кривая", () => {
  assert.match(strokePath([1, 1]), /^M1 1L/);
  assert.equal(strokePath([0, 0, 10, 0]), "M0 0L10 0");
  assert.equal(strokePath([0, 0, 10, 0, 20, 10]), "M0 0Q10 0 15 5L20 10");
});

test("ластик задевает линию с учётом её толщины", () => {
  const stroke = { points: [0, 0, 100, 0], width: 10 };
  assert.equal(strokeHit(stroke, 50, 12, 8), true);
  assert.equal(strokeHit(stroke, 50, 30, 8), false);
  assert.equal(strokeHit({ points: [5, 5], width: 2 }, 7, 5, 2), true);
});

test("масштаб вокруг точки оставляет её на месте", () => {
  const view = { x: 10, y: 20, scale: 1 };
  const before = screenToWorld(view, 200, 150);
  const zoomed = zoomAt(view, 200, 150, 2);
  const after = screenToWorld(zoomed, 200, 150);
  assert.ok(Math.abs(before.x - after.x) < 1e-9 && Math.abs(before.y - after.y) < 1e-9);
  assert.equal(zoomAt(view, 0, 0, 100).scale, 6);
});

test("«показать всё» вписывает содержимое и не раздувает мелкое выше предела", () => {
  const view = fitView({ minX: 0, minY: 0, maxX: 1000, maxY: 500 }, 564, 400, 32);
  assert.equal(view.scale, 0.5);
  assert.equal(fitView({ minX: 0, minY: 0, maxX: 10, maxY: 10 }, 800, 600, 32, 1).scale, 1);
});

test("размер картинки на доске — в пределах, без увеличения", () => {
  assert.deepEqual(fitImageSize(1600, 1200, 800, 800), { w: 800, h: 600 });
  assert.deepEqual(fitImageSize(100, 50, 800, 800), { w: 100, h: 50 });
});

test("границы элементов для «показать всё»", () => {
  assert.deepEqual(itemBounds({ kind: "IMAGE", data: { x: 1, y: 2, w: 10, h: 20 } }), { minX: 1, minY: 2, maxX: 11, maxY: 22 });
  assert.deepEqual(itemBounds({ kind: "STROKE", data: { tool: "pen", color: "#000000", width: 4, points: [0, 0, 10, 10] } }), {
    minX: -2,
    minY: -2,
    maxX: 12,
    maxY: 12
  });
});

test("снимок для нейросети: только ученики с согласием, а у ведущего — всё, кроме фото", () => {
  const item = (id: string, authorId: string | null, kind: "STROKE" | "IMAGE" | "TEXT") => ({
    id, authorId, kind, page: 0, createdAt: "2026-12-26T12:00:00.000Z", data: { x: 0, y: 0, w: 1, h: 1 }
  });
  const items = [
    item("teacher-line", "teacher", "STROKE"),
    item("teacher-card", "teacher", "TEXT"),
    // На фото ведущего бывает работа другого ученика.
    item("teacher-photo", "teacher", "IMAGE"),
    item("allowed-line", "allowed", "STROKE"),
    item("allowed-photo", "allowed", "IMAGE"),
    item("refused-line", "refused", "STROKE"),
    item("refused-photo", "refused", "IMAGE"),
    item("deleted-line", "deleted", "STROKE"),
    item("nobody-line", null, "STROKE")
  ];

  assert.deepEqual(
    itemsForAi(items, { leaders: new Set(["teacher"]), students: new Set(["allowed"]) }).map(({ id }) => id),
    ["teacher-line", "teacher-card", "allowed-line", "allowed-photo"]
  );
});

test("после стилуса палец только двигает доску", () => {
  assert.equal(touchDraws(false), true);
  assert.equal(touchDraws(true), false);
});

test("картинка опознаётся по байтам, а не по типу из запроса", () => {
  assert.equal(sniffWhiteboardImage(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])), "image/png");
  assert.equal(sniffWhiteboardImage(new Uint8Array([0xff, 0xd8, 0xff, 0xe0])), "image/jpeg");
  assert.equal(sniffWhiteboardImage(new TextEncoder().encode("<svg>")), null);
});

test("картинка доски: огромный кадр отклоняется по заголовку, каким бы лёгким ни был файл", () => {
  const png = (width: number, height: number) => {
    // [MOBILE] no `Buffer` in the app's types.
    const bytes = new Uint8Array(33);
    bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]);
    new DataView(bytes.buffer).setUint32(16, width);
    new DataView(bytes.buffer).setUint32(20, height);
    return bytes;
  };
  const jpeg = (width: number, height: number, before: number[] = []) =>
    new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 4, 0, 0, ...before, 0xff, 0xc0, 0, 17, 8, height >> 8, height & 255, width >> 8, width & 255, 3, 1, 0x22, 0, 2, 0x11, 1, 3, 0x11, 1]);

  assert.deepEqual(inspectWhiteboardImage(png(1600, 1200)), { ok: true, mime: "image/png" });
  assert.deepEqual(inspectWhiteboardImage(jpeg(1600, 1200)), { ok: true, mime: "image/jpeg" });
  // Ровно потолок ещё годится.
  assert.deepEqual(inspectWhiteboardImage(png(10_000, 6_000)), { ok: true, mime: "image/png" });
  assert.deepEqual(inspectWhiteboardImage(png(20_000, 20_000)), { ok: false, reason: "tooManyPixels" });
  assert.deepEqual(inspectWhiteboardImage(jpeg(60_000, 60_000)), { ok: false, reason: "tooManyPixels" });
  // Размер спрятан или не заявлен: декодер такое может и распаковать, поэтому не пропускаем.
  assert.deepEqual(inspectWhiteboardImage(jpeg(60_000, 60_000, [0x00, 0x11])), { ok: false, reason: "badImage" });
  assert.deepEqual(inspectWhiteboardImage(jpeg(1600, 0)), { ok: false, reason: "badImage" });
  assert.deepEqual(inspectWhiteboardImage(new Uint8Array([0xff, 0xd8, 0xff, 0xe0])), { ok: false, reason: "badImage" });
  assert.deepEqual(inspectWhiteboardImage(new TextEncoder().encode("<svg>")), { ok: false, reason: "badImage" });
});

test("в одном запросе точек не больше потолка: тело не разрастается до мегабайт", () => {
  const line = (id: string) => ({
    id,
    page: 0,
    kind: "STROKE",
    data: { tool: "pen", color: "#000000", width: 2, points: new Array(6000).fill(1) }
  });
  const items = Array.from({ length: 11 }, (_, index) => line(`linelinel${String(index).padStart(3, "0")}`));
  assert.equal(parseWhiteboardOps([{ type: "create", items }], 30), null);
  assert.ok(parseWhiteboardOps([{ type: "create", items: items.slice(0, 10) }], 30));
});


test("кусок линии во время письма: проверка как у готовой линии, отмена — без точек", () => {
  const chunk = { strokeId: "livestroke01", page: 0, seq: 3, tool: "pen", color: "#1E66F5", width: 4, points: [1.26, 2, 3, 4] };
  assert.deepEqual(parseLiveChunk(chunk), { strokeId: "livestroke01", page: 0, seq: 3, tool: "pen", color: "#1e66f5", width: 4, points: [1.3, 2, 3, 4] });
  assert.deepEqual(parseLiveChunk({ ...chunk, points: [], cancel: true }), {
    strokeId: "livestroke01",
    page: 0,
    seq: 3,
    tool: "pen",
    color: "#1e66f5",
    width: 4,
    points: [],
    cancel: true
  });
  // Точки в отмене не рассылаются: она проходит и при запрете рисовать.
  assert.deepEqual(parseLiveChunk({ ...chunk, cancel: true })?.points, []);
  assert.equal(parseLiveChunk({ ...chunk, points: [] }), null);
  assert.equal(parseLiveChunk({ ...chunk, strokeId: "bad id" }), null);
  assert.equal(parseLiveChunk({ ...chunk, page: 30 }), null);
  assert.equal(parseLiveChunk({ ...chunk, seq: -1 }), null);
  assert.equal(parseLiveChunk({ ...chunk, points: new Array(2002).fill(1) }), null);
  assert.equal(parseLiveChunk({ ...chunk, color: "blue" }), null);
});

test("куски линии у получателя встают по порядку, даже если сеть их переставила", () => {
  const state = { nextSeq: 0, pending: new Map<number, number[]>() };
  assert.deepEqual(acceptLiveChunk(state, 0, [0, 0]), [0, 0]);
  assert.deepEqual(acceptLiveChunk(state, 2, [2, 2]), []);
  assert.deepEqual(acceptLiveChunk(state, 1, [1, 1]), [1, 1, 2, 2]);
  assert.equal(state.nextSeq, 3);
  // Опоздавший дубль не рисуется дважды.
  assert.deepEqual(acceptLiveChunk(state, 1, [1, 1]), []);
  // Пропущенный так и не пришёл — отложенные отдаются по порядку.
  assert.deepEqual(acceptLiveChunk(state, 5, [5, 5]), []);
  assert.deepEqual(acceptLiveChunk(state, 4, [4, 4]), []);
  assert.deepEqual(flushLiveGap(state), [4, 4, 5, 5]);
  assert.equal(state.nextSeq, 6);
});

test("пачка точек дорисовывается за несколько кадров, а не скачком", () => {
  assert.equal(liveRevealPoints(0), 0);
  assert.equal(liveRevealPoints(1), 1);
  assert.equal(liveRevealPoints(9), 3);
  let backlog = 30;
  let frames = 0;
  while (backlog > 0) {
    backlog -= liveRevealPoints(backlog);
    frames += 1;
  }
  assert.ok(frames >= 3 && frames <= 8);
});

test("whiteboardOpHasCard: карточку условия узнаёт в create и update, линию — нет", () => {
  const text = { x: 0, y: 0, text: "$\\Huge x$", color: "#111111", size: 24 };
  const stroke = { tool: "pen" as const, color: "#111111", width: 2, points: [0, 0] };
  assert.equal(whiteboardOpHasCard({ type: "create", items: [{ id: "abcdefgh", page: 0, kind: "STROKE", data: stroke }] }), false);
  assert.equal(
    whiteboardOpHasCard({ type: "create", items: [{ id: "abcdefgh", page: 0, kind: "TEXT", data: { ...text, card: true } }] }),
    true
  );
  assert.equal(whiteboardOpHasCard({ type: "update", id: "abcdefgh", data: { ...text, card: true } }), true);
  assert.equal(whiteboardOpHasCard({ type: "update", id: "abcdefgh", data: text }), false);
  assert.equal(whiteboardOpHasCard({ type: "remove", ids: ["abcdefgh"] }), false);
});

// ── from the site's tests/whiteboard-print-html.test.ts and tests/lesson-board-submit.test.ts (rules of lib/whiteboard.ts) ──

test("whiteboardPdfExpiresAt: 7 дней после закрытия доски", () => {
  const closesAt = new Date("2026-12-18T16:00:00Z");
  assert.equal(whiteboardPdfExpiresAt(closesAt).getTime() - closesAt.getTime(), WHITEBOARD_PDF_KEEP_MS);
  assert.equal(whiteboardPdfExpiresAt(closesAt).toISOString(), "2026-12-25T16:00:00.000Z");
});

test("whiteboardPageLimit: места учеников + 1 учителю", () => {
  assert.equal(whiteboardPageLimit({ isOpen: false, capacity: null, participantCount: 1 }), 2);
  assert.equal(whiteboardPageLimit({ isOpen: true, capacity: 6, participantCount: 2 }), 7);
  assert.equal(whiteboardPageLimit({ isOpen: true, capacity: null, participantCount: 3 }), 4);
  assert.equal(whiteboardPageLimit({ isOpen: false, capacity: null, participantCount: 0 }), 2);
  assert.equal(whiteboardPageLimit({ isOpen: true, capacity: 100, participantCount: 0 }), 30);
});

test("parseBoardRegion: страница и рамка в пределах, мусор — null", () => {
  assert.deepEqual(parseBoardRegion(0, { minX: 10, minY: 20, maxX: 300, maxY: 400 }), { page: 0, box: { minX: 10, minY: 20, maxX: 300, maxY: 400 } });
  assert.equal(parseBoardRegion(-1, { minX: 0, minY: 0, maxX: 100, maxY: 100 }), null);
  assert.equal(parseBoardRegion(0, { minX: 0, minY: 0, maxX: 5, maxY: 100 }), null);
  assert.equal(parseBoardRegion(0, { minX: 0, minY: 0, maxX: 9000, maxY: 100 }), null);
  assert.equal(parseBoardRegion(0, { minX: "0", minY: 0, maxX: 100, maxY: 100 }), null);
  assert.equal(parseBoardRegion(0, { minX: Number.NaN, minY: 0, maxX: 100, maxY: 100 }), null);
});

// ── [MOBILE] cases the site file does not spell out; they pin the port where screens and the mock rely on it. ──

test("[MOBILE] окно считается и по ISO-строке; длительность меньше нуля не сдвигает конец раньше начала", () => {
  assert.equal(whiteboardPhase({ startsAt: "2026-12-15T15:00:00.000Z", durationMinutes: 60 }, start.getTime()), "open");
  const window = whiteboardWindow({ startsAt: start, durationMinutes: -10 });
  assert.equal(window?.closesAt.toISOString(), "2026-12-15T16:00:00.000Z");
  assert.equal(whiteboardWindow({ startsAt: "not a date", durationMinutes: 60 }), null);
});

test("[MOBILE] картинка и страница проверяются, данные элемента разбираются по виду", () => {
  assert.deepEqual(parseImageData({ x: 1.26, y: 2, w: 100.04, h: 50 }), { x: 1.3, y: 2, w: 100, h: 50 });
  assert.equal(parseImageData({ x: 0, y: 0, w: 4, h: 50 }), null);
  assert.equal(parseImageData({ x: 0, y: 0, w: 30_000, h: 50 }), null);
  assert.deepEqual(parseItemData("IMAGE", { x: 0, y: 0, w: 10, h: 10 }), { x: 0, y: 0, w: 10, h: 10 });
  assert.equal(parseItemData("TEXT", { x: 0, y: 0, text: "", color: "#000000", size: 22 }), null);
  assert.equal(parsePage(2, 3), 2);
  assert.equal(parsePage(3, 3), null);
  assert.equal(parsePage(1.5, 3), null);
});

test("[MOBILE] правка, возврат и состояние в пачке операций", () => {
  const ops = parseWhiteboardOps(
    [
      { type: "update", id: "abcdefgh12", data: { x: 1, y: 1, w: 10, h: 10 } },
      { type: "restore", ids: ["abcdefgh12"] },
      { type: "state", teacherPage: 0 }
    ],
    1
  );
  assert.deepEqual(ops, [
    { type: "update", id: "abcdefgh12", data: { x: 1, y: 1, w: 10, h: 10 } },
    { type: "restore", ids: ["abcdefgh12"] },
    { type: "state", teacherPage: 0 }
  ]);
  assert.equal(parseWhiteboardOps([{ type: "update", id: "abcdefgh12", data: null }], 1), null);
  assert.equal(parseWhiteboardOps([{ type: "remove", ids: [] }], 1), null);
  assert.equal(parseWhiteboardOps([{ type: "state", teacherPage: 1.5 }], 1), null);
});

test("[MOBILE] границы, масштаб и id по заданному случаю", () => {
  assert.deepEqual(strokeBounds([5, 1, -2, 7]), { minX: -2, minY: 1, maxX: 5, maxY: 7 });
  assert.equal(unionBounds([]), null);
  assert.deepEqual(unionBounds([{ minX: 0, minY: 0, maxX: 1, maxY: 1 }, { minX: -1, minY: 2, maxX: 3, maxY: 4 }]), {
    minX: -1,
    minY: 0,
    maxX: 3,
    maxY: 4
  });
  assert.equal(clampScale(0.01), 0.2);
  assert.equal(clampScale(2), 2);
  assert.equal(newWhiteboardItemId(() => 0), "a".repeat(20));
  assert.deepEqual(itemBounds({ kind: "TEXT", data: { x: 0, y: 0, text: "ab\ncd", color: "#000000", size: 10, card: true } }), {
    minX: 0,
    minY: 0,
    maxX: 30,
    maxY: 32
  });
});
