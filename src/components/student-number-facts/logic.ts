// What is known of a number for ONE student before it is given to him: a lesson of his holds it without a result, a homework of his
// does. One set of rules for the page «Выдать» and for every sheet «Добавить номер» — the bank of numbers knows no student.
// No React — unit-tested in tests/student-number-facts.test.ts.
import type { AssignBoardTopic, StudentOverviewDto, TeacherHomeworkAssignment, TeacherStudentLesson } from '@/api/types';
import { formatClockTime, shortDateTime, shortDay } from '@/domain/dates';
import { isCountedAsSolved } from '@/domain/homework-solved';
import { keepTogether } from '@/domain/keep-together';
import type { NearDayTexts } from '@/domain/lesson-when';
import { uncapitalized } from '@/domain/text';
import { DEVICE_ZONE, zonedDayNumber, type DisplayZone } from '@/domain/time-zone';
import { format } from '@/lib/i18n/format';
import type { Locale } from '@/lib/i18n/locale';

/**
 * The topic to open on: the first one the student works on now («Что решает сейчас»), else that of his newest homework —
 * with a number that can still be given — else the first. The first of the bank is «Линейные уравнения» for a student of any
 * class, and his own topic had to be looked for every time.
 *
 * `isGiven` (`StudentNumberFacts.isGiven`) — what he has to solve already is nothing to give: the topic whose every number he had opened on two
 * closed folds (Анна, round 10). With nothing free in his own topic it is the next one of the book that has something, and past the end its beginning.
 */
export function openingTopicId(
  topics: readonly AssignBoardTopic[],
  current: { topics: readonly { id: string }[]; homeworks: readonly Pick<StudentOverviewDto['current']['homeworks'][number], 'topic'>[] } | null,
  isGiven?: (homeworkNumberId: string) => boolean,
): string | null {
  const usual = topicHeWorksOn(topics, current);
  if (!isGiven) return usual;
  const canGive = (topic: AssignBoardTopic) => topic.numbers.some((number) => !isCountedAsSolved(number.status) && !isGiven(number.id));
  const open = topics.filter(canGive);
  const own = topicHeWorksOn(open, current, null);
  if (own !== null || open.length === 0) return own ?? usual;
  // From the usual one on: of a new student, who works on nothing yet, that is the first of the book, and it may well have something to give.
  const from = topics.findIndex((topic) => topic.id === usual);
  return (topics.slice(Math.max(0, from)).find(canGive) ?? open[0])?.id ?? usual;
}

/** `otherwise` — what to open on when his own topics are not among `topics` with a number that is not counted: the first of them. */
function topicHeWorksOn(
  topics: readonly AssignBoardTopic[],
  current: Parameters<typeof openingTopicId>[1],
  otherwise: string | null = topics[0]?.id ?? null,
): string | null {
  const free = topics.filter((topic) => topic.numbers.some((number) => !isCountedAsSolved(number.status)));
  const now = current?.topics.find((entry) => free.some((topic) => topic.id === entry.id))?.id;
  // The overview knows a homework by the title of its topic; the newest stands first.
  const newest = current?.homeworks[0]?.topic;
  return now ?? free.find((topic) => topic.title === newest)?.id ?? otherwise;
}

/** A number of an older lesson is no news. */
const LESSON_IS_RECENT_MS = 7 * 24 * 60 * 60_000;

/**
 * The start of the lesson that holds each number without a result, by its id. Nothing on the board said so: a number the student is
 * solving right now looked like a new one and was given as homework, and so did one of the lesson prepared for tomorrow. A lesson that has
 * begun within the last week wins, the latest of several; else the nearest one ahead.
 */
export function unmarkedLessonNumbers(lessons: readonly Pick<TeacherStudentLesson, 'startsAt' | 'items'>[], now: number): ReadonlyMap<string, string> {
  const byNumber = new Map<string, string>();
  for (const lesson of lessons) {
    const { startsAt } = lesson;
    if (startsAt === null || now - Date.parse(startsAt) > LESSON_IS_RECENT_MS) continue;
    for (const item of lesson.items) {
      if (item.result !== null) continue;
      const known = byNumber.get(item.homeworkNumberId);
      if (known === undefined || isCloserLesson(startsAt, known, now)) byNumber.set(item.homeworkNumberId, startsAt);
    }
  }
  return byNumber;
}

/**
 * The numbers a lesson that is ahead, on, or waits for its time holds without a result: he has them to solve already. Not those of one that is over: a
 * number left unsolved there is the first to be given home.
 */
export function numbersOnLessons(lessons: readonly Pick<TeacherStudentLesson, 'status' | 'items'>[]): ReadonlySet<string> {
  return new Set(lessons.flatMap(({ status, items }) => (status === 'FINISHED' ? [] : items.filter(({ result }) => result === null).map(({ homeworkNumberId }) => homeworkNumberId))));
}

