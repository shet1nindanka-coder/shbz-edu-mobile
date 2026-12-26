// Whether the AI still picks the numbers of a participant, or the job was lost (docs/spec/05-teacher-lessons-plans.md §4.2, §5.2): one rule
// for the page of a lesson, the homework drafts, the lists of lessons and the student card. No React, no RN imports — unit-tested in
// tests/planner-plan-state.test.ts.
import { LIMITS } from '@/api/types/limits';

/** The fields of a participant the plan state depends on (lesson and draft participants both have them). */
export type PlanParticipantLike = {
  id: string;
  planGeneratedAt: string | null;
  planError: string | null;
  createdAt: string;
  /** Homework drafts only: an issued participant is frozen and never "pending". */
  issuedAssignmentId?: string | null;
};

export type PlanState = {
  /** Generation is running: no plan, no error, not issued — and the job is not older than 15 minutes. */
  pending: boolean;
  /** Same condition, but the job has been "running" for more than 15 minutes: it was lost — offer Retry. */
  stale: boolean;
  /** `planError` is set. A failed participant keeps whatever items it had. */
  failed: boolean;
};

function epoch(value: string | null | undefined): number {
  if (!value) return Number.NaN;
  return Date.parse(value);
}

/**
 * When the running generation was requested: the participant's `createdAt`, or the `planRequestedAt` of
 * the latest accepted "Retry" when the app knows it. The server never moves `createdAt` on a retry
 * (05 §7 item 5), so without the second value a retried participant of an old lesson would look stale
 * while its plan is being built.
 */
export function planAnchorMs(participant: Pick<PlanParticipantLike, 'createdAt'>, planRequestedAt?: string | null): number {
  const created = epoch(participant.createdAt);
  const requested = epoch(planRequestedAt);
  if (Number.isNaN(requested)) return created;
  if (Number.isNaN(created)) return requested;
  return Math.max(created, requested);
}

/** `now` — the ticking clock of the board (30 s), in epoch ms. */
export function planStateOf(participant: PlanParticipantLike, now: number, planRequestedAt?: string | null): PlanState {
  const failed = participant.planError !== null;
  const waiting = participant.planGeneratedAt === null && !failed && !participant.issuedAssignmentId;
  if (!waiting) return { pending: false, stale: false, failed };
  const anchor = planAnchorMs(participant, planRequestedAt);
  const stale = !Number.isNaN(anchor) && now - anchor > LIMITS.stalePlanMs;
  return { pending: !stale, stale, failed: false };
}

/** A pick of a lesson made less than 15 minutes ago cannot have been lost yet: nothing has to be asked about it. */
export function mayBeLost(lesson: { createdAt: string }, now: number): boolean {
  return now - epoch(lesson.createdAt) > LIMITS.stalePlanMs;
}
