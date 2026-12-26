// Pure rules of the "Assign homework" segment of the student card (docs/spec/04-teacher-students.md S5,
// §3.4). No React, no RN imports — unit-tested in tests/teacher-card.test.ts.
import type { AssignBoardTopic, IssueHomeworkRequest, StudentOverviewDto, TeacherHomeworkAssignment, TeacherStudentLesson } from '@/api/types';
import { LIMITS } from '@/api/types/limits';
import { formatInZone } from '@/domain/dates';
import { isCountedAsSolved } from '@/domain/homework-solved';
import { DEVICE_ZONE, parseLocalDateTimeInput, yearMatters, type DisplayZone } from '@/domain/time-zone';
import type { Locale } from '@/lib/i18n';

export const ASSIGN_TITLE_MAX = LIMITS.maxTitleLength;

export type AssignNumber = AssignBoardTopic['numbers'][number];

/** The topic shown on the board: the chosen one while it still exists, else the first (the site's default). */
export function pickTopic(topics: readonly AssignBoardTopic[], topicId: string | null): AssignBoardTopic | null {
  return topics.find((topic) => topic.id === topicId) ?? topics[0] ?? null;
}

/**
 * The topic the page opens on: the first one the student works on now («Что решает сейчас»), else that of his newest homework —
 * with a number that can still be given — else the first. The first of the bank is «Линейные уравнения» for a student of any
 * class, and his own topic had to be looked for every time.
 */
