/**
 * Whiteboards (93-sync-whiteboard §3.7, 95-sync-whiteboard §3.7), built after the lessons. Only `les_live` has a board row:
 * two pages, page 0 with Анна's derivation (pen, underline, arrow, highlighter, a rectangle), two condition cards — the first
 * number of the first participant by name, and № 010205 with two lines of Полина under it — a photo and one stroke of
 * Артём (a student selects only his own); page 1 with two strokes of Игорь. A text on the board is a condition card and
 * nothing else (95-sync-whiteboard C1). Every other lesson gets its board on the first open read (`les_live_igor`, or
 * `les_dasha_soon`, whose window is already open) or shows a not-open phase (`les_ilya_tomorrow` upcoming,
 * `les_unscheduled` unscheduled, `les_g_unfinalized` closed). Item ids are `wb_*` (`isWhiteboardItemId`).
 *
 * Полина has four numbers she can hand in (010205, 010206, 010207, 010209): a frame around the card and her lines names
 * № 010205, a frame around the lines alone asks. Two boards that have closed left their PDF (96 R27).
 */
import type { IsoDateTime, WhiteboardImageData as ImageData, StrokeData, TextData, WhiteboardItemData, WhiteboardItemKindName } from "@/api/types";
import { MINUTE_MS } from "@/domain/moscow-time";
import { fitImageSize, whiteboardPdfExpiresAt, whiteboardWindow } from "@/domain/whiteboard";
import { shapePoints } from "@/domain/whiteboard-select";
import { getDictionary } from "@/i18n/get-dictionary";
import { format } from "@/lib/i18n/format";

import type { MockFileSample } from "../assets";
import type { FixtureBuilder } from "./builder";
import { USER, numberId } from "./ids";

/** Every bundled photo sample is a 900 × 1200 JPEG (`assets/mock-files/photo-N.jpg`). */
const PHOTO_SAMPLE_SIZE = { width: 900, height: 1200 } as const;
/** About what such a sample weighs: the board's volume budget counts the bytes of its pictures. */
const PHOTO_SAMPLE_BYTES = 85_000;

/** The world box a placed photo is fitted into (site `components/lesson-whiteboard.tsx`, insert at 640 × 480). */
const IMAGE_BOX = { width: 640, height: 480 } as const;

const LESSON_ID = "les_live";

