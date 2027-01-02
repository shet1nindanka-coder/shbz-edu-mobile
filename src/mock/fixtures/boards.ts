/**
 * Whiteboards (101-sync-contract §11, 95-sync-whiteboard §3.7), built after the lessons. Only `les_live` has a board row: an open lesson, so its A4 sheets
 * have names — the shared one, one for each of the three pupils by the alphabet, a second one Полина has added, and a second shared one of Игорь:
 *
 * | 1 | shared | Анна's card of № 010203, her derivation in a rectangle, the photo |
 * | 2 | Артём | the card of № 010213, the only number he has open, and his line (a student selects only his own) |
 * | 3 | Кирилл | empty: he has not come |
 * | 4 | Полина | the card of № 010205 and under it her two lines — what she can hand in |
 * | 5 | Полина · 2 | one line |
 * | 6 | shared · 2 | Игорь's two strokes |
 *
 * Everything lies on its sheet (`fitsSheet`) and nothing touches. A text on the board is a condition card and nothing else (95-sync-whiteboard C1).
 * Every other lesson gets its board on the first open read (`les_live_igor` — named as well; `les_dasha_soon`, one to one, whose window is already open)
 * or shows a not-open phase (`les_ilya_tomorrow` upcoming, `les_unscheduled` unscheduled, `les_g_unfinalized` closed). Item ids are `wb_*`
 * (`isWhiteboardItemId`).
 *
 * Полина has four numbers she can hand in (010205, 010206, 010207, 010209): a frame around the card and her lines names
 * № 010205, a frame around the lines alone asks. Two boards that have closed left their PDF (96 R27).
 */
import type { IsoDateTime, WhiteboardImageData as ImageData, StrokeData, TextData, WhiteboardItemData, WhiteboardItemKindName } from "@/api/types";
import { MINUTE_MS } from "@/domain/moscow-time";
import { fitImageSize, whiteboardPdfExpiresAt, whiteboardWindow } from "@/domain/whiteboard";
import { BOARD_CARD, BOARD_CARD_BASE_SIZE } from "@/domain/whiteboard-card";
import type { SheetOwner } from "@/domain/whiteboard-owners";
import { shapePoints } from "@/domain/whiteboard-select";
import { SHEET_CELL } from "@/domain/whiteboard-sheet";
import { getDictionary } from "@/i18n/get-dictionary";
import { format } from "@/lib/i18n/format";

import type { MockFileSample } from "../assets";
import type { FixtureBuilder } from "./builder";
import { USER, numberId } from "./ids";

/** Every bundled photo sample is a 900 × 1200 JPEG (`assets/mock-files/photo-N.jpg`). */
const PHOTO_SAMPLE_SIZE = { width: 900, height: 1200 } as const;
/** About what such a sample weighs: the board's volume budget counts the bytes of its pictures. */
const PHOTO_SAMPLE_BYTES = 85_000;

/** The box of the sheet the photo is fitted into, board units. */
const IMAGE_BOX = { width: 640, height: 480 } as const;

const LESSON_ID = "les_live";

