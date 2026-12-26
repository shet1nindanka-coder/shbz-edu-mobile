/**
 * [MOBILE] What the device remembers of the checks of a homework that have ended. The server sends the latest check alone, and
 * nothing of when a number was given: without a memory the row of the bell about Monday's check lost its numbers on Tuesday
 * («Верно: 211» became «Проверено: 1 номер верно»), and a number the teacher added on Wednesday was «на фото не нашли» in the
 * photos of Monday. The page of the homework, the page of a number and the bell all read the same record, so they say the same.
 * No React; unit-tested in tests/domain-check-record.test.ts.
 */
import { waitsForVerdict, type CheckedNumber, type MarkedNumber } from "@/domain/check-summary";
import type { HomeworkNumberStatus, SolutionCheckStatus } from "@/domain/enums";
import { MINUTE_MS } from "@/domain/moscow-time";
import { NOTIFICATION_TYPES } from "@/domain/notification-text";

export type CheckRecord = {
  /** Of the check. */
  id: string;
  /** When it ended: its row in the bell is written then. */
  at: string;
  /** Of the check, and what an earlier solution still waits for: see `keepCheckRecord`. */
  results: readonly CheckedNumber[];
  /**
   * The numbers its photos could have held, with the marks they had when the check was last the newest one: the line of the newest
   * check follows the marks, the row about an older one stays as it was read.
   */
  numbers: readonly MarkedNumber[];
  completed: boolean;
  /** The number that was open when the photos were handed in: `checkSummary`. */
  askedId: string | null;
};

type CheckedHomework = {
  totalNumbers: number;
  solvedCount: number;
  numbers: readonly MarkedNumber[];
  latestCheck: { id: string; status: SolutionCheckStatus; createdAt: string; checkedAt: string | null; results: readonly CheckedNumber[] } | null;
};

/** Records of one homework that are kept, the newest first: the bell shows the last twenty rows of everything. */
const RECORDS_KEPT = 12;

/**
 * The records after a look at the homework; the same array while nothing changes. A check is recorded when it is first seen to have
 * ended. The numbers known then stay the numbers of the record: one that comes later was in no photo of it, one that has left is
 * not named. `changedAt` — the teacher's last change the bell knows of: when the check is first seen only after it, which of the
 * numbers are new is not known, and nothing is said to be missing.
 *
 * A number that an earlier check has left to the teacher, and that the new photos do not hold, is still with him: he looks at the
 * earlier solution. Its verdict goes over into the new record, or a hand-in of 215 alone turned «Проверит учитель: 218» into «На
 * фото не нашли: 218» and the number was handed in again. A later verdict ends it, and so does a new mark: every such verdict keeps
 * the mark its number had when it was first seen (`markedAs`), not the one of the last look — or «не решено» of the teacher, once
 * looked at, became «Проверит учитель» again.
 */
export function keepCheckRecord(kept: readonly CheckRecord[], homework: CheckedHomework | undefined, facts: { changedAt: string | null; askedId: string | null }): readonly CheckRecord[] {
  const check = homework?.latestCheck;
  if (!homework || check?.status !== "DONE") return kept;
  const before = kept.find((record) => record.id === check.id);
  const at = check.checkedAt ?? check.createdAt;
  const found = new Set(check.results.map((result) => result.homeworkNumberId));
  const waiting = before ? before.results.filter((result) => !found.has(result.homeworkNumberId)) : stillWaiting(kept, homework.numbers, found, at);
  const statusOf = new Map(homework.numbers.map((entry) => [entry.homeworkNumberId, entry.status]));
  const own = check.results.map(({ homeworkNumberId, number, verdict }): CheckedNumber => {
    if (verdict !== "UNCERTAIN") return { homeworkNumberId, number, verdict };
    const first = before?.results.find((result) => result.homeworkNumberId === homeworkNumberId)?.markedAs;
    return { homeworkNumberId, number, verdict, markedAs: first !== undefined ? first : (statusOf.get(homeworkNumberId) ?? null) };
  });
  const results = [...own, ...waiting];
  const changedSince = facts.changedAt !== null && Date.parse(facts.changedAt) > Date.parse(check.createdAt);
  const known = before
    ? new Set(before.numbers.map((number) => number.homeworkNumberId))
    : changedSince
      ? new Set(results.map((result) => result.homeworkNumberId))
      : null;
  const record: CheckRecord = {
    id: check.id,
    at,
    results,
    numbers: homework.numbers.filter((number) => !known || known.has(number.homeworkNumberId)).map(({ homeworkNumberId, number, status }) => ({ homeworkNumberId, number, status })),
    completed: homework.totalNumbers > 0 && homework.solvedCount === homework.totalNumbers,
    askedId: before ? before.askedId : facts.askedId,
  };
  if (before && JSON.stringify(before) === JSON.stringify(record)) return kept;
  return [record, ...kept.filter((entry) => entry.id !== check.id)].sort((left, right) => Date.parse(right.at) - Date.parse(left.at)).slice(0, RECORDS_KEPT);
}

