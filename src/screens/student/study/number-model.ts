// Pure rules of the page of one number: where it is set, and what is said when it is not. No React: unit-tested in
// tests/student-study-models.test.ts.
import type { ActiveLessonDto, GetHomeworksResponse, HomeworkNumberStatus, HomeworkSummaryDto, LessonItemDto } from "@/api/types";
import type { LessonRecordOf, RecordedSubmission } from "@/domain/lesson-record";
import { DAY_MS } from "@/domain/moscow-time";
import { normalizeHomeworkNumber } from "@/domain/numbers";
import type { SolutionCheckErrorCode } from "@/domain/solution-check-error-text";
import { format } from "@/lib/i18n";

import { isCheckRunning, lessonFailure, lessonOutcome, lessonParts, splitHomeworks, visibleLessonItems, type LessonOutcome, type LessonOutcomeTexts } from "../work/logic";

/**
 * Every homework of the student that holds the number, the finished ones too: the page names one of them, and only a question
 * about such a number reaches the teacher — he reads the notes in the homeworks he has given.
 */
export function homeworksWithNumber<T extends { numbers: readonly { homeworkNumberId: string }[] }>(assignments: readonly T[], homeworkNumberId: string): T[] {
  return assignments.filter((homework) => homework.numbers.some((entry) => entry.homeworkNumberId === homeworkNumberId));
}

/** A number as the homeworks know it. */
export type SetNumber = { id: string; status: HomeworkNumberStatus | null };

/**
 * The number of the page as the list of homeworks has it, by its label, `10203` = `010203`: the list is in the phone already, and the
 * page of the homework can be asked for at once, not after the number itself has come.
 */
export function numberInHomeworks(assignments: readonly Pick<HomeworkSummaryDto, "numbers">[] | undefined, label: string): SetNumber | null {
  const wanted = normalizeHomeworkNumber(label);
  for (const { numbers } of assignments ?? []) {
    const entry = numbers.find(({ number }) => normalizeHomeworkNumber(number) === wanted);
    if (entry) return { id: entry.homeworkNumberId, status: entry.status };
  }
  return null;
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
  /**
   * Set nowhere now: `unset` — not solved, and a red number of no homework frightened and said nothing; `solved` — his homeworks have
   * never had it, and where the mark has come from the app does not know. Null — it stands somewhere, or the lesson is not read. What a
   * lesson has said of it (`lessonWord`) stands in the place of either.
   */
  nowhere: "unset" | "solved" | null;
};

export function numberPlace(
  number: SetNumber,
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
  const somewhere = homework !== null || lessonItem !== null || lesson === undefined;
  return { homework, lessonItem, nowhere: somewhere ? null : solved ? "solved" : "unset" };
}

/** So long a lesson that is over is worth a word on the page of its number. */
const LESSON_TOLD_MS = 7 * DAY_MS;

export type LessonWordTexts = {
  /** The words of the card on «Занятие». */
  outcome: LessonOutcomeTexts;
  /** «Проверяется…», of the lesson that is on. */
  checking: string;
  /** Why the check broke off: `lessonFailure`. */
  failure: (errorCode: SolutionCheckErrorCode | null) => string;
  /** «Сдано на занятии {when}» — its check was still on when the lesson was last seen. */
  handedIn: string;
  /** «Сдано на занятии {when}, отметку поставит учитель» */
  waits: string;
  /** «На занятии: перерешай», of the lesson that is on as well: a bare «Перерешай» did not say whose word it is (Вера). */
  redo: string;
  /** «сегодня в 17:36» */
  when: (submittedAt: string) => string;
};

/**
 * What a lesson has said of the number, for its own page. While the lesson is on — what its card says there, «Проверяется…» and the remark
 * too (Полина: nothing at all of a photo that was being checked). When it is over (`record`) — that the solution was handed in and who marks it, or that it is to
 * be solved again: five minutes after «1 у учителя» the page said «в твоих ДЗ его нет» (Софья). A mark ends it, and so does a week;
 * that a teacher has confirmed «не решено» since cannot be told. `checkedAt` — when what a homework says of the number was handed in:
 * the newer one speaks. Null — nothing to say.
 */
export function lessonWord(
  said: {
    status: HomeworkNumberStatus | null;
    item: Pick<LessonItemDto, "result" | "submission"> | null;
    record: LessonRecordOf<RecordedSubmission & NonNullable<LessonItemDto["submission"]>> | null;
    checkedAt: string | null;
    now: number;
  },
  t: LessonWordTexts,
): LessonOutcome | null {
  const { status, item, record, checkedAt, now } = said;
  const isOlder = (at: string | undefined) => checkedAt !== null && at !== undefined && Date.parse(at) < Date.parse(checkedAt);
  if (item) {
    if (isOlder(item.submission?.submittedAt)) return null;
    if (isCheckRunning(item.submission?.status)) return { tone: "waiting", text: t.checking, remark: null };
    const failed = lessonFailure(item);
    if (failed) return { tone: "muted", text: t.failure(failed.errorCode), remark: null };
    const outcome = lessonOutcome(item, t.outcome);
    return outcome?.tone === "RED" ? { ...outcome, text: t.redo } : outcome;
  }
  if (!record || status === "GREEN" || status === "YELLOW" || isOlder(record.submittedAt)) return null;
  if (now - Date.parse(record.submittedAt) >= LESSON_TOLD_MS) return null;
  const outcome = lessonOutcome(record, t.outcome);
  const when = t.when(record.submittedAt);
  if (outcome?.tone === "RED") return { ...outcome, text: t.redo };
  if (outcome?.tone === "waiting") return { tone: "waiting", text: format(t.waits, { when }), remark: null };
  // Marked, or not in time: the lesson has said all it had to.
  return record.result === null ? { tone: "waiting", text: format(t.handedIn, { when }), remark: null } : null;
}