export function addBoards(b: FixtureBuilder): void {
  const owner = (id: string): SheetOwner => ({ id, name: b.tables.users.find((row) => row.id === id)!.name });
  const sheetOwners = [null, owner(USER.artem), owner(USER.kirill), owner(USER.polina), owner(USER.polina), null];
  b.add("boards", { id: LESSON_ID, lessonId: LESSON_ID, pageCount: sheetOwners.length, studentsLocked: false, teacherPage: 0, sheetOwners });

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

  /** Where a card goes on a sheet that is still empty (`placeCardOnSheet`). */
  const card = (label: string): TextData => ({ x: SHEET_CELL * 2, y: SHEET_CELL, text: conditionCardText(b, label), color: "#1f2328", size: BOARD_CARD_BASE_SIZE, card: true, w: BOARD_CARD.width });

  // Sheet 1, shared: the condition of the first number of the first participant by name, solved by Анна under it.
  item("wb_live_card_010203", 0, "TEXT", USER.anna, 20, card("010203"));
  item("wb_live_highlight", 0, "STROKE", USER.anna, 18, { tool: "highlighter", color: "#ffd43b", width: 24, points: [60, 152, 340, 154] });
  item("wb_live_derivation", 0, "STROKE", USER.anna, 16, pen("#1f2328", 4, [80, 242, 92, 228, 106, 242, 120, 230, 136, 244, 150, 232, 166, 246, 182, 234]));
  item("wb_live_underline", 0, "STROKE", USER.anna, 15, pen("#e03131", 4, [70, 280, 380, 284]));
  item("wb_live_arrow", 0, "STROKE", USER.anna, 14, pen("#1e66f5", 4, [400, 280, 520, 220], { straight: true, arrow: true }));
  item("wb_live_rect", 0, "STROKE", USER.anna, 13, pen("#2f9e44", 2, shapePoints("rect", 50, 120, 640, 310), { straight: true }));
  const size = fitImageSize(PHOTO_SAMPLE_SIZE.width, PHOTO_SAMPLE_SIZE.height, IMAGE_BOX.width, IMAGE_BOX.height);
  const photo: ImageData = { x: 240, y: 360, w: size.w, h: size.h };
  item("wb_live_photo", 0, "IMAGE", USER.anna, 9, photo, { sample: "photo3", mime: "image/jpeg" });

  // Sheet 2, Артём's: his own line is the only item a student may select on this board.
  item("wb_live_card_010213", 1, "TEXT", USER.anna, 10, card("010213"));
  item("wb_live_artem_line", 1, "STROKE", USER.artem, 7, pen("#7048e8", 2, [60, 140, 80, 160, 100, 140, 120, 160]));

  // Sheet 4, Полина's: the number she got wrong at the lesson — Анна puts its condition on her sheet, she solves it right under the card.
  item("wb_live_card_010205", 3, "TEXT", USER.anna, 8, card("010205"));
  item("wb_live_polina_work1", 3, "STROKE", USER.polina, 4, pen("#1e66f5", 4, scribble(70, 140, 210, 9)));
  item("wb_live_polina_work2", 3, "STROKE", USER.polina, 3, pen("#1e66f5", 4, scribble(70, 186, 130, 6)));

  // Sheet 5: the second one she has added.
  item("wb_live_polina_draft", 4, "STROKE", USER.polina, 2, pen("#1e66f5", 4, scribble(70, 80, 260, 11)));

  // Sheet 6, the second shared one: Игорь (co-leader).
  item("wb_live_igor_curve", 5, "STROKE", USER.igor, 5, pen("#f08c00", 4, [100, 100, 300, 120, 500, 100]));
  item("wb_live_igor_zigzag", 5, "STROKE", USER.igor, 2, pen("#1f2328", 2, [100, 200, 140, 260, 180, 200, 220, 260]));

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
 * rows are gone by then, and only sheets with something on them are printed — two, as in the sample that stands for them (`board-pdf.pdf`).
 */
function addBoardPdfs(b: FixtureBuilder): void {
  for (const lessonId of ["les_open_past", "les_g_unfinalized"]) {
    const { savedAt, until } = boardPdfTimes(b, lessonId);
    b.add("boardPdfs", { id: lessonId, lessonId, pageCount: 2, createdAt: savedAt, expiresAt: until });
  }
}

/** When the PDF of a closed board was saved and until when it is kept; the notices of `notifications.ts` say the same. */
export function boardPdfTimes(b: FixtureBuilder, lessonId: string): { savedAt: IsoDateTime; until: IsoDateTime } {
  const lesson = b.tables.lessons.find((row) => row.id === lessonId);
  const window = lesson ? whiteboardWindow(lesson) : null;
  if (!window) throw new Error(`Fixtures: lesson ${lessonId} has no board window.`);
  return { savedAt: window.closesAt.toISOString(), until: whiteboardPdfExpiresAt(window.closesAt).toISOString() };
}