/** The numbers a check knows nothing of that the newest earlier one that names them has left to the teacher, unmarked since. */
function stillWaiting(kept: readonly CheckRecord[], numbers: readonly MarkedNumber[], found: ReadonlySet<string>, at: string): CheckedNumber[] {
  const earlier = kept.filter((record) => Date.parse(record.at) < Date.parse(at));
  return numbers.flatMap(({ homeworkNumberId, status }) => {
    const result = found.has(homeworkNumberId) ? undefined : lastResultOf(earlier, homeworkNumberId);
    return result && waitsForVerdict(result, status) ? [result] : [];
  });
}

/** The newest that the checks have said of a number. */
function lastResultOf(records: readonly CheckRecord[], homeworkNumberId: string): CheckedNumber | undefined {
  const newest = [...records].sort((left, right) => Date.parse(right.at) - Date.parse(left.at));
  for (const record of newest) {
    const result = record.results.find((entry) => entry.homeworkNumberId === homeworkNumberId);
    if (result) return result;
  }
  return undefined;
}

/** The last check left the number to the teacher and its mark has changed since: he has looked, «Проверит учитель» is over. */
export function isLookedAt(records: readonly CheckRecord[], homeworkNumberId: string, status: HomeworkNumberStatus | null): boolean {
  const result = lastResultOf(records, homeworkNumberId);
  return result?.verdict === "UNCERTAIN" && !waitsForVerdict(result, status);
}

/** «На фото не нашли» about one number: it is not solved, and the photos of that check could have held it. */
export function isMissingIn(record: CheckRecord | null | undefined, homeworkNumberId: string): boolean {
  const number = record?.numbers.find((entry) => entry.homeworkNumberId === homeworkNumberId);
  if (!record || !number || number.status === "GREEN" || number.status === "YELLOW") return false;
  return !record.results.some((result) => result.homeworkNumberId === homeworkNumberId);
}

// ───────────────────────────── the rows of the bell ─────────────────────────────

/** A row of the bell, as far as the records need it. */
type BellRow = { type: string; params: Record<string, unknown> | null; target: { screen: string; assignmentId?: string } | null; createdAt: string };

const isAbout = (row: Pick<BellRow, "target">, id: string) => row.target?.screen === "student.homework" && row.target.assignmentId === id;

/** The homeworks whose checks the bell tells of, in its order. */
export function checkedHomeworkIds(rows: readonly Pick<BellRow, "type" | "target">[]): string[] {
  return [
    ...new Set(rows.flatMap(({ type, target }) => (type === NOTIFICATION_TYPES.homeworkChecked && target?.screen === "student.homework" && target.assignmentId ? [target.assignmentId] : []))),
  ];
}

/** When the teacher last changed the homework, as far back as the bell goes. */
export function homeworkChangedAt(rows: readonly BellRow[], id: string): string | null {
  const times = rows.filter((row) => isAbout(row, id) && row.type === NOTIFICATION_TYPES.homeworkAssigned && row.params?.variant === "edited").map((row) => row.createdAt);
  return times.sort((left, right) => Date.parse(right) - Date.parse(left))[0] ?? null;
}

/** The row is written when the check ends: further apart than this, the record is of another check. */
const SAME_CHECK_MS = MINUTE_MS;

const nearest = <T>(entries: readonly T[], timeOf: (entry: T) => string, at: string): T | null => {
  const distance = (entry: T) => Math.abs(Date.parse(timeOf(entry)) - Date.parse(at));
  return entries.reduce<T | null>((best, entry) => (best === null || distance(entry) < distance(best) ? entry : best), null);
};

/** The record a row about a finished check tells of. Two checks may end within a minute: each has the nearest row, and the row it. */
export function recordOfRow<R extends { at: string }, T extends Pick<BellRow, "type" | "target" | "createdAt">>(row: T, rows: readonly T[], id: string, records: readonly R[]): R | null {
  const record = nearest(records, (entry) => entry.at, row.createdAt);
  if (!record || Math.abs(Date.parse(record.at) - Date.parse(row.createdAt)) > SAME_CHECK_MS) return null;
  const same = rows.filter((entry) => entry.type === NOTIFICATION_TYPES.homeworkChecked && isAbout(entry, id));
  return nearest(same, (entry) => entry.createdAt, record.at) === row ? record : null;
}
