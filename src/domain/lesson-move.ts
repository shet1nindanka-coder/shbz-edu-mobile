/**
 * [MOBILE] What the device remembers of the lessons that were moved. The notice «Занятие перенесено» has only the new time and does
 * not say of which lesson it is, as on the site; and the schedule read before it, with the old time, is overwritten by the next
 * answer. So the phone compares the two answers and keeps the difference: the page of the schedule says «было во вторник, 21:50»,
 * and a row of the bell about the old time still leads to the lesson.
 * No React; unit-tested in tests/domain-lesson-move.test.ts.
 */
import { DAY_MS } from "@/domain/moscow-time";
import { NOTIFICATION_TYPES } from "@/domain/notification-text";

/** One move of one lesson; a lesson moved twice has two. `at` — when this device saw it. */
export type LessonMove = { lessonId: string; from: string; to: string; at: string };

type ScheduledLesson = { id: string; startsAt: string; enrolled: boolean };
type NamedLesson = ScheduledLesson & { title: string; autoTitle: boolean };

/** Longer than the bell remembers and than a lesson is moved ahead. */
const MOVES_KEPT_MS = 45 * DAY_MS;

const time = (value: unknown): number => Date.parse(String(value ?? ""));

/**
 * The moves after one more answer of the schedule; the same array while nothing changes. `before` — the answer this device had until
 * now. Only the student's own lessons: of the others nobody tells him. What has begun, or was moved long ago, is forgotten.
 */
export function keepLessonMoves(kept: readonly LessonMove[], before: readonly ScheduledLesson[], after: readonly ScheduledLesson[], now: number): readonly LessonMove[] {
  const old = new Map(before.filter((lesson) => lesson.enrolled).map((lesson) => [lesson.id, lesson.startsAt]));
  const startOf = new Map(after.map((lesson) => [lesson.id, lesson.startsAt]));
  const moved = after.flatMap((lesson): LessonMove[] => {
    const from = old.get(lesson.id);
    if (!lesson.enrolled || from === undefined || time(from) === time(lesson.startsAt)) return [];
    return [{ lessonId: lesson.id, from, to: lesson.startsAt, at: new Date(now).toISOString() }];
  });
  const stands = (move: LessonMove) => time(startOf.get(move.lessonId) ?? move.to) > now && now - time(move.at) < MOVES_KEPT_MS;
  const next = [...kept, ...moved].filter(stands);
  return next.length === kept.length && next.every((move, index) => move === kept[index]) ? kept : next;
}

/** The start of a lesson before it was moved to where it stands now; null — this device has not seen it move there. */
function lastMove(lesson: ScheduledLesson, moves: readonly LessonMove[]): string | null {
  return moves.filter((move) => move.lessonId === lesson.id && time(move.to) === time(lesson.startsAt)).at(-1)?.from ?? null;
}

// ───────────────────────────── the rows of the bell ─────────────────────────────

/** A row of the bell, as far as the lessons need it. */
type BellRow = { type: string; params: Record<string, unknown> | null; createdAt: string };

const isScheduled = (row: BellRow) => row.type === NOTIFICATION_TYPES.lessonScheduled;
const isMoved = (row: BellRow) => isScheduled(row) && row.params?.variant === "moved";
const isCancelled = (row: BellRow) => row.type === NOTIFICATION_TYPES.lessonCancelled;
/**
 * A lesson that is set and moved in one moment has two rows of one time: «Перенесено» is later than «Назначено», and «Отменено» than both. By the
 * clock alone the first row knew of no move and said «Сейчас его в расписании нет» of a lesson that stood in it (Кирилл, round 10).
 */
const step = (row: BellRow) => (isCancelled(row) ? 2 : isMoved(row) ? 1 : 0);
const newestFirst = (left: BellRow, right: BellRow) => time(right.createdAt) - time(left.createdAt) || step(right) - step(left);
const isLater = (entry: BellRow, row: BellRow) => newestFirst(entry, row) < 0;
const nameOf = (row: BellRow) => ({ title: row.params?.title, autoTitle: row.params?.autoTitle });

