/**
 * Whiteboards (93-sync-whiteboard §3.7), built after the lessons. Only the running lesson `les_live` has a board
 * row: two pages, page 0 with Анна's derivation (pen, underline, arrow, highlighter, a rectangle), the condition
 * card of the first number of the first participant by name, a formula, a photo and one stroke of Артём (a student
 * selects only his own); page 1 with two strokes of Игорь. Every other lesson gets its board on the first open
 * read (`les_dasha_soon`, whose window is already open) or shows a not-open phase (`les_ilya_tomorrow` upcoming,
 * `les_unscheduled` unscheduled, `les_g_unfinalized` closed). Item ids are `wb_*` (`isWhiteboardItemId`).
 */
import type { IsoDateTime, WhiteboardImageData as ImageData, StrokeData, TextData, WhiteboardItemData, WhiteboardItemKindName } from "@/api/types";
import { MINUTE_MS } from "@/domain/moscow-time";
import { fitImageSize } from "@/domain/whiteboard";
import { shapePoints } from "@/domain/whiteboard-select";
import { getDictionary } from "@/i18n/get-dictionary";
import { format } from "@/lib/i18n/format";

import type { MockFileSample } from "../assets";
import type { FixtureBuilder } from "./builder";
import { USER } from "./ids";

/** Every bundled photo sample is a 900 × 1200 JPEG (`assets/mock-files/photo-N.jpg`). */
const PHOTO_SAMPLE_SIZE = { width: 900, height: 1200 } as const;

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
    });
  };
  const pen = (color: string, width: number, points: number[], shape: Pick<StrokeData, "straight" | "arrow"> = {}): StrokeData => ({ tool: "pen", color, width, points, ...shape });

  // The condition card: «№ <number>\n\n<condition>» of the first item of the first participant by name, as the
  // site builds it at insert time (Russian `dict.common.numberSign`).
  const card = conditionCardText(b);
  if (card) {
    const text: TextData = { x: 80, y: 40, text: card, color: "#1f2328", size: 16, card: true, w: 560 };
    item("wb_live_card_010203", 0, "TEXT", USER.anna, 20, text);
  }
  item("wb_live_highlight", 0, "STROKE", USER.anna, 18, { tool: "highlighter", color: "#ffd43b", width: 24, points: [100, 172, 380, 174] });
  item("wb_live_derivation", 0, "STROKE", USER.anna, 16, pen("#1f2328", 4, [120, 262, 132, 248, 146, 262, 160, 250, 176, 264, 190, 252, 206, 266, 222, 254]));
  item("wb_live_underline", 0, "STROKE", USER.anna, 15, pen("#e03131", 4, [110, 300, 420, 304]));
  item("wb_live_arrow", 0, "STROKE", USER.anna, 14, pen("#1e66f5", 4, [440, 300, 560, 240], { straight: true, arrow: true }));
  item("wb_live_rect", 0, "STROKE", USER.anna, 13, pen("#2f9e44", 2, shapePoints("rect", 90, 140, 680, 330), { straight: true }));
  const formula: TextData = { x: 120, y: 360, text: "$\\log_3 x = 2 \\Rightarrow x = 9$", color: "#1e66f5", size: 22 };
  item("wb_live_formula", 0, "TEXT", USER.anna, 11, formula);
  const size = fitImageSize(PHOTO_SAMPLE_SIZE.width, PHOTO_SAMPLE_SIZE.height, IMAGE_BOX.width, IMAGE_BOX.height);
  const photo: ImageData = { x: 720, y: 60, w: size.w, h: size.h };
  item("wb_live_photo", 0, "IMAGE", USER.anna, 9, photo, { sample: "photo3", mime: "image/jpeg" });
  // Артём's own line: the only item a student may select on this board.
  item("wb_live_artem_line", 0, "STROKE", USER.artem, 7, pen("#7048e8", 2, [140, 420, 160, 440, 180, 420, 200, 440]));

  // Page 1: Игорь (co-leader).
  item("wb_live_igor_curve", 1, "STROKE", USER.igor, 5, pen("#f08c00", 4, [100, 100, 300, 120, 500, 100]));
  item("wb_live_igor_zigzag", 1, "STROKE", USER.igor, 2, pen("#1f2328", 2, [100, 200, 140, 260, 180, 200, 220, 260]));
}

/** «№ 010203\n\nРешите уравнение …» — the first item (by order) of the participant whose name sorts first. */
function conditionCardText(b: FixtureBuilder): string | null {
  const participants = b.tables.participants
    .filter((row) => row.lessonId === LESSON_ID)
    .map((row) => ({ row, name: b.tables.users.find((user) => user.id === row.studentId)?.name ?? "" }))
    .sort((left, right) => left.name.localeCompare(right.name, "ru"));
  const first = participants[0];
  if (!first) return null;
  const firstItem = b.tables.lessonItems.filter((row) => row.participantId === first.row.id).sort((left, right) => left.order - right.order)[0];
  const number = firstItem ? b.tables.numbers.find((row) => row.id === firstItem.homeworkNumberId) : undefined;
  if (!number || !number.conditionLatex) return null;
  return `${format(getDictionary("ru").common.numberSign, { n: number.number })}\n\n${number.conditionLatex}`;
}
