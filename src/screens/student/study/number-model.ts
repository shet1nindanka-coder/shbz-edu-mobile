// Pure rules of the page of one number: where it is set, and what is said when it is not. No React: unit-tested in
// tests/student-study-models.test.ts.
import type { ActiveLessonDto, GetHomeworksResponse, HomeworkNumberStatus, HomeworkSummaryDto, LessonItemDto } from "@/api/types";
import { sortHomeworksForStudent } from "@/domain/homework-attention";
import type { LessonRecordOf, RecordedSubmission } from "@/domain/lesson-record";
import { DAY_MS } from "@/domain/moscow-time";
import { normalizeHomeworkNumber } from "@/domain/numbers";
import type { SolutionCheckErrorCode } from "@/domain/solution-check-error-text";
import { format } from "@/lib/i18n";

import type { NumberVerdict } from "../work/check-model";
import { isCheckRunning, lessonFailure, lessonOutcome, lessonParts, splitHomeworks, visibleLessonItems, type LessonOutcome, type LessonOutcomeTexts } from "../work/logic";

/**
 * Every homework of the student that holds the number, the finished ones too: the page names one of them, and only a question
 * about such a number reaches the teacher — he reads the notes in the homeworks he has given.
 */
export function homeworksWithNumber<T extends { numbers: readonly { homeworkNumberId: string }[] }>(assignments: readonly T[], homeworkNumberId: string): T[] {
  return assignments.filter((homework) => homework.numbers.some((entry) => entry.homeworkNumberId === homeworkNumberId));
}

/**
 * The name a homework has in quotes, «Задан в ДЗ «Линейные уравнения»»: the one its teacher gave it, or, of the first one of a topic, its topics — it has
 * no number (102 · 1.10), and «Задан в ДЗ · Линейные уравнения» was no sentence. Null — it goes by its label, «Задан в ДЗ 2 · …».
 */
export function quotedHomeworkName(assignment: Pick<HomeworkSummaryDto, "title" | "orderInTopic" | "mainTopicTitle" | "topicTitle">): string | null {
  const title = assignment.title?.trim();
  if (title) return title;
  return assignment.orderInTopic > 1 ? null : assignment.topicTitle.trim() || assignment.mainTopicTitle?.trim() || null;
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
   * The homework it is handed in with, or — `done` — was: an unfinished one comes first — of those the one still in time, by the nearest deadline
   * (102 · 1.8: not as «дз» has them, overdue first) —, then the newest. Null — it stands in none, and the teacher does not see its note.
   */
  homework: { assignment: HomeworkSummaryDto; done: boolean } | null;
  /** The lesson that is on has set it. */
  lessonItem: LessonItemDto | null;
  /**
   * Set nowhere now: `unset` — without a mark; `red` — not solved, and it is said where the red has come from: it frightened, and
   * «в твоих ДЗ его нет» did not explain it; `solved` — his homeworks have never had it, and the mark is of a lesson or of the teacher. Null
   * — it stands somewhere, or the lesson is not read. What a lesson has said of it (`lessonWord`) stands in the place of any of them.
   * SPEC-GAP: a red mark of a homework that was cancelled since is not told apart.
   */
  nowhere: "unset" | "red" | "solved" | null;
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
  // The overdue ones stand first in «дз», and the number would lead to an old homework though it is set in one that can still be in time.
  const [next] = sortHomeworksForStudent(active, now);
  const homework = next ? { assignment: next, done: false } : archived[0] ? { assignment: archived[0], done: true } : null;
  // The numbers of the extra part are not named before it opens: here neither.
  const items = lesson && Date.parse(lesson.closesAt) > now ? visibleLessonItems(lessonParts(lesson.items)) : [];
  const lessonItem = items.find((item) => item.homeworkNumberId === number.id) ?? null;
  const solved = number.status === "GREEN" || number.status === "YELLOW";
  const somewhere = homework !== null || lessonItem !== null || lesson === undefined;
  return { homework, lessonItem, nowhere: somewhere ? null : solved ? "solved" : number.status === "RED" ? "red" : "unset" };
}

/**
 * The line under the statement says what came of the number, «верно, но не с первого раза», «Засчитано…»: the page of a yellow one said that three
 * times, in three words (Полина, Артём, Мария, round 7). Then the mark, its word and its explanation are left out, and the page begins with the
 * statement, as on its card in the homework. The same of a green one, and of a red one under «перерешай» — also of a check before the last one: «не
 * решено» over «Прошлая проверка: перерешай» was the answer to a photo that had just been handed in —, and while a solution of the lesson waits: the
 * old red stood over it (Софья, Илья, round 10). Of a number whose statement has the mistake nobody says «перерешай», and its mark stays. `reading` —
 * that line is still on its way: the page would jump twice.
 */
export function outcomeSaysMark(
  status: HomeworkNumberStatus | null,
  said: { verdict: NumberVerdict | null; broken?: boolean; lesson: LessonOutcome | null; reading: boolean },
): boolean {
  if (status === null) return false;
  const { verdict, lesson } = said;
  if (status === "RED") {
    if (lesson) return lesson.tone === "waiting" || (lesson.tone === "RED" && !said.broken);
    if (said.broken) return false;
  } else if (lesson) return lesson.tone === status;
  const says = { GREEN: verdict === "correct", YELLOW: verdict === "correctLater", RED: verdict === "redo" || verdict === "teacherRedo" }[status];
  return says || said.reading;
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
  /** «Сдано на занятии {when}, отметку поставит учитель»: accepted without a check. A bare «Проверит учитель» did not say that it has gone, nor when. */
  waits: string;
  /** «Сдано на занятии {when}, решение не разобрали: проверит учитель»: the check has run and could not read it (Софья, round 7). */
  unclear: string;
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
    item: (Pick<LessonItemDto, "result" | "submission"> & Partial<Pick<LessonItemDto, "closed">>) | null;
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
    // Red, as on «Занятие»: in grey it read as an explanation, and nobody handed the photo in again (Полина).
    if (failed) return { tone: "failed", text: t.failure(failed.errorCode), remark: null };
    const outcome = lessonOutcome(item, t.outcome);
    // Of a closed one the words of its card stay, «Учитель не засчитал. Спроси его»: it takes no photo any more.
    if (outcome?.tone === "RED") return item.closed ? outcome : { ...outcome, text: t.redo };
    return outcome?.tone === "waiting" && item.submission ? withTeacher(item.submission, t) : outcome;
  }
  if (!record || status === "GREEN" || status === "YELLOW" || isOlder(record.submittedAt)) return null;
  if (now - Date.parse(record.submittedAt) >= LESSON_TOLD_MS) return null;
  const outcome = lessonOutcome(record, t.outcome);
  if (outcome?.tone === "RED") return { ...outcome, text: t.redo };
  if (outcome?.tone === "waiting") return withTeacher(record.submission, t);
  // Marked, or not in time: the lesson has said all it had to.
  return record.result === null ? { tone: "waiting", text: format(t.handedIn, { when: t.when(record.submittedAt) }), remark: null } : null;
}

/** The solution is with the teacher, and why. */
function withTeacher({ checkSkipped, submittedAt }: Pick<NonNullable<LessonItemDto["submission"]>, "checkSkipped" | "submittedAt">, t: LessonWordTexts): LessonOutcome {
  return { tone: "waiting", text: format(checkSkipped ? t.waits : t.unclear, { when: t.when(submittedAt) }), remark: null };
}