/** The same name: the automatic one, which follows the time, or the teacher's own. */
function sameName(row: BellRow, other: { title: unknown; autoTitle: unknown }): boolean {
  const auto = row.params?.autoTitle === true;
  return auto === (other.autoTitle === true) && (auto || row.params?.title === other.title);
}

const only = <T>(entries: readonly T[]): T | null => (entries.length === 1 ? (entries[0] ?? null) : null);

/**
 * The student's own lesson a row about a lesson tells of; null — it is not known which, or there is no such lesson any more. The
 * server does not name it: it is the one that begins at the moment of the row — of two at one hour, the one of the same name; else
 * the one this device saw leave that hour; else, when the row is older than a move, the one lesson of the same name that a later row
 * says was moved, if there is exactly one.
 */
export function lessonOfNotice<L extends NamedLesson>(row: BellRow, rows: readonly BellRow[], lessons: readonly L[], moves: readonly LessonMove[]): L | null {
  const at = time(row.params?.startsAt);
  // A cancelled lesson is in no schedule; another one that takes its hour is not it.
  if (Number.isNaN(at) || isCancelled(row)) return null;
  const own = lessons.filter((lesson) => lesson.enrolled);
  const here = own.filter((lesson) => time(lesson.startsAt) === at);
  const left = new Set(moves.filter((move) => time(move.from) === at).map((move) => move.lessonId));
  const gone = own.filter((lesson) => left.has(lesson.id) && !here.includes(lesson));
  const named = (list: readonly L[]) => only(list.filter((lesson) => sameName(row, lesson)));
  const found = named(here) ?? named(gone) ?? only(here) ?? (here.length === 0 ? only(gone) : null);
  if (found || here.length > 0 || gone.length > 0) return found;

  const later = rows.filter((entry) => isLater(entry, row) && sameName(entry, nameOf(row)));
  if (later.some((entry) => isCancelled(entry) && time(entry.params?.startsAt) === at)) return null;
  // Moved before it was to begin: a lesson that had been held by then is not the one that was moved.
  const starts = new Set(later.filter((entry) => isMoved(entry) && time(entry.createdAt) < at).map((entry) => time(entry.params?.startsAt)));
  return only(own.filter((lesson) => starts.has(time(lesson.startsAt)) && sameName(row, lesson)));
}

/**
 * The open lesson a row «Перенесено …» tells of, once the student has given his place up: it stands in the schedule, and «сейчас его в
 * расписании нет» was not true (Артём). Null — it is still his, or it is not known to be there: one of the same name at the same hour is it
 * only while no later row says that such a lesson was cancelled. A row «Назначено …» is about a lesson for him alone: it is never one of
 * these.
 */
export function leftLessonOfNotice<L extends NamedLesson>(row: BellRow, rows: readonly BellRow[], lessons: readonly L[], moves: readonly LessonMove[]): L | null {
  const at = time(row.params?.startsAt);
  if (!isMoved(row) || Number.isNaN(at) || lessonOfNotice(row, rows, lessons, moves) !== null) return null;
  const there = lessons.filter((lesson) => !lesson.enrolled && time(lesson.startsAt) === at);
  const seen = new Set(moves.filter((move) => time(move.to) === at).map((move) => move.lessonId));
  const known = only(there.filter((lesson) => seen.has(lesson.id)));
  if (known) return known;
  const cancelled = rows.some((entry) => isCancelled(entry) && isLater(entry, row) && time(entry.params?.startsAt) === at && sameName(entry, nameOf(row)));
  return cancelled ? null : only(there.filter((lesson) => sameName(row, lesson)));
}

/** Where the lesson of a row stood before the move the row tells of: what this device has seen, else the row before it about the same lesson. */
export function startBefore<L extends NamedLesson>(row: BellRow, rows: readonly BellRow[], lessons: readonly L[], moves: readonly LessonMove[]): string | null {
  const lesson = lessonOfNotice(row, rows, lessons, moves);
  if (lesson === null) return null;
  const at = time(row.params?.startsAt);
  const seen = moves.filter((move) => move.lessonId === lesson.id && time(move.to) === at).at(-1);
  if (seen) return seen.from;
  const [before] = rows
    .filter(
      (entry) => isScheduled(entry) && isLater(row, entry) && time(entry.params?.startsAt) !== at && lessonOfNotice(entry, rows, lessons, moves)?.id === lesson.id,
    )
    .sort(newestFirst);
  return before ? String(before.params?.startsAt) : null;
}