/** Whether the lesson has begun: what it holds is being solved, or waits for a mark. */
export function hasLessonBegun(startsAt: string, now: number): boolean {
  return Date.parse(startsAt) <= now;
}

function isCloserLesson(startsAt: string, known: string, now: number): boolean {
  const begun = hasLessonBegun(startsAt, now);
  if (begun !== hasLessonBegun(known, now)) return begun;
  return begun ? Date.parse(startsAt) > Date.parse(known) : Date.parse(startsAt) < Date.parse(known);
}

/** A homework that is over and not done: its deadline, null — it has none; `sent` — sent in time, it waits for the teacher (100 §3.1). */
export type UnfinishedHomework = { until: string | null; sent: boolean };

/**
 * The numbers the student has not solved in a homework whose deadline has passed, and that homework, by their ids: «Уже в ДЗ до 25 дек.,
 * просрочено», of one he has sent in time «…, ждёт проверки» — it is overdue nowhere. `inHomeworkUntil` of the board looks at the deadlines
 * ahead only, and such a number was given twice. Of several the one with the latest deadline.
 */
export function unfinishedHomeworkNumbers(
  assignments: readonly Pick<TeacherHomeworkAssignment, 'deadlineAt' | 'handedIn' | 'numbers' | 'solvedCount' | 'totalNumbers'>[],
  now: number,
): ReadonlyMap<string, UnfinishedHomework> {
  const byNumber = new Map<string, UnfinishedHomework>();
  for (const { deadlineAt, handedIn, numbers, solvedCount, totalNumbers } of assignments) {
    if (solvedCount >= totalNumbers || (deadlineAt !== null && Date.parse(deadlineAt) >= now)) continue;
    for (const { homeworkNumberId: id, status } of numbers) {
      if (isCountedAsSolved(status)) continue;
      const known = byNumber.get(id)?.until ?? null;
      if (!byNumber.has(id) || (deadlineAt !== null && (known === null || Date.parse(deadlineAt) > Date.parse(known)))) byNumber.set(id, { until: deadlineAt, sent: handedIn });
    }
  }
  return byNumber;
}

/** What is known of one number. */
export type NumberFacts = {
  /** The start of the lesson that holds it without a result (`unmarkedLessonNumbers`). */
  lessonAt?: string;
  /** The homework it stands in that is over and not done (`unfinishedHomeworkNumbers`); absent — there is none such. */
  unfinished?: UnfinishedHomework;
};

export type NumberNoteTexts = {
  /** `dict.planner.common.days`. */
  days: NearDayTexts;
  /** `m.common.numberFacts`. */
  facts: { onLesson: string; onLessonAhead: string; inOverdue: string; inSent: string; inHomework: string };
};

/** «На занятии сегодня, ещё без отметки»; of a lesson ahead «На занятии завтра, 19:00», later «На занятии 30 дек., 12:00». */
function lessonFact(lessonAt: string, { days, facts }: NumberNoteTexts, locale: Locale, now: number, zone: DisplayZone): string {
  const daysAgo = zonedDayNumber(now, zone) - zonedDayNumber(lessonAt, zone);
  if (hasLessonBegun(lessonAt, now)) {
    return format(facts.onLesson, { when: daysAgo <= 0 ? days.today : daysAgo === 1 ? days.yesterday : shortDay(lessonAt, locale, zone, now) });
  }
  const near = daysAgo === 0 ? days.today : daysAgo === -1 ? days.tomorrow : null;
  const when = near === null ? shortDateTime(lessonAt, locale, zone, now) : `${near}, ${formatClockTime(lessonAt, locale, zone)}`;
  return format(facts.onLessonAhead, { when: keepTogether(when) });
}

/**
 * «На занятии сегодня, ещё без отметки» · «Уже в ДЗ до 25 дек., просрочено»: the facts as one line for a card, null — nothing to say. It
 * is a note, nothing is locked by it.
 * The deadline that is still ahead is not here: a card says it itself (`PickerNumber.inHomeworkUntil`).
 */
export function numberNote({ lessonAt, unfinished }: NumberFacts, texts: NumberNoteTexts, locale: Locale, now: number, zone: DisplayZone = DEVICE_ZONE): string | null {
  const facts = [
    lessonAt === undefined ? null : lessonFact(lessonAt, texts, locale, now, zone),
    unfinished === undefined
      ? null
      : unfinished.until === null
        ? texts.facts.inHomework
        : format(unfinished.sent ? texts.facts.inSent : texts.facts.inOverdue, { date: shortDay(unfinished.until, locale, zone, now) }),
  ];
  return factsInLine(facts).join(' · ') || null;
}

/** The facts of one line, each of which could stand alone: after the first one they go on with a small letter. */
export function factsInLine(facts: readonly (string | null)[]): string[] {
  return facts.filter((fact) => fact !== null).map((fact, index) => (index === 0 ? fact : uncapitalized(fact)));
}
