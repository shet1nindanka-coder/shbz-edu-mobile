// Pure rules of the page of one number: where it is set, and what is said when it is not. No React: unit-tested in
// tests/student-study-models.test.ts.
import type { ActiveLessonDto, GetHomeworksResponse, HomeworkNumberStatus, HomeworkSummaryDto, LessonItemDto } from "@/api/types";

import { lessonParts, splitHomeworks, visibleLessonItems } from "../work/logic";

/**
 * Every homework of the student that holds the number, the finished ones too: the page names one of them, and only a question
 * about such a number reaches the teacher — he reads the notes in the homeworks he has given.
 */
export function homeworksWithNumber<T extends { numbers: readonly { homeworkNumberId: string }[] }>(assignments: readonly T[], homeworkNumberId: string): T[] {
  return assignments.filter((homework) => homework.numbers.some((entry) => entry.homeworkNumberId === homeworkNumberId));
}

/** What the page says of the number; `null` — the homeworks are not read yet, and nothing is said. */
export type NumberPlace = {
  /**
   * The homework it is handed in with, or — `done` — was: an unfinished one comes first, then the newest. Null — it stands in none,
   * and the teacher does not see its note.
   */
  homework: { assignment: HomeworkSummaryDto; done: boolean } | null;
  /** The lesson that is on has set it. */
  lessonItem: LessonItemDto | null;
  /** Not solved and set nowhere: a red number of no homework frightened and said nothing. False while the lesson is not read. */
  nowhere: boolean;
};

export function numberPlace(
  number: { id: string; status: HomeworkNumberStatus | null },
  homeworks: Pick<GetHomeworksResponse, "available" | "assignments"> | undefined,
  /** The lesson that is on, null — none; undefined — not read yet: «сейчас не задан» about a number of it would not be true. */
  lesson: Pick<ActiveLessonDto, "items" | "closesAt"> | null | undefined,
  now: number,
): NumberPlace | null {
  if (!homeworks?.available) return null;
  const { active, archived } = splitHomeworks(homeworksWithNumber(homeworks.assignments, number.id), now);
  const homework = active[0] ? { assignment: active[0], done: false } : archived[0] ? { assignment: archived[0], done: true } : null;
  // The numbers of the extra part are not named before it opens: here neither.
  const items = lesson && Date.parse(lesson.closesAt) > now ? visibleLessonItems(lessonParts(lesson.items)) : [];
  const lessonItem = items.find((item) => item.homeworkNumberId === number.id) ?? null;
  const solved = number.status === "GREEN" || number.status === "YELLOW";
  return { homework, lessonItem, nowhere: !solved && homework === null && lessonItem === null && lesson !== undefined };
}