export function addBoards(b: FixtureBuilder): void {
  b.add("boards", { id: LESSON_ID, lessonId: LESSON_ID, pageCount: 2, studentsLocked: false, teacherPage: 0 });

  const item = (
    id: string,
    page: number,
    kind: WhiteboardItemKindName,
    authorId: string,
    minutesAgo: number,
    data: WhiteboardItemData,
    image: { sample: MockFileSample; mime: "image/png" | "image/jpeg" } | null = null,
  ) => {
    const createdAt: IsoDateTime = b.rel(-minutesAgo * MINUTE_MS);
    b.add("boardItems", {
      id,
      lessonId: LESSON_ID,
      page,
      kind,
      authorId,
      data,
      createdAt,
      deletedAt: null,
      sample: image?.sample ?? null,
      localUri: null,
      imageMime: image?.mime ?? null,
      imageBytes: image ? PHOTO_SAMPLE_BYTES : 0,
    });
  };
  const pen = (color: string, width: number, points: number[], shape: Pick<StrokeData, "straight" | "arrow"> = {}): StrokeData => ({ tool: "pen", color, width, points, ...shape });

  // The condition card of the first item of the first participant by name.
  const card = (x: number, y: number, label: string): TextData => ({ x, y, text: conditionCardText(b, label), color: "#1f2328", size: 16, card: true, w: 560 });
  item("wb_live_card_010203", 0, "TEXT", USER.anna, 20, card(80, 40, "010203"));
  item("wb_live_highlight", 0, "STROKE", USER.anna, 18, { tool: "highlighter", color: "#ffd43b", width: 24, points: [100, 172, 380, 174] });
  item("wb_live_derivation", 0, "STROKE", USER.anna, 16, pen("#1f2328", 4, [120, 262, 132, 248, 146, 262, 160, 250, 176, 264, 190, 252, 206, 266, 222, 254]));
  item("wb_live_underline", 0, "STROKE", USER.anna, 15, pen("#e03131", 4, [110, 300, 420, 304]));
  item("wb_live_arrow", 0, "STROKE", USER.anna, 14, pen("#1e66f5", 4, [440, 300, 560, 240], { straight: true, arrow: true }));
  item("wb_live_rect", 0, "STROKE", USER.anna, 13, pen("#2f9e44", 2, shapePoints("rect", 90, 140, 680, 330), { straight: true }));
  const size = fitImageSize(PHOTO_SAMPLE_SIZE.width, PHOTO_SAMPLE_SIZE.height, IMAGE_BOX.width, IMAGE_BOX.height);
  const photo: ImageData = { x: 720, y: 60, w: size.w, h: size.h };
  item("wb_live_photo", 0, "IMAGE", USER.anna, 9, photo, { sample: "photo3", mime: "image/jpeg" });
  // Артём's own line: the only item a student may select on this board.
  item("wb_live_artem_line", 0, "STROKE", USER.artem, 7, pen("#7048e8", 2, [140, 420, 160, 440, 180, 420, 200, 440]));
  // The number Полина got wrong at the lesson: Анна puts its condition on the board, Полина solves it right under the card.
  item("wb_live_card_010205", 0, "TEXT", USER.anna, 8, card(80, 480, "010205"));
  item("wb_live_polina_work1", 0, "STROKE", USER.polina, 4, pen("#1e66f5", 4, scribble(110, 600, 210, 9)));
  item("wb_live_polina_work2", 0, "STROKE", USER.polina, 3, pen("#1e66f5", 4, scribble(110, 646, 130, 6)));

  // Page 1: Игорь (co-leader).
  item("wb_live_igor_curve", 1, "STROKE", USER.igor, 5, pen("#f08c00", 4, [100, 100, 300, 120, 500, 100]));
  item("wb_live_igor_zigzag", 1, "STROKE", USER.igor, 2, pen("#1f2328", 2, [100, 200, 140, 260, 180, 200, 220, 260]));

  addBoardPdfs(b);
}

/** «№ 010203\n\nРешите уравнение …», as the site builds a card at insert time (Russian `dict.common.numberSign`). */
function conditionCardText(b: FixtureBuilder, label: string): string {
  const number = b.tables.numbers.find((row) => row.id === numberId(label));
  if (!number?.conditionLatex) throw new Error(`Fixtures: number ${label} has no condition for a board card.`);
  return `${format(getDictionary("ru").common.numberSign, { n: number.number })}\n\n${number.conditionLatex}`;
}

/** A pen line that looks like a row of handwriting: `width` board units from (x, y), `letters` ups and downs of uneven height. */
function scribble(x: number, y: number, width: number, letters: number): number[] {
  const points: number[] = [];
  const steps = letters * 8;
  for (let index = 0; index <= steps; index += 1) {
    const t = index / steps;
    const height = 9 + 4 * Math.sin(index * 0.7);
    points.push(Math.round((x + width * t) * 10) / 10, Math.round((y + height * Math.sin(t * letters * 2 * Math.PI)) * 10) / 10);
  }
  return points;
}

/**
 * The PDFs of closed boards (96 R27): saved when the board closed (an hour after the lesson), kept 7 days. The board's own
 * rows are gone by then, and only pages with something on them are printed.
 */
function addBoardPdfs(b: FixtureBuilder): void {
  for (const [lessonId, pageCount] of [["les_open_past", 1], ["les_g_unfinalized", 2]] as const) {
    const { savedAt, until } = boardPdfTimes(b, lessonId);
    b.add("boardPdfs", { id: lessonId, lessonId, pageCount, createdAt: savedAt, expiresAt: until });
  }
}

/** When the PDF of a closed board was saved and until when it is kept; the notices of `notifications.ts` say the same. */
export function boardPdfTimes(b: FixtureBuilder, lessonId: string): { savedAt: IsoDateTime; until: IsoDateTime } {
  const lesson = b.tables.lessons.find((row) => row.id === lessonId);
  const window = lesson ? whiteboardWindow(lesson) : null;
  if (!window) throw new Error(`Fixtures: lesson ${lessonId} has no board window.`);
  return { savedAt: window.closesAt.toISOString(), until: whiteboardPdfExpiresAt(window.closesAt).toISOString() };
}