/**
 * Every row about the lesson of this one, itself included: they are called alike and go out together. While the lesson stands in the
 * schedule they are the rows that lead to it. One that is gone is in no schedule: of four rows about it each had a name of its own and a
 * dot of its own (Кирилл). They are one story when there is no room for two of them: of all the rows of that name that lead nowhere, one at
 * most says «Назначено», before the others, and one at most «Отменено», after them. Else only what is surely the same: the same hour, or a
 * move this device has seen.
 */
export function rowsOfLesson<R extends BellRow, L extends NamedLesson>(row: R, rows: readonly R[], lessons: readonly L[], moves: readonly LessonMove[]): R[] {
  if (!isScheduled(row) && !isCancelled(row)) return [row];
  const own = lessonOfNotice(row, rows, lessons, moves);
  if (own) return rows.filter((entry) => isScheduled(entry) && lessonOfNotice(entry, rows, lessons, moves)?.id === own.id);

  // Two of one name at one hour: which of them a row is about is not known, but it is there.
  const starts = new Set(lessons.filter((lesson) => lesson.enrolled).map((lesson) => time(lesson.startsAt)));
  const lost = rows
    .filter(
      (entry) =>
        (isCancelled(entry) || (isScheduled(entry) && !starts.has(time(entry.params?.startsAt)))) &&
        !Number.isNaN(time(entry.params?.startsAt)) &&
        sameName(entry, nameOf(row)) &&
        lessonOfNotice(entry, rows, lessons, moves) === null &&
        leftLessonOfNotice(entry, rows, lessons, moves) === null,
    )
    .sort(newestFirst);
  if (!lost.includes(row)) return [row];
  const isSet = (entry: R) => isScheduled(entry) && !isMoved(entry);
  const single = lost.every((entry, index) => (!isCancelled(entry) || index === 0) && (!isSet(entry) || index === lost.length - 1));
  if (single) return lost;

  const marksOf = (entry: R): (string | number)[] => {
    const at = time(entry.params?.startsAt);
    return [at, ...moves.filter((move) => time(move.from) === at || time(move.to) === at).map((move) => move.lessonId)];
  };
  const marks = new Set(marksOf(row));
  const story = new Set([row]);
  for (let before = -1; before !== story.size; ) {
    before = story.size;
    for (const entry of lost) {
      if (story.has(entry) || !marksOf(entry).some((mark) => marks.has(mark))) continue;
      story.add(entry);
      marksOf(entry).forEach((mark) => marks.add(mark));
    }
  }
  return lost.filter((entry) => story.has(entry));
}

/**
 * Whether a lesson ahead stands at another time than it did: its old start; null — it was moved, but nobody here knows from where: this
 * device did not see it, and the bell has no earlier row about it; undefined — it was not moved. It is said until the lesson begins,
 * whether the row has been read or not, and in the words of the bell: «Было: пт, 1 января, 18:00» there and «Перенесено учителем» in the
 * window of the same lesson was one question answered twice (Саша, Кирилл).
 */
export function movedFrom<L extends NamedLesson & { status: string }>(lesson: L, rows: readonly BellRow[], lessons: readonly L[], moves: readonly LessonMove[]): string | null | undefined {
  if (!lesson.enrolled || lesson.status !== "PLANNED") return undefined;
  const from = lastMove(lesson, moves);
  if (from !== null) return from;
  const [told] = rows
    .filter((row) => isMoved(row) && time(row.params?.startsAt) === time(lesson.startsAt) && lessonOfNotice(row, rows, lessons, moves)?.id === lesson.id)
    .sort(newestFirst);
  return told === undefined ? undefined : startBefore(told, rows, lessons, moves);
}