export function openingTopicId(topics: readonly AssignBoardTopic[], current: { topics: readonly { id: string }[]; homeworks: readonly Pick<StudentOverviewDto['current']['homeworks'][number], 'topic'>[] } | null): string | null {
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

/** How many numbers of the topic are «не решено»: the sheet of the topics says where there is something to give again. */
export function unsolvedCount(topic: Pick<AssignBoardTopic, 'numbers'>): number {
  return topic.numbers.filter((number) => number.status === 'RED').length;
}

/** Tapping a card adds the number to the end of the selection or takes it out (tap order is kept). */
export function toggleSelection(selected: readonly string[], homeworkNumberId: string): string[] {
  return selected.includes(homeworkNumberId)
    ? selected.filter((id) => id !== homeworkNumberId)
    : [...selected, homeworkNumberId];
}

/**
 * Numbers of the selection that can still be issued: a refetch may have removed some from the board, or the student may
 * have solved one meanwhile — a number that already counts as done is not taken into a homework (98 O4). The selection
 * spans topics: switching the topic keeps it (owner decision 01.12.2026 — one homework may hold numbers of
 * several topics).
 */
export function liveSelection(topics: readonly Pick<AssignBoardTopic, 'numbers'>[] | null | undefined, selected: readonly string[]): string[] {
  if (!topics) return [];
  const ids = new Set(topics.flatMap((topic) => topic.numbers.filter((number) => !isCountedAsSolved(number.status)).map((number) => number.id)));
  return selected.filter((id) => ids.has(id));
}

/** How many of the selected numbers belong to each topic (the topic select's «· выбрано N»). */
export function selectedByTopic(topics: readonly Pick<AssignBoardTopic, 'id' | 'numbers'>[], selected: readonly string[]): Map<string, number> {
  const chosen = new Set(selected);
  const counts = new Map<string, number>();
  for (const topic of topics) {
    const n = topic.numbers.filter((number) => chosen.has(number.id)).length;
    if (n > 0) counts.set(topic.id, n);
  }
  return counts;
}

/**
 * Statements of the topic's numbers: the board carries them for the first topic only; for any other
 * topic they come from `GET /topics/{topicId}/conditions` and are merged in when they arrive.
 */
export function withConditions(topic: AssignBoardTopic, conditions: Readonly<Record<string, string | null>> | undefined): AssignNumber[] {
  if (topic.conditionsLoaded || !conditions) return topic.numbers;
  return topic.numbers.map((number) => ({ ...number, conditionLatex: conditions[number.id] ?? number.conditionLatex }));
}

/** A number stands in the grid of a tablet at the left or at the right; on a phone it has the row to itself. */
export type AssignRow =
  | { kind: 'number'; key: string; number: AssignNumber; counted: boolean; column: number }
  /** «Все номера темы уже засчитаны»: there is nothing to choose. */
  | { kind: 'allCounted'; key: string }
  /** «Уже засчитаны (5)»: the fold over the numbers that cannot be issued. */
  | { kind: 'countedToggle'; key: string; count: number; open: boolean };

/**
 * The rows of a topic: first the numbers that can be issued, then — folded — those that already count as done and only say
 * why they cannot. Mixed with the others in the order of the bank they put the first number to choose a screen and a half
 * down. The order of the bank is kept in both parts.
 */
export function assignRows(numbers: readonly AssignNumber[], countedOpen: boolean, columns: number): AssignRow[] {
  const rowsOf = (part: readonly AssignNumber[], counted: boolean): AssignRow[] =>
    part.map((number, index) => ({ kind: 'number', key: number.id, number, counted, column: index % columns }));
  const free = numbers.filter((number) => !isCountedAsSolved(number.status));
  const counted = numbers.filter((number) => isCountedAsSolved(number.status));
  if (counted.length === 0) return rowsOf(free, false);
  return [
    ...(free.length > 0 ? rowsOf(free, false) : [{ kind: 'allCounted' as const, key: 'all-counted' }]),
    { kind: 'countedToggle', key: 'counted-toggle', count: counted.length, open: countedOpen },
    ...(countedOpen ? rowsOf(counted, true) : []),
  ];
}

/** «пт, 1 января, 23:59»: the exact deadline that was sent, never «завтра» — it is read to be checked. */
export function issuedDeadline(deadlineAt: string, now: number, locale: Locale, zone: DisplayZone = DEVICE_ZONE): string {
  const day = formatInZone(deadlineAt, yearMatters(deadlineAt, now) ? 'weekdayDayMonthYear' : 'weekdayDayMonth', locale, zone);
  return [day, formatInZone(deadlineAt, 'time', locale, zone)].filter(Boolean).join(', ');
}

/** The assign button is live only with at least one number and a deadline. */
export function canAssign(selectedCount: number, deadline: string): boolean {
  return selectedCount > 0 && deadline.trim() !== '';
}

/**
 * What is chosen on the tab and not issued. It outlives the tab (`useKeptForm`): every segment of the card is a page of its own, and one
 * look at «ДЗ» emptied it.
 */
export type AssignForm = {
  /** The topic whose numbers are shown. */
  topicId: string | null;
  /** In the order they were pressed, of any topics. */
  selected: readonly string[];
  /** A wall-clock value of the device. */
  deadline: string;
  title: string;
};
export const EMPTY_ASSIGN_FORM: AssignForm = { topicId: null, selected: [], deadline: '', title: '' };

export function isAssignForm(value: unknown): value is AssignForm {
  if (typeof value !== 'object' || value === null) return false;
  const { topicId, selected, deadline, title } = value as Record<string, unknown>;
  return (topicId === null || typeof topicId === 'string') && Array.isArray(selected) && selected.every((id) => typeof id === 'string') && typeof deadline === 'string' && typeof title === 'string';
}

/** A topic that was only looked at is no homework. */
export function isAssignFormEmpty(form: AssignForm): boolean {
  return form.selected.length === 0 && form.deadline === '' && form.title.trim() === '';
}

/** The deadline of a homework begun yesterday may be over by now: it is asked for anew. `openedAt` — when the page was opened. */
export function liveDeadline(deadline: string, openedAt: number, zone: DisplayZone = DEVICE_ZONE): string {
  const at = parseLocalDateTimeInput(deadline, zone);
  return at && at.getTime() > openedAt ? deadline : '';
}

/** Where the begun homework of a student lies. */
export const assignFormOf = (studentId: string) => ({ member: 'teacherStudents', name: 'assign', id: studentId }) as const;

export type AssignDraft = { studentId: string; selected: readonly string[]; deadline: string; title: string };

/**
 * Body of `POST /teacher/homeworks`, or `null` when nothing is selected or the deadline (a wall-clock
 * picker value of the device zone, converted to an instant here — the server gets an ISO with the zone)
 * cannot be read — the site's client-side guard. A blank title is not sent; the topic is not sent either:
 * the numbers may span topics and the server picks the main one.
 */
export function buildIssueRequest(draft: AssignDraft, zone: DisplayZone = DEVICE_ZONE): IssueHomeworkRequest | null {
  if (draft.selected.length === 0) return null;
  const deadline = parseLocalDateTimeInput(draft.deadline, zone);
  if (!deadline) return null;
  const title = draft.title.trim().slice(0, ASSIGN_TITLE_MAX);
  return {
    studentId: draft.studentId,
    homeworkNumberIds: [...draft.selected],
    deadlineAt: deadline.toISOString(),
    ...(title ? { title } : {}),
  };
}
