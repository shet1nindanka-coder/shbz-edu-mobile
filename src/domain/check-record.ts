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
   * The numbers its photos could have held, and marked `later` the ones the homework has got since — with the marks they had
   * when the check was last the newest one: the line of the newest check follows the marks, the row about an older one stays as it was
   * read.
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

/** What the page of a number says of its row (`getNumberDetail`): when it was written last, by whomever, and the student's note in it. */
export type NumberRow = { updatedAt: string | null; note: string; deadlineAt: string | null };

export type CheckFacts = {
  /** The teacher's last change of this homework (`homeworkChangedAt`). */
  changedAt: string | null;
  askedId: string | null;
  /** By `homeworkNumberId`: the rows of the numbers that were asked about (`numbersToAsk`), as far as they are read. */
  rows?: ReadonlyMap<string, NumberRow>;
  /** When homeworks were given or changed: that writes the deadline into the same rows (`homeworkTimes`). */
  assignedAt?: readonly string[];
  /** The numbers of the homework whose statement cannot be read, solved or not: neither «перерешай» nor «ещё сдать» is said of them. */
  broken?: ReadonlySet<string>;
};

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
 * looked at, became «Проверит учитель» again. A number he had marked «не решено» before the device saw the verdict at all is asked
 * about (`numbersToAsk`), and what its row says is kept (`looked`): Илья read «Проверит учитель» and «не решено» side by side.
 *
 * One that came back wrong from an earlier check of this homework, by the check or by the teacher, and is not in the new photos is marked `redo`: it is
 * not «ещё сдать», he has handed it in (round 10).
 */
export function keepCheckRecord(kept: readonly CheckRecord[], homework: CheckedHomework | undefined, facts: CheckFacts): readonly CheckRecord[] {
  const check = homework?.latestCheck;
  if (!homework || check?.status !== "DONE") return kept;
  const before = kept.find((record) => record.id === check.id);
  const at = check.checkedAt ?? check.createdAt;
  const found = new Set(check.results.map((result) => result.homeworkNumberId));
  const waiting = before ? before.results.filter((result) => !found.has(result.homeworkNumberId)) : stillWaiting(kept, homework.numbers, found, at);
  const statusOf = new Map(homework.numbers.map((entry) => [entry.homeworkNumberId, entry.status]));
  const own = check.results.map(({ homeworkNumberId, number, verdict }): CheckedNumber => {
    if (verdict === "INCORRECT" && facts.broken?.has(homeworkNumberId)) return { homeworkNumberId, number, verdict, broken: true };
    if (verdict !== "UNCERTAIN") return { homeworkNumberId, number, verdict };
    const known = before?.results.find((result) => result.homeworkNumberId === homeworkNumberId);
    const markedAs = known?.markedAs !== undefined ? known.markedAs : (statusOf.get(homeworkNumberId) ?? null);
    const kept = { ...(known?.row ? { row: known.row } : null), ...(known?.looked ? { looked: true } : null), ...(known?.noted ? { noted: true } : null) };
    return { homeworkNumberId, number, verdict, markedAs, leftAt: at, ...kept };
  });
  const results = [...own, ...waiting].map((result) => withRow(result, facts));
  const changedSince = facts.changedAt !== null && Date.parse(facts.changedAt) > Date.parse(check.createdAt);
  const known = before
    ? new Set(before.numbers.filter((number) => !number.later).map((number) => number.homeworkNumberId))
    : changedSince
      ? new Set(results.map((result) => result.homeworkNumberId))
      : null;
  const named = new Set(results.map((result) => result.homeworkNumberId));
  const earlier = earlierThan(kept, at);
  const seenBefore = new Map(before?.numbers.map((entry) => [entry.homeworkNumberId, entry]));
  const record: CheckRecord = {
    id: check.id,
    at,
    results,
    numbers: homework.numbers.map(({ homeworkNumberId, number, status }) => {
      const seen = seenBefore.get(homeworkNumberId);
      const marked = seen !== undefined && (seen.marked === true || seen.status !== status);
      // Read anew with every look, so a record of an earlier build has it from the next one on.
      const unsolved = status !== "GREEN" && status !== "YELLOW";
      const broken = unsolved && facts.broken?.has(homeworkNumberId) === true;
      const redo = unsolved && !broken && !named.has(homeworkNumberId) && cameBack(lastResultOf(earlier, homeworkNumberId), status);
      return {
        homeworkNumberId,
        number,
        status,
        ...(known && !known.has(homeworkNumberId) ? { later: true } : null),
        ...(broken ? { broken } : null),
        ...(marked ? { marked } : null),
        ...(redo ? { redo } : null),
      };
    }),
    completed: homework.totalNumbers > 0 && homework.solvedCount === homework.totalNumbers,
    askedId: before ? before.askedId : facts.askedId,
  };
  if (before && JSON.stringify(before) === JSON.stringify(record)) return kept;
  return [record, ...kept.filter((entry) => entry.id !== check.id)].sort((left, right) => Date.parse(right.at) - Date.parse(left.at)).slice(0, RECORDS_KEPT);
}

