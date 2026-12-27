// What is known of a number for ONE student before it is given to him: a lesson of his holds it without a result, a homework of his
// does. One set of rules for the page «Выдать» and for every sheet «Добавить номер» — the bank of numbers knows no student.
// No React — unit-tested in tests/student-number-facts.test.ts.
import type { AssignBoardTopic, StudentOverviewDto, TeacherHomeworkAssignment, TeacherStudentLesson } from '@/api/types';
import { shortDay } from '@/domain/dates';
import { isCountedAsSolved } from '@/domain/homework-solved';
import { uncapitalized } from '@/domain/text';
import { DEVICE_ZONE, zonedDayNumber, type DisplayZone } from '@/domain/time-zone';
import { format } from '@/lib/i18n/format';
import type { Locale } from '@/lib/i18n/locale';

/**
 * The topic to open on: the first one the student works on now («Что решает сейчас»), else that of his newest homework —
 * with a number that can still be given — else the first. The first of the bank is «Линейные уравнения» for a student of any
 * class, and his own topic had to be looked for every time.
 */
export function openingTopicId(
  topics: readonly AssignBoardTopic[],
  current: { topics: readonly { id: string }[]; homeworks: readonly Pick<StudentOverviewDto['current']['homeworks'][number], 'topic'>[] } | null,
): string | null {
  const free = topics.filter((topic) => topic.numbers.some((number) => !isCountedAsSolved(number.status)));
  const now = current?.topics.find((entry) => free.some((topic) => topic.id === entry.id))?.id;
  // The overview knows a homework by the title of its topic; the newest stands first.
  const newest = current?.homeworks[0]?.topic;
  return now ?? free.find((topic) => topic.title === newest)?.id ?? topics[0]?.id ?? null;
}

/** A number of an older lesson is no news. */
const LESSON_IS_RECENT_MS = 7 * 24 * 60 * 60_000;

/**
 * When each number was set on a lesson that has begun and has no result there yet, by its id. Nothing on the board said so: a
 * number the student is solving right now looked like a new one and was given as homework. The latest lesson counts.
 */
export function unmarkedLessonNumbers(lessons: readonly Pick<TeacherStudentLesson, 'startsAt' | 'items'>[], now: number): ReadonlyMap<string, string> {
  const byNumber = new Map<string, string>();
  for (const lesson of lessons) {
    const { startsAt } = lesson;
    const startedAgo = startsAt === null ? -1 : now - Date.parse(startsAt);
    if (startsAt === null || startedAgo < 0 || startedAgo > LESSON_IS_RECENT_MS) continue;
    for (const item of lesson.items) {
      const known = byNumber.get(item.homeworkNumberId);
      if (item.result === null && (known === undefined || Date.parse(known) < Date.parse(startsAt))) byNumber.set(item.homeworkNumberId, startsAt);
    }
  }
  return byNumber;
}

/**
 * The numbers the student has not solved in a homework whose deadline has passed, and that deadline, by their ids: «Уже в ДЗ до 25 дек.,
 * просрочено». `inHomeworkUntil` of the board looks at the deadlines ahead only, and such a number was given twice. Of several the
 * latest; null — the homework has no deadline at all.
 */
export function unfinishedHomeworkNumbers(
  assignments: readonly Pick<TeacherHomeworkAssignment, 'deadlineAt' | 'numbers' | 'solvedCount' | 'totalNumbers'>[],
  now: number,
): ReadonlyMap<string, string | null> {
  const byNumber = new Map<string, string | null>();
  for (const { deadlineAt, numbers, solvedCount, totalNumbers } of assignments) {
    if (solvedCount >= totalNumbers || (deadlineAt !== null && Date.parse(deadlineAt) >= now)) continue;
    for (const { homeworkNumberId: id, status } of numbers) {
      if (isCountedAsSolved(status)) continue;
      const known = byNumber.get(id) ?? null;
      byNumber.set(id, known === null || (deadlineAt !== null && Date.parse(deadlineAt) > Date.parse(known)) ? deadlineAt : known);
    }
  }
  return byNumber;
}

/** What is known of one number. */
export type NumberFacts = {
  /** The start of the lesson that holds it without a result (`unmarkedLessonNumbers`). */
  lessonAt?: string;
  /** The deadline of a homework that is over and not done, null — it has none (`unfinishedHomeworkNumbers`); absent — there is none such. */
  unfinishedUntil?: string | null;
};

export type NumberNoteTexts = {
  /** `dict.planner.common.days`. */
  days: { today: string; yesterday: string };
  /** `m.common.numberFacts`. */
  facts: { onLesson: string; inOverdue: string; inHomework: string };
};

/**
 * «На занятии сегодня, ещё без отметки» · «Уже в ДЗ до 25 дек., просрочено»: the facts as one line for a card, null — nothing to say.
 * The deadline that is still ahead is not here: a card says it itself (`PickerNumber.inHomeworkUntil`).
 */
export function numberNote({ lessonAt, unfinishedUntil }: NumberFacts, texts: NumberNoteTexts, locale: Locale, now: number, zone: DisplayZone = DEVICE_ZONE): string | null {
  const daysAgo = lessonAt === undefined ? 0 : zonedDayNumber(now, zone) - zonedDayNumber(lessonAt, zone);
  const when = lessonAt === undefined ? null : daysAgo <= 0 ? texts.days.today : daysAgo === 1 ? texts.days.yesterday : shortDay(lessonAt, locale, zone, now);
  const facts = [
    when === null ? null : format(texts.facts.onLesson, { when }),
    unfinishedUntil === undefined
      ? null
      : unfinishedUntil === null
        ? texts.facts.inHomework
        : format(texts.facts.inOverdue, { date: shortDay(unfinishedUntil, locale, zone, now) }),
  ].filter((fact) => fact !== null);
  return facts.length === 0 ? null : facts.map((fact, index) => (index === 0 ? fact : uncapitalized(fact))).join(' · ');
}
