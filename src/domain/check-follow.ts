/**
 * [MOBILE] Following the checks of a student's homeworks from wherever he is: the list of homeworks says which are with the check,
 * and which of those have come back. No React; unit-tested in tests/domain-check-follow.test.ts.
 */
import type { SolutionCheckStatus } from "@/domain/enums";
import { MINUTE_MS } from "@/domain/moscow-time";

type CheckedHomework = { id: string; latestCheckStatus: SolutionCheckStatus | null };

/** A check takes seconds: the result is on the screen while the student still remembers what he has handed in. */
const FOLLOW_MS = 5_000;
/** One that has been waiting for three minutes stands in a queue. */
const FOLLOW_SLOWLY_MS = 15_000;
const PATIENCE_MS = 3 * MINUTE_MS;

const isRunning = (homework: CheckedHomework) => homework.latestCheckStatus === "PENDING" || homework.latestCheckStatus === "CHECKING";

/** `running` — the homeworks a check is at now; `ended` — those of `previousRunningIds` it has let go. A cancelled one has not ended. */
export function endedChecks(previousRunningIds: readonly string[], assignments: readonly CheckedHomework[]): { running: string[]; ended: string[] } {
  return {
    running: assignments.filter(isRunning).map((homework) => homework.id),
    ended: assignments.filter((homework) => !isRunning(homework) && previousRunningIds.includes(homework.id)).map((homework) => homework.id),
  };
}

/**
 * What is waited for and how soon to ask again (`refetchInterval`). `seenAt` — the time of the read in which the check was first
 * seen; `since` — of the first read made after that, from which the patience is counted. The two differ: a hand-in is written into
 * the list without a read, and that list may have been read ten minutes before — the wait began as a slow one.
 */
export type CheckWait = { ids: readonly string[]; seenAt: number; since: number | null; delayMs: number | false };

export const NO_CHECK_WAIT: CheckWait = { ids: [], seenAt: 0, since: null, delayMs: false };

/** The wait after a read of the list made at `at`; the same object while nothing changes. One more hand-in is a new wait. */
export function nextCheckWait(wait: CheckWait, assignments: readonly CheckedHomework[], at: number): CheckWait {
  const { running } = endedChecks([], assignments);
  if (running.length === 0) return wait.ids.length === 0 ? wait : NO_CHECK_WAIT;
  const same = running.every((id) => wait.ids.includes(id));
  if (!same) return { ids: running, seenAt: at, since: null, delayMs: FOLLOW_MS };
  const since = wait.since ?? (at > wait.seenAt ? at : null);
  const delayMs = since !== null && at - since >= PATIENCE_MS ? FOLLOW_SLOWLY_MS : FOLLOW_MS;
  return running.length === wait.ids.length && since === wait.since && delayMs === wait.delayMs ? wait : { ids: running, seenAt: wait.seenAt, since, delayMs };
}