/** The deadline of a homework and its row in the bell are written in one go: a row of a number so close to it says nothing of a mark. */
const SAME_WRITE_MS = 5_000;

/**
 * A verdict left to the teacher, with what the row of its number tells: marked since, or — a note is in it — not to be known. A
 * homework with the number that is cancelled or loses it moves the deadline in the same row, and the bell says nothing of a cancelled one:
 * a row whose deadline has changed since it was read last was written for that, and is only the row to compare the next one with.
 * SPEC-GAP: the server does not say what a row was written for; a homework cancelled before the row was ever read is taken for a mark.
 */
function withRow(result: CheckedNumber, { rows, assignedAt = [] }: CheckFacts): CheckedNumber {
  const row = rows?.get(result.homeworkNumberId);
  if (!row || result.verdict !== "UNCERTAIN" || result.looked || result.noted || !result.leftAt) return result;
  if (row.note !== "") return { ...result, noted: true };
  const writtenAt = row.updatedAt === null ? NaN : Date.parse(row.updatedAt);
  const ofHomework = (result.row && result.row.due !== row.deadlineAt) || assignedAt.some((time) => Math.abs(Date.parse(time) - writtenAt) <= SAME_WRITE_MS);
  const isNew = writtenAt > Math.max(Date.parse(result.leftAt), result.row?.at ? Date.parse(result.row.at) : 0);
  if (isNew && !ofHomework) return { ...result, looked: true };
  return { ...result, row: { at: row.updatedAt, due: row.deadlineAt } };
}

/**
 * The numbers of the newest check whose row has to be read: left to the teacher, «не решено» now and «не решено» when the device first
 * saw the verdict. He may have set that himself in between — or again, over the old one —, and the homework does not tell.
 */
export function numbersToAsk(records: readonly CheckRecord[], homework: CheckedHomework | undefined): readonly CheckedNumber[] {
  const record = homework?.latestCheck ? records.find((entry) => entry.id === homework.latestCheck?.id) : undefined;
  if (!homework || !record) return [];
  const red = new Set(homework.numbers.filter((number) => number.status === "RED").map((number) => number.homeworkNumberId));
  return record.results.filter((result) => result.verdict === "UNCERTAIN" && result.markedAs === "RED" && !result.looked && !result.noted && red.has(result.homeworkNumberId));
}

/** The numbers a check knows nothing of that the newest earlier one that names them has left to the teacher, unmarked since. */
function stillWaiting(kept: readonly CheckRecord[], numbers: readonly MarkedNumber[], found: ReadonlySet<string>, at: string): CheckedNumber[] {
  const earlier = earlierThan(kept, at);
  return numbers.flatMap(({ homeworkNumberId, status }) => {
    const result = found.has(homeworkNumberId) ? undefined : lastResultOf(earlier, homeworkNumberId);
    return result && waitsForVerdict(result, status) ? [result] : [];
  });
}

const earlierThan = (records: readonly CheckRecord[], at: string) => records.filter((record) => Date.parse(record.at) < Date.parse(at));

/** An unsolved number was judged wrong, or the teacher to whom the check had left it has marked it «не решено». */
function cameBack(result: CheckedNumber | undefined, status: HomeworkNumberStatus | null): boolean {
  if (!result) return false;
  return result.verdict === "INCORRECT" || (result.verdict === "UNCERTAIN" && status === "RED" && !waitsForVerdict(result, status));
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

/**
 * «На фото не нашли» about one number: it is not solved, its statement can be read, and the photos of that check could have held it. Of one that had come
 * back before it is said only when they held no number at all.
 */
export function isMissingIn(record: CheckRecord | null | undefined, homeworkNumberId: string): boolean {
  const number = record?.numbers.find((entry) => entry.homeworkNumberId === homeworkNumberId);
  if (!record || !number || number.later || number.broken || (number.redo && record.results.length > 0) || number.status === "GREEN" || number.status === "YELLOW") return false;
  return !record.results.some((result) => result.homeworkNumberId === homeworkNumberId);
}

/**
 * The mark of a number is not of this homework: the photos of the last check had nothing about it, no check the device knows of has judged
 * it, and it has had this mark since the check was first seen — a teacher who marks it later has looked at this homework.
 */
export function isMarkOfOtherWork(records: readonly CheckRecord[], homeworkNumberId: string, status: HomeworkNumberStatus | null): boolean {
  const newest = records.reduce<CheckRecord | undefined>((found, record) => (found && Date.parse(found.at) >= Date.parse(record.at) ? found : record), undefined);
  const number = newest?.numbers.find((entry) => entry.homeworkNumberId === homeworkNumberId);
  if (status === null || !number || number.later || number.marked || number.status !== status) return false;
  return lastResultOf(records, homeworkNumberId) === undefined;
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

/** When homeworks of any kind were given or changed, as far back as the bell goes: each time the deadline goes into the rows of their numbers. */
export function homeworkTimes(rows: readonly Pick<BellRow, "type" | "createdAt">[]): string[] {
  return rows.filter((row) => row.type === NOTIFICATION_TYPES.homeworkAssigned).map((row) => row.createdAt);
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
